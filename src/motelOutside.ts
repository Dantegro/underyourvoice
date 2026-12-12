import type { Vector3 } from "./babylon";
import type { DoorSpec, Outline, Room, Shell, WindowSpec } from "./house";
import type { Kit } from "./kit";
import { MARK, shade } from "./textures";
import { BARRIER } from "./house";
import { HIGHWAY, POOL, poolFloor, WALKWAY } from "./motelSpots";
import { drawnDoor } from "./furniture";
import { HIGHWAY_RUNS, line, telephonePoles } from "./yard";

const THICK = 0.2;
/** As `house.ts`, which imports this. */
const HEIGHT = 2.7;
const GROUND = -0.15;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
/** The middle of the kitchen's back door along the back wall, drawn on both faces of it. */
export const MOTEL_BACK_DOOR = 4.7;
/** The outside face of the washroom's and the laundry's back wall (`motel.ts`). */
const SHORT_BACK = 9.8;
/** How high the roof is over the walkway (`WALKWAY` is how far it comes out). */
const EAVE = HEIGHT + 0.12;
const TRIM = "#3d3a33";
const PLYWOOD = "#7a6a4e";
const GUTTER = "#4c4d4a";
const BRASS = "#7a6a40";

/** What's left of from..to once each of `taken` is cut out of it. */
function left(from: number, to: number, taken: [number, number][]) {
  let spans: [number, number][] = [[from, to]];
  for (const [a, b] of taken) spans = spans.flatMap(([x1, x2]): [number, number][] => (b <= x1 || a >= x2 ? [[x1, x2]] : [[x1, Math.min(x2, a)], [Math.max(x1, b), x2]])).filter(([x1, x2]) => x2 - x1 > 0.01);
  return spans;
}

/** The roof is flat, with a deep edge round it, and comes out over a walkway along the front, on posts. */
function roof(k: Kit, outline: Outline, west: number) {
  const [from, to] = [west - THICK, 2.7];
  flatRoof(k, outline, [from, to]);
  walkway(k, from, to);
}

/**
 * A flat roof over every part of the outline with a deep edge round the outside of it, as the motel's and the garage's are.
 * `open` is where along the front something else comes out from under it (the motel's walkway), and no edge hangs there.
 */
export function flatRoof(k: Kit, outline: Outline, open?: [number, number]) {
  const edge = 0.45;
  // Each part of the building's, a little past its walls. They lie over one another, and two slabs in one place flicker
  // (2026-12-09): the roof is laid in strips, each drawn once.
  const parts = Object.values(outline).map((r) => ({ x1: r.minX - 0.25, x2: r.maxX + 0.25, z1: r.minZ - 0.25, z2: r.maxZ + 0.25 }));
  const cuts = [...new Set(parts.flatMap((r) => [r.x1, r.x2]))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [x1, x2] = [cuts[i], cuts[i + 1]];
    const over = parts.filter((r) => r.x1 <= x1 && r.x2 >= x2).sort((a, b) => a.z1 - b.z1);
    let done = -Infinity;
    for (const r of over) {
      if (r.z2 <= done) continue;
      k.box("matte", [x1, HEIGHT + THICK, Math.max(r.z1, done)], [x2, HEIGHT + THICK + 0.12, r.z2], "#2a2826");
      done = r.z2;
    }
  }
  // The fascia, round the outside of all of it and not through the middle, which is what's seen of it from the ground. Not
  // along the walkway's roof either, which it hung down through.
  const [low, high] = [HEIGHT + THICK - 0.2, HEIGHT + THICK + edge - 0.2];
  // Each line of fascia drawn once: two parts with an edge in common each drew it, in the same place.
  const laid = new Map<string, [number, number][]>();
  const once = (line: string, from: number, to: number, inside: [number, number][]) => {
    const done = laid.get(line) ?? [];
    const spans = left(from, to, [...inside, ...done]);
    laid.set(line, [...done, ...spans]);
    return spans;
  };
  for (const r of parts) {
    const others = parts.filter((o) => o !== r);
    for (const z of [r.z1, r.z2]) {
      const inside: [number, number][] = others.filter((o) => o.z1 < z - 0.001 && o.z2 > z + 0.001).map((o) => [o.x1, o.x2]);
      if (open && z === r.z1 && Math.abs(z + THICK + 0.25) < 0.01) inside.push([open[0] - 0.1, open[1]]);
      const [z1, z2] = z === r.z1 ? [z - 0.02, z] : [z, z + 0.02];
      for (const [x1, x2] of once(`z${z1}`, r.x1 - 0.02, r.x2 + 0.02, inside)) {
        k.box("wood", [x1, low, z1], [x2, high, z2], TRIM);
        // Along the back, a gutter, and a pipe down its east end to the ground: at the west end of the motel's, the wall is
        // further in than the roof's edge, and a pipe there stood off it in the air.
        if (z !== r.z2 || x2 - x1 < 1) continue;
        k.rod("shiny", [x1 + 0.05, low + 0.05, z2 + 0.06], [x2 - 0.05, low + 0.05, z2 + 0.06], 0.1, GUTTER, 0.1, 10);
        for (const x of [x2 - 0.25]) {
          const wall = z - 0.25 + 0.08;
          k.rod("shiny", [x, low + 0.03, z2 + 0.06], [x, low - 0.25, wall], 0.07, GUTTER, 0.07, 8);
          k.rod("shiny", [x, low - 0.25, wall], [x, GROUND + 0.1, wall], 0.07, GUTTER, 0.07, 8);
          k.rod("shiny", [x, GROUND + 0.1, wall], [x, GROUND + 0.02, wall + 0.18], 0.075, GUTTER, 0.075, 8);
        }
      }
    }
    for (const x of [r.x1, r.x2]) {
      const inside: [number, number][] = others.filter((o) => o.x1 < x - 0.001 && o.x2 > x + 0.001).map((o) => [o.z1, o.z2]);
      const [x1, x2] = x === r.x1 ? [x - 0.02, x] : [x, x + 0.02];
      for (const [z1, z2] of once(`x${x1}`, r.z1, r.z2, inside)) k.box("wood", [x1, low, z1], [x2, high, z2], TRIM);
    }
  }
}

