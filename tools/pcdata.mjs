// Packs the letters and icons and sounds of the headset version for the PC version. Run it from the project folder.
import { build } from "esbuild";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
const out = `${mkdtempSync(`${tmpdir()}/libpaste-`)}/m.mjs`;
await build({ stdin: { contents: `export * as s from "./src/shapes.ts"; export * as l from "./src/letters.ts"; export * as c from "./src/cyrillic.ts"; export * as i from "./src/icons.ts"; export { split } from "./src/accents.ts";`, resolveDir: "." }, bundle: true, format: "esm", outfile: out, logLevel: "error" });
const { s, l, c, i, split } = await import(out), parts = [];
const int = n => { const b = Buffer.alloc(4); b.writeInt32LE(n); parts.push(b); }, num = n => { const b = Buffer.alloc(4); b.writeFloatLE(n); parts.push(b); };
const text = t => { const b = Buffer.from(t); int(b.length); parts.push(b); }, list = (a, f) => { int(a.length); for (const v of a) f(v); };
const shape = ([w, sizes, points, tris]) => { num(w); list(sizes, int); list(points, num); list(tris, int); }, shapes = o => list(Object.entries(o), ([k, v]) => { text(k); shape(v); });
const pairs = o => list(Object.entries(o), ([k, v]) => { text(k); num(v); }), rows = o => list(Object.entries(o), ([k, v]) => { text(k); list(v, text); });
shapes({ ...s.REGULAR, ...l.MORE }); shapes({ ...s.BOLD, ...l.MORE_BOLD }); pairs(s.REGULAR_PAIRS); pairs(s.BOLD_PAIRS); shape(s.LOGO); shapes(s.ICONS);
rows(i); rows(c.DRAWN); rows(c.MARKS); list(Object.entries(c.TWINS), ([k, v]) => { text(k); text(v); });
const accents = []; for (let n = 0xa0; n < 0x2000; n++) { const ch = String.fromCharCode(n), p = split(ch); if (p !== ch) accents.push([ch, p]); }
list(accents, ([k, v]) => { text(k); text(v); });
writeFileSync("pc/data/art.bin", Buffer.concat(parts)); parts.length = 0;
const dir = "tools/sounds";
list(readdirSync(dir).filter(f => f.endsWith(".mp3")).sort(), f => { text(f.slice(0, -4)); const b = readFileSync(`${dir}/${f}`); int(b.length); parts.push(b); });
writeFileSync("pc/data/sounds.bin", Buffer.concat(parts));
