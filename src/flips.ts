import { cross, facing, flat, HELD, type Fist } from "./fist.ts";
import { around, KINDS, still, turn, type Kind, type Move, type P2, type Turn } from "./knives.ts";
import { add, conj, length, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";

export interface Hold { rot: Quat; at: V3 }
/** How a knife sits in a right hand at one moment. fold says how far the moving parts are folded in and fingers how closed the index and the middle finger and the thumb are. */
export interface Stay extends Hold { size: number; fold: P2; fingers: V3 }

const TAU = Math.PI * 2, mm = (p: P2, big: number): V3 => [(p[0] * big) / 1000, (p[1] * big) / 1000, 0];
const unit = (v: V3): V3 => times(v, 1 / (length(v) || 1)), between = (a: V3, b: V3, k: number): V3 => add(a, times(sub(b, a), k));
/** From 0 to 1 while t goes from a to b. */
export const ramp = (t: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Up and later down again. */
const bump = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) - ramp(t, c, d);
/** Gets fast and stays fast and gets slow again. */
export const glide = (t: number, a: number, b: number, soft = 0.24) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a))), top = 1 / (1 - soft);
  return k < soft ? (top * k * k) / (2 * soft) : k > 1 - soft ? 1 - (top * (1 - k) ** 2) / (2 * soft) : top * (k - soft / 2);
};
/** Goes a bit too far and comes back like something heavy. */
const settle = (t: number, at: number, much: number) => (t <= at ? 0 : Math.sin((t - at) * 26) * Math.exp((at - t) * 11) * much);

/** Thumb of a closed hand. It lies over the other fingers. */
const THUMB = 0.85, CLOSED: V3 = [HELD, HELD, THUMB];
/** How far the blade leans from the thumb to the front. The last one looks out of the other end of the fist. */
const LEAN = [0.66, 0.12, 0.2], PUNCH = [0.05, 0.42, -0.42];

/** How the knife sits there while nothing happens. slip moves the handle inside the hand. */
function held(k: Kind, grip: number, fist: Fist, big: number, slip = 0): Hold {
  if (k.pair) { const a = PUNCH[grip] ?? PUNCH[0]; return { rot: facing([0, Math.sin(a), Math.cos(a)], [0, Math.cos(a), -Math.sin(a)]), at: [0, 0, 0] }; }
  // It never leans out of the hand between fingers that are far apart.
  const a = Math.min(LEAN[grip] ?? LEAN[0], Math.asin(Math.min(1, (0.012 * fist.fit) / fist.half))), down = grip === 2, c = Math.cos(a), s = Math.sin(a), rot = down ? facing([0, -c, s], [0, -s, -c]) : facing([0, c, s], [0, s, -c]);
  // Both fingers go around the end of the handle that is close to the blade.
  return { rot, at: times(rotate(rot, [(k.guard * big) / 1000 - fist.half - 0.017 * fist.fit, (k.middle / 1000 + slip) * big, 0]), -1) };
}

/** The ring goes around the index finger. loose is 0 while the rest is inside the fist and 1 when it swings around that finger. */
function ringed(k: Kind, grip: number, fist: Fist, big: number, curl: number, loose: number, angle: number, roll = 0): Hold {
  const ring = mm(k.rings![0].at, big), to = sub(mm([k.guard - 57, k.middle], big), ring), lean = Math.atan2(to[1], to[0]), f = fist.finger("index", curl), on = between(f[1], f[2], 0.5), along = unit(sub(f[2], f[1]));
  const way = unit(between(unit(sub([0, -fist.half, 0], on)), flat([0, -1, 0], along), loose)), z = times(flat(along, way), grip === 2 ? 1 : -1), up = cross(z, way), a = angle - lean, c = Math.cos(a), s = Math.sin(a);
  const x = add(times(way, c), times(up, s)), y = add(times(way, -s), times(up, c)), rot = qmul(facing(x, y), turn(0, roll));
  return { rot, at: sub(on, rotate(rot, ring)) };
}

/** Turns it in its own plane around one spot of it and moves that spot. roll shows the other side. */
function swing(h: Hold, spot: V3, angle: number, move: V3 = [0, 0, 0], roll = 0): Hold {
  const rot = qmul(h.rot, qmul(turn(0, roll), turn(2, angle)));
  return { rot, at: sub(add(add(h.at, rotate(h.rot, spot)), move), rotate(rot, spot)) };
}

// ---- parts that move ---

