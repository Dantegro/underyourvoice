import { Vector3 } from "./babylon";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import { holdsEye, openingsInto, planPeek, type Glimpse } from "./glimpse";
import { PASSAGES, type Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** Metres: how far ahead it has to be, how far the look down the passage is followed, in what steps, and how far short of what ends it. */
const NEAREST = 5;
const FURTHEST = 16;
const STEP = 0.25;
const SHORT_OF = 0.45;
/** How near the ghost has to be. Further than elsewhere: the light failing is its doing, and it's quick about it. */
const IN_REACH = 12;
const SPACE = 0.3;
/** Looking further down than this, at the floor, or up, isn't looking down the passage. */
const LEVEL = 0.6;
/** Radians either side of straight ahead, and metres short of the end, to try for a spot to stand. */
const ASIDE = [0, 0.05, -0.05, 0.1, -0.1];
const SHORTER = [0, 0.4, 0.8];
/** How good a moment it is with the far end dark, and lit: where there's a lamp on, it would rather not be seen whole. */
const DARK = 0.5;
const LIT = 0.3;
/** With a lamp on down there, how often it looks round a doorway instead, if there's one to look round. */
const PEEKS_IN_LIGHT = 0.6;
/** Seconds to lean out: quickly, since it's straight ahead of them and the light is only failing for a moment. */
export const PEEK_OUT = 0.35;
/** How near the far end a doorway has to be to look round, and how nearly ahead. */
const DOOR_NEAR_END = 4;
const DOOR_AHEAD = 0.9;

/** How solid it is: in the dark, little more than a shape. */
const FIRM_DARK = 0.5;
const FIRM_LIT = 0.6;
/** What's left of it between the flashes, with no lamp to see it by. */
const BETWEEN_FLASHES = 0.35;
/** Seconds to be all there. */
const COMES = 0.15;
/** Seconds the light has to hold steady before it's gone: the light catches it, for a moment. */
const LINGERS = [0.08, 0.3];
/** Seconds of a steady look before it's gone, and altogether. */
const CAUGHT = [0.4, 0.8];
const STAYS = [3, 6];
/** Cosine of looking straight at it. */
const DIRECT = 0.97;
/** How much nearer they can come. */
const APPROACHES = 1;
/** Seconds to be gone. */
const GOES = 0.05;

export interface FarEndPlan {
  room: Room;
  at: Vector3;
  lit: boolean;
  /** Round a doorway near the far end, instead of standing there. */
  peek: ReturnType<typeof planPeek>;
  /** How good a moment it is, 0 to 1. */
  worth: number;
}

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);
const isWellInside = (room: Room, { x, z }: Vector3) => x > room.minX + SPACE && x < room.maxX - SPACE && z > room.minZ + SPACE && z < room.maxZ - SPACE;

/** Their flashlight is on, and stuttering or out for the moment. */
export const isFailing = (world: World) => world.player.flashlightOn && world.player.flicker.level < 1;

/**
 * As far as they can see straight ahead down the passage they're in, with their flashlight failing: the end of it, or the room
 * beyond an open door at the end.
 */
