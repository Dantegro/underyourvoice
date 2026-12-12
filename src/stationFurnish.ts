import { BARRIER, type Room, type Rooms } from "./house";
import { basin, telephone, toilet } from "./furnish";
import { ironBed, piano, range } from "./fittings";
import { bed, books, carcass, chair, chest, clutter, coat, coveredChair, coveredTall, drawnDoor, framed, leaf, litter, radiator, shelves, sofa, table } from "./furniture";
import type { Kit, Vec } from "./kit";
import { rug } from "./rugs";
import { ART, MARK, shade } from "./textures";
import { shuffled } from "./vary";
import { STATION_BACK_DOOR } from "./stationOutside";
import { BACK, BED_X, BENCH_EAST, CAR, COUNTER, CORRIDOR, FLAT, FRONT_DOOR, OFFICE_DESK, OFFICE_DESK_OUT, OFFICE_SHEET, PHONE_PLACE, PARTS_EDGE, PIANO, PIT, SAFE_X, SHOP, SPARE_BED_X, STOCK, WORKSHOP } from "./stationSpots";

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
    // Some turned as they were shoved in, some pulled forward, one lying on its side, its flaps open: in a row square to the
    // shelf, all of a height, they were the same box copied.
    const color = shade("#7a6646", rand(0.7, 1.05));
    const deep = Math.min(depth, rand(0.25, depth)) - 0.04;
    const fits = room - 0.04;
    const roll = Math.random();
    if (roll < 0.62) {
      const high = Math.min(fits, rand(0.15, 0.32));
      k.place([x + w / 2, y, 0.04 + deep / 2 + rand(0, Math.max(0, depth - deep - 0.06))], rand(-0.14, 0.14), () => {
        k.box("matte", [-w / 2, 0, -deep / 2], [w / 2, high, deep / 2], color);
        // Its flaps, open, one of the four bent back over the side.
        if (Math.random() < 0.3 && high < fits - 0.08) for (const s of [-1, 1]) k.place([s * w / 2, high, 0], 0, () => k.box("matte", [0, 0, -deep / 2], [s * 0.004, 0.08, deep / 2], shade(color, 0.9)), 0, -s * 0.5);
      });
    } else if (roll < 0.74 && w > 0.28) {
      // On its side, the short way up.
      const high = Math.min(fits, 0.16);
      k.place([x + w / 2, y, 0.04 + deep / 2], rand(-0.3, 0.3), () => k.box("matte", [-w / 2, 0, -deep / 2], [w / 2, high, deep / 2], shade(color, 0.92)));
    }
    x += w + rand(0.01, 0.08);
  }
}

/**
 * A car over the pit, waiting for a part that never came: a big saloon of the fifties, its bonnet to the roller door, one front
 * wheel off and the hub on a stand. Local z runs from its nose.
 * Its body is lofted through sections along it, as a panel beater's bucks are, so that it has shoulders, wings that rise to the
 * headlamps, arches round the wheels and small fins at the tail: in boxes and rods it read as a crate on another from the door.
 */
