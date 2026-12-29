// Paints the picture of every knife in every skin and the reflection and writes src/knifepics.ts. Needs convert (ImageMagick) and the font:
// npm i --no-save @fontsource/figtree@5 opentype.js@1 && node tools/knives.mjs [kind skin size]
import { build } from "esbuild"; import { execFile, execFileSync } from "child_process"; import { createRequire } from "module"; import { mkdirSync, readFileSync, writeFileSync } from "fs"; import { tmpdir } from "os";
const WIDE = 1280, OUT = process.env.OUT ?? `${tmpdir()}/libpaste-knives`; mkdirSync(OUT, { recursive: true });
const code = (await build({ stdin: { contents: 'export { KINDS, slices } from "./src/knives.ts";', resolveDir: process.cwd() }, bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "error", plugins: [{ name: "fake", setup(b) { b.onResolve({ filter: /\/(il2|unity)\.ts$/ }, () => ({ path: `${process.cwd()}/test/fake.ts` })); } }] })).outputFiles[0].text;
writeFileSync(`${OUT}/model.${process.pid}.mjs`, code); const { KINDS, slices } = await import(`${OUT}/model.${process.pid}.mjs`);
const SKINS = ["libpaste", "fade", "doppler", "tiger", "crimson", "gold"], [, , only, skin, big] = process.argv;

// ---- small helpers ---
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
const fbm = (x, y, n = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; a *= 0.5; const X = x * 1.6 - y * 1.2 + 7.3; y = x * 1.2 + y * 1.6 + 3.1; x = X; } return s / t; };
const cells = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) { const X = i + m + hash(i + m, j + n), Y = j + n + hash(j + n + 91, i + m - 17), d = Math.hypot(X - x, Y - y); if (d < a) { b = a; a = d; id = hash(i + m + 5, j + n + 9); } else if (d < b) b = d; } return [a, b, id]; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t), ramp = (stops, t) => { const f = clamp(t, 0, 0.99999) * (stops.length - 1), i = Math.floor(f); return mix(stops[i], stops[i + 1], f - i); };

// ---- shapes with a distance. Less than 0 is inside ---
const pill = (x0, y0, x1, y1, r) => (x, y) => { const a = x1 - x0, b = y1 - y0, t = clamp(((x - x0) * a + (y - y0) * b) / (a * a + b * b || 1)); return Math.hypot(x - x0 - a * t, y - y0 - b * t) - r; };
const dot = (x0, y0, r) => (x, y) => Math.hypot(x - x0, y - y0) - r;
const outline = path => { const box = [1e9, 1e9, -1e9, -1e9]; for (const r of path) for (const [x, y] of r) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  return (x, y) => { const far = Math.max(box[0] - x, x - box[2], box[1] - y, y - box[3]); if (far > 1.5) return far; let d = 1e9, inside = false; for (const r of path) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[i], [bx, by] = r[j], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)); d = Math.min(d, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2); if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; } return Math.sqrt(d) * (inside ? -1 : 1); }; };

const opentype = createRequire(process.env.FROM ?? `${process.cwd()}/`)("opentype.js"), at = createRequire(process.env.FROM ?? `${process.cwd()}/`).resolve("@fontsource/figtree/package.json").replace("package.json", "files/"), font = file => { const b = readFileSync(at + file); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const HEAVY = font("figtree-latin-900-italic.woff"), BOLD = font("figtree-latin-800-normal.woff");
/** Letters along a line. way gives a place and an angle for every millimeter from the middle. flip is for the other side of the knife. */
function text(f, word, high, gap, way, flip) {
  const size = high / (f.tables.os2.sCapHeight / f.unitsPerEm), glyphs = [...word].map(ch => f.charToGlyph(ch)), wide = glyphs.map(g => (g.advanceWidth / f.unitsPerEm) * size + gap), total = wide.reduce((a, b) => a + b, 0) - gap; let left = -total / 2; const rings = [];
  glyphs.forEach((g, i) => {
    const mid = left + (wide[i] - gap) / 2, [px, py, a] = way(flip ? -mid : mid), cos = Math.cos(a), sin = Math.sin(a); let ring = [], x = 0, y = 0;
    const put = (X, Y) => { const u = (X - (wide[i] - gap) / 2) * (flip ? -1 : 1), v = -Y - high / 2; ring.push([px + cos * u - sin * v, py + sin * u + cos * v]); x = X; y = Y; };
    for (const c of g.getPath(0, 0, size).commands) { const [sx, sy] = [x, y]; if (c.type === "M") { if (ring.length) rings.push(ring); ring = []; put(c.x, c.y); } else if (c.type === "L") put(c.x, c.y); else if (c.type === "Q") for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; put(u * u * sx + 2 * u * t * c.x1 + t * t * c.x, u * u * sy + 2 * u * t * c.y1 + t * t * c.y); } else if (c.type === "C") for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; put(u ** 3 * sx + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * sy + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y); } }
    if (ring.length) rings.push(ring); left += wide[i];
  });
  return outline(rings);
}
const line = (x, y, a = 0) => s => [x + Math.cos(a) * s, y + Math.sin(a) * s, a];

