import type { Cape } from "./cape.ts";
import { alive, attempt, log, type Ref } from "./il2.ts";
import { rotate, type Quat, type V3 } from "./math.ts";
import { fromBase64, sizeOf } from "./png.ts";
import { Blocky } from "./blocky.ts";
import { SKYPICS } from "./skypics.ts";
import type { Settings } from "./state.ts";
import { dropTexture, Layer, texture, type Shape } from "./unity.ts";
import type { World } from "./world.ts";

interface Kind { id: string; name: string; tip: string; /** Seconds from one picture to the next. */ step: number; /** Degrees per second. */ spin: number; stars: number; /** Lowest star. 1 is right above you. */ low: number; shooting?: boolean; /** Made out of shapes and not out of pictures. */ drawn?: boolean }
export const SKIES: Kind[] = [
  { id: "blocks", name: "Block World", tip: "Square clouds and a square sun with day and night", step: 0, spin: 0, stars: 0, low: 0, drawn: true },
  { id: "nebula", name: "Nebula", tip: "Purple space clouds that move", step: 5, spin: 0.25, stars: 420, low: -1 },
  { id: "aurora", name: "Aurora", tip: "Northern lights over the snow", step: 3, spin: 0, stars: 260, low: 0.1 },
  { id: "sunset", name: "Sunset", tip: "Clouds that roll in front of the sun", step: 4, spin: 0, stars: 90, low: 0.5 },
  { id: "meteors", name: "Meteors", tip: "Shooting stars and the milky way", step: 6, spin: 0.3, stars: 480, low: -1, shooting: true },
];

/** After the map and the sky of the engine and before everything that you can see through. */
export const SKY_QUEUE = 2520;
const COLS = 32, ROWS = 16, LIST = "libpaste-skies.txt", MAX_FILES = 12, MAX_SIDE = 4096, MAX_BYTES = 12e6;
/** Meters as long as nobody knows if the sky of the game is gone. */
const NEAR = 160;

/** A ball around you with a 360 picture on the inside. */
export function ball(): Shape & { uvs: Float32Array } {
  const n = (COLS + 1) * (ROWS + 1), verts = new Float32Array(n * 3), uvs = new Float32Array(n * 2), colors = new Float32Array(n * 4).fill(1), tris = new Int32Array(COLS * ROWS * 6);
  for (let r = 0, i = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++, i++) {
    const turn = (c / COLS - 0.5) * Math.PI * 2, up = (0.5 - r / ROWS) * Math.PI;
    verts[i * 3] = Math.cos(up) * Math.sin(turn); verts[i * 3 + 1] = Math.sin(up); verts[i * 3 + 2] = Math.cos(up) * Math.cos(turn);
    uvs[i * 2] = c / COLS; uvs[i * 2 + 1] = 1 - r / ROWS;
  }
  let t = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const a = r * (COLS + 1) + c, b = a + COLS + 1; for (const v of [a, a + 1, b + 1, a, b + 1, b]) tris[t++] = v; }
  return { verts, colors, tris, uvs, count: n, indices: tris.length };
}

const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The same stars every time. */
const dice = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const RIM = 6;

/** Soft little dots with a bright middle. phase tells every star when to blink. */
export function starry(count: number, low: number): Shape & { phase: Float32Array; tone: Float32Array } {
  const roll = dice(count * 7 + 13), points = RIM + 1, verts = new Float32Array(count * points * 3), colors = new Float32Array(count * points * 4), tris = new Int32Array(count * RIM * 3), phase = new Float32Array(count * 2), tone = new Float32Array(count);
  let t = 0;
  for (let s = 0; s < count; s++) {
    const y = low + (1 - low) * roll(), turn = roll() * Math.PI * 2, flat = Math.sqrt(Math.max(0, 1 - y * y)), d: V3 = [flat * Math.sin(turn), y, flat * Math.cos(turn)];
    const x = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), up = cross(d, x), m = roll() ** 3, size = 0.0024 + m * 0.0058, warm = roll(), base = s * points;
    tone[s] = 0.45 + m * 0.55; phase[s * 2] = roll() * 7; phase[s * 2 + 1] = 0.6 + roll() * 2.2;
    for (let p = 0; p < points; p++) {
      const a = (p / RIM) * Math.PI * 2, k = p === RIM ? 0 : size, i = (base + p) * 3, c = (base + p) * 4;
      for (let j = 0; j < 3; j++) verts[i + j] = (d[j] + x[j] * Math.cos(a) * k + up[j] * Math.sin(a) * k) * 0.99;
      colors[c] = 0.72 + warm * 0.28; colors[c + 1] = 0.84 + (1 - Math.abs(warm - 0.5) * 2) * 0.14; colors[c + 2] = 1 - warm * 0.28; colors[c + 3] = p === RIM ? tone[s] : 0;
    }
    for (let p = 0; p < RIM; p++) { tris[t++] = base + RIM; tris[t++] = base + p; tris[t++] = base + ((p + 1) % RIM); }
  }
  return { verts, colors, tris, phase, tone, count: count * points, indices: tris.length };
}

