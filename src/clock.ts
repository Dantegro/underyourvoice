/**
 * Real seconds to a minute on the clocks. The night runs twice as fast as the player's time, so that things half a minute
 * apart are seldom given the same time. Only the time shown or said runs fast: every delay is still in seconds.
 */
export const MINUTE = 30;

/** Game time in seconds. Delays run on this rather than setTimeout so the ghost can be simulated faster than real time. */
export class Clock {
  time = 0;
  /** Minutes past midnight when the visit starts. */
  private began = 65 + Math.floor(Math.random() * 130);
  /** Minutes the player knows nothing of, and when. */
  private skips: { at: number; minutes: number }[] = [];
  private pending: { at: number; run: () => void }[] = [];

  after(seconds: number, run: () => void) {
    this.pending.push({ at: this.time + seconds, run });
  }

  /** What a clock would say, then or now. */
  timeOfNight(time = this.time) {
    const minutes = this.minutesAt(time);
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
  }

  /** Minutes past midnight, then or now. */
  minutesAt(time = this.time) {
    const skipped = this.skips.reduce((sum, s) => (s.at <= time ? sum + s.minutes : sum), 0);
    return Math.floor(this.began + time / MINUTE) + skipped;
  }

  /** Minutes past midnight as the night's gone, leaving out what this player lost. */
  nightAt(time = this.time) {
    return Math.floor(this.began + time / MINUTE);
  }

  /** How long this many seconds is on the clocks, in minutes. */
  minutesIn(seconds: number) {
    return seconds / MINUTE;
  }

  /** The night goes on without them. Nothing else does. */
  skip(minutes: number) {
    this.skips.push({ at: this.time, minutes });
  }

  /** To this many minutes past midnight, if it isn't that late already. */
  skipTo(minutes: number) {
    const [hours, past] = this.timeOfNight().split(":").map(Number);
    this.skip(Math.max(0, minutes - hours * 60 - past));
  }

  /** For a visit left in the middle (`kept.ts`): what the night had come to. */
  keep() {
    return { began: this.began, time: this.time, skips: this.skips };
  }

  /**
   * The night goes on from where that visit left it. This clock starts over at nothing, so whatever was put down then is
   * before it began: take `kept.time` off a time of that visit's to have it on this one's.
   */
  resume(kept: ReturnType<Clock["keep"]>) {
    this.began = kept.began + kept.time / MINUTE;
    this.skips = kept.skips.map((s) => ({ at: s.at - kept.time, minutes: s.minutes }));
  }

  update(dt: number) {
    this.time += dt;
    if (!this.pending.some((p) => p.at <= this.time)) return;
    const due = this.pending.filter((p) => p.at <= this.time);
    this.pending = this.pending.filter((p) => p.at > this.time);
    // One that fails mustn't lose the others due with it, which may be what ends a flicker or moves something on.
    let failed: unknown = null;
    for (const p of due.sort((a, b) => a.at - b.at)) {
      try {
        p.run();
      } catch (error) {
        failed ??= error;
      }
    }
    if (failed !== null) throw failed;
  }
}

const GENTLY = 0.35;
/**
 * How fast what's shown follows the level, per second, lighting up and going dark: a filament's heat, which is why a lamp
 * that fails dims and swells instead of switching. A tube strikes at once and goes dark nearly as fast.
 */
const HEATS = 34;
const COOLS = 19;
const TUBE_RATE = 160;
/** Seconds between steps of what's shown while it's easing. */
const TICK = 1 / 60;
/** Seconds a surge takes to fall back from its brightest. */
const SURGE_FALLS = 0.35;

/**
 * The shape of a flicker is its own chance, not the seeded stream play draws on: it's only seen, and a stutter's dozens of
 * draws moved every pacing run.
 */
let shape = 0x9e3779b9;
const chance = () => {
  shape ^= shape << 13;
  shape ^= shape >>> 17;
  shape ^= shape << 5;
  return (shape >>> 0) / 4294967296;
};

/** Brightness multiplier for a lamp that can stutter and cut out. */
export class Flicker {
  /** Player setting: dims instead of flashing. */
  static isGentle = false;
  /**
   * What the game goes by: 1 steady, 0 out, between while it stutters. Exact, as other things ask whether it's 1 or 0, so it
   * steps; `shown` is that as the eye sees it.
   */
  level = 1;
  /** How bright it looks: `level` through a filament's heat, or a tube's strike. */
  shown = 1;
  /** A fluorescent tube's: it blinks at full or goes dark, where a bulb sags and swells. */
  isTube = false;
  private run = 0;
  private easing = false;
  private easedAt = 0;

  constructor(
    private clock: Clock,
    private onChange: () => void,
  ) {}

