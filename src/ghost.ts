import { alive, attempt, call, classOf, cls, deep, deepNumbers, get, list, log, nativeOf, pin, set, single, type Ref } from "./il2.ts";
import type { Quat, V3 } from "./math.ts";
import type { Settings } from "./state.ts";
import { Tf, transformOf } from "./unity.ts";
import type { World } from "./world.ts";

const T = "UnityEngine.Transform", R = "UnityEngine.Renderer";
const FINGERS = ["leftIndex", "leftMiddle", "leftThumb", "rightIndex", "rightMiddle", "rightThumb"] as const;
const MAPS = ["head", "leftHand", "rightHand", ...FINGERS] as const;
const IK_BONES = ["headBone", "bodyBone", "leftUpperArm", "leftLowerArm", "leftHand", "rightUpperArm", "rightLowerArm", "rightHand", "targetLeft", "targetRight", "targetHead"] as const;
const RIG_BONES = ["bodyTransform", "leftHandTransform", "rightHandTransform"] as const;
const MAP_VALUES = ["calcT", "triggerValue", "triggerTouch", "gripValue", "currentAngle1", "currentAngle2", "currentAngle3", "lastAngle1", "lastAngle2", "lastAngle3"] as const;
const RIG_VALUES = ["lerpValueFingers", "lerpValueBody", "handSync"] as const;
const IK_VEC = ["leftElbowDirection", "lerpLeftElbowDirection", "rightElbowDirection", "lerpRightElbowDirection", "renderDisplacement", "leftOverrideWorldPos", "rightOverrideWorldPos"] as const;
const IK_QUAT = ["targetBodyRot", "lerpBodyRot"] as const;
const IK_BOOL = ["usingUpdatedIK", "hasLeftOverride", "hasRightOverride"] as const;
/** A little spectral blue. Only the local player sees it. */
const GHOST_TINT = [0.62, 0.9, 1, 0.35] as const;

let nextKey = 1;
const keys = new WeakMap<object, number>();
/** A stable key for both a real native pointer and a pretend object in the tests. */
function keyOf(obj: Ref | null | undefined): string {
  if (!obj) return "";
  try {
    const n: any = nativeOf(obj);
    // The pretends in the tests return the same object. Real pointers are unique strings.
    if (n === obj && n && typeof n === "object") {
      let id = keys.get(n);
      if (!id) keys.set(n, id = nextKey++);
      return `obj:${id}`;
    }
    const s = n == null ? "" : String(n);
    if (s && s !== "[object Object]") return s;
  } catch { /* a dead object is nobody */ }
  return String(obj);
}
function same(a: any, b: any): boolean {
  if (a === b) return true;
  try { return typeof a?.equals === "function" && a.equals(b) === true; } catch { return false; }
}
function readNumbers(obj: Ref | null | undefined, name: string, count: number): number[] | null {
  if (!alive(obj)) return null;
  const ok = (v: any): v is number[] => Array.isArray(v) && v.length === count && v.every(Number.isFinite);
  try { const v = deepNumbers(obj, T, name, count); if (ok(v)) return v; } catch { /* try the normal way */ }
  try { const v = call(obj, name); if (ok(v)) return v; } catch { /* the game cannot say */ }
  return null;
}
function writeNumbers(obj: Ref | null | undefined, name: string, count: number, value: readonly number[]): boolean {
  if (!alive(obj)) return false;
  try { deepNumbers(obj, T, name, count, value as number[]); return true; } catch { /* try the normal way */ }
  try { call(obj, name, value); return true; } catch { return false; }
}
function readValue(obj: Ref, name: string): any {
  try { return get(obj, name); } catch { return undefined; }
}
function writeValue(obj: Ref, name: string, value: any): boolean {
  try { return set(obj, name, value) === true; } catch { return false; }
}

interface NodeSnap { obj: Ref; free: () => void; pos: V3 | null; rot: Quat | null; scale: V3 | null }
interface MapSnap { obj: Ref; free: () => void; values: [string, number][]; bones: NodeSnap[] }
interface FieldSnap { obj: Ref; name: string; value: any }
interface RootSnap { tf: Tf; pos: V3; rot: Quat; scale: V3 | null }
interface Snapshot {
  rig: Ref; rigFree: () => void;
  root: RootSnap;
  nodes: NodeSnap[];
  maps: MapSnap[];
  fields: FieldSnap[];
}
interface Paint { r: Ref; free: () => void; mats: Ref[]; matFrees: (() => void)[]; arr: Ref | null; arrFree: (() => void) | null }

