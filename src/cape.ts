import { ownerCape } from "./owners.ts";
import { PICS } from "./capepics.ts";
import { attempt, log, type Ref } from "./il2.ts";
import { add, length, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { hex, type Rgba } from "./mesh.ts";
import { fromBase64, openPng, sizeOf } from "./png.ts";
import type { Settings } from "./state.ts";
import { dropTexture, Layer, shapeOf, texture } from "./unity.ts";
import type { Player, World } from "./world.ts";

export interface Cape {
  id: string; name: string; tip: string;
  swatch: [Rgba, Rgba];
  /** Colour of the inside. */
  lining: Rgba;
  /** Name of the file when it is one of your own pictures. */
  file?: string;
}

/** These come with the menu so everyone who has it can see them on you. */
export const CAPES: Cape[] = [
  { id: "claude", name: "Claude", tip: "White with the logo", swatch: [hex("#ffffff"), hex("#d97757")], lining: hex("#d97757") },
  { id: "bread", name: "Bread Cat", tip: "A cat with a slice of bread", swatch: [hex("#e2c39d"), hex("#a8713f")], lining: hex("#8a5a34") },
  { id: "libpaste", name: "LibPaste Cat", tip: "The LibPaste cat", swatch: [hex("#a58f7c"), hex("#463a32")], lining: hex("#3a2f28") },
];

/** What the menu may read. All of it is in the folder of the game. */
export interface Shelf { read(name: string): string | undefined; bytes?(name: string): Uint8Array | undefined }
const LIST = "libpaste-capes.txt", MAX_FILES = 20, MAX_SIDE = 4096, MAX_BYTES = 12e6;

/** Every cape that there is and the pictures that are open right now. */
export class Wardrobe {
  /** Your own pictures. */
  mine: Cape[] = [];
  private open = new Map<string, Ref | null>();
  private readAt = -1e9;

  constructor(private shelf: Shelf, private tell: (text: string) => void = () => {}) {}

  /** run-android.sh writes a list with one line per picture. */
  look(now: number) {
    if (now - this.readAt < 10000) return;
    this.readAt = now;
    const out: Cape[] = [], used = new Set<string>();
    for (const line of (this.shelf.read(LIST) ?? "").split("\n").slice(0, MAX_FILES)) {
      const m = /^(libpaste-cape-\d{1,2}\.(?:png|jpg))\|(.+)$/.exec(line.trim());
      if (!m) continue;
      let name = m[2].replace(/[^\x20-\x7e]/g, "").replace(/[_|]+/g, " ").trim().slice(0, 18) || "My Cape";
      while (used.has(name)) name += "+";
      used.add(name);
      out.push({ id: `my ${name}`, name, tip: "Your own picture and only you see it", swatch: [hex("#8f9dff"), hex("#ff8fc7")], lining: hex("#2b2b33"), file: m[1] });
    }
    this.mine = out;
  }

  find(id: string): Cape | null { return CAPES.find(c => c.id === id) ?? this.mine.find(c => c.id === id) ?? null; }

  /** The picture of a cape. Null when it cannot be opened. It only tries once. */
  picture(cape: Cape): Ref | null {
    const old = this.open.get(cape.id);
    if (old !== undefined) return old;
    const made = attempt(`cape ${cape.id}`, () => {
      if (!cape.file) { const file = fromBase64(PICS[cape.id]); return texture(file, () => openPng(file)); }
      const file = this.shelf.bytes?.(cape.file), size = file && file.length < MAX_BYTES ? sizeOf(file) : null;
      if (!file || !size) { this.tell("That picture has to be a PNG or a JPG"); return null; }
      // A giant picture would freeze the game while it opens.
      if (Math.max(size.w, size.h) > MAX_SIDE) { this.tell("That picture is too big"); return null; }
      return texture(file);
    }) ?? null;
    if (made) log(`cape ${cape.file ? "from your folder" : cape.id} is ready`);
    this.open.set(cape.id, made);
    return made;
  }

  /** Closes every picture that nobody wears. */
  keep(ids: Set<string>) {
    for (const [id, ref] of this.open) if (ref && !ids.has(id)) { this.open.delete(id); dropTexture(ref); }
  }
}

/** Where a cape hangs. rot is the way the body faces. */
export interface Spot { pos: V3; rot: Quat; size: number }

const ROWS = 9, COLS = 7, POINTS = ROWS * COLS;
/** Meters at normal size. */
const LONG = [0.42, 0.54, 0.68], WIDE = { top: 0.31, bottom: 0.45 };
/** Width divided by height of the pictures that come with the menu. */
const SHAPE = 0.75;

/** Cloth that hangs from the neck. One chain of points runs down the middle and the rows turn a bit later than the body. */
export class Cloth {
  private p = new Float64Array(ROWS * 3);
  private old = new Float64Array(ROWS * 3);
  private side = new Float64Array(ROWS * 3);
  private at = 0;
  private step0 = 0.014;
  private last: V3 | null = null;
  private speed = 0;
  private time = 0;
  readonly front = { verts: new Float32Array(POINTS * 3), colors: new Float32Array(POINTS * 4), tris: new Int32Array((ROWS - 1) * (COLS - 1) * 6), uvs: new Float32Array(POINTS * 2), count: POINTS, indices: 0 };
  readonly back = { verts: this.front.verts, colors: new Float32Array(POINTS * 4), tris: new Int32Array(this.front.tris.length), count: POINTS, indices: 0 };

  /** shape is the width divided by the height of the picture. What does not fit gets cut off on both sides. */
  constructor(shape: number) {
    const cut = shape > SHAPE ? [SHAPE / shape, 1] : [1, shape / SHAPE];
    for (let i = 0, k = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
      this.front.uvs[k++] = 0.5 + (j / (COLS - 1) - 0.5) * 0.99 * cut[0];
      this.front.uvs[k++] = 0.5 + (0.5 - i / (ROWS - 1)) * 0.99 * cut[1];
    }
  }

  private hang(a: Spot, long: number, right: V3, up: V3, front: V3) {
    for (let i = 0; i < ROWS; i++) for (let c = 0; c < 3; c++) {
      this.p[i * 3 + c] = this.old[i * 3 + c] = a.pos[c] - up[c] * long * (i / (ROWS - 1)) - front[c] * 0.14 * long * (i / (ROWS - 1));
      this.side[i * 3 + c] = right[c];
    }
  }

  /** Moves the cloth. floor is the height of the ground below it. */
  move(a: Spot, now: number, long: number, floor: number | null) {
    const { p, old, side } = this, { size } = a, right = rotate(a.rot, [1, 0, 0]), up = rotate(a.rot, [0, 1, 0]), front = rotate(a.rot, [0, 0, 1]);
    const dt = Math.min(0.034, Math.max(0.004, (now - this.at) / 1000)), gone = this.last ? length(sub(a.pos, this.last)) : Infinity;
    long *= size;
    if (gone > 1.5 * size || now - this.at > 600) { this.hang(a, long, right, up, front); this.speed = 0; }
    else this.speed += (Math.min(6, gone / size / dt) - this.speed) * Math.min(1, dt * 6);
    this.last = a.pos; this.at = now; this.time += dt;
    const keep = (dt / this.step0) * Math.exp(-dt * 3.2), part = long / (ROWS - 1), fall = 9.5 * size * dt * dt, blow = 0.9 * size * dt * dt;
    this.step0 = dt;
    for (let c = 0; c < 3; c++) { old[c] = p[c]; p[c] = a.pos[c]; side[c] = right[c]; }
    for (let i = 1; i < ROWS; i++) {
      const wind = blow * (0.8 + Math.sin(this.time * 1.7 + i * 0.6)), swing = blow * 0.8 * Math.sin(this.time * 1.1 + i * 0.35);
      for (let c = 0, k = i * 3; c < 3; c++, k++) {
        const v = (p[k] - old[k]) * keep;
        old[k] = p[k];
        p[k] += v - front[c] * wind + right[c] * swing;
      }
      p[i * 3 + 1] -= fall;
    }
    for (let round = 0; round < 3; round++) for (let i = 1; i < ROWS; i++) {
      const k = i * 3, dx = p[k] - p[k - 3], dy = p[k + 1] - p[k - 2], dz = p[k + 2] - p[k - 1], n = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      // The last round goes from the top down so it never gets longer than it is.
      const push = (n - part) / n, mine = i === 1 || round === 2 ? push : push * 0.5, other = push - mine;
      p[k] -= dx * mine; p[k + 1] -= dy * mine; p[k + 2] -= dz * mine;
      p[k - 3] += dx * other; p[k - 2] += dy * other; p[k - 1] += dz * other;
      // Your back is in the way.
      const depth = (p[k] - a.pos[0]) * front[0] + (p[k + 1] - a.pos[1]) * front[1] + (p[k + 2] - a.pos[2]) * front[2], rest = -size * (0.012 + 0.05 * Math.min(1, i / 3));
      if (depth > rest) { const d = depth - rest; p[k] -= front[0] * d; p[k + 1] -= front[1] * d; p[k + 2] -= front[2] * d; }
      if (floor !== null && p[k + 1] < floor + 0.02 * size) p[k + 1] = floor + 0.02 * size;
    }
    for (let i = 1; i < ROWS; i++) {
      const k = i * 3, t = 1 - Math.exp(-dt * (20 - (13 * i) / ROWS)); let n = 0;
      for (let c = 0; c < 3; c++) { side[k + c] += (right[c] - side[k + c]) * t; n += side[k + c] ** 2; }
      n = Math.sqrt(n);
      if (n < 0.2) for (let c = 0; c < 3; c++) side[k + c] = right[c]; else for (let c = 0; c < 3; c++) side[k + c] /= n;
    }
  }

  /**
   * Turns the cloth into triangles around the spot where it hangs. Every piece shows the picture from outside and the lining from inside.
   * front is where you look when it is your own cape. A mirror behind you can show it so it only shows the lining where you look right at it.
   */
  draw(a: Spot, eye: V3, lining: Rgba, front: V3 | null) {
    const { p, side, front: f, back: b } = this, { size, pos } = a, { verts } = f, lean = Math.min(1.6, 0.6 + this.speed * 0.35);
    const normal = new Float64Array(ROWS * 3);
    for (let i = 0, v = 0, q = 0; i < ROWS; i++) {
      const k = i * 3, u = Math.max(0, i - 1) * 3, d = Math.min(ROWS - 1, i + 1) * 3, far = i / (ROWS - 1), tx = p[d] - p[u], ty = p[d + 1] - p[u + 1], tz = p[d + 2] - p[u + 2], sx = side[k], sy = side[k + 1], sz = side[k + 2];
      let nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx;
      const n = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= n; ny /= n; nz /= n;
      normal[k] = nx; normal[k + 1] = ny; normal[k + 2] = nz;
      const half = (WIDE.top + (WIDE.bottom - WIDE.top) * far) * size * 0.5, wrap = size * (0.055 * (1 - far) + 0.014), fold = size * (0.003 + 0.016 * far) * lean;
      for (let j = 0; j < COLS; j++) {
        const s = (j / (COLS - 1)) * 2 - 1, wave = s * 4.4 + i * 0.55 - this.time * 2.6, out = fold * Math.sin(wave) - wrap * s * s;
        verts[v++] = p[k] - pos[0] + sx * s * half + nx * out; verts[v++] = p[k + 1] - pos[1] + sy * s * half + ny * out; verts[v++] = p[k + 2] - pos[2] + sz * s * half + nz * out;
        // The light comes from above and the folds catch some of it.
        const light = Math.min(1, 0.86 + 0.09 * Math.cos(wave + 0.6) * lean + 0.12 * Math.max(0, ny) - 0.06 * s * s), dark = light * 0.8;
        f.colors[q] = f.colors[q + 1] = f.colors[q + 2] = light;
        b.colors[q] = lining[0] * dark; b.colors[q + 1] = lining[1] * dark; b.colors[q + 2] = lining[2] * dark;
        f.colors[q + 3] = b.colors[q + 3] = 1; q += 4;
      }
    }
    f.indices = b.indices = 0;
    for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < COLS - 1; j++) {
      const c = (i * COLS + j) * 3, o = c + COLS * 3 + 3, x = eye[0] - pos[0] - (verts[c] + verts[o]) / 2, y = eye[1] - pos[1] - (verts[c + 1] + verts[o + 1]) / 2, z = eye[2] - pos[2] - (verts[c + 2] + verts[o + 2]) / 2, k = i * 3;
      const outside = x * normal[k] + y * normal[k + 1] + z * normal[k + 2] > 0, seen = !front || -(x * front[0] + y * front[1] + z * front[2]) > 0.75 * Math.sqrt(x * x + y * y + z * z), m = outside || !seen ? f : b, t = m.tris, a0 = i * COLS + j;
      let n = m.indices;
      t[n++] = a0; t[n++] = a0 + 1; t[n++] = a0 + COLS + 1; t[n++] = a0; t[n++] = a0 + COLS + 1; t[n++] = a0 + COLS;
      m.indices = n;
    }
  }
}

