import { Vector3 } from "./babylon";
import { aheadOf } from "./afar";
import type { Door } from "./door";
import { CROOKED, HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import { isUnlit } from "./guise";
import type { Room } from "./house";
import { againstWalls, spots } from "./loom";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * Standing still in a corner or against a wall, already there when they come on it:
 * - `here`: in their own room, behind them or off where they aren't looking; in the dark, at the edge of their view too
 * - `door`: in a room they've just opened the shut door of
 * - `entry`: in a dark room they're about to walk into
 * - `ahead`: in a dark place ahead of them as they run
 */
export type WaitingWay = "here" | "door" | "entry" | "ahead";

export interface WaitingPlan {
  way: WaitingWay;
  room: Room;
  at: Vector3;
  /** No lamp on in its room when it was planned. */
  dark: boolean;
}

/** How near the ghost has to be already: it walks there, it doesn't jump. */
const IN_REACH = 7;
const SPACE = 0.28;
/** In their room: how near and how far. Nearer is somebody right behind them, further is only a figure across the room. */
const HERE = [2.5, 5];
/** In another room, from the doorway or from where they'll be. */
const BEYOND = [2, 8];
/** Cosine past which it's at the edge of their view rather than in it: 45 degrees off. */
const EDGE = Math.cos(Math.PI / 4);
/** Metres from a doorway, and metres a second toward it, to be on the way in. */
const THRESHOLD = 2.2;
const TOWARD = 0.6;
/** Running: how near the way they're going (cosine). */
const AHEAD_FIELD = 0.3;
/** How far into the room the doorway's eye is put, to see what they'll see from it. */
const STEP_IN = 0.6;
const EYE = 1.6;
/** Metres from a door's hinge that the leaf folds back over, open: nobody's seen behind it. */
const LEAF = 1.3;

/** How solid it is: an outline in the dark, more of it with a lamp on. */
const FIRM_DARK = 0.5;
const FIRM_LIT = 0.75;
/** Seconds to be all there when it can be seen arriving: only at the edge of their view in the dark. Otherwise it's there already. */
const COMES = 0.6;
/** Seconds for its eyes to open in the dark. */
const OPENS = 0.5;
/**
 * Seconds of a clear look before it's gone: with a lamp on in its room from the start, and in the dark, by an outline and
 * eyes. A flashlight held on it ends it sooner than the dark does, a lamp switched on at once.
 */
const SEEN_LIT = { here: 0.3, door: 0.25, entry: 0.3, ahead: 0.3 };
const SEEN_DARK = [1, 1.6];
const FLASHED = 0.25;
/** Cosine of looking straight at it, for a look in the dark that the game wouldn't count as seeing it. */
const STARED = Math.cos(0.38);
/** Seconds it waits for them, unseen, by way. Running, it waits in the dark ahead for them to come through. */
const STAYS = { here: [7, 9], door: [10, 13], entry: [16, 20], ahead: [16, 20] };
/** Nearer than this and it's gone at once: it isn't somebody to walk into. */
const TOO_NEAR = 1.6;
/** Further off than this, they've gone another way. */
const LEFT = 14;
/** Seconds to be gone. A lamp switched on, or walking into it, and it's gone that frame. */
const GOES = 0.12;
/** In their room, how often a board takes its weight first, and when. Something to turn round for. */
const CREAKS = 0.4;
const CREAK_AFTER = [0.6, 1.5];

const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);
const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const centre = (room: Room) => new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);

/** Corners first, then along the walls: never the open middle of a room. */
const placesIn = (room: Room) => [...spots(room), ...againstWalls(room)].filter((at) => room.isClear(at, SPACE));

/** 0 at the side of its room nearest `from`, 1 at the back. */
function backOf({ minX, maxX, minZ, maxZ }: Room, at: Vector3, from: Vector3) {
  const x = Math.min(maxX, Math.max(minX, from.x));
  const z = Math.min(maxZ, Math.max(minZ, from.z));
  return Math.min(1, Math.hypot(at.x - x, at.z - z) / Math.hypot(maxX - minX, maxZ - minZ));
}

/** Where they'd stand in a doorway into `room`, at eye height, a step in. */
function doorwayEye(point: Vector3, room: Room) {
  const into = centre(room).subtract(point);
  into.y = 0;
  into.normalize();
  return new Vector3(point.x + into.x * STEP_IN, EYE, point.z + into.z * STEP_IN);
}

type Pick = { at: Vector3; order: number };
const best = (picks: Pick[]) => picks.sort((a, b) => b.order - a.order)[0]?.at ?? null;