  /**
   * Stutters for `seconds`, stays dark for `blackout` seconds, then recovers. Replaces any flicker in progress. A bulb's
   * supply failing: it sags and catches, now and then drops out, and once dark comes back with a catch or two, never in a
   * step. A tube's starter trying: blinks of full light between dark, and after the dark one more before it holds.
   */
  start(seconds: number, blackout = 0) {
    const id = ++this.run;
    const end = this.clock.time + seconds;
    const step = () => {
      if (id !== this.run) return;
      if (this.clock.time < end) {
        if (Flicker.isGentle) this.set(GENTLY);
        else if (this.isTube) this.set(this.level > 0 ? 0 : 0.85 + 0.15 * chance());
        else {
          const roll = chance();
          this.set(roll < 0.3 ? 0 : roll < 0.85 ? 0.25 + 0.5 * chance() : 0.85 + 0.1 * chance());
        }
        const lit = this.level > 0;
        this.clock.after(this.isTube ? (lit ? 0.03 + 0.05 * chance() : 0.06 + 0.22 * chance()) : 0.05 + 0.11 * chance(), step);
        return;
      }
      this.set(0);
      this.clock.after(blackout, () => {
        if (id !== this.run) return;
        if (blackout <= 0 || Flicker.isGentle) return this.set(1);
        // Back the way it went: a catch, a moment out again, then up.
        const catches = this.isTube ? [0.95, 0, 1] : [0.45 + 0.2 * chance(), 0.1, 1];
        const gaps = this.isTube ? [0.05, 0.12] : [0.07 + 0.05 * chance(), 0.09 + 0.06 * chance()];
        let i = 0;
        const next = () => {
          if (id !== this.run) return;
          this.set(catches[i]);
          if (i < gaps.length) this.clock.after(gaps[i++], next);
        };
        next();
      });
    };
    step();
  }

  /** Glares brighter and brighter for `seconds`. Replaces any flicker in progress. */
  surge(seconds: number, level: number) {
    const id = ++this.run;
    const began = this.clock.time;
    const step = () => {
      if (id !== this.run) return;
      const t = (this.clock.time - began) / seconds;
      // And at the top falls back over a fraction of a second, as a filament overrun cools, not in one frame.
      const after = (t - 1) * seconds;
      this.set(t < 1 ? 1 + (level - 1) * t * t : after < SURGE_FALLS ? 1 + (level - 1) * (1 - after / SURGE_FALLS) ** 2 : 1);
      if (after < SURGE_FALLS) this.clock.after(0.03, step);
    };
    step();
  }

  /**
   * Sinks to `level` over a second or two and stays there for `seconds`, then comes back as slowly. Replaces any flicker in progress.
   * Returns what brings it back early, as slowly, unless something else has taken the lamp since.
   */
  dip(seconds: number, level: number) {
    const id = ++this.run;
    const began = this.clock.time;
    const step = () => {
      if (id !== this.run) return;
      const t = this.clock.time - began;
      const down = Math.min(1, t / 1.6, Math.max(0, (seconds - t) / 1.6));
      this.set(1 - (1 - level) * down * down * (3 - 2 * down));
      if (t < seconds) this.clock.after(0.05, step);
      else this.set(1);
    };
    step();
    return () => {
      if (id !== this.run) return;
      const back = ++this.run;
      const from = this.level;
      const rose = this.clock.time;
      const rise = () => {
        if (back !== this.run) return;
        const t = Math.min(1, (this.clock.time - rose) / 1.6);
        this.set(from + (1 - from) * t);
        if (t < 1) this.clock.after(0.05, rise);
      };
      rise();
    };
  }

  /** As the host's game has it (`mirror.ts`), whatever this one was doing. */
  follow(level: number) {
    this.run++;
    if (level !== this.level) this.set(level);
  }

  private set(level: number) {
    this.level = level;
    // Gentle has no flashing: what's shown follows at once, as it only ever dims.
    if (Flicker.isGentle) this.shown = level;
    else if (!this.easing) {
      this.easing = true;
      this.easedAt = this.clock.time;
      this.clock.after(TICK, () => this.ease());
    }
    this.onChange();
  }

  private ease() {
    const dt = this.clock.time - this.easedAt;
    this.easedAt = this.clock.time;
    const rate = this.isTube ? TUBE_RATE : this.level > this.shown ? HEATS : COOLS;
    this.shown += (this.level - this.shown) * (1 - Math.exp(-dt * rate));
    if (Math.abs(this.level - this.shown) < 0.004) this.shown = this.level;
    this.easing = this.shown !== this.level;
    if (this.easing) this.clock.after(TICK, () => this.ease());
    this.onChange();
  }
}
