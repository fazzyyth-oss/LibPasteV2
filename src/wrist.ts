import { textWidth } from "./font.ts";
import { add, conj, length, lookAlong, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { attempt } from "./il2.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { smooth, spring } from "./motion.ts";
import { clock } from "./mods.ts";
import type { Music, Order } from "./music.ts";
import { openPng } from "./png.ts";
import { bevel, paintArt, skinOf, themeOf } from "./skins.ts";
import { Slab } from "./slab.ts";
import type { Icon } from "./shapes.ts";
import type { Settings } from "./state.ts";
import { palette, type Palette } from "./theme.ts";
import { icon, readable, slide, write, type Style } from "./type.ts";
import { Poke } from "./ui.ts";
import { dropTexture, Layer, texture } from "./unity.ts";
import { other, type Side, type World } from "./world.ts";

/** Size of the card in its own units. */
export const WATCH_W = 300, WATCH_H = 178;
const W = WATCH_W, H = WATCH_H, PAD = 13, PIC = 84;
/** Meters per unit for every menu size. */
const SIZES = [0.00046, 0.00053, 0.00061], DEPTH = [0, 9, 16];
/** Where the picture and the text are. */
const PIC_X = -W / 2 + PAD + PIC / 2, PIC_Y = H / 2 - PAD - PIC / 2, TEXT_X = PIC_X + PIC / 2 + 13, TEXT_W = W / 2 - PAD - TEXT_X;
/** Milliseconds. LOOK is how long you have to look at it until it opens and AWAY how long it stays after that. */
const LOOK = 170, AWAY = 260, POP = 230, SHRINK = 120, FLASH = 190;
/** Units per second and how long a long name waits before it moves. */
const SPEED = 26, WAIT = 1600;
const BUTTONS: { id: Order; x: number; w: number }[] = [{ id: "previous", x: -98, w: 78 }, { id: "play-pause", x: 0, w: 94 }, { id: "next", x: 98, w: 78 }];
const BUTTON_Y = -H / 2 + PAD + 22, BUTTON_H = 44;
const NAMES = ["side", "panel", "text", "dot"] as const;

/**
 * A card with the song that pops up while you look at your wrist like at a watch.
 * It is gone as soon as you look away and only you can see it.
 */
export class Wrist {
  private layers: Record<(typeof NAMES)[number], Layer> | null = null;
  private cover: { file: Uint8Array; picture: any; layer: Layer } | null = null;
  /** A picture that did not work is not tried again. */
  private bad: Uint8Array | null = null;
  private open = false;
  private since = 0;
  /** Since when you look at it or look away. */
  private changing = 0;
  private wrist: V3 | null = null;
  private speed = 0;
  private last = 0;
  private pos: V3 = [0, 0, 0];
  private rot: Quat = [0, 0, 0, 1];
  private poke = new Poke();
  private flash: { id: Order; at: number } | null = null;
  private hovered: Order | null = null;
  private panel = new Mesh2D();
  private text = new Mesh2D();
  private slab = new Slab();
  private sideKey = "";
  private panelKey = "";
  private textAt = 0;
  private textKey = "";
  private songAt = 0;
  private song = "";
  private touching = false;

  constructor(private s: Settings, private world: World, private music: Music) {}

  get visible() { return this.open; }
  /** True while this hand is close enough to press something on it. */
  using(side: Side) { return this.open && this.touching && side === other(this.side); }
  private get side(): Side { return this.s.rightHand ? "right" : "left"; }

  stop() {
    if (this.layers) for (const l of Object.values(this.layers)) l.destroy();
    this.layers = null; this.open = false; this.wrist = null; this.changing = 0;
    this.dropCover();
  }

  private dropCover() { if (!this.cover) return; this.cover.layer.destroy(); dropTexture(this.cover.picture); this.cover = null; }

  /** hidden is true while something else is on this hand. */
  frame(now: number, hidden: boolean) {
    const { s, world } = this;
    if (!s.music || !s.watch) { if (this.layers) this.stop(); return; }
    const head = world.head(), dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    if (!head) return this.show(false, now);
    const side = this.side, hand = world.hand(side), size = world.scale(), out = side === "left" ? -1 : 1;
    const wrist = add(hand.pos, times(rotate(hand.rot, [0.03 * out, 0, -0.07]), size)), to = sub(head.pos, wrist), far = length(to) || 1, dir = times(to, 1 / far);
    // How fast the arm moves compared to your head. Nobody reads a watch while swinging around.
    const from: V3 = sub(wrist, head.pos), v = this.wrist ? Math.min(3, length(sub(from, this.wrist)) / dt / size) : 3;
    this.wrist = from; this.speed += (v - this.speed) * Math.min(1, dt * 12);
    const back = rotate(hand.rot, [out, 0, 0]), front = rotate(head.rot, [0, 0, 1]), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const facing = dot(back, dir), gaze = -dot(front, dir), near = far / size;
    const wants = !hidden && (this.open ? this.touching || (facing > 0.2 && gaze > 0.68 && near < 0.8) : facing > 0.55 && gaze > 0.86 && near > 0.1 && near < 0.58 && this.speed < 0.55);
    if (hidden) this.show(false, now);
    else if (wants === this.open) this.changing = 0;
    else { this.changing ||= now; if (now - this.changing >= (wants ? LOOK : AWAY)) this.show(wants, now); }

    if (!this.layers || (!this.open && now - this.since > SHRINK)) { if (this.layers && this.shown) this.hide(); return; }
    if (!Object.values(this.layers).every(l => l.alive)) { this.stop(); return; }
    // It floats a bit above the wrist and always looks at you.
    const up = rotate(head.rot, [0, 1, 0]), pos = add(add(wrist, times(dir, 0.075 * size)), times(up, 0.035 * size)), rot = lookAlong(sub(pos, head.pos)), fresh = this.open && now - this.since < dt * 1500, k = fresh ? 1 : 1 - Math.exp(-dt * 22);
    this.pos = add(this.pos, times(sub(pos, this.pos), k)); this.rot = fresh ? rot : toward(this.rot, rot, 1 - Math.exp(-dt * 14));
    const scale = SIZES[s.size] * size, age = s.motion ? now - this.since : 1e9, grow = this.open ? (age < POP ? 0.35 + 0.65 * spring(age / POP) : 1) : 1 - smooth(Math.min(1, age / SHRINK));
    if (this.open) this.touch(scale, now, age > 140);
    this.draw(now);
    this.place(scale * Math.max(0.01, grow), head.pos, scale);
  }

  private shown = false;
  private hide() { this.shown = false; for (const l of [...Object.values(this.layers!), this.cover?.layer]) if (l) l.visible = false; }

  private show(open: boolean, now: number) {
    if (open === this.open) return;
    this.open = open; this.since = now; this.changing = 0; this.touching = false;
    if (!open) return;
    this.poke.reset(); this.flash = null; this.hovered = null; this.textAt = 0;
    // A long name starts from its beginning.
    this.songAt = now;
    if (this.layers) return;
    this.layers = { side: new Layer("LibPasteWatchSide", 985, 3985), panel: new Layer("LibPasteWatch", 986, 3986), text: new Layer("LibPasteWatchText", 988, 3988), dot: new Layer("LibPasteWatchDot", 989, 3989) };
    const dot = new Mesh2D();
    dot.round(0, 0, 0.0125, 0.0125, 0.00625, hex("#ffffff", 0.35)); dot.round(0, 0, 0.0102, 0.0102, 0.0051, hex("#101014", 0.6)); dot.round(0, 0, 0.0085, 0.0085, 0.00425, hex("#ffffff", 0.95));
    this.layers.dot.upload(dot);
    this.panelKey = this.sideKey = this.textKey = "";
  }

  private place(scale: number, eye: V3, full: number) {
    const { side, panel, text } = this.layers!, depth = DEPTH[this.s.depth];
    if (depth) {
      const key = `${themeOf(this.s)}/${this.s.skin}/${depth}`, fresh = key !== this.sideKey, skin = skinOf(this.s), c = palette(themeOf(this.s), 1);
      if (fresh) { this.sideKey = key; this.slab.build([[0, 0, W, H, Math.min(20 * skin.round, H / 2)]], depth, c.panel, c.edge, 0.7); }
      if (this.slab.look(times(rotate(conj(this.rot), sub(eye, this.pos)), 1 / full))) { if (fresh) side.upload(this.slab); else side.reorder(this.slab); }
    }
    for (const l of [side, panel, text, this.cover?.layer]) if (l) { l.tf.position = this.pos; l.tf.rotation = this.rot; l.tf.scale = scale; l.visible = l !== side || depth > 0; }
    this.shown = true;
  }

  private touch(scale: number, now: number, ready: boolean) {
    const { world, s } = this, hand = other(this.side), tip = world.ball(hand), size = world.scale(), local = rotate(conj(this.rot), sub(tip, this.pos)), x = local[0] / scale, y = local[1] / scale, dot = this.layers!.dot;
    this.touching = Math.abs(x) < W / 2 + 30 && Math.abs(y) < H / 2 + 30 && local[2] > -0.09 * size && local[2] < 0.05 * size;
    dot.visible = this.touching;
    if (this.touching) { dot.tf.position = tip; dot.tf.rotation = this.rot; dot.tf.scale = size; }
    const over = this.touching ? this.at(x, y) : null;
    if (over !== this.hovered) { this.hovered = over; this.textAt = 0; }
    const spot = ready ? this.poke.update(x, y, local[2] / size, now) : null, id = spot && this.at(spot[0], spot[1]);
    if (!id) return;
    const worked = this.music.press(id, now);
    this.flash = { id, at: now }; this.textAt = 0;
    if (s.haptics) world.buzz(hand);
    if (s.sound) world.click(s.soundId, hand, worked ? "press" : "off");
  }

  private at(x: number, y: number): Order | null { return Math.abs(y - BUTTON_Y) <= BUTTON_H / 2 + 5 ? BUTTONS.find(b => Math.abs(x - b.x) <= b.w / 2 + 5)?.id ?? null : null; }

  // ---- drawing ---

  private draw(now: number) {
    const { s, music, layers } = this, { song } = music, skin = skinOf(s), theme = themeOf(s), c = palette(theme, [0.97, 0.88, 0.74][s.glass]), key = [theme, s.skin, s.glass, song?.playing, !!song, !!this.cover].join();
    const name = song ? `${song.title}|${song.artist}` : "";
    if (name !== this.song) { this.song = name; this.songAt = now; this.textAt = 0; }
    this.picture();
    if (key !== this.panelKey) { this.panelKey = key; this.drawPanel(this.panel.clear(), c); layers!.panel.upload(this.panel); this.textAt = 0; }
    const flash = this.flash && now - this.flash.at < FLASH;
    if (now < this.textAt && !flash) return;
    this.textAt = now + (this.drawText(this.text.clear(), c, now, !!skin.pixel) || flash ? 26 : 500);
    if (!flash) this.flash = null;
    layers!.text.upload(this.text);
  }

  /** The picture of the song has its own layer. */
  private picture() {
    const file = this.music.cover?.file ?? null;
    if (this.cover && this.cover.file !== file) this.dropCover();
    if (!file || this.cover || file === this.bad) return;
    // Something that cannot be opened must not take the rest of the watch with it and is not tried again.
    this.bad = file;
    let made: any = null;
    const worked = attempt("song picture", () => {
      made = texture(file, () => openPng(file), false, true);
      const layer = new Layer("LibPasteWatchCover", 987, 3987, made), r = Math.min(14 * skinOf(this.s).round, 30), at = Mesh2D.outline(0, 0, PIC, PIC, r), n = at.length, verts = new Float32Array(n * 3), colors = new Float32Array(n * 4).fill(1), uvs = new Float32Array(n * 2), tris = new Int32Array((n - 2) * 3);
      at.forEach(([x, y], i) => { verts[i * 3] = PIC_X + x; verts[i * 3 + 1] = PIC_Y + y; uvs[i * 2] = Math.max(0, Math.min(1, x / PIC + 0.5)); uvs[i * 2 + 1] = Math.max(0, Math.min(1, y / PIC + 0.5)); });
      for (let i = 1; i < n - 1; i++) tris.set([0, i, i + 1], (i - 1) * 3);
      layer.upload({ verts, colors, uvs, tris, count: n, indices: tris.length });
      this.cover = { file, picture: made, layer };
      return true;
    });
    if (worked) this.bad = null; else if (made) dropTexture(made);
  }

  private drawPanel(m: Mesh2D, c: Palette) {
    const { s, music } = this, skin = skinOf(s), round = Math.min(20 * skin.round, H / 2), corner = (r: number, h: number) => Math.min(r * skin.round, h / 2), { song } = music, solid: Rgba = [c.panel[0], c.panel[1], c.panel[2], 1];
    m.round(0, 0, W, H, round, (_x, y) => mix(c.panelLow, c.panel, Math.min(1, (y + H / 2) / (H * 0.8))));
    if (skin.art !== "ripples") paintArt(m, skin.art, { w: W, h: H, r: round, from: -W / 2, ink: c.text, a: c.edge, b: c.edge2, size: 0.4 });
    if (skin.card === "bevel") bevel(m, 0, 0, W, H, 3); else m.softRing(0, 0, W, H, round, 2.4 * skin.border, c.edge);
    // Without a picture there is a note in the colors of the theme.
    const r = Math.min(14 * skin.round, 30);
    m.softRound(PIC_X, PIC_Y, PIC + 3, PIC + 3, r + 1.5, fade(c.edge, 0.9));
    m.softRound(PIC_X, PIC_Y, PIC, PIC, r, (x, y) => mix(mix(solid, c.edge2, 0.55), mix(solid, c.edge, 0.75), Math.max(0, Math.min(1, ((x - PIC_X) + (y - PIC_Y)) / PIC / 1.6 + 0.5))));
    icon(m, "music", PIC_X, PIC_Y, 44, c.text);
    for (const b of BUTTONS) {
      const main = b.id === "play-pause", off = !song, paint = main ? (off ? mix(c.row, c.edge, 0.3) : c.edge) : c.row, ink = main ? mix(c.panel, [0, 0, 0, 1], 0.2) : off ? c.dim : c.text, shape: Icon = main ? (song?.playing ? "pause" : "play") : b.id === "next" ? "next" : "previous";
      m.softRound(b.x, BUTTON_Y, b.w, BUTTON_H, corner(15, BUTTON_H), paint);
      if (skin.card === "bevel") bevel(m, b.x, BUTTON_Y, b.w, BUTTON_H, 2.6); else if (!main) m.softRing(b.x, BUTTON_Y, b.w, BUTTON_H, corner(15, BUTTON_H), 1.5 * Math.max(0.7, skin.border), fade(c.edge, 0.75));
      icon(m, shape, b.x + (shape === "play" ? 1.5 : 0), BUTTON_Y, main ? 27 : 23, [ink[0], ink[1], ink[2], 1]);
    }
  }

  /** The names and everything else that changes on its own. True while something moves. */
  private drawText(m: Mesh2D, c: Palette, now: number, pixels: boolean): boolean {
    const { music } = this, { song } = music, age = now - this.songAt;
    let moving = false;
    const line = (text: string, y: number, size: number, ink: Rgba, bold = false) => {
      const px = size * 0.093, all = pixels ? textWidth(text, px) : 0;
      if (pixels) {
        if (all <= TEXT_W) { m.text(text, TEXT_X, y, px, ink, "left"); return; }
        const loop = all + size * 2, t = age % (WAIT + (loop / SPEED) * 1000), begin = Math.max(0, t - WAIT) * SPEED / 1000;
        // Letters that are not completely inside wait outside.
        for (let turn = 0, at = -begin; turn < 2; turn++, at = loop - begin) for (const ch of text) { const w = textWidth(ch, px); if (at >= -0.5 && at + w <= TEXT_W) m.text(ch, TEXT_X + at, y, px, ink, "left"); at += w + px; }
        moving = true;
        return;
      }
      const loop = slide(probe.clear(), text, 0, 0, size, ink, TEXT_W, 0, bold);
      if (!loop) { write(m, text, TEXT_X, y, size, ink, { bold }); return; }
      const t = age % (WAIT + (loop / SPEED) * 1000);
      slide(m, text, TEXT_X, y, size, ink, TEXT_W, Math.max(0, t - WAIT) * SPEED / 1000, bold);
      moving = true;
    };
    const small = (text: string, x: number, y: number, size: number, ink: Rgba, style: Style = {}) => (pixels ? m.text(text, x, y, size * 0.093, ink, style.align ?? "left", style.max) : write(m, text, x, y, size, ink, style));
    const top = H / 2 - PAD;
    if (song) {
      line(readable(song.title) || "Playing", top - 13, 23, c.text, true);
      line(readable(song.artist) || song.app, top - 40, 18, mix(c.dim, c.text, 0.35));
      const place = music.place(now), whole = music.length, clocked = place !== null ? `${span(place)}${whole ? ` / ${span(whole)}` : ""}` : "";
      const used = clocked ? small(clocked, W / 2 - PAD, top - 66, 14, c.dim, { align: "right" }) : 0;
      if (readable(song.artist)) small(song.app, TEXT_X, top - 66, 14, c.dim, { max: TEXT_W - used - 10 });
      if (place !== null && whole) {
        const y = top - PIC - 11, w = W - PAD * 2, k = Math.max(0.02, Math.min(1, place / whole));
        m.softRound(0, y, w, 4, 2, fade(c.dim, 0.35)); m.softRound(-w / 2 + (w * k) / 2, y, w * k, 4, Math.min(2, (w * k) / 2), c.edge);
        m.softRound(-w / 2 + w * k, y, 9, 9, 4.5, c.text);
      }
    } else {
      // It still is a watch.
      small(clock(new Date(now)), TEXT_X, top - 20, 34, c.text, { bold: true, max: TEXT_W });
      small(music.helper ? "Nothing is playing" : "Waiting for Android", TEXT_X, top - 54, 16, c.dim, { max: TEXT_W });
    }
    const over = BUTTONS.find(b => b.id === this.hovered), pressed = BUTTONS.find(b => b.id === this.flash?.id), r = Math.min(15 * skinOf(this.s).round, BUTTON_H / 2);
    if (over) m.softRound(over.x, BUTTON_Y, over.w, BUTTON_H, r, [1, 1, 1, 0.1]);
    if (pressed) m.softRound(pressed.x, BUTTON_Y, pressed.w, BUTTON_H, r, [1, 1, 1, 0.45 * Math.max(0, 1 - (now - this.flash!.at) / FLASH)]);
    return moving;
  }
}

const probe = new Mesh2D();
/** Minutes and seconds of a song. */
export const span = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), pad = (n: number) => String(n).padStart(2, "0"); return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`; };
