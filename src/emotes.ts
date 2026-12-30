import { beat, beatsIn, BEAT_RATE, mixing } from "./beats.ts";
import { BANANA, Heap, type Piece } from "./bits.ts";
import { blendPose, EMOTES, IDLE, spin, type Emote, type Pose as Dance } from "./dance.ts";
import type { Double } from "./double.ts";
import { drawBase, drawMonkes } from "./emotewheel.ts";
import { grip } from "./limbs.ts";
import { add, length, lookAlong, qmul, rotate, sub, times, type Quat, type V3 } from "./math.ts";
import { fade, hex, Mesh2D, mix } from "./mesh.ts";
import { NetDance } from "./netdance.ts";
import type { Moves } from "./share.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import { NECK, type Player, type Pose, type Side, type World } from "./world.ts";

/** How far away from your face the wheel is and how big one unit of it is. */
const FAR = 0.62, UNIT = 0.00088, LOUD = 0.42;
/** Meters to the copy of you. It comes closer when there is a wall. */
const AWAY = 1.65, CLOSE = 0.85;
/** You stop when you go this far. */
const STAY = 0.42, MOVED = 0.65;
const WATCH = 14, MANY = 4, POP = 280, MELT = 170, MIX = 260;
const SHADE = hex("#0a0812");
const FLAT: Quat = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];

interface Show {
  e: Emote; n: number; double: Double; spot: Pose; size: number; from: V3;
  /** When it was all built and when the first beat starts and when it began to go away. */
  born: number; start: number; over: number; asked: number;
  last: Dance; mixFrom: Dance; beat: number; mine: boolean;
}

const bounce = (t: number) => { const k = t - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };

/**
 * Dances for gorillas. A copy of your own gorilla does them in front of you.
 * Everyone in the room sees your real gorilla dance where you stand.
 */
export class Emotes {
  private mine: Show | null = null;
  private others = new Map<string, Show>();
  /** Dances that are over even though the note is still there. */
  private done = new Map<string, number>();
  private n = -1; private told: Moves | null = null;
  private wheel: { base: Layer; monkes: Layer; since: number; used: number; drawn: string; at: number } | null = null;
  private pressed = false; private aimed = false;
  private flat = new Mesh2D(); private small = new Mesh2D(); private ground = new Mesh2D();
  private stage: Layer | null = null; private fruit: Layer | null = null; private heap = new Heap();
  private ready = new Set<string>(); private mixer: { key: string; id: string; n: number; work: Generator<void, Float32Array> } | null = null;
  private net = new NetDance();
  private netPaused = false;
  private refused = 0;
  /** The one that the stick points at or -1. */
  pick = -1;
  /** Hears about it when something does not work. */
  onFail: (text: string) => void = () => {};

  constructor(private s: Settings, private world: World) {}

  get visible() { return !!this.wheel; }
  get dancing(): string | null { return this.mine && !this.mine.over ? this.mine.e.id : this.told?.id ?? null; }
  /** What other people get to know. */
  get note(): Moves | null { return this.told; }
  /** The top of the back of someone who dances right now. "copy" is the one in front of you. */
  back(key: string): (Pose & { size: number }) | null {
    const d = key === "copy" ? this.mine : this.others.get(key); if (!d?.born || !d.double.ready) return null;
    const r = d.double.root; return { pos: add(r.pos, rotate(r.rot, times(NECK, r.size))), rot: r.rot, size: r.size };
  }
  /** True while the real gorilla of someone else is out of the picture. */
  hides(key: string): boolean { return !!this.others.get(key)?.born; }

  private get side(): Side { return this.s.emoteStick === 1 ? "right" : "left"; }

  /** Ghost keeps the real rig for itself, so a dance stays on the copy for now. */
  pauseNet() { this.netPaused = true; this.net.hold(null); }
  resumeNet() { this.netPaused = false; }

  stop() {
    this.netPaused = false;
    this.net.stop();
    this.close(); this.mine?.double.release(); this.mine = null; this.told = null;
    for (const d of this.others.values()) d.double.release(); this.others.clear(); this.done.clear();
    this.stage?.destroy(); this.fruit?.destroy(); this.stage = this.fruit = null; this.mixer = null; this.ready.clear();
  }

  // ---- the wheel ---

  private close() { if (this.wheel) { this.wheel.base.destroy(); this.wheel.monkes.destroy(); this.wheel = null; } this.pick = -1; this.aimed = false; }
  private open(now: number) {
    const head = this.world.head(); if (!head) return;
    const size = this.world.scale(), front = rotate(head.rot, [0, 0, 1]), n = length(front) || 1, base = new Layer("LibPasteEmotes", 1100, 4100), monkes = new Layer("LibPasteEmotes", 1101, 4101);
    for (const l of [base, monkes]) { l.tf.position = add(head.pos, times(front, (FAR * size) / n)); l.tf.rotation = lookAlong(front); }
    this.wheel = { base, monkes, since: now, used: now, drawn: "", at: 0 }; this.pick = -1; this.aimed = false;
    if (this.s.haptics) this.world.buzz(this.side);
    if (this.s.sound) this.world.click(this.s.soundId, this.side, "open");
  }

