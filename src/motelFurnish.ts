import type { Vector3 } from "./babylon";
import type { Room, Rooms } from "./house";
import { basin, telephone, toilet } from "./furnish";
import { piano } from "./fittings";
import { bed, books, carcass, chair, chest, coat, coveredChair, coveredTall, drawnDoor, framed, leaf, litter, radiator, shelves, sofa, table } from "./furniture";
import type { Kit } from "./kit";
import { rollOf, seedOf } from "./caseNumber";
import { rug } from "./rugs";
import { ART, MARK, shade } from "./textures";
import { shuffled } from "./vary";
import { MOTEL_BACK_DOOR } from "./motelOutside";
import { BASINS, BED_AT, END_BED, END_TV, LOUNGE_TV, NIGHTSTAND_AT, OFFICE_DESK, OFFICE_DESK_OUT, OFFICE_SHEET, PHONE_UP, ROCKER } from "./motelSpots";

/** The part of the case number that says how the room with no number has been left. */
const END_LEFT = 43;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const deal = <T>(options: T[]) => {
  let left: T[] = [];
  return () => {
    if (left.length === 0) left = shuffled(options);
    return left.pop()!;
  };
};

const HEIGHT = 2.7;
const SHEET = "#b3ad9c";
/** Wood-grain plastic, and the brown everything else was. */
const VENEER = "#5a4230";
const LAMINATE = "#6f6656";
const METAL = "#6d7073";
const WHITE = "#a8a597";
const ENAMEL = "#8f8d82";

/** Draws with one of the room's walls as the back, as `furnish` does: local z = 0 is the wall, +z into the room. */
function inside(room: Room, kits: Map<Room, Kit>) {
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
}

/**
 * A unit's telephone, on the wall over the nightstand with its back at z = 0 (`roomPhones.ts`, at `PHONE_UP`): the handset
 * on its hook down the side, no dial, since every call went through the desk.
 */
function wallPhone(k: Kit) {
  const [cream, dark] = ["#b3a888", "#1b1a1c"];
  k.box("shiny", [-0.08, PHONE_UP - 0.14, 0], [0.08, PHONE_UP + 0.14, 0.05], cream);
  k.box("matte", [-0.045, PHONE_UP - 0.02, 0.05], [0.045, PHONE_UP + 0.06, 0.053], "#d8d2bc");
  k.box("shiny", [-0.06, PHONE_UP + 0.085, 0.05], [0.06, PHONE_UP + 0.11, 0.075], dark);
  k.box("shiny", [-0.125, PHONE_UP - 0.13, 0.015], [-0.085, PHONE_UP + 0.13, 0.07], dark);
  k.rod("shiny", [-0.105, PHONE_UP - 0.13, 0.04], [-0.02, PHONE_UP - 0.36, 0.025], 0.01, dark, 0.01, 6);
  k.rod("shiny", [-0.02, PHONE_UP - 0.36, 0.025], [0.02, PHONE_UP - 0.14, 0.02], 0.01, dark, 0.01, 6);
}

/** Where a television's screen is, and which way it faces: what comes on (`motelLife.ts`). */
export interface Screen {
  room: Room;
  at: Vector3;
  out: Vector3;
}
export const SCREENS: Screen[] = [];

/** The bottom of a television's cabinet, over the floor its legs stand on. */
const TV_LEGS = 0.42;

/**
 * A box television on legs, its back at z = 0, the screen dead. Without them, for one stood on a dresser, it's drawn as high
 * (its cabinet's bottom at `TV_LEGS`), so it's placed that much lower.
 */
function television(k: Kit, room: Room, hasLegs = true) {
  // Just proud of its glass, and of the box round the set, so it's what's aimed at.
  const at = k.toWorld([-0.05, 0.71, 0.516]);
  SCREENS.push({ room, at, out: k.toWorld([-0.05, 0.71, 1.516]).subtract(at) });
  k.solid("television", [-0.32, hasLegs ? 0 : TV_LEGS, 0], [0.32, 0.98, 0.5]);
  if (hasLegs) for (const x of [-0.26, 0.26]) for (const z of [0.08, 0.42]) k.rod("shiny", [x, 0, z], [x * 0.9, TV_LEGS, z], 0.022, "#1c1b1a");
  // The cabinet, the bezel, the curved glass and the speaker's slots: made ahead (`src/models/television.ts`).
  k.model("television", { wood: VENEER, matte: "#161514", shiny: "#202422" });
  for (const y of [0.82, 0.74]) k.cylinder("shiny", [0.24, y, 0.5], 0.02, 0.05, "#2a2724");
  // Its aerial.
  for (const side of [-1, 1]) k.rod("shiny", [0, 0.98, 0.3], [side * 0.28, 1.5, 0.22], 0.008, METAL);
}

