import type { Quat, V3 } from "./math.ts";
import { qmul } from "./math.ts";

import { Layer, type Shape } from "./unity.ts";

/** Fixed spots of the sun in turns. A quarter is noon. They belong to the names in state.ts. */
const FIXED = [null, 0.17, 0.462, 0.632];
/** Milliseconds for a whole day. */
const DAY = 360000;

type Rgb = [number, number, number];
const c3 = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** The same world every time. */
const dice = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

const TOP = { day: c3("#5f97f5"), night: c3("#0a1026") }, LOW = { day: c3("#b9d7ff"), night: c3("#222c52") };
/** Colors of the sunset from the ground up. */
const DUSK: [number, Rgb][] = [[0, c3("#ffc06a")], [0.1, c3("#ff9150")], [0.26, c3("#f0697a")], [0.5, c3("#9a62ac")], [1, c3("#4a5aa8")]];
const dusk = (y: number): Rgb => { for (let i = 1; i < DUSK.length; i++) if (y <= DUSK[i][0]) return blend(DUSK[i - 1][1], DUSK[i][1], (y - DUSK[i - 1][0]) / (DUSK[i][0] - DUSK[i - 1][0])); return DUSK[4][1]; };

/** What a moment of the day looks like. */
interface Mood { /** 1 is day and 0 is night. */ day: number; /** How strong the sunset is. */ glow: number; /** Where the sun is. */ sun: V3; /** Colors of the ground get multiplied with this. */ light: Rgb; clouds: Rgb }
export function mood(turn: number): Mood {
  const a = turn * Math.PI * 2, up = Math.sin(a), day = clamp(up * 2.3 + 0.42), glow = clamp(1 - Math.abs(up - 0.1) / 0.46) ** 0.9;
  const light = blend([0.27, 0.32, 0.5], [1, 1, 1], day), warm = (c: Rgb, k: number): Rgb => [Math.min(1, c[0] * (1 + 0.14 * k * glow)), c[1] * (1 - 0.2 * k * glow), c[2] * (1 - 0.32 * k * glow)];
  return { day, glow, sun: [Math.cos(a), up, 0], light: warm(light, 1), clouds: warm(blend(light, [1, 1, 1], glow * 0.5), 0.8) };
}

