import { PACKS } from "./speaker.ts";
import { THEMES } from "./theme.ts";

/** The sounds that a new menu starts with. The first four come from the game. */
export const CRYSTAL = 4 + PACKS.indexOf("Crystal");

/** Every visual that is only for show. */
export const FX = [
  "fxTrail", "fxSparkle", "fxGlow", "fxLink", "fxHit", "fxHoops", "fxClick",
  "fxButterflies", "fxDragon", "fxPet", "fxFireflies", "fxPetals", "fxLeaves", "fxSnow", "fxBubbles", "fxHearts", "fxNotes", "fxStars",
  "fxFireworks", "fxMeteors", "fxAurora", "fxGalaxy", "fxHalo", "fxOrbs", "fxCircle",
] as const;

/** These help you get better and show things that others do not see so they only run in private rooms. */
export const PRACTICE = ["noLeaves", "branches", "noFog", "soundRing", "tagDistance", "tagFlash", "ghost", "routeTimer", "speedGraph", "handPath", "jumpStats", "fullbright", "lidar"] as const;

export const DEFAULTS = {
  theme: "LibPaste", size: 1, depth: 1, glass: 0, flow: true, motion: true, drop: false,
  rightHand: false, toggleOpen: false, faceMe: false, dock: false, dockColor: 0,
  haptics: true, joinSound: true, sound: true, soundId: CRYSTAL, hints: true,

  tags: false, tagPlatform: true, tagFps: true, tagCode: false, tagTalk: true, tagBack: true, tagSelf: false,
  tagSize: 1, tagColor: 0, tagRange: 1, tagClient: true, tagEmoji: true, tagLucky: false,
  /** An id from emoji.ts. */
  emoji: "",

  hud: false, hudFps: true, hudPing: false, hudClock: true, hudBattery: false, hudRoom: false, hudPlayers: false, hudSpeed: false, hudMods: false, hudTimer: false, hudLogo: true,

  gun: false, gunLock: true, gunRange: 1, gunColor: 0, gunAlert: true,

  /** capeId is an id from cape.ts. Nobody else gets to know anything unless share is on. */
  /** Whether you pressed Got It on the page that says what this is. */
  told: false,
  cape: false, capeId: "claude", capeSize: 1, capeGap: 1, capeHigh: 1, capeOthers: true, share: true, sharePubs: true, sharingOn: true,

  knife: false, knifeKind: 0, knifeSkin: 0, knifeHand: 0, knifeSize: 1, knifeGrip: 0, knifeButton: 0, knifeOthers: true, knifeTrail: true, knifeSound: true, knifeThrow: true, knifeStay: 1, drip: 2, knifeClash: true, shareMenu: true, menuOthers: true,
  /** Dances. The wheel opens with a click of the stick. */
  emotes: true, emoteStick: 0, emoteSound: true, emoteOthers: true,
  /** Magic 8 Ball is ball8. */
  boop: false, ball8: false, tagAwp: false, tagAwpMode: 0,
  /** What you hear when you tag someone and who tagged whom. */
  tagSound: false, tagSoundKind: 0, killFeed: false,
  /** Who plays against you and how your boards look. table.ts reads them. */
  gameFoe: 0, boardSize: 1, boardLook: 0, boardOthers: true,

  joins: false, leaves: false, hideCode: false, streamer: false, friendAlert: true, noteAlert: true,
  rate: 0, fpsLimit: 0, resolution: 0, boost: false, lowPower: false, fpsGraph: false,
  music: false, musicHud: true, watch: true, wheel: false, follow: false, breaks: 0, skin: 0,
  time: 0, weather: 0,
  /** skyId is an id from dome.ts. */
  sky: false, skyId: "nebula", /** Only the blocky sky has a time of day. */ skyTime: 0,
  mapLight: false, lightWay: 0, lightColor: 0, lightPower: 1,
  lidarAuto: true, lidarPeople: true, lidarColor: 0, lidarDots: 1, lidarSize: 1,
  /** Soundboard. */
  clipPower: 1, clipHear: true,
  boards: false, boardText: "LIBPASTE ON TOP",
  /** Client-side extras on the CheatMods page. */
  cmFly: false, cmFlyMode: 0, cmNoclip: false, cmArms: 0, cmSpeed: false, cmGravity: 0,
  cmUpDown: false, cmDash: false, cmIronMan: false, cmNoFreeze: false, cmSlide: false,
  cmGhost: false, cmTagGun: false, cmTracers: false, cmEsp: false,

  ...(Object.fromEntries(FX.map(f => [f, false])) as Record<(typeof FX)[number], boolean>),
  ...(Object.fromEntries(PRACTICE.map(f => [f, false])) as Record<(typeof PRACTICE)[number], boolean>),
  trailStyle: 0, trailColor: 0, trailLength: 1, trailWidth: 1, hitStyle: 0, fxAmount: 1, fxColor: 1, petKind: 0,

  favorites: [] as string[], recent: [] as string[], rooms: [] as string[],
  /** Lines about the rooms you were in. visits.ts reads them. */
  visits: [] as string[],
  /** The version and the pages with new things that you already opened. */
  seen: [] as string[],
  /** Lines with an id and a name and maybe a text. people.ts reads them. */
  friends: [] as string[], notes: [] as string[],
  /** Saved setups. profiles.ts reads them. */
  profiles: [] as string[],
  /** Where you moved every knife to. blade.ts reads it. */
  knifeFix: [] as string[],
  /** Start and finish and the best times. route.ts reads it. */
  route: [] as string[],
};
export type Settings = typeof DEFAULTS;

type KeysOf<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];
export type Flag = KeysOf<boolean>;
export type Choice = KeysOf<number>;

