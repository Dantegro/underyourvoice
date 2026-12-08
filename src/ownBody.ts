import { Color3, Matrix, Mesh, Quaternion, StandardMaterial, TransformNode, Vector3, type Scene } from "./babylon";
import { drawTexture } from "./drawn";
import { lightIn, type Room } from "./house";
import { drawWeave, slab, smooth, sweep, turned, type Along } from "./limb";
import type { Player } from "./player";
import { sharpness } from "./surface";
import type { World } from "./world";

/**
 * The officer's own body, seen looking down (2026-12-08): a uniform shirt with a badge and a name bar, the duty belt with the
 * holster on the right hip, its strap snapped over the grip, trousers and boots. Never drawn (`play.md`, No gun): the holster is there because an officer has one.
 *
 * It isn't animated from clips but posed each frame from where the eyes are: the head is under them, the body hangs from the
 * neck as it leans, and the legs reach the floor, so crouching, kneeling and lying down (`collapse.ts`) are the same body bent.
 * In the world, lit by the room it's in like anything else, and not by the hands' own light (`handset.ts`).
 */

/** Metres: from the hip joint to the knee, the knee to the ankle, the ankle to the sole, and the hips apart. */
const THIGH = 0.44;
const SHIN = 0.45;
const ANKLE = 0.085;
const HIPS = 0.095;
/** From the hip joints to the base of the neck, and from there to the eyes, forward and up as the head is held. */
const SPINE = 0.56;
const HEAD_UP = 0.15;
const HEAD_FORWARD = 0.085;
/** Lying on the back, propped on the elbows, chin down to look down the body: the hips this far off the floor. */
const HIPS_LYING = 0.11;
const LYING_HEAD = new Vector3(0, 0.1, 0.13);
/** How far the body turns before the feet have to follow the head, and how fast they come round. */
const TURNS_FREELY = 0.55;
const FOLLOWS = 5;
/** The most the head turns from the body, radians. */
const CANT_TWIST = 1.2;
/** Walking: radians each leg swings either way, and how much more the knee bends behind. */
const STEP_SWING = 0.32;
const STEP_KNEE = 0.55;
const NAVY = "#23304a";
const TROUSERS = "#263048";
const LEATHER = "#1a1714";
const POLYMER = "#1a1a1b";

