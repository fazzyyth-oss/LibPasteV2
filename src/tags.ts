import { drawEmoji, emojiOf, luckyEmoji } from "./emoji.ts";
import * as icon from "./icons.ts";
import { textWidth } from "./font.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { isOwner } from "./owners.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import type { Palette } from "./theme.ts";
import type { Player } from "./world.ts";

const WHITE = hex("#ffffff"), GOOD = hex("#7dffa0"), OKAY = hex("#ffd35c"), BAD = hex("#ff6b6b"), GOLD = hex("#ffd45e"), AMBER = hex("#ff9a3d");

export const PLATFORM: Record<string, { icon: readonly string[]; color: Rgba }> = {
  Quest: { icon: icon.HEADSET, color: hex("#8fb8ff") },
  Pico: { icon: icon.HEADSET, color: hex("#8ff0ff") },
  Steam: { icon: icon.PAD, color: hex("#9fe0ff") },
  PC: { icon: icon.MONITOR, color: hex("#c9a6ff") },
  PSVR: { icon: icon.PAD, color: hex("#8f9dff") },
};

export const fpsColor = (fps: number): Rgba => (fps >= 60 ? GOOD : fps >= 45 ? OKAY : BAD);
export const platformText = (p: Player) => (p.platform ? p.platform.name.toUpperCase() + (p.platform.sure ? "" : "?") : "...");

/** The little picture next to a name. */
const faceOf = (p: Player, s: Settings) => (!s.tagEmoji ? null : emojiOf(p.local ? s.emoji : p.client?.emoji) ?? (s.tagLucky ? luckyEmoji(p.id || p.name) : null));

/** Text that changes when the tag has to be drawn again. */
export function tagKey(p: Player, s: Settings): string {
  return [p.name, p.color, p.code, s.tagPlatform && platformText(p), s.tagFps && p.fps, s.tagTalk && p.talking, p.muted, p.host, s.tagClient && !!p.client, s.tagClient && isOwner(p.id), faceOf(p, s)?.id,
    s.tagCode, s.tagBack, s.tagColor, themeOf(s)].join("|");
}

/** Draws one nametag around 0 0. */
export function drawTag(m: Mesh2D, p: Player, s: Settings, c: Palette): Mesh2D {
  m.clear();
  const owner = s.tagClient && isOwner(p.id), friend = owner || (s.tagClient && !!p.client), edge = owner ? GOLD : c.edge, edge2 = owner ? AMBER : c.edge2;
  const NAME = 3, SMALL = 1.7, name = p.name || "...";
  const parts: { width: number; draw: (x: number, y: number) => void }[] = [];
  if (s.tagPlatform) {
    const look = PLATFORM[p.platform?.name ?? ""], text = platformText(p), color = look?.color ?? c.dim, iconW = look ? look.icon[0].length * 1.5 + 5 : 0;
    parts.push({ width: iconW + textWidth(text, SMALL), draw: (x, y) => {
      if (look) m.bitmap(look.icon, x + (iconW - 5) / 2, y, 1.5, color);
      m.text(text, x + iconW, y, SMALL, color, "left");
    } });
  }
  if (s.tagFps && p.fps !== null) parts.push({ width: textWidth(`${p.fps} FPS`, SMALL), draw: (x, y) => { m.text(`${p.fps} FPS`, x, y, SMALL, fpsColor(p.fps!), "left"); } });
  if (s.tagCode) parts.push({ width: textWidth(p.code, SMALL), draw: (x, y) => { m.text(p.code, x, y, SMALL, mix(p.color, WHITE, 0.35), "left"); } });

  const gap = 12, second = parts.reduce((sum, part) => sum + part.width, 0) + gap * Math.max(0, parts.length - 1);
  const speak = p.muted ? icon.MUTED : s.tagTalk && p.talking ? icon.TALK : null, speakW = speak ? 28 : 0, face = faceOf(p, s), faceW = face ? 34 : 0;
  const first = textWidth(name, NAME) + speakW + faceW, w = Math.max(first, second) + 30, h = parts.length ? 52 : 36;
  const y1 = parts.length ? 8 : 0, y2 = -13;
  // People with the same client get a glow and a small sign on top.
  if (friend) {
    for (const [grow, alpha] of [[26, 0.08], [17, 0.12], [9, 0.18]]) m.round(0, 0, w + grow, h + grow, 12 + grow / 2, fade(edge, alpha));
    const text = owner ? "LIBPASTE OWNER" : "LIBPASTE CLIENT USER", size = 1.5, wide = textWidth(text, size) + 40, y = h / 2 + 21;
    m.round(0, y, wide + 8, 30, 15, fade(edge, 0.22));
    m.round(0, y, wide, 23, 11.5, x => { const p = mix(edge, edge2, Math.min(1, Math.max(0, x / wide + 0.5))); return [p[0], p[1], p[2], 1]; });
    const light = (edge[0] + edge2[0]) * 0.15 + (edge[1] + edge2[1]) * 0.295 + (edge[2] + edge2[2]) * 0.055 > 0.42, dark: Rgba = light ? hex("#140a12") : WHITE;
    m.bitmap(owner ? icon.CROWN : icon.STAR, -wide / 2 + 14, y, 1.25, dark);
    m.text(text, -wide / 2 + 27, y, size, dark, "left");
  }
  const ink = s.tagColor === 1 ? mix(p.color, WHITE, 0.25) : s.tagColor === 2 ? c.edge : WHITE;

  if (s.tagBack) {
    const back: Rgba = [c.panel[0], c.panel[1], c.panel[2], 0.78];
    m.round(0, 0, w, h, 12, back);
    const lit = s.tagTalk && p.talking && !p.muted;
    m.ring(0, 0, w, h, 12, lit || friend ? 3.4 : 2.2, lit ? GOOD : friend ? edge : mix(p.color, WHITE, 0.12));
  } else {
    // A soft shadow keeps the text readable on bright walls.
    m.text(name, -first / 2 + faceW + 1.5, y1 - 1.5, NAME, fade([0, 0, 0, 1], 0.6), "left");
  }
  if (face) drawEmoji(m, face.dots, -first / 2 + 12, y1, 2.2);
  m.text(name, -first / 2 + faceW, y1, NAME, ink, "left");
  if (speak) m.bitmap(speak, first / 2 - 9, y1, 1.9, p.muted ? BAD : GOOD);
  let x = -second / 2;
  for (const part of parts) { part.draw(x, y2); x += part.width + gap; }
  return m;
}
