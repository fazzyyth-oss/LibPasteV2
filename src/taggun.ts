import { hex, type Rgba } from "./mesh.ts";
import { add, length, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import type { Settings } from "./state.ts";
import { AwpSound } from "./tagawp.ts";
import { Layer, type Shape } from "./unity.ts";
import type { Palm, Player, World } from "./world.ts";

/** How long a shot takes to settle and how soon the bolt can be worked again. */
const RECOIL_MS = 300, COOLDOWN = 500, WAIT = 800;
/** Meters at normal gorilla size. */
const RANGE = 40;
const MODEL_SCALE = 0.72;
/** Where the gun sits in the grip of the right hand. */
const GRIP: V3 = [0, -0.008, 0.012];
const GRIP_ROT: Quat = [0, 0, 0, 1];
/** Height of the barrel above the grip, for aiming. */
const BARREL_Y = 0.050;
/** The bolt turns and slides around this point on the right side of the receiver. */
const BOLT: V3 = [0.031, 0.062, 0.012];

const OLIVE = hex("#59662f"), OLIVE_DARK = hex("#434d24"), OLIVE_LIGHT = hex("#6d7d3b");
const BLACK = hex("#121417"), DARK = hex("#252a30"), RUBBER = hex("#0a0b0d");
const STEEL = hex("#9aa1aa"), STEEL_DARK = hex("#5a6068");
const LENS = hex("#4d9fbd"), LENS_BACK = hex("#1c3e4d");

const LIGHT: V3 = unit([0.36, 0.82, 0.44]);

function unit(v: V3): V3 {
  const n = length(v) || 1;
  return times(v, 1 / n);
}
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

/** Everything is low poly with flat baked shading so the olive, steel and black parts read clearly. */
class Build {
  private verts: number[] = [];
  private colors: number[] = [];
  private tris: number[] = [];
  constructor(private offset: V3 = [0, 0, 0]) {}

  private point(p: V3, c: Rgba, n: V3) {
    const lit = 0.56 + 0.5 * Math.max(0, dot(unit(n), LIGHT));
    this.verts.push(p[0] - this.offset[0], p[1] - this.offset[1], p[2] - this.offset[2]);
    this.colors.push(Math.min(1, c[0] * lit), Math.min(1, c[1] * lit), Math.min(1, c[2] * lit), c[3]);
  }

  triangle(a: V3, b: V3, c: V3, color: Rgba, normal: V3) {
    const base = this.verts.length / 3;
    this.point(a, color, normal); this.point(b, color, normal); this.point(c, color, normal);
    this.tris.push(base, base + 1, base + 2);
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: Rgba, normal: V3) {
    const base = this.verts.length / 3;
    this.point(a, color, normal); this.point(b, color, normal); this.point(c, color, normal); this.point(d, color, normal);
    this.tris.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: Rgba) {
    this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], color, [-1, 0, 0]);
    this.quad([x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0], color, [1, 0, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [0, 0, 1]);
    this.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], color, [0, 0, -1]);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], color, [0, 1, 0]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], color, [0, -1, 0]);
  }

  /** A convex shape drawn in the z-y plane and given a width along x. */
  prism(points: [number, number][], x0: number, x1: number, color: Rgba) {
    let poly = points.slice();
    let area = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) poly.reverse();
    const at = (p: [number, number], x: number): V3 => [x, p[1], p[0]];
    for (let i = 1; i + 1 < poly.length; i++) {
      this.triangle(at(poly[0], x0), at(poly[i], x0), at(poly[i + 1], x0), color, [-1, 0, 0]);
      this.triangle(at(poly[0], x1), at(poly[i + 1], x1), at(poly[i], x1), color, [1, 0, 0]);
    }
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dz = b[0] - a[0], dy = b[1] - a[1];
      const n = unit([0, -dz, dy]);
      this.quad(at(a, x0), at(b, x0), at(b, x1), at(a, x1), color, n);
    }
  }

  /** A low poly rod between two points. */
  rod(a: V3, b: V3, r0: number, r1: number, sides: number, color: Rgba, capColor: Rgba = color) {
    const axis = unit(sub(b, a));
    const helper: V3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = unit(cross(axis, helper)), v = cross(axis, u);
    const ring = (at: V3, r: number, i: number): V3 => { const t = (i / sides) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return add(at, add(times(u, c * r), times(v, s * r))); };
    for (let i = 0; i < sides; i++) {
      const t = ((i + 0.5) / sides) * Math.PI * 2, n = add(times(u, Math.cos(t)), times(v, Math.sin(t)));
      this.quad(ring(a, r0, i), ring(b, r1, i), ring(b, r1, i + 1), ring(a, r0, i + 1), color, n);
    }
    for (let i = 0; i < sides; i++) {
      this.triangle(a, ring(a, r0, i + 1), ring(a, r0, i), capColor, times(axis, -1));
      this.triangle(b, ring(b, r1, i), ring(b, r1, i + 1), capColor, axis);
    }
  }

  sphere(c: V3, r: number, color: Rgba, sides = 8, rings = 5) {
    const at = (j: number, i: number): V3 => {
      const phi = (j / rings) * Math.PI, theta = (i / sides) * Math.PI * 2;
      return [c[0] + Math.sin(phi) * Math.cos(theta) * r, c[1] + Math.cos(phi) * r, c[2] + Math.sin(phi) * Math.sin(theta) * r];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) {
      const a = at(j, i), b = at(j + 1, i), cc = at(j + 1, i + 1), d = at(j, i + 1), n = unit(sub(add(add(a, b), add(cc, d)), times(c, 4)));
      if (j === 0) this.triangle(a, b, cc, color, n);
      else if (j === rings - 1) this.triangle(a, b, d, color, n);
      else this.quad(a, b, cc, d, color, n);
    }
  }

  done(): Shape {
    const count = this.verts.length / 3;
    return { verts: Float32Array.from(this.verts), colors: Float32Array.from(this.colors), tris: Int32Array.from(this.tris), count, indices: this.tris.length };
  }
}

