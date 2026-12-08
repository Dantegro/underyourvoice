import { Vector3 } from "./babylon";
import { isLookedAt } from "./glimpse";
import { PASSAGES, type Link, type Room } from "./house";
import type { World } from "./world";

/**
 * Its shadow thrown through a lit doorway (2026-11-29). A lamp next door lays a patch of light across the floor and up the wall
 * of where they are (`spill.ts`), and it walks between that lamp and the doorway, so its shadow crosses the patch: drawn into
 * the light's own picture of the opening, so it's stretched and placed as the lamp would really throw it. In a passage that
 * patch is at the edge of what they see while they look down it, which is what it's for. It's really in there.
 */

/** What stands in a lamp's way, for `spill.ts` to draw into the light it throws through a doorway. */
export interface Caster {
  /** Whose lamp. */
  lamp: Room;
  /** Its feet. */
  at: Vector3;
  /** 0..1, how much of it there is. */
  strength: number;
  /** Somebody's shape, or only something dark that went past the lamp. */
  isShape: boolean;
}

/** A doorway's light that's falling where they are: which doorway, whose lamp, how bright. */
export interface Patch {
  link: Link;
  lamp: Room;
  level: number;
}

interface Plan {
  lamp: Room;
  into: Room;
  link: Link;
  from: Vector3;
  to: Vector3;
  /** Where in the room they are the light falls, to look at. */
  look: Vector3;
  isShape: boolean;
  /** How far along it stops, 0..1, and for how long; null if it doesn't. */
  stopAt: number | null;
  stopFor: number;
  /** Times it goes across: pacing is back and forth. */
  legs: number;
  speed: number;
  /** Their stepping into its light puts its lamp out. */
  isSpite: boolean;
}

/** Less than this of a doorway's light on their floor and there's nothing for a shadow to cross. */
const LEAST_LEVEL = 0.05;
/**
 * Where across the room it walks, as a share of the way from the lamp to the doorway, and how far either side. A lamp hangs
 * above head height, so only near the doorway does its shadow reach out through it and up the wall across: nearer the lamp
 * it falls on the floor of its own room.
 */
const ALONG = [0.62, 0.8];
const SPITE_ALONG = 0.84;
const HALF_WALK = 0.9;
/** Metres from the patch they may be, and how far across their room it's looked for on a wall. */
const NEAREST = 1.2;
const FURTHEST = 8;
const FALLS = 3;
/** Metres a second. Grieving, it goes slower. */
const SPEED = 1.3;
const SLOW = 0.9;
/** Seconds to come into the light and go from it. */
const FADE = 0.3;
/** How often it's somebody's shape rather than only something dark going past. Stopping, it always is. */
const SHAPE = 0.4;
/** From the second stage, how often it stops in the light, and for how long. */
const STOPS = 0.35;
const STOPS_FOR = [1.5, 3];
/** By why it's still here: waiting to be found, standing in their way. */
const WAITS_FOR = [2, 4];
const SPITE_FOR = [3, 6];
const SPITE_NEAR = 1.3;
/** Grieving, the pause between going one way and coming back. */
const TURNS_FOR = 0.8;
/** Metres either side of the line from the lamp to the doorway that its shadow is still in the opening. */
const IN_LINE = 0.45;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * Looking for them (2026-12-08), its shadow is where it really is: walking between a lit lamp and the doorway into their room, it's
 * thrown through, and standing still it's thrown nowhere, as there's nothing moving to catch the eye. So a lamp left on next door shows
 * them where it is, and the dark they hide in shows them nothing. Seconds to come and go.
 */
const SEARCH_FADE = 0.35;
/**
 * How far from the line from the lamp to the doorway's middle it still stands in that light: half its body, and the doorway's light
 * spreads to half the opening by the time it gets there, so the wedge from the bulb through the door.
 */
const BODY_HALF = 0.28;
const DOOR_HALF = 0.45;

export class Cast {
  caster: Caster | null = null;
  /** Set by `spill.ts`: the doorways' light falling in a room now, straight from a lamp. */
  patches: (into: Room) => Patch[] = () => [];
  planned: Plan | null = null;
  seenFor = 0;
  private run: Plan | null = null;
  private age = 0;
  /** Metres walked, all legs. */
  private walked = 0;
  private stopped = 0;
  private turned = 0;
  private hasStopped = false;
  private ending = 0;
  private readonly head = new Vector3();

  constructor(private world: World) {}

  get isShowing() {
    return this.run !== null;
  }

