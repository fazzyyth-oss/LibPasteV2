import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK } from "./chess.ts";
import type { V3 } from "./math.ts";
import { Mesh2D, mix, type Rgba } from "./mesh.ts";
import type { Shape } from "./unity.ts";

// One square is 1 wide. y goes up. Side 0 sits at minus z and looks along z.

/** How many directions a piece can be seen from. */
export const VIEWS = 16;
const SEG = 10, LIGHT: V3 = [-0.42, 0.8, -0.43], BLACK: Rgba = [0, 0, 0, 1], WHITE: Rgba = [1, 1, 1, 1];

/** Points and colours are always the same. Only the order of the triangles depends on where you look from because nothing hides what is behind it. */
export interface Model { verts: Float32Array; colors: Float32Array; view(n: number): Int32Array; count: number }
interface Face { corners: number[]; mid: V3; normal: V3; /** Higher ones always come later. */ step: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Soft light from above and a small bright spot. */
function lit(c: Rgba, n: V3, low = 1): Rgba {
  const l = dot(n, LIGHT), k = (0.5 + 0.5 * Math.max(0, l) + 0.1 * Math.max(0, n[1])) * low, shine = Math.max(0, l) ** 9 * 0.4;
  return mix([Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1], WHITE, shine);
}

class Solid {
  private verts: number[] = []; private colors: number[] = []; private faces: Face[] = []; private step = 0;
  constructor(private ink: Rgba) {}
  private vert(p: V3, c: Rgba) { this.verts.push(...p); this.colors.push(...c); return this.verts.length / 3 - 1; }

  /** Spins an outline of radius and height around the middle. */
  spin(line: [number, number][], ink = this.ink, x = 0, z = 0) {
    const rows = line.map(([r, h], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], up = a[0] - b[0], out = b[1] - a[1];
      return Array.from({ length: SEG }, (_, s) => { const t = (s / SEG) * Math.PI * 2, n = unit([Math.sin(t) * out, up, Math.cos(t) * out]); return this.vert([x + Math.sin(t) * r, h, z + Math.cos(t) * r], lit(ink, n, 0.72 + 0.28 * Math.min(1, h * 1.6))); });
    });
    for (let i = 0; i + 1 < line.length; i++, this.step++) for (let s = 0; s < SEG; s++) {
      const e = (s + 1) % SEG, t = ((s + 0.5) / SEG) * Math.PI * 2, [r0, h0] = line[i], [r1, h1] = line[i + 1], r = (r0 + r1) / 2;
      this.faces.push({ corners: [rows[i][s], rows[i][e], rows[i + 1][e], rows[i + 1][s]], mid: [x + Math.sin(t) * r, (h0 + h1) / 2, z + Math.cos(t) * r], normal: unit([Math.sin(t) * (h1 - h0), r0 - r1, Math.cos(t) * (h1 - h0)]), step: this.step });
    }
  }

