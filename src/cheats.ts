import { alive, attempt, call, classOf, cls, get, list, need, pin, set, single, type Fn, type Ref } from "./il2.ts";
import { add, rotate, times, type V3 } from "./math.ts";
import type { Rgba } from "./mesh.ts";
import { Mesh3 } from "./mesh3.ts";
import type { Settings } from "./state.ts";
import { Layer, transformOf, type Tf } from "./unity.ts";
import type { World } from "./world.ts";

interface Rig {
  tagger: Ref;
  player: Ref;
  rb: Ref;
  tf: Tf;
  setVelocity: Fn | null;
  addForce: Fn | null;
  release: () => void;
}

/** The client-side movement and visual mods on the CheatMods page. */
export class Cheats {
  private rig: Rig | null = null;
  private lastAt = 0;
  private layer: Layer | null = null;
  private mesh = new Mesh3();
  private arms = 1;
  private speed: { max: any; mul: any; hadMul: boolean } | null = null;
  private slide: { had: boolean; value: any } | null = null;
  private collidersOff = false;
  private dashHeld = false;

  constructor(private s: Settings, private world: World) {}

  private find(): Rig | null {
    const old = this.rig;
    if (old && old.tf.alive && alive(old.tagger) && alive(old.player) && alive(old.rb)) return old;
    if (old) { attempt("cheat release", () => { old.tf.release(); old.release(); }); this.rig = null; }
    return (this.rig = attempt("cheat refs", () => {
      const tagger = single("GorillaTagger"), player = single("GorillaLocomotion.GTPlayer");
      if (!tagger || !player) return null;
      const rb = get(tagger, "<rigidbody>k__BackingField") ?? get(tagger, "rigidbody");
      if (!rb || typeof rb.isNull !== "function" || rb.isNull() || !alive(rb)) return null;
      const tf = transformOf(tagger);
      if (!tf) return null;
      const klass = classOf(rb), setVelocity = klass.fn("set_velocity", 1) ?? klass.fn("set_linearVelocity", 1), addForce = klass.fn("AddForce", 2);
      const pins = [pin(tagger), pin(player), pin(rb)];
      return { tagger, player, rb, tf, setVelocity, addForce, release: () => { for (const p of pins) p(); } };
    }) ?? null);
  }

  private restoreSpeed(rig: Rig) {
    if (!this.speed) return;
    attempt("cheat speed restore", () => {
      if (alive(rig.player)) {
        set(rig.player, "maxJumpSpeed", this.speed!.max);
        if (!set(rig.player, "jumpMultiplier", this.speed!.mul)) call(rig.player, "set_jumpMultiplier", this.speed!.mul);
      }
    });
    this.speed = null;
  }

  private restoreSlide(rig: Rig) {
    if (!this.slide) return;
    attempt("cheat slide restore", () => { if (alive(rig.player)) set(rig.player, "slideControl", this.slide!.value); });
    this.slide = null;
  }

  private restoreColliders() {
    if (!this.collidersOff) return;
    this.toggleColliders(true);
    this.collidersOff = false;
  }

  private restoreAll(rig: Rig | null) {
    if (rig) {
      attempt("cheat arms restore", () => { if (rig.tf.alive) rig.tf.scale = 1; });
      this.restoreSpeed(rig);
      this.restoreSlide(rig);
    }
    this.restoreColliders();
    this.arms = 1;
  }

  private toggleColliders(enabled: boolean) {
    attempt("cheat colliders", () => {
      const find = cls("UnityEngine.Object")?.fn("FindObjectsOfType", 1), type = need("UnityEngine.MeshCollider").typeObject;
      if (!find) return;
      for (const collider of list(find.call(null, type))) attempt("cheat collider", () => call(collider, "set_enabled", enabled));
    });
  }