function makeModels(): { base: Shape; bolt: Shape } {
  const b = new Build();
  // Receiver and top rail, olive green like the AWP body.
  b.box(-0.022, 0.022, 0.004, 0.072, -0.078, 0.155, OLIVE);
  b.box(-0.011, 0.011, 0.072, 0.079, -0.062, 0.148, DARK);
  // Fore-end under the barrel with a trimmed front.
  b.box(-0.020, 0.020, 0.012, 0.058, 0.125, 0.300, OLIVE_LIGHT);
  b.prism([[0.300, 0.012], [0.345, 0.028], [0.345, 0.046], [0.300, 0.058]], -0.019, 0.019, OLIVE);
  // Long black barrel and muzzle brake.
  b.rod([0, BARREL_Y, 0.100], [0, BARREL_Y, 0.558], 0.0092, 0.0086, 10, BLACK);
  b.rod([0, BARREL_Y, 0.552], [0, BARREL_Y, 0.562], 0.0096, 0.0142, 10, BLACK);
  b.rod([0, BARREL_Y, 0.562], [0, BARREL_Y, 0.596], 0.0142, 0.0142, 10, DARK);
  b.rod([0, BARREL_Y, 0.596], [0, BARREL_Y, 0.608], 0.0142, 0.0106, 10, BLACK);

  // Large scope: tube, flared front bell, eyepiece, lenses, turrets and two mounts.
  b.rod([0, 0.120, -0.020], [0, 0.120, 0.205], 0.0185, 0.0185, 12, BLACK);
  b.rod([0, 0.120, -0.090], [0, 0.120, -0.012], 0.0262, 0.0240, 12, BLACK);
  b.rod([0, 0.120, 0.198], [0, 0.120, 0.248], 0.0210, 0.0310, 12, BLACK);
  b.rod([0, 0.120, 0.248], [0, 0.120, 0.292], 0.0310, 0.0310, 12, BLACK);
  b.rod([0, 0.120, 0.292], [0, 0.120, 0.296], 0.0262, 0.0254, 16, BLACK, LENS);
  b.rod([0, 0.120, -0.095], [0, 0.120, -0.090], 0.0222, 0.0222, 14, BLACK, LENS_BACK);
  b.rod([0, 0.137, 0.086], [0, 0.163, 0.086], 0.0102, 0.0102, 10, DARK);
  b.rod([0, 0.163, 0.086], [0, 0.169, 0.086], 0.0078, 0.0078, 10, STEEL);
  b.rod([0.016, 0.120, 0.086], [0.043, 0.120, 0.086], 0.0094, 0.0094, 10, DARK);
  b.rod([-0.016, 0.120, 0.086], [-0.037, 0.120, 0.086], 0.0084, 0.0084, 10, DARK);
  for (const z of [0.012, 0.128]) {
    b.box(-0.020, 0.020, 0.078, 0.102, z - 0.014, z + 0.014, DARK);
    b.box(-0.026, 0.026, 0.096, 0.122, z - 0.009, z + 0.009, STEEL_DARK);
  }

  // Distinct AWP stock: lower beam, skeleton/thumbhole gap, upper cheek bar, riser, butt pad.
  b.prism([[-0.075, -0.055], [-0.075, 0.016], [-0.275, 0.016], [-0.275, -0.026]], -0.019, 0.019, OLIVE);
  b.box(-0.019, 0.019, 0.050, 0.069, -0.265, -0.070, OLIVE);
  b.box(-0.016, 0.016, 0.069, 0.081, -0.230, -0.090, BLACK);
  b.box(-0.020, 0.020, -0.028, 0.062, -0.280, -0.252, OLIVE_DARK);
  b.prism([[-0.285, -0.042], [-0.297, -0.034], [-0.297, 0.070], [-0.285, 0.078]], -0.022, 0.022, RUBBER);
  // Pistol grip, trigger guard and trigger.
  b.prism([[-0.055, 0.006], [0.015, 0.006], [0.000, -0.090], [-0.035, -0.090]], -0.020, 0.020, OLIVE_DARK);
  b.box(-0.006, 0.006, -0.036, -0.030, 0.012, 0.074, DARK);
  b.box(-0.006, 0.006, -0.036, 0.004, 0.068, 0.074, DARK);
  b.box(-0.0035, 0.0035, -0.030, -0.002, 0.036, 0.041, STEEL_DARK);
  // Box magazine ahead of the trigger.
  b.box(-0.017, 0.017, -0.078, -0.010, 0.072, 0.118, DARK);
  b.box(-0.018, 0.018, -0.084, -0.075, 0.070, 0.120, BLACK);

  // Bolt: silver body on the right, a raised handle and a round knob.
  const bolt = new Build(BOLT);
  bolt.rod([0.028, 0.053, -0.022], [0.028, 0.053, 0.050], 0.0076, 0.0076, 8, STEEL, STEEL_DARK);
  bolt.rod([0.030, 0.057, 0.016], [0.056, 0.085, -0.002], 0.0048, 0.0048, 8, STEEL);
  bolt.sphere([0.063, 0.092, -0.006], 0.0108, BLACK, 8, 5);
  return { base: b.done(), bolt: bolt.done() };
}

