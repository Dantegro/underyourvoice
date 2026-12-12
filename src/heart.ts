import { Vector3 } from "./babylon";
import { tremor } from "./nerves";
import type { World } from "./world";

const RESTING_BPM = 60;
const PEAK_BPM = 92;

/** Fright has to build to this before the heart is heard, and then it's heard until it settles. */
const HEARD_ABOVE = 0.3;
const SETTLES_BELOW = 0.06;
const MAX_FRIGHT = 1.2;
/** How much of a scare the pulse skips to at once, and how fast it climbs the rest of the way, per second. */
const CAUGHT = 0.25;
const CLIMBS = 0.13;
/** Seconds a full fright stays with them before it starts to wear off, less for a smaller one. */
const LINGERS = 6;
/** Seconds for a full fright to wear off. Standing still calms the player fastest; running keeps it going. */
const CALM_STILL = 30;
const CALM_WALKING = 44;
const CALM_RUNNING = 110;
/** How many times faster that is with dispatch on the line. */
const STEADIED = 2.5;
/** How many times faster that is in pitch dark, and under a lamp. A flashlight is in between: it leaves everything behind them. */
const IN_DARK = 0.45;
const IN_LIGHT = 1.55;
const FLASHLIGHT = 0.5;
const OUTDOORS = 0.6;
/** In pitch dark what fright they have never gets below this, unless somebody's on the line. */
const DARK_KEEPS = 0.18;
/** How soon the dark gets to them, and how slowly they come to trust a light, per second. */
const DARKENS = 1.6;
const BRIGHTENS = 0.3;
/** Frightened already, a scare adds up to this much less. */
const NUMBED = 0.45;
/** How much worse something is right after something else, how big that has to be to count in full, and seconds for it to pass. */
const ON_EDGE = 0.6;
const WHOLE_SCARE = 0.3;
const ON_EDGE_FOR = 9;

/** Metres within which something sudden makes them jump, and the share of that left with a wall in between. */
const JUMPS_WITHIN = 7;
const THROUGH_WALL = 0.3;
/** Out of their room and sight, how much less something counts, and from how far off. */
const LESS_FAR_OFF = 0.5;
const FAR_OFF = 12;
/** How much more when they watched it happen. */
const WATCHED = 1.2;
/** Each time the same sort of thing happens again it counts this much less, down to the least share of it. Something new counts in full. */
const USED_TO = 0.8;
const LEAST_USED_TO = 0.5;
/** Seconds for one time of it to be forgotten, so that what hasn't happened in a while takes them by surprise again. */
const FORGETS = 90;
/** How much slower fright wears off for each stage the house has hold of them. Never getting used to the place itself. */
const WEARS = 0.15;

/** Being out of breath alone never gets past this share of a full fright. */
const EXERTION_SHARE = 0.3;
/** Seconds of running before it tells, and before it's at its worst. */
const WINDED_AFTER = 5.5;
const EXHAUSTED_AFTER = 12;
const RECOVER_STILL = 14;
const RECOVER_WALKING = 22;
/** Out of breath, and no longer running, how much slower fright wears off. */
const WINDED_SLOWS = 2;

/** Metres per second. Below this they're standing still, whatever keys are held. */
const MOVING = 0.5;
/** Metres per second. Walking is about 3, so a runner who stops drops below this almost at once. */
const RUNNING = 2;

/** Seconds of walking for a stop to count as one. */
const WALKED_A_WHILE = 1.5;

/** How fast fright gets into their hands and their voice, and how slowly it leaves them, per second. It outlasts the pounding. */
const SHAKEN_IN = 0.9;
const SHAKEN_OUT = 0.1;
/** How far being out of breath alone makes their hands shake. */
const WINDED_HANDS = 0.3;

/** Frightened, and not just out of breath. */
const SCARED = 0.5;

/** Below this fright the heart isn't heard at all. */
const AUDIBLE_ABOVE = 0.02;
/** Seconds a thump shows for, and from the first of a beat to the second. */
const THUMP_SHOWS = 0.09;
const SECOND_AFTER = 0.22;
/**
 * Breathing slow on purpose (2026-12-08): how many times faster fright wears off, and the most with dispatch on the line as
 * well. Until this, a frightened heart was only ever waited out. In the dark it never got below a floor without somebody on
 * the line; breathed down, it does.
 */
