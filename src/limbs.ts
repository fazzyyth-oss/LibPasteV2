import { spin, type Paw, type Pose } from "./dance.ts";
import { cross, dot, facing, flat } from "./fist.ts";
import { add, conj, length, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";

/** An arm the way it hangs on the body when nobody moves it. Everything is seen from the body of a normal sized gorilla that looks along z. */
export interface Arm {
  /** Where it starts and how the bone turns that it hangs on. */
  root: V3; hold: Quat;
  /** Upper and lower arm at rest and the way from each one to the next. */
  upper: Quat; lower: Quat; long: V3; short: V3;
  /** From a hand that points along z with its back to x to the bone. */
  hand: Quat;
}
export interface Frame { left: Arm; right: Arm; /** From straight ahead to how the head bone sits. */ head: Quat; neck: V3 }
export interface Bent { upper: Quat; lower: Quat; hand: Quat; /** Where the elbow and the wrist are. */ elbow: V3; wrist: V3 }

const unit = (v: V3): V3 => { const n = length(v); return n > 1e-9 ? times(v, 1 / n) : [0, 0, 0]; };
const around = (axis: V3, a: number): Quat => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
const corner = (v: number) => Math.acos(Math.max(-1, Math.min(1, v)));
/** A direction that is square to the other one when the first idea does not work. */
const aside = (v: V3): V3 => unit(Math.abs(v[1]) < 0.9 ? cross(v, [0, 1, 0]) : cross(v, [1, 0, 0]));

/** How a hand turns when its fingers point along out and its back looks along back. */
export function grip(out: V3, back: V3, left: boolean): Quat {
  const z = unit(out); let x = flat(back, z); if (length(x) < 0.5) x = aside(z);
  // y goes to the side of the index finger. The back of a left hand is on the other side of that.
  const face: V3 = left ? times(x, -1) : x;
  return facing(face, cross(z, face));
}

/** Bends an arm the same way the game does it so it looks like every other gorilla. The hand never goes further than the arm. */
export function reach(arm: Arm, p: Paw, left: boolean): Bent {
  const u0 = qmul(arm.hold, arm.upper), l0 = qmul(u0, arm.lower), s = arm.root, e0 = add(s, rotate(u0, arm.long)), h0 = add(e0, rotate(l0, arm.short));
  const a = length(arm.long), b = length(arm.short), way = sub(p.at, s), far = Math.max(Math.abs(a - b) + 0.02, Math.min(a + b - 0.003, length(way) || 0.1)), to = length(way) > 1e-6 ? unit(way) : [0, -1, 0] as V3;
  const rest = unit(sub(h0, s)), up = unit(sub(e0, s)), angle0 = corner(dot(rest, up)), elbow0 = corner(dot(unit(sub(s, e0)), unit(sub(h0, e0))));
  const angle1 = corner((a * a + far * far - b * b) / (2 * a * far)), elbow1 = corner((a * a + b * b - far * far) / (2 * a * b));
  let axis = unit(cross(rest, up)); if (length(axis) < 0.5) axis = aside(rest);
  let over = unit(cross(rest, to)); if (length(over) < 0.5) over = aside(rest);
  let turn = qmul(around(over, corner(dot(rest, to))), around(axis, angle1 - angle0));
  if (p.bend) turn = qmul(around(to, (p.bend * Math.PI) / 180), turn);
  const u = qmul(turn, u0), l = qmul(turn, qmul(around(axis, elbow1 - elbow0), l0));
  const elbow = add(s, rotate(u, arm.long)), wrist = add(elbow, rotate(l, arm.short)), h = qmul(grip(p.out, p.back, left), arm.hand);
  return { upper: qmul(conj(arm.hold), u), lower: qmul(conj(u), l), hand: qmul(conj(l), h), elbow, wrist };
}

/** Hands of a pose seen from the body. */
const seen = (p: Pose, h: Paw): Paw => { if (p.rel) return h; const back = conj(spin(p.turn)); return { ...h, at: rotate(back, sub(h.at, p.body)), out: rotate(back, h.out), back: rotate(back, h.back) }; };
export const stand = (f: Frame, p: Pose) => ({ body: { pos: p.body, rot: spin(p.turn) }, head: qmul(spin(p.head), f.head), left: reach(f.left, seen(p, p.left), true), right: reach(f.right, seen(p, p.right), false) });

/** A frame made from the places of the bones. rot is how the body bone turns and size how big the gorilla is. Null when it is no gorilla. */
export interface Joint { pos: V3; rot: Quat }
export interface Bones { /** Which way is up for the whole gorilla. */ up?: V3; body: Joint; head: Joint; left: Joint[]; right: Joint[]; /** The knuckles of the index and the middle finger. */ knuckles: { left: [V3, V3]; right: [V3, V3] }; /** How the upper and lower arm are turned at rest compared to the bone before. */ rest: { left: [Quat, Quat]; right: [Quat, Quat] } | null }
/** Between the shoulders and from the body to the middle of them. */
const WIDE = 0.26, HIGH = 0.3634, BACK = -0.016, /** The upper and the lower arm together. */ ARM = 0.7879;
export function measure(b: Bones): { frame: Frame; size: number; /** From straight ahead to how the body bone turns. */ body: Quat; /** Where the body bone sits compared to where the dances have it. */ base: V3 } | null {
  // left and right are the bone that the arm hangs on and the upper arm and the lower one and the hand.
  const l = b.left[1].pos, r = b.right[1].pos, wide = length(sub(r, l)), mid = times(add(l, r), 0.5), high = length(sub(mid, b.body.pos));
  if (!(wide > 0.001)) return null;
  // Some games put the middle of the body somewhere else. Then the arms tell how big it is and the gorilla itself where up is.
  const usual = Math.abs(high / wide / (HIGH / WIDE) - 1) <= 0.2, along = (s: Joint[]) => length(sub(s[2].pos, s[1].pos)) + length(sub(s[3].pos, s[2].pos));
  const size = usual ? wide / WIDE : (along(b.left) + along(b.right)) / 2 / ARM, x = unit(sub(r, l)), lean = Math.atan2(BACK, HIGH), up = usual ? flat(sub(mid, b.body.pos), x) : flat(b.up ?? [0, 1, 0], x);
  if (!(size > 0.001) || length(up) < 0.5) return null;
  // The shoulders sit a tiny bit behind the middle.
  const z0 = cross(x, up), y = usual ? add(times(up, Math.cos(lean)), times(z0, -Math.sin(lean))) : up, look = facing(x, unit(y)), back = conj(look);
  const hips = usual ? b.body.pos : sub(mid, times(rotate(look, [0, HIGH, BACK]), size)), at = (p: V3): V3 => times(rotate(back, sub(p, hips)), 1 / size);
  const arm = (side: "left" | "right"): Arm | null => {
    const [hold, upper, lower, hand] = b[side], rest = b.rest?.[side], h = conj(hold.rot);
    const long = times(rotate(conj(upper.rot), sub(lower.pos, upper.pos)), 1 / size), short = times(rotate(conj(lower.rot), sub(hand.pos, lower.pos)), 1 / size);
    if (length(long) < 0.15 || length(short) < 0.15 || length(long) > 0.8 || length(short) > 0.8) return null;
    const [one, two] = b.knuckles[side], out = unit(sub(times(add(one, two), 0.5), hand.pos)), thumb = flat(sub(one, two), out), palm = facing(cross(thumb, out), thumb);
    return { root: at(upper.pos), hold: qmul(back, hold.rot), upper: rest?.[0] ?? qmul(h, upper.rot), lower: rest?.[1] ?? qmul(conj(upper.rot), lower.rot), long, short, hand: qmul(conj(palm), hand.rot) };
  };
  const left = arm("left"), right = arm("right");
  return left && right ? { frame: { left, right, head: HEAD, neck: at(b.head.pos) }, size, body: qmul(back, b.body.rot), base: at(b.body.pos) } : null;
}
/** The head bone leans a bit forward at rest. */
const HEAD: Quat = [Math.sin(0.07332), 0, 0, Math.cos(0.07332)];

/** The gorilla that the dances were made with. */
export const NORMAL: Frame = (() => {
  const arm = (s: 1 | -1): Arm => ({ root: [0.13 * s, 0.363, -0.016], hold: [-0.5398, -0.3504 * s, -0.2341 * s, 0.7287], upper: [-0.3663, 0.6023 * s, -0.6076 * s, 0.366], lower: [-0.0622, -0.9336 * s, -0.1561 * s, 0.3165], long: [0, 0.4062, 0], short: [0, 0.3817, 0], hand: [-0.0453, -0.7177 * s, -0.6794 * s, 0.1458] });
  return { left: arm(-1), right: arm(1), head: HEAD, neck: [0, 0.3974, 0] };
})();
