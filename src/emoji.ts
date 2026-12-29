import { hex, type Mesh2D, type Rgba } from "./mesh.ts";

/** Every letter is a colour. */
const INK: Record<string, Rgba> = Object.fromEntries(Object.entries({
  y: "#ffd43b", o: "#f59f00", k: "#1d1a24", w: "#ffffff", r: "#ff4d5e", d: "#b3122e", b: "#5cc8ff", n: "#2f6fe0", g: "#4ade80", e: "#15803d", p: "#ff9ecb", v: "#b57bff", s: "#cfd4e0", t: "#8b93a7", c: "#a8683a", f: "#ff7b2e",
}).map(([k, v]) => [k, hex(v)]));

export const EMOJIS: { id: string; name: string; dots: readonly string[] }[] = [
  { id: "smile", name: "Smile", dots: ["...yyyyy...", ".yyyyyyyyy.", ".yyyyyyyyy.", "yyykyyykyyy", "yyykyyykyyy", "yyyyyyyyyyy", "yykyyyyykyy", "yyykkkkkyyy", ".yyyyyyyyy.", ".ooyyyyyoo.", "...ooooo..."] },
  { id: "cry", name: "Crying", dots: ["...yyyyy...", ".yyyyyyyyy.", ".ykkyyykky.", "yyyyyyyyyyy", "ybbyyyyybby", "ybbkkkkkbby", "ybbkrrrkbby", "ybbkrrrkbby", ".bbykkkybb.", ".nnyyyyynn.", "...ooooo..."] },
  { id: "skull", name: "Skull", dots: ["..wwwwwww..", ".wwwwwwwww.", "wwwwwwwwwww", "wkkkwwwkkkw", "wkkkwwwkkkw", "wkkkwwwkkkw", "wwwwwkwwwww", ".wwwkkkwww.", "..wwwwwww..", "..wkwkwkw..", "..swswsws.."] },
  { id: "fire", name: "Fire", dots: [".....r.....", "....rr.....", "....rrr.r..", ".r.rrfr.rr.", ".rrrffrrrr.", "rrrfffffrrr", "rrffyyffrrr", "rrfyyyyffrr", "rrfywwyyfrr", ".rfywwwyfr.", "..rfyyyfr.."] },
  { id: "heart", name: "Heart", dots: [".rrr...rrr.", "rrrrr.rrrrr", "rwwrrrrrrrr", "rwrrrrrrrrr", "rrrrrrrrrrr", "rrrrrrrrrrd", ".rrrrrrrrd.", "..rrrrrrd..", "...rrrrd...", "....rrd....", ".....d....."] },
  { id: "crown", name: "Crown", dots: ["...........", ".....y.....", "y...yyy...y", "yy..yyy..yy", "yyyyyyyyyyy", "yyyyyyyyyyy", "ybyyyryyyby", "yyyyyyyyyyy", "ooooooooooo", "yyyyyyyyyyy", "..........."] },
  { id: "cool", name: "Cool", dots: ["...yyyyy...", ".yyyyyyyyy.", ".yyyyyyyyy.", "kkkkkkkkkkk", "ykwkkykwkky", "ykkkkykkkky", "yykkyyykkyy", "yyyyyyyyyyy", ".yyyyyykyy.", ".ookkkkooo.", "...ooooo..."] },
  { id: "monke", name: "Monke", dots: ["...ccccc...", "..ccccccc..", ".ccpppppcc.", "pcpkpppkpcp", "pcpkpppkpcp", "pcpppppppcp", ".cppkpkppc.", ".cpppppppc.", "..ckkkkkc..", "..cpppppc..", "...ccccc..."] },
  { id: "banana", name: "Banana", dots: ["........cc.", "........yy.", ".......yyy.", ".......yyyy", "......yyyyo", ".....yyyyyo", "....yyyyyo.", "cyyyyyyyyo.", "cyyyyyyyo..", ".oyyyyoo...", "..oooo....."] },
  { id: "ghost", name: "Ghost", dots: ["...wwwww...", "..wwwwwww..", ".wwwwwwwww.", ".wwkwwwkww.", ".wwkwwwkww.", ".wwwwwwwww.", ".wpwwkwwpw.", ".wwwwwwwww.", ".wwwwwwwww.", ".sswwswwss.", "..s..s..s.."] },
  { id: "star", name: "Star", dots: [".....y.....", "....yyy....", "....yyy....", "yyyyyyyyyyy", ".yyyyyyyyy.", "..yyyyyyy..", "..yyyyyyy..", ".yyyyyyyyy.", ".yyyoooyyy.", ".yoo...ooy.", "oo.......oo"] },
  { id: "alien", name: "Alien", dots: ["...ggggg...", ".ggggggggg.", "ggggggggggg", "ggggggggggg", "gkkgggggkkg", "gkkkgggkkkg", "ggkkgggkkgg", ".ggggggggg.", "..ggkkkgg..", "...ggggg...", "....eee...."] },
];
export const emojiOf = (id: string | null | undefined) => EMOJIS.find(e => e.id === id) ?? null;

/** Always the same one for the same player. */
export function luckyEmoji(id: string) { let n = 7; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0; return EMOJIS[n % EMOJIS.length]; }

/** x and y are the middle. Dots of the same colour in a row become one box. */
export function drawEmoji(m: Mesh2D, dots: readonly string[], x: number, y: number, size: number) {
  const w = dots[0].length, h = dots.length;
  dots.forEach((row, r) => { for (let c = 0; c < w; ) { const ink = row[c]; let n = 1; while (c + n < w && row[c + n] === ink) n++; if (ink !== ".") m.rect(x + (c + n / 2 - w / 2) * size, y + (h / 2 - r - 0.5) * size, n * size, size * 1.02, INK[ink]); c += n; } });
}
