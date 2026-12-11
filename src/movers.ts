import { Matrix, Mesh, MeshBuilder, Quaternion, Scene, TransformNode, Vector2, Vector3 } from "./babylon";
import { isMotel, isStation } from "./site";
import { ROCKER as STATION_ROCKER } from "./stationSpots";
import { ROCKER } from "./motelSpots";
import { Bells } from "./bells";
import { chair } from "./furniture";
import { BARRIER, type Room } from "./house";
import { Kit } from "./kit";
import type { Player } from "./player";
import type { Item } from "./props";
import type { World } from "./world";

/** Swinging less than this can't be seen, and every move of it draws its shadows again. */
const STILL = 0.008;

const OAK = "#57402c";
const DARK = "#3a281c";

/** Something that swings to and fro on its own, and slows down by itself. */
class Rocker {
  readonly root: TransformNode;
  readonly meshes: Mesh[];
  /** How far it's swinging, in radians. */
  swing = 0;
  private phase = 0;
  private wasForward = false;
  /** What's lying on it, which goes with it, and how it lay. */
  private riders: { item: Item; at: Vector3; turned: Quaternion }[] = [];

  constructor(
    scene: Scene,
    name: string,
    /** None, if it's outside. */
    readonly room: Room | null,
    at: Vector3,
    yaw: number,
    protected kind: { seconds: number; settles: number; widest: number },
    kit: Kit,
    draw: (k: Kit) => void,
    protected creak: (at: Vector3, strength: number) => void,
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
      this.pickUpRiders();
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
    this.carryRiders();
    const forward = s > 0;
    if (forward !== this.wasForward && this.isMoving) this.creak(this.center, Math.min(1, this.swing / this.kind.widest));
    this.wasForward = forward;
  }

  /** What's lying on its seat. */
  private onSeat() {
    const { position: root } = this.root;
    return this.items().filter(({ isResting, mesh }) => isResting && mesh.position.y > root.y + 0.4 && Math.hypot(mesh.position.x - root.x, mesh.position.z - root.z) < 0.3);
  }

  private pickUpRiders() {
    const { position: root } = this.root;
    this.riders = this.onSeat().map((item) => ({ item, at: item.mesh.position.subtract(root), turned: item.mesh.rotationQuaternion!.clone() }));
  }

  private carryRiders() {
    if (this.swing === 0 && this.riders.length === 0) return;
    this.riders = this.riders.filter(({ item }) => item.isResting);
    const { root } = this;
    const yaw = Quaternion.RotationYawPitchRoll(root.rotation.y, 0, 0);
    const lean = yaw.multiply(Quaternion.RotationYawPitchRoll(0, root.rotation.x, 0)).multiply(Quaternion.Inverse(yaw));
    // Put on it while it's rocking, it goes too: kept as it would lie with the seat level.
    if (this.swing > 0) {
      const back = Quaternion.Inverse(lean);
      const unlean = new Matrix();
      back.toRotationMatrix(unlean);
      for (const item of this.onSeat()) {
        if (this.riders.some((r) => r.item === item)) continue;
        const at = Vector3.TransformNormal(item.mesh.position.subtract(root.position), unlean);
        this.riders.push({ item, at, turned: back.multiply(item.mesh.rotationQuaternion!) });
      }
    }
    if (this.riders.length === 0) return;
    const m = new Matrix();
    lean.toRotationMatrix(m);
    for (const { item, at, turned } of this.riders) {
      item.mesh.position.copyFrom(root.position).addInPlace(Vector3.TransformNormal(at, m));
      lean.multiplyToRef(turned, item.mesh.rotationQuaternion!);
      item.settled();
    }
    if (this.swing === 0) this.riders = [];
  }
}

/** How far below what it hangs from the swing's seat is, and half of how wide and how deep that is. */
const ROPE = 2.22;
const SEAT = new Vector2(0.28, 0.1);
/** The furthest its seat goes to either side, and to and fro. */
const FURTHEST = new Vector2(0.45, 1.35);
const SWING_STEP = 1 / 120;
/** The player's radius, how much of its speed the seat keeps when it hits them, and how hard it stops them once it can't go further (of how far in it is, a second). */
const BODY = 0.3;
const KNOCKS_BACK = 0.2;
const STOPS_THEM = 15;
/** The furthest it swings, in radians, and how much of that the wind gives it at its strongest. */
const SWING_WIDEST = 0.5;
const WIND_PUSH = 0.35;

