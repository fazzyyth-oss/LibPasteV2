import { softly } from "./fast.ts";
import { fit, glyph, textWidth } from "./font.ts";

export type Rgba = readonly [number, number, number, number];
type Point = [number, number];
/** One colour or a colour for every spot. */
export type Paint = Rgba | ((x: number, y: number) => Rgba);
export type Align = "left" | "center" | "right";

export function hex(color: string, alpha = 1): Rgba {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
}
export const mix = (a: Rgba, b: Rgba, t: number): Rgba =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
export const fade = (c: Rgba, alpha: number): Rgba => [c[0], c[1], c[2], c[3] * alpha];

/** A shape with the direction to the outside for every point of its outlines. */
export interface Soft { sizes: readonly number[]; points: Float32Array; normals: Float32Array; tris: Int32Array }

const CORNER = 6;

/** Flat 2D geometry. Triangles are drawn in the order they are added. */
export class Mesh2D {
  verts = new Float32Array(3 * 256);
  colors = new Float32Array(4 * 256);
  tris = new Int32Array(3 * 256);
  /** Used vertices and used entries of tris. */
  count = 0;
  indices = 0;

  clear(): this { this.count = 0; this.indices = 0; return this; }

  /** Puts a copy of another mesh on top. */
  append(m: Mesh2D) {
    const base = this.count, from = this.indices, n = base + m.count, k = from + m.indices;
    if (n * 3 > this.verts.length) { const verts = new Float32Array(n * 3), colors = new Float32Array(n * 4); verts.set(this.verts.subarray(0, base * 3)); colors.set(this.colors.subarray(0, base * 4)); this.verts = verts; this.colors = colors; }
    if (k > this.tris.length) { const tris = new Int32Array(k); tris.set(this.tris.subarray(0, from)); this.tris = tris; }
    this.verts.set(m.verts.subarray(0, m.count * 3), base * 3);
    this.colors.set(m.colors.subarray(0, m.count * 4), base * 4);
    for (let i = 0; i < m.indices; i++) this.tris[from + i] = m.tris[i] + base;
    this.count = n; this.indices = k;
  }

  vert(x: number, y: number, c: Rgba) {
    if (this.count * 3 >= this.verts.length) {
      const verts = new Float32Array(this.verts.length * 2), colors = new Float32Array(this.colors.length * 2);
      verts.set(this.verts); colors.set(this.colors);
      this.verts = verts; this.colors = colors;
    }
    const v = this.count * 3, k = this.count * 4;
    this.verts[v] = x; this.verts[v + 1] = y; this.verts[v + 2] = 0;
    this.colors[k] = c[0]; this.colors[k + 1] = c[1]; this.colors[k + 2] = c[2]; this.colors[k + 3] = c[3];
    this.count++;
  }

  tri(a: number, b: number, c: number) {
    if (this.indices + 3 > this.tris.length) {
      const tris = new Int32Array(this.tris.length * 2);
      tris.set(this.tris);
      this.tris = tris;
    }
    this.tris[this.indices++] = a; this.tris[this.indices++] = b; this.tris[this.indices++] = c;
  }

  poly(points: Point[], paint: Paint) {
    const base = this.count;
    for (const [x, y] of points) this.vert(x, y, typeof paint === "function" ? paint(x, y) : paint);
    for (let i = 1; i < points.length - 1; i++) this.tri(base, base + i, base + i + 1);
  }

