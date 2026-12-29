import { length, sub, type V3 } from "./math.ts";

/** What happened since the menu started. */
export class Session {
  since: number;
  rooms = 0;
  tagged = 0;
  meters = 0;
  fastest = 0;
  private room: string | null = null;
  private was: boolean | null = null;
  private pos: V3 | null = null;

  constructor(now: number) { this.since = now; }

  reset(now: number) { this.since = now; this.rooms = this.room === null ? 0 : 1; this.tagged = this.meters = this.fastest = 0; }

  /** Runs twice per second. me tells if you are it and is null when nobody can be. */
  watch(room: string | null, me: boolean | null, head: V3 | null, ms: number) {
    if (room !== this.room) { this.room = room; if (room !== null) this.rooms++; this.was = null; }
    if (this.was === false && me === true) this.tagged++;
    if (me !== null) this.was = me;
    if (head && this.pos) {
      const far = length(sub(head, this.pos)), speed = far / Math.max(0.1, ms / 1000);
      // Nobody is that fast so it was a teleport.
      if (speed < 30) { if (far > 0.1) this.meters += far; this.fastest = Math.max(this.fastest, speed); }
    }
    this.pos = head;
  }
}