const BREATHED = 2.2;
const MOST_SOONER = 3.6;
/** The faint beats are louder than their share, so that it's heard settling, and the hardest are held back by this much. */
const FAINT_CARRIES = 0.8;
const HELD_BACK = 0.15;

/** The officer's pulse, driven by what they witness and how hard they've been running. */
export class Heart {
  /** Someone's on the line with them, which calms them faster. */
  steadied = false;
  /** Not heard, so that it isn't mistaken for one on the tape. */
  hushed = false;
  /** Called on every beat, heard or not. */
  onBeat = () => {};
  /** Called on every fright with what it added, how frightened they are now, and where it was if `startle` said. */
  onFright: (scare: number, fright: number, from: Vector3 | null) => void = () => {};
  /** Where the fright being given came from, while `startle` gives it. */
  private from: Vector3 | null = null;
  /** When they last came to a stop after walking a while. */
  stoppedAt = -Infinity;
  private movingFor = 0;
  private wasHeard = false;
  /** How frightened they are, and how far their pulse has got toward it. */
  private fright = 0;
  private felt = 0;
  private isPounding = false;
  private lingersUntil = 0;
  private trusted = FLASHLIGHT;
  /** 0..1, how much has only just happened to them. */
  private onEdge = 0;
  private shaken = 0;
  private lastBeat = -Infinity;
  /** Seconds since it last beat, for a hand that's against it (`grip.ts`). */
  get sinceBeat() {
    return this.world.clock.time - this.lastBeat;
  }
  private exertion = 0;
  private runFor = 0;
  private speed = 0;
  private nextBeat = 0;
  /** How many times each sort of thing has startled them. */
  private readonly startledBy = new Map<string, { times: number; at: number }>();

  constructor(private world: World) {}

  /** 0..1, where 1 is a full fright. */
  get intensity() {
    const fear = this.isPounding ? this.felt : 0;
    // Being winded only shows once they stop.
    const winded = this.isRunning ? 0 : this.exertion * EXERTION_SHARE;
    return Math.max(fear, winded, this.world.player.hiding?.strain ?? 0);
  }

  get isScared() {
    return this.intensity >= SCARED;
  }

  /** Something has their heart going, not running about: a fright, and not being winded. */
  get isStartled() {
    return this.isPounding && this.felt > 0.15;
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
    const fear = Math.max(this.intensity, this.felt);
    return { bpm: RESTING_BPM + (PEAK_BPM - RESTING_BPM) * fear, strength: 0.6 + 0.4 * fear };
  }

  /** 0..1, how much of it shows: in their hands, and in how they talk. */
  get nerves() {
    return this.shaken;
  }

  /** This moment is one of the two thumps of a beat: for what shows it (the radio's light, `handset.ts`). */
  get isThumping() {
    const since = this.world.clock.time - this.lastBeat;
    return since < THUMP_SHOWS || (since > SECOND_AFTER && since < SECOND_AFTER + THUMP_SHOWS);
  }

  /** 0..1, how much light they have to feel safe in: 0 is pitch dark, and 1 a steady lamp. Late, as they are in trusting it. */
  get light() {
    return this.trusted;
  }

  /** How one of their hands is shaking just now, about -1..1 each way. A different `seed` for each. */
  tremor(seed: number) {
    const { time } = this.world.clock;
    return tremor(time, Math.max(this.shaken, WINDED_HANDS * this.exertion), time - this.lastBeat, seed);
  }

  /** Worse soon after something else, and less the more frightened they already are. */
  frighten(amount: number) {
    const scare = amount * (1 + ON_EDGE * this.onEdge) * (1 - NUMBED * Math.min(1, this.fright));
    this.fright = Math.min(MAX_FRIGHT, this.fright + scare);
    this.felt = Math.min(1, this.felt + CAUGHT * scare);
    this.onEdge = Math.max(this.onEdge, Math.min(1, amount / WHOLE_SCARE));
    this.lingersUntil = Math.max(this.lingersUntil, this.world.clock.time + LINGERS * Math.min(1, amount));
    this.onFright(scare, this.fright, this.from);
  }

