import { hex, type Rgba } from "./mesh.ts";
import { Mesh3 } from "./mesh3.ts";
import { add, length, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import type { Settings } from "./state.ts";
import { AwpSound } from "./tagawp.ts";
import { Layer, type Shape } from "./unity.ts";
import type { Palm, Player, World } from "./world.ts";

/** How long a shot takes to settle and how soon the bolt can be worked again. */
const RECOIL_MS = 300, COOLDOWN = 500, WAIT = 800;
/** Maximum aiming distance in meters at normal gorilla size. */
const MAX_RANGE = 80;
/** A little slack around the barrel line for hand shake, in meters at normal gorilla size. */
const HIT_RADIUS = 0.30;
/** How far the inside skin sits behind every face, in model units (about 0.7 mm at normal size). */
const INNER_DEPTH = 0.001;
const MODEL_SCALE = 0.72;
/** Where the gun sits in the grip of the right hand. */
const GRIP: V3 = [0, -0.008, 0.012];
const GRIP_ROT: Quat = [0, 0, 0, 1];
/** Height of the barrel above the grip, for aiming. */
const BARREL_Y = 0.050;
/** The solid centre of the muzzle face. */
const MUZZLE_Z = 0.610;
const MUZZLE: V3 = [0, BARREL_Y, MUZZLE_Z];
/** The bolt turns and slides around this point on the right side of the receiver. */
const BOLT: V3 = [0.031, 0.062, 0.012];

/** A gentle kick: at most about 1.7 cm and 1.6 degrees at normal size. */
const RECOIL_BACK = 0.024, RECOIL_UP = 0.003, RECOIL_PITCH = 0.028;
const BOLT_SLIDE = 0.045, BOLT_TURN = 0.45;
const LASER_GLOW = 0.015, LASER_CORE = 0.0065;
const MARKER_RADIUS = 0.050, MARKER_CORE = 0.020;

const OLIVE = hex("#59662f"), OLIVE_DARK = hex("#434d24"), OLIVE_LIGHT = hex("#6d7d3b");
const BLACK = hex("#121417"), DARK = hex("#252a30"), RUBBER = hex("#0a0b0d");
const STEEL = hex("#9aa1aa"), STEEL_DARK = hex("#5a6068");
const LENS = hex("#4d9fbd"), LENS_BACK = hex("#1c3e4d");
const LASER_GLOW_COLOR = hex("#ff100c", 0.32), LASER_CORE_COLOR = hex("#ff2b20", 1);
const MARKER_GLOW_COLOR = hex("#ff100c", 0.38), MARKER_CORE_COLOR = hex("#ff3a2a", 1);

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

  private face(a: V3, b: V3, c: V3, color: Rgba, normal: V3) {
    const base = this.verts.length / 3;
    this.point(a, color, normal); this.point(b, color, normal); this.point(c, color, normal);
    this.tris.push(base, base + 1, base + 2);
  }

  /**
   * Adds a face and its opposite inner face. The outer face is wound to face normal;
   * the inner face is reversed and pushed slightly inside along -normal so neither
   * side z-fights and the lighting normal is opposite on the inside.
   */
  triangle(a: V3, b: V3, c: V3, color: Rgba, normal: V3) {
    const n = unit(normal);
    if (dot(cross(sub(b, a), sub(c, a)), n) < 0) { const t = b; b = c; c = t; }
    this.face(a, b, c, color, n);
    const inset = times(n, INNER_DEPTH);
    this.face(sub(c, inset), sub(b, inset), sub(a, inset), color, times(n, -1));
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: Rgba, normal: V3) {
    const n = unit(normal);
    this.triangle(a, b, c, color, n);
    this.triangle(a, c, d, color, n);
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
  // Long black barrel and muzzle brake, closed with a solid dark end plug.
  b.rod([0, BARREL_Y, 0.100], [0, BARREL_Y, 0.558], 0.0092, 0.0086, 10, BLACK);
  b.rod([0, BARREL_Y, 0.552], [0, BARREL_Y, 0.562], 0.0096, 0.0142, 10, BLACK);
  b.rod([0, BARREL_Y, 0.562], [0, BARREL_Y, 0.596], 0.0142, 0.0142, 10, DARK);
  b.rod([0, BARREL_Y, 0.596], [0, BARREL_Y, MUZZLE_Z], 0.0142, 0.0100, 12, BLACK, RUBBER);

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

interface Placement { pos: V3; rot: Quat; scale: number; }
interface Pending { key: string; at: number; }
interface ShotTarget { player: Player; key: string; point: V3; distance: number; }
interface ShotRay { origin: V3; direction: V3; max: number; wall: number; target: ShotTarget | null; end: V3; }

function raySphere(origin: V3, direction: V3, center: V3, radius: number): number | null {
  const v = sub(center, origin), along = dot(v, direction);
  if (along <= 0) return null;
  const perp2 = dot(v, v) - along * along, r2 = radius * radius;
  if (perp2 > r2) return null;
  const t = along - Math.sqrt(Math.max(0, r2 - perp2));
  return t >= 0 ? t : 0;
}

/** The local-only AWP in your right hand. Pulling the trigger asks the real game mode to tag the player along the barrel. */
export class TagGun {
  private base: Layer | null = null;
  private bolt: Layer | null = null;
  private laser: Layer | null = null;
  private laserMesh = new Mesh3();
  private laserKey = "";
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
    const palm = attemptPalm(this.world);
    if (pressed && !menuOpen && now - this.lastShot >= COOLDOWN && palm) {
      this.lastShot = now;
      this.shotAt = now;
      const pose = placement(palm);
      this.fire(now, palm, pose, players);
    }

    if (menuRight || !palm) { this.hide(); return; }
    this.draw(now, palm, players);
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
    this.dropLaser();
  }

  private dropLaser() {
    this.laser?.destroy();
    this.laser = null;
    this.laserKey = "";
  }

  private hide() {
    if (this.base) this.base.visible = false;
    if (this.bolt) this.bolt.visible = false;
    this.dropLaser();
  }

  /** One ray for both the laser and the shot: solid muzzle point, barrel direction, max range. */
  private cast(players: Player[], palm: Palm, pose: Placement): ShotRay {
    const origin = add(pose.pos, rotate(pose.rot, times(MUZZLE, pose.scale)));
    const direction = unit(rotate(pose.rot, [0, 0, 1]));
    const max = MAX_RANGE * palm.size;
    let wall = max;
    try {
      const hitWall = this.world.wall(origin, direction, max);
      if (typeof hitWall === "number" && Number.isFinite(hitWall) && hitWall >= 0) wall = Math.min(max, hitWall);
    } catch { /* no wall check, aim at max range */ }
    let target: ShotTarget | null = null;
    for (const p of players) {
      if (p.local) continue;
      let body: { pos: V3; size: number } | null = null;
      try { body = this.world.body(p.key); } catch { body = null; }
      if (!body) continue;
      const size = body.size > 0 ? body.size : palm.size, radius = HIT_RADIUS * size;
      let nearest = Infinity;
      for (let i = 0; i < 5; i++) {
        const center = add(body.pos, [0, -0.11 * i * size, 0]);
        const t = raySphere(origin, direction, center, radius);
        if (t !== null && t < nearest) nearest = t;
      }
      if (!Number.isFinite(nearest) || nearest > max || nearest > wall + 1e-5) continue;
      if (!target || nearest < target.distance - 1e-6) {
        target = { player: p, key: p.key, distance: nearest, point: add(origin, times(direction, nearest)) };
      }
    }
    const end = target ? target.point : add(origin, times(direction, wall));
    return { origin, direction, max, wall, target, end };
  }

  /** What the game says about a target right now. Missing classes or methods mean no tag. */
  private fire(now: number, palm: Palm, pose: Placement, players: Player[]) {
    const target = this.cast(players, palm, pose).target;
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

  private draw(now: number, palm: Palm, players: Player[]) {
    if (!this.base?.alive || !this.bolt?.alive) { this.hide(); return; }
    if (!this.laser?.alive) {
      try { this.laser = new Layer("LibPasteTagGunLaser", 4, 2967); this.laserKey = ""; }
      catch { this.dropLaser(); }
    }
    const at = placement(palm);
    const t = (now - this.shotAt) / RECOIL_MS;
    let kick = 0, cycle = 0;
    if (t >= 0 && t < 1) {
      kick = t < 0.18 ? t / 0.18 : (1 - smooth((t - 0.18) / 0.82));
      cycle = t < 0.18 ? 0 : t < 0.46 ? smooth((t - 0.18) / 0.28) : t < 0.62 ? 1 : 1 - smooth((t - 0.62) / 0.38);
    }
    const pos = add(at.pos, rotate(at.rot, times([0, RECOIL_UP * kick, -RECOIL_BACK * kick], at.scale)));
    const angle = RECOIL_PITCH * kick / 2;
    const pitch: Quat = [-Math.sin(angle), 0, 0, Math.cos(angle)];
    const rot = qmul(at.rot, pitch);
    this.base.tf.position = pos;
    this.base.tf.rotation = rot;
    this.base.tf.scale = at.scale;
    this.base.visible = true;

    const boltLocal = add(BOLT, [0, 0, -BOLT_SLIDE * cycle]);
    this.bolt.tf.position = add(pos, rotate(rot, times(boltLocal, at.scale)));
    this.bolt.tf.rotation = qmul(rot, [0, 0, Math.sin(BOLT_TURN * cycle / 2), Math.cos(BOLT_TURN * cycle / 2)]);
    this.bolt.tf.scale = at.scale;
    this.bolt.visible = true;

    const ray = this.cast(players, palm, { pos, rot, scale: at.scale });
    this.drawLaser(ray, palm.size);
  }

  private drawLaser(ray: ShotRay, size: number) {
    const layer = this.laser;
    if (!layer?.alive) return;
    layer.tf.position = ray.origin;
    layer.tf.rotation = [0, 0, 0, 1];
    layer.tf.scale = 1;
    const mesh = this.laserMesh.clear(ray.origin);
    const dir = ray.direction, len = length(sub(ray.end, ray.origin));
    // Start a hair past the muzzle cap so the beam never z-fights with the dark plug.
    const startOffset = 0.0015 * size;
    if (len > startOffset + 1e-4) {
      const start = add(ray.origin, times(dir, startOffset));
      this.beam(mesh, start, ray.end, dir, LASER_GLOW * size, LASER_GLOW_COLOR);
      this.beam(mesh, start, ray.end, dir, LASER_CORE * size, LASER_CORE_COLOR);
    }
    if (ray.target) this.marker(mesh, ray.end, dir, size);
    if (!mesh.count) { layer.visible = false; return; }
    const key = [len, ray.target ? 1 : 0, size, ...sub(ray.end, ray.origin)].map(v => typeof v === "number" ? v.toFixed(4) : v).join();
    if (key !== this.laserKey) { layer.upload(mesh); this.laserKey = key; }
    layer.visible = true;
  }

  private beam(mesh: Mesh3, a: V3, b: V3, dir: V3, width: number, color: Rgba) {
    const helper: V3 = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = unit(cross(dir, helper)), v = unit(cross(dir, u)), off = width / 2;
    for (const axis of [u, v]) {
      const o = times(axis, off), a1 = add(a, o), a2 = sub(a, o), b1 = add(b, o), b2 = sub(b, o);
      mesh.quad(a1, b1, b2, a2, color);
      mesh.quad(a2, b2, b1, a1, color);
    }
  }

  private marker(mesh: Mesh3, at: V3, dir: V3, size: number) {
    const helper: V3 = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = unit(cross(dir, helper)), v = unit(cross(dir, u));
    for (const [a, b] of [[u, v], [v, dir], [dir, u]] as [V3, V3][]) {
      this.square(mesh, at, a, b, MARKER_RADIUS * size, MARKER_GLOW_COLOR);
      this.square(mesh, at, a, b, MARKER_CORE * size, MARKER_CORE_COLOR);
    }
  }

  private square(mesh: Mesh3, c: V3, u: V3, v: V3, half: number, color: Rgba) {
    const a = times(u, half), b = times(v, half);
    const p1 = add(add(c, a), b), p2 = add(sub(c, a), b), p3 = sub(sub(c, a), b), p4 = sub(add(c, a), b);
    mesh.quad(p1, p2, p3, p4, color);
    mesh.quad(p4, p3, p2, p1, color);
  }
}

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
