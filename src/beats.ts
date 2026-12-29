/** Little beats for the dances. Everything is made out of numbers right here so it belongs to nobody else. */
export const BEAT_RATE = 24000;
const TAU = Math.PI * 2;

/** Everything that can be heard. x means a hit and the numbers and letters are notes. A dot is nothing. Every beat has 4 steps. */
interface Song { bpm: number; /** The note that 0 stands for. */ key: number; scale: number[]; kick?: string; snare?: string; hat?: string; clap?: string; tom?: string; bell?: string; shake?: string; bass?: string; pluck?: string; horn?: string; organ?: string; dry?: number }
const MINOR = [0, 3, 5, 7, 10], MAJOR = [0, 2, 4, 7, 9];
const SONGS: Record<string, Song> = {
  wave: { bpm: 104, key: 57, scale: MAJOR, kick: "x.....x.x...", hat: "..x...x...x...x.", snare: "....x.......x...", pluck: "4.5.7...5.4.....4.5.7.8.7.......", bass: "0.....0.3.......0.....0.4......." },
  dab: { bpm: 100, key: 50, scale: MINOR, kick: "x.....x...x.....x.....xx..x.....", snare: "........x...............x.......", hat: "x.x.x.xxx.x.x.x.x.x.xxxxx.x.x.x.", bass: "0.....0...3.....0.....0...4.....", bell: "5...4...3...4...7...5...4...3...", horn: "0.......0.......0.......0......." },
  floss: { bpm: 150, key: 55, scale: MAJOR, kick: "x...x...x...x...x...x...x...x...", clap: "....x.......x.......x.......x.x.", hat: "..x...x...x...x...x...x...x...xx", bass: "0.0...0.3.3...3.4.4...4.3.3...1.", pluck: "5..5..7.5..5..4.8..8..7.5.4.2.4." },
  clap: { bpm: 116, key: 52, scale: MINOR, kick: "x.....x.x.......x.....x.x...x...", clap: "x...x...x...x...x...x...x...x...", hat: "..x.x.x...x.x.x...x.x.x...x.x.x.", bass: "0..0..3.0..0..4.0..0..3.5.4.3.1.", organ: "0.......0.......1.......1......." },
  drum: { bpm: 128, key: 45, scale: MINOR, tom: ".4.0.4.0.4.0.4.0.4.0.4.0........", kick: "x.......x.......x.......x.......", shake: "x.x.x.x.x.x.x.x.x.x.x.x.........", horn: "........................0.......", snare: ".......................xx......." },
  griddy: { bpm: 136, key: 53, scale: MINOR, kick: "x..x....x..x....x..x....x.x.....", snare: "....x.......x.......x.......x...", hat: "x.x.x.x.x.xxx.x.x.x.x.x.x.xxxxxx", bell: "7..7.5..4..4.3..5..5.4..7.8.7...", bass: "0..0....3..3....4..4....0......." },
  headspin: { bpm: 112, key: 50, scale: MINOR, kick: "x.x.......xx....x.x.......xx....", snare: "....x..x.x..x..x....x..x.x..x...", hat: "x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.", bass: "0.0..3.0....4.3.0.0..3.0..5.4...", organ: "....5.......5.......4.......5..." },
  banana: { bpm: 140, key: 60, scale: MAJOR, kick: "x...x...x...x...x...x...x.......", shake: "x.xxx.xxx.xxx.xxx.xxx.xxx.xx....", clap: "....x.......x.......x...........", pluck: "0.2.4.2.0.2.4...1.3.5.3.4.5.7...", bass: "0...3...0...3...1...4...0......." },
};
export const songOf = (id: string): Song | undefined => SONGS[id];
export const beatsIn = (id: string): number => Math.max(...Object.entries(SONGS[id]).map(([k, v]) => (typeof v === "string" && k !== "key" ? Math.ceil(v.length / 4) : 1)));

const pitch = (s: Song, step: number, down = 0) => 440 * 2 ** ((s.key + s.scale[step % s.scale.length] + 12 * Math.floor(step / s.scale.length) - 69) / 12 - down);
const digit = (c: string | undefined) => (c && c >= "0" && c <= "9" ? +c : -1);
let seed = 1; const hiss = () => { seed = (seed * 48271) % 2147483647; return seed / 1073741823.5 - 1; };

