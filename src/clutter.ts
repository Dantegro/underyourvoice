import { Vector3 } from "./babylon";
import { APART, PASSAGES, type RoomName } from "./house";
import { floorIn, surfaceIn } from "./keepsakes";
import type { Finish, Kit } from "./kit";
import { drawCarried, Item } from "./props";
import { NIGHTSTAND_AT, POOL } from "./motelSpots";
import { isMotel } from "./site";
import type { World } from "./world";

interface Thing {
  name: string;
  finish: Finish;
  /** Where it's likeliest to have been left, in order. Elsewhere if none of them is in this house. */
  rooms: RoomName[];
  draw: (k: Kit, f: Finish) => void;
}

/** What a household leaves lying about, to pick up and throw, and for the ghost to. */
const INDOORS: Thing[] = [
  {
    name: "plate",
    finish: "shiny",
    rooms: ["dining room", "kitchen"],
    draw: (k, f) => {
      k.cylinder(f, [0, -0.008, 0], 0.012, 0.14, "#d6cfbd", 0.22);
      k.cylinder(f, [0, 0.0035, 0], 0.001, 0.13, "#c9c1ac");
    },
  },
  {
    name: "jug",
    finish: "shiny",
    rooms: ["kitchen", "dining room"],
    draw: (k, f) => {
      k.lathe(f, [0, -0.09, 0], [[0, 0.09], [0.02, 0.1], [0.1, 0.11], [0.15, 0.085], [0.18, 0.09]], "#b8b2a2", 14);
      k.box(f, [0.05, -0.02, -0.008], [0.075, 0.05, 0.008], "#b8b2a2");
    },
  },
  {
    name: "hairbrush",
    finish: "wood",
    rooms: ["bedroom", "bathroom"],
    draw: (k, f) => {
      k.box(f, [-0.035, -0.012, -0.05], [0.035, 0.006, 0.05], "#5a3b26");
      k.box(f, [-0.03, -0.022, -0.045], [0.03, -0.012, 0.045], "#2a2420");
      k.box(f, [-0.012, -0.008, 0.05], [0.012, 0.004, 0.16], "#5a3b26");
    },
  },
  {
    name: "scissors",
    finish: "shiny",
    rooms: ["sewing room", "kitchen"],
    draw: (k, f) => {
      for (const s of [-1, 1]) {
        k.box(f, [s * 0.006 - 0.004, -0.004, -0.11], [s * 0.006 + 0.004, 0.0, 0.0], "#8c8984");
        k.cylinder(f, [s * 0.022, -0.004, 0.035], 0.006, 0.04, "#2b2a28", 0.04, 12);
      }
    },
  },
  {
    name: "cotton reel",
    finish: "wood",
    rooms: ["sewing room", "spare room"],
    draw: (k, f) => {
      k.cylinder(f, [0, -0.025, 0], 0.006, 0.042, "#8a6a44");
      k.cylinder(f, [0, -0.019, 0], 0.038, 0.032, "#6b2a2a");
      k.cylinder(f, [0, 0.019, 0], 0.006, 0.042, "#8a6a44");
    },
  },
  {
    name: "hammer",
    finish: "wood",
    rooms: ["utility room", "back hall"],
    draw: (k, f) => {
      k.box(f, [-0.012, -0.012, -0.15], [0.012, 0.01, 0.12], "#6b4a2e");
      k.box(f, [-0.06, -0.016, 0.105], [0.05, 0.014, 0.135], "#3a3936");
    },
  },
  {
    name: "shoe",
    finish: "matte",
    rooms: ["hallway", "bedroom"],
    draw: (k, f) => {
      k.box(f, [-0.045, -0.04, -0.13], [0.045, -0.025, 0.13], "#1e1a17");
      k.box(f, [-0.042, -0.025, -0.125], [0.042, 0.02, -0.02], "#3b2a20");
      k.box(f, [-0.04, -0.025, -0.02], [0.04, 0.0, 0.12], "#3b2a20");
    },
  },
];