type Pose = {
  /** The torso's lean forward, radians; less than nought is leaning back. */
  lean: number;
  /** 0 standing, 1 kneeling, and 1 lying. */
  kneel: number;
  lie: number;
};

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class OwnBody {
  readonly meshes: Mesh[] = [];
  readonly root: TransformNode;
  private readonly torso: TransformNode;
  private readonly thighs: TransformNode[] = [];
  private readonly shins: TransformNode[] = [];
  private readonly feet: TransformNode[] = [];
  /** Which way the body faces, apart from the head. */
  private yaw = 0;
  private lean = 0.04;
  private room: Room | null | undefined = undefined;
  private breath = 0;

  constructor(
    private world: World,
    private player: Player,
  ) {
    const { scene } = world;
    this.root = new TransformNode("own-body", scene);
    const weave = drawTexture(scene, "uniform-weave", 128, 128, drawWeave);
    const cloth = material(scene, "uniform", NAVY, 0.035, 0.85);
    cloth.bumpTexture = weave;
    const trousers = material(scene, "uniform-trousers", TROUSERS, 0.035, 0.85);
    trousers.bumpTexture = weave;
    const leather = material(scene, "uniform-leather", LEATHER, 0.045, 0.5);
    const polymer = material(scene, "uniform-polymer", POLYMER, 0.04, 0.6);
    const brass = material(scene, "uniform-brass", "#1c160b", 0, 0.38);
    brass.specularColor = Color3.FromHexString("#8a7340");
    const steel = material(scene, "uniform-steel", "#121314", 0, 0.42);
    steel.specularColor = new Color3(0.32, 0.32, 0.33);

    const node = (name: string, parent: TransformNode | null = null) => {
      const n = new TransformNode(name, scene);
      n.parent = parent ?? this.root;
      n.rotationQuaternion = Quaternion.Identity();
      return n;
    };
    const dress = (parent: TransformNode, group: [Mesh, StandardMaterial][]) => {
      const byMat = new Map<StandardMaterial, Mesh[]>();
      for (const [mesh, mat] of group) byMat.set(mat, [...(byMat.get(mat) ?? []), mesh]);
      for (const [mat, list] of byMat) {
        const mesh = list.length > 1 ? Mesh.MergeMeshes(list, true)! : list[0];
        mesh.name = "own-body";
        mesh.material = mat;
        mesh.parent = parent;
        mesh.isPickable = false;
        mesh.receiveShadows = true;
        // Its bounds don't follow its bending, and it's always where they are.
        mesh.alwaysSelectAsActiveMesh = true;
        this.meshes.push(mesh);
      }
    };
    const tube = (name: string, rings: Along[], reference = v(1, 0, 0), more: Parameters<typeof sweep>[4] = {}) => sweep(scene, name, rings, reference, more);
    const block = (name: string, size: [number, number, number], at: [number, number, number], corner: number, rotate?: [number, number, number]) => {
      const mesh = slab(scene, name, { size, corner, edge: Math.min(corner, 0.006), worn: 0.25 });
      mesh.position.set(...at);
      if (rotate) mesh.rotation.set(...rotate);
      mesh.bakeCurrentTransformIntoVertices();
      return mesh;
    };

    // ---- The torso, from the hip joints up, facing +z ----
    this.torso = node("own-torso");
    const folds = (along: number, a: number) => 0.012 * Math.sin(a * 5 + along * 7) + 0.008 * Math.sin(a * 9 - along * 13);
    // Each ring: up from the hips, half across, half front to back, and how far forward.
    const trunk = (rings: [number, number, number, number][]): Along[] => rings.map(([y, w, d, z]) => [0, y, z, w, d]);
    const shirt = tube("own-shirt", smooth(trunk([[-0.07, 0.168, 0.116, 0], [0.0, 0.17, 0.118, 0.004], [0.08, 0.164, 0.119, 0.01], [0.17, 0.162, 0.122, 0.016], [0.27, 0.17, 0.124, 0.014], [0.36, 0.184, 0.124, 0.008], [0.44, 0.197, 0.118, -0.004], [0.5, 0.198, 0.104, -0.014], [0.54, 0.15, 0.08, -0.012], [0.57, 0.075, 0.062, -0.004]]), 4), v(1, 0, 0), { around: 32, density: 22, round: 3, swell: folds });
    const front = (y: number) => 0.124 + 0.005 * Math.sin(y * 6);
    const pieces: [Mesh, StandardMaterial][] = [[shirt, cloth]];
    // Pockets with their flaps, the badge over the left one and the name bar over the right, and the buttons down the front.
    for (const side of [-1, 1]) {
      pieces.push([block("own-pocket", [0.11, 0.12, 0.012], [side * 0.085, 0.34, front(0.34) + 0.002], 0.008), cloth]);
      pieces.push([block("own-flap", [0.115, 0.04, 0.014], [side * 0.085, 0.405, front(0.4) + 0.006], 0.006, [-0.15, 0, 0]), cloth]);
    }
    pieces.push([block("own-badge", [0.055, 0.065, 0.008], [-0.088, 0.462, front(0.46) + 0.006], 0.012, [-0.2, 0, 0]), brass]);
    pieces.push([block("own-name", [0.07, 0.016, 0.006], [0.088, 0.44, front(0.44) + 0.008], 0.002, [-0.15, 0, 0]), brass]);
    for (const y of [0.06, 0.15, 0.24, 0.33, 0.42]) {
      const button = turned(scene, "own-button", [[0, 0.0065], [0.002, 0.006], [0.003, 0.0035], [0.0032, 0]], [0, 0, 0], { around: 10 });
      button.rotation.x = -Math.PI / 2;
      button.position.set(0.004, y, front(y) + 0.004);
      button.bakeCurrentTransformIntoVertices();
      pieces.push([button, polymer]);
    }
    // The radio's microphone, clipped to the left shoulder, and its lead.
    pieces.push([block("own-mic", [0.04, 0.055, 0.025], [-0.13, 0.5, 0.06], 0.008, [-0.4, 0, 0]), polymer]);
    pieces.push([tube("own-lead", smooth([[-0.13, 0.475, 0.06, 0.004, 0.004], [-0.15, 0.4, 0.09, 0.004, 0.004], [-0.17, 0.25, 0.1, 0.004, 0.004], [-0.175, 0.08, 0.06, 0.004, 0.004]], 4), v(1, 0, 0), { around: 6 }), polymer]);
    // The duty belt, its buckle, and what hangs off it: the holster on the right, its strap snapped over the grip, the cuffs and
    // a pair of magazine pouches on the left, and keepers.
    pieces.push([tube("own-belt", trunk([[-0.03, 0.18, 0.127, 0.002], [-0.03, 0.18, 0.127, 0.002], [0.03, 0.181, 0.128, 0.004], [0.03, 0.181, 0.128, 0.004]]), v(1, 0, 0), { around: 32 }), leather]);
    pieces.push([block("own-buckle", [0.06, 0.048, 0.012], [0, 0, 0.132], 0.006), steel]);
    pieces.push([block("own-holster", [0.06, 0.21, 0.12], [0.2, -0.1, 0.035], 0.018, [0.12, 0, 0.06]), leather]);
    pieces.push([block("own-grip", [0.032, 0.1, 0.05], [0.2, 0.035, -0.0], 0.012, [-0.32, 0, 0.06]), polymer]);
    pieces.push([block("own-strap", [0.066, 0.03, 0.08], [0.2, 0.06, 0.02], 0.01, [-0.25, 0, 0.06]), leather]);
    pieces.push([block("own-snap", [0.014, 0.014, 0.008], [0.2, 0.06, 0.063], 0.006), steel]);
    for (const x of [-0.07, -0.13]) pieces.push([block("own-pouch", [0.045, 0.075, 0.04], [x, -0.02, 0.15], 0.01), leather]);
    pieces.push([block("own-cuffs", [0.07, 0.065, 0.05], [-0.17, -0.02, -0.08], 0.012), leather]);
    for (const x of [-0.17, 0.11]) pieces.push([block("own-keeper", [0.025, 0.06, 0.012], [x, 0, x < 0 ? -0.12 : 0.13], 0.004), leather]);
    dress(this.torso, pieces);

    // ---- Legs, each hanging along -y from its joint ----
    for (const side of [-1, 1]) {
      const thigh = node("own-thigh");
      const shin = node("own-shin");
      const foot = node("own-foot");
      const creased = (along: number, a: number) => 0.03 * Math.sin(a * 3 + along * 11) * along + 0.015 * Math.sin(a * 7 + side);
      dress(thigh, [[tube("own-thigh", smooth([[0, 0.04, 0.012, 0.092, 0.098], [0, -0.1, 0.008, 0.086, 0.09], [0, -0.25, 0.004, 0.075, 0.078], [0, -THIGH, 0, 0.062, 0.066]], 3), v(1, 0, 0), { around: 20, density: 22, swell: creased }), trousers]]);
      dress(shin, [[tube("own-shin", smooth([[0, 0.04, 0, 0.062, 0.066], [0, -0.12, -0.004, 0.058, 0.06], [0, -0.3, 0, 0.055, 0.058], [0, -SHIN + 0.08, 0.004, 0.058, 0.06]], 3), v(1, 0, 0), { around: 20, density: 22, swell: (along, a) => 0.04 * Math.sin(a * 4 + along * 9) * along * along }), trousers]]);
      // A boot: the shaft, the foot with its toe rounded and lifted, and the heel, all from the ankle.
      dress(foot, [
        [tube("own-shaft", [[0, 0.07, -0.005, 0.054, 0.058], [0, -0.03, -0.004, 0.05, 0.056]], v(1, 0, 0), { around: 16 }), leather],
        [block("own-boot", [0.098, 0.085, 0.27], [0, -0.04, 0.055], 0.032), leather],
        [block("own-sole", [0.104, 0.022, 0.285], [0, -0.087, 0.055], 0.01), polymer],
      ]);
      this.thighs.push(thigh);
      this.shins.push(shin);
      this.feet.push(foot);
    }

  }

  /** Where it is and how it's bent, from where the eyes are. Before drawing, after the player has moved. */
  update(dt: number) {
    const { player } = this;
    // Only once their legs have gone (2026-12-08): the first they see of their own body is on the way down, which is the point.
    // Standing it showed only looking straight down, and added nothing. Hidden or at a peephole the eyes are elsewhere anyway.
    const shown = player.collapse.isActive && !player.isOut && !player.hiding && !player.peeping;
    if (this.root.isEnabled() !== shown) {
      this.root.setEnabled(shown);
      // Coming into sight where they stand now, not where it was last put.
      if (shown) this.yaw = player.camera.rotation.y;
    }
    if (!shown) return;
    const room = this.world.isIndoors(player.position) ? player.room : null;
    if (room !== this.room) {
      this.room = room;
      for (const mesh of this.meshes) lightIn(room, this.world.rooms, mesh);
    }
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    const { collapse, camera } = player;
    const look = camera.rotation.y;
    // On their back, or sat against a wall: hips on the floor, legs out. Only on the back is the head propped over the body.
    const flat = collapse.kind === "back" ? collapse.share : 0;
    const lying = collapse.kind === "back" || collapse.kind === "wall" ? collapse.share : 0;
    const kneeling = collapse.kind === "knees" ? collapse.share : collapse.kind === "back" && collapse.phase === "rising" ? Math.min(1, collapse.share * 2) * (1 - lying) : 0;

    // The body faces where they're going, and lets the head turn a way before the feet follow.
    if ((collapse.kind === "back" && collapse.phase !== "falling") || collapse.kind === "wall") this.yaw = collapse.heading;
    else {
      const off = Math.atan2(Math.sin(look - this.yaw), Math.cos(look - this.yaw));
      const walking = player.walk.amount;
      const free = walking > 0.2 || collapse.isActive ? 0 : TURNS_FREELY;
      // Put somewhere facing another way, or spun round: the body can't be left facing back, its chest in front of the eyes.
      if (Math.abs(off) > CANT_TWIST) this.yaw = look - Math.sign(off) * CANT_TWIST;
      else if (Math.abs(off) > free) this.yaw += (off - Math.sign(off) * free) * ease(walking > 0.2 ? FOLLOWS * 2 : FOLLOWS);
    }

    const nerves = this.world.heart.nerves;
    const crouched = Math.min(1, player.lowered / 0.62) * (1 - Math.max(lying, kneeling));
    const head = Vector3.Lerp(v(0, HEAD_UP, HEAD_FORWARD + 0.04 * crouched), LYING_HEAD, flat);
    // From the eyes down: the neck under them, the torso hanging from the neck.
    const yaw = this.yaw;
    const forward = v(Math.sin(yaw), 0, Math.cos(yaw));
    const right = v(Math.cos(yaw), 0, -Math.sin(yaw));
    camera.getViewMatrix();
    const eyes = camera.position;
    // The neck is under the head, which turns with the look; lying, it's along the body.
    const facing = look - Math.atan2(Math.sin(look - yaw), Math.cos(look - yaw)) * flat;
    const neck = eyes.subtract(v(Math.sin(facing), 0, Math.cos(facing)).scale(head.z)).subtractInPlace(v(0, head.y, 0));
    const floor = player.floor;
    // Lying, leaning back as far as puts the hips on the floor.
    const lain = -Math.acos(Math.max(-1, Math.min(1, (neck.y - floor - HIPS_LYING) / SPINE)));
    const pose: Pose = {
      lean: mix(mix(0.04 + 0.1 * nerves + 0.05 * player.walk.amount + 0.38 * crouched, 0.22, kneeling), lain, lying),
      kneel: kneeling,
      lie: lying,
    };
    this.lean += (pose.lean - this.lean) * ease(lying > 0 ? 12 : 6);
    this.breath += dt * (1.4 + 1.8 * this.world.heart.intensity);
    const along = forward.scale(Math.sin(this.lean)).addInPlace(v(0, Math.cos(this.lean), 0));
    const hips = neck.subtract(along.scale(SPINE));
    const torsoRotation = Quaternion.RotationYawPitchRoll(yaw, this.lean, 0);
    // Breathing shows as the chest lifting, a little faster frightened.
    const swell = 1 + 0.012 * Math.sin(this.breath);
    place(this.torso, hips, torsoRotation);
    if (this.torso.scaling.z !== swell) this.torso.scaling.z = swell;

    // Legs: from each hip joint to where its foot is put.
    const { step, amount } = player.walk;
    const walk = Math.min(1, amount) * (1 - Math.max(lying, kneeling, crouched * 0.6));
    const hipAxis = Matrix.Identity();
    torsoRotation.toRotationMatrix(hipAxis);
    const bodyRight = Vector3.TransformNormal(v(1, 0, 0), hipAxis);
    for (const [i, side] of [-1, 1].entries()) {
      const joint = hips.add(bodyRight.scale(side * HIPS));
      const swing = STEP_SWING * walk * Math.sin(step + (i ? Math.PI : 0));
      const lift = STEP_KNEE * walk * Math.max(0, Math.sin(step + (i ? Math.PI : 0) + 1.2));
      // Standing: under the hip, a little out, forward or back with the step, lifted on the way through.
      const standing = joint.add(forward.scale(0.03 + Math.sin(swing) * (THIGH + SHIN))).addInPlace(right.scale(side * 0.025));
      standing.y = floor + ANKLE + lift * 0.12;
      // Kneeling: the shins along the floor behind.
      const knelt = joint.add(forward.scale(-0.36)).addInPlace(right.scale(side * 0.04));
      knelt.y = floor + 0.06;
      // Lying: out along the floor, knees up, the heels pushing by turns.
      const push = player.collapse.pushing * Math.max(0, Math.sin(player.collapse.push + (i ? 1.1 : 0)));
      const lain = joint.add(forward.scale(0.8 + 0.08 * push + (i ? 0.06 : 0))).addInPlace(right.scale(side * 0.07));
      lain.y = floor + 0.05;
      const target = Vector3.Lerp(Vector3.Lerp(standing, knelt, pose.kneel), lain, pose.lie);
      // The knee goes forward standing and kneeling, and up, lying.
      const pole = Vector3.Lerp(forward, v(0, 1, 0).addInPlace(forward.scale(0.3)), pose.lie);
      const knee = reach(joint, target, THIGH, SHIN, pole);
      aim(this.thighs[i], joint, knee, pole);
      aim(this.shins[i], knee, target, pole);
      // The foot flat on the floor, toes forward, or up on its heel lying with the leg out.
      const toesUp = pose.lie * (0.6 - 0.5 * push);
      place(this.feet[i], target, Quaternion.RotationYawPitchRoll(yaw, -toesUp - 0.25 * pose.kneel, 0));
    }
  }
}

