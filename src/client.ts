import type { Move } from "./knives.ts";
import { Knives } from "./blade.ts";
import { Capes, Wardrobe } from "./cape.ts";
import { Fx } from "./fx.ts";
import { Fun } from "./fun.ts";
import { TagGun } from "./taggun.ts";
import { Kills } from "./kills.ts";
import { Emotes } from "./emotes.ts";
import { GAME, Games, type Kind } from "./table.ts";
import { Checker } from "./checker.ts";
import { Gun } from "./gun.ts";
import { Lidar } from "./lidar.ts";
import type { Spot } from "./logo.ts";
import { Greeter, type Hello } from "./greet.ts";
import { Hud } from "./hud.ts";
import { log, warnOnce } from "./il2.ts";
import { Graph, drawOverlay } from "./overlay.ts";
import { isFriend, Masks, noteOf } from "./people.ts";
import { Music, type Files } from "./music.ts";
import { Perf, STEPS } from "./perf.ts";
import { Practice } from "./practice.ts";
import { Session } from "./session.ts";
import { lookOf, MENU, menuNote, Peers } from "./peers.ts";
import { DANCE, danceFor, EXTRA, extraFor, PLACE, placeFor, TAG, tagFor } from "./share.ts";
import { Clips } from "./clips.ts";
import { Cheats } from "./cheats.ts";
import { GhostMode } from "./ghost.ts";
import { Skies } from "./dome.ts";
import { MapLight } from "./maplight.ts";
import { readable } from "./type.ts";
import { Wheel } from "./wheel.ts";
import { Wrist } from "./wrist.ts";
import { add, length, lookAlong, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { Mesh2D } from "./mesh.ts";
import { Menu } from "./menu.ts";
import { clock, createPages, duration, VERSION } from "./mods.ts";
import { themeOf } from "./skins.ts";
import { codeHidden, CRYSTAL, parse, PRACTICE, type Settings } from "./state.ts";
import { drawTag, tagKey } from "./tags.ts";
import { palette } from "./theme.ts";
import { NOTES, pour } from "./crystal.ts";
import { ago, visit, visits } from "./visits.ts";
import { warmUp } from "./fast.ts";
import { read, Ui, type Group, type Page } from "./ui.ts";
import { isLinear, Layer } from "./unity.ts";
import type { Player, Room, Side, World } from "./world.ts";

export interface Options {
  discord: string;
  game: string;
  unity: string;
  load(): string | undefined;
  save(json: string): void;
  /** Small files next to the settings. The music helper reads and writes them too and your own capes are there. */
  files?: Files;
  /** Waits on purpose. Only the FPS limit does that. */
  sleep?(ms: number): void;
}

const SLOW = 500, REST = 5000;
/** Meters in front of your eyes. Close enough that walls rarely get in the way. */
const HUD_FAR = 0.6, HUD_NEAR = 0.13;
/** The middle and the corners of everything on the HUD one meter in front of you. */
const HUD_RAYS: V3[] = [[0, 0, 1], [-0.42, 0.26, 1], [0.42, 0.26, 1], [-0.42, -0.26, 1], [0.42, -0.26, 1], [0, 0.26, 1], [0, -0.26, 1]];
const TAG_SIZE = [0.0028, 0.004, 0.0056], TAG_RANGE = [8, 16, 30], TAG_LAYERS = 24;
/** Which slot of the game's day every option means. */
const TIME_SLOT = [null, 1, 2, 4, 6, 0];
/** Minutes until it is time for a break. */
const BREAKS = [0, 30, 60, 120];

interface Tag { layer: Layer; key: string; rev: number; look: number; seen: number }

/** Runs everything once per frame. A part that breaks rests for a while and the others keep going. */
export class Client {
  readonly s: Settings;
  readonly ui: Ui;
  readonly menu: Menu;
  private fx: Fx;
  private wheel: Wheel;
  readonly wrist: Wrist;
  private peers: Peers;
  readonly perf: Perf;
  readonly practice: Practice;
  readonly music: Music;
  readonly capes: Capes;
  readonly knives: Knives;
  readonly emotes: Emotes;
  readonly skies: Skies;
  readonly clips: Clips;
  readonly cheats: Cheats;
  readonly ghost: GhostMode;
  readonly light: MapLight;
  private shown = false;
  readonly fun: Fun;
  readonly tagGun: TagGun;
  readonly kills: Kills;
  readonly games: Games;
  readonly session = new Session(Date.now());
  private masks = new Masks();
  /** True only in a room that is private for sure. */
  private allowed = false;
  private gateAt = 0;
  private over: Layer | null = null;
  private overMesh = new Mesh2D();
  private overAt = 0;
  private speedGraph = new Graph(100);
  private fpsGraph = new Graph(120);
  private greeted = new Set<string>();
  private hidden = false;
  private breakAt = 0;
  private breakFor = 0;
  private watchedAt = 0;
  private gun: Gun;
  private lidar: Lidar;
  private checker: Checker;
  private hud = new Hud();
  private greeter: Greeter;
  /** How LibPaste says hello this time. */
  private hello: Hello;
  private hudLayer: Layer | null = null;
  private hudAt = 0;
  private hudRot: Quat | null = null;
  /** Meters from your eyes to the HUD at normal size. It comes closer when a wall is in the way. */
  private hudFar = HUD_FAR;
  private walls = HUD_RAYS.map(() => Infinity);
  private wallTurn = 0;
  private tags = new Map<string, Tag>();
  private spare: Layer[] = [];
  private mesh = new Mesh2D();
  private players: Player[] = [];
  private known: Map<string, string> | null = null;
  private room: Room | null = null;
  private roomSince = 0;
  private timer: number | null = null;
  private rest: Record<string, number> = {};
  private started = Date.now();
  private slowAt = 0;
  private frames = 0;
  private countedAt = Date.now();
  private fps = 0;
  private spent = 0;
  private cost = 0;
  private time: number | null = null;
  private rain: boolean | null = null;
  private wasReady = false;
  private saveAt = 0;
  /** Goes up when a setting changed so the tags know that they have to check. */
  private look = 0;
  private last = 0;

  constructor(private world: World, private options: Options) {
    this.s = parse(options.load());
    this.cheats = new Cheats(this.s, world);
    this.perf = new Perf(this.s, world);
    this.perf.onRefused = hz => this.ui.say(`The headset does not want ${hz} Hz`);
    this.practice = new Practice(this.s, world, () => { this.saveAt ||= Date.now() + 700; }, (text, kind) => this.tell(text, kind, Date.now()));
    this.music = new Music(this.s, options.files ?? { read: () => undefined, write: () => {} });
    const files = options.files, wardrobe = new Wardrobe({ read: name => files?.read(name), bytes: name => files?.bytes?.(name) }, text => this.ui.say(text));
    this.capes = new Capes(this.s, world, wardrobe);
    const skies = this.skies = new Skies(this.s, world, { read: name => files?.read(name), bytes: name => files?.bytes?.(name) }, text => this.ui.say(text));
    // The wheel works while the menu is closed so then the answer goes on the HUD.
    const clips = this.clips = new Clips(this.s, world, { read: name => files?.read(name), bytes: name => files?.bytes?.(name), write: (name, text) => files?.write(name, text) }, text => { if (this.menu.visible) this.ui.say(text); else this.hud.notify(text, "bad", Date.now()); });
    this.light = new MapLight(this.s, world);
    const { perf, session, music, practice } = this, client = this;
    this.checker = new Checker(this.s, world, text => this.tell(text, "bad", Date.now(), 6000));
    const ctx = {
      home: () => this.ui.home(),
      skies: { get mine() { return skies.mine; } },
      clips: { get mine() { return clips.mine; }, get playing() { return clips.playing; }, press: (id: string) => clips.press(id, Date.now()), refresh: () => clips.refresh(Date.now()), fixMic: () => clips.fixMicrophone(Date.now()), title: (name: string) => clips.title(name, Date.now()), turn: () => clips.turn(Date.now()) },
      lidar: { get count() { return client.lidar.count; }, get on() { return client.lidar.on; }, sweep: () => client.lidar.sweep(Date.now()), clear: () => client.lidar.clear() },
      games: { get status() { return client.games.status; }, get active() { return client.games.active; }, place: (kind: Kind) => { client.games.place(kind, Date.now()); client.menu.shut(); client.hud.notify("Point at a flat spot and pull the trigger", "info", Date.now(), 4500); client.hudAt = 0; }, again: () => client.games.again(Date.now()), leave: () => client.games.leave() },
      emotes: { get now() { return client.emotes.dancing; }, play: (id: string) => { if (client.emotes.play(id, Date.now())) client.menu.shut(); }, stop: () => client.emotes.end(Date.now()) },
      bang: () => client.kills.play(),
      intro: () => { client.menu.shut(); client.greeter.ask("new", Date.now()); },
      knife: (move: Move) => this.knives.play(move, Date.now()),
      hold: { get moving() { return client.knives.moving; }, get moved() { return !!client.knives.fix; }, toggle: () => { const k = client.knives; k.moving = !k.moving && client.s.knife; if (k.moving) client.ui.say("Hold your other grip next to the knife"); }, reset: () => { client.knives.fix = null; } },
      check: (key: string) => this.checker.known(key),
      capes: { get mine() { return wardrobe.mine; }, show: () => this.capes.show(Date.now()) },
      practice: () => this.allowed, route: practice.route, farthest: () => practice.farthest, music, session, fps: () => this.fps, back: () => this.ui.back(),
      perf: { get rates() { return perf.rates; }, get level() { return STEPS[perf.level]; } },
      s: this.s, world, say: (t: string) => this.ui.say(t), players: () => this.players, room: () => this.room, typed: () => this.ui.query,
      join: (code: string) => this.join(code), leave: () => this.leave(), now: () => Date.now(),
      about: () => ({ game: options.game, unity: options.unity, cost: `${this.cost.toFixed(2)} ms`, started: this.started }),
    };
    const { pages, groups } = createPages(ctx);
    // The first time everything is new so nothing gets marked.
    // Everyone who never picked a sound gets the new ones once.
    this.hello = this.s.seen[0] === VERSION ? "join" : this.s.seen.length || this.s.told ? "new" : "first";
    this.greeter = new Greeter(this.s, world, VERSION);
    const last = (this.s.seen[0] ?? "").split("."), old = +last[0] * 100 + +last[1] || 0;
    if (old < 309 && this.s.soundId === 0) this.s.soundId = CRYSTAL;
    if (this.s.seen[0] !== VERSION) this.s.seen = [VERSION, ...(this.s.told ? [] : Object.keys(pages).filter(p => pages[p].news))];
    this.ui = new Ui(this.s, pages, {
      now: () => Date.now(), save: () => this.save(), leave: () => this.leave(), close: () => this.menu.shut(),
      discord: () => this.ui.say(options.discord && world.openUrl(options.discord) ? "Opening Discord" : "Could not open Discord"),
    });
    this.ui.sort(groups);
    this.warm = this.practiceRun(pages, groups);
    this.menu = new Menu(this.ui, this.s, world);
    this.fx = new Fx(this.s, world, isLinear);
    this.fun = new Fun(this.s, world);
    this.tagGun = new TagGun(this.s, world, this.fun.awpSound);
    this.kills = new Kills(this.s, world);
    this.kills.onKill = () => { this.hudAt = 0; };
    this.games = new Games(this.s, world, (text, good) => this.tell(text, good ? "good" : "bad", Date.now(), 2600), () => this.sharing);
    this.knives = new Knives(this.s, world);
    this.emotes = new Emotes(this.s, world);
    this.emotes.onFail = text => { if (this.menu.visible) this.ui.say(text); else this.tell(text, "bad", Date.now(), 3500); };
    this.ghost = new GhostMode(this.s, world, {
      beforeEnable: () => this.emotes.pauseNet(),
      afterDisable: () => this.emotes.resumeNet(),
      onChange: on => { this.look++; this.ui.dirty = true; this.hudAt = 0; this.saveAt ||= Date.now() + 700; if (this.menu.visible) this.ui.say(on ? "Ghost on" : "Ghost off"); },
    });
    this.gun = new Gun(this.s, world, this.checker);
    this.lidar = new Lidar(this.s, world);
    this.wheel = new Wheel(this.ui, this.s, world);
    this.peers = new Peers(this.ui, this.s, world);
    this.wrist = new Wrist(this.s, world, music);
    // The menu is closed so the answer goes on the HUD.
    this.wheel.onTake = item => { const name = read(item.label), on = item.on?.(), waits = on && item.waits?.(); this.hud.notify(waits ? `${name} waits for a private room` : on === undefined ? name : `${name} is ${on ? "on" : "off"}`, on === false ? "bad" : "good", Date.now(), 2200); this.hudAt = 0; };
    this.menu.onPress = at => this.fx.pressed(at);
  }

  /** Draws a few pages that nobody sees while the game is still loading so the menu opens without a hitch. */
  private *practiceRun(pages: Record<string, Page>, groups: Group[]): Generator {
    warmUp();
    const nothing = () => {}, ui = new Ui({ ...this.s }, { ...pages }, { now: () => Date.now(), save: nothing, leave: nothing, discord: nothing, close: nothing });
    ui.sort(groups);
    for (const wide of [this.s.dock, !this.s.dock]) {
      ui.wide = wide;
      for (const page of [...(wide ? [] : ["Home"]), ...groups.map(g => g.pages[0])]) { yield; ui.home(); ui.open(page); ui.build(); ui.paintRings(0); ui.buildLive(); }
    }
    if (this.s.sound) if (this.s.soundId === CRYSTAL) for (const note of NOTES) { const data = yield* pour(note); this.world.prepare?.(this.s.soundId, note, data); yield; }
  }
  private warm: Generator | null;

  private save() {
    // Apply right away so a press feels instant. The file can wait a moment.
    this.slowAt = 0;
    this.hudAt = 0;
    this.look++;
    this.saveAt ||= Date.now() + 700;
  }

  private write() { this.saveAt = 0; this.options.save(JSON.stringify(this.s)); }

  /** Takes everything out of the game again. */
  stop() {
    this.ghost.stop();
    if (this.saveAt) this.write();
    this.menu.destroy();
    this.fx.stop();
    this.gun.stop();
    this.lidar.stop();
    this.checker.clear();
    this.cheats.stop();
    this.tagGun.stop();
    this.fun.stop();
    this.games.stop();
    this.kills.stop();
    this.knives.stop();
    this.emotes.stop();
    this.peers.stop();
    this.world.listen(false);
    for (const layer of [...[...this.tags.values()].map(t => t.layer), ...this.spare, this.hudLayer, this.over]) layer?.destroy();
    this.tags.clear();
    this.spare = [];
    this.hudLayer = this.over = null;
    this.greeter.stop();
    this.wheel.stop();
    this.wrist.stop();
    this.practice.stop();
    const now = Date.now();
    this.rest = {};
    this.part("sharing", now, () => { if (this.world.can("share")) for (const c of this.channels) if (c.sent !== null) this.world.announce(null, c.name); });
    this.part("capes", now, () => this.capes.stop());
    this.part("scenery", now, () => this.scenery(false));
    this.part("own sky", now, () => this.skies.stop());
    this.part("map light", now, () => this.light.stop());
    this.part("boards", now, () => this.world.setBoards(null, ""));
    this.part("maps", now, () => this.world.forget?.());
    this.part("soundboard", now, () => this.clips.stop(now));
    this.part("sounds", now, () => this.world.quiet());
    this.part("performance", now, () => this.perf.stop());
    this.part("sky", now, () => { this.world.setTime(null); this.world.setRain(null); });
  }

  private leave() { this.hush(); this.ui.say(!this.room ? "You are not in a room" : this.world.leave() ? "Leaving" : "Could not leave"); }

  private join(code: string) {
    if (this.room?.code === code) return this.ui.say("You are already there");
    this.hush();
    this.ui.say(this.world.join(code) ? (codeHidden(this.s) ? "Joining" : `Joining ${code}`) : "Could not join");
  }

  /** Call this once per frame after the game moved everything. */
  frame() {
    const begin = Date.now();
    this.frames++;
    if (begin - this.countedAt >= 500) {
      const passed = begin - this.countedAt;
      this.fps = this.ui.fps = Math.round((this.frames * 1000) / passed);
      this.cost = this.spent / this.frames;
      this.frames = 0;
      this.spent = 0;
      this.countedAt = begin;
    }
    if (begin < (this.rest.all ?? 0)) return;
    const ready = this.part("game", begin, () => this.world.begin(begin, this.fps));
    if (!ready) {
      this.rest.all = begin + 500; this.wasReady = false;
      this.part("ghost off", begin, () => this.ghost.rollback());
      this.part("tag gun off", begin, () => this.tagGun.pause());
      // Nobody knows what room comes next.
      this.part("soundboard", begin, () => this.clips.stop(begin));
      if (this.allowed) { this.allowed = false; this.part("practice", begin, () => this.practice.stop()); this.part("scenery", begin, () => this.scenery(false)); this.part("map light", begin, () => this.light.stop()); this.part("lidar", begin, () => this.lidar.stop()); }
      return;
    }
    if (!this.wasReady) { this.wasReady = true; if (!this.readyAt) { this.readyAt = begin; this.greeter.ask(this.hello, begin); } log("in the game and everything is hooked up"); }
    // Only one little step every few frames and none once you use the menu.
    if (this.warm) { if (this.menu.visible) this.warm = null; else if (this.frames % 2 === 0 && this.part("warm up", begin, () => !this.warm!.next().done) !== true) this.warm = null; }
    if (this.saveAt && begin >= this.saveAt) this.write();
    if (begin >= this.slowAt) {
      this.slowAt = begin + SLOW;
      this.part("players", begin, () => this.watch(begin));
      this.part("sky", begin, () => this.sky());
      this.part("performance", begin, () => { this.perf.watch(begin, this.fps); this.fx.share = this.lidar.share = this.perf.share; this.menu.calm = this.perf.calm; });
    }
    this.part("music", begin, () => this.music.frame(begin));
    this.part("room check", begin, () => this.gate(begin));
    this.part("sharing", begin, () => this.share(begin));
    this.part("scenery", begin, () => this.scenery(this.allowed));
    this.part("soundboard", begin, () => { if (this.menu.visible && this.ui.page === "Soundboard") this.clips.look(begin); this.clips.frame(begin); });
    this.part("own sky", begin, () => { if (this.menu.visible && this.ui.page === "Skies") this.skies.look(begin); this.skies.frame(begin, (begin - this.last) / 1000); });
    if (this.part("map light", begin, () => { this.light.frame(begin, this.allowed); return true; }) !== true) this.part("map light off", begin, () => this.light.stop());
    this.part("boards", begin, () => this.world.setBoards(this.s.boards ? "LIBPASTE CLIENT V2" : null, this.s.boardText));
    this.part("practice", begin, () => this.practice.frame(begin, this.allowed, this.players, this.world.head()));
    this.part("menu", begin, () => this.menu.frame(begin));
    // Everyone sees once what this menu is not.
    if (this.menu.visible && !this.shown && !this.s.told) this.ui.open("Heads Up");
    this.shown = this.menu.visible;
    this.part("wheel", begin, () => this.wheel.frame(begin));
    if (this.part("music watch", begin, () => { this.wrist.frame(begin, (this.menu.visible && !this.s.dock) || this.wheel.visible); return true; }) !== true) this.part("music watch off", begin, () => this.wrist.stop());
    this.fx.beam = null;
    this.part("movement", begin, () => { if (this.s.gun) this.checker.frame(begin, this.players); else this.checker.clear(); });
    this.part("checker", begin, () => { this.gun.frame(this.players, begin, this.tapping); this.fx.beam = this.gun.beam; });
    if (this.part("lidar", begin, () => { this.lidar.frame(begin, this.allowed, this.players, side => this.tapping(side) || (!!this.gun.beam && side === (this.s.rightHand ? "left" : "right")), side => this.s.gun && side === (this.s.rightHand ? "left" : "right")); return true; }) !== true) this.part("lidar off", begin, () => this.lidar.stop());
    this.part("board games", begin, () => { this.games.frame(begin, this.players, this.room?.code ?? null, this.menu.visible || this.wheel.visible || this.wrist.using("left") || this.wrist.using("right")); if (this.games.beam) this.fx.beam = { ...this.games.beam, spin: 0, mark: null }; });
    this.part("visuals", begin, () => this.fx.frame(begin));
    this.part("cheat mods", begin, () => this.cheats.frame(begin));
    if (this.part("emotes", begin, () => { this.emotes.frame(begin, this.players, this.menu.visible || this.wheel.visible); return true; }) !== true) this.part("emotes off", begin, () => this.emotes.stop());
    this.part("capes", begin, () => this.capes.frame(begin, this.players, this.menu.visible, key => this.emotes.back(key)));
    this.part("knives", begin, () => this.knives.frame(begin, this.players, this.menu.visible, this.menu.visible && !this.s.dock ? (this.s.rightHand ? "right" : "left") : null, this.wheel.visible, key => this.emotes.hides(key)));
    if (this.part("menus of others", begin, () => { this.peers.frame(begin, this.players, !!this.room); return true; }) !== true) this.part("menus of others off", begin, () => this.peers.stop());
    this.part("fun", begin, () => this.fun.frame(begin, this.players, (this.menu.visible && !this.s.dock) || this.games.using(this.s.rightHand ? "right" : "left")));
    this.part("tag gun", begin, () => this.tagGun.frame(begin, this.players, this.menu.visible, this.menu.visible && !this.s.dock && this.s.rightHand));
    this.part("ghost", begin, () => this.ghost.frame(begin));
    this.part("tag feed", begin, () => this.kills.frame(begin, this.players, this.allowed));
    this.part("tags", begin, () => this.drawTags(begin));
    if (this.part("hello", begin, () => { const busy = this.greeter.busy, asked = this.greeter.waiting; this.greeter.frame(begin, this.menu.visible); if (busy !== this.greeter.busy) this.hudAt = 0; if (asked && !this.greeter.waiting && this.hello !== "join") { this.hello = "join"; this.saveAt ||= begin + 700; } return true; }) !== true) this.part("hello off", begin, () => this.greeter.stop());
    this.part("hud", begin, () => this.drawHud(begin));
    this.last = begin;
    const end = Date.now();
    this.spent += end - begin;
    if (this.options.sleep) this.perf.pace(end, this.options.sleep);
  }

  /** True while a hand presses something so its trigger and grip do nothing else. */
  private tapping = (side: Side) => this.menu.pointing(side) || this.games.using(side) || this.wrist.using(side);

  /** Asks a lot so everything on the practice page is gone right away in a public room. */
  private gate(now: number) {
    const wanted = PRACTICE.some(f => this.s[f]) || this.s.killFeed || (this.s.mapLight && this.s.lightWay === 1);
    if (!wanted && !(this.menu.visible && ["Practice", "Map Light", "Soundboard", "Lidar", "Fun"].includes(this.ui.page))) { this.allowed = false; return; }
    if (now < this.gateAt) return;
    this.gateAt = now + 100;
    // Not being sure counts as no. A break in here must never leave it on.
    const before = this.allowed;
    this.allowed = false;
    this.allowed = this.world.room()?.priv === true;
    // Something that rests after an error still has to give everything back.
    if (before && !this.allowed) this.rest.scenery = this.rest.practice = this.rest.lidar = 0;
    if (before !== this.allowed) { this.look++; if (["Practice", "Soundboard", "Lidar", "Fun"].includes(this.ui.page)) this.ui.dirty = true; }
  }

  /** What the room knows about you. Null means nothing and undefined means that a script from before may have left something. */
  /** Both notes that the room gets. sent is undefined while nobody knows what the room has. */
  private channels: { name: string; sent: string | null | undefined; at: number; next: number; tries: number }[] = [TAG, EXTRA, GAME, MENU, PLACE, DANCE].map(name => ({ name, sent: undefined, at: -1e9, next: 0, tries: 0 }));

  /**
   * Tells the room that you use this client and which cape you wear. It only does that while you want it.
   * The tag would come along into the next room so it goes away as soon as you leave.
   */
  private share(now: number) {
    const { s, world } = this;
    for (const c of this.channels) {
      if (now < c.next || (c.sent === null && (c.name === GAME ? !this.games.active : !s.share))) continue;
      c.next = now + 100;
      if (!world.can("share")) { c.next = now + 5000; continue; }
      const room = s.share || c.name === GAME ? world.room() : null, cape = this.capes.mine, tell = room && (room.priv || (s.share && s.sharePubs));
      const want = !tell ? null : c.name === GAME ? this.games.note() : c.name === MENU ? this.menuNote() : c.name === PLACE ? placeFor(this.knives.mine?.fix ?? null) : c.name === DANCE ? danceFor(this.emotes.note) : c.name === TAG ? tagFor(VERSION, cape && !cape.file && world.can("capes") ? cape.id : null, this.knives.mine) : extraFor(s.emoji || null, s.knife ? this.knives.trick : null);
      // Trying on a few capes is only one message. Taking it away never waits.
      if (want === c.sent ? want === null || now - c.at < 4000 : (want !== null || (c.name === MENU && tell)) && now - c.at < (c.name === GAME ? 350 : c.name === MENU || c.name === DANCE ? 500 : 1500)) continue;
      c.at = now;
      if (world.announce(want, c.name)) { c.sent = want; c.tries = 0; continue; }
      // The room needs a moment to answer. When it never does there is no reason to keep asking that often.
      c.sent = undefined;
      c.next = now + (++c.tries > 8 ? 10000 : 400);
    }
  }

  private menuNote(): string | null {
    const hold = this.s.shareMenu ? this.menu.hold : null;
    return hold && menuNote(lookOf(this.ui, this.s, hold));
  }

  /** True while a friend in this room could see your board. */
  private get sharing() { return !!this.room && (this.room.priv || (this.s.share && this.s.sharePubs)) && this.world.can("share"); }

  /** Takes the notes away before you go somewhere else. */
  private hush() { if (!this.world.can("share")) return; for (const c of this.channels) if (c.sent) { this.world.announce(null, c.name); c.sent = undefined; c.at = Date.now(); } }

  /** Things that change what the map looks like for you. */
  private scenery(allowed: boolean) {
    const { s, world } = this;
    world.hideLeaves(allowed && s.noLeaves);
    world.hideFog(allowed && s.noFog);
  }

  private part<T>(name: string, now: number, block: () => T): T | undefined {
    if (now < (this.rest[name] ?? 0)) return undefined;
    try { return block(); } catch (e: any) {
      this.rest[name] = now + REST;
      warnOnce(`${name}: ${e?.message ?? e}`);
      return undefined;
    }
  }

  // ---- players and room -------------------------------------------------------------------------------------------

  private watch(now: number) {
    const { s } = this, before = this.room?.code ?? null;
    this.room = this.world.room();
    const code = this.room?.code ?? null;
    if (code !== before) {
      this.roomSince = now;
      this.checker.clear();
      this.known = null;
      this.greeted.clear();
      if (code && s.rooms[0] !== code) { s.rooms = [code, ...s.rooms.filter(r => r !== code)].slice(0, 6); this.saveAt ||= now + 700; }
    }
    const looking = this.menu.visible && ["Players", "Player", "Checks", "Friends", "Person", "Note"].includes(this.ui.page);
    let met: string[] = [];
    if (this.world.can("players") && (s.tags || s.boop || s.tagSound || s.killFeed || s.joins || s.leaves || s.gun || s.cmTagGun || looking || (s.friendAlert && s.friends.length) || (s.noteAlert && s.notes.length) || s.soundRing || s.tagDistance || s.tagFlash || (s.lidar && s.lidarPeople && this.allowed) || (s.capeOthers && this.room && this.world.can("capes")) || ((s.knifeOthers || s.emoteOthers || s.menuOthers || s.boardOthers || this.games.active) && this.room))) {
      const all = this.world.players();
      met = all.filter(p => !p.local).map(p => p.name);
      this.players = s.streamer ? this.masks.apply(all) : all;
      // The old names must not show up again after they got hidden.
      if (s.streamer !== this.hidden) { this.hidden = s.streamer; this.known = null; }
      this.alerts(now);
    } else { this.players = []; this.known = null; }
    if (this.room && visit(s, this.room, met, now)) this.saveAt ||= now + 700;
    this.remind(now);
    this.world.listen(s.gun);
    if (s.gun) this.checker.watch(this.players, now);
    if (this.menu.visible && this.ui.page === "Cosmetics") this.capes.wardrobe.look(now); else if (s.cape && s.capeId.startsWith("my ")) this.capes.wardrobe.look(now);
    this.ui.poll();
    if (s.hudTimer) this.timer ??= now; else this.timer = null;
    this.session.watch(code, code && this.world.can("tagged") ? this.world.tagged("me") : null, this.world.head()?.pos ?? null, now - this.watchedAt);
    this.watchedAt = now;
    if (s.breaks !== this.breakFor) { this.breakFor = s.breaks; this.breakAt = now; }
    if (s.breaks && now - this.breakAt >= BREAKS[s.breaks] * 60000) { this.breakAt = now; this.tell("Take a break and drink something", "info", now, 9000); }
  }

  /** Says once after the start where you were before the game went away. */
  private remind(now: number) {
    if (this.reminded || !this.room && now - this.readyAt < 6000) return;
    this.reminded = true;
    const v = this.room ? undefined : visits(this.s)[0];
    if (v?.last && now - v.last < 60 * 60000) this.tell(codeHidden(this.s) ? "Your last room is in Past Codes" : `You were in ${v.code} ${ago(v.last, now).toLowerCase()}`, "info", now, 9000);
  }
  private reminded = false;
  private readyAt = 0;

  private alerts(now: number) {
    const { s, known } = this, here = this.players.filter(p => !p.local);
    // Everyone shows up at once right after joining so that is not news.
    if (known && this.room && now - this.roomSince > 4000) {
      if (s.joins) for (const p of here) if (p.name && !known.has(p.key)) this.tell(`${p.name} joined`, "good", now);
      if (s.leaves) for (const [key, name] of known) if (!here.some(p => p.key === key)) this.tell(`${name} left`, "bad", now);
    }
    // Friends and people with a note count right away even when they were here first.
    if (this.room) for (const p of here) {
      if (!p.id || !p.name || this.greeted.has(p.key)) continue;
      this.greeted.add(p.key);
      const note = s.noteAlert ? noteOf(s, p.id) : "";
      if (s.friendAlert && isFriend(s, p.id)) this.tell(`Your friend ${p.name} is here`, "good", now, 6000);
      if (note) this.tell(`${p.name}: ${note}`, "info", now, 7000);
    }
    // Someone without a name is still loading in and counts once the name is there.
    this.known = new Map(here.map(p => [p.key, p.name || known?.get(p.key) || ""] as const).filter(([, name]) => name));
  }

  private tell(text: string, kind: "good" | "bad" | "info", now: number, stay?: number) {
    this.hud.notify(text, kind, now, stay);
    this.hudAt = 0;
    if (this.s.sound) { if (this.s.soundId === CRYSTAL) this.world.click(CRYSTAL, "left", kind === "bad" ? "back" : "notify"); else this.world.click(3, "left"); }
  }

  /** Asks again all the time because joining a room resets it. */
  private sky() {
    const time = TIME_SLOT[this.s.time], rain = this.allowed && this.s.noFog ? false : this.s.weather === 0 ? null : this.s.weather === 2;
    if ((time !== null || this.time !== null) && this.world.can("time")) { this.world.setTime(time); this.time = time; }
    if ((rain !== null || this.rain !== null) && this.world.can("weather")) { this.world.setRain(rain); this.rain = rain; }
  }

  // ---- nametags ---------------------------------------------------------------------------------------------------

  private drawTags(now: number) {
    const { s } = this;
    if (!s.tags) { this.dropTags(() => true); return; }
    const head = this.world.head();
    if (!head) return;
    const look = palette(themeOf(s), 1), range = TAG_RANGE[s.tagRange], size = TAG_SIZE[s.tagSize];
    let budget = 2;
    for (const p of this.players) {
      if (p.local && !s.tagSelf) continue;
      let tag = this.tags.get(p.key);
      if (tag && !tag.layer.alive) { tag.layer.destroy(); this.tags.delete(p.key); tag = undefined; }
      const spot = this.world.above(p.key), away = spot ? length(sub(spot, head.pos)) : Infinity;
      if (!spot || away > range) { if (tag) { tag.layer.visible = false; tag.seen = now; } continue; }
      if ((tag?.rev !== p.rev || tag.look !== this.look) && budget > 0) {
        const key = tagKey(p, s);
        if (!tag) {
          if (this.tags.size >= TAG_LAYERS) continue;
          let layer = this.spare.pop();
          if (!layer?.alive) layer = new Layer("LibPasteTag", 0, 3000);
          this.tags.set(p.key, tag = { layer, key: "", rev: 0, look: 0, seen: now });
        }
        if (tag.key !== key) {
          // Only a few get drawn per frame so a full room does not cause a hitch.
          budget--;
          tag.layer.upload(drawTag(this.mesh, p, s, look));
          tag.key = key;
        }
        tag.rev = p.rev;
        tag.look = this.look;
      }
      if (!tag?.key) continue;
      tag.seen = now;
      tag.layer.visible = true;
      tag.layer.tf.position = spot;
      tag.layer.tf.rotation = lookAlong(sub(spot, head.pos));
      // Shrinks away near the end of the range instead of popping.
      tag.layer.tf.scale = size * Math.min(1, (range - away) / (range * 0.12));
    }
    this.dropTags(t => t.seen !== now);
  }

  private dropTags(which: (t: Tag) => boolean) {
    for (const [key, tag] of this.tags) {
      if (!which(tag)) continue;
      this.tags.delete(key);
      if (tag.layer.alive) { tag.layer.visible = false; this.spare.push(tag.layer); }
    }
  }

  // ---- hud --------------------------------------------------------------------------------------------------------

  private drawHud(now: number) {
    const { s } = this;
    const { song } = this.music, train = this.practice.out;
    const state = {
      stats: null as string[] | null, mods: s.hudMods ? this.enabled() : [], timer: s.hudTimer && this.timer !== null ? duration(now - this.timer, true) : null, route: train.route, jump: train.jump,
      song: s.music && s.musicHud && song?.playing ? [readable(song.title) || song.app, readable(song.artist)].filter(Boolean).join(" by ") : null,
      feed: this.kills.feed, logo: s.hudLogo ? { glow: !this.greeter.busy } : null,
    };
    const none = this.hud.empty({ ...state, stats: s.hud ? [] : null }, now), over = this.overlay(now), greets = this.greeter.busy;
    if (none && this.hudLayer?.alive) this.hudLayer.visible = false;
    if (none && !greets) this.greeter.hide();
    if (none && !over && !greets) { this.hudRot = null; this.hudFar = HUD_FAR; return; }
    const head = this.world.head();
    if (!head) return;
    // Follows your head a tiny bit late which feels a lot better than being glued to your face.
    const dt = Math.min(0.1, (now - this.last) / 1000), scale = this.world.scale();
    this.hudRot = this.hudRot ? toward(this.hudRot, head.rot, 1 - Math.exp(-dt * 16)) : head.rot;
    this.approach(head.pos, scale, dt);
    for (const layer of [none ? null : this.hudLayer, over]) if (layer) this.follow(layer, head.pos, scale);
    if (none) { if (greets) this.greet(now, head.pos, scale, null); return; }
    if (!this.hudLayer?.alive) { this.hudLayer?.destroy(); this.hudLayer = new Layer("LibPasteHud", 900, 3900); this.hudAt = 0; }
    if (now >= this.hudAt || this.hud.moving(now)) {
      if (s.hud) {
        const battery = s.hudBattery ? this.world.battery() : null, ping = s.hudPing && this.room ? this.world.ping() : null;
        state.stats = [
          s.hudFps ? `${this.fps} FPS` : "", s.hudSpeed ? `${this.speed.toFixed(1)} m/s` : "", ping !== null ? `${ping} ms` : "", s.hudClock ? clock(new Date(now)) : "",
          battery !== null ? `${battery}%` : "", s.hudPlayers && this.room ? `${this.room.players}/${this.room.max}` : "", s.hudRoom && this.room ? (codeHidden(s) ? "Hidden" : this.room.code) : "",
        ].filter(Boolean);
      }
      this.hudLayer.upload(this.hud.draw(state, palette(themeOf(s), 1), now));
      this.hudAt = now + (s.hudTimer || (train.route && this.practice.route.phase === "run") ? 100 : s.hud && s.hudSpeed ? 200 : 500);
    }
    this.hudLayer.visible = true;
    this.follow(this.hudLayer, head.pos, scale);
    this.greet(now, head.pos, scale, this.hud.slot);
    if (greets && !this.greeter.busy) this.hudAt = 0;
  }
  private greet(now: number, eye: V3, scale: number, slot: Spot | null) { this.greeter.draw(now, eye, this.hudRot!, this.hudFar, scale, slot, layer => this.follow(layer, eye, scale)); }

  private follow(layer: Layer, eye: V3, scale: number) {
    layer.tf.position = add(eye, rotate(this.hudRot!, [0, 0, this.hudFar * scale]));
    layer.tf.rotation = this.hudRot!;
    // Smaller when it is closer so it always looks the same.
    layer.tf.scale = 0.001 * this.hudFar * scale;
  }

  /** Slides the HUD in front of a wall and back out again. Its middle and its corners feel for walls and take turns with that. */
  private approach(eye: V3, scale: number, dt: number) {
    for (let i = 0; i < 2; i++) {
      const k = (this.wallTurn = (this.wallTurn + 1) % HUD_RAYS.length), ray = HUD_RAYS[k], n = length(ray), free = this.world.wall(eye, rotate(this.hudRot!, times(ray, 1 / n)), (HUD_FAR + 0.25) * scale * n);
      this.walls[k] = free === null || free >= (HUD_FAR + 0.24) * scale * n ? Infinity : free / n / scale;
    }
    const want = Math.max(HUD_NEAR, Math.min(HUD_FAR, Math.min(...this.walls) * 0.92 - 0.03)), t = 1 - Math.exp(-dt * (want < this.hudFar ? 24 : 5));
    this.hudFar += (want - this.hudFar) * t;
  }

  /** The ring and the graphs. They have their own mesh because they change way more often than the text. */
  private overlay(now: number): Layer | null {
    const { s, allowed } = this, { ring, near, flash } = this.practice.out, speeds = allowed && s.speedGraph, head = speeds || (s.hud && s.hudSpeed) ? this.world.head() : null;
    if (head) this.measure(head.pos, now); else this.track = [];
    if (speeds) this.speedGraph.add(this.speed / this.world.scale(), now); else this.speedGraph.clear();
    // Every single frame counts for the FPS so short drops show up too.
    if (s.fpsGraph) { if (this.last && now > this.last) this.passed.push(now - this.last); if (this.passed.length && this.fpsGraph.add((this.passed.length * 1000) / this.passed.reduce((a, b) => a + b, 0), now)) this.passed = []; } else { this.fpsGraph.clear(); this.passed = []; }
    if (!ring && near === null && !flash && !speeds && !s.fpsGraph) { if (this.over) { this.over.destroy(); this.over = null; } return null; }
    if (!this.over?.alive) { this.over?.destroy(); this.over = new Layer("LibPasteOverlay", 899, 3899); this.overAt = 0; }
    if (now >= this.overAt) {
      this.overAt = now + (flash ? 30 : ring ? 60 : 110);
      const rate = s.fpsGraph ? this.world.rate() ?? 72 : 72;
      this.over.upload(drawOverlay(this.overMesh, { ring, near, flash, speed: speeds ? this.speedGraph.values : null, fps: s.fpsGraph ? { values: this.fpsGraph.values, goal: rate } : null }, palette(themeOf(s), 1)));
    }
    this.over.visible = true;
    return this.over;
  }
  private passed: number[] = [];

  private track: { at: number; pos: V3 }[] = [];
  private speed = 0;
  /** Speed over the last quarter of a second. Teleports do not count. */
  private measure(pos: V3, now: number) {
    const last = this.track.at(-1);
    if (last && length(sub(pos, last.pos)) > 3) this.track = [];
    this.track.push({ at: now, pos });
    while (now - this.track[0].at > 250) this.track.shift();
    const first = this.track[0], time = (now - first.at) / 1000;
    this.speed = time > 0.05 ? length(sub(pos, first.pos)) / time : 0;
  }

  private enabledAt = -1;
  private enabledList: string[] = [];
  /** Names of everything that is on. Only built again when a setting changed. */
  private enabled(): string[] {
    if (this.enabledAt !== this.look) { this.enabledAt = this.look; this.enabledList = this.ui.enabled(); }
    return this.enabledList;
  }
}