  get room() {
    return this.run?.lamp;
  }

  get isShape() {
    return this.run?.isShape ?? false;
  }

  get into() {
    return this.run?.into;
  }

  get look() {
    return this.run?.look;
  }

  get isPassage() {
    return this.run ? PASSAGES.includes(this.run.into.name) : false;
  }

  /** A lit room next to theirs whose light falls where they can see it, and somewhere in it to walk across that light, out of their sight. */
  plan(near: Vector3, haunting: string): Plan | null {
    const { player } = this.world;
    this.planned = null;
    if (!this.world.isIndoors(player.position)) return null;
    const into = player.room;
    for (const { link, lamp, level } of this.patches(into)) {
      if (level < LEAST_LEVEL || lamp.shining < 0.5 || lamp === into) continue;
      if (Math.hypot(link.point.x - near.x, link.point.z - near.z) > 10) continue;
      const bulb = lamp.light.position;
      const toDoor = new Vector3(link.point.x - bulb.x, 0, link.point.z - bulb.z);
      const reach = toDoor.length();
      if (reach < 1.2) continue;
      toDoor.scaleInPlace(1 / reach);
      const isSpite = haunting === "spiteful";
      const t = isSpite ? SPITE_ALONG : between(ALONG);
      const middle = new Vector3(bulb.x + toDoor.x * reach * t, 0, bulb.z + toDoor.z * reach * t);
      if (!lamp.contains(middle, -0.3)) continue;
      // Not seen through the doorway, or it's a shadow with an empty room beside it.
      if (player.hasLineOfSight(middle.add(new Vector3(0, 1.6, 0)))) continue;
      const across = new Vector3(-toDoor.z, 0, toDoor.x);
      let half = HALF_WALK;
      while (half > 0.4 && !(lamp.contains(middle.add(across.scale(half)), -0.3) && lamp.contains(middle.subtract(across.scale(half)), -0.3))) half -= 0.1;
      if (half <= 0.4) continue;
      const ends = [middle.add(across.scale(half)), middle.subtract(across.scale(half))];
      if (ends.some((end) => player.hasLineOfSight(end.add(new Vector3(0, 1.6, 0))))) continue;
      if (Math.random() < 0.5) ends.reverse();
      // Where its light lands where they are: up the wall across from the doorway, or on the floor if that's far.
      let falls = 0.3;
      while (falls < FALLS && into.contains(new Vector3(link.point.x + toDoor.x * falls, 0, link.point.z + toDoor.z * falls), -0.05)) falls += 0.1;
      const onWall = falls < FALLS;
      const look = new Vector3(link.point.x + toDoor.x * (falls - 0.1), onWall ? 1 : 0.1, link.point.z + toDoor.z * (falls - 0.1));
      if (this.world.roomAt(look) !== into) continue;
      const distance = Math.hypot(look.x - player.position.x, look.z - player.position.z);
      if (distance < NEAREST || distance > FURTHEST || !player.canSee(look)) continue;
      const stage = this.world.hold.stage;
      // Why it's still here says how it goes across: as if it were looking for something, on its way, waiting, or in their way.
      let stopAt: number | null = null;
      let stopFor = 0;
      let legs = 1;
      if (haunting === "grieving") legs = Math.random() < 0.6 ? 2 : 3;
      else if (haunting === "unfinished" && stage >= 1) [stopAt, stopFor] = [0.5, between(WAITS_FOR)];
      else if (isSpite && stage >= 1) [stopAt, stopFor] = [0.5, between(SPITE_FOR)];
      if (stopAt === null && haunting !== "unaware" && stage >= 2 && Math.random() < STOPS) [stopAt, stopFor] = [0.5, between(STOPS_FOR)];
      const isShape = stopAt !== null || Math.random() < SHAPE;
      return (this.planned = {
        lamp, into, link, from: ends[0], to: ends[1], look, isShape, stopAt, stopFor, legs,
        speed: haunting === "grieving" ? SLOW : SPEED,
        isSpite: isSpite && stopAt !== null,
      });
    }
    return null;
  }

  show(plan: Plan) {
    this.run = plan;
    this.age = this.walked = this.stopped = this.turned = this.ending = 0;
    this.seenFor = 0;
    this.hasStopped = false;
    this.caster = { lamp: plan.lamp, at: plan.from.clone(), strength: 0, isShape: plan.isShape };
  }

  hide() {
    this.run = null;
    this.caster = null;
  }

