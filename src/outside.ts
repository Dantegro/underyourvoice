import { Color3, DirectionalLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from "./babylon";
import { isMotel } from "./site";
import { emboss, paintTexture } from "./drawn";
import type { Outline } from "./house";
import { buildDistance, buildPlants, TREELINE } from "./yard";

/** Roughly the middle of the house, or of the motel, which is longer and goes on west. */
const CENTER = new Vector3(isMotel ? -5 : -1.5, 0, 7);

/** How far from the middle the player can walk, short of the trees. */
const YARD_X = isMotel ? 20 : 17;
const YARD_Z = 16;

/** The yard and night sky. Returns the moonlight. */
export function buildOutside(scene: Scene, outline: Outline) {
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };

  // Out past the treeline, so no edge shows under it from upstairs.
  const ground = MeshBuilder.CreateGround("ground", { width: 160, height: 160, subdivisions: 40 }, scene);
  ground.position.set(CENTER.x, -0.15, CENTER.z);
  // Darker toward the treeline, as under trees, so a gap between them shows dark ground and not a lit field.
  const positions = ground.getVerticesData("position")!;
  const shades: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const out = Math.hypot(positions[i] / TREELINE.x, positions[i + 2] / TREELINE.z);
    const t = Math.min(1, Math.max(0, (out - 0.6) / 0.35));
    const tone = 1 - 0.8 * t * t * (3 - 2 * t);
    shades.push(tone, tone, tone, 1);
  }
  ground.setVerticesData("color", shades);
  const grass = material("ground", "#ffffff");
  const blades = paintTexture(scene, "grass", 1024, 1024, ["grass", "#3c4436"]);
  blades.uScale = blades.vScale = 32; // 5 m to the tile
  grass.diffuseTexture = blades;
  emboss(grass, 1.2);
  ground.material = grass;
  ground.receiveShadows = true;
  ground.isPickable = false;
  ground.freezeWorldMatrix();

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
