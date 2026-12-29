import { hex, mix, type Rgba } from "./mesh.ts";

export interface Theme {
  name: string;
  panel: string;
  row: string;
  /** The outlines flow between these two. */
  edge: string;
  edge2: string;
  text: string;
  dim: string;
  rainbow?: boolean;
}

export const THEMES: Theme[] = [
  { name: "LibPaste", panel: "#1b1524", row: "#221a2f", edge: "#ff8fc7", edge2: "#b58cff", text: "#ffffff", dim: "#b08aa6" },
  { name: "Midnight", panel: "#0f1626", row: "#151e33", edge: "#6ea8ff", edge2: "#6ef0ff", text: "#ffffff", dim: "#7f95ba" },
  { name: "Mint", panel: "#10201c", row: "#152a25", edge: "#6ff2c0", edge2: "#7fd0ff", text: "#ffffff", dim: "#7fb3a1" },
  { name: "Sunset", panel: "#26151a", row: "#321c21", edge: "#ff9a5c", edge2: "#ff5f8f", text: "#fff4ea", dim: "#c08f7c" },
  { name: "Grape", panel: "#1a1230", row: "#22183f", edge: "#b28cff", edge2: "#6e7dff", text: "#ffffff", dim: "#9a88c4" },
  { name: "Cherry", panel: "#210f14", row: "#2c141b", edge: "#ff5c7a", edge2: "#ff9fb0", text: "#ffffff", dim: "#bd7f8c" },
  { name: "Ocean", panel: "#0c1a24", row: "#112431", edge: "#4fd8ff", edge2: "#3f7dff", text: "#f0fbff", dim: "#7aa3b8" },
  { name: "Toxic", panel: "#121a10", row: "#182416", edge: "#a6ff4f", edge2: "#3fe07a", text: "#f6ffef", dim: "#8fae7a" },
  { name: "Gold", panel: "#1f1a10", row: "#2a2315", edge: "#ffd35c", edge2: "#ff9f43", text: "#fffaf0", dim: "#b8a27a" },
  { name: "Fire", panel: "#1f1010", row: "#2b1615", edge: "#ff6a3d", edge2: "#ffc83d", text: "#fff6f0", dim: "#c08a78" },
  { name: "Candy", panel: "#1c1826", row: "#252033", edge: "#ff9ad5", edge2: "#7fe3ff", text: "#ffffff", dim: "#ab9cc0" },
  { name: "Snow", panel: "#e9eef7", row: "#dbe3f0", edge: "#5b7fd6", edge2: "#a071e0", text: "#1d2433", dim: "#6a7792" },
  { name: "Mono", panel: "#141414", row: "#1d1d1d", edge: "#e6e6e6", edge2: "#8c8c8c", text: "#ffffff", dim: "#9a9a9a" },
  { name: "RGB", panel: "#131318", row: "#1b1b22", edge: "#ff5c5c", edge2: "#5cc8ff", text: "#ffffff", dim: "#9b9bab", rainbow: true },
];

/** These come with a skin. They are not on the list because they belong to their picture. */
export const SKIN_THEMES: Theme[] = [
  { name: "Skin Blocky", panel: "#4a3526", row: "#6d6d6d", edge: "#7fd15a", edge2: "#b98a5e", text: "#ffffff", dim: "#d0c4b8" },
  { name: "Skin Terminal", panel: "#04100a", row: "#071a10", edge: "#4dff8e", edge2: "#1fae5a", text: "#b9ffd3", dim: "#4fa873" },
  { name: "Skin Galaxy", panel: "#130b2e", row: "#1d1344", edge: "#c9a2ff", edge2: "#5fb4ff", text: "#ffffff", dim: "#a295cf" },
  { name: "Skin Synthwave", panel: "#1d0b36", row: "#2a1150", edge: "#ff4fd0", edge2: "#ffb347", text: "#ffffff", dim: "#b88fd6" },
  { name: "Skin Hearts", panel: "#3a1329", row: "#4d1a37", edge: "#ff7eb6", edge2: "#ffc2dc", text: "#fff3f8", dim: "#d695b3" },
  { name: "Skin Bubbles", panel: "#0b2a44", row: "#103857", edge: "#6fe3ff", edge2: "#a5b8ff", text: "#f2fcff", dim: "#8dbad2" },
];

export interface Palette { panel: Rgba; panelLow: Rgba; row: Rgba; edge: Rgba; edge2: Rgba; text: Rgba; dim: Rgba; flow: (at: number) => Rgba }

export function rainbow(at: number): Rgba {
  const channel = (n: number) => { const k = (n + at * 6) % 6; return 0.62 + 0.38 * Math.max(-1, Math.min(1, Math.abs(k - 3) - 1)) ; };
  return [channel(0), channel(4), channel(2), 1];
}

const STEPS = 64;
const cache = new Map<string, Palette>();

/** Ready to use colours of a theme. */
export function palette(name: string, glass: number): Palette {
  const key = `${name}/${glass}`;
  let p = cache.get(key);
  if (!p) {
    const t = [...THEMES, ...SKIN_THEMES].find(t => t.name === name) ?? THEMES[0], a = hex(t.edge), b = hex(t.edge2);
    const steps = Array.from({ length: STEPS }, (_, i) => (t.rainbow ? rainbow(i / STEPS) : mix(a, b, 0.5 - 0.5 * Math.cos((i / STEPS) * 2 * Math.PI))));
    const panel = hex(t.panel, glass);
    p = {
      panel, panelLow: mix(panel, [0, 0, 0, glass], 0.22), row: hex(t.row, Math.min(1, glass + 0.03)),
      edge: a, edge2: b, text: hex(t.text), dim: hex(t.dim),
      flow: at => steps[Math.floor((at - Math.floor(at)) * STEPS) % STEPS],
    };
    cache.set(key, p);
  }
  return p;
}
