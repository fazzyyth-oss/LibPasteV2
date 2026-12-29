import { join, split } from "./accents.ts";
import type { Align, Mesh2D, Rgba, Soft } from "./mesh.ts";
import { MORE, MORE_BOLD } from "./letters.ts";
import { BOLD as THICK, BOLD_PAIRS, ICONS, LOGO, REGULAR as THIN, REGULAR_PAIRS, type Icon, type Shape } from "./shapes.ts";

/** How wide the soft edge around letters is. It keeps them smooth even when the game does not smooth edges on its own. */
const EDGE = 0.9;
const REGULAR: Record<string, Shape> = { ...THIN, ...MORE }, BOLD: Record<string, Shape> = { ...THICK, ...MORE_BOLD };
const ready = new Map<Shape, Soft>();

/** Finds out which way is outside for every point of an outline. */
export function soften(s: Shape): Soft {
  let soft = ready.get(s);
  if (soft) return soft;
  const [, sizes, points, tris] = s, normals = new Float32Array(points.length);
  let from = 0;
  for (const n of sizes) {
    for (let i = 0; i < n; i++) {
      const at = (k: number) => { const j = (from + ((i + k + n) % n)) * 2; return [points[j], points[j + 1]]; }, [ax, ay] = at(-1), [bx, by] = at(0), [cx, cy] = at(1);
      const l1 = Math.hypot(bx - ax, by - ay) || 1, l2 = Math.hypot(cx - bx, cy - by) || 1, x1 = (by - ay) / l1, y1 = (ax - bx) / l1, x2 = (cy - by) / l2, y2 = (bx - cx) / l2;
      // Sharp corners would shoot out really far so they get cut.
      const k = 1 / Math.max(0.35, 1 + x1 * x2 + y1 * y2);
      normals[(from + i) * 2] = (x1 + x2) * k; normals[(from + i) * 2 + 1] = (y1 + y2) * k;
    }
    from += n;
  }
  ready.set(s, soft = { sizes, points: Float32Array.from(points), normals, tris: Int32Array.from(tris) });
  return soft;
}

const OLD: Record<string, string> = { "\u2018": "'", "\u2019": "'", "\u201c": "\"", "\u201d": "\"", "\u2013": "-", "\u2014": "-", "№": "No", "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "œ": "oe", "Œ": "OE", "ı": "i", "«": "\"", "»": "\"" };
/** Letters without a shape lose their accents and everything else turns into a question mark. */
const known = (text: string) => (/^[ -~\u2026]*$/.test(text) ? text : [...join(text)].map(c => { const old = OLD[c] ?? (REGULAR[c] ? c : null); if (old !== null) return old; const plain = split(c).replace(/[\u0300-\u036f]/g, ""); return !plain ? "" : REGULAR[plain] ? plain : "?"; }).join(""));

/** Text that the letters of this menu can show. Empty when almost nothing of it would be left. */
export function readable(text: string): string {
  const t = known(text), lost = [...t].filter(c => c === "?").length - [...text].filter(c => c === "?").length;
  return lost * 2 > t.replace(/ /g, "").length ? "" : t;
}

export function measure(text: string, size: number, bold = false): number {
  const font = bold ? BOLD : REGULAR, pairs = bold ? BOLD_PAIRS : REGULAR_PAIRS, t = known(text);
  let w = 0;
  for (let i = 0; i < t.length; i++) w += font[t[i]][0] + (pairs[t[i] + t[i + 1]] ?? 0);
  return (w * size) / 1000;
}

export interface Style { bold?: boolean; align?: Align; max?: number }

/** y is the vertical center of the capital letters. Text that is too long shrinks a bit first and then gets cut. Returns the drawn width. */
export function write(m: Mesh2D, text: string, x: number, y: number, size: number, c: Rgba, { bold = false, align = "left", max = Infinity }: Style = {}): number {
  let t = known(text), w = measure(t, size, bold);
  if (w > max) { const small = Math.max(size * 0.85, (size * max) / w); w *= small / size; size = small; }
  if (w > max + 0.01) { while (t.length > 1 && measure(t + "…", size, bold) > max) t = t.slice(0, -1); t = t.trimEnd() + "…"; w = measure(t, size, bold); }
  const font = bold ? BOLD : REGULAR, pairs = bold ? BOLD_PAIRS : REGULAR_PAIRS, k = size / 1000, base = y - 0.35 * size;
  let at = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  for (let i = 0; i < t.length; i++) {
    const s = font[t[i]];
    if (s[1].length) m.soft(soften(s), at, base, k, c, EDGE);
    at += (s[0] + (pairs[t[i] + t[i + 1]] ?? 0)) * k;
  }
  return w;
}

/** Like write but text that does not fit moves through its place. The letters fade out at both ends. shift is how far it went and the answer is how far it goes until it starts again. */
export function slide(m: Mesh2D, text: string, x: number, y: number, size: number, c: Rgba, max: number, shift: number, bold = false): number {
  const t = known(text), w = measure(t, size, bold);
  if (w <= max) { write(m, text, x, y, size, c, { bold }); return 0; }
  const font = bold ? BOLD : REGULAR, pairs = bold ? BOLD_PAIRS : REGULAR_PAIRS, k = size / 1000, base = y - 0.35 * size, soft = size * 0.7, loop = w + size * 2.2, begin = shift % loop, still = Math.max(0, 1 - Math.min(begin, loop - begin) / soft);
  for (let at = -begin, turn = 0; turn < 2 && at < max; turn++, at = loop - begin) for (let i = 0; i < t.length && at < max; i++) {
    const s = font[t[i]], wide = s[0] * k, mid = at + wide / 2, seen = Math.min(mid / soft + still, (max - mid) / soft);
    if (s[1].length && seen > 0) m.soft(soften(s), x + at, base, k, seen < 1 ? [c[0], c[1], c[2], c[3] * seen] : c, EDGE);
    at += wide + (pairs[t[i] + t[i + 1]] ?? 0) * k;
  }
  return loop;
}

/** x and y are the center and size is the width in units. */
export function icon(m: Mesh2D, name: Icon, x: number, y: number, size: number, c: Rgba) { m.soft(soften(ICONS[name]), x, y, size / 2400, c, EDGE); }

export function logo(m: Mesh2D, x: number, y: number, size: number, c: Rgba) { m.soft(soften(LOGO), x, y - 0.35 * size, size / 1000, c, EDGE); }
