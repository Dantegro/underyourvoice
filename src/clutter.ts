import { Vector3 } from "./babylon";
import type { RoomName } from "./house";
import { floorIn, surfaceIn } from "./keepsakes";
import type { Finish, Kit } from "./kit";
import { drawCarried, Item } from "./props";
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
    draw: (k, f) => k.lathe(f, [0, -0.12, 0], [[0, 0.21], [0.24, 0.27], [0.25, 0.28]], "#6d716f", 16),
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

/** Metres out from the house that what's outside lies, nearest and furthest, and how far from anything solid. */
const OUT_FROM = [1.2, 6];
const CLEAR_BY = 0.4;

/** Lays it all about the house and the yard, from the case number. */
export function buildClutter(world: World) {
  const { house } = world;
  for (const thing of INDOORS) {
    const room = thing.rooms.map((r) => house.rooms[r as keyof typeof house.rooms]).find(Boolean) ?? world.rooms[Math.floor(Math.random() * world.rooms.length)];
    const at = surfaceIn(world, room) ?? floorIn(world, room);
    if (at) world.items.push(new Item(world, drawCarried(world, thing.name, thing.finish, thing.draw), at));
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
      if (inHouse || inSomething) continue;
      world.items.push(new Item(world, drawCarried(world, thing.name, thing.finish, thing.draw), new Vector3(x, -0.15, z)));
      break;
    }
  }
}
