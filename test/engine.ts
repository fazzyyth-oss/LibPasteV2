// Runs the real client inside a real Unity IL2CPP player with a pretend game around it.
// Put a writable path in place of @LOG@ and tour or soak in place of @STORY@. Then build it with frida-compile and load it
// with frida-gadget in any Unity 2022 IL2CPP game. It prints SHOT lines so a runner can take pictures.
const LOG = new File("@LOG@", "w"), STORY: string = "@STORY@";
const say = (m: unknown) => { LOG.write(m + "\n"); LOG.flush(); };
(globalThis as any).console.log = say;
import { MENU, menuNote } from "../src/peers.ts";
import { Client } from "../src/client.ts";
import { VERSION } from "../src/mods.ts";
import { ROUND } from "../src/logo.ts";
import { edge } from "../src/swish.ts";
import { GorillaTag } from "../src/game.ts";
import { hookFrames } from "../src/hooks.ts";
import type { Signs } from "../src/marks.ts";
import { Watch } from "../src/watch.ts";
import { alive, attempt, call, classOf, cls, engine, get, inside, list, log, names, need, newString, pin, set, slowDown, textOf, type Ref } from "../src/il2.ts";
import { PICS } from "../src/capepics.ts";
import { fromBase64, openPng } from "../src/png.ts";
import { add, conj, length, lookAlong, MENU_ROTATION, qmul, ribbon, rotate, sub, times, toward, type Quat, type V3 } from "../src/math.ts";
import { SKINS } from "../src/skins.ts";
import { hex, mix, Mesh2D, type Rgba } from "../src/mesh.ts";
import { linearly, turnOff } from "../src/fast.ts";
import { BOLD } from "../src/shapes.ts";
import { soften } from "../src/type.ts";
import { dropTexture, hasPictures, Layer, linearSteps, texture, Tf, transformOf } from "../src/unity.ts";
import { FX } from "../src/state.ts";
import { Boards } from "../src/boards.ts";
import { Maps } from "../src/maps.ts";
import { Scenery } from "../src/scenery.ts";
import { Clips } from "../src/clips.ts";
import { Mp3 } from "../src/mp3.ts";
import { PACKS, Speaker } from "../src/speaker.ts";
import { pack } from "../src/chess.ts";
import { ball, SKIES } from "../src/dome.ts";
import { EMOJIS } from "../src/emoji.ts";
import { EMOTES } from "../src/dance.ts";
import { Fist, joints, SPARE } from "../src/fist.ts";
import { folded, stay } from "../src/flips.ts";
import type { Palm, Player, Pose, Room, Side, Stance, World } from "../src/world.ts";
import { litShader, Monke, sun } from "./monke.ts";
import { emote, legs, runner, sow, talker, turn as spin, type Act } from "./crowd.ts";

Process.setExceptionHandler(d => { say(`ENGINE CRASH ${d.type} at ${d.address} thread ${Process.getCurrentThreadId()}`); return false; });
const check = (what: string, ok: boolean) => say(`${ok ? "ok  " : "FAIL"} ${what}`);

const code = (c: string): Rgba => { const [r, g, b] = c.split(" ").map(n => +n / 9); return [r, g, b, 1]; };
const fake = (name: string, c: string, platform: string | null, sure: boolean, fps: number, at: V3, extra: Partial<Player> = {}): Player & { at: V3 } =>
  ({ key: name, id: `ID${name}`, rev: 1, name, color: code(c), code: c, local: false, host: false, platform: platform ? { name: platform, sure } : null, fps, ping: 48, talking: false, muted: false, at, ...extra });

const FISTS = { left: Fist.of(SPARE.left)!, right: Fist.of(SPARE.right)! };
/** Makes a layer solid. This engine has no render queues so solid things need a low order to come first like the gorillas in the game do. */
function solid(l: Layer) {
  const M = need("UnityEngine.Material"), mat = M.alloc(); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored"));
  const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0);
  call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat);
}
/** Something round from a to b. wide squeezes it from the side. */
function sausage(a: V3, b: V3, r1: number, r2: number, color: Rgba, wide = 1) {
  const SIDES = 14, HALF = 5, rings = HALF * 2 + 2, verts: number[] = [], colors: number[] = [], tris: number[] = [], d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(...d), z: V3 = [d[0] / n, d[1] / n, d[2] / n];
  const x0: V3 = Math.abs(z[1]) < 0.9 ? [z[2], 0, -z[0]] : [1, 0, 0], m = Math.hypot(...x0), x: V3 = [x0[0] / m, x0[1] / m, x0[2] / m], y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  for (let i = 0; i < rings; i++) for (let j = 0; j < SIDES; j++) {
    const top = i > HALF, e = ((i - (top ? 1 : 0)) / HALF - 1) * Math.PI / 2, r = top ? r2 : r1, u = (j / SIDES) * Math.PI * 2, c = top ? b : a, nx = Math.cos(e) * Math.cos(u), ny = Math.cos(e) * Math.sin(u), nz = Math.sin(e), way = [0, 1, 2].map(k => x[k] * nx * wide + y[k] * ny + z[k] * nz) as V3;
    verts.push(...way.map((v, k) => c[k] + v * r)); const light = 0.55 + 0.45 * Math.max(-0.4, 0.35 * way[0] + 0.85 * way[1] + 0.25 * way[2]); colors.push(color[0] * light, color[1] * light, color[2] * light, 1);
    if (i) { const p = i * SIDES + j, q = i * SIDES + (j + 1) % SIDES; tris.push(p, q, q - SIDES, p, q - SIDES, p - SIDES); }
  }
  return { verts, colors, tris };
}
const shapeOf = (...parts: { verts: number[]; colors: number[]; tris: number[] }[]) => { const verts: number[] = [], colors: number[] = [], tris: number[] = []; for (const p of parts) { const from = verts.length / 3; verts.push(...p.verts); colors.push(...p.colors); tris.push(...p.tris.map(t => t + from)); } return { verts: new Float32Array(verts), colors: new Float32Array(colors), tris: new Int32Array(tris), count: verts.length / 3, indices: tris.length }; };
/** A gorilla hand that hangs together like the one in the game. */
class Paw {
  readonly root: Layer; readonly bones: Layer[][]; private thumb: Layer[] = [];
  constructor(readonly side: Side) {
    const s = side === "left" ? -1 : 1, skin: Rgba = [0.56, 0.44, 0.36, 1], fur: Rgba = [0.36, 0.24, 0.16, 1], make = (name: string, up: Layer | null, at: V3, ...parts: Parameters<typeof shapeOf>) => { const l = new Layer(name, -13, 2000); solid(l); l.upload(shapeOf(...parts)); l.tf.position = at; if (up) call(l.tf.obj, "SetParent", up.tf.obj); l.visible = true; return l; };
    this.root = make("Paw", null, [0, 0, 0], sausage([0.002 * s, -0.022, 0.024], [0.002 * s, 0.022, 0.024], 0.02, 0.02, skin), sausage([0.003 * s, 0, 0.006], [0.003 * s, 0, 0.03], 0.03, 0.03, skin, 0.62), sausage([0.004 * s, 0, -0.014], [0.012 * s, -0.012, -0.24], 0.027, 0.036, fur));
    this.bones = (["index", "middle"] as const).map(f => { const { start, steps } = SPARE[side][f]; let up = this.root; const at: V3 = [...start]; return steps.map((step, i) => { up = make("PawFinger", up, [...at], sausage([0, 0, 0], step, 0.0135 - i * 0.0008, 0.0127 - i * 0.0008, skin)); for (let k = 0; k < 3; k++) at[k] += step[k]; return up; }); });
    const a: V3 = [-0.006 * s, 0.032, 0.008], b: V3 = [-0.016 * s, 0.05, 0.034]; this.thumb = [make("PawFinger", this.root, a, sausage([0, 0, 0], [b[0] - a[0], b[1] - a[1], b[2] - a[2]], 0.0145, 0.0125, skin))]; this.thumb.push(make("PawFinger", this.thumb[0], b, sausage([0, 0, 0], [-0.004 * s, 0.01, 0.024], 0.0125, 0.0108, skin)));
    this.close(null);
  }
  at(p: Pose) { this.root.tf.position = p.pos; this.root.tf.rotation = p.rot; }
  close(f: V3 | null) {
    const all = f ?? [0, 0, 0], s = this.side === "left" ? -1 : 1;
    this.bones.forEach((l, i) => l.forEach((b, j) => { const k = SPARE[this.side][i ? "middle" : "index"]; b.tf.bend = toward(k.open[j], k.closed[j], all[i]); }));
    const turn = (x: number, y: number): Quat => qmul([0, Math.sin(y / 2), 0, Math.cos(y / 2)], [Math.sin(x / 2), 0, 0, Math.cos(x / 2)]); this.thumb[0].tf.bend = turn(all[2] * 0.42, -all[2] * 0.5 * s); this.thumb[1].tf.bend = turn(all[2] * 0.9, -all[2] * 0.75 * s);
  }
  destroy() { for (const l of [this.root, ...this.bones.flat(), ...this.thumb]) l.destroy(); }
}

class Pretend implements World {
  people = [
    fake("SANDELS", "6 6 9", "Steam", true, 90, [1.1, 0, 3.2], { talking: true, host: true }), fake("GORILLA2319", "9 9 9", "Quest", true, 71, [2.6, 0.5, 5]),
    fake("MRYELLOW", "9 9 0", "Quest", false, 58, [0.35, -0.2, 6]), fake("ASH", "9 0 3", "PC", false, 120, [-2.4, 0.6, 5.5], { muted: true }),
    fake("HIDDEN", "0 9 0", "Quest", true, 72, [3.4, -0.6, 7.5]),
  ];
  pressed = false;
  tip: V3 = [0.3, -0.4, 0.5];
  camera: Tf | null = null;
  pop = 0; buzzes = 0; urls: string[] = []; left = 0; joined: string[] = []; times: (number | null)[] = [];
  handPos: V3 = [-0.17, 0.0, 0.62];
  tilt: Quat = [0, 0, 0, 1];

  begin() { return !!this.camera; }
  /** Where the gun hand points. Null keeps it like the menu hand. */
  point: Pose | null = null;
  pointLeft: Pose | null = null;
  hand(side: Side): Pose { if (side === "right" && this.point) return this.point; if (side === "left" && this.pointLeft) return this.pointLeft; return { pos: this.handPos, rot: qmul(this.tilt, conj(MENU_ROTATION[side])) }; }
  tipLeft: V3 = [-0.3, -0.4, 0.5];
  finger(side: Side) { return side === "left" ? this.tipLeft : this.tip; }
  ball(side: Side) { return this.finger(side); }
  /** Which way every body faces. Yours is a bit under the camera. */
  turns: Record<string, Quat> = {};
  mine: (Pose & { size: number }) | null = null;
  back(key: string): (Pose & { size: number }) | null {
    if (key === "me") { if (this.mine) return this.mine; const h = this.head()!, f = rotate(h.rot, [0, 0, 1]), yaw = Math.atan2(f[0], f[2]) / 2, rot: Quat = [0, Math.sin(yaw), 0, Math.cos(yaw)]; return { pos: add(h.pos, rotate(rot, [0, -0.17, -0.28])), rot, size: 1 }; }
    const p = this.people.find(p => p.key === key), rot = this.turns[key] ?? [0, 0, 0, 1];
    return p ? { pos: add(p.at, rotate(rot, [0, -0.1, -0.06])), rot, size: 1 } : null;
  }
  arms() { return null; }
  grips: Record<string, Pose> = {};
  grasp(key: string, side: Side) { return this.grips[`${key} ${side}`] ?? null; }
  /** Hands with real bones that can be seen. */
  showPaws = false; paws = new Map<string, Paw>();
  palm(key: string, side: Side): Palm | null {
    const pose = key === "me" ? this.hand(side) : this.grips[`${key} ${side}`], id = `${key} ${side}`; if (!pose) return null;
    if (this.showPaws) { let p = this.paws.get(id); if (!p) this.paws.set(id, p = new Paw(side)); p.at(pose); }
    return { ...pose, size: 1, fist: FISTS[side], real: true };
  }
  curl(key: string, side: Side, fingers: V3 | null) { this.paws.get(`${key} ${side}`)?.close(fingers); }
  nose(key: string) { const p = this.people.find(p => p.key === key); return p ? { pos: add(p.at, rotate(this.turns[key] ?? [0, 0, 0, 1], [0, 0, 0.12])), size: 1 } : null; }
  notes: Record<string, string | null> = {};
  note(key: string, name: string) { return this.notes[`${key} ${name}`] ?? null; }
  actor(key: string) { return key === "me" ? 1 : this.people.findIndex(p => p.key === key) + 2 || null; }
  told: (string | null)[] = [];
  announce(text: string | null, _name?: string) { this.told.push(text); return true; }
  head(): Pose | null { return { pos: this.camera!.position, rot: this.camera!.rotation }; }
  size = 1; scale() { return this.size; }
  touches: Record<Side, boolean | null> = { left: null, right: null };
  touching(side: Side) { return this.touches[side]; }
  thumb = { x: 0, y: 0, down: false };
  stick(side: Side) { return side === "left" ? this.thumb : { x: 0, y: 0, down: false }; }
  /** Gorillas with real bones. "me" is yours. */
  monkes = new Map<string, Monke>();
  double(key: string) { return this.monkes.get(key)?.double() ?? null; }
  onRing: (id: string, loud: number) => void = () => {};
  ring(id: string, _make: () => Float32Array, _rate: number, loud: number) { this.onRing(id, loud); }
  x = false;
  primary(side: Side) { return side === "left" && this.x; }
  it = new Set<string>();
  tagged(key: string) { return this.it.has(key); }
  hideLeaves() {} leafCount() { return { hidden: 0, busy: false }; } hideFog() {}
  spoken: (Float32Array | null)[] = []; speak(d: Float32Array | null) { this.spoken.push(d); return "ok" as const; }
  noSky = false; hideSky(on: boolean) { this.noSky = on; } sight() { const c = need("UnityEngine.Camera").get("main") ?? list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; return { near: get(c, "nearClipPlane") as number, far: 300 }; } lamp: Rgba | null = null; setLight(c: Rgba | null) { this.lamp = c; } quiet() { this.speaker.stop(); }
  speaker = new Speaker(); maps = new Maps(); boards = new Boards(this.maps); open = true; skyOpen() { return this.open; }
  setBoards(title: string | null, text: string) { this.maps.frame(Date.now()); this.boards.write(title, text, Date.now()); } boardCount() { return this.boards.count; }
  rates() { return [60, 72, 80, 90, 120]; } hz = 72; rate() { return this.hz; } setRate(hz: number) { this.hz = hz; return true; } setResolution() {}
  grip = { grip: 0, trigger: 0 };
  gripLeft = { grip: 0, trigger: 0 };
  marks: Record<string, Signs> = {};
  real = new GorillaTag();
  squeeze(side: Side) { return side === "left" ? this.gripLeft : this.grip; }
  rays() { return this.real.rays(); }
  /** The real one that goes through the engine. */
  floor: number | null = null;
  wall(from: V3, d: V3, far: number) { return this.floor === null ? this.real.wall(from, d, far) : d[1] < -1e-6 ? Math.min(far, (this.floor - from[1]) / d[1]) : far; }
  body(key: string) { const p = this.people.find(p => p.key === key); return p ? { pos: p.at, size: 1 } : null; }
  /** Real things in the engine so reading a body costs what it costs in the game. */
  bones: Record<string, Tf[]> = {};
  stance(key: string): Stance | null {
    const p = this.people.find(p => p.key === key), b = this.bones[key];
    if (!p) return null;
    if (b) return { root: { pos: b[0].position, rot: b[0].rotation }, head: { pos: b[1].position, rot: b[1].rotation }, hands: [b[2].position, b[3].position], size: 1, raw: null };
    const t = Date.now() / 1000 + p.at[0], rot = this.turns[key] ?? [0, 0, 0, 1], root = add(p.at, [0, -0.05, 0]);
    return { root: { pos: root, rot }, head: { pos: p.at, rot }, hands: [-1, 1].map(s => add(root, rotate(rot, [0.3 * s, -0.25 + 0.05 * Math.sin(t * 2 + s), 0.25 + 0.06 * Math.sin(t * 3 + s)]))), size: 1, raw: null };
  }
  carried() { return false; } plain() { return true; } jump() { return 6.5; } taggedBy() { return null; } borrowed() { return null; }
  /** These ask the engine. */
  clear(pos: V3, radius: number) { return this.real.clear(pos, radius); }
  ground(pos: V3, radius: number) { return this.real.ground(pos, radius); }
  signs(key: string) { return this.marks[key] ?? { keys: ["didTutorial"], codes: [] }; }
  listen() {}
  button(side: Side) { return side === "left" && this.pressed; }
  buzz() { this.buzzes++; }
  click(_sound?: number, _side?: Side, note?: string) { if (note !== "open" && note !== "close") this.pop++; }
  players() { return this.people; }
  above(key: string): V3 | null { const p = this.people.find(p => p.key === key); return p ? add(p.at, [0, 0.42, 0]) : null; }
  mute(key: string, v: boolean) { const p = this.people.find(p => p.key === key)!; p.muted = v; p.rev++; return true; }
  priv = true;
  room(): Room | null { return { code: "JT98", players: this.people.length, max: 10, priv: this.priv, mode: "Casual", region: "US" }; }
  leave() { this.left++; return true; }
  join(c: string) { this.joined.push(c); return true; }
  ping() { return 43; }
  battery() { return 87; }
  setTime(t: number | null) { this.times.push(t); }
  setRain() {}
  openUrl(u: string) { this.urls.push(u); return true; }
  can() { return true; }
}

const world = new Pretend();
let client: Client, saved = "";
declare const gc: () => void;

/** Things the game adapter needs from the engine that the pretend game would hide. */
function core() {
  const ex = need("System.Exception").alloc();
  check("text fields can be written", set(ex, "_message", "Zoë ok") && get(ex, "_message") === "Zoë ok");
  const shadows = need("UnityEngine.Renderer").fn("set_shadowCastingMode", 1);
  if (shadows) check("enum options are found by name", shadows.option(0, "TwoSided") === 2 && shadows.option(0, "Off") === 0 && shadows.option(0, "Nope") === undefined);
  const GO = need("UnityEngine.GameObject"), go = GO.alloc();
  GO.fn(".ctor", ["System.String"])!.call(go, "test");
  const button = GO.fn("AddComponent", ["System.Type"])!.call(go, need("UnityEngine.UI.Button").typeObject), kind = need("UnityEngine.UI.Navigation").nested("Mode")!.enumValue("Automatic");
  check(`values inside a struct field (${kind})`, !!kind && inside(button, ["m_Navigation"], "m_Mode") === kind);
  check("values inside a struct property", inside(button, ["nope", "navigation"], "m_Mode") === kind);
  check("values inside an object", typeof inside(button, ["gameObject"], "layer") === "number");
  check("enum options of a field", classOf(button).option("m_Transition", "ColorTint") === 1);
  { const again = classOf(button).fn("GetComponent", ["System.Type"])!.call(button, need("UnityEngine.UI.Button").typeObject); check("a neighbour can be found", again.equals(button)); }
  call(go, "SetActive", false);
  // A table with anything as a key like the one that holds what every player says about their mods.
  attempt("table", () => {
    const O = Il2Cpp.corlib.class("System.Object"), made = Il2Cpp.corlib.class("System.Collections.Generic.Dictionary`2").inflate(O, O).alloc();
    made.method(".ctor", 0).invoke();
    const put = made.method("set_Item", 2), S = (t: string) => new Il2Cpp.Object(newString(t));
    for (let i = 0; i < 12; i++) put.invoke(S(`key${i}`), S("value"));
    made.method("Remove", 1).overload("System.Object").invoke(S("key3"));
    put.invoke(new Il2Cpp.Object(ex), S("odd key"));
    put.invoke(S("LibPaste V2"), S("2.7|bread")); check("a text in a table", textOf(made.handle, "LibPaste V2") === "2.7|bread" && textOf(made.handle, "nope") === null && textOf(made.handle, "key3") === null); made.method("Remove", 1).overload("System.Object").invoke(S("LibPaste V2")); check("and gone again", textOf(made.handle, "LibPaste V2") === null);
    check(`keys of a table with mixed keys (${names(made.handle).join(" ")})`, names(made.handle).join() === Array.from({ length: 12 }, (_, i) => `key${i}`).filter(k => k !== "key3").join());
  });
  // Same thing the time guard does. It hooks a function of the game while another hook is running.
  const target = need("UnityEngine.EventSystems.EventSystem").fn("Update", 0)!;
  guard = Interceptor.attach(target.address, { onEnter() { hits++; }, onLeave() { hits++; } });
  Interceptor.flush();
}
let guard: InvocationListener, hits = 0, stopped = false;

function stage() {
  const O = need("UnityEngine.Object"), all = (t: string) => { const f = O.fn("FindObjectsOfType", ["System.Type"])!; return list(f.call(null, need(t).typeObject)); };
  for (const c of all("UnityEngine.Canvas")) call(call(c, "get_gameObject"), "SetActive", false);
  const cam = all("UnityEngine.Camera")[0], tf = transformOf(cam)!;
  tf.position = [0, 0, 0]; tf.rotation = [0, 0, 0, 1];
  set(cam, "backgroundColor", [0.2, 0.25, 0.37, 1]);
  call(cam, "set_clearFlags", 2);
  world.camera = tf;
  log(`camera ${call(cam, "get_name")} fov ${get(cam, "fieldOfView")} space ${need("UnityEngine.QualitySettings").get("activeColorSpace")}`);
  // Flat gorillas so there is something under the tags.
  const m = new Mesh2D();
  for (const p of world.people) {
    const l = new Layer("Gorilla", -5, 2900), dark = mix(p.color, [0, 0, 0, 1], 0.35);
    m.clear(); m.round(0, -0.35, 0.5, 0.6, 0.2, dark); m.round(0, 0.05, 0.36, 0.36, 0.17, p.color); m.round(0, 0, 0.26, 0.2, 0.09, mix(p.color, [1, 1, 1, 1], 0.45));
    m.round(-0.06, 0.03, 0.04, 0.06, 0.02, hex("#111111")); m.round(0.06, 0.03, 0.04, 0.06, 0.02, hex("#111111"));
    l.upload(m); l.tf.position = p.at; l.visible = true; flats.push(l);
  }
  wall();
}
const flats: Layer[] = [];

