import { Quaternion, TransformNode, Vector3, type Mesh } from "./babylon";
import { CROWN, HEAD_HEIGHT, type Figure, type Tail } from "./figure";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { Likeness } from "./kit";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));

/** How it takes the place of each kind of thing. */
interface Pose {
  /** How far its head comes above the top of the thing. */
  above: number;
  /** How far over its neck is bent. */
  crane: number;
  /** How far it can turn toward them, in radians. */
  turns: number;
  /** Faces the way the thing does, and not whoever's there. */
  fixed: boolean;
  /** Hangs, and swings a little. */
  swings: boolean;
  /** Pale, so that it going dark would be seen even in the dark. */
  pale: boolean;
  /** Its arms are free to be held out. */
  reaches: boolean;
}

const POSES: Record<Likeness["kind"], Pose> = {
  coat: { above: 0.1, crane: 0.42, turns: 0.8, fixed: true, swings: false, pale: false, reaches: true },
  gown: { above: 0.2, crane: 0.75, turns: 0.5, fixed: false, swings: true, pale: true, reaches: true },
  covered: { above: 0.02, crane: 0.25, turns: 0.6, fixed: false, swings: false, pale: true, reaches: false },
  chair: { above: 0.34, crane: 0.5, turns: 0.7, fixed: true, swings: false, pale: true, reaches: false },
};

/** How near they can be when it takes a thing's place, and how far off it's worth it. */
const NEAREST = 1.3;
const FURTHEST = 9;
/** How near the ghost has to be. */
const IN_REACH = 7;
/** Clear of the box that stands in for the thing, toward the player. */
const CLEAR = 0.42;
/** Cosine of looking right at it, when it would be seen to change. */
const DIRECT = 0.94;
/** A lamp dimmer than this shows nothing. */
const DARK = 0.05;

/** Seconds before it starts to stir, and then to have turned altogether. Only while nobody's looking. */
const STIRS_AFTER = [1.5, 4];
const STIRS_FOR = 2.6;
/** Seconds of being stared at in the dark before its eyes open all the same, and before it's gone. */
const OPENS = 1.3;
const STARED_AT = 3.4;
/** Seconds of being seen with light on it. */
const CAUGHT = [0.3, 0.5];
/** Seconds it stays once the light is back, and altogether. */
const LINGERS = 3;
const STAYS = [16, 26];
/** It holds an arm out to whoever comes this near, and is gone if they come nearer still. */
const REACHES_WITHIN = 2;
const REACH = 1.25;
const REACHES_FOR = 0.9;
const TOO_NEAR = 0.7;
/** How solid it is, so that it passes for cloth. */
const FIRM = 0.5;
/** With an arm out it has hands, and stands there. */
const STANDING: Tail = [-0.05, 0.3];
/** The light failing to cover it going, and how long it's dark. */
const FAILS = 0.12;
const GONE_DARK = 0.5;

/** Something in the house shaped enough like a person, that can be taken away. */
export class Thing {
  private meshes: Mesh[];
  /** Where it is on the floor, and the way it faces. */
  readonly at: Vector3;
  readonly facing: Vector3;

  constructor(
    private world: World,
    readonly room: Room,
    readonly likeness: Likeness,
  ) {
    const node = new TransformNode("likeness", world.scene);
    node.rotationQuaternion = new Quaternion();
    likeness.at.decompose(undefined, node.rotationQuaternion, node.position);
    this.at = node.position.clone();
    this.facing = Vector3.TransformNormal(Vector3.Forward(), likeness.at);
    this.meshes = likeness.own.build([room]);
    for (const mesh of this.meshes) mesh.parent = node;
    world.house.meshes.push(...this.meshes);
  }

  get pose() {
    return POSES[this.likeness.kind];
  }

  /** How high the ghost's feet would be. */
  get lift() {
    return this.likeness.top + this.pose.above - CROWN;
  }

  /** Where to look to see it. */
  get front() {
    const p = this.world.player.position;
    const at = new Vector3(this.at.x, this.lift + HEAD_HEIGHT, this.at.z);
    return at.addInPlace(new Vector3(p.x - at.x, 0, p.z - at.z).normalize().scaleInPlace(CLEAR));
  }

  set isThere(there: boolean) {
    for (const mesh of this.meshes) {
      mesh.setEnabled(there);
      // Counts as moving, so that its shadows are drawn again.
      mesh.computeWorldMatrix(true);
    }
  }
}

/** Their flashlight is off, or out for the moment, and there's nothing else to see the room by. */
function isDarkFor({ player, weather }: World, room: Room) {
  return player.flashlight.intensity === 0 && !room.lit && room.light.intensity < DARK && weather.flash < 0.1;
}

/** Everything the ghost can take the place of. */
export class Guises {
  readonly things: Thing[];

  constructor(private world: World) {
    this.things = [...world.house.kits].flatMap(([room, kit]) => kit.likenesses.map((l) => new Thing(world, room, l)));
  }

  /** Something near the ghost, with everything dark, and how good a moment it is. */
  plan(from: Room, ghost: Vector3): { thing: Thing; worth: number } | null {
    const { house, player } = this.world;
    if (player.flashlight.intensity > 0 || !this.world.isIndoors(player.position)) return null;
    const joined = (a: Room, b: Room) => a === b || house.links.some((l) => l.rooms.includes(a) && l.rooms.includes(b));
    const options = this.things
      .filter((t) => joined(t.room, from) && Math.hypot(t.at.x - ghost.x, t.at.z - ghost.z) < IN_REACH && isDarkFor(this.world, t.room))
      .map((thing) => ({ thing, worth: this.worth(thing, joined(thing.room, player.room)), order: Math.random() }))
      .filter(({ worth }) => worth > 0);
    return options.sort((a, b) => b.worth * b.order - a.worth * a.order)[0] ?? null;
  }

