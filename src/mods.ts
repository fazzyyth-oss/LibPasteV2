import { ago, forget, keep, visits } from "./visits.ts";
import { codeOf, isOwner } from "./owners.ts";
import { CAPES, type Cape } from "./cape.ts";
import * as icon from "./icons.ts";
import { hex, mix, type Rgba } from "./mesh.ts";
import type { Song, Order } from "./music.ts";
import { everyone, isFriend, noteOf, setFriend, setNote } from "./people.ts";
import { RATES } from "./perf.ts";
import * as profiles from "./profiles.ts";
import { time, type Route } from "./route.ts";
import type { Session } from "./session.ts";
import { EMOJIS } from "./emoji.ts";
import { SKIES } from "./dome.ts";
import { SKINS, skinOf, themeOf } from "./skins.ts";
import { CHOICES, codeHidden, DEFAULTS, FX, MINE, type Choice, type Flag, type Settings } from "./state.ts";
import { platformText } from "./tags.ts";
import { palette, THEMES } from "./theme.ts";
import { readable } from "./type.ts";
import type { Group, Item, Page } from "./ui.ts";
import type { Player, Room, World } from "./world.ts";

export const VERSION = "3.13";
import { DEV } from "./build.ts";

/** What the pages need from the running client. */
import { KINDS, PAINTS, type Move } from "./knives.ts";
import { verdict, watched, type Report } from "./checker.ts";
import type { Kind } from "./table.ts";
import { EMOTES } from "./dance.ts";
export interface Context {
  s: Settings;
  world: World;
  say(text: string): void;
  players(): Player[];
  knife(move: Move): void;
  /** Whether the other hand can move the knife right now and if somebody did that before. */
  hold: { readonly moving: boolean; readonly moved: boolean; toggle(): void; reset(): void };
  /** Dances. The name is the id of the one that goes on right now. */
  emotes: { readonly now: string | null; play(id: string): void; stop(): void };
  /** Plays the big animation from the start once more. */
  intro(): void;
  /** Plays the picked tag sound. */
  bang(): void;
  /** Chess and Tic Tac Toe. */
  games: { readonly status: string; readonly active: Kind | null; place(kind: Kind): void; again(): boolean; leave(): void };
  lidar: { readonly count: number; readonly on: boolean; sweep(): void; clear(): void };
  /** Goes back to the first page. */
  home(): void;
  /** The soundboard. */
  clips: { readonly mine: readonly { id: string; name: string }[]; readonly playing: string | null; press(id: string): void; refresh(): void; fixMic(): void; title(name: string): string; turn(): number };
  skies: { readonly mine: readonly { id: string; name: string }[] };
  /** Everything that the checker found out about someone. Null when it did not look yet. */
  check(key: string): Report | null;
  room(): Room | null;
  /** Typed text of the open keyboard page. */
  typed(): string;
  join(code: string): void;
  leave(): void;
  /** Goes to the page before this one. */
  back(): void;
  about(): { game: string; unity: string; cost: string; started: number };
  now(): number;
  /** True only while you are in a private room for sure. */
  practice(): boolean;
  route: Route;
  /** Your farthest jump in meters. */
  farthest(): number;
  music: { readonly song: Song | null; readonly helper: boolean; press(order: Order, now: number): boolean };
  session: Session;
  /** Your own pictures and a way to look at your cape. */
  capes: { readonly mine: readonly Cape[]; show(): void };
  perf: { readonly rates: number[]; readonly level: string };
  fps(): number;
}

/**
 * Every page of the menu. To add a mod put one more line in a page here.
 * Nothing in this list moves you or touches other players.
 */