// ---- what is on every knife. Depth is in millimeters and up is more than 0 ---
const screw = (x, y, r = 3.4) => [{ on: "handle", s: dot(x, y, r + 0.7), d: -0.9 }, { on: "handle", s: dot(x, y, r), d: 1.3, as: "accent" }, { on: "handle", s: (X, Y) => { const a = Math.atan2(Y - y, X - x), q = Math.hypot(X - x, Y - y); return q - r * (0.45 + 0.1 * Math.cos(a * 6)); }, d: -1.3, dark: 0.75 }];
const hole = (on, s, rim = 0.9) => [{ on, s: (x, y) => s(x, y) - rim, d: 0.35 }, { on, s, d: -2.4, dark: 0.93 }];
const cut = (on, s, d = -0.8, edge = 0.7) => ({ on, s, d, edge });
const ART = {
  karambit: { handle: "weave", logo: { high: 7.4, gap: 0.5, k: 0.31, mid: 0.4 }, small: { on: "handle", x: 10, y: -5.6, high: 3 }, list: [...screw(-45, -7.5), ...screw(-8, 7), ...screw(35, 8),
    ...Array.from({ length: 6 }, (_, i) => cut("blade", pill(48 + i * 4.2, 26, 48 + i * 4.2 + 0.4, 19.6 + i * 0.12, 0.75), -1)), cut("blade", (x, y, u, k, w) => (u > 0.12 && u < 0.86 ? Math.abs(k - 0.56 + 0.06 * u) * w - 0.35 : 9), -0.35, 0.4), cut("metal", (x, y) => Math.abs(Math.hypot(x + 78.5, y + 22) - 16.5) - 0.45, -0.5, 0.5)] },
  butterfly: { handle: "weave", logo: { high: 8, gap: 0.7, x: 122, y: 5.6 }, small: { on: "blade", x: 122, y: -2.4, high: 2.6 }, list: [...[-8.3, 8.3].flatMap(y => [-86, -61, -36, -11, 14].flatMap(x => hole("metal", pill(x, y, x + 13, y, 2.9)))), ...[-8.3, 8.3].flatMap(y => [...["metal", "blade"].flatMap(on => [{ on, s: dot(58, y, 4.6), d: -0.7 }, { on, s: dot(58, y, 3.9), d: 1.1, as: "accent" }, { on, s: pill(56, y - 1.4, 60, y + 1.4, 0.55), d: -1, dark: 0.7 }])]),
    ...[-3, 3].map(y => ({ on: "metal", s: dot(-98, y * 2.8, 2.1), d: 0.8, as: "accent" })), cut("blade", pill(80, 11, 146, 11, 0.7), -0.6), ...[0, 1, 2].flatMap(i => hole("blade", dot(72, 0 + (i - 1) * 6.2, 1.9), 0.5))] },
  bayonet: { handle: "checker", logo: { high: 7.4, gap: 0.7, x: 124, y: 2.8 }, small: { on: "metal", x: 1e4, y: 0, high: 2 }, list: [cut("blade", pill(78, 9.6, 172, 9.6, 1.5), -1.3, 1.4), cut("blade", pill(150, 3, 190, 1, 0.01), -0.01), ...[-60, 45].map(x => cut("handle", (X, Y) => Math.abs(X - x) - 1.1, -1.4, 0.9)), { on: "metal", s: dot(-74, 0, 4.4), d: -1 }, { on: "metal", s: dot(-74, 0, 3.6), d: 1, as: "accent" }, cut("metal", (x, y) => (x > 40 ? Math.abs(Math.abs(y) - 19) - 0.5 : 9), -0.7)] },
  flip: { handle: "wood", logo: { high: 7.2, gap: 0.6, x: 134, y: 4.4, a: -0.05 }, small: { on: "handle", x: -18, y: 4, high: 3.4 }, list: [...hole("blade", pill(89, 8.6, 97, 9.2, 3), 1), ...screw(-60, 0, 3), ...screw(25, 1.5, 3), ...hole("handle", dot(-80, -4, 3), 1.1), { on: "metal", s: dot(60, 1, 6.4), d: -0.8 }, { on: "metal", s: dot(60, 1, 5.6), d: 1.2, as: "accent" }, { on: "metal", s: (X, Y) => Math.hypot(X - 60, Y - 1) - 2.6 - 0.5 * Math.cos(Math.atan2(Y - 1, X - 60) * 6), d: -1.2, dark: 0.75 },
    cut("metal", pill(47, 12, 47, -10, 0.5), -0.6), cut("metal", pill(50, 13, 50, -11, 0.5), -0.6), cut("blade", (x, y, u, k, w) => (u > 0.3 && u < 0.9 ? Math.abs(k - 0.15) * w - 0.4 : 9), -0.4, 0.4)] },
  huntsman: { handle: "cord", logo: { high: 9.4, gap: 0.8, x: 134, y: 7.6, a: 0.03 }, small: { on: "blade", x: 160, y: -1.6, high: 3 }, list: [cut("blade", pill(82, -0.6, 128, -0.8, 0.9), -0.9, 1), ...hole("metal", dot(-88, -3, 3.4), 1), ...[74].flatMap(x => hole("blade", pill(x, -6, x, 7, 1.7), 0.6)), cut("metal", (x, y) => (x > 40 ? Math.abs(x - 61) - 0.5 : 9), -0.7)] },
  daggers: { handle: "grip", logo: { high: 5.6, gap: 0.45, x: 92, y: 9.2, a: -0.06 }, small: { on: "handle", x: 1e4, y: 0, high: 2 }, list: [...[-5, 5].flatMap(y => hole("blade", dot(61, y * 1.3, 2.6), 0.7)), ...screw(0, 32, 2.7), ...screw(0, -32, 2.7), cut("metal", (x, y) => (x > 43 ? Math.abs(x - 48.5) - 0.5 : Math.abs(y) - 1.6), -0.8), cut("blade", (x, y, u, k, w) => (u > 0.16 && u < 0.88 ? Math.abs(Math.abs(k - 0.5) - 0.045) * w - 0.35 : 9), -0.5, 0.5)] },
};
/** How the grip feels. */
const FEEL = {
  weave: (x, y) => { const a = (x + y) / 2.6, b = (x - y) / 2.6, i = Math.floor(a) + Math.floor(b), u = a - Math.floor(a), v = b - Math.floor(b); return [0.32 * (i & 1 ? Math.sin(u * Math.PI) : Math.sin(v * Math.PI)), i & 1 ? 0.12 : -0.08]; },
  checker: (x, y) => { const a = (x + y) / 3.1, b = (x - y) / 3.1, d = Math.min(Math.abs(a - Math.round(a)), Math.abs(b - Math.round(b))); return [0.9 * soft(0, 0.3, d), 0]; },
  wood: (x, y) => { const n = fbm(x * 0.045, y * 0.32 + fbm(x * 0.03, y * 0.1) * 3, 5), g = Math.sin(n * 30); return [0.1 * g, 0.32 * (n - 0.5) + 0.12 * g]; },
  cord: (x, y) => { const p = 7.2, t = (x + y * 0.5) / p, u = t - Math.floor(t), d = Math.abs(u - 0.5) * 2, knot = Math.abs(y + 1.5 - Math.sin(x * 0.1) * 1.2), th = 0.08 * Math.sin((x * 1.6 - y * 3.1)); return [2.3 * Math.sqrt(1 - Math.min(0.98, d * d)) + th + (knot < 3 ? 0.8 * (1 - knot / 3) : 0), -0.2 * d + 0.12 * Math.sin(x * 2.1 - y * 4)]; },
  grip: (x, y) => { const u = (y / 4.2) - Math.floor(y / 4.2); return [Math.abs(y) < 27 ? 1.1 * soft(0, 0.25, Math.min(u, 1 - u)) : 0.4, 0]; },
};

