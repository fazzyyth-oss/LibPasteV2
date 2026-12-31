import { Heap, type Piece } from "./bits.ts";
import { Drips, DRIPS } from "./drip.ts";
import type { Stay } from "./flips.ts";
import { cross } from "./fist.ts";
import { add, conj, length, qmul, ribbon, rotate, sub, times, toward, type Quat, type V3 } from "./math.ts";
import type { Metal } from "./metal.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { edge } from "./swish.ts";
import type { Steel } from "./steel.ts";
import { palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import type { Player, Pose, Side, World } from "./world.ts";

/** How many can be out at once and how far one flies in meters and when the hand has a new one. */
export const MOST = 5; const FAR = 12, AGAIN = 420;
/** Meters per second that the hand needs and how fast the knife is then. */
const SWING = 2.1, SLOW = 6, FAST = 14, PULL = 6;
const GROWN = 1.3, TAP = 260, MELT = 220, BACK = 260, STAYS = [5000, 15000, 60000, Infinity];
/** How deep the tip goes into something. */
const DEEP = 0.034, DEEPER = 0.06;

interface Flying {
  metal: Metal; big: number; fold: Stay["fold"]; mid: V3; tip: V3; side: Side; n: number;
  at: V3; rot: Quat; speed: V3; from: Quat; frame: Quat; lean: number; /** A turn around its own length so you see the side with the picture and not only the edge. */ twist: Quat; born: number; gone: number;
  state: "fly" | "stuck" | "back" | "melt"; since: number;
  /** Who it sits in and where that is seen from their body or their head. */
  on: { key: string; head: boolean; pos: V3; rot: Quat; wound: V3 } | null; next: number; drops: number;
}
interface Hand { track: { t: number; hand: V3; head: V3 }[]; down: number; threw: number; empty: number; busy: boolean }

const about = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const unit = (v: V3): V3 => times(v, 1 / (length(v) || 1));
const twisted = (axis: V3, a: number): Quat => [...times(unit(axis), Math.sin(a / 2)), Math.cos(a / 2)] as Quat;

/** Knives that you throw. Only you see them fly and nothing gets told to anybody. They touch nobody and push nothing. */
export class Tosses {
  private out: Flying[] = []; private hands: Record<Side, Hand> = { left: this.hand(), right: this.hand() };
  private drips = new Drips(); private heap = new Heap(); private layer: Layer | null = null; private before = 0; private n = 0;
  private hung = new Map<object, Flying>();
  private quiet = false;
  constructor(private s: Settings, private world: World, private ring: (what: Steel, loud: number) => void) {}
  private hand(): Hand { return { track: [], down: 0, threw: 0, empty: 0, busy: false }; }

  get count() { return this.out.length; }
  /** The knives that are out so nobody closes their pictures. */
  get metals(): Metal[] { return this.out.map(f => f.metal); }
  stop() { for (const f of this.out) f.metal.destroy(); this.out = []; this.drips.clear(); this.hung.clear(); this.layer?.destroy(); this.layer = null; this.hands = { left: this.hand(), right: this.hand() }; }

  /** True while there is no knife in that hand. */
  empty(side: Side, now: number): boolean { const h = this.hands[side]; if (h.empty && now >= h.empty && this.out.length < MOST) h.empty = 0; return !!h.empty; }

  /** Watches the hand. The answer is how fast a knife leaves it when somebody throws one in this frame. */
  swing(now: number, side: Side, hand: Pose, head: Pose, busy: boolean): V3 | null {
    const h = this.hands[side], { s, world } = this, size = world.scale(), sq = world.squeeze(side), press = s.knifeButton === 2 ? sq.trigger : sq.grip;
    h.track.push({ t: now, hand: hand.pos, head: head.pos }); while (h.track.length > 2 && h.track[0].t < now - 130) h.track.shift();
    if (!s.knifeThrow || busy) { h.busy = true; h.down = 0; return null; }
    if (h.busy) { if (press > 0.3) return null; h.busy = false; }
    if (!h.down) { if (press > 0.6) h.down = now; return null; }
    if (press > 0.3) return null;
    const long = now - h.down; h.down = 0;
    // The hand is already slower when the button comes up so the fastest bit of the last moment counts.
    let best: V3 = [0, 0, 0], swing = 0;
    for (let i = 0; i < h.track.length; i++) for (let j = i + 1; j < h.track.length; j++) {
      const a = h.track[i], b = h.track[j], dt = (b.t - a.t) / 1000; if (dt < 0.024 || dt > 0.07) continue;
      const v = times(sub(b.hand, a.hand), 1 / dt), own = length(sub(v, times(sub(b.head, a.head), 1 / dt))); if (own > swing) { swing = own; best = v; }
    }
    if (swing > SWING * size && !this.empty(side, now) && this.out.length < MOST && world.touching(side) !== true) {
      // Nobody aims well with a stick of plastic. It goes a bit more to where you look.
      const look = rotate(head.rot, [0, 0, 1]), way = unit(best), dot = way[0] * look[0] + way[1] * look[1] + way[2] * look[2], dir = dot > 0.5 ? unit(add(times(way, 0.68), times(look, 0.32))) : way;
      h.threw = now; h.empty = now + AGAIN;
      return times(dir, Math.max(SLOW, Math.min(FAST, (swing / size) * 1.8)) * size);
    }
    if (long < TAP && this.out.length) this.recall(now);
    return null;
  }

  /** The knife leaves the hand and keeps everything that it looks like. */
  add(now: number, side: Side, metal: Metal, at: V3, rot: Quat, big: number, fold: Stay["fold"], speed: V3) {
    const v = unit(speed), [root, tip] = edge(metal.kind, fold), way = sub(tip, root), mid = times(tip, 0.42), up: V3 = Math.abs(v[1]) < 0.96 ? [0, 1, 0] : [0, 0, 1], axis = unit(cross(up, v));
    // A bit bigger so you still see it from far away.
    this.out.push({ metal, big: big * GROWN, fold, mid, tip, side, n: this.n++, at: add(at, rotate(rot, times(mid, big))), rot, from: rot, speed, frame: ribbon(v, axis), lean: -Math.atan2(way[1], way[0]), twist: twisted(way, this.n % 2 ? -1 : 1), born: now, gone: 0, state: "fly", since: now, on: null, next: 0, drops: 0 });
    this.ring("swish", 1); if (this.s.haptics) this.world.buzz(side);
  }
  recall(now: number) { for (const f of this.out) if (f.state === "stuck" || f.state === "fly") { f.state = "back"; f.since = now; f.from = f.rot; f.speed = f.at; f.on = null; } }

  frame(now: number, players: Player[], eye: V3, hand: (side: Side) => Pose | null) {
    if (this.s.cmTagGun) { if (!this.quiet) { this.quiet = true; this.stop(); } return; }
    this.quiet = false;
    const dt = Math.min(0.05, Math.max(0, (now - this.before) / 1000)); this.before = now;
    if (!this.out.length && !this.drips.count) { if (this.layer) this.layer.visible = false; return; }
    const { s } = this;
    this.out = this.out.filter(f => {
      let ok = f.metal.alive;
      if (ok && (!s.knife || !s.knifeThrow) && f.state !== "melt") { f.state = "melt"; f.since = now; }
      if (ok && f.state === "fly") this.fly(f, now, dt, players);
      else if (ok && f.state === "stuck") this.sit(f, now);
      else if (ok && f.state === "back") {
        const to = hand(f.side), k = (now - f.since) / BACK;
        if (!to || k >= 1) { ok = false; if (to) { this.ring("catch", 0.7); if (s.haptics) this.world.buzz(f.side); } }
        else { const u = k * k * (3 - 2 * k), way = sub(to.pos, f.speed); f.at = add(add(f.speed, times(way, u)), [0, Math.sin(Math.PI * k) * 0.25 * this.world.scale(), 0]); f.rot = qmul(f.from, about(k * 14)); }
      }
      if (ok && f.state === "melt" && now - f.since >= MELT) ok = false;
      if (!ok) { f.metal.destroy(); return false; }
      const big = f.big * (f.state === "melt" ? Math.max(0.02, 1 - (now - f.since) / MELT) : f.state === "back" ? 1 - (1 - 1 / GROWN) * ((now - f.since) / BACK) : 1);
      f.metal.draw(sub(f.at, rotate(f.rot, times(f.mid, big))), f.rot, big, eye, f.fold, f.state === "stuck" ? 0.03 : 0);
      return true;
    });
    this.bleed(now, dt, eye);
  }

  private fly(f: Flying, now: number, dt: number, players: Player[]) {
    const { world } = this, size = world.scale(), t = (now - f.born) / 1000;
    f.speed = add(f.speed, [0, -PULL * size * dt, 0]);
    const fast = length(f.speed), v = times(f.speed, 1 / (fast || 1)), step = fast * dt, reach = step + length(f.tip) * f.big * 0.45;
    const spin = qmul(qmul(f.frame, about(f.lean + t * 21)), f.twist), hit = this.body(f.at, v, reach, players), wall = world.wall(f.at, v, reach), free = wall !== null && wall < reach - 1e-4 ? wall : null;
    if (hit && (free === null || hit.d <= free)) return this.stick(f, now, add(f.at, times(v, hit.d)), v, hit);
    if (free !== null) return this.stick(f, now, add(f.at, times(v, free)), v, null);
    f.at = add(f.at, times(v, step)); f.gone += step; f.rot = t < 0.09 ? toward(f.from, spin, t / 0.09) : spin;
    if (f.gone > FAR * size) { f.state = "melt"; f.since = now; }
  }

  /** The first body on the way. A head is a ball and the rest is a round thing below it. */
  private body(at: V3, v: V3, reach: number, players: Player[]): { d: number; key: string; head: boolean; frame: Pose; size: number } | null {
    let best: ReturnType<Tosses["body"]> = null;
    for (const p of players) {
      if (p.local) continue;
      const b = this.world.body(p.key); if (!b || length(sub(b.pos, at)) > reach + 1.2 * b.size) continue;
      const st = this.world.stance(p.key); if (!st) continue;
      const k = st.size, skull = add(st.head.pos, rotate(st.head.rot, [0, 0.05 * k, 0.02 * k])), low = add(st.head.pos, rotate(st.root.rot, [0, -0.44 * k, -0.02 * k])), high = add(st.head.pos, rotate(st.root.rot, [0, -0.12 * k, -0.02 * k])), long = sub(low, high), ll = long[0] ** 2 + long[1] ** 2 + long[2] ** 2;
      for (let d = 0; d <= reach && (!best || d < best.d); d += 0.02) {
        const q = add(at, times(v, d)), head = length(sub(q, skull)) < 0.135 * k; let in_ = head;
        if (!in_) { const w = sub(q, high), u = Math.max(0, Math.min(1, (w[0] * long[0] + w[1] * long[1] + w[2] * long[2]) / ll)); in_ = length(sub(w, times(long, u))) < 0.15 * k; }
        if (in_) { best = { d, key: p.key, head, frame: head ? st.head : st.root, size: k }; break; }
      }
    }
    return best;
  }

  private stick(f: Flying, now: number, at: V3, v: V3, who: ReturnType<Tosses["body"]>) {
    const { world, s } = this, size = world.scale(), head = world.head()?.pos ?? at, tilt = 0.52 + Math.sin(f.n * 2.4) * 0.16;
    f.state = "stuck"; f.since = now; f.rot = qmul(qmul(ribbon(v, unit(cross(Math.abs(v[1]) < 0.96 ? [0, 1, 0] : [0, 0, 1], v))), about(f.lean + tilt)), f.twist);
    f.at = add(sub(add(at, times(v, (who ? DEEPER : DEEP) * size)), rotate(f.rot, times(f.tip, f.big))), rotate(f.rot, times(f.mid, f.big)));
    if (who) { const back = conj(who.frame.rot), local = (p: V3) => times(rotate(back, sub(p, who.frame.pos)), 1 / who.size); f.on = { key: who.key, head: who.head, pos: local(f.at), rot: qmul(back, f.rot), wound: local(at) }; f.next = now + 120; }
    const far = length(sub(at, head)) / size; this.ring("thunk", Math.max(0.2, 1 - far / 14)); if (s.haptics && far < 3) world.buzz(f.side);
  }

  private sit(f: Flying, now: number) {
    const { world, s } = this, size = world.scale(), long = now - f.since;
    if (f.on) {
      const st = world.stance(f.on.key); if (!st) { f.state = "melt"; f.since = now; return; }
      const frame = f.on.head ? st.head : st.root; f.at = add(frame.pos, rotate(frame.rot, times(f.on.pos, st.size))); f.rot = qmul(frame.rot, f.on.rot);
      if (now >= f.next && s.drip) {
        const c = palette(themeOf(s), 1), at = add(frame.pos, rotate(frame.rot, times(f.on.wound, st.size))), down = world.wall(at, [0, -1, 0], 3 * st.size), d = this.drips.add(now, DRIPS[s.drip], at, down === null || down >= 2.95 * st.size ? null : at[1] - down, [c.edge, c.edge2], st.size);
        if (d) this.hung.set(d, f); f.drops++; f.next = now + (f.drops < 7 ? 380 : 1300);
      }
    }
    if (long > STAYS[s.knifeStay] || length(sub(f.at, world.head()?.pos ?? f.at)) > 45 * size) { f.state = "melt"; f.since = now; }
  }

  private bleed(now: number, dt: number, eye: V3) {
    const { world } = this;
    const pieces: Piece[] = this.drips.frame(now, dt, d => {
      const f = this.hung.get(d), st = f?.on && f.state === "stuck" ? world.stance(f.on.key) : null; if (!st) return null;
      const frame = f!.on!.head ? st.head : st.root; return add(frame.pos, rotate(frame.rot, times(f!.on!.wound, st.size)));
    });
    if (!this.drips.count) this.hung.clear();
    if (!pieces.length) { if (this.layer) this.layer.visible = false; return; }
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteDrip", -1, 2963); }
    this.layer.upload(this.heap.draw(pieces, eye)); this.layer.visible = true;
  }
}
