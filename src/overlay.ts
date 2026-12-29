import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { SIDES } from "./practice.ts";
import type { Palette } from "./theme.ts";

const BAD = hex("#ff4d5e"), GOOD = hex("#7dffa0"), OKAY = hex("#ffd35c");
const COUNT = 60;

/** Numbers over the last few seconds. */
export class Graph {
  values: number[] = [];
  private at = 0;
  constructor(private every: number) {}
  /** Returns true when a new point came in. */
  add(value: number, now: number): boolean {
    if (now - this.at < this.every) return false;
    // A pause is not worth a gap.
    this.at = now;
    this.values.push(value);
    if (this.values.length > COUNT) this.values.shift();
    return true;
  }
  clear() { this.values = []; }
}

/** Everything here is in millimeters on a plane one meter in front of you like the HUD. */
export interface Shown {
  ring: number[] | null;
  near: number | null;
  flash: number;
  speed: number[] | null;
  /** The last number is the goal for the color. */
  fps: { values: number[]; goal: number } | null;
}

export const RING = 150;

/** The parts of the HUD that change all the time. */
export function drawOverlay(m: Mesh2D, v: Shown, c: Palette): Mesh2D {
  m.clear();
  if (v.flash > 0) {
    // Only the edge of your view so you can still see everything.
    const n = 40, alpha = 0.6 * v.flash, at = (k: number, r: number): [number, number] => { const t = (k / n) * Math.PI * 2; return [Math.sin(t) * r * 1.1, Math.cos(t) * r]; }, ink = fade(BAD, alpha), none = fade(BAD, 0);
    for (let k = 0; k < n; k++) { m.poly([at(k, 520), at(k + 1, 520), at(k + 1, 900), at(k, 900)], (x, y) => (Math.hypot(x / 1.1, y) > 700 ? ink : none)); m.poly([at(k, 900), at(k + 1, 900), at(k + 1, 1700), at(k, 1700)], ink); }
  }
  if (v.ring) ring(m, v.ring, c);
  if (v.near !== null) {
    const text = `Tagger ${Math.max(1, Math.round(v.near))} m`, w = text.length * 11 + 22, color = mix(BAD, OKAY, Math.min(1, v.near / 12));
    m.round(0, RING - 34, w, 26, 9, fade(c.panel, 0.72)); m.ring(0, RING - 34, w, 26, 9, 1.8, color);
    m.text(text, 0, RING - 34, 1.9, c.text);
  }
  if (v.speed) graph(m, -330, -186, "Speed", v.speed, c, { digits: 1, unit: "m/s", floor: 6, paint: (now, before) => (before - now > 0.55 ? BAD : mix(c.edge, c.edge2, 0.5)) });
  if (v.fps) { const { goal } = v.fps; graph(m, 330, -186, "FPS", v.fps.values, c, { digits: 0, unit: "", floor: goal * 1.15, line: goal, paint: now => (now >= goal * 0.93 ? GOOD : now >= goal * 0.75 ? OKAY : BAD) }); }
  return m;
}

/** Lights up on the side where you would hear someone. */
function ring(m: Mesh2D, loud: number[], c: Palette) {
  const n = 96, spot = (k: number, r: number): [number, number] => { const a = (k / n) * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
  // Neighbours blend into each other so it looks like one soft glow.
  const power = Array.from({ length: n }, (_, k) => {
    const at = (k / n) * SIDES;
    return loud.reduce((most, v, i) => { const d = Math.abs(at - i), off = Math.min(d, SIDES - d); return Math.max(most, v * Math.max(0, 1 - (off / 1.15) ** 2)); }, 0);
  });
  // Three circles of points. The glow is outside and the solid part is inside.
  const base = m.count, thin = fade(c.text, 0.16);
  power.forEach((p, k) => {
    const color = mix(OKAY, BAD, Math.min(1, p * 1.15)), ink = mix(thin, fade(color, 0.35 + 0.6 * p), Math.min(1, p * 8)), glow = fade(color, 0.45 * p);
    m.vert(...spot(k, RING + 1 + 46 * p), fade(color, 0)); m.vert(...spot(k, RING), glow); m.vert(...spot(k, RING), ink); m.vert(...spot(k, RING - 2 - 13 * p), ink); m.vert(...spot(k, RING - 3.2 - 13 * p), fade(ink, 0));
  });
  for (let k = 0; k < n; k++) for (const row of [0, 2, 3]) { const a = base + k * 5 + row, b = base + ((k + 1) % n) * 5 + row; m.tri(a, b, b + 1); m.tri(a, b + 1, a + 1); }
}

interface Style { digits: number; unit: string; /** The top is never lower than this. */ floor: number; line?: number; paint: (now: number, before: number) => Rgba }

function graph(m: Mesh2D, x: number, y: number, name: string, values: number[], c: Palette, o: Style) {
  const W = 190, H = 84, w = W - 20, h = H - 38, left = x - w / 2, low = y - H / 2 + 8, top = Math.max(o.floor, ...values) * 1.05, spot = (i: number): [number, number] => [left + (i / (COUNT - 1)) * w, low + (Math.max(0, values[i]) / top) * h];
  m.round(x, y, W, H, 10, fade(c.panel, 0.74)); m.ring(x, y, W, H, 10, 1.6, c.edge);
  m.text(name, left, y + H / 2 - 14, 1.6, c.dim, "left");
  const last = values.at(-1);
  if (last !== undefined) m.text(`${last.toFixed(o.digits)}${o.unit && ` ${o.unit}`}`, left + w, y + H / 2 - 14, 1.6, c.text, "right");
  if (o.line) m.rect(x, low + (o.line / top) * h, w, 1, fade(c.text, 0.25));
  for (let i = 1; i < values.length; i++) {
    const [ax, ay] = spot(i - 1), [bx, by] = spot(i), n = Math.hypot(bx - ax, by - ay) || 1, dx = (-(by - ay) / n) * 1.3, dy = ((bx - ax) / n) * 1.3, ink = o.paint(values[i], values[i - 1]);
    m.poly([[ax, ay], [bx, by], [bx, low], [ax, low]], fade(ink, 0.14));
    m.poly([[ax + dx, ay + dy], [bx + dx, by + dy], [bx - dx, by - dy], [ax - dx, ay - dy]], ink);
  }
}
