import { Color3, MeshBuilder, StandardMaterial, Vector3, type BoundingBox, type Mesh } from "@babylonjs/core";
import { Door } from "./door";
import { lightIn, type Room } from "./house";
import type { Interactable, World } from "./world";

function paint(world: World, mesh: Mesh, color: string, glow = "#000000") {
  const mat = new StandardMaterial(mesh.name, world.scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.emissiveColor = Color3.FromHexString(glow);
  mat.specularColor = Color3.Black();
  mesh.material = mat;
  mesh.receiveShadows = true;
}

export class LightSwitch implements Interactable {
  readonly mesh: Mesh;

  constructor(
    private world: World,
    private room: Room,
    position: Vector3,
  ) {
    // Thin side against whichever wall it's on.
    const onSideWall = Math.min(position.x - room.minX, room.maxX - position.x) < 0.05;
    const [width, depth] = onSideWall ? [0.05, 0.1] : [0.1, 0.05];
    this.mesh = MeshBuilder.CreateBox("switch", { width, height: 0.16, depth }, world.scene);
    this.mesh.position.copyFrom(position);
    // Faint glow so switches can be found in the dark.
    paint(world, this.mesh, "#c9c4b4", "#1c1608");
    room.light.includedOnlyMeshes.push(this.mesh);
  }

  label() {
    return this.room.lit ? "Light off" : "Light on";
  }

  interact() {
    this.room.setLit(!this.room.lit);
    this.world.audio.click(this.mesh.position);
    this.world.makeNoise(this.mesh.position, 0.15);
  }
}

export class Radio implements Interactable {
  readonly mesh: Mesh;
  on = false;
  private sound;

  constructor(
    private world: World,
    position: Vector3,
  ) {
    this.mesh = MeshBuilder.CreateBox("radio", { width: 0.4, height: 0.24, depth: 0.16 }, world.scene);
    this.mesh.position.copyFrom(position);
    paint(world, this.mesh, "#3b2f2a");
    world.roomAt(position).light.includedOnlyMeshes.push(this.mesh);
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
  unlocked = false;

  constructor(world: World) {
    super(world, world.house.frontDoor);
    (this.mesh.material as StandardMaterial).diffuseColor = Color3.FromHexString("#3a2a20");
  }

  override label() {
    if (this.isOpen) return "";
    if (this.playerIsIndoors) return "Leave the house";
    return this.unlocked ? "Open" : "Open (wait for dispatch)";
  }

  override interact() {
    if (this.isOpen) return;
    if (this.playerIsIndoors) this.onUse();
    else if (this.unlocked) super.interact();
  }

  /** Shuts behind the player, so leaving always means using it. */
  override update(dt: number) {
    const p = this.world.player.position;
    const clear = Math.hypot(p.x - this.spec.x, p.z - this.spec.z) > CLEAR_OF_SWING;
    if (this.isOpen && !this.isMoving && clear && this.playerIsIndoors) this.close();
    super.update(dt);
  }

  private get playerIsIndoors() {
    return this.world.isIndoors(this.world.player.position);
  }
}

const GRAVITY = 9.8;
const BOUNCE = 0.35;
const MAX_STEP = 1 / 30;
const AXES = ["x", "y", "z"] as const;

/** A small object that can be carried and thrown. */
export class Item implements Interactable {
  readonly velocity = new Vector3();
  held = false;
  private resting = true;
  private thrownByPlayer = false;
  private home: Vector3;

  constructor(
    private world: World,
    readonly mesh: Mesh,
    color: string,
    position: Vector3,
    private radius: number,
  ) {
    mesh.position.copyFrom(position);
    this.home = position.clone();
    paint(world, mesh, color);
    this.updateLighting();
  }

  get isResting() {
    return this.resting && !this.held;
  }

  label() {
    return `Take ${this.mesh.name}`;
  }

  interact() {
    this.world.player.take(this);
  }

  pickUp() {
    this.held = true;
    this.mesh.isPickable = false;
  }

  launch(velocity: Vector3, byPlayer: boolean) {
    this.held = false;
    this.resting = false;
    this.mesh.isPickable = true;
    this.thrownByPlayer = byPlayer;
    this.velocity.copyFrom(velocity);
  }

  update(dt: number) {
    if (!this.isResting) this.updateLighting();
    // Short steps: on a slow frame gravity alone would add enough speed to keep bouncing.
    for (let left = dt; left > 1e-6 && !this.held && !this.resting; left -= MAX_STEP) this.step(Math.min(left, MAX_STEP));
  }

  private updateLighting() {
    lightIn(this.world.roomAt(this.mesh.position), this.world.rooms, this.mesh);
  }

  private step(dt: number) {
    const { mesh, velocity: v } = this;
    v.y -= GRAVITY * dt;

    const solids = this.solids();
    this.pushOut(solids);

    // Sweep one axis at a time, in steps small enough not to skip through a wall.
    const steps = Math.ceil((v.length() * dt) / this.radius);
    let impact = 0;
    let onGround = false;
    for (let i = 0; i < steps; i++) {
      for (const axis of AXES) {
        const step = (v[axis] * dt) / steps;
        mesh.position[axis] += step;
        const hit = solids.find((box) => this.overlaps(box));
        if (!hit) continue;
        const gap = this.radius + 0.001;
        mesh.position[axis] = step > 0 ? hit.minimumWorld[axis] - gap : hit.maximumWorld[axis] + gap;
        impact = Math.max(impact, Math.abs(v[axis]));
        if (axis === "y" && step < 0) onGround = true;
        v[axis] *= -BOUNCE;
      }
    }
    if (onGround) {
      const friction = Math.exp(-4 * dt);
      v.x *= friction;
      v.z *= friction;
    }

    if (impact > 1) {
      this.world.audio.impact(mesh.position, Math.min(1, impact / 6));
      if (this.thrownByPlayer) this.world.makeNoise(mesh.position, Math.min(0.8, impact / 6));
    }
    if (onGround && v.length() < 0.4) this.resting = true;
    if (mesh.position.y < -1) {
      mesh.position.copyFrom(this.home);
      this.resting = true;
    }
  }

  /** Walls, furniture, doors and windows. All are axis-aligned boxes, or near enough for an open door. */
  private solids() {
    // A swinging door's box is far bigger than the door, so only count doors at rest.
    const doors = [...this.world.doors, this.world.frontDoor].filter((d) => !d.isMoving);
    return [...this.world.house.meshes, ...[...doors, ...this.world.windows].map((s) => s.mesh)].map(
      (m) => m.getBoundingInfo().boundingBox,
    );
  }

  private overlaps(box: BoundingBox) {
    const p = this.mesh.position;
    return AXES.every((a) => p[a] > box.minimumWorld[a] - this.radius && p[a] < box.maximumWorld[a] + this.radius);
  }

  /** Nudges the item out of anything it is already inside, such as a door shut on it. */
  private pushOut(solids: BoundingBox[]) {
    const p = this.mesh.position;
    for (const box of solids) {
      if (!this.overlaps(box)) continue;
      const exits = AXES.flatMap((axis) => [
        { axis, to: box.minimumWorld[axis] - this.radius - 0.001 },
        { axis, to: box.maximumWorld[axis] + this.radius + 0.001 },
      ]);
      const nearest = exits.sort((e1, e2) => Math.abs(e1.to - p[e1.axis]) - Math.abs(e2.to - p[e2.axis]))[0];
      p[nearest.axis] = nearest.to;
    }
  }
}

/** Places everything usable except doors. */
export function buildProps(world: World) {
  const { scene } = world;
  const rooms = world.house.rooms;

  const addSwitch = (room: Room, x: number, z: number) =>
    world.switches.push(new LightSwitch(world, room, new Vector3(x, 1.2, z)));
  addSwitch(rooms.hallway, -0.98, 1.1);
  addSwitch(rooms["back hall"], -1.5, 5.22);
  addSwitch(rooms.study, -1.22, 2.75);
  addSwitch(rooms["living room"], 1.22, 3.25);
  addSwitch(rooms.kitchen, 1.22, 6.85);
  addSwitch(rooms["utility room"], 0.98, 9.25);
  addSwitch(rooms.bathroom, -1.4, 7.22);
  addSwitch(rooms.bedroom, -5.22, 6.85);

  world.frontDoor = new FrontDoor(world);
  world.radio = new Radio(world, new Vector3(2.4, 0.92, 4.8));

  const box = (name: string, width: number, height: number, depth: number) =>
    MeshBuilder.CreateBox(name, { width, height, depth }, scene);
  const cylinder = (name: string, height: number, diameter: number) =>
    MeshBuilder.CreateCylinder(name, { height, diameter }, scene);
  const add = (mesh: Mesh, color: string, x: number, surface: number, z: number, radius: number) =>
    world.items.push(new Item(world, mesh, color, new Vector3(x, surface + radius + 0.01, z), radius));

  add(cylinder("can", 0.14, 0.1), "#7d3b33", 0.8, 0.9, 4, 0.07);
  add(cylinder("bottle", 0.26, 0.09), "#3f6b4a", -1.4, 0.85, 8.95, 0.13);
  add(box("book", 0.18, 0.1, 0.24), "#33466b", 4.3, 0.45, 2.3, 0.05);
  add(MeshBuilder.CreateSphere("ball", { diameter: 0.22 }, scene), "#8a3a2a", 3, 0, 3.6, 0.11);
  add(cylinder("mug", 0.12, 0.1), "#b5ad9a", 3.8, 0.75, 7.4, 0.06);
  add(cylinder("jar", 0.18, 0.12), "#8d8464", 6.1, 0.9, 6.4, 0.09);
  add(box("music box", 0.18, 0.14, 0.14), "#6b4a6b", -9.15, 0.55, 8.65, 0.07);
  add(box("photo frame", 0.16, 0.2, 0.05), "#8a7a52", -4.6, 0.75, 1.4, 0.1);
  add(cylinder("paint tin", 0.18, 0.16), "#6f7378", 0, 0.85, 9.8, 0.09);
}
