import "frida-il2cpp-bridge";

/** A managed object. Always check it with alive() before use when it is a Unity object. */
export type Ref = NativePointer;

declare const console: { log(message: string): void };

const t0 = Date.now();
export function log(message: string) {
  console.log(`[libpaste ${((Date.now() - t0) / 1000).toFixed(1)}s] ${message}`);
}

const warned = new Set<string>();
export function warnOnce(message: string) {
  if (!warned.has(message)) { warned.add(message); log(`! ${message}`); }
}

/** Runs a block and logs a failure once instead of breaking the frame. */
export function attempt<T>(what: string, block: () => T): T | undefined {
  try { return block(); } catch (e: any) { warnOnce(`${what}: ${e?.message ?? e}`); return undefined; }
}

// ---- values -------------------------------------------------------------------------------------------------------

type Kind = "bool" | "i8" | "u8" | "i16" | "u16" | "i32" | "u32" | "i64" | "u64" | "f32" | "f64" | "string" | "ref" | "floats" | "struct" | "void" | "byref";
interface Shape { kind: Kind; size: number }

const PRIMITIVE: Record<string, [Kind, number]> = {
  "System.Boolean": ["bool", 1], "System.SByte": ["i8", 1], "System.Byte": ["u8", 1], "System.Int16": ["i16", 2], "System.UInt16": ["u16", 2],
  "System.Char": ["u16", 2], "System.Int32": ["i32", 4], "System.UInt32": ["u32", 4], "System.Int64": ["i64", 8], "System.UInt64": ["u64", 8],
  "System.Single": ["f32", 4], "System.Double": ["f64", 8], "System.IntPtr": ["struct", 8], "System.UIntPtr": ["struct", 8],
  "System.String": ["string", 8], "System.Void": ["void", 0],
};
const SIZED: Record<number, Kind> = { 1: "u8", 2: "i16", 4: "i32", 8: "i64" };

const shapes = new Map<string, Shape>();
function shapeOf(type: Il2Cpp.Type): Shape {
  if (type.isByReference) return { kind: "byref", size: 8 };
  const name = type.name;
  let shape = shapes.get(name);
  if (!shape) {
    const known = PRIMITIVE[name];
    if (known) shape = { kind: known[0], size: known[1] };
    else {
      const klass = type.class;
      if (!klass.isValueType) shape = { kind: "ref", size: Process.pointerSize };
      else if (klass.isEnum) shape = { kind: SIZED[klass.valueTypeSize] ?? "i32", size: klass.valueTypeSize };
      else {
        const fields = klass.fields.filter(f => !f.isStatic);
        const floats = fields.length > 0 && fields.every(f => f.type.name === "System.Single");
        shape = { kind: floats ? "floats" : "struct", size: klass.valueTypeSize };
      }
    }
    shapes.set(name, shape);
  }
  return shape;
}

function load(p: NativePointer, s: Shape): any {
  switch (s.kind) {
    case "bool": return p.readU8() !== 0;
    case "i8": return p.readS8();
    case "u8": return p.readU8();
    case "i16": return p.readS16();
    case "u16": return p.readU16();
    case "i32": return p.readS32();
    case "u32": return p.readU32();
    case "i64": return p.readS64().toNumber();
    case "u64": return p.readU64().toNumber();
    case "f32": return p.readFloat();
    case "f64": return p.readDouble();
    case "string": return str(p.readPointer());
    case "ref": { const r = p.readPointer(); return r.isNull() ? null : r; }
    case "floats": return Array.from(new Float32Array(p.readByteArray(s.size)!));
    default: return p;
  }
}

function store(p: NativePointer, s: Shape, v: any) {
  switch (s.kind) {
    case "bool": case "u8": p.writeU8(+v); break;
    case "i8": p.writeS8(v); break;
    case "i16": p.writeS16(v); break;
    case "u16": p.writeU16(v); break;
    case "i32": p.writeS32(v); break;
    case "u32": p.writeU32(v); break;
    case "i64": p.writeS64(v); break;
    case "u64": p.writeU64(v); break;
    case "f32": p.writeFloat(v); break;
    case "f64": p.writeDouble(v); break;
    case "floats": p.writeByteArray(new Float32Array(v).buffer as ArrayBuffer); break;
    case "struct": Memory.copy(p, v, s.size); break;
    case "string": p.writePointer(typeof v === "string" ? newString(v) : v ?? NULL); break;
    default: p.writePointer(v ?? NULL);
  }
}

export function newString(value: string): Ref {
  return Il2Cpp.exports.stringNew(Memory.allocUtf8String(value));
}

/** Text of a managed string or null. */
export function str(p: NativePointer): string | null {
  if (p.isNull()) return null;
  const length = Il2Cpp.exports.stringGetLength(p);
  return length > 0 ? Il2Cpp.exports.stringGetChars(p).readUtf16String(length) : "";
}

// ---- garbage collector --------------------------------------------------------------------------------------------

let gc: { make: (obj: NativePointer, pinned: number) => NativePointer; free: (handle: NativePointer) => void } | null = null;
function collector() {
  // Newer Unity versions made the handle pointer sized. Reading it as a pointer works for both.
  const at = (name: string) => Il2Cpp.module.getExportByName(name);
  return (gc ??= {
    make: new NativeFunction(at("il2cpp_gchandle_new"), "pointer", ["pointer", "int"]) as any,
    free: new NativeFunction(at("il2cpp_gchandle_free"), "void", ["pointer"]) as any,
  });
}

/** Keeps an object safe from the garbage collector while the script holds it. Returns a function that lets go. */
export function pin(obj: Ref): () => void {
  const handle = collector().make(obj, 1);
  return () => collector().free(handle);
}

