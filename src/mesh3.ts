import { add, length, sub, times, type V3 } from "./math.ts";
import type { Rgba } from "./mesh.ts";

/** Lines and dots with real depth. Every point is counted from the origin so far away maps stay sharp. */
const SIX = [0, 1, 2, 3, 4, 5].flatMap(i => [Math.cos((i / 3) * Math.PI), Math.sin((i / 3) * Math.PI)]);

export class Mesh3 {
  verts = new Float32Array(3 * 512);
  colors = new Float32Array(4 * 512);
  tris = new Int32Array(3 * 512);
  count = 0;
  indices = 0;
  origin: V3 = [0, 0, 0];

  clear(origin: V3): this { this.count = 0; this.indices = 0; this.origin = origin; return this; }

  private vert(p: V3, c: Rgba, alpha: number) {
    if (this.count * 3 >= this.verts.length) {
      const verts = new Float32Array(this.verts.length * 2), colors = new Float32Array(this.colors.length * 2);
      verts.set(this.verts); colors.set(this.colors); this.verts = verts; this.colors = colors;
    }
    const v = this.count * 3, k = this.count * 4, o = this.origin;
    this.verts[v] = p[0] - o[0]; this.verts[v + 1] = p[1] - o[1]; this.verts[v + 2] = p[2] - o[2];
    this.colors[k] = c[0]; this.colors[k + 1] = c[1]; this.colors[k + 2] = c[2]; this.colors[k + 3] = c[3] * alpha;
    this.count++;
  }

  private tri(a: number, b: number, c: number) {
    if (this.indices + 3 > this.tris.length) { const tris = new Int32Array(this.tris.length * 2); tris.set(this.tris); this.tris = tris; }
    this.tris[this.indices++] = a; this.tris[this.indices++] = b; this.tris[this.indices++] = c;
  }

  /** Four corners in a circle and how solid each one is. */
  quad(a: V3, b: V3, c: V3, d: V3, color: Rgba, solid: readonly [number, number, number, number] = [1, 1, 1, 1]) {
    const n = this.count;
    this.vert(a, color, solid[0]); this.vert(b, color, solid[1]); this.vert(c, color, solid[2]); this.vert(d, color, solid[3]);
    this.tri(n, n + 1, n + 2); this.tri(n, n + 2, n + 3);
  }

  /** A small soft light with six sides. There can be hundreds of them so everything is written right here. */
  spark(at: V3, right: V3, up: V3, r: number, c: Rgba, alpha: number) {
    const n = this.count, x = at[0] - this.origin[0], y = at[1] - this.origin[1], z = at[2] - this.origin[2];
    if ((n + 7) * 3 > this.verts.length) {
      const verts = new Float32Array(this.verts.length * 2), colors = new Float32Array(this.colors.length * 2);
      verts.set(this.verts); colors.set(this.colors); this.verts = verts; this.colors = colors;
    }
    if (this.indices + 18 > this.tris.length) { const tris = new Int32Array(this.tris.length * 2); tris.set(this.tris); this.tris = tris; }
    const { verts, colors, tris } = this;
    let v = n * 3, k = n * 4, t = this.indices;
    verts[v++] = x; verts[v++] = y; verts[v++] = z;
    colors[k++] = c[0]; colors[k++] = c[1]; colors[k++] = c[2]; colors[k++] = alpha;
    for (let i = 0; i < 6; i++) {
      const a = SIX[i * 2] * r, b = SIX[i * 2 + 1] * r;
      verts[v++] = x + right[0] * a + up[0] * b; verts[v++] = y + right[1] * a + up[1] * b; verts[v++] = z + right[2] * a + up[2] * b;
      colors[k++] = c[0]; colors[k++] = c[1]; colors[k++] = c[2]; colors[k++] = 0;
      tris[t++] = n; tris[t++] = n + 1 + (i === 5 ? 0 : i + 1); tris[t++] = n + 1 + i;
    }
    this.count = n + 7;
    this.indices = t;
  }

  /** A disc that is solid until core and then fades out. right and up say which way it looks. */
  disc(at: V3, right: V3, up: V3, r: number, c: Rgba, core = 0.8, sides = 12) {
    const mid = this.count, spot = (k: number, d: number): V3 => { const t = (k / sides) * Math.PI * 2, x = Math.cos(t) * d, y = Math.sin(t) * d; return [at[0] + right[0] * x + up[0] * y, at[1] + right[1] * x + up[1] * y, at[2] + right[2] * x + up[2] * y]; };
    this.vert(at, c, 1);
    for (let k = 0; k < sides; k++) { this.vert(spot(k, r * core), c, 1); this.vert(spot(k, r), c, 0); }
    for (let k = 0; k < sides; k++) {
      const a = mid + 1 + k * 2, b = mid + 1 + ((k + 1) % sides) * 2;
      this.tri(mid, b, a); this.tri(a, b, b + 1); this.tri(a, b + 1, a + 1);
    }
  }

  /** A flat line that always shows its wide side to the eye. */
  line(a: V3, b: V3, eye: V3, width: number, c: Rgba, from = 1, to = 1) {
    const d = sub(b, a), e = sub(add(a, times(d, 0.5)), eye), side: V3 = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], n = length(side);
    if (n < 1e-6) return;
    const w = times(side, width / 2 / n);
    this.quad(add(a, w), add(b, w), sub(b, w), sub(a, w), c, [from, to, to, from]);
  }

  /** A ring that lies on the ground with a wall of light that fades out toward the top. */
  gate(at: V3, r: number, high: number, c: Rgba, sides = 28) {
    const spot = (k: number, d: number, y: number): V3 => { const t = (k / sides) * Math.PI * 2; return [at[0] + Math.cos(t) * d, at[1] + y, at[2] + Math.sin(t) * d]; };
    for (let k = 0; k < sides; k++) {
      this.quad(spot(k, r, 0.01), spot(k + 1, r, 0.01), spot(k + 1, r * 0.93, 0.01), spot(k, r * 0.93, 0.01), c);
      this.quad(spot(k, r, 0), spot(k + 1, r, 0), spot(k + 1, r, high), spot(k, r, high), c, [0.42, 0.42, 0, 0]);
    }
  }
}
