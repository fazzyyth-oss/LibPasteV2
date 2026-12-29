import { BANANA, DROP, SPLAT, type Piece } from "./bits.ts";
import { add, qmul, sub, times, type Quat, type V3 } from "./math.ts";
import { hex, mix, type Rgba } from "./mesh.ts";

/** Little cartoon drops. They hang for a moment and fall and end as a tiny flat spot. */
const HANG = 300, REST = 1500, MANY = 26, RED = hex("#e8213f");
export const DRIPS = ["off", "red", "theme", "banana"] as const;
export type Drip = (typeof DRIPS)[number];

interface Drop { at: V3; speed: V3; turn: number; spin: number; born: number; free: boolean; size: number; floor: number | null; down: number; tint: Rgba; banana: boolean; big: number }
const about = (axis: V3, a: number): Quat => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };

export class Drips {
  private list: Drop[] = [];
  /** Only here so two drops never look the same. */
  private seed = 11;
  private random() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  get count() { return this.list.length; }
  clear() { this.list = []; }

  /** colors are the two of the menu theme. floor is the height of the ground below or null when there is none. The answer tells where it hangs until it falls. */
  add(now: number, style: Drip, at: V3, floor: number | null, colors: [Rgba, Rgba], big: number): Drop | null {
    if (style === "off") return null;
    if (this.list.length >= MANY) this.list.shift();
    const r = () => this.random(), banana = style === "banana";
    const d: Drop = { at, speed: banana ? [(r() - 0.5) * 0.9, 0.9 + r() * 0.5, (r() - 0.5) * 0.9] : [(r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12], turn: r() * 6.28, spin: (r() - 0.5) * 9, born: now, free: false, size: (banana ? 0.085 : 0.04) * (0.8 + r() * 0.5), floor, down: 0, tint: banana ? [1, 1, 1, 1] : style === "red" ? mix(RED, hex("#8f0f2b"), r() * 0.45) : mix(...colors, r()), banana, big };
    this.list.push(d); return d;
  }

  /** hold tells where a drop hangs that did not fall yet or null when whatever it hangs on is gone. */
  frame(now: number, dt: number, hold: (d: Drop) => V3 | null): Piece[] {
    const pieces: Piece[] = [];
    this.list = this.list.filter(d => {
      const age = now - d.born;
      if (!d.free) { const at = hold(d); if (at) d.at = at; if (age >= HANG || !at || d.banana) d.free = true; }
      else if (!d.down) {
        d.speed = add(d.speed, [0, -5.2 * d.big * dt, 0]); d.at = add(d.at, times(d.speed, dt)); d.turn += d.spin * dt;
        if (d.floor !== null && d.at[1] <= d.floor + (d.banana ? 0.012 : 0) * d.big) { d.at = [d.at[0], d.floor + (d.banana ? 0.014 : 0.006) * d.big, d.at[2]]; d.down = now; }
      }
      const laid = d.down ? (now - d.down) / REST : 0; if (laid >= 1 || age > 5000) return false;
      const fade = laid > 0.6 ? (1 - laid) / 0.4 : 1, size = d.size * d.big;
      if (d.banana) pieces.push({ bit: BANANA, pos: d.at, rot: d.down ? qmul(about([0, 1, 0], d.turn), about([1, 0, 0], Math.PI / 2)) : qmul(about([0, 1, 0], d.turn), about([1, 0, 0], d.turn * 1.7)), size: size * Math.min(1, age / 120) * fade });
      else if (d.down) pieces.push({ bit: SPLAT, pos: d.at, rot: about([0, 1, 0], d.turn), size: size * 2.1 * Math.min(1, 0.35 + (now - d.down) / 110), tint: d.tint, alpha: 0.95 * fade });
      else { const k = Math.min(1, age / HANG), fast = Math.min(0.7, -d.speed[1] * 0.28 / d.big); pieces.push({ bit: DROP, pos: sub(d.at, [0, size * 0.5 * k, 0]), rot: about([0, 1, 0], d.turn), size: size * (0.25 + 0.75 * k), stretch: 1 + fast, tint: d.tint }); }
      return true;
    });
    return pieces;
  }
}
