import { extent, mark, piece, Pile, table, VIEWS, type Look } from "./boardart.ts";
import { chess, inCheck, KING, legal, lineOf, pack, tictac, unpack, type Grid, type Position, type Rules } from "./chess.ts";
import { fit } from "./font.ts";
import { log } from "./il2.ts";
import { add, conj, length, qmul, rotate, steady, sub, times, type Quat, type V3 } from "./math.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import type { Player, Side, World } from "./world.ts";

export type Kind = "c" | "t";
export const NAMES: Record<Kind, string> = { c: "Chess", t: "Tic Tac Toe" };
const RULES: Record<Kind, Rules> = { c: chess, t: tictac }, CELLS: Record<Kind, number> = { c: 8, t: 3 };
/** Meters from one side to the other. */
const WIDE: Record<Kind, number[]> = { c: [0.55, 0.8, 1.15], t: [0.32, 0.46, 0.66] };

/** The name of the note that carries a game. Everyone in the room can read it and anyone could write a fake one so every move gets checked. */
export const GAME = "LibPaste Game";
export interface HostNote { kind: Kind; no: number; pos: V3; yaw: number; size: number; guest: number; moves: string }
export interface GuestNote { host: number; kind: Kind; no: number; moves: string }
export const hostNote = (n: HostNote) => `h|${n.kind}|${n.no}|${n.pos.map(v => Math.round(v * 100)).join(",")},${n.yaw},${n.size}|${n.guest}|${n.moves}`;
export const guestNote = (n: GuestNote) => `g|${n.kind}|${n.no}|${n.host}|${n.moves}`;
export function readHost(text: string | null): HostNote | null {
  const m = /^h\|([ct])\|(\d{1,2})\|(-?\d{1,6}),(-?\d{1,6}),(-?\d{1,6}),(\d{1,3}),([0-2])\|(\d{1,7})\|([\w-]{0,600})$/.exec(text ?? "");
  return m && { kind: m[1] as Kind, no: +m[2], pos: [+m[3] / 100, +m[4] / 100, +m[5] / 100], yaw: +m[6] % 360, size: +m[7], guest: +m[8], moves: m[9] };
}
export function readGuest(text: string | null): GuestNote | null { const m = /^g\|([ct])\|(\d{1,2})\|(\d{1,7})\|([\w-]{0,600})$/.exec(text ?? ""); return m && { kind: m[1] as Kind, no: +m[2], host: +m[3], moves: m[4] }; }

/** A game and everything that happened in it. */
export class Match {
  readonly rules: Rules;
  pos: any; moves = "";
  over: ReturnType<Rules["over"]> = null;
  /** The king that is in danger or minus 1. */
  check = -1;
  constructor(readonly kind: Kind, readonly no: number) { this.rules = RULES[kind]; this.pos = this.rules.start(); }
  get turn(): 0 | 1 { return this.rules.turn(this.pos); }
  get count() { return this.moves.length / this.rules.stride; }
  get last() { return this.moves.slice(-this.rules.stride); }
  play(move: string): boolean {
    const next = this.over || this.count >= this.rules.max ? null : this.rules.play(this.pos, move);
    if (!next) return false;
    this.pos = next; this.moves += move;
    if (this.kind === "c") this.check = inCheck(next) ? next.board.indexOf(next.side * KING) : -1;
    this.over = this.rules.over(next) ?? (this.count >= this.rules.max ? { winner: null, why: "TOO LONG" } : null);
    return true;
  }
  /** Takes what someone else has when it is this game and only a bit further. False when something in there is not allowed. */
  follow(moves: string): boolean {
    if (moves.length <= this.moves.length) return true;
    if (!moves.startsWith(this.moves)) return false;
    while (this.moves.length < moves.length) if (!this.play(moves.slice(this.moves.length, this.moves.length + this.rules.stride))) return false;
    return true;
  }
}

// ---- how it looks ---

const INK = hex("#ffffff"), DARK = hex("#1b1a22"), GOOD = hex("#4ade80"), BAD = hex("#ff5470"), GOLD = hex("#ffd34d");
function lookOf(s: Settings): Look {
  const name = themeOf(s), c = palette(name, 1), solid = (v: Rgba): Rgba => [v[0], v[1], v[2], 1], key = s.boardLook ? `${name} ${c.edge.map(v => Math.round(v * 20))}` : "wood";
  return s.boardLook
    ? { key, light: solid(mix(c.edge, INK, 0.62)), dark: solid(mix(c.edge2, DARK, 0.48)), frame: solid(mix(c.panel, INK, 0.05)), line: solid(c.edge), inks: { white: [hex("#f4f1fa"), solid(c.edge)], black: [solid(mix(c.panel, INK, 0.13)), solid(c.edge)] }, marks: [solid(c.edge), solid(c.edge2)] }
    : { key, light: hex("#efd9b2"), dark: hex("#a56a3d"), frame: hex("#5b3420"), line: hex("#d9a860"), inks: { white: [hex("#f3e6cb"), hex("#c98f3c")], black: [hex("#3b2a26"), hex("#c98f3c")] }, marks: [hex("#e4572e"), hex("#2e86c9")] };
}

