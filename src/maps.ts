import { alive, attempt, call, classOf, cls, engine, entry, get, lengthOf, list, log, nativeOf, need, pin, type Fn, type Ref } from "./il2.ts";
import type { V3 } from "./math.ts";

/** Names that leaves have in the game. Cosmetics that are called like that stay. */
export const LEAF = /leaves|leaf|foliage/i, KEEP = /libpaste|gorilla|player|cosmetic|badge|wardrobe|mannequin|crown|(^|[^a-z])(rig|hat|hand|stand)/i;
/** The sky of the game. Sky Jungle is a map. */
const SKY = /(^|[^a-z])(new|night|day|standard|main)?_?sky(box|dome|sphere|ball|mat|quad|plane)?s?([^a-z]|$)/i;
const NOT_SKY = /libpaste|jungle|gorilla|player|cosmetic|island|bridge|platform|tree|rock|shop|ground|terrain|water|ocean|mountain|canyon|cliff|cave|floor|wall|hill|city|building|road|forest|beach|sand|snow/i;
/** The boards with news and rules. */
const BOARD = /motd|codeofconduct|(^|[^a-z])coc/i, NOT_BOARD = /libpaste|button/i;
/** Whole branches that never have anything for us. Every gorilla has hundreds of cosmetics. */
const CLOSED = /^libpaste|player objects|rig ?cache|vr ?rig|gorilla ?parent|cosmetic|mannequin|wardrobe/i;
/** Only counts for something really big. */
const MAYBE_SKY = /sky|dome|stars|atmos|backdrop|horizon/i, HINT = /sky|cloud|dome|tree|branch|bush|forest|plant/i;
/** Meters from the middle to the edge of something that can only be a sky. */
const HUGE = 90;

/** Milliseconds per frame that the search may take. */
const BUDGET = 0.8;
/** A map that just showed up is still busy with itself. */
const CALM = 2000;
/** Small branches get searched at once and big ones branch by branch. */
const DEPTH = 4, SMALL = 600;
const TRIES = 3, AGAIN = 6000;

export type Kind = "meshes" | "texts";
/** Something in a map that a mod cares about. */
export interface Thing { obj: Ref; key: string; name: string; free: () => void; map: number; /** True while we are the one who hides it. */ mine: boolean; /** Middle and half of the size when it was found. */ box: number[] | null }
/** A loaded map. done counts how often somebody looked through all of it. */
interface Place { id: number; done: Record<Kind, number>; again: number }

/**
 * Looks through the map once for every mod that needs something from it. It waits until a new map is done loading
 * and then checks a little bit in every frame and it never looks at the same map twice.
 */
export class Maps {
  readonly leaves: Thing[] = [];
  readonly skies: Thing[] = [];
  readonly boards: Thing[] = [];
  private wanted: Record<Kind, number> = { meshes: -1e9, texts: -1e9 };
  private places: Place[] = [];
  private calmAt = 0;
  private lookAt = 0;
  private job: { place: Place; kinds: Kind[]; steps: Generator } | null = null;
  private now = 0;
  private count = -1;
  /** Everything that is on one of the lists. */
  private known = new Set<string>();
  private get lists() { return [this.leaves, this.skies, this.boards]; }

  /** Has to be called in every frame by everyone who wants to know. */
  want(kind: Kind) { this.wanted[kind] = this.now; }
  private get kinds(): Kind[] { return (["meshes", "texts"] as const).filter(k => this.now - this.wanted[k] < 1500); }

  /** True while there is something that nobody looked at. */
  busy(kind: Kind): boolean { return !this.places.length || this.places.some(p => this.open(p, kind)); }
  /** Boards show up late sometimes so they get a few looks. */
  private open(p: Place, kind: Kind) { return !p.done[kind] || (kind === "texts" && !this.boards.length && p.done.texts < TRIES); }
  get canMeshes() { return !!(this.finder("meshes") ?? this.scenes()) && !!cls("UnityEngine.Renderer")?.fn("set_enabled", 1) && !!cls("UnityEngine.Renderer")?.fn("get_enabled", 0); }
  get canTexts() { return !!cls("TMPro.TMP_Text")?.setter("text") && !!(this.finder("texts") ?? this.scenes()); }

