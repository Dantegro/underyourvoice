import { Vector3, type Scene } from "../babylon";
import type { Part } from "../glb";
import { lumps, type Field } from "../sculpt";
import { fromField } from "./shape";

/** A box with rounded edges about `middle`, `half` each way. */
function roundBox(middle: Vector3, half: Vector3, round: number): Field {
  return (p) => {
    const qx = Math.abs(p.x - middle.x) - half.x + round;
    const qy = Math.abs(p.y - middle.y) - half.y + round;
    const qz = Math.abs(p.z - middle.z) - half.z + round;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
}

/** Where the glass is, across and up, and its middle: as `television` in motelFurnish.ts has the screen's light. */
const GLASS = { x: -0.05, y: 0.71, w: 0.215, h: 0.185 };
/** The front of the cabinet, and how far the glass comes out of the bezel at its middle. */
const FRONT = 0.5;
const BULGE = 0.022;

/**
 * A box television of the seventies, as `television` in motelFurnish.ts stands it on its legs: back at z = 0, the floor of its
 * legs at y = 0. The cabinet is veneer with its corners rounded, its back tapering to the tube; the glass is curved, set in a
 * dark bezel, with a speaker's slots beside it. The knobs and aerial stay drawn by the kit.
 */
export function television(scene: Scene, cell: number, within: number): Part[] {
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const front = roundBox(v(0, 0.7, 0.36), v(0.32, 0.28, 0.14), 0.03);
  // The back, narrower the further back it goes, as the tube's case does.
  const back = (p: Vector3) => {
    const t = Math.max(0, Math.min(1, (0.24 - p.z) / 0.22));
    const shrink = 1 - 0.3 * t;
    const q = v(p.x / shrink, 0.7 + (p.y - 0.7) / shrink, p.z);
    return roundBox(v(0, 0.7, 0.14), v(0.3, 0.26, 0.12), 0.05)(q) * shrink;
  };
  // The well the glass sits in, and the slots of the speaker.
  const well = roundBox(v(GLASS.x, GLASS.y, FRONT), v(GLASS.w + 0.022, GLASS.h + 0.02, 0.03), 0.03);
  const slots: Field = (p) => {
    if (p.x < 0.19 || p.x > 0.3 || p.y < 0.53 || p.y > 0.68) return 1;
    const row = Math.abs(((p.y - 0.53) % 0.025) - 0.0125) - 0.006;
    return Math.max(row, Math.abs(p.x - 0.245) - 0.045, FRONT - 0.012 - p.z);
  };
  const cabinet: Field = (p) => {
    const body = Math.min(front(p), back(p));
    return Math.max(body, -well(p), -slots(p)) + 0.0004 * lumps(p, 0.05);
  };
  // A little worn pale along the top edge, and black down in the well round the glass.
  const paint = (p: Vector3) => {
    const s = well(p) < 0.004 ? 0.12 : p.y > 0.95 ? 1.12 : 1;
    return [s, s, s];
  };
  // The bezel round the glass, black plastic standing a few millimetres proud of the veneer, its own part so its edge is sharp.
  const ring = roundBox(v(GLASS.x, GLASS.y, FRONT - 0.01), v(GLASS.w + 0.045, GLASS.h + 0.042, 0.014), 0.012);
  const bezel: Field = (p) => Math.max(ring(p), -well(p));
  // The glass: a rounded oblong, curved out in the middle.
  const glass: Field = (p) => {
    const u = Math.min(1, Math.abs(p.x - GLASS.x) / GLASS.w);
    const w = Math.min(1, Math.abs(p.y - GLASS.y) / GLASS.h);
    const face = FRONT - 0.026 + BULGE * (1 - u * u) * (1 - w * w);
    const edge = roundBox(v(GLASS.x, GLASS.y, FRONT - 0.04), v(GLASS.w + 0.004, GLASS.h + 0.004, 0.04), 0.035)(v(p.x, p.y, Math.min(p.z, FRONT - 0.04)));
    return Math.max(edge, (p.z - face) * 0.9);
  };
  return [
    fromField(scene, "wood", cabinet, paint, v(-0.34, 0.4, 0), v(0.34, 1.0, 0.52), cell, within),
    fromField(scene, "matte", bezel, () => [1, 1, 1], v(-0.33, 0.47, 0.46), v(0.23, 0.95, 0.51), cell, within),
    fromField(scene, "shiny", glass, () => [1, 1, 1], v(-0.3, 0.5, 0.42), v(0.2, 0.92, 0.51), cell, within),
  ];
}