// ---- skins. Every blade gives a color for a place and how far along (u) and across (k) it is ---
const web = (x, y) => { let near = 1e9, c = null; for (const p of [[66, 16], [128, -17], [204, 1], [132, -42]]) { const d = Math.hypot(x - p[0], y - p[1]); if (d < near) { near = d; c = p; } } const a = Math.atan2(y - c[1], x - c[0]) + 0.3, n = 10, f = (a / (Math.PI * 2)) * n + 40, u = f - Math.floor(f), r = near * (1 - 0.16 * Math.sin(u * Math.PI)) + 1.2 * noise(x * 0.2, y * 0.2), s = r / 7.5, ring = Math.abs(s - Math.round(s)) * 7.5, ray = (Math.min(u, 1 - u) / n) * Math.PI * 2 * near; return Math.min(ring, ray); };
const FADE = ["#3f62ff", "#7a45f5", "#c93fd6", "#ff4a94", "#ff7f45", "#ffc531", "#ffe25a"].map(rgb), DOP = ["#07030f", "#1a0638", "#5a0c86", "#c21b86", "#ff4d9d", "#6a1fb0", "#1f2fd0", "#3f8dff"].map(rgb);
const LOOK = {
  libpaste: { blade: (x, y, u, k) => { const n = fbm(x * 0.035, y * 0.07, 4) * 9 + y * 0.14 + 0.8 * fbm(x * 0.15, y * 0.2, 3), s = n - Math.floor(n), l = soft(0.05, 0.28, s) * (1 - soft(0.62, 0.95, s)); return mix([0.76, 0.76, 0.78], [0.97, 0.97, 0.97], l); }, handle: [0.62, 0.62, 0.62], metal: [0.92, 0.92, 0.92], accent: [1, 1, 1], ink: [0.08, 0.08, 0.09], small: [1, 1, 1], rim: -0.25 },
  fade: { blade: (x, y, u, k) => ramp(FADE, u * 1.05 + (k - 0.5) * 0.16 + 0.05 * (fbm(x * 0.03, y * 0.05) - 0.5)), handle: rgb("#35353d"), metal: rgb("#c3c7d1"), accent: rgb("#ffcf3a"), ink: [1, 1, 1], rim: 0.55 },
  doppler: { blade: (x, y) => { const a = fbm(x * 0.022 + 4, y * 0.04 + 1, 4), b = fbm(x * 0.022 + a * 3.4 + 9, y * 0.04 - a * 2.6, 5), n = fbm(x * 0.03 + b * 4, y * 0.05 + a * 3, 5), v = 1 - Math.abs(2 * fbm(x * 0.05 + b * 3, y * 0.08 + 20, 4) - 1); return mix(ramp(DOP, soft(0.22, 0.8, n) * 1.02), [1, 0.62, 0.95], 0.5 * soft(0.86, 1, v)); }, handle: rgb("#25222f"), metal: rgb("#77738c"), accent: rgb("#ff3f8f"), ink: [1, 1, 1], rim: 0.5 },
  tiger: { blade: (x, y, u, k) => { const w = fbm(x * 0.05, y * 0.06, 4), s = Math.sin(x * 0.3 + y * 0.12 * Math.sin(x * 0.05) + w * 11), wide = 0.62 - 0.5 * Math.abs(k - 0.36) * 1.6 + 0.35 * (fbm(x * 0.12 + 7, y * 0.3) - 0.5), t = soft(wide - 0.02, wide + 0.1, s * (0.6 + 0.5 * noise(x * 0.09, 3))); return mix(mix(ramp(["#ffd873", "#ffb02a", "#ee7d14", "#c9540c"].map(rgb), k * 0.75 + 0.3 * (w - 0.2)), [1, 1, 0.9], 0.08), rgb("#2c1206"), t); }, handle: rgb("#4a2f1c"), metal: rgb("#b98545"), accent: rgb("#ffb52e"), ink: rgb("#fff6da"), rim: 0.7 },
  crimson: { blade: (x, y, u, k) => { const n = fbm(x * 0.04, y * 0.06, 5), base = ramp(["#5e0610", "#b80f20", "#e8273a", "#ff4b50"].map(rgb), 0.15 + 0.8 * n), d = web(x, y); return mix(base, rgb("#0d0306"), 0.95 * (1 - soft(0.22, 0.6, d)) + 0.2 * (1 - soft(0.5, 2, d))); }, handle: rgb("#2a2024"), metal: rgb("#6b6066"), accent: rgb("#e01a2e"), ink: [1, 1, 1], rim: 0.7 },
  gold: { blade: (x, y, u, k) => { const [a, b, id] = cells(x * 0.16, y * 0.16); return mix(ramp(["#d8951c", "#ffc83f", "#ffe07a"].map(rgb), 0.25 + 0.5 * id + 0.25 * fbm(x * 0.03, y * 0.05)), rgb("#8a5208"), 0.35 * (1 - soft(0, 0.12, b - a))); }, bump: (x, y) => { const [a, b] = cells(x * 0.16, y * 0.16); return 0.9 * Math.min(0.5, a) ** 2 * 2.4 - 0.18 * (1 - soft(0, 0.15, b - a)); }, handle: rgb("#2a2219"), metal: rgb("#f0b93c"), accent: rgb("#ffe28a"), ink: rgb("#4a2c02"), rim: 0.25 },
};

