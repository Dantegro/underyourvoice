import { Vector3 } from "./babylon";
import { canBeLeftAs } from "./endings";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** What has dispatch taking the ghost for the player. 1 is enough for it to leave in their place. */
const ADDS = {
  /** Each call of tonight's that nobody has taken back, and each line earlier visits left. */
  standing: 0.34,
  carried: 0.05,
  /** Each time it answered for them while their radio was off, and each second that was. */
  answered: 0.08,
  silent: 0.0009,
};
const MOST_ANSWERED = 6;
/** Seconds the signing off may take before it's taken as done, whatever the radio says. */
const SAID_FOR = 25;
const MOST_SILENT = 0.2;
/** Seconds hidden that silence costs nothing, what it counts for after that, and after how long an answer counts for more. */
const HIDDEN_FREE = 20;
const HIDDEN_LONG = 2.5;
const HIDDEN_ANSWERED = 40;
/** Answers that count for as much as a call left standing. */
const ANSWERS_AS_CALL = 2;
const MOST_CARRIED = 3;
/** What catching a call takes off, on top of its no longer standing. */
const CAUGHT = 0.1;
/** What it's worth to have proven themselves, and to have beaten it at this, and how fast that's forgotten, per second. */
const PROVEN = 0.3;
const BEATEN = 0.6;
const FORGETS = 0.002;
/** However much they're believed otherwise. */
const FEWEST_STANDING = 2;
/** Above this dispatch lets it show. */
export const WAVERS_ABOVE = 0.5;

/**
 * Seconds to contest it, and how many more while the player is in the middle of that. 30 is two tries at a heart check. It was
 * 60, and with the grace and the signing off a player who did nothing waited up to two minutes for it to go (2026-12-01).
 */
const WINDOW = 30;
const GRACE = 25;
const OPENS_IN = 1.5;
/** Inside and outside of the front door, by how far in from it: across, it's where the door is (the garage's isn't in the middle). */
const INSIDE = 0.7;
const OUTSIDE = -3;
const WORKED_UP = 0.2;

/**
 * Which of them dispatch takes for the player. It comes of what's been said in their name and how long they've been silent, and
 * once that's enough, the ghost signs off as them and walks out. They can still prove who they are, or get out first.
 */
export class Claim {
  /** "said": signing off. "open": on its way out. "door": the door is open for it. "taken": it's gone, as them. */
  state: "said" | "open" | "door" | "taken" | null = null;
  onTaken = () => {};

  private byDoor(z: number) {
    return new Vector3(this.world.frontDoor.center.x, 0, z);
  }
  private answered = 0;
  private silent = 0;
  private trust = 0;
  private until = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** For a visit left in the middle (`kept.ts`). */
  keep() {
    return { answered: this.answered, silent: this.silent, trust: this.trust };
  }

  restore(kept: ReturnType<Claim["keep"]>) {
    Object.assign(this, kept);
  }

  get standing() {
    // One they'd caught and lost again isn't counted: found twice, that alone had it leaving as them in four visits of twelve
    // (pacing, 2026-12-08). It has dispatch's ear by what got past them, not by what it took back.
    return this.world.testimony.calls.length - this.world.log.caught.length - this.world.log.putBacks;
  }

  get level() {
    const { log, reading, statement } = this.world;
    // There's nobody else left for it to be.
    if (reading.isDone) return 0;
    const said = ADDS.standing * this.standing + ADDS.carried * Math.min(MOST_CARRIED, statement.standing.length);
    const silence = ADDS.answered * this.answered + Math.min(MOST_SILENT, ADDS.silent * this.silent);
    return Math.max(0, said + silence - CAUGHT * log.caught.length - this.trust);
  }

  /** It could pass for them now. */
  get isReady() {
    const passed = this.standing + Math.floor(this.answered / ANSWERS_AS_CALL);
    // Not until the third visit (`canBeLeftAs`): being signed off as is learned once the log and the child are.
    return canBeLeftAs && this.state === null && this.level >= 1 && passed >= FEWEST_STANDING && this.world.walkie.wouldBelieve;
  }

  /** It's leaving in their place, and they can still do something about it. */
  get isOpen() {
    return this.state === "said" || this.state === "open" || this.state === "door";
  }

  /** It signs off, and goes for the front door. */
  begin() {
    this.state = "said";
    // Should anything on the radio cut in over the signing off, its end never comes: it's open by then anyway.
    this.until = this.world.clock.time + SAID_FOR;
    this.ghost.goOut([this.byDoor(INSIDE)]);
    // It's leaving as them: whatever comes of it, the house has them now (`hold.ts`).
    this.world.hold.bringOn();
    this.world.walkie.signOffAsThem(() => this.open());
  }

  private open() {
    if (this.state !== "said") return;
    this.state = "open";
    this.until = this.world.clock.time + WINDOW;
  }

  /** Dispatch has heard that it's them. False when it's too late. */
  beat() {
    if (!this.isOpen) return false;
    this.trust = BEATEN;
    this.stop();
    this.ghost.agitation = Math.min(1, this.ghost.agitation + WORKED_UP);
    return true;
  }

  /** It has been let off with its try at leaving: they're to see that coming, and there's nothing for it to wait for. */
  beginNow() {
    if (this.state !== null || !canBeLeftAs) return false;
    this.begin();
    return true;
  }

  /** Dispatch took its word for how they are, with their radio off. */
  answeredForThem() {
    const { hiding } = this.world.player;
    this.answered = Math.min(MOST_ANSWERED, this.answered + (hiding && hiding.age > HIDDEN_ANSWERED ? 1.5 : 1));
    this.world.taken.answered();
  }

  /**
   * Silent with the radio off. Hidden, the first of it is free, so that a quick look from cover costs nothing, and after that it
   * counts for more than being silent anywhere else: it's how the 12 before lost it (2026-11-29).
   */
  wentSilent(dt: number) {
    const { hiding } = this.world.player;
    this.silent += dt * (!hiding ? 1 : hiding.age < HIDDEN_FREE ? 0 : HIDDEN_LONG);
  }

  /** It's them, so none of what was said meanwhile was. */
  disowned() {
    this.answered = this.silent = 0;
  }

  proven() {
    this.trust = Math.max(this.trust, PROVEN);
  }

  /** They got out themselves, or it was beaten. */
  stop() {
    this.state = null;
    this.ghost.stayIn();
  }

  update(dt: number) {
    const { clock, frontDoor, player, walkie } = this.world;
    this.trust = Math.max(0, this.trust - FORGETS * dt);
    if (this.state === "said" && clock.time > this.until && !walkie.isBusy) this.open();
    if (this.state === "open") {
      const { time } = clock;
      if (time < this.until || (walkie.isBusy && time < this.until + GRACE)) return;
      if (frontDoor.isOpen || frontDoor.isMoving) return;
      this.state = "door";
      // Open for a while, so that they might still run for it.
      frontDoor.letOut();
      this.until = time + OPENS_IN;
      this.ghost.goOut([this.byDoor(INSIDE), this.byDoor(OUTSIDE)]);
    } else if (this.state === "door" && clock.time > this.until && !frontDoor.isOpen && !frontDoor.isMoving) {
      if (!this.world.isIndoors(player.position)) return this.stop();
      this.state = "taken";
      this.ghost.holdingExitUntil = Infinity;
      this.onTaken();
    }
  }
}
