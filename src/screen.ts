import { alive, attempt, classOf, cls, floats, get, log, pin, set, type Cls, type Ref } from "./il2.ts";

interface Display { name: string; rates: () => number[]; get: () => number | null; set: (hz: number) => void }

/** Refresh rate and resolution of the headset. */
export class Screen {
  private found: Display | null | undefined;
  private list: number[] = [];

  private display(): Display | null {
    if (this.found !== undefined) return this.found;
    this.found = null;
    const ovr = cls("OVRPlugin"), xr = cls("Unity.XR.Oculus.Performance"), slot = Memory.alloc(16), all: Display[] = [];
    if (ovr?.fn("get_systemDisplayFrequenciesAvailable", 0) && ovr.fn("get_systemDisplayFrequency", 0) && ovr.fn("set_systemDisplayFrequency", 1))
      all.push({ name: "OVRPlugin", rates: () => floats(ovr.call("get_systemDisplayFrequenciesAvailable")), get: () => ovr.call("get_systemDisplayFrequency"), set: hz => { ovr.call("set_systemDisplayFrequency", hz); } });
    if (xr?.fn("TryGetAvailableDisplayRefreshRates", 1) && xr.fn("TryGetDisplayRefreshRate", 1) && xr.fn("TrySetDisplayRefreshRate", 1))
      all.push({
        name: "the Oculus plugin", rates: () => { slot.writePointer(NULL); return xr.call("TryGetAvailableDisplayRefreshRates", slot) === true ? floats(slot.readPointer()) : []; },
        get: () => (xr.call("TryGetDisplayRefreshRate", slot) === true ? slot.readFloat() : null), set: hz => { xr.call("TrySetDisplayRefreshRate", hz); },
      });
    for (const d of all) {
      const rates = attempt(`refresh rates of ${d.name}`, () => d.rates()) ?? [];
      if (!rates.length) continue;
      this.list = [...new Set(rates.map(Math.round))].sort((a, b) => a - b);
      log(`refresh rates ${this.list.join(" ")} from ${d.name}`);
      return (this.found = d);
    }
    return null;
  }

  rates(): number[] { this.display(); return this.list; }
  /** Asked a few times per second at most. */
  rate(): number | null { const d = this.display(), hz = d ? attempt("refresh rate", () => d.get()) : null; return typeof hz === "number" && hz > 20 ? Math.round(hz) : null; }
  setRate(hz: number): boolean { const d = this.display(); if (!d || !this.list.includes(hz)) return false; return attempt("set refresh rate", () => { d.set(hz); return true; }) ?? false; }

  // ---- resolution ---

  /** What the game had and what is there because of us. */
  private real: { obj: Ref | null; free: () => void; value: number; ours: number } | null = null;

  private target(): { obj: Ref | null; get: () => number; set: (v: number) => void } | null {
    const pipe: Ref | undefined = attempt("render pipeline", () => cls("UnityEngine.Rendering.GraphicsSettings")?.get("currentRenderPipeline", "renderPipelineAsset")) ?? undefined;
    if (alive(pipe) && classOf(pipe).getter("renderScale") && classOf(pipe).setter("renderScale")) return { obj: pipe, get: () => get(pipe, "renderScale"), set: v => { set(pipe, "renderScale", v); } };
    const xr: Cls | null = cls("UnityEngine.XR.XRSettings");
    if (xr?.fn("get_eyeTextureResolutionScale", 0) && xr.fn("set_eyeTextureResolutionScale", 1)) return { obj: null, get: () => xr.call("get_eyeTextureResolutionScale"), set: v => { xr.call("set_eyeTextureResolutionScale", v); } };
    return null;
  }

  get hasResolution() { return !!this.target(); }

  setResolution(factor: number | null) {
    if (factor === null && !this.real) return;
    const t = this.target();
    if (!t) return;
    const now = t.get(), same = this.real && (this.real.obj ? !!t.obj?.equals(this.real.obj) : !t.obj);
    // Anything that is not ours is what the game wants right now.
    if (!same || Math.abs(now - this.real!.ours) > 0.004) { this.real?.free(); this.real = { obj: t.obj, free: t.obj ? pin(t.obj) : () => {}, value: now, ours: now }; }
    const want = factor === null ? this.real!.value : Math.max(0.4, Math.min(1.6, this.real!.value * factor));
    if (Math.abs(now - want) > 0.004) t.set(want);
    this.real!.ours = t.get();
    if (factor === null) { this.real!.free(); this.real = null; }
  }
}
