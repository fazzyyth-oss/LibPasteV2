import { fade, mix, type Mesh2D, type Paint, type Rgba } from "./mesh.ts";
import { add, qmul, rotate, times, type Quat, type V3 } from "./math.ts";
import { LP } from "./shapes.ts";
import type { Palette } from "./theme.ts";
import { soften } from "./type.ts";
import { Layer } from "./unity.ts";

/** Everything here counts in units of the letters. The big ones are 700 high and both of them are 1191 wide. */
export const LP_WIDE = 1191, LP_HIGH = 700;
const MID_X = 613.5, MID_Y = 350, HALF = 66;
const SOFT = 30;

/** An outline with the way to the outside for every point. Corners that stick out have a few more points so a glow around them is round. */
export type Loop = [x: number, y: number, nx: number, ny: number][];
export const LOOPS: Loop[] = LP.flatMap(shape => {
  const { sizes, points } = soften(shape), out: Loop[] = []; let from = 0;
  for (const n of sizes) {
    const p = (i: number) => { const j = (from + ((i + n) % n)) * 2; return [points[j] - MID_X, points[j + 1] - MID_Y]; }, loop: Loop = [];
    for (let i = 0; i < n; i++) {
      const [ax, ay] = p(i - 1), [x, y] = p(i), [cx, cy] = p(i + 1), l1 = Math.hypot(x - ax, y - ay) || 1, l2 = Math.hypot(cx - x, cy - y) || 1;
      const n1 = [(y - ay) / l1, (ax - x) / l1], n2 = [(cy - y) / l2, (x - cx) / l2], turn = Math.acos(Math.max(-1, Math.min(1, n1[0] * n2[0] + n1[1] * n2[1])));
      if (n1[0] * (cx - x) + n1[1] * (cy - y) < 0 && turn > 0.3) { const steps = Math.ceil(turn / 0.4); for (let k = 0; k <= steps; k++) { const a = Math.sin((1 - k / steps) * turn) / Math.sin(turn), b = Math.sin((k / steps) * turn) / Math.sin(turn); loop.push([x, y, n1[0] * a + n2[0] * b, n1[1] * a + n2[1] * b]); } }
      else { const k = 1 / Math.max(0.5, 1 + n1[0] * n2[0] + n1[1] * n2[1]); loop.push([x, y, (n1[0] + n2[0]) * k, (n1[1] + n2[1]) * k]); }
    }
    out.push(loop); from += n;
  }
  return out;
});

/** A soft round light. */
export function haze(m: Mesh2D, x: number, y: number, rx: number, ry: number, c: Rgba, n = 26) {
  const base = m.count; m.vert(x, y, c);
  for (const [r, a] of [[0.45, 0.52], [0.75, 0.14], [1, 0]]) for (let i = 0; i < n; i++) { const w = (i / n) * Math.PI * 2; m.vert(x + Math.cos(w) * rx * r, y + Math.sin(w) * ry * r, fade(c, a)); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.tri(base, base + 1 + i, base + 1 + j); for (let k = 0; k < 2; k++) { const a = base + 1 + k * n; m.tri(a + i, a + n + i, a + n + j); m.tri(a + i, a + n + j, a + j); } }
}

/** Rows of points along an outline with a color for every row. */
function rows(m: Mesh2D, loop: Loop, steps: [off: number, paint: Paint, share: number][]) {
  const base = m.count, n = loop.length;
  for (const [off, paint, share] of steps) for (const [x, y, nx, ny] of loop) m.vert(x + nx * off, y + ny * off, fade(typeof paint === "function" ? paint(x, y) : paint, share));
  for (let k = 0; k + 1 < steps.length; k++) for (let i = 0; i < n; i++) { const a = base + k * n + i, b = base + k * n + ((i + 1) % n); m.tri(a, a + n, b + n); m.tri(a, b + n, b); }
}

