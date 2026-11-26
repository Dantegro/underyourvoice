import { Color3, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3, type Mesh } from "@babylonjs/core";

/** How high its head is above its feet, standing. */
export const HEAD_HEIGHT = 1.94;

/** The ghost's visible form: too tall, too thin, hunched, arms too long. Hidden until the ghost shows itself. */
export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private legs: TransformNode[] = [];
  private arms: TransformNode[] = [];
  /** Fingers around the edge of a doorway, for peeking. */
  private grip: TransformNode;

  constructor(scene: Scene) {
    this.root = new TransformNode("figure", scene);
    const mat = new StandardMaterial("figure", scene);
    mat.diffuseColor = Color3.FromHexString("#0b0a0a");
    mat.specularColor = Color3.Black();

    const joint = (parent: TransformNode, x: number, y: number, z: number) => {
      const node = new TransformNode("figure-joint", scene);
      node.parent = parent;
      node.position.set(x, y, z);
      return node;
    };
    const add = (mesh: Mesh, parent: TransformNode, x: number, y: number, z: number, tilt = 0, roll = 0) => {
      mesh.parent = parent;
      mesh.position.set(x, y, z);
      mesh.rotation.set(tilt, 0, roll);
      mesh.material = mat;
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      this.meshes.push(mesh);
      return mesh;
    };
    const limb = (length: number, top: number, bottom: number) =>
      MeshBuilder.CreateCylinder("figure-limb", { height: length, diameterTop: top, diameterBottom: bottom, tessellation: 12 }, scene);
    const round = (x: number, y: number, z: number) =>
      MeshBuilder.CreateSphere("figure-part", { diameterX: x, diameterY: y, diameterZ: z, segments: 12 }, scene);

    // It faces +z. The back curves forward, so the head hangs in front of the chest.
    add(limb(0.66, 0.32, 0.2), this.root, 0, 1.3, 0.04, 0.2);
    add(round(0.3, 0.34, 0.2), this.root, 0, 1.0, -0.02);
    add(round(0.5, 0.24, 0.26), this.root, 0, 1.6, 0.1, 0.35);
    add(limb(0.28, 0.07, 0.1), this.root, 0, 1.75, 0.19, 0.6);
    add(round(0.19, 0.31, 0.22), this.root, 0.03, 1.94, 0.28, 0.3, -0.38);

    for (const side of [-1, 1]) {
      const hip = joint(this.root, side * 0.09, 1.02, 0);
      add(limb(1.02, 0.12, 0.06), hip, 0, -0.51, 0);
      add(round(0.14, 0.2, 0.14), hip, 0, -0.02, 0);
      this.legs.push(hip);

      const shoulder = joint(this.root, side * 0.25, 1.62, 0.1);
      shoulder.rotation.z = side * 0.07;
      add(limb(0.66, 0.085, 0.06), shoulder, 0, -0.33, 0);
      add(round(0.13, 0.16, 0.14), shoulder, 0, -0.01, 0);
      const elbow = joint(shoulder, 0, -0.66, 0);
      elbow.rotation.x = -0.18;
      add(limb(0.68, 0.06, 0.04), elbow, 0, -0.34, 0);
      add(round(0.065, 0.065, 0.065), elbow, 0, 0, 0);
      for (let i = 0; i < 4; i++) add(limb(0.2, 0.018, 0.008), elbow, (i - 1.5) * 0.02, -0.76, 0, -0.1, (i - 1.5) * 0.12);
      this.arms.push(shoulder);
    }

    this.grip = new TransformNode("figure-grip", scene);
    for (let i = 0; i < 4; i++) {
      // Across the edge, from behind the wall around to the face of it.
      add(limb(0.17, 0.022, 0.015), this.grip, 0, i * 0.032, 0, 0, Math.PI / 2 + (i - 1.5) * 0.09);
    }
    this.hide();
  }

  show() {
    this.root.setEnabled(true);
  }

  hide() {
    this.root.setEnabled(false);
    this.grip.setEnabled(false);
    this.pose();
  }

  /** Turns to face along a horizontal direction. */
  face(direction: Vector3) {
    this.root.rotation.y = Math.atan2(direction.x, direction.z);
  }

  /** `stride` swings its legs, 0 for standing. `lean` tips it sideways from the feet, toward its own right. */
  pose(stride = 0, lean = 0) {
    this.root.rotation.z = -lean;
    this.legs.forEach((leg, i) => (leg.rotation.x = Math.sin(stride) * 0.42 * (i ? 1 : -1)));
    // Its arms hardly swing.
    this.arms.forEach((arm, i) => (arm.rotation.x = -0.06 + Math.sin(stride) * 0.08 * (i ? -1 : 1)));
  }

  /** Where its head is. */
  get head() {
    const r = this.root.rotation;
    const up = Math.cos(r.z) * HEAD_HEIGHT;
    const right = -Math.sin(r.z) * HEAD_HEIGHT;
    const { x, y, z } = this.root.position;
    return new Vector3(x + Math.cos(r.y) * right, y + up, z - Math.sin(r.y) * right);
  }

  /** Puts its fingers around an edge, pointing along `across`. */
  holdEdge(at: Vector3, across: Vector3) {
    this.grip.position.copyFrom(at);
    this.grip.rotation.y = Math.atan2(-across.z, across.x);
    this.grip.setEnabled(true);
  }

  letGo() {
    this.grip.setEnabled(false);
  }
}
