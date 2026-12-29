import { haze, LOOPS, turned, type Emblem, type Spot } from "./logo.ts";
import { fade, mix, type Mesh2D, type Rgba } from "./mesh.ts";
import type { Icon } from "./shapes.ts";
import type { Palette } from "./theme.ts";
import { icon, measure, write } from "./type.ts";

/** What the card says after the animation. */
export interface Card { title: string; lines: { icon: Icon; text: string }[]; skip: string }

/** Milliseconds. The lines draw themselves and then the letters pop and then the card comes. */
export const DRAW = 1000, HOLD = 3300, MOVE = 520, FLY = 720;
const CARD_STAY = 9500;
/** The big letters in the middle and the smaller ones above the card. */
const BIG: Spot = { x: 0, y: 40, big: 0.27 }, HIGH: Spot = { x: 0, y: 142, big: 0.092 };
const WHITE: Rgba = [1, 1, 1, 1];

const part = (t: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const between = (a: Spot, b: Spot, k: number): Spot => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, big: a.big * (b.big / a.big) ** k });
const chance = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5; return v - Math.floor(v); };

const LONG = LOOPS.map(loop => { const at = [0]; loop.forEach(([x, y], i) => { const [a, b] = loop[(i + 1) % loop.length]; at.push(at[i] + Math.hypot(a - x, b - y)); }); return at; });
/** The first bit of an outline as a glowing line. Returns where it ends. */
function line(m: Mesh2D, n: number, share: number, s: Spot, half: number, c: Rgba): [number, number] {
  const loop = LOOPS[n], at = LONG[n], end = at[loop.length] * share; let last: [number, number] = [s.x + loop[0][0] * s.big, s.y + loop[0][1] * s.big], base = -1;
  for (let i = 0; i <= loop.length; i++) {
    const [x, y, nx, ny] = loop[i % loop.length], done = at[i] > end; let px = x, py = y;
    if (done) { const [ox, oy] = loop[i - 1], k = (end - at[i - 1]) / (at[i] - at[i - 1] || 1); px = ox + (x - ox) * k; py = oy + (y - oy) * k; }
    last = [s.x + px * s.big, s.y + py * s.big];
    for (const [side, a] of [[half, 0], [0, 1], [-half, 0]]) m.vert(last[0] + nx * side, last[1] + ny * side, fade(c, a));
    const b = m.count - 3; if (base >= 0) for (const k of [0, 1]) { m.tri(base + k, b + k, b + k + 1); m.tri(base + k, b + k + 1, base + k + 1); }
    base = b; if (done) break;
  }
  return last;
}

/** The animation when LibPaste starts for the first time or is new. It uses the same plane as the HUD where everything is in millimeters. */
export class Intro {
  private since = 0; private over = 0; private from: Emblem | null = null; private last: Emblem = { ...BIG, yaw: 0, show: 0 }; private card: Card | null = null; private popped = false;
  /** Runs when the letters pop. */
  onPop = () => {};
  get active() { return this.since > 0; }

  start(now: number, card: Card | null) { this.since = now; this.over = 0; this.from = null; this.card = card; this.popped = false; }
  stop() { this.since = 0; }
  /** Goes right to the end. */
  skip(now: number) { if (this.active && !this.over) { this.over = now; this.from = { ...this.last }; } }

  /** Draws one picture into m and says where the letters are. goal is their place on the HUD. Null once everything is over. */
  frame(m: Mesh2D, now: number, c: Palette, goal: Spot | null): Emblem | null {
    m.clear(); if (!this.active) return null;
    const t = now - this.since, card = this.card, late = HOLD + MOVE, end = card ? late + CARD_STAY : HOLD + 300;
    if (!this.over && t >= end) { this.over = now; this.from = { ...this.last }; }
    const gone = this.over ? (now - this.over) / FLY : 0; if (gone >= 1) { this.stop(); return null; }
    // They stay up there for the rest and keep on turning the same way as on the HUD.
    let e: Emblem; const still = this.over ? part(gone, 0, 0.35) : 0, seen = 1 - still;
    if (this.over && this.from) { const k = part(gone, 0, 1), f = this.from; e = goal ? { ...between(f, goal, k), yaw: f.yaw + (near(turned(now), f.yaw) - f.yaw) * k, show: f.show + (1 - f.show) * Math.min(1, k * 2) } : { ...f, show: f.show * (1 - k) }; }
    else {
      const pop = t > DRAW - 60 ? 1 + Math.exp(-(t - DRAW) / 210) * Math.sin(Math.max(0, t - DRAW + 60) / 62) * 0.15 : 1, up = card ? part(t, HOLD, late) : 0, s = between(BIG, HIGH, up);
      const own = Math.PI * 2 * part(t, DRAW + 90, DRAW + 1350);
      e = { ...s, big: s.big * (1 + (pop - 1) * (1 - up)), yaw: up > 0 ? own + (near(turned(now), own) - own) * up : own, show: part(t, DRAW - 110, DRAW + 130) };
      this.last = { ...e };
    }
    if (t >= DRAW && !this.popped && !this.over) { this.popped = true; this.onPop(); }
    if (e.show > 0) haze(m, e.x, e.y, 1500 * e.big, 1150 * e.big, fade(mix(c.edge, c.edge2, 0.4), 0.42 * e.show * (this.over && goal ? 1 - gone * 0.4 : 1)));
    if (!this.over || !this.popped) this.neon(m, t, e, c, seen);
    if (this.popped) this.burst(m, t - DRAW, c, seen);
    const title = part(t, DRAW + 260, DRAW + 620) * (card ? 1 - part(t, HOLD - 260, HOLD) : 1) * seen;
    if (title > 0) {
      const y = -112 - (1 - part(t, DRAW + 260, DRAW + 620)) * 22, a = measure("LibPaste ", 58, true), w = a + measure("Client V2", 58, true);
      write(m, "LibPaste", -w / 2, y, 58, fade(c.text, title), { bold: true }); write(m, "Client V2", -w / 2 + a, y, 58, fade(c.edge, title), { bold: true });
    }
    if (card && t > HOLD) this.page(m, card, t - HOLD - 160, c, seen, Math.max(0, 1 - (t - late) / CARD_STAY));
    return e;
  }

