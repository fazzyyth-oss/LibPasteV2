import type { V3 } from "./math.ts";
import { Mesh2D, mix, type Rgba } from "./mesh.ts";
import type { Shape } from "./unity.ts";

/** One flat part of the menu: its middle and size and how round it is. */
export type Box = readonly [x: number, y: number, w: number, h: number, r: number];
/** Menu units. How far the sides stick out and how long the slanted edge is. */
const EDGE = 3.2, SLANT = 6;
const WHITE: Rgba = [1, 1, 1, 1], BLACK: Rgba = [0, 0, 0, 1];

/** The sides that turn a flat menu into a thick one. The front is at 0 and the back at depth. */
export class Slab implements Shape {
  verts = new Float32Array(0); colors = new Float32Array(0); tris = new Int32Array(0); count = 0; indices = 0;
  /** Middle and direction of every small wall. */
  private walls = new Float32Array(0);
  private boxes: { x: number; y: number; from: number; to: number }[] = [];
  private seen = "";
  depth = 0;

  build(list: readonly Box[], depth: number, base: Rgba, edge: Rgba, grow = 1) {
    const verts: number[] = [], colors: number[] = [], walls: number[] = [];
    this.boxes = []; this.depth = depth; this.seen = "";
    const OUT = EDGE * grow, slant = Math.min(SLANT * grow, depth / 3), rows: [number, number][] = [[0, 0], [OUT, slant], [OUT, depth - slant], [0, depth]];
    for (const [x, y, w, h, r] of list) {
      const rings = rows.map(([out]) => Mesh2D.outline(x, y, w + out * 2, h + out * 2, r + out)), n = rings[0].length, from = walls.length / 6;
      for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i], tx = b[0] - a[0] + c[0] - d[0], ty = b[1] - a[1] + c[1] - d[1], len = Math.hypot(tx, ty);
        if (len < 1e-6) continue;
        // The outline goes clockwise so left of it is outside.
        const slope = k === 1 ? 0 : k === 0 ? -OUT / slant : OUT / slant, size = Math.hypot(1, slope), nx = -ty / len / size, ny = tx / len / size, nz = slope / size;
        const light = ny * 0.62 - nx * 0.3 - nz * 0.25, own = k === 1 ? mix(base, edge, 0.3) : mix(base, edge, 0.72), paint = light > 0 ? mix(own, WHITE, light * 0.3) : mix(own, BLACK, -light * 0.55);
        for (const [p, z] of [[a, rows[k][1]], [b, rows[k][1]], [c, rows[k + 1][1]], [d, rows[k + 1][1]]] as const) { verts.push(p[0], p[1], z); colors.push(paint[0], paint[1], paint[2], 1); }
        walls.push((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (rows[k][1] + rows[k + 1][1]) / 2, nx, ny, nz);
      }
      this.boxes.push({ x, y, from, to: walls.length / 6 });
    }
    this.verts = Float32Array.from(verts); this.colors = Float32Array.from(colors); this.walls = Float32Array.from(walls);
    this.count = verts.length / 3; this.tris = new Int32Array((walls.length / 6) * 6); this.indices = 0;
  }

  /** Keeps only the walls that your eye can see. Returns true when that changed. eye is in menu units. */
  look(eye: V3): boolean {
    const { walls, tris } = this, order = [...this.boxes].sort((a, b) => Math.hypot(b.x - eye[0], b.y - eye[1]) - Math.hypot(a.x - eye[0], a.y - eye[1]));
    let n = 0, sum = 0;
    for (const box of order) for (let i = box.from; i < box.to; i++) {
      const o = i * 6;
      if ((eye[0] - walls[o]) * walls[o + 3] + (eye[1] - walls[o + 1]) * walls[o + 4] + (eye[2] - walls[o + 2]) * walls[o + 5] <= 0) continue;
      const p = i * 4;
      tris[n] = p; tris[n + 1] = p + 1; tris[n + 2] = p + 2; tris[n + 3] = p; tris[n + 4] = p + 2; tris[n + 5] = p + 3; n += 6;
      sum = (sum * 31 + i) | 0;
    }
    const key = `${n} ${sum}`;
    if (key === this.seen) return false;
    this.seen = key; this.indices = n;
    return true;
  }
}
