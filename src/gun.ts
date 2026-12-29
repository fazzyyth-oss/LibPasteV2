import type { Beam } from "./fx.ts";
import { textWidth } from "./font.ts";
import type { Kind } from "./marks.ts";
import { LOW_HZ, verdict, watched, type Checker, type Mood, type Report } from "./checker.ts";
import { add, length, lookAlong, rotate, steady, sub, times, type V3 } from "./math.ts";
import { fade, hex, Mesh2D, mix, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { PLATFORM, platformText } from "./tags.ts";
import { palette, type Palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import type { Player, Pose, Side, World } from "./world.ts";

const WHITE = hex("#ffffff"), GOOD = hex("#7dffa0"), OKAY = hex("#ffd35c"), BAD = hex("#ff6b6b");
const INK: Record<Kind, Rgba> = { ok: GOOD, maybe: OKAY, menu: BAD, unknown: hex("#b9b3c9") };
const MOOD: Record<Mood, Rgba> = { bad: BAD, odd: OKAY, plain: hex("#b9b3c9") };
const WORD: Record<Kind, string> = { ok: "OK", maybe: "MAYBE", menu: "MENU", unknown: "?" };
/** Meters. A line can be longer but it only checks players this close. */
export const RANGE = [5, 10, 15];
const FAR = 60;
const deg = (v: number) => (v * Math.PI) / 180;
/**
 * Holding on to someone. GRAB is how close to someone you have to point and GAP is how much closer you have to point at someone else to switch.
 * LOOSE is how far you can point away before it lets go and VIEW is what you see without turning your head.
 */
const GRAB = deg(12), GAP = deg(6), LOOSE = deg(55), VIEW = Math.cos(deg(62));
/** Milliseconds. SWITCH is how long you have to point at someone else and LOST is how long it waits for someone who ran behind a tree. */
const SWITCH = 160, AWAY = 450, LOST = 1000, SNAP = 150;
const LINES = 5;

/** Draws the card around 0 0. */
export function drawCard(m: Mesh2D, p: Player, r: Report, c: Palette): Mesh2D {
  m.clear();
  const W = 300, PAD = 16, ROW = 21, left = -W / 2 + PAD, right = W / 2 - PAD, marks = r.marks ?? [], moves = r.moves ?? [], shown = marks.length > LINES ? marks.slice(0, LINES - 1) : marks;
  const list = Math.max(1, shown.length + (marks.length > shown.length ? 1 : 0)), h = 62 + (4 + moves.length) * ROW + 33 + list * ROW + 40, [text, mood] = verdict(r), ink = MOOD[mood], soft = c.dim;
  const back: Rgba = [c.panel[0], c.panel[1], c.panel[2], 0.94], bad = mood === "bad";
  m.round(0, 0, W, h, 16, back);
  m.ring(0, 0, W, h, 16, 2.6, bad ? BAD : mix(p.color, WHITE, 0.15));
  let y = h / 2 - 28;
  m.round(left + 13, y, 26, 26, 8, p.color); m.ring(left + 13, y, 26, 26, 8, 2, mix(p.color, WHITE, 0.45));
  m.text(p.name || "...", left + 36, y, 3, c.text, "left", W - PAD * 2 - 36);
  y -= 24; m.rect(0, y, W - PAD * 2, 1.6, fade(c.edge, 0.55)); y -= 17;
  const row = (label: string, value: string, color: Rgba) => { m.text(label, left, y, 1.8, soft, "left"); m.text(value, right, y, 1.8, color, "right"); y -= ROW; };
  const look = PLATFORM[p.platform?.name ?? ""], platform = platformText(p);
  if (look) m.bitmap(look.icon, right - textWidth(platform, 1.8) - 14, y, 1.5, look.color);
  row("Platform", platform, look?.color ?? c.text);
  row("Color Code", p.code, mix(p.color, WHITE, 0.35));
  row("Refresh Rate", p.fps === null ? "?" : `${p.fps} Hz`, p.fps === null ? soft : p.fps < LOW_HZ ? BAD : p.fps < 60 ? OKAY : GOOD);
  row("Movement", moves.length ? "Sus" : watched(r), moves.length ? (moves[0].level > 1 ? BAD : OKAY) : r.moves ? c.text : soft);
  for (const s of moves) { const paint = s.level > 1 ? BAD : OKAY; m.round(left + 3, y, 6, 6, 3, paint); m.text(s.name, left + 13, y, 1.8, c.text, "left", W - PAD * 2 - 21 - textWidth(s.value, 1.8)); m.text(s.value, right, y, 1.8, paint, "right"); y -= ROW; }
  y -= 6; m.text("Mods", left, y, 1.8, c.edge, "left"); if (marks.length) m.text(`${marks.length}`, right, y, 1.8, c.edge, "right"); y -= ROW;
  if (!shown.length) { m.text(r.faked ? "Way too many to be real" : r.marks ? "None shown (can be hidden)" : "Not readable", left, y, 1.8, r.faked ? BAD : soft, "left"); y -= ROW; }
  for (const mark of shown) {
    const word = WORD[mark.kind], w = textWidth(word, 1.4) + 10;
    m.round(left + 3, y, 6, 6, 3, INK[mark.kind]);
    m.text(mark.name, left + 13, y, 1.8, c.text, "left", W - PAD * 2 - w - 20);
    m.round(right - w / 2, y, w, 15, 5, fade(INK[mark.kind], 0.22)); m.text(word, right - w / 2, y, 1.4, INK[mark.kind]);
    y -= ROW;
  }
  if (marks.length > shown.length) m.text(`and ${marks.length - shown.length} more`, left + 13, y, 1.8, soft, "left");
  m.round(0, -h / 2 + 21, W - 14, 28, 10, fade(ink, 0.18));
  m.text(text, 0, -h / 2 + 21, 2, ink);
  return m;
}

/** Someone close to the line. off is the angle from the line to the side of the body and at is how far away along the line. */
interface Spot { player: Player; pos: V3; size: number; off: number; at: number }

/**
 * Points at players and shows what their game says about itself. Walls and distance stop it so it never shows anyone you cannot see.
 * It can hold on to someone who runs around. That only moves the line and never your hands.
 */
export class Gun {
  /** Null while the line is not out. */
  beam: Beam | null = null;
  target: string | null = null;
  /** True while the trigger keeps it on the same player. */
  private hard = false;
  /** Where the held one was the last time that you could see them. */
  private spot: { player: Player; pos: V3; size: number } | null = null;
  private seenAt = 0;
  private lockedAt = 0;
  private next: string | null = null;
  private nextAt = 0;
  private awayAt = 0;
  /** The line flies over to the next one from here. */
  private end: V3 | null = null;
  private flown: V3 | null = null;
  private flownAt = 0;
  private card: Layer | null = null;
  private mesh = new Mesh2D();
  private held = false;
  private aim: V3 | null = null;
  private spin = 0;
  private last = 0;
  private drawn = "";
  /** The card goes to this side of the player. 1 is right. */
  private beside = 0;
  private askAt = 0;
  private report: Report = { marks: null, faked: false, slow: false };

  constructor(private s: Settings, private world: World, private checker: Checker) {}

  /** Takes it out of the game. */
  stop() { this.rest(); this.card?.destroy(); this.card = null; }

  private rest() {
    this.beam = this.target = this.aim = this.spot = this.next = this.end = this.flown = null;
    this.held = this.hard = false;
    this.awayAt = 0;
    this.spin = 0;
    this.drawn = "";
    if (this.card?.alive) this.card.visible = false;
  }

  /** busy tells when a hand already points at the menu. */
  frame(players: Player[], now: number, busy: (side: Side) => boolean) {
    const { s, world } = this;
    if (!s.gun) { if (this.card || this.beam) this.stop(); return; }
    // The other hand holds the menu.
    const side = s.rightHand ? "left" : "right", press = world.squeeze(side), head = world.head();
    // Holding on to someone goes on when the menu is behind them.
    this.held = press.grip > (this.held ? 0.35 : 0.6) && (!busy(side) || (s.gunLock && this.target !== null));
    if (!this.held || !head) { if (this.beam) this.rest(); return; }
    const size = world.scale(), hand = world.hand(side), dt = this.aim ? Math.min(0.1, (now - this.last) / 1000) : 1, front = rotate(hand.rot, [0, 0, 1]);
    this.last = now;
    // Hands shake a little and far away that would be a lot.
    const aim = this.aim = steady(this.aim, front, dt), from = add(hand.pos, times(aim, 0.07 * size));
    this.spin += ((press.trigger > 0.15 ? press.trigger : 0) - this.spin) * (1 - Math.exp(-dt * 7));
    if (this.spin < 0.005) this.spin = 0;
    this.hard = press.trigger > (this.hard ? 0.3 : 0.55);

    // Without a way to look for walls it does not show anybody.
    const wall = world.wall(from, aim, FAR * size), old = this.target;
    const seen = wall === null ? null : s.gunLock ? this.follow(players, head, from, aim, now) : this.find(players, head.pos, from, aim, wall);
    if (!s.gunLock || wall === null) this.target = seen?.player.key ?? null;
    if (seen) { this.spot = { player: seen.player, pos: seen.pos, size: seen.size }; this.seenAt = now; }
    if (this.target !== old) {
      this.askAt = this.beside = 0; this.lockedAt = this.flownAt = now; this.flown = this.end;
      if (this.target !== null && s.haptics) world.buzz(side);
    }
    // While someone is behind something the line stays where you saw them last.
    const on = this.target === null ? null : this.spot, held = s.gunLock && on !== null;
    const goal = !on ? add(from, times(aim, Math.min(wall ?? 10 * size, FAR * size))) : held ? add(on.pos, [0, -0.12 * on.size, 0]) : add(from, times(aim, (seen as { at: number }).at));
    const fly = s.gunLock && this.flown ? Math.min(1, (now - this.flownAt) / SNAP) : 1, to = this.end = fly < 1 ? add(this.flown!, times(sub(goal, this.flown!), 1 - (1 - fly) ** 3)) : goal;
    const line = sub(to, from), far = length(line);
    this.beam = {
      from, to, spin: this.spin, bend: held || fly < 1 ? sub(times(aim, far), line) : undefined,
      mark: seen && { pos: add(seen.pos, [0, -0.12 * seen.size, 0]), size: seen.size, color: seen.player.color, lock: held ? Math.min(1, 0.02 + (now - this.lockedAt) / 260) : 0 },
    };
    if (on) this.show(on.player, on.pos, head, now); else if (this.card?.alive) this.card.visible = false;
  }

  /** Holds on to one player until you let go. Gives the player back while you can see them. */
  private follow(players: Player[], head: Pose, from: V3, aim: V3, now: number): Spot | null {
    const all = this.near(players, head, from, aim), mine = all.find(c => c.player.key === this.target) ?? null, seen = mine && this.free(head.pos, mine.pos, mine.size) ? mine : null;
    if (this.target !== null && !seen && now - this.seenAt >= LOST) this.target = null;
    if (this.target !== null && this.hard) { this.next = null; this.awayAt = 0; return seen; }
    const off = mine?.off ?? Infinity;
    // Someone who stands next to them does not count until you really mean it.
    const other = this.pick(all.filter(c => c !== mine && (this.target === null || c.off + (c.off < 0.01 ? GAP / 2 : GAP) < off)), head.pos);
    if (this.target === null) { this.next = null; this.awayAt = 0; this.target = other?.player.key ?? null; return other; }
    if (other?.player.key !== this.next || !other) { this.next = other?.player.key ?? null; this.nextAt = now; }
    else if (now - this.nextAt >= SWITCH) { this.next = null; this.awayAt = 0; this.target = other.player.key; return other; }
    if (off <= LOOSE) this.awayAt = 0; else if (!this.awayAt) this.awayAt = now; else if (now - this.awayAt >= AWAY) { this.awayAt = 0; this.target = null; return null; }
    return seen;
  }

  /** Everyone who is close enough and in front of you. */
  private near(players: Player[], head: Pose, from: V3, aim: V3): Spot[] {
    const range = RANGE[this.s.gunRange], front = rotate(head.rot, [0, 0, 1]), out: Spot[] = [];
    for (const player of players) {
      if (player.local) continue;
      const body = this.world.body(player.key);
      if (!body) continue;
      const look = sub(body.pos, head.pos), away = length(look);
      if (away > range || look[0] * front[0] + look[1] * front[1] + look[2] * front[2] < away * VIEW) continue;
      let off = Infinity, at = 0;
      for (const low of [0, 0.28]) {
        const to = sub(add(body.pos, [0, -low * body.size, 0]), from), along = to[0] * aim[0] + to[1] * aim[1] + to[2] * aim[2], angle = Math.atan2(Math.max(0, length(sub(to, times(aim, along))) - 0.24 * body.size), along);
        if (angle < off) { off = angle; at = along; }
      }
      out.push({ player, ...body, off, at });
    }
    return out;
  }

  /** The one that you most likely mean. Closer ones win when two are on the line. */
  private pick(all: Spot[], eye: V3): Spot | null {
    const worth = (c: Spot) => c.off + c.at * 0.004;
    for (const c of all.filter(c => c.off <= GRAB).sort((a, b) => worth(a) - worth(b)).slice(0, 3)) if (this.free(eye, c.pos, c.size)) return c;
    return null;
  }

  /** Your hand can poke through a wall but your eyes cannot. */
  private free(eye: V3, pos: V3, size: number): boolean {
    const look = sub(pos, eye), away = length(look), clear = away - 0.3 * size, free = clear > 0 ? this.world.wall(eye, times(look, 1 / away), clear) : clear;
    return free !== null && free >= clear - 0.01;
  }

  /** The closest player on the line who is near enough and not behind anything. */
  private find(players: Player[], eye: V3, from: V3, aim: V3, wall: number) {
    const range = RANGE[this.s.gunRange];
    let best: { player: Player; pos: V3; size: number; at: number } | null = null;
    for (const player of players) {
      if (player.local) continue;
      const body = this.world.body(player.key);
      if (!body || length(sub(body.pos, eye)) > range) continue;
      // Head and chest are close enough to a whole gorilla.
      for (const low of [0, 0.28]) {
        const to = sub(add(body.pos, [0, -low * body.size, 0]), from), at = to[0] * aim[0] + to[1] * aim[1] + to[2] * aim[2];
        const wide = (0.24 * body.size + 0.012 * at) * (player.key === this.target ? 1.35 : 1);
        if (at <= 0 || at - 0.2 * body.size > wall || (best && at >= best.at) || length(sub(to, times(aim, at))) > wide) continue;
        best = { player, ...body, at };
      }
    }
    return best && this.free(eye, best.pos, best.size) ? best : null;
  }

  private show(p: Player, pos: V3, head: Pose, now: number) {
    const { s, world } = this, eye = head.pos;
    if (now >= this.askAt) {
      this.askAt = now + 500;
      this.report = this.checker.report(p, now);
    }
    if (!this.card?.alive) { this.card?.destroy(); this.card = new Layer("LibPasteCard", 800, 3800); this.drawn = ""; }
    const r = this.report, key = [p.key, p.name, p.code, p.fps, platformText(p), themeOf(s), r.slow, r.faked, r.marks?.map(m => m.name + m.kind), r.moves?.map(m => m.name + m.value), watched(r)].join("|");
    if (key !== this.drawn) { this.card.upload(drawCard(this.mesh, p, r, palette(themeOf(s), 1))); this.drawn = key; }
    // Close to you and next to the player so it is easy to read from any distance.
    const look = sub(pos, eye), away = length(look) || 1, size = world.scale(), far = Math.min(1.15 * size, away * 0.8), dir = times(look, 1 / away);
    const flat = Math.hypot(dir[0], dir[2]) || 1, right: V3 = [dir[2] / flat, 0, -dir[0] / flat], step = 0.27 + Math.min(0.3, (0.5 * size) / away);
    // Toward the middle of your view so it never hangs off the edge. It only swaps when it really has to.
    const view = rotate(head.rot, [1, 0, 0]), off = view[0] * dir[0] + view[1] * dir[1] + view[2] * dir[2];
    if (!this.beside || Math.abs(off) > 0.12) this.beside = off > 0 ? -1 : 1;
    const spot = add(add(eye, times(dir, far)), times(right, far * step * this.beside));
    this.card.tf.position = spot;
    this.card.tf.rotation = lookAlong(sub(spot, eye));
    this.card.tf.scale = 0.0013 * far;
    this.card.visible = true;
  }
}
