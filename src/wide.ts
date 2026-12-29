import type { Slab } from "./slab.ts";
import * as pixel from "./icons.ts";
import { textWidth } from "./font.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import type { Icon } from "./shapes.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { bevel, paintArt, skinOf, themeOf } from "./skins.ts";
import { icon, logo, measure as wide, write as smooth, type Style } from "./type.ts";
import { behind, read, type Item, type Page, type Ui } from "./ui.ts";

/** Size of the wide menu that floats in the air. */
export const WIDE_W = 1068, WIDE_H = 690;
/** The grip bar right under the docked menu that drags it around. */
export const HANDLE = { y: -WIDE_H / 2 - 20, w: 600, h: 10, padX: 20, padY: 8 };
export const onHandle = (x: number, y: number) => Math.abs(x) <= HANDLE.w / 2 + HANDLE.padX && Math.abs(y - HANDLE.y) <= HANDLE.h / 2 + HANDLE.padY;
export const CARDS = 10, CARDS_TYPING = 6;

const LEFT = -WIDE_W / 2, TOP = WIDE_H / 2;
/** Places are counted from the top left corner of the panel. */
const X = (n: number) => LEFT + n, Y = (n: number) => TOP - n;
export const TAB_STEP = 57;
const TAB_FIRST = 143, TAB_H = 49;
/** STRIP is the row with the pages of a tab. Pages without one have everything else that much higher. */
const SIDE = 243, FROM = 275, TO = 1029, MID = (FROM + TO) / 2, CARD_W = 370, CARD_H = 57, STEP = 66, STRIP = 143, STRIP_H = 48, ROW = 160, FIRST = 235, LOWER = 60, FOOT = 632;
const ICON: Record<string, Icon> = {
  Nametags: "tag", Players: "users", Checker: "scan", Friends: "heart", Emojis: "smile", Room: "door", Codes: "clock", Visuals: "sparkles", Trails: "wand", Cosmetics: "shirt", Knives: "sword",
  World: "weather", Skies: "moon", "Map Light": "bulb", Boards: "board", Fun: "fun", Lidar: "radar", Soundboard: "megaphone", Music: "music", Games: "pawn", Emotes: "dance", Practice: "target", Session: "chart",
  HUD: "screen", Performance: "gauge", Favorites: "star", Enabled: "list", Recent: "clock", Profiles: "save", Settings: "gear", Themes: "palette", Skins: "brush", Info: "info", Join: "door", Person: "heart", Note: "pencil",
};
/** Tabs that do not look like their first page. */
const TAB: Record<string, Icon> = { Players: "users", World: "globe", "HUD and FPS": "gauge", "My Mods": "saved" };
const DOES: Record<string, Icon> = { "cape.show": "eye", "room.leave": "leave", "room.rejoin": "back", "set.reset": "back", "music.next": "next", "music.previous": "previous", "route.start": "flag", "route.finish": "trophy", "player.note": "pencil", "note.save": "save", "session.reset": "back", "profile.save": "save", "lidar.sweep": "radar", "lidar.clear": "del", "world.sunrise": "sun", "route.clear": "del", "note.delete": "del" };

interface Look { panel: Rgba; low: Rgba; side: Rgba; line: Rgba; card: Rgba; lit: Rgba; circle: Rgba; text: Rgba; soft: Rgba; dim: Rgba; accent: Rgba; ink: Rgba }

/** Black and white or the colors of the theme. */
function look(s: Settings): Look {
  const glass = [0.97, 0.88, 0.74][s.glass], t = palette(themeOf(s), 1), own = s.dockColor === 1 || skinOf(s).theme !== null;
  const panel = own ? t.panel : hex("#202020"), text = own ? t.text : hex("#ffffff"), dim = own ? t.dim : hex("#a9a9a9"), on = (k: number) => mix(panel, text, k), black: Rgba = [0, 0, 0, 1], bright = panel[1] > 0.5, down = (k: number) => mix(panel, black, bright ? k * 0.25 : k);
  return {
    panel: fade(panel, glass), low: fade(down(0.32), glass), side: fade(down(0.45), glass), line: on(0.13), card: bright ? mix(panel, [1, 1, 1, 1], 0.8) : on(0.075), lit: on(0.16), circle: on(0.17),
    text, soft: mix(dim, text, 0.45), dim, accent: own ? t.edge : hex("#ffffff"), ink: !own ? hex("#0c0c0c") : bright ? hex("#ffffff") : mix(t.panel, black, 0.25),
  };
}

