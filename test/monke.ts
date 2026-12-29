// A gorilla with bones and skin inside of the test engine. The body comes from a file next to the logs that is not part of this project.
import type { Digit, Source } from "../src/double.ts";
import { Double } from "../src/double.ts";
import { cross, flat } from "../src/fist.ts";
import { alive, attempt, bytes, call, deep, deepNumbers, engine, entry, need, newString, pin, place, set, shelf, type Ref } from "../src/il2.ts";
import { add, conj, length, qmul, rotate, sub, times, type Quat, type V3 } from "../src/math.ts";
import { openPng } from "../src/png.ts";
import { paint as wrap, Tf, texture, uvWay } from "../src/unity.ts";
import type { Pose, Side } from "../src/world.ts";

interface Rig { bones: { name: string; up: number; pos: V3; rot: Quat }[]; verts: V3[]; normals: V3[]; uvs: [number, number][]; weights: [number, number][][]; tris: number[][] }
const T = "UnityEngine.Transform", floats = (v: number[], kind: string, wide: number) => bytes(new Uint8Array(Float32Array.from(v).buffer), kind, wide * 4), ints = (v: number[]) => bytes(new Uint8Array(Int32Array.from(v).buffer), "System.Int32", 4);
const unit = (v: V3) => times(v, 1 / (length(v) || 1)), around = (a: V3, t: number): Quat => { const s = Math.sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)]; };
let rig: Rig | null = null, skins: Ref[] = [];

/** A shader that knows about light. Null means that this engine has none. */
export function litShader(): { shader: Ref; name: string } | null {
  const find = need("UnityEngine.Shader").fn("Find", ["System.String"])!;
  for (const name of ["Standard", "Mobile/Diffuse", "Legacy Shaders/Diffuse", "Legacy Shaders/VertexLit", "Mobile/VertexLit", "Unlit/Texture", "Sprites/Default"]) { const s: Ref = find.call(null, name); if (alive(s)) return { shader: s, name }; }
  return null;
}
/** A sun and a bit of light from everywhere. */
export function sun(): string {
  const GO = need("UnityEngine.GameObject"), go = GO.alloc(), said: string[] = []; pin(go); GO.fn(".ctor", ["System.String"])!.call(go, "Sun");
  const L = "UnityEngine.Light", light: Ref = GO.fn("AddComponent", ["System.Type"])!.call(go, need(L).typeObject); pin(light); new Tf(call(go, "get_transform")).rotation = qmul(around([0, 1, 0], 0.5), around([1, 0, 0], 0.75));
  const attemptAll = (what: string, f: () => void) => { try { f(); said.push(`${what} ok`); } catch (e: any) { said.push(`${what} ${e.message ?? e}`); } };
  attemptAll("type", () => engine(`${L}::set_type`, "void", ["pointer", "int"])!(light, 1)); attemptAll("power", () => engine(`${L}::set_intensity`, "void", ["pointer", "float"])!(light, 1.05));
  const four = Memory.alloc(16); [0.62, 0.62, 0.66, 1].forEach((v, i) => four.add(i * 4).writeFloat(v));
  attemptAll("mode", () => engine("UnityEngine.RenderSettings::set_ambientMode", "void", ["int"])!(3)); attemptAll("around", () => engine("UnityEngine.RenderSettings::set_ambientLight_Injected", "void", ["pointer"])!(four)); attemptAll("sky", () => engine("UnityEngine.RenderSettings::set_ambientSkyColor_Injected", "void", ["pointer"])!(four));
  return said.join(" | ");
}
export function paint(color: V3, picture?: Ref): Ref {
  const M = need("UnityEngine.Material"), mat = M.alloc(), lit = litShader()!; pin(mat); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, lit.shader);
  if (picture) wrap(mat, picture);
  attempt("test color", () => { const f = M.fn("set_color", 1); if (f) f.call(mat, [...color, 1]); else M.fn("SetColor", ["System.String", "UnityEngine.Color"])!.call(mat, "_Color", [...color, 1]); });
  attempt("matte", () => { const f = M.fn("SetFloat", ["System.String", "System.Single"]); f?.call(mat, "_Glossiness", 0.05); f?.call(mat, "_Smoothness", 0.05); });
  return mat;
}

