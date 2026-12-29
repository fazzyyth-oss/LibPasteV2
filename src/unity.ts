import { linearly } from "./fast.ts";
import { alive, attempt, Buffer, bytes, call, classOf, cls, get, hot, list, log, need, numbers, pin, type Fn, type Ref } from "./il2.ts";
import type { Quat, V3 } from "./math.ts";
import type { Picture } from "./png.ts";

/** Triangles that a piece of C code made. indices also counts the ones that have to be cleared. */
export interface RawShape { verts: NativePointer; colors: NativePointer; tris: NativePointer; count: number; indices: number }
/** Anything made of triangles. uvs say which part of a picture every point shows. */
export interface Shape { verts: Float32Array; colors: Float32Array; tris: Int32Array; count: number; indices: number; uvs?: Float32Array }

/** Runs one of the engine's own transform functions. The values go through the numbers that both sides share. */
type Hot = (obj: Ref) => void;

const NAMES = ["get_position", "get_rotation", "set_position", "set_rotation", "set_localScale", "set_localRotation"] as const;
type Name = (typeof NAMES)[number];

/** Direct versions of the calls that run every frame. They skip a lot of work compared to a normal call. */
let fast: Partial<Record<Name, Hot>> | null = null;

function direct(name: Name): Hot | undefined {
  const fn = need("UnityEngine.Transform").fn(`${name}_Injected`);
  // Unity 6 made these static and gives them the engine's own pointer.
  if (!fn || fn.method.parameterCount !== (fn.isStatic ? 2 : 1)) return undefined;
  const { address, isStatic } = fn, handle = fn.method.handle;
  return obj => { if (!hot(address, obj, handle, isStatic)) throw new Error("the object is gone"); };
}

const close = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-4);

/** Compares the direct calls with the normal ones on our own object and only keeps the ones that agree. */
function prepare(obj: Ref) {
  fast = {};
  const P = [1.5, -2.25, 3], Q = [0, 0.6, 0, 0.8], S = [2, 2, 2];
  const checks: [Name, number[], string, string][] = [
    ["get_position", P, "set_position", "get_position"], ["get_rotation", Q, "set_rotation", "get_rotation"],
    ["set_position", P, "set_position", "get_position"], ["set_rotation", Q, "set_rotation", "get_rotation"],
    ["set_localScale", S, "set_localScale", "get_localScale"], ["set_localRotation", Q, "set_localRotation", "get_localRotation"],
  ];
  const good: string[] = [];
  for (const [name, value, setter, getter] of checks) {
    attempt(`fast ${name}`, () => {
      const run = direct(name);
      if (!run) return;
      let seen: number[];
      if (name.startsWith("get")) {
        call(obj, setter, value);
        run(obj);
        seen = Array.from(numbers.subarray(0, value.length));
      } else {
        call(obj, setter, value.map(() => 1));
        numbers.set(value);
        run(obj);
        seen = call(obj, getter);
      }
      if (close(seen, value)) { fast![name] = run; good.push(name); }
    });
  }
  call(obj, "set_position", [0, 0, 0]);
  call(obj, "set_rotation", [0, 0, 0, 1]);
  call(obj, "set_localScale", [1, 1, 1]);
  log(`fast calls ${good.length} of ${checks.length}`);
}

/** A transform that is safe to use every frame. */
export class Tf {
  /** Lets go of the object. Do not use it after this. */
  readonly release: () => void;
  constructor(readonly obj: Ref) { this.release = pin(obj); }

  get alive() { return alive(this.obj); }

  private read(name: "get_position" | "get_rotation"): number[] {
    const run = fast?.[name];
    if (!run) return call(this.obj, name);
    run(this.obj);
    return name === "get_position" ? [numbers[0], numbers[1], numbers[2]] : [numbers[0], numbers[1], numbers[2], numbers[3]];
  }

