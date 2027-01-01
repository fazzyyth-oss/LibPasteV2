import { alive, attempt, call, classOf, cls, column, entry, get, inside, lengthOf, list, log, names, need, newString, pin, shelf, set, single, strings, textOf, type Fn, type Ref } from "./il2.ts";
import { isTyped, type Signs } from "./marks.ts";
import { add, conj, length, qmul, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import type { Rgba } from "./mesh.ts";
import type { Double } from "./double.ts";
import { doubleOf } from "./copy.ts";
import { Hand } from "./fingers.ts";
import { Fist, SPARE } from "./fist.ts";
import { Screen } from "./screen.ts";
import { Scenery } from "./scenery.ts";
import { Sky } from "./sky.ts";
import { DANCE, EXTRA, PLACE, readDance, readExtra, readPlace, readTag, TAG } from "./share.ts";
import { Boards } from "./boards.ts";
import { Lamps } from "./lamps.ts";
import { Maps } from "./maps.ts";
import { Mic } from "./mic.ts";
import { basic, PACKS, Speaker, type Note } from "./speaker.ts";
import { hasPictures, Tf, transformOf } from "./unity.ts";
import { Watch } from "./watch.ts";
import { NECK, type Feature, type Palm, type Platform, type Player, type Pose, type Room, type Side, type Stance, type World } from "./world.ts";

const PHOTON = "Photon.Pun.PhotonNetwork", TABLE = "ExitGames.Client.Photon.Hashtable", CONTROLLER = "GorillaLocomotion.GTPlayer";
// Quest controllers as Unity numbers them.
const NODE = { left: 4, right: 5 };
/** Tap sounds of the game that fit a button. */
const TAPS = [67, 66, 8, 84];
/** Where the ball that presses buttons sits on the hand. The fingertip is there too when the game does not tell. */
const TIP: V3 = [0, -0.1, 0];
/** From the same spot to the nose. */
const NOSE: V3 = [0, 0.09, 0.17];
/** The list of players gets checked every half second. After that one player per frame gets a closer look. */
const SCAN = 500, DETAILS = 450, TALK = 130;
/** Maps where nothing carries you around and modes without gadgets. Only in these it means something when someone floats. The list comes from Twisty. */
const PLAIN = ["forest", "city", "cityNoBuildings", "forestWithCity", "basement", "canyon", "mountain", "cave", "mines", "attic", "mall", "ranked"], NORMAL = /^(Casual|Infection|Hunt|Paintbrawl|Ambush|Freeze Tag|Ghost Tag)$/;
/** Things that can hold someone in the air. */
const LIFTS = ["ForceVolume", "GorillaLocomotion.Swimming.WaterVolume", "GorillaTag.Gravity.BasicGravityZone", "BasicGravityZone", "GravityOverrideVolume", "GorillaLocomotion.Climbing.GorillaClimbable", "GliderHoldable", "HandHold"];
/** More things than this in one spot are too many to be sure. */
const CROWD = 48;
/** Cosmetics load a bit after someone joined. */
const PATIENCE = 15000;

interface Tracked {
  rig: Ref;
  /** Number of this player in the room. */
  actor: number;
  release: () => void;
  head: Tf | null;
  hands?: Tf[];
  since: number;
  readAt: number;
  talkAt: number;
  /** What the owned items say about the platform. Undefined until they are loaded. */
  items?: string | null;
  /** What you picked with the mute button of the menu and if the game took it. */
  wish?: boolean;
  agreed?: boolean;
  info: Player;
}

const FISTS = { left: Fist.of(SPARE.left)!, right: Fist.of(SPARE.right)! };
/** Where the palm is when only the controller is known. */
const LOOSE: Record<Side, V3> = { left: sub([0, -0.035, 0.045], FISTS.left.place([0, 0, 0], [0, 0, 0, 1]).pos), right: sub([0, -0.035, 0.045], FISTS.right.place([0, 0, 0], [0, 0, 0, 1]).pos) };

/** The real Gorilla Tag. Names change between updates so most things have a second way to get there. */
export class GorillaTag implements World {
  private tagger: Ref | null = null;
  private hands: Record<Side, Tf> | null = null;
  private tips: Record<Side, Tf | null> = { left: null, right: null };
  private camera: Tf | null = null;
  private mover: Ref | null = null;
  private poses: { left?: Pose; right?: Pose; head?: Pose | null; scale?: number } = {};
  private tracked = new Map<string, Tracked>();
  private order: Tracked[] = [];
  private turn = 0;
  private scanAt = 0;
  private askedAt = 0;
  private now = 0;
  private fps = 0;
  private sky = new Sky(() => {
    if (!this.inRoom()) return false;
    const me = this.me(), host = me && get(me, "IsMasterClient");
    return typeof host === "boolean" ? host : null;
  });
  /** One search through the map for everyone who needs something from it. */
  private maps = new Maps();
  private scenery = new Scenery(this.maps);
  private lamps = new Lamps();
  private boards = new Boards(this.maps);
  private speaker = new Speaker();
  private mic = new Mic(this.speaker);
  private screen = new Screen();

  // ---- you ----------------------------------------------------------------------------------------------------

  begin(now: number, fps: number): boolean {
    this.now = now;
    this.fps = fps;
    this.poses = {};
    if (!this.find()) return false;
    // Nobody looks at the players right now so there is no reason to spend time on them.
    if (now - this.askedAt < 2000) attempt("players", () => this.follow(now));
    this.maps.frame(now);
    return true;
  }

  private find(): boolean {
    if (this.hands?.left.alive && this.hands.right.alive && alive(this.tagger)) return true;
    this.hands = null;
    const tagger = single("GorillaTagger");
    if (!tagger) return false;
    if (!this.tagger?.equals(tagger)) { this.tagger = tagger; pin(tagger); }
    let left = transformOf(get(tagger, "leftHandTransform")), right = transformOf(get(tagger, "rightHandTransform")), from = "GorillaTagger";
    if (!left || !right) {
      const body = single(CONTROLLER);
      if (!body || !classOf(body).fn("GetControllerTransform", 1)) return false;
      left = transformOf(call(body, "GetControllerTransform", true));
      right = transformOf(call(body, "GetControllerTransform", false));
      from = "GTPlayer";
    }
    if (!left || !right) return false;
    this.hands = { left, right };
    this.camera = transformOf(get(tagger, "mainCamera")) ?? transformOf(get(tagger, "headCollider")) ?? attempt("camera", () => transformOf(need("UnityEngine.Camera").get("main"))) ?? null;
    this.tips = {
      left: attempt("fingertip", () => transformOf(get(tagger, "leftHandTriggerCollider"))) ?? null,
      right: attempt("fingertip", () => transformOf(get(tagger, "rightHandTriggerCollider"))) ?? null,
    };
    log(`hands from ${from} with ${this.camera ? "a" : "no"} camera and ${this.tips.left && this.tips.right ? "real" : "guessed"} fingertips`);
    return true;
  }

  hand(side: Side): Pose {
    const tf = this.hands![side];
    return (this.poses[side] ??= { pos: tf.position, rot: tf.rotation });
  }

  finger(side: Side): V3 {
    const hand = this.hand(side), size = this.scale(), tip = this.tips[side], held = this.fists.get(`me ${side}`)?.hand;
    if (tip?.alive) {
      // A finger that is closed around a knife still points for the menu.
      const real = (held?.closed && held.alive ? held.point() : null) ?? tip.position;
      if (length(sub(real, hand.pos)) < 0.35 * size) return real;
    }
    return this.ball(side);
  }

  ball(side: Side): V3 { const hand = this.hand(side); return add(hand.pos, rotate(hand.rot, times(TIP, this.scale()))); }

  head(): Pose | null {
    if (this.poses.head === undefined) this.poses.head = this.camera?.alive ? { pos: this.camera.position, rot: this.camera.rotation } : null;
    return this.poses.head;
  }

  scale(): number {
    return (this.poses.scale ??= attempt("size", () => {
      if (!alive(this.mover)) { this.mover = single(CONTROLLER); if (this.mover) pin(this.mover); }
      const size = this.mover ? get(this.mover, "scale", "nativeScale") : 1;
      return typeof size === "number" && size > 0.01 && size < 100 ? size : 1;
    }) ?? 1);
  }

  private poller: Ref | null = null;
  private buttons: ((side: Side) => boolean) | null = null;
  private buttonsAt = 0;

  /** Y on the left controller or B on the right one. */
  button(side: Side): boolean { this.checkButtons(); return this.buttons!(side); }

  primary(side: Side): boolean {
    this.checkButtons();
    const value = this.poller && get(this.poller, `${side}ControllerPrimaryButton`);
    return typeof value === "boolean" ? value : this.device?.(side, "PrimaryButton") ?? false;
  }

  private checkButtons() { if (this.poller ? !alive(this.poller) : !this.buttons || this.now > this.buttonsAt) this.findButtons(); }

  squeeze(side: Side): { grip: number; trigger: number } {
    this.checkButtons();
    const read = (name: string, button: string): number => {
      const value = this.poller && get(this.poller, `${side}Controller${name}`);
      return typeof value === "number" ? value : +(this.device?.(side, button) ?? false);
    };
    return { grip: read("GripFloat", "GripButton"), trigger: read("IndexFloat", "TriggerButton") };
  }

  stick(side: Side): { x: number; y: number; down: boolean } | null {
    return attempt("thumbstick", () => {
      this.checkButtons();
      const own = this.poller && get(this.poller, `${side}ControllerPrimary2DAxis`), at = Array.isArray(own) && own.length === 2 ? own : this.axis(side);
      return at && { x: at[0], y: at[1], down: this.device?.(side, "Primary2DAxisClick") ?? false };
    }) ?? null;
  }
  private axes: ((side: Side) => number[] | null) | null | undefined;
  private axis(side: Side): number[] | null {
    if (this.axes === undefined) {
      const devices = cls("UnityEngine.XR.InputDevices"), find = devices?.fn("GetDeviceAtXRNode", 1), read = devices?.fn("TryGetFeatureValue_Vector2f", 3), out = Memory.alloc(8);
      const usage = find && read ? newString("Primary2DAxis") : null; if (usage) pin(usage);
      this.axes = usage ? side => { const id = find!.call(null, NODE[side]).readU64(); return read!.call(null, id, usage, out) ? [out.readFloat(), out.add(4).readFloat()] : null; } : null;
    }
    return this.axes?.(side) ?? null;
  }

  double(key: string): Double | null {
    return attempt("copy of a gorilla", () => {
      const rig: Ref | null = (key === "me" ? get(this.tagger!, "offlineVRRig") : this.tracked.get(key)?.rig) ?? null;
      if (!alive(rig)) return null;
      const left = this.bones(key, "left"), right = this.bones(key, "right");
      return doubleOf(rig, { left, right });
    }) ?? null;
  }

  private device: ((side: Side, button: string) => boolean) | null = null;
  /** Straight from Unity for when the game's own input class cannot be used. */
  private findDevice() {
    const devices = cls("UnityEngine.XR.InputDevices"), find = devices?.fn("GetDeviceAtXRNode", 1), read = devices?.fn("TryGetFeatureValue_bool", 3);
    if (this.device || !find || !read) return;
    const texts = new Map<string, Ref>(), out = Memory.alloc(8);
    this.device = (side, button) => attempt("xr button", () => {
      let usage = texts.get(button);
      if (!usage) { texts.set(button, usage = newString(button)); pin(usage); }
      const id = find.call(null, NODE[side]).readU64();
      out.writeU8(0);
      return read.call(null, id, usage, out) && out.readU8() !== 0;
    }) ?? false;
  }

  private findButtons() {
    this.buttonsAt = this.now + 5000;
    this.poller = single("ControllerInputPoller");
    this.findDevice();
    const names = { left: "leftControllerSecondaryButton", right: "rightControllerSecondaryButton" };
    const klass = this.poller && classOf(this.poller), left = klass?.getter(names.left), right = klass?.getter(names.right);
    if (this.poller && left && right) {
      const poller = this.poller;
      pin(poller);
      this.buttons = side => (side === "left" ? left : right)(poller) === true;
      log("buttons from ControllerInputPoller");
      return;
    }
    this.poller = null;
    if (this.buttons) return;
    const device = this.device;
    if (device) {
      this.buttons = side => device(side, "SecondaryButton");
      log("buttons from UnityEngine.XR");
    } else { this.buttons = () => false; log("! no way to read the buttons"); }
  }

  touching(side: Side): boolean | null {
    const now = attempt("hand touch", () => { this.scale(); return this.mover && classOf(this.mover).fn("IsHandTouching", 1) ? call(this.mover, "IsHandTouching", side === "left") : null; });
    return typeof now === "boolean" ? now : null;
  }

  private ray: { fn: Fn; out: NativePointer; at: number; tail: number[] } | null | undefined;
  private findRay() {
    if (this.ray !== undefined) return this.ray;
    const V = "UnityEngine.Vector3", start = [V, V, "UnityEngine.RaycastHit&", "System.Single", "System.Int32"], physics = cls("UnityEngine.Physics");
    // The last number makes it ignore invisible trigger zones.
    const long = physics?.fn("Raycast", [...start, "UnityEngine.QueryTriggerInteraction"]), fn = long ?? physics?.fn("Raycast", start);
    return (this.ray = fn ? { fn, out: Memory.alloc(64), at: cls("UnityEngine.RaycastHit")?.offset("m_Distance") ?? 28, tail: long ? [1] : [] } : null);
  }

  /** Default and the layer of the game's own ground. Only used when the game does not say what you can touch. */
  private static GROUND = 1 | (1 << 9);

  wall(from: V3, direction: V3, far: number): number | null {
    return attempt("wall check", () => {
      const ray = this.findRay();
      if (!ray) return null;
      this.scale();
      const mask = this.mover ? inside(this.mover, ["locomotionEnabledLayers"], "m_Mask") : 0;
      return ray.fn.call(null, from, direction, ray.out, far, mask || GorillaTag.GROUND, ...ray.tail) === true ? ray.out.add(ray.at).readFloat() : far;
    }) ?? null;
  }

  rays() {
    const ray = this.findRay();
    if (!ray) return null;
    const hit = cls("UnityEngine.RaycastHit"), mask = this.mover ? inside(this.mover, ["locomotionEnabledLayers"], "m_Mask") : 0;
    return { method: ray.fn.method.handle, mask: mask || GorillaTag.GROUND, point: hit?.offset("m_Point") ?? 0, normal: hit?.offset("m_Normal") ?? 12, distance: ray.at };
  }

  buzz(side: Side) { attempt("haptics", () => call(this.tagger!, "StartVibration", side === "left", 0.4, 0.05)); }

  /** A local tap sound that only you hear. */
  click(sound: number, side: Side, note: Note = "press") {
    const pack = PACKS[sound - TAPS.length];
    // Only our newest pack has a sound for everything.
    const plain = basic(note), own = pack === "Crystal" ? note : plain;
    if (pack && own && this.can("sounds") && this.speaker.play(pack, own)) return;
    if (!plain) return;
    attempt("click sound", () => {
      const rig = get(this.tagger!, "offlineVRRig");
      if (alive(rig)) call(rig, "PlayHandTapLocal", TAPS[sound] ?? TAPS[0], side === "left", 0.15);
    });
  }

  ring(id: string, make: () => Float32Array, rate: number, loud: number) { if (this.can("sounds")) this.speaker.ring(id, make, rate, loud); }
  prepare(sound: number, note: Note, data: Float32Array) { const pack = PACKS[sound - TAPS.length]; if (pack === "Crystal" && this.can("sounds")) this.speaker.prepare(pack, note, data); }

  // ---- players ------------------------------------------------------------------------------------------------

  players(): Player[] {
    // Asking keeps the list going. The first time it has to be filled right away.
    if (this.now - this.askedAt >= 2000) { this.scan(this.now); for (const t of this.order) this.details(t, this.now); }
    this.askedAt = this.now;
    return this.order.map(t => t.info);
  }

  above(key: string): V3 | null {
    const body = this.body(key);
    return body && add(body.pos, [0, 0.42 * body.size, 0]);
  }

  private skull(t: Tracked): Tf | null {
    if (t.head?.alive) return t.head;
    t.head?.release();
    const head = get(t.rig, "head"), target = head && get(head, "rigTarget");
    return (t.head = transformOf(target) ?? transformOf(get(t.rig, "headMesh")) ?? transformOf(t.rig));
  }

  body(key: string): { pos: V3; size: number } | null {
    const t = this.tracked.get(key);
    if (!t || !alive(t.rig)) return null;
    const head = this.skull(t), size = get(t.rig, "scaleFactor");
    return head && { pos: head.position, size: typeof size === "number" && size > 0 ? size : 1 };
  }

  /** Both hands or whatever there is of them. */
  private palms(t: Tracked): Tf[] {
    if (t.hands?.some(h => !h.alive)) { for (const h of t.hands) h.release(); t.hands = undefined; }
    return (t.hands ??= ["leftHand", "rightHand"].map(n => { const map = get(t.rig, n); return map ? transformOf(get(map, "rigTarget")) : null; }).filter((h): h is Tf => !!h));
  }

  arms(key: string): V3[] | null {
    return attempt("hands", () => {
      const t = this.tracked.get(key), all = t && !t.info.local && alive(t.rig) ? this.palms(t) : [];
      return all.length ? all.map(h => h.position) : null;
    }) ?? null;
  }

  stance(key: string): Stance | null {
    return attempt("how they stand", () => {
      const t = this.tracked.get(key);
      if (!t || !alive(t.rig)) return null;
      const spine = this.spine(key, t.rig), head = spine && this.skull(t);
      if (!head) return null;
      const size = get(t.rig, "scaleFactor"), hands = this.palms(t);
      return {
        root: { pos: spine.position, rot: spine.rotation }, head: { pos: head.position, rot: head.rotation },
        hands: hands.length ? hands.map(h => h.position) : null, size: typeof size === "number" && size > 0 ? size : 1, raw: t.info.local ? null : place(get(t.rig, "syncPos")),
      };
    }) ?? null;
  }

  carried(key: string): boolean {
    return attempt("who gets carried", () => {
      const rig = this.tracked.get(key)?.rig;
      if (!alive(rig)) return false;
      for (const name of ["grabbedRopeIndex", "mountedMovingSurfaceId"]) { const v = get(rig, name); if (typeof v === "number" && v >= 0) return true; }
      const board = get(rig, "hoverboardVisual");
      if (alive(board) && get(board, "IsHeld") === true) return true;
      return ["leftHandLink", "rightHandLink"].some(name => { const link = get(rig, name); return alive(link) && !!classOf(link).fn("IsLinkActive", 0) && call(link, "IsLinkActive") === true; });
    }) ?? false;
  }

  /** Numbers of the maps without anything special. */
  private quiets: Set<number> | null = null;
  private calm = { at: 0, mode: false as boolean | null, zone: -1 };
  plain(key: string): boolean | null {
    return attempt("which map", () => {
      const zoneOf = (rig: Ref | null | undefined) => { const z = alive(rig) ? get(rig, "zoneEntity") : null, n = alive(z) ? get(z, "currentZone") : null; if (alive(z)) this.quiets ??= new Set(PLAIN.map(name => classOf(z).option("currentZone", name) ?? cls("GTZone")?.enumValue(name)).filter((v): v is number => v !== undefined)); return typeof n === "number" ? n : null; };
      if (this.now - this.calm.at > 1000) {
        const net = this.net(), mode = this.inRoom() ? modeName((net && get(net, "GameModeString")) || "") : "Casual", grey = single("GreyZoneManager");
        this.calm = { at: this.now, mode: grey && get(grey, "GreyZoneActive") === true ? false : mode === "Unknown" ? null : NORMAL.test(mode), zone: zoneOf(get(this.tagger!, "offlineVRRig")) ?? -1 };
      }
      const { mode, zone } = this.calm;
      if (!mode) return mode;
      const theirs = zoneOf(this.tracked.get(key)?.rig);
      return theirs === null || zone < 0 || !this.quiets?.size ? null : theirs === zone && this.quiets.has(zone);
    }) ?? null;
  }

  private probe: ((pos: V3, radius: number, mask: number) => boolean) | null | undefined;
  /** The game's own way to ask if something solid is close. */
  private findProbe() {
    if (this.probe !== undefined) return this.probe;
    const P = cls("UnityEngine.Physics"), start = ["UnityEngine.Vector3", "System.Single"], long = P?.fn("CheckSphere", [...start, "System.Int32", "UnityEngine.QueryTriggerInteraction"]), short = long ? null : P?.fn("CheckSphere", [...start, "System.Int32"]);
    if (long) return (this.probe = (p, r, m) => long.call(null, p, r, m, 1) !== true);
    if (short) return (this.probe = (p, r, m) => short.call(null, p, r, m) !== true);
    const touch = this.findTouch();
    if (touch) return (this.probe = (p, r, m) => touch(p, r, m, 1) === 0);
    log("the game does not tell what is close so rays have to do it");
    // Straight lines miss thin things so there are a few more of them.
    const ways = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x, y, z] as V3))).filter(d => d.some(Boolean)).map(d => times(d, 1 / Math.hypot(...d)));
    return (this.probe = this.findRay() ? (p, r) => ways.every(d => (this.wall(p, d, r) ?? 0) >= r - 0.001) : null);
  }

  clear(pos: V3, radius: number): boolean | null {
    return attempt("space check", () => {
      const probe = this.findProbe();
      if (!probe) return null;
      this.scale();
      return probe(pos, radius, (this.mover ? inside(this.mover, ["locomotionEnabledLayers"], "m_Mask") : 0) || GorillaTag.GROUND);
    }) ?? null;
  }

  /** Fills found with everything that a ball touches and says how much that is. */
  private touch: ((pos: V3, radius: number, mask: number, zones: number) => number) | null | undefined;
  private found: Ref | null = null;
  private findTouch() {
    if (this.touch !== undefined) return this.touch;
    const P = cls("UnityEngine.Physics"), start = ["UnityEngine.Vector3", "System.Single"], end = ["System.Int32", "UnityEngine.QueryTriggerInteraction"];
    // The game uses the first one for its own hands and it makes no garbage.
    const quick = P?.fn("OverlapSphereNonAlloc", [...start, "UnityEngine.Collider[]", ...end]), slow = quick ? null : P?.fn("OverlapSphere", [...start, ...end]);
    if (quick) { const room = this.found = shelf("UnityEngine.Collider", CROWD + 1); pin(room); return (this.touch = (p, r, m, k) => quick.call(null, p, r, room, m, k) as number); }
    return (this.touch = slow ? (p, r, m, k) => { this.found = slow.call(null, p, r, m, k) as Ref | null; return this.found ? lengthOf(this.found) : 0; } : null);
  }

  private lifts: Ref[] | null = null;
  ground(pos: V3, radius: number): { lift: boolean; fast: boolean } | null {
    return attempt("ground check", () => {
      const touch = this.findTouch();
      if (!touch) return null;
      // Every layer and the invisible zones as well.
      const n = touch(pos, radius, -1, 2), found = this.found;
      if (!found || !n) return { lift: false, fast: false };
      if (n > CROWD) return { lift: true, fast: true };
      this.lifts ??= LIFTS.map(name => cls(name)?.typeObject).filter((t): t is Ref => !!t);
      const floor = cls("GorillaSurfaceOverride"), gorilla = cls("VRRig")?.typeObject, free = pin(found), out = { lift: false, fast: false };
      try {
        for (let i = 0; i < n; i++) {
          const thing = entry(found, i);
          if (!alive(thing)) continue;
          const own = classOf(thing), one = own.fn("GetComponentInParent", ["System.Type"]), two = one ? null : own.fn("GetComponentInParent", ["System.Type", "System.Boolean"]), just = own.fn("GetComponent", ["System.Type"]);
          const has = (type: Ref) => alive(one ? one.call(thing, type) : two ? two.call(thing, type, false) : just?.call(thing, type) ?? null);
          if (!one && !two && !just) return null;
          // Hands of gorillas can be held too but not by the one that they belong to.
          if (!out.lift) out.lift = this.lifts.some(has) && !(gorilla && has(gorilla));
          if (!out.fast && floor && just) { const s = just.call(thing, floor.typeObject); out.fast = alive(s) && Number(get(s, "extraVelMaxMultiplier") ?? 1) > 1; }
          if (out.lift && out.fast) break;
        }
      } finally { free(); }
      return out;
    }) ?? null;
  }

  jump(key: string): number | null {
    return attempt("jump limit", () => {
      const mode = single("GorillaGameManager"), slow = mode && get(mode, "slowJumpLimit"), fast = mode && get(mode, "fastJumpLimit");
      if (typeof slow !== "number" || typeof fast !== "number") return null;
      const least = Math.max(slow, 6.5), most = Math.max(fast, least), net = this.net(), name = modeName((net && get(net, "GameModeString")) || "");
      // Whoever is it may be faster. The other modes have their own rules so they get the higher one.
      return name === "Casual" || (name === "Infection" && this.tagged(key) === false) ? least : most;
    }) ?? null;
  }

  taggedBy(key: string): number | null {
    const rig = this.tracked.get(key)?.rig, n = attempt("who tagged them", () => (alive(rig) ? get(rig, "taggedById") : null));
    return typeof n === "number" && n > 0 ? n : null;
  }

  borrowed(key: string): boolean | null {
    return attempt("cosmetic check", () => {
      const t = this.tracked.get(key);
      if (!t || !alive(t.rig) || this.now - t.since < PATIENCE || get(t.rig, "InitializedCosmetics", "initializedCosmetics") !== true) return null;
      const set = get(t.rig, "cosmeticSet"), ask = classOf(t.rig).fn("IsItemAllowed", ["System.String"]), items = set && column(get(set, "items"), "itemName");
      // The game trades these in the shop so there anybody can wear anything.
      if (!ask || !items || get(t.rig, "inTryOnRoom") === true) return null;
      return items.some((name: string) => !/^(null|nothing|none)$/i.test(name) && ask.call(t.rig, newString(name)) === false);
    }) ?? null;
  }

  /** How the hand of a gorilla sits on the controller. Everyone has the same gorilla so your own one tells. */
  private fits: Partial<Record<Side, { rot: Quat; pos: V3; count: number }>> = {};
  private own: Partial<Record<Side, Tf>> = {};
  private learn(side: Side) {
    const rig = get(this.tagger!, "offlineVRRig");
    if (!alive(rig)) return;
    let tf = this.own[side];
    if (!tf?.alive) { tf?.release(); const map = get(rig, side === "left" ? "leftHand" : "rightHand"); tf = (map && transformOf(get(map, "rigTarget"))) ?? undefined; if (!tf) return; this.own[side] = tf; }
    const hand = this.hand(side), back = conj(tf.rotation), rot = qmul(back, hand.rot), pos = times(rotate(back, sub(hand.pos, tf.position)), 1 / this.scale()), old = this.fits[side];
    // A hand on a wall is not where the controller is.
    if (length(pos) > 0.35 || this.touching(side)) return;
    const k = old ? Math.max(0.03, 1 / (old.count + 1)) : 1;
    this.fits[side] = old ? { rot: toward(old.rot, rot, k), pos: add(old.pos, times(sub(pos, old.pos), k)), count: old.count + 1 } : { rot, pos, count: 1 };
  }

  grasp(key: string, side: Side): Pose | null {
    return attempt("grip", () => {
      if (!this.arms(key)) return null;
      const t = this.tracked.get(key)!, tf = t.hands?.length === 2 ? t.hands[side === "left" ? 0 : 1] : null;
      if (!tf) return null;
      if ((this.fits[side]?.count ?? 0) < 60) this.learn(side);
      const fit = this.fits[side];
      if (!fit || fit.count < 5) return null;
      const size = get(t.rig, "scaleFactor"), rot = tf.rotation;
      return { pos: add(tf.position, rotate(rot, times(fit.pos, typeof size === "number" && size > 0 ? size : 1))), rot: qmul(rot, fit.rot) };
    }) ?? null;
  }

  private fists = new Map<string, { rig: Ref; hand: Hand | null; at: number }>();
  /** The bones of a hand. It gets looked up once and then stays. */
  private bones(key: string, side: Side): Hand | null {
    const id = `${key} ${side}`, rig: Ref | null = (key === "me" ? get(this.tagger!, "offlineVRRig") : this.tracked.get(key)?.rig) ?? null; let f = this.fists.get(id);
    if (f && (!alive(rig) || !f.rig.equals(rig) || (f.hand ? !f.hand.alive : this.now - f.at > 5000))) { f.hand?.release(); this.fists.delete(id); f = undefined; }
    if (!alive(rig)) return null;
    if (!f) {
      const factor = get(rig, "scaleFactor"), hand = attempt("finger bones", () => Hand.find(rig, side, typeof factor === "number" && factor > 0 ? factor : 1)) ?? null, tip = this.tips[side];
      if (hand && key === "me" && tip?.alive) attempt("finger button", () => hand.learn(tip));
      this.fists.set(id, f = { rig, hand, at: this.now });
    }
    return f.hand;
  }

  palm(key: string, side: Side): Palm | null {
    return attempt("palm", () => {
      const h = this.bones(key, side), factor = h && get(h.rig, "scaleFactor"), size = typeof factor === "number" && factor > 0 ? factor : 1;
      if (h) return { pos: h.palm.position, rot: h.palm.rotation, size, fist: h.fist, real: true };
      // Then it only sits close to the hand.
      const hand = key === "me" ? this.hand(side) : this.grasp(key, side), big = key === "me" ? this.scale() : this.body(key)?.size ?? 1;
      return hand && { pos: add(hand.pos, rotate(hand.rot, times(LOOSE[side], big))), rot: hand.rot, size: big, fist: FISTS[side], real: false };
    }) ?? null;
  }

  curl(key: string, side: Side, fingers: V3 | null) {
    attempt("fingers", () => {
      const h = fingers ? this.bones(key, side) : this.fists.get(`${key} ${side}`)?.hand, tip = this.tips[side];
      if (!h?.alive || (!fingers && !h.closed)) return;
      h.close(fingers);
      // Buttons of the game still get pressed with the finger that you really point with.
      const at = key === "me" && tip?.alive ? h.point() : null;
      if (at) tip!.position = at;
    });
  }

  private spines = new Map<string, { rig: Ref; root: Tf }>();
  /** What the whole gorilla turns around. */
  private spine(key: string, rig: Ref | null): Tf | null {
    let spine = this.spines.get(key);
    if (spine && (!alive(rig) || !spine.rig.equals(rig) || !spine.root.alive)) { spine.root.release(); this.spines.delete(key); spine = undefined; }
    if (!alive(rig)) return null;
    if (!spine) {
      const root = transformOf(rig);
      if (!root) return null;
      this.spines.set(key, spine = { rig, root });
    }
    return spine.root;
  }
  back(key: string): (Pose & { size: number }) | null {
    return attempt("back", () => {
      const rig: Ref | null = (key === "me" ? get(this.tagger!, "offlineVRRig") : this.tracked.get(key)?.rig) ?? null, root = this.spine(key, rig);
      if (!root || !rig) return null;
      const factor = get(rig, "scaleFactor"), size = typeof factor === "number" && factor > 0 ? factor : 1, rot = root.rotation;
      return { pos: add(root.position, rotate(rot, times(NECK, size))), rot, size };
    }) ?? null;
  }

  nose(key: string): { pos: V3; size: number } | null {
    const b = this.back(key);
    return b && { pos: add(b.pos, rotate(b.rot, times(sub(NOSE, NECK), b.size))), size: b.size };
  }

  private watch = new Watch();
  private listening = false;
  /** Which menu messages came from which player. The numbers of the players start over in every room. */
  private sent = { room: "", codes: new Map<number, Set<number>>() };

  listen(on: boolean) {
    if (on === this.listening) return;
    this.listening = on;
    if (on) this.watch.start(); else { this.watch.stop(); this.sent.codes.clear(); }
  }

  private hear() {
    if (!this.listening) return;
    const net = this.net(), room = String((net && this.inRoom() && get(net, "RoomName")) || ""), client: Ref | undefined = cls(PHOTON)?.get("NetworkingClient");
    if (room !== this.sent.room) { this.sent.room = room; this.sent.codes.clear(); }
    this.watch.take((from, sender, code) => {
      // Voice chat has its own connection with other numbers.
      if (!room || !client || !from.equals(client)) return;
      const codes = this.sent.codes.get(sender) ?? new Set<number>();
      this.sent.codes.set(sender, codes.add(code));
    });
  }

  signs(key: string): Signs | null {
    return attempt("mod marks", () => {
      const t = this.tracked.get(key);
      if (!t || !alive(t.rig)) return null;
      const owner = get(t.rig, "Creator", "creator") ?? null, table = this.table(this.photon(owner));
      if (!table) return null;
      // Your own name tells if the names still work the way they always did.
      const raw = (p: Ref | null) => String((p && get(p, "NickName")) || ""), me = this.me();
      return { keys: names(table), codes: [...(this.sent.codes.get(t.actor) ?? [])], name: me && isTyped(raw(me)) ? raw(owner) : undefined };
    }) ?? null;
  }

  /** The network's own side of a player. */
  private photon(owner: Ref | null): Ref | null {
    return owner && (get(owner, "PlayerRef") ?? (classOf(owner).fn("GetPlayerRef", 0) ? call(owner, "GetPlayerRef") : null) ?? null);
  }
  /** What a player told the room about itself. */
  private table(photon: Ref | null): Ref | null { return (photon && get(photon, "CustomProperties")) || null; }

  announce(text: string | null, name = TAG): boolean {
    return attempt("share", () => {
      const me: Ref | null = cls(PHOTON)?.get("LocalPlayer") ?? this.photon(this.me()), table = this.table(me);
      if (!me || !table) return false;
      if (textOf(table, name) === text) return true;
      const room = this.inRoom(), key = newString(name), keep = [pin(key)];
      try {
        // Outside of a room there is nobody to tell so it just has to be gone before the next one.
        if (!room) { if (text === null) call(table, "Remove", key); return textOf(table, name) === text; }
        // Every new object gets held right away because the next one could make the game clean up.
        const T = need(TABLE), change = T.alloc(); keep.push(pin(change));
        const value = text === null ? null : newString(text); if (value) keep.push(pin(value));
        const send = classOf(me).all("SetCustomProperties").find(f => f.kinds.every(k => k === "ref"));
        T.fn(".ctor", 0)!.call(change);
        call(change, "set_Item", key, value);
        send?.call(me, change, ...send.kinds.slice(1).map(() => null));
        // It only counts when the answer is back.
        return textOf(table, name) === text;
      } finally { for (const free of keep) free(); }
    }) ?? false;
  }

  note(key: string, name: string): string | null {
    return attempt("notes of others", () => { const t = this.tracked.get(key); return t && !t.info.local && alive(t.rig) && this.inRoom() ? textOf(this.table(this.photon(get(t.rig, "Creator", "creator") ?? null)), name) : null; }) ?? null;
  }
  actor(key: string): number | null {
    if (key !== "me") return this.tracked.get(key)?.actor || null;
    return attempt("own number", () => { for (const me of [cls(PHOTON)?.get("LocalPlayer"), this.me()]) { const n = me && get(me, "ActorNumber"); if (typeof n === "number" && n > 0) return n; } return null; }) ?? null;
  }

  private tags: { at: number; who: Set<number> | null } = { at: 0, who: null };
  /** Numbers of everyone who is it. Null when this mode has no tagging. */
  private taggers(): Set<number> | null {
    if (this.now - this.tags.at < 150) return this.tags.who;
    const who = attempt("tagged players", () => {
      if (!this.inRoom()) return null;
      const mode = single("GorillaGameManager");
      if (!mode || !classOf(mode).getter("currentInfected")) return null;
      const one = get(mode, "isCurrentlyTag"), it: Ref | null = get(mode, "currentIt") ?? null;
      // With only a few players one is it. With more it is an infection and the old value stays behind.
      const all = [...(one === false ? [] : [it]), ...(one === true ? [] : list(get(mode, "currentInfected")))];
      return new Set(all.filter((p): p is Ref => !!p).map(p => get(p, "ActorNumber") as number));
    }) ?? null;
    this.tags = { at: this.now, who };
    return who;
  }

  tagged(key: string): boolean | null {
    const who = this.taggers();
    if (!who) return null;
    if (key !== "me") { const t = this.tracked.get(key); return t ? who.has(t.actor) : null; }
    const me = attempt("you", () => this.me());
    return me ? who.has(get(me, "ActorNumber")) : null;
  }

  /** The same path as a real hand tag: LocalCanTag, LocalTag and the game mode's ReportTag RPC. */
  tag(key: string): boolean {
    return attempt("tag player", () => {
      if (!this.inRoom()) return false;
      const t = this.tracked.get(key);
      if (!t || t.info.local || !alive(t.rig)) return false;
      const target = get(t.rig, "Creator", "creator") ?? null;
      const mode = single("GorillaGameManager");
      const net = this.net();
      const me = (net && get(net, "LocalPlayer")) ?? cls(PHOTON)?.get("LocalPlayer") ?? this.me() ?? null;
      if (!target || !alive(target) || !mode || !me) return false;
      if (target.equals?.(me)) return false;
      const klass = classOf(mode), can = klass.fn("LocalCanTag", 2), local = klass.fn("LocalTag", 4);
      if (!can || !local || can.call(mode, me, target) !== true) return false;
      let report: Fn | null = null;
      for (const name of ["GorillaGameModes.GameMode", "GameMode"]) {
        const k = cls(name);
        if (!k) continue;
        report = k.all("ReportTag").find(f => f.kinds.length === 1) ?? k.fn("ReportTag", 1);
        if (report) break;
      }
      if (!report) return false;
      local.call(mode, target, me, true, false);
      if (report.isStatic) report.call(null, target); else report.call(mode, target);
      return true;
    }) ?? false;
  }

  /** Does a small part of the work in every frame so a full room causes no hitch. */
  private follow(now: number) {
    if (now >= this.scanAt) { this.scan(now); return; }
    for (let i = 0; i < this.order.length; i++) {
      const t = this.order[(this.turn + i) % this.order.length];
      if (now < t.talkAt && now < t.readAt) continue;
      this.turn = (this.turn + i + 1) % this.order.length;
      if (!alive(t.rig)) { this.scanAt = 0; return; }
      if (now >= t.readAt) this.details(t, now); else this.talk(t, now);
      return;
    }
  }

  private rigs(): Ref[] {
    const cache = cls("VRRigCache");
    if (cache) {
      // The empty list is a real answer. Undefined means that this version has another name for it.
      const rigOf = (r: Ref): Ref | null => (classOf(r).getter("playerColor") ? r : get(r, "Rig", "vrrig") ?? null);
      for (const name of ["ActiveRigs", "m_activeRigs"]) if (cache.getter(name)) return list(cache.get(name)).map(rigOf).filter((r): r is Ref => !!r);
    }
    const parent = single("GorillaParent");
    return parent ? list(get(parent, "vrrigs")) : [];
  }

  private me(): Ref | null {
    const net = this.net();
    if (!net) return null;
    return get(net, "LocalPlayer") ?? (classOf(net).fn("GetLocalPlayer", 0) ? call(net, "GetLocalPlayer") : null) ?? null;
  }

  private scan(now: number) {
    this.scanAt = now + SCAN;
    attempt("menu messages", () => this.hear());
    const mine: Ref | null = get(this.tagger!, "offlineVRRig") ?? null, seen: Tracked[] = [];
    const rigs = this.rigs().filter(alive);
    if (alive(mine) && !rigs.some(r => r.equals(mine))) rigs.unshift(mine);
    for (const rig of rigs) {
      const local = !!mine && rig.equals(mine);
      let actor = 0;
      if (!local) {
        // Free rigs wait for the next player and have no owner.
        const owner = get(rig, "Creator", "creator");
        if (!owner || get(rig, "isOfflineVRRig") === true || get(owner, "IsLocal") === true) continue;
        actor = get(owner, "ActorNumber") ?? 0;
      }
      const key = local ? "me" : `${rig}/${actor}`;
      let t = this.tracked.get(key);
      if (t && !t.rig.equals(rig)) { this.drop(key, t); t = undefined; }
      if (!t) {
        t = { rig, actor, release: pin(rig), head: null, since: now, readAt: 0, talkAt: 0, info: {
          key, id: "", rev: 0, name: "", color: [1, 1, 1, 1], code: "", local, host: false, platform: null, fps: null, ping: null, talking: false, muted: null, client: null } };
        this.tracked.set(key, t);
      }
      seen.push(t);
    }
    for (const [key, t] of this.tracked) if (!seen.includes(t)) this.drop(key, t);
    this.order = seen.sort((a, b) => +b.info.local - +a.info.local);
  }

  private drop(key: string, t: Tracked) {
    this.tracked.delete(key);
    t.release();
    t.head?.release();
    for (const h of t.hands ?? []) h.release();
    this.spines.get(key)?.root.release();
    this.spines.delete(key);
    // Someone else gets this gorilla next so its fingers have to be normal again.
    for (const side of ["left", "right"]) { const f = this.fists.get(`${key} ${side}`); if (!f) continue; this.fists.delete(`${key} ${side}`); if (f.hand?.alive) attempt("fingers", () => f.hand!.close(null)); f.hand?.release(); }
  }

  private details(t: Tracked, now: number) {
    t.readAt = now + DETAILS;
    const { rig, info } = t, owner: Ref | null = info.local ? this.me() : get(rig, "Creator", "creator") ?? null, box: Ref | null = this.box(rig);
    const channel: number[] = get(rig, "playerColor") ?? [1, 1, 1, 1], color = channel.slice(0, 3).map(v => Math.max(0, Math.min(1, v)));
    const stat = (name: string) => { const v = box ? inside(box, ["PlayerStats", "m_playerStats"], name) : undefined; return typeof v === "number" && v > 0 ? Math.round(v) : null; };
    const fps = get(rig, "fps"), next: Partial<Player> = {
      id: String((owner && get(owner, "UserId")) || ""),
      name: String(get(rig, "playerNameVisible") || (owner && get(owner, "NickName")) || "").replace(/<[^>]*>/g, "").trim().slice(0, 20),
      color: [color[0], color[1], color[2], 1] as Rgba, code: color.map(v => Math.round(v * 9)).join(" "),
      host: !!owner && get(owner, "IsMasterClient") === true && !!this.inRoom(),
      fps: info.local ? this.fps : stat("FPS") ?? (typeof fps === "number" && fps > 0 ? fps : null), ping: info.local ? this.ping() : stat("Ping"),
      muted: info.local ? null : this.muteState(t, box), client: attempt("client tag", () => { const table = this.inRoom() ? this.table(this.photon(owner)) : null, user = table && readTag(textOf(table, TAG)); if (!user) return null; const fix = user.knife && readPlace(textOf(table, PLACE)); if (fix) user.knife!.fix = fix; const dance = readDance(textOf(table, DANCE)); return { ...user, ...readExtra(textOf(table, EXTRA)), ...(dance ? { dance } : {}) }; }) ?? null,
    };
    next.platform = this.platform(t, owner, next.fps ?? null, now);
    this.apply(info, next);
    this.talk(t, now);
  }

  private apply(info: Player, next: Partial<Player>) {
    let changed = false;
    for (const key of Object.keys(next) as (keyof Player)[]) if (JSON.stringify(info[key]) !== JSON.stringify(next[key])) { (info as any)[key] = next[key]; changed = true; }
    if (changed) info.rev++;
  }

  private talk(t: Tracked, now: number) {
    t.talkAt = now + TALK;
    const talking = attempt("voice", () => {
      if (t.info.local) {
        const net = this.net(), mic = net && this.inRoom() ? get(net, "LocalRecorder", "localRecorder") : null;
        return alive(mic) && get(mic, "IsCurrentlyTransmitting") === true;
      }
      const box = this.box(t.rig), voice = box && get(box, "Voice");
      if (alive(voice) && get(voice, "IsSpeaking") === true) return true;
      const loud = get(t.rig, "SpeakingLoudness"), limit = get(t.rig, "replacementVoiceLoudnessThreshold");
      return typeof loud === "number" && typeof limit === "number" && loud > limit;
    }) ?? false;
    if (talking !== t.info.talking) { t.info.talking = talking; t.info.rev++; }
  }

  private box(rig: Ref): Ref | null {
    const box = get(rig, "rigContainer");
    if (alive(box)) return box;
    const kind = cls("RigContainer"), take = kind && classOf(rig).fn("GetComponent", ["System.Type"]), other = take ? take.call(rig, kind!.typeObject) : null;
    return alive(other) ? other : null;
  }

  private platform(t: Tracked, owner: Ref | null, fps: number | null, now: number): Platform | null {
    // The menu only runs on a headset.
    if (t.info.local) return { name: "Quest", sure: true };
    if (t.info.platform?.sure) return t.info.platform;
    const net = this.net(), ask = net && classOf(net).fn("GetPlayerPlatform", 1);
    const known = owner && ask ? platformName(attempt("platform", () => ask.call(net, owner)) ?? "") : null;
    if (known) return { name: known, sure: true };
    // Everything below is a good guess and shows up with a question mark.
    if (t.items === undefined && get(t.rig, "InitializedCosmetics", "initializedCosmetics") !== false) {
      const owned = get(t.rig, "_playerOwnedCosmetics", "concatStringOfCosmeticsAllowed");
      if (owned != null) t.items = platformFromItems(typeof owned === "string" ? [owned] : strings(owned));
    }
    if (t.items === undefined && now - t.since < PATIENCE) return null;
    if (t.items) return { name: t.items, sure: false };
    const ranked = (get(t.rig, "currentRankedSubTierPC") ?? 0) > 0 && !((get(t.rig, "currentRankedSubTierQuest") ?? 0) > 0);
    return { name: (fps ?? 0) > 125 || ranked ? "PC" : "Quest", sure: false };
  }

  private isMuted(box: Ref | null): boolean | null {
    if (!box) return null;
    const ask = classOf(box).fn("IsMutedFor", 1), manual = ask?.option(0, "Manual");
    const muted = ask && manual !== undefined ? ask.call(box, manual) : get(box, "Muted");
    return typeof muted === "boolean" ? muted : null;
  }

  /**
   * Same thing as the mute button on the board. Only you stop hearing them.
   * A board that is not loaded can take the press and do nothing so the voice always gets told too.
   */
  mute(key: string, value: boolean): boolean {
    const t = this.tracked.get(key);
    if (!t || t.info.local || !alive(t.rig)) return false;
    const pressed = attempt("mute on the board", () => this.press(t, value)) ?? false;
    const told = attempt("mute the voice", () => {
      const box = this.box(t.rig), quiet = box && classOf(box).fn("SetMuted", 2), manual = quiet?.option(0, "Manual");
      if (!box) return false;
      set(box, "hasManualMute", true);
      let ok = true;
      if (quiet && manual !== undefined) quiet.call(box, manual, value); else ok = set(box, "Muted", value);
      attempt("refresh voice", () => classOf(box).fn("RefreshVoiceChat", 0)?.call(box));
      return ok;
    }) ?? false;
    const silent = this.silence(t, value), state = attempt("mute check", () => this.isMuted(this.box(t.rig))) ?? null;
    log(`${value ? "mute" : "unmute"}: board ${pressed} voice ${told} sound ${silent} the game says ${state}`);
    if (!pressed && !told && !silent) return false;
    t.wish = value;
    t.agreed = state === value;
    // The menu shows it right away.
    this.apply(t.info, { muted: value });
    t.readAt = 0;
    return true;
  }

  private press(t: Tracked, value: boolean): boolean {
    const owner = get(t.rig, "Creator", "creator"), actor = owner && get(owner, "ActorNumber");
    for (const line of list(cls("GorillaScoreboardTotalUpdater")?.get("allScoreboardLines"))) {
      const player = alive(line) && get(line, "linePlayer");
      if (!player || get(player, "ActorNumber") !== actor || !alive(get(line, "playerVRRig"))) continue;
      const button = get(line, "muteButton"), press = classOf(line).fn("PressButton", 2), kind = press?.option(1, "Mute");
      if (!alive(button) || !press || kind === undefined) continue;
      // The board flips its button before it reports the press.
      set(button, "isOn", value);
      press.call(line, value, kind);
      return true;
    }
    return false;
  }

  /** Turns off the speakers of a player on your own headset. True when it found one. */
  private silence(t: Tracked, value: boolean): boolean {
    return attempt("speaker", () => {
      const Audio = cls("UnityEngine.AudioSource"), box = this.box(t.rig), voice = box && get(box, "Voice"), speaker = alive(voice) ? get(voice, "SpeakerInUse", "speakerInUse") : null;
      if (!Audio) return false;
      const found: Ref[] = [];
      const own = get(t.rig, "voiceAudio");
      if (alive(own)) found.push(own);
      if (alive(speaker)) {
        const take = classOf(speaker).fn("GetComponent", ["System.Type"]), source = take?.call(speaker, Audio.typeObject);
        if (alive(source)) found.push(source);
      }
      let done = false;
      for (const source of found) if (set(source, "mute", value)) done = true;
      return done;
    }) ?? false;
  }

  /** What the menu shows. Pressing the button on the real board still wins. */
  private muteState(t: Tracked, box: Ref | null): boolean | null {
    const state = this.isMuted(box);
    if (t.wish === undefined) return state;
    if (state === t.wish) t.agreed = true;
    else if (state !== null && t.agreed) { t.wish = undefined; this.silence(t, state); return state; }
    // The game can swap the speaker for a new one.
    if (t.wish) this.silence(t, true);
    return t.wish;
  }

  // ---- room ---------------------------------------------------------------------------------------------------

  private network: Ref | null = null;
  private net(): Ref | null {
    if (!alive(this.network)) { this.network = single("NetworkSystem"); if (this.network) pin(this.network); }
    return this.network;
  }

  private inRoom(): boolean {
    const net = this.net();
    return net ? get(net, "InRoom") === true : !!cls(PHOTON)?.get("CurrentRoom");
  }

  room(): Room | null {
    if (!this.inRoom()) return null;
    const net = this.net(), photon: Ref | undefined = attempt("photon room", () => cls(PHOTON)?.get("CurrentRoom")) ?? undefined;
    const read = (a: string, b: string) => (net && get(net, a)) ?? (photon && get(photon, b));
    const max = photon && get(photon, "MaxPlayers"), open = photon && get(photon, "IsVisible"), closed = net && get(net, "SessionIsPrivate");
    return {
      code: read("RoomName", "Name") ?? "?", players: read("RoomPlayerCount", "PlayerCount") ?? 1, max: typeof max === "number" && max > 0 ? max : 10,
      // Both have to agree because some mods only work in private rooms.
      priv: typeof closed === "boolean" ? closed && open !== true : open === false,
      mode: modeName((net && get(net, "GameModeString")) || ""),
      region: String((net && get(net, "CurrentRegion")) || "").replace("/*", "").toUpperCase(),
    };
  }

  leave(): boolean {
    return attempt("leave", () => {
      const net = this.net();
      if (net && classOf(net).fn("ReturnToSinglePlayer", 0)) call(net, "ReturnToSinglePlayer");
      else need(PHOTON).call("Disconnect");
      return true;
    }) ?? false;
  }

  private computer(): Ref | null { return single("GorillaNetworking.GorillaComputer"); }

  /** Types the code into the game's own computer so all of its checks still count. */
  join(code: string): boolean {
    return attempt("join", () => {
      const pc = this.computer(), enter = pc && classOf(pc).fn("ProcessRoomState", 1), key = enter?.option(0, "enter");
      if (!pc || !enter || key === undefined || !/^[A-Z0-9]{1,12}$/.test(code)) return false;
      if (!set(pc, "roomToJoin", code)) return false;
      enter.call(pc, key);
      return true;
    }) ?? false;
  }

  ping(): number | null {
    const ping = attempt("ping", () => cls(PHOTON)?.call("GetPing"));
    return typeof ping === "number" && ping > 0 ? ping : null;
  }

  private charge: { at: number; value: number | null } | null = null;
  battery(): number | null {
    if (!this.charge || this.now - this.charge.at > 20000) {
      let value: number | null = null, files = false;
      try { files = typeof File.readAllText === "function"; } catch { files = false; }
      if (files) {
        // Reads the battery straight from the kernel. Asking UnityEngine.SystemInfo has crashed the game during an Android GC.
        for (const path of ["/sys/class/power_supply/battery/capacity", "/sys/class/power_supply/bq27z561-0/capacity", "/sys/class/power_supply/battery/uevent"]) {
          try {
            for (const line of File.readAllText(path).split(/\r?\n/)) {
              const m = /^(?:POWER_SUPPLY_CAPACITY=)?(\d{1,3})$/.exec(line.trim());
              const level = m ? Number(m[1]) : NaN;
              if (Number.isFinite(level) && level >= 0 && level <= 100) { value = Math.round(level); break; }
            }
            if (value !== null) break;
          } catch { /* not readable on this headset */ }
        }
      } else {
        const level = attempt("battery", () => cls("UnityEngine.SystemInfo")?.get("batteryLevel"));
        value = typeof level === "number" && level >= 0 ? Math.round(level * 100) : null;
      }
      this.charge = { at: this.now, value };
    }
    return this.charge.value;
  }

  setTime(slot: number | null) { this.sky.setTime(slot); }
  setRain(rain: boolean | null) { this.sky.setRain(rain); }

  hideLeaves(on: boolean) { this.scenery.leaves(on, this.now); }
  leafCount() { return this.scenery.count; }
  hideFog(on: boolean) { this.scenery.fog(on); }
  hideSky(on: boolean) { this.scenery.sky(on, this.now); if (!on) this.open = { at: 0, yes: false }; }
  private open = { at: 0, yes: false };
  skyOpen() {
    if (this.now >= this.open.at) { const head = this.head(); this.open = { at: this.now + 500, yes: !!head && this.scenery.clear(head.pos) }; }
    return this.open.yes;
  }
  private lens = { at: 0, near: 0.1, far: 600 };
  sight() {
    if (this.now >= this.lens.at) attempt("sight", () => {
      this.lens.at = this.now + 2000;
      const c = cls("UnityEngine.Camera")?.get("main"), ok = alive(c), near = ok ? get(c, "nearClipPlane") : 0, far = ok ? get(c, "farClipPlane") : 0;
      if (typeof near === "number" && near > 0 && near < 5) this.lens.near = near;
      if (typeof far === "number" && far > 10) this.lens.far = far;
    });
    return this.lens;
  }
  setLight(color: Rgba | null) { this.lamps.set(color, this.now); }
  setBoards(title: string | null, text: string) { this.boards.write(title, text, this.now); }
  boardCount() { return this.boards.count; }
  quiet() { this.mic.stop(); this.speaker.stop(); }
  forget() { this.maps.stop(); }
  speak(data: Float32Array | null, hear: boolean, selfData?: Float32Array) {
    if (!data) { this.mic.stop(); return "ok"; }
    const net = this.net(), own = net && this.inRoom() ? get(net, "LocalRecorder", "localRecorder") : null, mic = alive(own) ? own : this.tagger && this.inRoom() ? get(this.tagger, "myRecorder") : null;
    return this.mic.play(mic ?? null, data, hear, selfData);
  }
  fixVoice() {
    const net = this.net(), own = net && this.inRoom() ? get(net, "LocalRecorder", "localRecorder") : null;
    const mic = alive(own) ? own : this.tagger && this.inRoom() ? get(this.tagger, "myRecorder") : null;
    if (!alive(mic)) { this.mic.stop(); return { ok: false, message: "No microphone found. Join a room first" }; }
    const answer = this.mic.fix(mic);
    if (answer === "ok") {
      const muted = get(mic, "TransmitEnabled", "transmitEnabled") === false;
      return { ok: true, message: muted ? "Microphone restarted (still muted)" : "Microphone restarted" };
    }
    return { ok: false, message: answer === "no" ? "This game does not let me restart the microphone" : "Could not restart the microphone" };
  }
  rates() { return this.screen.rates(); }
  rate() { return this.screen.rate(); }
  setRate(hz: number) { return this.screen.setRate(hz); }
  setResolution(factor: number | null) { this.screen.setResolution(factor); }

  openUrl(url: string): boolean {
    return attempt("open link", () => { need("UnityEngine.Application").call("OpenURL", url); return true; }) ?? false;
  }

  private abilities = new Map<Feature, { at: number; yes: boolean }>();
  can(feature: Feature): boolean {
    const old = this.abilities.get(feature);
    if (old && (old.yes || this.now - old.at < 5000)) return old.yes;
    const yes = attempt(`check ${feature}`, () => this.check(feature)) ?? false;
    this.abilities.set(feature, { at: this.now, yes });
    return yes;
  }

  private check(feature: Feature): boolean {
    const own = (obj: Ref | null, name: string, args: number) => !!obj && !!classOf(obj).fn(name, args);
    switch (feature) {
      case "players": return !!(cls("VRRigCache") ?? cls("GorillaParent")) && !!cls("VRRig")?.getter("playerColor");
      case "mute": return !!cls("RigContainer")?.fn("SetMuted", 2) || !!cls("GorillaPlayerScoreboardLine")?.fn("PressButton", 2);
      case "leave": return own(this.net(), "ReturnToSinglePlayer", 0) || !!cls(PHOTON)?.fn("Disconnect", 0);
      case "join": return own(this.computer(), "ProcessRoomState", 1) && !!classOf(this.computer()!).setter("roomToJoin");
      case "time": return this.sky.hasTime;
      case "weather": return this.sky.hasWeather;
      case "battery": return !!cls("UnityEngine.SystemInfo")?.getter("batteryLevel");
      // Without the walls you could see people through them so then it stays off.
      case "checker": return this.check("players") && !!this.findRay();
      case "lidar": return !!this.findRay();
      // Without the triggers nothing could be pressed on a docked menu.
      case "pointer": this.checkButtons(); return !!this.device || (!!this.poller && ["left", "right"].every(side => !!classOf(this.poller!).getter(`${side}ControllerIndexFloat`)));
      case "ping": return !!cls(PHOTON)?.fn("GetPing", 0);
      case "leaves": return this.scenery.hasLeaves;
      case "fog": return this.scenery.hasFog;
      case "light": return this.lamps.has;
      case "boards": return this.boards.has;
      case "sounds": return this.speaker.has;
      case "soundboard": return this.mic.has;
      case "tagged": return !!cls("GorillaGameManager") && !!cls("GorillaTagManager")?.getter("currentInfected");
      case "stick": this.checkButtons(); return !!this.device && this.stick("left") !== null;
      case "touch": this.scale(); return own(this.mover, "IsHandTouching", 1);
      case "rate": return this.screen.rates().length > 1;
      case "resolution": return this.screen.hasResolution;
      case "capes": return hasPictures() && !!cls("VRRig");
      case "share": return !!cls(TABLE)?.fn("set_Item", 2) && !!cls("Photon.Realtime.Player")?.fn("SetCustomProperties") && !!(cls(PHOTON)?.getter("LocalPlayer") ?? this.photon(this.me()));
      case "wheel": this.checkButtons(); return !!this.device || (!!this.poller && !!classOf(this.poller).getter("leftControllerPrimaryButton"));
    }
  }
}

