import { Color3, Mesh, StandardMaterial, TransformNode, Vector2, Vector3, VertexBuffer, VertexData, type Scene, type UniversalCamera } from "./babylon";
import { drawTexture } from "./drawn";
import type { Handset } from "./handset";
import { bone, drawWeave, shaded, smooth, sweep, type Along } from "./limb";
import { blend, lumps, sculpt, type Field } from "./sculpt";
import type { World } from "./world";

const DISTANCE = 0.5;
/** Where the player's sleeve comes up into the picture, as a share of the way to the right edge, and how far above the bottom. */
const ACROSS = 0.6;
const HEIGHT = 0.02;
const DROP = 0.3;
const RISES = 4.5;
const FALLS = 11;
/** How a frightened child's hand shakes, and pulls now and then, in metres. What isn't one keeps perfectly still. */
const SHAKES = 0.0011;
const PULLS = 0.012;
const PULLS_EVERY = [3.5, 9];
const PULL_FADES = 4;
/** How much longer its fingers get once it has been found out, in how many seconds, and what becomes of their colour. */
const LONGER = 2.05;
const THINNER = 0.62;
const LENGTHENS = 2.6;
const DRAINED = Color3.FromHexString("#8aa5a3");
/**
 * The same hand in the front of their jacket, while a child listens for their heart (2026-12-08): from in front and below, at
 * the bottom of the picture, its knuckles against them. How far in front, how far above the bottom edge, how it's turned, and
 * how far it's pushed out by each beat of a heart it's pressed to.
 */
const CHEST = { distance: 0.36, height: 0.075, across: -0.04, turn: Math.PI - 0.28, tilt: -0.5, beats: 0.0035 };

type Shade = [number, number, number];
/** Under a light that would burn out anything paler: cold, and grey with it. */
const SKIN: Shade = [0.285, 0.25, 0.24];
const WOOL = "#1d0f0d";
const CLOTH = "#12151c";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const share = (n: number) => Math.max(0, Math.min(1, n));
/** Each finger: where its knuckle is, how long and how thick, and how far it's splayed. From the one by the thumb. */
const FINGERS: [number, number, number, number][] = [
  [-0.0125, 0.93, 0.0078, -0.005],
  [0.003, 1, 0.0079, -0.0015],
  [0.018, 0.94, 0.0075, 0.0025],
  [0.0312, 0.76, 0.0067, 0.008],
];
const KNUCKLES = v(0, 0.06, 0.002);
const WRIST = [0.019, 0.046, -0.044];
/** A finger around the sleeve, from its knuckle, and how thick it is at each: at its joints, and between them. */
const CURL = [v(0, 0, 0), v(0, 0.0035, 0.009), v(0, 0.003, 0.0185), v(0, -0.001, 0.0275), v(0, -0.0075, 0.0355), v(0, -0.0155, 0.0405), v(0, -0.0225, 0.0435)];
const TAPERS = [1.12, 0.93, 1.02, 0.88, 0.93, 0.86, 0.7];
/** How far along they bend, where they stay as thick as they were. */
const JOINTS = [0.0185, 0.0365];
const THUMB: Along[] = [[0.008, 0.05, -0.034, 0.0125], [-0.013, 0.0525, -0.027, 0.0108], [-0.0275, 0.0525, -0.0125, 0.0086], [-0.0325, 0.0485, 0.003, 0.0082], [-0.0315, 0.0425, 0.0135, 0.0064]];
/** How high it lies on the sleeve, and how much larger than life it is. */
const LIES = 0.048;
const LARGER = 1.15;
/** It has come from the side, and a little behind. */
const FROM = -1.12;
/** The player's arm, bent, and how thick it is at each. */
const ARM: Along[] = [
  [0.26, -0.28, -0.22, 0.068],
  [0.17, -0.145, -0.135, 0.065],
  [0.1, -0.062, -0.07, 0.062],
  [0.015, -0.008, 0, 0.056],
  [-0.06, -0.024, 0.062, 0.056],
  [-0.13, -0.08, 0.13, 0.054],
  [-0.26, -0.235, 0.235, 0.05],
];
/** A jumper too big for them, over the heel of the hand, turned in at its end. How thick it is at each. */
const CUFF: Along[] = [
  [0.0215, 0.04, -0.056, 0.0185],
  [0.0185, 0.047, -0.0455, 0.0205],
  [0.018, 0.0475, -0.043, 0.0228],
  [0.0195, 0.0465, -0.046, 0.0243],
  [0.0235, 0.038, -0.066, 0.0262],
  [0.029, 0.004, -0.098, 0.028],
  [0.041, -0.1, -0.165, 0.037],
];

