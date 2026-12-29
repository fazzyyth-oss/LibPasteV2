// Pretend people whose bodies go through pretend internet. They stand on a flat floor with a few boxes on it.
import { Checker } from "../src/checker.ts";
import { add, qmul, rotate, times, type Quat, type V3 } from "../src/math.ts";
import type { Player, Stance, World } from "../src/world.ts";

/** Head and hands are seen from the body. */
export interface Body { root: V3; yaw: number; head: Quat; hands: [V3, V3] }
export type Act = (t: number) => Body;
type Box = [middle: V3, half: V3];

/** What everyone else gets to see of someone who runs around. */
export const seen = (of: Act, secs: number, late = 0.13): Act => { let p: V3 | null = null; const all = film(secs, t => { const b = of(t - late); p = p ? mix(p, b.root, 0.075) : b.root; return { ...b, root: p }; }); return all; };
const clock = (): number => (globalThis as any).performance.now();
let seed = 1;
export const sow = (n: number) => { seed = n * 7919 + 17; };
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283 * rnd());
export const turn = (x: number, y: number, z = 0): Quat => { const q = (a: number, k: number): Quat => { const o: Quat = [0, 0, 0, Math.cos(a / 2)]; o[k] = Math.sin(a / 2); return o; }; return qmul(qmul(q(y, 1), q(x, 0)), q(z, 2)); };
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mixQ = (a: Quat, b: Quat, k: number): Quat => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i] * s - v) * k), n = Math.hypot(...q); return q.map(v => v / n) as Quat; };
/** Slow wandering noise. */
const wander = (tau: number, size: number) => { let v = gauss() * size, last = 0; return (t: number) => { const dt = Math.max(0, t - last), k = Math.exp(-dt / tau); last = t; return (v = v * k + gauss() * size * Math.sqrt(1 - k * k)); }; };
/** Makes the whole way first so it can be asked for any moment. */
const film = (secs: number, step: (t: number, dt: number) => Body): Act => { const dt = 1 / 90, all: Body[] = []; for (let t = 0; t < secs + 1; t += dt) all.push(step(t, dt)); return t => all[Math.max(0, Math.min(all.length - 1, Math.round(t / dt)))]; };

// ---- normal people ---

