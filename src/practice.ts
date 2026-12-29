import { log } from "./il2.ts";
import { add, length, rotate, sub, times, type V3 } from "./math.ts";
import { fade, hex, mix, type Rgba } from "./mesh.ts";
import { Mesh3 } from "./mesh3.ts";
import { NEAR, Route, time } from "./route.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import type { Player, Pose, Side, World } from "./world.ts";

/** Meters. A tagger further away than this makes no sound that you could hear either. */
export const HEAR = 12;
/** The ring only knows these many directions so it says from where and never exactly where. */
export const SIDES = 8;
const GREEN = hex("#6dffa0"), PINK = hex("#ff8fc7"), BLUE = hex("#7fd0ff"), GOLD = hex("#ffd35c"), WHITE = hex("#ffffff");
const HITS = 40, HIT_STAY = 15000, FLASH = 900, JUMP_STAY = 5000, LOOK = 120;
const BRANCH = { far: 11, cell: 0.24, max: 360, thick: 1.3, rays: 8 };

export interface Practiced {
  /** How loud every direction is starting in front and going to the right. Null hides the ring. */
  ring: number[] | null;
  /** Meters to the closest tagger that you could hear. */
  near: number | null;
  /** 1 when someone just got tagged and then it goes down to 0. */
  flash: number;
  jump: string | null;
  route: { time: string; sub: string } | null;
}

interface Hit { pos: V3; side: Side; at: number }

/** Everything on the practice page. It gets told if it may run and shows nothing at all when it may not. */
export class Practice {
  readonly route: Route;
  out: Practiced = this.nothing();
  private layer: Layer | null = null;
  private ghostLayer: Layer | null = null;
  private mesh = new Mesh3();
  private ghostMesh = new Mesh3();
  private drawAt = 0;
  private lookAt = 0;
  private flashAt = -FLASH;
  private who: Set<string> | null = null;
  private since = 0;
  private hits: Hit[] = [];
  private down: Record<Side, boolean> = { left: false, right: false };
  private dots = new Map<string, { pos: V3; at: number; tint: Rgba | null }>();
  private tintOf = "";
  private seed = 5;
  private air: { from: V3; top: number; at: number } | null = null;
  /** Where you were when a hand touched something the last time. */
  private ground: V3 | null = null;
  private jumped: { far: number; high: number; at: number } | null = null;
  farthest = 0;
  private on = false;

  constructor(private s: Settings, private world: World, save: () => void, private tell: (text: string, kind: "good" | "bad") => void) { this.route = new Route(s, save); }

  private nothing(): Practiced { return { ring: null, near: null, flash: 0, jump: null, route: null }; }

  /** Takes all of it away again. */
  stop() {
    this.on = false;
    this.out = this.nothing();
    this.layer?.destroy(); this.ghostLayer?.destroy();
    this.layer = this.ghostLayer = null;
    this.route.cancel();
    this.who = null; this.hits = []; this.air = this.jumped = this.ground = null; this.flashAt = -FLASH;
    this.dots.clear();
  }

  frame(now: number, allowed: boolean, players: Player[], head: Pose | null) {
    if (!allowed || !head) { if (this.on) this.stop(); return; }
    if (!this.on) { this.on = true; this.since = now; }
    const { s, world, out } = this, size = world.scale(), left = world.finger("left"), right = world.finger("right");

    if (s.soundRing || s.tagDistance || s.tagFlash) this.taggers(now, players, head, size);
    else { out.ring = out.near = null; this.who = null; }
    out.flash = Math.max(0, 1 - (now - this.flashAt) / FLASH);

    if (s.handPath || s.jumpStats) this.touches(now, head, { left, right }, size); else { this.hits = []; this.air = this.jumped = null; }
    out.jump = s.jumpStats && this.jumped && now - this.jumped.at < JUMP_STAY ? `${this.jumped.far.toFixed(1)} m far   ${this.jumped.high.toFixed(1)} m high` : null;

    if (s.routeTimer || s.ghost) this.race(now, { head: head.pos, left, right }, size); else { this.route.cancel(); out.route = null; }
    if (s.branches) this.scan(now, head, size); else if (this.dots.size) this.dots.clear();
    this.draw(now, head, size);
  }

  // ---- taggers ---

