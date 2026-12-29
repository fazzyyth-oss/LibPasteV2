import { add, conj, length, lookAlong, MENU_ROTATION, qmul, ribbon, rotate, steady, sub, times, toward, type Quat, type V3 } from "./math.ts";
import { warmUp } from "./fast.ts";
import { fade, hex, Mesh2D } from "./mesh.ts";
import type { Hold } from "./peers.ts";
import { smooth, spring } from "./motion.ts";
import { Slab } from "./slab.ts";
import type { Settings } from "./state.ts";
import type { Note } from "./crystal.ts";
import { H, Poke, Ui } from "./ui.ts";
import { Layer } from "./unity.ts";
import { HANDLE, onHandle } from "./wide.ts";
import { other, type Pose, type Side, type World } from "./world.ts";

/** Meters per menu unit. */
export const SIZES = [0.00075, 0.0009, 0.00108];
/** Menu units from the front to the back. */
export const DEPTH = [0, 24, 44];
/** Milliseconds. A docked menu first opens as a line and then unfolds. READY is when it can be pressed. */
const POP = 260, UNFOLD = 300, SHRINK = 150, FOLD = 260, FALL = 750, READY = 180;
/** A docked menu floats this many meters in front of you. It has its own wide layout with smaller units. It comes closer when a wall is in the way. */
const DOCK = { far: 0.9, near: 0.32, grow: 0.79 };
/** Meters. Further away than this the lasers do not reach the menu. */
const REACH = 5;
/** Meters in front of and behind a docked menu where the ball takes over from the laser. */
const TOUCH = { front: 0.13, back: 0.1, side: 0.04 };
const SIDES = ["left", "right"] as const;

const part = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));

type Layers = Record<"side" | "plate" | "fill" | "rings" | "live" | "dot" | "dot2" | "leftLine" | "rightLine", Layer>;
/** near is where the ball of this hand is while it is close enough to touch the menu. */
interface Pointer { aim: V3 | null; held: boolean; at: number; hit: [x: number, y: number] | null; tip: V3; far: number; near: [x: number, y: number] | null; poke: Poke }
/** A hand or its laser holding the bottom grip. Everything is kept from the moment it took hold. */
interface Drag { side: Side; touch: boolean; hand: V3; point: V3; ray: number; head: Pose | null; pos: V3; rot: Quat; grow: number }

/** Puts the menu into the world and turns pokes and lasers into presses. */
export class Menu {
  private layers: Layers | null = null;
  private poke = new Poke();
  private open = false;
  private held = false;
  private since = 0;
  private flowAt = 0;
  private liveAt = 0;
  private pos: V3 = [0, 0, 0];
  private rot: Quat = [0, 0, 0, 1];
  private speed: V3 = [0, 0, 0];
  private at = 0;
  private closing = false;
  private shutting = false;
  private docked = false;
  /** Where the docked menu floats. */
  private spot: (Pose & { grow: number }) | null = null;
  private grow = 1;
  /** Goes to its place right away. Without it a menu that gets docked flies there. */
  private jump = true;
  /** True while a menu that follows you is on its way. */
  private chasing = false;
  private chaseAt = 0;
  /** Set when only important things should move because the game is slow. */
  calm = false;
  private pointers: Record<Side, Pointer> = { left: this.pointer(), right: this.pointer() };
  /** The hand that pressed something last. */
  private main: Side = "right";
  private line = new Mesh2D();
  private back = new Mesh2D();
  private backKey = "";
  private slab = new Slab();
  private sideKey = "";
  /** True while you look at the menu from behind. */
  private behind = false;
  /** Hears about every press and where it was. */
  onPress: ((at: V3) => void) | null = null;

  constructor(private ui: Ui, private s: Settings, private world: World) {}

  get visible() { return this.open; }

  /** Where the open menu is for people who look at you. Null while it is closed. */
  get hold(): Hold | null {
    if (!this.open) return null;
    if (!this.docked) return { side: this.s.rightHand ? "right" : "left", face: this.s.faceMe };
    return this.spot && { pos: this.spot.pos, dir: rotate(this.spot.rot, [0, 0, 1]), grow: this.spot.grow };
  }