/** A solid wall that writes depth. The player called HIDDEN stands behind it. */
function wall() {
  const l = new Layer("Wall", -10, 2000), M = need("UnityEngine.Material"), solid = need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored");
  const mat = M.alloc(); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, solid);
  const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0);
  call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat);
  const m = new Mesh2D(); m.rect(0, 0, 1.6, 3, hex("#5a4636")); l.upload(m); l.tf.position = [3.1, 0, 6.4]; l.visible = true;
}

const spotOf = (id: string) => { const h = (client.ui as any).hits.find((h: any) => h.id === id); if (!h) throw new Error(`no button ${id}`); return h; };
function at(x: number, y: number, z: number): V3 {
  const m = client.menu as any, k = [0.00075, 0.0009, 0.00108][client.s.size];
  return add(m.pos, rotate(m.rot, [x * k, y * k, z]));
}
/** A script that runs over many frames. Every yield is one frame. */
function* wait(ms: number) { const end = Date.now() + ms; while (Date.now() < end) yield; }
function* poke(id: string): Generator {
  // Pages are behind the big buttons on the first page.
  const page = id.startsWith("item:page.") && client.ui.page === "Home" ? id.slice(10) : null;
  if (page) { yield* poke(`item:group.${client.ui.groups.find(g => g.pages.includes(page))!.name}`); if ((client.ui.page as string) === page) return; }
  if (id.startsWith("item:")) for (let i = client.ui.pageCount; i > 0 && !(client.ui as any).hits.some((h: any) => h.id === id); i--) yield* poke("next");
  const h = spotOf(id);
  for (const z of [-0.06, -0.04, -0.02, -0.01, 0, 0.006, 0, -0.02, -0.05]) { world.tip = at(h.x, h.y, z); yield; }
  yield* wait(190);
}
function* shot(name: string) { yield* wait(260); say(`SHOT ${name}`); yield* wait(500); }
const left = () => { const f = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; return ["LibPasteMenu", "LibPasteHud", "LibPasteTag"].filter(n => f.call(null, n)); };

function* story() {
  yield* wait(200);
  check(`a hook that was added inside a hook sees the game's calls (${hits})`, hits > 4 && hits % 2 === 0);
  guard.detach();
  check("nothing exists before the button", !(client.menu as any).layers);
  world.pressed = true;
  yield* wait(400);
  check("menu opened", client.menu.visible);
  world.tip = at(60, 60, -0.03);
  yield* shot("home");
  yield* poke("item:page.Nametags");
  check("poke opened a page", client.ui.page === "Nametags");
  yield* poke("item:tags");
  check("poke turned nametags on", client.s.tags);
  check("press made a sound and a buzz", world.pop === 3 && world.buzzes === 3);
  yield* wait(800); check("settings were saved", saved.includes('"tags":true'));
  yield* poke("item:tags.code");
  world.tip = at(-60, -20, -0.03);
  yield* shot("nametags");
  yield* poke("home"); yield* poke("item:page.HUD"); yield* poke("item:hud"); yield* poke("item:hud.ping"); yield* poke("next"); yield* poke("item:hud.mods");
  world.tip = at(60, 260, -0.2);
  yield* shot("hud");
  yield* poke("home"); yield* poke("item:page.Players");
  yield* shot("players");
  yield* poke("item:player.ASH"); yield* poke("item:player.mute");
  check("mute switched", world.people[3].muted === false);
  yield* shot("player");
  yield* poke("back"); check("back works", client.ui.page === "Players");
  yield* poke("home"); yield* poke("item:page.Themes"); yield* poke("next"); yield* poke("item:theme.RGB");
  check("theme changed", client.s.theme === "RGB");
  yield* shot("rgb");
  yield* poke("discord"); check("discord link", world.urls[0] === "https://dsc.gg/libpaste");
  yield* poke("leave"); check("leave", world.left === 1);
  yield* poke("home"); yield* poke("item:page.World"); yield* poke("item:world.sunset");
  yield* wait(600); check("time asked for", world.times.includes(6));
  world.people.push(fake("NEWGUY", "0 5 9", "Quest", true, 72, [-1.6, -0.5, 4]));
  client.s.joins = client.s.leaves = true;
  yield* wait(2500); world.people = world.people.filter(p => p.name !== "MRYELLOW"); world.people.push(fake("LATEGUY", "9 5 0", "Steam", true, 144, [-0.4, 0.8, 5]));
  client.s.theme = "LibPaste"; client.ui.dirty = true; (client as any).look++;
  yield* wait(700);
  yield* shot("alerts");
  client.s.drop = true; world.pressed = false;
  yield* wait(330); say("SHOT drop"); yield* wait(900);
  check("closed", !client.menu.visible && !(client.menu as any).layers.fill.visible);
  client.s.drop = false; client.s.faceMe = true; world.handPos = [-0.1, -0.12, 0.6]; world.pressed = true;
  yield* wait(400); world.tip = at(0, 0, -0.03);
  yield* shot("faceme");
  client.s.faceMe = false; world.handPos = [-0.17, 0, 0.62];
  yield* wait(300);
  // How long the script takes per frame with everything on.
  const costs: number[] = [];
  for (let i = 0; i < 6; i++) { yield* wait(520); costs.push((client as any).cost); }
  say(`cost per frame ${costs.map(c => c.toFixed(2)).join(" ")} ms at ${client.ui.fps} fps with ${world.people.length} players`);
  // The scene takes the objects away.
  need("UnityEngine.Object").fn("DestroyImmediate", ["UnityEngine.Object"])!.call(null, (client.menu as any).layers.fill.go);
  yield* wait(400);
  check("menu came back after its object was destroyed", client.menu.visible && (client.menu as any).layers.fill.alive);
  Il2Cpp.gc.collect(2);
  yield* wait(500);
  yield* poke("home"); yield* poke("item:page.Nametags");
  check("still works after a garbage collection", client.ui.page === "Nametags");
  world.tip = at(60, 60, -0.03);
  yield* shot("last");
  check(`objects are in the scene (${left().join(" ")})`, left().length === 3);
  client.stop();
  stopped = true;
  yield; yield;
  check("everything is gone after stopping", left().length === 0);
}