const A: P2 = [0.058, -0.0085], B: P2 = [0.058, 0.0085], FOLD: P2 = [0.06, 0.001];
const after = (a: Turn, b: Turn): Turn => ({ cos: a.cos * b.cos - a.sin * b.sin, sin: a.sin * b.cos + a.cos * b.sin, x: a.cos * b.x - a.sin * b.y + a.x, y: a.sin * b.x + a.cos * b.y + a.y });
/** 0 is open and 1 is folded away. A butterfly has two handles and both of them turn on their own. */
export function folded(kind: number, blade: number, handle = blade): Turn[] {
  const id = KINDS[kind].id;
  if (id === "butterfly") { const b = around(A, Math.PI * blade); return [still, b, after(b, around(B, -Math.PI * handle))]; }
  return id === "flip" ? [still, around(FOLD, -3.02 * blade)] : [still];
}

// ---- moves ---

export const DRAW = 460, LOOK = 3400;
/** How long a knife is in the air. */
export const AIR = 360;
/** Nobody throws a knife with a hand that looks down. */
export const throws = (kind: number, grip: number, trick: number): boolean => (trick & 1) === 1 && (["bayonet", "huntsman"].includes(KINDS[kind].id) || (KINDS[kind].id === "karambit" && grip === 1));
/** Milliseconds. Every other trick is the second one. */
export const lasts = (kind: number, move: Move, trick: number): number => (move === "draw" ? (KINDS[kind].id === "butterfly" ? 760 : DRAW) : move === "inspect" ? LOOK : KINDS[kind].time[trick & 1]);

