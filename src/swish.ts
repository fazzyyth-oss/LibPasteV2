import { folded, ramp, type Stay } from "./flips.ts";
import type { Fist } from "./fist.ts";
import { KINDS, slices, type Paint, type P2 } from "./knives.ts";
import { add, rotate, times, type V3 } from "./math.ts";

/** How long the light stays there in milliseconds and in how many steps it gets drawn. */
const LONG = 95, STEPS = 14;
/** Meters per second of the tip where it starts and where it is as bright as it gets. */
const SLOW = 0.7, FAST = 2.6;
/** Every place that it remembers: when and the inner end and the tip and how bright. */
const SPOT = 8, KEEP = 24;

/** The tip of every blade and a spot further in. In meters like the mesh. */
const ENDS: { part: number; root: P2; tip: P2 }[] = KINDS.map(k => {
  const s = k.solids.find(s => s.role === "blade" && !s.caps)!, rows = slices(s.ribs, 4), end = rows[rows.length - 1], from = rows[Math.round((rows.length - 1) * 0.42)];
  return { part: s.part ?? 0, root: [(from[0] + from[2]) / 2000, (from[1] + from[3]) / 2000], tip: [end[0] / 1000, end[1] / 1000] };
});

/** The light that a fast blade leaves behind. It belongs to the hand so running around does not make any. */
export class Swish {
  /** Three points for every step: the inner end and one close to the tip and the tip. */
  readonly shape = {
    verts: new Float32Array((STEPS + 1) * 9), colors: new Float32Array((STEPS + 1) * 12), count: (STEPS + 1) * 3, indices: STEPS * 12,
    tris: Int32Array.from(Array.from({ length: STEPS }, (_, i) => [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4].map(k => i * 3 + k)).flat()),
  };
  private log = new Float64Array(KEEP * SPOT); private n = 0;

  /** Remembers where the blade is now. */
  add(now: number, kind: number, fist: Fist, s: Stay, size: number) {
    const { log } = this, { part, root, tip } = ENDS[kind];
    if (this.n) {
      const gone = now - log[(this.n - 1) * SPOT];
      if (gone <= 0) return;
      if (gone >= 60) this.n = 0;
      // One more than it needs so the end moves smoothly too.
      let old = 0; while (old < this.n - 2 && log[(old + 1) * SPOT] < now - LONG) old++;
      if (this.n - old === KEEP) old++;
      if (old) { log.copyWithin(0, old * SPOT, this.n * SPOT); this.n -= old; }
    }
    const t = folded(kind, ...s.fold)[part], spot = fist.place(s.at, s.rot), put = (p: P2): V3 => add(spot.pos, rotate(spot.rot, times([t.cos * p[0] - t.sin * p[1] + t.x, t.sin * p[0] + t.cos * p[1] + t.y, 0], size)));
    const a = put(root), b = put(tip), o = this.n * SPOT, p = o - SPOT; let speed = 0;
    if (this.n) speed = Math.hypot(b[0] - log[p + 4], b[1] - log[p + 5], b[2] - log[p + 6]) / ((now - log[p]) / 1000);
    log[o] = now; for (let i = 0; i < 3; i++) { log[o + 1 + i] = a[i]; log[o + 4 + i] = b[i]; } log[o + 7] = ramp(speed, SLOW, FAST);
    this.n++;
  }
  clear() { this.n = 0; }

  /** False when there is nothing to see. */
  draw(now: number, paint: Paint): boolean {
    const { log, n, shape: { verts, colors } } = this; let seen = false;
    for (let i = 0; i < n && !seen; i++) seen = log[i * SPOT + 7] > 0.01 && log[i * SPOT] > now - LONG;
    if (n < 2 || !seen) return false;
    const [near, far] = paint.swatch, { shine } = paint, first = log[0]; let j = n - 2;
    for (let i = 0; i <= STEPS; i++) {
      const k = i / STEPS, want = now - LONG * k, at = want > first ? want : first; while (j > 0 && log[j * SPOT] > at) j--;
      const b = j * SPOT, c = b + SPOT, a = j ? b - SPOT : b, d = j + 2 < n ? c + SPOT : c, u = Math.max(0, Math.min(1, (at - log[b]) / (log[c] - log[b]))), u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 3 * u2 - 2 * u3, h3 = u3 - u2, v = i * 9, w = i * 12;
      for (let x = 0; x < 3; x++) {
        const B = log[b + 1 + x], C = log[c + 1 + x], E = log[b + 4 + x], F = log[c + 4 + x];
        const r = h0 * B + h1 * (C - log[a + 1 + x]) * 0.5 + h2 * C + h3 * (log[d + 1 + x] - B) * 0.5, t = h0 * E + h1 * (F - log[a + 4 + x]) * 0.5 + h2 * F + h3 * (log[d + 4 + x] - E) * 0.5;
        verts[v + x] = r; verts[v + 3 + x] = r + (t - r) * 0.72; verts[v + 6 + x] = t;
        const e = near[x] + (shine[x] - near[x]) * 0.45, color = e + (far[x] - e) * k; colors[w + x] = colors[w + 4 + x] = colors[w + 8 + x] = color;
      }
      const bright = want < first ? 0 : (log[b + 7] + (log[c + 7] - log[b + 7]) * u) * (1 - k) ** 1.4;
      colors[w + 3] = 0; colors[w + 7] = 0.2 * bright; colors[w + 11] = 0.62 * bright;
    }
    return true;
  }
}

/** A spot far inside of the blade and its tip while it is folded like that. In meters of the mesh. */
export function edge(kind: number, fold: Stay["fold"]): [V3, V3] {
  const { part, root, tip } = ENDS[kind], t = folded(kind, ...fold)[part], put = (p: P2): V3 => [t.cos * p[0] - t.sin * p[1] + t.x, t.sin * p[0] + t.cos * p[1] + t.y, 0];
  return [put(root), put(tip)];
}