interface Shot { from: V3; way: V3; at: number; time: number }
const SHOTS = 3;
/** Every shooting star is a thin tail with a bright head. */
function streaks(shots: Shot[], now: number): Shape {
  const verts = new Float32Array(shots.length * 9), colors = new Float32Array(shots.length * 12), tris = new Int32Array(shots.length * 3);
  shots.forEach((s, i) => {
    const t = (now - s.at) / s.time, head = t * 0.75, tail = Math.max(0, head - 0.3), side = cross(s.from, s.way), spot = (a: number): V3 => [0, 1, 2].map(j => (s.from[j] * Math.cos(a) + s.way[j] * Math.sin(a)) * 0.98) as V3, a = spot(head), b = spot(tail);
    for (let j = 0; j < 3; j++) { verts[i * 9 + j] = a[j] + side[j] * 0.0028; verts[i * 9 + 3 + j] = a[j] - side[j] * 0.0028; verts[i * 9 + 6 + j] = b[j]; }
    const light = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
    for (let p = 0; p < 3; p++) { const c = i * 12 + p * 4; colors[c] = p === 2 ? 0.4 : 1; colors[c + 1] = p === 2 ? 0.7 : 1; colors[c + 2] = 1; colors[c + 3] = p === 2 ? 0 : light; tris[i * 3 + p] = i * 3 + p; }
  });
  return { verts, colors, tris, count: shots.length * 3, indices: shots.length * 3 };
}

/** Skies that only you see. Two pictures blend into each other all the time so it looks like one that moves. */
export class Skies {
  /** Your own 360 pictures. */
  mine: Pick<Cape, "id" | "name" | "file">[] = [];
  private readAt = -1e9;
  private now: { id: string; kind: Kind | null; files: (() => Uint8Array | null)[]; pictures: Ref[]; layers: Layer[]; stars: Layer | null; since: number; blocks: Blocky | null } | null = null;
  private shape = ball();
  private field: ReturnType<typeof starry> | null = null;
  private shooting: Layer | null = null;
  private shots: Shot[] = [];
  private nextShot = 0;
  private loadAt = 0;
  private turn = 0;
  private bad: string | null = null;

  constructor(private s: Settings, private world: World, private shelf: { read(name: string): string | undefined; bytes?(name: string): Uint8Array | undefined }, private tell: (text: string) => void) {}

  /** run-android.sh writes a list with one line per picture. */
  look(now: number) {
    if (now - this.readAt < 10000) return;
    this.readAt = now;
    const out: typeof this.mine = [], used = new Set<string>();
    for (const line of (this.shelf.read(LIST) ?? "").split("\n").slice(0, MAX_FILES)) {
      const m = /^(libpaste-sky-\d{1,2}\.(?:png|jpg))\|(.+)$/.exec(line.trim());
      if (!m) continue;
      let name = m[2].replace(/[^\x20-\x7e]/g, "").replace(/[_|]+/g, " ").trim().slice(0, 18) || "My Sky";
      while (used.has(name)) name += "+";
      used.add(name);
      out.push({ id: `my ${name}`, name, file: m[1] });
    }
    this.mine = out;
  }

  /** True once there is something to look at. */
  get ready() { return !!this.now && (!!this.now.layers.length || !!this.now.blocks); }

  stop() {
    this.world.hideSky(false);
    const n = this.now;
    this.now = null; this.bad = null;
    if (n) { n.blocks?.stop(); for (const l of [...n.layers, n.stars]) l?.destroy(); for (const p of n.pictures) dropTexture(p); }
    this.shooting?.destroy(); this.shooting = null; this.shots = []; this.field = null;
  }

  private start(id: string, now: number) {
    this.stop();
    const kind = SKIES.find(k => k.id === id) ?? null;
    if (!kind) this.look(now);
    const own = kind ? null : this.mine.find(m => m.id === id);
    if (!kind && !own) { this.bad = id; return; }
    if (kind?.drawn) { this.now = { id, kind, files: [], pictures: [], layers: [], stars: null, since: now, blocks: attempt("blocky sky", () => new Blocky(now, SKY_QUEUE)) ?? null }; if (!this.now.blocks) { this.stop(); this.bad = id; } return; }
    const files = kind ? SKYPICS[id].map(p => () => fromBase64(p)) : [() => {
      const file = this.shelf.bytes?.(own!.file!), size = file && file.length < MAX_BYTES ? sizeOf(file) : null;
      if (!file || !size) { this.tell("That picture has to be a PNG or a JPG"); return null; }
      if (Math.max(size.w, size.h) > MAX_SIDE) { this.tell("That picture is too big"); return null; }
      return file;
    }];
    this.now = { id, kind, files, pictures: [], layers: [], stars: null, since: now, blocks: null };
    this.loadAt = now; this.nextShot = now + 1500; this.turn = 0;
  }

