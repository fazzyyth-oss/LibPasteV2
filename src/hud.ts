import { textWidth } from "./font.ts";
import { BANANA, BAT, KNIFE, NOTE, RIFLE } from "./icons.ts";
import { haze, LP_HIGH, LP_WIDE, type Spot } from "./logo.ts";
import { KILL_STAY, type Kill } from "./kills.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import type { Palette } from "./theme.ts";

const GOOD = hex("#7dffa0"), BAD = hex("#ff6b6b");
const STAY = 3600, SLIDE = 180;

export interface Note { text: string; kind: "good" | "bad" | "info"; at: number; stay: number }

/** Right edge of the mod list and the middle of the first line. */
const LIST = 430, TOP = 214;

/** Everything here is laid out as millimeters on a plane one meter in front of you. */
export interface HudState {
  stats: string[] | null; mods: string[]; timer: string | null;
  /** Time on your route with a small line below. */
  route: { time: string; sub: string } | null;
  /** The last jump. */
  jump: string | null;
  song: string | null;
  /** Who tagged whom. */
  feed?: Kill[];
  /** A free place for the LP that spins. glow is false while it is still on its way. */
  logo?: { glow: boolean } | null;
}

export class Hud {
  readonly mesh = new Mesh2D();
  private notes: Note[] = [];
  /** Where the LP goes. */
  slot: Spot | null = null;

  notify(text: string, kind: Note["kind"], now: number, stay = STAY) {
    this.notes = [...this.notes.filter(n => now - n.at < n.stay), { text, kind, at: now, stay }].slice(-4);
  }

  /** True while a message slides in or out so it has to be redrawn often. */
  moving(now: number) { return this.notes.some(n => now - n.at < SLIDE || now - n.at > n.stay - SLIDE) || this.lines.some(k => now - k.at < SLIDE || now - k.at > KILL_STAY - SLIDE); }
  private lines: Kill[] = [];

  empty(state: HudState, now: number) {
    this.notes = this.notes.filter(n => now - n.at < n.stay);
    return !state.stats && !state.mods.length && !state.timer && !state.route && !state.jump && !state.song && !state.logo && !state.feed?.length && !this.notes.length;
  }

