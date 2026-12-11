import { Color3, DirectionalLight, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3, VertexData } from "./babylon";
import { HIGHWAY, isOverPool, POOL } from "./motelSpots";
import { PIT } from "./stationSpots";
import { isMotel, isRoadside, isStation } from "./site";
import { emboss, paintTexture } from "./drawn";
import type { Outline } from "./house";
import { buildDistance, buildPlants, HIGHWAY_RUNS, TREELINE } from "./yard";

/** Roughly the middle of the house, or of the motel, which is longer and goes on west, or of the garage and its flat. */
export const CENTER = new Vector3(isMotel ? -5 : isStation ? 3.9 : -1.5, 0, 7);

/** How far from the middle the player can walk, short of the trees. */
const YARD_X = isRoadside ? 20 : 17;
const YARD_Z = 16;

/** Darker toward the treeline, by where a point of the ground is from its middle. */
function tone(x: number, z: number) {
  const out = Math.hypot(x / TREELINE.x, z / TREELINE.z);
  const t = Math.min(1, Math.max(0, (out - 0.6) / 0.35));
  return 1 - 0.8 * t * t * (3 - 2 * t);
}

/** The ground's size and how many squares across it is. */
const GROUND_SIZE = 160;
const SQUARES = 40;
/** How fine the ground is drawn again round the pool. */
const FINE = 0.5;

/**
 * The motel's pool and the garage's pit are holes in the ground: the squares of it the hole's in are taken out, and drawn
 * again finer round it with the hole left open, textured and shaded as the rest so no seam shows. Returns that patch. The
 * pit's under the workshop's floor, so only what shows down it matters: across it, the ground a hand under the floor was a
 * lid over the pit that went when they were down in it.
 */
