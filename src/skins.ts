import { fade, Mesh2D, mix, type Rgba } from "./mesh.ts";
import type { Settings } from "./state.ts";

export type Art = "ripples" | "none" | "stripes" | "blocks" | "scan" | "stars" | "sunset" | "hearts" | "bubbles";
/** A whole look. Some bring their own colors and the others use your theme. */
export interface Skin {
  name: string;
  tip: string;
  /** Name of the theme in theme.ts that belongs to it. */
  theme: string | null;
  /** How round every corner is compared to the normal look. */
  round: number;
  /** How thick the outlines on the hand are. */
  border: number;
  card: "fill" | "line" | "bevel";
  art: Art;
  /** Blocky letters on the docked menu too. */
  pixel?: boolean;
}

/** The order has to be the same as the names in state.ts. */
export const SKINS: Skin[] = [
  { name: "Classic", tip: "The normal look", theme: null, round: 1, border: 1, card: "fill", art: "ripples" },
  { name: "Clean", tip: "Extra round and nothing behind it", theme: null, round: 1.7, border: 0.45, card: "fill", art: "none" },
  { name: "Bold", tip: "Sharp corners and thick lines", theme: null, round: 0.28, border: 1.7, card: "line", art: "stripes" },
  { name: "Blocky", tip: "Straight out of a block game", theme: "Skin Blocky", round: 0, border: 1.3, card: "bevel", art: "blocks", pixel: true },
  { name: "Terminal", tip: "Hacker vibes without the hacks", theme: "Skin Terminal", round: 0, border: 0.6, card: "line", art: "scan", pixel: true },
  { name: "Galaxy", tip: "Stars behind everything", theme: "Skin Galaxy", round: 1.2, border: 0.8, card: "line", art: "stars" },
  { name: "Synthwave", tip: "A sunset from the 80s", theme: "Skin Synthwave", round: 0.5, border: 1, card: "line", art: "sunset" },
  { name: "Hearts", tip: "Very pink", theme: "Skin Hearts", round: 1.7, border: 1, card: "fill", art: "hearts" },
  { name: "Bubbles", tip: "Under water", theme: "Skin Bubbles", round: 2, border: 0.8, card: "fill", art: "bubbles" },
];

export const skinOf = (s: Settings): Skin => SKINS[s.skin] ?? SKINS[0];
/** The theme that counts right now. */
export const themeOf = (s: Settings): string => skinOf(s).theme ?? s.theme;

type Point = [number, number];
interface Place { w: number; h: number; r: number; /** Everything left of this stays empty. */ from: number; ink: Rgba; a: Rgba; b: Rgba; /** 1 on the wide menu. */ size: number }

const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];

