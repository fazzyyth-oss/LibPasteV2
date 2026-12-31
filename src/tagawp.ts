import { TAG_AWP_MP3 } from "./awpaudio.ts";
import { RATE, polish } from "./clips.ts";
import { alive, attempt, call, cls, get, log, pin, type Ref } from "./il2.ts";
import { Mp3 } from "./mp3.ts";
import { fromBase64 } from "./png.ts";
import { Speaker } from "./speaker.ts";
import type { Settings } from "./state.ts";
import type { World } from "./world.ts";

/** Milliseconds between two shots and how long a tag waits for the game to show that someone is it. */
const COOLDOWN = 150, WAIT = 400, LONGEST = 20, TAIL = 150;
const LOUDEST = 0.1, VOLUME = 0.9;
const CLASSES = ["GorillaGameModes.GameMode", "GameMode"];

/** The AWP shot once. Both TagAWP and Tag Gun use this same player so one tag never sounds twice. */
export class AwpSound {
  readonly speaker = new Speaker();
  clip: Ref | null = null;
  samples: Float32Array | null = null;
  private free: (() => void) | null = null;
  private broken = false;
  private warned = false;
  private voice = false;
  private voiceUntil = 0;
  private voiceOwner = "";
  private lastAt = -10000;
  private mode = 0;
  private active = new Set<string>();
  private ignore = 0;

  constructor(private world: World) {}

  /** True while a Tag Gun report is being sent; TagAWP must not count that report a second time. */
  get ignoringReport() { return this.ignore > 0; }
  aroundReport<T>(block: () => T): T { this.ignore++; try { return block(); } finally { this.ignore--; } }
  get activeCount() { return this.active.size; }

  /** keepClip keeps the decoded sound ready like TagAWP always did; Tag Gun lets it go when it is alone. */
  setActive(owner: string, on: boolean, keepClip = false) {
    if (on) {
      if (this.active.has(owner)) return;
      this.active.add(owner);
      this.load();
      return;
    }
    if (!this.active.delete(owner)) return;
    if (this.voiceOwner === owner) this.stopVoice();
    if (!this.active.size) {
      this.stopPlayback();
      if (!keepClip) { this.drop(); this.speaker.stop(); }
      this.mode = 0;
      this.lastAt = -10000;
    }
    this.broken = false;
  }

  /** The mode changed, so drop the old playback and get ready for the new one. */
  reset() {
    this.stopPlayback();
    this.lastAt = -10000;
    this.broken = false;
  }

  frame(now: number, mode: number) {
    if (!this.active.size) return;
    if (mode !== this.mode) { this.mode = mode; this.reset(); }
    if (this.voice && (now >= this.voiceUntil || this.world.room() === null)) this.stopVoice();
  }

  play(now: number, mode: number, owner: string): boolean {
    if (!this.active.size) return false;
    if (mode !== this.mode) { this.mode = mode; this.reset(); }
    if (now - this.lastAt < COOLDOWN) return false;
    this.lastAt = now;
    if (!this.ensure()) return false;
    if (mode === 1 && this.samples && this.samples.length && this.speakVoice(now, owner)) return true;
    if (this.voice) this.stopVoice();
    this.speaker.playClip(this.clip!, VOLUME);
    return true;
  }

  stopVoice() {
    if (!this.voice) return;
    this.voice = false;
    this.voiceUntil = 0;
    this.voiceOwner = "";
    attempt("tag awp voice stop", () => this.world.speak(null, false));
  }

  stopPlayback() { this.speaker.hush(); this.stopVoice(); }

  private warn() {
    if (this.warned) return;
    this.warned = true;
    log("! TagAWP: the AWP sound is missing or could not be decoded");
  }

  /** Decodes the sound once. False when it will not play. */
  load(): boolean {
    if (this.clip && alive(this.clip)) return true;
    if (this.broken) return false;
    this.drop();
    try {
      const bytes = fromBase64(TAG_AWP_MP3);
      if (!bytes.length) throw new Error("empty sound");
      const mp3 = new Mp3(bytes, LONGEST);
      while (!mp3.step(20)) { /* decode until the end */ }
      const raw = mp3.result;
      if (!raw || !raw.data.length) throw new Error("no samples");
      const data = polish(raw, LOUDEST), clip = this.speaker.clip(data, RATE);
      if (!alive(clip)) throw new Error("no clip");
      this.clip = clip;
      this.samples = data;
      this.free = pin(clip);
      attempt("tag awp keep clip", () => cls("UnityEngine.Object")?.fn("set_hideFlags", 1)?.call(clip, 61));
      this.broken = false;
      return true;
    } catch {
      this.drop();
      this.broken = true;
      return false;
    }
  }

  private ensure(): boolean {
    if (this.load()) return true;
    this.warn();
    return false;
  }

