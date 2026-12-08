import { Vector3, type Scene } from "./babylon";
import type { Clock } from "./clock";
import { DOOR_HEIGHT, Room, type DoorSpec, type Extra, type Outline, type Plan, type RoomName, type Rooms, type Shell } from "./house";
import { furnishMotel } from "./motelFurnish";
import { UNIT, unitX } from "./motelSpots";
import { buildMotelOutside } from "./motelOutside";

const THICK = 0.2;
/** The units along the front: how deep each is inside. How wide is in `motelSpots.ts`. */
export const UNIT_DEEP = 4.6;
/** The corridor behind them, and the rooms behind that. */
export const CORRIDOR = { minZ: 4.8, maxZ: 6.6 };
export const BACK_ROW = { minZ: 6.8, maxZ: 10.4 };
/** How far along the corridor from its east end its lamp hangs, at most. */
const CORRIDOR_LIT = 7;
/** The units past the first, in the order they go west, by the part each takes (`Rooms`) and its name. */
const MORE: [Extra, RoomName][] = [
  ["utility room", "room 2"],
  ["dining room", "room 3"],
  ["spare room", "room 4"],
  ["sewing room", "room 5"],
];
/** The room with no number, past the last unit: how wide, and its door at the end of the corridor (`endRoom.ts`). */
export const END_WIDE = 3.6;
// Clear of the vending machine against the corridor's north wall, so it's seen from the far end.
export const END_DOOR = { from: 4.95, to: 5.9 };
export const END_DOOR_NAME = "end room door";
/** How many units past the first, and how likely. With the room at the end, ten to thirteen rooms. */
const UNITS_MORE = [
  { odds: 30, more: 1 },
  { odds: 34, more: 2 },
  { odds: 21, more: 3 },
  { odds: 15, more: 4 },
];

/** Dev only: ?rooms=10 to 13 (9 is taken as 10, so the house's four ask for four motels too). */
function rollUnits() {
  const wanted = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("rooms")) : 0;
  // Ten to thirteen with the room at the end; nine, which the house can have, is its fewest.
  const asked = wanted ? UNITS_MORE.find((u) => u.more + 9 === Math.max(10, wanted)) : undefined;
  if (asked) return asked.more;
  let left = Math.random() * UNITS_MORE.reduce((sum, u) => sum + u.odds, 0);
  return (UNITS_MORE.find((u) => (left -= u.odds) <= 0) ?? UNITS_MORE[0]).more;
}

/** Where a unit's sealed door to the walkway is, and its window, along its front wall from its west side. */
export const UNIT_DOOR = { from: 0.35, to: 1.3 };
export const UNIT_WINDOW = { from: 1.85, to: 3.05 };

/**
 * The closed motel (notes/maps.md). Seen from above, +z up and +x right; units go on west, two to five of them, and past the
 * last, across the end of the corridor, the room with no number (`end`, not drawn here). "d" is a door,
 * "=" a unit's door to the walkway, sealed with board:
 *
 *            +--------+--------+-----------------+--------+
 *            |laundry |washroom|     lounge      |        |
 *            |        |        |                 |kitchen |
 *     +------+---d----+---d----+------d----------+        |
 *     |                corridor                  d        |
 *     +---d--+---d----+---d----+--     ----------+---d----+
 *     |      d        d        |                 |        |
 *     |room 3| room 2 | room 1 |    reception    d office |
 *     |      |        |        |                 |        |
 *     +=-----+=-------+=-------+------front------+--------+
 *     (walkway under the roof along the units)
 *
 * The units' doors onto the walkway were boarded when it closed, so the way in is reception's, which shuts behind them as the
 * house's front door does, and the way round is inside: the corridor, and the doors between the units.
 */
