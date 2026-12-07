import type { Link, Room, WindowSpec } from "./house";
import type { Kit } from "./kit";
import { MARK } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** How far out from a wall's middle its face is, and a mark off that face. */
const HALF_WALL = 0.1;
const OFF = 0.004;

/**
 * Years of use and neglect, the same in every room of both places: damp come in under the windows and dried to a tide line,
 * dirt settled in the floor's corners where nobody swept, and the wall gone grey round each light switch from hands (that one's
 * the switch's own, `LightSwitch`). Faint: noticed under the flashlight, never a pattern across the house.
 */
export function wear(kits: Map<Room, Kit>, windows: WindowSpec[], openings: Link[]) {
  // Doorways, archways and windows down to the floor: a corner's dirt isn't put where one of them is, or it hangs in the gap.
  const gaps = [...openings.map((o) => ({ x: o.point.x, z: o.point.z, width: o.width })), ...windows.filter((w) => w.sill < 0.3)];
  /** Whether the wall along x at `z` (or along z at `x`) is open within `reach` of the corner at `from`. */
  const isOpen = (along: "x" | "z", at: number, from: number, reach: number) =>
    gaps.some((g) => {
      const [across, on] = along === "x" ? [g.z, g.x] : [g.x, g.z];
      return Math.abs(across - at) < HALF_WALL + 0.05 && Math.abs(on - from) - g.width / 2 < reach + 0.05;
    });
  for (const w of windows) {
    const k = kits.get(w.room);
    if (!k || w.sill < 0.4 || Math.random() < 0.3) continue;
    const yaw = Math.atan2(w.inward.x, w.inward.z);
    k.place([w.x + w.inward.x * (HALF_WALL + OFF), 0, w.z + w.inward.z * (HALF_WALL + OFF)], yaw, () => {
      // Down from the sill, wider than the window or not, and sometimes gone to mould where it pooled at the skirting.
      const [width, deep] = [w.width * rand(0.8, 1.3), Math.min(w.sill - 0.12, rand(0.35, 0.75))];
      k.picture("mark", MARK.tide, [rand(-0.1, 0.1), w.sill - deep / 2 - 0.02, 0], Math.random() < 0.5 ? width : -width, deep);
      if (Math.random() < 0.35) k.picture("mark", MARK.mold, [rand(-0.3, 0.3) * w.width, 0.18, 0.001], rand(0.3, 0.5), rand(0.2, 0.3));
    });
  }
  for (const [room, k] of kits) {
    const corners: [number, number][] = [[room.minX, room.minZ], [room.maxX, room.minZ], [room.maxX, room.maxZ], [room.minX, room.maxZ]];
    for (const [x, z] of corners) {
      if (Math.random() < 0.35) continue;
      // On both walls that meet there, low down and into the corner.
      const inX = x === room.minX ? 1 : -1;
      const inZ = z === room.minZ ? 1 : -1;
      const [w, h] = [rand(0.25, 0.45), rand(0.12, 0.2)];
      // Wall middles are half a wall out from the room's edges.
      if (!isOpen("x", z - inZ * HALF_WALL, x, w)) k.place([x + inX * (w / 2 - 0.02), 0, z + inZ * OFF], inZ > 0 ? 0 : Math.PI, () => k.picture("mark", MARK.soot, [0, h / 2 - 0.04, 0], w, h));
      if (!isOpen("z", x - inX * HALF_WALL, z, w)) k.place([x + inX * OFF, 0, z + inZ * (w / 2 - 0.02)], inX > 0 ? Math.PI / 2 : -Math.PI / 2, () => k.picture("mark", MARK.soot, [0, h / 2 - 0.04, 0], w, h));
    }
  }
}
