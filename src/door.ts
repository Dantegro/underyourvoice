import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "./babylon";
import type { DoorSpec, Room } from "./house";
import { Kit } from "./kit";
import type { Interactable, World } from "./world";

const OPEN_ANGLE = 1.75;
const SWING_SPEED = 1.6;
const SLAM_SPEED = 14;
const EASE_SPEED = 0.13;
/** How far a slam sets the lamps on either side of it swinging. */
const SHAKES_LAMPS = 0.16;
const MAX_STEP = 0.05;
/** Player radius plus half the door's thickness, with a little slack. */
const CLEARANCE = 0.345;
const PUSH_SPEED = 1.2;

export class Door implements Interactable {
  readonly mesh;
  readonly center: Vector3;
  readonly rooms: [Room, Room];
  private hinge;
  private target: number;
  private speed = SWING_SPEED;
  private heldUntil = 0;
  private isSilent = false;

  constructor(
    protected world: World,
    readonly spec: DoorSpec,
  ) {
    const { scene } = world;
    this.rooms = spec.rooms;
    this.center = new Vector3(spec.point.x, 1.2, spec.point.z);
    this.target = spec.shutAngle;
    this.hinge = new TransformNode("door-hinge", scene);
    this.hinge.position.set(spec.x, 0, spec.z);
    this.hinge.rotation.y = spec.shutAngle;

    const mat = new StandardMaterial("door", scene);
    mat.diffuseColor = Color3.FromHexString("#4f3d2e");
    // As shiny as the rails drawn over it.
    mat.specularColor = world.house.finishes.wood.specularColor;
    mat.specularPower = world.house.finishes.wood.specularPower;
    mat.maxSimultaneousLights = 5;
    this.mesh = MeshBuilder.CreateBox("door", { width: 0.05, height: 2.1, depth: 1 }, scene);
    this.mesh.parent = this.hinge;
    this.mesh.position.set(0, 1.05, 0.5);
    this.mesh.material = mat;
    this.mesh.receiveShadows = true;
    this.mesh.checkCollisions = true;
    this.mesh.computeWorldMatrix(true);
    mat.diffuseTexture = world.house.finishes.wood.diffuseTexture;
    for (const room of spec.rooms) room.light.includedOnlyMeshes.push(this.mesh);
    this.addDetail();
  }

  /** Panels and a knob on both faces. */
  private addDetail() {
    const color = "#5c4836";
    const kit = new Kit(this.world.scene, this.world.house.finishes);
    for (const side of [1, -1]) {
      const strip = (z1: number, z2: number, y1: number, y2: number) =>
        kit.box("wood", [side > 0 ? 0.02 : -0.032, y1, z1], [side > 0 ? 0.032 : -0.02, y2, z2], color);
      for (const z of [-0.5, -0.055, 0.39]) strip(z, z + 0.11, -1.05, 1.05);
      for (const [y1, y2] of [[-1.05, -0.83], [-0.12, 0.03], [0.92, 1.05]]) {
        strip(-0.39, -0.055, y1, y2);
        strip(0.055, 0.39, y1, y2);
      }
      kit.box("shiny", [side > 0 ? 0.03 : -0.038, -0.14, 0.415], [side > 0 ? 0.038 : -0.03, 0.06, 0.475], "#5c4d2c");
      kit.ball("shiny", [side * 0.07, -0.04, 0.445], 0.055, "#7a6538");
    }
    for (const mesh of kit.build([...new Set(this.spec.rooms)])) mesh.parent = this.mesh;
  }

  get isOpen() {
    return this.target !== this.spec.shutAngle;
  }

  get isMoving() {
    return this.hinge.rotation.y !== this.target;
  }

  /** It's being held shut, and only rattles. */
  get isHeld() {
    return this.world.clock.time < this.heldUntil;
  }

  /** Where some of it shows, or of the way it swings, if any does. */
  get outline() {
    const { x, z, shutAngle, turn } = this.spec;
    const end = (angle: number) => new Vector3(x + Math.sin(angle), this.center.y, z + Math.cos(angle));
    // A little in from the frame, which would hide them.
    const jambs = [new Vector3(x, this.center.y, z), end(shutAngle)].map((p) => Vector3.Lerp(this.center, p, 0.7));
    return [this.center, ...jambs, end(shutAngle + OPEN_ANGLE * turn)];
  }

