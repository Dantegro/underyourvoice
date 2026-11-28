import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexData, type Scene } from "./babylon";
import { drawTexture } from "./drawn";
import { FENCE } from "./exterior";
import type { Outline, WindowSpec } from "./house";
import type { Kit, Vec } from "./kit";
import { shade } from "./textures";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

const GROUND = -0.15;
const STONE = "#5d5f5a";
const IRON = "#141517";

/** Where nothing grows, besides the house: the porch and the path, with a little room around them. */
const BARE = [
  [-1.7, 1.7, -2.3, 0],
  [-0.75, 0.75, -10, -2],
  [-30, 30, -13, -9.1],
];
/** The road past the gate, where the car is (`car.ts`). */
const ROAD = { z: -10.9, halfWidth: 1.9 };
/** Where the title looks at the house from, among the trees. */
export const TITLE_FROM = new Vector3(0.6, 1.45, -13.4);
const isBare = (outline: Outline, x: number, z: number) =>
  BARE.some(([x1, x2, z1, z2]) => x > x1 && x < x2 && z > z1 && z < z2) ||
  Object.values(outline).some((r) => x > r.minX - 0.3 && x < r.maxX + 0.3 && z > r.minZ - 0.3 && z < r.maxZ + 0.3);

/** What stands in the yard, out of reach of the moon's shadows. */
export function buildYard(k: Kit) {
  for (let x = -40; x < 40; x += 2.5) {
    for (const z of [-0.85, 0.85]) k.box("matte", [x, GROUND, ROAD.z + z - rand(0.38, 0.48)], [x + 2.5, GROUND + 0.012, ROAD.z + z + rand(0.38, 0.48)], "#26241f");
  }
  // A few graves with a rail around them. Whoever they were, the names have worn off.
  for (const [x, z, height] of [[9.4, 4.2, 0.75], [10.6, 4.1, 0.95], [11.9, 4.3, 0.6], [9.9, 6.3, 0.5], [11.5, 6.4, 0.8]]) {
    const color = shade(STONE, rand(0.75, 1.1));
    const [w, lean] = [rand(0.22, 0.3), rand(-0.2, 0.2)];
    k.solid("grave", [x - w, GROUND, z - 0.1], [x + w, height, z + 0.1]);
    k.place([x, GROUND, z], rand(-0.15, 0.15), () => {
      k.box("matte", [-w, -0.1, -0.06], [w, height - w * 0.5, 0.06], color);
      k.rod("matte", [0, height - w * 0.5, -0.06], [0, height - w * 0.5, 0.06], w * 2, color, w * 2, 20);
      k.box("matte", [-w - 0.06, -0.05, -0.12], [w + 0.06, 0.08, 0.12], shade(color, 0.8));
      for (let i = 0; i < 4; i++) k.box("matte", [-w * rand(0.4, 0.7), height * 0.75 - i * 0.09, -0.064], [w * rand(0.4, 0.7), height * 0.75 - i * 0.09 + 0.02, -0.06], shade(color, 0.45));
    }, rand(-0.12, 0.12), lean);
    // Sunk, or not settled yet.
    k.ball("matte", [x, GROUND - 0.02, z - 0.9], [w * 2.6, rand(0.1, 0.28), 1.5], "#2b261d");
  }
  const rail = (x1: number, z1: number, x2: number, z2: number) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const at = (d: number, y: number): Vec => [x1 + ((x2 - x1) * d) / length, y, z1 + ((z2 - z1) * d) / length];
    k.solid("railing", [Math.min(x1, x2) - 0.04, GROUND, Math.min(z1, z2) - 0.04], [Math.max(x1, x2) + 0.04, 0.9, Math.max(z1, z2) + 0.04]);
    for (const y of [0.15, 0.62]) k.rod("shiny", at(0, y), at(length, y + rand(-0.05, 0.05)), 0.03, IRON);
    for (let d = 0; d <= length; d += 0.17) {
      if (Math.random() < 0.1) continue;
      const [top, aside] = [0.78 + rand(-0.03, 0.03), rand(-0.02, 0.02)];
      const foot = at(d, GROUND);
      k.rod("shiny", foot, [foot[0] + aside, top, foot[2]], 0.018, IRON);
      k.rod("shiny", [foot[0] + aside, top, foot[2]], [foot[0] + aside, top + 0.1, foot[2]], 0.035, IRON, 0.002);
    }
  };
  rail(8.5, 2.2, 12.9, 2.2);
  rail(12.9, 2.2, 12.9, 7.2);
  rail(12.9, 7.2, 8.5, 7.2);
  rail(8.5, 7.2, 8.5, 5.4);

  // Well, its cover half off.
  k.place([-13.2, 0, 2.6], 0, () => {
    k.solid("well", [-0.75, GROUND, -0.75], [0.75, 0.75, 0.75]);
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 14; i++) {
        const a = ((i + (row % 2) / 2) / 14) * Math.PI * 2;
        k.place([Math.sin(a) * 0.66, GROUND + row * 0.21, Math.cos(a) * 0.66], a, () => k.box("matte", [-0.14, 0, -0.1], [0.14, 0.2, 0.1], shade(STONE, rand(0.55, 1))));
      }
    }
    k.cylinder("matte", [0, GROUND + 0.5, 0], 0.01, 1.15, "#020202", 1.15, 20);
    for (const x of [-0.7, 0.7]) k.box("wood", [x - 0.05, 0.4, -0.05], [x + 0.05, 2, 0.05], "#3b332a");
    k.rod("wood", [-0.75, 1.75, 0], [0.75, 1.75, 0], 0.12, "#3b332a");
    for (const side of [1, -1]) k.place([0, 2.35, 0], 0, () => k.box("shingle", [-0.95, 0, side > 0 ? 0 : -0.85], [0.95, 0.04, side > 0 ? 0.85 : 0], "#ffffff"), side * 0.6);
    k.rod("matte", [0.15, 1.75, 0.03], [0.15, 0.95, 0.03], 0.02, "#5c5038");
    k.cylinder("wood", [0.15, 0.72, 0.03], 0.25, 0.2, "#4a3a28", 0.26);
    k.place([-0.15, 0.71, 0.35], 0.5, () => {
      for (let x = -0.6; x < 0.5; x += 0.18) k.box("wood", [x, 0, -0.5], [x + 0.16, 0.04, 0.5], "#4d4436");
    }, 0.05);
  });

  // A barrow left where it was put down, and a spade.
  k.place([8.2, GROUND, 8.4], 0.8, () => {
    // In slices along it, since it's at an angle: one box would be twice its size.
    for (let z = -0.6; z < 0.59; z += 0.3) k.solid("barrow", [-0.3, 0, z], [0.3, 0.8, z + 0.3]);
    k.place([0, 0.35, 0], 0, () => k.box("shiny", [-0.3, 0, -0.45], [0.3, 0.2, 0.4], "#3f3630"), 0.2);
    k.rod("shiny", [-0.04, 0.18, 0.6], [0.04, 0.18, 0.6], 0.36, "#191919", 0.36, 18);
    for (const x of [-0.24, 0.24]) k.rod("wood", [x, 0.2, 0.55], [x, 0.5, -0.95], 0.045, "#4d4030");
  });
  k.place([10.7, GROUND, 5.5], 0.4, () => {
    k.solid("spade", [-0.08, 0, -0.03], [0.12, 1.15, 0.06]);
    k.rod("wood", [0, 0.1, 0], [0.12, 1.15, 0.06], 0.035, "#54452f");
    k.box("shiny", [-0.1, -0.12, -0.01], [0.08, 0.16, 0.01], "#3c3a38");
  });

  // Bones of a hen house against the back fence.
  k.place([-3, GROUND, 20.2], 0.1, () => {
    k.solid("shed", [-1.2, 0, -0.9], [1.2, 2, 0.9]);
    for (const [x1, x2, z] of [[-1.2, 1.2, 0.9], [-1.2, -0.35, -0.9], [0.35, 1.2, -0.9]]) {
      for (let x = x1; x < x2 - 0.1; x += 0.19) if (Math.random() > 0.08) k.box("wood", [x, 0, z - 0.02], [x + 0.17, 1.9 + rand(-0.06, 0.03), z + 0.02], shade("#57503f", rand(0.6, 1)));
    }
    for (const x of [-1.2, 1.2]) for (let z = -0.9; z < 0.8; z += 0.19) if (Math.random() > 0.08) k.box("wood", [x - 0.02, 0, z], [x + 0.02, 1.9 + rand(-0.06, 0.03), z + 0.17], shade("#57503f", rand(0.6, 1)));
    k.place([0, 2.05, 0], 0, () => k.box("shingle", [-1.4, 0, -1.2], [1.4, 0.06, 1.2], "#ffffff"), -0.14, 0.04);
    k.box("matte", [-0.35, 0, -0.85], [0.35, 1.8, -0.82], "#020202");
  });
}

