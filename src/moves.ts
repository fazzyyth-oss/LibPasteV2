import { length, sub, type V3 } from "./math.ts";
import type { Player, Stance, World } from "./world.ts";

/** Something odd about how a player moves. 2 is a lot stronger than 1. It is always a hint and never proof. word is a better name for all of it. */
export interface Sign { name: string; value: string; level: 1 | 2; word?: string }

/** Milliseconds. After a longer break your own game was stuck. */
export const STEP = 50, GAP = 250;
const KEEP = 2800;
/** Meters over the ground in a third of a second that count as a jump through the map. Nothing in the game throws you like that. */
const LEAP = 7, SPAN = 300, CALM = 1.5, HOME = 2.5;
const FAST = 15, REACH = 1.7;
/** Meters per second from one tag to the next one that nobody can reach and meters that both arms make shorter. */
const RUSH = 22, ARMS = 5;

interface Sample { pos: V3; at: number }
/** One leap. Trips stay for a moment because the tag can arrive a bit later. */
interface Trip { from: V3; at: number; end: number; began: number; far: number; frozen: boolean; void: boolean; jump: boolean }
interface Track {
  since: number; path: Sample[]; size: number; now: Trip | null; trips: Trip[]; tag: boolean | null;
  jumps: number; snaps: number; tpTags: number; farTags: number;
  fastFor: number; top: number; armsFor: number; arms: number; hands: V3[] | null;
  /** The last tag and how many came too quickly after another one. */
  tagged: { pos: V3; at: number } | null; rush: number;
}
interface Tag { victim: string; at: number; by: string[] }

const flat = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/**
 * Watches how the players around you move because cheats never say that they are there.
 * It only reads positions that your headset gets anyway and never says where somebody is.
 */
export class Moves {
  private tracks = new Map<string, Track>();
  private tags: Tag[] = [];
  private last = 0;
  /** The game notes who tagged someone. It only gets believed after it was right a few times. */
  private notes = { right: 0, wrong: 0 };
  private slow = 0;
  private blind = 0;

  constructor(private world: World) {}

  clear() { this.tracks.clear(); this.tags = []; }

  /** Runs every 50 ms. False while nobody is in the right place because your own game was stuck. */
  frame(now: number, step: number, players: Player[], stances: Map<string, Stance>): boolean {
    this.last = now;
    // Your own game was stuck so everyone seems to jump.
    if (step > GAP) { this.blind = now + 1000; this.tags = []; for (const t of this.tracks.values()) { t.path = []; t.now = null; t.trips = []; t.tagged = null; } }
    for (const key of this.tracks.keys()) if (!players.some(p => p.key === key)) this.tracks.delete(key);
    for (const p of players) {
      const s = stances.get(p.key);
      if (!s) continue;
      let t = this.tracks.get(p.key);
      if (!t) this.tracks.set(p.key, t = { since: now, path: [], size: 1, now: null, trips: [], tag: null, jumps: 0, snaps: 0, tpTags: 0, farTags: 0, fastFor: 0, top: 0, armsFor: 0, arms: 0, hands: null, tagged: null, rush: 0 });
      t.size = Math.max(1, s.size);
      t.hands = s.hands;
      // The game still slides everyone to the right place.
      if (now < this.blind) { t.tag = null; continue; }
      t.path.push({ pos: s.head.pos, at: now });
      while (t.path[0].at < now - KEEP) t.path.shift();
      if (!p.local) this.leap(t, now);
    }
    if (now < this.blind) return false;
    this.tagged(now, players);
    // One player per step is enough for the slower checks.
    const others = players.filter(p => !p.local), one = others[this.slow++ % Math.max(1, others.length)], t = one && this.tracks.get(one.key);
    if (t && !one.local) this.steady(t, now, STEP * others.length);
    return true;
  }

  // ---- jumps through the map ---