const held: (NativePointer | undefined)[] = new Array(64);
let holdAt = 0;
/** Fresh objects are only known to the script so they are kept for a short while. The collector cannot see JS memory. */
function hold(obj: Ref): Ref {
  if (core()) { quick!.keep(obj); return obj; }
  const old = held[holdAt];
  if (old) collector().free(old);
  held[holdAt] = collector().make(obj, 0);
  holdAt = (holdAt + 1) % held.length;
  return obj;
}
/** The address of one of the functions that the game itself is built on. */
export const Il2 = (name: string): NativePointer => Il2Cpp.module.getExportByName(name);
/** Nothing is needed anymore once the client is gone. */
export function letGo() {
  quick?.drop();
  for (const h of held.splice(0, held.length, ...new Array(64))) if (h) collector().free(h);
}

// ---- the part in C ------------------------------------------------------------------------------------------------

/**
 * Every little step from the script into the game takes a moment. This does all steps of one call at once.
 * The answer goes into a small piece of memory that the script can look at for free.
 */
const CORE = `
extern void *il2cpp_runtime_invoke (void *, void *, void **, void **);
extern void *il2cpp_gchandle_new (void *, int);
extern void il2cpp_gchandle_free (void *);
extern unsigned char shared[];
typedef struct { void *klass, *method; int offset, kind, size, unity; } Way;
typedef struct { int count, hit; Way ways[12]; } Place;
static void *held[128]; static int turn;
void keep (void *o) { void *old = held[turn]; if (old) il2cpp_gchandle_free (old); held[turn] = il2cpp_gchandle_new (o, 0); turn = (turn + 1) & 127; }
void drop (void) { int i; for (i = 0; i < 128; i++) if (held[i]) { il2cpp_gchandle_free (held[i]); held[i] = 0; } }
static int text (unsigned short *s) {
  int n = *(int *) ((char *) s + 16), i; unsigned short *from = (unsigned short *) ((char *) s + 20), *to = (unsigned short *) (shared + 16);
  ((int *) shared)[1] = n; *(void **) (shared + 8) = from;
  if (n <= 60) for (i = 0; i < n; i++) to[i] = from[i];
  return 1;
}
static int copy (char *from, int size) { long *a = (long *) from, *b = (long *) (shared + 16); int i; if (size >= 8) for (i = 0; i < size / 8; i++) b[i] = a[i]; for (i = size & ~7; i < size; i++) shared[16 + i] = from[i]; return 1; }
int run (void *method, void *self, void **args, int kind, int size) {
  void *wrong = 0, *r = il2cpp_runtime_invoke (method, self, args, &wrong);
  if (wrong) { keep (wrong); *(void **) (shared + 8) = wrong; return 2; }
  if (!r || kind == 0) return 0;
  if (kind == 4) return copy ((char *) r + 16, size);
  if (kind == 5) { *(void **) (shared + 8) = r; return 1; }
  if (kind == 2) return text (r);
  keep (r); *(void **) (shared + 8) = kind == 3 ? (char *) r + 16 : r;
  return 1;
}
int fetch (char *obj, Place *p) {
  void *klass = *(void **) obj, *r; int i; Way *w = p->ways;
  for (i = 0; i < p->count; i++, w++) if (w->klass == klass) {
    p->hit = i;
    if (w->kind < 0) return w->kind == -1 ? 5 : 6;
    if (w->method) { if (w->unity && !*(void **) (obj + w->unity)) return 4; return run (w->method, obj, 0, w->kind, w->size); }
    if (w->kind == 4) return copy (obj + w->offset, w->size);
    if (w->kind == 3) { *(void **) (shared + 8) = obj + w->offset; return 1; }
    r = *(void **) (obj + w->offset);
    if (!r) return 0;
    if (w->kind == 2) return text (r);
    *(void **) (shared + 8) = r;
    return 1;
  }
  return 3;
}
int living (char *obj, int at) { return *(void **) (obj + at) != 0; }
int hot (void (*fn) (void *, void *, void *), char *obj, void *method, int at, int own) { void *real = *(void **) (obj + at); if (!real) return 0; fn (own ? real : obj, shared + 16, method); return 1; }
`;
/** What an answer is made of. The numbers are the ones from the C part. */
const PLAIN = 4, ANSWER: Partial<Record<Kind, number>> = { void: 0, ref: 1, string: 2, struct: 3, byref: 5 };
interface Quick {
  run(method: NativePointer, self: NativePointer, args: NativePointer, kind: number, size: number): number;
  fetch(obj: NativePointer, place: NativePointer): number;
  living(obj: NativePointer, at: number): number;
  hot(fn: NativePointer, obj: NativePointer, method: NativePointer, at: number, own: number): number;
  keep(obj: NativePointer): void; drop(): void;
}
let quick: Quick | null | undefined;
/** 0 to 3 is one number about the text and 8 is a pointer and the value starts at 16. */
const SHARED = Memory.alloc(256), room = ArrayBuffer.wrap(SHARED, 256), SI = new Int32Array(room), SF = new Float32Array(room), SU = new Uint8Array(room), SD = new Float64Array(room), POINTER = SHARED.add(8), VALUE = SHARED.add(16);
/** The numbers that fast calls work with. */
export const numbers = new Float32Array(room, 16, 16);