/**
 * In their room, for them to turn round to. With a lamp on, only out of their sight; in the dark, out of sight or at the edge
 * of their view, and never in the beam. It must be somewhere they could see from where they are, or turning finds nothing.
 */
export function planHere(world: World, ghost: Vector3, light: (head: Vector3) => number): WaitingPlan | null {
  const { player } = world;
  if (!world.isIndoors(player.position)) return null;
  const room = player.room;
  const dark = isUnlit(world, room);
  const at = best(
    placesIn(room).flatMap((at) => {
      const distance = flat(at, player.position);
      if (distance < HERE[0] || distance > HERE[1] || Vector3.Distance(at, ghost) > IN_REACH) return [];
      const head = up(at, HEAD_HEIGHT);
      const chest = up(at, 1.1);
      if (!player.hasLineOfSight(head) || !player.hasLineOfSight(chest)) return [];
      if (player.isLighting(head) || player.isLighting(chest)) return [];
      const unseen = !player.canSee(head) && !player.canSee(chest);
      const atEdge = dark && player.canSee(head) && !player.isFacing(head, EDGE);
      if (!unseen && !atEdge) return [];
      return [{ at, order: (dark ? 1 - Math.min(1, light(head)) : 0) + 0.3 * (distance / HERE[1]) + Math.random() }];
    }),
  );
  return at && { way: "here", room, at, dark };
}

/** Behind the door they've just opened, where they'll see it from the doorway once it's open. */
export function planBehindDoor(world: World, ghost: Vector3, door: Door, light: (head: Vector3) => number): WaitingPlan | null {
  const { player } = world;
  const room = door.rooms[0] === player.room ? door.rooms[1] : door.rooms[0];
  if (!door.rooms.includes(player.room)) return null;
  const eye = doorwayEye(door.spec.point, room);
  const at = beyond(world, room, eye, ghost, light);
  return at && { way: "door", room, at, dark: isUnlit(world, room) };
}

/** In a dark room they're about to walk into through an open doorway, where they'll see it from the doorway. */
export function planEntry(world: World, ghost: Vector3, light: (head: Vector3) => number): WaitingPlan | null {
  const { player, house, doors } = world;
  if (!world.isIndoors(player.position)) return null;
  for (const link of house.links) {
    if (!link.rooms.includes(player.room) || flat(link.point, player.position) > THRESHOLD) continue;
    const room = link.rooms[0] === player.room ? link.rooms[1] : link.rooms[0];
    if (!isUnlit(world, room)) continue;
    const door = doors.find((d) => d.rooms.includes(room) && d.rooms.includes(player.room) && flat(d.spec.point, link.point) < 0.5);
    if (door && !door.isOpen) continue;
    const to = link.point.subtract(player.position);
    to.y = 0;
    const going = Vector3.Dot(player.pace, to.normalize()) > TOWARD;
    if (!going && !player.isFacing(up(link.point, EYE), 0.8)) continue;
    const at = beyond(world, room, doorwayEye(link.point, room), ghost, light);
    if (at) return { way: "entry", room, at, dark: true };
  }
  return null;
}

/**
 * Running, somewhere dark they'll have a clear look at in a moment, the way they're going, and can't see yet: their own room
 * further on, if it's a passage, or the rooms off it. Lit places only now and then.
 */
export function planAhead(world: World, ghost: Vector3, light: (head: Vector3) => number): WaitingPlan | null {
  const { player, house } = world;
  const eye = aheadOf(world);
  if (!eye) return null;
  const heading = player.pace.normalizeToNew();
  heading.y = 0;
  const there = world.roomAt(eye);
  const rooms = [there, ...house.links.filter((l) => l.rooms.includes(there)).map((l) => (l.rooms[0] === there ? l.rooms[1] : l.rooms[0]))];
  const picks = [...new Set(rooms)].flatMap((room) => {
    const dark = isUnlit(world, room);
    return placesIn(room).flatMap((at) => {
      const distance = flat(at, eye);
      if (distance < HERE[0] || distance > 9 || Vector3.Distance(at, ghost) > IN_REACH + 1) return [];
      const head = up(at, HEAD_HEIGHT);
      if (player.canSee(head)) return [];
      const way = head.subtract(eye);
      way.y = 0;
      if (Vector3.Dot(way.normalize(), heading) < AHEAD_FIELD) return [];
      if (!player.hasLineOfSight(head, eye) || !player.hasLineOfSight(up(at, 1.1), eye)) return [];
      return [{ at, room, dark, order: (dark ? 1 : 0.3) * (1 + backOf(room, at, eye) + (dark ? 1 - Math.min(1, light(head)) : 0) + Math.random()) }];
    });
  });
  const pick = picks.sort((a, b) => b.order - a.order)[0];
  return pick ? { way: "ahead", room: pick.room, at: pick.at, dark: pick.dark } : null;
}