  private steer(now: number, busy: boolean) {
    const { s, world } = this;
    if (!s.emotes || busy || !world.can("stick")) { if (this.wheel) this.close(); this.pressed = true; return; }
    const stick = world.stick(this.side); if (!stick) { if (this.wheel) this.close(); return; }
    const click = stick.down && !this.pressed, far = Math.hypot(stick.x, stick.y); this.pressed = stick.down;
    if (!this.wheel) { if (!click) return; if (this.mine && !this.mine.over) { this.end(now); if (s.haptics) world.buzz(this.side); return; } this.open(now); return; }
    const w = this.wheel;
    if (far > 0.55) {
      const n = EMOTES.length, i = ((Math.round((Math.atan2(stick.x, stick.y) / (Math.PI * 2)) * n) % n) + n) % n; this.aimed = true; w.used = now;
      if (i !== this.pick) { this.pick = i; if (s.haptics) world.buzz(this.side); }
    }
    // Letting go of the stick or a click takes the one that it pointed at.
    if (this.aimed && this.pick >= 0 && (far < 0.3 || click)) { const e = EMOTES[this.pick]; this.close(); this.play(e.id, now); if (s.sound) world.click(s.soundId, this.side, "on"); return; }
    if ((click && !this.aimed) || now - w.used > 7000 || !w.base.alive || !w.monkes.alive) { this.close(); if (s.sound) world.click(s.soundId, this.side, "close"); return; }
    const head = world.head(), key = `${this.pick} ${themeOf(s)}`, k = UNIT * world.scale() * Math.max(0.01, s.motion ? bounce(Math.min(1, (now - w.since) / 170)) : 1);
    if (head && length(sub(w.base.tf.position, head.pos)) > 1.6 * world.scale()) return this.close();
    w.base.tf.scale = w.monkes.tf.scale = k;
    if (key !== w.drawn) { w.drawn = key; w.base.upload(drawBase(this.flat, this.pick, s)); w.at = 0; }
    if (now >= w.at) { w.at = now + 32; w.monkes.upload(drawMonkes(this.small, this.pick, s, now)); }
    w.base.visible = w.monkes.visible = true;
  }

  // ---- your own ---

  /** Starts a dance. Doing it again starts it over. */
  play(id: string, now: number): boolean {
    const e = EMOTES.find(x => x.id === id), head = this.world.head();
    if (!e || !head) return false;
    this.n = (this.n + 1) % 10; this.told = { id, n: this.n };
    const old = this.mine;
    if (old && old.born && !old.over && old.double.alive) { old.e = e; old.n = this.n; old.start = now + 60; old.mixFrom = old.last; old.beat = -1; old.asked = now; return true; }
    old?.double.release(); this.mine = null;
    const spot = this.place(head), double = this.world.double("me");
    if (!spot || !double) { this.refused = now; this.told = null; this.onFail("This version of the game does not let me copy your gorilla"); return false; }
    this.mine = { e, n: this.n, double, spot, size: this.world.scale(), from: head.pos, born: 0, start: 0, over: 0, asked: now, last: IDLE, mixFrom: IDLE, beat: -1, mine: true };
    return true;
  }
  end(now: number) { this.told = null; this.net.hold(null); if (this.mine && !this.mine.over) { if (this.mine.born) this.mine.over = now; else { this.mine.double.release(); this.mine = null; } } }

  /** A free spot on the floor in front of you that looks at you. */
  private place(head: Pose): Pose | null {
    const { world } = this, size = world.scale(), f = rotate(head.rot, [0, 0, 1]), upright = rotate(head.rot, [0, 1, 0]);
    let n = Math.hypot(f[0], f[2]), x = f[0], z = f[2];
    // Looking straight up or down leaves no way forward on the floor. The top of the head still points somewhere.
    if (n < 1e-3) { n = Math.hypot(upright[0], upright[2]); x = upright[0]; z = upright[2]; }
    if (n < 1e-3) return null;
    const dir: V3 = [x / n, 0, z / n], free = world.wall(head.pos, dir, 2.6 * size) ?? 9 * size, far = Math.max(CLOSE * size, Math.min(AWAY * size, free - 0.5 * size)), at = add(head.pos, times(dir, far));
    return { pos: [at[0], this.floor(at, size, 1.02), at[2]], rot: lookAlong(times(dir, -1)) };
  }
  /** Height of the floor under a head. When there is none close by they stand in the air on the same height as you. */
  private floor(at: V3, size: number, high: number): number { const down = this.world.wall(at, [0, -1, 0], 2.4 * size); return at[1] - (down === null || down >= 2.35 * size ? high * size : down); }

