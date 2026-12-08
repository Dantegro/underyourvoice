import { Mesh, MeshBuilder, TransformNode, Vector2, Vector3, type Scene, type ShaderMaterial } from "./babylon";

/** How much taller it stands than it's modelled: about 1.98 m (2026-12-08, was 1.9), a little taller than anybody who could be there. */
export const TALLER = 1.12;
/** How high its head is in its own model, before `TALLER`. */
export const MODEL_HEAD = 1.57;
/** How high its head is above its feet, standing. */
export const HEAD_HEIGHT = MODEL_HEAD * TALLER;
/** The top of its head. */
export const CROWN = 1.768 * TALLER;
/** How far its head hangs in front of its feet. */
export const HEAD_FORWARD = 0.15;
/** Where an ordinary body's neck starts to crane from. */
export const CRANE_FROM = 1.15;
/** How far its head goes sideways at full crane. */
export const CRANE_REACH = 0.3;
const AROUND = 24;
/** One shoulder sits higher than the other. */
export const UNEVEN = 0.045;

/** Height, half width, half depth and how far forward, from the ground up. One unbroken shape, so nothing shows a joint. */
export type Ring = [number, number, number, number];

/** How a body's made, and where it bends. */
export interface Build {
  rings: Ring[];
  /** Where its neck turns and bows, from and to, and how far forward it bows from. */
  neck: [number, number];
  neckForward: number;
  /** Where its arms turn. */
  shoulder: [number, number, number];
  /** How high its eyes are in its own model, how far forward of its feet, and where its neck starts to crane from. */
  head: number;
  headForward: number;
  craneFrom: number;
  /** Added to its heights where its face is drawn, so a smaller body's face lands where the shader draws one. */
  uvLift?: number;
}

/** Sideways, around and down, as for `Figure.pose`. */
export interface Bend {
  crane: number;
  turn: number;
  bow: number;
}

/** How its eyes are. */
export interface Light {
  /** How far they're open, 0..1. */
  open: number;
  isRed: boolean;
  /** How much light there is on it, 0..1. */
  lit: number;
}

/** Tipped forward about the base of its neck: how high that leaves a point, and how far forward. */
export const bowedHeight = ({ neck, neckForward }: Build, height: number, forward: number, by: number) =>
  neck[0] + (height - neck[0]) * Math.cos(by) - (forward - neckForward) * Math.sin(by);
export const bowedForward = ({ neck, neckForward }: Build, height: number, forward: number, by: number) =>
  neckForward + (forward - neckForward) * Math.cos(by) + (height - neck[0]) * Math.sin(by);

/** A point on it, across from the middle and ahead of it, as it's bent. */
export function bent(build: Build, y: number, across: number, ahead: number, forward: number, bend: Bend) {
  return bentToRef(build, y, across, ahead, forward, bend, new Vector3());
}

/** The same into `ref`, since a turning body asks for hundreds of them a frame. */
function bentToRef(build: Build, y: number, across: number, ahead: number, forward: number, { crane, turn, bow }: Bend, ref: Vector3) {
  const { neck, shoulder, head, craneFrom } = build;
  const t = Math.max(0, (y - craneFrom) / (head - craneFrom));
  const aside = crane * CRANE_REACH * Math.min(1.2, t * t);
  const tilt = crane * 0.9 * Math.min(1, t);
  const up = Math.min(1, Math.max(0, (y - neck[0]) / (neck[1] - neck[0])));
  const sin = Math.sin(turn * up);
  const cos = Math.cos(turn * up);
  const x = across * cos + ahead * sin;
  const shrug = (x / shoulder[0]) * (UNEVEN / 2) * Math.max(0, 1 - Math.abs(y - shoulder[1] + 0.05) / 0.2);
  const height = y + shrug - x * Math.sin(tilt) - Math.abs(crane) * 0.06 * t;
  const ahead2 = forward + ahead * cos - across * sin;
  return ref.set(aside + x * Math.cos(tilt), bowedHeight(build, height, ahead2, bow * up), bowedForward(build, height, ahead2, bow * up));
}

/** Its rings, the upper ones pushed sideways and tilted as it cranes, and the head's turned and bowed. */
function paths(build: Build, bend: Bend) {
  return build.rings.map(([y, width, depth, forward]) =>
    Array.from({ length: AROUND }, (_, i) => {
      const a = (i / AROUND) * Math.PI * 2;
      return bent(build, y, Math.cos(a) * width, -Math.sin(a) * depth, forward, bend);
    }),
  );
}

const STRAIGHT: Bend = { crane: 0, turn: 0, bow: 0 };

function dress(mesh: Mesh, parent: TransformNode, material: ShaderMaterial) {
  mesh.parent = parent;
  mesh.material = material;
  mesh.isPickable = false;
  // Its bounds don't follow its bending.
  mesh.alwaysSelectAsActiveMesh = true;
  return mesh;
}

/** From the neck down, in one piece with its head. What's drawn on it goes around it and up it, so that it stays there however it's bent. */
export function buildBody(scene: Scene, build: Build, parent: TransformNode, material: ShaderMaterial) {
  const lift = build.uvLift ?? 0;
  const uvs = build.rings.flatMap(([y]) => Array.from({ length: AROUND + 1 }, (_, i) => new Vector2(i / AROUND, y + lift)));
  return dress(MeshBuilder.CreateRibbon("figure-body", { pathArray: paths(build, STRAIGHT), closePath: true, updatable: true, uvs }, scene), parent, material);
}

/** Each body's rings, kept from one bending to the next. */
const kept = new WeakMap<Mesh, Vector3[][]>();

export function bendBody(body: Mesh, build: Build, bend: Bend) {
  let rings = kept.get(body);
  if (!rings) kept.set(body, (rings = paths(build, bend)));
  else {
    for (let ring = 0; ring < rings.length; ring++) {
      const [y, width, depth, forward] = build.rings[ring];
      for (let i = 0; i < AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        bentToRef(build, y, Math.cos(a) * width, -Math.sin(a) * depth, forward, bend, rings[ring][i]);
      }
    }
  }
  // Updating the ribbon writes into its own position and normal arrays.
  MeshBuilder.CreateRibbon("figure-body", { pathArray: rings, closePath: true, instance: body });
}

/** Something that hangs from a joint. Drawn where it is on the body, which is what it's faded by. */
export function buildLimb(scene: Scene, joint: Vector3, parent: TransformNode, material: ShaderMaterial, path: Vector3[], thick: number[]) {
  const limb = MeshBuilder.CreateTube("figure-limb", { path, radiusFunction: (i) => thick[i], tessellation: 12, cap: Mesh.CAP_ALL }, scene);
  dress(limb, parent, material);
  limb.position.copyFrom(joint).scaleInPlace(-1);
  return limb;
}

export function buildJoint(scene: Scene, at: Vector3, parent: TransformNode) {
  const joint = new TransformNode("figure-joint", scene);
  joint.parent = parent;
  joint.position.copyFrom(at);
  return joint;
}