/** Where a place is on every solid. */
function solids(kind) {
  const list = kind.solids.map(s => ({ role: s.role, teeth: s.role === "blade" && !!s.caps, lift: s.lift ?? (s.role === "blade" ? 0 : 0.05), dx: kind.shift?.[s.part ?? 0] ?? 0, rows: slices(s.ribs, 4), caps: s.caps }));
  for (const l of list) { l.len = [0]; for (let i = 1; i < l.rows.length; i++) { const a = l.rows[i - 1], b = l.rows[i]; l.len.push(l.len[i - 1] + Math.hypot((b[0] + b[2] - a[0] - a[2]) / 2, (b[1] + b[3] - a[1] - a[3]) / 2)); } }
  return list;
}
function find(l, x, y) {
  let best = null; const R = l.rows, n = R.length - 1;
  for (let i = 0; i < n; i++) {
    const a = R[i], b = R[i + 1], side = r => { const point = Math.hypot(r[2] - r[0], r[3] - r[1]) < 0.01, d = point ? a : r, ex = d[2] - d[0], ey = d[3] - d[1], q = Math.hypot(ex, ey) || 1; return ((x - r[0]) * -ey + (y - r[1]) * ex) / q; }, s = side(a), e = side(b); let t;
    if (s >= 0 && e < 0) t = s / (s - e); else if (i === 0 && s < 0) t = 0; else if (i === n - 1 && e >= 0) t = 1; else continue;
    const p = [0, 1, 2, 3, 4, 5].map(j => a[j] + (b[j] - a[j]) * t), ex = p[2] - p[0], ey = p[3] - p[1], w = Math.hypot(ex, ey) || 1e-3, k = ((x - p[0]) * ex + (y - p[1]) * ey) / (w * w), c = clamp(k), away = Math.hypot(x - p[0] - ex * c, y - p[1] - ey * c), out = k < 0 || k > 1 || (i === 0 && s < 0) || (i === n - 1 && e >= 0) ? Math.max(0.001, away) : 0, along = l.len[i] + (l.len[i + 1] - l.len[i]) * t;
    if (!best || out < best.out) best = { out, k: clamp(k), w: Math.max(w, 0.01), u: along / l.len[n], ends: Math.min(s < 0 ? 0 : i === 0 ? s : along, l.len[n] - along), grind: p[4], swedge: Math.min(p[5], p[4]) };
  }
  return best;
}