  draw(state: HudState, c: Palette, now: number): Mesh2D {
    const m = this.mesh.clear(), back = fade(c.panel, 0.8);
    const pill = (x: number, y: number, w: number, h: number, edge: Rgba, alpha = 1) => {
      m.round(x, y, w, h, 8, fade(back, alpha));
      m.ring(x, y, w, h, 8, 1.6, fade(edge, alpha));
    };
    /** Bottom of the bar and how far it reaches to the right. */
    let below = TOP + 15, reach = 0; this.slot = null;
    const place = (x: number, y: number, high: number) => { const big = high / LP_HIGH; this.slot = { x, y, big }; if (state.logo!.glow) haze(m, x, y, LP_WIDE * big * 0.95, high * 1.15, fade(mix(c.edge, c.edge2, 0.4), 0.5)); };
    if (state.stats) {
      const px = 1.9, high = 23, a = state.logo ? (LP_WIDE * high) / LP_HIGH + 11 : textWidth("LibPaste", px) + 8, brand = a + textWidth("Client V2", px);
      // A lot of stats go into a second line instead of a bar across your whole view.
      const lines: { width: number; parts: string[] }[] = [{ width: brand, parts: [] }];
      for (const s of state.stats) {
        const line = lines.at(-1)!, more = textWidth(s, px) + (line.width ? 22 : 0);
        if (line.width + more > 540) lines.push({ width: textWidth(s, px), parts: [s] });
        else { line.width += more; line.parts.push(s); }
      }
      const w = Math.max(...lines.map(l => l.width)) + 28, h = 30 + (lines.length - 1) * 21;
      pill(0, TOP + 15 - h / 2, w, h, c.edge);
      lines.forEach((line, n) => {
        const y = TOP - n * 21;
        let x = -line.width / 2;
        if (n === 0) { if (state.logo) place(x + a / 2 - 5, y, high); else m.text("LibPaste", x, y, px, c.text, "left"); m.text("Client V2", x + a, y, px, c.edge, "left"); x += brand; }
        line.parts.forEach((s, i) => {
          if (n === 0 || i > 0) { m.rect(x + 11, y, 1.6, 14, fade(c.dim, 0.7)); x += 22; }
          x += m.text(s, x, y, px, c.text, "left");
        });
      });
      below -= h + 7;
      reach = w / 2;
    } else if (state.logo) { place(0, TOP, 34); below -= 42; reach = 40; }
    // Longest name on top like a proper mod list.
    const mods = [...state.mods].sort((a, b) => textWidth(b, 1) - textWidth(a, 1)).slice(0, 12);
    const first = mods.length && LIST - textWidth(mods[0], 1.8) - 18 < reach + 8 ? below - 10 : TOP + 5;
    mods.forEach((name, i) => {
      const y = first - i * 20, w = textWidth(name, 1.8) + 18, color = c.flow(0.1 + i * 0.07);
      m.rect(LIST - w / 2, y, w, 20, fade(c.panel, 0.6));
      m.rect(LIST + 1.5, y, 3, 20, color);
      m.text(name, LIST - 9, y, 1.8, color, "right");
    });
    // The newest one is at the bottom like in every shooter.
    this.lines = state.feed ?? [];
    let line = mods.length ? first - mods.length * 20 - 14 : reach + 200 > LIST ? below - 12 : TOP + 3;
    for (const k of this.lines) {
      const age = now - k.at, show = Math.max(0, Math.min(1, age / SLIDE, (KILL_STAY - age) / SLIDE)), icon = [KNIFE, RIFLE, BAT, BANANA][k.icon], px = 1.7, wide = icon[0].length * 1.6;
      const a = Math.min(150, textWidth(k.by, px)), b = Math.min(150, textWidth(k.who, px)), w = a + b + wide + 40, x = LIST + 3 + (1 - show) * 30;
      m.round(x - w / 2, line, w, 25, 6, fade(c.panel, 0.8 * show));
      if (k.mine || k.you) m.ring(x - w / 2, line, w, 25, 6, 2, fade(k.mine ? GOOD : BAD, show));
      m.text(k.by, x - w + 11, line, px, fade(k.mine ? GOOD : c.text, show), "left", 150); m.bitmap(icon, x - w + a + 20 + wide / 2, line, 1.6, fade(c.edge, show)); m.text(k.who, x - 11 - b, line, px, fade(k.you ? BAD : c.text, show), "left", 150);
      line -= 29;
    }
    if (state.timer) {
      const w = textWidth(state.timer, 2.6) + 30, y = below - 17;
      pill(0, y, w, 34, c.edge2);
      m.text(state.timer, 0, y, 2.6, c.text);
      below -= 40;
    }
    if (state.route) {
      const { time, sub } = state.route, w = Math.max(textWidth(time, 2.6), textWidth(sub, 1.5)) + 30, y = below - 24;
      pill(0, y, w, 48, c.edge);
      m.text(time, 0, y + 8, 2.6, c.text); m.text(sub, 0, y - 14, 1.5, c.dim);
    }
    if (state.jump) { const w = textWidth(state.jump, 1.9) + 28; pill(0, -206, w, 28, c.edge2); m.text(state.jump, 0, -206, 1.9, c.text); }
    if (state.song) {
      const text = Math.min(330, textWidth(state.song, 1.7)), w = text + 48;
      pill(0, -240, w, 26, c.edge);
      m.bitmap(NOTE, -w / 2 + 18, -240, 1.6, c.edge); m.text(state.song, -w / 2 + 32, -240, 1.7, c.text, "left", 332);
    }
    this.notes = this.notes.filter(n => now - n.at < n.stay);
    [...this.notes].reverse().forEach((n, i) => {
      const age = now - n.at, show = Math.max(0, Math.min(1, age / SLIDE, (n.stay - age) / SLIDE)), w = textWidth(n.text, 2) + 40, y = -170 + i * 36;
      const color = n.kind === "good" ? GOOD : n.kind === "bad" ? BAD : c.edge, x = -(1 - show) * 40;
      pill(x, y, w, 30, color, show);
      m.round(x - w / 2 + 14, y, 8, 8, 4, fade(color, show));
      m.text(n.text, x + 8, y, 2, fade(c.text, show));
    });
    return m;
  }
}