/** A swing hung from two ropes. Whoever walks into it pushes it along, and it swings back at them. */
class Swing extends Rocker {
  /** How far its seat is from hanging straight down, to the side and forward, in metres, and how fast it's going. */
  private off = new Vector2();
  private going = new Vector2();
  private sinceCreak = 0;

  constructor(
    private player: Player,
    ...rest: ConstructorParameters<typeof Rocker>
  ) {
    super(...rest);
  }

  /** Radians of its to and fro a second. */
  private get rate() {
    return (Math.PI * 2) / this.kind.seconds;
  }

  override push(strength: number) {
    const swing = this.kind.widest * strength;
    if (swing <= this.swing || swing < STILL) return;
    const { off, going, rate } = this;
    // However fast it has to go to get that far, so that it doesn't jump.
    const speed = Math.sqrt(Math.max(0, rate ** 2 * ((swing * ROPE) ** 2 - off.lengthSquared()) - going.x ** 2));
    going.y = going.y < 0 ? -speed : speed;
    this.swing = swing;
  }

  override update(dt: number) {
    const { off, going, rate, root } = this;
    const before = off.y;
    // Its seat can't get further than this from under the bough, so nobody further off is near it.
    const p = this.player.position;
    const isNear = Math.hypot(p.x - root.position.x, p.z - root.position.z) < FURTHEST.y + SEAT.x + BODY + 0.2;
    for (let left = dt; left > 1e-6; left -= SWING_STEP) {
      const step = Math.min(left, SWING_STEP);
      off.scaleAndAddToRef(-(rate ** 2) * step, going).scaleInPlace(Math.exp((-2 * step) / this.kind.settles));
      going.scaleAndAddToRef(step, off);
      this.meetPlayer(isNear);
    }
    const touch = isNear ? this.touching() : null;
    if (touch) this.player.push(this.outward(touch.normal).scaleInPlace(touch.depth * STOPS_THEM * dt));
    this.swing = Math.hypot(off.length(), going.length() / rate) / ROPE;
    if (this.swing < STILL) {
      this.swing = 0;
      off.set(0, 0);
      going.set(0, 0);
    }
    const aside = Math.asin(off.x / ROPE);
    const forward = -Math.asin(off.y / (ROPE * Math.cos(aside)));
    // Left alone when it's still, as above.
    if (root.rotation.x !== forward || root.rotation.z !== aside) root.rotation.set(forward, root.rotation.y, aside);
    this.sinceCreak += dt;
    if (off.y * before < 0 && this.isMoving && this.sinceCreak > this.kind.seconds * 0.3) {
      this.sinceCreak = 0;
      this.creak(this.center, Math.min(1, this.swing / this.kind.widest));
    }
  }

  /** It gives way to them, as fast as they're going. */
  private meetPlayer(isNear: boolean) {
    const { off, going } = this;
    const touch = isNear ? this.touching() : null;
    if (touch) {
      const { normal, depth } = touch;
      off.subtractInPlace(normal.scale(depth));
      const closing = Vector2.Dot(going.subtract(this.inward(this.player.pace)), normal);
      if (closing > 0) going.subtractInPlace(normal.scale(closing * (1 + KNOCKS_BACK)));
    }
    for (const axis of ["x", "y"] as const) {
      if (Math.abs(off[axis]) <= FURTHEST[axis]) continue;
      off[axis] = Math.sign(off[axis]) * FURTHEST[axis];
      if (going[axis] * off[axis] > 0) going[axis] = 0;
    }
  }

  /** How far into the player its seat is, and which way out is for them. */
  private touching() {
    const from = this.inward(this.player.position.subtract(this.root.position)).subtractInPlace(this.off);
    const nearest = new Vector2(Math.min(SEAT.x, Math.max(-SEAT.x, from.x)), Math.min(SEAT.y, Math.max(-SEAT.y, from.y)));
    const gap = from.subtract(nearest);
    const length = gap.length();
    if (length >= BODY) return null;
    return { normal: length > 0.001 ? gap.scale(1 / length) : new Vector2(0, from.y < 0 ? -1 : 1), depth: BODY - length };
  }

