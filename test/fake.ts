// A tiny pretend IL2CPP. The tests swap it in for il2.ts and unity.ts so the rest of the code runs without a game.
import { add, conj, qmul, rotate, sub, times, type Quat, type V3 } from "../src/math.ts";
import type { Picture } from "../src/png.ts";
import { openPng, sizeOf } from "../src/png.ts";
import type { Shape as Mesh2D } from "../src/unity.ts";

let ids = 0x1000;
export class Obj {
  dead = false;
  private at = (ids += 16);
  [member: string]: any;
  constructor(readonly klass: Klass, fields: Record<string, any> = {}) { Object.assign(this, fields); }
  equals(o: unknown) { return o === this; }
  isNull() { return false; }
  toString() { return "0x" + this.at.toString(16); }
}
export type Ref = any;

interface Spec { alloc?: () => any; kinds?: Record<string, string[]>; parent?: Klass; fields?: string[]; statics?: Record<string, any>; methods?: Record<string, (...a: any[]) => any>; enums?: Record<string, Record<string, number>>; hidden?: string[] }
type Listener = { onEnter?: (a?: any) => void; onLeave?: (r?: any) => void };
export class Klass {
  statics: Record<string, any>; methods: Record<string, Fn>; enums: Record<string, Record<string, number>>; fields: Set<string>;
  constructor(readonly name: string, readonly spec: Spec = {}) {
    this.statics = spec.statics ?? {}; this.enums = spec.enums ?? {}; this.fields = new Set(spec.fields ?? []);
    this.methods = Object.fromEntries(Object.entries(spec.methods ?? {}).map(([n, f]) => [n, new Fn(this, n, f)]));
  }
  make(fields: Record<string, any> = {}): any { return new Obj(this, fields); }
  /** Takes one member away like a game update would. */
  strip(name: string) { delete this.statics[name]; delete this.methods[name]; this.fields.delete(name); this.gone.add(name); }
  readonly gone = new Set<string>();
}
export class Fn {
  readonly address = this as any; readonly method = { handle: this as any }; listeners = new Set<Listener>(); calls = 0;
  constructor(readonly klass: Klass, readonly name: string, private body: (...a: any[]) => any) {}
  get isStatic() { return !!(this.body as any).static; }
  get args() { return this.body.length - (this.isStatic ? 0 : 1); }
  get kinds(): string[] { return this.klass.spec.kinds?.[this.name] ?? Array.from({ length: this.args }, () => "i32"); }
  get sign() { return `${this.name}(${this.kinds.join(", ")})`; }
  call(self: any, ...args: any[]) {
    if (args.length !== this.args) throw new Error(`${this.name} got ${args.length} values and needs ${this.args}`);
    if (!this.isStatic && !self) throw new Error(`${this.name} needs an object`);
    this.calls++;
    for (const l of this.listeners) l.onEnter?.([]);
    try { return this.isStatic ? this.body(...args) : this.body(self, ...args); } finally { for (const l of this.listeners) l.onLeave?.(); }
  }
  option(i: number, name: string) { return this.klass.enums[`${this.name}/${i}`]?.[name]; }
}
export const stat = (f: (...a: any[]) => any) => Object.assign(f, { static: true });

export const classes = new Map<string, Klass>();
export const logs: string[] = [];
export const log = (m: string) => { logs.push(m); };
const warned = new Set<string>();
export const warnOnce = (m: string) => { if (!warned.has(m)) { warned.add(m); log(`! ${m}`); } };
export const forget = () => { pictures.clear(); warned.clear(); logs.length = 0; wraps.clear(); };
export function attempt<T>(what: string, block: () => T): T | undefined { try { return block(); } catch (e: any) { warnOnce(`${what}: ${e?.message ?? e}`); return undefined; } }
export class GameError extends Error {}

export let pins = 0;
export const pin = (_: Ref) => { pins++; let done = false; return () => { if (!done) { done = true; pins--; } }; };
export const newString = (s: string) => s;
export const shelf = (name: string, n: number): any[] => { need(name); return new Array(n).fill(null); };
export const engine = () => null, nativeOf = (o: any) => o, lengthOf = (a: any[]) => a.length, entry = (a: any[], i: number) => a[i] ?? null;
export const str = (s: string) => s;

