import type { Pose as Dance } from "./dance.ts";
import { alive, attempt, call, classOf, cls, deep, deepNumbers, entry, get, lengthOf, log, nativeOf, need, pin, place, shelf, type Ref } from "./il2.ts";
import { measure, NORMAL, stand, type Bones, type Frame } from "./limbs.ts";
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

  /** The same bone on the copy. Null for everything that does not hang on the body. */
  private twin(obj: Ref, deep = 0): Twin | null {
    const key = nativeOf(obj).toString(), old = this.twins.get(key);
    if (old) return old;
    const parent: Ref | null = deep < 40 ? call(obj, "get_parent") : null;
    if (!alive(parent)) return null;
    const free = pin(parent), up = this.twin(parent, deep + 1); free();
    if (!up) return null;
    const made = this.create("LibPasteBone", up.tf);
    this.twins.set(key, made); same(obj, made.tf.obj);
    return made;
  }

  private *build(): Generator {
    const { from } = this, add = need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"])!, body = this.create("LibPasteBody", this.holder.tf);
    this.twins.set(nativeOf(from.body.obj).toString(), body);
    const bones = [from.head, ...from.arms.left.slice(1), ...from.arms.right.slice(1)];
    for (const b of bones) { const own = this.twin(b.obj); if (!own) throw new Error("a bone does not hang on the body"); this.moving.push({ tf: own.tf, from: deepNumbers(b.obj, T, "get_localRotation", 4) as Quat }); yield; }
    for (const side of ["left", "right"] as const) for (const d of from.fingers[side]) { this.digits[side].push(d && { open: d.open, closed: d.closed, bones: d.bones.map(b => this.twin(b.obj)!.tf) }); yield; }
    for (const { obj } of this.real) {
      if (this.parts >= MOST) break;
      attempt("a part of the copy", () => {
        if (!alive(obj) || (!wanted(obj) && !(from.always && obj.equals(from.always)))) return;
        const tf: Ref = call(obj, "get_transform"), skin = classOf(obj).name === "SkinnedMeshRenderer", mesh: Ref | null = skin ? deep(obj, SKIN, "get_sharedMesh", "get") : meshOf(obj);
        if (!alive(mesh)) return;
        const free = [pin(tf), pin(mesh)], hold = (o: Ref) => { free.push(pin(o)); return o; };
        try {
          let home = skin ? null : this.twin(tf);
          if (!home) {
            home = this.create("LibPastePart", body.tf); this.twins.set(`${nativeOf(tf)} part`, home);
            // Things that hang next to the body still go along with it.
            if (!skin) { const t = new Tf(tf), r = conj(from.body.rotation), p = rotate(r, sub(t.position, from.body.position)); deepNumbers(home.tf.obj, T, "set_localPosition", 3, p.map((v, i) => v / (this.wide[i] || 1))); home.tf.bend = qmul(r, t.rotation); const big = deepNumbers(tf, T, "get_lossyScale", 3); deepNumbers(home.tf.obj, T, "set_localScale", 3, big.map((v, i) => v / (this.wide[i] || 1))); t.release(); }
          }
          const made: Ref = hold(add.call(home.go, need(skin ? SKIN : "UnityEngine.MeshRenderer").typeObject));
          if (skin) {
            const list: Ref = hold(deep(obj, SKIN, "get_bones", "get")), n = lengthOf(list), mine = hold(shelf(T, n));
            for (let i = 0; i < n; i++) { const b = entry(list, i); place(mine, i, alive(b) ? this.twin(b)?.tf.obj ?? body.tf.obj : null); }
            deep(made, SKIN, "set_sharedMesh", "object", mesh); deep(made, SKIN, "set_bones", "array", mine);
            attempt("root bone", () => { const root: Ref | null = deep(obj, SKIN, "get_rootBone", "get"); deep(made, SKIN, "set_rootBone", "object", (alive(root) && this.twin(root)?.tf.obj) || body.tf.obj); });
            attempt("size of the copy", () => deep(made, SKIN, "set_updateWhenOffscreen", "bool", true));
          } else { const filter: Ref = hold(add.call(home.go, need("UnityEngine.MeshFilter").typeObject)); call(filter, "set_sharedMesh", mesh); }
          dress(obj, made);
          this.parts++;
        } finally { for (const f of free) f(); }
      });
      yield;
    }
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
    deepNumbers(this.trunk.obj, T, "set_localScale", 3, this.wide.map(v => (v / this.size) * big));
    this.moving.forEach((m, i) => { m.tf.bend = k < 1 ? toward(m.from, all[i], k) : all[i]; });
    for (const side of ["left", "right"] as const) this.digits[side].forEach((d, i) => d?.bones.forEach((b, j) => { b.bend = toward(d.open[j], d.closed[j], p[side].curl[i]); }));
    this.now = { pos, rot, size: big };
    if (!this.seen) { this.seen = true; call(this.holder.go, "SetActive", true); }
  }
  /** What the whole gorilla turns around on the copy. */
  get root(): Pose & { size: number } { const { pos, rot, size } = this.now; return { pos: add(pos, rotate(rot, times(this.top, size))), rot, size }; }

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
/** Puts it in the same place compared to what it hangs on. */
function same(from: Ref, to: Ref) { for (const [name, n] of [["localPosition", 3], ["localRotation", 4], ["localScale", 3]] as const) deepNumbers(to, T, `set_${name}`, n, deepNumbers(from, T, `get_${name}`, n)); }

const layers = new Map<string, number>();
const layer = (name: string): number => { let n = layers.get(name); if (n === undefined) layers.set(name, n = (attempt("layer", () => cls("UnityEngine.LayerMask")?.fn("NameToLayer", 1)?.call(null, name)) as number | undefined) ?? -1); return n; };
/** Some things are only for your own eyes and would be there twice. */
function wanted(obj: Ref): boolean {
  if (get(obj, "enabled") === false) return false;
  const on = attempt("layer of a part", () => { const go: Ref = call(obj, "get_gameObject"); return classOf(go).fn("get_layer", 0)?.call(go) as number | undefined; }) ?? 0;
  return !["NoMirror", "FirstPersonOnly"].some(n => layer(n) === on);
}
function meshOf(obj: Ref): Ref | null { const own = classOf(obj).fn("GetComponent", ["System.Type"]), filter: Ref | null = own?.call(obj, need("UnityEngine.MeshFilter").typeObject) ?? null; return alive(filter) ? deep(filter, "UnityEngine.MeshFilter", "get_sharedMesh", "get") : null; }

/** Gives it the same materials. They are shared so a new color or lava shows up on both. */
function dress(from: Ref, to: Ref) {
  const all = attempt("materials", () => deep(from, R, "get_sharedMaterials", "get", undefined, "GetSharedMaterialArray") as Ref | null);
  const done = all && attempt("more materials", () => { const free = pin(all); try { deep(to, R, "set_sharedMaterials", "array", all, "SetMaterialArray"); return true; } finally { free(); } });
  if (!done) call(to, "set_sharedMaterial", call(from, "get_sharedMaterial"));
  attempt("colors of a part", () => {
    const K = cls("UnityEngine.MaterialPropertyBlock"), own = classOf(from), has = own.fn("HasPropertyBlock", 0), read = own.fn("GetPropertyBlock", 1), write = classOf(to).fn("SetPropertyBlock", 1);
    if (!K || !has || !read || !write || has.call(from) !== true) return;
    const block = K.alloc(), free = pin(block); try { K.fn(".ctor", 0)!.call(block); read.call(from, block); write.call(to, block); } finally { free(); }
  });
}
