import { add, qmul, type Quat, type V3 } from "./math.ts";
import { hex, mix, type Rgba } from "./mesh.ts";

/** The shapes of every knife. x runs along the blade and y points to its back. Here everything is in millimeters and tools/knives.mjs paints the pictures from the same numbers. */
export type P2 = [number, number];
export type Role = "blade" | "handle" | "metal" | "accent";
const ROLES: Role[] = ["blade", "handle", "metal", "accent"];
/** One slice of a knife: the back and then the edge. Blades also say how far down it gets thin (grind) and how far the back is cut (swedge). 1 at the end makes a corner. */
export type Rib = [backX: number, backY: number, edgeX: number, edgeY: number, grind?: number, swedge?: number, corner?: number];
export interface Solid { ribs: Rib[]; thick: number; role: Role; part?: number; sub?: number; /** How thick the back is. */ back?: number; caps?: boolean; lift?: number }
export interface Ring { at: P2; r: number; hole: number; thick: number; role: Role }
/** Turns in the plane of the knife. */
export interface Turn { cos: number; sin: number; x: number; y: number }
export type Move = "draw" | "spin" | "inspect";
export interface Kind {
  id: string; name: string; tip: string; pair?: boolean; solids: Solid[]; rings?: Ring[];
  /** Milliseconds of both tricks. */
  time: [number, number];
  /** Where the handle ends and how high its middle is and the spot that it turns around in the air. */
  guard: number; middle: number; balance: P2;
  /** The part of the plane that is on the picture. Every part of the knife can sit a bit to the right on it so nothing hides anything. */
  sheet: [number, number, number, number]; shift?: number[];
  /** Folded away in here. */
  cover?: [number, number, number, number];
}

export const still: Turn = { cos: 1, sin: 0, x: 0, y: 0 };
export function around(p: P2, angle: number): Turn { const cos = Math.cos(angle), sin = Math.sin(angle); return { cos, sin, x: p[0] - cos * p[0] + sin * p[1], y: p[1] - sin * p[0] - cos * p[1] }; }
const TAU = Math.PI * 2;
const box = (x: number, y: number, w: number, h: number): Rib[] => [[x, y + h, x, y, 0, 0, 1], [x + w, y + h, x + w, y, 0, 0, 1]];
/** The teeth on the back of a blade. */
const teeth = (x: number, y: number, n: number, step: number, high: number, slope = 0): Solid[] => Array.from({ length: n }, (_, i) => { const a = x + i * step, b = y + i * step * slope; return { ribs: [[a, b + high, a, b - 1, 0, 0, 1], [a + step * 0.92, b + slope * step, a + step * 0.92, b - 1, 0, 0, 1]], thick: 4.5, role: "blade", sub: 1, back: 0.35, caps: true }; });
const bar = (low: number, high: number): Rib[] => [[-106, high - 2.5, -106, low + 2.5], [-102, high, -102, low], [-60, high, -60, low], [0, high, 0, low], [50, high, 50, low], [61, high - 0.6, 61, low + 0.6], [66, high - 3.5, 66, low + 3.5]];