function walkway(k: Kit, from: number, to: number) {
  // Over the walkway, the length of the units and reception: thin, on steel posts.
  // Its top is the underside of the roof it comes out from: 2 cm higher, the two ran through each other.
  k.box("matte", [from - 0.1, EAVE, -WALKWAY - 0.1], [to, HEIGHT + THICK, -THICK], "#6a655a");
  k.box("wood", [from - 0.12, EAVE - 0.18, -WALKWAY - 0.12], [to, EAVE + 0.14, -WALKWAY - 0.1], TRIM);
  // Its underside in boards on joists, water-stained, and a light in a dish between each pair of posts, all of them dead.
  for (let x = from + 0.3; x < to - 0.1; x += 0.6) k.box("wood", [x - 0.025, EAVE - 0.07, -WALKWAY - 0.1], [x + 0.025, EAVE, -THICK], shade("#5a5246", rand(0.85, 1.1)));
  for (let i = 0; i < 9; i++) k.place([rand(from + 1, to - 1), EAVE - 0.002, rand(-WALKWAY + 0.4, -0.6)], 0, () => k.picture("mark", Math.random() < 0.5 ? MARK.stain : MARK.mold, [0, 0, 0], rand(0.6, 1.4), rand(0.5, 1)), Math.PI / 2);
  for (let x = from + 1.9; x < to - 0.5; x += 3.6) {
    k.cylinder("shiny", [x, EAVE - 0.11, -WALKWAY / 2 - 0.1], 0.11, 0.3, "#3a3934", 0.26, 18);
    k.lathe("shiny", [x, EAVE - 0.17, -WALKWAY / 2 - 0.1], [[0, 0.001], [0.02, 0.12], [0.05, 0.2], [0.06, 0.24]], "#7d7a6e", 18);
  }
  // A mansard of shingles along the front, hiding the flat roof from the lot as they did: square slabs, it was a shed from there.
  const [y0, z0] = [EAVE + 0.14, -WALKWAY - 0.12];
  const [rise, back] = [0.78, 0.42];
  const pitch = -Math.atan2(rise, back);
  const run = Math.hypot(rise, back);
  k.place([0, y0, z0], 0, () => k.box("shingle", [from - 0.14, 0, 0], [to + 0.02, 0.06, run], "#ffffff"), pitch);
  k.box("wood", [from - 0.16, y0 + rise - 0.01, z0 + back - 0.02], [to + 0.04, y0 + rise + 0.05, z0 + back + 0.14], TRIM);
  for (const x of [from - 0.14, to + 0.02]) k.place([x, 0, 0], Math.PI / 2, () => k.polygon("wood", [[-z0, y0], [-z0 - back, y0 + rise], [-z0 - back - 0.12, y0 + rise], [-z0 - back - 0.12, y0]], TRIM));
  // The gutter along its foot, and a pipe down every other post, to the lot.
  k.rod("shiny", [from - 0.14, EAVE + 0.12, z0 - 0.06], [to + 0.02, EAVE + 0.12, z0 - 0.06], 0.1, GUTTER, 0.1, 10);
  for (let x = from + 0.1; x < to; x += 7.2) {
    const px = x + 0.12;
    k.rod("shiny", [px, EAVE + 0.1, z0 - 0.06], [px, GROUND + 0.12, z0 - 0.06], 0.07, GUTTER, 0.07, 8);
    k.rod("shiny", [px, GROUND + 0.12, z0 - 0.06], [px, GROUND + 0.02, z0 - 0.26], 0.075, GUTTER, 0.075, 8);
    k.solid("pipe", [px - 0.04, GROUND, z0 - 0.1], [px + 0.04, EAVE, z0 - 0.02]);
  }
  for (let x = from + 0.1; x < to; x += 3.6) {
    k.solid("post", [x - 0.04, GROUND, -WALKWAY + 0.06], [x + 0.04, EAVE, -WALKWAY + 0.14]);
    // Painted once, a brown that was meant to go with the sign (2026-12-10): bare grey steel, each the same, read as sticks.
    k.box("matte", [x - 0.04, GROUND, -WALKWAY + 0.06], [x + 0.04, EAVE, -WALKWAY + 0.14], "#4f4232");
    // Rust running down from the top, and up from the foot where the rain stands.
    k.box("matte", [x - 0.042, EAVE - rand(0.4, 1.2), -WALKWAY + 0.058], [x + 0.042, EAVE - 0.05, -WALKWAY + 0.142], "#4a3424");
    k.box("matte", [x - 0.042, GROUND, -WALKWAY + 0.058], [x + 0.042, GROUND + rand(0.15, 0.45), -WALKWAY + 0.142], "#3b2a1d");
    // Bolted down through a plate, and to the beam by a bracket.
    k.box("shiny", [x - 0.09, GROUND, -WALKWAY + 0.01], [x + 0.09, GROUND + 0.012, -WALKWAY + 0.19], "#2e2a26");
    for (const side of [-1, 1]) k.cylinder("shiny", [x + side * 0.065, GROUND + 0.012, -WALKWAY + 0.1], 0.016, 0.03, "#2a2622");
    k.box("shiny", [x - 0.06, EAVE - 0.24, -WALKWAY + 0.04], [x + 0.06, EAVE - 0.18, -WALKWAY + 0.16], "#332d27");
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

/** How far the highway runs each way, out past the trees and into the fog. */
const ROAD_X = [-HIGHWAY_RUNS, HIGHWAY_RUNS];
/** The stretch in front of the lot, where it's patched. */
const PATCHED = [-88, 78];

/**
 * The highway past the lot: two lanes of old asphalt, worn lines, gravel either side, and the poles along the far side with a
 * line across to the office. Nothing here casts the moon's shadow (the yard's kit), so it can run as far as it likes.
 */
export function highway(k: Kit, west: number, east = 11, wire: [number, number, number] = [2.7, EAVE + 0.1, -WALKWAY - 0.12]) {
  const { near, far, middle } = HIGHWAY;
  const [from, to] = ROAD_X;
  const GRAVEL = "#3a3731";
  // Gravel on both sides, and wide in front of the lot, where cars pulled off: the police car is on it.
  k.box("matte", [from, GROUND, near], [to, GROUND + 0.008, near + 0.9], GRAVEL);
  k.box("matte", [west - 4, GROUND, near + 0.9], [east, GROUND + 0.008, -9], GRAVEL);
  k.box("matte", [from, GROUND, far - 0.9], [to, GROUND + 0.008, far], GRAVEL);
  for (let i = 0; i < 40; i++) {
    const [x, z] = [rand(west - 4, east), rand(near + 0.1, -9.1)];
    // Each a hair higher than the last few: laid at one height, those that overlapped flickered through each other.
    k.box("matte", [x, GROUND + 0.008, z], [x + rand(0.2, 0.9), GROUND + 0.01 + (i % 8) * 0.0003, z + rand(0.1, 0.4)], shade(GRAVEL, rand(0.75, 1.2)));
  }
  k.box("matte", [from, GROUND, far], [to, GROUND + 0.012, near], "#262625");
  // Patched, in darker squares, and the patches cracked again.
  for (let i = 0; i < 18; i++) {
    const [x, z, w, d] = [rand(PATCHED[0] + 10, PATCHED[1] - 10), rand(far + 0.3, near - 1.5), rand(0.8, 3), rand(0.6, 1.4)];
    k.box("matte", [x, GROUND + 0.012, z], [x + w, GROUND + 0.014 + (i % 5) * 0.0003, z + d], shade("#262625", rand(0.7, 0.85)));
  }
  for (let i = 0; i < 24; i++) k.flat("mark", MARK.crack, [rand(west - 12, 20), GROUND + 0.0165, rand(far + 0.4, near - 0.4)], rand(1.2, 3), rand(1.2, 3), rand(0, 6));
  // A dashed line down the middle, yellow gone to mustard, and white along the edges where it hasn't worn off.
  for (let x = from; x < to; x += 9) if (Math.random() > 0.08) k.box("matte", [x, GROUND + 0.012, middle - 0.05], [x + 3, GROUND + 0.016, middle + 0.05], shade("#7a6a3a", rand(0.75, 1)));
  for (const z of [near - 0.2, far + 0.2]) {
    for (let x = from; x < to; x += 4) {
      if (Math.random() < 0.3) continue;
      k.box("matte", [x, GROUND + 0.012, z - 0.05], [x + rand(1.5, 4), GROUND + 0.016, z + 0.05], shade("#6c6a62", rand(0.7, 1)));
    }
  }
  telephonePoles(k);
  // The one across from the office, and its line over the road to the corner of the roof.
  line(k, [wire[0] - 3.7, GROUND + 6.75, far - 1.6], wire, 1.2);
}

/** Where the lot's one lamp is, on its pole at the front of the lot: the glass under its head (`motelLife.ts` lights it). */
export const LOT_LAMP = { x: -4.5, z: -8.3, reach: 1.8, top: 6.6 };

/** The lamp over the lot: a cobra head on an arm off a steel pole, its glass gone brown. Its light is `LotLamp`'s. */
function lotLamp(k: Kit) {
  const { x, z, reach, top } = LOT_LAMP;
  k.solid("pole", [x - 0.1, GROUND, z - 0.1], [x + 0.1, GROUND + top, z + 0.1]);
  k.rod("shiny", [x, GROUND, z], [x, GROUND + top, z], 0.17, "#3c3d3b", 0.11, 10);
  k.box("matte", [x - 0.2, GROUND, z - 0.2], [x + 0.2, GROUND + 0.25, z + 0.2], "#4a4844");
  // The arm, curving out over the lot.
  const arm: [number, number][] = [[0, 0], [0.4, 0.22], [0.9, 0.36], [reach, 0.42]];
  for (let i = 0; i < arm.length - 1; i++) k.rod("shiny", [x, GROUND + top - 0.3 + arm[i][1], z + arm[i][0]], [x, GROUND + top - 0.3 + arm[i + 1][1], z + arm[i + 1][0]], 0.06, "#3c3d3b");
  k.place([x, GROUND + top + 0.06, z + reach + 0.3], 0, () => {
    k.ball("shiny", [0, 0.02, 0], [0.34, 0.16, 0.7], "#4a4b48");
    k.box("shiny", [-0.15, -0.06, -0.3], [0.15, 0.0, 0.32], "#2a2b29");
    // Rust run down the pole from where the arm joins.
    // On the side under the arm, just proud of the pole, in lengths that follow its taper (0.17 across at the foot, 0.11 at the top).
    const [from, to, lengths] = [0.5, top - 0.4, 6];
    for (let i = 0; i < lengths; i++) {
      const [y1, y2] = [from + ((to - from) * i) / lengths, from + ((to - from) * (i + 1)) / lengths];
      const r = 0.085 - (0.03 * y1) / top;
      k.box("matte", [-0.035, y1 - top - 0.06, -reach - 0.3 + r - 0.003], [0.035, y2 - top - 0.06, -reach - 0.3 + r + 0.006], "#4a3424");
    }
  });
}

/**
 * The pool east of the office, drained years ago: tiled walls gone grey with a tide line where the water stood, leaves and a
 * black puddle in the deep end, a ladder there and steps at the shallow end, the only way in or out. A deck round it with the
 * posts and rails of its fence, one length of rail down. The walls stop the player, not what's seen.
 */
function pool(k: Kit) {
  const { minX, maxX, minZ, maxZ, shallow, deep, slope, steps, deck } = POOL;
  const TILE = "#3c4645";
  const BAND = "#1f2d31";
  const CONCRETE = "#55534d";
  const floorY = (z: number) => poolFloor((minX + maxX) / 2 - 1.5, z);
  // The deck, as four strips round the hole, and the coping on its edge.
  for (const [x1, z1, x2, z2] of [
    [minX - deck, minZ - deck, maxX + deck, minZ],
    [minX - deck, maxZ, maxX + deck, maxZ + deck],
    [minX - deck, minZ, minX, maxZ],
    [maxX, minZ, maxX + deck, maxZ],
  ]) k.box("matte", [x1, GROUND, z1], [x2, GROUND + 0.02, z2], CONCRETE);
  for (const [x1, z1, x2, z2] of [
    [minX - 0.3, minZ - 0.3, maxX + 0.3, minZ],
    [minX - 0.3, maxZ, maxX + 0.3, maxZ + 0.3],
    [minX - 0.3, minZ, minX, maxZ],
    [maxX, minZ, maxX + 0.3, maxZ],
  ]) k.box("matte", [x1, GROUND, z1], [x2, GROUND + 0.05, z2], "#6a675e");
  for (let i = 0; i < 10; i++) k.flat("mark", MARK.crack, [rand(minX - deck, maxX + deck), GROUND + 0.022, Math.random() < 0.5 ? rand(minZ - deck, minZ - 0.3) : rand(maxZ + 0.3, maxZ + deck)], rand(0.8, 1.6), rand(0.8, 1.6), rand(0, 6));
  // The floor: shallow, the slope, deep. The slope in strips, each a step lower.
  const bottom = GROUND - deep - 0.1;
  k.box("matte", [minX, bottom, minZ], [maxX, GROUND - shallow, slope[0]], TILE);
  k.box("matte", [minX, bottom, slope[1]], [maxX, GROUND - deep, maxZ], TILE);
  const strips = 10;
  for (let i = 0; i < strips; i++) {
    const [z1, z2] = [slope[0] + ((slope[1] - slope[0]) * i) / strips, slope[0] + ((slope[1] - slope[0]) * (i + 1)) / strips];
    k.box("matte", [minX, bottom, z1], [maxX, floorY((z1 + z2) / 2), z2], TILE);
  }
  // The walls, from the coping down to the floor, with a dark band of tiles at the top where the water came to.
  for (const [x1, z1, x2, z2] of [
    [minX - 0.3, minZ - 0.3, maxX + 0.3, minZ],
    [minX - 0.3, maxZ, maxX + 0.3, maxZ + 0.3],
    [minX - 0.3, minZ, minX, maxZ],
    [maxX, minZ, maxX + 0.3, maxZ],
  ]) {
    k.box("matte", [x1, bottom, z1], [x2, GROUND, z2], TILE);
    const inward = x1 === minX - 0.3 && x2 === minX ? [0.004, 0] : x1 === maxX ? [-0.004, 0] : z1 === minZ - 0.3 ? [0, 0.004] : [0, -0.004];
    const [ix1, iz1, ix2, iz2] = inward[0] > 0 ? [minX, minZ, minX + 0.004, maxZ] : inward[0] < 0 ? [maxX - 0.004, minZ, maxX, maxZ] : inward[1] > 0 ? [minX, minZ, maxX, minZ + 0.004] : [minX, maxZ - 0.004, maxX, maxZ];
    k.box("matte", [ix1, GROUND - 0.2, iz1], [ix2, GROUND - 0.02, iz2], BAND);
  }
  // Where the water stood, and stood again lower: tide lines along the long walls, and stains down them.
  for (const x of [minX + 0.006, maxX - 0.006]) {
    for (let z = minZ + 0.5; z < maxZ - 0.5; z += rand(1.2, 2)) {
      const depth = -(floorY(z) - GROUND);
      k.place([x, 0, z], x < (minX + maxX) / 2 ? Math.PI / 2 : -Math.PI / 2, () => k.picture("mark", Math.random() < 0.6 ? MARK.tide : MARK.drips, [0, GROUND - 0.35 - rand(0, 0.3), 0], rand(1, 1.8) * (Math.random() < 0.5 ? 1 : -1), Math.min(depth - 0.4, rand(0.6, 1.1))));
    }
  }
  // Steps down at the shallow end, between the barriers.
  // Stacked from the floor, as `poolFloor` has them: the upper one half the run, the lower one all of it.
  for (const [i, z2] of [[1, minZ + 0.35], [2, minZ + 0.7]]) k.box("matte", [steps[0], GROUND - shallow, minZ], [steps[1], GROUND - (shallow * i) / 3, z2], "#6a6b64");
  // In the deep end: leaves, dirt, a puddle that never dries, and a chair somebody threw in.
  for (const [x, z, w, d] of [[0.3, -1.3, 2.6, 1.9], [-0.6, -0.8, 1.6, 1.2], [0.9, -2.1, 1.4, 1]]) {
    k.flat("mark", MARK.puddle, [(minX + maxX) / 2 + x, GROUND - deep + 0.006, maxZ + z], w, d, rand(0, 6));
  }
  for (let i = 0; i < 70; i++) {
    const z = rand(minZ + 0.8, maxZ - 0.2);
    const [w, h] = [rand(0.03, 0.06), rand(0.04, 0.07)];
    k.place([rand(minX + 0.1, maxX - 0.1), floorY(z) + 0.012, z], rand(0, 6.3), () => k.polygon("cloth", [[0, h], [-w, h * 0.2], [-w * 0.5, -h * 0.8], [0, -h], [w * 0.5, -h * 0.8], [w, h * 0.2]], ["#3a2e1f", "#4a3a24", "#2f2a1c", "#54432a"][i % 4]), Math.PI / 2 + rand(-0.2, 0.2));
  }
  for (let i = 0; i < 6; i++) k.flat("mark", MARK.stain, [rand(minX + 0.4, maxX - 0.4), floorY(minZ + 1) + 0.008, rand(minZ + 1, slope[0])], rand(0.6, 1.2), rand(0.6, 1.2), rand(0, 6));
  k.place([minX + 1.1, GROUND - deep, maxZ - 1.6], 2.2, () => {
    // A lounger on its side: the frame and the straps.
    k.place([0, 0.3, 0], 0, () => {
      for (const y of [-0.28, 0.28]) k.rod("shiny", [-0.9, y, 0], [0.9, y, 0], 0.03, "#5d6062");
      for (let x = -0.85; x < 0.9; x += 0.12) k.box("matte", [x, -0.28, -0.012], [x + 0.08, 0.28, 0.012], "#5a6a5a");
      for (const x of [-0.8, 0.8]) k.rod("shiny", [x, -0.28, 0], [x, -0.28, 0.3], 0.025, "#5d6062");
    }, 0, Math.PI / 2);
  });
  // The ladder at the deep end, its rails over the coping and down the wall.
  for (const x of [maxX - 1.2, maxX - 0.7]) {
    k.rod("shiny", [x, GROUND - 1.4, maxZ - 0.08], [x, GROUND + 0.4, maxZ - 0.08], 0.04, "#8a8c8a");
    k.rod("shiny", [x, GROUND + 0.4, maxZ - 0.08], [x, GROUND + 0.75, maxZ + 0.1], 0.04, "#8a8c8a");
    k.rod("shiny", [x, GROUND + 0.75, maxZ + 0.1], [x, GROUND + 0.05, maxZ + 0.45], 0.04, "#8a8c8a");
  }
  for (const y of [-1.1, -0.7, -0.3]) k.box("shiny", [maxX - 1.2, GROUND + y, maxZ - 0.2], [maxX - 0.7, GROUND + y + 0.04, maxZ - 0.05], "#7a7c78");
  // Nobody walks in except down the steps: the edges stop them, in and out.
  const b = 0.06;
  k.solid(BARRIER, [minX - b, GROUND, minZ - b], [steps[0], GROUND + 0.9, minZ]);
  k.solid(BARRIER, [steps[1], GROUND, minZ - b], [maxX + b, GROUND + 0.9, minZ]);
  k.solid(BARRIER, [minX - b, GROUND, maxZ], [maxX + b, GROUND + 0.9, maxZ + b]);
  k.solid(BARRIER, [minX - b, GROUND, minZ], [minX, GROUND + 0.9, maxZ]);
  k.solid(BARRIER, [maxX, GROUND, minZ], [maxX + b, GROUND + 0.9, maxZ]);
  // Its fence: posts and the rails between, a gap toward the lot, one length of rail fallen in the grass.
  const [fx1, fz1, fx2, fz2] = [minX - deck, minZ - deck, maxX + deck, maxZ + deck];
  const posts: [number, number][] = [];
  for (let x = fx1; x <= fx2 + 0.01; x += (fx2 - fx1) / 3) posts.push([x, fz1], [x, fz2]);
  for (let z = fz1 + (fz2 - fz1) / 5; z < fz2 - 0.01; z += (fz2 - fz1) / 5) posts.push([fx1, z], [fx2, z]);
  for (const [x, z] of posts) {
    k.solid("post", [x - 0.04, GROUND, z - 0.04], [x + 0.04, GROUND + 1.3, z + 0.04]);
    k.rod("shiny", [x, GROUND, z], [x, GROUND + 1.3, z], 0.05, "#4c4e4c");
  }
  const rail = (a: [number, number], c: [number, number]) => {
    k.rod("shiny", [a[0], GROUND + 1.25, a[1]], [c[0], GROUND + 1.25, c[1]], 0.035, "#4c4e4c");
    // Chest high, it stops them as the posts do, and nothing else: until 2026-12-09 only the posts did, and they walked
    // through the rails between.
    k.solid(BARRIER, [Math.min(a[0], c[0]) - 0.03, GROUND, Math.min(a[1], c[1]) - 0.03], [Math.max(a[0], c[0]) + 0.03, GROUND + 1.3, Math.max(a[1], c[1]) + 0.03]);
  };
  const step = (fx2 - fx1) / 3;
  for (let i = 0; i < 3; i++) {
    rail([fx1 + i * step, fz2], [fx1 + (i + 1) * step, fz2]);
    // The way in, from the lot, has no rail across it.
    if (i > 0) rail([fx1 + i * step, fz1], [fx1 + (i + 1) * step, fz1]);
  }
  const side = (fz2 - fz1) / 5;
  for (let i = 0; i < 5; i++) {
    rail([fx1, fz1 + i * side], [fx1, fz1 + (i + 1) * side]);
    if (i !== 2) rail([fx2, fz1 + i * side], [fx2, fz1 + (i + 1) * side]);
  }
  k.rod("shiny", [fx2 + 0.3, GROUND + 0.03, fz1 + 2 * side + 0.2], [fx2 + 0.6, GROUND + 0.03, fz1 + 3 * side - 0.1], 0.035, "#4c4e4c");
}

/** A dumpster at the end of the lot, its lid propped on what's in it, and a payphone on a post by reception, dead. */
function roadside(k: Kit) {
  k.place([9.6, GROUND, -3.3], -0.12, () => {
    // In slices along it, since it's at an angle: one box would stand out round it in the air.
    for (let x = -0.95; x < 0.94; x += 0.38) k.solid("dumpster", [x, 0, -0.6], [x + 0.38, 1.3, 0.6]);
    k.box("shiny", [-0.95, 0.12, -0.6], [0.95, 1.15, 0.6], "#2c3a30");
    k.box("shiny", [-0.98, 0.5, -0.63], [0.98, 0.58, 0.63], "#25302a");
    for (const x of [-0.8, 0.8]) for (const z of [-0.5, 0.5]) k.cylinder("matte", [x, 0.06, z], 0.12, 0.12, "#111");
    // The lid, up on something under it, and rust along its lip.
    k.place([0, 1.15, 0.6], 0, () => k.box("shiny", [-0.95, 0, -1.2], [0.95, 0.04, 0], "#25302a"), 0.22);
    k.box("matte", [-0.96, 1.05, -0.61], [0.96, 1.15, -0.6], "#4a3424");
    k.box("matte", [-0.8, 1.12, -0.4], [0.7, 1.32, 0.45], "#1c1b19");
  });
  k.place([3.4, GROUND, -2.75], 0, () => {
    const STEEL = "#3a3d40";
    k.solid("payphone", [-0.26, 0, -0.3], [0.26, 2.0, 0.12]);
    k.rod("shiny", [0, 0, 0], [0, 1.06, 0], 0.08, STEEL);
    k.box("shiny", [-0.1, 0, -0.1], [0.1, 0.03, 0.1], STEEL);
    // The phone, and the hood over it: a roof and two sides to keep the rain off whoever was on it.
    k.box("shiny", [-0.2, 1.05, -0.16], [0.2, 1.88, 0.1], STEEL);
    k.box("shiny", [-0.26, 1.88, -0.3], [0.26, 2.0, 0.12], "#2e3134");
    for (const x of [-0.26, 0.24]) k.box("shiny", [x, 1.3, -0.3], [x + 0.02, 1.88, 0.1], "#2e3134");
    k.box("matte", [-0.24, 1.9, -0.306], [0.24, 1.98, -0.3], "#4a4024");
    k.box("shiny", [-0.2, 1.08, -0.3], [0.1, 1.1, -0.16], "#2e3134");
    // Its face: the plate, a card of instructions gone blank, the coin slot, the keys, and the coin return.
    k.box("shiny", [-0.15, 1.14, -0.172], [0.15, 1.82, -0.16], "#55585a");
    k.box("matte", [-0.12, 1.64, -0.176], [0.02, 1.78, -0.172], "#6b6a5f");
    k.box("matte", [0.06, 1.7, -0.178], [0.09, 1.76, -0.172], "#0e0f10");
    for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) k.box("shiny", [-0.09 + col * 0.04, 1.44 + row * 0.045, -0.18], [-0.06 + col * 0.04, 1.475 + row * 0.045, -0.172], "#7a7c7e");
    k.box("matte", [-0.06, 1.2, -0.18], [0.04, 1.27, -0.172], "#0e0f10");
    // The hook, with nothing on it, and the steel cord hanging cut.
    k.box("shiny", [0.12, 1.5, -0.2], [0.17, 1.66, -0.16], "#1b1c1e");
    k.rod("shiny", [0.145, 1.48, -0.19], [0.16, 0.95, -0.24], 0.015, "#55585a", 0.015, 6);
  });
}

/** A machine's box on the ground for the air, its fan behind a grille on top, the pipes into the wall. Its back on z = 0. */
function condenser(k: Kit) {
  k.solid("condenser", [-0.45, GROUND, 0.1], [0.45, 0.55, 0.85]);
  k.box("matte", [-0.5, GROUND, 0.06], [0.5, GROUND + 0.08, 0.9], "#4a4844");
  k.box("shiny", [-0.42, GROUND + 0.08, 0.12], [0.42, 0.55, 0.82], "#6b6a60");
  for (let y = GROUND + 0.16; y < 0.5; y += 0.05) k.box("matte", [-0.43, y, 0.83], [0.43, y + 0.02, 0.835], "#3a3a36");
  k.cylinder("matte", [0, 0.55, 0.47], 0.008, 0.56, "#1a1a18", 0.56, 22);
  for (let i = 0; i < 6; i++) k.rod("shiny", [-0.26, 0.565, 0.21 + i * 0.105], [0.26, 0.565, 0.21 + i * 0.105], 0.01, "#4a4a46", 0.01, 4);
  for (const x of [-0.3, -0.22]) k.rod("shiny", [x, 0.3, 0.12], [x, 0.3, 0.0], 0.03, x < -0.25 ? "#5a4a32" : "#2a2a28");
  k.picture("mark", MARK.drips, [0.1, 0.25, 0.826], 0.6, 0.4);
}

/**
 * A soda machine against the office front, out of the walkway's roof, still plugged in: the one thing at the motel that's lit
 * all night. Its front glows (`Kit.glow`), with the bottles behind its window and the buttons. Its back on z = 0.
 */
function sodaMachine(k: Kit) {
  const RED = "#6a2420";
  k.solid("soda machine", [-0.45, GROUND, 0], [0.45, GROUND + 1.85, 0.75]);
  k.box("shiny", [-0.45, GROUND, 0], [0.45, GROUND + 1.85, 0.72], RED);
  k.box("shiny", [-0.45, GROUND, 0.72], [-0.36, GROUND + 1.85, 0.75], shade(RED, 0.8));
  k.box("shiny", [0.12, GROUND, 0.72], [0.45, GROUND + 1.85, 0.75], shade(RED, 0.8));
  k.box("shiny", [-0.36, GROUND, 0.72], [0.12, GROUND + 0.55, 0.75], shade(RED, 0.8));
  k.box("shiny", [-0.36, GROUND + 1.72, 0.72], [0.12, GROUND + 1.85, 0.75], shade(RED, 0.8));
  k.box("matte", [-0.32, GROUND + 0.12, 0.751], [0.08, GROUND + 0.3, 0.756], "#141414");
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      if (Math.random() < 0.3) continue;
      k.lathe("shiny", [-0.31 + c * 0.095, GROUND + 0.6 + r * 0.29, 0.66], [[0, 0.055], [0.12, 0.055], [0.17, 0.03], [0.2, 0.024]], pick(["#3a2214", "#2a3a2a", "#4a2a1a", "#5a4a2a"]), 10);
    }
  }
  k.glow((g) => {
    // Behind the bottles, a cold light through dirty plastic, and the button for each row; the one for the empty row red.
    g.box("matte", [-0.36, GROUND + 0.55, 0.62], [0.12, GROUND + 1.72, 0.625], "#3a4644");
    for (let r = 0; r < 4; r++) g.box("matte", [0.24, GROUND + 0.75 + r * 0.22, 0.75], [0.34, GROUND + 0.81 + r * 0.22, 0.756], r === 2 ? "#5a1a12" : "#2e3a34");
    g.box("matte", [0.22, GROUND + 1.6, 0.75], [0.36, GROUND + 1.66, 0.756], "#3a3424");
  });
  // Its own coin slot and return, and the cable to the wall.
  k.box("shiny", [0.26, GROUND + 0.5, 0.75], [0.32, GROUND + 0.6, 0.76], "#8a8a84");
  k.rod("matte", [0.38, GROUND + 0.1, 0.0], [0.38, GROUND + 0.02, -0.0], 0.02, "#111");
}

