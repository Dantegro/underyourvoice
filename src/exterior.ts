import type { Outline } from "./house";
import type { Kit, Vec } from "./kit";
import type { YardLayout } from "./yard";
import { drawnDoor } from "./furniture";
import { MARK, shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const GROUND = -0.15;
const EAVE = 2.9;
/** How high the main roof is above that, and how deep half of it is. The attic's under it. */
const RISE = 3.7;
const HALF = 5.3;
const OVERHANG = 0.35;
/** Painted along with the siding, so set for each house by `buildExterior`. */
let TRIM = "#8c897c";
const BARK = "#2a251f";
/** Galvanised, long gone dull. */
const GUTTER = "#4c4d4a";

/** Just past where the player can walk, so the fence is why they can't go further. */
export const FENCE = { minX: -18.15, maxX: 15.15, minZ: -8.65, maxZ: 22.65 };

/** The back door at the end of the passage, drawn on both faces of its wall: the middle of it along the back, and how wide. */
export const BACK_DOOR = 0.575;
export const BACK_DOOR_WIDE = 0.72;

/** The middle of the foot of the attic window, in the gable over the front door. */
export const ATTIC = { x: 0, y: 3.32, z: -0.345, width: 0.86, height: 1.05 };

/** The outside of the house, and what stands close to it. */
export function buildExterior(
  k: Kit,
  outline: Outline,
  openings: { x: number; z: number; width: number; sill?: number; inward?: { x: number; z: number } }[],
  layout: YardLayout,
) {
  const { main, rear, wing } = outline;
  TRIM = layout.trim;
  /**
   * Gabled roof over a middle point, its ridge along local x. `gables` are the ends that show, as 1 and -1, and `eaves` the sides
   * that hang over, with +z first. One that meets another roof mustn't, or it would come through the ceiling there.
   */
  const roof = (x: number, z: number, yaw: number, length: number, half: number, eave: number, rise: number, gables: number[], eaves = [true, true], over = OVERHANG, dressed = { ridge: false, lace: false }, under?: [number, number]) => {
    const slope = Math.atan2(rise, half);
    const end = (side: number) => side * (length / 2 + (gables.includes(side) ? over : 0));
    k.place([x, eave, z], yaw, () => {
      for (const side of [0, Math.PI]) {
        const hangs = eaves[side ? 1 : 0];
        const down = half / Math.cos(slope) + (hangs ? OVERHANG : 0);
        const [x1, x2] = side ? [-end(1), -end(-1)] : [end(-1), end(1)];
        k.place([0, rise, 0], side, () => {
          k.box("shingle", [x1, 0, 0], [x2, 0.08, down], "#ffffff");
          // Boards along the edge.
          if (hangs) k.box("wood", [x1 + 0.01, -0.1, down - 0.03], [x2 - 0.01, 0, down], TRIM);
          for (const at of [x1 + 0.005, x2 - 0.035]) k.box("wood", [at, -0.16, 0], [at + 0.03, 0, down - 0.03], TRIM);
        }, slope);
      }
      for (const side of gables) k.place([side * (length / 2 - 0.005), 0, 0], Math.PI / 2, () => k.polygon("siding", [[-half, 0], [half, 0], [0, rise]], "#ffffff"));
      // Under each eave that hangs, boarded in level back to the wall, and a gutter along its edge with a pipe down at each
      // open end. As 8 cm slabs with a board on the edge, the roofs were cut from card: the first thing seen from the car.
      for (const side of [0, Math.PI]) {
        if (!eaves[side ? 1 : 0]) continue;
        const s = side ? -1 : 1;
        const [edgeY, edgeZ] = [-OVERHANG * Math.sin(slope), half + OVERHANG * Math.cos(slope)];
        // Not where the porch roof comes out under it (`under`, along it).
        const runs: [number, number][] = under ? [[end(-1) + 0.02, under[0]], [under[1], end(1) - 0.02]] : [[end(-1) + 0.02, end(1) - 0.02]];
        const gz = s * (edgeZ + 0.05);
        for (const [x1, x2] of runs) {
          k.box("wood", [x1, edgeY - 0.1, Math.min(s * half, s * (edgeZ - 0.03))], [x2, edgeY - 0.08, Math.max(s * half, s * (edgeZ - 0.03))], shade(TRIM, 0.85));
          k.rod("shiny", [x1, edgeY - 0.1, gz], [x2, edgeY - 0.1, gz], 0.11, GUTTER, 0.11, 10);
          for (const x of [x1, x2]) k.ball("shiny", [x, edgeY - 0.1, gz], [0.012, 0.1, 0.1], shade(GUTTER, 0.8));
        }
        for (const e of [-1, 1]) {
          if (!gables.includes(e) || length < 2) continue;
          const x = e * (length / 2 - 0.12);
          const wallZ = s * (half + 0.08);
          k.rod("shiny", [x, edgeY - 0.12, gz], [x, edgeY - 0.35, wallZ], 0.07, GUTTER, 0.07, 8);
          k.rod("shiny", [x, edgeY - 0.35, wallZ], [x, GROUND - eave + 0.1, wallZ], 0.07, GUTTER, 0.07, 8);
          k.rod("shiny", [x, GROUND - eave + 0.1, wallZ], [x, GROUND - eave + 0.02, wallZ + s * 0.18], 0.075, GUTTER, 0.075, 8);
          for (let y = edgeY - 0.6; y > GROUND - eave + 0.3; y -= 1.1) k.box("shiny", [x - 0.05, y - 0.02, wallZ - 0.045], [x + 0.05, y + 0.02, wallZ + 0.045], shade(GUTTER, 0.75));
        }
      }
      // Capped along the ridge where two slopes meet.
      k.place([0, rise + 0.05, 0], 0, () => k.box("shingle", [end(-1) - 0.01, 0, -0.09], [end(1) + 0.01, 0.05, 0.09], "#5a5650"));
      // Lace on the front gable and spikes on the main ridge alone: on every roof, with the graves and the scarecrow, the house
      // was a cartoon's haunted house.
      for (const side of gables) if (half > 1 && dressed.lace) bargeboards(k, end(side) - side * 0.02, side, half + 0.1, rise, slope);
      if (!dressed.ridge) return;
      // Along the top of it. Some of the spikes have rusted through.
      for (let x = end(-1) + 0.12; x < end(1) - 0.1; x += 0.17) {
        if (Math.random() < 0.16) continue;
        const tall = rand(0.16, 0.22);
        k.rod("shiny", [x, rise + 0.05, 0], [x + rand(-0.02, 0.02), rise + 0.07 + tall, rand(-0.01, 0.01)], 0.02, "#17171a", 0.006, 5);
        k.ball("shiny", [x, rise + 0.16, 0], [0.07, 0.07, 0.02], "#17171a");
      }
      k.rod("shiny", [end(-1) + 0.05, rise + 0.1, 0], [end(1) - 0.05, rise + 0.1, 0], 0.022, "#17171a", 0.022, 5);
    });
  };
  roof(0.75, 5.1, 0, main.maxX - main.minX, HALF, EAVE, RISE, [1, -1], [false, true], OVERHANG, { ridge: true, lace: false }, [-1.65 - 0.75, 1.65 - 0.75]);
  // Its back edge hangs over where there's yard behind it.
  const hang = (x1: number, x2: number) => {
    if (x2 - x1 < 0.5) return;
    k.place([0, EAVE, main.maxZ], 0, () => {
      k.box("shingle", [x1, 0, 0], [x2, 0.08, OVERHANG], "#ffffff");
      k.box("wood", [x1 + 0.01, -0.1, OVERHANG - 0.03], [x2 - 0.01, 0, OVERHANG], TRIM);
    }, Math.atan2(RISE, HALF));
  };
  hang(main.minX, rear.minX);
  hang(rear.maxX, main.maxX + OVERHANG);
  // What was built on behind runs in under the slope of it.
  const width = rear.maxX - rear.minX;
  const rise = Math.min(2.25, width * 0.24);
  const under = (HALF * rise) / RISE + 0.15;
  const joinsWing = rear.minX === wing.maxX && wing.maxZ === rear.maxZ;
  /** `inset` draws only so much of it, up from its edges. */
  const behind = (z1: number, z2: number, gables: number[], eaves: boolean[], inset = 0) => {
    const cut = (inset * rise) / (width / 2);
    roof((rear.minX + rear.maxX) / 2, (z1 + z2) / 2, Math.PI / 2, z2 - z1, width / 2 - inset, EAVE + cut, rise - cut, gables, eaves);
  };
  behind(main.maxZ, rear.maxZ, [-1], [true, !joinsWing]);
  behind(main.maxZ - under, main.maxZ, [], [false, false], 0.3);
  roof((wing.minX + wing.maxX) / 2, (wing.minZ + wing.maxZ) / 2, Math.PI / 2, wing.maxZ - wing.minZ, 2.2, EAVE, 1.7, [1, -1], [false, true]);
  // A gable over the front door, with the attic window in it.
  roof(0, 2.05, Math.PI / 2, 4.8, 1.75, EAVE, 2.6, [1], [false, false], 0.22, { ridge: false, lace: true });

  k.box("wood", [-1.75, EAVE - 0.06, -0.36], [1.75, EAVE + 0.04, -0.2], TRIM);
  // What's behind it is `attic.ts`.
  k.place([ATTIC.x, ATTIC.y, ATTIC.z], Math.PI, () => frame(k, ATTIC.width, ATTIC.height));
  // Another at the end of it, round, and boarded over.
  k.place([main.maxX, 4.55, 5.1], Math.PI / 2, () => {
    k.rod("wood", [0, 0, 0], [0, 0, 0.05], 0.8, TRIM, 0.8, 20);
    k.rod("matte", [0, 0, 0.04], [0, 0, 0.056], 0.66, "#030303", 0.66, 20);
    for (const [y, roll] of [[0.14, 0.12], [-0.1, -0.2]]) k.place([0, y, 0.06], 0, () => k.box("wood", [-0.44, -0.07, 0], [0.44, 0.07, 0.025], "#5c5548"), 0, roll);
  });

  // Damp, up from the ground. Never across a doorway or window, where there's no wall for it to be on, nor under shutters.
  const isOnWall = (x: number, z: number, size: number) =>
    openings.every((o) => Math.hypot(o.x - x, o.z - z) > o.width / 2 + 0.5 + size / 2);
  for (let i = 0, tries = 0; i < 26 && tries < 200; tries++) {
    const size = rand(0.7, 1.5);
    const [x, z, yaw] = pick([
      [rand(-4.4, 6), -0.205, Math.PI], [rand(rear.minX + 0.8, rear.maxX - 0.8), rear.maxZ + 0.005, 0], [6.705, rand(0.7, 9.6), Math.PI / 2],
      [-9.605, rand(5.2, wing.maxZ - 0.8), -Math.PI / 2], [-5.205, rand(0.7, 3.7), -Math.PI / 2],
    ]);
    if (!isOnWall(x, z, size)) continue;
    k.place([x, 0, z], yaw, () => k.picture("mark", MARK.mold, [0, GROUND + size * 0.4, 0], size, size, rand(-0.4, 0.4)));
    i++;
  }

  // What ran off each sill down the boards under it, years of it (2026-12-10): with only the damp at the foot of them, the
  // walls were one even paint from corner to corner.
  for (const o of openings) {
    if (o.sill === undefined || !o.inward || o.sill < 0.5) continue;
    const drop = Math.min(o.sill - GROUND - 0.05, rand(0.7, 1.1));
    const [x, z] = [o.x - o.inward.x * 0.105, o.z - o.inward.z * 0.105];
    k.place([x, 0, z], Math.atan2(-o.inward.x, -o.inward.z), () => k.picture("mark", MARK.drips, [rand(-0.05, 0.05), o.sill! - 0.06 - drop / 2, 0], o.width * rand(0.8, 1), drop));
  }

  // Boards over the corners and along the eaves.
  const corners: [x: number, z: number, isEast: boolean, isNorth: boolean][] = [
    [main.minX, main.minZ, false, false],
    [main.maxX, main.minZ, true, false],
    [wing.minX, wing.minZ, false, false],
    [wing.minX, wing.maxZ, false, true],
    [rear.maxX, rear.maxZ, true, true],
  ];
  if (rear.maxX < main.maxX) corners.push([main.maxX, main.maxZ, true, true]);
  if (!joinsWing) corners.push([rear.minX, rear.maxZ, false, true]);
  // The end of the wing, where there's yard between it and the rest.
  if (!joinsWing && wing.maxZ === rear.maxZ) corners.push([wing.maxX + 0.2, wing.maxZ, true, true]);
  for (const [x, z, isEast, isNorth] of corners) {
    const [inX, inZ] = [isEast ? -0.18 : 0, isNorth ? -0.18 : 0];
    k.box("wood", [x + inX - 0.02, GROUND, z + inZ - 0.02], [x + inX + 0.2, EAVE, z + inZ + 0.2], TRIM);
  }

  // Chimney for the living room fire.
  k.box("brick", [1.55, GROUND, -0.75], [2.55, 2.6, -0.2], "#8f8478");
  k.box("brick", [1.7, 2.6, -0.7], [2.4, 7.3, -0.15], "#8f8478");
  k.box("brick", [1.63, 7.3, -0.77], [2.47, 7.5, -0.08], "#7d7268");
  // And another, for the kitchen range.
  k.box("brick", [1.6, 3.6, 8], [2.2, 7.2, 8.6], "#8f8478");
  k.box("brick", [1.54, 7.2, 7.94], [2.26, 7.36, 8.66], "#7d7268");
  k.solid("chimney", [1.55, GROUND, -0.75], [2.55, 2.6, -0.2]);

  // Porch.
  for (const x of [-1.2, 1.2]) {
    k.solid("post", [x - 0.06, 0, -1.6], [x + 0.06, 2.5, -1.48]);
    k.box("wood", [x - 0.09, 0, -1.63], [x + 0.09, 0.12, -1.45], shade(TRIM, 0.8));
    k.box("wood", [x - 0.07, 0.12, -1.61], [x + 0.07, 0.86, -1.47], TRIM);
    k.lathe("wood", [x, 0.86, -1.54], [[0, 0.13], [0.03, 0.16], [0.06, 0.1], [0.12, 0.12], [0.3, 0.15], [0.6, 0.12], [0.85, 0.085], [0.9, 0.14], [0.94, 0.15], [0.97, 0.09], [1.1, 0.1]], TRIM, 14);
    k.box("wood", [x - 0.07, 1.96, -1.61], [x + 0.07, 2.5, -1.47], TRIM);
    // Brackets, sawn into curls.
    for (const way of [1, -1]) {
      if (x * way > 0) continue;
      for (let i = 0; i < 7; i++) {
        const at = (t: number): Vec => [x + way * (0.07 + 0.42 * Math.sin(t * 1.57)), 2.42 - 0.42 * Math.cos(t * 1.57), -1.54];
        k.rod("wood", at(i / 7), at((i + 1) / 7), 0.045, TRIM, 0.045, 6);
      }
      for (const [dx, dy, r] of [[0.15, 0.13, 0.13], [0.29, 0.06, 0.09], [0.11, 0.28, 0.08]]) k.rod("wood", [x + way * dx, 2.42 - dy, -1.555], [x + way * dx, 2.42 - dy, -1.525], r, TRIM, r, 14);
    }
    k.solid("railing", [x - 0.04, 0, -1.5], [x + 0.04, 0.9, -0.22]);
    for (const y of [0.12, 0.84]) k.box("wood", [x - 0.035, y, -1.5], [x + 0.035, y + 0.06, -0.22], TRIM);
    for (let z = -1.38; z < -0.28; z += 0.14) if (Math.random() > 0.12) k.box("wood", [x - 0.018, 0.15, z], [x + 0.018, 0.86, z + 0.036], TRIM);
  }
  k.box("wood", [-1.35, 2.42, -1.64], [1.35, 2.54, -1.44], TRIM);
  for (let x = -1.28; x <= 1.28; x += 0.16) if (Math.random() > 0.1) k.lathe("wood", [x, 2.3, -1.54], [[0, 0.004], [0.02, 0.04], [0.04, 0.05], [0.06, 0.02], [0.08, 0.03], [0.13, 0.03]], TRIM, 8);
  k.place([0, 2.86, -0.2], Math.PI, () => k.box("shingle", [-1.55, 0, 0], [1.55, 0.06, 1.75], "#ffffff"), 0.2);
  for (let x = -1.28; x < 1.28; x += 0.16) k.box("wood", [x, 0, -1.7], [x + 0.15, 0.008, -0.1], "#57503f");
  k.box("cloth", [-0.4, 0.008, -0.85], [0.4, 0.02, -0.35], "#3a3226");
  // Lantern, unlit.
  k.rod("shiny", [0.78, 1.95, -0.2], [0.78, 1.95, -0.34], 0.025, "#1c1b1a");
  k.box("shiny", [0.71, 1.68, -0.41], [0.85, 1.9, -0.27], "#23221f");
  k.cylinder("shiny", [0.78, 1.9, -0.34], 0.08, 0.22, "#1c1b1a", 0.04, 8);

  // The back door, at the end of the passage beside its window: shut, and from inside nailed shut (`furnish.ts`). The way in
  // is the front, and it shuts behind them. A step down to the yard, a lamp over it, a scraper for boots.
  k.place([BACK_DOOR, 0, rear.maxZ], 0, () => {
    drawnDoor(k, BACK_DOOR_WIDE, shade(TRIM, 0.72), TRIM);
    k.box("matte", [-0.62, GROUND, 0], [0.62, -0.02, 0.42], "#5c5a54");
    k.box("matte", [-0.6, -0.02, 0.0], [0.6, -0.012, 0.03], "#4a4842");
    k.flat("mark", MARK.crack, [0.15, -0.0175, 0.22], 0.9, 0.35, 0.2);
    k.box("shiny", [-0.07, 2.25, 0], [0.07, 2.4, 0.04], "#23221f");
    k.cylinder("shiny", [0, 2.12, 0.12], 0.16, 0.13, "#3a3a34", 0.1, 12);
    k.rod("shiny", [0, 2.31, 0.02], [0, 2.3, 0.12], 0.02, "#1c1b1a");
    k.place([-0.85, GROUND, 0.32], 0.1, () => {
      for (const x of [-0.15, 0.15]) k.box("shiny", [x - 0.01, 0, -0.01], [x + 0.01, 0.2, 0.01], "#22211f");
      k.box("shiny", [-0.15, 0.17, -0.004], [0.15, 0.2, 0.004], "#22211f");
    });
  });
  // An oil tank for the stove on its piers along the side of the back, and the bins by it.
  k.place([rear.maxX, 0, 14.05], Math.PI / 2, () => {
    k.solid("tank", [-0.7, GROUND, 0.05], [0.7, 1.15, 0.95]);
    for (const x of [-0.45, 0.45]) k.box("brick", [x - 0.14, GROUND, 0.2], [x + 0.14, 0.32, 0.8], "#7d7268");
    k.place([0, 0.72, 0.5], 0, () => {
      k.rod("shiny", [-0.68, 0, 0], [0.68, 0, 0], 0.8, "#3c4234", 0.8, 24);
      for (const x of [-0.69, 0.69]) k.rod("shiny", [x, 0, 0], [x + Math.sign(x) * 0.01, 0, 0], 0.7, "#353b2e", 0.7, 20);
    });
    k.picture("mark", MARK.drips, [0.2, 0.75, 0.905], 0.7, 0.5);
    k.cylinder("shiny", [0.3, 1.11, 0.5], 0.06, 0.1, "#2a2a26");
    k.rod("shiny", [-0.55, 0.45, 0.5], [-0.55, 0.45, 0.02], 0.03, "#2a2a26");
  });
  k.place([rear.maxX, 0, 12.85], Math.PI / 2, () => {
    k.solid("bins", [-0.55, GROUND, 0.04], [0.55, 0.6, 0.6]);
    for (const [x, lid] of [[-0.27, 0], [0.28, 1]] as const) {
      k.place([x + rand(-0.03, 0.03), GROUND, 0.32], rand(0, 6), () => {
        k.cylinder("shiny", [0, 0, 0], 0.68, 0.46, "#4a4c48", 0.5, 18);
        for (const y of [0.18, 0.46]) k.cylinder("shiny", [0, y, 0], 0.03, 0.495, "#424440", 0.498, 18);
        if (lid) k.place([0.32, 0.02, 0.08], 0.4, () => k.lathe("shiny", [0, 0, 0], [[0, 0.52], [0.04, 0.5], [0.07, 0.15], [0.09, 0.001]], "#4a4c48", 18), Math.PI / 2 - 0.15);
        else k.lathe("shiny", [0, 0.68, 0], [[0, 0.52], [0.04, 0.5], [0.07, 0.15], [0.09, 0.001]], "#4a4c48", 18);
      });
    }
  });

  // Dead tree. It stands between the moon and a window, the study's or the living room's.
  const root = layout.tree;
  // The house, and the porch and chimney in front of it.
  const inTheWay = [...Object.values(outline), { minX: -1.6, maxX: 2.7, minZ: -1.8, maxZ: 0 }];
  k.solid("tree-trunk", [root[0] - 0.22, GROUND, root[2] - 0.22], [root[0] + 0.22, 2.4, root[2] + 0.22]);
  const blocked = (to: Vec) => inTheWay.some((r) => to[0] > r.minX - 0.4 && to[0] < r.maxX + 0.4 && to[2] > r.minZ - 0.4 && to[2] < r.maxZ + 0.4);
  const limb = (from: Vec, toward: Vec, length: number, width: number) => {
    let direction = toward;
    let to = from.map((p, i) => p + direction[i] * length) as Vec;
    // Not in through the walls: grown the other way from them instead. Only dropped, most of its crown went where the house was,
    // and what was left was a post with one arm out and a swing on it, a gallows.
    if (blocked(to)) {
      direction = [-direction[0], direction[1], -direction[2]];
      to = from.map((p, i) => p + direction[i] * length) as Vec;
      if (blocked(to)) return;
    }
    k.rod("wood", from, to, width, BARK, width * 0.65, 7);
    if (width < 0.025) return;
    const forks = width > 0.15 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const bent = direction.map((d, axis) => d + rand(-0.75, 0.75) + (axis === 1 ? 0.12 : 0));
      const size = Math.hypot(...bent);
      limb(to, bent.map((d) => d / size) as Vec, length * rand(0.62, 0.82), width * 0.62);
    }
  };
  limb(root, [0.05, 1, 0.04], 2.3, 0.4);
  // A bough held out level, for the swing (`movers.ts`).
  const bough: Vec = [root[0] + 1.9, 2.75, root[2] - 0.9];
  k.rod("wood", [root[0] + 0.1, 2.1, root[2]], bough, 0.18, BARK, 0.09);
}

