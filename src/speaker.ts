import { crystal, CRYSTAL_RATE, type Note } from "./crystal.ts";
import { alive, attempt, bytes, call, classOf, cls, log, need, pin, type Fn, type Ref } from "./il2.ts";

const RATE = 24000, CLIP = "UnityEngine.AudioClip", I = "System.Int32";
export type { Note };
/** The other packs only know these three. */
type Basic = "press" | "on" | "off";
const BASIC: Partial<Record<Note, Basic>> = { on: "on", star: "on", off: "off", unstar: "off", nope: "off" };
/** They stay quiet when the menu opens like they always did. */
export const basic = (note: Note): Basic | null => (note === "open" || note === "close" ? null : BASIC[note] ?? "press");
/** Sounds that the menu makes on its own. */
export const PACKS = ["Bubble", "Keys", "Arcade", "Marimba", "Laser", "Crystal"] as const;
export type Pack = (typeof PACKS)[number];

/** One short sound as numbers from minus 1 to 1. */
export function synth(pack: Pack, note: Note): Float32Array {
  if (pack === "Crystal") return crystal(note);
  const up = note === "on" ? 1.26 : note === "off" ? 0.794 : 1, long = { Bubble: 0.11, Keys: 0.07, Arcade: 0.12, Marimba: 0.32, Laser: 0.16 }[pack], n = Math.round(long * RATE), out = new Float32Array(n);
  let phase = 0, noise = 1;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, k = i / n; let f = 440, v = 0;
    noise = (noise * 48271) % 2147483647; const hiss = noise / 1073741823.5 - 1;
    if (pack === "Bubble") { f = 380 * up * (1 + 1.5 * k * k); phase += f / RATE; v = Math.sin(phase * 6.2832) * Math.exp(-k * 3.2); }
    else if (pack === "Keys") { f = 1900 * up; phase += f / RATE; v = hiss * Math.exp(-t * 420) * 0.8 + Math.sin(phase * 6.2832) * Math.exp(-t * 190) * 0.4 + (t > 0.028 ? hiss * Math.exp(-(t - 0.028) * 500) * 0.3 : 0) + Math.sin(t * 6.2832 * 170) * Math.exp(-t * 70) * 0.5; }
    else if (pack === "Arcade") { f = (k < 0.42 ? 660 : note === "off" ? 440 : 990) * (note === "press" ? 1 : up); phase += f / RATE; v = (phase % 1 < 0.5 ? 0.45 : -0.45) * (1 - k); }
    else if (pack === "Marimba") { f = 523.25 * up; phase += f / RATE; v = Math.sin(phase * 6.2832) * Math.exp(-t * 13) * 0.8 + Math.sin(phase * 6.2832 * 3.93) * Math.exp(-t * 46) * 0.28; }
    else { f = 1500 * up * Math.exp(-k * 2.4) + 160; phase += f / RATE; v = (Math.abs((phase % 1) * 4 - 2) - 1) * Math.exp(-k * 3) * 0.8; }
    // No hard edge at the start or the end.
    out[i] = Math.max(-1, Math.min(1, v)) * Math.min(1, i / 24, (n - i) / 90);
  }
  return out;
}

/** Plays our own sounds right in your ears. */
export class Speaker {
  private source: { go: Ref; box: Ref; free: (() => void)[] } | null = null;
  private clips = new Map<string, { clip: Ref; free: () => void }>();
  private told = false;

  private maker(): { fn: Fn; args: (n: number, rate: number) => any[] } | null {
    const k = cls(CLIP), a = k?.fn("Create", ["System.String", I, I, I, "System.Boolean"]);
    if (a) return { fn: a, args: (n, rate) => ["LibPaste", n, 1, rate, false] };
    return null;
  }
  private filler(): { fn: Fn; args: (a: Ref) => any[] } | null { const fn = cls(CLIP)?.fn("SetData", ["System.Single[]", I]); return fn ? { fn, args: a => [a, 0] } : null; }

