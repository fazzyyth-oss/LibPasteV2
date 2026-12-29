/** The two sounds that you hear when LibPaste starts. Every number is made right here so they belong to nobody else. */
export const JINGLE_RATE = 24000;
/** When the letters pop in the big one. */
export const POP_AT = 1;
const TAU = Math.PI * 2, R = JINGLE_RATE;
const E = 164.81, note = (steps: number) => E * 2 ** (steps / 12);

type Put = (at: number, len: number, f: (t: number) => number) => Generator<void>;
/** So many numbers in one go. */
const BITE = 5000;
function* cook(long: number, room: number, top: number, play: (put: Put, hiss: () => number) => Generator<void>): Generator<void, Float32Array> {
  const n = Math.round(long * R), dry = new Float32Array(n), out = new Float32Array(n); let seed = 4242;
  const hiss = () => { seed = (seed * 48271) % 2147483647; return seed / 1073741823.5 - 1; };
  yield* play(function* (at, len, f) { const from = Math.round(at * R), to = Math.min(n, from + Math.round(len * R)); for (let k = from; k < to;) { for (const stop = Math.min(to, k + BITE); k < stop; k++) dry[k] += f((k - from) / R) * Math.min(1, (k - from) / 30, (to - k) / 200); yield; } }, hiss);
  // A big soft room.
  for (const [ms, keep] of [[31.3, 0.78], [36.7, 0.76], [43.9, 0.73], [51.1, 0.7]]) {
    yield; const d = Math.round((ms * R) / 1000), line = new Float32Array(d); let low = 0;
    for (let i = 0, at = 0; i < n; i++, at = at + 1 === d ? 0 : at + 1) { const v = line[at]; low += (v - low) * 0.4; line[at] = dry[i] + low * keep; out[i] += v * room * 0.28; if (i % 20000 === 19999) yield; }
  }
  yield; let most = 1e-6; const rest = (i: number) => i % 20000 === 19999;
  for (let i = 0; i < n; i++) { out[i] = Math.tanh((out[i] + dry[i]) * 0.8); most = Math.max(most, Math.abs(out[i])); if (rest(i)) yield; }
  yield;
  for (let i = 0, end = n * 0.3; i < n; i++) { const left = Math.min(1, (n - 1 - i) / end); out[i] *= (top / most) * left * left * (3 - 2 * left); if (rest(i)) yield; }
  return out;
}
/** A saw that is a bit out of tune with itself and gets darker while it fades. */
const warm = (f: number, open: number, gone: number, loud: number) => { let low = 0, mid = 0; return (t: number) => { const raw = ((f * 1.004 * t) % 1) + ((f * 0.996 * t + 0.37) % 1) - 1; low += (raw - low) * (0.04 + open * Math.exp(-t * 3.2)); mid += (low - mid) * 0.6; return mid * Math.exp(-t * gone) * loud; }; };
const glass = (f: number, gone: number, loud: number) => (t: number) => (Math.sin(TAU * f * t) * Math.exp(-t * gone) + 0.22 * Math.sin(TAU * f * 2.003 * t) * Math.exp(-t * gone * 1.9) + 0.09 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t * gone * 3.4)) * loud;

/** The big one. The lines draw themselves for a second and then everything pops. */
export function* opening(): Generator<void, Float32Array> {
  return yield* cook(3.6, 0.9, 0.95, function* (put, hiss) {
    // A neon tube that turns on.
    let hum = 0; yield* put(0, 0.95, t => { const on = t < 0.05 || (t > 0.09 && t < 0.13) || t > 0.18 ? 1 : 0.06, raw = ((110 * t) % 1) * 2 - 1; hum += (raw * on - hum) * 0.3; return hum * 0.12 * (1 - t * 0.6); });
    // Air that gets higher and louder.
    let low = 0, band = 0; yield* put(0, 0.965, t => { const f = Math.tan((Math.PI * (320 + 5400 * t * t * t)) / R), v = (band + f * (hiss() - low)) / (1 + f * (f + 0.45)), w = low + f * v; band = 2 * v - band; low = 2 * w - low; return v * 0.5 * t * t; });
    let climb = 0, dull = 0; yield* put(0.1, 0.865, t => { climb += (note(-12) * 2 ** (2 * (t / 0.865) ** 2)) / R; const raw = (climb % 1) + ((climb * 1.007) % 1) - 1; dull += (raw - dull) * (0.05 + 0.3 * t); return dull * 0.42 * (t / 0.865) ** 2; });
    // Pop.
    yield* put(POP_AT, 0.9, t => Math.sin(TAU * (43 * t + (122 * (1 - Math.exp(-t * 21))) / 21)) * Math.exp(-t * 5.2) * 1.5 + Math.exp(-t * 380) * hiss() * 0.7);
    let old = 0; yield* put(POP_AT, 1.8, t => { const h = hiss(), v = h - old * 0.85; old = h; return v * Math.exp(-t * 4.2) * 0.17; });
    for (const [k, loud] of [[-12, 0.6], [0, 0.42], [7, 0.4], [12, 0.36], [16, 0.34], [19, 0.3], [26, 0.2]] as const) { yield* put(POP_AT, 2.5, warm(note(k), 0.42, 1.55, loud)); }
    for (const [i, k] of [24, 28, 31, 36, 40, 43, 48].entries()) { yield* put(POP_AT + i * 0.095, 1.7, glass(note(k), 4 - i * 0.2, 0.3 - i * 0.022)); }
  });
}

/** The short one. It is over in about half a second and only says that everything is ready. */
export function* hello(): Generator<void, Float32Array> {
  return yield* cook(0.8, 0.5, 0.85, function* (put, hiss) {
    yield* put(0, 0.2, t => Math.sin(TAU * (62 * t + (60 * (1 - Math.exp(-t * 30))) / 30)) * Math.exp(-t * 17) * 0.55 + Math.exp(-t * 500) * hiss() * 0.2);
    for (const k of [7, 12]) { yield* put(0, 0.3, warm(note(k), 0.35, 10, 0.4)); }
    for (const k of [12, 16, 19]) { yield* put(0.13, 0.6, warm(note(k), 0.4, 6.5, 0.36)); }
    yield* put(0, 0.35, glass(note(31), 15, 0.4));
    yield* put(0.13, 0.6, glass(note(36), 8.5, 0.46)); yield* put(0.13, 0.6, glass(note(40), 8.5, 0.3)); yield* put(0.2, 0.5, glass(note(48), 10, 0.14));
  });
}