  /**
   * While it looks for them: in the light of the room it's in, if that light falls into theirs through a doorway, and it's walking
   * in line between the lamp and that doorway. Null when it's not looking.
   */
  follow(at: Vector3 | null, room: Room, isWalking: boolean, dt: number) {
    if (this.run) return;
    const { player } = this.world;
    let link: Link | null = null;
    if (at && isWalking && room !== player.room && room.shining >= 0.5) {
      const bulb = room.light.position;
      for (const patch of this.patches(player.room)) {
        if (patch.lamp !== room || patch.level < LEAST_LEVEL) continue;
        const [dx, dz] = [patch.link.point.x - bulb.x, patch.link.point.z - bulb.z];
        const reach = Math.max(0.01, Math.hypot(dx, dz));
        const along = ((at.x - bulb.x) * dx + (at.z - bulb.z) * dz) / reach;
        const offLine = Math.abs((at.x - bulb.x) * dz - (at.z - bulb.z) * dx) / reach;
        if (along > 0.2 && along < reach - 0.1 && offLine < BODY_HALF + (DOOR_HALF * along) / reach) link = patch.link;
      }
    }
    const caster = this.caster;
    if (link && at) {
      if (!caster || caster.lamp !== room) this.caster = { lamp: room, at: at.clone(), strength: 0, isShape: true };
      else caster.at.copyFrom(at);
      this.caster!.strength = Math.min(1, this.caster!.strength + dt / SEARCH_FADE);
    } else if (caster) {
      caster.strength -= dt / SEARCH_FADE;
      if (caster.strength <= 0) this.caster = null;
    }
  }

  /** Where it is, for the ghost, which is really there. */
  get at() {
    return this.caster?.at;
  }

  update(dt: number) {
    const { run, caster } = this;
    if (!run || !caster) return;
    const { player } = this.world;
    this.age += dt;
    // The light it was in is gone, or they've gone in, or out of where it falls.
    const gone = run.lamp.shining < 0.3 || player.room === run.lamp || player.room !== run.into || !this.patches(run.into).some((p) => p.link === run.link && p.lamp === run.lamp && p.level >= LEAST_LEVEL);
    if (gone) return this.hide();
    // Only seen once its shadow is in the light: there, and in line between the lamp and the doorway.
    const bulb = run.lamp.light.position;
    const [dx, dz] = [run.link.point.x - bulb.x, run.link.point.z - bulb.z];
    const offLine = Math.abs((caster.at.x - bulb.x) * dz - (caster.at.z - bulb.z) * dx) / Math.max(0.01, Math.hypot(dx, dz));
    if (caster.strength > 0.5 && offLine < IN_LINE && isLookedAt(this.world, run.look, false)) this.seenFor += dt;
    // Where they've moved to, they'd see there's nobody there to cast it: it goes.
    if (this.ending === 0 && player.hasLineOfSight(this.head.set(caster.at.x, 1.6, caster.at.z))) this.ending = 0.001;
    const length = Vector3.Distance(run.from, run.to);
    const total = length * run.legs;
    if (this.ending > 0 || this.walked >= total) {
      this.ending += dt;
      caster.strength = Math.max(0, 1 - this.ending / FADE);
      if (caster.strength <= 0) this.hide();
      return;
    }
    caster.strength = Math.min(1, this.age / FADE);
    const leg = Math.floor(this.walked / length);
    const into = this.walked - leg * length;
    const stopsHere = run.stopAt !== null && !this.hasStopped && leg === 0 && into >= run.stopAt * length;
    if (stopsHere) {
      this.stopped += dt;
      // Standing in their way: stepping into its light, the lamp it stands in front of goes.
      if (run.isSpite && Math.hypot(player.position.x - run.link.point.x, player.position.z - run.link.point.z) < SPITE_NEAR) {
        run.lamp.setLit(false);
        return this.hide();
      }
      if (this.stopped >= run.stopFor) this.hasStopped = true;
    } else if (run.legs > 1 && into + run.speed * dt >= length && leg < run.legs - 1 && this.turned < TURNS_FOR) {
      this.turned += dt;
    } else {
      if (into + run.speed * dt >= length) this.turned = 0;
      this.walked += run.speed * dt;
    }
    const now = Math.min(this.walked, total - 0.001);
    const thisLeg = Math.floor(now / length);
    const t = (now - thisLeg * length) / length;
    const [a, b] = thisLeg % 2 === 0 ? [run.from, run.to] : [run.to, run.from];
    Vector3.LerpToRef(a, b, t, caster.at);
  }
}