export interface GhostOptions {
  /** Runs right before the pose is saved so another feature does not write over it later. */
  beforeEnable?(): void;
  afterDisable?(): void;
  onChange?(on: boolean): void;
}

/**
 * Freezes your own gorilla in the pose it had when Y on the left controller was pressed.
 * The game keeps updating the rig after VRRig.PostTick and GorillaIKMgr.LateUpdate, so the
 * frozen values are put back right after those and right before the Photon message is written.
 * Only the local gorilla and only its own copies are touched.
 */
export class GhostMode {
  private snap: Snapshot | null = null;
  private active = false;
  private armed = false;
  private held = false;
  private room: string | null = null;
  private checkRoomAt = 0;
  private depth = 0;
  private listeners: InvocationListener[] = [];
  private hooked = false;
  private painted = new Map<string, Paint>();
  private paintAt = 0;
  private ghostMat: Ref | null = null;
  private ghostFree: (() => void) | null = null;
  private warnedPaint = false;

  constructor(private s: Settings, private world: World, private options: GhostOptions = {}) {}

  get on() { return this.active; }
  get hasHooks() { return this.listeners.length > 0; }

  /** The Y button on the left controller. Held down is only one press. */
  private press(now: number) {
    const down = this.world.button("left");
    const pressed = down && !this.held;
    this.held = down;
    return pressed;
  }

  /**
   * Y shares its button with the menu. Until Ghost was turned on once from the menu, or when
   * the menu lives on the right hand, a left Y press belongs to the menu.
   */
  frame(now: number) {
    const pressed = this.press(now);
    // The menu item writes the same flag, so a click there turns Ghost on and off too.
    if (this.active && !this.s.cmGhost) this.disable(false);
    else if (!this.active && this.s.cmGhost) { if (this.enable()) this.armed = true; else this.setFlag(false); }
    if (pressed && (this.armed || this.active || this.s.cmGhost || this.s.rightHand)) this.toggle();
    if (!this.active || !this.snap) return;
    if (!alive(this.snap.rig) || !this.snap.root.tf.alive) { this.rollback(); return; }
    this.apply();
    this.keepPaint(now);
    if (now >= this.checkRoomAt) {
      this.checkRoomAt = now + 100;
      let code: string | null = null;
      try { code = this.world.room()?.code ?? null; } catch { code = null; }
      if (code !== this.room) this.rollback();
    }
  }

  toggle() {
    if (this.active) { this.disable(true); return; }
    if (this.enable()) { this.armed = true; this.setFlag(true); }
  }

  /** Something outside changed the room or the map. Keep the feature ready for the next press. */
  rollback() {
    if (this.active) this.disable(false);
    if (this.s.cmGhost) this.setFlag(false);
    this.unhook();
  }

  /** Script unload or a clean stop. */
  stop() {
    this.rollback();
    this.armed = false;
    this.held = false;
    this.depth = 0;
  }

  private setFlag(on: boolean) {
    if (this.s.cmGhost === on) return;
    this.s.cmGhost = on;
    this.options.onChange?.(on);
  }

  private enable(): boolean {
    if (this.active) return true;
    const tagger = single("GorillaTagger"), rig = tagger ? get(tagger, "offlineVRRig") ?? null : null;
    if (!alive(rig)) { log("ghost waits for your gorilla"); return false; }
    try { this.options.beforeEnable?.(); } catch { /* another feature can wait */ }
    const snap = this.capture(rig);
    if (!snap) { try { this.options.afterDisable?.(); } catch { /* nothing to undo */ } log("ghost could not read your gorilla"); return false; }
    this.snap = snap;
    this.active = true;
    this.room = attempt("ghost room", () => this.world.room()?.code ?? null) ?? null;
    this.checkRoomAt = 0;
    this.painted.clear();
    this.paintAt = 0;
    this.hook();
    this.paintRig(rig, true);
    this.apply();
    log("ghost on");
    return true;
  }

  private disable(tellFlag: boolean) {
    if (!this.active && !this.snap) { if (tellFlag) this.setFlag(false); return; }
    this.unhook();
    this.restoreSnapshot();
    this.restorePaint();
    this.destroyPaintMaterial();
    this.releaseSnapshot();
    this.active = false;
    try { this.options.afterDisable?.(); } catch { /* nothing was paused */ }
    if (tellFlag) this.setFlag(false);
    log("ghost off");
  }

  // ---- the frozen pose ----------------------------------------------------------------------------------------------