/** Only a real place. */
const place = (v: unknown): V3 | null => (Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n)) ? v as V3 : null);

/** The tag that every client sends when it joins. */
export function platformName(tag: string): string | null {
  const t = tag.trim().toLowerCase();
  if (!t) return null;
  if (t.includes("steam")) return "Steam";
  if (t.includes("quest") || t === "android") return "Quest";
  if (t.includes("pico")) return "Pico";
  if (t.includes("psvr") || t.startsWith("ps5")) return "PSVR";
  return /^(oculus ?)?pc$|^rift$/.test(t) ? "PC" : null;
}

/** Some items only exist on accounts that played on a PC. Null means that nothing special was found. */
export function platformFromItems(items: string[]): string | null {
  const all = items.map(i => i.toUpperCase());
  if (all.some(i => i.includes("S. FIRST LOGIN"))) return "Steam";
  return all.some(i => i.includes("FIRST LOGIN") || i.includes("GAME-PURCHASE")) ? "PC" : null;
}

const MODES: [RegExp, string][] = [
  [/SUPER.?INFECT/, "Super Infection"], [/SUPER.?CASUAL/, "Super Casual"], [/INFECTION/, "Infection"], [/CASUAL/, "Casual"], [/HUNT.?DOWN|^HUNT/, "Hunt"], [/PROP.?HUNT/, "Prop Hunt"],
  [/PAINTBRAWL|BATTLE/, "Paintbrawl"], [/FREEZE/, "Freeze Tag"], [/AMBUSH/, "Ambush"], [/GHOST/, "Ghost Tag"], [/GUARDIAN/, "Guardian"], [/CUSTOM/, "Custom"],
];
/** The game packs map and queue and mode into one text. */
export function modeName(text: string): string {
  const parts = text.split(";"), mode = (parts.length > 2 ? parts[2] : text).toUpperCase();
  for (const [look, name] of MODES) if (look.test(mode)) return name;
  return parts.length > 2 && mode ? mode[0] + mode.slice(1, 14).toLowerCase() : "Unknown";
}