const chain = (k: Klass) => { const out: Klass[] = []; for (let c: Klass | undefined = k; c; c = c.spec.parent) out.push(c); return out; };
export class Cls {
  constructor(readonly raw: Klass) {}
  /** Without the part before it like in the real one. */
  get name() { return this.raw.name.replace(/^.*\./, ""); }
  get typeObject() { return this.raw; }
  fn(name: string, args: number | string[] = -1): Fn | null { if (typeof args !== "number") args = args.length; for (const k of chain(this.raw)) { const f = k.methods[name]; if (f && (args as number < 0 || f.args === args)) return f; } return null; }
  all(name: string): Fn[] { return chain(this.raw).map(k => k.methods[name]).filter(Boolean); }
  alloc() { return this.raw.spec.alloc?.() ?? this.raw.make(); }
  getter(name: string): ((o: any) => any) | null {
    for (const k of chain(this.raw)) { if (name in k.statics) return () => k.statics[name]; if (k.fields.has(name)) return o => o[name]; }
    return null;
  }
  setter(name: string) { return chain(this.raw).some(k => k.fields.has(name)) ? (o: any, v: any) => { o[name] = v; } : null; }
  get(...names: string[]) { for (const n of names) { const v = this.getter(n)?.(null); if (v != null) return v; } return undefined; }
  call(name: string, ...args: any[]) { const f = this.fn(name, args.length); if (!f) throw new Error(`${this.raw.name}.${name} not found`); return f.call(null, ...args); }
  nested(name: string) { return cls(`${this.raw.name}/${name}`); }
  enumValue(name: string) { return this.raw.enums[""]?.[name]; }
  offset(name: string) { return this.getter(name) ? 16 : null; }
  option(member: string, name: string) { return chain(this.raw).map(k => k.enums[member]).find(Boolean)?.[name]; }
}
const wraps = new Map<Klass, Cls>();
const wrap = (k: Klass) => { let c = wraps.get(k); if (!c) wraps.set(k, c = new Cls(k)); return c; };
export const cls = (name: string) => { const k = classes.get(name); return k ? wrap(k) : null; };
export const need = (name: string) => { const c = cls(name); if (!c) throw new Error(`class ${name} not found`); return c; };
export const findMoved = () => {};
export const classOf = (o: any) => wrap(o.klass);
export const get = (o: any, ...names: string[]) => { const k = classOf(o); for (const n of names) { const g = k.getter(n); if (g) return g(o); } return undefined; };
export const set = (o: any, n: string, v: any) => { const s = classOf(o).setter(n); s?.(o, v); return !!s; };
export const call = (o: any, n: string, ...args: any[]) => { const f = classOf(o).fn(n, args.length); if (!f) throw new Error(`${o.klass.name}.${n} not found`); return f.call(o, ...args); };
export const inside = (o: any, outer: string[], inner: string) => { for (const n of outer) { const v = get(o, n); if (v) return v instanceof Obj ? get(v, inner) : v[inner]; } return undefined; };
export const alive = (o: any) => !!o && !o.dead;
export const single = (name: string, ...members: string[]) => { const k = cls(name); for (const m of members.length ? members : ["Instance", "instance", "_instance"]) { const v = k?.getter(m)?.(null); if (alive(v)) return v; } return null; };
export const bytes = (a: any) => a;
export const list = (v: any) => (v ? [...v].filter(Boolean) : []);
export const floats = (v: any): number[] => (v ? [...v] : []);
export const strings = (v: any) => (v ? [...v] : []);
export const column = (v: any, name: string): string[] => (v ? [...v].map((x: any) => x?.[name]).filter(Boolean) : []);
export const names = (v: any) => (v ? [...v.keys()].filter(k => typeof k === "string") : []);

export const textOf = (v: any, key: string): string | null => { const t = v?.get(key); return typeof t === "string" ? t : null; };

// ---- unity ----

