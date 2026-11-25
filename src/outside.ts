import { Color3, DirectionalLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from "./babylon";
import type { Outline } from "./house";
import { drawGrass, drawTexture, emboss } from "./textures";
import { buildPlants } from "./yard";

/** Roughly the middle of the house. */
const CENTER = new Vector3(-1.5, 0, 7);

/** How far from the middle the player can walk, short of the trees. */
const YARD_X = 17;
const YARD_Z = 16;

/** The yard and night sky. Returns the moonlight. */
export function buildOutside(scene: Scene, outline: Outline) {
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
  emboss(grass, 1.2);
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

  buildPlants(scene, CENTER, outline);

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
  moon.applyFog = false;

  return light;
}