/** Shutters beside every window, some hanging by one hinge, and vines up the walls. Close to the house, so they cast shadows. */
export function buildShutters(k: Kit, windows: WindowSpec[], { main, rear, wing }: Outline) {
  for (const spec of windows) {
    const { inward, width, sill, top } = spec;
    k.place([spec.x - inward.x * 0.1, 0, spec.z - inward.z * 0.1], Math.atan2(-inward.x, -inward.z), () => {
      for (const side of [-1, 1]) {
        if (Math.random() < 0.12) continue;
        const loose = Math.random() < 0.3;
        const w = Math.min(0.36, width * 0.34);
        k.place([side * (width / 2 + 0.11 + w / 2), top, 0.02], 0, () => {
          const h = top - sill;
          const color = shade("#2f3a34", rand(0.8, 1.15));
          for (const x of [-w / 2, w / 2 - 0.05]) k.box("wood", [x, -h, 0], [x + 0.05, 0, 0.035], color);
          for (const y of [-h, -h / 2 - 0.03, -0.07]) k.box("wood", [-w / 2 + 0.002, y, 0.002], [w / 2 - 0.002, y + 0.07, 0.033], color);
          for (let y = -h + 0.1; y < -0.1; y += 0.062) if (Math.random() > 0.07) k.place([0, y, 0.016], 0, () => k.box("wood", [-w / 2 + 0.045, -0.004, -0.018], [w / 2 - 0.045, 0.004, 0.018], shade(color, 0.85)), 0.7);
        }, 0, loose ? side * rand(0.06, 0.2) : rand(-0.012, 0.012));
      }
    });
  }
  // lo..hi is the stretch of wall along the axis, so a vine never grows past a corner into the air.
  const vine = (along: "x" | "z", face: number, out: number, start: number, lo: number, hi: number) => {
    const at = (p: number, y: number, d = 0.015): Vec => (along === "x" ? [p, y, face + out * d] : [face + out * d, y, p]);
    // It stops short of the windows in this wall and their shutters, where there's nothing to climb.
    const gaps = windows
      .filter((w) => (along === "x" ? w.inward.z !== 0 && Math.abs(w.z - face) < 0.4 : w.inward.x !== 0 && Math.abs(w.x - face) < 0.4))
      .map((w) => ({ middle: along === "x" ? w.x : w.z, half: w.width / 2 + 0.5, sill: w.sill - 0.12, top: w.top + 0.12 }));
    const isOver = (p: number, y: number) => gaps.some((g) => Math.abs(p - g.middle) < g.half && y > g.sill && y < g.top);
    const grow = (p: number, y: number, aim: number, left: number, width: number) => {
      while (left > 0 && y < 2.8) {
        aim += rand(-0.5, 0.5);
        const [p2, y2] = [Math.min(hi, Math.max(lo, p + Math.sin(aim) * 0.13)), y + Math.cos(aim) * 0.13];
        if (isOver(p2, y2)) break;
        k.rod("matte", at(p, y), at(p2, Math.min(2.85, y2)), width, "#1d1a14", width * 0.95, 4);
        // Flat, since there are hundreds of them.
        if (Math.random() < 0.7) {
          const [w, h] = [rand(0.03, 0.065), rand(0.03, 0.06)];
          const leaf: [number, number][] = [[0, h], [-w, h * 0.3], [-w * 0.6, -h * 0.7], [0, -h], [w * 0.6, -h * 0.7], [w, h * 0.3]];
          k.place(at(Math.min(hi, Math.max(lo, p2 + rand(-0.06, 0.06))), y2 + rand(-0.05, 0.05), 0.04), (along === "x" ? 0 : Math.PI / 2) + rand(-0.5, 0.5), () => k.polygon("cloth", leaf, pick(["#1c2417", "#242a1a", "#2d281a"])), rand(-0.5, 0.5), rand(-0.6, 0.6));
        }
        if (Math.random() < 0.13 && width > 0.01) grow(p2, y2, aim + rand(-1, 1), left * 0.6, width * 0.7);
        aim *= 0.85;
        [p, y] = [p2, y2];
        left -= 0.13;
      }
    };
    grow(start, GROUND, 0, 3.4, 0.028);
  };
  for (const start of [-4.9, -4.5]) vine("x", -0.2, -1, start, -5.1, 6.6);
  vine("x", -0.2, -1, 6.4, -5.1, 6.6);
  vine("z", 6.7, 1, 5.3, -0.1, main.maxZ - 0.1);
  if (rear.maxX === main.maxX) vine("z", 6.7, 1, 11.2, -0.1, 14.9);
  vine("x", 15, 1, rear.minX === -5.2 ? -1.5 : -0.95, rear.minX + 0.1, rear.maxX - 0.1);
  vine("x", 4.4, -1, -9.1, -9.5, -5.3);
  vine("z", -9.6, -1, 8.6, 4.5, wing.maxZ - 0.1);
}

