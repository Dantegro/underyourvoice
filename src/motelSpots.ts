/**
 * Where things are in the motel (`motel.ts`), for whatever the house places by hand: switches, what can be carried, taps, the
 * piano, places to hide, what's under a sheet. Kept here, apart from the motel's plan, so that those can ask without a loop in
 * the imports. Each has to match what `motelFurnish.ts` draws there.
 */
import type { RoomName } from "./house";

export const UNIT = 3.4;
/** The west wall of the nth unit from reception, 0 the first. */
export const unitX = (n: number) => -1.2 - UNIT - n * (UNIT + 0.2);
/** Each unit, by its name, with where it starts. */
export const UNITS: { name: RoomName; minX: number }[] = (["room 1", "room 2", "room 3", "room 4", "room 5"] as const).map((name, n) => ({ name, minX: unitX(n) }));

/** How far the roof comes out over the walkway in front of the units and reception. */
export const WALKWAY = 2.2;
/**
 * The highway past the lot (`motelOutside.ts`): its near and far edges and the line down the middle, the lane the passing cars
 * keep to (`motelLife.ts`), and where the police car pulls up on the gravel in front of the chain (`car.ts`).
 */
export const HIGHWAY = { near: -11, far: -17, middle: -14, lane: -15.5, parked: -10 };
/**
 * The drained pool east of the office (`motelOutside.ts`): its inside edges, how deep at each end below the ground, where the
 * floor slopes from one to the other, the steps down at the shallow end, and the deck round it.
 */
export const POOL = { minX: 9, maxX: 13, minZ: 0.5, maxZ: 8.5, shallow: 1, deep: 2.2, slope: [3.5, 5.5], steps: [10.2, 11.8], deck: 1.2 };
const POOL_GROUND = -0.15;
/** How high the pool's floor (or a step) is at a point inside it: what the view follows down (`Player.followGround`). */
export function poolFloor(x: number, z: number) {
  const { minZ, shallow, deep, slope, steps } = POOL;
  if (x > steps[0] && x < steps[1] && z < minZ + 0.7) return POOL_GROUND - (z < minZ + 0.35 ? shallow / 3 : (2 * shallow) / 3);
  if (z < slope[0]) return POOL_GROUND - shallow;
  if (z > slope[1]) return POOL_GROUND - deep;
  return POOL_GROUND - shallow - ((z - slope[0]) / (slope[1] - slope[0])) * (deep - shallow);
}
/** Whether a point is over the pool's hole. */
export const isOverPool = (x: number, z: number) => x > POOL.minX && x < POOL.maxX && z > POOL.minZ && z < POOL.maxZ;
/** What's under that roof, from the last unit's west wall to reception's east one: minX, maxX, minZ, maxZ. */
export const walkwayRoof = (west: number) => [west - 0.3, 2.7, -WALKWAY - 0.1, 0];

/** The office's plan, over the safe (`traces.ts`). */
export const PLAN_X = 3.3;
/** The register, open on reception's counter (`traces.ts`): the middle of it, on the counter's top. */
export const REGISTER: [number, number, number] = [1.6, 0.9, 3.93];

/** Light switches, a hand in from the door, as in `buildProps`. */
export const SWITCHES: { room: RoomName; x: number; z: number }[] = [
  { room: "reception", x: -0.98, z: 1.0 },
  { room: "office", x: 2.82, z: 2.2 },
  { room: "corridor", x: 0.35, z: 4.82 },
  { room: "lounge", x: 0.55, z: 6.82 },
  { room: "kitchen", x: 2.82, z: 6.45 },
  { room: "washroom", x: -2.45, z: 6.82 },
  { room: "laundry", x: -6.15, z: 6.82 },
  ...UNITS.map(({ name, minX }) => ({ room: name, x: minX + UNIT - 1.55, z: 4.58 })),
];

/** On reception's counter, facing out. */
export const RADIO: [number, number, number] = [2.25, 0.92, 4.4];

/**
 * Where each of the house's things to carry is in the motel, by its name (`buildProps`): on the counter, the desk, the kitchen
 * counter and table, the units' dressers, a washer.
 */
export const ITEMS: Record<string, [number, number, number]> = {
  can: [1.25, 0.9, 4.3],
  bottle: [5.9, 0.9, 9.7],
  book: [5.9, 0.76, 1.75],
  ball: [1.5, 0, 8.0],
  mug: [4.3, 0.74, 7.25],
  jar: [5.95, 0.9, 6.9],
  "music box": [unitX(0) + 0.25, 0.75, 2.05],
  // Clear of the black box on the office desk (`motelFurnish.ts`).
  "photo frame": [5.95, 0.76, 2.9],
  "paint tin": [-5.6, 0, 9.2],
  "thimble tin": [unitX(4) + 0.25, 0.75, 1.1],
  goblet: [unitX(2) + 0.25, 0.75, 1.1],
  bell: [unitX(3) + 0.25, 0.75, 1.1],
  candlestick: [-7.9, 0.92, 7.4],
  doll: [unitX(0) + 0.4, 0.5, 0.4],
  kettle: [5.95, 0.9, 7.5],
};

