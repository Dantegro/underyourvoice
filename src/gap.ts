import { Vector3 } from "./babylon";
import type { Door } from "./door";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import { isUnlit } from "./guise";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How far open a door can be, as a share of all the way: from a crack to a hand's width and a little more. */
const AJAR = [0.03, 0.36];
/** How far off the door they can be. Nearer, it's gone. */
const NEAREST = 3.2;
const FURTHEST = 10;
const TOO_NEAR = 3;
/** How near the ghost has to be. */
const IN_REACH = 8;
/** How far beyond the doorway it stands: well back in the dark, or right behind the door. */
const DEEP = [1.3, 3.2];
const CLOSE = [0.42, 0.6];
/** How often it's right behind the door, which is too sure to be doubted. */
const CLOSE_CHANCE = 0.25;
const SPACE = 0.28;
const TRIES = 10;
/** Half its width, for checking that only a strip of it shows. */
const SHOULDER = 0.3;
/** Cosine of looking straight at it. */
const DIRECT = 0.96;
/** Cosine of the middle of the flashlight's beam. */
const BEAM = 0.985;
/** How good a moment it is: off to the side, not in view yet, or where they're already looking. */
const IN_CORNER = 1;
const UNSEEN = 0.6;
const IN_FRONT = 0.15;
/** How much likelier at a door it eased open itself. */
const ITS_OWN = 1.5;

/** How solid it is: well back, a darker dark, and right behind the door, a little more of somebody. */
const DEEP_FIRM = 0.5;
const CLOSE_FIRM = 0.7;
/** Seconds to gather, slowly, so that there's no moment it arrived. */
const COMES = 1.4;
/** Seconds it stays, and the most it stays while it's being looked at, since a long look is what it's for. */
const STAYS = [14, 24];
const STAYS_AT_MOST = 45;
/** Seconds to be gone once it's had light on it, or to slip out of the gap as they come. */
const LIT_GOES = 0.08;
const SLIPS = 0.55;
const SLIPS_ASIDE = 0.6;
/** Seconds to be gone, unwatched. */
const GOES = 0.5;
/** Seconds of looking before it counts as having been seen: a glance at a crack isn't seeing anything in it. */
const LONG_LOOK = 1.4;
const CLOSE_LOOK = 0.5;
/** From the second stage, how often its eyes catch what light there is, and how far. */
const GLINTS = 0.3;
const GLINT = 0.3;
/**
 * What answers them as they come, by stage of the hold: the door eased toward shut from the other side, a board, or nothing,
 * and once it has them, the door eased a little further open, toward them. The rest of each is nothing.
 */
const SETTLES = [0.1, 0.3, 0.45, 0.3];
const CREAKS = [0.3, 0.3, 0.25, 0.2];
const OPENS = [0, 0, 0, 0.3];

export interface GapPlan {
  door: Door;
  /** The dark room it's in. */
  room: Room;
  at: Vector3;
  isClose: boolean;
  /** Along the doorway, for slipping out of the gap. */
  aside: Vector3;
  /** How good a moment it is, 0 to 1. */
  worth: number;
}

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);

/** Behind a door left ajar onto a dark room, where only a strip of it shows through the gap. */
export function planGap(world: World, from: Room, ghost: Vector3, eased: Door | null): GapPlan | null {
  const { player } = world;
  if (!world.isIndoors(player.position)) return null;
  let best: (GapPlan & { order: number }) | null = null;
  for (const door of world.doors) {
    if (!door.isOpen || door.isMoving || door.gap < AJAR[0] || door.gap > AJAR[1] || !door.rooms.includes(player.room)) continue;
    const room = door.rooms[0] === player.room ? door.rooms[1] : door.rooms[0];
    if (room === player.room || (room !== from && !world.house.links.some((l) => l.rooms.includes(room) && l.rooms.includes(from)))) continue;
    if (!isUnlit(world, room)) continue;
    const distance = Math.hypot(door.center.x - player.position.x, door.center.z - player.position.z);
    if (distance < NEAREST || distance > FURTHEST) continue;
    const isClose = Math.random() < CLOSE_CHANCE;
    const spot = place(world, door, room, ghost, isClose);
    if (!spot) continue;
    const head = up(spot.at, HEAD_HEIGHT);
    if (isInBeam(world, head)) continue;
    const isSeen = player.canSee(head) || player.canSee(up(spot.at, 1.2));
    const worth = Math.min(1, (!isSeen ? UNSEEN : player.isFacing(head, DIRECT) ? IN_FRONT : IN_CORNER) * (door === eased ? ITS_OWN : 1));
    const order = worth * (1 + Math.random());
    if (!best || order > best.order) best = { door, room, ...spot, isClose, worth, order };
  }
  return best;
}

