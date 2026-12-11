/**
 * Where things are at Lane's Garage (`station.ts`), for whatever the house places by hand: switches, what can be carried, taps,
 * the piano, places to hide, what's under a sheet. Kept apart from its plan, as the motel's are, so that those can ask without a
 * loop in the imports. Each has to match what `stationFurnish.ts` draws there.
 */
import type { RoomName } from "./house";

/** The shop: from its west wall to its east, and back to the corridor. Its front is z = 0, on the forecourt. */
export const SHOP = { minX: -1, maxX: 4.6, maxZ: 5 };
/** The shop's door, along its front. */
export const FRONT_DOOR = { from: 1.3, to: 2.3 };
/** The west end: the workshop, and the parts room along its west wall when there is one. */
export const WORKSHOP = { minX: -8.6 };
export const PARTS_EDGE = -6.0;
/** The back corridor, behind the shop and the office. */
export const CORRIDOR = { minZ: 5.2, maxZ: 6.8 };
/** The back row: the restroom, the stockroom and the cold room. */
export const BACK = { minZ: 7.0, maxZ: 10.6 };
export const STOCK = { minX: 1.6, maxX: 4.6 };
/** The flat, east of the office: the living room and the kitchen behind it, the bedroom and the lodger's room past them. */
export const FLAT = { minX: 8.6, split: 12.6, maxX: 16.4 };

/** The forecourt: the pumps on their island, across from the shop, and the canopy over them. */
export const PUMPS = { xs: [1.8, 5.0], z: -5.3 };
export const CANOPY = { minX: -0.8, maxX: 7.6, minZ: -7.6, maxZ: -3.0, top: 4.3 };

/**
 * The car over the pit, its nose to the roller door, wherever the workshop's west wall is. Far enough off the door for a person
 * to get past its nose: the pit's rails and the bench behind leave that the only way to the west side and the parts room, and at
 * 0.7 m off it nobody fitted (`solids.mjs`, 2026-12-11). Its tail is over the top of the pit's steps.
 */
export const CAR = { x: -3.55, minZ: 0.95, maxZ: 5.35, wide: 1.72 };
/**
 * The pit under it, open at the back where the steps go down (`pit` in `stationFurnish.ts`): the one place in any of them below
 * the floor. Stood in, the eyes are just over its rim; crouched, under it. Its steps are steep, a ladder's, and end behind the car,
 * so the view is down under its sills before it's under the car.
 */
export const PIT = { minX: CAR.x - 0.42, maxX: CAR.x + 0.42, minZ: 1.1, maxZ: 6.15, deep: 1.5, steps: 4, tread: 0.2 };
/**
 * The east end of the bench along the workshop's back wall, west of the pit's steps: far enough off the pit's rail that a person
 * gets between them along the back (0.73 m; it was 0.13, `solids.mjs`). It runs west from here, as far as there's room.
 */
export const BENCH_EAST = -4.75;
export const isOverPit = (x: number, z: number) => x > PIT.minX && x < PIT.maxX && z > PIT.minZ && z < PIT.maxZ;
/** How high the pit's floor, or a step, is at a point over it: what the view follows down (`Player.followGround`). */
export function pitFloor(z: number) {
  const fromTop = Math.floor((PIT.maxZ - z) / PIT.tread);
  return fromTop < PIT.steps ? -((fromTop + 1) * PIT.deep) / (PIT.steps + 1) : -PIT.deep;
}

/** The counter, along the shop's east side, the till's side facing west. Its top is at the house's hall table's. */
export const COUNTER = { minX: 3.0, maxX: 3.6, minZ: 1.0, maxZ: 3.3, top: 0.9 };
/** Where the shop's telephone is set down on the counter (`telephone` in `furnish.ts`), and where that puts its bell. */
export const PHONE_PLACE: [number, number, number] = [3.5, 0, 1.6];
export const PHONE_AT: [number, number, number] = [3.32, 0.98, 1.22];
/** The keys, on the shop's back wall over the end of the counter (`bells.ts`): the middle of their hooks. */
export const KEYS: [number, number, number] = [3.05, 1.72, SHOP.maxZ];
/** The workshop's fuse board, on its back wall over the bench (`fuses.ts`): along the wall. */
export const FUSE_AT = -2.4;

/** The office's plan, on its front wall east of the window (`traces.ts`). */
export const PLAN_X = 7.8;
/** The office desk, against its back wall: its middle along it, and how far its middle is out from it. */
export const OFFICE_DESK = 6.9;
/** The safe in the office's front corner, with the work book on it (`garageFinds.ts`). */
export const SAFE_X = 7.8;
export const OFFICE_DESK_OUT = 0.37;

/** Light switches, a hand in from the door, as in `buildProps`. */
export const SWITCHES: { room: RoomName; x: number; z: number }[] = [
  { room: "shop", x: -0.98, z: 0.5 },
  { room: "workshop", x: -1.22, z: 2.25 },
  { room: "parts room", x: -6.02, z: 5.55 },
  { room: "back corridor", x: 1.25, z: 5.22 },
  { room: "office", x: 4.82, z: 3.35 },
  { room: "restroom", x: 1.0, z: 7.02 },
  { room: "stockroom", x: 3.75, z: 7.02 },
  { room: "cold room", x: 7.75, z: 7.02 },
  { room: "living room", x: 8.62, z: 3.15 },
  { room: "kitchen", x: 8.62, z: 6.55 },
  { room: "bedroom", x: 12.82, z: 2.65 },
  { room: "spare room", x: 12.82, z: 7.75 },
];