/** Where the washroom's basins are along its south wall, 0.72 m wide each, with a gap between. */
export const BASINS = [-4.22, -3.48];

/** Taps: the kitchen sink, and the two basins in the washroom. With how wide what's under each is. */
export const TAPS: { room: RoomName; at: [number, number, number]; width: number }[] = [
  { room: "kitchen", at: [6.07, 1.13, 8.4], width: 0.23 },
  ...BASINS.map((x) => ({ room: "washroom" as RoomName, at: [x - 0.03, 0.97, 6.98] as [number, number, number], width: 0.12 })),
];

/** The lounge's television, its back to the east wall, clear of the lounge door's swing. */
export const LOUNGE_TV: [number, number, number] = [2.55, 0, 7.25];

/** The piano against the lounge's north wall. */
export const PIANO: [number, number, number] = [1.75, 0.69, 9.93];

/** The rocking chair in the first unit, in the corner by its window, turned to the bed: clear of the way round the bed. */
export const ROCKER = { at: [unitX(0) + 0.4, 0, 0.4] as [number, number, number], yaw: 0.9 };
/** The office desk, against the east wall under the window, so its chair is out of the way to the kitchen: along the wall, and how far its middle is out from it. */
export const OFFICE_DESK = 2.2;
export const OFFICE_DESK_OUT = 0.37;
/** Along each unit's east wall: the middle of its bed, and of the nightstand on the side toward the door through. */
export const BED_AT = 1.65;
export const NIGHTSTAND_AT = 2.79;
/** How far up the wall over it the unit's telephone is (`roomPhones.ts`, and drawn in `motelFurnish.ts`). */
export const PHONE_UP = 1.28;

/** The key board, on the wall behind reception's counter (`bells.ts`): the middle of its hooks. */
export const KEYS: [number, number, number] = [1.6, 1.72, 4.6];

/** In the room with no number: where along its west wall the bed's head is, and along its east wall the television. */
export const END_BED = 4.75;
/** Its light switch, on its east wall a hand south of its door (`END_DOOR` in `motel.ts`). */
export const END_SWITCH_Z = 4.72;
export const END_TV = 2.2;

/** Under each unit's bed, head to the east wall (`bed` in `furniture.ts`, as the house's bedroom has it). */
const underBeds = UNITS.map(({ name, minX }) => ({
  kind: "bed" as const,
  room: name,
  solid: "bed",
  eye: [minX + UNIT - 1.68, 0.15, BED_AT] as [number, number, number],
  heading: -Math.PI / 2,
  turn: 0.95,
  up: 0.1,
  down: 0.12,
  front: [minX + UNIT - 2.55, BED_AT] as [number, number],
  shows: 0.1,
  where: "under the bed",
}));

/** Under the bed in the room with no number, which is wherever the units end: under whoever's in it. */
export const endHide = (minX: number) => ({
  kind: "bed" as const,
  room: "end room" as RoomName,
  solid: "bed",
  eye: [minX + 1.68, 0.15, END_BED] as [number, number, number],
  heading: Math.PI / 2,
  turn: 0.95,
  up: 0.1,
  down: 0.12,
  front: [minX + 2.55, END_BED] as [number, number],
  shows: 0.1,
  where: "under the bed",
});

/** As `PLACES` in `hide.ts`. */
export const HIDES = [
  ...underBeds,
  // In the shower in the washroom's corner, behind its curtain.
  { kind: "curtain" as const, room: "washroom" as RoomName, solid: "shower-curtain", eye: [-4.1, 1.55, 9.2] as [number, number, number], heading: Math.PI, turn: 0.6, up: 0.3, down: 0.35, front: [-4.1, 8.0] as [number, number], shows: 0.2, where: "behind the shower curtain" },
  // Under the office desk, against the wall.
  { kind: "bed" as const, room: "office" as RoomName, solid: "desk", eye: [6.2 - OFFICE_DESK_OUT, 0.15, OFFICE_DESK] as [number, number, number], heading: -Math.PI / 2, turn: 0.9, up: 0.1, down: 0.12, front: [4.7, OFFICE_DESK - 0.4] as [number, number], shows: 0.12, where: "under the desk" },
];

/** The covered armchair in the office, by the shelves and clear of the way to the kitchen door. */
export const OFFICE_SHEET: [number, number, number] = [3.7, 0.45, 3.7];

/** Under a sheet, as `SHEETS` in `child.ts`: drawn in `motelFurnish.ts`. */
export const SHEETS: { room: RoomName; at: [number, number, number]; solid: string }[] = [
  { room: "office", at: OFFICE_SHEET, solid: "armchair" },
  { room: "room 2", at: [unitX(1) + UNIT - 0.3, 0.8, 0.35], solid: "covered" },
  { room: "room 4", at: [unitX(3) + UNIT - 0.3, 0.8, 0.35], solid: "covered" },
  { room: "laundry", at: [-7.9, 0.8, 9.35], solid: "covered" },
];
