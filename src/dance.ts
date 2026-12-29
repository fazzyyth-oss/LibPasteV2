import { add, qmul, rotate, type Quat, type V3 } from "./math.ts";

/** One hand of a dance. at is the wrist and out is where the fingers point and back is where the back of the hand looks. curl closes the index and middle finger and the thumb. bend turns the elbow around the line from the shoulder to the hand. */
export interface Paw { at: V3; out: V3; back: V3; curl: V3; bend: number }
/** How a gorilla stands. Everything is in meters for a normal gorilla that looks along z. The floor under it is zero and right is x. The turns are yaw and pitch and roll in degrees. */
export interface Pose { body: V3; turn: V3; head: V3; left: Paw; right: Paw; /** The hands go along with the body. */ rel?: boolean }

const DEG = Math.PI / 180;
export const spin = ([yaw, pitch, roll]: V3): Quat => {
  const on = (k: 0 | 1 | 2, a: number): Quat => { const q: Quat = [0, 0, 0, Math.cos((a * DEG) / 2)]; q[k] = Math.sin((a * DEG) / 2); return q; };
  return qmul(qmul(on(1, yaw), on(0, pitch)), on(2, roll));
};

const soft = (k: number) => k * k * (3 - 2 * k), clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Goes from 0 to 1 between a and b. */
const step = (b: number, from: number, to: number) => soft(clamp((b - from) / (to - from)));
/** Swings between -1 and 1 and stays at both ends for a moment. */
const swing = (b: number, sharp = 1.6) => { const v = Math.sin(b * Math.PI), n = Math.tanh(sharp); return Math.tanh(v * sharp) / n; };
/** 1 on every beat and 0 in between. */
const pulse = (b: number, power = 3) => ((1 + Math.cos(b * Math.PI * 2)) / 2) ** power;
/** Down on the beat like a knee that gives in. */
const bob = (b: number) => -pulse(b, 1.4);

const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const between = (a: Paw, b: Paw, k: number): Paw => ({ at: mix(a.at, b.at, k), out: mix(a.out, b.out, k), back: mix(a.back, b.back, k), curl: mix(a.curl, b.curl, k), bend: a.bend + (b.bend - a.bend) * k });

const OPEN: V3 = [0.08, 0.12, 0.1], FIST: V3 = [1, 1, 0.9], LOOSE: V3 = [0.3, 0.35, 0.25];
const paw = (at: V3, out: V3, back: V3, curl: V3 = OPEN, bend = 0): Paw => ({ at, out, back, curl, bend });
const flipX = (v: V3): V3 => [-v[0], v[1], v[2]];
const mirror = (p: Paw): Paw => ({ at: flipX(p.at), out: flipX(p.out), back: flipX(p.back), curl: p.curl, bend: -p.bend });
const other = (p: Pose): Pose => ({ body: flipX(p.body), turn: [-p.turn[0], p.turn[1], -p.turn[2]], head: [-p.head[0], p.head[1], -p.head[2]], left: mirror(p.right), right: mirror(p.left), rel: p.rel });
const moved = (p: Paw, by: V3): Paw => ({ ...p, at: add(p.at, by) });

/** How high the body is when nothing happens. */
export const STAND = 0.58;
const HANG = paw([0.32, 0.23, 0.06], [0.06, -1, 0.06], [1, 0.05, -0.1], LOOSE);
export const IDLE: Pose = { body: [0, STAND, 0], turn: [0, 0, 0], head: [0, 0, 0], left: mirror(HANG), right: HANG };

// ---- the dances. b counts beats ---

function wave(b: number): Pose {
  const s = Math.sin(b * Math.PI * 2), slow = Math.sin(b * Math.PI / 2), up = bob(b) * 0.018;
  const hi = paw([0.45 + 0.12 * s, 1.36 - 0.02 * s * s, 0.14], [0.62 * s, 1, 0.12], [0, 0.1, -1], OPEN, 12);
  return { body: [0.02 * slow, STAND + 0.02 + up, 0], turn: [6, 0, -4 + 2 * slow], head: [4, -4, -9 + 5 * slow], left: moved(mirror(HANG), [-0.02, up, 0.02 * slow]), right: hi };
}

