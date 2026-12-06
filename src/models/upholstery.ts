import { Vector3, type Scene } from "../babylon";
import type { Part } from "../glb";
import { blend, lumps, type Field } from "../sculpt";
import { fromField } from "./shape";

/** How far in an arm is from the side, as `sofa` in furniture.ts has it. */
const ARM = 0.16;

/** A box with rounded edges, from one corner to the other. */
function roundBox(from: Vector3, to: Vector3, round: number): Field {
  const middle = from.add(to).scale(0.5);
  const half = to.subtract(from).scale(0.5);
  return (p) => {
    const qx = Math.abs(p.x - middle.x) - half.x + round;
    const qy = Math.abs(p.y - middle.y) - half.y + round;
    const qz = Math.abs(p.z - middle.z) - half.z + round;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
  };
}

/** A round bar from one point to another, with round ends. */
function bar(a: Vector3, b: Vector3, radius: number): Field {
  const ab = b.subtract(a);
  const length = ab.lengthSquared();
  return (p) => {
    const t = Math.max(0, Math.min(1, Vector3.Dot(p.subtract(a), ab) / length));
    return Vector3.Distance(p, a.add(ab.scale(t))) - radius;
  };
}

/** A round bar along z, flat at its ends with their edges rounded. */
function bolster(x: number, y: number, from: number, to: number, radius: number, round: number): Field {
  return (p) => {
    const across = Math.hypot(p.x - x, p.y - y) - radius + round;
    const along = Math.abs(p.z - (from + to) / 2) - (to - from) / 2 + round;
    return Math.hypot(Math.max(across, 0), Math.max(along, 0)) + Math.min(Math.max(across, along), 0) - round;
  };
}

/**
 * The stuffed part of a sofa or an armchair, as `sofa` in furniture.ts lays it out: back against z = 0, front at `depth`, the
 * floor at y = 0. Its wooden feet, rails and carving stay drawn by the kit. Cushions that bulge and have been sat in, the back
 * ones buttoned deep, and the shade of where light doesn't get to baked into it.
 */
export function upholstery(scene: Scene, width: number, depth: number, seats: number, cell: number, within: number): Part[] {
  const w = width / 2;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  // Each part, and how much darker it's dyed or worn than the seats, which are the palest: shades are saved as 0..1.
  const parts: { field: Field; shade: number; tufted?: boolean }[] = [];
  const frame = roundBox(v(-w + 0.01, 0.1, 0), v(w - 0.01, 0.32, depth - 0.03), 0.03);
  const back = blend([roundBox(v(-w + 0.01, 0.11, 0), v(w - 0.01, 0.74, 0.18), 0.04), bar(v(-w + 0.06, 0.74, 0.1), v(w - 0.06, 0.74, 0.1), 0.095)], 0.05);
  const arms = [-w, w - ARM].map((x) =>
    blend([roundBox(v(x, 0.1, 0.1), v(x + ARM, 0.55, depth - 0.005), 0.03), bolster(x + ARM / 2, 0.55, 0.08, depth + 0.004, (ARM + 0.03) / 2, 0.025)], 0.04),
  );
  parts.push({ field: frame, shade: 0.71 }, { field: blend([back, ...arms], 0.035), shade: 0.88 });

  const seat = (width - 2 * ARM) / seats;
  const buttons: Vector3[] = [];
  for (let i = 0; i < seats; i++) {
    const x0 = -w + ARM + i * seat;
    const middle = x0 + seat / 2;
    // Plumper in the middle, and sunk where somebody sat, a little to one side.
    const sat = middle + (Math.sin(i * 7.1 + width * 3) * seat) / 8;
    const cushion = roundBox(v(x0 + 0.008, 0.27, 0.19), v(x0 + seat - 0.008, 0.41, depth + 0.012), 0.04);
    parts.push({
      field: (p) => {
        const u = (p.x - middle) / (seat / 2);
        const t = (p.z - (0.19 + depth) / 2) / ((depth - 0.19) / 2);
        const plump = 0.016 * Math.max(0, 1 - u * u) * Math.max(0, 1 - t * t);
        const sunk = 0.022 * Math.exp(-(((p.x - sat) / (seat * 0.32)) ** 2) - ((p.z - (depth * 0.55 + 0.1)) / 0.2) ** 2);
        const up = Math.max(0, Math.min(1, (p.y - 0.3) / 0.1));
        return cushion(p) - (plump - sunk) * up + 0.0012 * lumps(p, 0.04);
      },
      shade: 1,
    });
    const front = roundBox(v(x0 + 0.01, 0.4, 0.13), v(x0 + seat - 0.01, 0.74, 0.25), 0.045);
    const tufts = [[0.25, 0.65], [0.75, 0.65], [0.5, 0.55], [0.25, 0.46], [0.75, 0.46]].map(([u, y]) => v(x0 + seat * u, y, 0.25));
    buttons.push(...tufts);
    parts.push({
      field: (p) => {
        const u = (p.x - middle) / (seat / 2);
        const t = (p.y - 0.57) / 0.17;
        const plump = 0.02 * Math.max(0, 1 - u * u) * Math.max(0, 1 - t * t);
        // Pulled in at each button, so the cloth between them puffs out.
        const pulled = tufts.reduce((sum, b) => sum + 0.02 * Math.exp(-((p.x - b.x) ** 2 + (p.y - b.y) ** 2) / 0.0011), 0);
        const out = Math.max(0, Math.min(1, (p.z - 0.18) / 0.06));
        return front(p) - (plump - pulled) * out + 0.001 * lumps(p, 0.03);
      },
      shade: 0.95,
      tufted: true,
    });
  }
  const buttoned = (p: Vector3) => Math.min(...buttons.map((b) => Vector3.Distance(p, b) - 0.011));
  // Where the cloth is pulled in to, less a little.
  for (const b of buttons) b.z = 0.236;
  const button: Field = (p) => {
    const near = buttons.reduce((best, b) => (Vector3.DistanceSquared(p, b) < Vector3.DistanceSquared(p, best) ? b : best), buttons[0]);
    // A flat round button, standing a little proud of where the cloth is pulled in.
    return Math.max(Math.hypot(p.x - near.x, p.y - near.y) - 0.012, Math.abs(p.z - near.z) - 0.005);
  };
  parts.push({ field: button, shade: 0.43 });

  const field: Field = (p) => Math.min(...parts.map((part) => part.field(p)));
  const paint = (p: Vector3) => {
    let best = parts[0];
    let nearest = Infinity;
    for (const part of parts) {
      const d = part.field(p);
      if (d < nearest) [nearest, best] = [d, part];
    }
    // Darker in the hollows the buttons pull in.
    const deep = best.tufted ? 1 - 0.25 * Math.max(0, 1 - Math.max(0, buttoned(p)) / 0.02) : 1;
    return [best.shade * deep, best.shade * deep, best.shade * deep];
  };
  return [fromField(scene, "cloth", field, paint, v(-w - 0.02, 0.07, -0.03), v(w + 0.02, 0.88, depth + 0.06), cell, within)];
}
