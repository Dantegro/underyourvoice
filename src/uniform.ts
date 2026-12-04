import { Vector3 } from "./babylon";
import { backdrop, lightAt } from "./backdrop";
import type { Patch } from "./cast";
import { openingsInto, type Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { Officer } from "./officer";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How far off they are, and how near the ghost has to be. */
const NEAREST = 4;
const FURTHEST = 11;
const IN_REACH = 8;
/** How far from the doorway it stands, either side: framed by it, not in it. */
const INTO = 0.55;
const SPACE = 0.2;
/** Metres the real one has to be from it, so it isn't two of them side by side. */
const OTHERS_OFF = 6;
/** Less light than this on its front, or it's plain that it isn't them: nobody's face, nobody's badge. */
const DARK_FRONT = 0.15;
/** Light in the room behind it that makes it a shape cut out of a doorway, the way it's best seen. */
const AGAINST = 0.15;
/** Cosine of where they're already looking straight at it: it isn't there to be watched arriving. */
const DIRECT = 0.97;
/** Eyes and head, standing. */
const EYES = 1.7;
const HEAD = 1.62;

/** Seconds looked at before it steps back out of the doorway, and at most altogether. */
const SEEN_FOR = [1.2, 2.6];
const STAYS = [8, 13];
/** How near they can come, metres, and how far and fast it steps back. */
const NEAREST_LEFT = 2.6;
const STEPS_BACK = 1.6;
const STEP_SPEED = 1.1;
/** How likely its hand is up at the microphone on its shoulder, as if it was about to say something. */
const ON_THE_RADIO = 0.35;

export interface UniformPlan {
  room: Room;
  at: Vector3;
  /** The way it steps out of sight: back into the dark room, or aside out of the frame of a lit doorway, never toward them. */
  away: Vector3;
  /** Who they'd take it for: the other officer's number. */
  sign: string;
  /** Seen against light behind it, a shape cut out of it: a lit room through the doorway, or whatever else is lit back there. */
  against: "doorway" | "backdrop" | null;
  worth: number;
}

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);

/**
 * Playing together: the other officer, standing in a doorway in the dark (notes/multiplayer.md, The other officer). In the
 * frame of an open doorway the one it's after can see, with no light on its front, and with the real one well away and nowhere
 * they could see either it or each other. Best against a lit room behind, as the shape of somebody in a cap.
 */
export function planUniform(world: World, ghost: Vector3, patches: (room: Room) => Patch[]): UniformPlan | null {
  const { player, rooms } = world;
  const others = world.others();
  if (others.length === 0 || !world.isIndoors(player.position)) return null;
  // Seeing where the real one is, they'd know.
  if (others.some((o) => player.canSee(up(o.player.position, HEAD)))) return null;
  // In the doorway of a room beyond: just inside it when it's dark, or, when it's lit, just this side of it in the dark, so its
  // lamp doesn't light it and it's the shape of somebody against the light. Never in their own room, nor in a lit one.
  const options = rooms
    .filter((room) => room !== player.room)
    .flatMap((beyond) => openingsInto(world, beyond).map((o) => ({ link: o.link, beyond, inward: o.inward, away: beyond.lit ? o.along.scale(Math.random() < 0.5 ? 1 : -1) : o.inward, at: o.link.point.add(o.inward.scale(beyond.lit ? -INTO : INTO)) })))
    .map((o) => ({ ...o, at: new Vector3(o.at.x, 0, o.at.z) }))
    .filter((o) => world.isIndoors(o.at))
    .map((o) => ({ ...o, room: world.roomAt(o.at) }))
    .filter(({ room, at, link, beyond }) => {
      if (room === player.room || room.lit) return false;
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      if (distance < NEAREST || distance > FURTHEST || Vector3.Distance(at, up(ghost, 0)) > IN_REACH || !room.isClear(at, SPACE)) return false;
      const head = up(at, HEAD);
      if (!player.hasLineOfSight(head) || !player.hasLineOfSight(up(at, 1.0)) || player.isLighting(head)) return false;
      if (others.some((o) => Math.hypot(o.player.position.x - at.x, o.player.position.z - at.z) < OTHERS_OFF || o.player.canSee(head))) return false;
      const toward = player.position.subtract(at);
      toward.y = 0;
      const front = up(at, HEAD).add(toward.normalize().scale(0.8));
      // With a lit room at its back, the light coming out of that doorway is on its back, not its front.
      const before = beyond.lit ? (r: Room) => patches(r).filter((p) => p.link !== link) : patches;
      return lightAt(world, front, before) < DARK_FRONT;
    })
    .map(({ room, at, away, beyond }) => {
      const head = up(at, HEAD);
      // What's behind it as they see it, along their line of sight. The lit room counts only when that line goes on through the
      // doorway into it, so it's the lamp-lit room behind its head and shoulders, not a patch of floor or a wall beside the door.
      const way = head.subtract(player.position).normalize();
      const past = head.add(way.scale(1.5));
      const through = beyond.lit && world.isIndoors(past) && world.roomAt(past) === beyond && player.hasLineOfSight(past) && lightAt(world, past, patches) > AGAINST;
      const against: UniformPlan["against"] = through ? "doorway" : backdrop(world, head, patches) > AGAINST ? "backdrop" : null;
      const worth = (!player.canSee(head) ? 0.6 : player.isFacing(head, DIRECT) ? 0.3 : 1) * (against ? 1.5 : 1);
      return { room, at, away, against, worth, order: worth * (0.5 + Math.random()) };
    });
  const best = options.sort((a, b) => b.order - a.order)[0];
  if (!best) return null;
  // Taken for whichever of them is furthest off, and least likely to turn up beside it.
  const far = (o: (typeof others)[number]) => Math.hypot(o.player.position.x - best.at.x, o.player.position.z - best.at.z);
  const sign = others.reduce((a, b) => (far(b) > far(a) ? b : a)).sign;
  return { room: best.room, at: best.at, away: best.away, against: best.against, worth: Math.min(1, best.worth), sign };
}