interface Slide { cell: number; from: V3; at: number }
const SLIDE = 260;
/** What the board shows besides its pieces. */
interface Extras { hover: number; goals: number[]; held: { cell: number; at: V3 } | null; near: string; far: string; shine: boolean }

/** One board in the world. */
export class Table {
  private board = new Layer("LibPasteBoard", -14, 2930);
  private marks = new Layer("LibPasteBoard", -13, 2931);
  private set = new Layer("LibPasteBoard", -12, 2932);
  private lone = new Layer("LibPasteBoard", -11, 2933);
  private pile = new Pile();
  private one = new Pile();
  private flat = new Mesh2D();
  /** All pieces that stand still and where the points of each one start. */
  private men = new Pile();
  private starts = new Map<number, number>();
  private under = 0;
  private orderAt = 0;
  private drawn = { board: "", marks: "", set: "", order: "", lone: "" };
  private slide: Slide | null = null;
  readonly unit: number;
  readonly rot: Quat;
  /** The middle of the top. */
  readonly top: V3;

  /** yaw is where the one who put it down looks. */
  constructor(readonly kind: Kind, readonly pos: V3, readonly yaw: number, readonly size: number) {
    const e = extent(CELLS[kind]), a = (yaw * Math.PI) / 360;
    this.unit = WIDE[kind][size] / (e.x * 2);
    this.rot = [0, Math.sin(a), 0, Math.cos(a)];
    this.top = add(pos, [0, e.y * this.unit + 0.004, 0]);
  }
  get alive() { return this.layers.every(l => l.alive); }
  private get layers() { return [this.board, this.marks, this.set, this.lone]; }
  destroy() { for (const l of this.layers) l.destroy(); }

  /** Side 1 sits at the other end when the one who put it down starts second. */
  private facing(turned: boolean): Quat { return turned ? qmul(this.rot, [0, 1, 0, 0]) : this.rot; }
  /** A spot in the world as squares from the middle. */
  local(at: V3, turned: boolean): V3 { return times(rotate(conj(this.facing(turned)), sub(at, this.top)), 1 / this.unit); }
  /** The field under a spot. Minus 1 when it is not above the board. */
  cell(p: V3): number { const n = CELLS[this.kind], x = Math.floor(p[0] + n / 2), z = Math.floor(p[2] + n / 2); return x < 0 || z < 0 || x >= n || z >= n || p[1] < -0.7 || p[1] > 3.4 ? -1 : z * n + x; }
  middle(cell: number): V3 { const n = CELLS[this.kind]; return [(cell % n) - n / 2 + 0.5, 0, Math.floor(cell / n) - n / 2 + 0.5]; }

  /** A move of someone else slides over. from is where it was let go when you moved it yourself. */
  moved(m: Match, now: number, from?: V3) {
    if (m.kind === "c") { const s = unpack(m.last); this.slide = { cell: s.to, from: from ?? this.middle(s.from), at: now }; }
    else { const c = +m.last, p = this.middle(c); this.slide = { cell: c, from: from ?? [p[0], 1.4, p[2]], at: now }; }
  }