/** How far outside the fence they keep. */
const OFF_FENCE = 0.5;

/** Firs, dead trees and long grass, as thin instances of a few meshes each. */
export function buildPlants(scene: Scene, center: Vector3, outline: Outline) {
  const bark = new StandardMaterial("tree", scene);
  bark.diffuseColor = Color3.White();
  bark.specularColor = Color3.Black();
  bark.emissiveColor = new Color3(0.012, 0.016, 0.022); // night haze, so someone in front of them still stands out

  const firs = [fir(scene), fir(scene), fir(scene)];
  const dead = [bare(scene), bare(scene), bare(scene)];
  const stands = new Map<Mesh, Matrix[]>([...firs, ...dead].map((m) => [m, []]));
  const plant = (mesh: Mesh, x: number, z: number, size: number) =>
    stands.get(mesh)!.push(Matrix.Compose(new Vector3(size, size * rand(0.9, 1.25), size), Quaternion.RotationYawPitchRoll(rand(0, 6.3), rand(-0.04, 0.04), rand(-0.04, 0.04)), new Vector3(x, GROUND, z)));
  // A wood all around, which hides where the ground ends. Dead trees are mostly nearer.
  for (let i = 0; i < 150; i++) {
    const angle = (i / 150) * Math.PI * 2 + rand(-0.03, 0.03);
    const distance = 12.5 + Math.pow(Math.random(), 0.8) * 22;
    const [x, z] = [center.x + Math.sin(angle) * (distance + 9), center.z + Math.cos(angle) * (distance + 5)];
    const isDead = Math.random() < (distance < 18 ? 0.45 : 0.15);
    const size = isDead ? rand(0.9, 1.5) : rand(0.8, 1.9);
    // Nothing stops anybody walking through them.
    if (x > FENCE.minX - OFF_FENCE && x < FENCE.maxX + OFF_FENCE && z > FENCE.minZ - OFF_FENCE && z < FENCE.maxZ + OFF_FENCE) continue;
    // Firs spread low, and the car has to get by.
    if (Math.abs(z - ROAD.z) < Math.max(ROAD.halfWidth + 0.6, isDead ? 0 : 0.9 + 1.6 * size)) continue;
    if (Math.hypot(x - TITLE_FROM.x, z - TITLE_FROM.z) < (isDead ? 3 : 2.5) * size + 0.5) continue;
    plant(pick(isDead ? dead : firs), x, z, size);
  }
  for (const [mesh, places] of stands) {
    // Without any, it would be drawn once by itself, in the front door.
    if (places.length === 0) {
      mesh.dispose();
      continue;
    }
    mesh.material = bark;
    mesh.isPickable = false;
    mesh.thinInstanceAdd(places);
    mesh.freezeWorldMatrix();
  }

  const blades = new StandardMaterial("blades", scene);
  blades.diffuseTexture = drawTexture(scene, "blades", 256, 128, drawBlades, true);
  blades.specularColor = Color3.Black();
  blades.backFaceCulling = false;
  blades.emissiveColor = new Color3(0.004, 0.006, 0.008);
  const tuft = Mesh.MergeMeshes([0, 1.05, 2.1].map((a) => {
    const quad = MeshBuilder.CreatePlane("tuft", { width: 0.9, height: 0.45 }, scene);
    quad.position.y = 0.2;
    quad.rotation.y = a;
    // Lit as the ground is, whichever way it faces.
    quad.setVerticesData("normal", Array.from({ length: 4 }, () => [0, 1, 0]).flat());
    return quad;
  }))!;
  tuft.setVerticesData("normal", Array.from({ length: tuft.getTotalVertices() }, () => [0, 1, 0]).flat());
  tuft.material = blades;
  tuft.receiveShadows = true;
  tuft.isPickable = false;
  const places: Matrix[] = [];
  while (places.length < 1650) {
    const [x, z] = [rand(-19, 16.5), rand(-10, 24)];
    // Longest against the walls and the fence, where nobody could mow.
    const byWall = Math.min(Math.abs(x + 18.15), Math.abs(x - 15.15), Math.abs(z + 8.65), Math.abs(z - 22.65)) < 0.8;
    if (isBare(outline, x, z) || (!byWall && Math.random() < 0.35)) continue;
    const size = byWall ? rand(0.9, 1.7) : rand(0.4, 1.1);
    places.push(Matrix.Compose(new Vector3(size, size * rand(0.7, 1.4), size), Quaternion.RotationYawPitchRoll(rand(0, 6.3), 0, 0), new Vector3(x, GROUND, z)));
  }
  tuft.thinInstanceAdd(places);
  tuft.freezeWorldMatrix();
}