export class Monke {
  readonly root: Tf; readonly bones: Tf[] = []; private bind: { pos: V3; rot: Quat }[] = []; readonly renderers: Ref[] = []; private fingers: Record<Side, Digit[]>;
  constructor(files: string, color: V3) {
    rig ??= JSON.parse(File.readAllText(`${files}/fbx/monke.json`)) as Rig;
    if (!skins.length) skins = ["lightfur", "monkeface"].map(n => { const t = texture(new Uint8Array(File.readAllBytes(`${files}/ref2/pmp/Assets/gorilla/Materials/${n}.png`)), () => openPng(new Uint8Array(File.readAllBytes(`${files}/ref2/pmp/Assets/gorilla/Materials/${n}.png`)))); pin(t); return t; });
    const GO = need("UnityEngine.GameObject"), make = (name: string, up: Tf | null) => { const go = GO.alloc(); pin(go); GO.fn(".ctor", ["System.String"])!.call(go, name); const tf = new Tf(call(go, "get_transform")); if (up) need(T).fn("SetParent", [T, "System.Boolean"])!.call(tf.obj, up.obj, false); return { go, tf }; };
    this.root = make("TestMonke", null).tf;
    for (const b of rig.bones) {
      const { tf } = make(b.name, b.up < 0 ? this.root : this.bones[b.up]); deepNumbers(tf.obj, T, "set_localPosition", 3, b.pos); deepNumbers(tf.obj, T, "set_localRotation", 4, b.rot); this.bones.push(tf);
      const u = this.bind[b.up]; this.bind.push(u ? { pos: add(u.pos, rotate(u.rot, b.pos)), rot: qmul(u.rot, b.rot) } : { pos: b.pos, rot: b.rot });
    }
    // The rig root of the game sits close to the neck.
    const lift: V3 = [0, 0.3474, 0]; deepNumbers(this.bones[0].obj, T, "set_localPosition", 3, sub(rig.bones[0].pos, lift));
    const M = need("UnityEngine.Mesh"), coats = [paint(color, skins[0]), paint([0.92, 0.92, 0.92], skins[0]), paint([1, 1, 1], skins[1])];
    rig.tris.forEach((tris, k) => {
      // Only the points that this part uses.
      const used = new Map<number, number>(), index = tris.map(v => { let n = used.get(v); if (n === undefined) used.set(v, n = used.size); return n; }), all = [...used.keys()], face = k === 2, head = this.id("head"), hb = this.bind[head];
      const seat = (v: V3): V3 => (face ? rotate(conj(hb.rot), sub(v, hb.pos)) : v), turn = (v: V3): V3 => (face ? rotate(conj(hb.rot), v) : v);
      const mesh = M.alloc(); pin(mesh); M.fn(".ctor", 0)!.call(mesh);
      call(mesh, "set_vertices", floats(all.flatMap(i => seat(rig!.verts[i])), "UnityEngine.Vector3", 3)); call(mesh, "set_normals", floats(all.flatMap(i => turn(rig!.normals[i])), "UnityEngine.Vector3", 3)); 
      const { fn, how } = uvWay()!, uv = all.flatMap(i => [...rig!.uvs[i], 0, 0].slice(0, how.size)), sheet = floats(uv, how.element, how.size); fn.call(mesh, ...how.args(sheet, all.length));
      call(mesh, "set_triangles", ints(index));
      const holder = make(["Fur", "Chest", "Face"][k], face ? this.bones[head] : this.root), kind = face ? "MeshRenderer" : "SkinnedMeshRenderer", made: Ref = GO.fn("AddComponent", ["System.Type"])!.call(holder.go, need(`UnityEngine.${kind}`).typeObject); pin(made);
      if (face) call(GO.fn("AddComponent", ["System.Type"])!.call(holder.go, need("UnityEngine.MeshFilter").typeObject), "set_sharedMesh", mesh);
      else {
        // How many bones pull at every point and then all of them in a row with the strongest first.
        const pulls = all.map(i => (rig!.weights[i].length ? [...rig!.weights[i]].sort((a, b) => b[1] - a[1]).slice(0, 4) : [[0, 1] as [number, number]])), sum = pulls.reduce((n, w) => n + w.length, 0), counts = Memory.alloc(all.length), row = Memory.alloc(sum * 8); let at = 0;
        pulls.forEach((w, n) => { counts.add(n).writeU8(w.length); const whole = w.reduce((v, p) => v + p[1], 0); for (const [b, v] of w) { row.add(at).writeFloat(v / whole); row.add(at + 4).writeS32(b); at += 8; } });
        // Column by column and every one of them goes from the body back to the bone.
        const binds = this.bind.flatMap(({ pos, rot }) => { const r = conj(rot), t = rotate(r, times(pos, -1)), x = rotate(r, [1, 0, 0]), y = rotate(r, [0, 1, 0]), z = rotate(r, [0, 0, 1]); return [...x, 0, ...y, 0, ...z, 0, ...t, 1]; });
        engine("UnityEngine.Mesh::InternalSetBoneWeights", "void", ["pointer", "pointer", "int", "pointer", "int"])!(mesh, counts, all.length, row, sum);
        engine("UnityEngine.Mesh::set_bindposes", "void", ["pointer", "pointer"])!(mesh, floats(binds, "UnityEngine.Matrix4x4", 16));
        const list = shelf(T, this.bones.length); pin(list); this.bones.forEach((b, i) => place(list, i, b.obj));
        deep(made, "UnityEngine.SkinnedMeshRenderer", "set_sharedMesh", "object", mesh); deep(made, "UnityEngine.SkinnedMeshRenderer", "set_bones", "array", list); deep(made, "UnityEngine.SkinnedMeshRenderer", "set_rootBone", "object", this.bones[0].obj); deep(made, "UnityEngine.SkinnedMeshRenderer", "set_updateWhenOffscreen", "bool", true);
      }
      call(made, "set_sharedMaterial", coats[k]); this.renderers.push(made);
    });
    const digits = (S: "L" | "R"): Digit[] => {
      const at = (n: string) => this.bind[this.id(`${n}_${S}`)], out = unit(sub(times(add(at("f_index_01").pos, at("f_middle_01").pos), 0.5), at("hand").pos)), side = flat(sub(at("f_index_01").pos, at("f_middle_01").pos), out);
      return ([["f_index_0", [70, 85, 62]], ["f_middle_0", [70, 88, 62]], ["thumb_0", [20, 32]]] as [string, number[]][]).map(([n, angles]) => {
        const ids = angles.map((_, i) => this.id(`${n}${i + 1}_${S}`)), open = ids.map(i => rig!.bones[i].rot), sign = S === "R" ? 1 : -1;
        return { bones: ids.map(i => this.bones[i]), open, closed: ids.map((i, j) => qmul(rig!.bones[i].rot, around(rotate(conj(this.bind[i].rot), side), (sign * angles[j] * Math.PI) / 180))) };
      });
    };
    this.fingers = { left: digits("L"), right: digits("R") }; void cross; void entry; void newString; void set;
  }
  private id(n: string) { return rig!.bones.findIndex(b => b.name === n); }
  bone(n: string) { return this.bones[this.id(n)]; }
  /** p is the place of the neck. */
  at(p: Pose) { this.root.position = p.pos; this.root.rotation = p.rot; }
  show(on: boolean) { for (const r of this.renderers) call(r, "set_enabled", on); }
  /** What the client gets to know about it. */
  double(): Double {
    const copy = (tf: Tf) => new Tf(tf.obj), all: Tf[] = [], take = (tf: Tf) => { const t = copy(tf); all.push(t); return t; }, arm = (S: string) => ["shoulder", "upper_arm", "forearm", "hand"].map(n => take(this.bone(`${n}_${S}`))), fingers = (d: Digit[]) => d.map(f => ({ ...f, bones: f.bones.map(take) }));
    const src: Source = { root: take(this.root), body: take(this.bones[0]), head: take(this.bone("head")), arms: { left: arm("L"), right: arm("R") }, fingers: { left: fingers(this.fingers.left), right: fingers(this.fingers.right) }, rest: null, look: null, renderers: this.renderers, size: 1, release: () => { for (const t of all) t.release(); } };
    return new Double(src);
  }
}