/** One beat with everything that starts in it. The notes ring on after the end so nothing gets cut off. It stops after every sound so it fits between other things. */
export function* mixing(id: string, n: number): Generator<void, Float32Array> {
  const s = SONGS[id], step = 60 / s.bpm / 4, long = step * 4 + 0.32, out = new Float32Array(Math.round(long * BEAT_RATE)); let start = 11 + n * 97;
  const at = (row: string | undefined, i: number) => row?.[(n * 4 + i) % row.length];
  /** Adds one sound. f gets the time since it started. */
  const put = (i: number, len: number, f: (t: number) => number) => { const from = Math.round(i * step * BEAT_RATE), to = Math.min(out.length, from + Math.round(len * BEAT_RATE)); for (let k = from; k < to; k++) out[k] += f((k - from) / BEAT_RATE) * Math.min(1, (k - from) / 24); };
  for (let i = 0; i < 4; i++) {
    // Someone else could use the noise in between.
    seed = start += 7919;
    if (at(s.kick, i) === "x") put(i, 0.3, t => { const w = TAU * (48 * t + 95 * (1 - Math.exp(-t * 34)) / 34); return Math.sin(w) * Math.exp(-t * 11) * 0.95 + Math.exp(-t * 420) * hiss() * 0.25; });
    yield;
    if (at(s.snare, i) === "x") { let low = 0; put(i, 0.22, t => { const h = hiss(); low += (h - low) * 0.32; return (h - low) * Math.exp(-t * 21) * 0.5 + Math.sin(TAU * 196 * t) * Math.exp(-t * 30) * 0.42; }); }
    yield;
    if (at(s.clap, i) === "x") { let low = 0, band = 0; put(i, 0.2, t => { const env = (t < 0.028 ? Math.exp(-((t % 0.0095) * 330)) : Math.exp(-(t - 0.028) * 26)); band += 0.5 * (hiss() - low - 0.7 * band); low += 0.28 * band; return band * env * 0.75; }); }
    yield;
    if (at(s.hat, i) === "x") { let old = 0; put(i, 0.06, t => { const h = hiss(), v = h - old; old = h; return v * Math.exp(-t * 85) * 0.17; }); }
    yield;
    if (at(s.shake, i) === "x") { let old = 0; put(i, 0.075, t => { const h = hiss(), v = h - old * 0.8; old = h; return v * Math.sin(Math.min(1, t / 0.05) * Math.PI) * 0.15; }); }
    yield;
    const tom = digit(at(s.tom, i)); if (tom >= 0) put(i, 0.32, t => { const f = 74 * 2 ** (tom / 12); return Math.sin(TAU * (f * t + (f * 0.55 * (1 - Math.exp(-t * 26))) / 26)) * Math.exp(-t * 9) * 0.95 + hiss() * Math.exp(-t * 260) * 0.2; });
    yield;
    const bass = digit(at(s.bass, i)); if (bass >= 0) { const f = pitch(s, bass, 1); let low = 0; put(i, 0.3, t => { const p = (f * t) % 1, raw = 2 * p - 1 + (p < 0.5 ? 0.5 : -0.5); low += (raw - low) * (0.07 + 0.2 * Math.exp(-t * 13)); return low * Math.exp(-t * 6.5) * 0.52; }); }
    yield;
    const pluck = digit(at(s.pluck, i)); if (pluck >= 0) { const f = pitch(s, pluck); put(i, 0.38, t => (Math.sin(TAU * f * t) * Math.exp(-t * 9) + 0.42 * Math.sin(TAU * f * 3.98 * t) * Math.exp(-t * 26)) * 0.34); }
    yield;
    const bell = digit(at(s.bell, i)); if (bell >= 0) { const f = pitch(s, bell); put(i, 0.4, t => (Math.sin(TAU * f * t + 1.6 * Math.exp(-t * 9) * Math.sin(TAU * f * 3.5 * t)) * Math.exp(-t * 7)) * 0.2); }
    yield;
    const organ = digit(at(s.organ, i)); if (organ >= 0) put(i, 0.24, t => [0, 2, 4].reduce((v, k) => { const f = pitch(s, organ + k); return v + Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2 * t) + 0.25 * Math.sin(TAU * f * 3 * t); }, 0) * 0.085 * Math.min(1, t * 90) * Math.min(1, (0.24 - t) * 30));
    yield;
    const horn = digit(at(s.horn, i)); if (horn >= 0) { const f = pitch(s, horn); let a = 0; put(i, id === "drum" ? 0.75 : 0.42, t => { const bend = 1 + 0.06 * Math.exp(-t * 18) + 0.006 * Math.sin(TAU * 5.5 * t), raw = [1, 1.006, 1.498, 2.003].reduce((v, k) => v + (((f * k * bend * t) % 1) * 2 - 1), 0) / 4; a += (raw - a) * (0.12 + 0.3 * Math.min(1, t * 14)); return a * Math.min(1, t * 60) * Math.exp(-t * 3.6) * 0.75; }); }
    yield;
  }
  // A soft limit so loud beats do not crackle.
  for (let k = 0; k < out.length; k++) out[k] = Math.tanh(out[k] * 0.95) * 0.86 * Math.min(1, (out.length - k) / 900);
  return out;
}
/** The same all at once. */
export function beat(id: string, n: number): Float32Array { const work = mixing(id, n); for (;;) { const r = work.next(); if (r.done) return r.value; } }