  private taggers(now: number, players: Player[], head: Pose, size: number) {
    if (now < this.lookAt) return;
    this.lookAt = now + LOOK;
    const { s, world, out } = this, me = world.tagged("me"), tagged = new Map<string, Player>();
    for (const p of players) if (!p.local && world.tagged(p.key)) tagged.set(p.key, p);
    if (me === null) { out.ring = out.near = null; this.who = null; return; }

    // Everyone is already on the list right after joining and a new round changes everybody at once.
    const who = new Set([...tagged.keys(), ...(me ? ["me"] : [])]), fresh = this.who ? [...who].filter(k => !this.who!.has(k)) : [];
    if (s.tagFlash && fresh.length && fresh.length <= 2 && this.who!.size && now - this.since > 2500) {
      this.flashAt = now;
      for (const key of fresh) this.tell(key === "me" ? "You got tagged" : `${tagged.get(key)!.name || "Someone"} got tagged`, "bad");
    }
    this.who = who;

    const ring = new Array<number>(SIDES).fill(0), front = rotate(head.rot, [0, 0, 1]), yaw = Math.atan2(front[0], front[2]);
    let near: number | null = null;
    // Taggers are on your own team once you are one of them.
    if (!me) for (const p of tagged.values()) {
      const body = world.body(p.key);
      if (!body) continue;
      const to = sub(body.pos, head.pos), away = length(to) / size;
      if (away > HEAR) continue;
      near = Math.min(near ?? Infinity, away);
      const turn = Math.atan2(to[0], to[2]) - yaw, side = ((Math.round((turn / (Math.PI * 2)) * SIDES) % SIDES) + SIDES) % SIDES;
      ring[side] = Math.max(ring[side], 0.15 + 0.85 * (1 - away / HEAR));
    }
    out.ring = s.soundRing ? ring : null;
    out.near = s.tagDistance ? near : null;
  }

  // ---- hands and jumps ---

  private touches(now: number, head: Pose, hands: Record<Side, V3>, size: number) {
    let any = false, known = false;
    for (const side of ["left", "right"] as const) {
      const touch = this.world.touching(side);
      if (touch === null) continue;
      known = true; any ||= touch;
      if (touch && !this.down[side] && this.s.handPath) this.hits = [...this.hits, { pos: hands[side], side, at: now }].slice(-HITS);
      this.down[side] = touch;
    }
    if (!this.s.handPath) this.hits = [];
    if (!this.s.jumpStats || !known) { this.air = this.ground = null; return; }
    const pos = head.pos;
    if (!any) {
      this.air ??= { from: this.ground ?? pos, top: pos[1], at: now };
      this.air.top = Math.max(this.air.top, pos[1]);
      return;
    }
    const a = this.air;
    this.air = null;
    this.ground = pos;
    if (!a) return;
    const far = Math.hypot(pos[0] - a.from[0], pos[2] - a.from[2]) / size, high = (a.top - a.from[1]) / size, seconds = (now - a.at) / 1000;
    // Small hops are just walking and a teleport is way too fast.
    if (seconds < 0.3 || (far < 1 && high < 0.5) || far / seconds > 30) return;
    this.jumped = { far, high, at: now };
    this.farthest = Math.max(this.farthest, far);
  }

  // ---- route and ghost ---

  private race(now: number, m: { head: V3; left: V3; right: V3 }, size: number) {
    const { route, s } = this, before = route.last;
    route.frame(now, m, size);
    if (route.last && route.last !== before) {
      const l = route.last;
      this.tell(l.best ? `New best ${time(l.time)}` : `${time(l.time)} so ${(l.diff! / 1000).toFixed(2)} s slower`, l.best ? "good" : "bad");
    }
    const going = route.running(now), best = route.times[0], done = route.last && now - route.last.at < 6000 ? route.last : null;
    this.out.route = !s.routeTimer ? null : !route.start || !route.finish ? { time: "0:00.00", sub: route.start ? "Set a finish" : route.finish ? "Set a start" : "Set a start and a finish" }
      : { time: time(going ?? done?.time ?? 0), sub: best ? `Best ${time(best)}` : going === null && route.phase === "ready" ? "Go when you want" : "No time yet" };
  }

  // ---- branches ---

  private random() { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647; }

  /** What happened to the rays. It goes into the log so a map where nothing glows can be fixed. */
  private seen = { rays: 0, hit: 0, thick: 0, wall: 0, found: 0, told: 0 };

