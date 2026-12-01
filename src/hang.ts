import { Vector3 } from "./babylon";
import { CHEST_UP, CROWN, HANDS_BELOW, HEAD_FORWARD, type Figure } from "./figure";
import { farOff, FAR_CAUGHT, type Glimpse, type Opening } from "./glimpse";
import { DOOR_HEIGHT, type Room } from "./house";
import type { World } from "./world";

const between = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Hanging by its legs from over a doorway, on the far side of the wall above it: head, shoulders and chest upside down in the
 * opening, and its arms hanging past its head with the hands lowest (2026-12-01). The one sighting that's nobody's account and
 * all a film's, kept because the wall over a door is the one place in a house nobody checks. What keeps it from being a gag:
 * it's the same dim shape as ever, nothing of it reaches or grabs, and it's gone upward before it can be studied.
 */

/** How far its crown comes below the top of the doorway: its face is then about where theirs is, the wrong way up. */
const HANGS = 0.62;
/** How far into its own room it hangs, so the wall over the door hides all of it until it comes down. */
const HANG_IN = 0.32;
/** How far the lowest of it, its hands, is kept above the top of the doorway while it waits. */
const KEPT_ABOVE = 0.22;
const NEAREST = 2.8;
/** Gone, if they come this near. */
const TOO_NEAR = 2.3;

/** Swaying: seconds to come down, to hang if nobody looks, to be looked at, and to be drawn back up. */
const LOWERS = [1.1, 1.6];
const HANGS_FOR = [4, 6.5];
const LOOKED_AT = [0.55, 0.9];
const DRAWN_UP = 0.22;
/**
 * It swings from where its legs are hooked, about 1.9 m over its head, so a full swing takes what a pendulum that long does.
 * Ten degrees either side as it comes down, settling to under three: more was a trapeze.
 */
const PERIOD = 2.7;
const SWINGS = 0.17;
const SETTLES_TO = 0.045;
const SETTLES_IN = 4;

/** Dropping: seconds it waits for them to come on, how near they have to be, the fall, the hang and the snatch back. */
const WAITS = 7;
const DROPS_WITHIN = [3.3, 4.4];
const AT_ONCE = [0.25, 0.7];
const FALLS = 0.14;
const DEAD_STILL = [0.55, 0.85];
const SNATCHED = 0.11;
/** How far past its length it falls before its legs take it up, in metres. */
const OVERSHOOT = 0.075;

export interface HangPlan {
  room: Room;
  /** Where its head will be, to look at. */
  out: Vector3;
  facing: Vector3;
  /** Under where it hangs. */
  at: Vector3;
  /** Where that leaves the ghost. */
  stands: Vector3;
}

/** Over an open doorway with a wall above it that hides what's waiting there, seen from the room on the other side. */
export function planHang(world: World, opening: Opening): HangPlan | null {
  const { player } = world;
  const { link, room, inward, along } = opening;
  if (Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z) < NEAREST) return null;
  const facing = inward.scale(-1);
  const at = link.point.add(inward.scale(HANG_IN)).addInPlace(along.scale(between(-0.1, 0.1) * link.width));
  at.y = 0;
  const head = (height: number) => at.add(facing.scale(HEAD_FORWARD)).addInPlaceFromFloats(0, height, 0);
  const out = head(DOOR_HEIGHT - HANGS + 0.13);
  // Seen where it will hang, and not where it waits.
  if (!player.hasLineOfSight(out) || player.hasLineOfSight(head(DOOR_HEIGHT + KEPT_ABOVE))) return null;
  return { room, out, facing, at, stands: link.point.add(inward.scale(1)) };
}

/**
 * Either it comes down slowly where they aren't looking and hangs there swinging until they are, or it waits over a doorway
 * they're walking at and falls into it in front of them, dead still, and is snatched back up.
 */
