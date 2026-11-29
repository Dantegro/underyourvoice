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
  /** How far over its neck is bent, to one side. */
  crane: number;
  /** How far its head hangs forward instead, in radians, when it's come at from the side. */
  bow?: number;
  /** How far its head can turn toward them, in radians. */
  turns: number;
  /** Faces the way the thing does, and not whoever's there. */
  fixed: boolean;
  /** Pale, so that it going dark would be seen even in the dark. */
  pale: boolean;
  /** Its arms are free to be held out. */
  reaches: boolean;
  /** What it stands on, if it's made small enough to fit above that. */
  stands?: number;
  /** It sits in the thing, which stays where it is. */
  sits?: boolean;
  /** How broad it is, against the usual. */
  girth?: number;
  /** How long it stays, against the usual. */
  stay?: number;
  /** And the most it stays altogether, on top of that. */
  lasts?: number;
}

const POSES: Record<Likeness["kind"], Pose> = {
  coat: { above: 0.1, crane: 0.42, turns: 0.55, fixed: true, pale: false, reaches: true, stay: 0.75, lasts: 0.85 },
  // Slighter than the rest (2026-11-29): smaller to fit above the washers, at full breadth it was a heavy-set thing in a nightgown.
  // Its head hangs less far forward than it did (0.9), which from the side was a headless hook.
  gown: { above: 0.2, crane: 0.75, bow: 0.6, turns: 0.5, fixed: false, pale: true, reaches: true, stands: 0.86, girth: 0.84 },
  covered: { above: 0.02, crane: 0.25, turns: 0.5, fixed: false, pale: true, reaches: false },
  chair: { above: 0.66, crane: 0.4, turns: 0.5, fixed: true, pale: true, reaches: false, sits: true },
  form: { above: 0.2, crane: 0.35, turns: 0.6, fixed: true, pale: false, reaches: true },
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
/** Cosine from the way the thing faces, past which it's come at from the side. From the passage, for the nightgown, and not the kitchen. */
const ASIDE = 0.94;
/** A lamp dimmer than this shows nothing. */
const DARK = 0.05;

/**
 * Their nerves making somebody of it (2026-11-29): how near it can be, how far off the middle of the view (cosine), how much of
 * somebody there is over it at most, how long that takes to come, how quick it's gone once looked at, and how long it lasts.
 */
const SEEMS_NEAREST = 2.2;
const SEEMS_ASIDE = 0.9;
// 0.28 to 0.45 changed nothing on screen over a dark coat (the stage, 2026-11-29).
const SEEMS = [0.5, 0.7];
const SEEMS_COMES = 0.7;
const SEEMS_GOES = 0.18;
const SEEMS_FOR = [1.4, 2.6];

/** Seconds of being stared at in the dark before it's gone, and of being seen with light on it. */
const STARED_AT = 4.2;
const CAUGHT = [1.6, 2.4];
/** Seconds its head takes to turn to them before it goes, with no light on it and with some, and how near has the same effect. */
const LOOKS_FOR = 1.6;
const LOOKS_LIT = 0.45;
/** And how long it goes on looking. */
const LOOKS_ON = 0.35;
const LOOKS_WITHIN = 1.1;
/** Sometimes it checks before that, a little way and back, while they aren't looking straight at it. */
const GLANCE_CHANCE = 0.4;
const GLANCES_AFTER = [3, 8];
const GLANCES_FOR = 1.8;
const GLANCES = 0.4;
/** How much of its neck's bend and bow comes out as it looks. */
const STRAIGHTENS = 0.5;
/** Seconds it stays once the light is back, and altogether. */
const LINGERS = [5, 9];
const STAYS = [16, 26];
/** It holds an arm out to whoever comes this near, and is gone if they come nearer still. */
const REACHES_WITHIN = 2;
const REACH = 1.25;
const REACHES_FOR = 0.9;
const REACHES_CHANCE = 0.2;
const REACHES_AFTER = 3;
const TOO_NEAR = 0.7;
/** How solid it is. All of it, down to the floor. */
const FIRM = 1;
const THINS = 0.22;
/** How often its eyes are open from the start, and its head turned already, as far as this. Then it never moves at all. */
const STARES_CHANCE = 0.4;
const STARES_ROUND = 0.9;
/** The light failing to cover it going, and how long it's dark. */
const FAILS = 0.12;
const GONE_DARK = 0.5;
/** How often it's done with their flashlight on, out of sight of it, and how much sooner it's gone then. */
const IN_LIGHT_CHANCE = 0.15;
const IN_LIGHT_HASTE = 0.5;

/** Something in the house shaped enough like a person, that can be taken away. */
export class Thing {
  private meshes: Mesh[];
  private readonly node: TransformNode;
  private swollen = 0;
  /** Where it is on the floor, and the way it faces. */
  readonly at: Vector3;
  readonly facing: Vector3;

  constructor(
    private world: World,
    readonly room: Room,
    readonly likeness: Likeness,
  ) {
    const node = (this.node = new TransformNode("likeness", world.scene));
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

  /** How tall the ghost would be, and how high its feet. */
  get stature() {
    const { above, stands } = this.pose;
    return stands === undefined ? 1 : (this.likeness.top + above - stands) / CROWN;
  }

  get lift() {
    return this.likeness.top + this.pose.above - CROWN * this.stature;
  }

  /** Where to look to see it. */
  get front() {
    const p = this.world.player.position;
    const at = new Vector3(this.at.x, this.lift + HEAD_HEIGHT * this.stature, this.at.z);
    return at.addInPlace(new Vector3(p.x - at.x, 0, p.z - at.z).normalize().scaleInPlace(CLEAR));
  }

  /** Somebody under it, or among it: how far it's out, as a share of its size. */
  swell(by: number) {
    if (by === this.swollen) return;
    this.swollen = by;
    this.node.scaling.set(1 + by, 1 + 0.35 * by, 1 + by);
  }

  set isThere(there: boolean) {
    if (this.pose.sits) return;
    for (const mesh of this.meshes) {
      mesh.setEnabled(there);
      // Counts as moving, so that its shadows are drawn again.
      mesh.computeWorldMatrix(true);
    }
  }
}

/** Their flashlight is off, or out for the moment, and there's nothing else to see the room by. */
export function isDarkFor(world: World, room: Room) {
  const { player } = world;
  return player.flashlight.intensity === 0 && isUnlit(world, room);
}

/** No lamp or lightning to see the room by, whatever their flashlight does. */
export function isUnlit({ weather }: World, room: Room) {
  return !room.lit && room.light.intensity < DARK && weather.flash < 0.1;
}

/** Everything the ghost can take the place of. */
export class Guises {
  readonly things: Thing[];

  constructor(private world: World) {
    this.things = [...world.house.kits].flatMap(([room, kit]) => kit.likenesses.map((l) => new Thing(world, room, l)));
  }

  /**
   * Something near the ghost, with everything dark, and how good a moment it is. Now and then with their flashlight on
   * too, if it's somewhere they can't see.
   */
  plan(from: Room, ghost: Vector3): { thing: Thing; worth: number } | null {
    const { house, player } = this.world;
    const inLight = player.flashlight.intensity > 0;
    if ((inLight && Math.random() >= IN_LIGHT_CHANCE) || !this.world.isIndoors(player.position)) return null;
    const joined = (a: Room, b: Room) => a === b || house.links.some((l) => l.rooms.includes(a) && l.rooms.includes(b));
    const options = this.things
      .filter((t) => !this.world.child?.isUnder(t) && joined(t.room, from) && Math.hypot(t.at.x - ghost.x, t.at.z - ghost.z) < IN_REACH)
      .filter((t) => isUnlit(this.world, t.room) && !(inLight && player.canSee(t.front)))
      .map((thing) => ({ thing, worth: this.worth(thing, joined(thing.room, player.room)), order: Math.random() }))
      .filter(({ worth }) => worth > 0);
    return options.sort((a, b) => b.worth * b.order - a.worth * a.order)[0] ?? null;
  }

  /**
   * Something near them in the dark, off to the side of where they're looking, for their nerves to make somebody of (`Seeming`).
   * The ghost has nothing to do with it.
   */
  seeming(): Thing | null {
    const { player } = this.world;
    if (!this.world.isIndoors(player.position)) return null;
    const options = this.things.filter((t) => {
      const distance = Math.hypot(t.at.x - player.position.x, t.at.z - player.position.z);
      if (distance < SEEMS_NEAREST || distance > FURTHEST || this.world.child?.isUnder(t) || !isUnlit(this.world, t.room) || player.isLighting(t.front)) return false;
      return player.canSee(t.front) && !player.isFacing(t.front, SEEMS_ASIDE);
    });
    return options[Math.floor(Math.random() * options.length)] ?? null;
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
 * In place of something, and as still as that was. It only takes its place, and only gives it back, in the dark or out of
 * sight. All that gives it away is that it's too dark, and too much like somebody, until its head turns, at the end. Or its eyes
 * are open from the start, and it never turns at all.
 */
export class Guise implements Glimpse {
  readonly kind = "guise";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private lit = 0;
  private stared = 0;
  private sinceLight = 0;
  /** How far its head has turned to them, for good, and into a glance. */
  private look = 0;
  private glance = 0;
  private reach = 0;
  private eyes = 0;
  private leaving = false;
  private readonly home: number;
  /** Its head hangs forward. Settled by where they are when it first comes into view. */
  private bows = false;
  private hasShown = false;
  /** Its head is bent to this side, if it isn't hung forward, and that arm is held out. */
  private readonly side = Math.random() < 0.5 ? 1 : -1;
  /** Its eyes are open and on them from the start, and it keeps still. */
  private readonly stares = Math.random() < STARES_CHANCE;
  /** How far round its head is, if it stares. */
  private readonly turned: number;
  private readonly glancesAfter = Math.random() < GLANCE_CHANCE ? between(GLANCES_AFTER) : Infinity;
  private readonly lingers: number;
  private readonly canReach = Math.random() < REACHES_CHANCE;
  private readonly caught: number;
  private readonly staredAt: number;
  private readonly stays: number;
  /** Their flashlight was on as it took the place, so it waits on the light coming back only once it's been out. */
  private hasBeenDark: boolean;

  constructor(
    private world: World,
    private figure: Figure,
    readonly thing: Thing,
  ) {
    const { pose, room, at, lift } = thing;
    this.room = room;
    // Taken in their light, it's gone sooner.
    const inLight = world.player.flashlight.intensity > 0;
    this.hasBeenDark = !inLight;
    const { stay: thingStay = 1, lasts = 1 } = pose;
    const stay = thingStay * (inLight ? IN_LIGHT_HASTE : 1);
    this.lingers = between(LINGERS) * stay;
    this.caught = between(CAUGHT) * stay;
    this.staredAt = STARED_AT * stay;
    this.stays = between(STAYS) * stay * lasts;
    this.home = pose.fixed ? Math.atan2(thing.facing.x, thing.facing.z) : this.towardPlayer;
    figure.root.position.set(at.x, lift, at.z);
    figure.stature = thing.stature;
    figure.girth = thing.pose.girth ?? 1;
    this.turned = this.stares ? this.turnWithin(STARES_ROUND) : 0;
    if (this.stares) this.eyes = 1;
    const floor = Math.max(0, -lift);
    const tail: Tail = [floor, floor + THINS];
    figure.show({ tail, firm: FIRM, still: true, eyes: true });
    this.settle();
    this.place();
    thing.isThere = false;
  }

  get head() {
    return this.thing.front;
  }

  private get towardPlayer() {
    const p = this.world.player.position;
    return Math.atan2(p.x - this.thing.at.x, p.z - this.thing.at.z);
  }

  /** How its head hangs, for as long as it's yet to be in view. */
  private settle() {
    if (this.hasShown) return;
    const { player } = this.world;
    const { at, facing, pose } = this.thing;
    const toPlayer = new Vector3(player.position.x - at.x, 0, player.position.z - at.z).normalize();
    this.bows = pose.bow !== undefined && Vector3.Dot(toPlayer, facing) < ASIDE;
    this.hasShown = player.canSee(this.head);
  }

  /** From the way it faces round to them, no further than that. */
  private turnWithin(most: number) {
    const off = this.towardPlayer - this.home;
    return clamp(Math.atan2(Math.sin(off), Math.cos(off)), most);
  }

  update(dt: number, looking: boolean) {
    const { player } = this.world;
    const { room, thing } = this;
    this.age += dt;
    this.settle();
    const distance = Math.hypot(player.position.x - thing.at.x, player.position.z - thing.at.z);
    if (looking) {
      const isLit = room.lit || player.isLighting(this.head);
      if (isLit) this.lit += dt;
      else this.stared += dt;
      // In the dark there's nothing to be sure of but its eyes.
      if (isLit || this.eyes > 0.6) this.seenFor += dt;
    } else {
      // Caught at it, it stops dead where it is.
      if (this.age > this.glancesAfter && !this.stares) this.glance = Math.min(1, this.glance + dt / GLANCES_FOR);
      const isReaching = this.canReach && !this.stares && thing.pose.reaches && this.age > REACHES_AFTER && distance < REACHES_WITHIN;
      this.reach = Math.min(1, Math.max(0, this.reach + (isReaching ? dt : -dt) / REACHES_FOR));
    }
    const isEnding =
      this.lit > this.caught - LOOKS_LIT - LOOKS_ON ||
      this.stared > this.staredAt - LOOKS_FOR - LOOKS_ON ||
      this.age > this.stays - LOOKS_FOR - LOOKS_ON ||
      distance < LOOKS_WITHIN;
    if (isEnding && !this.stares) this.look = Math.min(1, this.look + dt / (this.lit > 0 ? LOOKS_LIT : LOOKS_FOR));
    if (this.look > 0.3) this.eyes = Math.min(1, this.eyes + dt / (this.lit > 0 ? 0.15 : 0.8));
    // Back for good, and not for a moment in between.
    const isSteady = player.flashlightOn && player.flicker.level === 1;
    this.hasBeenDark ||= !isSteady;
    this.sinceLight = isSteady && this.hasBeenDark ? this.sinceLight + dt : 0;

    this.leaving ||=
      this.lit > this.caught ||
      this.stared > this.staredAt ||
      this.age > this.stays ||
      this.sinceLight > this.lingers ||
      room.lit ||
      distance < TOO_NEAR ||
      !this.world.isIndoors(player.position);
    if (this.leaving && this.giveBack()) return false;
    this.place();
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

  private place() {
    const { bows, figure, glance, home, look, reach, side, thing, turned } = this;
    const { crane, bow = 0, turns } = thing.pose;
    figure.eyesOpen = this.eyes;
    if (figure.root.rotation.y !== home) figure.root.rotation.y = home;
    const most = Math.max(look, GLANCES * Math.sin(Math.PI * glance) ** 2);
    const eased = most * most * (3 - 2 * most);
    // Only its head.
    const bent = 1 - STRAIGHTENS * eased;
    figure.pose(0, bows ? 0 : side * crane * bent, turned + this.turnWithin(turns) * eased, bows ? bow * bent : 0);
    figure.reach(side > 0 ? REACH * reach : 0, side > 0 ? 0 : REACH * reach);
  }
}

/**
 * Their nerves: for a moment, in the corner of the eye, the coat or the sheet has somebody in it. Faint, over the thing, which stays
 * where it is, and gone the moment it's looked at properly. Not the ghost, and not written down.
 */
export class Seeming implements Glimpse {
  readonly kind = "seeming";
  readonly isMistaken = true;
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private looked = 0;
  private reached = 0;
  private readonly most = between(SEEMS);
  private readonly lasts = between(SEEMS_FOR);

  constructor(
    world: World,
    private figure: Figure,
    readonly thing: Thing,
  ) {
    const { at, lift, pose, facing } = thing;
    this.room = thing.room;
    figure.root.position.set(at.x, lift, at.z);
    figure.stature = thing.stature;
    figure.girth = thing.pose.girth ?? 1;
    const p = world.player.position;
    figure.root.rotation.y = pose.fixed ? Math.atan2(facing.x, facing.z) : Math.atan2(p.x - at.x, p.z - at.z);
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * pose.crane * 0.7);
    const floor = Math.max(0, -lift);
    figure.show({ tail: [floor, floor + THINS], firm: 0, still: true });
    figure.eyesOpen = 0;
    figure.fade(0);
  }

  get head() {
    return this.thing.front;
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    // Looked at, it goes from however far it had come, never up first.
    if (looking && this.looked === 0) this.reached = Math.min(1, this.age / SEEMS_COMES);
    if (looking) {
      this.seenFor += dt;
      this.looked += dt;
    }
    const there = this.looked > 0 ? this.reached * Math.max(0, 1 - this.looked / SEEMS_GOES) : Math.min(1, this.age / SEEMS_COMES);
    this.figure.fade(this.most * there * there);
    if ((this.looked > 0 && there <= 0) || this.age > this.lasts) {
      this.figure.hide();
      return false;
    }
    return true;
  }
}