// Some skins have blocky letters. This gets set before anything is drawn.
let pixels = false;
const block = (size: number) => size * 0.098;
const measure = (text: string, size: number, bold = false) => (pixels ? textWidth(text, block(size)) : wide(text, size, bold));
function write(m: Mesh2D, text: string, x: number, y: number, size: number, c: Rgba, style: Style = {}): number {
  if (!pixels) return smooth(m, text, x, y, size, c, style);
  const { align = "left", max = Infinity } = style, full = textWidth(text, 1), px = Math.max(block(size) * 0.72, Math.min(block(size), max / full));
  return m.text(text, x, y, px, c, align, max);
}

/** Draws the wide layout with the tabs on the left. */
export class Wide {
  private painted = "";
  /** Where the names of the pages of this tab are. */
  readonly spots: Record<string, number> = {};
  /** How much lower everything is because of them. */
  private low = 0;
  constructor(private ui: Ui, private s: Settings) {}

  get accent(): Rgba { return look(this.s).accent; }
  /** Makes the next build paint the panel again. */
  forget() { this.painted = ""; }

  get backKey(): string { const { s } = this; return `wide/${themeOf(s)}/${s.dockColor}/${s.skin}`; }

  /** The sides of the panel. */
  drawSides(slab: Slab, depth: number) { const { s } = this, c = look(s); slab.build([[0, 0, WIDE_W, WIDE_H, 28 * Math.min(skinOf(s).round, 1.6)]], depth, c.panel, mix(c.panel, skinOf(s).card === "line" || s.dockColor === 1 ? c.accent : c.text, 0.45), 1.7); }

  /** The same shape as the front in one solid colour. */
  drawBack(m: Mesh2D) {
    const { s } = this, c = look(s), skin = skinOf(s), R = 28 * Math.min(skin.round, 1.6), solid = (p: Rgba): Rgba => [p[0], p[1], p[2], 1];
    m.softRound(0, 0, WIDE_W, WIDE_H, R, solid(c.panel));
    m.softRing(0, 0, WIDE_W, WIDE_H, R, skin.card === "line" ? 3 : 2.2, skin.card === "line" ? fade(c.accent, 0.55) : fade(c.text, 0.2));
    pixels = !!skin.pixel;
    // The logo starts at its left end so the empty space gets shared.
    behind(m, () => { const from = m.count; logo(m, 0, 24, 110, c.text); let far = 0; for (let i = from; i < m.count; i++) far = Math.max(far, m.verts[i * 3]); for (let i = from; i < m.count; i++) m.verts[i * 3] -= far / 2; write(m, "Client V2", 0, -78, 44, c.dim, { align: "center" }); });
  }

  /** The panel itself. It only changes with the colors. Returns true when it did. */
  back(m: Mesh2D): boolean {
    const { s } = this, key = `${themeOf(s)}/${s.glass}/${s.dockColor}/${s.skin}`;
    if (key === this.painted) return false;
    this.painted = key;
    const c = look(s), skin = skinOf(s), R = 28 * Math.min(skin.round, 1.6), t = palette(themeOf(s), 1);
    pixels = !!skin.pixel;
    m.clear();
    const all = Mesh2D.outline(0, 0, WIDE_W, WIDE_H, R), split = X(SIDE);
    m.poly(all.map(([x, y]) => [Math.max(x, split), y] as [number, number]), (x, y) => mix(c.low, c.panel, Math.min(1, Math.max(0, 0.25 + (y / WIDE_H) * 0.9 + (x / WIDE_W) * 0.25))));
    m.poly(all.map(([x, y]) => [Math.min(x, split), y] as [number, number]), c.side);
    paintArt(m, skin.art, { w: WIDE_W, h: WIDE_H, r: R, from: split, ink: c.text, a: skin.theme ? t.edge : c.text, b: skin.theme ? t.edge2 : c.text, size: 1 });
    if (skin.card === "bevel") bevel(m, 0, 0, WIDE_W, WIDE_H, 5); else m.softRing(0, 0, WIDE_W, WIDE_H, R, skin.card === "line" ? 2.4 : 1.6, skin.card === "line" ? fade(c.accent, 0.55) : fade(c.text, 0.13));
    m.rect(split, 0, 1.4, WIDE_H - 52, c.line);
    logo(m, X(33), Y(50), 37, c.text);
    write(m, "Client V2", X(34), Y(84), 19, c.dim);
    m.rect(X(122), Y(FOOT - 47), 180, 1.4, c.line);
    icon(m, "link", X(46), Y(FOOT), 25, c.soft);
    write(m, "Discord", X(71), Y(FOOT - 14), 20, c.text, { bold: true });
    write(m, "dsc.gg/libpaste", X(71), Y(FOOT + 13), 19, c.soft, { max: 160 });
    m.rect(X(MID), Y(108), TO - FROM, 1.4, c.line);
    return true;
  }