  /** The outlines draw themselves with something bright at the tip. */
  private neon(m: Mesh2D, t: number, s: Spot, c: Palette, seen: number) {
    const alpha = (1 - part(t, DRAW - 40, DRAW + 260)) * seen; if (alpha <= 0) return;
    const share = part(t, 60, DRAW - 40), flicker = t < 200 && Math.floor(t / 35) % 2 ? 0.45 : 1;
    LOOPS.forEach((_, i) => {
      line(m, i, share, s, 30, fade(c.flow(i * 0.2), 0.3 * alpha * flicker)); line(m, i, share, s, 13, fade(c.flow(i * 0.2), 0.75 * alpha * flicker));
      const [x, y] = line(m, i, share, s, 5, fade(mix(c.edge, WHITE, 0.75), alpha * flicker));
      if (share < 0.995) { haze(m, x, y, 34, 34, fade(c.edge, 0.7 * alpha), 14); haze(m, x, y, 11, 11, fade(WHITE, alpha), 10); }
    });
  }

  /** A ring and sparks. */
  private burst(m: Mesh2D, t: number, c: Palette, seen: number) {
    const h = t / 850; if (h >= 1) return; const o = 1 - (1 - h) ** 3, a = (1 - h) ** 1.5 * seen, n = 56, base = m.count, rx = 170 + 270 * o, ry = 125 + 195 * o, w = 16 * (1 - h) + 2;
    for (const [d, k] of [[w, 0], [0, 1], [-w, 0]]) for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2; m.vert(BIG.x + Math.cos(q) * (rx + d), BIG.y + Math.sin(q) * (ry + d), fade(c.flow(i / n), a * k)); }
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = base + r * n; m.tri(p + i, p + n + i, p + n + j); m.tri(p + i, p + n + j, p + j); }
    for (let i = 0; i < 30; i++) { const q = chance(i) * Math.PI * 2, r = 140 + o * (130 + 250 * chance(i + 50)), size = (9 + 8 * chance(i + 90)) * (1 - h) + 1; haze(m, BIG.x + Math.cos(q) * r, BIG.y + Math.sin(q) * r * 0.78 - 60 * h * h, size, size, fade(mix(c.flow(chance(i + 20)), WHITE, 0.35), a), 8); }
  }

  /** The card with a few short lines. */
  private page(m: Mesh2D, card: Card, t: number, c: Palette, seen: number, left: number) {
    const k = part(t, 0, 300); if (k <= 0) return; const a = k * seen, w = 470, row = 46, h = 92 + card.lines.length * row, top = 82 - (1 - k) * 26;
    m.softRound(0, top - h / 2, w, h, 22, fade(c.panel, 0.94 * a)); m.softRing(0, top - h / 2, w, h, 22, 2.4, fade(c.edge, a));
    write(m, card.title, 0, top - 32, 27, fade(c.text, a), { bold: true, align: "center", max: w - 50 });
    card.lines.forEach((l, i) => {
      const q = part(t, 200 + i * 130, 480 + i * 130) * seen, y = top - 78 - i * row, x = -w / 2 + 28 - (1 - q) * 20; if (q <= 0) return;
      m.softRound(x + 17, y, 34, 34, 10, fade(mix(c.row, c.edge, 0.24), q)); icon(m, l.icon, x + 17, y, 22, fade(c.edge, q)); write(m, l.text, x + 48, y, 21, fade(c.text, q), { max: w - 104 });
    });
    write(m, card.skip, 0, top - h + 21, 15, fade(c.dim, a), { align: "center" });
    // It shows how long the card stays.
    if (left > 0.01) m.softRound(0, top - h + 6, (w - 60) * left, 3, 1.5, fade(c.edge2, a));
  }
}
/** The same angle but as close as possible to another one. */
function near(a: number, to: number) { const T = Math.PI * 2; return a + Math.round((to - a) / T) * T; }
