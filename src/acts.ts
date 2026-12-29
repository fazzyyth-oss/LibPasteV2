import { conj, qmul, rotate, sub, type V3 } from "./math.ts";
import type { Sign } from "./moves.ts";
import type { Player, Stance, World } from "./world.ts";

/** A film has one picture every 50 ms and keeps the last 24 seconds. */
const STEP = 50, LONG = 480, PARTS = 9;
/** Milliseconds between two looks at the same thing. */
const PAIRS = 500, LOOPS = 2400, TOUCH = 100;
/** A head that turns 25 cm in front of the neck counts as much as a hand that moves that far. */
const NOSE = 0.25;
/** Pictures. A move has to be at least 1.5 seconds long because everybody can do short ones the same way. */
const SHORT = 30, LONGEST = 158, WINDOW = 100;
/** How much two rounds can be apart compared to how much they move. The game's own internet adds a bit and a person is always way above that. */
const SAME = 0.005, MOVED = 0.1;
/** Pictures that two players get compared for. */
const TOGETHER = 50, TIMES = 2;
/** How much of the way the game slides everyone in one millisecond. */
const SOFT = 0.007;
/** Degrees. The game turns the whole body with your head so nobody can look to the side without it. */
const TWIST = 40;
/** The game cannot send a place below 1024 so this is where menus put a body that should be gone. */
const GONE = -900;
/** Meters. Nobody touches anything that is further away than an arm and a bit of slow internet. */
const REACH = 1.8;
/** Milliseconds. Gravity alone pulls everybody down by more than 7 meters in that time. */
const FLIGHT = 1250, HOVER = 2500;
/** How much higher or lower someone gets while standing on nothing. Running on the hands always goes up and down more than that. */
const LEVEL = 0.2;
/** Meters without a hand on the ground. */
const STROLL = 4.5;
/** The last jumps of someone and how many of them have to be too fast. */
const JUMPS = 8, MANY = 5;
/** Milliseconds. Letting go of a rope throws you further than your arms can. */
const THROWN = 3000;
/** Milliseconds. Ten messages come every second. When nothing came for that long nobody knows where they are and then they slide for a bit. */
const SILENT = 280, SLIDE = 500;
/** These depend on the map and the mode. When half of the room does it too then it is just how this place works. */
const LOCAL = /^(Flying|Stands on air|Walks|Jumps|Turns)/;

/** The last seconds of one player. Everything but the place is seen from their own body so running around changes nothing. */
export class Film {
  readonly at = new Float64Array(LONG);
  readonly spot = new Float32Array(LONG * 3);
  readonly parts = new Float32Array(LONG * PARTS);
  count = 0;

  /** soft is for your own body. Everybody else only gets to see it after the internet made it smooth. */
  add(now: number, s: Stance, soft = false): V3 {
    const last = this.count ? this.slot(0) : -1, i = this.count++ % LONG, back = conj(s.root.rot), look = rotate(qmul(back, s.head.rot), [0, 0, NOSE]), k = soft && last >= 0 ? 1 - Math.exp((this.at[last] - now) * SOFT) : 1;
    this.at[i] = now;
    for (let n = 0; n < 3; n++) { const old = k < 1 ? this.spot[last * 3 + n] : 0; this.spot[i * 3 + n] = k < 1 ? old + (s.root.pos[n] - old) * k : s.root.pos[n]; }
    this.parts.set(look, i * PARTS);
    for (let h = 0; h < 2; h++) { const hand = s.hands?.[h], p = hand ? rotate(back, sub(hand, s.root.pos)) : [0, 0, 0]; for (let k = 0; k < 3; k++) this.parts[i * PARTS + 3 + h * 3 + k] = p[k] / s.size; }
    return look;
  }
  get length() { return Math.min(LONG, this.count); }
  /** The place in the ring of the picture that is this many steps old. */
  slot(old: number) { return (this.count - 1 - old) % LONG; }
  /** Meters per second between two pictures. */
  speed(young: number, old: number): V3 {
    const a = this.slot(young), b = this.slot(old), secs = Math.max(0.01, (this.at[a] - this.at[b]) / 1000), v = (k: number) => (this.spot[a * 3 + k] - this.spot[b * 3 + k]) / secs;
    return [v(0), v(1), v(2)];
  }
}