  /** The close button of the docked menu. */
  shut() { this.shutting = true; }

  /** True while this hand is busy with the docked menu. */
  pointing(side: Side) { return this.open && this.docked && this.busy(side); }
  private busy(side: Side) { return this.drag?.side === side || !!this.pointers[side].hit || !!this.pointers[side].near; }
  /** The hand holding the docked menu by its bottom bar. */
  private drag: Drag | null = null;

  /** A trigger that is already down has to be let go first. */
  private pointer(): Pointer { return { aim: null, held: true, at: 0, hit: null, tip: [0, 0, 0], far: 0, near: null, poke: new Poke() }; }

  private create(): Layers {
    const made: Layers = {
      side: new Layer("LibPasteSides", 999, 3999), plate: new Layer("LibPasteBack", 1000, 4000), fill: new Layer("LibPasteMenu", 1000, 4000), rings: new Layer("LibPasteRings", 1001, 4001),
      live: new Layer("LibPasteLive", 1002, 4002), dot: new Layer("LibPastePointer", 1004, 4004),
      dot2: new Layer("LibPastePointer", 1004, 4004), leftLine: new Layer("LibPasteLaser", 1003, 4003), rightLine: new Layer("LibPasteLaser", 1003, 4003),
    };
    const dot = new Mesh2D();
    // The dark edge keeps it visible on white buttons.
    dot.round(0, 0, 0.0125, 0.0125, 0.00625, hex("#ffffff", 0.35));
    dot.round(0, 0, 0.0102, 0.0102, 0.0051, hex("#101014", 0.6));
    dot.round(0, 0, 0.0085, 0.0085, 0.00425, hex("#ffffff", 0.95));
    made.dot.upload(dot);
    made.dot2.upload(dot);
    this.ui.dirty = this.ui.fresh = true;
    this.backKey = this.sideKey = "";
    warmUp();
    return made;
  }

  private show(value: boolean) {
    const { side, plate, fill, rings, live, dot, dot2, leftLine, rightLine } = this.layers!;
    fill.visible = rings.visible = live.visible = value;
    // These only show up once they have a place.
    side.visible = plate.visible = dot.visible = dot2.visible = leftLine.visible = rightLine.visible = false;
  }

  /** Every mesh in here can be seen from both sides so from behind only the back gets shown. */
  /** The docked menu is bigger so it has to be thicker too. */
  private get depth() { return DEPTH[this.s.depth] * (this.docked ? 2 : 1); }
  private turn(scale: number) {
    const { side, plate, fill, rings, live } = this.layers!, head = this.world.head(), eye: V3 = head ? times(rotate(conj(this.rot), sub(head.pos, this.pos)), 1 / scale) : [0, 0, -1], depth = this.depth;
    this.behind = !!head && eye[2] > 0;
    if (depth) {
      const key = `${this.ui.backKey}/${depth}/${this.s.dockColor}`, fresh = key !== this.sideKey;
      if (fresh) { this.sideKey = key; this.ui.drawSides(this.slab, depth); }
      if (this.slab.look(eye)) { if (fresh) side.upload(this.slab); else side.reorder(this.slab); }
    }
    side.visible = depth > 0;
    if (this.behind) {
      const key = this.ui.backKey;
      if (key !== this.backKey) { this.backKey = key; this.ui.drawBack(this.back); plate.upload(this.back); }
    }
    // Between the front and the back you only see the sides.
    plate.visible = this.behind && eye[2] >= depth;
    fill.visible = rings.visible = live.visible = !this.behind;
  }

