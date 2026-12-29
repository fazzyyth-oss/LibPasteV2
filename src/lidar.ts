import { ball } from "./dome.ts";
import { Il2, log } from "./il2.ts";
import { CHUNK, INPUT, MAX_BALLS, MAX_DOTS, MOVING, OUTPUT, SHADES, SOURCE } from "./lidarc.ts";
import { add, length, rotate, steady, sub, times, type V3 } from "./math.ts";
import { hex, mix, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { dotPicture, isLinear, Layer, linearSteps } from "./unity.ts";
import type { Player, Side, World } from "./world.ts";

/** Pieces of the cloud and the size of one dot in meters. */
export const PIECES = [7, 13, 26], SIZES = [0.005, 0.0075, 0.012];
/** Meters. Players further away get no dots. */
const FAR = 70, PEOPLE = 30;
/** Rays per second. Everything gets less when it takes too long. */
const AUTO = 8000, SPRAY = 2300, SEEN = 110;
/** Milliseconds for one scan from the top to the bottom and until the map is dark. */
const SWEEP = 2200, DARK = 600;
/** Milliseconds per frame. Above the first one it shoots less and below the second one more again. */
const HEAVY = 1.6, EASY = 0.8;
/** The dark goes over the whole game but under everything of ours that got lifted. */
const DARK_ORDER = 5, LIFT = 100;
const NEAR = 0.24;
const DISTANCE = ["#ff4242", "#ff9a2e", "#ffe64a", "#74ff6a", "#3de8ff", "#4a82ff", "#a855ff"], HEIGHT = ["#4a5cff", "#3de8ff", "#74ff6a", "#ffe64a", "#ff7a3c"];

interface Engine {
  input: Float32Array; output: Int32Array; ramp: Float32Array; balls: Float32Array; method: NativePointer; where: Int32Array; verts: NativePointer; colors: NativePointer;
  setup(): void; clear(): void; scan(): void; draw(piece: number): number; live(): number; keep: unknown[];
}
const AT = Object.fromEntries(INPUT.map((n, i) => [n, i])) as Record<(typeof INPUT)[number], number>, OUT = Object.fromEntries(OUTPUT.map((n, i) => [n, i])) as Record<(typeof OUTPUT)[number], number>;

/** Builds the C code once. Everything it uses is memory from here. */
function compile(): Engine {
  const floats = (n: number) => { const at = Memory.alloc(n * 4); return { at, view: new Float32Array(ArrayBuffer.wrap(at, n * 4)) }; }, whole = (n: number) => { const at = Memory.alloc(n * 4); return { at, view: new Int32Array(ArrayBuffer.wrap(at, n * 4)) }; };
  const I = floats(INPUT.length), O = whole(OUTPUT.length), D = floats((MAX_DOTS + 600) * 8), V = Memory.alloc(CHUNK * 48), C = Memory.alloc(CHUNK * 64), R = floats(SHADES * 3), B = floats(MAX_BALLS * 8), METHOD = Memory.alloc(16), W = whole(4);
  const outside = Object.fromEntries(["sinf", "cosf", "sqrtf", "asinf", "floorf"].map(n => [n, Module.getGlobalExportByName(n)]));
  const code = new CModule(SOURCE, { ...outside, il2cpp_runtime_invoke: Il2("il2cpp_runtime_invoke"), I: I.at, O: O.at, D: D.at, V, C, RAMP: R.at, B: B.at, METHOD, WHERE: W.at }) as any;
  // Nobody else runs scripts at the same time so there is no lock to wait for.
  const fn = (name: string, back: "void" | "int", takes: "int"[]) => new NativeFunction(code[name], back, takes, { scheduling: "exclusive" }) as any;
  return {
    input: I.view, output: O.view, ramp: R.view, balls: B.view, method: METHOD, where: W.view, verts: V, colors: C,
    setup: fn("setup", "void", []), clear: fn("clear", "void", []), scan: fn("scan", "void", []), draw: fn("draw", "int", ["int"]), live: fn("live", "int", []), keep: [I, O, D, R, B, W, code],
  };
}

/** Four corners for every dot of a piece. The first one sits far out so the engine never thinks that a piece is out of sight. */
function plan(dots: number) {
  const n = dots * 4, verts = new Float32Array(n * 3), colors = new Float32Array(n * 4), uvs = new Float32Array(n * 2), tris = new Int32Array(dots * 6);
  for (let i = 0; i < dots; i++) { tris.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); uvs.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); }
  verts.set([-5000, -5000, -5000, 5000, 5000, 5000]);
  return { verts, colors, uvs, tris, count: n, indices: tris.length };
}