interface Track {
  name: string; since: number; film: Film; size: number; touchAt: number; alive: V3 | null; aliveAt: number; raw: V3 | null; heardAt: number; quietAt: number;
  /** Nothing in reach since then. */
  open: { at: number; up: number; from: V3; jump: boolean } | null;
  /** How high it was right after nothing was touched anymore. */
  left: number | null;
  /** Close to the ground without touching it. */
  hover: { at: number; low: number; high: number } | null;
  /** Milliseconds in the air and how many of them went somewhere. */
  air: number; fast: number; carriedAt: number;
  walk: { from: V3 } | null; walks: number;
  jumps: boolean[]; top: number; limit: number; limitAt: number;
  neck: number; turn: number; gone: number; fell: { y: number; at: number } | null;
  /** The move that repeats itself. */
  loops: number; loopAt: number; rounds: number;
}
interface Pair { a: string; b: string; names: [string, string]; good: number; bad: number; shift: number; count: number }

/** Every moment has the same distance to the next one in here even when the game runs slow. */
const even = new Float32Array(LONG * PARTS);
function spread(film: Film): number {
  const last = film.at[film.slot(0)];
  let old = 0, n = 0;
  for (; n < LONG; n++) {
    const want = last - n * STEP;
    while (old + 1 < film.length && film.at[film.slot(old + 1)] > want) old++;
    if (old + 1 >= film.length) break;
    const a = film.slot(old + 1), b = film.slot(old), gap = film.at[b] - film.at[a];
    // Nobody knows what happened while nothing arrived.
    if (gap > 400) break;
    const k = gap > 0 ? (want - film.at[a]) / gap : 1;
    for (let p = 0; p < PARTS; p++) { const x = film.parts[a * PARTS + p]; even[n * PARTS + p] = x + (film.parts[b * PARTS + p] - x) * k; }
  }
  return n;
}
const apart = (i: number, j: number) => { let d = 0; for (let p = 0; p < PARTS; p++) d += (even[i * PARTS + p] - even[j * PARTS + p]) ** 2; return d; };
/** How far this round is from the one that was so many pictures before it. Both can be a tenth of a second off because of the internet. */
function differ(lag: number, window: number, n: number): number {
  let all = 0, count = 0;
  for (let i = 0; i < window; i += 2) { let best = Infinity; for (let q = -2; q <= 2; q++) { const j = i + lag + q; if (j >= 0 && j < n) best = Math.min(best, apart(i, j)); } all += best; count++; }
  return all / count;
}
/** How much someone moves around one middle. */
function moves(window: number): number {
  let all = 0;
  for (let p = 0; p < PARTS; p++) { let sum = 0, square = 0, n = 0; for (let i = 0; i < window; i += 2) { const v = even[i * PARTS + p]; sum += v; square += v * v; n++; } all += square / n - (sum / n) ** 2; }
  return all;
}

/** The length of a move in pictures that came three times in a row and was the same to the centimeter every time. 0 when there is none. */
export function repeats(film: Film): number {
  const n = spread(film);
  if (n < WINDOW + SHORT * 2 + 2 || Math.sqrt(moves(WINDOW)) < MOVED) return 0;
  // A quick look first and only the best ones get a closer look.
  const good: { lag: number; worth: number }[] = [];
  let before = Infinity, down = false;
  for (let lag = SHORT; lag <= LONGEST; lag += 2) {
    const window = Math.max(WINDOW, lag);
    if (window + lag * 2 + 2 > n) break;
    let all = 0, count = 0;
    for (let i = 0; i < window; i += 4) { all += apart(i, i + lag); count++; }
    const worth = all / count;
    if (worth > before && down) good.push({ lag: lag - 2, worth: before });
    down = worth < before;
    before = worth;
  }
  if (down) good.push({ lag: LONGEST, worth: before });
  for (const { lag } of good.sort((a, b) => a.worth - b.worth).slice(0, 3).sort((a, b) => a.lag - b.lag)) for (const by of [0, -1, 1]) {
    const L = lag + by, window = Math.max(WINDOW, L);
    if (L < SHORT || window + L * 2 + 2 > n) continue;
    const much = moves(window);
    if (Math.sqrt(much) >= MOVED && differ(L, window, n) < SAME * much && differ(L * 2, window, n) < SAME * much) return L;
  }
  return 0;
}