function core(): Quick | null {
  if (quick !== undefined) return quick;
  quick = null;
  // Only one thread uses this so nobody has to wait for the lock of the script engine.
  attempt("fast calls into the game", () => {
    const at = (name: string) => Il2Cpp.module.getExportByName(name), p = "pointer", i = "int", how = { scheduling: "exclusive" } as const;
    // The text has to look like every version so far.
    const probe = newString("ok"), chars = Il2Cpp.exports.stringGetChars(probe);
    if (!chars.equals(probe.add(20)) || probe.add(16).readS32() !== 2) throw new Error("texts look different");
    const code = new CModule(CORE, { shared: SHARED, il2cpp_runtime_invoke: at("il2cpp_runtime_invoke"), il2cpp_gchandle_new: at("il2cpp_gchandle_new"), il2cpp_gchandle_free: at("il2cpp_gchandle_free") });
    const fn = (name: string, back: any, takes: any[]) => new NativeFunction((code as any)[name], back, takes, how) as any;
    quick = { run: fn("run", i, [p, p, p, i, i]), fetch: fn("fetch", i, [p, p]), living: fn("living", i, [p, i]), hot: fn("hot", i, [p, p, p, i, i]), keep: fn("keep", "void", [p]), drop: fn("drop", "void", []), code } as Quick;
    log("fast calls into the game are on");
  });
  return quick;
}
/** Only for tests that compare both ways. */
export const slowDown = (off: boolean) => { if (off) { core(); parked = quick; quick = null; places.clear(); } else { quick = parked ?? undefined; places.clear(); } };
let parked: Quick | null | undefined;

/** Turns the answer in the shared memory into something for the script. */
function answer(state: number, s: Shape): any {
  if (state === 0) return s.kind === "void" ? undefined : null;
  switch (s.kind) {
    case "bool": return SU[16] !== 0;
    case "f32": return SF[4];
    case "i32": return SI[4];
    case "ref": case "byref": case "struct": return POINTER.readPointer();
    case "string": { const n = SI[1]; return n <= 0 ? "" : n <= 60 ? VALUE.readUtf16String(n) : POINTER.readPointer().readUtf16String(n); }
    case "floats": { const n = s.size >> 2, out: number[] = []; for (let i = 0; i < n; i++) out.push(SF[4 + i]); return out; }
    case "u8": return SU[16];
    case "u32": return SI[4] >>> 0;
    case "f64": return SD[2];
    default: return load(VALUE, s);
  }
}

// ---- calls --------------------------------------------------------------------------------------------------------

type Invoke = (method: NativePointer, self: NativePointer, args: NativePointer, exc: NativePointer) => NativePointer;
let invoker: Invoke | null | undefined;
const HEADER = Process.pointerSize * 2;
const excSlots: NativePointer[] = [];
let depth = 0;

/** A game exception that was caught before it could reach the engine. */
export class GameError extends Error {}

/**
 * A method that was looked up once. It runs through il2cpp_runtime_invoke so a managed exception
 * comes back as a normal JS error. Calling the raw function instead would take the whole game down.
 */
export class Fn {
  readonly isStatic: boolean;
  readonly address: NativePointer;
  private handle: NativePointer;
  private params: Shape[];
  private ret: Shape;
  private argv: NativePointer;
  private slots: NativePointer[] = [];
  /** Where the pointer to every value sits. */
  private spots: NativePointer[] = [];
  private f32: Float32Array; private i32: Int32Array; private u8: Uint8Array;
  private from: number[] = [];
  private kind: number;

  constructor(readonly method: Il2Cpp.Method) {
    this.handle = method.handle;
    this.address = method.virtualAddress;
    this.isStatic = method.isStatic;
    this.params = method.parameters.map(p => shapeOf(p.type));
    this.ret = shapeOf(method.returnType);
    this.kind = ANSWER[this.ret.kind] ?? (this.ret.size <= 128 ? PLAIN : 3);
    const P = Process.pointerSize;
    let size = Math.max(1, this.params.length) * P + 16;
    size -= size % 16;
    for (const p of this.params) { this.from.push(size); size += Math.max(16, (p.size + 15) & ~15); }
    this.argv = Memory.alloc(size);
    const all = ArrayBuffer.wrap(this.argv, size);
    this.f32 = new Float32Array(all); this.i32 = new Int32Array(all); this.u8 = new Uint8Array(all);
    this.params.forEach((_, i) => { this.slots.push(this.argv.add(this.from[i])); this.spots.push(this.argv.add(i * P)); this.spots[i].writePointer(this.slots[i]); });
  }

  /** Puts one value where the game looks for it. Plain values always sit in the same place. */
  private put(i: number, v: any) {
    const s = this.params[i], at = this.from[i];
    switch (s.kind) {
      case "bool": case "u8": this.u8[at] = +v; return;
      case "f32": this.f32[at >> 2] = v; return;
      case "i32": this.i32[at >> 2] = v; return;
      case "floats": { const n = s.size >> 2; for (let k = 0; k < n; k++) this.f32[(at >> 2) + k] = v[k]; return; }
      case "ref": case "byref": this.spots[i].writePointer(v ?? NULL); return;
      case "string": this.spots[i].writePointer(typeof v === "string" ? hold(newString(v)) : v ?? NULL); return;
      case "struct": if (v instanceof NativePointer) { this.spots[i].writePointer(v); return; } this.spots[i].writePointer(this.slots[i]); break;
    }
    store(this.slots[i], s, v);
  }

  call(self: Ref | null, ...args: any[]): any {
    const n = this.params.length;
    if (args.length !== n) throw new Error(`${this.method.name} needs ${n} values`);
    if (!this.isStatic && (!self || self.isNull())) throw new Error(`${this.method.name} needs an object`);
    if (invoker === undefined) {
      const address = Il2Cpp.module.findExportByName("il2cpp_runtime_invoke");
      invoker = address ? new NativeFunction(address, "pointer", ["pointer", "pointer", "pointer", "pointer"]) as unknown as Invoke : null;
      if (!invoker) log("! il2cpp_runtime_invoke is missing so calls are less safe");
    }
    if (!invoker) return this.callRaw(self, args);
    for (let i = 0; i < n; i++) this.put(i, args[i]);
    const fast = core();
    if (fast) {
      const state = fast.run(this.handle, self ?? NULL, this.argv, this.kind, this.ret.size);
      if (state === 2) throw this.wrong(POINTER.readPointer());
      return answer(state, this.ret);
    }
    const exc = (excSlots[depth] ??= Memory.alloc(Process.pointerSize));
    exc.writePointer(NULL);
    depth++;
    let result: NativePointer;
    try { result = invoker(this.handle, self ?? NULL, this.argv, exc); } finally { depth--; }
    const thrown = exc.readPointer();
    if (!thrown.isNull()) throw this.wrong(thrown);
    if (this.ret.kind === "void" || result.isNull()) return this.ret.kind === "void" ? undefined : null;
    if (this.ret.kind === "ref") return hold(result);
    if (this.ret.kind === "byref") return result;
    if (this.ret.kind === "string") return str(result);
    if (this.ret.kind === "struct") hold(result);
    return load(result.add(HEADER), this.ret);
  }
  private wrong(thrown: Ref) { return new GameError(`${this.method.class.name}.${this.method.name} threw ${describe(thrown)}`); }