/** Colors from near to far or from low to high. */
export function shades(kind: number, theme: string): number[] {
  const look = palette(theme, 1), stops = kind === 0 ? DISTANCE.map(c => hex(c)) : kind === 1 ? [mix(look.edge2, hex("#ffffff"), 0.05), look.edge, mix(look.edge, hex("#ffffff"), 0.45)] : kind === 2 ? HEIGHT.map(c => hex(c)) : [hex("#ffffff"), hex("#cfd6ff")];
  return Array.from({ length: SHADES }, (_, i) => { const at = (i / (SHADES - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(at)); return mix(stops[k], stops[k + 1], at - k).slice(0, 3); }).flat();
}

/**
 * The whole map goes dark and turns into dots. It only finds what a straight line from your eyes or hands can reach.
 * A wall is always in the way so it never shows anyone that you could not see.
 */
export class Lidar {
  private engine: Engine | null = null;
  private broken = false;
  private shell: Layer | null = null;
  private live: Layer | null = null;
  /** They come one after another while the cloud gets bigger. */
  private pieces: Layer[] = [];
  private shape = ball();
  private plans = { piece: plan(CHUNK), live: plan(MOVING) };
  private wanted = 0;
  private odd = false;
  /** Pieces with new dots that nobody drew yet. */
  private fresh = new Set<number>();
  private start = 0;
  private last = 0;
  private since = 0;
  private turn = 0;
  private key = "";
  private quality = 1;
  private spent = 0;
  private frames = 0;
  private sweepAt = 0;
  private swept = 0;
  private rest = { auto: 0, view: 0, seen: 0, left: 0, right: 0 };
  private aims: Partial<Record<Side, V3>> = {};
  private grips: Record<Side, boolean> = { left: false, right: false };
  private was: V3 | null = null;
  private calm = 1;
  /** How much may be drawn from 0 to 1. */
  share = 1;

  constructor(private s: Settings, private world: World) {}

  get on() { return !!this.shell; }
  /** Dots that are there right now. */
  get count() { return this.shell ? this.engine?.output[OUT.count] ?? 0 : 0; }

  stop() {
    if (this.shell || this.pieces.length) Layer.lift(0);
    for (const l of [this.shell, this.live, ...this.pieces]) l?.destroy();
    this.shell = this.live = null; this.pieces = []; this.sweepAt = 0; this.was = null; this.aims = {};
  }

  /** One scan of everything around you. */
  sweep(now: number) { this.sweepAt = now; this.swept = 0; }
  clear() { this.engine?.clear(); }

  private build(): Engine | null {
    if (this.engine || this.broken) return this.engine;
    const t = Date.now(), way = this.world.rays();
    if (!way) return null;
    this.broken = true;
    const e = compile();
    e.method.writePointer(way.method); e.where.set([way.point, way.normal, way.distance, way.mask]);
    e.setup(); this.engine = e; this.broken = false;
    log(`lidar built in ${Date.now() - t} ms`);
    return e;
  }

  private open(now: number) {
    this.stop();
    this.shell = new Layer("LibPasteDark", DARK_ORDER, 3200 + DARK_ORDER);
    this.live = this.make("LibPasteScan", DARK_ORDER + 2, this.plans.live);
    this.wanted = PIECES[this.s.lidarDots]; this.fresh.clear();
    Layer.lift(LIFT);
    this.engine!.clear(); this.key = ""; this.since = now; this.last = now; this.start ||= now;
    this.sweep(now + 250);
  }

  private make(name: string, order: number, shape: ReturnType<typeof plan>) {
    const picture = dotPicture(), l = new Layer(name, order, 3200 + order, picture ?? undefined), { uvs, ...bare } = shape;
    l.upload(picture ? shape : bare);
    return l;
  }

  /** Balls that the rays can hit. A gorilla is a head and a body and two arms. */
  private people(players: Player[], eye: V3): number {
    const { world } = this, out = this.engine!.balls;
    let n = 0;
    if (!this.s.lidarPeople) return 0;
    for (const p of players) {
      if (p.local || n + 9 > MAX_BALLS) continue;
      const body = world.body(p.key);
      if (!body || length(sub(body.pos, eye)) > PEOPLE * world.scale()) continue;
      const k = body.size, c = this.paint(mix(p.color, [1, 1, 1, 1], 0.25)), put = (v: V3, r: number) => { const i = n++ * 8; out[i] = v[0]; out[i + 1] = v[1]; out[i + 2] = v[2]; out[i + 3] = r * k; out[i + 4] = c[0]; out[i + 5] = c[1]; out[i + 6] = c[2]; };
      const low = (d: number): V3 => [body.pos[0], body.pos[1] - d * k, body.pos[2]];
      put(body.pos, 0.17); put(low(0.27), 0.17); put(low(0.45), 0.17);
      const from = low(0.24);
      for (const hand of world.arms(p.key) ?? []) { const way = sub(hand, from); if (length(way) < 3 * k) for (const t of [0.45, 0.72, 1]) put(add(from, times(way, t)), 0.075); }
    }
    return n;
  }

  /** The numbers have to look right in the color space of the game. */
  private paint(c: Rgba | number[]): number[] {
    if (!isLinear()) return [c[0], c[1], c[2]];
    const steps = linearSteps();
    return [0, 1, 2].map(i => steps[Math.max(0, Math.min(1024, Math.round(c[i] * 1024)))]);
  }

  /** allowed is true only in a private room. busy tells when a hand does something else and the grip of one hand can be taken by the checker. */
  frame(now: number, allowed: boolean, players: Player[], busy: (side: Side) => boolean, gripTaken: (side: Side) => boolean) {
    const { s, world } = this;
    if (!s.lidar || !allowed) { if (this.shell || this.pieces.length) this.stop(); return; }
    const head = world.head();
    if (!head || !this.build()) return;
    const begin = Date.now(), e = this.engine!, { input: I, output: O } = e;
    if (O[OUT.broken]) throw new Error("the game does not answer");
    if (!this.shell?.alive || !this.live?.alive || this.wanted !== PIECES[s.lidarDots] || this.pieces.some(l => !l.alive)) this.open(now);
    const size = world.scale(), dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)), power = this.quality * Math.max(0.25, this.share), theme = themeOf(s), key = `${s.lidarColor}|${theme}`;
    this.last = now;
    if (key !== this.key) {
      this.key = key;
      const all = shades(s.lidarColor, theme);
      for (let i = 0; i < SHADES; i++) e.ramp.set(this.paint(all.slice(i * 3, i * 3 + 3)), i * 3);
      I.set(this.paint(mix(palette(theme, 1).edge, [1, 1, 1, 1], 0.35)), AT.lineR);
    }
    I[AT.now] = (now - this.start) / 1000; I[AT.size] = size; I.set(head.pos, AT.headX);
    const front = rotate(head.rot, [0, 0, 1]); I.set(rotate(head.rot, [1, 0, 0]), AT.rightX); I.set(rotate(head.rot, [0, 1, 0]), AT.upX); I.set(front, AT.frontX);
    const cap = this.wanted * CHUNK; I[AT.cap] = cap; I[AT.dot] = SIZES[s.lidarSize] * size; I[AT.far] = FAR * size; I[AT.kind] = +(s.lidarColor !== 0); I[AT.span] = s.lidarColor === 0 ? 11 : s.lidarColor === 1 ? 9 : 16;
    e.where[3] = world.rays()?.mask ?? e.where[3];
    // Standing still needs a lot less.
    const moved = this.was ? length(sub(head.pos, this.was)) / Math.max(0.001, dt) / size : 0; this.was = head.pos;
    this.calm += ((moved > 0.4 ? 1 : 0.4) - this.calm) * Math.min(1, dt * 3);
    const share = (k: keyof Lidar["rest"], perSecond: number) => { this.rest[k] += perSecond * dt * power; const n = Math.floor(this.rest[k]); this.rest[k] -= n; return Math.min(n, 320); };
    const sweeping = this.sweepAt > 0 && now >= this.sweepAt;
    I[AT.around] = s.lidarAuto && !sweeping ? share("auto", AUTO * 0.22 * this.calm) : 0; I[AT.view] = s.lidarAuto && !sweeping ? share("view", AUTO * 0.78 * this.calm) : 0;
    const balls = this.people(players, head.pos); I[AT.balls] = balls; I[AT.people] = balls ? share("seen", Math.min(900, (balls / 9) * SEEN * 2)) : 0;
    // From the top to the bottom.
    I[AT.from] = I[AT.to] = 0;
    if (sweeping) {
      const all = Math.floor(cap * 0.8), to = Math.min(all, Math.floor(((now - this.sweepAt) / SWEEP) * all));
      I[AT.of] = all; I[AT.from] = this.swept; I[AT.to] = this.swept = Math.min(to, this.swept + 400);
      if (this.swept >= all) this.sweepAt = 0;
    }
    // Your hands.
    I[AT.spread] = 0.17;
    for (const side of ["left", "right"] as const) {
      const hand = world.hand(side), at = side === "left" ? AT.leftX : AT.rightHX, press = world.squeeze(side), free = !busy(side), dir = this.aims[side] = steady(this.aims[side] ?? null, rotate(hand.rot, [0, 0, 1]), dt || 1);
      I.set(add(hand.pos, times(dir, 0.05 * size)), at); I.set(dir, at + 3); I[at + 6] = free && press.trigger > 0.3 ? share(side, SPRAY * press.trigger) : 0;
      const grip = press.grip > (this.grips[side] ? 0.4 : 0.75);
      if (grip && !this.grips[side] && free && !gripTaken(side) && !this.sweepAt) { this.sweep(now); if (s.haptics) world.buzz(side); }
      this.grips[side] = grip;
    }
    const before = O[OUT.head];
    e.scan();
    // The pieces have to turn so all of the dots look at you again and again.
    if (O[OUT.hits]) for (let p = Math.floor(before / CHUNK) % this.wanted, last = Math.floor(((O[OUT.head] || cap) - 1) / CHUNK), k = 0; k < this.wanted; k++, p = (p + 1) % this.wanted) { this.fresh.add(p); if (p === last) break; }
    if (this.fresh.size && this.pieces.length < Math.min(this.wanted, Math.max(...this.fresh) + 1)) this.pieces.push(this.make("LibPasteDots", DARK_ORDER + 1, this.plans.piece));
    else {
      // One frame shows new dots and the next one turns an old piece.
      this.odd = !this.odd;
      let p: number;
      if (this.fresh.size && (this.odd || !this.pieces.length)) { p = this.fresh.values().next().value!; this.fresh.delete(p); } else p = this.turn = (this.turn + 1) % Math.max(1, this.pieces.length);
      const l = this.pieces[p];
      if (l && (e.draw(p) || l.visible)) { l.stream(e.verts, e.colors); l.visible = true; }
    }
    e.live(); this.live!.stream(e.verts, e.colors); this.live!.visible = true;
    this.dark(now, head.pos);
    this.spent += Date.now() - begin;
    if (++this.frames >= 60) {
      const cost = this.spent / this.frames;
      if (cost > HEAVY) this.quality = Math.max(0.2, this.quality * 0.75); else if (cost < EASY) this.quality = Math.min(1, this.quality + 0.05);
      this.frames = this.spent = 0;
    }
  }

  /** The lights go out. */
  private dark(now: number, eye: V3) {
    const l = this.shell!, k = Math.min(1, (now - this.since) / DARK), { colors, count } = this.shape;
    if (this.shade !== k || !l.visible) {
      this.shade = k;
      for (let i = 0; i < count; i++) { colors[i * 4] = colors[i * 4 + 1] = colors[i * 4 + 2] = 0; colors[i * 4 + 3] = k; }
      const { uvs, ...bare } = this.shape;
      if (l.visible) l.recolor(bare); else l.upload(bare);
    }
    l.visible = true; l.tf.position = eye; l.tf.scale = Math.max(NEAR * this.world.scale(), this.world.sight().near * 2.6);
  }
  private shade = -1;
}
