import { IDLE, spin, type Pose as Dance } from "./dance.ts";
import { alive, attempt, call, classOf, cls, deep, deepNumbers, entry, get, lengthOf, log, nativeOf, need, pin, place, set, shelf, type Ref } from "./il2.ts";
import { measure, NORMAL, stand, type Bones, type Frame } from "./limbs.ts";
import type { NetPose } from "./netdance.ts";
import { add, conj, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { Tf } from "./unity.ts";
import type { Pose, Side } from "./world.ts";

const T = "UnityEngine.Transform", R = "UnityEngine.Renderer", SKIN = "UnityEngine.SkinnedMeshRenderer";
/** More things than this on one gorilla are not worth it. */
const MOST = 72;

/** One finger. Its bones and how they turn when it is open and when it is closed. */
export interface Digit { bones: Tf[]; open: Quat[]; closed: Quat[] }
/** Where everything is on the gorilla that gets copied. The arms are the bone that they hang on and the upper arm and the lower one and the hand. */
export interface Source {
  root: Tf; body: Tf; head: Tf; arms: Record<Side, Tf[]>; fingers: Record<Side, (Digit | null)[]>;
  /** How the upper and the lower arm hang there when nobody moves them. */
  rest: { left: [Quat, Quat]; right: [Quat, Quat] } | null;
  /** How the head bone turns when the eyes look straight ahead. */
  look: Quat | null;
  renderers: Ref[]; size: number; /** This one is part of the copy even though the game does not show it right now. */ always?: Ref | null;
  /** Lets go of everything above. */
  release(): void;
}
interface Twin { go: Ref; tf: Tf }

/**
 * A second gorilla that looks exactly like the first one. It has no scripts and nothing to touch and nobody else sees it.
 * It gets built in small steps because a gorilla has a lot of bones.
 */
export class Double {
  private twins = new Map<string, Twin>();
  private baseTwin: Twin | null = null;
  private holder: Twin;
  private work: Generator | null;
  private frame: Frame; private body: Quat; private base: V3; private size: number; private wide: V3 = [1, 1, 1];
  /** The bones that move with how they were when the copy was made. */
  private moving: { tf: Tf; from: Quat }[] = []; private digits: Record<Side, (Digit | null)[]> = { left: [], right: [] };
  private neck: Quat = [0, 0, 0, 1]; private start: Pose; private top: V3;
  private real: { obj: Ref; free: () => void }[] = []; private off = false;
  private now: Pose & { size: number } = { pos: [0, 0, 0], rot: [0, 0, 0, 1], size: 1 };
  private gone = false; private seen = false;
  /** How many things it took along. */
  parts = 0;

  constructor(private from: Source) {
    const where = (tf: Tf): Pose => ({ pos: tf.position, rot: tf.rotation }), knuckle = (side: Side, i: number) => from.fingers[side][i]?.bones[0].position;
    const [l1, l2, r1, r2] = [knuckle("left", 0), knuckle("left", 1), knuckle("right", 0), knuckle("right", 1)];
    if (!l1 || !l2 || !r1 || !r2) throw new Error("the gorilla has no fingers");
    const bones: Bones = { body: where(from.body), head: where(from.head), left: from.arms.left.map(where), right: from.arms.right.map(where), knuckles: { left: [l1, l2], right: [r1, r2] }, rest: from.rest, up: rotate(from.root.rotation, [0, 1, 0]) };
    const m = measure(bones) ?? spare(from, bones);
    this.size = m.size; this.body = m.body; this.base = m.base; this.frame = from.look ? { ...m.frame, head: from.look } : m.frame;
    const back = conj(qmul(bones.body.rot, conj(m.body))), above = from.head.parent, root = from.root.position;
    this.neck = above ? conj(qmul(back, above.rotation)) : conj(m.body); above?.release();
    const hips = sub(bones.body.pos, rotate(conj(back), times(m.base, m.size)));
    this.start = { pos: hips, rot: conj(back) }; this.top = times(rotate(back, sub(root, hips)), 1 / m.size);
    this.wide = attempt("size of a bone", () => deepNumbers(from.body.obj, T, "get_lossyScale", 3) as V3) ?? [m.size, m.size, m.size];
    for (const obj of from.renderers) this.real.push({ obj, free: pin(obj) });
    this.holder = this.create("LibPasteMonke", null);
    call(this.holder.go, "SetActive", false);
    attempt("keep monke", () => need("UnityEngine.Object").call("DontDestroyOnLoad", this.holder.go));
    this.work = this.build();
  }

  get alive() { return !this.gone && alive(this.holder.go) && (this.work !== null || this.moving.every(m => m.tf.alive)) && (this.work === null || (this.from.body.alive && this.from.head.alive)); }
  get ready() { return !this.gone && !this.work; }
  /** Builds for about this many milliseconds. True once it is done. */
  grow(ms: number): boolean { const until = Date.now() + ms; while (this.work && Date.now() < until) if (this.work.next().done) this.work = null; return this.ready; }

  private create(name: string, parent: Tf | null): Twin {
    const GO = need("UnityEngine.GameObject"), go = GO.alloc(), free = pin(go);
    GO.fn(".ctor", ["System.String"])!.call(go, name);
    const tf = new Tf(call(go, "get_transform")), release = tf.release; (tf as { release: () => void }).release = () => { release(); free(); };
    if (parent) hang(tf.obj, parent.obj);
    return { go, tf };
  }

  /** The same bone on the copy. A bone that hangs somewhere else still goes along with the body. */
  private twin(obj: Ref, depth = 0): Twin | null {
    const key = nativeOf(obj).toString(), old = this.twins.get(key);
    if (old) return old;
    let parent: Ref | null = null;
    if (depth < 40) { try { parent = call(obj, "get_parent"); } catch { parent = null; } }
    let up: Twin | null = null;
    if (alive(parent)) { const free = pin(parent); up = this.twin(parent, depth + 1); free(); }
    else up = this.baseTwin;
    if (!up) return null;
    const made = this.create("LibPasteBone", up.tf);
    this.twins.set(key, made);
    if (alive(parent)) same(obj, made.tf.obj);
    else attach(obj, made.tf.obj, this.from.body, this.wide);
    return made;
  }

  /** Clones one renderer onto the copy. Returns true when something was added. */
  private part(obj: Ref, force: boolean): boolean {
    const { from } = this, body = this.baseTwin;
    let done = false;
    attempt("a part of the copy", () => {
      if (!body || !alive(obj) || (!force && !wanted(obj) && !(from.always && obj.equals(from.always)))) return;
      const tf: Ref = call(obj, "get_transform"), skin = classOf(obj).name === "SkinnedMeshRenderer";
      let mesh: Ref | null = attempt("mesh of a part", () => skin ? deep(obj, SKIN, "get_sharedMesh", "get") : meshOf(obj)) ?? null;
      if (!alive(mesh)) mesh = attempt("mesh of a part again", () => skin ? get(obj, "sharedMesh") ?? get(obj, "mesh") : null) ?? null;
      if (!alive(mesh)) return;
      const free = [pin(tf), pin(mesh)], hold = (o: Ref) => { free.push(pin(o)); return o; };
      try {
        let home = skin ? null : this.twin(tf);
        if (!home) {
          home = this.create("LibPastePart", body.tf); this.twins.set(`${nativeOf(tf)} part`, home);
          // Things that hang next to the body still go along with it.
          if (!skin) attach(tf, home.tf.obj, from.body, this.wide);
        }
        const add = need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"]);
        if (!add) return;
        const made: Ref = hold(add.call(home.go, need(skin ? SKIN : "UnityEngine.MeshRenderer").typeObject));
        if (!alive(made)) return;
        if (skin) {
          setMesh(made, SKIN, mesh);
          attempt("bones of the copy", () => {
            let list: Ref | null = null;
            try { list = deep(obj, SKIN, "get_bones", "get"); } catch { /* try the property */ }
            if (!list) list = get(obj, "bones") ?? null;
            if (!list) return;
            const n = lengthOf(list), mine = hold(shelf(T, n));
            for (let i = 0; i < n; i++) { const b = entry(list, i); place(mine, i, alive(b) ? this.twin(b)?.tf.obj ?? body.tf.obj : null); }
            try { deep(made, SKIN, "set_bones", "array", mine); } catch { set(made, "bones", mine); }
          });
          attempt("root bone", () => { const root: Ref | null = deep(obj, SKIN, "get_rootBone", "get"); deep(made, SKIN, "set_rootBone", "object", (alive(root) && this.twin(root)?.tf.obj) || body.tf.obj); });
          attempt("size of the copy", () => deep(made, SKIN, "set_updateWhenOffscreen", "bool", true));
        } else {
          const filter: Ref = hold(add.call(home.go, need("UnityEngine.MeshFilter").typeObject));
          attempt("mesh of the copy", () => { call(filter, "set_sharedMesh", mesh); return true; });
          attempt("mesh of the copy again", () => deep(filter, "UnityEngine.MeshFilter", "set_sharedMesh", "object", mesh));
        }
        attempt("materials of the copy", () => dress(obj, made));
        this.parts++; done = true;
      } finally { for (const f of free) f(); }
    });
    return done;
  }

  private *build(): Generator {
    const { from } = this, body = this.create("LibPasteBody", this.holder.tf);
    this.baseTwin = body;
    this.twins.set(nativeOf(from.body.obj).toString(), body);
    const bones = [from.head, ...from.arms.left.slice(1), ...from.arms.right.slice(1)];
    for (const b of bones) { const own = this.twin(b.obj); if (!own) throw new Error("a bone does not hang on the body"); this.moving.push({ tf: own.tf, from: (localNumbers(b.obj, "get_localRotation", 4) ?? [0, 0, 0, 1]) as Quat }); yield; }
    // The game moves the hand bone on its own instead of hanging it on the forearm. On the copy it hangs on the forearm.
    for (const [side, lowerAt, handAt] of [["left", 2, 3], ["right", 5, 6]] as const) {
      const lower = this.moving[lowerAt].tf, hand = this.moving[handAt].tf;
      if (!alive(hand.obj) || !alive(lower.obj)) continue;
      const rest = qmul(conj(lower.rotation), hand.rotation), parent = call(hand.obj, "get_parent");
      if (!alive(parent) || !nativeOf(parent).equals(nativeOf(lower.obj))) hang(hand.obj, lower.obj);
      writeLocal(hand.obj, "set_localPosition", 3, (side === "left" ? this.frame.left : this.frame.right).short);
      writeLocal(hand.obj, "set_localRotation", 4, rest);
      this.moving[handAt].from = rest;
    }
    for (const side of ["left", "right"] as const) for (const d of from.fingers[side]) {
      const bones: Tf[] = [], open: Quat[] = [], closed: Quat[] = [];
      if (d) for (let i = 0; i < d.bones.length; i++) { const twin = this.twin(d.bones[i].obj); if (twin) { bones.push(twin.tf); open.push(d.open[i] ?? [0, 0, 0, 1]); closed.push(d.closed[i] ?? [0, 0, 0, 1]); } }
      this.digits[side].push(bones.length ? { open, closed, bones } : null); yield;
    }
    for (const { obj } of this.real) { if (this.parts >= MOST) break; this.part(obj, false); yield; }
    if (!this.parts) for (const { obj } of this.real) { if (this.parts >= MOST) break; this.part(obj, true); yield; }
    if (!this.parts) throw new Error("nothing on it could be copied");
    // Only the bones that move have to stay in our hands.
    const keep = new Set([...this.moving.map(m => m.tf), ...Object.values(this.digits).flat().flatMap(d => d?.bones ?? []), body.tf]);
    for (const t of this.twins.values()) if (!keep.has(t.tf)) t.tf.release();
    this.trunk = body.tf; this.twins.clear(); from.release();
    log(`a copy of a gorilla with ${this.parts} parts`);
  }
  private trunk: Tf | null = null;

  /** place is the spot on the floor. grow is how big it is and k goes from how the real one stood at the start to the dance. */
  show(at: Pose, size: number, p: Dance, grow = 1, k = 1) {
    if (!this.ready || !this.trunk) return;
    const s = stand(this.frame, p), big = size * grow; let pos = add(at.pos, rotate(at.rot, times(s.body.pos, big))), rot = qmul(at.rot, s.body.rot);
    const all = [qmul(this.neck, s.head), s.left.upper, s.left.lower, s.left.hand, s.right.upper, s.right.lower, s.right.hand];
    if (k < 1) { pos = add(this.start.pos, times(sub(pos, this.start.pos), k)); rot = toward(this.start.rot, rot, k); }
    this.trunk.position = add(pos, rotate(rot, times(this.base, big))); this.trunk.rotation = qmul(rot, this.body);
    writeLocal(this.trunk.obj, "set_localScale", 3, this.wide.map(v => (v / this.size) * big));
    this.moving.forEach((m, i) => { m.tf.bend = k < 1 ? toward(m.from, all[i], k) : all[i]; });
    for (const side of ["left", "right"] as const) this.digits[side].forEach((d, i) => d?.bones.forEach((b, j) => { b.bend = toward(d.open[j], d.closed[j], p[side].curl[i]); }));
    this.now = { pos, rot, size: big };
    if (!this.seen) { this.seen = true; call(this.holder.go, "SetActive", true); }
  }
  /** What the whole gorilla turns around on the copy. */
  get root(): Pose & { size: number } { const { pos, rot, size } = this.now; return { pos: add(pos, rotate(rot, times(this.top, size))), rot, size }; }

  /** Where this dance puts the real gorilla's root, head, hands, and fingers for the network. */
  netPose(p: Dance): NetPose {
    const s = stand(this.frame, p), turn = spin(p.turn);
    const hand = (side: "left" | "right") => {
      const arm = side === "left" ? this.frame.left : this.frame.right, b = side === "left" ? s.left : s.right;
      const upper = qmul(arm.hold, b.upper), lower = qmul(upper, b.lower);
      return { pos: sub(b.wrist, this.top), rot: qmul(lower, b.hand) };
    };
    return {
      rootMove: add(sub(p.body, IDLE.body), sub(rotate(turn, this.top), this.top)),
      rootTurn: turn, head: qmul(this.neck, s.head),
      left: hand("left"), right: hand("right"),
      curl: { left: p.left.curl, right: p.right.curl },
    };
  }

  /** Takes the real one out of the picture while the copy stands in its place. False when the game cannot do that. */
  hide(on: boolean): boolean {
    if (on === this.off) return true;
    let fine = true;
    for (const { obj } of this.real) if (alive(obj)) { try { deep(obj, R, "set_forceRenderingOff", "bool", on); } catch { fine = false; break; } }
    if (on && !fine) { this.off = true; this.hide(false); return false; }
    this.off = on;
    return true;
  }

  release() {
    if (this.gone) return;
    attempt("show the real one", () => this.hide(false));
    this.gone = true;
    attempt("drop the copy", () => { if (alive(this.holder.go)) need("UnityEngine.Object").fn("Destroy", ["UnityEngine.Object"])?.call(null, this.holder.go); });
    for (const r of this.real) r.free();
    if (this.work) { for (const t of this.twins.values()) t.tf.release(); this.from.release(); }
    else { for (const m of this.moving) m.tf.release(); for (const d of Object.values(this.digits).flat()) for (const b of d?.bones ?? []) b.release(); this.trunk?.release(); }
    this.holder.tf.release(); this.twins.clear(); this.moving = []; this.real = []; this.work = null;
  }
}

/** A game that builds its gorilla in a strange way still gets a copy that dances with the usual arms. */
function spare(from: Source, b: Bones): NonNullable<ReturnType<typeof measure>> {
  const size = from.size > 0.01 && from.size < 100 ? from.size : 1, back = conj(from.root.rotation);
  return { frame: NORMAL, size, body: qmul(back, b.body.rot), base: [0, 0, 0] };
}

/** Names and places for the log so it can be fixed without guessing. */
function told(from: Source, b: Bones): string {
  const name = (t: Tf) => attempt("name of a bone", () => String(call(t.obj, "get_name"))) ?? "?", mm = (v: V3) => v.map((n, i) => Math.round((n - b.body.pos[i]) * 1000)).join(" ");
  return [["body", from.body, b.body], ["head", from.head, b.head], ...(["left", "right"] as const).flatMap(s => from.arms[s].map((t, i) => [`${s}${i}`, t, b[s][i]]))].map(([what, t, j]) => `${what} ${name(t as Tf)} ${mm((j as Bones["body"]).pos)}`).join(" / ");
}

function hang(obj: Ref, parent: Ref) {
  const K = need(T), two = K.fn("SetParent", [T, "System.Boolean"]), one = two ? null : K.fn("SetParent", [T]) ?? K.fn("set_parent", 1);
  if (two) two.call(obj, parent, false); else if (one) one.call(obj, parent); else deep(obj, T, "SetParent", "object", parent);
}
/** Reads a few numbers of a transform. Deep calls first, the usual calls next. */
function localNumbers(obj: Ref, name: string, count: number): number[] | null {
  try { const v = deepNumbers(obj, T, name, count); if (Array.isArray(v) && v.length === count) return v; } catch { /* try the normal way */ }
  try { const v = call(obj, name); if (Array.isArray(v) && v.length === count) return v; } catch { /* the game cannot say */ }
  return null;
}
function writeLocal(obj: Ref, name: string, count: number, value: number[]): boolean {
  try { deepNumbers(obj, T, name, count, value); return true; } catch { /* try the normal way */ }
  try { call(obj, name, value); return true; } catch { return false; }
}
/** Puts it in the same place compared to what it hangs on. */
function same(from: Ref, to: Ref) {
  for (const [name, n] of [["localPosition", 3], ["localRotation", 4], ["localScale", 3]] as const) {
    const value = localNumbers(from, `get_${name}`, n);
    if (value) writeLocal(to, `set_${name}`, n, value);
  }
}
/** Puts the top of a bone tree that does not hang on the body in the same place compared to the body. */
function attach(obj: Ref, to: Ref, body: Tf, wide: V3) {
  const t = new Tf(obj), pos = t.position, rot = t.rotation;
  t.release();
  const r = conj(body.rotation), p = rotate(r, sub(pos, body.position));
  const scale = localNumbers(obj, "get_lossyScale", 3) ?? [1, 1, 1];
  writeLocal(to, "set_localPosition", 3, p.map((v, i) => v / (wide[i] || 1)));
  writeLocal(to, "set_localRotation", 4, qmul(r, rot));
  writeLocal(to, "set_localScale", 3, scale.map((v, i) => v / (wide[i] || 1)));
}
function setMesh(to: Ref, klass: string, mesh: Ref): boolean {
  for (const method of ["set_sharedMesh", "set_mesh"]) {
    try { deep(to, klass, method, "object", mesh); return true; } catch { /* try the normal way */ }
    try { call(to, method, mesh); return true; } catch { /* try the next one */ }
  }
  try { return set(to, "sharedMesh", mesh); } catch { return false; }
}

const layers = new Map<string, number>();
const layer = (name: string): number => { let n = layers.get(name); if (n === undefined) layers.set(name, n = (attempt("layer", () => cls("UnityEngine.LayerMask")?.fn("NameToLayer", 1)?.call(null, name)) as number | undefined) ?? -1); return n; };
/** Some things are only for your own eyes and would be there twice. */
function wanted(obj: Ref): boolean {
  if (get(obj, "enabled") === false) return false;
  const on = attempt("layer of a part", () => { const go: Ref = call(obj, "get_gameObject"); return classOf(go).fn("get_layer", 0)?.call(go) as number | undefined; }) ?? 0;
  return !["NoMirror", "FirstPersonOnly"].some(n => layer(n) === on);
}
function meshOf(obj: Ref): Ref | null {
  const own = classOf(obj).fn("GetComponent", ["System.Type"]), filter: Ref | null = own?.call(obj, need("UnityEngine.MeshFilter").typeObject) ?? null;
  if (!alive(filter)) return null;
  try { const mesh = deep(filter, "UnityEngine.MeshFilter", "get_sharedMesh", "get"); if (alive(mesh)) return mesh; } catch { /* try the normal way */ }
  try { const mesh = call(filter, "get_sharedMesh"); if (alive(mesh)) return mesh; } catch { /* try the property */ }
  return get(filter, "sharedMesh") ?? get(filter, "mesh") ?? null;
}

/** Gives it the same materials. They are shared so a new color or lava shows up on both. */
function dress(from: Ref, to: Ref) {
  let all: Ref | null = null;
  try { all = deep(from, R, "get_sharedMaterials", "get", undefined, "GetSharedMaterialArray") as Ref | null; } catch { /* try the normal way */ }
  if (!all) { try { all = call(from, "get_sharedMaterials") ?? null; } catch { /* try the property */ } }
  if (!all) { try { all = get(from, "sharedMaterials") ?? null; } catch { /* use one material below */ } }
  let done = false;
  if (all) {
    const free = pin(all);
    try {
      try { deep(to, R, "set_sharedMaterials", "array", all, "SetMaterialArray"); done = true; } catch { /* try the normal way */ }
      if (!done) { try { call(to, "set_sharedMaterials", all); done = true; } catch { /* try the property */ } }
      if (!done) { try { done = set(to, "sharedMaterials", all) === true; } catch { /* use one material below */ } }
    } finally { free(); }
  }
  if (!done) {
    let mat: Ref | null = null;
    try { mat = deep(from, R, "get_sharedMaterial", "get") as Ref | null; } catch { /* try the normal way */ }
    if (!alive(mat)) { try { mat = call(from, "get_sharedMaterial") ?? null; } catch { /* try the property */ } }
    if (!alive(mat)) { try { mat = get(from, "sharedMaterial") ?? null; } catch { /* no material to copy */ } }
    if (alive(mat)) {
      try { call(to, "set_sharedMaterial", mat); done = true; } catch { /* try the normal way */ }
      if (!done) { try { deep(to, R, "set_sharedMaterial", "object", mat); done = true; } catch { /* try the property */ } }
      if (!done) { try { done = set(to, "sharedMaterial", mat) === true; } catch { /* give up on materials */ } }
    }
  }
  attempt("colors of a part", () => {
    const K = cls("UnityEngine.MaterialPropertyBlock"), own = classOf(from), has = own.fn("HasPropertyBlock", 0), read = own.fn("GetPropertyBlock", 1), write = classOf(to).fn("SetPropertyBlock", 1);
    if (!K || !has || !read || !write || has.call(from) !== true) return;
    const block = K.alloc(), free = pin(block); try { K.fn(".ctor", 0)!.call(block); read.call(from, block); write.call(to, block); } finally { free(); }
  });
}
