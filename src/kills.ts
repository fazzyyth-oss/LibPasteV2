import { length, sub, type V3 } from "./math.ts";
import type { Settings } from "./state.ts";
import type { Player, World } from "./world.ts";

export const BANGS = ["sniper", "bonk", "splat"] as const;
export type Bang = (typeof BANGS)[number];
export const BANG_RATE = 24000;
const LONG: Record<Bang, number> = { sniper: 1.7, bonk: 0.5, splat: 0.6 };

/** Sounds for a tag. All of them are only numbers so nobody else owns them. */
export function bang(name: Bang): Float32Array {
  const n = Math.round(LONG[name] * BANG_RATE), out = new Float32Array(n), TAU = Math.PI * 2; let seed = 77 + BANGS.indexOf(name) * 1009, a = 0, b = 0, turn = 0;
  const hiss = () => { seed = (seed * 48271) % 2147483647; return seed / 1073741823.5 - 1; };
  const bar = (t: number, pitch: number, fade: number) => (t < 0 ? 0 : Math.sin(TAU * pitch * t) * Math.exp(-t * fade));
  if (name === "sniper") {
    // A sharp crack and a deep boom.
    for (let i = 0; i < n; i++) {
      const t = i / BANG_RATE, k = 0.035 + 0.8 * Math.exp(-t * 34), v = hiss(); a += (v - a) * k; b += (a - b) * k; turn += (TAU * (38 + 120 * Math.exp(-t * 17))) / BANG_RATE;
      out[i] = Math.tanh(b * (3.4 * Math.exp(-t * 15) + 1.5 * Math.exp(-t * 3.6)) + v * 0.9 * Math.exp(-t * 130) + Math.sin(turn) * 1.5 * Math.exp(-t * 7.5));
    }
    // It comes back from the trees.
    for (const [late, loud] of [[0.113, 0.3], [0.197, 0.2], [0.331, 0.13]]) { const d = Math.round(late * BANG_RATE); for (let i = n - 1; i >= d; i--) out[i] += out[i - d] * loud; }
    // And the bolt goes back and forth.
    for (const [at, pitch] of [[0.86, 1510], [0.98, 1130], [1.2, 1240], [1.31, 1720]]) for (let i = Math.round(at * BANG_RATE); i < n; i++) { const t = i / BANG_RATE - at; if (t > 0.2) break; out[i] += 0.13 * (bar(t, pitch, 60) + 0.7 * bar(t, pitch * 2.31, 85) + 0.5 * bar(t, pitch * 3.87, 120)) + 0.09 * hiss() * Math.exp(-t * 160); }
  } else for (let i = 0; i < n; i++) {
    const t = i / BANG_RATE, v = hiss();
    if (name === "bonk") {
      // A wooden bat on a hollow head.
      turn += (TAU * (330 + 190 * Math.exp(-t * 38))) / BANG_RATE; a += (v - a) * 0.35;
      out[i] = Math.sin(turn) * Math.exp(-t * 13) + 0.5 * bar(t, 905, 24) + 0.3 * bar(t, 1630, 42) + 0.8 * a * Math.exp(-t * 170);
    } else {
      // Something soft that bursts and then drips.
      const wet = 0.05 + 0.3 * Math.exp(-t * 20) + 0.09 * Math.abs(Math.sin(TAU * (19 - 14 * t) * t)); a += (v - a) * wet; b += (a - b) * wet; turn += (TAU * (75 + 240 * Math.exp(-t * 30))) / BANG_RATE;
      out[i] = b * 4 * Math.exp(-t * 8.5) * (0.6 + 0.4 * Math.sin(TAU * 31 * t)) + 0.7 * Math.sin(turn) * Math.exp(-t * 19);
      for (const [at, pitch] of [[0.24, 620], [0.35, 840], [0.44, 720]]) { const u = t - at; if (u > 0) out[i] += 0.2 * Math.sin(TAU * (pitch * u + 1900 * u * u)) * Math.exp(-u * 38); }
    }
  }
  let mid = 0, top = 1e-6; for (const v of out) mid += v / n; for (const v of out) top = Math.max(top, Math.abs(v - mid));
  for (let i = 0; i < n; i++) out[i] = ((out[i] - mid) / top) * 0.9 * Math.min(1, i / 10, (n - 1 - i) / 900);
  return out;
}

