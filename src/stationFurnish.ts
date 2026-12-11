import { BARRIER, type Room, type Rooms } from "./house";
import { basin, telephone, toilet } from "./furnish";
import { ironBed, piano, range } from "./fittings";
import { bed, books, carcass, chair, chest, clutter, coat, coveredChair, coveredTall, framed, leaf, litter, radiator, shelves, sofa, table } from "./furniture";
import type { Kit } from "./kit";
import { rug } from "./rugs";
import { ART, MARK, shade } from "./textures";
import { shuffled } from "./vary";
import { BACK, BED_X, BENCH_EAST, CAR, COUNTER, CORRIDOR, FLAT, OFFICE_DESK, OFFICE_DESK_OUT, OFFICE_SHEET, PHONE_PLACE, PARTS_EDGE, PIANO, PIT, SAFE_X, SHOP, SPARE_BED_X, STOCK, WORKSHOP } from "./stationSpots";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const deal = <T>(options: T[]) => {
  let left: T[] = [];
  return () => {
    if (left.length === 0) left = shuffled(options);
    return left.pop()!;
  };
};

const HEIGHT = 2.7;
const SHEET = "#b3ad9c";
const VENEER = "#5a4230";
const LAMINATE = "#6f6656";
const METAL = "#6d7073";
const STEEL = "#4d5154";
/** The company's colours, on everything it sent: a red gone to brick, and cream. */
const RED = "#6e2a22";
const CREAM = "#a89f84";
const OAK = "#5c4630";
const DARK = "#2e2118";
const GREASE = "#1d1a16";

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

/** Cardboard boxes, stacked and slumped, along a shelf from `from` to `to` at height y. */
function cartons(k: Kit, from: number, to: number, y: number, depth: number, room: number) {
  for (let x = from; x < to - 0.15; ) {
    const w = rand(0.22, 0.4);
    if (x + w > to) break;
    if (Math.random() < 0.8) k.box("matte", [x, y, 0.04], [x + w, y + Math.min(room - 0.04, rand(0.15, 0.32)), Math.min(depth, rand(0.25, depth))], shade("#7a6646", rand(0.7, 1.05)));
    x += w + rand(0.01, 0.08);
  }
}

/**
 * A car over the pit, waiting for a part that never came: a big saloon of the fifties, its bonnet to the roller door, one front
 * wheel off and the hub on a stand. Local z runs from its nose.
 */