async function paint(kind, wide) {
  const art = ART[kind.id], [x0, y0, x1, y1] = kind.sheet, SS = 2, W = wide * SS, px = W / (x1 - x0), H = Math.round((y1 - y0) * px / 2) * 2, N = W * H, list = solids(kind), blade = list.find(l => l.role === "blade" && !l.teeth);
  const role = new Uint8Array(N), K = new Float32Array(N), U = new Float32Array(N), base = new Float32Array(N), dark = new Float32Array(N), glow = new Float32Array(N), tone = new Float32Array(N), ROLES = ["blade", "handle", "metal", "accent"], gx = new Float32Array(N), gy = new Float32Array(N), edgeLight = new Float32Array(N), far = new Uint8Array(N);
  const curve = s => { const L = blade.len, at = L[L.length - 1] * art.logo.mid + s, i = Math.max(1, Math.min(L.length - 1, L.findIndex(v => v >= at))), t = (at - L[i - 1]) / (L[i] - L[i - 1]), p = i => { const r = blade.rows[i], k = art.logo.k; return [r[0] + (r[2] - r[0]) * k, r[1] + (r[3] - r[1]) * k]; }, ang = i => { const a = p(Math.max(0, i - 1)), b = p(Math.min(L.length - 1, i + 1)); return Math.atan2(b[1] - a[1], b[0] - a[0]); }, a = p(i - 1), b = p(i); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(ang(i - 1), ang(i), t)]; };
  const G = art.logo, word = flip => text(HEAVY, "LIBPASTE", G.high, G.gap, G.k ? curve : line(G.x, G.y, G.a), flip), M = art.small, tiny = flip => text(BOLD, "CLIENT V2", M.high, 0.5, line(M.x, M.y, M.a ?? 0), flip);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, X = x0 + (i + 0.5) / px, y = y1 - (j + 0.5) / px; let hit = null, L = null;
    for (const l of list) { const f = find(l, X - l.dx, y); if (f && (!hit || (f.out === 0 ? hit.out > 0 || l.lift > L.lift : f.out < hit.out))) { hit = f; L = l; } }
    for (const r of kind.rings ?? []) { const d = Math.hypot(X - r.at[0], y - r.at[1]), c = (r.r + r.hole) / 2, w = r.r - r.hole, out = Math.max(0, Math.abs(d - c) - w / 2); if (out === 0 ? hit.out > 0 || L.lift < 0.04 : out < hit.out) { hit = { out, k: clamp((d - r.hole) / w), w, u: 0.5, ends: 99, ring: true }; L = { role: r.role, lift: 0.04, dx: 0 }; } }
    const x = X - L.dx, { k, w, u } = hit; let h = 0, d = 0, g = 0, e = 0, r = L.role, t = 0;
    if (r === "blade") {
      if (!L.teeth) { const down = (1 - k) * w, line = (at, wide) => 1 - soft(0, wide, Math.abs(k - at) * w); g += 0.16 * line(hit.grind, 0.55) * soft(0, 3, w * 0.5) + (hit.swedge > 0.02 ? 0.12 * line(hit.swedge, 0.5) : 0); g += 0.34 * (1 - soft(0.7, 1.5, down)); d += 0.1 * soft(hit.grind, 1, k) * (down > 1.3 ? 1 : 0); t = k > hit.grind ? 1 : 0; e = down < 1.3 ? 1 : 0; }
    } else { const near = Math.max(0, Math.min(k * w, (1 - k) * w, L.caps ? hit.ends : 99)), R = r === "handle" ? 4.5 : 1.6; h = R * 0.7 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, near / R)) ** 2)); }
    if (r === "handle") { const [a, b] = FEEL[art.handle](x, y); h += a; t = b; }
    for (const o of art.list) if (o.on === r && !(L.teeth)) { const s = o.s(x, y, u, k, w); if (s > 1.5) continue; const m = 1 - soft(-(o.edge ?? 0.5), 0.12, s); if (r === "handle" && o.as) { h = lerp(h, 3.4, m); t *= 1 - m; } h += o.d * m; if (o.dark) d = Math.max(d, o.dark * m); if (o.as && s < 0) r = o.as; if (o.d < 0) d = Math.max(d, Math.min(0.45, -o.d * 0.3) * m); }
    role[n] = ROLES.indexOf(r); K[n] = k; U[n] = u; base[n] = h; dark[n] = d; glow[n] = g; tone[n] = t; edgeLight[n] = e; far[n] = hit.out > 1.6 ? 1 : 0;
  }
  const only = skin && skin !== "all" ? [skin] : SKINS;
  for (const id of only) {
    const look = LOOK[id], out = Buffer.alloc(N * 2 * 3);
    for (const flip of [false, true]) {
      const h = Float32Array.from(base), ink = new Float32Array(N), rim = new Float32Array(N), big = word(flip), little = tiny(flip);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const n = j * W + i, y = y1 - (j + 0.5) / px, r = ROLES[role[n]]; if (r === "accent" || far[n]) continue;
        const x = x0 + (i + 0.5) / px - (r === "blade" ? blade.dx : 0);
        if (r === "blade") { if (look.bump) h[n] += look.bump(x, y) * (edgeLight[n] ? 0 : 1); const s = big(x, y); if (s < 1.6) { ink[n] = 1 - soft(-0.12, 0.12, s); rim[n] = 1 - soft(0.1, 1.1, s); h[n] -= 0.35 * (1 - soft(-0.4, 0.15, s)); } }
        if (r === M.on) { const s = little(x, y); if (s < 1.2) { ink[n] = Math.max(ink[n], (1 - soft(-0.1, 0.14, s)) * 0.9); rim[n] = Math.max(rim[n], 0.7 * (1 - soft(0.1, 0.7, s))); } }
      }
      // Things that sit deep get less light.
      const blur = (src, R) => { const a = new Float32Array(N), b = new Float32Array(N); for (let j = 0; j < H; j++) { let s = 0; for (let i = -R; i < W; i++) { s += src[j * W + Math.min(W - 1, i + R)]; if (i - R - 1 >= -R) s -= src[j * W + Math.max(0, i - R - 1)]; else s -= 0; if (i >= 0) a[j * W + i] = s / (2 * R + 1); } } for (let i = 0; i < W; i++) { let s = 0; for (let j = -R; j <= R; j++) s += a[clamp(j, 0, H - 1) * W + i]; for (let j = 0; j < H; j++) { b[j * W + i] = s / (2 * R + 1); s += a[Math.min(H - 1, j + R + 1) * W + i] - a[Math.max(0, j - R) * W + i]; } } return b; };
      const smooth = blur(h, Math.max(2, Math.round(px * 1.4)));
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const n = j * W + i, r = ROLES[role[n]]; if (far[n]) { out.fill(70, (n + (flip ? N : 0)) * 3, (n + (flip ? N : 0)) * 3 + 3); continue; } const X = x0 + (i + 0.5) / px, y = y1 - (j + 0.5) / px, x = X - (r === "blade" ? blade.dx : 0);
        let nx = -(h[j * W + Math.min(W - 1, i + 1)] - h[j * W + Math.max(0, i - 1)]) * px * 0.5, ny = (h[Math.min(H - 1, j + 1) * W + i] - h[Math.max(0, j - 1) * W + i]) * px * 0.5; const s = r === "handle" ? 0.55 : 0.75; nx = clamp(nx, -2.5, 2.5) * s; ny = clamp(ny, -2.5, 2.5) * s; const q = 1 / Math.hypot(nx, ny, 1); nx *= q; ny *= q;
        const light = nx * -0.22 + ny * 0.62 + q * 0.753, hx = nx * -0.12 + ny * 0.36 + q * 0.925, spec = Math.max(0, hx) ** (r === "handle" ? 26 : 60) - (0.925 ** (r === "handle" ? 26 : 60)), ao = clamp(1 - 0.42 * (smooth[n] - h[n]), 0.45, 1.06);
        let c = r === "blade" ? look.blade(x, y, U[n], K[n]) : look[r];
        // Metal has fine lines from the grinder. On the sharp part they run down to the edge.
        const fine = r === "handle" ? 0.07 * (noise(x * 5, y * 5) - 0.5) : r === "blade" && tone[n] ? 0.1 * (noise(x * 7 + y * 1.5, y * 0.35) - 0.5) : 0.1 * (noise(x * 0.35, y * 8) - 0.5);
        let b = (0.3 + 0.86 * light) * ao * (1 + fine + (r === "handle" ? tone[n] : 0)) * (1 - dark[n]);
        if (r === "metal") b *= 0.9 + 0.2 * soft(1, 0, K[n]); if (r === "blade") b *= 1.04 - 0.1 * K[n];
        c = c.map(v => v * b); const add = (r === "handle" ? 0.25 : r === "blade" ? 0.35 : 0.5) * Math.max(0, spec) * (1 - dark[n]) + glow[n] * 0.8; c = c.map(v => v + (1 - v * 0.5) * add);
        if (edgeLight[n]) c = mix(c, [0.93, 0.94, 0.97], 0.55);
        if (rim[n] > 0) c = c.map(v => v * (1 - look.rim * rim[n] * (1 - ink[n]))); if (ink[n] > 0) c = mix(c, ((r === "handle" && look.small) || look.ink).map(v => v * (0.9 + 0.1 * light)), ink[n] * 0.96);
        const o = (n + (flip ? N : 0)) * 3; for (let a = 0; a < 3; a++) out[o + a] = clamp(c[a]) * 255;
      }
    }
    writeFileSync(`${OUT}/${kind.id}-${id}.ppm`, Buffer.concat([Buffer.from(`P6 ${W} ${H * 2} 255\n`), out]));
    execFileSync("convert", [`${OUT}/${kind.id}-${id}.ppm`, "-resize", "50%", "-sampling-factor", "4:2:0", "-interlace", "none", "-strip", "-quality", "80", `${OUT}/${kind.id}-${id}.jpg`]);
    execFileSync("rm", [`${OUT}/${kind.id}-${id}.ppm`]);
  }
}