  /** For the C part. */
  way(): { method: NativePointer; shape: Shape; kind: number } { return { method: this.handle, shape: this.ret, kind: this.kind }; }

  /** What kind of value every parameter wants. */
  get kinds(): string[] { return this.params.map(p => p.kind); }

  /** The way it looks in this version of the game. */
  get sign(): string { return `${this.method.name}(${this.method.parameters.map(p => `${p.type.name.split(".").pop()} ${p.name}`).join(", ")})`; }

  /** Number behind a named option when a parameter is an enum. */
  option(index: number, name: string): number | undefined {
    return wrap(this.method.parameters[index].type.class.handle).enumValue(name);
  }

  private callRaw(self: Ref | null, args: any[]): any {
    const target = this.isStatic ? this.method : (this.method as any).bind(new Il2Cpp.Object(self!));
    const out: any = target.invoke(...this.params.map((s, i) => (s.kind === "string" && typeof args[i] === "string" ? Il2Cpp.string(args[i]) : args[i] ?? NULL)));
    if (this.ret.kind === "void" || out == null) return out;
    if (out instanceof Il2Cpp.String) return out.content;
    if (out?.handle) return this.ret.kind === "ref" ? (out.handle.isNull() ? null : out.handle) : load(out.handle, this.ret);
    return this.ret.kind.endsWith("64") ? Number(out) : out;
  }
}

function describe(exception: Ref): string {
  try {
    const klass = new Il2Cpp.Object(exception).class;
    const message = klass.tryField<Il2Cpp.String>("_message");
    const text = message ? str(exception.add(message.offset).readPointer()) : null;
    return klass.name + (text ? ` (${text.slice(0, 120)})` : "");
  } catch { return "an exception"; }
}

// ---- classes ------------------------------------------------------------------------------------------------------

type Getter = (self: Ref | null) => any;
type Setter = (self: Ref | null, value: any) => void;

export class Cls {
  private fns = new Map<string, Fn | null>();
  private getters = new Map<string, Getter | null>();
  private setters = new Map<string, Setter | null>();
  private started = false;

  constructor(readonly raw: Il2Cpp.Class) {}

  private unity: boolean | undefined;
  /** True for everything that the engine can destroy. */
  get isUnity(): boolean { if (this.unity === undefined) { this.unity = false; for (let k: Il2Cpp.Class | null = this.raw; k; k = k.parent) if (k.fullName === "UnityEngine.Object") this.unity = true; } return this.unity; }

  get name(): string { return this.raw.name; }
  get typeObject(): Ref { return this.raw.type.object.handle; }

  /** Statics need this first. Only call it from the game's main thread. */
  init(): this {
    if (!this.started) { this.started = true; this.raw.initialize(); }
    return this;
  }

  /** Finds a method here or in a parent class by argument count or by exact argument types. */
  fn(name: string, args: number | string[] = -1): Fn | null {
    const key = `${name}/${args}`;
    let found = this.fns.get(key);
    if (found === undefined) {
      found = null;
      search: for (let k: Il2Cpp.Class | null = this.raw; k; k = k.parent) {
        for (const m of k.methods) {
          if (m.name !== name) continue;
          if (typeof args === "number" ? args >= 0 && m.parameterCount !== args
            : m.parameterCount !== args.length || m.parameters.some((p, i) => p.type.name !== args[i])) continue;
          if (m.isGeneric || m.virtualAddress.isNull()) continue;
          found = new Fn(m);
          break search;
        }
      }
      this.fns.set(key, found);
    }
    return found;
  }

  /** Every version of a method no matter how many values it takes. */
  all(name: string): Fn[] {
    const out: Fn[] = [];
    for (let k: Il2Cpp.Class | null = this.raw; k; k = k.parent) for (const m of k.methods) if (m.name === name && !m.isGeneric && !m.virtualAddress.isNull()) out.push(new Fn(m));
    return out;
  }

  /** How the C part can read a member on its own. Null when it is a static one or not there. */
  way(name: string): { offset: number; method: NativePointer | null; shape: Shape; kind: number } | null {
    let known = this.ways.get(name);
    if (known === undefined) this.ways.set(name, known = this.look(name));
    return known;
  }
  private ways = new Map<string, ReturnType<Cls["look"]>>();
  private look(name: string): { offset: number; method: NativePointer | null; shape: Shape; kind: number } | null {
    const field = this.field(name), prop = field ? null : this.fn(`get_${name}`, 0), direct = field ?? (prop ? null : this.field(`<${name}>k__BackingField`));
    if (direct) { if (direct.isStatic) return null; const shape = shapeOf(direct.type); return { offset: direct.offset, method: null, shape, kind: ANSWER[shape.kind] ?? (shape.size <= 128 ? PLAIN : 3) }; }
    return prop && !prop.isStatic ? { offset: 0, ...prop.way() } : null;
  }

  private field(name: string): Il2Cpp.Field | null {
    for (let k: Il2Cpp.Class | null = this.raw; k; k = k.parent) {
      for (const f of k.fields) if (f.name === name) return f;
    }
    return null;
  }

