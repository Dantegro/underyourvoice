import type { Kit, Vec } from "./kit";
import { shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const GROUND = -0.15;
const EAVE = 2.9;
const OVERHANG = 0.35;
const TRIM = "#8c897c";
const BARK = "#2a251f";

/** Just past where the player can walk, so the fence is why they can't go further. */
const FENCE = { minX: -18.15, maxX: 15.15, minZ: -8.65, maxZ: 18.65 };

/** The outside of the house, and what stands close to it. */
export function buildExterior(k: Kit) {
  /** Gabled roof with its ridge along x. `gables` are the ends that show. */
  const roof = (minX: number, maxX: number, minZ: number, maxZ: number, rise: number, gables: number[]) => {
    const half = (maxZ - minZ) / 2;
    const middle = (minZ + maxZ) / 2;
    const slope = Math.atan2(rise, half);
    const length = half / Math.cos(slope) + OVERHANG;
    for (const side of [1, -1]) {
      k.place([0, EAVE + rise, middle], side > 0 ? 0 : Math.PI, () => {
        const [x1, x2] = side > 0 ? [minX, maxX] : [-maxX, -minX];
        k.box("shingle", [x1, 0, 0], [x2, 0.08, length], "#ffffff");
      }, slope);
    }
    for (const x of gables) {
      k.place([x, EAVE, middle], Math.PI / 2, () => k.polygon("siding", [[-half, 0], [half, 0], [0, rise]], "#ffffff"));
    }
  };
  roof(-5.6, 7.1, -0.2, 10.4, 2.3, [-5.19, 6.69]);
  roof(-10, -5.2, 4.4, 10.4, 1.3, [-9.59]);

  // Boards over the corners and along the eaves.
  for (const [x, z] of [[-5.2, -0.2], [6.7, -0.2], [6.7, 10.4], [-9.6, 10.4], [-9.6, 4.4]]) {
    const inX = x === 6.7 ? -0.18 : 0;
    const inZ = z === 10.4 ? -0.18 : 0;
    k.box("wood", [x + inX - 0.02, GROUND, z + inZ - 0.02], [x + inX + 0.2, EAVE, z + inZ + 0.2], TRIM);
  }

  // Chimney for the living room fire.
  k.box("brick", [1.55, GROUND, -0.75], [2.55, 2.6, -0.2], "#8f8478");
  k.box("brick", [1.7, 2.6, -0.7], [2.4, 5.7, -0.15], "#8f8478");
  k.box("brick", [1.63, 5.7, -0.77], [2.47, 5.85, -0.08], "#7d7268");
  k.solid("chimney", [1.55, GROUND, -0.75], [2.55, 2.6, -0.2]);

  // Porch.
  for (const x of [-1.2, 1.2]) {
    k.block("wood", "post", [x - 0.06, 0, -1.6], [x + 0.06, 2.5, -1.48], TRIM);
    k.box("wood", [x - 0.09, 0, -1.63], [x + 0.09, 0.12, -1.45], shade(TRIM, 0.8));
    k.solid("railing", [x - 0.04, 0, -1.5], [x + 0.04, 0.9, -0.22]);
    for (const y of [0.12, 0.84]) k.box("wood", [x - 0.035, y, -1.5], [x + 0.035, y + 0.06, -0.22], TRIM);
    for (let z = -1.38; z < -0.28; z += 0.14) if (Math.random() > 0.12) k.box("wood", [x - 0.018, 0.15, z], [x + 0.018, 0.86, z + 0.036], TRIM);
  }
  k.box("wood", [-1.35, 2.42, -1.64], [1.35, 2.54, -1.44], TRIM);
  k.place([0, 2.86, -0.2], Math.PI, () => k.box("shingle", [-1.55, 0, 0], [1.55, 0.06, 1.75], "#ffffff"), 0.2);
  for (let x = -1.28; x < 1.28; x += 0.16) k.box("wood", [x, 0, -1.7], [x + 0.15, 0.008, -0.1], "#57503f");
  k.box("cloth", [-0.4, 0.008, -0.85], [0.4, 0.02, -0.35], "#3a3226");
  // Lantern, unlit.
  k.rod("shiny", [0.78, 1.95, -0.2], [0.78, 1.95, -0.34], 0.025, "#1c1b1a");
  k.box("shiny", [0.71, 1.68, -0.41], [0.85, 1.9, -0.27], "#23221f");
  k.cylinder("shiny", [0.78, 1.9, -0.34], 0.08, 0.22, "#1c1b1a", 0.04, 8);

  // Dead tree. It stands between the moon and the study window.
  const root: Vec = [-8, GROUND, -1.8];
  k.solid("tree-trunk", [root[0] - 0.22, GROUND, root[2] - 0.22], [root[0] + 0.22, 2.4, root[2] + 0.22]);
  const limb = (from: Vec, direction: Vec, length: number, width: number) => {
    const to = from.map((p, i) => p + direction[i] * length) as Vec;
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
  // A bough held out level, with a swing.
  const bough: Vec = [root[0] + 1.9, 2.75, root[2] - 0.9];
  k.rod("wood", [root[0] + 0.1, 2.1, root[2]], bough, 0.18, BARK, 0.09);
  for (const x of [-0.75, -0.3]) k.rod("matte", [bough[0] + x, 2.68 + x * 0.2, bough[2] - x * 0.45], [bough[0] + x, 0.4, bough[2] - x * 0.45], 0.018, "#4d4636");
  k.place([bough[0] - 0.525, 0.4, bough[2] + 0.236], 0.42, () => k.box("wood", [-0.28, -0.02, -0.1], [0.28, 0.02, 0.1], "#4d4030"));
}

/** The path, and the fence around the yard. */
export function buildFence(k: Kit) {
  // Path to the gate.
  for (let z = -2.3; z > FENCE.minZ - 1.5; z -= 0.55) {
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
