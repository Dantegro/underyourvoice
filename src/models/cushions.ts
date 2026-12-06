import { Vector3, type Scene } from "../babylon";
import type { Part } from "../glb";
import { lumps, type Field } from "../sculpt";
import { fromField } from "./shape";

/**
 * A stuffed square, `across` by `deep`, lying in x and z on y = 0 and plumpest in the middle, `plump` at most: pinched toward
 * its seam all round and rounded over it, a button pulling in its middle.
 */
function stuffed(across: number, deep: number, plump: number, pinched: number): Field {
  return (p) => {
    const u = Math.max(0, Math.min(1, p.x / across + 0.5));
    const v = Math.max(0, Math.min(1, p.z / deep + 0.5));
    const full = (Math.sin(Math.PI * u) * Math.sin(Math.PI * v)) ** pinched;
    const button = 0.35 * plump * Math.exp(-((p.x ** 2 + p.z ** 2) / 0.0006));
    // Never thinner at the seam than a few cells of the grid, or the skin there comes out ragged and dark.
    const half = Math.max(0.012, (plump * full - button) / 2);
    const outside = Math.max(Math.abs(p.x) - across / 2, Math.abs(p.z) - deep / 2);
    const [a, b, r] = [Math.abs(p.y) - half + 0.008, outside + 0.008, 0.008];
    return (Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r) * 0.8 + 0.0008 * lumps(p, 0.03);
  };
}

/** The pad tied on a dining chair's seat, as `chair` in furniture.ts puts it: on the seat at y = 0.45, a little to the front. */
export function seatPad(scene: Scene, cell: number, within: number): Part[] {
  const [across, deep] = [0.37, 0.355];
  const middle = new Vector3(0, 0.45, 0.0125);
  const pad = stuffed(across, deep, 0.07, 0.35);
  // Flat underneath, where it's sat on the wood.
  const field: Field = (p) => {
    const q = p.subtract(middle);
    return Math.max(pad(q), -q.y);
  };
  return [fromField(scene, "cloth", field, () => [1, 1, 1], new Vector3(-0.21, 0.43, -0.19), new Vector3(0.21, 0.52, 0.21), cell, within)];
}

/** A cushion to lean on, standing on its edge: in x and y about the origin, its faces toward ±z. */
export function cushion(scene: Scene, cell: number, within: number): Part[] {
  const pad = stuffed(0.38, 0.34, 0.2, 0.4);
  // Laid in x and z, stood up.
  const field: Field = (p) => pad(new Vector3(p.x, p.z, p.y));
  const paint = (p: Vector3) => {
    // Darker in the hollow where the button pulls it in.
    const deep = 1 - 0.25 * Math.exp(-((p.x ** 2 + p.y ** 2) / 0.0004));
    return [deep, deep, deep];
  };
  return [fromField(scene, "cloth", field, paint, new Vector3(-0.22, -0.2, -0.1), new Vector3(0.22, 0.2, 0.1), cell, within)];
}
