import type { DoorSpec, Outline, Room, Shell, WindowSpec } from "./house";
import { BARRIER } from "./house";
import type { Kit } from "./kit";
import { flatRoof, highway } from "./motelOutside";
import { CANOPY, PUMPS, SHOP, WORKSHOP } from "./stationSpots";
import { MARK, shade } from "./textures";

const THICK = 0.2;
/** As `house.ts`. */
const HEIGHT = 2.7;
const GROUND = -0.15;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const RED = "#6e2a22";
const CREAM = "#a89f84";
const STEEL = "#3a3d40";
const CONCRETE = "#4a4842";

/** The workshop's roller door, down and padlocked, from the outside: slats, a bottom rail, the lock at the foot. */
function rollerDoor(k: Kit, from: number, to: number) {
  const z = -THICK - 0.02;
  k.box("shiny", [from - 0.08, GROUND, z - 0.02], [from, HEIGHT - 0.25, z + 0.02], STEEL);
  k.box("shiny", [to, GROUND, z - 0.02], [to + 0.08, HEIGHT - 0.25, z + 0.02], STEEL);
  k.box("shiny", [from - 0.1, HEIGHT - 0.35, z - 0.12], [to + 0.1, HEIGHT - 0.05, z + 0.02], shade(STEEL, 0.9));
  for (let y = GROUND + 0.06; y < HEIGHT - 0.35; y += 0.09) k.box("shiny", [from, y, z - 0.015], [to, y + 0.075, z], shade("#5c5e5a", rand(0.85, 1.05)));
  k.box("shiny", [from, GROUND, z - 0.04], [to, GROUND + 0.08, z], "#2a2c2c");
  k.box("shiny", [(from + to) / 2 - 0.05, GROUND + 0.02, z - 0.08], [(from + to) / 2 + 0.05, GROUND + 0.14, z - 0.04], "#6a6040");
  // Rust coming up from the bottom, where the rain stood against it, and the tally somebody left.
  k.picture("mark", MARK.scratches, [(from + to) / 2, 0.9, z - 0.017], to - from - 0.4, 1.2);
}

/** A pump on the island: the case, its dial faces both ways, the hose hung up or not, the globe on top long broken. */
function pump(k: Kit, nozzleDown: boolean) {
  k.solid("pump", [-0.28, 0, -0.22], [0.28, 1.75, 0.22]);
  k.box("shiny", [-0.27, 0, -0.21], [0.27, 1.55, 0.21], RED);
  k.box("shiny", [-0.25, 0.05, -0.215], [0.25, 0.35, 0.215], shade(RED, 0.75));
  for (const side of [-1, 1]) {
    // The faces, gallons over money, and the little window of the counter.
    k.box("matte", [-0.2, 0.95, side * 0.212], [0.2, 1.45, side * 0.216], CREAM);
    for (const y of [1.08, 1.28]) k.box("matte", [-0.15, y, side * 0.218], [0.15, y + 0.1, side * 0.22], "#1a1814");
  }
  k.box("shiny", [-0.24, 1.55, -0.18], [0.24, 1.62, 0.18], shade(RED, 0.8));
  k.ball("shiny", [0, 1.75, 0], [0.32, 0.26, 0.14], "#7a7462");
  k.box("matte", [-0.12, 1.62, -0.03], [0.12, 1.68, 0.03], "#2a2826");
  // The holster on the side, and the hose looped down out of it.
  k.box("shiny", [0.27, 0.9, -0.06], [0.33, 1.1, 0.06], "#2a2a28");
  if (nozzleDown) {
    // On the concrete, its hose stretched out to it from the pump: nobody put it back.
    k.rod("cloth", [0.3, 0.9, 0], [0.55, 0.2, 0.3], 0.035, "#121212");
    k.rod("cloth", [0.55, 0.2, 0.3], [1.1, 0.02, 0.5], 0.035, "#121212");
    k.place([1.25, 0.03, 0.55], 0.6, () => {
      k.box("shiny", [-0.15, 0, -0.04], [0.1, 0.06, 0.04], "#3a3a36");
      k.rod("shiny", [0.1, 0.03, 0], [0.3, 0.02, 0], 0.025, "#6a6a62");
    });
  } else {
    k.rod("cloth", [0.3, 0.92, 0], [0.38, 0.3, 0.05], 0.035, "#121212");
    k.rod("cloth", [0.38, 0.3, 0.05], [0.33, 0.9, 0.08], 0.035, "#121212");
    k.box("shiny", [0.31, 0.95, -0.04], [0.37, 1.15, 0.04], "#3a3a36");
  }
}

/**
 * What's outside the garage: its roof, the roller door, the forecourt with the canopy and the pumps on their island, the
 * sign by the road with no prices left on it, and the highway the motel has, from the same county.
 */