/** A unit's own door onto the walkway, from inside: shut for years, chained, with the plan of the fire exits on it. */
function sealedDoor(k: Kit, number: string) {
  k.box("wood", [0, 0, 0], [0.95, 2.08, 0.04], shade(VENEER, 1.1));
  k.box("wood", [-0.06, 0, -0.002], [0, 2.14, 0.03], shade(VENEER, 0.8));
  k.box("wood", [0.95, 0, -0.002], [1.01, 2.14, 0.03], shade(VENEER, 0.8));
  k.box("wood", [-0.06, 2.08, -0.002], [1.01, 2.14, 0.03], shade(VENEER, 0.8));
  k.ball("shiny", [0.84, 1, 0.06], 0.05, "#7a6a45");
  k.rod("shiny", [0.88, 1.42, 0.05], [0.66, 1.4, 0.05], 0.012, METAL);
  k.box("shiny", [0.62, 1.37, 0.04], [0.68, 1.43, 0.055], METAL);
  k.flat("art", ART.typed, [0.48, 1.45, 0.045], 0.22, 0.3, 0);
  k.picture("mark", MARK.hand, [0.7, 1.15, 0.045], 0.16, 0.2);
  void number;
}

/** A coin-op washer or dryer, its back at z = 0. */
function machine(k: Kit, isDryer: boolean) {
  k.solid("machine", [-0.3, 0, 0], [0.3, 0.92, 0.62]);
  k.box("shiny", [-0.3, 0, 0], [0.3, 0.9, 0.62], ENAMEL);
  k.box("shiny", [-0.3, 0.9, 0], [0.3, 0.92, 0.62], shade(ENAMEL, 1.1));
  k.box("shiny", [-0.3, 0.92, 0], [0.3, 1.08, 0.08], shade(ENAMEL, 0.9));
  for (const x of [-0.18, 0, 0.18]) k.cylinder("shiny", [x, 0.98, 0.08], 0.015, 0.04, "#2a2826");
  k.box("shiny", [0.14, 0.94, 0.04], [0.26, 1.04, 0.085], METAL);
  // Front loaders, both: their tops are where things get left. The drum behind a round door hung on its left, the washer's
  // with more glass in it and a soap drawer over it.
  const name = isDryer ? "dryer" : "washer";
  k.rod("matte", [0, 0.48, 0.612], [0, 0.48, 0.621], 0.34, "#0d0e0f", 0.34, 24);
  if (!isDryer) k.box("shiny", [-0.26, 0.8, 0.6], [-0.06, 0.86, 0.625], shade(ENAMEL, 0.8));
  k.place([-0.2, 0.28, 0.62], 0, () =>
    k.opens({ kind: "door", name, by: -1.9, from: [0, 0, -0.01], to: [0.4, 0.4, 0.07] }, (own) => {
      own.rod("shiny", [0.2, 0.2, 0], [0.2, 0.2, 0.015], 0.4, "#5a5a55", 0.4, 24);
      own.rod("shiny", [0.2, 0.2, 0.01], [0.2, 0.2, 0.02], isDryer ? 0.32 : 0.34, isDryer ? "#0d0e0f" : "#1a1d20", isDryer ? 0.32 : 0.34, 24);
      own.box("shiny", [0.34, 0.17, 0.012], [0.37, 0.23, 0.035], "#3a3a3a");
    }),
  );
}

