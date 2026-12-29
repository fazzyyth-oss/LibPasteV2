import type { Box, Slab } from "./slab.ts";
import { textWidth } from "./font.ts";
import * as icon from "./icons.ts";
import { fade, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { clock } from "./mods.ts";
import { ALL, Motion, smooth, spring, type Part } from "./motion.ts";
import { bevel, paintArt, skinOf, themeOf } from "./skins.ts";
import type { Icon } from "./shapes.ts";
import type { Settings } from "./state.ts";
import { palette, type Palette } from "./theme.ts";
import { CARDS, CARDS_TYPING, TAB_STEP, Wide, WIDE_H, WIDE_W } from "./wide.ts";

/** Text that is too long for one line gets cut into two that are about as long as each other. */
export function halves(text: string, px: number, max: number): string[] {
  if (textWidth(text, px) <= max) return [text];
  const words = text.split(" ");
  let best = [text], least = Infinity;
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(" "), words.slice(i).join(" ")], wide = Math.max(...two.map(l => textWidth(l, px)));
    if (wide < least) { least = wide; best = two; }
  }
  return best;
}

/** Everything that gets drawn in here can be read from behind. */
export function behind(m: Mesh2D, draw: () => void) {
  const from = m.count;
  draw();
  for (let i = from; i < m.count; i++) m.verts[i * 3] *= -1;
}

type Text = string | (() => string);
export const read = (t: Text | undefined) => (typeof t === "function" ? t() : t ?? "");

export interface Item {
  id: string;
  label: Text;
  /** One short line that shows at the bottom while you point at it. */
  tip?: Text;
  icon?: readonly string[];
  /** Icon on the docked menu when the usual one does not fit. */
  shape?: () => Icon;
  /** Colour square or a small gradient on the left. */
  swatch?: () => [Rgba, Rgba];
  /** Small text on the right. */
  side?: Text;
  /** Extra pixel icons on the right. */
  badge?: () => readonly string[] | null;
  /** Opens this page when pressed. */
  page?: string;
  act?: () => void;
  on?: () => boolean;
  /** Counts as a mod so it shows up under Enabled Mods. */
  mod?: boolean;
  /** Text only. It refreshes on its own. */
  info?: boolean;
  /** Placeholder that does nothing yet. The text shows up next to it. */
  soon?: string;
  /** False when this game version does not have what it needs. */
  ready?: () => boolean;
  /** Why it does nothing right now even when it is on. */
  waits?: () => string | null;
  /** Goes one option back. act goes one option further. */
  less?: () => void;
  /** Everything it can be set to. */
  options?: readonly string[];
  /** Came with the newest version and you did not see it yet. */
  fresh?: () => boolean;
}

export interface Page {
  icon: readonly string[];
  tip: Text;
  title?: () => string;
  items: () => Item[];
  empty?: string;
  /** Rebuilds the page when this text changes. */
  watch?: () => string;
  /** Its items come and go so nothing on it can be starred or searched. */
  loose?: boolean;
  /** Not listed on the home page. */
  hidden?: boolean;
  /** Has a keyboard. The value is the hint inside the empty text box. */
  typing?: string;
  digits?: boolean;
  /** Has a space key even with digits. */
  space?: boolean;
  /** How many letters fit in. */
  max?: number;
  /** What the box starts with. */
  start?: () => string;
  /** Shows something else in the box than what got typed. */
  hide?: () => boolean;
  /** The item that gets the big switch at the top of the wide menu. */
  main?: string;
  /** Items that came with the newest version. */
  news?: readonly string[];
}

/** A few pages that belong together. */
export interface Group { name: string; icon: readonly string[]; tip: string; pages: readonly string[] }
/** The hand menu lists the pages of a group on a page with this in front of its name. */
const LIST = "@";

export interface UiHost {
  now(): number;
  save(): void;
  leave(): void;
  discord(): void;
  close(): void;
}

/** light is for bright buttons that have to get darker when you point at them. */
interface Hit { id: string; x: number; y: number; w: number; h: number; r: number; light?: boolean }

export const TITLE = ["LibPaste", "Client V2"] as const;
export const W = 280, H = 392;
const TOP = H / 2, ROWS = 7, ROW_W = W - 28;
/** The big buttons on the first page. */
const TILES = 8, TILE = { w: 122, h: 61, gap: 8 };
const KEYS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const GLOW = 90, FLASH = 170, TOAST = 2200;
/** The outlines fade from one theme colour to the other over this many units. */
export const FLOW_LENGTH = 620;

export class Ui {
  page = "Home";
  index = 0;
  query = "";
  /** Set when the static meshes have to be rebuilt. */
  dirty = true;
  /** Set when only the small live layer has to be rebuilt. */
  stale = true;
  fps = 0;
  readonly fill = new Mesh2D();
  readonly rings = new Mesh2D();
  readonly live = new Mesh2D();
  /** Everything on the menu that can move on its own. */
  parts: Part[] = [];
  readonly motion = new Motion();
  private shown = "";
  private shownTab = "";
  private shownPlace = "";
  private hoverAt = 0;
  /** The drag bar under the docked menu is under a hand or is being dragged. */
  handleHover = false;
  handleGrab = false;
  /** Which way the next page comes in. */
  private way: "up" | "left" | "right" = "up";
  /** Set when the panel of the wide menu was painted again. */
  fresh = true;
  private flying = false;
  private view: Wide;
  private stack: { page: string; index: number }[] = [];
  hits: Hit[] = [];
  rows: { item: Item; x?: number; y: number; h: number }[] = [];
  private hovered: string | null = null;
  private flash: { hit: Hit; at: number } | null = null;
  private toast: { text: string; until: number } | null = null;
  private watched = "";