  draw(m: Match, s: Settings, turned: boolean, eye: V3, x: Extras, now: number) {
    const look = lookOf(s), n = CELLS[this.kind], rot = this.facing(turned), e = this.local(eye, turned), show = (l: Layer) => { l.tf.position = this.top; l.tf.rotation = rot; l.tf.scale = this.unit; l.visible = true; };
    if (this.slide && now - this.slide.at >= SLIDE) this.slide = null;
    const plate = `${look.key} ${x.near} ${x.far} ${x.shine}`;
    if (plate !== this.drawn.board) { this.drawn.board = plate; this.board.upload(this.plate(look, n, x)); show(this.board); }

    const last = m.moves ? (this.kind === "c" ? unpack(m.last) : null) : null, line = this.kind === "t" ? lineOf(m.pos as Grid) : null, king = m.check;
    const spots = [m.moves, x.hover, x.goals.join(), king, line?.join(), look.key].join("|");
    if (spots !== this.drawn.marks) {
      this.drawn.marks = spots;
      const p = this.pile.clear(), on = (c: number, ink: Rgba) => { const at = this.middle(c); p.flat(at[0], at[2], 1, 1, 0.004, ink); };
      if (last) { on(last.from, fade(GOLD, 0.3)); on(last.to, fade(GOLD, 0.42)); }
      if (king >= 0) { const at = this.middle(king); on(king, fade(BAD, 0.5)); p.spot(at[0], at[2], 0.5, 0.005, fade(BAD, 0.8), 0.2); }
      for (const c of line ?? []) on(c, fade(GOOD, 0.55));
      for (const c of x.goals) { const at = this.middle(c), full = this.kind === "c" && (m.pos as Position).board[c] !== 0; if (full) on(c, fade(BAD, 0.42)); else p.spot(at[0], at[2], 0.17, 0.006, fade(GOOD, 0.9), 1); }
      if (x.hover >= 0) on(x.hover, fade(INK, 0.55));
      if (p.count) this.marks.upload(p);
      show(this.marks); this.marks.visible = p.count > 0;
    }
    this.pieces(m, look, e, x, show, now);
  }

  private model(m: Match, cell: number, look: Look) {
    if (this.kind === "c") return piece((m.pos as Position).board[cell], look.inks, look.key);
    const v = (m.pos as Grid)[cell]; return mark(v, look.marks[v - 1], look.key);
  }

  /** Far pieces first because nothing hides what is behind it. It only gets built again when that order changes. */
  private pieces(m: Match, look: Look, e: V3, x: Extras, show: (l: Layer) => void, now: number) {
    const field = (this.kind === "c" ? (m.pos as Position).board : m.pos) as ArrayLike<number>, away = x.held?.cell ?? this.slide?.cell ?? -1, all: { cell: number; far: number; view: number }[] = [];
    const viewOf = (c: V3) => (Math.round((Math.atan2(e[0] - c[0], e[2] - c[2]) / (Math.PI * 2)) * VIEWS) + VIEWS) % VIEWS;
    for (let i = 0; i < field.length; i++) if (field[i] && i !== away) { const c = this.middle(i); all.push({ cell: i, far: (c[0] - e[0]) ** 2 + (c[2] - e[2]) ** 2, view: viewOf(c) }); }
    all.sort((a, b) => b.far - a.far);
    // The points stay while nobody moves a piece. Walking around only changes the order.
    const key = `${look.key} ${m.no} ${m.moves} ${away}`, order = all.map(a => a.cell * VIEWS + a.view).join(), p = this.men, fresh = key !== this.drawn.set;
    if (fresh || (order !== this.drawn.order && now - this.orderAt >= 50)) {
      if (fresh) {
        this.starts.clear(); p.clear();
        for (const a of all) { const c = this.middle(a.cell); p.spot(c[0] + 0.05, c[2] + 0.05, 0.47, 0.007, [0, 0, 0, 0.4]); }
        this.under = p.indices;
        for (const a of all) { const c = this.middle(a.cell); this.starts.set(a.cell, p.body(this.model(m, a.cell, look), c[0], 0.008, c[2])); }
      }
      p.indices = this.under;
      for (const a of all) p.order(this.model(m, a.cell, look).view(a.view), this.starts.get(a.cell)!);
      if (p.count) { if (fresh) this.set.upload(p); else this.set.reorder(p); }
      this.drawn.set = key; this.drawn.order = order; this.orderAt = now;
      show(this.set); this.set.visible = p.count > 0;
    }
    if (away < 0 || !field[away]) { this.lone.visible = false; this.drawn.lone = ""; return; }
    const goal = this.middle(away), t = this.slide && !x.held ? Math.min(1, (now - this.slide.at) / SLIDE) : 1, ease = t * t * (3 - 2 * t), from = this.slide?.from ?? goal;
    const at: V3 = x.held ? x.held.at : [from[0] + (goal[0] - from[0]) * ease, from[1] + (goal[1] - from[1]) * ease + Math.sin(Math.PI * ease) * (this.kind === "c" ? 0.7 : 0), from[2] + (goal[2] - from[2]) * ease], view = viewOf(at), lone = `${key} ${view}`;
    show(this.lone);
    this.lone.tf.position = add(this.top, rotate(this.lone.tf.rotation, times([at[0], at[1] + 0.01, at[2]], this.unit)));
    if (lone !== this.drawn.lone) { this.drawn.lone = lone; this.one.clear().add(this.model(m, away, look), view, 0, 0, 0); this.lone.upload(this.one); }
  }