interface Worn { cape: string; cloth: Cloth; pic: Layer; lining: Layer; seen: number; turn: number; floor: number | null }
/** Meters. Further away than this the capes of others are gone. */
const FAR = 26, SHOW = 7000, OTHERS = 8;
const GAP = [-0.035, 0, 0.05], HIGH = [-0.06, 0, 0.05];

/** What someone shares comes before the one that an owner always has. */
const worn = (p: Player): string | null => p.client?.cape ?? ownerCape(p.id);

/** Every cape that is somewhere around you. */
export class Capes {
  private worn = new Map<string, Worn>();
  private until = 0;
  private able = false;
  private place: { pos: V3; rot: Quat } | null = null;

  constructor(private s: Settings, private world: World, readonly wardrobe: Wardrobe) {}

  /** The one on your back. */
  get mine(): Cape | null { return this.s.cape ? this.wardrobe.find(this.s.capeId) ?? (this.s.capeId.startsWith("my ") ? null : CAPES[0]) : null; }

  /** Hangs your cape in front of you for a moment because nobody can see their own back. */
  show(now: number) { this.until = now + SHOW; this.place = null; }

  stop() {
    for (const w of this.worn.values()) { w.pic.destroy(); w.lining.destroy(); }
    this.worn.clear();
    this.until = 0;
    this.wardrobe.keep(new Set());
  }

