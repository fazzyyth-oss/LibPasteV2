/** Everything that has its own sound in the Crystal pack. */
export const NOTES = ["press", "on", "off", "open", "close", "into", "back", "next", "prev", "key", "del", "star", "unstar", "nope", "notify"] as const;
export type Note = (typeof NOTES)[number];
export const CRYSTAL_RATE = 32000;

/** One small glass bell: when it starts and its pitch and how loud it is and how fast it fades. */
type Bell = [at: number, pitch: number, loud: number, fade: number];
// All of them come from the same scale so whatever you press sounds good together.
const B4 = 493.88, E5 = 659.26, GS5 = 830.61, B5 = 987.77, CS6 = 1108.73, E6 = 1318.51, FS6 = 1479.98, GS6 = 1661.22, B6 = 1975.53, E7 = 2637.02;
const TUNES: Record<Note, { bells: Bell[]; room: number; long: number; loud: number }> = {
  press: { bells: [[0, E6, 1, 26]], room: 0.16, long: 0.28, loud: 0.62 },
  on: { bells: [[0, B5, 0.75, 22], [0.07, FS6, 1, 13]], room: 0.24, long: 0.5, loud: 0.75 },
  off: { bells: [[0, FS6, 0.75, 26], [0.07, B5, 0.9, 18]], room: 0.2, long: 0.42, loud: 0.62 },
  open: { bells: [[0, E5, 0.6, 9], [0.055, B5, 0.7, 8], [0.11, E6, 0.85, 7], [0.18, GS6, 1, 5.5]], room: 0.42, long: 1.05, loud: 0.8 },
  close: { bells: [[0, GS6, 0.7, 14], [0.05, E6, 0.75, 12], [0.1, B5, 0.8, 10], [0.155, E5, 0.8, 9]], room: 0.3, long: 0.65, loud: 0.6 },
  into: { bells: [[0, GS5, 0.65, 24], [0.045, CS6, 0.9, 17]], room: 0.24, long: 0.42, loud: 0.62 },
  back: { bells: [[0, CS6, 0.75, 26], [0.045, GS5, 0.85, 19]], room: 0.2, long: 0.38, loud: 0.56 },
  next: { bells: [[0, E6, 0.6, 38], [0.032, GS6, 0.8, 30]], room: 0.14, long: 0.26, loud: 0.48 },
  prev: { bells: [[0, GS6, 0.6, 38], [0.032, E6, 0.8, 30]], room: 0.14, long: 0.26, loud: 0.48 },
  key: { bells: [[0, CS6, 1, 60]], room: 0.08, long: 0.14, loud: 0.44 },
  del: { bells: [[0, GS5, 1, 55]], room: 0.08, long: 0.15, loud: 0.44 },
  star: { bells: [[0, E6, 0.6, 14], [0.06, B6, 0.8, 10], [0.12, E7, 0.7, 8]], room: 0.4, long: 0.8, loud: 0.62 },
  unstar: { bells: [[0, B6, 0.6, 20], [0.06, E6, 0.8, 16]], room: 0.22, long: 0.4, loud: 0.5 },
  nope: { bells: [[0, B4, 1, 30], [0.1, B4 * 0.9438, 1, 22]], room: 0.1, long: 0.36, loud: 0.62 },
  notify: { bells: [[0, B5, 0.8, 8], [0.13, E6, 0.75, 8], [0.13, GS6, 0.5, 7], [0.13, E5, 0.3, 7]], room: 0.45, long: 1.2, loud: 0.8 },
};

/** Draws one sound of the pack as numbers from minus 1 to 1. */
export function crystal(note: Note): Float32Array { const work = pour(note); for (;;) { const r = work.next(); if (r.done) return r.value; } }

/** The same in small steps so nobody feels it. */
export function* pour(note: Note): Generator<void, Float32Array> {
  const { bells, room, long, loud } = TUNES[note], R = CRYSTAL_RATE, n = Math.round(long * R), dry = new Float32Array(n), out = new Float32Array(n);
  for (const [at, pitch, power, fade] of bells) {
    // A pure tone that swells for a moment and a few quiet higher ones that are gone quickly. That is what makes it sound like glass.
    for (const [times, share, quick] of [[1, 1, 1], [2.003, 0.2, 1.9], [3.01, 0.075, 3.2], [5.43, 0.05, 9]]) {
      const f = pitch * times;
      if (f > R * 0.42) continue;
      yield;
      const step = (f / R) * Math.PI * 2, c = 2 * Math.cos(step), slow = Math.exp((-fade * quick) / R), start = Math.round(at * R);
      let a = -Math.sin(step), b = 0, env = power * share;
      for (let i = start, k = 0; i < n && env > 2e-5; i++, k++) { dry[i] += b * env * (k < 110 ? k / 110 : 1); env *= slow; const next = c * b - a; a = b; b = next; }
    }
  }
  // A small soft room behind it.
  for (const [ms, keep] of [[29.7, 0.62], [37.1, 0.58], [41.1, 0.55], [47.3, 0.5]]) {
    yield;
    const d = Math.round((ms * R) / 1000), line = new Float32Array(d); let low = 0;
    for (let i = 0, at = 0; i < n; i++, at = at + 1 === d ? 0 : at + 1) { const v = line[at]; low += (v - low) * 0.45; line[at] = dry[i] + low * keep; out[i] += v * room * 0.3; }
  }
  let top = 1e-6;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(out[i] += dry[i]));
  // No hard edge at the end.
  for (let i = 0, end = n * 0.35; i < n; i++) { const left = Math.min(1, (n - 1 - i) / end); out[i] *= (loud / top) * left * left * (3 - 2 * left); }
  return out;
}