function car(k: Kit) {
  const { wide } = CAR;
  const long = CAR.maxZ - CAR.minZ;
  const w = wide / 2;
  const PAINT = "#7d3b31";
  // The roof a shade darker than the body, as two-tone was done: in cream over the red, from the door it read as one crate on
  // another.
  const ROOF = "#5a2a23";
  const CHROME = "#9a9c98";
  const GLASS = "#222c31";
  // What's in the way is the body, from the sills up, either side of the pit (`PIT`): over it nothing is, since whoever's down
  // there walks under it, and the pit's own rims keep anybody up on the floor from walking in.
  const gap = (PIT.maxX - PIT.minX) / 2;
  for (const [a, b] of [[-w, -gap], [gap, w]]) {
    k.solid("car", [a, 0.36, 0], [b, 0.98, long]);
    k.solid("car", [Math.max(a, -w + 0.16), 0.98, 1.45], [Math.min(b, w - 0.16), 1.42, long - 1.35]);
  }
  // Its underside, seen from the pit: the sump, the gearbox, the prop shaft back to the axle, the exhaust, the springs.
  const UNDER = "#1c1b19";
  k.box("matte", [-w + 0.08, 0.4, 0.3], [w - 0.08, 0.42, long - 0.3], UNDER);
  k.box("matte", [-0.22, 0.24, 0.55], [0.22, 0.4, 1.15], "#262420");
  k.box("matte", [-0.16, 0.26, 1.15], [0.16, 0.4, 1.7], "#2a2824");
  k.rod("matte", [0, 0.3, 1.7], [0, 0.3, long - 1.0], 0.07, "#2a2a26");
  k.place([0, 0.3, long - 1.0], 0, () => k.rod("matte", [-w + 0.15, 0, 0], [w - 0.15, 0, 0], 0.1, "#242420"));
  k.rod("matte", [0.3, 0.28, 0.9], [0.3, 0.28, long - 0.2], 0.05, "#3a2c22");
  k.place([0.3, 0.27, 2.6], 0, () => k.rod("matte", [0, 0, -0.35], [0, 0, 0.35], 0.16, "#352a20"));
  for (const x of [-w + 0.22, w - 0.22]) k.box("matte", [x - 0.03, 0.3, long - 1.6], [x + 0.03, 0.36, long - 0.4], "#222");
  // The body: a deep tub, its shoulders rounded, wings swelling over the wheels, the bonnet and the boot sloping off it.
  k.box("shiny", [-w, 0.42, 0.25], [w, 0.78, long - 0.25], PAINT);
  for (const side of [-1, 1]) {
    k.rod("shiny", [side * (w - 0.07), 0.78, 0.3], [side * (w - 0.07), 0.78, long - 0.3], 0.14, PAINT);
    k.rod("shiny", [side * (w - 0.17), 0.7, 0.16], [side * (w - 0.17), 0.7, 1.6], 0.34, PAINT);
    k.rod("shiny", [side * (w - 0.17), 0.7, long - 1.45], [side * (w - 0.17), 0.7, long - 0.12], 0.32, PAINT);
    // Headlamps in the ends of the front wings, and the tail lamps in the back ones.
    k.rod("shiny", [side * (w - 0.17), 0.7, 0.16], [side * (w - 0.17), 0.7, 0.12], 0.22, CHROME);
    k.rod("shiny", [side * (w - 0.17), 0.7, 0.12], [side * (w - 0.17), 0.7, 0.115], 0.17, "#c8c2ae");
    k.rod("shiny", [side * (w - 0.17), 0.7, long - 0.12], [side * (w - 0.17), 0.7, long - 0.1], 0.14, "#5a1410");
    // A strip of chrome down the side, at the waist.
    k.box("shiny", [side > 0 ? w : -w - 0.008, 0.6, 0.5], [side > 0 ? w + 0.008 : -w, 0.62, long - 0.5], CHROME);
  }
  k.place([0, 0.85, 0.2], 0, () => k.box("shiny", [-w + 0.24, -0.1, 0], [w - 0.24, 0, 1.4], PAINT), -0.06);
  k.place([0, 0.84, long - 0.15], 0, () => k.box("shiny", [-w + 0.24, -0.1, -1.1], [w - 0.24, 0, 0], PAINT), 0.08);
  // The grille, its bars, the bumpers round at the ends.
  k.box("shiny", [-0.42, 0.46, 0.14], [0.42, 0.7, 0.2], "#1a1c1a");
  for (let x = -0.38; x < 0.4; x += 0.076) k.box("shiny", [x, 0.47, 0.135], [x + 0.03, 0.69, 0.145], CHROME);
  for (const z of [0.06, long - 0.06]) k.rod("shiny", [-w - 0.02, 0.42, z], [w + 0.02, 0.42, z], 0.13, CHROME);
  // The glasshouse, set in from the shoulders: the screen leaning back, the back light, the side glass and the posts, and the
  // roof over it in cream, as they did them.
  const glassFrom = 1.65;
  const glassTo = long - 1.5;
  k.place([0, 0.85, glassFrom], 0, () => k.box("shiny", [-w + 0.2, 0, -0.03], [w - 0.2, 0.5, 0.01], GLASS), 0.55);
  k.place([0, 0.85, glassTo], 0, () => k.box("shiny", [-w + 0.2, 0, -0.01], [w - 0.2, 0.48, 0.03], GLASS), -0.6);
  k.box("shiny", [-w + 0.19, 0.85, glassFrom + 0.24], [w - 0.19, 1.29, glassTo - 0.24], GLASS);
  for (const side of [-1, 1]) {
    for (const z of [glassFrom + 0.24, (glassFrom + glassTo) / 2, glassTo - 0.27]) k.box("shiny", [side * (w - 0.19) - 0.03, 0.85, z], [side * (w - 0.19) + 0.03, 1.3, z + 0.05], ROOF);
    k.rod("shiny", [side * (w - 0.22), 1.32, glassFrom + 0.2], [side * (w - 0.22), 1.32, glassTo - 0.2], 0.07, ROOF);
  }
  k.box("shiny", [-w + 0.22, 1.29, glassFrom + 0.2], [w - 0.22, 1.36, glassTo - 0.2], ROOF);
  // The oil run down the wing from under the bonnet.
  k.place([w + 0.01, 0.6, 1.0], -Math.PI / 2, () => k.picture("mark", MARK.stain, [0, 0, 0], 0.5, 0.35));
  // Wheels under the arches, the arches dark, and the off front one gone, its hub on a stand.
  for (const [x, z] of [[-w + 0.11, 0.85], [-w + 0.11, long - 0.85], [w - 0.11, long - 0.85]]) {
    k.box("matte", [x - 0.13, 0.36, z - 0.4], [x + 0.13, 0.66, z + 0.4], "#0c0c0c");
    k.place([x, 0.33, z], 0, () => {
      k.rod("matte", [-0.11, 0, 0], [0.11, 0, 0], 0.66, "#151515", 0.66, 20);
      k.rod("shiny", [-0.115, 0, 0], [0.115, 0, 0], 0.32, "#8a8a84", 0.32, 16);
    });
  }
  k.box("matte", [w - 0.24, 0.36, 0.45], [w + 0.001, 0.66, 1.25], "#0c0c0c");
  k.place([w - 0.12, 0.33, 0.85], 0, () => {
    k.rod("shiny", [-0.05, 0, 0], [0.05, 0, 0], 0.22, "#5a5a54", 0.22, 12);
    k.solid("stand", [-0.12, -0.33, -0.12], [0.12, 0.0, 0.12]);
    k.box("shiny", [-0.1, -0.33, -0.1], [0.1, -0.12, 0.1], "#7a3020");
  });
  // The wheel that came off, leaning on the car's flank just behind the bare hub, out of the way past its nose.
  // With its rim and hub: the tyre alone, face on, was a flat black disc.
  k.place([w + 0.15, 0.33, 1.33], 0, () => {
    k.rod("matte", [-0.11, 0, 0], [0.11, 0, 0], 0.66, "#151515", 0.66, 20);
    k.rod("shiny", [-0.115, 0, 0], [0.115, 0, 0], 0.32, "#8a8a84", 0.32, 16);
    k.rod("shiny", [-0.125, 0, 0], [0.125, 0, 0], 0.1, "#6a6a64", 0.1, 10);
  }, 0, -0.15);
  k.solid("wheel", [w + 0.01, 0, 1.0], [w + 0.3, 0.62, 1.66]);
}

/** An oil drum, its rims standing proud. */
function drum(k: Kit) {
  k.solid("drum", [-0.29, 0, -0.29], [0.29, 0.88, 0.29]);
  k.cylinder("shiny", [0, 0, 0], 0.88, 0.58, "#2e4a3a");
  for (const y of [0.3, 0.6]) k.cylinder("shiny", [0, y, 0], 0.025, 0.6, "#263e30");
}