export function planFarEnd(world: World, ghost: Vector3): FarEndPlan | null {
  const { player } = world;
  if (!world.isIndoors(player.position) || !PASSAGES.includes(player.room.name) || !isFailing(world)) return null;
  const { forward } = player;
  if (Math.abs(forward.y) > LEVEL) return null;
  const ahead = Math.atan2(forward.x, forward.z);
  const point = (angle: number, d: number) => new Vector3(player.position.x + Math.sin(angle) * d, 0, player.position.z + Math.cos(angle) * d);
  const isClearTo = (at: Vector3) => world.isIndoors(at) && player.hasLineOfSight(up(at, HEAD_HEIGHT)) && player.hasLineOfSight(up(at, 1.1));
  let end = 0;
  for (let d = STEP; d <= FURTHEST && isClearTo(point(ahead, d)); d += STEP) end = d;
  end -= SHORT_OF;
  if (end < NEAREST) return null;
  for (const shorter of SHORTER) {
    for (const aside of ASIDE) {
      const at = point(ahead + aside, end - shorter);
      const room = world.roomAt(at);
      if (!isWellInside(room, at) || !room.isClear(at, SPACE) || Vector3.Distance(at, up(ghost, 0)) > IN_REACH || !isClearTo(at)) continue;
      const lit = room.lit && room.flicker.level > 0;
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      const worth = (lit ? LIT : DARK) * (0.7 + 0.3 * Math.min(1, (distance - NEAREST) / 6));
      const peek = lit && Math.random() < PEEKS_IN_LIGHT ? peekNear(world, room, at) : null;
      return { room, at, lit, peek, worth };
    }
  }
  return null;
}

/** Round a doorway as near the far end as there is, ahead of them: from a room off the end, or from the far room itself. */
function peekNear(world: World, room: Room, end: Vector3) {
  const { house, player } = world;
  const toEnd = (p: Vector3) => Math.hypot(p.x - end.x, p.z - end.z);
  const rooms = [room, ...house.links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]))];
  const openings = rooms
    .flatMap((r) => openingsInto(world, r))
    .filter(({ link }) => toEnd(link.point) < DOOR_NEAR_END && player.isFacing(up(link.point, player.position.y), DOOR_AHEAD))
    .sort((a, b) => toEnd(a.link.point) - toEnd(b.link.point));
  for (const opening of openings) {
    const plan = planPeek(world, opening);
    if (plan) return plan;
  }
  return null;
}

/**
 * Standing at the far end of the passage while their light fails. In the dark it's there in the flashes, and hardly between
 * them. When the light holds steady again it's still there for a moment, and then it isn't.
 */
export class FarEnd implements Glimpse {
  readonly kind = "end";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private stared = 0;
  private steady = 0;
  private gone = 0;
  private leaving = false;
  private readonly nearest: number;
  private readonly lingers = between(LINGERS);
  private readonly caught = between(CAUGHT);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private figure: Figure,
    private plan: FarEndPlan,
  ) {
    this.room = plan.room;
    this.nearest = this.distance - APPROACHES;
    figure.root.position.copyFrom(plan.at);
    figure.face(world.player.position.subtract(plan.at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + 1.5 * Math.random()));
    figure.stature = 0.98 + Math.random() * 0.16;
    figure.show({ firm: plan.lit ? FIRM_LIT : FIRM_DARK });
    figure.fade(0);
  }

  get head() {
    return this.figure.head;
  }

  private get distance() {
    const p = this.world.player.position;
    return Math.hypot(p.x - this.plan.at.x, p.z - this.plan.at.z);
  }

  update(dt: number, looking: boolean) {
    const { figure, head, plan, world } = this;
    const { player } = world;
    this.age += dt;
    if (looking) this.seenFor += dt;
    const isFlash = player.flashlightOn && player.flicker.level > 0;
    // Staring into the dark between flashes isn't seeing it, and a weak flash is only half a look.
    const shown = plan.lit ? 1 : isFlash ? Math.min(1, player.flicker.level) : 0;
    if (player.canSee(head) && player.isFacing(head, DIRECT)) this.stared += dt * shown;
    this.steady = isFailing(world) || !player.flashlightOn ? 0 : this.steady + dt;
    this.leaving ||= this.steady > this.lingers || this.stared > this.caught + holdsEye(world) || this.age > this.stays || this.distance < this.nearest || !world.isIndoors(player.position);
    if (this.leaving) this.gone += dt;
    if (this.gone > GOES) {
      figure.hide();
      return false;
    }
    const seenBy = plan.lit || isFlash ? 1 : BETWEEN_FLASHES;
    figure.fade(Math.min(1, this.age / COMES) * seenBy * (1 - this.gone / GOES));
    return true;
  }
}
