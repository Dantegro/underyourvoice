import type { Ghost } from "./ghost";
import { nearestDoor, nearestWindow, type ActionName } from "./ghostActions";
import type { Room } from "./house";
import type { Happening } from "./past";

/** What the ghost is after, because of what happened. The player can give it or keep it from it, knowing or not. */
export interface Want {
  /** For the menu. */
  what: string;
  /** How far it's kept from it right now: 1 is denied, and -1 is given it. */
  denied(g: Ghost): number;
  /** What it does more or less of for that, as things are. Anything left out is 1. */
  leans(g: Ghost): Partial<Record<ActionName, number>>;
  /** How much likelier it is to go to a room for that. */
  draws?(g: Ghost, room: Room): number;
}

const NEAR = 5;
const FACED_WITHIN = 8;
const BY_THE_DOOR = 3;
/** Seconds it makes a difference what they last said to dispatch. */
const REMEMBERS = 90;

/** The player is looking right at where it is, or was, whether or not there's anything to see. */
export function isFaced({ world, head }: Ghost, at = head) {
  const { player } = world;
  return Math.hypot(player.position.x - at.x, player.position.z - at.z) < FACED_WITHIN && player.isFacing(at, 0.9) && player.hasLineOfSight(at);
}

export function isByFrontDoor({ world }: Ghost) {
  const { player, frontDoor } = world;
  return Math.hypot(player.position.x - frontDoor.center.x, player.position.z - frontDoor.center.z) < BY_THE_DOOR;
}

/** The doors of the player's room. None if there's another way in, or if it's the hallway, which leads out. */
export function doorsAround({ world }: Ghost) {
  const { player, house, doors } = world;
  if (!world.isIndoors(player.position) || player.room === house.rooms.hallway) return [];
  const around = doors.filter((d) => d.rooms.includes(player.room));
  const ways = house.links.filter((l) => l.rooms.includes(player.room));
  return around.length === ways.length ? around : [];
}

export const WANTS: Record<Happening, Want> = {
  fire: {
    what: "the dark",
    denied: (g) => {
      const { player } = g.world;
      if (player.room.lit) return 1;
      if (player.flashlightOn) return g.playerInRoom ? 0.6 : 0;
      return -1;
    },
    leans: (g) => ({ lights: g.room.lit ? 1.4 : 0.1, flashlight: 1.8, sway: 1.2, deaden: 1.8 }),
    // To put it out. The others keep from it.
    draws: (_, room) => (room.lit ? 5 : 1),
  },
  drowned: {
    what: "air",
    denied: (g) => {
      const here = g.world.windows.filter((w) => w.spec.room === g.room);
      if (here.length === 0) return 0;
      return here.some((w) => w.isOpen) ? -1 : 0.4;
    },
    leans: (g) => ({ window: nearestWindow(g)?.isOpen ? 0.1 : 2.5, curtain: 1.3, water: 2 }),
  },
  "shut away": {
    what: "someone shut in, as it was",
    denied: (g) => {
      const doors = doorsAround(g);
      if (doors.length === 0) return 0;
      return doors.every((d) => !d.isOpen) ? -1 : 0.6;
    },
    leans: (g) => ({ door: nearestDoor(g)?.isOpen ? 1.6 : 0.2, creep: 0.2, crack: 0.2, gape: 0.1, scratch: 1.7, undo: g.world.habits.shutsDoors ? 0.3 : 1.5 }),
    draws: ({ world }, room) => (room === world.player.room ? 2 : 1),
  },
  vanished: {
    what: "to be looked at",
    denied: (g) => {
      if (isFaced(g)) return -1;
      return g.playerDistance < NEAR ? 0.5 : 0;
    },
    leans: () => ({ peek: 1.6, appear: 1.4, watch: 1.4, shadow: 1.4, turn: 1.8 }),
    draws: ({ world }, room) => (room === world.player.room ? 3 : 1),
  },
  killed: {
    what: "to be believed",
    denied: (g) => {
      const { clock, walkie } = g.world;
      const { lastTold, lastDenied } = walkie.dispatch;
      if (clock.time - Math.max(lastTold, lastDenied) > REMEMBERS) return 0.2;
      return lastDenied > lastTold ? 1 : -1;
    },
    leans: () => ({ throw: 1.6, footsteps: 1.4, print: 1.6, rummage: 1.4 }),
  },
  left: {
    what: "them to stay",
    denied: (g) => {
      if (isByFrontDoor(g)) return 1;
      return g.world.heart.isStill ? -0.6 : 0;
    },
    leans: () => ({ rock: 1.7, whisper: 1.5, knock: 1.3, ring: 1.5, play: 1.4 }),
    draws: (g, room) => (room === g.world.house.rooms.hallway && isByFrontDoor(g) ? 5 : 1),
  },
};