  /** A field or a property because the game swaps between them a lot. */
  getter(name: string): Getter | null {
    let found = this.getters.get(name);
    if (found === undefined) {
      found = null;
      const field = this.field(name), prop = field ? null : this.fn(`get_${name}`, 0);
      const direct = field ?? (prop ? null : this.field(`<${name}>k__BackingField`));
      if (direct) {
        const shape = shapeOf(direct.type);
        if (direct.isStatic) {
          const buffer = Memory.alloc(Math.max(16, shape.size)), handle = direct.handle;
          found = () => { this.init(); Il2Cpp.exports.fieldGetStaticValue(handle, buffer); return load(buffer, shape); };
        } else {
          const offset = direct.offset;
          found = self => load(self!.add(offset), shape);
        }
      } else if (prop) found = self => { if (prop.isStatic) this.init(); return prop.call(prop.isStatic ? null : self); };
      this.getters.set(name, found);
    }
    return found;
  }

  /** Writes a simple field or runs a property setter. */
  setter(name: string): Setter | null {
    let found = this.setters.get(name);
    if (found === undefined) {
      found = null;
      const own = this.field(name), prop = own ? null : this.fn(`set_${name}`, 1), field = own ?? (prop ? null : this.field(`<${name}>k__BackingField`));
      if (field && !field.isStatic) {
        const shape = shapeOf(field.type), offset = field.offset;
        if (shape.kind === "string") {
          // The collector has to hear about new references so this one goes through the engine.
          const write = Il2Cpp.module.findExportByName("il2cpp_field_set_value"), handle = field.handle;
          const run = write && new NativeFunction(write, "void", ["pointer", "pointer", "pointer"]);
          if (run) found = (self, v) => { run(self!, handle, typeof v === "string" ? hold(newString(v)) : v ?? NULL); };
        } else if (shape.kind !== "ref") found = (self, v) => store(self!.add(offset), shape, v);
      } else if (prop) found = (self, v) => prop.call(prop.isStatic ? null : self, v);
      this.setters.set(name, found);
    }
    return found;
  }

  has(name: string): boolean { return !!this.getter(name) || !!this.fn(name); }

  /** Static value. Tries each name until one exists. */
  get(...names: string[]): any {
    for (const name of names) {
      const g = this.getter(name);
      if (g) { const v = g(null); if (v != null) return v; }
    }
    return undefined;
  }

  /** Runs a static method. */
  call(name: string, ...args: any[]): any {
    const fn = this.fn(name, args.length);
    if (!fn?.isStatic) throw new Error(`${this.name}.${name} not found`);
    this.init();
    return fn.call(null, ...args);
  }

  alloc(): Ref { return Il2Cpp.exports.objectNew(this.raw.handle); }

  /** Where a field sits in its object. A struct on its own has no header in front of it. */
  offset(name: string): number | null {
    const field = this.field(name);
    return field && !field.isStatic ? field.offset - (this.raw.isValueType ? HEADER : 0) : null;
  }

  /** Number behind an enum name or undefined. */
  enumValue(name: string): number | undefined {
    const f = this.raw.tryField(name);
    if (!f?.isStatic) return undefined;
    const buffer = Memory.alloc(8);
    Il2Cpp.exports.fieldGetStaticValue(f.handle, buffer);
    return buffer.readS32();
  }

  /** Number behind a named option of an enum field. */
  option(member: string, name: string): number | undefined {
    const field = this.field(member);
    return field ? wrap(field.type.class.handle).enumValue(name) : undefined;
  }

  /** Where a struct member sits. Null when the member is something else. */
  struct(name: string): { at: (self: Ref) => NativePointer; inner: Cls } | null {
    const field = this.field(name) ?? this.field(`<${name}>k__BackingField`), prop = field ? null : this.fn(`get_${name}`, 0);
    const type = field?.type ?? prop?.method.returnType;
    if (!type || shapeOf(type).kind !== "struct") return null;
    const offset = field?.offset ?? 0;
    return { inner: wrap(type.class.handle), at: field ? self => self.add(offset) : self => prop!.call(self) };
  }

  nested(name: string): Cls | null {
    const inner = this.raw.tryNested(name);
    return inner ? wrap(inner.handle) : null;
  }
}

/**
 * A function inside of the engine. Games throw away every normal function that they never use and then this is the only way.
 * An error in one of these ends the game so the object has to be alive. Unity 6 wants other values for some of them so it says no there.
 */
export function engine(name: string, returns: NativeFunctionReturnType, takes: NativeFunctionArgumentType[]): ((...args: any[]) => any) | null {
  return parseInt(Il2Cpp.unityVersion) > 2100 ? null : resolve(name, returns, takes);
}
function resolve(name: string, returns: NativeFunctionReturnType, takes: NativeFunctionArgumentType[]): ((...args: any[]) => any) | null {
  const find = Il2Cpp.module.findExportByName("il2cpp_resolve_icall"), at = find && (new NativeFunction(find, "pointer", ["pointer"]) as any)(Memory.allocUtf8String(name)) as NativePointer | null;
  return at && !at.isNull() ? new NativeFunction(at, returns, takes) as any : null;
}