/** Stands around and talks with the hands. sway is how far they walk around in their own room. */
export const talker = (secs: number, sway = 0.15, high = 0.55): Act => {
  const at = [wander(4, sway), wander(4, sway)], look = [wander(1.5, 0.25), wander(3, 0.8)], w = Array.from({ length: 6 }, () => wander(0.5, 0.13));
  return film(secs, t => ({ root: [at[0](t), high + 0.01 * Math.sin(t * 2), at[1](t)], yaw: look[1](t), head: turn(look[0](t), 0), hands: [[-0.3 + w[0](t), -0.2 + w[1](t), 0.3 + w[2](t)], [0.3 + w[3](t), -0.2 + w[4](t), 0.3 + w[5](t)]] }));
};
/** Runs on the hands. Every push gives a new speed and then only gravity counts. goal makes them follow someone. */
export const runner = (secs: number, speed: number, hop: number, from: V3 = [0, 0, 0], goal?: Act, tight = 2): Act => {
  let p: V3 = [from[0], 0.75, from[2]], v: V3 = [0, 0, 0], face = rnd() * 6.28, hold = 0.12, side = 0, spot: V3 = [0, 0, 0], grip = true; const look = wander(1, 0.2), rest = [wander(0.4, 0.06), wander(0.4, 0.06)];
  return film(secs, (t, dt) => {
    if (grip) {
      hold -= dt; p = [p[0] + v[0] * dt * 0.5, Math.max(0.6, p[1] - 0.2 * dt), p[2] + v[2] * dt * 0.5];
      if (hold <= 0) {
        grip = false; face += gauss() * 0.35; let vx = Math.sin(face) * speed, vz = Math.cos(face) * speed;
        if (goal) { const g = goal(t - 0.25).root, o = goal(t - 0.35).root; vx = (g[0] - o[0]) * 10 + (g[0] + 0.9 - p[0]) * tight; vz = (g[2] - o[2]) * 10 + (g[2] - p[2]) * tight; const n = Math.hypot(vx, vz), k = Math.min(1, 6.5 / (n || 1)); vx *= k; vz *= k; if (n > 0.3) face = Math.atan2(vx, vz); }
        v = [vx, hop * (0.8 + rnd() * 0.4), vz]; side = 1 - side;
      }
    } else {
      v[1] -= 9.81 * dt; p = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt];
      // An arm reaches the ground again.
      if (p[1] < 0.78 && v[1] < 0) { grip = true; hold = 0.09 + rnd() * 0.07; spot = [p[0] + (side ? 0.22 : -0.22), 0.02, p[2]]; }
    }
    const yaw = face, back = turn(0, -yaw), down = rotate(back, [spot[0] - p[0], spot[1] - p[1], spot[2] - p[2]]), reach = grip ? 1 : Math.max(0, Math.min(1, (1.1 - p[1]) / 0.3)) * (v[1] < 0 ? 1 : 0), hands = [0, 1].map(h => { const free: V3 = [(h ? 0.3 : -0.3), -0.35 + rest[h](t), 0.25 + (h === side ? 0.1 : -0.15)]; return h === side ? mix(free, grip ? down : [h ? 0.22 : -0.22, 0.03 - p[1], 0.1], reach) : free; }) as [V3, V3];
    return { root: p, yaw, head: turn(0.2 + look(t), 0), hands };
  });
};
/** Climbs up a wall at x and jumps down again. One hand is always on it. */
export const climber = (secs: number, x: number): Act => {
  let y = 0.6, v = 0, up = true; return film(secs, (t, dt) => {
    if (up) { y += 2.2 * dt; if (y > 7) up = false; v = 1; } else { v -= 9.81 * dt; y += v * dt; if (y < 0.6) { y = 0.6; up = true; } }
    const k = Math.floor(t * 3) % 2; return { root: [x - 0.45 - (up ? 0 : 0.5), y, 0], yaw: Math.PI / 2, head: turn(-0.3, 0), hands: [[-0.2, (k ? 0.3 : -0.1), up ? 0.42 : 0.2], [0.2, (k ? -0.1 : 0.3), up ? 0.42 : 0.2]] };
  });
};
/** Something that moves nine numbers the same way again and again. */
const wave = (period: number, amp = 0.28, sharp = 3) => { const H = Array.from({ length: 9 }, (_, d) => Array.from({ length: sharp }, (_, k) => [gauss() * (d < 3 ? 0.35 : amp) / (k + 1), rnd() * 6.283])); return (t: number) => H.map(all => all.reduce((sum, [a, p], k) => sum + a * Math.sin(6.283 * (k + 1) * t / period + p), 0)); };
const posed = (root: V3, yaw: number, n: number[]): Body => ({ root, yaw, head: turn(0.5 * n[0], 0.0 * n[1], 0.4 * n[2]), hands: [[-0.35 + n[3], 0.1 + n[4], 0.25 + n[5]], [0.35 + n[6], 0.1 + n[7], 0.25 + n[8]]] });
/** A real person who does the same dance over and over. Time and size are a bit different every time. */
export const dancer = (secs: number, period: number, beat = false): Act => {
  const base = wave(period), offs = Array.from({ length: 9 }, () => wander(2.5, beat ? 0.012 : 0.02)); let phase = 0, rate = 1, round = 0, amps = Array(9).fill(1);
  return film(secs, (t, dt) => { phase += dt * rate; const r = Math.floor(phase / period); if (r !== round) { round = r; rate = 1 + gauss() * (beat ? 0.02 : 0.03) + (beat ? ((t - phase) / period) * 0.7 : 0); amps = amps.map(() => 1 + gauss() * (beat ? 0.04 : 0.07)); } const n = base(phase); return posed([0, 0.6, 0], 0.1 * Math.sin(t), n.map((v, i) => v * amps[i] + offs[i](t))); });
};

// ---- everyone else ---