  /** Everything that changes after a press. */
  build(m: Mesh2D) {
    const { ui } = this, c = look(this.s), page = ui.pages[ui.page]; pixels = !!skinOf(this.s).pixel;
    const typing = page.typing !== undefined, list = ui.cards;
    m.clear();
    ui.hits = []; ui.rows = [];
    this.tabs(m, c);
    ui.hits.push({ id: "discord", x: X(122), y: Y(FOOT), w: 206, h: 64, r: 14 });
    this.low = !typing && this.strip(m, c) ? LOWER : 0;
    const first = FIRST + this.low;

    let left = FROM;
    if (ui.deep) { this.button(m, "back", left + 22, 57, 44, 44, 12, c.card); icon(m, "back", X(left + 22), Y(57), 23, c.text); left += 60; }
    ui.part("title", X(left), Y(57), () => {
    const count = `${ui.count}`, pill = Math.max(40, measure(count, 20, true) + 28), w = write(m, ui.title(ui.page), X(left), Y(57), 40, c.text, { bold: true, max: 800 - pill - left });
    if (!typing) { m.softRound(X(left + w + 14 + pill / 2), Y(58), pill, 34, this.round(17), c.circle); write(m, count, X(left + w + 14 + pill / 2), Y(58), 20, c.text, { bold: true, align: "center" }); }
    });
    ui.part("close", X(1002), Y(57), () => { this.button(m, "close", 1002, 57, 58, 58, 14, c.circle); icon(m, "close", X(1002), Y(57), 26, c.text); }, "close");

    if (typing) ui.part("keys", X(MID), Y(first), () => this.keyboard(m, c, page, list.length)); else this.actions(m, c);
    const per = typing ? CARDS_TYPING : CARDS, shown = list.slice(ui.index * per, (ui.index + 1) * per);
    shown.forEach((item, i) => { const x = FROM + CARD_W / 2 + (i % 2) * (TO - FROM - CARD_W), y = first + (i >> 1) * STEP; ui.part(`card:${i}`, X(x), Y(y), () => this.card(m, c, item, x, y), `item:${item.id}`); });
    if (!shown.length && !typing) write(m, page.empty ?? "Nothing here", X(MID), Y(first + 2 * STEP), 24, c.dim, { align: "center" });

    const pages = ui.pageCount;
    for (const [id, x, name, ok] of [["prev", 801, "left", ui.index > 0], ["next", 998, "right", ui.index < pages - 1]] as const) {
      ui.part(id, X(x), Y(FOOT), () => {
        if (ok) this.button(m, id, x, FOOT, 63, 60, 14, c.lit); else m.softRound(X(x), Y(FOOT), 63, 60, Math.min(30, 14 * skinOf(this.s).round), fade(c.card, 0.6));
        icon(m, name, X(x), Y(FOOT), 28, ok ? c.text : fade(c.dim, 0.6));
      }, id);
    }
    write(m, `${ui.index + 1}  /  ${pages}`, X(899.5), Y(FOOT), 22, c.text, { bold: true, align: "center" });
    // The drag grip right under the panel, always in the colours of the theme.
    m.softRound(0, HANDLE.y, HANDLE.w, HANDLE.h, HANDLE.h / 2, palette(themeOf(this.s), 1).edge);
  }

  private button(m: Mesh2D, id: string, x: number, y: number, w: number, h: number, r: number, paint: Rgba, light = false) {
    const skin = skinOf(this.s), round = Math.min(r * skin.round, h / 2);
    m.softRound(X(x), Y(y), w, h, round, paint);
    if (skin.card === "bevel") bevel(m, X(x), Y(y), w, h, 3.5); else if (skin.card === "line" && !light) m.softRing(X(x), Y(y), w, h, round, 1.7, fade(look(this.s).accent, id.startsWith("key:") ? 0.25 : 0.4));
    this.ui.hits.push({ id, x: X(x), y: Y(y), w, h, r: round, light });
  }

