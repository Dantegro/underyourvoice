import type { World } from "./world";

/**
 * Being touched (the `touch` action): what the ghost, right behind them, does to the officer themself. How the view and the
 * flashlight in their hand are moved by it, read by `ViewMotion` and `Player.aimFlashlight`. Only ever this officer's own: a
 * touch can't be seen happening to somebody else, so a guest's game needs nothing of it.
 */
export type TouchKind = "breath" | "light" | "shoulder" | "lean";

/** Seconds each takes, and how far it moves them at most. */
const LASTS: Record<TouchKind, number> = { breath: 1.6, light: 2.4, shoulder: 0.9, lean: 2.2 };
/** Radians the beam is pulled down, and how fast it's let go of after. */
const PULLED = 0.5;
/** The view, nudged at the shoulder: radians of roll and of turn, and metres forward. */
const NUDGE = { roll: 0.05, turn: 0.035, forward: 0.06 };
/** Leaned on through a hiding place's door: metres in, and how slowly. */
const LEANED = 0.05;
/** The flinch at the breath: radians up, as the head comes up. */
const FLINCH = 0.02;

export class Touch {
  kind: TouchKind | null = null;
  private since = -Infinity;
  /** Which side of them it was on, -1 left or 1 right, as they face. */
  side = 1;

  constructor(private world: World) {}

  start(kind: TouchKind, side: number) {
    this.kind = kind;
    this.since = this.world.clock.time;
    this.side = side < 0 ? -1 : 1;
  }

  /** 0..1 through it, or null once it's over. */
  private get through() {
    if (!this.kind) return null;
    const t = (this.world.clock.time - this.since) / LASTS[this.kind];
    if (t >= 1) {
      this.kind = null;
      return null;
    }
    return t;
  }

  /** How far the beam is pulled down just now: taken quickly, held, then let go of slowly. */
  get lightDown() {
    const t = this.through;
    if (t === null || this.kind !== "light") return 0;
    const pull = t < 0.15 ? t / 0.15 : t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
    return PULLED * pull * pull;
  }

  /** What it does to the view: a turn, a roll and how far forward, all eased. */
  get view() {
    const t = this.through;
    if (t === null) return null;
    if (this.kind === "shoulder") {
      // A shove, then the body righting itself.
      const k = t < 0.12 ? t / 0.12 : Math.exp(-(t - 0.12) * 5) * Math.cos((t - 0.12) * 9);
      return { pitch: 0, roll: NUDGE.roll * k * this.side, turn: -NUDGE.turn * k * this.side, forward: NUDGE.forward * k };
    }
    if (this.kind === "lean") {
      // The weight coming on slowly, then off.
      const k = Math.sin(Math.PI * t) ** 2;
      return { pitch: 0, roll: 0, turn: 0, forward: LEANED * k };
    }
    if (this.kind === "breath") {
      // Their head comes up and stiffens, a little, and back.
      const k = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      return { pitch: -FLINCH * k, roll: 0, turn: 0, forward: 0 };
    }
    return null;
  }
}
