import { textWidth } from "./font.ts";
import { HEART } from "./icons.ts";
import { add, length, lookAlong, rotate, sub, type Quat, type V3 } from "./math.ts";
import { fade, hex, Mesh2D, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { TagAwp } from "./tagawp.ts";
import { Layer } from "./unity.ts";
import { other, type Player, type Side, type World } from "./world.ts";

export const ANSWERS = [
  "YES", "NO", "100 PERCENT", "FOR SURE", "MAYBE", "ASK AGAIN LATER", "NOT A CHANCE", "LOOKS GOOD", "PROBABLY", "NAH BRO",
  "BRO WHAT", "ONLY IF YOU BRANCH", "THE MONKES SAY YES", "THE MONKES SAY NO", "ASK YOUR MOM", "IN YOUR DREAMS", "TRUST ME YES", "SKILL ISSUE", "TOUCH GRASS FIRST", "I WAS SLEEPING",
];

/** Meters at normal size. A nose has to be left again before it can be booped again. */
const NEAR = 0.13, AWAY = 0.24, LIVE = 1300, POPS = 4;
const HOLD = 250, SHAKES = 4, FAST = 0.7, CALM = 280;
const WHITE = hex("#ffffff"), PINK = hex("#ff7ab8"), RED = hex("#ff5470");

interface Boop { pos: V3; at: number; layer: Layer }

/** Silly things that only you see and hear. */
export class Fun {
  private boops: Boop[] = [];
  private spare: Layer[] = [];
  private touched = new Set<string>();
  private mesh = new Mesh2D();

  private ball: Layer | null = null;
  private heldAt = 0;
  private last: { pos: V3; at: number } | null = null;
  private dir: V3 | null = null;
  private turns: number[] = [];
  private shaking = false;
  private fastAt = 0;
  private answer = -1;
  private answerAt = 0;
  private drawn = "";
  private tagAwp: TagAwp;

  constructor(private s: Settings, private world: World) { this.tagAwp = new TagAwp(s, world); }

  /** The AWP sound that Tag Gun shares with TagAWP. */
  get awpSound() { return this.tagAwp.sound; }

  stop() {
    this.tagAwp.stop();
    for (const l of [...this.boops.map(b => b.layer), ...this.spare, this.ball]) l?.destroy();
    this.boops = []; this.spare = []; this.touched.clear(); this.ball = null;
    this.drop();
  }

  /** busy is true while the menu sits on the hand that would hold the ball. */
  frame(now: number, players: Player[], busy: boolean) {
    this.tagAwp.frame(now);
    if (this.s.boop) this.reach(now, players); else this.touched.clear();
    if (this.boops.length) this.float(now); else if (!this.s.boop && this.spare.length) { for (const l of this.spare) l.destroy(); this.spare = []; }
    if (this.s.ball8) this.magic(now, busy); else if (this.ball) { this.ball.destroy(); this.ball = null; this.drop(); }
  }

  // ---- boop ---

  private reach(now: number, players: Player[]) {
    const { world, s, touched } = this, hands = (["left", "right"] as Side[]).map(side => ({ side, spots: [world.ball(side), world.finger(side)] })), here = new Set<string>();
    for (const p of players) {
      if (p.local) continue;
      const nose = world.nose(p.key);
      if (!nose) continue;
      for (const { side, spots } of hands) {
        const id = `${side} ${p.key}`, far = Math.min(...spots.map(v => length(sub(v, nose.pos)))) / nose.size;
        if (far > AWAY) continue;
        here.add(id);
        if (far > NEAR || touched.has(id)) continue;
        touched.add(id);
        if (s.sound) world.click(2, side);
        if (s.haptics) world.buzz(side);
        this.pop(nose.pos, now);
      }
    }
    for (const id of touched) if (!here.has(id)) touched.delete(id);
  }

  private pop(pos: V3, now: number) {
    if (this.boops.length >= POPS) this.spare.push(this.boops.shift()!.layer);
    this.boops.push({ pos, at: now, layer: this.spare.pop() ?? new Layer("LibPasteBoop", 20, 3900) });
  }

  private float(now: number) {
    const head = this.world.head(), size = this.world.scale();
    this.boops = this.boops.filter(b => {
      const t = (now - b.at) / LIVE;
      if (t < 1 && head && b.layer.alive) return true;
      b.layer.visible = false;
      if (b.layer.alive) this.spare.push(b.layer); else b.layer.destroy();
      return false;
    });
    for (const b of this.boops) {
      const t = (now - b.at) / LIVE, m = this.mesh, alpha = Math.min(1, (1 - t) * 2.5), grow = Math.min(1, t * 8);
      m.clear();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4, out = 45 + 95 * Math.sqrt(t);
        m.bitmap(HEART, Math.cos(a) * out, Math.sin(a) * out * 0.7 + 90 * t, (2 + (i % 3) * 0.8) * grow, fade(i % 2 ? PINK : RED, alpha));
      }
      m.text("BOOP!", 1.5, 88 + 45 * t, 4.4 * grow, fade(hex("#2a0d1c"), alpha * 0.7));
      m.text("BOOP!", 0, 90 + 45 * t, 4.4 * grow, fade(WHITE, alpha));
      this.place(b.layer, b.pos, head!.pos, 0.001 * size);
      b.layer.upload(m);
      b.layer.visible = true;
    }
  }

  private place(layer: Layer, pos: V3, eye: V3, scale: number) {
    layer.tf.position = pos;
    layer.tf.rotation = lookAlong(sub(pos, eye)) as Quat;
    layer.tf.scale = scale;
  }

  // ---- magic 8 ball ---

  private drop() { this.heldAt = 0; this.last = this.dir = null; this.turns = []; this.shaking = false; this.answer = -1; this.drawn = ""; }

  private magic(now: number, busy: boolean) {
    const { world, s } = this, side: Side = other(s.rightHand ? "left" : "right"), head = world.head(), holds = !busy && !!head && world.squeeze(side).grip > (this.heldAt ? 0.4 : 0.7);
    if (!holds) { if (this.heldAt) this.drop(); if (this.ball) this.ball.visible = false; return; }
    this.heldAt ||= now;
    if (now - this.heldAt < HOLD) return;
    const hand = world.hand(side), size = world.scale();
    this.shake(sub(hand.pos, head.pos), now, size, side);
    if (this.ball && !this.ball.alive) { this.ball.destroy(); this.ball = null; }
    if (!this.ball) { this.ball = new Layer("LibPasteBall", 21, 3901); this.drawn = ""; }
    this.place(this.ball, add(hand.pos, [0, 0.13 * size, 0]), head.pos, 0.0009 * size);
    const pop = this.answer < 0 ? 1 : Math.min(1, (now - this.answerAt) / 220), key = [this.answer, pop, this.shaking, themeOf(s)].join();
    if (key !== this.drawn) { this.drawn = key; this.paint(pop); this.ball.upload(this.mesh); }
    this.ball.visible = true;
  }

  /** Counts how often the hand turns around. Walking does not count because it is measured from your head. */
  private shake(pos: V3, now: number, size: number, side: Side) {
    const { last } = this;
    if (!last) { this.last = { pos, at: now }; return; }
    const dt = (now - last.at) / 1000;
    if (dt < 0.02) return;
    this.last = { pos, at: now };
    if (dt > 0.3) return;
    const v = sub(pos, last.pos), speed = length(v) / dt / size;
    this.turns = this.turns.filter(t => now - t < 1200);
    if (speed > FAST) {
      this.fastAt = now;
      const d = this.dir;
      if (d && v[0] * d[0] + v[1] * d[1] + v[2] * d[2] < 0) this.turns.push(now);
      this.dir = v;
      if (!this.shaking && this.turns.length >= SHAKES) { this.shaking = true; this.answer = -1; }
    } else if (this.shaking && now - this.fastAt > CALM) {
      this.shaking = false; this.turns = []; this.dir = null;
      this.answer = this.pick();
      this.answerAt = now;
      if (this.s.sound) this.world.click(2, side);
      if (this.s.haptics) this.world.buzz(side);
    }
  }

  private before = -1;
  /** Never the same one twice in a row. */
  private pick() {
    let n = Math.floor(Math.random() * ANSWERS.length);
    if (n === this.before) n = (n + 1) % ANSWERS.length;
    return (this.before = n);
  }

  private paint(pop: number) {
    const m = this.mesh.clear(), c = palette(themeOf(this.s), 1), dot = (x: number, y: number, r: number, paint: Rgba) => m.round(x, y, r * 2, r * 2, r, paint);
    dot(0, 0, 52, hex("#050507")); dot(0, 0, 50, hex("#17171c")); dot(-4, 5, 42, hex("#202027")); dot(-20, 26, 9, fade(WHITE, 0.35));
    if (this.answer < 0) { dot(0, 0, 25, WHITE); m.text("8", 0, 0, 4.6, hex("#101014")); }
    else { dot(0, 0, 29, hex("#0a0f2c")); dot(0, 0, 26, hex("#2b46d8")); m.text("?!", 0, 0, 3, WHITE); }
    const text = this.answer >= 0 ? ANSWERS[this.answer] : this.shaking ? "..." : "SHAKE ME", size = this.answer < 0 ? 1.8 : 2.4 * pop, w = textWidth(text, size) + 34, y = 88;
    m.round(0, y, w, 40, 13, fade(c.panel, 0.95)); m.ring(0, y, w, 40, 13, 2.6, c.edge); m.text(text, 0, y, size, WHITE);
  }
}