/**
 * The pit under the car (`PIT`): concrete gone black, steps down at the back, a drain and a tray of old oil at the bottom, a
 * lamp left on its hook. Its rims are barriers: what stops whoever's on the floor walking in, and whoever's in it walking out
 * anywhere but up the steps. Nothing over it stops sight: from the floor they see down into it, and from in it out over the rim.
 */
function pit(k: Kit, room: Room) {
  const { minX, maxX, minZ, maxZ, deep, steps, tread } = PIT;
  const WALL = "#3a3934";
  const FLOOR = "#2a2926";
  const t = 0.12;
  k.box("matte", [minX - t, -deep - t, minZ - t], [maxX + t, -deep, maxZ], FLOOR);
  // The walls stop under the floor and its timber, and the timber stands a little proud of them: level with either, they
  // flickered through each other.
  const under = -0.01;
  k.box("matte", [minX - t, -deep, minZ - t], [minX, under, maxZ], WALL);
  k.box("matte", [maxX, -deep, minZ - t], [maxX + t, under, maxZ], WALL);
  k.box("matte", [minX, -deep, minZ - t], [maxX, under, minZ], WALL);
  for (let i = 0; i < steps; i++) {
    const top = -((i + 1) * deep) / (steps + 1);
    k.box("matte", [minX, -deep, maxZ - (i + 1) * tread], [maxX, top, maxZ - i * tread], shade(WALL, 1.08 - i * 0.04));
    k.box("wood", [minX, top - 0.004, maxZ - (i + 1) * tread], [maxX, top + 0.002, maxZ - (i + 1) * tread + 0.05], "#4a3b28");
  }
  // The rims, edged with timber, black with handling.
  for (const [x1, x2] of [[minX - 0.07, minX + 0.006], [maxX - 0.006, maxX + 0.07]]) k.box("wood", [x1, -0.06, minZ - 0.07], [x2, 0.004, maxZ], "#2c241a");
  k.box("wood", [minX - 0.07, -0.06, minZ - 0.07], [maxX + 0.07, 0.004, minZ + 0.006], "#2c241a");
  // The tide of oil up the walls, the drain, the tray, a lamp on its hook and its lead.
  for (const [x, yaw] of [[minX + 0.002, -Math.PI / 2], [maxX - 0.002, Math.PI / 2]]) {
    k.place([x, -deep + 0.4, (minZ + maxZ) / 2 - 0.6], yaw, () => k.picture("mark", MARK.stain, [0, 0, 0], maxZ - minZ - 1.4, 0.7));
  }
  k.flat("mark", MARK.puddle, [(minX + maxX) / 2, -deep + 0.004, 2.4], 0.7, 1.6, 0.3);
  k.flat("mark", MARK.stain, [(minX + maxX) / 2, -deep + 0.004, 3.6], 0.7, 1.4, 1.2);
  // The drain, its cover and what's under it, are `Drain`'s (`garageFinds.ts`).
  k.box("shiny", [minX + 0.05, -deep, 3.1], [minX + 0.5, -deep + 0.08, 3.6], "#33302a");
  k.box("matte", [minX + 0.07, -deep + 0.075, 3.12], [minX + 0.48, -deep + 0.078, 3.58], "#0c0b0a");
  k.place([maxX - 0.02, -0.55, 2.2], -Math.PI / 2, () => {
    k.box("shiny", [-0.01, 0, 0], [0.01, 0.06, 0.04], STEEL);
    k.cylinder("shiny", [0, -0.24, 0.05], 0.22, 0.07, "#3a3a32", 0.05);
    k.box("shiny", [-0.04, -0.06, 0.01], [0.04, 0.0, 0.09], "#5a5a52");
  });
  k.rod("cloth", [maxX - 0.03, -0.5, 2.25], [maxX - 0.03, -deep + 0.02, 2.9], 0.012, "#151515", 0.012, 5);
  for (const x of [minX - 0.05, maxX]) k.solid(BARRIER, [x, 0, minZ - 0.05], [x + 0.05, 1, maxZ]);
  k.solid(BARRIER, [minX - 0.05, 0, minZ - 0.05], [maxX + 0.05, 1, minZ]);
  // The ghost keeps off it as off furniture (`Room.isClear`): only ever at its rim.
  room.obstacles.push({ minX, maxX, minZ, maxZ });
}