export const KINDS: Kind[] = [
  { id: "karambit", name: "Karambit", tip: "The claw with the ring", time: [1250, 1500], guard: 47, middle: 3, balance: [30, 5], sheet: [-106, -100, 162, 32], shift: [0], rings: [{ at: [-78.5, -22], r: 19.5, hole: 13.5, thick: 9, role: "metal" }], solids: [
    { role: "handle", thick: 18, caps: true, sub: 3, ribs: [[-68, -9.5, -59, -31.5], [-49, 4, -42, -21.5], [-29, 11.5, -25, -17.5], [-11, 15.5, -9, -9.8], [9, 18.4, 8, -13.2], [28, 20.4, 26, -7.8], [47, 21.6, 47, -10.2]] },
    { role: "blade", thick: 8, sub: 4, ribs: [[40, 20.5, 40, -8, 0.6, 0.08], [55, 24, 53, -8, 0.58, 0.1], [81.9, 21.8, 74.0, -5.6, 0.56, 0.1], [104.7, 11.3, 89.9, -12.4, 0.54, 0.12], [123.1, -5.4, 103.8, -22.8, 0.52, 0.16], [135.2, -26.9, 115.4, -36.5, 0.5, 0.2], [140.0, -50.4, 123.7, -53.2, 0.5, 0.24], [137.7, -72.1, 127.7, -71.2, 0.5, 0.26], [132.3, -86.6, 127.8, -85.3, 0.5, 0.24], [127.0, -94.7, 127.0, -94.7, 0.5, 0.2]] }] },
  { id: "butterfly", name: "Butterfly", tip: "Flips open and closed", time: [1450, 1300], guard: 52, middle: 0, balance: [58, 0], sheet: [-114, -20, 252, 20], shift: [0, 26, 0], cover: [-108, -16, 67, 16], solids: [
    { role: "metal", thick: 13, sub: 1, caps: true, ribs: bar(-15, -1.6) }, { role: "accent", thick: 5, sub: 1, caps: true, ribs: [[-113, -4, -113, -12.5, 0, 0, 1], [-104, -4, -104, -12.5, 0, 0, 1]], lift: 0 },
    { role: "blade", part: 1, thick: 6.5, sub: 3, ribs: [[47, 12, 47, -12, 0.55, 0.1], [70, 13.5, 70, -13.5, 0.5, 0.1], [110, 13.5, 110, -14.5, 0.48, 0.1], [148, 13, 148, -15, 0.48, 0.12, 1], [172, 8.5, 172, -14.5, 0.5, 0.24], [195, 4.5, 195, -11.5, 0.5, 0.28], [209, 1.5, 210, -6.5, 0.5, 0.3], [221, -1, 221, -1, 0.5, 0.3]] },
    { role: "metal", part: 2, thick: 13, sub: 1, caps: true, ribs: bar(1.6, 15) }] },
  { id: "bayonet", name: "Bayonet", tip: "Long and straight", time: [1350, 850], guard: 53, middle: 0, balance: [48, 0], sheet: [-92, -28, 250, 46], shift: [0], rings: [{ at: [56.5, 31], r: 11, hole: 7.2, thick: 7, role: "metal" }], solids: [
    { role: "metal", thick: 27, sub: 1, caps: true, ribs: [[-84, 11, -84, -11], [-81, 15, -81, -15, 0, 0, 1], [-67, 15, -67, -15, 0, 0, 1]] },
    { role: "handle", thick: 24, sub: 3, caps: true, ribs: [[-68, 13, -68, -13], [-40, 14.5, -40, -14.5], [-5, 13.5, -5, -13.5], [30, 14.2, 30, -14.2], [53, 13.5, 53, -13.5]] },
    { role: "metal", thick: 21, sub: 1, caps: true, ribs: box(53, -24, 7, 47), lift: 0.054 },
    { role: "blade", thick: 8, sub: 3, ribs: [[58, 15, 58, -14.5, 0.55, 0.06], [100, 15, 100, -15.5, 0.55, 0.06], [168, 15, 168, -16, 0.55, 0.08, 1], [190, 8.5, 190, -15.5, 0.52, 0.3], [212, 4, 212, -11.5, 0.5, 0.34], [227, 1, 228, -5.5, 0.5, 0.34], [239, -0.5, 239, -0.5, 0.5, 0.34]] }, ...teeth(84, 15, 9, 7.5, 3.6)] },
  { id: "flip", name: "Flip Knife", tip: "Folds in and snaps open", time: [1050, 1200], guard: 58, middle: 1, balance: [45, 1], sheet: [-98, -26, 252, 36], shift: [0, 32], cover: [-92, -17, 73, 17], solids: [
    { role: "handle", thick: 17, sub: 3, caps: true, ribs: [[-92, 4, -92, -10], [-82, 11, -84, -17], [-55, 14, -55, -14], [-25, 16.5, -25, -10.5], [8, 15.5, 8, -14.5], [42, 14.5, 42, -12.5]] },
    { role: "metal", thick: 17.4, sub: 2, caps: true, ribs: [[41, 14.5, 41, -12.5], [58, 16.5, 58, -14], [73, 13, 70, -12.5]] },
    { role: "blade", part: 1, thick: 6.5, sub: 4, ribs: [[48, 11, 48, -11, 0.55, 0.1], [70, 13, 70, -12.5, 0.55, 0.1], [92, 19, 92, -15.5, 0.55, 0.1], [118, 16, 118, -18, 0.52, 0.12], [150, 11.5, 150, -17.5, 0.5, 0.2], [178, 12, 180, -9.5, 0.5, 0.26], [200, 17.5, 202, 5, 0.5, 0.26], [217, 27, 217, 27, 0.5, 0.26]] }] },
  { id: "huntsman", name: "Huntsman", tip: "Big with a sharp corner", time: [1100, 850], guard: 56, middle: -1, balance: [52, 0], sheet: [-104, -34, 252, 34], shift: [0], solids: [
    { role: "metal", thick: 20, sub: 1, caps: true, ribs: [[-98, 9, -94, -17, 0, 0, 1], [-82, 15.5, -78, -19, 0, 0, 1]] },
    { role: "handle", thick: 23, sub: 3, caps: true, ribs: [[-82, 14, -79, -17.5], [-55, 17, -52, -12.5], [-22, 14, -20, -17], [10, 15.5, 10, -13.5], [38, 17, 38, -16.5], [57, 18, 57, -17]] },
    { role: "metal", thick: 20, sub: 1, caps: true, ribs: [[56, 22, 56, -23, 0, 0, 1], [65, 20, 67, -21, 0, 0, 1]], lift: 0.054 },
    { role: "blade", thick: 10, sub: 3, ribs: [[62, 17, 62, -16, 0.5, 0.08], [80, 17, 78, -17.5, 0.5, 0.08], [130, 19, 130, -21, 0.48, 0.08], [186, 21, 184, -25.5, 0.46, 0.1, 1], [212, 9, 214, -16, 0.5, 0.36], [240, -5, 240, -5, 0.5, 0.36]] }, ...teeth(84, 17.2, 6, 8, 3.8, 0.035)] },
  { id: "daggers", name: "Shadow Daggers", tip: "One in each hand", pair: true, time: [900, 850], guard: 0, middle: 0, balance: [30, 0], sheet: [-24, -52, 176, 52], shift: [0], solids: [
    { role: "handle", thick: 24, sub: 1, caps: true, ribs: [[-15, 40, -15, -40], [-13, 44, -13, -44], [-8, 46, -8, -46], [0, 46.5, 0, -46.5], [8, 45, 8, -45], [13, 41, 13, -41]] },
    { role: "metal", thick: 13, sub: 2, ribs: [[12, 15, 12, -15], [24, 9, 24, -9], [38, 11, 38, -11], [46, 17, 46, -17]], lift: 0.045 },
    { role: "metal", thick: 17, sub: 1, caps: true, ribs: [[44, 26, 44, -26, 0, 0, 1], [52, 29, 52, -29, 0, 0, 1]], lift: 0.054 },
    { role: "blade", thick: 9, sub: 3, back: 0.06, ribs: [[50, 23, 50, -23, 0.5, 0.5], [78, 22, 78, -22, 0.5, 0.5], [112, 15.5, 112, -15.5, 0.5, 0.5], [142, 7, 142, -7, 0.5, 0.5], [164, 0, 164, 0, 0.5, 0.5]] }] },
];

