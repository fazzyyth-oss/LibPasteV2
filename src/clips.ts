import { BUILTIN } from "./builtin.ts";
import { attempt } from "./il2.ts";
import { fromBase64 } from "./png.ts";
import { Mp3 } from "./mp3.ts";
import type { Settings } from "./state.ts";
import { readable } from "./type.ts";
import type { World } from "./world.ts";

/** What every sound gets turned into. */
export const RATE = 24000, LONGEST = 10, MAX_CLIPS = 20;
const LIST = "libpaste-sounds.txt", MAX_BYTES = 12e6, KEEP = 6, WIDEST = 20;
/** Quiet time after every clip in milliseconds. */
export const PAUSE = 3000;
/** The loudest that a third of a second of any clip may be. Loud files get turned down to this. */
const LOUDEST = [0.05, 0.1], PEAK = 0.7, PIECE = 4000;

/** One channel at whatever speed the file had. */
interface Raw { data: Float32Array; rate: number }

/** Reads the usual kinds of WAV. Null when it is something else. */
export function wav(file: Uint8Array): Raw | null {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength), word = (at: number) => String.fromCharCode(...file.subarray(at, at + 4));
  if (file.length < 44 || word(0) !== "RIFF" || word(8) !== "WAVE") return null;
  let kind = 0, channels = 0, rate = 0, bits = 0;
  for (let at = 12; at + 8 <= file.length;) {
    const name = word(at), size = v.getUint32(at + 4, true), from = at + 8;
    if (name === "fmt " && size >= 16 && from + size <= file.length) {
      kind = v.getUint16(from, true); channels = v.getUint16(from + 2, true); rate = v.getUint32(from + 4, true); bits = v.getUint16(from + 14, true);
      if (kind === 0xfffe && size >= 26) kind = v.getUint16(from + 24, true);
    } else if (name === "data") {
      const step = bits / 8, read = kind === 3 && bits === 32 ? (p: number) => v.getFloat32(p, true) : kind !== 1 ? null
        : bits === 16 ? (p: number) => v.getInt16(p, true) / 32768 : bits === 8 ? (p: number) => (v.getUint8(p) - 128) / 128
        : bits === 24 ? (p: number) => ((v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getInt8(p + 2) << 16)) / 8388608) : bits === 32 ? (p: number) => v.getInt32(p, true) / 2147483648 : null;
      if (!read || channels < 1 || channels > 8 || rate < 4000 || rate > 192000) return null;
      const n = Math.min(Math.floor(Math.min(size, file.length - from) / (step * channels)), rate * LONGEST), data = new Float32Array(n);
      for (let i = 0, p = from; i < n; i++) { let sum = 0; for (let c = 0; c < channels; c++, p += step) sum += read(p); data[i] = sum / channels; }
      return { data, rate };
    }
    at = from + size + (size & 1);
  }
  return null;
}

/** Same speed and never too loud and no hard edges. */
export function polish(raw: Raw, loudest: number): Float32Array { const work = polishing(raw, loudest); for (;;) { const r = work.next(); if (r.done) return r.value; } }
/** The same in small pieces. */
function* polishing({ data, rate }: Raw, loudest: number): Generator<void, Float32Array> {
  const n = Math.min(Math.floor((data.length * RATE) / rate), RATE * LONGEST), out = new Float32Array(n), step = rate / RATE;
  for (let i = 0; i < n; i++) {
    if (i % PIECE === PIECE - 1) yield;
    const at = i * step;
    if (step <= 1) { const k = Math.floor(at), f = at - k, a = data[k]; out[i] = a + ((data[k + 1] ?? a) - a) * f; continue; }
    // The average of everything in between so high tones do not turn into noise.
    let sum = 0, all = 0;
    for (let k = Math.floor(at); k < at + step && k < data.length; k++) { const part = Math.min(k + 1, at + step) - Math.max(k, at); sum += data[k] * part; all += part; }
    out[i] = all ? sum / all : 0;
  }
  let peak = 0, loud = 0; const block = Math.min(Math.round(RATE * 0.3), n);
  for (let i = 0; i < n; i++) { if (!Number.isFinite(out[i])) out[i] = 0; peak = Math.max(peak, Math.abs(out[i])); if (i % PIECE === PIECE - 1) yield; }
  for (let from = 0; block && from < n; from += block >> 1) { yield; const end = Math.min(n, from + block); let sum = 0; for (let i = from; i < end; i++) sum += out[i] * out[i]; loud = Math.max(loud, Math.sqrt(sum / block)); }
  const gain = peak ? Math.min(PEAK / peak, loudest / loud, 4) : 0;
  for (let i = 0; i < n; i++) { out[i] *= gain * Math.min(1, i / 120, (n - i) / 480); if (i % PIECE === PIECE - 1) yield; }
  return out;
}

export interface Clip { id: string; name: string; file: string; /** Comes with the menu. */ data?: string }
const OURS: Clip[] = BUILTIN.map(([name, data]) => ({ id: name, name, file: "", data }));
type Job = { clip: Clip; mp3: Mp3 | null; raw: Raw | null; work: Generator<void, Float32Array> | null; key: string };

