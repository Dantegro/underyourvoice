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
/** Metres nearer than the end it stands, for each time they've walked toward it down there. */
const NEARER_BY = 2.5;
/** How much likelier where it was seen down a passage before, and how nearly ahead that has to be (radians). */
const RETURNS = 1.6;
const RETURNS_AHEAD = 0.15;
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
/** Seen by their nerves: less of it, and gone the moment the light holds. */
const FIRM_NERVES = 0.4;
const LINGERS_NERVES = [0, 0.05];
/** The house holds its breath as it's there: what's always to be heard stops for so long, and comes back this fast. */
const HUSHED = 0.6;
const HUSH_BACK = 0.35;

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

/** Where it's done this before, how many times they've walked toward it, and whether it may only be dark down there. */
interface FarEndAsk {
  haunt?: Vector3 | null;
  nearer?: number;
  darkOnly?: boolean;
}

/**
 * As far as they can see straight ahead down the passage they're in, with their flashlight failing: the end of it, or the room
 * beyond an open door at the end. Nearer, if they've walked toward it before, and where it was before if that's ahead. `ghost`
 * null is anywhere, for what their nerves see.
 */
export function planFarEnd(world: World, ghost: Vector3 | null, { haunt = null, nearer = 0, darkOnly = false }: FarEndAsk = {}): FarEndPlan | null {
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
  const furthest = end;
  end = Math.max(NEAREST, end - nearer * NEARER_BY);
  // Where it was before, if that's down here, comes first.
  const returnTo = haunt && isAhead(haunt) ? up(haunt, 0) : null;
  function isAhead({ x, z }: Vector3) {
    const distance = Math.hypot(x - player.position.x, z - player.position.z);
    const aside = Math.abs(((Math.atan2(x - player.position.x, z - player.position.z) - ahead + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    return distance >= NEAREST && distance <= furthest && aside < RETURNS_AHEAD;
  }
  const spots = [...(returnTo ? [returnTo] : []), ...SHORTER.flatMap((shorter) => ASIDE.map((aside) => point(ahead + aside, end - shorter)))];
  for (const at of spots) {
    if (at !== returnTo && Math.hypot(at.x - player.position.x, at.z - player.position.z) < NEAREST) continue;
    const room = world.roomAt(at);
    if (!isWellInside(room, at) || !room.isClear(at, SPACE) || (ghost && Vector3.Distance(at, up(ghost, 0)) > IN_REACH) || !isClearTo(at)) continue;
    const lit = room.lit && room.flicker.level > 0;
    if (lit && darkOnly) continue;
    const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
    const worth = Math.min(1, (lit ? LIT : DARK) * (0.7 + 0.3 * Math.min(1, (distance - NEAREST) / 6)) * (at === returnTo ? RETURNS : 1));
    const peek = lit && !darkOnly && Math.random() < PEEKS_IN_LIGHT ? peekNear(world, room, at) : null;
    return { room, at, lit, peek, worth };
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
  /** They walked toward it. */
  approached = false;
  private readonly nearest: number;
  private readonly lingers: number;
  private readonly caught = between(CAUGHT);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: FarEndPlan,
    /** Only their nerves. */
    readonly isMistaken = false,
  ) {
    this.room = plan.room;
    this.nearest = this.distance - APPROACHES;
    this.lingers = between(isMistaken ? LINGERS_NERVES : LINGERS);
    world.audio.hush(HUSHED, HUSH_BACK);
    figure.root.position.copyFrom(plan.at);
    figure.face(world.player.position.subtract(plan.at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + 1.5 * Math.random()));
    figure.stature = 0.98 + Math.random() * 0.16;
    figure.show({ firm: isMistaken ? FIRM_NERVES : plan.lit ? FIRM_LIT : FIRM_DARK, small: figure.maySmall() });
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
    this.approached ||= this.distance < this.nearest;
    this.leaving ||= this.steady > this.lingers || this.stared > this.caught + holdsEye(world) || this.age > this.stays || this.approached || !world.isIndoors(player.position);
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
