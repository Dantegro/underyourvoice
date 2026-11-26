import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "./babylon";
import { lightIn, type Room } from "./house";
import type { World } from "./world";

/** How fast its legs go, in radians a second, and how far they swing. */
const STRIDES = 13;
const SWINGS = 0.75;
/** Leaning into it. */
const LEANS = 0.1;
/** Metres a second. */
export const RUNS_AT = 3;
const COMES = 14;
const GOES = 11;

/** A child's shape, going through a doorway in the dark. All that's ever seen of them, and not for long enough to be sure of. */
export class Runner {
  readonly meshes: Mesh[];
  private readonly root: TransformNode;
  private readonly legs: TransformNode[];
  private level = 0;
  private time = 0;
  private litIn: Room | null = null;

  constructor(private world: World) {
    const { scene } = world;
    this.root = new TransformNode("runner", scene);
    const dark = new StandardMaterial("runner", scene);
    dark.diffuseColor = Color3.FromHexString("#15120f");
    dark.specularColor = Color3.Black();
    dark.maxSimultaneousLights = 5;
    const part = (parent: TransformNode, height: number, bottom: number, top: number, [x, y, z]: number[], lean = 0) => {
      const mesh = MeshBuilder.CreateCylinder("runner", { height, diameterBottom: bottom, diameterTop: top, tessellation: 12 }, scene);
      mesh.position.set(x, y, z);
      mesh.rotation.x = lean;
      mesh.parent = parent;
      return mesh;
    };
    const ball = (w: number, h: number, d: number, [x, y, z]: number[]) => {
      const mesh = MeshBuilder.CreateSphere("runner", { diameterX: w, diameterY: h, diameterZ: d, segments: 12 }, scene);
      mesh.position.set(x, y, z);
      mesh.parent = this.root;
      return mesh;
    };
    // A coat too big for them, with its hood up, and their arms held in.
    const body = [
      part(this.root, 0.5, 0.34, 0.23, [0, 0.66, 0]),
      ball(0.29, 0.17, 0.2, [0, 0.89, 0]),
      ball(0.185, 0.22, 0.2, [0, 1.02, 0.035]),
      // The hood, down to the shoulders behind.
      part(this.root, 0.2, 0.24, 0.1, [0, 0.98, -0.02], -0.35),
      part(this.root, 0.32, 0.075, 0.1, [-0.13, 0.76, 0.05], -0.7),
      part(this.root, 0.32, 0.075, 0.1, [0.13, 0.76, 0.05], -0.7),
    ];
    this.legs = [-1, 1].map((side) => {
      const hip = new TransformNode("runner-hip", scene);
      hip.parent = this.root;
      hip.position.set(side * 0.07, 0.5, 0);
      return hip;
    });
    const legs = this.legs.map((hip) => part(hip, 0.5, 0.075, 0.12, [0, -0.25, 0]));
    const merged = Mesh.MergeMeshes(body)!;
    merged.parent = this.root;
    // Merged as it leans, the body would lean twice.
    this.root.rotation.x = LEANS;
    this.meshes = [merged, ...legs];
    for (const mesh of this.meshes) {
      mesh.name = "runner";
      mesh.material = dark;
      mesh.isPickable = false;
      // It's what keeps the moon off them indoors.
      mesh.receiveShadows = true;
    }
    this.root.setEnabled(false);
  }

  /** Where they are and which way they're going, or null once there's nothing to see. They run on while they fade. */
  update(dt: number, at: { position: Vector3; heading: number } | null) {
    if (!at && this.level === 0) return;
    this.level += ((at ? 1 : 0) - this.level) * (1 - Math.exp(-(at ? COMES : GOES) * dt));
    if (!at && this.level < 0.02) {
      this.level = 0;
      this.root.setEnabled(false);
      return;
    }
    this.root.setEnabled(true);
    for (const mesh of this.meshes) mesh.visibility = this.level;
    this.time += dt;
    if (at) {
      this.root.position.set(at.position.x, 0, at.position.z);
      this.root.rotation.y = at.heading;
    } else {
      this.root.position.x += Math.sin(this.root.rotation.y) * RUNS_AT * dt;
      this.root.position.z += Math.cos(this.root.rotation.y) * RUNS_AT * dt;
    }
    const swing = Math.sin(this.time * STRIDES) * SWINGS;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    // Still lit by where it is while it fades, which may be past a doorway.
    // In a wall or past a window it keeps the last room's light: roomAt would say the hallway.
    if (!this.world.isIndoors(this.root.position)) return;
    const room = this.world.roomAt(this.root.position);
    if (room === this.litIn) return;
    this.litIn = room;
    for (const mesh of this.meshes) lightIn(room, this.world.rooms, mesh);
  }
}