  /** danced says where the back of someone is who dances right now. */
  frame(now: number, players: Player[], aside: boolean, danced: (key: string) => Spot | null = () => null) {
    const { s, world } = this, mine = this.mine, others = s.capeOthers ? players.filter(p => !p.local && CAPES.some(c => c.id === worn(p))).slice(0, OTHERS) : [];
    const head = (mine || others.length) && (this.able ||= world.can("capes")) ? world.head() : null;
    if (head) {
      if (mine) {
        const spot = world.back("me");
        if (spot) this.wear("me", mine, { ...spot, pos: add(spot.pos, rotate(spot.rot, times([0, HIGH[s.capeHigh], -GAP[s.capeGap]], spot.size))) }, now, head.pos, rotate(head.rot, [0, 0, 1]));
        if (now < this.until) this.stand(mine, now, head, aside);
        // The copy of you that dances wears it too.
        const twin = danced("copy"); if (twin) this.wear("copy", mine, { ...twin, pos: add(twin.pos, rotate(twin.rot, times([0, HIGH[s.capeHigh], -GAP[s.capeGap]], twin.size))) }, now, head.pos, null);
      }
      for (const p of others) {
        const spot = danced(p.key) ?? world.back(p.key), away = spot ? length(sub(spot.pos, head.pos)) : Infinity;
        if (spot && away < FAR * world.scale()) this.wear(p.key, this.wardrobe.find(worn(p)!)!, spot, now, head.pos, null, away / world.scale());
      }
    }
    let gone = false;
    for (const [key, w] of this.worn) if (w.seen !== now) { w.pic.destroy(); w.lining.destroy(); this.worn.delete(key); gone = true; }
    if (gone) this.wardrobe.keep(new Set([...this.worn.values()].map(w => w.cape)));
  }