  label(): string {
    return this.isOpen || (this.isMoving && this.canSlam) ? "Close" : "Open";
  }

  /** Running while closing a door slams it, even one already swinging shut. */
  interact() {
    const hard = this.canSlam;
    if (this.isHeld) {
      this.world.audio.rattle(this.center);
      this.world.makeNoise(this.center, 0.3);
    } else if (!this.isOpen && !(this.isMoving && hard)) {
      this.open();
      this.world.makeNoise(this.center, 0.3);
    } else {
      if (hard) this.slam();
      else this.close();
      this.world.makeNoise(this.center, hard ? 1 : 0.2);
    }
  }

  open() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * this.spec.turn, SWING_SPEED);
    this.world.audio.doorOpen(this.center);
  }

  close() {
    this.swing(this.spec.shutAngle, SWING_SPEED);
    this.world.audio.doorClose(this.center);
  }

  /** Lets it drift open a hand's width, so slowly that it may not be seen. */
  ease() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * 0.17 * this.spec.turn, EASE_SPEED);
    this.world.audio.groan(this.center);
  }

  /** Without a sound, for when nobody's looking. */
  swapSilently() {
    if (this.isOpen) this.swing(this.spec.shutAngle, SWING_SPEED);
    else this.swing(this.spec.shutAngle + OPEN_ANGLE * this.spec.turn, SWING_SPEED);
    this.isSilent = true;
  }

  slam() {
    this.swing(this.spec.shutAngle, SLAM_SPEED);
  }

  holdShut(seconds: number) {
    this.heldUntil = this.world.clock.time + seconds;
  }

  update(dt: number) {
    if (!this.isMoving) return;
    // Small steps, so a slam can't jump past the player.
    for (let left = this.speed * dt; left > 0 && this.isMoving; left -= MAX_STEP) {
      const angle = this.hinge.rotation.y;
      const step = Math.min(left, MAX_STEP);
      const toGo = this.target - angle;
      const next = Math.abs(toGo) <= step ? this.target : angle + Math.sign(toGo) * step;

      // The door is always solid, so instead of swinging into the player it nudges them along and waits.
      // It only waits for a runner: pushing back would fight them.
      const gap = this.playerGap(next);
      if (gap.length() < CLEARANCE && gap.length() < this.playerGap(angle).length()) {
        if (!this.world.player.sprinting) this.world.player.push(gap.normalize().scale(PUSH_SPEED * dt));
        break;
      }
      this.hinge.rotation.y = next;
    }
    this.hinge.computeWorldMatrix(true);
    this.mesh.computeWorldMatrix(true);
    if (!this.isOpen && !this.isMoving) {
      if (this.speed === SLAM_SPEED) {
        this.world.audio.slam(this.center);
        for (const room of this.rooms) room.sway(SHAKES_LAMPS);
      }
      else if (!this.isSilent) this.world.audio.doorShut(this.center);
    }
  }

  private get canSlam() {
    return this.world.heart.isRunning && !this.isObstructed;
  }

  /** The door would hit the player on its way shut. Being pressed against the side it swings away from is fine. */
  private get isObstructed() {
    const angle = this.hinge.rotation.y;
    const toGo = this.spec.shutAngle - angle;
    const steps = Math.ceil(Math.abs(toGo) / MAX_STEP);
    let prev = this.playerGap(angle).length();
    for (let i = 1; i <= steps; i++) {
      const gap = this.playerGap(angle + (toGo * i) / steps).length();
      if (gap < CLEARANCE && gap < prev) return true;
      prev = gap;
    }
    return false;
  }

  /** Horizontal vector from the nearest point of the door, at the given angle, to the player. */
  private playerGap(angle: number) {
    const p = this.world.player.position;
    const x = p.x - this.spec.x;
    const z = p.z - this.spec.z;
    const along = Math.min(1, Math.max(0, x * Math.sin(angle) + z * Math.cos(angle)));
    return new Vector3(x - along * Math.sin(angle), 0, z - along * Math.cos(angle));
  }

  private swing(target: number, speed: number) {
    // Opened by whoever was holding it.
    if (target !== this.spec.shutAngle) this.heldUntil = 0;
    this.target = target;
    this.speed = speed;
    this.isSilent = false;
  }
}
