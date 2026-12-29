import { mix, type Rgba } from "./mesh.ts";
import { themeOf } from "./skins.ts";
import type { Settings } from "./state.ts";
import { palette, rainbow } from "./theme.ts";
import { ball, SKY_QUEUE } from "./dome.ts";
import { Layer } from "./unity.ts";
import type { World } from "./world.ts";

/** Meters. A see through ball right around your head that is never too close for the camera. One that is further away would cut a ring into the ground. */
const NEAR = 0.24, POWER = [0.14, 0.26, 0.4], BRIGHT = [0.45, 0.75, 1];
/** Top and bottom colour. The first two are special. */
export const LIGHTS: [string, string][] = [["", ""], ["", ""], ["#c77dff", "#5a189a"], ["#ff8fc7", "#c2185b"], ["#6fb8ff", "#1c3fd1"], ["#7dffa0", "#0c7a3d"], ["#ff7a6b", "#a3121f"], ["#ffd76b", "#c46a00"]];
const part = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255;
const rgb = (h: string): Rgba => [part(h, 0), part(h, 1), part(h, 2), 1];

/** Gives the whole map a colour on your own screen. */
export class MapLight {
  private shell: Layer | null = null;
  private shape = ball();
  private key = "";
  private at = 0;
  private real = false;

  constructor(private s: Settings, private world: World) {}

  private colors(now: number): [Rgba, Rgba] {
    const { s } = this;
    if (s.lightColor === 1) return [rainbow(now / 9000), rainbow(now / 9000 + 0.16)];
    if (s.lightColor > 1) return [rgb(LIGHTS[s.lightColor][0]), rgb(LIGHTS[s.lightColor][1])];
    const c = palette(themeOf(s), 1);
    return [c.edge, c.edge2];
  }

  stop() { this.shell?.destroy(); this.shell = null; this.key = ""; if (this.real) { this.real = false; this.world.setLight(null); } }

  /** allowed is true only in a private room. The real lights could show dark places so they wait for one. */
  frame(now: number, allowed: boolean) {
    const { s, world } = this, full = s.fullbright && allowed, real = full || (s.mapLight && s.lightWay === 1 && allowed && world.can("light"));
    if (real) {
      const c = full ? [1, 1, 1, 1] as Rgba : mix(this.colors(now)[0], [1, 1, 1, 1], 0.12), k = full ? 1 : BRIGHT[s.lightPower];
      this.real = true;
      world.setLight([c[0] * k, c[1] * k, c[2] * k, 1]);
    } else if (this.real) { this.real = false; world.setLight(null); }
    const head = s.mapLight && !(real && !full) ? world.head() : null;
    if (!head) { if (this.shell) this.shell.visible = false; return; }
    if (!this.shell?.alive) { this.shell?.destroy(); this.shell = new Layer("LibPasteLight", -40, SKY_QUEUE - 5); this.key = ""; this.at = 0; }
    if (now >= this.at) {
      this.at = now + 90;
      const [top, low] = this.colors(now), a = POWER[s.lightPower], key = [...top, ...low, a].map(v => Math.round(v * 80)).join();
      if (key !== this.key) {
        const first = !this.key, { verts, colors, count } = this.shape;
        this.key = key;
        for (let i = 0; i < count; i++) { const t = Math.min(1, Math.max(0, verts[i * 3 + 1] * 0.9 + 0.5)); for (let j = 0; j < 3; j++) colors[i * 4 + j] = low[j] + (top[j] - low[j]) * t; colors[i * 4 + 3] = a; }
        const { uvs, ...plain } = this.shape;
        if (first) this.shell.upload(plain); else this.shell.recolor(plain);
      }
    }
    const l = this.shell;
    l.visible = true; l.tf.position = head.pos; l.tf.scale = Math.max(NEAR * world.scale(), world.sight().near * 2.6);
  }
}