/**
 * A corner or wall of `room` that `eye` will see, out of their sight now, near enough the ghost, and not where a door folds
 * back. The back of the room first.
 */
function beyond(world: World, room: Room, eye: Vector3, ghost: Vector3, light: (head: Vector3) => number) {
  const { player, doors } = world;
  const hinges = doors.filter((d) => d.rooms.includes(room)).map((d) => new Vector3(d.spec.x, 0, d.spec.z));
  return best(
    placesIn(room).flatMap((at) => {
      const distance = flat(at, eye);
      if (distance < BEYOND[0] || distance > BEYOND[1] || Vector3.Distance(at, ghost) > IN_REACH) return [];
      if (hinges.some((h) => flat(at, h) < LEAF)) return [];
      const head = up(at, HEAD_HEIGHT);
      if (player.canSee(head) || !player.hasLineOfSight(head, eye) || !player.hasLineOfSight(up(at, 1.1), eye)) return [];
      return [{ at, order: 1.5 * backOf(room, at, eye) + 1 - Math.min(1, light(head)) + Math.random() }];
    }),
  );
}

/** Stands where it was put and looks at them. Gone at once if a lamp goes on, soon in their flashlight, in a moment if looked at. */
export class Waiting implements Glimpse {
  readonly kind = "waits";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private flashed = 0;
  private stared = 0;
  private gone = 0;
  private leaving = false;
  private readonly litFirst: boolean;
  private readonly comes: number;
  private readonly stays: number;
  private readonly seenAtMost: number;
  private creakAt: number | null;

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: WaitingPlan,
  ) {
    const { player } = world;
    this.room = plan.room;
    this.litFirst = !isUnlit(world, plan.room);
    this.comes = player.canSee(this.headAt) ? COMES : 0;
    this.stays = between(STAYS[plan.way]);
    this.seenAtMost = this.litFirst ? SEEN_LIT[plan.way] : between(SEEN_DARK);
    this.creakAt = plan.way === "here" && this.comes === 0 && Math.random() < CREAKS ? between(CREAK_AFTER) : null;
    figure.root.position.copyFrom(plan.at);
    figure.face(player.position.subtract(plan.at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.4 + 1.2 * Math.random()));
    figure.stature = 0.98 + Math.random() * 0.14;
    figure.show({ firm: this.litFirst ? FIRM_LIT : FIRM_DARK, small: figure.maySmall() });
    figure.fade(this.comes ? 0 : 1);
    figure.eyesOpen = this.litFirst ? 1 : 0;
  }

  get head() {
    return this.figure.head;
  }

  private get headAt() {
    return up(this.plan.at, HEAD_HEIGHT);
  }

  update(dt: number, looking: boolean) {
    const { figure, room, world, plan } = this;
    const { player } = world;
    this.age += dt;
    const there = this.comes ? Math.min(1, this.age / this.comes) : 1;
    if (looking && there === 1) this.seenFor += dt;
    // Held in the beam, not brushed past by it.
    if (looking && player.isLighting(this.head)) this.flashed += dt;
    // In the dark, its eyes and outline are there to be stared at further off than anything's counted as seen.
    if (there === 1 && player.isFacing(this.head, STARED) && player.hasLineOfSight(this.head)) this.stared += dt;
    if (this.creakAt !== null && this.age >= this.creakAt) {
      this.creakAt = null;
      if (this.seenFor === 0) world.audio[this.figure.small ? "smallStep" : "ghostStep"](plan.at);
    }
    const distance = flat(plan.at, player.position);
    if (!this.litFirst && room.lit) return this.end();
    if (distance < TOO_NEAR) return this.end();
    if (!this.leaving) {
      const seenEnough = Math.max(this.seenFor, this.stared) > this.seenAtMost || this.flashed > FLASHED;
      const walkedIn = plan.way === "door" && this.litFirst && player.room === room;
      const leftHere = plan.way === "here" && player.room !== room;
      const wentOff = distance > LEFT || !world.isIndoors(player.position);
      this.leaving = seenEnough || walkedIn || leftHere || wentOff || this.age > this.stays;
    }
    if (this.leaving) this.gone += dt;
    if (this.gone > GOES) return this.end();
    figure.fade(there * (1 - this.gone / GOES));
    if (!this.litFirst) figure.eyesOpen = Math.min(1, Math.max(0, (this.age - this.comes) / OPENS));
    return true;
  }

  private end() {
    this.figure.hide();
    return false;
  }
}