  private capture(rig: Ref): Snapshot | null {
    const tf = transformOf(rig);
    if (!tf) return null;
    const pos = tf.position, rot = tf.rotation, scale = readNumbers(tf.obj, "get_localScale", 3);
    const snap: Snapshot = {
      rig, rigFree: pin(rig), root: { tf, pos, rot, scale: scale as V3 | null },
      nodes: [], maps: [], fields: [],
    };
    const seen = new Set<string>([keyOf(rig), keyOf(tf.obj)]);
    const node = (obj: Ref | null | undefined) => {
      if (!alive(obj)) return;
      const key = keyOf(obj);
      if (seen.has(key)) return;
      const p = readNumbers(obj, "get_localPosition", 3), r = readNumbers(obj, "get_localRotation", 4);
      if (!p && !r) return;
      seen.add(key);
      snap.nodes.push({ obj, free: pin(obj), pos: p as V3 | null, rot: r as Quat | null, scale: null });
    };
    const map = (name: string) => {
      const obj = readValue(rig, name);
      if (!alive(obj) || !obj) return;
      node(readValue(obj, "rigTarget"));
      const values: [string, number][] = [];
      for (const field of MAP_VALUES) { const v = readValue(obj, field); if (typeof v === "number" && Number.isFinite(v)) values.push([field, v]); }
      const bones: NodeSnap[] = [];
      for (let i = 1; i <= 3; i++) {
        const bone = readValue(obj, `fingerBone${i}`);
        if (!alive(bone)) continue;
        const key = keyOf(bone);
        if (seen.has(key)) continue;
        const p = readNumbers(bone, "get_localPosition", 3), r = readNumbers(bone, "get_localRotation", 4);
        if (!p && !r) continue;
        seen.add(key);
        bones.push({ obj: bone, free: pin(bone), pos: p as V3 | null, rot: r as Quat | null, scale: null });
      }
      snap.maps.push({ obj, free: pin(obj), values, bones });
    };
    const field = (obj: Ref, name: string) => {
      const v = readValue(obj, name);
      if (Array.isArray(v) && v.length >= 3 && v.every(Number.isFinite)) snap.fields.push({ obj, name, value: v.slice() });
      else if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) snap.fields.push({ obj, name, value: v });
    };
    try {
      for (const name of MAPS) map(name);
      for (const name of RIG_BONES) node(readValue(rig, name));
      for (const name of RIG_VALUES) field(rig, name);
      const ik = findIk(rig);
      if (alive(ik) && ik) {
        for (const name of IK_BONES) node(readValue(ik, name));
        for (const name of [...IK_VEC, ...IK_QUAT, ...IK_BOOL]) field(ik, name);
      }
    } catch {
      this.releaseSnapshot(snap);
      return null;
    }
    return snap;
  }

  private restoreSnapshot() {
    const s = this.snap;
    if (!s) return;
    if (alive(s.rig)) {
      try { s.root.tf.position = s.root.pos; } catch { /* the next frame fixes the rest */ }
      try { s.root.tf.rotation = s.root.rot; } catch { /* the next frame fixes the rest */ }
      if (s.root.scale) writeNumbers(s.root.tf.obj, "set_localScale", 3, s.root.scale);
    }
    for (const n of s.nodes) restoreNode(n);
    for (const m of s.maps) {
      for (const [name, value] of m.values) writeValue(m.obj, name, value);
      for (const b of m.bones) restoreNode(b);
    }
    for (const f of s.fields) writeValue(f.obj, f.name, f.value);
  }

  /** Puts the frozen pose back on top of whatever the game or another mod changed this frame. */
  private apply() {
    const s = this.snap;
    if (!s || !this.active || !alive(s.rig)) return;
    try {
      s.root.tf.position = s.root.pos;
      s.root.tf.rotation = s.root.rot;
      if (s.root.scale) writeNumbers(s.root.tf.obj, "set_localScale", 3, s.root.scale);
      for (const n of s.nodes) restoreNode(n);
      for (const m of s.maps) {
        for (const [name, value] of m.values) writeValue(m.obj, name, value);
        for (const b of m.bones) restoreNode(b);
      }
      for (const f of s.fields) writeValue(f.obj, f.name, f.value);
    } catch { /* one missing object must not reach the game */ }
  }

  private releaseSnapshot(s: Snapshot | null = this.snap) {
    if (!s) return;
    if (this.snap === s) this.snap = null;
    try { s.root.tf.release(); } catch { /* already gone */ }
    for (const n of s.nodes) try { n.free(); } catch { /* already gone */ }
    for (const m of s.maps) {
      try { m.free(); } catch { /* already gone */ }
      for (const b of m.bones) try { b.free(); } catch { /* already gone */ }
    }
    for (const f of s.fields) { /* numbers only */ }
    try { s.rigFree(); } catch { /* already gone */ }
  }

  // ---- where the game updates the rig and sends it ----------------------------------------------------------------

  private hook() {
    if (this.hooked) return;
    this.hooked = true;
    this.attach("VRRig", name => name === "PostTick" || name.endsWith(".PostTick"), 0, () => {
      this.depth++;
    }, () => {
      if (this.depth > 0) this.depth--;
      if (this.depth === 0) this.apply();
    });
    // The network message is built from these fields. Put the frozen ones in right before it reads them.
    this.attach("VRRig", name => name === "OnSerializeWrite" || name.endsWith(".OnSerializeWrite"), 2, () => this.apply(), () => this.apply());
    // The IK manager reads targets and writes the arm, body and head bones after PostTick.
    this.attach("GorillaIKMgr", name => name === "LateUpdate" || name.endsWith(".LateUpdate"), 0, () => this.apply(), () => this.apply());
    // IOBT body tracking rewrites the IK inputs inside LateUpdate before CopyInput reads them.
    this.attach("GorillaIK", name => name === "SkeletonUpdate" || name.endsWith(".SkeletonUpdate"), 0, () => {}, () => this.apply());
    if (this.listeners.length) { try { Interceptor.flush(); } catch { /* nothing to flush */ } log(`ghost hooks ${this.listeners.length}`); }
  }

  private attach(klass: string, match: (name: string) => boolean, count: number, onEnter: () => void, onLeave: () => void) {
    try {
      const addr = findMethod(klass, match, count);
      if (!addr) return;
      const listener = Interceptor.attach(addr, {
        onEnter: () => { if (!this.active) return; try { onEnter(); } catch { /* never break the game */ } },
        onLeave: () => { if (!this.active) return; try { onLeave(); } catch { /* never break the game */ } },
      });
      this.listeners.push(listener);
    } catch { /* this game version does not have it */ }
  }

  private unhook() {
    if (!this.listeners.length) { this.hooked = false; this.depth = 0; return; }
    for (const l of this.listeners) try { l.detach(); } catch { /* already detached */ }
    this.listeners = [];
    try { Interceptor.flush(); } catch { /* nothing to flush */ }
    this.hooked = false;
    this.depth = 0;
  }

  // ---- see-through local copy --------------------------------------------------------------------------------------

  private readMats(r: Ref): { mats: Ref[]; arr: Ref | null } | null {
    let arr: Ref | null = null;
    try { const v = deep(r, R, "get_sharedMaterials", "get"); if (v) arr = v; } catch { /* try the normal way */ }
    if (!arr) try { const v = call(r, "get_sharedMaterials"); if (v) arr = v; } catch { /* try the property */ }
    if (!arr) arr = readValue(r, "sharedMaterials") ?? null;
    let mats: Ref[] = [];
    if (arr) try { mats = list(arr).filter(alive); } catch { mats = []; }
    if (!mats.length) {
      let mat: Ref | null = null;
      try { const v = call(r, "get_sharedMaterial"); if (alive(v)) mat = v; } catch { /* try deep */ }
      if (!mat) try { const v = deep(r, R, "get_sharedMaterial", "get"); if (alive(v)) mat = v; } catch { /* try property */ }
      if (!mat) { const v = readValue(r, "sharedMaterial"); if (alive(v)) mat = v; }
      if (mat) mats = [mat];
    }
    return mats.length ? { mats, arr } : null;
  }

  private setOne(r: Ref, mat: Ref): boolean {
    try { call(r, "set_sharedMaterial", mat); return true; } catch { /* try deep */ }
    try { deep(r, R, "set_sharedMaterial", "object", mat); return true; } catch { /* try property */ }
    return writeValue(r, "sharedMaterial", mat);
  }
  private setMany(r: Ref, arr: Ref): boolean {
    try { call(r, "set_sharedMaterials", arr); return true; } catch { /* try deep */ }
    try { deep(r, R, "set_sharedMaterials", "array", arr); return true; } catch { /* try property */ }
    return writeValue(r, "sharedMaterials", arr);
  }
  private currentMat(r: Ref): Ref | null {
    if (!alive(r)) return null;
    try { const m = call(r, "get_sharedMaterial"); if (alive(m)) return m; } catch { /* try deep */ }
    try { const m = deep(r, R, "get_sharedMaterial", "get"); if (alive(m)) return m; } catch { /* try property */ }
    const m = readValue(r, "sharedMaterial");
    return alive(m) ? m : null;
  }

  private makePaintMaterial(): Ref | null {
    if (alive(this.ghostMat)) return this.ghostMat;
    try {
      const find = cls("UnityEngine.Shader")?.fn("Find", ["System.String"]);
      let shader: Ref | null = null;
      if (find) for (const name of ["Sprites/Default", "Unlit/Transparent", "Legacy Shaders/Transparent/Diffuse", "UI/Default"]) {
        try { const found = find.call(null, name); if (alive(found)) { shader = found; break; } } catch { /* next one */ }
      }
      if (!alive(shader)) {
        const base = cls("UnityEngine.Canvas")?.call("GetDefaultCanvasMaterial");
        shader = base && alive(base) ? readValue(base, "shader") : null;
      }
      const K = cls("UnityEngine.Material"), ctor = K?.fn(".ctor", ["UnityEngine.Shader"]);
      if (!K || !ctor || !alive(shader)) return null;
      const mat = K.alloc();
      ctor.call(mat, shader);
      writeValue(mat, "name", "LibPasteGhost");
      try { K.fn("SetColor", ["System.String", "UnityEngine.Color"])?.call(mat, "_Color", GHOST_TINT.slice()); } catch { /* the default is white */ }
      try { K.fn("set_hideFlags", 1)?.call(mat, 61); } catch { /* not needed */ }
      this.ghostMat = mat;
      this.ghostFree = pin(mat);
      return mat;
    } catch (e: any) {
      if (!this.warnedPaint) { this.warnedPaint = true; log(`ghost sees itself normally: ${e?.message ?? e}`); }
      return null;
    }
  }

  private renderers(rig: Ref): Ref[] {
    const kinds = ["MeshRenderer", "SkinnedMeshRenderer"], out: Ref[] = [];
    const add = (r: Ref | null | undefined) => {
      if (!alive(r) || !r) return;
      let name = ""; try { name = classOf(r).name; } catch { return; }
      if (!kinds.includes(name)) return;
      if (!out.some(x => same(x, r))) out.push(r);
    };
    const go: Ref | null = attempt("ghost renderers", () => call(rig, "get_gameObject")) ?? null;
    if (alive(go)) {
      const type = cls("UnityEngine.Renderer")?.typeObject ?? cls("UnityEngine.Component")?.typeObject;
      if (type) {
        for (const [name, args] of [["GetComponentsInChildren", ["System.Type", "System.Boolean"]], ["GetComponentsInChildren", ["System.Type"]], ["GetComponents", ["System.Type"]]] as [string, string[]][]) {
          const fn = attempt("find the parts of a gorilla", () => cls("UnityEngine.GameObject")?.fn(name, args)) ?? null;
          if (!fn) continue;
          const got: Ref[] = attempt("list the parts of a gorilla", () => list(args.length === 2 ? fn.call(go, type, false) as Ref : fn.call(go, type) as Ref)) ?? [];
          for (const r of got) add(r);
          if (out.length) break;
        }
      }
    }
    if (!out.length) {
      add(readValue(rig, "mainSkin"));
      const body = readValue(rig, "bodyRenderer");
      if (alive(body)) for (const name of ["faceRenderer", "bodyDefault", "bodyNoHead", "bodySkeleton"]) add(readValue(body, name));
    }
    return out;
  }

  private paintRig(rig: Ref, force: boolean) {
    const mat = this.makePaintMaterial();
    if (!mat) return;
    const list = this.renderers(rig);
    for (const r of list) {
      const key = keyOf(r), old = this.painted.get(key);
      if (old) { if (force) this.paintOne(old, mat); continue; }
      const read = this.readMats(r);
      if (!read) continue;
      const p: Paint = { r, free: pin(r), mats: read.mats, matFrees: read.mats.map(pin), arr: read.arr && read.mats.length > 1 ? read.arr : null, arrFree: null };
      if (p.arr) p.arrFree = pin(p.arr);
      this.painted.set(key, p);
      this.setOne(r, mat);
    }
  }

  private paintOne(p: Paint, mat: Ref) {
    if (!alive(p.r)) return;
    const cur = this.currentMat(p.r);
    if (alive(cur) && same(cur, mat)) return;
    const fresh = this.readMats(p.r);
    if (fresh) {
      for (const free of p.matFrees) try { free(); } catch { /* already gone */ }
      if (p.arrFree) try { p.arrFree(); } catch { /* already gone */ }
      p.mats = fresh.mats; p.matFrees = fresh.mats.map(pin);
      p.arr = fresh.arr && fresh.mats.length > 1 ? fresh.arr : null;
      p.arrFree = p.arr ? pin(p.arr) : null;
    }
    this.setOne(p.r, mat);
  }

  private keepPaint(now: number) {
    const mat = this.ghostMat;
    if (!alive(mat)) return;
    for (const p of this.painted.values()) if (alive(p.r)) {
      const cur = this.currentMat(p.r);
      if (!alive(cur) || !same(cur, mat)) this.paintOne(p, mat);
    }
    if (now >= this.paintAt && this.snap) {
      this.paintAt = now + 500;
      const list = this.renderers(this.snap.rig);
      for (const r of list) {
        if (this.painted.has(keyOf(r))) continue;
        const read = this.readMats(r);
        if (!read) continue;
        const p: Paint = { r, free: pin(r), mats: read.mats, matFrees: read.mats.map(pin), arr: read.arr && read.mats.length > 1 ? read.arr : null, arrFree: null };
        if (p.arr) p.arrFree = pin(p.arr);
        this.painted.set(keyOf(r), p);
        this.setOne(r, mat);
      }
    }
  }

  private restorePaint() {
    const mat = this.ghostMat;
    for (const p of this.painted.values()) {
      try {
        if (alive(p.r)) {
          const cur = this.currentMat(p.r);
          // If the game put a new material on it in the meantime leave that one alone.
          if (alive(mat) && alive(cur) && same(cur, mat)) {
            if (p.mats.length > 1 && p.arr) this.setMany(p.r, p.arr);
            else if (p.mats.length) this.setOne(p.r, p.mats[0]);
          }
        }
      } catch { /* the renderer is gone */ }
      try { p.free(); } catch { /* already gone */ }
      for (const free of p.matFrees) try { free(); } catch { /* already gone */ }
      if (p.arrFree) try { p.arrFree(); } catch { /* already gone */ }
    }
    this.painted.clear();
  }

  private destroyPaintMaterial() {
    const mat = this.ghostMat;
    this.ghostMat = null;
    if (alive(mat)) try { cls("UnityEngine.Object")?.fn("Destroy", ["UnityEngine.Object"])?.call(null, mat); } catch { /* already gone */ }
    try { this.ghostFree?.(); } catch { /* already gone */ }
    this.ghostFree = null;
  }
}

