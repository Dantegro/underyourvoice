import { LEADS } from "./door";
import { isMotel, isStation } from "./site";
import * as station from "./stationSpots";
import * as motel from "./motelSpots";
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, type Ray } from "./babylon";
import { sharpness } from "./surface";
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
/** A drawer's bottom, how high its sides come up its front, and how thick they are (`drawer` in furniture.ts). */
const DRAWER_BOTTOM = 0.022;
const DRAWER_SIDES = 0.72;
const DRAWER_SIDE = 0.032;

/** Open less than this it's as good as shut, and in nobody's way. */
const AJAR = 0.02;
/** Higher than this it's over a counter, out of everybody's way. */
const OVERHEAD = 1.4;
/** How far it reaches behind its face and in front of it. */
const BACK = -0.03;
const FACE = 0.02;
/** The player's radius, with a little slack, and how fast it nudges them along (what it was before `Player.push` stopped doubling it). */
const CLEARANCE = 0.32;
const NUDGES = 2.4;
/** The player's body is an ellipsoid this wide and half this tall, centred this high, so it's narrower near the top. */
const BODY = { radius: 0.3, half: 0.85, centre: 0.9 };

/** Further than this from its hinge, the player can't be in it, so there's no measuring how near. */
const FAR = 3;

/** A drawer, or the door of something too small to walk through. */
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
  private readonly isOverhead: boolean;
  /** Nearer than this, the player is in it already: the body can't get this close at its height. */
  private readonly inside: number;
  /** Radians a second, for what it runs into. */
  private turning = 0;
  /** A guest's game: how open the host's game has it. Null in a game that moves its own. */
  private led: number | null = null;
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

  /** How open it is in the host's game, and whether it's opening (`mirror.ts`). */
  get state(): [number, boolean] {
    return [this.open, this.isOpen];
  }

  follow(open: number, isOpen: boolean) {
    this.isOpen = isOpen;
    // Shut further than it was left ajar, it's been used there, which shuts it all the way.
    if (!isOpen && open < this.shutAt - 1e-4) this.shutAt = 0;
    // It comes rounded: at rest it has to be exactly at rest, or it's moved again with every word.
    this.led = Math.abs(open - this.target) < 1e-4 ? this.target : open;
  }

  /** A guest's game: toward where the host's has it, and nothing of its own (see `Door.lead`). What's in a drawer follows the host's too. */
  private lead(dt: number) {
    const left = this.led! - this.open;
    if (left === 0) return;
    this.open = Math.abs(left) < 1e-3 ? this.led! : this.open + left * (1 - Math.exp(-dt * LEADS));
    this.pose();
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

  /** Without a sound, for when nobody's looking. It's there at once, so what it comes out into is woken to be shoved aside. */
  openSilently() {
    this.shutAt = 0;
    this.isOpen = true;
    // What's in it goes with it. What it comes out into isn't in it, just because it's where it is now. What's in another drawer
    // stays in that: lying in the one above, shut or not, it was pulled out through its front.
    const outside = this.world.items.filter((item) => item.isLying && !this.world.openables.some((o) => o.hasIn(item)));
    const { kind, from, to, by } = this.spec;
    const was = by * this.open;
    this.moveTo(1);
    const { obstacle, holds } = this;
    if (!obstacle) return;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    for (const item of outside) {
      const { position: p } = item.mesh;
      const r = item.reach;
      // A drawer's front shoves what was in front of it out ahead of it.
      const { across, out } = this.toOwn(p);
      // Up and down by its box: by its middle and reach, a book on the desk top just above was in the way, and was thrown.
      const { minimumWorld: low, maximumWorld: high } = item.mesh.getBoundingInfo().boundingBox;
      const y = this.root.position.y;
      if (kind === "drawer" && across > from[0] - r && across < to[0] + r && low.y < y + to[1] && high.y > y + from[1] && out > was - r && out < by + r) {
        const ahead = by + r + 0.01 - out;
        p.addInPlaceFromFloats(ahead * sin, 0, ahead * cos);
      } else if (![obstacle, ...holds].some((box) => inside(p, r, box))) continue;
      item.launch(Vector3.Zero(), false);
    }
  }

  /** Opened this far, carrying along whatever's lying in it if it's a drawer. */
  private moveTo(open: number) {
    const carried = this.spec.kind === "drawer" ? this.world.items.filter((item) => item.isLying && this.hasIn(item)) : [];
    const by = this.spec.by * (open - this.open);
    this.open = open;
    this.pose();
    if (by === 0) return;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    for (const item of carried) {
      item.mesh.position.addInPlaceFromFloats(by * sin, 0, by * cos);
      item.settled();
      item.shutAway(this.shutsIn(item.mesh.position));
    }
  }

  /** In its own terms: along it, up from its bottom, and out from what it's set in. */
  private toOwn(p: Vector3) {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [x, z] = [p.x - this.root.position.x, p.z - this.root.position.z];
    return { across: x * cos - z * sin, up: p.y - this.root.position.y, out: x * sin + z * cos };
  }

  /** A drawer has this lying in it, and takes it along. */
  carries(p: Vector3) {
    const { kind, from, to, by } = this.spec;
    if (kind !== "drawer") return false;
    const { across, up, out } = this.toOwn(p);
    const front = by * this.open;
    return across > from[0] && across < to[0] && up > from[1] - 0.01 && up < to[1] && out > front - by / SLIDES && out < front;
  }

  /** Lying in it, going by its bottom: the middle of a bottle stood up in a shallow drawer is above its sides. */
  private hasIn(item: { mesh: Mesh }) {
    const p = item.mesh.position;
    return this.carries(new Vector3(p.x, item.mesh.getBoundingInfo().boundingBox.minimumWorld.y + 0.01, p.z));
  }

  /** A drawer with something in it taller than it is, which won't go in. */
  private isCaught() {
    if (this.spec.kind !== "drawer") return false;
    const top = this.root.position.y + this.spec.to[1];
    return this.world.items.some((item) => item.isLying && this.hasIn(item) && item.mesh.getBoundingInfo().boundingBox.maximumWorld.y > top + 0.005);
  }

  /** In a drawer, and pushed in behind its face with it: out of reach inside what it's set in. */
  shutsIn(p: Vector3) {
    return this.carries(p) && this.toOwn(p).out < 0;
  }

  /**
   * Where a line meets the bottom of an open drawer, as far out as something can be put down in it, and moved in from its sides
   * and front by how far what's put there reaches: by its middle, a kettle went down half in the drawer's side, and jumped.
   */
  bottomMet(ray: Ray, reach = 0) {
    const { kind, from, to, by } = this.spec;
    if (kind !== "drawer" || this.open < AJAR || ray.direction.y > -0.05) return null;
    const along = (DRAWER_BOTTOM - (ray.origin.y - this.root.position.y)) / ray.direction.y;
    if (along < 0 || along > ray.length) return null;
    const point = ray.origin.add(ray.direction.scale(along));
    const { across, out } = this.toOwn(point);
    const [left, right, back, front] = [from[0] + DRAWER_SIDE + 0.02, to[0] - DRAWER_SIDE - 0.02, 0.03, by * this.open - 0.05];
    if (across <= left || across >= right || out <= back || out >= front) return null;
    // Too big for it either way, in the middle of it.
    const within = (v: number, low: number, high: number) => (low + reach > high - reach ? (low + high) / 2 : Math.max(low + reach, Math.min(high - reach, v)));
    const [a, o] = [within(across, left, right), within(out, back, front)];
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    point.x = this.root.position.x + a * cos + o * sin;
    point.z = this.root.position.z - a * sin + o * cos;
    return { point, distance: along };
  }

  /** What's lying in an open drawer stays in it: its bottom and sides. Its front is `obstacle`. */
  get holds(): Required<Obstacle>[] {
    const { kind, from, to, by } = this.spec;
    if (kind !== "drawer" || this.open < AJAR) return [];
    const hinge = { at: this.root.position, angle: this.yaw, turning: 0 };
    const front = by * this.open;
    const back = front - by / SLIDES;
    const sides = from[1] + (to[1] - from[1]) * DRAWER_SIDES;
    return [
      { min: new Vector3(from[0], from[1], back), max: new Vector3(to[0], from[1] + DRAWER_BOTTOM, front), hinge },
      { min: new Vector3(from[0], from[1], back), max: new Vector3(from[0] + DRAWER_SIDE, sides, front), hinge },
      { min: new Vector3(to[0] - DRAWER_SIDE, from[1], back), max: new Vector3(to[0], sides, front), hinge },
    ];
  }

  /** What loose things bump into, if it's a door or drawer that's open. A flap tips forward instead, and is left out. */
  get obstacle(): Required<Obstacle> | null {
    const { kind, from, to, by } = this.spec;
    if (kind === "flap" || this.open < AJAR) return null;
    // A drawer slides straight out, so there's no turning to carry anything along. This is its front: what's in it is `holds`.
    if (kind === "drawer") {
      const reach = this.reach(this.open);
      return { min: new Vector3(from[0], from[1], Math.max(BACK, reach - 0.03)), max: new Vector3(to[0], to[1], reach), hinge: { at: this.root.position, angle: this.yaw, turning: 0 } };
    }
    return { min: new Vector3(from[0], from[1], BACK), max: new Vector3(to[0], to[1], FACE), hinge: { at: this.root.position, angle: this.yaw + by * this.open, turning: this.turning } };
  }

  update(dt: number) {
    this.turning = 0;
    // Not with them already in it, as they may be when they come out of hiding, or they'd be stuck.
    const { position } = this.world.player;
    const isFar = Math.hypot(position.x - this.root.position.x, position.z - this.root.position.z) > FAR;
    this.barrier.checkCollisions = this.open >= AJAR && !this.isOverhead && (isFar || this.playerGap(this.open).length() > this.inside);
    if (this.led !== null) return this.lead(dt);
    if (!this.isMoving) return;
    const { target } = this;
    const step = dt / TAKES[this.spec.kind];
    // Quickest half way.
    const pace = 0.25 + 1.6 * Math.sin(Math.PI * Math.min(0.95, Math.max(0.05, this.open)));
    const left = target - this.open;
    const next = Math.abs(left) <= step * pace ? target : this.open + Math.sign(left) * step * pace;
    if (this.isStopped(next, dt)) return;
    // Something standing up out of it catches on what it slides into: it won't go, and comes back out, still open.
    if (next < this.open && this.isCaught()) {
      this.isOpen = true;
      this.world.audio.drawer(this.center);
      return;
    }
    this.turning = (this.spec.by * (next - this.open)) / dt;
    this.moveTo(next);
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

/** Within this of a box in its own turned terms, as `Body` sees it. */
function inside(p: Vector3, r: number, { min, max, hinge }: Required<Obstacle>) {
  const [sin, cos] = [Math.sin(hinge.angle), Math.cos(hinge.angle)];
  const [x, y, z] = [p.x - hinge.at.x, p.y - hinge.at.y, p.z - hinge.at.z];
  const [across, out] = [x * cos - z * sin, x * sin + z * cos];
  return across > min.x - r && across < max.x + r && y > min.y - r && y < max.y + r && out > min.z - r && out < max.z + r;
}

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
    water.specularColor = new Color3(0.04, 0.04, 0.04);
    water.specularPower = sharpness(0.15);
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

  /** `led`: a guest's game following the host's, whose pipes are heard already. */
  setRunning(on: boolean, led = false) {
    if (on === this.isRunning) return;
    this.isRunning = on;
    this.stream.isVisible = on;
    this.stop();
    this.stop = on ? this.world.audio.startWater(this.at) : () => {};
    if (!on && !led) this.world.audio.pipes(this.at);
  }
}

/** Everything that opens, the taps and the piano. */
export function buildOpenables(world: World) {
  const { kits, rooms } = world.house;
  for (const [room, kit] of kits) for (const spec of kit.openables) world.openables.push(new Openable(world, room, spec));
  if (isMotel) {
    for (const { room, at, width } of motel.TAPS) world.taps.push(new Tap(world, world.roomNamed(room)!, new Vector3(...at), width));
    world.piano = new Piano(world, rooms["living room"], new Vector3(...motel.PIANO));
    return;
  }
  if (isStation) {
    for (const { room, at, width } of station.TAPS) world.taps.push(new Tap(world, world.roomNamed(room)!, new Vector3(...at), width));
    world.piano = new Piano(world, rooms["living room"], new Vector3(...station.PIANO));
    return;
  }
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