/** Calls something on a Unity object even when the game threw the normal way out. what says how the engine takes the value. */
const ways = new Map<string, ((obj: Ref, v?: any) => any) | null>();
export function deep(obj: Ref, klass: string, name: string, what: "get" | "object" | "array" | "bool", value?: any, inner = name): any {
  if (!alive(obj)) throw new Error(`${name} on something that is gone`);
  const key = `${klass}/${name}`; let way = ways.get(key);
  if (way === undefined) {
    const own = cls(klass)?.fn(name, what === "get" ? 0 : 1), takes = what === "get" ? [] : what === "bool" ? ["bool"] : what === "array" ? ["pointer", "int"] : ["pointer"], returns = what === "get" ? "pointer" : "void";
    const old = own ? null : engine(`${klass}::${inner}`, returns, ["pointer", ...takes] as any), next = own || old ? null : resolve(`${klass}::${inner}_Injected`, returns, ["pointer", ...takes] as any);
    const read = (p: any) => (what !== "get" ? undefined : p.isNull() ? null : p), rest = (v: any, native: boolean) => (what === "get" ? [] : what === "bool" ? [+!!v] : what === "array" ? [v, lengthOf(v)] : [v ? (native ? nativeOf(v) : v) : NULL]);
    way = own ? (o, v) => (what === "get" ? own.call(o) : own.call(o, v)) : old ? (o, v) => read(old(o, ...rest(v, false))) : next ? (o, v) => read(next(nativeOf(o), ...rest(v, true))) : null;
    ways.set(key, way);
  }
  if (!way) throw new Error(`the game has no ${name}`);
  return way(obj, value);
}
/** Same for things made of a few numbers. */
const plains = new Map<string, ((obj: Ref, v?: number[]) => any) | null>(), cells = () => (cell ??= Memory.alloc(32)); let cell: NativePointer | undefined;
export function deepNumbers(obj: Ref, klass: string, name: string, count: number, value?: number[]): number[] {
  if (!alive(obj)) throw new Error(`${name} on something that is gone`);
  const key = `${klass}/${name}`; let way = plains.get(key);
  if (way === undefined) {
    const own = cls(klass)?.fn(name, value ? 1 : 0), old = own ? null : engine(`${klass}::${name}_Injected`, "void", ["pointer", "pointer"]), next = own || old ? null : resolve(`${klass}::${name}_Injected`, "void", ["pointer", "pointer"]);
    const run = old ? (o: Ref) => old(o, cells()) : next ? (o: Ref) => next(nativeOf(o), cells()) : null;
    way = own ? (o, v) => (v ? own.call(o, v) : own.call(o)) : run ? (o, v) => { if (v) { cells().writeByteArray(new Float32Array(v).buffer as ArrayBuffer); run(o); return v; } run(o); return Array.from(new Float32Array(cells().readByteArray(count * 4)!)); } : null;
    plains.set(key, way);
  }
  if (!way) throw new Error(`the game has no ${name}`);
  return way(obj, value);
}

const byHandle = new Map<string, Cls>();
function wrap(handle: NativePointer): Cls {
  const key = handle.toString();
  let found = byHandle.get(key);
  if (!found) byHandle.set(key, found = new Cls(new Il2Cpp.Class(handle)));
  return found;
}

const byName = new Map<string, Cls | null>();
let shortNames: Map<string, NativePointer> | null = null;
/** Finds a class by full name in any assembly without starting it. */
export function cls(name: string): Cls | null {
  let found = byName.get(name);
  if (found === undefined) {
    found = null;
    for (const assembly of Il2Cpp.domain.assemblies) {
      const klass = assembly.image.tryClass(name);
      if (klass) { found = wrap(klass.handle); break; }
    }
    const moved = found ? undefined : shortNames?.get(name.split(".").pop()!);
    if (moved) found = wrap(moved);
    byName.set(name, found);
  }
  return found;
}

/** Updates sometimes move a class to another namespace. This is slow so it must not run on the main thread. */
export function findMoved(names: string[]) {
  const lost = names.filter(n => !/^(UnityEngine|Photon)\./.test(n) && !cls(n));
  if (!lost.length || shortNames) return;
  const wanted = new Set(lost.map(n => n.split(".").pop()!)), found = new Map<string, NativePointer>();
  attempt("search for moved classes", () => {
    for (const klass of Il2Cpp.domain.tryAssembly("Assembly-CSharp")?.image.classes ?? []) {
      const short = klass.name;
      if (wanted.has(short) && !found.has(short)) { found.set(short, klass.handle); log(`${short} moved to ${klass.fullName}`); }
    }
  });
  shortNames = found;
  for (const name of lost) byName.delete(name);
}

export function need(name: string): Cls {
  const klass = cls(name);
  if (!klass) throw new Error(`class ${name} not found`);
  return klass;
}

/** Class of a live object. The first pointer of every managed object is its class. */
export const classOf = (obj: Ref): Cls => wrap(obj.readPointer());

/** Field or property of an object. Tries each name until one exists. */
export function get(obj: Ref, ...names: string[]): any {
  const fast = core();
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (fast) {
      let place = places.get(name);
      if (!place) places.set(name, place = new Seen());
      const state = fast.fetch(obj, place.at);
      if (state < 2) return answer(state, place.shapes[place.hit[1]]!);
      if (state === 5) continue;
      if (state === 4) throw new Error(`${name} of something that is gone`);
      if (state === 2) throw new GameError(`${classOf(obj).name}.${name} threw ${describe(POINTER.readPointer())}`);
      if (state === 3) place.learn(classOf(obj), name, obj);
    }
    const g = classOf(obj).getter(name);
    if (g) return g(obj);
  }
  return undefined;
}

/** Remembers how a name can be read for the last few classes that were asked for it. */
class Seen {
  readonly at = Memory.alloc(8 + MANY * 32);
  readonly hit = new Int32Array(ArrayBuffer.wrap(this.at, 8));
  shapes: (Shape | null)[] = [];
  private turn = 0;
  learn(klass: Cls, name: string, obj: Ref) {
    const way = klass.way(name), i = this.turn++ % MANY, to = this.at.add(8 + i * 32);
    to.writePointer(obj.readPointer()); to.add(8).writePointer(way?.method ?? NULL);
    // -1 is a name that this class does not have and -2 one that the script has to read.
    [way?.offset ?? 0, way ? way.kind : klass.getter(name) ? -2 : -1, way?.shape.size ?? 0, way?.method && klass.isUnity ? pointerAt() : 0].forEach((v, k) => to.add(16 + k * 4).writeS32(v));
    this.shapes[i] = way?.shape ?? null;
    this.hit[0] = Math.min(MANY, this.turn);
  }
}
const MANY = 12;
const places = new Map<string, Seen>();