  /** Along the ground, as it's turned, and back. */
  private inward({ x, z }: Vector3) {
    const [sin, cos] = [Math.sin(this.root.rotation.y), Math.cos(this.root.rotation.y)];
    return new Vector2(x * cos - z * sin, x * sin + z * cos);
  }

  private outward({ x, y }: Vector2) {
    const [sin, cos] = [Math.sin(this.root.rotation.y), Math.cos(this.root.rotation.y)];
    return new Vector3(x * cos + y * sin, 0, y * cos - x * sin);
  }
}

/** Something shaped like a person that faces somewhere, and sometimes somewhere else. */
class Scarecrow {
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
    // Its arms stop them as its post does (2026-12-09: they walked through them), and nothing else: not a look, a sound or
    // anything thrown. It turns with it, which the player's bumping allows and nothing else that's solid may.
    const arms = MeshBuilder.CreateBox(BARRIER, { width: 1.7, height: 0.45, depth: 0.2 }, scene);
    arms.parent = this.root;
    arms.position.y = 1.3;
    arms.visibility = 0;
    arms.isPickable = false;
    arms.checkCollisions = true;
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
  /** None in weather windy enough to swing it: drawing its shadows again as it went cost more than it was worth. */
  swing: Rocker | null;
  readonly scarecrow: Scarecrow | null;
  readonly bells: Bells;

  constructor(private world: World) {
    const { scene, house, audio } = world;
    const kit = () => new Kit(scene, house.finishes);
    const [rockerAt, rockerYaw] = isMotel ? [new Vector3(...ROCKER.at), ROCKER.yaw] : isStation ? [new Vector3(...STATION_ROCKER.at), STATION_ROCKER.yaw] : [new Vector3(-8.55, 0, 5.4), 0.15];
    this.rocker = new Rocker(scene, "rocking chair", house.rooms.bedroom, rockerAt, rockerYaw, { seconds: 1.9, settles: 5, widest: 0.13 }, kit(), (k) => {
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

    // The motel and the garage have no tree to hang one from, and nobody to stand in a field.
    if (isMotel || isStation) {
      this.swing = null;
      this.scarecrow = null;
      return;
    }
    // Hung from the bough of the dead tree.
    const [x, , z] = house.grounds.tree;
    const hung = new Vector3(x + 1.375, 2.62, z - 0.66);
    this.swing = new Swing(world.player, scene, "swing", null, hung, 0.42, { seconds: 2.9, settles: 14, widest: SWING_WIDEST }, kit(), (k) => {
      for (const x of [-0.24, 0.24]) k.rod("matte", [x, 0, 0], [x, -ROPE, 0], 0.018, "#4d4636");
      k.box("wood", [-SEAT.x, -ROPE - 0.02, -SEAT.y], [SEAT.x, -ROPE + 0.02, SEAT.y], "#4d4030");
    }, (at, strength) => audio.rock(at, 0.6 * strength), -2.1, () => []);

    const stands = house.grounds.scarecrow;
    this.scarecrow = new Scarecrow(scene, kit(), stands);
    house.addSolid("scarecrow", [stands.x - 0.25, stands.y, stands.z - 0.25], [stands.x + 0.25, 1.2, stands.z + 0.25]); // short of its head, or it could never be seen
  }

  get meshes() {
    return [...this.rocker.meshes, ...(this.swing?.meshes ?? []), ...this.bells.meshes];
  }

  /** What's only outdoors. */
  get yard() {
    return [...(this.swing?.meshes ?? []), ...(this.scarecrow?.root.getChildMeshes() ?? [])];
  }

  /** Gone, if the wind there'll be at its strongest would set it going. Before anything else has been given its meshes. */
  takeDownSwingIn(strongestWind: number) {
    if (WIND_PUSH * strongestWind ** 2 * SWING_WIDEST < STILL) return;
    this.swing?.root.dispose();
    this.swing = null;
  }

  update(dt: number) {
    const { wind } = this.world.weather;
    // The wind has the swing, as does whoever walks into it. Nothing but the ghost has the chair.
    this.swing?.push(WIND_PUSH * wind * wind);
    this.rocker.update(dt);
    this.swing?.update(dt);
    this.bells.update(dt);
    for (const room of this.world.rooms) {
      room.updateGlow(dt);
      room.updateSway(dt);
    }
  }
}
