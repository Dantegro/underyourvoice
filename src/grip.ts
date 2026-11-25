import { Color3, Mesh, StandardMaterial, TransformNode, Vector2, Vector3, VertexBuffer, VertexData, type Scene, type UniversalCamera } from "./babylon";
import type { Handset } from "./handset";
import { blend, limb, lumps, sculpt, type Field } from "./sculpt";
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
const THINNER = 0.74;
const LENGTHENS = 2.6;
const DRAINED = Color3.FromHexString("#6f8784");

type Shade = [number, number, number];
/** Under a light that would burn out anything paler. */
const SKIN: Shade = [0.25, 0.158, 0.1];
const WOOL: Shade = [0.18, 0.066, 0.048];
const CLOTH: Shade = [0.05, 0.06, 0.092];

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const share = (n: number) => Math.max(0, Math.min(1, n));
/** Each finger, short and round: where its knuckle is, how long and how thick, and how far it's splayed. From the one by the thumb. */
const FINGERS: [number, number, number, number][] = [
  [-0.0095, 0.9, 0.0112, -0.005],
  [0.0075, 1, 0.0115, -0.001],
  [0.0245, 0.93, 0.0111, 0.0025],
  [0.0395, 0.74, 0.0099, 0.0075],
];
const KNUCKLES = v(0, 0.06, 0.002);
const WRIST = v(0.019, 0.046, -0.044);
/** A finger around the sleeve, from its knuckle, and how thick it is at each. */
const CURL = [v(0, 0, 0), v(0, 0.003, 0.016), v(0, -0.005, 0.032), v(0, -0.022, 0.042)];
const TAPERS = [1, 0.98, 0.96, 0.84];
/** It has come from the side, and a little behind. */
const FROM = -1.25;
/** The player's arm, bent, and how thick it is at each. */
const ARM: [Vector3, number][] = [
  [v(0.26, -0.28, -0.22), 0.068],
  [v(0.17, -0.145, -0.135), 0.065],
  [v(0.1, -0.062, -0.07), 0.062],
  [v(0.015, -0.008, 0), 0.056],
  [v(-0.06, -0.024, 0.062), 0.056],
  [v(-0.13, -0.08, 0.13), 0.054],
  [v(-0.21, -0.17, 0.2), 0.052],
];
/** A jumper too big for them, over the heel of the hand. */
const CUFF = [v(0.019, 0.0475, -0.0445), v(0.0235, 0.036, -0.066), v(0.029, 0.004, -0.098), v(0.041, -0.1, -0.165)];

/** Somebody's hand, on the player's sleeve: as much as they ever see of who's behind them. */
export class Grip {
  /** How much of the picture the lens leaves at the middle of the sides and the top. */
  visible = new Vector2(1, 1);
  private readonly root: TransformNode;
  private readonly hand: TransformNode;
  private readonly flesh: Mesh;
  private readonly skin: StandardMaterial;
  /** The hand as it's made, and which finger each point of it is on, and how much so. */
  private readonly shape: Float32Array;
  private readonly reach: { finger: number; out: number }[];
  private raised = 0;
  private pull = 0;
  private nextPull = 4;
  private closed = 0;
  private time = 0;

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
    const material = (name: string) => {
      const mat = new StandardMaterial(name, scene);
      mat.specularColor = Color3.Black();
      return mat;
    };
    this.skin = material("grip-skin");
    const cloth = material("grip-cloth");

    const sleeve = sculpt(scene, "grip-sleeve", sleeveField(), v(-0.28, -0.25, -0.3), v(0.34, 0.07, 0.27), 0.0115, (p) => tinted(CLOTH, 0.82 + 0.16 * lumps(p, 0.02) - 0.5 * creases(p) / DEEP));
    const cuff = sculpt(scene, "grip-cuff", cuffField(), v(-0.03, -0.1, -0.2), v(0.09, 0.09, -0.02), 0.0046, (p) => tinted(WOOL, 0.8 + 0.35 * rib(p) + 0.12 * lumps(p, 0.012)));
    const { field, fingers } = handField();
    this.flesh = sculpt(scene, "grip-skin", field, v(-0.055, 0.005, -0.085), v(0.07, 0.095, 0.065), 0.0033, (p) => skinAt(p, fingers));
    this.shape = new Float32Array(this.flesh.getVerticesData(VertexBuffer.PositionKind)!);
    this.reach = Array.from({ length: this.shape.length / 3 }, (_, i) => {
      const p = Vector3.FromArray(this.shape, i * 3);
      const distances = fingers.map((f) => f(p));
      const t = share((p.z - KNUCKLES.z) / 0.014);
      // The thumb stays as it is.
      const isThumb = p.x < -0.0245 && p.z < 0.024;
      return { finger: distances.indexOf(Math.min(...distances)), out: isThumb ? 0 : t * t * (3 - 2 * t) };
    });

    sleeve.parent = this.root;
    cuff.parent = this.flesh.parent = this.hand;
    sleeve.material = cuff.material = cloth;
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