  private write(name: "set_position" | "set_rotation" | "set_localScale" | "set_localRotation", v: number[]) {
    const run = fast?.[name];
    if (!run) { call(this.obj, name, v); return; }
    for (let i = 0; i < v.length; i++) numbers[i] = v[i];
    run(this.obj);
  }

  get position() { return this.read("get_position") as V3; }
  get rotation() { return this.read("get_rotation") as Quat; }
  set position(v: V3) { this.write("set_position", v); }
  set rotation(q: Quat) { this.write("set_rotation", q); }
  /** Compared to what it hangs on. */
  set bend(q: Quat) { this.write("set_localRotation", q); }
  get parent(): Tf | null { return transformOf(call(this.obj, "get_parent")); }
  /** Every direction on its own. */
  stretch(x: number, y: number) { this.write("set_localScale", [x, y, y]); }
  set scale(s: number) { this.write("set_localScale", [s, s, s]); }
}

/** The transform of a game object or a component or the transform itself. */
export function transformOf(obj: Ref | null | undefined): Tf | null {
  if (!alive(obj)) return null;
  const tf = classOf(obj).name.endsWith("Transform") ? obj : call(obj, "get_transform");
  return alive(tf) ? new Tf(tf) : null;
}

// ---- drawing ------------------------------------------------------------------------------------------------------

let checked = false;
let linear: boolean | null = null;
export function isLinear(): boolean {
  return (linear ??= attempt("color space", () => need("UnityEngine.QualitySettings").get("activeColorSpace") === 1) ?? true);
}