  constructor(private s: Settings, readonly pages: Record<string, Page>, private host: UiHost) {
    this.view = new Wide(this, s);
    Object.assign(pages, {
      Enabled: { icon: icon.CHECK, tip: "Everything that is on right now", title: () => "Enabled Mods", empty: "Nothing is on yet", items: () => this.all.filter(i => i.mod && i.on?.()) },
      Favorites: { icon: icon.STAR, tip: "Press a star to add something here", empty: "Press a star to add one", items: () => this.byIds(s.favorites) },
      Recent: { icon: icon.CLOCK, tip: "The last things you pressed", title: () => "Recently Used", empty: "Nothing here yet", items: () => this.byIds(s.recent) },
      Search: { icon: icon.SEARCH, tip: "Find anything", hidden: true, typing: "Type to search", items: () => this.results() },
    } satisfies Record<string, Page>);
  }

  /** The hand menu starts with these and the wide one has a tab for each. */
  groups: readonly Group[] = [];
  sort(groups: readonly Group[]) {
    this.groups = groups;
    for (const g of groups) this.pages[LIST + g.name] = { icon: g.icon, tip: g.tip, hidden: true, title: () => g.name, items: () => g.pages.map(p => this.link(p)) };
  }
  /** Every page that is in a group. */
  get order(): string[] { return this.groups.flatMap(g => g.pages); }
  groupOf(page: string): Group | null { return this.groups.find(g => g.pages.includes(page) || page === LIST + g.name) ?? null; }
  /** Where you are and where you came from with the newest first. */
  private get trail(): string[] { return [this.page, ...this.stack.map(s => s.page).reverse()]; }
  get group(): Group | null { for (const page of this.trail) { const g = this.groupOf(page); if (g) return g; } return null; }
  /** The page of that group that you are on or came from. */
  get place(): string { return this.trail.find(p => this.groupOf(p)) ?? ""; }
  /** True when a page has something new that you did not see yet. */
  news(page: string): boolean { return !!this.pages[page]?.news && !this.s.seen.includes(page); }

  get colors(): Palette { return palette(themeOf(this.s), [0.97, 0.86, 0.7][this.s.glass]); }

  say(text: string) { this.toast = { text, until: this.host.now() + TOAST }; this.stale = true; }

  // ---- the wide menu ---

  /** The wide menu with tabs that floats in the air. */
  get wide() { return this.flying; }
  set wide(on: boolean) {
    if (on === this.flying) return;
    this.flying = on;
    // The first page and the lists only exist on the hand. The wide menu shows those things all the time.
    const list = this.page.startsWith(LIST) ? this.groupOf(this.page) : null, way = this.trail.reverse().filter(p => p !== "Home" && !p.startsWith(LIST));
    if (on) {
      if (!way.length) way.push((list ?? this.groups[0])?.pages[0] ?? "Home");
    } else {
      const g = way.length ? this.groupOf(way[0]) : null;
      way.unshift("Home", ...(g && g.pages.length > 1 ? [LIST + g.name] : []));
    }
    this.page = way.pop()!;
    this.stack = way.map(page => ({ page, index: 0 }));
    this.index = 0;
    this.hits = [];
    this.flash = null;
    this.watched = this.pages[this.page]?.watch?.() ?? "";
    this.view.forget();
    this.dirty = true;
  }

  /** Changes when the back of the menu has to be drawn again. */
  get backKey(): string { return this.flying ? this.view.backKey : [themeOf(this.s), this.s.skin, this.deep].join(); }

  /** Everything that sticks out of the menu. The big one comes first. */
  private get boxes(): Box[] {
    const bar = TOP + 27, out: Box[] = [[0, 0, W, H, 18], [0, bar, W - 104, 38, 11]];
    for (const x of [-1, 1]) out.push([x * (W / 2 - 22), bar, 44, 38, 11], [x * (W / 2 + 27), -14, 38, 150, 13]);
    if (this.deep) for (const x of [-1, 1]) out.push([x * (W / 4 + 2), -bar, W / 2 - 4, 38, 11]); else out.push([0, -bar, W, 38, 11]);
    return out;
  }
  /** Fills in the sides of the menu. */
  drawSides(slab: Slab, depth: number) {
    if (this.flying) { this.view.drawSides(slab, depth); return; }
    const c = palette(themeOf(this.s), 1), round = skinOf(this.s).round;
    slab.build(this.boxes.map(([x, y, w, h, r]) => [x, y, w, h, Math.min(r * round, h / 2)] as Box), depth, c.panel, c.edge);
  }