/** Somebody's hand, on the player's sleeve: as much as they ever see of who's behind them. */
export class Grip {
  /** How much of the picture the lens leaves at the middle of the sides and the top. */
  visible = new Vector2(1, 1);
  private readonly root: TransformNode;
  private readonly hand: TransformNode;
  private readonly flesh: Mesh;
  private readonly skin: StandardMaterial;
  /** The hand as it's made, and which finger each point of it is on, what's under it in the middle of that, and how much so. */
  private readonly shape: Float32Array;
  private readonly reach: { finger: number; inside: Vector3; out: number }[];
  private raised = 0;
  private pull = 0;
  private nextPull = 4;
  private closed = 0;
  /** How far it's closing, ahead of what the mesh has been reshaped to. */
  private closing = 0;
  private time = 0;
  /** Where it has hold of them: it lets go and comes back to change. */
  private pose: "sleeve" | "chest" = "sleeve";
  private readonly sleeve: Mesh;

  constructor(
    private scene: Scene,
    private camera: UniversalCamera,
    handset: Handset,
  ) {
    this.root = new TransformNode("grip", scene);
    this.root.parent = camera;
    this.hand = new TransformNode("grip-hand", scene);
    this.hand.parent = this.root;
    this.hand.rotation.y = FROM;
    this.hand.scaling.setAll(LARGER);
    const material = (name: string, color: string, sheen: number) => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.specularColor = new Color3(sheen, sheen, sheen);
      mat.specularPower = 16;
      return mat;
    };
    const cloth = material("grip-cloth", CLOTH, 0.02);
    const wool = material("grip-wool", WOOL, 0);
    cloth.bumpTexture = wool.bumpTexture = drawTexture(scene, "grip-weave", 128, 128, drawWeave);
    // Clammy.
    this.skin = material("grip-skin", "#ffffff", 0.03);

    const { field, fingers } = handField();
    const arm = bone(ARM);
    const inCuff = bone(CUFF.slice(3));
    const sleeve = sweep(scene, "grip-sleeve", doubled(smooth(ARM, 9)), v(0, 1, 0), { around: 40, density: 30, swell: creases, tint: (along, a) => 1 + 5 * Math.max(-0.12, Math.min(0.06, creases(along, a))) });
    shaded(sleeve, (p) => field(fromHand(p)), 0.02, 0.75);
    const cuff = sweep(scene, "grip-cuff", doubled(smooth(CUFF, 5)), v(1, 0, 0), { around: 68, density: 40, swell: (along, a) => 0.03 * share(along * 5) * rib(a) + 0.03 * Math.sin(a * 2 + along * 9) * along, tint: (along, a) => 0.85 + 0.3 * share(along * 5) * rib(a) });
    this.flesh = sculpt(scene, "grip-skin", field, v(-0.047, 0.016, -0.078), v(0.054, 0.083, 0.062), 0.0024, (p) => skinAt(p, fingers));
    shaded(this.flesh, (p) => Math.min(field(p), arm(toArm(p)), inCuff(p) + 0.006), 0.009, 0.85);
    this.shape = new Float32Array(this.flesh.getVerticesData(VertexBuffer.PositionKind)!);
    const bones = FINGERS.map((_, i) => bonesOf(i));
    this.reach = Array.from({ length: this.shape.length / 3 }, (_, i) => {
      const p = Vector3.FromArray(this.shape, i * 3);
      const distances = fingers.map((f) => f(p));
      const finger = distances.indexOf(Math.min(...distances));
      const t = share((p.z - KNUCKLES.z) / 0.014);
      // The thumb stays as it is.
      const isThumb = p.x < -0.0225 && p.z < 0.024;
      return { finger, inside: nearestOn(bones[finger], p), out: isThumb ? 0 : t * t * (3 - 2 * t) };
    });

