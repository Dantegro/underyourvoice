import { Vector3 } from "./babylon";
import type { HideSpot } from "./hide";
import type { Room } from "./house";
import type { Openable } from "./openables";
import type { World } from "./world";

/** Metres from it, and how directly faced, that count as looking into it. */
const LOOKING_IN = 1.7;
const FACED = 0.5;
/** What nobody small would get into, or that would be too much. */
const NOT_INTO = new Set(["oven", "drawer", "freezer", "washer", "dryer"]);

/**
 * Somewhere somebody small could have hidden: a cupboard, a wardrobe, under a bed. For the ghost that was never found, one of
 * them in the room where it happened is where it still hides, and finding it is how it's let go.
 */
export interface Hideaway {
  name: string;
  room: Room;
  /** Where it is, near the floor. */
  at: Vector3;
  /** Whether it can be seen into just now: open, or there's nothing to open. */
  isOpen(): boolean;
  /** What it is, to tell two of the same name apart. */
  of: Openable | HideSpot;
}

function ofOpenable(o: Openable): Hideaway {
  return { name: o.name, room: o.room, at: o.center.clone(), isOpen: () => o.isOpen, of: o };
}

function ofHide(h: HideSpot): Hideaway {
  const name = h.kind === "bed" ? "bed" : h.kind === "coats" ? "coats" : "wardrobe";
  return { name, room: h.room, at: h.front.clone(), isOpen: () => true, of: h };
}

export function hideawaysIn(world: World, room: Room): Hideaway[] {
  const openables = world.openables.filter((o) => o.room === room && o.kind !== "drawer" && !o.isOverhead && !NOT_INTO.has(o.name));
  const hides = world.hides.filter((h) => h.room === room);
  return [...openables.map(ofOpenable), ...hides.map(ofHide)];
}

/** The one they're opened up and looking into, if any: the nearest, if there are more. */
export function lookedInto(world: World): Hideaway | null {
  const { player } = world;
  if (player.hiding) return null;
  const far = (h: Hideaway) => Math.hypot(h.at.x - player.position.x, h.at.z - player.position.z);
  const looked = hideawaysIn(world, player.room).filter((h) => h.isOpen() && far(h) < LOOKING_IN && player.isFacing(new Vector3(h.at.x, 0.8, h.at.z), FACED));
  return looked.sort((a, b) => far(a) - far(b))[0] ?? null;
}