  /** What you see from behind. One solid colour in the same shape as the front with the logo the right way around. */
  drawBack(m: Mesh2D) {
    m.clear();
    if (this.flying) { this.view.drawBack(m); return; }
    const c = palette(themeOf(this.s), 1), skin = skinOf(this.s), low = mix(c.panel, c.edge, 0.1);
    const box = (x: number, y: number, w: number, h: number, r: number, border: number, paint: Rgba) => { const round = Math.min(r * skin.round, h / 2); m.round(x, y, w, h, round, paint); m.ring(x, y, w, h, round, border * skin.border, c.edge); };
    this.boxes.forEach(([x, y, w, h, r], i) => box(x, y, w, h, r, i ? 2.5 : 3, i ? low : c.panel));
    behind(m, () => {
      m.text(TITLE[0], 0, 22, 4, c.text);
      m.text(TITLE[1], 0, -22, 3.2, c.edge);
    });
  }

  /** Half the size of the menu with all its buttons. */
  get half(): [number, number] { return this.flying ? [WIDE_W / 2, WIDE_H / 2] : [W / 2 + 46, H / 2 + 46]; }
  get accent(): Rgba { return this.flying ? this.view.accent : this.colors.edge; }
  /** The tab that this page belongs to. */
  get tab(): string { return this.group?.name ?? ""; }
  /** True when there is a page to go back to. */
  get deep() { return this.stack.length > (this.flying ? 0 : 1); }
  get main(): Item | null { const id = this.pages[this.page]?.main; return (id && this.list().find(i => i.id === id)) || null; }
  /** Everything on this page without the one that has the big switch. */
  get cards(): Item[] { const id = this.flying ? this.pages[this.page]?.main : undefined; return this.list().filter(i => i.id !== id); }
  get count() { return this.list().length; }

  // ---- content ----------------------------------------------------------------------------------------------------

  title(page: string) { return this.pages[page]?.title?.() ?? page; }

  /** How many mods of these pages are on. */
  private lit(pages: readonly string[]): string {
    let n = 0;
    for (const name of pages) { const page = this.pages[name]; if (!this.counts(name, page)) continue; for (const i of page.items()) if (i.mod && i.on?.()) n++; }
    return n ? `${n} on` : "";
  }
  /** False for pages that only show things of other pages. */
  private counts(name: string, page: Page) { return !page.loose && page.typing === undefined && !name.startsWith(LIST) && !["Enabled", "Favorites", "Recent"].includes(name); }

  private link(page: string): Item {
    const { icon, tip } = this.pages[page];
    return { id: `page.${page}`, label: this.title(page), page, icon, tip, side: () => this.lit([page]), fresh: () => this.news(page) };
  }

  /** What the first page of the hand menu shows. */
  private tiles(): Item[] {
    return this.groups.map(g => ({ id: `group.${g.name}`, label: g.name, page: g.pages.length > 1 ? LIST + g.name : g.pages[0], icon: g.icon, tip: g.tip, side: () => this.lit(g.pages), fresh: () => g.pages.some(p => this.news(p)) }));
  }

  /** Everything that can be searched or starred. */
  private get all(): Item[] {
    const out = new Map<string, Item>();
    for (const [name, page] of Object.entries(this.pages)) {
      if (!this.counts(name, page)) continue;
      for (const item of page.items()) if (!item.info) out.set(item.id, item);
    }
    return [...out.values()];
  }

  private byIds(ids: string[]): Item[] {
    const all = new Map(this.all.map(i => [i.id, i]));
    return ids.map(id => all.get(id)).filter((i): i is Item => !!i);
  }

  private results(): Item[] {
    const q = this.query.trim().toLowerCase();
    return q ? [...this.order.map(p => this.link(p)), ...this.all.filter(i => !i.page)].filter(i => read(i.label).toLowerCase().includes(q)) : [];
  }

  list(): Item[] {
    if (this.page === "Home") return this.tiles();
    const page = this.pages[this.page], items = page.items();
    if (page.news && this.news(this.page)) for (const i of items) if (page.news.includes(i.id)) i.fresh = () => true;
    return items;
  }

  get perPage() { const p = this.pages[this.page]; if (this.flying) return p?.typing === undefined ? CARDS : CARDS_TYPING; if (this.page === "Home") return TILES; return p?.typing === undefined ? ROWS : p.digits ? 3 : 4; }
  get pageCount() { return Math.max(1, Math.ceil(this.cards.length / this.perPage)); }

  open(page: string) {
    if (page === this.page) return;
    this.stack.push({ page: this.page, index: this.index });
    this.show(page, 0);
  }

  /** Goes there like a tab does so there is nothing to go back to. */
  jump(page: string) { this.stack = []; this.show(page, 0); }

  back() {
    const last = this.stack.pop();
    if (last) this.show(last.page, last.index); else this.home();
  }

  home() { this.stack = []; this.show(this.flying ? this.groups[0]?.pages[0] ?? "Home" : "Home", 0); }

  private show(page: string, index: number) {
    // Once you leave a page the new things on it are not new anymore.
    if (page !== this.page && this.news(this.page)) { this.s.seen = [...this.s.seen, this.page]; this.host.save(); }
    this.page = page;
    this.index = index;
    this.query = this.pages[page]?.start?.() ?? "";
    this.watched = this.pages[page]?.watch?.() ?? "";
    this.dirty = true;
  }