/** All slices with the smooth ones in between. */
export function slices(list: Rib[], sub: number): number[][] {
  const out: number[][] = [], at = (r: Rib, j: number) => r[j] ?? 0;
  for (let i = 0; i + 1 < list.length; i++) {
    const b = list[i], c = list[i + 1], a = b[6] || !i ? b : list[i - 1], d = c[6] || i + 2 === list.length ? c : list[i + 2];
    for (let k = i ? 1 : 0; k <= sub; k++) {
      const t = k / sub;
      out.push(Array.from({ length: 6 }, (_, j) => { const B = at(b, j), C = at(c, j), m = a === b ? C - B : (C - at(a, j)) / 2, n = d === c ? C - B : (at(d, j) - B) / 2; return (2 * t * t * t - 3 * t * t + 1) * B + (t * t * t - 2 * t * t + t) * m + (3 * t * t - 2 * t * t * t) * C + (t * t * t - t * t) * n; }));
    }
  }
  return out;
}

// ---- mesh ---

export interface Model {
  /** Points with the way they face and their place on the picture. */
  points: Float32Array; ways: Float32Array; uvs: Float32Array; spots: Uint8Array;
  /** Four points for every face. */
  faces: Int32Array; mids: Float32Array; outs: Float32Array; roles: Uint8Array; part: Uint8Array; lift: Float32Array;
  parts: number;
}