/** One line of the feed. mine means that you did it. */
export interface Kill { by: string; who: string; mine: boolean; you: boolean; icon: number; at: number }
export const KILL_STAY = 7000;
const LOOK = 100, REACH = 2.6, BACK = 900, LOUD = 0.6;

/** Notices who tagged whom. It only looks and never tags anybody. */
export class Kills {
  readonly feed: Kill[] = [];
  /** Tells that there is something new to draw. */
  onKill = () => {};
  private at = 0;
  private was: Set<string> | null = null;
  private since = 0;
  private ready = -1;
  /** How close every tagger was to everyone else in the last moment. */
  private near: { at: number; by: string; who: string; far: number }[] = [];
  constructor(private s: Settings, private world: World) {}

  /** Plays the picked sound. */
  play() { this.ring(LOUD); }
  private ring(loud: number) { const what = BANGS[this.s.tagSoundKind]; this.world.ring?.(`tag ${what}`, () => bang(what), BANG_RATE, loud); }
  reset() { this.was = null; this.near = []; }
  stop() { this.reset(); this.feed.length = 0; this.ready = -1; }

  /** priv is true only in private rooms. Everywhere else you only read about your own tags. */
  frame(now: number, players: Player[], priv: boolean) {
    const { s, world } = this;
    if (!s.killFeed) this.feed.length = 0;
    while (this.feed.length && now - this.feed[0].at >= KILL_STAY) { this.feed.shift(); this.onKill(); }
    if (!s.tagSound && !s.killFeed) { if (this.was) this.reset(); return; }
    // Made ahead of time so the first tag does not hitch.
    if (s.tagSound && this.ready !== s.tagSoundKind) { this.ready = s.tagSoundKind; this.ring(0); }
    if (now < this.at) return;
    this.at = now + LOOK;
    const me = world.tagged("me"), head = world.head();
    if (me === null || !head) { this.reset(); return; }
    const others = new Map(players.filter(p => !p.local).map(p => [p.key, p])), who = new Set<string>(me ? ["me"] : []);
    for (const key of others.keys()) if (world.tagged(key)) who.add(key);
    const was = this.was; this.was = who;
    if (!was) { this.since = now; this.near = []; return; }

    const spots = new Map<string, { pos: V3; size: number }>([["me", { pos: head.pos, size: world.scale() }]]);
    for (const key of others.keys()) { const b = world.body(key); if (b) spots.set(key, b); }
    this.near = this.near.filter(n => now - n.at < BACK);
    // The list is from before the tag so the one who had it still counts.
    for (const by of was) { const a = spots.get(by); if (a) for (const [key, b] of spots) if (!was.has(key)) { const far = length(sub(a.pos, b.pos)) / a.size; if (far < REACH * 2) this.near.push({ at: now, by, who: key, far }); } }

    const fresh = [...who].filter(k => !was.has(k));
    // A new round changes everybody at once and right after joining everyone is new.
    if (!fresh.length || fresh.length > 2 || !was.size || now - this.since < 2500 || (was.size > 1 && ![...was].some(k => who.has(k)))) return;
    for (const key of fresh) {
      const by = this.blame(key, was);
      if (!by) continue;
      const mine = by === "me", you = key === "me";
      if (mine && s.tagSound) this.play();
      if (s.killFeed && (mine || you || priv)) {
        const name = (k: string) => (k === "me" ? "You" : others.get(k)?.name || "Someone");
        this.feed.push({ by: name(by), who: name(key), mine, you, icon: mine && s.tagSound ? s.tagSoundKind + 1 : 0, at: now }); if (this.feed.length > 5) this.feed.shift(); this.onKill();
      }
    }
  }

  /** The closest one did it. Two that were both right there get decided by the note of the game. */
  private blame(key: string, was: Set<string>): string | null {
    const best = new Map<string, number>(); for (const n of this.near) if (n.who === key && was.has(n.by)) best.set(n.by, Math.min(best.get(n.by) ?? Infinity, n.far));
    const all = [...best].filter(([, far]) => far < REACH).sort((a, b) => a[1] - b[1]);
    if (all.length < 2 || all[1][1] - all[0][1] > 0.6) return all[0]?.[0] ?? null;
    const n = this.world.taggedBy(key);
    return all.find(([k]) => n !== null && this.world.actor(k) === n)?.[0] ?? all[0][0];
  }
}