  private plate(look: Look, n: number, x: Extras): Pile {
    const p = table(n, look), e = extent(n), k = n > 3 ? 0.052 : 0.026, z = (n / 2 + e.z) / 2 + 0.02, bright = look.line, m = this.flat, half = n / 2;
    for (const turned of [false, true]) {
      const text = turned ? x.far : x.near; m.clear();
      m.text(text, -half / k + 1, n > 3 ? -2.5 : 0, 1, x.shine && !turned ? GOLD : INK, "left", (half * 2) / k - 48); m.text("LIBPASTE", half / k - 1, n > 3 ? -2.5 : 0, 1, bright, "right");
      p.lay(m, 0, turned ? z : -z, 0.004, k, turned);
      if (n > 3) { m.clear(); for (let i = 0; i < 8; i++) m.text("ABCDEFGH"[turned ? 7 - i : i], (i - 3.5) / 0.024, 0, 1, fade(bright, 0.8)); p.lay(m, 0, (turned ? 1 : -1) * (half + 0.19), 0.004, 0.024, turned); }
    }
    return p;
  }
}

// ---- the games you see ---

/** What stands on a side where nobody sits. */
const OPEN = ["GRAB HERE TO JOIN", "FREE"];
const FRIEND = 0, TICK = 200, REACH = 15, SEEN = 2, GRACE = 6000, FAR = 4.5, FLAT = 0.03;
interface Mine { match: Match; table: Table; role: "host" | "guest"; /** The other one. Null while nobody sits there. */ foe: { key: string; actor: number; name: string } | null; bot: boolean; /** Guest only. */ host: number; sure: boolean; lostAt: number; thinking: Generator<void, string> | null; thinkAt: number }
interface Other { match: Match; table: Table; note: HostNote; text: string; name: string; actor: number }

/** Board games on any flat spot. Nobody can bump into them and they never move you. */
export class Games {
  mine: Mine | null = null;
  /** Boards of other people by player. */
  readonly others = new Map<string, Other>();
  /** The line while you look for a spot. */
  beam: { from: V3; to: V3 } | null = null;
  private placing: { kind: Kind; ready: boolean; until: number } | null = null;
  private ghost: Layer | null = null;
  private ghostGood: boolean | null = null;
  private aim: V3 | null = null;
  private no = Math.floor(Math.random() * 90);
  private hands: Record<Side, { grip: boolean; cell: number; from: string }> = { left: { grip: true, cell: -1, from: "" }, right: { grip: true, cell: -1, from: "" } };
  private pollAt = 0;
  private last = 0;
  private room: string | null = null;
  private bad = new Map<string, string>();

  constructor(private s: Settings, private world: World, private tell: (text: string, good: boolean) => void, private online: () => boolean) {}

  // ---- what the menu needs ---

  get active(): Kind | null { return this.mine?.match.kind ?? null; }
  get looking() { return !!this.placing; }
  /** True while this hand is above a board so nothing else should happen when it grabs. */
  using(side: Side): boolean {
    if (this.placing || this.hands[side].cell >= 0) return true;
    if (!this.mine && !this.others.size) return false;
    const at = this.world.ball(side), over = (t: Table) => t.cell(t.local(at, false)) >= 0;
    return (!!this.mine && over(this.mine.table)) || [...this.others.values()].some(o => over(o.table));
  }
  get status(): string {
    const m = this.mine;
    if (this.placing) return "Placing";
    if (!m) return this.others.size ? "Join one" : "None";
    return m.match.over ? "Over" : m.role === "host" && !m.foe && !m.bot ? "Waiting" : m.match.turn === this.side(m) ? "Your turn" : "Their turn";
  }
  place(kind: Kind, now: number) { this.placing = { kind, ready: false, until: now + 60000 }; this.aim = null; }
  /** Takes your board away or leaves the one of someone else. */
  leave() { this.placing = null; this.clear(); }
  again(now: number): boolean { const m = this.mine; if (!m || m.role !== "host") return false; this.fresh(m, now); return true; }

  private side(m: Mine): 0 | 1 { return ((m.match.no % 2) ^ (m.role === "guest" ? 1 : 0)) as 0 | 1; }
  private next() { return (this.no = (this.no + 1) % 100); }
  private clear() { this.mine?.table.destroy(); this.mine = null; for (const h of [this.hands.left, this.hands.right]) h.cell = -1; }
  private fresh(m: Mine, now: number) { m.match = new Match(m.match.kind, this.next()); m.thinking = null; m.thinkAt = now + 700; this.hands.left.cell = this.hands.right.cell = -1; }