/**
 * Stands in the doorway as the other officer would, with no light, and doesn't answer. Looked at a while, it steps back out of
 * sight the way it came, walking as an officer does. A light on it, or coming close, and there's nobody there.
 */
export class Uniform implements Glimpse {
  readonly kind = "uniform";
  readonly room: Room;
  readonly head: Vector3;
  seenFor = 0;
  /** A light went on it, or they came too close, and it wasn't there. */
  vanished = false;
  /** It stepped back out of sight. */
  steppedBack = false;
  private age = 0;
  private back = 0;
  private readonly seenAtMost = between(SEEN_FOR);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private decoy: Officer,
    readonly plan: UniformPlan,
  ) {
    this.room = plan.room;
    this.head = up(plan.at, HEAD);
    const toward = world.player.position.subtract(plan.at);
    // Turned to them, give or take, as somebody who's just looked in would be.
    const yaw = Math.atan2(toward.x, toward.z) + (Math.random() - 0.5) * 0.6;
    decoy.pose = { p: [plan.at.x, EYES, plan.at.z], yaw, pitch: 0.05, down: 0, light: 0, run: false, radio: Math.random() < ON_THE_RADIO, gone: false, n: 0 };
  }

  private get distance() {
    const p = this.world.player.position;
    return Math.hypot(p.x - this.plan.at.x, p.z - this.plan.at.z);
  }

  update(dt: number, looking: boolean) {
    const { world, decoy, plan } = this;
    const pose = decoy.pose;
    if (!pose) return false;
    this.age += dt;
    if (looking) this.seenFor += dt;
    // Light shows nobody there, and coming close does too.
    if (world.player.isLighting(this.head) || this.room.lit || this.distance < NEAREST_LEFT || !world.isIndoors(world.player.position)) {
      this.vanished = this.seenFor > 0 || world.player.canSee(this.head);
      return this.stop(), false;
    }
    // The real one coming into sight, theirs or its, would be two of them: gone at once. Coming near, it steps back out of the way.
    const others = world.others();
    if (others.some((o) => world.player.canSee(up(o.player.position, HEAD)) || o.player.canSee(this.head))) return this.stop(), false;
    const near = others.some((o) => Math.hypot(o.player.position.x - plan.at.x, o.player.position.z - plan.at.z) < OTHERS_OFF);
    if (!this.steppedBack && (near || this.seenFor > this.seenAtMost || this.age > this.stays)) this.steppedBack = true;
    if (this.steppedBack) {
      // Back out of the doorway, as somebody would, turning away to go.
      this.back = Math.min(STEPS_BACK, this.back + STEP_SPEED * dt);
      const at = plan.at.add(plan.away.scale(this.back));
      decoy.pose = { ...pose, p: [at.x, EYES, at.z], yaw: Math.atan2(plan.away.x, plan.away.z), radio: false };
      if (this.back >= STEPS_BACK || !world.player.canSee(up(at, HEAD))) return this.stop(), false;
    }
    return true;
  }

  stop() {
    this.decoy.pose = null;
  }
}
