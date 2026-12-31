import { DEFAULTS, MINE, parse, type Settings } from "./state.ts";

/** How you hold the menu stays the same in every profile. A profile also never turns the sharing on. */
const STAYS = new Set<string>([...MINE, "rightHand", "toggleOpen", "faceMe", "dock", "size", "share", "sharePubs", "sharingOn"]);
const KEYS = (Object.keys(DEFAULTS) as (keyof Settings)[]).filter(k => !STAYS.has(k));

export const SLOTS = ["Comp", "Chill", "Recording", "Custom 1", "Custom 2", "Custom 3"];
/** What a slot does before you save something into it. */
const BUILT: Record<string, Partial<Settings>> = {
  Comp: { hud: true, hudFps: true, hudPing: true, hudClock: false, fxAmount: 0, flow: false, boost: true, friendAlert: false, noteAlert: false },
  Chill: { hud: true, fxButterflies: true, fxPetals: true, fxPet: true, fxTrail: true, trailColor: 1, tags: true, joins: true },
  Recording: { streamer: true, hideCode: true, hints: false, friendAlert: false, noteAlert: false, musicHud: false },
};
const TIPS: Record<string, string> = { Comp: "Only FPS and ping and nothing that distracts", Chill: "Butterflies and petals and trails", Recording: "Hides codes and names" };

/** Only what is different from a fresh menu. */
const pack = (from: Partial<Settings>): string => JSON.stringify(Object.fromEntries(KEYS.filter(k => from[k] !== undefined && from[k] !== DEFAULTS[k]).map(k => [k, from[k]])));
const saved = (s: Settings, name: string) => s.profiles.find(l => l.startsWith(`${name}\t`))?.slice(name.length + 1);

export const has = (s: Settings, name: string) => saved(s, name) !== undefined || name in BUILT;
export const isSaved = (s: Settings, name: string) => saved(s, name) !== undefined;
export const tipOf = (s: Settings, name: string) => (isSaved(s, name) ? "Your own setup" : TIPS[name] ?? "Empty so save something here first");
const content = (s: Settings, name: string) => saved(s, name) ?? (name in BUILT ? pack(BUILT[name]) : undefined);

/** True while everything is the way this profile wants it. Goes through parse so an old file still counts. */
export const matches = (s: Settings, name: string) => { const c = content(s, name); return c !== undefined && pack(parse(c)) === pack(s); };

export function save(s: Settings, name: string) { s.profiles = [`${name}\t${pack(s)}`, ...s.profiles.filter(l => !l.startsWith(`${name}\t`))]; }
export function clear(s: Settings, name: string) { s.profiles = s.profiles.filter(l => !l.startsWith(`${name}\t`)); }
export function load(s: Settings, name: string): boolean {
  const c = content(s, name);
  if (c === undefined) return false;
  const next = parse(c) as any;
  for (const k of KEYS) (s as any)[k] = next[k];
  return true;
}
