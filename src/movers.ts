import { Matrix, Mesh, Quaternion, Scene, TransformNode, Vector3 } from "./babylon";
import { Bells } from "./bells";
import { chair } from "./furniture";
import type { Room } from "./house";
import { Kit } from "./kit";
import type { Item } from "./props";
import type { World } from "./world";

/** Swinging less than this can't be seen, and every move of it draws its shadows again. */
const STILL = 0.008;

const OAK = "#57402c";
const DARK = "#3a281c";

/** Something that swings to and fro on its own, and slows down by itself. */
export class Rocker {
  readonly root: TransformNode;
  readonly meshes: Mesh[];
  /** How far it's swinging, in radians. */
  swing = 0;
  private phase = 0;
  private wasForward = false;
  /** Something lying on it, which goes with it, and how it lay. */
  private rider: { item: Item; at: Vector3; turned: Quaternion } | null = null;

  constructor(
    scene: Scene,
    readonly name: string,
    /** None, if it's outside. */
    readonly room: Room | null,
    at: Vector3,
    yaw: number,
    private kind: { seconds: number; settles: number; widest: number },
    kit: Kit,
    draw: (k: Kit) => void,
    private creak: (at: Vector3, strength: number) => void,
    /** How far above its root it's noticed from. */
    private height: number,
    private items: () => Item[],
  ) {
    this.root = new TransformNode(name, scene);
    this.root.position.copyFrom(at);
    this.root.rotation.y = yaw;
    draw(kit);
    this.meshes = kit.build(room ? [room] : []);
    for (const mesh of this.meshes) mesh.parent = this.root;
  }

  /** Where it's noticed from. */
  get center() {
    return this.root.position.add(new Vector3(0, this.height, 0));
  }

  get isMoving() {
    return this.swing > 0.02;
  }

  push(strength: number) {
    const swing = this.kind.widest * strength;
    if (swing <= this.swing || swing < STILL) return;
    // From where it hangs, so that it doesn't jump.
    if (this.swing === 0) {
      this.phase = 0;
      this.pickUpRider();
    }
    this.swing = swing;
  }

  update(dt: number) {
    this.swing *= Math.exp(-dt / this.kind.settles);
    if (this.swing < STILL) this.swing = 0;
    this.phase += (dt * Math.PI * 2) / this.kind.seconds;
    const s = Math.sin(this.phase);
    // Left alone when it's still: setting the same value again still counts as moving, and gets its shadows redrawn.
    if (s * this.swing !== this.root.rotation.x) this.root.rotation.x = s * this.swing;
    this.carryRider();
    const forward = s > 0;
    if (forward !== this.wasForward && this.isMoving) this.creak(this.center, Math.min(1, this.swing / this.kind.widest));
    this.wasForward = forward;
  }

  private pickUpRider() {
    const { position: root } = this.root;
    const item = this.items().find(({ isResting, mesh }) => isResting && mesh.position.y > root.y + 0.4 && Math.hypot(mesh.position.x - root.x, mesh.position.z - root.z) < 0.3);
    this.rider = item ? { item, at: item.mesh.position.subtract(root), turned: item.mesh.rotationQuaternion!.clone() } : null;
  }

  private carryRider() {
    const { rider, root } = this;
    if (!rider) return;
    if (!rider.item.isResting) {
      this.rider = null;
      return;
    }
    const yaw = Quaternion.RotationYawPitchRoll(root.rotation.y, 0, 0);
    const lean = yaw.multiply(Quaternion.RotationYawPitchRoll(0, root.rotation.x, 0)).multiply(Quaternion.Inverse(yaw));
    const m = new Matrix();
    lean.toRotationMatrix(m);
    const { mesh } = rider.item;
    mesh.position.copyFrom(root.position).addInPlace(Vector3.TransformNormal(rider.at, m));
    lean.multiplyToRef(rider.turned, mesh.rotationQuaternion!);
    if (this.swing === 0) this.rider = null;
  }
}

/** Something shaped like a person that faces somewhere, and sometimes somewhere else. */
export class Scarecrow {
  readonly root: TransformNode;

