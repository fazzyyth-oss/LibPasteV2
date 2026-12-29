import { Heap, SPARK, type Piece } from "./bits.ts";
import { cross } from "./fist.ts";
import { add, length, ribbon, qmul, sub, times, type Quat, type V3 } from "./math.ts";
import { hex, mix } from "./mesh.ts";
import { Layer } from "./unity.ts";

/** A blade in the world. who is the player and a and b are its inner end and its tip. */
export interface Blade { who: string; key: string; a: V3; b: V3; size: number }
export interface Hit { at: V3; one: Blade; two: Blade; hard: number }

/** How close two blades have to be in meters and how fast and how long it takes until the same two can do it again. */
const NEAR = 0.05, FAST = 0.75, WAIT = 340, LIFE = 380, MOST = 60;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], hold = (v: number) => Math.max(0, Math.min(1, v));

/** The two closest points of two lines with ends. */
export function closest(a: V3, b: V3, c: V3, d: V3): [V3, V3] {
  const u = sub(b, a), v = sub(d, c), w = sub(a, c), uu = dot(u, u) || 1e-9, vv = dot(v, v) || 1e-9, uv = dot(u, v), uw = dot(u, w), vw = dot(v, w), n = uu * vv - uv * uv;
  let s = n > 1e-9 ? hold((uv * vw - vv * uw) / n) : 0, t = (uv * s + vw) / vv;
  if (t < 0 || t > 1) { t = hold(t); s = hold((uv * t - uw) / uu); }
  return [add(a, times(u, s)), add(c, times(v, t))];
}

/** Finds out when the knives of two people touch. Everybody who has both of them on the screen sees the same sparks and nothing gets sent for that. */
export class Clash {
  private was = new Map<string, { a: V3; b: V3; t: number }>(); private cool = new Map<string, number>();
  private sparks: { at: V3; speed: V3; born: number; life: number; size: number; turn: number }[] = [];
  private heap = new Heap(); private layer: Layer | null = null; private seed = 5; private before = 0;
  private random() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  get count() { return this.sparks.length; }
  stop() { this.layer?.destroy(); this.layer = null; this.sparks = []; this.was.clear(); this.cool.clear(); }

  frame(now: number, blades: Blade[], eye: V3, onHit: (h: Hit) => void) {
    const dt = Math.min(0.05, Math.max(0, (now - this.before) / 1000)); this.before = now;
    for (let i = 0; i < blades.length; i++) for (let j = i + 1; j < blades.length; j++) {
      const p = blades[i], q = blades[j], id = `${p.key}|${q.key}`; if (p.who === q.who || length(sub(p.a, q.a)) > 1.6 * Math.max(p.size, q.size) || now < (this.cool.get(id) ?? 0)) continue;
      const pw = this.was.get(p.key), qw = this.was.get(q.key); if (!pw || !qw) continue;
      const at = (from: V3, to: V3, k: number) => add(from, times(sub(to, from), k)), time = Math.max(0.004, (now - pw.t) / 1000), size = Math.max(p.size, q.size);
      // A fast swing would jump over the other blade between two frames.
      const steps = Math.min(8, 1 + Math.ceil(Math.max(length(sub(p.b, pw.b)), length(sub(q.b, qw.b))) / (NEAR * size)));
      for (let n = 1; n <= steps; n++) {
        const k = n / steps, [x, y] = closest(at(pw.a, p.a, k), at(pw.b, p.b, k), at(qw.a, q.a, k), at(qw.b, q.b, k)); if (length(sub(x, y)) > NEAR * size) continue;
        const moved = (b: Blade, w: { a: V3; b: V3 }, o: V3) => { const l = hold(length(sub(o, at(w.a, b.a, k))) / (length(sub(b.b, b.a)) || 1)); return times(add(times(sub(b.a, w.a), 1 - l), times(sub(b.b, w.b), l)), 1 / time); };
        const speed = length(sub(moved(p, pw, x), moved(q, qw, y))) / size; if (speed < FAST) break;
        const spot = times(add(x, y), 0.5), hard = Math.min(1, 0.45 + speed / 6); this.cool.set(id, now + WAIT); this.burst(now, spot, hard, size); onHit({ at: spot, one: p, two: q, hard }); break;
      }
    }
    this.was.clear(); for (const b of blades) this.was.set(b.key, { a: b.a, b: b.b, t: now });
    if (this.cool.size > 40) this.cool.clear();
    this.draw(now, dt, eye);
  }

  private burst(now: number, at: V3, hard: number, size: number) {
    const n = Math.round(9 + 13 * hard), r = () => this.random();
    for (let i = 0; i < n; i++) { const a = r() * 6.283, y = r() * 1.5 - 0.5, f = Math.sqrt(Math.max(0.1, 1 - y * y * 0.5)), v = (0.7 + 1.9 * r()) * (0.6 + 0.6 * hard) * size; this.sparks.push({ at, speed: [Math.cos(a) * f * v, y * v, Math.sin(a) * f * v], born: now, life: LIFE * (0.45 + 0.75 * r()), size: (0.028 + 0.034 * r()) * size, turn: r() * 6 }); }
    // A star that is only there for a blink.
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + r() * 0.4, up = r() * 1.6 - 0.8; this.sparks.push({ at, speed: times([Math.cos(a), up, Math.sin(a)], 0.02 * size), born: now, life: 90, size: (0.11 + 0.07 * r()) * size, turn: 0 }); }
    if (this.sparks.length > MOST) this.sparks.splice(0, this.sparks.length - MOST);
  }

  private draw(now: number, dt: number, eye: V3) {
    if (!this.sparks.length) { if (this.layer) this.layer.visible = false; return; }
    const hot = hex("#fff6d8"), warm = hex("#ffb13b"), cold = hex("#ff5a2a"), pieces: Piece[] = [], QUARTER: Quat = [0, 0, -Math.SQRT1_2, Math.SQRT1_2];
    this.sparks = this.sparks.filter(p => {
      const k = (now - p.born) / p.life; if (k >= 1) return false;
      if (p.life > 90) { p.speed = add(times(p.speed, 1 - 1.6 * dt), [0, -4.5 * dt, 0]); p.at = add(p.at, times(p.speed, dt)); }
      const way = times(p.speed, 1 / (length(p.speed) || 1)), side = cross(way, [0.3, 0.5, 0.8]);
      pieces.push({ bit: SPARK, pos: add(p.at, times(way, p.life === 90 ? p.size * 0.5 : 0)), rot: qmul(ribbon(way, times(side, 1 / (length(side) || 1))), QUARTER), size: p.size * (p.life === 90 ? 1 - k * 0.5 : 1 - k), stretch: 1.25, tint: k < 0.4 ? mix(hot, warm, k / 0.4) : mix(warm, cold, (k - 0.4) / 0.6), alpha: 1 - k * k, glow: true });
      return true;
    });
    if (!pieces.length) { if (this.layer) this.layer.visible = false; return; }
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteSpark", -1, 2964); }
    this.layer.upload(this.heap.draw(pieces, eye)); this.layer.visible = true;
  }
}
