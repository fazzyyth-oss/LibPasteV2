import { conj, length, lookAlong, rotate, sub, add, times, type Quat, type V3 } from "./math.ts";
import { fade, hex, Mesh2D, mix } from "./mesh.ts";
import { skinOf, themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { write } from "./type.ts";
import { read, type Item, type Ui } from "./ui.ts";
import { Layer } from "./unity.ts";
import type { Side, World } from "./world.ts";

export const SLOTS = 8;
/** Meters that the hand has to move before it picks something. */
const PICK = 0.045;
const HOLD = 180, FAR = 0.6, UNIT = 0.00095, R = 178;

/** Hold a button and move your hand to pick a favorite. */
export class Wheel {
  private layer: Layer | null = null;
  private mesh = new Mesh2D();
  private since = 0;
  private was = false;
  private open = false;
  private items: Item[] = [];
  private from: V3 = [0, 0, 0];
  private rot: Quat = [0, 0, 0, 1];
  private drawn = "";
  /** Number of the one that is picked right now or -1. */
  pick = -1;
  /** Hears about everything that got used. */
  onTake: (item: Item) => void = () => {};

  constructor(private ui: Ui, private s: Settings, private world: World) {}

  get visible() { return this.open; }
  /** The same hand that opens the menu. */
  private get side(): Side { return this.s.rightHand ? "right" : "left"; }

  stop() { this.layer?.destroy(); this.layer = null; this.open = this.was = false; this.pick = -1; }

  frame(now: number) {
    const { s, world, side } = this;
    if (!s.wheel || !world.can("wheel")) { if (this.layer || this.open) this.stop(); return; }
    const held = world.primary(side);
    if (held && !this.was) this.since = now;
    this.was = held;
    if (held && !this.open && now - this.since >= HOLD) this.show();
    if (!this.open) return;
    if (!held) return this.take();
    const size = world.scale(), move = rotate(conj(this.rot), sub(world.hand(side).pos, this.from)), away = Math.hypot(move[0], move[1]);
    // It lets go a bit later than it grabs so it does not flicker.
    const pick = away < PICK * size * (this.pick < 0 ? 1 : 0.7) || !this.items.length ? -1 : ((Math.round((Math.atan2(move[0], move[1]) / (Math.PI * 2)) * this.items.length) % this.items.length) + this.items.length) % this.items.length;
    if (pick !== this.pick) { this.pick = pick; if (pick >= 0 && s.haptics) world.buzz(side); }
    this.draw();
  }

  private show() {
    const { world } = this, head = world.head();
    if (!head) return;
    this.open = true;
    this.pick = -1;
    this.drawn = "";
    this.items = this.ui.starred().slice(0, SLOTS);
    this.from = world.hand(this.side).pos;
    const front = rotate(head.rot, [0, 0, 1]), n = length(front) || 1, size = world.scale();
    this.rot = lookAlong(front);
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteWheel", 1100, 4100); }
    this.layer.tf.position = add(head.pos, times(front, (FAR * size) / n));
    this.layer.tf.rotation = this.rot;
    this.layer.tf.scale = UNIT * size;
    this.draw();
    this.layer.visible = true;
  }

  /** Letting go uses the one that is picked. */
  private take() {
    const { s, world } = this, item = this.items[this.pick];
    this.open = false;
    this.pick = -1;
    if (this.layer?.alive) this.layer.visible = false;
    if (!item) return;
    const before = item.on?.();
    this.ui.run(item);
    this.ui.dirty = true;
    this.onTake(item);
    if (s.haptics) world.buzz(this.side);
    if (s.sound) { const now = item.on?.(); world.click(s.soundId, this.side, now === undefined || now === before ? "press" : now ? "on" : "off"); }
  }

  private draw() {
    const { s, items } = this, key = [this.pick, themeOf(s), s.skin, ...items.map(i => read(i.label) + !!i.on?.())].join("|");
    if (key === this.drawn || !this.layer?.alive) return;
    this.drawn = key;
    this.layer.upload(drawWheel(this.mesh, items, this.pick, s));
  }
}

export function drawWheel(m: Mesh2D, items: Item[], pick: number, s: Settings): Mesh2D {
  const c = palette(themeOf(s), 1), skin = skinOf(s), n = items.length, dark = mix(c.panel, [0, 0, 0, 1], 0.25);
  m.clear();
  m.circle(0, 0, R * 0.66, fade(dark, 0.82), 2, fade(c.edge, 0.5));
  if (!n) { write(m, "Nothing here yet", 0, 12, 20, c.text, { align: "center", bold: true }); write(m, "Star something in the menu", 0, -14, 15, c.dim, { align: "center", max: R * 1.2 }); return m; }
  const chosen = items[pick];
  write(m, chosen ? read(chosen.label) : "Quick Wheel", 0, 10, 21, c.text, { align: "center", bold: true, max: R * 1.18 });
  write(m, chosen ? (chosen.on ? (chosen.on() ? "Let go to turn off" : "Let go to turn on") : "Let go to press") : "Move your hand", 0, -16, 15, c.dim, { align: "center", max: R * 1.15 });
  items.forEach((item, i) => {
    // The boxes sit on a wide oval so long names do not touch each other.
    const t = (i / n) * Math.PI * 2, x = Math.sin(t) * R * 1.42, y = Math.cos(t) * R, on = !!item.on?.(), here = i === pick, w = here ? 178 : 164, h = here ? 52 : 46, r = Math.min(h / 2, 14 * skin.round);
    m.softRound(x, y, w, h, r, here ? c.edge : fade(dark, 0.9)); m.softRing(x, y, w, h, r, here ? 3 : 1.8, here ? hex("#ffffff") : fade(c.edge, on ? 0.95 : 0.35));
    const ink = here ? dark : c.text, dot = item.on ? 20 : 0;
    if (dot) m.softRound(x - w / 2 + 19, y, 11, 11, 5.5, on ? (here ? dark : c.edge) : fade(here ? dark : c.dim, 0.45));
    write(m, read(item.label), x + dot / 2, y, 17, ink, { align: "center", bold: here, max: w - 24 - dot });
  });
  return m;
}