  /** Forgets everything. Whoever changed something has to give it back before. */
  stop() {
    this.cancel();
    for (const all of this.lists) for (const t of all.splice(0)) t.free();
    this.known.clear(); this.places = []; this.lookAt = this.calmAt = 0; this.count = -1; this.wanted = { meshes: -1e9, texts: -1e9 };
  }

  frame(now: number) {
    this.now = now;
    // Nobody needs anything so this costs nothing.
    if (now - this.wanted.meshes >= 1500 && now - this.wanted.texts >= 1500) { if (this.job) this.cancel(); return; }
    const kinds = this.kinds;
    if (now >= this.lookAt) { this.lookAt = now + 1000; attempt("maps", () => this.look(now)); }
    if (!this.job && now >= this.calmAt) {
      const due = (p: Place, k: Kind) => this.open(p, k) && (!p.done[k] || now >= p.again), place = this.places.find(p => kinds.some(k => due(p, k)));
      if (place) { const todo = kinds.filter(k => due(place, k)); this.job = { place, kinds: todo, steps: this.search(place, todo) }; }
    }
    if (!this.job) return;
    const end = Date.now() + BUDGET, { place, kinds: todo, steps } = this.job;
    let done = false;
    // A break in here must not start the same search again in every frame.
    try { do done = !!steps.next().done; while (!done && Date.now() < end); } catch (e: any) { attempt("map search", () => { throw e; }); done = true; }
    if (!done) return;
    this.job = null;
    for (const k of todo) place.done[k]++;
    place.again = now + AGAIN;
  }

  /** New maps go on the list and everything from the ones that are gone gets dropped. */
  private look(now: number) {
    const count = Number(cls("UnityEngine.SceneManagement.SceneManager")?.get("sceneCount") ?? 1), scenes = this.scenes();
    if (!scenes) {
      // The game does not tell which maps there are so this can only see that something changed.
      if (count === this.count) return;
      if (this.count >= 0) this.calmAt = now + CALM * 2;
      this.count = count; this.drop(); this.places = [{ id: 0, again: 0, done: { meshes: 0, texts: 0 } }];
      return;
    }
    const all = scenes.all(count), first = !this.places.length, gone = this.places.filter(p => !all.some(s => s.id === p.id)), fresh = all.filter(s => !this.places.some(p => p.id === s.id));
    if (this.job && gone.includes(this.job.place)) this.cancel();
    if (gone.length) { this.places = this.places.filter(p => !gone.includes(p)); this.drop(); }
    for (const s of fresh) this.places.push({ id: s.id, again: 0, done: { meshes: 0, texts: 0 } });
    if ((fresh.length && !first) || all.some(s => !s.ready)) this.calmAt = now + CALM;
  }

  private cancel() { this.job?.steps.return(undefined); this.job = null; }
  /** Lets go of everything that is not there anymore. */
  private drop() { this.cancel(); for (const all of this.lists) for (let i = all.length - 1; i >= 0; i--) if (!alive(all[i].obj)) { this.known.delete(all[i].key); all[i].free(); all.splice(i, 1); } }

  // ---- how to get there ---