  frame(now: number) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastAt) / 1000));
    this.lastAt = now;
    const s = this.s, moving = s.cmFly || s.cmNoclip || s.cmArms !== 0 || s.cmSpeed || s.cmGravity !== 0 || s.cmUpDown || s.cmDash || s.cmIronMan || s.cmNoFreeze || s.cmSlide;
    if (moving) {
      const rig = this.find();
      if (rig) this.move(rig, dt);
    }
    const visuals = s.cmTracers || s.cmEsp;
    if (visuals) this.visuals();
    else if (this.layer?.alive) this.layer.visible = false;
  }

  private move(rig: Rig, dt: number) {
    const { s, world } = this, size = world.scale();
    const gp = rig.player, zero = [0, 0, 0] as V3, velocity = (v: V3) => attempt("cheat velocity", () => rig.setVelocity?.call(rig.rb, v));
    const force = (v: V3, mode: number) => attempt("cheat force", () => rig.addForce?.call(rig.rb, v, mode));

    // Long Arms: off restores the original scale.
    const arms = s.cmArms === 1 ? 1.08 : s.cmArms === 2 ? 1.25 : 1;
    if (arms !== 1) attempt("cheat arms", () => { if (rig.tf.alive) rig.tf.scale = arms; });
    else if (this.arms !== 1) attempt("cheat arms", () => { if (rig.tf.alive) rig.tf.scale = 1; });
    this.arms = arms;

    // Speed Boost.
    if (s.cmSpeed) {
      if (!this.speed && alive(gp)) this.speed = { max: get(gp, "maxJumpSpeed"), mul: get(gp, "jumpMultiplier") ?? 1, hadMul: !!classOf(gp).fn("set_jumpMultiplier", 1) };
      if (alive(gp)) {
        set(gp, "maxJumpSpeed", 9);
        if (this.speed?.hadMul) attempt("cheat speed", () => call(gp, "set_jumpMultiplier", 1.5));
        else set(gp, "jumpMultiplier", 1.5);
      }
    } else if (this.speed) this.restoreSpeed(rig);

    // Slide Control.
    if (s.cmSlide) {
      if (!this.slide && alive(gp)) { const value = get(gp, "slideControl"); this.slide = { had: value !== undefined, value }; }
      if (alive(gp)) set(gp, "slideControl", 1);
    } else if (this.slide) this.restoreSlide(rig);

    // No Tag Freeze.
    if (s.cmNoFreeze && alive(gp)) set(gp, "disableMovement", false);

    // Fly.
    if (s.cmFly && alive(gp) && rig.tf.alive) {
      const head = world.head(), hand = world.hand("right");
      const mode = s.cmFlyMode, held = mode === 1 ? world.squeeze("right").trigger > 0.5 : world.primary("right");
      if (held) {
        const dir: V3 | null = mode === 2 ? rotate(hand.rot, [0, 0, 1]) : head ? rotate(head.rot, [0, 0, 1]) : null;
        velocity(zero);
        if (dir) rig.tf.position = add(rig.tf.position, times(dir, 25 * dt * size));
      }
    }

    // Gravity changes.
    if (s.cmGravity === 1) force([0, 6.66, 0], 5);
    else if (s.cmGravity === 2) force([0, 9.81, 0], 5);
    else if (s.cmGravity === 3) force([0, -7.77, 0], 5);

    // Up And Down.
    if (s.cmUpDown) {
      const press = world.squeeze("right"), trigger = press.trigger > 0.5, grip = press.grip > 0.5;
      if (trigger && grip) velocity(zero);
      else if (trigger) force([0, 20, 0], 5);
      else if (grip) force([0, -20, 0], 5);
    }

    // Dash.
    if (s.cmDash) {
      const down = world.primary("right"), head = world.head();
      if (down && !this.dashHeld && head) force(times(rotate(head.rot, [0, 0, 1]), 10), 2);
      this.dashHeld = down;
    } else this.dashHeld = world.primary("right");

    // Iron Man.
    if (s.cmIronMan) {
      if (world.primary("left")) force(times(rotate(world.hand("left").rot, [1, 0, 0]), -15 * dt), 2);
      if (world.primary("right")) force(times(rotate(world.hand("right").rot, [1, 0, 0]), 15 * dt), 2);
    }

    // Noclip: all mesh colliders off while holding the right trigger.
    const wantOff = s.cmNoclip && world.squeeze("right").trigger > 0.5;
    if (wantOff !== this.collidersOff) { this.toggleColliders(!wantOff); this.collidersOff = wantOff; }
  }

  private visuals() {
    const { s, world } = this, head = world.head();
    if (!head) return;
    const eye = head.pos, size = world.scale(), players = attempt("cheat players", () => world.players()) ?? [], hand = world.hand("right").pos;
    const mesh = this.mesh.clear(eye);
    for (const p of players) {
      if (p.local) continue;
      const body = attempt("cheat body", () => world.body(p.key));
      if (!body) continue;
      const color: Rgba = [p.color[0], p.color[1], p.color[2], 0.9];
      if (s.cmTracers) mesh.line(hand, body.pos, eye, 0.006 * size, color, 0.15, 0.9);
      if (s.cmEsp) {
        const r = 0.28 * body.size, lo = body.pos[1] - 0.5 * body.size, hi = body.pos[1] + 0.1 * body.size;
        const x = body.pos[0], z = body.pos[2], c = (sx: number, top: boolean, sz: number): V3 => [x + sx * r, top ? hi : lo, z + sz * r];
        const pts = [c(-1, false, -1), c(1, false, -1), c(1, false, 1), c(-1, false, 1), c(-1, true, -1), c(1, true, -1), c(1, true, 1), c(-1, true, 1)];
        for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const) mesh.line(pts[a], pts[b], eye, 0.004 * size, color, 0.9, 0.9);
      }
    }
    if (!mesh.count) { if (this.layer?.alive) this.layer.visible = false; return; }
    if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteCheatESP", 850, 3850); }
    this.layer.tf.position = eye;
    this.layer.tf.rotation = [0, 0, 0, 1];
    this.layer.tf.scale = 1;
    this.layer.upload(mesh);
    this.layer.visible = true;
  }

  stop() {
    const rig = this.rig;
    this.rig = null;
    if (rig) { this.restoreAll(rig); attempt("cheat release", () => { rig.tf.release(); rig.release(); }); }
    else this.restoreColliders();
    this.layer?.destroy();
    this.layer = null;
    this.speed = this.slide = null;
    this.collidersOff = false;
    this.dashHeld = false;
  }
}
