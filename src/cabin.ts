import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexBuffer } from "./babylon";
import { NECK, seatedBody, seatedHead, seatedMesh, seatedSmall } from "./seated";

export type Vec = [number, number, number];
type Scene = Mesh["_scene"];

/**
 * How bright the cabin's glow is baked. A material gives off no more than 1, so it's all in what's baked, and from inside the
 * cabin is drawn at `DIM` of it, to leave room for lightning and whoever's passing.
 */
const GLOW = 10;
export const DIM = 0.3;
/**
 * Where the terminal is and how it's tipped, and where its light and the dials' fall from. Left-hand drive, as a county car
 * in America is: the wheel on the left and the terminal turned to whoever rides on the right. It was built the other way
 * round, and the first frame of the game was a right-hand drive keeping left under a sheriff's terminal.
 */
export const TERMINAL: Vec = [0.03, 0.93, 0.47];
const TIPPED: Vec = [0.3, -0.42, 0];
const GLOWS: { at: Vec; color: Vec; power: number }[] = [
  { at: [0.1, 1.0, 0.36], color: [1, 0.62, 0.2], power: 0.022 },
  { at: [-0.36, 0.92, 0.46], color: [1, 0.7, 0.3], power: 0.006 },
];
/** What comes in at the windscreen from the sky and the road ahead. */
const SKY: Vec = [0.5, 0.6, 0.85];
/** Dispatch's seat, and about where their head is. */
const DRIVER: [number, number] = [-0.36, -0.06];
export const MARSH: Vec = [-0.36, 1.26, -0.2];

const VINYL: Vec = [0.2, 0.19, 0.18];
const SEAT: Vec = [0.24, 0.17, 0.11];
const LINING: Vec = [0.3, 0.29, 0.26];
const STEEL: Vec = [0.09, 0.1, 0.12];
/** The cage between the front and the back: bright steel, so the terminal picks it out. As dark as the rest, it wasn't there. */
const BARS: Vec = [0.42, 0.42, 0.44];
const CLOTH: Vec = [0.11, 0.12, 0.17];

/** Gives off what it's told to and takes no light: there's no room on a material for one more. */
export function unlit(scene: Scene, name: string) {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  return m;
}

export interface Cabin {
  /** Facing +z, dispatch on the right, the ground at nothing. */
  root: TransformNode;
  /** Everything of it but the lights: how much of its baked glow shows. */
  material: StandardMaterial;
  /** The terminal's face, the dials and the radio's light. */
  screen: StandardMaterial;
  dials: StandardMaterial;
  /** Dispatch at the wheel, their head on its own, to turn, and sat back with their hands off it, parked. */
  body: Mesh;
  head: Mesh;
  resting: Mesh;
  /** Somebody else sitting in it, their seat's middle across and along. */
  rider(x: number, z: number): Mesh;
  /** Somebody small asleep in the back (`seatedSmall`). */
  small(x: number, z: number): Mesh;
}

/**
 * The inside of dispatch's car: the one they're driven there in (`ride.ts`), and the same one seen through the glass of the
 * car at the gate (`car.ts`). Lit by no light: what the terminal, the dials and the sky give each surface is worked out once,
 * into its corners. `isSatIn` adds what's only seen from a seat: floor, doors, roof and their own legs. From outside those are
 * the car's own body. `gain` bakes it that much brighter, for where it's seen through dark glass.
 */
