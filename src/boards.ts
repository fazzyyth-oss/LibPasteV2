import { alive, attempt, get, set } from "./il2.ts";
import type { Maps, Thing } from "./maps.ts";

const TITLE = /head|title(?!_?data)/i;

/** Your own words on the boards of the map. Only your own screen shows them and the old text comes back. */
export class Boards {
  private old = new Map<Thing, { text: string; ours: string }>();
  private on = false;
  private checkAt = 0;

  constructor(private maps: Maps) {}
  get has() { return this.maps.canTexts; }
  /** Null while it still looks. */
  get count(): number | null { return this.on && !this.maps.boards.length && this.maps.busy("texts") ? null : this.maps.boards.length; }

  write(title: string | null, text: string, now: number) {
    if (title === null) { if (this.on) this.restore(); return; }
    this.on = true;
    this.maps.want("texts");
    if (now < this.checkAt) return;
    this.checkAt = now + 1000;
    for (const t of this.old.keys()) if (!this.maps.boards.includes(t)) this.old.delete(t);
    for (const t of this.maps.boards) {
      if (!alive(t.obj)) continue;
      const want = TITLE.test(t.name) ? title : text, is = get(t.obj, "text"), was = this.old.get(t);
      if (is === want) continue;
      // The game wrote something new so that is what comes back later.
      if (!was) this.old.set(t, { text: String(is ?? ""), ours: want });
      else { if (typeof is === "string" && is !== was.ours) was.text = is; was.ours = want; }
      set(t.obj, "text", want);
    }
  }

  private restore() {
    this.on = false; this.checkAt = 0;
    for (const [t, was] of this.old) attempt("old board", () => { if (alive(t.obj) && get(t.obj, "text") === was.ours) set(t.obj, "text", was.text); });
    this.old.clear();
  }
}
