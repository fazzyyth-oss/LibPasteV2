import { AIR } from "./flips.ts";
import { KINDS, type Move } from "./knives.ts";

/** The sounds of a knife. All of them are only numbers so nobody else owns them. */
export const STEEL = ["draw", "swish", "clack", "snap", "catch", "thunk", "clang"] as const;
export type Steel = (typeof STEEL)[number];
export const STEEL_RATE = 24000;

/** Pitch and how fast it fades and how loud it is. */
type Bar = [pitch: number, fade: number, loud: number];
const BARS: Record<Steel, Bar[]> = {
  draw: [[2740, 13, 0.5], [3910, 11, 0.8], [5230, 14, 0.7], [6870, 18, 0.5], [8450, 24, 0.35]],
  swish: [],
  clack: [[1860, 95, 0.8], [2790, 80, 1], [4230, 105, 0.8], [6120, 140, 0.5]],
  snap: [[910, 70, 0.9], [1730, 60, 1], [2960, 75, 0.8], [4710, 100, 0.6], [6900, 130, 0.35]],
  // A blade that goes into wood and shakes a bit.
  thunk: [[118, 26, 2.6], [206, 34, 1.9], [388, 48, 1.1], [940, 30, 0.32], [2210, 22, 0.22], [3480, 26, 0.13]],
  // Two blades.
  clang: [[1480, 11, 0.55], [2390, 9, 0.9], [3320, 10, 1], [4480, 13, 0.8], [5910, 17, 0.55], [7650, 24, 0.35]],
  catch: [[230, 44, 1.5], [410, 58, 1], [760, 85, 0.6], [2480, 55, 0.16], [3870, 70, 0.1]],
};
const LONG: Record<Steel, number> = { draw: 0.46, swish: 0.2, clack: 0.11, snap: 0.15, catch: 0.14, thunk: 0.34, clang: 0.62 };

/** Hits a few bars of steel with a bit of noise and listens to them. */
export function steel(name: Steel): Float32Array {
  const n = Math.round(LONG[name] * STEEL_RATE), out = new Float32Array(n), push = new Float32Array(n); let seed = 7 + STEEL.indexOf(name) * 1009, low = 0, band = 0, soft = 0;
  for (let i = 0; i < n; i++) {
    seed = (seed * 48271) % 2147483647; const hiss = seed / 1073741823.5 - 1, t = i / STEEL_RATE, k = i / n;
    if (name === "swish" || name === "draw") {
      // Air that goes by and at the start of the other one a blade that slides out.
      const slide = name === "draw", u = slide ? Math.min(1, t / 0.12) : k, f = Math.tan((Math.PI * (slide ? 2600 + 4200 * u : 380 + 1250 * Math.sin(Math.PI * u))) / STEEL_RATE), damp = slide ? 0.5 : 0.6, loud = slide ? (u < 1 ? Math.sin(Math.PI * u) ** 0.7 : 0) : Math.sin(Math.PI * u) ** 2;
      // A filter that stays calm at every pitch.
      const v = (band + f * (hiss - low)) / (1 + f * (f + damp)), w = low + f * v; band = 2 * v - band; low = 2 * w - low; soft += (v - soft) * (slide ? 1 : 0.42);
      push[i] = soft * loud; out[i] = push[i] * (slide ? 0.7 : 1);
    } else {
      const second = name === "catch" || name === "thunk" ? 9 : name === "clang" ? 0.031 : name === "clack" ? 0.013 : 0.022, hit = Math.exp(-t * 900) + (t > second ? 0.55 * Math.exp((second - t) * 900) : 0);
      push[i] = hiss * hit; out[i] = push[i] * (name === "catch" ? 0.25 : name === "thunk" ? 0.8 : 0.5);
    }
  }
  for (const [pitch, fade, loud] of BARS[name]) { const w = (2 * Math.PI * pitch) / STEEL_RATE, r = Math.exp(-fade / STEEL_RATE), c = 2 * r * Math.cos(w), d = r * r, g = loud * Math.sin(w) * (name === "draw" ? 0.05 : 0.6); let a = 0, b = 0; for (let i = 0; i < n; i++) { const v = c * a - d * b + push[i] * g; b = a; a = v; out[i] += v; } }
  let top = 1e-6; for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] = (out[i] / top) * 0.9 * Math.min(1, i / 12, (n - i) / 400);
  return out;
}

export type Cue = [at: number, sound: Steel, loud: number];
/** What a move sounds like and when. The times fit to the moves in flips.ts. */
export function cues(kind: number, grip: number, move: Move, trick: number): Cue[] {
  const { id } = KINDS[kind], second = (trick & 1) === 1;
  if (move === "inspect") return [[0.03, "swish", 0.35], [0.45, "swish", 0.4], [0.94, "catch", 0.5]];
  if (move === "draw") return id === "butterfly" ? [[0.02, "swish", 0.5], [0.58, "clack", 0.8], [0.84, "clack", 1]] : id === "flip" ? [[0.05, "swish", 0.5], [0.7, "snap", 1]] : [[0.01, "draw", 0.9], [0.84, "catch", 0.7]];
  if (id === "karambit" && grip !== 1) return second ? [[0.14, "swish", 0.9], [0.28, "swish", 0.9], [0.62, "swish", 0.9], [0.76, "swish", 0.9], [0.9, "catch", 1]] : [[0.12, "swish", 0.8], [0.34, "swish", 1], [0.58, "swish", 1], [0.88, "catch", 1]];
  if (id === "butterfly") return second ? [[0.16, "swish", 0.8], [0.38, "clack", 0.8], [0.46, "swish", 0.8], [0.76, "clack", 0.8], [0.86, "clack", 1]] : [[0.05, "swish", 0.7], [0.3, "clack", 1], [0.48, "swish", 0.7], [0.7, "clack", 0.8], [0.84, "clack", 1]];
  if (id === "flip") return second ? [[0.12, "swish", 0.7], [0.36, "clack", 0.9], [0.52, "swish", 0.8], [0.74, "snap", 0.9], [0.9, "catch", 0.7]] : [[0.36, "clack", 1], [0.56, "swish", 0.8], [0.73, "snap", 1]];
  if ((id === "bayonet" || id === "karambit") && !second) return [[0.1, "swish", 0.8], [0.31, "catch", 0.9], [0.68, "swish", 0.8], [0.91, "catch", 1]];
  if (id === "daggers") return second ? [[0.3, "swish", 0.9], [0.88, "catch", 1]] : [[0.16, "swish", 0.9], [0.46, "swish", 0.9], [0.88, "catch", 1]];
  if (id === "huntsman" && !second) return [[0.16, "swish", 0.9], [0.46, "swish", 0.9], [0.88, "catch", 1]];
  // Up in the air and back again.
  return [[0.2, "swish", 1], [0.2 + AIR / KINDS[kind].time[1], "catch", 1]];
}