  private leap(t: Track, now: number) {
    const { path } = t, here = path[path.length - 1].pos, back = this.at(t, now - SPAN);
    t.trips = t.trips.filter(x => now - x.end < 5000);
    if (!back) return;
    const d = flat(here, back.pos);
    if (!t.now) {
      // Someone new gets put in the right place first.
      if (d < LEAP * t.size || now - t.since < 3000) return;
      const rest = path.filter(s => s.at <= back.at && s.at >= back.at - 500);
      t.now = { from: back.pos, at: back.at, end: 0, began: now, far: d, void: false, jump: false, frozen: rest.length > 5 && rest.every(s => length(sub(s.pos, back.pos)) < 0.002) };
      // When several jump at once it is your own connection or a new map.
      for (const o of this.tracks.values()) if (o !== t) for (const x of [...o.trips, ...(o.now ? [o.now] : [])]) if (now - x.began < 300) x.void = t.now.void = true;
      return;
    }
    const x = t.now;
    x.far = Math.max(x.far, flat(here, x.from));
    if (d >= CALM * t.size && now - x.at < 6000) return;
    t.now = null;
    x.end = now;
    t.trips.push(x);
    if (x.void) return;
    const took = now - x.at, away = flat(here, x.from);
    if (away <= HOME * t.size) { if (took < 2500) t.snaps++; return; }
    if (took > 1500 || away < LEAP * t.size) return;
    // Out and back again a moment later.
    const out = t.trips.find(o => o !== x && o.jump && !o.void && flat(here, o.from) <= HOME * t.size);
    if (out) { out.jump = false; t.jumps--; t.snaps++; return; }
    // Bad internet looks like standing still and then a jump forward.
    if (x.frozen) return;
    x.jump = true;
    t.jumps++;
  }

  /** The newest sample that is at least that old. */
  private at(t: Track, when: number): Sample | null {
    for (let i = t.path.length - 1; i >= 0; i--) if (t.path[i].at <= when) return when - t.path[i].at < GAP ? t.path[i] : null;
    return null;
  }

  // ---- tags ---

  private tagged(now: number, players: Player[]) {
    const by: string[] = [], fresh: string[] = [];
    for (const [key, t] of this.tracks) if (t.tag) by.push(key);
    for (const p of players) {
      const t = this.tracks.get(p.key);
      if (!t) continue;
      const tag = this.world.tagged(p.key);
      if (t.tag === false && tag && now - t.since > 5000) fresh.push(p.key);
      t.tag = tag;
    }
    // Several at once is a new round.
    if (fresh.length === 1 && by.length) this.tags.push({ victim: fresh[0], at: now, by });
    while (this.tags.length && now - this.tags[0].at > 700) this.judge(this.tags.shift()!);
  }

  private judge(tag: Tag) {
    const v = this.tracks.get(tag.victim), from = tag.at - 1300, to = tag.at + 600, spot = v && this.at(v, tag.at);
    const trip = (t: Track) => [...t.trips, ...(t.now ? [t.now] : [])].filter(x => x.at < to && (!x.end || x.end > from));
    // A victim that jumped itself says nothing about the others.
    if (!v || !spot || trip(v).length) return;
    const who = this.blame(tag, v, from, to);
    if (who) this.hurry(who, spot.pos, tag.at);
    if (who && who !== this.tracks.get("me")) {
      const trips = trip(who), near = this.closest(who, v, from, to), start = trips.length ? Math.max(...trips.map(x => length(sub(x.from, spot.pos)))) : 0;
      if (trips.some(x => x.void)) return;
      if (start >= LEAP) { if (near <= Math.max(4, start * 0.55)) who.tpTags++; } else if (near > 9 * who.size) who.farTags++;
      return;
    }
    const jumped: Track[] = [];
    let alone: Track | null = null, nearest = Infinity;
    for (const key of tag.by) {
      const t = this.tracks.get(key);
      if (!t) return;
      const trips = trip(t), near = this.closest(t, v, from, to);
      if (trips.some(x => x.void)) return;
      nearest = Math.min(nearest, near);
      const start = trips.length ? Math.max(...trips.map(x => length(sub(x.from, spot.pos)))) : 0;
      if (start >= LEAP) {
        // The game smooths what you see so a quick jump looks like it only got part of the way.
        if (near <= Math.max(4, start * 0.55)) jumped.push(t);
      } else if (near <= 5 * t.size) return;
      alone = tag.by.length === 1 && key !== "me" ? t : null;
    }
    if (jumped.length === 1) jumped[0].tpTags++; else if (!jumped.length && alone && nearest > 9 * alone.size) alone.farTags++;
  }

