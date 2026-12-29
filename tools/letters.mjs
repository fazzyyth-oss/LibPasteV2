// Turns the letters that Figtree users rarely need into triangles and writes src/letters.ts. Accents come from Figtree and Cyrillic from Montserrat.
// Only needed to add a letter: npm i --no-save @fontsource/figtree @fontsource/montserrat wawoff2 opentype.js earcut clipper-lib
import { createRequire } from "module";
import { readFileSync, writeFileSync } from "fs";
import { clip, flatten, path, shape, text, union } from "./outline.mjs";
const require = createRequire(process.env.FROM ?? `${process.cwd()}/`), opentype = require("opentype.js"), woff = require("wawoff2");
const font = async name => { const ttf = await woff.decompress(readFileSync(require.resolve(`@fontsource/${name}-normal.woff2`))); return opentype.parse(new Uint8Array(ttf).buffer); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i));
const LATIN = range(0xc0, 0xff).filter(c => !"×÷".includes(c)), CYRILLIC = [...range(0x401, 0x45f), "Ґ", "ґ"];
const out = ["// Made by tools/letters.mjs so do not edit it by hand.", "// Accents are from Figtree and Cyrillic is from Montserrat. Both use the SIL Open Font License 1.1.", 'import type { Shape } from "./shapes.ts";'];
for (const [name, weight] of [["MORE", 500], ["MORE_BOLD", 700]]) {
  out.push(`export const ${name}: Record<string, Shape> = {`);
  // Montserrat is a bit wider than Figtree.
  for (const [chars, file, slim] of [[LATIN, `figtree/files/figtree-latin-${weight}`, 1], [CYRILLIC, `montserrat/files/montserrat-cyrillic-${weight}`, 0.93]]) {
    const f = await font(file), k = 1000 / f.unitsPerEm;
    for (const ch of chars) {
      const g = f.charToGlyph(ch); if (!g.index) { console.log("missing", ch); continue; }
      const s = shape(union(path(flatten(g.getPath(0, 0, 1000).commands, 160).map(r => r.ring.map(([x, y]) => [x * slim, -y]))), clip.PolyFillType.pftNonZero), 1, 3);
      out.push(`${JSON.stringify(ch)}:[${Math.round(g.advanceWidth * k * slim)},${text(s)}],`);
    }
  }
  out.push("};");
}
writeFileSync("src/letters.ts", out.join("\n") + "\n");
console.log(`${(out.join("\n").length / 1024).toFixed(0)} KB`);