const LUT = Float32Array.from({ length: 1025 }, (_, i) => { const c = i / 1024; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const linearSteps = (): Float32Array => LUT;
function toLinear(from: Float32Array, out: Float32Array, count: number) {
  if (linearly(from, out, count, LUT)) return;
  for (let i = 0, n = count * 4; i < n; i++) {
    const c = from[i];
    if ((i & 3) === 3) { out[i] = c; continue; }
    const v = c <= 0 ? 0 : c >= 1 ? 1024 : c * 1024, k = v | 0;
    out[i] = k < 1024 ? LUT[k] + (LUT[k + 1] - LUT[k]) * (v - k) : 1;
  }
}

let shader: Ref | null = null;
function findShader(): Ref {
  if (alive(shader)) return shader;
  const find = need("UnityEngine.Shader").fn("Find", ["System.String"]);
  for (const name of ["Sprites/Default", "UI/Default"]) {
    const found = find ? attempt(`shader ${name}`, () => find.call(null, name)) : null;
    if (!alive(found)) continue;
    log(`shader ${name}`);
    pin(found);
    return (shader = found);
  }
  // Unity always ships this one when the game uses any UI.
  const base = need("UnityEngine.Canvas").call("GetDefaultCanvasMaterial"), found = alive(base) ? get(base, "shader") : null;
  if (!alive(found)) throw new Error("no usable shader");
  log("shader from the default canvas material");
  pin(found);
  return (shader = found);
}

// ---- pictures ---

const TEXTURE = "UnityEngine.Texture2D", INT = "System.Int32";
const loader = () => { const k = cls("UnityEngine.ImageConversion"); return k?.fn("LoadImage", [TEXTURE, "System.Byte[]", "System.Boolean"]) ?? k?.fn("LoadImage", [TEXTURE, "System.Byte[]"]) ?? null; };
// A game only keeps what it uses itself so there are a few ways for everything.

/** The first one of these that the game still has. */
function pick<T>(name: string, ways: [member: string, inputs: string[], how: T][]): { fn: Fn; how: T } | null {
  const k = cls(name);
  for (const [member, inputs, how] of ways) { const fn = k?.fn(member, inputs); if (fn) return { fn, how }; }
  return null;
}
const YES = "System.Boolean", TEXT = "System.String", FORMAT = "UnityEngine.TextureFormat", PTR = "System.IntPtr", RGBA = 4;
/** An empty picture with smaller copies for far away. */
const maker = () => pick<(w: number, h: number) => any[]>(TEXTURE, [
  [".ctor", [INT, INT], (w, h) => [w, h]],
  [".ctor", [INT, INT, FORMAT, YES], (w, h) => [w, h, RGBA, true]],
  [".ctor", [INT, INT, FORMAT, YES, YES], (w, h) => [w, h, RGBA, true, false]],
  [".ctor", [INT, INT, FORMAT, INT, YES], (w, h) => [w, h, RGBA, -1, false]],
  [".ctor", [INT, INT, FORMAT, INT, YES, PTR, YES, YES, TEXT], (w, h) => [w, h, RGBA, -1, false, NULL, false, false, null]],
]);
const filler = () => pick<(dots: Ref) => any[]>(TEXTURE, [["SetPixels32", ["UnityEngine.Color32[]"], d => [d]], ["SetPixels32", ["UnityEngine.Color32[]", INT], d => [d, 0]], ["SetAllPixels32", ["UnityEngine.Color32[]", INT], d => [d, 0]]]);
const finisher = () => pick<any[]>(TEXTURE, [["Apply", [], []], ["Apply", [YES], [true]], ["Apply", [YES, YES], [true, false]]]);
/** Hands the places on the picture over. size is how many numbers every point has. */
interface UvWay { size: number; element: string; args(array: Ref, count: number): any[] }
export const uvWay = () => {
  const V2 = "UnityEngine.Vector2", V4 = "UnityEngine.Vector4", V2s: UvWay = { size: 2, element: V2, args: a => [0, a] }, ATTR = "UnityEngine.Rendering.VertexAttribute", FMT = "UnityEngine.Rendering.VertexAttributeFormat", FLAGS = "UnityEngine.Rendering.MeshUpdateFlags";
  return pick<UvWay>("UnityEngine.Mesh", [
    ["set_uv", [`${V2}[]`], { ...V2s, args: a => [a] }],
    ["SetUVs", [INT, `${V2}[]`], V2s],
    ["SetUVs", [INT, `${V4}[]`], { size: 4, element: V4, args: a => [0, a] }],
    ["SetSizedArrayForChannel", [ATTR, FMT, INT, "System.Array", INT, INT, INT, FLAGS], { ...V2s, args: (a, n) => [4, 0, 2, a, n, 0, n, 0] }],
  ]);
};
/** Puts a picture onto a material. */
const painter = () => pick<(picture: Ref) => any[]>("UnityEngine.Material", [
  ["SetTexture", [TEXT, "UnityEngine.Texture"], p => ["_MainTex", p]],
  ["set_mainTexture", ["UnityEngine.Texture"], p => [p]],
  ...(cls("UnityEngine.Shader")?.fn("PropertyToID", [TEXT]) ? [["SetTexture", [INT, "UnityEngine.Texture"], (p: Ref) => [need("UnityEngine.Shader").fn("PropertyToID", [TEXT])!.call(null, "_MainTex"), p]] as [string, string[], (p: Ref) => any[]]] : []),
]);
export const paint = (mat: Ref, picture: Ref) => { const way = painter()!; way.fn.call(mat, ...way.how(picture)); };
/** Everything that a picture needs and this version of the game does not have. */
export const missingForPictures = (): string[] => [[maker(), "a new texture"], [uvWay(), "uvs"], [painter(), "SetTexture"], [loader() ?? (filler() && finisher()), "LoadImage and SetPixels32"]].filter(v => !v[0]).map(v => v[1] as string);
export const hasPictures = (): boolean => !missingForPictures().length;

const pictures = new Map<string, { ref: Ref; free: () => void }>();
/** Turns a PNG or JPG file into something that a layer can show. open is the way without the game's own loader. light keeps no second copy in memory. */
export function texture(file: Uint8Array, open?: () => Picture, own = false, light = false): Ref {
  const T = need(TEXTURE), way = maker()!, make = (w: number, h: number) => { const t = T.alloc(), free = pin(t); way.fn.call(t, ...way.how(w, h)); pictures.set(t.toString(), { ref: t, free }); return t; };
  let made: Ref | null = null;
  const load = own ? null : loader();
  if (load) attempt("picture", () => {
    const t = make(2, 2), done = load.call(null, t, bytes(file), ...(load.kinds.length === 3 ? [light] : []));
    if (done === false || !(get(t, "width") > 8)) { dropTexture(t); throw new Error("the game could not open it"); }
    made = t;
  });
  if (!made) {
    if (!open) throw new Error("this picture does not work");
    const p = open(), t = make(p.w, p.h), fill = filler()!, done = finisher()!;
    fill.fn.call(t, ...fill.how(bytes(p.rgba, "UnityEngine.Color32", 4)));
    done.fn.call(t, ...done.how);
    made = t;
    if (!own) log("picture opened without the game");
  }
  // Nothing outside of its edge and smooth from far away and it has to survive a new map.
  for (const [name, value] of [["set_wrapMode", 1], ["set_filterMode", 2], ["set_anisoLevel", 4], ["set_hideFlags", 61]] as const) attempt(name, () => T.fn(name, 1)?.call(made!, value));
  return made;
}
let round: Ref | null | undefined;
/** A soft white dot. Null when the game cannot show pictures. */
export function dotPicture(): Ref | null {
  if (round === undefined || (round && !alive(round))) round = hasPictures() ? attempt("dot picture", () => {
    const n = 32, rgba = new Uint8Array(n * n * 4).fill(255);
    for (let i = 0; i < n * n; i++) { const d = Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2); rgba[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (0.98 - d) / 0.3))); }
    return texture(new Uint8Array(0), () => ({ w: n, h: n, rgba }), true);
  }) ?? null : null;
  return round;
}