function car(k: Kit) {
  const { wide } = CAR;
  const long = CAR.maxZ - CAR.minZ;
  const w = wide / 2;
  const PAINT = "#7d3b31";
  // The roof a shade darker than the body, as two-tone was done.
  const ROOF = "#5a2a23";
  const CHROME = "#9a9c98";
  const GLASS = "#1e272b";
  const INSIDE = "#17130f";
  const SEAM = "#2c1510";
  // What's in the way is the body, from the sills up, either side of the pit (`PIT`): over it nothing is, since whoever's down
  // there walks under it, and the pit's own rims keep anybody up on the floor from walking in.
  const gap = (PIT.maxX - PIT.minX) / 2;
  for (const [a, b] of [[-w, -gap], [gap, w]]) {
    k.solid("car", [a, 0.36, 0], [b, 0.98, long]);
    k.solid("car", [Math.max(a, -w + 0.16), 0.98, 1.45], [Math.min(b, w - 0.16), 1.42, long - 1.35]);
  }
  // Its underside, seen from the pit: the floor pan, the sump, the gearbox, the prop shaft back to the axle, the exhaust, the springs.
  const UNDER = "#1c1b19";
  k.box("matte", [-w + 0.05, 0.4, 0.2], [w - 0.05, 0.42, long - 0.15], UNDER);
  k.box("matte", [-0.22, 0.24, 0.55], [0.22, 0.4, 1.15], "#262420");
  k.box("matte", [-0.16, 0.26, 1.15], [0.16, 0.4, 1.7], "#2a2824");
  k.rod("matte", [0, 0.3, 1.7], [0, 0.3, long - 1.0], 0.07, "#2a2a26");
  k.place([0, 0.3, long - 1.0], 0, () => k.rod("matte", [-w + 0.15, 0, 0], [w - 0.15, 0, 0], 0.1, "#242420"));
  k.rod("matte", [0.3, 0.28, 0.9], [0.3, 0.28, long - 0.2], 0.05, "#3a2c22");
  k.place([0.3, 0.27, 2.6], 0, () => k.rod("matte", [0, 0, -0.35], [0, 0, 0.35], 0.16, "#352a20"));
  for (const x of [-w + 0.22, w - 0.22]) k.box("matte", [x - 0.03, 0.3, long - 1.6], [x + 0.03, 0.36, long - 0.4], "#222");

  // Where everything is along it: the nose and tail panels, the wheels, the foot of the screen and of the back light.
  const NOSE = 0.12;
  const TAIL = long - 0.1;
  const WHEELS = [0.85, long - 0.85];
  const HUB = 0.33;
  const ARCH = 0.41;
  const SILL = 0.4;
  const FROM = 1.55;
  const TO = 3.0;
  const LAMP_X = w - 0.17;
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  /** Half its width, rounded off at the ends seen from above. */
  const halfWide = (z: number) => {
    const end = Math.max(0, 1 - Math.min(z - NOSE, TAIL - z) / 0.4);
    return w * (1 - 0.05 * end * end);
  };
  /** The height of its top down the middle: low at the nose, the bonnet rising to the screen, the boot falling to the tail. */
  const deck = (z: number) => 0.74 + 0.14 * smooth(NOSE, FROM - 0.05, z) - 0.06 * smooth(TO + 0.1, TAIL, z);
  /** The front wings rising to the headlamps over a lower bonnet, and the fins at the back. */
  const wing = (z: number) => 0.12 * (1 - smooth(NOSE + 0.2, FROM - 0.15, z));
  const fin = (z: number) => 0.07 * smooth(TO + 0.25, TAIL, z);
  const ROUND = 0.05;
  /** Where its skin comes down to: the sill, or the arch over a wheel. */
  const bottom = (z: number) => WHEELS.reduce((y, c) => (Math.abs(z - c) < ARCH ? Math.max(y, HUB + Math.sqrt(ARCH * ARCH - (z - c) ** 2)) : y), SILL);
  /** How far out its side is at a height: fullest at the waist, tucked in under, as the panels were rolled. */
  const sideX = (z: number, y: number) => halfWide(z) * (0.95 + 0.05 * Math.sin(Math.max(0, Math.min(1, (y - 0.38) / 0.5)) * Math.PI));
  const shoulderX = (z: number) => sideX(z, deck(z) - ROUND);
  const top = (z: number, x: number) => {
    const u = 1 - Math.min(1, Math.abs(x) / shoulderX(z));
    const lamp = Math.exp(-(((Math.abs(x) - LAMP_X) / 0.13) ** 2));
    const ridge = Math.exp(-(((Math.abs(x) - (w - 0.12)) / 0.06) ** 2));
    return deck(z) - ROUND + ROUND * Math.sqrt(1 - (1 - u) ** 2) + 0.015 * u * u + wing(z) * lamp + fin(z) * ridge;
  };
  /** Up its right side, from the foot of the skin to the shoulder, as [x, y]. */
  const side = (z: number) => {
    const b = bottom(z);
    const xs = shoulderX(z);
    const ys = top(z, xs);
    return Array.from({ length: 7 }, (_, i): [number, number] => {
      const y = b + ((ys - b) * i) / 6;
      return [i === 6 ? xs : sideX(z, y), y];
    });
  };
  const U = [0.05, 0.12, 0.2, 0.3, 0.42, 0.55, 0.7, 0.85, 1];
  /** Across its top from the right shoulder, as far in as `to` (1 is the middle). */
  const over = (z: number, to = 1) => (to === 1 ? U : [0.25, 0.5, 0.75, 1].map((f) => f * to)).map((u): [number, number] => {
    const x = shoulderX(z) * (1 - u);
    return [x, top(z, x)];
  });
  /** All the way round, right to left over the top: the way `surface` wants its points to face out. */
  const section = (z: number) => {
    const right = [...side(z), ...over(z)];
    const left = right.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y]);
    return [...right, ...left];
  };
  const loft = (from: number, to: number, shape: (z: number) => [number, number][], color: string, finish: "shiny" | "matte" = "shiny") => {
    const count = Math.max(2, Math.ceil((to - from) / 0.04) + 1);
    const rows = Array.from({ length: count }, (_, i) => {
      const z = from + ((to - from) * i) / (count - 1);
      return shape(z).map(([x, y]): Vec => [x, y, z]);
    });
    k.surface(finish, rows, color);
  };
  const cap = (z: number, color = PAINT) => k.place([0, 0, z], 0, () => k.polygon("shiny", section(z), color));
  // The bonnet and wings, the boot, and between them only its sides: the cabin is open over the top, under the glass.
  loft(NOSE, FROM, section, PAINT);
  loft(TO, TAIL, section, PAINT);
  const inner = 0.72;
  const strip = (z: number) => [...side(z), ...over(z, 1 - inner / shoulderX(z))];
  loft(FROM, TO, strip, PAINT);
  loft(FROM, TO, (z) => strip(z).reverse().map(([x, y]): [number, number] => [-x, y]), PAINT);
  for (const z of [NOSE, FROM, TO, TAIL]) cap(z);

  // The glasshouse on top: the screen raked back, the back light raked forward, the side glass leaning in to the roof.
  const yBase = top(2.2, 0.74) - 0.012;
  const yTop = 1.3;
  const CROWN = 1.385;
  const up = (y: number) => (y - yBase) / (yTop - yBase);
  const zA = (y: number) => FROM + up(y) * 0.43;
  const zB = (y: number) => TO - up(y) * 0.42;
  const gx = (y: number) => 0.74 - up(y) * 0.1;
  const zAt = (y: number, t: number) => zA(y) + t * (zB(y) - zA(y));
  const glassSide = [yBase, (yBase + yTop) / 2, yTop].map((y): [number, number] => [gx(y), y]);
  const roofLine = [0, 0.1, 0.25, 0.45, 0.7, 1].map((u): [number, number] => [gx(yTop) * (1 - u), yTop + (CROWN - yTop) * Math.sqrt(1 - (1 - u) ** 2)]);
  const roofAll = [...roofLine, ...roofLine.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  /** A band of it from t0 to t1 along the cabin (0 the screen, 1 the back light), drawn outside and, dark, from inside. */
  const band = (points: [number, number][], t0: number, t1: number, color: string, lined = true) => {
    const rows = [t0, t1].map((t) => points.map(([x, y]): Vec => [x, y, zAt(y, t)]));
    k.surface("shiny", rows, color);
    if (lined) k.surface("matte", rows.map((row) => row.slice().reverse()), INSIDE);
  };
  const right = glassSide;
  const left = glassSide.slice().reverse().map(([x, y]): [number, number] => [-x, y]);
  // Pillars and glass along each side: a thin post at the screen, one between the doors, a broad one at the back. The driver's
  // window on the open side is wound down (`garageCar.ts`), the top of its glass just showing out of the door.
  const panes: [number, number, boolean][] = [[0, 0.04, false], [0.04, 0.47, true], [0.47, 0.52, false], [0.52, 0.8, true], [0.8, 1, false]];
  for (const [points, isOpenSide] of [[right, true], [left, false]] as const) {
    for (const [t0, t1, isGlass] of panes) {
      if (isGlass && isOpenSide && t0 === 0.04) {
        band(points.map(([x, y]): [number, number] => [x, y]).slice(0, 1).concat([[gx(yBase + 0.035), yBase + 0.035]]), t0 + 0.01, t1 - 0.01, GLASS, false);
        continue;
      }
      band(points, t0, t1, isGlass ? GLASS : ROOF);
    }
  }
  band(roofAll, 0, 1, ROOF);
  // The screen and the back light, each flat, and the ends of the roof over them.
  const pane = (z0: number, rake: number, color: string, points: [number, number][]) => {
    const pitch = Math.atan2(rake, yTop - yBase);
    k.place([0, yBase, z0], 0, () => k.polygon("shiny", points.map(([x, y]): [number, number] => [x, (y - yBase) / Math.cos(pitch)]), color), pitch);
  };
  const glassOutline: [number, number][] = [...right, ...left];
    pane(zA(yBase), 0.43, GLASS, glassOutline);
  pane(zA(yBase), 0.43, ROOF, roofAll);
  pane(zB(yBase), -0.42, GLASS, glassOutline);
  pane(zB(yBase), -0.42, ROOF, roofAll);
  // Chrome round the screen and the back light, along the foot of the side glass, and the gutter over the doors.
  for (const t of [0, 1]) {
    const at = (x: number, y: number): Vec => [x, y, zAt(y, t)];
    const ring = [at(gx(yBase), yBase), at(gx(yTop), yTop), at(-gx(yTop), yTop), at(-gx(yBase), yBase)];
    for (let i = 0; i < 4; i++) k.rod("shiny", ring[i], ring[(i + 1) % 4], 0.022, CHROME, 0.022, 6);
  }
  for (const s of [-1, 1]) {
    k.rod("shiny", [s * (gx(yBase) + 0.006), yBase + 0.012, zA(yBase)], [s * (gx(yBase) + 0.006), yBase + 0.012, zB(yBase)], 0.016, CHROME, 0.016, 6);
    k.rod("shiny", [s * (gx(yTop) + 0.008), yTop + 0.004, zA(yTop)], [s * (gx(yTop) + 0.008), yTop + 0.004, zB(yTop)], 0.022, ROOF, 0.022, 6);
    // The wipers, parked at the foot of the screen.
    k.rod("matte", [s * 0.05, yBase + 0.03, zA(yBase + 0.03) - 0.012], [s * 0.45, yBase + 0.05, zA(yBase + 0.05) - 0.012], 0.012, "#111", 0.012, 5);
  }

  // Inside, seen through the open window: the door linings, the dash and its wheel, the bench seats, a mirror.
  for (const s of [-1, 1]) k.box("matte", [s > 0 ? 0.69 : -0.75, 0.42, FROM + 0.02], [s > 0 ? 0.75 : -0.69, yBase - 0.005, TO - 0.02], INSIDE);
  k.box("matte", [-0.69, 0.7, zA(0.86) + 0.02], [0.69, 0.86, zA(0.86) + 0.24], "#221d17");
  k.box("matte", [-0.69, 0.42, FROM + 0.02], [0.69, 0.7, FROM + 0.3], "#120f0c");
  k.place([0.36, 0.97, 1.92], 0, () => {
    k.lathe("shiny", [0, -0.012, 0], [[0, 0.38], [0.012, 0.405], [0.024, 0.38]], "#2a2622", 24);
    for (const a of [0, 2.1, -2.1]) k.rod("shiny", [0, 0, 0], [Math.sin(a) * 0.19, 0, Math.cos(a) * 0.19], 0.018, "#3a3530", 0.018, 5);
    k.rod("shiny", [0, -0.02, 0], [0, -0.32, 0], 0.04, "#2a2622", 0.04, 8);
  }, 1.05);
  for (const [z0, z1, y, back] of [[2.02, 2.5, 0.7, 0.52], [2.62, 2.84, 0.66, 0.22]]) {
    k.box("cloth", [-0.68, 0.42, z0], [0.68, y, z1], "#3b2c22");
    k.place([0, y - 0.02, z1], 0, () => k.box("cloth", [-0.68, 0, -0.12], [0.68, back, 0], "#36281f"), back > 0.3 ? 0.18 : 0);
  }
  k.box("shiny", [-0.09, yTop - 0.09, zA(yTop - 0.06) + 0.04], [0.09, yTop - 0.03, zA(yTop - 0.06) + 0.06], "#3a3d3c");

  // The nose: a grille between the headlamps, sidelights under them, a bumper with overriders wrapping round the corners.
  k.box("matte", [-0.44, 0.46, NOSE - 0.008], [0.44, 0.66, NOSE + 0.01], "#111211");
  for (const y of [0.49, 0.535, 0.58, 0.625]) k.rod("shiny", [-0.42, y, NOSE - 0.016], [0.42, y, NOSE - 0.016], 0.016, CHROME, 0.016, 6);
  k.rod("shiny", [0, 0.46, NOSE - 0.02], [0, 0.66, NOSE - 0.02], 0.02, CHROME, 0.02, 6);
  const grille: Vec[] = [[-0.45, 0.45, NOSE - 0.012], [0.45, 0.45, NOSE - 0.012], [0.45, 0.67, NOSE - 0.012], [-0.45, 0.67, NOSE - 0.012]];
  for (let i = 0; i < 4; i++) k.rod("shiny", grille[i], grille[(i + 1) % 4], 0.024, CHROME, 0.024, 6);
  for (const s of [-1, 1]) {
    const x = s * LAMP_X;
    // The glass a few millimetres behind where `GarageCar` lights it, and the chrome hood round it standing out past both.
    k.rod("shiny", [x, 0.7, NOSE + 0.01], [x, 0.7, 0.108], 0.18, "#c8c2ae", 0.18, 20);
    k.place([x, 0.7, 0.116], 0, () => k.lathe("shiny", [0, 0, 0], [[0, 0.215], [0.012, 0.222], [0.02, 0.2], [0.023, 0.176]], CHROME, 24), -Math.PI / 2);
    k.rod("shiny", [x, 0.55, NOSE + 0.005], [x, 0.55, NOSE - 0.012], 0.07, "#8a6a30", 0.07, 12);
    k.rod("shiny", [x * 0.4, 0.36, 0.06], [x * 0.4, 0.57, 0.06], 0.07, CHROME, 0.07, 10);
    k.ball("shiny", [x * 0.4, 0.57, 0.06], 0.075, CHROME);
    for (const z of [0.065, long - 0.065]) {
      const back = z < 1 ? 0.27 : long - 0.27;
      k.rod("shiny", [s * 0.78, 0.44, z], [s * 0.85, 0.44, back], 0.11, CHROME, 0.1, 12);
      k.ball("shiny", [s * 0.78, 0.44, z], 0.118, CHROME);
    }
    // The tail lamps up the backs of the fins, and the chrome round them.
    k.box("shiny", [x - 0.06, 0.6, TAIL - 0.01], [x + 0.06, 0.82, TAIL + 0.004], CHROME);
    k.ball("shiny", [x, 0.71, TAIL + 0.006], [0.09, 0.19, 0.03], "#5a1410");
  }
  for (const z of [0.065, long - 0.065]) k.rod("shiny", [-0.78, 0.44, z], [0.78, 0.44, z], 0.12, CHROME, 0.12, 14);
  k.box("matte", [-0.17, 0.5, TAIL - 0.004], [0.17, 0.6, TAIL + 0.008], "#a39b7c");
  // The strip of chrome down the middle of the bonnet, and the mascot on the end of it.
  for (let z = 0.2; z < FROM - 0.12; z += 0.1) k.rod("shiny", [0, top(z, 0) + 0.004, z], [0, top(Math.min(FROM - 0.12, z + 0.1), 0) + 0.004, Math.min(FROM - 0.12, z + 0.1)], 0.02, CHROME, 0.02, 6);
  k.ball("shiny", [0, top(0.2, 0) + 0.03, 0.2], [0.04, 0.05, 0.12], CHROME);

  // Down each side: the chrome at the waist, stopping at the arches, the seams of the doors, their handles.
  for (const s of [-1, 1]) {
    for (let z = 0.3; z < TAIL - 0.2; z += 0.1) {
      const to = Math.min(TAIL - 0.2, z + 0.1);
      if (bottom(z) > 0.6 || bottom(to) > 0.6) continue;
      k.rod("shiny", [s * (sideX(z, 0.62) + 0.004), 0.62, z], [s * (sideX(to, 0.62) + 0.004), 0.62, to], 0.014, CHROME, 0.014, 6);
    }
    for (const z of [FROM + 0.05, zAt(yBase, 0.495), TO + 0.1]) {
      const points = side(z);
      for (let i = 0; i < points.length - 1; i++) k.rod("matte", [s * (points[i][0] + 0.003), points[i][1], z], [s * (points[i + 1][0] + 0.003), points[i + 1][1], z], 0.007, SEAM, 0.007, 4);
    }
    for (const z of [zAt(yBase, 0.43), TO + 0.02]) k.box("shiny", [s > 0 ? sideX(z, 0.8) - 0.004 : -sideX(z, 0.8) - 0.014, 0.79, z - 0.07], [s > 0 ? sideX(z, 0.8) + 0.014 : -sideX(z, 0.8) + 0.004, 0.81, z + 0.02], CHROME);
  }
  // The oil run down the wing from under the bonnet.
  k.place([sideX(1.45, 0.62) + 0.006, 0.6, 1.45], Math.PI / 2, () => k.picture("mark", MARK.stain, [0, 0, 0], 0.4, 0.3));

  // Wheels under the arches with whitewalls and painted rims, the wells dark over them, and the off front one gone, its hub
  // on a stand.
  const wheel = () => {
    k.rod("matte", [-0.11, 0, 0], [0.11, 0, 0], 0.66, "#151515", 0.66, 24);
    k.rod("matte", [0.105, 0, 0], [0.113, 0, 0], 0.5, "#7e7a6e", 0.5, 24);
    k.rod("shiny", [0.108, 0, 0], [0.116, 0, 0], 0.36, PAINT, 0.36, 20);
    k.place([0.116, 0, 0], 0, () => k.lathe("shiny", [0, 0, 0], [[0, 0.27], [0.012, 0.26], [0.028, 0.21], [0.042, 0.1], [0.048, 0.001]], CHROME, 20), 0, -Math.PI / 2);
  };
  for (const s of [-1, 1]) for (const z of WHEELS) k.box("matte", [s > 0 ? w - 0.3 : -w + 0.03, 0.36, z - 0.42], [s > 0 ? w - 0.03 : -w + 0.3, 0.77, z + 0.42], "#0b0b0b");
  for (const [x, z] of [[-w + 0.11, WHEELS[0]], [-w + 0.11, WHEELS[1]], [w - 0.11, WHEELS[1]]]) k.place([x, HUB, z], x > 0 ? 0 : Math.PI, wheel);
  k.place([w - 0.12, HUB, WHEELS[0]], 0, () => {
    k.rod("shiny", [-0.05, 0, 0], [0.05, 0, 0], 0.26, "#4a4a44", 0.26, 16);
    k.rod("shiny", [0.05, 0, 0], [0.08, 0, 0], 0.12, "#5a5a54", 0.12, 10);
    for (let i = 0; i < 5; i++) k.rod("shiny", [0.05, Math.sin(i * 1.257) * 0.08, Math.cos(i * 1.257) * 0.08], [0.09, Math.sin(i * 1.257) * 0.08, Math.cos(i * 1.257) * 0.08], 0.014, "#8a8a80", 0.014, 5);
    k.solid("stand", [-0.12, -HUB, -0.12], [0.12, 0.0, 0.12]);
    k.box("shiny", [-0.1, -HUB, -0.1], [0.1, -0.13, 0.1], "#7a3020");
  });
  // The wheel that came off, leaning on the car's flank just behind the bare hub, out of the way past its nose.
  k.place([w + 0.15, HUB, 1.33], 0, wheel, 0, -0.15);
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
    // Over the door, the exit sign that needs no power, its letters still faintly green in the dark (`Kit.glow`).
    k.place([(FRONT_DOOR.from + FRONT_DOOR.to) / 2, 0, room.minZ], 0, () => {
      k.box("shiny", [-0.22, 2.3, 0], [0.22, 2.48, 0.05], "#d8d6c8");
      k.box("matte", [-0.2, 2.315, 0.05], [0.2, 2.465, 0.052], "#141814");
      k.glow((g) => g.place([0, 2.35, 0.052], 0, () => g.lettering("matte", "EXIT", 0, 0, 0.08, 0.002, "#1c6a30", 0.014)));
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
    // A creeper half under the car on the side away from the pit's steps, as it was rolled out of the way. Low enough to walk
    // over, so it has no solid.
    k.place([CAR.x - CAR.wide / 2 - 0.08, 0, 3.05], 0.06, () => {
      k.box("wood", [-0.22, 0.07, -0.46], [0.22, 0.1, 0.46], "#3a2a1c");
      k.box("cloth", [-0.17, 0.1, 0.18], [0.17, 0.13, 0.42], "#2a2622");
      for (const x of [-0.22, 0.2]) k.box("shiny", [x, 0.06, -0.46], [x + 0.02, 0.1, 0.46], RED);
      for (const x of [-0.17, 0.17]) for (const z of [-0.38, 0.38]) k.ball("shiny", [x, 0.035, z], 0.035, "#1a1a1a");
    });
    // Joists across under the roof, bare, as nobody finishes a workshop's ceiling: the roof's slab was the house's plaster.
    for (let x = room.minX + 0.45; x < room.maxX - 0.2; x += 0.6) k.box("wood", [x - 0.025, HEIGHT - 0.16, room.minZ + 0.002], [x + 0.025, HEIGHT - 0.001, room.maxZ - 0.002], shade("#4a3c2c", rand(0.85, 1.1)));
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
      // The chair pushed back against the wall at its end, square, so that it's off the way between the office's two doors:
      // pulled out from the desk, it stood on it.
      k.place([0.98, 0, 0.02], Math.PI / 2, () => chair(k, VENEER));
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
    // The cold room: the walk-in behind the drinks cabinet, its racks bare, a crate on the floor. It's been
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
    // The water heater on the wall by the door, its pilot still burning blue behind the little window (`Kit.glow`): the gas
    // was never cut off.
    west(7.2, () => {
      k.solid("geyser", [-0.2, 1.3, 0], [0.2, 2.0, 0.28]);
      k.box("shiny", [-0.2, 1.35, 0], [0.2, 1.95, 0.26], "#b4b0a0");
      k.box("shiny", [-0.19, 1.95, 0.01], [0.19, 1.99, 0.25], "#8a8678");
      k.box("matte", [-0.05, 1.47, 0.26], [0.05, 1.55, 0.264], "#0a0a0c");
      k.glow((g) => g.ball("matte", [0, 1.495, 0.262], [0.012, 0.02, 0.002], "#2a4aa0"));
      k.cylinder("shiny", [0.1, 1.42, 0.26], 0.025, 0.035, "#2a2a28");
      k.rod("shiny", [-0.12, 1.35, 0.12], [-0.12, 0.9, 0.12], 0.025, "#7a5a32");
      k.rod("shiny", [0.12, 1.35, 0.12], [0.12, 1.0, 0.12], 0.03, METAL);
      k.rod("shiny", [0, 1.99, 0.13], [0, HEIGHT, 0.13], 0.11, METAL);
      k.picture("mark", MARK.soot, [0, 2.2, 0.002], 0.35, 0.5);
    });
    // The back door, bolted and chained from in here (`stationOutside.ts`).
    k.place([STATION_BACK_DOOR, 0, room.maxZ], Math.PI, () => drawnDoor(k, 0.75, "#5a5c50", "#3a3830", "bolts", true, -1));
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
