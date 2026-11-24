import { Vector3 } from "./babylon";
import { tremor } from "./nerves";
import type { World } from "./world";

const RESTING_BPM = 60;
const PEAK_BPM = 92;

/** Fright has to build to this before the heart pounds, then it's heard until it settles. */
const POUNDS_ABOVE = 0.6;
const SETTLES_BELOW = 0.12;
const MAX_FRIGHT = 1.2;
/** Seconds for a full fright to wear off. Standing still calms the player fastest; running keeps it going. */
const CALM_STILL = 22;
const CALM_WALKING = 32;
const CALM_RUNNING = 90;
/** How many times faster that is with dispatch on the line. */
const STEADIED = 2.5;

/** Being out of breath alone never gets past this share of a full fright. */
const EXERTION_SHARE = 0.3;
/** Seconds of running before it tells, and before it's at its worst. */
const WINDED_AFTER = 5.5;
const EXHAUSTED_AFTER = 12;
const RECOVER_STILL = 14;
const RECOVER_WALKING = 22;

/** Metres per second. Below this they're standing still, whatever keys are held. */
const MOVING = 0.5;
/** Metres per second. Walking is about 3, so a runner who stops drops below this almost at once. */
const RUNNING = 2;

/** Seconds of walking for a stop to count as one. */
const WALKED_A_WHILE = 1.5;

/** How fast fright gets into their hands and their voice, and how slowly it leaves them, per second. It outlasts the pounding. */
const SHAKEN_IN = 0.9;
const SHAKEN_OUT = 0.14;
/** How far being out of breath alone makes their hands shake. */
const WINDED_HANDS = 0.3;

/** Frightened, and not just out of breath. */
const SCARED = 0.4;

/** Below this fright the heart isn't heard at all. */
const AUDIBLE_ABOVE = 0.02;

/** The officer's pulse, driven by what they witness and how hard they've been running. */
export class Heart {
  /** Someone's on the line with them, which calms them faster. */
  steadied = false;
  /** Not heard, so that it isn't mistaken for one on the tape. */
  hushed = false;
  /** Called on every beat, heard or not. */
  onBeat = () => {};
  /** When they last came to a stop after walking a while. */
  stoppedAt = -Infinity;
  private movingFor = 0;
  private wasHeard = false;
  private fright = 0;
  private pounding = false;
  private shaken = 0;
  private lastBeat = -Infinity;
  private exertion = 0;
  private runFor = 0;
  private speed = 0;
  private last: Vector3;
  private nextBeat = 0;

  constructor(private world: World) {
    this.last = world.player.position.clone();
  }

  /** 0..1, where 1 is a full fright. */
  get intensity() {
    const fear = this.pounding ? Math.min(1, this.fright) : 0;
    // Being winded only shows once they stop.
    const winded = this.isRunning ? 0 : this.exertion * EXERTION_SHARE;
    return Math.max(fear, winded);
  }

  get isScared() {
    return this.intensity >= SCARED;
  }

  get bpm() {
    return RESTING_BPM + (PEAK_BPM - RESTING_BPM) * this.intensity;
  }

  /** Covering ground, not just holding Shift. */
  get isRunning() {
    return this.world.player.sprinting && this.speed > RUNNING;
  }

  get isStill() {
    return this.speed < MOVING;
  }

  /** As a recording has it: the faintest can be made out, and so can fright they kept down. */
  get pulse() {
    const fear = Math.max(this.intensity, Math.min(1, this.fright));
    return { bpm: RESTING_BPM + (PEAK_BPM - RESTING_BPM) * fear, strength: 0.6 + 0.4 * fear };
  }

  /** 0..1, how much of it shows: in their hands, and in how they talk. */
  get nerves() {
    return this.shaken;
  }

  /** How one of their hands is shaking just now, about -1..1 each way. A different `seed` for each. */
  tremor(seed: number) {
    const { time } = this.world.clock;
    return tremor(time, Math.max(this.shaken, WINDED_HANDS * this.exertion), time - this.lastBeat, seed);
  }

  frighten(amount: number) {
    this.fright = Math.min(MAX_FRIGHT, this.fright + amount);
  }

  update(dt: number) {
    this.updateSpeed(dt);
    const still = this.isStill;

    const calm = this.isRunning ? CALM_RUNNING : still ? CALM_STILL : CALM_WALKING;
    this.fright = Math.max(0, this.fright - (dt * (this.steadied ? STEADIED : 1)) / calm);
    if (this.fright >= POUNDS_ABOVE) this.pounding = true;
    else if (this.fright < SETTLES_BELOW) this.pounding = false;

    const fright = Math.min(1, this.fright);
    this.shaken += (fright - this.shaken) * (1 - Math.exp(-dt * (fright > this.shaken ? SHAKEN_IN : SHAKEN_OUT)));

    if (this.isRunning) {
      this.runFor = Math.min(EXHAUSTED_AFTER, this.runFor + dt);
      if (this.runFor > WINDED_AFTER) {
        const tired = (this.runFor - WINDED_AFTER) / (EXHAUSTED_AFTER - WINDED_AFTER);
        this.exertion = Math.max(this.exertion, 0.5 + 0.5 * tired);
      }
    } else {
      // Winds down rather than resetting, so a brief stop doesn't count as a rest.
      this.runFor = Math.max(0, this.runFor - dt);
      this.exertion = Math.max(0, this.exertion - dt / (still ? RECOVER_STILL : RECOVER_WALKING));
    }

    const { clock, audio } = this.world;
    const isHeard = !this.hushed && this.intensity > AUDIBLE_ABOVE;
    // The first that can be heard comes at once.
    if (isHeard && !this.wasHeard) this.nextBeat = clock.time;
    this.wasHeard = isHeard;
    if (clock.time >= this.nextBeat) {
      // The faintest beat stays as it was and the pounding one is 15% quieter, scaling smoothly between.
      const intensity = this.intensity;
      if (isHeard) audio.heartbeat(intensity * (1 - (0.15 * (intensity - AUDIBLE_ABOVE)) / (1 - AUDIBLE_ABOVE)));
      this.lastBeat = clock.time;
      this.nextBeat = clock.time + 60 / this.bpm;
      this.onBeat();
    }
  }

  private updateSpeed(dt: number) {
    const p = this.world.player.position;
    const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt;
    this.last.copyFrom(p);
    // Smoothed, so turning around or brushing a wall doesn't read as stopping.
    this.speed += (moved - this.speed) * (1 - Math.exp(-4 * dt));
    if (this.isStill && this.movingFor > WALKED_A_WHILE) this.stoppedAt = this.world.clock.time;
    this.movingFor = this.isStill ? 0 : this.movingFor + dt;
  }
}