const near = new Float64Array(3);
/** Two pictures at once because the game moves people in small steps and everyone steps at another moment. */
const mid = (f: Film, old: number, k: number) => (f.spot[f.slot(old) * 3 + k] + f.spot[f.slot(old + 1) * 3 + k]) / 2;
/** How much the way from one player to another changes while they move. shift is how many pictures the second one is behind. */
export function together(a: Film, b: Film, from: number, to: number): { apart: number; way: number; shift: number; away: number } | null {
  if (a.length < TOGETHER + 12 || b.length < TOGETHER + 12) return null;
  let best = Infinity, shift = 0, away = 0;
  for (let q = from; q <= to; q++) {
    near.fill(0);
    // Below 0 the first one is the one that comes later.
    const x = Math.max(0, -q), y = Math.max(0, q), n = TOGETHER / 2;
    for (let i = 0; i < TOGETHER; i += 2) for (let k = 0; k < 3; k++) near[k] += (mid(a, i + y, k) - mid(b, i + x, k)) / n;
    let all = 0;
    for (let i = 0; i < TOGETHER; i += 2) for (let k = 0; k < 3; k++) all += (mid(a, i + y, k) - mid(b, i + x, k) - near[k]) ** 2;
    const d = Math.sqrt(all / n);
    if (d < best) { best = d; shift = q; away = Math.hypot(near[0], near[2]); }
  }
  // Going up and down together happens in every elevator.
  let way = 0, mx = 0, mz = 0;
  for (let i = 0; i < TOGETHER; i += 2) { const s = a.slot(i) * 3; mx += a.spot[s] / (TOGETHER / 2); mz += a.spot[s + 2] / (TOGETHER / 2); }
  for (let i = 0; i < TOGETHER; i += 2) { const s = a.slot(i) * 3; way += (a.spot[s] - mx) ** 2 + (a.spot[s + 2] - mz) ** 2; }
  return { apart: best, way: Math.sqrt(way / (TOGETHER / 2)), shift, away };
}

/** Degrees from where the body faces to where the head looks. Straight up and down has no side. */
const twist = (look: V3) => (Math.hypot(look[0], look[2]) < 0.4 * NOSE ? 0 : (Math.atan2(look[0], look[2]) * 180) / Math.PI);
const secs = (ms: number) => `${Math.round(ms / 1000)} s`;

/**
 * Finds bodies that nobody could move like that with a headset: two players that are stuck together or a dance that is the same every time
 * or someone who walks without hands or stands on nothing. Like everything in here it is a hint and never proof.
 * Your own body goes through all of it too. When it finds something on you then that check is wrong in this place and nobody else gets blamed for it.
 */
export class Acts {
  private tracks = new Map<string, Track>();
  private pairs = new Map<string, Pair>();
  private pairAt = 0;
  private turn = 0;
  private loopAt = 0;

  constructor(private world: World) {}

  clear() { this.tracks.clear(); this.pairs.clear(); }
  /** Your own game was stuck so nothing before that fits together with what comes next. */
  cut() { for (const t of this.tracks.values()) { t.film = new Film(); t.open = t.left = t.hover = t.walk = t.fell = null; t.aliveAt = 0; } }

  frame(now: number, passed: number, players: Player[], stances: Map<string, Stance>) {
    for (const key of this.tracks.keys()) if (!stances.has(key)) this.tracks.delete(key);
    // What two did together stays with the one who is still here.
    for (const [id, p] of this.pairs) { const a = this.tracks.has(p.a), b = this.tracks.has(p.b); if (!a && !b || p.good < 5000 && !(a && b)) this.pairs.delete(id); }
    for (const p of players) {
      const s = stances.get(p.key);
      if (!s) continue;
      let t = this.tracks.get(p.key);
      if (!t) this.tracks.set(p.key, t = {
        name: p.name, since: now, film: new Film(), size: 1, touchAt: 0, alive: null, aliveAt: 0, raw: null, heardAt: now, quietAt: -1e9, open: null, left: null, hover: null, air: 0, fast: 0, carriedAt: -1e9, walk: null, walks: 0,
        jumps: [], top: 0, limit: 0, limitAt: 0, neck: 0, turn: 0, gone: 0, fell: null, loops: 0, loopAt: 0, rounds: 0,
      });
      t.name = p.name; t.size = s.size;
      if (!s.raw || !t.raw || s.raw.some((v, i) => v !== t.raw![i])) { t.raw = s.raw ?? null; t.heardAt = now; }
      const look = t.film.add(now, s, p.local);
      // Someone new gets put in the right place first.
      if (now - t.since < 3000) continue;
      this.neck(t, look, passed);
      this.hidden(t, s, now, passed);
      if (now >= t.touchAt) { this.feel(p.key, t, s, now, t.touchAt ? Math.min(250, now - t.touchAt + TOUCH) : 0); t.touchAt = now + TOUCH; }
    }
    if (now >= this.pairAt) { this.pairAt = now + PAIRS; this.stuck(now); }
    if (now >= this.loopAt && this.tracks.size) {
      this.loopAt = now + LOOPS / this.tracks.size;
      const all = [...this.tracks.values()];
      this.dance(all[this.turn++ % all.length], now);
    }
  }