  /** Opens one picture at a time because each of them takes a moment. */
  private load(now: number) {
    const n = this.now!;
    if (!n.files.length || now < this.loadAt) return;
    this.loadAt = now + 250;
    const made = attempt(`sky ${n.kind?.id ?? "of yours"}`, () => { const file = n.files.shift()!(); return file && texture(file, undefined, false, true); });
    if (!made) { const id = n.id; this.stop(); this.bad = id; return; }
    n.pictures.push(made);
    // Every second picture lies on top and fades in and out over the ones below.
    const layer = new Layer("LibPasteSky", n.layers.length % 2 ? -29 : -30, SKY_QUEUE, made);
    layer.upload(this.shape);
    n.layers.push(layer);
    if (n.files.length) return;
    n.since = now;
    if (n.kind) { this.field = starry(n.kind.stars, n.kind.low); n.stars = new Layer("LibPasteStars", -28, SKY_QUEUE + 1); n.stars.upload(this.field); n.stars.visible = true; }
    log(`sky ${n.kind?.id ?? "of yours"} is ready with ${n.layers.length} pictures`);
  }

  frame(now: number, dt: number) {
    const { s, world } = this;
    if (!s.sky || !world.can("capes")) { if (this.now || this.bad) this.stop(); return; }
    if (this.now ? this.now.id !== s.skyId || this.now.layers.some(l => !l.alive) || this.now.blocks?.alive === false || this.now.pictures.some(p => !alive(p)) : this.bad !== s.skyId) this.start(s.skyId, now);
    const n = this.now, head = world.head();
    if (!n || !head) return;
    this.load(now);
    if (!this.now || !this.ready) return;
    world.hideSky(true);
    // As long as the sky of the game could be in the way ours has to be in front of it.
    const far = Math.min(world.skyOpen() ? 3000 : NEAR, world.sight().far * 0.94);
    if (n.blocks) { n.blocks.frame(now, dt, head.pos, far, s.skyTime); return; }
    this.turn += ((n.kind?.spin ?? 0.2) * Math.min(0.1, dt) * Math.PI) / 180;
    const rot: Quat = [0, Math.sin(this.turn / 2), 0, Math.cos(this.turn / 2)];
    const whole = !n.files.length && n.layers.length > 1, beat = whole ? (now - n.since) / ((n.kind?.step ?? 5) * 1000) : 0, at = Math.floor(beat) % n.layers.length, raw = beat % 1, part = raw * raw * (3 - 2 * raw);
    // An even step fades the top one in. An odd one takes it away again over the next picture.
    const under = at % 2 ? (at + 1) % n.layers.length : at, over = whole ? (at % 2 ? at : at + 1) : -1, alpha = at % 2 ? 1 - part : part;
    n.layers.forEach((l, i) => {
      const show = i === under || i === over;
      l.visible = show;
      if (!show) return;
      l.tf.position = head.pos; l.tf.rotation = rot; l.tf.scale = far;
      if (i === over && this.tick % 3 === 0) { const { colors } = this.shape; for (let c = 3; c < colors.length; c += 4) colors[c] = alpha; l.recolor(this.shape); for (let c = 3; c < colors.length; c += 4) colors[c] = 1; }
    });
    if (n.stars) { n.stars.tf.position = head.pos; n.stars.tf.rotation = rot; n.stars.tf.scale = far; if (this.tick % 8 === 4) this.blink(n.stars, now); }
    if (n.kind?.shooting && n.stars) this.shoot(now, head.pos, head.rot, far);
    this.tick++;
  }
  private tick = 0;

  private blink(layer: Layer, now: number) {
    const f = this.field!, t = now / 1000 % 10000;
    for (let i = 0; i < f.tone.length; i++) f.colors[(i * (RIM + 1) + RIM) * 4 + 3] = f.tone[i] * (0.7 + 0.3 * Math.sin(f.phase[i * 2] + t * f.phase[i * 2 + 1]));
    layer.recolor(f);
  }

  private shoot(now: number, pos: V3, rot: Quat, far: number) {
    this.shots = this.shots.filter(s => now - s.at < s.time);
    if (now >= this.nextShot && this.shots.length < SHOTS) {
      // Most of them come down where you look.
      const look = rotate(rot, [0, 0, 1]), turn = Math.atan2(look[0], look[2]) + (Math.random() - 0.5) * 2.6, up = 0.25 + Math.random() * 0.6, from: V3 = [Math.cos(up) * Math.sin(turn), Math.sin(up), Math.cos(up) * Math.cos(turn)], side = Math.random() < 0.5 ? 1 : -1;
      const d: V3 = [Math.cos(turn) * side, -0.6, -Math.sin(turn) * side], k = d[0] * from[0] + d[1] * from[1] + d[2] * from[2];
      this.shots.push({ from, way: unit([d[0] - from[0] * k, d[1] - from[1] * k, d[2] - from[2] * k]), at: now, time: 700 + Math.random() * 700 });
      this.nextShot = now + 500 + Math.random() * 2600;
    }
    if (!this.shots.length) { if (this.shooting) this.shooting.visible = false; return; }
    this.shooting ??= new Layer("LibPasteMeteors", -27, SKY_QUEUE + 2);
    this.shooting.upload(streaks(this.shots, now)); this.shooting.visible = true;
    this.shooting.tf.position = pos; this.shooting.tf.scale = far;
  }
}
