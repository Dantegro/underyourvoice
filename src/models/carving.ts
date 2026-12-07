import { Vector3, type Scene } from "../babylon";
import type { Part } from "../glb";
import { lumps, type Field } from "../sculpt";
import { fromField } from "./shape";

/** Straight lines between points, x against y, read off at `x` (clamped at the ends). */
function along(points: [number, number][], x: number) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) {
      // Eased, so the outline curves rather than kinks.
      const t = (x - x0) / (x1 - x0);
      return y0 + (y1 - y0) * t * t * (3 - 2 * t);
    }
  }
  return points.at(-1)![1];
}

/** A flat outline `d2` (negative inside) made `half` thick about z, its edges rounded by `round`. */
function slab(d2: number, z: number, half: number, round: number) {
  const a = d2 + round;
  const b = Math.abs(z) - half + round;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
}

/** A round bar from a to b, `ra` thick at a and `rb` at b. */
function capsule(p: Vector3, a: Vector3, b: Vector3, ra: number, rb: number) {
  const ab = b.subtract(a);
  const t = Math.max(0, Math.min(1, Vector3.Dot(p.subtract(a), ab) / ab.lengthSquared()));
  return Vector3.Distance(p, a.add(ab.scale(t))) - (ra + (rb - ra) * t);
}

/** Half how wide the splat is, up it (as the polygon in `chair` had it), and the crest rail's top, out from the middle. */
const SPLAT: [number, number][] = [[0.47, 0.036], [0.53, 0.05], [0.585, 0.03], [0.64, 0.05], [0.7, 0.066], [0.765, 0.046], [0.845, 0.07]];
const CREST: [number, number][] = [[0, 0.968], [0.018, 0.966], [0.04, 0.945], [0.09, 0.935], [0.12, 0.912], [0.16, 0.915], [0.176, 0.885]];
const BACK = -0.189;

/**
 * The back of the dining chair, as `chair` in furniture.ts puts it between its posts: a vase-shaped splat bowed back in the
 * middle, and over it the crest rail rising to a carved shell, a bead along its foot.
 */
export function chairBack(scene: Scene, cell: number, within: number): Part[] {
  const splat: Field = (p) => {
    const t = Math.max(0, Math.min(1, (p.y - 0.47) / 0.375));
    const bow = -0.008 * Math.sin(Math.PI * t);
    const d2 = Math.max(Math.abs(p.x) - along(SPLAT, p.y), 0.46 - p.y, p.y - 0.86);
    return slab(d2, p.z - BACK - bow, 0.0105, 0.004);
  };
  const rail: Field = (p) => {
    const x = Math.abs(p.x);
    const d2 = Math.max(x - 0.176, 0.835 - p.y, p.y - along(CREST, x));
    let d = slab(d2, p.z - BACK, 0.013, 0.005);
    // The shell in the middle: lobes fanning up from a point under it, cut into its face.
    const dx = p.x;
    const dy = p.y - 0.872;
    const r = Math.hypot(dx, dy);
    if (r < 0.075 && dy > -0.01 && p.z > BACK) {
      const angle = Math.atan2(dx, Math.max(dy, 0.001));
      const lobes = 0.5 + 0.5 * Math.cos(angle * 11);
      d += 0.0022 * lobes * Math.min(1, r / 0.02) * Math.min(1, (0.075 - r) / 0.012);
    }
    // A bead along the foot of it, standing out in front.
    const bead = Math.hypot(p.y - 0.848, p.z - (BACK + 0.013)) - 0.006;
    return Math.min(d, Math.max(bead, x - 0.17));
  };
  const field: Field = (p) => Math.min(splat(p), rail(p)) + 0.0003 * lumps(p, 0.02);
  // The splat a shade darker than the rail, as it was; the shell's hollows darker still.
  const paint = (p: Vector3) => {
    const s = p.y < 0.836 ? 0.92 : 1;
    return [s, s, s];
  };
  return [fromField(scene, "wood", field, paint, new Vector3(-0.2, 0.45, BACK - 0.035), new Vector3(0.2, 0.99, BACK + 0.035), cell, within)];
}

/** The panels of a wardrobe door, low and high, as `furnish.ts` has them: x across it, y up. */
const PANELS: [number, number][] = [[0.2, 0.86], [1, 1.82]];

/**
 * The wardrobe's left door, hinged at x = 0, its face at z = 0.025: stiles and rails flush, each panel sunk behind a rounded
 * moulding with its middle raised and bevelled off toward its edges. Mirrored, the right door.
 */