function restoreNode(n: NodeSnap) {
  if (!alive(n.obj)) return;
  if (n.pos) writeNumbers(n.obj, "set_localPosition", 3, n.pos);
  if (n.rot) writeNumbers(n.obj, "set_localRotation", 4, n.rot);
  if (n.scale) writeNumbers(n.obj, "set_localScale", 3, n.scale);
}

/** The part of the game that bends the arms. */
function findIk(rig: Ref): Ref | null {
  return attempt("ghost arms", () => {
    const kind = cls("GorillaIK");
    if (kind) for (const name of ["GetComponent", "GetComponentInChildren"]) {
      const fn = classOf(rig).fn(name, ["System.Type"]);
      if (!fn) continue;
      const ik = fn.call(rig, kind.typeObject);
      if (alive(ik)) return ik;
    }
    const own = readValue(rig, "myIk");
    if (alive(own) && classOf(own).name === "GorillaIK") return own;
    if (kind) { const ik = kind.get("playerIK"); if (alive(ik) && readValue(ik, "myRig")?.equals?.(rig)) return ik; }
    return null;
  }) ?? null;
}

/** Finds a method on the class or one of its parents. */
function findMethod(klass: string, match: (name: string) => boolean, count: number): NativePointer | null {
  const kind = cls(klass);
  if (!kind) return null;
  for (let k: Il2Cpp.Class | null = kind.raw; k; k = k.parent) {
    const raw = k.methods as any, methods: any[] = raw && typeof raw[Symbol.iterator] === "function" ? Array.from(raw) : Object.values(raw ?? {});
    for (const m of methods) {
      if (!m || typeof m.name !== "string" || !match(m.name)) continue;
      const n = typeof m.parameterCount === "number" ? m.parameterCount : m.args;
      if (n !== count) continue;
      const va = m.virtualAddress, a = va && typeof va.isNull === "function" ? (va.isNull() ? null : va) : (m.address ?? null);
      if (a) return a;
    }
  }
  return null;
}