/** Width divided by height. */
export const shapeOf = (picture: Ref): number => (get(picture, "width") || 1) / (get(picture, "height") || 1);

/** Takes a picture out of the game again. Its layers have to be gone already. */
export function dropTexture(picture: Ref) {
  const key = picture.toString(), known = pictures.get(key);
  if (!known) return;
  pictures.delete(key);
  attempt("drop picture", () => {
    const fn = need("UnityEngine.Object").fn("Destroy", ["UnityEngine.Object"]);
    for (const [k, mat] of materials) if (k.endsWith(`/${key}`)) { materials.delete(k); if (alive(mat)) fn?.call(null, mat); loose.get(k)?.(); loose.delete(k); }
    if (alive(known.ref)) fn?.call(null, known.ref);
  });
  known.free();
}

const materials = new Map<string, Ref>(), loose = new Map<string, () => void>();
/** Higher queues are drawn later. */
function material(queue: number, picture?: Ref): Ref {
  const key = `${queue}/${picture ?? ""}`;
  let mat = materials.get(key);
  if (alive(mat)) return mat;
  const klass = need("UnityEngine.Material");
  mat = klass.alloc();
  loose.set(key, pin(mat));
  klass.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, findShader());
  if (picture) paint(mat, picture);
  // Not every game keeps this setter. The sorting order below does the same job.
  attempt("render queue", () => { const fn = klass.fn("set_renderQueue", 1); if (fn) fn.call(mat!, queue); });
  // Walls have to hide the UI shader too.
  attempt("depth test", () => { const fn = klass.fn("SetFloat", ["System.String", "System.Single"]); if (fn) fn.call(mat!, "unity_GUIZTestMode", 4); });
  attempt("keep material", () => klass.fn("set_hideFlags", 1)?.call(mat!, 61));
  materials.set(key, mat);
  return mat;
}

let add: Fn | null = null;
function addComponent(go: Ref, name: string): Ref {
  add ??= need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"]);
  const made = add?.call(go, need(name).typeObject);
  if (!alive(made)) throw new Error(`could not add ${name}`);
  return made;
}

