import { Vector3 } from "./babylon";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import { isDarkFor } from "./guise";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

const NEAREST = 3.2;
const FURTHEST = 11;
/** How near the ghost has to be. */
const IN_REACH = 7;
/** How far out of a corner it stands, and from the middle of a short wall. */
const FROM_WALL = [0.4, 0.65];
const SPACE = 0.28;
const AGAINST = 0.7;
const WALL_TRIES = 16;
/** Cosine of where they're already looking right at it. */
const DIRECT = 0.97;

/** How solid it is. There's only its outline to go by. */
const FIRM = 0.5;
/** Seconds to be all there, and for its eyes to open after that. */
const COMES = 0.5;
const OPENS = 0.6;
/** Seconds of being looked at before it's gone, and altogether. */
const SEEN_FOR = [0.9, 1.9];
const STAYS = [4, 7];
/** How much nearer they can come. */
const APPROACHES = 0.8;
/** Seconds to be gone, in the dark and once there's light on it. */
const GOES = 0.12;
const CAUGHT = 0.07;

export interface LoomPlan {
  room: Room;
  at: Vector3;
  /** How good a moment it is, 0 to 1. */
  worth: number;
}

/** Somewhere in a dark room near the ghost that the player could see: a far corner, the middle of a short wall, or against any. */
export function planLoom(world: World, from: Room, ghost: Vector3): LoomPlan | null {
  const { house, player, rooms } = world;
  if (player.flashlight.intensity > 0 || !world.isIndoors(player.position)) return null;
  const joined = (room: Room) => room === from || house.links.some((l) => l.rooms.includes(room) && l.rooms.includes(from));
  const options = rooms
    .filter((room) => joined(room) && isDarkFor(world, room))
    .flatMap((room) => [...spots(room), ...againstWalls(room)].map((at) => ({ room, at })))
    .filter(({ room, at }) => {
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      if (distance < NEAREST || distance > FURTHEST || Vector3.Distance(at, ghost) > IN_REACH || !room.isClear(at, SPACE)) return false;
      return player.hasLineOfSight(up(at, HEAD_HEIGHT)) && player.hasLineOfSight(up(at, 1.1));
    })
    .map(({ room, at }) => {
      const head = up(at, HEAD_HEIGHT);
      // Not where they'd watch it come, if it can be helped.
      const worth = !player.canSee(head) ? 0.5 : player.isFacing(head, DIRECT) ? 0.25 : 1;
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      return { room, at, worth, order: worth * (distance / FURTHEST + Math.random()) };
    });
  return options.sort((a, b) => b.order - a.order)[0] ?? null;
}

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);

export function spots({ minX, maxX, minZ, maxZ }: Room) {
  const off = () => between(FROM_WALL);
  const corners = [minX + off(), maxX - off()].flatMap((x) => [minZ + off(), maxZ - off()].map((z) => new Vector3(x, 0, z)));
  const [x, z] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const ends = maxX - minX > maxZ - minZ ? [new Vector3(minX + off(), 0, z), new Vector3(maxX - off(), 0, z)] : [new Vector3(x, 0, minZ + off()), new Vector3(x, 0, maxZ - off())];
  return [...corners, ...ends];
}

/** For rooms with something in every corner. */
export function againstWalls(room: Room) {
  const points = Array.from({ length: WALL_TRIES }, () => room.randomPoint());
  return points.filter(({ x, z }) => Math.min(x - room.minX, room.maxX - x, z - room.minZ, room.maxZ - z) < AGAINST);
}

/** Stands at the far end of the dark and looks at them. Gone in a moment, and at once if they come nearer or there's light. */
export class Loom implements Glimpse {
  readonly kind = "loom";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private lit = 0;
  private gone = 0;
  private leaving = false;
  private readonly nearest: number;
  private readonly seenAtMost = between(SEEN_FOR);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private figure: Figure,
    private plan: LoomPlan,
  ) {
    this.room = plan.room;
    this.nearest = this.distance - APPROACHES;
    figure.root.position.copyFrom(plan.at);
    figure.face(world.player.position.subtract(plan.at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + 1.5 * Math.random()));
    figure.stature = 0.98 + Math.random() * 0.16;
    figure.show({ firm: FIRM });
    figure.fade(0);
    figure.eyesOpen = 0;
  }

  get head() {
    return this.figure.head;
  }

  private get distance() {
    const p = this.world.player.position;
    return Math.hypot(p.x - this.plan.at.x, p.z - this.plan.at.z);
  }

  update(dt: number, looking: boolean) {
    const { figure, room, world } = this;
    const { player } = world;
    this.age += dt;
    const there = Math.min(1, this.age / COMES);
    if (looking && there === 1) this.seenFor += dt;
    if (room.lit || player.flashlight.intensity > 0) this.lit += dt;
    this.leaving ||= this.seenFor > this.seenAtMost || this.age > this.stays || this.distance < this.nearest || !world.isIndoors(player.position);
    if (this.leaving) this.gone += dt;
    if (this.lit > CAUGHT || this.gone > GOES) {
      figure.hide();
      return false;
    }
    figure.fade(there * (1 - this.gone / GOES));
    figure.eyesOpen = Math.min(1, Math.max(0, (this.age - COMES) / OPENS));
    return true;
  }
}
