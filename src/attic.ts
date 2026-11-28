import { Color3, MeshBuilder, StandardMaterial, Vector3, type Scene } from "./babylon";
import { ATTIC } from "./exterior";

const DARK = new Color3(0.012, 0.014, 0.018);

/**
 * The attic window, in the gable over the front door: dark glass, with nothing behind it. Its hatch is nailed shut. There used
 * to be a light in it now and then, with somebody at the glass; taken out on 2026-11-28.
 */
export function buildAtticPane(scene: Scene) {
  const { x, y, z, width, height } = ATTIC;
  const pane = new StandardMaterial("attic", scene);
  pane.diffuseColor = Color3.Black();
  pane.specularColor = Color3.Black();
  pane.emissiveColor = DARK.clone();
  const mesh = MeshBuilder.CreatePlane("attic", { width, height }, scene);
  mesh.position.copyFrom(new Vector3(x, y + height / 2, z - 0.006));
  mesh.material = pane;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
}