  private access: { all(count: number): { id: number; ready: boolean }[]; roots(id: number): Ref | null } | null | undefined;
  /** Every loaded map on its own. Null when the game has no way to tell them apart. */
  private scenes() {
    if (this.access !== undefined) return this.access;
    const M = cls("UnityEngine.SceneManagement.SceneManager"), S = cls("UnityEngine.SceneManagement.Scene"), nth = M?.fn("GetSceneAt", 1), size = Math.min(8, S?.raw?.valueTypeSize ?? 4);
    const branch = !!this.inside() && !!cls("UnityEngine.Transform")?.fn("GetChild", 1);
    const loaded = S?.fn("get_isLoaded", 0), roots = S?.fn("GetRootGameObjects", 0), inner = "UnityEngine.SceneManagement.Scene::";
    const quick = loaded ? null : engine(`${inner}GetIsLoadedInternal`, "bool", ["int"]), fill = roots ? null : engine(`${inner}GetRootGameObjectsInternal`, "void", ["int", "pointer"]), many = roots ? null : engine(`${inner}GetRootCountInternal`, "int", ["int"]);
    if (!nth || !branch || !(roots || (fill && many))) { log("maps can only be searched all at once"); return (this.access = null); }
    let List: Il2Cpp.Class | undefined;
    // Older versions of the engine look for the number behind a header that is not there so it sits in both places.
    const self = Memory.alloc(64), box = (id: number) => { for (const at of [0, 16]) { self.add(at).writeU64(0); if (size === 8) self.add(at).writeU64(id); else self.add(at).writeS32(id); } return self; };
    return (this.access = {
      all: count => Array.from({ length: Math.min(40, count) }, (_, i) => {
        const p = nth.call(null, i) as NativePointer, id = size === 8 ? p.readU64().toNumber() : p.readS32();
        return { id, ready: loaded ? loaded.call(box(id)) === true : quick ? !!quick(id) : true };
      }).filter(s => s.id !== 0),
      roots: id => {
        if (roots) return roots.call(box(id));
        const n = many!(id) as number;
        if (n < 1) return null;
        List ??= Il2Cpp.corlib.class("System.Collections.Generic.List`1").inflate(need("UnityEngine.GameObject").raw);
        const made = List.alloc(), free = pin(made.handle);
        try { made.method(".ctor", 1).overload("System.Int32").invoke(n); fill!(id, made.handle); return get(made.handle, "_items") ?? null; } finally { free(); }
      },
    });
  }

  private types: Partial<Record<Kind, Ref>> = {};
  private type(kind: Kind): Ref | null { return (this.types[kind] ??= cls(kind === "meshes" ? "UnityEngine.MeshRenderer" : "TMPro.TMP_Text")?.typeObject) ?? null; }
  private inside(): Fn | null { return cls("UnityEngine.GameObject")?.fn("GetComponentsInChildren", ["System.Type", "System.Boolean"]) ?? null; }

  /** Everything of one kind in the whole game at once. */
  private finder(kind: Kind): (() => Ref | null) | null {
    const O = cls("UnityEngine.Object"), type = this.type(kind);
    if (!O || !type) return null;
    // The hidden ones have to be found as well because the game turns whole maps on and off.
    const all = O.fn("FindObjectsOfType", ["System.Type", "System.Boolean"]); if (all) return () => all.call(null, type, true);
    const by = O.fn("FindObjectsByType", ["System.Type", "UnityEngine.FindObjectsInactive", "UnityEngine.FindObjectsSortMode"]); if (by) return () => by.call(null, type, 1, 0);
    const any = cls("UnityEngine.Resources")?.fn("FindObjectsOfTypeAll", ["System.Type"]); if (any) return () => any.call(null, type);
    const old = O.fn("FindObjectsOfType", ["System.Type"]);
    return old ? () => old.call(null, type) : null;
  }

  // ---- the search ---

  private seen = { objects: 0, hints: new Set<string>(), big: [] as { name: string; size: number }[] };
  /** What a material is called stays the same for hundreds of objects. */
  private looks = new Map<string, { leaf: boolean; sky: boolean }>();

