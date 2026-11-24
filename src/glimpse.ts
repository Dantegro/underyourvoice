import { Vector3 } from "@babylonjs/core";
import { HEAD_FORWARD, HEAD_HEIGHT, type Figure } from "./figure";
import type { Link, Room } from "./house";
import type { World } from "./world";

const SURE = Math.cos(0.38);
/** From the middle of a wall to just behind its face. */
const BEHIND_WALL = 0.4;
const CROSSING_DEPTH = 0.85;
const CROSSING_SPEED = 1.3;

const PEEK_LEAN = 0.25;
const PEEK_CRANE = 0.45;
/** How far back from the edge it stands, and how far its head comes sideways. */
const PEEK_ASIDE = 0.38;
const PEEK_REACH = 0.53;
/** Seconds to come out, slowly, and to go back, not. */
const PEEK_OUT = 1.6;
const PEEK_BACK = 0.3;
/** Never with the player any nearer than this. */
const PEEK_NEAREST = 1.8;
/** Seconds of being looked straight at before it pulls back, and of nobody looking before it gives up. */
const PEEK_CAUGHT = 0.3;
const PEEK_HOLD = 6;

/** A way through to the room the ghost is in, as seen from the other side. */
interface Opening {
  link: Link;
  /** The ghost's side. */
  room: Room;
  /** Unit vectors: into the ghost's room, and along the wall toward larger x or z. */
  inward: Vector3;
  along: Vector3;
  /** A door that swings into the ghost's room, and so stands in the way at the low end. */
  doorInside: boolean;
}

/** Showing part of itself, or only in passing. No sting, and it's over before the player can be sure, unless they're quick. */
export interface Glimpse {
  kind: "peek" | "cross";
  room: Room;
  /** Where to look to see it. */
  readonly head: Vector3;
  /** Seconds the player has had a clear look. */
  seenFor: number;
  /** False once it's over. */
  update(dt: number, looking: boolean): boolean;
}

/** Open doorways and arches of a room with the player somewhere beyond them. */
export function openingsInto(world: World, room: Room): Opening[] {
  return world.house.links
    .filter((link) => link.rooms.includes(room) && world.player.room !== room)
    .map((link) => ({ link, door: world.doors.find((d) => d.spec === link) }))
    .filter(({ door }) => !door || (door.isOpen && !door.isMoving))
    .map(({ link, door }) => {
      const other = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      const acrossX = room.maxX <= other.minX || room.minX >= other.maxX;
      const toward = acrossX ? Math.sign(room.minX + room.maxX - other.minX - other.maxX) : Math.sign(room.minZ + room.maxZ - other.minZ - other.maxZ);
      const inward = acrossX ? new Vector3(toward, 0, 0) : new Vector3(0, 0, toward);
      const along = acrossX ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
      let doorInside = false;
      if (door) {
        const open = door.spec.shutAngle + (door.spec.turn * Math.PI) / 2;
        doorInside = Vector3.Dot(new Vector3(Math.sin(open), 0, Math.cos(open)), inward) > 0;
      }
      return { link, room, inward, along, doorInside };
    });
}

const at = ({ link }: Opening, inward: Vector3, along: Vector3, side: number, y = 0) =>
  link.point.add(inward).addInPlace(along.scale(side)).addInPlaceFromFloats(0, y, 0);

/** Somewhere to lean out from that the player can't see behind, but whose edge they can. */
export function planPeek(world: World, opening: Opening) {
  const { link, along } = opening;
  const { player } = world;
  const offset = Vector3.Dot(player.position.subtract(link.point), along);
  // The side the player is on hides it best: they see further into the other one.
  const side = Math.abs(offset) < 0.4 ? (Math.random() < 0.5 ? 1 : -1) : Math.sign(offset);
  return peekFrom(world, opening, side) ?? peekFrom(world, opening, -side);
}

function peekFrom({ player }: World, opening: Opening, side: number) {
  const { link, inward, along, doorInside } = opening;
  if (side < 0 && doorInside) return null;
  const crouch = Math.random() * 0.75;
  const feet = at(opening, inward.scale(BEHIND_WALL), along, side * (link.width / 2 + PEEK_ASIDE), -crouch);
  const hidden = feet.add(new Vector3(0, HEAD_HEIGHT, 0)).subtractInPlace(inward.scale(HEAD_FORWARD));
  const out = hidden.add(along.scale(-side * PEEK_REACH)).addInPlaceFromFloats(0, -0.06, 0);
  if (player.hasLineOfSight(hidden) || !player.hasLineOfSight(out)) return null;
  // Not if its shoulder would already show.
  if (player.hasLineOfSight(feet.add(new Vector3(0, HEAD_HEIGHT - 0.35, 0)))) return null;
  return { opening, side, feet, out };
}