/** Names of the options behind every numbered setting. */
export const CHOICES: Record<Choice, readonly string[]> = {
  size: ["Small", "Medium", "Large"],
  depth: ["Paper", "Normal", "Chunky"],
  glass: ["Off", "Light", "Clear"],
  dockColor: ["Black", "Theme"],
  soundId: ["Click", "Tap", "Pop", "Soft", ...PACKS],
  tagSize: ["Small", "Medium", "Large"],
  tagColor: ["White", "Player", "Theme"],
  tagRange: ["Near", "Medium", "Far"],
  capeSize: ["Short", "Normal", "Long"],
  capeGap: ["Close", "Normal", "Far"],
  capeHigh: ["Low", "Normal", "High"],
  knifeKind: ["Karambit", "Butterfly", "Bayonet", "Flip Knife", "Huntsman", "Shadow Daggers"],
  knifeSkin: ["LibPaste", "Fade", "Doppler", "Tiger", "Crimson", "Gold"],
  knifeHand: ["Right", "Left"],
  knifeSize: ["Small", "Normal", "Big"],
  knifeGrip: ["Forward", "Up", "Reverse"],
  knifeButton: ["A or X", "Trigger", "Grip"],
  knifeStay: ["5 Seconds", "15 Seconds", "1 Minute", "Until You Tap Grip"],
  drip: ["Off", "Red", "Theme", "Banana"],
  emoteStick: ["Left Stick", "Right Stick"],
  tagSoundKind: ["Sniper", "Bonk", "Banana Splat"],
  gunRange: ["5 m", "10 m", "15 m"],
  gunColor: ["Theme", "Rainbow", "Fire", "Ice", "Toxic", "Galaxy"],
  gameFoe: ["Friend", "Easy Bot", "Normal Bot", "Hard Bot"],
  boardSize: ["Small", "Normal", "Big"],
  boardLook: ["Wood", "Theme"],
  clipPower: ["Quiet", "Normal", "Loud"],
  tagAwpMode: ["TagAWP", "TagAWPvoice"],
  lidarColor: ["Distance", "Theme", "Height", "White"],
  lidarDots: ["10000", "20000", "40000"],
  lidarSize: ["Small", "Normal", "Big"],
  time: ["Game", "Sunrise", "Morning", "Noon", "Sunset", "Night"],
  weather: ["Game", "Clear", "Rain"],
  skyTime: ["Cycle", "Day", "Sunset", "Night"],
  lightWay: ["Tint", "Game Lights"],
  lightColor: ["Theme", "Rainbow", "Purple", "Pink", "Blue", "Green", "Red", "Gold"],
  lightPower: ["Soft", "Normal", "Strong"],
  trailStyle: ["Ribbon", "Lightning", "Helix", "Dots", "Fire", "Pixels"],
  trailColor: ["Theme", "Rainbow", "Fire", "Ice", "Toxic", "Galaxy"],
  trailLength: ["Short", "Medium", "Long"],
  trailWidth: ["Thin", "Normal", "Fat"],
  hitStyle: ["Stars", "Shockwave", "Hearts", "Confetti", "Pixels"],
  fxAmount: ["Chill", "Normal", "A Lot", "Insane"],
  fxColor: ["Theme", "Rainbow", "Fire", "Ice", "Toxic", "Galaxy"],
  petKind: ["Ghost", "Slime", "Duck", "Cat"],
  rate: ["Game", "60 Hz", "72 Hz", "80 Hz", "90 Hz", "120 Hz"],
  fpsLimit: ["Off", "60", "72", "80", "90"],
  resolution: ["Game", "60%", "80%", "120%", "140%"],
  breaks: ["Off", "30 min", "1 hour", "2 hours"],
  cmFlyMode: ["A Button", "Trigger", "Hand"],
  cmArms: ["Off", "Legit", "Long"],
  cmGravity: ["Off", "Low", "Zero", "High"],
  skin: ["Classic", "Clean", "Bold", "Blocky", "Terminal", "Galaxy", "Synthwave", "Hearts", "Bubbles"],
};

/** True when nobody should be able to read the room code from the menu. */
export const codeHidden = (s: Settings) => s.hideCode || s.streamer;

/** Things that are yours and never get lost with a reset or a profile. */
export const MINE = ["favorites", "recent", "rooms", "visits", "friends", "notes", "profiles", "route", "knifeFix", "told", "seen"] as const;

/** Saved files can be old or broken so every value is checked. */
export function parse(json?: string): Settings {
  const out: any = Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) => [key, Array.isArray(value) ? [] : value]));
  let migrated = true;
  try {
    const raw = JSON.parse(json ?? "{}") ?? {};
    migrated = raw.sharingOn !== true;
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const value = raw[key];
      if (Array.isArray(DEFAULTS[key])) {
        if (Array.isArray(value)) out[key] = value.filter((v: unknown) => typeof v === "string" && v.length < 6000).slice(0, 60);
      } else if (typeof value === typeof DEFAULTS[key]) out[key] = value;
    }
  } catch { /* keep the defaults */ }
  // Older files started with sharing off; turn the new sharing defaults on once.
  if (migrated) { out.share = true; out.sharePubs = true; out.sharingOn = true; }
  for (const key of ["skyId", "boardText", "emoji"] as const) out[key] = out[key].slice(0, 60);
  if (!THEMES.some(t => t.name === out.theme)) out.theme = DEFAULTS.theme;
  for (const key of Object.keys(CHOICES) as Choice[]) {
    if (!(Number.isInteger(out[key]) && CHOICES[key][out[key]])) out[key] = DEFAULTS[key];
  }
  return out;
}