/** Where everything is during a move. t runs from 0 to 1. big is the size of the knife and point says how far the index finger points at something else. up is where the sky is for this hand. */
export function stay(kind: number, grip: number, fist: Fist, big: number, move: Move | null, trick: number, t: number, point = 0, up: V3 = [0, 1, 0]): Stay {
  const k = KINDS[kind], fit = fist.fit, onFinger = !!k.rings && k.id === "karambit" && grip !== 1, spot = mm(k.balance, big), second = (trick & 1) === 1;
  const out = (h: Hold, fingers: V3 = CLOSED, fold: P2 = [0, 0], size = 1): Stay => ({ ...h, size, fold, fingers });
  const loose = (o: number, index: number, middle: number, thumb: number): V3 => [HELD + (index - HELD) * o, HELD + (middle - HELD) * o, THUMB + (thumb - THUMB) * o];
  const ring = (curl: number, o: number, angle: number, roll = 0) => ringed(k, grip, fist, big, curl, o, angle, roll), hold = (slip = 0) => held(k, grip, fist, big, slip);
  // Where something lies on the open hand. along goes from the palm to the fingers and up to the thumb.
  const lies = (along: number, up = 0): V3 => { const a = fist.finger("index", 0), b = fist.finger("middle", 0); return add(between(times(add(a[0], b[0]), 0.5), times(add(a[2], b[2]), 0.5), along), [-0.027 * fit, up * fist.half, 0]); };
  /** Goes to a spot on the open hand with one spot of the knife. */
  const onto = (h: Hold, own: V3, to: V3, o: number): V3 => times(sub(to, add(h.at, rotate(h.rot, own))), o);
  if (!move) { const index = HELD * (1 - point); return out(onFinger ? ring(index, 0, 0) : hold(), [index, HELD, THUMB]); }

  if (move === "draw") {
    const size = 0.35 + 0.65 * ramp(t, 0, 0.35);
    if (onFinger) { const o = 1 - ramp(t, 0.62, 1), f = loose(o, 0.15, 0.85, 0.35); f[1] -= 0.6 * bump(t, 0.6, 0.72, 0.84, 0.98); return out(ring(f[0], o, -TAU * 1.25 * (1 - glide(t, -0.4, 0.86)) + settle(t, 0.86, 0.1)), f, undefined, size); }
    if (k.id === "butterfly") { const a = 1 - glide(t, 0.12, 0.6), b = 1 - glide(t, 0.36, 0.84); return out(swing(hold(-0.017 * a), mm([58, 0], big), 0.55 * bump(t, 0.1, 0.32, 0.5, 0.85) - settle(t, 0.84, 0.09)), loose(bump(t, -1, 0, 0.72, 0.96), 0.35, 0.25, 0.7), [a, b], size); }
    if (k.id === "flip") return out(swing(hold(), spot, 0.35 * bump(t, 0.2, 0.42, 0.5, 0.8) - settle(t, 0.7, 0.08)), loose(bump(t, -1, 0, 0.6, 0.9), 0.4, 0.5, 0.2), [1 - glide(t, 0.26, 0.72, 0.34), 0], size);
    const o = 1 - ramp(t, 0.55, 0.95), from = 1 - ramp(t, 0, 0.8), h = hold();
    return out(swing(h, spot, -2.6 * from + settle(t, 0.8, 0.08), onto(h, spot, lies(0.3), 1 - ramp(t, 0.4, 0.86))), loose(o, 0.2, 0.15, 0.3), undefined, size);
  }

  if (move === "inspect") {
    // It lies in the open hand and shows one side and then the other one.
    const o = bump(t, 0, 0.1, 0.88, 0.99), sway = Math.sin(t * 21) * 0.06 * o;
    if (onFinger) {
      const f = loose(o, 0.3, 0.8, 0.35); f[1] -= 0.55 * (bump(t, 0, 0.04, 0.07, 0.12) + bump(t, 0.86, 0.9, 0.95, 0.99));
      return out(ring(f[0], o, -1.9 * bump(t, 0.05, 0.16, 0.8, 0.9) + sway, 0.5 * bump(t, 0.08, 0.2, 0.4, 0.5) + Math.PI * ramp(t, 0.4, 0.52) + Math.PI * ramp(t, 0.78, 0.88)), f);
    }
    const roll = -0.6 * bump(t, 0.02, 0.14, 0.42, 0.54) + (TAU - 2.6) * ramp(t, 0.42, 0.55) + 2.6 * ramp(t, 0.84, 0.95), fold: P2 = [0, k.id === "butterfly" ? 0.12 * bump(t, 0.1, 0.2, 0.4, 0.5) : 0];
    return out(swing(hold(), mm([k.guard - 40, k.middle], big), 0.16 * o + sway, times([-0.022, 0.012, 0.012], o * fit), roll), loose(o, 0.45, 0.35, 0.3), fold);
  }

  if (onFinger) {
    const o = bump(t, 0, 0.13, 0.86, 0.98), f = loose(o, 0.12, HELD, 0.45);
    // The middle finger lets go of the handle for a moment and that is all.
    f[1] -= 0.72 * (bump(t, 0, 0.06, 0.12, 0.2) + bump(t, 0.8, 0.87, 0.92, 0.99));
    const angle = second ? -Math.PI * 3 * (glide(t, 0.1, 0.44) - glide(t, 0.6, 0.9)) + settle(t, 0.44, 0.16) * (t < 0.6 ? 1 : 0) : -TAU * 3 * glide(t, 0.09, 0.88);
    return out(ring(f[0], o, angle), f);
  }
  if (k.id === "butterfly") {
    if (second) {
      // The whole thing goes around the finger once while it folds and opens again.
      const o = bump(t, 0.02, 0.14, 0.84, 0.97), a = bump(t, 0.12, 0.4, 0.5, 0.76), b = bump(t, 0.06, 0.32, 0.58, 0.86), h = hold(-0.017 * a), own = mm([58, 0], big);
      return out(swing(h, own, -TAU * glide(t, 0.06, 0.86) + settle(t, 0.86, 0.1), onto(h, own, lies(0.45, 0.7), o)), loose(o, 0.3, 0.2, 0.35), [a, b]);
    }
    const a = glide(t, 0.06, 0.32) - glide(t, 0.44, 0.7), b = glide(t, 0, 0.24) - glide(t, 0.56, 0.84), flick = 0.6 * bump(t, 0.02, 0.18, 0.24, 0.42) - 0.55 * bump(t, 0.42, 0.56, 0.62, 0.86);
    return out(swing(hold(-0.017 * a), mm([58, 0], big), flick - settle(t, 0.84, 0.1)), loose(bump(t, 0, 0.1, 0.24, 0.36) + bump(t, 0.4, 0.5, 0.74, 0.92), 0.32, 0.2, 0.75), [a, b]);
  }
  if (k.id === "flip" && !second) {
    const shut = glide(t, 0.04, 0.38, 0.3) - glide(t, 0.56, 0.74, 0.34);
    return out(swing(hold(), spot, 0.3 * bump(t, 0.04, 0.2, 0.3, 0.46) - 0.42 * bump(t, 0.5, 0.6, 0.66, 0.84) - settle(t, 0.74, 0.1)), loose(bump(t, 0.02, 0.16, 0.76, 0.92), 0.45, 0.6, 0.15), [shut, 0]);
  }
  const palm = (turns: number, fold?: P2) => {
    // Lies on the open hand and turns there.
    const o = bump(t, 0, 0.13, 0.84, 0.97), h = hold();
    return out(swing(h, spot, -TAU * turns * glide(t, 0.06, 0.88) + settle(t, 0.88, 0.1) * Math.sign(turns), onto(h, spot, lies(0.35), o)), loose(o, 0.1, 0.08, 0.2), fold);
  };
  if (k.pair) return palm(second ? -1 : 2);
  if (k.id === "flip") return palm(1, [bump(t, 0.1, 0.36, 0.5, 0.74), 0]);
  if (k.id === "huntsman" && !second) return palm(2);
  if (!second) {
    // Into the other grip and back.
    const o = bump(t, 0, 0.1, 0.26, 0.36) + bump(t, 0.58, 0.68, 0.86, 0.96), half = glide(t, 0.04, 0.32) + glide(t, 0.62, 0.92), h = hold(), own = mm([k.guard - 34, k.middle], big);
    return out(swing(h, own, -Math.PI * half + settle(t, 0.32, 0.1) * (t < 0.6 ? 1 : 0) + settle(t, 0.92, 0.1), onto(h, own, lies(0.25), o)), loose(o, 0.25, 0.2, 0.25));
  }
  // Up in the air and around once and right back into the palm. It falls as fast as a real one.
  const from = 0.2, air = AIR / k.time[1], u = Math.max(0, Math.min(1, (t - from) / air)), high = 9.81 * 0.5 * (AIR / 1000) ** 2 * u * (1 - u), o = bump(t, 0.06, 0.22, from + air - 0.04, from + air + 0.12), dip = bump(t, 0, 0.12, 0.16, 0.24) * 0.014 + settle(t, from + air, 0.016), h = hold();
  return out(swing(h, spot, 0.2 * bump(t, 0, 0.12, 0.16, 0.24) - TAU * u + settle(t, from + air, 0.14), add(onto(h, spot, lies(0.2), o * (1 - 4 * u * (1 - u))), times(up, high - dip * fit))), loose(o, 0.15, 0.1, 0.15));
}

