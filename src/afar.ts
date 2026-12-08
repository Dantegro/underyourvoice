import { Vector3 } from "./babylon";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import { holdsEye, type Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How far off it stands, and how near they can come before it's gone. */
const NEAREST = 5;
const FURTHEST = 18;
const TOO_NEAR = 4;
/** How near the ghost has to be. */
const IN_REACH = 8;
const SPACE = 0.3;
const TRIES = 16;
/** Cosine of looking straight at it. */
const DIRECT = 0.965;
/** How good a moment it is: in view already, off to the side, or not yet. */
const IN_CORNER = 1;
const UNSEEN = 0.5;
/** How much it would rather be at the far side of its room from them than at the near side, by the door they'd see it through. */
const FAR_SIDE = 3.5;
/**
 * Running, it's placed for where they'll be: metres a second to count as running, seconds ahead, and how near the way they're
 * going it has to be (cosine), since that's where they look. It's then already there when the doorway goes by.
 */
const RUNNING_PACE = 2;
const LEAD = 0.7;
const AHEAD_FIELD = 0.3;
const AHEAD = 0.9;
/** How much it would rather stand where it was seen standing before, on the same scale as the far side. */
const RETURNS = 2;

/**
 * How often it isn't looking at them, by stage: far off, it and they have mostly caught each other unawares. Turned away,
 * side-on or turned away. Facing them is what it comes to. Mostly it's turned square to them all the same, with its head
 * hung and its eyes shut: the shape of somebody standing toward them, and not looking.
 */
const UNAWARE = [1, 0.4, 0.3, 0.15];
/**
 * Of those, how often it's turned toward them with its head hung, and how often three-quarters away. The rest have their backs
 * to them. Square side-on, a quarter of them, was the goofiest it looked (2026-11-29): a profile reads as a cut-out.
 */
const HEAD_HUNG = 0.62;
const SIDE_ON = 0.13;
/** From the second stage, how often an unaware one is caught as its head comes up or round to them, how fast, and how long it holds that. */
const TURNS = 0.3;
const TURNING = 0.45;
const TURNED_FOR = 0.3;
/** As far as a neck goes, and how far its head hangs, head down. */
const NECK = 1.35;
/** Radians its head turns to follow them before its body starts to, and how fast its body turns then, a second. */
const BODY_FOLLOWS = 0.7;
const BODY_TURNS = 0.6;
const HEAD_DOWN = 0.45;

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

/** Where they'll be in a moment, if they're running and nothing's in the way. */
export function aheadOf(world: World) {
  const { heart, player } = world;
  if (!heart.isRunning || player.pace.length() < RUNNING_PACE) return null;
  const eye = player.position.add(player.pace.scale(LEAD));
  return world.isIndoors(eye) && player.hasLineOfSight(eye) ? eye : null;
}

/**
 * Somewhere near the ghost, in another room and far off, that the player has a clear line to, so every door between is open.
 * Running, somewhere they'll have a clear line to in a moment, the way they're going.
 */
export function planAfar(world: World, from: Room, ghost: Vector3, haunt: Vector3 | null = null, backlit: (head: Vector3) => number = () => 0): AfarPlan | null {
  const { house, player, rooms } = world;
  if (!world.isIndoors(player.position)) return null;
  const ahead = aheadOf(world);
  const eye = ahead ?? player.position;
  const heading = player.pace.normalizeToNew();
  const joined = (room: Room) => room === from || house.links.some((l) => l.rooms.includes(room) && l.rooms.includes(from));
  const distanceTo = (at: Vector3) => Math.hypot(at.x - eye.x, at.z - eye.z);
  const options = rooms
    .filter((room) => room !== player.room && room !== world.roomAt(eye) && joined(room))
    .flatMap((room) => [...(haunt && world.roomAt(haunt) === room ? [{ room, at: haunt }] : []), ...Array.from({ length: TRIES }, () => ({ room, at: room.randomPoint() }))])
    .filter(({ room, at }) => {
      const distance = distanceTo(at);
      if (distance < NEAREST || distance > FURTHEST || Vector3.Distance(at, ghost) > IN_REACH || !room.isClear(at, SPACE)) return false;
      const head = up(at, HEAD_HEIGHT);
      // Not where they'd watch it come.
      if (player.isFacing(head, DIRECT) && player.hasLineOfSight(head)) return false;
      if (!ahead) return player.hasLineOfSight(head) && player.hasLineOfSight(up(at, 1.1));
      const way = head.subtract(eye);
      way.y = 0;
      return Vector3.Dot(way.normalize(), heading) > AHEAD_FIELD && player.hasLineOfSight(head, eye) && player.hasLineOfSight(up(at, 1.1), eye);
    })
    .map(({ room, at }) => {
      const head = up(at, HEAD_HEIGHT);
      // How lit it is behind it is weighed by the ghost (`standsOut`), from what really lights there, not whether the room's lamp is on.
      const worth = ahead ? AHEAD : player.canSee(head) ? IN_CORNER : UNSEEN;
      return { room, at, worth, order: worth * (FAR_SIDE * farSide(room, at, eye) + 0.4 * (distanceTo(at) / FURTHEST) + Math.random() + (at === haunt ? RETURNS : 0) + backlit(head)) };
    });
  return options.sort((a, b) => b.order - a.order)[0] ?? null;
}

/**
 * Stands in another room, far off, and watches them go about, or more often doesn't: it's only standing there, turned away,
 * side-on or with its head down. Gone almost as soon as they look straight at it, unless its head is coming round.
 */
export class Afar implements Glimpse {
  readonly kind = "afar";
  readonly room: Room;
  seenFor = 0;
  /** It wasn't looking at them. */
  readonly unaware: boolean;
  /** Its head came round to them as they looked. */
  turned = false;
  private turning = -1;
  private readonly turns: boolean;
  /** How far its head hangs, when it does. */
  readonly down: number;
  private readonly crooked: number;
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
    const { stage } = world.hold;
    this.unaware = Math.random() < UNAWARE[stage];
    this.turns = this.unaware && stage >= 2 && Math.random() < TURNS;
    figure.root.position.copyFrom(plan.at);
    const crooked = (this.crooked = (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + 1.5 * Math.random()));
    if (this.unaware) {
      // Toward them with its head hung and its eyes shut, three-quarters away, or its back to them.
      const way = Math.random();
      const turn = way < HEAD_HUNG ? (Math.random() - 0.5) * 0.3 : way < HEAD_HUNG + SIDE_ON ? (Math.random() < 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.35) : Math.PI + (Math.random() - 0.5) * 0.7;
      this.down = way < HEAD_HUNG ? HEAD_DOWN : 0;
      figure.face(turned(this.toThem(), turn));
      figure.pose(0, crooked, 0, this.down);
    } else {
      this.down = 0;
      this.watch();
      figure.pose(0, crooked);
    }
    figure.stature = 0.98 + Math.random() * 0.16;
    figure.show({ firm: FIRM, small: figure.maySmall() });
    // Shown opens its eyes, so a hung head shuts them after.
    if (this.down) figure.eyesOpen = 0;
    figure.fade(0);
  }

  get head() {
    return this.figure.head;
  }

  /** Where it stands. */
  get at() {
    return this.plan.at;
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
    // Caught unawares, now and then its head comes round to them as they look, and holds, before it's gone.
    if (this.turns && this.turning < 0 && isDirect && !this.leaving) this.turning = 0;
    const isTurning = this.turning >= 0 && this.turning < TURNING + TURNED_FOR;
    if (isTurning) this.turnHead(dt);
    const isOver = this.stared > this.caught + holdsEye(world) || this.cornered > this.corner || this.hidden > HIDDEN_FOR || this.age > this.stays;
    this.leaving ||= (isOver && !isTurning) || isNear || player.room === this.room || !world.isIndoors(player.position);
    if (this.leaving) this.gone += dt;
    if (this.gone > GOES) {
      figure.hide();
      return false;
    }
    if (!this.unaware) this.watch(dt);
    figure.fade(Math.min(1, this.age / COMES) * (1 - this.gone / GOES));
    return true;
  }

  private toThem() {
    const to = this.world.player.position.subtract(this.plan.at);
    to.y = 0;
    return to;
  }

  /** Its head follows them. Its body only takes up what the neck can't, and slowly, so it doesn't swing round like a cut-out. */
  private watch(dt = 0) {
    const { figure } = this;
    const to = this.toThem();
    if (dt === 0) return figure.face(to);
    const yaw = figure.root.rotation.y;
    let off = Math.atan2(to.x, to.z) - yaw;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(off) > BODY_FOLLOWS) {
      const step = Math.sign(off) * Math.min(Math.abs(off) - BODY_FOLLOWS, BODY_TURNS * dt);
      figure.root.rotation.y = yaw + step;
      off -= step;
    }
    figure.pose(0, this.crooked, Math.max(-NECK, Math.min(NECK, off)));
  }

  /** Its head only, as far as a neck goes, toward them. */
  private turnHead(dt: number) {
    const { figure } = this;
    this.turning += dt;
    const ahead = new Vector3(Math.sin(figure.root.rotation.y), 0, Math.cos(figure.root.rotation.y));
    const to = this.toThem();
    const right = new Vector3(ahead.z, 0, -ahead.x);
    const angle = Math.max(-NECK, Math.min(NECK, Math.atan2(Vector3.Dot(to, right), Vector3.Dot(to, ahead))));
    const t = Math.min(1, this.turning / TURNING);
    const eased = t * t * (3 - 2 * t);
    figure.pose(0, this.crooked * (1 - eased), angle * eased, this.down * (1 - eased));
    // Hung, its head comes up and its eyes open on them.
    if (this.down) figure.eyesOpen = eased;
    if (t === 1) this.turned = true;
  }
}

/** A horizontal direction turned about y. */
function turned(direction: Vector3, angle: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return new Vector3(direction.x * c + direction.z * s, 0, -direction.x * s + direction.z * c);
}
