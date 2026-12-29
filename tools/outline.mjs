// Turns curves into clean triangles. shapes.mjs and letters.mjs use it.
import { createRequire } from "module";
const require = createRequire(process.env.FROM ?? `${process.cwd()}/`);
const cut = require("earcut"), earcut = cut.default ?? cut;
export const clip = require("clipper-lib");
export const SCALE = 100;

export const path = rings => rings.map(r => r.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) })));
const curve = (a, b, c, d, n) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); });
const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Lines out of curves. step is how long one piece may be. */
export function flatten(list, step) {
  const rings = []; let ring = [], at = [0, 0];
  const bend = (a, b, c, d) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1]); ring.push(...curve(a, b, c, d, Math.max(2, Math.min(8, Math.round(len / step))))); at = d; };
  for (const s of list) {
    if (s.type === "M") { if (ring.length > 1) rings.push({ ring, closed: false }); ring = [at = [s.x, s.y]]; }
    else if (s.type === "L") ring.push(at = [s.x, s.y]);
    else if (s.type === "C") bend(at, [s.x1, s.y1], [s.x2, s.y2], [s.x, s.y]);
    else if (s.type === "Q") bend(at, mid(at, [s.x1, s.y1], 2 / 3), mid([s.x, s.y], [s.x1, s.y1], 2 / 3), [s.x, s.y]);
    else if (s.type === "Z") { if (ring.length > 1) rings.push({ ring, closed: true }); at = ring[0]; ring = [at]; }
  }
  if (ring.length > 1) rings.push({ ring, closed: false });
  return rings;
}
/** Clean outlines without overlaps. Outer ones run one way and holes the other way. */
export function shape(tree, digits, detail) {
  const at = v => Math.round((v / SCALE) * digits), out = { sizes: [], points: [], tris: [] };
  const take = (outer, holes) => {
    const rings = [outer, ...holes].map(r => clip.Clipper.CleanPolygon(r, detail * SCALE)).filter(r => r.length > 2), flat = [], starts = [], base = out.points.length / 2; let n = 0;
    if (!rings.length) return;
    rings.forEach((r, i) => { if (i) starts.push(n); for (const p of r) flat.push(at(p.X), at(p.Y)); n += r.length; out.sizes.push(r.length); });
    out.points.push(...flat); out.tris.push(...earcut(flat, starts).map(t => t + base));
  };
  const walk = node => { for (const c of node.Childs()) { take(c.Contour(), c.Childs().map(h => h.Contour())); for (const h of c.Childs()) walk(h); } };
  walk(tree); return out;
}
export function union(rings, fill) {
  const c = new clip.Clipper(), tree = new clip.PolyTree(); c.AddPaths(rings, clip.PolyType.ptSubject, true); c.Execute(clip.ClipType.ctUnion, tree, fill, fill); return tree;
}
export const text = o => `[${o.sizes.join()}],[${o.points.join()}],[${o.tris.join()}]`;
