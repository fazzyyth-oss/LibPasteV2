import { Double, type Digit, type Source } from "./double.ts";
import { euler, type Hand } from "./fingers.ts";
import { alive, attempt, call, classOf, cls, get, list, nativeOf, need, pin, type Ref } from "./il2.ts";
import type { Quat } from "./math.ts";
import { transformOf, type Tf } from "./unity.ts";
import type { Side } from "./world.ts";

const COPY = "copy";
/** Finds everything on a gorilla of the game that a copy needs. It only reads. */
export function doubleOf(rig: Ref, hands: Record<Side, Hand>): Double | null {
  const all: Tf[] = [], take = (tf: Tf | null, what: string): Tf => { if (!tf) throw new Error(`${COPY} without ${what}`); all.push(tf); return tf; };
  let source: Source | null = null, freed = false;
  const release = () => { if (freed) return; freed = true; for (const tf of all) tf.release(); };
  try {
    const root = take(transformOf(rig), "a place"), head = take(transformOf(inner(rig, "head", "rigTarget")) ?? transformOf(get(rig, "headMesh")), "a head");
    // Everyone has the same bones: the palm hangs on the hand and that one on the lower and that on the upper arm.
    // The game knows best which bone is which. Counting from the fingers is only for when it does not tell.
    const ik = armsOf(rig), known = (side: Side): Tf[] | null => {
      const got = ik && ["UpperArm", "LowerArm", "Hand"].map(n => transformOf(get(ik, `${side}${n}`))), up = got?.every(b => b) ? got[0]!.parent : null;
      if (got && up) { all.push(up, ...(got as Tf[])); return [up, ...(got as Tf[])]; }
      for (const b of got ?? []) b?.release();
      return null;
    };
    const count = (side: Side): Tf[] => { const out: Tf[] = []; let at = hands[side].palm; for (const what of ["a hand", "a lower arm", "an upper arm", "a shoulder"]) out.unshift(at = take(at.parent, what)); return out; };
    const left = known("left") ?? count("left"), right = known("right") ?? count("right"), body = take(shared(left[0], right[0]), "a body");
    const digits = (side: Side): (Digit | null)[] => hands[side].digits.map(d => d && { open: d.open, closed: d.closed, bones: d.bones.map(b => take(transformOf(b.obj), "fingers")) });
    const looks = get(rig, "head"), offset = looks && get(looks, "trackingRotationOffset"), look = Array.isArray(offset) && offset.length === 3 ? euler(offset) : null;
    source = { root, head, body, arms: { left, right }, fingers: { left: digits("left"), right: digits("right") }, rest: rests(rig), look, ...parts(rig), size: 1, release };
    return new Double(source);
  } catch (e) { release(); throw e; }
}
const inner = (obj: Ref, a: string, b: string): Ref | null => { const map = get(obj, a); return map ? get(map, b) ?? null : null; };

/** The first bone that both arms hang on. */
function shared(a: Tf, b: Tf): Tf | null {
  const line = (from: Tf): Tf[] => { const out: Tf[] = []; let at = from.parent; while (at && out.length < 12) { out.push(at); at = at.parent; } at?.release(); return out; };
  const same = nativeOf(a.obj).equals(nativeOf(b.obj)); if (same) return transformOf(a.obj);
  const one = line(a), two = line(b), found = one.find(x => two.some(y => nativeOf(x.obj).equals(nativeOf(y.obj)))) ?? null;
  for (const t of [...one, ...two]) if (t !== found) t.release();
  return found;
}
/** The part of the game that bends the arms. */
function armsOf(rig: Ref): Ref | null {
  return attempt("arms of a gorilla", () => {
    const kind = cls("GorillaIK"), look = (name: string) => (kind && classOf(rig).fn(name, ["System.Type"])?.call(rig, kind.typeObject)) as Ref | null | undefined;
    for (const name of ["GetComponent", "GetComponentInChildren"]) { const ik = look(name); if (ik && alive(ik)) return ik; }
    return null;
  }) ?? null;
}

/** The game remembers how the arms hang when nobody moves them. */
function rests(rig: Ref): Source["rest"] {
  return attempt("arms at rest", () => {
    const ik = armsOf(rig);
    if (!ik) return null;
    const q = (name: string): Quat => { const v = get(ik!, name); if (!Array.isArray(v) || v.length !== 4 || Math.abs(Math.hypot(...v) - 1) > 0.05) throw new Error(`no ${name}`); return v as Quat; };
    return { left: [q("initialUpperLeft"), q("initialLowerLeft")], right: [q("initialUpperRight"), q("initialLowerRight")] } as Source["rest"];
  }) ?? null;
}

/** Everything on it that can be seen. */
function parts(rig: Ref): { renderers: Ref[]; always: Ref | null } {
  const go: Ref = call(rig, "get_gameObject"), find = need("UnityEngine.GameObject").fn("GetComponentsInChildren", ["System.Type", "System.Boolean"]), kinds = ["MeshRenderer", "SkinnedMeshRenderer"];
  if (!find) throw new Error("the game cannot list the parts of a gorilla");
  const found: Ref = find.call(go, need("UnityEngine.Renderer").typeObject, false), free = pin(found);
  try {
    const all = list(found).filter(r => alive(r) && kinds.includes(classOf(r).name));
    // Your own body can be one without a head because you would see it from the inside.
    const body = get(rig, "bodyRenderer"), bare = body && get(body, "bodyNoHead"), full = body && get(body, "bodyDefault");
    if (alive(bare) && alive(full) && !all.some(r => r.equals(full)) && get(body, "cosmeticBodyType") !== get(body, "_bodyType")) { const i = all.findIndex(r => r.equals(bare)); if (i >= 0) { all[i] = full; return { renderers: all, always: full }; } }
    return { renderers: all, always: null };
  } finally { free(); }
}
