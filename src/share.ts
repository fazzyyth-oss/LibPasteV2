import { isFix, type Fix } from "./flips.ts";
import type { Move } from "./knives.ts";
import type { Knife, User } from "./world.ts";

/** The name of the small note that tells other LibPaste clients who you are. Everyone in the room can read it and anyone could write a fake one. */
export const TAG = "LibPaste V2";

/** The knife comes last so older versions still understand everyone who has none. */
export const tagFor = (version: string, cape: string | null, knife: Knife | null = null): string =>
  knife ? `${version}|${cape ?? ""}|${knife.kind}-${knife.skin}-${knife.side[0]}${knife.grip}` : cape ? `${version}|${cape}` : version;

/** Other people wrote this so only the exact pattern counts. */
export function readTag(text: string | null | undefined): User | null {
  const m = /^(\d{1,2}\.\d{1,2})(?:\|([a-z]{1,12}))?(?:\|([a-z]{0,12})\|([a-z]{1,12})-([a-z]{1,12})-([lr])([0-2]))?$/.exec(text ?? "");
  if (!m || (m[2] && m[4])) return null;
  return { version: m[1], cape: m[2] || m[3] || null, ...(m[4] ? { knife: { kind: m[4], skin: m[5], side: m[6] === "l" ? "left" : "right", grip: +m[7] } } : {}) };
}

/** Where somebody moved the knife to. Only there when it does not sit where it normally does. Older versions never look at it. */
export const PLACE = "LibPaste Hold";
export const placeFor = (fix: Fix | null): string | null => fix && fix.join();
export function readPlace(text: string | null | undefined): Fix | null {
  const fix = /^-?\d{1,3}(?:,-?\d{1,3}){5}$/.test(text ?? "") ? text!.split(",").map(v => +v + 0) : null;
  return isFix(fix) ? fix : null;
}

/** A second note for small extras. Older versions never look at it. */
export const EXTRA = "LibPaste FX";
export interface Trick { move: Move; /** Goes up with every trick so the same one can come twice. */ n: number }

/** Your emoji and the last thing you did with your knife. Null when there is nothing to tell. */
export const extraFor = (emoji: string | null, trick: Trick | null): string | null => (emoji || trick ? `${emoji ?? ""}|${trick ? `${trick.move === "inspect" ? "i" : "s"}${trick.n}` : ""}` : null);
export function readExtra(text: string | null | undefined): { emoji?: string; trick?: Trick } {
  const m = /^([a-z]{0,10})\|(?:([si])(\d))?$/.exec(text ?? "");
  return m ? { ...(m[1] ? { emoji: m[1] } : {}), ...(m[2] ? { trick: { move: m[2] === "i" ? "inspect" : "spin", n: +m[3] } as Trick } : {}) } : {};
}

/** The dance that you do right now. Only there while you dance. It never says anything about where you are or how you move. */
export const DANCE = "LibPaste Emote";
export interface Moves { id: string; /** Goes up every time so the same one can come twice. */ n: number }
export const danceFor = (d: Moves | null): string | null => d && `${d.id}|${d.n}`;
export function readDance(text: string | null | undefined): Moves | null { const m = /^([a-z]{1,10})\|(\d)$/.exec(text ?? ""); return m ? { id: m[1], n: +m[2] } : null; }