export function build(kind: Kind): Model {
  const points: number[] = [], ways: number[] = [], uvs: number[] = [], spots: number[] = [], faces: number[] = [], mids: number[] = [], outs: number[] = [], roles: Role[] = [], part: number[] = [], lift: number[] = [];
  const [x0, y0, x1, y1] = kind.sheet, W = x1 - x0, H = y1 - y0;
  const unit = (n: V3): V3 => { const l = Math.hypot(...n); return l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0]; };
  const facing = (a: V3, b: V3, c: V3, d: V3, inside: V3): V3 => {
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = unit([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]);
    return n[0] * ((a[0] + c[0]) / 2 - inside[0]) + n[1] * ((a[1] + c[1]) / 2 - inside[1]) + n[2] * ((a[2] + c[2]) / 2 - inside[2]) < 0 ? [-n[0], -n[1], -n[2]] : n;
  };
  /** A row of loops that get connected. round lets the light flow over the corners. */
  const skin = (loops: V3[][], role: Role, p: number, up: number, round: boolean, closed: boolean, caps: boolean, bow = 0) => {
    const m = loops[0].length, n = loops.length, spans = closed ? n : n - 1, mid = loops.map(l => l.reduce((s, q) => [s[0] + q[0] / m, s[1] + q[1] / m, s[2] + q[2] / m] as V3, [0, 0, 0] as V3));
    const N = Array.from({ length: spans }, (_, i) => Array.from({ length: m }, (_, k) => { const a = loops[i], b = loops[(i + 1) % n], c = mid[i], d = mid[(i + 1) % n]; return facing(a[k], b[k], b[(k + 1) % m], a[(k + 1) % m], [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2]); }));
    const point = (q: V3, way: V3, center: V3, side: number) => {
      points.push(q[0] / 1000, q[1] / 1000, q[2] / 1000); ways.push(...way); spots.push(p);
      // A tiny bit further in so the edge never shows what is around it on the picture.
      const len = Math.hypot(q[0] - center[0], q[1] - center[1]) || 1, pull = Math.min(0.9, len * 0.3) / len, x = q[0] + (center[0] - q[0]) * pull + (kind.shift?.[p] ?? 0), y = q[1] + (center[1] - q[1]) * pull;
      uvs.push(Math.max(0, Math.min(1, (x - x0) / W)), Math.max(0, Math.min(1, ((y - y0) / H) * 0.5 + (side <= 0 ? 0.5 : 0))));
      return spots.length - 1;
    };
    const face = (q: number[], out: V3, higher = up) => {
      if (!(out[0] || out[1] || out[2])) return;
      faces.push(...q); outs.push(...out); roles.push(role); part.push(p); lift.push(higher);
      for (let j = 0; j < 3; j++) mids.push(q.reduce((s, i) => s + points[i * 3 + j] / 4, 0));
    };
    /** A flat blade would show the same bit of the room everywhere. This one is a tiny bit round so the light runs along it. */
    const bent = (i: number, k: number, w: V3): V3 => {
      const a = mid[Math.max(0, i - 1)], b = mid[Math.min(n - 1, i + 1)], l = loops[i], s = (i / (n - 1) - 0.5) * 2 * bow, long = unit([b[0] - a[0], b[1] - a[1], 0]), wide = unit([l[3][0] - l[0][0], l[3][1] - l[0][1], 0]), c = k === 3 ? 0.3 : k === 2 || k === 4 ? 0.12 : k === 1 || k === 5 ? -0.12 : -0.25;
      return unit([w[0] + long[0] * s + wide[0] * c, w[1] + long[1] * s + wide[1] * c, w[2]]);
    };
    const way = (i: number, k: number, end: number): V3 => {
      const near = [i, end ? i + 1 : i - 1].map(v => (closed ? (v + n) % n : v)).filter(v => v >= 0 && v < spans).map(v => N[v][k]), own = N[i][k];
      // A real corner stays a corner.
      return unit(near.filter(v => v[0] * own[0] + v[1] * own[1] + v[2] * own[2] > 0.6).reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]] as V3, [0, 0, 0] as V3));
    };
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m; let last: number[] | null = null, first: number[] | null = null;
      for (let i = 0; i < spans; i++) {
        const row = (at: number, e: number) => { const l = loops[at % n], side = l[k][2] + l[k2][2]; return [k, k2].map((c, j) => { let w = way(i, k, e); if (round) { const v = way(i, j ? k2 : (k + m - 1) % m, e); w = unit([w[0] * 1.3 + v[0], w[1] * 1.3 + v[1], w[2] * 1.3 + v[2]]); } return point(l[c], bow ? bent(at, c, w) : w, mid[at % n], side); }); };
        const sharp = i && N[i][k].reduce((s, v, j) => s + v * N[i - 1][k][j], 0) <= 0.6, a: number[] = last && !sharp ? last : row(i, 0), b: number[] = closed && i === spans - 1 ? first! : row(i + 1, 1);
        if (!i) first = a;
        face([a[0], b[0], b[1], a[1]], N[i][k]); last = b;
      }
    }
    if (caps) for (const e of [0, n - 1]) {
      const l = loops[e], from = mid[e ? n - 2 : 1], out = unit([mid[e][0] - from[0], mid[e][1] - from[1], 0]), h = m / 2;
      for (let j = 0; j + 1 < h; j++) face([l[j], l[j + 1], l[m - 2 - j], l[m - 1 - j]].map(q => point(q, out, mid[e], -1)), out, e ? -0.03 : up);
    }
  };
  for (const s of kind.solids) {
    const rows = slices(s.ribs, s.sub ?? 2), h = s.thick / 2, blade = s.role === "blade" && !s.caps, n = rows.length - 1;
    skin(rows.map(([tx, ty, bx, by, grind, swedge], i) => {
      const at = (k: number, z: number): V3 => [tx + (bx - tx) * k, ty + (by - ty) * k, z];
      if (blade) { const t = h * Math.min(1, 0.06 + (1 - i / n) * 3.2), back = t * (s.back ?? 0.45), sw = Math.min(swedge, grind); return [at(0, back), at(sw, t), at(grind, t), at(1, 0), at(grind, -t), at(sw, -t), at(0, -back)]; }
      if (s.back) return [at(0, h * s.back), at(1, h), at(1, -h), at(0, -h * s.back)];
      return [at(0, h * 0.5), at(0.2, h), at(0.8, h), at(1, h * 0.5), at(1, -h * 0.5), at(0.8, -h), at(0.2, -h), at(0, -h * 0.5)];
    }), s.role, s.part ?? 0, s.lift ?? (blade || s.back ? 0 : 0.05), !blade && !s.back && s.thick > 9 && (s.sub ?? 2) > 1, false, !!s.caps, blade ? 0.42 : 0);
  }
  for (const r of kind.rings ?? []) {
    const sides = 18, w = (r.r - r.hole) / 2, c = r.r - w, h = r.thick / 2;
    skin(Array.from({ length: sides }, (_, i) => { const a = (i / sides) * TAU, x = Math.cos(a), y = Math.sin(a), at = (d: number, z: number): V3 => [r.at[0] + x * (c + d), r.at[1] + y * (c + d), z]; return [at(w, h * 0.45), at(w * 0.35, h), at(-w * 0.35, h), at(-w, h * 0.45), at(-w, -h * 0.45), at(-w * 0.35, -h), at(w * 0.35, -h), at(w, -h * 0.45)]; }), r.role, 0, 0.04, true, true, false);
  }
  return { points: new Float32Array(points), ways: new Float32Array(ways), uvs: new Float32Array(uvs), spots: new Uint8Array(spots), faces: new Int32Array(faces), mids: new Float32Array(mids), outs: new Float32Array(outs), roles: Uint8Array.from(roles.map(r => ROLES.indexOf(r))), part: new Uint8Array(part), lift: new Float32Array(lift), parts: 1 + Math.max(...part) };
}