/** One game object that shows a Mesh2D. */
export class Layer {
  readonly go: Ref;
  readonly tf: Tf;
  private mesh: Ref;
  private verts = new Buffer("UnityEngine.Vector3", 12);
  private colors = new Buffer("UnityEngine.Color", 16);
  private tris = new Buffer("System.Int32", 4);
  private uvs: Buffer | null = null; private uvWay: ReturnType<typeof uvWay> = null;
  private setVerts: Fn; private setColors: Fn; private setTris: Fn; private clear: Fn; private active: Fn;
  private shown = true;
  /** Everything of ours that is in the world and not on top of it. The dark of the lidar has to go under these. */
  private static all = new Set<Layer>();
  private static lifted = 0;
  static lift(by: number) { if (by === Layer.lifted) return; Layer.lifted = by; for (const l of Layer.all) if (l.alive) attempt("layer order", () => l.sort()); }
  private sort() { const R = need("UnityEngine.MeshRenderer"), own = call(this.go, "GetComponent", R.typeObject); if (alive(own)) call(own, "set_sortingOrder", this.order + Layer.lifted); }
  private order: number;
  private count = -1;
  private gone = false;
  private pins: (() => void)[] = [];

  constructor(name: string, order: number, queue: number, picture?: Ref) {
    const GO = need("UnityEngine.GameObject"), M = need("UnityEngine.Mesh");
    this.go = GO.alloc();
    this.pins.push(pin(this.go));
    GO.fn(".ctor", ["System.String"])!.call(this.go, name);
    this.tf = new Tf(call(this.go, "get_transform"));
    if (!fast) prepare(this.tf.obj);
    this.mesh = M.alloc();
    this.pins.push(pin(this.mesh));
    M.fn(".ctor", 0)!.call(this.mesh);
    attempt("dynamic mesh", () => M.fn("MarkDynamic", 0)?.call(this.mesh));
    this.setVerts = M.fn("set_vertices", 1)!;
    this.setColors = M.fn("set_colors", 1)!;
    this.setTris = M.fn("set_triangles", 1)!;
    this.clear = M.fn("Clear", 0)!;
    if (picture && (this.uvWay = uvWay())) this.uvs = new Buffer(this.uvWay.how.element, this.uvWay.how.size * 4);
    this.active = GO.fn("SetActive", 1)!;
    this.order = order;
    if (order > -20 && order < 5) { Layer.all.add(this); order += Layer.lifted; }
    call(addComponent(this.go, "UnityEngine.MeshFilter"), "set_sharedMesh", this.mesh);
    const renderer = addComponent(this.go, "UnityEngine.MeshRenderer"), R = classOf(renderer);
    call(renderer, "set_sharedMaterial", material(queue, picture));
    for (const [setter, value] of [["set_sortingOrder", order], ["set_shadowCastingMode", 0], ["set_receiveShadows", false], ["set_lightProbeUsage", 0]] as const) {
      attempt(setter, () => R.fn(setter, 1)?.call(renderer, value));
    }
    attempt("keep object", () => need("UnityEngine.Object").call("DontDestroyOnLoad", this.go));
    this.visible = false;
  }

  get alive() { return !this.gone && alive(this.go) && alive(this.mesh); }

  get visible() { return this.shown; }
  set visible(value: boolean) {
    if (value !== this.shown) { this.shown = value; this.active.call(this.go, value); }
  }

  /** Same shape in new colours. Much cheaper than a full upload. */
  recolor(m: Shape) {
    if (m.count !== this.count) return this.upload(m);
    this.colors.reserve(this.verts.capacity);
    const out = new Float32Array(this.colors.view!);
    if (isLinear()) toLinear(m.colors, out, m.count); else out.set(m.colors.subarray(0, m.count * 4));
    this.setColors.call(this.mesh, this.colors.ref);
  }