export const pictures = new Set<{ size: { w: number; h: number } }>();
export const missingForPictures = (): string[] => (cls("UnityEngine.Texture2D")?.fn("SetPixels32", 1) ? [] : ["SetPixels32"]);
export const hasPictures = () => !missingForPictures().length;
export function texture(file: Uint8Array, open?: () => Picture) { const size = sizeOf(file); if (!size) throw new Error("broken picture"); if (open && openPng(file).rgba.length !== size.w * size.h * 4) throw new Error("wrong size"); const t = { size }; pictures.add(t); return t as any; }
export const shapeOf = (t: any) => t.size.w / t.size.h;
export const dropTexture = (t: any) => { if (!pictures.delete(t)) throw new Error("not open"); };

export class Tf {
  constructor(readonly obj: any) { this.release = pin(obj); }
  release: () => void;
  get alive() { return alive(this.obj); }
  get position(): V3 { return [...this.obj.pos] as V3; } set position(v: V3) { bad(v); this.obj.pos = v; }
  get rotation(): Quat { return [...this.obj.rot] as Quat; } set rotation(v: Quat) { bad(v); this.obj.rot = v; }
  stretch(x: number, y: number) { bad([x, y]); this.obj.size = y; this.obj.wide = x; }
  set scale(v: number) { bad([v]); this.obj.size = v; }
  set bend(q: Quat) { bad(q); if (Math.abs(Math.hypot(...q) - 1) > 1e-6) throw new Error(`not a rotation ${Math.hypot(...q)} ${new Error().stack?.split("\n").slice(2, 5).join(" ")}`); this.obj.turned = q; bent.count++; }
  get parent(): Tf | null { return transformOf(this.obj.up); }
}
export const bent = { count: 0 };
const bad = (v: number[]) => { if (!v.every(Number.isFinite)) throw new Error(`bad numbers ${v}`); };
export const Transform = new Klass("UnityEngine.Transform", { fields: ["name"], kinds: { GetComponent: ["System.Type"] }, methods: { get_parent: o => o.up ?? null, get_childCount: o => o.kids?.length ?? 0, GetChild: (o, i) => o.kids[i], GetComponent: (o, kind) => o.parts?.find((p: any) => p.klass === kind) ?? null } });
const grown = (o: any): number => (o.up ? grown(o.up) : 1) * (o.size ?? 1);
/** Something that hangs on something else. at and turned are seen from there. */
export function hang(up: any, at: V3, turned: Quat = [0, 0, 0, 1]) {
  const t = Transform.make({ up, at, turned, size: 1 }); (up.kids ??= []).push(t);
  Object.defineProperty(t, "pos", { get: () => add(up.pos, rotate(up.rot, times(t.at, grown(up)))), set: (v: V3) => { t.at = times(rotate(conj(up.rot), sub(v, up.pos)), 1 / grown(up)); } });
  Object.defineProperty(t, "rot", { get: () => qmul(up.rot, t.turned), set: (v: Quat) => { t.turned = qmul(conj(up.rot), v); } });
  return t;
}
/** A place in the world or with a number in the middle the way to put something into a list like in il2.ts. */
export const place = (pos: V3 | any[] = [0, 0, 0], rot: Quat | number = [0, 0, 0, 1], what?: any): any => { if (typeof rot === "number") { pos[rot] = what; return; } return Transform.make({ pos, rot, size: 1 }); };
/** One that hangs on nothing until somebody says so. */
export function loose() {
  const t: any = Transform.make({ up: null, at: [0, 0, 0], turned: [0, 0, 0, 1], size: 1 });
  Object.defineProperty(t, "pos", { get: () => (t.up ? add(t.up.pos, rotate(t.up.rot, times(t.at, grown(t.up)))) : t.at), set: (v: V3) => { t.at = t.up ? times(rotate(conj(t.up.rot), sub(v, t.up.pos)), 1 / grown(t.up)) : v; } });
  Object.defineProperty(t, "rot", { get: () => (t.up ? qmul(t.up.rot, t.turned) : t.turned), set: (v: Quat) => { t.turned = t.up ? qmul(conj(t.up.rot), v) : v; } });
  return t;
}
export function deep(o: any, _klass: string, name: string, what: string, value?: any) { const f = classOf(o).fn(name, what === "get" ? 0 : 1); if (!f) throw new Error(`${name} not found`); return what === "get" ? f.call(o) : f.call(o, value); }
export function deepNumbers(o: any, _klass: string, name: string, count: number, value?: number[]): number[] {
  const local = !!o.up;
  if (value) { bad(value); if (value.length !== count) throw new Error("wrong count"); if (name === "set_localPosition") { if (local) o.at = value; else o.pos = value; } else if (name === "set_localRotation") { if (local) o.turned = value; else o.rot = value; } else if (name === "set_localScale") o.size = value[0]; else throw new Error(name); return value; }
  if (name === "get_localPosition") return local ? [...o.at] : [...o.pos]; if (name === "get_localRotation") return local ? [...o.turned] : [...o.rot]; const s = name === "get_localScale" ? (o.size ?? 1) : grown(o); return [s, s, s];
}
export const transformOf = (o: any) => { const t = o?.klass === Transform ? o : alive(o) ? o.transform : null; return alive(t) ? new Tf(t) : null; };
export const layers = new Set<Layer>();
export class Layer {
  tf = new Tf(place()); visible = false; uploads = 0; recolors = 0; gone = false; verts = 0;
  last: Mesh2D | null = null;
  constructor(readonly name: string, readonly order: number, readonly queue: number, readonly picture?: any) { layers.add(this); if (picture && !pictures.has(picture)) throw new Error("the picture is gone"); }
  get alive() { return !this.gone; }
  upload(m: Mesh2D) {
    this.uploads++; this.verts = m.count; this.last = m;
    if (!!m.uvs !== !!this.picture) throw new Error("a picture needs a place for every point");
    if (m.uvs) for (let i = 0; i < m.count * 2; i++) if (!(m.uvs[i] >= 0 && m.uvs[i] <= 1)) throw new Error("outside of the picture");
    if (m.indices % 3) throw new Error("corners have to be a multiple of 3");
    for (let i = 0; i < m.indices; i++) if (m.tris[i] >= m.count) throw new Error("corner without a point");
    for (let i = 0; i < m.count * 3; i++) if (!Number.isFinite(m.verts[i])) throw new Error("bad point");
    for (let i = 0; i < m.count * 4; i++) if (!Number.isFinite(m.colors[i])) throw new Error("bad color");
  }
  uploadRaw(m: { count: number; indices: number }) { this.uploads++; this.verts = m.count; }
  streams = 0;
  stream(verts: any, colors: any) { if (!verts || !colors || !this.verts) throw new Error("nothing to stream"); this.streams++; }
  static lifted = 0;
  static lift(by: number) { Layer.lifted = by; }
  reorder(m: Mesh2D) { if (m.count !== this.verts) throw new Error("other points"); this.upload(m); }
  recolor(m: Mesh2D) { this.recolors++; if (m.count !== this.verts) this.upload(m); }
  destroy() { this.gone = true; this.tf.release(); layers.delete(this); }
}

(globalThis as any).Interceptor = { attach(f: Fn, l: Listener) { f.listeners.add(l); return { detach: () => f.listeners.delete(l) }; }, flush() {} };
(globalThis as any).NULL = null;

// The C code has its own test. Here it only counts what the script hands over.
export const isLinear = () => false, linearSteps = () => new Float32Array(1025);
export const dotPicture = () => { const p = { size: { w: 32, h: 32 } }; pictures.add(p); return p; };
export const Il2 = (name: string) => name;
export const native = { runs: 0, built: 0, fail: false };
(globalThis as any).ArrayBuffer.wrap = (at: { data?: ArrayBuffer }, n: number) => (at.data ??= new ArrayBuffer(n));
(globalThis as any).ArrayBuffer.prototype.unwrap = () => ({ add: () => null });
(globalThis as any).Module = { getGlobalExportByName: () => ({}) };
(globalThis as any).CModule = class { need = "need"; frame = "frame"; constructor(_s: string, readonly symbols: any) { if (native.fail) throw new Error("no compiler"); native.built++; } dispose() {} };
(globalThis as any).NativeFunction = function (what: string) { return () => { if (what === "frame") native.runs++; return 64; }; };