function material(scene: Scene, name: string, color: string, sheen: number, rough: number) {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.specularColor = new Color3(sheen, sheen, sheen);
  mat.specularPower = sharpness(rough);
  return mat;
}

/** Where the middle joint of a limb goes, reaching from `from` to `to`, bent toward `pole`. */
function reach(from: Vector3, to: Vector3, first: number, second: number, pole: Vector3) {
  const toward = to.subtract(from);
  const distance = Math.min(first + second - 0.001, Math.max(Math.abs(first - second) + 0.001, toward.length()));
  const dir = toward.normalize();
  const cos = (first * first + distance * distance - second * second) / (2 * first * distance);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const side = pole.subtract(dir.scale(Vector3.Dot(pole, dir)));
  if (side.lengthSquared() < 1e-6) side.copyFrom(Math.abs(dir.y) < 0.9 ? v(0, 1, 0) : v(0, 0, 1));
  side.normalize();
  return from.add(dir.scale(first * cos)).addInPlace(side.scale(first * sin));
}

/** Moved and turned only if it has: setting either counts as moving it, the same or not. */
function place(node: TransformNode, at: Vector3, turn: Quaternion) {
  if (!node.position.equals(at)) node.position.copyFrom(at);
  if (!node.rotationQuaternion!.equals(turn)) node.rotationQuaternion!.copyFrom(turn);
}

/** A part made hanging along -y, from `from` toward `to`, its front (+z) toward `pole`. */
function aim(node: TransformNode, from: Vector3, to: Vector3, pole: Vector3) {
  const down = to.subtract(from).normalize();
  const y = down.scale(-1);
  const z = pole.subtract(y.scale(Vector3.Dot(pole, y)));
  if (z.lengthSquared() < 1e-6) z.copyFrom(Math.abs(y.y) < 0.9 ? v(0, 1, 0) : v(0, 0, 1));
  z.normalize();
  const x = Vector3.Cross(y, z);
  place(node, from, Quaternion.RotationQuaternionFromAxis(x, y, z));
}