/** Cut like lace along the edges of a gable, with a spike over the point of it and another hanging under. */
function bargeboards(k: Kit, x: number, side: number, half: number, rise: number, slope: number) {
  const reach = Math.hypot(half, rise);
  for (const way of [1, -1]) {
    k.place([x, rise - 0.06, 0], way > 0 ? 0 : Math.PI, () => {
      for (let d = 0.16; d < reach - 0.05; d += 0.2) {
        if (Math.random() < 0.06) continue;
        k.rod("wood", [-0.012, -0.05, d], [0.012, -0.05, d], 0.19, TRIM, 0.19, 12);
        k.rod("matte", [-0.014, -0.07, d], [0.014, -0.07, d], 0.07, "#0b0c0d", 0.07, 8);
      }
    }, slope);
  }
  // Across it, high up, with a ring in the middle.
  const y = rise * 0.7;
  const w = half * 0.3;
  k.box("wood", [x - 0.025, y - 0.04, -w], [x + 0.025, y + 0.04, w], TRIM);
  k.rod("wood", [x, y, 0], [x, rise, 0], 0.07, TRIM, 0.07, 8);
  for (const way of [1, -1]) k.rod("wood", [x, y + 0.02, way * w * 0.9], [x, rise - 0.12, way * w * 0.12], 0.045, TRIM, 0.045, 6);
  k.lathe("wood", [x, y - 0.3, 0], [[0, 0.004], [0.05, 0.05], [0.09, 0.08], [0.13, 0.05], [0.16, 0.1], [0.2, 0.06], [0.3, 0.07]], TRIM, 12);
  k.lathe("wood", [x, rise + 0.02, 0], [[0, 0.12], [0.06, 0.09], [0.14, 0.06], [0.18, 0.12], [0.24, 0.13], [0.3, 0.05], [0.4, 0.07], [0.5, 0.04], [0.85, 0.006]], side > 0 ? TRIM : shade(TRIM, 0.9), 12);
}

