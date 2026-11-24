import type { Kit, Vec } from "./kit";
import { MARK, shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const GROUND = -0.15;
const EAVE = 2.9;
/** Of the upper floor, which there's no way up to. */
const UPPER = 5.5;
const OVERHANG = 0.35;
const TRIM = "#8c897c";
const BARK = "#2a251f";

/** Just past where the player can walk, so the fence is why they can't go further. */
export const FENCE = { minX: -18.15, maxX: 15.15, minZ: -8.65, maxZ: 22.65 };

/** The middle of the foot of the upper window over the front door. */
export const UPSTAIRS = { x: 0, y: 3.5, width: 0.9, height: 1.35 };

/** The outside of the house, and what stands close to it. */
export function buildExterior(k: Kit) {
  /** Gabled roof over a middle point, its ridge along local x. `gables` are the ends that show, as 1 and -1. */
  const roof = (x: number, z: number, yaw: number, length: number, half: number, eave: number, rise: number, gables: number[], over = OVERHANG) => {
    const slope = Math.atan2(rise, half);
    const down = half / Math.cos(slope) + OVERHANG;
    const end = (side: number) => side * (length / 2 + (gables.includes(side) ? over : 0));
    k.place([x, eave, z], yaw, () => {
      for (const side of [0, Math.PI]) {
        const [x1, x2] = side ? [-end(1), -end(-1)] : [end(-1), end(1)];
        k.place([0, rise, 0], side, () => {
          k.box("shingle", [x1, 0, 0], [x2, 0.08, down], "#ffffff");
          // Boards along the edge.
          k.box("wood", [x1 + 0.01, -0.1, down - 0.03], [x2 - 0.01, 0, down], TRIM);
          for (const at of [x1 + 0.005, x2 - 0.035]) k.box("wood", [at, -0.16, 0], [at + 0.03, 0, down - 0.03], TRIM);
        }, slope);
      }
      for (const side of gables) k.place([side * (length / 2 - 0.005), 0, 0], Math.PI / 2, () => k.polygon("siding", [[-half, 0], [half, 0], [0, rise]], "#ffffff"));
    });
  };
  roof(0.75, 5.1, 0, 11.9, 5.3, UPPER, 3.3, [1, -1]);
  roof(0.75, 12.7, Math.PI / 2, 4.6, 5.95, EAVE, 2.25, [-1]);
  roof(-7.4, 9.7, Math.PI / 2, 10.6, 2.2, EAVE, 1.7, [1, -1]);
  // A gable over the front door, with a window in it.
  roof(0, 2.05, Math.PI / 2, 4.8, 1.75, UPPER, 2.7, [1], 0.22);

  k.box("wood", [-1.75, UPPER - 0.06, -0.36], [1.75, UPPER + 0.04, -0.2], TRIM);
  // Upper floor. It's only ever seen from outside.
  for (const [x1, z1, x2, z2] of [[-5.2, -0.2, 6.7, -0.1], [-5.2, 10.3, 6.7, 10.4], [-5.2, -0.2, -5.1, 10.4], [6.6, -0.2, 6.7, 10.4]]) k.wall("siding", [x1, EAVE, z1], [x2, UPPER, z2]);
  for (const [x1, z1, x2, z2] of [[-5.24, -0.24, 6.74, -0.2], [-5.24, 10.4, 6.74, 10.44], [6.7, -0.2, 6.74, 10.4]]) k.box("wood", [x1, EAVE - 0.08, z1], [x2, EAVE + 0.1, z2], TRIM);
  for (const [x, y, z, yaw] of [[-3.3, 3.45, -0.2, Math.PI], [3.5, 3.45, -0.2, Math.PI], [5.4, 3.45, -0.2, Math.PI], [6.7, 3.45, 3.2, Math.PI / 2], [6.7, 3.45, 7.2, Math.PI / 2], [-5.2, 3.45, 2.2, -Math.PI / 2], [-2.4, 3.45, 10.4, 0], [3.2, 3.45, 10.4, 0]]) {
    k.place([x, y, z], yaw, () => blindWindow(k, 1, 1.45, x === 5.4 || yaw === 0));
  }
  // The one over the door is `upstairs.ts`.
  k.place([UPSTAIRS.x, UPSTAIRS.y, -0.2], Math.PI, () => frame(k, UPSTAIRS.width, UPSTAIRS.height));
  // And one in the gable, round, and boarded over.
  k.place([0, 6.7, -0.36], Math.PI, () => {
    k.rod("wood", [0, 0, 0], [0, 0, 0.05], 0.8, TRIM, 0.8, 20);
    k.rod("matte", [0, 0, 0.04], [0, 0, 0.056], 0.66, "#030303", 0.66, 20);
    for (const [y, roll] of [[0.14, 0.12], [-0.1, -0.2]]) k.place([0, y, 0.06], 0, () => k.box("wood", [-0.44, -0.07, 0], [0.44, 0.07, 0.025], "#5c5548"), 0, roll);
  });

  // Damp, up from the ground.
  for (let i = 0; i < 26; i++) {
    const size = rand(0.7, 1.5);
    const [x, z, yaw] = pick([
      [rand(-4.4, 6), -0.205, Math.PI], [rand(-8.8, 5.8), 15.005, 0], [6.705, rand(0.7, 14.2), Math.PI / 2], [-9.605, rand(5.2, 14.2), -Math.PI / 2], [-5.205, rand(0.7, 3.7), -Math.PI / 2],
    ]);
    k.place([x, 0, z], yaw, () => k.picture("mark", MARK.mold, [0, GROUND + size * 0.4, 0], size, size, rand(-0.4, 0.4)));
  }

  // Boards over the corners and along the eaves.
  for (const [x, z, top] of [[-5.2, -0.2, UPPER], [6.7, -0.2, UPPER], [6.7, 10.4, UPPER], [-5.2, 10.4, UPPER], [6.7, 15, EAVE], [-9.6, 15, EAVE], [-9.6, 4.4, EAVE]]) {
    const inX = x === 6.7 ? -0.18 : 0;
    const inZ = z === 15 || z === 10.4 ? -0.18 : 0;
    // The back ones stand on the roof of what was built on later.
    const bottom = z === 10.4 ? EAVE : GROUND;
    k.box("wood", [x + inX - 0.02, bottom, z + inZ - 0.02], [x + inX + 0.2, top, z + inZ + 0.2], TRIM);
  }

  // Chimney for the living room fire.
  k.box("brick", [1.55, GROUND, -0.75], [2.55, 2.6, -0.2], "#8f8478");
  k.box("brick", [1.7, 2.6, -0.7], [2.4, 9.3, -0.15], "#8f8478");
  k.box("brick", [1.63, 9.3, -0.77], [2.47, 9.5, -0.08], "#7d7268");
  // And another, for the kitchen range.
  k.box("brick", [1.6, 5, 8], [2.2, 9.2, 8.6], "#8f8478");
  k.box("brick", [1.54, 9.2, 7.94], [2.26, 9.36, 8.66], "#7d7268");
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
    // Not in through the walls.
    if (to[0] > -5.5 ? to[2] > -0.6 : to[0] > -9.9 && to[2] > 4.1) return;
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

/** Boards around a window that isn't one, and the bars of its sashes, facing local +z with its foot at the origin. */
function frame(k: Kit, width: number, height: number) {
  const w = width / 2;
  for (const x of [-w - 0.1, w]) k.box("wood", [x, -0.02, 0], [x + 0.1, height + 0.1, 0.035], TRIM);
  k.box("wood", [-w, height, 0], [w, height + 0.1, 0.035], TRIM);
  k.box("wood", [-w - 0.14, -0.08, 0], [w + 0.14, 0, 0.07], TRIM);
  k.box("wood", [-w, height / 2 - 0.025, 0.012], [w, height / 2 + 0.025, 0.026], "#6b675c");
  k.box("wood", [-0.014, 0, 0.012], [0.014, height, 0.024], "#6b675c");
}

/** One of the upper floor's windows. There's nothing to see in them. */
function blindWindow(k: Kit, width: number, height: number, boarded: boolean) {
  const w = width / 2;
  k.box("shiny", [-w, 0, 0], [w, height, 0.008], "#07080a");
  frame(k, width, height);
  if (boarded) {
    for (const [y, roll] of [[0.25, 0.06], [0.62, -0.12], [1.02, 0.1], [1.3, -0.03]]) {
      if (Math.random() < 0.15) continue;
      k.place([rand(-0.04, 0.04), y, 0.036], 0, () => k.box("wood", [-w - 0.16, -0.08, 0], [w + 0.16, 0.08, 0.025], shade("#5c5548", rand(0.75, 1.1))), 0, roll + rand(-0.04, 0.04));
    }
    return;
  }
  // A rag of curtain on one side.
  if (Math.random() < 0.7) k.place([0, 0, 0.01], 0, () => k.pleats(w * rand(0.2, 0.6), w, height, rand(0.1, 0.5), "#3a3731", 0.004));
  const loose = rand(0, 1);
  for (const side of [-1, 1]) {
    if (loose < 0.2 && side > 0) continue;
    k.place([side * (w + 0.3), height, 0.02], 0, () => {
      for (const x of [-0.17, 0.12]) k.box("wood", [x, -height, 0], [x + 0.05, 0, 0.035], "#2c3630");
      for (let y = -height; y < 0; y += 0.075) k.box("wood", [-0.14, y, 0.006], [0.14, y + 0.05, 0.026], "#28312c");
    }, 0, loose > 0.7 && side < 0 ? 0.12 : 0);
  }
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
