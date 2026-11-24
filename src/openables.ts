import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from "./babylon";
import type { Room } from "./house";
import type { Kit, OpenableSpec } from "./kit";
import type { Interactable, World } from "./world";

/** Seconds to open or shut, by hand and slowly enough not to be heard. */
const TAKES = { door: 0.75, flap: 0.8, drawer: 0.55 };
/** How loud it is to the ghost. */
const HEARD = 0.16;

/** A drawer, or the door of something too small to walk through. Nothing bumps into it. */
export class Openable implements Interactable {
  /** Invisible, to aim at. */
  readonly mesh: Mesh;
  /** What's seen of it. */
  readonly meshes: Mesh[];
  isOpen = false;
  /** 0..1 */
  private open: number;
  /** How far open it is when it's shut: some were never pushed all the way in, until somebody touches them. */
  private shutAt: number;
  private readonly moving: TransformNode;
  private readonly glow: StandardMaterial | null = null;

  constructor(
    private world: World,
    readonly room: Room,
    private spec: OpenableSpec,
  ) {
    const { scene } = world;
    const root = new TransformNode("openable", scene);
    root.rotationQuaternion = new Quaternion();
    spec.at.decompose(undefined, root.rotationQuaternion, root.position);
    this.moving = new TransformNode("openable", scene);
    this.moving.parent = root;
    this.meshes = spec.own.build([room]);
    for (const mesh of this.meshes) mesh.parent = this.moving;

    const [from, to] = [spec.from, spec.to];
    this.mesh = MeshBuilder.CreateBox("openable", { width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] }, scene);
    this.mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    this.mesh.visibility = 0;
    this.mesh.parent = this.moving;

    if (spec.lit) {
      // A bulb at the back of it, which comes on with the door.
      const [w, h] = spec.lit;
      const bulb = MeshBuilder.CreatePlane("openable-glow", { width: w, height: h }, scene);
      this.glow = new StandardMaterial("openable-glow", scene);
      this.glow.diffuseColor = Color3.FromHexString("#57543f");
      this.glow.specularColor = Color3.Black();
      this.glow.backFaceCulling = false;
      bulb.material = this.glow;
      bulb.parent = root;
      bulb.position.set(spec.lit[2], spec.lit[3], spec.lit[4]);
      bulb.isPickable = false;
    }

    this.open = this.shutAt = spec.ajar ?? 0;
    this.pose();
  }

  get name() {
    return this.spec.name;
  }

  /** Puts something on it, which goes with it. */
  attach(kit: Kit) {
    for (const mesh of kit.build([this.room])) mesh.parent = this.moving;
  }

  get center() {
    return this.mesh.getAbsolutePosition();
  }

  get isMoving() {
    return this.open !== this.target;
  }

  private get target() {
    return this.isOpen ? 1 : this.shutAt;
  }

  label() {
    return `${this.isOpen ? "Close" : "Open"} ${this.spec.name}`;
  }

  interact() {
    this.toggle();
    this.world.makeNoise(this.center, HEARD);
  }

  toggle() {
    this.shutAt = 0;
    this.isOpen = !this.isOpen;
    const { audio } = this.world;
    if (this.spec.kind === "drawer") audio.drawer(this.center);
    else if (this.isOpen) audio.cupboard(this.center);
  }

  /** Without a sound, for when nobody's looking. */
  openSilently() {
    this.shutAt = 0;
    this.isOpen = true;
    this.open = 1;
    this.pose();
  }

  update(dt: number) {
    if (!this.isMoving) return;
    const { target } = this;
    const step = dt / TAKES[this.spec.kind];
    // Quickest half way.
    const pace = 0.25 + 1.6 * Math.sin(Math.PI * Math.min(0.95, Math.max(0.05, this.open)));
    const left = target - this.open;
    this.open = Math.abs(left) <= step * pace ? target : this.open + Math.sign(left) * step * pace;
    this.pose();
    if (this.open === 0 && this.spec.kind !== "drawer") this.world.audio.cupboardShut(this.center);
  }

  private pose() {
    const { kind, by } = this.spec;
    if (kind === "drawer") this.moving.position.z = by * this.open;
    else if (kind === "door") this.moving.rotation.y = by * this.open;
    else this.moving.rotation.x = by * this.open;
    this.glow?.emissiveColor.copyFrom(GLOW).scaleInPlace(Math.min(1, this.open * 6));
    // Where it is gets asked before it's next drawn.
    this.moving.computeWorldMatrix(true);
    this.mesh.computeWorldMatrix(true);
  }
}

