import { Vector3 } from "./babylon";
import { CHEST_UP, CROWN, HEAD_FORWARD, type Figure } from "./figure";
import { farOff, FAR_CAUGHT, type Glimpse, type Opening } from "./glimpse";
import { DOOR_HEIGHT, type Room } from "./house";
import type { World } from "./world";

const between = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Hanging by its legs from over a doorway, on the far side of the wall above it: head, shoulders and chest upside down in the
 * opening (2026-12-01). The one sighting that's nobody's account and all a film's, kept because the wall over a door is the one
 * place in a house nobody checks. What keeps it from being a gag: it's the same dim shape as ever, nothing of it reaches or grabs,
 * and it's gone upward before it can be studied. Its arms hung past its head until 2026-12-07, two thin ones under a thick body,
 * swinging like a pendulum: a monkey in a doorframe. Now they stay against its sides, and it turns slowly as a hanged thing does.
 */

/** How far its crown comes below the top of the doorway: its face is then about where theirs is, the wrong way up. */
const HANGS = 0.62;
/** How far into its own room it hangs, so the wall over the door hides all of it until it comes down. */
const HANG_IN = 0.32;
/** How far the lowest of it, its crown, is kept above the top of the doorway while it waits. */
const KEPT_ABOVE = 0.22;
const NEAREST = 2.8;
/**
 * Metres off, at most, for it to come down where they can see it: from the end of a hall it fell, black into a black
 * doorway, and the sting went off for nothing anybody saw.
 */
const SEEN_WITHIN = 6;
/** How much of the beam has to reach it, in a dark room, for it to come down: a beam that's on and pointed isn't enough. */
const LIT_ENOUGH = 0.3;
/** Gone, if they come this near. */
const TOO_NEAR = 2.3;

/** Swaying: seconds to come down, to hang if nobody looks, to be looked at, and to be drawn back up. */
const LOWERS = [1.1, 1.6];
const HANGS_FOR = [4, 6.5];
const LOOKED_AT = [0.55, 0.9];
const DRAWN_UP = 0.22;
/**
 * It turns where it hangs, as anything on a rope does, past facing them and back, slower each time (2026-12-07): it comes down
 * turned partly away, so the face comes round to them by itself. Radians it starts off, seconds a turn there and back, and the
 * seconds it takes to lose most of it. Never quite still: a little of it goes on. Swinging to and fro instead was a trapeze, or a
 * monkey.
 */
const TURNED_AWAY = [0.9, 1.5];
const TURN_PERIOD = [5.5, 7];
const SETTLES_IN = 5;
const STILL_TURNS = 0.06;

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
  const off = Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z);
  if (off < NEAREST || off > SEEN_WITHIN) return null;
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
  private readonly turnedAway = (Math.random() < 0.5 ? 1 : -1) * between(TURNED_AWAY[0], TURNED_AWAY[1]);
  private readonly turnPeriod = between(TURN_PERIOD[0], TURN_PERIOD[1]);
  private readonly crane = between(-0.3, 0.3);
  /** Facing them square, as a heading. */
  private readonly yaw: number;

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
    this.hidden = DOOR_HEIGHT + KEPT_ABOVE + CROWN;
    this.lookedAt = between(LOOKED_AT[0], LOOKED_AT[1]) * (1 + FAR_CAUGHT * farOff(world, plan.out));
    this.yaw = Math.atan2(plan.facing.x, plan.facing.z);
    if (way === "drop") this.phase = "waiting";
    figure.face(plan.facing);
    figure.root.position.set(plan.at.x, this.hidden, plan.at.z);
    // Falling, it's more solid: there's a quarter of a second to see it in.
    figure.show({ tail: CHEST_UP, firm: way === "drop" ? 0.35 : 0 });
    // The wrong way up. Falling, it looks right at them.
    if (way === "drop") figure.pose(Math.PI, 0, 0, 0.12);
    else figure.pose(Math.PI, this.crane);
  }

  /** Where it will be, while it waits: that's where to look. */
  get head() {
    return this.isWaiting ? this.plan.out : this.figure.head;
  }

  get isWaiting() {
    return this.phase === "waiting";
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
    // It doesn't come any lower while it's being looked at, but it goes on turning: that's what's wrong with it.
    if (!looking) this.out = Math.min(1, this.out + dt / this.lowers);
    const eased = this.out * this.out * (3 - 2 * this.out);
    const { position, rotation } = this.figure.root;
    const y = this.hidden + (this.shown - this.hidden) * eased;
    if (position.y !== y) position.y = y;
    const left = Math.max(STILL_TURNS, Math.exp(-this.age / SETTLES_IN));
    const yaw = this.yaw + this.turnedAway * left * Math.cos((this.age / this.turnPeriod) * Math.PI * 2);
    if (rotation.y !== yaw) rotation.y = yaw;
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
    // Too far, or nothing to see it by, and it goes on waiting: coming down then would be for nobody.
    const isLit = this.plan.room.lit || (player.flashlightOn && player.flicker.level > 0 && player.beamReaching(this.plan.out) >= LIT_ENOUGH);
    if (distance > SEEN_WITHIN || !isLit) return true;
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
