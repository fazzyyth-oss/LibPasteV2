import { INPUT, MAX_VERTS, OUTPUT, RAMP, SOURCE, STEPS } from "./fxc.ts";
import { log } from "./il2.ts";
import { rotate, type V3 } from "./math.ts";
import { hex, mix, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import { FX, type Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { Layer, linearSteps, type RawShape } from "./unity.ts";
import type { World } from "./world.ts";

/** Milliseconds per frame. Above the first one it draws less and below the second one it draws more again. */
const HEAVY = 2.5, EASY = 1.3;
const LOOPS: (readonly string[] | null)[] = [null, ["#ff4d6d", "#ffb84d", "#fff36b", "#5dff8f", "#4dc3ff", "#a66bff"], ["#fff1a8", "#ffb52e", "#ff5a1f", "#d11f1f"], ["#ffffff", "#9be8ff", "#4aa8ff", "#7d8bff"], ["#eaff7a", "#7dff3b", "#1fd165"], ["#ff7ae0", "#8a5bff", "#3f6bff", "#5df0ff"]];

/** Colors of a loop that starts over at the end. */
export function loop(choice: number, theme: string): number[] {
  const look = palette(theme, 1), stops = LOOPS[choice]?.map(c => hex(c));
  return Array.from({ length: STEPS }, (_, i): Rgba => {
    if (!stops) return look.flow(i / STEPS);
    const at = (i / STEPS) * stops.length, k = Math.floor(at);
    return mix(stops[k], stops[(k + 1) % stops.length], at - k);
  }).flatMap(c => c.slice(0, 3));
}

/** The line of the checker gun. mark is the player it points at. */
export interface Beam {
  from: V3; to: V3; spin: number;
  /** How far the way that the hand points is off. The line starts there and bends over. */
  bend?: V3;
  /** lock goes from 0 to 1 while it closes in on someone. */
  mark: { pos: V3; size: number; color: Rgba; lock?: number } | null;
}

interface Engine { input: Float32Array; output: Int32Array; ramps: Float32Array; run: () => void; shape: RawShape; keep: unknown[] }

/** Builds the C code once. Everything it uses is memory from here. */
function compile(): Engine {
  const floats = (n: number) => { const at = Memory.alloc(n * 4); return { at, view: new Float32Array(ArrayBuffer.wrap(at, n * 4)) }; };
  const outside = Object.fromEntries(["sinf", "cosf", "sqrtf", "memcpy", "memmove", "memset"].map(n => [n, Module.getGlobalExportByName(n)]));
  const I = floats(INPUT.length), O = Memory.alloc(OUTPUT.length * 4), V = Memory.alloc(MAX_VERTS * 12), C = Memory.alloc(MAX_VERTS * 16), T = Memory.alloc(MAX_VERTS * 24), R = floats(5 * STEPS * 3), L = floats(1026);
  // The size of its own memory is only known after building it once.
  const link = (S: NativePointer) => new CModule(SOURCE, { ...outside, I: I.at, O, V, C, T, RAMP: R.at, LUT: L.at, S });
  const probe = link(Memory.alloc(8)), size = (new NativeFunction(probe.need, "int", []) as unknown as () => number)();
  probe.dispose();
  const S = Memory.alloc(size), code = link(S);
  L.view.set(linearSteps());
  R.view.set([...loop(1, ""), ...loop(2, "")], 2 * STEPS * 3);
  const output = new Int32Array(ArrayBuffer.wrap(O, OUTPUT.length * 4));
  return { input: I.view, output, ramps: R.view, run: new NativeFunction(code.frame, "void", []) as unknown as () => void, shape: { verts: V, colors: C, tris: T, count: 0, indices: 0 }, keep: [I, O, S, R, L, code] };
}

const AT = Object.fromEntries(INPUT.map((n, i) => [n, i])) as Record<(typeof INPUT)[number], number>;
const CHOSEN = ["trailStyle", "trailColor", "trailLength", "trailWidth", "hitStyle", "fxAmount", "petKind"] as const;

/** Everything that moves and glows. It only draws on your own screen. */
export class Fx {
  private layer: Layer | null = null;
  private engine: Engine | null = null;
  private broken = false;
  private start = 0;
  private last = 0;
  private quality = 1;
  private spent = 0;
  private frames = 0;
  private painted = "";
  private press: V3 | null = null;
  /** Set before every frame that should show the line. */
  beam: Beam | null = null;
  /** How much may be drawn from 0 to 1. The line of the gun always stays. */
  share = 1;

  constructor(private s: Settings, private world: World, private linear: () => boolean) {}

  /** Takes it out of the game. */
  stop() { this.layer?.destroy(); this.layer = null; this.last = 0; this.press = null; }

  /** Little pop on the button that you pressed. */
  pressed(at: V3) { if (this.s.fxClick) this.press = at; }

  private build(): Engine | null {
    if (this.engine || this.broken) return this.engine;
    const t = Date.now();
    this.broken = true;
    this.engine = compile();
    this.broken = false;
    log(`visuals built in ${Date.now() - t} ms`);
    return this.engine;
  }

  frame(now: number) {
    const { s, world } = this;
    if (!(this.share > 0 && FX.some(f => s[f])) && !this.beam) {
      // Gets ready early so the first line does not cause a hitch.
      if (s.gun) { this.build(); if (this.layer?.alive) this.layer.visible = false; } else if (this.layer) this.stop();
      return;
    }
    const head = world.head();
    if (!head || !this.build()) return;
    const begin = Date.now(), { input: I, output: O, ramps, shape } = this.engine!;
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteFx", -1, 3100); }
    const look = `${s.fxColor}/${s.trailColor}/${s.gunColor}/${themeOf(s)}`;
    if (look !== this.painted) { this.painted = look; ramps.set([...loop(s.fxColor, themeOf(s)), ...loop(s.trailColor, themeOf(s))]); ramps.set(loop(s.gunColor, themeOf(s)), RAMP.gun * STEPS * 3); }

    const fresh = now - this.last > 1000;
    if (fresh) this.start = now;
    I[AT.now] = (now - this.start) / 1000;
    I[AT.dt] = fresh ? 0 : Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    I[AT.restart] = +fresh;
    this.last = now;
    I[AT.size] = world.scale();
    I.set(head.pos, AT.headX);
    I.set(rotate(head.rot, [1, 0, 0]), AT.rightX);
    I.set(rotate(head.rot, [0, 1, 0]), AT.upX);
    I.set(rotate(head.rot, [0, 0, 1]), AT.frontX);
    I.set(world.finger("left"), AT.leftTipX);
    I.set(world.finger("right"), AT.rightTipX);
    for (const side of ["left", "right"] as const) { const touch = s.fxHit ? world.touching(side) : null; I[AT[`${side}Touch`]] = touch === null ? -1 : +touch; }
    I[AT.pressed] = +!!this.press;
    if (this.press) { I.set(this.press, AT.pressX); this.press = null; }
    I[AT.linear] = +this.linear();
    I[AT.quality] = Math.min(this.quality, this.share || 1);
    for (const f of FX) I[AT[f]] = this.share > 0 ? +s[f] : 0;
    for (const c of CHOSEN) I[AT[c]] = s[c];
    I[AT.gun] = +!!this.beam;
    if (this.beam) {
      const { from, to, spin, mark } = this.beam;
      I.set(from, AT.gunX); I.set(to, AT.aimX); I[AT.spin] = spin; I[AT.found] = +!!mark; I.set(this.beam.bend ?? [0, 0, 0], AT.bendX); I[AT.lock] = mark?.lock ?? 0;
      if (mark) { I.set(mark.pos, AT.markX); I[AT.markSize] = mark.size; I.set(mark.color.slice(0, 3), AT.markR); }
    }
    this.engine!.run();

    shape.count = O[0];
    shape.indices = O[2];
    this.layer.tf.position = head.pos;
    this.layer.uploadRaw(shape);
    this.layer.visible = true;
    this.spent += Date.now() - begin;
    if (++this.frames >= 60) {
      const cost = this.spent / this.frames;
      if (cost > HEAVY) this.quality = Math.max(0.25, this.quality * 0.75); else if (cost < EASY) this.quality = Math.min(1, this.quality + 0.05);
      this.frames = this.spent = 0;
    }
  }
}