  private all: { pos: V3 }[] = [];
  private allAt = 0;
  /** The dots in a row. A bit old is fine. */
  private list() { const now = Date.now(); if (now - this.allAt > 200 || !this.all.length) { this.allAt = now; this.all = [...this.dots.values()]; } return this.all; }

  /** A direction around you. Half of the time it goes next to something that already glows so a branch fills up fast. */
  private look(eye: V3): V3 {
    if (this.dots.size > 3 && this.random() < 0.5) {
      const all = this.list(), near = all[Math.floor(this.random() * all.length)].pos, to = add(sub(near, eye), [this.random() - 0.5, this.random() - 0.5, this.random() - 0.5]), n = length(to);
      if (n > 0.3) return times(to, 1 / n);
    }
    const turn = this.random() * Math.PI * 2, y = -0.45 + this.random() * 1.35, flat = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))), n = Math.hypot(flat, y) || 1;
    return [(Math.sin(turn) * flat) / n, y / n, (Math.cos(turn) * flat) / n];
  }

  /** Feels around with a few rays per frame and remembers the thin things that you can grab. Only finds what is not behind a wall. */
  private scan(now: number, head: Pose, size: number) {
    const { world, dots, seen } = this, { cell, thick, far } = BRANCH;
    for (let i = 0; i < BRANCH.rays; i++) {
      const dir = this.look(head.pos), free = world.wall(head.pos, dir, far * size);
      if (free === null) return;
      if (++seen.rays % 3000 === 0 && seen.told < 6) { seen.told++; log(`branches ${dots.size} glow: ${seen.rays} rays ${seen.hit} hit ${seen.thick} too thick ${seen.wall} no air ${seen.found} found`); }
      if (free >= far * size * 0.999 || free < 0.4 * size) continue;
      const pos = add(head.pos, times(dir, free)), key = pos.map(v => Math.round(v / (cell * size))).join();
      const old = dots.get(key);
      if (old) { old.at = now; continue; }
      seen.hit++;
      // Coming back from the other side tells how thick it is. The branches of this game are as thick as a gorilla.
      const deep = (thick + 0.25) * size, more = deep + 0.05 * size, back = world.wall(add(pos, times(dir, deep)), times(dir, -1), more);
      if (back === null || back >= more * 0.999 || deep - back > thick * size) { seen.thick++; continue; }
      // A branch has air on two opposite sides. A thin wall does not. Something far behind it or way in front of it is fine.
      const flat = Math.hypot(dir[0], dir[2]), right: V3 = flat > 0.01 ? [dir[2] / flat, 0, -dir[0] / flat] : [1, 0, 0], up: V3 = [dir[1] * right[2] - dir[2] * right[1], dir[2] * right[0] - dir[0] * right[2], dir[0] * right[1] - dir[1] * right[0]];
      const step = Math.min(1.35, Math.max(0.6, (deep - back) / size + 0.35)) * size, reach = free + deep;
      const past = (d: V3, how: number) => world.wall(add(head.pos, times(d, step)), dir, how) ?? 0;
      const air = (d: V3) => {
        const a = past(d, reach), b = past(times(d, -1), reach), open = (v: number) => v >= reach * 0.999, front = (v: number) => v > 0.3 * size && v < free - 1.2 * size;
        if (open(a) && open(b)) return true;
        const near = front(a) && open(b) ? a : front(b) && open(a) ? b : null;
        if (near === null) return front(a) && front(b);
        // A long wall that you look along is closer on one side and just as much further away on the other.
        const more = free - near, other = past(near === a ? times(d, -1) : d, free + more * 1.6 + size);
        return Math.abs(other - free - more) > more * 0.4 + 0.2 * size;
      };
      if (!air(up) && !air(right)) { seen.wall++; continue; }
      seen.found++;
      // A bit in front of it because what you see can be thicker than what you touch.
      dots.set(key, { pos: add(pos, times(dir, -Math.min(0.09 * size, free * 0.1))), at: now, tint: null });
      if (dots.size > BRANCH.max) dots.delete(dots.keys().next().value!);
    }
  }

  // ---- drawing ---

  private draw(now: number, head: Pose, size: number) {
    const { s, route } = this, gates = s.routeTimer || s.ghost, look = palette(themeOf(s), 1), right = rotate(head.rot, [1, 0, 0]), up = rotate(head.rot, [0, 1, 0]);
    const start = gates ? route.start : null, finish = gates ? route.finish : null;
    if (start || finish || this.hits.length || this.dots.size) {
      if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPastePath", -2, 3050); this.drawAt = 0; }
      if (now >= this.drawAt) {
        this.drawAt = now + 90;
        const m = this.mesh.clear(head.pos), feet = (p: V3): V3 => { const down = this.world.wall(p, [0, -1, 0], 3 * size); return [p[0], p[1] - (down ?? 1 * size), p[2]]; };
        if (start) m.gate(feet(start), NEAR * size, 1.1 * size, GREEN);
        if (finish) m.gate(feet(finish), NEAR * size, 1.1 * size, PINK);
        const theme = themeOf(s), fresh = theme !== this.tintOf, end = BRANCH.far * 1.25;
        this.tintOf = theme;
        for (const [key, d] of this.dots) {
          const x = d.pos[0] - head.pos[0], y = d.pos[1] - head.pos[1], z = d.pos[2] - head.pos[2], away = Math.sqrt(x * x + y * y + z * z) / size;
          if (away > end) { this.dots.delete(key); continue; }
          if (!d.tint || fresh) d.tint = look.flow(d.pos[0] * 0.09 + d.pos[2] * 0.09);
          m.spark(d.pos, right, up, (0.085 + away * 0.0055) * size, d.tint, Math.min(1, (end - away) / 3));
        }
        this.hits = this.hits.filter(h => now - h.at < HIT_STAY);
        this.hits.forEach((h, i) => {
          const alpha = Math.min(1, (HIT_STAY - (now - h.at)) / 3000), color = h.side === "left" ? BLUE : GOLD, next = this.hits[i + 1];
          m.disc(h.pos, right, up, 0.07 * size, fade(color, 0.3 * alpha), 0.6, 10); m.disc(h.pos, right, up, 0.032 * size, fade(color, alpha), 0.7, 10);
          if (next) m.line(h.pos, next.pos, head.pos, 0.018 * size, fade(mix(color, WHITE, 0.35), 0.55 * alpha));
        });
        this.layer.tf.position = head.pos;
        this.layer.upload(m);
      }
      this.layer.visible = true;
    } else if (this.layer?.alive) this.layer.visible = false;

    const g = s.ghost ? route.where(now) : null;
    if (!g) { if (this.ghostLayer?.alive) this.ghostLayer.visible = false; return; }
    if (!this.ghostLayer?.alive) { this.ghostLayer?.destroy(); this.ghostLayer = new Layer("LibPasteGhost", -2, 3060); }
    // It fades when you stand inside of it so it never blocks your view.
    const m = this.ghostMesh.clear(head.pos), away = length(sub(g.head, head.pos)) / size, solid = Math.max(0, Math.min(1, (away - 0.35) / 0.7));
    ghost(m, g, head.pos, right, up, size, look.edge, solid);
    this.ghostLayer.tf.position = head.pos;
    this.ghostLayer.upload(m);
    this.ghostLayer.visible = solid > 0;
  }
}

