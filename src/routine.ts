import { Vector3 } from "./babylon";
import { FROM_GROUND, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import type { Link, Room } from "./house";
import { shuffled } from "./vary";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far in from the glass, or the wall, it stands, and how far from a doorway. */
const FROM_WINDOW = 0.5;
const FROM_WALL = 0.45;
const FROM_DOORWAY = 0.6;
/** Places along the walls to try, and how much better a window is than one more doorway to be seen through. */
const WALL_TRIES = 40;
const WINDOW_WORTH = 1;
/** How far into the next room it has to be seen from, and how far inside a doorway's edges. */
const VIEWED_FROM = 2.5;
const DOORWAY_EDGE = 0.12;
/** How far off the player can be, and how far it walks to get there. */
const NEAREST = 3;
const FURTHEST = 12;
const WALK = [1.6, 3.5];
/** Metres per second: quicker than anybody walks about their own house, as if it had somewhere to be, and at full speed from the first step to the last. */
const SPEED = 1.6;
/** How far its head hangs, walking, at a window and at a wall. */
// Less than it was (0.3 and 0.5, 2026-11-29): seen from the side, a head hung that far forward made a hook of it, and goofy.
const BOWED = { walking: 0.18, window: 0.08, wall: 0.35 };
const FIRM = 0.75;
/** Seconds to come and go, and to go once they're nearly on it. */
const FADES = 0.35;
const GOES_QUICKLY = 0.25;
const TOO_NEAR = 2.5;
/** Seconds it stands there, and it turns from the way it walked to the way it faces. */
const STANDS = [2, 3.5];
const SETTLES = 0.6;
/** Once they've had a good look, it isn't there at the next: seconds of not looking that takes. */
const SEEN = 0.25;
const LOOKED_AWAY = 0.35;
/** The turn: seconds watched before it stops, of its head coming round, holding, its body following, and looking at them. */
const WATCHED = 0.6;
const HEAD_ROUND = 0.9;
const HELD = 0.5;
const BODY_ROUND = 0.7;
const LOOKS = 1.1;
const NECK = 1.2;
/** Reused each frame: just above its feet. */
const FEET = new Vector3();
/** Reused each frame it walks. */
const TO = new Vector3();

/** Where it goes each time, chosen once a visit: to look out of a window, or to stand facing a wall. */
export interface RoutinePlace {
  room: Room;
  at: Vector3;
  facing: Vector3;
  window: boolean;
}

export interface RoutinePlan {
  place: RoutinePlace;
  from: Vector3;
  /** Where to look to see it. */
  seen: Vector3;
}

/**
 * A window in the room, or else a stretch of wall that isn't a doorway, that can be seen from the next room through a doorway.
 * Windows for preference, and the more doorways it can be seen through the better. Worked out from the plan, since doors may be
 * shut just now: when they are, it's out of sight anyway.
 */
export function chooseRoutinePlace(world: World, room: Room): RoutinePlace | null {
  const links = world.house.links.filter((l) => l.rooms.includes(room));
  const isByDoorway = (p: Vector3) => links.some((l) => Math.hypot(l.point.x - p.x, l.point.z - p.z) < l.width / 2 + FROM_DOORWAY);
  const candidates: { at: Vector3; facing: Vector3; window: boolean }[] = [];
  for (const w of world.windows.filter((w) => w.spec.room === room)) {
    const facing = new Vector3(w.outside.x - w.center.x, 0, w.outside.z - w.center.z).normalize();
    candidates.push({ at: new Vector3(w.center.x, 0, w.center.z).subtractInPlace(facing.scale(FROM_WINDOW)), facing, window: true });
  }
  for (let i = 0; i < WALL_TRIES; i++) {
    const p = room.randomPoint();
    const sides = [
      { d: p.x - room.minX, facing: new Vector3(-1, 0, 0) },
      { d: room.maxX - p.x, facing: new Vector3(1, 0, 0) },
      { d: p.z - room.minZ, facing: new Vector3(0, 0, -1) },
      { d: room.maxZ - p.z, facing: new Vector3(0, 0, 1) },
    ];
    const wall = sides.sort((a, b) => a.d - b.d)[0];
    const at = p.add(wall.facing.scale(wall.d - FROM_WALL));
    at.y = 0;
    candidates.push({ at, facing: wall.facing, window: false });
  }
  let best: (RoutinePlace & { worth: number }) | null = null;
  for (const c of shuffled(candidates)) {
    if (!room.isClear(c.at, 0.3) || isByDoorway(c.at)) continue;
    const views = links.filter((l) => isSeenThrough(room, l, c.at)).length;
    if (views === 0) continue;
    const worth = views + (c.window ? WINDOW_WORTH : 0) + Math.random() * 0.5;
    if (!best || worth > best.worth) best = { room, ...c, worth };
  }
  return best;
}

/** It can be seen from a few steps into the room beyond a doorway, through the doorway, past whatever's in the room. */
function isSeenThrough(room: Room, link: Link, at: Vector3) {
  const other = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
  const acrossX = room.maxX <= other.minX || room.minX >= other.maxX;
  const [axis, side] = acrossX ? (["x", "z"] as const) : (["z", "x"] as const);
  const out = Math.sign(other.minX + other.maxX - room.minX - room.maxX) * (acrossX ? 1 : 0) + Math.sign(other.minZ + other.maxZ - room.minZ - room.maxZ) * (acrossX ? 0 : 1);
  const from = link.point.clone();
  from[axis] += out * VIEWED_FROM;
  const t = (link.point[axis] - from[axis]) / (at[axis] - from[axis]);
  if (!(t > 0 && t < 1)) return false;
  const crosses = from[side] + t * (at[side] - from[side]);
  if (Math.abs(crosses - link.point[side]) > link.width / 2 - DOORWAY_EDGE) return false;
  for (let s = t + 0.1; s < 0.95; s += 0.1) if (!room.isClear(Vector3.Lerp(from, at, s), 0.15)) return false;
  return true;
}

/** From somewhere else in the room, preferably out of the player's sight, to there, with them able to see it get there. */
export function planRoutine(world: World, place: RoutinePlace): RoutinePlan | null {
  const { player } = world;
  const { room, at } = place;
  if (player.room === room || !world.isIndoors(player.position)) return null;
  const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
  if (distance < NEAREST || distance > FURTHEST) return null;
  const seen = at.add(new Vector3(0, 1.5, 0));
  if (!player.hasLineOfSight(seen)) return null;
  let best: { from: Vector3; worth: number } | null = null;
  for (let i = 0; i < 16; i++) {
    const from = room.randomPoint();
    const walk = Math.hypot(from.x - at.x, from.z - at.z);
    if (walk < WALK[0] || walk > WALK[1]) continue;
    // Nothing in its way: it walks straight there.
    if (![0, 0.25, 0.5, 0.75].every((t) => room.isClear(Vector3.Lerp(from, at, t), 0.25))) continue;
    // Better come from out of their sight, as if it had been going about all along.
    const worth = (player.hasLineOfSight(from.add(new Vector3(0, 1.5, 0))) ? 0 : 1) + Math.random() * 0.5;
    if (!best || worth > best.worth) best = { from, worth };
  }
  return best ? { place, from: best.from, seen } : null;
}

/**
 * Going about whatever it does, with no idea anybody's there: across its room to the same window or the same wall, each time,
 * and standing there with its back to them. Seen, it doesn't run: at the next look it just isn't there. Once a visit, when it's
 * been watched doing this before, it stops, and its head comes round, and then the rest of it.
 */
export class Routine implements Glimpse {
  readonly kind = "routine";
  readonly room: Room;
  seenFor = 0;
  /** It turned, and looked at them. */
  turned = false;
  private at: Vector3;
  private age = 0;
  private stood = 0;
  private arrived = false;
  private gone = 0;
  private goes = FADES;
  private away = 0;
  private watched = 0;
  private turning: number | null = null;
  private startYaw = 0;
  private readonly stands = between(STANDS);

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: RoutinePlan,
    /** It's time for it to know they're there. */
    private turns: boolean,
  ) {
    this.room = plan.place.room;
    this.at = plan.from.clone();
    figure.root.position.copyFrom(this.at);
    figure.face(plan.place.at.subtract(plan.from));
    figure.pose(0, 0, 0, BOWED.walking);
    figure.show({ tail: FROM_GROUND, firm: FIRM, small: figure.maySmall() });
    figure.fade(0);
    figure.eyesOpen = 0;
  }

  get head() {
    return this.figure.head;
  }

  /** Where it was left. */
  get end() {
    return this.at;
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    if (looking) this.seenFor += dt;
    if (this.turning !== null) return this.turn(dt);
    if (this.arrived) this.stand(dt);
    else this.walk(dt);
    if (this.arrived && this.turns) {
      this.watched = looking ? this.watched + dt : Math.max(0, this.watched - dt);
      if (this.watched > WATCHED) {
        this.turning = 0;
        this.startYaw = this.figure.root.rotation.y;
        return true;
      }
    }
    // Seen, and then not looked at: it isn't there. Out of sight, and not only off the middle of the view: it doesn't go while it's on screen.
    const isOut = this.seenFor > SEEN && !looking && !this.world.player.canSee(this.head) && !this.world.player.canSee(FEET.set(this.at.x, this.at.y + 0.3, this.at.z));
    this.away = isOut ? this.away + dt : 0;
    if (this.away > LOOKED_AWAY) return this.finish();
    const { player } = this.world;
    const isNear = player.room === this.room || Math.hypot(player.position.x - this.at.x, player.position.z - this.at.z) < TOO_NEAR;
    if (isNear) this.goes = Math.min(this.goes, GOES_QUICKLY);
    if (isNear || this.stood > this.stands) this.gone += dt;
    this.figure.fade(clamp(Math.min(1, this.age / FADES) - this.gone / this.goes));
    return this.gone < this.goes || this.finish();
  }

  stop() {
    this.figure.hide();
  }

  private walk(dt: number) {
    const { figure, plan } = this;
    const to = plan.place.at.subtractToRef(this.at, TO);
    to.y = 0;
    const step = SPEED * dt;
    if (to.length() <= step) {
      this.at.copyFrom(plan.place.at);
      this.arrived = true;
      this.startYaw = figure.root.rotation.y;
    } else this.at.addInPlace(to.normalize().scaleInPlace(step));
    figure.root.position.copyFrom(this.at);
  }

  /** Turning from the way it came to the window or the wall, and then only standing there. */
  private stand(dt: number) {
    const { figure, plan } = this;
    this.stood += dt;
    const settled = smooth(clamp(this.stood / SETTLES));
    const facing = Math.atan2(plan.place.facing.x, plan.place.facing.z);
    const yaw = this.startYaw + wrap(facing - this.startYaw) * settled;
    if (yaw !== figure.root.rotation.y) figure.root.rotation.y = yaw;
    const bow = plan.place.window ? BOWED.window : BOWED.wall;
    figure.pose(0, 0, 0, BOWED.walking + (bow - BOWED.walking) * settled);
  }

  /** Its head comes round as far as a neck goes, holds, and then the rest of it turns too. Then the lights fail. */
  private turn(dt: number) {
    const { figure, world, plan } = this;
    const { player } = world;
    this.turning! += dt;
    const t = this.turning!;
    const toThem = Math.atan2(player.position.x - this.at.x, player.position.z - this.at.z);
    const body = smooth(clamp((t - HEAD_ROUND - HELD) / BODY_ROUND));
    const yaw = this.startYaw + wrap(toThem - this.startYaw) * body;
    if (yaw !== figure.root.rotation.y) figure.root.rotation.y = yaw;
    const head = smooth(clamp(t / HEAD_ROUND));
    const bow = plan.place.window ? BOWED.window : BOWED.wall;
    figure.pose(0, 0, Math.max(-NECK, Math.min(NECK, wrap(toThem - yaw))) * head, bow * (1 - head));
    if (!this.turned && t > HEAD_ROUND * 0.6) {
      this.turned = true;
      figure.eyesOpen = 1;
    }
    if (t < HEAD_ROUND + HELD + BODY_ROUND + LOOKS) return true;
    player.flicker.start(0.1, 0.4);
    if (this.room.lit) this.room.flicker.start(0.1, 0.4);
    return this.finish();
  }

  private finish() {
    this.figure.hide();
    return false;
  }
}