    this.sleeve = sleeve;
    sleeve.parent = this.root;
    cuff.parent = this.flesh.parent = this.hand;
    sleeve.material = cloth;
    cuff.material = wool;
    this.flesh.material = this.skin;
    const meshes = [sleeve, cuff, this.flesh];
    for (const mesh of meshes) {
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      // Drawn after the house, so it never pokes into walls.
      mesh.renderingGroupId = 1;
    }
    handset.lightToo(meshes);
    // Drawn out of view until it's first wanted, or its shaders would hold up the game as they compile.
    this.root.position.y = -20;
  }

  /** `beat` is the seconds since their heart last beat, for a hand that's against it. */
  update(dt: number, { child, ghost }: { child: World["child"]; ghost: { hand: { isGripping: boolean } | null } }, isShown: boolean, beat = 0) {
    const isFeeling = ghost.hand === null && (child?.isFeeling ?? false);
    const isLiving = isFeeling || (child?.isFollowing ?? false);
    const pose = isFeeling ? "chest" : "sleeve";
    if (pose !== this.pose && this.raised <= 0.01) {
      this.pose = pose;
      // Their own arm isn't what it has hold of there.
      this.sleeve.setEnabled(pose === "sleeve");
      this.hand.rotation.set(pose === "chest" ? CHEST.tilt : 0, pose === "chest" ? CHEST.turn : FROM, 0);
    }
    const isHeld = isShown && pose === this.pose && (isLiving || ghost.hand !== null);
    this.time += dt;
    this.raised += ((isHeld ? 1 : 0) - this.raised) * (1 - Math.exp(-(isHeld ? RISES : FALLS) * dt));
    this.root.setEnabled(this.raised > 0.01);
    if (this.raised <= 0.01) {
      this.close((this.closing = 0));
      return;
    }
    if (isLiving) {
      this.nextPull -= dt;
      if (this.nextPull <= 0) {
        this.nextPull = PULLS_EVERY[0] + Math.random() * (PULLS_EVERY[1] - PULLS_EVERY[0]);
        this.pull = 1;
      }
    }
    this.pull *= Math.exp(-PULL_FADES * dt);
    if (ghost.hand?.isGripping) {
      // Reshaping the hand is a whole mesh's normals, so only in steps that show.
      this.closing = Math.min(1, this.closing + dt / LENGTHENS);
      if (this.closing - this.closed >= 0.02 || this.closing === 1) this.close(this.closing);
    } else if (isLiving) this.close((this.closing = 0));

    const halfHeight = Math.tan(this.camera.fov / 2) * DISTANCE;
    const halfWidth = halfHeight * this.visible.x * this.scene.getEngine().getAspectRatio(this.camera);
    const shake = isLiving ? SHAKES : 0;
    const t = this.time;
    if (this.pose === "chest") {
      // Pushed out as it lands, and let back.
      const thump = CHEST.beats * Math.exp(-beat * 9);
      const low = Math.tan(this.camera.fov / 2) * CHEST.distance * this.visible.y;
      this.root.position.set(CHEST.across, -low + CHEST.height - DROP * (1 - this.raised) + 0.4 * thump, CHEST.distance + thump);
    } else this.root.position.set(halfWidth * ACROSS + 0.4 * PULLS * this.pull, -halfHeight * this.visible.y + HEIGHT - DROP * (1 - this.raised) - PULLS * this.pull, DISTANCE - PULLS * this.pull);
    this.hand.position.set(shake * (Math.sin(t * 31) + Math.sin(t * 19.3)), 0.6 * shake * Math.sin(t * 26.7) - (LARGER - 1) * LIES, 0);
  }

  private close(to: number) {
    if (to === this.closed) return;
    this.closed = to;
    const positions = this.shape.slice();
    for (const [i, { finger, inside, out }] of this.reach.entries()) {
      if (out === 0) continue;
      // One after another.
      const own = out * share(to * 1.6 - finger * 0.2);
      const past = inside.z - KNUCKLES.z;
      // Down to the bone, between its joints.
      const atJoint = JOINTS.reduce((sum, at) => sum + Math.exp(-(((past - at * FINGERS[finger][1]) / 0.004) ** 2)), 0);
      const thin = 1 - (1 - THINNER) * own * (1 - 0.8 * share(atJoint));
      const n = i * 3;
      positions[n] = inside.x + (positions[n] - inside.x) * thin + 0.006 * own * (finger - 1.5);
      positions[n + 1] = inside.y + (positions[n + 1] - inside.y) * thin + 0.5 * own * (inside.y - KNUCKLES.y);
      positions[n + 2] = inside.z + (positions[n + 2] - inside.z) * thin + (LONGER - 1) * own * past;
    }
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, this.flesh.getIndices()!, normals);
    this.flesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    this.flesh.updateVerticesData(VertexBuffer.NormalKind, normals);
    Color3.LerpToRef(Color3.White(), DRAINED, to, this.skin.diffuseColor);
  }
}

/** As wide as deep. */
const doubled = (points: Along[]): Along[] => points.map(([x, y, z, r]) => [x, y, z, r, r]);
/** Where something of the hand's is on the arm, and the other way round. */
const toArm = ({ x, y, z }: Vector3) => v(LARGER * (x * Math.cos(FROM) + z * Math.sin(FROM)), LIES + LARGER * (y - LIES), LARGER * (z * Math.cos(FROM) - x * Math.sin(FROM)));
const fromHand = ({ x, y, z }: Vector3) => v((x * Math.cos(FROM) - z * Math.sin(FROM)) / LARGER, LIES + (y - LIES) / LARGER, (z * Math.cos(FROM) + x * Math.sin(FROM)) / LARGER);