/** The back of the motel: the air through the wall, the dryer's vent, the meter, the kitchen's back door, a mattress put out. */
function back(k: Kit, outline: Outline) {
  const z = outline.rear.maxZ;
  // The washroom and the laundry stop short of the lounge and the kitchen: their back wall's face.
  const short = SHORT_BACK;
  // The kitchen's door to the back, shut, bolted from inside (`motelFurnish.ts`), its step down.
  k.place([MOTEL_BACK_DOOR, 0, z], 0, () => {
    drawnDoor(k, 0.8, "#4a4c48", TRIM, "none", true);
    k.box("matte", [-0.6, GROUND, 0], [0.6, -0.02, 0.4], "#55534d");
  });
  // The lounge's air, through the wall over the window.
  k.place([1.7, 0, z], 0, () => {
    k.box("shiny", [-0.33, 1.25, 0], [0.33, 1.65, 0.22], "#7a786c");
    for (let y = 1.3; y < 1.6; y += 0.04) k.box("matte", [-0.3, y, 0.22], [0.3, y + 0.018, 0.225], "#2c2c28");
    k.box("shiny", [-0.38, 1.22, 0], [0.38, 1.25, 0.26], "#5a5a54");
  });
  // The laundry's dryer vent, its flap hanging.
  k.place([-5.6, 0, short], 0, () => {
    k.box("shiny", [-0.14, 0.42, 0], [0.14, 0.7, 0.1], "#8a887c");
    k.place([0, 0.7, 0.1], 0, () => k.box("shiny", [-0.13, -0.26, 0], [0.13, 0, 0.01], "#7a786c"), 0.25);
  });
  // The meter, its glass broken, and the conduit up to the roof.
  k.place([-1.75, 0, short], 0, () => {
    k.box("shiny", [-0.15, 1.2, 0], [0.15, 1.65, 0.12], "#5a5c58");
    k.cylinder("shiny", [0, 1.42, 0.12], 0.06, 0.2, "#2a2c2a");
    k.rod("shiny", [0.08, 1.65, 0.05], [0.08, HEIGHT + 0.4, 0.05], 0.04, "#4a4c48", 0.04, 8);
  });
  // A mattress and its springs, put out against the wall and left.
  k.place([3.3, 0, z], 0, () => {
    k.solid("mattress", [-0.72, GROUND, 0], [0.72, 1.55, 0.55]);
    k.place([0, GROUND, 0.45], 0, () => {
      k.box("cloth", [-0.7, 0, 0], [0.7, 1.85, 0.18], "#7a7262");
      k.picture("mark", MARK.stain, [0.1, 1.0, 0.185], 0.8, 0.9);
    }, -0.24);
    k.place([0.06, GROUND, 0.3], 0, () => k.box("wood", [-0.68, 0, 0], [0.68, 1.75, 0.14], "#5a4a36"), -0.12);
  });
  // Air for the office and the end, on the ground at either end of the building, and a hose on its reel.
  k.place([outline.main.maxX, 0, 4.4], Math.PI / 2, () => condenser(k));
  k.place([outline.main.minX, 0, 1.0], -Math.PI / 2, () => {
    k.box("shiny", [-0.2, 0.4, 0], [0.2, 0.44, 0.12], "#3a3a36");
    k.place([0, 0.55, 0.16], 0, () => {
      k.rod("shiny", [-0.14, 0, 0], [0.14, 0, 0], 0.32, "#2a3a2a", 0.32, 16);
      for (const x of [-0.15, 0.15]) k.rod("shiny", [x, 0, 0], [x + Math.sign(x) * 0.01, 0, 0], 0.4, "#3a3a36", 0.4, 16);
    });
    k.rod("cloth", [0.1, 0.4, 0.2], [0.3, GROUND + 0.02, 0.5], 0.025, "#2a3a2a");
  });
  // Vents through the roof, over the washroom and the kitchen, seen from the lot over the edge.
  for (const [x, zz] of [[-3, 8.4], [4.6, 9.4], [-6.5, 8.6]]) k.cylinder("shiny", [x, HEIGHT + THICK + 0.12, zz], 0.5, 0.1, "#3a3a36");
}