/** Draws the picture behind the buttons. It never goes over the edge of the panel. */
export function paintArt(m: Mesh2D, art: Art, p: Place) {
  if (art === "none") return;
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const { w, h, ink, a, b, size } = p, left = Math.max(p.from, -w / 2), wide = w / 2 - left, gap = 3 * size + 1;
  /** True when a round thing of this size is completely on the panel. */
  const inside = (x: number, y: number, r = 0) => {
    const ax = Math.abs(x) + r + gap, ay = Math.abs(y) + r + gap;
    if (x - r - gap < left || ax > w / 2 || ay > h / 2) return false;
    const cx = ax - (w / 2 - p.r), cy = ay - (h / 2 - p.r);
    return cx <= 0 || cy <= 0 || Math.hypot(cx, cy) < p.r;
  };
  const at = () => [left + random() * wide, (random() - 0.5) * h] as Point;
  /** A light spot that fades out. */
  const blob = (x: number, y: number, r: number, c: Rgba) => {
    const n = 20, none = fade(c, 0);
    for (let k = 0; k < n; k++) {
      const p0 = (k / n) * Math.PI * 2, p1 = ((k + 1) / n) * Math.PI * 2, pts: Point[] = [[x, y], [x + Math.cos(p1) * r, y + Math.sin(p1) * r], [x + Math.cos(p0) * r, y + Math.sin(p0) * r]];
      m.poly(pts, (px, py) => (px === x && py === y ? c : none));
    }
  };
  const ring = (x: number, y: number, r: number, line: number, c: Rgba, n = 28, squash = 1) => {
    const spot = (k: number, d: number): Point => { const t = (k / n) * Math.PI * 2; return [x + Math.cos(t) * (r + d), y + Math.sin(t) * (r + d) * squash]; };
    for (let k = 0; k < n; k++) if (inside(...spot(k, 0)) && inside(...spot(k + 1, 0))) m.poly([spot(k, line), spot(k + 1, line), spot(k + 1, -line), spot(k, -line)], c);
  };

  if (art === "ripples") {
    // Thin circles in two corners.
    for (const [cx, cy, first, count, step] of [[w / 2 - 198, -h / 2 - 62, 60, 13, 27], [-w / 2 - 40, h / 2 + 60, 380, 8, 34]]) for (let i = 0; i < count; i++) ring(cx, cy, first + i * step, 0.7, fade(ink, 0.045), 90, 0.92);
  } else if (art === "stripes") {
    const step = 46 * size, thick = 9 * size, c = fade(ink, 0.028);
    for (let x = left - h; x < w / 2; x += step) {
      // Each stripe gets cut where it leaves the panel.
      const low = Math.max(-h / 2 + gap, -h / 2 + (left + gap - x)), high = Math.min(h / 2 - gap, -h / 2 + (w / 2 - gap - x - thick));
      if (high > low) m.poly([[x + low + h / 2, low], [x + high + h / 2, high], [x + high + h / 2 + thick, high], [x + low + h / 2 + thick, low]], c);
    }
  } else if (art === "blocks") {
    const px = 13 * size;
    for (let x = left + px; x < w / 2 - px; x += px) for (let y = -h / 2 + px; y < h / 2 - px; y += px) { const v = random(); if (v < 0.3) m.rect(x, y, px, px, v < 0.16 ? [0, 0, 0, 0.1] : fade(ink, 0.03)); }
  } else if (art === "scan") {
    for (let y = -h / 2 + gap; y < h / 2 - gap; y += 7 * size) m.rect((left + w / 2) / 2, y, wide - gap * 2, 1.5 * size, fade(a, 0.05));
    blob(left + wide * 0.5, 0, Math.min(wide, h) * 0.48, fade(a, 0.05));
  } else if (art === "stars") {
    for (const [x, y, r, c, k] of [[0.72, 0.18, 0.42, a, 0.16], [0.3, -0.16, 0.4, b, 0.13], [0.55, -0.3, 0.18, a, 0.1]] as const) { const R = r * h, X = left + x * wide, Y = y * h; if (inside(X, Y, R * 0.98)) blob(X, Y, R, fade(c, k)); }
    for (let i = 0; i < 90 * size + 30; i++) {
      const [x, y] = at(), r = (0.6 + random() ** 4 * 2.6) * Math.sqrt(size), c = fade(mix([1, 1, 1, 1], random() > 0.5 ? a : b, random() * 0.6), 0.25 + random() * 0.6);
      if (inside(x, y, r)) m.poly([[x, y + r], [x + r, y], [x, y - r], [x - r, y]], c);
    }
    // A few big ones that sparkle.
    for (let i = 0; i < 7; i++) { const [x, y] = at(), r = (7 + random() * 6) * size; if (inside(x, y, r)) for (const [dx, dy] of [[r, r * 0.09], [r * 0.09, r]]) m.poly([[x, y + dy], [x + dx, y], [x, y - dy], [x - dx, y]], [1, 1, 1, 0.75]); }
  } else if (art === "sunset") {
    const R = h * 0.3, X = left + wide * 0.62, line = -h * 0.12;
    // The sun is cut into stripes that get thinner toward the top.
    const cuts = 26;
    for (let i = 0; i < cuts; i++) {
      const y0 = line + (i / cuts) * (R * 1.62), y1 = line + ((i + 1) / cuts) * (R * 1.62), dy = (y: number) => y - (line + R * 0.62), open = i % 3 === 0 && i < 14;
      if (open || Math.abs(dy(y1)) > R || Math.abs(dy(y0)) > R) continue;
      const w0 = Math.sqrt(R * R - dy(y0) ** 2), w1 = Math.sqrt(R * R - dy(y1) ** 2), c = fade(mix(a, b, i / cuts), 0.2);
      m.poly([[X - w1, y1], [X + w1, y1], [X + w0, y0], [X - w0, y0]], c);
    }
    const grid = fade(a, 0.2), low = -h / 2 + gap, right = w / 2 - gap, from = left + gap;
    for (let i = 0; i < 9; i++) { const y = line - (line - low) * (i / 9) ** 1.7; if (inside(right - p.r, y)) m.rect((from + right) / 2, y, right - from - (y < -h / 2 + p.r ? p.r * 2 : 0), 1.2 * size, grid); }
    for (let i = -14; i <= 14; i++) {
      // Lines that run toward you. They stop at the edge of the panel.
      const x0 = X + i * wide * 0.035, x1 = X + i * wide * 0.16; let t = 1;
      if (x1 > right) t = (right - x0) / (x1 - x0); else if (x1 < from) t = (from - x0) / (x1 - x0);
      if (x0 <= from || x0 >= right) continue;
      const x2 = x0 + (x1 - x0) * t, y2 = line + (low + (t === 1 ? p.r * 0.3 : 0) - line) * t, e = 0.7 * size;
      if (inside(x2 - Math.sign(x2) * p.r * 0.4, y2 + 2)) m.poly([[x0 - e, line], [x0 + e, line], [x2 + e, y2], [x2 - e, y2]], grid);
    }
    for (let i = 0; i < 40 * size; i++) { const x = left + random() * wide, y = line + random() * (h / 2 - line), r = 1.1 * size; if (inside(x, y, r)) m.rect(x, y, r * 2, r * 2, fade(ink, 0.15 + random() * 0.4)); }
  } else if (art === "hearts") {
    for (let i = 0; i < 34 * size + 10; i++) { const [x, y] = at(), px = (1.4 + random() * 4.2) * size; if (inside(x, y, px * 4)) m.bitmap(HEART, x, y, px, fade(random() > 0.5 ? a : b, 0.1 + random() * 0.14)); }
  } else if (art === "bubbles") {
    for (let i = 0; i < 26 * size + 8; i++) {
      const [x, y] = at(), r = (6 + random() ** 2 * 50) * size, c = random() > 0.5 ? a : b;
      if (!inside(x, y, r)) continue;
      m.round(x, y, r * 2, r * 2, r, fade(c, 0.05)); ring(x, y, r, 0.9 * size, fade(c, 0.24)); m.round(x - r * 0.36, y + r * 0.42, r * 0.34, r * 0.2, r * 0.1, [1, 1, 1, 0.22]);
    }
  }
}

/** A light line on top and a dark one below so it looks like it sticks out. */
export function bevel(m: Mesh2D, x: number, y: number, w: number, h: number, line: number) {
  const light: Rgba = [1, 1, 1, 0.26], dark: Rgba = [0, 0, 0, 0.42], l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
  m.poly([[l, t], [r, t], [r - line, t - line], [l + line, t - line]], light); m.poly([[l, t], [l + line, t - line], [l + line, b + line], [l, b]], light);
  m.poly([[l, b], [l + line, b + line], [r - line, b + line], [r, b]], dark); m.poly([[r, t], [r, b], [r - line, b + line], [r - line, t - line]], dark);
}