  get has() {
    const S = cls("UnityEngine.AudioSource"), ok = !!this.maker() && !!this.filler() && !!S?.fn("PlayOneShot", 2) && !!cls("UnityEngine.GameObject")?.fn("AddComponent", ["System.Type"]);
    if (!this.told) { this.told = true; log(ok ? "sound packs are fine" : `sound packs are missing ${[this.maker() ? "" : "Create", this.filler() ? "" : "SetData", S?.fn("PlayOneShot", 2) ? "" : "PlayOneShot"].filter(Boolean).join(" and ")}`); }
    return ok;
  }

  /** Turns numbers into something that the engine can play. */
  clip(data: Float32Array, rate = RATE): Ref {
    const make = this.maker()!, clip: Ref = make.fn.call(null, ...make.args(data.length, rate)), fill = this.filler()!, free = pin(clip);
    try { fill.fn.call(clip, ...fill.args(bytes(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), "System.Single", 4))); } finally { free(); }
    return clip;
  }

  private open(): Ref {
    if (!alive(this.source?.box)) {
      for (const f of this.source?.free ?? []) f();
      const GO = need("UnityEngine.GameObject"), go = GO.alloc(), free = [pin(go)];
      GO.fn(".ctor", ["System.String"])!.call(go, "LibPasteSound");
      const box = GO.fn("AddComponent", ["System.Type"])!.call(go, need("UnityEngine.AudioSource").typeObject);
      if (!alive(box)) throw new Error("no speaker");
      free.push(pin(box));
      attempt("keep sound", () => need("UnityEngine.Object").call("DontDestroyOnLoad", go));
      attempt("flat sound", () => { call(box, "set_spatialBlend", 0); });
      this.source = { go, box, free };
    }
    return this.source!.box;
  }
  /** Plays a clip for you. hush stops it early. */
  hear(clip: Ref) { attempt("hear it", () => call(this.open(), "PlayOneShot", clip, 0.6)); }
  playClip(clip: Ref, volume = 0.85) { attempt("play clip", () => call(this.open(), "PlayOneShot", clip, volume)); }
  hush() { const box = this.source?.box; if (alive(box) && classOf(box).fn("Stop", 0)) call(box, "Stop"); }

  /** True when it plays. */
  play(pack: Pack, note: Note): boolean {
    return attempt("own sound", () => {
      if (!this.has) return false;
      call(this.open(), "PlayOneShot", this.own(pack, note), 0.35);
      return true;
    }) ?? false;
  }
  /** Makes a sound ahead of time so the first press does not have to. */
  prepare(pack: Pack, note: Note, data: Float32Array) { attempt("make sound", () => { if (this.has) this.own(pack, note, data); }); }
  /** Any other short sound of ours. Without a volume it only gets ready. */
  ring(id: string, make: () => Float32Array, rate: number, loud: number) { attempt("ring", () => { if (!this.has) return; const clip = this.keep(id, make, rate); if (loud) call(this.open(), "PlayOneShot", clip, loud); }); }
  private own(pack: Pack, note: Note, data?: Float32Array): Ref { return this.keep(`${pack} ${note}`, () => data ?? synth(pack, note), pack === "Crystal" ? CRYSTAL_RATE : RATE); }
  private keep(key: string, make: () => Float32Array, rate: number): Ref {
    let c = this.clips.get(key);
    if (!c || !alive(c.clip)) {
      c?.free();
      const clip = this.clip(make(), rate), free = pin(clip);
      attempt("keep clip", () => cls("UnityEngine.Object")?.fn("set_hideFlags", 1)?.call(clip, 61));
      this.clips.set(key, c = { clip, free });
    }
    return c.clip;
  }

  stop() {
    const kill = cls("UnityEngine.Object")?.fn("Destroy", ["UnityEngine.Object"]);
    for (const { clip, free } of this.clips.values()) { attempt("drop clip", () => { if (alive(clip)) kill?.call(null, clip); }); free(); }
    this.clips.clear();
    if (this.source) { attempt("drop sound", () => { if (alive(this.source!.go)) kill?.call(null, this.source!.go); }); for (const f of this.source.free) f(); this.source = null; }
  }
}
