import { cross } from "./fist.ts";
import { add, conj, length, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { hex, type Rgba } from "./mesh.ts";
import type { Shape } from "./unity.ts";

/** A tiny low poly thing. Every face knows which way it looks and its color. */
export interface Bit { points: V3[]; faces: { at: number[]; way: V3; tone: Rgba }[] }
/** One of them somewhere in the world. stretch makes it longer along its y. A glowing one has no shadow side. */
export interface Piece { bit: Bit; pos: V3; rot: Quat; size: number; stretch?: number; tint?: Rgba; alpha?: number; glow?: boolean }

const unit = (v: V3): V3 => times(v, 1 / (length(v) || 1));
/** Rings along a line that get connected. */
function tube(rings: { mid: V3; side: V3; up: V3; r: number }[], sides: number, tone: (ring: number) => Rgba): Bit {
  const points: V3[] = [], faces: Bit["faces"] = [];
  for (const g of rings) for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; points.push(add(g.mid, add(times(g.side, Math.cos(a) * g.r), times(g.up, Math.sin(a) * g.r)))); }
  const face = (at: number[], mid: V3, color: Rgba) => {
    const p = at.map(i => points[i]), center = times(p.reduce(add), 1 / p.length); let way = cross(sub(p[1], p[0]), sub(p[p.length - 1], p[0])); if (length(way) < 1e-12) way = cross(sub(p[2], p[1]), sub(p[0], p[1]));
    way = unit(way); const out = sub(center, mid); faces.push({ at, way: way[0] * out[0] + way[1] * out[1] + way[2] * out[2] < 0 ? times(way, -1) : way, tone: color });
  };
  for (let g = 0; g + 1 < rings.length; g++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, a = g * sides, b = a + sides; face([a + i, a + j, b + j, b + i], times(add(rings[g].mid, rings[g + 1].mid), 0.5), tone(g)); }
  for (const [g, next] of [[0, 1], [rings.length - 1, rings.length - 2]]) if (rings[g].r > 1e-4) { const a = g * sides; for (let i = 1; i + 1 < sides; i++) face([a, a + i, a + i + 1], rings[next].mid, tone(g)); }
  return { points, faces };
}

/** One unit long with its middle in the middle. It is bent like a real one. */
export const BANANA: Bit = (() => {
  const yellow = hex("#ffd731"), green = hex("#c9cf3a"), brown = hex("#6b4a22"), size = [0.035, 0.05, 0.1, 0.125, 0.13, 0.12, 0.085, 0.03], n = size.length;
  const rings = size.map((r, i) => { const a = -0.95 + (1.9 * (i / (n - 1))), R = 0.6; return { mid: [R * Math.cos(a) - R * 0.8, R * Math.sin(a), 0] as V3, side: [Math.cos(a), Math.sin(a), 0] as V3, up: [0, 0, 1] as V3, r }; });
  return tube(rings, 5, i => (i === 0 ? brown : i === 1 ? green : i >= n - 2 ? brown : yellow));
})();
/** A drop with its tip up. White so every color can go on it. */
export const DROP: Bit = (() => { const w: Rgba = [1, 1, 1, 1], rows: [number, number][] = [[-0.5, 0.12], [-0.38, 0.32], [-0.15, 0.4], [0.12, 0.27], [0.36, 0.1], [0.5, 0.001]]; return tube(rows.map(([y, r]) => ({ mid: [0, y, 0], side: [1, 0, 0], up: [0, 0, 1], r })), 6, () => w); })();
/** A thin star of light that points along y. */
export const SPARK: Bit = (() => { const w: Rgba = [1, 1, 1, 1], rows: [number, number][] = [[-0.5, 0.001], [0.2, 0.09], [0.5, 0.001]]; return tube(rows.map(([y, r]) => ({ mid: [0, y, 0], side: [1, 0, 0], up: [0, 0, 1], r })), 3, () => w); })();
/** Flat and round like a drop that landed. */
export const SPLAT: Bit = (() => { const w: Rgba = [1, 1, 1, 1], n = 9, points: V3[] = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = 0.5 * (0.78 + 0.22 * Math.sin(i * 2.4 + 1)); return [Math.cos(a) * r, 0, Math.sin(a) * r]; }); return { points, faces: Array.from({ length: n - 2 }, (_, i) => ({ at: [0, i + 1, i + 2], way: [0, 1, 0] as V3, tone: w })) }; })();

const LIGHT = unit([0.35, 0.85, -0.4]);
/** Draws a lot of little things at once. The far ones go first because nothing here hides anything by itself. */
export class Heap {
  readonly shape: Shape = { verts: new Float32Array(0), colors: new Float32Array(0), tris: new Int32Array(0), count: 0, indices: 0 };
  private room(points: number, corners: number) { const s = this.shape; if (points * 3 > s.verts.length) { s.verts = new Float32Array(points * 4); s.colors = new Float32Array(Math.ceil((points * 16) / 3)); } if (corners > s.tris.length) s.tris = new Int32Array(Math.ceil(corners * 1.4)); }

  draw(pieces: Piece[], eye: V3): Shape {
    const list: { d: number; p: V3[]; c: Rgba }[] = []; let points = 0, corners = 0;
    for (const o of pieces) {
      const long = o.stretch ?? 1, at = o.bit.points.map(v => add(o.pos, rotate(o.rot, [v[0] * o.size, v[1] * o.size * long, v[2] * o.size]))), back = rotate(conj(o.rot), sub(eye, o.pos)), flat = o.bit === SPLAT, [r, g, b] = o.tint ?? [1, 1, 1, 1], sun = rotate(conj(o.rot), LIGHT), alpha = o.alpha ?? 1;
      for (const f of o.bit.faces) {
        const p0 = o.bit.points[f.at[0]], see = f.way[0] * (back[0] - p0[0] * o.size) + f.way[1] * (back[1] - p0[1] * o.size * long) + f.way[2] * (back[2] - p0[2] * o.size);
        if (see <= 0 && !flat) continue;
        const l = f.way[0] * sun[0] + f.way[1] * sun[1] + f.way[2] * sun[2], k = o.glow ? 1 : 0.62 + 0.38 * Math.max(-0.35, l), p = f.at.map(i => at[i]);
        let mx = 0, my = 0, mz = 0; for (const v of p) { mx += v[0]; my += v[1]; mz += v[2]; } const n = p.length;
        list.push({ d: Math.hypot(mx / n - eye[0], my / n - eye[1], mz / n - eye[2]), p, c: [f.tone[0] * r * k, f.tone[1] * g * k, f.tone[2] * b * k, f.tone[3] * alpha] }); points += n; corners += (n - 2) * 3;
      }
    }
    list.sort((a, b) => b.d - a.d);
    this.room(points, corners);
    const s = this.shape; let v = 0, t = 0;
    for (const { p, c } of list) { const base = v; for (const q of p) { s.verts.set(q, v * 3); s.colors.set(c, v * 4); v++; } for (let i = 1; i + 1 < p.length; i++) { s.tris[t++] = base; s.tris[t++] = base + i; s.tris[t++] = base + i + 1; } }
    s.count = v; s.indices = t;
    return s;
  }
}
