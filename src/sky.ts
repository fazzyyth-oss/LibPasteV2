import { alive, call, classOf, cls, get, log, pin, set, single, type Cls, type Fn, type Ref } from "./il2.ts";

const NAME = "BetterDayNightManager";
interface State { currentSetting: number; lastSentTimeIndex: number; overrideWeather: boolean; overrideWeatherType: number }
const TIME = ["currentSetting", "lastSentTimeIndex"] as const, WEATHER = ["overrideWeather", "overrideWeatherType"] as const;

/**
 * Time and weather that only change on your own screen.
 * The game sends its time to new players when you host the room. For that moment the real values go back in
 * so nobody else ever gets yours. A game version where that cannot be done only gets its own time while you do not host.
 */
export class Sky {
  private manager: Ref | null = null;
  private release: (() => void) | null = null;
  private slot: number | null = null;
  private rain: boolean | null = null;
  /** What the game wants right now. */
  private real: State = { currentSetting: 0, lastSentTimeIndex: 0, overrideWeather: false, overrideWeatherType: 0 };
  private guarded = false;
  private told = false;
  private setAt = 0;

  /** Tells if you host the room. Null when nobody knows. */
  constructor(private hosting: () => boolean | null) {}

  /** Everything the guard needs to put the real values back for a moment. */
  private guards(k: Cls, members: readonly string[]) { return !!k.fn("OnPlayerJoined") && members.every(m => k.getter(m) && k.setter(m)); }

  /** The inputs changed between versions of the game so any version that starts with a number is fine. */
  private setter(k: Cls): Fn | null { return k.all("SetTimeOfDay").filter(f => /^[iu]\d|^f\d/.test(f.kinds[0] ?? "")).sort((a, b) => a.kinds.length - b.kinds.length).find(f => f.kinds.slice(1).every(t => t !== "struct" && t !== "byref")) ?? null; }

  get hasTime() {
    const k = cls(NAME), ok = !!k && !!this.setter(k) && (this.guards(k, TIME) || this.hosting() !== null);
    if (k && !this.told) {
      this.told = true;
      const signs = ["SetTimeOfDay", "ClearTimeOfDay", "OnPlayerJoined"].map(n => k.all(n).map(f => f.sign).join(" or ") || `no ${n}`), parts = TIME.map(m => `${m} ${k.getter(m) ? "r" : "-"}${k.setter(m) ? "w" : "-"}`);
      log(`time is ${ok ? "fine" : "missing something"}: ${[...signs, ...parts].join(" / ")}`);
    }
    return ok;
  }
  get hasWeather() { const k = cls(NAME); return !!k && this.guards(k, WEATHER) && !!k.fn("SetFixedWeather", 1) && !!k.fn("ClearFixedWeather", 0); }

  /** True when nobody else can ever get your time right now. */
  private get alone() { const k = cls(NAME); return (!!k && this.guards(k, TIME)) || this.hosting() === false; }

  private put(m: Ref, slot: number) {
    const fn = this.setter(classOf(m))!;
    // The extra yes or no asks for a change right away.
    fn.call(m, slot, ...fn.kinds.slice(1).map(kind => (kind === "bool" ? true : kind === "ref" || kind === "string" ? null : 0)));
  }

  /** The game's own manager. A new one means nothing of ours is active anymore. */
  private find(): Ref | null {
    if (alive(this.manager)) return this.manager;
    this.release?.();
    this.release = null;
    this.slot = this.rain = null;
    this.manager = single(NAME);
    if (this.manager) { this.release = pin(this.manager); this.guard(); }
    return this.manager;
  }

  private read(m: Ref): State {
    return Object.fromEntries([...TIME, ...WEATHER].map(name => [name, get(m, name)])) as unknown as State;
  }
  private write(m: Ref, state: State, names: readonly (keyof State)[]) { for (const name of names) if (state[name] !== undefined) set(m, name, state[name]); }

  private guard() {
    if (this.guarded || !cls(NAME)!.fn("OnPlayerJoined")) return;
    const sky = this;
    let ours: State | null = null;
    Interceptor.attach(cls(NAME)!.fn("OnPlayerJoined")!.address, {
      onEnter() {
        const m = sky.manager;
        ours = null;
        if (!alive(m) || (sky.slot === null && sky.rain === null)) return;
        ours = sky.read(m);
        if (sky.slot !== null) sky.write(m, sky.real, TIME);
        if (sky.rain !== null) sky.write(m, sky.real, WEATHER);
      },
      onLeave() {
        if (ours && alive(sky.manager)) sky.write(sky.manager, ours, [...TIME, ...WEATHER]);
        ours = null;
      },
    });
    Interceptor.flush();
    this.guarded = true;
    log("time and weather stay on your side only");
  }

  setTime(slot: number | null) {
    const m = this.find();
    if (slot !== null && !this.alone) slot = null;
    if (!m || (slot === null && this.slot === null)) return;
    const k = classOf(m), fixed = k.option("currentSetting", "Static") ?? 1, now = this.read(m), can = TIME.every(name => now[name] !== undefined);
    // Joining a room or walking into a map can change it. Whatever is there now is what the game wants.
    // A version that does not tell gets asked again once in a while.
    const ours = this.slot !== null && (can ? now.currentSetting === fixed && now.lastSentTimeIndex === this.slot : slot === null || Date.now() - this.setAt < 10000);
    if (!ours) { this.real.currentSetting = now.currentSetting; this.real.lastSentTimeIndex = now.lastSentTimeIndex; }
    if (slot === null) {
      this.slot = null;
      if (ours) this.giveBack(m, k, fixed);
      return;
    }
    if (ours && this.slot === slot) return;
    this.put(m, slot);
    this.slot = slot;
    this.setAt = Date.now();
  }

  private giveBack(m: Ref, k: Cls, fixed: number) {
    const { currentSetting, lastSentTimeIndex } = this.real;
    if (currentSetting === fixed && lastSentTimeIndex >= 0) { this.put(m, lastSentTimeIndex); return; }
    if (k.fn("ClearTimeOfDay", 0)) call(m, "ClearTimeOfDay"); else set(m, "currentSetting", k.option("currentSetting", "Normal") ?? 0);
    // The clock stood still so it has to ask for the real time again like it does when the game starts.
    const computer = single("GorillaNetworking.GorillaComputer");
    if (computer && get(computer, "startupMillis") > 0 && k.setter("computerInit") && k.setter("lastIndex")) {
      set(m, "computerInit", false);
      set(m, "lastIndex", 0);
    }
    if (k.fn("UpdateTimeOfDay", 1)) call(m, "UpdateTimeOfDay", true);
  }

  setRain(rain: boolean | null) {
    const m = this.find();
    if (!m || (rain === null && this.rain === null)) return;
    const fixed = classOf(m).fn("SetFixedWeather", 1)!;
    const kind = (wet: boolean) => (wet ? fixed.option(0, "Raining") ?? 1 : fixed.option(0, "None") ?? 0), now = this.read(m);
    const ours = this.rain !== null && now.overrideWeather && now.overrideWeatherType === kind(this.rain);
    if (!ours) { this.real.overrideWeather = now.overrideWeather; this.real.overrideWeatherType = now.overrideWeatherType; }
    if (rain === null) {
      this.rain = null;
      if (ours) this.real.overrideWeather ? fixed.call(m, this.real.overrideWeatherType) : call(m, "ClearFixedWeather");
      return;
    }
    if (ours && this.rain === rain) return;
    fixed.call(m, kind(rain));
    this.rain = rain;
  }
}