  /** Whoever starts it alone gets asked first which side comes first so this is even at the start. */
  private put(kind: Kind, pos: V3, yaw: number) {
    this.clear();
    if (this.next() % 2) this.next();
    const s = this.s, bot = s.gameFoe !== FRIEND;
    this.mine = { match: new Match(kind, this.no), table: new Table(kind, pos, yaw, s.boardSize), role: "host", foe: null, bot, host: 0, sure: true, lostAt: 0, thinking: null, thinkAt: 0 };
    log(`${NAMES[kind]} board is down`);
    if (!bot) this.tell(!this.world.room() ? "Join a room so a friend can play" : this.online() ? "A friend can grab the other side now" : "Friends can only join in private rooms", this.online());
  }

  /** The small text that the room gets. */
  note(): string | null {
    const m = this.mine;
    if (!m || m.bot) return null;
    const { match, table: t } = m;
    return m.role === "guest" ? guestNote({ kind: match.kind, no: match.no, host: m.host, moves: match.moves }) : hostNote({ kind: match.kind, no: match.no, pos: t.pos, yaw: t.yaw, size: t.size, guest: m.foe?.actor ?? 0, moves: match.moves });
  }

  stop() { this.leave(); for (const o of this.others.values()) o.table.destroy(); this.others.clear(); this.ghost?.destroy(); this.ghost = null; this.beam = null; }

  /** busy is true while the menu or the wheel needs your hands. */
  frame(now: number, players: Player[], room: string | null, busy: boolean) {
    const { world } = this, head = world.head(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.beam = null;
    if (room !== this.room) {
      // A board that a friend could see belongs to that room. One against the bot stays.
      this.room = room;
      for (const o of this.others.values()) o.table.destroy(); this.others.clear(); this.bad.clear();
      if (this.mine && !this.mine.bot) { if (this.mine.role === "guest" || this.mine.foe) this.clear(); }
    }
    if (!head) return;
    if (this.placing) this.find(now, dt, head.pos, busy); else if (this.ghost) this.ghost.visible = false;
    if (now >= this.pollAt) { this.pollAt = now + TICK; this.poll(now, players, head.pos); }
    this.bot(now);
    this.touch(now, busy || !!this.placing);
    this.show(now, head.pos);
  }

  // ---- finding a flat spot ---

  private find(now: number, dt: number, eye: V3, busy: boolean) {
    const { world, s } = this, p = this.placing!, side: Side = s.rightHand ? "left" : "right", hand = world.hand(side), press = world.squeeze(side), size = world.scale();
    if (now > p.until) { this.placing = null; return; }
    if (!p.ready) { p.ready = !busy && press.trigger < 0.2 && press.grip < 0.2; if (busy) return; }
    if (press.grip > 0.7 && p.ready) { this.placing = null; this.tell("Never mind", false); return; }
    const aim = (this.aim = steady(this.aim, rotate(hand.rot, [0, 0, 1]), dt)), from = add(hand.pos, times(aim, 0.07 * size)), far = world.wall(from, aim, FAR * size), hit = far !== null && far < FAR * size - 0.01;
    this.beam = { from, to: add(from, times(aim, Math.min(far ?? 2, FAR * size))) };
    if (this.ghost && !this.ghost.alive) { this.ghost.destroy(); this.ghost = null; }
    if (!hit) { if (this.ghost) this.ghost.visible = false; return; }
    const spot = this.beam.to, away = sub(spot, eye), yaw = (Math.round((Math.atan2(away[0], away[2]) * 180) / Math.PI) + 360) % 360, a = (yaw * Math.PI) / 360, rot: Quat = [0, Math.sin(a), 0, Math.cos(a)], n = CELLS[p.kind], e = extent(n), unit = WIDE[p.kind][s.boardSize] / (e.x * 2), high = this.level(spot, rot, e.x * unit, e.z * unit);
    if (!this.ghost) { this.ghost = new Layer("LibPasteGhost2", -10, 2934); this.ghostGood = null; }
    const good = high !== null;
    if (good !== this.ghostGood) { this.ghostGood = good; const g = new Pile(), ink = good ? GOOD : BAD; g.flat(0, 0, 2, 2, 0, fade(ink, 0.35)); for (const q of [-0.97, 0.97]) { g.flat(q, 0, 0.06, 2, 0.001, ink); g.flat(0, q, 2, 0.06, 0.001, ink); } g.flat(0, -0.8, 0.5, 0.1, 0.002, ink); this.ghost.upload(g); }
    this.ghost.tf.position = [spot[0], (high ?? spot[1]) + 0.012, spot[2]]; this.ghost.tf.rotation = rot; this.ghost.tf.scale = e.x * unit; this.ghost.visible = true;
    if (press.trigger < 0.55 || !p.ready) return;
    p.ready = false;
    if (!good) { this.tell("That spot is not flat or too small", false); return; }
    this.placing = null; this.ghost.visible = false;
    if (s.haptics) world.buzz(side);
    if (s.sound) world.click(3, side);
    this.put(p.kind, [spot[0], high!, spot[2]], yaw);
  }

  /** The height of the ground when all of it is flat. Null when something sticks out or a corner hangs in the air. */
  private level(spot: V3, rot: Quat, x: number, z: number): number | null {
    const up = 0.22, down: V3 = [0, -1, 0]; let low = 1e9, high = -1e9;
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const far = this.world.wall(add(add(spot, [0, up, 0]), rotate(rot, [u * x * 0.86, 0, v * z * 0.86])), down, 0.5);
      if (far === null || far > 0.49 || far < 0.02) return null;
      const y = spot[1] + up - far; low = Math.min(low, y); high = Math.max(high, y);
    }
    return high - low <= FLAT ? high : null;
  }