/** Fills every room at the garage. Anything solid keeps clear of the doors' swing, the switches and the windows. */
export function furnishStation(rooms: Rooms, kits: Map<Room, Kit>) {
  const landscape = deal(ART.landscapes);
  const portrait = deal(ART.portraits);
  const print = deal(ART.prints);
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
    // The shop: the counter down its east side with the till and the telephone, a stand of shelves in the middle, the drinks
    // cabinet along the west wall, all of it as it was the day it shut, and emptied since.
    const room = rooms.hallway;
    const { k, west, north, east } = inside(room, kits);
    const { minX, maxX, minZ, maxZ, top } = COUNTER;
    k.solid("counter", [minX, 0, minZ], [maxX, top, maxZ]);
    k.box("wood", [minX, 0.08, minZ], [minX + 0.04, top - 0.04, maxZ], RED);
    k.box("wood", [minX, 0.08, minZ], [maxX, top - 0.04, minZ + 0.04], RED);
    k.box("wood", [minX + 0.04, 0.3, minZ + 0.04], [maxX, 0.33, maxZ], shade(RED, 0.7));
    for (let z = minZ + 0.3; z < maxZ - 0.1; z += 0.55) k.box("matte", [minX - 0.004, 0.45, z], [minX, 0.75, z + 0.4], shade(CREAM, 0.8));
    k.box("shiny", [minX - 0.04, top - 0.04, minZ - 0.04], [maxX + 0.02, top, maxZ + 0.02], LAMINATE);
    k.box("wood", [minX, 0, minZ], [maxX, 0.08, maxZ], "#1c1612");
    // The till, its drawer out and nothing in it, and its keys.
    k.place([3.3, top, 2.6], -Math.PI / 2, () => {
      k.box("shiny", [-0.2, 0, -0.18], [0.2, 0.12, 0.2], "#3c3a34");
      k.box("shiny", [-0.18, 0.12, -0.02], [0.18, 0.28, 0.18], "#4a4840");
      k.box("matte", [-0.14, 0.2, 0.181], [0.14, 0.26, 0.184], "#1a1d16");
      for (let i = 0; i < 12; i++) k.box("shiny", [-0.15 + (i % 6) * 0.05, 0.125, -0.12 + Math.floor(i / 6) * 0.06], [-0.12 + (i % 6) * 0.05, 0.14, -0.09 + Math.floor(i / 6) * 0.06], "#8a8478");
      k.box("shiny", [-0.18, 0.01, -0.42], [0.18, 0.09, -0.18], "#3c3a34");
      for (let i = 0; i < 4; i++) k.box("matte", [-0.16 + i * 0.085, 0.02, -0.4], [-0.09 + i * 0.085, 0.085, -0.2], "#171614");
    });
    k.place(PHONE_PLACE, -Math.PI / 2, () => telephone(k));
    // Behind it, the cigarette rack gone empty, and the keys over the end (`bells.ts`).
    east(1.85, () => shelves(k, "rack", 1.4, 0.3, 1.9, RED, 6, () => {}));
    // The shelves down the middle, back to back, with what nobody bought: oil, cloths, a few tins.
    k.place([0.9, 0, 2.7], 0, () => {
      k.solid("gondola", [-0.3, 0, -0.9], [0.3, 1.45, 0.9]);
      k.box("wood", [-0.04, 0, -0.9], [0.04, 1.45, 0.9], CREAM);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const y = 0.12 + i * 0.36;
          k.box("shiny", [side < 0 ? -0.3 : 0.04, y, -0.9], [side < 0 ? -0.04 : 0.3, y + 0.02, 0.9], STEEL);
          for (let z = -0.85; z < 0.8; z += rand(0.12, 0.3)) if (Math.random() < 0.35) k.cylinder("shiny", [side * rand(0.12, 0.2), y + 0.02, z], rand(0.1, 0.22), rand(0.06, 0.1), shade(pickTin(), rand(0.7, 1)));
        }
        k.box("shiny", [side < 0 ? -0.32 : 0.3, 0, -0.9], [side < 0 ? -0.3 : 0.32, 0.12, 0.9], RED);
      }
    });
    // The drinks cabinet: glass doors, dark, two bottles left in it.
    west(3.6, () => {
      k.solid("cabinet", [-0.95, 0, 0], [0.95, 1.95, 0.65]);
      carcass(k, "shiny", [-0.95, 0.1, 0], [0.95, 1.95, 0.65], "#3e4244", [0.55, 1.0, 1.45], "#202426");
      k.box("shiny", [-0.95, 1.8, 0.66], [0.95, 1.95, 0.68], RED);
      for (const x of [-0.92, 0.01]) k.box("shiny", [x, 0.12, 0.655], [x + 0.9, 1.78, 0.665], "#2a3a3a");
      for (const x of [-0.6, 0.3]) k.cylinder("shiny", [x, 1.02, 0.35], 0.26, 0.07, "#2c4026", 0.03);
      k.box("wood", [-0.95, 0, 0], [0.95, 0.1, 0.65], "#151414");
    });
    // The papers, in their rack under the window, long since gone soft.
    k.place([-0.1, 0, 0.3], 0, () => {
      k.solid("rack", [-0.5, 0, -0.2], [0.5, 0.5, 0.2]);
      k.box("shiny", [-0.5, 0, -0.2], [0.5, 0.5, 0.2], STEEL);
      for (let i = 0; i < 5; i++) k.flat("art", ART.papers[i % 2], [-0.4 + i * 0.2, 0.505, rand(-0.1, 0.1)], 0.2, 0.28, rand(-0.3, 0.3));
    });
    // The calendar on the back wall stopped at the month it shut, and the sign about credit.
    north(1.65, () => framed(k, ART.typed, 0, 1.75, 0.4, 0.3));
    north(4.25, () => framed(k, print(), 0, 1.7, 0.3, 0.42));
    litter(k, 1.4, 1.2, 0.8, 5, [...ART.papers, ART.typed]);
    k.flat("mark", MARK.drag, [2.0, 0.004, 1.3], 1.6, 0.8, 0.2);
    overhead(room, MARK.stain, 2.0, 3.0, 1.4);
    web(room, "minX", "maxZ");
  }

  {
    // The workshop: the car over the pit, the bench along the back under the window, the overalls on their hooks between the
    // doors, tyres, and the oil in everything.
    const room = rooms["back hall"];
    const { k, east, north, west } = inside(room, kits);
    k.place([CAR.x, 0, CAR.minZ], 0, () => car(k));
    // The bench, with a vice, and the tools on the board over it, their outlines painted on where they go. West of the pit's
    // steps, which come up at the back wall.
    // A metre and a half long where the room goes on west, a metre where the parts room's wall is: any longer there and it shuts
    // the way round the back of the pit (`BENCH_EAST`). Built from its east end, local +x running west.
    const long = room.minX < PARTS_EDGE ? 1.5 : 1.0;
    k.place([BENCH_EAST, 0, CORRIDOR.maxZ], Math.PI, () => {
      k.solid("bench", [0, 0, 0], [long, 0.9, 0.65]);
      k.box("wood", [0, 0.84, 0], [long, 0.9, 0.65], "#4a3a28");
      for (const x of [0.04, long - 0.08]) for (const z of [0.04, 0.58]) k.box("shiny", [x, 0, z], [x + 0.04, 0.84, z + 0.04], STEEL);
      k.box("wood", [0.02, 0.2, 0.04], [long - 0.02, 0.23, 0.62], "#3a2e20");
      cartons(k, 0.05, long - 0.1, 0.23, 0.55, 0.5);
      k.place([0.2, 0.9, 0.55], 0, () => {
        k.box("shiny", [-0.06, 0, -0.06], [0.06, 0.1, 0.06], "#3a4048");
        k.box("shiny", [-0.1, 0.1, -0.05], [0.1, 0.16, 0.05], "#3a4048");
        k.rod("shiny", [-0.15, 0.13, 0], [0.15, 0.13, 0], 0.015, METAL);
      });
      // The board's on the far half from the pit, its tools across it.
      const board = Math.min(0.9, long - 0.5);
      k.box("wood", [long - 0.08 - board, 1.1, 0], [long - 0.08, 1.9, 0.02], "#6a5a40");
      const across = Math.floor(board / 0.19);
      for (let i = 0; i < across * 2; i++) {
        const [x, y] = [long - 0.08 - board + 0.1 + (i % across) * 0.19, 1.3 + Math.floor(i / across) * 0.35];
        k.box("matte", [x - 0.02, y - 0.12, 0.021], [x + 0.02, y + 0.12, 0.023], "#2a2418");
        if (Math.random() < 0.6) k.box("shiny", [x - 0.015, y - 0.11, 0.023], [x + 0.015, y + 0.11, 0.04], "#5a5c5e");
      }
    });
    // Overalls on hooks between the two doors: somebody could stand among them (`stationSpots.ts`).
    east(3.7, () => {
      k.box("wood", [-0.7, 1.62, 0], [0.7, 1.76, 0.025], DARK);
      coat(k, -0.45, 1.6, 1.25, "#2a3340");
      coat(k, 0.05, 1.6, 1.3, "#30302a");
      coat(k, 0.45, 1.6, 1.2, "#2a3340");
    });
    // Tyres stacked tight in the front corner, and the oil drum in the far one by the roller door when the room goes on west.
    // With the parts room's wall there instead, the drum's in the parts room: by the door it left 0.78 m to the car's nose, the
    // one way to the west side but round the back (`CAR` in `stationSpots.ts`).
    k.place([room.maxX - 0.34, 0, 0.37], 0, () => {
      for (let i = 0; i < 4; i++) k.place([rand(-0.03, 0.03), 0.11 + i * 0.21, 0], 0, () => k.rod("matte", [0, -0.1, 0], [0, 0.1, 0], 0.66, "#121212", 0.66, 18));
      k.solid("tyres", [-0.33, 0, -0.33], [0.33, 0.85, 0.33]);
    });
    if (room.minX < PARTS_EDGE) k.place([room.minX + 0.32, 0, 0.36], 0, () => drum(k));
    // The west end: a second bench and a compressor, or the parts room's wall.
    if (room.minX < -6) {
      west(1.3, () => {
        k.solid("compressor", [-0.45, 0, 0], [0.45, 0.85, 0.5]);
        k.box("shiny", [-0.45, 0.1, 0.05], [0.45, 0.55, 0.45], RED);
        k.box("shiny", [-0.2, 0.55, 0.15], [0.2, 0.85, 0.4], "#3a3a36");
      });
      west(5.4, () => shelves(k, "shelves", 1.6, 0.45, 2.0, "#4a4a44", 4, (y, gap) => cartons(k, -0.75, 0.75, y, 0.42, gap)));
    }
    // The light down over the car on its lead, hooked to the bonnet.
    k.rod("cloth", [CAR.x + 0.4, HEIGHT, CAR.minZ + 0.5], [CAR.x + 0.5, 1.05, CAR.minZ + 0.25], 0.012, "#151515", 0.012, 5);
    k.place([CAR.x + 0.5, 1.0, CAR.minZ + 0.25], 0, () => k.cylinder("shiny", [0, 0, 0], 0.22, 0.07, "#3a3a32", 0.05));
    // Oil on the floor either side of the pit where the car's been standing, and more by the drums.
    for (const side of [-1, 1]) k.flat("mark", MARK.stain, [CAR.x + side * 0.72, 0.004, 3.0], 0.55, 3.4, 0.02 * side);
    k.flat("mark", MARK.puddle, [-1.9, 0.004, 1.6], 0.9, 0.7);
    k.flat("mark", MARK.drag, [-2.2, 0.004, 5.4], 1.2, 0.5, 1.2);
    pit(k, room);
    overhead(room, MARK.stain, CAR.x + 0.5, 3.4, 1.8);
    web(room, "maxX", "minZ");
  }

  if (rooms["sewing room"]) {
    // The parts room: racks floor to ceiling down both long walls, boxes with numbers on, and a covered thing in the corner.
    const room = rooms["sewing room"];
    const { k, west, east, north } = inside(room, kits);
    west(3.3, () => shelves(k, "racks", 4.2, 0.5, 2.3, "#47483f", 5, (y, gap) => cartons(k, -2.05, 2.05, y, 0.48, gap)));
    east(1.8, () => shelves(k, "racks", 2.6, 0.4, 2.3, "#47483f", 5, (y, gap) => cartons(k, -1.25, 1.25, y, 0.38, gap)));
    k.place([WORKSHOP.minX + 0.45, 0, 0.5], 0.3, () => coveredTall(k, 1.6, SHEET));
    // The workshop's oil drum, kept here when there's this room: past the end of the short racks, clear of the door.
    k.place([PARTS_EDGE - 0.35, 0, 3.6], 0, () => drum(k));
    north(-7.3, () => {
      k.solid("exhausts", [-0.4, 0, 0], [0.4, 1.9, 0.25]);
      for (let i = 0; i < 6; i++) k.rod("shiny", [-0.35 + i * 0.14, 0.05, 0.12], [-0.33 + i * 0.14, 1.85, 0.12], 0.06, "#4a4440");
    });
    k.flat("mark", MARK.drag, [-7.4, 0.004, 3.4], 1.2, 2.2, 0);
    overhead(room, MARK.mold, -7.3, 4, 1.2);
    web(room, "minX", "maxZ");
  }

  {
    // The back corridor: a bare runner of lino, a fire bucket, and the cases the deliveries came in.
    const room = rooms.passage;
    const { k, north } = inside(room, kits);
    k.place([4.0, 0, CORRIDOR.minZ + 0.25], 0, () => {
      k.solid("crates", [-0.55, 0, -0.22], [0.55, 0.8, 0.25]);
      for (let i = 0; i < 3; i++) k.box("wood", [-0.55, i * 0.27, -0.22], [0.55, i * 0.27 + 0.25, 0.25], shade("#6a5634", rand(0.8, 1.05)));
    });
    north(5.5, () => {
      k.solid("bucket", [-0.15, 0, 0], [0.15, 0.32, 0.3]);
      k.cylinder("shiny", [0, 0, 0.15], 0.3, 0.3, RED, 0.26);
      k.rod("shiny", [0, 1.2, 0.02], [0, 1.2, 0.08], 0.02, METAL);
    });
    k.flat("mark", MARK.drag, [3.6, 0.004, 6.0], 2.4, 0.8, 0);
    overhead(room, MARK.stain, 6.4, 6.0, 1.2);
    web(room, "maxX", "maxZ");
  }

  {
    // The office: the desk against the back wall, the safe, the filing cabinet, a chair under a sheet.
    const room = rooms.study;
    const { k, south, east } = inside(room, kits);
    rug(k, "worn", [5.4, 1.9], [7.4, 3.6]);
    k.place([OFFICE_DESK, 0, SHOP.maxZ - OFFICE_DESK_OUT], Math.PI, () => {
      table(k, "desk", 1.4, 0.7, 0.76, VENEER);
      k.place([0.3, 0.76, 0.0], -0.2, () => k.box("matte", [-0.15, 0, -0.1], [0.15, 0.06, 0.1], "#2c2a26"));
      for (let i = 0; i < 5; i++) k.flat("art", ART.papers[i % 2], [-0.4 + rand(-0.1, 0.1), 0.762 + i * 0.002, rand(-0.12, 0.08)], 0.21, 0.29, rand(-0.4, 0.4));
      k.place([0, 0, 0.75], Math.PI, () => chair(k, VENEER));
    });
    k.place([OFFICE_SHEET[0], 0, OFFICE_SHEET[2]], Math.PI * 0.15, () => coveredChair(k, 0.8, 0.8, SHEET));
    east(1.5, () => chest(k, "filing cabinet", 0.5, 0.6, 1.3, METAL, 1, 4, "shiny"));
    // The safe, in the corner under the plan (`traces.ts`).
    south(SAFE_X, () => {
      k.solid("safe", [-0.3, 0, 0], [0.3, 0.75, 0.5]);
      k.box("shiny", [-0.3, 0, 0], [0.3, 0.75, 0.5], "#2f3330");
      k.box("shiny", [-0.24, 0.08, 0.5], [0.24, 0.68, 0.52], "#383d39");
      k.cylinder("shiny", [0, 0.45, 0.52], 0.02, 0.12, "#8a8a80");
    });
    south(5.3, () => radiator(k, 0.6));
    east(2.0, () => framed(k, landscape(), 0, 1.6, 0.5, 0.36));
    k.flat("mark", MARK.stain, [6.0, 0.004, 1.4], 0.9, 0.6);
    overhead(room, MARK.stain, 6.6, 2.5, 1.4);
    web(room, "maxX", "maxZ");
  }

  {
    // The restroom, for customers: the key on a block of wood was on the counter. A toilet, a basin, a cracked mirror.
    const room = rooms.bathroom;
    const { k, north, east } = inside(room, kits);
    north(0.2, () => toilet(k));
    east(8.9, () => {
      basin(k);
      framed(k, ART.crackedMirror, 0, 1.55, 0.45, 0.6, "mirror", "#6a675c");
    });
    k.rod("shiny", [-0.98, 1.3, 9.6], [-0.9, 1.3, 9.6], 0.02, METAL);
    k.flat("mark", MARK.puddle, [0.2, 0.004, 8.2], 0.9, 0.7);
    overhead(room, MARK.mold, 0.2, 9.0, 1.2);
    web(room, "minX", "maxZ");
  }

  {
    // The stockroom: steel racks of what never sold, cases of oil, and a sack truck.
    const room = rooms["utility room"]!;
    const { k, east, west } = inside(room, kits);
    const long = room.maxX - room.minX;
    k.place([room.minX + long / 2 + 0.3, 0, BACK.maxZ], Math.PI, () => shelves(k, "racks", Math.min(long - 1.6, 4.4), 0.5, 2.2, "#4a4c48", 5, (y, gap) => cartons(k, -Math.min(long - 1.6, 4.4) / 2 + 0.05, Math.min(long - 1.6, 4.4) / 2 - 0.05, y, 0.48, gap)));
    east(8.4, () => shelves(k, "racks", 1.8, 0.45, 2.0, "#4a4c48", 4, (y, gap) => cartons(k, -0.85, 0.85, y, 0.42, gap)));
    west(8.6, () => {
      k.solid("cases", [-0.5, 0, 0], [0.5, 0.7, 0.5]);
      for (let i = 0; i < 3; i++) k.box("matte", [-0.5 + rand(-0.02, 0.02), i * 0.23, 0.02], [0.5, i * 0.23 + 0.22, 0.48], shade("#5a4a30", rand(0.8, 1.1)));
    });
    k.place([STOCK.minX + 0.4, 0, BACK.maxZ - 0.4], 0.2, () => coveredTall(k, 1.5, SHEET));
    k.flat("mark", MARK.drag, [room.minX + long / 2, 0.004, 8.0], 1.6, 0.9, 0.4);
    overhead(room, MARK.stain, room.minX + long / 2, 8.8, 1.4);
    web(room, "maxX", "maxZ");
  }

  if (rooms["dining room"]) {
    // The cold room: the walk-in behind the drinks cabinet, steel to the ceiling, its racks bare, a crate on the floor. It's been
    // off for years and is still the coldest room in the place.
    const room = rooms["dining room"];
    const { k, north, east, west } = inside(room, kits);
    north(6.6, () => shelves(k, "racks", 2.4, 0.5, 2.1, "#7a7e7e", 5, (y) => {
      for (let x = -1.1; x < 1.0; x += rand(0.3, 0.7)) if (Math.random() < 0.3) k.box("matte", [x, y, 0.05], [x + 0.36, y + 0.24, 0.45], shade("#5a4a34", rand(0.8, 1.1)));
    }, true));
    east(9.0, () => shelves(k, "racks", 2.4, 0.45, 2.1, "#7a7e7e", 5, () => {}, true));
    west(9.0, () => shelves(k, "racks", 2.4, 0.45, 2.1, "#7a7e7e", 5, (y) => {
      if (Math.random() < 0.5) k.cylinder("shiny", [rand(-0.9, 0.9), y, 0.2], 0.28, 0.08, "#2c4026", 0.03);
    }, true));
    // The rail under the ceiling the cases were hung from, and its hooks.
    k.rod("shiny", [room.minX + 0.6, HEIGHT - 0.25, 8.0], [room.maxX - 0.6, HEIGHT - 0.25, 8.0], 0.04, METAL);
    for (let x = room.minX + 0.9; x < room.maxX - 0.6; x += 0.7) k.rod("shiny", [x, HEIGHT - 0.25, 8.0], [x, HEIGHT - 0.55, 8.0], 0.012, METAL);
    k.flat("mark", MARK.puddle, [6.6, 0.004, 8.6], 1.2, 0.9);
    overhead(room, MARK.mold, 6.6, 8.8, 1.3);
    web(room, "maxX", "maxZ");
  }

  {
    // The living room: the owner's, a sofa under the front window, the piano, the sideboard with the music box on it.
    const room = rooms["living room"];
    const { k, west, south, east } = inside(room, kits);
    rug(k, "red", [9.3, 1.3], [11.8, 3.3]);
    south(10.6, () => sofa(k, "sofa", 2.0, 0.85, "#4f4436", 3));
    k.place([PIANO[0], 0, SHOP.maxZ], Math.PI, () => piano(k, "#241811"));
    west(1.75, () => {
      chest(k, "sideboard", 1.4, 0.45, 0.8, OAK, 3, 1);
      framed(k, portrait(), 0, 1.5, 0.36, 0.46);
    });
    k.place([10.6, 0, 2.3], 0, () => table(k, "table", 0.9, 0.5, 0.42, VENEER));
    k.place([12.15, 0, 0.45], Math.PI, () => coveredTall(k, 1.2, SHEET));
    east(1.7, () => framed(k, landscape(), 0, 1.6, 0.6, 0.45));
    k.flat("mark", MARK.drag, [10.2, 0.004, 3.4], 1.8, 1, -0.2);
    overhead(room, MARK.stain, 10.4, 2.4, 1.6);
    web(room, "minX", "maxZ");
  }

  {
    // The kitchen: the sink under the back window with its tap where the tap is (`stationSpots.ts`), the range, the fridge,
    // the table laid for nobody.
    const room = rooms.kitchen;
    const { k, north, west } = inside(room, kits);
    const paint = "#6a6a58";
    k.place([10.4, 0, BACK.maxZ], Math.PI, () => {
      k.solid("counter", [-1.1, 0, 0], [1.1, 0.9, 0.6]);
      k.box("shiny", [-1.12, 0.86, 0], [1.12, 0.9, 0.62], LAMINATE);
      carcass(k, "wood", [-1.1, 0.08, 0.02], [1.1, 0.86, 0.56], shade(paint, 0.85), [0.4]);
      for (let i = 0; i < 4; i++) {
        const x = -1.09 + i * 0.545;
        leaf(k, [x + 0.01, 0.1, 0.58], 0.52, 0.72, "low", "cupboard", (own) => {
          own.box("wood", [0, 0, -0.022], [0.52, 0.72, 0], paint);
          own.ball("shiny", [0.46, 0.62, 0.015], 0.03, METAL);
        }, { ajar: i === 1 ? 0.3 : 0 });
      }
      // The sink, under the tap at (11.0, 1.13, 10.37).
      k.box("shiny", [-0.95, 0.895, 0.1], [-0.25, 0.905, 0.52], "#85857e");
      k.box("matte", [-0.9, 0.9, 0.14], [-0.3, 0.907, 0.48], "#191a18");
      k.rod("shiny", [-0.6, 0.9, 0.125], [-0.6, 1.15, 0.125], 0.03, METAL);
      k.rod("shiny", [-0.6, 1.15, 0.125], [-0.6, 1.12, 0.305], 0.025, METAL);
    });
    west(8.4, () => range(k));
    west(9.9, () => {
      k.solid("fridge", [-0.35, 0, 0], [0.35, 1.7, 0.65]);
      carcass(k, "shiny", [-0.35, 0.04, 0.02], [0.35, 1.2, 0.6], "#9a9688", [0.42, 0.8], "#8f8c7f");
      carcass(k, "shiny", [-0.35, 1.2, 0.02], [0.35, 1.7, 0.6], "#9a9688", [], "#5f5e58");
      for (const [y, high, grip, name, lit] of [[0.06, 1.12, [0.72, 1.05], "fridge", [0.62, 1.04, 0.34, 0.56, -0.6]], [1.22, 0.46, [0.06, 0.24], "freezer", undefined]] as const) {
        leaf(k, [-0.34, y, 0.655], 0.68, high, "low", name, (own) => {
          own.box("shiny", [0, 0, -0.055], [0.68, high, 0], "#a29e90");
          own.rod("shiny", [0.62, grip[0], 0.03], [0.62, grip[1], 0.03], 0.02, METAL);
        }, { lit: lit && [...lit], by: -1.9 });
      }
    });
    k.place([10.6, 0, 7.75], 0, () => {
      table(k, "table", 1, 0.75, 0.74, "#6c5f4b", 0.04, "shiny");
      k.place([0, 0, -0.62], 0, () => chair(k, "#4a3a2a"));
      k.place([0, 0, 0.62], Math.PI, () => chair(k, "#4a3a2a"));
    });
    if (room.maxX > FLAT.split + 1) {
      // The lodger's room was never built here: a dresser and the boiler in the far end of a long kitchen.
      north(15.4, () => chest(k, "dresser", 1.3, 0.5, 0.9, OAK, 2, 3));
      k.place([room.maxX, 0, 6.0], -Math.PI / 2, () => {
        k.solid("boiler", [-0.4, 0, 0], [0.4, 1.8, 0.6]);
        k.box("shiny", [-0.4, 0, 0], [0.4, 1.8, 0.6], CREAM);
        k.rod("shiny", [0.2, 1.8, 0.3], [0.2, HEIGHT, 0.3], 0.12, STEEL);
      });
    }
    k.flat("mark", MARK.stain, [11.2, 0.004, 9.2], 0.8, 0.6);
    overhead(room, MARK.mold, 10.4, 9.6, 1.2);
    web(room, "minX", "maxZ");
  }

  {
    // The bedroom: the bed to the back wall, the wardrobe in the front corner, the rocking chair by the window (`movers.ts`).
    const room = rooms.bedroom;
    const { k, north, west } = inside(room, kits);
    rug(k, "worn", [13.6, 1.2], [15.8, 2.6]);
    k.place([BED_X, 0, SHOP.maxZ], Math.PI, () => bed(k, 1.4, 2, 0.5));
    k.place([16.0, 0, SHOP.maxZ], Math.PI, () => {
      chest(k, "nightstand", 0.45, 0.45, 0.6, DARK, 1, 2);
      k.lathe("shiny", [-0.1, 0.6, 0.15], [[0, 0.09], [0.012, 0.1], [0.05, 0.125], [0.12, 0.13], [0.17, 0.09], [0.2, 0.035], [0.225, 0.028]], "#9a8a6e", 18);
      room.standAt(k.toWorld([-0.1, 0.9, 0.15]));
    });
    west(0.95, () => {
      k.solid("wardrobe", [-0.575, 0, 0], [0.575, 2, 0.6]);
      k.box("wood", [-0.575, 0, 0], [0.575, 1.99, 0.56], DARK);
      k.box("wood", [-0.64, 1.97, -0.02], [0.64, 2, 0.655], shade(DARK, 1.25));
      k.box("matte", [-0.545, 0.1, 0.55], [0.545, 1.92, 0.565], "#080706");
      k.place([-0.555, 0, 0.57], 0, () => k.model("wardrobe door", { wood: OAK }));
      k.place([0.555, 0, 0.57], 0.18, () => k.model("wardrobe door", { wood: OAK }, true));
    });
    north(13.4, () => framed(k, ART.mirror, 0, 1.45, 0.5, 0.6, "mirror", DARK));
    k.flat("mark", MARK.drag, [14.4, 0.004, 1.8], 1.4, 0.8, 0.5);
    overhead(room, MARK.stain, 14.6, 2.6, 1.4);
    web(room, "maxX", "minZ");
  }

  if (rooms["spare room"]) {
    // The lodger's room, the mechanic who had it: an iron bed, his chair with a shirt over it, a calendar of girls gone yellow
    // turned to the wall.
    const room = rooms["spare room"];
    const { k, north, west } = inside(room, kits);
    k.place([SPARE_BED_X, 0, BACK.maxZ], Math.PI, () => ironBed(k, 0.95, 1.9));
    // Beside the bed, not in its corner post.
    k.place([16.15, 0, BACK.maxZ], Math.PI, () => chest(k, "nightstand", 0.4, 0.4, 0.6, OAK, 1, 2));
    west(6.3, () => {
      k.place([0, 0, 0.35], 0, () => chair(k, "#4a3a2a"));
      k.box("cloth", [-0.2, 0.75, 0.55], [0.2, 0.95, 0.62], "#5a6a78");
    });
    north(13.6, () => chest(k, "dresser", 1.0, 0.45, 0.85, OAK, 2, 3));
    k.flat("mark", MARK.drag, [14.6, 0.004, 7.2], 1.2, 0.7, 1.0);
    overhead(room, MARK.mold, 14.6, 8.0, 1.2);
    web(room, "maxX", "minZ");
  }
  void books;
  void clutter;
}

const TINS = ["#6a3a2a", "#2e4a5a", "#7a6a2a", "#3a5a3a", "#5a2a3a"];
const pickTin = () => TINS[Math.floor(Math.random() * TINS.length)];