/** A see through gorilla out of soft circles. */
function ghost(m: Mesh3, g: { head: V3; left: V3; right: V3 }, eye: V3, right: V3, up: V3, size: number, c: Rgba, solid: number) {
  const at = (p: V3, x: number, y: number): V3 => add(p, add(times(right, x * size), times(up, y * size))), body: V3 = add(g.head, [0, -0.36 * size, 0]), light = mix(c, WHITE, 0.55), chest: V3 = add(g.head, [0, -0.22 * size, 0]);
  for (const hand of [g.left, g.right]) { m.line(chest, hand, eye, 0.13 * size, fade(c, 0.3 * solid), 0.6, 1); m.disc(hand, right, up, 0.085 * size, fade(light, 0.6 * solid), 0.7); }
  m.disc(body, right, up, 0.27 * size, fade(c, 0.34 * solid), 0.6, 16);
  m.disc(g.head, right, up, 0.2 * size, fade(c, 0.5 * solid), 0.75, 16);
  m.disc(at(g.head, 0, -0.02), right, up, 0.14 * size, fade(light, 0.45 * solid), 0.8, 14);
  for (const x of [-0.055, 0.055]) m.disc(at(g.head, x, 0.025), right, up, 0.026 * size, [0.08, 0.05, 0.12, 0.9 * solid], 0.8, 8);
}