// ---- moves ---

export const turn = (axis: 0 | 1 | 2, a: number): Quat => { const q: Quat = [0, 0, 0, Math.cos(a / 2)]; q[axis] = Math.sin(a / 2); return q; };
// ---- paint ---

/** Without a picture a knife still has these colours. tint goes over the picture. */
export interface Paint { id: string; name: string; tip: string; swatch: [Rgba, Rgba]; plain: Record<Role, Rgba>; tint?: Record<Role, Rgba>; shine: Rgba }
const c = hex, WHITE: Rgba = [1, 1, 1, 1];
const plain = (blade: string, handle: string, metal: string, accent: string): Record<Role, Rgba> => ({ blade: c(blade), handle: c(handle), metal: c(metal), accent: c(accent) });
/** The one that follows the menu. */
export function themed(edge: Rgba, panel: Rgba): Paint {
  const dark = mix(mix(panel, [0, 0, 0, 1], 0.35), [0.3, 0.3, 0.33, 1], 0.35), all = { blade: edge, handle: mix(dark, edge, 0.1), metal: mix(edge, [0.5, 0.5, 0.54, 1], 0.72), accent: edge };
  return { ...LIBPASTE, swatch: [edge, dark], plain: all, tint: { ...all, handle: all.handle.map((v, i) => (i < 3 ? Math.min(1, v * 1.6) : 1)) as unknown as Rgba }, shine: mix(edge, WHITE, 0.8) };
}
const LIBPASTE = { id: "libpaste", name: "LibPaste", tip: "Takes the color of your menu" };
export const PAINTS: Paint[] = [
  themed(c("#ff7ab8"), c("#1c1420")),
  { id: "fade", name: "Fade", tip: "Yellow to pink to blue", swatch: [c("#ffb13c"), c("#a24bff")], plain: plain("#e85a9a", "#26262c", "#b9bcc6", "#ffd23e"), shine: c("#fff6ff") },
  { id: "doppler", name: "Doppler", tip: "Dark waves of pink and blue", swatch: [c("#e0246e"), c("#2f55ff")], plain: plain("#7a1c8a", "#15131c", "#4d4a5c", "#e0246e"), shine: c("#ffe6ff") },
  { id: "tiger", name: "Tiger", tip: "Gold with dark stripes", swatch: [c("#ffb52e"), c("#4a2207")], plain: plain("#e59322", "#2b1a0d", "#8a5a1c", "#ffb52e"), shine: c("#fff0cc") },
  { id: "crimson", name: "Crimson", tip: "Red with a black web", swatch: [c("#e01a2e"), c("#14060a")], plain: plain("#c01628", "#17090c", "#4b3034", "#e01a2e"), shine: c("#ffe2e2") },
  { id: "gold", name: "Gold", tip: "Hammered gold from one end to the other", swatch: [c("#ffe28a"), c("#b8790f")], plain: plain("#ffcf4d", "#c98a1b", "#ffcf4d", "#fff0b0"), shine: c("#fffbe6") },
];

