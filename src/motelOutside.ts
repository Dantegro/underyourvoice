import type { Vector3 } from "./babylon";
import type { DoorSpec, Outline, Room, Shell, WindowSpec } from "./house";
import type { Kit } from "./kit";
import { MARK, shade } from "./textures";
import { BARRIER } from "./house";
import { WALKWAY } from "./motelSpots";

const THICK = 0.2;
/** As `house.ts`, which imports this. */
const HEIGHT = 2.7;
const GROUND = -0.15;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** How high the roof is over the walkway (`WALKWAY` is how far it comes out). */
const EAVE = HEIGHT + 0.12;
const TRIM = "#3d3a33";
const PLYWOOD = "#7a6a4e";

/** The roof is flat, with a deep edge round it, and comes out over a walkway along the front, on posts. */
function roof(k: Kit, outline: Outline, west: number) {
  const edge = 0.45;
  for (const r of Object.values(outline)) {
    k.box("matte", [r.minX - 0.25, HEIGHT + THICK, r.minZ - 0.25], [r.maxX + 0.25, HEIGHT + THICK + 0.12, r.maxZ + 0.25], "#2a2826");
    // The fascia, all the way round, which is what's seen of it from the ground.
    for (const [x1, z1, x2, z2] of [
      [r.minX - 0.27, r.minZ - 0.27, r.maxX + 0.27, r.minZ - 0.25],
      [r.minX - 0.27, r.maxZ + 0.25, r.maxX + 0.27, r.maxZ + 0.27],
      [r.minX - 0.27, r.minZ - 0.25, r.minX - 0.25, r.maxZ + 0.25],
      [r.maxX + 0.25, r.minZ - 0.25, r.maxX + 0.27, r.maxZ + 0.25],
    ]) k.box("wood", [x1, HEIGHT + THICK - 0.2, z1], [x2, HEIGHT + THICK + edge - 0.2, z2], TRIM);
  }
  // Over the walkway, the length of the units and reception: thin, on steel posts.
  const [from, to] = [west - THICK, 2.7];
  k.box("matte", [from - 0.1, EAVE, -WALKWAY - 0.1], [to, EAVE + 0.1, -THICK], "#4c4943");
  k.box("wood", [from - 0.12, EAVE - 0.18, -WALKWAY - 0.12], [to, EAVE + 0.14, -WALKWAY - 0.1], TRIM);
  for (let x = from + 0.1; x < to; x += 3.6) {
    k.solid("post", [x - 0.04, GROUND, -WALKWAY + 0.06], [x + 0.04, EAVE, -WALKWAY + 0.14]);
    k.box("shiny", [x - 0.04, GROUND, -WALKWAY + 0.06], [x + 0.04, EAVE, -WALKWAY + 0.14], "#3a3c3d");
    // Rust running down from the top.
    k.box("matte", [x - 0.042, EAVE - rand(0.4, 1.2), -WALKWAY + 0.058], [x + 0.042, EAVE - 0.05, -WALKWAY + 0.142], "#4a3424");
  }
}

/** Where the sign's VACANCY is, on the face toward the road and the one toward the motel: what lights (`motelLife.ts`). */
export const VACANCY: { front: Vector3; back: Vector3 }[] = [];
/** Units whose window is boarded over outside: no car's lights come in at it (`motelLife.ts`). */
export const BOARDED = new Set<Room>();

/** A sign on a pole by the road: the name gone from it, VACANCY under it, which is all that ever lit. */
function sign(k: Kit, x: number, z: number) {
  k.place([x, GROUND, z], 0.25, () => {
    VACANCY.push({ front: k.toWorld([0, 3.95, -0.166]), back: k.toWorld([0, 3.95, 0.156]) });
    k.solid("pole", [-0.11, 0, -0.11], [0.11, 6.2, 0.11]);
    k.rod("shiny", [0, 0, 0], [0, 6.2, 0], 0.22, "#3c3a36");
    k.box("shiny", [-1.6, 4.6, -0.2], [1.6, 6.4, 0.2], "#5a4a2a");
    k.box("matte", [-1.5, 4.7, -0.21], [1.5, 6.3, -0.2], "#2c2620");
    k.box("matte", [-1.5, 4.7, 0.2], [1.5, 6.3, 0.21], "#2c2620");
    // The arrow that pointed in, its bulbs.
    for (let i = 0; i < 9; i++) k.ball("shiny", [-1.4 + i * 0.32, 4.55, -0.22], 0.07, "#6a6455");
    k.box("shiny", [-1.1, 3.6, -0.15], [1.1, 4.3, 0.15], "#4a4438");
    k.box("matte", [-1.0, 3.68, -0.16], [1.0, 4.22, -0.15], "#1a1816");
    k.picture("mark", MARK.scratches, [0, 5.5, -0.215], 2.6, 1.2);
  });
}