/** What's outside the motel: its roof and walkway, the units' doors boarded over, the lot and the sign. */
export function buildMotelOutside(shell: Shell, fence: Kit, outline: Outline, windows: WindowSpec[], frontDoor: DoorSpec, units: Room[]) {
  const { outdoors: k, visibleBox, porch } = shell;
  const west = units.at(-1)!.minX;
  roof(k, outline, west);
  // The walkway, a step's worth over the lot, the length of the units and reception.
  visibleBox("porch", [west - THICK, -THICK, -WALKWAY], [2.7, 0, -THICK / 2 - 0.004], porch, []);
  visibleBox("porch", [-0.8, -THICK, -WALKWAY - 0.3], [0.8, -0.075, -WALKWAY], porch, []);
  for (const u of units) {
    // Its door onto the walkway, its number, and the board nailed over it.
    k.place([u.minX + 0.35, 0, -THICK], Math.PI, () => {
      // The frame round it stands proud of the siding: flush with it, the two flickered through each other.
      k.box("wood", [-0.95, 0, -0.01], [0, 2.08, 0.03], "#4f3a2a");
      for (const [x1, y1, x2] of [[-1.03, 0, -0.95], [0, 0, 0.08], [-0.95, 2.08, 0]]) k.box("wood", [x1, y1, 0], [x2, 2.17, 0.04], TRIM);
      k.box("wood", [-1.0, 0.05, 0.045], [0.05, 2.12, 0.065], PLYWOOD);
      for (const y of [0.2, 1.1, 1.95]) for (const x of [-0.9, -0.05]) k.ball("shiny", [x, y, 0.067], 0.018, "#3a3530");
      k.picture("mark", MARK.tally, [-0.45, 1.3, 0.067], 0.5, 0.5);
      // Its number sprayed on the board by whoever boarded it, and the brass one on the wall by the frame, as it was.
      k.place([0, 0, 0.066], 0, () => k.lettering("matte", u.name.slice(5), -0.45, 1.62, 0.26, 0.002, "#8d897c", 0.03));
      k.box("wood", [0.13, 1.5, 0], [0.33, 1.78, 0.02], TRIM);
      k.place([0, 0, 0.02], 0, () => k.lettering("shiny", u.name.slice(5), 0.23, 1.56, 0.16, 0.008, BRASS, 0.022));
      // A lamp over it, its glass gone brown and a moth's worth of dark in the bottom of it.
      k.box("shiny", [-0.55, 2.24, 0], [-0.35, 2.4, 0.03], "#2c2a26");
      k.place([-0.45, 2.32, 0.1], 0, () => {
        k.box("shiny", [-0.03, -0.03, -0.07], [0.03, 0.03, 0], "#2c2a26");
        k.lathe("shiny", [0, -0.12, 0.05], [[0, 0.001], [0.03, 0.08], [0.1, 0.13], [0.15, 0.12], [0.16, 0.1]], "#5a4a2e", 14);
      });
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
  back(k, outline);
  k.place([5.75, 0, -THICK], Math.PI, () => sodaMachine(k));
  sign(fence, 8.5, -7.6);
  highway(fence, west);
  lotLamp(fence);
  pool(fence);
  roadside(fence);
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