/** Your own short sounds through your own voice chat. Only in private rooms and with a pause after each of them. */
export class Clips {
  mine: Clip[] = OURS;
  private readAt = -1e9;
  private seenAt = -1e9;
  private ready = new Map<string, Float32Array>();
  private job: Job | null = null;
  private now: { id: string; end: number } | null = null;
  private next = 0;
  private checkAt = 0;

  constructor(private s: Settings, private world: World, private shelf: { read(name: string): string | undefined; bytes?(name: string): Uint8Array | undefined }, private tell: (text: string) => void) {}

  /** The one that plays or gets ready right now. */
  get playing(): string | null { return this.now?.id ?? this.job?.clip.id ?? null; }

  /** run-android.sh writes a list with one line per sound. */
  look(now: number) {
    this.seenAt = now;
    if (now - this.readAt < 10000) return;
    this.readAt = now;
    const out: Clip[] = [...OURS], used = new Set(OURS.map(c => c.name));
    for (const line of (this.shelf.read(LIST) ?? "").split("\n").slice(0, MAX_CLIPS)) {
      const m = /^(libpaste-sound-\d{1,2}\.(?:mp3|wav))\|(.+)$/.exec(line.trim());
      if (!m) continue;
      let name = readable(m[2].replace(/[_|]+/g, " ")).trim().slice(0, 20) || "My Sound";
      while (used.has(name)) name += "+";
      used.add(name);
      out.push({ id: name, name, file: m[1] });
    }
    this.mine = out;
  }

  /** Goes up while a name has to change on the open page. */
  turn(now: number) { return this.mine.some(c => c.name.length > WIDEST) ? Math.floor(now / 1500) : 0; }

  /** Names that are too long for a button take turns with their words. Everywhere else you get all of it. */
  title(name: string, now: number): string {
    if (name.length <= WIDEST || now - this.seenAt > 700) return name;
    const parts = [""];
    for (const word of name.split(" ")) { const last = parts.length - 1; if (!parts[last]) parts[last] = word; else if (parts[last].length + 1 + word.length <= WIDEST) parts[last] += ` ${word}`; else parts.push(word); }
    return parts[this.turn(now) % parts.length];
  }

  /** Not being sure counts as no. */
  private get allowed() { return attempt("soundboard room", () => this.world.room()?.priv === true) === true; }

  /** Plays it or stops it when it is already on. */
  press(id: string, now: number) {
    const was = this.playing;
    if (was) { this.stop(now); if (was === id) return; }
    const why = !this.world.can("soundboard") ? "This version of the game does not let me" : !this.allowed ? "Only works in private rooms" : now < this.next ? `Wait ${Math.ceil((this.next - now) / 1000)} more seconds` : null;
    if (why) return this.tell(why);
    this.look(now);
    const clip = this.mine.find(c => c.id === id);
    if (!clip) return this.tell("That sound is gone");
    if (this.ready.has(this.key(id))) return this.play(id, now);
    const file = clip.data ? fromBase64(clip.data) : this.shelf.bytes?.(clip.file);
    if (!file || file.length > MAX_BYTES) return this.tell("Could not read that sound");
    const raw = attempt("read wav", () => wav(file)) ?? null, mp3 = raw ? null : attempt("mp3", () => new Mp3(file, LONGEST)) ?? null;
    if (!raw && !mp3) return this.tell("Sounds have to be MP3 or WAV");
    this.job = { clip, raw, mp3, work: null, key: this.key(id) };
  }

  private key(id: string) { return `${this.s.clipPower} ${id}`; }

  private play(id: string, now: number) {
    const data = this.ready.get(this.key(id))!, answer = this.world.speak(data, this.s.clipHear);
    if (answer !== "ok") { this.tell(answer === "muted" ? "Your mic is off so nobody would hear it" : "Could not get into the voice chat"); return; }
    this.now = { id, end: now + (data.length / RATE) * 1000 + 150 };
    this.checkAt = now + 100;
  }

  frame(now: number) {
    if (this.now) {
      if (now >= this.now.end) this.stop(now);
      else if (now >= this.checkAt) { this.checkAt = now + 100; if (!this.allowed) this.stop(now); }
      return;
    }
    const job = this.job;
    if (!job) return;
    // A little per frame so nothing stutters.
    if (job.mp3) {
      const done = attempt("decode mp3", () => job.mp3!.step(3));
      if (done === false) return;
      job.raw = done ? job.mp3.result : null; job.mp3 = null;
      if (job.raw) return;
    }
    if (!job.raw || job.raw.data.length < job.raw.rate / 50) { this.job = null; return this.tell("Sounds have to be MP3 or WAV"); }
    if (!job.work) { job.work = polishing(job.raw, LOUDEST[this.s.clipPower]); job.key = this.key(job.clip.id); }
    const end = Date.now() + 3; let r;
    do r = job.work.next(); while (!r.done && Date.now() < end);
    if (!r.done) return;
    this.job = null;
    this.ready.set(job.key, r.value);
    while (this.ready.size > KEEP) this.ready.delete(this.ready.keys().next().value!);
    if (this.allowed && this.key(job.clip.id) === job.key) this.play(job.clip.id, now);
  }

  /** Gives your mic back. */
  stop(now: number) {
    this.job = null;
    if (!this.now) return;
    this.now = null;
    this.next = now + PAUSE;
    this.world.speak(null, false);
  }
}