/** On the line from their eyes through the gap at the latch side, far enough in, with most of it hidden by the door and the wall. */
function place(world: World, door: Door, room: Room, ghost: Vector3, isClose: boolean) {
  const { player } = world;
  const { x, z, shutAngle } = door.spec;
  const jamb = new Vector3(x + Math.sin(shutAngle), 0, z + Math.cos(shutAngle));
  const edge = new Vector3(x + Math.sin(door.angle), 0, z + Math.cos(door.angle));
  const gap = Vector3.Center(jamb, edge);
  const through = gap.subtract(new Vector3(player.position.x, 0, player.position.z));
  through.y = 0;
  through.normalize();
  const aside = new Vector3(through.z, 0, -through.x);
  for (let i = 0; i < TRIES; i++) {
    const at = gap.add(through.scale(between(isClose ? CLOSE : DEEP))).addInPlace(aside.scale((Math.random() - 0.5) * 0.12));
    if (world.roomAt(at) !== room || !world.isIndoors(at) || !room.isClear(at, SPACE) || Vector3.Distance(at, ghost) > IN_REACH) continue;
    if (!player.hasLineOfSight(up(at, HEAD_HEIGHT)) && !player.hasLineOfSight(up(at, 1.2))) continue;
    // Never all of it: one shoulder at least is behind the door or the wall.
    const sides = [1, -1].map((side) => player.hasLineOfSight(up(at.add(aside.scale(side * SHOULDER)), 1.2)));
    if (sides[0] && sides[1]) continue;
    // Slipping out of the gap, it goes the way that's hidden.
    return { at, aside: aside.scale(sides[0] ? -1 : 1) };
  }
  return null;
}

/** How far gathered it is before its fingers are on the door. */
const HOLDS_ONCE = 0.8;

/**
 * Standing in the dark behind a door left ajar, so that the gap frames a strip of it, or right behind the door with its fingers
 * on the edge. It doesn't move, and a long look doesn't end it: not being sure is what it's for. Light on it, or coming near,
 * and it isn't there, and as they come something may answer them: the door easing toward shut, or a board.
 */
