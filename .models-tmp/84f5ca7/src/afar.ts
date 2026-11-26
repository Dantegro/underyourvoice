import { Vector3 } from "./babylon";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import { holdsEye, type Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How far off it stands, and how near they can come before it's gone. */
const NEAREST = 5;
const FURTHEST = 15;
const TOO_NEAR = 4;
/** How near the ghost has to be. */
const IN_REACH = 8;
const SPACE = 0.3;
const TRIES = 16;
/** Cosine of looking straight at it. */
const DIRECT = 0.965;
/** Cosine of where the flashlight still shows something, off the middle of the beam. */
const SPILL = 0.8;
/** How good a moment it is: in view already, off to the side, or not yet, and the share of that left with no light on it. */
const IN_CORNER = 1;
const UNSEEN = 0.5;
const UNLIT = 0.4;
/** How much it would rather be at the far side of its room from them than at the near side, by the door they'd see it through. */
const FAR_SIDE = 3.5;

/** How solid it is. Far off there's little of it to see. */
const FIRM = 0.6;
/** Seconds to be all there. */
const COMES = 0.35;
/** Seconds of a steady look before it's gone, the share that counts while they run, and how fast a look that only swept past wears off. */
const CAUGHT = [0.12, 0.25];
const RUNNING_COUNTS = 0.4;
const WEARS_OFF = 0.5;
/** Seconds it stays in the corner of their eye, once it's out of their sight again, and altogether. */
const IN_CORNER_FOR = [1.6, 3.2];
const HIDDEN_FOR = 0.5;
const STAYS = [9, 15];
/** Seconds to be gone. */
const GOES = 0.07;

export interface AfarPlan {
  room: Room;
  at: Vector3;
  /** How good a moment it is, 0 to 1. */
  worth: number;
}

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);

/** 0 at the side of its room nearest the player, and 1 as far back in it as can be. */
function farSide({ minX, maxX, minZ, maxZ }: Room, at: Vector3, from: Vector3) {
  const nearX = Math.min(maxX, Math.max(minX, from.x));
  const nearZ = Math.min(maxZ, Math.max(minZ, from.z));
  return Math.min(1, Math.hypot(at.x - nearX, at.z - nearZ) / Math.hypot(maxX - minX, maxZ - minZ));
}

/** Somewhere near the ghost, in another room and far off, that the player has a clear line to, so every door between is open. */
export function planAfar(world: World, from: Room, ghost: Vector3): AfarPlan | null {
  const { house, player, rooms } = world;
  if (!world.isIndoors(player.position)) return null;
  const joined = (room: Room) => room === from || house.links.some((l) => l.rooms.includes(room) && l.rooms.includes(from));
  const distanceTo = (at: Vector3) => Math.hypot(at.x - player.position.x, at.z - player.position.z);
  const options = rooms
    .filter((room) => room !== player.room && joined(room))
    .flatMap((room) => Array.from({ length: TRIES }, () => ({ room, at: room.randomPoint() })))
    .filter(({ room, at }) => {
      const distance = distanceTo(at);
      if (distance < NEAREST || distance > FURTHEST || Vector3.Distance(at, ghost) > IN_REACH || !room.isClear(at, SPACE)) return false;
      const head = up(at, HEAD_HEIGHT);
      // Not where they'd watch it come.
      return !player.isFacing(head, DIRECT) && player.hasLineOfSight(head) && player.hasLineOfSight(up(at, 1.1));
    })
    .map(({ room, at }) => {
      const head = up(at, HEAD_HEIGHT);
      const isLit = room.lit || (player.flashlight.intensity > 0 && player.isFacing(head, SPILL));
      const worth = (player.canSee(head) ? IN_CORNER : UNSEEN) * (isLit ? 1 : UNLIT);
      return { room, at, worth, order: worth * (FAR_SIDE * farSide(room, at, player.position) + 0.4 * (distanceTo(at) / FURTHEST) + Math.random()) };
    });
  return options.sort((a, b) => b.order - a.order)[0] ?? null;
}

/** Stands in another room, far off, and watches them go about. Gone almost as soon as they look straight at it. */
export class Afar implements Glimpse {
  readonly kind = "afar";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  /** Seconds of a steady look, in the corner of their eye, and out of their sight again. */
  private stared = 0;
  private cornered = 0;
  private hidden = 0;
  private gone = 0;
  private leaving = false;
  private readonly caught = between(CAUGHT);
  private readonly corner = between(IN_CORNER_FOR);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private figure: Figure,
    private plan: AfarPlan,
  ) {
    this.room = plan.room;
    figure.root.position.copyFrom(plan.at);
    this.watch();
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + 1.5 * Math.random()));
    figure.stature = 0.98 + Math.random() * 0.16;
    figure.show({ firm: FIRM });
    figure.fade(0);
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    const { figure, head, plan, world } = this;
    const { player, heart } = world;
    this.age += dt;
    if (looking) this.seenFor += dt;
    const isSeen = player.canSee(head);
    const isDirect = isSeen && player.isFacing(head, DIRECT);
    // Sweeping past it, or running by, isn't looking at it.
    if (isDirect) this.stared += dt * (heart.isRunning ? RUNNING_COUNTS : 1);
    else this.stared = Math.max(0, this.stared - dt * WEARS_OFF);
    if (isSeen && !isDirect) this.cornered += dt;
    if (isSeen) this.hidden = 0;
    else if (this.cornered > 0) this.hidden += dt;

    const isNear = Math.hypot(player.position.x - plan.at.x, player.position.z - plan.at.z) < TOO_NEAR;
    const isOver = this.stared > this.caught + holdsEye(world) || this.cornered > this.corner || this.hidden > HIDDEN_FOR || this.age > this.stays;
    this.leaving ||= isOver || isNear || player.room === this.room || !world.isIndoors(player.position);
    if (this.leaving) this.gone += dt;
    if (this.gone > GOES) {
      figure.hide();
      return false;
    }
    this.watch();
    figure.fade(Math.min(1, this.age / COMES) * (1 - this.gone / GOES));
    return true;
  }

  private watch() {
    this.figure.face(this.world.player.position.subtract(this.plan.at));
  }
}
