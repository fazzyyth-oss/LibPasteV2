import { split } from "./accents.ts";
import { DRAWN, MARKS, TWINS } from "./cyrillic.ts";

// Classic 5x7 column font. One byte per column with the lowest bit at the top.
const DATA =
  "0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0008070300 001c224100 0041221c00 " +
  "2a1c7f1c2a 08083e0808 0080703000 0808080808 0000606000 2010080402 3e5149453e 00427f4000 7249494946 2141494d33 " +
  "1814127f10 2745454539 3c4a494931 4121110907 3649494936 464949291e 0000140000 0040340000 0008142241 1414141414 " +
  "0041221408 0201590906 3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173 " +
  "7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e 7f09090906 3e4151215e " +
  "7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6159494d43 007f414141 " +
  "0204081020 004141417f 0402010204 4040404040 0003070800 2054547840 7f28444438 3844444428 384444287f 3854545418 " +
  "00087e0902 18a4a49c78 7f08040478 00447d4000 2040403d00 7f10284400 00417f4000 7c04780478 7c08040478 3844444438 " +
  "fc18242418 18242418fc 7c08040408 4854545424 04043f4424 3c4040207c 1c2040201c 3c4030403c 4428102844 4c9090907c " +
  "4464544c44 0008364100 0000770000 0041360800 0201020402";

export interface Glyph { width: number; runs: [x: number, y: number, len: number][] }

const GLYPHS: Glyph[] = DATA.split(" ").map((hex, index) => {
  let cols = hex.match(/../g)!.map(h => parseInt(h, 16));
  if (index === 0) return { width: 3, runs: [] };
  while (cols[0] === 0) cols = cols.slice(1);
  while (cols[cols.length - 1] === 0) cols = cols.slice(0, -1);
  const runs: Glyph["runs"] = [];
  // Vertical runs keep the triangle count low.
  cols.forEach((bits, x) => {
    for (let y = 0; y < 8; y++) {
      if (!(bits & (1 << y))) continue;
      const start = y;
      while (y + 1 < 8 && bits & (1 << (y + 1))) y++;
      runs.push([x, start, y - start + 1]);
    }
  });
  return { width: cols.length, runs };
});

/** Vertical runs of a small drawing. */
function drawn(rows: readonly string[], x = 0, y = 0): Glyph {
  const width = Math.max(...rows.map(r => r.length)), runs: Glyph["runs"] = [];
  for (let c = 0; c < width; c++) for (let r = 0; r < rows.length; r++) {
    if (rows[r][c] !== "#") continue;
    const start = r;
    while (rows[r + 1]?.[c] === "#") r++;
    runs.push([c + x, start + y, r - start + 1]);
  }
  return { width, runs };
}

const more = new Map<string, Glyph>();
/** Letters that are not on an English keyboard. Accents get put on top of the plain letter. */
function other(ch: string): Glyph {
  let g = more.get(ch);
  if (g) return g;
  const [base, ...marks] = split(ch), own = DRAWN[base] ?? null, plain = own ? drawn(own) : GLYPHS[(TWINS[base] ?? base).charCodeAt(0) - 32];
  if (!plain) g = GLYPHS["?".charCodeAt(0) - 32];
  else {
    const mark = marks.map(m => MARKS[m]).find(Boolean), dotted = mark && /[ijіј]/.test(base), runs = dotted ? plain.runs.filter(r => r[1] >= 2) : plain.runs;
    if (!mark) g = plain;
    else {
      const wide = mark[0].length, width = Math.max(plain.width, wide), low = runs.every(r => r[1] >= 2), move = Math.floor((width - plain.width) / 2);
      g = { width, runs: [...runs.map(([x, y, n]): [number, number, number] => [x + move, y, n]), ...drawn(mark, Math.floor((width - wide) / 2), low ? 0 : -3).runs] };
    }
  }
  more.set(ch, g);
  return g;
}

export function glyph(ch: string): Glyph { return GLYPHS[ch.charCodeAt(0) - 32] ?? other(ch); }

export function textWidth(text: string, px: number): number {
  let w = 0;
  for (const ch of text) w += glyph(ch).width + 1;
  return Math.max(0, w - 1) * px;
}

export function fit(text: string, px: number, max: number): string {
  if (textWidth(text, px) <= max) return text;
  while (text.length > 1 && textWidth(text + "..", px) > max) text = text.slice(0, -1);
  return text + "..";
}