  frame(now: number) {
    const { s, ui, world } = this, side = s.rightHand ? "right" : "left";
    const down = world.button(side), pressed = down && !this.held;
    this.held = down;
    const dock = s.dock && world.can("pointer"), back = dock && this.docked && this.open && pressed && this.lost();
    const want = !this.shutting && (back || (dock || s.toggleOpen ? this.open !== pressed : down));
    this.shutting = false;

    // A scene change can take the objects with it.
    if (this.layers && !Object.values(this.layers).every(l => l.alive)) { this.destroy(); this.open = this.closing = false; }
    if (!this.layers) {
      if (!want) return;
      this.layers = this.create();
    }
    if (want && dock !== this.docked) {
      this.docked = dock;
      this.reset();
      // The wide menu starts as small as the one on the hand and grows on its way.
      if (this.open) { this.show(true); if (dock) this.grow = 0.26; }
    }
    let fresh = back;
    if (back) { this.reset(); this.jump = true; this.since = now; }
    if (want !== this.open) {
      this.open = want;
      this.since = now;
      this.closing = !want && s.motion;
      ui.hover(null);
      if (want) { this.reset(); this.jump = fresh = true; this.liveAt = 0; } else { this.dropDrag(); ui.vanish(); }
      this.show(want || this.closing);
      if (s.sound) world.click(s.soundId, side, want ? "open" : "close");
    }
    if (this.closing) return this.close(now);
    if (!this.open) return;

    ui.wide = this.docked;
    if (ui.dirty) {
      ui.build();
      if (!ui.wide) ui.paintRings(s.flow && !this.calm ? now / 9000 : 0);
      if (fresh) ui.appear();
      // While something moves the meshes go out below.
      if (!ui.motion.step(now) || ui.wide) { if (ui.fresh) this.layers.fill.upload(ui.fill); ui.fresh = false; }
      if (!ui.motion.step(now)) this.layers.rings.upload(ui.rings);
    } else if (fresh) ui.appear();
    else if (s.flow && !this.calm && !ui.wide && !this.moving && now >= this.flowAt) {
      ui.paintRings(now / 9000);
      this.layers.rings.recolor(ui.rings);
      this.flowAt = now + 40;
    }

    this.place(side, now);
    const scale = this.base(), age = s.motion ? now - this.since : 1e9, ready = age >= READY;
    this.pose(scale, this.docked ? age / UNFOLD : age / POP);

    // No presses while it is still popping open.
    if (this.docked) this.laser(scale, now, ready); else this.touch(other(side), scale, now, ready);
    const live = ui.stale || ui.flashing || now >= this.liveAt;
    if (live) { ui.buildLive(); this.liveAt = now + 500; }
    this.play(now, live);
  }

  private moving = false;
  /** Shows the parts of the menu where they are right now. */
  private play(now: number, live: boolean) {
    const { ui } = this, { fill, rings, live: top } = this.layers!, { motion } = ui, was = this.moving, on = this.moving = motion.step(now);
    if (!on && !was) { if (live) top.upload(ui.live); return; }
    if (!on) {
      // One last time without any changes so everything is exactly where it belongs.
      if (!ui.wide) fill.upload(ui.fill);
      rings.upload(ui.rings); top.upload(ui.live);
      ui.fresh = false;
      return;
    }
    const begin = Date.now();
    if (!ui.wide) fill.upload(motion.apply("fill", ui.fill, ui.parts, now));
    rings.upload(motion.apply("rings", ui.rings, ui.parts, now));
    top.upload(motion.apply("live", ui.live, ui.parts, now));
    motion.took(Date.now() - begin);
  }

  /** t goes from closed at 0 to open at 1. */
  private pose(scale: number, t: number) {
    if (t >= 1) return this.apply(scale);
    if (this.docked) return this.apply(scale, 0.02 + 0.98 * smooth(part(t, 0, 0.5)), 0.012 + 0.988 * spring(part(t, 0.3, 1)));
    const size = 0.3 + 0.7 * spring(Math.max(0, t)), tilt = (1 - smooth(Math.max(0, t))) * 0.45;
    this.apply(scale, size, size, qmul(this.rot, [Math.sin(tilt), 0, 0, Math.cos(tilt)]));
  }

  /** Meters per menu unit right now. */
  private base() { return SIZES[this.s.size] * this.world.scale() * this.grow; }

  private reset() {
    this.chasing = false;
    this.poke.reset();
    this.spot = null;
    this.drag = null;
    this.pointers = { left: this.pointer(), right: this.pointer() };
    this.clearHandle();
  }