/** Halfway from one moment to another one. */
export function blend(a: Stay, b: Stay, k: number): Stay {
  if (k >= 1) return b;
  return { rot: toward(a.rot, b.rot, k), at: between(a.at, b.at, k), size: a.size + (b.size - a.size) * k, fold: [a.fold[0] + (b.fold[0] - a.fold[0]) * k, a.fold[1] + (b.fold[1] - a.fold[1]) * k], fingers: between(a.fingers, b.fingers, k) };
}

// ---- your own place for it ---

/** How far somebody moved a knife away from where it normally sits: millimeters and then degrees around every way. */
export type Fix = number[];
const FAR = 250;
export const isFix = (v: unknown): v is Fix => Array.isArray(v) && v.length === 6 && v.every((n, i) => Number.isInteger(n) && Math.abs(n) <= (i < 3 ? FAR : 180));
/** Everything that the knife does moves along. */
export function moved<T extends Hold>(h: T, fix: Fix | null | undefined): T {
  if (!fix) return h;
  const way: V3 = [fix[3], fix[4], fix[5]], a = length(way), q: Quat = a < 0.5 ? [0, 0, 0, 1] : [...times(way, Math.sin((a * Math.PI) / 360) / a), Math.cos((a * Math.PI) / 360)] as Quat;
  return { ...h, rot: qmul(q, h.rot), at: add(times([fix[0], fix[1], fix[2]], 0.001), rotate(q, h.at)) };
}
/** The way from where it normally sits to where somebody put it. Null when that is too far away. */
export function fixFor(rest: Hold, now: Hold): Fix | null {
  let q = qmul(now.rot, conj(rest.rot)); if (q[3] < 0) q = [-q[0], -q[1], -q[2], -q[3]];
  const n = Math.hypot(q[0], q[1], q[2]), a = (2 * Math.atan2(n, q[3]) * 180) / Math.PI, at = times(sub(now.at, rotate(q, rest.at)), 1000);
  const fix = [...at, ...[q[0], q[1], q[2]].map(v => (n > 1e-6 ? (v / n) * a : 0))].map(v => Math.round(v) + 0);
  return isFix(fix) ? fix : null;
}
