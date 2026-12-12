import { firstMet } from "./acoustics";
import { Ray, Vector3 } from "./babylon";
import { TALLER } from "./bend";
import { rightOf } from "./emerge";
import { ALL, AT_WINDOW_GIRTH, AT_WINDOW_STATURE, CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import type { Room, WindowSpec } from "./house";
import { shuffled } from "./vary";
import type { HouseWindow } from "./window";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How near the ghost has to be to a window it opened, to get around to the outside of it. */
const IN_REACH = 9;

/** How near the player can be to a drawn curtain when it steps up behind, and cosine of how squarely they face it. */
const BEHIND_WITHIN = [0.7, 4.5];
const BEHIND_FACING = 0.6;
/** From the middle of the wall to where it stands: as close up as it can be. */
const BEHIND_OUT = 0.42;
/** How far from the middle of the window, clear of the bunched curtain and the bar. */
const BEHIND_ASIDE = [0.08, 0.16];
/** Its eyes, above its feet, at a stature of 1. */
const EYES = 1.646 * TALLER;
/** How far up the opening they're put, so that there's no glass over its face. */
const EYES_UP = 0.68;
/** Half as wide as its head, and some. */
const HEAD_CLEAR = 0.12;
/** Small, how far over the sill its eyes come, in metres: a child's face, only just showing. */
const SMALL_OVER_SILL = [0.06, 0.16];
/** It only comes apart at the edges, or there'd be nothing to see against the night. */
const FIRM = 0.5;
/** Seconds it waits for the curtain to be pulled, and stands there once it has been. */
const WAITS = 12;
const STANDS_FOR = [0.5, 1.5];
/** Seconds more when they aren't looking at it. */
const UNSEEN_FOR = 1.5;
/** Seconds of dark as it goes. */
const GONE_DARK = 0.45;

/** How near the player can be when it walks past, and cosines of how squarely they face the window, and it them. */
const PASS_WITHIN = [1.2, 4.2];
const PASS_FACING = 0.85;
const PASS_SQUARE_ON = 0.35;
/** From the middle of the wall. */
const PASS_OUT = 0.65;
/** How far past the edge of the window it starts and ends, looked for in steps this long, and how wide it is itself. */
const PASS_BEYOND = [0.35, 2.3];
const PASS_STEP = 0.15;
const PASS_ROOM = 0.3;
/** It goes on a little, since they're coming nearer and see further round, and thins away as it does. */
const PASS_ON = 0.4;
const THINS = 0.3;
/**
 * Where nothing beyond the window hides the end of its way, it goes on as far as it can and thins out over this many metres of
 * that, most of a second: over the usual 0.3 it was gone in plain view between one step and the next.
 */
const THINS_IN_VIEW = 1.2;
/** Metres per second, and how unevenly. */
const PASS_SPEED = [1.38, 2.04];
const HITCH = 0.35;
const HITCHES = 1.9;
/** How often its head stays turned to them the whole way, and how far a neck goes. */
const STARES_CHANCE = 0.35;
const NECK = 1.35;

export interface BehindPlan {
  window: HouseWindow;
  at: Vector3;
  aside: number;
}

export interface PassPlan {
  window: HouseWindow;
  from: Vector3;
  to: Vector3;
  /** Metres at the end of its way over which it thins out. */
  thins: number;
}

/** Windows it opened and nobody has shut, in the room the player's in, that it could get to. */
function leftOpen(world: World, ghost: Vector3) {
  const { windows, player } = world;
  if (!world.isIndoors(player.position)) return [];
  return windows.filter((w) => w.openedByGhost && w.spec.room === player.room && Math.hypot(w.center.x - ghost.x, w.center.z - ghost.z) < IN_REACH);
}

/** Where its feet would be, out of sight, for its face to be in the gap under the raised sash. */
function standing({ x, z, sill, top, inward }: WindowSpec, out: number, aside: number) {
  const eyes = sill + ((top - sill) / 2) * EYES_UP;
  return new Vector3(x, eyes - EYES * AT_WINDOW_STATURE, z).subtractInPlace(inward.scale(out)).addInPlace(rightOf(inward).scale(aside));
}

const within = (distance: number, [min, max]: number[]) => distance > min && distance < max;

/** Behind the drawn curtain of a window it opened, with the player coming to it. */
export function planBehind(world: World, ghost: Vector3): BehindPlan | null {
  const { player } = world;
  const window = leftOpen(world, ghost).find(({ curtain }) => {
    if (curtain.isOpen || curtain.isMoving || !player.isFacing(curtain.center, BEHIND_FACING)) return false;
    return within(Vector3.Distance(player.position, curtain.center), BEHIND_WITHIN);
  });
  if (!window) return null;
  const aside = between(BEHIND_ASIDE);
  return { window, at: standing(window.spec, BEHIND_OUT, aside), aside };
}

/** It stands on the other side of a drawn curtain, and nothing of it shows until they pull it aside. Then it's right there. */
export class Behind implements Glimpse {
  readonly kind = "behind";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private shownFor = 0;
  private isShown = false;
  /** Until the curtain's pulled, there's nothing of it to see. */
  get shown() {
    return this.isShown;
  }
  private readonly standsFor = between(STANDS_FOR);

  constructor(
    private world: World,
    private figure: Figure,
    private plan: BehindPlan,
    /** Of its sting. */
    private volume: number,
  ) {
    this.room = plan.window.spec.room;
    // Something's in the way of the draft.
    plan.window.curtain.isStilled = true;
    figure.root.position.copyFrom(plan.at);
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    const { plan, world } = this;
    const { curtain, isOpen } = plan.window;
    this.age += dt;
    const left = world.player.room !== this.room || !world.isIndoors(world.player.position);
    if (!this.isShown) {
      if (left || !isOpen || this.age > WAITS) return this.end();
      if (curtain.isOpen) this.show();
      return true;
    }
    this.shownFor += dt;
    const isCovered = curtain.edge > plan.aside - HEAD_CLEAR;
    if (looking && !isCovered) {
      if (this.seenFor === 0) {
        world.audio.sting(this.volume);
        world.heart.frighten(1);
        world.hold.add("shown");
      }
      this.seenFor += dt;
    }
    const isShutOut = !curtain.isOpen && isCovered;
    if (!left && !isShutOut && this.seenFor < this.standsFor && this.shownFor < this.standsFor + UNSEEN_FOR) return true;
    if (this.seenFor > 0) {
      // Gone by the time there's light to see by.
      world.player.flicker.start(0.1, GONE_DARK);
      this.room.flicker.start(0.1, GONE_DARK);
    }
    return this.end();
  }

  stop() {
    this.plan.window.curtain.isStilled = false;
  }

  private show() {
    const { figure, plan, world } = this;
    this.isShown = true;
    plan.window.openedByGhost = false;
    figure.face(world.player.position.subtract(plan.at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED);
    const small = figure.maySmall();
    figure.stature = small ? 1 : AT_WINDOW_STATURE;
    figure.girth = small ? 1 : AT_WINDOW_GIRTH;
    figure.show({ tail: ALL, firm: FIRM, still: true, small });
    if (small) figure.root.position.y = plan.window.spec.sill + between(SMALL_OVER_SILL) - figure.eyeHeight;
  }

  private end() {
    this.figure.hide();
    this.stop();
    return false;
  }
}

/** Past the outside of a window it opened, with the curtain aside and the player walking up to it. From out of sight. */
export function planPass(world: World, ghost: Vector3): PassPlan | null {
  const { player, heart } = world;
  if (heart.isStill) return null;
  const window = leftOpen(world, ghost).find(({ curtain, center, spec }) => {
    const toPlayer = player.position.subtract(center);
    if (!curtain.isOpen || curtain.isMoving || !within(toPlayer.length(), PASS_WITHIN)) return false;
    const isSquareOn = Vector3.Dot(toPlayer.normalize(), spec.inward) > PASS_SQUARE_ON;
    return isSquareOn && player.isFacing(center, PASS_FACING) && player.hasLineOfSight(center);
  });
  if (!window) return null;
  const { spec } = window;
  const along = rightOf(spec.inward);
  const point = (aside: number) => standing(spec, PASS_OUT, aside);
  const up = (p: Vector3, height: number) => new Vector3(p.x, height, p.z);
  /** How far it can go that way before the house, or anything else, is in the way. */
  const clearFor = (side: number) => {
    const hit = firstMet(new Ray(up(point(0), 1), along.scale(side), 6), world.solid, (m) => m.checkCollisions);
    return (hit?.hit ? hit.distance : 6) - PASS_ROOM;
  };
  const ends = [-1, 1].map((side) => {
    const least = spec.width / 2 + PASS_BEYOND[0];
    const most = Math.min(clearFor(side), spec.width / 2 + PASS_BEYOND[1]);
    for (let reach = least; reach <= most; reach += PASS_STEP) {
      const p = point(side * reach);
      if (!player.hasLineOfSight(up(p, p.y + HEAD_HEIGHT * AT_WINDOW_STATURE)) && !player.hasLineOfSight(up(p, 1.1))) return { side, reach, most, isHidden: true };
    }
    return { side, reach: Math.min(least, most), most, isHidden: false };
  });
  const [start] = shuffled(ends.filter((e) => e.isHidden));
  if (!start) return null;
  const end = ends.find((e) => e !== start)!;
  if (end.most < end.reach) return null;
  return { window, from: point(start.side * start.reach), to: point(end.side * (end.isHidden ? Math.min(end.most, end.reach + PASS_ON) : end.most)), thins: end.isHidden ? THINS : THINS_IN_VIEW };
}

/** Walks past the window as if it were on its way somewhere. Now and then its head stays turned to them. */
export class Pass implements Glimpse {
  readonly kind = "pass";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private gone = 0;
  private readonly length: number;
  private readonly direction: Vector3;
  private readonly speed = between(PASS_SPEED);
  private readonly stares = Math.random() < STARES_CHANCE;
  /** Metres it's raised from where it was placed for, small: placed for a grown one's face in the opening, a child's is at the sill. */
  private lift = 0;

  constructor(
    private world: World,
    private figure: Figure,
    private plan: PassPlan,
  ) {
    this.room = plan.window.spec.room;
    plan.window.openedByGhost = false;
    this.length = Vector3.Distance(plan.from, plan.to);
    this.direction = plan.to.subtract(plan.from).normalize();
    figure.root.position.copyFrom(plan.from);
    figure.face(this.direction);
    figure.pose();
    // As tall as it was placed for, or its face is behind the rail. Its build can vary instead.
    const small = figure.maySmall();
    figure.stature = small ? 1 : AT_WINDOW_STATURE;
    figure.girth = small ? 1 : AT_WINDOW_GIRTH * (0.94 + Math.random() * 0.12);
    figure.show({ tail: ALL, firm: FIRM, small });
    if (small) this.lift = plan.window.spec.sill + between(SMALL_OVER_SILL) - figure.eyeHeight - plan.from.y;
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    const { figure, plan, direction } = this;
    if (looking && plan.window.curtain.isOpen) this.seenFor += dt;
    this.age += dt;
    this.gone += this.speed * (1 + HITCH * Math.sin(this.age * HITCHES * Math.PI * 2)) * dt;
    if (this.gone >= this.length) {
      figure.hide();
      return false;
    }
    direction.scaleToRef(this.gone, figure.root.position).addInPlace(plan.from);
    figure.root.position.y += this.lift;
    figure.fade(Math.min(1, (this.length - this.gone) / Math.max(1e-3, Math.min(plan.thins, this.length / 2))));
    if (this.stares) {
      const to = this.world.player.position.subtract(figure.root.position);
      const turn = Math.atan2(Vector3.Dot(to, rightOf(direction)), Vector3.Dot(to, direction));
      figure.pose(0, 0, Math.max(-NECK, Math.min(NECK, turn)));
    }
    return true;
  }
}
