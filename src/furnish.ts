import { BARRIER, type Room, type Rooms } from "./house";
import { doll } from "./decay";
import { BACK_DOOR, BACK_DOOR_WIDE } from "./exterior";
import { birdcage, candelabra, chinaCabinet, crow, cup, dressForm, glass, ironBed, laidTable, piano, plate, range, rolls, sewingMachine, atticStairs, stool, trunk } from "./fittings";
import { bed, books, carcass, chair, chest, clutter, coat, coveredChair, coveredTall, drawer, drawnDoor, framed, leaf, litter, radiator, shelves, sofa, table, turned } from "./furniture";
import type { Kit } from "./kit";
import { rug } from "./rugs";
import { ART, MARK, shade } from "./textures";
import { shuffled } from "./vary";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
/** Different pictures every visit, and all of them before any repeats. */
const deal = <T>(options: T[]) => {
  let left: T[] = [];
  return () => {
    if (left.length === 0) left = shuffled(options);
    return left.pop()!;
  };
};

const SHEET = "#b3ad9c";
const DARK = "#3a281c";
const OAK = "#57402c";
/** Not all of it the same brown (2026-12-10): pale, yellowish deal in the kitchen and the sewing room, red mahogany in the dining room. */
const PINE = "#7a5d3e";
const MAHOGANY = "#3f1d15";
const METAL = "#6d7073";
const BRASS = "#6f5c33";
const WHITE = "#a8a597";
const GILT = "#4a3a1d";

const HEIGHT = 2.7;

/** The hood of a tall clock: columns either side of its face, and two scrolls over it that don't meet. */
function clockTop(k: Kit, half: number, depth: number, from: number, to: number) {
  for (const x of [-half + 0.025, half - 0.025]) k.lathe("wood", [x, from + 0.02, depth + 0.012], [[0, 0.04], [0.02, 0.05], [0.04, 0.03], [0.22, 0.036], [to - from - 0.1, 0.028], [to - from - 0.08, 0.046], [to - from - 0.06, 0.04]], shade(DARK, 1.3), 10);
  k.box("wood", [-half - 0.02, to - 0.05, 0], [half + 0.02, to - 0.02, depth + 0.03], shade(DARK, 1.1));
  k.box("wood", [-half - 0.035, to - 0.02, 0], [half + 0.035, to + 0.01, depth + 0.045], shade(DARK, 1.3));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const at = (t: number): [number, number, number] => [side * (half + 0.02 - t * (half - 0.05)), to + 0.02 + 0.12 * t * t, depth];
      k.rod("wood", at(i / 7), at((i + 1) / 7), 0.036, shade(DARK, 1.25), 0.036, 7);
    }
    k.rod("wood", [side * 0.07, to + 0.14, depth - 0.02], [side * 0.07, to + 0.14, depth + 0.024], 0.064, shade(DARK, 1.35), 0.064, 14);
  }
  for (const x of [-half, 0, half]) k.lathe("shiny", [x, to + 0.01, depth - 0.02], [[0, 0.03], [0.012, 0.04], [0.02, 0.016], [0.034, 0.03], [0.06, 0.046], [0.084, 0.03], [0.1, 0.012], [0.13, 0.002]], BRASS, 12);
}

/** Off the hook, on a cabinet top 0.9 m up: the dial, the cradle with nothing on it, and its cord over the edge. Its back's at z = 0. */
export function telephone(k: Kit) {
  // Telephone, off the hook.
  k.place([-0.38, 0.9, 0.18], 0.3, () => {
    const black = "#151417";
    k.box("shiny", [-0.09, 0, -0.08], [0.09, 0.03, 0.08], black);
    k.lathe("shiny", [0, 0.028, 0], [[0, 0.17], [0.02, 0.15], [0.045, 0.1], [0.06, 0.09]], black, 22);
    // Its dial, and the cradle with nothing on it.
    k.place([0, 0.055, 0.052], 0, () => {
      k.rod("shiny", [0, 0, 0], [0, 0, 0.012], 0.084, "#2c2a2e", 0.08, 22);
      for (let i = 0; i < 10; i++) k.rod("matte", [Math.sin(i * 0.56 + 0.4) * 0.03, Math.cos(i * 0.56 + 0.4) * 0.03, 0.01], [Math.sin(i * 0.56 + 0.4) * 0.03, Math.cos(i * 0.56 + 0.4) * 0.03, 0.0125], 0.012, "#8d866f", 0.012, 8);
      k.ball("shiny", [0, 0, 0.012], [0.03, 0.03, 0.006], BRASS);
    }, -0.7);
    for (const side of [-1, 1]) {
      k.rod("shiny", [side * 0.05, 0.08, -0.02], [side * 0.075, 0.12, -0.02], 0.014, BRASS, 0.012, 8);
      for (const z of [-0.04, 0]) k.rod("shiny", [side * 0.075, 0.118, -0.02], [side * 0.085, 0.135, z - 0.0], 0.01, BRASS, 0.008, 6);
    }
  });
  k.rod("shiny", [-0.53, 0.93, 0.12], [-0.56, 0.93, 0.32], 0.028, "#17161a");
  for (const [x, z] of [[-0.53, 0.12], [-0.56, 0.32]]) k.lathe("shiny", [x, 0.9, z], [[0, 0.056], [0.006, 0.06], [0.016, 0.05], [0.03, 0.032], [0.044, 0.02]], "#17161a", 14);
  // Its cord, over the edge.
  for (let i = 0; i < 16; i++) k.rod("cloth", [-0.5 - i * 0.004 + 0.01 * Math.sin(i * 1.9), 0.905 - Math.max(0, i - 9) * 0.03, 0.28 + i * 0.011], [-0.504 - i * 0.004 + 0.01 * Math.sin((i + 1) * 1.9), 0.905 - Math.max(0, i - 8) * 0.03, 0.291 + i * 0.011], 0.008, "#2a1d16", 0.008, 5);
}

/** Its back against z = 0. */
export function toilet(k: Kit) {
  k.solid("toilet", [-0.2, 0, 0], [0.2, 0.42, 0.65]);
  k.solid("toilet", [-0.24, 0.42, 0], [0.24, 0.85, 0.2]);
  k.box("shiny", [-0.23, 0.42, 0.01], [0.23, 0.83, 0.19], WHITE);
  k.box("shiny", [-0.25, 0.81, 0], [0.25, 0.85, 0.21], WHITE);
  k.place([0, 0, 0.38], 0, () => k.shell("shiny", [[0.4, 0.185, 0.24], [0.37, 0.19, 0.245], [0.3, 0.165, 0.21], [0.2, 0.105, 0.14], [0.12, 0.1, 0.14], [0.04, 0.125, 0.18], [0, 0.13, 0.185]], WHITE, 0.1));
  k.ball("shiny", [0, 0.385, 0.42], [0.39, 0.07, 0.48], WHITE);
  k.rod("shiny", [-0.23, 0.74, 0.12], [-0.28, 0.74, 0.12], 0.02, METAL, 0.02, 8);
  k.rod("shiny", [-0.275, 0.745, 0.12], [-0.275, 0.72, 0.2], 0.014, METAL, 0.018, 8);
  k.ball("matte", [0, 0.415, 0.43], [0.24, 0.045, 0.3], "#120f0c");
  k.place([0, 0.43, 0.21], 0, () => k.ball("shiny", [0, 0.22, 0], [0.37, 0.44, 0.03], WHITE), 0.1);
}

/** In a stand, with a cupboard under it, against z = 0. */
export function basin(k: Kit) {
  // Basin set in a stand.
  // To the top of the basin, under the stain on it: lower, what was left in it was cut through by the stain.
  k.solid("sink", [-0.35, 0, 0], [0.35, 0.856, 0.45]);
  carcass(k, "wood", [-0.33, 0.03, 0.02], [0.33, 0.78, 0.4], "#59605a", []);
  clutter(k, -0.3, 0.3, 0.05, 0.2, 0.3, 0.5);
  k.rod("shiny", [-0.03, 0.78, 0.2], [-0.03, 0.5, 0.2], 0.04, METAL);
  k.rod("shiny", [-0.03, 0.5, 0.2], [-0.03, 0.5, 0.03], 0.04, METAL);
  for (const x of [-0.31, 0.01]) {
    leaf(k, [x, 0.08, 0.415], 0.3, 0.66, x < 0 ? "low" : "high", "cupboard", (own) => {
      own.box("wood", [0, 0, -0.015], [0.3, 0.66, 0], "#656d66");
      own.ball("shiny", [x < 0 ? 0.26 : 0.04, 0.52, 0.015], 0.03, METAL);
    });
  }
  k.box("shiny", [-0.36, 0.78, 0], [0.36, 0.85, 0.46], WHITE);
  k.ball("shiny", [-0.03, 0.85, 0.26], [0.44, 0.012, 0.3], "#6f6c5f");
  k.ball("matte", [-0.03, 0.853, 0.26], [0.1, 0.012, 0.1], "#0f0c0a");
  k.flat("mark", MARK.stain, [-0.03, 0.857, 0.26], 0.4, 0.28);
  k.rod("shiny", [-0.03, 0.85, 0.06], [-0.03, 1.0, 0.06], 0.03, METAL);
  k.rod("shiny", [-0.03, 1.0, 0.06], [-0.03, 0.96, 0.18], 0.025, METAL);
}

