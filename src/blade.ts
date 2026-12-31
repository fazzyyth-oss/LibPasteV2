import { blend, fixFor, lasts, moved, stay, throws, type Fix, type Stay } from "./flips.ts";
import { KNIFEPICS, MIRROR } from "./knifepics.ts";
import { Clash, type Blade } from "./clash.ts";
import { KINDS, PAINTS, themed, type Move, type Paint } from "./knives.ts";
import { add, conj, length, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { Metal } from "./metal.ts";
import { placeFor, readPlace, type Trick } from "./share.ts";
import { themeOf } from "./skins.ts";
import { cues, STEEL, steel, STEEL_RATE, type Cue, type Steel } from "./steel.ts";
import { edge, Swish } from "./swish.ts";
import { Tosses } from "./toss.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { alive, attempt, log, type Ref } from "./il2.ts";
import type { Fist } from "./fist.ts";
import { fromBase64 } from "./png.ts";
import { dropTexture, Layer, texture } from "./unity.ts";
import { other, type Knife, type Palm, type Player, type Pose, type Side, type World } from "./world.ts";

const HOLD = 260, FAR = 12, OTHERS = 4, SIZE = [0.85, 1, 1.25];
/** Milliseconds from one move into the next one. */
const MIX = 110;
/** How close the other hand has to be to grab it. */
const REACH = 0.32;
/** The knife is a bit quieter than everything else. */
const LOUD = 0.32;
/** Nobody sees it when the light is this far off. */
const SMALL = 0.012;
export const GRIP_LETTER = ["f", "u", "r"];

interface Held {
  key: string; side: Side; kind: number; skin: string; metal: Metal;
  seen: number; turn: number; since: number; move: Move | null; n: number; at: number; trick?: number;
  /** What it looked like a moment ago and what it looked like when the last move started. */
  last: Stay | null; from: Stay | null; fromAt: number; point: number; before: number; up: V3;
  /** The light behind the blade and how much of the move already made its sounds. */
  swish: { trail: Swish; layer: Layer | null; busy: boolean } | null; heard: number; cues: Cue[];
  /** How it sits there while nothing happens. */
  rest: { s: Stay; grip: number; big: number; fist: Fist; point: number } | null;
  /** Where it is in the world. */
  spot: { at: V3; rot: Quat; big: number }; big: number;
}

/** Knives that are only there to look good. They cannot touch or hit anything. */
export class Knives {
  private held = new Map<string, Held>();
  /** Null means that the game cannot open it and then a knife only gets plain colours. */
  private open = new Map<string, Ref | null>();
  private paints = new Map<string, Paint>();
  /** The last thing you did. Other people get to know it too. */
  trick: Trick | null = null;
  private pressed = 0;
  private used = false;
  private changed = false;
  private ready = 0;
  /** True while the other hand can move the knife to another place. */
  moving = false;
  /** The knife seen from the hand that holds it right now. */
  private grab: Pose | null = null;
  private fresh: Fix | null = null;
  /** True while Tag Gun hides your own knife. */
  private hidingOwn = false;
  /** The ones that somebody threw and the sparks when two of them touch. */
  readonly tosses: Tosses; readonly clash = new Clash();

  constructor(private s: Settings, private world: World) { this.tosses = new Tosses(s, world, (what, loud) => { if (s.knifeSound) this.ring(what, loud * LOUD); }); }

  /** What other people get to know. */
  get mine(): Knife | null { if (this.s.cmTagGun) return null; const { s } = this, fix = this.fix; return s.knife ? { kind: KINDS[s.knifeKind].id, skin: PAINTS[s.knifeSkin].id, side: this.side, grip: s.knifeGrip, ...(fix ? { fix } : {}) } : null; }
  private get side(): Side { return this.s.knifeHand === 0 ? "right" : "left"; }

  // ---- your own place for it ---

  private get id() { return `${KINDS[this.s.knifeKind].id} `; }
  /** Where you moved the knife that you hold. */
  get fix(): Fix | null { return this.fresh ?? readPlace(this.s.knifeFix.find(l => l.startsWith(this.id))?.slice(this.id.length)); }
  set fix(fix: Fix | null) { const { s, id } = this, text = fix && fix.some(v => v) ? placeFor(fix) : null; s.knifeFix = [...s.knifeFix.filter(l => !l.startsWith(id)), ...(text ? [id + text] : [])]; this.fresh = null; }

  stop() { for (const key of [...this.held.keys()]) this.drop(key); this.tosses.stop(); this.clash.stop(); this.keep(); this.pressed = 0; this.moving = false; this.grab = this.fresh = null; this.hidingOwn = false; }

  /** Drops your own knife and everything it threw while Tag Gun is in your hand. Other players keep theirs. */
  private clearOwn() {
    for (const [key, h] of [...this.held]) if (h.key === "me") this.drop(key);
    this.pressed = 0; this.used = false; this.moving = false; this.grab = null; this.fresh = null;
    this.tosses.stop(); this.clash.stop();
    this.changed = true;
    this.keep();
  }

  private drop(key: string, stays = false) {
    const h = this.held.get(key); if (!h) return;
    h.metal.destroy(); h.swish?.layer?.destroy(); this.held.delete(key);
    if (!stays) this.world.curl(h.key, h.side, null);
  }

  /** Opens a picture once. */
  private picture(id: string): Ref | null {
    const old = this.open.get(id);
    if (old === null || alive(old)) return old ?? null;
    if (old) dropTexture(old);
    const made = this.world.can("capes") ? attempt(`knife ${id}`, () => texture(fromBase64(id === "mirror" ? MIRROR : KNIFEPICS[id]))) ?? null : null;
    if (id !== "mirror") log(`knife ${id} ${made ? "is ready" : "only gets plain colors"}`);
    this.open.set(id, made);
    return made;
  }

  /** Closes every picture that nobody holds. */
  private keep() { const all = [...[...this.held.values()].map(h => h.metal), ...this.tosses.metals], used = new Set(all.map(m => m.picture?.toString())); for (const [id, ref] of this.open) if (ref && (id === "mirror" ? !all.length : !used.has(ref.toString()))) { this.open.delete(id); dropTexture(ref); } }

  private start(h: Held, move: Move, n: number, now: number, grip: number) { if (move === "spin" && throws(h.kind, grip, n) && h.up[1] < 0.4) n = 0; h.from = h.last; h.fromAt = now; h.move = move; h.n = n; h.at = now; h.heard = -1; h.cues = h.key === "me" ? cues(h.kind, grip, move, n) : []; }
  /** Plays a move on your own knife. */
  play(move: Move, now: number) {
    if (this.s.cmTagGun) return;
    if (this.s.knife && move !== "draw") this.trick = { move, n: ((this.trick?.n ?? -1) + 1) % 10 };
    for (const h of this.held.values()) if (h.key === "me") this.start(h, move, this.trick?.n ?? 0, now, this.s.knifeGrip);
  }

  /** menu is the hand that the menu sits on right now. */
  frame(now: number, players: Player[], open: boolean, menu: Side | null, wheel: boolean, away: (key: string) => boolean = () => false) {
    const { s, world } = this, head = world.head();
    const hideOwn = !!s.cmTagGun;
    if (hideOwn) { if (!this.hidingOwn) { this.hidingOwn = true; this.clearOwn(); } }
    else this.hidingOwn = false;
    if (!s.knife && !s.knifeOthers && !this.held.size && !this.tosses.count && !this.clash.count) return;
    if (head && s.knife && !hideOwn) {
      this.button(now, open || wheel || this.moving);
      // One sound per frame until all of them are there.
      if (s.knifeSound && this.ready < STEEL.length) this.ring(STEEL[this.ready++], 0);
      const { pair } = KINDS[s.knifeKind], sides: Side[] = pair ? [this.side, other(this.side)] : [this.side], fix = this.move(sides[0], wheel);
      for (const side of sides) {
        const palm = side === menu ? null : world.palm("me", side);
        // The finger that you use the menu with has to point. It cannot hold the knife then.
        if (!palm) continue;
        const gone = this.tosses.empty(side, now), speed = this.tosses.swing(now, side, palm, head, open || wheel || this.moving), h = this.held.get(`me ${side}`);
        if (speed && h) { this.held.delete(h.key + " " + side); h.swish?.layer?.destroy(); world.curl("me", side, null); this.tosses.add(now, side, h.metal, h.spot.at, h.spot.rot, h.spot.big, h.last?.fold ?? [0, 0], speed); }
        if (!speed && !gone) this.show("me", side, s.knifeKind, PAINTS[s.knifeSkin].id, palm, s.knifeGrip, SIZE[s.knifeSize], fix, now, head.pos, open && !this.moving);
      }
    } else { this.pressed = 0; this.moving = false; this.grab = this.fresh = null; }
    if (head && s.knifeOthers) {
      let n = 0;
      for (const p of players) {
        const k = !p.local && p.client?.knife, body = k ? world.body(p.key) : null;
        if (!k || !body || away(p.key) || n >= OTHERS || length(sub(body.pos, head.pos)) > FAR * world.scale()) continue;
        const kind = KINDS.findIndex(x => x.id === k.kind);
        if (kind < 0 || !PAINTS.some(x => x.id === k.skin)) continue;
        n++;
        for (const side of KINDS[kind].pair ? [k.side, other(k.side)] : [k.side]) {
          const palm = world.palm(p.key, side);
          if (!palm) continue;
          this.show(p.key, side, kind, k.skin, palm, k.grip, 1, k.fix ?? null, now, head.pos, false);
          // Only a new trick counts and not the one from before you came.
          const h = this.held.get(`${p.key} ${side}`), trick = p.client!.trick;
          if (h && trick?.n !== h.trick) { if (trick && h.trick !== undefined) this.start(h, trick.move, trick.n, now, k.grip); h.trick = trick?.n ?? -1; } else if (h) h.trick ??= -1;
        }
      }
    }
    let gone = false; const out = this.tosses.count;
    for (const [key, h] of this.held) if (h.seen !== now) { this.drop(key); gone = true; }
    if (head) { this.tosses.frame(now, players, head.pos, side => world.palm("me", side)); this.touch(now, head.pos); }
    if (this.tosses.count < out) gone = true;
    if (gone || this.changed) { this.changed = false; this.keep(); }
  }

  /** Two knives of two people that hit each other. */
  private touch(now: number, eye: V3) {
    const { s, world } = this, all = s.knifeClash ? [...this.held.values()] : [], blades: Blade[] = [];
    if (all.some(h => h.key !== all[0].key)) for (const h of all) if (h.last) { const { at, rot, big } = h.spot, [a, b] = edge(h.kind, h.last.fold).map(v => add(at, rotate(rot, times(v, big)))); blades.push({ who: h.key, key: `${h.key} ${h.side}`, a, b, size: h.big }); }
    if (!blades.length && !this.clash.count) return;
    this.clash.frame(now, blades, eye, hit => {
      const far = length(sub(hit.at, eye)) / world.scale(); if (s.knifeSound) this.ring("clang", LOUD * 1.25 * hit.hard * Math.max(0, 1 - far / 12));
      if (s.haptics) for (const b of [hit.one, hit.two]) if (b.who === "me") world.buzz(b.key.endsWith("left") ? "left" : "right");
    });
  }

  /** The other hand takes the knife with its grip button and lets go of it where it should stay. */
  private move(side: Side, busy: boolean): Fix | null {
    const { world, s } = this, hold = other(side), h = this.moving && !busy ? this.held.get(`me ${side}`) : null, palm = h ? world.palm("me", side) : null;
    if (!h || !palm) { this.grab = null; if (this.fresh) this.fix = this.fresh; return this.fix; }
    const hand = world.hand(hold), press = world.squeeze(hold).grip, big = SIZE[s.knifeSize] * palm.fist.fit, rest = stay(h.kind, s.knifeGrip, palm.fist, big, null, 0, 0);
    if (press < (this.grab ? 0.35 : 0.6)) { if (this.grab) { this.grab = null; if (this.fresh) this.fix = this.fresh; world.buzz(hold); } return this.fix; }
    if (!this.grab) {
      const at = palm.fist.place(moved(rest, this.fix).at, moved(rest, this.fix).rot), pos = add(palm.pos, rotate(palm.rot, times(at.pos, palm.size)));
      if (length(sub(pos, hand.pos)) > REACH * palm.size) return this.fix;
      const back = conj(hand.rot);
      this.grab = { pos: rotate(back, sub(pos, hand.pos)), rot: qmul(back, qmul(palm.rot, at.rot)) };
      world.buzz(hold);
    }
    const pos = add(hand.pos, rotate(hand.rot, this.grab.pos)), rot = qmul(hand.rot, this.grab.rot), back = conj(palm.rot);
    const seen = palm.fist.back({ pos: times(rotate(back, sub(pos, palm.pos)), 1 / palm.size), rot: qmul(back, rot) });
    this.fresh = fixFor(rest, { at: seen.pos, rot: seen.rot }) ?? this.fresh;
    return this.fix;
  }

  private button(now: number, busy: boolean) {
    const { s, world, side } = this, grab = world.squeeze(side), down = s.knifeButton === 0 ? world.primary(side) : (s.knifeButton === 1 ? grab.trigger : grab.grip) > (this.pressed ? 0.4 : 0.65);
    // The wheel sits on the same button of the menu hand and only reacts to holding it.
    const shared = s.wheel && s.knifeButton === 0 && side === (s.rightHand ? "right" : "left");
    if (busy) { this.used = true; this.pressed = down ? this.pressed || now : 0; return; }
    if (down && !this.pressed) { this.pressed = now; this.used = false; }
    else if (down && !this.used && !shared && now - this.pressed >= HOLD) { this.used = true; this.play("inspect", now); }
    else if (!down && this.pressed) { if (!this.used && now - this.pressed < HOLD) this.play("spin", now); this.pressed = 0; }
  }

  /** Makes the sounds of a move while it goes on. A knife that lands in the hand can be felt too. */
  private hear(h: Held, t: number) {
    const { s, world } = this, first = h.side === this.side;
    if (t < 1.3) for (const [at, what, loud] of h.cues) if (at > h.heard && at <= t) {
      if (first && s.knifeSound) this.ring(what, loud * LOUD);
      if (s.haptics && what !== "swish" && what !== "draw" && h.move !== "draw") world.buzz(h.side);
    }
    h.heard = t;
  }
  private ring(what: Steel, loud: number) { this.world.ring?.(`knife ${what}`, () => steel(what), STEEL_RATE, loud); }

  /** The light behind a blade that is fast enough. */
  private light(h: Held, now: number, palm: Palm, s: Stay, size: number) {
    const busy = this.s.knifeTrail && !!h.move && h.move !== "inspect", w = busy ? (h.swish ??= { trail: new Swish(), layer: null, busy }) : h.swish;
    if (!w || (!busy && !w.busy)) return;
    w.trail.add(now, h.kind, palm.fist, s, size);
    const seen = this.s.knifeTrail && w.trail.draw(now, h.metal.paint);
    if (seen) { if (!w.layer?.alive) { w.layer?.destroy(); w.layer = new Layer("LibPasteSwish", -3, 2959); } const { tf } = w.layer; tf.position = palm.pos; tf.rotation = palm.rot; tf.scale = palm.size; w.layer.upload(w.trail.shape); }
    if (w.layer) w.layer.visible = seen;
    if (!(w.busy = busy || seen)) w.trail.clear();
  }

  private paint(skin: string, own: boolean): Paint {
    if (skin !== PAINTS[0].id || !own) return PAINTS.find(p => p.id === skin)!;
    const name = themeOf(this.s), c = palette(name, 1), key = [name, ...c.edge.map(v => Math.round(v * 24))].join();
    let p = this.paints.get(key);
    if (!p) { if (this.paints.size > 40) this.paints.clear(); this.paints.set(key, p = themed(c.edge, c.panel)); }
    return p;
  }

  private show(who: string, side: Side, kind: number, skin: string, palm: Palm, grip: number, bigger: number, fix: Fix | null, now: number, eye: V3, pointing: boolean) {
    const key = `${who} ${side}`, own = who === "me"; let h = this.held.get(key), at0 = now;
    // Another skin is another picture. It does not get drawn again for that.
    if (h && (h.kind !== kind || h.skin !== skin || !h.metal.alive)) { if (h.kind === kind) at0 = -1e9; this.drop(key, true); this.changed = true; h = undefined; }
    if (!h) {
      const mirror = this.picture("mirror"), picture = mirror && this.picture(`${KINDS[kind].id}/${skin}`), paint = this.paint(skin, own);
      this.held.set(key, h = {
        key: who, side, kind, skin, metal: new Metal(kind, skin, paint, picture, mirror), swish: null, heard: -1, cues: own && at0 > 0 ? cues(kind, grip, "draw", 0) : [], rest: null, spot: { at: palm.pos, rot: palm.rot, big: 1 }, big: 1,
        seen: now, turn: 0, since: now, move: "draw", n: 0, at: at0, last: null, from: null, fromAt: 0, point: 0, before: now, up: [0, 1, 0],
      });
    } else if (skin === PAINTS[0].id && h.turn % 20 === 0) h.metal.repaint(this.paint(skin, own));
    h.turn++;
    h.seen = now;
    const dt = Math.min(0.1, (now - h.before) / 1000); h.before = now;
    h.point = Math.max(0, Math.min(1, h.point + (pointing ? 1 : -1) * dt * 8));
    const time = h.move ? lasts(kind, h.move, h.n) : 1, t = (now - h.at) / time, big = bigger * palm.fist.fit;
    if (h.move && own) this.hear(h, t);
    if (h.move && t >= 1) h.move = null;
    h.up = palm.fist.way(rotate(conj(palm.rot), [0, 1, 0]));
    const { rest } = h; let s: Stay;
    if (!h.move && rest && rest.grip === grip && rest.big === big && rest.fist === palm.fist && rest.point === h.point) s = rest.s;
    else {
      s = stay(kind, grip, palm.fist, big, h.move, h.n, t, h.point, h.up);
      h.rest = h.move ? null : { s, grip, big, fist: palm.fist, point: h.point };
    }
    if (h.from) { const k = (now - h.fromAt) / MIX; if (k < 1) s = blend(h.from, s, k); else h.from = null; }
    h.last = s;
    this.world.curl(who, side, h.point && h.move ? [s.fingers[0] * (1 - h.point), s.fingers[1], s.fingers[2]] : s.fingers);
    const spot = moved(s, fix), p = palm.fist.place(spot.at, spot.rot), rot = qmul(palm.rot, p.rot), full = palm.size * big * s.size, at = add(palm.pos, rotate(palm.rot, times(p.pos, palm.size)));
    h.spot = { at, rot, big: full }; h.big = palm.size;
    this.light(h, now, palm, spot, big * s.size);
    // The light on it only changes when somebody moves enough to see that. A knife that does a trick needs every frame.
    h.metal.draw(at, rot, full, eye, s.fold, (h.move && h.move !== "inspect") || h.from ? 0 : own ? SMALL : SMALL * 3);
  }
}