function dab(b: number): Pose {
  // The whole thing goes to the left and then the same way to the right.
  const t = ((b % 4) + 4) % 4, right = t >= 2, u = t % 2, k = step(u, 0, 0.26) - step(u, 1.12, 1.62), dip = step(u, 1.5, 1.98) - step(u, 0, 0.12), hit = u < 1.2 ? Math.exp(-u * 5) * Math.sin(u * 22) * 0.02 * step(u, 0.2, 0.3) : 0;
  const ready = paw([0.36, 0.55, 0.3], [0.15, 0.1, 1], [0.8, 0.6, 0], LOOSE, 10);
  const long = paw([-0.74, 1.36, 0.1], [-0.84, 0.54, 0.02], [-0.45, -0.75, -0.45], OPEN, 0), over = paw([-0.1, 1.1, 0.33], [-0.88, 0.46, -0.1], [-0.1, 0.35, 0.93], OPEN, -28);
  const p: Pose = {
    body: [0.05 * k, STAND - 0.05 * dip - 0.03 * k + hit, 0.02 * k], turn: [-14 * k, 7 * k, 9 * k], head: [16 * k, 30 * k - 6 * dip, 10 * k],
    left: moved(between(mirror(ready), long, k), [0, -0.06 * dip + hit, 0]), right: moved(between(ready, over, k), [0, -0.06 * dip + hit, 0]),
  };
  return right ? other(p) : p;
}

function floss(b: number): Pose {
  // Four swings: the arm that crosses goes in front and behind and behind and in front.
  const n = Math.floor(b), u = b - n, s = n % 2 ? -1 : 1, k = step(u, 0, 0.78), x = -s + 2 * s * k;
  const front = [1, 0, 0, 1], now = front[((n % 4) + 4) % 4], over = 0.27, under = -0.27, arc = Math.sin(Math.PI * k);
  /** z of the arm that crosses right now and of the one that comes back from it. */
  const z = now ? over : under, last = front[(((n + 3) % 4) + 4) % 4] ? over : under;
  const cross = { at: [s * 0.17, 0.24, z] as V3, out: [s * 0.35, -1, z * 0.5] as V3 }, away = { at: [s * 0.62, 0.46, 0.02] as V3, out: [s * 0.7, -0.8, 0.02] as V3 };
  const back = { at: [-s * 0.17, 0.24, last] as V3, out: [-s * 0.35, -1, last * 0.5] as V3 }, gone = { at: [-s * 0.62, 0.46, 0.02] as V3, out: [-s * 0.7, -0.8, 0.02] as V3 };
  const go = (from: { at: V3; out: V3 }, to: { at: V3; out: V3 }, side: number): Paw => { const at = mix(from.at, to.at, k); return paw([at[0], at[1] - 0.07 * arc, at[2]], mix(from.out, to.out, k), [side, 0.1, 0], FIST, 0); };
  // Going to the right the left arm crosses and the right one comes back.
  const L = s > 0 ? go(gone, cross, -1) : go(back, away, -1), Rr = s > 0 ? go(back, away, 1) : go(gone, cross, 1);
  return { body: [-0.085 * x, STAND + 0.05 - 0.025 * arc, 0], turn: [5 * x, 3, -9 * x], head: [-4 * x, 0, 8 * x], left: L, right: Rr };
}

function clap(b: number): Pose {
  // Four in front and then four next to the head.
  const t = ((b % 8) + 8) % 8, high = step(t, 3.45, 3.9) - step(t, 7.45, 7.9), shut = pulse(b, 2.2), sway = swing(b / 2, 1.2), gap = 0.055 + 0.25 * (1 - shut);
  const low: Paw = paw([gap + 0.02 * sway, 0.79, 0.45], [-0.12, 0.6, 0.8], [1, 0, 0.12], OPEN, -14), top: Paw = paw([gap + 0.2 * sway, 1.42 - 0.03 * Math.abs(sway), 0.2], [-0.1, 1, 0.12], [1, 0.05, 0], OPEN, 8);
  const r = between(low, top, high), l = between({ ...mirror(low), at: [-gap + 0.02 * sway, low.at[1], low.at[2]] }, { ...mirror(top), at: [-gap + 0.2 * sway, top.at[1], top.at[2]] }, high), up = bob(b) * 0.03;
  return { body: [0.06 * sway, STAND + 0.03 + up, 0], turn: [7 * sway, 2, -6 * sway], head: [5 * sway, 3 - 10 * high + 5 * shut, -7 * sway], left: moved(l, [0, up, 0]), right: moved(r, [0, up, 0]) };
}