export class Gap implements Glimpse {
  readonly kind = "gap";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private look = 0;
  private gone = 0;
  private slipped = 0;
  /** Where its fingers will take hold of the door, once it has gathered. `door` is where it hangs from, which they curl round toward. */
  private edge: { at: Vector3; across: Vector3; door: Vector3 } | null = null;
  private leaving: "lit" | "slip" | "away" | null = null;
  private readonly stays = between(STAYS);
  private readonly openedTo: number;

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: GapPlan,
  ) {
    this.room = plan.room;
    this.openedTo = plan.door.angle;
    const { at, door, isClose } = plan;
    figure.root.position.copyFrom(at);
    const toThem = world.player.position.subtract(at);
    toThem.y = 0;
    // Before it has noticed them it's only standing in there, turned any way; after, it's turned to the gap.
    const aware = isClose || world.hold.stage > 0;
    figure.face(aware ? toThem : turned(toThem, (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.6)));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.4 + Math.random()));
    figure.stature = 0.97 + Math.random() * 0.12;
    figure.show({ murk: !isClose, firm: isClose ? CLOSE_FIRM : DEEP_FIRM, still: true });
    figure.eyesOpen = aware && world.hold.stage >= 2 && Math.random() < GLINTS ? GLINT : 0;
    const edge = new Vector3(door.spec.x + Math.sin(door.angle), 1.2 + Math.random() * 0.25, door.spec.z + Math.cos(door.angle));
    // Round the edge of the door, if it swung open its way, so the edge is on its side.
    // Only once it's gathered: fingers there before the rest of it would be what arrived.
    if (isClose && Vector3.Dot(edge.subtract(door.center), at.subtract(door.center)) > 0) this.edge = { at: edge, across: toThem.normalize(), door: new Vector3(door.spec.x, edge.y, door.spec.z) };
    figure.fade(0);
  }

  get head() {
    return this.figure.head;
  }

  /** The door it's behind. */
  get door() {
    return this.plan.door;
  }

  update(dt: number, looking: boolean) {
    const { figure, plan, world } = this;
    const { player } = world;
    this.age += dt;
    this.look = looking ? this.look + dt : 0;
    if (this.look > (this.plan.isClose ? CLOSE_LOOK : LONG_LOOK)) this.seenFor += dt;

    // Somebody touched the door, or it did: there's nothing in the gap any more.
    if (Math.abs(plan.door.angle - this.openedTo) > 0.01 || player.room === this.room || !world.isIndoors(player.position)) return this.end();
    if (!this.leaving) {
      const { head } = this;
      const isLit = this.room.lit || isInBeam(world, head) || isInBeam(world, up(plan.at, 1.2));
      const isNear = Math.hypot(player.position.x - plan.door.center.x, player.position.z - plan.door.center.z) < TOO_NEAR;
      const isWatched = player.canSee(head) && player.isFacing(head, DIRECT);
      if (isLit) this.leaving = "lit";
      else if (isNear) this.leaving = "slip";
      else if ((this.age > this.stays && !isWatched) || this.age > STAYS_AT_MOST) this.leaving = "away";
      if (this.leaving === "slip") this.answer();
    }

    if (this.leaving) figure.letGo();
    if (this.leaving === "slip") {
      // Out of the line of the gap, the way that's hidden, as the dark shifts.
      this.slipped = Math.min(1, this.slipped + dt / SLIPS);
      plan.aside.scaleToRef(SLIPS_ASIDE * this.slipped * this.slipped, figure.root.position).addInPlace(plan.at);
      figure.fade(1 - this.slipped);
      return this.slipped < 1 || this.end();
    }
    if (this.leaving) {
      this.gone += dt;
      const goes = this.leaving === "lit" ? LIT_GOES : GOES;
      if (this.gone > goes) return this.end();
      figure.fade(1 - this.gone / goes);
      return true;
    }
    const there = Math.min(1, this.age / COMES);
    figure.fade(there * there);
    if (this.edge && there > HOLDS_ONCE) {
      figure.holdEdge(this.edge.at, this.edge.across, false, this.edge.door);
      this.edge = null;
    }
    return true;
  }

  /** As they come: a little, and late, so that it stays theirs to wonder about. */
  private answer() {
    const { door, at } = this.plan;
    const { stage } = this.world.hold;
    const roll = Math.random();
    // Only once it has slipped away, and not if they've taken hold of the door meanwhile.
    const angle = door.angle;
    const settle = (way?: 1 | -1) => () => door.isMoving || Math.abs(door.angle - angle) > 0.01 || door.settle(way);
    if (roll < SETTLES[stage]) this.world.clock.after(SLIPS + 0.1 + Math.random() * 0.5, settle());
    else if (roll < SETTLES[stage] + CREAKS[stage]) this.world.clock.after(0.2 + Math.random() * 0.5, () => this.world.audio.ghostStep(at));
    else if (roll < SETTLES[stage] + CREAKS[stage] + OPENS[stage]) this.world.clock.after(SLIPS + 0.2 + Math.random() * 0.8, settle(-1));
  }

  private end() {
    this.figure.hide();
    return false;
  }

  stop() {
    this.figure.hide();
  }
}

/** The middle of their flashlight's beam is on it, which shows an empty room. What spills round the edge of it doesn't. */
function isInBeam({ player }: World, at: Vector3) {
  return player.isLighting(at) && player.isFacing(at, BEAM);
}

/** A horizontal direction turned about y. */
function turned(direction: Vector3, angle: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return new Vector3(direction.x * c + direction.z * s, 0, -direction.x * s + direction.z * c);
}
