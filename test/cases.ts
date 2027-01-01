import { read } from "../src/ui.ts";
import { ago, forget, keep, visit, visits } from "../src/visits.ts";
import { BUILTIN } from "../src/builtin.ts";
import { polish, polishLoud, wav } from "../src/clips.ts";
import { Client } from "../src/client.ts";
import { GorillaTag, modeName, platformFromItems, platformName } from "../src/game.ts";
import { verdict, watched } from "../src/checker.ts";
import { climber, Crowd, dancer, emote, flyer, jumper, legs, platforms, runner, seen, sow, talker, turn as spin, walker } from "./crowd.ts";
import { hookFrames } from "../src/hooks.ts";
import { judge } from "../src/marks.ts";
import { CAPES } from "../src/cape.ts";
import { PICS } from "../src/capepics.ts";
import { fromBase64, openPng, sizeOf } from "../src/png.ts";
import { DANCE, danceFor, EXTRA, extraFor, PLACE, placeFor, readDance, readExtra, readPlace, readTag, TAG, tagFor } from "../src/share.ts";
import { cross, dot, facing, Fist, HELD, joints, SPARE } from "../src/fist.ts";
import { fixFor, folded, isFix, lasts, moved, stay, throws } from "../src/flips.ts";
import { build, KINDS as KNIVES, PAINTS, Sketch } from "../src/knives.ts";
import { cues, STEEL, steel, STEEL_RATE } from "../src/steel.ts";
import { euler } from "../src/fingers.ts";
import { BANGS, bang } from "../src/kills.ts";
import { BONES } from "./bones.ts";
import { EMOTES } from "../src/dance.ts";
import { beat, beatsIn, BEAT_RATE, songOf } from "../src/beats.ts";
import { Clash, closest, type Blade } from "../src/clash.ts";
import { Drips } from "../src/drip.ts";
import { EMOJIS, luckyEmoji } from "../src/emoji.ts";
import { SKIES } from "../src/dome.ts";
import { SKYPICS } from "../src/skypics.ts";
import { chess, legal, pack, type Position } from "../src/chess.ts";
import { GAME, Games, guestNote, hostNote, Match, readGuest, readHost } from "../src/table.ts";
import { Ghost, lookOf, MENU, menuNote, readMenu, type Hold, type Look, type Peers } from "../src/peers.ts";
import { PACKS, synth } from "../src/speaker.ts";
import { crystal, NOTES } from "../src/crystal.ts";
import { CRYSTAL } from "../src/state.ts";
import { add, conj, length, lookAlong, MENU_ROTATION, qmul, ribbon, rotate, steady, sub, toward, type Quat, type V3 } from "../src/math.ts";
import { codeOf, isOwner, ownerCape, OWNERS, sha256 } from "../src/owners.ts";
import { tagKey } from "../src/tags.ts";
import { clock, createPages, duration, VERSION } from "../src/mods.ts";
import { INPUT } from "../src/fxc.ts";
import { parseSessions, readCover, type Files } from "../src/music.ts";
import { span } from "../src/wrist.ts";
import { everyone, noteOf, setFriend, setNote } from "../src/people.ts";
import { Perf } from "../src/perf.ts";
import * as profiles from "../src/profiles.ts";
import { SKINS } from "../src/skins.ts";
import { SKIN_THEMES } from "../src/theme.ts";
import { CHOICES, DEFAULTS, FX, parse, PRACTICE } from "../src/state.ts";
import { glyph } from "../src/font.ts";
import { readable, soften, measure, write } from "../src/type.ts";
import { BOLD, ICONS, LOGO, REGULAR } from "../src/shapes.ts";
import { hello, JINGLE_RATE, opening, POP_AT } from "../src/jingle.ts";
import { facingYou, letters, turned } from "../src/logo.ts";
import { palette } from "../src/theme.ts";
import { Mesh2D } from "../src/mesh.ts";
import { H, halves, Poke, Ui, W } from "../src/ui.ts";
import { HANDLE, onHandle, WIDE_H, WIDE_W } from "../src/wide.ts";
import { shades } from "../src/lidar.ts";
import { INPUT as LIDAR, OUTPUT as DOTS } from "../src/lidarc.ts";
import { clouds, hills, lights, mood, shell, stars } from "../src/blocky.ts";
import * as F from "./fake.ts";
import { createGame } from "./gorilla.ts";

declare const process: { exitCode: number; argv: string[] };
declare const console: { log(...a: unknown[]): void };
let passed = 0, failed = 0;
/** node test/logic.mjs 2/4 runs the second quarter. Several of them can run at the same time. A name only runs the blocks with that name. */
const wish = process.argv[2] ?? "1/1", only = wish.includes("/") ? null : wish, [part, parts] = only ? [1, 1] : wish.split("/").map(Number);
let blocks = 0;
const turn = (name = "") => (only ? name === only : blocks++ % parts === part - 1);
const check = (what: string, ok: unknown, extra: unknown = "") => { if (ok) passed++; else { failed++; console.log("FAIL", what, extra); } };
const same = (what: string, a: unknown, b: unknown) => check(what, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} instead of ${JSON.stringify(b)}`);

// The script engine in the headset leaves accents alone.
String.prototype.normalize = function () { return String(this); };

// The clock only moves when a frame passes.
let time = 1_700_000_000_000;
Date.now = () => time;

let hi = false;
function boot(saved: unknown = {}, change?: (g: ReturnType<typeof createGame>) => void, files?: Files) {
  F.layers.clear(); F.forget();
  const g = createGame(); for (const r of g.rigs) g.grow(r); change?.(g);
  // Everyone here already knows that it is no cheat menu.
  let file = typeof saved === "string" ? saved : JSON.stringify({ told: true, hudLogo: false, ...(saved as object) });
  const world = new GorillaTag(), client = new Client(world, { discord: "https://dsc.gg/libpaste", game: "1", unity: "6", load: () => file, save: j => { file = j; }, files });
  // Only its own test wants to see the animation at the start.
  if (!hi) (client as any).greeter.ask = () => {}; hi = false;
  const frames = (n: number, ms = 14) => { for (let i = 0; i < n; i++) { time += ms; client.frame(); } };
  const menu = client.menu as any, ui = client.ui as any;
  const spot = (id: string): V3 => { const h = ui.hits.find((h: any) => h.id === id); if (!h) throw new Error(`no button ${id} on ${ui.page}`); const k = [0.00075, 0.0009, 0.00108][client.s.size]; return add(menu.pos, rotate(menu.rot, [h.x * k, h.y * k, 0])); };
  /** Moves the real fingertip of the pretend game through a button. */
  const poke = (id: string) => {
    // Pages are behind the big buttons on the first page.
    if (id.startsWith("item:page.") && ui.page === "Home") { const g = ui.groups.find((g: any) => g.pages.includes(id.slice(10))); if (!g) throw new Error(`no group has ${id}`); poke(`item:group.${g.name}`); if (ui.page === id.slice(10)) return; }
    // Flips through the pages until it is there.
    if (id.startsWith("item:")) for (let i = ui.pageCount; i > 0 && !ui.hits.some((h: any) => h.id === id); i--) poke("next");
    const to = spot(id), out = rotate(menu.rot, [0, 0, -1]), side = client.s.rightHand ? "left" : "right", tip = (g.tip as any)[side];
    (g.hand as any)[side].rot = [0, 0, 0, 1];
    for (const d of [0.06, 0.03, 0.01, -0.01, 0.01, 0.05]) { tip.pos = add(to, [out[0] * d, out[1] * d, out[2] * d]); (g.hand as any)[side].pos = add(tip.pos, [0, 0.1, 0]); const arm = g.me[`${side}Hand`].rigTarget; arm.pos = add(arm.pos, sub(tip.pos, world.finger(side))); frames(1); }
    frames(16);
  };
  const open = () => { g.poller.leftControllerSecondaryButton = true; frames(20); };
  const layer = (name: string) => [...F.layers].filter(l => l.name === name && l.visible);
  return { g, world, client, ui, menu, frames, poke, open, layer, file: () => JSON.parse(file), page: (...ids: string[]) => ids.forEach(poke) };
}
const turn3 = (y: number): Quat => spin(0, y);
const times3 = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
const quiet = (t: { }) => check("no warnings", !F.logs.some(l => l.startsWith("!")), F.logs.filter(l => l.startsWith("!")).join(" / "));

// ---- math and small helpers
if (turn()) {
  const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
  for (const d of [[0, 0, 1], [1, 0, 0], [0.3, 0.8, -0.5], [0, 1, 0.01], [-1, -2, -3]] as V3[]) {
    const n = length(d), f = rotate(lookAlong(d), [0, 0, 1]), r = rotate(lookAlong(d), [1, 0, 0]);
    check("lookAlong faces the direction", near(f, d.map(v => v / n)), f); check("lookAlong never tilts", Math.abs(r[1]) < 1e-9, r);
  }
  // Unity shows the side of a flat menu that looks back along its own z.
  check("menu faces out of the inner side of the left hand", near(rotate(MENU_ROTATION.left, [0, 0, -1]), [1, 0, 0]), rotate(MENU_ROTATION.left, [0, 0, -1]));
  check("menu faces out of the inner side of the right hand", near(rotate(MENU_ROTATION.right, [0, 0, -1]), [-1, 0, 0]));
  check("menu top points along the hand", near(rotate(MENU_ROTATION.left, [0, 1, 0]), [0, 0, 1]) && near(rotate(MENU_ROTATION.right, [0, 1, 0]), [0, 0, 1]));
  check("conj undoes", near(qmul(MENU_ROTATION.left, conj(MENU_ROTATION.left)), [0, 0, 0, 1]));
  // Lines have to run along x and show their flat side to the eye from every direction.
  const unit = (v: V3) => v.map(n => n / length(v)) as V3, dirs: V3[] = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) dirs.push(unit([x, y, z]), unit([x + 0.3, y - 0.2, z + 0.1]));
  for (const a of dirs) for (const b of dirs) { const q = ribbon(a, b), z = rotate(q, [0, 0, 1]), d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; check("ribbon", Math.abs(Math.hypot(...q) - 1) < 1e-6 && near(rotate(q, [1, 0, 0]), a) && (Math.abs(d) > 0.9999 || near(z, unit(sub(b, a.map(v => v * d) as V3)))), [a, b, q]); }
  check("steady gets there", near(steady([0, 0, 1], [1, 0, 0], 9), [1, 0, 0])); check("and is late a bit", steady([0, 0, 1], [1, 0, 0], 0.014)[0] < 0.6);
  check("toward goes the short way", near(toward([0, 0, 0, 1], [0, 0, 0, -1], 0.5), [0, 0, 0, 1]));
  same("clock", [clock(new Date(2025, 0, 1, 0, 5)), clock(new Date(2025, 0, 1, 12, 0)), clock(new Date(2025, 0, 1, 23, 59))], ["12:05 AM", "12:00 PM", "11:59 PM"]);
  same("duration", [duration(0), duration(61_000), duration(3_661_000), duration(83_450, true)], ["0:00", "1:01", "1:01:01", "1:23.4"]);
  same("platform names", ["Steam", "STEAM", "Quest3", "android", "OCULUS PC", "OculusPC", "Rift", "pc", "Pico", "PSVR", "", "??"].map(platformName), ["Steam", "Steam", "Quest", "Quest", "PC", "PC", "PC", "PC", "Pico", "PSVR", null, null]);
  same("platform from items", [platformFromItems(["LBAAA.S. FIRST LOGINLHAAA."]), platformFromItems(["FIRST LOGIN"]), platformFromItems(["game-purchase-x"]), platformFromItems(["LBAAK."])], ["Steam", "PC", "PC", null]);
  same("mode names", ["forest;DEFAULT;INFECTION;;", "city;COMPETITIVE;CASUAL", "forestDEFAULTMODDED_CASUALCASUAL", "x;y;SuperInfect;", "a;b;HUNTDOWN", "a;b;PROPHUNT", "a;b;SOMETHINGNEW", ""].map(modeName), ["Infection", "Casual", "Casual", "Super Infection", "Hunt", "Prop Hunt", "Somethingnew", "Unknown"]);
}

// ---- saved settings
if (turn()) {
  same("empty file gives defaults", parse(undefined), DEFAULTS); same("broken file gives defaults", parse("{oh no"), DEFAULTS); same("null file gives defaults", parse("null"), DEFAULTS);
  const s = parse(JSON.stringify({ theme: "Nope", size: 9, tags: "yes", tagSize: 1.5, hud: true, favorites: ["a", 3, null], recent: "x", extra: 1, time: -1 }));
  same("bad values are thrown out", [s.theme, s.size, s.tags, s.tagSize, s.hud, s.favorites, s.recent, (s as any).extra, s.time], ["LibPaste", 1, false, 1, true, ["a"], [], undefined, 0]);
  parse("{}").favorites.push("x"); same("defaults are never shared", parse("{}").favorites, []);
  same("sharing is on by default", [DEFAULTS.share, DEFAULTS.sharePubs, DEFAULTS.capeOthers, DEFAULTS.shareMenu, DEFAULTS.menuOthers], [true, true, true, true, true]);
  const oldSharing = parse(JSON.stringify({ share: false, sharePubs: false }));
  same("old settings turn all sharing on once", [oldSharing.share, oldSharing.sharePubs, oldSharing.capeOthers, oldSharing.shareMenu, oldSharing.menuOthers], [true, true, true, true, true]);
  const keptSharing = parse(JSON.stringify({ sharingOn: true, share: false, sharePubs: false, capeOthers: false, shareMenu: false, menuOthers: false }));
  same("sharing can still be turned off", [keptSharing.share, keptSharing.sharePubs, keptSharing.capeOthers, keptSharing.shareMenu, keptSharing.menuOthers], [false, false, false, false, false]);
  for (const [key, options] of Object.entries(CHOICES)) check(`default of ${key} exists`, options[(DEFAULTS as any)[key]]);
}

// ---- poking
if (turn()) {
  const run = (depths: number[], ms = 14) => { const p = new Poke(); let now = 1000, hits = 0; for (const d of depths) { if (p.update(0, 0, d, now)) hits++; now += ms; } return hits; };
  same("push from the front presses once", run([-0.05, -0.02, 0.01, 0.02, 0.01]), 1);
  same("pulling back out does nothing", run([0.03, 0.01, -0.01, -0.05]), 0);
  same("shaking near the surface does not repeat", run([-0.05, 0.001, -0.006, 0.001, -0.006, 0.001], 100), 1);
  same("coming back out allows the next press", run([-0.05, 0.001, -0.02, 0.001], 100), 2);
  same("starting behind the menu does nothing", run([0.05, 0.04, 0.05]), 0);
  same("a very fast push still counts", run([-0.08, 0.06]), 1);
  const p = new Poke(); p.update(0, 0, -0.024, 0); const at = p.update(10, 20, 0.016, 14)!; check("the press is where the finger crossed", Math.abs(at[0] - 5) < 0.01 && Math.abs(at[1] - 10) < 0.01, at);
}

// ---- every page of the menu
if (turn()) {
  const t = boot({ rooms: ["ABCD", "EF12"] }, g => g.embody(g.me)), { ui, client } = t; t.open();
  const titles = new Set<string>();
  const lists = ui.groups.map((g: any) => `@${g.name}`); for (const name of [...ui.order, "Player", "Join", "Search", "Home", ...lists]) {
    ui.home(); ui.open(name); ui.build(); titles.add(ui.page);
    for (let i = 0; i < 12; i++) {
      ui.buildLive(); ui.paintRings(0.3);
      for (const h of ui.hits) {
        check(`${name} ${h.id} is reachable`, ui.hit(h.x, h.y) === h.id || ui.hits.some((o: any) => o.id.startsWith("star:") && o.id === ui.hit(h.x, h.y)), h);
        check(`${name} ${h.id} is inside`, Math.abs(h.x) + h.w / 2 <= W / 2 + 50 && Math.abs(h.y) + h.h / 2 <= H / 2 + 50, h);
      }
      const main = ui.hits.filter((h: any) => !/^(star|less):/.test(h.id));
      for (let a = 0; a < main.length; a++) for (let b = a + 1; b < main.length; b++) check(`${name} buttons do not overlap`, Math.abs(main[a].x - main[b].x) >= (main[a].w + main[b].w) / 2 - 0.01 || Math.abs(main[a].y - main[b].y) >= (main[a].h + main[b].h) / 2 - 0.01, [main[a].id, main[b].id]);
      ui.press("next"); ui.build(); if (ui.index === 0) break;
    }
  }
  same("all pages opened", titles.size, ui.order.length + 4 + lists.length); same("no page is lost", [new Set(ui.order).size, ui.order.length, Object.keys(ui.pages).filter(p => !ui.pages[p].hidden && !ui.order.includes(p))], [34, 34, []]);
  const all = ui.all as any[]; same("no id is used twice", new Set(all.map(i => i.id)).size, all.length);
  check("every item has a hint", all.every(i => i.tip), all.filter(i => !i.tip).map(i => i.id));
  // Press every single thing twice. Nothing may throw.
  for (const item of all) for (let i = 0; i < 2; i++) { ui.home(); const page = Object.keys(ui.pages).find(p => !["Enabled", "Favorites", "Recent", "Search"].includes(p) && ui.pages[p].items().some((x: any) => x.id === item.id))!; ui.open(page); const n = ui.pages[page].items().findIndex((x: any) => x.id === item.id); ui.index = Math.floor(n / ui.perPage); ui.build(); ui.press(`item:${item.id}`); ui.build(); ui.buildLive(); t.frames(2); }
  check("toggling twice changes nothing", JSON.stringify({ ...client.s, recent: 0, rooms: 0 }) !== "" && client.s.tags === false && client.s.hud === false, [client.s.tags, client.s.hud]);
  quiet(t);
}

// ---- the menu itself
if (turn()) {
  const t = boot({ seen: ["3.9"], soundId: 0 }), { ui, client, g } = t; t.frames(30);
  same("nothing is drawn before the button", F.layers.size, 0);
  t.open(); same("the menu has its layers", t.layer("LibPasteMenu").length + t.layer("LibPasteRings").length + t.layer("LibPasteLive").length + t.layer("LibPastePointer").length, 4);
  t.poke("item:page.Themes".replace("Themes", "Nametags")); same("poke opens a page", ui.page, "Nametags"); same("press buzzes the poking hand", g.seen.buzz.at(-1)[0], false); same("press clicks", g.seen.taps.at(-1)[0], 67);
  t.poke("item:tags"); same("toggle works", client.s.tags, true); t.poke("star:tags"); same("star works", client.s.favorites, ["tags"]);
  t.frames(60); same("settings are saved", [t.file().tags, t.file().favorites], [true, ["tags"]]);
  t.page("home", "item:page.Settings", "item:set.sound"); const n = g.seen.taps.length; t.poke("item:set.haptics"); same("sound off is silent", g.seen.taps.length, n); const b = g.seen.buzz.length; t.poke("home"); same("haptics off is still", g.seen.buzz.length, b);
  t.poke("discord"); same("discord", g.seen.urls, ["https://dsc.gg/libpaste"]);
  t.poke("leave"); same("leave", g.seen.left, 1); t.frames(40); t.poke("leave"); same("leave only works in a room", [g.seen.left, ui.toast.text], [1, "You are not in a room"]);
  g.poller.leftControllerSecondaryButton = false; t.frames(30); same("letting go closes it", t.layer("LibPasteMenu").length, 0);
  g.hand.right.pos = [0.3, 1, 0.4]; client.s.rightHand = true; g.poller.rightControllerSecondaryButton = true; t.frames(20); same("right hand works", t.layer("LibPasteMenu").length, 1); t.poke("item:page.HUD"); same("left finger presses it", [ui.page, client.s.haptics], ["HUD", false]);
  client.s.toggleOpen = true; g.poller.rightControllerSecondaryButton = false; t.frames(5); same("tap mode stays open", client.menu.visible, true);
  g.poller.rightControllerSecondaryButton = true; t.frames(20); same("tap closes", client.menu.visible, false); g.poller.rightControllerSecondaryButton = false; t.frames(5); g.poller.rightControllerSecondaryButton = true; t.frames(5); same("tap opens", client.menu.visible, true);
  client.s.faceMe = true; t.frames(5); const m = t.menu, look = rotate(m.rot, [0, 0, 1]), to = sub(m.pos, g.eyes.pos as V3), far = length(to); check("face me looks at your eyes", to.every((v, i) => Math.abs(v / far - look[i]) < 1e-6), [look, to]);
  t.frames(40); client.s.drop = true; client.s.toggleOpen = false; const y = m.pos[1]; g.poller.rightControllerSecondaryButton = false; t.frames(20); check("it falls down", m.pos[1] < y - 0.1 && t.layer("LibPasteMenu").length === 1, [m.pos[1], y, m.speed, m.closing, t.layer("LibPasteMenu").length]); t.frames(50); same("and then it is gone", t.layer("LibPasteMenu").length, 0);
  // Joining another map can delete objects.
  g.poller.rightControllerSecondaryButton = true; t.frames(20); [...F.layers].find(l => l.name === "LibPasteLive")!.gone = true; t.frames(20); same("it comes back after a scene change", t.layer("LibPasteLive").filter(l => l.alive).length, 1);
  g.tagger.dead = true; t.frames(80); check("loading screens are fine", !F.logs.some(l => l.startsWith("!"))); g.tagger.dead = false; t.frames(80); same("and it goes on", client.menu.visible, true);
  g.Body.statics.Instance.scale = 2; t.frames(20); check("the menu grows with you", Math.abs((t.layer("LibPasteMenu")[0].tf.obj as any).size - 0.0018) < 1e-6, (t.layer("LibPasteMenu")[0].tf.obj as any).size);
  quiet(t);
}

// ---- animations
for (const dock of [false, true]) {
  const t = boot({ dock, flow: false }), { ui, client, g, menu } = t, where = dock ? "docked" : "hand", Y = (on: boolean) => { g.poller.leftControllerSecondaryButton = on; };
  Y(true); t.frames(2); const layer = menu.layers.rings, early = layer.tf.obj.size; same(`${where} starts small`, dock ? early < 0.0009 * menu.grow * menu.world.scale() * 0.2 : early < 0.0009 * menu.world.scale(), true);
  if (dock) Y(false); t.frames(60);
  const done = () => !ui.motion.step((client.ui as any).host.now()) && !menu.moving; same(`${where} is still after opening`, done(), true);
  const count = () => ui.rings.count; let last: any = null; const real = layer.upload.bind(layer); layer.upload = (m: any) => { last = { v: m.verts.slice(0, m.count * 3), c: m.colors.slice(0, m.count * 4) }; real(m); };
  for (const id of dock ? ["tab:Visuals", "next", "item:fx.dragon", "star:fx.dragon", "tab:Settings", "prev"] : ["item:page.Visuals", "next", "prev", "back"]) {
    if (!ui.hits.some((h: any) => h.id === id)) continue;
    ui.press(id); t.frames(3); check(`${where} ${id} moves`, menu.moving); t.frames(60);
    check(`${where} ${id} ends exactly right`, done() && last.v.length === count() * 3 && last.v.every((v: number, i: number) => v === ui.rings.verts[i]) && last.c.every((v: number, i: number) => v === ui.rings.colors[i]));
  }
  // Presses in the middle of a move still work and nothing gets stuck.
  for (let i = 0; i < 12; i++) { ui.press(dock ? ["tab:Visuals", "page:Players", "next"][i % 3] : ["next", "prev", "home"][i % 3]); t.frames(2); } t.frames(60); same(`${where} fast presses settle`, done(), true);
  const close = () => { if (dock) { Y(true); t.frames(2); } Y(false); t.frames(2); };
  close(); same(`${where} is seen while closing`, [client.menu.visible, t.layer("LibPasteMenu").length], [false, 1]); Y(true); t.frames(4); if (dock) Y(false); t.frames(60); same(`${where} opens again while closing`, [client.menu.visible, done()], [true, true]);
  check(`${where} is whole again`, last.c.every((v: number, i: number) => v === ui.rings.colors[i]));
  close(); t.frames(40); same(`${where} is gone`, t.layer("LibPasteMenu").length, 0);
  client.s.motion = false; Y(true); t.frames(1); same(`${where} no motion is instant`, [menu.moving, Math.abs(layer.tf.obj.size - menu.base()) < 1e-9], [false, true]); if (dock) Y(false); t.frames(3); ui.press(dock ? "tab:Visuals" : "next"); t.frames(1); same(`${where} no motion on pages`, done(), true);
  quiet(t);
}

// ---- docked menu
if (turn()) {
  const t = boot({ seen: ["3.9"], soundId: 0, dock: true, gun: true }), { ui, client, g, menu } = t, Y = (on: boolean) => { g.poller.leftControllerSecondaryButton = on; }, tap = () => { Y(true); t.frames(3); Y(false); t.frames(20); };
  const seen = () => t.layer("LibPasteMenu").length, lasers = () => [t.layer("LibPasteLaser").length, t.layer("LibPastePointer").length], base = () => 0.0009 * menu.grow * menu.world.scale(), eye = () => g.eyes.pos as V3;
  const aim = (id: string | V3, side: "left" | "right" = "right") => { const h = typeof id === "string" ? ui.hits.find((h: any) => h.id === id) : null; if (typeof id === "string" && !h) throw new Error(`no button ${id} on ${ui.page}`); const to = h ? add(menu.pos, rotate(menu.rot, [h.x * base(), h.y * base(), 0])) : id as V3, hand = (g.hand as any)[side]; hand.rot = lookAlong(sub(to, hand.pos)); t.frames(25); };
  const pull = (side: "left" | "right" = "right") => { g.poller[`${side}ControllerIndexFloat`] = 1; t.frames(2); g.poller[`${side}ControllerIndexFloat`] = 0; t.frames(16); }, click = (id: string, side: "left" | "right" = "right") => { aim(id, side); pull(side); };
  const away: V3 = [0.3, 1, -9]; g.hand.left.rot = g.hand.right.rot = lookAlong([0, 0, -1]);
  Y(true); t.frames(3); same("one tap opens it", seen(), 1); Y(false); t.frames(30); same("and it stays when you let go", [client.menu.visible, seen(), lasers()], [true, 1, [0, 0]]);
  const to = sub(menu.pos, eye()); check("in front of you and close", Math.abs(length(to) - 0.9) < 1e-6 && Math.abs(to[0]) < 1e-6 && to[2] > 0.85, to); check("it looks at you", length(sub(rotate(menu.rot, [0, 0, 1]), to.map(v => v / length(to)) as V3)) < 1e-6);
  const spot = [...menu.pos, ...menu.rot]; g.hand.left.pos = [-0.4, 1.3, 0.2]; g.eyes.pos = [0.3, 1.3, 0.1]; g.eyes.rot = lookAlong([0.2, 0, 1]); t.frames(60); same("it stays in the air when you move", [...menu.pos, ...menu.rot], spot);
  aim("tab:Visuals"); same("pointing shows one laser", lasers(), [1, 1]); same("and lights up the button", ui.hovered, "tab:Visuals"); same("pointing alone does nothing", ui.page, "Nametags");
  const dot = t.layer("LibPastePointer")[0].tf.position as V3, want = ui.hits.find((h: any) => h.id === "tab:Visuals"); check("the dot is on the button", length(sub(dot, add(menu.pos, rotate(menu.rot, [want.x * base(), want.y * base(), 0])))) < 0.002, dot);
  const n = g.seen.buzz.length; pull(); same("trigger presses", ui.page, "Visuals"); same("with one buzz in that hand", [g.seen.buzz.length - n, g.seen.buzz.at(-1)[0]], [1, false]);
  click("page:Trails"); same("the pages of a tab are next to each other", [ui.page, ui.tab], ["Trails", "Visuals"]); click("tab:HUD and FPS"); same("the first page of a tab", ui.page, "HUD"); same("nothing to go back to", ui.hits.some((h: any) => h.id === "back"), false);
  aim("item:hud"); g.poller.rightControllerIndexFloat = 1; t.frames(80); same("holding the trigger presses once", client.s.hud, true); aim("item:hud.ping"); same("dragging does not press", client.s.hudPing, false); g.poller.rightControllerIndexFloat = 0.5; t.frames(5); g.poller.rightControllerIndexFloat = 1; t.frames(5); same("half a trigger is no new press", client.s.hudPing, false); g.poller.rightControllerIndexFloat = 0; t.frames(3); pull(); same("a new pull does", client.s.hudPing, true);
  click("tab:Players"); click("item:tags.pick"); same("a page inside of a page", ui.page, "Emojis");
  aim("back", "left"); same("both hands have a laser", lasers(), [2, 2]); pull("left"); same("the left one presses too", [ui.page, g.seen.buzz.at(-1)[0]], ["Nametags", true]);
  aim(away, "left"); aim(away); same("pointing away hides them", [lasers(), ui.hovered], [[0, 0], null]); pull(); same("and the trigger does nothing", ui.page, "Nametags");
  // The ball on the hand is what touches it and the finger does nothing.
  const p = add(menu.pos, [0, 0, 0]), back = rotate(menu.rot, [0, 0, -1]); for (const d of [0.06, 0.03, 0.01, -0.01, 0.05]) { g.tip.right.pos = add(p, back.map(v => v * d) as V3); t.frames(2); } same("the finger does nothing", ui.page, "Nametags");
  {
    const keep = { r: g.hand.right.pos, l: g.hand.left.pos, rr: g.hand.right.rot, lr: g.hand.left.rot };
    const ball = (hand: "left" | "right", id: string, ...depth: number[]) => { const h = ui.hits.find((h: any) => h.id === id), k = 0.0009 * menu.grow, spot = add(menu.pos, rotate(menu.rot, [h.x * k, h.y * k, 0])); for (const d of depth) { g.hand[hand].rot = [0, 0, 0, 1]; g.hand[hand].pos = add(add(spot, back.map(v => v * d) as V3), [0, 0.1, 0]); t.frames(1); } };
    const taps = () => g.seen.taps.length, before = taps();
    ball("right", "tab:World", 0.12, 0.08, 0.04, 0.01); same("getting close is no press and no laser", [ui.page, t.layer("LibPasteLaser").length, ui.hovered], ["Nametags", 0, "tab:World"]); ball("right", "tab:World", -0.01); same("the ball presses a docked menu", [ui.page, taps() - before], ["World", 1]); ball("right", "tab:World", -0.03, -0.01, 0.01, -0.01); same("only once", taps() - before, 1);
    g.poller.rightControllerIndexFloat = 1; t.frames(3); same("the trigger does not press while you touch", taps() - before, 1); g.poller.rightControllerIndexFloat = 0; t.frames(3); ball("right", "tab:World", 0.06, 0.12);
    ball("left", "tab:Visuals", 0.09, 0.05, 0.02, -0.01, 0.05); same("the other hand can do it too", ui.page, "Visuals"); ball("left", "tab:Players", -0.09, -0.02, 0.01, 0.05); same("not from behind", ui.page, "Visuals");
    t.frames(16); ball("left", "tab:Players", 0.05, 0.02, -0.01, 0.06, 0.2); Object.assign(g.hand.right, { pos: keep.r, rot: keep.rr }); Object.assign(g.hand.left, { pos: keep.l, rot: keep.lr }); t.frames(20); same("back on More", ui.page, "Nametags");
    // The way the hand is turned moves the ball along but the finger pose never does.
    const w = t.world; g.hand.right.pos = [1, 1, 1]; g.hand.right.rot = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; t.frames(1); const was = w.ball("right"); check("the ball sits on the hand", length(sub(was, [1.1, 1, 1])) < 1e-6, was); for (let i = 0; i < 5; i++) { g.tip.right.pos = [1 + i * 0.05, 0.9, 1.2]; t.frames(1); same("the ball stays in its spot", w.ball("right"), was); }
    Object.assign(g.hand.right, { pos: keep.r, rot: keep.rr }); t.frames(3);
  }
  // The checker gun waits while you use the menu.
  const gun = (client as any).gun; g.poller.rightControllerGripFloat = 1; t.frames(5); same("the gun works next to it", !!gun.beam, true); aim("tab:Visuals"); same("but not on it", [gun.beam, lasers()], [null, [1, 1]]); aim(away); same("and then again", !!gun.beam, true); g.poller.rightControllerGripFloat = 0; t.frames(3);
  click("close"); t.frames(6); same("the x closes it", [client.menu.visible, seen()], [false, 0]); t.frames(30); same("and it stays closed", client.menu.visible, false); tap(); same("and a tap opens it again", [client.menu.visible, ui.page], [true, "Nametags"]);
  tap(); same("another tap closes it", [client.menu.visible, seen()], [false, 0]); aim(spot.slice(0, 3) as V3); same("no lasers on nothing", lasers(), [0, 0]); same("and nothing blocks the gun", menu.pointing("right"), false);
  g.eyes.pos = [0, 1.2, 0]; g.eyes.rot = [0, 0, 0, 1]; tap(); same("opens at the new place", menu.pos.map((v: number, i: number) => +(v - eye()[i]).toFixed(4)), to.map(v => +v.toFixed(4)));
  g.eyes.pos = [6, 1.2, 0]; tap(); same("a tap from far away brings it to you", [client.menu.visible, +length(sub(menu.pos, eye())).toFixed(4)], [true, 0.9]); g.eyes.rot = lookAlong([0, 0, -1]); tap(); check("same when it is behind you", client.menu.visible && menu.pos[2] < -0.8, menu.pos); tap(); same("and closes when you see it", client.menu.visible, false);
  // Looking straight up or down still puts it in front.
  for (const [y, name] of [[-1, "down"], [1, "up"]] as const) { g.eyes.rot = [y > 0 ? -Math.SQRT1_2 : Math.SQRT1_2, 0, 0, Math.SQRT1_2]; tap(); const d = sub(menu.pos, eye()); check(`looking ${name}`, d[2] > 0.7 && Math.abs(d[0]) < 1e-6 && Math.abs(d[1]) < 0.45, d); g.eyes.rot = lookAlong(d); tap(); }
  // Walls.
  g.eyes.pos = [0, 1.2, 0]; g.eyes.rot = [0, 0, 0, 1]; g.walls.push([0.6, -9, 9]); tap(); const d = sub(menu.pos, eye()); check("it stops before a wall", d[2] < 0.56 && d[2] > 0.5, d); check("and gets smaller so it looks the same", Math.abs(menu.grow / length(d) - 0.79 / 0.9) < 1e-6, menu.grow); tap(); g.walls[0] = [0.1, -9, 9]; tap(); check("never too close", Math.abs(length(sub(menu.pos, eye())) - 0.32) < 1e-6); tap(); g.walls[0] = [0.7, 0.12, 9]; tap(); check("the corners count too", length(sub(menu.pos, eye())) < 0.75); tap(); g.walls.length = 0;
  g.Body.statics.Instance.scale = 2; tap(); check("grows with you", Math.abs(length(sub(menu.pos, eye())) - 1.8) < 1e-6 && Math.abs((t.layer("LibPasteMenu")[0].tf.obj as any).size - 0.0009 * 0.79 * 2) < 1e-6); g.Body.statics.Instance.scale = 1; tap(); if (client.menu.visible) tap();
  // An open trigger or a menu that still pops open must not press anything.
  aim(menu.pos); g.poller.rightControllerIndexFloat = 1; t.frames(5); tap(); same("a trigger that was already down does nothing", [client.menu.visible, ui.page], [true, "Nametags"]); g.poller.rightControllerIndexFloat = 0; t.frames(3);
  // A scene change takes the objects.
  [...F.layers].find(l => l.name === "LibPasteLaser")!.gone = true; g.eyes.pos = [4, 1.2, 0]; t.frames(25); check("in front of you again", Math.abs(length(sub(menu.pos, eye())) - 0.9) < 1e-6); same("comes back after a scene change", [client.menu.visible, t.layer("LibPasteMenu").filter(l => l.alive).length], [true, 1]);
  client.s.drop = true; tap(); t.frames(60); same("drop works", seen(), 0); quiet(t); client.stop(); same("stop removes it all", F.layers.size, 0);
}
if (turn()) {
  // Turning it on and off while the menu is open.
  const t = boot(), { ui, client, g, menu } = t; g.hand.right.rot = lookAlong([0, 0, -1]); t.open(); t.page("item:page.Settings"); const from = menu.pos; t.poke("item:set.dock");
  same("can be turned on", [client.s.dock, client.menu.visible], [true, true]); g.hand.left.rot = g.hand.right.rot = lookAlong([0, 0, -1]); t.frames(60); check("it flies in front of you", length(sub(menu.pos, from)) > 0.2 && Math.abs(length(sub(menu.pos, g.eyes.pos as V3)) - 0.9) < 0.002, menu.pos);
  g.poller.leftControllerSecondaryButton = false; t.frames(30); same("letting go of Y keeps it", client.menu.visible, true); same("the finger dot is gone", t.layer("LibPastePointer").length, 0); same("it is saved", t.file().dock, true);
  const h = ui.hits.find((h: any) => h.id === "item:set.dock"), k = 0.0009 * menu.grow; g.hand.right.rot = lookAlong(sub(add(menu.pos, rotate(menu.rot, [h.x * k, h.y * k, 0])), g.hand.right.pos)); t.frames(25); g.poller.rightControllerIndexFloat = 1; t.frames(3); same("can be turned off with the laser", client.s.dock, false); t.frames(30); same("and then it closes", client.menu.visible, false);
  g.poller.rightControllerIndexFloat = 0; t.open(); check("back on the hand", length(sub(menu.pos, g.hand.left.pos)) < 0.2 && menu.grow === 1); same("no lasers", t.layer("LibPasteLaser").length, 0); same("the normal layout is back", [ui.wide, ui.page, ui.hits.some((h: any) => h.id.startsWith("tab:"))], [false, "Settings", false]); t.poke("home"); same("poking works again", ui.page, "Home"); quiet(t);
}
if (turn()) {
  // No triggers at all means it has to stay on the hand or nobody could close it.
  const t = boot({ dock: true }, g => { F.classes.delete("UnityEngine.XR.InputDevices"); F.classes.get("ControllerInputPoller")!.strip("leftControllerIndexFloat"); }); t.open(); check("stays on the hand without triggers", t.client.menu.visible && !t.menu.docked); t.poke("item:page.HUD"); same("and can be poked", t.ui.page, "HUD");
  const r = boot({ dock: true, rightHand: true }); r.g.poller.rightControllerSecondaryButton = true; r.frames(4); r.g.poller.rightControllerSecondaryButton = false; r.frames(30); same("B works for the right hand", r.client.menu.visible, true); quiet(r);
  const e = boot({ dock: true }, g => { g.tagger.mainCamera = null; g.tagger.headCollider = null; }); e.open(); check("works without a camera", e.client.menu.visible);
}
// ---- the drag grip of the docked menu
if (turn()) {
  const t = boot({ dock: true, flow: false }), { g, client, ui, menu } = t, s = client.s;
  check("the grip hangs below the dock", HANDLE.y + HANDLE.h / 2 < -WIDE_H / 2 && HANDLE.y - HANDLE.h / 2 > -WIDE_H / 2 - 42, HANDLE);
  const share = HANDLE.w / WIDE_W;
  check("the grip is the right size", share >= 0.5 && share <= 0.7 && HANDLE.h >= 8 && HANDLE.h <= 14, [share, HANDLE.h]);
  check("the grip has a grab area", onHandle(0, HANDLE.y) && onHandle(HANDLE.w / 2, HANDLE.y) && !onHandle(WIDE_W / 2, 0), HANDLE);
  g.hand.left.rot = g.hand.right.rot = lookAlong([0, 0, -1]);
  g.poller.leftControllerSecondaryButton = true; t.frames(3); g.poller.leftControllerSecondaryButton = false; t.frames(40);
  check("docked for the grip", client.menu.visible && menu.docked);
  const gripColors = () => {
    ui.build();
    const m = ui.rings, out: number[][] = [];
    for (let i = 0; i < m.count; i++) {
      const x = m.verts[i * 3], y = m.verts[i * 3 + 1];
      if (Math.abs(y - HANDLE.y) <= HANDLE.h / 2 + 1.2 && Math.abs(x) <= HANDLE.w / 2 + 1.2) out.push([m.colors[i * 4], m.colors[i * 4 + 1], m.colors[i * 4 + 2]]);
    }
    return out;
  };
  const close = (c: number[], e: number[]) => c.every((v, i) => Math.abs(v - e[i]) < 0.003), edge = palette(s.theme, 1).edge, drawn = gripColors();
  check("the grip is in the theme colour", drawn.length > 0 && drawn.every(c => close(c, [...edge])), drawn.slice(0, 2));
  s.theme = "Ocean"; const ocean = palette("Ocean", 1).edge, other = gripColors();
  check("the grip changes with the theme", other.length > 0 && other.every(c => close(c, [...ocean])) && !close(other[0], [...edge]), other[0]);
  s.theme = "LibPaste"; ui.dirty = true; t.frames(2);
  const base = () => 0.0009 * menu.grow, gripAt = () => add(menu.pos, rotate(menu.rot, [0, HANDLE.y * base(), 0])), right = g.hand.right;
  right.rot = lookAlong(sub(gripAt(), right.pos)); t.frames(25);
  same("pointing at the grip lights it up", ui.handleHover, true);
  g.poller.rightControllerIndexFloat = 1; t.frames(2);
  check("the trigger grabs the grip", !!(menu as any).drag && ui.handleGrab);
  const startPos = [...menu.pos] as V3, startRot = [...menu.rot] as Quat, head0 = { pos: [...g.eyes.pos] as V3, rot: [...g.eyes.rot] as Quat };
  g.eyes.pos = add(head0.pos, [0.2, 0.1, -0.1]); g.eyes.rot = lookAlong([0.8, 0, 0.6]);
  const head1 = { pos: [...g.eyes.pos] as V3, rot: [...g.eyes.rot] as Quat }, turn = qmul(head1.rot, conj(head0.rot));
  const wantPos = add(head1.pos, rotate(turn, sub(startPos, head0.pos))), wantRot = qmul(turn, startRot), far = length(sub(wantPos, startPos));
  t.frames(2);
  const early = length(sub(menu.pos, startPos));
  check("the held menu follows smoothly, not with a jerk", early > 0.001 && early < far * 0.6, [early, far]);
  t.frames(80);
  check("the held menu stays in front of you", length(sub(menu.pos, wantPos)) < 0.01, [menu.pos, wantPos]);
  check("and turns with your head", Math.abs(menu.rot.reduce((a: number, v: number, i: number) => a + v * wantRot[i], 0)) > 0.9999, menu.rot);
  const beforeDrag = [...menu.pos] as V3, shift: V3 = [0.12, 0.08, 0.1];
  right.pos = add(right.pos as V3, shift); t.frames(80);
  const moved = sub(menu.pos, beforeDrag);
  check("the hand drags it on every axis", moved.every((v, i) => Math.abs(v - shift[i]) < 0.015), moved);
  g.poller.rightControllerIndexFloat = 0; t.frames(2);
  const leftPos = [...menu.pos] as V3, leftRot = [...menu.rot] as Quat;
  check("letting go ends the hold", !(menu as any).drag && !ui.handleGrab);
  right.pos = add(right.pos as V3, [-0.2, 0.1, 0]); g.eyes.pos = add(head1.pos, [0.3, 0, 0.2]); g.eyes.rot = lookAlong([0, 0, 1]);
  t.frames(60);
  same("the menu stays where it was let go", menu.pos, leftPos);
  check("and keeps its angle", Math.abs(menu.rot.reduce((a: number, v: number, i: number) => a + v * leftRot[i], 0)) > 0.99999, menu.rot);
  quiet(t); client.stop(); same("stop removes it all", F.layers.size, 0);
}
if (turn()) {
  // Letting go when the dock is turned off or the mod unloads.
  for (const off of ["dock", "stop"] as const) {
    const t = boot({ dock: true, flow: false }), { g, client, ui, menu } = t;
    g.hand.left.rot = g.hand.right.rot = lookAlong([0, 0, -1]);
    g.poller.leftControllerSecondaryButton = true; t.frames(3); g.poller.leftControllerSecondaryButton = false; t.frames(40);
    const right = g.hand.right, k = 0.0009 * menu.grow;
    right.rot = lookAlong(sub(add(menu.pos, rotate(menu.rot, [0, HANDLE.y * k, 0])), right.pos)); t.frames(25);
    g.poller.rightControllerIndexFloat = 1; t.frames(2);
    check(`holding before ${off}`, !!(menu as any).drag && ui.handleGrab);
    if (off === "dock") { client.s.dock = false; t.frames(30); } else client.stop();
    same(`${off === "dock" ? "turning off the dock" : "unloading"} lets go`, [!!(menu as any).drag, ui.handleGrab, ui.handleHover], [false, false, false]);
  }
}

// ---- the wide layout
if (turn()) {
  // Outlines have to be the right way around or the soft edge would eat the letters.
  for (const [name, s] of [...Object.entries(REGULAR), ...Object.entries(BOLD), ...Object.entries(ICONS), ["logo", LOGO] as const]) {
    const soft = soften(s), n = soft.points.length / 2, area = (tris: ArrayLike<number>, d: number) => { let sum = 0; for (let i = 0; i < tris.length; i += 3) { const p = [0, 1, 2].map(k => tris[i + k]).map(j => [soft.points[j * 2] + soft.normals[j * 2] * d, soft.points[j * 2 + 1] + soft.normals[j * 2 + 1] * d]); sum += Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2; } return sum; };
    check(`shape ${name} is fine`, s[1].reduce((a, b) => a + b, 0) === n && s[3].every(i => i < n) && soft.normals.every(v => Number.isFinite(v) && Math.abs(v) <= 4) && (n === 0 || area(soft.tris, 3) > area(soft.tris, 0)));
  }
  const m = new Mesh2D(), px = write(m, "Hello", 0, 0, 20, [1, 1, 1, 1]); check("text is as wide as it says", Math.abs(px - measure("Hello", 20)) < 1e-9 && px > 40 && px < 60, px);
  check("long text gets cut", write(m.clear(), "W".repeat(60), 0, 0, 20, [1, 1, 1, 1], { max: 100 }) <= 100); const right = Math.max(...Array.from({ length: m.count }, (_, i) => m.verts[i * 3])); check("and stays inside", right < 101, right); same("odd letters are safe", measure("Zoë\u4e2d", 20), measure("Zoë?", 20)); same("empty text", write(m, "", 0, 0, 20, [1, 1, 1, 1]), 0);
}
if (turn()) {
  const t = boot({ dock: true, rooms: ["ABCD", "EF12", "LONGROOMCODE"] }), { ui, client, g } = t; g.hand.left.rot = g.hand.right.rot = lookAlong([0, 0, -1]); t.open(); same("starts on the first tab", [ui.wide, ui.page, ui.tab], [true, "Nametags", "Players"]);
  /** Goes there like a hand would. */
  const go = (name: string) => { const g = ui.groups.find((g: any) => g.pages.includes(name)); ui.press(g ? `tab:${g.name}` : "tab:Players"); ui.build(); if (g) ui.press(`page:${name}`); else ui.open(name); };
  const hw = WIDE_W / 2, hh = WIDE_H / 2;
  for (const theme of [0, 1]) for (const name of [...ui.order, "Player", "Join", "Search"]) {
    client.s.dockColor = theme; go(name); same(`${name} opens`, ui.page, name); ui.dirty = true;
    for (let i = 0; i < 12; i++) {
      ui.build(); ui.buildLive(); const hits = ui.hits as any[], main = hits.filter(h => !/^(star|less):/.test(h.id));
      for (const h of hits) { check(`wide ${name} ${h.id} is reachable`, ui.hit(h.x, h.y) === h.id || h.id.startsWith("item:"), h); check(`wide ${name} ${h.id} is inside`, Math.abs(h.x) + h.w / 2 <= hw && Math.abs(h.y) + h.h / 2 <= hh, h); }
      for (let a = 0; a < main.length; a++) for (let b = a + 1; b < main.length; b++) check(`wide ${name} buttons do not overlap`, Math.abs(main[a].x - main[b].x) >= (main[a].w + main[b].w) / 2 - 0.01 || Math.abs(main[a].y - main[b].y) >= (main[a].h + main[b].h) / 2 - 0.01, [main[a].id, main[b].id]);
      for (const m of [ui.fill, ui.rings, ui.live]) { let out = 0, bad = 0; for (let v = 0; v < m.count; v++) { if (Math.abs(m.verts[v * 3]) > hw + 2 || m.verts[v * 3 + 1] > hh + 2 || m.verts[v * 3 + 1] < -hh - 42) out++; if (![0, 1, 2, 3].every(k => m.colors[v * 4 + k] >= 0 && m.colors[v * 4 + k] <= 1)) bad++; } check(`wide ${name} stays on the panel`, !out && !bad && m.count < 65000, [out, bad, m.count]); }
      if (!hits.some(h => h.id === "next")) break; ui.press("next");
    }
    check(`${name} has a way out`, ui.hits.some((h: any) => h.id === "close") && ui.hits.some((h: any) => h.id === "tab:Settings") && ui.hits.some((h: any) => h.id === "back") === !ui.order.includes(name)); if (ui.order.includes(name)) check(`${name} is next to its neighbors`, ui.group.pages.every((p: string) => ui.hits.some((h: any) => h.id === `page:${p}`))); check(`${name} lights up one tab`, ui.hits.filter((h: any) => h.id.startsWith("tab:") && h.light).length === 1);
  }
  // Everything that the small menu can do is on some page of the wide one.
  const found = new Set<string>(); for (const name of ui.order) { go(name); for (let i = 0; i < 12; i++) { ui.build(); for (const h of ui.hits) if (h.id.startsWith("item:")) found.add(h.id.slice(5)); if (!ui.hits.some((h: any) => h.id === "next")) break; ui.press("next"); } }
  const lost = ui.all.map((i: any) => i.id).filter((id: string) => !found.has(id)); same("nothing is missing", lost, []);
  // The big switch works and the panel is only painted again when the colors change.
  go("Checker"); ui.build(); ui.press("item:gun"); same("big switch", client.s.gun, true); const fill = () => [...F.layers].find(l => l.name === "LibPasteMenu")!.uploads; t.frames(3); const n = fill(); go("Trails"); t.frames(3); ui.press("item:fx.trail"); t.frames(3); same("the panel is kept", fill(), n); client.s.dockColor = 0; go("Skins"); t.frames(3); same("until the colors change", fill(), n + 1);
  // Search and back.
  ui.press("search"); for (const k of "RAIN") ui.press(`key:${k}`); ui.build(); ui.press("item:world.rain"); same("search works", client.s.weather, 2); ui.press("back"); same("back goes where you were", ui.page, "Skins"); ui.press("search"); ui.press("item:page.Room"); ui.press("tab:Players"); same("tabs forget the way", ui.stack.length, 0); quiet(t);
  // Every page survives switching the layout.
  for (const name of [...ui.order, "Player", "Join", "Search", "Home", ...ui.groups.map((g: any) => `@${g.name}`)]) { ui.wide = false; ui.home(); if (name !== "Home") ui.open(name); ui.build(); ui.wide = true; ui.build(); ui.buildLive(); check(`${name} is there on the wide one`, ui.order.includes(name) || /^(Home|@.*)$/.test(name) ? ui.order.includes(ui.page) : ui.page === name, ui.page); ui.press("back"); ui.build(); check(`${name} goes back to a tab`, ui.order.includes(ui.page), ui.page); const was = ui.page; ui.wide = false; ui.build(); same(`${name} is the same page on the small one`, [ui.page, ui.stack.map((s: any) => s.page)], [was, ["Home", `@${ui.group.name}`]]); ui.press("back"); same("then its list", ui.page, `@${ui.group.name}`); ui.press("back"); same(`${name} home`, ui.page, "Home"); ui.wide = true; }
  // Arrows go both ways and through all of them.
  ui.wide = false; ui.home(); for (const item of ui.all.filter((i: any) => i.less)) { const page = ui.order.find((p: string) => ui.pages[p].items().some((x: any) => x.id === item.id)); ui.home(); ui.open(page); const read = () => ui.all.find((i: any) => i.id === item.id).label(); client.s.fxPet = true; client.s.lowPower = false; const at = read(); ui.press(`less:${item.id}`); ui.build(); const other = read(); ui.press(`item:${item.id}`); check(`${item.id} goes back and forth`, read() === at && (other !== at || item.id === "perf.rate"), [at, other, read()]); }
}

// ---- things that are new
if (turn("news")) {
  const t = boot({ told: true, seen: ["3.7"] }), { ui, client } = t, sign = (id: string) => !!ui.list().find((i: any) => i.id === id)?.fresh?.(); t.open();
same("groups with something new", ui.list().filter((i: any) => i.fresh()).map((i: any) => i.label), ["Fun"]); t.poke("item:group.Fun"); same("and the pages", ui.list().filter((i: any) => i.fresh()).map((i: any) => i.label), ["Fun"]);
  t.poke("item:page.Fun"); check("the new thing has a sign", ["tagsound", "tagkind", "feed"].every(n => sign(`fun.${n}`)) && !sign("fun.boop")); t.poke("back"); same("once you saw it the sign is gone", sign("page.Fun"), false); t.poke("home"); same("nothing else is new", ui.list().filter((i: any) => i.fresh()).length, 0); t.frames(80); check("it is saved", t.file().seen.includes("Fun") && t.file().seen[0] === VERSION, t.file().seen); quiet(t);
  const n = boot({ told: false }); n.open(); n.ui.home(); check("nothing is marked the first time", n.ui.list().every((i: any) => !i.fresh())); void client;
}
if (turn()) {
  for (const text of ["short", "Other LibPaste users in private lobbies see your knife and cape", "Averyveryveryveryveryveryveryveryverylongwordwithoutanyspaces"]) { const l = halves(text, 1.25, 254); same("no word gets lost", l.join(" "), text); check("fits on two lines", l.length <= 2); }
}

// ---- search and join
if (turn()) {
  const t = boot({ rooms: ["OLD1"] }), { ui, g } = t; t.open();
  t.poke("search"); for (const k of "RAIN") t.poke(`key:${k}`); same("search finds things", ui.results().map((i: any) => i.id), ["fx.color", "world.clear", "world.rain"]); t.poke("item:world.rain"); same("results can be used", t.client.s.weather, 2);
  t.poke("key:del"); t.poke("key:space"); same("keys work", ui.query, "RAI "); t.poke("search"); same("search again closes it", ui.page, "Home");
  g.net.InRoom = false; t.frames(40);
  t.page("item:page.Room", "next", "item:room.join"); same("join page", ui.page, "Join"); for (const k of "AB1") t.poke(`key:${k}`); t.poke("item:join.AB1"); same("joins through the computer", g.seen.joined, ["AB1"]);
  t.poke("back"); same("back keeps the page", [ui.page, ui.index], ["Room", 1]);
  t.page("prev", "item:room.rejoin"); same("rejoin uses the last room", g.seen.joined, ["AB1", "JT98"]);
  same("only real codes", [t.world.join("a b"), t.world.join(""), t.world.join("<b>"), t.world.join("ABCDEFGHIJKLM")], [false, false, false, false]); same("rooms are remembered", t.client.s.rooms, ["JT98", "OLD1"]);
  quiet(t);
}

// ---- players and platforms
if (turn()) {
  const t = boot(), { g, world } = t, names = () => { world.players(); t.frames(70); return world.players(); }; t.frames(3);
  let p = names(); same("everyone is there and you are first", p.map(x => x.name), ["PIXELPASTE", "SANDELS", "ASH", "TUMEUT"]);
  same("platforms", p.map(x => x.platform && `${x.platform.name}${x.platform.sure ? "" : "?"}`), ["Quest", "Steam", "PC?", "Steam?"]);
  same("stats", p.map(x => [x.fps, x.ping, x.host, x.code]), [[p[0].fps, 43, false, "9 4 7"], [90, 40, true, "6 6 9"], [144, 40, false, "9 0 3"], [72, 40, false, "9 7 4"]]); check("your own fps are real", p[0].fps! > 60 && p[0].fps! < 80, p[0].fps);
  const rev = p[1].rev; t.frames(100); same("nothing new means no new work", world.players()[1].rev, rev);
  g.voice(g.rigs[1], true); t.frames(20); same("talking shows fast", world.players()[1].talking, true); g.voice(g.rigs[1], false); t.frames(20); same("and stops", world.players()[1].talking, false);
  const late = g.player("LATE", [0, 9, 0], [0, 0, 5], { ready: false }); g.active([...g.rigs, late]); p = names(); same("cosmetics still load", p[4].platform, null); for (let i = 0; i < 300; i++) { world.players(); t.frames(4); } same("after a while it guesses", world.players()[4].platform, { name: "Quest", sure: false });
  g.net.tags[late.Creator.UserId] = "Pico"; t.frames(60); same("a real answer wins", world.players()[4].platform, { name: "Pico", sure: true });
  const key = world.players()[4].key; late.Creator = g.player("NEXT", [1, 1, 1], [0, 0, 0]).Creator; late.playerNameVisible = "<color=red>NEXT</color>"; p = names(); check("a reused gorilla is a new player", p[4].key !== key); same("tags are cut out of names", p[4].name, "NEXT"); same("the old platform is forgotten", p[4].platform, null);
  const pins = F.pins; g.active(g.rigs.slice(0, 2)); p = names(); same("left players are gone", p.length, 2); check("their objects are let go", F.pins < pins, [F.pins, pins]);
  g.active([]); p = names(); same("you are always there", p.map(x => x.name), ["PIXELPASTE"]);
  g.rigs[1].dead = true; g.active(g.rigs); p = names(); same("deleted gorillas are skipped", p.map(x => x.name), ["PIXELPASTE", "ASH", "TUMEUT"]);
  quiet(t);
}
if (turn()) {
  // Every way to mute.
  const t = boot(), { g, world } = t; t.frames(3); world.players(); t.frames(5); const key = world.players()[1].key;
  same("mute through the board", [world.mute(key, true), g.seen.presses], [true, [["SANDELS", true, 3, true]]]); t.frames(6); same("shows as muted", world.players()[1].muted, true);
  g.board.statics.allScoreboardLines = []; same("mute without a board", [world.mute(key, false), g.rigs[1].rigContainer.quiet, g.rigs[1].rigContainer.hasManualMute], [true, false, true]);
  {
    const box = g.rigs[1].rigContainer, sound = () => box.Voice.SpeakerInUse.source.mute, shown = () => world.players()[1].muted, line = g.board.statics.allScoreboardLines;
    same("the sound is off too", [world.mute(key, true), sound(), shown()], [true, true, true]); box.Voice.SpeakerInUse.source.mute = false; t.frames(80); world.players(); t.frames(80); same("a new speaker stays quiet", [sound(), shown()], [true, true]);
    box.quiet = false; for (let i = 0; i < 5; i++) { world.players(); t.frames(30); } same("the real board wins", [shown(), sound()], [false, false]); same("and again", [world.mute(key, true), world.mute(key, false), box.quiet, sound(), shown()], [true, true, false, false, false]); g.board.statics.allScoreboardLines = line;
  }
  { const d = boot({}, g => { for (const r of g.rigs) r.rigContainer.klass.strip("SetMuted"); g.board.statics.allScoreboardLines = []; }); d.frames(5); d.world.players(); const k = d.world.players()[1].key; same("a game that ignores it gets the sound turned off", [d.world.mute(k, true), d.g.rigs[1].rigContainer.Voice.SpeakerInUse.source.mute, d.world.players()[1].muted], [true, true, true]); }
  same("you cannot mute yourself", [world.mute("me", true), world.players()[0].muted], [false, null]); same("unknown players are fine", world.mute("nope", true), false); quiet(t);
}

// ---- nametags
if (turn()) {
  const t = boot({ tags: true }), { g, client } = t; t.frames(120);
  const tags = () => t.layer("LibPasteTag"); same("tags for players in range", tags().length, 2);
  const at = (l: any) => l.tf.position as V3, near = (a: V3, b: V3) => length(sub(a, b)) < 1e-6; check("tags float over heads", tags().some(l => near(at(l), [0, 1.42, 3])) && tags().some(l => near(at(l), [2, 1.42, 4])), tags().map(at));
  const l = tags().find(l => near(at(l), [2, 1.42, 4]))!, look = rotate(l.tf.rotation, [0, 0, 1]), to = sub(at(l), g.eyes.pos as V3); check("tags look at you", to.every((v, i) => Math.abs(v / length(to) - look[i]) < 1e-6));
  const draws = [...F.layers].reduce((n, l) => n + l.uploads, 0); t.frames(200); same("a tag is only drawn again when it changes", [...F.layers].reduce((n, l) => n + l.uploads, 0), draws);
  client.s.tagRange = 2; g.rigs[3].head.rigTarget.pos = [0, 1, 20]; t.frames(10); same("range", tags().length, 3); g.rigs[3].head.rigTarget.pos = [0, 1, 50]; t.frames(3); same("far away is hidden", tags().length, 2);
  g.rigs[1].scaleFactor = 3; t.frames(3); check("bigger gorillas have higher tags", tags().some(l => near(at(l), [0, 2.26, 3])));
  client.s.tagSelf = true; t.frames(10); same("your own tag", tags().length, 3);
  g.active(g.rigs.slice(0, 2)); t.frames(60); same("tags leave with the player", tags().length, 2); const n = F.layers.size; g.active(g.rigs); t.frames(60); same("old tags get reused", F.layers.size, n);
  client.s.tags = false; t.frames(3); same("off means off", tags().length, 0); quiet(t);
}

// ---- alerts and hud
if (turn()) {
  const t = boot({ joins: true, leaves: true, hud: true, hudMods: true, hudTimer: true, hudBattery: true, hudRoom: true, hudPing: true, tags: true }), { g, client } = t, notes = () => (client as any).hud.notes.map((n: any) => n.text);
  t.frames(60); same("no alerts for people who were already there", notes(), []); check("hud is there", t.layer("LibPasteHud").length === 1);
  t.frames(300); const late = g.player("LATE", [0, 9, 0], [0, 0, 5]); late.playerNameVisible = ""; late.Creator.NickName = ""; g.active([...g.rigs, late]); t.frames(60); same("waits for the name", notes(), []); late.playerNameVisible = "LATE"; t.frames(90); same("join alert", notes(), ["LATE joined"]);
  g.active(g.rigs.slice(0, 3)); t.frames(60); same("leave alerts", notes(), ["LATE joined", "TUMEUT left", "LATE left"]); t.frames(400); same("alerts go away", (client as any).hud.empty({ stats: null, mods: [], timer: null }, time), true);
  g.net.InRoom = false; t.frames(60); g.net.InRoom = true; g.net.RoomName = "NEW1"; t.frames(60); g.active(g.rigs); t.frames(60); same("no alerts right after joining a room", notes(), []);
  const h = t.layer("LibPasteHud")[0], d = sub(h.tf.position, g.eyes.pos as V3); check("hud floats in front of you", Math.abs(length(d) - 0.6) < 1e-6 && d[2] > 0.59, d);
  same("mod list leaves the hud out", client.ui.enabled().some(n => /HUD|Stopwatch|Mod List/.test(n)), false); check("mod list knows the rest", ["Nametags", "Join Alerts", "Leave Alerts"].every(n => client.ui.enabled().includes(n)), client.ui.enabled());
  client.s.hudSpeed = client.s.hudPlayers = true; for (let i = 0; i < 40; i++) { (g.eyes.pos as V3)[2] += 0.07; t.frames(1); } check("speed is right", Math.abs((client as any).speed - 5) < 0.01, (client as any).speed); (g.eyes.pos as V3)[2] += 50; t.frames(3); same("a teleport is not fast", (client as any).speed, 0);
  Object.assign(client.s, { hud: false, hudMods: false, hudTimer: false }); t.frames(3); same("hud off", t.layer("LibPasteHud").length, 0); quiet(t);
}

// ---- time and weather never reach other players
if (turn()) {
  const t = boot({ time: 4, weather: 2 }), { g, client } = t, day = g.day, now = () => [day.currentSetting, day.lastSentTimeIndex, day.overrideWeather, day.overrideWeatherType];
  t.frames(60); same("sunset and rain", now(), [1, 6, true, 1]);
  F.call(day, "OnPlayerJoined"); same("new players get the real time", g.seen.sent, [[0, 3, false, 0]]); same("you keep yours", now(), [1, 6, true, 1]);
  day.currentSetting = 1; day.lastSentTimeIndex = 2; day.overrideWeather = false; t.frames(60); same("a room can not take it away", now(), [1, 6, true, 1]); F.call(day, "OnPlayerJoined"); same("the new real time is known", g.seen.sent.at(-1), [1, 2, false, 1]);
  client.s.time = 5; client.s.weather = 1; t.frames(60); same("switching", now(), [1, 0, true, 0]); F.call(day, "OnPlayerJoined"); same("still the real one", g.seen.sent.at(-1), [1, 2, false, 1]);
  client.s.time = 0; client.s.weather = 0; t.frames(60); same("the game gets it back", now(), [1, 2, false, 0]);
  const calls = g.Day.methods.SetTimeOfDay.calls; t.frames(200); same("and is left alone", g.Day.methods.SetTimeOfDay.calls, calls); F.call(day, "OnPlayerJoined"); same("nothing is swapped anymore", g.seen.sent.at(-1), [1, 2, false, 0]);
  client.s.time = 3; t.frames(60); day.currentSetting = 0; t.frames(60); client.s.time = 0; t.frames(60); same("a running clock starts again", [day.currentSetting, day.computerInit, day.lastIndex], [0, false, 0]);
  client.s.time = 2; t.frames(60); client.stop(); same("stopping gives it back too", day.currentSetting, 0); same("stopping removes everything", F.layers.size, 0); quiet(t);
}
{ const t = boot({ time: 4 }, g => g.Day.strip("SetTimeOfDay")); t.frames(60); same("time stays off without SetTimeOfDay", [t.g.day.currentSetting, t.world.can("time")], [0, false]); }
// Without a way to protect the others it only works while someone else hosts the room.
for (const gone of ["OnPlayerJoined", "lastSentTimeIndex", "currentSetting"]) {
  const t = boot({ time: 4 }, g => g.Day.strip(gone)), calls = () => t.g.Day.methods.SetTimeOfDay.calls; t.frames(60); same(`time works without ${gone} while someone else hosts`, [calls(), t.world.can("time")], [1, true]);
  t.g.me.Creator.IsMasterClient = true; const n = calls(); t.frames(1500); check(`and stops when you host without ${gone}`, calls() <= n + 1, [n, calls()]); same("it stays stopped", (t.world as any).sky.slot, null); quiet(t);
}
// Newer and older versions want other things after the number.
for (const kinds of [["i32"], ["i32", "bool", "ref"], ["i32", "bool", "bool", "f32"], ["i32", "string"]]) { let got: any[] = []; const t = boot({ time: 4 }, g => { const f = g.Day.methods.SetTimeOfDay as any; g.Day.spec.kinds!.SetTimeOfDay = kinds; Object.defineProperty(f, "args", { value: kinds.length }); f.body = (_d: any, ...a: any[]) => { got = a; }; }); t.frames(60); same(`time with ${kinds}`, got, [6, ...kinds.slice(1).map(k => (k === "bool" ? true : k === "f32" ? 0 : null))]); }
{ const t = boot({ time: 4 }, g => { g.Day.spec.kinds!.SetTimeOfDay = ["string", "bool"]; }); t.frames(60); same("a time that is no number is not ours", t.world.can("time"), false); }

// ---- visuals
if (turn()) {
  const all = Object.fromEntries(FX.map(f => [f, true])), at = (n: string) => INPUT.indexOf(n as any);
  const t = boot({ ...all, trailStyle: 3, petKind: 2 }), { g, client } = t, fx = client.menu && (client as any).fx; t.frames(10);
  const I = () => fx.engine.input as Float32Array, near = (n: string, v: number[]) => check(`${n} reaches the C code`, v.every((x, i) => Math.abs(I()[at(n) + i] - x) < 1e-5), [...I().slice(at(n), at(n) + 3)]);
  same("only one object for all of them", F.layers.size, 1); near("headX", g.eyes.pos); near("leftTipX", g.tip.left.pos); near("rightTipX", g.tip.right.pos); near("rightX", [1, 0, 0]); near("frontX", [0, 0, 1]); near("dt", [0.014]); near("size", [1]); near("trailStyle", [3]); near("petKind", [2]); near("quality", [1]); near("restart", [0]);
  check("every visual is handed over", FX.every(f => I()[at(f)] === 1)); g.touch.left = true; t.frames(1); near("leftTouch", [1, 0]); t.frames(1, 3000); near("restart", [1]); t.frames(1); near("restart", [0]);
  g.Body.strip("IsHandTouching"); same("no touch info is fine", t.world.touching("left"), null);
  Object.assign(client.s, Object.fromEntries(FX.map(f => [f, false]))); t.frames(2); same("nothing left when off", F.layers.size, 0); const runs = F.native.runs; t.frames(20); same("and nothing runs", F.native.runs, runs); quiet(t);
  for (const f of FX) { const t = boot({ [f]: true }); t.frames(5); same(`${f} draws`, t.layer("LibPasteFx").length, 1); t.client.stop(); same(`${f} stops clean`, F.layers.size, 0); quiet(t); }
}
if (turn()) {
  const t = boot(); t.open(); t.page("item:page.Visuals", "item:fx.crazy"); check("crazy mode turns everything on", FX.every(f => t.client.s[f])); t.poke("item:fx.crazy"); check("and off again", FX.every(f => !t.client.s[f]));
  F.native.fail = true; const b = boot({ fxTrail: true, tags: true }); b.frames(1200); check("the rest works when the C code can not be built", b.layer("LibPasteTag").length > 0 && b.layer("LibPasteFx").length === 0); same("and it only says so once", F.logs.filter(l => l.includes("no compiler")).length, 1); F.native.fail = false;
}

// ---- what the marks mean
if (turn()) {
  const names = (keys: string[], codes: number[] = []) => { const r = judge({ keys, codes }); return `${r.marks.map(m => `${m.name}:${m.kind}`).join(" ")}${r.faked ? " FAKED" : ""}`; }, says = (keys: string[] | null, codes: number[] = [], slow = false) => verdict({ ...(keys ? judge({ keys, codes }) : { marks: null, faked: false }), slow })[0];
  same("the game's own things are no mods", names(["didTutorial", "mothershipId", "platform", "gtfcExpirationTime", "isRedTeam", ""]), "");
  same("shirts are fine", names(["GorillaShirts", "GS", "gorillashirtsfeb26"]), "Gorilla Shirts:ok"); same("worst ones come first", names(["zzz", "GorillaShirts", "GrateVersion", "GENESIS"]), "Genesis:menu Grate:maybe Gorilla Shirts:ok zzz:unknown");
  same("menu messages count", names(["gfaces"], [68, 53, 68]), "ii / Seralyth type:menu Gorilla Faces:ok"); same("seralyth by name and by message", [names(["Seralyth NetworkMenu"]), names(["Seralyth NetworkMenu"], [63])], ["Seralyth:menu", "Seralyth:menu"]); same("other messages do not count", names([], [201, 3]), "");
  same("one rank word is nothing special", names(["rank"]), "rank:unknown"); same("all of them are a menu", names(["level", "permissions", "privilege", "rank", "role"]), "ME Universal:menu");
  const many = ["genesis", "void", "cronos", "orbit", "gfaces", "gtrials", "cats", "msp"]; same("too many at once are fake", names(many), " FAKED"); same("a real message still counts then", names(many, [68]), "ii / Seralyth type:menu FAKED"); same("ten unknown ones are not fake", names([..."abcdefghij"]).includes("FAKED"), false);
  same("odd letters are safe", names(["\u202e<b>\n" + "x".repeat(50)]).length < 40, true);
  same("verdicts", [says([]), says(["gfaces"]), says(["zzz", "gfaces"]), says(["GrateVersion", "zzz"]), says(["void", "gfaces"]), says([], [68]), says(many), says([], [], true), says(null), says(["void"], [], true)],
    ["NO MODS SHOWN", "NORMAL MODS SHOWN", "UNKNOWN MODS", "MAYBE A CHEAT", "CHEAT MENU SIGN", "CHEAT MENU SIGN", "FAKES ITS MODS", "UNDER 60 HZ", "CANNOT READ MODS", "CHEAT MENU SIGN"]);
}

// ---- checker gun
if (turn()) {
  const t = boot({ gun: true, gunLock: false, gunAlert: false }), { g, client, world } = t, gun = (client as any).gun, fx = (client as any).fx, card = () => t.layer("LibPasteCard").length, I = (n: string) => fx.engine.input[INPUT.indexOf(n as any)];
  const aim = (to: V3, side: "left" | "right" = "right") => { const h = (g.hand as any)[side]; h.rot = lookAlong(sub(to, h.pos)); }, hold = (grip: number, trigger = 0) => { g.poller.rightControllerGripFloat = grip; g.poller.rightControllerIndexFloat = trigger; };
  const name = () => t.world.players().find(p => p.key === gun.target)?.name ?? null, [, sandels, ash] = g.rigs;
  t.frames(60); same("nothing without the grip", [gun.beam, card(), t.layer("LibPasteFx").length], [null, 0, 0]); same("but it is built already", !!fx.engine, true); check("and listens", g.wire.methods.OnEvent.listeners.size === 1);
  aim([0, 1, 3]); hold(1); const buzz = g.seen.buzz.length; t.frames(12); same("points at a player", [name(), card(), t.layer("LibPasteFx").length], ["SANDELS", 1, 1]); same("a small buzz in that hand", [g.seen.buzz.length - buzz, g.seen.buzz.at(-1)[0]], [1, false]);
  same("the C code gets the line", [I("gun"), I("found"), I("spin")], [1, 1, 0]); check("it starts at the hand and ends at the player", Math.abs(I("gunX") - 0.3) < 0.1 && I("aimZ") > 2.5 && I("aimZ") < 3.2, [I("gunX"), I("aimZ")]); check("in the color of the player", Math.abs(I("markB") - 1) < 1e-6);
  same("asks the walls of the game", [[...g.rays.masks], [...g.rays.kind]], [[513], [1]]);
  hold(1, 1); t.frames(3); const early = I("spin"); t.frames(60); check("trigger turns it into a spiral slowly", early > 0.05 && early < 0.7 && I("spin") > 0.97, [early, I("spin")]); hold(1); t.frames(90); same("and back", I("spin"), 0);
  hold(0.5); t.frames(5); same("half a grip keeps it", !!gun.beam, true); hold(0.2); t.frames(2); same("letting go hides all", [gun.beam, card(), t.layer("LibPasteFx").length], [null, 0, 0]); hold(0.5); t.frames(5); same("half a grip does not start it", gun.beam, null); hold(1); t.frames(12);
  // Walls and distance.
  g.walls.push([2, -9, 9]); t.frames(3); same("not through walls", [name(), card(), I("found")], [null, 0, 0]); check("line stops at the wall", Math.abs(I("aimZ") - 2) < 0.01, I("aimZ")); g.walls.length = 0;
  g.walls.push([1.5, -0.12, 0.12]); t.frames(3); same("not when only the hand looks past the wall", name(), null); g.walls.length = 0; t.frames(3); same("back again", name(), "SANDELS");
  const at = sandels.transform.pos; for (const [range, ok, far] of [[0, 4.8, 5.3], [1, 9.7, 10.4], [2, 14.6, 15.4]]) { client.s.gunRange = range; sandels.transform.pos = [0, 1, ok]; aim([0, 1, ok]); t.frames(20); same(`${ok} m is close enough`, name(), "SANDELS"); sandels.transform.pos = [0, 1, far]; aim([0, 1, far]); t.frames(1); same(`${far} m is too far`, [name(), card(), I("found")], [null, 0, 0]); }
  sandels.transform.pos = at; client.s.gunRange = 1; aim([0, 1, 30]); t.frames(20); ash.transform.pos = [0, 1, 2]; aim([0, 1, 2]); t.frames(20); same("the closer one wins", name(), "ASH"); ash.transform.pos = [2, 1, 4];
  aim([0.3, 1, -9]); t.frames(25); same("nobody behind you", name(), null); aim([0, 1, 3]); t.frames(25);
  // The card.
  const uploads = () => [...F.layers].find(l => l.name === "LibPasteCard")!.uploads, before = uploads(); t.frames(100); check("the card is only drawn when something changed", uploads() - before <= 1, uploads() - before);
  sandels.Creator.PlayerRef.CustomProperties.set("GorillaShirts", "1"); t.frames(60); same("new marks show up", gun.report.marks, [{ name: "Gorilla Shirts", kind: "ok" }]);
  const send = (client_: any, sender: number, code: number) => { (world as any).watch.take = (each: any) => { each(client_, sender, code); (world as any).watch.take = () => {}; }; t.frames(90); };
  send({ equals: () => false }, sandels.Creator.ActorNumber, 68); same("voice messages do not count", gun.report.marks.length, 1); send(g.photon.statics.NetworkingClient, ash.Creator.ActorNumber, 68); same("messages of others do not count", gun.report.marks.length, 1);
  send(g.photon.statics.NetworkingClient, sandels.Creator.ActorNumber, 68); same("a menu message counts", gun.report.marks[0], { name: "ii / Seralyth type", kind: "menu" }); g.net.RoomName = "OTHER"; t.frames(120); same("a new room starts over", gun.report.marks.length, 1);
  sandels.rigContainer.m_playerStats.FPS = 45; t.frames(130); same("a short drop is fine", gun.report.slow, false); t.frames(200); same("staying low is not", gun.report.slow, true); sandels.rigContainer.m_playerStats.FPS = 59; t.frames(120); same("59 is a normal 60 Hz screen", gun.report.slow, false);
  sandels.dead = true; t.frames(3); same("someone who is gone", name(), null); sandels.dead = false; quiet(t);
  client.s.rightHand = true; aim([2, 1, 4], "left"); t.frames(3); same("other hand now", gun.beam, null); g.poller.leftControllerGripFloat = 1; t.frames(60); same("left hand works too", name(), "ASH");
  client.s.gun = false; t.frames(60); same("off removes it all", [F.layers.size, g.wire.methods.OnEvent.listeners.size], [0, 0]); client.s.gun = true; t.frames(60); check("on again", card() === 1 && g.wire.methods.OnEvent.listeners.size === 1); client.stop(); same("stops clean", [F.layers.size, g.wire.methods.OnEvent.listeners.size], [0, 0]); quiet(t);
}
// ---- holding on to someone
if (turn("lock")) {
  const t = boot({ gun: true }), { g, client } = t, gun = (client as any).gun, fx = (client as any).fx, I = (n: string) => fx.engine.input[INPUT.indexOf(n as any)], [me, sandels, ash] = g.rigs, H = g.hand.right as any, home = [...sandels.transform.pos] as V3, home2 = [...ash.transform.pos] as V3;
  const aim = (to: V3) => { H.rot = lookAlong(sub(to, H.pos)); }, name = () => t.world.players().find(p => p.key === gun.target)?.name ?? null, card = () => t.layer("LibPasteCard").length, hold = (grip: number, trigger = 0) => { g.poller.rightControllerGripFloat = grip; g.poller.rightControllerIndexFloat = trigger; }, end = () => ["aimX", "aimY", "aimZ"].map(I) as V3, off = (a: V3, b: V3) => length(sub(a, b)), ms = (n: number) => t.frames(Math.ceil(n / 14)); void me;
  t.frames(60); aim([0.45, 1.25, 3]); const buzz = g.seen.buzz.length; hold(1); t.frames(2); same("roughly is enough", [name(), card(), g.seen.buzz.length - buzz], ["SANDELS", 1, 1]); check("the corners close in", I("lock") > 0 && I("lock") < 0.5, I("lock")); t.frames(30); same("and stay there", I("lock"), 1);
  check("the line ends at the player", off(end(), [0, 0.88, 3]) < 0.02, end()); check("and starts where the hand points", length([I("bendX"), I("bendY"), I("bendZ")]) > 0.3); aim([0, 0.88, 3]); t.frames(40); check("a straight line has no bend", length([I("bendX"), I("bendY"), I("bendZ")]) < 0.05);
  // Running around like crazy.
  aim([0, 1, 3]); let lost = 0, worst = 0; for (let i = 0; i < 400; i++) { sandels.transform.pos = [Math.sin(i / 17) * 1.3, 1 + Math.abs(Math.sin(i / 9)) * 0.9, 3 + Math.cos(i / 23)]; t.frames(1); if (name() !== "SANDELS") lost++; worst = Math.max(worst, off(end(), add(sandels.transform.pos as V3, [0, -0.12, 0]))); } same("never loses a crazy monkey", lost, 0); check("the end sticks to them", worst < 0.02, worst); same("only one buzz for all of that", g.seen.buzz.length - buzz, 1); same("and nobody moved your hands", H.pos.length, 3);
  sandels.transform.pos = [...home];
  // Walls. A short duck is fine but it never shows where they went.
  t.frames(3); const was = end(); g.walls.push([2, -9, 9]); sandels.transform.pos = [0.8, 1, 3.4]; ms(600); same("waits for someone behind a wall", [name(), card(), I("found"), I("lock")], ["SANDELS", 1, 0, 0]); check("but does not tell where they went", off(end(), was) < 0.001, [end(), was]); g.walls.length = 0; t.frames(2); same("right back on", [name(), I("found"), g.seen.buzz.length - buzz], ["SANDELS", 1, 1]);
  g.walls.push([2, -9, 9]); ms(1150); same("gone for good after a second", [name(), card(), I("found")], [null, 0, 0]); g.walls.length = 0; sandels.transform.pos = [...home]; t.frames(3); same("and back when you see them", name(), "SANDELS");
  // Range.
  client.s.gunRange = 0; aim([0, 1, 8]); sandels.transform.pos = [0, 1, 4.6]; t.frames(40); same("close enough", name(), "SANDELS"); sandels.transform.pos = [0, 1, 5.6]; ms(500); same("no light on someone too far", I("found"), 0); ms(700); same("then it lets go", name(), null); sandels.transform.pos = [...home]; client.s.gunRange = 1; t.frames(3);
  // Behind your back.
  aim([0, 1, 3]); t.frames(20); same("still there", name(), "SANDELS"); const r = g.eyes.rot; g.eyes.rot = [0, 1, 0, 0]; ms(400); same("not when you look the other way", I("found"), 0); ms(900); same("so it lets go", name(), null); g.eyes.rot = r; t.frames(4);
  // Someone else.
  ash.transform.pos = [1.6, 1, 3]; aim([0, 1, 3]); t.frames(20); same("one of two", name(), "SANDELS"); aim([0.55, 1, 3]); t.frames(40); same("a bit off is still the same one", name(), "SANDELS"); aim([1.6, 1, 3]); t.frames(6); same("a quick swing over someone does nothing", name(), "SANDELS"); t.frames(30); same("a flick to someone else", name(), "ASH");
  hold(1, 1); aim([0, 1, 3]); t.frames(120); same("the trigger keeps it", name(), "ASH"); hold(1); t.frames(40); same("and without it you can switch", name(), "SANDELS"); hold(1, 1); t.frames(20); g.walls.push([2, -9, 9]); ms(1200); same("a wall wins over the trigger", name(), null); g.walls.length = 0; hold(1); t.frames(4); same("again", name(), "SANDELS");
  ash.transform.pos = [0.3, 1, 3]; aim([0.12, 1, 3]); t.frames(60); same("two close together do not flicker", name(), "SANDELS"); ash.transform.pos = [...home2];
  // Pointing somewhere else and letting go.
  H.rot = lookAlong([-1, 0.2, 0.2]); ms(300); same("a swing is no goodbye", name(), "SANDELS"); ms(400); same("pointing far away is", [name(), I("found")], [null, 0]); aim([0, 1, 3]); t.frames(10); hold(0); t.frames(2); same("letting go drops it", [name(), gun.beam, card()], [null, null, 0]);
  // A new target flies over.
  hold(1); aim([0, 1, 9]); t.frames(20); quiet(t); client.s.gunLock = false; t.frames(3); aim([1, 1, 3]); t.frames(30); same("off means exact again", name(), null); client.stop(); same("stops clean", F.layers.size, 0); quiet(t);
}
if (turn()) {
  const t = boot({ gun: true }, g => { g.physics.strip("Raycast"); }); t.g.poller.rightControllerGripFloat = 1; t.g.hand.right.rot = lookAlong(sub([0, 1, 3], t.g.hand.right.pos)); t.frames(80); same("no wall check means no players", [(t.client as any).gun.target, t.world.can("checker")], [null, false]);
  const x = boot({ gun: true }, g => { F.classes.delete("ControllerInputPoller"); }); x.frames(5); x.g.xr.buttons.add("5GripButton"); x.g.xr.buttons.add("5TriggerButton"); x.g.hand.right.rot = lookAlong(sub([0, 1, 3], x.g.hand.right.pos)); x.frames(80); check("works with plain controller buttons", (x.client as any).gun.target && (x.client as any).gun.spin > 0.9);
  const o = boot({ gun: true }, g => { F.classes.delete("ExitGames.Client.Photon.EventData"); g.rigs[1].Creator.PlayerRef = null; }); o.g.poller.rightControllerGripFloat = 1; o.g.hand.right.rot = lookAlong(sub([0, 1, 3], o.g.hand.right.pos)); o.frames(80); same("unreadable marks are not called clean", (o.client as any).gun.report.marks, null);
}

// ---- room info
if (turn()) {
  const t = boot({ hideCode: true }), { g, world } = t; t.frames(60); same("room", world.room(), { code: "JT98", players: 4, max: 10, priv: true, mode: "Infection", region: "US" }); same("battery", world.battery(), 87);
  t.open(); t.page("item:page.Room"); same("the code can be hidden", t.ui.rows[0].item.side(), "Hidden"); g.net.InRoom = false; t.frames(60); same("no room", world.room(), null); same("page follows", t.ui.rows[0].item.side(), "None"); quiet(t);
}

// ---- one hook per frame
if (turn()) {
  F.forget(); const g = createGame(); let n = 0; const off = hookFrames(() => { n++; }), draw = g.canvas.methods.SendWillRenderCanvases;
  for (let i = 0; i < 5; i++) { g.time.statics.frameCount++; draw.call(null); draw.call(null); } same("extra canvas updates do not count twice", n, 5); off(); g.time.statics.frameCount++; draw.call(null); same("the hook can be removed", n, 5);
}

// ---- things that are only allowed in private rooms
const PUBLIC = (g: ReturnType<typeof createGame>) => { g.net.SessionIsPrivate = false; g.photon.statics.CurrentRoom.IsVisible = true; };
const PRIVATE = (g: ReturnType<typeof createGame>) => { g.net.SessionIsPrivate = true; g.photon.statics.CurrentRoom.IsVisible = false; };
const everything = Object.fromEntries(PRACTICE.map(k => [k, true]));
const hiddenLeaves = (g: ReturnType<typeof createGame>) => g.scenery.filter((r: any) => !r.enabled).map((r: any) => r.name).join();
if (turn()) {
  const t = boot({ ...everything }), { g, client } = t, p = client.practice as any, normal = "fallleaves";
  g.mode.currentInfected = [g.rigs[2].Creator, g.rigs[1].Creator, g.rigs[3].Creator, g.rigs[0].Creator]; t.frames(80);
  check("runs in a private room", (client as any).allowed); same("only leaves are hidden", hiddenLeaves(g), "smallleaves,UnityTempFile-12,fallleaves"); same("no fog", [g.fog.on, g.fog.ground[3]], [false, 0]); same("no rain", [g.day.overrideWeather, g.day.overrideWeatherType], [true, 0]);
  // Every way a room can stop being private for sure.
  const ways: [string, () => void, () => void][] = [
    ["public", () => PUBLIC(g), () => { g.net.SessionIsPrivate = true; g.photon.statics.CurrentRoom.IsVisible = false; }],
    ["not sure", () => { g.photon.statics.CurrentRoom.IsVisible = true; }, () => { g.photon.statics.CurrentRoom.IsVisible = false; }],
    ["game says public", () => { g.net.SessionIsPrivate = false; }, () => { g.net.SessionIsPrivate = true; }],
    ["no room", () => { g.net.InRoom = false; }, () => { g.net.InRoom = true; }],
  ];
  for (const [name, leave, back] of ways) {
    leave(); t.frames(9);
    check(`off when ${name}`, !(client as any).allowed); same(`leaves are back when ${name}`, hiddenLeaves(g), normal); same(`fog is back when ${name}`, [g.fog.on, g.fog.ground[3]], [true, 0.8]);
    same(`nothing is shown when ${name}`, p.out, { ring: null, near: null, flash: 0, jump: null, route: null }); check(`no layers when ${name}`, !t.layer("LibPastePath").length && !t.layer("LibPasteGhost").length && !t.layer("LibPasteOverlay").length);
    t.frames(40); check(`rain is given back when ${name}`, !g.day.overrideWeather); check(`still off when ${name}`, !(client as any).allowed); back(); t.frames(80); check(`on again after ${name}`, (client as any).allowed && hiddenLeaves(g) !== normal, hiddenLeaves(g));
  }
  // Something breaks while it is on and then the room changes.
  (client as any).rest.scenery = time + 5000; PUBLIC(g); t.frames(9); same("an error never keeps it on", hiddenLeaves(g), normal);
  g.net.SessionIsPrivate = true; g.photon.statics.CurrentRoom.IsVisible = false; t.frames(80); g.tagger.dead = true; F.classes.get("GorillaTagger")!.statics.Instance = null; t.frames(9); check("off while the game loads", !(client as any).allowed && hiddenLeaves(g) === normal, hiddenLeaves(g));
  F.classes.get("GorillaTagger")!.statics.Instance = g.tagger; g.tagger.dead = false; t.frames(120); check("and on after that", hiddenLeaves(g) !== normal); quiet(t);
  client.stop(); same("stop gives it all back", [hiddenLeaves(g), g.fog.on, g.fog.ground[3], g.day.overrideWeather, F.layers.size], [normal, true, 0.8, false, 0]);
}
if (turn()) {
  // In the menu.
  const t = boot({}, PUBLIC), { ui, g } = t; t.open(); t.page("item:page.Practice"); t.poke("item:train.ring"); check("it can wait for a private room", t.client.s.soundRing && ui.toast.text === "Only works in private rooms", ui.toast);
  same("and is not on the mod list", ui.enabled(), ["Share Cosmetics", "Share in Pubs Too", "Share My Menu"]); check("the card says why", ui.list().find((i: any) => i.id === "train.ring").side() === "Private"); t.page("item:route.start"); same("no route in public", t.client.s.route, []);
  g.net.SessionIsPrivate = true; g.photon.statics.CurrentRoom.IsVisible = false; t.frames(60); same("now it counts", ui.enabled(), ["Share Cosmetics", "Share in Pubs Too", "Share My Menu", "Sound Ring"]); same("and says nothing", ui.list().find((i: any) => i.id === "train.ring").side(), ""); quiet(t);
}
if (turn()) {
  // A new map has new leaves and the ones that the game destroyed do not matter.
  const t = boot({ seen: ["3.9"], soundId: 0,  noLeaves: true }), { g } = t; t.frames(40); const before = F.pins, big = g.thing("leaves_canyon"); big.map = 2; g.scenery.push(big); g.scenery[1].dead = true; g.maps.ids.push(2); g.maps.ready = false; t.frames(400); same("waits for a map that still loads", [big.enabled, g.maps.searched], [true, [1]]); g.maps.ready = true; t.frames(120); check("and a bit longer", big.enabled); t.frames(160); same("new map", [big.enabled, g.maps.searched], [false, [1, 2]]);
  // Going back and forth keeps nothing from the maps that are gone.
  for (let i = 3; i < 12; i++) { g.scenery.pop()!.dead = true; g.maps.ids = [1, i]; const x = g.thing("leaves"); x.map = i; g.scenery.push(x); t.frames(300); if (x.enabled) check("every map", false, i); } same("nothing stays from old maps", [F.pins <= before + 1, g.maps.searched], [true, Array.from({ length: 11 }, (_, i) => i + 1)]); quiet(t); t.client.s.noLeaves = false; t.frames(3); check("back", g.scenery.at(-1)!.enabled); same("pins", (t.world as any).scenery.count, { hidden: 0, busy: false });
  // A lot of objects take many frames.
  g.maps.ids = [99]; for (let i = 0; i < 3000; i++) { const x = g.thing(`rock${i}`, i % 10 ? "atlas" : "leaves"); x.map = 99; g.scenery.push(x); } t.frames(80); const real = Date.now; let n = 0; Date.now = () => time + (n++) * 0.3; t.client.s.noLeaves = true; t.frames(4); const first = g.scenery.filter((r: any) => !r.enabled).length; Date.now = real; t.frames(300); check("works in small steps", first < 60 && g.scenery.filter((r: any) => !r.enabled).length > 300, first);
}

// ---- taggers
if (turn()) {
  const t = boot({ soundRing: true, tagDistance: true, tagFlash: true }), { g, client } = t, out = () => (client.practice as any).out, at = (i: number, pos: V3) => { g.rigs[i].head.rigTarget.pos = pos; };
  const infected = (...i: number[]) => { g.mode.currentInfected = i.map(n => g.rigs[n].Creator); };
  infected(1); at(1, [4, 1.2, 0]); at(2, [0, 1.2, 3]); t.frames(60); same("a tagger on the right", out().ring.map((v: number) => v > 0), [false, false, true, false, false, false, false, false]); check("distance", Math.abs(out().near - 4) < 0.4, out().near);
  const loud = out().ring[2]; at(1, [2, 1.2, 0]); t.frames(20); check("closer is brighter", out().ring[2] > loud); at(1, [0, 1.2, -5]); t.frames(20); check("behind you", out().ring[4] > 0 && out().ring[0] === 0); check("the ring is there", t.layer("LibPasteOverlay").length === 1);
  // It turns with your head.
  g.eyes.rot = lookAlong([0, 0, -1]); t.frames(20); check("turning around", out().ring[0] > 0 && out().ring[4] === 0); g.eyes.rot = [0, 0, 0, 1];
  at(1, [0, 1.2, 14]); t.frames(20); check("too far to hear", out().ring.every((v: number) => v === 0) && out().near === null, out()); at(1, [0, 1.2, 5]);
  const text = () => (client as any).hud.notes.map((n: any) => n.text).join(); t.frames(200); infected(1, 2); t.frames(20); check("someone got tagged", out().flash > 0.5 && text().includes("ASH got tagged"), [out().flash, text()]); t.frames(90); same("the flash ends", out().flash, 0);
  infected(1, 2, 0); t.frames(20); check("you got tagged", out().flash > 0.5 && text().includes("You got tagged")); check("your own team makes no sound", out().ring.every((v: number) => v === 0) && out().near === null);
  t.frames(300); infected(3); t.frames(300); infected(0, 1, 2, 3); t.frames(20); same("a new round is not news", out().flash, 0);
  // With a few players only one is it and the old list stays behind.
  g.mode.isCurrentlyTag = true; g.mode.currentIt = g.rigs[2].Creator; infected(1, 2, 3); t.frames(40); same("only one is it", ["me", ...client["players" as never] as any[]].map((p: any) => t.world.tagged(p === "me" ? p : p.key)).filter(Boolean).length, 1);
  F.classes.get("GorillaGameManager")!.statics.instance = new F.Klass("GorillaHuntManager").make({}); t.frames(40); same("a mode without tagging", [out().ring, out().near, t.world.tagged("me")], [null, null, null]); quiet(t);
}

// ---- hands and jumps and branches
if (turn()) {
  const t = boot({ handPath: true, jumpStats: true, speedGraph: true }), { g, client } = t, p = client.practice as any, eyes = g.eyes;
  t.frames(20); g.touch.left = true; t.frames(10); g.touch.left = false; t.frames(5); g.touch.right = true; t.frames(5); same("hits", p.hits.map((h: any) => h.side), ["left", "right"]); check("they are drawn", t.layer("LibPastePath").length === 1);
  g.touch.right = false; for (let i = 1; i <= 40; i++) { eyes.pos = [i * 0.1, 1.2 + Math.sin((i / 40) * Math.PI) * 1.5, 0]; t.frames(1); } g.touch.left = true; t.frames(1); check("a jump", p.jumped && Math.abs(p.jumped.far - 4) < 0.15 && Math.abs(p.jumped.high - 1.5) < 0.05, p.jumped); check("on the HUD", p.out.jump.includes("m far")); check("farthest", p.farthest > 3.12);
  const old = p.jumped; g.touch.left = false; t.frames(30); g.touch.left = true; t.frames(2); check("standing still is no jump", p.jumped === old); g.touch.left = false; t.frames(5); eyes.pos = [90, 1, 0]; t.frames(2); g.touch.left = true; t.frames(2); check("a teleport is no jump", p.jumped === old);
  for (let i = 0; i < 60; i++) { eyes.pos = [90 + i * 0.07, 1, 0]; t.frames(1); } const v = (client as any).speedGraph.values; check("speed graph", v.length > 5 && Math.abs(v.at(-1) - 5) < 0.4, v); t.frames(1100); same("hits fade away", p.hits.length, 0); quiet(t);
}
if (turn()) {
  // A thin thing and a thick wall and nothing else.
  const t = boot({ branches: true }), { g, client } = t, p = client.practice as any; g.walls.push([3, -0.15, 0.15]); t.frames(700); const dots = [...p.dots.values()] as any[]; check("finds a branch", dots.length > 2 && dots.every(d => Math.abs(d.pos[2] - 3) < 0.1 && Math.abs(d.pos[0]) < 0.4), dots.length); check("branches glow", t.layer("LibPastePath")[0]?.verts > 0);
  g.walls.length = 0; g.eyes.pos = [60, 1.2, 0]; g.walls.push([3, 40, 80]); t.frames(700); same("a wall is no branch", p.dots.size, 0); client.s.branches = false; t.frames(10); check("off", !t.layer("LibPastePath").length); quiet(t);
}

// ---- route and ghost
if (turn()) {
  const t = boot({ routeTimer: true, ghost: true }), { g, client, ui } = t, r = client.practice.route, eyes = g.eyes, walk = (from: V3, to: V3, n: number) => { for (let i = 1; i <= n; i++) { eyes.pos = from.map((v, k) => v + (to[k] - v) * (i / n)) as V3; t.frames(1); } }, A: V3 = [0, 1.2, 0], B: V3 = [10, 1.2, 0];
  t.frames(20); same("asks for a route", (client.practice as any).out.route.sub, "Set a start and a finish"); t.open(); t.page("item:page.Practice", "item:route.start"); same("start", client.s.route.slice(0, 2), ["0.00 1.20 0.00", ""]); eyes.pos = B; t.frames(5); ui.press("item:route.finish"); g.poller.leftControllerSecondaryButton = false; t.frames(30);
  same("both", [r.start, r.finish], [A, B]); eyes.pos = A; t.frames(5); same("ready", r.phase, "ready"); walk(A, B, 200); check("a time", r.phase === "off" && r.times.length === 1 && Math.abs(r.times[0] - 160 * 14) < 60, r.times); check("first one is the best", r.last?.best && r.last.diff === null); check("the ghost got saved", r.ghost && r.ghost.moments.length > 20);
  walk(B, A, 60); t.frames(3); check("the ghost waits at the start", length(sub(r.where(time)!.head, A)) < 1.2); for (let i = 1; i <= 100; i++) { eyes.pos = [i * 0.03, 1.2, 0]; t.frames(1); } const spot = r.where(time)!.head; check("the ghost runs", spot[0] > 4 && spot[0] < 6 && t.layer("LibPasteGhost").length === 1, spot);
  walk(eyes.pos, B, 300); same("slower", [r.times.length, r.last!.best], [2, false]); check("says how much", (client as any).hud.notes.some((n: any) => n.text.includes("s slower"))); const ghost = r.ghost; walk(B, A, 60); walk(A, B, 80); check("faster", r.last!.best && r.ghost !== ghost && r.times[0] < 1100, r.times); walk(B, A, 30); walk(A, B, 90); walk(B, A, 30); walk(A, B, 95); same("only three times", r.times.length, 3); check("sorted", r.times[0] < r.times[1] && r.times[1] < r.times[2]);
  walk(B, A, 30); walk(A, [5, 1.2, 0], 50); PUBLIC(g); t.frames(10); same("a public room stops the run", [r.phase, r.where(time)], ["off", null]); t.frames(80); same("it gets saved", t.file().route, client.s.route); quiet(t);
  same("broken routes", [["x y z", "1 2"], ["1 2 3"], ["1e99 0 0", "0 0 0", "-5", "abc", "4000"]].map(route => { const c = boot({ route }).client.practice.route; return [c.start, c.finish, c.times]; }), [[null, null, []], [[1, 2, 3], null, []], [null, [0, 0, 0], [4000]]]);
}

// ---- performance
if (turn()) {
  const t = boot({}), { g, client, ui } = t, s = client.s, go = (n = 60) => { (client as any).slowAt = 0; t.frames(n); };
  go(); same("nothing is changed on its own", [g.screen.asked, g.pipe.renderScale], [[], 0.95]); t.open(); t.page("item:page.Performance"); t.poke("item:perf.rate"); same("next rate", [s.rate, g.screen.hz], [1, 60]); for (const hz of [72, 80, 90, 72]) { t.poke("item:perf.rate"); go(); same(`rate ${hz}`, g.screen.hz, hz); } same("120 is skipped because the headset does not have it", s.rate, 0); same("given back", (client.perf as any).real, null);
  s.rate = 5; go(); same("a saved rate that is gone", g.screen.hz, 72); s.rate = 4; go(); same("90", g.screen.hz, 90); s.fpsLimit = 1; go(); same("the limit uses the refresh rate", g.screen.hz, 60); s.fpsLimit = 0; go(); same("back to 90", g.screen.hz, 90);
  s.lowPower = true; s.resolution = 4; go(); same("low power", [g.screen.hz, +g.pipe.renderScale.toFixed(3), (client as any).fx.share, client.menu.calm], [60, 0.76, 0.3, true]); t.poke("item:perf.rate"); go(); same("a press goes back to normal first", [s.lowPower, s.rate, g.screen.hz, +g.pipe.renderScale.toFixed(3)], [false, 4, 90, 1.33]);
  g.pipe.renderScale = 0.8; go(); same("the game changed it so that counts now", +g.pipe.renderScale.toFixed(3), 1.12); g.pipe.renderScale = 0.8; go(); s.resolution = 0; go(); same("resolution is given back", +g.pipe.renderScale.toFixed(3), 0.8);
  s.resolution = 1; go(); client.stop(); same("stop gives both back", [g.screen.hz, +g.pipe.renderScale.toFixed(3)], [72, 0.8]); quiet(t);
}
if (turn()) {
  const t = boot({ rate: 4 }, g => { g.screen.stubborn = true; }), { g } = t; t.frames(900); same("it does not ask forever", g.screen.asked.length, 3); check("and says so", F.logs.some(l => l.includes("stays at 72"))); t.client.s.rate = 1; t.frames(300); check("a new rate gets a new try", g.screen.asked.length > 3);
  const o = boot({ rate: 4, resolution: 1 }, () => { F.classes.delete("OVRPlugin"); F.classes.delete("UnityEngine.Rendering.GraphicsSettings"); }); o.frames(100); same("the other way works too", [o.g.screen.hz, o.g.eyeScale.value], [90, 0.6]); o.client.stop(); same("and is given back", [o.g.screen.hz, o.g.eyeScale.value], [72, 1]); quiet(o);
}
if (turn()) {
  // Waiting only happens when the headset has no rate that fits.
  const g = (createGame(), 0); void g; const s = parse(JSON.stringify({ fpsLimit: 1 })), w = { rates: () => [72, 90], rate: () => 72, setRate: () => true, setResolution() {} } as any, perf = new Perf(s, w); let clock = 0, slept = 0, n = 0; perf.watch(0, 72);
  // A headset shows a picture every 13.10 ms and the game waits for it.
  while (clock < 20000) { clock = Math.ceil((clock + 4) / 13.1089) * 13.1089; perf.pace(clock, ms => { slept += ms; clock += ms; }); n++; } check("the limit holds and never goes below 60", n / 20 >= 60 && n / 20 < 63 && slept > 0, n / 20);
  slept = 0; s.fpsLimit = 3; for (let i = 0; i < 100; i++) perf.pace(i * 14, ms => { slept += ms; }); same("no waiting without a reason", slept, 0);
}
if (turn()) {
  const s = parse(JSON.stringify({ boost: true })), w = { rates: () => [72], rate: () => 72, setRate: () => true, setResolution() {} } as any, perf = new Perf(s, w); let now = 0; const run = (fps: number, seconds: number) => { for (let i = 0; i < seconds * 2; i++) perf.watch(now += 500, fps); };
  run(72, 5); same("full at full speed", perf.share, 1); run(3, 5); same("loading does not count", perf.level, 0); run(50, 2); check("less", perf.level === 1, perf.level); run(50, 8); same("and less until nothing is left", [perf.level, perf.share], [3, 0]); run(72, 6); same("waits before it brings things back", perf.level, 3); run(72, 60); same("everything is back", perf.level, 0); s.boost = false; run(20, 5); same("off", perf.level, 0);
  const t = boot({ fxButterflies: true, fpsGraph: true, boost: true }); t.frames(60, 14); check("fps graph", t.layer("LibPasteOverlay").length === 1 && (t.client as any).fpsGraph.values.length > 3); t.frames(600, 30); check("visuals pause when it is really slow", (t.client as any).fx.share === 0 && !t.layer("LibPasteFx").length); check("the graph shows it", (t.client as any).fpsGraph.values.at(-1) < 40); quiet(t);
}

// ---- past codes
if (turn()) {
  const s = parse(), room = (code: string, priv = false) => ({ code, players: 3, max: 10, priv, mode: "Infection", region: "US" }), T = 1.7e12, M = 60000; visit(s, room("AAA"), ["ASH"], T); check("nothing new", !visit(s, room("AAA"), ["ASH"], T + 500)); check("someone new", visit(s, room("AAA"), ["ASH", "BOB|\tX"], T + 900)); check("once a minute", visit(s, room("AAA"), ["ASH"], T + 2 * M));
  visit(s, room("BBB", true), [], T + 3 * M); visit(s, room("AAA"), ["LEA"], T + 5 * M); same("coming back soon", visits(s).map(v => [v.code, v.priv, v.last - v.first, v.names]), [["AAA", false, 5 * M, ["ASH", "BOB X", "LEA"]], ["BBB", true, 0, []]]); visit(s, room("AAA"), ["KIM"], T + 60 * M); same("coming back later", visits(s)[0].names, ["KIM"]);
  keep(s, "BBB", true); for (let i = 0; i < 60; i++) visit(s, room(`R${i}`), Array.from({ length: 20 }, (_, n) => `VERYLONGPLAYERNAME${n}`), T + (100 + i) * M); same("only so many", [visits(s).length, visits(s)[0].code, visits(s).some(v => v.code === "BBB"), visits(s).some(v => v.code === "R5")], [40, "R59", true, false]); same("survives saving", visits(parse(JSON.stringify(s))), visits(s)); forget(s, "R59"); check("forget one", !visits(s).some(v => v.code === "R59")); forget(s); same("forget the rest", visits(s).map(v => v.code), ["BBB"]); same("no code", visit(s, room("?"), [], T), false);
  same("ago", [0, T, T - 5 * M, T - 125 * M, T - 1500 * M, T - 3000 * M].map(v => ago(v, T)), ["Earlier", "Just now", "5 min ago", "2 h ago", "1 day ago", "2 days ago"]);
  const t = boot({ rooms: ["OLD1"] }), { ui, client, g } = t, list = () => ui.list().map((i: any) => read(i.label)); t.frames(80); t.open(); t.page("item:page.Codes"); same("the list", list(), ["JT98", "OLD1", "Forget All Codes"]); same("here", ui.list().slice(0, 2).map((i: any) => i.side()), ["Here now", "Earlier"]); const at = visits(client.s)[0]; check("who was there", at.names.includes("ASH") && at.names.length === 3, at);
  g.net.InRoom = false; t.frames(60); t.poke("item:code.JT98"); same("its page", ui.title("Code"), "JT98"); t.poke("item:code.join"); same("goes back", g.seen.joined.at(-1), "JT98"); t.poke("item:code.keep"); check("kept", visits(client.s)[0].kept); t.poke("back"); t.poke("item:codes.clear"); same("asks first", list().length, 3); t.poke("item:codes.clear"); same("then does it", list(), ["JT98"]); t.poke("item:code.JT98"); t.poke("item:code.forget"); same("empty", [ui.page, list()], ["Codes", []]);
  client.s.visits = ["SECRET1\t1\t2\tp\tInfection\tUS\tBOB"]; client.s.streamer = true; t.frames(60); ui.build(); same("hidden while streaming", [list()[0], read(ui.list()[0].tip).includes("BOB")], ["Room 1", false]); t.poke("item:code.SECRET1"); check("there too", !JSON.stringify(ui.list().map((i: any) => [read(i.label), i.side?.()])).match(/SECRET|BOB/) && ui.title("Code") === "Room 1"); quiet(t);
  for (const [min, says] of [[4, true], [90, false]] as const) { const now = Date.now(), r = boot({ visits: [`COOL7\t${now - 99 * M}\t${now - min * M}\t\tInfection\tUS\tBOB`] }, g => { g.net.InRoom = false; }), notes = () => (r.client as any).hud.notes.map((n: any) => n.text); let seen = false; for (let i = 0; i < 90; i++) { r.frames(10); seen ||= notes().some((n: string) => n.includes("You were in COOL7 4 min ago")); } same(`reminder after ${min}`, seen, says); quiet(r); }
}

// ---- menus of other people
if (turn()) {
  const hand: Hold = { side: "left", face: true }, dock: Hold = { pos: [1.25, -3.5, 120.07], dir: [0.6, 0, 0.8], grow: 0.79 }, look: Look = { page: "Checker", index: 1, rows: "10a-", theme: 3, skin: 2, size: 1, depth: 1, color: 0, hold: hand };
  for (const hold of [hand, dock]) same("there and back", readMenu(menuNote({ ...look, hold })), { ...look, hold }); same("the first page", readMenu(menuNote({ ...look, page: "@HUD and FPS", rows: "" }))?.page, "@HUD and FPS"); check("short", menuNote({ ...look, hold: dock }).length < 90);
  for (const bad of ["", null, "1", "1~<b>~0~~0~0~1~1~0~hl0", "2~Skies~0~-~0~0~1~1~0~hl0", "1~Skies~0~-~0~0~1~1~0~hx0", "1~Skies~0~-~0~0~1~1~0~d1,2,3,0,0,0,79", "1~Skies~0~-~0~0~1~1~0~d1,2,3,0,0,100,999", "1~Skies~0~-~0~0~1~1~0~d1e9,2,3,0,0,100,79", menuNote(look) + "x"]) same(`broken ${bad}`, readMenu(bad), null);
  // Sending.
  const t = boot({ sharingOn: true, share: true, sharePubs: false, music: true }), { g, client, ui } = t, note = () => g.me.Creator.PlayerRef.CustomProperties.get(MENU) ?? null, step = () => { t.frames(10); g.answer(); t.frames(40); g.answer(); t.frames(4); }; g.net.InRoom = true; g.net.SessionIsPrivate = true; step(); same("closed", note(), null);
  t.open(); step(); same("open", readMenu(note())?.page, "Home"); t.page("item:group.Players"); step(); same("a list", readMenu(note())?.page, "@Players"); t.poke("item:page.Nametags"); step(); const a = readMenu(note())!; same("a page", [a.page, a.hold], ["Nametags", { side: "left", face: client.s.faceMe }]); t.poke("item:tags"); step(); check("a switch", readMenu(note())!.rows !== a.rows);
  for (const page of ["Players", "Friends", "Room", "Codes", "Code", "Music", "Soundboard", "Info", "Search", "Player", "Profiles"]) { ui.home(); ui.open(page); step(); same(`${page} stays private`, [readMenu(note())?.page, readMenu(note())?.rows], ["", ""]); }
  ui.home(); for (const page of ui.order) { ui.open(page); const l = lookOf(ui, client.s, hand); check(`${page} fits`, !!readMenu(menuNote(l)) && l.rows.length <= 11, menuNote(l)); }
  client.s.shareMenu = false; step(); same("off", note(), null); client.s.shareMenu = true; step(); check("on", !!note()); g.net.SessionIsPrivate = false; step(); same("not in pubs", note(), null); g.net.SessionIsPrivate = true; step(); g.poller.leftControllerSecondaryButton = false; step(); same("closing takes it away", note(), null);
  // Everything that somebody can see looks the same on the other side.
  client.s.gun = client.s.fxPet = true; client.s.gunRange = 0; client.s.theme = "Ocean"; client.s.skin = 1; const ghost = new Ghost(ui); let wrong = ""; const before = JSON.stringify(client.s);
  for (const wide of [false, true]) { ui.wide = wide; for (const page of ui.order.filter((p: string) => !["Players", "Friends", "Room", "Codes", "Session", "Soundboard", "Music", "Favorites", "Enabled", "Recent", "Profiles", "Info"].includes(p))) for (let i = 0; i < 2; i++) {
    ui.home(); ui.open(page); ui.index = Math.min(i, ui.pageCount - 1); const l = readMenu(menuNote(lookOf(ui, client.s, wide ? dock : hand)))!; ghost.draw(l, 72); ui.build(); const view = (u: any) => [u.page, u.index, u.pageCount, u.rows.map((r: any) => [r.item.id, read(r.item.label), !!r.item.on?.()])]; if (JSON.stringify(view(ui)) !== JSON.stringify(view(ghost.ui))) wrong ||= `${page} ${JSON.stringify(view(ui))} ${JSON.stringify(view(ghost.ui))}`;
  } } same("the same rows", wrong, ""); ui.wide = false; same("their look", [ghost.s.theme, ghost.s.skin], ["Ocean", 1]); same("nothing of yours changed", JSON.stringify(client.s), before); ghost.draw({ ...look, page: "", rows: "" }, null); same("a secret page is empty", ghost.ui.rows.length, 0); ghost.draw({ ...look, page: "Room" }, null); same("even when someone lies", ghost.ui.rows.length, 0); quiet(t);
  // Receiving.
  const v = boot({}); v.frames(60); const p = (v.client as any).peers as Peers, all = (v.client as any).players.filter((x: any) => !x.local), eye = v.world.head()!; let clock = Date.now(), text: string | null = menuNote(look), at: V3 = add(eye.pos, [0, 0, 1.5]); for (const o of all) o.client = { version: "3.13", cape: null };
  v.world.body = (() => ({ pos: at, rot: [0, 0, 0, 1], size: 1 })) as any; v.world.grasp = (() => ({ pos: add(at, [0.2, -0.3, -0.3]), rot: [0, 0, 0, 1] })) as any; v.world.note = () => text; const go = (n: number) => { for (let i = 0; i < n; i++) p.frame(clock += 20, all, true); }, seen = () => v.layer("LibPastePeerMenu").length;
  go(40); same("they show up", [p.count, seen()], [Math.min(3, all.length), Math.min(3, all.length)]); text = menuNote({ ...look, hold: { pos: add(at, [0, 0, -0.8]), dir: [0, 0, -1], grow: 0.79 } }); go(40); check("docked ones too", seen() > 0); text = menuNote({ ...look, hold: { pos: add(at, [0, 0, -30]), dir: [0, 0, -1], grow: 0.79 } }); go(40); same("not far from their body", seen(), 0);
  text = menuNote(look); go(40); check("back", seen() > 0); at = add(eye.pos, [0, 0, 40]); go(3); same("not from far away", seen(), 0); at = add(eye.pos, [0, 0, 1.5]); go(20); text = "1~<evil>"; go(40); same("garbage is nothing", seen(), 0); text = menuNote(look); go(40); v.client.s.menuOthers = false; go(1); same("can be off", [p.count, [...F.layers].filter(l => l.name.startsWith("LibPastePeer")).length], [0, 0]); v.client.s.menuOthers = true; go(40);
  for (const o of all) o.client = null; go(20); same("only for this client", seen(), 0); for (const o of all) o.client = { version: "3.13", cape: null }; go(40); v.client.stop(); same("stop takes them away", F.layers.size, 0); quiet(v);
}

// ---- the owner tag
if (turn()) {
  const hash = (v: string) => sha256(v).map(n => n.toString(16).padStart(8, "0")).join("");
  same("sha256", [hash(""), hash("abc"), hash("a".repeat(1000))], ["e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3"]);
  const made = Array.from({ length: 500 }, (_, i) => codeOf(`PLAYER${i}`)); check("codes look right and differ", new Set(made).size === 500 && made.every(c => /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(c))); same("same every time", codeOf("PLAYER3"), made[3]); same("nobody", [codeOf(""), isOwner("")], ["", false]);
  check("the list only has real codes", [...OWNERS.keys()].every(c => /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(c)));
  const t = boot({ tags: true }), { g, client, ui } = t, row = (id: string) => ui.list().find((i: any) => i.id === id)?.side?.(), who = (name: string) => (client as any).players.find((p: any) => p.name === name), ash = g.rigs[2].Creator.UserId, code = codeOf(ash);
  t.frames(60); t.open(); t.page("item:page.Info"); same("your own code", row("info.tag"), codeOf(g.me.Creator.UserId)); t.page("home", "item:page.Players"); t.poke(`item:player.${who("ASH").key}`); same("no codes of strangers", row("player.tag"), undefined); t.poke("item:player.friend"); t.frames(5); same("friends have one", row("player.tag"), code); same("not an owner yet", [row("player.owner"), isOwner(ash)], [undefined, false]);
  const before = tagKey(who("ASH"), client.s); OWNERS.set(code, {}); check("the tag gets drawn again", tagKey(who("ASH"), client.s) !== before); same("only that account", (client as any).players.filter((p: any) => isOwner(p.id)).map((p: any) => p.name), ["ASH"]); t.page("home", "item:page.Players"); t.poke(`item:player.${who("ASH").key}`); same("the page says it", row("player.owner"), "LibPaste Owner");
  // Somebody else with the same name and the same notes.
  OWNERS.set(code, { cape: "bread" }); const capes = () => t.layer("LibPasteCape").filter(l => l.picture).length, none = capes(); t.frames(80); same("an owner always wears the cape", [ownerCape(ash), capes()], ["bread", none + 1]); OWNERS.set(code, {}); t.frames(5); same("only when there is one", capes(), none);
  const copy = { ...who("ASH"), id: "SOMEBODY", client: { version: VERSION, cape: null } }; check("a copycat gets nothing", !isOwner(copy.id)); client.s.tagClient = false; const off = tagKey(who("ASH"), client.s); OWNERS.delete(code); same("goes off with the badge", tagKey(who("ASH"), client.s), off); quiet(t);
}

// ---- friends and notes and hidden names
if (turn()) {
  const t = boot({ joins: true }), { g, client, ui } = t, notes = () => (client as any).hud.notes.map((n: any) => n.text); t.open(); t.page("item:page.Players"); const ash = ui.hits.find((h: any) => h.id.startsWith("item:player.") && ui.list().find((i: any) => `item:${i.id}` === h.id).label === "ASH").id;
  t.poke(ash); t.poke("item:player.friend"); same("friend", client.s.friends, [`${g.rigs[2].Creator.UserId}\tASH`]); t.poke("item:player.note"); same("the note page", ui.page, "Note"); for (const k of ["G", "O", "O", "D", "space", "A", "T", "space", "1", "V", "1"]) t.poke(`key:${k}`); same("typed", ui.query, "GOOD AT 1V1"); t.poke("item:note.save");
  same("saved and back", [ui.page, client.s.notes], ["Player", [`${g.rigs[2].Creator.UserId}\tASH\tGood at 1v1`]]); t.poke("item:player.note"); same("it starts with the old one", ui.query, "GOOD AT 1V1"); t.poke("key:del"); t.poke("item:note.save"); same("edited", client.s.notes[0].split("\t")[2], "Good at 1v"); t.frames(60); const file = t.file();
  t.page("home", "item:page.Friends"); same("friends page", ui.list().map((i: any) => [i.label, i.side()]), [["ASH", "Here"]]); t.poke(`item:person.${g.rigs[2].Creator.UserId}`); same("their page", ui.title("Person"), "ASH"); t.poke("item:player.note"); t.poke("item:note.delete"); same("gone", [client.s.notes, ui.page], [[], "Person"]); t.poke("item:person.friend"); t.frames(60); same("nobody left", [client.s.friends, ui.list().length], [[], 0]); quiet(t);
  // The next time you meet.
  const u = boot({ friends: file.friends, notes: file.notes }), seen = () => (u.client as any).hud.notes.map((n: any) => n.text); u.frames(20); check("friend alert right after joining", seen().includes("Your friend ASH is here") && seen().includes("ASH: Good at 1v"), seen()); u.frames(700); same("only once", seen(), []);
  u.g.active([u.g.me, u.g.rigs[1]]); u.frames(100); u.g.net.RoomName = "OTHER"; u.frames(60); u.g.active(u.g.rigs); u.frames(60); check("again in the next room", seen().some((n: string) => n.includes("ASH"))); quiet(u); void notes;
  const v = boot({ sharingOn: true, share: false, sharePubs: false, friends: file.friends, notes: file.notes, friendAlert: false, noteAlert: false, capeOthers: false, knifeOthers: false, boardOthers: false, menuOthers: false, emoteOthers: false }); v.frames(100); same("alerts can be off", (v.client as any).hud.notes, []); check("nobody asks for players then", !(v.client as any).players.length);
}
if (turn()) {
  const t = boot({ streamer: true, tags: true, joins: true, leaves: true, hud: true, hudRoom: true, friends: ["x\tSANDELS"], rooms: ["JT98", "SECRET"], tagFlash: true }), { g, client, ui } = t, names = ["SANDELS", "ASH", "TUMEUT", "PIXELPASTE", "JT98", "SECRET", "LATEGUY"], said: string[] = [];
  const texts = Mesh2D.prototype.text; Mesh2D.prototype.text = function (this: Mesh2D, v: string, ...rest: any[]) { said.push(v); return (texts as any).call(this, v, ...rest); } as any; const notify = (client as any).hud.notify.bind((client as any).hud); (client as any).hud.notify = (text: string, ...r: any[]) => { said.push(text); notify(text, ...r); };
  t.open(); const late = g.player("LATEGUY", [1, 2, 3], [1, 1, 2]); t.frames(400); g.active([...g.rigs, late]); t.frames(100); g.active(g.rigs); t.frames(100); g.mode.currentInfected = [g.rigs[1].Creator]; t.frames(60); g.mode.currentInfected = [g.rigs[1].Creator, g.rigs[2].Creator]; t.frames(60);
  for (const page of ui.order) { ui.home(); ui.open(page); for (let i = 0; i < ui.pageCount; i++) { ui.build(); ui.buildLive(); for (const h of [...ui.hits]) { ui.hover(h.x, h.y); ui.buildLive(); } ui.press("next"); } }
  for (const p of (client as any).players) { ui.home(); ui.open("Players"); ui.press(`item:player.${p.key}`); ui.build(); ui.buildLive(); } ui.home(); ui.open("Room"); ui.open("Join"); for (const k of "JT98") ui.press(`key:${k}`); ui.build(); ui.buildLive(); t.frames(60); Mesh2D.prototype.text = texts;
  check("a lot of text was checked", said.length > 1500 && said.some(x => x.includes("Player 2")), said.length); same("no name and no code shows up", said.filter(x => names.some(n => new RegExp(`\\b${n}\\b`, "i").test(x))), []); same("but the real room gets joined", (ui.list().find((i: any) => i.id.startsWith("join."))).id, "join.JT98");
  check("everyone has a different number", new Set((client as any).players.map((p: any) => p.name)).size === (client as any).players.length); t.poke("home"); client.s.streamer = false; (client as any).look++; t.frames(60); check("names come back", (client as any).players.some((p: any) => p.name === "SANDELS")); quiet(t);
}
if (turn()) {
  const s = parse("{}"); for (let i = 0; i < 70; i++) setNote(s, `id${i}`, "a\tb\nc", "hi\t\tthere\n"); same("notes have a limit and stay one line", [s.notes.length, s.notes[0]], [60, "id69\ta b c\thi there"]); setFriend(s, "", "x", true); same("nobody without an id", s.friends, []); same("empty note is no note", (setNote(s, "id69", "a", "  "), noteOf(s, "id69")), ""); same("everyone once", (setFriend(s, "id5", "FIVE", true), everyone(s).filter(p => p.id === "id5").length), 1);
}

// ---- profiles and skins
if (turn()) {
  const t = boot({ fxDragon: true, theme: "Ocean", rightHand: false, friends: ["a\tb"], favorites: ["tags"] }), { client, ui } = t, s = client.s; t.open(); t.page("item:page.Profiles", "item:profile.save"); check("asks where", ui.toast.text === "Now press a profile"); t.poke("item:profile.Custom 1"); check("saved", ui.list().find((i: any) => i.id === "profile.Custom 1").on());
  t.poke("item:profile.Comp"); same("comp", [s.fxDragon, s.hud, s.boost, s.theme, s.friends, s.favorites], [false, true, true, "LibPaste", ["a\tb"], ["tags"]]); check("is on", ui.list().find((i: any) => i.id === "profile.Comp").on()); t.poke("item:profile.Custom 1"); same("back to mine", [s.fxDragon, s.theme, s.hud], [true, "Ocean", false]); t.poke("item:profile.Custom 2"); same("an empty one does nothing", [s.fxDragon, ui.toast.text], [true, "Nothing in there yet"]);
  t.poke("item:profile.Recording"); check("recording hides codes", s.streamer && s.hideCode); t.poke("item:profile.reset"); same("forgotten", s.profiles, []); t.page("home", "item:page.Settings"); s.fxDragon = true; t.poke("item:set.reset"); same("a reset keeps what is yours", [s.friends, s.fxDragon], [["a\tb"], false]); quiet(t);
  same("a broken profile is safe", (() => { const x = parse(JSON.stringify({ profiles: ["Comp\t{oh no", "Chill\t{\"theme\":\"Nope\",\"skin\":99,\"friends\":[\"z\"]}"], friends: ["a\tb"] })); profiles.load(x, "Comp"); profiles.load(x, "Chill"); return [x.theme, x.skin, x.friends]; })(), ["LibPaste", 0, ["a\tb"]]);
}
if (turn()) {
  same("skins and their names fit together", SKINS.map(k => k.name), CHOICES.skin); for (const k of SKINS) check(`theme of ${k.name}`, !k.theme || SKIN_THEMES.some(x => x.name === k.theme));
  const t = boot({ motion: false }), { ui, client } = t; t.open(); const [hw, hh] = [W / 2, H / 2];
  for (let skin = 0; skin < SKINS.length; skin++) for (const wide of [false, true]) for (const dockColor of [0, 1]) {
    client.s.skin = skin; client.s.dockColor = dockColor; ui.wide = wide; const [w, h] = wide ? [WIDE_W / 2, WIDE_H / 2] : [hw + 47, hh + 47];
    for (const page of ["Settings", "Practice", "Skins", "Players", "Skies", "Map Light", "Boards", "Emojis", "Info"]) { ui.home(); if (ui.page !== page) ui.open(page); ui.build(); ui.buildLive(); for (const m of [ui.fill, ui.rings, ui.live]) { let ok = m.indices % 3 === 0; for (let i = 0; i < m.count; i++) if (!(Math.abs(m.verts[i * 3]) <= w + 1 && m.verts[i * 3 + 1] <= h + 1 && m.verts[i * 3 + 1] >= -(wide ? h + 42 : h + 1))) ok = false; for (let i = 0; i < m.count * 4; i++) if (!Number.isFinite(m.colors[i])) ok = false; check(`${SKINS[skin].name} ${page} stays inside`, ok); } }
  }
  ui.wide = false; client.s.skin = 5; client.s.dockColor = 0; t.frames(3); t.page("home", "item:page.Themes", "item:theme.Mint"); same("a theme leaves the skin", [client.s.skin, client.s.theme], [0, "Mint"]); quiet(t);
}

// ---- music
if (turn("music")) {
  const NEW = `User Records:\n    MediaSession com.oculus.browser/x (userId=0)\n      package=com.oculus.browser\n      active=true\n      state=PlaybackState {state=PAUSED(2), position=0}\n      metadata: size=5, description=Some Video, youtube.com, \n    spotify com.spotify.music/1\n      package=com.spotify.music\n      active=true\n      state=PlaybackState {state=PLAYING(3), position=5, custom actions=[]}\n      metadata: size=12, description=Ape, Strong, Together, DJ Monke, Album Name`;
  const bare = (x: string) => { const { all, ...song } = parseSessions(x) ?? { all: "" }; return Object.keys(song).length ? song : null; };
  same("the one that plays", bare(NEW), { title: "Ape, Strong, Together", artist: "DJ Monke", app: "Spotify", playing: true }); same("paused browser", bare(NEW.split("    spotify")[0]), { title: "Some Video", artist: "youtube.com", app: "Browser", playing: false });
  same("older Android", bare("package=org.videolan.vlc\nactive=true\nstate=PlaybackState {state=3, position=1}\nmetadata: size=1, description=Song, null, null"), { title: "Song", artist: "", app: "VLC", playing: true }); same("nothing", [parseSessions(""), parseSessions("package=a.b\nactive=true\nstate=null\nmetadata: null")], [null, null]);
  const odd = parseSessions(`package=x.${"y".repeat(500)}\nactive=true\nstate=PlaybackState {state=3}\nmetadata: size=1, description=\u202eevil\u0007 ${"a".repeat(900)}, b, c`)!; check("strange text gets cleaned", odd.title.length <= 80 && !/[\u0000-\u001f\u202e]/.test(odd.title) && odd.app.length <= 20);
  same("letters", [readable("Beyoncé – Halo"), readable("日本語の歌"), readable("Привет hi"), readable("Й ё Ї"), readable("Łódź")], ["Beyoncé - Halo", "", "Привет hi", "Й ё Ї", "Lódz"]);
  { const shape = (c: string) => JSON.stringify(glyph(c)), all = [..."АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"], lost = shape("?"); for (const c of [...all, ...all.map(c => c.toLowerCase()), ..."ІіЇїЄєҐґЎўЉљЊњЋћЂђЏџéüñçÅ"]) check(`${c} has a shape`, shape(c) !== lost && glyph(c).runs.length > 0 && glyph(c).runs.every(([x, y, n]) => x >= 0 && x < glyph(c).width && y >= -3 && y + n <= 8), shape(c)); same("no two capitals look the same", new Set(all.map(shape)).size, 33); same("no two small ones", new Set(all.map(c => shape(c.toLowerCase()))).size, 33); same("others stay a question mark", [shape("日"), shape("\ud83d\ude2d"), shape("\u0301")], [lost, lost, lost]); }
  const disk = new Map<string, string>(), t = boot({ music: true, musicHud: true }, undefined, { read: n => disk.get(n), write: (n, x) => { disk.set(n, x); } }), { client, ui } = t, cmd = () => disk.get("libpaste-music.cmd")!.trim().split(" "), answer = (body: string) => disk.set("libpaste-music.txt", `LIBPASTE MUSIC ${cmd()[0]}\n${body}\nEND MUSIC\n`);
  t.frames(5); same("asks", cmd(), ["1", "0", "none", "0"]); t.frames(200); check("keeps asking", +cmd()[0] > 1); t.open(); t.page("item:page.Music"); same("still waiting", ui.list().find((i: any) => i.id === "music.title").side(), "Waiting"); t.poke("item:music.next"); check("tells what to do without the helper", ui.toast.text.includes("run-android.sh"));
  answer(NEW); t.frames(80); same("song", [ui.list().find((i: any) => i.id === "music.title").side(), ui.list().find((i: any) => i.id === "music.play").label], ["Ape, Strong, Together", "Pause"]); check("on the HUD", t.layer("LibPasteHud").length === 1); t.poke("item:music.next"); same("next", cmd().slice(1), ["1", "next", "0"]); t.poke("item:music.play"); same("pause", [cmd().slice(1), client.music.song!.playing], [["2", "play-pause", "0"], false]); t.frames(300); same("the order stays the same while it asks", cmd().slice(1), ["2", "play-pause", "0"]);
  disk.set("libpaste-music.txt", "LIBPASTE MUSIC 9\npackage=com.half"); answer(NEW); t.frames(60); disk.set("libpaste-music.txt", "LIBPASTE MUSIC 9\npackage=com.half"); t.frames(100); check("half a file is skipped", client.music.song?.artist === "DJ Monke"); t.frames(800); same("helper is gone", [client.music.helper, client.music.song], [false, null]); client.s.music = false; t.frames(5); same("says that it can sleep", disk.get("libpaste-music.cmd"), "0 0 off\n"); quiet(t);
}

// ---- quick wheel and follow me and the small ones
if (turn()) {
  const t = boot({ wheel: true, favorites: ["fx.dragon", "nope", "tags", "train.ring", "profile.Comp"], friendAlert: true }, PUBLIC), { g, client } = t, w = (client as any).wheel, press = (v: boolean) => { g.poller.leftControllerPrimaryButton = v; };
  t.frames(20); press(true); t.frames(5); press(false); t.frames(20); check("a short tap does nothing", !w.visible && !F.layers.has(w.layer)); press(true); t.frames(20); check("open", w.visible && t.layer("LibPasteWheel").length === 1); same("favorites that exist", w.items.map((i: any) => i.id), ["fx.dragon", "tags", "train.ring", "profile.Comp"]); same("nothing picked", w.pick, -1);
  const from = [...g.hand.left.pos] as V3, move = (x: number, y: number) => { g.hand.left.pos = [from[0] + x, from[1] + y, from[2]]; t.frames(2); }; move(0, 0.08); same("up", w.pick, 0); move(0.08, 0); same("right", w.pick, 1); const buzz = g.seen.buzz.length; move(0, -0.08); same("down", w.pick, 2); check("buzzes", g.seen.buzz.length > buzz); move(0.01, 0); same("back in the middle", w.pick, -1); move(0, 0.08); press(false); t.frames(2); check("letting go turns it on", client.s.fxDragon && !w.visible && !t.layer("LibPasteWheel").length); check("and says so", (client as any).hud.notes.some((n: any) => n.text === "Dragon is on"));
  g.hand.left.pos = from; press(true); t.frames(20); press(false); t.frames(2); check("the middle does nothing", client.s.fxDragon); press(true); t.frames(20); move(0, -0.08); press(false); t.frames(2); check("a practice mod waits", (client as any).hud.notes.some((n: any) => n.text.includes("waits for a private room"))); client.s.wheel = false; t.frames(3); check("off", !w.layer); client.s.favorites = []; client.s.wheel = true; press(true); t.frames(20); check("empty is fine", w.visible && w.items.length === 0); press(false); t.frames(3); client.stop(); quiet(t);
}
if (turn()) {
  const t = boot({ dock: true, follow: true }), { g, client, menu } = t, tap = () => { g.poller.leftControllerSecondaryButton = true; t.frames(3); g.poller.leftControllerSecondaryButton = false; t.frames(40); }, away = () => length(sub(menu.pos, g.eyes.pos)); g.hand.left.rot = g.hand.right.rot = lookAlong([0, -1, 0.01]); tap(); check("open", client.menu.visible); const first = [...menu.pos] as V3;
  g.eyes.rot = lookAlong([0.3, 0, 1]); t.frames(120); same("a small turn does not move it", menu.pos, first); g.eyes.rot = lookAlong([1, 0, 0]); t.frames(6); check("late", length(sub(menu.pos, first)) < 0.35, length(sub(menu.pos, first))); t.frames(260); check("it came after you", menu.pos[0] > 0.7 && Math.abs(menu.pos[2]) < 0.2, menu.pos); g.eyes.pos = [6, 1.2, 0]; t.frames(300); check("walking too", Math.abs(away() - 0.9) < 0.1, away());
  // It waits while you point at it.
  const to = sub(menu.pos, g.hand.right.pos); g.hand.right.pos = add(g.eyes.pos, [0, -0.2, 0]); g.hand.right.rot = lookAlong(sub(menu.pos, g.hand.right.pos)); t.frames(5); const held = [...menu.pos]; g.eyes.rot = lookAlong([0, 0, -1]); t.frames(100); check("waits", length(sub(menu.pos, held as V3)) < 1e-6, menu.pos); g.hand.right.rot = lookAlong([0, -1, 0.01]); t.frames(300); check("and comes when you are done", menu.pos[2] < -0.6, menu.pos); void to; client.s.follow = false; g.eyes.rot = lookAlong([1, 0, 0]); const stay = [...menu.pos]; t.frames(100); same("off", menu.pos, stay); quiet(t);
}
if (turn()) {
  const t = boot({ breaks: 1 }), { g, client } = t, notes = () => (client as any).hud.notes.map((n: any) => n.text).join(); t.frames(1750, 1000); same("not yet", notes(), ""); for (let i = 0; i < 80 && !notes(); i++) t.frames(1, 1000); check("break", notes().includes("Take a break"), notes()); t.frames(100, 100); same("gone", notes(), ""); for (let i = 0; i < 1900 && !notes(); i++) t.frames(1, 1000); check("again after another half hour", notes().includes("Take a break")); void g;
}
if (turn()) {
  const t = boot({}), { g, client } = t, n = client.session; t.frames(80); same("one room", [n.rooms, n.tagged], [1, 0]); g.mode.currentInfected = [g.rigs[0].Creator]; t.frames(80); same("tagged", n.tagged, 1); g.mode.currentInfected = []; t.frames(80); g.mode.currentInfected = [g.rigs[0].Creator]; t.frames(80); same("twice", n.tagged, 2); g.net.RoomName = "NEXT"; t.frames(80); same("two rooms and still tagged is not new", [n.rooms, n.tagged], [2, 2]);
  for (let i = 1; i <= 200; i++) { g.eyes.pos = [i * 0.05, 1.2, 0]; t.frames(1); } check("distance", n.meters > 8.5 && n.meters < 10.5 && n.fastest > 3 && n.fastest < 4, [n.meters, n.fastest]); const m = n.meters; g.eyes.pos = [900, 1, 0]; t.frames(80); check("teleports do not count", n.meters === m); t.open(); t.page("item:page.Session", "item:session.reset"); same("start over", [n.rooms, n.tagged, n.meters], [1, 0, 0]);
  t.page("home"); quiet(t);
}

// ---- the back of the menu and the ball
if (turn()) {
  const t = boot(), { g, menu } = t; t.open(); const seen = () => ["LibPasteBack", "LibPasteMenu", "LibPasteRings", "LibPasteLive"].map(n => t.layer(n).length), front = g.eyes.pos as V3;
  same("the front has no back", seen(), [0, 1, 1, 1]); const z = rotate(menu.rot, [0, 0, 1]); g.eyes.pos = add(menu.pos, z.map(v => v * 0.4) as V3); t.frames(2); same("only the back from behind", seen(), [1, 0, 0, 0]);
  const p = t.layer("LibPasteBack")[0], w = Math.max(...Array.from(p.last!.verts.subarray(0, p.last!.count * 3)).filter((_, i) => i % 3 === 0)); check("as big as the menu", Math.abs(w - W / 2 - 46) < 6, w);
  const n = p.uploads; t.frames(50); same("it is only made once", p.uploads, n); t.client.s.theme = "RGB"; t.ui.dirty = true; t.frames(3); check("it takes the theme", p.uploads === n + 1); g.eyes.pos = front; t.frames(2); same("and the front again", seen(), [0, 1, 1, 1]); quiet(t);
  const d = boot({ dock: true }); d.g.hand.right.rot = d.g.hand.left.rot = lookAlong([0, 0, -1]); d.open(); d.frames(80); same("docked front", ["LibPasteBack", "LibPasteMenu"].map(n => d.layer(n).length), [0, 1]);
  d.g.eyes.pos = [0, 1.2, 2.4]; d.g.eyes.rot = lookAlong([0, 0, -1]); d.frames(3); same("docked back", ["LibPasteBack", "LibPasteMenu", "LibPasteLive"].map(n => d.layer(n).length), [1, 0, 0]); const b = d.layer("LibPasteBack")[0], x = Math.max(...Array.from(b.last!.verts.subarray(0, b.last!.count * 3)).filter((_, i) => i % 3 === 0)); check("as wide as the docked menu", Math.abs(x - WIDE_W / 2) < 8, x); quiet(d);
}

// ---- the sides that make it thick
for (const dock of [false, true]) {
  const t = boot({ dock }), { g, menu, client } = t; if (dock) { g.hand.right.rot = g.hand.left.rot = lookAlong([0, 0, -1]); g.eyes.rot = [0, 0, 0, 1]; } t.open(); t.frames(80); const side = () => t.layer("LibPasteSides")[0], z = (v: number) => rotate(menu.rot, [0, 0, v]), see = (at: V3) => { g.eyes.pos = add(menu.pos, rotate(menu.rot, at)); t.frames(2); return side().last!.indices / 6; };
  const front = see([0, 0, -0.6]), left = see([-0.8, 0, -0.1]), all = side().verts / 4; check("sides are there", front > 0 && left > 0 && left < all && front < all, [front, left, all]); const n = side().uploads; t.frames(50); same("nothing to do while you hold still", side().uploads, n);
  const deep = (l: any) => Math.max(...Array.from(l.last.verts.subarray(0, l.last.count * 3) as Float32Array).filter((_, i) => i % 3 === 2)); same("depth", deep(side()), dock ? 48 : 24); see([-0.8, 0, 0.005]); same("only sides from the edge", [t.layer("LibPasteBack").length, t.layer("LibPasteMenu").length + t.layer("LibPasteLive").length, !!side()], [0, 0, true]);
  see([0, 0, 0.5]); const back = t.layer("LibPasteBack")[0]; check("the back sits at the end", length(sub(back.tf.position, side().tf.position)) > 0.012 && length(sub(back.tf.position, side().tf.position)) < 0.045, length(sub(back.tf.position, side().tf.position))); client.s.depth = 2; t.frames(2); same("chunky", deep(side()), dock ? 88 : 44); client.s.depth = 0; t.frames(2); same("paper", [t.layer("LibPasteSides").length, length(sub(t.layer("LibPasteBack")[0].tf.position, menu.pos)) < 1e-9], [0, true]); void z; client.stop(); same("gone", F.layers.size, 0); quiet(t);
}

// ---- the HUD never goes into a wall
if (turn()) {
  const t = boot({ hud: true, hudPing: true, soundRing: true }), { g, client } = t, far = () => length(sub(t.layer("LibPasteHud")[0].tf.position, g.eyes.pos as V3)), size = () => (t.layer("LibPasteHud")[0].tf.obj as any).size; t.frames(60); const big = size(); check("free", Math.abs(far() - 0.6) < 1e-6);
  g.walls.push([0.5, -9, 9]); t.frames(1); check("it slides", far() < 0.6 && far() > 0.45, far()); t.frames(40); check("in front of the wall", far() < 0.46 && far() > 0.38, far()); check("and looks the same size", Math.abs(size() / big - far() / 0.6) < 1e-6); g.walls[0] = [0.2, -9, 9]; t.frames(40); check("closer", far() < 0.17 && far() > 0.13, far());
  g.walls[0] = [0.02, -9, 9]; t.frames(40); check("but never into your eyes", Math.abs(far() - 0.13) < 1e-3, far()); g.walls.length = 0; t.frames(6); const back = far(); check("slowly back out", back > 0.14 && back < 0.45, back); t.frames(200); check("all the way", Math.abs(far() - 0.6) < 1e-3, far());
  g.walls.push([0.5, 0.15, 9]); t.frames(40); check("a wall on one side counts too", far() < 0.46, far()); g.walls[0] = [0.7, -9, 9]; t.frames(300); check("a wall behind it does not", Math.abs(far() - 0.6) < 0.02, far());
  g.walls.length = 0; const n = g.rays.count; t.frames(100); check("two rays per frame", g.rays.count - n <= 200, g.rays.count - n); client.s.hud = client.s.soundRing = false; t.frames(5); const m = g.rays.count; t.frames(50); same("none without a HUD", g.rays.count, m); quiet(t);
}

// ---- pictures
if (turn()) {
  for (const c of CAPES) { const f = fromBase64(PICS[c.id]), p = openPng(f); same(`the ${c.name} picture opens`, [sizeOf(f), p.w, p.h, p.rgba.length], [{ w: 288, h: 384 }, 288, 384, 288 * 384 * 4]); check("nothing see through", p.rgba.every((v, i) => i % 4 !== 3 || v === 255)); }
  same("other files are no pictures", [[], [1, 2, 3], [0xff, 0xd8, 0xff], [0xff, 0xd8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]].map(b => sizeOf(new Uint8Array(b))), [null, null, null, null]);
  same("a jpg with extra parts", sizeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xff, 0xc2, 0, 17, 8, 1, 2, 3, 4, 3, 1, 1, 1, 1])), { w: 772, h: 258 });
  for (let i = 0; i < 40; i++) { const f = fromBase64(PICS.claude); for (let k = 0; k < 3; k++) f[40 + ((i * 7919 + k * 104729) % (f.length - 40))] ^= 0x5a; try { openPng(f); } catch {} } check("broken pictures end too", true);
}

// ---- capes
const mesh = (l: F.Layer) => { const m = l.last!, at = l.tf.position; return { m, p: Array.from({ length: m.count }, (_, i) => [m.verts[i * 3] + at[0], m.verts[i * 3 + 1] + at[1], m.verts[i * 3 + 2] + at[2]] as V3) }; };
if (turn()) {
  const t = boot(), { g, client, ui } = t, pics = () => t.layer("LibPasteCape").filter(l => l.picture), all = () => t.layer("LibPasteCape").length; t.open(); t.frames(30); same("nothing at first", all(), 0);
  t.page("item:page.Cosmetics"); t.poke("item:cape.bread"); same("picking one puts it on", [client.s.cape, client.s.capeId], [true, "bread"]); same("one on your back and one to look at", [pics().length, F.pictures.size], [2, 1]);
  t.frames(560); same("the one in front goes away", [pics().length, all()], [1, 1]); const box = () => { const { p } = mesh(pics()[0]), a = [0, 1, 2].map(c => Math.min(...p.map(v => v[c]))), b = [0, 1, 2].map(c => Math.max(...p.map(v => v[c]))); return { a, b, p }; }, hang = box();
  check("behind you", hang.b[2] < -0.1 && hang.a[2] > -0.6, [hang.a, hang.b]); check("in the middle", Math.abs(hang.a[0] + hang.b[0]) < 0.06); check("hangs down", hang.b[1] > 0.9 && hang.b[1] - hang.a[1] > 0.45 && hang.b[1] - hang.a[1] < 0.6, [hang.a, hang.b]); check("wider at the bottom", hang.b[0] - hang.a[0] > 0.4 && hang.b[0] - hang.a[0] < 0.5);
  // Running pulls it back and a stop swings it in. It never goes through your back and never gets longer.
  const tail = () => { const { p } = mesh(pics()[0]), at = g.me.transform.pos as V3; return p.slice(-7).reduce((s, v) => s + v[2] - at[2], 0) / 7; }, rest = tail(), go = (z: number) => { for (const o of [g.me.transform, g.eyes]) o.pos = [o.pos[0], o.pos[1], o.pos[2] + z]; t.frames(1); };
  for (let i = 0; i < 60; i++) go(0.07); const run = tail(); check("it flies when you run", run < rest - 0.12, [rest, run]); for (let i = 0; i < 6; i++) go(0); check("and swings back", tail() > run); let inside = 0; for (let i = 0; i < 200; i++) { go(Math.sin(i / 9) * 0.05); if (mesh(pics()[0]).p.some(v => v[2] > (g.me.transform.pos as V3)[2] - 0.1)) inside++; } same("never into your back", inside, 0);
  let longest = 0; for (let i = 0; i < 200; i++) { const a = i * 0.13; g.me.transform.rot = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; go(0.1 * Math.sin(i)); const { p } = mesh(pics()[0]), mid = p.filter((_, k) => k % 7 === 3); let n = 0; for (let k = 1; k < mid.length; k++) n += length(sub(mid[k], mid[k - 1])); longest = Math.max(longest, n); } check("spinning around does not stretch it", longest < 0.66, longest);
  g.me.transform.rot = [0, 0, 0, 1]; for (const o of [g.me.transform, g.eyes]) o.pos = [50, o.pos[1], 50]; t.frames(1); check("a teleport takes it along", mesh(pics()[0]).p.every(v => length(sub(v, [50, 1, 50])) < 1.2)); t.frames(1, 5000); t.frames(20); check("a long break is fine", mesh(pics()[0]).p.every(v => length(sub(v, [50, 1, 50])) < 1.2));
  for (const [id, key, n] of [["cape.size", "capeSize", 2], ["cape.gap", "capeGap", 2], ["cape.high", "capeHigh", 2]] as const) { t.poke(`item:${id}`); same(`${id} works`, (client.s as any)[key], n); }
  t.frames(100); const more = box(); check("longer and lower into the room", more.b[1] - more.a[1] > hang.b[1] - hang.a[1] + 0.08 && more.b[1] > hang.b[1] + 0.03);
  t.poke("item:cape.claude"); t.frames(600); same("switching closes the old picture", [client.s.capeId, F.pictures.size, pics().length], ["claude", 1, 1]); t.poke("item:cape.show"); same("show it again", pics().length, 2); t.frames(560); same("only for a moment", pics().length, 1);
  t.poke("item:cape.claude"); t.frames(3); same("pressing it again takes it off", [client.s.cape, all(), F.pictures.size], [false, 0, 0]); t.poke("item:cape.show"); same("nothing to show", [ui.toast.text, all()], ["Pick a cape first", 0]); t.frames(60); same("saved", [t.file().cape, t.file().capeId], [false, "claude"]);
  // A mirror behind you needs the picture and looking right at the inside shows the lining.
  t.poke("item:cape.bread"); t.frames(600); const count = () => t.layer("LibPasteCape").map(l => [!!l.picture, l.last!.indices > 0]).filter(v => v[1]).map(v => v[0]); same("the picture is there for mirrors", count(), [true]); g.eyes.rot = lookAlong([0, -0.5, -1]); t.frames(3); check("turning your head shows the inside", count().includes(false), count());
  client.stop(); same("stop removes it", [F.layers.size, F.pictures.size], [0, 0]); quiet(t);
}
if (turn()) {
  // Nobody hears anything until you want it.
  const t = boot({ sharingOn: true, share: false, sharePubs: false, capeOthers: true, shareMenu: false, menuOthers: true, cape: true, capeId: "bread" }), { g, client, ui } = t, table = g.me.Creator.PlayerRef.CustomProperties as Map<any, any>, tag = () => table.get(TAG) ?? null, says = () => g.told.splice(0).map(v => v[1]), step = (n = 240) => { for (let i = 0; i < n; i += 10) { t.frames(10); g.answer(); } }; step(); same("off by default", [client.s.share, client.s.sharePubs, says(), tag()], [false, false, [], null]);
  t.open(); t.page("item:page.Cosmetics"); t.poke("item:share"); step(); same("private lobby", [says(), tag()], [["3.13|bread"], "3.13|bread"]); step(600); same("said once", says(), []);
  t.poke("item:cape.claude"); t.poke("item:cape.bread"); t.poke("item:cape.libpaste"); step(); step(); same("trying on a few is few messages", [says().length <= 2, tag()], [true, "3.13|libpaste"]); t.poke("item:cape.libpaste"); step(); step(); same("without a cape only the version", tag(), "3.13"); says();
  g.net.SessionIsPrivate = false; step(); same("not in pubs", [says(), tag()], [[null], null]); check("the menu says so", ui.list().find((i: any) => i.id === "share").side() === "Private"); t.poke("item:share.pubs"); step(); same("until you want that too", tag(), "3.13"); says();
  t.poke("item:share.pubs"); step(); same("and off again", [client.s.share, tag()], [true, null]); g.net.SessionIsPrivate = true; step(); step(); same("back in private", tag(), "3.13"); says();
  g.net.InRoom = false; t.frames(20); same("leaving the room takes it away right then", [tag(), says()], [null, []]); g.net.InRoom = true; step(); step(); same("next room", tag(), "3.13"); says();
  t.poke("leave"); g.answer(); same("the leave button too", tag(), null); g.net.InRoom = true; step(); step(); same("again", tag(), "3.13"); t.poke("item:share.pubs"); t.poke("item:share"); step(); same("off is off for both", [client.s.share, client.s.sharePubs, tag()], [false, false, null]); says(); step(600); same("and quiet", says(), []);
  t.poke("item:share"); step(); step(); client.stop(); g.answer(); same("stopping takes it away", tag(), null); quiet(t);
  const old = boot({ sharingOn: true, share: false, sharePubs: false }, g => { g.me.Creator.PlayerRef.CustomProperties.set(TAG, "2.6|bread"); }); old.frames(100); old.g.answer(); old.frames(50); same("a leftover goes away", old.g.me.Creator.PlayerRef.CustomProperties.get(TAG), undefined);
  const deaf = boot({ share: true }); deaf.frames(6000); check("a room that never answers does not get spammed", deaf.g.told.length < 20, deaf.g.told.length); quiet(deaf);
  for (const gone of ["SetCustomProperties"]) { const n = boot({ share: true, cape: true }, g => g.Photon.strip(gone)); n.open(); n.page("item:page.Cosmetics"); n.frames(300); same(`sharing needs ${gone}`, [n.world.can("share"), n.g.told.length, n.layer("LibPasteCape").length > 0], [false, 0, true]); quiet(n); }
  const p = parse(JSON.stringify({ share: true, sharePubs: true, capeSize: 9, capeId: 5 })); same("broken settings", [p.capeSize, p.capeId], [1, "claude"]);
  profiles.save(client.s, "Comp"); const kept = JSON.stringify(client.s.profiles); check("a profile never holds the sharing", !kept.includes("sharePubs") && !kept.includes('"share"'), kept.slice(0, 200));
}
if (turn()) {
  // Other people with the client.
  same("tags", ["3.13", "3.13|bread", "3.13|", "3.13|Bread", "<b>3.13", "3.13|bread|x", "999.1", "", null].map(v => { const u = readTag(v); return u && [u.version, u.cape]; }), [["3.13", null], ["3.13", "bread"], null, null, null, null, null, null, null]); same("both ways", readTag(tagFor("3.13", "bread")), { version: "3.13", cape: "bread" });
  const t = boot({ tags: true }, g => { const set = (i: number, v: any) => g.rigs[i].Creator.PlayerRef.CustomProperties.set(TAG, v); set(1, "3.13|claude"); set(2, "3.13|nope"); set(3, 5); }), { g, client, ui } = t; t.frames(100); const who = () => Object.fromEntries((client as any).players.filter((p: any) => !p.local).map((p: any) => [p.name, p.client]));
  same("who has it", who(), { SANDELS: { version: "3.13", cape: "claude" }, ASH: { version: "3.13", cape: "nope" }, TUMEUT: null }); same("only known capes", t.layer("LibPasteCape").filter(l => l.picture).length, 1);
  const tall = (l: F.Layer) => Math.max(...Array.from(l.last!.verts.subarray(0, l.last!.count * 3)).filter((_, i) => i % 3 === 1)), tags = t.layer("LibPasteTag").map(tall).sort((a, b) => a - b); same("badges on the tags", [tags.length, tags.filter(v => v > 60).length], [2, 2]);
  t.open(); t.page("item:page.Nametags", "item:tags.client"); t.frames(60); same("badges can be off", t.layer("LibPasteTag").map(tall).filter(v => v > 60).length, 0); t.page("home", "item:page.Players"); t.poke(`item:player.${(client as any).players.find((p: any) => p.name === "SANDELS").key}`); same("the player page knows", ui.list().find((i: any) => i.id === "player.client")?.side(), "LibPaste 3.13");
  t.page("home", "item:page.Cosmetics", "item:cape.others"); t.frames(20); same("capes of others can be off", [client.s.capeOthers, t.layer("LibPasteCape").length, F.pictures.size], [false, 0, 0]); t.poke("item:cape.others"); t.frames(20); check("and on", t.layer("LibPasteCape").length > 0);
  g.rigs[1].transform.pos = [0, 1, 40]; t.frames(40); same("far away they are gone", t.layer("LibPasteCape").length, 0); g.rigs[1].transform.pos = [0, 1, 3]; t.frames(40); g.active([g.me, g.rigs[2]]); t.frames(100); same("someone who left takes it along", [t.layer("LibPasteCape").length, F.pictures.size], [0, 0]); quiet(t);
}
if (turn()) {
  // Your own pictures.
  const png = (w: number, h: number) => { const b = new Uint8Array(60); b.set([0x89, 0x50, 0x4e, 0x47]); b[18] = w >> 8; b[19] = w; b[22] = h >> 8; b[23] = h; return b; };
  const all: Record<string, Uint8Array> = { "libpaste-cape-0.png": png(400, 200), "libpaste-cape-1.jpg": new Uint8Array(50), "libpaste-cape-2.png": png(9000, 20) }; let list = "libpaste-cape-0.png|My_Dog\nlibpaste-cape-1.jpg|broken\nlibpaste-cape-2.png|huge\n../../secret.png|x\nlibpaste-cape-0.png\n";
  const t = boot({ share: true }, undefined, { read: n => (n === "libpaste-capes.txt" ? list : undefined), write() {}, bytes: n => all[n] }), { client, ui, g } = t, table = g.me.Creator.PlayerRef.CustomProperties as Map<any, any>; t.open(); t.page("item:page.Cosmetics"); t.frames(40); same("they are in the list", ui.list().filter((i: any) => i.id.startsWith("cape.my")).map((i: any) => i.label), ["My Dog", "broken", "huge"]);
  t.poke("item:cape.my My Dog"); same("only you see it", ui.toast.text, "Only you see your own pictures"); t.frames(150); g.answer(); t.frames(150); g.answer(); t.frames(20); same("others only get the version", table.get(TAG), "3.13"); const l = t.layer("LibPasteCape").find(l => l.picture)!, u = Array.from(l.last!.uvs!).filter((_, i) => i % 2 === 0); check("a wide one gets cut", Math.min(...u) > 0.3 && Math.max(...u) < 0.7, [Math.min(...u), Math.max(...u)]);
  t.poke("item:cape.my broken"); same("a broken one says so", ui.toast.text, "That picture has to be a PNG or a JPG"); t.frames(600); same("and shows nothing", t.layer("LibPasteCape").length, 0); t.poke("item:cape.my huge"); same("a huge one too", ui.toast.text, "That picture is too big"); quiet(t);
  const u2 = boot({ cape: true, capeId: "my My Dog" }, undefined, { read: n => (n === "libpaste-capes.txt" ? list : undefined), write() {}, bytes: n => all[n] }); u2.frames(20); same("it is back after a restart", u2.layer("LibPasteCape").length > 0, true); list = ""; u2.frames(1000); same("until the file is gone", u2.layer("LibPasteCape").length, 0); quiet(u2);
  const none = boot({ cape: true }, g => { F.classes.delete("UnityEngine.Texture2D"); void g; }); none.open(); none.page("item:page.Cosmetics"); none.frames(50); same("no pictures no capes", [none.world.can("capes"), none.layer("LibPasteCape").length], [false, 0]);
}

// ---- boops and the magic 8 ball
if (turn()) {
  const t = boot({ boop: true }), { g, client } = t, f = client.fun as any, r = g.rigs[1]; t.frames(60); const nose = t.world.nose((client as any).players.find((p: any) => p.name === "SANDELS").key)!.pos;
  check("the nose is in front of the face", nose[2] > r.transform.pos[2] + 0.1 && nose[1] > r.transform.pos[1]); same("no boop from far away", f.boops.length, 0); const taps = g.seen.taps.length, buzz = g.seen.buzz.length, far = g.tip.right.pos, put = (v: V3) => { g.tip.right.pos = v; g.hand.right.pos = add(v, [0, 0.1, 0]); };
  put(nose); t.frames(3); same("boop", [f.boops.length, t.layer("LibPasteBoop").length, g.seen.taps.length - taps, g.seen.buzz.length - buzz], [1, 1, 1, 1]); t.frames(200); same("staying there is one boop", [f.boops.length, g.seen.taps.length - taps], [0, 1]);
  put(add(nose, [0, 0, 0.18])); t.frames(3); put(nose); t.frames(3); same("a wobble is no second one", g.seen.taps.length - taps, 1); put(far); t.frames(3); put(nose); t.frames(3); same("coming back is", g.seen.taps.length - taps, 2);
  for (let i = 0; i < 9; i++) { put(far); t.frames(2); put(nose); t.frames(2); } check("spam stays small", [...F.layers].filter(l => l.name === "LibPasteBoop").length <= 5); client.s.boop = false; t.frames(200); same("off", [...F.layers].filter(l => l.name === "LibPasteBoop").length, 0); quiet(t);
}
if (turn()) {
  const t = boot({ ball8: true }), { g, client } = t, f = client.fun as any, home = g.hand.left.pos, ball = () => t.layer("LibPasteBall").length, shake = () => { for (let i = 0; i < 70; i++) { g.hand.left.pos = add(home, [0, Math.sin(i * 0.3) * 0.08, 0]); t.frames(1); } g.hand.left.pos = home; t.frames(40); };
  t.frames(30); shake(); same("nothing without the grip", [ball(), f.answer], [0, -1]); g.poller.leftControllerGripFloat = 1; t.frames(5); same("a short grab is nothing", ball(), 0); t.frames(30); same("the ball", [ball(), f.answer], [1, -1]);
  for (let i = 0; i < 100; i++) { for (const o of [g.hand.left, g.eyes]) o.pos = add(o.pos, [0, Math.sin(i * 0.3) * 0.04, 0.02]); t.frames(1); } same("walking is no shake", f.answer, -1); g.eyes.pos = [0, 1.2, 0]; g.hand.left.pos = home; t.frames(100); f.turns = []; f.shaking = false; f.answer = -1;
  let old = -1; for (let i = 0; i < 25; i++) { shake(); check("an answer and never the same twice", f.answer >= 0 && f.answer !== old, [f.answer, old]); old = f.answer; } g.poller.leftControllerGripFloat = 0; t.frames(3); same("letting go hides it", ball(), 0);
  g.poller.leftControllerGripFloat = 1; t.open(); t.frames(30); same("not while the menu is on that hand", ball(), 0); t.page("item:page.Fun"); t.poke("item:fun.ball"); same("the switch works", client.s.ball8, false); client.stop(); same("all gone", F.layers.size, 0); quiet(t);
}
if (turn()) {
  // The AWP sound when you tag someone.
  const t = boot({ tagAwp: true }, () => {
    const Mode = new F.Klass("GorillaGameModes.GameMode", { kinds: { ReportTag: ["ref"] } });
    Mode.methods.ReportTag = new F.Fn(Mode, "ReportTag", F.stat((_p: any) => {}));
    F.classes.set("GorillaGameModes.GameMode", Mode);
  });
  const { g, client } = t, awp = (client.fun as any).tagAwp, fn = F.classes.get("GorillaGameModes.GameMode")!.methods.ReportTag, me = g.me.Creator, remote = g.rigs[1].Creator;
  const reportTag = (target: any) => { for (const l of fn.listeners) l.onEnter!([target]); };
  t.frames(20); same("TagAWP hooks ReportTag", fn.listeners.size, 1);
  const clip = awp.speaker.clip(new Float32Array(1000)); awp.clip = clip;
  let sounds = g.sounds.length; reportTag(remote); t.frames(1); same("a report alone is quiet", g.sounds.length, sounds);
  g.mode.isCurrentlyTag = true; g.mode.currentIt = me; for (let i = 0; i < 15 && g.sounds.length === sounds; i++) t.frames(1);
  same("you tag someone and hear it", [g.sounds.length - sounds, g.sounds.at(-1) === clip], [1, true]);
  sounds = g.sounds.length; reportTag(remote); t.frames(1); same("not twice in a moment", g.sounds.length, sounds);
  t.frames(11); reportTag(remote); t.frames(1); same("the next tag plays", g.sounds.length - sounds, 1);
  g.mode.isCurrentlyTag = false; g.mode.currentIt = null; t.frames(20); sounds = g.sounds.length;
  reportTag(remote); t.frames(30); g.mode.isCurrentlyTag = true; g.mode.currentIt = me; t.frames(20); same("an old report waits for nothing", g.sounds.length, sounds);
  reportTag(me); t.frames(2); same("you are not a target", g.sounds.length, sounds);
  reportTag(remote); client.s.tagAwp = false; t.frames(20); same("off removes the hook and stays quiet", [fn.listeners.size, g.sounds.length], [0, sounds]);
  client.s.tagAwp = true; t.frames(20); reportTag(remote); t.frames(1); same("on again", [fn.listeners.size, g.sounds.length - sounds], [1, 1]);
  client.stop(); same("stopping removes the hook", fn.listeners.size, 0); quiet(t);
}
if (turn()) {
  // Choosing the TagAWP mode next to its switch.
  const t = boot({ tagAwp: true }), { client, ui } = t;
  t.open(); t.page("item:page.Fun");
  const mode = () => ui.list().find((i: any) => i.id === "fun.tagawpmode"), name = () => mode()?.label();
  same("the mode starts as TagAWP", [name(), client.s.tagAwpMode], ["mode: TagAWP", 0]);
  t.poke("item:fun.tagawpmode");
  same("it switches to TagAWPvoice", [name(), client.s.tagAwpMode], ["mode: TagAWPvoice", 1]);
  t.poke("item:fun.tagawpmode");
  same("and back to TagAWP", [name(), client.s.tagAwpMode], ["mode: TagAWP", 0]);
  same("the saved mode is used on the next start", boot({ tagAwpMode: 1 }).client.s.tagAwpMode, 1);
  client.stop();
}
if (turn()) {
  // The voice mode of TagAWP.
  const t = boot({ tagAwp: true, tagAwpMode: 1 }, () => {
    const Mode = new F.Klass("GorillaGameModes.GameMode", { kinds: { ReportTag: ["ref"] } });
    Mode.methods.ReportTag = new F.Fn(Mode, "ReportTag", F.stat((_p: any) => {}));
    F.classes.set("GorillaGameModes.GameMode", Mode);
  });
  const { g, client } = t, awp = (client.fun as any).tagAwp, fn = F.classes.get("GorillaGameModes.GameMode")!.methods.ReportTag, me = g.me.Creator, remote = g.rigs[1].Creator;
  const report = (target: any) => { for (const l of fn.listeners) l.onEnter!([target]); }, usual = () => [g.mic.SourceType, g.mic.AudioClip === "old", g.mic.LoopAudioClip];
  g.mode.isCurrentlyTag = true; g.mode.currentIt = me; t.frames(20);
  const samples = new Float32Array(24000); for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i * 0.05) * 0.1;
  awp.samples = samples; awp.clip = awp.speaker.clip(samples);
  same("the mic starts as it was", usual(), [2, true, true]);
  let sounds = g.sounds.length; report(remote);
  for (let i = 0; i < 3 && g.mic.SourceType !== 1; i++) t.frames(1);
  same("TagAWPvoice speaks through the game voice", [g.mic.SourceType, g.mic.AudioClip?.n, g.mic.AudioClip?.rate, g.mic.LoopAudioClip, g.sounds.length - sounds, g.sounds.at(-1) === g.mic.AudioClip], [1, 24000, 24000, false, 1, true]);
  same("it keeps the same TagAWP hook", fn.listeners.size, 1);
  for (let i = 0; i < 95 && g.mic.SourceType !== 2; i++) t.frames(1);
  same("the mic comes back when the shot ends", usual(), [2, true, true]);
  t.frames(15); report(remote); t.frames(1);
  check("the voice plays again", g.mic.SourceType === 1);
  client.s.tagAwpMode = 0; t.frames(1);
  same("changing mode stops the voice and gives the mic back", [usual(), fn.listeners.size], [[2, true, true], 1]);
  sounds = g.sounds.length; report(remote); t.frames(1);
  same("TagAWP mode plays only locally", [g.sounds.length - sounds, g.sounds.at(-1) === awp.clip, g.mic.SourceType], [1, true, 2]);
  client.s.tagAwpMode = 1; t.frames(1);
  same("the hook stays after switching back", [fn.listeners.size, usual()], [1, [2, true, true]]);
  report(remote); t.frames(1);
  check("voice is back", g.mic.SourceType === 1);
  client.s.tagAwp = false; t.frames(1);
  same("turning TagAWP off stops the voice and removes the hook", [usual(), fn.listeners.size], [[2, true, true], 0]);
  client.s.tagAwp = true; g.mode.isCurrentlyTag = true; g.mode.currentIt = me; t.frames(20);
  report(remote); t.frames(1);
  check("voice starts before unload", g.mic.SourceType === 1);
  client.stop();
  same("unloading restores the mic", usual(), [2, true, true]);
  quiet(t);
}

// ---- tag sounds and the kill feed
if (turn("kills")) {
  for (const n of BANGS) { const d = bang(n), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); check(`${n} is a clean sound`, d.length > 8000 && d.every(v => Number.isFinite(v)) && top > 0.5 && top <= 0.9 + 1e-6 && Math.abs(d[0]) < 0.02 && Math.abs(d[d.length - 1]) < 0.02 && Math.abs(d.reduce((a, b) => a + b, 0) / d.length) < 0.02, [d.length, top, d[0], d[d.length - 1]]); check(`${n} is always the same`, bang(n).every((v, i) => v === d[i])); }
  const start = (saved: object = {}, priv = true) => {
    const t = boot({ tagSound: true, killFeed: true, wheel: false, ...saved }), { g, client, world } = t, heard: string[] = []; g.net.SessionIsPrivate = priv; (world as any).ring = (id: string, _m: any, _r: number, loud: number) => { if (loud) heard.push(id); };
    const at = (i: number, x: number, z = 0) => { g.rigs[i].head.rigTarget.pos = [x, 1.2, z]; }, it = (...who: number[]) => { g.mode.currentInfected = who.map(i => g.rigs[i].Creator); }, lines = () => client.kills.feed.map(k => `${k.by} > ${k.who}${k.mine ? " !" : k.you ? " ?" : ""}`);
    at(1, 30); at(2, 50); at(3, 70); it(0); t.frames(300); return { ...t, heard, at, it, lines };
  };
  { const t = start(); same("nothing yet", [t.heard, t.lines()], [[], []]); t.at(1, 1); t.frames(30); t.it(0, 1); t.frames(20); same("you got one", [t.heard, t.lines()], [["tag sniper"], ["You > SANDELS !"]]); check("it is on the HUD", t.layer("LibPasteHud").length === 1);
    t.at(1, 50, 1); t.frames(30); t.it(0, 1, 2); t.frames(20); same("somebody else got one", [t.heard.length, t.lines()], [1, ["You > SANDELS !", "SANDELS > ASH"]]); t.it(0, 1, 2, 3); t.frames(20); same("nobody was there", t.lines().length, 2); t.frames(600); same("the lines go away", [t.lines(), t.layer("LibPasteHud").length], [[], 0]);
    t.it(3); t.frames(40); same("a new round", [t.heard.length, t.lines()], [1, []]); t.at(3, 1); t.frames(30); t.it(3, 0); t.frames(20); same("somebody got you", [t.heard.length, t.lines()], [1, ["TUMEUT > You ?"]]); quiet(t); t.client.stop(); same("clean", F.layers.size, 0); }
  { const t = start({ tagSoundKind: 1 }, false); t.at(1, 1); t.at(2, 1.5); t.frames(30); t.it(0, 1); t.frames(20); same("your own in public", [t.heard, t.lines()], [["tag bonk"], ["You > SANDELS !"]]); t.at(2, 60); t.at(1, 60); t.frames(90); t.it(0, 1, 2); t.frames(20); same("but not the others", [t.heard.length, t.lines().length], [1, 1]);
    t.client.s.killFeed = t.client.s.tagSound = false; t.frames(20); t.at(3, 1); t.frames(40); t.it(0, 1, 2, 3); t.frames(20); same("off", [t.heard.length, t.lines()], [1, []]); quiet(t); }
  { // Only one is it and then the other one.
    const t = start(); t.g.mode.isCurrentlyTag = true; t.g.mode.currentIt = t.g.rigs[0].Creator; t.frames(300); t.at(2, 0, 1); t.frames(20); t.g.mode.currentIt = t.g.rigs[2].Creator; t.frames(20); same("you were it", [t.heard, t.lines()], [["tag sniper"], ["You > ASH !"]]); t.g.mode.currentIt = t.g.rigs[0].Creator; t.frames(20); same("right back", t.lines()[1], "ASH > You ?"); quiet(t); }
  { // Two that were both right there.
    const t = start(); t.it(0, 1); t.frames(300); t.at(1, 1.2, 1); t.at(2, 1.2, 0); t.g.rigs[2].taggedById = t.world.actor("me")!; t.frames(20); t.it(0, 1, 2); t.frames(20); same("the game knows", t.lines(), ["You > ASH !"]); t.g.rigs[3].taggedById = t.world.actor((t.client as any).players.find((p: any) => p.name === "SANDELS").key)!; t.at(2, 60); t.at(3, 1.2, 0); t.frames(90); t.it(0, 1, 2, 3); t.frames(20); same("the other one", t.lines()[1], "SANDELS > TUMEUT"); same("no sound for that", t.heard.length, 1); quiet(t); }
  { const t = start({ tagSound: false }); t.open(); t.page("item:page.Fun"); t.poke("item:fun.tagkind"); same("press to hear it", [t.client.s.tagSoundKind, t.heard], [1, ["tag bonk"]]); t.poke("less:fun.tagkind"); same("and back", [t.client.s.tagSoundKind, t.heard[1]], [0, "tag sniper"]); t.poke("item:fun.tagsound"); t.poke("item:fun.feed"); same("switches", [t.client.s.tagSound, t.client.s.killFeed], [true, false]);
    F.classes.get("GorillaGameManager")!.statics.instance = new F.Klass("GorillaHuntManager").make({}); t.frames(60); same("a mode without tagging", t.lines(), []); quiet(t); t.client.stop(); }
}

// ---- how players move
if (turn()) {
  // Every spot is where someone really is. What you see trails behind it like in the game.
  const start = (n: number) => {
    const t = boot({ gun: true }), { g, client } = t, real = g.rigs.map((r: any) => [...r.transform.pos] as V3), wild = new Set<number>(); let time = 0;
    const run = (ms: number, move?: (s: number) => void) => { for (let i = 0; i < ms / 14; i++) { time += 14; move?.(i * 0.014); g.rigs.forEach((r: any, k: number) => { if (!k) return; const p = r.transform.pos, w = wild.has(k) ? 0 : 0.004 * Math.sin(time / 90 + k); r.transform.pos = [0, 1, 2].map(a => p[a] + (real[k][a] + w - p[a]) * 0.1) as V3; if (!r.free) for (const [h, x] of [[r.leftHand, -0.3], [r.rightHand, 0.3]]) h.rigTarget.pos = add(r.transform.pos, [x, 0, 0]); }); t.frames(1); } };
    const signs = (k: number) => { const p = (client as any).players.find((p: any) => p.name === ["", "SANDELS", "ASH", "TUMEUT"][k]); return (client as any).checker.moves.signs(p.key); }, say = (k: number) => signs(k)?.map((s: any) => `${s.name} ${s.value} ${s.level}`).join() ?? null;
    const it = (...who: number[]) => { g.mode.currentInfected = who.map(i => g.rigs[i].Creator); };
    real[1] = [0, 1, 3]; real[2] = [40, 1, 0]; real[3] = [0, 1, 40]; it(1); run(4000); same("nothing to say yet", say(1), null); run(n); return { t, g, client, real, run, signs, say, it, wild };
  };
  const hop = (m: any, k: number, to: V3, ms: number) => { m.real[k] = to; m.run(ms); };
  { // The one from the lobby: jumps to someone and tags them and is back right after.
    const m = start(7000); same("nothing odd", m.say(1), ""); const home = m.real[1];
    m.real[1] = [38, 1, 0]; m.run(180); m.it(1, 2); m.run(60); hop(m, 1, home, 3000); same("jump and tag and back", m.say(1), "Teleport tags 1 1,Snaps back 1 1"); same("nobody else gets blamed", [m.say(2), m.say(3)], ["", ""]);
    m.real[1] = [0, 1, 38]; m.run(180); m.it(1, 2, 3); m.run(60); hop(m, 1, home, 3000); same("twice is a lot", [m.say(1), verdict({ marks: [], faked: false, slow: false, moves: m.signs(1) })[0]], ["Teleport tags 2 2,Snaps back 2 1", "MOVES VERY SUS"]);
    m.t.open(); m.t.page("item:page.Players"); m.t.poke("item:" + m.t.ui.list().find((i: any) => (typeof i.label === "function" ? i.label() : i.label) === "SANDELS").id); same("on their page too", m.t.ui.list().find((i: any) => i.id === "player.moves").side(), "Teleport tags 2");
    m.g.net.RoomName = "NEW"; m.run(700); same("a new room starts over", m.say(1), null); m.client.s.gun = false; m.run(100); same("off", (m.client as any).checker.moves.tracks.size + (m.client as any).checker.acts.tracks.size, 0); quiet(m.t); m.client.stop(); same("clean", F.layers.size, 0);
  }
  { // Longer trips and a slow way back.
    const m = start(7000), home = m.real[1]; hop(m, 1, [50, 1, 9], 1800); hop(m, 1, home, 1500); same("out and back is one snap", m.say(1), "Snaps back 1 1"); hop(m, 1, [50, 1, 9], 6000); same("one jump alone is fine", m.say(1), "Snaps back 1 1"); hop(m, 1, [-30, 1, 9], 2000); same("more are not", m.say(1), "Snaps back 1 1,Teleports 2 1"); for (const x of [30, -40, 10]) hop(m, 1, [x, 1, 60], 2000); check("a lot", m.signs(1)[0].name === "Teleports" && m.signs(1)[0].level === 2, m.say(1)); quiet(m.t);
  }
  { // Things that happen to everybody.
    const m = start(7000), P = m.real; hop(m, 1, [0, 1, 30], 6000); same("a respawn", m.say(1), ""); for (let i = 1; i < 5; i++) { P[1] = [i * 20, 1, 30]; P[2] = [i * 20 + 40, 1, 0]; m.run(2500); } same("two at once is your internet", [m.say(1), m.say(2)], ["", ""]);
    for (let i = 0; i < 4; i++) { m.wild.add(3); m.run(1800); m.wild.delete(3); P[3] = [0, 1, 50 + 9 * i]; m.run(1500); } same("their internet", m.say(3), ""); P[1] = [30, 1, 30]; time += 900; m.t.frames(1); m.run(2500); same("your own game was stuck", m.say(1), ""); quiet(m.t);
  }
  {
    const m = start(7000), P = m.real; P[2] = [4, 1, 3]; m.run(6000); m.it(1, 2); m.run(2000); m.it(1); m.run(2000); m.it(2, 3, 1); m.run(2000); same("normal tags and new rounds", [m.say(1), m.say(2), m.say(3)], ["", "", ""]);
    P[2] = [4, 1, 40]; P[3] = [0, 1, 90]; m.it(1); m.run(7000); m.it(1, 2); m.run(1500); same("one tag from far can be lag", m.say(1), ""); m.it(1); m.run(1000); m.it(1, 2); m.run(1500); same("two are odd", m.say(1), "Tags from far 2 1"); quiet(m.t);
  }
  { // Running and jumping as fast as the game allows and then a lot faster.
    const m = start(7000), P = m.real, jump = (v: number, up: number) => (s: number) => { const k = s % (up / 4.9); P[1] = [P[1][0] + v * 0.014, 1 + up * k - 4.9 * k * k, 3]; }; m.g.walls.length = 0;
    m.run(9000, jump(9, 5)); same("fast branching is fine", m.say(1), ""); m.run(5000, s => { P[1] = [P[1][0], Math.max(1, 80 - 4.9 * s * s), 3]; }); same("falling is fine", m.say(1), ""); m.run(4000); m.run(5000, jump(22, 5)); check("way too fast", /^Way too fast 2[0-4] m\/s 1$/.test(m.say(1)), m.say(1)); quiet(m.t);
  }
  { const m = start(7000), h = m.g.rigs[1].leftHand.rigTarget; m.g.rigs[1].free = true; const put = (far: number) => { h.pos = add(m.g.rigs[1].transform.pos, [far, 0, 0]); }; m.run(6000, () => put(1.2)); same("tall people are fine", m.say(1), ""); m.run(1000, () => put(3)); m.run(1000, () => put(1)); same("a short glitch too", m.say(1), ""); m.run(5000, () => put(2.4)); check("long arms", /^Long arms 2\.4 m 1$/.test(m.say(1)), m.say(1)); quiet(m.t); }
  { const v = (moves: any, marks: any = [], slow = false) => verdict({ marks, faked: false, slow, moves })[0], a = { name: "x", value: "1", level: 1 }, b = { ...a, level: 2 }; same("words", [v(null), v([]), v([a]), v([a, b]), v([a], [], true), v([a], [{ name: "q", kind: "ok" }]), v([b], [{ name: "q", kind: "menu" }]), v([a], null)], ["NO MODS SHOWN", "NO MODS SHOWN", "MOVES SUS", "MOVES VERY SUS", "UNDER 60 HZ", "MOVES SUS", "CHEAT MENU SIGN", "MOVES SUS"]); }
}

// ---- names of mods that change how someone moves
if (turn("names")) {
  const names = (keys: string[], name?: string) => { const r = judge({ keys, codes: [], name }); return `${r.marks.map(m => `${m.name}:${m.kind}`).join(" ")}${r.faked ? " FAKED" : ""}`; };
  same("legs and emotes and walking on a keyboard", names(["HasLegMod", "stick", "WalkSimulator", "blueyyy"]), "Leg Mod:maybe Vortex Emotes:maybe Walk Simulator:maybe Blueyyy WASD:maybe");
  same("cheat menus from the second list", names(["fysmenu", "ghosteliteuser", "vantamenu"]), "Fys Menu:menu Ghost Elite:menu Vanta:menu"); same("normal ones from it", names(["ODCam", "dingus", "currentsong"]), "Camera Mod:ok Maxwell:ok Media Display:ok");
  same("everything of ours is one", names(["LibPaste V2", "LibPaste FX", "LibPaste Menu", "LibPaste Game"]), "LibPaste V2:ok"); same("names that say what they are", names(["My Cool Menu", "best emotes ever", "Symex v3", "hamburbur"]), "Hamburbur:menu my cool menu:maybe best emotes ever:maybe Symex:maybe");
  same("a report menu is a normal mod", names(["kingbingus.oculusreportmenu"]), "Report Menu:ok"); same("so is a cheat word in a normal one", names(["Dogs Mod Menu (this shit is legal, mkay?)"]), "Dogs:ok");
  same("typed names", [names([], "FAZZY"), names([], "gorilla1234"), names([], "")], ["", "", ""]); same("names that nobody can type", [names([], "<color=red>HI"), names([], "ABCDEFGHIJKLMN")], ["Impossible Name:maybe", "Impossible Name:maybe"]);
  const eight = ["gfaces", "gtrials", "cats", "odcam", "dingus", "currentsong", "spankyui", "gp"]; same("a lot of normal mods are fine", names(eight).includes("FAKED"), false); same("two menus in there are not", names([...eight, "genesis", "void"]), " FAKED");
}

// ---- pretend people with pretend internet
{
  const look = (what: string, who: string[], make: (c: Crowd, i: number) => unknown, want: (all: string[]) => boolean, secs = 40, n = 3) => { for (let i = 1; i <= n; i++) { sow(i); const c = new Crowd(); make(c, i); c.run(secs); for (const w of who) { const all = c.signs(w); check(`${what} (${w} ${i})`, want(all), all.join(", ")); } } };
  const none = (all: string[]) => !all.length, has = (...signs: RegExp[]) => (all: string[]) => signs.every(s => all.some(a => s.test(a)));
  if (turn("crowd")) {
    look("talking is fine", ["A"], c => c.add("A", talker(41), { stall: 0.1 }), none); look("walking around at home is fine", ["A"], c => c.add("A", talker(41, 1.2)), none); look("long arms on the ground are fine", ["A"], c => c.add("A", talker(41, 0.3, 0.7)), none);
    for (const [v, up] of [[2, 1.5], [4, 2.5], [5.5, 3.2], [3, 5]]) look(`running at ${v} is fine`, ["A"], (c, i) => { c.smooth = [8, 11, 22][i % 3]; c.add("A", runner(41, v, up), { stall: 0.08, late: 0.05 + i * 0.05 }); }, none);
    look("climbing is fine", ["A"], c => { c.boxes = [[[5.5, 5, 0], [0.5, 5, 3]]]; c.add("A", climber(41, 5)); }, none); look("the best jumps are fine", ["A"], c => c.add("A", jumper(41, 6.5)), none); look("dancing is fine", ["A"], c => c.add("A", dancer(41, 2.3)), none);
  }
  if (turn("crowd")) {
    look("bad internet in the air is fine", ["A"], c => c.add("A", flyer(41, 12, 5), { dead: [2.2, 41] }), none); look("a rope is fine", ["A"], c => c.add("A", flyer(41, 8, 6), { carried: () => true }), none);
    look("friends that run together are fine", ["A", "B"], (c, i) => { const a = runner(41, 3.5, 2); c.add("A", a).add("B", runner(41, 3.5, 2, [1, 0, 0], a, 2 + i)); }, none);
    look("a boat with three people is fine", ["A", "B", "C"], c => { const a = walker(41, 2, 0.6), on = (x: number): typeof a => t => { const b = a(t), h = talker(1)(0.5); return { ...h, root: add(b.root, [x, 0, 0]) }; }; c.floor = 0; c.add("A", on(0)).add("B", on(0.2)).add("C", on(-0.2)); }, all => !all.some(s => s.startsWith("Stuck")), 20);
    look("a map that lets everyone fly", ["A"], c => { c.plain = false; c.add("A", flyer(41, 12, 5)); }, none); look("wind", ["A"], c => { c.special = { lift: true, fast: false }; c.add("A", flyer(41, 12, 5)); }, none); look("a map that is not loaded", ["A"], c => { c.floor = -500; c.add("A", flyer(41, 12, 5)); }, none);
    look("everyone floats here", ["A", "B", "C"], c => { for (const n of ["A", "B", "C"]) c.add(n, flyer(41, 12 + n.charCodeAt(0) % 5 * 4, 5)); }, none); look("you float too", ["A"], c => c.add("me", flyer(41, 20, 5)).add("A", flyer(41, 12, 5)), none);
  }
  if (turn("crowd")) {
    // The one from the lobby: one account is the body and another one is the legs.
    look("the dude with legs", ["A", "B"], (c, i) => { const a = walker(41, 1.4); c.add("A", a, { late: 0.06 + i * 0.03 }).add("B", legs(a)); }, has(/^Stuck to [AB] \d+ s 2$/)); look("he floats as well", ["A"], c => { const a = walker(41, 1.4); c.add("A", a).add("B", legs(a)); }, has(/^Stands on air \d+ s 2$/));
    look("only one half of him", ["A"], c => c.add("A", walker(41, 1.4)), has(/^Stands on air \d+ s 2$/)); look("his emotes", ["A"], c => { const a = emote(3.2); c.add("A", a).add("B", legs(a)); }, has(/^Same move again \d+ times 2$/, /^Stands on air/, /^Turns only the head/));
    for (const s of [2.6, 4.4, 7.2]) look(`an emote of ${s} s`, ["A"], c => c.add("A", emote(s, 0.7)), has(/^Same move again \d+ times [12]$/), 45);
    for (const v of [2, 4]) { look(`someone sits on you at ${v} m/s`, ["A"], c => { const m = runner(41, v, 2.5), copy = seen(m, 41); c.add("me", m).add("A", t => { const b = copy(t); return { ...b, root: add(b.root, [0, 0.3, -0.2]) }; }); }, has(/^Stuck to you \d+ s 2$/)); look(`a friend next to you at ${v} m/s`, ["A"], (c, i) => { const m = runner(41, v, 2.5); c.add("me", m).add("A", runner(41, v, 2.5, [1, 0, 0], m, 2 + i)); }, none); }
  }
  if (turn("crowd")) {
    look("legs instead of hands", ["A"], c => c.add("A", walker(41, 1.6, 0.68, [0, 0, 0], 2)), has(/^Walks without hands \d+ m 2$/)); look("flying", ["A"], c => c.add("A", flyer(41, 14, 6)), has(/^Flying \d+ s 2$/)); look("hanging in the air", ["A"], c => c.add("A", flyer(41, 14, 0)), has(/^Stands on air \d+ s 2$/));
    look("invisible floors", ["A"], c => c.add("A", platforms(41, 9)), has(/^Flying \d+ s 2$/)); look("a stronger jump", ["A"], c => c.add("A", jumper(41, 9)), has(/^Jumps too fast (8|9|10)\.\d m\/s 1$/)); look("more is allowed here", ["A"], c => { c.limit = 8.5; c.add("A", jumper(41, 8.6)); }, none); look("a fast floor", ["A"], c => { c.special = { lift: false, fast: true }; c.add("A", jumper(41, 9)); }, none);
    look("a body that is gone", ["A"], c => { const f = talker(41); c.add("A", t => ({ ...f(t), root: t > 8 ? [0, -1020, 0] : f(t).root })); }, has(/^Hides the body \d+ s 2$/)); look("far under the map", ["A"], c => { const f = talker(41); c.add("A", t => ({ ...f(t), root: t > 8 ? [0, -99, 0] : f(t).root })); }, has(/^Hides the body Far below 1$/));
    look("small ones", ["A"], c => c.add("A", talker(41, 0.15, 0.27), { size: 0.5 }), none);
    { // Everything that the checker says about them.
      sow(5); const c = new Crowd(), a = walker(41, 1.4); c.add("A", a, { keys: ["GorillaShirts"] }).add("B", legs(a)).add("C", talker(41), { keys: ["GorillaShirts"] }).run(40); const say = (n: string) => { const p = c.people.find(o => o.p.name === n)!.p, r = c.checker.report(p, c.now); return [verdict(r)[0], watched(r)]; };
      same("one of them", say("A")[0], "TWO PLAYERS AS ONE"); same("a normal one is never called clean", say("C"), ["NORMAL MODS SHOWN", "Nothing yet (30 s)"]); same("a warning for each of them and only once", c.said.sort(), ["A: Stands on air", "B: Two players as one"]);
      c.people[2].p.fps = 40; c.run(5); same("low FPS does not wake you up", [say("C")[0], c.said.length], ["UNDER 60 HZ", 2]); c.people[2].p.fps = 72; for (let i = 0; i < 4; i++) { c.people[2].p.name = `C${i}`; c.run(1); } check("new names all the time", c.signs("C3").includes("Changes the name 4 times 1"), c.signs("C3")); for (let i = 0; i < 40; i++) { c.people[2].p.code = `${i % 10} 0 0`; c.run(0.5); } check("a rainbow", c.signs("C3").some(s => /^Color never stops \d+ times 1$/.test(s)), c.signs("C3"));
      c.checker.clear(); same("a new room starts over", c.signs("A"), []);
    }
  }
}

// ---- what the checker asks the game
if (turn("senses")) {
  const t = boot({ gun: true }), { g, world, client } = t, [me, sandels, ash] = g.rigs, w = world as any; t.frames(60); const key = (r: any) => world.players().find(p => p.name === r.playerNameVisible)!.key, S = key(sandels), A = key(ash);
  sandels.transform.rot = turn3(0.6); sandels.syncPos = [0.1, 1, 3]; same("how someone stands", world.stance(S), { root: { pos: [0, 1, 3], rot: turn3(0.6) }, head: { pos: [0, 1, 3], rot: turn3(0.6) }, hands: [[-0.3, 1, 3], [0.3, 1, 3]], size: 1, raw: [0.1, 1, 3] }); same("you too but without the internet", [world.stance("me")!.root.pos, world.stance("me")!.raw], [[0, 1, 0], null]); same("nobody", world.stance("x"), null); sandels.syncPos = "odd"; same("a place has to be one", world.stance(S)!.raw, null);
  same("on the own feet", world.carried(S), false); for (const [n, on, off] of [["grabbedRopeIndex", 3, -1], ["mountedMovingSurfaceId", 0, -1]] as const) { sandels[n] = on; same(n, [world.carried(S), world.carried(A)], [true, false]); sandels[n] = off; } sandels.hoverboardVisual.IsHeld = true; same("a board", world.carried(S), true); sandels.hoverboardVisual.IsHeld = false; sandels.leftHandLink.on = true; same("someone's hand", world.carried(S), true); sandels.leftHandLink.on = false; same("free again", world.carried(S), false);
  const plain = () => { t.frames(80); return [world.plain(S), world.plain(A)]; }; same("both in the forest", plain(), [true, true]); sandels.zoneEntity.currentZone = 1; same("one went to the city", plain(), [false, true]); me.zoneEntity.currentZone = 1; same("you too", plain(), [true, false]); for (const z of [me, sandels, ash]) z.zoneEntity.currentZone = 6; same("sky jungle carries people", plain(), [false, false]);
  for (const z of [me, sandels, ash]) z.zoneEntity.currentZone = 0; g.grey.GreyZoneActive = true; same("low gravity", plain(), [false, false]); g.grey.GreyZoneActive = false; g.net.GameModeString = "forest;DEFAULT;SUPERINFECT;;"; same("gadgets", plain(), [false, false]); g.net.GameModeString = "whatever"; same("nobody knows that mode", plain(), [null, null]); g.net.GameModeString = "forest;DEFAULT;INFECTION;;"; same("back to normal", plain(), [true, true]); sandels.zoneEntity.dead = true; same("no map", plain(), [null, true]); sandels.zoneEntity.dead = false;
  g.solid.floor = 0; same("space", [world.clear([0, 1, 9], 0.9), world.clear([0, 1, 9], 1.1)], [true, false]); check("only the ground of the game", [...g.rays.masks].join() === "513" && [...g.rays.kind].join() === "1", [[...g.rays.masks], [...g.rays.kind]]);
  g.solid.things.push({ at: [0, 1, 9], parts: [g.Water.make()] }, { at: [5, 1, 9], parts: [g.Climb.make(), g.Rig.make({})] }, { at: [9, 1, 9], parts: [g.Floor.make({ extraVelMaxMultiplier: 1.4 })] }, { at: [12, 1, 9], parts: [g.Floor.make({ extraVelMaxMultiplier: 1 })] }); same("water and hands and floors", [[0, 1, 9], [5, 1, 9], [9, 1, 9], [12, 1, 9], [40, 1, 9]].map(p => { const r = world.ground(p as V3, 1)!; return [r.lift, r.fast].map(Number).join(""); }), ["10", "00", "01", "00", "00"]); for (let i = 0; i < 60; i++) g.solid.things.push({ at: [40, 1, 9], parts: [] }); same("a crowd", world.ground([40, 1, 9], 1), { lift: true, fast: true });
  same("how fast a jump can be", [world.jump(S), (g.mode.currentInfected = [sandels.Creator], t.frames(20), world.jump(S)), world.jump(A), (g.net.GameModeString = "forest;DEFAULT;CASUAL;;", world.jump(S)), (g.net.GameModeString = "forest;DEFAULT;PAINTBRAWL;;", world.jump(A))], [6.5, 8.5, 6.5, 6.5, 8.5]);
  same("who tagged them", [world.taggedBy(S), (sandels.taggedById = 7, world.taggedBy(S))], [null, 7]);
  const wear = (...items: string[]) => { sandels.cosmeticSet = g.Wear.make({ items: ["null", ...items].map(itemName => ({ itemName })) }); }; same("cosmetics need time", world.borrowed(S), null); t.frames(1100); sandels._playerOwnedCosmetics.add("LHAAA."); wear("LHAAA."); same("own cosmetics", world.borrowed(S), false); wear("LHAAA.", "LBXXX."); same("one that is not theirs", world.borrowed(S), true); sandels.inTryOnRoom = true; same("the shop", world.borrowed(S), null); sandels.inTryOnRoom = false; sandels.InitializedCosmetics = false; same("still loading", world.borrowed(S), null); sandels.InitializedCosmetics = true;
  same("the real name", world.signs(S)!.name, "sandels"); me.Creator.NickName = "<b>me"; same("not when your own is odd too", world.signs(S)!.name, undefined); me.Creator.NickName = "me"; quiet(t);
  // Everything that an update could take away.
  for (const n of ["CheckSphere", "OverlapSphereNonAlloc"]) { g.physics.strip(n); w.probe = w.touch = undefined; same(`without ${n}`, [world.clear([0, 1, 9], 0.9), world.clear([0, 1, 9], 1.1), world.ground([0, 1, 9], 1), world.ground([9, 1, 9], 1), world.ground([40, 1, 9], 1), world.ground([90, 1, 9], 1)], [true, false, { lift: true, fast: false }, { lift: false, fast: true }, { lift: true, fast: true }, { lift: false, fast: false }]); }
  g.physics.strip("OverlapSphere"); w.probe = w.touch = undefined; g.walls.push([9.5, -9, 9]); same("rays do it too", [world.clear([0, 5, 9], 0.4), world.clear([0, 5, 9], 0.6), world.clear([0, 0.5, 5], 0.6)], [true, false, false]); same("no way to look for water", world.ground([0, 1, 9], 1), null); g.walls.length = 0;
  g.TagManager.strip("slowJumpLimit"); same("no limit", world.jump(S), null); for (const n of ["syncPos", "zoneEntity", "grabbedRopeIndex", "hoverboardVisual", "leftHandLink", "cosmeticSet", "taggedById"]) g.Rig.strip(n); t.frames(80); same("a very different game", [world.stance(S)!.raw, world.plain(S), world.carried(S), world.borrowed(S), world.taggedBy(S)], [null, null, false, null, null]); t.frames(200); quiet(t); void client; client.stop();
}

// ---- the list of everyone
if (turn("checks")) {
  const t = boot({ gun: true, joins: false }), { g, client, ui } = t, [, sandels, ash] = g.rigs, label = () => ui.list().map((i: any) => [typeof i.label === "function" ? i.label() : i.label, typeof i.side === "function" ? i.side() : i.side ?? ""].join(": "));
  sandels.Creator.PlayerRef.CustomProperties.set("genesis", "1"); ash.Creator.PlayerRef.CustomProperties.set("GorillaShirts", "1"); t.frames(400); t.open(); t.page("item:page.Checker"); check("how many", label().includes("Check Everyone: 1 Sus"), label());
  t.poke("item:gun.all"); same("the worst one comes first", label(), ["SANDELS: Cheat menu sign", "ASH: Normal mods shown", "TUMEUT: No mods shown"]);
  t.poke("item:" + ui.list()[0].id); same("one of them", [ui.page, ...label().filter((l: string) => /^(Checker|Movement|Mods)/.test(l))], ["Player", "Checker: Cheat menu sign", "Movement: Watching", "Mods: Genesis"]); t.frames(900); check("and later", label().some((l: string) => /^Movement: Nothing yet \(\d0 s\)$/.test(l)), label());
  client.s.gun = false; t.frames(60); same("off", label().filter((l: string) => /^(Checker|Movement|Mods)/.test(l)), ["Checker: Turn on Checker Gun", "Movement: Turn on Checker Gun", "Mods: Turn on Checker Gun"]); ui.open("Checks"); t.frames(20); same("the list can turn it on", label()[0].split(":")[0], "Checker Gun"); t.poke("item:gun"); t.frames(400); same("on again", label()[0], "SANDELS: Cheat menu sign");
  g.active([g.rigs[0]]); t.frames(80); same("nobody", ui.list().length, 0); quiet(t); client.stop();
}

if (turn()) {
  // The first time it says what it is not.
  const t = boot({ told: false }), { ui, client } = t; t.frames(20); t.open(); same("first page", ui.page, "Heads Up"); t.poke("home"); same("you can walk past it", [ui.page, client.s.told], ["Home", false]);
  t.g.poller.leftControllerSecondaryButton = false; t.frames(60); t.open(); same("but it asks again", ui.page, "Heads Up"); t.poke("item:heads.ok"); same("got it", [ui.page, client.s.told], ["Home", true]); t.frames(60); check("saved", t.file().told);
  t.g.poller.leftControllerSecondaryButton = false; t.frames(60); t.open(); same("never again", ui.page, "Home"); quiet(t);
}
if (turn("watch")) {
  // The song on your wrist.
  const be = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], part = (name: string, data: number[]) => [...be(data.length), ...[...name].map(c => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  /** A small PNG without any packing. */
  const png = (w: number, h: number, kind: 2 | 6, at: (x: number, y: number) => number[]) => { const raw: number[] = []; for (let y = 0; y < h; y++) { raw.push(0); for (let x = 0; x < w; x++) raw.push(...at(x, y).slice(0, kind === 2 ? 3 : 4)); } return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...part("IHDR", [...be(w), ...be(h), 8, kind, 0, 0, 0]), ...part("IDAT", [0x78, 1, 1, raw.length & 255, raw.length >> 8, ~raw.length & 255, (~raw.length >> 8) & 255, ...raw, 0, 0, 0, 0]), ...part("IEND", [])]); };
  for (const kind of [2, 6] as const) { const p = openPng(png(3, 2, kind, (x, y) => [x * 10, y * 20, 7, 99])), a = kind === 2 ? 255 : 99; same(`opens pictures from Android ${kind}`, [p.w, p.h, [...p.rgba]], [3, 2, [0, 20, 7, a, 10, 20, 7, a, 20, 20, 7, a, 0, 0, 7, a, 10, 0, 7, a, 20, 0, 7, a]]); }
  const utf = (x: string) => new Uint8Array([...unescape(encodeURIComponent(x))].map(c => c.charCodeAt(0))), pic = png(20, 20, 6, (x, y) => [x * 9, y * 9, 80, 255]), file = (ask: number, title: string, artist: string, body = pic, length = 215000) => new Uint8Array([...utf(`LIBPASTE COVER\n${ask}\n${length}\n${body.length}\n${title}\n${artist}\n`), ...body]);
  same("reads a cover", { ...readCover(file(4, "Ёж, one", "DJ")), file: 0 }, { ask: 4, length: 215000, title: "Ёж, one", artist: "DJ", file: 0 }); same("the picture comes out the same", [...readCover(file(4, "a", "b"))!.file!], [...pic]); for (const n of [0, 5, 20, 40, 60, file(4, "a", "b").length - 1]) same(`not while it is still being written ${n}`, readCover(file(4, "a", "b").slice(0, n)), null); same("no picture", readCover(file(4, "a", "", new Uint8Array(0)))!.file, null); same("something else", [readCover(undefined), readCover(utf("waiting\n")), readCover(utf("LIBPASTE COVER\n1\n2\n-5\na\nb\n"))], [null, null, null]);
  same("times", [0, 61000, 3661000].map(span), ["0:00", "1:01", "1:01:01"]);
  const body = (names: string, playing = true, at = 5000) => `clock=100.00\npackage=com.spotify.music\nactive=true\nstate=PlaybackState {state=${playing ? "PLAYING(3)" : "PAUSED(2)"}, position=${at}, buffered position=0, speed=1.0, updated=98000, actions=1}\nmetadata: size=12, description=${names}`;
  same("where the song is", [parseSessions(body("a, b, c"))!.place, parseSessions(body("a, b, c", false))!.place, parseSessions(body("a, b, c").slice(13))!.place], [7000, 5000, undefined]);

  const disk = new Map<string, string>(); let cover: Uint8Array | undefined, looks = 0;
  const t = boot({ seen: ["3.9"], soundId: 0, music: true, gun: true }, undefined, { read: n => disk.get(n), write: (n, x) => { disk.set(n, x); }, bytes: n => { if (n === "libpaste-cover.bin") looks++; return cover; } }), { g, client, ui } = t, w = client.wrist as any, cmd = () => disk.get("libpaste-music.cmd")!.trim().split(" "), say = (names: string, playing = true, at = 5000) => { disk.set("libpaste-music.txt", `LIBPASTE MUSIC ${cmd()[0]}\n${body(names, playing, at)}\nEND MUSIC\n`); }, live = (n: number, names: string, playing = true) => { for (; n > 0; n -= 40) { say(names, playing); t.frames(Math.min(n, 40)); } }, on = () => ["LibPasteWatchSide", "LibPasteWatch", "LibPasteWatchCover", "LibPasteWatchText"].map(n => t.layer(n).length).join("");
  /** Holds the back of a wrist in front of the face. */
  const lift = (side: "left" | "right" = "left", far = 0.34) => { const at = add(g.eyes.pos, [0.02, -0.12, far]), d = sub(at, g.eyes.pos), n = length(d); g.hand[side].pos = at; g.hand[side].rot = ribbon(d.map(v => (v / n) * (side === "left" ? 1 : -1)) as V3, [0, 1, 0]); g.eyes.rot = lookAlong(d); }, lower = () => { g.hand.left.pos = [-0.3, 0.6, 0.1]; g.hand.right.pos = [0.3, 0.6, 0.1]; g.hand.left.rot = g.hand.right.rot = [0, 0, 0, 1]; g.eyes.rot = [0, 0, 0, 1]; g.tip.left.pos = [-0.3, 0.5, 0.1]; g.tip.right.pos = [0.3, 0.5, 0.1]; };
  lower(); t.frames(30); same("nothing while your arm hangs down", on(), "0000"); lift(); t.frames(8); same("not after a short look", on(), "0000"); t.frames(20); same("opens", on(), "1101"); check("faces you", Math.abs(length(rotate(w.rot, [0, 0, 1])) - 1) < 1e-6 && length(sub(rotate(w.rot, [0, 0, 1]), sub(w.pos, g.eyes.pos).map(v => v / length(sub(w.pos, g.eyes.pos))) as V3)) < 0.02);
  lower(); t.frames(5); same("still there for a moment", on(), "1101"); t.frames(40); same("closes", on(), "0000"); for (let i = 0; i < 60; i++) { lift("left", 0.34 + Math.sin(i) * 0.09); t.frames(1); } same("not while you swing your arms", on(), "0000"); lift("left", 0.75); t.frames(40); same("not from far away", on(), "0000"); lift(); g.hand.left.rot = qmul(g.hand.left.rot, [0, 1, 0, 0]); t.frames(40); same("not from the inner side", on(), "0000"); lift(); g.eyes.rot = [0, 0.7071, 0, 0.7071]; t.frames(40); same("not when you look somewhere else", on(), "0000");
  // The names and the picture.
  const ONE = "Ape, Strong, DJ Monke, Album, Deluxe", TWO = "Other Song, Someone, x"; lift(); live(60, ONE); same("guesses the names", [client.music.song!.title, client.music.song!.artist], ["Ape, Strong, DJ Monke", "Album"]); live(20, ONE); same("asks for a picture", cmd()[3], "1"); cover = file(1, "Ape, Strong", "DJ Monke").slice(0, 300); live(60, ONE); same("waits for all of it", on(), "1101"); cover = file(1, "Ape, Strong", "DJ Monke"); live(60, ONE); same("shows it", on(), "1111"); same("the right names", [client.music.song!.title, client.music.song!.artist, client.music.length], ["Ape, Strong", "DJ Monke", 215000]); live(60, ONE); same("they stay", client.music.song!.title, "Ape, Strong"); const before = looks; live(1500, ONE); same("asks only once", [cmd()[3], looks], ["1", before]); same("one picture", F.pictures.size, 1);
  live(55, TWO); same("the old picture is gone right away", [on(), F.pictures.size], ["1101", 0]); live(20, TWO); same("asks again", cmd()[3], "2"); cover = file(2, "Wrong Song", "x"); live(60, TWO); same("not the picture of another song", on(), "1101"); live(2400, TWO); same("tries it a few times and then stops", cmd()[3], "4"); cover = file(4, "Other Song", "Someone", new Uint8Array(0)); live(60, TWO); same("an app without pictures shows the note", [on(), client.music.length], ["1101", 215000]);
  live(100, "Third, Someone, x"); same("asks for the third", cmd()[3], "5"); cover = file(5, "Third", "Someone", new Uint8Array(300)); live(60, "Third, Someone, x"); same("a broken picture shows the note too", [on(), F.pictures.size], ["1101", 0]); same("and says why once", F.logs.filter(l => l.startsWith("!") && l.includes("picture")).length, 1); F.forget(); live(900, "Third, Someone, x"); same("and is not tried again", [on(), F.logs.filter(l => l.startsWith("!")).length], ["1101", 0]);
  // The buttons.
  const touch = (x: number, y: number, z: number) => { g.hand.right.rot = [0, 0, 0, 1]; g.hand.right.pos = add(add(w.pos, rotate(w.rot, [x, y, z])), [0, 0.1, 0]); g.tip.right.pos = add(g.hand.right.pos, [0, -0.1, 0]); };
  const press = (x: number, y = -54) => { const k = [0.00046, 0.00053, 0.00061][client.s.size]; say(TWO); for (const z of [-0.07, -0.04, -0.01, 0.006, -0.01, -0.05]) { touch(x * k, y * k, z); t.frames(1); } }, orders = () => cmd().slice(1, 3).join(" "), song = () => client.music.song!;
  g.seen.buzz.length = g.seen.taps.length = 0; live(80, TWO); press(98); same("next", orders(), "1 next"); live(14, TWO); press(-98); same("back", orders(), "2 previous"); live(14, TWO); press(0); same("pause", [orders(), song().playing], ["3 play-pause", false]); press(0); same("too fast after the last one", orders(), "3 play-pause"); live(40, TWO); press(0); same("again", orders(), "4 play-pause"); press(0, 60); same("the names are no button", orders(), "4 play-pause"); check("buzzes and clicks", g.seen.buzz.length === 4 && g.seen.taps.length === 4, [g.seen.buzz.length, g.seen.taps.length]);
  touch(0, 0, -0.03); t.frames(2); same("that hand is busy", [w.using("right"), w.using("left")], [true, false]); g.poller.rightControllerGripFloat = 1; t.frames(4); same("so the checker stays quiet", (client as any).gun.beam, null); check("the ball on your finger", t.layer("LibPasteWatchDot").length === 1); g.eyes.rot = qmul(g.eyes.rot, [0, 0.4, 0, 0.9165]); live(60, TWO); same("stays open while your finger is on it", on(), "1101"); g.poller.rightControllerGripFloat = 0; g.hand.right.pos = [0.3, 0.6, 0.1]; g.tip.right.pos = [0.3, 0.5, 0.1]; live(60, TWO); same("then it closes", [on(), t.layer("LibPasteWatchDot").length], ["0000", 0]); lift(); live(60, TWO);
  // Names that are too long move and short ones cost nothing.
  const LONG = "This is a really long name of a song that never ends, An artist that also has a very long name, x", text = () => t.layer("LibPasteWatchText")[0].uploads; { const a = text(); live(70, TWO); check("short names stand still", text() - a <= 5, text() - a); } live(280, LONG); { const a = text(); live(70, LONG); check("long ones move", text() - a > 25, text() - a); }
  // The menu and the wheel come first.
  t.open(); same("gone while the menu is on that hand", on(), "0000"); t.page("item:page.Music"); t.poke("item:music.watch"); same("off", [client.s.watch, [...F.layers].filter(l => l.name.startsWith("LibPasteWatch")).length], [false, 0]); t.poke("item:music.watch"); client.menu.shut(); g.poller.leftControllerSecondaryButton = false; lower(); t.frames(60); lift(); t.frames(60); same("back again", on(), "1101"); client.s.dock = true; t.open(); lift(); t.frames(60); same("fine next to the big menu", on(), "1101"); client.menu.shut(); g.poller.leftControllerSecondaryButton = false; client.s.dock = false; t.frames(30);
  client.s.rightHand = true; lower(); t.frames(60); lift("right"); t.frames(60); same("the other wrist", on(), "1101"); client.s.rightHand = false; lower(); t.frames(60); lift(); t.frames(60);
  // Every look and every state.
  for (let i = 0; i < SKINS.length; i++) for (const depth of [0, 2]) { client.s.skin = i as any; client.s.depth = depth; for (const [names, playing] of [["Song, Artist, x", true], ["A name that is much longer than the place that it has, Someone else with a long name, x", false], ["日本語の歌, 日本, x", true]] as const) { live(170, names, playing); check(`skin ${i} depth ${depth}`, on() === (depth ? "1101" : "0101"), on()); } } client.s.skin = 0 as any; client.s.depth = 1;
  disk.set("libpaste-music.txt", `LIBPASTE MUSIC ${cmd()[0]}\nclock=1.0\nEND MUSIC\n`); t.frames(60); same("a clock without a song", [on(), client.music.song], ["1101", null]); press(98); check("it still tells Android", orders().endsWith("next")); t.frames(800); same("and without the helper", [on(), client.music.helper], ["1101", false]); const count = orders(); press(98); same("then nothing happens", orders(), count);
  client.s.music = false; t.frames(5); same("all of it is gone", [...F.layers].filter(l => l.name.startsWith("LibPasteWatch")).length, 0); client.s.music = true; t.frames(5); lower(); live(60, "x, y, z"); lift(); cover = file(+cmd()[3], "x", "y"); live(80, "x, y, z"); cover = file(+cmd()[3], "x", "y"); live(80, "x, y, z"); same("everything again", on(), "1111"); quiet(t); client.stop(); same("stops clean", [F.layers.size, F.pictures.size], [0, 0]);
}
if (turn("lidar")) {
  // The map as dots. The C part has its own test in the real engine.
  const t = boot({}), { g, client, ui } = t, L = (client as any).lidar, I = (n: string) => L.engine.input[LIDAR.indexOf(n as any)], O = (n: string, v: number) => { L.engine.output[DOTS.indexOf(n as any)] = v; }, there = () => ["LibPasteDark", "LibPasteDots", "LibPasteScan"].map(n => +(t.layer(n).length > 0)).join(""), P = g.poller;
  g.net.SessionIsPrivate = false; t.frames(60); t.open(); t.page("item:page.Lidar"); t.poke("item:lidar"); t.frames(60); same("waits in a public room", [client.s.lidar, there(), L.on, F.Layer.lifted], [true, "000", false, 0]);
  g.net.SessionIsPrivate = true; t.frames(20); same("starts in a private one", [there(), L.on, F.Layer.lifted], ["101", true, 100]); check("the first scan goes over everything", I("to") >= I("from") && L.sweepAt > 0); t.frames(200); same("and ends", [L.sweepAt, L.swept > 10000], [0, true]);
  check("then it goes on by itself", I("around") > 0 && I("view") > I("around") && I("from") === 0 && I("to") === 0, [I("around"), I("view")]); const slow = I("view"), eyes = [...g.eyes.pos]; for (let i = 0; i < 90; i++) { g.eyes.pos = [eyes[0] + i * 0.02, eyes[1], eyes[2]]; t.frames(1); } const fast = I("view"); g.eyes.pos = eyes; t.frames(300); check("less while you stand still", slow < fast * 0.7 && I("view") < fast * 0.7 && I("view") > 0, [slow, fast, I("view")]);
  // New dots need new pieces. They come one at a time.
  O("hits", 9); O("head", 100); O("count", 100); t.frames(4); same("first piece", [t.layer("LibPasteDots").length, there()], [1, "111"]); O("head", 5000); O("count", 5000); t.frames(1); const early = t.layer("LibPasteDots").length; t.frames(20); check("one after another", early <= 2 && t.layer("LibPasteDots").length === 4, [early, t.layer("LibPasteDots").length]); check("the pieces keep turning", [...F.layers].filter(l => l.name === "LibPasteDots").every(l => l.streams > 0)); check("counts them", ui.list().some((i: any) => i.id === "lidar.count" && i.side() === "5000"));
  // Players in front of you.
  t.frames(60); const balls = I("balls"); check("players are made of balls", balls >= 18 && balls % 1 === 0 && I("people") >= 0, balls); t.poke("item:lidar.people"); t.frames(3); same("not when you do not want that", I("balls"), 0); t.poke("item:lidar.people");
  t.poke("item:lidar.auto"); t.frames(5); same("only what you scan yourself", [I("around"), I("view")], [0, 0]); client.menu.shut(); P.leftControllerSecondaryButton = false; t.frames(30);
  P.rightControllerIndexFloat = 1; t.frames(3); check("the trigger sprays", I("right") > 10 && I("left") === 0, [I("right"), I("left")]); P.rightControllerIndexFloat = 0; P.leftControllerIndexFloat = 1; t.frames(3); check("the other hand too", I("left") > 10 && I("right") === 0); P.leftControllerIndexFloat = 0; t.frames(2); same("letting go stops it", [I("left"), I("right")], [0, 0]);
  P.rightControllerGripFloat = 1; t.frames(3); check("the grip scans everything", L.sweepAt > 0 && I("to") > 0); t.frames(200); same("only once for every squeeze", [L.sweepAt, I("to")], [0, 0]); P.rightControllerGripFloat = 0; t.frames(3); client.s.gun = true; t.frames(3); P.rightControllerGripFloat = 1; t.frames(5); same("the checker keeps its grip", L.sweepAt, 0); P.rightControllerIndexFloat = 1; t.frames(3); same("and its trigger", I("right"), 0); client.s.gun = false; P.rightControllerGripFloat = P.rightControllerIndexFloat = 0; t.frames(5);
  // Everything ends as soon as the room is not private.
  g.net.SessionIsPrivate = false; t.frames(10); same("gone right away in public", [there(), L.on, F.Layer.lifted], ["000", false, 0]); g.net.SessionIsPrivate = true; t.frames(20); same("back again", there().replace("1", "x").startsWith("x"), true); g.net.InRoom = false; g.net.RoomName = ""; t.frames(60); same("nothing without a room", there(), "000"); g.net.InRoom = true; g.net.RoomName = "ABC"; t.frames(60); check("again", L.on);
  O("broken", 1); t.frames(3); same("an error takes the dark away", [there(), F.Layer.lifted], ["000", 0]); O("broken", 0); t.frames(400); check("it tries again", L.on); for (const [i, n] of [[0, 7], [1, 13], [2, 26]]) { client.s.lidarDots = i; t.frames(3); same("size of the cloud", [L.wanted, I("cap")], [n, n * 1536]); }
  for (const kind of [0, 1, 2, 3]) { const all = shades(kind, "Sakura"); check("a color for every step", all.length === 192 && all.every(v => v >= 0 && v <= 1)); } client.s.lidar = false; t.frames(3); same("off", [there(), F.Layer.lifted], ["000", 0]); client.s.lidar = true; t.frames(30); client.stop(); same("stops clean", [F.layers.size, F.Layer.lifted], [0, 0]); F.logs.length = 0; quiet(t);
  const x = boot({ lidar: true }, g => { g.physics.strip("Raycast"); }); x.g.net.SessionIsPrivate = true; x.frames(60); same("no dark without a way to scan", [x.layer("LibPasteDark").length, x.world.can("lidar")], [0, false]);
  F.native.fail = true; const y = boot({ lidar: true }); y.g.net.SessionIsPrivate = true; y.frames(60); same("no dark without a compiler", [y.layer("LibPasteDark").length, F.Layer.lifted], [0, 0]); F.native.fail = false;
}
if (turn("blocks")) {
  // The sky made out of squares.
  const PARTS = ["LibPasteSky", "LibPasteStars", "LibPasteSun", "LibPasteClouds", "LibPasteHills"], t = boot({}), { g, client, ui } = t, there = () => PARTS.map(n => t.layer(n).length).join(""), has = (id: string) => ui.list().some((i: any) => i.id === id), pic = (n: string) => [...F.layers].find(l => l.name === n)! as any;
  g.scenery.push(g.thing("newsky (1)")); t.frames(40); t.open(); t.page("item:page.Skies"); same("no time button without it", has("sky.time"), false); t.poke("item:sky.blocks"); t.frames(30); same("everything is there", [there(), client.skies.ready, F.pictures.size, g.scenery.at(-1).enabled], ["10111", true, 0, false]); check("and a time button", has("sky.time"));
  const names = (v: number) => mood(v); check("noon is bright and midnight is dark", names(0.25).day === 1 && names(0.75).day === 0 && names(0.25).glow === 0 && names(0.462).glow > 0.6); const turned = pic("LibPasteSun").tf.rotation; t.frames(400); check("the sun moves", JSON.stringify(turned) !== JSON.stringify(pic("LibPasteSun").tf.rotation));
  t.poke("item:sky.time"); t.frames(30); same("day has no stars", [client.s.skyTime, there()], [1, "10111"]); const draws = () => PARTS.map(n => pic(n).recolors ?? 0).join(); t.frames(60); const before = draws(); t.frames(300); same("a fixed time is not painted again", draws(), before); t.poke("item:sky.time"); t.poke("item:sky.time"); t.frames(30); same("stars at night", [client.s.skyTime, there()], [3, "11111"]);
  const mine = (client.skies as any).now.blocks; const old = mine.shift; t.frames(60000 / 14); check("clouds move on", mine.shift > old && pic("LibPasteClouds").verts > 400, mine.shift); t.poke("item:sky.time"); same("around again", client.s.skyTime, 0);
  for (const s of [shell(), stars(), lights(), clouds(3), hills()]) { check("fits", s.count < 65000 && s.indices === s.tris.length && s.count * 3 === s.verts.length && s.count * 4 === s.colors.length && Math.max(...s.tris) < s.count && s.verts.every(Number.isFinite) && s.colors.every(v => v >= 0 && v <= 1), s.count); { const far = Math.max(...[...Array(s.count).keys()].map(i => Math.hypot(s.verts[i * 3], s.verts[i * 3 + 1], s.verts[i * 3 + 2]))); check("all around you", far < 1.04, far); } }
  t.poke("item:sky.aurora"); t.frames(100); same("another sky takes all of it away", [t.layer("LibPasteHills").length, t.layer("LibPasteSky").length, has("sky.time")], [0, 2, false]); t.poke("item:sky.blocks"); t.frames(10); client.stop(); same("nothing stays", [F.layers.size, g.scenery.at(-1).enabled], [0, true]); quiet(t);
}
if (turn()) {
  // Skies that move.
  for (const k of SKIES.filter(k => !k.drawn)) { same(`${k.id} has pictures`, SKYPICS[k.id].map(p => sizeOf(fromBase64(p))), SKYPICS[k.id].map(() => ({ w: 1536, h: 768 }))); check("an even number", SKYPICS[k.id].length % 2 === 0); }
  const t = boot({}), { g, client } = t; for (const n of ["newsky (1)", "Standard Sky", "SkyJungleGround", "skyIsland"]) g.scenery.push(g.thing(n)); const on = () => g.scenery.filter((r: any) => /sky/i.test(r.name) && r.enabled).map((r: any) => r.name).join();
  t.frames(40); t.open(); t.page("item:page.Skies"); t.poke("item:sky.aurora"); t.frames(200); same("one or two at a time", [t.layer("LibPasteSky").length, t.layer("LibPasteStars").length, F.pictures.size, client.skies.ready], [2, 1, 6, true]); same("the sky of the game is gone but no map", on(), "SkyJungleGround,skyIsland");
  let most = 0, least = 9, shine = true; const all = [...F.layers].filter(l => l.name === "LibPasteSky"); for (let i = 0; i < 1500; i++) { t.frames(1); const n = all.filter(l => l.visible).length; most = Math.max(most, n); least = Math.min(least, n); const under = all.find(l => l.visible && l.order === -30); if (!under) shine = false; } same("always a full one below", [most, least, shine], [2, 2, true]);
  t.poke("item:sky.meteors"); t.frames(400); same("another one", [client.s.skyId, F.pictures.size, F.layers.size > 0], ["meteors", 2, true]); let seen = false; for (let i = 0; i < 400; i++) { t.frames(1); if (t.layer("LibPasteMeteors").length) seen = true; } check("shooting stars", seen);
  t.poke("item:sky.meteors"); t.frames(3); same("off again", [client.s.sky, F.pictures.size, on()], [false, 0, "newsky (1),Standard Sky,SkyJungleGround,skyIsland"]); quiet(t); t.poke("item:sky.nebula"); t.frames(60); client.stop(); same("nothing stays", [F.layers.size, F.pictures.size, on()], [0, 0, "newsky (1),Standard Sky,SkyJungleGround,skyIsland"]);
}
if (turn()) {
  // Finding the sky of the game. Boxes are the middle and half of the size.
  const make = (old = false) => {
    const t = boot({ sky: true, skyId: "aurora" }, g => { if (old) F.classes.get("UnityEngine.SceneManagement.SceneManager")!.strip("GetSceneAt"); }), { g } = t, thing = (name: string, box: number[], mat = "atlas") => { const x = g.thing(name, mat); x.box = box; g.scenery.push(x); return x; };
    return { t, g, dome: thing("Sphere.004", [5, 10, 5, 260, 250, 262]), floor: thing("plane", [0, 0, 0, 300, 2, 300]), far: thing("mountain ring", [0, 40, 0, 200, 90, 200]), small: thing("SkyBall_toy", [0, 1, 0, 0.2, 0.2, 0.2]), size: () => t.layer("LibPasteSky")[0]?.tf.obj.size };
  };
  for (const old of [false, true]) {
    const { t, g, dome, floor, far, size } = make(old), how = old ? "all at once" : "map by map"; t.frames(3); t.frames(200); same(`only the real sky is gone ${how}`, [dome, floor, far].map(x => x.enabled), [false, true, true]); check(`ours is far away ${how}`, Math.abs(size()! - 470) < 1, size());
    dome.enabled = true; t.frames(40); same("the game turns it on again", dome.enabled, false); g.eyes.pos = [900, 1, 0]; t.frames(40); check("somewhere else it comes closer", Math.abs(size()! - 160) < 1, size()); g.eyes.pos = [0, 1.2, 0]; t.frames(40); check("and back", size()! > 400);
    // The next map has a sky that nobody can find.
    dome.dead = true; if (!old) { const x = g.thing("weird thing"); x.map = 2; g.scenery.push(x); } g.maps.ids = [1, 2]; t.frames(40); check(`close as long as nobody knows ${how}`, Math.abs(size()! - 160) < 1, size()); t.frames(400); check("still close", Math.abs(size()! - 160) < 1);
    t.client.s.sky = false; t.frames(3); same("back again", [floor.enabled, far.enabled], [true, true]); quiet(t); if (old) check("one search for a new map", F.classes.get("UnityEngine.Object")!.methods.FindObjectsOfType.calls <= 3, F.classes.get("UnityEngine.Object")!.methods.FindObjectsOfType.calls);
  }
  // Only the name tells. That is enough to hide it and not enough to be sure.
  const { t, g, dome, size } = make(); dome.dead = true; const named = g.thing("newsky (1)"); named.box = [0, 0, 0, 0, 0, 0]; g.scenery.push(named); t.frames(200); same("hidden by its name", [named.enabled, Math.round(size()!)], [false, 160]); F.classes.get("UnityEngine.Camera")!.statics.main.farClipPlane = 100; t.frames(200); same("never behind what you can see", Math.round(size()!), 94); t.client.stop(); check("back after stopping", named.enabled); quiet(t);
  // Off costs nothing at all.
  const off = boot({}); off.frames(300); same("nobody searches when it is off", off.g.maps.searched, []);
}
if (turn()) {
  // Your own 360 pictures.
  const jpg = fromBase64(SKYPICS.nebula[0]), files: Files = { read: n => (n === "libpaste-skies.txt" ? "libpaste-sky-0.jpg|My_Beach\nlibpaste-sky-1.png|broken\n../x.png|evil" : undefined), write: () => {}, bytes: n => (n === "libpaste-sky-0.jpg" ? jpg : new Uint8Array(40)) };
  const t = boot({}, undefined, files); t.frames(40); t.open(); t.page("item:page.Skies"); t.frames(3); t.poke("item:sky.my My Beach"); t.frames(60); same("own sky", [t.layer("LibPasteSky").length, t.client.s.skyId, (t.client.skies as any).mine.length], [1, "my My Beach", 2]); quiet(t); t.poke("item:sky.my broken"); t.frames(60); same("broken one", [t.layer("LibPasteSky").length, t.ui.toast?.text], [0, "That picture has to be a PNG or a JPG"]);
  const u = boot({ sky: true, skyId: "my gone" }); u.frames(80); same("a picture that is gone", u.layer("LibPasteSky").length, 0); quiet(u);
}
if (turn()) {
  // The map in your colours.
  const t = boot({}), { g, client } = t, shells = () => t.layer("LibPasteLight").length, lamp = () => [g.lamps.statics.instance.customVertexLightingEnabled, g.shared.ambient.map((v: number) => Math.round(v * 10) / 10)]; t.frames(40); t.open(); t.page("item:page.Map Light"); t.poke("item:light"); t.frames(3); same("one layer", shells(), 1); check("not too close for the camera", t.layer("LibPasteLight")[0].tf.obj.size > 0.7); 
  const tint = () => [...t.layer("LibPasteLight")[0].last!.colors.slice(0, 3)].map(v => v.toFixed(2)).join(), before = tint(); t.poke("item:light.color"); t.frames(12); check("rainbow is another colour", tint() !== before); PUBLIC(g); t.frames(20); same("works in public", shells(), 1); t.poke("item:light.way"); t.frames(20); same("game lights wait for a private room", [shells(), lamp()], [1, [false, [0.1, 0.1, 0.1, 1]]]);
  PRIVATE(g); t.frames(20); same("and then they work", [shells(), lamp()[0]], [0, true]); PUBLIC(g); t.frames(20); same("gone in public", [shells(), lamp()], [1, [false, [0.1, 0.1, 0.1, 1]]]); t.poke("item:light"); t.poke("item:light.full"); t.frames(20); same("fullbright never in public", [shells(), lamp()[0]], [0, false]); PRIVATE(g); t.frames(20); same("fullbright", lamp(), [true, [1, 1, 1, 1]]); t.g.net.InRoom = false; quiet(t); client.stop(); same("back to normal", [lamp(), F.layers.size], [[false, [0.1, 0.1, 0.1, 1]], 0]);
}
if (turn()) {
  // The soundboard.
  const wave = (n: number, rate: number, loud: number, channels = 1) => { const b = new Uint8Array(44 + n * 2 * channels), v = new DataView(b.buffer), w = (at: number, x: string) => [...x].forEach((c, i) => { b[at + i] = c.charCodeAt(0); }); w(0, "RIFF"); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true); v.setUint32(24, rate, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2 * channels, true); for (let i = 0; i < n * channels; i++) v.setInt16(44 + i * 2, Math.sin(Math.floor(i / channels) * 440 * 6.2832 / rate) * 32767 * loud, true); return b; };
  const rms = (d: Float32Array) => { let s = 0; for (const x of d) s += x * x; return Math.sqrt(s / d.length); };
  const loud = polish(wav(wave(44100, 44100, 1, 2))!, 0.1), quiet_ = polish(wav(wave(8000, 8000, 0.1))!, 0.1), long = polish(wav(wave(44100 * 12, 44100, 1))!, 0.1);
  same("one second stays one second", [loud.length, quiet_.length, long.length], [24000, 24000, 288000]); check("earrape gets turned down", rms(loud) < 0.101 && rms(loud) > 0.09, rms(loud)); check("no hard edges", loud[0] === 0 && Math.abs(loud[23999]) < 0.01); same("not a sound", [wav(new Uint8Array(10)), wav(new Uint8Array(90))], [null, null]); const cut = wave(100, 44100, 1); same("cut off file", wav(cut.subarray(0, 100))!.data.length, 28);
  const [hearLoud, sendLoud] = polishLoud(wav(wave(44100, 44100, 1, 2))!, 0.1, 0.25);
  check("Loud keeps your own copy the same", hearLoud.length === loud.length && hearLoud.every((v, i) => Math.abs(v - loud[i]) < 1e-7));
  check("Loud is louder for other players", rms(sendLoud) > rms(loud) * 2 && rms(sendLoud) > 0.24, [rms(loud), rms(sendLoud)]);
  check("Loud never clips", sendLoud.every(v => Math.abs(v) <= 0.95001)); same("Loud is a clip volume choice", CHOICES.clipPower, ["Quiet", "Normal", "Loud"]);
  const files: Files = { read: n => (n === "libpaste-sounds.txt" ? "libpaste-sound-0.wav|vine_boom\nlibpaste-sound-1.wav|брат\nlibpaste-sound-2.wav|broken\n../../x.wav|evil\nlibpaste-sound-3.exe|bad" : undefined), write: () => {}, bytes: n => (n === "libpaste-sound-0.wav" ? wave(44100, 44100, 1) : n === "libpaste-sound-1.wav" ? wave(44100 * 12, 44100, 1) : new Uint8Array(50)) };
  const t = boot({}, undefined, files), { g, client } = t, mic = g.mic, state = () => [mic.SourceType, mic.AudioClip === "old", mic.LoopAudioClip], usual = [2, true, true], wait = (ms: number) => { t.frames(Math.ceil(ms / 11)); };
  t.frames(40); PUBLIC(g); t.open(); t.page("item:page.Soundboard"); t.frames(5); same("the good ones", client.clips.mine.map(m => m.name), [...BUILTIN.map(b => b[0]), "vine boom", "брат", "broken"]);
  { const long = "That one sinister larp acceleration song idk", now = Date.now(), c = client.clips; same("long names take turns", [...new Set([0, 1, 2, 3].map(i => { (c as any).seenAt = now + i * 1500; return c.title(long, now + i * 1500); }))].sort(), ["That one sinister", "larp acceleration", "song idk"]); same("and are whole everywhere else", c.title(long, now + 9e6), long); (c as any).seenAt = now; }
  t.poke("item:clip.vine boom"); wait(300); same("plays in public", [mic.SourceType, mic.AudioClip.n, mic.AudioClip.rate, mic.LoopAudioClip, client.clips.playing], [1, 24000, 24000, false, "vine boom"]); check("you hear it too", g.sounds.at(-1) === mic.AudioClip); wait(1600); same("mic is back", [state(), client.clips.playing, g.restarts.n], [usual, null, 2]);
  client.clips.press("vine boom", Date.now()); t.frames(5); same("plays right away", [mic.SourceType, client.clips.playing], [1, "vine boom"]); client.clips.press("брат", Date.now()); t.frames(40); same("ten minutes at most", mic.AudioClip.n, 288000); PUBLIC(g); wait(250); same("keeps going in public", [client.clips.playing, mic.SourceType], ["брат", 1]); client.clips.press("брат", Date.now()); t.frames(5); same("press again to stop", [state(), client.clips.playing], [usual, null]);
  client.clips.press("vine boom", Date.now()); t.frames(5); client.clips.press("vine boom", Date.now()); same("press again to stop", [state(), client.clips.playing], [usual, null]); mic.TransmitEnabled = false; client.clips.press("vine boom", Date.now()); t.frames(5); same("muted stays muted", [state(), client.clips.playing], [usual, null]); mic.TransmitEnabled = true;
  client.clips.press("broken", Date.now()); t.frames(5); same("broken file", [state(), client.clips.playing], [usual, null]); client.clips.press("vine boom", Date.now()); t.frames(5); same("on", mic.SourceType, 1); g.net.InRoom = false; wait(250); same("leaving", state(), usual); g.net.InRoom = true; PRIVATE(g); wait(250); client.clips.press("vine boom", Date.now()); t.frames(5); same("on again", mic.SourceType, 1); client.stop(); same("stopping gives it back", state(), usual); quiet(t);
  const gone = boot({}, g => { F.classes.get("Photon.Voice.Unity.Recorder")!.strip("RestartRecording"); }, files); gone.frames(40); PRIVATE(gone.g); gone.client.clips.press("vine boom", Date.now()); gone.frames(5); same("a game without it", [gone.client.clips.playing, gone.g.mic.SourceType], [null, 2]); quiet(gone);
  const bad = boot({}, g => { g.restarts.bad = true; }, files); bad.frames(40); PRIVATE(bad.g); bad.client.clips.press("vine boom", Date.now()); bad.frames(5); same("an error gives the mic back", [bad.client.clips.playing, bad.g.mic.SourceType, bad.g.mic.AudioClip], [null, 2, "old"]);
  {
    const l = boot({ clipPower: 2 }, undefined, files), { g, client, ui } = l, mic = g.mic, wait = (ms: number) => l.frames(Math.ceil(ms / 11));
    l.frames(40); PUBLIC(g); l.open(); l.page("item:page.Soundboard"); l.frames(5);
    same("the menu shows Loud", ui.list().filter((i: any) => i.id === "clips.power").map((i: any) => read(i.label)), ["Clip Volume: Loud"]);
    l.poke("item:clip.vine boom"); wait(300);
    same("Loud plays", [mic.SourceType, client.clips.playing], [1, "vine boom"]);
    check("Loud sends one copy and plays your own normal copy", !!mic.AudioClip && !!g.sounds.at(-1) && mic.AudioClip !== g.sounds.at(-1) && mic.AudioClip.n === 24000 && g.sounds.at(-1).n === 24000);
    l.poke("item:clip.vine boom"); l.frames(5); same("Loud stops cleanly", [mic.SourceType, mic.AudioClip === "old", client.clips.playing], [2, true, null]); client.stop(); quiet(l);
  }
}
if (turn()) {
  // The soundboard buttons: Refresh Sounds and Fix Microphone.
  const wave = (n: number, rate = 24000) => { const b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (at: number, x: string) => [...x].forEach((c, i) => { b[at + i] = c.charCodeAt(0); }); w(0, "RIFF"); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.sin(i * 440 * 6.2832 / rate) * 14000, true); return b; };
  let list = "libpaste-sound-0.wav|first\n";
  const wrote = new Map<string, string>(), tone = wave(48000);
  const files: Files = { read: n => n === "libpaste-sounds.txt" ? list : wrote.get(n), write: (n, text) => { wrote.set(n, text); }, bytes: n => n === "libpaste-sound-0.wav" || n === "libpaste-sound-1.wav" ? tone : undefined };
  const t = boot({}, undefined, files), { g, client, ui } = t;
  const usual = () => [g.mic.SourceType, g.mic.AudioClip === "old", g.mic.LoopAudioClip, g.mic.TransmitEnabled];
  t.frames(40); PUBLIC(g); t.open(); t.page("item:page.Soundboard"); t.frames(5);
  const labels = ui.list().map((i: any) => typeof i.label === "function" ? i.label() : i.label);
  check("the soundboard has the refresh button", labels.includes("Refresh Sounds"));
  check("the soundboard has the fix microphone button", labels.includes("Fix Microphone"));
  list = "libpaste-sound-0.wav|one\nlibpaste-sound-1.wav|two\n";
  t.poke("item:clips.refresh"); t.frames(2);
  same("refresh updates the sounds", client.clips.mine.slice(-2).map((m: any) => m.name), ["one", "two"]);
  check("refresh makes no duplicate ids", new Set(client.clips.mine.map((m: any) => m.id)).size === client.clips.mine.length);
  same("refresh writes the command", /^\d+$/.test((wrote.get("libpaste-sounds.cmd") ?? "").trim()), true);
  same("refresh tells what it found", [ui.toast?.text, ui.list().some((i: any) => i.id === "clip.one") && ui.list().some((i: any) => i.id === "clip.two") && !ui.list().some((i: any) => i.id === "clip.first")], ["Found 2 sounds", true]);
  t.poke("item:clips.refresh"); t.frames(2);
  same("refreshing again changes nothing", client.clips.mine.slice(-2).map((m: any) => m.name), ["one", "two"]);
  check("still no duplicates", new Set(client.clips.mine.map((m: any) => m.id)).size === client.clips.mine.length);
  list = "libpaste-sound-0.wav|fresh\n";
  t.poke("item:clips.refresh");
  const beat = (wrote.get("libpaste-sounds.cmd") ?? "").trim();
  wrote.set("libpaste-sounds-status.txt", `${beat} 1\n`); t.frames(2);
  same("the helper answer reloads the list", [client.clips.mine.slice(-1).map((m: any) => m.name), ui.toast?.text], [["fresh"], "Found 1 sound"]);
  list = ""; t.poke("item:clips.refresh"); t.frames(2);
  same("an empty folder leaves the built in sounds", client.clips.mine.length, BUILTIN.length);
  same("and says the folder is empty", ui.toast?.text, "No sounds found in the sounds folder");
  check("the empty folder is logged", F.logs.some(l => l.includes("no sounds found in the sounds folder")));
  list = "libpaste-sound-0.wav|tone\n"; t.poke("item:clips.refresh"); t.frames(2);
  client.clips.press("tone", Date.now());
  for (let i = 0; i < 120 && g.mic.SourceType !== 1; i++) t.frames(1);
  check("the tone plays through the voice", g.mic.SourceType === 1 && client.clips.playing === "tone");
  const clipBefore = g.mic.AudioClip, fixed = g.restarts.n;
  t.poke("item:clips.fixmic"); t.frames(2);
  same("fix microphone during playback keeps the sound", [g.restarts.n - fixed, client.clips.playing, g.mic.SourceType, g.mic.AudioClip === clipBefore, g.mic.LoopAudioClip], [1, "tone", 1, true, false]);
  const again = g.restarts.n;
  t.poke("item:clips.fixmic"); t.poke("item:clips.fixmic"); t.frames(2);
  check("pressing fix microphone again is safe", g.restarts.n - again >= 2 && client.clips.playing === "tone" && g.mic.SourceType === 1);
  t.poke("item:clips.refresh"); t.frames(2);
  same("refresh while playing stops cleanly", [client.clips.playing, usual()], [null, [2, true, true, true]]);
  quiet(t); client.stop();
}
if (turn()) {
  // Fix Microphone keeps the mute and push to talk settings.
  const t = boot({}), { g, client, ui } = t, mic = g.mic, state = () => [mic.SourceType, mic.AudioClip === "old", mic.LoopAudioClip, mic.TransmitEnabled];
  t.frames(40); PRIVATE(g); t.open(); t.page("item:page.Soundboard"); t.frames(5);
  const n = g.restarts.n; t.poke("item:clips.fixmic"); t.frames(2);
  same("fix microphone restarts the recorder", [g.restarts.n - n, state(), ui.toast?.text], [1, [2, true, true, true], "Microphone restarted"]);
  const n2 = g.restarts.n; t.poke("item:clips.fixmic"); t.poke("item:clips.fixmic"); t.frames(2);
  same("repeated fixes stay clean", [g.restarts.n - n2, state()], [2, [2, true, true, true]]);
  mic.TransmitEnabled = false; const n3 = g.restarts.n; t.poke("item:clips.fixmic"); t.frames(2);
  same("fix microphone keeps mute", [g.restarts.n - n3, state(), ui.toast?.text], [1, [2, true, true, false], "Microphone restarted (still muted)"]);
  mic.TransmitEnabled = true;
  check("the microphone fix is logged", F.logs.some(l => l.includes("Microphone restarted")));
  quiet(t); client.stop();
  const bad = boot({}, g => { F.classes.get("Photon.Voice.Unity.Recorder")!.strip("RestartRecording"); });
  bad.frames(40); PRIVATE(bad.g); const badFix = bad.client.clips.fixMicrophone(Date.now()); bad.frames(2);
  same("a broken recorder is told cleanly", [badFix.ok, badFix.message, bad.client.clips.playing, bad.g.mic.SourceType], [false, "This game does not let me restart the microphone", null, 2]);
  check("the failure is logged", F.logs.some(l => l.startsWith("!") && l.includes("does not let me restart the microphone")));
}
if (turn()) {
  // Boards.
  const t = boot({ boards: true, boardText: "HI" }), { g, client } = t, says = () => g.texts.map((x: any) => x.text).join("|"); t.frames(90); same("your words", says(), "LIBPASTE CLIENT V2|HI|HI|5"); g.texts[1].text = "NEW NEWS"; t.frames(90); same("they stay", says(), "LIBPASTE CLIENT V2|HI|HI|5"); same("count", t.world.boardCount(), 3);
  t.open(); t.page("item:page.Boards", "item:boards.text"); same("starts with yours", client.ui.query, "HI"); t.ui.query = "HELLO 67"; t.ui.dirty = true; t.frames(30); t.poke("item:boards.save"); t.frames(90); same("changed", [client.s.boardText, says()], ["HELLO 67", "LIBPASTE CLIENT V2|HELLO 67|HELLO 67|5"]); client.s.boards = false; t.frames(5); same("old ones come back with what is new", says(), "MOTD|NEW NEWS|BE NICE|5"); quiet(t);
}
if (turn()) {
  // Sounds and emojis and tricks.
  for (const p of PACKS) for (const n of ["press", "on", "off"] as const) { const w = synth(p, n); check(`${p} ${n} is fine`, w.length > 1000 && w.every(v => Math.abs(v) <= 1) && Math.max(...w) > 0.2 && Math.abs(w[0]) < 0.05 && Math.abs(w[w.length - 1]) < 0.05); }
  const t = boot({ soundId: 4 }), { g, client } = t; t.frames(40); t.open(); t.page("item:page.Nametags"); const n = g.sounds.length; check("own sound", n > 0); t.poke("item:tags"); t.poke("item:tags"); check("on and off are different", new Set(g.sounds.slice(n)).size === 2, g.sounds.length); quiet(t);
  for (const n of NOTES) { const w = crystal(n); check(`crystal ${n} is fine`, w.length > 3000 && w.every(v => Math.abs(v) <= 0.81) && Math.max(...w.map(Math.abs)) > 0.4 && Math.abs(w[0]) < 0.01 && Math.abs(w[w.length - 1]) < 0.001); }
  {
    const t = boot({ soundId: CRYSTAL, told: true, motion: false }), { client, ui } = t, heard: (string | undefined)[] = [], click = (client as any).world.click.bind((client as any).world); (client as any).world.click = (id: number, side: any, note: any) => { heard.push(note); click(id, side, note); };
    const got = (f: () => void) => { heard.length = 0; f(); return [...heard]; }; t.frames(1600); check("made ahead of time", (client as any).world.speaker.clips.size === NOTES.length, (client as any).world.speaker.clips.size);
    same("opening", got(() => t.open()), ["open"]); same("a group", got(() => t.poke("item:group.Players")), ["into"]); same("a page", got(() => t.poke("item:page.Nametags")), ["into"]); same("on and off", got(() => { t.poke("item:tags"); t.poke("item:tags"); }), client.s.tags ? ["off", "on"] : ["on", "off"]);
    same("star", got(() => { t.poke("star:tags"); t.poke("star:tags"); }), ["star", "unstar"]); same("arrows", got(() => { t.poke("next"); t.poke("prev"); }), ["next", "prev"]); same("back", got(() => t.poke("back")), ["back"]); same("typing", got(() => { t.poke("search"); t.poke("key:T"); t.poke("key:del"); }), ["into", "key", "del"]);
    client.s.sound = false; same("quiet", got(() => t.poke("home")), []); quiet(t);
  }
  { const mine = boot({ soundId: 0, seen: ["3.8"] }), kept = boot({ soundId: 0, seen: ["3.9"] }), other = boot({ soundId: 2, seen: ["3.7"] }); same("new sounds come once", [mine, kept, other].map(t => t.client.s.soundId), [CRYSTAL, 0, 2]); for (const t of [mine, kept, other]) quiet(t); }
  const old = boot({ soundId: 5 }, g => { F.classes.get("UnityEngine.AudioClip")!.strip("Create"); }); old.frames(40); old.open(); old.poke("item:page.Nametags"); same("the game helps out", old.g.sounds.length, 0); quiet(old);
  for (const e of EMOJIS) { same(`${e.id} is square`, [e.dots.length, ...new Set(e.dots.map(r => r.length))], [11, 11]); check("only known colours", e.dots.every(r => /^[.yokwrdbngepvstcf]+$/.test(r))); } same("lucky stays", luckyEmoji("abc").id, luckyEmoji("abc").id);
  same("extra both ways", [extraFor(null, null), readExtra(extraFor("fire", { move: "spin", n: 3 })), readExtra(extraFor(null, { move: "inspect", n: 9 })), readExtra(extraFor("fire", null)), readExtra("<b>|s1"), readExtra("fire|x1"), readExtra(null)], [null, { emoji: "fire", trick: { move: "spin", n: 3 } }, { trick: { move: "inspect", n: 9 } }, { emoji: "fire" }, {}, {}, {}]);
  const k = boot({ knife: true, share: true, emoji: "fire" }), extra = () => k.g.me.Creator.PlayerRef.CustomProperties.get(EXTRA) ?? null, go = (n: number) => { for (let i = 0; i < n; i++) { k.frames(10); k.g.answer(); } }; go(30); same("emoji is told", extra(), "fire|"); k.client.knives.play("spin", Date.now()); go(20); same("trick is told", extra(), "fire|s0"); k.client.knives.play("inspect", Date.now()); go(20); same("next one", extra(), "fire|i1"); k.client.s.share = false; go(10); same("gone", extra(), null); quiet(k);
  const f = boot({}); f.frames(60); const kn = f.client.knives as any, p = (f.client as any).players.find((x: any) => !x.local); f.world.body = () => ({ ...f.world.head()!, size: 1 }) as any; f.world.grasp = () => f.world.hand("left"); let clock = Date.now();
  const show = (trick?: any) => { p.client = { version: "3.3", cape: null, knife: { kind: "flip", skin: "fade", side: "left", grip: 0 }, ...(trick ? { trick } : {}) }; kn.frame(clock += 500, [p], false, null, false); return kn.held.get(`${p.key} left`)?.move ?? null; }; show({ move: "spin", n: 4 }); show({ move: "spin", n: 4 }); same("old tricks do not count", show({ move: "spin", n: 4 }), null); same("new ones do", show({ move: "inspect", n: 5 }), "inspect");
}
if (turn()) {
  // Knives in your hand.
  const t = boot({}), { g, client } = t, all = () => t.layer("LibPasteKnife").filter(l => l.last?.indices), k = client.knives as any, press = (ms: number, side = "right") => { g.poller[`${side}ControllerPrimaryButton`] = true; t.frames(Math.round(ms / 14)); g.poller[`${side}ControllerPrimaryButton`] = false; t.frames(2); }, move = (side = "right") => k.held.get(`me ${side}`)?.move ?? null;
  t.frames(50); same("none at first", all().length, 0); t.open(); t.page("item:page.Knives"); t.poke("item:knife.karambit"); t.frames(3); same("one knife that gets drawn", [all().length, client.s.knife, move()], [1, true, "draw"]); t.frames(60); same("and then it is still", move(), null);
  press(60); same("the menu keeps the button", move(), null); t.poke("item:knife.spin"); same("but the page can play it", move(), "spin"); t.frames(90); same("until it is over", move(), null);
  t.poke("item:knife.look"); same("inspect", move(), "inspect"); quiet(t);
  for (const [i, id] of ["butterfly", "bayonet", "flip", "huntsman", "daggers"].entries()) { t.poke(`item:knife.${id}`); t.frames(3); same(id, [client.s.knifeKind, all().length], [i + 1, id === "daggers" ? (client.menu.visible && !client.s.dock ? 1 : 2) : 1]); for (const m of ["spin", "inspect", "draw"]) { k.play(m, 0); t.frames(4); } }
  t.poke("item:knife.daggers"); t.frames(3); same("pressing it again puts it away", [client.s.knife, all().length], [false, 0]); quiet(t); client.stop(); same("nothing stays", [F.layers.size, F.pictures.size], [0, 0]);
}
if (turn()) {
  const t = boot({ knife: true, knifeKind: 1, wheel: false }), { g, client } = t, k = client.knives as any, move = (side = "right") => k.held.get(`me ${side}`)?.move ?? null, hold = (v: boolean, side = "right") => { g.poller[`${side}ControllerPrimaryButton`] = v; }; t.frames(80); same("ready", move(), null);
  hold(true); t.frames(4); hold(false); t.frames(2); same("a tap is the trick", move(), "spin"); t.frames(120); hold(true); t.frames(40); same("holding looks at it", move(), "inspect"); hold(false); t.frames(3); same("letting go changes nothing", move(), "inspect");
  t.frames(300); same("over", move(), null); hold(true, "left"); t.frames(4); hold(false, "left"); t.frames(2); same("the other hand does nothing", move(), null); client.s.knifeHand = 1; t.frames(3); same("other hand", [move("right"), k.held.has("me left"), k.held.size], [null, true, 1]); t.frames(60);
  client.s.wheel = true; client.s.rightHand = false; hold(true, "left"); t.frames(60); same("the wheel keeps the hold", move("left"), null); hold(false, "left"); t.frames(3); same("without a trick after", move("left"), null); quiet(t);
}
if (turn("fist")) {
  // How a knife sits in a hand. Everything here is only math.
  const rnd = (() => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647 * 2 - 1; })(), some = (): Quat => { const q = [rnd(), rnd(), rnd(), rnd()], n = Math.hypot(...q); return q.map(v => v / n) as Quat; }, near = (a: V3, b: V3, e = 1e-6) => length(sub(a, b)) < e;
  let bad = 0; for (let i = 0; i < 300; i++) { const q = some(), r = facing(rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0])); if (Math.abs(q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3]) < 1 - 1e-9) bad++; } same("facing", bad, 0);
  check("euler like the game", near(rotate(euler([0, 90, 0]), [0, 0, 1]), [1, 0, 0]) && near(rotate(euler([90, 0, 0]), [0, 0, 1]), [0, -1, 0]) && near(rotate(euler([30, 40, 50]), [1, 2, 3]), rotate(qmul(qmul(euler([0, 40, 0]), euler([30, 0, 0])), euler([0, 0, 50])), [1, 2, 3])));
  const R = Fist.of(SPARE.right)!, L = Fist.of(SPARE.left)!; check("both hands", R && L && Math.abs(R.half - L.half) < 1e-9 && Math.abs(R.fit - 1) < 0.01, [R?.half, R?.fit]);
  for (const f of [R, L]) for (let i = 0; i < 40; i++) { const p = { pos: [rnd(), rnd(), rnd()] as V3, rot: some() }, q = f.back(f.place(p.pos, p.rot)); bad += near(p.pos, q.pos, 1e-9) && near(rotate(p.rot, [1, 2, 3]), rotate(q.rot, [1, 2, 3]), 1e-9) ? 0 : 1; } same("there and back", bad, 0);
  { const h = { rot: some(), at: [0.01, 0.02, 0.03] as V3 }, r = R.place(h.at, h.rot), l = L.place(h.at, h.rot), m = (v: V3): V3 => [-v[0], v[1], v[2]]; check("the left hand is a mirror", near(l.pos, m(r.pos), 1e-9) && near(rotate(l.rot, [1, 0, 0]), m(rotate(r.rot, [1, 0, 0])), 1e-9) && near(rotate(l.rot, [0, 1, 0]), m(rotate(r.rot, [0, 1, 0])), 1e-9)); }
  { const a = R.finger("index", HELD), b = R.finger("middle", HELD); check("the middle sits between the fingers", Math.abs(a[1][1] + b[1][1]) < 1e-6 && a[0][1] > 0 && R.finger("index", 0)[3][2] > 0.05 && a[2][0] < a[0][0], [a, b]); }
  same("no hand", [Fist.of({ ...SPARE.right, middle: SPARE.right.index }), Fist.of({ ...SPARE.right, index: { ...SPARE.right.index, closed: SPARE.right.index.open }, middle: { ...SPARE.right.middle, closed: SPARE.right.middle.open } })], [null, null]);
  // Every trick starts and ends in the hand and never jumps and never leaves it.
  // How far the closest bit of the knife is from the bones of the hand.
  const gapTo = (p: V3, a: V3, b: V3) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))); return length(sub(p, add(a, times3(d, t)))); };
  const nearest = (k: number, s: { rot: Quat; at: V3; fingers: V3 }) => {
    let d = 9; const ends = KNIVES[k].pair ? [[0, -46], [0, 46]] : [[-88, 0], [KNIVES[k].guard + 30, 0]], bones: [V3, V3][] = [];
    for (const [i, n] of (["index", "middle"] as const).entries()) { const f = R.finger(n, s.fingers[i]); for (let j = 0; j < 3; j++) bones.push([f[j], f[j + 1]]); const w = add(f[0], [0, 0, -0.05]); bones.push([w, f[0]]); }
    for (let i = 0; i <= 16; i++) { const u = i / 16, p = add(s.at, rotate(s.rot, [(ends[0][0] + (ends[1][0] - ends[0][0]) * u) / 1000, (ends[0][1] + (ends[1][1] - ends[0][1]) * u) / 1000, 0])); for (const [a, b] of bones) d = Math.min(d, gapTo(p, a, b)); }
    return d;
  };
  for (let k = 0; k < KNIVES.length; k++) for (const grip of [0, 1, 2]) {
    const rest = stay(k, grip, R, 1, null, 0, 0); check(`${KNIVES[k].id} ${grip} sits in the fist`, nearest(k, rest) < 0.012 && Math.min(...rest.fingers) > 0.8, nearest(k, rest));
    for (const [move, n] of [["draw", 0], ["inspect", 0], ["spin", 0], ["spin", 1]] as const) {
      const ms = lasts(k, move, n), steps = Math.ceil(ms / 11); let last = stay(k, grip, R, 1, move, n, 0), far = 0, away = 0, jump = 0, turned = 0, weird = 0, off = 0;
      if (move !== "draw") check(`${KNIVES[k].id} ${move}${n} starts in the hand`, near(last.at, rest.at, 0.002) && near(rotate(last.rot, [1, 0, 0]), rotate(rest.rot, [1, 0, 0]), 0.03), [last.at, rest.at]);
      for (let i = 1; i <= steps; i++) {
        const s = stay(k, grip, R, 1, move, n, Math.min(1, i / steps)); far = Math.max(far, nearest(k, s)); if (nearest(k, s) > 0.034) away++;
        jump = Math.max(jump, length(sub(s.at, last.at))); turned = Math.max(turned, length(sub(rotate(s.rot, [1, 0, 0]), rotate(last.rot, [1, 0, 0]))), ...s.fold.map((v, j) => Math.abs(v - last.fold[j]) * 3));
        if (![...s.at, ...s.rot, ...s.fold, ...s.fingers, s.size].every(Number.isFinite) || s.fingers.some(v => v < -0.001 || v > 1.001) || Math.abs(Math.hypot(...s.rot) - 1) > 1e-6) weird++;
        // The ring never leaves the finger.
        if (KNIVES[k].rings && k === 0 && grip !== 1 && move !== "draw") { const f = R.finger("index", s.fingers[0]), mid = times3(add(f[1], f[2]), 0.5), ring = add(s.at, rotate(s.rot, times3([...KNIVES[k].rings![0].at, 0] as V3, 0.001))), d = sub(ring, mid); off = Math.max(off, length(d)); }
        last = s;
      }
      const toss = throws(k, grip, n) && move === "spin"; same(`${KNIVES[k].id} ${grip} ${move}${n} has good numbers`, weird, 0);
      check(`${KNIVES[k].id} ${grip} ${move}${n} stays with the hand`, far < (toss ? 0.17 : 0.034), [far, away]); check(`${KNIVES[k].id} ${grip} ${move}${n} is smooth`, jump < 0.045 && turned < 0.62, [jump, turned]); check("ring", off < 1e-6, off);
      check(`${KNIVES[k].id} ${grip} ${move}${n} ends in the hand`, near(last.at, rest.at, 0.003) && near(rotate(last.rot, [1, 0, 0]), rotate(rest.rot, [1, 0, 0]), 0.05) && last.fold.every(v => Math.abs(v) < 0.01) && near(last.fingers, rest.fingers, 0.06) && last.size === 1, [last, rest]);
    }
  }
  // Bigger hands get bigger knives.
  const grow = (k: number) => { const f = (x: any) => ({ ...x, start: times3(x.start, k), steps: x.steps.map((s: V3) => times3(s, k)) }); return Fist.of({ index: f(SPARE.right.index), middle: f(SPARE.right.middle), thumb: null })!; }; check("fits", Math.abs(grow(1.3).fit - 1.3) < 0.02 && grow(3).fit === 1.6 && grow(0.5).fit === 0.85, [grow(1.3).fit]);
  // Your own place for it.
  for (let i = 0; i < 200; i++) { const rest = stay(i % 6, i % 3, R, 1, null, 0, 0), want = [rnd() * 100, rnd() * 100, rnd() * 100, rnd() * 90, rnd() * 90, rnd() * 90].map(Math.round), got = fixFor(rest, moved(rest, want)); if (!got || got.some((v, j) => Math.abs(v - want[j]) > 1)) { bad++; } } same("a place can be read back", bad, 0);
  { const rest = stay(0, 0, R, 1, null, 0, 0); same("the same place is nothing", fixFor(rest, rest), [0, 0, 0, 0, 0, 0]); same("too far", fixFor(rest, { rot: rest.rot, at: [0.6, 0, 0] }), null); same("nothing moves nothing", moved(rest, null) === rest, true); }
  same("place both ways", [readPlace(placeFor([1, -2, 3, 0, -180, 90])), placeFor(null)], [[1, -2, 3, 0, -180, 90], null]); same("broken places", ["", "1,2,3", "1,2,3,4,5,6,7", "300,0,0,0,0,0", "0,0,0,181,0,0", "a,b,c,d,e,f", "1.5,0,0,0,0,0", null].map(readPlace), Array(8).fill(null)); check("only whole numbers", !isFix([0.5, 0, 0, 0, 0, 0]) && !isFix("x"));
}
if (turn("palms")) {
  // The knife sits between the real fingers and the fingers go around it.
  const t = boot({ knife: true, knifeKind: 2, wheel: false, haptics: false }), { g, client, world } = t, go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } }, blade = () => t.layer("LibPasteKnife")[0], bone = (rig: any, name: string, i: number) => rig[name][`fingerBone${i}`];
  const hollow = (rig: any, side: string) => { const all = ["Index", "Middle"].map(f => [1, 2, 3].map(i => bone(rig, side + f, i).pos as V3)); return all.map(b => times3(add(add(b[0], b[1]), b[2]), 1 / 3)); }, line = (l: any, p: V3) => { const back = conj(l.tf.rotation), q = times3(rotate(back, sub(p, l.tf.position)), 1 / l.tf.obj.size); return Math.hypot(q[1], q[2]) * l.tf.obj.size; };
  g.hand.right.pos = [0.3, 1.1, 0.4]; g.me.rightHand.rigTarget.pos = [0.32, 1.05, 0.36]; g.me.rightHand.rigTarget.rot = euler([20, -35, 60]); go(80); quiet(t); check("found the fingers", F.logs.some(l => /^right fingers are \d+ mm long/.test(l)), F.logs.slice(-6));
  check("between the fingers", hollow(g.me, "right").every(p => line(blade(), p) < 0.0155), hollow(g.me, "right").map(p => line(blade(), p))); check("not where the controller is", length(sub(blade().tf.position, g.hand.right.pos)) > 0.02);
  const bent = (rig: any, name: string) => { const b = bone(rig, name, 2), end = euler(rig[name].closedAngle2), start = euler(rig[name].startingAngle2), d = (a: Quat, c: Quat) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, v, i) => s + v * c[i], 0)))); return d(b.turned, start) / d(end, start); };
  check("the fingers are closed", ["rightIndex", "rightMiddle"].every(n => bent(g.me, n) > 0.85) && bent(g.me, "rightThumb") > 0.7 && bent(g.me, "leftIndex") < 0.02, ["rightIndex", "rightMiddle", "rightThumb", "leftIndex"].map(n => bent(g.me, n)));
  // Buttons of the game still get pressed with a finger that points.
  const wait = () => { const e = client.s; e.knife = false; go(60); const p = [...g.tip.right.pos] as V3; e.knife = true; go(60); return p; }, open = wait(); check("the button finger stays where it was", length(sub(g.tip.right.pos, open)) < 0.002 && length(sub(world.finger("right"), open)) < 0.002, [g.tip.right.pos, open]);
  const really = add(bone(g.me, "rightIndex", 3).pos, [0, 0, 0]); check("while the finger that you see is closed", length(sub(really, open)) > 0.03); g.me.rightIndex.calcT = 1; go(60); check("and it still bends with the trigger", length(sub(g.tip.right.pos, open)) > 0.03); g.me.rightIndex.calcT = 0;
  // It moves along and keeps its size with a small gorilla.
  const at = () => { const back = conj(g.me.rightHand.rigTarget.rot); return rotate(back, sub(blade().tf.position, g.me.rightHand.rigTarget.pos)); }, before = at(), size = blade().tf.obj.size; g.me.rightHand.rigTarget.pos = [1, 2, 3]; g.me.rightHand.rigTarget.rot = euler([-50, 120, 10]); go(3); check("moves along", length(sub(at(), before)) < 1e-6, [at(), before]);
  g.hand.right.pos = [1, 2, 3.1]; g.me.rightHand.rigTarget.size = 0.5; g.me.scaleFactor = 0.5; go(3); check("small", Math.abs(blade().tf.obj.size - size / 2) < 1e-6 && length(sub(at(), times3(before, 0.5))) < 1e-6, [at(), before]); check("small finger button", length(sub(world.finger("right"), g.tip.right.pos)) < 1e-6); g.me.rightHand.rigTarget.size = 1; g.me.scaleFactor = 1; go(3);
  // Every knife in both hands.
  for (const side of [0, 1]) for (let k = 0; k < 6; k++) { client.s.knifeHand = side; client.s.knifeKind = k; go(90); const rig = g.me, name = side ? "left" : "right"; if (k !== 5) check(`${KNIVES[k].id} ${name}`, k === 0 ? line(blade(), hollow(rig, name)[1]) < 0.03 : hollow(rig, name).every(p => line(blade(), p) < 0.0155), hollow(rig, name).map(p => line(blade(), p))); else same("both hands", t.layer("LibPasteKnife").length, 2); check("closed", bent(rig, `${name}Middle`) > 0.85, [side, k]); }
  client.s.knifeKind = 1; client.s.knifeHand = 0; go(60); for (const n of [0, 1, 2, 3]) { client.knives.play("spin", Date.now()); let open = 1; for (let i = 0; i < 110; i++) { go(1); open = Math.min(open, bent(g.me, "rightMiddle")); } check(`the fingers move with trick ${n}`, open < 0.5 && bent(g.me, "rightMiddle") > 0.85, open); }
  t.open(); go(40); check("points at the menu", bent(g.me, "rightIndex") < 0.1 && bent(g.me, "rightMiddle") > 0.85, bent(g.me, "rightIndex")); t.open(); go(40);
  client.s.knife = false; go(60); check("normal hands", ["Index", "Middle", "Thumb"].every(n => bent(g.me, `right${n}`) < 0.02)); same("no knife", t.layer("LibPasteKnife").length, 0); quiet(t);
  // Someone else.
  const them = g.rigs[1], list = () => (client as any).players, p = list().find((x: any) => x.name === "SANDELS"), pinned = F.pins; go(5); const tell = (v: string | null) => { const all = them.Creator.PlayerRef.CustomProperties; if (v) all.set(TAG, v); else all.delete(TAG); }; tell(tagFor("3.13", null, { kind: "huntsman", skin: "fade", side: "left", grip: 0 })); go(300);
  check("in the hand of someone else", blade() && hollow(them, "left").every(q => line(blade(), q) < 0.0155) && bent(them, "leftMiddle") > 0.85, blade() && hollow(them, "left").map(q => line(blade(), q)));
  tell(null); go(200); check("they get their fingers back", t.layer("LibPasteKnife").length === 0 && bent(them, "leftMiddle") < 0.02, bent(them, "leftMiddle")); tell(tagFor("3.13", null, { kind: "huntsman", skin: "fade", side: "left", grip: 0 })); go(300); check("and once more", bent(them, "leftMiddle") > 0.85); const others = g.rigs.filter((r: any) => r !== them); g.active(others); go(160); check("also when they leave", bent(them, "leftMiddle") < 0.02 && t.layer("LibPasteKnife").length === 0, bent(them, "leftMiddle")); quiet(t);
  // Nothing piles up when people come and go.
  const cycle = () => { g.active(g.rigs); go(200); g.active(others); go(200); return F.pins; }; tell(tagFor("3.13", null, { kind: "daggers", skin: "gold", side: "left", grip: 0 })); const one = cycle(), many = [cycle(), cycle(), cycle()]; same("nothing stays pinned", many, [one, one, one]);
  client.s.knife = true; go(60); client.stop(); check("stop gives the hand back", (() => { for (let i = 0; i < 60; i++) g.flex(); return bent(g.me, "rightMiddle") < 0.02; })());
  // A game without these bones.
  for (const [what, name] of [["bones", "fingerBone2"], ["angles", "closedAngle1"]]) { const o = boot({ knife: true }, () => { for (const n of ["Index", "Middle"]) F.classes.get(`VRMap${n}`)!.strip(name); }); for (let i = 0; i < 80; i++) { o.g.flex(); o.frames(1); } check(`without ${what} it still shows up close to the hand`, o.layer("LibPasteKnife").length === 1 && length(sub(o.layer("LibPasteKnife")[0].tf.position, o.g.hand.right.pos)) < 0.2 && F.logs.filter(l => l.startsWith("!")).length === 1, F.logs.filter(l => l.startsWith("!"))); }
}
if (turn("place")) {
  // The other hand can move the knife somewhere else and everybody sees it there.
  const t = boot({ knife: true, knifeKind: 3, share: true, wheel: false }), { g, client } = t, k = client.knives, go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); if (i % 10 === 9) g.answer(); } }, blade = () => t.layer("LibPasteKnife")[0], note = () => g.me.Creator.PlayerRef.CustomProperties.get(PLACE) ?? null, seen = () => ({ at: rotate(conj(g.me.rightHand.rigTarget.rot), sub(blade().tf.position, g.me.rightHand.rigTarget.pos)), way: rotate(qmul(conj(g.me.rightHand.rigTarget.rot), blade().tf.rotation), [1, 0, 0]) });
  go(300); const first = seen(); same("nothing at first", [client.s.knifeFix, note(), k.moving], [[], null, false]); t.open(); t.page("item:page.Knives"); t.poke("item:knife.move"); same("on", k.moving, true); t.open(); go(20);
  const left = g.hand.left; left.pos = add(blade().tf.position, [0.7, 0, 0]); left.rot = euler([10, 20, 30]); g.poller.leftControllerGripFloat = 1; go(5); check("too far away", length(sub(seen().at, first.at)) < 1e-6); g.poller.leftControllerGripFloat = 0; go(2); left.pos = add(blade().tf.position, [0.05, 0.02, 0]); go(2); g.poller.leftControllerGripFloat = 1; go(2);
  check("grabbing it does not move it", length(sub(seen().at, first.at)) < 0.001, [seen().at, first.at]); const rel = () => rotate(conj(left.rot), sub(blade().tf.position, left.pos)), was = rel(); for (let i = 0; i < 30; i++) { left.pos = add(left.pos, [0.001, 0.0015, -0.001]); left.rot = qmul(left.rot, euler([1, 0.5, 0])); go(1); } go(1); check("it follows the hand", length(sub(rel(), was)) < 0.0015, [rel(), was]);
  g.poller.leftControllerGripFloat = 0; go(5); const put = seen(); left.pos = [5, 5, 5]; go(30); check("it stays there", length(sub(seen().at, put.at)) < 1e-6 && length(sub(put.at, first.at)) > 0.02); same("saved", [client.s.knifeFix.length, client.s.knifeFix[0].startsWith("flip ")], [1, true]); go(300); same("everyone gets to know", note(), client.s.knifeFix[0].slice(5));
  client.s.knifeKind = 4; go(300); same("only that knife", [k.fix, note()], [null, null]); client.s.knifeKind = 3; go(60); check("and back", length(sub(seen().at, put.at)) < 1e-6);
  k.play("spin", Date.now()); go(130); check("after a trick too", length(sub(seen().at, put.at)) < 1e-6); t.open(); t.poke("item:knife.move"); same("off", k.moving, false); t.poke("item:knife.reset"); go(20); same("back in the hand", client.s.knifeFix, []); check("where it was", length(sub(seen().at, first.at)) < 1e-6, [seen(), first]); t.open(); quiet(t);
  // Someone else moved theirs.
  const p = (client as any).players.find((x: any) => x.name === "SANDELS"), rig = g.rigs[1]; rig.Creator.PlayerRef.CustomProperties.set(TAG, tagFor("3.13", null, { kind: "bayonet", skin: "fade", side: "left", grip: 1 })); client.s.knife = false; go(300); const spot = () => blade()?.tf.position; const normal = spot(); check("they have one", normal); rig.Creator.PlayerRef.CustomProperties.set(PLACE, "50,0,0,0,0,0"); go(300); check("their place", Math.abs(length(sub(spot(), normal)) - 0.05) < 1e-6, [spot(), normal]); same("read", p.client.knife.fix, [50, 0, 0, 0, 0, 0]); quiet(t); client.stop();
}
if (turn("steel")) {
  // Sounds and the light behind the blade.
  for (const n of STEEL) { const d = steel(n), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); check(`${n} is a clean sound`, d.length > 2000 && d.length < STEEL_RATE * 0.7 && d.every(v => Number.isFinite(v)) && top > 0.5 && top <= 0.9 + 1e-6 && Math.abs(d[0]) < 0.02 && Math.abs(d[d.length - 1]) < 0.02 && Math.abs(d.reduce((a, b) => a + b, 0) / d.length) < 0.02, [d.length, top, d[0], d[d.length - 1]]); check(`${n} is always the same`, steel(n).every((v, i) => v === d[i])); }
  for (let k = 0; k < 6; k++) for (const grip of [0, 1, 2]) for (const move of ["draw", "spin", "inspect"] as const) for (const n of [0, 1]) { const c = cues(k, grip, move, n); check(`${KNIVES[k].id} ${grip} ${move}${n} has its sounds in order`, c.length > 1 && c.every(([at, what, loud], i) => at > 0 && at < 1 && (!i || at > c[i - 1][0]) && STEEL.includes(what) && loud > 0 && loud <= 1), c); }
  const t = boot({ knife: true, knifeKind: 1, wheel: false, haptics: true }), { g, client, world } = t, k = client.knives, go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } }, buzz: string[] = []; world.buzz = side => { buzz.push(side); };
  const heard = () => { const clips = [...(world as any).speaker.clips].map(([id, c]: any) => [id, c.clip]), out = g.sounds.splice(0).map((c: any) => clips.find(([, x]) => x === c)?.[0]).filter((id: any) => id?.startsWith("knife ")).map((id: string) => id.slice(6)); return out; }, names = (...a: Parameters<typeof cues>) => cues(...a).map(c => c[1]);
  // The thumb looks up so a knife can fly.
  { let best = -2, rot = g.me.rightHand.rigTarget.rot; for (let x = -180; x < 180; x += 30) for (let z = -90; z <= 90; z += 30) { const q = euler([x, 0, z]); g.me.rightHand.rigTarget.rot = q; go(1); const u = (k as any).held.get("me right")?.up[1] ?? -3; if (u > best) { best = u; rot = q; } } g.me.rightHand.rigTarget.rot = rot; check("a hand with the thumb up", best > 0.85, best); client.s.knife = false; go(5); client.s.knife = true; heard(); }
  go(120); same("drawn", heard(), names(1, 0, "draw", 0)); same("all of them are ready", [...(world as any).speaker.clips.keys()].filter((id: string) => id.startsWith("knife ")).length, STEEL.length);
  const light = () => t.layer("LibPasteSwish")[0], knife = () => t.layer("LibPasteKnife")[0], put = (l: any, v: ArrayLike<number>, i: number): V3 => add(l.tf.position, rotate(l.tf.rotation, times3([v[i], v[i + 1], v[i + 2]], l.tf.obj.size)));
  // The bright end of the light always sits on the tip of the blade.
  const off = () => { const l = light(), b = knife(), tip = put(l, l.last!.verts, 6); let best = 9; for (let i = 0; i < b.last!.count; i++) best = Math.min(best, length(sub(put(b, b.last!.verts, i * 3), tip))); return best; };
  for (let kind = 0; kind < 6; kind++) for (const n of [0, 1]) {
    client.s.knifeKind = kind; go(80); heard(); buzz.length = 0; check(`${KNIVES[kind].id} rests without light`, !light()); k.trick = { move: "spin", n: n + 1 }; k.play("spin", Date.now()); k.trick!.n = n; for (const h of (k as any).held.values()) (k as any).start(h, "spin", n, Date.now(), 0);
    let lit = 0, far = 0, bright = 0; for (let i = 0; i < 130; i++) { go(1); if (light()) { lit++; far = Math.max(far, off()); const c = light().last!.colors; for (let j = 3; j < 180; j += 4) bright = Math.max(bright, c[j]); } }
    check(`${KNIVES[kind].id} trick ${n} leaves light at its tip`, lit > 8 && far < 0.002 && bright > 0.2 && bright <= 0.62 + 1e-6 && !light(), [lit, far, bright]); same(`${KNIVES[kind].id} trick ${n} sounds right`, heard(), names(kind, 0, "spin", n)); check(`${KNIVES[kind].id} trick ${n} can be felt`, buzz.length === names(kind, 0, "spin", n).filter(s => s !== "swish").length * (kind === 5 ? 2 : 1), buzz);
  }
  client.s.knifeKind = 2; go(80); heard(); for (let i = 0; i < 40; i++) { g.me.rightHand.rigTarget.pos = add(g.me.rightHand.rigTarget.pos, [0.12, 0, 0.05]); go(1); check("running leaves nothing", !light()); }
  k.play("inspect", Date.now()); for (let i = 0; i < 60; i++) { go(1); check("looking at it leaves nothing", !light()); } go(260); heard();
  // Another trick starts over and nothing plays twice.
  k.trick = { move: "spin", n: 9 }; k.play("spin", Date.now()); go(12); const cut = heard(); k.trick = { move: "spin", n: 9 }; k.play("spin", Date.now()); go(130); same("a new trick starts over", [cut.length < 4, heard()], [true, names(2, 0, "spin", 0)]);
  client.s.knifeSound = false; k.trick = { move: "spin", n: 9 }; k.play("spin", Date.now()); go(130); same("quiet", heard(), []); client.s.knifeSound = true; client.s.knifeTrail = false; k.play("spin", Date.now()); for (let i = 0; i < 90; i++) { go(1); check("no light", !light()); } client.s.knifeTrail = true; go(60); heard();
  { client.s.haptics = false; buzz.length = 0; k.play("spin", Date.now()); go(130); same("no buzz", buzz.length, 0); client.s.haptics = true; }
  // Another skin does not make noise.
  heard(); client.s.knifeSkin = 3; go(60); same("a new skin is quiet", heard(), []);
  // A knife that rests only gets drawn again when somebody could see a difference.
  const drawn = (f: (i: number) => void) => { const b = knife(), from = b.uploads; for (let i = 0; i < 100; i++) { f(i); go(1); } return knife() === b ? b.uploads - from : -1; }, rig = g.me.rightHand.rigTarget; go(60);
  same("resting", drawn(() => {}), 0); const slow = drawn(() => { rig.rot = qmul(rig.rot, euler([0, 0.2, 0])); }); check("turning slowly", slow > 15 && slow < 45, slow); const fast = drawn(() => { rig.rot = qmul(rig.rot, euler([0, 2, 0])); }); same("turning fast", fast, 100); same("walking next to it", drawn(() => { rig.pos = add(rig.pos, [0, 0, 0.0001]); }) < 20, true);
  client.s.knifeSkin = 0; go(80); same("the skin of the menu rests too", drawn(() => {}), 0); check("until the color changes", drawn(i => { if (i === 10) client.s.theme = "Ocean"; }) > 0);
  // The tricks of others look the same but you do not hear them.
  client.s.knife = false; go(30); heard(); const them = g.rigs[1], all = them.Creator.PlayerRef.CustomProperties, tell = (n: number) => { all.set(TAG, tagFor("3.13", null, { kind: "huntsman", skin: "fade", side: "left", grip: 0 })); all.set(EXTRA, extraFor(null, { move: "spin", n })); }; tell(0); go(300); check("they hold one", !!knife()); tell(1); let lit = 0; for (let i = 0; i < 260; i++) { go(1); if (light()) lit++; } check("their light", lit > 8, lit); same("their knife is quiet", heard(), []);
  quiet(t); client.stop(); same("nothing is left", ["LibPasteKnife", "LibPasteShine", "LibPasteSwish"].map(n => t.layer(n).length), [0, 0, 0]);
}
if (turn()) {
  // Shared with other people.
  const knife = { kind: "karambit", skin: "fade", side: "left" as const, grip: 2 };
  for (const cape of ["bread", null]) same("tag both ways", readTag(tagFor("3.13", cape, knife)), { version: "3.13", cape, knife }); same("no knife stays short", [tagFor("3.13", "bread"), tagFor("3.13", null)], ["3.13|bread", "3.13"]);
  same("broken ones", ["3.13||karambit-fade-x0", "3.13||karambit-fade-l3", "3.13|bread|x", "3.13||<b>-fade-l0", "3.13||a-b-l0|z", "3.13|a|b|karambit-fade-l0"].map(readTag), [null, null, null, null, null, null]);
  const t = boot({ knife: true, share: true }), { g, client } = t, tag = () => g.me.Creator.PlayerRef.CustomProperties.get(TAG) ?? null; for (let i = 0; i < 30; i++) { t.frames(10); g.answer(); } same("yours is told", tag(), "3.13||karambit-libpaste-r0"); quiet(t);
  const f = boot({}); f.frames(60); let clock = Date.now(); const k = f.client.knives as any, someone = (kind: string, skin = "fade") => { const p = (f.client as any).players.find((x: any) => !x.local); p.client = { version: "3.3", cape: null, knife: { ...knife, kind, skin } }; f.world.body = () => ({ ...f.world.head()!, size: 1 }) as any; f.world.grasp = () => f.world.hand("left"); k.frame(clock += 20, [p], false, null, false); return k.held.size; };
  same("others", [someone("karambit"), someone("daggers"), someone("sword"), someone("karambit", "gone")], [1, 2, 0, 0]); f.client.s.knifeOthers = false; same("off", someone("karambit"), 0);
}
if (turn()) {
  // The hand of someone else turns the same way as yours would.
  const t = boot({ tags: true }), { g, world } = t; t.frames(40); const key = (t.client as any).players.find((p: any) => !p.local).key, q = (a: number, axis: number): Quat => { const r: Quat = [0, 0, 0, Math.cos(a / 2)]; r[axis] = Math.sin(a / 2); return r; }, off: V3 = [0.02, 0.05, -0.04], tilt = q(1.1, 0);
  const mine = g.me.rightHand.rigTarget, put = () => { const h = world.hand("right"); mine.rot = qmul(h.rot, tilt); mine.pos = add(h.pos, rotate(h.rot, off)); };
  put(); same("not before it is known", world.grasp(key, "right"), null); for (let i = 0; i < 70; i++) { put(); world.grasp(key, "right"); }
  const rig = g.rigs.find((r: any) => r !== g.me && world.arms(key) && length(sub(r.rightHand.rigTarget.pos, world.arms(key)![1])) < 1e-4), want = { pos: [3, 1, 2] as V3, rot: qmul(q(0.7, 1), q(0.3, 2)) }; rig.rightHand.rigTarget.rot = qmul(want.rot, tilt); rig.rightHand.rigTarget.pos = add(want.pos, rotate(want.rot, off));
  const got = world.grasp(key, "right")!; check("place", length(sub(got.pos, want.pos)) < 0.002, got.pos); check("turn", Math.abs(got.rot.reduce((n, v, i) => n + v * want.rot[i], 0)) > 0.9999, [got.rot, want.rot]); same("nobody", world.grasp("nope", "left"), null); quiet(t);
}
if (turn()) {
  // Chess and Tic Tac Toe.
  const count = (p: Position, d: number): number => legal(p).reduce((n, m) => n + (d === 1 ? 1 : count(chess.play(p, pack(m.from, m.to))!, d - 1)), 0), sq = (n: string) => "abcdefgh".indexOf(n[0]) + (+n[1] - 1) * 8;
  const run = (text: string) => { const m = new Match("c", 0); for (const w of text.split(" ")) if (!m.play(pack(sq(w.slice(0, 2)), sq(w.slice(2))))) return `no ${w}`; return m; }, end = (text: string) => { const m = run(text); return typeof m === "string" ? m : m.over; };
  same("chess moves", [1, 2, 3].map(d => count(chess.start(), d)), [20, 400, 8902]);
  same("fools mate", end("f2f3 e7e5 g2g4 d8h4"), { winner: 1, why: "CHECKMATE" }); same("same position", end("g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8"), { winner: null, why: "SAME 3 TIMES" }); same("stalemate", end("e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6"), { winner: null, why: "STALEMATE" });
  same("en passant only right away", [typeof run("e2e4 a7a6 e4e5 d7d5 e5d6"), run("e2e4 a7a6 e4e5 d7d5 a2a3 a6a5 e5d6")], ["object", "no e5d6"]); same("castling", [typeof run("e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1 e8g8"), run("e2e4 e7e5 e1e2 a7a6 e2e1 a6a5 g1f3 b7b6 f1d3 b6b5 e1g1")], ["object", "no e1g1"]); same("nobody walks into check", run("e2e4 f7f6 a2a3 g7g5 d1h5 a7a6"), "no a7a6");
  const q = run("a2a4 b7b5 a4b5 a7a6 b5a6 h7h6 a6a7 h6h5 a7b8") as Match; same("a pawn becomes a queen", [q.pos.board[sq("b8")], q.count], [5, 9]);
  const host = { kind: "c" as const, no: 42, pos: [-12.34, 0.5, 200.01] as V3, yaw: 359, size: 2, guest: 7, moves: q.moves }, guest = { kind: "t" as const, no: 3, host: 12, moves: "048" }; same("notes both ways", [readHost(hostNote(host)), readGuest(guestNote(guest)), readHost(guestNote(guest)), readGuest(hostNote(host))], [host, guest, null, null]);
  for (const junk of ["", "h", "h|c|1|1,2,3,4,9|0|", "h|x|1|1,2,3,4,1|0|", "h|c|1|1,2,3,4,1|0|<b>", "h|c|1|1e9,2,3,4,1|0|", "h|c|1|1,2,3,4,1|0|" + "A".repeat(601), "g|c|1|x|", null]) same("junk", [readHost(junk as string), readGuest(junk as string)], [null, null]); same("fake moves", [new Match("c", 1).follow("AAAA"), new Match("c", 1).follow("M"), new Match("t", 1).follow("00"), new Match("t", 1).follow("0x")], [false, false, false, false]);
  for (const level of [0, 1, 2]) { const m = new Match("t", 0); while (!m.over) { const g = m.rules.think(m.pos, level); let r = g.next(); while (!r.done) r = g.next(); check("bot move is allowed", m.play(r.value)); } }

  // Two people in one room who only see what the other one tells.
  F.layers.clear(); F.forget(); const notes = new Map<string, string | null>(), said: Record<string, string[]> = { a: [], b: [] };
  const person = (me: string, foe: string, n: number) => {
    const hands = { left: { ball: [0, 5, 0] as V3, grip: 0, trigger: 0, pose: { pos: [0, 1, 0] as V3, rot: [0, 0, 0, 1] as Quat } }, right: { ball: [0, 5, 0] as V3, grip: 0, trigger: 0, pose: { pos: [0, 1, 0] as V3, rot: lookAlong([0, -1, 1]) } } }, floor = { bump: 0 };
    const world: any = { head: () => ({ pos: [0, 1.5, 0], rot: [0, 0, 0, 1] }), scale: () => 1, hand: (s: Side) => hands[s].pose, ball: (s: Side) => hands[s].ball, squeeze: (s: Side) => hands[s], buzz() {}, click() {}, room: () => ({ code: "X" }), actor: (k: string) => (k === "me" ? n : 3 - n), note: (_k: string, name: string) => (name === GAME ? notes.get(foe) ?? null : null), wall: (from: V3, d: V3, far: number) => { const y = from[2] > 1.2 ? floor.bump : 0, t = d[1] < 0 ? (y - from[1]) / d[1] : far; return Math.min(far, t); } };
    const s = parse("{}"), games = new Games(s, world, t => said[me].push(t), () => true), players: any[] = [{ key: foe, name: foe.toUpperCase(), local: false }];
    return { games, hands, s, floor, room: "X" as string | null, tick() { games.frame(time, players, this.room, false); const t = games.note(); notes.set(me, t); }, get m() { return games.mine!; } };
  };
  type Side = "left" | "right"; const a = person("a", "b", 1), b = person("b", "a", 2), go = (n = 40) => { for (let i = 0; i < n; i++) { time += 14; a.tick(); b.tick(); } };
  const over = (p: typeof a, cell: number, high = 0.05): V3 => { const t = (p.m?.table ?? [...p.games.others.values()][0].table), c = t.middle(cell), turned = (p.m?.match ?? [...p.games.others.values()][0].match).no % 2 === 1, f = turned ? -1 : 1; return add(t.top, add(rotate(t.rot, [c[0] * t.unit * f, 0, c[2] * t.unit * f]), [0, high, 0])); };
  const move = (p: typeof a, from: number, to: number) => { const h = p.hands.right; h.ball = over(p, from); go(2); h.grip = 1; go(2); h.ball = over(p, to); go(2); h.grip = 0; go(40); }, m = (p: typeof a, t: string) => move(p, sq(t.slice(0, 2)), sq(t.slice(2)));
  const put = (p: typeof a, kind: "c" | "t") => { p.games.place(kind, time); go(5); p.hands.right.trigger = 1; go(3); p.hands.right.trigger = 0; go(40); };
  a.floor.bump = 0.2; put(a, "c"); same("not on a step", [a.m, said.a.at(-1)], [null, "That spot is not flat or too small"]); a.floor.bump = 0; go(5); put(a, "c"); check("board stands", a.m && Math.abs(a.m.table.pos[1]) < 1e-6 && a.m.table.pos[2] > 0.5, a.m?.table.pos); same("waiting", [a.games.status, b.games.others.size, b.games.status], ["Waiting", 1, "Join one"]);
  b.hands.right.ball = over(b, 60); go(2); b.hands.right.grip = 1; go(2); b.hands.right.grip = 0; go(60); same("both sit", [a.m.foe?.name, b.m.role, b.m.sure, b.games.status, a.games.status, b.games.others.size], ["B", "guest", true, "Their turn", "Your turn", 0]);
  m(b, "e7e5"); same("not your turn", [b.m.match.moves, said.b.at(-1)], ["", "Not your turn"]); m(a, "f2f4"); same("the other one sees it", [b.m.match.count, b.games.status], [1, "Your turn"]); m(b, "e7e2"); same("not allowed", [b.m.match.count, said.b.at(-1)], [1, "That move is not allowed"]); m(b, "e7e5"); m(a, "g2g4"); m(b, "d8h4"); same("over for both", [said.a.at(-1), said.b.at(-1), a.games.status, b.games.status], ["You lose. Grab the board to play again", "You win", "Over", "Over"]);
  a.hands.right.ball = over(a, 30); go(2); a.hands.right.grip = 1; go(2); a.hands.right.grip = 0; go(40); same("again with swapped sides", [a.m.match.count, a.games.status, b.games.status, b.m.match.no === a.m.match.no], [0, "Their turn", "Your turn", true]); m(b, "e2e4"); m(a, "c7c5"); same("still goes", [a.m.match.moves, a.m.match.count], [b.m.match.moves, 2]);
  notes.set("a", notes.get("a")!.replace(/\|[^|]*$/, "|AAAAAAAA")); time += 300; b.tick(); same("a fake note changes nothing", b.m.match.count, 2); go(30);
  b.games.leave(); go(520); same("leaving", [b.games.mine, a.m.foe, said.a.at(-1), a.m.match.count], [null, null, "B left the game", 0]); same("open again", b.games.others.size, 1); a.games.leave(); go(30); same("nothing stays", [b.games.others.size, F.layers.size - 0 <= 1], [0, true]);
  put(b, "t"); const cell = (p: typeof a, c: number) => { p.hands.right.ball = over(p, c); go(2); p.hands.right.grip = 1; go(2); p.hands.right.grip = 0; go(40); }; cell(a, 4); check("in", a.m.role === "guest"); for (const [p, c] of [[b, 0], [a, 4], [b, 1], [a, 4], [a, 8], [b, 2]] as const) cell(p, c); same("three in a row", [said.a.at(-1), said.b.at(-1), a.m.match.moves], ["You lose", "You win. Grab the board to play again", "04182"]);
  a.room = null; go(3); same("leaving the room", a.games.mine, null); a.room = "X"; b.games.leave(); go(30); b.s.gameFoe = 3; put(b, "c"); same("a bot is only yours", [b.games.note(), a.games.others.size], [null, 0]); m(b, "e2e4"); for (let i = 0; i < 400 && b.m.match.count < 2; i++) go(5); same("the bot answers", [b.m.match.count, b.games.status], [2, "Your turn"]);
  a.games.stop(); b.games.stop(); same("all gone", F.layers.size, 0); check("no warnings", !F.logs.some(l => l.startsWith("!")), F.logs);
}
if (turn()) {
  // The same through the menu.
  const t = boot({ sharingOn: true, share: false, sharePubs: false }), { g, client, ui } = t, note = () => g.me.Creator.PlayerRef.CustomProperties.get(GAME) ?? null, go = (n = 30) => { for (let i = 0; i < n; i++) { t.frames(4); g.answer(); } }; go(); g.net.SessionIsPrivate = true; (t.world as any).wall = (from: V3, d: V3, far: number) => (d[1] < 0 ? Math.min(far, (from[1] + 1) / -d[1]) : far);
  t.open(); t.page("item:page.Games"); same("page", ui.title("Games"), "Board Games"); t.poke("item:games.look"); t.poke("item:games.chess"); g.poller.leftControllerSecondaryButton = false; (g.hand as any).right.rot = lookAlong([0, -1, 1]); go(); check("menu is out of the way and it looks for a spot", !client.menu.visible && client.games.looking); check("there is a line", t.layer("LibPasteGhost2").length === 1, [...F.layers].map(l => l.name).join());
  g.poller.rightControllerIndexFloat = 1; go(4); g.poller.rightControllerIndexFloat = 0; go(); check("chess is down", client.games.active === "c", client.games.status); check("the room knows", readHost(note())?.kind === "c", note()); same("sharing cosmetics stays off", g.me.Creator.PlayerRef.CustomProperties.get(TAG) ?? null, null);
  g.net.SessionIsPrivate = false; go(); same("not in pubs", note(), null); g.net.SessionIsPrivate = true; go(); check("back", !!note()); check("pieces are drawn", t.layer("LibPasteBoard").some(l => l.verts > 2000), t.layer("LibPasteBoard").map(l => l.verts)); t.open(); t.page("item:games.leave"); go(); same("put away", [client.games.active, note()], [null, null]); quiet(t); client.stop(); same("nothing stays", F.layers.size, 0);
  const rig = boot({}); rig.frames(60); rig.g.net.SessionIsPrivate = true; const p = (rig.client as any).players.find((x: any) => !x.local), foe = rig.g.rigs.find((r: any) => r !== rig.g.me && r.Creator.ActorNumber === rig.world.actor(p.key)), h = rig.world.head()!.pos; check("own number", (rig.world.actor("me") ?? 0) > 0); foe.Creator.PlayerRef.CustomProperties.set(GAME, hostNote({ kind: "c", no: 4, pos: add(h, [0, -1, 1]), yaw: 0, size: 1, guest: 0, moves: pack(12, 28) })); rig.frames(60); same("boards of others", [rig.client.games.others.size, [...rig.client.games.others.values()][0]?.match.count], [1, 1]);
  for (const bad of ["h|c|4|0,0,100,0,1|0|AAAA", "h|c|4|99999,0,100,0,1|0|", "lol", hostNote({ kind: "c", no: 4, pos: add(h, [0, -1, 1]), yaw: 0, size: 1, guest: 0, moves: "zzzz" })]) { foe.Creator.PlayerRef.CustomProperties.set(GAME, bad); rig.frames(60); same("bad ones never show", rig.client.games.others.size, 0); } quiet(rig);
}
if (turn("throw")) {
  // Throwing a knife. Only your own screen knows about it.
  const t = boot({ knife: true, knifeKind: 2, wheel: false, haptics: true, share: true }), { g, client, world } = t, k = client.knives as any, out = () => k.tosses.out as any[], go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } }, hand = g.me.rightHand.rigTarget, home = [...hand.pos] as V3;
  const heard = () => { const clips = [...(world as any).speaker.clips].map(([id, c]: any) => [id, c.clip]); return g.sounds.splice(0).map((c: any) => clips.find(([, x]) => x === c)?.[0]).filter((id: any) => id?.startsWith("knife ")).map((id: string) => id.slice(6)); };
  const grip = (v: number, side = "right") => { g.poller[`${side}ControllerGripFloat`] = v; }, swing = (step: V3, n = 8, long = 20) => { hand.pos = [...home]; go(8); grip(1); go(long); for (let i = 0; i < n; i++) { hand.pos = add(hand.pos, step); go(1); } grip(0); go(1); };
  g.solid.floor = home[1] - 0.9; go(120); heard(); same("one in the hand", [out().length, k.held.size], [0, 1]); const before = JSON.stringify([...g.me.Creator.PlayerRef.CustomProperties]);
  swing([0, 0.01, -0.012]); same("a slow hand keeps it", [out().length, k.held.size], [0, 1]); go(30); swing([0, 0.01, -0.06], 8, 1); go(1); same("a fast one throws it", [out().length, k.held.size, out()[0]?.state], [1, 0, "fly"]); same("it sounds like air", heard(), ["swish"]);
  const from = [...out()[0].at] as V3; go(10); check("it flies", length(sub(out()[0].at, from)) > 0.5, length(sub(out()[0].at, from))); go(30); same("a new one is in the hand", k.held.size, 1); check("other people hear nothing about it", JSON.stringify([...g.me.Creator.PlayerRef.CustomProperties]) === before);
  go(140); check("it sticks in the floor", out()[0]?.state === "stuck" && !out()[0].on, out()[0]?.state); check("with a thunk", heard().includes("thunk")); { const f = out()[0], tip = add(f.at, rotate(f.rot, times3(sub(f.tip, f.mid), f.big))); check("the tip is a bit inside", tip[1] < g.solid.floor! && tip[1] > g.solid.floor! - 0.05, [tip[1], g.solid.floor]); const put = [...f.at]; go(100); same("and stays there", [...f.at], put); }
  // A quick tap calls it back.
  hand.pos = [...home]; go(5); grip(1); go(6); grip(0); go(2); same("a tap calls it", out()[0].state, "back"); go(40); same("and it is back", [out().length, k.held.size], [0, 1]); check("caught", heard().includes("catch"));
  grip(1); go(60); grip(0); go(3); same("holding does nothing", [out().length, k.held.size], [0, 1]);
  // Never more than five.
  client.s.knifeStay = 3; for (let i = 0; i < 7; i++) { swing([0, 0.01, -0.06]); go(60); } same("five at once", out().length, 5); same("then the hand is empty", k.held.size, 0); check("all of them can be seen", t.layer("LibPasteKnife").filter(l => l.last?.indices).length === 5); go(400); same("they stay", out().length, 5); client.s.knifeStay = 0; go(20); same("until the time is over", out().length, 0); go(10); same("the hand has one again", k.held.size, 1); client.s.knifeStay = 1;
  // The menu and the switch.
  client.s.knifeThrow = false; swing([0, 0.01, -0.06]); same("off means off", [out().length, k.held.size], [0, 1]); client.s.knifeThrow = true; go(5); t.open(); client.s.knifeHand = 0; swing([0, 0.01, -0.06]); same("not while the menu is open", out().length, 0); g.poller.leftControllerSecondaryButton = false; go(40);
  client.s.knifeButton = 2; grip(0); go(5); swing([0, 0.01, -0.06]); same("grip is taken then", out().length, 0); hand.pos = [...home]; go(8); g.poller.rightControllerIndexFloat = 1; go(20); for (let i = 0; i < 8; i++) { hand.pos = add(hand.pos, [0, 0.01, -0.06]); go(1); } g.poller.rightControllerIndexFloat = 0; go(2); same("so the trigger does it", out().length, 1); client.s.knifeButton = 0; go(200);
  // Turning the knife off takes everything away.
  swing([0, 0.01, -0.06]); go(60); check("some are out", out().length > 0); client.s.knife = false; go(40); same("nothing without a knife", [out().length, t.layer("LibPasteKnife").length, t.layer("LibPasteShine").length], [0, 0, 0]); client.s.knife = true; go(60);
  // Players. It moves along with them and drips.
  const p = (client as any).players.find((x: any) => !x.local), stands = { root: { pos: add(home, [0.1, 0.1, 0]), rot: [0, 0, 0, 1] as Quat }, head: { pos: add(home, [0.1, 0.3, 0]), rot: [0, 0, 0, 1] as Quat }, hands: null, size: 1, raw: null }, way = rotate(world.head()!.rot, [0, 0, 1]);
  const place = (v: V3) => { stands.head.pos = v; stands.root.pos = add(v, [0, -0.15, 0]); }; world.stance = ((key: string) => (key === p.key ? stands : null)) as any; world.body = ((key: string) => (key === p.key ? { pos: stands.root.pos, size: 1 } : null)) as any; const flat = Math.hypot(way[0], way[2]) || 1, dir: V3 = [way[0] / flat, 0, way[2] / flat];
  place(add(home, [dir[0] * 1.8, 0.15, dir[2] * 1.8])); swing([dir[0] * 0.06, 0.004, dir[2] * 0.06]); go(60); const f = out().find(f => f.on); check("it sticks in a gorilla", f?.on?.key === p.key, out().map(f => [f.state, f.at, stands.head.pos]));
  if (f) {
    const seat = sub(f.at, stands.root.pos), moved = add(stands.head.pos, [0.7, 0.2, -0.3]); place(moved); go(1); check("and goes along", length(sub(sub(f.at, stands.root.pos), seat)) < 1e-6 || f.on.head, sub(f.at, stands.root.pos)); go(60); const drips = () => t.layer("LibPasteDrip").filter(l => l.last?.indices);
    check("it drips", k.tosses.drips.count > 0 && drips().length === 1, k.tosses.drips.count); const colors = () => { const l = drips()[0]?.last, c = l?.colors ?? []; let r = 0, b = 0; for (let i = 0; i < (l?.count ?? 0) * 4; i += 4) { r += c[i]; b += c[i + 2]; } return r / (b || 1); }; f.since += 1e6; client.s.drip = 1; k.tosses.drips.clear(); f.drops = 0; go(60); check("red ones", colors() > 2, colors()); client.s.drip = 3; k.tosses.drips.clear(); f.drops = 0; go(60); check("bananas", k.tosses.drips.count > 0 && colors() > 1.5); client.s.drip = 0; go(500); same("off", k.tosses.drips.count, 0);
    world.stance = (() => null) as any; go(40); check("it goes when they leave", !out().includes(f));
  }
  quiet(t); client.stop(); same("nothing stays", [F.layers.size, F.pictures.size], [0, 0]);
  // Drops land on the floor and go away.
  { const d = new Drips(); let now = 1000; d.add(now, "red", [0, 1, 0], 0, [[1, 0, 0, 1], [0, 0, 1, 1]], 1); let low = 9; for (let i = 0; i < 300; i++) { now += 14; for (const x of d.frame(now, 0.014, () => [0, 1, 0])) low = Math.min(low, x.pos[1]); } check("on the floor and not below", low >= 0 && low < 0.02, low); same("gone after a while", d.count, 0); same("off makes none", d.add(now, "off", [0, 1, 0], 0, [[1, 0, 0, 1], [0, 0, 1, 1]], 1), null); for (let i = 0; i < 90; i++) d.add(now, "banana", [0, 1, 0], null, [[1, 0, 0, 1], [0, 0, 1, 1]], 1); check("never too many", d.count <= 26); }
}
if (turn("emotes")) {
  // Dances: math first.
  for (const e of EMOTES) {
    let far = 0, last = e.pose(0); for (let b = 0; b <= e.loop * 2; b += 1 / 24) { const p = e.pose(b), all = [...p.body, ...p.turn, ...p.left.at, ...p.right.at, ...p.left.curl, ...p.right.curl]; check(`${e.id} has numbers`, all.every(Number.isFinite)); far = Math.max(far, length(sub(p.left.at, last.left.at)), length(sub(p.right.at, last.right.at)), length(sub(p.body, last.body))); last = p; }
    check(`${e.id} never jumps`, far < 0.24, far); const a = e.pose(0.25), z = e.pose(0.25 + e.loop); check(`${e.id} loops`, length(sub(a.left.at, z.left.at)) < 1e-3 && length(sub(a.right.at, z.right.at)) < 1e-3, [a.left.at, z.left.at]);
    for (let n = 0; n < beatsIn(e.id); n++) { const d = beat(e.id, n), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); check(`${e.id} beat ${n}`, d.length > 2000 && d.length < BEAT_RATE * 1.5 && d.every(v => Number.isFinite(v)) && (top > 0.05 || !songOf(e.id)!.kick?.slice(n * 4, n * 4 + 4).includes("x")) && top <= 1 && Math.abs(d[d.length - 1]) < 0.02, [d.length, top]); }
  }
  same("eight of them", [EMOTES.length, new Set(EMOTES.map(e => e.id)).size, new Set(EMOTES.map(e => e.name)).size], [8, 8, 8]); check("names fit into the note", EMOTES.every(e => JSON.stringify(readDance(danceFor({ id: e.id, n: 3 }))) === JSON.stringify({ id: e.id, n: 3 }))); same("bad notes", ["wave", "wave|12", "WAVE|1", "|1", "wave|1|x", null, undefined].map(readDance), Array(7).fill(null));
  // Your own through the menu.
  const t = boot({ share: true, hud: true }, g => g.rigs.forEach((r: any) => g.embody(r))), { g, client, world } = t, e = client.emotes as any, go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); if (i % 10 === 9) g.answer(); } }, note = () => g.me.Creator.PlayerRef.CustomProperties.get(DANCE) ?? null, monke = () => g.born.filter((b: any) => b.name === "LibPasteMonke");
  g.solid.floor = 0; go(200); const bones = () => JSON.stringify([...g.me.skeleton].map(([n, b]: any) => [n, b.at, b.turned])), still = bones(), stick = (x: number, y: number) => { g.poller.leftControllerPrimary2DAxis = [x, y]; }, click = () => { g.xr.buttons.add("4Primary2DAxisClick"); go(4); g.xr.buttons.clear(); go(4); };
  same("no wheel yet", [e.visible, monke().length, note()], [false, 0, null]); click(); same("a click opens it", [e.visible, t.layer("LibPasteEmotes").length], [true, 2]); const aims = EMOTES.map((_, i) => { const a = (i / 8) * Math.PI * 2; stick(Math.sin(a), Math.cos(a)); go(3); return e.pick; }); same("every way of the stick", aims, [0, 1, 2, 3, 4, 5, 6, 7]);
  stick(0, 1); go(3); stick(0, 0.5); go(3); same("it waits for you to let go", [e.visible, e.pick], [true, 0]); stick(0, 0); go(30); if (!e.mine) console.log(F.logs.slice(-6)); same("then it dances", [e.visible, e.dancing, monke().length], [false, "wave", 1]); check("the copy has everything that others see of you", e.mine.double.parts === 3, e.mine.double.parts);
  { const all = g.born.flatMap((b: any) => b.things), names = all.filter((x: any) => x.sharedMaterial).map((x: any) => x.sharedMaterial.name).sort(); same("with the same coats", names, ["face coat", "fur coat", "hat coat"]); const skin = all.find((x: any) => x.bones); check("and its own bones", skin.bones.length === g.me.parts[0].bones.length && skin.bones.every((b: any) => b && ![...g.me.skeleton.values()].includes(b))); }
  same("your own gorilla does not move", bones(), still); check("and stays visible", g.me.parts.every((r: any) => !r.off)); go(120); same("people get to know which one", note(), "wave|0"); const eyes = g.eyes.pos, at = e.mine.double.root.pos; check("it stands in front of you", at[2] - eyes[2] > 1.2 && at[2] - eyes[2] < 2 && at[1] > 0.3 && at[1] < 1.4, [eyes, at]);
  // It looks at you. A face looks along z of the head bone.
  { const f = rotate(e.mine.spot.rot, [0, 0, 1]); check("and looks at you", f[2] < -0.95, f); } check("a stage", t.layer("LibPasteStage").length === 1); go(300); same("a wave ends by itself", [e.dancing, monke().length], [null, 0]); go(120); same("and the note too", note(), null);
  t.open(); t.page("item:page.Emotes"); same("page", t.ui.title("Emotes"), "Emotes"); t.poke("item:emotes.banana"); g.poller.leftControllerSecondaryButton = false; go(60); same("and dances", e.dancing, "banana"); check("with bananas", t.layer("LibPasteBanana").some(l => l.last!.indices > 50));
  { const first = e.mine.double; e.play("floss", Date.now()); go(30); check("another one takes the same copy", e.mine.double === first && e.dancing === "floss" && !t.layer("LibPasteBanana").length); } go(150); same("a new note", note(), "floss|2");
  const heard = () => { const clips = [...(world as any).speaker.clips].map(([id, c]: any) => [id, c.clip]); return g.sounds.splice(0).map((c: any) => clips.find(([, x]) => x === c)?.[0]).filter((id: any) => id?.startsWith("beat floss")); }; heard(); go(300); { const n = heard(); check("a beat every time", Math.abs(n.length - (300 * 0.014) / 60 * EMOTES[2].bpm) <= 1 && new Set(n).size === Math.min(n.length, beatsIn("floss")), n); } client.s.emoteSound = false; go(100); same("quiet", heard(), []); client.s.emoteSound = true;
  click(); go(30); same("a click stops it", [e.dancing, monke().length, e.visible], [null, 0, false]); e.play("clap", Date.now()); go(40); g.eyes.pos = add(g.eyes.pos, [0.6, 0, 0]); go(30); same("walking stops it", [e.dancing, monke().length], [null, 0]);
  click(); go(700); same("the wheel does not stay forever", e.visible, false); t.open(); g.poller.leftControllerSecondaryButton = true; click(); same("no wheel with the menu", e.visible, false); g.poller.leftControllerSecondaryButton = false; go(40); client.s.emotes = false; click(); same("off", e.visible, false); client.s.emotes = true; client.s.emoteStick = 1; go(5); click(); same("the other stick now", e.visible, false); g.xr.buttons.add("5Primary2DAxisClick"); go(4); g.xr.buttons.clear(); go(2); same("this one", e.visible, true); go(700);
  // A wall in front of you.
  g.walls.push([g.eyes.pos[2] + 1.4, -50, 50]); e.play("dab", Date.now()); go(30); { const z = e.mine.spot.pos[2] - g.eyes.pos[2]; check("it does not stand in a wall", z < 0.95 && z > 0.8, z); } e.end(Date.now()); go(30); g.walls.length = 0;
  // Someone else.
  const them = g.rigs[1], tell = (d: string | null) => { const c = them.Creator.PlayerRef.CustomProperties; if (d) c.set(DANCE, d); else c.delete(DANCE); }, hidden = () => them.parts.map((r: any) => r.off).join(), was = () => JSON.stringify([...them.skeleton].map(([n, b]: any) => [n, b.at, b.turned])); them.Creator.PlayerRef.CustomProperties.set(TAG, tagFor("3.13", "bread")); g.eyes.pos = [0, 1.2, 0]; go(200); const calm = was();
  tell("griddy|4"); go(200); same("they dance", [monke().length, hidden()], [1, "true,true,true,true,true"]); same("nothing on them moves", was(), calm); { const key = [...e.others.keys()][0], back = e.back(key), root = them.transform.pos; check("where they stand", back && Math.hypot(back.pos[0] - root[0], back.pos[2] - root[2]) < 0.35, [back, root]); check("their knife is gone too", e.hides(key)); }
  tell("griddy|5"); go(200); same("again", monke().length, 1); them.transform.pos = add(them.transform.pos, [0.9, 0, 0]); go(40); same("moving gives them back", [monke().length, hidden()], [0, "false,false,false,false,false"]); go(200); same("and it does not start again", monke().length, 0); tell("dab|6"); go(200); same("a new one does", monke().length, 1); client.s.emoteOthers = false; go(10); same("off", [monke().length, hidden()], [0, "false,false,false,false,false"]); client.s.emoteOthers = true; go(200); same("on", monke().length, 1);
  tell("dab|6"); g.active(g.rigs.filter(r => r !== them)); go(200); same("they leave", [monke().length, hidden()], [0, "false,false,false,false,false"]); g.active(g.rigs); tell("nothing|1"); go(200); same("a dance that nobody knows", monke().length, 0); tell(null); quiet(t);
  e.play("floss", Date.now()); go(40); const pins = F.pins; client.stop(); same("nothing stays", [monke().length, F.layers.size, F.pictures.size], [0, 0, 0]); check("everything is let go", F.pins < pins, [pins, F.pins]);
  // It lets go of every bone.
  { const o = boot({}, g => g.rigs.forEach((r: any) => g.embody(r))); o.frames(200); const x = o.client.emotes as any, run = () => { x.play("floss", Date.now()); o.frames(40); x.end(Date.now()); o.frames(40); }; // The beats stay ready so the first few make some more.
    for (let i = 0; i < 6; i++) run(); const before = F.pins; for (let i = 0; i < 6; i++) run(); same("no bone gets lost", F.pins, before); x.play("floss", Date.now()); x.end(Date.now()); o.frames(3); same("not even when it stops at once", F.pins, before); quiet(o); }
  // Skeletons that are put together in another way still dance the same dance.
  { const by = new Map(BONES.map(b => [b[0], b])), turned = (n: string) => { const q = by.get(n)![3], l = Math.hypot(...q); return q.map(v => v / l) as Quat; };
    const flat = BONES.map(b => { if (!b[0].startsWith("upper_arm")) return b; const up = by.get(b[1])!, q = turned(up[0]); return [b[0], "body.002", add(up[2], rotate(q, b[2])), qmul(q, turned(b[0]))] as (typeof BONES)[number]; });
    const more = BONES.flatMap(b => (/^palm_0/.test(b[0]) ? [[`more_${b[0]}`, b[1], [0, 0, 0], [0, 0, 0, 1]] as (typeof BONES)[number], [b[0], `more_${b[0]}`, b[2], b[3]] as (typeof BONES)[number]] : [b]));
    const high = BONES.map(b => (b[1] === "body.002" ? [b[0], b[1], add(b[2], [0, 0.3, 0]), b[3]] as (typeof BONES)[number] : b)), low = BONES.map(b => (b[1] === "body.002" ? [b[0], b[1], add(b[2], [0, -0.3, 0]), b[3]] as (typeof BONES)[number] : b));
    const split = BONES.flatMap(b => (b[0] === "hand_L" || b[0] === "hand_R" ? [[`extra_forearm_${b[0].at(-1)}`, b[1], [0, 0, 0], [0, 0, 0, 1]] as (typeof BONES)[number], [b[0], `extra_forearm_${b[0].at(-1)}`, b[2], b[3]] as (typeof BONES)[number]] : [b]));
    const dance = (bones: typeof BONES, tells: boolean, at?: V3) => { const o = boot({}, g => g.rigs.forEach((r: any) => g.embody(r, bones, tells, at))); o.frames(100); const from = Date.now(); o.client.emotes.play("floss", from); o.frames(60); const d = (o.client.emotes as any).mine?.double; if (!d) return F.logs.filter(l => /copy/.test(l)); d.show({ pos: [0, 0, 0], rot: [0, 0, 0, 1] }, 1, EMOTES.find(x => x.id === "floss")!.pose(1.3)); const out = d.moving.map((m: any) => m.tf.position) as V3[]; o.client.stop(); return out; };
    const flatHands = (() => {
      const world = new Map<string, { p: V3; q: Quat }>();
      for (const [name, up, at, raw] of BONES) {
        const q = raw.map(v => v / Math.hypot(...raw)) as Quat;
        if (!up) world.set(name, { p: [0, -0.3474, 0], q });
        else { const u = world.get(up)!; world.set(name, { p: add(u.p, rotate(u.q, at)), q: qmul(u.q, q) }); }
      }
      return BONES.map(b => { if (b[0] !== "hand_L" && b[0] !== "hand_R") return b; const w = world.get(b[0])!; return [b[0], "body.002", sub(w.p, [0, -0.3474, 0]), w.q] as (typeof BONES)[number]; });
    })();
    const usual = dance(BONES, false) as V3[]; for (const [what, bones, at] of [["the same bones", BONES], ["no shoulder bones", flat], ["more bones in the hand", more], ["more bones in the arm", split], ["hands that hang on the rig", flatHands], ["the middle far below", high, [0, -0.6474, 0]], ["the middle in the chest", low, [0, -0.0474, 0]]] as [string, typeof BONES, V3?][]) { const got = dance(bones, true, at) as any[], off = Math.max(...usual.map((p, i) => (Array.isArray(got[i]) ? length(sub(got[i] as V3, p)) : 9))); check(`${what} is no problem`, off < 0.02, [off, got.slice(0, 2)]); }
    const o = boot({}, g => g.rigs.forEach((r: any) => { g.embody(r, split, false); for (const [n, t] of r.skeleton) t.name = n; })); o.frames(100); o.client.emotes.play("floss", Date.now()); o.frames(60); same("arms found by their names", [o.client.emotes.dancing, o.g.born.filter((b: any) => b.name === "LibPasteMonke").length], ["floss", 1]); o.client.stop();
    const freeHead = BONES.map(b => (b[0] === "head" ? [b[0], "", b[2], b[3]] as (typeof BONES)[number] : b));
    const h = boot({}, g => g.rigs.forEach((r: any) => g.embody(r, freeHead, true))); h.frames(100); h.client.emotes.play("floss", Date.now()); h.frames(60); same("a head on its own gorilla still dances", [h.client.emotes.dancing, h.g.born.filter((b: any) => b.name === "LibPasteMonke").length], ["floss", 1]); h.client.stop();
    const seen = boot({}, g => g.rigs.forEach((r: any) => { g.embody(r); for (const p of r.parts) p.node.layer = 9; })); seen.frames(100); seen.client.emotes.play("floss", Date.now()); seen.frames(60); same("parts on a hidden layer still make a copy", [seen.client.emotes.dancing, seen.g.born.filter((b: any) => b.name === "LibPasteMonke").length], ["floss", 1]); seen.client.stop(); }
  // Fingers that the game's own hand solver does not like still make a copy.
  { const o = boot({}, g => { g.rigs.forEach((r: any) => g.embody(r)); for (const r of g.rigs) for (const n of ["leftIndex", "leftMiddle"]) for (let i = 1; i <= 3; i++) { r[n][`startingAngle${i}`] = [0, 0, 0]; r[n][`closedAngle${i}`] = [0, 0, 0]; } });
    o.frames(100); o.client.emotes.play("floss", Date.now()); o.frames(60); same("fingers without the game's angles still dance", [o.client.emotes.dancing, o.g.born.filter((b: any) => b.name === "LibPasteMonke").length], ["floss", 1]); o.client.stop(); }
  // Everyone gets the dance in the normal network message of your own gorilla.
  { const o = boot({}, g => g.rigs.forEach((r: any) => g.embody(r))); o.frames(100); const me = o.g.me as any;
    const names = ["rightIndex", "rightMiddle", "rightThumb", "leftIndex", "leftMiddle", "leftThumb"];
    const root0 = { pos: [...me.transform.pos], rot: [...me.transform.rot] }, head0 = { pos: [...me.head.rigTarget.at], rot: [...me.head.rigTarget.turned] }, left0 = { pos: [...me.leftHand.rigTarget.at], rot: [...me.leftHand.rigTarget.turned] }, right0 = { pos: [...me.rightHand.rigTarget.at], rot: [...me.rightHand.rigTarget.turned] }, curls0 = names.map(n => me[n].calcT);
    o.client.emotes.play("wave", Date.now()); o.frames(80); const tick = F.classes.get("VRRig")!.methods.PostTick!, send = F.classes.get("VRRig")!.methods.OnSerializeWrite!, before = o.g.seen.net.length;
    tick.call(me); send.call(me, null, null); same("the hook changed the network message once", o.g.seen.net.length, before + 1); const cap = o.g.seen.net.at(-1);
    check("the dance moves the real gorilla on the network", JSON.stringify(cap.pos) !== JSON.stringify(root0.pos) || JSON.stringify(cap.rot) !== JSON.stringify(root0.rot), cap);
    check("its head and hands are different too", JSON.stringify(cap.head) !== JSON.stringify(head0) && (JSON.stringify(cap.left) !== JSON.stringify(left0) || JSON.stringify(cap.right) !== JSON.stringify(right0)), cap);
    check("its fingers curl on the network", cap.fingers.some((v: number) => v > 0.01) && cap.fingers.every((v: number) => v >= 0 && v <= 1), cap.fingers);
    o.client.emotes.end(Date.now()); o.frames(5); send.call(me, null, null); const after = o.g.seen.net.at(-1);
    same("the dance is put back after it ends", [after.pos, after.rot, after.head, after.left, after.right, after.fingers], [root0.pos, root0.rot, head0, left0, right0, curls0]);
    same("the real gorilla is normal again", [me.transform.pos, me.transform.rot, me.head.rigTarget.at, me.head.rigTarget.turned, me.leftHand.rigTarget.at, me.leftHand.rigTarget.turned, me.rightHand.rigTarget.at, me.rightHand.rigTarget.turned, names.map(n => me[n].calcT)], [root0.pos, root0.rot, head0.pos, head0.rot, left0.pos, left0.rot, right0.pos, right0.rot, curls0]);
    o.client.stop(); }
  // A gorilla that is built another way or a game without the right things.
  for (const [what, change] of [["no hands", (g: any) => g.rigs.forEach((r: any) => { g.embody(r); r.leftIndex = null; })], ["no body", () => {}], ["nothing to see", (g: any) => g.rigs.forEach((r: any) => { g.embody(r); r.node.kids = []; })]] as [string, (g: any) => void][]) { const o = boot({}, change); o.frames(100); o.client.emotes.play("floss", Date.now()); o.frames(60); same(what, [o.client.emotes.dancing, o.g.born.filter((b: any) => b.name === "LibPasteMonke").length], [null, 0]); check(`${what} says so`, (o.client as any).hud.notes.some((n: any) => /copied|copy/.test(JSON.stringify(n))), (o.client as any).hud.notes); o.client.stop(); }
}
// ---- the start and the LP on the HUD
if (turn("hello")) {
  // Both sounds.
  for (const [name, make, long] of [["opening", opening, 3.6], ["hello", hello, 0.8]] as const) {
    const mix = () => { const g = make(); let steps = 0; for (;;) { const r = g.next(); steps++; if (r.done) return { d: r.value, steps }; } }, { d, steps } = mix(), top = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), loud = (a: number, b: number) => { let s = 0; for (let i = Math.round(a * JINGLE_RATE); i < b * JINGLE_RATE; i++) s += d[i] ** 2; return Math.sqrt(s / ((b - a) * JINGLE_RATE)); };
    check(`${name} is a clean sound`, d.length === Math.round(long * JINGLE_RATE) && d.every(v => Number.isFinite(v)) && top > 0.8 && top <= 0.96 && Math.abs(d[0]) < 0.02 && Math.abs(d[d.length - 1]) < 0.01, [d.length, top]); check(`${name} comes in small steps`, steps > long * 30, steps); same(`${name} is always the same`, mix().d.every((v, i) => v === d[i]), true);
    if (name === "opening") check("the pop is the loudest part", loud(POP_AT, POP_AT + 0.2) > 3 * loud(0.7, 0.9), [loud(POP_AT, POP_AT + 0.2), loud(0.7, 0.9)]); else check("it is over soon", loud(0.6, 0.8) < 0.1 * loud(0, 0.3), loud(0.6, 0.8));
  }
  // It spins the whole way around and never says PL.
  let last = turned(0), sum = 0, quick = 0, slow = 9; for (let i = 1; i <= 520; i++) { const a = turned(i * 10); let d = a - last; if (d < -Math.PI) d += Math.PI * 2; sum += d; last = a; check("it only goes one way", d > 0, d); if (Math.abs(Math.cos(a)) < 0.2) quick = Math.max(quick, d); if (Math.abs(Math.cos(a)) > 0.98) slow = Math.min(slow, d); check("the front looks at you", Math.abs(facingYou(a)) <= Math.PI / 2 + 1e-9 && Math.abs(Math.abs(Math.cos(facingYou(a))) - Math.abs(Math.cos(a))) < 1e-9); } check("one time around", Math.abs(sum - Math.PI * 2) < 1e-6, sum); check("thin is quick", quick > slow * 3, [quick, slow]);
  // The shape is fine and as thick as it should be.
  { const m = letters(new Mesh2D(), palette("LibPaste", 1), 0); let z = [9e9, -9e9]; for (let i = 0; i < m.count; i++) z = [Math.min(z[0], m.verts[i * 3 + 2]), Math.max(z[1], m.verts[i * 3 + 2])]; check("letters are fine", m.count > 300 && m.count < 2500 && [...m.verts.subarray(0, m.count * 3)].every(Number.isFinite) && [...m.tris.subarray(0, m.indices)].every(i => i >= 0 && i < m.count) && [...m.colors.subarray(0, m.count * 4)].every(v => v >= -1e-6 && v <= 1.0001), m.count); check("thick", z[1] - z[0] > 100, z); const n = m.count; letters(m, palette("Gold", 1), 0.4, 0.5); same("a new color keeps the points", m.count, n); }
  const start = (saved: object, change?: any) => { hi = true; const t = boot(saved, change), w = t.world as any, heard: [string, number][] = []; w.ring = (id: string, make: () => Float32Array, _r: number, loud: number) => { if (!loud) check("the sound is ready", make().length > 1000); heard.push([id, loud]); }; return { ...t, heard, loud: () => heard.filter(h => h[1] > 0).map(h => h[0]), r: (t.client as any).greeter }; };
  const until = (t: any, f: () => boolean, most = 3000) => { let n = 0; while (!f() && n++ < most) t.frames(1); return n; };
  // The first time ever.
  { const t = start({ told: false, hudLogo: true }), { r, client } = t; same("first time", (client as any).hello, "first"); t.frames(3); same("nothing right away", [r.busy, t.loud()], [false, []]); until(t, () => r.busy); same("one big sound", t.loud(), ["opening"]); check("the animation is there", t.layer("LibPasteIntro").length === 1); same("welcome", r.intro.card.title, "Welcome to LibPaste"); check("it says how to open it", r.intro.card.lines[0].text === "Hold Y to open the menu", r.intro.card.lines); check("it was saved", (t.frames(70), t.file().seen[0]) === VERSION);
    const logo = () => t.layer("LibPasteLogo")[0], size = () => (logo().tf.obj as any).size as number; t.frames(20); check("big letters", size() > 0.0001, size()); const big = size(); let n = until(t, () => !r.busy, 2000); check("it ends on its own", n > 500 && n < 1200, n); t.frames(3); check("then it is small on the HUD", size() < big / 3 && t.layer("LibPasteIntro").length === 0 && t.layer("LibPasteHud").length === 1, [size(), big]);
    const d = sub(logo().tf.position, t.g.eyes.pos as V3); check("at the top", d[1] > 0.1 && Math.abs(d[0]) < 0.01 && Math.abs(d[2] - 0.588) < 0.01, d); const was = logo().tf.rotation; t.frames(30); check("it turns", Math.abs(logo().tf.rotation[1] - was[1]) > 0.05);
    client.s.hud = true; (client as any).save(); t.frames(3); check("on the left side of the bar", logo().tf.position[0] - (t.g.eyes.pos as V3)[0] < -0.03, logo().tf.position); client.s.hudLogo = client.s.hud = false; (client as any).save(); t.frames(3); same("off means off", [t.layer("LibPasteLogo").length, t.layer("LibPasteHud").length], [0, 0]); same("only once", t.loud().length, 1); quiet(t); client.stop(); same("nothing is left", F.layers.size, 0); }
  // After an update and with Y in the middle of it.
  { const t = start({ seen: ["3.11"], hudLogo: true }), { r, client } = t; same("after an update", (client as any).hello, "new"); until(t, () => r.busy); same("what is new", r.intro.card.title, `New in Build Version ${VERSION}`); same("three things", r.intro.card.lines.length, 3); t.frames(100); t.open(); check("Y skips it", !r.intro.active || r.intro.over > 0); t.frames(40); same("gone", [r.busy, t.layer("LibPasteIntro").length], [false, 0]); check("the menu is there", (client as any).menu.visible); quiet(t);
    // And once more from the menu.
    t.page("item:page.Settings"); t.poke("item:set.intro"); t.g.poller.leftControllerSecondaryButton = false; t.frames(5); until(t, () => r.busy); check("again from the menu", r.busy); same("with its sound", t.loud(), ["opening", "opening"]); client.stop(); same("nothing is left in the middle of it", F.layers.size, 0); }
  // Every other time.
  { const t = start({ seen: [VERSION] }), { r, client } = t; same("every other time", (client as any).hello, "join"); until(t, () => t.loud().length > 0, 400); t.frames(200); same("only the short sound", [t.loud(), r.busy, t.layer("LibPasteIntro").length], [["hello"], false, 0]); quiet(t); client.stop(); }
  { const t = start({ seen: [VERSION], joinSound: false }); t.frames(400); same("it can be off", t.heard, []); t.client.stop(); }
  { const t = start({ joinSound: false }); until(t, () => t.r.busy, 400); same("the animation without a sound", [t.r.busy, t.heard], [true, []]); t.client.stop(); }
  // A game without sounds and one that has no eyes yet.
  { const t = start({ hudLogo: true }); (t.world as any).ring = undefined; until(t, () => t.r.busy, 500); check("no sounds are fine", t.r.busy); quiet(t); t.client.stop(); }
  // Texts of the card.
  { const t = start({ rightHand: true, dock: true, emoteStick: 1, told: false }), c = t.r.card("first"); same("it knows your settings", [c.lines.map((l: any) => l.text), c.skip], [["Press B to open the menu", "Point at a button and pull the trigger", "Click the right stick for dances"], "Press B to skip"]); t.client.stop(); }
}

if (turn("clash")) {
  // Two knives that touch.
  same("crossing lines", closest([-1, 0, 0], [1, 0, 0], [0, -1, 0.5], [0, 1, 0.5]), [[0, 0, 0], [0, 0, 0.5]]); same("ends count", closest([0, 0, 0], [1, 0, 0], [3, 1, 0], [3, 5, 0]), [[1, 0, 0], [3, 1, 0]]); check("next to each other", Math.abs(length(sub(...closest([0, 0, 0], [1, 0, 0], [0, 0.2, 0], [1, 0.2, 0]))) - 0.2) < 1e-9);
  let seed = 9; const r = () => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647) * 2 - 1; }, pt = (): V3 => [r(), r(), r()]; for (let i = 0; i < 200; i++) { const [a, b, c, d] = [pt(), pt(), pt(), pt()], [x, y] = closest(a, b, c, d), best = length(sub(x, y)); let low = 9; for (let u = 0; u <= 20; u++) for (let v = 0; v <= 20; v++) low = Math.min(low, length(sub(add(a, times3(sub(b, a), u / 20)), add(c, times3(sub(d, c), v / 20))))); check("nothing is closer", best <= low + 1e-9 && best > low - 0.12, [best, low]); }
  F.layers.clear(); const c = new Clash(), hits: any[] = [], blade = (who: string, x: number, z = 0): Blade => ({ who, key: `${who} right`, a: [x, 0, z], b: [x, 0.3, z + 0.01], size: 1 }); let now = 1000;
  const run = (n: number, f: (i: number) => Blade[]) => { hits.length = 0; for (let i = 0; i < n; i++) { now += 14; c.frame(now, f(i), [0, 0, -1], h => hits.push(h)); } return hits.length; };
  same("far away", run(20, i => [blade("a", 0), blade("b", 1 - i * 0.02)]), 0); same("one hit", run(20, i => [blade("a", 0), blade("b", 0.3 - i * 0.02)]), 1); check("where they touch", Math.abs(hits[0].at[0]) < 0.05 && hits[0].hard > 0.4 && hits[0].hard <= 1, hits[0]); check("sparks", c.count > 8 && [...F.layers].some(l => l.name === "LibPasteSpark" && l.last?.indices), c.count);
  run(40, () => []); same("they go out", c.count, 0); same("a fast one does not jump over it", run(4, i => [blade("a", 0), blade("b", 0.3 - i * 0.25)]), 1); run(40, () => []); same("resting on each other is quiet", run(60, () => [blade("a", 0), blade("b", 0.01)]), 0); same("your own two never hit", run(20, i => [blade("a", 0), { ...blade("a", 0.3 - i * 0.02), key: "a left" }]), 0); c.stop(); same("nothing left", [...F.layers].filter(l => l.name === "LibPasteSpark").length, 0);
  // Through the client.
  const t = boot({ knife: true, knifeKind: 2, wheel: false }), { g, client, world } = t, k = client.knives as any, p = (() => { t.frames(60); return (client as any).players.find((x: any) => !x.local); })(), go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } }; go(100); const buzz: string[] = []; world.buzz = s => { buzz.push(s); };
  const palm = world.palm.bind(world), mine = () => palm("me", "right")!; let off = 0.5; world.palm = ((key: string, side: "left" | "right") => { if (key !== p.key) return palm(key, side); const m = mine(); return { ...m, pos: add(m.pos, rotate(m.rot, [off, 0, 0])) }; }) as any; world.body = (() => ({ pos: mine().pos, size: 1 })) as any; const show = () => { p.client = { version: "3.13", cape: null, knife: { kind: "bayonet", skin: "fade", side: "right", grip: 0 } }; };
  const drive = (n: number, step: number) => { for (let i = 0; i < n; i++) { off += step; show(); go(1); } }; drive(60, 0); same("both knives are there", k.held.size, 2); client.s.haptics = true; g.sounds.length = 0; const clangs = () => { const clip = [...(world as any).speaker.clips].find(([id]: any) => id === "knife clang")?.[1].clip; return g.sounds.splice(0).filter((x: any) => x === clip).length; };
  drive(16, -0.04); same("a clang", clangs(), 1); check("you feel it", buzz.includes("right"), buzz); check("sparks through the client", k.clash.count > 0); off = 0.5; drive(60, 0); client.s.knifeClash = false; clangs(); drive(16, -0.04); same("off", clangs(), 0); quiet(t); client.stop(); same("clean", F.layers.size, 0);
}
// ---- ghost
if (turn("ghost")) {
  const curls = ["rightIndex", "rightMiddle", "rightThumb", "leftIndex", "leftMiddle", "leftThumb"] as const;
  const body = (rig: any) => ({
    root: { pos: [...rig.transform.pos], rot: [...rig.transform.rot] },
    head: { pos: [...rig.head.rigTarget.at], rot: [...rig.head.rigTarget.turned] },
    left: { pos: [...rig.leftHand.rigTarget.at], rot: [...rig.leftHand.rigTarget.turned] },
    right: { pos: [...rig.rightHand.rigTarget.at], rot: [...rig.rightHand.rigTarget.turned] },
    curls: curls.map(n => rig[n].calcT),
    fingers: curls.map(n => [1, 2, 3].filter(i => rig[n][`fingerBone${i}`]).map(i => [...rig[n][`fingerBone${i}`].turned])),
    skeleton: [...rig.skeleton].map(([n, b]: any) => [n, [...b.at], [...b.turned]]),
    arm: rig.ik ? { body: [...rig.ik.bodyBone.turned], upper: [...rig.ik.leftUpperArm.turned], lower: [...rig.ik.leftLowerArm.turned], hand: [...rig.ik.leftHand.at], rot: [...rig.ik.leftHand.turned], rotBody: [...rig.ik.targetBodyRot], elbow: [...rig.ik.leftElbowDirection], using: rig.ik.usingUpdatedIK } : null,
  });
  const tick = () => F.classes.get("VRRig")!.methods.PostTick!, send = () => F.classes.get("VRRig")!.methods.OnSerializeWrite!, ikMgr = () => F.classes.get("GorillaIKMgr")!.methods.LateUpdate!, skel = () => F.classes.get("GorillaIK")!.methods.SkeletonUpdate!;
  const net = (g: any) => { send().call(g.me, null, null); return g.seen.net.at(-1); };

  // X on the left controller toggles it and leaves the menu alone.
  {
    const t = boot({}, g => { g.embody(g.me, BONES, true); g.embody(g.rigs[1], BONES, false); }), { g, client, ui } = t, me = g.me as any, them = g.rigs[1] as any, gh = client.ghost as any;
    const go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } };
    go(40);
    const before = body(me), coats = me.parts.map((r: any) => r.sharedMaterial), theirCoats = them.parts.map((r: any) => r.sharedMaterial);
    const x = (down: boolean, n = 1) => { g.poller.leftControllerPrimaryButton = down; t.frames(n); };
    x(true); t.frames(10);
    same("left X turns ghost on and holding does not retrigger", [client.s.cmGhost, gh.on, gh.hasHooks], [true, true, true]);
    same("the menu item says it is on", ui.pages.CheatMods.items().find((i: any) => i.id === "cm.ghost").on(), true);
    check("left X does not open the menu", !client.menu.visible);
    t.frames(10); same("still held does not toggle", [client.s.cmGhost, gh.on], [true, true]);
    x(false, 3);
    // Local transparency only on your own frozen gorilla, and others keep their coats.
    const coat = me.parts[0].sharedMaterial; check("your gorilla turns see-through", me.parts.every((r: any) => r.sharedMaterial === coat) && coat !== coats[0] && Array.isArray(coat.color) && coat.color[3] > 0.05 && coat.color[3] < 0.8, [coat === coats[0], coat.name, coat.color, me.parts.map((r: any) => r.sharedMaterial.name)]);
    check("other gorillas keep looking normal", them.parts.every((r: any, i: number) => r.sharedMaterial === theirCoats[i]), them.parts.map((r: any) => r.sharedMaterial.name));
    // The camera and the hands keep moving for you while the visible gorilla stays put.
    g.eyes.pos = [3, 1.5, 4]; g.eyes.rot = lookAlong([0.2, 0, 1]); g.hand.left.pos = [3.4, 1.1, 4.2]; go(10);
    same("the camera still moves", t.world.head()!.pos, g.eyes.pos); same("the gorilla stays where X was pressed", body(me), before);
    // Fingers, VRMaps, root and IK updates are all put back.
    me.rightIndex.calcT = 0.9; me.leftMiddle.calcT = 0.8; me.head.rigTarget.at = [9, 9, 9]; me.head.rigTarget.turned = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    me.leftHand.rigTarget.at = [8, 8, 8]; me.rightHand.rigTarget.at = [7, 7, 7]; me.transform.pos = [6, 6, 6]; me.transform.rot = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
    go(3); same("the game's own rig update is blocked", body(me), before);
    g.ikSteps.push(() => { me.ik.bodyBone.turned = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; me.ik.leftUpperArm.turned = [0.5, 0, 0, 0.5]; me.ik.leftHand.at = [9, 9, 9]; me.ik.targetBodyRot = [0, 1, 0, 0]; me.ik.leftElbowDirection = [2, 2, 2]; me.ik.usingUpdatedIK = true; });
    ikMgr().call(g.ikManager); same("the arm solver cannot move it", body(me), before);
    g.skeletonSteps.push(() => { me.ik.targetBodyRot = [0, 0, 0, 1]; me.ik.rightElbowDirection = [3, 3, 3]; });
    skel().call(me.ik); same("body tracking cannot change it", body(me), before);
    // The game's PostTick runs first, the hook puts the frozen pose back before the message is built.
    tick().call(me); same("the game tick is put back", body(me), before);
    const first = net(g);
    same("the network sees the frozen spot and pose", [first.pos, first.rot, first.head, first.left, first.right, first.fingers], [before.root.pos, before.root.rot, before.head, before.left, before.right, before.curls]);
    // Something changes the rig after PostTick and before Photon writes it.
    me.transform.pos = [4, 4, 4]; me.head.rigTarget.turned = [0.5, 0.5, 0.5, 0.5]; me.rightIndex.calcT = 1; me.rightHand.rigTarget.at = [5, 5, 5];
    const second = net(g);
    same("the network message is frozen even if changed right before it", [second.pos, second.rot, second.head, second.left, second.right, second.fingers], [before.root.pos, before.root.rot, before.head, before.left, before.right, before.curls]);
    same("after all of that the rig is still the frozen one", body(me), before);
    // Off and on again.
    x(false, 3); x(true, 1); same("left X turns it off again", [client.s.cmGhost, gh.on, gh.hasHooks], [false, false, false]);
    same("the menu item follows", ui.pages.CheatMods.items().find((i: any) => i.id === "cm.ghost").on(), false);
    same("the pose is restored", body(me), before);
    check("the coats are all back", me.parts.every((r: any, i: number) => r.sharedMaterial === coats[i]) && them.parts.every((r: any, i: number) => r.sharedMaterial === theirCoats[i]), me.parts.map((r: any) => r.sharedMaterial.name));
    // Now normal updates work again.
    me.transform.pos = [11, 2, 3]; me.rightIndex.calcT = 0.75; tick().call(me); const free = net(g);
    same("normal sync is back", [free.pos, free.fingers[0]], [[11, 2, 3], 0.75]);
    x(false, 3); x(true, 1); same("and X still toggles after a scene free", [client.s.cmGhost, gh.on], [true, true]);
    x(false, 3); client.stop(); same("stop turns it off and gives everything back", [client.s.cmGhost, gh.on, gh.hasHooks, me.parts.every((r: any) => r.sharedMaterial === coats[me.parts.indexOf(r)])], [false, false, false, true]);
    quiet(t);
  }

  // The menu keeps Y and the Ghost item stays in step with X.
  {
    const t = boot({}, g => g.embody(g.me, BONES, true)), { g, client, ui } = t, gh = client.ghost as any;
    t.frames(30);
    g.poller.leftControllerSecondaryButton = true; t.frames(20);
    same("opening the menu with Y does not turn Ghost on", [client.menu.visible, client.s.cmGhost, gh.on, gh.hasHooks], [true, false, false, false]);
    t.page("item:page.CheatMods", "item:cm.ghost");
    same("pressing the menu item turns it on", [client.s.cmGhost, gh.on, ui.pages.CheatMods.items().find((i: any) => i.id === "cm.ghost").on()], [true, true, true]);
    g.poller.leftControllerSecondaryButton = false; t.frames(40);
    same("letting go of Y closes the menu and keeps Ghost", [client.menu.visible, client.s.cmGhost, gh.on], [false, true, true]);
    // X on the left controller toggles it either way.
    g.poller.leftControllerPrimaryButton = true; t.frames(1);
    same("X turns it off again", [client.s.cmGhost, gh.on, ui.pages.CheatMods.items().find((i: any) => i.id === "cm.ghost").on(), client.menu.visible], [false, false, false, false]);
    g.poller.leftControllerPrimaryButton = false; t.frames(5);
    g.poller.leftControllerPrimaryButton = true; t.frames(1);
    same("and on again", [client.s.cmGhost, gh.on, ui.pages.CheatMods.items().find((i: any) => i.id === "cm.ghost").on(), client.menu.visible], [true, true, true, false]);
    g.poller.leftControllerPrimaryButton = false; t.frames(5);
    client.stop(); same("menu Ghost stop is clean", [client.s.cmGhost, gh.on, gh.hasHooks, t.file().cmGhost], [false, false, false, false]);
    quiet(t);
  }

  // Quick Wheel on the left hand keeps its X. On the right hand X is free again.
  {
    const t = boot({ wheel: true }, g => g.embody(g.me, BONES, true)), { g, client } = t, gh = client.ghost as any;
    t.frames(30);
    g.poller.leftControllerPrimaryButton = true; t.frames(20);
    same("quick wheel keeps left X", [gh.on, client.s.cmGhost], [false, false]);
    g.poller.leftControllerPrimaryButton = false; t.frames(10);
    client.s.rightHand = true;
    g.poller.leftControllerPrimaryButton = true; t.frames(1);
    same("left X works when the wheel is on the other hand", [gh.on, client.s.cmGhost], [true, true]);
    g.poller.leftControllerPrimaryButton = false; t.frames(5);
    client.stop(); quiet(t);
  }

  // Turning it on and off many times does not lose a single pin.
  {
    const t = boot({}, g => g.embody(g.me, BONES, true)), { g, client } = t, gh = client.ghost as any;
    t.frames(30); const pins = F.pins;
    const x = (down: boolean, n = 1) => { g.poller.leftControllerPrimaryButton = down; t.frames(n); };
    for (let i = 0; i < 3; i++) { x(true); x(false); x(true); x(false); same(`ghost leaves no pins ${i}`, [gh.on, F.pins], [false, pins]); }
    x(true); x(false); same("on still after all the toggles", [client.s.cmGhost, gh.on, F.pins > pins], [true, true, true]);
    const onPins = F.pins; client.stop(); same("stop cleans up after the pins", [gh.on, gh.hasHooks, F.pins < onPins], [false, false, true]); quiet(t);
  }

  // Unloading, a map change and leaving the room all roll everything back. A dance keeps its local copy.
  {
    const t = boot({}, g => g.embody(g.me, BONES, true)), { g, client } = t, gh = client.ghost as any, me = g.me as any;
    const go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } };
    go(30); const coats = me.parts.map((r: any) => r.sharedMaterial);
    const x = () => { g.poller.leftControllerPrimaryButton = true; t.frames(1); g.poller.leftControllerPrimaryButton = false; t.frames(2); };
    x(); same("on for the dance", [gh.on, gh.hasHooks], [true, true]);
    client.emotes.play("wave", Date.now()); go(60);
    same("a dance still shows its copy for you", [client.emotes.dancing, gh.on], ["wave", true]);
    const frozen = body(me); tick().call(me); const msg = net(g); same("but the ghost stays frozen on the network", [msg.pos, msg.fingers], [frozen.root.pos, frozen.curls]);
    // Map change: the rig stops being ready for a moment.
    g.tagger.dead = true; t.frames(3);
    same("a map change rolls Ghost back", [client.s.cmGhost, gh.on, gh.hasHooks], [false, false, false]);
    check("the coats are back after a map change", me.parts.every((r: any, i: number) => r.sharedMaterial === coats[i]));
    g.tagger.dead = false; t.frames(40);
    x(); same("it can go on again after the map", [client.s.cmGhost, gh.on], [true, true]);
    g.net.InRoom = false; t.frames(15);
    same("leaving the room rolls Ghost back", [client.s.cmGhost, gh.on, gh.hasHooks], [false, false, false]);
    check("the coats are back after leaving", me.parts.every((r: any, i: number) => r.sharedMaterial === coats[i]));
    g.net.InRoom = true; t.frames(30); x(); same("on before unload", [gh.on, gh.hasHooks], [true, true]);
    client.stop();
    same("unloading rolls it back", [client.s.cmGhost, gh.on, gh.hasHooks], [false, false, false]);
    check("the coats are back after unload", me.parts.every((r: any, i: number) => r.sharedMaterial === coats[i]));
    quiet(t);
  }

  // A game without the IK manager still works, just without that hook.
  {
    const t = boot({}, g => { F.classes.delete("GorillaIKMgr"); g.embody(g.me, BONES, true); }), { g, client } = t, gh = client.ghost as any;
    t.frames(20); const before = body(g.me as any);
    g.poller.leftControllerPrimaryButton = true; t.frames(1); g.poller.leftControllerPrimaryButton = false; t.frames(2);
    same("on without the IK manager", [client.s.cmGhost, gh.on, gh.hasHooks], [true, true, true]);
    tick().call(g.me); same("the rest is still frozen", body(g.me as any), before);
    g.poller.leftControllerPrimaryButton = true; t.frames(1); same("off without the IK manager", [client.s.cmGhost, gh.on, gh.hasHooks], [false, false, false]);
    quiet(t); client.stop();
  }
}

if (turn("taggun")) {
  // The switch and the menu item.
  {
    const t = boot({}), { client, ui } = t;
    same("Tag Gun starts off", [client.s.cmTagGun, client.tagGun.on], [false, false]);
    same("no gun at first", [t.layer("LibPasteTagGun").length, t.layer("LibPasteTagGunBolt").length, t.layer("LibPasteTagGunLaser").length], [0, 0, 0]);
    t.open(); t.page("item:page.CheatMods");
    const item = ui.pages.CheatMods.items().find((i: any) => i.id === "cm.tagGun");
    same("the menu item", [item?.label, item?.on()], ["Tag Gun", false]);
    check("with an English description", typeof item?.tip === "string" && /AWP|trigger|tag/i.test(item.tip), item?.tip);
    t.poke("item:cm.tagGun");
    same("pressing it turns Tag Gun on", [client.s.cmTagGun, client.tagGun.on, item.on()], [true, true, true]);
    t.frames(3);
    check("the gun is drawn", t.layer("LibPasteTagGun").length === 1 && t.layer("LibPasteTagGunBolt").length === 1 && t.layer("LibPasteTagGunLaser").length === 1);
    t.poke("item:cm.tagGun");
    same("pressing it again turns it off", [client.s.cmTagGun, client.tagGun.on, item.on()], [false, false, false]);
    t.frames(3);
    same("the layers are gone", [t.layer("LibPasteTagGun").length, t.layer("LibPasteTagGunBolt").length, t.layer("LibPasteTagGunLaser").length], [0, 0, 0]);
    check("nothing stays after stop", (client.stop(), F.layers.size === 0));
    quiet(t);
  }

  // The model in the right hand: low poly AWP colors and shape, follows the palm, scales, yields to the right menu.
  {
    const t = boot({ cmTagGun: true, wheel: false }), { g, client, world } = t;
    t.frames(60);
    const gun = () => t.layer("LibPasteTagGun")[0], bolt = () => t.layer("LibPasteTagGunBolt")[0], laser = () => t.layer("LibPasteTagGunLaser")[0];
    check("gun, bolt and laser are visible", !!gun() && !!bolt() && !!laser());
    const mesh = gun().last!;
    check("low poly mesh with real geometry", mesh.count > 120 && mesh.indices > 500, [mesh.count, mesh.indices]);
    const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
    let olive = 0, black = 0, steel = 0, lens = 0;
    for (let i = 0; i < mesh.count; i++) {
      const p: V3 = [mesh.verts[i * 3], mesh.verts[i * 3 + 1], mesh.verts[i * 3 + 2]];
      for (let j = 0; j < 3; j++) { min[j] = Math.min(min[j], p[j]); max[j] = Math.max(max[j], p[j]); }
      const r = mesh.colors[i * 4], gg = mesh.colors[i * 4 + 1], b = mesh.colors[i * 4 + 2];
      if (gg > r * 1.12 && gg > b * 1.35) olive++;
      else if (Math.max(r, gg, b) < 0.22) black++;
      else if (Math.abs(r - gg) < 0.08 && Math.abs(gg - b) < 0.08 && r > 0.25) steel++;
      if (b > r * 1.35 && b > gg * 1.05 && b > 0.2) lens++;
    }
    check("long shape with stock and barrel", max[2] - min[2] > 0.55 && min[2] < -0.15 && max[2] > 0.35 && max[1] > 0.14 && min[1] < -0.075, { min, max });
    check("olive body, black barrel, steel bolt and scope glass", olive > 20 && black > 20 && steel > 4 && lens > 0, { olive, black, steel, lens });
    check("a separate bolt mesh with metal and black parts", !!bolt().last && bolt().last!.count > 50 && (() => {
      const b = bolt().last!, c = b.colors; let metal = 0, dark = 0;
      for (let i = 0; i < b.count; i++) { const r = c[i * 4], gg = c[i * 4 + 1], bb = c[i * 4 + 2]; if (Math.abs(r - gg) < 0.08 && Math.abs(gg - bb) < 0.08 && r > 0.25) metal++; if (Math.max(r, gg, bb) < 0.22) dark++; }
      return metal > 0 && dark > 0;
    })());
    // Every triangle has an inward, reversed partner so the AWP is fully double sided.
    {
      const tr = mesh.tris, V = (i: number): V3 => [mesh.verts[i * 3], mesh.verts[i * 3 + 1], mesh.verts[i * 3 + 2]];
      const fn = (a: V3, b: V3, c: V3): V3 => { const e = sub(b, a), f = sub(c, a); return cross(e, f); };
      let pairs = 0, badPair = 0, badNormal = 0, shaded = 0, degenerate = 0;
      for (let i = 0; i + 5 < mesh.indices; i += 6) {
        const o = [tr[i], tr[i + 1], tr[i + 2]], n = [tr[i + 3], tr[i + 4], tr[i + 5]];
        const A = V(o[0]), B = V(o[1]), C = V(o[2]), C2 = V(n[0]), B2 = V(n[1]), A2 = V(n[2]);
        const d1 = length(sub(C2, C)), d2 = length(sub(B2, B)), d3 = length(sub(A2, A));
        if (d1 < 0.0005 || d1 > 0.0015 || d2 < 0.0005 || d2 > 0.0015 || d3 < 0.0005 || d3 > 0.0015) badPair++;
        const g1 = fn(A, B, C), g2 = fn(C2, B2, A2), l1 = length(g1), l2 = length(g2);
        if (l1 < 1e-8 || l2 < 1e-8) degenerate++;
        else if (dot(g1, g2) / (l1 * l2) > -0.9999) badNormal++;
        if ([0, 1, 2].some(ch => Math.abs(mesh.colors[o[0] * 4 + ch] - mesh.colors[n[0] * 4 + ch]) > 1e-4)) shaded++;
        pairs++;
      }
      same("every model triangle has a reversed inset partner", [mesh.indices % 6, pairs, badPair, badNormal, degenerate], [0, pairs, 0, 0, 0]);
      check("inner faces are lit with the opposite normal", shaded > pairs * 0.8, [shaded, pairs]);
      // The outer shell of every primitive is closed: every directed edge has its reverse.
      const q = (p: V3) => p.map(v => Math.round(v * 1e5)).join(","), edges = new Map<string, number>();
      for (let i = 0; i + 2 < mesh.indices; i += 6) {
        const [a, b, c] = [V(tr[i]), V(tr[i + 1]), V(tr[i + 2])];
        for (const [u, v] of [[a, b], [b, c], [c, a]] as [V3, V3][]) { const key = `${q(u)}|${q(v)}`; edges.set(key, (edges.get(key) ?? 0) + 1); }
      }
      let open = 0;
      for (const [key, count] of edges) { const [a, b] = key.split("|"); if ((edges.get(`${b}|${a}`) ?? 0) !== count) open++; }
      same("the outer model shell has no open edges", open, 0);
      // Muzzle is a solid dark face at the tip and the butt pad closes the rear.
      let muzzleFaces = 0, muzzleCentre = false, buttFaces = 0;
      for (let i = 0; i + 2 < mesh.indices; i += 6) {
        const [a, b, c] = [V(tr[i]), V(tr[i + 1]), V(tr[i + 2])];
        if (Math.abs(a[2] - max[2]) < 1e-5 && Math.abs(b[2] - max[2]) < 1e-5 && Math.abs(c[2] - max[2]) < 1e-5) muzzleFaces++;
        if (Math.abs(a[2] - min[2]) < 1e-5 && Math.abs(b[2] - min[2]) < 1e-5 && Math.abs(c[2] - min[2]) < 1e-5 && Math.min(a[0], b[0], c[0]) < -0.015 && Math.max(a[0], b[0], c[0]) > 0.015) buttFaces++;
        for (const p of [a, b, c]) if (Math.abs(p[0]) < 1e-5 && Math.abs(p[1] - 0.050) < 1e-5 && Math.abs(p[2] - max[2]) < 1e-5) muzzleCentre = true;
      }
      check("the muzzle has a solid dark end cap", muzzleFaces >= 10 && muzzleCentre && Math.abs(max[2] - 0.610) < 1e-5, [muzzleFaces, muzzleCentre, max[2]]);
      check("the butt pad closes the back of the stock", buttFaces > 0 && min[2] < -0.29, [buttFaces, min[2]]);
    }
    const palm = world.palm("me", "right")!;
    const layer = gun(), inside = palm.fist.place([0, -0.008, 0.012], [0, 0, 0, 1]);
    const want = rotate(qmul(palm.rot, inside.rot), [0, 0, 1]);
    check("attached near the right palm", length(sub(layer.tf.position, palm.pos)) < 0.25, [layer.tf.position, palm.pos]);
    check("barrel follows the right hand", dot(rotate(layer.tf.rotation, [0, 0, 1]), want) > 0.9999);
    const rel = () => { const p = world.palm("me", "right")!; return rotate(conj(p.rot), sub(gun().tf.position, p.pos)); };
    const before = rel();
    const rig = g.me.rightHand.rigTarget;
    rig.pos = add(rig.pos, [0.1, -0.05, 0.08]); rig.rot = qmul(rig.rot, euler([12, -30, 20])); t.frames(3);
    check("moves and turns with the palm", length(sub(rel(), before)) < 0.002, [rel(), before]);
    const size0 = (gun().tf.obj as any).size;
    g.me.rightHand.rigTarget.size = 0.5; g.me.scaleFactor = 0.5; t.frames(3);
    check("scales with a small gorilla", Math.abs((gun().tf.obj as any).size - size0 / 2) < 1e-6, [(gun().tf.obj as any).size, size0]);
    g.me.rightHand.rigTarget.size = 1; g.me.scaleFactor = 1; t.frames(2);
    // The menu on the right hand hides the gun like another held item.
    client.s.rightHand = true; g.poller.rightControllerSecondaryButton = true; t.frames(20);
    same("menu is open on the right", [client.menu.visible, t.layer("LibPasteTagGun").length, t.layer("LibPasteTagGunBolt").length, t.layer("LibPasteTagGunLaser").length], [true, 0, 0, 0]);
    check("the hidden laser layer is released", [...F.layers].every((l: any) => l.name !== "LibPasteTagGunLaser"));
    g.poller.rightControllerSecondaryButton = false; t.frames(10);
    check("gun comes back when the menu closes", t.layer("LibPasteTagGun").length === 1 && t.layer("LibPasteTagGunBolt").length === 1 && t.layer("LibPasteTagGunLaser").length === 1);
    quiet(t); client.stop(); same("stop cleans the gun", F.layers.size, 0);
  }

  // Recoil is a small kick and the bolt cycle settles back to the exact same hand pose.
  {
    const t = boot({ cmTagGun: true, wheel: false }), { g, client } = t;
    t.frames(40);
    const gun = () => t.layer("LibPasteTagGun")[0], bolt = () => t.layer("LibPasteTagGunBolt")[0], laser = () => t.layer("LibPasteTagGunLaser")[0];
    const restPos = [...gun().tf.position] as V3, restRot = [...gun().tf.rotation] as Quat, boltPos = [...bolt().tf.position] as V3, boltRot = [...bolt().tf.rotation] as Quat, laserPos = [...laser().tf.position] as V3, laserRot = [...laser().tf.rotation] as Quat;
    const qsame = (a: Quat, b: Quat) => Math.abs(a.reduce((n, v, i) => n + v * b[i], 0)) > 0.99999, angle = (a: Quat, b: Quat) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((n, v, i) => n + v * b[i], 0)))) * 180 / Math.PI;
    g.poller.rightControllerIndexFloat = 1; t.frames(1); g.poller.rightControllerIndexFloat = 0;
    let maxMove = 0, maxTurn = 0, maxBoltMove = 0, maxBoltTurn = 0, maxLaserMove = 0;
    for (let i = 0; i < 36; i++) {
      t.frames(1);
      maxMove = Math.max(maxMove, length(sub(gun().tf.position, restPos)));
      maxTurn = Math.max(maxTurn, angle(gun().tf.rotation, restRot));
      maxBoltMove = Math.max(maxBoltMove, length(sub(bolt().tf.position, boltPos)));
      maxBoltTurn = Math.max(maxBoltTurn, angle(bolt().tf.rotation, boltRot));
      maxLaserMove = Math.max(maxLaserMove, length(sub(laser().tf.position, laserPos)));
    }
    check("a shot kicks the gun a little", maxMove > 0.001 && maxMove <= 0.03 && maxTurn > 0.1 && maxTurn <= 3, [maxMove, maxTurn]);
    check("the bolt cycles", maxBoltMove > 0.004 && maxBoltTurn > 5, [maxBoltMove, maxBoltTurn]);
    check("the laser follows the little kick", maxLaserMove > 0.001, maxLaserMove);
    check("the gun returns to where it was", length(sub(gun().tf.position, restPos)) < 1e-5 && qsame(gun().tf.rotation, restRot), [gun().tf.position, restPos, gun().tf.rotation, restRot]);
    check("the bolt and laser return too", length(sub(bolt().tf.position, boltPos)) < 1e-5 && qsame(bolt().tf.rotation, boltRot) && length(sub(laser().tf.position, laserPos)) < 1e-5 && qsame(laser().tf.rotation, laserRot));
    quiet(t); client.stop();
  }

  // While Tag Gun is on your own knife is completely hidden, but other knives and the knife setting stay.
  {
    const t = boot({ knife: true, knifeKind: 2, wheel: false, haptics: false }, g => {
      g.rigs[1].Creator.PlayerRef.CustomProperties.set(TAG, tagFor("3.13", null, { kind: "huntsman", skin: "fade", side: "left", grip: 0 }));
    });
    const { g, client } = t, k = client.knives as any, all = () => t.layer("LibPasteKnife"), go = (n: number) => { for (let i = 0; i < n; i++) { g.flex(); t.frames(1); } };
    go(320);
    same("own and another person's knife show", [all().length, k.held.has("me right"), !!k.mine], [2, true, true]);
    const mine = k.mine, trick = k.trick;
    const hand = g.me.rightHand.rigTarget, home = [...hand.pos] as V3, grip = (v: number) => { g.poller.rightControllerGripFloat = v; };
    const swing = (step: V3, n = 8, long = 20) => { hand.pos = [...home]; go(8); grip(1); go(long); for (let i = 0; i < n; i++) { hand.pos = add(hand.pos, step); go(1); } grip(0); go(1); };
    g.solid.floor = home[1] - 0.9; go(10); swing([0, 0.01, -0.06]); go(2);
    check("a thrown knife is out first", k.tosses.count > 0, k.tosses.count);
    hand.pos = [...home];
    client.s.cmTagGun = true; go(3);
    same("knife settings are untouched", [client.s.knife, client.s.knifeKind, client.s.knifeHand], [true, 2, 0]);
    same("own knife, tricks, trail and thrown knives are gone", [k.held.has("me right"), [...k.held.values()].some((h: any) => h.key === "me"), k.tosses.count, t.layer("LibPasteDrip").length, all().length], [false, false, 0, 0, 1]);
    same("the knife is not shared while the gun is out", k.mine, null);
    g.poller.rightControllerPrimaryButton = true; go(60); g.poller.rightControllerPrimaryButton = false; go(2);
    k.play("inspect", Date.now()); go(2);
    same("buttons and tricks do nothing", [k.trick, k.held.has("me right"), t.layer("LibPasteSwish").length, all().length], [trick, false, 0, 1]);
    client.s.knifeButton = 2; swing([0, 0.01, -0.06]); go(2);
    same("it can not be thrown with the gun out", [k.tosses.count, k.held.has("me right")], [0, false]);
    client.s.cmTagGun = false; client.s.knifeButton = 0; go(120);
    same("the knife comes back the same", [client.s.knife, k.mine, k.held.has("me right"), all().length], [true, mine, true, 2]);
    client.s.knife = false; go(5); client.s.cmTagGun = true; go(3); client.s.cmTagGun = false; go(20);
    same("a knife that was off stays off", [client.s.knife, k.held.has("me right"), all().length], [false, false, 1]);
    quiet(t); client.stop(); same("no knife or gun stays", F.layers.size, 0);
  }

  // Shooting: real tag request, confirmation before sound, misses quiet, one shot per press, menu/not-ready gate.
  function setup(report?: (g: any, target: any, sound: any) => void, extra: Record<string, any> = {}) {
    const reports: any[] = [];
    let sound: any = null, hookIgnored = false;
    const t = boot({ cmTagGun: true, wheel: false, ...extra }, g => {
      const Mode = new F.Klass("GorillaGameModes.GameMode", { kinds: { ReportTag: ["ref"] } });
      Mode.methods.ReportTag = new F.Fn(Mode, "ReportTag", F.stat((target: any) => {
        reports.push(target);
        if (report) report(g, target, sound);
        else {
          if (g.mode.isCurrentlyTag) g.mode.currentIt = target;
          else if (!g.mode.currentInfected.includes(target)) g.mode.currentInfected.push(target);
        }
      }));
      F.classes.set("GorillaGameModes.GameMode", Mode);
    });
    const { g, client, world } = t;
    const fist = Fist.of(SPARE.right)!;
    (world as any).palm = () => ({ pos: [0, 1, 0], rot: [0, 0, 0, 1], size: 1, fist, real: true });
    for (const [i, r] of g.rigs.slice(1).entries()) { const far: V3 = [100 + i * 10, 1, 100]; r.transform.pos = far; r.head.rigTarget.pos = far; }
    t.frames(3);
    const awp = (client.fun as any).tagAwp;
    const samples = new Float32Array(2400);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i * 0.05) * 0.1;
    const clip = awp.speaker.clip(samples);
    awp.clip = clip; awp.samples = samples;
    sound = awp.sound;
    const keyOf = (rig: any) => {
      for (const p of (client as any).players) if (!p.local && world.actor(p.key) === rig.Creator.ActorNumber) return p.key as string;
      throw new Error("player key not found");
    };
    const gun = () => t.layer("LibPasteTagGun")[0], laser = () => t.layer("LibPasteTagGunLaser")[0];
    const muzzle = (): V3 => {
      const l = gun(), s = (l.tf.obj as any).size;
      return add(l.tf.position, rotate(l.tf.rotation, [0, 0.050 * s, 0.610 * s]));
    };
    const dir = (): V3 => rotate(gun().tf.rotation, [0, 0, 1]);
    const aim = (dist: number): V3 => { const o = muzzle(), d = dir(); return add(o, [d[0] * dist, d[1] * dist, d[2] * dist]); };
    const place = (rig: any, dist: number) => { rig.head.rigTarget.pos = aim(dist); };
    const trigger = (hold = 1) => { g.poller.rightControllerIndexFloat = 1; t.frames(hold); g.poller.rightControllerIndexFloat = 0; t.frames(1); };
    const tagMode = () => { g.mode.isCurrentlyTag = true; g.mode.currentIt = g.me.Creator; };
    const layers = () => t.layer("LibPasteTagGun").length + t.layer("LibPasteTagGunBolt").length + t.layer("LibPasteTagGunLaser").length;
    return { ...t, t, awp, clip, reports, keyOf, gun, laser, muzzle, dir, aim, place, trigger, tagMode, layers, wasIgnored: () => hookIgnored, setIgnored: (v: boolean) => { hookIgnored = v; } };
  }

  // The laser goes from the muzzle along the barrel and ends at the first wall, player or max range.
  {
    const s = setup();
    check("the laser layer is visible", !!s.laser());
    const layer = s.laser(), before = s.muzzle();
    check("the laser starts at the muzzle", length(sub(layer.tf.position, before)) < 1e-6 && !!layer.last, [layer.tf.position, before]);
    const laser = () => {
      const l = s.laser(), m = l.last!, d = s.dir(), o = l.tf.position;
      let end = 0, start = Infinity, beamHalf = 0, marker = 0, red = 0;
      for (let i = 0; i < m.count; i++) {
        const p: V3 = [o[0] + m.verts[i * 3], o[1] + m.verts[i * 3 + 1], o[2] + m.verts[i * 3 + 2]], rel = sub(p, o);
        const t = rel[0] * d[0] + rel[1] * d[1] + rel[2] * d[2], perp = length(sub(rel, [d[0] * t, d[1] * t, d[2] * t]));
        if (Math.abs(perp) <= 0.012) { start = Math.min(start, t); end = Math.max(end, t); beamHalf = Math.max(beamHalf, perp); }
        if (perp > 0.015) marker++;
        if (m.colors[i * 4] > m.colors[i * 4 + 1] * 1.8 && m.colors[i * 4] > m.colors[i * 4 + 2] * 1.8) red++;
      }
      return { start, end, beamHalf, marker, red, endPoint: [o[0] + d[0] * end, o[1] + d[1] * end, o[2] + d[2] * end] as V3, layer: l, mesh: m };
    };
    const full = laser();
    check("the laser is bright red with a glow and a core", full.red > 20 && full.beamHalf > 0.005 && full.beamHalf < 0.012, [full.red, full.beamHalf]);
    check("with nothing in the way it stops at maximum range", full.start >= 0 && full.start < 0.01 && full.end >= 40 && full.end < 200, [full.start, full.end]);
    check("the laser direction is the barrel direction", (() => { const e = full.endPoint, o = s.muzzle(), d = s.dir(), v = sub(e, o), n = length(v) || 1; return (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / n > 0.9999; })());
    // A wall in front ends the beam there.
    const wall = s.world.wall.bind(s.world);
    (s.world as any).wall = () => 10;
    s.t.frames(1);
    const atWall = laser();
    check("the laser stops at a wall", Math.abs(atWall.end - 10) < 0.01 && atWall.marker === 0, [atWall.end, atWall.marker]);
    (s.world as any).wall = wall;
    s.t.frames(1);
    // A player on the line gets the endpoint and a red hit marker.
    s.place(s.g.rigs[1], 20);
    s.t.frames(1);
    const onPlayer = laser();
    check("the laser stops on a player with a mark", onPlayer.end > 19 && onPlayer.end < 20 && Math.abs(onPlayer.end - 19.7) < 0.1 && onPlayer.marker > 0, [onPlayer.end, onPlayer.marker]);
    check("the hit mark is red and sits at the laser end", length(sub(onPlayer.endPoint, s.aim(20))) <= 0.35 && onPlayer.red > 20, [length(sub(onPlayer.endPoint, s.aim(20))), onPlayer.red]);
    // A player off the line does not catch the beam.
    s.g.rigs[1].head.rigTarget.pos = [5, 1, 0];
    s.t.frames(1);
    const off = laser();
    check("a player off the line leaves the beam at max range", off.end > 40 && off.marker === 0, [off.end, off.marker]);
    quiet(s.t); s.client.stop();
    same("stopping frees gun, bolt and laser", F.layers.size, 0);
  }

  // Tag works at all distances along the laser, and an off-line player is missed silently.
  {
    for (const dist of [5, 20, 35, 45]) {
      const s = setup(), key = s.keyOf(s.g.rigs[1]);
      s.place(s.g.rigs[1], dist); s.tagMode(); s.t.frames(1);
      const sounds = s.g.sounds.length;
      s.trigger();
      for (let i = 0; i < 80 && s.g.sounds.length === sounds; i++) s.t.frames(1);
      same(`a player on the laser at ${dist} m is tagged`, [s.reports.length, s.world.tagged(key), s.g.sounds.length - sounds], [1, true, 1]);
      quiet(s.t); s.client.stop();
    }
    {
      const s = setup();
      s.place(s.g.rigs[1], 10);
      const d = s.dir(), side: V3 = [-d[2], 0, d[0]], n = length(side) || 1, off: V3 = [side[0] / n * 2, 0, side[2] / n * 2];
      s.g.rigs[1].head.rigTarget.pos = add(s.aim(10), off);
      s.tagMode(); s.t.frames(1);
      const sounds = s.g.sounds.length;
      s.trigger(); s.t.frames(90);
      same("a player 2 m to the side is not tagged and stays quiet", [s.reports.length, s.g.sounds.length - sounds], [0, 0]);
      quiet(s.t); s.client.stop();
    }
  }

  // A successful shot tags through the real game logic and only then plays the AWP sound.
  {
    const s = setup(); const key = s.keyOf(s.g.rigs[1]);
    s.place(s.g.rigs[1], 5); s.tagMode(); s.t.frames(1);
    const sounds = s.g.sounds.length;
    s.trigger();
    same("the tag is requested before any sound", [s.reports.length, s.g.sounds.length], [1, sounds]);
    check("the target is not tagged yet", s.world.tagged(key) !== true);
    for (let i = 0; i < 80 && s.g.sounds.length === sounds; i++) s.t.frames(1);
    same("exactly one shot sound after the game confirms", [s.g.sounds.length - sounds, s.g.sounds.at(-1) === s.clip], [1, true]);
    same("the real game reports the tag", [s.world.tagged(key), s.g.seen.tags.length], [true, 1]);
    s.t.frames(80); same("never twice for one tag", s.g.sounds.length - sounds, 1);
    quiet(s.t); s.client.stop();
  }

  // Two people on the same line: only the one closest to the barrel is tagged.
  {
    const s = setup(), first = s.keyOf(s.g.rigs[1]), second = s.keyOf(s.g.rigs[2]);
    s.place(s.g.rigs[1], 5); s.place(s.g.rigs[2], 5.5); s.tagMode(); s.t.frames(1);
    s.trigger();
    for (let i = 0; i < 80 && s.reports.length === 0; i++) s.t.frames(1);
    s.t.frames(80);
    same("one shot picks one player", [s.reports.length, s.world.tagged(first), s.world.tagged(second)], [1, true, false]);
    quiet(s.t); s.client.stop();
  }

  // A rejected tag, an untaggable target, a miss and a wall all stay silent.
  {
    const s = setup(() => { /* the game refuses the report */ });
    s.place(s.g.rigs[1], 4); s.tagMode(); s.t.frames(1);
    const sounds = s.g.sounds.length;
    s.trigger(); s.t.frames(70);
    same("a rejected tag makes no sound and no pending shot", [s.g.sounds.length - sounds, s.reports.length, (s.client.tagGun as any).pending.length], [0, 1, 0]);
    quiet(s.t); s.client.stop();
  }
  {
    const s = setup(); const far = s.keyOf(s.g.rigs[3]); s.g.rigs[3].head.rigTarget.pos = [40, 1, 80];
    s.place(s.g.rigs[1], 5); s.tagMode(); s.t.frames(1);
    const sounds = s.g.sounds.length;
    s.g.walls.push([s.aim(2)[2], -10, 10]);
    s.trigger(); s.t.frames(5);
    same("a wall stops the shot", [s.reports.length, s.g.sounds.length === sounds], [0, true]);
    s.g.walls.length = 0; s.t.frames(45); s.place(s.g.rigs[1], 120); s.trigger(); s.t.frames(5);
    same("a target beyond range is not picked", s.reports.length, 0);
    s.t.frames(45); s.place(s.g.rigs[1], 5);
    s.g.mode.currentIt = s.g.rigs[2].Creator; // not it any more, so the game refuses LocalCanTag
    s.reports.length = 0; s.trigger(); s.t.frames(5);
    same("the game's LocalCanTag decides who can tag", s.reports.length, 0);
    same("still no sound", s.g.sounds.length, sounds);
    quiet(s.t); s.client.stop();
  }

  // One shot per trigger press, no auto firing while held, left trigger does nothing, cooldown and menu block.
  {
    const s = setup(() => { /* keep the target untagged so we count attempts */ });
    const key = s.keyOf(s.g.rigs[1]); void key;
    s.place(s.g.rigs[1], 4); s.tagMode(); s.t.frames(1);
    s.g.poller.leftControllerIndexFloat = 1; s.t.frames(6); s.g.poller.leftControllerIndexFloat = 0; s.t.frames(1);
    same("the left trigger does not shoot", s.reports.length, 0);
    s.place(s.g.rigs[1], 4);
    s.trigger();
    same("a press fires once", s.reports.length, 1);
    s.trigger(); // quicker than the 500 ms cooldown
    same("a quick second press waits for the cooldown", s.reports.length, 1);
    s.t.frames(45); s.trigger();
    same("after the short cooldown it fires again", s.reports.length, 2);
    s.t.frames(45); s.g.poller.rightControllerIndexFloat = 1; s.t.frames(100);
    same("holding the trigger still fires only once", s.reports.length, 3);
    s.g.poller.rightControllerIndexFloat = 0; s.t.frames(1);
    s.g.poller.leftControllerSecondaryButton = true; s.t.frames(20);
    check("menu is open", s.client.menu.visible);
    s.g.poller.rightControllerIndexFloat = 1; s.t.frames(3); s.g.poller.rightControllerIndexFloat = 0; s.t.frames(1);
    same("the menu blocks shooting", s.reports.length, 3);
    s.g.poller.leftControllerSecondaryButton = false; s.t.frames(45);
    s.g.poller.rightControllerIndexFloat = 1; s.t.frames(1);
    const stillOpen = s.client.menu.visible;
    same("closing the menu lets the next press fire", [stillOpen, s.reports.length], [false, 4]);
    quiet(s.t); s.client.stop();
  }

  // The game not being ready holds no shot and an already held trigger must be released first.
  {
    const s = setup(() => {});
    s.place(s.g.rigs[1], 4); s.tagMode(); s.t.frames(1);
    const begin = s.world.begin.bind(s.world);
    (s.world as any).begin = () => false;
    s.g.poller.rightControllerIndexFloat = 1; s.t.frames(5);
    (s.world as any).begin = begin;
    s.t.frames(60);
    same("not while the game is not ready and not without a fresh press", [s.reports.length, s.g.sounds.length], [0, 0]);
    s.g.poller.rightControllerIndexFloat = 0; s.t.frames(2); s.trigger();
    same("a fresh press works after it is ready", s.reports.length, 1);
    quiet(s.t); s.client.stop();
  }

  // TagAWP enabled at the same time still means exactly one sound, and Tag Gun's own report is ignored by its hook.
  {
    let ignored = false;
    const s = setup((_g, target, sound) => {
      ignored = sound.ignoringReport;
      const fn = F.classes.get("GorillaGameModes.GameMode")!.methods.ReportTag;
      for (const l of fn.listeners) l.onEnter!([target]);
      if (s.g.mode.isCurrentlyTag) s.g.mode.currentIt = target;
    }, { tagAwp: true });
    s.t.frames(20);
    const fn = F.classes.get("GorillaGameModes.GameMode")!.methods.ReportTag, key = s.keyOf(s.g.rigs[1]);
    s.place(s.g.rigs[1], 5); s.tagMode(); s.t.frames(1);
    same("TagAWP hook is ready", fn.listeners.size, 1);
    const sounds = s.g.sounds.length;
    s.trigger();
    check("Tag Gun wraps its report so TagAWP ignores it", ignored);
    for (let i = 0; i < 80 && s.g.sounds.length === sounds; i++) s.t.frames(1);
    s.t.frames(60);
    same("one sound for the tag with both on", [s.g.sounds.length - sounds, s.g.sounds.at(-1) === s.clip, s.world.tagged(key), fn.listeners.size], [1, true, true, 1]);
    quiet(s.t); s.client.stop(); same("stopping removes the TagAWP hook", fn.listeners.size, 0);
  }

  // Voice mode works for Tag Gun even when TagAWP itself is off, and turning Tag Gun off frees it.
  {
    const s = setup(undefined, { tagAwp: false, tagAwpMode: 1 });
    const big = new Float32Array(24000); for (let i = 0; i < big.length; i++) big[i] = Math.sin(i * 0.05) * 0.1;
    s.awp.samples = big; s.awp.clip = s.awp.speaker.clip(big);
    const usual = [s.g.mic.SourceType, s.g.mic.AudioClip === "old", s.g.mic.LoopAudioClip];
    s.place(s.g.rigs[1], 5); s.tagMode(); s.t.frames(1);
    same("TagAWP stays off", s.client.s.tagAwp, false);
    s.trigger();
    for (let i = 0; i < 80 && s.g.mic.SourceType !== 1; i++) s.t.frames(1);
    check("Tag Gun speaks its shot through voice chat", s.g.mic.SourceType === 1 && s.g.mic.AudioClip?.n === big.length && s.g.mic.AudioClip?.rate === 24000 && s.g.sounds.at(-1) === s.g.mic.AudioClip);
    s.client.s.cmTagGun = false; s.t.frames(1);
    same("turning Tag Gun off gives the mic back", usual, [2, true, true]);
    same("and frees the shared sound clip", [s.awp.clip, s.awp.samples], [null, null]);
    quiet(s.t); s.client.stop();
  }

  // Turning Tag Gun off and stopping free sound, layers and hooks.
  {
    const s = setup();
    const sound = s.awp.sound;
    same("sound loaded while on", [sound.activeCount, !!s.awp.clip], [1, true]);
    s.client.s.cmTagGun = false; s.t.frames(2);
    same("off frees the clip and layers", [s.awp.clip, s.awp.samples, sound.activeCount, s.layers()], [null, null, 0, 0]);
    same("gun, bolt and laser layers are gone", ["LibPasteTagGun", "LibPasteTagGunBolt", "LibPasteTagGunLaser"].map(n => s.layer(n).length), [0, 0, 0]);
    s.client.s.cmTagGun = true; s.t.frames(2);
    same("on again recreates the layers and sound owner", [s.layers(), sound.activeCount], [3, 1]);
    s.client.stop();
    same("stop cleans everything", [sound.activeCount, s.awp.clip, s.layers(), F.layers.size], [0, null, 0, 0]);
    check("no Tag Gun layer stays after stop", ["LibPasteTagGun", "LibPasteTagGunBolt", "LibPasteTagGunLaser"].every(n => [...F.layers].every((l: any) => l.name !== n)));
    quiet(s.t);
  }
}

// ---- a game update that removes one thing must never break the rest
// Every part takes its own share of this one.
if (!only || only === "missing") {
  const need = new Set(["GorillaTagger.Instance"]); let tried = 0;
  const all = (() => { createGame(); return [...F.classes].flatMap(([name, k]) => [[name, ""], ...[...Object.keys(k.statics), ...Object.keys(k.methods), ...k.fields].map(m => [name, m])]); })();
  const rest: Record<string, boolean> = { boop: true, ball8: true, knife: true, cape: true, share: true, tags: true, tagCode: true, tagSelf: true, hud: true, hudLogo: true, hudPing: true, hudBattery: true, hudRoom: true, hudPlayers: true, hudSpeed: true, hudMods: true, hudTimer: true, tagSound: true, killFeed: true, joins: true, leaves: true, wheel: true, fpsGraph: true, boost: true, music: true, cmTagGun: true, ...everything };
  // node test/logic.mjs 1/3 only tries every third one so three of them can run at the same time.
  for (const [klass, member] of all.filter((_, i) => i % parts === part - 1)) {
    const what = `${klass}${member && "."}${member}`; if (klass === "UnityEngine.Canvas" || klass === "UnityEngine.Time") continue;
    const t = boot({ ...rest, time: 4, weather: 2, rate: 4, resolution: 1, friends: ["x\ty"] }, g => { const k = F.classes.get(klass)!; if (member) k.strip(member); else { F.classes.delete(klass); if (klass === "VRRig" || klass === "NetPlayer") return; } }); tried++;
    t.g.poller.leftControllerSecondaryButton = true; t.g.xr.left = true;
    try {
      t.frames(150);
      if (need.has(what) || what === "GorillaTagger") { check(`${what} is needed but nothing breaks`, !t.client.menu.visible); continue; }
      check(`menu opens without ${what}`, t.client.menu.visible, F.logs.join(" / "));
      for (const id of ["item:page.Players", "home", "item:page.World", "home", "next", "item:page.Room", "next", "home", "discord", "leave"]) t.poke(id);
      t.page("item:page.Nametags", "item:tags"); check(`presses work without ${what}`, t.ui.page === "Nametags" && t.client.s.tags === false, [t.ui.page, t.client.s.tags]);
      t.client.stop(); same(`clean stop without ${what}`, F.layers.size, 0); check(`everything is given back without ${what}`, hiddenLeaves(t.g) === "fallleaves" && t.g.fog.on, hiddenLeaves(t.g));
    } catch (e: any) { check(`survives without ${what}`, false, e.stack.split("\n").slice(0, 4).join(" ")); }
  }
  console.log(`${tried} missing members tried`);
}
{ F.layers.clear(); F.forget(); createGame(); F.classes.clear(); const c = new Client(new GorillaTag(), { discord: "", game: "", unity: "", load: () => "", save() {} }); for (let i = 0; i < 300; i++) { time += 14; c.frame(); } check("another game is fine too", F.layers.size === 0 && !F.logs.some(l => l.startsWith("!")), F.logs); }

void createPages; void Ui;
console.log(`${passed} passed ${failed} failed`);
if (failed) process.exitCode = 1;