/** Collects squares. */
class Squares {
  readonly verts: number[] = []; readonly base: number[] = []; readonly tris: number[] = [];
  add(a: V3, b: V3, c: V3, d: V3, color: Rgb, alpha = 1, top = alpha) {
    const n = this.verts.length / 3;
    this.verts.push(...a, ...b, ...c, ...d); for (const k of [alpha, alpha, top, top]) this.base.push(...color, k);
    this.tris.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  shape(): Shape { const count = this.verts.length / 3; return { verts: new Float32Array(this.verts), colors: new Float32Array(this.base), tris: new Int32Array(this.tris), count, indices: this.tris.length }; }
}

// ---- the parts ---

const ROWS = [-90, -45, -22, -9, -3, 0, 3, 7, 13, 22, 34, 50, 68, 90].map(d => (d * Math.PI) / 180), COLS = 32;
/** A ball around you with more rows where the sky meets the ground. */
export function shell(): Shape {
  const n = (COLS + 1) * ROWS.length, verts = new Float32Array(n * 3), tris: number[] = [];
  ROWS.forEach((up, r) => { for (let c = 0; c <= COLS; c++) { const t = (c / COLS) * Math.PI * 2, i = (r * (COLS + 1) + c) * 3; verts[i] = Math.cos(up) * Math.cos(t); verts[i + 1] = Math.sin(up); verts[i + 2] = Math.cos(up) * Math.sin(t); } });
  for (let r = 0; r < ROWS.length - 1; r++) for (let c = 0; c < COLS; c++) { const a = r * (COLS + 1) + c, b = a + COLS + 1; tris.push(a, a + 1, b + 1, a, b + 1, b); }
  return { verts, colors: new Float32Array(n * 4).fill(1), tris: new Int32Array(tris), count: n, indices: tris.length };
}
export function paintShell(s: Shape, m: Mood) {
  const top = blend(TOP.night, TOP.day, m.day), low = blend(LOW.night, LOW.day, m.day), flat = Math.hypot(m.sun[0], m.sun[2]) || 1;
  for (let i = 0; i < s.count; i++) {
    const x = s.verts[i * 3], y = Math.max(0, s.verts[i * 3 + 1]), z = s.verts[i * 3 + 2], wide = Math.hypot(x, z) || 1;
    // The sunset mostly glows on the side of the sun.
    const toward = clamp(((x * m.sun[0] + z * m.sun[2]) / (wide * flat)) * 0.5 + 0.5), c = blend(blend(low, top, y ** 0.62), dusk(y), m.glow * (0.22 + 0.78 * toward * toward) * (1 - 0.55 * y));
    s.colors.set(c, i * 4); s.colors[i * 4 + 3] = 1;
  }
}

/** A square that faces you. at is where its middle is and size is half of it. */
function sign(q: Squares, size: number, color: Rgb, alpha: number, side = 1, x = 0, y = 0) { const p = (u: number, v: number): V3 => [side, (y + v) * side, x + u]; q.add(p(-size, -size), p(size, -size), p(size, size), p(-size, size), color, alpha); }
/** The sun on one side and the moon on the other one. */
export function lights(): Shape {
  const q = new Squares(), sun = 0.074, moon = 0.056;
  for (const [k, a] of [[2.5, 0.1], [1.9, 0.16], [1.42, 0.3]] as const) sign(q, sun * k, c3("#ffd76a"), a);
  sign(q, sun, c3("#ffe98f"), 1); sign(q, sun * 0.72, c3("#fffbe0"), 1);
  for (const [k, a] of [[2, 0.06], [1.45, 0.12]] as const) sign(q, moon * k, c3("#9fb8ff"), a, -1);
  sign(q, moon, c3("#cfd8ea"), 1, -1); sign(q, moon * 0.8, c3("#e9eef8"), 1, -1);
  for (const [x, y, k] of [[-0.42, 0.36, 0.2], [0.3, 0.46, 0.13], [0.36, -0.2, 0.26], [-0.32, -0.42, 0.14], [-0.04, 0.02, 0.1]] as const) sign(q, moon * k, c3("#b3bfd6"), 1, -1, x * moon, y * moon);
  return q.shape();
}

/** Little squares all over the sky. */
export function stars(count = 340): Shape {
  const q = new Squares(), roll = dice(77);
  for (let i = 0; i < count; i++) {
    const y = roll() * 2 - 1, t = roll() * Math.PI * 2, f = Math.sqrt(1 - y * y), d: V3 = [f * Math.cos(t), y, f * Math.sin(t)], ref: V3 = Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u: V3 = [ref[1] * d[2] - ref[2] * d[1], ref[2] * d[0] - ref[0] * d[2], ref[0] * d[1] - ref[1] * d[0]]; const l = Math.hypot(...u), k = 0.0016 + roll() ** 3 * 0.0034; u = u.map(v => (v / l) * k) as V3;
    const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], p = (a: number, b: number) => [0, 1, 2].map(j => d[j] + u[j] * a + v[j] * b) as V3, w = 0.75 + roll() * 0.25;
    q.add(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), [w, w, 1], 0.55 + roll() * 0.45);
  }
  return q.shape();
}

const CELL = 0.05, HIGH = 0.17, THICK = 0.02, FIELD = 48, REACH = 0.93;
/** Which squares of the endless field have a cloud. */
const field = (() => {
  const roll = dice(4242), raw = Array.from({ length: FIELD * FIELD }, () => roll()), at = (x: number, z: number) => raw[(((z % FIELD) + FIELD) % FIELD) * FIELD + (((x % FIELD) + FIELD) % FIELD)];
  // Only every fourth spot is random and the ones between are a mix so whole islands come out.
  const soft = (x: number, z: number, s: number) => { const gx = Math.floor(x / s), gz = Math.floor(z / s), fx = x / s - gx, fz = z / s - gz, n = FIELD / s, w = (a: number, b: number) => raw[(((b % n) + n) % n) * FIELD + (((a % n) + n) % n)]; return (w(gx, gz) * (1 - fx) + w(gx + 1, gz) * fx) * (1 - fz) + (w(gx, gz + 1) * (1 - fx) + w(gx + 1, gz + 1) * fx) * fz; };
  return Array.from({ length: FIELD * FIELD }, (_, i) => { const x = i % FIELD, z = Math.floor(i / FIELD); return soft(x, z, 6) * 0.5 + soft(x, z, 3) * 0.32 + at(x, z) * 0.18 > 0.56; });
})();
const cloudy = (x: number, z: number) => field[(((z % FIELD) + FIELD) % FIELD) * FIELD + (((x % FIELD) + FIELD) % FIELD)];
/** Flat boxes above you. Only the sides that you can see from below get made. */
export function clouds(shift: number): Shape {
  const q = new Squares(), n = Math.ceil(REACH / CELL);
  for (let z = -n; z < n; z++) for (let x = -n; x < n; x++) {
    if (!cloudy(x + shift, z)) continue;
    const x0 = x * CELL, z0 = z * CELL, x1 = x0 + CELL, z1 = z0 + CELL, away = Math.hypot(x0 + CELL / 2, z0 + CELL / 2);
    if (away > REACH) continue;
    // The far ones disappear in the haze.
    const a = 0.86 * clamp((REACH - away) / 0.3), y0 = HIGH, y1 = HIGH + THICK;
    q.add([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0.87, 0.88, 0.92], a);
    if (x0 > 0 ? !cloudy(x - 1 + shift, z) : !cloudy(x + 1 + shift, z)) { const e = x0 > 0 ? x0 : x1; q.add([e, y0, z0], [e, y0, z1], [e, y1, z1], [e, y1, z0], [0.94, 0.95, 0.98], a); }
    if (z0 > 0 ? !cloudy(x + shift, z - 1) : !cloudy(x + shift, z + 1)) { const e = z0 > 0 ? z0 : z1; q.add([x0, y0, e], [x1, y0, e], [x1, y1, e], [x0, y1, e], [1, 1, 1], a); }
  }
  return q.shape();
}