  /** Names of every mod that is on. The HUD does not list its own parts. */
  enabled(): string[] { return this.pages.Enabled.items().filter(i => !i.id.startsWith("hud") && !i.waits?.()).map(i => read(i.label)); }

  /** Checks if a page with live content changed. */
  poll() {
    const now = this.pages[this.page]?.watch?.() ?? "";
    if (now !== this.watched) { this.watched = now; this.dirty = true; }
    if (this.rows.length) this.stale = true;
  }

  // ---- input ------------------------------------------------------------------------------------------------------

  private hitAt(x: number, y: number): Hit | null {
    // Later hits sit on top of earlier ones.
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (Math.abs(x - h.x) <= h.w / 2 && Math.abs(y - h.y) <= h.h / 2) return h;
    }
    return null;
  }

  hit(x: number, y: number): string | null { return this.hitAt(x, y)?.id ?? null; }

  /** Lights up whatever the finger is in front of. */
  hover(x: number | null, y = 0) {
    const id = x === null ? null : this.hit(x, y);
    if (id !== this.hovered) { this.hovered = id; this.hoverAt = this.host.now(); this.stale = true; }
  }

  press(id: string) {
    const hit = this.hits.find(h => h.id === id);
    if (hit) this.flash = { hit, at: this.pressedAt = this.host.now() };
    const [kind, ...rest] = id.split(":"), arg = rest.join(":"), before = this.page;
    switch (kind) {
      case "next": this.way = "right"; this.index = (this.index + 1) % this.pageCount; break;
      case "prev": this.way = "left"; this.index = (this.index + this.pageCount - 1) % this.pageCount; break;
      case "home": this.home(); break;
      case "tab": { const g = this.groups.find(g => g.name === arg); if (g) { this.stack = []; this.show(g.pages[0], 0); } break; }
      case "page": { const all = this.order; this.way = all.indexOf(arg) < all.indexOf(this.place) ? "left" : "right"; this.stack = []; this.show(arg, 0); break; }
      case "close": this.host.close(); break;
      case "back": this.way = "left"; this.back(); break;
      case "search": if (this.page === "Search") this.back(); else this.open("Search"); break;
      case "leave": this.host.leave(); break;
      case "discord": this.host.discord(); break;
      case "key": this.type(arg); break;
      case "star": this.star(arg); break;
      case "item": this.use(arg); break;
      case "less": this.use(arg, true); break;
    }
    this.index = Math.max(0, Math.min(this.index, this.pageCount - 1));
    // The pressed row is gone after changing page so there is nothing to light up.
    if (this.page !== before && (kind === "item" || kind === "back" || (this.flying && kind !== "tab" && kind !== "page"))) this.flash = null;
    this.dirty = true;
  }

  private type(key: string) {
    if (key === "del") this.query = this.query.slice(0, -1);
    else if (this.query.length < (this.pages[this.page].max ?? 12)) this.query += key === "space" ? " " : key;
    this.index = 0;
  }

  private star(id: string) {
    const had = this.s.favorites.includes(id);
    this.s.favorites = had ? this.s.favorites.filter(f => f !== id) : [...this.s.favorites, id];
    this.say(had ? "Removed from favorites" : "Added to favorites");
    this.host.save();
  }

  private use(id: string, less = false) {
    const item = this.list().find(i => i.id === id);
    if (item) this.run(less && item.less ? { ...item, act: item.less } : item);
  }

  /** What you starred with the ones that work right now first. */
  starred(): Item[] { return this.byIds(this.s.favorites); }

  /** Does what a press on this item does. */
  run(item: Item) {
    if (item.soon) return this.say(item.soon === "WIP" ? "Work in progress" : "Coming soon");
    // Something that is already on can always be turned off.
    if (item.ready && !item.ready() && !item.on?.()) return this.say("This game version does not have that");
    if (item.act) item.act();
    if (item.page) return this.open(item.page);
    if (!item.act) return;
    if (this.canStar(item)) this.s.recent = [item.id, ...this.s.recent.filter(r => r !== item.id)].slice(0, 14);
    const waits = item.on?.() && item.waits?.();
    if (waits) this.say(waits);
    this.host.save();
  }

  canStar(item: Item) { return !item.page && !item.info && !item.soon && !this.pages[this.page]?.loose && !this.pages[this.page]?.digits; }

  // ---- moving ---

  /** Remembers which points belong to one part of the menu. x and y are its middle. */
  part(key: string, x: number, y: number, draw: () => void, id?: string) {
    const f = this.fill.count, r = this.rings.count, p: Part = { key, id, x, y, fill: [0, 0], rings: [0, 0], live: [0, 0] };
    draw();
    p.fill = this.flying ? [0, 0] : [f, this.fill.count - f]; p.rings = [r, this.rings.count - r];
    this.parts.push(p);
  }

  /** The menu just showed up. The content waits until there is a panel under it. */
  appear() {
    if (!this.s.motion) return;
    const now = this.host.now(), wait = this.flying ? 170 : 40;
    this.motion.clear();
    if (this.flying) this.motion.add(ALL, now, { delay: wait - 20, time: 140, alpha: 0 });
    this.enter(now, wait);
    this.shownTab = this.tab;
  }

  /** The content goes first when the menu closes. */
  vanish() { this.motion.clear(); if (this.s.motion && this.flying && !this.s.drop) this.motion.add(ALL, this.host.now(), { time: 90, alpha: 0, out: true }); }

  /** The rows come in one after the other. */
  private enter(now: number, wait: number) {
    const far = this.flying ? 46 : 26, from = { up: { dy: -far * 0.6 }, left: { dx: -far }, right: { dx: far } }[this.way], step = this.flying ? 16 : 14, alpha = wait ? 0 : 0.2;
    for (const p of this.parts) {
      const i = p.key.startsWith("card:") ? +p.key.slice(5) : -1;
      if (i >= 0) this.motion.add(p.key, now, { delay: wait + (this.flying ? (i >> 1) + (i & 1) * 0.5 : i) * step, time: 210, alpha, size: 0.94, ...from });
      else if (p.key === "title" || p.key === "keys") this.motion.add(p.key, now, { delay: wait, time: 200, alpha, ...from });
    }
    // On the hand the text of a row belongs to the row.
    if (this.flying) this.motion.add("live", now, { delay: wait + 60, time: 180, alpha: 0 });
  }

  /** Runs after every build and starts what fits to the thing that changed. */
  private moved() {
    if (!this.s.motion) { this.motion.clear(); this.shown = ""; return; }
    const now = this.host.now(), look = `${this.flying}/${this.page}/${this.index}`, tab = this.tab;
    if (this.shown && look !== this.shown && !this.motion.has(ALL)) this.enter(now, 0);
    if (this.flying && this.shownTab && tab !== this.shownTab) {
      const at = (name: string) => this.groups.findIndex(g => g.name === name), a = at(this.shownTab), b = at(tab);
      if (a >= 0 && b >= 0) this.motion.add("pill", now, { time: 230, dy: (b - a) * TAB_STEP, ease: spring }), this.motion.add("tabname", now, { delay: 50, time: 120, alpha: 0 });
    }
    // The light behind the page name glides to the next one.
    const from = this.view.spots[this.shownPlace], to = this.view.spots[this.place];
    if (this.flying && tab === this.shownTab && from !== undefined && to !== undefined && from !== to) this.motion.add("spot", now, { time: 230, dx: from - to, ease: spring });
    this.shown = look; this.shownTab = tab; this.shownPlace = this.place; this.way = "up";
    // The pressed button gives in a little and things that got turned on pop.
    const id = this.flash?.hit.id;
    if (!id || this.flash!.at !== this.pressedAt) return;
    this.pressedAt = 0;
    const p = this.parts.find(p => p.id === id);
    if (p && !this.motion.has(p.key)) this.motion.add(p.key, now, { time: 200, size: 0.93, ease: spring });
    if (id.startsWith("star:")) this.motion.add(id, now, { time: 260, size: 0.3, ease: spring });
    if (id.startsWith("item:")) {
      const item = this.list().find(i => i.id === id.slice(5));
      if (item?.on) { this.motion.add(`dot:${item.id}`, now, { time: 260, size: 0.45, ease: spring }); this.motion.add(`knob:${item.id}`, now, { time: 200, dx: (this.flying ? 28 : 14) * (item.on() ? -1 : 1), ease: smooth }); }
    }
  }
  private pressedAt = 0;

  // ---- drawing ----------------------------------------------------------------------------------------------------

  private button(id: string, x: number, y: number, w: number, h: number, r = 11, border = 2.5, paint?: Rgba) {
    const c = this.colors;
    const skin = skinOf(this.s), round = Math.min(r * skin.round, h / 2), row = id.startsWith("item:") || id.startsWith("key:");
    this.fill.round(x, y, w, h, round, paint ?? c.panel);
    if (skin.card === "bevel") bevel(this.fill, x, y, w, h, row ? 2.4 : 3); else this.rings.ring(x, y, w, h, round, border * skin.border, c.edge);
    this.hits.push({ id, x, y, w, h, r: round });
  }

  /** Shrinks long text a little before cutting it. */
  private label(m: Mesh2D, text: string, x: number, y: number, max: number, c: Rgba, align: "left" | "center" | "right" = "center", px = 2) {
    let size = px;
    while (size > px * 0.72 && textWidth(text, size) > max) size -= 0.1;
    m.text(text, x, y, size, c, align, max);
  }

  /** Builds everything that only changes after a press. */
  build() {
    if (this.flying) {
      this.fresh = this.view.back(this.fill) || this.fresh;
      this.parts = [];
      this.view.build(this.rings);
      this.moved();
      this.dirty = false;
      this.stale = true;
      return;
    }
    this.fresh = true;
    const m = this.fill.clear(), c = this.colors;
    this.rings.clear();
    this.hits = [];
    this.rows = [];
    this.parts = [];
    this.dirty = false;
    this.stale = true;

    const bar = TOP + 27;
    /** A button with something on it that moves as one part. */
    const solid = (id: string, x: number, y: number, w: number, h: number, on: () => void, r?: number) => this.part(id, x, y, () => { this.button(id, x, y, w, h, r); on(); }, id);
    const text = (t: string, x: number, y: number) => () => { m.text(t, x, y, 2, c.text); };
    solid("discord", -W / 2 + 22, bar, 44, 38, () => m.bitmap(icon.DISCORD, -W / 2 + 22, bar, 1.5, c.text));
    solid("leave", 0, bar, W - 104, 38, text("Leave", 0, bar));
    solid("search", W / 2 - 22, bar, 44, 38, () => m.bitmap(icon.SEARCH, W / 2 - 22, bar, 1.7, c.text));

    const more = this.pageCount > 1;
    for (const [id, side, rows] of [["prev", -1, icon.PREV], ["next", 1, icon.NEXT]] as const) {
      const x = side * (W / 2 + 27);
      solid(id, x, -14, 38, 150, () => m.bitmap(rows, x, -14, 2.7, more ? c.text : fade(c.dim, 0.45)), 13);
    }

    if (this.deep) {
      solid("back", -W / 4 - 2, -bar, W / 2 - 4, 38, text("Back", -W / 4 - 2, -bar));
      solid("home", W / 4 + 2, -bar, W / 2 - 4, 38, text("Home", W / 4 + 2, -bar));
    } else {
      solid("home", 0, -bar, W, 38, text("Home", 0, -bar));
    }

    const skin = skinOf(this.s), round = 18 * skin.round;
    m.round(0, 0, W, H, round, (_x, y) => mix(c.panelLow, c.panel, Math.min(1, (y + TOP) / (H * 0.8))));
    if (skin.art !== "ripples") paintArt(m, skin.art, { w: W, h: H, r: round, from: -W / 2, ink: c.text, a: c.edge, b: c.edge2, size: 0.55 });
    this.rings.ring(0, 0, W, H, round, 3 * skin.border, c.edge);
    this.header(m, c);

    const page = this.pages[this.page], typing = page?.typing !== undefined, list = this.list();
    const shown = list.slice(this.index * this.perPage, (this.index + 1) * this.perPage);
    // The list of a group is short so its rows can be bigger.
    const short = this.page.startsWith(LIST) && shown.length < 7, h = typing ? 27 : short ? 40 : 34, step = typing ? 31 : short ? 45.6 : 39, first = TOP - (typing ? 133 : short ? 107 : 104);
    if (this.page === "Home") shown.forEach((item, i) => {
      const x = (i % 2 ? 1 : -1) * (TILE.w + TILE.gap) / 2, y = TOP - 87 - TILE.h / 2 - (i >> 1) * (TILE.h + TILE.gap);
      this.part(`card:${i}`, x, y, () => this.tile(m, c, item, x, y), `item:${item.id}`);
    });
    else shown.forEach((item, i) => this.part(`card:${i}`, 0, first - i * step, () => this.row(m, c, item, first - i * step, h), `item:${item.id}`));
    if (typing) this.part("keys", 0, 0, () => this.keyboard(m, c, page, shown.length > 0));
    else if (!shown.length) m.text(page?.empty ?? "Nothing here", 0, 0, 1.5, c.dim, "center", ROW_W);
    this.moved();
  }

  private rowText(m: Mesh2D, c: Palette, item: Item, y: number) {
    const value = read(item.side);
    if (!value) { m.text(read(item.label), 0, y, 1.8, c.text, "center", ROW_W - 24); return; }
    const used = m.text(read(item.label), -ROW_W / 2 + 14, y, 1.6, c.dim, "left");
    this.label(m, value, ROW_W / 2 - 14, y, ROW_W - used - 40, c.text, "right", 1.8);
  }

  private header(m: Mesh2D, c: Palette) {
    this.part("title", 0, TOP - 34, () => {
    if (this.page === "Home") {
      const px = 2.55, gap = 4 * px, a = textWidth(TITLE[0], px), left = -(a + gap + textWidth(TITLE[1], px)) / 2;
      m.text(TITLE[0], left, TOP - 34, px, c.text, "left");
      m.text(TITLE[1], left + a + gap, TOP - 34, px, c.edge, "left");
    } else {
      const title = this.title(this.page);
      m.text(title, 0, TOP - 34, Math.min(4, (W - 44) / textWidth(title, 1)), c.text);
    }
    });
    m.text("|", 0, TOP - 65, 1.4, c.dim);
    if (this.page !== "Home") m.text(`Page ${this.index + 1} / ${this.pageCount}`, W / 2 - 18, TOP - 65, 1.4, c.dim, "right");
    this.rings.rect(0, TOP - 79, W - 30, 2.2, c.edge);
  }

  /** One of the big buttons on the first page. */
  private tile(m: Mesh2D, c: Palette, item: Item, x: number, y: number) {
    const { w, h } = TILE, on = read(item.side), top = y + h / 2 - 11;
    this.button(`item:${item.id}`, x, y, w, h, 12, 2.2, on ? mix(c.row, c.edge, 0.12) : c.row);
    // Every picture comes out about the same size.
    m.bitmap(item.icon!, x, y + 11, Math.min(2.6, 25 / Math.max(item.icon!.length, item.icon![0].length)), c.edge);
    this.label(m, read(item.label), x, y - 15, w - 14, c.text, "center", 1.9);
    if (on) m.text(on, x + w / 2 - 10, top, 1.15, c.dim, "right");
    if (item.fresh?.()) this.badge(m, c, x - w / 2 + 8, top);
  }

  /** The small NEW sign. x is its left end. */
  private badge(m: Mesh2D, c: Palette, x: number, y: number) {
    const w = textWidth("NEW", 1.1) + 10;
    m.round(x + w / 2, y, w, 12, Math.min(6, 6 * skinOf(this.s).round), c.edge);
    m.text("NEW", x + w / 2, y, 1.1, c.panel);
  }

  private row(m: Mesh2D, c: Palette, item: Item, y: number, h: number) {
    const left = -ROW_W / 2, right = ROW_W / 2;
    if (item.info) {
      m.round(0, y, ROW_W, h, Math.min(h / 2, 10 * skinOf(this.s).round), c.row);
      this.rows.push({ item, y, h });
      return;
    }
    const on = !!item.on?.(), off = !!item.soon || !!item.waits?.() || (item.ready ? !item.ready() : false), ink = off ? c.dim : c.text;
    this.button(`item:${item.id}`, 0, y, ROW_W, h, 10, 2, on ? mix(c.row, c.edge, 0.2) : c.row);

    let pad = 14;
    if (item.icon) { m.bitmap(item.icon, left + (h > 34 ? 25 : 21), y, h > 34 ? 1.8 : 1.45, off ? c.dim : c.edge); pad = h > 34 ? 42 : 36; }
    if (item.swatch) {
      const [a, b] = item.swatch();
      m.round(left + 22, y, 22, h - 16, 5, x => mix(a, b, (x - left - 11) / 22));
      pad = 38;
    }
    if (item.less) {
      m.bitmap(icon.PREV, left + 18, y, 1.6, off ? c.dim : c.edge);
      this.hits.push({ id: `less:${item.id}`, x: left + 18, y, w: 36, h, r: 10 });
      pad = 34;
    }
    if (item.on && !item.swatch) {
      m.round(left + 24, y, 28, 14, 7, on ? c.edge : fade(c.dim, 0.35));
      this.part(`knob:${item.id}`, left + (on ? 31 : 17), y, () => m.round(left + (on ? 31 : 17), y, 10, 10, 5, on ? c.panel : c.dim));
      pad = 42;
    }

    const extra = item.badge?.() ?? null;
    let end = 14;
    if (this.canStar(item)) {
      const starred = this.s.favorites.includes(item.id), x = right - 19;
      this.part(`star:${item.id}`, x, y, () => m.bitmap(starred ? icon.STAR : icon.STAR_EMPTY, x, y, 1.45, starred ? c.edge : fade(c.dim, 0.6)));
      this.hits.push({ id: `star:${item.id}`, x, y, w: 36, h, r: 10 });
      end = 36;
    } else if (item.soon) {
      m.text(item.soon.toUpperCase(), right - 13, y, 1.2, c.edge, "right");
      end = 44;
    }
    const side = read(item.side);
    if (side) end += (end > 14 ? 4 : 0) + m.text(side, right - end + (end > 14 ? 0 : 2), y, 1.25, c.dim, "right");
    if (extra) { m.bitmap(extra, right - end - 13, y, 1.3, c.edge); end += 24; }
    if (item.fresh?.()) { const w = textWidth("NEW", 1.1) + 10; this.badge(m, c, right - end - w - (end > 14 ? 5 : -2), y); end += w + 6; }

    const text = read(item.label);
    if (item.swatch || (side && !item.icon)) this.label(m, text, left + pad, y, ROW_W - pad - end - 6, ink, "left");
    else {
      // Something wide on one side pushes the text over a bit so it never gets tiny.
      const free = ROW_W - pad - end - 8, wide = Math.min(free, textWidth(text, 2)), x = Math.max(left + pad + 4 + wide / 2, Math.min(0, right - end - 4 - wide / 2));
      this.label(m, text, x, y, free, ink);
    }
  }

  private keyboard(m: Mesh2D, c: Palette, page: Page, found: boolean) {
    const box = TOP - 101;
    m.round(0, box, ROW_W, 27, 9, c.row);
    this.rings.ring(0, box, ROW_W, 27, 9, 1.4, c.edge);
    m.text(this.typed || page.typing!, -ROW_W / 2 + 13, box, 1.8, this.query ? c.text : c.dim, "left", ROW_W - 26);
    if (!found && this.query && !page.digits) m.text("No results", 0, TOP - 160, 1.5, c.dim);
    const lines = page.digits ? KEYS : KEYS.slice(1), first = TOP - (page.digits ? 235 : 263);
    lines.forEach((line, r) => [...line].forEach((k, i) => {
      const x = (i - (line.length - 1) / 2) * 25.4, y = first - r * 28;
      this.button(`key:${k}`, x, y, 23, 25, 6, 1.6, c.row);
      m.text(k, x, y, 1.6, c.text);
    }));
    const last = first - lines.length * 28;
    if (!page.digits || page.space) {
      this.button("key:space", -42, last, 166, 25, 7, 1.6, c.row);
      m.text("Space", -42, last, 1.5, c.text);
    }
    const alone = page.digits && !page.space;
    this.button("key:del", alone ? 0 : 85.5, last, alone ? 250 : 80, 25, 7, 1.6, c.row);
    m.text("Delete", alone ? 0 : 85.5, last, 1.5, c.text);
  }

  /** Moves the outline colours along. */
  paintRings(shift: number) {
    const flow = this.colors.flow;
    this.rings.paint((x, y) => flow((x * 0.6 + y) / FLOW_LENGTH + 0.5 + shift));
  }

  /** Builds the small layer that refreshes a few times per second. */
  buildLive() {
    const m = this.live.clear(), c = this.colors, now = this.host.now();
    this.stale = false;
    if (this.toast && this.toast.until <= now) this.toast = null;
    if (this.flash && now - this.flash.at >= FLASH) this.flash = null;

    const over = this.hovered ? this.hits.find(h => h.id === this.hovered) : null, tip = this.toast?.text ?? (this.s.hints ? this.hint() : "");
    // The light under your finger fades in.
    const glow = this.s.motion ? Math.min(1, (now - this.hoverAt + 14) / GLOW) : 1;
    if (over && glow < 1) this.stale = true;
    if (this.flying) {
      const flash = this.flash && { hit: this.flash.hit, left: 1 - (now - this.flash.at) / FLASH };
      return this.view.live(m, over && flash?.hit.id !== over.id ? over : null, flash, tip, !!this.toast, glow);
    }
    if (over && this.flash?.hit.id !== over.id) m.round(over.x, over.y, over.w, over.h, over.r, fade(c.edge, 0.16 * glow));
    if (this.flash) {
      const f = this.flash.hit;
      m.round(f.x, f.y, f.w, f.h, f.r, fade(c.edge, 0.5 * (1 - (now - this.flash.at) / FLASH)));
    }
    m.text(`FPS: ${this.fps}`, -W / 2 + 18, TOP - 65, 1.4, c.dim, "left");
    if (this.page === "Home") m.text(clock(new Date(now)), W / 2 - 18, TOP - 65, 1.4, c.dim, "right");
    for (const p of this.parts) p.live = [0, 0];
    for (const { item, y } of this.rows) {
      const from = m.count;
      this.rowText(m, c, item, y);
      const part = this.parts.find(p => p.id === `item:${item.id}`);
      if (part) part.live = [from, m.count - from];
    }
    const ink = this.toast ? c.edge : c.dim, lines = halves(tip, 1.25, W - 26);
    lines.forEach((line, i) => m.text(line, 0, -TOP + 17 + (lines.length - 1) * 5.5 - i * 11, 1.25, ink, "center", W - 26));
  }

  /** What the text box shows. The end is what you just typed so that part stays. */
  get typed(): string {
    const q = this.pages[this.page]?.hide?.() ? this.query.replace(/\S/g, "*") : this.query, fits = this.flying ? 44 : 20;
    return q.length > fits ? `..${q.slice(-fits)}` : q;
  }

  private hint(): string {
    const id = this.hovered ?? "";
    if (id.startsWith("star:")) return "Add or remove a favorite";
    if (id.startsWith("item:")) {
      const item = this.list().find(i => i.id === id.slice(5));
      if (item?.ready && !item.ready()) return "This game version does not have that";
      const waits = item?.waits?.();
      if (waits) return waits;
      if (item?.tip) return read(item.tip);
    }
    if (id.startsWith("tab:")) return this.groups.find(g => g.name === id.slice(4))?.tip ?? "";
    if (id.startsWith("page:")) return read(this.pages[id.slice(5)]?.tip);
    if (id.startsWith("less:")) return "Goes one step back";
    return { close: "Closes the menu", back: this.flying ? "Goes back" : undefined, discord: "Opens dsc.gg/libpaste", leave: "Leaves the room", search: "Find anything" }[id as "leave"]
      ?? (this.page === "Home" ? "dsc.gg/libpaste" : read(this.pages[this.page]?.tip));
  }

  get flashing() { return !!this.flash; }
  /** True while the message or the flash still has to disappear. */
  get busy() { return !!this.flash || (!!this.toast && this.toast.until <= this.host.now()); }
}

/** Turns fingertip positions into presses. Depth is in meters and negative in front of the menu. */
export class Poke {
  private last: [number, number, number] | null = null;
  private readyAt = 0;
  private armed = true;

  /** Returns where the finger went through the menu or null. */
  update(x: number, y: number, depth: number, now: number): [number, number] | null {
    const before = this.last;
    this.last = [x, y, depth];
    // The finger has to come back out a bit before it can press again.
    if (depth < -0.012) this.armed = true;
    if (!before || !this.armed || now < this.readyAt) return null;
    // Only a push from the front counts so pulling the finger back out does nothing.
    if (!(before[2] < -0.004 && depth >= -0.004 && depth < 0.09)) return null;
    this.armed = false;
    this.readyAt = now + 170;
    const t = (-0.004 - before[2]) / (depth - before[2]);
    return [before[0] + (x - before[0]) * t, before[1] + (y - before[1]) * t];
  }

  reset() { this.last = null; this.armed = true; }
}