/** Only what the game itself can do: a figure on legs with the same move over and over. y is how high the chest is. */
export const emote = (period: number, y = 1.2, root: V3 = [0, 0, 0]): Act => { const base = wave(period), neck = 0.7 + rnd() * 0.4; return t => { const b = posed([root[0] + 0.05 * Math.sin((6.283 * t) / period), y + 0.05 * Math.sin((12.566 * t) / period), root[2]], 0.3, base(t)); b.head = qmul(turn(0, neck * Math.sin((6.283 * t) / period)), b.head); return b; }; };
/** Walks on legs: smooth turns and arms that swing. rest makes them stop for a moment from time to time. */
export const walker = (secs: number, speed: number, y = 1.2, from: V3 = [0, 0, 0], rest = 0): Act => { let p: V3 = [from[0], y, from[2]], face = rnd() * 6.28, bend = 0; return film(secs, (t, dt) => {
  bend += (gauss() * 2 - bend) * dt; face += bend * dt; const go = rest && t % (rest * 4) < rest ? 0 : speed; p = [p[0] + Math.sin(face) * go * dt, y + (go ? 0.03 * Math.sin(t * 11) : 0), p[2] + Math.cos(face) * go * dt];
  const s = go ? Math.sin(t * 5.5) * 0.25 : 0.02 * Math.sin(t * 2); return { root: add(p, [0.004 * Math.sin(t * 7), 0.004 * Math.sin(t * 5), 0]), yaw: face, head: turn(0.05, 0), hands: [[-0.28, y < 0.9 ? -0.2 : -0.35, s], [0.28, y < 0.9 ? -0.2 : -0.35, -s]] };
}); };
/** The second account that plays the legs of the first one. */
export const legs = (of: Act, late = 0.03): Act => t => { const b = of(t - late), s = Math.sin(t * 5.5) * 0.3; return { root: add(b.root, [0.03, -0.45, 0]), yaw: b.yaw, head: turn(1.2, 0), hands: [[-0.12, -0.6, s], [0.12, -0.6, -s]] }; };
export const flyer = (secs: number, y: number, speed: number): Act => { const talk = talker(secs); return t => { const b = talk(t); return { ...b, root: [Math.sin(t * 0.3) * speed * 3.3, y + Math.sin(t * 0.7), Math.cos(t * 0.3) * speed * 3.3] }; }; };
/** Runs on invisible floors high up. */
export const platforms = (secs: number, y: number): Act => { const run = runner(secs, 4, 2.4); return t => { const b = run(t); return { ...b, root: add(b.root, [0, y, 0]) }; }; };
/** Big jumps on the open field. power is how fast they leave the ground. */
export const jumper = (secs: number, power: number): Act => { let p: V3 = [0, 0.7, 0], v: V3 = [0, 0, 0], wait = 0.3, face = 0; const talk = talker(secs); return film(secs, (t, dt) => {
  if (p[1] <= 0.7 && v[1] <= 0) { wait -= dt; v = [0, 0, 0]; if (wait <= 0) { wait = 0.3; face += 1; const a = 0.85 + rnd() * 0.15; v = [Math.sin(face) * Math.cos(a) * power, Math.sin(a) * power, Math.cos(face) * Math.cos(a) * power]; } } else v[1] -= 9.81 * dt;
  p = [p[0] + v[0] * dt, Math.max(0.7, p[1] + v[1] * dt), p[2] + v[2] * dt]; const down = p[1] < 0.9 ? 0.02 - p[1] : -0.3; return { ...talk(t), root: p, yaw: face, hands: [[-0.25, down, 0.1], [0.25, down, 0.1]] };
}); };

// ---- the room ---

export interface Extra { late?: number; /** How often per second nothing arrives for a moment and then everything at once. */ stall?: number; size?: number; carried?: (t: number) => boolean; dead?: [number, number]; keys?: string[]; actor?: number }
interface Someone { p: Player; act: Act; x: Extra; next: number; stuck: number; wire: { at: number; b: Body }[]; goal: Body | null; shown: { root: V3; turn: Quat; head: Quat; hands: [V3, V3] } | null }

export class Crowd {
  boxes: Box[] = [];
  floor = 0;
  /** False when the game does not tell what came over the internet. */
  raw = true;
  /** How quickly the game slides everyone to the place that arrived. */
  smooth = 11;
  plain: boolean | null = true;
  special: { lift: boolean; fast: boolean } | null = { lift: false, fast: false };
  limit: number | null = 6.5;
  people: Someone[] = [];
  now = 1000000;
  time = 0;
  said: string[] = [];
  /** How long all the checks took. */
  spent = 0;
  readonly checker: Checker;

