import { add, conj, length, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import type { Pose } from "./world.ts";

/** One finger of a gorilla. Everything is seen from the palm at normal size. */
export interface Finger {
  start: V3; base: Quat;
  /** The way from every bone to the next one seen from that bone. The last one goes to the tip. */
  steps: V3[];
  /** How the game turns every bone when the finger is open and when it is closed. */
  open: Quat[]; closed: Quat[];
}
export interface Bones { index: Finger; middle: Finger; thumb: Finger | null }

/** How far fingers close around something. */
export const HELD = 0.92;
const unit = (v: V3): V3 => { const n = length(v); return n > 1e-9 ? times(v, 1 / n) : [0, 0, 0]; };
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** What is left of a way when everything along the other one is gone. */
export const flat = (v: V3, off: V3): V3 => unit(sub(v, times(off, dot(v, off))));
const middle = (...all: V3[]): V3 => times(all.reduce(add), 1 / all.length);

/** The turn that puts the x and y of something on these two ways. */
export function facing(x: V3, y: V3): Quat {
  const z = cross(x, y), m = x[0] + y[1] + z[2];
  if (m > 0) { const s = Math.sqrt(m + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

/** Where the joints of a finger are and the tip at the end. */
export function joints(f: Finger, curl: number): V3[] {
  const out = [f.start]; let rot = f.base;
  f.steps.forEach((step, i) => { rot = qmul(rot, toward(f.open[i], f.closed[i], curl)); out.push(add(out[i], rotate(rot, step))); });
  return out;
}

/** What fits into a closed hand. Things are placed as if it was a right hand: x is the back of the hand and y the side with the thumb and z where open fingers point. The middle is where both fingers go around it. */
export class Fist {
  private pos: V3; private rot: Quat;
  /** The fingers of a left hand close to the other side. */
  private left: boolean;
  /** Half of the way from one finger to the other one. */
  readonly half: number;
  /** How big things have to be for this hand. 1 is the hand that they are made for. */
  readonly fit: number;

  private constructor(readonly bones: Bones, pos: V3, rot: Quat, left: boolean, half: number, long: number) { this.pos = pos; this.rot = rot; this.left = left; this.half = half; this.fit = Math.max(0.85, Math.min(1.6, 0.6 * (long / 0.093) + 0.4 * (half / 0.02))); }

  /** Null when these cannot be fingers. */
  static of(bones: Bones): Fist | null {
    const { index, middle: other } = bones, a = joints(index, HELD), b = joints(other, HELD), open = [joints(index, 0), joints(other, 0)];
    const long = [index, other].map(f => f.steps.reduce((n, s) => n + length(s), 0));
    if (a.length < 4 || b.length < 4 || !long.every(n => n > 0.02 && n < 0.4)) return null;
    // The hollow of every finger. Something long goes through both of them.
    const one = middle(...a.slice(0, 3)), two = middle(...b.slice(0, 3)), gap = length(sub(one, two)), row = sub(a[0], b[0]);
    if (gap < 0.006 || gap > 0.15 || length(row) < 0.004) return null;
    // Two fingers that do not close the same way would tilt it a lot.
    let y = unit(sub(one, two)); if (dot(y, unit(row)) < 0.8) y = unit(add(y, unit(row)));
    const out = unit(add(sub(open[0][3], open[0][0]), sub(open[1][3], open[1][0]))), knuckles = middle(a[0], b[0]), wrist = unit(knuckles);
    // Open fingers of a gorilla still bend a bit so the way from the wrist counts more.
    const z = flat(length(knuckles) > 0.015 && dot(wrist, out) > 0.4 ? add(wrist, times(out, 0.6)) : out, y);
    if (length(z) < 0.5) return null;
    const x = cross(y, z), way = (f: V3[], from: V3[]) => sub(sub(f[2], f[0]), sub(from[2], from[0])), close = dot(add(way(a, open[0]), way(b, open[1])), x);
    if (Math.abs(close) < 0.004) return null;
    return new Fist(bones, middle(one, two), facing(x, y), close > 0, gap / 2, (long[0] + long[1]) / 2);
  }

  /** From the palm to how a right hand sees it. */
  private seen(p: V3): V3 { const q = rotate(conj(this.rot), sub(p, this.pos)); return this.left ? [-q[0], q[1], q[2]] : q; }
  /** The same for a direction. */
  way(d: V3): V3 { const q = rotate(conj(this.rot), d); return this.left ? [-q[0], q[1], q[2]] : q; }
  finger(name: "index" | "middle", curl: number): V3[] { return joints(this.bones[name], curl).map(p => this.seen(p)); }
  /** From a right hand to this palm. Both sides of a knife look the same so a mirror picture of it is only turned another way. */
  place(at: V3, rot: Quat): Pose {
    if (this.left) { at = [-at[0], at[1], at[2]]; rot = qmul([rot[0], -rot[1], -rot[2], rot[3]], [0, 1, 0, 0]); }
    return { pos: add(this.pos, rotate(this.rot, at)), rot: qmul(this.rot, rot) };
  }
  /** The other way around. */
  back(pose: Pose): Pose {
    const q = conj(this.rot); let pos = rotate(q, sub(pose.pos, this.pos)), rot = qmul(q, pose.rot);
    if (this.left) { pos = [-pos[0], pos[1], pos[2]]; rot = qmul(rot, [0, -1, 0, 0]); rot = [rot[0], -rot[1], -rot[2], rot[3]]; }
    return { pos, rot };
  }
}

const bend = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const DEG = Math.PI / 180;
/** Used when the game does not show its finger bones. x is the back of the hand here too and the fingers point along z. */
export const SPARE: Record<"left" | "right", Bones> = (() => {
  const make = (s: number): Bones => {
    const finger = (y: number): Finger => ({ start: [0, y, 0.045], base: [0, 0, 0, 1], steps: [[0, 0, 0.038], [0, 0, 0.03], [0, 0, 0.025]], open: [bend(-8 * DEG * s), bend(-8 * DEG * s), bend(-6 * DEG * s)], closed: [bend(-72 * DEG * s), bend(-88 * DEG * s), bend(-60 * DEG * s)] });
    return { index: finger(0.02), middle: finger(-0.02), thumb: null };
  };
  return { right: make(1), left: make(-1) };
})();