  /** The one who did it. Only when the game's own note can be believed or when nobody else could have. */
  private blame(tag: Tag, v: Track, from: number, to: number): Track | null {
    const number = this.world.taggedBy(tag.victim), all = tag.by.map(key => ({ key, t: this.tracks.get(key) })).filter((x): x is { key: string; t: Track } => !!x.t);
    const named = number === null ? null : all.find(x => this.world.actor(x.key) === number)?.t ?? null, ways = all.map(x => ({ t: x.t, near: this.closest(x.t, v, from, to) })).sort((a, b) => a.near - b.near);
    // One is right there and everyone else is far away so everybody knows who it was.
    if (ways.length && ways[0].near < 3.5 * ways[0].t.size && (ways.length === 1 || ways[1].near > 10)) { if (named === ways[0].t) this.notes.right++; else if (number !== null) this.notes.wrong++; return ways[0].t; }
    if (named && this.notes.right >= 3 && this.notes.wrong * 6 <= this.notes.right) return named;
    return null;
  }

  /** Nobody can be everywhere at once. */
  private hurry(t: Track, pos: V3, at: number) {
    const old = t.tagged;
    t.tagged = { pos, at };
    if (old && at - old.at < 5000 && length(sub(pos, old.pos)) - ARMS > (RUSH * (at - old.at + 250)) / 1000) t.rush++;
  }

  private closest(a: Track, b: Track, from: number, to: number): number {
    let best = Infinity;
    for (const s of a.path) {
      if (s.at < from || s.at > to) continue;
      for (const late of [-200, 0, 200]) { const o = this.at(b, s.at + late); if (o) best = Math.min(best, length(sub(s.pos, o.pos))); }
    }
    return best;
  }

  // ---- speed and arms ---

  private steady(t: Track, now: number, passed: number) {
    const arms = t.hands, head = t.path[t.path.length - 1]?.pos;
    if (arms?.length && head) {
      const far = Math.max(...arms.map(h => length(sub(h, head)))) / t.size;
      // A lost controller can float anywhere so it has to stay that way and still move along.
      if (far > REACH && far < 12) { t.armsFor += passed; t.arms = Math.max(t.arms, far); } else if (t.armsFor < 2500) t.armsFor = t.arms = 0;
    }
    if (t.now ? now - t.now.at < 1500 : t.trips.some(x => x.end > now - 1100)) return;
    const s = [0, 330, 660, 990].map(ms => this.at(t, now - ms));
    if (s.every(x => !!x)) {
      const parts = [0, 1, 2].map(i => flat(s[i]!.pos, s[i + 1]!.pos)), speed = flat(s[0]!.pos, s[3]!.pos) / ((s[0]!.at - s[3]!.at) / 1000) / t.size;
      if (speed >= FAST && parts.every(d => d >= 4 * t.size)) { t.fastFor += passed; t.top = Math.max(t.top, speed); }
    }
  }

  // ---- what comes out ---

  /** Null while there was not enough time to say anything. */
  signs(key: string): Sign[] | null {
    const t = this.tracks.get(key), out: Sign[] = [];
    if (!t) return null;
    const add = (on: boolean, strong: boolean, name: string, value: string) => { if (on) out.push({ name, value, level: strong ? 2 : 1 }); };
    add(t.tpTags > 0, t.tpTags > 1, "Teleport tags", `${t.tpTags}`);
    add(t.snaps > 0, t.snaps > 2, "Snaps back", `${t.snaps}`);
    add(t.jumps > 1, t.jumps > 4, "Teleports", `${t.jumps}`);
    add(t.rush > 0, t.rush > 1, "Tags too quickly", `${t.rush}`);
    add(t.farTags > 1, t.farTags > 3, "Tags from far", `${t.farTags}`);
    add(t.fastFor >= 1000, false, "Way too fast", `${Math.round(t.top)} m/s`);
    add(t.armsFor >= 2500, false, "Long arms", `${t.arms.toFixed(1)} m`);
    return out.length || this.last - t.since >= 10000 ? out.sort((a, b) => b.level - a.level) : null;
  }

  /** Milliseconds that it watched this player. */
  time(key: string): number { const t = this.tracks.get(key); return t ? this.last - t.since : 0; }
}