  // ---- everyone ---

  frame(now: number, players: Player[], busy: boolean) {
    const { s, world } = this, head = world.head();
    this.steer(now, busy);
    if (!s.emotes && !this.others.size && !this.mine && !s.emoteOthers) { this.net.hold(null); return; }
    const m = this.mine, size = world.scale();
    if (m && !m.over && head) {
      const [x, y, z] = sub(head.pos, m.from);
      if (Math.hypot(x, z) > STAY * size || Math.abs(y) > 0.7 * size) this.end(now);
    }
    if (this.told && !this.mine) this.told = null;
    if (this.mine) { if (this.mine.double.alive && head) this.step(this.mine, now, head); else { this.mine.double.release(); this.mine = null; this.told = null; } }
    this.net.hold(!this.netPaused && this.mine && this.mine.born && !this.mine.over ? this.mine.double.netPose(this.mine.last) : null);
    if (head) this.watch(now, players, head);
    const shows = [...(this.mine ? [this.mine] : []), ...this.others.values()].filter(d => d.born);
    this.mixBeats(shows);
    this.props(shows, head);
    this.floorLight(now);
  }

  private watch(now: number, players: Player[], head: Pose) {
    const { s, world } = this, seen = new Set<string>();
    if (s.emoteOthers) for (const p of players) {
      const d = !p.local && p.client?.dance, e = d ? EMOTES.find(x => x.id === d.id) : null;
      if (!d || !e || this.done.get(p.key) === d.n) { if (!d) this.done.delete(p.key); continue; }
      const st = world.stance(p.key); if (!st || length(sub(st.head.pos, head.pos)) > WATCH * world.scale()) continue;
      let o = this.others.get(p.key);
      if (o && Math.hypot(st.head.pos[0] - o.from[0], (st.head.pos[1] - o.from[1]) * 0.7, st.head.pos[2] - o.from[2]) > MOVED * st.size) { this.done.set(p.key, d.n); continue; }
      if (o && o.n !== d.n) { o.e = e; o.n = d.n; o.start = now + 60; o.mixFrom = o.last; o.beat = -1; }
      if (!o) {
        if (this.others.size >= MANY || now - this.refused < 4000) continue;
        const double = world.double(p.key), f = rotate(st.root.rot, [0, 0, 1]), at = st.head.pos; if (!double) { this.refused = now; continue; }
        o = { e, n: d.n, double, spot: { pos: [at[0], this.floor(at, st.size, 1.02), at[2]], rot: lookAlong([f[0], 0, f[2]]) }, size: st.size, from: at, born: 0, start: 0, over: 0, asked: now, last: IDLE, mixFrom: IDLE, beat: -1, mine: false };
        this.others.set(p.key, o);
      }
      if (!o.double.alive) continue;
      seen.add(p.key);
      this.step(o, now, head);
      // It would be there twice when the real one cannot be hidden.
      if (o.born === now && !o.double.hide(true)) { seen.delete(p.key); this.done.set(p.key, d.n); this.refused = now; }
      if (o.over && now > o.over) { seen.delete(p.key); this.done.set(p.key, d.n); }
    }
    for (const [key, o] of this.others) if (!seen.has(key)) { o.double.release(); this.others.delete(key); }
  }

  /** Builds it and then moves it a bit further. */
  private step(d: Show, now: number, head: Pose) {
    const { s, world } = this;
    if (!d.born) {
      try { if (!d.double.grow(d.mine ? 4 : 2.5)) return; } catch (e: any) { d.double.release(); if (d.mine) { this.mine = null; this.told = null; this.onFail("Your gorilla could not be copied"); } this.refused = now; throw e; }
      // The first beats have to be there or it starts without a sound.
      d.born = now; d.start = now + (d.mine ? 200 : 60);
    }
    const t = (now - d.start) / 1000, b = Math.max(0, (t / 60) * d.e.bpm), k = Math.min(1, Math.max(0, (now - d.start + 60) / MIX));
    if (!d.over && d.e.once && b >= d.e.once) { if (d.mine) this.end(now); else d.over = now; }
    d.last = blendPose(d.mixFrom, d.e.pose(b), k * k * (3 - 2 * k));
    const gone = d.over ? (now - d.over) / MELT : 0, big = !d.mine ? 1 : d.over ? 1 - gone : s.motion ? bounce(Math.min(1, (now - d.born) / POP)) : 1, mixed = d.mine ? 1 : Math.min(1, (now - d.born) / 320);
    if (d.mine && gone >= 1) { d.double.release(); this.mine = null; return; }
    d.double.show(d.spot, d.size, d.last, Math.max(0.02, big), mixed * mixed * (3 - 2 * mixed));
    const beatNow = Math.floor(b);
    if (t >= 0 && !d.over && beatNow !== d.beat) {
      d.beat = beatNow;
      const away = d.mine ? 0 : length(sub(d.spot.pos, head.pos)) / (10 * world.scale()), loud = LOUD * Math.max(0, 1 - away) ** 1.4, i = beatNow % beatsIn(d.e.id), key = `${d.e.id} ${i}`;
      if (s.emoteSound && loud > 0.01 && this.ready.has(key)) world.ring?.(`beat ${key}`, () => beat(d.e.id, i), BEAT_RATE, loud);
    }
  }

