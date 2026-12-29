import type { Settings } from "./state.ts";
import type { Player } from "./world.ts";

/** Someone you starred or wrote something about. It only gets saved on your own headset. */
export interface Person { id: string; name: string; text: string }

const MAX = 60;
const clean = (t: string) => t.replace(/\s+/g, " ").trim();
const read = (line: string): Person => { const [id, name = "", text = ""] = line.split("\t"); return { id, name, text }; };
const without = (lines: string[], id: string) => lines.filter(l => read(l).id !== id);

export const friends = (s: Settings): Person[] => s.friends.map(read);
export const notes = (s: Settings): Person[] => s.notes.map(read);
export const isFriend = (s: Settings, id: string) => !!id && s.friends.some(l => read(l).id === id);
export const noteOf = (s: Settings, id: string) => (id ? notes(s).find(n => n.id === id)?.text ?? "" : "");

export function setFriend(s: Settings, id: string, name: string, on: boolean) {
  if (id) s.friends = [...(on ? [`${id}\t${clean(name)}`] : []), ...without(s.friends, id)].slice(0, MAX);
}
export function setNote(s: Settings, id: string, name: string, text: string) {
  const note = clean(text);
  if (id) s.notes = [...(note ? [`${id}\t${clean(name)}\t${note}`] : []), ...without(s.notes, id)].slice(0, MAX);
}

/** Everyone you starred or wrote about and every person only once. */
export function everyone(s: Settings): (Person & { friend: boolean })[] {
  const out = new Map<string, Person & { friend: boolean }>();
  for (const p of friends(s)) out.set(p.id, { ...p, text: noteOf(s, p.id), friend: true });
  for (const p of notes(s)) if (!out.has(p.id)) out.set(p.id, { ...p, friend: false });
  return [...out.values()];
}

/** Gives every player a number instead of a name for as long as they are in the room. */
export class Masks {
  private numbers = new Map<string, number>();
  private made = new Map<string, { from: Player; rev: number; to: Player }>();

  apply(players: Player[]): Player[] {
    for (const key of this.numbers.keys()) if (!players.some(p => p.key === key)) { this.numbers.delete(key); this.made.delete(key); }
    return players.map(p => {
      let n = this.numbers.get(p.key);
      if (!n) { n = 1; const used = new Set(this.numbers.values()); while (used.has(n)) n++; this.numbers.set(p.key, n); }
      let mask = this.made.get(p.key);
      if (!mask || mask.from !== p || mask.rev !== p.rev) this.made.set(p.key, mask = { from: p, rev: p.rev, to: { ...p, name: p.name && `Player ${n}` } });
      return mask.to;
    });
  }
}