  /** A flat outline in x and y or z and y that gets a thickness. along tells where its right side points. */
  slab(line: [number, number][], tris: number[], thick: number, along: V3, ink = this.ink, at: V3 = [0, 0, 0], step = this.step++) {
    const across: V3 = [along[2], 0, -along[0]], put = ([u, h]: [number, number], side: number): V3 => [at[0] + along[0] * u + across[0] * side * thick, at[1] + h, at[2] + along[2] * u + across[2] * side * thick];
    for (const side of [-1, 1]) { const n: V3 = [across[0] * side, 0, across[2] * side], ids = line.map(p => this.vert(put(p, side), lit(ink, n, 0.86 + 0.14 * Math.min(1, p[1])))); for (let i = 0; i < tris.length; i += 3) { const c = [ids[tris[i]], ids[tris[i + 1]], ids[tris[i + 2]]]; this.faces.push({ corners: c, mid: put([0, 0], side * 30), normal: n, step }); } }
    let area = 0; line.forEach((p, i) => { const q = line[(i + 1) % line.length]; area += p[0] * q[1] - q[0] * p[1]; });
    line.forEach((p, i) => {
      const q = line[(i + 1) % line.length], turn = area > 0 ? 1 : -1, n2 = [(q[1] - p[1]) * turn, (p[0] - q[0]) * turn], n = unit([along[0] * n2[0], n2[1], along[2] * n2[0]]), c = lit(ink, n), m: [number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      this.faces.push({ corners: [this.vert(put(p, -1), c), this.vert(put(q, -1), c), this.vert(put(q, 1), c), this.vert(put(p, 1), c)], mid: put(m, 0), normal: n, step });
    });
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, ink = this.ink, along: V3 = [1, 0, 0], step?: number) { this.slab([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], [0, 1, 2, 0, 2, 3], d / 2, along, ink, [x, y, z], step); }
  /** The next parts share one step so they get sorted together. */
  group(run: (step: number) => void) { run(this.step); this.step++; }

  done(): Model {
    const views: Int32Array[] = [], build = (v: number) => {
      const a = (v / VIEWS) * Math.PI * 2, flat: V3 = [Math.sin(a), 0, Math.cos(a)], out: number[] = [], far = (f: Face) => f.mid[0] * flat[0] + f.mid[2] * flat[2] + f.mid[1] * 0.5;
      // You always look down a bit. Faces that point away or down can never be seen.
      for (const f of this.faces.filter(f => dot(f.normal, flat) > (f.normal[1] < 0 ? -0.2 : -0.2 - f.normal[1] * 3.6) && f.normal[1] > -0.97).sort((p, q) => p.step - q.step || far(p) - far(q))) { const c = f.corners; out.push(c[0], c[1], c[2]); if (c.length === 4) out.push(c[0], c[2], c[3]); }
      return Int32Array.from(out);
    };
    return { verts: Float32Array.from(this.verts), colors: Float32Array.from(this.colors), view: v => (views[v] ??= build(v)), count: this.verts.length / 3 };
  }
}

/** Cuts an outline into triangles. */
export function cut(line: [number, number][]): number[] {
  const left = line.map((_, i) => i), out: number[] = [], turn = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; line.forEach((p, i) => { const q = line[(i + 1) % line.length]; area += p[0] * q[1] - q[0] * p[1]; });
  if (area < 0) left.reverse();
  for (let guard = 0; left.length > 3 && guard < 500; guard++) {
    const n = left.length, i = left.findIndex((_, k) => { const [a, b, c] = [left[(k + n - 1) % n], left[k], left[(k + 1) % n]].map(v => line[v]); return turn(a, b, c) > 1e-9 && !left.some(v => { const p = line[v]; return p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0; }); });
    if (i < 0) break;
    out.push(left[(i + n - 1) % n], left[i], left[(i + 1) % n]); left.splice(i, 1);
  }
  if (left.length === 3) out.push(...left);
  return out;
}

const FOOT: [number, number][] = [[0.37, 0], [0.38, 0.09], [0.31, 0.15], [0.3, 0.2]];
const HORSE: [number, number][] = [[-0.23, 0.2], [0.24, 0.2], [0.2, 0.42], [0.08, 0.6], [0.14, 0.72], [0.27, 0.66], [0.38, 0.7], [0.41, 0.82], [0.24, 1.02], [0.1, 1.2], [0.02, 1.34], [-0.05, 1.2], [-0.2, 1.04], [-0.28, 0.78], [-0.3, 0.5]];
const made = new Map<string, Model>();
/** The colours of both sides. The second one is for small parts. */
export interface Inks { white: [Rgba, Rgba]; black: [Rgba, Rgba] }

/** kind is a piece like on the board. Black ones are negative and look the other way. */
export function piece(kind: number, inks: Inks, look: string): Model {
  const key = `${look} ${kind}`; let m = made.get(key);
  if (m) return m;
  if (made.size > 80) made.clear();
  const [ink, trim] = kind > 0 ? inks.white : inks.black, s = new Solid(ink), k = Math.abs(kind), way = kind > 0 ? 1 : -1;
  if (k === PAWN) s.spin([...FOOT, [0.15, 0.36], [0.12, 0.56], [0.22, 0.6], [0.12, 0.65], [0.21, 0.76], [0.2, 0.88], [0.1, 0.97], [0, 0.99]]);
  else if (k === ROOK) {
    s.spin([...FOOT, [0.23, 0.32], [0.2, 0.74], [0.3, 0.84], [0.31, 0.95], [0, 0.95]]);
    s.group(step => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.box(Math.sin(a) * 0.24, 0.94, Math.cos(a) * 0.24, 0.15, 0.15, 0.1, ink, [Math.cos(a), 0, -Math.sin(a)], step); } });
  } else if (k === KNIGHT) {
    s.spin([...FOOT, [0.26, 0.24], [0, 0.25]]); s.slab(HORSE, cut(HORSE), 0.13, [0, 0, way]);
    s.group(step => { for (const side of [-1, 1]) s.box(side * 0.132, 0.94, way * 0.1, 0.012, 0.07, 0.07, trim, [1, 0, 0], step); });
  } else if (k === BISHOP) { s.spin([...FOOT, [0.17, 0.38], [0.12, 0.78], [0.24, 0.84], [0.13, 0.9], [0.21, 1.02], [0.18, 1.2], [0.06, 1.36]]); s.spin([[0.05, 1.34], [0.075, 1.4], [0.05, 1.46], [0, 1.48]], trim); }
  else if (k === QUEEN) {
    s.spin([...FOOT, [0.19, 0.42], [0.13, 0.98], [0.27, 1.04], [0.15, 1.1], [0.2, 1.3], [0.29, 1.46], [0.12, 1.42], [0, 1.5]]);
    s.group(step => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; s.box(Math.sin(a) * 0.26, 1.44, Math.cos(a) * 0.26, 0.07, 0.1, 0.07, trim, [Math.cos(a), 0, -Math.sin(a)], step); } });
    s.spin([[0.05, 1.46], [0.09, 1.54], [0.06, 1.62], [0, 1.64]], trim);
  } else if (k === KING) { s.spin([...FOOT, [0.2, 0.44], [0.14, 1.08], [0.28, 1.14], [0.16, 1.2], [0.19, 1.36], [0.26, 1.54], [0.1, 1.62], [0, 1.63]]); s.box(0, 1.6, 0, 0.09, 0.3, 0.08, trim); s.box(0, 1.7, 0, 0.26, 0.09, 0.085, trim); }
  made.set(key, m = s.done());
  return m;
}

