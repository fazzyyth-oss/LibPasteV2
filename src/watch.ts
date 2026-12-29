import { attempt, cls, log, warnOnce } from "./il2.ts";
import { MENU_CODES } from "./marks.ts";

const SIZE = 64;
/** Runs for every network message so it is C and only writes down the few that matter. It never changes or sends anything. */
export const WATCH = `
#include <gum/guminterceptor.h>
typedef struct { void *client; unsigned char *event; } Call;
typedef struct { void *client; int sender; int code; } Seen;
typedef struct { int count; int pad; Seen seen[${SIZE}]; } Box;
extern Box BOX;
void onEnter(GumInvocationContext *ic) {
  Call *c = gum_invocation_context_get_listener_invocation_data(ic, sizeof(Call));
  c->client = gum_invocation_context_get_nth_argument(ic, 0);
  c->event = gum_invocation_context_get_nth_argument(ic, 1);
}
/* The sender is only filled in while the game handles the message. */
void onLeave(GumInvocationContext *ic) {
  Call *c = gum_invocation_context_get_listener_invocation_data(ic, sizeof(Call));
  int code; Seen *s;
  if (!c->event) return;
  code = c->event[CODE_AT];
  if (${Object.keys(MENU_CODES).map(c => `code != ${c}`).join(" && ")}) return;
  s = &BOX.seen[BOX.count % ${SIZE}];
  s->client = c->client; s->sender = *(int *) (c->event + SENDER_AT); s->code = code;
  BOX.count++;
}
`;

/** Listens for messages that only cheat menus send. */
export class Watch {
  private listener: InvocationListener | null = null;
  private code: CModule | null = null;
  private box: NativePointer | null = null;
  private read = 0;
  private tried = false;

  start(address?: NativePointer, codeAt?: number, senderAt?: number) {
    if (this.tried) return;
    this.tried = true;
    attempt("menu messages", () => {
      const event = cls("ExitGames.Client.Photon.EventData");
      address ??= cls("Photon.Realtime.LoadBalancingClient")?.fn("OnEvent", 1)?.address;
      codeAt ??= event?.offset("Code") ?? undefined;
      senderAt ??= event?.offset("sender") ?? undefined;
      if (!address || !codeAt || !senderAt) { warnOnce("menu messages cannot be seen in this version"); return; }
      this.box = Memory.alloc(8 + SIZE * 16);
      this.read = 0;
      this.code = new CModule(WATCH.replace("CODE_AT", `${codeAt}`).replace("SENDER_AT", `${senderAt}`), { BOX: this.box });
      this.listener = Interceptor.attach(address, this.code as any);
      Interceptor.flush();
      log("listening for menu messages");
    });
  }

  stop() {
    this.listener?.detach();
    if (this.listener) Interceptor.flush();
    this.listener = null;
    this.tried = false;
  }

  /** Everything new since the last time. */
  take(each: (client: NativePointer, sender: number, code: number) => void) {
    if (!this.listener || !this.box) return;
    const count = this.box.readS32();
    for (let i = Math.max(this.read, count - SIZE); i < count; i++) {
      const at = this.box.add(8 + (i % SIZE) * 16);
      each(at.readPointer(), at.add(8).readS32(), at.add(12).readS32());
    }
    this.read = count;
  }
}