// ---- light and order ---

/** How much every part mirrors and how bright it is in the shadow and in the light. */
const GLOSS: Record<Role, number> = { blade: 0.86, metal: 0.8, handle: 0.2, accent: 0.7 }, SHADE: Record<Role, [number, number]> = { blade: [0.78, 0.3], metal: [0.7, 0.36], handle: [0.66, 0.46], accent: [0.75, 0.35] };
class Quads {
  readonly verts: Float32Array; readonly colors: Float32Array; readonly uvs?: Float32Array; readonly tris: Int32Array; count = 0; indices = 0;
  constructor(n: number, uvs: boolean) { this.verts = new Float32Array(n * 12); this.colors = new Float32Array(n * 16).fill(1); if (uvs) this.uvs = new Float32Array(n * 8); this.tris = new Int32Array(n * 6); for (let i = 0; i < n; i++) this.tris.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6); }
  done(quads: number) { this.count = quads * 4; this.indices = quads * 6; }
}

/** Draws one knife for one eye. Unity gets the pieces from back to front because nothing in the menu writes depth. */
export class Sketch {
  readonly base: Quads; readonly gloss: Quads | null;
  private order: Int32Array; private depth: Float32Array; private stamp: Int32Array; private run = 0;
  /** Place, light, place on the reflection and how strong it is. */
  private spot: Float32Array;
  /** Color and brightness and shine of every role. */
  private tone = new Float32Array(ROLES.length * 6); private shine!: Rgba;

