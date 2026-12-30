import { alive, call, cls, deepNumbers, get, log, set, single, type Ref } from "./il2.ts";
import { add, conj, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { transformOf, type Tf } from "./unity.ts";

const T = "UnityEngine.Transform";
/** Where a dance puts the real gorilla on the network. All positions are local to the gorilla's root, for a normal sized gorilla. */
export interface NetPose {
  rootMove: V3;
  rootTurn: Quat;
  head: Quat;
  left: { pos: V3; rot: Quat };
  right: { pos: V3; rot: Quat };
  curl: { left: V3; right: V3 };
}

function readNumbers(obj: Ref, name: string, count: number): number[] | null {
  try { const v = deepNumbers(obj, T, name, count); if (Array.isArray(v) && v.length === count) return v; } catch { /* try the normal way */ }
  try { const v = call(obj, name); if (Array.isArray(v) && v.length === count) return v; } catch { /* the game cannot say */ }
  return null;
}
function writeNumbers(obj: Ref, name: string, count: number, value: number[]): boolean {
  try { deepNumbers(obj, T, name, count, value); return true; } catch { /* try the normal way */ }
  try { call(obj, name, value); return true; } catch { return false; }
}

interface SideRefs { target: Tf; parent: Tf }
interface Saved {
  rootPos: V3; rootRot: Quat;
  head: Quat | null;
  left: { pos: V3; rot: Quat } | null; right: { pos: V3; rot: Quat } | null;
  fingers: [Ref, number][];
}

/** Makes the dances of one gorilla visible to everyone in the room by changing what its network message says while it is sent. */
export class NetDance {
  private snap: NetPose | null = null;
  private rig: Ref | null = null;
  private root: Tf | null = null;
  private head: Tf | null = null;
  private left: SideRefs | null = null;
  private right: SideRefs | null = null;
  private fingers: { map: Ref; side: "left" | "right"; at: number }[] = [];
  private saved: Saved | null = null;
  private listener: InvocationListener | null = null;
  private hooked = false;
  private tried = false;

  private own(): Ref | null {
    const tagger = single("GorillaTagger");
    return tagger ? get(tagger, "offlineVRRig") ?? null : null;
  }

  /** The dance pose to show to everyone, or null to stop. */
  hold(snap: NetPose | null) {
    this.snap = snap;
    if (!snap) { this.release(); return; }
    const rig = this.own();
    if (!alive(rig)) { this.release(); return; }
    if (!this.rig || !alive(this.rig) || !this.rig.equals(rig)) this.bind(rig);
    this.hook();
  }

  stop() {
    this.snap = null;
    this.release();
    if (this.listener) { try { this.listener.detach(); } catch { /* already gone */ } try { Interceptor.flush(); } catch { /* nothing to flush */ } }
    this.listener = null; this.hooked = false; this.tried = false;
  }

  private release() {
    this.root?.release(); this.root = null;
    this.head?.release(); this.head = null;
    this.left?.target.release(); this.left?.parent.release(); this.left = null;
    this.right?.target.release(); this.right?.parent.release(); this.right = null;
    this.fingers = []; this.rig = null; this.saved = null;
  }

  private bind(rig: Ref) {
    this.release();
    this.rig = rig;
    this.root = transformOf(rig);
    const headMap = get(rig, "head"), headTarget = headMap && get(headMap, "rigTarget");
    this.head = transformOf(headTarget ?? null);
    const side = (name: "leftHand" | "rightHand"): SideRefs | null => {
      const map = get(rig, name), raw = map && get(map, "rigTarget"), target = transformOf(raw ?? null);
      if (!target) return null;
      const parent = target.parent;
      if (!parent) { target.release(); return null; }
      return { target, parent };
    };
    this.left = side("leftHand"); this.right = side("rightHand");
    const fingers: [Ref, "left" | "right", number][] = [];
    for (const sideName of ["right", "left"] as const) {
      const names = ["Index", "Middle", "Thumb"];
      for (let i = 0; i < names.length; i++) { const map = get(rig, `${sideName}${names[i]}`); if (map) fingers.push([map, sideName, i]); }
    }
    this.fingers = fingers.map(([map, side, at]) => ({ map, side, at }));
  }

  private hook() {
    if (this.tried) return;
    this.tried = true;
    const kind = cls("VRRig"); if (!kind) return;
    let addr: NativePointer | null = null;
    for (let k: Il2Cpp.Class | null = kind.raw; k && !addr; k = k.parent) {
      const raw = k.methods as any, methods: any[] = raw && typeof raw[Symbol.iterator] === "function" ? Array.from(raw) : Object.values(raw ?? {});
      for (const m of methods) {
        if (!m || typeof m.name !== "string" || !m.name.endsWith("OnSerializeWrite")) continue;
        const count = typeof m.parameterCount === "number" ? m.parameterCount : m.args;
        if (count !== 2) continue;
        const va = m.virtualAddress, a = va && typeof va.isNull === "function" ? (va.isNull() ? null : va) : (m.address ?? null);
        if (a) { addr = a; break; }
      }
    }
    if (!addr) { log("emote network hook is not available"); return; }
    try {
      this.listener = Interceptor.attach(addr, { onEnter: () => this.enter(), onLeave: () => this.leave() });
      Interceptor.flush();
      this.hooked = true;
      log("emote network ready");
    } catch { /* the dance still works for you */ }
  }

  private enter() {
    const snap = this.snap, rig = this.rig, root = this.root;
    if (!snap || !rig || !root || !alive(rig) || !root.alive) return;
    try {
      const R0 = root.position, Q0 = root.rotation;
      const scale = get(rig, "scaleFactor"), S = typeof scale === "number" && scale > 0.01 && scale < 100 ? scale : 1;
      const Qd = qmul(Q0, snap.rootTurn), Rd = add(R0, rotate(Q0, times(snap.rootMove, S)));
      const saved: Saved = { rootPos: R0, rootRot: Q0, head: null, left: null, right: null, fingers: [] };
      const planSide = (refs: SideRefs | null, targetPose: { pos: V3; rot: Quat }): { pos: V3; rot: Quat } | null => {
        if (!refs) return null;
        const pPos = refs.parent.position, pRot = refs.parent.rotation;
        const pScale = readNumbers(refs.parent.obj, "get_lossyScale", 3) ?? [S, S, S];
        const pLocalPos = rotate(conj(Q0), sub(pPos, R0)).map(v => v / S) as V3;
        const pLocalRot = qmul(conj(Q0), pRot);
        const pDancePos = add(Rd, rotate(Qd, times(pLocalPos, S)));
        const pDanceRot = qmul(Qd, pLocalRot);
        const tWorldPos = add(Rd, rotate(Qd, times(targetPose.pos, S)));
        const tWorldRot = qmul(Qd, targetPose.rot);
        const diff = rotate(conj(pDanceRot), sub(tWorldPos, pDancePos));
        return { pos: diff.map((v, i) => v / (pScale[i] || 1)) as V3, rot: qmul(conj(pDanceRot), tWorldRot) };
      };
      const leftTarget = planSide(this.left, snap.left), rightTarget = planSide(this.right, snap.right);

      let headOld: Quat | null = null;
      if (this.head && this.head.alive) { const v = readNumbers(this.head.obj, "get_localRotation", 4); if (v) headOld = v as Quat; }
      const saveSide = (refs: SideRefs | null): { pos: V3; rot: Quat } | null => {
        if (!refs || !refs.target.alive) return null;
        const pos = readNumbers(refs.target.obj, "get_localPosition", 3), rot = readNumbers(refs.target.obj, "get_localRotation", 4);
        return pos && rot ? { pos: pos as V3, rot: rot as Quat } : null;
      };
      const leftOld = saveSide(this.left), rightOld = saveSide(this.right);
      saved.head = headOld; saved.left = leftOld; saved.right = rightOld;
      for (const f of this.fingers) {
        const v = get(f.map, "calcT");
        if (typeof v === "number") saved.fingers.push([f.map, v]);
      }
      this.saved = saved;

      if (leftOld && leftTarget && this.left) {
        writeNumbers(this.left.target.obj, "set_localPosition", 3, leftTarget.pos);
        writeNumbers(this.left.target.obj, "set_localRotation", 4, leftTarget.rot);
      }
      if (rightOld && rightTarget && this.right) {
        writeNumbers(this.right.target.obj, "set_localPosition", 3, rightTarget.pos);
        writeNumbers(this.right.target.obj, "set_localRotation", 4, rightTarget.rot);
      }
      if (headOld && this.head) writeNumbers(this.head.obj, "set_localRotation", 4, snap.head);
      for (const f of this.fingers) {
        const curl = snap.curl[f.side][f.at] ?? 0, value = Math.max(0, Math.min(1, curl));
        try { set(f.map, "calcT", value); } catch { /* fingers stay open */ }
      }
      root.position = Rd; root.rotation = Qd;
    } catch {
      this.leave();
    }
  }

  private leave() {
    const saved = this.saved;
    if (!saved) return;
    this.saved = null;
    try {
      if (this.root && this.root.alive) { this.root.position = saved.rootPos; this.root.rotation = saved.rootRot; }
      if (this.head && saved.head && this.head.alive) writeNumbers(this.head.obj, "set_localRotation", 4, saved.head);
      if (this.left && saved.left && this.left.target.alive) {
        writeNumbers(this.left.target.obj, "set_localPosition", 3, saved.left.pos);
        writeNumbers(this.left.target.obj, "set_localRotation", 4, saved.left.rot);
      }
      if (this.right && saved.right && this.right.target.alive) {
        writeNumbers(this.right.target.obj, "set_localPosition", 3, saved.right.pos);
        writeNumbers(this.right.target.obj, "set_localRotation", 4, saved.right.rot);
      }
      for (const [map, value] of saved.fingers) { try { set(map, "calcT", value); } catch { /* gone */ } }
    } catch { /* the normal values are good enough */ }
  }
}