  /** Circles turn into boxes with some skins. */
  private round(r: number) { return Math.min(r, r * skinOf(this.s).round); }

  private tabs(m: Mesh2D, c: Look) {
    const { ui } = this, here = ui.tab;
    ui.groups.forEach(({ name, pages }, i) => {
      const y = TAB_FIRST + i * TAB_STEP, on = name === here;
      if (on) ui.part("pill", X(122), Y(y), () => this.button(m, `tab:${name}`, 122, y, 206, TAB_H, 14, c.accent, true)); else ui.hits.push({ id: `tab:${name}`, x: X(122), y: Y(y), w: 206, h: TAB_H, r: 14 });
      const label = () => { icon(m, TAB[name] ?? ICON[pages[0]], X(50), Y(y), 27, on ? c.ink : c.soft); write(m, name, X(75), Y(y), 22, on ? c.ink : c.soft, { bold: on, max: 130 }); };
      if (on) ui.part("tabname", X(122), Y(y), label); else label();
      if (pages.some(p => ui.news(p))) this.dot(m, 210, y, on ? c.ink : c.accent);
    });
  }

  /** Something new is behind this. */
  private dot(m: Mesh2D, x: number, y: number, paint: Rgba) { m.softRound(X(x), Y(y), 9, 9, this.round(4.5), paint); }

  /** The pages of this tab next to each other. Returns false when there are none. */
  private strip(m: Mesh2D, c: Look): boolean {
    const { ui } = this, group = ui.group;
    for (const k of Object.keys(this.spots)) delete this.spots[k];
    if (!group || group.pages.length < 2) return false;
    const names = group.pages.map(p => ui.title(p)), want = names.map(n => measure(n, 20, true)), sum = want.reduce((a, b) => a + b, 0), wide = TO - FROM - 8, k = Math.min(1, (wide - names.length * 18) / sum), pad = (wide - sum * k) / names.length;
    m.softRound(X(MID), Y(STRIP), TO - FROM, STRIP_H, Math.min(STRIP_H / 2, 14 * skinOf(this.s).round), fade(c.card, 0.6));
    let at = FROM + 4;
    group.pages.forEach((page, i) => {
      const w = want[i] * k + pad, x = at + w / 2, on = page === ui.place, name = () => { write(m, names[i], X(x), Y(STRIP), 20, on ? c.text : c.soft, { bold: on, align: "center", max: w - 14 }); };
      at += w; this.spots[page] = X(x);
      if (on) { ui.part("spot", X(x), Y(STRIP), () => this.button(m, `page:${page}`, x, STRIP, w, STRIP_H - 8, 11, c.lit)); ui.part("spotname", X(x), Y(STRIP), name); } else { ui.hits.push({ id: `page:${page}`, x: X(x), y: Y(STRIP), w, h: STRIP_H, r: 11 }); name(); }
      if (ui.news(page)) this.dot(m, x + Math.min(w / 2 - 9, want[i] * k / 2 + 10), STRIP - 11, c.accent);
    });
    return true;
  }

  /** The row with the two buttons and the main switch of the page. */
  private actions(m: Mesh2D, c: Look) {
    const { ui } = this, y = ROW + this.low, main = ui.main;
    ui.part("leave", X(FROM + 79.5), Y(y), () => {
      this.button(m, "leave", FROM + 79.5, y, 159, 60, 14, c.accent, true);
      icon(m, "leave", X(FROM + 46), Y(y), 25, c.ink); write(m, "Leave", X(FROM + 70), Y(y), 22, c.ink, { bold: true });
    }, "leave");
    ui.part("search", X(FROM + 289.5), Y(y), () => {
      this.button(m, "search", FROM + 289.5, y, 235, 60, 14, c.card);
      icon(m, "search", X(FROM + 239), Y(y), 25, c.text); write(m, "Search", X(FROM + 264), Y(y), 22, c.text, { bold: true });
    }, "search");
    if (!main) return;
    const on = !!main.on?.(), off = main.ready ? !main.ready() && !on : false;
    ui.hits.push({ id: `item:${main.id}`, x: X(879), y: Y(y), w: 300, h: 60, r: 14 });
    icon(m, ICON[ui.page] ?? "power", X(748), Y(y), 27, c.soft);
    write(m, read(main.label), X(772), Y(y), 22, off ? c.dim : c.text, { max: 170 });
    m.softRound(X(984), Y(y), 61, 33, this.round(16.5), on ? c.accent : c.circle);
    ui.part(`knob:${main.id}`, X(on ? 998 : 970), Y(y), () => m.softRound(X(on ? 998 : 970), Y(y), 25, 25, this.round(12.5), on ? c.ink : c.soft));
  }