/** What's outside the motel: its roof and walkway, the units' doors boarded over, the lot and the sign. */
export function buildMotelOutside(shell: Shell, fence: Kit, outline: Outline, windows: WindowSpec[], frontDoor: DoorSpec, units: Room[]) {
  const { outdoors: k, visibleBox, porch } = shell;
  const west = units.at(-1)!.minX;
  roof(k, outline, west);
  // The walkway, a step's worth over the lot, the length of the units and reception.
  visibleBox("porch", [west - THICK, -THICK, -WALKWAY], [2.7, 0, -THICK / 2], porch, []);
  visibleBox("porch", [-0.8, -THICK, -WALKWAY - 0.3], [0.8, -0.075, -WALKWAY], porch, []);
  for (const u of units) {
    // Its door onto the walkway, its number, and the board nailed over it.
    k.place([u.minX + 0.35, 0, -THICK], Math.PI, () => {
      k.box("wood", [-0.95, 0, -0.01], [0, 2.08, 0.03], "#4f3a2a");
      k.box("wood", [-1.02, 0, -0.01], [0.07, 2.16, 0.0], TRIM);
      k.box("wood", [-1.0, 0.05, 0.03], [0.05, 2.12, 0.05], PLYWOOD);
      for (const y of [0.2, 1.1, 1.95]) for (const x of [-0.9, -0.05]) k.ball("shiny", [x, y, 0.052], 0.018, "#3a3530");
      k.picture("mark", MARK.tally, [-0.45, 1.3, 0.052], 0.5, 0.5);
      k.box("shiny", [-0.62, 1.68, 0.052], [-0.28, 1.86, 0.058], "#8a7a4a");
    });
  }
  // Boarded windows on some of the units, from the outside.
  for (const w of windows) {
    if (!units.includes(w.room) || Math.random() < 0.6) continue;
    BOARDED.add(w.room);
    k.box("wood", [w.x - w.width / 2 - 0.08, w.sill - 0.05, -THICK - 0.05], [w.x + w.width / 2 + 0.08, w.top + 0.05, -THICK - 0.02], shade(PLYWOOD, rand(0.85, 1.05)));
  }
  // The lot: tarmac in front, gone to cracks, with the lines of the bays still on it.
  fence.box("matte", [west - 4, GROUND, -9], [11, GROUND + 0.012, -WALKWAY - 0.3], "#2a2a29");
  for (let x = west + 1.5; x < 2; x += 3.6) fence.box("matte", [x, GROUND + 0.012, -7.5], [x + 0.1, GROUND + 0.016, -WALKWAY - 1], "#6a6758");
  for (let i = 0; i < 14; i++) fence.flat("mark", MARK.crack, [rand(west - 2, 10), GROUND + 0.014, rand(-8.8, -3)], rand(1, 2.5), rand(1, 2.5), rand(0, 6));
  sign(fence, 8.5, -7.6);
  // A chain across the way in, between two posts, sagging.
  // Solid only to the player: it stops them, not what's seen.
  fence.solid(BARRIER, [3.14, GROUND, -8.86], [7.26, GROUND + 0.9, -8.74]);
  for (const x of [3.2, 7.2]) fence.box("shiny", [x - 0.06, GROUND, -8.86], [x + 0.06, GROUND + 0.9, -8.74], "#4a4a46");
  for (let i = 0; i < 20; i++) {
    const [a, b] = [i / 20, (i + 1) / 20];
    const y = (t: number) => GROUND + 0.8 - 0.35 * 4 * t * (1 - t);
    fence.rod("shiny", [3.2 + 4 * a, y(a), -8.8], [3.2 + 4 * b, y(b), -8.8], 0.02, "#2c2a28");
  }
  void frontDoor;
}
