import { add, length, sub, times, type V3 } from "./math.ts";
import type { Settings } from "./state.ts";

/** Where head and both hands were at one moment. */
export interface Moment { at: number; head: V3; left: V3; right: V3 }
export interface Run { time: number; moments: Moment[] }

/** Meters around a point that count as being there. */
export const NEAR = 1;
const EVERY = 66, LONGEST = 300000, KEEP = 3;

const pack = (p: V3) => p.map(v => v.toFixed(2)).join(" ");
function unpack(t: string | undefined): V3 | null {
  const p = (t ?? "").split(" ").map(Number);
  return p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) < 1e5) ? (p as V3) : null;
}
const mixed = (a: V3, b: V3, t: number): V3 => add(a, times(sub(b, a), t));

export const time = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(Math.floor(ms / 10) % 100).padStart(2, "0")}`;

/** A start and a finish with the best times. Your best run comes back as a ghost. */
export class Route {
  phase: "off" | "ready" | "run" = "off";
  /** The fastest run since the menu started. */
  ghost: Run | null = null;
  /** The last finished run. */
  last: { time: number; best: boolean; diff: number | null; at: number } | null = null;
  private from = 0;
  private moments: Moment[] = [];

  constructor(private s: Settings, private save: () => void) {}

  get start() { return unpack(this.s.route[0]); }
  get finish() { return unpack(this.s.route[1]); }
  get times(): number[] { return this.s.route.slice(2).map(Number).filter(t => t > 0 && t <= LONGEST); }

  private store(start: V3 | null, finish: V3 | null, times: number[]) {
    this.s.route = start || finish ? [start ? pack(start) : "", finish ? pack(finish) : "", ...times.map(String)] : [];
    this.save();
  }
  /** Old times do not fit to a new route. */
  private fresh() { this.ghost = this.last = null; this.phase = "off"; this.moments = []; }
  setStart(p: V3) { this.fresh(); this.store(p, this.finish, []); }
  setFinish(p: V3) { this.fresh(); this.store(this.start, p, []); }
  clear() { this.fresh(); this.store(null, null, []); }
  /** Stops a run without a time. */
  cancel() { this.phase = "off"; this.moments = []; }

  /** How long this run takes already. */
  running(now: number) { return this.phase === "run" ? now - this.from : null; }

  frame(now: number, m: Omit<Moment, "at">, size: number) {
    const { start, finish } = this;
    if (!start || !finish) { this.phase = "off"; return; }
    const home = length(sub(m.head, start)) < NEAR * size;
    if (home) { if (this.phase !== "ready") { this.phase = "ready"; this.moments = []; } return; }
    if (this.phase === "ready") { this.phase = "run"; this.from = now; this.moments = [{ at: 0, ...m }]; return; }
    if (this.phase !== "run") return;
    const at = now - this.from;
    if (at > LONGEST) return this.cancel();
    const there = at > 700 && length(sub(m.head, finish)) < NEAR * size;
    if (there || at - this.moments.at(-1)!.at >= EVERY) this.moments.push({ at, ...m });
    if (!there) return;
    const old = this.times, best = !old.length || at < old[0];
    this.last = { time: at, best, diff: old.length ? at - old[0] : null, at: now };
    if (!this.ghost || at < this.ghost.time) this.ghost = { time: at, moments: this.moments };
    this.phase = "off"; this.moments = [];
    this.store(start, finish, [...old, Math.round(at)].sort((a, b) => a - b).slice(0, KEEP));
  }

  /** Where the ghost is right now. It waits at the start until you go. */
  where(now: number): Omit<Moment, "at"> | null {
    const g = this.ghost;
    if (!g || this.phase === "off") return null;
    const t = this.phase === "ready" ? 0 : now - this.from;
    if (t > g.time) return null;
    let i = Math.min(g.moments.length - 1, Math.floor(t / EVERY));
    while (i > 0 && g.moments[i].at > t) i--;
    while (i + 1 < g.moments.length && g.moments[i + 1].at <= t) i++;
    const a = g.moments[i], b = g.moments[i + 1] ?? a, k = b.at > a.at ? (t - a.at) / (b.at - a.at) : 0;
    return { head: mixed(a.head, b.head, k), left: mixed(a.left, b.left, k), right: mixed(a.right, b.right, k) };
  }
}