/** Boards around a window that isn't one, and the bars of its sashes, facing local +z with its foot at the origin. */
function frame(k: Kit, width: number, height: number) {
  const w = width / 2;
  for (const x of [-w - 0.1, w]) k.box("wood", [x, -0.02, 0], [x + 0.1, height + 0.1, 0.035], TRIM);
  k.box("wood", [-w, height, 0], [w, height + 0.1, 0.035], TRIM);
  k.box("wood", [-w - 0.14, -0.08, 0], [w + 0.14, 0, 0.07], TRIM);
  k.box("wood", [-w, height / 2 - 0.025, 0.012], [w, height / 2 + 0.025, 0.026], "#6b675c");
  k.box("wood", [-0.014, 0, 0.012], [0.014, height, 0.024], "#6b675c");
}

/** The path, and the fence around the yard. */
export function buildFence(k: Kit) {
  // Path to the gate.
  for (let z = -2.3; z > FENCE.minZ - 0.8; z -= 0.55) {
    k.place([rand(-0.15, 0.15), 0, z], rand(-0.3, 0.3), () => k.box("matte", [rand(-0.55, -0.4), GROUND, -0.2], [rand(0.4, 0.55), GROUND + 0.015, 0.2], "#5a5a55"));
  }

  // Picket fence, with some missing.
  const { minX, maxX, minZ, maxZ } = FENCE;
  const run = (from: [number, number], to: [number, number]) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const point = (d: number, y: number): Vec => [from[0] + ((to[0] - from[0]) * d) / length, y, from[1] + ((to[1] - from[1]) * d) / length];
    const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
    for (let d = 0; d < length; d += 2.4) {
      k.place(point(d, GROUND), yaw, () => k.box("wood", [-0.06, 0, -0.06], [0.06, 1.15, 0.06], "#67645a"), rand(-0.05, 0.05), rand(-0.07, 0.07));
      for (const y of [0.3, 0.8]) k.rod("wood", point(d, GROUND + y), point(Math.min(length, d + 2.4), GROUND + y + rand(-0.06, 0.06)), 0.05, "#67645a", 0.05, 4);
    }
    for (let d = 0.12; d < length; d += 0.2) {
      if (Math.random() < 0.15) continue;
      k.place(point(d, GROUND), yaw, () => k.box("wood", [0.03, 0.06, -0.04], [0.05, rand(0.9, 1.05), 0.04], "#716e62"), rand(-0.04, 0.04));
    }
  };
  run([minX, minZ], [-0.7, minZ]);
  run([0.7, minZ], [maxX, minZ]);
  run([maxX, minZ], [maxX, maxZ]);
  run([maxX, maxZ], [minX, maxZ]);
  run([minX, maxZ], [minX, minZ]);
  // The gate is shut.
  for (let x = -0.6; x < 0.6; x += 0.17) k.box("wood", [x, GROUND + 0.1, minZ], [x + 0.08, GROUND + 1, minZ + 0.02], "#5c594e");
  for (const y of [0.25, 0.8]) k.box("wood", [-0.65, GROUND + y, minZ + 0.02], [0.65, GROUND + y + 0.07, minZ + 0.05], "#5c594e");
  k.place([1.3, GROUND, minZ + 0.2], 0.4, () => {
    k.rod("wood", [0, 0, 0], [0.05, 1.05, 0], 0.07, "#4d463a");
    k.box("shiny", [-0.11, 1.05, -0.2], [0.17, 1.27, 0.2], "#4c5154");
  });
}