/** What the metal mirrors: a studio with a bright ceiling and long lamps and a dark floor. White makes it brighter and black makes it darker. */
function mirror() {
  const n = 256, out = Buffer.alloc(n * n * 4, 255), win = (a, e, a0, a1, e0, e1, s, t = s) => soft(a0 - s, a0 + s, a) * (1 - soft(a1 - s, a1 + s, a)) * soft(e0 - t, e0 + t, e) * (1 - soft(e1 - t, e1 + t, e));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = (i / (n - 1)) * 2 - 1, e = 1 - (j / (n - 1)) * 2, b = a + e * 0.4;
    const lamps = 0.92 * win(b, e, 0.2, 0.44, -0.42, 0.82, 0.03, 0.08) + 0.5 * win(b, e, 0.5, 0.545, -0.42, 0.82, 0.015, 0.08) + 0.66 * win(b, e, -0.56, -0.3, -0.25, 0.86, 0.045, 0.09) + 0.36 * win(b, e, -0.22, -0.18, -0.4, 0.75, 0.015, 0.09) + 0.6 * win(b, e, 0.9, 1.15, -0.5, 0.9, 0.05, 0.1) + 0.5 * win(b, e, -1.2, -0.92, -0.5, 0.9, 0.05, 0.1);
    const sky = 0.2 * soft(0.05, 0.95, e) + 0.3 * soft(0.7, 1, e) + 0.3 * Math.exp(-(((e - 0.03) / 0.035) ** 2)), floor = 0.46 * (1 - soft(-0.22, 0.02, e)) * (1 - 0.45 * soft(-0.3, -1, e)) + 0.2 * win(a, e, -0.12, 0.14, 0.05, 0.9, 0.09, 0.1);
    const v = clamp(sky + lamps, 0, 0.94), d = floor * (1 - v), all = 1 - (1 - v) * (1 - d), o = (j * n + i) * 4;
    out[o] = out[o + 1] = out[o + 2] = all > 0.004 ? clamp(v / (v + d)) * 255 : 255; out[o + 3] = all * 255;
  }
  writeFileSync(`${OUT}/mirror.rgba`, out); execFileSync("convert", ["-size", `${n}x${n}`, "-depth", "8", `rgba:${OUT}/mirror.rgba`, "-strip", `PNG32:${OUT}/mirror.png`]);
}

if (only) { if (only === "mirror") mirror(); else await paint(KINDS.find(k => k.id === only), +(big ?? Math.min(WIDE, Math.round((KINDS.find(k => k.id === only).sheet[2] - KINDS.find(k => k.id === only).sheet[0]) * 1.8) * 2))); }
else {
  mirror(); const run = id => new Promise((ok, no) => execFile(process.execPath, [process.argv[1], id, "all"], { env: { ...process.env, OUT }, maxBuffer: 1e8 }, (e, a, b) => (e ? no(new Error(b)) : ok(console.log(id))))), todo = KINDS.map(k => k.id);
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) await run(todo.shift()); }));
  const file = f => readFileSync(`${OUT}/${f}`).toString("base64");
  writeFileSync("src/knifepics.ts", `// Made by tools/knives.mjs so do not edit it by hand.\nexport const MIRROR = "${file("mirror.png")}";\nexport const KNIFEPICS: Record<string, string> = {\n${KINDS.flatMap(k => SKINS.map(s => `  "${k.id}/${s}": "${file(`${k.id}-${s}.jpg`)}",`)).join("\n")}\n};\n`);
}
