import { Intro, type Card } from "./intro.ts";
import { hello, JINGLE_RATE, opening } from "./jingle.ts";
import { Logo, turned, type Spot } from "./logo.ts";
import type { Quat, V3 } from "./math.ts";
import { Mesh2D } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette } from "./theme.ts";
import { Layer } from "./unity.ts";
import type { World } from "./world.ts";

/** first is the very first start and new is the first one after an update. Everyone else only hears the short sound. */
export type Hello = "first" | "new" | "join";
const BIG = 0.62, SMALL = 0.42;
/** The game is busy right after it loaded so everything waits a bit. */
const SETTLE = 1400, PATIENCE = 9000;

/** Says hello when LibPaste is ready and takes care of the LP on the HUD. */
export class Greeter {
  private intro = new Intro(); private logo = new Logo(new Mesh2D()); private layer: Layer | null = null; private mesh = new Mesh2D();
  private next: { kind: Hello; since: number; work: Generator<void, Float32Array> | null; ready: boolean } | null = null;
  constructor(private s: Settings, private world: World, private version: string) {
    this.intro.onPop = () => { if (s.haptics) { world.buzz("left"); world.buzz("right"); } };
  }
  /** True while something big is in your view. */
  get busy() { return this.intro.active; }
  /** True until it said hello. */
  get waiting() { return !!this.next; }

  ask(kind: Hello, now: number) { this.next = { kind, since: now, work: !this.s.joinSound || !this.world.ring || !this.world.can("sounds") ? null : kind === "join" ? hello() : opening(), ready: false }; }
  stop() { this.next = null; this.intro.stop(); this.logo.stop(); this.layer?.destroy(); this.layer = null; }

  /** open is true while the menu is there. It skips the animation. */
  frame(now: number, open: boolean) {
    if (open) this.intro.skip(now);
    const n = this.next; if (!n) return;
    const id = n.kind === "join" ? "hello" : "opening";
    // Makes the sound a little bit in every frame so nobody feels it.
    if (n.work) { for (const until = Date.now() + 2.5; n.work;) { const r = n.work.next(); if (r.done) { this.world.ring!(id, () => r.value, JINGLE_RATE, 0); n.work = null; n.ready = true; } else if (Date.now() >= until) break; } return; }
    if (now - n.since < SETTLE || (n.kind !== "join" && (open || !this.world.head()) && now - n.since < PATIENCE)) return;
    this.next = null;
    if (n.ready) this.world.ring!(id, () => new Float32Array(1), JINGLE_RATE, n.kind === "join" ? SMALL : BIG);
    if (n.kind !== "join" && !open) this.intro.start(now, this.card(n.kind));
  }

  private card(kind: Hello): Card {
    const { s, world } = this, key = s.rightHand ? "B" : "Y", stick = `Click the ${s.emoteStick === 1 ? "right" : "left"} stick`, dances = s.emotes && world.can("stick");
    if (kind === "new") return { title: `New in Build Version ${this.version}`, skip: `Press ${key} to skip`, lines: [{ icon: "sparkles", text: "Tag Sound plays a sniper when you tag" }, { icon: "sword", text: "Kill Feed shows who tagged who" }, { icon: "dance", text: dances ? `${stick} and pick a dance` : "Your gorilla can dance now" }] };
    return { title: "Welcome to LibPaste", skip: `Press ${key} to skip`, lines: [{ icon: "grid", text: `${s.toggleOpen || s.dock ? "Press" : "Hold"} ${key} to open the menu` }, { icon: "target", text: s.dock ? "Point at a button and pull the trigger" : "Poke the buttons with your other hand" }, dances ? { icon: "dance", text: `${stick} for dances` } : { icon: "gear", text: "Settings has everything else" }] };
  }

  /** Everything sits on the plane of the HUD. slot is the place of the LP there. */
  draw(now: number, eye: V3, rot: Quat, far: number, scale: number, slot: Spot | null, place: (layer: Layer) => void) {
    const { s } = this, name = themeOf(s), c = palette(name, 1), e = this.intro.active ? this.intro.frame(this.mesh, now, c, slot) : null;
    if (e) {
      if (!this.layer?.alive) { this.layer?.destroy(); this.layer = new Layer("LibPasteIntro", 901, 3901); }
      this.layer.upload(this.mesh); this.layer.visible = true; place(this.layer);
    } else if (this.layer) { this.layer.destroy(); this.layer = null; }
    const spot = e ?? (slot ? { ...slot, yaw: turned(now), show: 1 } : null);
    if (spot) this.logo.frame(now, eye, rot, far, scale, spot, c, name, s.flow); else this.logo.hide();
  }
  hide() { this.logo.hide(); if (this.layer?.alive) this.layer.visible = false; }
}
