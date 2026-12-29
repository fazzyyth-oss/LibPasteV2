import { Acts } from "./acts.ts";
import { judge, type Mark } from "./marks.ts";
import { GAP, Moves, STEP, type Sign } from "./moves.ts";
import type { Settings } from "./state.ts";
import type { Player, Stance, World } from "./world.ts";

/** A normal 60 Hz screen often reads 59 so it has to be clearly below and stay there for a while. */
export const LOW_HZ = 58;
const LOW_FOR = 3000;
/** Milliseconds between two looks at everyone and at the one that you point at. */
const ROUND = 2500, QUICK = 500;
/** Milliseconds and how often someone has to change the name or the color in that time. Nobody types that fast. */
const NAMES = 60000, RENAMED = 3, COLORS = 20000, REPAINTED = 30;
/** Normal mods that turn the body on their own. */
const LOOSE = /^(Body Tracking|PC Neck Movement)$/;

export interface Report {
  marks: Mark[] | null; faked: boolean; slow: boolean;
  /** Null while it still watches. */
  moves?: Sign[] | null;
  /** Seconds that it watched this player. */
  secs?: number;
}
export type Mood = "bad" | "odd" | "plain";

/** One line about everything that was found. It never says that someone is clean because a menu can hide. */
export function verdict(r: Report): [text: string, mood: Mood] {
  if (r.marks?.some(m => m.kind === "menu")) return ["CHEAT MENU SIGN", "bad"];
  if (r.faked) return ["FAKES ITS MODS", "bad"];
  const moves = r.moves ?? [], strong = moves.filter(m => m.level > 1);
  if (strong.length) return [strong.find(m => m.word)?.word ?? "MOVES VERY SUS", "bad"];
  if (r.slow) return ["UNDER 60 HZ", "bad"];
  if (moves.length) return ["MOVES SUS", "odd"];
  if (!r.marks) return ["CANNOT READ MODS", "plain"];
  if (r.marks.some(m => m.kind === "maybe")) return ["MAYBE A CHEAT", "odd"];
  if (r.marks.some(m => m.kind === "unknown")) return ["UNKNOWN MODS", "plain"];
  return [r.marks.length ? "NORMAL MODS SHOWN" : "NO MODS SHOWN", "plain"];
}

/** What it says while nothing was found. It never sounds like a promise. */
export function watched(r: Report): string {
  if (!r.moves) return "Watching";
  const s = r.secs ?? 0;
  return `Nothing yet (${s < 60 ? `${Math.floor(s / 10) * 10} s` : `${Math.floor(s / 60)} min`})`;
}

interface Look { name: string; code: string; names: number[]; codes: number[] }

/** Everything that the client knows about the others in one place. The gun and the pages and the warnings all ask here. */
export class Checker {
  readonly moves: Moves;
  readonly acts: Acts;
  private reports = new Map<string, { report: Report; at: number }>();
  private low = new Map<string, number>();
  private looks = new Map<string, Look>();
  private told = new Set<string>();
  private last = 0;
  private turn = 0;
  private roundAt = 0;
  private wears = new Map<string, { at: number; yes: number }>();

  constructor(private s: Settings, private world: World, private warn: (text: string) => void) { this.moves = new Moves(world); this.acts = new Acts(world); }

  /** A new room starts over. */
  clear() { this.moves.clear(); this.acts.clear(); for (const all of [this.reports, this.low, this.looks, this.wears]) all.clear(); this.told.clear(); }

  /** Slow things. Runs twice per second. */
  watch(players: Player[], now: number) {
    for (const all of [this.low, this.looks, this.reports, this.wears]) for (const key of all.keys()) if (!players.some(p => p.key === key)) all.delete(key);
    for (const p of players) {
      if (p.fps !== null && p.fps < LOW_HZ) { if (!this.low.has(p.key)) this.low.set(p.key, now); } else this.low.delete(p.key);
      if (p.local || !p.name) continue;
      const l = this.looks.get(p.key);
      if (!l) { this.looks.set(p.key, { name: p.name, code: p.code, names: [], codes: [] }); continue; }
      if (l.name !== p.name) { l.name = p.name; l.names.push(now); }
      if (l.code !== p.code) { l.code = p.code; l.codes.push(now); }
      l.names = l.names.filter(at => now - at < NAMES); l.codes = l.codes.filter(at => now - at < COLORS);
    }
  }

  /** Runs in every frame but only does something 20 times per second. */
  frame(now: number, players: Player[]) {
    const step = now - this.last;
    if (step >= STEP) {
      this.last = now;
      const stances = new Map<string, Stance>();
      for (const p of players) { const s = this.world.stance(p.key); if (s) stances.set(p.key, s); }
      if (step > GAP) this.acts.cut();
      if (this.moves.frame(now, step, players, stances)) this.acts.frame(now, Math.min(step, GAP), players, stances);
      return;
    }
    if (now < this.roundAt) return;
    const others = players.filter(p => !p.local), one = others[this.turn++ % Math.max(1, others.length)];
    this.roundAt = now + ROUND / Math.max(1, others.length);
    if (one) this.refresh(one, now);
  }

  /** Everything about this player. It gets fresh again while someone keeps asking. */
  report(p: Player, now: number): Report {
    const old = this.reports.get(p.key);
    return old && now - old.at < QUICK ? old.report : this.refresh(p, now);
  }
  /** The last thing that it found out without looking again. */
  known(key: string): Report | null { return this.reports.get(key)?.report ?? null; }

  private refresh(p: Player, now: number): Report {
    const signs = this.world.signs(p.key), { marks, faked } = signs ? judge(signs) : { marks: null, faked: false }, low = this.low.get(p.key), look = this.looks.get(p.key);
    if (marks && this.borrows(p.key, now)) { const at = marks.findIndex(m => m.kind === "ok" || m.kind === "unknown"); marks.splice(at < 0 ? marks.length : at, 0, { name: "Unowned Cosmetics", kind: "maybe" }); }
    const seen = this.moves.signs(p.key), all = [...(seen ?? []), ...this.acts.signs(p.key)];
    if (look && look.names.length >= RENAMED) all.push({ name: "Changes the name", value: `${look.names.length} times`, level: 1 });
    if (look && look.codes.length >= REPAINTED) all.push({ name: "Color never stops", value: `${look.codes.length} times`, level: 1 });
    const loose = marks?.some(m => LOOSE.test(m.name)), moves = all.filter(m => !(loose && m.name.startsWith("Turns"))).sort((a, b) => b.level - a.level);
    const report: Report = { marks, faked, slow: low !== undefined && now - low >= LOW_FOR, moves: moves.length || seen ? moves : null, secs: Math.floor(this.moves.time(p.key) / 1000) };
    this.reports.set(p.key, { report, at: now });
    const [text, mood] = verdict(report);
    // Low FPS is no reason to wake you up.
    if (mood === "bad" && text !== "UNDER 60 HZ" && this.s.gunAlert && !this.told.has(p.key)) { this.told.add(p.key); this.warn(`${p.name || "Someone"}: ${text === "MOVES VERY SUS" ? moves[0].name : text[0] + text.slice(1).toLowerCase()}`); }
    return report;
  }

  /** New things take a moment to arrive so it has to be like that two times. When it says the same about you then it does not work here. */
  private borrows(key: string, now: number): boolean {
    let w = this.wears.get(key);
    if (!w) this.wears.set(key, w = { at: 0, yes: 0 });
    if (now - w.at > 9000) { w.at = now; const yes = this.world.borrowed(key); w.yes = yes ? w.yes + 1 : 0; }
    return w.yes > 1 && this.world.borrowed("me") === false;
  }
}