/** Reads a member of a member. The outer one can be an object or a plain struct. */
export function inside(obj: Ref, outer: string[], inner: string): any {
  const klass = classOf(obj);
  for (const name of outer) {
    const part = klass.struct(name);
    if (part) {
      const field = part.inner.getter(inner);
      // Field offsets of a struct count an object header that is not there.
      return field ? field(part.at(obj).sub(HEADER)) : undefined;
    }
    const value = get(obj, name);
    if (value instanceof NativePointer && !value.isNull()) return get(value, inner);
  }
  return undefined;
}

export function set(obj: Ref, name: string, value: any): boolean {
  const s = classOf(obj).setter(name);
  if (s) s(obj, value);
  return !!s;
}

export function call(obj: Ref, name: string, ...args: any[]): any {
  const klass = classOf(obj), fn = klass.fn(name, args.length);
  if (!fn) throw new Error(`${klass.name}.${name} not found`);
  return fn.call(obj, ...args);
}

export const has = (obj: Ref, name: string): boolean => classOf(obj).has(name);

let cachedPtr = -1;
/** Where every Unity object keeps the engine's own side of it. */
const pointerAt = (): number => (cachedPtr < 0 ? (cachedPtr = need("UnityEngine.Object").raw.field("m_CachedPtr").offset) : cachedPtr);
/** True when a Unity object is not null and has not been destroyed. */
export function alive(obj: Ref | null | undefined): obj is Ref {
  if (!obj || obj.isNull()) return false;
  const fast = core(), at = pointerAt();
  return fast ? fast.living(obj, at) !== 0 : !obj.add(at).readPointer().isNull();
}
/** Runs one of the engine's own functions that only work with a few numbers. False when the object is gone. own is for the ones that want the engine's side of it. */
export function hot(fn: NativePointer, obj: Ref, method: NativePointer, own: boolean): boolean {
  const fast = core();
  if (fast) return fast.hot(fn, obj, method, pointerAt(), own ? 1 : 0) !== 0;
  if (!alive(obj)) return false;
  let run = direct.get(fn.toString());
  if (!run) direct.set(fn.toString(), run = new NativeFunction(fn, "void", ["pointer", "pointer", "pointer"]) as any);
  run!(own ? nativeOf(obj) : obj, VALUE, method);
  return true;
}
const direct = new Map<string, (...args: NativePointer[]) => void>();
/** Pointer to the engine's own side of a Unity object. */
export const nativeOf = (obj: Ref): NativePointer => { if (!alive(obj)) throw new Error("object is gone"); return obj.add(cachedPtr).readPointer(); };

/** Static singleton that is still alive. */
export function single(name: string, ...members: string[]): Ref | null {
  const klass = cls(name);
  if (!klass) return null;
  for (const member of members.length ? members : ["Instance", "instance", "_instance"]) {
    const g = klass.getter(member);
    const value = g ? attempt(`${name}.${member}`, () => g(null)) : null;
    if (alive(value)) return value;
  }
  return null;
}

/** Copies a managed array or list of objects into a JS array. */
export function list(obj: Ref | null | undefined): Ref[] {
  if (!obj || obj.isNull()) return [];
  const klass = classOf(obj);
  if (klass.name.endsWith("[]")) return elements(obj, Il2Cpp.exports.arrayGetLength(obj));
  const items = klass.getter("_items"), size = klass.getter("_size");
  if (items && size) { const array = items(obj); return array ? elements(array, size(obj)) : []; }
  const count = klass.fn("get_Count", 0) ?? klass.fn("get_Length", 0), item = klass.fn("get_Item", ["System.Int32"]);
  if (!count || !item) throw new Error(`cannot list ${klass.name}`);
  return Array.from({ length: count.call(obj) }, (_, i) => item.call(obj, i)).filter(Boolean);
}

const ARRAY_DATA = Process.pointerSize * 4;
/** Length and single entries of a managed array for lists that are too long to copy at once. */
export const lengthOf = (array: Ref): number => Il2Cpp.exports.arrayGetLength(array);
export function entry(array: Ref, i: number): Ref | null { const p = array.add(ARRAY_DATA + i * Process.pointerSize).readPointer(); return p.isNull() ? null : p; }
function elements(array: Ref, length: number): Ref[] {
  const out: Ref[] = [];
  for (let i = 0; i < length; i++) {
    const p = array.add(ARRAY_DATA + i * Process.pointerSize).readPointer();
    if (!p.isNull()) out.push(p);
  }
  return out;
}

/** Numbers of a managed float array. */
export function floats(array: Ref | null | undefined): number[] {
  if (!array || array.isNull() || classOf(array).name !== "Single[]") return [];
  const n = Math.min(64, Il2Cpp.exports.arrayGetLength(array));
  return Array.from({ length: n }, (_, i) => array.add(ARRAY_DATA + i * 4).readFloat());
}

/** One text out of every entry of an array. Works for objects and for structs that sit right in the array. */
export function column(array: Ref | null | undefined, name: string): string[] {
  if (!array || array.isNull()) return [];
  const element = new Il2Cpp.Class(array.readPointer()).elementClass, field = element?.tryField(name);
  if (!element || !field) return [];
  const n = Math.min(64, Il2Cpp.exports.arrayGetLength(array)), size = element.isValueType ? element.valueTypeSize : 0, out: string[] = [];
  for (let i = 0; i < n; i++) {
    const at = size ? array.add(ARRAY_DATA + i * size - HEADER) : entry(array, i), text = at && str(at.add(field.offset).readPointer());
    if (text) out.push(text);
  }
  return out;
}