export class Peek implements Glimpse {
  readonly kind = "peek";
  readonly room: Room;
  seenFor = 0;
  private lean = 0;
  private age = 0;
  private leaving = false;

  constructor(
    private world: World,
    private figure: Figure,
    private plan: NonNullable<ReturnType<typeof planPeek>>,
  ) {
    const { opening, feet, side } = plan;
    this.room = opening.room;
    figure.root.position.copyFrom(feet);
    figure.face(opening.inward.scale(-1));
    const edge = at(opening, opening.inward.scale(0.04), opening.along, side * (opening.link.width / 2 - 0.02), feet.y + 1.05);
    figure.holdEdge(edge, opening.inward);
    this.tip();
    figure.show({ grounded: false });
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    if (looking) this.seenFor += dt;
    const near = Vector3.Distance(this.world.player.position, this.head) < PEEK_NEAREST;
    if (!this.leaving && (this.seenFor > PEEK_CAUGHT || this.age > PEEK_HOLD || near)) {
      this.leaving = true;
      // Something to turn around for, when it's already too late.
      this.world.audio.ghostStep(this.plan.feet);
    }
    this.lean = Math.min(1, Math.max(0, this.lean + (this.leaving ? -dt / PEEK_BACK : dt / PEEK_OUT)));
    this.tip();
    if (!this.leaving || this.lean > 0) return true;
    this.figure.hide();
    return false;
  }

  private tip() {
    const { opening, side } = this.plan;
    const eased = this.lean * this.lean * (3 - 2 * this.lean);
    // Its own right, when facing out through the opening.
    const right = Vector3.Cross(Vector3.UpReadOnly, opening.inward.scale(-1));
    const toward = Math.sign(Vector3.Dot(right, opening.along.scale(-side)));
    this.figure.pose(toward * PEEK_LEAN * eased, toward * PEEK_CRANE * eased);
  }
}

/** A straight walk across behind an opening, starting and ending out of the player's sight. */
export function planCrossing(world: World, opening: Opening) {
  const { link, room, inward, along, doorInside } = opening;
  const { player } = world;
  if (doorInside) return null;
  const point = (side: number) => at(opening, inward.scale(CROSSING_DEPTH), along, side);
  const head = (p: Vector3) => p.add(new Vector3(0, 1.8, 0));
  const chest = (p: Vector3) => p.add(new Vector3(0, 1.1, 0));
  const end = (sign: number) => {
    for (let beyond = 0.4; beyond <= 2; beyond += 0.2) {
      const p = point(sign * (link.width / 2 + beyond));
      if (!room.isClear(p, 0.25)) return null;
      if (!player.hasLineOfSight(head(p)) && !player.hasLineOfSight(chest(p))) return p;
    }
    return null;
  };
  const a = end(-1);
  const b = end(1);
  const middle = point(0);
  if (!a || !b || !room.isClear(middle, 0.25) || !player.hasLineOfSight(head(middle))) return null;
  return Math.random() < 0.5 ? { room, from: a, to: b, middle: head(middle) } : { room, from: b, to: a, middle: head(middle) };
}

export class Crossing implements Glimpse {
  readonly kind = "cross";
  readonly room: Room;
  seenFor = 0;
  private gone = 0;
  private length: number;
  private direction: Vector3;

  constructor(
    private figure: Figure,
    private plan: NonNullable<ReturnType<typeof planCrossing>>,
  ) {
    this.room = plan.room;
    this.length = Vector3.Distance(plan.from, plan.to);
    this.direction = plan.to.subtract(plan.from).normalize();
    figure.root.position.copyFrom(plan.from);
    figure.face(this.direction);
    figure.pose();
    figure.show();
  }

  get head() {
    return this.figure.head;
  }

  /** Where it ends up. */
  get end() {
    return this.plan.to;
  }

  update(dt: number, looking: boolean) {
    if (looking) this.seenFor += dt;
    this.gone += CROSSING_SPEED * dt;
    this.figure.root.position.copyFrom(this.plan.from.add(this.direction.scale(Math.min(this.gone, this.length))));
    if (this.gone < this.length) return true;
    this.figure.hide();
    return false;
  }
}

/** The player has a clear look: near the middle of their view, and lit. */
export function isLookedAt(world: World, head: Vector3) {
  const { player } = world;
  return player.isFacing(head, SURE) && (world.roomAt(head).lit || player.isLighting(head)) && player.canSee(head);
}