  constructor(settings: Record<string, unknown> = {}) {
    const find = (key: string) => this.people.find(o => o.p.key === key);
    const world: Partial<World> = {
      stance: key => { const o = find(key), s = o?.shown; if (!s) return null; const size = o!.x.size ?? 1; return { root: { pos: s.root, rot: s.turn }, head: { pos: add(s.root, [0, 0.05, 0]), rot: qmul(s.turn, s.head) }, hands: s.hands.map(h => add(s.root, rotate(s.turn, times(h, size)))), size, raw: this.raw && !o!.p.local ? o!.goal!.root : null } satisfies Stance; },
      carried: key => !!find(key)?.x.carried?.(this.time), plain: () => this.plain, ground: () => this.special, jump: () => this.limit,
      clear: (p, r) => p[1] - this.floor >= r && this.boxes.every(([m, h]) => Math.hypot(...p.map((v, i) => Math.max(0, Math.abs(v - m[i]) - h[i]))) >= r),
      wall: (from, d, far) => { let best = d[1] < 0 ? Math.min(far, (from[1] - this.floor) / -d[1]) : far; for (const [m, h] of this.boxes) { let a = 0, b = best; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (Math.abs(from[i] - m[i]) > h[i]) a = 1e9; continue; } const x = (m[i] - h[i] - from[i]) / d[i], y = (m[i] + h[i] - from[i]) / d[i]; a = Math.max(a, Math.min(x, y)); b = Math.min(b, Math.max(x, y)); } if (a <= b) best = Math.min(best, a); } return best; },
      signs: key => ({ keys: find(key)?.x.keys ?? [], codes: [] }), borrowed: () => false, tagged: () => null, taggedBy: () => null, actor: key => find(key)?.x.actor ?? null,
    };
    this.checker = new Checker({ gun: true, gunAlert: true, ...settings } as any, world as World, text => this.said.push(text));
  }

  add(name: string, act: Act, x: Extra = {}) {
    const p = { key: name, name, code: "1 2 3", fps: 72, local: name === "me", color: [1, 1, 1, 1], id: name, rev: 0 } as any as Player;
    this.people.push({ p, act, x, next: this.time + rnd() * 0.1, stuck: 0, wire: [], goal: null, shown: null });
    return this;
  }

  run(secs: number, fps = 72) {
    const end = this.time + secs, dt = 1 / fps; let half = 0;
    for (; this.time < end; this.time += dt, this.now += dt * 1000) {
      const t = this.time;
      for (const o of this.people) {
        const dead = o.x.dead && t > o.x.dead[0] && t < o.x.dead[1];
        if (o.p.local) { const b = o.act(t); o.shown = { root: b.root, turn: turn(0, b.yaw), head: b.head, hands: b.hands }; continue; }
        // Ten packets per second that come a bit late and some of them never.
        if (o.x.stall && rnd() < o.x.stall * dt) o.stuck = t + 0.3 + rnd() * 0.9;
        while (o.next <= t) { if (!dead && rnd() > 0.02) o.wire.push({ at: Math.max(o.stuck, o.next + (o.x.late ?? 0.08) + Math.abs(gauss()) * 0.02), b: o.act(o.next) }); o.next += 0.1 + gauss() * 0.004; }
        while (o.wire.length && o.wire[0].at <= t) o.goal = o.wire.shift()!.b;
        const g = o.goal, k = 1 - Math.exp(-dt * this.smooth), slow = 1 - Math.exp(-dt * this.smooth * 0.66);
        if (!g) continue;
        const way = turn(0, Math.round((g.yaw * 256) / 6.2832) * 6.2832 / 256);
        if (!o.shown) { o.shown = { root: g.root, turn: way, head: g.head, hands: g.hands }; continue; }
        o.shown = { root: mix(o.shown.root, g.root, slow), turn: mixQ(o.shown.turn, way, k), head: mixQ(o.shown.head, g.head, k), hands: [mix(o.shown.hands[0], g.hands[0], k), mix(o.shown.hands[1], g.hands[1], k)] };
      }
      const all = this.people.map(o => o.p), from = clock();
      this.checker.frame(this.now, all);
      if (t >= half) { half = t + 0.5; this.checker.watch(all, this.now); }
      this.spent += clock() - from;
    }
    return this;
  }
  /** Everything that was found about someone. */
  signs(name: string): string[] { return (this.checker.report(this.people.find(o => o.p.name === name)!.p, this.now).moves ?? []).map(s => `${s.name} ${s.value} ${s.level}`); }
}