  /** x and y are the center. */
  rect(x: number, y: number, w: number, h: number, c: Rgba) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2, base = this.count;
    this.vert(l, t, c); this.vert(r, t, c); this.vert(r, b, c); this.vert(l, b, c);
    this.tri(base, base + 1, base + 2); this.tri(base, base + 2, base + 3);
  }

  /** Clockwise outline of a rounded box that starts at the top of its right side. */
  static outline(x: number, y: number, w: number, h: number, radius: number): Point[] {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2)), out: Point[] = [];
    for (const [sx, sy, from] of [[1, 1, 90], [1, -1, 0], [-1, -1, -90], [-1, 1, -180]]) {
      for (let i = 0; i <= CORNER; i++) {
        const a = ((from - (90 * i) / CORNER) * Math.PI) / 180;
        out.push([x + sx * (w / 2 - r) + Math.cos(a) * r, y + sy * (h / 2 - r) + Math.sin(a) * r]);
      }
    }
    return out;
  }

  round(x: number, y: number, w: number, h: number, radius: number, paint: Paint) {
    this.poly(Mesh2D.outline(x, y, w, h, radius), paint);
  }

  /** Only the border of a rounded box. It grows inward. */
  ring(x: number, y: number, w: number, h: number, radius: number, border: number, c: Rgba) {
    const outer = Mesh2D.outline(x, y, w, h, radius), n = outer.length, base = this.count;
    const inner = Mesh2D.outline(x, y, w - border * 2, h - border * 2, radius - border);
    for (let i = 0; i < n; i++) { this.vert(outer[i][0], outer[i][1], c); this.vert(inner[i][0], inner[i][1], c); }
    for (let i = 0; i < n; i++) {
      const a = base + i * 2, b = base + ((i + 1) % n) * 2;
      this.tri(a, b, b + 1);
      this.tri(a, b + 1, a + 1);
    }
  }

  private room(count: number, indices: number) {
    if ((this.count + count) * 3 > this.verts.length) {
      const n = Math.max(this.verts.length / 3 * 2, this.count + count), verts = new Float32Array(n * 3), colors = new Float32Array(n * 4);
      verts.set(this.verts); colors.set(this.colors); this.verts = verts; this.colors = colors;
    }
    if (this.indices + indices > this.tris.length) { const tris = new Int32Array(Math.max(this.tris.length * 2, this.indices + indices)); tris.set(this.tris); this.tris = tris; }
  }

  /** Fills a shape and lets its edge fade out over a few units so it looks smooth. */
  soft(s: Soft, x: number, y: number, k: number, c: Rgba, edge: number) {
    const { points, normals, tris, sizes } = s, n = points.length / 2;
    this.room(n * 2, tris.length + n * 6);
    const { verts, colors, tris: out } = this, base = this.count, half = edge / 2, [r, g, b, a] = c;
    if (softly(this, s, base, this.indices, x, y, k, half, c)) { this.count += n * 2; this.indices += tris.length + n * 6; return; }
    let v = base * 3, q = base * 4, t = this.indices;
    for (let i = 0; i < n; i++) {
      const px = x + points[i * 2] * k, py = y + points[i * 2 + 1] * k, nx = normals[i * 2] * half, ny = normals[i * 2 + 1] * half;
      verts[v] = px - nx; verts[v + 1] = py - ny; verts[v + 2] = 0; verts[v + 3] = px + nx; verts[v + 4] = py + ny; verts[v + 5] = 0; v += 6;
      colors[q] = colors[q + 4] = r; colors[q + 1] = colors[q + 5] = g; colors[q + 2] = colors[q + 6] = b; colors[q + 3] = a; colors[q + 7] = 0; q += 8;
    }
    for (let i = 0; i < tris.length; i++) out[t++] = base + tris[i] * 2;
    let from = base;
    for (const size of sizes) {
      for (let i = 0; i < size; i++) {
        const p = from + i * 2, o = from + (i + 1 === size ? 0 : i * 2 + 2);
        out[t] = p; out[t + 1] = p + 1; out[t + 2] = o + 1; out[t + 3] = p; out[t + 4] = o + 1; out[t + 5] = o; t += 6;
      }
      from += size * 2;
    }
    this.count += n * 2; this.indices = t;
  }

  /** Connects two outlines with the same number of points. */
  private band(a: Point[], b: Point[], ca: Paint, cb: Paint) {
    const n = a.length, base = this.count, at = (p: Paint, [x, y]: Point) => (typeof p === "function" ? p(x, y) : p);
    for (let i = 0; i < n; i++) { this.vert(a[i][0], a[i][1], at(ca, a[i])); this.vert(b[i][0], b[i][1], at(cb, b[i])); }
    for (let i = 0; i < n; i++) { const p = base + i * 2, o = base + ((i + 1) % n) * 2; this.tri(p, o, o + 1); this.tri(p, o + 1, p + 1); }
  }

  private static boxes = new Map<string, Soft>();
  /** Most boxes have one of a few sizes so their corners are only worked out once. */
  private static box(w: number, h: number, r: number): Soft {
    const key = `${w}/${h}/${r}`;
    let box = Mesh2D.boxes.get(key);
    if (!box) {
      const mid = Mesh2D.outline(0, 0, w, h, r), out = Mesh2D.outline(0, 0, w + 2, h + 2, Math.min(r, w / 2, h / 2) + 1), n = mid.length;
      if (Mesh2D.boxes.size > 300) Mesh2D.boxes.clear();
      Mesh2D.boxes.set(key, box = { sizes: [n], points: Float32Array.from(mid.flat()), normals: Float32Array.from(mid.flatMap(([x, y], i) => [out[i][0] - x, out[i][1] - y])), tris: Int32Array.from({ length: (n - 2) * 3 }, (_, i) => (i % 3 ? (i / 3 | 0) + (i % 3) : 0)) });
    }
    return box;
  }

  /** Same as round with a smooth edge. */
  softRound(x: number, y: number, w: number, h: number, r: number, paint: Paint) {
    if (typeof paint !== "function") return this.soft(Mesh2D.box(w, h, r), x, y, 1, paint, 1);
    const at = (d: number) => Mesh2D.outline(x, y, w + d, h + d, r + d / 2), gone: Paint = (x, y) => fade(paint(x, y), 0), inner = at(-1);
    this.poly(inner, paint);
    this.band(at(1), inner, gone, paint);
  }

  /** A big circle needs more corners than the corner of a box. */
  circle(x: number, y: number, r: number, fill: Rgba, border: number, c: Rgba, n = 72) {
    const at = (r: number) => Array.from({ length: n }, (_, i): Point => { const a = (i / n) * Math.PI * 2; return [x + Math.sin(a) * r, y + Math.cos(a) * r]; }), none = fade(c, 0);
    this.poly(at(r - border / 2), fill);
    this.band(at(r + 0.5), at(r - 0.5), none, c); this.band(at(r - 0.5), at(r + 0.5 - border), c, c); this.band(at(r + 0.5 - border), at(r - 0.5 - border), c, none);
  }

  /** Same as ring with smooth edges. */
  softRing(x: number, y: number, w: number, h: number, r: number, border: number, c: Rgba) {
    const at = (d: number) => Mesh2D.outline(x, y, w + d, h + d, r + d / 2), none = fade(c, 0);
    this.band(at(1), at(-1), none, c); this.band(at(-1), at(1 - border * 2), c, c); this.band(at(1 - border * 2), at(-1 - border * 2), c, none);
  }

  /** y is the vertical center of the capital letters. Returns the drawn width. */
  text(value: string, x: number, y: number, px: number, c: Rgba, align: Align = "center", max = Infinity): number {
    const s = max === Infinity ? value : fit(value, px, max), width = textWidth(s, px), top = y + 3.5 * px;
    let left = align === "left" ? x : align === "right" ? x - width : x - width / 2;
    for (const ch of s) {
      const g = glyph(ch);
      for (const [gx, gy, len] of g.runs) this.rect(left + (gx + 0.5) * px, top - (gy + len / 2) * px, px, len * px, c);
      left += (g.width + 1) * px;
    }
    return width;
  }

  bitmap(rows: readonly string[], x: number, y: number, px: number, c: Rgba) {
    const w = rows[0].length, h = rows.length;
    rows.forEach((row, r) => {
      for (const m of row.matchAll(/#+/g)) {
        const len = m[0].length;
        this.rect(x + (m.index! + len / 2 - w / 2) * px, y + (h / 2 - r - 0.5) * px, len * px, px, c);
      }
    });
  }

  /** Repaints every vertex by its position. */
  paint(at: (x: number, y: number) => Rgba) {
    for (let i = 0; i < this.count; i++) this.colors.set(at(this.verts[i * 3], this.verts[i * 3 + 1]), i * 4);
  }
}