const GLOW = new Color3(0.95, 0.87, 0.62);

/** The water's been off at the street for years, so it only runs for the ghost. */
export class Tap implements Interactable {
  readonly mesh: Mesh;
  isRunning = false;
  private stream: Mesh;
  private stop = () => {};

  constructor(
    private world: World,
    readonly room: Room,
    /** Its spout, and how far the water falls. */
    readonly at: Vector3,
    drop: number,
  ) {
    const { scene } = world;
    this.mesh = MeshBuilder.CreateBox("tap", { width: 0.22, height: 0.34, depth: 0.28 }, scene);
    this.mesh.position.copyFrom(at);
    this.mesh.visibility = 0;
    this.stream = MeshBuilder.CreateCylinder("tap-water", { height: drop, diameterTop: 0.016, diameterBottom: 0.009, tessellation: 10 }, scene);
    this.stream.position.copyFrom(at).y -= drop / 2;
    this.stream.isPickable = false;
    const water = new StandardMaterial("tap-water", scene);
    water.diffuseColor = Color3.FromHexString("#4a4436");
    water.specularColor = new Color3(0.7, 0.7, 0.65);
    water.specularPower = 90;
    water.alpha = 0.62;
    this.stream.material = water;
    this.stream.isVisible = false;
    room.light.includedOnlyMeshes.push(this.stream);
  }

  label() {
    return this.isRunning ? "Turn off tap" : "Try tap";
  }

  interact() {
    if (this.isRunning) this.setRunning(false);
    else this.world.audio.pipes(this.at);
    this.world.makeNoise(this.at, 0.25);
  }

  setRunning(on: boolean) {
    if (on === this.isRunning) return;
    this.isRunning = on;
    this.stream.isVisible = on;
    this.stop();
    this.stop = on ? this.world.audio.startWater(this.at) : () => {};
    if (!on) this.world.audio.pipes(this.at);
  }
}

/** Everything that opens, the taps and the piano. */
export function buildOpenables(world: World) {
  const { kits, rooms } = world.house;
  for (const [room, kit] of kits) for (const spec of kit.openables) world.openables.push(new Openable(world, room, spec));
  world.taps.push(
    new Tap(world, rooms.kitchen, new Vector3(6.2, 1.13, 7.3), 0.23),
    new Tap(world, rooms.bathroom, new Vector3(-1.39, 0.97, 8.92), 0.12),
    new Tap(world, rooms.bathroom, new Vector3(-3.15, 0.75, 10.01), 0.43),
  );
  world.piano = new Piano(world, rooms["living room"], new Vector3(5.6, 0.69, 4.53));
}

/** Every key but those that are gone. */
export class Piano implements Interactable {
  readonly mesh: Mesh;

  constructor(
    private world: World,
    readonly room: Room,
    readonly at: Vector3,
  ) {
    this.mesh = MeshBuilder.CreateBox("piano-keys", { width: 1.3, height: 0.5, depth: 0.06 }, world.scene);
    // In front of the piano, which is solid up to its top.
    this.mesh.position.copyFrom(at).addInPlaceFromFloats(0, 0.2, -0.17);
    this.mesh.visibility = 0;
  }

  label() {
    return "Press a key";
  }

  /** Whichever they're looking at: low notes on the left of somebody sitting at it. */
  interact() {
    const { player } = this.world;
    const ray = player.camera.getForwardRay();
    const across = ray.direction.z > 0.05 ? ray.origin.x + (ray.direction.x * (this.at.z - ray.origin.z)) / ray.direction.z - this.at.x : 0;
    this.play(Math.max(-1, Math.min(1, across / 0.65)));
    this.world.makeNoise(this.at, 0.4);
  }

  /** `along` from -1 to 1. */
  play(along: number, strength = 1) {
    this.world.audio.piano(this.at, along, strength);
  }
}