export function buildStationOutside(shell: Shell, fence: Kit, outline: Outline, windows: WindowSpec[], frontDoor: DoorSpec, workshop: Room) {
  const { outdoors: k, visibleBox, porch } = shell;
  flatRoof(k, outline);
  rollerDoor(k, workshop.minX + 0.35, workshop.maxX - 0.35);
  // The fascia over the shop and the workshop, the company's red, and where its letters were screwed on, paler and the holes.
  const fasciaFrom = WORKSHOP.minX - THICK;
  // In front of the roof's edge (`flatRoof`, a quarter past the wall), and as deep as it.
  const face = -THICK - 0.25 - 0.05;
  k.box("wood", [fasciaFrom, HEIGHT - 0.02, face], [SHOP.maxX + 3.9, HEIGHT + 0.6, face + 0.03], RED);
  k.box("wood", [fasciaFrom, HEIGHT + 0.52, face - 0.01], [SHOP.maxX + 3.9, HEIGHT + 0.6, face], CREAM);
  for (let x = SHOP.minX + 0.6; x < SHOP.maxX + 0.4; x += 0.42) k.box("matte", [x, HEIGHT + 0.12, face - 0.004], [x + 0.3, HEIGHT + 0.44, face], shade(RED, 1.3));
  k.picture("mark", MARK.scratches, [SHOP.minX + 2.6, HEIGHT + 0.28, face - 0.006], 4.4, 0.45);
  // A step up to the shop's door, the width of its front.
  visibleBox("porch", [SHOP.minX - 0.1, -THICK, -0.9], [SHOP.maxX + 0.1, -0.06, -THICK / 2 - 0.004], porch, []);

  // The forecourt: concrete in slabs, the joints between them, oil where the cars stood at the pumps.
  const [west, east] = [WORKSHOP.minX - 3, 19];
  fence.box("matte", [west, GROUND, -9], [east, GROUND + 0.012, -THICK - 0.05], CONCRETE);
  for (let x = west + 3; x < east; x += 3.5) fence.box("matte", [x, GROUND + 0.012, -9], [x + 0.04, GROUND + 0.014, -0.3], shade(CONCRETE, 0.7));
  for (let z = -8; z < -0.5; z += 3) fence.box("matte", [west, GROUND + 0.012, z], [east, GROUND + 0.014, z + 0.04], shade(CONCRETE, 0.7));
  for (let i = 0; i < 16; i++) fence.flat("mark", MARK.crack, [rand(west + 1, east - 1), GROUND + 0.015, rand(-8.6, -1)], rand(1, 2.6), rand(1, 2.6), rand(0, 6));
  for (const x of [PUMPS.xs[0] - 1.1, PUMPS.xs[1] + 1.1, PUMPS.xs[0] + 1.3]) fence.flat("mark", MARK.stain, [x, GROUND + 0.016, PUMPS.z + rand(-1.4, 1.4)], rand(1, 1.8), rand(1.2, 2.2), rand(0, 6));

  // The island, a kerb round it, and the two pumps, one with its nozzle down on the concrete.
  const island = { minX: PUMPS.xs[0] - 1.2, maxX: PUMPS.xs[1] + 1.2 };
  fence.solid(BARRIER, [island.minX, GROUND, PUMPS.z - 0.4], [island.maxX, GROUND + 0.9, PUMPS.z + 0.4]);
  fence.box("matte", [island.minX, GROUND, PUMPS.z - 0.4], [island.maxX, GROUND + 0.16, PUMPS.z + 0.4], "#5a5850");
  fence.box("matte", [island.minX, GROUND + 0.16, PUMPS.z - 0.42], [island.maxX, GROUND + 0.19, PUMPS.z - 0.4], "#7a7458");
  PUMPS.xs.forEach((x, i) => fence.place([x, GROUND + 0.16, PUMPS.z], 0, () => pump(fence, i === 1)));
  // A bin at one end, an oil rack at the other with three tins left in it.
  fence.place([island.minX + 0.35, GROUND + 0.16, PUMPS.z], 0, () => {
    fence.solid("bin", [-0.2, 0, -0.2], [0.2, 0.7, 0.2]);
    fence.cylinder("shiny", [0, 0, 0], 0.7, 0.38, "#3a4038");
  });
  fence.place([island.maxX - 0.4, GROUND + 0.16, PUMPS.z], 0, () => {
    fence.solid("rack", [-0.25, 0, -0.2], [0.25, 1.1, 0.2]);
    // Angle iron at the corners, the shelves bolted between them.
    for (const x of [-0.25, 0.22]) for (const z of [-0.2, 0.17]) fence.box("shiny", [x, 0, z], [x + 0.03, 1.1, z + 0.03], shade(STEEL, 0.8));
    for (const y of [0.3, 0.7, 1.05]) fence.box("shiny", [-0.22, y, -0.2], [0.22, y + 0.02, 0.2], STEEL);
    for (let i = 0; i < 3; i++) fence.cylinder("shiny", [-0.15 + i * 0.15, 0.72, rand(-0.1, 0.1)], 0.2, 0.1, shade(RED, rand(0.8, 1.1)));
  });

  // The canopy over the island on four posts, high enough for a lorry, its tubes underneath long out.
  const { minX, maxX, minZ, maxZ, top } = CANOPY;
  for (const x of [minX + 0.5, maxX - 0.5]) {
    for (const z of [minZ + 0.6, maxZ - 0.6]) {
      fence.solid("post", [x - 0.12, GROUND, z - 0.12], [x + 0.12, top, z + 0.12]);
      fence.box("shiny", [x - 0.12, GROUND, z - 0.12], [x + 0.12, top, z + 0.12], CREAM);
      fence.box("matte", [x - 0.125, GROUND, z - 0.125], [x + 0.125, GROUND + rand(0.3, 0.7), z + 0.125], "#4a3a2a");
    }
  }
  // The roof inside its red edge, the edges along x running past the ends of those along z, and the cream band standing
  // proud of the red: drawn face on face, roof, red and cream had flickered through each other from all over the forecourt.
  const edge = 0.03;
  fence.box("matte", [minX + edge, top, minZ + edge], [maxX - edge, top + 0.06, maxZ - edge], "#2a2826");
  for (const [x1, z1, x2, z2, out] of [
    [minX, minZ, maxX, minZ + edge, [0, -1]],
    [minX, maxZ - edge, maxX, maxZ, [0, 1]],
    [minX, minZ + edge, minX + edge, maxZ - edge, [-1, 0]],
    [maxX - edge, minZ + edge, maxX, maxZ - edge, [1, 0]],
  ] as const) {
    fence.box("shiny", [x1, top - 0.1, z1], [x2, top + 0.55, z2], RED);
    // The band only on the outside, a sliver set into the red: through it, its inner face was the red's too.
    const band = (lo: number, hi: number, o: number) => (o < 0 ? [lo - 0.004, lo + 0.01] : o > 0 ? [hi - 0.01, hi + 0.004] : [lo, hi]);
    const [bx1, bx2] = band(x1, x2, out[0]);
    const [bz1, bz2] = band(z1, z2, out[1]);
    fence.box("matte", [bx1, top + 0.45, bz1], [bx2, top + 0.52, bz2], CREAM);
  }
  for (const x of [minX + 2, (minX + maxX) / 2, maxX - 2]) {
    fence.box("shiny", [x - 0.6, top - 0.06, PUMPS.z - 0.08], [x + 0.6, top, PUMPS.z + 0.08], "#4a4a44");
    fence.box("matte", [x - 0.56, top - 0.065, PUMPS.z - 0.05], [x + 0.56, top - 0.06, PUMPS.z + 0.05], "#6a6a62");
  }

  // The sign by the road: the name gone, the prices slid out of their tracks but for one figure, upside down.
  fence.place([12.5, GROUND, -9.6], -0.15, () => {
    fence.solid("pole", [-0.12, 0, -0.12], [0.12, 6.4, 0.12]);
    fence.rod("shiny", [0, 0, 0], [0, 6.4, 0], 0.24, "#3c3a36");
    fence.box("shiny", [-1.3, 4.4, -0.22], [1.3, 6.6, 0.22], RED);
    // Panels a centimetre proud of the red, seen from the road: at a few millimetres, from there, they flickered with it.
    for (const side of [-1, 1]) {
      const [near, far] = side > 0 ? [0.215, 0.23] : [-0.23, -0.215];
      fence.box("matte", [-1.2, 5.5, near], [1.2, 6.5, far], CREAM);
      fence.picture("mark", MARK.scratches, [0, 6.0, side * 0.236], 2.2, 0.9, side < 0 ? 0 : Math.PI);
      for (let row = 0; row < 3; row++) fence.box("matte", [-1.15, 4.55 + row * 0.32, near], [1.15, 4.8 + row * 0.32, far], "#1c1a18");
    }
    fence.box("matte", [0.3, 4.87, -0.24], [0.5, 5.1, -0.228], CREAM);
  });
  // An air line on its post by the shop, and a tyre leaning on the wall by the roller door.
  fence.place([SHOP.maxX + 0.6, GROUND, -1.0], 0, () => {
    fence.solid("air", [-0.12, 0, -0.12], [0.12, 1.3, 0.12]);
    fence.box("shiny", [-0.1, 0, -0.1], [0.1, 1.2, 0.1], RED);
    fence.box("shiny", [-0.14, 1.0, -0.14], [0.14, 1.3, 0.14], CREAM);
    fence.rod("cloth", [0.12, 1.1, 0], [0.3, 0.05, 0.4], 0.02, "#121212");
  });
  fence.place([workshop.maxX - 0.2, GROUND, -0.55], 0, () => {
    fence.solid("tyre", [-0.32, 0, -0.12], [0.32, 0.64, 0.12]);
    // The hole through the middle, dark on both faces: without it, face on, it was a flat black disc.
    fence.place([0, 0.32, 0], 0, () => {
      fence.rod("matte", [0, 0, -0.1], [0, 0, 0.1], 0.64, "#141414", 0.64, 18);
      for (const z of [-0.1, 0.1]) fence.rod("matte", [0, 0, z], [0, 0, z + Math.sign(z) * 0.004], 0.36, "#040404", 0.36, 16);
    }, 0, 0.12);
  });
  highway(fence, west, east, [SHOP.maxX + 3.9, HEIGHT + 0.6, -THICK - 0.1]);
  void windows;
  void frontDoor;
}