  update(dt: number, { child, ghost }: { child: World["child"]; ghost: { hand: { isGripping: boolean } | null } }, isShown: boolean) {
    const isLiving = child?.isFollowing ?? false;
    const isHeld = isShown && (isLiving || ghost.hand !== null);
    this.time += dt;
    this.raised += ((isHeld ? 1 : 0) - this.raised) * (1 - Math.exp(-(isHeld ? RISES : FALLS) * dt));
    this.root.setEnabled(this.raised > 0.01);
    if (this.raised <= 0.01) {
      this.close(0);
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
    if (ghost.hand?.isGripping) this.close(Math.min(1, this.closed + dt / LENGTHENS));
    else if (isLiving) this.close(0);

    const halfHeight = Math.tan(this.camera.fov / 2) * DISTANCE;
    const halfWidth = halfHeight * this.visible.x * this.scene.getEngine().getAspectRatio(this.camera);
    const shake = isLiving ? SHAKES : 0;
    const t = this.time;
    this.root.position.set(halfWidth * ACROSS + 0.4 * PULLS * this.pull, -halfHeight * this.visible.y + HEIGHT - DROP * (1 - this.raised) - PULLS * this.pull, DISTANCE - PULLS * this.pull);
    this.hand.position.set(shake * (Math.sin(t * 31) + Math.sin(t * 19.3)), 0.6 * shake * Math.sin(t * 26.7), 0);
  }

  private close(to: number) {
    if (to === this.closed) return;
    this.closed = to;
    const positions = this.shape.slice();
    for (const [i, { finger, out }] of this.reach.entries()) {
      if (out === 0) continue;
      // One after another.
      const own = out * share(to * 1.6 - finger * 0.2);
      const [x] = FINGERS[finger];
      const n = i * 3;
      positions[n] = x + (positions[n] - x) * (1 - (1 - THINNER) * own) + 0.006 * own * (finger - 1.5);
      positions[n + 1] += 0.2 * own * (positions[n + 1] - KNUCKLES.y);
      positions[n + 2] = KNUCKLES.z + (positions[n + 2] - KNUCKLES.z) * (1 + (LONGER - 1) * own);
    }
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, this.flesh.getIndices()!, normals);
    this.flesh.updateVerticesData(VertexBuffer.PositionKind, positions);
    this.flesh.updateVerticesData(VertexBuffer.NormalKind, normals);
    Color3.LerpToRef(Color3.White(), DRAINED, to, this.skin.diffuseColor);
  }
}

const tinted = ([r, g, b]: Shade, by: number): Shade => [r * by, g * by, b * by];

/** A child's: round, short-fingered and all of a piece, with nothing straight about it. */
function handField() {
  const knuckle = (i: number) => KNUCKLES.y - 0.0012 * Math.abs(i - 1.4);
  const fingers = FINGERS.map(([x, length, thick, splay], i): Field => limb(CURL.map((p, n) => [v(x + (splay * n) / 3, knuckle(i) + p.y * length, KNUCKLES.z + p.z * length), thick * TAPERS[n]])));
  const palm = FINGERS.map(([x, , thick], i) => limb([[WRIST, 0.0155], [v(x * 0.9 + 0.002, 0.056, -0.022), 0.0165], [v(x, knuckle(i), KNUCKLES.z), thick * 1.12]]));
  const thumb = limb([[v(0.006, 0.05, -0.038), 0.0145], [v(-0.02, 0.0535, -0.03), 0.0122], [v(-0.035, 0.0535, -0.012), 0.0106], [v(-0.0385, 0.0465, 0.009), 0.0092]]);
  const wrist = limb([[WRIST, 0.016], [v(0.026, 0.018, -0.09), 0.018]]);
  const whole = blend([blend(fingers, 0.0035), blend([...palm, wrist, thumb], 0.014)], 0.009);
  return { fingers, field: (p: Vector3) => whole(p) + 0.0007 * lumps(p, 0.011) };
}

/** Pink where it's cold and where it's gripping, grubby in between. */
function skinAt(p: Vector3, fingers: Field[]): Shade {
  const [nearest, next] = fingers.map((f) => f(p)).sort((a, b) => a - b);
  const past = p.z - KNUCKLES.z;
  // Darker down between them.
  const between = 1 - 0.42 * share(past / 0.02) * Math.max(0, 1 - next / 0.0075);
  const grubby = 1 - 0.22 * Math.max(0, lumps(p.scale(1.4), 0.013) - 0.25);
  const shade = between * grubby * (0.94 + 0.09 * lumps(p, 0.016));
  const knuckle = nearest < 0.006 ? Math.exp(-((past / 0.008) ** 2)) : 0;
  const pink = 0.2 * share((p.z - 0.03) / 0.014) + 0.14 * knuckle;
  return [SKIN[0] * shade * (1 + pink), SKIN[1] * shade * (1 - 0.25 * pink), SKIN[2] * shade * (1 - 0.1 * pink)];
}

/** Creased toward where it's held. */
function sleeveField(): Field {
  const arm = limb(ARM);
  return (p) => arm(p) + creases(p) + 0.0022 * lumps(p, 0.035);
}

const DEEP = 0.0062;
function creases(p: Vector3) {
  const held = Math.exp(-((p.x - 0.005) ** 2 + (p.z - 0.005) ** 2) / 0.009);
  return Math.sin(p.x * 88 + p.z * 58 + 3 * lumps(p, 0.05)) * (0.0022 + (DEEP - 0.0022) * held);
}

function cuffField(): Field {
  const inside = limb([[CUFF[0], 0.0245], [CUFF[1], 0.0275], [CUFF[2], 0.029], [CUFF[3], 0.037]]);
  return (p) => inside(p) - 0.0015 * rib(p) + 0.0012 * lumps(p, 0.02);
}

const ALONG = CUFF[2].subtract(CUFF[0]).normalize();
const SIDE = Vector3.Cross(ALONG, Vector3.Up()).normalize();
const OVER = Vector3.Cross(SIDE, ALONG);

/** Knitted lengthways, -1 to 1. */
function rib(p: Vector3) {
  const from = p.subtract(CUFF[0]);
  return Math.sin(Math.atan2(Vector3.Dot(from, SIDE), Vector3.Dot(from, OVER)) * 17 + 0.5 * lumps(p, 0.02));
}
