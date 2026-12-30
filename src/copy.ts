import { Double, type Digit, type Source } from "./double.ts";
import { euler, type Hand } from "./fingers.ts";
import { alive, attempt, call, classOf, cls, get, list, nativeOf, need, type Ref } from "./il2.ts";
import type { Quat } from "./math.ts";
import { transformOf, type Tf } from "./unity.ts";
import type { Side } from "./world.ts";

const COPY = "copy";
const IDENTITY: Quat = [0, 0, 0, 1];
/** Finds everything on a gorilla of the game that a copy needs. It only reads. */
export function doubleOf(rig: Ref, hands: Partial<Record<Side, Hand | null>>): Double | null {
  const all: Tf[] = [], take = (tf: Tf | null, what: string): Tf => { if (!tf) throw new Error(`${COPY} without ${what}`); all.push(tf); return tf; };
  let source: Source | null = null, freed = false;
  const release = () => { if (freed) return; freed = true; for (const tf of all) tf.release(); };
  try {
    const root = take(transformOf(rig), "a place"), ik = armsOf(rig);
    const head = take(transformOf(inner(rig, "head", "rigTarget")) ?? transformOf(get(rig, "headMesh")) ?? (ik ? transformOf(get(ik, "headBone")) : null), "a head");
    // Everyone has the same bones: the palm hangs on the hand and that one on the lower and that on the upper arm.
    // The game knows best which bone is which. Names and counting from the fingers are for when it does not tell.
    const palmOf = (side: Side): Tf | null => {
      const hand = hands[side];
      if (hand?.alive) { const palm = transformOf(hand.palm.obj); if (palm) { all.push(palm); return palm; } }
      const map = get(rig, `${side}Index`), bone = map ? transformOf(get(map, "fingerBone1")) : null, palm = bone?.parent ?? null;
      bone?.release();
      if (palm) all.push(palm);
      return palm;
    };
    const known = (side: Side): Tf[] | null => {
      const got = ik && ["UpperArm", "LowerArm", "Hand"].map(n => transformOf(get(ik, `${side}${n}`))), up = got?.every(b => b) ? got[0]!.parent : null;
      if (got && up) { const list = [up, ...(got as Tf[])]; all.push(...list); return list; }
      for (const b of got ?? []) b?.release();
      return null;
    };
    const named = (side: Side): Tf[] | null => {
      const start = palmOf(side); if (!start) return null;
      const sideL = side === "left", shortSide = sideL ? "l" : "r", longSide = sideL ? "left" : "right";
      const hasSide = (n: string, base: string): boolean => {
        if (!n.includes(base)) return false;
        const rest = n.replace(base, "");
        return rest === shortSide || rest === longSide;
      };
      const found: Partial<Record<"shoulder" | "upper" | "lower" | "hand", Tf>> = {};
      let at: Tf | null = start;
      for (let depth = 0; depth < 16 && at; depth++) {
        const tf: Tf = at, nameFn = classOf(tf.obj).fn("get_name", 0), name = String(nameFn ? nameFn.call(tf.obj) : get(tf.obj, "name") ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
        let kind: "shoulder" | "upper" | "lower" | "hand" | null = null;
        if (tf !== start) {
          if (hasSide(name, "shoulder")) kind = "shoulder";
          else if (hasSide(name, "upperarm") || hasSide(name, "uparm")) kind = "upper";
          else if (hasSide(name, "forearm") || hasSide(name, "lowerarm")) kind = "lower";
          else if (name === `hand${shortSide}` || name === `${shortSide}hand` || name === `hand${longSide}` || name === `${longSide}hand`) kind = "hand";
        }
        const up = tf.parent;
        if (kind && !found[kind]) found[kind] = tf;
        else if (tf !== start) tf.release();
        if (found.shoulder && found.upper && found.lower && found.hand) { up?.release(); at = null; break; }
        at = up;
      }
      if (at) at.release();
      if (found.upper && found.lower && found.hand) {
        if (!found.shoulder) { const up = found.upper.parent; if (up) found.shoulder = up; }
        if (found.shoulder) { const out: Tf[] = [found.shoulder, found.upper, found.lower, found.hand]; for (const t of out) if (!all.includes(t)) all.push(t); return out; }
      }
      for (const t of Object.values(found)) if (t) t.release();
      return null;
    };
    const count = (side: Side): Tf[] | null => {
      const start = palmOf(side); if (!start) return null;
      const out: Tf[] = []; let at = start;
      for (const what of ["a hand", "a lower arm", "an upper arm", "a shoulder"]) {
        const up = at.parent; if (!up) return null;
        all.push(up); out.unshift(at = up);
      }
      return out;
    };
    const arms = (side: Side): Tf[] | null => known(side) ?? named(side) ?? count(side);
    const left = arms("left"), right = arms("right");
    if (!left || !right) throw new Error(`${COPY} without both arms`);
    const common = shared(left[0], right[0]);
    let body = common;
    if (common && nativeOf(common.obj).equals(nativeOf(root.obj))) {
      const ikBody = ik ? transformOf(get(ik, "bodyBone")) : null;
      if (ikBody) { common.release(); body = ikBody; }
    }
    if (!body && ik) body = transformOf(get(ik, "bodyBone"));
    if (!body) body = transformOf(get(rig, "bodyTransform"));
    body = take(body, "a body");
    const rawDigits = (side: Side): (Digit | null)[] => {
      const out: (Digit | null)[] = [];
      for (const [name, count] of [["Index", 3], ["Middle", 3], ["Thumb", 2]] as [string, number][]) {
        const map = get(rig, `${side}${name}`);
        if (!alive(map)) { out.push(null); continue; }
        const bones: Tf[] = [], open: Quat[] = [], closed: Quat[] = [];
        for (let i = 1; i <= count; i++) {
          const tf = transformOf(get(map, `fingerBone${i}`));
          if (!tf) break;
          const a = get(map, `startingAngle${i}`), b = get(map, `closedAngle${i}`);
          bones.push(tf); open.push(Array.isArray(a) && a.length === 3 ? euler(a) : IDENTITY); closed.push(Array.isArray(b) && b.length === 3 ? euler(b) : IDENTITY);
        }
        if (!bones.length) { out.push(null); continue; }
        all.push(...bones);
        out.push({ open, closed, bones });
      }
      return out;
    };
    const digitsOf = (side: Side): (Digit | null)[] => {
      const hand = hands[side];
      if (!hand?.alive) return rawDigits(side);
      const out: (Digit | null)[] = [];
      for (const d of hand.digits) {
        if (!d) { out.push(null); continue; }
        const bones: Tf[] = []; let ok = true;
        for (const b of d.bones) { const tf = transformOf(b.obj); if (!tf) { ok = false; break; } bones.push(tf); }
        if (!ok) { for (const tf of bones) tf.release(); out.push(null); continue; }
        all.push(...bones);
        out.push({ open: d.open, closed: d.closed, bones });
      }
      while (out.length < 3) out.push(null);
      return out;
    };
    const looks = get(rig, "head"), offset = looks && get(looks, "trackingRotationOffset"), look = Array.isArray(offset) && offset.length === 3 ? euler(offset) : null;
    const scale = get(rig, "scaleFactor"), size = typeof scale === "number" && scale > 0.01 && scale < 100 ? scale : 1;
    source = { root, head, body, arms: { left, right }, fingers: { left: digitsOf("left"), right: digitsOf("right") }, rest: rests(rig, ik), look, ...parts(rig), size, release };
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
    const own = get(rig, "myIk");
    if (alive(own) && classOf(own).name === "GorillaIK") return own;
    if (kind) { const ik = kind.get("playerIK"); if (alive(ik) && get(ik, "myRig")?.equals?.(rig)) return ik; }
    return null;
  }) ?? null;
}