  /** Every step is small enough for one frame. */
  private *search(place: Place, kinds: Kind[]): Generator {
    this.seen = { objects: 0, hints: new Set(), big: [] }; this.looks.clear();
    const before = this.lists.map(l => l.length), from = this.now, scenes = this.scenes();
    if (scenes) {
      const roots = scenes.roots(place.id);
      yield;
      if (roots) {
        const free = pin(roots);
        try { for (let i = 0, n = lengthOf(roots); i < n; i++) { const go = entry(roots, i); if (go && alive(go)) yield* this.branch(place.id, call(go, "get_transform"), kinds, 0, true); } } finally { free(); }
      }
    } else for (const kind of kinds) {
      const found = this.finder(kind)?.();
      yield;
      if (found) yield* this.check(place.id, kind, found);
    }
    const [leaves, skies, boards] = this.lists.map((all, i) => all.slice(before[i])), { objects, hints, big } = this.seen;
    // The names help to fix it when an update calls them something else.
    log(`map with ${objects} objects done after ${((this.now - from) / 1000).toFixed(1)}s and ${leaves.length} leaves and skies ${skies.map(t => `${t.name} ${Math.round(wide(t.box))}m`).join(", ") || "none"} and boards ${boards.map(t => t.name).join(" / ") || "none"}`);
    if (kinds.includes("meshes") && !skies.length) log(`big things ${big.map(b => `${b.name} ${Math.round(b.size)}m`).join(", ") || "none"} and close names are ${[...hints].join(", ") || "not found"}`);
  }

  /** One object on its own. Quick enough to need no break. */
  private single(map: number, tf: Ref, kinds: Kind[]) {
    const own = classOf(tf).fn("GetComponent", ["System.Type"]);
    for (const kind of kinds) { const c = own?.call(tf, this.type(kind)); if (alive(c)) this.judge(map, kind, c); }
  }

  private *branch(map: number, tf: Ref, kinds: Kind[], depth: number, small: boolean): Generator {
    const n = Number(get(tf, "childCount") ?? 0);
    if (!n) { this.single(map, tf, kinds); return; }
    const free = pin(tf);
    try {
      if (CLOSED.test(String(get(tf, "name") ?? ""))) return;
      if (depth >= DEPTH || (small && this.weight(tf) <= SMALL)) {
        const go: Ref = call(tf, "get_gameObject"), look = this.inside()!;
        for (const kind of kinds) { const found = look.call(go, this.type(kind), true); if (found && lengthOf(found)) yield* this.check(map, kind, found); }
        yield;
        return;
      }
      this.single(map, tf, kinds);
      yield;
      for (let i = 0; i < n && alive(tf); i++) {
        const child = call(tf, "GetChild", i);
        if (!alive(child)) continue;
        if (Number(get(child, "childCount") ?? 0)) yield* this.branch(map, child, kinds, depth + 1, false); else this.single(map, child, kinds);
        if (i % 4 === 3) yield;
      }
    } finally { free(); }
  }

  private weigh: ((tf: Ref) => number) | undefined;
  /** How many objects belong to the same tree. */
  private weight(tf: Ref): number {
    if (!this.weigh) {
      const own = cls("UnityEngine.Transform")?.fn("get_hierarchyCount", 0), quick = own ? null : engine("UnityEngine.Transform::internal_getHierarchyCount", "int", ["pointer"]);
      this.weigh = own ? t => own.call(t) : quick ? t => (alive(t) ? quick(t) : 0) : () => SMALL + 1;
    }
    return this.weigh(tf);
  }

  private *check(map: number, kind: Kind, found: Ref): Generator {
    const free = pin(found);
    try { for (let i = 0, n = lengthOf(found); i < n; i++) { const obj = entry(found, i); if (obj && alive(obj)) this.judge(map, kind, obj); if (i % 6 === 5) yield; } } finally { free(); }
  }

  private judge(map: number, kind: Kind, obj: Ref) {
    const name = String(get(obj, "name") ?? ""), key = obj.toString(), add = (all: Thing[], box: number[] | null) => { if (!this.known.has(key)) { this.known.add(key); all.push({ obj, key, name, free: pin(obj), map, mine: false, box }); } };
    this.seen.objects++;
    if (kind === "texts") { if (BOARD.test(name) && !NOT_BOARD.test(name)) add(this.boards, null); return; }
    if (name.startsWith("LibPaste")) return;
    const look = this.look2(obj), box = this.size(obj), size = wide(box);
    if ((look.leaf || LEAF.test(name)) && !KEEP.test(name)) { add(this.leaves, box); return; }
    if (HINT.test(name) && this.seen.hints.size < 30) this.seen.hints.add(name);
    if (!NOT_SKY.test(name) && (look.sky || SKY.test(name) || (box && size >= HUGE && (isRound(box) || (MAYBE_SKY.test(name) && box[4] > size * 0.25))))) add(this.skies, box);
    if (size >= 40) { const { big } = this.seen; big.push({ name, size }); big.sort((a, b) => b.size - a.size); big.length = Math.min(big.length, 8); }
  }