/** Both letters as something thick. The front is the last thing so it covers the rest. Sides only change their color from top to bottom so it never matters which one is on top. */
export function letters(m: Mesh2D, c: Palette, at: number, show = 1): Mesh2D {
  m.clear();
  const deep = (z: number, from: number) => { for (let i = from; i < m.count; i++) m.verts[i * 3 + 2] = z; };
  type Mix = (x: number, y: number) => Rgba; const face: Mix = (x, y) => fade(c.flow(at + x * 0.00031 - y * 0.00026), show), dark: Rgba = [0.05, 0.02, 0.09, 1], low = mix(c.edge2, dark, 0.66), high = mix(c.edge, dark, 0.3), side: Mix = (_, y) => fade(mix(low, high, Math.max(0, Math.min(1, y / LP_HIGH + 0.5))), show);
  const fill = (paint: Mix, z: number) => { const from = m.count; for (const l of LP) m.soft(soften(l), -MID_X, -MID_Y, 1, [1, 1, 1, 1], SOFT); for (let i = from; i < m.count; i++) { const p = paint(m.verts[i * 3], m.verts[i * 3 + 1]), k = i * 4, a = m.colors[k + 3]; m.colors[k] = p[0]; m.colors[k + 1] = p[1]; m.colors[k + 2] = p[2]; m.colors[k + 3] = p[3] * a; } deep(z, from); };
  let from = m.count;
  for (const l of LOOPS) rows(m, l, [[0, face, 0.6], [34, face, 0.34], [90, face, 0.13], [190, face, 0]]);
  deep(0, from);
  fill(side, HALF);
  for (const l of LOOPS) { const base = m.count, n = l.length; for (const z of [HALF, -HALF]) { from = m.count; for (const [x, y] of l) m.vert(x, y, side(x, y)); deep(z, from); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.tri(base + i, base + n + i, base + n + j); m.tri(base + i, base + n + j, base + j); } }
  fill(face, -HALF);
  from = m.count; const line = mix(c.edge, [1, 1, 1, 1], 0.72);
  for (const l of LOOPS) rows(m, l, [[9, line, 0], [-5, line, show], [-15, line, show], [-32, line, 0]]);
  deep(-HALF, from);
  return m;
}

/** One time around. It is slow while you can read it and quick while it is only a thin line. */
export const ROUND = 5200;
export function turned(now: number): number { const w = ((now % ROUND) / ROUND) * Math.PI * 2; return w - 0.32 * Math.sin(2 * w); }
/** The front looks at you all the time so it says LP from behind too. */
export function facingYou(a: number): number { const half = Math.PI, r = (((a + half / 2) % half) + half) % half; return r - half / 2; }

/** Where it is in millimeters on the plane one meter in front of you. big is millimeters per unit. */
export interface Spot { x: number; y: number; big: number }
export interface Emblem extends Spot { yaw: number; show: number }

/** The glowing LP. */
export class Logo {
  private layer: Layer | null = null; private drawn = ""; private at = 0;
  constructor(private mesh: Mesh2D) {}
  get alive() { return !!this.layer?.alive; }
  hide() { if (this.layer?.alive) this.layer.visible = false; }
  stop() { this.layer?.destroy(); this.layer = null; this.drawn = ""; }

  /** rot and far are the ones of the HUD. name is the theme and flows says if the colors move. */
  frame(now: number, eye: V3, rot: Quat, far: number, scale: number, e: Emblem, c: Palette, name: string, flows: boolean) {
    if (e.show <= 0.003) return this.hide();
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteLogo", 902, 3902); this.drawn = ""; }
    const key = `${name} ${e.show >= 1 ? 1 : e.show.toFixed(3)}`;
    if (key !== this.drawn || (flows && now >= this.at)) { const same = this.drawn !== ""; letters(this.mesh, c, flows ? (now % 9000) / 9000 : 0.05, Math.min(1, e.show)); if (same) this.layer.recolor(this.mesh); else this.layer.upload(this.mesh); this.drawn = key; this.at = now + 90; }
    // A tiny bit in front of the plane so no part of it goes behind the bar while it turns.
    const out = far * 0.98, k = 0.001 * out * scale, a = facingYou(e.yaw) + Math.atan2(e.x, 1000);
    this.layer.tf.position = add(eye, rotate(rot, times([e.x * 0.001, e.y * 0.001, 1], out * scale)));
    this.layer.tf.rotation = qmul(rot, [0, Math.sin(a / 2), 0, Math.cos(a / 2)]);
    this.layer.tf.scale = k * e.big;
    this.layer.visible = true;
  }
}