  /** Nothing to be afraid of any more. */
  settle() {
    this.fright = this.felt = this.onEdge = 0;
  }

  /**
   * Something happened in the house, and they noticed. `jolt` is how much they'd jump with it right in front of them. Given its
   * `kind`, the same sort of thing again counts for less: what wears them down is what they haven't had yet.
   */
  startle(amount: number, at: Vector3, jolt: number, watched: boolean, kind?: string) {
    const { player } = this.world;
    const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
    const isHere = watched || (this.world.isIndoors(player.position) && this.world.roomAt(at) === player.room) || player.hasLineOfSight(at);
    const near = Math.max(0, 1 - distance / JUMPS_WITHIN) * (isHere ? 1 : THROUGH_WALL);
    const carried = isHere ? 1 : 1 - LESS_FAR_OFF * Math.min(1, distance / FAR_OFF);
    const now = this.world.clock.time;
    const last = kind ? this.startledBy.get(kind) : undefined;
    const times = last ? Math.max(0, last.times - (now - last.at) / FORGETS) : 0;
    if (kind) this.startledBy.set(kind, { times: times + 1, at: now });
    const usedTo = Math.max(LEAST_USED_TO, USED_TO ** times);
    this.from = at;
    this.frighten((amount * carried + jolt * near) * (watched ? WATCHED : 1) * usedTo);
    this.from = null;
  }

  update(dt: number) {
    this.updateSpeed(dt);
    const still = this.isStill;

    const worn = 1 + WEARS * this.world.hold.stage;
    const calm = (this.isRunning ? CALM_RUNNING : (still ? CALM_STILL : CALM_WALKING) * (1 + WINDED_SLOWS * this.exertion)) * worn;
    this.updateLight(dt);
    if (this.steadied || this.world.clock.time >= this.lingersUntil) {
      const breathing = this.world.player.isSteadying && !this.isRunning;
      const sooner = (IN_DARK + (IN_LIGHT - IN_DARK) * this.trusted) * Math.min(MOST_SOONER, (this.steadied ? STEADIED : 1) * (breathing ? BREATHED : 1));
      const kept = this.steadied || breathing ? 0 : DARK_KEEPS * Math.max(0, 1 - this.trusted / FLASHLIGHT);
      this.fright = Math.max(Math.min(this.fright, kept), this.fright - (dt * sooner) / calm);
    }
    this.onEdge *= Math.exp(-dt / ON_EDGE_FOR);
    const fright = Math.min(1, this.fright);
    this.felt = Math.min(fright, this.felt + CLIMBS * dt);
    if (this.fright >= HEARD_ABOVE) this.isPounding = true;
    else if (this.fright < SETTLES_BELOW) this.isPounding = false;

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
      const { intensity } = this;
      if (isHeard) audio.heartbeat(intensity ** FAINT_CARRIES * (1 - HELD_BACK * intensity));
      this.lastBeat = clock.time;
      this.nextBeat = clock.time + 60 / this.bpm;
      this.onBeat();
    }
  }

  /** A light that fails takes the comfort with it at once, and coming back, has to earn it again. */
  private updateLight(dt: number) {
    const { player } = this.world;
    const lamp = this.world.isIndoors(player.position) ? player.room.shining : OUTDOORS;
    const flashlight = player.flashlightOn ? FLASHLIGHT * Math.min(1, player.flicker.level) : 0;
    const light = Math.max(lamp, flashlight);
    this.trusted += (light - this.trusted) * (1 - Math.exp(-dt * (light > this.trusted ? BRIGHTENS : DARKENS)));
  }

  private updateSpeed(dt: number) {
    // As the player has it, which leaves out being put somewhere else: hiding, or coming around in another room.
    const moved = this.world.player.pace.length();
    // Smoothed, so turning around or brushing a wall doesn't read as stopping.
    this.speed += (moved - this.speed) * (1 - Math.exp(-4 * dt));
    if (this.isStill && this.movingFor > WALKED_A_WHILE) this.stoppedAt = this.world.clock.time;
    this.movingFor = this.isStill ? 0 : this.movingFor + dt;
  }
}
