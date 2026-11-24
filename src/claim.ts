import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** What has dispatch taking the ghost for the player. 1 is enough for it to leave in their place. */
const ADDS = {
  /** Each call of tonight's that nobody has taken back, and each line earlier visits left. */
  standing: 0.22,
  carried: 0.04,
  /** Knowing the player's heart, all of it. */
  heart: 0.4,
  /** Each time the player took back their own words, or couldn't prove it was them. */
  mistaken: 0.12,
  unproven: 0.06,
  stage: 0.1,
  /** Each time it answered for them while their radio was off, and each second that was. */
  answered: 0.07,
  silent: 0.0009,
};
const MOST_ANSWERED = 6;
const MOST_SILENT = 0.25;
/** Answers that count for as much as a call left standing. */
const ANSWERS_AS_CALL = 2;
const MOST_CARRIED = 3;
const MOST_UNPROVEN = 3;
/** What catching a call takes off, on top of its no longer standing. */
const CAUGHT = 0.1;
/** What it's worth to have proven themselves, and to have beaten it at this, and how fast that's forgotten, per second. */
const PROVEN = 0.15;
const BEATEN = 0.5;
const FORGETS = 0.002;
/** However much they're believed otherwise. */
const FEWEST_STANDING = 2;
const LEAST_HEART = 0.3;
/** Above this dispatch lets it show. */
export const WAVERS_ABOVE = 0.5;

/** Seconds to contest it, and how many more while the player is in the middle of that. */
const WINDOW = 60;
const GRACE = 25;
const OPENS_IN = 1.5;
/** Inside and outside of the front door. */
const INSIDE = new Vector3(0, 0, 0.7);
const OUTSIDE = new Vector3(0, 0, -3);
const WORKED_UP = 0.2;

/**
 * Which of them dispatch takes for the player. It comes of what the player lets stand and what they let it hear, and once
 * the ghost has enough, it signs off as them and walks out. They can still prove who they are, or get out first.
 */
export class Claim {
  /** "said": signing off. "open": on its way out. "door": the door is open for it. "taken": it's gone, as them. */
  state: "said" | "open" | "door" | "taken" | null = null;
  onTaken = () => {};
  private unproven = 0;
  private answered = 0;
  private silent = 0;
  private trust = 0;
  private until = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  get standing() {
    return this.world.testimony.calls.length - this.world.log.caught.length;
  }

  get level() {
    const { log, statement, testimony, hold } = this.world;
    const against = ADDS.standing * this.standing + ADDS.carried * Math.min(MOST_CARRIED, statement.standing.length) + ADDS.heart * testimony.heartKnown;
    const own = ADDS.mistaken * log.mistakes + ADDS.unproven * this.unproven + ADDS.stage * hold.stage;
    const silence = ADDS.answered * this.answered + Math.min(MOST_SILENT, ADDS.silent * this.silent);
    return Math.max(0, against + own + silence - CAUGHT * log.caught.length - this.trust);
  }

  /** It could pass for them now. */
  get isReady() {
    const passed = this.standing + Math.floor(this.answered / ANSWERS_AS_CALL);
    return this.state === null && this.level >= 1 && passed >= FEWEST_STANDING && this.world.testimony.heartKnown >= LEAST_HEART;
  }

  /** It's leaving in their place, and they can still do something about it. */
  get isOpen() {
    return this.state === "said" || this.state === "open" || this.state === "door";
  }

  /** It signs off, and goes for the front door. */
  begin() {
    this.state = "said";
    this.ghost.goOut([INSIDE]);
    this.world.walkie.signOffAsThem(() => {
      if (this.state !== "said") return;
      this.state = "open";
      this.until = this.world.clock.time + WINDOW;
    });
  }

  /** Dispatch has heard that it's them. False when it's too late. */
  beat() {
    if (!this.isOpen) return false;
    this.trust = BEATEN;
    this.stop();
    this.ghost.agitation = Math.min(1, this.ghost.agitation + WORKED_UP);
    return true;
  }

  /** Dispatch took its word for how they are, with their radio off. */
  answeredForThem() {
    this.answered = Math.min(MOST_ANSWERED, this.answered + 1);
  }

  wentSilent(dt: number) {
    this.silent += dt;
  }

  /** It's them, so none of what was said meanwhile was. */
  disowned() {
    this.answered = this.silent = 0;
  }

  proven() {
    this.trust = Math.max(this.trust, PROVEN);
  }

  failed() {
    this.unproven = Math.min(MOST_UNPROVEN, this.unproven + 1);
  }

  /** They got out themselves, or it was beaten. */
  stop() {
    this.state = null;
    this.ghost.stayIn();
  }

  update(dt: number) {
    const { clock, frontDoor, player, walkie } = this.world;
    this.trust = Math.max(0, this.trust - FORGETS * dt);
    if (this.state === "open") {
      const { time } = clock;
      if (time < this.until || (walkie.isBusy && time < this.until + GRACE)) return;
      if (frontDoor.isOpen || frontDoor.isMoving) return;
      this.state = "door";
      // Open for a while, so that they might still run for it.
      frontDoor.letOut();
      this.until = time + OPENS_IN;
      this.ghost.goOut([INSIDE, OUTSIDE]);
    } else if (this.state === "door" && clock.time > this.until && !frontDoor.isOpen && !frontDoor.isMoving) {
      if (!this.world.isIndoors(player.position)) return this.stop();
      this.state = "taken";
      this.ghost.holdingExitUntil = Infinity;
      this.onTaken();
    }
  }
}
