import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from "./babylon";
import type { Obstacle } from "./body";
import { BARRIER, CLIMBABLE, type Room } from "./house";
import type { Kit, OpenableSpec } from "./kit";
import { isItsOwn } from "./past";
import type { Interactable, World } from "./world";

/** Seconds to open or shut, by hand and slowly enough not to be heard. */
const TAKES = { door: 0.75, flap: 0.8, drawer: 0.55 };
/** How much of its depth a drawer slides out. */
const SLIDES = 0.72;
/** How loud it is to the ghost. */
const HEARD = 0.16;

/** Open less than this it's as good as shut, and in nobody's way. */
const AJAR = 0.02;
/** Higher than this it's over a counter, out of everybody's way. */
const OVERHEAD = 1.4;
/** How far it reaches behind its face and in front of it. */
const BACK = -0.03;
const FACE = 0.02;
/** The player's radius, with a little slack, and how fast it nudges them along. */
const CLEARANCE = 0.32;
const NUDGES = 1.2;
/** The player's body is an ellipsoid this wide and half this tall, centred this high, so it's narrower near the top. */
const BODY = { radius: 0.3, half: 0.85, centre: 0.9 };

/** A drawer, or the door of something too small to walk through. */
/** Further than this from its hinge, the player can't be in it, so there's no measuring how near. */
const FAR = 3;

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
  private readonly root: TransformNode;
  private readonly yaw: number;
  private readonly moving: TransformNode;
  /** What the player bumps into. Solid only some of the time. */
  readonly barrier: Mesh;
  readonly isOverhead: boolean;
  /** Nearer than this, the player is in it already: the body can't get this close at its height. */
  private readonly inside: number;
  /** Radians a second, for what it runs into. */
  private turning = 0;
  private readonly glow: StandardMaterial | null = null;
  private held: Mesh | null = null;

  constructor(
    private world: World,
    readonly room: Room,
    private spec: OpenableSpec,
  ) {
    const { scene } = world;
    const root = (this.root = new TransformNode("openable", scene));
    root.rotationQuaternion = new Quaternion();
    spec.at.decompose(undefined, root.rotationQuaternion, root.position);
    this.yaw = root.rotationQuaternion.toEulerAngles().y;
    this.moving = new TransformNode("openable", scene);
    this.moving.parent = root;
    this.meshes = spec.own.build([room]);
    for (const mesh of this.meshes) mesh.parent = this.moving;

    const [from, to] = [spec.from, spec.to];
    this.mesh = MeshBuilder.CreateBox("openable", { width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] }, scene);
    this.mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    this.mesh.visibility = 0;
    this.mesh.parent = this.moving;

    // Down to the floor if it's low enough to climb.
    const [bottom, top] = [root.position.y + from[1], root.position.y + to[1]];
    const [low, high] = [bottom < CLIMBABLE ? 0 : bottom, Math.max(top, CLIMBABLE)];
    this.isOverhead = bottom > OVERHEAD;
    const off = Math.max(0, low - BODY.centre, BODY.centre - high);
    this.inside = BODY.radius * Math.sqrt(Math.max(0, 1 - (off / BODY.half) ** 2)) - 0.03;
    this.barrier = MeshBuilder.CreateBox(BARRIER, { width: to[0] - from[0], height: high - low, depth: 1 }, scene);
    this.barrier.position.set(this.mesh.position.x, (low + high) / 2 - root.position.y, 0);
    this.barrier.parent = spec.kind === "door" ? this.moving : root;
    this.barrier.visibility = 0;
    this.barrier.isPickable = false;

    if (spec.lit) {
      // A bulb at the back of it, which comes on with the door.
      const [w, h] = spec.lit;
      const bulb = MeshBuilder.CreatePlane("openable-glow", { width: w, height: h }, scene);
      this.glow = new StandardMaterial("openable-glow", scene);
      this.glow.diffuseColor = Color3.FromHexString("#57543f");
      this.glow.specularColor = Color3.Black();
      this.glow.backFaceCulling = false;
      bulb.material = this.glow;
      bulb.receiveShadows = true;
      bulb.parent = root;
      bulb.position.set(spec.lit[2], spec.lit[3], spec.lit[4]);
      bulb.isPickable = false;
    }

    this.open = this.shutAt = spec.ajar ?? 0;
    this.pose();
  }

  get kind() {
    return this.spec.kind;
  }

  get name() {
    return this.spec.name;
  }

  /** Puts something on it, which goes with it. */
  attach(kit: Kit) {
    for (const mesh of kit.build([this.room])) mesh.parent = this.moving;
  }

  /** Keeps a sheet of paper in it: lying in a drawer, or stuck to the inside of a door. */
  hold(sheet: Mesh) {
    const { kind, from, to, by } = this.spec;
    const across = (from[0] + to[0]) / 2;
    sheet.parent = this.moving;
    if (kind === "drawer") {
      const depth = by / SLIDES;
      const fits = Math.min(1, (to[0] - from[0] - 0.08) / 0.2, (depth * 0.5) / 0.25);
      sheet.scaling.setAll(fits);
      sheet.position.set(across + (Math.random() - 0.5) * 0.04, 0.034, -depth * 0.42);
      sheet.rotation.set(Math.PI / 2, Math.PI + (Math.random() - 0.5) * 0.5, 0);
    } else {
      const fits = Math.min(1, (to[0] - from[0] - 0.06) / 0.2, (to[1] - from[1] - 0.06) / 0.25);
      sheet.scaling.setAll(fits);
      sheet.position.set(across, (from[1] + to[1]) / 2 + 0.03, -0.034);
      sheet.rotation.set(0, 0, (Math.random() - 0.5) * 0.14);
    }
    this.held = sheet;
    this.pose();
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

  /** What loose things bump into, if it's a door or drawer that's open. A flap tips forward instead, and is left out. */
  get obstacle(): Required<Obstacle> | null {
    const { kind, from, to, by } = this.spec;
    if (kind === "flap" || this.open < AJAR) return null;
    // A drawer slides straight out, so there's no turning to carry anything along.
    if (kind === "drawer") return { min: new Vector3(from[0], from[1], BACK), max: new Vector3(to[0], to[1], this.reach(this.open)), hinge: { at: this.root.position, angle: this.yaw, turning: 0 } };
    return { min: new Vector3(from[0], from[1], BACK), max: new Vector3(to[0], to[1], FACE), hinge: { at: this.root.position, angle: this.yaw + by * this.open, turning: this.turning } };
  }

  update(dt: number) {
    this.turning = 0;
    // Not with them already in it, as they may be when they come out of hiding, or they'd be stuck.
    const { position } = this.world.player;
    const isFar = Math.hypot(position.x - this.root.position.x, position.z - this.root.position.z) > FAR;
    this.barrier.checkCollisions = this.open >= AJAR && !this.isOverhead && (isFar || this.playerGap(this.open).length() > this.inside);
    if (!this.isMoving) return;
    const { target } = this;
    const step = dt / TAKES[this.spec.kind];
    // Quickest half way.
    const pace = 0.25 + 1.6 * Math.sin(Math.PI * Math.min(0.95, Math.max(0.05, this.open)));
    const left = target - this.open;
    const next = Math.abs(left) <= step * pace ? target : this.open + Math.sign(left) * step * pace;
    if (this.isStopped(next, dt)) return;
    this.turning = (this.spec.by * (next - this.open)) / dt;
    this.open = next;
    this.pose();
    if (this.open === 0 && this.spec.kind !== "drawer") this.world.audio.cupboardShut(this.center);
  }

  /** It would go into the player. It waits for them, and nudges them along. */
  private isStopped(next: number, dt: number) {
    const { player } = this.world;
    if (this.isOverhead || player.hiding) return false;
    const gap = this.playerGap(next);
    if (gap.length() >= CLEARANCE || gap.length() >= this.playerGap(this.open).length()) return false;
    // Pushing back would fight a runner.
    if (!player.sprinting) player.push(gap.normalize().scale(NUDGES * dt));
    return true;
  }

  /** Horizontal vector from the nearest of it, opened this far, to the player. */
  private playerGap(open: number) {
    const { kind, by, from, to } = this.spec;
    const angle = this.yaw + (kind === "door" ? by * open : 0);
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const { x, z } = this.world.player.position.subtract(this.root.position);
    const [across, out] = [x * cos - z * sin, x * sin + z * cos];
    const dx = across - Math.min(to[0], Math.max(from[0], across));
    const dz = out - Math.min(this.reach(open), Math.max(BACK, out));
    return new Vector3(dx * cos + dz * sin, 0, dz * cos - dx * sin);
  }

  /** How far it comes out in front of what it's set in. A door turns instead. */
  private reach(open: number) {
    const { kind, by, to } = this.spec;
    if (kind === "door") return FACE;
    return Math.max(FACE, kind === "drawer" ? by * open : to[1] * Math.sin(by * open));
  }

  private pose() {
    const { kind, by } = this.spec;
    if (kind === "drawer") this.moving.position.z = by * this.open;
    else if (kind === "door") this.moving.rotation.y = by * this.open;
    else this.moving.rotation.x = by * this.open;
    this.glow?.emissiveColor.copyFrom(GLOW).scaleInPlace(Math.min(1, this.open * 6));
    const reach = this.reach(this.open);
    this.barrier.scaling.z = reach - BACK;
    this.barrier.position.z = (reach + BACK) / 2;
    // Where it is gets asked before it's next drawn.
    this.moving.computeWorldMatrix(true);
    this.mesh.computeWorldMatrix(true);
    this.barrier.computeWorldMatrix(true);
    this.held?.computeWorldMatrix(true);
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
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    this.mesh.computeWorldMatrix(true);
    this.stream = MeshBuilder.CreateCylinder("tap-water", { height: drop, diameterTop: 0.016, diameterBottom: 0.009, tessellation: 10 }, scene);
    this.stream.position.copyFrom(at).y -= drop / 2;
    this.stream.isPickable = false;
    this.stream.receiveShadows = true;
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

/** Seconds between two notes for them to be one phrase, and how many of a phrase are kept. */
const PHRASE_GAP = 2.5;
const PHRASE_NOTES = 6;

/** Every key but those that are gone. */
export class Piano implements Interactable {
  readonly mesh: Mesh;
  /** What they last played on it, along the keys and when, for it to answer, and whether it has. */
  phrase: { along: number; at: number }[] = [];
  playedAt = -Infinity;
  answered = false;

  constructor(
    private world: World,
    readonly room: Room,
    readonly at: Vector3,
  ) {
    this.mesh = MeshBuilder.CreateBox("piano-keys", { width: 1.3, height: 0.5, depth: 0.06 }, world.scene);
    // In front of the piano, which is solid up to its top.
    this.mesh.position.copyFrom(at).addInPlaceFromFloats(0, 0.2, -0.17);
    this.mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    this.mesh.computeWorldMatrix(true);
  }

  label() {
    return "Press a key";
  }

  /** Whichever they're looking at: low notes on the left of somebody sitting at it. */
  interact() {
    const { player } = this.world;
    const ray = player.camera.getForwardRay();
    const across = ray.direction.z > 0.05 ? ray.origin.x + (ray.direction.x * (this.at.z - ray.origin.z)) / ray.direction.z - this.at.x : 0;
    const along = Math.max(-1, Math.min(1, across / 0.65));
    this.play(along);
    this.world.makeNoise(this.at, 0.4);
    const now = this.world.clock.time;
    if (now - this.playedAt > PHRASE_GAP) {
      this.phrase = [];
      this.answered = false;
    }
    if (this.phrase.length < PHRASE_NOTES) this.phrase.push({ along, at: now });
    this.playedAt = now;
    if (isItsOwn(this.world.past, "piano")) this.world.hold.add("handled");
  }

  /** `along` from -1 to 1. */
  play(along: number, strength = 1) {
    this.world.audio.piano(this.at, along, strength);
  }
}
