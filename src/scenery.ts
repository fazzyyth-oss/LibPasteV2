import { cls, need } from "./il2.ts";
import { Maps, Veil } from "./maps.ts";
import type { V3 } from "./math.ts";

const GROUND = "_ZoneGroundFogColor";

/** Things that get hidden on your own screen only. Everything comes back when it gets turned off. */
export class Scenery {
  private green: Veil;
  private above: Veil;
  constructor(private maps: Maps) { this.green = new Veil(maps, () => maps.leaves); this.above = new Veil(maps, () => maps.skies); }

  get hasLeaves() { return this.maps.canMeshes; }
  get count() { return { hidden: this.green.count, busy: this.maps.busy("meshes") }; }
  leaves(on: boolean, now: number) { this.green.frame(on, now); }

  private skyOn = false;
  sky(on: boolean, now: number) { this.skyOn = on; this.above.frame(on, now); }
  /** True when the sky that belongs to this spot is really gone. Only then ours can be far away. */
  clear(spot: V3): boolean { return this.skyOn && this.maps.skies.some(t => t.mine && this.maps.around(t, spot)); }

  // ---- fog ---

  private fogOn = false;
  private real: { fog: boolean; ground: number[] | null } = { fog: false, ground: null };
  get hasFog() { const k = cls("UnityEngine.RenderSettings"); return !!k?.fn("get_fog", 0) && !!k.fn("set_fog", 1); }

  private ground(): { get: () => number[]; set: (c: number[]) => void } | null {
    const S = cls("UnityEngine.Shader"), read = S?.fn("GetGlobalColor", ["System.String"]), write = S?.fn("SetGlobalColor", ["System.String", "UnityEngine.Color"]);
    return read && write ? { get: () => read.call(null, GROUND), set: c => write.call(null, GROUND, c) } : null;
  }

  /** Asks again all the time because walking into another map sets it again. */
  fog(off: boolean) {
    if (!off && !this.fogOn) return;
    const k = need("UnityEngine.RenderSettings"), ground = this.ground();
    if (off) {
      if (!this.fogOn) this.real = { fog: false, ground: null };
      this.fogOn = true;
      if (k.call("get_fog") === true) { this.real.fog = true; k.call("set_fog", false); }
      const c = ground?.get();
      if (c && c[3] > 0) { this.real.ground = c; ground!.set([c[0], c[1], c[2], 0]); }
      return;
    }
    this.fogOn = false;
    if (this.real.fog) k.call("set_fog", true);
    if (this.real.ground) ground?.set(this.real.ground);
  }
}
