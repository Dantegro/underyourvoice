import { Vector3 } from "./babylon";
import { rollOf, seedOf } from "./caseNumber";
import { record } from "./endings";
import type { Room, RoomName } from "./house";
import { Scene } from "./signs";
import { MARK } from "./textures";
import type { World } from "./world";

type Roll = () => number;
const rand = (min: number, max: number, roll: Roll = Math.random) => min + roll() * (max - min);
const pick = <T>(options: T[], roll: Roll = Math.random) => options[Math.floor(roll() * options.length)];

/**
 * The parts of the case number how far gone this place is and where the tape is are picked from: streams of their own, so that
 * nothing else built for the case moves (2026-12-11).
 */
const DECAY_PART = 931;
const TAPE_PART = 933;
/** At the worst, how many more flaws a room that has them gets, and how likely one that's sound is to have one after all. */
const MORE = 2;
const SOUND_GONE = 0.5;
/** Doors taped across by whoever came before, at the most, once they've been before. */
const TAPED = 2;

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

/**
 * One thing wrong with each wall that has anything wrong with it, so that it's seen, and what means something is too. None of it
 * does. And how long it's stood empty is the case's (2026-12-11): from no worse than that to twice as bad and spreading into the
 * rooms that were sound, so that the fifth visit isn't the first one's walls again.
 */
export function addFlaws(world: World) {
  const s = new Scene(world);
  for (const room of world.rooms) {
    const kinds = FLAWS[room.name];
    if (kinds) addFlaw(s, room, pick(kinds));
  }
  // Where on the walls is picked by the case's own stream too (`Scene.onWall`), for as long as this takes.
  const caseRoll = Math.random;
  const roll = (Math.random = rollOf(seedOf(DECAY_PART)));
  try {
    const gone = roll();
    for (const room of world.rooms) {
      const kinds = FLAWS[room.name] ?? (roll() < gone * SOUND_GONE ? (["crack", "bare"] as Kind[]) : []);
      const more = kinds.length === 0 ? 0 : Math.round(gone * MORE * roll()) + (FLAWS[room.name] ? 0 : 1);
      for (let i = 0; i < more; i++) addFlaw(s, room, pick(kinds, roll), roll);
    }
  } finally {
    Math.random = caseRoll;
  }
  leaveTape(world, s);
}

/**
 * Somebody was sent before them (2026-12-11), once they've been sent anywhere themselves: police tape across a door or two,
 * torn through and hanging from the frame on the side away from the hinge. Whoever it was went through. Nothing says when.
 */
function leaveTape(world: World, s: Scene) {
  if (record().length === 0) return;
  const roll = rollOf(seedOf(TAPE_PART));
  const doors = world.doors.filter((d) => d.rooms[0] !== d.rooms[1]);
  const count = 1 + Math.floor(roll() * TAPED);
  for (let i = 0; i < count && doors.length > 0; i++) {
    const [door] = doors.splice(Math.floor(roll() * doors.length), 1);
    const { point, x, z } = door.spec;
    const along = new Vector3(point.x - x, 0, point.z - z).normalize();
    for (const room of door.rooms) {
      // On the wall's face just past the trim on the latch side of the frame, on each side of the door, hanging.
      const into = new Vector3(-along.z, 0, along.x);
      const middle = new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);
      if (Vector3.Dot(middle.subtract(point), into) < 0) into.scaleInPlace(-1);
      // Just past the trim, or past the light switch where there's one beside the frame, as there mostly is. Nowhere the wall
      // turns a corner first, nor where anything stands out from the wall more than panelling does.
      const k = s.kit(room);
      const proud = (sh: { min: number[]; max: number[] }) => Math.max(...[sh.min[0], sh.max[0]].flatMap((x) => [sh.min[2], sh.max[2]].map((z) => (x - point.x) * into.x + (z - point.z) * into.z))) > 0.145;
      const at = [0.17, 0.45]
        .map((past) => point.add(along.scale(door.spec.width / 2 + past)).add(into.scale(0.125)))
        .find((p) => {
          const taken = k.shapes.some((sh) => sh.max[0] > p.x - 0.05 && sh.min[0] < p.x + 0.05 && sh.max[2] > p.z - 0.05 && sh.min[2] < p.z + 0.05 && sh.max[1] > 0.4 && sh.min[1] < 1.2 && proud(sh));
          return room.contains(p) && !taken && !world.switches.some((sw) => Math.hypot(sw.mesh.position.x - p.x, sw.mesh.position.z - p.z) < 0.15);
        });
      if (!at) continue;
      const yaw = Math.atan2(into.x, into.z);
      const sway = (roll() - 0.5) * 0.7;
      k.place([at.x, 1.15, at.z], yaw, () => {
        // Its end still stuck to the frame, and the rest hanging, twisted.
        k.box("matte", [-0.045, -0.04, 0], [0.045, 0.03, 0.004], "#b39a2e");
        k.place([0, 0, 0.003], 0, () => {
          k.box("matte", [-0.036, -0.55 - 0.15 * roll(), 0], [0.036, 0, 0.002], "#c2a832");
          for (let y = -0.08; y > -0.5; y -= 0.14) k.box("matte", [-0.037, y - 0.025, 0.0015], [0.037, y, 0.0025], "#1c1a16");
        }, 0, sway);
      });
    }
  }
}

function addFlaw(s: Scene, room: Room, kind: Kind, roll: Roll = Math.random) {
  const size = kind === "tide" ? rand(0.95, 1.3, roll) : kind === "bare" ? rand(0.45, 0.7, roll) : rand(0.9, 1.2, roll);
  // Water comes in at the top, under the moulding.
  const y = kind === "tide" ? 2.61 - size / 2 : kind === "bare" ? pick([rand(0.7, 1, roll), rand(1.9, 2.1, roll)], roll) : rand(1.6, 1.9, roll);
  const mark = kind === "bare" ? pick([MARK.bare, MARK.torn, MARK.torn], roll) : MARK[kind];
  // As much room as the mark takes, turned: past 0.45 of its size from the middle there's nothing drawn.
  s.onWall(room, size * 0.9, size * 0.9, y, (k) => k.picture("mark", mark, [0, y, 0.0035], size, size, kind === "crack" ? rand(0, 6, roll) : 0));
}