export function createPages(ctx: Context): { pages: Record<string, Page>; groups: Group[] } {
  const { s, world } = ctx;
  let picked: string | null = null, visited = "", sure = 0;

  const flag = (id: string, label: string, key: Flag, tip: Item["tip"], extra: Partial<Item> = {}): Item =>
    ({ id, label, tip, on: () => s[key], act: () => { s[key] = !s[key]; }, ...extra });
  const mod = (id: string, label: string, key: Flag, tip: Item["tip"], extra: Partial<Item> = {}): Item => flag(id, label, key, tip, { mod: true, ...extra });
  /** A part of another mod. Turning it on also turns on its parent. */
  const part = (id: string, label: string, parent: Flag, key: Flag, tip: string, extra: Partial<Item> = {}): Item => ({
    id, label, tip, mod: true, on: () => s[parent] && s[key],
    act: () => { if (s[parent]) s[key] = !s[key]; else { s[parent] = true; s[key] = true; } }, ...extra,
  });
  const choice = (id: string, label: string, key: Choice, tip: string, extra: Partial<Item> = {}): Item =>
    ({ id, label: () => `${label}: ${CHOICES[key][s[key]]}`, tip, options: CHOICES[key], act: () => { s[key] = (s[key] + 1) % CHOICES[key].length; },
      // Something with its own rules only goes one way.
      ...(extra.act ? {} : { less: () => { s[key] = (s[key] + CHOICES[key].length - 1) % CHOICES[key].length; } }), ...extra });
  const kind = (way: number) => { const n = CHOICES.tagSoundKind.length; s.tagSoundKind = (s.tagSoundKind + way + n) % n; ctx.bang(); };
  /** One option out of a few. Pressing it again gives control back to the game. */
  const radio = (id: string, label: string, key: Choice, value: number, tip: string, extra: Partial<Item> = {}): Item =>
    ({ id, label, tip, mod: true, on: () => s[key] === value, act: () => { s[key] = s[key] === value ? 0 : value; }, ...extra });
  const info = (id: string, label: string, side: () => string): Item => ({ id, label, side, info: true });
  /** Both directions of a choice with a rule in front of them. open has the options that work right now. */
  const pick = (key: Choice, rule: (next: () => void) => void, open = () => CHOICES[key].map((_, i) => i)): Partial<Item> => {
    const go = (way: number) => () => rule(() => { const all = open(), at = all.indexOf(s[key]); s[key] = all[(Math.max(0, at) + way + all.length) % all.length]; });
    return { act: go(1), less: go(-1) };
  };
  /** Only does something in private rooms. It can be on anywhere and then it waits. */
  const waits = () => (ctx.practice() ? null : ctx.room() ? "Only works in private rooms" : "Join a private room first");
  const train = (id: string, label: string, key: Flag, tip: string, extra: Partial<Item> = {}): Item => mod(id, label, key, tip, { waits, side: () => (ctx.practice() ? "" : "Private"), ...extra });
  /** A button on the practice page. */
  const spot = (id: string, label: string, tip: string, act: () => void): Item => ({ id, label, tip, waits, act: () => { const why = waits(); if (why) ctx.say(why); else act(); } });

  /** The real name even while names are hidden. It only gets saved and never shown. */
  const real = (p: Player) => ctx.world.players().find(o => o.key === p.key)?.name ?? "";
  const seePlayers = { ready: () => world.can("players") };
  const swatch = (p: Player): [Rgba, Rgba] => [mix(p.color, [1, 1, 1, 1], 0.06), mix(p.color, [0, 0, 0, 1], 0.18)];
  const chosen = () => ctx.players().find(p => p.key === picked) ?? null;
  /** What the checker says about someone in small letters. */
  const others = () => ctx.players().filter(p => !p.local), MOODS = ["bad", "odd", "plain"];
  const moodOf = (key: string) => { const r = s.gun ? ctx.check(key) : null; return r ? verdict(r)[1] : "plain"; }, worst = (mood: string) => others().filter(p => moodOf(p.key) === mood).length;
  const judged = (key: string) => { const r = ctx.check(key), text = r ? verdict(r)[0] : "WATCHING"; return text[0] + text.slice(1).toLowerCase().replace(" hz", " Hz"); };
  const code = () => { const r = ctx.room(); return !r ? "None" : codeHidden(s) ? "Hidden" : r.code; };
  /** Someone on the friends page. Names stay hidden for streams. */
  let person: string | null = null, writing: { id: string; name: string } | null = null, saving = false;
  const known = () => everyone(s).find(p => p.id === person) ?? null;
  const called = (p: { id: string; name: string }) => (s.streamer ? `Player ${everyone(s).findIndex(e => e.id === p.id) + 1}` : p.name || "Unknown");
  const trip = () => visits(s).find(v => v.code === visited) ?? null;
  const roomName = (code: string) => (codeHidden(s) ? `Room ${visits(s).findIndex(v => v.code === code) + 1}` : code);
  const write = (p: { id: string; name: string }): Partial<Item> => ({ page: "Note", act: () => { writing = p; } });
  /** Pressing one of these while everything is low goes back to normal first. */
  const calm = (next: () => void) => { if (!s.lowPower) return next(); s.lowPower = false; ctx.say("Low Power is off now"); };

  const pages: Record<string, Page> = {
    Nametags: {
      icon: icon.TAG, tip: "Names and platforms above players", main: "tags",
      items: () => [
        mod("tags", "Nametags", "tags", "Shows a tag above every player you see", seePlayers),
        part("tags.platform", "Platform Checker", "tags", "tagPlatform", "Quest or Steam or PC on every tag", seePlayers),
        part("tags.fps", "FPS Checker", "tags", "tagFps", "Shows the FPS of every player", seePlayers),
        part("tags.code", "Color Codes", "tags", "tagCode", "Shows the color code of every player", seePlayers),
        part("tags.talk", "Talking Icon", "tags", "tagTalk", "Tags light up while someone talks", seePlayers),
        part("tags.self", "My Own Tag", "tags", "tagSelf", "Also puts a tag above you", seePlayers),
        part("tags.client", "Client Badge", "tags", "tagClient", "Lights up people who share that they use this", seePlayers),
        part("tags.emoji", "Emoji Tags", "tags", "tagEmoji", "Little pictures next to names", seePlayers),
        { id: "tags.pick", label: "My Emoji", tip: "Pick the one that others see on you", page: "Emojis" },
        flag("tags.back", "Tag Background", "tagBack", "The box behind the text"),
        choice("tags.size", "Tag Size", "tagSize", "How big the tags are"),
        choice("tags.color", "Name Color", "tagColor", "Color of the names"),
        choice("tags.range", "Tag Range", "tagRange", "Tags hide when someone is far away"),
      ],
    },
    Players: {
      icon: icon.PEOPLE, tip: "Everyone in your room", empty: "Join a room to see players", loose: true,
      watch: () => ctx.players().map(p => [p.key, p.name, p.color, platformText(p), p.muted, p.talking, isFriend(s, p.id), !!noteOf(s, p.id)].join()).join("|"),
      items: () => ctx.players().map(p => ({
        id: `player.${p.key}`, label: p.local ? `${p.name} (You)` : p.name, page: "Player", swatch: () => swatch(p),
        side: platformText(p), badge: () => (p.muted ? icon.MUTED : p.talking ? icon.TALK : isFriend(s, p.id) ? icon.STAR : null),
        tip: () => (p.local ? "That is you" : noteOf(s, p.id) ? `Note: ${noteOf(s, p.id)}` : "Press for more"), act: () => { picked = p.key; },
      })),
    },
    Player: {
      icon: icon.PEOPLE, tip: "Everything here updates live", hidden: true, title: () => chosen()?.name || "Left", empty: "This player left", loose: true,
      watch: () => { const p = chosen(); return p ? `${p.name}${!!p.client}${p.muted}${isFriend(s, p.id)}${noteOf(s, p.id)}` : "gone"; },
      items: () => {
        const p = chosen();
        if (!p) return [];
        const live = <T>(f: (p: Player) => T, or: T) => { const now = chosen(); return now ? f(now) : or; };
        const list: Item[] = [
          info("player.platform", "Platform", () => live(p => (!p.platform ? "Checking" : p.platform.sure ? p.platform.name : `Probably ${p.platform.name}`), "?")),
          info("player.fps", "FPS", () => live(p => (p.fps === null ? "?" : `${p.fps}`), "?")),
          info("player.ping", "Ping", () => live(p => (p.ping === null ? "?" : `${p.ping} ms`), "?")),
          info("player.code", "Color Code", () => live(p => p.code, "?")),
          info("player.host", "Room Host", () => live(p => (p.host ? "Yes" : "No"), "?")),
          ...(p.client ? [info("player.client", "Client", () => live(p => (p.client ? `LibPaste ${p.client.version}` : "?"), "?"))] : []),
          ...(isOwner(p.id) ? [info("player.owner", "Role", () => "LibPaste Owner")] : []),
          info("player.talk", "Talking", () => live(p => (p.muted ? "Muted" : p.talking ? "Yes" : "No"), "?")),
        ];
        if (!p.local) list.push(
          info("player.check", "Checker", () => (s.gun ? judged(p.key) : "Turn on Checker Gun")),
          info("player.moves", "Movement", () => { const r = ctx.check(p.key), first = r?.moves?.[0]; return !s.gun ? "Turn on Checker Gun" : first ? `${first.name} ${first.value}` : r ? watched(r) : "Watching"; }),
          info("player.mods", "Mods", () => { const all = ctx.check(p.key)?.marks; return !s.gun ? "Turn on Checker Gun" : !all ? "Not readable" : !all.length ? "None shown" : all.length > 2 ? `${all[0].name} and ${all.length - 1} more` : all.map(m => m.name).join(" and "); }),
        );
        // Only for you and your friends because it stays the same in every room.
        if (p.id && (p.local || isFriend(s, p.id))) list.push(info("player.tag", "Tag Code", () => codeOf(p.id)));
        if (!p.local) list.push({
          id: "player.friend", label: "Friend", tip: "Tells you when they join your room", on: () => live(p => isFriend(s, p.id), false), ready: () => !!p.id,
          act: () => { const now = chosen(), on = !isFriend(s, now?.id ?? ""); if (now) { setFriend(s, now.id, real(now), on); ctx.say(on ? "Added to your friends" : "Not a friend anymore"); } },
        }, {
          id: "player.note", label: () => (noteOf(s, p.id) ? "Edit Note" : "Write a Note"), tip: () => noteOf(s, p.id) || "You see it again the next time you meet", ready: () => !!p.id, ...write({ id: p.id, name: real(p) }),
        }, {
          id: "player.mute", label: "Mute", tip: "Same as the mute button on the board", on: () => live(p => !!p.muted, false),
          ready: () => world.can("mute"),
          act: () => { const now = chosen(), quiet = !now?.muted; if (now) ctx.say(world.mute(now.key, quiet) ? (quiet ? "Muted" : "Unmuted") : "Could not do that"); },
        });
        return list;
      },
    },
    Checker: {
      icon: icon.SCAN, tip: "Point at someone to check them", title: () => "Mod Checker", main: "gun",
      items: () => [
        mod("gun", "Checker Gun", "gun", "Hold your grip and point at a player", { ready: () => world.can("checker") }),
        { id: "gun.all", label: "Check Everyone", tip: "What it found out about everyone in your room", page: "Checks", side: () => (s.gun ? `${worst("bad")} Sus` : ""), ready: () => world.can("checker") },
        flag("gun.alert", "Sus Alert", "gunAlert", "Tells you when it finds something really odd"),
        flag("gun.lock", "Lock On", "gunLock", "Point roughly at someone and it sticks to them"),
        choice("gun.range", "Range", "gunRange", "Players further away are not checked"),
        choice("gun.color", "Line Color", "gunColor", "Color of the line"),
        info("gun.grip", "Hold Grip", () => "Line"),
        info("gun.trigger", "Hold Trigger", () => (s.gunLock ? "Stay Locked" : "Spiral")),
        info("gun.moves", "Movement Check", () => (s.gun ? "On" : "Off")),
        info("gun.hand", "Hand", () => (s.rightHand ? "Left" : "Right")),
        info("gun.hint", "Be Nice", () => "Hints are no proof"),
      ],
    },
    Checks: {
      icon: icon.SCAN, tip: "These are hints and never proof", title: () => "Check Everyone", hidden: true, loose: true, empty: "Join a room with other people first",
      watch: () => `${s.gun}${others().map(p => p.key + p.name + p.color + moodOf(p.key)).join("|")}`,
      items: () => [
        ...(s.gun ? [] : [mod("gun", "Checker Gun", "gun", "It only watches people while this is on", { ready: () => world.can("checker") })]),
        // The worst ones come first. It never says where anybody is.
        ...others().map(p => ({ p, at: MOODS.indexOf(moodOf(p.key)) })).sort((a, b) => a.at - b.at).map(({ p }): Item => ({
          id: `check.${p.key}`, label: p.name, page: "Player", swatch: () => swatch(p), side: () => (s.gun ? judged(p.key) : "Off"), badge: () => (moodOf(p.key) === "bad" ? icon.INFO : null),
          tip: () => { const first = ctx.check(p.key)?.moves?.[0]; return first ? `${first.name} ${first.value}` : "Press for more"; }, act: () => { picked = p.key; },
        })),
      ],
    },
    Visuals: {
      icon: icon.BUTTERFLY, tip: "Pretty stuff only you see", main: "fx.crazy",
      items: () => [
        { id: "fx.crazy", label: "Crazy Mode", tip: "Turns on every single visual at once", on: () => FX.every(f => s[f]), act: () => { const all = !FX.every(f => s[f]); for (const f of FX) s[f] = all; } },
        choice("fx.amount", "Amount", "fxAmount", "It draws less on its own when it gets heavy"),
        choice("fx.color", "Colors", "fxColor", "Colors of the visuals"),
        mod("fx.butterflies", "Butterflies", "fxButterflies", "They fly around you"),
        mod("fx.dragon", "Dragon", "fxDragon", "A small dragon circles around you"),
        mod("fx.pet", "Pet", "fxPet", "A little friend next to you"),
        choice("fx.petKind", "Pet Type", "petKind", "Pick your friend", pick("petKind", next => { if (s.fxPet) next(); else s.fxPet = true; })),
        mod("fx.fireflies", "Fireflies", "fxFireflies", "Best with Night Time"),
        mod("fx.petals", "Cherry Blossoms", "fxPetals", "Pink petals in the wind"),
        mod("fx.leaves", "Autumn Leaves", "fxLeaves", "Orange leaves in the wind"),
        mod("fx.snow", "Snow", "fxSnow", "Slow snowflakes"),
        mod("fx.bubbles", "Bubbles", "fxBubbles", "They pop after a while"),
        mod("fx.hearts", "Hearts", "fxHearts", "Pixel hearts that float up"),
        mod("fx.notes", "Music Notes", "fxNotes", "Notes that float up"),
        mod("fx.stars", "Twinkles", "fxStars", "Little stars all around you"),
        mod("fx.fireworks", "Fireworks", "fxFireworks", "Rockets in the sky"),
        mod("fx.meteors", "Shooting Stars", "fxMeteors", "Make a wish"),
        mod("fx.aurora", "Northern Lights", "fxAurora", "Best with Night Time"),
        mod("fx.galaxy", "Galaxy", "fxGalaxy", "Look up"),
        mod("fx.halo", "Halo", "fxHalo", "A ring above your head"),
        mod("fx.orbs", "Orbiting Orbs", "fxOrbs", "Five orbs fly around you"),
        mod("fx.circle", "Magic Circle", "fxCircle", "A spinning circle below you"),
      ],
    },
    Trails: {
      icon: icon.TRAIL, tip: "Effects for your hands", main: "fx.trail",
      items: () => [
        mod("fx.trail", "Hand Trails", "fxTrail", "Lines that follow your hands"),
        choice("fx.trailStyle", "Style", "trailStyle", "How the trails look"),
        choice("fx.trailColor", "Color", "trailColor", "Color of the trails"),
        choice("fx.trailLength", "Length", "trailLength", "How long the trails stay"),
        choice("fx.trailWidth", "Width", "trailWidth", "How thick the trails are"),
        mod("fx.sparkle", "Sparkle Hands", "fxSparkle", "Move faster for more sparkles"),
        mod("fx.glow", "Hand Glow", "fxGlow", "Your hands shine"),
        mod("fx.link", "Hand Lightning", "fxLink", "Bring your hands together"),
        mod("fx.hit", "Hit Burst", "fxHit", "Pops when your hand hits something"),
        choice("fx.hitStyle", "Hit Style", "hitStyle", "What comes out of a hit"),
        mod("fx.hoops", "Speed Rings", "fxHoops", "Rings show up when you go fast"),
        mod("fx.click", "Click Sparks", "fxClick", "Sparks when you press a button"),
      ],
    },
    Cosmetics: {
      icon: icon.CAPE, tip: "Capes for your back", main: "cape", watch: () => ctx.capes.mine.map(c => c.id).join("|"),
      items: () => {
        const wear = { ready: () => world.can("capes") }, tell = { ready: () => world.can("share") }, own = () => ctx.capes.mine.some(c => c.id === s.capeId);
        return [
          mod("cape", "Cape", "cape", "Hangs on your back and swings when you move", wear),
          ...[...CAPES, ...ctx.capes.mine].map((c): Item => ({
            id: `cape.${c.id}`, label: c.name, tip: c.tip, swatch: () => c.swatch, on: () => s.cape && s.capeId === c.id, ...wear,
            act: () => { s.cape = !(s.cape && s.capeId === c.id); if (!s.cape) return; s.capeId = c.id; ctx.capes.show(); if (s.share && c.file) ctx.say("Only you see your own pictures"); },
          })),
          { id: "cape.show", label: "Show My Cape", tip: "Hangs it in front of you for a moment", ...wear, act: () => { if (s.cape) ctx.capes.show(); else ctx.say("Pick a cape first"); } },
          choice("cape.size", "Cape Size", "capeSize", "How long your cape is", wear),
          choice("cape.gap", "Cape Distance", "capeGap", "Change this when it goes into your back", wear),
          choice("cape.high", "Cape Height", "capeHigh", "Change this when it hangs too low", wear),
          flag("cape.others", "Capes of Others", "capeOthers", "Shows the capes of people who share theirs", { ready: () => world.can("capes") && world.can("players") }),
          mod("share", "Share Cosmetics", "share", "Everyone in your private lobby can see your client tag", { ...tell, side: () => (s.share && !s.sharePubs && ctx.room()?.priv === false ? "Private" : ""),
            act: () => { s.share = !s.share; if (!s.share) s.sharePubs = false; ctx.say(!s.share ? "Nobody can see it anymore" : own() ? "Only you see your own pictures" : "Your client tag is visible now"); } }),
          mod("share.pubs", "Share in Pubs Too", "sharePubs", "Everyone in a public lobby can see your client tag", { ...tell, act: () => { s.sharePubs = !s.sharePubs; if (s.sharePubs) s.share = true; ctx.say(s.sharePubs ? "Everyone in public lobbies sees it now" : "Private lobbies only"); } }),
          part("share.menu", "Share My Menu", "share", "shareMenu", "Other LibPaste users see your open menu", tell),
          flag("menu.others", "Menus of Others", "menuOthers", "Shows the open menus of people who share theirs", { ready: () => world.can("players") }),
        ];
      },
    },
    Knives: {
      icon: icon.KNIFE, tip: "Only for looks and they hit nobody", main: "knife",
      items: () => [
        mod("knife", "Knife", "knife", "Holds a knife in your hand"),
        ...KINDS.map((k, i): Item => ({ id: `knife.${k.id}`, label: k.name, tip: k.tip, on: () => s.knife && s.knifeKind === i, act: () => { s.knife = !(s.knife && s.knifeKind === i); s.knifeKind = i; } })),
        ...PAINTS.map((p, i): Item => ({ id: `knife.skin.${p.id}`, label: `${p.name} Skin`, tip: p.tip, swatch: () => (i ? p.swatch : [palette(themeOf(s), 1).edge, p.swatch[1]]), on: () => s.knifeSkin === i, act: () => { s.knifeSkin = i; s.knife = true; } })),
        choice("knife.hand", "Hand", "knifeHand", "Which hand holds it"),
        choice("knife.grip", "Grip", "knifeGrip", "Which way the blade points"),
        choice("knife.size", "Knife Size", "knifeSize", "How big it is"),
        choice("knife.button", "Button", "knifeButton", "Tap it for the trick and hold it to look at the knife"),
        { id: "knife.spin", label: "Play Trick", tip: "Same as a tap on the button", ready: () => s.knife, act: () => ctx.knife("spin") },
        { id: "knife.look", label: "Inspect", tip: "Same as holding the button", ready: () => s.knife, act: () => ctx.knife("inspect") },
        { id: "knife.move", label: "Move Knife", tip: "Grab it with the grip of your other hand and put it where you like it", ready: () => s.knife, on: () => ctx.hold.moving, act: () => ctx.hold.toggle() },
        { id: "knife.reset", label: "Put It Back", tip: "The knife goes back to where it normally sits", ready: () => s.knife && ctx.hold.moved, act: () => ctx.hold.reset() },
        flag("knife.throw", "Knife Throw", "knifeThrow", s.knifeButton === 2 ? "Hold your trigger and swing and let go" : "Hold your grip and swing and let go"),
        choice("knife.stay", "Stays For", "knifeStay", "A quick tap on the same button brings all of them back"),
        choice("knife.drip", "Drip Style", "drip", "Little cartoon drops when a knife sticks in a gorilla"),
        flag("knife.clash", "Knife Clash", "knifeClash", "Sparks when your knife hits the one of another LibPaste user"),
        flag("knife.trail", "Blade Trail", "knifeTrail", "A fast blade leaves some light behind"),
        flag("knife.sound", "Knife Sounds", "knifeSound", "Short metal sounds that only you hear", { ready: () => world.can("sounds") }),
        flag("knife.others", "Knives of Others", "knifeOthers", "Shows the knives of people who share theirs", { ready: () => world.can("players") }),
        flag("knife.share", "Share Cosmetics", "share", "Other LibPaste users in private lobbies see your knife and cape", { ready: () => world.can("share"), act: () => { s.share = !s.share; if (!s.share) s.sharePubs = false; } }),
      ],
    },
    Fun: {
      icon: icon.BALL8, tip: "Silly stuff that only you see and hear", news: ["fun.tagsound", "fun.tagkind", "fun.feed"],
      items: () => [
        mod("fun.boop", "Boop", "boop", "Touch someone's nose", { ready: () => world.can("players") }),
        mod("fun.ball", "Magic 8 Ball", "ball8", "Hold grip on your menu hand and shake it"),
        mod("fun.tagawp", "TagAWP", "tagAwp", "Plays the AWP shot when you tag another player"),
        choice("fun.tagawpmode", "mode", "tagAwpMode", "TagAWP plays only for you. TagAWPvoice sends it through your voice chat"),
        mod("fun.tagsound", "Tag Sound", "tagSound", "Only you hear it when you tag someone", { ready: () => world.can("tagged") && world.can("players") && world.can("sounds") }),
        choice("fun.tagkind", "Sound", "tagSoundKind", "Press to hear the next one", { ready: () => world.can("sounds"), act: () => kind(1), less: () => kind(-1) }),
        mod("fun.feed", "Kill Feed", "killFeed", () => (ctx.practice() ? "Who tagged who" : "Your own tags and everyone else in private rooms"), { ready: () => world.can("tagged") && world.can("players") }),
        { id: "fun.games", label: "Board Games", tip: "Chess and Tic Tac Toe on any flat spot", page: "Games" },
        info("fun.hold", "Hold Grip", () => (s.rightHand ? "Right" : "Left")),
        info("fun.shake", "Shake Hand", () => "Answer"),
      ],
    },
    Emotes: {
      icon: icon.DANCE, tip: "Your gorilla dances and everyone in the room sees it", main: "emotes", watch: () => `${ctx.emotes.now}`,
      items: () => [
        flag("emotes.on", "Emote Wheel", "emotes", () => (world.can("stick") ? `Click your ${s.emoteStick ? "right" : "left"} stick and point at one` : "This game version cannot read the stick so use the list")),
        ...EMOTES.map((e): Item => ({ id: `emotes.${e.id}`, label: e.name, tip: e.tip, on: () => ctx.emotes.now === e.id, act: () => (ctx.emotes.now === e.id ? ctx.emotes.stop() : ctx.emotes.play(e.id)) })),
        choice("emotes.stick", "Opens With", "emoteStick", "Click it to open the wheel and to stop"),
        flag("emotes.sound", "Emote Beats", "emoteSound", "Every dance has its own little beat that only you hear", { ready: () => world.can("sounds") }),
        flag("emotes.others", "Emotes of Others", "emoteOthers", "Shows the dances of other LibPaste users", { ready: () => world.can("players") }),
        flag("emotes.share", "Share Cosmetics", "share", "Other LibPaste users in private lobbies see your copy dance too", { ready: () => world.can("share"), act: () => { s.share = !s.share; if (!s.share) s.sharePubs = false; } }),
      ],
    },
    Games: {
      icon: icon.PAWN, tip: "Grab the pieces with your grip", title: () => "Board Games",
      watch: () => `${ctx.games.active}`,
      items: () => [
        { id: "games.chess", label: "Place Chess", tip: "Point at a flat spot and pull the trigger", on: () => ctx.games.active === "c", act: () => ctx.games.place("c") },
        { id: "games.tic", label: "Place Tic Tac Toe", tip: "Point at a flat spot and pull the trigger", on: () => ctx.games.active === "t", act: () => ctx.games.place("t") },
        choice("games.foe", "Against", "gameFoe", "Counts for the next board. Friends need LibPaste and a private room"),
        info("games.status", "Game", () => ctx.games.status),
        { id: "games.again", label: "New Game", tip: "Starts over and you swap sides", ready: () => !!ctx.games.active, act: () => { if (!ctx.games.again()) ctx.say("Your friend has to do that"); } },
        { id: "games.leave", label: "Put Away", tip: "Takes your board away or leaves the one of a friend", ready: () => !!ctx.games.active, act: () => ctx.games.leave() },
        choice("games.size", "Board Size", "boardSize", "Counts for the next board"),
        choice("games.look", "Board Look", "boardLook", "Only changes how you see it"),
        flag("games.others", "Boards of Others", "boardOthers", "Shows the boards of other LibPaste users", { ready: () => world.can("players") }),
      ],
    },
    World: {
      icon: icon.SUN, tip: "Time and weather only you see", title: () => "Time and Weather",
      items: () => {
        const time = { ready: () => world.can("time") }, sky = { ready: () => world.can("weather") };
        return [
          radio("world.sunrise", "Sunrise", "time", 1, "Only changes the time for you", time),
          radio("world.morning", "Morning", "time", 2, "Only changes the time for you", time),
          radio("world.noon", "Noon", "time", 3, "Only changes the time for you", time),
          radio("world.sunset", "Sunset", "time", 4, "Only changes the time for you", time),
          radio("world.night", "Night Time", "time", 5, "Only changes the time for you", time),
          radio("world.clear", "No Rain", "weather", 1, "Only changes the weather for you", sky),
          radio("world.rain", "Rain", "weather", 2, "Only changes the weather for you", sky),
        ];
      },
    },
    Emojis: {
      icon: icon.SMILE, tip: "Pick your own little picture", title: () => "My Emoji",
      items: () => [
        ...EMOJIS.map((e): Item => ({ id: `emoji.${e.id}`, label: e.name, tip: "LibPaste users see it on you with Share Cosmetics on", on: () => s.emoji === e.id, act: () => { s.emoji = s.emoji === e.id ? "" : e.id; } })),
        flag("emoji.lucky", "Emoji for Everyone", "tagLucky", "Everyone without one gets a lucky one that only you see"),
        flag("emoji.share", "Share Cosmetics", "share", "Other LibPaste users in private lobbies see it", { ready: () => world.can("share"), act: () => { s.share = !s.share; if (!s.share) s.sharePubs = false; } }),
      ],
    },
    Skies: {
      icon: icon.MOON, tip: "Moving skies that only you see", main: "sky",
      watch: () => `${ctx.skies.mine.map(m => m.id).join("|")}/${s.sky && s.skyId === "blocks"}`,
      items: () => {
        const ready = () => world.can("capes"), pick = (id: string) => ({ on: () => s.sky && s.skyId === id, act: () => { s.sky = !(s.sky && s.skyId === id); s.skyId = id; }, ready });
        return [
          mod("sky", "Animated Sky", "sky", "Swaps the sky on your own screen", { ready }),
          ...(s.sky && s.skyId === "blocks" ? [choice("sky.time", "Time", "skyTime", "A whole day takes 6 minutes on Cycle", { ready })] : []),
          ...SKIES.map((k): Item => ({ id: `sky.${k.id}`, label: k.name, tip: k.tip, ...pick(k.id) })),
          ...ctx.skies.mine.map((m): Item => ({ id: `sky.${m.id}`, label: m.name, tip: "Your own picture and it turns slowly", ...pick(m.id) })),
          { id: "sky.own", label: "Add Your Own", tip: "360 pictures go in the skies folder", act: () => ctx.say("Put 360 pictures in the skies folder and start again") },
        ];
      },
    },
    Soundboard: {
      icon: icon.TALK, tip: "Plays through your voice chat in any room",
      watch: () => `${ctx.clips.mine.map(m => m.id).join("|")}/${ctx.clips.playing}/${ctx.clips.turn()}`,
      items: () => {
        const ready = () => world.can("soundboard");
        return [
          { id: "clips.refresh", label: "Refresh Sounds", tip: "Look in the sounds folder again and reload the sound buttons", act: () => ctx.clips.refresh() },
          { id: "clips.fixmic", label: "Fix Microphone", tip: "Restarts the microphone and voice chat if a sound stopped going through", act: () => ctx.clips.fixMic() },
          ...ctx.clips.mine.map((m): Item => ({ id: `clip.${m.id}`, label: () => ctx.clips.title(m.name), tip: "Press again to stop it", on: () => ctx.clips.playing === m.id, act: () => ctx.clips.press(m.id), ready })),
          choice("clips.power", "Clip Volume", "clipPower", "Loud is louder for other players and stays the same for you", { ready }),
          flag("clips.hear", "Hear It Too", "clipHear", "Also plays it on your own headset", { ready }),
          { id: "clips.own", label: "Add Your Own", tip: "MP3 and WAV files go in the sounds folder, then press Refresh Sounds", act: () => ctx.say("Put MP3 or WAV files in the sounds folder, then press Refresh Sounds") },
        ];
      },
    },
    "Map Light": {
      icon: icon.BULB, tip: "The whole map in your colors", main: "light",
      items: () => [
        mod("light", "Map Lighting", "mapLight", "Colors the whole map on your own screen"),
        choice("light.color", "Color", "lightColor", "Theme follows your menu colors live"),
        choice("light.power", "Strength", "lightPower", "How strong the color is"),
        choice("light.way", "Style", "lightWay", "Game Lights only work in private rooms and Tint works everywhere", { ready: () => world.can("light") }),
        train("light.full", "Fullbright", "fullbright", "Everything is bright and nothing is dark", { ready: () => world.can("light") }),
      ],
    },
    Boards: {
      icon: icon.BOARD, tip: "Your own text on the boards", main: "boards",
      items: () => [
        mod("boards", "Custom Boards", "boards", "Only your own screen shows it", { ready: () => world.can("boards") }),
        { id: "boards.text", label: "Change Text", tip: () => s.boardText, page: "Board Text" },
        info("boards.count", "Boards Found", () => { if (!s.boards) return "Off"; const n = world.boardCount(); return n === null ? "Looking" : `${n}`; }),
      ],
    },
    "Board Text": {
      icon: icon.PENCIL, tip: "Only you see it", hidden: true, typing: "Write something", digits: true, space: true, max: 40, start: () => s.boardText.toUpperCase().slice(0, 40),
      items: () => { const typed = ctx.typed().trim(); return typed ? [{ id: "boards.save", label: "Save Text", tip: "Puts it on the boards", act: () => { s.boardText = typed; s.boards = true; ctx.say("It is on the boards now"); ctx.back(); } }] : []; },
    },
    HUD: {
      icon: icon.SCREEN, tip: "Info that floats in front of you", main: "hud",
      items: () => [
        mod("hud", "HUD", "hud", "A small bar at the top of your view"),
        flag("hud.logo", "Spinning LP", "hudLogo", "The glowing LP at the top of your view"),
        part("hud.fps", "HUD FPS", "hud", "hudFps", "Your FPS on the bar"),
        part("hud.ping", "HUD Ping", "hud", "hudPing", "Your ping on the bar", { ready: () => world.can("ping") }),
        part("hud.clock", "HUD Clock", "hud", "hudClock", "The real time on the bar"),
        part("hud.battery", "HUD Battery", "hud", "hudBattery", "Headset battery on the bar", { ready: () => world.can("battery") }),
        part("hud.speed", "HUD Speed", "hud", "hudSpeed", "How fast you move right now"),
        part("hud.players", "HUD Players", "hud", "hudPlayers", "How many players are in the room"),
        part("hud.room", "HUD Room Code", "hud", "hudRoom", "The room code on the bar"),
        mod("hud.mods", "Mod List", "hudMods", "Lists every mod that is on"),
        mod("hud.timer", "Stopwatch", "hudTimer", "Starts at zero every time you turn it on"),
      ],
    },
    Room: {
      icon: icon.DOOR, tip: "The room you are in",
      items: () => [
        info("room.code", "Code", code),
        info("room.players", "Players", () => { const r = ctx.room(); return r ? `${r.players} / ${r.max}` : "0"; }),
        info("room.mode", "Mode", () => { const r = ctx.room(); return r ? `${r.mode}${r.priv ? " Private" : ""}` : "None"; }),
        info("room.region", "Region", () => ctx.room()?.region || "None"),
        info("room.ping", "Ping", () => { const p = ctx.room() ? world.ping() : null; return p === null ? "None" : `${p} ms`; }),
        { id: "room.leave", label: "Leave Room", tip: "Leaves the room", act: () => ctx.leave(), ready: () => world.can("leave") },
        { id: "room.rejoin", label: "Rejoin Last Room", tip: () => (s.rooms[0] ? `Goes back to ${codeHidden(s) ? "your last room" : s.rooms[0]}` : "You were not in a room yet"),
          act: () => (s.rooms[0] ? ctx.join(s.rooms[0]) : ctx.say("No last room yet")), ready: () => world.can("join") },
        { id: "room.codes", label: "Past Codes", tip: "Every room you were in", page: "Codes" },
        { id: "room.join", label: "Join by Code", tip: "Type a room code", page: "Join", ready: () => world.can("join") },
        mod("room.joins", "Join Alerts", "joins", "Tells you when someone joins", seePlayers),
        mod("room.leaves", "Leave Alerts", "leaves", "Tells you when someone leaves", seePlayers),
        flag("room.friends", "Friend Alerts", "friendAlert", "Tells you when a friend is in your room", seePlayers),
        flag("room.notes", "Note Alerts", "noteAlert", "Shows your note when that player joins", seePlayers),
        mod("room.hide", "Hide Room Code", "hideCode", "Good for recording"),
        mod("room.streamer", "Streamer Mode", "streamer", "Hides room codes and all names in this menu"),
      ],
    },
    Codes: {
      icon: icon.CLOCK, tip: "Rooms you were in", title: () => "Past Codes", empty: "Rooms show up here once you were in one", loose: true,
      watch: () => visits(s).map(v => v.code + v.kept).join() + codeHidden(s) + ctx.room()?.code,
      items: () => {
        const all = visits(s), here = ctx.room()?.code;
        return [
          ...all.map(v => ({
            id: `code.${v.code}`, label: roomName(v.code), page: "Code", side: () => (v.code === here ? "Here now" : ago(visits(s).find(o => o.code === v.code)?.last ?? 0, ctx.now())), badge: () => (v.kept ? icon.STAR : null),
            tip: () => (v.names.length && !s.streamer ? `With ${v.names.slice(-3).reverse().join(" and ")}` : [v.first ? (v.priv ? "Private" : "Public") : "", v.mode].filter(Boolean).join(" ") || "Press for more"), act: () => { visited = v.code; sure = 0; },
          })),
          ...(all.some(v => !v.kept) ? [{ id: "codes.clear", label: () => (ctx.now() < sure ? "Press Again to Forget" : "Forget All Codes"), tip: "The ones you keep stay", act: () => { if (ctx.now() >= sure) { sure = ctx.now() + 4000; return; } sure = 0; forget(s); ctx.say("All forgotten"); } }] : []),
        ];
      },
    },
    Code: {
      icon: icon.CLOCK, tip: "If everyone left you end up in an empty room", hidden: true, title: () => (visited ? roomName(visited) : "Gone"), empty: "You forgot this one", loose: true, watch: () => { const v = trip(); return v ? `${v.kept}${v.names}${codeHidden(s)}` : "gone"; },
      items: () => {
        const v = trip();
        if (!v) return [];
        return [
          { id: "code.join", label: "Join This Room", tip: "If everyone left you end up in an empty room", act: () => ctx.join(v.code), ready: () => world.can("join") },
          { id: "code.keep", label: "Keep This Code", tip: "It stays on the list no matter what", on: () => !!trip()?.kept, act: () => { keep(s, v.code, !trip()?.kept); } },
          { id: "code.forget", label: "Forget This Code", tip: "Takes it off the list", act: () => { forget(s, v.code); ctx.say("Forgotten"); ctx.back(); } },
          info("code.last", "Last Time", () => (ctx.room()?.code === v.code ? "Here now" : ago(trip()?.last ?? 0, ctx.now()))),
          ...(v.first ? [info("code.stay", "Stayed For", () => { const o = trip() ?? v, m = Math.round((o.last - o.first) / 60000); return m < 1 ? "Under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }),
            info("code.type", "Type", () => (v.priv ? "Private" : "Public")), info("code.mode", "Mode", () => v.mode || "?"), info("code.region", "Region", () => v.region || "?")] : []),
          ...(s.streamer ? [] : v.names.slice().reverse().map((n, i) => info(`code.name${i}`, i ? "And" : "You Met", () => n))),
        ];
      },
    },
    Join: {
      icon: icon.DOOR, tip: "Type a code and press join", hidden: true, title: () => "Join Room", typing: "Room code", digits: true, hide: () => s.streamer,
      items: () => {
        const typed = ctx.typed().trim().toUpperCase();
        const go = (code: string, label: string): Item => ({ id: `join.${code}`, label, tip: "Goes to that room", act: () => ctx.join(code) });
        return [...(typed ? [go(typed, s.streamer ? "Join This Room" : `Join ${typed}`)] : []), ...s.rooms.filter(r => r !== typed).slice(0, typed ? 2 : 3).map(r => go(r, codeHidden(s) ? "Recent Room" : `Recent: ${r}`))];
      },
    },
    Themes: {
      icon: icon.DROP, tip: "Pick your colors",
      items: () => THEMES.map(t => ({
        id: `theme.${t.name}`, label: t.name, tip: t.name === DEFAULTS.theme ? "The default look" : `The ${t.name} look`,
        swatch: () => [hex(t.edge), hex(t.edge2)] as [Rgba, Rgba], on: () => !skinOf(s).theme && s.theme === t.name,
        // A skin with its own colors would hide the theme.
        act: () => { s.theme = t.name; if (skinOf(s).theme) { s.skin = 0; ctx.say("Back to the Classic skin"); } },
      })),
    },
    Settings: {
      icon: icon.GEAR, tip: "Make it yours", main: "set.dock",
      items: () => [
        flag("set.dock", "Dock Menu", "dock", "It floats and you point and press the trigger", {
          ready: () => world.can("pointer"),
          act: () => { s.dock = !s.dock; ctx.say(s.dock ? "Point and press the trigger" : "Back on your hand"); },
        }),
        flag("set.follow", "Follow Me", "follow", "The docked menu floats after you and waits while you point at it", {
          ready: () => world.can("pointer"), act: () => { s.follow = !s.follow; if (s.follow && !s.dock) { s.dock = true; ctx.say("Dock Menu is on now too"); } },
        }),
        flag("set.wheel", "Quick Wheel", "wheel", () => `Hold ${s.rightHand ? "A" : "X"} to pick a favorite without the menu`, { ready: () => world.can("wheel") }),
        choice("set.breaks", "Break Reminder", "breaks", "Tells you when it is time to chill"),
        choice("set.size", "Menu Size", "size", "How big the menu is"),
        choice("set.depth", "Thickness", "depth", "How thick the menu is"),
        { id: "set.hand", label: () => (s.rightHand ? "Hand: Right (B)" : "Hand: Left (Y)"), tip: "Which hand holds the menu", act: () => { s.rightHand = !s.rightHand; } },
        { id: "set.open", label: () => (s.toggleOpen ? "Open: Tap" : "Open: Hold"), tip: () => (s.dock ? "A docked menu always opens with a tap" : "Hold the button or tap it"), act: () => { s.toggleOpen = !s.toggleOpen; } },
        { id: "set.angle", label: () => (s.faceMe ? "Angle: Face Me" : "Angle: Hand"), tip: "Use Face Me if the angle feels wrong", act: () => { s.faceMe = !s.faceMe; } },
        flag("set.haptics", "Haptics", "haptics", "A small buzz when you press"),
        flag("set.sound", "Click Sound", "sound", "Only you hear it"),
        choice("set.soundId", "Sound", "soundId", "Crystal has a sound for everything", pick("soundId", next => next(), () => CHOICES.soundId.map((_, i) => i).slice(0, world.can("sounds") ? undefined : 4))),
        flag("set.join", "Join Sound", "joinSound", "A short sound when LibPaste is ready", { ready: () => world.can("sounds") }),
        { id: "set.intro", label: "Play Intro", tip: "The animation from the first start", act: () => ctx.intro() },
        flag("set.flow", "Flowing Outlines", "flow", "The outlines move through the colors"),
        flag("set.motion", "Animations", "motion", "Pop in and pop out"),
        flag("set.drop", "Drop on Close", "drop", "The menu falls down when you let go"),
        choice("set.dockColor", "Dock Colors", "dockColor", "Black and white or your theme"),
        choice("set.glass", "Glass", "glass", "Makes the menu see through"),
        flag("set.hints", "Hints", "hints", "The small text at the bottom"),
        { id: "set.reset", label: "Reset Settings", tip: "Everything back to normal", act: () => {
          Object.assign(s, DEFAULTS, Object.fromEntries(MINE.map(k => [k, s[k]])));
          ctx.say("Settings reset");
        } },
      ],
    },
    Practice: {
      icon: icon.TARGET, tip: () => waits() ?? "Get better at the game", title: () => "Practice",
      items: () => {
        const tag = { ready: () => world.can("tagged") && world.can("players") }, touch = { ready: () => world.can("touch") };
        return [
          train("train.leaves", "No Leaves", "noLeaves", "Hides the leaves so you see the branches", { ready: () => world.can("leaves") }),
          train("train.branches", "Branch Highlight", "branches", "Branches close to you glow so you see the routes"),
          train("train.fog", "Fog Off", "noFog", "No fog and no rain so you see far", { ready: () => world.can("fog") || world.can("weather") }),
          train("train.ring", "Sound Ring", "soundRing", "Lights up on the side where you would hear a tagger", tag),
          train("train.near", "Tagger Distance", "tagDistance", "Meters to the closest tagger when they are close", tag),
          train("train.flash", "Tag Flash", "tagFlash", "The edge flashes when someone new gets tagged", tag),
          train("train.timer", "Route Timer", "routeTimer", "Times you from your start to your finish"),
          train("train.ghost", "Ghost Run", "ghost", "Race against your best run of today"),
          { ...spot("route.start", "Set Start Here", "Starts when you leave the green circle", () => { const h = world.head(); if (h) { ctx.route.setStart(h.pos); if (!s.ghost) s.routeTimer = true; ctx.say(ctx.route.finish ? "New start is set" : "Now go and set a finish"); } }), shape: () => "flag" },
          { ...spot("route.finish", "Set Finish Here", "The time stops in the pink circle", () => { const h = world.head(); if (h) { ctx.route.setFinish(h.pos); if (!s.ghost) s.routeTimer = true; ctx.say(ctx.route.start ? "Go back to the start and run" : "Now go and set a start"); } }), shape: () => "trophy" },
          train("train.speed", "Speed Graph", "speedGraph", "Red parts are where you lose speed"),
          train("train.hands", "Hand Path", "handPath", "Shows where your hands hit", touch),
          train("train.jumps", "Jump Stats", "jumpStats", "How far and how high your last jump went", touch),
          { id: "route.clear", label: "Delete Route", tip: "Start and finish and all times are gone", act: () => { ctx.route.clear(); ctx.say("Route deleted"); } },
          info("route.best", "Best Times", () => ctx.route.times.map(time).join("  ") || "None"),
          info("train.far", "Farthest Jump", () => (ctx.farthest() ? `${ctx.farthest().toFixed(1)} m` : "None")),
        ];
      },
    },
    Lidar: {
      icon: icon.SCAN, tip: () => waits() ?? "The whole map turns into dots", title: () => "Lidar", main: "lidar",
      items: () => [
        train("lidar", "Lidar", "lidar", "Everything goes dark and you see with dots", { ready: () => world.can("lidar") }),
        spot("lidar.sweep", "Big Scan", "Scans everything around you once", () => { if (ctx.lidar.on) { ctx.lidar.sweep(); ctx.say("Scanning"); } else s.lidar = true; }),
        flag("lidar.auto", "Auto Scan", "lidarAuto", "Off means you only see what you scan yourself"),
        choice("lidar.color", "Colors", "lidarColor", "How the dots get their color"),
        choice("lidar.dots", "Dots", "lidarDots", "More dots look better and need more power"),
        choice("lidar.size", "Dot Size", "lidarSize", "How big one dot is"),
        flag("lidar.people", "Show Players", "lidarPeople", "Players that you can see get dots too"),
        { id: "lidar.clear", label: "Clear Dots", tip: "Everything goes dark again", act: () => { ctx.lidar.clear(); ctx.say("All dots are gone"); } },
        info("lidar.trigger", "Hold Trigger", () => "Spray"),
        info("lidar.grip", "Squeeze Grip", () => "Big Scan"),
        info("lidar.count", "Dots Now", () => `${ctx.lidar.count}`),
      ],
    },
    Performance: {
      icon: icon.GAUGE, tip: "Make the game run smoother", main: "perf.low",
      items: () => {
        const rates = ctx.perf.rates;
        return [
          mod("perf.low", "Low Power", "lowPower", "Everything low so the battery lasts longer"),
          { id: "perf.rate", label: () => `Refresh Rate: ${s.rate && !rates.includes(RATES[s.rate]) ? "Game" : CHOICES.rate[s.rate]}`, tip: () => (rates.length ? `Your headset allows ${rates.join(" ")}` : "Your headset does not tell what it allows"), ready: () => world.can("rate"),
            // Only goes through the ones that the headset has.
            options: CHOICES.rate, ...pick("rate", calm, () => [0, ...RATES.map((r, i) => (r && rates.includes(r) ? i : -1)).filter(i => i > 0)]) },
          choice("perf.limit", "FPS Limit", "fpsLimit", "Caps your FPS and never goes below 60", pick("fpsLimit", calm)),
          choice("perf.sharp", "Resolution", "resolution", "Lower is smoother and higher is sharper", { ready: () => world.can("resolution"), ...pick("resolution", calm) }),
          mod("perf.boost", "Auto Boost", "boost", "Turns down the visuals when your FPS drop"),
          mod("perf.graph", "FPS Graph", "fpsGraph", "Shows drops while they happen"),
          info("perf.fps", "FPS", () => `${ctx.fps()}`),
          info("perf.now", "Refresh Rate", () => { const hz = world.rate(); return hz === null ? "?" : `${hz} Hz`; }),
          info("perf.level", "Visuals", () => ctx.perf.level),
        ];
      },
    },
    Music: {
      icon: icon.NOTE, tip: "What plays in your browser or Spotify", main: "music",
      watch: () => { const m = ctx.music; return `${m.song?.playing}${!!m.song}${m.helper}`; },
      items: () => {
        const m = ctx.music, press = (order: Order, done: string) => () => { ctx.say(!s.music ? "Turn on the Music Player first" : m.press(order, ctx.now()) ? done : "Start the menu again with run-android.sh"); };
        const now = (f: (song: Song) => string) => () => (!s.music ? "Off" : m.song ? f(m.song) : m.helper ? "Nothing plays" : "Waiting");
        return [
          mod("music", "Music Player", "music", "Shows and controls what plays outside of the game"),
          { id: "music.play", label: m.song?.playing ? "Pause" : "Play", tip: "Play or pause", shape: () => (m.song?.playing ? "pause" : "play"), act: press("play-pause", m.song?.playing ? "Paused" : "Playing") },
          { id: "music.next", label: "Next Song", tip: "Not every website can do that", act: press("next", "Next song") },
          { id: "music.previous", label: "Last Song", tip: "Not every website can do that", act: press("previous", "Last song") },
          part("music.watch", "Music Watch", "music", "watch", "Look at your wrist like at a watch to see the song"),
          flag("music.hud", "Song on HUD", "musicHud", "Shows the song at the bottom of your view"),
          info("music.title", "Song", now(song => readable(song.title) || "Playing")),
          info("music.artist", "Artist", now(song => readable(song.artist) || "Unknown")),
          info("music.app", "From", now(song => song.app)),
        ];
      },
    },
    Profiles: {
      icon: icon.SAVE, tip: "Swap your whole setup with one press",
      items: () => [
        ...profiles.SLOTS.map((name): Item => ({
          id: `profile.${name}`, label: name, tip: () => (saving ? `Saves everything into ${name}` : profiles.tipOf(s, name)), on: () => profiles.matches(s, name), side: () => (saving ? "Save" : profiles.has(s, name) ? "" : "Empty"),
          act: () => {
            if (saving) { saving = false; profiles.save(s, name); ctx.say(`Saved in ${name}`); } else ctx.say(profiles.load(s, name) ? `${name} is on` : "Nothing in there yet");
          },
        })),
        { id: "profile.save", label: () => (saving ? "Cancel" : "Save My Setup"), tip: "Press this and then the profile", act: () => { saving = !saving; if (saving) ctx.say("Now press a profile"); } },
        { id: "profile.reset", label: "Forget Saved Ones", tip: "Comp and Chill and Recording go back to normal", act: () => { s.profiles = []; saving = false; ctx.say("Profiles are back to normal"); } },
      ],
    },
    Skins: {
      icon: icon.BRUSH, tip: "Swap the whole look", title: () => "Menu Skins",
      items: () => SKINS.map((k, i) => ({
        id: `skin.${k.name}`, label: k.name, tip: k.tip, on: () => s.skin === i, act: () => { s.skin = i; },
        swatch: () => { const c = palette(k.theme ?? s.theme, 1); return [c.edge, c.edge2] as [Rgba, Rgba]; },
      })),
    },
    Friends: {
      icon: icon.HEART, tip: "People you starred or wrote about", empty: "Open a player and add them", loose: true, watch: () => everyone(s).map(p => p.id + p.friend + p.text).join("|") + s.streamer,
      items: () => {
        const here = new Set(ctx.players().map(p => p.id));
        return everyone(s).map(p => ({ id: `person.${p.id}`, label: called(p), page: "Person", side: () => (here.has(p.id) ? "Here" : ""), badge: () => (p.friend ? icon.STAR : null), tip: p.text ? `Note: ${p.text}` : "Press for more", act: () => { person = p.id; } }));
      },
    },
    Person: {
      icon: icon.HEART, tip: "Only you can see this", hidden: true, title: () => { const p = known(); return p ? called(p) : "Gone"; }, empty: "Nothing saved about them anymore", loose: true, watch: () => { const p = known(); return p ? `${p.friend}${p.text}` : ""; },
      items: () => {
        const p = known();
        return !p ? [] : [
          info("person.note", "Note", () => known()?.text || "None"),
          { id: "person.friend", label: "Friend", tip: "Tells you when they join your room", on: () => !!known()?.friend, act: () => { const now = known(); if (now) setFriend(s, now.id, now.name, !now.friend); } },
          { id: "player.note", label: p.text ? "Edit Note" : "Write a Note", tip: "You see it again the next time you meet", ...write(p) },
        ];
      },
    },
    Note: {
      icon: icon.PENCIL, tip: "Only gets saved on your headset", hidden: true, title: () => "Player Note", typing: "Write something", digits: true, space: true, max: 40, start: () => (writing ? noteOf(s, writing.id).toUpperCase() : ""),
      items: () => {
        const p = writing, typed = ctx.typed().trim(), old = p ? noteOf(s, p.id) : "";
        if (!p) return [];
        const nice = typed.charAt(0).toUpperCase() + typed.slice(1).toLowerCase();
        return [
          ...(typed ? [{ id: "note.save", label: "Save Note", tip: "You see it again the next time you meet", act: () => { setNote(s, p.id, p.name, nice); ctx.say("Note saved"); ctx.back(); } }] : []),
          ...(old ? [{ id: "note.delete", label: "Delete Note", tip: "Takes the note away", act: () => { setNote(s, p.id, p.name, ""); ctx.say("Note deleted"); ctx.back(); } }] : []),
        ];
      },
    },
    Session: {
      icon: icon.CHART, tip: "What happened since you started", title: () => "Session Stats",
      items: () => [
        info("session.time", "Time Played", () => duration(ctx.now() - ctx.session.since)),
        info("session.rooms", "Rooms Joined", () => `${ctx.session.rooms}`),
        info("session.tagged", "Got Tagged", () => (world.can("tagged") ? `${ctx.session.tagged}` : "?")),
        info("session.meters", "Distance", () => (ctx.session.meters < 1000 ? `${Math.round(ctx.session.meters)} m` : `${(ctx.session.meters / 1000).toFixed(2)} km`)),
        info("session.fastest", "Top Speed", () => `${ctx.session.fastest.toFixed(1)} m/s`),
        { id: "session.reset", label: "Start Over", tip: "All of these go back to zero", act: () => { ctx.session.reset(ctx.now()); ctx.say("Stats are back to zero"); } },
      ],
    },
    "Heads Up": {
      icon: icon.INFO, tip: "Read this first", hidden: true, loose: true,
      items: () => [
        info("heads.what", "This is NOT a cheat", () => ""),
        info("heads.none", "No fly or long arms", () => ""),
        info("heads.why", "Here to be unfair?", () => ""),
        info("heads.bye", "Then uninstall it now", () => ""),
        { id: "heads.ok", label: "Got It", tip: "It only asks once", act: () => { s.told = true; ctx.home(); } },
      ],
    },
    Info: {
      icon: icon.INFO, tip: "About this menu",
      items: () => [
        info("info.version", "Build Version", () => (DEV ? `${VERSION} Dev Build ${DEV}` : VERSION)),
        { id: "info.heads", label: "Not a Cheat Menu", tip: "Shows the first message again", page: "Heads Up" },
        info("info.tag", "Tag Code", () => codeOf(ctx.players().find(p => p.local)?.id ?? "") || "Join a room"),
        info("info.discord", "Discord", () => "dsc.gg/libpaste"),
        info("info.clock", "Time", () => clock(new Date(ctx.now()))),
        info("info.session", "Session", () => duration(ctx.now() - ctx.about().started)),
        info("info.cost", "Menu Cost", () => ctx.about().cost),
        info("info.game", "Game", () => ctx.about().game),
        info("info.unity", "Unity", () => ctx.about().unity),
      ],
    },
    CheatMods: {
      icon: icon.TARGET, tip: "Client-side movement and visual mods",
      items: () => [
        mod("cm.fly", "Fly", "cmFly", "Hold the button chosen in Fly Mode to move through the air"),
        choice("cm.flyMode", "Fly Mode", "cmFlyMode", "A Button, Trigger or Hand direction"),
        mod("cm.noclip", "Noclip", "cmNoclip", "Hold the right trigger to pass through walls"),
        choice("cm.arms", "Long Arms", "cmArms", "Off, Legit 1.08x or Long 1.25x"),
        mod("cm.speed", "Speed Boost", "cmSpeed", "Higher jump speed and 1.5x jump multiplier"),
        choice("cm.gravity", "Gravity", "cmGravity", "Low, Zero or High gravity"),
        mod("cm.updown", "Up And Down", "cmUpDown", "Hold right trigger to go up and grip to go down"),
        mod("cm.dash", "Dash", "cmDash", "Press A to fling yourself forward"),
        mod("cm.ironman", "Iron Man", "cmIronMan", "Hold left or right A to push sideways"),
        mod("cm.nofreeze", "No Tag Freeze", "cmNoFreeze", "Keeps you moving while you are tagged"),
        mod("cm.slide", "Slide Control", "cmSlide", "Perfect control on ice"),
        mod("cm.ghost", "Ghost", "cmGhost", "Freeze your gorilla where you stand and turn it see-through; X on the left controller toggles it"),
        mod("cm.tagGun", "Tag Gun", "cmTagGun", "Hold an AWP in your right hand and pull the trigger to tag the player along the barrel"),
        mod("cm.tracers", "Player Tracers", "cmTracers", "Lines from your hand to every player"),
        mod("cm.esp", "Player ESP", "cmEsp", "Draws boxes around every player"),
      ],
    },
  };
  const groups: Group[] = [
    { name: "Players", icon: icon.PEOPLE, tip: "Everything about the people around you", pages: ["Nametags", "Players", "Checker", "Friends", "Emojis", "Room", "Codes"] },
    { name: "Visuals", icon: icon.BUTTERFLY, tip: "Make yourself look good", pages: ["Visuals", "Trails", "Cosmetics", "Knives"] },
    { name: "World", icon: icon.SUN, tip: "Change how the map looks for you", pages: ["World", "Skies", "Map Light", "Boards"] },
    { name: "Fun", icon: icon.SMILE, tip: "Silly stuff and music and games", pages: ["Fun", "Emotes", "Lidar", "Soundboard", "Music", "Games"] },
    { name: "Practice", icon: icon.TARGET, tip: "Get better at the game", pages: ["Practice", "Session"] },
    { name: "HUD and FPS", icon: icon.GAUGE, tip: "Info in your view and a smoother game", pages: ["HUD", "Performance"] },
    { name: "My Mods", icon: icon.STAR, tip: "Your favorites and what is on right now", pages: ["Favorites", "Enabled", "Recent", "Profiles"] },
    { name: "Settings", icon: icon.GEAR, tip: "Make it yours", pages: ["Settings", "Themes", "Skins", "Info", "CheatMods"] },
  ];
  return { pages, groups };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const clock = (d: Date) => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;
export function duration(ms: number, tenths = false): string {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  return `${h ? `${h}:${pad(m)}` : m}:${pad(t % 60)}${tenths ? `.${Math.floor(Math.max(0, ms) / 100) % 10}` : ""}`;
}