  upload(m: Shape) {
    if (m.count > 65000) throw new Error(`mesh too big (${m.count})`);
    const verts = this.verts.reserve(m.count), tris = this.tris.reserve(m.indices);
    // The arrays are bigger than needed so nothing new gets allocated. The rest is filled with empty triangles.
    new Float32Array(this.verts.view!).set(m.verts.subarray(0, m.count * 3));
    const corners = new Int32Array(this.tris.view!);
    corners.set(m.tris.subarray(0, m.indices));
    corners.fill(0, m.indices);
    this.clear.call(this.mesh);
    this.setVerts.call(this.mesh, verts);
    this.count = m.count;
    this.recolor(m);
    if (m.uvs && this.uvs && this.uvWay) {
      // Unity wants one for every point even for the ones that nobody uses.
      const { fn, how } = this.uvWay, n = this.verts.capacity, array = this.uvs.reserve(n), out = new Float32Array(this.uvs.view!);
      if (how.size === 2) out.set(m.uvs.subarray(0, m.count * 2)); else for (let i = 0; i < m.count; i++) { out[i * how.size] = m.uvs[i * 2]; out[i * how.size + 1] = m.uvs[i * 2 + 1]; }
      fn.call(this.mesh, ...how.args(array, n));
    }
    this.setTris.call(this.mesh, tris);
    if (!checked) { checked = true; attempt("mesh check", () => this.check(m)); }
  }

  /** The same points in another order. */
  reorder(m: Shape) {
    if (m.count !== this.count) return this.upload(m);
    const tris = this.tris.reserve(m.indices), corners = new Int32Array(this.tris.view!);
    corners.set(m.tris.subarray(0, m.indices));
    corners.fill(0, m.indices);
    this.setTris.call(this.mesh, tris);
  }

  /** Same as upload for numbers that are already in memory and in the right color space. */
  uploadRaw(m: RawShape) {
    const verts = this.verts.reserve(m.count), colors = this.colors.reserve(this.verts.capacity), tris = this.tris.reserve(m.indices);
    this.verts.copy(m.verts, m.count);
    this.colors.copy(m.colors, m.count);
    this.tris.copy(m.tris, m.indices);
    this.clear.call(this.mesh);
    this.setVerts.call(this.mesh, verts);
    this.setColors.call(this.mesh, colors);
    this.setTris.call(this.mesh, tris);
    this.count = m.count;
  }

  /** New places and colors for a shape that never changes its number of points. The engine keeps the size from the first upload. */
  stream(verts: NativePointer, colors: NativePointer) {
    this.verts.copy(verts, this.count); this.colors.copy(colors, this.count);
    this.setVerts.call(this.mesh, this.verts.ref); this.setColors.call(this.mesh, this.colors.ref);
  }

  /** Unity only logs a bad mesh and shows nothing so the first one gets read back. */
  private check(m: Shape) {
    const M = need("UnityEngine.Mesh"), corners = M.fn("GetIndexCount", 1) ?? null, all = corners ? null : M.fn("get_triangles", 0);
    const got = corners ? Number(corners.call(this.mesh, 0)) : all ? list(all.call(this.mesh)).length : null;
    if (got === null) log("mesh check skipped because the game does not have it");
    else if (got < m.indices) throw new Error(`Unity took ${got} of ${m.indices} triangle corners`);
    else log("first mesh is fine");
  }

  destroy() {
    if (this.gone) return;
    Layer.all.delete(this);
    attempt("destroy", () => {
      const fn = need("UnityEngine.Object").fn("Destroy", ["UnityEngine.Object"]);
      if (alive(this.go)) fn?.call(null, this.go);
      if (alive(this.mesh)) fn?.call(null, this.mesh);
    });
    this.gone = true;
    for (const free of this.pins) free();
    this.tf.release();
    for (const b of [this.verts, this.colors, this.tris, this.uvs]) b?.drop();
  }
}

export const colorSpace = () => (isLinear() ? "linear" : "gamma");
