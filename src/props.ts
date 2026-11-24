import { Color3, MeshBuilder, StandardMaterial, Vector3, type BoundingBox, type Mesh } from "@babylonjs/core";
import { Door } from "./door";
import { lightIn, type Room } from "./house";
import { Kit, type Finish } from "./kit";
import { ART } from "./textures";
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
    const front = new Kit(world.scene, world.house.finishes);
    front.box("cloth", [-0.18, -0.09, 0.08], [0.02, 0.09, 0.086], "#4a3d2c");
    front.picture("art", ART.dial, [0.11, 0.03, 0.084], 0.13, 0.09);
    for (const x of [0.07, 0.15]) front.ball("shiny", [x, -0.06, 0.085], 0.035, "#8a7a52");
    for (const mesh of front.build([world.roomAt(position)])) {
      mesh.parent = this.mesh;
      mesh.rotation.y = Math.PI; // toward the room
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

  constructor(world: World) {
    super(world, world.house.frontDoor);
    (this.mesh.material as StandardMaterial).diffuseColor = Color3.FromHexString("#3a2a20");
  }

  override label() {
    if (this.isOpen || this.left) return "";
    if (this.playerIsIndoors) return "Leave the house";
    return this.unlocked ? "Open" : "Open (wait for dispatch)";
  }

  override interact() {
    if (this.isOpen || this.left) return;
    if (this.playerIsIndoors) this.onUse();
    else if (this.unlocked) super.interact();
  }

  /** Opens for the player to leave. Going back in instead just shuts it again. */
  letOut() {
    this.leaving = true;
    this.open();
  }

  /** Shuts behind the player, so leaving always means using it. */
  override update(dt: number) {
    const p = this.world.player.position;
    const clear = Math.hypot(p.x - this.spec.x, p.z - this.spec.z) > CLEAR_OF_SWING;
    if (this.isOpen && !this.isMoving && clear && (this.playerIsIndoors || this.leaving)) {
      this.left = this.leaving && !this.playerIsIndoors;
      this.leaving = false;
      this.close();
      if (this.left) this.onLeft();
    }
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
    position: Vector3,
    private radius: number,
  ) {
    mesh.position.copyFrom(position);
    this.home = position.clone();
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
    return [...this.world.house.solids, ...[...doors, ...this.world.windows].map((s) => s.mesh)].map(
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

  /** Draws something around its own middle, all in one finish so it stays one mesh. */
  const add = (name: string, finish: Finish, x: number, surface: number, z: number, radius: number, draw: (k: Kit, finish: Finish) => void) => {
    const kit = new Kit(scene, world.house.finishes);
    draw(kit, finish);
    const [mesh] = kit.build([]);
    mesh.name = name;
    mesh.isPickable = true;
    world.items.push(new Item(world, mesh, new Vector3(x, surface + radius + 0.01, z), radius));
  };

  add("can", "shiny", 0.8, 0.9, 4, 0.07, (k, f) => {
    k.cylinder(f, [0, -0.065, 0], 0.13, 0.095, "#7d3b33");
    for (const y of [-0.07, 0.06]) k.cylinder(f, [0, y, 0], 0.01, 0.1, "#8a8c8c");
  });
  add("bottle", "shiny", -1.36, 0.85, 9.2, 0.13, (k, f) => {
    k.cylinder(f, [0, -0.13, 0], 0.15, 0.09, "#3f6b4a");
    k.cylinder(f, [0, 0.02, 0], 0.05, 0.09, "#3f6b4a", 0.035);
    k.cylinder(f, [0, 0.07, 0], 0.06, 0.035, "#3f6b4a");
    k.cylinder(f, [0, -0.1, 0], 0.08, 0.093, "#9a917a");
  });
  add("book", "matte", 4.3, 0.45, 2.3, 0.05, (k, f) => {
    k.box(f, [-0.09, -0.05, -0.12], [0.09, -0.04, 0.12], "#33466b");
    k.box(f, [-0.09, 0.04, -0.12], [0.09, 0.05, 0.12], "#33466b");
    k.box(f, [-0.09, -0.05, -0.12], [-0.08, 0.05, 0.12], "#33466b");
    k.box(f, [-0.08, -0.04, -0.11], [0.08, 0.04, 0.11], "#a39a80");
  });
  add("ball", "matte", 3, 0, 3.6, 0.11, (k, f) => k.ball(f, [0, 0, 0], 0.22, "#8a3a2a"));
  add("mug", "shiny", 3.8, 0.75, 7.4, 0.06, (k, f) => {
    k.cylinder(f, [0, -0.06, 0], 0.12, 0.09, "#b5ad9a");
    k.cylinder(f, [0, 0.052, 0], 0.009, 0.076, "#1c130d");
    k.box(f, [0.04, 0.02, -0.008], [0.075, 0.034, 0.008], "#b5ad9a");
    k.box(f, [0.04, -0.034, -0.008], [0.075, -0.02, 0.008], "#b5ad9a");
    k.box(f, [0.062, -0.034, -0.008], [0.075, 0.034, 0.008], "#b5ad9a");
  });
  add("jar", "shiny", 6.1, 0.9, 6.4, 0.09, (k, f) => {
    k.cylinder(f, [0, -0.09, 0], 0.14, 0.12, "#8d8464");
    k.cylinder(f, [0, 0.05, 0], 0.03, 0.1, "#5c4a30");
  });
  add("music box", "wood", -9.15, 0.55, 8.65, 0.07, (k, f) => {
    k.box(f, [-0.09, -0.07, -0.07], [0.09, 0.03, 0.07], "#6b4a6b");
    k.box(f, [-0.095, 0.032, -0.075], [0.095, 0.07, 0.075], "#7d5a78");
    k.rod(f, [0.09, -0.02, 0], [0.12, -0.02, 0], 0.012, "#8a7a52");
    k.rod(f, [0.12, -0.02, 0], [0.12, 0.02, 0], 0.012, "#8a7a52");
  });
  add("photo frame", "wood", -4.6, 0.75, 1.4, 0.1, (k, f) => {
    k.box(f, [-0.025, -0.1, -0.08], [0.02, 0.1, 0.08], "#8a7a52");
    k.box(f, [0.02, -0.075, -0.055], [0.023, 0.075, 0.055], "#1c1915");
    k.ball(f, [0.022, 0.02, 0], [0.008, 0.06, 0.045], "#8f8270");
    k.ball(f, [0.022, -0.055, 0], [0.008, 0.08, 0.09], "#3a342c");
  });
  add("paint tin", "shiny", 0, 0.85, 9.8, 0.09, (k, f) => {
    k.cylinder(f, [0, -0.09, 0], 0.18, 0.16, "#6f7378");
    k.cylinder(f, [0, -0.06, 0], 0.11, 0.163, "#7a6a4a");
    k.cylinder(f, [0, 0.08, 0], 0.012, 0.17, "#8a8c8c");
  });
  add("candlestick", "shiny", -2.8, 0.72, 5.36, 0.12, (k, f) => {
    k.cylinder(f, [0, -0.12, 0], 0.02, 0.1, "#6f5c33", 0.08);
    k.cylinder(f, [0, -0.1, 0], 0.1, 0.025, "#6f5c33");
    k.cylinder(f, [0, 0, 0], 0.015, 0.06, "#6f5c33");
    k.cylinder(f, [0, 0.015, 0], 0.105, 0.028, "#9c9274");
  });
  add("doll", "cloth", -8.55, 0.5, 5.4, 0.13, (k, f) => {
    k.cylinder(f, [0, -0.13, 0], 0.15, 0.16, "#5d2f35", 0.05);
    k.ball(f, [0, 0.07, 0], [0.095, 0.11, 0.095], "#a89a88");
    k.ball(f, [0, 0.09, -0.015], [0.11, 0.1, 0.1], "#2a1c12");
    for (const x of [-0.02, 0.02]) k.ball(f, [x, 0.075, 0.042], [0.018, 0.018, 0.012], "#050404");
    for (const side of [-1, 1]) k.rod(f, [side * 0.025, 0.01, 0], [side * 0.09, -0.07, 0.03], 0.025, "#a89a88");
  });
  add("kettle", "shiny", 6.07, 0.91, 5.61, 0.1, (k, f) => {
    k.cylinder(f, [0, -0.1, 0], 0.12, 0.2, "#4b5356", 0.13, 16);
    k.cylinder(f, [0, 0.02, 0], 0.02, 0.1, "#3a4144", 0.04);
    k.rod(f, [0.07, -0.03, 0], [0.14, 0.04, 0], 0.035, "#4b5356", 0.02);
    for (const x of [-0.06, 0.06]) k.rod(f, [x, 0.02, 0], [x * 0.8, 0.1, 0], 0.012, "#1c1b1a");
    k.rod(f, [-0.048, 0.1, 0], [0.048, 0.1, 0], 0.02, "#1c1b1a");
  });
}