/** Fills every room of the motel. Anything solid keeps clear of the doors' swing, the switches and the windows. */
export function furnishMotel(rooms: Rooms, kits: Map<Room, Kit>, units: Room[], end: Room) {
  const landscape = deal(ART.landscapes);
  const print = deal(ART.prints);
  const portrait = deal(ART.portraits);
  const web = (room: Room, x: "minX" | "maxX", z: "minZ" | "maxZ") => {
    const k = kits.get(room)!;
    const [sx, sz] = [x === "minX" ? 1 : -1, z === "minZ" ? 1 : -1];
    const size = rand(0.5, 0.8);
    const at = size * 0.33;
    k.place([room[x] + sx * at, HEIGHT - size * 0.5, room[z] + sz * at], Math.atan2(sx, sz), () => k.picture("mark", MARK.web, [0, 0, 0], size * 0.9, size));
  };
  const overhead = (room: Room, mark: number, x: number, z: number, size: number) => {
    const k = kits.get(room)!;
    k.place([x, HEIGHT - 0.004, z], 0, () => k.picture("mark", mark, [0, 0, 0], size, size), Math.PI / 2);
  };

  {
    // The counter across the back, the telephone where the house's is (`telephone.ts`), and what's on it where the house's
    // cabinet has the tape recorder and the camera. The way through to the corridor is west of it.
    const room = rooms.hallway;
    const { k, west, south } = inside(room, kits);
    rug(k, "worn", [-0.7, 0.2], [0.7, 1.3]);
    k.solid("counter", [0.6, 0, 3.6], [2.6, 0.9, 4.6]);
    k.box("wood", [0.6, 0, 3.6], [2.6, 0.86, 3.64], VENEER);
    for (let x = 0.75; x < 2.5; x += 0.3) k.box("wood", [x, 0.08, 3.585], [x + 0.02, 0.8, 3.6], shade(VENEER, 0.8));
    k.box("wood", [0.6, 0, 3.64], [0.64, 0.86, 4.6], VENEER);
    k.box("shiny", [0.56, 0.86, 3.56], [2.6, 0.9, 4.6], LAMINATE);
    k.box("wood", [0.6, 0, 3.6], [2.6, 0.08, 3.65], "#1c1612");
    k.place([1, 0, 4.2], -Math.PI / 2, () => telephone(k));
    // The pen on its chain; the bell is loose (`clutter.ts`). The register between them is the past's (`traces.ts`).
    k.rod("shiny", [1.96, 0.905, 3.9], [2.04, 0.905, 4.12], 0.012, "#1a1a1a");
    // Brochures for what's near, in a rack, and the rates.
    k.place([2.6, 0, 2.6], -Math.PI / 2, () => {
      k.box("wood", [-0.3, 1.0, 0], [0.3, 1.6, 0.1], shade(VENEER, 0.9));
      for (let i = 0; i < 6; i++) k.flat("art", ART.papers[i % 2], [-0.2 + (i % 3) * 0.2, 1.12 + Math.floor(i / 3) * 0.25, 0.11], 0.15, 0.2, 0);
      framed(k, ART.typed, 0, 1.95, 0.4, 0.5);
    });
    west(2.4, () => {
      k.place([0, 0, 0.1], 0, () => sofa(k, "armchair", 0.75, 0.7, "#5a4430", 1));
      framed(k, landscape(), 0, 1.65, 0.6, 0.42);
    });
    south(2.25, () => radiator(k, 0.6));
    litter(k, 0.4, 1.8, 0.6, 4, [...ART.papers, ART.typed]);
    k.flat("mark", MARK.drag, [0.2, 0.004, 2.4], 1.6, 0.9, 0.3);
    overhead(room, MARK.ring, 1.2, 2.2, 1);
    web(room, "minX", "maxZ");
  }

  {
    const room = rooms.study;
    const { k, east, west, south } = inside(room, kits);
    rug(k, "worn", [3.4, 2.2], [5.4, 4.1]);
    east(OFFICE_DESK, () => {
      // A table is drawn round its middle: its back to the wall.
      k.place([0, 0, OFFICE_DESK_OUT], 0, () => {
        table(k, "desk", 1.4, 0.7, 0.76, VENEER);
        k.place([0.4, 0.76, -0.05], 0.2, () => k.box("matte", [-0.15, 0, -0.1], [0.15, 0.06, 0.1], "#2c2a26"));
        for (let i = 0; i < 4; i++) k.flat("art", ART.papers[i % 2], [-0.4 + rand(-0.08, 0.08), 0.762 + i * 0.002, rand(-0.12, 0.06)], 0.21, 0.29, rand(-0.4, 0.4));
      });
      k.place([0, 0, 1.15], Math.PI, () => chair(k, VENEER));
    });
    k.place([OFFICE_SHEET[0], 0, OFFICE_SHEET[2]], Math.PI * 0.85, () => coveredChair(k, 0.8, 0.8, SHEET));
    south(5.6, () => chest(k, "filing cabinet", 0.5, 0.6, 1.3, METAL, 1, 4, "shiny"));
    west(3.3, () => shelves(k, "shelves", 1.6, 0.35, 2, VENEER, 5, (y, gap) => books(k, -0.76, rand(-0.2, 0.76), y, 0.3, gap)));
    // The safe, its door shut.
    k.place([3.3, 0, 0.3], 0.1, () => {
      k.solid("safe", [-0.3, 0, -0.25], [0.3, 0.75, 0.25]);
      k.box("shiny", [-0.3, 0, -0.25], [0.3, 0.75, 0.25], "#2f3330");
      k.box("shiny", [-0.24, 0.08, 0.25], [0.24, 0.68, 0.27], "#383d39");
      k.cylinder("shiny", [0, 0.45, 0.27], 0.02, 0.12, "#8a8a80");
      k.rod("shiny", [0.12, 0.3, 0.27], [0.12, 0.3, 0.33], 0.02, METAL);
    });
    east(1.0, () => framed(k, print(), 0, 1.6, 0.4, 0.5));
    k.flat("mark", MARK.stain, [4.2, 0.004, 1.5], 0.9, 0.6);
    overhead(room, MARK.stain, 4.5, 2.5, 1.4);
    web(room, "maxX", "maxZ");
  }

  {
    const room = rooms["living room"];
    const { k, west, north, east } = inside(room, kits);
    rug(k, "red", [-0.2, 7.6], [1.8, 9.6]);
    west(8.6, () => sofa(k, "sofa", 2.2, 0.9, "#4f4436", 3));
    north(1.75, () => piano(k, "#241811"));
    k.place([1.1, 0, 8.6], 0, () => table(k, "table", 0.9, 0.5, 0.42, VENEER));
    k.place(LOUNGE_TV, -Math.PI / 2, () => television(k, room));
    east(10.0, () => framed(k, landscape(), 0, 1.6, 0.6, 0.45));
    west(7.2, () => framed(k, portrait(), 0, 1.6, 0.36, 0.46));
    k.flat("mark", MARK.drag, [0.6, 0.004, 7.4], 1.8, 1, -0.2);
    overhead(room, MARK.stain, 0.6, 8.8, 1.6);
    web(room, "minX", "maxZ");
  }

  {
    const room = rooms.kitchen;
    const { k, east, north } = inside(room, kits);
    const paint = "#6a6a58";
    // The counter along the east wall, the sink under the window, its tap at (6.07, 1.13, 8.4) (`openables.ts`).
    east(8.4, () => {
      k.solid("counter", [-1.9, 0, 0], [1.9, 0.9, 0.6]);
      k.box("shiny", [-1.92, 0.86, 0], [1.92, 0.9, 0.62], LAMINATE);
      carcass(k, "wood", [-1.9, 0.08, 0.02], [1.9, 0.86, 0.56], shade(paint, 0.85), [0.4]);
      k.box("wood", [-1.9, 0, 0.02], [1.9, 0.08, 0.5], "#1d1915");
      for (let i = 0; i < 7; i++) {
        const x = -1.89 + i * 0.54;
        leaf(k, [x + 0.01, 0.1, 0.58], 0.52, 0.72, "low", "cupboard", (own) => {
          own.box("wood", [0, 0, -0.022], [0.52, 0.72, 0], paint);
          own.ball("shiny", [0.46, 0.62, 0.015], 0.03, METAL);
        }, { ajar: i === 2 ? 0.3 : 0 });
      }
      k.box("shiny", [-0.35, 0.895, 0.1], [0.35, 0.905, 0.52], "#85857e");
      k.box("matte", [-0.3, 0.9, 0.14], [0.3, 0.907, 0.48], "#191a18");
      k.rod("shiny", [0, 0.9, 0.125], [0, 1.15, 0.125], 0.03, METAL);
      k.rod("shiny", [0, 1.15, 0.125], [0, 1.12, 0.305], 0.025, METAL);
    });
    // The door out the back, bolted and chained from in here (`motelOutside.ts`).
    k.place([MOTEL_BACK_DOOR, 0, room.maxZ], Math.PI, () => drawnDoor(k, 0.8, "#5a5c56", "#3d3a33", "bolts", true, -1));
    // The fridge, humming once.
    north(3.4, () => {
      k.solid("fridge", [-0.35, 0, 0], [0.35, 1.7, 0.65]);
      k.box("shiny", [-0.35, 0, 0.02], [0.35, 0.04, 0.6], "#7a776b");
      carcass(k, "shiny", [-0.35, 0.04, 0.02], [0.35, 1.2, 0.6], "#9a9688", [0.42, 0.8], "#8f8c7f");
      carcass(k, "shiny", [-0.35, 1.2, 0.02], [0.35, 1.7, 0.6], "#9a9688", [], "#5f5e58");
      // Left with what nobody came back for.
      k.cylinder("shiny", [-0.2, 0.06, 0.3], 0.26, 0.08, "#3a4a32");
      k.cylinder("shiny", [0.12, 0.436, 0.32], 0.12, 0.2, "#8d8464", 0.17);
      k.box("matte", [-0.25, 0.816, 0.12], [0.02, 0.9, 0.42], "#7d7460");
      for (const [y, high, grip, name, lit] of [[0.06, 1.12, [0.72, 1.05], "fridge", [0.62, 1.04, 0.34, 0.56, -0.6]], [1.22, 0.46, [0.06, 0.24], "freezer", undefined]] as const) {
        leaf(k, [-0.34, y, 0.655], 0.68, high, "low", name, (own) => {
          own.box("shiny", [0, 0, -0.055], [0.68, high, 0], "#a29e90");
          own.box("matte", [0.04, 0.03, -0.062], [0.64, high - 0.03, -0.05], "#8f8c7f");
          own.rod("shiny", [0.62, grip[0], 0.03], [0.62, grip[1], 0.03], 0.02, METAL);
          for (const at of grip) own.rod("shiny", [0.62, at, 0], [0.62, at, 0.03], 0.016, METAL);
        }, { lit: lit && [...lit], by: -1.9 });
      }
    });
    // Off the counter by more than a person: 0.3 m from it, the jar and kettle on it could hardly be got to.
    k.place([4.3, 0, 7.4], 0, () => {
      table(k, "table", 1, 0.75, 0.74, "#6c5f4b", 0.04, "shiny");
      k.place([0, 0, -0.62], 0, () => chair(k, "#4a3a2a"));
      k.place([0, 0, 0.62], Math.PI, () => chair(k, "#4a3a2a"));
    });
    k.flat("mark", MARK.stain, [5.2, 0.004, 9.4], 0.8, 0.6);
    overhead(room, MARK.mold, 4.5, 9.6, 1.2);
    web(room, "maxX", "maxZ");
  }

  {
    // Shower in the corner, a stall round the toilet, and basins along the south.
    const room = rooms.bathroom;
    const { k, north, south } = inside(room, kits);
    k.place([room.minX, 0, 8.6], 0, () => {
      k.box("shiny", [0, 0, 0], [1.0, 0.08, 1.0], WHITE);
      k.box("matte", [0.42, 0.081, 0.42], [0.58, 0.083, 0.58], "#0f0c0a");
      k.rod("shiny", [0.5, 1.95, 0.95], [0.5, 1.8, 0.85], 0.06, METAL);
      // A rail round the two open sides, both drawn: from the room there's no seeing who's in it.
      k.rod("shiny", [0, 2, 0], [1.0, 2, 0], 0.02, METAL);
      k.rod("shiny", [1.0, 2, 0], [1.0, 2, 1.0], 0.02, METAL);
      k.solid("shower-curtain", [0.15, 0.1, -0.03], [1.0, 1.98, 0.03]);
      k.pleats(0.15, 1.0, 1.98, 0.2, "#8a8676", 0.03);
      k.place([1.0, 0, 0], -Math.PI / 2, () => {
        k.solid("shower-curtain", [0.03, 0.1, -0.03], [1.0, 1.98, 0.03]);
        k.pleats(0.03, 1.0, 1.98, 0.2, shade("#8a8676", 0.94), 0.03);
      });
      k.picture("mark", MARK.mold, [0.5, 1.4, 0.995], 0.9, 1.1);
    });
    north(-1.8, () => toilet(k));
    // The stall's side, between the toilet and the shower.
    k.solid("stall", [-2.42, 0.3, 8.47], [-2.34, 1.82, 9.6]);
    k.solid("stall post", [-2.42, 0, 8.39], [-2.34, 2.06, 8.47]);
    // A panel hung clear of the floor between two posts under a rail, as they're made: one board to the floor read as a
    // sheet of plywood left standing there (2026-12-09).
    const [PANEL, POST] = ["#5a5f56", "#3c403c"];
    k.box("wood", [-2.395, 0.3, 8.47], [-2.365, 1.82, 9.6], PANEL);
    k.box("shiny", [-2.41, 0, 8.4], [-2.35, 2.06, 8.47], POST);
    k.box("shiny", [-2.42, 0, 8.39], [-2.34, 0.09, 8.48], METAL);
    k.box("shiny", [-2.405, 2.0, 8.4], [-2.355, 2.06, 9.6], METAL);
    for (const y of [0.42, 1.7]) for (const z of [8.5, 9.52]) k.box("shiny", [-2.402, y, z], [-2.358, y + 0.06, z + 0.06], METAL);
    k.box("shiny", [-2.4, 0.2, 9.55], [-2.36, 0.3, 9.6], METAL);
    // A hook on the toilet's side.
    k.rod("shiny", [-2.365, 1.6, 9.0], [-2.33, 1.62, 9.0], 0.012, METAL);
    for (const x of BASINS) {
      south(x, () => {
        basin(k);
        framed(k, x < -4 ? ART.crackedMirror : ART.mirror, 0, 1.55, 0.5, 0.6, "mirror", "#6a675c");
      });
    }
    k.flat("mark", MARK.puddle, [-3.0, 0.004, 8.2], 1, 0.8);
    overhead(room, MARK.mold, -3.4, 8.8, 1.4);
    web(room, "maxX", "maxZ");
  }

  {
    const room = rooms["back hall"];
    const { k, west, east } = inside(room, kits);
    for (const [z, isDryer] of [[7.4, false], [8.1, false], [8.8, true]] as const) west(z, () => machine(k, isDryer));
    east(8.6, () => shelves(k, "linen", 1.5, 0.45, 2.1, "#5e5a50", 5, (y) => {
      // Stacks of towels and sheets as they were left, of no one width, some pulled out, some gone, one fallen over.
      for (let x = -0.7; x < 0.66; ) {
        const wide = rand(0.22, 0.36);
        if (x + wide > 0.72) break;
        if (Math.random() < 0.8) {
          const [high, out, turn] = [rand(0.08, 0.26), rand(0.02, 0.12), rand(-0.12, 0.12)];
          k.place([x + wide / 2, y, 0.05 + out + 0.17], turn, () => {
            const color = shade(pick(["#a49f90", "#9a9a90", "#a8a090", "#8e9a98"]), rand(0.85, 1.05));
            const folds = Math.max(1, Math.round(high / 0.04));
            for (let f = 0; f < folds; f++) k.box("cloth", [-wide / 2 + rand(0, 0.015), f * (high / folds), -0.17 + rand(0, 0.02)], [wide / 2 - rand(0, 0.015), (f + 1) * (high / folds), 0.17 - rand(0, 0.02)], shade(color, rand(0.92, 1.06)));
          });
        } else if (Math.random() < 0.4 && y > 0.5) k.place([x + wide / 2, y + 0.05, 0.25], rand(-0.3, 0.3), () => k.box("cloth", [-0.17, -0.05, -0.12], [0.17, 0.05, 0.12], "#a49f90"), 0, Math.PI / 2 - 0.25);
        x += wide + rand(0.02, 0.07);
      }
    }));
    // The cart, with a sheet off it, pushed back under the window out of the way.
    k.place([-6.6, 0, 9.18], 0.08, () => {
      k.solid("cart", [-0.45, 0, -0.3], [0.45, 0.95, 0.3]);
      for (const y of [0.15, 0.9]) k.box("shiny", [-0.45, y - 0.02, -0.3], [0.45, y, 0.3], METAL);
      for (const x of [-0.43, 0.43]) for (const z of [-0.28, 0.28]) k.rod("shiny", [x, 0.05, z], [x, 0.95, z], 0.02, METAL);
      k.box("cloth", [-0.4, 0.15, -0.25], [0.4, 0.5, 0.25], "#8a8678");
      k.box("cloth", [-0.4, 0.9, -0.25], [0.1, 1.05, 0.25], "#9a9688");
    });
    k.place([-7.9, 0, 9.35], Math.PI, () => coveredTall(k, 1.6, SHEET));
    k.flat("mark", MARK.tide, [-7.4, 0.004, 7.4], 1.2, 1);
    overhead(room, MARK.mold, -6.5, 9, 1.3);
    web(room, "minX", "maxZ");
  }

  {
    // A runner the length of it, the ice machine opposite reception, and the vending machine down the far end.
    const room = rooms.passage;
    const { k, north } = inside(room, kits);
    rug(k, "runner", [room.minX + 0.6, 5.35], [2.0, 6.05]);
    north(-0.55, () => {
      k.solid("ice machine", [-0.36, 0, 0], [0.36, 1.5, 0.55]);
      k.box("shiny", [-0.36, 0, 0], [0.36, 1.5, 0.55], "#7d827f");
      k.box("shiny", [-0.3, 0.9, 0.55], [0.3, 1.4, 0.57], "#868b88");
      k.box("shiny", [-0.25, 0.3, 0.55], [0.25, 0.32, 0.6], METAL);
      k.picture("mark", MARK.drips, [0, 0.4, 0.556], 0.5, 0.5);
    });
    if (room.minX < -8.2) {
      north(room.minX + 1.0, () => {
        k.solid("vending", [-0.45, 0, 0], [0.45, 1.85, 0.7]);
        k.box("shiny", [-0.45, 0, 0], [0.45, 1.85, 0.7], "#3f2622");
        // Still lit behind what's left in it, the glow its own (`Kit.glow`): nobody unplugged it.
        k.glow((g) => g.box("matte", [-0.38, 0.6, 0.7], [0.2, 1.7, 0.704], "#3a4442"));
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (Math.random() < 0.7) k.box("matte", [-0.34 + c * 0.13, 0.7 + r * 0.25, 0.704], [-0.26 + c * 0.13, 0.84 + r * 0.25, 0.73], shade(pick(["#7a5a3a", "#8a3a2a", "#3a5a3a", "#a89a6a"]), rand(0.6, 1.1)));
        for (const x of [-0.39, 0.21]) k.box("shiny", [x - 0.02, 0.58, 0.7], [x + 0.01, 1.72, 0.735], "#2c1a18");
        k.box("shiny", [-0.41, 1.7, 0.7], [0.23, 1.73, 0.735], "#2c1a18");
        k.box("shiny", [-0.41, 0.56, 0.7], [0.23, 0.6, 0.735], "#2c1a18");
        k.box("shiny", [0.25, 1.1, 0.7], [0.4, 1.5, 0.72], METAL);
      });
    }
    for (const u of units) k.place([u.maxX - 1.55, 0, 4.8], 0, () => k.box("shiny", [-0.08, 1.6, 0], [0.08, 1.72, 0.012], "#8a7a4a"));
    k.flat("mark", MARK.drag, [room.minX + 3, 0.012, 5.7], 2, 0.8, 0.1);
    overhead(room, MARK.stain, (room.minX + 2.6) / 2, 5.7, 1.2);
    web(room, "minX", "maxZ");
  }

  const lit = Math.floor(Math.random() * units.length);
  units.forEach((room, i) => {
    // Bed head to the east wall, the television on the dresser facing it, a chair by the window.
    const { k, east, west, south, north } = inside(room, kits);
    const x0 = room.minX;
    east(BED_AT, () => bed(k, 1.8, 2, 0.5));
    // Its lamp is loose (`clutter.ts`). Narrow, and clear of the casing of the door through to the next unit (z 3.1 to 4.0).
    east(NIGHTSTAND_AT, () => chest(k, "nightstand", 0.42, 0.45, 0.55, VENEER, 1, 1));
    east(NIGHTSTAND_AT, () => wallPhone(k));
    // A clock radio at the back of the nightstand facing the bed, and in one unit still plugged in, blinking nothing but the
    // time the power last came back on (`Kit.glow`).
    k.place([room.maxX - 0.13, 0.55, NIGHTSTAND_AT - 0.15], Math.PI, () => {
      k.box("shiny", [-0.1, 0, -0.045], [0.1, 0.075, 0.045], "#1d1b19");
      k.box("matte", [-0.09, 0.012, 0.045], [0.02, 0.064, 0.047], "#0c0b0a");
      for (let i = 0; i < 4; i++) k.box("matte", [0.035, 0.015 + i * 0.012, 0.045], [0.09, 0.02 + i * 0.012, 0.047], "#2c2a27");
      if (i === lit) k.glow((g) => g.place([-0.035, 0.022, 0.047], 0, () => g.lettering("matte", "12:00", 0, 0, 0.024, 0.001, "#a3180c", 0.004)));
    });
    west(1.6, () => {
      chest(k, "dresser", 1.2, 0.52, 0.75, VENEER, 2, 3);
      k.place([0, 0.75 - TV_LEGS, 0.01], 0, () => television(k, room, false));
    });
    // The first unit's is the rocking chair, drawn in `movers.ts`: only what it stands on here.
    if (i === 0) {
      k.place([ROCKER.at[0], 0, ROCKER.at[2]], ROCKER.yaw, () => {
        k.solid("chair", [-0.21, 0, -0.21], [0.21, 0.5, 0.21]);
        k.solid("chair", [-0.21, 0.5, -0.21], [0.21, 0.95, -0.17]);
      });
    } else k.place([x0 + 0.4, 0, 0.4], 0.9, () => chair(k, "#4a3a2a"));
    // A sheet over what's in the corner of two of them (`SHEETS` in `motelSpots.ts`).
    if (i === 1 || i === 3) k.place([room.maxX - 0.3, 0, 0.35], 0, () => coveredTall(k, 1.8, SHEET));
    south(x0 + 2.45, () => radiator(k, 0.7));
    k.place([x0 + UNITDOOR_FROM, 0, room.minZ], 0, () => sealedDoor(k, room.name.slice(5)));
    east(BED_AT, () => framed(k, landscape(), 0, 1.7, 0.7, 0.45));
    // On the corridor wall west of its door: the east and west walls have the doors through to the units either side.
    if (i % 2 === 0) north(x0 + 0.55, () => coat(k, 0, 1.9, 0.9, "#2a2622"));
    // The ones nobody has been in since: made up, the curtains shut. One or two of them weren't.
    if (Math.random() < 0.4) k.flat("mark", MARK.stain, [x0 + 2.2, 0.535, BED_AT - 0.2], 0.6, 0.4);
    k.flat("mark", MARK.drag, [x0 + 1.2, 0.012, 3.3], 1.6, 0.9, rand(-0.5, 0.5));
    overhead(room, i % 2 ? MARK.stain : MARK.mold, x0 + 1.7, 2.3, 1.3);
    web(room, "minX", i % 2 ? "maxZ" : "minZ");
  });
  furnishEnd(end, kits, portrait());
}