/**
 * Mostly seen as a shape against the sky, so that's what's spent on: tiers of branches that droop to their tips, uneven
 * all the way round, with gaps, a lean, and now and then a dead top. Each of the few made is its own tree.
 */
function fir(scene: Scene) {
  const data = new VertexData();
  const [positions, indices, colors]: number[][] = [[], [], []];
  const height = rand(5.4, 7.2);
  const widest = rand(1.35, 1.9);
  /** Over 1 it narrows quickly, under it stays broad up high. */
  const taper = rand(0.75, 1.3);
  const [leanX, leanZ] = [rand(-0.25, 0.25), rand(-0.25, 0.25)];
  const lowest = rand(0.45, 1.5);
  const deadFrom = Math.random() < 0.3 ? rand(0.72, 0.85) : 1;
  const tiers = Math.round(rand(10, 14));
  const SIDES = 24;
  /** A ring around the trunk at `y`, `out` of each angle's reach, tinted. */
  const ring = (y: number, cx: number, cz: number, reach: (i: number) => number, out: number, drop: (i: number) => number, tone: number) => {
    const first = positions.length / 3;
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const r = reach(i) * out;
      positions.push(cx + Math.sin(a) * r, y - drop(i), cz + Math.cos(a) * r);
      const t = tone * rand(0.8, 1.15);
      colors.push(0.1 * t, 0.125 * t, 0.1 * t, 1);
    }
    return first;
  };
  const skin = (a: number, b: number, sides: number) => {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      indices.push(a + i, b + i, a + j, a + j, b + i, b + j);
    }
  };
  const flat = () => 0;
  const trunk = [ring(0, 0, 0, () => 0.17, 1, flat, 0.7), ring(height, leanX, leanZ, () => 0.025, 1, flat, 0.7)];
  skin(trunk[1], trunk[0], SIDES);
  for (let k = 0; k < tiers; k++) {
    const t = Math.pow(k / tiers, 0.92);
    // Now and then one's missing, broken off or never grown, which shows as a gap in the outline.
    if (k > 0 && k < tiers - 2 && Math.random() < 0.13) continue;
    const y = lowest + (height * 0.95 - lowest) * (t + rand(-0.015, 0.015));
    if (y / height > deadFrom) break;
    const r = Math.max(0.12, widest * Math.pow(1 - t, taper) * rand(0.82, 1.15));
    const [cx, cz] = [(leanX * y) / height, (leanZ * y) / height];
    // Branches: where each points, and how far round it spreads. Between them the tier pulls in, and one side may be bare.
    const count = Math.round(rand(5, 8));
    const tips = Array.from({ length: count }, (_, i) => ((i + rand(-0.3, 0.3)) / count) * Math.PI * 2);
    const bare = Math.random() < 0.35 ? rand(0, Math.PI * 2) : NaN;
    const reaches = Array.from({ length: SIDES }, (_, i) => {
      const a = (i / SIDES) * Math.PI * 2;
      const near = Math.max(...tips.map((tip) => Math.exp(-((Math.atan2(Math.sin(a - tip), Math.cos(a - tip)) / 0.3) ** 2))));
      const gap = Math.abs(Math.atan2(Math.sin(a - bare), Math.cos(a - bare))) < 0.45 ? 0.35 : 1;
      return r * (0.42 + 0.58 * near * rand(0.85, 1.1)) * gap;
    });
    const reach = (i: number) => reaches[i];
    // Heavier toward the tips, so they hang lowest.
    const sag = rand(0.22, 0.4);
    const top = ring(y + 0.3 * r, cx, cz, () => 0.06, 1, flat, 0.55);
    const mid = ring(y + 0.1 * r, cx, cz, reach, 0.55, (i) => 0.06 * reaches[i], 0.7);
    const edge = ring(y, cx, cz, reach, 1, (i) => sag * reaches[i], 1.05);
    const under = ring(y + 0.08 * r, cx, cz, () => 0.06, 1, flat, 0.45);
    skin(top, mid, SIDES);
    skin(mid, edge, SIDES);
    skin(edge, under, SIDES);
  }
  return finish(scene, data, positions, indices, colors, "fir");
}