function drum(b: number): Pose {
  // Six beats on the chest and then a scream.
  const t = ((b % 8) + 8) % 8, scream = step(t, 5.85, 6.25) - step(t, 7.45, 7.95), fast = Math.sin(b * Math.PI * 2), shake = scream * Math.sin(b * Math.PI * 9) * 0.5;
  const side = (s: number): Paw => {
    const k = clamp((1 + s * fast) / 2) ** 1.3, hit = paw([s * 0.165, 0.79, 0.225], [-s * 0.85, 0.42, -0.1], [s * 0.1, 0.1, 1], FIST, -s * 26), away = paw([s * 0.27, 0.86, 0.5], [-s * 0.6, 0.72, 0.1], [s * 0.3, 0.1, 0.9], FIST, -s * 18);
    const wide = paw([s * 0.66, 1.42, 0.12], [s * 0.4, 1, 0.1], [s * 0.2, 0.1, -1], [0.55, 0.55, 0.4], s * 6);
    return between(between(away, hit, k), wide, scream);
  };
  const lift = 0.035 * Math.abs(fast) * (1 - scream) + 0.09 * scream;
  return {
    body: [0.012 * fast * (1 - scream), STAND + 0.02 + lift, 0.02 * scream], turn: [3 * fast * (1 - scream) + 2 * shake, -4 - 12 * scream, 2.5 * fast * (1 - scream)], head: [6 * shake, -9 - 18 * scream + 3 * Math.abs(fast), 4 * shake],
    left: moved(side(-1), [0, lift, 0]), right: moved(side(1), [0, lift, 0]),
  };
}

function griddy(b: number): Pose {
  // Little hops from side to side with both arms going to the front and back. The last beats are glasses made of fingers.
  const t = ((b % 8) + 8) % 8, eyes = step(t, 5.7, 6.1) - step(t, 7.6, 8), hop = Math.abs(Math.sin(b * Math.PI)), side = swing(b / 2, 1.4), arm = -Math.cos(b * Math.PI) * 0.9;
  const free = (s: number): Paw => { const a = arm * 0.95, y = -Math.cos(a) * 0.52, z = Math.sin(a) * 0.62; return paw([s * 0.31 + 0.02 * side, 1.0 + y, 0.02 + z], [s * 0.1, -Math.cos(a) * 0.8, Math.sin(a) + 0.25], [s, 0.15, 0], [0.75, 0.75, 0.6], s * 10); };
  const look = (s: number): Paw => paw([s * 0.165, 0.96, 0.31], [-s * 0.3, 0.95, -0.16], [s * 0.35, 0, 0.93], [0.6, 0.12, 0.8], -s * 12);
  const nod = eyes * Math.sin(b * Math.PI * 2);
  return {
    body: [0.075 * side * (1 - eyes), STAND - 0.02 + 0.075 * hop * (1 - eyes) + 0.018 * nod, 0], turn: [7 * side * (1 - eyes), 7 * (1 - eyes) - 11 * eyes, -7 * side * (1 - eyes)], head: [-4 * side * (1 - eyes) + 14 * eyes * Math.sin(b * Math.PI), 4 * (1 - eyes) + 6 * nod, 7 * side * (1 - eyes)],
    left: moved(between(free(-1), look(-1), eyes), [0, 0.018 * nod, 0]), right: moved(between(free(1), look(1), eyes), [0, 0.018 * nod, 0]),
  };
}

function headspin(b: number): Pose {
  // Down on the head and around and around and then one hand holds everything for a moment.
  const t = ((b % 8) + 8) % 8, over = step(t, 0.25, 1.1) - step(t, 5.05, 5.75), freeze = step(t, 5.1, 5.7) - step(t, 7.1, 7.75);
  const round = t < 0.8 ? 0 : t > 5.3 ? 4 : 4 * (() => { const k = (t - 0.8) / 4.5; return k < 0.2 ? k * k / 0.36 : k > 0.86 ? 1 - ((1 - k) ** 2) / (0.28 * 0.9) * 1.0 : 0.1111 + (k - 0.2) * 1.2375; })();
  const tuck = step(t, 1.7, 2.3) - step(t, 3.9, 4.5), dip = step(t, 0, 0.3) - step(t, 0.35, 0.9);
  const body: V3 = [0.1 * freeze, STAND - 0.16 * dip + (0.665 - STAND) * over + (0.4 - STAND) * freeze, 0];
  // Seen from the body: straight out like a helicopter or close to the chest which is a lot faster.
  const out = (s: number): Paw => paw([s * 0.74, 0.47 + 0.02 * Math.sin(b * 6), 0.02], [s, 0.12, 0], [0, -0.9, -0.3], OPEN, 0), close = (s: number): Paw => paw([s * 0.1, 0.27, 0.24 + 0.05 * s], [-s * 0.95, 0.25, 0.05], [0.05 * s, 0.1, 1], FIST, s * 24);
  const stand = (s: number): Paw => paw([s * 0.32, 0.23 - STAND, 0.06], HANG.out.map((v, i) => (i ? v : v * s)) as V3, [s, 0.05, -0.1], LOOSE);
  const base = (s: number) => between(stand(s), between(out(s), close(s), tuck), clamp(over + 0.001));
  // Lying in the air on the right hand while the other one is on the hip.
  const hold = paw([0.33, -0.33, 0.12], [0.18, -0.75, 0.62], [0.72, 0.6, 0.1], OPEN, 0), hip = paw([-0.26, 0.06, 0.13], [0.8, -0.45, 0.35], [-0.35, 0.25, 0.9], FIST, -46);
  return { body, turn: [360 * round + 20 * freeze, 0, 180 * over - 62 * freeze], head: [18 * freeze, -8 * over, -24 * freeze], left: between(base(-1), hip, freeze), right: between(base(1), hold, freeze), rel: true };
}

