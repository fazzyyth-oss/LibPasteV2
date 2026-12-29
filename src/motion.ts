import { shift } from "./fast.ts";
import type { Mesh2D } from "./mesh.ts";

/** A part of the menu that can move on its own. fill and rings say which points belong to it. */
export interface Part { key: string; id?: string; x: number; y: number; fill: [from: number, count: number]; rings: [from: number, count: number]; /** The text that updates on its own. */ live: [from: number, count: number] }

/** Where a part comes from. It always ends where it was drawn. */
export interface Move { delay?: number; time: number; dx?: number; dy?: number; size?: number; alpha?: number; ease?: (t: number) => number; /** Goes away instead of coming in. */ out?: boolean }

export const smooth = (t: number) => 1 - (1 - t) ** 3;
/** Goes a bit too far and comes back. */
export const spring = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** Moves the whole mesh. */
export const ALL = "all";
/** Milliseconds. A headset that needs longer than this for one step does not get the small animations. */
const HEAVY = 9;

/** Moves parts of a finished mesh around without drawing it again. */
export class Motion {
  private moves = new Map<string, Move & { at: number }>();
  private out = { fill: { verts: new Float32Array(0), colors: new Float32Array(0) }, rings: { verts: new Float32Array(0), colors: new Float32Array(0) }, live: { verts: new Float32Array(0), colors: new Float32Array(0) } };
  private slow = 0;

  add(key: string, now: number, move: Move) { if (this.slow < 4) this.moves.set(key, { ...move, at: now }); }
  clear() { this.moves.clear(); }
  has(key: string) { return this.moves.has(key); }

  /** True while something still moves. Finished ones are thrown out. */
  step(now: number): boolean {
    for (const [key, m] of this.moves) if (!m.out && now >= m.at + (m.delay ?? 0) + m.time) this.moves.delete(key);
    return this.moves.size > 0;
  }

  /** Tells how long the last step took so it can give up on slow headsets. */
  took(ms: number) { if (ms > HEAVY) { if (++this.slow >= 4) this.clear(); } else this.slow = Math.max(0, this.slow - 0.25); }

  /** The mesh the way it looks right now. */
  apply(which: "fill" | "rings" | "live", mesh: Mesh2D, parts: readonly Part[], now: number) {
    const out = this.out[which], n = mesh.count;
    if (out.verts.length < n * 3) { out.verts = new Float32Array(mesh.verts.length); out.colors = new Float32Array(mesh.colors.length); }
    out.verts.set(mesh.verts.subarray(0, n * 3)); out.colors.set(mesh.colors.subarray(0, n * 4));
    const run = (key: string, from: number, count: number, x: number, y: number) => {
      const m = this.moves.get(key);
      if (!m || !count) return;
      let t = Math.max(0, Math.min(1, (now - m.at - (m.delay ?? 0)) / m.time));
      if (m.out) t = 1 - t;
      const k = 1 - (m.ease ?? smooth)(t), size = 1 + ((m.size ?? 1) - 1) * k;
      shift(out, from, count, x, y, size, (m.dx ?? 0) * k, (m.dy ?? 0) * k, 1 + ((m.alpha ?? 1) - 1) * (1 - smooth(t)));
    };
    for (const p of parts) run(p.key, p[which][0], p[which][1], p.x, p.y);
    if (which === "live") run("live", 0, n, 0, 0);
    run(ALL, 0, n, 0, 0);
    return { verts: out.verts, colors: out.colors, tris: mesh.tris, count: n, indices: mesh.indices };
  }
}
