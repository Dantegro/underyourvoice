import { Vector3 } from "./babylon";
import type { Patch } from "./cast";
import { lampReaching, type Room } from "./house";
import type { World } from "./world";

/**
 * How much light there is at a place, worked out from what lights it rather than whether its room's lamp is on (2026-11-29):
 * the room's lamp, the light of lamps next door through the doorways (`Cast.patches`, from `spill.ts`), the moon at the windows
 * whose curtains are open, lightning, and the player's flashlight. About 1 right under a lit lamp, a tenth or so in a doorway's
 * light a few metres off, a few hundredths by a moonlit window, nothing in a shut room at night.
 */
export function lightAt(world: World, at: Vector3, patches: (room: Room) => Patch[]) {
  const { player, weather } = world;
  const beam = player.isLighting(at) ? Math.min(1, player.flicker.level) * player.beamReaching(at) : 0;
  if (!world.isIndoors(at)) return Math.max(beam, Math.min(1, MOON_OUTSIDE * weather.moonlight));
  const room = world.roomAt(at);
  const lamp = room.shining * Math.min(1, lampReaching(Vector3.Distance(at, room.light.position)) * room.sends(at.subtract(room.light.position)));
  let spill = 0;
  for (const { link, level } of patches(room)) spill += SPILL * level * fades(Math.hypot(at.x - link.point.x, at.z - link.point.z), SPILL_OVER);
  let windows = 0;
  for (const w of world.windows) {
    if (w.spec.room !== room || !w.curtain.isOpen) continue;
    // Lightning is in the moon's light already.
    windows += WINDOW * weather.moonlight * fades(Math.hypot(at.x - w.center.x, at.z - w.center.z), WINDOW_OVER);
  }
  return Math.min(1, lamp + spill + windows + beam);
}

/**
 * How well something dark would stand out there, seen from where they are: the light on what's behind it, along their line of
 * sight, and a little the light on it. It's darker than nearly anything, so it's seen against things, as a shape cut out of them.
 */
export function backdrop(world: World, head: Vector3, patches: (room: Room) => Patch[]) {
  const { player } = world;
  const eye = player.position;
  const way = head.subtract(eye);
  const length = way.length();
  if (length < 0.1) return 0;
  way.scaleInPlace(1 / length);
  const far = head.add(way.scale(BEHIND_AT_MOST));
  const blocker = player.blockerTo(far, head.add(way.scale(0.3)));
  const behind = blocker ? far.subtract(way.scale(blocker.gap)) : far;
  return Math.max(lightAt(world, behind, patches), ON_IT * lightAt(world, head, patches));
}

/**
 * How much likelier a sighting is with this much behind it to be seen against: in the pitch dark less than half as likely, since
 * there's little but its eyes to see, never none, since dark houses are where people see things; against a lamp-lit wall or a
 * doorway's light, more than usual. It decides how often, never whether.
 */
export function standsOut(backdropLight: number) {
  const t = Math.min(1, Math.max(0, (backdropLight - STANDS_OUT[0]) / (STANDS_OUT[1] - STANDS_OUT[0])));
  return IN_THE_DARK + (AGAINST_LIGHT - IN_THE_DARK) * t * t * (3 - 2 * t);
}

const fades = (distance: number, over: number) => 1 / (1 + (distance / over) ** 2);

/** Outdoors, a share of the moon's light. */
const MOON_OUTSIDE = 0.25;
/** A doorway's light at its threshold, and how far into the room it's half that. */
const SPILL = 0.35;
const SPILL_OVER = 2.6;
/** A moonlit window, at the window, and how far in it's half that. */
const WINDOW = 0.12;
const WINDOW_OVER = 1.8;
/** How far behind it to look for what it's seen against, and how much the light on it counts. */
const BEHIND_AT_MOST = 14;
const ON_IT = 0.5;
/** How likely a sighting is against nothing and against plenty, and the light between which it goes from one to the other. */
const IN_THE_DARK = 0.45;
const AGAINST_LIGHT = 1.35;
const STANDS_OUT = [0.02, 0.3];
