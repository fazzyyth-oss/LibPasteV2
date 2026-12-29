import { EMOTES } from "./dance.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { monke } from "./monke.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { write } from "./type.ts";

export const SIZE = 236, HOLE = 74;
const TAU = Math.PI * 2, N = EMOTES.length, HALF = TAU / N / 2;

/** One piece of the ring. The angles go around like a clock. */
function slice(m: Mesh2D, from: number, to: number, r0: number, r1: number, inside: Rgba, outside: Rgba, soft = 1) {
  const steps = 14, base = m.count, rows: [number, Rgba][] = [[r0 - soft / 2, fade(inside, 0)], [r0 + soft / 2, inside], [r1 - soft / 2, outside], [r1 + soft / 2, fade(outside, 0)]];
  for (let i = 0; i <= steps; i++) { const a = from + ((to - from) * i) / steps, x = Math.sin(a), y = Math.cos(a); for (const [r, c] of rows) m.vert(x * r, y * r, c); }
  for (let i = 0; i < steps; i++) for (let k = 0; k < 3; k++) { const a = base + i * 4 + k; m.tri(a, a + 1, a + 5); m.tri(a, a + 5, a + 4); }
}

/** Everything that stays the same until another one gets picked. */
export function drawBase(m: Mesh2D, pick: number, s: Settings): Mesh2D {
  const c = palette(themeOf(s), 1), dark = mix(c.panel, [0, 0, 0, 1], 0.3), chosen = EMOTES[pick], gap = 0.012;
  m.clear();
  m.circle(0, 0, SIZE + 7, fade(dark, 0.5), 2, fade(c.edge, 0.75));
  for (let i = 0; i < N; i++) {
    const at = (i / N) * TAU, here = i === pick;
    slice(m, at - HALF + gap, at + HALF - gap, HOLE + 5, here ? SIZE + 5 : SIZE, here ? mix(c.edge2, dark, 0.35) : fade(dark, 0.86), here ? c.edge : fade(mix(dark, c.edge, 0.16), 0.9));
    if (here) slice(m, at - HALF + gap, at + HALF - gap, SIZE + 9, SIZE + 14, hex("#ffffff"), hex("#ffffff"));
    // The names stand under the gorillas.
    const r = (HOLE + SIZE) / 2 + 6, x = Math.sin(at) * r, y = Math.cos(at) * r;
    write(m, EMOTES[i].name, x, y - 50, 14, here ? hex("#ffffff") : c.text, { align: "center", bold: true, max: 100 });
  }
  m.circle(0, 0, HOLE, fade(dark, 0.95), 2, c.edge);
  write(m, chosen ? chosen.name : "Emotes", 0, 9, chosen ? 18 : 22, c.text, { align: "center", bold: true, max: HOLE * 1.7 });
  write(m, chosen ? "Let go to dance" : "Point the stick", 0, -13, 12.5, c.dim, { align: "center", max: HOLE * 1.65 });
  return m;
}

/** The little gorillas. They dance the whole time. */
export function drawMonkes(m: Mesh2D, pick: number, s: Settings, now: number): Mesh2D {
  const c = palette(themeOf(s), 1), dark = mix(c.panel, [0, 0, 0, 1], 0.45), r = (HOLE + SIZE) / 2 + 6;
  m.clear();
  EMOTES.forEach((e, i) => {
    const at = (i / N) * TAU, here = i === pick;
    monke(m, e.pose((now / 60000) * e.bpm), Math.sin(at) * r, Math.cos(at) * r + 15, here ? 76 : 66, { fur: here ? hex("#ffffff") : mix(c.text, c.edge, 0.32), skin: here ? mix(c.edge2, hex("#ffffff"), 0.45) : mix(c.edge2, dark, 0.45), line: dark }, !!e.hold);
  });
  return m;
}