/** Fills every room. Anything solid keeps clear of the doors' swing, the switches and the windows. */
export function furnish(rooms: Rooms, kits: Map<Room, Kit>) {
  const portrait = deal(ART.portraits);
  const landscape = deal(ART.landscapes);
  const print = deal(ART.prints);

  /** Draws with one of the room's walls as the back: local z = 0 is the wall, and +z is into the room. */
  const inside = (room: Room) => {
    const k = kits.get(room)!;
    return {
      k,
      /** Local +x is east. */
      south: (x: number, draw: () => void) => k.place([x, 0, room.minZ], 0, draw),
      /** Local +x is west. */
      north: (x: number, draw: () => void) => k.place([x, 0, room.maxZ], Math.PI, draw),
      /** Local +x is south. */
      west: (z: number, draw: () => void) => k.place([room.minX, 0, z], Math.PI / 2, draw),
      /** Local +x is north. */
      east: (z: number, draw: () => void) => k.place([room.maxX, 0, z], -Math.PI / 2, draw),
    };
  };
  const web = (room: Room, x: "minX" | "maxX", z: "minZ" | "maxZ") => {
    const k = kits.get(room)!;
    const sx = x === "minX" ? 1 : -1;
    const sz = z === "minZ" ? 1 : -1;
    const size = rand(0.5, 0.8);
    const at = size * 0.33;
    // Across the corner from wall to wall (0.33 * √2 each side), not through them into a doorway or the room next door.
    k.place([room[x] + sx * at, HEIGHT - size * 0.5, room[z] + sz * at], Math.atan2(sx, sz), () => k.picture("mark", MARK.web, [0, 0, 0], size * 0.9, size));
  };
  /** A patch on the ceiling. */
  const overhead = (room: Room, mark: number, x: number, z: number, size: number) => {
    const k = kits.get(room)!;
    k.place([x, HEIGHT - 0.004, z], 0, () => k.picture("mark", mark, [0, 0, 0], size, size), Math.PI / 2);
  };

  {
    const room = rooms.hallway;
    const { k, east, west } = inside(room);
    rug(k, "runner", [-0.5, 1.1], [0.5, 6.5]);
    east(4.2, () => {
      chest(k, "cabinet", 1.2, 0.4, 0.9, OAK, 3, 1);
      framed(k, ART.mirror, 0, 1.55, 0.6, 0.75, "mirror", GILT);
      telephone(k);
      k.flat("art", pick(ART.papers), [0.42, 0.904, 0.2], 0.2, 0.28, 0.4);
    });
    west(3.6, () => {
      k.box("wood", [-0.75, 1.62, 0], [0.75, 1.76, 0.025], DARK);
      coat(k, -0.5, 1.6, 0.95, "#1e1c1c");
      coat(k, 0.12, 1.6, 0.75, "#3c3226");
      for (const x of [-0.2, 0.5]) k.rod("shiny", [x, 1.68, 0], [x, 1.68, 0.09], 0.025, BRASS);
      k.ball("cloth", [0.5, 1.7, 0.1], [0.26, 0.12, 0.2], "#26211c"); // a hat
    });
    k.place([0.8, 0, 0.3], 0, () => {
      k.solid("stand", [-0.13, 0, -0.13], [0.13, 0.5, 0.13]);
      k.cylinder("shiny", [0, 0, 0], 0.5, 0.2, "#4c4030", 0.26);
      k.rod("cloth", [-0.03, 0.1, 0], [-0.1, 0.85, 0.06], 0.04, "#15151a", 0.06);
      k.rod("wood", [0.04, 0.1, 0], [0.1, 0.88, -0.04], 0.025, DARK);
    });
    west(0.75, () => framed(k, portrait(), 0, 1.6, 0.36, 0.46));
    east(1.35, () => framed(k, landscape(), 0, 1.62, 0.5, 0.36));
    east(0.65, () => framed(k, print(), 0, 1.55, 0.36, 0.4));
    west(4.75, () => {
      framed(k, portrait(), 0.1, 1.62, 0.4, 0.5);
    });
    litter(k, 0, 0.8, 0.35, 3, [...ART.papers, ART.typed]);
    k.flat("mark", MARK.drag, [-0.1, 0.004, 5.6], 1.8, 1, 1.4);
    overhead(room, MARK.ring, 0.3, 5.2, 1.1);
    web(room, "minX", "minZ");
  }

  {
    const room = rooms["back hall"];
    const { k, north, south } = inside(room);
    rug(k, "runner", [-4.2, 5.75], [-1.5, 6.4]);
    north(-3.85, () => {
      chest(k, "linen-cupboard", 0.9, 0.5, 2, "#6a6252", 2, 1);
    });
    south(-3, () => {
      k.place([0, 0, 0.18], 0, () => table(k, "side-table", 0.6, 0.32, 0.72, DARK, 0.04));
      k.lathe("shiny", [-0.16, 0.72, 0.16], [[0, 0.06], [0.008, 0.07], [0.02, 0.05], [0.05, 0.07], [0.1, 0.12], [0.14, 0.11], [0.17, 0.06], [0.19, 0.055], [0.205, 0.085], [0.205, 0.075], [0.19, 0.04]], "#4d5a58", 20);
      for (let i = 0; i < 7; i++) {
        const tip: [number, number, number] = [-0.16 + rand(-0.14, 0.14), rand(1.1, 1.25), 0.18 + rand(-0.08, 0.1)];
        k.rod("matte", [-0.16, 0.9, 0.16], tip, 0.007, "#3b3322");
        k.ball("cloth", tip, [0.05, 0.035, 0.05], pick(["#33201c", "#40301f", "#2a1c1a"]));
      }
      framed(k, portrait(), 0, 1.65, 0.42, 0.54);
      framed(k, print(), -0.9, 1.6, 0.36, 0.4);
      framed(k, landscape(), 0.95, 1.6, 0.5, 0.36);
    });
    k.flat("mark", MARK.stain, [-2.1, 0.013, 6.7], 0.9, 0.7);
    overhead(room, MARK.ring, -2.4, 6, 1.2);
    web(room, "maxX", "maxZ");
  }

  {
    const room = rooms.study;
    const { k, north, south, east, west } = inside(room);
    rug(k, "red", [-4.1, 1], [-2.3, 3.3]);
    // Stands out from the wall, open on both sides.
    k.place([-3.5, 0, 4.2], Math.PI / 2, () =>
      shelves(k, "bookshelf", 1.6, 0.35, 2, DARK, 5, (y, gap) => {
        books(k, -0.76, 0.76, y, 0.33, gap);
        books(k, -0.76, 0.76, y, 0.17, gap);
      }, true),
    );
    north(-4.3, () => {
      shelves(k, "bookcase", 1.35, 0.28, 2.1, DARK, 5, (y, gap) => books(k, -0.64, 0.64, y, 0.24, gap));
    });
    west(1.7, () => {
      // Desk: drawers either side of the knees.
      k.solid("desk", [-0.8, 0, 0], [0.8, 0.75, 0.7]);
      k.box("wood", [-0.82, 0.71, 0], [0.82, 0.75, 0.72], OAK);
      k.box("cloth", [-0.45, 0.75, 0.2], [0.45, 0.753, 0.65], "#24301f");
      for (const x of [-0.55, 0.55]) {
        k.box("wood", [x - 0.24, 0, 0.02], [x + 0.24, 0.71, 0.66], DARK);
        k.box("wood", [x - 0.255, 0, 0.01], [x + 0.255, 0.05, 0.69], shade(DARK, 0.8));
        for (const side of [-1, 1]) k.rod("wood", [x + side * 0.232, 0.05, 0.665], [x + side * 0.232, 0.7, 0.665], 0.026, shade(DARK, 1.2), 0.026, 8);
        for (let i = 0; i < 3; i++) {
          drawer(k, [x - 0.21, 0.06 + i * 0.22, 0.68], 0.42, 0.19, 0.5, OAK, (own) => {
            own.rod("shiny", [0, 0, 0], [0, 0, 0.012], 0.014, BRASS);
            own.ball("shiny", [0, 0.005, 0.016], 0.03, BRASS);
          }, { ajar: Math.random() < 0.25 ? rand(0.02, 0.07) : 0, thick: 0.03 });
        }
      }
      // Typewriter with a page in it.
      k.place([-0.1, 0.75, 0.36], 0.1, () => {
        k.box("shiny", [-0.17, 0, -0.16], [0.17, 0.09, 0.06], "#1b1d1f");
        k.box("shiny", [-0.15, 0, 0.06], [0.15, 0.05, 0.18], "#232629");
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < 9; i++) k.cylinder("shiny", [-0.12 + i * 0.03, 0.05, 0.08 + row * 0.035], 0.012, 0.02, "#8a8676", 0.02, 6);
        }
        k.rod("shiny", [-0.2, 0.12, -0.08], [0.2, 0.12, -0.08], 0.045, "#101113");
        k.place([0, 0.2, -0.1], 0, () => k.picture("art", ART.typed, [0, 0, 0], 0.2, 0.22), -0.2);
      });
      k.lathe("shiny", [0.65, 0.75, 0.2], [[0, 0.17], [0.012, 0.175], [0.02, 0.13], [0.03, 0.05], [0.05, 0.03], [0.1, 0.022], [0.115, 0.04], [0.13, 0.022], [0.24, 0.018], [0.28, 0.034], [0.3, 0.02]], BRASS, 18);
      // Its green glass and bulb are the room's lamp (`Room.standAt`): the study is lit from the desk.
      room.standAt(k.toWorld([0.65, 1.06, 0.22]), Math.PI / 2);
      k.flat("art", ART.typed, [0.28, 0.757, 0.55], 0.2, 0.26, 0.5);
      k.flat("art", pick(ART.papers), [-0.6, 0.757, 0.5], 0.2, 0.28, -0.3);
    });
    k.place([-3.85, 0, 1.75], -1.9, () => chair(k, OAK));
    west(3.68, () => {
      chest(k, "filing-cabinet", 0.5, 0.5, 1.25, "#4c5149", 1, 4, "shiny");
      k.box("matte", [-0.2, 1.25, 0.1], [0.14, 1.3, 0.36], "#6b5a3f");
      k.box("matte", [-0.18, 1.3, 0.12], [0.12, 1.33, 0.38], "#5c4f3a");
    });
    k.place([-4.6, 0, 0.42], 0, () => {
      // Stepped to the ball, which is round: one box to the top left what was put on it in the air.
      k.solid("globe", [-0.24, 0, -0.24], [0.24, 0.755, 0.24]);
      k.solid("globe", [-0.17, 0.755, -0.17], [0.17, 0.86, 0.17]);
      k.solid("globe", [-0.1, 0.86, -0.1], [0.1, 0.95, 0.1]);
      for (const a of [0, 2.1, 4.2]) k.rod("wood", [Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18], [0, 0.45, 0], 0.035, DARK);
      k.rod("wood", [0, 0.4, 0], [0, 0.6, 0], 0.04, DARK);
      k.ball("shiny", [0, 0.76, 0], 0.38, "#4a5040");
      // The ring it's held in, and the one it turns in.
      for (let i = 0; i < 28; i++) {
        const [a, b] = [(i / 28) * Math.PI * 2, ((i + 1) / 28) * Math.PI * 2];
        k.rod("wood", [Math.sin(a) * 0.222, 0.74, Math.cos(a) * 0.222], [Math.sin(b) * 0.222, 0.74, Math.cos(b) * 0.222], 0.03, DARK, 0.03, 6);
        k.rod("shiny", [Math.sin(a) * 0.205, 0.76 + Math.cos(a) * 0.205, 0.02], [Math.sin(b) * 0.205, 0.76 + Math.cos(b) * 0.205, 0.02], 0.012, BRASS, 0.012, 5);
      }
      for (const a of [0.5, 2.6, 4.7]) k.rod("wood", [Math.sin(a) * 0.05, 0.56, Math.cos(a) * 0.05], [Math.sin(a) * 0.22, 0.73, Math.cos(a) * 0.22], 0.024, DARK, 0.02, 8);
      for (let i = 0; i < 7; i++) {
        const a = rand(0, 6);
        const b = rand(-0.8, 0.8);
        k.ball("shiny", [Math.sin(a) * Math.cos(b) * 0.14, 0.76 + Math.sin(b) * 0.14, Math.cos(a) * Math.cos(b) * 0.14], [0.14, 0.12, 0.14], "#6d5c3c");
      }
    });
    k.place([-1.8, 0, 4.6], Math.PI, () => coveredChair(k, 0.8, 0.8, SHEET));
    east(0.65, () => framed(k, portrait(), 0, 1.62, 0.5, 0.62, "art", GILT));
    east(3.65, () => {
      k.box("wood", [-0.5, 1.2, 0], [0.5, 1.95, 0.02], "#6d5a3c");
      k.picture("art", ART.map, [0.18, 1.62, 0.023], 0.5, 0.5);
      for (const [x, y] of [[-0.3, 1.75], [-0.27, 1.42], [0.2, 1.3]]) k.picture("art", pick([...ART.papers, ART.typed]), [x, y, 0.025], 0.18, 0.24, rand(-0.2, 0.2));
      // String between pins.
      for (const [x1, y1, x2, y2] of [[0.1, 1.7, -0.3, 1.82], [0.26, 1.55, -0.27, 1.5], [0.1, 1.7, 0.26, 1.55]]) k.rod("matte", [x1, y1, 0.03], [x2, y2, 0.03], 0.005, "#7a2018");
    });
    south(-1.5, () => framed(k, print(), 0, 1.6, 0.34, 0.4));
    litter(k, -3.2, 2.2, 0.9, 6, [...ART.papers, ART.typed, ART.typed]);
    // Books pulled from the shelves.
    for (let i = 0; i < 6; i++) {
      const thick = rand(0.03, 0.05);
      k.place([rand(-3, -2.5), 0, rand(3.4, 4.8)], rand(0, 6), () => k.box("matte", [-0.07, 0, -0.1], [0.07, thick, 0.1], pick(["#4a2620", "#24342a", "#2a2c40"])));
    }
    overhead(room, MARK.crack, -3, 2.4, 1.8);
    web(room, "minX", "maxZ");
  }

  {
    const room = rooms["living room"];
    const { k, north, south, east, west } = inside(room);
    rug(k, "red", [3.25, 1.15], [5.5, 3.75]);
    k.place([2.9, 0, 0.65], Math.PI / 2, () =>
      shelves(k, "bookcase", 1.3, 0.3, 2, OAK, 5, (y, gap) => books(k, -0.61, rand(0, 0.61), y, 0.24, gap), true),
    );
    south(2.05, () => {
      // Fireplace, long cold.
      k.solid("fireplace", [-0.65, 0, 0], [0.65, 1.2, 0.4]);
      k.solid("fireplace", [-0.5, 1.2, 0], [0.5, HEIGHT, 0.25]);
      k.box("brick", [-0.5, 1.2, 0], [0.5, HEIGHT, 0.25], "#8f8478");
      for (const x of [-0.62, 0.38]) k.box("brick", [x, 0, 0], [x + 0.24, 1.1, 0.34], "#9a8c80");
      k.box("brick", [-0.4, 0.75, 0], [0.4, 1.1, 0.335], "#9a8c80");
      k.box("brick", [-0.4, 0, 0], [0.4, 0.75, 0.04], "#2a2522");
      k.box("wood", [-0.74, 1.165, 0], [0.74, 1.2, 0.44], DARK);
      k.box("wood", [-0.7, 1.13, 0], [0.7, 1.165, 0.415], shade(DARK, 1.15));
      k.box("wood", [-0.66, 1.06, 0], [0.66, 1.13, 0.38], shade(DARK, 0.8));
      // Carved along the front of it, and a column down each side.
      for (let i = -6; i <= 6; i++) k.ball("wood", [i * 0.094, 1.095, 0.382], [0.07, 0.05, 0.02], shade(DARK, i % 2 ? 1.25 : 1));
      // A board over the opening, with a keystone, and leaves going out from it.
      k.box("wood", [-0.53, 0.86, 0.33], [0.53, 1.06, 0.352], shade(DARK, 0.9));
      k.box("wood", [-0.06, 0.84, 0.34], [0.06, 1.07, 0.378], shade(DARK, 1.2));
      k.ball("wood", [0, 0.955, 0.378], [0.08, 0.12, 0.03], shade(DARK, 1.35));
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) for (const way of [-1, 1]) k.place([side * (0.12 + i * 0.085), 0.96 + way * 0.018, 0.352], 0, () => k.ball("wood", [0, 0, 0], [0.095, 0.034, 0.022], shade(DARK, way > 0 ? 1.3 : 1.1)), 0, side * way * 0.45);
        k.box("wood", [side * 0.585 - 0.06, 0, 0.33], [side * 0.585 + 0.06, 0.12, 0.39], DARK);
        k.box("wood", [side * 0.585 - 0.055, 0.98, 0.33], [side * 0.585 + 0.055, 1.06, 0.385], DARK);
        k.lathe("wood", [side * 0.585, 0.12, 0.355], [[0, 0.1], [0.02, 0.11], [0.05, 0.07], [0.2, 0.084], [0.5, 0.074], [0.76, 0.062], [0.79, 0.09], [0.82, 0.07], [0.86, 0.1]], shade(DARK, 1.1), 16);
      }
      // A fender.
      k.solid("fender", [-0.62, 0, 0.7], [0.62, 0.17, 0.74]);
      for (const [a, b] of [[[-0.6, 0.72], [0.6, 0.72]], [[-0.6, 0.72], [-0.6, 0.4]], [[0.6, 0.72], [0.6, 0.4]]]) for (const y of [0.06, 0.15]) k.rod("shiny", [a[0], y, a[1]], [b[0], y, b[1]], 0.018, BRASS, 0.018, 8);
      for (let i = 0; i <= 14; i++) k.rod("shiny", [-0.6 + i * 0.0857, 0.03, 0.72], [-0.6 + i * 0.0857, 0.17, 0.72], 0.011, BRASS, 0.011, 6);
      for (const x of [-0.6, 0.6]) k.ball("shiny", [x, 0.19, 0.72], 0.04, BRASS);
      k.box("matte", [-0.62, 0, 0.34], [0.62, 0.03, 0.75], "#3a3733");
      k.flat("art", ART.ash, [0, 0.012, 0.2], 0.76, 0.32);
      for (let i = 0; i < 4; i++) k.rod("wood", [-0.25, 0.1 + i * 0.03, 0.12 + i * 0.05], [0.25, 0.08 + i * 0.05, 0.24 - i * 0.04], 0.07, "#0f0c0a");
      for (const x of [-0.18, 0, 0.18]) k.box("shiny", [x - 0.012, 0.012, 0.08], [x + 0.012, 0.064, 0.32], "#17171a");
      for (const x of [-0.28, 0.28]) k.rod("shiny", [x, 0, 0.3], [x, 0.28, 0.3], 0.025, "#17171a");
      k.picture("mark", MARK.soot, [0, 0.95, 0.338], 0.8, 0.36);
      k.place([0, 0, 0.25], 0, () => framed(k, portrait(), 0, 1.82, 0.5, 0.64, "art", GILT));
      for (const [x, h] of [[-0.55, 0.16], [-0.44, 0.09], [0.5, 0.2]]) {
        k.lathe("shiny", [x, 1.2, 0.32], [[0, 0.09], [0.008, 0.095], [0.014, 0.06], [0.022, 0.03], [0.03, 0.028], [0.038, 0.05], [0.044, 0.04]], BRASS, 14);
        k.cylinder("matte", [x, 1.24, 0.32], h, 0.035, "#9c9274", 0.03);
        for (let i = 0; i < 3; i++) k.rod("matte", [x + 0.014, 1.24 + h * rand(0.5, 1), 0.325], [x + 0.019, 1.24 + h * rand(0, 0.3), 0.33], 0.012, "#948b6e", 0.007, 5);
      }
    });
    west(3.75, () => {
      // Grandfather clock. It stopped.
      k.solid("clock", [-0.25, 0, 0], [0.25, 2.1, 0.3]);
      k.box("wood", [-0.25, 0, 0], [0.25, 0.5, 0.3], DARK);
      k.box("wood", [-0.19, 0.5, 0], [0.19, 1.55, 0.25], DARK);
      k.box("matte", [-0.12, 0.6, 0.24], [0.12, 1.45, 0.256], "#0c0a08");
      k.rod("shiny", [0, 1.4, 0.262], [0.02, 0.85, 0.262], 0.012, BRASS);
      k.ball("shiny", [0.022, 0.82, 0.262], [0.1, 0.1, 0.02], BRASS);
      k.box("wood", [-0.25, 1.55, 0], [0.25, 2.04, 0.3], DARK);
      k.picture("art", ART.clock, [0, 1.79, 0.304], 0.38, 0.38);
      clockTop(k, 0.25, 0.3, 1.55, 2.06);
      for (const x of [-0.17, 0.17]) k.lathe("wood", [x, 0.52, 0.235], [[0, 0.05], [0.03, 0.06], [0.06, 0.036], [0.5, 0.046], [0.92, 0.036], [0.96, 0.06], [1, 0.05]], shade(DARK, 1.25), 12);
      k.box("wood", [-0.17, 0.1, 0.295], [0.17, 0.4, 0.312], shade(DARK, 1.15));
      for (const x of [-0.2, 0.2]) k.lathe("wood", [x, 0, 0.26], [[0, 0.06], [0.02, 0.085], [0.04, 0.06]], shade(DARK, 0.8), 12);
      for (const x of [-0.05, 0.06]) {
        k.rod("shiny", [x, 1.4, 0.258], [x, 1.0, 0.258], 0.005, BRASS, 0.005, 4);
        k.rod("shiny", [x, 1.0, 0.262], [x, 0.86 + x, 0.262], 0.036, BRASS, 0.036, 12);
      }
    });
    east(2.3, () => {
      sofa(k, "sofa", 2.2, 0.9, "#4f4436", 3);
      k.place([0.55, 0.56, 0.5], 0.4, () => k.model("cushion", { cloth: "#5a2f2a" }), -0.5);
      framed(k, landscape(), 0.1, 1.7, 0.8, 0.5, "art", GILT);
    });
    k.place([4.35, 0, 2.3], 0, () => {
      table(k, "coffee-table", 1.1, 0.8, 0.45, OAK, 0.05);
      k.cylinder("shiny", [-0.35, 0.45, -0.2], 0.012, 0.2, WHITE, 0.24);
      k.cylinder("shiny", [0.3, 0.45, -0.22], 0.09, 0.06, "#7f7a68", 0.08);
      k.flat("art", pick(ART.papers), [0.28, 0.455, 0.1], 0.26, 0.34, 0.4);
    });
    k.place([2.4, 0, 4.75], 0, () => {
      table(k, "radio-table", 1, 0.5, 0.8, DARK, 0.05);
      k.box("cloth", [-0.35, 0.8, -0.2], [0.35, 0.803, 0.2], "#8d866f");
    });
    south(5.88, () => k.place([0, 0, 0.14], 0.35, () => sofa(k, "armchair", 0.75, 0.7, "#3f4636", 1)));
    north(5.6, () => piano(k, "#241811"));
    k.place([5.6, 0, 4.2], Math.PI, () => stool(k, 0.5, "#241811"));
    k.place([3.42, 0, 0.36], 0, () => {
      // Its shade and bulb are the room's lamp (`Room.standAt`): the room is lit from here. The solid stops below the shade, and
      // the shade has none on purpose: a box round it would hold the bulb, and every trace to the lamp (the bake, a shadow's
      // line to the bulb) would end in it. What's seen through a lampshade's width at head height is the price.
      k.solid("lamp", [-0.14, 0, -0.14], [0.14, 1.3, 0.14]);
      k.lathe("shiny", [0, 0, 0], [[0, 0.28], [0.014, 0.29], [0.024, 0.22], [0.04, 0.1], [0.07, 0.05], [0.12, 0.034], [0.5, 0.03], [0.53, 0.06], [0.56, 0.03], [0.9, 0.028], [0.93, 0.056], [0.96, 0.028], [1.36, 0.026]], BRASS, 20);
      // Knocked a little crooked.
      k.place([0, 1.34, 0], 0, () => room.standAt(k.toWorld([0, 0.12, 0]), 0, 0.12), 0, 0.12);
    });
    east(4.15, () => radiator(k, 0.8));
    north(5.4, () => framed(k, print(), -0.45, 1.68, 0.36, 0.4));
    k.place([6.12, 1.86, 4.5], 0, () => birdcage(k, 0.34));
    north(1.75, () => framed(k, portrait(), -0.6, 1.65, 0.42, 0.52));
    litter(k, 3.6, 3.9, 0.5, 4, ART.papers);
    k.flat("mark", MARK.stain, [2.2, 0.004, 1.2], 0.8, 0.8);
    overhead(room, MARK.ring, 5.2, 1.4, 1.4);
    web(room, "maxX", "minZ");
  }

  {
    const room = rooms.kitchen;
    const { k, north, south, east, west } = inside(room);
    const paint = "#5d6a5e";
    // Cooker, then the counter with the sink under the window.
    east(7.2, () => {
      k.solid("counter", [-1.8, 0, 0], [1.8, 0.9, 0.6]);
      k.box("shiny", [-1.1, 0.86, 0], [1.82, 0.9, 0.62], "#6e675a");
      k.box("wood", [-1.1, 0.67, 0.02], [1.8, 0.86, 0.555], shade(paint, 0.8));
      carcass(k, "wood", [-1.1, 0.08, 0.02], [1.8, 0.67, 0.555], shade(paint, 0.8), [0.37]);
      for (const y of [0.1, 0.386]) clutter(k, -1.05, 1.75, y, 0.3, 0.26, 0.4);
      k.box("wood", [-1.1, 0, 0.02], [1.8, 0.08, 0.5], "#1d1915");
      for (let i = 0; i < 6; i++) {
        const x = -1.09 + i * 0.482;
        // One has come open.
        leaf(k, [x + 0.01, 0.1, 0.58], 0.46, 0.56, "low", "cupboard", (own) => {
          own.box("wood", [0, 0, -0.022], [0.46, 0.56, 0], paint);
          own.box("wood", [0.06, 0.06, -0.01], [0.4, 0.5, 0.004], shade(paint, 0.9));
          own.ball("shiny", [0.41, 0.46, 0.015], 0.03, METAL);
        }, { ajar: i === 4 ? 0.28 : 0 });
        drawer(k, [x + 0.01, 0.68, 0.58], 0.46, 0.15, 0.46, paint, (own) => {
          own.rod("shiny", [-0.07, 0, 0.02], [0.07, 0, 0.02], 0.016, METAL);
          for (const at of [-0.07, 0.07]) own.rod("shiny", [at, 0, 0], [at, 0, 0.02], 0.012, METAL);
        }, { thick: 0.022 });
      }
      k.box("shiny", [-0.25, 0.895, 0.1], [0.45, 0.905, 0.52], "#85857e");
      k.box("matte", [-0.2, 0.9, 0.14], [0.4, 0.907, 0.48], "#191a18");
      k.flat("mark", MARK.stain, [0.1, 0.909, 0.3], 0.5, 0.3);
      // Clear of the curtain.
      k.rod("shiny", [0.1, 0.9, 0.125], [0.1, 1.15, 0.125], 0.03, METAL);
      k.rod("shiny", [0.1, 1.15, 0.125], [0.1, 1.12, 0.305], 0.025, METAL);
      // Dishes nobody washed.
      for (let i = 0; i < 5; i++) plate(k, [0.65 + rand(-0.01, 0.01), 0.9 + i * 0.014, 0.3 + rand(-0.02, 0.02)], 0.23, WHITE);
      cup(k, [0.86, 0.9, 0.35], "#8a8676");
      k.box("wood", [1.15, 0.9, 0.15], [1.55, 0.92, 0.45], PINE);
      k.place([1.35, 0.925, 0.3], 0.6, () => {
        k.box("shiny", [-0.015, 0, -0.02], [0.02, 0.004, 0.2], "#9a9c9c");
        k.box("wood", [-0.013, -0.003, -0.14], [0.013, 0.014, -0.02], "#1a120c");
      });
      k.box("shiny", [-1.75, 0.62, 0.01], [-1.12, 0.9, 0.6], "#8c897d");
      carcass(k, "shiny", [-1.75, 0.03, 0.01], [-1.12, 0.62, 0.6], "#8c897d", [], "#0d0c0b");
      carcass(k, "shiny", [-1.69, 0.155, 0.05], [-1.18, 0.605, 0.595], "#17181a", [], "#0d0c0b");
      for (let i = 0; i < 9; i++) k.rod("shiny", [-1.65 + i * 0.053, 0.36, 0.08], [-1.65 + i * 0.053, 0.36, 0.56], 0.006, METAL);
      k.box("shiny", [-1.74, 0.05, 0.57], [-1.13, 0.155, 0.598], "#8c897d");
      for (const x of [-1.74, -1.19]) k.box("shiny", [x, 0.155, 0.57], [x + 0.055, 0.615, 0.598], "#8c897d");
      k.place([-1.435, 0.15, 0.605], 0, () =>
        k.opens({ kind: "flap", name: "oven", by: 1.42, from: [-0.26, 0, -0.02], to: [0.26, 0.47, 0.06] }, (own) => {
          own.box("shiny", [-0.265, 0, -0.005], [0.265, 0.465, 0.012], "#8c897d");
          own.box("shiny", [-0.2, 0.08, 0.008], [0.2, 0.36, 0.015], "#17181a");
          own.rod("shiny", [-0.22, 0.42, 0.045], [0.22, 0.42, 0.045], 0.022, METAL);
          for (const x of [-0.2, 0.2]) own.rod("shiny", [x, 0.42, 0.01], [x, 0.42, 0.045], 0.016, METAL);
        }),
      );
      for (let i = 0; i < 5; i++) k.rod("shiny", [-1.65 + i * 0.11, 0.79, 0.6], [-1.65 + i * 0.11, 0.79, 0.63], 0.045, "#222225");
      // The rings solid too, or the kettle on one stands in it.
      for (const x of [-1.59, -1.28]) for (const z of [0.17, 0.43]) {
        k.cylinder("shiny", [x, 0.9, z], 0.012, 0.2, "#121214", 0.2, 16);
        k.solid("range", [x - 0.1, 0.9, z - 0.1], [x + 0.1, 0.912, z + 0.1]);
      }
      k.box("shiny", [-1.75, 0.9, 0], [-1.12, 1.05, 0.04], "#8c897d");
      k.picture("mark", MARK.soot, [-1.44, 1.25, 0.008], 0.6, 0.38);
      for (const [from, to] of [[1, 1.8], [-1.75, -1.02]]) {
        k.solid("cupboard", [from, 1.45, 0], [to, 2.15, 0.33]);
        carcass(k, "wood", [from, 1.45, 0], [to, 2.15, 0.31], shade(paint, 0.8), [1.8]);
        for (const y of [1.47, 1.816]) clutter(k, from, to, y, 0.15, 0.3, 0.7);
        const half = (to - from) / 2;
        for (const x of [from, from + half]) {
          leaf(k, [x + 0.01, 1.47, 0.33], half - 0.02, 0.66, x === from ? "low" : "high", "cupboard", (own) => {
            own.box("wood", [0, 0, -0.02], [half - 0.02, 0.66, 0], paint);
            own.ball("shiny", [x === from ? half - 0.07 : 0.05, 0.08, 0.012], 0.03, METAL);
          });
        }
      }
    });
    east(9.45, () => {
      k.solid("fridge", [-0.35, 0, 0], [0.35, 1.8, 0.7]);
      // The gap to the corner is the ghost's to peek from. Anybody who got in there couldn't get out.
      k.solid(BARRIER, [0.35, 0, 0], [0.8, 1.8, 0.7]);
      carcass(k, "shiny", [-0.35, 0.04, 0.02], [0.35, 1.23, 0.63], "#99968a", [0.42, 0.8], "#8f8c7f");
      carcass(k, "shiny", [-0.35, 1.23, 0.02], [0.35, 1.8, 0.63], "#99968a", [], "#5f5e58");
      // Still running, and not empty.
      for (const y of [0.06, 0.436, 0.816]) clutter(k, -0.3, 0.3, y, 0.32, 0.3, 0.45);
      k.ball("cloth", [rand(-0.1, 0.1), 0.89, 0.32], [0.26, 0.15, 0.2], "#7d7460");
      k.flat("mark", MARK.drips, [0, 0.0585, 0.4], 0.5, 0.36);
      for (const [y, high, grip, name, lit] of [[0.06, 1.16, [0.74, 1.09], "fridge", [0.62, 1.08, 0.34, 0.58, -0.64]], [1.24, 0.54, [0.06, 0.26], "freezer", undefined]] as const) {
        leaf(k, [-0.34, y, 0.69], 0.68, high, "low", name, (own) => {
          own.box("shiny", [0, 0, -0.055], [0.68, high, 0], "#a19e91");
          own.box("matte", [0.04, 0.03, -0.062], [0.64, high - 0.03, -0.05], "#8f8c7f");
          own.rod("shiny", [0.62, grip[0], 0.03], [0.62, grip[1], 0.03], 0.025, METAL);
          for (const at of grip) own.rod("shiny", [0.62, at, 0], [0.62, at, 0.03], 0.018, METAL);
          if (name === "fridge") own.picture("mark", MARK.drips, [0.34, 0.14, 0.004], 0.5, 0.3);
        }, { lit: lit && [...lit], by: -1.9 });
      }
    });
    // Kept to the middle, smaller than the room could take, so that there's a way round it on both sides to the back doors.
    k.place([4.0, 0, 7.5], 0, () => {
      table(k, "table", 1.2, 1.0, 0.75, PINE, 0.07);
      // One place is laid.
      plate(k, [0.3, 0.75, 0.1], 0.25, WHITE);
      k.cylinder("shiny", [0.3, 0.757, 0.1], 0.008, 0.11, "#1c130d", 0.05);
      glass(k, [0.16, 0.75, 0.3], false);
      k.box("shiny", [0.12, 0.75, 0], [0.13, 0.755, 0.18], METAL);
      k.flat("mark", MARK.stain, [0.15, 0.754, -0.25], 0.5, 0.4);
      k.cylinder("matte", [-0.2, 0.75, -0.2], 0.07, 0.05, "#8d8464", 0.045);
    });
    k.place([3.15, 0, 7.45], Math.PI / 2 + 0.2, () => chair(k, PINE));
    k.place([4.85, 0, 7.6], -Math.PI / 2, () => chair(k, PINE));
    // Pushed in to the table, square: turned and pulled out, it left 0.77 m to the dresser's corner on the way in from the
    // living room.
    k.place([4.0, 0, 6.8], 0, () => chair(k, PINE));
    k.place([4.05, 0, 8.25], Math.PI, () => chair(k, PINE));
    west(8.5, () => range(k));
    south(5.65, () => framed(k, print(), 0, 1.62, 0.42, 0.42));
    // Chopping block, and what it was used with: against the back wall between the two doors, out of the way past the range
    // with its oven door down.
    k.place([3.45, 0, 9.9], 0, () => {
      k.solid("block", [-0.25, 0, -0.25], [0.25, 0.78, 0.25]);
      k.box("wood", [-0.25, 0.5, -0.25], [0.25, 0.78, 0.25], "#4d3a28");
      for (const x of [-0.22, 0.14]) for (const z of [-0.22, 0.14]) k.box("wood", [x, 0, z], [x + 0.08, 0.5, z + 0.08], "#3a2b1d");
      k.flat("mark", MARK.stain, [0.02, 0.785, 0], 0.46, 0.46);
      k.place([0.06, 0.84, -0.02], 0.5, () => {
        k.box("shiny", [-0.004, -0.075, -0.1], [0.004, 0.03, 0.09], "#8c8d8c");
        k.rod("wood", [0, 0.012, 0.09], [0, 0.07, 0.24], 0.026, "#1a120c");
      });
    });
    // Clear of the door's swing.
    south(2.65, () =>
      shelves(k, "dresser", 0.95, 0.42, 2, "#5b4a36", 4, (y) => {
        for (let x = -0.38; x < 0.4; x += 0.15) {
          if (Math.random() < 0.3) continue;
          if (Math.random() < 0.3) clutter(k, x - 0.07, x + 0.06, y, 0.24, 0.24, 1);
          else if (Math.random() < 0.4) cup(k, [x, y, 0.22], WHITE);
          else k.place([x, y + 0.095, 0.1], 0, () => plate(k, [0, 0, 0], 0.2, WHITE), Math.PI / 2 - 0.2);
        }
      }),
    );
    // Beside the range, out of the way between the archway and the counter (0.73 m, and less with the oven open).
    k.place([1.45, 0, 9.45], 0, () => {
      k.solid("bin", [-0.17, 0, -0.17], [0.17, 0.5, 0.17]);
      k.cylinder("shiny", [0, 0, 0], 0.5, 0.28, "#3c403c", 0.33);
    });
    north(2.1, () => {
      k.box("wood", [-0.17, 2.25, 0], [0.17, 2.59, 0.026], DARK);
      k.picture("art", ART.clock, [0, 2.42, 0.03], 0.3, 0.3);
    });
    west(7.35, () => {
      k.box("wood", [-0.3, 1.7, 0], [0.3, 1.74, 0.02], DARK);
      for (const x of [-0.2, 0, 0.2]) {
        k.rod("shiny", [x, 1.35, 0.03], [x, 1.7, 0.03], 0.014, METAL);
        k.ball("shiny", [x, 1.34, 0.03], [0.08 + Math.abs(x) * 0.15, 0.09, 0.025], METAL);
      }
    });
    k.flat("mark", MARK.stain, [5.3, 0.004, 8], 1, 1);
    k.flat("mark", MARK.drag, [2.5, 0.004, 9.35], 1.6, 0.9, 1.4);
    overhead(room, MARK.ring, 5, 8.4, 1.6);
    web(room, "minX", "maxZ");
  }

  if (rooms["utility room"]) {
    const room = rooms["utility room"];
    const { k, north, east, west } = inside(room);
    for (const [name, x, glass] of [["washer", 1.56, "#15171a"], ["dryer", 2.26, "#2a2c2e"]] as const) {
      north(x, () => {
        k.solid(name, [-0.325, 0, 0], [0.325, 0.85, 0.7]);
        k.box("shiny", [-0.32, 0.02, 0.05], [0.32, 0.85, 0.69], "#94918a");
        k.box("shiny", [-0.32, 0.72, 0.69], [0.32, 0.84, 0.7], "#5c5c58");
        const dial = (at: number, y: number, z: number, size: number, color: string) =>
          k.rod("shiny", [at, y, z], [at, y, z + 0.02], size, color, size * 0.9, 20);
        dial(0, 0.4, 0.675, 0.42, "#050505");
        k.place([-0.23, 0.17, 0.692], 0, () =>
          k.opens({ kind: "door", name, by: -1.9, from: [0, 0, -0.01], to: [0.46, 0.46, 0.07] }, (own) => {
            own.rod("shiny", [0.23, 0.23, 0], [0.23, 0.23, 0.022], 0.46, "#6b6b66", 0.43);
            own.rod("shiny", [0.23, 0.23, 0.01], [0.23, 0.23, 0.032], 0.36, glass, 0.32);
            own.box("shiny", [0.4, 0.2, 0.015], [0.43, 0.26, 0.04], "#3a3a3a");
          }),
        );
        for (const at of [-0.2, 0.2]) dial(at, 0.78, 0.695, 0.05, "#2a2a2c");
        k.picture("mark", MARK.drips, [0.05, 0.12, 0.702], 0.5, 0.25);
      });
    }
    // Pipes, boxed in: nothing that fell behind there could be got out again.
    k.block("wood", "boxing", [2.6, 0, 14.15], [room.maxX, 0.82, room.maxZ], "#5c4c3a");
    east(11.6, () =>
      shelves(k, "shelf", 1.2, 0.36, 2, "#4d4438", 4, (y, gap) => {
        for (let x = -0.48; x < 0.48; x += rand(0.18, 0.3)) {
          const kind = Math.random();
          if (kind < 0.35) k.cylinder("shiny", [x, y, rand(0.15, 0.24)], 0.18, 0.15, pick(["#6f7378", "#5c4a3a", "#3f4a52"]));
          else if (kind < 0.6) k.cylinder("shiny", [x, y, rand(0.15, 0.24)], 0.16, 0.09, pick(["#59543c", "#3a2a20", "#47503f"]));
          else if (kind < 0.85) k.box("matte", [x - 0.08, y, 0.08], [x + 0.1, y + Math.min(gap - 0.04, rand(0.12, 0.3)), 0.3], "#6b5840");
        }
      }),
    );
    // Clear of the dryer's door.
    k.place([2.53, 0, 13.35], 0, () => {
      k.solid("heater", [-0.25, 0, -0.25], [0.25, 1.6, 0.25]);
      k.cylinder("shiny", [0, 0.06, 0], 1.5, 0.48, "#6e6a5e", 0.48, 20);
      k.cylinder("shiny", [0, 1.56, 0], 0.05, 0.48, "#57544a", 0.3, 20);
      for (const x of [-0.12, 0.12]) k.rod("shiny", [x, 1.55, 0], [x, HEIGHT, 0], 0.035, "#5c4030");
    });
    for (const [x, d] of [[1.45, 0.09], [1.6, 0.05], [2.64, 0.07]]) k.rod("shiny", [x, 2.6, room.minZ], [x, 2.6, room.maxZ], d, "#54493c");
    k.rod("shiny", [room.minX, 2.45, 14.2], [room.maxX, 2.45, 14.2], 0.05, "#5c4030");
    west(11.35, () => {
      // Fuse box, hanging open.
      k.box("shiny", [-0.2, 1.3, 0], [0.2, 1.85, 0.1], "#54574f");
      k.box("matte", [-0.17, 1.33, 0.095], [0.17, 1.82, 0.102], "#17181a");
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) k.box("shiny", [-0.13 + i * 0.07, 1.4 + row * 0.13, 0.1], [-0.09 + i * 0.07, 1.48 + row * 0.13, 0.115], "#3a3631");
      k.solid("fuse-box", [-0.2, 1.3, 0], [0.2, 1.85, 0.1]);
      // Not solid: square to the walls, its box would fill the space it's swung across at head height.
      k.place([0.2, 0, 0.1], -0.9, () => k.box("shiny", [0, 1.3, 0], [0.4, 1.85, 0.012], "#5d6058"));
      k.rod("shiny", [0, 1.85, 0.05], [0, HEIGHT, 0.05], 0.03, "#3c3a36");
    });
    k.place([1.4, 0, 10.66], 0, () => {
      k.solid("bucket", [-0.16, 0, -0.16], [0.16, 0.285, 0.16]);
      k.cylinder("shiny", [0, 0, 0], 0.28, 0.22, "#4f5a60", 0.3);
      k.cylinder("matte", [0, 0.275, 0], 0.01, 0.27, "#1b0e0b");
      k.rod("wood", [0, 0.1, 0], [-0.14, 1.4, -0.22], 0.028, OAK);
    });
    // A calendar from the coal merchant on a nail, still at the month it stopped being turned.
    west(12.7, () => {
      k.rod("shiny", [0, 1.83, 0], [0, 1.83, 0.03], 0.01, "#2a2622");
      k.place([0, 0, 0.008], 0, () => k.picture("art", ART.typed, [0, 1.6, 0], 0.3, 0.44, 0.03));
    });
    // Nightgown on the line, over the machines, and the first thing seen from the far end.
    k.rod("matte", [room.minX, 2.02, 14.35], [room.maxX, 2.02, 14.35], 0.008, "#8a8676");
    k.place([1.8, 0, 14.35], Math.PI - 0.08, () => k.likeness("gown", 2.02, (k) => {
      k.drape([[2.02, 0.16, 0.015, 0], [1.9, 0.19, 0.02, 0.003], [1.7, 0.13, 0.025, 0.004], [1.4, 0.2, 0.035, 0.012], [1.1, 0.26, 0.045, 0.02]], "#a9a290", 8);
      for (const side of [-1, 1]) k.rod("cloth", [side * 0.17, 1.95, 0], [side * 0.28, 1.62, 0], 0.09, "#a9a290", 0.07);
    }));
    k.flat("mark", MARK.stain, [2, 0.004, 12.9], 1.1, 0.9);
    k.flat("mark", MARK.mold, [2.3, 0.004, 13.3], 0.8, 0.8);
    overhead(room, MARK.crack, 2, 12.4, 1.3);
    web(room, "minX", "maxZ");
  }

  {
    const room = rooms.passage;
    const { k, north, east, west } = inside(room);
    rug(k, "runner", [-0.76, 7.9], [0.03, 14.3]);
    // Rising back toward the front of the house, so they're only seen for what they are from beyond them. The hatch at the top is nailed.
    k.place([0.12, 0, 11.9], Math.PI / 2, () => atticStairs(k, 2.95, room.maxX - 0.12, HEIGHT, OAK));
    k.place([0.56, 0, 8.95], Math.PI, () => {
      // Cupboard under them. Painted shut.
      k.box("wood", [-0.36, 0.04, 0], [0.36, 1.8, 0.022], shade(OAK, 0.75));
      k.box("wood", [-0.28, 0.12, 0.02], [0.28, 0.82, 0.03], shade(OAK, 0.65));
      k.box("wood", [-0.28, 0.94, 0.02], [0.28, 1.72, 0.03], shade(OAK, 0.65));
      k.ball("shiny", [-0.31, 0.88, 0.045], 0.04, BRASS);
    });
    // Put there facing the wall.
    for (const z of [7.62, 8.15, 8.68]) k.place([0.74, 0, z], Math.PI / 2 + rand(-0.05, 0.05), () => chair(k, DARK));
    for (const [z, w, h] of [[9.35, 0.42, 0.54], [10.1, 0.36, 0.46], [10.8, 0.42, 0.54], [11.5, 0.34, 0.44]]) west(z, () => framed(k, portrait(), 0, 1.6, w, h, "art", z > 10 ? DARK : GILT));
    east(8.1, () => framed(k, portrait(), 0, 1.62, 0.62, 0.8, "art", GILT));
    // There were five of them in the row.
    west(12.04, () => k.picture("mark", MARK.gone, [0, 1.6, 0.003], 0.46, 0.56));
    east(14.15, () => framed(k, landscape(), 0, 1.62, 0.4, 0.3));
    k.place([0.68, 0, 14.4], Math.PI + 0.2, () => coveredTall(k, 1.82, SHEET));
    // The back door behind it, nailed shut from in here (`exterior.ts`): the shape under the sheet was pushed against it too.
    k.place([BACK_DOOR, 0, room.maxZ], Math.PI, () => drawnDoor(k, BACK_DOOR_WIDE, "#4a3f33", "#3b2e22", "boards", false, -1));
    north(-0.35, () => k.picture("mark", MARK.drips, [0, 2.45, 0.004], 0.8, 0.4));
    k.flat("mark", MARK.drag, [-0.4, 0.014, 10.6], 2.4, 0.9, 1.5);
    litter(k, -0.4, 13.2, 0.4, 4, [...ART.papers, ART.typed]);
    overhead(room, MARK.ring, -0.3, 8, 1.1);
    web(room, "minX", "maxZ");
  }

  if (rooms["dining room"]) {
    const room = rooms["dining room"];
    const { k, north, east, west } = inside(room);
    rug(k, "dark", [3.75, 11.15], [6.05, 14.25]);
    k.place([4.9, 0, 12.7], 0, () => {
      laidTable(k, 0.95, 2.1, 0.75, "#8f8975");
      candelabra(k, 0, 0.758, 0);
      // Laid for five. They'd all started.
      for (const [x, z] of [[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.45], [0.3, 0.45], [0, 0.86]]) {
        plate(k, [x, 0.757, z], 0.25, WHITE);
        k.cylinder("matte", [x + rand(-0.02, 0.02), 0.764, z], 0.012, 0.12, "#17110c", 0.06);
        const out = Math.sign(x) || 0;
        k.box("shiny", [x + 0.16, 0.757, z - 0.09], [x + 0.17, 0.762, z + 0.09], METAL);
        // Every glass is the wrong way up.
        glass(k, [x - out * 0.13 + (out ? 0 : 0.2), 0.757 + 0.13, z - 0.16], true);
      }
      k.flat("mark", MARK.stain, [0.12, 0.762, 0.12], 0.5, 0.6);
      for (let i = 0; i < 12; i++) k.place([rand(-0.4, 0.4), 0.758, rand(-0.95, 0.95)], rand(0, 3), () => k.box("matte", [-0.0035, 0, -0.0025], [0.0035, 0.004, 0.0025], "#0a0908"));
    });
    for (const z of [12.15, 13.15]) {
      k.place([4.5, 0, z], Math.PI / 2, () => chair(k, MAHOGANY));
      k.place([5.3, 0, z], -Math.PI / 2, () => chair(k, MAHOGANY));
    }
    k.place([6.24, 0, 10.66], 0, () => chair(k, MAHOGANY));
    // The one at the head of it is taken.
    k.place([4.9, 0, 14.05], Math.PI, () => {
      chair(k, MAHOGANY);
      k.place([0, 0.475, 0], 0, () => doll(k, 0.52, "#26221f"));
    });
    west(12.6, () => {
      chest(k, "sideboard", 1.5, 0.42, 0.92, "#33221a", 3, 1);
      framed(k, ART.mirror, 0, 1.6, 0.95, 0.6, "mirror", GILT);
      candelabra(k, -0.5, 0.92, 0.2);
      for (const [x, h] of [[0.34, 0.24], [0.48, 0.19]]) {
        k.lathe("shiny", [x, 0.92, 0.2], [[0, 0.09], [h * 0.06, 0.11], [h * 0.36, 0.115], [h * 0.52, 0.08], [h * 0.62, 0.04], [h * 0.78, 0.034], [h * 0.8, 0.05], [h * 0.84, 0.034], [h * 0.88, 0.02], [h * 0.95, 0.05], [h * 1.06, 0.044], [h * 1.1, 0.004]], "#3c2a24", 16);
      }
    });
    north(3.5, () => chinaCabinet(k, 0.8, "#33221a"));
    north(6.15, () => {
      // Another that stopped.
      k.solid("clock", [-0.22, 0, 0], [0.22, 1.95, 0.28]);
      k.box("wood", [-0.22, 0, 0], [0.22, 0.45, 0.28], DARK);
      k.box("wood", [-0.17, 0.45, 0], [0.17, 1.45, 0.23], DARK);
      k.box("matte", [-0.1, 0.55, 0.222], [0.1, 1.36, 0.236], "#0c0a08");
      k.rod("shiny", [0, 1.3, 0.242], [-0.02, 0.8, 0.242], 0.012, BRASS);
      k.ball("shiny", [-0.022, 0.78, 0.242], [0.09, 0.09, 0.02], BRASS);
      k.box("wood", [-0.22, 1.45, 0], [0.22, 1.9, 0.28], DARK);
      k.picture("art", ART.clock, [0, 1.67, 0.284], 0.34, 0.34);
      clockTop(k, 0.22, 0.28, 1.45, 1.92);
    });
    west(11.2, () => framed(k, portrait(), 0, 1.6, 0.46, 0.58, "art", GILT));
    east(14, () => framed(k, landscape(), 0, 1.62, 0.5, 0.36));
    east(11.05, () => framed(k, portrait(), 0, 1.6, 0.36, 0.46));
    k.flat("mark", MARK.stain, [4, 0.014, 11.5], 0.9, 0.8);
    overhead(room, MARK.ring, 5.2, 13.2, 1.5);
    web(room, "minX", "minZ");
  }

  if (rooms["spare room"]) {
    const room = rooms["spare room"];
    const { k, south, east, west } = inside(room);
    rug(k, "worn", [-3.9, 12.4], [-2.4, 14]);
    south(-3.6, () => ironBed(k, 0.9, 1.95));
    west(11, () => trunk(k, 0.9));
    east(11.15, () => chest(k, "closet", 0.9, 0.5, 1.95, "#4d4436", 2, 1));
    k.place([-1.62, 0, 14.38], Math.PI * 0.8, () => coveredTall(k, 1.74, SHEET));
    // Shapes on the paper, where things hung for years.
    south(-2.2, () => {
      k.picture("mark", MARK.stain, [0, 1.7, 0.003], 0.5, 0.6);
      framed(k, portrait(), -0.1, 1.62, 0.32, 0.4);
    });
    west(14.5, () => k.picture("mark", MARK.mold, [0, 1.7, 0.004], 0.5, 0.9));
    west(11, () => framed(k, print(), 0, 1.6, 0.4, 0.42));
    k.flat("mark", MARK.drag, [-2.6, 0.004, 12], 2, 1, 0.5);
    k.flat("mark", MARK.stain, [-3.5, 0.004, 11.6], 0.8, 1);
    litter(k, -2.4, 14, 0.4, 3, ART.papers);
    overhead(room, MARK.stain, -3.6, 11.6, 1.5);
    web(room, "minX", "minZ");
  }

  if (rooms["sewing room"]) {
    const room = rooms["sewing room"];
    const { k, north, south, east, west } = inside(room);
    rug(k, "worn", [-8.5, 11.4], [-6.5, 13.9]);
    west(12.25, () => sewingMachine(k));
    k.place([-8.5, 0, 12.25], 0, () => stool(k, 0.48, DARK));
    // With room to get around the end of the door when it's open.
    k.place([-7.55, 0, 12.75], 0, () => {
      table(k, "cutting-table", 1.4, 0.8, 0.82, PINE, 0.07);
      // Cut half way across, and never finished.
      k.surface("cloth", Array.from({ length: 9 }, (_, r) => Array.from({ length: 11 }, (_, i): [number, number, number] => [0.64 - i * 0.07 + rand(-0.008, 0.008), 0.826 + rand(0, 0.012), -0.3 + r * 0.088 + rand(-0.008, 0.008)])), "#57242a");
      k.place([0.36, 0, 0.405], 0, () => k.pleats(-0.2, 0.2, 0.84, 0.36, "#57242a", 0.022));
      for (const [x, z, spin] of [[-0.42, -0.1, 0.3], [-0.3, 0.16, 1.2]]) k.flat("art", ART.typed, [x, 0.825, z], 0.26, 0.34, spin, "#c9b48c");
      // Shears, open.
      for (const side of [-1, 1]) k.place([-0.05, 0.83, -0.2], side * 0.2, () => {
        k.box("shiny", [-0.008, 0, 0], [0.008, 0.006, 0.18], "#8c8d8c");
        k.ball("shiny", [side * 0.02, 0.004, -0.06], [0.05, 0.012, 0.08], "#17171a");
      });
    });
    // The third by the window, off the way between the two doors, where it stood across it.
    for (const [x, z, yaw, dress] of [[-8.92, 14.28, 2.4, "#17151b"], [-8.88, 10.9, 0.75, null], [-6.84, 14.5, Math.PI, "#5a4a46"]] as const) k.place([x, 0, z], yaw, () => dressForm(k, dress));
    south(-7.35, () => rolls(k, 5));
    south(-8.15, () => framed(k, ART.mirror, 0, 1.25, 0.5, 1.2, "mirror", DARK));
    north(-6, () =>
      shelves(k, "shelf", 1, 0.36, 1.9, "#4d4030", 4, (y, gap) => {
        for (let x = -0.4; x < 0.35; x += 0.26) {
          if (Math.random() < 0.25) continue;
          if (gap > 0.35 && Math.random() < 0.35) {
            // A china head, waiting for the rest of it.
            k.cylinder("matte", [x, y, 0.2], 0.04, 0.07, "#a89c8a");
            k.ball("matte", [x, y + 0.12, 0.2], [0.14, 0.17, 0.15], "#a89c8a");
            for (const side of [-1, 1]) k.ball("matte", [x + side * 0.032, y + 0.13, 0.266], [0.04, 0.034, 0.02], "#0d0907");
          } else for (let i = 0; i < 3; i++) k.box("cloth", [x - 0.11, y + i * 0.05, 0.04], [x + 0.11, y + 0.045 + i * 0.05, 0.3], pick(["#4a2a2c", "#3c4238", "#6b6350", "#2c3038", "#57493a"]));
        }
      }),
    );
    // Card patterns, pinned up: a sleeve, a back, and a front. Thick card with its edge down to the wall, so they stand off it
    // and shade it right at their edge. A face floating a few millimetres off with no edge threw a sliver of shadow down one
    // side that crawled as the flashlight moved; one only 1.5 mm off, as they were from 2026-11-29, looked painted on.
    east(11.15, () => {
      for (const [x, y, tone, shape] of [
        [-0.28, 1.5, 1, [[-0.1, -0.3], [0.1, -0.3], [0.13, 0.12], [0, 0.26], [-0.13, 0.12]]],
        [0.12, 1.55, 0.92, [[-0.16, -0.32], [0.16, -0.32], [0.13, 0], [0.16, 0.2], [0.05, 0.3], [-0.05, 0.3], [-0.16, 0.2], [-0.13, 0]]],
      ] as [number, number, number, [number, number][]][]) {
        const color = shade("#8a7a58", tone);
        k.place([x, y, 0], 0, () => {
          const THICK = 0.006;
          k.place([0, 0, THICK], 0, () => k.polygon("matte", shape, color));
          const ring = [...shape, shape[0]];
          k.surface("cloth", [ring.map(([px, py]): [number, number, number] => [px, py, THICK]), ring.map(([px, py]): [number, number, number] => [px, py, 0.0005])], shade(color, 0.55));
          // Pinned at the top, through to the wall.
          const top = Math.max(...shape.map(([, py]) => py));
          k.ball("shiny", [0, top - 0.035, THICK + 0.003], 0.012, "#8c8d8c");
        }, 0, rand(-0.06, 0.06));
      }
    });
    // Thread, from everything to everything.
    const ends: [number, number, number][] = [[-8.9, 1.4, 14.2], [-8.85, 1.35, 10.95], [-7.5, 0.83, 12.7], [-7, 0.83, 12.9], [-9.1, 0.9, 12.25]];
    for (let i = 0; i < 20; i++) {
      // Clear of the way between the doors.
      const from: [number, number, number] = [rand(-8.9, -6.9), HEIGHT - 0.01, rand(10.9, 14.3)];
      k.thread(from, i % 3 ? pick(ends) : [from[0] + rand(-0.1, 0.1), rand(1.75, 2.4), from[2] + rand(-0.1, 0.1)], 0.004);
    }
    north(-8.75, () => framed(k, print(), 0, 1.6, 0.42, 0.44));
    for (let i = 0; i < 14; i++) k.flat("mark", MARK.dent, [rand(-8.4, -6), 0.012 + i * 0.0003, rand(11.2, 14)], 0.05, 0.05, rand(0, 6));
    overhead(room, MARK.mold, -8.6, 11.2, 1.2);
    web(room, "minX", "minZ");
  }

  {
    const room = rooms.bathroom;
    const { k, north, south, east, west } = inside(room);
    north(-3.75, () => {
      // Hollow, so things can land in it.
      const enamel = "#9b988a";
      k.solid("tub", [-0.85, 0, 0], [0.85, 0.32, 0.8]);
      k.solid("tub", [-0.85, 0.06, 0], [0.85, 0.6, 0.09]);
      k.solid("tub", [-0.85, 0.06, 0.71], [0.85, 0.6, 0.8]);
      k.solid("tub", [-0.85, 0.06, 0.09], [-0.76, 0.6, 0.71]);
      k.solid("tub", [0.76, 0.06, 0.09], [0.85, 0.6, 0.71]);
      k.place([0, 0, 0.4], 0, () => {
        // Outside and in, with a rolled edge, and what's standing in it.
        k.shell("shiny", [[0.62, 0.84, 0.395], [0.6, 0.86, 0.415], [0.575, 0.85, 0.405], [0.56, 0.815, 0.37], [0.4, 0.8, 0.355], [0.22, 0.74, 0.31], [0.13, 0.6, 0.22], [0.12, 0.02, 0.02]], enamel, 0.42);
        k.shell("shiny", [[0.62, 0.84, 0.395], [0.615, 0.8, 0.36], [0.59, 0.775, 0.335], [0.4, 0.745, 0.31], [0.25, 0.7, 0.28], [0.2, 0.6, 0.2]], "#8d897a", 0.42, true);
        k.shell("shiny", [[0.321, 0.728, 0.298], [0.322, 0.02, 0.02]], "#15100c", 0.42, true);
        for (const x of [-0.6, 0.6]) {
          for (const z of [-0.26, 0.26]) {
            k.ball("shiny", [x * 1.02, 0.15, z], [0.1, 0.13, 0.09], "#3c342a");
            k.rod("shiny", [x * 1.02, 0.15, z], [x * 1.1, 0.06, z * 1.16], 0.06, "#3c342a", 0.04, 8);
            for (const d of [-0.025, 0, 0.025]) k.ball("shiny", [x * 1.12, 0.022, z * 1.18 + d], [0.07, 0.044, 0.026], "#4a4034");
          }
        }
      });
      k.picture("mark", MARK.drips, [0.2, 0.34, 0.804], 0.9, 0.44);
      k.rod("shiny", [-0.6, 0.6, 0.04], [-0.6, 0.78, 0.04], 0.03, METAL);
      k.rod("shiny", [-0.6, 0.78, 0.04], [-0.6, 0.74, 0.18], 0.03, METAL);
      for (const x of [-0.72, -0.48]) {
        k.rod("shiny", [x, 0.6, 0.06], [x, 0.66, 0.06], 0.02, METAL);
        k.ball("shiny", [x, 0.66, 0.06], 0.05, METAL);
      }
      // Half drawn, so there's somewhere to stand behind it.
      k.rod("shiny", [-0.85, 2, 0.84], [0.85, 2, 0.84], 0.02, METAL);
      for (const x of [-0.82, 0.82]) k.rod("shiny", [x, 2, 0.84], [x, HEIGHT, 0.84], 0.014, METAL);
      k.solid("shower-curtain", [-0.02, 0.6, 0.81], [0.85, 1.98, 0.87]);
      k.place([0, 0, 0.84], 0, () => k.pleats(-0.02, 0.85, 1.98, 0.3, "#8c887a", 0.03));
    });
    k.place([-2.8, 0, 9.65], Math.PI / 2, () => {
      k.solid("screen", [-0.55, 0, -0.05], [0.55, 1.9, 0.05]);
      for (const x of [-0.55, -0.2, 0.15, 0.5]) k.box("wood", [x, 0, -0.025], [x + 0.05, 1.9, 0.025], DARK);
      // Just inside the posts, so their ends aren't drawn where the posts' sides are.
      for (const y of [0.08, 0.95, 1.83]) k.box("wood", [-0.549, y, -0.02], [0.549, y + 0.05, 0.02], DARK);
      k.box("cloth", [-0.54, 0.1, -0.008], [0.54, 1.85, 0.008], "#7d7460");
      k.picture("mark", MARK.stain, [0.1, 0.6, 0.014], 0.6, 0.7);
    });
    north(-2.15, () => toilet(k));
    east(8.95, () => {
      basin(k);
      framed(k, ART.crackedMirror, 0, 1.55, 0.5, 0.65, "mirror", "#6a675c");
    });
    k.box("cloth", [-3.7, 0, 8.6], [-2.95, 0.015, 9.1], "#5f5f52");
    south(-4.2, () => {
      k.rod("shiny", [-0.35, 1.3, 0.07], [0.35, 1.3, 0.07], 0.02, METAL);
      for (const x of [-0.33, 0.33]) k.rod("shiny", [x, 1.3, 0], [x, 1.3, 0.07], 0.016, METAL);
      k.place([0, 0, 0.09], 0, () => k.pleats(-0.25, 0.1, 1.31, 0.7, "#7c7562", 0.015));
      k.picture("mark", MARK.mold, [0.1, 2.2, 0.004], 1, 0.9);
    });
    west(9.75, () => k.picture("mark", MARK.mold, [0, 1.8, 0.004], 0.8, 0.9));
    k.flat("mark", MARK.drag, [-3.3, 0.004, 8.6], 2, 1, 0.3);
    k.flat("mark", MARK.stain, [-4.3, 0.004, 9.1], 0.8, 0.5);
    overhead(room, MARK.mold, -4.2, 9.4, 1.5);
    web(room, "maxX", "maxZ");
  }

  {
    const room = rooms.bedroom;
    const { k, north, south, east, west } = inside(room);
    rug(k, "dark", [-8.6, 6.05], [-6.5, 8.75]);
    west(7.4, () => {
      bed(k, 1.8, 2, 0.5);
    });
    west(8.65, () => {
      chest(k, "nightstand", 0.5, 0.5, 0.55, DARK, 1, 2);
      // A china lamp at the corner toward the bed. Its shade and bulb are the room's lamp (`Room.standAt`): the bedroom is lit
      // from beside the bed, and the wardrobe's end of it is left to the dark.
      k.lathe("shiny", [0.17, 0.55, 0.15], [[0, 0.09], [0.012, 0.1], [0.05, 0.125], [0.12, 0.13], [0.17, 0.09], [0.2, 0.035], [0.225, 0.028]], "#9a8a6e", 18);
      room.standAt(k.toWorld([0.17, 0.85, 0.15]));
    });
    k.place([-7.6, 0, 5.175], Math.PI / 2, () => {
      k.solid("wardrobe", [-0.575, 0, 0], [0.575, 2, 0.6]);
      // Its door that isn't quite shut.
      k.solid("wardrobe", [0.02, 0.1, 0.6], [0.575, 1.92, 0.69]);
      k.box("wood", [-0.575, 0, 0], [0.575, 1.99, 0.56], DARK);
      k.box("wood", [-0.64, 1.97, -0.02], [0.64, 2, 0.655], shade(DARK, 1.25));
      k.box("wood", [-0.615, 1.935, -0.02], [0.615, 1.97, 0.63], shade(DARK, 1.05));
      k.box("wood", [-0.6, 0, -0.004], [0.6, 0.09, 0.6], shade(DARK, 0.85));
      for (const x of [-0.565, 0.565]) turned(k, [x, 0.09, 0.57], 1.84, 0.055, shade(DARK, 1.2));
      // On top, where it can see the bed.
      k.place([0.34, 2, 0.3], -0.5, () => crow(k));
      // Carved over the doors.
      k.place([0, 2, 0.6], 0, () => k.model("wardrobe crest", { wood: shade(DARK, 1.2) }));
      k.box("matte", [-0.545, 0.1, 0.55], [0.545, 1.92, 0.565], "#080706");
      // One door isn't quite shut.
      k.place([-0.555, 0, 0.57], 0, () => {
        // Its panels sunk and raised: made ahead (`src/models/carving.ts`).
        k.model("wardrobe door", { wood: OAK });
        k.ball("shiny", [0.5, 1, 0.04], 0.035, BRASS);
      });
      k.place([0.555, 0, 0.57], 0.22, () => {
        k.model("wardrobe door", { wood: OAK }, true);
        k.ball("shiny", [-0.5, 1, 0.04], 0.035, BRASS);
      });
    });
    north(-7.5, () => {
      chest(k, "dresser", 1.3, 0.5, 0.9, OAK, 2, 3);
      framed(k, ART.mirror, 0, 1.45, 0.8, 0.7, "mirror", DARK);
      k.cylinder("shiny", [0.45, 0.9, 0.25], 0.1, 0.06, "#5a4a5a", 0.05);
      k.cylinder("shiny", [0.35, 0.9, 0.2], 0.07, 0.05, "#6b6a50", 0.03);
      k.box("wood", [-0.5, 0.9, 0.15], [-0.26, 0.98, 0.32], DARK);
    });
    // Rocking chair, turned to watch the bed. Drawn in `movers.ts`.
    k.place([-8.55, 0, 5.4], 0.15, () => {
      // To the top of its cushion.
      k.solid("chair", [-0.21, 0, -0.21], [0.21, 0.5, 0.21]);
      k.solid("chair", [-0.21, 0.5, -0.21], [0.21, 0.95, -0.17]);
    });
    // Between two doors, and in the way of neither.
    k.place([-5.46, 0, 9.38], -Math.PI / 2, () => coveredTall(k, 1.8, SHEET));
    south(-6.2, () => radiator(k, 0.8));
    east(7.3, () => framed(k, portrait(), 0, 1.6, 0.4, 0.5));
    south(-8.6, () => {
      framed(k, portrait(), 0, 1.6, 0.34, 0.44);
      k.picture("mark", MARK.drips, [0.6, 2.25, 0.004], 0.6, 0.9);
    });
    k.flat("mark", MARK.drag, [-6.5, 0.004, 8.7], 2.2, 1.1, -0.4);
    overhead(room, MARK.stain, -8.2, 7.4, 1.5);
    web(room, "minX", "maxZ");
  }
}
