import { Color3, MeshBuilder, Scene, StandardMaterial, TransformNode } from "@babylonjs/core";

/** The ghost's visible form: a too-tall, too-thin silhouette. Hidden until the ghost shows itself. */
export function buildFigure(scene: Scene) {
  const root = new TransformNode("figure", scene);

  const mat = new StandardMaterial("figure", scene);
  mat.diffuseColor = Color3.FromHexString("#0b0a0a");
  mat.specularColor = Color3.Black();

  const body = MeshBuilder.CreateCylinder("figure-body", { height: 1.95, diameterTop: 0.4, diameterBottom: 0.28 }, scene);
  body.position.y = 0.975;
  const head = MeshBuilder.CreateSphere("figure-head", { diameterX: 0.22, diameterY: 0.34, diameterZ: 0.24 }, scene);
  head.position.set(0.04, 2.13, 0);
  head.rotation.z = -0.35;
  const meshes = [body, head];
  for (const side of [-1, 1]) {
    const arm = MeshBuilder.CreateCylinder("figure-arm", { height: 1.5, diameterTop: 0.1, diameterBottom: 0.06 }, scene);
    arm.position.set(side * 0.27, 1.15, 0);
    arm.rotation.z = side * 0.08;
    meshes.push(arm);
  }
  for (const mesh of meshes) {
    mesh.parent = root;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
  }
  root.setEnabled(false);
  return { root, meshes };
}