  private worth({ front, at, pose }: Thing, isNear: boolean) {
    const { player } = this.world;
    const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
    if (distance < NEAREST || distance > FURTHEST) return 0;
    // Best if they've yet to turn to it, or come in.
    if (!player.hasLineOfSight(front)) return isNear ? 0.4 : 0;
    if (!player.canSee(front)) return 1;
    return pose.pale || player.isFacing(front, DIRECT) ? 0 : 0.6;
  }
}

/**
 * In place of something, as it hung or stood there. It only takes its place, and only gives it back, in the dark or out of
 * sight. It never moves while it's being looked at, but for its eyes.
 */
export class Guise implements Glimpse {
  readonly kind = "guise";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private lit = 0;
  private stared = 0;
  private sinceLight = 0;
  private stir = 0;
  private reach = 0;
  private eyes = 0;
  private leaving = false;
  private readonly home: number;
  private readonly crane: number;
  /** It ends where the thing did. */
  private readonly hem: Tail;
  private readonly stirsAfter = between(STIRS_AFTER);
  private readonly caught = between(CAUGHT);
  private readonly stays = between(STAYS);

  constructor(
    private world: World,
    private figure: Figure,
    readonly thing: Thing,
  ) {
    const { pose, room, at, lift, likeness } = thing;
    this.room = room;
    this.home = pose.fixed ? Math.atan2(thing.facing.x, thing.facing.z) : this.towardPlayer;
    this.crane = pose.crane * (Math.random() < 0.5 ? 1 : -1);
    figure.root.position.set(at.x, lift, at.z);
    const hem = likeness.hem - lift;
    this.hem = [hem - 0.05, hem + 0.2];
    figure.show({ firm: FIRM });
    this.place(false);
    thing.isThere = false;
  }

  get head() {
    return this.thing.front;
  }

  private get towardPlayer() {
    const p = this.world.player.position;
    return Math.atan2(p.x - this.thing.at.x, p.z - this.thing.at.z);
  }

  update(dt: number, looking: boolean) {
    const { player } = this.world;
    const { room, thing } = this;
    this.age += dt;
    const distance = Math.hypot(player.position.x - thing.at.x, player.position.z - thing.at.z);
    if (looking) {
      const isLit = room.lit || player.isLighting(this.head);
      if (isLit) this.lit += dt;
      else this.stared += dt;
      // In the dark there's nothing to be sure of but its eyes.
      if (isLit || this.eyes > 0.6) this.seenFor += dt;
    } else {
      if (this.age > this.stirsAfter) this.stir = Math.min(1, this.stir + dt / STIRS_FOR);
      const isReaching = thing.pose.reaches && this.stir > 0.4 && distance < REACHES_WITHIN;
      this.reach = Math.min(1, Math.max(0, this.reach + (isReaching ? dt : -dt) / REACHES_FOR));
    }
    const isOpen = this.lit > 0 || this.stir > 0.6 || this.stared > OPENS;
    if (isOpen) this.eyes = Math.min(1, this.eyes + dt / (this.lit > 0 ? 0.12 : 0.9));
    // Back for good, and not for a moment in between.
    const isSteady = player.flashlightOn && player.flicker.level === 1;
    this.sinceLight = isSteady ? this.sinceLight + dt : 0;

    this.leaving ||=
      this.lit > this.caught ||
      this.stared > STARED_AT ||
      this.age > this.stays ||
      this.sinceLight > LINGERS ||
      room.lit ||
      distance < TOO_NEAR ||
      !this.world.isIndoors(player.position);
    if (this.leaving && this.giveBack()) return false;
    this.place(looking);
    return true;
  }

  /** Puts the thing back, now. */
  stop() {
    this.figure.hide();
    this.thing.isThere = true;
  }

  /** Once there's no light to see it by, or nobody looking. */
  private giveBack() {
    const { player } = this.world;
    const { room, thing } = this;
    const isOut = player.flashlight.intensity === 0 && (room.light.intensity < DARK || room.flicker.level === 0);
    const chest = thing.front.addInPlaceFromFloats(0, -0.5, 0);
    if (!isOut && (player.canSee(thing.front) || player.canSee(chest))) {
      if (player.flashlightOn && player.flicker.level === 1) player.flicker.start(FAILS, GONE_DARK);
      if (room.lit && room.flicker.level === 1) room.flicker.start(FAILS, GONE_DARK);
      return false;
    }
    this.stop();
    if (this.seenFor > 0) this.world.audio.swish(thing.front);
    return true;
  }

  private place(looking: boolean) {
    const { crane, figure, hem, home, reach, stir, thing } = this;
    figure.eyesOpen = this.eyes;
    if (looking) return;
    const { turns, swings } = thing.pose;
    const eased = stir * stir * (3 - 2 * stir);
    const off = this.towardPlayer - home;
    figure.root.rotation.y = home + clamp(Math.atan2(Math.sin(off), Math.cos(off)), turns) * eased;
    // Its head comes up, and a little too far.
    figure.pose(swings ? 0.035 * Math.sin(this.age * 1.4) : 0, crane * (1 - 1.35 * eased));
    figure.tail = [hem[0] + (STANDING[0] - hem[0]) * reach, hem[1] + (STANDING[1] - hem[1]) * reach];
    figure.reach(crane > 0 ? REACH * reach : 0, crane > 0 ? 0 : REACH * reach);
  }
}