export class Hang implements Glimpse {
  readonly kind = "lintel" as const;
  readonly room: Room;
  seenFor = 0;
  private phase: "waiting" | "down" | "up" = "down";
  private age = 0;
  /** Seconds since it fell, or began to be drawn up. */
  private since = 0;
  private out = 0;
  private readonly hidden: number;
  private readonly shown: number;
  private leftAt = 0;
  private readonly lowers = between(LOWERS[0], LOWERS[1]);
  private readonly hangs = between(HANGS_FOR[0], HANGS_FOR[1]);
  private readonly lookedAt: number;
  private readonly still = between(DEAD_STILL[0], DEAD_STILL[1]);
  private readonly dropsWithin = between(DROPS_WITHIN[0], DROPS_WITHIN[1]);
  private readonly atOnce = between(AT_ONCE[0], AT_ONCE[1]);
  private readonly phaseAt = Math.random() * Math.PI * 2;
  private readonly crane = between(-0.3, 0.3);

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: HangPlan,
    readonly way: "sway" | "drop",
    /** As it falls into view. */
    private onDrop: () => void,
  ) {
    this.room = plan.room;
    this.shown = DOOR_HEIGHT - HANGS + CROWN;
    this.hidden = DOOR_HEIGHT + KEPT_ABOVE + CROWN + HANDS_BELOW;
    this.lookedAt = between(LOOKED_AT[0], LOOKED_AT[1]) * (1 + FAR_CAUGHT * farOff(world, plan.out));
    if (way === "drop") this.phase = "waiting";
    figure.face(plan.facing);
    figure.root.position.set(plan.at.x, this.hidden, plan.at.z);
    // Falling, it's more solid: there's a quarter of a second to see it in.
    figure.show({ tail: CHEST_UP, firm: way === "drop" ? 0.35 : 0 });
    figure.dangle(0, 0);
    this.pose(0);
  }

  /** Where it will be, while it waits: that's where to look. */
  get head() {
    return this.isWaiting ? this.plan.out : this.figure.head;
  }

  get isWaiting() {
    return this.phase === "waiting";
  }

  /** The wrong way up, and `swing` radians off hanging straight. Falling, it looks right at them. */
  private pose(swing: number) {
    if (this.way === "drop") this.figure.pose(Math.PI + swing, 0, 0, 0.12);
    else this.figure.pose(Math.PI + swing, this.crane);
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    if (looking && !this.isWaiting) this.seenFor += dt;
    const { player } = this.world;
    const distance = Math.hypot(player.position.x - this.plan.at.x, player.position.z - this.plan.at.z);
    if (this.phase === "waiting") return this.wait(distance);
    this.since += dt;
    if (this.phase === "up") return this.goUp();
    if (this.way === "drop") {
      this.fall();
      if (this.since > FALLS + this.still || distance < TOO_NEAR) this.leave();
      return true;
    }
    // It doesn't come any lower while it's being looked at, but it goes on swinging: that's what's wrong with it.
    if (!looking) this.out = Math.min(1, this.out + dt / this.lowers);
    const eased = this.out * this.out * (3 - 2 * this.out);
    const { position } = this.figure.root;
    const y = this.hidden + (this.shown - this.hidden) * eased;
    if (position.y !== y) position.y = y;
    const swing = (at: number) => (SETTLES_TO + (SWINGS - SETTLES_TO) * Math.exp(-at / SETTLES_IN)) * Math.sin((at / PERIOD) * Math.PI * 2 + this.phaseAt) * eased;
    this.pose(swing(this.age));
    // Its arms follow a little late, and not together.
    this.figure.dangle(0.6 * swing(this.age - 0.3), 0.75 * swing(this.age - 0.42));
    if (this.seenFor > this.lookedAt || this.age > this.lowers + this.hangs || distance < TOO_NEAR) this.leave();
    return true;
  }

  /** Over the doorway, unseen, until they're coming at it and near enough, or aren't coming after all. */
  private wait(distance: number) {
    const { player } = this.world;
    const isComing = player.isFacing(this.plan.out, 0.86) && player.hasLineOfSight(this.plan.out);
    if (this.age > WAITS || distance < TOO_NEAR + 0.3) {
      this.end();
      return false;
    }
    if (!isComing || this.age < this.atOnce) return true;
    // Walking at it, it waits for them to be near. Stood looking, there's nothing to wait for.
    if (distance > this.dropsWithin && !this.world.heart.isStill && this.age < WAITS - 1) return true;
    this.phase = "down";
    this.since = 0;
    this.onDrop();
    return true;
  }

  /** All its length at once, a little past it, and back: then nothing of it moves. */
  private fall() {
    const { position } = this.figure.root;
    const t = this.since / FALLS;
    if (t < 1) {
      const y = this.hidden + (this.shown - this.hidden) * t * t;
      if (position.y !== y) position.y = y;
      return;
    }
    const after = this.since - FALLS;
    const spring = Math.exp(-8 * after);
    const y = this.shown - OVERSHOOT * spring * Math.cos(21 * after);
    if (spring < 0.02) {
      if (position.y !== this.shown) position.y = this.shown;
      return;
    }
    position.y = y;
    const arms = 0.22 * spring * Math.sin(13 * after);
    this.figure.dangle(arms, -0.7 * arms);
  }

  private leave() {
    this.phase = "up";
    this.since = 0;
    this.leftAt = this.figure.root.position.y;
  }

  private goUp() {
    const t = Math.min(1, this.since / (this.way === "drop" ? SNATCHED : DRAWN_UP));
    const y = this.leftAt + (this.hidden - this.leftAt) * t * t;
    if (this.figure.root.position.y !== y) this.figure.root.position.y = y;
    if (t < 1) return true;
    this.end();
    return false;
  }

  private end() {
    this.figure.hide();
  }
}