const OUTDOORS: Omit<Thing, "rooms">[] = [
  {
    name: "flowerpot",
    finish: "matte",
    draw: (k, f) => {
      k.cylinder(f, [0, -0.07, 0], 0.13, 0.11, "#7e4630", 0.15);
      k.cylinder(f, [0, 0.05, 0], 0.005, 0.135, "#2a2018");
    },
  },
  {
    name: "bucket",
    finish: "shiny",
    draw: (k, f) => {
      k.lathe(f, [0, -0.12, 0], [[0, 0.21], [0.24, 0.27], [0.25, 0.28]], "#6d716f", 16);
      k.cylinder(f, [0, -0.12, 0], 0.006, 0.21, "#5d615f");
    },
  },
  {
    name: "watering can",
    finish: "shiny",
    draw: (k, f) => {
      k.cylinder(f, [0, -0.1, 0], 0.18, 0.16, "#566055");
      k.rod(f, [0.06, -0.06, 0], [0.22, 0.1, 0], 0.025, "#566055", 0.018);
      k.box(f, [-0.09, 0.0, -0.01], [-0.075, 0.12, 0.01], "#566055");
    },
  },
  {
    name: "stone",
    finish: "matte",
    draw: (k, f) => k.ball(f, [0, 0, 0], [0.13, 0.08, 0.1], "#6f6b64"),
  },
];

/** Each a thing of its own, as the motel left it: knocked over, picked up, thrown. Drawn standing on y = 0. */
const lamp = (k: Kit, f: Finish) => k.lathe(f, [0, 0, 0], [[0, 0.12], [0.03, 0.1], [0.25, 0.06], [0.28, 0.3], [0.5, 0.26]], "#6a5a40", 14);
const ashtray = (k: Kit, f: Finish) => {
  k.cylinder(f, [0, 0, 0], 0.02, 0.06, "#3a3836");
  for (let i = 0; i < 4; i++) k.place([0, 0.022, 0], i * 1.3, () => k.rod("matte", [0, 0, 0], [0.045, 0.006, 0], 0.005, "#a39a86"));
};
const cup = (k: Kit, f: Finish) => {
  k.lathe(f, [0, 0, 0], [[0, 0.05], [0.008, 0.06], [0.07, 0.078]], "#b9b3a2", 14);
  k.cylinder(f, [0, 0, 0], 0.004, 0.05, "#b9b3a2");
  k.box(f, [0.038, 0.02, -0.006], [0.055, 0.055, 0.006], "#b9b3a2");
};
const MOTEL: { name: string; finish: Finish; draw: (k: Kit, f: Finish) => void; at: (world: World) => [number, number, number][] }[] = [
  {
    name: "desk bell",
    finish: "shiny",
    draw: (k, f) => {
      k.lathe(f, [0, 0, 0], [[0, 0.09], [0.01, 0.09], [0.012, 0.075], [0.04, 0.07], [0.06, 0.05], [0.07, 0.01]], "#8a7a4a", 16);
      k.cylinder(f, [0, 0, 0], 0.004, 0.09, "#5a4e30");
    },
    at: () => [[2.15, 0.9, 3.8]],
  },
  {
    name: "tea caddy",
    finish: "shiny",
    draw: (k, f) => {
      k.cylinder(f, [0, 0, 0], 0.13, 0.09, "#6f2e26");
      k.cylinder(f, [0, 0.13, 0], 0.015, 0.094, "#5a4a2e");
    },
    at: () => [[5.92, 0.9, 7.86]],
  },
  {
    name: "plates",
    finish: "shiny",
    draw: (k, f) => {
      for (let i = 0; i < 4; i++) k.cylinder(f, [0, i * 0.014, 0], 0.012, 0.22, "#a8a597");
    },
    at: () => [[5.9, 0.9, 9.1]],
  },
  { name: "ashtray", finish: "shiny", draw: ashtray, at: (w) => [[0.85, 0.42, 8.52], ...end(w, (minX) => [minX + 0.1, 0.55, 3.67])] },
  { name: "cup", finish: "shiny", draw: cup, at: () => [[1.32, 0.42, 8.68]] },
  {
    name: "glass",
    finish: "shiny",
    draw: (k, f) => {
      k.cylinder(f, [0, 0, 0], 0.1, 0.032, "#8f9a98", 0.036);
      k.cylinder(f, [0, 0, 0], 0.006, 0.034, "#7d8886");
    },
    at: (w) => end(w, (minX) => [minX + 0.32, 0.55, 3.66]),
  },
  {
    name: "tray",
    finish: "shiny",
    draw: (k, f) => {
      k.box(f, [-0.2, 0, -0.14], [0.2, 0.012, 0.14], "#5d5f5c");
      k.lathe(f, [-0.04, 0.012, 0], [[0, 0.1], [0.012, 0.1], [0.05, 0.09], [0.085, 0.045], [0.095, 0.012]], "#73756f", 14);
      k.cylinder(f, [0.13, 0.012, 0.06], 0.07, 0.03, "#8a877c", 0.035);
    },
    // By the door at the end, which has no plate: a tray somebody went on leaving, the dish still under its cover.
    at: (w) => end(w, () => [w.house.rooms.passage.minX + 0.26, 0, 6.28]),
  },
  {
    name: "bedside lamp",
    finish: "shiny",
    draw: lamp,
    // On each unit's nightstand, and the one in the room with no number.
    at: (w) => [...w.rooms.filter((r) => r.name.startsWith("room ")).map((r): [number, number, number] => [r.maxX - 0.22, 0.55, NIGHTSTAND_AT]), ...end(w, (minX) => [minX + 0.22, 0.55, 3.45])],
  },
];
/**
 * The motel's: for the player, and for what's thrown to knock over. The ghost doesn't pick them for its own throws and moves:
 * a lamp in every unit had it throwing wherever it went, and following what it was after less.
 */