  /** A cape without a gorilla that turns a little from side to side. */
  private stand(cape: Cape, now: number, head: { pos: V3; rot: Quat }, aside: boolean) {
    const size = this.world.scale();
    if (!this.place) {
      const f = rotate(head.rot, [0, 0, 1]), yaw = Math.atan2(f[0], f[2]) + (aside ? 0.68 : 0), dir: V3 = [Math.sin(yaw), 0, Math.cos(yaw)], free = this.world.wall(head.pos, dir, 1.7 * size) ?? 9;
      this.place = { pos: add(head.pos, add(times(dir, Math.max(0.45 * size, Math.min(1.2 * size, free - 0.3 * size))), [0, 0.22 * size, 0])), rot: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] };
    }
    const t = now / 1000, turn = Math.sin(t * 1.2) * 0.22, [, y, , w] = this.place.rot, rot: Quat = [0, y * Math.cos(turn) + w * Math.sin(turn), 0, w * Math.cos(turn) - y * Math.sin(turn)];
    this.wear("show", cape, { pos: add(this.place.pos, rotate(this.place.rot, [Math.sin(t * 2.1) * 0.05 * size, 0, 0])), rot, size }, now, head.pos, null);
  }

  private wear(key: string, cape: Cape, spot: Spot, now: number, eye: V3, front: V3 | null, away = 0) {
    let w = this.worn.get(key);
    if (w && (w.cape !== cape.id || !w.pic.alive || !w.lining.alive)) { w.pic.destroy(); w.lining.destroy(); this.worn.delete(key); w = undefined; }
    if (!w) {
      const picture = this.wardrobe.picture(cape);
      if (!picture) return;
      this.worn.set(key, w = { cape: cape.id, cloth: new Cloth(shapeOf(picture)), pic: new Layer("LibPasteCape", -3, 2950, picture), lining: new Layer("LibPasteCape", -4, 2949), seen: now, turn: 0, floor: null });
    }
    w.seen = now;
    // Far ones move less often because nobody can tell.
    const every = away > 14 ? 3 : away > 6 || key === "me" || this.worn.size > 4 ? 2 : 1, long = LONG[key === "me" || key === "show" || key === "copy" ? this.s.capeSize : 1];
    w.pic.tf.position = w.lining.tf.position = spot.pos;
    if (w.turn++ % every) return;
    if (key !== "show" && w.turn % 4 === 1) { const down = this.world.wall(spot.pos, [0, -1, 0], long * 1.3 * spot.size); w.floor = down === null || down >= long * 1.29 * spot.size ? null : spot.pos[1] - down; }
    w.cloth.move(spot, now, long, w.floor);
    w.cloth.draw(spot, eye, cape.lining, front);
    // Most of the time only one side can be seen.
    for (const [layer, shape] of [[w.pic, w.cloth.front], [w.lining, w.cloth.back]] as const) if ((layer.visible = shape.indices > 0)) layer.upload(shape);
  }
}
