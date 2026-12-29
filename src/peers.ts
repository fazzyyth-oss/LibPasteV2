import { add, conj, length, lookAlong, MENU_ROTATION, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { Mesh2D } from "./mesh.ts";
import { DEPTH, SIZES } from "./menu.ts";
import { smooth } from "./motion.ts";
import { Slab } from "./slab.ts";
import { parse, type Settings } from "./state.ts";
import { THEMES } from "./theme.ts";
import { H, read, Ui, type Item, type Page } from "./ui.ts";
import { Layer } from "./unity.ts";
import type { Player, Side, World } from "./world.ts";

/** The name of the small note that tells other LibPaste users what your menu looks like while it is open. Everyone in the room can read it. */
export const MENU = "LibPaste Menu";
/** Names and codes and songs and your own files are nobody's business. Others only see an empty page there. */
const SECRET = ["Players", "Friends", "Room", "Codes", "Session", "Soundboard", "Music", "Favorites", "Enabled", "Recent", "Profiles", "Info"];
const HIDDEN = "Private Page";
/** Only the closest ones get drawn. Everything else in meters. */
const MOST = 3, FAR = 9, LEASH = 6;
const OPEN = 220, SHUT = 150, ASK = 250;

/** Where a menu is. On a hand it follows that hand and a docked one stays in the room. */
export type Hold = { side: Side; face: boolean } | { pos: V3; dir: V3; grow: number };
export interface Look { page: string; index: number; /** One letter for the big switch and one for every row that you see. */ rows: string; theme: number; skin: number; size: number; depth: number; color: number; hold: Hold }

const whole = (v: number, by = 100) => Math.round(v * by) || 0;
export function menuNote(l: Look): string {
  const h = l.hold, at = "side" in h ? `h${h.side[0]}${h.face ? 1 : 0}` : `d${[...h.pos.map(v => whole(v)), ...h.dir.map(v => whole(v)), whole(h.grow)].join(",")}`;
  return [1, l.page, l.index, l.rows, l.theme, l.skin, l.size, l.depth, l.color, at].join("~");
}
/** Other people wrote this so only the exact pattern counts. */
export function readMenu(text: string | null | undefined): Look | null {
  const m = /^1~(@?[A-Za-z][A-Za-z ]{0,19})?~(\d{1,2})~([0-9a-z-]{0,11})~(\d{1,2})~(\d{1,2})~(\d)~(\d)~(\d)~(?:h([lr])([01])|d(-?\d{1,6}),(-?\d{1,6}),(-?\d{1,6}),(-?\d{1,3}),(-?\d{1,3}),(-?\d{1,3}),(\d{1,3}))$/.exec(text ?? "");
  if (!m) return null;
  const n = (i: number) => +m[i], dir: V3 = [n(14) / 100, n(15) / 100, n(16) / 100];
  if (!m[9] && (!(length(dir) > 0.5) || n(17) < 10 || n(17) > 100)) return null;
  return {
    page: m[1] ?? "", index: n(2), rows: m[3], theme: n(4), skin: n(5), size: n(6), depth: n(7), color: n(8),
    hold: m[9] ? { side: m[9] === "l" ? "left" : "right", face: m[10] === "1" } : { pos: [n(11) / 100, n(12) / 100, n(13) / 100], dir, grow: n(17) / 100 },
  };
}

const own = (i: Item) => /^\w+\.my /.test(i.id);
/** True when other people may see what is on this page. */
const open = (ui: Ui, page: string) => page === "Home" || (page.startsWith("@") && !!ui.pages[page]) || (ui.order.includes(page) && !SECRET.includes(page) && !ui.pages[page]?.loose && ui.pages[page]?.typing === undefined);
const letter = (i: Item): string => {
  if (i.options) { const at = i.options.indexOf(read(i.label).split(": ").slice(1).join(": ")); return at >= 0 && at < 36 ? at.toString(36) : "-"; }
  return i.on ? (i.on() ? "1" : "0") : "-";
};

/** What others get to know about your menu. */
export function lookOf(ui: Ui, s: Settings, hold: Hold): Look {
  const base = { theme: Math.max(0, THEMES.findIndex(t => t.name === s.theme)), skin: s.skin, size: s.size, depth: s.depth, color: s.dockColor, hold };
  if (!open(ui, ui.page)) return { page: "", index: 0, rows: "", ...base };
  if (ui.page === "Home" || ui.page.startsWith("@")) return { page: ui.page, index: ui.index, rows: "", ...base };
  const main = ui.wide ? ui.main : null, cards = ui.cards.filter(i => !own(i)).slice(ui.index * ui.perPage, (ui.index + 1) * ui.perPage);
  return { page: ui.page, index: ui.index, rows: (main ? letter(main) : "-") + cards.map(letter).join(""), ...base };
}

/** The menu of somebody else. It uses our own pages with the switches of the other one and nothing on it can be pressed. */
export class Ghost {
  readonly ui: Ui;
  readonly s = parse();
  readonly front = new Mesh2D();
  readonly back = new Mesh2D();
  readonly slab = new Slab();
  look: Look | null = null;

  constructor(real: Ui) {
    const pages: Record<string, Page> = {}, nothing = () => {};
    for (const page of real.order) {
      const p = real.pages[page], fixed = typeof p.tip === "string" ? p.tip : "";
      pages[page] = !open(real, page) ? { icon: p.icon, tip: "", title: () => page, items: () => [] } : { icon: p.icon, tip: fixed, title: p.title, main: p.main, items: () => this.items(page, p) };
    }
    pages[HIDDEN] = { icon: [], tip: "Only the owner can see this", hidden: true, empty: "Nothing to see here", items: () => [] };
    Object.assign(this.s, { motion: false, hints: true, told: true });
    this.ui = new Ui(this.s, pages, { now: () => Date.now(), save: nothing, leave: nothing, discord: nothing, close: nothing });
    this.ui.sort(real.groups);
  }

  private items(page: string, p: Page): Item[] {
    const all = p.items().filter(i => !own(i)), { ui, look } = this, main = ui.wide ? p.main : undefined, here = page === ui.page && !!look;
    let at = -ui.index * ui.perPage;
    return all.map(i => {
      const c = !here ? "-" : i.id === main ? look.rows[0] : look.rows[1 + at] ?? "-", seen = i.id === main || at >= 0;
      if (i.id !== main) at++;
      const v = seen && c !== "-" ? parseInt(c, 36) : -1, name = read(i.label);
      return {
        id: i.id, label: i.options ? `${name.split(": ")[0]}${i.options[v] ? `: ${i.options[v]}` : ""}` : name, tip: "", page: i.page, icon: i.icon, swatch: i.swatch, info: i.info, soon: i.soon, options: i.options,
        ...(i.options ? { less: () => {} } : {}), ...(i.on ? { on: () => seen && c === "1" } : {}), ...(i.info ? { side: "" } : {}),
      } as Item;
    });
  }

  /** Paints everything again. fps is what the other game says. */
  draw(look: Look, fps: number | null) {
    const { ui, s } = this;
    this.look = look;
    Object.assign(s, parse(JSON.stringify({ ...s, theme: THEMES[look.theme]?.name, skin: look.skin, size: look.size, depth: look.depth, dockColor: look.color })));
    ui.fps = fps ?? 0;
    ui.wide = "pos" in look.hold;
    const page = look.page && open(ui, look.page) ? look.page : HIDDEN;
    ui.home();
    if (ui.wide) { if (page !== "Home" && !page.startsWith("@")) ui.jump(page); }
    else if (page.startsWith("@") || page === "Home") { if (page !== ui.page) ui.open(page); }
    else { const list = `@${ui.groupOf(page)?.name}`; if (ui.pages[list]) ui.open(list); ui.open(page); }
    ui.index = 0; ui.index = Math.min(look.index, ui.pageCount - 1);
    ui.build();
    if (!ui.wide) ui.paintRings(0);
    ui.buildLive();
    // One mesh instead of three so two menus behind each other never mix.
    this.front.clear();
    for (const m of [ui.fill, ui.rings, ui.live]) this.front.append(m);
    ui.drawBack(this.back);
    if (this.depth) ui.drawSides(this.slab, this.depth);
  }
  get depth() { return DEPTH[this.s.depth] * (this.ui.wide ? 2 : 1); }
}

interface Peer { ghost: Ghost | null; note: string | null; look: Look | null; drawn: Look | null; face: Layer | null; side: Layer | null; since: number; open: boolean; behind: boolean | null; cut: boolean; at: { pos: V3; rot: Quat } | null; size: number }

/** Shows the open menus of other people who use this client. */
export class Peers {
  private peers = new Map<string, Peer>();
  private spare: Ghost[] = [];
  private askAt = 0;
  private last = 0;
  constructor(private ui: Ui, private s: Settings, private world: World) {}

  /** How many are open right now. */
  get count() { return [...this.peers.values()].filter(p => p.face).length; }

  stop() { for (const key of [...this.peers.keys()]) this.drop(key); this.spare = []; this.askAt = 0; }
  private drop(key: string) { const p = this.peers.get(key); if (p) { this.hide(p); this.peers.delete(key); } }
  private hide(p: Peer) { p.face?.destroy(); p.side?.destroy(); p.face = p.side = null; p.behind = p.at = p.drawn = null; if (p.ghost && this.spare.length < MOST) this.spare.push(p.ghost); p.ghost = null; }

  frame(now: number, players: Player[], active: boolean) {
    if (!active || !this.s.menuOthers) { if (this.peers.size) this.stop(); return; }
    const { world } = this, dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (now >= this.askAt) { this.askAt = now + ASK; this.ask(now, players); }
    if (!this.peers.size) return;
    const head = world.head();
    if (!head) return;
    const near = [...this.peers].map(([key, p]) => { const body = world.body(key); return { key, p, body, away: body ? length(sub(body.pos, head.pos)) / world.scale() : Infinity }; }).sort((a, b) => a.away - b.away);
    // Painting one takes a moment so there is only one per frame.
    let free = 1, shown = 0;
    for (const { key, p, body, away } of near) {
      const over = !p.open && now - p.since >= SHUT;
      if (over && !p.look) { this.drop(key); continue; }
      const at = body && away < FAR && shown < MOST && p.look && !over ? this.place(key, p.look, body, p, dt) : null;
      if (!at) { if (p.face) this.hide(p); continue; }
      shown++;
      if (p.drawn !== p.look && free) {
        free--;
        if (!p.ghost) { p.ghost = this.spare.pop() ?? new Ghost(this.ui); if (p.open) p.since = now; }
        p.ghost.draw(p.look!, players.find(o => o.key === key)?.fps ?? null);
        p.drawn = p.look; p.behind = null; p.cut = true;
      }
      if (!p.ghost || !p.drawn) continue;
      this.put(p, at, head.pos, now);
    }
  }

  private ask(now: number, players: Player[]) {
    const here = new Set<string>();
    for (const o of players) {
      if (o.local || !o.client) continue;
      const note = this.world.note(o.key, MENU);
      let p = this.peers.get(o.key);
      if (!note && !p) continue;
      here.add(o.key);
      if (!p) this.peers.set(o.key, p = { ghost: null, note: null, look: null, drawn: null, face: null, side: null, since: now, open: false, behind: null, cut: false, at: null, size: 1 });
      if (note === p.note) continue;
      p.note = note;
      const look = readMenu(note);
      if (!!look !== p.open) { p.open = !!look; p.since = now; }
      // The old look stays until it is folded up.
      if (look) p.look = look;
    }
    for (const [key, p] of this.peers) { if (!here.has(key)) this.drop(key); else if (!p.open && now - p.since >= SHUT) this.drop(key); }
  }

  private place(key: string, look: Look, body: { pos: V3; size: number }, p: Peer, dt: number): { pos: V3; rot: Quat } | null {
    const h = look.hold, size = p.size = body.size;
    if ("pos" in h) {
      // Nobody gets to put a menu far away from their own body.
      if (length(sub(h.pos, body.pos)) > LEASH * size) return null;
      const to = { pos: h.pos, rot: lookAlong(h.dir) }, k = p.at && length(sub(p.at.pos, h.pos)) < 3 * size ? 1 - Math.exp(-dt * 6) : 1;
      return p.at = k === 1 ? to : { pos: add(p.at!.pos, times(sub(to.pos, p.at!.pos), k)), rot: toward(p.at!.rot, to.rot, k) };
    }
    const hand = this.world.grasp(key, h.side);
    if (!hand) return null;
    if (h.face) {
      const up = add(hand.pos, [0, H * (SIZES[look.size] ?? SIZES[1]) * size * 0.42, 0]), to = sub(body.pos, up), pos = add(up, times(to, (0.06 * size) / (length(to) || 1)));
      return p.at = { pos, rot: lookAlong(sub(pos, body.pos)) };
    }
    return p.at = { pos: add(hand.pos, times(rotate(hand.rot, [h.side === "left" ? 0.06 : -0.06, 0, 0.06]), size)), rot: qmul(hand.rot, MENU_ROTATION[h.side]) };
  }

  private put(p: Peer, at: { pos: V3; rot: Quat }, eye: V3, now: number) {
    const ghost = p.ghost!, hold = p.drawn!.hold, t = Math.min(1, (now - p.since) / (p.open ? OPEN : SHUT)), grow = this.s.motion ? (p.open ? 0.3 + 0.7 * smooth(t) : 1 - t * t) : 1;
    const scale = Math.max(1e-6, SIZES[ghost.s.size] * p.size * ("pos" in hold ? hold.grow : 1) * grow), depth = ghost.depth;
    if (p.face && !p.face.alive || p.side && !p.side.alive) { p.face?.destroy(); p.side?.destroy(); p.face = p.side = null; p.behind = null; p.cut = true; }
    p.side ??= new Layer("LibPastePeerSides", 2, 3020);
    p.face ??= new Layer("LibPastePeerMenu", 3, 3021);
    const spot = times(rotate(conj(at.rot), sub(eye, at.pos)), 1 / scale), behind = spot[2] > 0;
    if (behind !== p.behind) { p.behind = behind; p.face.upload(behind ? ghost.back : ghost.front); }
    if (depth) { const turned = ghost.slab.look(spot); if (p.cut) p.side.upload(ghost.slab); else if (turned) p.side.reorder(ghost.slab); p.cut = false; }
    p.side.visible = depth > 0;
    p.face.visible = !behind || spot[2] >= depth;
    for (const l of [p.side, p.face]) { l.tf.position = l === p.face && behind ? add(at.pos, rotate(at.rot, [0, 0, depth * scale])) : at.pos; l.tf.rotation = at.rot; l.tf.scale = scale; }
  }
}