  /** Sends the shot through your own voice chat. Everyone in the room hears it and so do you. */
  private speakVoice(now: number, owner: string): boolean {
    const data = this.samples!;
    this.speaker.hush();
    const answer = attempt("tag awp voice", () => this.world.speak(data, true));
    if (answer === "ok") {
      this.voice = true;
      this.voiceUntil = now + (data.length / RATE) * 1000 + TAIL;
      this.voiceOwner = owner;
      return true;
    }
    if (this.voice) this.stopVoice();
    return false;
  }

  drop() {
    if (this.clip) {
      attempt("tag awp drop clip", () => { if (alive(this.clip!)) cls("UnityEngine.Object")?.fn("Destroy", ["UnityEngine.Object"])?.call(null, this.clip); });
      this.free?.();
      this.free = null;
      this.clip = null;
    }
    this.samples = null;
  }

  stop() {
    this.active.clear();
    this.stopPlayback();
    this.drop();
    this.speaker.stop();
    this.broken = false;
    this.ignore = 0;
    this.mode = 0;
    this.lastAt = -10000;
  }
}

/** Plays the AWP shot once when you tag another player. Mode 0 is only for you, mode 1 speaks through voice chat. */
export class TagAwp {
  readonly sound: AwpSound;
  private listener: InvocationListener | null = null;
  private hooked = false;
  private tried = false;
  private enabled = false;
  private mode = 0;
  /** Numbers of the players a tag was reported for, waiting for the next frame. */
  private pending: (number | null)[] = [];
  private pendingAt = 0;
  private wasTagged = false;

  constructor(private s: Settings, private world: World, sound?: AwpSound) {
    this.sound = sound ?? new AwpSound(world);
  }

  get speaker() { return this.sound.speaker; }
  get clip() { return this.sound.clip; }
  set clip(value: Ref | null) { this.sound.clip = value; }
  get samples() { return this.sound.samples; }
  set samples(value: Float32Array | null) { this.sound.samples = value; }

  frame(now: number) {
    const mode = this.s.tagAwpMode === 1 ? 1 : 0;
    if (!this.s.tagAwp) {
      if (this.enabled) this.off();
      return;
    }
    if (!this.enabled) {
      this.enabled = true;
      this.mode = mode;
      this.wasTagged = this.world.tagged("me") === true;
      this.pending = [];
      this.pendingAt = 0;
      this.hook();
      this.sound.setActive("awp", true);
    } else if (this.mode !== mode) {
      this.mode = mode;
      this.resetMode();
    }
    this.sound.frame(now, mode);
    const tagged = this.world.tagged("me") === true;
    if (this.pending.length) {
      if (this.wasTagged || tagged) {
        const events = this.pending, myActor = this.world.actor("me");
        this.pending = [];
        this.pendingAt = 0;
        for (const actor of events) {
          if (actor !== null && myActor !== null && actor === myActor) continue;
          this.sound.play(now, this.mode, "awp");
          break;
        }
      } else if (now - this.pendingAt > WAIT) {
        this.pending = [];
        this.pendingAt = 0;
      }
    }
    this.wasTagged = tagged;
  }

  private off() {
    this.enabled = false;
    this.unhook();
    this.sound.setActive("awp", false, true);
    this.pending = [];
    this.pendingAt = 0;
    this.wasTagged = false;
  }

  /** The mode changed, so drop the old playback and listen again with the new one. */
  private resetMode() {
    this.pending = [];
    this.pendingAt = 0;
    this.wasTagged = this.world.tagged("me") === true;
    this.sound.reset();
    this.unhook();
    this.hook();
  }

  private actorOf(player: NativePointer): number | null {
    return attempt("tag awp target", () => {
      const n = get(player, "ActorNumber") ?? call(player, "get_ActorNumber");
      return typeof n === "number" && n >= 0 ? n : null;
    }) ?? null;
  }

  private hook() {
    if (this.hooked || this.tried) return;
    let klass: ReturnType<typeof cls> = null;
    for (const name of CLASSES) { klass = cls(name); if (klass) break; }
    if (!klass) return;
    this.tried = true;
    const method = klass.all("ReportTag").find(f => f.kinds.length === 1) ?? klass.fn("ReportTag", 1);
    if (!method) { log("! TagAWP: ReportTag hook is not available"); return; }
    const index = method.isStatic ? 0 : 1;
    attempt("tag awp hook", () => {
      this.listener = Interceptor.attach(method.address, {
        onEnter: args => {
          if (this.sound.ignoringReport) return;
          const target = args[index];
          if (!target || target.isNull()) return;
          const actor = this.actorOf(target);
          if (!this.pending.length) this.pendingAt = Date.now();
          if (this.pending.length < 8) this.pending.push(actor);
        },
      });
      Interceptor.flush();
      this.hooked = true;
      log("TagAWP hook ready");
    });
  }

  private unhook() {
    if (this.listener) {
      attempt("tag awp unhook", () => this.listener!.detach());
      Interceptor.flush();
      this.listener = null;
    }
    this.hooked = false;
    this.tried = false;
  }

  stop() {
    this.off();
    this.sound.stop();
  }
}