/** The game remembers how the arms hang when nobody moves them. */
function rests(rig: Ref, found?: Ref | null): Source["rest"] {
  return attempt("arms at rest", () => {
    const ik = found ?? armsOf(rig);
    if (!ik) return null;
    const q = (name: string): Quat => { const v = get(ik!, name); if (!Array.isArray(v) || v.length !== 4 || Math.abs(Math.hypot(...v) - 1) > 0.05) throw new Error(`no ${name}`); return v as Quat; };
    return { left: [q("initialUpperLeft"), q("initialLowerLeft")], right: [q("initialUpperRight"), q("initialLowerRight")] } as Source["rest"];
  }) ?? null;
}

/** Everything on it that can be seen. */
function parts(rig: Ref): { renderers: Ref[]; always: Ref | null } {
  const kinds = ["MeshRenderer", "SkinnedMeshRenderer"], found: Ref[] = [];
  const fine = (r: Ref | null | undefined): r is Ref => !!r && alive(r) && kinds.includes(classOf(r).name);
  const add = (r: Ref | null | undefined) => { if (fine(r) && !found.some(x => nativeOf(x).equals(nativeOf(r)))) found.push(r); };
  const go: Ref | null = attempt("gorilla object", () => call(rig, "get_gameObject")) ?? null;
  if (alive(go)) {
    const type = cls("UnityEngine.Renderer")?.typeObject ?? cls("UnityEngine.Component")?.typeObject;
    if (type) {
      for (const [name, args] of [["GetComponentsInChildren", ["System.Type", "System.Boolean"]], ["GetComponentsInChildren", ["System.Type"]], ["GetComponents", ["System.Type"]]] as [string, string[]][]) {
        const fn = attempt("find the parts of a gorilla", () => need("UnityEngine.GameObject").fn(name, args)) ?? null;
        if (!fn) continue;
        const got: Ref[] = attempt("list the parts of a gorilla", () => list(args.length === 2 ? fn.call(go, type, false) as Ref : fn.call(go, type) as Ref)) ?? [];
        for (const r of got) add(r);
        if (found.length) break;
      }
    }
  }
  const body = attempt("body renderer", () => get(rig, "bodyRenderer")) ?? null;
  // Usually the call above finds everything. If a game update took the call away, take what the rig itself names.
  if (!found.length) {
    add(get(rig, "mainSkin"));
    if (alive(body)) for (const name of ["faceRenderer", "bodyDefault", "bodyNoHead", "bodySkeleton"]) add(get(body, name));
  }
  if (!found.length) {
    const type = cls("UnityEngine.Renderer")?.typeObject ?? cls("UnityEngine.Component")?.typeObject ?? null;
    walk(go, type, add, 0, { n: 0 });
  }
  // Your own body can be one without a head because you would see it from the inside.
  const bare = body && get(body, "bodyNoHead"), full = body && get(body, "bodyDefault");
  if (alive(bare) && alive(full) && !found.some(r => nativeOf(r).equals(nativeOf(full))) && get(body, "cosmeticBodyType") !== get(body, "_bodyType")) { const i = found.findIndex(r => nativeOf(r).equals(nativeOf(bare))); if (i >= 0) { found[i] = full; return { renderers: found, always: full }; } }
  if (!found.length) throw new Error("the game cannot list the parts of a gorilla");
  return { renderers: found, always: null };
}
function walk(obj: Ref | null, type: Ref | null, add: (r: Ref | null | undefined) => void, depth: number, seen: { n: number }) {
  if (!alive(obj) || !type || depth > 8 || seen.n++ > 800) return;
  const tf = attempt("a child", () => transformOf(obj)) ?? null;
  if (!tf) return;
  const count = attempt("child count", () => call(tf.obj, "get_childCount") as number) ?? 0;
  for (let i = 0; i < count; i++) {
    const child = attempt("child", () => call(tf.obj, "GetChild", i)) ?? null;
    if (!alive(child)) continue;
    add(attempt("part", () => call(child, "GetComponent", type)) ?? null);
    walk(child, type, add, depth + 1, seen);
  }
  tf.release();
}
