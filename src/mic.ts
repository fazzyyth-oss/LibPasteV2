import { alive, attempt, bytes, call, classOf, cls, get, log, pin, set, type Ref } from "./il2.ts";
import { RATE } from "./clips.ts";
import type { Speaker } from "./speaker.ts";

const RECORDER = "Photon.Voice.Unity.Recorder";

/** Puts a sound into your own voice chat instead of your mic and gives the mic back after that. */
export class Mic {
  private old: { mic: Ref; source: number; clip: Ref | null; loop: boolean; mine: Ref; self: Ref | null; free: (() => void)[] } | null = null;
  private told = false;
  constructor(private speaker: Speaker) {}

  private get fileSource() { return cls(RECORDER)?.nested("InputSourceType")?.enumValue("AudioClip"); }

  get has() {
    const k = cls(RECORDER), lost = !k ? ["Recorder"] : [...["SourceType", "AudioClip", "LoopAudioClip"].filter(n => !k.setter(n) || !k.getter(n)), ...(k.fn("RestartRecording") ? [] : ["RestartRecording"]), ...(this.fileSource === undefined ? ["InputSourceType"] : []), ...(this.speaker.has ? [] : ["AudioClip.Create"])];
    if (!this.told) { this.told = true; log(lost.length ? `soundboard is missing ${lost.join(" and ")}` : "soundboard is fine"); }
    return !lost.length;
  }

  private again(mic: Ref) { const f = classOf(mic).fn("RestartRecording")!; if (f.kinds.length) f.call(mic, true); else f.call(mic); }

  play(mic: Ref | null, data: Float32Array, hear: boolean, selfData?: Float32Array): "ok" | "muted" | "no" {
    this.stop();
    if (!alive(mic) || !this.has) return "no";
    if (get(mic, "TransmitEnabled", "transmitEnabled") === false) return "muted";
    const clip = this.speaker.clip(data, RATE), self = hear && selfData ? this.speaker.clip(selfData, RATE) : null, before = get(mic, "AudioClip"), free = [pin(mic), pin(clip)];
    if (self) free.push(pin(self));
    if (alive(before)) free.push(pin(before));
    this.old = { mic, source: Number(get(mic, "SourceType")), clip: alive(before) ? before : null, loop: get(mic, "LoopAudioClip") === true, mine: clip, self, free };
    try {
      set(mic, "LoopAudioClip", false); set(mic, "AudioClip", clip); set(mic, "SourceType", this.fileSource!);
      this.again(mic);
    } catch (e: any) { log(`! soundboard: ${e?.message ?? e}`); this.stop(); return "no"; }
    if (hear) this.speaker.hear(self ?? clip);
    return "ok";
  }

  /** Restarts the microphone capture and voice chain without changing the mute or push to talk settings. */
  fix(mic: Ref | null): "ok" | "no" | "error" {
    if (!alive(mic) || !this.has) return "no";
    const old = this.old;
    if (old && (!alive(old.mic) || !old.mic.equals(mic))) this.stop();
    try {
      // A sound that is already playing stays in the voice while the recorder starts again.
      if (this.old) {
        set(mic, "LoopAudioClip", false);
        set(mic, "AudioClip", this.old.mine);
        set(mic, "SourceType", this.fileSource!);
      }
      this.again(mic);
      return "ok";
    } catch {
      if (this.old) this.stop();
      return "error";
    }
  }

  /** Your mic comes back no matter which part of this goes wrong. */
  stop() {
    const o = this.old;
    if (!o) return;
    this.old = null;
    attempt("quiet", () => this.speaker.hush());
    if (alive(o.mic)) {
      attempt("mic source", () => { set(o.mic, "SourceType", o.source); });
      attempt("mic clip", () => { set(o.mic, "AudioClip", o.clip); });
      attempt("mic loop", () => { set(o.mic, "LoopAudioClip", o.loop); });
      attempt("mic again", () => this.again(o.mic));
    }
    attempt("drop voice clip", () => {
      const kill = cls("UnityEngine.Object")?.fn("Destroy", ["UnityEngine.Object"]);
      if (alive(o.mine)) kill?.call(null, o.mine);
      if (o.self && alive(o.self)) kill?.call(null, o.self);
    });
    for (const f of o.free) f();
  }
}