/** An X for 1 and an O for 2. */
export function mark(kind: number, ink: Rgba, look: string): Model {
  const key = `mark ${look} ${kind}`; let m = made.get(key);
  if (m) return m;
  const s = new Solid(ink), q = Math.SQRT1_2;
  if (kind === 1) { s.box(0, 0, 0, 0.84, 0.13, 0.17, ink, [q, 0, q]); s.box(0, 0, 0, 0.84, 0.14, 0.17, ink, [q, 0, -q]); }
  else { const n = 20; s.group(step => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; s.box(Math.sin(a) * 0.27, 0, Math.cos(a) * 0.27, 0.112, 0.13, 0.15, ink, [Math.cos(a), 0, -Math.sin(a)], step); } }); }
  made.set(key, m = s.done());
  return m;
}

/** A growing mesh that never makes garbage while it gets filled again and again. */
export class Pile implements Shape {
  verts = new Float32Array(0); colors = new Float32Array(0); tris = new Int32Array(0); count = 0; indices = 0;
  clear() { this.count = this.indices = 0; return this; }
  private room(points: number, corners: number) {
    if ((this.count + points) * 3 > this.verts.length) { const n = Math.max(512, (this.count + points) * 2), v = new Float32Array(n * 3), c = new Float32Array(n * 4); v.set(this.verts); c.set(this.colors); this.verts = v; this.colors = c; }
    if (this.indices + corners > this.tris.length) { const t = new Int32Array(Math.max(1024, (this.indices + corners) * 2)); t.set(this.tris); this.tris = t; }
  }
  add(m: Model, view: number, x: number, y: number, z: number) { this.order(m.view(view), this.body(m, x, y, z)); }
  /** Only the points of a model. Returns the number of the first one. */
  body(m: Model, x: number, y: number, z: number): number {
    this.room(m.count, 0);
    const { verts, count } = this, from = m.verts;
    this.colors.set(m.colors, count * 4);
    for (let i = 0, o = count * 3, n = from.length; i < n; i += 3, o += 3) { verts[o] = from[i] + x; verts[o + 1] = from[i + 1] + y; verts[o + 2] = from[i + 2] + z; }
    this.count += m.count;
    return count;
  }
  /** The triangles of points that are already in here. */
  order(corners: Int32Array, base: number) {
    this.room(0, corners.length);
    const { tris, indices } = this;
    for (let i = 0, n = corners.length; i < n; i++) tris[indices + i] = corners[i] + base;
    this.indices += corners.length;
  }
  quad(a: V3, b: V3, c: V3, d: V3, ink: Rgba) {
    this.room(4, 6);
    this.verts.set(a, this.count * 3); this.verts.set(b, this.count * 3 + 3); this.verts.set(c, this.count * 3 + 6); this.verts.set(d, this.count * 3 + 9);
    for (let i = 0; i < 4; i++) this.colors.set(ink, (this.count + i) * 4);
    this.tris.set([this.count, this.count + 1, this.count + 2, this.count, this.count + 2, this.count + 3], this.indices); this.count += 4; this.indices += 6;
  }
  /** Lies flat on the ground. */
  flat(x: number, z: number, w: number, d: number, y: number, ink: Rgba) { this.quad([x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], ink); }
  /** A soft round spot. */
  spot(x: number, z: number, r: number, y: number, ink: Rgba, edge = 0) {
    const n = 14; this.room(n + 1, n * 3);
    const base = this.count; this.verts.set([x, y, z], base * 3); this.colors.set(ink, base * 4);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.verts.set([x + Math.sin(a) * r, y, z + Math.cos(a) * r], (base + 1 + i) * 3); this.colors.set([ink[0], ink[1], ink[2], ink[3] * edge], (base + 1 + i) * 4); this.tris.set([base, base + 1 + i, base + 1 + ((i + 1) % n)], this.indices + i * 3); }
    this.count += n + 1; this.indices += n * 3;
  }
  /** Puts a flat drawing on the ground. turned is for the other side of the table. */
  lay(m: Mesh2D, x: number, z: number, y: number, k: number, turned: boolean) {
    this.room(m.count, m.indices); const s = turned ? -k : k;
    for (let i = 0; i < m.count; i++) this.verts.set([x + m.verts[i * 3] * s, y, z + m.verts[i * 3 + 1] * s], (this.count + i) * 3);
    this.colors.set(m.colors.subarray(0, m.count * 4), this.count * 4);
    for (let i = 0; i < m.indices; i++) this.tris[this.indices + i] = m.tris[i] + this.count;
    this.count += m.count; this.indices += m.indices;
  }
}