/** String keys of a Dictionary or the values of a HashSet of strings. Reads the slots directly so nothing is allocated. */
export function strings(obj: Ref | null | undefined): string[] {
  if (!obj || obj.isNull()) return [];
  const klass = classOf(obj), out: string[] = [];
  const slots = klass.getter("_slots") ?? klass.getter("_entries") ?? klass.getter("entries");
  const last = klass.getter("_lastIndex") ?? klass.getter("_count") ?? klass.getter("count");
  if (!slots || !last) return out;
  const array = slots(obj);
  if (!array) return out;
  const element = new Il2Cpp.Class(array.readPointer()).elementClass;
  if (!element) return out;
  const size = element.valueTypeSize;
  const value = element.tryField("key") ?? element.tryField("value") ?? element.tryField("Value");
  const hash = element.tryField("hashCode") ?? element.tryField("HashCode");
  if (!value || !hash || value.type.name !== "System.String") return out;
  const vo = value.offset - HEADER, ho = hash.offset - HEADER;
  for (let i = 0, n = last(obj); i < n; i++) {
    const slot = array.add(ARRAY_DATA + i * size);
    if (slot.add(ho).readS32() < 0) continue;
    const text = str(slot.add(vo).readPointer());
    if (text !== null) out.push(text);
  }
  return out;
}

/** Text keys of a table that can have anything as a key. Reads the slots directly so nothing is allocated. */
export function names(obj: Ref | null | undefined, max = 80): string[] {
  if (!obj || obj.isNull()) return [];
  const klass = classOf(obj), slots = klass.getter("_entries") ?? klass.getter("entries"), last = klass.getter("_count") ?? klass.getter("count"), out: string[] = [];
  const array = slots && last ? slots(obj) : null;
  if (!array) return out;
  const element = new Il2Cpp.Class(array.readPointer()).elementClass, key = element?.tryField("key");
  if (!element || !key) return out;
  const size = element.valueTypeSize, at = key.offset - HEADER, n = Math.min(last!(obj), Il2Cpp.exports.arrayGetLength(array));
  for (let i = 0; i < n && out.length < max; i++) {
    // A slot that was given back has no key.
    const p = array.add(ARRAY_DATA + i * size + at).readPointer();
    if (p.isNull() || classOf(p).name !== "String") continue;
    const text = str(p);
    if (text) out.push(text.slice(0, 80));
  }
  return out;
}

/** The text that belongs to one text key of a table that can have anything in it. Reads the slots directly so nothing is allocated. */
export function textOf(obj: Ref | null | undefined, wanted: string): string | null {
  if (!obj || obj.isNull()) return null;
  const klass = classOf(obj), slots = klass.getter("_entries") ?? klass.getter("entries"), last = klass.getter("_count") ?? klass.getter("count"), array = slots && last ? slots(obj) : null;
  if (!array) return null;
  const element = new Il2Cpp.Class(array.readPointer()).elementClass, key = element?.tryField("key"), value = element?.tryField("value");
  if (!element || !key || !value) return null;
  const size = element.valueTypeSize, n = Math.min(last!(obj), Il2Cpp.exports.arrayGetLength(array));
  for (let i = 0; i < n; i++) {
    const slot = array.add(ARRAY_DATA + i * size), k = slot.add(key.offset - HEADER).readPointer();
    if (k.isNull() || classOf(k).name !== "String" || str(k) !== wanted) continue;
    const v = slot.add(value.offset - HEADER).readPointer();
    return v.isNull() || classOf(v).name !== "String" ? null : str(v);
  }
  return null;
}

/** A managed array out of plain bytes. stride is how many of them belong to one element. */
export function bytes(all: Uint8Array, element = "System.Byte", stride = 1): Ref {
  const array = hold(Il2Cpp.exports.arrayNew(need(element).raw.handle, all.length / stride));
  new Uint8Array(ArrayBuffer.wrap(array.add(ARRAY_DATA), all.length)).set(all);
  return array;
}

/** Puts an object into one of the arrays from below. */
export const place = (array: Ref, i: number, obj: Ref | null) => { array.add(ARRAY_DATA + i * Process.pointerSize).writePointer(obj ?? NULL); };
/** An empty managed array for things of that class. It has to be pinned by whoever keeps it. */
export const shelf = (element: string, room: number): Ref => Il2Cpp.exports.arrayNew(need(element).raw.handle, room);

/** Pinned managed array of plain values that is reused so refreshing a mesh makes no garbage. */
export class Buffer {
  private array: Ref | null = null;
  private free: (() => void) | null = null;
  capacity = 0;

  constructor(private element: string, readonly stride: number) {}

  /** Makes room for at least this many elements. */
  reserve(count: number): Ref {
    if (!this.array || count > this.capacity) {
      this.free?.();
      // Always a multiple of 3 because Unity refuses any other amount of triangle corners and only tells its own log.
      let size = Math.max(96, this.capacity);
      while (size < count) size *= 2;
      this.array = Il2Cpp.exports.arrayNew(need(this.element).raw.handle, size);
      this.free = pin(this.array);
      this.capacity = size;
      this.view = ArrayBuffer.wrap(this.array.add(ARRAY_DATA), size * this.stride);
    }
    return this.array;
  }

  get ref(): Ref { return this.array!; }

  /** Fills the start of it from other memory. */
  copy(from: NativePointer, count: number) { if (count) Memory.copy(this.array!.add(ARRAY_DATA), from, count * this.stride); }

  /** Lets the collector have it. */
  drop() { this.free?.(); this.free = this.array = this.view = null; this.capacity = 0; }

  /** The numbers inside the game's array. Writing here needs no copy in between. Only valid until the next reserve. */
  view: ArrayBuffer | null = null;
}
