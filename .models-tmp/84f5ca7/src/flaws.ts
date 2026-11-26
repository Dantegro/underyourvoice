import type { Room, RoomName } from "./house";
import { Scene } from "./signs";
import { MARK } from "./textures";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

type Kind = "bare" | "tide" | "crack";

/** What a room's wall could have wrong with it. Those that aren't here are sound. */
const FLAWS: Partial<Record<RoomName, Kind[]>> = {
  hallway: ["bare"],
  "back hall": ["bare", "tide"],
  study: ["crack", "tide"],
  kitchen: ["crack", "tide"],
  "dining room": ["tide"],
  "utility room": ["crack", "bare"],
  bathroom: ["tide"],
  bedroom: ["bare", "tide"],
  "spare room": ["bare"],
  "sewing room": ["tide"],
};

/** One thing wrong with each wall that has anything wrong with it, so that it's seen, and what means something is too. None of it does. */
export function addFlaws(world: World) {
  const s = new Scene(world);
  for (const room of world.rooms) {
    const kinds = FLAWS[room.name];
    if (kinds) addFlaw(s, room, pick(kinds));
  }
}

function addFlaw(s: Scene, room: Room, kind: Kind) {
  const size = kind === "tide" ? rand(0.95, 1.3) : kind === "bare" ? rand(0.45, 0.7) : rand(0.9, 1.2);
  // Water comes in at the top, under the moulding.
  const y = kind === "tide" ? 2.61 - size / 2 : kind === "bare" ? pick([rand(0.7, 1), rand(1.9, 2.1)]) : rand(1.6, 1.9);
  const mark = kind === "bare" ? pick([MARK.bare, MARK.torn, MARK.torn]) : MARK[kind];
  // As much room as the mark takes, turned: past 0.45 of its size from the middle there's nothing drawn.
  s.onWall(room, size * 0.9, size * 0.9, y, (k) => k.picture("mark", mark, [0, y, 0.0035], size, size, kind === "crack" ? rand(0, 6) : 0));
}
