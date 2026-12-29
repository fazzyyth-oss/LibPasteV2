// Turns the Figtree font and a few Lucide icons into triangles and writes src/shapes.ts.
// Only needed to add a letter or an icon: npm i --no-save @fontsource/figtree lucide-static opentype.js earcut clipper-lib svgpath
import { createRequire } from "module";
import { readFileSync, writeFileSync } from "fs";
import { clip, flatten, path, SCALE, shape, text, union } from "./outline.mjs";
const require = createRequire(process.env.FROM ?? `${process.cwd()}/`);
const opentype = require("opentype.js"), svgpath = require("svgpath");
const ICONS = { users: "users", tag: "tag", scan: "scan-search", sparkles: "sparkles", wand: "wand-sparkles", gear: "settings", grid: "layout-grid", sun: "sun", screen: "monitor", door: "door-open", leave: "log-out", search: "search", close: "x", left: "chevron-left", right: "chevron-right",
  shirt: "shirt", eye: "eye", sword: "sword", fun: "laugh", globe: "globe", weather: "cloud-sun", moon: "moon-star", bulb: "lightbulb", board: "presentation", smile: "smile", pawn: "chess-pawn", dance: "person-arms-spread", radar: "radar", megaphone: "megaphone", saved: "bookmark", watch: "watch",
  check: "check", power: "power", link: "copy", star: "star", pulse: "activity", palette: "palette", soon: "hourglass", info: "info", talk: "volume-2", muted: "volume-x", choice: "sliders-horizontal", back: "arrow-left", del: "delete", list: "list-checks", clock: "history", target: "target", gauge: "gauge", music: "music", save: "save", brush: "paintbrush", chart: "chart-column", heart: "heart", pencil: "pencil", flag: "flag", trophy: "trophy", play: "play", pause: "pause", next: "skip-forward", previous: "skip-back" };
const out = [`// Made by tools/shapes.mjs so do not edit it by hand.`, `// Letters are from Figtree (SIL Open Font License 1.1) and icons are from Lucide (ISC License).`, `/** Width of a letter and the size of every outline and the points and the triangles. */`,
  `export type Shape = readonly [width: number, sizes: readonly number[], points: readonly number[], tris: readonly number[]];`];
