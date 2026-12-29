import { alive, attempt, call, cls, get, log, single, type Ref } from "./il2.ts";
import type { Rgba } from "./mesh.ts";

const NAME = "GameLightingManager", AMBIENT = "_GT_GameLight_Ambient_Color", ON = ["customVertexLightingEnabled", "m_customVertexLightingEnabled"];

/** The game's own lights. Some maps already use them and what was there before comes back at the end. */
export class Lamps {
  private old: { on: boolean; ambient: number[] | null } | null = null;
  private sent = "";
  private at = 0;
  private told = false;

  private find(): Ref | null { const m = single(NAME); return alive(m) ? m : null; }

  get has() {
    const k = cls(NAME), ok = !!k?.fn("SetCustomDynamicLightingEnabled", 1) && !!k.fn("SetAmbientLightDynamic", 1);
    if (!this.told) { this.told = true; log(`map light ${ok ? "is fine" : k ? "has other names here" : "is not in this version"}`); if (k && !ok) attempt("light class", () => log(`${k.raw}`)); }
    return ok;
  }

  set(color: Rgba | null, now: number) {
    if (!color && !this.old) return;
    const m = this.find();
    if (!m) { if (!color) { this.old = null; this.sent = ""; } return; }
    if (!color) {
      const { on, ambient } = this.old!;
      this.old = null; this.sent = "";
      call(m, "SetAmbientLightDynamic", ambient ?? [0, 0, 0, 1]);
      call(m, "SetCustomDynamicLightingEnabled", on);
      return;
    }
    if (!this.old) this.old = { on: get(m, ...ON) === true, ambient: attempt("old light", () => cls("UnityEngine.Shader")?.fn("GetGlobalColor", ["System.String"])?.call(null, AMBIENT)) ?? null };
    // Walking into another map sets it again so it gets repeated.
    const key = color.map(v => Math.round(v * 60)).join();
    if (key === this.sent && now < this.at) return;
    this.sent = key; this.at = now + 500;
    call(m, "SetCustomDynamicLightingEnabled", true);
    call(m, "SetAmbientLightDynamic", [...color]);
  }
}