  private card(m: Mesh2D, c: Look, item: Item, x: number, y: number) {
    const { ui } = this, left = x - CARD_W / 2, right = x + CARD_W / 2, label = read(item.label);
    if (item.info) {
      m.softRound(X(x), Y(y), CARD_W, CARD_H, Math.min(CARD_H / 2, 14 * skinOf(this.s).round), fade(c.card, 0.6));
      ui.rows.push({ item, x: X(x), y: Y(y), h: CARD_H });
      return;
    }
    const on = !!item.on?.(), off = !!item.soon || !!item.waits?.() || (item.ready ? !item.ready() : false), ink = off ? c.dim : c.text, dot = X(left + 32);
    this.button(m, `item:${item.id}`, x, y, CARD_W, CARD_H, 14, on ? c.lit : c.card);
    const R = (n: number) => this.round(n);

    if (item.swatch) {
      const [a, b] = item.swatch();
      if (on) m.softRound(dot, Y(y), 42, 42, R(21), c.text);
      m.softRound(dot, Y(y), 36, 36, R(18), on ? c.ink : c.circle);
      m.softRound(dot, Y(y), on ? 32 : 36, on ? 32 : 36, R(on ? 16 : 18), (_x, py) => mix(b, a, Math.min(1, Math.max(0, (py - Y(y)) / 36 + 0.5))));
    } else {
      const parts = label.includes(": "), name: Icon = item.soon ? "soon" : item.shape ? item.shape() : item.on ? (on ? "check" : "power") : item.page ? ICON[item.page] ?? "right" : DOES[item.id] ?? (item.id.startsWith("join.") ? "door" : parts ? "choice" : "right");
      ui.part(`dot:${item.id}`, dot, Y(y), () => { m.softRound(dot, Y(y), 36, 36, R(18), on ? (off ? c.dim : c.accent) : c.circle); icon(m, name, dot, Y(y), 20, on ? c.ink : off ? c.dim : c.text); });
    }

    let end = right - 18;
    if (ui.canStar(item)) {
      const starred = this.s.favorites.includes(item.id);
      ui.part(`star:${item.id}`, X(right - 25), Y(y), () => icon(m, starred ? "starFull" : "star", X(right - 25), Y(y), 22, starred ? c.accent : fade(c.dim, 0.75)));
      ui.hits.push({ id: `star:${item.id}`, x: X(right - 25), y: Y(y), w: 50, h: CARD_H, r: 14 });
      end = right - 48;
    } else if (item.soon) end -= write(m, item.soon, X(end), Y(y), 18, c.dim, { align: "right" }) + 12;
    if (item.fresh?.()) { const w = measure("New", 16, true) + 18; m.softRound(X(end - w / 2), Y(y), w, 25, R(12.5), c.accent); write(m, "New", X(end - w / 2), Y(y), 16, c.ink, { bold: true, align: "center" }); end -= w + 10; }
    const side = item.icon ? "" : read(item.side), badge = item.badge?.();
    if (side) end -= write(m, side.length < 4 ? side : side[0] + side.slice(1).toLowerCase(), X(end), Y(y), 18, c.dim, { align: "right" }) + 12;
    if (badge) { icon(m, badge === pixel.MUTED ? "muted" : badge === pixel.STAR ? "starFull" : badge === pixel.INFO ? "info" : "talk", X(end - 11), Y(y), 22, c.soft); end -= 34; }

    // Settings say what they are set to on the right.
    const cut = item.on || item.id.startsWith("join.") ? -1 : label.indexOf(": "), from = left + 63, value = label.slice(cut + 2);
    if (cut > 0 && item.less) {
      // The arrows stay where they are no matter what it is set to.
      const w = Math.min(130, Math.max(...item.options!.map(o => measure(o, 20)))) + 6;
      icon(m, "right", X(end - 5), Y(y), 21, c.soft); write(m, value, X(end - 17 - w / 2), Y(y), 20, ink, { align: "center", max: w }); icon(m, "left", X(end - 29 - w), Y(y), 21, c.soft);
      ui.hits.push({ id: `less:${item.id}`, x: X(end - 29 - w), y: Y(y), w: 46, h: CARD_H, r: 14 });
      end -= w + 44;
    } else if (cut > 0) end -= write(m, value, X(end), Y(y), 20, c.dim, { align: "right", max: 150 }) + 12;
    write(m, cut > 0 ? label.slice(0, cut) : label, X(from), Y(y), 22, ink, { max: end - from });
  }