export function wardrobeDoor(scene: Scene, cell: number, within: number): Part[] {
  // How high the face is at a point: flush on the stiles, down a quarter round into the sunk edge of a panel, then up a bevel
  // onto its raised middle.
  const face = (x: number, y: number) => {
    let top = 0.025;
    for (const [y1, y2] of PANELS) {
      const inside = Math.min(x - 0.09, 0.455 - x, y - y1, y2 - y);
      if (inside < 0) continue;
      if (inside < 0.012) top = 0.013 + Math.sqrt(0.012 ** 2 - inside ** 2);
      else if (inside < 0.025) top = 0.012;
      else if (inside < 0.06) top = 0.012 + 0.018 * ((inside - 0.025) / 0.035);
      else top = 0.03;
    }
    return top;
  };
  const field: Field = (p) => {
    const outline = Math.max(-p.x, p.x - 0.545, 0.1 - p.y, p.y - 1.92);
    return Math.max(outline, -p.z, (p.z - face(p.x, p.y)) * 0.7) + 0.0002 * lumps(p, 0.03);
  };
  const paint = (p: Vector3) => {
    for (const [y1, y2] of PANELS) {
      const inside = Math.min(p.x - 0.09, 0.455 - p.x, p.y - y1, y2 - p.y);
      if (inside > 0.06) return [1.08, 1.08, 1.08];
      if (inside > 0) return [0.85, 0.85, 0.85];
    }
    return [1, 1, 1];
  };
  return [fromField(scene, "wood", field, paint, new Vector3(-0.01, 0.09, -0.01), new Vector3(0.555, 1.93, 0.045), cell, within)];
}

/** Points along a scroll: an arc winding in, from `start` round by `turn` radians, `r0` across shrinking to `r1`. */
function scroll(cx: number, cy: number, r0: number, r1: number, start: number, turn: number, count = 22) {
  const points: Vector3[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const r = r0 + (r1 - r0) * t;
    const a = start + turn * t;
    points.push(new Vector3(cx + r * Math.cos(a), cy + r * Math.sin(a), 0));
  }
  return points;
}

/** The crest board's top edge, out from the middle: highest over the cartouche, dipping, then up to an ear at each end. */
const CREST_TOP: [number, number][] = [[0, 0.2], [0.07, 0.195], [0.15, 0.165], [0.27, 0.13], [0.42, 0.11], [0.52, 0.115], [0.57, 0.07]];

/**
 * What's carved over the wardrobe's doors, standing on its top at y = 0 and its back at z = 0: a shaped board, highest in the
 * middle, with a cartouche on it under a raised rim and C-scrolls either side in low relief, each running out into a curl.
 */
export function wardrobeCrest(scene: Scene, cell: number, within: number): Part[] {
  const outline = (p: Vector3) => Math.max(Math.abs(p.x) - 0.575, -p.y, p.y - along(CREST_TOP, Math.abs(p.x)));
  const runs: { points: Vector3[]; r0: number; r1: number }[] = [];
  for (const side of [-1, 1]) {
    // From beside the cartouche, over and down, winding in.
    runs.push({ points: scroll(side * 0.25, 0.075, 0.045, 0.012, side > 0 ? Math.PI * 0.9 : Math.PI * 0.1, side > 0 ? -1.7 * Math.PI : 1.7 * Math.PI), r0: 0.011, r1: 0.005 });
    runs.push({ points: scroll(side * 0.45, 0.06, 0.025, 0.007, side > 0 ? Math.PI * 0.6 : Math.PI * 0.4, side > 0 ? -1.6 * Math.PI : 1.6 * Math.PI), r0: 0.008, r1: 0.004 });
  }
  const relief = (p: Vector3) => {
    let d = Infinity;
    // Flattened toward the board, so they're carved in it rather than stuck on.
    const q = new Vector3(p.x, p.y, (p.z - 0.027) * 1.5);
    for (const { points, r0, r1 } of runs) {
      for (let i = 0; i < points.length - 1; i++) {
        const t0 = i / (points.length - 1);
        const t1 = (i + 1) / (points.length - 1);
        d = Math.min(d, capsule(q, points[i], points[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1));
      }
    }
    return d / 1.5;
  };
  const cartouche: Field = (p) => {
    const e = Math.hypot(p.x / 0.075, (p.y - 0.1) / 0.065) - 1;
    const body = slab(e * 0.06, p.z - 0.022, 0.012, 0.008);
    const rim = Math.abs(e + 0.15) * 0.06 - 0.005;
    return Math.min(body, slab(rim, p.z - 0.034, 0.005, 0.004));
  };
  const field: Field = (p) => {
    const board = slab(outline(p), p.z - 0.011, 0.011, 0.004);
    const carved = Math.max(Math.min(relief(p), cartouche(p)), outline(p) - 0.004);
    return Math.max(Math.min(board, carved), -p.z, -p.y) + 0.0004 * lumps(p, 0.012);
  };
  const paint = (p: Vector3) => {
    const s = p.z > 0.026 ? 1.12 : 0.9;
    return [s, s, s];
  };
  return [fromField(scene, "wood", field, paint, new Vector3(-0.6, -0.005, -0.005), new Vector3(0.6, 0.22, 0.05), cell, within)];
}