/** How many blocks the ground is under you. */
const DEEP = 2;
const DIRT = [c3("#8a5f3f"), c3("#7c5537"), c3("#936848")], TURF = [c3("#6fae45"), c3("#66a23f"), c3("#7aba4e")], STONE = [c3("#8b8d91"), c3("#7f8185"), c3("#96989c")], LEAVES = [c3("#3f7a2c"), c3("#376e27"), c3("#4a8a34")], BARK = [c3("#6b4d2e"), c3("#5e4327")];
const RING = 132, FAR_RING = 176;
/** Hills made out of blocks all around with a few trees on top. */
export function hills(): Shape {
  const q = new Squares(), roll = dice(909), pick = (all: Rgb[]) => all[Math.floor(roll() * all.length)];
  const wave = (t: number, parts: number[][]) => parts.reduce((sum, [n, k, p]) => sum + Math.sin(t * n + p) * k, 0);
  const block = (count: number, far: number, i: number, y: number, color: Rgb, size: number, alpha = 1) => { const s = (k: number, up: number): V3 => { const t = (k / count) * Math.PI * 2; return [Math.cos(t) * far, up, Math.sin(t) * far]; }; q.add(s(i, y), s(i + 1, y), s(i + 1, y + size), s(i, y + size), color, alpha); };
  // The ones in the back are blue because of all the air in between.
  const haze = c3("#9fbfe8"), b2 = (0.95 * Math.PI * 2) / FAR_RING;
  for (let i = 0; i < FAR_RING; i++) { const t = (i / FAR_RING) * Math.PI * 2, h = Math.max(2, Math.round(5.5 + wave(t, [[2, 2.4, 0.4], [5, 1.8, 2], [11, 1.1, 5]]))); for (let y = -1; y < h; y++) block(FAR_RING, 0.95, i, y * b2, blend(blend(pick(STONE), pick(TURF), y === h - 1 ? 0.9 : 0.35), haze, 0.62), b2); }
  const b = (0.9 * Math.PI * 2) / RING, tops: number[] = [];
  for (let i = 0; i < RING; i++) {
    const t = (i / RING) * Math.PI * 2, h = Math.max(1, Math.round(2.3 + wave(t, [[3, 1.5, 1.2], [7, 0.9, 3], [13, 0.6, 0]]))); tops.push(h);
    for (let y = -DEEP; y < h; y++) {
      const last = y === h - 1, near = 0.16;
      block(RING, 0.9, i, y * b, blend(last ? pick(TURF) : h - y < 4 ? pick(DIRT) : pick(STONE), haze, near), b);
      // A bit of grass hangs over the edge.
      if (last) { block(RING, 0.899, i, (y + 0.62) * b, blend(pick(TURF), haze, near * 0.7), b * 0.38); if (roll() < 0.7) { const c = blend(pick(TURF), haze, near); const n = RING * 4; block(n, 0.898, i * 4 + Math.floor(roll() * 4), (y + 0.42) * b, c, b * 0.25); } }
    }
  }
  // The ground goes over everything that is under the horizon.
  const wide = Math.ceil(0.94 / b);
  for (let z = -wide; z < wide; z++) for (let x = -wide; x < wide; x++) {
    const away = Math.hypot(x + 0.5, z + 0.5) * b, y = -DEEP * b - 0.0005;
    if (away < 0.95) q.add([x * b, y, z * b], [(x + 1) * b, y, z * b], [(x + 1) * b, y, (z + 1) * b], [x * b, y, (z + 1) * b], blend(pick(TURF), haze, 0.02 + 0.2 * away ** 2));
  }
  for (let i = 4; i < RING; i += 5 + Math.floor(roll() * 12)) {
    const foot = tops[i], tall = 3 + Math.floor(roll() * 2), dark = (c: Rgb) => blend(c, haze, 0.14);
    for (let y = 0; y < tall; y++) block(RING, 0.892, i, (foot + y) * b, dark(pick(BARK)), b);
    for (const [row, wide] of [[tall - 2, 2], [tall - 1, 2], [tall, 1], [tall + 1, roll() < 0.6 ? 1 : 0]] as const) for (let x = -wide; x <= wide; x++) if (Math.abs(x) < 2 || roll() < 0.8) block(RING, 0.89, i + x, (foot + row) * b, dark(pick(LEAVES)), b);
  }
  return q.shape();
}