/**
 * The room at the end of the corridor, with no number on its door (`endRoom.ts`). Nobody has let it go: no dust, no webs, the
 * bed made and somebody's length under the quilt, a chair pulled up to the television, which is on (`television.ts`), and a
 * case packed and never taken. Bigger than a unit: it's as deep as a unit and the corridor together.
 */
function furnishEnd(room: Room, kits: Map<Room, Kit>, portrait: number) {
  const { k, east, west, south, north } = inside(room, kits);
  const QUILT = "#4b5048";
  // How it's been left is the case's, by a roll of its own so the rest of the motel is built as it was (2026-12-07): the same
  // room every visit was furniture by the fifth. Somebody lying under the quilt; the quilt thrown back and the case open, as
  // if they'd just got up; or the bed stripped and the case gone, and the television on all the same.
  const left = rollOf(seedOf(END_LEFT))();
  const state = left < 0.4 ? "in bed" : left < 0.7 ? "up" : "gone";
  west(END_BED, () => {
    bed(k, 1.8, 2, 0.5, state !== "gone");
    if (state === "in bed") {
      // Made, the quilt up over the pillows, and what's under it lying on its back on the side by the wall.
      k.box("cloth", [-0.88, 0.5, 0.1], [0.88, 0.67, 1.96], QUILT);
      k.box("cloth", [-0.9, 0.3, 1.94], [0.9, 0.66, 1.98], shade(QUILT, 0.85));
      for (const x of [-0.9, 0.88]) k.box("cloth", [x, 0.3, 0.1], [x + 0.02, 0.66, 1.96], shade(QUILT, 0.85));
      k.ball("cloth", [0.42, 0.68, 0.3], [0.24, 0.2, 0.26], QUILT);
      k.ball("cloth", [0.42, 0.65, 0.72], [0.56, 0.3, 0.66], QUILT);
      k.ball("cloth", [0.42, 0.64, 1.15], [0.44, 0.24, 1.3], QUILT);
      k.ball("cloth", [0.42, 0.66, 1.76], [0.26, 0.26, 0.18], QUILT);
      k.solid("bed", [0.16, 0.67, 0.18], [0.68, 0.8, 1.84]);
    } else if (state === "up") {
      // Thrown back off the side by the wall, in a heap down the other, and the pillow still dented.
      k.box("cloth", [-0.88, 0.5, 0.1], [-0.05, 0.67, 1.96], QUILT);
      // In folds, not one roll.
      for (const [z, r, h] of [[0.45, 0.4, 0.2], [0.95, 0.46, 0.24], [1.5, 0.38, 0.17]]) k.ball("cloth", [-0.22 + (z - 1) * 0.06, 0.66, z], [r, h, 0.62], shade(QUILT, 0.85 + z * 0.06));
      k.box("cloth", [-0.9, 0.3, 0.1], [-0.88, 0.66, 1.96], shade(QUILT, 0.85));
      k.box("cloth", [-0.05, 0.5, 0.1], [0.88, 0.53, 1.96], "#b9b3a2");
      k.ball("cloth", [0.42, 0.56, 0.3], [0.5, 0.1, 0.34], "#c4bfae");
    } else {
      // Down to the mattress's ticking, striped the length of it and stained, and the bedding folded square at its foot.
      k.box("cloth", [-0.87, 0.34, 0.07], [0.87, 0.52, 1.93], "#8f8872");
      for (let x = -0.8; x < 0.85; x += 0.11) k.box("cloth", [x, 0.52, 0.08], [x + 0.025, 0.522, 1.92], "#5d6070");
      k.flat("mark", MARK.stain, [0.15, 0.525, 0.7], 0.7, 0.5, 0.4);
      k.box("cloth", [-0.4, 0.52, 1.45], [0.4, 0.6, 1.88], QUILT);
      k.box("cloth", [-0.36, 0.6, 1.5], [0.36, 0.64, 1.84], shade(QUILT, 1.08));
    }
    framed(k, portrait, 0, 1.75, 0.46, 0.6);
  });
  // On it a lamp, a glass, and an ashtray with what was smoked in it: loose (`clutter.ts`).
  west(END_BED - 1.25, () => chest(k, "nightstand", 0.45, 0.45, 0.55, VENEER, 1, 1));
  // The television on the dresser, against the wall the door's in, and the chair that was pulled up to it.
  east(END_TV, () => {
    chest(k, "dresser", 1.2, 0.52, 0.75, VENEER, 2, 3);
    k.place([0, 0.75 - TV_LEGS, 0.01], 0, () => television(k, room, false));
  });
  k.place([room.maxX - 2.15, 0, END_TV], Math.PI / 2, () => sofa(k, "armchair", 0.75, 0.7, "#4d3b33", 1));
  // The case, shut and strapped, on its rack by the window.
  south(room.maxX - 0.85, () => {
    k.solid("case", [-0.42, 0, 0.05], [0.42, 0.74, 0.6]);
    for (const x of [-0.36, 0.36]) {
      k.rod("wood", [x, 0, 0.1], [x, 0.5, 0.55], 0.016, "#3a2a1c");
      k.rod("wood", [x, 0, 0.55], [x, 0.5, 0.1], 0.016, "#3a2a1c");
    }
    for (const z of [0.1, 0.55]) k.rod("wood", [-0.38, 0.5, z], [0.38, 0.5, z], 0.016, "#3a2a1c");
    if (state === "in bed") {
      k.box("wood", [-0.4, 0.5, 0.1], [0.4, 0.74, 0.56], "#4a3220");
      for (const x of [-0.22, 0.22]) k.box("cloth", [x - 0.02, 0.498, 0.095], [x + 0.02, 0.744, 0.565], "#2a1d14");
      k.box("shiny", [-0.06, 0.6, 0.56], [0.06, 0.64, 0.575], "#7a6a45");
    } else if (state === "up") {
      // Open, its lid back against the wall, and what was in it folded and not yet taken out.
      k.box("wood", [-0.4, 0.5, 0.1], [0.4, 0.62, 0.56], "#4a3220");
      k.box("wood", [-0.4, 0.62, 0.06], [0.4, 1.08, 0.1], "#4a3220");
      k.box("cloth", [-0.37, 0.6, 0.13], [0.37, 0.64, 0.53], "#6b6658");
      k.box("cloth", [-0.3, 0.64, 0.18], [0.05, 0.67, 0.5], "#3c4350");
    }
    // Gone, there's only the rack.
  });
  south(room.minX + 1.8, () => radiator(k, 0.7));
  if (state !== "gone") north(room.minX + 1.0, () => coat(k, 0, 1.9, 1.05, "#23201c"));
  // Where the number was, on the corridor side of its door, is only the paler wood and the screw holes: drawn in `endRoom.ts`.
}

/** Where a unit's sealed door starts along its front, from its west wall (`UNIT_DOOR` in `motel.ts`). */
const UNITDOOR_FROM = 0.35;