export function motelPlan(scene: Scene, clock: Clock): Plan {
  const more = rollUnits();
  const room = (name: RoomName, minX: number, maxX: number, minZ: number, maxZ: number) => new Room(scene, clock, name, minX, maxX, minZ, maxZ);
  const reception = room("reception", -1, 2.6, 0, UNIT_DEEP);
  const office = room("office", 2.8, 6.2, 0, UNIT_DEEP);
  const kitchen = room("kitchen", 2.8, 6.2, CORRIDOR.minZ, BACK_ROW.maxZ);
  const lounge = room("lounge", -1, 2.6, BACK_ROW.minZ, BACK_ROW.maxZ);
  const washroom = room("washroom", -4.6, -1.2, BACK_ROW.minZ, 9.6);
  const laundry = room("laundry", -8.2, -4.8, BACK_ROW.minZ, 9.6);
  const unit = (name: RoomName, n: number) => room(name, unitX(n), unitX(n) + UNIT, 0, UNIT_DEEP);
  const units = [unit("room 1", 0), ...MORE.slice(0, more).map(([, name], i) => unit(name, i + 1))];
  const west = units.at(-1)!.minX;
  const corridor = room("corridor", west, 2.6, CORRIDOR.minZ, CORRIDOR.maxZ);
  // One lamp can't light twenty metres of it: in the middle, with four or five units, both ends were black with it on. Not
  // further than this from reception, so the end they come in by is lit and the far end, the room with no number's, isn't.
  corridor.hangAt(Math.max((west + 2.6) / 2, 2.6 - CORRIDOR_LIT), (CORRIDOR.minZ + CORRIDOR.maxZ) / 2);
  // As deep as the units and the corridor together: the corridor ends at its door.
  const end = room("end room", west - THICK - END_WIDE, west - THICK, 0, CORRIDOR.maxZ);
  const rooms: Rooms = {
    hallway: reception,
    study: office,
    passage: corridor,
    "back hall": laundry,
    "living room": lounge,
    kitchen,
    bathroom: washroom,
    bedroom: units[0],
    ...Object.fromEntries(MORE.slice(0, more).map(([part], i) => [part, units[i + 1]])),
    "end room": end,
  };
  const outline: Outline = {
    main: { minX: end.minX - THICK, maxX: 6.4, minZ: -THICK, maxZ: CORRIDOR.maxZ + THICK },
    rear: { minX: -8.4, maxX: 6.4, minZ: CORRIDOR.maxZ, maxZ: BACK_ROW.maxZ + THICK },
    wing: { minX: 2.6, maxX: 6.4, minZ: UNIT_DEEP, maxZ: BACK_ROW.maxZ + THICK },
  };

  return {
    rooms,
    outline,
    build({ wall, divider, outer, casing, kits, outdoors, trimOf, grounds }) {
      // Along x, a door opens into the room to the north with -1; along z, into the room to the east with 1 (`Door.outline`).
      const into = (along: "x" | "z", isHigh: boolean): 1 | -1 => (along === "z" ? (isHigh ? 1 : -1) : isHigh ? -1 : 1);

      // Reception's front: the door in the middle, a window to the east.
      wall("x", -THICK, -1.1, -0.5, [reception]);
      wall("x", -THICK, -0.5, 0.5, [reception], DOOR_HEIGHT);
      casing(kits.get(reception)!, "x", 0, 1, -0.5, 0.5, 0, trimOf(reception));
      casing(outdoors, "x", -THICK, -1, -0.5, 0.5, 0, grounds.trim);
      outer("x", -THICK, 0.5, 2.7, reception, { from: 1.1, to: 2.2 });
      outer("x", -THICK, 2.7, 6.4, office, { from: 3.9, to: 5.1 });
      outer("z", 6.2, -THICK, UNIT_DEEP + 0.1, office, { from: 1.6, to: 2.8 });
      divider("z", 2.6, 0, UNIT_DEEP + 0.1, [reception, office], { from: 0.9, to: 1.9, door: { name: "office door", turn: into("z", true) } });
      divider("x", UNIT_DEEP, 2.7, 6.3, [office, kitchen], { from: 4.4, to: 5.4, door: { name: "door between the office and kitchen", turn: into("x", true) } });
      // Reception opens onto the corridor, and the corridor ends at the kitchen's door.
      divider("x", UNIT_DEEP, -1.1, 2.7, [reception, corridor], { from: -0.9, to: 0.1 });
      divider("z", 2.6, CORRIDOR.minZ - 0.1, CORRIDOR.maxZ + 0.1, [corridor, kitchen], { from: 5.2, to: 6.2, door: { name: "kitchen door", turn: into("z", true) } });
      divider("z", 2.6, BACK_ROW.minZ - 0.1, BACK_ROW.maxZ + 0.1, [lounge, kitchen], { from: 7.6, to: 8.8 });
      outer("z", 6.2, UNIT_DEEP + 0.1, BACK_ROW.maxZ + THICK, kitchen, { from: 7.4, to: 8.6 });
      outer("x", BACK_ROW.maxZ, 2.7, 6.4, kitchen);
      outer("x", BACK_ROW.maxZ, -1.1, 2.7, lounge, { from: -0.8, to: 0.2 });
      divider("x", CORRIDOR.maxZ, -1.1, 2.7, [corridor, lounge], { from: 0.8, to: 1.8, door: { name: "lounge door", turn: into("x", true) } });
      divider("z", -1.2, BACK_ROW.minZ - 0.1, 9.7, [washroom, lounge]);
      outer("z", -1.2, 9.7, BACK_ROW.maxZ + THICK, lounge);
      divider("x", CORRIDOR.maxZ, -4.7, -1.1, [corridor, washroom], { from: -2.2, to: -1.4, door: { name: "washroom door", turn: into("x", true) } });
      outer("x", 9.6, -4.7, -1.1, washroom, { from: -3.4, to: -2.85, sill: 1.6 });
      divider("z", -4.8, BACK_ROW.minZ - 0.1, 9.7, [laundry, washroom]);
      divider("x", CORRIDOR.maxZ, -8.3, -4.7, [corridor, laundry], { from: -5.9, to: -5, door: { name: "laundry door", turn: into("x", true) } });
      outer("x", 9.6, -8.4, -4.7, laundry, { from: -7.2, to: -6 });
      outer("z", -8.4, BACK_ROW.minZ - 0.1, 9.8, laundry);
      // Beyond the laundry, the corridor's north side is outside, with a window halfway along.
      if (west < -8.2) outer("x", CORRIDOR.maxZ, west - 0.1, -8.3, corridor, { from: -9.4, to: -8.6 });
      // The corridor ends at a door with no number on it, and the room behind it is the building's west end.
      divider("z", west - THICK, CORRIDOR.minZ - 0.1, CORRIDOR.maxZ + 0.1, [end, corridor], { from: END_DOOR.from, to: END_DOOR.to, door: { name: END_DOOR_NAME, turn: into("z", false) } });
      divider("z", west - THICK, -0.1, UNIT_DEEP + 0.1, [end, units.at(-1)!]);
      outer("x", CORRIDOR.maxZ, end.minX - THICK, west - 0.1, end);
      outer("z", end.minX - THICK, -THICK, CORRIDOR.maxZ + THICK, end, { from: 2.4, to: 3.5 });
      outer("x", -THICK, end.minX - THICK, end.maxX + 0.1, end, { from: end.minX + 1.2, to: end.minX + 2.4 });

      units.forEach((u, i) => {
        const n = u.name.slice(5);
        // Its door from the corridor, at its east end, and the door through to the next unit west near the back.
        divider("x", UNIT_DEEP, u.minX - 0.1, u.maxX + 0.1, [u, corridor], { from: u.maxX - 1.3, to: u.maxX - 0.35, door: { name: `room ${n} door`, turn: into("x", false) } });
        const next = units[i + 1];
        if (next) divider("z", u.minX - THICK, -0.1, UNIT_DEEP + 0.1, [next, u], { from: 3.1, to: 4.0, door: { name: `door between room ${n} and room ${next.name.slice(5)}`, turn: into("z", true) } });
        // Its front: the sealed door, which is only drawn on (`motelFurnish.ts`, `motelOutside.ts`), and the window.
        const x = u.minX;
        wall("x", -THICK, x - 0.1, x + UNIT_DOOR.to, [u]);
        outer("x", -THICK, x + UNIT_DOOR.to, x + UNIT + 0.1, u, { from: x + UNIT_WINDOW.from, to: x + UNIT_WINDOW.to });
      });
      // Between the first unit and reception.
      divider("z", -1.2, -0.1, UNIT_DEEP + 0.1, [units[0], reception]);

      const doorway = new Vector3(0, 0, -THICK / 2);
      const frontDoor: DoorSpec = { name: "front door", rooms: [reception, reception], point: doorway, width: 1, x: -0.5, z: doorway.z, shutAngle: Math.PI / 2, turn: -1 };
      return frontDoor;
    },
    dress(shell, fence, windows, frontDoor) {
      furnishMotel(rooms, shell.kits, units, end);
      buildMotelOutside(shell, fence, outline, windows, frontDoor, units);
    },
  };
}