  // ---- your hands ---

  private touch(now: number, busy: boolean) {
    const { world, s } = this;
    if (!this.mine && !this.others.size) { this.hands.left.grip = this.hands.right.grip = true; return; }
    for (const side of ["left", "right"] as Side[]) {
      const h = this.hands[side], grip = world.squeeze(side).grip, was = h.grip, down = grip > (was ? 0.35 : 0.6);
      h.grip = down;
      if (h.cell >= 0 && (!down || busy)) { this.release(side, now); continue; }
      if (busy || !down || was || h.cell >= 0) continue;
      const at = world.ball(side), m = this.mine;
      if (m) {
        const p = m.table.local(at, m.match.no % 2 === 1), cell = m.table.cell(p);
        if (cell < 0) continue;
        if (m.match.over) { if (m.role === "host") this.fresh(m, now); else this.tell("Your friend starts the next one", false); continue; }
        if (this.waits(m) || m.match.turn !== this.side(m)) { this.tell(m.role === "guest" && !m.sure ? "Wait for your friend" : "Not your turn", false); continue; }
        if (m.match.kind === "t") { if (m.match.play(`${cell}`)) { m.table.moved(m.match, now, [p[0], Math.max(0, p[1]), p[2]]); this.done(m, now, side); } continue; }
        const pos = m.match.pos as Position, pick = this.nearest(m, p, pos);
        if (pick < 0) continue;
        h.cell = pick; h.from = m.match.moves;
        if (s.haptics) world.buzz(side);
        if (s.sound) world.click(1, side);
        continue;
      }
      for (const [key, o] of this.others) if (!o.note.guest && o.table.cell(o.table.local(at, o.match.no % 2 === 1)) >= 0) { this.join(key, now); if (s.haptics) world.buzz(side); break; }
    }
  }

  /** Your own piece that is closest to the hand. */
  private nearest(m: Mine, p: V3, pos: Position): number { let best = -1, far = 0.85; for (let i = 0; i < 64; i++) { if (pos.board[i] * pos.side <= 0) continue; const c = m.table.middle(i), d = Math.hypot(c[0] - p[0], c[2] - p[2]); if (d < far) { far = d; best = i; } } return best; }

  private release(side: Side, now: number) {
    const h = this.hands[side], m = this.mine, cell = h.cell; h.cell = -1;
    if (!m || m.match.kind !== "c" || m.match.moves !== h.from) return;
    const p = m.table.local(this.world.ball(side), m.match.no % 2 === 1), to = m.table.cell(p), at: V3 = [p[0], Math.max(0, p[1] - 0.6), p[2]];
    if (to === cell || to < 0) return;
    if (!m.match.play(pack(cell, to))) { this.tell(m.match.check >= 0 ? "Your king is in check" : "That move is not allowed", false); return; }
    m.table.moved(m.match, now, at);
    this.done(m, now, side);
  }

  private done(m: Mine, now: number, side: Side) {
    if (this.s.haptics) this.world.buzz(side);
    if (this.s.sound) this.world.click(0, side);
    m.thinkAt = now + 500;
    this.finish(m);
  }
  private finish(m: Mine) { const o = m.match.over; if (o) this.tell(`${o.winner === null ? `Draw because of ${o.why.toLowerCase()}` : o.winner === this.side(m) ? "You win" : "You lose"}${m.role === "host" ? ". Grab the board to play again" : ""}`, o.winner === this.side(m)); }