function* messages() {
  // The part that waits for menu messages gets a pretend game function that fills in the sender while it runs.
  // It runs on its own thread because calls that come out of a hook are not hooked again. A new hook also only works after this frame
  // and a CModule that calls itself directly goes around the hook so it gets the address.
  const code = new CModule(`static unsigned char e[64]; static int me;
    void *client(void) { return &me; }
    void handle(void *client, unsigned char *e) { *(int *) (e + 40) = *(int *) (e + 44); }
    void *work(int *job) { void (*go)(void *, unsigned char *) = *(void **) job; int i; job += 2; for (i = 0; i < job[0]; i++) { e[16] = job[1] > 0 ? job[1] : job[2 + i * 2]; *(int *) (e + 40) = -1; *(int *) (e + 44) = job[1] > 0 ? i : job[3 + i * 2]; go(&me, e); } return 0; }`);
  const own = (n: string, args: any[]) => new NativeFunction(Module.getGlobalExportByName(n), "int", args) as any, begin = own("pthread_create", ["pointer", "pointer", "pointer", "pointer"]), join = own("pthread_join", ["pointer", "pointer"]);
  const run = (n: number, same: number, each: number[] = []) => { const job = Memory.alloc(16 + each.length * 4), id = Memory.alloc(8); job.writePointer(code.handle); [n, same, ...each].forEach((v, i) => job.add(8 + i * 4).writeS32(v)); const t = Date.now(); begin(id, NULL, code.work, job); join(id.readPointer(), NULL); return Date.now() - t; };
  const me = (new NativeFunction(code.client, "pointer", []) as any)() as NativePointer, seen: string[] = [], w = new Watch();
  w.start(code.handle, 16, 40); yield; yield; run(5, 0, [201, 1, 68, 3, 200, 2, 53, 4, 63, 5]);
  w.take((c, s, n) => seen.push(`${c.equals(me)}/${s}/${n}`)); check(`menu messages are seen (${seen.join(" ")})`, seen.join() === "true/3/68,true/4/53,true/5/63");
  seen.length = 0; run(100, 68); w.take((_c, s) => seen.push(`${s}`)); check("a flood of messages is fine", seen.length === 64 && seen[63] === "99");
  const on = run(200000, 201); w.stop(); yield; yield; const off = run(200000, 201); say(`one message costs ${((on - off) / 200).toFixed(2)} us`);
  run(1, 68); seen.length = 0; w.take(() => seen.push("x")); check("nothing is seen after it stopped", !seen.length);
}
/** Something solid that rays can hit. */
function box(pos: V3, size: V3, turn: Quat = [0, 0, 0, 1]) {
  const GO = need("UnityEngine.GameObject"), go = GO.alloc();
  GO.fn(".ctor", ["System.String"])!.call(go, "Solid"); GO.fn("AddComponent", ["System.Type"])!.call(go, need("UnityEngine.BoxCollider").typeObject);
  const tf = transformOf(go)!; tf.position = pos; tf.rotation = turn; call(tf.obj, "set_localScale", size);
  return tf;
}
/** The checker gun with real walls. */
function* checker() {
  yield* messages();
  const s = client.s as any, gun = (client as any).gun, GO = need("UnityEngine.GameObject");
  box([3.1, 0, 6.4], [1.6, 3, 0.02]); box([0, 0, 14], [60, 60, 0.02]); yield* wait(200);
  const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 0.02;
  check(`the engine finds the wall (${world.wall([3.1, 0, 0], [0, 0, 1], 60)})`, near(world.wall([3.1, 0, 0], [0, 0, 1], 60), 6.39)); check("and says when there is none", world.wall([0, 0, 0], [0, 0, -1], 60) === 60);
  world.marks = { SANDELS: { keys: ["GorillaShirts", "gfaces", "MonkePhone", "didTutorial"], codes: [] }, ASH: { keys: ["genesis", "GrateVersion", "GorillaShirts", "my own thing"], codes: [68] }, GORILLA2319: { keys: ["GrateVersion"], codes: [] } };
  s.gun = true; s.gunLock = false; yield* wait(700); check("no line without the grip", !gun.beam);
  const at = (p: V3) => { const pos: V3 = [0.24, -0.22, 0.45]; world.point = { pos, rot: lookAlong(sub(p, pos)) }; }, who = (n: string) => world.people.find(p => p.name === n)!.at;
  at([0.9, 0.7, 14]); world.grip = { grip: 1, trigger: 0 }; yield* wait(900); check("points at nobody", gun.beam && !gun.target); yield* shot("line");
  world.grip.trigger = 1; yield* wait(150); say("SHOT spiral1"); yield* wait(500); yield* shot("spiral2"); world.grip.trigger = 0;
  for (const [i, n] of ["SANDELS", "ASH", "MRYELLOW", "GORILLA2319"].entries()) { at(who(n)); world.grip.trigger = i % 2; yield* wait(n === "MRYELLOW" ? 4200 : 900); check(`finds ${n}`, gun.target === n); yield* shot(`check${i}`); }
  at(who("HIDDEN")); yield* wait(400); check("nobody behind the wall", gun.target !== "HIDDEN"); yield* shot("blocked");
  at(who("SANDELS")); yield* wait(300); const p = world.people[0], old = p.at; s.gunRange = 0; for (let z = 3.2; z < 8; z += 0.02) { p.at = [old[0] * z / 3.2, 0, z]; at(p.at); yield; if (!gun.target) break; } check(`lets go when someone is too far (${p.at[2].toFixed(1)} m)`, p.at[2] > 4.5 && p.at[2] < 5.2); p.at = old;
  if (STORY !== "gunold") {
    // Point at them first. The rough spot after it lies between two people so without a lock either one is right.
    at(old); yield* wait(400); s.gunLock = true; yield* wait(100);
    // Someone runs and jumps around while the hand only points roughly at them.
    s.gunRange = 1; at(add(old, [0.5, 0.3, 0])); yield* wait(500); check("locks on", gun.target === "SANDELS"); yield* shot("lock-near"); let far = 0, lost = 0; const eye = world.camera!, from = Date.now(); lap();
    for (let i = 0; Date.now() - from < 5000; i++) { const t = (Date.now() - from) / 1000; p.at = [old[0] + Math.sin(t * 2.6) * 1.1, Math.abs(Math.sin(t * 3.7)) * 0.9, old[2] + Math.cos(t * 1.9) * 0.9]; eye.rotation = lookAlong(sub(p.at, eye.position).map((v, k) => v * (k === 1 ? 0.4 : 1)) as V3); yield; if (gun.target !== "SANDELS") lost++; far = Math.max(far, length(sub(gun.beam.to, add(p.at, [0, -0.12, 0])))); if (i === 60 || i === 110 || i === 160) say(`SHOT lock-run${i}`); }
    check(`never loses a monkey that jumps around (${lost} ${far.toFixed(3)})`, !lost && far < 0.12); say(`lock on ${lap()}`); world.grip.trigger = 1; yield* wait(700); yield* shot("lock-hard"); world.grip.trigger = 0; eye.rotation = [0, 0, 0, 1];
    p.at = old; at(old); yield* wait(400); const hide = box([p.at[0], p.at[1], p.at[2] - 0.8], [1.2, 1.6, 0.05]); yield* wait(400); check("a short duck keeps the card but no light", gun.target === "SANDELS" && !gun.beam.mark && gun.card.visible); yield* shot("lock-duck"); yield* wait(500); check("and then it lets go", gun.target !== "SANDELS"); hide.position = [0, -90, 0]; p.at = old; s.gunLock = false; yield* wait(300);
  }
  { const m = (client as any).checker.moves, real = m.signs.bind(m); s.gunRange = 1; m.signs = (k: string) => (k === p.key ? [{ name: "Teleport tags", value: "4", level: 2 }, { name: "Snaps back", value: "6", level: 2 }, { name: "Teleports", value: "3", level: 1 }] : []); at(who("SANDELS")); world.marks.SANDELS.keys = []; yield* wait(1200); check("finds the one that moves odd", gun.report.moves?.length === 3); yield* shot("moves"); m.signs = real; }
  s.gunRange = 1; at(who("ASH")); world.grip.trigger = 1; yield* wait(1500);
  const costs: string[] = []; for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(lap()); } say(`gun cost ${costs.join(" ")} ms at ${client.ui.fps} fps`);
  world.grip = { grip: 0, trigger: 0 }; yield* wait(100); check("letting go hides it", !gun.beam && !gun.card.visible); s.gun = false; yield* wait(100);
  const find = GO.fn("Find", ["System.String"])!; check("turning it off removes it", !find.call(null, "LibPasteFx") && !find.call(null, "LibPasteCard"));
}
/** Two accounts that are one body with legs and what the checker says about everyone in that room. */
function* dud() {
  yield* messages();
  const s = client.s as any, gun = (client as any).gun, checks = (client as any).checker, GO = need("UnityEngine.GameObject"), low = -1.3, eye = world.camera!;
  const bone = () => { const go = GO.alloc(); GO.fn(".ctor", ["System.String"])!.call(go, "Bone"); return transformOf(go)!; };
  box([0, low - 0.1, 5], [80, 0.2, 80]); yield* wait(200);
  const P = need("UnityEngine.Physics"); say(`the engine has ${["CheckSphere", "OverlapSphereNonAlloc", "OverlapSphere"].filter(n => P.fn(n)).join(" ") || "only rays"}`);
  check("nothing is close up here", world.clear([0, 0, 4], 1.2) === true); check("but down there is the ground", world.clear([0, -0.5, 4], 1.2) === false); say(`special things ${JSON.stringify(world.ground([0, -1, 4], 1))}`);
  sow(7); const talk = talker(80), body: Act = t => { const a = t * 0.85; return { ...talk(t), root: [0.5 + Math.cos(a) * 1.3, 1.2 + 0.02 * Math.sin(t * 9), 4.4 + Math.sin(a) * 1.3], yaw: -a, hands: [[-0.28, -0.35, 0.2 * Math.sin(t * 5)], [0.28, -0.35, -0.2 * Math.sin(t * 5)]] }; }, acts: Record<string, Act> = { SANDELS: body, ASH: legs(body), MRYELLOW: talker(80), GORILLA2319: emote(3.4, 1.2, [-2.6, 0, 5.4]), HIDDEN: runner(80, 2.5, 2, [3, 0, 7]) };
  for (const p of world.people) world.bones[p.key] = [bone(), bone(), bone(), bone()];
  const begin = Date.now(); let look: string | null = null;
  const step = () => {
    const t = (Date.now() - begin) / 1000;
    for (const [i, p] of world.people.entries()) {
      const b = acts[p.key](t), rot = spin(0, b.yaw), root = add(b.root, [p.key === "MRYELLOW" ? 1.4 : 0, low, p.key === "MRYELLOW" ? 4 : 0]), [r, h, x, y] = world.bones[p.key];
      r.position = root; r.rotation = rot; h.position = p.at = add(root, [0, 0.05, 0]); h.rotation = qmul(rot, b.head); x.position = add(root, rotate(rot, b.hands[0])); y.position = add(root, rotate(rot, b.hands[1])); world.turns[p.key] = rot; flats[i].tf.position = p.at;
    }
    if (look) { const p = world.people.find(p => p.key === look)!, pos = add(eye.position, rotate(eye.rotation, [0.24, -0.22, 0.45])); eye.rotation = lookAlong(sub(p.at, eye.position).map((v, k) => v * (k === 1 ? 0.6 : 1)) as V3); world.point = { pos, rot: lookAlong(sub(p.at, pos)) }; }
  };
  function* go(ms: number) { const end = Date.now() + ms; while (Date.now() < end) { step(); yield; } }
  function* pic(name: string) { yield* go(260); say(`SHOT ${name}`); yield* go(500); }
  s.gun = true; s.gunRange = 1; s.gunLock = false; yield* go(1500); lap(); yield* go(6000); say(`watching five bodies ${lap()}`); { const w = world as any; w.clear = () => true; w.plain = () => null; yield* go(1000); lap(); yield* go(4000); say(`without looking for walls ${lap()}`); delete w.clear; delete w.plain; checks.clear(); } s.gun = false; yield* go(1500); lap(); yield* go(4000); say(`and nobody ${lap()}`); s.gun = true;
  look = "SANDELS"; world.grip = { grip: 1, trigger: 0 }; yield* go(5000); yield* pic("watching");
  for (let i = 0; i < 40 && checks.told.size < 2; i++) yield* go(1000); yield* pic("alert"); yield* go(3000); check(`finds the one that looks (${gun.target})`, /SANDELS|ASH/.test(gun.target)); yield* pic("dud");
  const say2 = (n: string) => { const p = world.people.find(p => p.key === n)!, r = checks.report(p, Date.now()); return `${n}: ${(r.moves ?? []).map((m: any) => `${m.name} ${m.value} ${m.level}`).join(", ") || "nothing"}`; };
  for (let i = 0; i < 20 && !/Same/.test(say2("GORILLA2319")); i++) yield* go(1000);
  const all = Object.keys(acts).map(say2); all.forEach(say);
  check("the body and the legs", /Stuck to ASH/.test(all[0]) && /Stuck to SANDELS/.test(all[1])); check("the dance", /Same move again/.test(all[3])); check("nothing about the others", /nothing/.test(all[2]) && /nothing/.test(all[4]));
  look = "GORILLA2319"; yield* go(900); yield* pic("dance"); look = "HIDDEN"; yield* go(900); yield* pic("clean"); look = null; world.grip = { grip: 0, trigger: 0 }; world.point = null; eye.rotation = [0, 0, 0, 1];
  world.pressed = true; yield* go(700); client.ui.open("Checker"); yield* go(500); yield* pic("page"); client.ui.open("Checks"); yield* go(500); yield* pic("everyone"); lap(); yield* go(2000); say(`page with everyone ${lap()}`); yield* poke("item:check.SANDELS"); yield* go(400); check("one of them", client.ui.page === "Player"); yield* pic("player");
}
/** Every visual on its own and then all of them together. */
function* visuals() {
  const s = client.s as any, off = () => { for (const f of FX) s[f] = false; }, t0 = Date.now();
  client.s.motion = false;
  const wave = function* (ms: number) { for (const end = Date.now() + ms; Date.now() < end;) { const t = (Date.now() - t0) / 1000; world.tip = [0.33 + Math.sin(t * 5) * 0.22, 0.02 + Math.sin(t * 7.3) * 0.2, 0.75]; world.tipLeft = [-0.33 + Math.cos(t * 5.6) * 0.22, 0.02 + Math.cos(t * 6.7) * 0.2, 0.75]; yield; } };
  const pic = function* (name: string, set: Record<string, unknown>, ms = 1500) { off(); yield; Object.assign(s, set); yield* wave(ms); say(`SHOT ${name}`); yield* wave(450); };
  for (let i = 0; i < 6; i++) yield* pic(`trail${i}`, { fxTrail: true, trailStyle: i, trailColor: i, trailLength: 1 }, 900);
  yield* pic("hands", { fxGlow: true, fxSparkle: true, fxHit: true, hitStyle: 1, fxAmount: 2 }, 1200);
  s.fxLink = true; for (let i = 0; i < 40; i++) { world.tip = [0.2, 0, 0.75]; world.tipLeft = [-0.2, 0.05, 0.75]; if (i === 20) say("SHOT link"); yield; }
  s.fxAmount = 1;
  yield* pic("butterflies", { fxButterflies: true, fxPetals: true }, 2600);
  for (let i = 0; i < 4; i++) yield* pic(`pet${i}`, { fxPet: true, petKind: i, fxStars: true, fxHearts: i === 0, fxNotes: i === 1, fxBubbles: i === 2, fxLeaves: i === 3 }, 1700);
  world.camera!.rotation = [-0.2588, 0, 0, 0.9659]; yield* pic("sky", { fxAurora: true, fxMeteors: true, fxFireworks: true, fxFireflies: true, fxAmount: 3 }, 4500);
  world.camera!.rotation = [-0.5, 0, 0, 0.866]; s.fxAmount = 1; yield* pic("galaxy", { fxGalaxy: true, fxHalo: true }, 700);
  world.camera!.rotation = [0.38, 0, 0, 0.925]; yield* pic("circle", { fxCircle: true, fxOrbs: true, fxSnow: true }, 1500);
  world.camera!.rotation = [0, 0, 0, 1]; yield* pic("dragon", { fxDragon: true }, 1500); yield* wave(700); say("SHOT dragon2"); yield* wave(900); say("SHOT dragon3"); yield* wave(500);
  yield* pic("crazy", Object.fromEntries(FX.map(f => [f, true])), 3500);
  s.fxAmount = 3; world.pressed = true; yield* wave(4000); say("SHOT insane");
  const costs: string[] = []; for (let i = 0; i < 5; i++) { yield* wave(1500); costs.push(`${(client as any).cost.toFixed(1)}ms/${client.ui.fps}fps/q${(client as any).fx.quality.toFixed(2)}/${(client as any).fx.engine.output[0]}`); }
  say(`insane cost ${costs.join(" ")}`);
  world.pressed = false; off(); yield* wait(300);
  check("turning it all off removes it", !need("UnityEngine.GameObject").fn("Find", ["System.String"])!.call(null, "LibPasteFx"));
}
/** Nice pictures at night without the test dummies. */
function* promo() {
  const s = client.s as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, t0 = Date.now();
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.045, 0.04, 0.1, 1]);
  const go = function* (ms: number) { for (const end = Date.now() + ms; Date.now() < end;) { const t = (Date.now() - t0) / 1000; world.tip = [0.36 + Math.sin(t * 4) * 0.2, -0.05 + Math.sin(t * 5.3) * 0.22, 0.8]; world.tipLeft = [-0.36 + Math.cos(t * 4.6) * 0.2, -0.05 + Math.cos(t * 5.7) * 0.2, 0.8]; yield; } };
  s.motion = false; for (const f of FX) s[f] = true; s.fxAmount = 3; s.fxHit = false; s.trailStyle = 0; s.trailColor = 1; s.trailLength = 2; s.petKind = 0;
  for (let i = 0; i < 7; i++) { yield* go(1500); say(`SHOT night${i}`); yield* go(350); if (i === 3) { world.pressed = true; s.fxLink = false; } if (i === 4) client.ui.open("Visuals"); }
}
/** Nice pictures of the checker gun at night. */
function* gunpics() {
  const s = client.s as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; call(find.call(null, "Wall"), "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.045, 0.04, 0.1, 1]);
  world.marks = { SANDELS: { keys: ["GorillaShirts", "gfaces", "MonkePhone"], codes: [] }, ASH: { keys: ["genesis", "GrateVersion", "GorillaShirts"], codes: [68] } }; world.people[2].fps = 45;
  s.gun = s.fxStars = s.fxAurora = true;
  const aim = function* (n: string, trigger: number, ms: number) { const pos: V3 = [0.24, -0.22, 0.45]; world.point = { pos, rot: lookAlong(sub(world.people.find(p => p.name === n)!.at, pos)) }; world.grip = { grip: 1, trigger }; yield* wait(ms); };
  yield* wait(2500); yield* aim("SANDELS", 0, 1500); yield* shot("gun0"); yield* aim("ASH", 1, 1500); yield* shot("gun1"); yield* aim("MRYELLOW", 1, 4500); yield* shot("gun2");
  world.handPos = [-0.24, 0, 0.62]; world.pressed = true; yield* wait(500); client.ui.open("Checker"); yield* aim("SANDELS", 1, 1200); yield* shot("gun3");
}
/** Menus of two friends. */
function* menus() {
  const s = client.s as any, c = client as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const [a, b] = world.people, o = eye.position, w = (x: number, y: number, z: number): V3 => add(o, [x, y, z]), base = { theme: 0, skin: 0, size: 1, depth: 1, color: 0 }; eye.rotation = [0, 0, 0, 1]; world.people = [a, b]; a.at = w(-0.75, 0, 1.5); b.at = w(0.75, 0, 1.5); world.turns[a.key] = world.turns[b.key] = [0, 1, 0, 0]; s.menuOthers = true; for (const p of [a, b]) p.client = { version: "3.9", cape: null }; c.look++; yield* wait(1500); lap(); yield* wait(500); say(`nothing ${lap()}`);
  // One you see from the front and one from behind like when they look at it.
  world.grips[`${a.key} left`] = { pos: w(-0.4, -0.1, 0.9), rot: [0, 0, 0, 1] }; const put = (p: any, l: any) => { world.notes[`${p.key} ${MENU}`] = l && menuNote({ index: 0, rows: "", ...base, ...l }); };
  put(a, { page: "Home", hold: { side: "left", face: true } }); put(b, { page: "Checker", rows: "111210", theme: 4, hold: { pos: w(0.45, 0, 1.1), dir: [0.3, 0, 1], grow: 0.6 } }); yield* wait(900); check(`two are there (${c.peers.count})`, c.peers.count === 2); say(`opening ${lap()}`); yield* shot("two"); yield* wait(500); say(`two ${lap()}`);
  put(a, { page: "Nametags", rows: "-1111010", theme: 5, hold: { side: "left", face: false } }); put(b, { page: "", hold: { pos: w(0.45, 0, 1.1), dir: [0.3, 0, 1], grow: 0.6 } }); yield* wait(700); say(`new pages ${lap()}`); yield* shot("pages");
  put(b, { page: "Visuals", rows: "01011010110", hold: { pos: w(0.4, 0, 0.9), dir: [-0.6, 0, -1], grow: 0.6 } }); world.grips[`${a.key} left`] = { pos: w(-0.4, -0.1, 0.9), rot: [0, 1, 0, 0] }; yield* wait(1200); yield* shot("behind");
  put(a, null); put(b, null); yield* wait(700); check("closed", c.peers.count === 0 && !find.call(null, "LibPastePeerMenu")); s.menuOthers = false;
}
/** How long the first opening takes when the game was running for a moment. */
function* opening() {
  const s = client.s as any, m = client.menu as any, times: Record<string, number[]> = {};
  const from = Date.now(); while ((client as any).warm && Date.now() - from < 25000) yield* wait(200); say(`practice took ${Date.now() - from} ms cost ${lap()} at ${client.ui.fps} fps`); check("the practice run is done", !(client as any).warm && !m.layers); lap();
  for (const [name, on] of [["create", m], ["frame", m], ["build", client.ui], ["buildLive", client.ui], ["paintRings", client.ui], ["apply", m]] as [string, any][]) { const f = on[name].bind(on); on[name] = (...a: any[]) => { const t = Date.now(); const r = f(...a); (times[name] ??= []).push(Date.now() - t); return r; }; }
  for (const dock of [false, true]) {
    s.dock = dock; world.pressed = true; yield* wait(400); if (dock) world.pressed = false; yield* wait(400); check(`open ${dock}`, client.menu.visible);
    say(`first opening ${dock ? "docked" : "on the hand"} cost ${lap()} ${Object.entries(times).map(([k, v]) => `${k} ${v.slice().sort((a, b) => b - a).slice(0, 4).join("/")}`).join(" ")}`); for (const k of Object.keys(times)) times[k].length = 0;
    world.pressed = false; yield* wait(400); if (client.menu.visible) { world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(400); } lap();
  }
}
/** The docked menu with both lasers. */
function* dock() {
  const s = client.s as any, m = client.menu as any, ui = client.ui as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; call(find.call(null, "Wall"), "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.045, 0.04, 0.1, 1]);
  s.dock = s.fxStars = s.fxAurora = true; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(500); check("a tap keeps it open", client.menu.visible && m.docked); say(`opening it cost ${lap()}`);
  const R: V3 = [0.24, -0.3, 0.35], L: V3 = [-0.24, -0.3, 0.35], base = () => 0.0009 * m.grow;
  const aim = (id: string, side: Side) => { const h = ui.hits.find((h: any) => h.id === id); if (!h) throw new Error(`no button ${id} on ${ui.page}`); const to = add(m.pos, rotate(m.rot, [(h.x + h.w * 0.2) * base(), h.y * base(), 0])), pos = side === "left" ? L : R, pose = { pos, rot: lookAlong(sub(to, pos)) }; if (side === "left") world.pointLeft = pose; else world.point = pose; };
  const click = function* (id: string, side: Side) { aim(id, side); yield* wait(300); const g = side === "left" ? world.gripLeft : world.grip; g.trigger = 1; yield* wait(80); g.trigger = 0; yield* wait(250); };
  world.pointLeft = { pos: L, rot: lookAlong([0, -1, 0.1]) }; aim("tab:Visuals", "right"); yield* wait(400); check("the laser finds the button", ui.hovered === "tab:Visuals"); yield* shot("dock0");
  yield* click("tab:Visuals", "right"); check("the trigger opens a page", ui.page === "Visuals"); yield* click("item:fx.butterflies", "right"); check("and turns things on", s.fxButterflies); aim("next", "right"); aim("item:fx.dragon", "left"); yield* wait(1500); yield* shot("dock1");
  yield* click("item:fx.dragon", "left"); check("left hand too", s.fxDragon); yield* click("tab:Players", "left"); check("players", ui.page === "Nametags"); yield* click("page:Checker", "right"); check("a page of the tab", ui.page === "Checker"); yield* click("item:gun", "right"); yield* shot("dock2");
  let slow = 0, sum = 0; const build = ui.build.bind(ui), up = m.layers.rings.upload.bind(m.layers.rings); let upload = 0; m.layers.rings.upload = (x: any) => { const t = Date.now(); up(x); upload += Date.now() - t; };
  for (let i = 0; i < 40; i++) { ui.press(i % 2 ? "tab:Visuals" : "tab:Players"); const t = Date.now(); build(); sum += Date.now() - t; slow = Math.max(slow, Date.now() - t); ui.dirty = true; yield; } delete m.layers.rings.upload; { const t = Date.now(); for (let i = 0; i < 20; i++) ui.cards; const a = Date.now() - t; const t2 = Date.now(); for (let i = 0; i < 20; i++) ui.buildLive(); say(`cards ${(a / 20).toFixed(2)} ms live ${((Date.now() - t2) / 20).toFixed(2)} ms`); } say(`one press costs ${(sum / 40).toFixed(1)} ms to draw (worst ${slow}) and ${(upload / 40).toFixed(1)} ms to upload with ${ui.rings.count} points`);
  { const big = ui.rings, out = new Float32Array(big.count * 4), out2 = new Float32Array(big.count * 4), lut = linearSteps(); let t = Date.now(); for (let i = 0; i < 20; i++) linearly(big.colors, out, big.count, lut); t = Date.now() - t; say(`linear colors cost ${(t / 20).toFixed(2)} ms`);
    for (let i = 0; i < out2.length; i++) { const v = Math.min(1, Math.max(0, big.colors[i])) * 1024, k = v | 0; out2[i] = i % 4 === 3 ? big.colors[i] : k < 1024 ? lut[k] + (lut[k + 1] - lut[k]) * (v - k) : 1; } let far = 0; for (let i = 0; i < out.length; i++) far = Math.max(far, Math.abs(out[i] - out2[i])); check(`linear colors are right (${far.toExponential(1)})`, far < 1e-6);
    const slow = new Mesh2D(), quick = new Mesh2D(), S = soften(BOLD["B"]); quick.soft(S, 5, 6, 0.02, [0.1, 0.2, 0.3, 0.4], 0.9); const got = [quick.verts.slice(0, quick.count * 3), quick.colors.slice(0, quick.count * 4), quick.tris.slice(0, quick.indices)];
    turnOff(true); slow.soft(S, 5, 6, 0.02, [0.1, 0.2, 0.3, 0.4], 0.9); turnOff(false); const want = [slow.verts, slow.colors, slow.tris]; check("C and script draw the same", slow.count === quick.count && slow.indices === quick.indices && got.every((g, i) => g.every((v, j) => Math.abs(v - want[i][j]) < 1e-5))); }
  const costs: string[] = []; s.gun = s.fxStars = s.fxAurora = s.fxButterflies = s.fxDragon = false; for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(lap()); } say(`dock cost ${costs.join(" ")} ms at ${ui.fps} fps`);
  world.camera!.rotation = lookAlong([0.5, 0.05, 1]); yield* wait(200); yield* shot("dock3"); world.camera!.rotation = lookAlong([-1, 0, -0.4]); world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(400); check("a tap brings it back in front", client.menu.visible && m.pos[0] < -0.5); yield* shot("dock4"); world.camera!.rotation = [0, 0, 0, 1]; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(500); s.dockColor = 1; ui.press("tab:Settings"); aim("next", "right"); yield* shot("dock5");
  world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(400); check("a tap closes it", !client.menu.visible && !m.layers.fill.visible && !m.layers.rightLine.visible);
}
/** Practice and the wheel and the graphs with a small forest. */
function* fresh() {
  const s = client.s as any, c = client as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, there = (n: string) => !!find.call(null, n), gone = ["LibPastePath", "LibPasteGhost", "LibPasteOverlay", "LibPasteWheel"];
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.09, 0.12, 0.2, 1]);
  const roll = (deg: number): Quat => [0, 0, Math.sin(deg * Math.PI / 360), Math.cos(deg * Math.PI / 360)], cost = function* (what: string) { const seen: string[] = []; for (let i = 0; i < 4; i++) { yield* wait(520); seen.push(c.cost.toFixed(2)); } say(`${what} cost ${seen.join(" ")} ms at ${client.ui.fps} fps`); };
  box([0, -2, 6], [40, 0.1, 40]); box([-1.6, 1, 5], [0.45, 8, 0.45]); box([2.2, 1, 6.5], [0.5, 8, 0.5]); box([-0.4, 1.3, 5], [3, 0.16, 0.16], roll(18)); box([1.4, 0.4, 6.5], [2.6, 0.14, 0.14], roll(-24)); box([-2.6, 0.2, 5], [2, 0.12, 0.12], roll(-30)); box([5, 1, 9], [3, 6, 0.3]); yield* wait(200);
  yield* cost("nothing on"); s.branches = true; yield* wait(5000); check(`branches glow (${c.practice.dots.size})`, c.practice.dots.size > 15 && there("LibPastePath")); yield* shot("branches"); yield* cost("branches");
  // A walk with hands that touch things.
  s.routeTimer = s.ghost = s.handPath = s.jumpStats = s.speedGraph = s.fpsGraph = true; const r = c.practice.route; r.setStart([0, 0, 3]); r.setFinish([1.5, 0, 9]);
  const eye = world.camera!, walk = function* (ms: number) { for (let t = 0, from = Date.now(); t < 1; yield) { t = Math.min(1, (Date.now() - from) / ms); const p: V3 = [1.5 * t, 0.35 * Math.abs(Math.sin(t * 9)), 3 + 6 * t]; eye.position = p; const k = Math.floor(t * 12); world.tip = add(p, [0.35, -0.4 + 0.2 * Math.sin(t * 30), 0.4]); world.tipLeft = add(p, [-0.35, -0.4 - 0.2 * Math.sin(t * 30), 0.4]); world.touches = { left: k % 4 === 0, right: k % 4 === 2 }; } };
  world.touches = { left: true, right: true }; eye.position = [0, 0, 3]; yield* wait(300); yield* walk(2500); check(`a time (${r.times.join()})`, r.times.length === 1 && !!r.ghost); eye.position = [0, 0, 3]; yield* wait(300); eye.position = [0, 0, 0.4]; world.tip = [0.35, -0.4, 1]; world.tipLeft = [-0.35, -0.4, 1]; yield* wait(200); yield* shot("route"); 
  eye.position = [0, 0, 3]; yield* wait(200); { const w = walk(4200); for (const end = Date.now() + 1000; Date.now() < end;) { w.next(); yield; } eye.position = [0.2, 0.1, 2.6]; yield; yield; check("the ghost runs", there("LibPasteGhost")); say("SHOT ghost"); yield* wait(400); }
  eye.position = [0, 0, 0]; r.cancel(); s.ghost = s.routeTimer = s.handPath = s.branches = false; yield* wait(200);
  // Taggers around you.
  world.it = new Set(["SANDELS"]); s.soundRing = s.tagDistance = s.tagFlash = true; yield* wait(3200); yield* shot("ring"); yield* cost("ring and graphs"); world.it = new Set(["SANDELS", "ASH"]); yield* wait(700); say("SHOT flash"); yield* wait(400);
  s.music = true; s.wheel = true; s.favorites = ["tags", "fx.butterflies", "train.ring", "perf.graph", "gun", "world.night", "fx.dragon"]; const from = [...world.handPos] as V3; world.x = true; yield* wait(400); check("the wheel opens", there("LibPasteWheel") && c.wheel.visible); world.handPos = add(from, [0.08, 0.05, 0]); yield* shot("wheel"); const id = c.wheel.items[c.wheel.pick]?.id; world.x = false; yield* wait(100); check(`letting go uses it (${id})`, !!id && !c.wheel.visible); world.handPos = from;
  world.priv = false; yield* wait(700); check("a public room shows nothing of it", !there("LibPastePath") && !there("LibPasteGhost") && c.practice.out.ring === null); yield* shot("public"); world.priv = true; yield* wait(900); check("and it comes back", c.practice.out.ring !== null);
  s.follow = s.dock = true; for (const k of ["soundRing", "tagDistance", "tagFlash", "speedGraph", "fpsGraph", "jumpStats"]) s[k] = false; world.point = world.pointLeft = { pos: [0.3, -0.4, 0.3], rot: lookAlong([0, -1, 0.1]) }; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(600); const m = client.menu as any, at0 = [...m.pos]; eye.rotation = lookAlong([1, 0, 0.3]); yield* wait(2500); check("the menu follows", m.pos[0] - at0[0] > 0.4); yield* shot("follow"); yield* cost("dock and follow");
  client.stop(); stopped = true; yield; yield; check(`nothing is left (${gone.filter(there)})`, !gone.some(there));
}
/** Capes on dummies and the back of the menu and a HUD at a wall and a docked menu that gets touched. */
/** What both knife stories need: nobody around and hands that can be seen. */
const pitch = (a: number, yaw = 0): Quat => qmul([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]);
const camera = () => list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0];
const KNIFE_NAMES = ["karambit", "butterfly", "bayonet", "flip", "huntsman", "daggers"];
function* knives() {
  const s = client.s as any, c = client as any, ui = client.ui as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, there = (n: string) => !!find.call(null, n);
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const people = world.people.slice(0, 2), costs: string[] = [], cost = function* (what: string) { costs.length = 0; for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(c.cost.toFixed(2)); } say(`${what} cost ${costs.join(" ")} ms at ${ui.fps} fps`); };
  world.people = []; eye.rotation = [0, 0, 0, 1]; const o = eye.position, w = (x: number, y: number, z: number): V3 => add(o, [x, y, z]); yield* cost("no knife");
  // Your hand points forward and a bit up like it does when you look at it.
  world.showPaws = true; world.point = { pos: w(0.16, -0.16, 0.42), rot: pitch(-0.1, -0.7) }; world.pointLeft = { pos: w(-0.16, -0.16, 0.42), rot: pitch(-0.1, 0.7) }; s.knife = true;
  for (const [i, n] of KNIFE_NAMES.entries()) { s.knifeKind = i; s.knifeSkin = [1, 2, 0, 3, 4, 5][i]; yield* wait(900); check(`${n} is there`, there("LibPasteKnife")); yield* shot(n); }
  // The bones of the engine have to end up where our own numbers say that they are.
  for (const side of ["left", "right"] as const) { const paw = world.paws.get(`me ${side}`)!, at = world.hand(side); let far = 0; for (const k of [0, 0.4, 1]) { paw.close([k, k, k]); ["index", "middle"].forEach((f, i) => { const want = joints((SPARE[side] as any)[f], k); paw.bones[i].forEach((b, j) => { far = Math.max(far, length(sub(b.tf.position, add(at.pos, rotate(at.rot, want[j]))))); }); }); } check(`${side} finger bones are where they should be (${(far * 1000).toFixed(3)} mm)`, far < 1e-4); }
  { const paw = world.paws.get("me right")!, back = paw.bones[0][1].tf.parent; check("a bone knows the one before it", !!back && back.obj.equals(paw.bones[0][0].tf.obj)); back?.release(); }
  s.knifeKind = 0; for (const g of [1, 2]) { s.knifeGrip = g; yield* wait(700); yield* shot(`grip${g}`); } s.knifeKind = 4; yield* wait(700); yield* shot("grip2b"); s.knifeGrip = 0; s.knifeKind = 0; yield* wait(600);
  yield* cost("one knife"); c.knives.play("inspect", Date.now()); yield* cost("inspecting"); { costs.length = 0; for (let i = 0; i < 4; i++) { c.knives.play("spin", Date.now()); yield* wait(900); costs.push(c.cost.toFixed(2)); } say(`spinning cost ${costs.join(" ")} ms at ${ui.fps} fps`); check("the light is there", there("LibPasteSwish")); }
  yield* wait(1600); check("and goes away", !there("LibPasteSwish"));
  // Two other people hold theirs up.
  s.knife = false; world.people = people; people.forEach((p, i) => { p.at = w(i ? 0.5 : -0.5, -0.1, 1.5); p.client = { version: "3.0", cape: null, knife: { kind: ["karambit", "daggers"][i], skin: ["doppler", "gold"][i], side: "right", grip: 0 } }; p.rev++; for (const side of ["left", "right"]) world.grips[`${p.key} ${side}`] = { pos: add(p.at, [side === "left" ? -0.2 : 0.2, 0, -0.2]), rot: pitch(-0.3, 1.2) }; });
  yield* wait(200); for (const side of ["left", "right"]) world.paws.get(`me ${side}`)!.root.visible = false;
  c.look++; yield* wait(1500); check(`others (${c.knives.held.size})`, c.knives.held.size === 3); yield* shot("others"); yield* cost("three of others"); s.knifeOthers = false; yield* wait(200); check("gone", !there("LibPasteKnife")); s.knifeOthers = true; world.people = []; world.point = world.pointLeft = null; for (const p of world.paws.values()) p.destroy(); world.paws.clear(); world.showPaws = false;
  world.pressed = true; yield* wait(700); ui.open("Knives"); s.knife = true; yield* wait(700); yield* shot("page"); yield* wait(300); ui.scrollTo?.(1); yield* wait(200);
  client.stop(); stopped = true; yield; yield; check("nothing is left", !["LibPasteKnife", "LibPasteShine", "LibPasteSwish"].some(there));
}
/** What every step of a knife costs. */
function* knifecost() {
  const s = client.s as any, c = client as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  world.people = []; eye.rotation = [0, 0, 0, 1]; const o = eye.position; world.point = { pos: add(o, [0.16, -0.16, 0.42]), rot: pitch(-0.1, -0.7) }; world.pointLeft = { pos: add(o, [-0.16, -0.16, 0.42]), rot: pitch(-0.1, 0.7) }; s.knife = true; s.knifeSkin = 1;
  const time = (what: string, f: (i: number) => void, n = 300) => { for (let i = 0; i < 60; i++) f(i); const from = Date.now(); for (let i = 0; i < n; i++) f(i); return `${what} ${((Date.now() - from) / n * 1000).toFixed(0)}`; };
  for (let k = 0; k < 6; k++) {
    s.knifeKind = k; yield* wait(700); stopped = true; const h = c.knives.held.get("me right"), F = FISTS.right, { sketch, layer, gloss } = h.metal; let now = Date.now(); const rot = (i: number): Quat => pitch(0.3 + i * 0.002, i * 0.004), e: V3 = [0.1, 0.2, 0.5];
    const draw = (i: number) => { const back = conj(rot(i)); return sketch.draw(rotate(back, e), rotate(back, [0.37, 0.86, 0.35]), rotate(back, [1, 0, 0]), rotate(back, [0, 1, 0]), rotate(back, [0, 0, 1]), folded(k, 0, 0), undefined); }; draw(0);
    const frames = (move: string | null) => (i: number) => { now += 14; if (move && !h.move) { c.knives.trick = null; c.knives.play(move, now); } c.knives.frame(now, [], false, null, false); };
    say(`${KNIFE_NAMES[k]} ${sketch.model.roles.length} faces (us): ${[time("draw", draw), time("upload", () => layer.upload(sketch.base)), gloss ? time("shine", () => gloss.upload(sketch.gloss)) : "", time("stay", i => stay(k, 0, F, 1, "spin", 0, (i % 100) / 100)), time("light", i => { now += 14; h.move = "spin"; c.knives.light(h, now, world.palm("me", "right"), stay(k, 0, F, 1, "spin", 0, (i % 100) / 100), 1); }), time("resting", frames(null)), time("spinning", frames("spin")), time("inspecting", frames("inspect")), time("spinning later", frames("spin"), 1500), time("curl", () => world.curl("me", "right", [0.5, 0.5, 0.5]))].join(" | ")}`); stopped = false; yield* wait(100);
  }
}
/** Every knife from both sides and the front and what its moves look like. */
function* knifemoves() {
  const s = client.s as any, c = client as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!;
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  world.people = []; eye.rotation = [0, 0, 0, 1]; const o = eye.position, w = (x: number, y: number, z: number): V3 => add(o, [x, y, z]), cam = camera(); set(cam, "fieldOfView", 30); world.showPaws = true; world.pointLeft = { pos: w(0, 0, -3), rot: [0, 0, 0, 1] }; s.knife = true;
  const view = (yaw: number, x: number, z = 0.62) => { world.point = { pos: w(x, -0.02, z), rot: pitch(0.1, yaw) }; };
  // Stops the menu for the picture so nothing moves on.
  const still = function* (name: string) { stopped = true; yield* shot(name); stopped = false; };
  for (let i = 0; i < 6; i++) { s.knifeKind = i; s.knifeSkin = [1, 2, 3, 4, 5, 1][i]; yield* wait(200); view(1.4, -0.05); yield* wait(700); yield* still(`outer-${i}`); view(-1.4, 0.05); yield* wait(150); yield* still(`inner-${i}`); view(2.7, 0.02); yield* wait(150); yield* still(`front-${i}`); }
  for (const [k, move, n, times] of [[0, "spin", 0, [250, 480, 720, 1180]], [1, "spin", 0, [220, 420, 900]], [1, "spin", 1, [350, 700]], [2, "spin", 0, [160, 500]], [2, "spin", 1, [250, 420]], [3, "spin", 0, [300, 700]], [4, "spin", 0, [300, 560]], [5, "spin", 0, [300, 520]], [0, "inspect", 0, [700, 1800]]] as const) for (const t of times) { s.knifeKind = k; s.knifeSkin = [1, 2, 3, 4, 5, 1][k]; view(-1.4, 0.05); yield* wait(620); c.knives.trick = { move, n: (n + 1) % 2 }; c.knives.play(move, Date.now()); yield* wait(t); yield* still(`move-${k}-${move}${n}-${t}`); }
  client.stop(); stopped = true; yield;
}
/** Makes the pictures for a clip of every knife and says when a move starts so somebody can put the sounds on it. knifefilm-0 shows the first two and so on. */
function* knifefilm() {
  const s = client.s as any, c = client as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  world.people = []; eye.rotation = [0, 0, 0, 1]; const o = eye.position, w = (x: number, y: number, z: number): V3 => add(o, [x, y, z]), cam = camera(), pair = Number(STORY.split("-")[1]), real = Date.now, dir = "@LOG@".replace(/js.log$/, "shots/"), STEP = 1000 / 30; set(cam, "fieldOfView", 40); set(cam, "backgroundColor", [0.085, 0.07, 0.14, 1]);
  let clock = real(), n = 0; const begin = clock, there = (name: string) => { try { new File(dir + name + ".png", "r").close(); return true; } catch { return false; } }; Date.now = () => clock; world.showPaws = true;
  const hands = () => { const t = (clock - begin) / 1000, a = Math.sin(t * 1.7) * 0.012, b = Math.sin(t * 2.3) * 0.008, two = s.knifeKind === 5; world.point = { pos: w((two ? 0.13 : 0.06) + a, -0.075 + b, 0.44), rot: pitch(-0.12 + b * 4, -0.75 + a * 5) }; world.pointLeft = two ? { pos: w(-0.13 + a, -0.075 - b, 0.44), rot: pitch(-0.12 - b * 4, 0.75 + a * 5) } : { pos: w(0, 0, -3), rot: [0, 0, 0, 1] }; };
  const roll = function* (ms: number, film = true) { for (let t = 0; t < ms; t += STEP) { clock += STEP; hands(); yield; yield; if (!film) continue; const name = "f" + String(n++).padStart(3, "0"); say(`SHOT ${name}`); const end = real() + 4000; while (!there(name) && real() < end) yield; yield; } };
  s.haptics = false; s.knife = false; yield* roll(300, false);
  for (const k of [pair * 2, pair * 2 + 1]) {
    s.knifeKind = k; s.knifeSkin = [1, 2, 3, 4, 5, 0][k]; s.knife = true; const cue = (move: string, trick: number) => say(`PLAY ${n} ${k} ${move} ${trick}`);
    // Its picture gets opened in the first frame so that one does not count.
    c.knives.picture("mirror"); cue("draw", 0); yield* roll(1000); for (const trick of [0, 1]) { c.knives.trick = { move: "spin", n: trick ? 0 : 1 }; c.knives.play("spin", clock); const h = c.knives.held.get("me right"); cue("spin", h.n); yield* roll([1400, 1500, 1500, 1300, 1250, 1100][k]); }
    c.knives.play("inspect", clock); cue("inspect", 0); yield* roll(1500); s.knife = false; yield* roll(120, false);
  }
  Date.now = real; client.stop(); stopped = true; yield;
}
/** A place with a floor and a few trees for the gorillas. */
function meadow() {
  const find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const cam = camera(); set(cam, "backgroundColor", [0.42, 0.62, 0.78, 1]); set(cam, "fieldOfView", 62);
  const ground = new Layer("Ground", -13, 2000), m = new Mesh2D(); solid(ground);
  for (let y = -14; y < 14; y++) for (let x = -14; x < 14; x++) { const k = 0.5 + 0.5 * Math.sin(x * 12.9898 + y * 78.233) ; m.rect(x + 0.5, y + 0.5, 1, 1, mix(hex("#3d6b35"), hex("#4c7d3f"), k)); }
  ground.upload(m); ground.tf.rotation = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]; ground.tf.position = [0, 0, 3]; ground.visible = true;
  const trees = new Layer("Trees", -13, 2000); solid(trees); trees.upload(shapeOf(...[[-3.4, 6.5, 0.4], [3.1, 7.2, 0.5], [-1.2, 10, 0.45], [5.5, 9.5, 0.5], [-6.3, 9, 0.5], [1.4, 13, 0.55]].flatMap(([x, z, r]) => [sausage([x, 0, z], [x, 7, z], r, r * 0.8, hex("#8a5f3e")), sausage([x, 3.4, z], [x, 6.5, z], r * 4.4, r * 2.6, hex("#58a85c"))]))); trees.visible = true;
  box([0, -0.05, 3], [40, 0.1, 40]);
  world.camera!.position = [0, 1.02, 0]; world.camera!.rotation = [Math.sin(0.09), 0, 0, Math.cos(0.09)]; world.people = [];
}
const RIG = "@SOUNDS@".replace(/\/snd$/, "");
/** The wheel and a copy of a real gorilla that dances and other people who dance. */
function* emotes() {
  const s = client.s as any, e = (client as any).emotes, there = (n: string) => !!need("UnityEngine.GameObject").fn("Find", ["System.String"])!.call(null, n); meadow();
  say(`light ${litShader()?.name} ${sun()}`); const me = new Monke(RIG, [0.55, 0.3, 0.75]); world.monkes.set("me", me); me.at({ pos: [0, 0.97, -0.1], rot: [0, 0, 0, 1] }); yield* wait(200);
  world.thumb = { x: 0, y: 0, down: true }; yield* wait(150); check("a click opens the wheel", e.visible && there("LibPasteEmotes")); world.thumb = { x: 0, y: 0, down: false }; yield* wait(300); yield* shot("wheel");
  world.thumb = { x: 0.9, y: -0.05, down: false }; yield* wait(200); check(`pointing picks one (${e.pick})`, e.pick === 2); yield* shot("pick"); let worst = 0, t0 = 0; const watch = function* (ms: number) { for (const end = Date.now() + ms; Date.now() < end;) { t0 = Date.now(); yield; worst = Math.max(worst, Date.now() - t0); } };
  world.thumb = { x: 0, y: 0, down: false }; yield* watch(700); check(`letting go starts it (${e.dancing}) in ${e.mine?.born - e.mine?.asked} ms with ${e.mine?.double.parts} parts`, !e.visible && e.dancing === "floss" && e.mine?.double.parts === 3); check("other people hear about it", e.note?.id === "floss"); say(`worst frame ${worst}`); yield* shot("floss");
  for (const [id, ms] of [["wave", 500], ["dab", 700], ["clap", 500], ["drum", 3000], ["griddy", 600], ["headspin", 1700], ["banana", 400]] as const) { e.play(id, Date.now()); yield* wait(ms + 260); say(`SHOT ${id}`); yield* wait(420); }
  const cost = (client as any).cost; world.camera!.position = [0.6, 1.02, 0]; yield* wait(500); check(`walking away ends it (${e.dancing}) cost ${cost.toFixed(2)} ms`, e.dancing === null && !there("LibPasteMonke") && !e.note); world.camera!.position = [0, 1.02, 0];
  // Somebody else dances and nobody may see that gorilla twice.
  const p = fake("SANDELS", "6 6 9", "Steam", true, 90, [0.3, 1.02, 2.4]); p.client = { version: "3.13", cape: "bread", dance: { id: "clap", n: 1 } }; world.people = [p]; world.turns[p.key] = [0, 1, 0, 0]; const them = new Monke(RIG, [0.4, 0.5, 0.95]); world.monkes.set(p.key, them); them.at({ pos: [0.3, 0.97, 2.4], rot: [0, 1, 0, 0] }); s.capeOthers = true;
  yield* wait(1600); check("someone else dances", e.hides(p.key)); check("the real one is hidden", hiddenOf(them) === 3); yield* shot("friend"); p.at = [1.3, 1.02, 2.4]; them.at({ pos: [1.3, 0.97, 2.4], rot: [0, 1, 0, 0] }); yield* wait(500); check("moving gives them back", !e.hides(p.key) && hiddenOf(them) === 0); yield* shot("moved");
  p.client = { version: "3.13", cape: "bread", dance: { id: "griddy", n: 2 } }; p.rev++; yield* wait(1300); check("a new dance starts again", e.hides(p.key)); e.play("banana", Date.now()); yield* wait(900); yield* shot("both"); client.stop(); stopped = true; yield; yield; check("nothing is left", !["LibPasteMonke", "LibPasteEmotes", "LibPasteStage", "LibPasteBanana"].some(there) && hiddenOf(them) === 0);
}
/** Makes the pictures for a clip of the dances and says when a beat starts so somebody can put the sounds on it. emotefilm-0 shows the first two and so on and emotefilm-4 shows how a friend looks. */
function* emotefilm() {
  const s = client.s as any, c = client as any, e = c.emotes, part = Number(STORY.split("-")[1]), real = Date.now, dir = "@LOG@".replace(/js.log$/, "shots/"), STEP = 1000 / 30; meadow(); sun(); const eye = world.camera!, base = eye.position, me = new Monke(RIG, [0.55, 0.3, 0.75]); world.monkes.set("me", me); me.at({ pos: [0, 0.97, -0.6], rot: [0, 0, 0, 1] });
  let clock = real(), n = 0, on = false; const begin = clock, there = (name: string) => { try { new File(dir + name + ".png", "r").close(); return true; } catch { return false; } }; Date.now = () => clock; s.haptics = false; s.hud = false; world.priv = true;
  world.onRing = (id, loud) => { if (loud > 0) say(`PLAY ${n} ${id.replace("beat ", "")} ${loud.toFixed(3)}`); }; let friend = () => {};
  const roll = function* (ms: number, film = true) { for (let t = 0; t < ms; t += STEP) { clock += STEP; const a = Math.sin((clock - begin) / 1000 * 0.9) * 0.16; eye.position = add(base, [a, 0, 0]); eye.rotation = lookAlong(sub([0, 0.7, 1.65], [a * 0.9, 1.02, 0])); friend(); yield; yield; if (!film) continue; const name = "f" + String(n++).padStart(3, "0"); say(`SHOT ${name}`); const end = real() + 4000; while (!there(name) && real() < end) yield; yield; } };
  yield* roll(700, false); void on;
  if (part === 4) {
    const p = fake("FAZZY", "6 6 9", "Quest", true, 72, [0.1, 1.02, 2.1]); world.people = [p]; world.turns[p.key] = [0, 1, 0, 0]; const them = new Monke(RIG, [0.25, 0.55, 0.95]); world.monkes.set(p.key, them); s.tags = false; p.client = { version: "3.13", cape: "bread" }; s.capeOthers = true; const t0 = clock;
    friend = () => { const t = Math.min(1, (clock - t0 - 500) / 900), x = 1.1 - 1.0 * Math.max(0, t), y = Math.abs(Math.sin(Math.max(0, t) * Math.PI * 3)) * 0.12; p.at = [x, 1.02 + y, 2.1]; them.at({ pos: [x, 0.97 + y, 2.1], rot: [0, 1, 0, 0] }); };
    yield* roll(1900); for (const [i, id] of ["griddy", "banana", "floss"].entries()) { p.client = { version: "3.13", cape: "bread", dance: { id, n: i } }; p.rev++; say(`NAME ${n} ${id}`); yield* roll(3300); } p.client = { version: "3.13", cape: "bread" }; p.rev++; yield* roll(700);
  } else for (const i of [part * 2, part * 2 + 1]) {
    yield* roll(200); world.thumb = { x: 0, y: 0, down: true }; yield* roll(60); world.thumb = { x: 0, y: 0, down: false }; yield* roll(560); const a = (i / 8) * Math.PI * 2;
    for (const k of [0.3, 0.7, 1]) { world.thumb = { x: Math.sin(a) * k, y: Math.cos(a) * k, down: false }; yield* roll(30); } yield* roll(480); world.thumb = { x: 0, y: 0, down: false }; say(`NAME ${n} ${EMOTES[i].id}`); yield* roll(EMOTES[i].once ? 5200 : 5000);
    if (e.dancing) { world.thumb = { x: 0, y: 0, down: true }; yield* roll(60); world.thumb = { x: 0, y: 0, down: false }; } yield* roll(260);
  }
  Date.now = real; client.stop(); stopped = true; yield;
}
/** What you see when LibPaste starts and the LP on the HUD. With film it makes the pictures for a clip. */
function* intro(film = false) {
  const s = client.s as any, c = client as any, g = c.greeter, real = Date.now, dir = "@LOG@".replace(/js.log$/, "shots/"), STEP = 1000 / 30, there = (n: string) => !!need("UnityEngine.GameObject").fn("Find", ["System.String"])!.call(null, n); meadow(); sun(); s.haptics = true;
  let clock = real(), n = 0; const saw = (name: string) => { try { new File(dir + name + ".png", "r").close(); return true; } catch { return false; } }, first = STORY === "intro-first"; Date.now = () => clock; world.onRing = (id, loud) => { if (loud > 0) say(`PLAY ${n} ${id} ${loud.toFixed(3)}`); };
  const take = function* (name: string) { say(`SHOT ${name}`); const end = real() + 4000; while (!saw(name) && real() < end) yield; yield; }, begin = clock;
  const roll = function* (ms: number, on = film) { for (let t = 0; t < ms - 1; t += STEP) { clock += STEP; const a = (clock - begin) / 1000; world.camera!.rotation = pitch(0.04 + Math.sin(a * 0.8) * 0.01, Math.sin(a * 0.55) * 0.03); yield; yield; if (on) yield* take("f" + String(n++).padStart(3, "0")); } };
  for (let i = 0; i < 400 && !g.busy; i++) yield* roll(STEP, film && i > 30); const t0 = clock; check("it starts", g.busy && there("LibPasteIntro")); let at = 0; const until = function* (ms: number) { yield* roll(ms - at); at = ms; };
  if (film) { yield* until(3300 + 520 + 6500); world.pressed = false; g.intro.skip(clock); yield* roll(720 + 900); s.hud = true; c.save(); yield* roll(3200); }
  else {
    for (const ms of [300, 700, 1000, 1070, 1200, 1450, 1900, 2800, 3600, 4000, 4600, 7000]) { yield* until(ms); yield* take(`t${ms}`); } check("the text is new or a welcome", g.intro.card.title === (first ? "Welcome to LibPaste" : `New in Build Version ${VERSION}`));
    s.hud = true; c.save(); g.intro.skip(clock); yield* roll(330); yield* take("fly"); yield* roll(500); check("it is over", !g.busy && !there("LibPasteIntro") && there("LibPasteLogo")); yield* roll(600);
    // The camera goes close to the HUD while the head stays where it was.
    const h = world.head()!, was = world.head, near = (x: number, z: number) => { world.camera!.position = add(h.pos, rotate(h.rot, [x * 4, 0.512, z * 4])); world.camera!.rotation = h.rot; }; world.head = () => h; world.size = 4;
    for (let i = 0; i < 9; i++) { yield* roll(ROUND / 18); near(-0.03, 0.34); yield; yield* take(`spin${i}`); }
    s.hud = false; c.save(); yield* roll(600); near(0, 0.34); yield; yield* take("alone"); s.theme = "Mint"; c.save(); yield* roll(200); near(0, 0.34); yield; yield* take("mint"); world.head = was; world.size = 1; s.hudLogo = false; c.save(); yield* roll(100); check("off is off", !there("LibPasteLogo"));
    s.hudLogo = true; c.save(); Date.now = real; const costs: string[] = []; for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(c.cost.toFixed(2)); } s.hudLogo = false; c.save(); for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(c.cost.toFixed(2)); } say(`cost with and without the LP ${costs.join(" ")} ms`);
  }
  void t0; Date.now = real; client.stop(); stopped = true; yield; yield; check("nothing is left", !["LibPasteLogo", "LibPasteIntro"].some(there));
}
/** Knives that stick in walls and people and what drips from them and two blades that hit each other. */
function* toss(film = false) {
  const s = client.s as any, c = client as any, k = c.knives, out = () => k.tosses.out as any[], real = Date.now, dir = "@LOG@".replace(/js.log$/, "shots/"), STEP = 1000 / 30, there = (n: string) => !!need("UnityEngine.GameObject").fn("Find", ["System.String"])!.call(null, n); meadow(); sun();
  let clock = real(), n = 0; const saw = (name: string) => { try { new File(dir + name + ".png", "r").close(); return true; } catch { return false; } }; Date.now = () => clock; world.onRing = (id, loud) => { if (loud > 0) say(`PLAY ${n} ${id} ${loud.toFixed(3)}`); };
  const take = function* (name: string) { say(`SHOT ${name}`); const end = real() + 4000; while (!saw(name) && real() < end) yield; yield; };
  // The trunks are solid now and a wall stands on the left.
  for (const [x, z, r] of [[-3.4, 6.5, 0.4], [3.1, 7.2, 0.5], [-1.2, 10, 0.45]]) box([x, 3, z], [r * 1.7, 6, r * 1.7]);
  const plank = new Layer("Plank", -13, 2000), M = new Mesh2D(); solid(plank); for (let i = 0; i < 8; i++) M.rect(-0.7 + i * 0.2, 0, 0.19, 1.5, mix(hex("#7b5a3a"), hex("#9b7650"), (i * 0.37) % 1)); plank.upload(M); plank.tf.position = [-0.95, 0.95, 2.4]; plank.tf.rotation = [0, 0, 0, 1]; plank.visible = true; box([-0.95, 0.95, 2.45], [1.6, 1.5, 0.1]);
  const p = fake("FAZZY", "6 6 9", "Quest", true, 72, [0.62, 1.02, 2.1]); p.client = { version: VERSION, cape: null }; world.people = [p]; world.turns[p.key] = [0, 1, 0, 0]; const them = new Monke(RIG, [0.25, 0.55, 0.95]); world.monkes.set(p.key, them); s.tags = false; s.haptics = false; s.hudLogo = false;
  const stand = (x: number, y = 0, yaw = Math.PI) => { p.at = [x, 1.02 + y, 2.1]; const rot: Quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; world.turns[p.key] = rot; them.at({ pos: [x, 0.97 + y, 2.1], rot }); }; stand(0.62);
  const eye = world.camera!, base = eye.position; let look: V3 = [0, 0.95, 2.2], see: V3 = [0, 0.95, 2.2]; world.showPaws = true; world.pointLeft = { pos: [0, 0, -3], rot: [0, 0, 0, 1] };
  let hand: V3 = [0.17, -0.14, 0.42], swing = 0; world.grip = { grip: 0, trigger: 0 } as any;
  const step = function* (on = film) { clock += STEP; see = add(see, times(sub(look, see), 0.18)); const rot = lookAlong(sub(see, base)); eye.rotation = rot; world.point = { pos: add(base, rotate(rot, add(hand, [-0.04 * swing, 0.1 * Math.sin(swing * Math.PI), 0.24 * swing]))), rot: qmul(rot, pitch(-0.1 + swing * 0.5, -0.7)) }; yield; yield; if (on) yield* take("f" + String(n++).padStart(3, "0")); };
  const roll = function* (ms: number) { for (let t = 0; t < ms - 1; t += STEP) yield* step(); };
  const toss = function* (to: V3, side = -0.11) { look = add(to, [side, -0.03, 0]); yield* roll(500); (world.grip as any).grip = 1; yield* roll(130); for (const v of [-0.25, -0.35, -0.3, 0.05, 0.6, 1]) { swing = v; yield* step(); } (world.grip as any).grip = 0; yield* step(); const flying = out().some(f => f.state === "fly"); for (const v of [0.8, 0.5, 0.25, 0]) { swing = v; yield* step(); } return flying; };
  s.knife = true; s.knifeSkin = 1; s.knifeKind = 0; s.knifeStay = 3; yield* roll(700); check("the knife is there", there("LibPasteKnife"));
  check("it flies", yield* toss([-0.95, 1.05, 2.4])); yield* roll(400); check("it sticks in the wall", out().length === 1 && out()[0].state === "stuck" && Math.abs(out()[0].at[2] - 2.36) < 0.12); if (!film) yield* take("wall");
  s.knifeKind = 2; s.knifeSkin = 0; yield* toss([-0.6, 0.75, 2.4]); yield* roll(300); s.knifeKind = 1; s.knifeSkin = 4; yield* toss([0.2, 0, 1.9]); yield* roll(300); check("and in the floor", out().length === 3 && out()[2].state === "stuck" && out()[2].at[1] < 0.2); if (!film) yield* take("floor");
  s.knifeKind = 0; s.knifeSkin = 2; s.drip = 2; yield* toss([0.62, 0.8, 2.1], 0.09); yield* roll(900); check("and in people", out().length === 4 && out()[3].on?.key === p.key); check("something drips", there("LibPasteDrip") && k.tosses.drips.count > 0); if (!film) yield* take("theme");
  // They walk around with it.
  for (let i = 0; i < 40; i++) { const q = i / 40; stand(0.62 - 0.5 * Math.sin(q * Math.PI), Math.abs(Math.sin(q * Math.PI * 3)) * 0.12, Math.PI + Math.sin(q * Math.PI * 2) * 0.9); look = add(p.at, [0, -0.15, 0]); yield* step(); if (!film && i === 12) yield* take("moves"); } stand(0.62); check("it goes with them", length(sub(out()[3].at, p.at)) < 0.6);
  s.drip = 3; yield* toss([0.62, 1.02, 2.1], 0.07); yield* roll(1100); check("five at once", out().length === 5); if (!film) yield* take("banana"); if (!film) { Date.now = real; const costs: string[] = []; for (let i = 0; i < 4; i++) { yield* wait(520); costs.push(c.cost.toFixed(2)); } say(`cost ${costs.join(" ")} ms with five`); clock = real(); Date.now = () => clock; } s.drip = 1; yield* roll(900); if (!film) yield* take("red");
  (world.grip as any).grip = 1; yield* roll(70); (world.grip as any).grip = 0; yield* roll(130); if (!film) yield* take("back"); check("they come back", out().every(f => f.state === "back")); yield* roll(400); check("all of them", out().length === 0); yield* roll(500);
  // Two blades.
  world.people = [p]; stand(5); p.at = [0.1, 1.05, 1.2]; p.client = { version: VERSION, cape: null, knife: { kind: "bayonet", skin: "gold", side: "right", grip: 0 } }; p.rev++; s.knifeKind = 4; s.knifeSkin = 1; look = [0.05, 0.98, 1.4]; let hits = 0; const was = k.clash.frame.bind(k.clash); k.clash.frame = (a: any, b: any, e: any, on: any) => was(a, b, e, (h: any) => { hits++; on(h); });
  let fix: V3 = [0, 0, 0];
  const cross = function* (d: number) { for (const side of ["left", "right"]) world.grips[`${p.key} ${side}`] = side === "left" ? { pos: [0, 0, -5], rot: [0, 0, 0, 1] } : { pos: add(add(base, [-0.12 - d, -0.1, 0.62]), fix), rot: pitch(-0.5, 0.9) }; hand = [0.13 + d, -0.12, 0.46]; yield* step(); };
  for (let i = 0; i < 12; i++) yield* cross(0.16); { const mid = (h: any) => { const [a, b] = edge(h.kind, h.last.fold); return add(h.spot.at, rotate(h.spot.rot, times(add(a, b), 0.5 * h.spot.big))); }, a = mid(k.held.get("me right")), b = mid(k.held.get(`${p.key} right`)); fix = [0, a[1] - b[1], a[2] - b[2]]; } for (let i = 0; i < 4; i++) yield* cross(0.16); for (let r = 0; r < 3; r++) { for (const d of [0.12, 0.05, -0.02, -0.07]) yield* cross(d); if (!film && r === 1) yield* take("clash"); yield* cross(-0.07); if (!film && r === 1) yield* take("clash2"); for (const d of [0.03, 0.08, 0.13, 0.16, 0.16, 0.16]) yield* cross(d); } check(`they clash (${hits})`, hits >= 3); check("sparks", there("LibPasteSpark")); for (let i = 0; i < 24; i++) yield* cross(0.18); check("sparks are gone", k.clash.count === 0);
  Date.now = real; client.stop(); stopped = true; yield; yield; check("nothing is left", !["LibPasteKnife", "LibPasteDrip", "LibPasteSpark", "LibPasteShine"].some(there));
}
/** Only one picture of a gorilla to look at the light. */
function* monkelight() {
  meadow(); say(`light ${litShader()?.name} ${sun()}`); const me = new Monke(RIG, [0.55, 0.3, 0.75]); me.at({ pos: [0.2, 0.97, 1.7], rot: [0, 0.98, 0, 0.2] }); yield* wait(400); yield* shot("light"); client.stop(); stopped = true; yield;
}
const hiddenOf = (m: Monke) => m.renderers.filter(r => { const f = need("UnityEngine.Renderer").fn("get_forceRenderingOff", 0); return f ? f.call(r) === true : engine("UnityEngine.Renderer::get_forceRenderingOff", "bool", ["pointer"])!(r) !== 0; }).length;
function* capes() {
  const s = client.s as any, c = client as any, m = client.menu as any, ui = client.ui as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, there = (n: string) => !!find.call(null, n), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.16, 0.2, 0.3, 1]);
  // Both ways to open a picture have to end up with the same dots.
  check("pictures work here", hasPictures());
  for (const id of ["bread", "claude", "libpaste"]) {
    const file = fromBase64(PICS[id]); let t = Date.now(); const a = texture(file, () => openPng(file)), ta = Date.now() - t; t = Date.now(); const b = texture(file, () => openPng(file), true), tb = Date.now() - t;
    check(`${id} opens both ways (${ta} and ${tb} ms)`, get(a, "width") === 288 && get(b, "height") === 384);
    const quad = [a, b].map((t, i) => { const l = new Layer("Both", 5, 2950, t), x = i * 0.7 - 0.6; l.upload({ verts: new Float32Array([x, -0.4, 1, x + 0.6, -0.4, 1, x, 0.4, 1, x + 0.6, 0.4, 1]), colors: new Float32Array(16).fill(1), uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), tris: new Int32Array([0, 1, 2, 2, 1, 3]), count: 4, indices: 6 }); l.visible = true; return l; });
    yield* shot(`both-${id}`); for (const l of quad) l.destroy(); dropTexture(a); dropTexture(b);
  }
  // Dummies that you see from behind.
  world.people = world.people.slice(0, 3); const spots: V3[] = [[-0.75, 0.1, 1.7], [0, 0.1, 1.9], [0.75, 0.1, 1.7]], ids = ["claude", "bread", "libpaste"], dolls = world.people.map((p, i) => {
    p.at = spots[i]; p.client = { version: "2.7", cape: ids[i] }; p.rev++; const l = new Layer("Doll", -5, 2900), M = new Mesh2D(), dark = mix(p.color, [0, 0, 0, 1], 0.5);
    M.clear(); for (const x of [-0.2, 0.2]) M.round(x, -0.28, 0.1, 0.55, 0.05, dark); M.round(0, -0.25, 0.36, 0.5, 0.16, dark); M.round(0, 0.05, 0.28, 0.28, 0.13, mix(p.color, [0, 0, 0, 1], 0.2)); l.upload(M); l.visible = true; return l; });
  let how = (_i: number, _t: number): [V3, number] => [[0, 0, 0], 0]; const t0 = Date.now(), dolling = () => { const t = (Date.now() - t0) / 1000; world.people.forEach((p, i) => { const [d, yaw] = how(i, t); p.at = add(spots[i], d); world.turns[p.key] = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; dolls[i].tf.position = p.at; dolls[i].tf.rotation = world.turns[p.key]; }); };
  const go = function* (ms: number) { for (const end = Date.now() + ms; Date.now() < end;) { dolling(); yield; } }, pic = function* (name: string, ms = 1200) { yield* go(ms); say(`SHOT ${name}`); yield* go(450); };
  s.motion = false; s.tags = s.tagClient = true; c.look++; yield* pic("capes", 2500); check(`three capes (${c.capes.worn.size})`, c.capes.worn.size === 3 && there("LibPasteCape"));
  how = (_i, t) => [[0, 0, Math.sin(t * 2) * 0.35], 0]; yield* pic("sway", 1500); how = (i, t) => [[0, Math.abs(Math.sin(t * 5 + i)) * 0.15, 0], Math.sin(t * 2.4 + i * 2) * 0.9]; yield* pic("turn", 1500); how = i => [[0, 0, 0], [0.6, 1.5, 2.6][i]]; yield* pic("sides", 1500); how = () => [[0, 0, 0], 0];
  const costs: string[] = [], cost = function* (what: string) { costs.length = 0; for (let i = 0; i < 4; i++) { yield* go(520); costs.push(c.cost.toFixed(2)); } say(`${what} cost ${costs.join(" ")} ms at ${ui.fps} fps`); }; yield* cost("three capes"); s.capeOthers = false; yield* cost("without them"); check("they are gone", !there("LibPasteCape")); s.capeOthers = true; s.tags = false;
  // Your own cape and a mirror look at it.
  world.people = []; for (const d of dolls) d.visible = false; s.cape = true; s.capeId = "bread"; world.mine = { pos: [0, 0.2, 1.4], rot: [0, 0, 0, 1], size: 1 }; yield* wait(700); yield* shot("mine"); world.mine = { pos: [0, 0.2, 1.4], rot: [0, 1, 0, 0], size: 1 }; yield* wait(700); yield* shot("inside"); world.mine = null; c.capes.show(Date.now()); yield* wait(500); yield* shot("show");
  world.pressed = true; yield* wait(400); world.tip = at(60, 60, -0.03); ui.open("Cosmetics"); c.capes.show(Date.now()); yield* wait(500); yield* shot("tab"); s.capeSize = 2; s.cape = false; c.capes.until = 0;
  // The back of the menu.
  const z = rotate(m.rot, [0, 0, 1]), keep = eye.position; eye.position = add(m.pos, z.map(v => v * 0.55) as V3); eye.rotation = lookAlong(z.map(v => -v) as V3); yield* wait(200); check("only the back", m.layers.plate.visible && !m.layers.fill.visible); yield* shot("back"); eye.position = keep; eye.rotation = [0, 0, 0, 1]; world.pressed = false; yield* wait(500);
  // A docked menu that you touch.
  s.dock = true; world.pressed = true; yield* wait(100); world.pressed = false; world.tipLeft = [-0.5, -0.6, 0.2]; world.tip = [0.5, -0.6, 0.2]; world.point = world.pointLeft = { pos: [0.24, -0.3, 0.35], rot: lookAlong([0, -1, 0.1]) }; yield* wait(700);
  const touch = function* (id: string, side: Side) { const h = ui.hits.find((h: any) => h.id === id); if (!h) throw new Error(`no button ${id} on ${ui.page}`); for (const d of [-0.12, -0.08, -0.05, -0.03, -0.01, 0.005, -0.02, -0.05]) { const p = add(m.pos, rotate(m.rot, [h.x * 0.0009 * m.grow, h.y * 0.0009 * m.grow, d])); if (side === "left") world.tipLeft = p; else world.tip = p; yield; yield; } yield* wait(200); };
  yield* touch("page:Cosmetics", "right"); check(`touching a docked menu works (${ui.page})`, ui.page === "Cosmetics"); yield* touch("item:cape.claude", "left"); check("with both hands", s.cape && s.capeId === "claude"); yield* shot("docktouch"); yield* wait(1500); yield* shot("dockcape"); eye.position = [0, 0, 2]; eye.rotation = lookAlong([0, 0, -1]); s.cape = false; yield* wait(200); yield* shot("dockback"); eye.position = [0, 0, 0]; eye.rotation = [0, 0, 0, 1];
  world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(500); s.dock = false; check("closed", !client.menu.visible);
  // The HUD in front of a wall.
  for (const k of ["hud", "hudFps", "hudClock", "hudPing", "hudMods", "speedGraph", "fpsGraph"]) s[k] = true; yield* wait(700); yield* shot("hudfree"); const l = new Layer("Brick", -10, 2000), M = need("UnityEngine.Material"), mat = M.alloc(); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored")); const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0); call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat);
  const w = new Mesh2D(); w.rect(0, 0, 3, 3, hex("#5a4636")); for (let y = -7; y < 8; y++) w.rect(0, y * 0.2, 3, 0.01, hex("#3a2c22")); l.upload(w); l.tf.position = [0, 0, 0.42]; l.visible = true; box([0, 0, 0.43], [3, 3, 0.02]); yield* wait(900); check(`the HUD comes closer (${c.hudFar.toFixed(2)} m)`, c.hudFar < 0.39 && c.hudFar > 0.3); yield* shot("hudwall"); yield* cost("HUD at a wall");
  client.stop(); stopped = true; yield; yield; check("nothing is left", !["LibPasteCape", "LibPasteBack", "LibPasteHud"].some(there)); void dot;
}
/** Boops and the magic 8 ball. */
function* fun() {
  const s = client.s as any, f = (client as any).fun, there = (n: string) => !!need("UnityEngine.GameObject").fn("Find", ["System.String"])!.call(null, n);
  s.boop = s.ball8 = true; const p = world.people[0]; p.at = [0.15, 0, 1]; world.turns[p.key] = [0, 1, 0, 0]; yield* wait(700);
  world.tip = world.nose(p.key)!.pos; yield* wait(350); check("a boop", f.boops.length === 1 && there("LibPasteBoop")); say("SHOT boop"); yield* wait(1600); check("it goes away and only counts once", !f.boops.length && !there("LibPasteBoop")); world.tip = [0.4, -0.5, 0.3]; p.at = [1.5, 0, 3];
  world.gripLeft.grip = 1; const from = world.handPos = [-0.05, -0.12, 0.5] as V3; yield* wait(500); yield* shot("ball");
  const end = Date.now() + 1200; while (Date.now() < end) { world.handPos = add(from, [0, Math.sin(Date.now() / 1000 * 22) * 0.07, 0]); yield; } check("it feels the shake", f.shaking); world.handPos = from; yield* wait(900); check(`an answer (${f.answer})`, f.answer >= 0); yield* shot("answer");
  world.gripLeft.grip = 0; yield* wait(100); check("letting go hides it", !there("LibPasteBall")); client.stop(); stopped = true; yield; yield; check("nothing is left", !there("LibPasteBall") && !there("LibPasteBoop"));
}
/** Every skin as you see it in the headset. */
function* skins() {
  const s = client.s as any, m = client.menu as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; call(find.call(null, "Wall"), "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.045, 0.04, 0.1, 1]);
  s.dock = s.fxStars = s.fxButterflies = s.fxPet = true; world.point = world.pointLeft = { pos: [0.24, -0.3, 0.35], rot: lookAlong([0, -1, 0.1]) }; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(500); client.ui.press("tab:Visuals"); void m;
  for (let i = 0; i < 9; i++) { s.skin = i; client.ui.dirty = true; yield* wait(400); const cost = (client as any).cost.toFixed(2); yield* shot(`skin${i}`); say(`skin ${i} cost ${cost} ms`); }
}
/** Memory with everything on. */
function* crazy() {
  for (const f of FX) (client.s as any)[f] = true;
  // The checker has to fit in on top of all that.
  client.s.gun = true; world.grip = { grip: 1, trigger: 1 }; world.point = { pos: [0.24, -0.22, 0.45], rot: lookAlong([0.86, 0.22, 2.75]) };
  const seen: number[][] = [], costs: string[] = []; yield* wait(4000);
  const fx = (client as any).fx, layer = fx.layer, real = layer.uploadRaw.bind(layer); let up = 0, n = 0;
  layer.uploadRaw = (m: any) => { const t = Date.now(); real(m); up += Date.now() - t; n++; };
  yield* wait(4000); delete layer.uploadRaw; say(`upload takes ${(up / n).toFixed(2)} ms of ${(client as any).cost.toFixed(2)} ms with ${fx.engine.output[0]} points at quality ${fx.quality.toFixed(2)}`);
  for (let i = 0; i < 8; i++) { Il2Cpp.gc.collect(2); gc(); yield* wait(150); gc(); seen.push(memory()); yield* wait(4000); costs.push((client as any).cost.toFixed(1)); }
  say(`crazy memory ${seen.map(row).join("  ")} cost ${costs.join(" ")} at ${client.ui.fps} fps`);
}
/** Whole process and then Frida with the script and then the managed heap. All in MB. */
const memory = () => [Number(File.readAllText("/proc/self/statm").split(" ")[1]) * 4 / 1024, Frida.heapSize / 1048576, Number(Il2Cpp.gc.usedHeapSize) / 1048576];
const row = (m: number[]) => m.map(v => v.toFixed(1)).join("/");
/** Every frame of the animations with a clock that only moves after the picture was taken. */
function* film(docked: boolean) {
  const s = client.s as any, m = client.menu as any, ui = client.ui as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; call(find.call(null, "Wall"), "SetActive", false);
  const cam = list(need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0]; set(cam, "backgroundColor", [0.045, 0.04, 0.1, 1]);
  const real = Date.now, dir = "@LOG@".replace(/js.log$/, "shots/"); let clock = real(), n = 0; Date.now = () => clock;
  const there = (name: string) => { try { new File(dir + name + ".png", "r").close(); return true; } catch { return false; } };
  const roll = function* (ms: number, each?: (t: number) => void) { for (let t = 0; t < ms; t += STEP) { clock += STEP; each?.(Math.min(1, (t + STEP) / ms)); yield; yield; const name = "f" + String(n++).padStart(3, "0"); say(`SHOT ${name}`); const end = real() + 4000; while (!there(name) && real() < end) yield; yield; } }, STEP = 1000 / 30;
  Object.defineProperty(ui, "fps", { get: () => 72, set() {} }); s.fxStars = s.fxAurora = true; s.dock = docked; s.toggleOpen = !docked; const tap = function* () { world.pressed = true; yield* roll(40); world.pressed = false; };
  if (docked) world.point = world.pointLeft = { pos: [0.24, -0.3, 0.35], rot: lookAlong([0, -1, 0.1]) }; yield* roll(60); yield* tap(); yield* roll(docked ? 700 : 500);
  if (docked) {
    const R: V3 = [0.24, -0.3, 0.35], base = () => 0.0009 * m.grow; let from: number[] | null = null;
    const click = function* (id: string) {
      const h = ui.hits.find((h: any) => h.id === id), to = [h.x + (id.startsWith("item:") ? -h.w * 0.1 : h.w * 0.2), h.y - h.h * 0.15], a = from ?? [300, -260];
      yield* roll(330, t => { const e = t * t * (3 - 2 * t), p = [0, 1].map(i => a[i] + (to[i] - a[i]) * e); world.point = { pos: R, rot: lookAlong(sub(add(m.pos, rotate(m.rot, [p[0] * base(), p[1] * base(), 0])), R)) }; }); from = to;
      world.grip.trigger = 1; yield* roll(70); world.grip.trigger = 0; yield* roll(330);
    };
    yield* click("tab:Visuals"); yield* click("item:fx.butterflies"); yield* click("next"); yield* click("tab:Settings"); yield* roll(200);
  } else {
    const press = function* (id: string) { const h = spotOf(id); for (const z of [-0.06, -0.04, -0.02, -0.005, 0.004, -0.02, -0.05]) yield* roll(30, () => { world.tip = at(h.x, h.y, z); }); yield* roll(380); };
    yield* press("item:group.Visuals"); yield* press("item:page.Visuals"); yield* press("item:fx.butterflies"); yield* press("next"); yield* press("home");
  }
  yield* tap(); yield* roll(420); check("closed again", !client.menu.visible); Date.now = real;
}

/** What the game does on its own while the menu does nothing. */
function* skies() {
  const s = client.s as any, c = client as any, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, cost = function* (what: string) { const seen: string[] = []; for (let i = 0; i < 3; i++) { yield* wait(520); seen.push(c.cost.toFixed(2)); } say(`${what} cost ${seen.join(" ")} ms at ${client.ui.fps} fps`); };
  // Sounds that the game never had.
  if (!world.speaker.has) say("no way to make sounds in this engine"); else for (const p of PACKS) for (const n of ["press", "on", "off"] as const) check(`${p} ${n}`, world.speaker.play(p, n)); yield* wait(200);
  if (cls("TMPro.TMP_Text")) {
    const go = need("UnityEngine.GameObject").alloc(); need("UnityEngine.GameObject").fn(".ctor", ["System.String"])!.call(go, "motdBodyText"); const tmp = need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"])!.call(go, (cls("TMPro.TextMeshPro") ?? need("TMPro.TextMeshProUGUI")).typeObject); set(tmp, "text", "OLD");
    s.boards = true; s.boardText = "HELLO MONKE"; yield* wait(1300); check(`board says ${get(tmp, "text")}`, get(tmp, "text") === "HELLO MONKE" && world.boardCount() === 1); set(tmp, "text", "NEW"); yield* wait(1300); check("again", get(tmp, "text") === "HELLO MONKE"); s.boards = false; yield* wait(100); check("and back", get(tmp, "text") === "NEW");
  } else say("no text class in this engine");
  yield* shot("plain"); yield* cost("nothing");
  for (const k of SKIES) {
    s.sky = true; s.skyId = k.id; yield* wait(2600); check(`${k.id} is there`, client.skies.ready && world.noSky); yield* shot(`sky-${k.id}`); if (k.id === "meteors") for (let i = 0; i < 3; i++) { yield* wait(900); yield* shot(`meteor${i}`); } else { yield* wait(k.step * 500); yield* shot(`sky-${k.id}-later`); }
    yield* cost(k.id);
  }
  s.skyId = "nebula"; s.mapLight = true; for (const [i, name] of ["theme", "rainbow", "purple"].entries()) { s.lightColor = i; s.lightPower = i === 0 ? 1 : 2; yield* wait(2200); yield* shot(`light-${name}`); } yield* cost("sky and light");
  box([1.5, 0, 12], [2, 6, 1]); box([-3, 0, 25], [4, 12, 1]); yield* wait(200); yield* shot("light-map"); s.sky = false; yield* wait(200); check("sky comes back", !world.noSky && !find.call(null, "LibPasteSky")); s.lightColor = 0; yield* wait(300); yield* shot("light-alone"); s.lightWay = 1; yield* wait(300); check("game lights", !!world.lamp); s.mapLight = false; yield* wait(200); check("given back", world.lamp === null);
  s.tags = true; s.tagLucky = true; s.tagSize = 2; yield* wait(1300); yield* shot("emoji"); s.tags = false; for (const [d, p] of [[false, "Skies"], [true, "Skies"], [true, "Map Light"], [false, "Emojis"]] as [boolean, string][]) { s.dock = d; world.pressed = true; yield* wait(900); if (d) world.pressed = false; client.ui.open(p); yield* wait(400); yield* shot(`page-${d ? "wide" : "small"}-${p.replace(" ", "")}`); if (!d) world.pressed = false; else { yield* wait(100); client.menu.shut(); } yield* wait(700); }
}
/** Solid boxes that you can see and bump into. */
function builder() {
  const M = need("UnityEngine.Material"), solid = need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored"), mat = M.alloc(); pin(mat); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, solid); const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0);
  const C = need("UnityEngine.BoxCollider").typeObject, add_ = need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"])!;
  return (pos: V3, size: V3, color: string, turn: Quat = [0, 0, 0, 1]) => {
    const l = new Layer("Solid", -100, 2000), verts: number[] = [], colors: number[] = [], tris: number[] = [], c = hex(color);
    for (const [a, light] of [[0, 0.8], [1, 1], [2, 0.62]] as const) for (const s of [-0.5, 0.5]) { const n = verts.length / 3; for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { const p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; verts.push(...p); colors.push(c[0] * light, c[1] * light, c[2] * light, 1); } tris.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    l.upload({ verts: new Float32Array(verts), colors: new Float32Array(colors), tris: new Int32Array(tris), count: 24, indices: 36 }); call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat);
    add_.call(l.go, C); l.tf.position = pos; l.tf.rotation = turn; call(l.tf.obj, "set_localScale", size); l.visible = true; return l;
  };
}
/** The whole map as dots. */
function* lidar() {
  const s = client.s as any, eye = world.camera!, put = builder(), L = (client as any).lidar, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, there = (n: string) => !!find.call(null, n), roll = (() => { let x = 5; return () => (x = (x * 48271) % 2147483647) / 2147483647; })();
  for (const n of ["Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  put([0, -2.4, 10], [90, 1, 90], "#5b8c3e"); for (let i = 0; i < 26; i++) { const x = (roll() - 0.5) * 34, z = 2 + roll() * 34; if (Math.hypot(x, z) < 2.5) continue; const w = 0.7 + roll() * 0.9, tilt = (roll() - 0.5) * 0.12; put([x, 2.5, z], [w, 10, w], "#7a5232", [0, Math.sin(roll()), tilt, 1].map((v, _, a) => v / Math.hypot(...a)) as Quat); for (let b = 0; b < 3; b++) put([x + (roll() - 0.5) * 2, 1.5 + b * 1.7, z], [3.4, 0.22, 0.3], "#6b4a2c", lookAlong([roll() - 0.5, (roll() - 0.5) * 0.4, roll() - 0.5])); }
  put([-7, -0.6, 7], [4, 2.6, 5], "#8a8f98"); put([-7, 1.1, 7], [4.8, 0.3, 5.8], "#9a5a4a"); put([6, -0.9, 9], [3, 2, 3], "#8a8f98", lookAlong([0.6, 0, 1])); put([0, 3, 44], [70, 14, 1], "#6f7f9a"); for (let k = 0; k < 6; k++) put([2.2 + k * 0.5, -1.75 + k * 0.22, 4.4], [0.5, 0.22 + k * 0.44, 1.6], "#8a8f98");
  world.priv = true; world.people[4].at = [-9.5, -0.6, 9.4]; yield* wait(600); yield* shot("before");
  check("the game can do it", world.real.can("lidar")); s.lidar = true; lap(); yield* wait(500); say("SHOT start"); yield* wait(800); say("SHOT sweep1"); yield* wait(700); say("SHOT sweep2"); yield* wait(1500); say(`first scan ${lap()} rays ${L.engine.output[4]} dots ${L.count}`); check("dots everywhere", L.count > 2500, ); yield* wait(2500); say(`auto ${lap()} rays ${L.engine.output[4]} dots ${L.count}`); yield* shot("auto"); check("all of it is there", there("LibPasteDark") && there("LibPasteDots") && there("LibPasteScan"));
  { const cg = new NativeFunction(Module.getGlobalExportByName("clock_gettime"), "int", ["int", "pointer"], { scheduling: "exclusive" }), ts = Memory.alloc(16), tv = new BigInt64Array(ArrayBuffer.wrap(ts, 16)), us = () => { cg(1, ts); return Number(tv[0]) * 1e6 + Number(tv[1]) / 1e3; }, mid = (f: () => void) => { const a: number[] = []; for (let i = 0; i < 41; i++) { const t = us(); f(); a.push(us() - t); } return a.sort((x, y) => x - y)[20]; };
    const e = L.engine, I = e.input as Float32Array, keep = I.slice(); const none = () => { for (const n of [20, 21, 22, 23, 24]) I[n] = 0; I[32] = I[39] = 0; }; none(); const base = mid(() => e.scan()); I[20] = 100; const rays = mid(() => e.scan()); none(); I[21] = 100; const front = mid(() => e.scan()); I.set(keep); say(`C part: 100 rays ${(rays - base).toFixed(0)} us in front ${(front - base).toFixed(0)} us one piece ${mid(() => e.draw(0)).toFixed(0)} us live ${mid(() => e.live()).toFixed(0)} us stream ${mid(() => L.pieces[0].stream(e.verts, e.colors)).toFixed(0)} us`); yield; }
  // Walking around.
  for (const end = Date.now() + 2500, from = Date.now(); Date.now() < end;) { const t = (Date.now() - from) / 2500; eye.position = [t * 2, 0, t * 3]; eye.rotation = lookAlong([Math.sin(t * 1.4) * 0.6, 0.02, 1]); yield; } say(`walking ${lap()} rays ${L.engine.output[4]} dots ${L.count}`); yield* shot("walk"); eye.rotation = lookAlong([0.2, 0.5, 1]); yield* wait(700); yield* shot("up"); eye.position = [0, 0, 0]; eye.rotation = [0, 0, 0, 1];
  // Nobody behind a wall and nobody that you cannot see.
  const D = L.engine.keep[2].view as Float32Array, seen = (at: V3) => { let n = 0; for (let i = 39936; i < 39936 + 500; i++) if (D[i * 8 + 3] > 0 && length(sub([D[i * 8], D[i * 8 + 1], D[i * 8 + 2]], at)) < 1) n++; return n; }; yield* wait(900); const counts = world.people.map(p => `${p.name} ${seen(p.at)}`); check(`players in front of you get dots (${counts.join()})`, seen(world.people[0].at) > 20 && seen(world.people[4].at) === 0);
  for (const [i, name] of ["theme", "height", "white"].entries()) { s.lidarColor = i + 1; L.sweep(Date.now()); yield* wait(3400); yield* shot(`color-${name}`); } s.lidarColor = 0;
  // Only what you spray yourself.
  s.lidarAuto = false; L.clear(); yield* wait(500); yield* shot("black"); world.point = { pos: [0.24, -0.22, 0.45], rot: lookAlong([0.25, -0.12, 1]) }; world.pointLeft = { pos: [-0.24, -0.22, 0.45], rot: lookAlong([-0.6, 0.05, 1]) }; world.grip = { grip: 0, trigger: 1 }; lap(); yield* wait(900); yield* shot("spray"); for (const end = Date.now() + 1600, from = Date.now(); Date.now() < end;) { const t = (Date.now() - from) / 1600; world.point = { pos: [0.24, -0.22, 0.45], rot: lookAlong([0.25 - t * 0.8, -0.12 + Math.sin(t * 9) * 0.25, 1]) }; yield; } yield* shot("spray2"); say(`spray ${lap()} rays ${L.engine.output[4]} dots ${L.count}`); world.grip = { grip: 0, trigger: 0 };
  // The menu has to stay on top of it.
  world.pressed = true; yield* wait(700); client.ui.open("Lidar"); yield* wait(400); yield* shot("page"); s.lidarAuto = true; s.lidarDots = 2; yield* wait(400); L.sweep(Date.now()); yield* wait(4500); lap(); yield* wait(1500); say(`40000 dots ${lap()} dots ${L.count}`); world.pressed = false; yield* wait(500); yield* shot("many");
  world.priv = false; yield* wait(400); check("nothing in public rooms", !there("LibPasteDark") && !there("LibPasteDots") && !L.on); world.priv = true; yield* wait(400); check("back in private ones", there("LibPasteDark")); s.lidar = false; yield* wait(200); check("off takes it all away", !["LibPasteDark", "LibPasteDots", "LibPasteScan"].some(there)); lap(); yield* wait(1000); say(`off ${lap()}`);
}
/** The song on your wrist with a simple arm in front of the face. */
function* wrist() {
  const s = client.s as any, W = client.wrist as any, M = client.music as any, put = builder(), find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!, there = (n: string) => !!find.call(null, n);
  for (const n of ["Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  // This camera shows nothing closer than 30 cm so you are twice as big here.
  const Z = world.size = 2;
  put([0, -2.4, 10], [90, 1, 90], "#5b8c3e"); put([-3, 1.5, 8], [0.9, 9, 0.9], "#7a5232"); put([4, 1.5, 11], [1.2, 9, 1.2], "#7a5232");
  const files: Uint8Array[] = ["cover0.png", "cover1.png"].map(f => new Uint8Array(File.readAllBytes(`@SOUNDS@/${f}`))), play = (title: string, artist: string, more: any = {}) => { M.song = { title, artist, app: "Spotify", playing: true, place: 73000, ...more }; M.readAt = Date.now(); M.length = more.length ?? 215000; M.cover = more.cover === undefined ? { file: files[0] } : more.cover === null ? null : { file: files[more.cover] }; };
  let orders: string[] = []; M.frame = () => {}; M.helper = true; const real = M.press.bind(M); M.press = (o: string, now: number) => { orders.push(o); return real(o, now); }; M.files = { read: () => undefined, write: () => {} };
  Object.assign(s, { music: true, hud: false, musicHud: false }); world.people = [];
  // The left arm comes up like you check the time.
  const down: Pose = { pos: [-0.3 * Z, -0.6 * Z, 0.1 * Z], rot: [0, 0, 0, 1] }, at: V3 = [-0.03 * Z, -0.1 * Z, 0.36 * Z], d = sub(at, [0, 0, 0]), n = length(d), up: Pose = { pos: at, rot: ribbon(times(d, 1 / n), [0, 1, 0]) }, eye = world.camera!;
  world.pointLeft = down; play("Banana Drip", "DJ Monke"); yield* wait(500); lap(); yield* wait(1500); say(`not open ${lap()}`); check("nothing while the arm hangs", !W.visible && !there("LibPasteWatch"));
  const raise = function* (to: Pose, ms: number) { const from = world.pointLeft!; for (const begin = Date.now(); Date.now() - begin < ms;) { const k = (Date.now() - begin) / ms, e = k * k * (3 - 2 * k); world.pointLeft = { pos: add(from.pos, times(sub(to.pos, from.pos), e)), rot: toward(from.rot, to.rot, e) }; yield; } world.pointLeft = to; };
  const arm = (() => { const l = new Layer("Arm", 900, 2000), m = new Mesh2D(); m.round(0, 0, 0.075, 0.36, 0.03, hex("#ff4fa0")); m.round(0, 0, 0.05, 0.33, 0.02, hex("#ff7cbc")); l.upload(m); l.tf.scale = Z; l.tf.position = add(at, [-0.13 * Z, -0.05 * Z, 0.05 * Z]); l.tf.rotation = qmul(lookAlong(d), [0, 0, 0.62, 0.78]); return l; })();
  yield* raise(up, 380); arm.visible = true; const begin = Date.now(); while (!W.visible && Date.now() - begin < 2000) yield; say(`opened ${Date.now() - begin} ms after the arm stopped`); check("opens", W.visible); yield* wait(500); check("with its picture", there("LibPasteWatch") && there("LibPasteWatchCover") && there("LibPasteWatchText")); eye.rotation = lookAlong(times(d, 1)); yield* wait(300); yield* shot("song"); lap(); yield* wait(2000); say(`open and still ${lap()}`);
  play("This is a really long name of a song that never ends (Remix)", "Someone with a very long name feat. Another Monke", { cover: 1 }); yield* wait(1200); yield* shot("long-0"); yield* wait(1500); yield* shot("long-1"); lap(); yield* wait(2000); say(`open and moving ${lap()}`); { const cg = new NativeFunction(Module.getGlobalExportByName("clock_gettime"), "int", ["int", "pointer"], { scheduling: "exclusive" }), ts = Memory.alloc(16), tv = new BigInt64Array(ArrayBuffer.wrap(ts, 16)), us = () => { cg(1, ts); return Number(tv[0]) * 1e6 + Number(tv[1]) / 1e3; }, mid = (f: () => void) => { const a: number[] = []; for (let i = 0; i < 31; i++) { const t = us(); f(); a.push(us() - t); } return a.sort((x, y) => x - y)[15]; }; say(`a frame with new text ${mid(() => { W.textAt = 0; W.frame(Date.now(), false); }).toFixed(0)} us without ${mid(() => { W.textAt = 1e15; W.frame(Date.now(), false); }).toFixed(0)} us`); W.textAt = 0; yield; }
  // The other finger.
  const go = (x: number, y: number, z: number) => { const k = [0.00046, 0.00053, 0.00061][s.size] * Z; world.tip = add(W.pos, rotate(W.rot, [x * k, y * k, z * Z])); }; play("Banana Drip", "DJ Monke"); yield* wait(300); for (const [x, name] of [[98, "next"], [-98, "previous"], [0, "play-pause"]] as const) { orders = []; for (const z of [-0.07, -0.05, -0.03, -0.015, 0, 0.004]) { go(x, -54, z); yield; yield; } if (x === 98) { yield* wait(60); say("SHOT press"); yield* wait(200); } for (const z of [-0.01, -0.03, -0.06]) { go(x, -54, z); yield; yield; } yield* wait(250); check(`button ${name}`, orders.join() === name); } check("paused", !M.song.playing); yield* shot("paused"); world.tip = [0.6, -1, 0.6]; yield* wait(400);
  play("Широкая Река", "Группа Цветы", { cover: null }); yield* wait(500); yield* shot("no-picture"); play("Radio", "", { cover: null, place: undefined, length: 0 }); M.song.app = "Browser"; yield* wait(500); yield* shot("radio"); M.song = null; M.cover = null; yield* wait(500); yield* shot("clock"); M.helper = false; yield* wait(700); yield* shot("waiting"); M.helper = true;
  for (let i = 0; i < SKINS.length; i++) { s.skin = i; s.theme = ["LibPaste", "Mint", "Sunset", "Ocean", "Snow", "Gold", "Cherry", "Toxic", "Candy", "RGB"][i % 10]; play(i % 2 ? "This is a really long name of a song that never ends" : "Banana Drip", "DJ Monke", { cover: i % 3 === 2 ? null : i % 2 }); yield* wait(600); yield* shot(`skin-${i}`); } s.skin = 0; s.theme = "LibPaste";
  // Looking away.
  play("Banana Drip", "DJ Monke"); eye.rotation = lookAlong([0.9, 0.1, 1]); const gone = Date.now(); while (W.visible && Date.now() - gone < 2000) yield; say(`closed after ${Date.now() - gone} ms`); check("closes", !W.visible); yield* wait(300); eye.rotation = lookAlong(d); yield* wait(700); check("opens again", W.visible); lap(); for (let i = 0; i < 40; i++) { M.cover = { file: files[i % 2].slice() }; yield* wait(40); } say(`40 songs ${lap()}`);
  world.pressed = true; yield* wait(700); check("the hand menu is alone", !W.visible); world.pressed = false; yield* wait(700); check("and then it is back", W.visible); s.music = false; yield* wait(200); check("off takes it away", !["LibPasteWatch", "LibPasteWatchSide", "LibPasteWatchText", "LibPasteWatchCover", "LibPasteWatchDot"].some(there)); arm.destroy(); world.size = 1; lap(); yield* wait(1000); say(`off ${lap()}`);
}
/** The sky made out of squares from every side and at every time of the day. */
function* blocks() {
  const s = client.s as any, eye = world.camera!, find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; world.people = []; s.sky = true; s.skyId = "blocks";
  const look = (x: number, y: number, z: number) => { eye.rotation = lookAlong([x, y, z]); };
  look(1, 0.25, 0.2); s.skyTime = 1; yield* wait(1200); check("it is there", client.skies.ready && world.noSky && !!find.call(null, "LibPasteHills")); lap(); yield* wait(2000); say(`day ${lap()}`);
  yield* shot("day-front"); look(0.2, 0.06, 1); yield* shot("day-side"); look(0.45, 1, 0.1); yield* shot("day-up"); look(-1, 0.05, 0.3); yield* shot("day-back"); look(0.6, -0.5, 1); yield* shot("day-down");
  s.skyTime = 2; look(-1, 0.12, 0.05); yield* wait(400); yield* shot("sunset-sun"); look(-0.4, 0.12, 1); yield* shot("sunset-side"); look(1, 0.12, 0.1); yield* shot("sunset-back");
  s.skyTime = 3; look(-1, 0.4, 0.25); yield* wait(400); yield* shot("night-a"); look(1, 0.75, -0.35); yield* shot("night-moon"); look(0.1, 0.1, 1); yield* shot("night-side");
  // A whole day in a few seconds.
  s.skyTime = 0; const b = (client.skies as any).now.blocks; lap(); look(0.2, 0.3, 1); const real = b.started; for (let i = 0; i < 24; i++) { b.started = real - i * 15000; b.paintAt = 0; yield* wait(160); } say(`cycle ${lap()}`);
  for (let i = 0; i < 40; i++) { b.drift = 0.0499; yield* wait(60); } say(`clouds that move on ${lap()} shift ${b.shift}`);
  world.pressed = true; yield* wait(700); client.ui.open("Skies"); yield* wait(300); check("a time button", client.ui.list().some(x => x.id === "sky.time")); yield* shot("page"); world.pressed = false; yield* wait(500);
  s.sky = false; yield* wait(200); check("all of it is gone", ["LibPasteSky", "LibPasteStars", "LibPasteSun", "LibPasteClouds", "LibPasteHills"].every(n => !find.call(null, n)) && !world.noSky);
}
/** A small solid map that gets drawn before everything else like a real one. */
function* maplight() {
  const s = client.s as any, M = need("UnityEngine.Material"), solid = need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored"), find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!;
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const mat = M.alloc(); pin(mat); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, solid); const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0);
  const wood = hex("#7a5232"), grass = hex("#5b8c3e"), stone = hex("#8a8f98");
  const quad = (a: V3, b: V3, c: V3, d: V3, color: Rgba) => { const l = new Layer("Solid", -100, 2000); l.upload({ verts: new Float32Array([...a, ...b, ...c, ...d]), colors: new Float32Array([...color, ...color, ...color, ...color]), tris: new Int32Array([0, 1, 2, 0, 2, 3]), count: 4, indices: 6 }); call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat); l.visible = true; };
  for (let z = 0; z < 60; z += 2) for (let x = -20; x < 20; x += 2) quad([x, -1.4, z], [x + 2, -1.4, z], [x + 2, -1.4, z + 2], [x, -1.4, z + 2], mix(grass, [0, 0, 0, 1], ((x / 2 + z / 2) & 1) * 0.12));
  for (const [x, z, w] of [[-1, 3, 0.4], [1.6, 5, 0.6], [-3, 9, 0.8], [3.5, 13, 1], [-6, 20, 1.4], [0.5, 26, 1.6], [9, 34, 2]]) { quad([x, -1.4, z], [x + w, -1.4, z], [x + w, 9, z], [x, 9, z], mix(wood, [0, 0, 0, 1], z / 90)); quad([x - w, 2.2 + z * 0.12, z - 0.1], [x + w * 2, 2.2 + z * 0.12, z - 0.1], [x + w * 2, 3.4 + z * 0.2, z - 0.1], [x - w, 3.4 + z * 0.2, z - 0.1], mix(grass, [0, 0, 0, 1], 0.2)); }
  quad([-20, -1.4, 50], [20, -1.4, 50], [20, 6, 50], [-20, 6, 50], stone);
  s.sky = true; s.skyId = "nebula"; yield* wait(2600); yield* shot("map-0"); s.mapLight = true;
  for (const [i, [color, power]] of [[0, 1], [0, 2], [2, 2], [5, 1], [7, 0]].entries()) { s.lightColor = color; s.lightPower = power; yield* wait(700); yield* shot(`map-${i + 1}`); }
  s.sky = false; s.lightColor = 0; s.lightPower = 1; yield* wait(500); yield* shot("map-6"); s.mapLight = false; s.sky = true; s.skyId = "aurora"; yield* wait(2600); yield* shot("map-7"); s.skyId = "sunset"; s.mapLight = true; s.lightColor = 7; yield* wait(2600); yield* shot("map-8");
}
/** Songs with letters from other countries. */
function* song() {
  const s = client.s as any; Object.assign(s, { hud: true, music: true, musicHud: true }); const play = (title: string, artist: string) => Object.defineProperty(client.music, "song", { configurable: true, get: () => ({ title, artist, app: "YouTube", playing: true }) }); client.music.frame = () => {};
  for (const [i, [t, a]] of [["pimp schwab - Всё будет хорошо", "Ёжик"], ["Щедрик ЇЄҐ", "Beyoncé"], ["日本語の歌", "日本"]].entries()) { play(t, a); yield* wait(900); yield* shot(`song-${i}`); }
  play("Широкая Эй Юность Объезд", "Группа Цветы"); for (const d of [false, true]) { s.dock = d; world.pressed = true; yield* wait(900); if (d) world.pressed = false; client.ui.open("Music"); yield* wait(500); yield* shot(`song-${d ? "wide" : "small"}`); if (!d) { world.pressed = false; yield* wait(600); } }
}
/** Opens real MP3 files with the C code. SOUNDS is a folder with a b and c as mp3 and as raw floats. */
function* clips() {
  const dir = "@SOUNDS@"; world.priv = true; let last = "", n = 0; const names = ["a", "b", "c"];
  const board = new Clips(client.s, world, { read: () => "libpaste-sound-0.mp3|a\nlibpaste-sound-1.mp3|b\nlibpaste-sound-2.mp3|c\nlibpaste-sound-3.mp3|junk", bytes: f => { const i = +f.match(/\d/)![0]; return i === 3 ? new Uint8Array(30000).map((_, k) => (k * 7919) & 255) : new Uint8Array(File.readAllBytes(`${dir}/${names[i]}.mp3`)); } }, t => { last = t; });
  (world as any).can = () => true;
  for (const f of names) {
    const mp3 = new Mp3(new Uint8Array(File.readAllBytes(`${dir}/${f}.mp3`)), 10), begin = Date.now(); while (!mp3.step(3)); const ms = Date.now() - begin, got = mp3.result!, want = new Float32Array(File.readAllBytes(`${dir}/${f}.raw`));
    // Both can start at a different moment so the best fit counts.
    let best = 9; for (let shift = -2400; shift <= 2400; shift++) { let sum = 0; for (let i = 6000; i < 6400; i++) sum += Math.abs(got.data[i + shift] - want[i]); best = Math.min(best, sum / 400); }
    check(`${f}.mp3 is right: ${got.data.length} of ${want.length} at ${got.rate} off by ${best.toFixed(5)} in ${ms} ms`, best < 0.004 && Math.abs(got.data.length - want.length) < 4000);
    board.press(f, Date.now()); let slow = 0; const press = Date.now(); for (n = 0; n < 200 && !world.spoken.length; n++) { const a = Date.now(); board.frame(a); slow = Math.max(slow, Date.now() - a); yield; } const d = world.spoken.pop(); world.spoken = []; check(`${f} gets played after ${n} frames and the slowest took ${slow} ms and all of it ${Date.now() - press} ms`, !!d && d.length > 40000 && d.every(v => Math.abs(v) <= 0.71)); board.stop(Date.now()); (board as any).next = 0; world.spoken = [];
  }
  for (const c of board.mine.filter(c => c.data)) { board.press(c.id, Date.now()); for (n = 0; n < 300 && !world.spoken.length; n++) { board.frame(Date.now()); yield; } const d = world.spoken.pop(); check(`${c.name} comes with the menu and is ${((d?.length ?? 0) / 24000).toFixed(2)} s long`, !!d && d.length > 5000 && d.some(v => Math.abs(v) > 0.1)); board.stop(Date.now()); (board as any).next = 0; world.spoken = []; }
  board.press("junk", Date.now()); for (n = 0; n < 200 && board.playing; n++) { board.frame(Date.now()); yield; } check(`junk gets refused: ${last}`, !world.spoken.length && last.includes("MP3"));
  // The page itself.
  const own = client.clips as any; own.mine = [...own.mine.filter((c: any) => c.data).map((c: any) => c.name), "Vine Boom", "Bruh", "\u0411\u0440\u0430\u0442", "Metal Pipe", "Among Us"].map(name => ({ id: name, name, file: "x" })); own.readAt = Infinity; own.mine.sort((a: any, b: any) => b.name.length - a.name.length); world.people = []; world.pressed = true; yield* wait(700); client.ui.open("Soundboard"); yield* wait(600); yield* shot("board"); yield* wait(1500); yield* shot("board-b"); own.now = { id: "Bruh", end: Infinity }; yield* wait(500); yield* shot("board-on"); own.now = null; world.pressed = false; yield* wait(500);
  (client.s as any).dock = true; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(700); own.now = { id: "Bruh", end: Infinity }; client.ui.open("Soundboard"); yield* wait(600); yield* shot("board-dock"); own.now = null;
}
/** Walks around a thick menu for a minute. paperleak is the same without the sides to compare. */
function* thickleak() {
  const s = client.s as any, m = client.menu as any, eye = world.camera!, seen: number[] = []; s.depth = STORY === "paperleak" ? 0 : 1; world.pressed = true; world.people = []; yield* wait(1000);
  const begin = Date.now(); let next = begin + 6000; while (Date.now() < begin + 66000) { const a = (Date.now() - begin) / 300; eye.position = add(m.pos, [Math.sin(a) * 0.6, 0.3 * Math.cos(a * 0.7), -0.5 * Math.cos(a)]); eye.rotation = lookAlong(sub(m.pos, eye.position)); if (Date.now() >= next) { Il2Cpp.gc.collect(2); gc(); yield; seen.push(memory()[0]); next += 6000; } yield; }
  say(`${STORY} memory ${seen.map(v => v.toFixed(1)).join(" ")}`); check("walking around leaves nothing behind", seen.at(-1)! - seen[3] < 5);
}
/** The menu from every side. */
function* thick() {
  const s = client.s as any, m = client.menu as any, eye = world.camera!; world.people = []; const from = function* (n: string, d: V3) { const k = m.docked ? 1 : 0.75, c = m.pos as V3; eye.position = add(c, rotate(m.rot, times(d, k))); eye.rotation = lookAlong(sub(c, eye.position)); yield* wait(150); yield* shot(n); };
  const views: [string, V3][] = [["front", [0, 0, -0.75]], ["left", [-0.5, 0.15, -0.5]], ["right", [0.6, -0.25, -0.35]], ["back", [0.4, 0.3, 0.55]]];
  world.pressed = true; yield* wait(700); for (const [n, d] of views) yield* from(`thin-${n}`, d); s.depth = 2; yield* from("thin-chunky", views[1][1]); s.depth = 1; world.pressed = false; eye.position = [0, 0, 0]; eye.rotation = [0, 0, 0, 1]; yield* wait(600);
  s.dock = true; world.pressed = true; yield* wait(100); world.pressed = false; yield* wait(700); for (const [n, d] of views) yield* from(`dock-${n}`, d); s.skin = 5; client.ui.dirty = true; yield* from("dock-skin", views[1][1]); s.skin = 0; s.dockColor = 1; client.ui.dirty = true; yield* from("dock-color", views[2][1]);
  let n = 0; const begin = Date.now(); while (Date.now() < begin + 2500) { const a = (Date.now() - begin) / 400; eye.position = add(m.pos, [Math.sin(a) * 0.5, 0.2, -0.6]); eye.rotation = lookAlong(sub(m.pos, eye.position)); n++; yield; } say(`moving around the menu cost ${(client as any).cost.toFixed(2)} ms`);
}
/** Chess and Tic Tac Toe on a solid floor. */
function* table() {
  const s = client.s as any, c = client as any, eye = world.camera!, M = need("UnityEngine.Material"), find = need("UnityEngine.GameObject").fn("Find", ["System.String"])!; world.people = [world.people[0]]; world.people[0].at = [50, 0, 50];
  for (const n of ["Gorilla", "Wall"]) for (let o = find.call(null, n); o; o = find.call(null, n)) call(o, "SetActive", false);
  const mat = M.alloc(); pin(mat); M.fn(".ctor", ["UnityEngine.Shader"])!.call(mat, need("UnityEngine.Shader").call("Find", "Hidden/Internal-Colored")); const f = M.fn("SetFloat", ["System.String", "System.Single"])!; f.call(mat, "_ZWrite", 1); f.call(mat, "_ZTest", 4); f.call(mat, "_Cull", 0);
  const o = eye.position, y = o[1] - 1.3, grass = hex("#5b8c3e"), l = new Layer("Solid", -100, 2000), v: number[] = [], k: number[] = [], t: number[] = []; for (let z = -4; z < 30; z++) for (let x = -14; x < 14; x++) { const n = v.length / 3; v.push(o[0] + x, y, o[2] + z, o[0] + x + 1, y, o[2] + z, o[0] + x + 1, y, o[2] + z + 1, o[0] + x, y, o[2] + z + 1); for (let i = 0; i < 4; i++) k.push(...mix(grass, [0, 0, 0, 1], ((x + z) & 1) * 0.12)); t.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  l.upload({ verts: new Float32Array(v), colors: new Float32Array(k), tris: new Int32Array(t), count: v.length / 3, indices: t.length }); call(call(l.go, "GetComponent", need("UnityEngine.MeshRenderer").typeObject), "set_sharedMaterial", mat); l.visible = true; world.floor = y;
  const look = (dx: number, dy: number, dz: number, at: V3) => { eye.position = add(at, [dx, dy, dz]); eye.rotation = lookAlong([-dx, -dy, -dz]); }, cost = function* (what: string) { const seen: string[] = []; for (let i = 0; i < 4; i++) { yield* wait(520); seen.push(c.cost.toFixed(2)); } say(`${what} cost ${seen.join(" ")} ms at ${client.ui.fps} fps`); };
  yield* cost("no board"); const spot = add([o[0], y, o[2]], [0, 0, 1.2]); world.point = { pos: add(o, [0.15, -0.3, 0.3]), rot: lookAlong(sub(spot, add(o, [0.15, -0.3, 0.3]))) }; eye.rotation = lookAlong(sub(spot, o)); s.haptics = false;
  client.games.place("c", Date.now()); yield* wait(400); yield* shot("place"); world.grip.trigger = 1; yield* wait(100); world.grip.trigger = 0; yield* wait(500); const g = client.games, put = (cell: number, high: number) => { const b = g.mine!.table, m = b.middle(cell); world.tip = add(b.top, add(rotate(b.rot, [m[0] * b.unit, 0, m[2] * b.unit]), [0, high, 0])); }; check("board is down", g.active === "c"); const at = g.mine!.table.top;
  yield* shot("chess-stand"); yield* cost("board"); look(0, 0.75, -0.75, at); yield* wait(300); yield* shot("chess-near"); put(12, 0.05); yield* wait(100); yield* shot("chess-hover"); world.grip.grip = 1; yield* wait(60); put(28, 0.16); yield* wait(100); yield* shot("chess-hold"); put(28, 0.05); world.grip.grip = 0; yield* wait(500); check("e4", g.mine!.match.count === 1); yield* shot("chess-moved");
  g.leave(); s.gameFoe = 2; g.place("c", Date.now()); world.point = { pos: add(at, [0, 1, -0.3]), rot: lookAlong([0, -1, 0.3]) }; yield* wait(200); world.grip.trigger = 1; yield* wait(100); world.grip.trigger = 0; yield* wait(300); const top = g.mine!.table.top; g.mine!.match.follow(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d4", "e5d4"].map(w => pack(w.charCodeAt(0) - 97 + (+w[1] - 1) * 8, w.charCodeAt(2) - 97 + (+w[3] - 1) * 8)).join("")); g.mine!.table.moved(g.mine!.match, Date.now()); yield* wait(400); say(`moves ${g.mine!.match.count}`);
  for (const [n, d] of [["a", [0, 0.32, -0.62]], ["b", [0.6, 0.35, 0.1]], ["c", [-0.45, 0.4, 0.45]], ["d", [0.1, 1, -0.1]], ["e", [0.3, 0.2, -0.45]]] as const) { look(d[0], d[1], d[2], top); yield* wait(250); yield* shot(`chess-${n}`); }
  s.boardLook = 1; look(0, 0.5, -0.6, top); yield* wait(300); yield* shot("chess-theme"); let turns = 0; const from = Date.now(); while (Date.now() < from + 3000) { const a = (Date.now() - from) / 500; look(Math.sin(a) * 0.7, 0.6, Math.cos(a) * 0.7, top); turns++; yield; } say(`walking around cost ${c.cost.toFixed(2)} ms at ${client.ui.fps} fps`);
  put(1, 3); { const free = g.mine!.match, before = free.count, mv = (function* () { const it = free.rules.think(free.pos, 0); let r = it.next(); while (!r.done) r = it.next(); return r.value; })().next().value!; if (free.turn === 0) { free.play(mv); g.mine!.table.moved(free, Date.now()); } let worst = 0; for (let i = 0; i < 600 && free.count < before + 2; i++) { const b = Date.now(); yield; worst = Math.max(worst, Date.now() - b); } check(`the bot answers and the slowest frame took ${worst} ms`, free.count === before + 2); }
  g.leave(); s.gameFoe = 1; s.boardLook = 0; g.place("t", Date.now()); yield* wait(200); world.grip.trigger = 1; yield* wait(100); world.grip.trigger = 0; yield* wait(400); g.mine!.match.follow("0415"); look(0, 0.35, -0.45, g.mine!.table.top); g.mine!.table.moved(g.mine!.match, Date.now()); yield* wait(500); yield* shot("tic"); g.mine!.match.play("2"); g.mine!.table.moved(g.mine!.match, Date.now()); yield* wait(500); yield* shot("tic-won"); s.boardLook = 1; look(0.35, 0.35, 0.2, g.mine!.table.top); yield* wait(400); yield* shot("tic-theme"); g.leave(); s.boardLook = 0;
  const who = world.people[0].key; world.notes[`${who} LibPaste Game`] = `h|c|4|${spot.map(v => Math.round(v * 100)).join()},180,1|0|Mc`; look(0, 0.7, -0.8, at); yield* wait(500); check("a board of someone else", g.others.size === 1); yield* shot("chess-join"); world.notes = {}; yield* wait(400); check("and gone", !g.others.size && !find.call(null, "LibPasteBoard")); eye.position = o; eye.rotation = [0, 0, 0, 1]; world.point = null;
  for (const d of [false, true]) { s.dock = d; world.pressed = true; yield* wait(900); if (d) world.pressed = false; client.ui.open("Games"); yield* wait(400); yield* shot(`page-games-${d ? "wide" : "small"}`); if (!d) { world.pressed = false; yield* wait(600); } }
}
/** Skies back and forth so nothing may stay behind. */
function* skyswap() {
  const s = client.s as any, seen: number[] = []; s.sky = true;
  for (let i = 0; i < 40; i++) { s.skyId = SKIES[i % 4].id; yield* wait(1750); if (i % 8 === 7) { Il2Cpp.gc.collect(2); gc(); yield* wait(150); seen.push(memory()[0]); } }
  say(`memory ${seen.map(v => v.toFixed(0)).join(" ")}`); check("skies leave nothing behind", seen.at(-1)! - seen[1] < 12);
}
function* heads() {
  const s = client.s as any, ui = client.ui as any;
  for (const dock of [false, true]) { s.told = false; s.dock = dock; world.pressed = true; yield* wait(1500); check("it says what it is not", ui.page === "Heads Up"); yield* shot(dock ? "heads-wide" : "heads"); world.pressed = false; yield* wait(700); if (dock) { world.pressed = true; yield* wait(200); world.pressed = false; } }
}
/** A new knife picture four times a second. swap2 only keeps one knife in the hand to compare. */
function* swap() {
  const s = client.s as any, seen: number[][] = []; world.point = { pos: [0.1, -0.1, 0.5], rot: [0, 0, 0, 1] }; s.knife = true; s.haptics = false; yield* wait(5000);
  for (let k = 0; k < 9; k++) { for (let i = 0; i < 24; i++) { if (STORY === "swap") { s.knifeSkin = i % 6; s.knifeKind = (i >> 2) % 6; } yield* wait(250); } Il2Cpp.gc.collect(2); gc(); gc(); yield* wait(300); seen.push(memory()); }
  say(`${STORY} memory ${seen.map(row).join("  ")} pictures ${(client as any).knives.open.size}`);
}
function* idle() {
  const seen: number[][] = [];
  yield* wait(9000);
  for (let i = 0; i < 7; i++) { Il2Cpp.gc.collect(2); seen.push(memory()); yield* wait(5000); }
  say(`idle memory ${seen.map(row).join("  ")}`);
}
/** Tells which part of the menu keeps memory. Each part runs on its own and unused things are thrown away before measuring. */
function* leak() {
  const heap = () => { gc(); gc(); return Frida.heapSize / 1024; };
  if (STORY === "line") {
    // One thing for a long time. A real leak keeps climbing and a warm up does not.
    client.s.motion = false; world.pressed = true; yield* wait(3000);
    const seen: string[] = [];
    for (let k = 0; k < 14; k++) {
      let n = 0;
      for (const end = Date.now() + 3000; Date.now() < end; n++) { world.tip = at(Math.sin(n / 9) * 100, Math.cos(n / 7) * 150, -0.03); yield; }
      gc(); yield* wait(150); seen.push(`${heap().toFixed(0)}(${n})`);
    }
    say(`line ${seen.join(" ")}`);
    return;
  }
  Object.assign(client.s, { tags: false, hud: false, hudMods: false, hudTimer: false, joins: false, leaves: false, motion: false });
  yield* wait(3000);
  function* part(name: string, ms: number, each: (n: number) => void) {
    const before = heap(), raw = Frida.heapSize; let n = 0;
    for (const end = Date.now() + ms; Date.now() < end; n++) { each(n); yield; }
    const top = (Frida.heapSize - raw) / 1024, after = heap();
    say(`part ${name}: kept ${(after - before).toFixed(1)} KB and peaked at ${top.toFixed(0)} KB in ${n} frames`);
  }
  yield* part("warm up", 1500, () => {});
  yield* part("closed", 5000, () => {});
  world.pressed = true; yield* wait(500);
  yield* part("open", 5000, () => {});
  yield* part("open again", 5000, () => {});
  yield* part("rebuilds", 6000, () => { client.ui.dirty = true; });
  yield* part("moving finger", 5000, n => { world.tip = at(Math.sin(n / 9) * 100, Math.cos(n / 7) * 150, -0.03); });
  world.pressed = false; yield* wait(300);
  client.s.tags = true; (client as any).look++;
  yield* part("tags", 5000, () => {});
  yield* part("tags that change", 6000, n => { const p = world.people[n % 5]; p.fps = 30 + n % 90; p.rev++; });
  client.s.tags = false; client.s.hud = client.s.hudMods = client.s.hudTimer = client.s.hudSpeed = true;
  yield* part("hud", 6000, () => {});
}
/** One thing for a minute. grow-NAME says which. Only what is still there after a clean up counts. */
/** Both ways into the game have to give the same answers and the fast one has to be worth it. */
function* calls() {
  const O = need("UnityEngine.Object"), cam: Ref = need("UnityEngine.Camera").get("main") ?? list(O.fn("FindObjectsOfType", ["System.Type"])!.call(null, need("UnityEngine.Camera").typeObject))[0], go: Ref = call(cam, "get_gameObject"), tf = world.camera!, ex = need("System.Exception").alloc(), free = [cam, go, ex].map(pin);
  set(ex, "_message", "Ünï ✓ and a text that is quite a bit longer than all of the other ones in here"); tf.position = [1.5, -2, 3.25];
  const T: Ref = call(cam, "get_transform"), Q = need("UnityEngine.QualitySettings"), short = call(go, "get_name"), text = "x".repeat(60), more = "y".repeat(61);
  const all: [string, () => unknown][] = [
    ["float", () => get(cam, "fieldOfView")], ["whole number", () => get(go, "layer")], ["yes or no", () => get(cam, "orthographic")], ["object", () => String(get(cam, "gameObject"))], ["vector", () => get(T, "position")], ["rotation", () => get(T, "rotation")], ["color", () => get(cam, "backgroundColor")], ["short text", () => get(go, "name")],
    ["long text field", () => get(ex, "_message")], ["empty object", () => get(ex, "_innerException")], ["not there", () => get(cam, "nope")], ["second name", () => get(cam, "nope", "nada", "fieldOfView")], ["static", () => Q.get("activeColorSpace")], ["enum", () => get(cam, "clearFlags")],
    ["text in", () => { call(go, "set_name", text); const a = get(go, "name"); call(go, "set_name", more); const b = get(go, "name"); call(go, "set_name", ""); const c = get(go, "name"); call(go, "set_name", short); return [a === text, b === more, c, get(go, "name") === short]; }],
    ["values in", () => { call(cam, "set_fieldOfView", 61.5); const v = get(cam, "fieldOfView"); call(cam, "set_fieldOfView", 60); return v; }], ["vector in", () => { call(T, "set_position", [4, 5, 6]); const v = get(T, "position"); call(T, "set_position", [1.5, -2, 3.25]); return [v, tf.position]; }],
    ["struct", () => { const M = get(T, "localToWorldMatrix"); return M && [M[12], M[13], M[14]]; }], ["error", () => { try { need("UnityEngine.GameObject").fn("AddComponent", ["System.Type"])!.call(go, null); return "fine"; } catch (e: any) { return e.message.slice(0, 60); } }], ["wall", () => world.real.wall([0, 0, 0], [0, 0, 1], 5)],
  ];
  const read = () => all.map(([n, f]) => { try { return JSON.stringify([n, f()]); } catch (e: any) { return `${n} threw ${e.message}`; } });
  const now = read(), again = read(); slowDown(true); const slow = read(); slowDown(false);
  now.forEach((v, i) => check(`same answer for ${v.slice(0, 150)}`, v === slow[i] && v === again[i])); for (const [i, v] of slow.entries()) if (v !== now[i]) say(`  slow says ${v}`);
  // Something that the game took away.
  const gone = need("UnityEngine.GameObject").alloc(); free.push(pin(gone)); need("UnityEngine.GameObject").fn(".ctor", ["System.String"])!.call(gone, "gone"); const t2 = transformOf(gone)!; get(gone, "name"); O.fn("DestroyImmediate", ["UnityEngine.Object"])!.call(null, gone);
  const tries = [() => get(gone, "name"), () => t2.position, () => { t2.position = [1, 2, 3]; }, () => call(gone, "get_name")].map(f => { try { f(); return "fine"; } catch (e: any) { return e.message; } }); check(`errors instead of a crash (${tries.join(" / ")})`, tries.every(x => x !== "fine"));
  // A lot of garbage while the script holds on to fresh objects.
  const made: Ref[] = []; for (let i = 0; i < 40; i++) made.push(call(go, "get_transform")); Il2Cpp.gc.collect(2); check("fresh objects survive a clean up", made.every(o => get(o, "childCount") === 0));
  const clock = new NativeFunction(Module.getGlobalExportByName("clock_gettime"), "int", ["int", "pointer"], { scheduling: "exclusive" }), ts = Memory.alloc(16), tv = new BigInt64Array(ArrayBuffer.wrap(ts, 16)), us = () => { clock(1, ts); return Number(tv[0]) * 1e6 + Number(tv[1]) / 1e3; };
  const P: [string, () => void][] = [["get float", () => get(cam, "fieldOfView")], ["get object", () => get(cam, "gameObject")], ["get name", () => get(go, "name")], ["get field", () => get(ex, "_message")], ["alive", () => alive(cam)], ["position", () => tf.position], ["set position", () => { tf.position = [1.5, -2, 3.25]; }], ["wall", () => world.real.wall([0, 0, 0], [0, 0, 1], 5)]];
  const time = function* () { const out: string[] = []; for (const [n, f] of P) { const seen: number[] = []; for (let r = 0; r < 60; r++) { const t = us(); for (let i = 0; i < 120; i++) f(); seen.push((us() - t) / 120); if (r % 3 === 0) yield; } out.push(`${n} ${seen.sort((a, b) => a - b)[30].toFixed(2)}`); } return out.join(" "); };
  slowDown(true); say(`slow us: ${yield* time()}`); slowDown(false); say(`fast us: ${yield* time()}`); for (const f of free) f();
}
/** Big maps that come and go like in the real game. */
function* maps() {
  const code = (n: string, back: any, takes: any[]) => engine(`UnityEngine.SceneManagement.SceneManager::${n}`, back, takes)!, create = code("CreateScene_Injected", "void", ["pointer", "pointer", "pointer"]), move = code("MoveGameObjectToScene_Injected", "void", ["pointer", "pointer"]), unload = code("UnloadSceneInternal_Injected", "bool", ["pointer", "int"]);
  check("the engine can make maps", !!create && !!move && !!unload);
  const GO = need("UnityEngine.GameObject"), make = GO.fn(".ctor", ["System.String"])!, addC = GO.fn("AddComponent", ["System.Type"])!, MR = need("UnityEngine.MeshRenderer").typeObject, MF = need("UnityEngine.MeshFilter").typeObject, parent = need("UnityEngine.Transform").fn("SetParent", 1)!;
  const thing = (name: string, up: Ref | null) => { const g = GO.alloc(); make.call(g, name); const tf = call(g, "get_transform"); if (up) parent.call(tf, up); return { g, tf }; };
  const ballLayer = new Layer("Ball", 0, 2000); { const { uvs, ...plain } = ball(); void uvs; ballLayer.upload(plain); } const mesh = get(call(ballLayer.go, "GetComponent", MF), "sharedMesh");
  let scenes = 0;
  const city = function* (size: number) {
    const params = Memory.alloc(8), scene = Memory.alloc(8); create(newString(`City${scenes++}`), params, scene);
    const root = thing("City", null), free = [pin(root.g), pin(root.tf)]; move(root.g, scene);
    const sky = thing("Sphere.009", root.tf); addC.call(sky.g, MR); call(addC.call(sky.g, MF), "set_sharedMesh", mesh); call(sky.tf, "set_localScale", [250, 250, 250]); const board = thing("motdBodyText", root.tf); const skyR = call(sky.g, "GetComponent", MR); free.push(pin(skyR));
    void board;
    for (let a = 0, n = 0; n < size; a++) { const part = thing(a % 9 === 8 ? "CosmeticsRoom" : `block${a}`, root.tf); free.push(pin(part.tf)); for (let b = 0; b < 12; b++) { const group = thing(`group${b}`, part.tf); for (let c = 0; c < 20; c++, n++) { const x = thing(n % 20 === 7 ? `smallleaves (${n})` : `brick${n}`, group.tf); addC.call(x.g, MR); } } yield; }
    return { scene, skyR, free: () => { for (const f of free) f(); } };
  };
  const frames = function* (ms: number) { yield* wait(ms); }, cost = (what: string) => say(`${what} ${lap()}`);
  let m = new Maps(), sc = new Scenery(m), on = true; const step = () => { const t = Date.now(); m.frame(t); sc.leaves(on, t); sc.sky(on, t); if (on) m.want("texts"); };
  const run = function* (ms: number, until = () => false) { for (const end = Date.now() + ms; Date.now() < end && !until();) { step(); yield; } };
  yield* frames(500); lap(); yield* frames(1000); cost("empty"); yield* run(1500); check(`looks at the map that is there (${m.leaves.length} leaves)`, !m.busy("meshes"));
  const one = yield* city(9000); yield* frames(300); lap();
  // What it did before in one single frame.
  const find = need("UnityEngine.Object").fn("FindObjectsOfType", ["System.Type", "System.Boolean"])!; for (let i = 0; i < 2; i++) { find.call(null, MR, true); yield; cost(`one search for everything (${i})`); }
  yield; lap(); const at = Date.now(); yield* run(20000, () => !m.busy("meshes") && m.leaves.length > 100); say(`searched in ${Date.now() - at} ms`); cost("new search"); yield* run(1500); cost("after that");
  check(`every leaf outside of the shop is found (${m.leaves.length})`, m.leaves.length === 408 && m.leaves.every(l => get(l.obj, "enabled") === false)); check(`the sky is found by its size (${m.skies.map(x => `${x.name} ${x.box!.map(v => Math.round(v))}`).join()})`, m.skies.length === 1 && get(one.skyR, "enabled") === false);
  check("and is all around you", sc.clear([0, 0, 0]) && !sc.clear([400, 0, 0])); on = false; yield* run(100); check("everything comes back", m.leaves.every(l => get(l.obj, "enabled") === true) && get(one.skyR, "enabled") === true); yield* run(1800); on = true; const again = Date.now(); yield* run(800); check("turning it on again needs no search", m.leaves.every(l => get(l.obj, "enabled") === false) && Date.now() - again < 900);
  unload(one.scene, 0); one.free(); yield* run(1500); check(`the old map is forgotten (${m.leaves.length} ${m.skies.length})`, !m.leaves.length && !m.skies.length);
  for (let i = 0; i < 4; i++) { const next = yield* city(1200); yield* run(4500, () => m.leaves.length >= 60 && !m.busy("meshes")); if (m.leaves.length !== 60 || m.skies.length !== 1) check(`map ${i} (${m.leaves.length})`, false); yield* run(300); unload(next.scene, 0); next.free(); yield* run(1200); }
  check("nothing stays from old maps", !m.leaves.length && !m.skies.length && (m as any).known.size === 0); cost("four more maps"); m.stop();
}
function* grow() {
  const [, kind, long = "61"] = STORY.split("-"), flush = new NativeFunction(Module.getGlobalExportByName("fflush"), "int", ["pointer"]), s = client.s as any, ui = client.ui as any, seen: string[] = [], room = world.people, costs: string[] = []; world.people = []; s.motion = s.flow = false; let names = 0, n = 0;
  const on: Record<string, () => void> = {
    closed() {}, open() {}, flow() { s.flow = true; }, motion() { s.motion = true; }, press() {}, pages() {}, names() { s.tags = true; }, tags() { s.tags = true; world.people = room; }, hud() { s.hud = s.hudMods = s.hudTimer = s.hudSpeed = true; }, finger() {}, dock() { s.dock = true; },
    // Tricks all the time and two others with knives. Or the checker with everybody walking around.
    knife() { s.knife = true; const o = world.camera!.position; world.point = { pos: add(o, [0.16, -0.16, 0.42]), rot: pitch(-0.1, -0.7) }; world.pointLeft = { pos: add(o, [-0.16, -0.16, 0.42]), rot: pitch(-0.1, 0.7) }; world.people = room.slice(0, 2); world.people.forEach((p, i) => { p.at = add(o, [i ? 0.5 : -0.5, -0.1, 1.5]); p.client = { version: "3.0", cape: null, knife: { kind: ["karambit", "daggers"][i], skin: "gold", side: "right", grip: 0 } }; p.rev++; for (const side of ["left", "right"]) world.grips[`${p.key} ${side}`] = { pos: add(p.at, [side === "left" ? -0.2 : 0.2, 0, -0.2]), rot: pitch(-0.3, 1.2) }; }); (client as any).look++; }, tricks() { on.knife(); }, blades() { on.knife(); },
    gun() { s.gun = s.gunLock = true; s.gunRange = 1; world.people = room; world.grip = { grip: 1, trigger: 0 }; },
  };
  on[kind](); yield* wait(1500);
  if (kind === "dock") { world.pressed = true; yield* wait(100); world.pressed = false; } else if (!["closed", "names", "tags", "hud", "knife", "tricks", "blades", "gun"].includes(kind)) world.pressed = true;
  yield* wait(5000);
  const begin = Date.now(); let next = begin;
  while (Date.now() < begin + Number(long) * 1000) {
    n++;
    if (Date.now() >= next) {
      next += 10000; flush(NULL); Il2Cpp.gc.collect(2); gc(); gc(); yield; const m = memory(); seen.push(`${m[1].toFixed(2)}/${m[0].toFixed(0)}`);
      costs.push(lap());
      // Cleaning up is part of the test and not of the menu so this frame does not count.
      clocks[7] = 1; if (STORY.endsWith("hold")) { say(`SNAP ${seen.length}`); const t = Date.now(); while (Date.now() - t < 900); }
    }
    if (kind === "press" && n % 20 === 0) { ui.open("Nametags"); ui.press("item:tags"); ui.press("home"); }
    if (kind === "pages" && n % 20 === 0) { ui.press("home"); ui.open(ui.order[(n / 20 | 0) % 7]); }
    if (kind === "motion" && n % 60 === 0) ui.press("next");
    // knife is everything and tricks only does tricks and blades only takes another one all the time.
    if (["knife", "tricks", "blades"].includes(kind)) { if (n % 60 === 0 && kind !== "blades") (client as any).knives.play(n % 480 ? "spin" : "inspect", Date.now()); if (n % (kind === "blades" ? 40 : 240) === 0 && kind !== "tricks") s.knifeKind = (s.knifeKind + 1) % 6; if (n % 90 === 0 && kind !== "blades") for (const p of world.people) p.client!.trick = { move: "spin", n: (n / 90) % 10 }; }
    if (kind === "gun") { const a = Date.now() / 1000; world.people.forEach((p, i) => { p.at = [Math.sin(a * 1.7 + i) * 2 + i - 1, 0.3 * Math.abs(Math.sin(a * 5 + i)), 4 + Math.cos(a * 1.3 + i * 2)]; }); const o = world.camera!.position, pos = add(o, [0.2, -0.2, 0.4]); world.point = { pos, rot: lookAlong(sub(world.people[(n / 400 | 0) % world.people.length].at, pos)) }; }
    if (kind === "finger") world.tip = at(Math.sin(n / 9) * 100, Math.cos(n / 7) * 150, -0.03);
    if (kind === "names" && n % 20 === 0) { world.people = Array.from({ length: 8 }, (_, i) => fake(`BOT${names++}`, "3 6 9", "Quest", true, 72, [i - 4, 0, 5])); }
    yield;
  }
  flush(NULL); say(`grow ${kind} ${seen.join("  ")} in ${n} frames | ${costs.join(" | ")}`);
}
/** A lot of random use. Memory has to stay flat. */
function* soak() {
  let seed = 7, pokes = 0, opens = 0, names = 0;
  const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  Object.assign(client.s, { tags: true, tagCode: true, hud: true, hudMods: true, hudTimer: true, hudSpeed: true, joins: true, leaves: true });
  const long = STORY !== "soak", end = Date.now() + (STORY === "longer" ? 780000 : long ? 330000 : 45000), every = long ? 20000 : 5000; let sample = Date.now() + 9000; const seen: number[][] = [];
  while (Date.now() < end) {
    world.pressed = true; opens++;
    yield* wait(180);
    for (let i = 0; i < 9; i++) {
      const hits = (client.ui as any).hits.filter((h: any) => h.id !== "discord"), h = hits[random(hits.length)];
      for (const z of [-0.05, -0.02, 0.004, -0.03]) { world.tip = at(h.x, h.y, z); yield; }
      yield* wait(175); pokes++;
      if (random(3) === 0) { const p = world.people[random(world.people.length)]; p.talking = !p.talking; p.fps = 30 + random(90); p.rev++; }
      if (random(6) === 0) { world.people = world.people.filter(p => !p.name.startsWith("BOT")); for (let k = random(9); k > 0; k--) world.people.push(fake(`BOT${names++}`, "3 6 9", "Quest", true, 72, [random(8) - 4, random(3) - 1, 3 + random(8)])); }
    }
    client.s.motion = client.s.haptics = true; client.s.rightHand = client.s.toggleOpen = false; client.s.tags = client.s.hud = true;
    world.pressed = false;
    yield* wait(random(300));
    if (Date.now() >= sample) { Il2Cpp.gc.collect(2); gc(); yield* wait(150); gc(); seen.push(memory()); sample = Date.now() + every; }
  }
  const layers = (client as any).spare.length + (client as any).tags.size;
  say(`${pokes} pokes ${opens} opens ${names} players memory ${seen.map(row).join("  ")} cost ${(client as any).cost.toFixed(2)} ms tag objects ${layers}`);
  // The script engine keeps growing a bit while it warms up so only the later part counts.
  const from = long ? Math.floor(seen.length / 3) : 1;
  check("memory stays flat", seen.at(-1)![0] - seen[from][0] < (long ? 12 : 25));
  check("tag objects get reused", layers <= 24);
}

/** Times the whole hook from the outside so waiting for the script engine counts as well. */
const clock = Memory.alloc(64), clocks = new Float64Array(ArrayBuffer.wrap(clock, 64)), outside = new CModule(`
#include <gum/guminterceptor.h>
extern int clock_gettime (int id, long *t);
extern double spent[];
static double now (void) { long t[2]; clock_gettime (1, t); return t[0] * 1e6 + t[1] / 1e3; }
void onEnter (GumInvocationContext *ic) { spent[0] = now (); }
void onLeave (GumInvocationContext *ic) { double d = now () - spent[0]; if (spent[7]) { spent[7] = 0; return; } spent[1] += 1; spent[2] += d; if (d > spent[3]) spent[3] = d; if (d > 4000) spent[4] += 1; if (d > 8000) spent[5] += 1; if (d > 16000) spent[6] += 1; }
`, { clock_gettime: Module.getGlobalExportByName("clock_gettime"), spent: clock });
/** Average and worst milliseconds and how many frames took longer than 4 and 8 and 16. Starts over after that. */
const lap = () => { const [, n, sum, max, a, b, c] = clocks, row = `${(sum / n / 1000).toFixed(2)}ms max ${(max / 1000).toFixed(0)} slow ${a}/${b}/${c}`; clocks.fill(0, 1, 7); return row; };
Il2Cpp.perform(() => {
  let run: Generator | null = null, n = 0, over = false;
  const frame = cls("UnityEngine.Canvas")!.fn("SendWillRenderCanvases", 0)!; Interceptor.attach(frame.address, { onEnter: outside.onEnter, onLeave: outside.onLeave } as any); Interceptor.flush();
  hookFrames(() => {
    if (++n < 30 || over) return;
    try {
      if (!run) {
        core();
        stage();
        client = new Client(world, { discord: "https://dsc.gg/libpaste", game: "test", unity: Il2Cpp.unityVersion, load: () => JSON.stringify(/^intro/.test(STORY) ? { told: true, ...(STORY === "intro-first" ? { told: false } : {}) } : { told: true, seen: [VERSION] }), save: j => { saved = j; } });
        run = (({ tour: story, checker, dud, visuals, promo, gunpics, dock, fresh, skins, capes, knives, knifemoves, knifecost, emotes, monkelight, toss: () => toss(), tossfilm: () => toss(true), "intro": intro, "intro-first": intro, introfilm: () => intro(true), fun, ...Object.fromEntries([0, 1, 2, 3, 4].map(i => [`emotefilm-${i}`, emotefilm])), film: () => film(true), film2: () => film(false), crazy, swap, swap2: swap, gunold: checker, heads, song, clips, thick, thickleak, paperleak: thickleak, table, skies, skyswap, maplight, soak, long: soak, longer: soak, idle, leak, line: leak, maps, calls, blocks, lidar, wrist, opening, menus } as Record<string, () => Generator>)[STORY] ?? (STORY.startsWith("knifefilm") ? knifefilm : grow))();
      }
      if (!stopped) client.frame();
      if (run.next().done) { over = true; say("DONE"); }
    } catch (e: any) { over = true; say(`FAIL ${e?.stack ?? e}`); say("DONE"); }
  });
}).catch(e => say(`FAIL ${e?.stack ?? e}`));
