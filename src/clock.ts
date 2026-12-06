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

/** Brightness multiplier for a lamp that can stutter and cut out. */
export class Flicker {
  /** Player setting: dims instead of flashing. */
  static isGentle = false;
  level = 1;
  private run = 0;

  constructor(
    private clock: Clock,
    private onChange: () => void,
  ) {}

  /** Stutters for `seconds`, stays dark for `blackout` seconds, then recovers. Replaces any flicker in progress. */
  start(seconds: number, blackout = 0) {
    const id = ++this.run;
    const end = this.clock.time + seconds;
    const step = () => {
      if (id !== this.run) return;
      if (this.clock.time < end) {
        this.set(Flicker.isGentle ? GENTLY : Math.random() < 0.5 ? 0 : 0.2 + Math.random() * 0.5);
        this.clock.after(0.04 + Math.random() * 0.1, step);
        return;
      }
      this.set(0);
      this.clock.after(blackout, () => id === this.run && this.set(1));
    };
    step();
  }

  /** Glares brighter and brighter for `seconds`. Replaces any flicker in progress. */
  surge(seconds: number, level: number) {
    const id = ++this.run;
    const began = this.clock.time;
    const step = () => {
      if (id !== this.run) return;
      const t = Math.min(1, (this.clock.time - began) / seconds);
      this.set(t < 1 ? 1 + (level - 1) * t * t : 1);
      if (t < 1) this.clock.after(0.03, step);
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
    this.onChange();
  }
}