export interface Look { key: string; light: Rgba; dark: Rgba; frame: Rgba; line: Rgba; inks: Inks; marks: [Rgba, Rgba] }
/** Half of the width and half of the depth and how thick it is. Both in squares. */
export const extent = (cells: number) => ({ x: cells / 2 + 0.35, z: cells / 2 + (cells > 3 ? 0.95 : 0.62), y: cells > 3 ? 0.34 : 0.14 });

/** The board without anything on it. Its top is at 0. */
export function table(cells: number, c: Look): Pile {
  const p = new Pile(), { x, z, y } = extent(cells), side = mix(c.frame, BLACK, 0.45), half = cells / 2;
  p.flat(0, 0, x * 2 + 1.1, z * 2 + 1.1, -y + 0.01, [0, 0, 0, 0.12]); p.flat(0, 0, x * 2 + 0.5, z * 2 + 0.5, -y + 0.015, [0, 0, 0, 0.16]);
  for (const s of [-1, 1]) { p.quad([-x, -y, s * z], [x, -y, s * z], [x, 0, s * z], [-x, 0, s * z], side); p.quad([s * x, -y, -z], [s * x, -y, z], [s * x, 0, z], [s * x, 0, -z], mix(side, BLACK, 0.2)); }
  p.flat(0, 0, x * 2, z * 2, 0, c.frame); p.flat(0, 0, cells + 0.14, cells + 0.14, 0.001, c.line);
  for (let i = 0; i < cells * cells; i++) { const u = i % cells, v = Math.floor(i / cells), gap = cells > 3 ? 0 : 0.07; p.flat(u - half + 0.5, v - half + 0.5, 1 - gap, 1 - gap, 0.002, (u + v) % 2 ? c.light : c.dark); }
  return p;
}