/** A finger's middle, from its knuckle. */
function bonesOf(i: number) {
  const [x, length, , splay] = FINGERS[i];
  const knuckle = KNUCKLES.y - 0.0012 * Math.abs(i - 1.4);
  return CURL.map((p, n) => v(x + (splay * n) / (CURL.length - 1), knuckle + p.y * length, KNUCKLES.z + p.z * length));
}

function nearestOn(points: Vector3[], p: Vector3) {
  let best = points[0];
  for (let i = 0; i + 1 < points.length; i++) {
    const along = points[i + 1].subtract(points[i]);
    const on = points[i].add(along.scale(share(Vector3.Dot(p.subtract(points[i]), along) / along.lengthSquared())));
    if (Vector3.DistanceSquared(on, p) < Vector3.DistanceSquared(best, p)) best = on;
  }
  return best;
}

/** A child's: small, thin-fingered and all of a piece, with nothing straight about it. */
function handField() {
  const bones = FINGERS.map((_, i) => bonesOf(i));
  const fingers = FINGERS.map(([, , thick], i) => bone(bones[i].map((p, n) => [...p.asArray(), thick * TAPERS[n]])));
  const palm = FINGERS.map(([x, , thick], i) => bone([[...WRIST, 0.0125], [x * 0.85 + 0.003, 0.0545, -0.021, 0.0108], [...bones[i][0].subtractFromFloats(0, 0.001, 0.002).asArray(), thick * 1.12]]));
  const thumb = bone(smooth(THUMB, 2));
  const wrist = bone([[...WRIST, 0.0135], [0.026, 0.018, -0.09, 0.0145]]);
  const whole = blend([blend(fingers, 0.0022), blend([...palm, wrist, thumb], 0.008)], 0.007);
  return { fingers, field: (p: Vector3) => whole(p) + 0.0004 * lumps(p, 0.009) };
}

/** Where each nail is, on the back of its last joint, and which way it points. */
const NAILS = FINGERS.map(([x, length, , splay]) => {
  const [a, b] = [CURL[5], CURL[6]];
  const on = b.subtract(a).normalize();
  return { at: v(x + splay, KNUCKLES.y + (a.y * 0.35 + b.y * 0.65) * length, KNUCKLES.z + (a.z * 0.35 + b.z * 0.65) * length).add(v(0, 0.0062 * on.z, -0.0062 * on.y)), on };
});

/** Raw at the knuckles and the fingertips, blue where the veins are, and dirty under the nails. */
function skinAt(p: Vector3, fingers: Field[]): Shade {
  const nearest = Math.min(...fingers.map((f) => f(p)));
  const past = p.z - KNUCKLES.z;
  const grubby = 1 - 0.3 * Math.max(0, lumps(p.scale(1.4), 0.013) - 0.2);
  const shade = grubby * (0.95 + 0.08 * lumps(p, 0.016));
  const raw = (at: number, spread: number) => (nearest < 0.006 ? Math.exp(-(((past - at) / spread) ** 2)) : 0);
  const pink = 0.55 * share((past - 0.033) / 0.012) + 0.4 * raw(0.001, 0.006) + 0.45 * raw(JOINTS[0], 0.005);
  const blue = past < 0 ? 0.3 * share(1 - Math.abs(Math.sin(p.x * 210 + 14 * p.z + 1.1 * lumps(p, 0.02))) / 0.24) : 0.12;
  let [r, g, b] = [SKIN[0] * (1 + 0.12 * pink - 0.35 * blue), SKIN[1] * (1 - 0.42 * pink - 0.12 * blue), SKIN[2] * (1 - 0.38 * pink + 0.05 * blue)];
  for (const { at, on } of NAILS) {
    const away = p.subtract(at);
    const along = Vector3.Dot(away, on);
    const aside = away.subtract(on.scale(along)).length();
    const out = Math.hypot(along / 0.0058, aside / 0.0048);
    if (out < 1) [r, g, b] = out < 0.72 ? [0.2, 0.185, 0.19] : along > 0.002 ? [0.05, 0.04, 0.034] : [0.15, 0.105, 0.1];
  }
  return [r * shade, g * shade, b * shade];
}

/** The sleeve is bunched toward where it's held, and hangs in long folds away from there. */
function creases(along: number, a: number) {
  const held = Math.exp(-(((along - 0.51) / 0.11) ** 2));
  const bunched = Math.sin(along * 95 + 2.4 * Math.sin(a * 2 + 0.7) + 1.4 * Math.sin(a * 3)) * 0.075 * held;
  const hung = 0.05 * Math.sin(along * 24 + 2.1 * Math.sin(a + 0.5)) + 0.024 * Math.sin(a * 4 + along * 13) + 0.014 * Math.sin(a * 7 - along * 31);
  return bunched + hung - 0.02 * held;
}

/** Knitted lengthways, -1 to 1. */
const rib = (a: number) => Math.sin(a * 17);