  /** True while nobody may move. */
  private waits(m: Mine) { return m.role === "guest" && !m.sure; }

  // ---- the bot ---

  private bot(now: number) {
    const m = this.mine;
    if (!m?.bot || m.match.over || m.match.turn === this.side(m) || now < m.thinkAt) return;
    m.thinking ??= m.match.rules.think(m.match.pos, this.s.gameFoe - 1);
    // Only a small part per frame so your FPS stay.
    for (const end = Date.now() + 1.5; ; ) {
      const step = m.thinking.next();
      if (step.done) { m.thinking = null; if (m.match.play(step.value)) { m.table.moved(m.match, now); if (this.s.sound) this.world.click(1, "right"); this.finish(m); } return; }
      if (Date.now() >= end) return;
    }
  }

  // ---- other people ---

  private join(key: string, now: number) {
    const o = this.others.get(key)!;
    if (!this.online()) { this.tell("You can only join in private rooms", false); return; }
    // The board changes hands so nothing blinks.
    this.others.delete(key);
    this.mine = { match: o.match, table: o.table, role: "guest", foe: { key, actor: o.actor, name: o.name }, bot: false, host: o.actor, sure: false, lostAt: now, thinking: null, thinkAt: 0 };
    this.tell("You are in", true);
  }

  private poll(now: number, players: Player[], eye: V3) {
    const { world, s, mine: m } = this, me = m && !m.bot ? world.actor("me") : null, notes = new Map<string, string>();
    if (this.room && (s.boardOthers || (m && !m.bot))) for (const p of players) if (!p.local) { const t = world.note(p.key, GAME); if (t) notes.set(p.key, t); }
    if (m && !m.bot && m.role === "host" && me) this.host(m, now, players, notes, me);
    else if (m?.role === "guest") this.guest(m, now, notes.get(m.foe!.key) ?? null, me);
    for (const [key, o] of this.others) if (!notes.has(key) || !s.boardOthers || length(sub(o.table.pos, eye)) > REACH * 1.2 || !o.table.alive) { o.table.destroy(); this.others.delete(key); }
    if (!s.boardOthers) return;
    for (const p of players) {
      const text = notes.get(p.key), old = this.others.get(p.key);
      if (!text || (m?.role === "guest" && m.foe!.key === p.key) || this.bad.get(p.key) === text) continue;
      if (old) old.name = p.name;
      if (old?.text === text) continue;
      const note = readHost(text), actor = note ? world.actor(p.key) : null;
      if (!note || !actor || length(sub(note.pos, eye)) > REACH || (!old && this.others.size >= SEEN)) { if (old) { old.table.destroy(); this.others.delete(p.key); } continue; }
      const same = old && old.note.kind === note.kind && old.note.size === note.size && old.note.yaw === note.yaw && length(sub(old.note.pos, note.pos)) < 0.001, table = same ? old.table : new Table(note.kind, note.pos, note.yaw, note.size);
      if (old && !same) old.table.destroy();
      const goes = same && old.match.no === note.no && note.moves.startsWith(old.match.moves), match = goes ? old.match : new Match(note.kind, note.no), before = match.moves.length;
      if (!match.follow(note.moves)) { table.destroy(); this.others.delete(p.key); this.bad.set(p.key, text); continue; }
      if (goes && match.moves.length > before) table.moved(match, now);
      this.others.set(p.key, { match, table, note, text, name: p.name, actor });
    }
  }

  private host(m: Mine, now: number, players: Player[], notes: Map<string, string>, me: number) {
    const fits = (key: string) => { const g = readGuest(notes.get(key) ?? null); return g && g.host === me && g.kind === m.match.kind ? g : null; };
    if (!m.foe) {
      for (const p of players) {
        const g = p.local ? null : fits(p.key), actor = g && g.no === m.match.no ? this.world.actor(p.key) : null;
        if (!actor) continue;
        m.foe = { key: p.key, actor, name: p.name }; m.lostAt = 0;
        this.tell(`${p.name} plays with you`, true);
        break;
      }
      return;
    }
    const g = fits(m.foe.key), name = players.find(p => p.key === m.foe!.key)?.name; if (name) m.foe.name = name;
    if (!g) { m.lostAt ||= now; if (now - m.lostAt > GRACE) { this.tell(`${m.foe.name} left the game`, false); m.foe = null; m.lostAt = 0; this.fresh(m, now); } return; }
    m.lostAt = 0;
    if (g.no === m.match.no) this.hear(m, g.moves, now);
  }