function banana(b: number): Pose {
  // Up and down twice as fast as it goes from side to side. It ends with a jump that turns around.
  const t = ((b % 8) + 8) % 8, jump = clamp((t - 6.4) / 1.3), air = Math.sin(Math.PI * jump), side = swing(b / 2, 1.1), up = bob(b) * 0.05 + 0.17 * air, wig = Math.sin(b * Math.PI * 2);
  const hand = (s: number): Paw => paw([s * 0.4 + 0.1 * side, 1.18 + 0.15 * s * side + 0.03 * wig, 0.2], [s * 0.2 + 0.35 * side, 1, 0.16], [s * 0.25, 0.1, -1], [0.85, 0.85, 0.75], s * 20);
  const turn = 360 * soft(jump), q = spin([turn, 0, 0]), round = (p: Paw): Paw => ({ ...p, at: rotate(q, p.at), out: rotate(q, p.out), back: rotate(q, p.back) });
  return { body: [0.1 * side * (1 - air), STAND + 0.03 + up, 0], turn: [turn + 6 * side, 2, -10 * side], head: [5 * side, 6 * pulse(b, 1.5) - 4, 12 * side], left: round(moved(hand(-1), [0, up, 0])), right: round(moved(hand(1), [0, up, 0])) };
}

export interface Emote {
  id: string; name: string; tip: string;
  /** Beats per minute and how many beats until it starts over. */
  bpm: number; loop: number;
  /** Stops on its own after this many beats. */
  once?: number;
  /** Something in both hands. */
  hold?: "banana";
  pose: (beat: number) => Pose;
  /** The beat that shows best what it is. */
  best: number;
}
/** They stand on the wheel like this and go around like a clock. All of them are ours. */
export const EMOTES: Emote[] = [
  { id: "wave", name: "Wave", tip: "Says hi", bpm: 104, loop: 4, once: 8, pose: wave, best: 0.2 },
  { id: "dab", name: "Dab", tip: "Both sides so nobody feels left out", bpm: 100, loop: 4, pose: dab, best: 0.7 },
  { id: "floss", name: "Floss", tip: "Arms left and arms right", bpm: 150, loop: 8, pose: floss, best: 0.8 },
  { id: "clap", name: "Clap", tip: "Four in front and four up high", bpm: 116, loop: 8, pose: clap, best: 5.45 },
  { id: "drum", name: "Chest Beat", tip: "The most gorilla thing ever", bpm: 128, loop: 8, pose: drum, best: 6.8 },
  { id: "griddy", name: "Griddy", tip: "No legs so the arms do all of it", bpm: 136, loop: 8, pose: griddy, best: 0.9 },
  { id: "headspin", name: "Headspin", tip: "Breakdance on your head", bpm: 112, loop: 8, pose: headspin, best: 3.1 },
  { id: "banana", name: "Banana", tip: "With a banana in every hand", bpm: 140, loop: 8, hold: "banana", pose: banana, best: 0.5 },
];

/** Everything between two poses. */
export function blendPose(a: Pose, b: Pose, k: number): Pose {
  if (k <= 0) return a; if (k >= 1) return b;
  // Both have to see the hands the same way for this.
  const flat = (p: Pose): Pose => { if (!p.rel) return p; const q = spin(p.turn), go = (h: Paw): Paw => ({ ...h, at: add(p.body, rotate(q, h.at)), out: rotate(q, h.out), back: rotate(q, h.back) }); return { ...p, left: go(p.left), right: go(p.right), rel: false }; };
  const x = flat(a), y = flat(b), near = (from: number, to: number) => to - Math.round((to - from) / 360) * 360, turn = y.turn.map((v, i) => near(x.turn[i], v)) as V3;
  return { body: mix(x.body, y.body, k), turn: mix(x.turn, turn, k), head: mix(x.head, y.head, k), left: between(x.left, y.left, k), right: between(x.right, y.right, k) };
}

export const beatOf = (e: Emote, ms: number): number => (ms / 60000) * e.bpm;