// ---- all of it together ---

/** A sky made out of blocks. Everything in here is drawn by the menu and none of it comes from another game. */
export class Blocky {
  private parts: { shell: Layer; stars: Layer; lights: Layer; clouds: Layer; hills: Layer };
  private shell = shell(); private star = stars(); private light = lights(); private hill = hills(); private cloud: Shape;
  private base: Record<"star" | "light" | "hill", Float32Array>;
  private cloudBase: Float32Array;
  private started: number;
  private paintAt = 0;
  private step = 0;
  private drift = 0;
  private shift = 0;
  private shown = -1;

  constructor(now: number, queue: number) {
    this.started = now;
    this.cloud = clouds(0);
    this.base = { star: this.star.colors.slice(), light: this.light.colors.slice(), hill: this.hill.colors.slice() }; this.cloudBase = this.cloud.colors.slice();
    const make = (name: string, order: number, step: number, s: Shape) => { const l = new Layer(name, order, queue + step); l.upload(s); return l; };
    this.parts = { shell: make("LibPasteSky", -30, 0, this.shell), stars: make("LibPasteStars", -29, 1, this.star), lights: make("LibPasteSun", -28, 1, this.light), clouds: make("LibPasteClouds", -27, 2, this.cloud), hills: make("LibPasteHills", -26, 3, this.hill) };
  }

  get alive() { return Object.values(this.parts).every(l => l.alive); }
  stop() { for (const l of Object.values(this.parts)) l.destroy(); }

  private paint(s: Shape, base: Float32Array, light: Rgb, alpha = 1) { const { colors } = s; for (let i = 0; i < base.length; i += 4) { colors[i] = base[i] * light[0]; colors[i + 1] = base[i + 1] * light[1]; colors[i + 2] = base[i + 2] * light[2]; colors[i + 3] = base[i + 3] * alpha; } }

  /** time is the setting with the time of day. */
  frame(now: number, dt: number, pos: V3, far: number, time: number) {
    const p = this.parts, turn = FIXED[time] ?? (0.12 + (now - this.started) / DAY) % 1, m = mood(turn), a = turn * Math.PI, spin: Quat = qmul([Math.sin(0.17), 0, 0, Math.cos(0.17)], [0, 0, Math.sin(a), Math.cos(a)]);
    this.drift += Math.min(0.1, dt) * 0.0046;
    if (this.drift >= CELL) { this.drift -= CELL; this.shift++; this.cloud = clouds(this.shift); this.cloudBase = this.cloud.colors.slice(); this.paint(this.cloud, this.cloudBase, m.clouds, 0.92 + 0.08 * m.day); p.clouds.upload(this.cloud); }
    // One part at a time so no frame has to do all of it.
    if (this.shown !== time) { this.shown = time; this.step = 0; this.paintAt = 0; }
    if (now >= this.paintAt) {
      const slow = time !== 0;
      switch (this.step++ % 4) {
        case 0: paintShell(this.shell, m); p.shell.recolor(this.shell); break;
        case 1: this.paint(this.star, this.base.star, [1, 1, 1], clamp(1 - m.day * 1.5)); p.stars.recolor(this.star); break;
        case 2: this.paint(this.cloud, this.cloudBase, m.clouds, 0.92 + 0.08 * m.day); p.clouds.recolor(this.cloud); break;
        default: this.paint(this.hill, this.base.hill, m.light); p.hills.recolor(this.hill); if (slow) this.paintAt = Infinity; else this.paintAt = now + 400; break;
      }
    }
    for (const l of Object.values(p)) { l.visible = true; l.tf.position = pos; l.tf.scale = far * 0.98; }
    p.stars.visible = m.day < 0.66;
    p.shell.tf.scale = far; p.stars.tf.scale = far * 0.99;
    p.stars.tf.rotation = spin; p.lights.tf.rotation = spin;
    p.clouds.tf.position = [pos[0] - this.drift * far, pos[1], pos[2]];
  }
}

