import type { Settings } from "./state.ts";
import type { Room } from "./world.ts";

/** A room you were in. It only gets saved on your own headset. Times are 0 while nobody knows them. */
export interface Visit { code: string; first: number; last: number; priv: boolean; mode: string; region: string; kept: boolean; names: string[] }

const MOST = 40, NAMES = 12;
/** Coming back within this many milliseconds still counts as the same visit. */
const SAME = 15 * 60000;
const clean = (t: string) => t.replace(/[\s|]+/g, " ").trim().slice(0, 24);
const read = (line: string): Visit => {
  const [code, first, last, how = "", mode = "", region = "", names = ""] = line.split("\t");
  return { code, first: +first || 0, last: +last || 0, priv: how.includes("p"), mode, region, kept: how.includes("k"), names: names ? names.split("|") : [] };
};
const write = (v: Visit) => [v.code, v.first, v.last, `${v.priv ? "p" : ""}${v.kept ? "k" : ""}`, clean(v.mode), clean(v.region), v.names.map(clean).join("|")].join("\t");

/** Every room you remember with the newest first. Rooms from older versions have no times. */
export function visits(s: Settings): Visit[] {
  const out = s.visits.map(read).filter(v => v.code), have = new Set(out.map(v => v.code));
  return [...out, ...s.rooms.filter(code => !have.has(code)).map(code => read(code))];
}

/** Remembers where you are right now. True when something changed that should be saved soon. */
export function visit(s: Settings, room: Room, names: readonly string[], now: number): boolean {
  if (!room.code || room.code === "?") return false;
  const line = s.visits.find(l => read(l).code === room.code), old = line ? read(line) : null, same = !!old && now - old.last < SAME;
  // Whoever is here comes first and the ones that already left stay on the list.
  const fresh = names.map(clean).filter(Boolean), before = same ? old!.names : [], all = [...before.filter(n => !fresh.includes(n)), ...fresh].slice(-NAMES);
  const news = !same || all.slice().sort().join() !== before.slice().sort().join();
  if (!news && now - old!.last < 60000 && s.visits[0] === line) return false;
  const next: Visit = { code: room.code, first: same ? old!.first : now, last: now, priv: room.priv, mode: room.mode, region: room.region, kept: !!old?.kept, names: news ? all : before };
  s.visits = [write(next), ...s.visits.filter(l => l !== line)];
  // The ones you keep never fall off the end.
  for (let i = s.visits.length - 1; s.visits.length > MOST && i > 0; i--) if (!read(s.visits[i]).kept) s.visits = s.visits.filter((_, n) => n !== i);
  return true;
}

export function keep(s: Settings, code: string, on: boolean) {
  if (!s.visits.some(l => read(l).code === code)) s.visits = [...s.visits, write(read(code))];
  s.visits = s.visits.map(l => { const v = read(l); return v.code === code ? write({ ...v, kept: on }) : l; });
}
/** Without a code it forgets everything that you did not keep. */
export function forget(s: Settings, code?: string) {
  s.visits = s.visits.filter(l => { const v = read(l); return code ? v.code !== code : v.kept; });
  s.rooms = code ? s.rooms.filter(r => r !== code) : [];
}

export function ago(at: number, now: number): string {
  if (!at) return "Earlier";
  const m = Math.max(0, Math.floor((now - at) / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : h < 24 ? `${h} h ago` : `${d} day${d > 1 ? "s" : ""} ago`;
}