  constructor(readonly model: Model, paint: Paint, readonly pictures: boolean) {
    const n = model.roles.length, m = model.spots.length;
    this.base = new Quads(n, pictures); this.gloss = pictures ? new Quads(n, true) : null;
    this.order = Int32Array.from({ length: n }, (_, i) => i); this.depth = new Float32Array(n); this.stamp = new Int32Array(m); this.spot = new Float32Array(m * 7);
    this.paint(paint);
  }

  paint(p: Paint) {
    const tint = this.pictures ? p.tint ?? { blade: WHITE, handle: WHITE, metal: WHITE, accent: WHITE } : p.plain; this.shine = p.shine;
    ROLES.forEach((r, i) => this.tone.set([tint[r][0], tint[r][1], tint[r][2], ...SHADE[r], GLOSS[r]], i * 6));
  }

  /** eye and light are seen from the knife. x, y and z are the ways of the world seen from the knife. */
  draw(eye: V3, light: V3, x: V3, y: V3, z: V3, parts: readonly Turn[], cover?: readonly number[]): this {
    const { model: { points, ways, uvs, spots, faces, mids, outs, roles, part, lift }, depth, order, stamp, spot, base, gloss, tone } = this, n = roles.length, w0 = this.shine[0], w1 = this.shine[1], w2 = this.shine[2], [ex, ey, ez] = eye, run = ++this.run, side = Math.abs(ez) / (Math.hypot(ex, ey, ez) || 1);
    for (let i = 0; i < n; i++) {
      const t = parts[part[i]] ?? still, a = mids[i * 3], b = mids[i * 3 + 1], p = outs[i * 3], q = outs[i * 3 + 1], dx = t.cos * a - t.sin * b + t.x - ex, dy = t.sin * a + t.cos * b + t.y - ey, dz = mids[i * 3 + 2] - ez;
      depth[i] = dx * (t.cos * p - t.sin * q) + dy * (t.sin * p + t.cos * q) + dz * outs[i * 3 + 2] < 0 ? Math.sqrt(dx * dx + dy * dy + dz * dz) - side * lift[i] + 0.2 : -1;
    }
    // Almost nothing changes from one time to the next so this is quick.
    for (let i = 1; i < n; i++) { const o = order[i], d = depth[o]; let j = i - 1; while (j >= 0 && depth[order[j]] < d) { order[j + 1] = order[j]; j--; } order[j + 1] = o; }
    let quads = 0, shiny = 0;
    for (let i = 0; i < n; i++) {
      const f = order[i];
      if (depth[f] < 0) break;
      const c = roles[f] * 6, low = tone[c + 3], more = tone[c + 4]; let strong = tone[c + 5];
      if (cover && part[f] === 1) { const t = parts[1], a = mids[f * 3], b = mids[f * 3 + 1], px = t.cos * a - t.sin * b + t.x, py = t.sin * a + t.cos * b + t.y; if (px * 1000 > cover[0] && px * 1000 < cover[2] && py * 1000 > cover[1] && py * 1000 < cover[3]) strong = 0; }
      for (let k = 0; k < 4; k++) {
        const p = faces[f * 4 + k], s = p * 7, v = quads * 4 + k;
        if (stamp[p] !== run) {
          stamp[p] = run;
          const t = parts[spots[p]] ?? still, a = points[p * 3], b = points[p * 3 + 1], X = t.cos * a - t.sin * b + t.x, Y = t.sin * a + t.cos * b + t.y, Z = points[p * 3 + 2], e = ways[p * 3], g = ways[p * 3 + 1], nx = t.cos * e - t.sin * g, ny = t.sin * e + t.cos * g, nz = ways[p * 3 + 2];
          let wx = ex - X, wy = ey - Y, wz = ez - Z; const l = 1 / Math.sqrt(wx * wx + wy * wy + wz * wz + 1e-12); wx *= l; wy *= l; wz *= l;
          const face = nx * wx + ny * wy + nz * wz, rx = 2 * face * nx - wx, ry = 2 * face * ny - wy, rz = 2 * face * nz - wz, edge = 1 - Math.max(0, face);
          const rX = rx * x[0] + ry * x[1] + rz * x[2], rY = rx * y[0] + ry * y[1] + rz * y[2], rZ = rx * z[0] + ry * z[1] + rz * z[2];
          spot[s] = X; spot[s + 1] = Y; spot[s + 2] = Z; spot[s + 3] = nx * light[0] + ny * light[1] + nz * light[2];
          spot[s + 4] = 0.5 + (rX * 0.8 + rZ * 0.6) * 0.485; spot[s + 5] = 0.5 + rY * 0.485; spot[s + 6] = 0.6 + 0.4 * edge * edge * edge;
        }
        const l = spot[s + 3], lit = Math.min(1, low + (l > 0 ? l * more : l * 0.12));
        base.verts[v * 3] = spot[s]; base.verts[v * 3 + 1] = spot[s + 1]; base.verts[v * 3 + 2] = spot[s + 2];
        base.colors[v * 4] = tone[c] * lit; base.colors[v * 4 + 1] = tone[c + 1] * lit; base.colors[v * 4 + 2] = tone[c + 2] * lit;
        if (base.uvs) { base.uvs[v * 2] = uvs[p * 2]; base.uvs[v * 2 + 1] = uvs[p * 2 + 1]; }
        if (gloss && strong) {
          const o = shiny * 4 + k;
          gloss.verts[o * 3] = spot[s]; gloss.verts[o * 3 + 1] = spot[s + 1]; gloss.verts[o * 3 + 2] = spot[s + 2];
          gloss.colors[o * 4] = w0; gloss.colors[o * 4 + 1] = w1; gloss.colors[o * 4 + 2] = w2; gloss.colors[o * 4 + 3] = strong * spot[s + 6];
          gloss.uvs![o * 2] = spot[s + 4]; gloss.uvs![o * 2 + 1] = spot[s + 5];
        }
      }
      quads++; if (gloss && strong) shiny++;
    }
    base.done(quads); gloss?.done(shiny);
    return this;
  }
}