  constructor(scene: Scene, kit: Kit, at: Vector3) {
    this.root = new TransformNode("scarecrow", scene);
    this.root.position.copyFrom(at);
    this.root.rotation.y = Math.random() * Math.PI * 2;
    const rag = "#2c2823";
    kit.rod("wood", [0, -0.2, 0], [0, 1.75, 0], 0.06, "#3a3226");
    kit.rod("wood", [-0.75, 1.36, 0], [0.75, 1.32, 0], 0.045, "#3a3226");
    kit.drape([[1.5, 0.07, 0.06, 0], [1.42, 0.25, 0.1, 0.01], [1.15, 0.24, 0.13, 0.02], [0.75, 0.27, 0.16, 0.03], [0.45, 0.33, 0.2, 0.06]], rag, 9);
    for (const side of [-1, 1]) {
      kit.rod("cloth", [side * 0.2, 1.38, 0], [side * 0.68, 1.31, 0], 0.15, rag, 0.12);
      for (let i = 0; i < 6; i++) kit.rod("matte", [side * 0.66, 1.31, 0], [side * (0.78 + Math.random() * 0.12), 1.1 + Math.random() * 0.25, (Math.random() - 0.5) * 0.16], 0.012, "#5c5030", 0.004, 4);
      kit.rod("cloth", [side * 0.1, 0.5, 0], [side * 0.13, 0.05, 0.02], 0.13, "#1d1b19", 0.1);
    }
    // A sack with the neck tied, and the head hung over to one side.
    kit.place([0.02, 1.55, 0.02], 0, () => {
      kit.ball("cloth", [0, 0.12, 0], [0.25, 0.31, 0.26], "#5b5340");
      kit.rod("matte", [-0.07, 0, 0], [0.07, 0, 0], 0.1, "#3d372a");
      for (const x of [-0.055, 0.055]) kit.ball("matte", [x, 0.15, 0.115], [0.055, 0.065, 0.03], "#040403");
      for (let i = 0; i < 7; i++) kit.rod("matte", [-0.075 + i * 0.025, 0.035 + Math.abs(i - 3) * 0.007, 0.122], [-0.075 + i * 0.025, 0.07 + Math.abs(i - 3) * 0.007, 0.126], 0.006, "#0a0908", 0.006, 4);
    }, 0.15, 0.22);
    kit.place([0.02, 1.8, 0.02], 0.3, () => {
      kit.cylinder("cloth", [0, 0, 0], 0.02, 0.5, "#17140f", 0.48, 16);
      kit.cylinder("cloth", [0, 0.02, 0], 0.15, 0.27, "#17140f", 0.2, 14);
    }, 0.1, 0.2);
    for (const mesh of kit.build([])) mesh.parent = this.root;
  }

  get head() {
    return this.root.position.add(new Vector3(0, 1.7, 0));
  }

  face(p: Vector3) {
    this.root.rotation.y = Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z);
  }
}

/** The rocking chair, the bells, the swing in the yard, and what stands at the end of it. */
export class Movers {
  readonly rocker: Rocker;
  readonly swing: Rocker;
  readonly scarecrow: Scarecrow;
  readonly bells: Bells;

  constructor(private world: World) {
    const { scene, house, audio } = world;
    const kit = () => new Kit(scene, house.finishes);
    this.rocker = new Rocker(scene, "rocking chair", house.rooms.bedroom, new Vector3(-8.55, 0, 5.4), 0.15, { seconds: 1.9, settles: 5, widest: 0.13 }, kit(), (k) => {
      chair(k, OAK, false);
      for (const x of [-0.23, 0.2]) {
        k.rod("wood", [x + 0.015, 0.06, -0.4], [x + 0.015, 0.02, 0], 0.035, DARK);
        k.rod("wood", [x + 0.015, 0.02, 0], [x + 0.015, 0.07, 0.35], 0.035, DARK);
        k.rod("wood", [x + 0.015, 0.47, 0.17], [x + 0.015, 0.68, 0.17], 0.025, DARK);
        k.box("wood", [x, 0.67, -0.2], [x + 0.035, 0.7, 0.2], OAK);
      }
      k.box("cloth", [-0.19, 0.47, -0.17], [0.19, 0.5, 0.19], "#4c3f44");
    }, (at, strength) => audio.rock(at, strength), 0.6, () => world.items);

    this.bells = new Bells(world);

    // Hung from the bough of the dead tree.
    const hung = new Vector3(-6.625, 2.62, -2.46);
    this.swing = new Rocker(scene, "swing", null, hung, 0.42, { seconds: 2.9, settles: 14, widest: 0.5 }, kit(), (k) => {
      for (const x of [-0.24, 0.24]) k.rod("matte", [x, 0, 0], [x, -2.22, 0], 0.018, "#4d4636");
      k.box("wood", [-0.28, -2.24, -0.1], [0.28, -2.2, 0.1], "#4d4030");
    }, (at, strength) => audio.rock(at, 0.6 * strength), -2.1, () => []);

    this.scarecrow = new Scarecrow(scene, kit(), new Vector3(8.6, -0.15, -5.4));
    house.addSolid("scarecrow", [8.35, -0.15, -5.65], [8.85, 1.2, -5.15]); // short of its head, or it could never be seen
  }

  get meshes() {
    return [...this.rocker.meshes, ...this.swing.meshes, ...this.bells.meshes];
  }

  update(dt: number) {
    const { wind } = this.world.weather;
    // The wind has the swing; nothing but the ghost has the chair.
    this.swing.push(0.35 * wind * wind);
    this.rocker.update(dt);
    this.swing.update(dt);
    this.bells.update(dt);
    for (const room of this.world.rooms) {
      room.updateGlow(dt);
      room.updateSway(dt);
    }
  }
}