  // ---- the head ---

  private neck(t: Track, look: V3, passed: number) {
    const by = Math.abs(twist(look));
    if (by < TWIST) return;
    t.neck += passed;
    t.turn = Math.max(t.turn, by);
  }

  // ---- a body that is not there ---

  private hidden(t: Track, s: Stance, now: number, passed: number) {
    const [x, y, z] = s.root.pos;
    if (y < GONE) { t.gone += passed; return; }
    // Straight down by more than any map is deep and it stays there.
    const old = t.film.length > 8 ? t.film.slot(8) * 3 : -1;
    if (old >= 0 && t.film.spot[old + 1] - y > 60 && Math.hypot(t.film.spot[old] - x, t.film.spot[old + 2] - z) < 4) t.fell = { y, at: now };
    if (t.fell && Math.abs(y - t.fell.y) > 12) t.fell = null;
  }

  // ---- hands and ground ---

  private feel(key: string, t: Track, s: Stance, now: number, passed: number) {
    const { film, size } = t, { world } = this, p = s.root.pos, { hands } = s;
    if (film.length < 14) return;
    const none = () => { t.open = t.left = t.hover = t.walk = null; };
    // Someone whose internet is gone stands still in the air until the game throws them out.
    if (hands?.length === 2) {
      const nose = rotate(s.head.rot, [0, 0, 0.3]), sum = [0, 1, 2].map(k => hands[0][k] + hands[1][k] / 2 - 1.5 * p[k] + nose[k]) as V3;
      if (!t.alive || Math.hypot(sum[0] - t.alive[0], sum[1] - t.alive[1], sum[2] - t.alive[2]) > 0.012) { t.alive = sum; t.aliveAt = now; }
    }
    if (world.carried(key)) t.carriedAt = now;
    if (now - t.heardAt > SILENT && now - t.aliveAt > SILENT) t.quietAt = now;
    if (!hands || hands.length < 2 || now - t.aliveAt > 700 || now - t.quietAt < SLIDE || now - t.carriedAt < THROWN) return none();
    const far = world.clear(p, REACH * size);
    // Not knowing it is the same as touching something.
    if (far === null) return none();
    const [vx, up, vz] = film.speed(0, 3);
    if (far) {
      t.hover = t.walk = null;
      t.left ??= p[1];
      if (!t.open) { t.open = { at: now, up, from: [...p], jump: true }; return; }
      const { open } = t, time = (now - open.at) / 1000;
      if (open.jump && time >= 0.35) { open.jump = false; this.jump(key, t, open.from, p, time, now); }
      if (now - open.at < FLIGHT) return;
      // Falling is what everybody does up there. Only what is missing from that is odd.
      const pull = (up - open.up) / time;
      t.open = { at: now, up, from: [...p], jump: false };
      if (pull > -4.9 * size && up > -5 * size && this.normal(key, p, 2.5)) { t.air += time * 1000; if (Math.hypot(p[0] - open.from[0], p[2] - open.from[2]) > 2 * size) t.fast += time * 1000; }
      return;
    }
    t.open = null;
    // Something is close. It still has to be touched to stay up.
    const free = hands.every(h => world.clear(h, 0.3 * size) === true), body = free && world.clear([p[0], p[1] - 0.25 * size, p[2]], 0.5 * size) === true;
    if (body) t.left ??= p[1]; else t.left = null;
    if (!body) t.hover = null;
    else if (!t.hover || Math.max(t.hover.high, p[1]) - Math.min(t.hover.low, p[1]) > LEVEL * size) t.hover = { at: now, low: p[1], high: p[1] };
    else {
      t.hover.low = Math.min(t.hover.low, p[1]); t.hover.high = Math.max(t.hover.high, p[1]);
      if (now - t.hover.at >= HOVER && this.normal(key, p, 1.2)) t.air += t.air ? passed : HOVER;
    }
    this.stroll(key, t, p, free, Math.hypot(vx, vz));
  }

