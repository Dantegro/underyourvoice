import { Color3, DirectionalLight, Matrix, Mesh, MeshBuilder, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import { drawGrass, drawTexture } from "./textures";

/** Roughly the middle of the house. */
const CENTER = new Vector3(-1.5, 0, 5);
const TREES = 45;

/** How far from the middle the player can walk, short of most of the trees. */
const YARD_X = 17;
const YARD_Z = 14;

/** The yard and night sky. Returns the moonlight. */
export function buildOutside(scene: Scene) {
  scene.clearColor.set(0.055, 0.075, 0.115, 1);

  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };

  const ground = MeshBuilder.CreateGround("ground", { width: 120, height: 120 }, scene);
  ground.position.set(CENTER.x, -0.15, CENTER.z);
  const grass = material("ground", "#ffffff");
  const blades = drawTexture(scene, "grass", 1024, 1024, drawGrass("#3c4436"));
  blades.uScale = blades.vScale = 24; // 5 m to the tile
  grass.diffuseTexture = blades;
  ground.material = grass;
  ground.receiveShadows = true;
  ground.isPickable = false;

  // What the player walks on: flat and level with the floors, so there are no steps to climb. Gravity pulls by the
  // frame, so at high frame rates it undoes any climb, even up a ramp. `Player.followGround` moves the view instead.
  const footing = MeshBuilder.CreateGround("footing", { width: 120, height: 120 }, scene);
  footing.position.set(CENTER.x, 0, CENTER.z);
  footing.isVisible = false;
  footing.isPickable = false;
  footing.checkCollisions = true;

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
  }

  // A ring of firs hides where the ground ends.
  const parts = [
    MeshBuilder.CreateCylinder("trunk", { height: 1.6, diameter: 0.35, tessellation: 7 }, scene),
    MeshBuilder.CreateCylinder("fir", { height: 3, diameterBottom: 3, diameterTop: 0, tessellation: 8 }, scene),
    MeshBuilder.CreateCylinder("fir", { height: 2.6, diameterBottom: 2.3, diameterTop: 0, tessellation: 8 }, scene),
  ];
  [0.8, 2.6, 4.2].forEach((y, i) => (parts[i].position.y = y));
  const tree = Mesh.MergeMeshes(parts)!;
  tree.name = "tree";
  const bark = material("tree", "#1a201a");
  bark.emissiveColor = new Color3(0.024, 0.033, 0.05); // night haze, so someone in front of them still stands out
  tree.material = bark;
  tree.isPickable = false;
  const places = Array.from({ length: TREES }, (_, i) => {
    const angle = ((i + Math.random()) / TREES) * Math.PI * 2;
    const distance = 13 + Math.random() * 16;
    const size = 0.8 + Math.random() * 0.8;
    const at = new Vector3(CENTER.x + Math.sin(angle) * (distance + 9), -0.15, CENTER.z + Math.cos(angle) * (distance + 5));
    return Matrix.Scaling(size, size, size).multiply(Matrix.Translation(at.x, at.y, at.z));
  });
  tree.thinInstanceAdd(places);

  // Low in the southwest, so it reaches in through the study, bedroom and living room windows.
  const direction = new Vector3(0.55, -0.6, 0.6).normalize();
  const light = new DirectionalLight("moon", direction, scene);
  light.diffuse = new Color3(0.6, 0.72, 1);
  light.specular = Color3.Black();
  light.intensity = 1.4;
  light.position = CENTER.subtract(direction.scale(30));
  // Without this its shadows use the camera's range, which is far too deep to be precise.
  light.autoCalcShadowZBounds = true;

  const moon = MeshBuilder.CreateSphere("moon", { diameter: 4 }, scene);
  moon.position = CENTER.subtract(direction.scale(80));
  const glow = material("moon", "#000000");
  glow.emissiveColor = Color3.FromHexString("#c9d2e0");
  glow.disableLighting = true;
  moon.material = glow;
  moon.isPickable = false;

  return light;
}