/** On the counter, by the till. */
export const RADIO: [number, number, number] = [3.3, 0.9, 2.95];

/**
 * Where each of the house's things to carry is here, by its name (`buildProps`): on the counter, the office desk, the bench,
 * the kitchen's counter and table, the sideboard in the living room, the nightstands.
 */
export const ITEMS: Record<string, [number, number, number]> = {
  can: [3.25, 0.9, 2.2],
  bottle: [9.85, 0.9, 10.3],
  book: [6.3, 0.76, 4.55],
  ball: [9.8, 0, 3.6],
  mug: [10.4, 0.74, 7.75],
  jar: [9.5, 0.9, 10.3],
  "music box": [8.85, 0.8, 1.4],
  "photo frame": [7.45, 0.76, 4.75],
  "paint tin": [-5.4, 0.9, 6.45],
  "thimble tin": [10.9, 0.74, 7.6],
  goblet: [8.85, 0.8, 2.1],
  bell: [3.3, 0.9, 1.75],
  candlestick: [-2.2, 0.9, 6.5],
  // On the rocking chair, as in the motel's first unit.
  doll: [15.95, 0.5, 0.55],
  kettle: [10.25, 0.9, 10.3],
};

/** Taps: the kitchen sink under its window, and the restroom's basin. With how wide what's under each is. */
export const TAPS: { room: RoomName; at: [number, number, number]; width: number }[] = [
  { room: "kitchen", at: [11.0, 1.13, 10.37], width: 0.23 },
  { room: "restroom", at: [1.22, 0.97, 8.87], width: 0.12 },
];

/** The piano against the living room's back wall, east of the way through to the kitchen. */
export const PIANO: [number, number, number] = [11.55, 0.69, 4.53];

/** The rocking chair in the bedroom's front corner by the side window, turned to the bed. */
export const ROCKER = { at: [15.95, 0, 0.55] as [number, number, number], yaw: -0.7 };
/** The bed, its head to the bedroom's back wall: its middle across. */
export const BED_X = 14.9;
/** The lodger's iron bed, its head to the back wall of his room. */
export const SPARE_BED_X = 15.45;

/** As `PLACES` in `hide.ts`. */
export const HIDES = [
  { kind: "bed" as const, room: "bedroom" as RoomName, solid: "bed", eye: [BED_X, 0.15, 4.3] as [number, number, number], heading: Math.PI, turn: 0.95, up: 0.1, down: 0.12, front: [BED_X, 2.3] as [number, number], shows: 0.1, where: "under the bed" },
  { kind: "wardrobe" as const, room: "bedroom" as RoomName, solid: "wardrobe", eye: [13.12, 1.5, 0.95] as [number, number, number], heading: Math.PI / 2, turn: 0.5, up: 0.25, down: 0.3, front: [13.9, 0.95] as [number, number], shows: 0.07, where: "in the wardrobe" },
  // Iron, with nothing hanging down: more shows than under the other.
  { kind: "bed" as const, room: "spare room" as RoomName, solid: "bedstead", eye: [SPARE_BED_X, 0.12, 9.9] as [number, number, number], heading: Math.PI, turn: 0.95, up: 0.1, down: 0.12, front: [SPARE_BED_X, 8.4] as [number, number], shows: 0.16, where: "under the bed" },
  // The overalls on their hooks along the workshop's east wall, between its two doors.
  { kind: "coats" as const, room: "workshop" as RoomName, eye: [-1.5, 1.5, 3.7] as [number, number, number], heading: -Math.PI / 2, turn: 1.15, up: 0.35, down: 0.4, front: [-2.3, 3.7] as [number, number], shows: 0.22, where: "among the overalls" },
  // Under the office desk, against the back wall.
  { kind: "bed" as const, room: "office" as RoomName, solid: "desk", eye: [OFFICE_DESK, 0.15, SHOP.maxZ - OFFICE_DESK_OUT] as [number, number, number], heading: Math.PI, turn: 0.9, up: 0.1, down: 0.12, front: [OFFICE_DESK + 0.4, 3.5] as [number, number], shows: 0.12, where: "under the desk" },
];

/** The covered armchair in the office, in its front corner by the shop. */
export const OFFICE_SHEET: [number, number, number] = [5.4, 0.45, 0.75];

/** Under a sheet, as `SHEETS` in `child.ts`: drawn in `stationFurnish.ts`. */
export const SHEETS: { room: RoomName; at: [number, number, number]; solid: string }[] = [
  { room: "office", at: OFFICE_SHEET, solid: "armchair" },
  { room: "stockroom", at: [STOCK.minX + 0.4, 0.8, BACK.maxZ - 0.4], solid: "covered" },
  { room: "parts room", at: [WORKSHOP.minX + 0.45, 0.8, 0.5], solid: "covered" },
  { room: "living room", at: [12.15, 0.8, 0.45], solid: "covered" },
];