  /** Makes the beats that come next a little bit in every frame. */
  private mixBeats(shows: Show[]) {
    if (!this.s.emoteSound || !this.world.ring || !this.world.can("sounds")) return;
    if (!this.mixer) for (const d of shows) {
      const n = beatsIn(d.e.id), next = Array.from({ length: n }, (_, i) => (Math.max(0, d.beat) + i) % n).find(i => !this.ready.has(`${d.e.id} ${i}`));
      if (next !== undefined) { this.mixer = { key: `${d.e.id} ${next}`, id: d.e.id, n: next, work: mixing(d.e.id, next) }; break; }
    }
    const m = this.mixer; if (!m) return;
    for (const until = Date.now() + 2.5; ;) {
      const r = m.work.next();
      if (r.done) { this.world.ring(`beat ${m.key}`, () => r.value, BEAT_RATE, 0); this.ready.add(m.key); this.mixer = null; return; }
      if (Date.now() >= until) return;
    }
  }

  /** Bananas. */
  private props(shows: Show[], head: Pose | null) {
    const pieces: Piece[] = [];
    if (head) for (const d of shows) if (d.e.hold) {
      const p = d.last, big = d.double.root.size, body = { pos: p.body, rot: spin(p.turn) };
      for (const left of [true, false]) {
        const h = left ? p.left : p.right, go = (v: V3) => (p.rel ? rotate(body.rot, v) : v), at = p.rel ? add(body.pos, rotate(body.rot, h.at)) : h.at, g = grip(go(h.out), go(h.back), left), palm: V3 = [left ? 0.035 : -0.035, 0, 0.1];
        pieces.push({ bit: BANANA, pos: add(d.spot.pos, rotate(d.spot.rot, times(add(at, rotate(g, palm)), big))), rot: qmul(d.spot.rot, qmul(g, left ? [0, 1, 0, 0] : [0, 0, 0, 1])), size: 0.3 * big });
      }
    }
    if (!pieces.length) { if (this.fruit) this.fruit.visible = false; return; }
    if (!this.fruit?.alive) { this.fruit?.destroy(); this.fruit = new Layer("LibPasteBanana", -1, 2962); }
    this.fruit.upload(this.heap.draw(pieces, head!.pos)); this.fruit.visible = true;
  }

  /** A shadow and a ring of light under your copy that jumps with the beat. */
  private floorLight(now: number) {
    const d = this.mine;
    if (!d?.born) { if (this.stage) this.stage.visible = false; return; }
    if (!this.stage?.alive) { this.stage?.destroy(); this.stage = new Layer("LibPasteStage", -3, 2945); }
    const { stage, ground: m } = this, c = palette(themeOf(this.s), 1), b = Math.max(0, ((now - d.start) / 60000) * d.e.bpm), hit = Math.exp(-(b % 1) * 4), size = d.double.root.size, ends = d.over ? Math.max(0, 1 - (now - d.over) / MELT) : Math.min(1, (now - d.born) / 200), main = mix(c.edge, c.edge2, 0.5 + 0.5 * Math.sin(b * Math.PI / 4));
    m.clear(); const N = 48, rows: [number, number, boolean?][] = [[0, 0.5, true], [16, 0.34, true], [30, 0.12, true], [40, 0.12 + 0.12 * hit], [47, 0.95], [50, 0.95], [58 + 5 * hit, 0.16 + 0.1 * hit], [76 + 10 * hit, 0]], base = m.count;
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, x = Math.sin(a), y = Math.cos(a), color = mix(main, c.edge2, 0.5 + 0.5 * Math.sin(a + b)); for (const [r, al, dark] of rows) m.vert(x * r, y * r, fade(dark ? SHADE : color, al * ends)); }
    for (let i = 0; i < N; i++) for (let k = 0; k + 1 < rows.length; k++) { const p = base + i * rows.length + k, o = base + ((i + 1) % N) * rows.length + k; m.tri(p, p + 1, o + 1); m.tri(p, o + 1, o); }
    stage.tf.position = add(d.spot.pos, [0, 0.012 * size, 0]); stage.tf.rotation = FLAT; stage.tf.scale = 0.0115 * size; stage.upload(m); stage.visible = true;
  }
}