export function buildCabin(scene: Scene, name: string, isSatIn: boolean, gain = 1): Cabin {
  const root = new TransformNode(name, scene);
  const material = unlit(scene, `${name}-cabin`);
  material.emissiveColor.setAll(DIM);

  // What the dials and the terminal light of a surface, and the sky through the glass, with nothing in the way.
  const glowOn = (p: Vector3, n: Vector3, albedo: Vec, out: number[], isEdged: boolean) => {
    const lit = [0.0012, 0.0013, 0.0016];
    for (const { at, color, power } of GLOWS) {
      const [dx, dy, dz] = [at[0] - p.x, at[1] - p.y, at[2] - p.z];
      const d2 = dx * dx + dy * dy + dz * dz;
      const facing = Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / Math.sqrt(d2 + 1e-6));
      // Never much, however near: right by the tube its own case glowed like a lamp. On somebody, only what's turned to it:
      // lit all round, a face was an orange mask, and the side away from the tube is what makes it a head.
      const got = isEdged ? (1.5 * power * (0.04 + facing ** 2)) / (d2 + 0.35) : (power * (0.15 + 0.85 * facing)) / (d2 + 0.35);
      for (let i = 0; i < 3; i++) lit[i] += got * color[i];
    }
    const sky = 0.0035 * Math.max(0, 0.35 * n.y + 0.9 * n.z + 0.2);
    // The night through the side and back windows on the back seat and the cage, so looking round there's something there.
    const behind = p.z < -0.55 ? 0.0016 * Math.max(0, 0.6 + 0.4 * n.y) : 0;
    for (let i = 0; i < 3; i++) out.push(((lit[i] + (isEdged ? 0.5 : 1) * sky * SKY[i] + behind * SKY[i]) * albedo[i] * GLOW * gain) / DIM);
    out.push(1);
  };
  let into: Mesh[] = [];
  /** Bakes where it's been put, and how lit it is there, into the mesh. */
  const lit = (mesh: Mesh, albedo?: Vec, isEdged = false) => {
    mesh.bakeTransformIntoVertices(mesh.computeWorldMatrix(true));
    mesh.parent = null;
    mesh.position.setAll(0);
    mesh.rotation.setAll(0);
    mesh.scaling.setAll(1);
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
    // What it's made of is one colour, or in its own corners already.
    const own = albedo ? null : mesh.getVerticesData(VertexBuffer.ColorKind)!;
    const colors: number[] = [];
    const [p, n] = [new Vector3(), new Vector3()];
    for (let i = 0; i < positions.length; i += 3) {
      const made: Vec = albedo ?? [own![(i / 3) * 4], own![(i / 3) * 4 + 1], own![(i / 3) * 4 + 2]];
      glowOn(p.set(positions[i], positions[i + 1], positions[i + 2]), n.set(normals[i], normals[i + 1], normals[i + 2]), made, colors, isEdged);
    }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors);
    into.push(mesh);
    return mesh;
  };
  const box = (from: Vec, to: Vec, albedo: Vec, turn: Vec = [0, 0, 0], parent: TransformNode | null = null) => {
    const m = MeshBuilder.CreateBox(name, { width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] }, scene);
    m.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    m.rotation.set(...turn);
    m.parent = parent;
    return lit(m, albedo);
  };
  const tube = (a: Vec, b: Vec, radius: number, albedo: Vec) => lit(MeshBuilder.CreateTube(name, { path: [new Vector3(...a), new Vector3(...b)], radius, tessellation: 10, cap: Mesh.CAP_ALL }, scene), albedo);
  const ball = (at: Vec, size: Vec, albedo: Vec) => {
    const m = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 14 }, scene);
    m.position.set(...at);
    m.scaling.set(...size);
    return lit(m, albedo);
  };
  const group = (called: string, build: () => void) => {
    into = [];
    build();
    const merged = Mesh.MergeMeshes(into, true, true)!;
    merged.name = `${name}-${called}`;
    merged.material = material;
    merged.parent = root;
    merged.isPickable = false;
    return merged;
  };

  const terminal = new TransformNode(name, scene);
  terminal.position.set(...TERMINAL);
  terminal.rotation.set(...TIPPED);
  group("fittings", () => {
    // The dash and the hood over the dials.
    box([-0.8, 0.62, 0.52], [0.8, 0.9, 0.96], VINYL);
    box([-0.6, 0.9, 0.5], [-0.13, 0.99, 0.66], VINYL);
    // Between the seats, and the county's radio under the dash with its mic on a hook.
    box([-0.1, 0.3, -0.5], [0.1, 0.55, 0.52], VINYL);
    box([-0.13, 0.6, 0.4], [0.15, 0.7, 0.52], STEEL);
    box([-0.2, 0.6, 0.44], [-0.15, 0.7, 0.5], VINYL);
    // The terminal: a tube in a steel box on a post, tipped up and toward whoever's riding, with its keys under it.
    tube([0.03, 0.55, 0.5], [0.03, 0.8, 0.52], 0.03, STEEL);
    box([-0.15, -0.12, 0], [0.15, 0.12, 0.26], STEEL, [0, 0, 0], terminal);
    box([-0.135, -0.105, -0.012], [-0.115, 0.105, 0.002], VINYL, [0, 0, 0], terminal);
    box([0.115, -0.105, -0.012], [0.135, 0.105, 0.002], VINYL, [0, 0, 0], terminal);
    box([-0.135, 0.085, -0.012], [0.135, 0.105, 0.002], VINYL, [0, 0, 0], terminal);
    box([-0.135, -0.105, -0.012], [0.135, -0.085, 0.002], VINYL, [0, 0, 0], terminal);
    box([-0.15, -0.17, -0.13], [0.15, -0.14, 0.02], VINYL, [0.35, 0, 0], terminal);
    // The wheel and its column.
    const wheel = MeshBuilder.CreateTorus(name, { diameter: 0.38, thickness: 0.032, tessellation: 28 }, scene);
    wheel.position.set(-0.36, 0.97, 0.4);
    wheel.rotation.x = -1.12;
    lit(wheel, VINYL);
    tube([-0.36, 0.97, 0.4], [-0.36, 0.84, 0.62], 0.03, VINYL);
    tube([-0.52, 0.97, 0.4], [-0.2, 0.97, 0.4], 0.016, VINYL);
    for (const side of [-1, 1]) {
      // Seats in front: the cushion with its rolled edge, the back let a little down with bolsters up its sides and a roll along
      // its top, and a stuffed headrest. Seen from the back seat, flat slabs had read as two crates.
      const x = side * 0.36;
      box([x - 0.24, 0.42, -0.46], [x + 0.24, 0.56, 0.08], SEAT);
      ball([x, 0.52, 0.08], [0.48, 0.1, 0.12], SEAT);
      box([x - 0.2, 0.52, -0.5], [x + 0.2, 1.12, -0.42], SEAT, [-0.16, 0, 0]);
      for (const edge of [-1, 1]) box([x + edge * 0.215 - 0.035, 0.54, -0.5], [x + edge * 0.215 + 0.035, 1.1, -0.37], SEAT, [-0.16, 0, 0]);
      ball([x, 1.12, -0.5], [0.47, 0.1, 0.14], SEAT);
      ball([x, 1.23, -0.525], [0.27, 0.17, 0.1], SEAT);
    }
    // The mirror, the cage between the front and the back (its frame, the bars, and the panel under them), the bench there, and
    // the shelf under the back glass.
    box([-0.11, 1.3, 0.3], [0.11, 1.37, 0.32], STEEL);
    for (let x = -0.66; x < 0.67; x += 0.11) tube([x, 1.02, -0.62], [x, 1.42, -0.62], 0.007, BARS);
    for (const y of [1.04, 1.4]) tube([-0.7, y, -0.62], [0.7, y, -0.62], 0.014, BARS);
    for (const x of [-0.7, 0.7]) tube([x, 0.56, -0.62], [x, 1.42, -0.62], 0.018, BARS);
    box([-0.7, 0.56, -0.64], [0.7, 1.02, -0.62], STEEL);
    box([-0.72, 0.42, -1.32], [0.72, 0.54, -0.8], SEAT);
    box([-0.72, 0.54, -1.46], [0.72, 1.08, -1.32], SEAT, [-0.12, 0, 0]);
    box([-0.72, 0.88, -1.62], [0.72, 0.92, -1.4], VINYL);
  });
  terminal.dispose();
  if (isSatIn)
    group("shell", () => {
      // Floor, the wall under the dash, the top of the dash up to the glass, and the hood out in front.
      box([-0.8, 0.3, -1.6], [0.8, 0.34, 1], STEEL);
      box([-0.8, 0.3, 0.9], [0.8, 0.64, 0.96], VINYL);
      box([-0.8, 0.88, 0.62], [0.8, 0.93, 0.98], VINYL, [-0.12, 0, 0]);
      box([-0.82, 0.62, 0.98], [0.82, 0.84, 2.45], STEEL);
      // The roof and what holds it up, and the doors under the glass.
      box([-0.72, 1.41, -1.5], [0.72, 1.46, 0.34], LINING);
      for (const side of [-1, 1]) {
        tube([side * 0.79, 0.92, 0.94], [side * 0.68, 1.42, 0.32], 0.04, STEEL);
        tube([side * 0.8, 0.9, -0.3], [side * 0.7, 1.42, -0.3], 0.045, STEEL);
        tube([side * 0.8, 0.9, -1.42], [side * 0.66, 1.42, -1.22], 0.06, STEEL);
        tube([side * 0.69, 1.42, 0.32], [side * 0.69, 1.42, -1.3], 0.035, LINING);
        const [x1, x2] = side > 0 ? [0.78, 0.84] : [-0.84, -0.78];
        box([x1, 0.3, -1.6], [x2, 0.9, 0.98], VINYL);
        box([side > 0 ? 0.7 : -0.78, 0.7, -0.25], [side > 0 ? 0.78 : -0.7, 0.75, 0.45], VINYL);
      }
      box([-0.7, 1.36, 0.3], [0.7, 1.43, 0.36], LINING);
      box([-0.82, 0.3, -1.66], [0.82, 0.9, -1.6], STEEL);
      // Their own legs, to look down at.
      for (const x of [0.27, 0.46]) {
        tube([x, 0.62, -0.2], [x, 0.64, 0.24], 0.075, CLOTH);
        tube([x, 0.64, 0.24], [x, 0.38, 0.5], 0.06, CLOTH);
      }
    });

  // Somebody sitting (`seated.ts`): lit from under by the dials, and by the terminal on the side toward it.
  // Dispatch edged by it, and dark on the side away: somebody seen against the window, not a face lit to be studied.
  const sits = (x: number, z: number, isDriving: boolean, isEdged = false) => lit(seatedMesh(scene, name, seatedBody(scene, isDriving), x, z), undefined, isEdged);
  const headOf = (x: number, z: number, isEdged = false) => lit(seatedMesh(scene, name, seatedHead(scene), x, z), undefined, isEdged);
  const body = group("marsh", () => sits(...DRIVER, true, true));
  // Parked, the engine off: sat back, hands off the wheel and in their lap.
  const resting = group("marsh-resting", () => sits(...DRIVER, false, true));
  resting.setEnabled(false);
  const head = group("marsh-head", () => headOf(...DRIVER, true));
  head.setPivotPoint(new Vector3(DRIVER[0] + NECK[0], NECK[1], DRIVER[1] + NECK[2]));
  const rider = (x: number, z: number) =>
    group("rider", () => {
      sits(x, z, false);
      headOf(x, z);
    });

  const small = (x: number, z: number) => group("small", () => lit(seatedMesh(scene, name, seatedSmall(scene), x, z)));

  // The terminal's face, the dials, and the radio's one red light.
  const screen = unlit(scene, `${name}-screen`);
  const glass = MeshBuilder.CreatePlane(`${name}-screen`, { width: 0.232, height: 0.172 }, scene);
  glass.position.set(...TERMINAL);
  glass.rotation.set(...TIPPED);
  glass.locallyTranslate(new Vector3(0, 0, -0.004));
  glass.material = screen;
  const dials = unlit(scene, `${name}-dials`);
  dials.emissiveColor.set(0.05, 0.034, 0.012);
  const lights = [glass];
  for (const x of [-0.27, -0.45]) {
    const dial = MeshBuilder.CreateDisc(`${name}-dial`, { radius: 0.036, tessellation: 20 }, scene);
    dial.position.set(x, 0.945, 0.497);
    dial.material = dials;
    lights.push(dial);
  }
  const on = unlit(scene, `${name}-on`);
  on.emissiveColor.set(0.5, 0.03, 0.02);
  const led = MeshBuilder.CreateDisc(`${name}-on`, { radius: 0.006, tessellation: 8 }, scene);
  led.position.set(-0.09, 0.67, 0.398);
  led.material = on;
  lights.push(led);
  for (const mesh of lights) {
    mesh.parent = root;
    mesh.isPickable = false;
  }
  return { root, material, screen, dials, body, head, resting, rider, small };
}