  /** Clears the light of the grip and anything that was held. */
  private clearHandle() {
    if (this.ui.handleHover || this.ui.handleGrab) { this.ui.handleHover = this.ui.handleGrab = false; this.ui.stale = true; }
  }

  /** Drops a grip without leaving it somewhere new. Closing and unloading do this. */
  private dropDrag() {
    this.drag = null;
    this.chasing = false;
    this.clearHandle();
  }

  /** Lets go right where the menu is now. It stays there. */
  private releaseDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.chasing = false;
    this.spot = { pos: [...this.pos] as V3, rot: [...this.rot] as Quat, grow: this.grow };
  }

  /** A fingertip that goes through the menu. */
  private touch(hand: Side, scale: number, now: number, ready: boolean) {
    const tip = this.world.ball(hand), local = rotate(conj(this.rot), sub(tip, this.pos)), x = local[0] / scale, y = local[1] / scale;
    this.drawBall(this.layers!.dot, tip, local[2]);
    this.ui.hover(ready && local[2] > -0.07 && local[2] < 0.02 ? x : null, y);
    const spot = ready ? this.poke.update(x, y, local[2], now) : null;
    if (spot) this.press(this.ui.hit(spot[0], spot[1]), hand, tip);
  }

  private drawBall(dot: Layer, at: V3, depth: number) {
    dot.tf.position = at;
    dot.tf.rotation = this.rot;
    dot.tf.scale = this.world.scale();
    // Nothing shines through the back.
    dot.visible = !this.behind || depth > 0;
  }

  /** Both hands can point at a docked menu and press with the trigger. Up close they can also just touch it. */
  private laser(scale: number, now: number, ready: boolean) {
    const { world, layers } = this, size = world.scale(), [w, h] = this.ui.half, edge = (TOUCH.side * size) / scale;
    let click: Side | null = null, touched: { side: Side; at: [number, number]; tip: V3 } | null = null, hoverHandle = false;
    for (const side of SIDES) {
      const p = this.pointers[side], down = world.squeeze(side).trigger > (p.held ? 0.35 : 0.6), line = layers![side === "left" ? "leftLine" : "rightLine"], dot = layers![side === "left" ? "dot" : "dot2"];
      const tip = world.ball(side), local = rotate(conj(this.rot), sub(tip, this.pos)), x = local[0] / scale, y = local[1] / scale;
      const over = (Math.abs(x) < w + edge && Math.abs(y) < h + edge) || (Math.abs(x) < HANDLE.w / 2 + edge && Math.abs(y - HANDLE.y) < HANDLE.h / 2 + edge);
      p.near = over && local[2] > -TOUCH.front * size && local[2] < TOUCH.back * size ? [x, y] : null;
      this.aim(p, side, scale, now);
      const handle = ready && (p.near ? onHandle(p.near[0], p.near[1]) : !!p.hit && onHandle(p.hit[0], p.hit[1]));
      if (p.near) p.hit = null;
      if (handle) hoverHandle = true;
      // A trigger press on the bar grabs it instead of pressing a button.
      if (down && !p.held && ready && !this.drag) {
        if (handle) {
          const hand = world.hand(side), head = world.head(), touch = !!p.near;
          this.drag = {
            side, touch,
            hand: [...hand.pos] as V3,
            point: touch ? [...hand.pos] as V3 : [...p.tip] as V3,
            ray: p.far,
            head: head ? { pos: [...head.pos] as V3, rot: [...head.rot] as Quat } : null,
            pos: [...this.pos] as V3, rot: [...this.rot] as Quat, grow: this.grow,
          };
          this.chasing = false;
          this.spot = { pos: [...this.pos] as V3, rot: [...this.rot] as Quat, grow: this.grow };
        } else if (p.hit) click ??= side;
      }
      if (this.drag?.side === side && !down) this.releaseDrag();
      p.held = down;
      // One hand never does both at once so the trigger cannot press a second button while you touch one.
      const push = ready && !this.drag ? p.poke.update(x, y, local[2] / size, now) : null;
      if (push && over) touched ??= { side, at: push, tip };
      if (p.near) { line.visible = false; this.drawBall(dot, tip, local[2]); } else this.drawLaser(p, line, dot, scale);
    }
    if (this.drag) { this.moveDrag(); hoverHandle = true; click = null; touched = null; }
    const by = touched?.side ?? click;
    if (by) this.main = by;
    const at = (side: Side) => this.pointers[side].near ?? this.pointers[side].hit, spot = at(this.main) ?? at(other(this.main));
    this.ui.hover(ready && spot && !hoverHandle && !this.drag ? spot[0] : null, spot?.[1]);
    const hovering = hoverHandle || !!this.drag, grabbing = !!this.drag;
    if (this.ui.handleHover !== hovering || this.ui.handleGrab !== grabbing) { this.ui.handleHover = hovering; this.ui.handleGrab = grabbing; this.ui.stale = true; }
    if (this.drag) return;
    if (touched) this.press(this.ui.hit(...touched.at), touched.side, touched.tip);
    else if (click) { const p = this.pointers[click]; this.press(this.ui.hit(...p.hit!), click, p.tip); }
  }

  /** Keeps the docked menu in front of you and moves it freely in every direction with the hand that holds its bar. */
  private moveDrag() {
    const drag = this.drag; if (!drag) return;
    const { world } = this, head = world.head(), hand = world.hand(drag.side);
    let target = drag.pos, rot = drag.rot;
    // The menu follows the head from where it was grabbed so it stays comfortable in front of you.
    if (head && drag.head) {
      const turn = qmul(head.rot, conj(drag.head.rot));
      target = add(head.pos, rotate(turn, sub(drag.pos, drag.head.pos)));
      rot = qmul(turn, drag.rot);
    }
    const aim = this.pointers[drag.side].aim;
    const at = drag.touch || !aim ? hand.pos : add(hand.pos, times(aim, drag.ray));
    target = add(target, sub(at, drag.point));
    if (head) {
      const rel = sub(target, head.pos), far = length(rel), size = world.scale();
      if (far > 2.2 * size || far < 0.25 * size) target = add(head.pos, times(rel, Math.max(0.25 * size, Math.min(2.2 * size, far)) / (far || 1)));
    }
    this.spot = { pos: target, rot, grow: drag.grow };
  }

  /** Finds the spot on the menu that a hand points at. */
  private aim(p: Pointer, side: Side, scale: number, now: number) {
    const hand = this.world.hand(side), size = this.world.scale();
    p.aim = steady(p.aim, rotate(hand.rot, [0, 0, 1]), Math.min(0.1, (now - p.at) / 1000));
    p.at = now;
    p.hit = null;
    const turn = conj(this.rot), from = rotate(turn, sub(hand.pos, this.pos)), d = rotate(turn, p.aim), far = -from[2] / d[2];
    // Only from the front and not when the hand points almost along the menu.
    if (from[2] >= 0 || d[2] < 0.1 || far > REACH * size) return;
    const x = (from[0] + d[0] * far) / scale, y = (from[1] + d[1] * far) / scale, [w, h] = this.ui.half;
    if ((Math.abs(x) > w || Math.abs(y) > h) && !onHandle(x, y)) return;
    p.hit = [x, y];
    p.far = far;
    p.tip = add(hand.pos, times(p.aim, far));
  }

  private drawLaser(p: Pointer, line: Layer, dot: Layer, scale: number) {
    line.visible = dot.visible = !!p.hit && !this.behind;
    if (!p.hit || this.behind) return;
    const { world } = this, size = world.scale(), { far } = p, gap = Math.min(0.06 * size, far / 2), from = add(p.tip, times(p.aim!, gap - far));
    const long = far - gap, c = this.ui.accent, m = this.line.clear();
    for (const [wide, alpha] of [[0.0045, 0.22], [0.0014, 0.95]]) {
      const w = wide * size;
      m.poly([[0, w], [long, w], [long, -w], [0, -w]], x => fade(c, alpha * (0.15 + (0.85 * x) / long)));
    }
    line.upload(m);
    const eye = world.head()?.pos ?? from, look = sub(p.tip, eye), n = length(look) || 1;
    line.tf.position = from;
    line.tf.rotation = ribbon(p.aim!, times(look, 1 / n));
    line.tf.scale = 1;
    dot.tf.position = p.tip;
    dot.tf.rotation = this.rot;
    // The same size next to the buttons no matter how big the menu is.
    dot.tf.scale = scale * 2000;
  }

  private press(id: string | null, hand: Side, at: V3) {
    if (!id) return;
    // The sound and the buzz settings count from before the press so turning them off still feels like a press.
    const { haptics, sound } = this.s, page = this.ui.page, [kind, arg] = id.split(":");
    const item = sound && id.startsWith("item:") ? this.ui.list().find(i => `item:${i.id}` === id) : undefined, before = item?.on?.(), refused = !!item && (!!item.soon || (!!item.ready && !item.ready() && !before));
    this.ui.press(id);
    const after = item?.on?.();
    this.onPress?.(at);
    if (haptics) this.world.buzz(hand);
    if (!sound) return;
    const note: Note | null = kind === "close" ? null : kind === "next" || kind === "prev" || kind === "back" ? kind : kind === "home" ? "back" : kind === "key" ? (arg === "del" ? "del" : "key")
      : kind === "star" ? (this.s.favorites.includes(id.slice(5)) ? "star" : "unstar") : refused ? "nope" : before !== after && after !== undefined ? (after ? "on" : "off") : this.ui.page !== page || kind === "tab" || kind === "page" ? "into" : "press";
    if (note) this.world.click(this.s.soundId, hand, note);
  }

  private place(side: Side, now: number) {
    const dt = Math.max(0.004, (now - this.at) / 1000);
    this.at = now;
    if (this.docked) {
      if (this.s.follow && this.spot && !this.jump) this.chase(side, now);
      const to = this.spot ??= this.dock(side), k = this.jump || (!this.s.motion && !this.chasing && !this.drag) ? 1 : 1 - Math.exp(-dt * (this.chasing ? 2.6 : 12));
      this.pos = k === 1 ? to.pos : add(this.pos, times(sub(to.pos, this.pos), k));
      this.rot = k === 1 ? to.rot : toward(this.rot, to.rot, k);
      this.grow += (to.grow - this.grow) * k;
      this.speed = [0, 0, 0];
      this.jump = false;
      return;
    }
    this.grow = 1;
    this.jump = false;
    const { pos, rot } = this.onHand(side);
    if (dt < 0.2) this.speed = this.speed.map((v, i) => v * 0.7 + ((pos[i] - this.pos[i]) / dt) * 0.3) as V3;
    else this.speed = [0, 0, 0];
    this.pos = pos;
    this.rot = rot;
  }

  /** Lets the menu float after you. It waits while you point at it or while it is still easy to see. */
  private chase(side: Side, now: number) {
    if (this.busy("left") || this.busy("right")) { if (this.chasing) { this.spot = { pos: this.pos, rot: this.rot, grow: this.grow }; this.chasing = false; } return; }
    const head = this.world.head();
    if (!head || now < this.chaseAt) return;
    this.chaseAt = now + 90;
    const size = this.world.scale(), to = sub(this.pos, head.pos), far = length(to) || 1, front = rotate(head.rot, [0, 0, 1]), flat = (v: V3) => Math.atan2(v[0], v[2]);
    const turn = Math.abs(((flat(to) - flat(front) + Math.PI * 3) % (Math.PI * 2)) - Math.PI), off = Math.abs(far - DOCK.far * size) / size, high = Math.abs(to[1]) / size;
    if (!this.chasing && turn < 0.6 && off < 0.35 && high < 0.6) return;
    this.chasing = true;
    this.spot = this.dock(side);
    if (length(sub(this.spot.pos, this.pos)) < 0.03 * size) this.chasing = false;
  }

  private onHand(side: Side): Pose {
    const { world } = this, hand = world.hand(side), head = this.s.faceMe ? world.head() : null;
    if (head) {
      const up = add(hand.pos, [0, H * this.base() * 0.42, 0]), to = sub(head.pos, up), pos = add(up, times(to, (0.06 * world.scale()) / (length(to) || 1)));
      return { pos, rot: lookAlong(sub(pos, head.pos)) };
    }
    return { pos: add(hand.pos, times(rotate(hand.rot, [side === "left" ? 0.06 : -0.06, 0, 0.06]), world.scale())), rot: qmul(hand.rot, MENU_ROTATION[side]) };
  }

  /** A good place in front of your eyes. It stays there until you ask for it again. */
  private dock(side: Side): Pose & { grow: number } {
    const { world } = this, head = world.head(), size = world.scale();
    if (!head) return { ...this.onHand(side), grow: 1 };
    const front = rotate(head.rot, [0, 0, 1]), up = rotate(head.rot, [0, 1, 0]), flat = Math.hypot(front[0], front[2]);
    // Looking straight up or down the top of your head tells where the front is.
    const yaw = flat > 0.1 ? Math.atan2(front[0], front[2]) : Math.atan2(-up[0] * Math.sign(front[1]), -up[2] * Math.sign(front[1]));
    const pitch = Math.max(-0.45, Math.min(0.35, Math.atan2(front[1], flat) - 0.06));
    const dir: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], rot = lookAlong(dir), k = (SIZES[this.s.size] * DOCK.grow) / DOCK.far, [w, h] = this.ui.half;
    // It gets smaller when it comes closer so it always fills the same part of your view.
    let far = DOCK.far * size;
    for (const [x, y] of [[0, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const ray = add(dir, rotate(rot, [x * w * k, y * h * k, 0])), n = length(ray), free = world.wall(head.pos, times(ray, 1 / n), (far + 0.05 * size) * n);
      if (free !== null) far = Math.min(far, free / n - 0.05 * size);
    }
    far = Math.max(DOCK.near * size, far);
    return { pos: add(head.pos, times(dir, far)), rot, grow: (DOCK.grow * far) / (DOCK.far * size) };
  }

  /** True when the docked menu is somewhere you cannot see it. */
  private lost(): boolean {
    const head = this.world.head();
    if (!head) return false;
    const to = sub(this.pos, head.pos), far = length(to), front = rotate(head.rot, [0, 0, 1]);
    return far > 2.2 * this.world.scale() || (to[0] * front[0] + to[1] * front[1] + to[2] * front[2]) < 0.4 * far;
  }

  private apply(scale: number, wide = 1, high = 1, rot = this.rot) {
    const { side, plate, fill, rings, live } = this.layers!, depth = this.depth * scale * high;
    this.turn(scale);
    for (const l of [side, plate, fill, rings, live]) { l.tf.position = l === plate && depth ? add(this.pos, rotate(rot, [0, 0, depth])) : this.pos; l.tf.rotation = rot; if (wide === high) l.tf.scale = scale * wide; else l.tf.stretch(scale * wide, scale * high); }
  }

  private close(now: number) {
    this.play(now, false);
    const span = this.s.drop ? FALL : this.docked ? FOLD : SHRINK, t = (now - this.since) / span, base = this.base();
    if (t >= 1) { this.closing = false; this.show(false); this.ui.motion.clear(); this.ui.dirty = this.ui.fresh = true; return; }
    if (!this.s.drop) {
      // The content fades first and then it folds back into a line.
      return this.pose(base, this.docked ? 1 - smooth(part(t, 0.25, 1)) : 1 - t * t);
    }
    const dt = Math.min(0.05, (now - this.at) / 1000);
    this.at = now;
    this.speed = add(this.speed, [0, -7 * dt, 0]);
    this.pos = add(this.pos, times(this.speed, dt));
    this.rot = qmul(this.rot, [Math.sin(1.1 * dt), 0, Math.sin(0.5 * dt), 1]);
    const n = Math.hypot(...this.rot);
    this.rot = this.rot.map(v => v / n) as Quat;
    this.apply(base * Math.min(1, (1 - t) * 3));
  }

  /** Takes everything out of the game. */
  destroy() {
    this.dropDrag();
    this.spot = null;
    if (this.layers) for (const l of Object.values(this.layers)) l.destroy();
    this.layers = null;
  }
}