  /** Starts standing still and then goes somewhere on flat ground and no hand ever comes close to anything. */
  private stroll(key: string, t: Track, p: V3, free: boolean, speed: number) {
    if (!free) { t.walk = null; return; }
    if (speed < 0.4 * t.size) { t.walk = { from: [...p] }; return; }
    if (!t.walk) return;
    const { from } = t.walk, way = Math.hypot(p[0] - from[0], p[2] - from[2]);
    if (speed > 8 * t.size || Math.abs(p[1] - from[1]) > 0.3 * t.size + way * 0.06) { t.walk = null; return; }
    if (way < STROLL * t.size) return;
    const down = this.world.wall(p, [0, -1, 0], 3 * t.size);
    if (down === null || down > 1.8 * t.size || !this.normal(key, p, 1.2)) { t.walk = null; return; }
    t.walks++;
    t.walk.from = [...p];
  }

  /** The game says how fast a jump can be. One that is too fast proves nothing because a hard landing or a push can do that. */
  private jump(key: string, t: Track, from: V3, to: V3, time: number, now: number) {
    const limit = this.world.jump(key);
    if (limit === null) return;
    // Everybody else learns a bit later that someone is it and allowed to be faster.
    if (limit >= t.limit || now > t.limitAt) { t.limit = limit; t.limitAt = now + 3000; }
    // Going up costs speed so what it cost since the jump gets added again. The way down gives it back.
    const rise = (to[1] - from[1]) / time, high = Math.max(0, (to[1] + from[1]) / 2 - (t.left ?? from[1])), speed = Math.sqrt(((to[0] - from[0]) / time) ** 2 + ((to[2] - from[2]) / time) ** 2 + (rise > 0 ? rise * rise + 19.6 * high : 0)) / Math.sqrt(t.size);
    let fast = speed > t.limit * 1.08 + 0.6 && speed < 40 && this.world.plain(key) !== false;
    // Some floors let everyone jump faster.
    if (fast && this.world.ground(from, 2.2 * t.size)?.fast !== false) fast = false;
    t.jumps.push(fast);
    if (t.jumps.length > JUMPS) t.jumps.shift();
    if (fast) t.top = Math.max(t.top, speed);
  }

  private asked: { pos: V3; radius: number; lift: boolean } | null = null;
  /** Some maps and modes let you fly on purpose and wind and water carry people. None of that counts. */
  private normal(key: string, p: V3, radius: number): boolean {
    if (this.world.plain(key) !== true) return false;
    // Without any ground that map is not loaded for you.
    const down = this.world.wall(p, [0, -1, 0], 90);
    if (down === null || down > 89) return false;
    const old = this.asked;
    if (old && old.radius === radius && Math.hypot(...sub(old.pos, p)) < 0.4) return !old.lift;
    const lift = this.world.ground(p, radius)?.lift !== false;
    this.asked = { pos: [...p], radius, lift };
    return !lift;
  }

  // ---- two that are one ---

