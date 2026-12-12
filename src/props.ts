import { BoundingBox, Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from "./babylon";
import { isMotel, isRoadside, isStation } from "./site";
import * as motel from "./motelSpots";
import * as station from "./stationSpots";
import { Body, type Make, type Obstacle } from "./body";
import { isPhysicsRunning } from "./physics";
import { Door, LEADS } from "./door";
import { FENCE } from "./exterior";
import { BARRIER, lightIn, type Room } from "./house";
import { PARKED } from "./car";
import { bevelled, Kit, type Finish } from "./kit";
import { RUG_TOP, RUGS } from "./rugs";
import type { Material } from "./samples";
import { ART, MARK } from "./textures";
import type { Interactable, World } from "./world";

function paint(world: World, mesh: Mesh, color: string, glow = "#000000") {
  const mat = new StandardMaterial(mesh.name, world.scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.emissiveColor = Color3.FromHexString(glow);
  mat.specularColor = Color3.Black();
  mesh.material = mat;
  mesh.receiveShadows = true;
}

/** How far a switch's lever tips, and how fast. */
const LEVER = 0.5;
const LEVER_SPEED = 14;

export class LightSwitch implements Interactable {
  readonly mesh: Mesh;
  private lever: Mesh;
  private isUp = false;
  private wasLit = false;

  constructor(
    private world: World,
    readonly room: Room,
    position: Vector3,
  ) {
    // Against whichever wall it's on, facing the room.
    const walls: [number, number][] = [[position.x - room.minX, Math.PI / 2], [room.maxX - position.x, -Math.PI / 2], [position.z - room.minZ, 0], [room.maxZ - position.z, Math.PI]];
    const [away, yaw] = walls.sort(([a], [b]) => a - b)[0];
    const box = (name: string, w: number, h: number, d: number, color: string, glow?: string) => {
      const mesh = new Mesh(name, world.scene);
      bevelled(w, h, d, 0.005).applyToMesh(mesh);
      paint(world, mesh, color, glow);
      room.light.includedOnlyMeshes.push(mesh);
      return mesh;
    };
    // Aged ivory, a little paler than the walls and no more: it used to glow faintly so it could be found in the dark, and
    // read as a lit cream card in every dark frame. The beam finds it, and the grey of hands round it.
    this.mesh = box("switch", 0.085, 0.13, 0.02, "#9a9484");
    this.mesh.position.copyFrom(position);
    this.mesh.position.addInPlaceFromFloats((0.01 - away) * Math.sin(yaw), 0, (0.01 - away) * Math.cos(yaw));
    this.mesh.rotation.y = yaw;
    this.lever = box("switch-part", 0.012, 0.034, 0.014, "#a59f8f");
    this.lever.setPivotPoint(new Vector3(0, 0, -0.006));
    this.lever.position.z = 0.016;
    this.lever.rotation.x = LEVER;
    // Its slot and screws.
    const kit = new Kit(world.scene, world.house.finishes);
    kit.box("matte", [-0.012, -0.022, 0.0085], [0.012, 0.022, 0.0125], "#1a1712");
    for (const y of [0.048, -0.048]) kit.rod("matte", [0, y, 0.009], [0, y, 0.012], 0.009, "#6d675a");
    // The wall round it gone grey from hands feeling for it in the dark, most on the side the hand comes from.
    kit.picture("mark", MARK.smear, [0.025, -0.03, -0.0095], 0.2, 0.3);
    kit.picture("mark", MARK.soot, [0.01, 0, -0.0093], 0.17, 0.2);
    const fixed = kit.build([room]);
    for (const part of [this.lever, ...fixed]) {
      part.parent = this.mesh;
      part.isPickable = false;
    }
    // Only the lever moves.
    for (const part of [this.mesh, ...fixed]) part.freezeWorldMatrix();
  }

  /** The lever shows how it was left, dead lamp or not. */
  update(dt: number) {
    if (this.room.lit !== this.wasLit) this.isUp = this.wasLit = this.room.lit;
    const to = this.isUp ? -LEVER : LEVER;
    if (this.lever.rotation.x === to) return;
    const step = LEVER_SPEED * dt;
    const left = to - this.lever.rotation.x;
    this.lever.rotation.x = Math.abs(left) <= step ? to : this.lever.rotation.x + Math.sign(left) * step;
  }

  label() {
    return this.room.lit ? "Light off" : "Light on";
  }

  interact() {
    if (this.room.dead) {
      this.isUp = !this.isUp;
      this.world.audio.deadClick(this.mesh.position);
    } else {
      this.room.setLit(!this.room.lit);
      this.world.audio.click(this.mesh.position);
    }
    this.world.makeNoise(this.mesh.position, 0.15);
  }
}

export class Radio implements Interactable {
  readonly mesh: Mesh;
  on = false;
  /** How many times it's been switched, for what's on it to know it's been switched since. */
  switches = 0;
  private sound;

  constructor(
    private world: World,
    position: Vector3,
  ) {
    this.mesh = MeshBuilder.CreateBox("radio", { width: 0.4, height: 0.24, depth: 0.16 }, world.scene);
    this.mesh.position.copyFrom(position);
    paint(world, this.mesh, "#3b2f2a");
    world.roomAt(position).light.includedOnlyMeshes.push(this.mesh);
    // Loose things land on it.
    this.mesh.computeWorldMatrix(true);
    world.house.solids.push(this.mesh);
    const front = new Kit(world.scene, world.house.finishes);
    front.box("cloth", [-0.18, -0.09, 0.08], [0.02, 0.09, 0.086], "#4a3d2c");
    front.picture("art", ART.dial, [0.11, 0.03, 0.084], 0.13, 0.09);
    for (const x of [0.07, 0.15]) front.ball("shiny", [x, -0.06, 0.085], 0.035, "#8a7a52");
    // It stays where it's put. Before what's on it, which works out where it is from it.
    this.mesh.freezeWorldMatrix();
    for (const mesh of front.build([world.roomAt(position)])) {
      mesh.parent = this.mesh;
      mesh.rotation.y = Math.PI; // toward the room
      mesh.freezeWorldMatrix();
    }
    this.sound = world.audio.createRadio(position);
  }

  label() {
    return this.on ? "Radio off" : "Radio on";
  }

  interact() {
    this.setOn(!this.on);
    this.world.makeNoise(this.mesh.position, 0.4);
  }

  setOn(on: boolean) {
    this.on = on;
    this.switches++;
    this.world.audio.click(this.mesh.position);
    this.sound.setOn(on);
    const mat = this.mesh.material as StandardMaterial;
    mat.emissiveColor = Color3.FromHexString(on ? "#40200a" : "#000000");
  }

  voice() {
    return this.sound.voice();
  }
}

/** Far enough from the hinge that the door can't touch the player as it shuts. */
const CLEAR_OF_SWING = 1.4;

/** The way in, once dispatch is done talking, and the way out. Deciding to leave is what ends a visit. */
export class FrontDoor extends Door {
  onUse = () => {};
  /** The player is out, and the door has shut behind them. */
  onLeft = () => {};
  unlocked = false;
  private leaving = false;
  private left = false;
  /** They're out, and it's shutting behind them. */
  private seeingOut = false;
  /** They've come up to it since it opened for them to leave. */
  private reached = false;
  private waitsUntil = 0;
  /** Opened for another officer to come in by. */
  private heldOpenUntil = 0;

  constructor(world: World) {
    super(world, world.house.frontDoor);
    (this.mesh.material as StandardMaterial).diffuseColor = Color3.FromHexString("#3a2a20");
  }

  override label() {
    if (this.isOpen || this.left) return "";
    if (this.playerIsIndoors) return isMotel ? "Leave the motel" : isStation ? "Leave the garage" : "Leave the house";
    return this.unlocked ? "Open" : "Open (wait for dispatch)";
  }

  override interact() {
    if (this.isOpen || this.left) return;
    if (this.playerIsIndoors) this.onUse();
    else if (this.unlocked) {
      // Never slammed from out here: they're asking to go in.
      this.open();
      this.world.makeNoise(this.center, 0.3);
    }
  }

  /** The visit is over (`closeVisit`), however they came out: nobody goes back in. */
  seal() {
    this.left = true;
  }

  /** Another officer, outside, asks to come in (`mirror.ts`). It stays open long enough for them to. */
  letIn() {
    if (this.isOpen || this.left || !this.unlocked) return;
    this.heldOpenUntil = this.world.clock.time + LETS_IN;
    this.open();
    this.world.makeNoise(this.center, 0.3);
  }

  /** Opens for the player to leave. Going back in instead just shuts it again. */
  letOut() {
    this.leaving = true;
    this.reached = this.seeingOut = false;
    this.waitsUntil = this.world.clock.time + WAITS_FOR_THEM;
    this.open();
  }

  /** Shuts behind the player, so leaving always means using it. */
  override update(dt: number) {
    const p = this.world.player.position;
    // Every officer, playing together: it doesn't swing shut through a guest in the doorway.
    const clear = this.world.officers().every((o) => Math.hypot(o.position.x - this.spec.x, o.position.z - this.spec.z) > CLEAR_OF_SWING);
    if (Math.hypot(p.x - this.spec.x, p.z - this.spec.z) <= CLEAR_OF_SWING) this.reached = true;
    const indoors = this.playerIsIndoors;
    // Opened for them to leave by, it waits for someone who hasn't come up to it yet.
    const waiting = this.leaving && indoors && !this.reached && this.world.clock.time < this.waitsUntil;
    if (this.isOpen && !this.isMoving && clear && !waiting && (indoors || this.leaving) && this.world.clock.time >= this.heldOpenUntil) {
      this.seeingOut = this.leaving && !indoors;
      this.leaving = false;
      this.close();
    }
    super.update(dt);
    if (!this.seeingOut) return;
    // They can still change their mind until it has shut, or open it again.
    if (this.isOpen) this.seeingOut = false;
    if (!this.seeingOut || this.isMoving) return;
    this.seeingOut = false;
    if (this.playerIsIndoors) return;
    this.left = true;
    this.onLeft();
  }

  private get playerIsIndoors() {
    return this.world.isIndoors(this.world.player.position);
  }
}

/** Seconds the front door stays open for someone who's still on their way to it, and for another officer coming in. */
const WAITS_FOR_THEM = 8;
const LETS_IN = 5;
const DARK_WOOD = "#2a1d14";
/** Under the floors, all one slab, but for the garage's pit, which it goes round (`PIT`). */
function floorAround(r: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  const box = (x1: number, x2: number, z1: number, z2: number) => ({ min: new Vector3(x1, -0.6, z1), max: new Vector3(x2, 0, z2) });
  const p = station.PIT;
  if (!isStation || p.minX < r.minX || p.maxX > r.maxX || p.minZ < r.minZ || p.maxZ > r.maxZ) return [box(r.minX, r.maxX, r.minZ, r.maxZ)];
  return [box(r.minX, p.minX, r.minZ, r.maxZ), box(p.maxX, r.maxX, r.minZ, r.maxZ), box(p.minX, p.maxX, r.minZ, p.minZ), box(p.minX, p.maxX, p.maxZ, r.maxZ)];
}

/** The garage's pit to what's dropped in it: its floor and its steps. Its walls are the slab's edges round it. */
function pitSolids() {
  const { minX, maxX, minZ, maxZ, deep, steps, tread } = station.PIT;
  return [
    { min: new Vector3(minX, -deep - 0.3, minZ), max: new Vector3(maxX, -deep, maxZ) },
    ...Array.from({ length: steps }, (_, i) => ({ min: new Vector3(minX, -deep, maxZ - (i + 1) * tread), max: new Vector3(maxX, -((i + 1) * deep) / (steps + 1), maxZ - i * tread) })),
  ];
}

/**
 * The ground for what's thrown or dropped: the lawn, and at the motel with the drained pool cut out of it, its walls, floor,
 * slope and steps as `motelOutside.ts` draws them, so that what goes in lands on the bottom. At the
 * garage, round its pit.
 */
function groundSolids() {
  const box = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => ({ min: new Vector3(x1, y1, z1), max: new Vector3(x2, y2, z2) });
  if (isStation) {
    // Round the garage's pit, which goes down past it.
    const { minX, maxX, minZ, maxZ } = station.PIT;
    return [box(-60, -1.15, -60, minX, -0.15, 60), box(maxX, -1.15, -60, 60, -0.15, 60), box(minX, -1.15, -60, maxX, -0.15, minZ), box(minX, -1.15, maxZ, maxX, -0.15, 60)];
  }
  if (!isMotel) return [box(-60, -1.15, -60, 60, -0.15, 60)];
  const { minX, maxX, minZ, maxZ, shallow, deep, slope, steps } = motel.POOL;
  const [top, bottom] = [-0.15, -0.15 - deep - 0.1];
  const floor = (z: number) => motel.poolFloor((minX + maxX) / 2 - 1.5, z);
  const strips = 10;
  return [
    // The lawn round the hole.
    box(-60, -1.15, -60, minX, top, 60),
    box(maxX, -1.15, -60, 60, top, 60),
    box(minX, -1.15, -60, maxX, top, minZ),
    box(minX, -1.15, maxZ, maxX, top, 60),
    // Its walls, down to the bottom.
    box(minX - 0.3, bottom, minZ - 0.3, maxX + 0.3, top, minZ),
    box(minX - 0.3, bottom, maxZ, maxX + 0.3, top, maxZ + 0.3),
    box(minX - 0.3, bottom, minZ, minX, top, maxZ),
    box(maxX, bottom, minZ, maxX + 0.3, top, maxZ),
    // The floor: shallow, the slope in the drawn strips, deep, and the steps.
    box(minX, bottom, minZ, maxX, top - shallow, slope[0]),
    box(minX, bottom, slope[1], maxX, top - deep, maxZ),
    ...Array.from({ length: strips }, (_, i) => {
      const [z1, z2] = [slope[0] + ((slope[1] - slope[0]) * i) / strips, slope[0] + ((slope[1] - slope[0]) * (i + 1)) / strips];
      return box(minX, bottom, z1, maxX, floor((z1 + z2) / 2), z2);
    }),
    box(steps[0], bottom, minZ, steps[1], top - shallow / 3, minZ + 0.35),
    box(steps[0], bottom, minZ, steps[1], top - (2 * shallow) / 3, minZ + 0.7),
  ];
}
/** Below this it has fallen out of the world. The motel's drained pool goes down past 2 m, and what lies on its bottom hasn't. */
const FALLEN = isMotel ? -3.5 : -1;
/** Anything that comes to rest above this is on the roof, or on top of a wardrobe where it can't be seen or reached. */
const OUT_OF_REACH = 1.9;
/** Seconds between one knock and the next, and how hard one has to be to be heard, in metres a second. */
const KNOCK_GAP = 0.07;
const HEARD_FROM = 0.75;
/** Breaks what breaks, in metres a second. */
const BREAKS = 4.3;
const SHARDS = 16;
/** How hard a knock has to be to set the room's lamp swinging, in kilogram metres a second, and how far it swings for each. A ball never does. */
const SHAKES_FROM = 2.5;
const SHAKES = 0.025;
/** Faster than this, something that rolls can be heard rolling, and how far it turns between one sound of it and the next. */
const ROLLS_FROM = 2.5;
const ROLL_STEP = 1.7;
/** Knocked by something thrown this near, it was the thrower who knocked it. */
const KNOCKED_BY = 1;
/** A thrown thing that weighs this much or less goes as fast as anything can be thrown. */
const THROWN_WELL = 0.4;
/** The player's feet, from the middle, and the height below which things are in their way. */
const FEET = 0.3;
const UNDERFOOT = 0.4;
const KICKS = 1.15;

interface Kind extends Make {
  material: Material;
  breaks?: string;
}
const kind = (material: Material, mass: number, bounce: number, grip: number, drag: number, more: Partial<Kind> = {}): Kind => ({ material, mass, bounce, grip, drag, ...more });
const KINDS: Record<string, Kind> = {
  can: kind("tin", 0.3, 0.34, 0.35, 0.7),
  "paint tin": kind("tin", 1.6, 0.2, 0.45, 1.2),
  candlestick: kind("brass", 0.9, 0.25, 0.4, 1.2),
  "thimble tin": kind("tin", 0.2, 0.36, 0.35, 0.8),
  goblet: kind("brass", 0.35, 0.32, 0.35, 0.9),
  bell: kind("bell", 0.4, 0.3, 0.35, 1),
  kettle: kind("tin", 1.1, 0.22, 0.45, 1.6),
  bottle: kind("glass", 0.5, 0.3, 0.3, 0.6, { breaks: "#2c4d35" }),
  jar: kind("glass", 0.5, 0.28, 0.35, 0.8, { breaks: "#8d8464" }),
  mug: kind("china", 0.35, 0.25, 0.4, 1.2, { breaks: "#b5ad9a" }),
  book: kind("paper", 0.6, 0.06, 0.7, 5),
  ball: kind("rubber", 0.3, 0.74, 0.75, 0.5, { ball: 0.11 }),
  doll: kind("cloth", 0.5, 0.1, 0.75, 4),
  "music box": kind("box", 0.7, 0.16, 0.5, 3),
  "photo frame": kind("frame", 0.35, 0.2, 0.5, 3),
  "tape recorder": kind("recorder", 0.8, 0.15, 0.6, 4),
  camera: kind("camera", 0.7, 0.15, 0.6, 4),
  "child's shoe": kind("cloth", 0.25, 0.12, 0.7, 4),
  "pocket watch": kind("watch", 0.15, 0.25, 0.5, 3),
  latchkey: kind("key", 0.12, 0.25, 0.5, 3),
  "feeding cup": kind("china", 0.3, 0.2, 0.45, 1.6),
  stethoscope: kind("key", 0.18, 0.12, 0.7, 4),
  plate: kind("china", 0.4, 0.2, 0.45, 2, { breaks: "#d6cfbd" }),
  jug: kind("china", 0.6, 0.22, 0.45, 1.6, { breaks: "#b8b2a2" }),
  hairbrush: kind("wood", 0.15, 0.2, 0.6, 3),
  scissors: kind("key", 0.12, 0.25, 0.4, 3),
  "cotton reel": kind("wood", 0.05, 0.3, 0.55, 1),
  hammer: kind("wood", 0.6, 0.15, 0.5, 3),
  shoe: kind("cloth", 0.4, 0.1, 0.75, 4),
  flowerpot: kind("china", 1.2, 0.12, 0.6, 3, { breaks: "#7e4630" }),
  bucket: kind("tin", 0.8, 0.2, 0.45, 2),
  // What's left out in the motel (`clutter.ts`).
  "desk bell": kind("bell", 0.4, 0.3, 0.4, 1.2),
  "tea caddy": kind("tin", 0.3, 0.3, 0.4, 1),
  plates: kind("china", 1.2, 0.15, 0.5, 2, { breaks: "#a8a597" }),
  cup: kind("china", 0.25, 0.25, 0.4, 1.2, { breaks: "#b9b3a2" }),
  glass: kind("glass", 0.25, 0.28, 0.35, 0.8, { breaks: "#8f9a98" }),
  ashtray: kind("glass", 0.45, 0.2, 0.5, 1.5, { breaks: "#3a3836" }),
  tray: kind("tin", 0.9, 0.2, 0.45, 2.5),
  "bedside lamp": kind("china", 1.1, 0.12, 0.5, 2),
  "watering can": kind("tin", 0.6, 0.2, 0.45, 2),
  stone: kind("china", 0.9, 0.15, 0.7, 4),
  flashlight: kind("tin", 0.6, 0.2, 0.45, 1.2),
};

/**
 * What loose things land on and bump into (`physics.ts`): the house's solids, and the floors in a piece for each part of the
 * house (one for each room would leave seams for things to trip on), the rugs on them and the ground outside. And what
 * moves: doors however they're turned, the fronts and insides of drawers and cupboards, and sashes.
 */
export function physicsOf(world: World) {
  const box = ({ minimumWorld: min, maximumWorld: max }: Pick<BoundingBox, "minimumWorld" | "maximumWorld">) => ({ min: min.clone(), max: max.clone() });
  const solids = [
    // Not what only stops the player: the motel's pool rim and the chain across its lot were walls to what was thrown.
    ...world.house.solids.filter((m) => m.name !== "floor" && m.name !== BARRIER).map((m) => box(m.getBoundingInfo().boundingBox)),
    ...Object.values(world.house.outline).flatMap((r) => floorAround(r)),
    ...(isStation ? pitSolids() : []),
    // Not solids of their own: those would also stop the player walking onto them.
    ...RUGS.map((r) => ({ min: new Vector3(r.minX, 0, r.minZ), max: new Vector3(r.maxX, RUG_TOP, r.maxZ) })),
    ...groundSolids(),
    // The car at the gate, past where they can walk but not past where they can throw: its body and its cabin, where it's
    // parked. The box stays when it drives off, at the end, with them in it.
    ...[
      [-2.36, 0.26, -0.9, 2.36, 0.88, 0.9],
      [-1.0, 0.88, -0.8, 1.4, 1.41, 0.8],
    ].map(([x1, y1, z1, x2, y2, z2]) => ({ min: PARKED.add(new Vector3(x1, y1, z1)), max: PARKED.add(new Vector3(x2, y2, z2)) })),
  ];
  const moving: (() => Obstacle | null)[] = [...world.doors, world.frontDoor].map((door) => () => door.obstacle);
  for (const openable of world.openables) {
    moving.push(() => openable.obstacle);
    for (let i = 0; i < 3; i++) moving.push(() => openable.holds[i] ?? null);
  }
  for (const window of world.windows) moving.push(() => box(window.obstacle));
  return { solids, moving };
}

/** A piece of something that broke. Nothing can be done with it. */
class Shard {
  private body: Body;
  private resting = false;
  private litIn: Room | null | undefined = undefined;

  constructor(
    private world: World,
    private mesh: Mesh,
    at: Vector3,
    velocity: Vector3,
  ) {
    mesh.position.copyFrom(at);
    mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.body = new Body(mesh.position, mesh.rotationQuaternion, mesh, { ...kind("glass", 0.02, 0.35, 0.4, 2), isPiece: true });
    this.body.velocity.copyFrom(velocity);
    this.body.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).scaleInPlace(40);
    this.body.wake();
  }

  update(dt: number) {
    if (this.resting && this.body.wasNudged) {
      this.resting = false;
      this.body.wake();
    }
    if (this.resting) return;
    const { body, mesh } = this;
    this.resting = body.update(dt);
    this.relight();
    if (mesh.position.y < FALLEN) {
      this.resting = true;
      mesh.setEnabled(false);
      body.remove();
    }
  }

  get isShown() {
    return this.mesh.isEnabled();
  }

  get isDone() {
    return this.resting;
  }

  get position() {
    return this.mesh.position;
  }

  /** Laid flat, there. */
  putAt(at: Vector3) {
    this.mesh.position.copyFrom(at);
    Quaternion.RotationYawPitchRollToRef(Math.random() * 6, 0, 0, this.mesh.rotationQuaternion!);
    this.body.rest();
    this.resting = true;
    this.mesh.computeWorldMatrix(true);
    this.relight();
  }

  /** Lit by the room it's in. */
  private relight() {
    const { world, mesh } = this;
    const room = world.isIndoors(mesh.position) ? world.roomAt(mesh.position) : null;
    if (room === this.litIn) return;
    this.litIn = room;
    lightIn(room, world.rooms, mesh);
  }
}

/** Metres from where the host's game has it within which a guest's game leads it there rather than putting it there. */
const LED_WITHIN = 2;

/** A small object that can be carried and thrown. */
export class Item implements Interactable {
  held = false;
  private resting = true;
  private broken = false;
  private thrownByPlayer = false;
  private home: Vector3;
  private readonly body: Body;
  private readonly turned = new Quaternion();
  private readonly kind: Kind;
  private shards: Shard[] = [];
  private lastRoom: Room | null = null;
  /** The room whose lamp it's lit by, once that's been seen to. */
  private litIn: Room | null | undefined = undefined;
  private nextKnock = 0;
  private rolled = 0;
  /** In a drawer that's been shut: out of Havok's way, or it would be pushed out through what it's shut in. */
  private isShut = false;
  /** Where the hand was, and how fast it's going, while it's carried. */
  private hand: Vector3 | null = null;
  private readonly swung = new Vector3();
  /** A guest's game: where the host's has it, which it's led to each frame (`lead`). */
  private ledTo: { at: Vector3; turned: Quaternion } | null = null;

  constructor(
    protected world: World,
    readonly mesh: Mesh,
    position: Vector3,
  ) {
    this.kind = KINDS[mesh.name];
    mesh.rotationQuaternion = this.turned;
    this.body = new Body(mesh.position, this.turned, mesh, this.kind);
    mesh.position.copyFrom(position).y += this.body.hangs() + 0.004;
    this.settled();
    // Made in play: let down onto whatever is really there. Made with the house, it's let down with everything else.
    if (isPhysicsRunning()) this.wake(false);
    this.home = mesh.position.clone();
    this.updateLighting();
  }

  get velocity() {
    return this.body.velocity;
  }

  get material() {
    return this.kind.material;
  }

  get isResting() {
    return this.resting && !this.held && !this.broken;
  }

  /** It isn't going anywhere, or there's nothing left of it to. */
  get isDone() {
    return this.resting || this.held || this.broken;
  }

  /** Turns what has a face toward something, stood up where it lay. */
  face(p: Vector3) {
    const before = this.body.hangs();
    Quaternion.RotationYawPitchRollToRef(Math.atan2(p.x - this.mesh.position.x, p.z - this.mesh.position.z), 0, 0, this.turned);
    this.mesh.position.y += this.body.hangs() - before;
    // Its box too: out of sight, nothing else works it out again.
    this.settled();
  }

  label() {
    return `Take ${this.mesh.name}`;
  }

  interact() {
    this.world.player.take(this);
  }

  pickUp() {
    this.wakeAbove();
    this.held = true;
    this.body.hold(true);
    this.mesh.isPickable = false;
    this.hand = null;
    this.swung.setAll(0);
  }

  /** Carried: it follows the hand, turns upright the way they face, and swings as they move. */
  carry(to: Vector3, yaw: number, dt: number) {
    const { position } = this.mesh;
    // Heavier things lag.
    Vector3.LerpToRef(position, to, 1 - Math.exp((-15 * dt) / (0.8 + 0.4 * this.kind.mass)), position);
    // The hand's, and not its own: dropped on its way up, it would be flung.
    const going = to.subtract(this.hand ?? to).scaleInPlace(1 / Math.max(0.001, dt));
    // Where it's held jumps when the view meets a wall: that isn't the hand moving, and dropped then, it would be flung.
    going.scaleInPlace(Math.min(1, HAND_MOST / Math.max(1e-6, going.length())));
    this.hand = to.clone();
    Vector3.LerpToRef(this.swung, going, 1 - Math.exp(-10 * dt), this.swung);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const lean = (v: number) => Math.max(-0.5, Math.min(0.5, v * 0.12));
    const upright = Quaternion.RotationYawPitchRoll(yaw, lean(-this.swung.x * sin - this.swung.z * cos), lean(this.swung.x * cos - this.swung.z * sin));
    Quaternion.SlerpToRef(this.turned, upright, 1 - Math.exp(-9 * dt), this.turned);
  }

  /** How far over a surface its middle is, stood on it. */
  get standsAbove() {
    return this.body.hangs() + 0.006;
  }

  /** Stood upright on a surface. */
  setDown(on: Vector3, yaw: number) {
    Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, this.turned);
    this.mesh.position.copyFrom(on).y += this.body.hangs() + 0.006;
    this.launch(Vector3.Zero(), true);
  }

  /** Put somewhere by nobody. */
  moveTo(on: Vector3, yaw: number) {
    this.wakeAbove();
    Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, this.turned);
    this.mesh.position.copyFrom(on).y += this.body.hangs() + 0.006;
    this.launch(Vector3.Zero(), false);
  }

  /** How far it reaches from its middle. */
  get reach() {
    return this.body.reach;
  }

  /** Whole, and not in anyone's hand. */
  get isLying() {
    return !this.held && !this.broken;
  }

  /** Out of the middle of the view, for what they have to see past to use. */
  get isHeldAside() {
    return false;
  }

  /** What comes of putting it down, if anything does. */
  get downNote() {
    return "";
  }

  /** What using it does, with it in their hand. Nothing, for most: a bell is rung. */
  useLabel(): string {
    return this.mesh.name === "bell" ? "Ring the bell" : "";
  }

  use() {
    if (this.mesh.name !== "bell") return;
    const { world } = this;
    world.audio.servantBell(this.mesh.position);
    world.makeNoise(this.mesh.position, 0.9);
    // Rung for somebody, once: that's for it to answer, if it was rung for it (`toll`).
    world.habits.rungBell = { item: this, time: world.clock.time, answered: false };
  }

  /** Let go of, or thrown: light things go faster. */
  letGo(throwing: Vector3 | null) {
    if (!throwing) return this.launch(this.swung.scale(0.8), true);
    this.launch(throwing.scale(this.heft), true);
  }

  /** How much of a throw's speed it takes: light things go as fast as anything can be thrown, a paint tin two thirds as fast. */
  get heft() {
    return Math.min(1, THROWN_WELL / this.kind.mass) ** 0.3;
  }

  launch(velocity: Vector3, byPlayer: boolean) {
    if (this.resting && !this.held) this.wakeAbove();
    if (this.held || this.isShut) this.body.hold(false);
    this.isShut = false;
    this.held = false;
    this.resting = false;
    this.mesh.isPickable = true;
    this.thrownByPlayer = byPlayer;
    this.velocity.copyFrom(velocity);
    this.body.wake();
    const speed = velocity.length();
    const { spin } = this.body;
    spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).scaleInPlace(2.4 * speed);
    spin.x += velocity.z * 1.2;
    spin.z -= velocity.x * 1.2;
  }

  update(dt: number) {
    for (const shard of this.shards) shard.update(dt);
    if (this.broken) return;
    if (this.held) return this.updateLighting();
    this.underfoot();
    // Shoved by the drawer it's going along with, it stays as it lies in it.
    if (this.resting && this.body.wasNudged) {
      if (this.isCarried) this.body.rest();
      else this.wake(this.isNearThrown);
    }
    if (this.resting) return;
    this.resting = this.body.update(dt);
    if (this.resting) this.settled();
    this.updateLighting();
    this.sound(dt);
    if (this.isLost) this.putBack();
  }

  private wake(byPlayer: boolean) {
    const wasResting = this.resting;
    // No longer resting before what's on it is woken: two thin things lying across each other, each within 3 cm of the other's
    // top, woke each other for ever, and the game stopped (2026-12-09, found by a third-visit pacing run).
    this.resting = false;
    if (wasResting) {
      this.thrownByPlayer = byPlayer;
      this.wakeAbove();
    }
    this.body.wake();
  }

  /** What's lying on top of it is let down as it goes, rather than left in the air. */
  private wakeAbove() {
    const { minimumWorld: min, maximumWorld: max } = this.mesh.getBoundingInfo().boundingBox;
    for (const other of this.world.items) {
      if (other === this || !other.isResting) continue;
      const { minimumWorld: low, maximumWorld: high } = other.mesh.getBoundingInfo().boundingBox;
      if (low.y > max.y - 0.03 && low.y < max.y + 0.03 && high.x > min.x && low.x < max.x && high.z > min.z && low.z < max.z) other.wake(false);
    }
  }

  /** Shut away in a drawer, or let out again as it opens (`openables.ts`). */
  shutAway(isIn: boolean) {
    if (isIn === this.isShut || this.held || this.broken) return;
    this.isShut = isIn;
    this.body.hold(isIn);
    this.resting = true;
    this.body.rest();
  }

  /** In a drawer that's moving: it goes along with it (`openables.ts`). */
  private get isCarried() {
    const { position: p } = this.mesh;
    return this.world.openables.some((o) => o.isMoving && o.carries(p));
  }

  /** Something the player threw is still going, near it. */
  private get isNearThrown() {
    return this.world.items.some((other) => other !== this && other.thrownByPlayer && !other.resting && Vector3.DistanceSquared(other.mesh.position, this.mesh.position) < KNOCKED_BY ** 2);
  }

  /** Walked into. */
  private underfoot() {
    const { player } = this.world;
    const { position: p } = this.mesh;
    const { position: eyes, pace, hiding, lowered } = player;
    const height = eyes.y + lowered;
    if (hiding || height - 1.75 - p.y > 0.6 || p.y > height - 1.7 + UNDERFOOT) return;
    const [x, z] = [p.x - eyes.x, p.z - eyes.z];
    const away = Math.hypot(x, z);
    if (away > FEET + this.body.reach * 0.8 || away < 0.01) return;
    const toward = (pace.x * x + pace.z * z) / away;
    const short = toward * KICKS - (this.velocity.x * x + this.velocity.z * z) / away;
    if (toward < 0.4 || short < 0.05) return;
    this.wake(true);
    const push = Math.min(short, 4) / (0.7 + 0.6 * this.kind.mass);
    this.velocity.addInPlaceFromFloats((x / away) * push, 0.12 * push, (z / away) * push);
    this.body.spin.addInPlaceFromFloats((z / away) * push * 3, 0, (-x / away) * push * 3);
    this.knock(push * 0.8);
  }

  private sound(dt: number) {
    const { body, mesh } = this;
    if (body.impact > HEARD_FROM) this.knock(body.impact);
    if (!body.isTouching || this.broken) return;
    const turning = body.spin.length();
    if (turning < ROLLS_FROM) return;
    this.rolled += turning * dt;
    if (this.rolled < ROLL_STEP) return;
    this.rolled = 0;
    this.world.audio.impact(mesh.position, Math.min(0.14, 0.012 * turning), this.material, this.kind.mass);
  }

  private knock(speed: number) {
    const { world, mesh } = this;
    // It may be hit by more than one thing at once.
    if (this.broken) return;
    // What it lands on: grass gives, tiles and concrete don't. A bottle thrown on the lawn thuds; on a stone floor it goes easier.
    const lands = this.mesh.position.y < 0.25 ? world.audio.floorAt(this.mesh.position) : null;
    const breaksAt = lands === "grass" ? Infinity : lands === "tiles" || lands === "concrete" ? 0.75 * BREAKS : BREAKS;
    if (this.kind.breaks && speed > breaksAt) return this.shatter(this.kind.breaks);
    if (world.clock.time < this.nextKnock || speed < HEARD_FROM) return;
    this.nextKnock = world.clock.time + KNOCK_GAP;
    const blow = speed * this.kind.mass;
    if (blow > SHAKES_FROM) this.room?.sway(SHAKES * blow);
    world.audio.impact(mesh.position, Math.min(1, speed / 6), this.material, this.kind.mass);
    if (this.thrownByPlayer) world.makeNoise(mesh.position, Math.min(0.8, speed / 6));
  }

  private shatter(color: string) {
    const { world, mesh, velocity } = this;
    this.broken = true;
    this.body.remove();
    mesh.setEnabled(false);
    mesh.isPickable = false;
    world.audio.shatter(mesh.position);
    if (this.thrownByPlayer) world.makeNoise(mesh.position, 1);
    for (let i = 0; i < SHARDS; i++) {
      const kit = new Kit(world.scene, world.house.finishes);
      const [w, d] = [0.007 + Math.random() ** 2 * 0.026, 0.007 + Math.random() ** 2 * 0.024];
      // Mostly three-cornered, and a little curved.
      kit.surface("shiny", [[[w, 0, -d], [-w, 0, -d * 0.7]], [[w * 0.7, 0.004, 0], [-w, 0.003, 0]], [[w * 0.2, 0, d], [-w * 0.1, 0, d]]], color);
      kit.surface("shiny", [[[-w, 0, -d * 0.7], [w, 0, -d]], [[-w, 0.003, 0], [w * 0.7, 0.004, 0]], [[-w * 0.1, 0, d], [w * 0.2, 0, d]]], color);
      const [piece] = kit.build([]);
      const out = new Vector3(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5);
      const at = mesh.position.add(out.scale(0.08));
      this.shards.push(new Shard(world, piece, at, velocity.scale(0.35).addInPlace(out.scale(3.4))));
    }
    velocity.setAll(0);
    if (this.thrownByPlayer) world.onBroken.notifyObservers(this);
  }

  /**
   * Where its pieces lie, once they all have: the one nearest the middle of them, so somewhere a piece really lay (the middle
   * itself may be under furniture). Null while any is still going.
   */
  get piecesAt() {
    const lying = this.shards.filter((s) => s.isShown);
    if (!this.broken || lying.length === 0 || lying.some((s) => !s.isDone)) return null;
    const middle = lying.reduce((sum, s) => sum.addInPlace(s.position), Vector3.Zero()).scaleInPlace(1 / lying.length);
    const near = (s: Shard) => Math.hypot(s.position.x - middle.x, s.position.z - middle.z);
    return lying.reduce((a, b) => (near(b) < near(a) ? b : a)).position.clone();
  }

  /** Its pieces, gathered into a small heap where they lay, by nobody. */
  sweepUp() {
    const at = this.piecesAt;
    if (!at) return;
    this.shards.filter((s) => s.isShown).forEach((s, i) => s.putAt(at.add(new Vector3(Math.cos(i * 2.4) * 0.012 * Math.sqrt(i), 0.003 * (i % 3), Math.sin(i * 2.4) * 0.012 * Math.sqrt(i)))));
  }

  private putBack() {
    this.mesh.position.copyFrom(this.home);
    this.turned.copyFromFloats(0, 0, 0, 1);
    this.body.rest();
    this.resting = true;
    this.settled();
    this.updateLighting();
  }

  /**
   * Where it lies is read from its box, which is only brought up to date as it's drawn: out of sight, it would be left where it was.
   * Forced, since moving it doesn't mark it as moved.
   */
  settled() {
    this.mesh.computeWorldMatrix(true);
  }

  /** Where the host's game has it (`mirror.ts`). Nothing is worked out here: it's only moved, and lit by the room it's in. */
  follow(at: Vector3, turned: Quaternion, isShown: boolean) {
    this.resting = true;
    const wasShown = this.mesh.isEnabled();
    if (wasShown !== isShown) this.mesh.setEnabled(isShown);
    // Near, and in sight: led there, so that something thrown flies rather than stepping fifteen times a second. Far, or only
    // just shown, it's put there.
    if (isShown && wasShown && Vector3.DistanceSquared(this.mesh.position, at) < LED_WITHIN * LED_WITHIN) {
      this.ledTo = { at, turned };
      return;
    }
    this.ledTo = null;
    if (!this.mesh.position.equalsWithEpsilon(at, 1e-4) || !this.turned.equalsWithEpsilon(turned, 1e-4)) {
      this.mesh.position.copyFrom(at);
      this.turned.copyFrom(turned);
      this.settled();
    }
    this.updateLighting();
  }

  /** A guest's game, each frame: toward where the host's has it (see `Door.lead`). */
  lead(dt: number) {
    const to = this.ledTo;
    if (!to) return;
    const { position } = this.mesh;
    // q and -q are the same turn, and the slerp may arrive at either.
    if (position.equalsWithEpsilon(to.at, 1e-4) && Math.abs(Quaternion.Dot(this.turned, to.turned)) > 1 - 1e-7) {
      position.copyFrom(to.at);
      this.turned.copyFrom(to.turned);
      this.ledTo = null;
    } else {
      const k = 1 - Math.exp(-dt * LEADS);
      Vector3.LerpToRef(position, to.at, k, position);
      Quaternion.SlerpToRef(this.turned, to.turned, k, this.turned);
    }
    this.settled();
    this.updateLighting();
  }

  /** Only when it changes rooms: it's asked every frame something moves, of every room's list of what it lights. */
  private updateLighting() {
    const { room } = this;
    if (room === this.litIn) return;
    this.litIn = room;
    lightIn(room, this.world.rooms, this.mesh);
  }

  /** Null outdoors. Between rooms it's still in the last one: changing costs a moment, and a doorway would cost two. */
  get room() {
    const { position: p } = this.mesh;
    const { house } = this.world;
    if (this.world.isIndoors(p)) this.lastRoom = this.world.roomAt(p);
    else if (!Object.values(house.outline).some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ)) this.lastRoom = null;
    return this.lastRoom;
  }

  /** Starts on the shader it needs outdoors, or it would take a moment when it's first thrown out of a window. */
  prepare() {
    lightIn(null, this.world.rooms, this.mesh);
    this.litIn = null;
    this.mesh.isReady(true);
    this.updateLighting();
  }

  /** Come to rest where the player can't go, or fallen out of the world. */
  private get isLost() {
    const { x, y, z } = this.mesh.position;
    if (y < FALLEN) return true;
    // Outdoors once they're in: the only way out again is the front door, which ends the visit.
    const isOutside = this.world.player.enteredAt !== null && !this.world.isIndoors(this.mesh.position);
    return this.resting && (y > OUT_OF_REACH || (!isRoadside && (x < FENCE.minX || x > FENCE.maxX || z < FENCE.minZ || z > FENCE.maxZ)) || isOutside || this.isUnderneath);
  }

  /** Under a bed or a low table, too far in to be reached or kicked out. Only asked as it comes to rest. */
  private get isUnderneath() {
    const { x, y, z } = this.mesh.position;
    // On the floor: on a counter, under a cupboard on the wall, it can still be reached.
    if (y > ON_FLOOR) return false;
    return this.world.solid.some((m) => {
      const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
      return lo.y > y + 0.05 && lo.y < y + UNDER && x > lo.x + REACHES_UNDER && x < hi.x - REACHES_UNDER && z > lo.z + REACHES_UNDER && z < hi.z - REACHES_UNDER;
    });
  }
}