/** Dead, and seen against the sky: limbs that bend as they go, taper to nothing and fork, with twigs off them. */
function bare(scene: Scene) {
  const data = new VertexData();
  const [positions, indices, colors]: number[][] = [[], [], []];
  /** One straight piece, `r1` thick at `from` to `r2` at `to`. */
  const piece = (from: Vector3, to: Vector3, r1: number, r2: number) => {
    const aim = to.subtract(from).normalize();
    const side = Vector3.Cross(aim, Math.abs(aim.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize();
    const other = Vector3.Cross(aim, side);
    const first = positions.length / 3;
    const sides = r1 > 0.06 ? 7 : r1 > 0.025 ? 4 : 3;
    const tone = 0.9 + Math.min(0.15, r1);
    for (const [at, r] of [[from, r1], [to, r2]] as const) {
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const p = at.add(side.scale(Math.cos(a) * r)).add(other.scale(Math.sin(a) * r));
        positions.push(p.x, p.y, p.z);
        colors.push(0.11 * tone, 0.105 * tone, 0.1 * tone, 1);
      }
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      indices.push(first + i, first + sides + i, first + j, first + j, first + sides + i, first + sides + j);
    }
  };
  const jolt = (aim: Vector3, by: number, up: number) => aim.add(new Vector3(rand(-by, by), rand(-by, by) + up, rand(-by, by))).normalize();
  const limb = (from: Vector3, aim: Vector3, length: number, width: number) => {
    // Thin ones end in a point; thick ones fork before they would.
    const end = width < 0.03 ? 0.2 : 0.62;
    const pieces = width > 0.05 ? 3 : width > 0.02 ? 2 : 1;
    let [at, r] = [from, width];
    for (let s = 1; s <= pieces; s++) {
      // Thick limbs reach up; twigs wander and hang.
      aim = jolt(aim, 0.28, width > 0.05 ? 0.06 : -0.04);
      const to = at.add(aim.scale(length / pieces));
      const r2 = width * (1 + (end - 1) * (s / pieces));
      piece(at, to, r, r2);
      if (s < pieces && width > 0.03 && Math.random() < 0.6) {
        const across = Vector3.Cross(aim, new Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1))).normalize();
        limb(to, aim.add(across.scale(rand(0.8, 1.3))).normalize(), length * rand(0.4, 0.6), r2 * 0.55);
      }
      [at, r] = [to, r2];
    }
    if (r < 0.014) return;
    const forks = width > 0.12 ? 3 : 2;
    for (let i = 0; i < forks; i++) limb(at, jolt(aim, 0.75, 0.15), length * rand(0.6, 0.82), r * rand(0.72, 0.92));
  };
  limb(Vector3.Zero(), new Vector3(rand(-0.1, 0.1), 1, rand(-0.1, 0.1)).normalize(), rand(1.8, 2.5), 0.2);
  return finish(scene, data, positions, indices, colors, "bare-tree");
}

function finish(scene: Scene, data: VertexData, positions: number[], indices: number[], colors: number[], name: string) {
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  // Wound either way: these are only ever seen from outside.
  if (normals[0] * positions[0] + normals[2] * positions[2] < 0) {
    for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
    VertexData.ComputeNormals(positions, indices, normals);
  }
  Object.assign(data, { positions, indices, colors, normals });
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  return mesh;
}

function drawBlades(c: CanvasRenderingContext2D, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const [x, lean, tall] = [rand(w * 0.08, w * 0.92), rand(-26, 26), rand(0.3, 0.96) * h];
    c.strokeStyle = pick(["#39412f", "#2e3628", "#4b4a33", "#545038", "#262d22"]);
    c.lineWidth = rand(1.2, 3);
    c.beginPath();
    c.moveTo(x, h);
    c.quadraticCurveTo(x + lean * 0.2, h - tall * 0.6, x + lean, h - tall);
    c.stroke();
  }
}