  private stuck(now: number) {
    const all = [...this.tracks].filter(([, t]) => now - t.since >= 3000 && t.film.length >= TOGETHER + 12), on: { a: string; b: string; shift: number; names: [string, string] }[] = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [a, one] = all[i], [b, two] = all[j], size = Math.max(one.size, two.size), s = one.film.slot(0) * 3, t = two.film.slot(0) * 3;
      // Nothing arrived for a moment so there is nothing to compare.
      if (Math.max(one.quietAt, two.quietAt) > now - TOGETHER * STEP) continue;
      // Everyone else gets to see you late and shows it to you even later. So whoever sits on you is behind you while you run.
      const you = a === "me" || b === "me", late = you ? 0.6 * Math.hypot(...(a === "me" ? one : two).film.speed(0, 6)) : 0;
      if (Math.hypot(one.film.spot[s] - two.film.spot[t], one.film.spot[s + 2] - two.film.spot[t + 2]) > 0.8 * size + late || Math.abs(one.film.spot[s + 1] - two.film.spot[t + 1]) > 1.6 * size + late) continue;
      const r = together(one.film, two.film, a === "me" ? 0 : b === "me" ? -10 : -5, a === "me" ? 10 : b === "me" ? 0 : 5);
      // Standing next to each other says nothing.
      if (!r || r.way < 0.6 * size) continue;
      if (r.apart < Math.max(0.05 * size, Math.min(0.2 * size, 0.065 * r.way)) && r.away < 0.45 * size) on.push({ a, b, shift: r.shift, names: [one.name, two.name] });
      else { const p = this.pairs.get(`${a}|${b}`); if (p) p.bad += PAIRS; }
    }
    for (const { a, b, shift, names } of on) {
      // Three at once stand on something that moves. A rope or someone's hand looks the same.
      if (on.filter(o => o.a === a || o.b === a || o.a === b || o.b === b).length > 1 || this.world.carried(a) || this.world.carried(b)) continue;
      const id = `${a}|${b}`, p = this.pairs.get(id) ?? { a, b, names, good: 0, bad: 0, shift: 0, count: 0 };
      p.good += PAIRS; p.shift += shift; p.count++; p.names = names;
      this.pairs.set(id, p);
    }
  }

  // ---- a dance ---

  private dance(t: Track, now: number) {
    const long = now - t.since < 8000 ? 0 : repeats(t.film);
    if (!long) { t.loopAt = 0; return; }
    // The first time already means three rounds.
    if (!t.loopAt) t.rounds = Math.max(t.rounds, 3); else t.rounds += (now - t.loopAt) / (long * STEP);
    t.loopAt = now; t.loops++;
  }

  // ---- what comes out ---

  private found(t: Track): Sign[] {
    const out: Sign[] = [], fast = t.jumps.filter(Boolean).length;
    if (t.loops > 1) out.push({ name: "Same move again", value: `${Math.floor(t.rounds)} times`, level: t.loops > 3 ? 2 : 1, word: "PLAYS AN EMOTE" });
    if (t.gone >= 1000) out.push({ name: "Hides the body", value: secs(t.gone), level: 2 }); else if (t.fell) out.push({ name: "Hides the body", value: "Far below", level: 1 });
    if (t.air >= HOVER) out.push({ name: t.fast > t.air / 2 ? "Flying" : "Stands on air", value: secs(t.air), level: t.air >= 8000 ? 2 : 1 });
    if (t.walks > 1) out.push({ name: "Walks without hands", value: `${Math.round(t.walks * STROLL)} m`, level: t.walks > 4 ? 2 : 1 });
    if (fast >= MANY) out.push({ name: "Jumps too fast", value: `${t.top.toFixed(1)} m/s`, level: 1 });
    // Some normal mods turn the body on its own too.
    if (t.neck >= 1500) out.push({ name: "Turns only the head", value: secs(t.neck), level: 1 });
    return out;
  }

  signs(key: string): Sign[] {
    const out: Sign[] = [], t = this.tracks.get(key), others = [...this.tracks].filter(([k]) => k !== "me" && k !== key).map(([, o]) => this.found(o)), me = this.tracks.get("me"), mine = me ? this.found(me) : [];
    for (const p of this.pairs.values()) {
      const first = p.a === key;
      if (!first && p.b !== key || p.good < 5000 || p.good < p.bad * TIMES) continue;
      // The one that comes later copies the other one and the other one may not even know.
      const late = p.shift / p.count, leads = first ? late > 1.5 : late < -1.5, who = first ? p.b : p.a;
      out.push({ name: `Stuck to ${who === "me" ? "you" : p.names[first ? 1 : 0] || "someone"}`, value: secs(p.good), level: p.good >= 10000 && !leads ? 2 : 1, word: "TWO PLAYERS AS ONE" });
    }
    if (!t) return out;
    for (const s of this.found(t)) {
      const same = LOCAL.test(s.name) ? others.filter(o => o.some(x => x.name === s.name)).length : 0;
      if (!mine.some(m => m.name === s.name) && !(same >= 2 && same + 1 >= (others.length + 1) / 2)) out.push(s);
    }
    return out;
  }
}