let points = 0;
const font = w => opentype.parse(new Uint8Array(readFileSync(require.resolve(`@fontsource/figtree/files/figtree-latin-${w}-normal.woff`))).buffer);
const chars = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "…";
const outline = p => union(path(flatten(p.commands, 160).map(r => r.ring.map(([x, y]) => [x, -y]))), clip.PolyFillType.pftNonZero);
for (const [name, weight] of [["REGULAR", 500], ["BOLD", 700]]) {
  const f = font(weight), k = 1000 / f.unitsPerEm;
  out.push(`export const ${name}: Record<string, Shape> = {`);
  for (const ch of chars) { const g = f.charToGlyph(ch), s = shape(outline(g.getPath(0, 0, 1000)), 1, 3); points += s.points.length / 2; out.push(`${JSON.stringify(ch)}:[${Math.round(g.advanceWidth * k)},${text(s)}],`); }
  out.push("};", `/** Pairs that sit closer together. */`);
  const pairs = []; for (const a of chars) for (const b of chars) { const v = Math.round(f.getKerningValue(f.charToGlyph(a), f.charToGlyph(b)) * k); if (Math.abs(v) > 8) pairs.push(`${JSON.stringify(a + b)}:${v}`); }
  out.push(`export const ${name}_PAIRS: Record<string, number> = {${pairs.join()}};`);
}
{
  const f = font(800), p = f.getPath("LibPaste", 0, 0, 1000), w = f.getAdvanceWidth("LibPaste", 1000), lean = c => { for (const [x, y] of [["x", "y"], ["x1", "y1"], ["x2", "y2"]]) if (c[x] !== undefined) c[x] -= c[y] * 0.2; };
  p.commands.forEach(lean); const s = shape(outline(p), 1, 3); out.push(`/** The name in big slanted letters. */`, `export const LOGO: Shape = [${Math.round(w)},${text(s)}];`);
}
{
  // Only the first letters of both words for the watermark. Every letter is on its own because they get their sides later.
  const f = opentype.parse(new Uint8Array(readFileSync(require.resolve("@fontsource/figtree/files/figtree-latin-900-italic.woff"))).buffer);
  const L = f.getPath("L", 0, 0, 1000), box = L.getBoundingBox(), at = f.getAdvanceWidth("L", 1000), P = f.getPath("P", at, 0, 1000).getBoundingBox(), both = [f.getPath("L", 0, 0, 1000), f.getPath("P", at, 0, 1000)].map(p => { const s = shape(outline(p), 1, 3); points += s.points.length / 2; return `[${Math.round(P.x2 - box.x1)},${text(s)}]`; });
  out.push(`/** L and P in very thick slanted letters. */`, `export const LP: readonly Shape[] = [${both.join()}];`);
}
out.push(`/** 24 units wide with the middle at 0 0. The points are 100 times bigger. */`, `export const ICONS = {`);
const attr = (t, n) => +(t.match(new RegExp(`\\b${n}="([^"]+)"`))?.[1] ?? 0);
for (const [name, file] of Object.entries(ICONS)) {
  const svg = readFileSync(require.resolve(`lucide-static/icons/${file}.svg`), "utf8"), d = [];
  for (const [tag, kind] of svg.matchAll(/<(path|circle|rect|line|polyline|polygon)\b[^>]*>/g)) {
    const a = n => attr(tag, n);
    if (kind === "path") d.push(tag.match(/\bd="([^"]+)"/)[1]);
    else if (kind === "circle") d.push(`M${a("cx") - a("r")} ${a("cy")}a${a("r")} ${a("r")} 0 1 0 ${a("r") * 2} 0a${a("r")} ${a("r")} 0 1 0 ${-a("r") * 2} 0Z`);
    else if (kind === "line") d.push(`M${a("x1")} ${a("y1")}L${a("x2")} ${a("y2")}`);
    else if (kind === "rect") { const r = a("rx"), w = a("width"), h = a("height"); d.push(`M${a("x") + r} ${a("y")}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`); }
    else d.push(`M${tag.match(/points="([^"]+)"/)[1]}${kind === "polygon" ? "Z" : ""}`);
  }
  const lines = d.flatMap(p => { const list = []; let at = [0, 0]; svgpath(p).abs().unarc().unshort().iterate((s, _i, x, y) => {
    const [t, ...v] = s; at = [x, y];
    if (t === "M" || t === "L") list.push({ type: t, x: v[0], y: v[1] }); else if (t === "H") list.push({ type: "L", x: v[0], y: at[1] }); else if (t === "V") list.push({ type: "L", x: at[0], y: v[0] });
    else if (t === "C") list.push({ type: "C", x1: v[0], y1: v[1], x2: v[2], y2: v[3], x: v[4], y: v[5] }); else if (t === "Q") list.push({ type: "Q", x1: v[0], y1: v[1], x: v[2], y: v[3] }); else list.push({ type: "Z" });
  }); return flatten(list, 1.6); }).map(r => ({ ...r, ring: r.ring.map(([x, y]) => [x - 12, 12 - y]) }));
  const stroke = new clip.ClipperOffset(2, 0.06 * SCALE), done = new clip.Paths();
  for (const { ring, closed } of lines) stroke.AddPath(path([ring])[0], clip.JoinType.jtRound, closed ? clip.EndType.etClosedLine : clip.EndType.etOpenRound);
  stroke.Execute(done, 0.95 * SCALE);
  const add = (n, tree) => { const s = shape(tree, 100, 0.03); points += s.points.length / 2; out.push(`${n}:[2400,${text(s)}],`); };
  add(name, union(done, clip.PolyFillType.pftNonZero));
  if (name === "star") add("starFull", union([done[0]], clip.PolyFillType.pftNonZero));
}
out.push(`} satisfies Record<string, Shape>;`, `export type Icon = keyof typeof ICONS;`);
writeFileSync("src/shapes.ts", out.join("\n") + "\n");
console.log(`${points} points and ${(out.join("\n").length / 1024).toFixed(0)} KB`);