function smooth(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

interface Pending { key: string; at: number; }

/** The local-only AWP in your right hand. Pulling the trigger asks the real game mode to tag the player along the barrel. */
export class TagGun {
  private base: Layer | null = null;
  private bolt: Layer | null = null;
  private models: { base: Shape; bolt: Shape } | null = null;
  private active = false;
  private held = true;
  private lastShot = -1e9;
  private shotAt = -1e9;
  private pending: Pending[] = [];

  constructor(private s: Settings, private world: World, private sound: AwpSound) {}

  get on() { return this.active; }

  /** Forgets a shot press while the game is loading so holding the trigger can not fire right away. */
  pause() {
    this.held = true;
    this.pending = [];
    this.hide();
    this.sound.stopVoice();
  }

  frame(now: number, players: Player[], menuOpen: boolean, menuRight: boolean) {
    if (!this.s.cmTagGun) {
      if (this.active) this.disable();
      return;
    }
    if (!this.active && !this.enable()) return;
    const mode = this.s.tagAwpMode === 1 ? 1 : 0;
    this.sound.frame(now, mode);
    this.confirm(now, mode);

    const down = triggerDown(this.world);
    const pressed = down && !this.held;
    this.held = down;
    if (pressed && !menuOpen && now - this.lastShot >= COOLDOWN) {
      const palm = attemptPalm(this.world);
      if (palm) {
        this.lastShot = now;
        this.shotAt = now;
        const pose = placement(palm);
        this.fire(now, palm, pose, players);
      }
    }

    const palm = menuRight ? null : attemptPalm(this.world);
    if (!palm) { this.hide(); return; }
    this.draw(now, palm);
  }

  private enable(): boolean {
    try {
      const models = this.models ??= makeModels();
      if (!this.base?.alive) { this.base?.destroy(); this.base = new Layer("LibPasteTagGun", -2, 2965); this.base.upload(models.base); }
      if (!this.bolt?.alive) { this.bolt?.destroy(); this.bolt = new Layer("LibPasteTagGunBolt", -1, 2966); this.bolt.upload(models.bolt); }
    } catch {
      this.dropLayers();
      this.sound.setActive("gun", false, false);
      return false;
    }
    this.active = true;
    this.held = true;
    this.lastShot = -1e9;
    this.shotAt = -1e9;
    this.pending = [];
    this.hide();
    this.sound.setActive("gun", true);
    return true;
  }

  private disable() {
    this.active = false;
    this.held = true;
    this.pending = [];
    this.shotAt = -1e9;
    this.lastShot = -1e9;
    this.dropLayers();
    this.sound.setActive("gun", false, false);
  }

  stop() {
    this.disable();
    this.sound.setActive("gun", false, false);
  }

  private dropLayers() {
    this.base?.destroy(); this.bolt?.destroy();
    this.base = this.bolt = null;
  }

  private hide() {
    if (this.base) this.base.visible = false;
    if (this.bolt) this.bolt.visible = false;
  }

  /** What the game says about a target right now. Missing classes or methods mean no tag. */
  private fire(now: number, palm: Palm, pose: Placement, players: Player[]) {
    const target = this.pick(players, palm, pose);
    if (!target) return;
    const accepted = this.sound.aroundReport(() => this.world.tag?.(target.key) === true);
    if (!accepted) return;
    this.pending.push({ key: target.key, at: now });
    if (this.pending.length > 4) this.pending.shift();
  }

  /** The AWP shot only sounds after the game itself shows that the target was tagged. */
  private confirm(now: number, mode: number) {
    if (!this.pending.length) return;
    const keep: Pending[] = [];
    for (const p of this.pending) {
      if (this.world.tagged(p.key) === true) this.sound.play(now, mode, "gun");
      else if (now - p.at <= WAIT) keep.push(p);
    }
    this.pending = keep;
  }

  /** The one player closest to the barrel line, ahead, in range and not behind a wall. */
  private pick(players: Player[], palm: Palm, pose: Placement): Player | null {
    const dir = unit(rotate(pose.rot, [0, 0, 1]));
    const origin = add(pose.pos, rotate(pose.rot, times([0, BARREL_Y, 0.02], pose.scale)));
    const reach = RANGE * palm.size;
    let best: { player: Player; score: number; at: number } | null = null;
    for (const p of players) {
      if (p.local) continue;
      if (this.world.tagged(p.key) === true) continue;
      const body = this.world.body(p.key);
      if (!body) continue;
      const size = body.size > 0 ? body.size : palm.size;
      let nearest: { score: number; t: number } | null = null;
      for (let i = 0; i < 4; i++) {
        const at = add(body.pos, [0, -0.17 * i * size, 0]);
        const v = sub(at, origin), t = dot(v, dir);
        if (t < Math.max(0.15 * size, 0.15) || t > reach) continue;
        const off = length(sub(v, times(dir, t)));
        const spread = 0.18 * size + t * 0.015;
        const score = off / spread;
        if (score <= 1 && (!nearest || score < nearest.score)) nearest = { score, t };
      }
      if (!nearest) continue;
      const wall = this.world.wall(origin, dir, nearest.t);
      if (wall !== null && wall < nearest.t - 0.03 * size) continue;
      if (!best || nearest.score < best.score - 1e-6 || (Math.abs(nearest.score - best.score) <= 1e-6 && nearest.t < best.at)) best = { player: p, score: nearest.score, at: nearest.t };
    }
    return best?.player ?? null;
  }

  private draw(now: number, palm: Palm) {
    if (!this.base?.alive || !this.bolt?.alive) { this.hide(); return; }
    const at = placement(palm);
    const t = (now - this.shotAt) / RECOIL_MS;
    let kick = 0, cycle = 0;
    if (t >= 0 && t < 1) {
      kick = t < 0.18 ? t / 0.18 : (1 - smooth((t - 0.18) / 0.82));
      cycle = t < 0.18 ? 0 : t < 0.46 ? smooth((t - 0.18) / 0.28) : t < 0.62 ? 1 : 1 - smooth((t - 0.62) / 0.38);
    }
    const localKick: V3 = [0, 0.006 * kick, -0.045 * kick];
    const pos = add(at.pos, rotate(at.rot, times(localKick, at.scale)));
    const pitch: Quat = [-Math.sin(0.05 * kick), 0, 0, Math.cos(0.05 * kick)];
    const rot = qmul(at.rot, pitch);
    this.base.tf.position = pos;
    this.base.tf.rotation = rot;
    this.base.tf.scale = at.scale;
    this.base.visible = true;

    const boltLocal = add(BOLT, [0, 0, -0.055 * cycle]);
    this.bolt.tf.position = add(pos, rotate(rot, times(boltLocal, at.scale)));
    this.bolt.tf.rotation = qmul(rot, [0, 0, Math.sin(0.6 * cycle / 2), Math.cos(0.6 * cycle / 2)]);
    this.bolt.tf.scale = at.scale;
    this.bolt.visible = true;
  }
}

interface Placement { pos: V3; rot: Quat; scale: number; }

function placement(palm: Palm): Placement {
  const p = palm.fist.place(GRIP, GRIP_ROT);
  return {
    pos: add(palm.pos, rotate(palm.rot, times(p.pos, palm.size))),
    rot: qmul(palm.rot, p.rot),
    scale: palm.size * palm.fist.fit * MODEL_SCALE,
  };
}

function attemptPalm(world: World): Palm | null {
  try { return world.palm("me", "right"); } catch { return null; }
}

function triggerDown(world: World): boolean {
  try { return world.squeeze("right").trigger > 0.5; } catch { return false; }
}