  /** What the material says. */
  private look2(obj: Ref) {
    const mat = get(obj, "sharedMaterial");
    if (!alive(mat)) return { leaf: false, sky: false };
    const key = nativeOf(mat).toString();
    let look = this.looks.get(key);
    if (!look) {
      const name = String(get(mat, "name") ?? ""), shader = attempt("shader name", () => { const s = get(mat, "shader"); return alive(s) ? String(get(s, "name") ?? "") : ""; }) ?? "";
      this.looks.set(key, look = { leaf: LEAF.test(name), sky: [name, shader].some(n => SKY.test(n) && !NOT_SKY.test(n)) && !NOT_SKY.test(name) });
    }
    return look;
  }

  private measure: ((obj: Ref) => number[] | null) | undefined;
  /** Middle and half of the size in meters. Null when the game does not tell. */
  size(obj: Ref): number[] | null {
    if (!this.measure) {
      const own = cls("UnityEngine.Renderer")?.fn("get_bounds", 0), quick = own ? null : engine("UnityEngine.Renderer::get_bounds_Injected", "void", ["pointer", "pointer"]), out = Memory.alloc(32), six = (p: NativePointer) => Array.from(new Float32Array(p.readByteArray(24)!));
      this.measure = own ? o => { const p = own.call(o); return p ? six(p) : null; } : quick ? o => { if (!alive(o)) return null; quick(o, out); return six(out); } : () => null;
      if (!own && !quick) log("the game does not tell how big things are");
    }
    return attempt("size", () => this.measure!(obj)) ?? null;
  }

  /** True when this thing is huge and all around that spot. */
  around(t: Thing, spot: V3): boolean {
    if (!alive(t.obj)) return false;
    const now = this.size(t.obj), box = now && wide(now) > 1 ? now : t.box;
    return !!box && wide(box) >= HUGE && [0, 2].every(i => Math.abs(spot[i] - box[i]) < box[i + 3]);
  }
}
/** Meters from the middle to the closer edge. */
const wide = (box: number[] | null) => (box ? Math.min(box[3], box[5]) : 0);
/** Way bigger than any map and almost as high as it is wide can only be a sky. */
const isRound = (box: number[]) => Math.abs(box[3] - box[5]) < 0.12 * Math.max(box[3], box[5]) && box[4] > wide(box) * 0.4;

/** Hides a list of things on your own screen only. Everything comes back when it gets turned off. */
export class Veil {
  private at = 0;
  private restAt = 0;
  private on = false;
  constructor(private maps: Maps, private things: () => Thing[]) {}
  get count() { let n = 0; for (const t of this.things()) if (t.mine) n++; return n; }

  /** Checks a few of them per frame. The game turns things on again when you walk into another map. */
  frame(on: boolean, now: number) {
    if (!on) {
      if (!this.on) return;
      this.on = false; this.at = this.restAt = 0;
      for (const t of this.things()) if (t.mine) { t.mine = false; attempt("show again", () => { if (alive(t.obj)) this.setter.call(t.obj, true); }); }
      return;
    }
    this.on = true;
    this.maps.want("meshes");
    const all = this.things();
    if (now < this.restAt) return;
    for (let i = 0; i < 14; i++) {
      if (this.at >= all.length) { this.at = 0; this.restAt = now + 400; return; }
      const t = all[this.at++];
      if (!alive(t.obj) || get(t.obj, "enabled") !== true) continue;
      this.setter.call(t.obj, false);
      t.mine = true;
    }
  }
  private get setter() { return need("UnityEngine.Renderer").fn("set_enabled", 1)!; }
}
