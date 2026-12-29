import { log } from "./il2.ts";
import type { Settings } from "./state.ts";
import type { World } from "./world.ts";

/** What the options in state.ts stand for. */
export const RATES = [0, 60, 72, 80, 90, 120], LIMITS = [0, 60, 72, 80, 90], SHARP = [null, 0.6, 0.8, 1.2, 1.4];
/** How much of the visuals is left on every step. */
const LEFT = [1, 0.5, 0.25, 0];
export const STEPS = ["Everything", "Less", "A little", "Paused"];

/** Refresh rate and FPS and everything else that makes the game run smoother. */
export class Perf {
  /** Goes up when the game gets slow. */
  level = 0;
  /** What the headset had before. Null while nothing is changed. */
  private real: number | null = null;
  private asked = { hz: 0, tries: 0, at: 0 };
  private low = 0;
  private goodSince = 0;
  private changedAt = 0;
  private patience = 8000;
  /** True when the last step brought something back. */
  private back = false;
  private nextFrame = 0;
  /** Says that the headset did not want to. */
  onRefused: (hz: number) => void = () => {};

  constructor(private s: Settings, private world: World) {}

  /** Nothing in here goes below 60. */
  get rates(): number[] { return this.world.rates().filter(r => r >= 60); }

  /** How much of the visuals should be drawn from 0 to 1. */
  get share() { return Math.min(LEFT[this.level], this.s.lowPower ? 0.3 : 1); }
  /** True when small things that only look nice should rest. */
  get calm() { return this.s.lowPower || this.level > 0; }

  private get cap(): number { return LIMITS[this.s.fpsLimit]; }

  private want(): number | null {
    const { s, rates } = this;
    if (s.lowPower) return rates[0] ?? null;
    const picked = RATES[s.rate], rate = rates.includes(picked) ? picked : null, base = rate ?? this.real ?? this.world.rate() ?? 72;
    // A lower refresh rate is the smooth way to cap the FPS because every picture stays the same time.
    return this.cap && this.cap < base && rates.includes(this.cap) ? this.cap : rate;
  }

  /** Runs twice per second. */
  watch(now: number, fps: number) {
    const { s, world } = this, want = this.want(), have = world.rate();
    if (want === null) { if (this.real !== null) { world.setRate(this.real); this.real = null; } this.asked = { hz: 0, tries: 0, at: 0 }; }
    else {
      if (want !== this.asked.hz) this.asked = { hz: want, tries: 0, at: 0 };
      if (have === want) { this.asked.tries = 0; this.real ??= want; }
      else if (this.asked.tries < 3 && now - this.asked.at > 1500) {
        this.real ??= have ?? 72;
        this.asked.tries++; this.asked.at = now;
        world.setRate(want);
      } else if (this.asked.tries === 3 && now - this.asked.at > 1500) { this.asked.tries++; log(`the headset stays at ${have} Hz instead of ${want}`); this.onRefused(want); }
    }
    const sharp = s.lowPower ? Math.min(0.8, SHARP[s.resolution] ?? 0.8) : SHARP[s.resolution];
    world.setResolution(sharp);
    this.boost(now, fps);
  }

  private boost(now: number, fps: number) {
    if (!this.s.boost) { this.level = 0; this.low = 0; this.patience = 8000; return; }
    // The very first number and a loading screen do not count.
    if (fps < 15) return;
    const goal = Math.min(this.world.rate() ?? 72, this.cap || Infinity), bad = fps < goal * 0.9;
    this.low = bad ? this.low + 1 : 0;
    if (fps < goal * 0.96) this.goodSince = now;
    if (this.low >= 2 && this.level < 3 && now - this.changedAt > 1200) {
      // It got slow again right after going back so it waits longer the next time.
      if (this.back && now - this.changedAt < 6000) this.patience = Math.min(60000, this.patience * 1.5);
      this.level++; this.low = 0; this.changedAt = now; this.back = false;
    } else if (this.level && now - this.goodSince > this.patience && now - this.changedAt > this.patience) { this.level--; this.changedAt = now; this.back = true; }
  }

  /** Runs at the very end of a frame. Only waits when the headset has no refresh rate that fits to the limit. */
  pace(now: number, sleep: (ms: number) => void) {
    const rate = this.cap ? this.world.rate() : null;
    if (!this.cap || (rate !== null && rate <= this.cap)) { this.nextFrame = 0; return; }
    // Aims a tiny bit higher so it never ends up below the number that you picked.
    const step = 1000 / (this.cap + 1);
    if (!this.nextFrame || now > this.nextFrame + step * 2) this.nextFrame = now;
    const wait = this.nextFrame - now;
    this.nextFrame += step;
    if (wait >= 1) sleep(Math.min(wait, 17));
  }

  stop() { this.world.setResolution(null); if (this.real !== null) this.world.setRate(this.real); this.real = null; this.level = 0; }
}
