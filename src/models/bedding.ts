import { Color3, Vector3, type Scene } from "../babylon";
import type { Part } from "../glb";
import { blend, lumps, type Field } from "../sculpt";
import { fromField } from "./shape";

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * What's on the bed, as `bed` in furniture.ts lays it out: head against z = 0, foot at `length`, the top of the mattress at
 * `height`. The mattress, a blanket thrown back to below the pillows and hanging in folds over the sides, and two pillows,
 * plump in the middle and pinched at the corners, the one on the right still with the hollow of a head in it (mirrored for
 * the other). Coloured here, since there's only the one bed.
 */
export function bedding(scene: Scene, width: number, length: number, height: number, cell: number, within: number): Part[] {
  const w = width / 2;
  const colour = (hex: string) => Color3.FromHexString(hex);
  const [ticking, wool, linen] = [colour("#8f8873"), colour("#4a3a3c"), colour("#9c9580")];

  // The mattress: soft edges, a little give where it's been lain on.
  const [mx, my0, mz0, mz1] = [w - 0.03, 0.28, 0.06, length - 0.06];
  const mattress: Field = (p) => {
    const round = 0.05;
    const qx = Math.abs(p.x) - mx + round;
    const qy = Math.abs(p.y - (my0 + height) / 2) - (height - my0) / 2 + round;
    const qz = Math.abs(p.z - (mz0 + mz1) / 2) - (mz1 - mz0) / 2 + round;
    const box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
    // Only under the blanket: the sheet showing above it stays flat, for the stain on it (`bed` in furniture.ts).
    const under = smoothstep(length * 0.42, length * 0.42 + 0.15, p.z);
    const lain = 0.012 * under * Math.exp(-((p.x - 0.25) ** 2) / 0.12 - ((p.z - length * 0.55) ** 2) / 0.5) * smoothstep(height - 0.08, height, p.y);
    return box + lain + 0.0008 * lumps(p, 0.08);
  };

  // The blanket: a skin laid over the mattress and down its sides, from where it was turned back to the foot, in folds that
  // hang straight down the sides and lie flatter across the top.
  const turned = length * 0.42;
  const thick = 0.009;
  const blanket: Field = (p) => {
    const side = smoothstep(mx - 0.1, mx + 0.02, Math.abs(p.x));
    const folds = 0.012 * side * Math.sin(p.z * 23 + Math.sin(p.z * 7) * 2 + (p.x > 0 ? 1.3 : 0)) * smoothstep(0.32, height - 0.02, p.y);
    const rumple = 0.005 * (1 - side) * lumps(new Vector3(p.x, 0, p.z), 0.16);
    const over = Math.abs(mattress(p) - 0.018 - folds - rumple) - thick;
    // Cut off along the bottom of its hang, at the turned-back edge and short of the footboard.
    return Math.max(over, 0.3 - p.y + 0.015 * Math.sin(p.z * 11 + p.x), turned - p.z, p.z - (length - 0.035));
  };
  // Folded back on itself where it's turned down: a roll across the bed, thicker where it bunched.
  const roll: Field = (p) => {
    const across = Math.max(0, Math.abs(p.x) - (mx + 0.01));
    const r = 0.042 + 0.01 * Math.sin(p.x * 9) - across * 0.5;
    const dy = p.y - (height + 0.05 - across * 1.2);
    const dz = p.z - (turned + 0.03);
    return Math.max(Math.hypot(dy, dz) - r, Math.abs(p.x) - (mx + 0.06), 0.3 - p.y);
  };
  const cover = blend([blanket, roll], 0.025);

  // Pillows, the head's hollow in the one on the right.
  const pillow = (cx: number, dented: boolean): Field => {
    const [across, deep, plump] = [width * 0.4, 0.36, 0.125];
    const z0 = 0.1;
    return (p) => {
      const u = (p.x - cx) / across + 0.5;
      const v = (p.z - z0) / deep;
      // The corners stick out a little past the sides.
      const ears = 1 + 0.06 * (1 - Math.sin(Math.PI * Math.max(0, Math.min(1, v))));
      const uu = (u - 0.5) / ears + 0.5;
      const pinch = Math.sin(Math.PI * Math.max(0, Math.min(1, uu))) * Math.sin(Math.PI * Math.max(0, Math.min(1, v)));
      const head = dented ? 0.055 * Math.exp(-((uu - 0.5) ** 2 + (v - 0.55) ** 2) / 0.025) : 0;
      // Never thinner than a few cells of the grid at the edge, or the skin there comes out ragged and dark.
      const top = Math.max(0.026, plump * pinch ** 0.55 - head);
      const mid = height + 0.002 + top / 2;
      const outside = Math.max(Math.abs(uu - 0.5) * across - across / 2, Math.abs(v - 0.5) * deep - deep / 2);
      const crease = 0.0015 * Math.sin((p.x - cx) * 60 + p.z * 20) * pinch;
      // Rounded where the top meets the sides, as a seam stuffed full is.
      const [a, b, r] = [Math.abs(p.y - mid) - top / 2 + 0.012, outside + 0.012, 0.012];
      return (Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r) * 0.8 + crease + 0.001 * lumps(p, 0.03);
    };
  };
  const pillows = [pillow(-w / 2, false), pillow(w / 2, true)];

  const parts: { field: Field; color: Color3 }[] = [
    { field: mattress, color: ticking },
    { field: cover, color: wool },
    ...pillows.map((field) => ({ field, color: linen })),
  ];
  const field: Field = (p) => Math.min(...parts.map((part) => part.field(p)));
  const paint = (p: Vector3) => {
    let best = parts[0];
    let nearest = Infinity;
    for (const part of parts) {
      const d = part.field(p);
      if (d < nearest) [nearest, best] = [d, part];
    }
    // Worn paler along the top of the folds, and the ticking in faint stripes.
    const stripe = best.color === ticking ? 1 + 0.06 * Math.sign(Math.sin(p.x * 70)) : 1;
    const pale = best.color === wool ? 1 + 0.04 * lumps(p, 0.08) : 1;
    return [best.color.r * stripe * pale, best.color.g * stripe * pale, best.color.b * stripe * pale];
  };
  return [fromField(scene, "cloth", field, paint, new Vector3(-w - 0.08, 0.26, 0.04), new Vector3(w + 0.08, height + 0.16, length), cell, within)];
}