function openHole(scene: Scene, ground: Mesh, shadeOf: (x: number, z: number) => number, hole: typeof POOL | typeof PIT, isOver: (x: number, z: number) => boolean) {
  const cell = GROUND_SIZE / SQUARES;
  const [left, back] = [CENTER.x - GROUND_SIZE / 2, CENTER.z - GROUND_SIZE / 2];
  // The squares the hole touches, in world metres.
  const from = [Math.floor((hole.minX - left) / cell) * cell + left, Math.floor((hole.minZ - back) / cell) * cell + back];
  const to = [Math.ceil((hole.maxX - left) / cell) * cell + left, Math.ceil((hole.maxZ - back) / cell) * cell + back];
  const isTaken = (x: number, z: number) => x > from[0] && x < to[0] && z > from[1] && z < to[1];
  const at = ground.getVerticesData("position")!;
  const kept: number[] = [];
  const indices = ground.getIndices()!;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const x = (at[a * 3] + at[b * 3] + at[c * 3]) / 3 + CENTER.x;
    const z = (at[a * 3 + 2] + at[b * 3 + 2] + at[c * 3 + 2]) / 3 + CENTER.z;
    if (!isTaken(x, z)) kept.push(a, b, c);
  }
  ground.setIndices(kept);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const tris: number[] = [];
  for (let x = from[0]; x < to[0] - 0.001; x += FINE) {
    for (let z = from[1]; z < to[1] - 0.001; z += FINE) {
      if (isOver(x + FINE / 2, z + FINE / 2)) continue;
      const first = positions.length / 3;
      for (const [px, pz] of [[x, z], [x + FINE, z], [x + FINE, z + FINE], [x, z + FINE]]) {
        positions.push(px, -0.15, pz);
        normals.push(0, 1, 0);
        uvs.push((px - left) / GROUND_SIZE, (pz - back) / GROUND_SIZE);
        const shade = shadeOf(px - CENTER.x, pz - CENTER.z);
        colors.push(shade, shade, shade, 1);
      }
      tris.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const patch = new Mesh("ground", scene);
  Object.assign(new VertexData(), { positions, normals, uvs, colors, indices: tris }).applyToMesh(patch);
  return patch;
}

/** The yard and night sky. Returns the moonlight. */
export function buildOutside(scene: Scene, outline: Outline) {
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };

  // Out past the treeline, so no edge shows under it from upstairs.
  const ground = MeshBuilder.CreateGround("ground", { width: GROUND_SIZE, height: GROUND_SIZE, subdivisions: SQUARES }, scene);
  ground.position.set(CENTER.x, -0.15, CENTER.z);
  // Darker toward the treeline, as under trees, so a gap between them shows dark ground and not a lit field.
  const positions = ground.getVerticesData("position")!;
  const shades: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const shade = tone(positions[i], positions[i + 2]);
    shades.push(shade, shade, shade, 1);
  }
  ground.setVerticesData("color", shades);
  const grass = material("ground", "#ffffff");
  // The pit's cells are left out if any of them is over it: they're under the floor.
  const overPit = (x: number, z: number) => x + FINE / 2 > PIT.minX && x - FINE / 2 < PIT.maxX && z + FINE / 2 > PIT.minZ && z - FINE / 2 < PIT.maxZ;
  const patch = isMotel ? openHole(scene, ground, tone, POOL, isOverPool) : isStation ? openHole(scene, ground, tone, PIT, overPit) : null;
  const blades = paintTexture(scene, "grass", 1024, 1024, ["grass", "#3c4436"]);
  blades.uScale = blades.vScale = 32; // 5 m to the tile
  grass.diffuseTexture = blades;
  emboss(grass, 1.2);
  // At the motel the highway runs on out of the square both ways, between its walls of trees (`buildDistance`): ground
  // under it, as dark as under the trees, the grass the same size. Edge to edge with the square: overlapping it, at the same
  // height, the two flickered through each other.
  const strips = isRoadside
    ? [[-HIGHWAY_RUNS, CENTER.x - GROUND_SIZE / 2], [CENTER.x + GROUND_SIZE / 2, HIGHWAY_RUNS]].map(([from, to]) => {
        const strip = MeshBuilder.CreateGround("ground", { width: to - from, height: 30, subdivisions: 1 }, scene);
        strip.position.set((from + to) / 2, -0.15, HIGHWAY.middle);
        const uvs = strip.getVerticesData("uv")!;
        for (let i = 0; i < uvs.length; i += 2) [uvs[i], uvs[i + 1]] = [(uvs[i] * (to - from)) / GROUND_SIZE, (uvs[i + 1] * 30) / GROUND_SIZE];
        strip.setVerticesData("uv", uvs);
        strip.setVerticesData("color", Array.from({ length: strip.getTotalVertices() }, () => [0.2, 0.2, 0.2, 1]).flat());
        return strip;
      })
    : [];
  for (const mesh of [ground, ...(patch ? [patch] : []), ...strips]) {
    mesh.material = grass;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  }

  // What the player walks on: flat and level with the floors, so there are no steps to climb. Gravity pulls by the
  // frame, so at high frame rates it undoes any climb, even up a ramp. `Player.followGround` moves the view instead.
  const footing = MeshBuilder.CreateGround("footing", { width: 120, height: 120 }, scene);
  footing.position.set(CENTER.x, 0, CENTER.z);
  footing.isVisible = false;
  footing.isPickable = false;
  footing.checkCollisions = true;
  footing.freezeWorldMatrix();

  for (const [x, z, width, depth] of [
    [YARD_X, 0, 1, 2 * YARD_Z],
    [-YARD_X, 0, 1, 2 * YARD_Z],
    [0, YARD_Z, 2 * YARD_X, 1],
    [0, -YARD_Z, 2 * YARD_X, 1],
  ]) {
    const edge = MeshBuilder.CreateBox("yard-edge", { width, height: 6, depth }, scene);
    edge.position.set(CENTER.x + x, 2, CENTER.z + z);
    edge.isVisible = false;
    edge.isPickable = false;
    edge.checkCollisions = true;
    edge.freezeWorldMatrix();
  }

  buildPlants(scene, CENTER, outline);
  buildDistance(scene, CENTER);

  // Low in the southwest, so it reaches in through the study, bedroom and living room windows.
  const direction = new Vector3(0.55, -0.6, 0.6).normalize();
  const light = new DirectionalLight("moon", direction, scene);
  light.diffuse = new Color3(0.6, 0.72, 1);
  light.specular = Color3.Black();
  light.intensity = 1.4;
  light.position = CENTER.subtract(direction.scale(30));
  // Without this its shadows use the camera's range, which is far too deep to be precise.
  light.autoCalcShadowZBounds = true;

  // The moon itself is in the sky (`weather.ts`), where clouds go over it.
  return light;
}