  private keyboard(m: Mesh2D, c: Look, page: Page, found: number) {
    const { ui } = this, w = TO - FROM, y = 153;
    m.softRound(X(MID), Y(y), w, 60, 14, c.card);
    m.softRing(X(MID), Y(y), w, 60, 14, 1.6, c.circle);
    icon(m, ICON[ui.page] ?? "search", X(FROM + 34), Y(y), 25, c.soft);
    write(m, ui.typed || page.typing!, X(FROM + 62), Y(y), 24, ui.query ? c.text : c.dim, { bold: !!ui.query, max: w - 90 });
    if (!found && ui.query && !page.digits) write(m, "No results", X(MID), Y(FIRST + STEP), 22, c.dim, { align: "center" });
    const lines = page.digits ? ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"] : ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"], step = page.digits ? 46 : 58, h = page.digits ? 40 : 51, first = page.digits ? 425 : 432, pitch = w / 10;
    lines.forEach((line, r) => [...line].forEach((k, i) => {
      const x = MID + (i - (line.length - 1) / 2) * pitch;
      this.button(m, `key:${k}`, x, first + r * step, pitch - 7, h, 10, c.card);
      write(m, k, X(x), Y(first + r * step), 21, c.text, { align: "center" });
    }));
    const last = first + (lines.length - 1) * step, wide = pitch * 1.5 - 7;
    if (!page.digits || page.space) { this.button(m, "key:space", FROM + wide / 2, last, wide, h, 10, c.lit); write(m, "Space", X(FROM + wide / 2), Y(last), 19, c.text, { align: "center" }); }
    this.button(m, "key:del", TO - wide / 2, last, wide, h, 10, c.lit); icon(m, "del", X(TO - wide / 2), Y(last), 27, c.text);
  }

  /** The small part that refreshes a few times per second. */
  live(m: Mesh2D, over: { x: number; y: number; w: number; h: number; r: number; light?: boolean } | null, flash: { hit: { x: number; y: number; w: number; h: number; r: number; light?: boolean }; left: number } | null, text: string, loud: boolean, glow: number) {
    const { ui } = this, c = look(this.s);
    pixels = !!skinOf(this.s).pixel;
    if (over) m.softRound(over.x, over.y, over.w, over.h, over.r, fade(over.light ? c.ink : c.text, (over.light ? 0.12 : 0.08) * glow));
    if (flash) m.softRound(flash.hit.x, flash.hit.y, flash.hit.w, flash.hit.h, flash.hit.r, fade(flash.hit.light ? c.ink : c.text, 0.35 * flash.left));
    const w = write(m, `${ui.fps} FPS`, X(942), Y(57), 20, c.dim, { align: "right" });
    icon(m, "pulse", X(942 - w - 20), Y(57), 24, c.dim);
    for (const { item, x, y } of ui.rows) {
      const value = read(item.side), used = write(m, read(item.label), x! - CARD_W / 2 + 20, y, 20, value ? c.dim : c.text, { max: CARD_W - 40 });
      if (value) write(m, value, x! + CARD_W / 2 - 20, y, 22, c.text, { align: "right", max: CARD_W - used - 56 });
    }
    write(m, text, X(FROM + 1), Y(FOOT), 20, loud ? c.text : c.dim, { max: 470 });
    if (ui.handleHover || ui.handleGrab) {
      const edge = palette(themeOf(this.s), 1).edge, k = ui.handleGrab ? 1.05 : 1.025, w = HANDLE.w * k, h = HANDLE.h + (ui.handleGrab ? 4 : 2);
      m.softRound(0, HANDLE.y, w, h, h / 2, fade(edge, ui.handleGrab ? 0.5 : 0.3));
    }
  }
}