/** Metres above something resting within which furniture over it counts as low enough to hide it, and how far in it has to be. */
const UNDER = 0.6;
const REACHES_UNDER = 0.12;
const ON_FLOOR = 0.25;
/** Metres a second the hand can really move what it carries. */
const HAND_MOST = 2.5;

/** Draws something to carry around its own middle, all in one finish so it stays one mesh. */
export function drawCarried(world: World, name: string, finish: Finish, draw: (k: Kit, finish: Finish) => void) {
  const kit = new Kit(world.scene, world.house.finishes);
  draw(kit, finish);
  const [mesh] = kit.build([]);
  mesh.name = name;
  mesh.isPickable = true;
  return mesh;
}

/** Places everything usable except doors. */
export function buildProps(world: World) {
  const rooms = world.house.rooms;

  const addSwitch = (room: Room | undefined, x: number, z: number) => {
    if (room) world.switches.push(new LightSwitch(world, room, new Vector3(x, 1.2, z)));
  };
  if (isMotel) {
    for (const { room, x, z } of motel.SWITCHES) addSwitch(world.roomNamed(room), x, z);
    // The room with no number's, inside its door, which is wherever the units end.
    const end = rooms["end room"];
    if (end) addSwitch(end, end.maxX - 0.02, motel.END_SWITCH_Z);
  } else if (isStation) for (const { room, x, z } of station.SWITCHES) addSwitch(world.roomNamed(room), x, z);
  else addSwitch(rooms.hallway, -0.98, 1.1);
  if (!isMotel && !isStation) {
    addSwitch(rooms["back hall"], -1.5, 5.22);
    addSwitch(rooms.passage, -0.98, 7.45);
    addSwitch(rooms.study, -1.22, 2.75);
    addSwitch(rooms["living room"], 1.22, 3.25);
    addSwitch(rooms.kitchen, 1.22, 6.85);
    addSwitch(rooms["utility room"], 1.22, 12.2);
    addSwitch(rooms["dining room"], 5.6, 10.42);
    addSwitch(rooms.bathroom, -1.4, 7.22);
    addSwitch(rooms.bedroom, -5.22, 6.85);
    addSwitch(rooms["spare room"], -1.22, 13.65);
    addSwitch(rooms["sewing room"], -5.22, 10.75);
  }

  world.frontDoor = new FrontDoor(world);
  world.radio = new Radio(world, isMotel ? new Vector3(...motel.RADIO) : isStation ? new Vector3(...station.RADIO) : new Vector3(2.4, 0.92, 4.8));

  const add = (name: string, finish: Finish, x: number, surface: number, z: number, draw: (k: Kit, finish: Finish) => void) => {
    // In the motel and the garage each is somewhere else of its own (`motelSpots.ts`, `stationSpots.ts`).
    const at = isMotel ? new Vector3(...motel.ITEMS[name]) : isStation ? new Vector3(...station.ITEMS[name]) : new Vector3(x, surface, z);
    world.items.push(new Item(world, drawCarried(world, name, finish, draw), at));
  };

  add("can", "shiny", 0.8, 0.9, 4.36, (k, f) => {
    k.cylinder(f, [0, -0.065, 0], 0.13, 0.095, "#7d3b33");
    for (const y of [-0.07, 0.06]) k.cylinder(f, [0, y, 0], 0.01, 0.1, "#8a8c8c");
  });
  add("bottle", "shiny", -1.36, 0.85, 9.2, (k, f) => {
    k.cylinder(f, [0, -0.13, 0], 0.15, 0.09, "#3f6b4a");
    k.cylinder(f, [0, 0.02, 0], 0.05, 0.09, "#3f6b4a", 0.035);
    k.cylinder(f, [0, 0.07, 0], 0.06, 0.035, "#3f6b4a");
    k.cylinder(f, [0, -0.1, 0], 0.08, 0.093, "#9a917a");
  });
  add("book", "matte", 4.3, 0.45, 2.3, (k, f) => {
    k.box(f, [-0.09, -0.05, -0.12], [0.09, -0.04, 0.12], "#33466b");
    k.box(f, [-0.09, 0.04, -0.12], [0.09, 0.05, 0.12], "#33466b");
    k.box(f, [-0.09, -0.05, -0.12], [-0.08, 0.05, 0.12], "#33466b");
    k.box(f, [-0.08, -0.04, -0.11], [0.08, 0.04, 0.11], "#a39a80");
  });
  add("ball", "matte", 3, 0, 3.6, (k, f) => k.ball(f, [0, 0, 0], 0.22, "#8a3a2a"));
  add("mug", "shiny", 3.8, 0.75, 7.4, (k, f) => {
    k.cylinder(f, [0, -0.06, 0], 0.12, 0.09, "#b5ad9a");
    k.cylinder(f, [0, 0.052, 0], 0.009, 0.076, "#1c130d");
    k.box(f, [0.04, 0.02, -0.008], [0.075, 0.034, 0.008], "#b5ad9a");
    k.box(f, [0.04, -0.034, -0.008], [0.075, -0.02, 0.008], "#b5ad9a");
    k.box(f, [0.062, -0.034, -0.008], [0.075, 0.034, 0.008], "#b5ad9a");
  });
  add("jar", "shiny", 6.1, 0.9, 6.4, (k, f) => {
    k.cylinder(f, [0, -0.09, 0], 0.14, 0.12, "#8d8464");
    k.cylinder(f, [0, 0.05, 0], 0.03, 0.1, "#5c4a30");
  });
  add("music box", "wood", -9.15, 0.55, 8.65, (k, f) => {
    k.box(f, [-0.09, -0.07, -0.07], [0.09, 0.03, 0.07], "#6b4a6b");
    k.box(f, [-0.095, 0.032, -0.075], [0.095, 0.07, 0.075], "#7d5a78");
    k.rod(f, [0.09, -0.02, 0], [0.12, -0.02, 0], 0.012, "#8a7a52");
    k.rod(f, [0.12, -0.02, 0], [0.12, 0.02, 0], 0.012, "#8a7a52");
  });
  add("photo frame", "wood", -4.6, 0.75, 1.4, (k, f) => {
    k.box(f, [-0.025, -0.1, -0.08], [0.02, 0.1, 0.08], "#8a7a52");
    k.box(f, [0.02, -0.075, -0.055], [0.023, 0.075, 0.055], "#1c1915");
    k.ball(f, [0.022, 0.02, 0], [0.008, 0.06, 0.045], "#8f8270");
    k.ball(f, [0.022, -0.055, 0], [0.008, 0.08, 0.09], "#3a342c");
  });
  if (rooms["utility room"]) {
    add("paint tin", "shiny", 2.3, 0.85, 14.4, (k, f) => {
      k.cylinder(f, [0, -0.09, 0], 0.18, 0.16, "#6f7378");
      k.cylinder(f, [0, -0.06, 0], 0.11, 0.163, "#7a6a4a");
      k.cylinder(f, [0, 0.08, 0], 0.012, 0.17, "#8a8c8c");
    });
  }
  if (rooms["sewing room"]) {
    add("thimble tin", "shiny", -7.75, 0.82, 12.55, (k, f) => {
      k.cylinder(f, [0, -0.05, 0], 0.08, 0.11, "#5a2a2c", 0.11, 16);
      k.cylinder(f, [0, 0.03, 0], 0.02, 0.115, "#7a6a4a", 0.115, 16);
    });
  }
  if (rooms["dining room"]) {
    add("goblet", "shiny", 4.52, 0.765, 12.9, (k, f) => {
      k.cylinder(f, [0, -0.08, 0], 0.012, 0.07, "#7a7466");
      k.cylinder(f, [0, -0.07, 0], 0.07, 0.016, "#7a7466");
      k.cylinder(f, [0, 0, 0], 0.08, 0.04, "#7a7466", 0.075);
    });
  }
  if (rooms["spare room"]) {
    add("bell", "shiny", -4.72, 0.65, 11, (k, f) => {
      k.cylinder(f, [0, -0.06, 0], 0.07, 0.11, "#6f5c33", 0.06, 16);
      k.cylinder(f, [0, 0.01, 0], 0.06, 0.02, DARK_WOOD);
    });
  }
  add("candlestick", "shiny", -2.8, 0.72, 5.36, (k, f) => {
    k.cylinder(f, [0, -0.12, 0], 0.02, 0.1, "#6f5c33", 0.08);
    k.cylinder(f, [0, -0.1, 0], 0.1, 0.025, "#6f5c33");
    k.cylinder(f, [0, 0, 0], 0.015, 0.06, "#6f5c33");
    k.cylinder(f, [0, 0.015, 0], 0.105, 0.028, "#9c9274");
  });
  add("doll", "cloth", -8.55, 0.5, 5.4, (k, f) => {
    k.cylinder(f, [0, -0.13, 0], 0.15, 0.16, "#5d2f35", 0.05);
    k.ball(f, [0, 0.07, 0], [0.095, 0.11, 0.095], "#a89a88");
    k.ball(f, [0, 0.09, -0.015], [0.11, 0.1, 0.1], "#2a1c12");
    for (const x of [-0.02, 0.02]) k.ball(f, [x, 0.075, 0.042], [0.018, 0.018, 0.012], "#050404");
    for (const side of [-1, 1]) k.rod(f, [side * 0.025, 0.01, 0], [side * 0.09, -0.07, 0.03], 0.025, "#a89a88");
  });
  add("kettle", "shiny", 6.07, 0.91, 5.61, (k, f) => {
    k.cylinder(f, [0, -0.1, 0], 0.12, 0.2, "#4b5356", 0.13, 16);
    k.cylinder(f, [0, 0.02, 0], 0.02, 0.1, "#3a4144", 0.04);
    k.rod(f, [0.07, -0.03, 0], [0.14, 0.04, 0], 0.035, "#4b5356", 0.02);
    for (const x of [-0.06, 0.06]) k.rod(f, [x, 0.02, 0], [x * 0.8, 0.1, 0], 0.012, "#1c1b1a");
    k.rod(f, [-0.048, 0.1, 0], [0.048, 0.1, 0], 0.02, "#1c1b1a");
  });
}
