import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import type { DoorSpec, Room } from "./house";
import type { Interactable, World } from "./world";

const OPEN_ANGLE = 1.75;
const SWING_SPEED = 1.6;
const SLAM_SPEED = 14;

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
    private spec: DoorSpec,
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
    } else if (hard ? this.slam() : this.close()) {
      this.world.makeNoise(this.center, hard ? 1 : 0.2);
    }
  }

  open() {
    this.swing(OPEN_ANGLE * this.spec.side, SWING_SPEED);
    this.world.audio.creak(this.center);
  }

  close() {
    if (this.playerInTheWay()) return false;
    this.swing(0, SWING_SPEED);
    this.world.audio.creak(this.center);
    return true;
  }

  slam() {
    if (this.playerInTheWay()) return false;
    this.swing(0, SLAM_SPEED);
    return true;
  }

  holdShut(seconds: number) {
    this.heldUntil = this.world.clock.time + seconds;
  }

  playerInTheWay() {
    const p = this.world.player.position;
    const along = (p.x - this.spec.x) * this.spec.side;
    return along > -0.5 && along < 1.4 && p.z > this.spec.z - 0.5 && p.z < this.spec.z + 1.4;
  }

  update(dt: number) {
    if (!this.isMoving) return;
    // A closing door waits for the player rather than shutting on them.
    if (!this.isOpen && this.playerInTheWay()) return;

    const angle = this.hinge.rotation.y;
    const step = this.speed * dt;
    const left = this.target - angle;
    this.hinge.rotation.y = Math.abs(left) <= step ? this.target : angle + Math.sign(left) * step;

    // Only solid when shut, so a moving door can't trap the player.
    const shut = this.hinge.rotation.y === 0;
    this.mesh.checkCollisions = shut;
    this.mesh.computeWorldMatrix(true);
    if (shut) {
      if (this.speed === SLAM_SPEED) this.world.audio.slam(this.center);
      else this.world.audio.thud(this.center);
    }
  }

  private swing(target: number, speed: number) {
    this.target = target;
    this.speed = speed;
  }
}