  private guest(m: Mine, now: number, text: string | null, me: number | null) {
    const h = readHost(text);
    if (!h || h.kind !== m.match.kind) { m.lostAt ||= now; if (now - m.lostAt > GRACE) { this.tell("The board is gone", false); this.clear(); } return; }
    if (h.guest && h.guest !== me) { this.tell("Someone else was faster", false); this.clear(); return; }
    if (!h.guest) { m.lostAt ||= now; if (m.sure || now - m.lostAt > GRACE) { this.tell("Your friend did not answer", false); this.clear(); } return; }
    m.sure = true; m.lostAt = 0;
    // A new number is a new game with the same friend and the other side.
    if (h.no !== m.match.no) { m.match = new Match(h.kind, h.no); this.hands.left.cell = this.hands.right.cell = -1; }
    this.hear(m, h.moves, now);
  }

  /** Only one new move at a time and only when it is their turn. */
  private hear(m: Mine, moves: string, now: number) {
    const { match } = m, step = match.rules.stride;
    if (moves.length !== match.moves.length + step || !moves.startsWith(match.moves) || match.turn === this.side(m)) return;
    if (!match.play(moves.slice(-step))) return;
    m.table.moved(match, now);
    const side: Side = this.s.rightHand ? "left" : "right";
    if (this.s.sound) this.world.click(1, side);
    if (this.s.haptics) this.world.buzz(side);
    this.finish(m);
  }

  // ---- drawing ---

  private texts(match: Match, side: 0 | 1 | null, names: [string, string]): [string, string] {
    const o = match.over, check = match.check >= 0 && !o, one = (at: 0 | 1) => (o ? (o.winner === null ? "DRAW" : o.winner === at ? "WINNER" : "LOST") : match.turn === at ? (check ? "CHECK" : "TURN") : "");
    return [0, 1].map(at => (at === side ? (o ? (o.winner === null ? "DRAW" : `${o.winner === at ? "YOU WIN" : "YOU LOSE"}${match.kind === "c" ? ` ${o.why}` : ""}`) : match.turn === at ? (check ? "CHECK YOUR TURN" : "YOUR TURN") : "THEIR TURN") : OPEN.includes(names[at]) ? names[at] : `${fit(names[at].toUpperCase(), 1, 66)} ${one(at as 0 | 1)}`.trim())) as [string, string];
  }

  private show(now: number, eye: V3) {
    const { s, world } = this, m = this.mine;
    if (m) {
      if (!m.table.alive) { const t = m.table; t.destroy(); m.table = new Table(t.kind, t.pos, t.yaw, t.size); }
      const { match } = m, side = this.side(m), foe = m.bot ? "BOT" : m.foe?.name ?? OPEN[0], turned = match.no % 2 === 1, free = !match.over && match.turn === side && !this.waits(m), hand = (["left", "right"] as Side[]).find(h => this.hands[h].cell >= 0);
      let hover = -1, held: Extras["held"] = null, goals: number[] = [];
      if (hand) {
        const cell = this.hands[hand].cell, p = m.table.local(world.ball(hand), turned);
        if (this.hands[hand].from !== match.moves) this.hands[hand].cell = -1;
        else { held = { cell, at: [p[0], Math.max(0.05, p[1] - 0.6), p[2]] }; goals = this.goals(match, cell); hover = m.table.cell(p); }
      } else if (free) for (const h of ["right", "left"] as Side[]) {
        const p = m.table.local(world.ball(h), turned), cell = m.table.cell(p);
        if (cell < 0 || p[1] > 2.4) continue;
        const c = match.kind === "c" ? this.nearest(m, p, match.pos) : match.pos[cell] ? -1 : cell;
        if (c >= 0) { hover = c; break; }
      }
      const [a, b] = this.texts(match, side, side ? [foe, ""] : ["", foe]);
      m.table.draw(match, s, turned, eye, { hover, goals, held, near: a, far: b, shine: free && side === 0 }, now);
    }
    for (const o of this.others.values()) {
      const first = o.match.no % 2, join = o.note.guest ? "PLAYER 2" : m ? OPEN[1] : OPEN[0], [near, far] = this.texts(o.match, null, first ? [join, o.name] : [o.name, join]);
      o.table.draw(o.match, s, first === 1, eye, { hover: -1, goals: [], held: null, near, far, shine: false }, now);
    }
  }

  private hint = { key: "", cells: [] as number[] };
  private goals(match: Match, cell: number) { const key = `${match.moves} ${cell}`; if (key !== this.hint.key) this.hint = { key, cells: legal(match.pos, cell).map(m => m.to) }; return this.hint.cells; }
}
