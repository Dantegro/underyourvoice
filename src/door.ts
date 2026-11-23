import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import type { DoorSpec, Room } from "./house";
import type { Interactable, World } from "./world";

const OPEN_ANGLE = 1.75;
const SWING_SPEED = 1.6;
const SLAM_SPEED = 14;
const MAX_STEP = 0.05;
/** Player radius plus half the door's thickness, with a little slack. */
const CLEARANCE = 0.345;
const PUSH_SPEED = 1.2;

export class Door implements Interactable {
  readonly mesh;
  readonly center: Vector3;
  readonly rooms: [Room, Room];
  private hinge;
  private target = 0;
  private speed = SWING_SPEED;
  private heldUntil = 0;

  constructor(
    private world: World,
    readonly spec: DoorSpec,
  ) {
    const { scene } = world;
    this.rooms = spec.rooms;
    this.center = new Vector3(spec.x, 1.2, spec.z + 0.5);
    this.hinge = new TransformNode("door-hinge", scene);
    this.hinge.position.set(spec.x, 0, spec.z);

    const mat = new StandardMaterial("door", scene);
    mat.diffuseColor = Color3.FromHexString("#4f3d2e");
    mat.specularColor = Color3.Black();
    this.mesh = MeshBuilder.CreateBox("door", { width: 0.05, height: 2.1, depth: 1 }, scene);
    this.mesh.parent = this.hinge;
    this.mesh.position.set(0, 1.05, 0.5);
    this.mesh.material = mat;
    this.mesh.receiveShadows = true;
    this.mesh.checkCollisions = true;
    this.mesh.computeWorldMatrix(true);
    for (const room of spec.rooms) room.light.includedOnlyMeshes.push(this.mesh);
  }

  get isOpen() {
    return this.target !== 0;
  }

  get isMoving() {
    return this.hinge.rotation.y !== this.target;
  }

  label() {
    return this.isOpen ? "Close" : "Open";
  }

  /** Sprinting while closing a door slams it. */
  interact(hard: boolean) {
    if (this.world.clock.time < this.heldUntil) {
      this.world.audio.thud(this.center);
      this.world.makeNoise(this.center, 0.3);
    } else if (!this.isOpen) {
      this.open();
      this.world.makeNoise(this.center, 0.3);
    } else {
      if (hard) this.slam();
      else this.close();
      this.world.makeNoise(this.center, hard ? 1 : 0.2);
    }
  }

  open() {
    this.swing(OPEN_ANGLE * this.spec.side, SWING_SPEED);
    this.world.audio.creak(this.center);
  }

  close() {
    this.swing(0, SWING_SPEED);
    this.world.audio.creak(this.center);
  }

  slam() {
    this.swing(0, SLAM_SPEED);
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
      const gap = this.playerGap(next);
      if (gap.length() < CLEARANCE && gap.length() < this.playerGap(angle).length()) {
        this.world.player.push(gap.normalize().scale(PUSH_SPEED * dt));
        break;
      }
      this.hinge.rotation.y = next;
    }
    this.hinge.computeWorldMatrix(true);
    this.mesh.computeWorldMatrix(true);
    if (!this.isOpen && !this.isMoving) {
      if (this.speed === SLAM_SPEED) this.world.audio.slam(this.center);
      else this.world.audio.thud(this.center);
    }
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
    this.target = target;
    this.speed = speed;
  }
}