export const DECOR = new WeakSet<Item>();

/** Somewhere in the room with no number, if there is one. */
function end(world: World, at: (minX: number) => [number, number, number]): [number, number, number][] {
  const room = world.house.rooms["end room"];
  return room ? [at(room.minX)] : [];
}

/** Metres out from the house that what's outside lies, nearest and furthest, and how far from anything solid. */
const OUT_FROM = [1.2, 6];
const CLEAR_BY = 0.4;

/** One of them, to be picked up as well as knocked about. */
function lay(world: World, item: Item) {
  world.items.push(item);
  world.player.knowOf(item);
}

/** Lays it all about the house and the yard, from the case number. */
export function buildClutter(world: World) {
  const { house } = world;
  // Anywhere it might be left, if none of its own rooms is here: not a passage, nor the room kept apart.
  const anywhere = world.rooms.filter((r) => !PASSAGES.includes(r.name) && !APART.includes(r.name));
  for (const thing of INDOORS) {
    // By name: in the motel the house's parts are other rooms (a unit is the "dining room" part).
    const room = thing.rooms.map((r) => world.roomNamed(r as RoomName)).find(Boolean) ?? anywhere[Math.floor(Math.random() * anywhere.length)];
    const at = surfaceIn(world, room) ?? floorIn(world, room);
    if (at) lay(world, new Item(world, drawCarried(world, thing.name, thing.finish, thing.draw), at));
  }
  const boxes = house.solids.map((m) => m.getBoundingInfo().boundingBox);
  const outline = Object.values(house.outline);
  for (const thing of OUTDOORS) {
    for (let tries = 0; tries < 40; tries++) {
      const side = outline[Math.floor(Math.random() * outline.length)];
      const out = OUT_FROM[0] + Math.random() * (OUT_FROM[1] - OUT_FROM[0]);
      const angle = Math.random() * Math.PI * 2;
      const x = (side.minX + side.maxX) / 2 + Math.cos(angle) * ((side.maxX - side.minX) / 2 + out);
      const z = (side.minZ + side.maxZ) / 2 + Math.sin(angle) * ((side.maxZ - side.minZ) / 2 + out);
      const inHouse = outline.some((r) => x > r.minX - 1 && x < r.maxX + 1 && z > r.minZ - 1 && z < r.maxZ + 1);
      const inSomething = boxes.some(({ minimumWorld: min, maximumWorld: max }) => x > min.x - CLEAR_BY && x < max.x + CLEAR_BY && z > min.z - CLEAR_BY && z < max.z + CLEAR_BY);
      // Not over the motel's drained pool: it fell in as everything settled, and was put back in the air above it ever after.
      const inPool = isMotel && x > POOL.minX - CLEAR_BY && x < POOL.maxX + CLEAR_BY && z > POOL.minZ - CLEAR_BY && z < POOL.maxZ + CLEAR_BY;
      if (inHouse || inSomething || inPool) continue;
      lay(world, new Item(world, drawCarried(world, thing.name, thing.finish, thing.draw), new Vector3(x, -0.15, z)));
      break;
    }
  }
}

/**
 * The motel's own, where they always are: laid before anything is put down anywhere it fits (keepsakes, the stethoscope, the
 * rest of the clutter), which would otherwise take a nightstand's top first and have the lamp set down on it.
 */
export function layMotel(world: World) {
  if (!isMotel) return;
  for (const thing of MOTEL) {
    for (const at of thing.at(world)) {
      const item = new Item(world, drawCarried(world, thing.name, thing.finish, thing.draw), new Vector3(...at));
      DECOR.add(item);
      lay(world, item);
    }
  }
}
