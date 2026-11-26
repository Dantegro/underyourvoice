import { Color3, Effect, Mesh, MeshBuilder, Scene, ShaderMaterial, StandardMaterial, TransformNode, Vector2, Vector3, Vector4 } from "./babylon";
import type { Clock } from "./clock";
import { drawTexture } from "./drawn";

/** How high its head is above its feet, standing. */
export const HEAD_HEIGHT = 1.6;
/** The top of its head. */
export const CROWN = 1.815;
/** How far its head hangs in front of its feet. */
export const HEAD_FORWARD = 0.12;
/** Its head is never quite straight. */
export const CROOKED = 0.16;
/** How far its head goes sideways at full crane. */
const CRANE_REACH = 0.3;
const CRANE_FROM = 1.15;
const AROUND = 24;
/** Where its neck turns and bows, from and to, and how far forward it bows from. */
const NECK = [1.38, 1.54];
const NECK_FORWARD = 0.075;
/** Its eyes, in linear light. */
const WHITE = new Color3(0.82, 0.85, 0.8);
const RED = new Color3(0.75, 0.035, 0.02);
/** Where they are up its head, how far each is from the middle, and how big, in metres. */
const EYES_UP = [1.625, 1.69];
const EYES_APART = [0.02, 0.052];
const EYE_SIZE = [0.005, 0.0125];
/** How far one sits above the middle and the other below it, at most, and how much bigger one is. */
const EYES_UNEVEN = 0.012;
const EYE_ODD = 0.35;
/** How bright they are, 0..1. */
const EYES_BRIGHT = [0.22, 0.45];
/** One shoulder sits higher than the other. */
const UNEVEN = 0.045;
/** Where its arms turn. */
const SHOULDER = [0.2, 1.36, 0.06];
/** Cosines from the middle of the view: where it starts to come apart, and where it has altogether. */
const COMES_APART = 0.93;
const APART = 0.985;
/** Far off it comes apart less: from here, and at the furthest by this share, since there it's hard enough to make out. */
const FAR_FROM = 3;
const FAR_OVER = 8;
const LEAST_APART = 0.4;
/** How fast that happens, and how fast it's whole again, per second. */
const DISSOLVES = 3.2;
const GATHERS = 1.6;

/** How much of it shows, in metres up its body: nothing below the first, all of it above the second. */
export type Tail = [number, number];
/** Thins out toward the floor, where its feet would be. */
export const FROM_GROUND: Tail = [0, 1.05];
/** Head and shoulders, with nothing under them. */
export const HEAD_ONLY: Tail = [1.12, 1.42];
export const ALL: Tail = [-2, -1];

/** Height, half width, half depth and how far forward, from the ground up. One unbroken shape, so nothing shows a joint. */
const RINGS = [
  [0, 0.085, 0.08, 0],
  [0.3, 0.105, 0.09, 0],
  [0.6, 0.135, 0.11, 0],
  [0.82, 0.155, 0.125, 0],
  [0.98, 0.145, 0.12, 0.01],
  [1.12, 0.175, 0.135, 0.02],
  [1.22, 0.215, 0.145, 0.03],
  [1.29, 0.232, 0.14, 0.045],
  [1.34, 0.21, 0.13, 0.06],
  [1.385, 0.14, 0.115, 0.075],
  [1.42, 0.085, 0.095, 0.085],
  [1.46, 0.064, 0.082, 0.095],
  [1.5, 0.068, 0.092, 0.105],
  [1.54, 0.084, 0.112, 0.115],
  [1.59, 0.098, 0.126, 0.12],
  [1.65, 0.106, 0.132, 0.122],
  [1.71, 0.1, 0.124, 0.12],
  [1.76, 0.078, 0.1, 0.116],
  [1.795, 0.046, 0.06, 0.112],
  [CROWN, 0.003, 0.003, 0.11],
];

Effect.ShadersStore.figureVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 viewProjection;
  uniform float time;
  uniform float gaze;
  // 0 keeps it as still as a thing.
  uniform float alive;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vHeight;
  float jolt(float t) { return fract(sin(t * 91.7) * 4375.5); }
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vec3 side = normalize(mat3(world) * vec3(1.0, 0.0, 0.0));
    // It breathes, and now and then its head isn't where it was.
    p.xyz += normalize(mat3(world) * normal) * 0.006 * alive * sin(time * 1.7 + position.y * 2.0);
    float tick = floor(time * 11.0);
    float twitch = step(0.9, jolt(floor(time * 1.3))) * (jolt(tick) - 0.5) * 0.11;
    // Looked at, it shakes too fast to follow.
    float shake = (jolt(floor(time * 43.0)) - 0.5) * 0.1 * gaze * gaze;
    p.xyz += side * (twitch + shake) * alive * smoothstep(1.36, 1.6, position.y);
    vPosition = p.xyz;
    vNormal = normalize(mat3(world) * normal);
    vHeight = position.y;
    vUv = uv;
    gl_Position = viewProjection * p;
  }`;

// Black right through, thinning to nothing at the edges and below, and never quite still. Out of the corner of the eye it's
// solid. Looked at, it thins away, and its eyes narrow. There's nothing else on its head.
Effect.ShadersStore.figureFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform float time;
  uniform float fade;
  uniform float gaze;
  uniform float alive;
  // 1 is solid to its edges, as cloth is.
  uniform float firm;
  uniform vec3 eyeColor;
  // Height, how far from the middle, how uneven, and how tall they are for their width.
  uniform vec4 eyeShape;
  uniform vec2 eyeSize;
  uniform vec2 tail;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vHeight;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // Bright in the middle, with a little glow around it.
  float eyeAt(vec2 p, vec2 at, vec2 size) {
    float d = length((p - at) / size);
    return smoothstep(1.0, 0.45, d) + 0.1 * exp(-d * d * 0.35);
  }
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
    float churn = noise(vPosition * 9.0 + vec3(0.0, -time * 0.7, time * 0.3) * alive);
    float edge = smoothstep((0.08 + 0.13 * gaze) * (1.0 - firm), mix(0.62 + 0.17 * gaze, 0.0, firm), facing + (churn - 0.5) * (0.3 + 0.45 * gaze) * (1.0 - 0.7 * firm));
    float low = smoothstep(tail.x, tail.y, vHeight + (churn - 0.5) * 0.3 * (tail.y - tail.x));
    // Across and up the front of its head, in metres. Far off they're kept big enough to be seen at all.
    vec2 p = vec2((vUv.x - 0.75) * 0.66, vUv.y);
    float least = 0.0014 * distance(eye, vPosition);
    float blink = 1.0 - 0.96 * alive * step(0.965, fract(time * 0.23 + eyeShape.x * 40.0));
    vec2 open = vec2(1.0, eyeShape.w * blink * (1.0 - 0.55 * gaze));
    float eyes = eyeAt(p, vec2(eyeShape.y, eyeShape.x + eyeShape.z), max(eyeSize.x, least) * open)
      + eyeAt(p, vec2(-eyeShape.y, eyeShape.x - eyeShape.z), max(eyeSize.y, least) * open);
    eyes *= low * fade * (1.0 - 0.45 * gaze);
    float solid = edge * low * fade * (1.0 - 0.11 * gaze * step(firm, 0.0));
    gl_FragColor = vec4(eyeColor * eyes, max(solid, min(1.0, eyes)));
  }`;

/** Tipped forward about the base of its neck. */
function bowed(height: number, forward: number, by: number) {
  const [up, ahead] = [height - NECK[0], forward - NECK_FORWARD];
  return {
    height: NECK[0] + up * Math.cos(by) - ahead * Math.sin(by),
    forward: NECK_FORWARD + ahead * Math.cos(by) + up * Math.sin(by),
  };
}

/** The ghost's visible form: the shape of a person where the light doesn't reach. Hidden until the ghost shows itself. */
export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private body: Mesh;
  private mat: ShaderMaterial;
  /** Murk around it, so that even a good look doesn't settle anything. */
  private murk: Mesh;
  /** Fingers around the edge of a doorway, for peeking. */
  private grip: TransformNode;
  private arms: TransformNode[] = [];
  private crane = 0;
  private turn = 0;
  private bow = 0;
  /** 1 when it's being looked straight at, and has been for a moment. */
  private gaze = 0;
  /** How solid it is to its edges, 0..1, and how little it comes apart. */
  private firm = 0;
  /** It doesn't breathe, or come apart, or move at all but as it's told. */
  private isStill = false;
  /** Of its eyes. */
  private brightness = 1;
  private eyes = WHITE;
  private open = 1;

  constructor(
    private scene: Scene,
    clock: Clock,
  ) {
    this.root = new TransformNode("figure", scene);

    this.mat = new ShaderMaterial("figure", scene, "figure", {
      attributes: ["position", "normal", "uv"],
      uniforms: ["world", "viewProjection", "eye", "time", "fade", "tail", "gaze", "firm", "alive", "eyeColor", "eyeShape", "eyeSize"],
      needAlphaBlending: true,
    });
    this.mat.backFaceCulling = true;
    this.mat.setFloat("fade", 1);
    this.rollEyes();
    this.mat.setVector2("tail", new Vector2(...FROM_GROUND));
    this.mat.onBindObservable.add(() => {
      // Straight to the shader, since by now the material's own values for this frame have already gone.
      const effect = this.mat.getEffect()!;
      effect.setFloat("time", clock.time);
      effect.setFloat("gaze", this.gaze);
      effect.setFloat("firm", this.firm);
      effect.setFloat("alive", this.isStill ? 0 : 1);
      effect.setVector3("eye", scene.activeCamera!.globalPosition);
    });

    scene.onBeforeRenderObservable.add(() => {
      if (this.root.isEnabled()) this.updateGaze(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000));
    });

    // Around it and up it, so that its face stays on its head however that's bent.
    const uvs = RINGS.flatMap(([y]) => Array.from({ length: AROUND + 1 }, (_, i) => new Vector2(i / AROUND, y)));
    this.body = MeshBuilder.CreateRibbon("figure-body", { pathArray: this.paths(0), closePath: true, updatable: true, uvs }, scene);
    this.body.parent = this.root;
    this.body.material = this.mat;
    this.body.isPickable = false;
    // Its bounds don't follow its bending.
    this.body.alwaysSelectAsActiveMesh = true;

    // Arms that hang too far, and end in more finger than they should.
    const [shoulderX, shoulderY, shoulderZ] = SHOULDER;
    for (const side of [-1, 1]) {
      const joint = new Vector3(side * shoulderX, shoulderY, shoulderZ);
      const shoulder = new TransformNode("figure-shoulder", scene);
      shoulder.parent = this.root;
      shoulder.position.copyFrom(joint).addInPlaceFromFloats(0, (side * UNEVEN) / 2, 0);
      this.arms.push(shoulder);
      const limb = (path: Vector3[], from: number, to: number) => {
        const arm = MeshBuilder.CreateTube("figure-arm", { path, radiusFunction: (i) => from + ((to - from) * i) / (path.length - 1), tessellation: 12, cap: Mesh.CAP_ALL }, scene);
        arm.parent = shoulder;
        // Drawn where it is on the body, which is what it's faded by.
        arm.position.copyFrom(joint).scaleInPlace(-1);
        arm.material = this.mat;
        arm.isPickable = false;
        arm.alwaysSelectAsActiveMesh = true;
        this.meshes.push(arm);
      };
      limb([[0.16, 1.27, 0.045], [0.222, 1.17, 0.045], [0.252, 0.96, 0.03], [0.255, 0.74, 0.065], [0.246, 0.54, 0.11]].map(([x, y, z]) => new Vector3(side * x, y, z)), 0.04, 0.028);
      for (let i = 0; i < 4; i++) {
        const z = 0.075 + i * 0.024;
        limb([[0.246, 0.56, 0.11], [0.25, 0.44, z], [0.24 - i * 0.004, 0.26 - (i % 3) * 0.025, z + 0.014]].map(([x, y, d]) => new Vector3(side * x, y, d)), 0.014, 0.004);
      }
    }

    this.murk = MeshBuilder.CreatePlane("figure-murk", { width: 1.9, height: 2.6 }, scene);
    this.murk.parent = this.root;
    this.murk.position.set(0, 1.0, 0);
    this.murk.billboardMode = Mesh.BILLBOARDMODE_Y;
    this.murk.isPickable = false;
    const murkMat = new StandardMaterial("figure-murk", scene);
    murkMat.diffuseColor = murkMat.specularColor = murkMat.emissiveColor = Color3.Black();
    murkMat.disableLighting = true;
    murkMat.opacityTexture = drawTexture(
      scene,
      "murk",
      128,
      128,
      (c, w, h) => {
        c.clearRect(0, 0, w, h);
        const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, "rgba(0,0,0,0.75)");
        g.addColorStop(0.45, "rgba(0,0,0,0.4)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      },
      true,
    );
    this.murk.material = murkMat;

    const fingers = new StandardMaterial("figure-fingers", scene);
    fingers.diffuseColor = fingers.specularColor = fingers.emissiveColor = Color3.Black();
    fingers.disableLighting = true;
    this.grip = new TransformNode("figure-grip", scene);
    for (let i = 0; i < 4; i++) {
      // Across the edge, from behind the wall around to the face of it.
      const finger = MeshBuilder.CreateCylinder("figure-finger", { height: 0.15, diameterTop: 0.02, diameterBottom: 0.012, tessellation: 8 }, scene);
      finger.parent = this.grip;
      finger.position.y = i * 0.03;
      finger.rotation.z = Math.PI / 2 + (i - 1.5) * 0.1;
      finger.material = fingers;
      finger.isPickable = false;
      this.meshes.push(finger);
    }
    this.meshes.push(this.body, this.murk);
    this.hide();
  }

  show({ murk = false, tail = FROM_GROUND, firm = 0, still = false } = {}) {
    this.firm = firm;
    this.isStill = still;
    this.root.setEnabled(true);
    this.murk.setEnabled(murk);
    this.mat.setVector2("tail", new Vector2(...tail));
    this.gaze = 0;
    this.fade(1);
    this.open = 1;
    this.rollEyes();
  }

  /** White unless it's told otherwise, until it hides. */
  set redEyes(red: boolean) {
    this.eyes = red ? RED : WHITE;
    this.lightEyes();
  }

  /** How far its eyes are open, 0..1. */
  set eyesOpen(level: number) {
    this.open = level;
    this.lightEyes();
  }

  private lightEyes() {
    this.mat.setColor3("eyeColor", this.eyes.scale(this.brightness * this.open));
  }

  /** Never the same eyes twice. */
  private rollEyes() {
    const roll = ([min, max]: number[]) => min + Math.random() * (max - min);
    const size = roll(EYE_SIZE);
    const apart = Math.max(roll(EYES_APART), size * 1.5);
    this.mat.setVector4("eyeShape", new Vector4(roll(EYES_UP), apart, roll([-EYES_UNEVEN, EYES_UNEVEN]), roll([0.7, 1.5])));
    this.mat.setVector2("eyeSize", new Vector2(size * roll([1 - EYE_ODD, 1 + EYE_ODD]), size));
    this.brightness = roll(EYES_BRIGHT);
    this.lightEyes();
  }

  /** Its body, leaving its fingers where they are. */
  hideBody() {
    this.root.setEnabled(false);
  }

  hide() {
    this.root.setEnabled(false);
    this.grip.setEnabled(false);
    this.pose();
    this.reach(0, 0);
    this.stature = 1;
    this.redEyes = false;
  }

  /** 1 is as solid as it gets. */
  fade(level: number) {
    this.mat.setFloat("fade", level);
    this.murk.visibility = level;
  }

  /** How tall it is. 1 is about as tall as a person. */
  get stature() {
    return this.root.scaling.y;
  }

  set stature(size: number) {
    this.root.scaling.y = size;
  }

  /** How far each arm is held out in front of it, in radians. */
  reach(left: number, right: number) {
    this.arms[0].rotation.x = -left;
    this.arms[1].rotation.x = -right;
  }

  /** Turns to face along a horizontal direction. */
  face(direction: Vector3) {
    this.root.rotation.y = Math.atan2(direction.x, direction.z);
  }

  /** `lean` tips it sideways from the feet, `crane` bends its neck and `turn` turns its head on it, all toward its own right. `bow` hangs its head forward. */
  pose(lean = 0, crane = 0, turn = 0, bow = 0) {
    this.root.rotation.z = -lean;
    if (crane === this.crane && turn === this.turn && bow === this.bow) return;
    this.crane = crane;
    this.turn = turn;
    this.bow = bow;
    MeshBuilder.CreateRibbon("figure-body", { pathArray: this.paths(crane, turn, bow), closePath: true, instance: this.body });
  }

  /** Where its head is. */
  get head() {
    const r = this.root.rotation;
    const x = this.crane * CRANE_REACH;
    const { height: headHeight, forward } = bowed(HEAD_HEIGHT, HEAD_FORWARD, this.bow);
    const height = headHeight * this.stature;
    const right = Math.cos(r.z) * x - Math.sin(r.z) * height;
    const up = Math.sin(r.z) * x + Math.cos(r.z) * height;
    const p = this.root.position;
    return new Vector3(
      p.x + Math.cos(r.y) * right + Math.sin(r.y) * forward,
      p.y + up,
      p.z - Math.sin(r.y) * right + Math.cos(r.y) * forward,
    );
  }

  /** Puts its fingers around an edge, pointing along `across`. A sill or a lintel is `level`. */
  holdEdge(at: Vector3, across: Vector3, level = false) {
    this.grip.position.copyFrom(at);
    this.grip.rotation.set(level ? Math.PI / 2 : 0, Math.atan2(-across.z, across.x), 0);
    this.grip.setEnabled(true);
  }

  /** It comes apart when it's looked straight at, and gathers again when it isn't. */
  private updateGaze(dt: number) {
    const camera = this.scene.activeCamera;
    if (!camera) return;
    const toHead = this.head.subtractInPlace(camera.globalPosition);
    const distance = toHead.length();
    const dot = Vector3.Dot(camera.getForwardRay().direction, toHead.normalize());
    const t = Math.min(1, Math.max(0, (dot - COMES_APART) / (APART - COMES_APART)));
    const target = t * t * (3 - 2 * t) * Math.max(LEAST_APART, Math.min(1, 1 - (distance - FAR_FROM) / FAR_OVER)) * (this.isStill ? 0 : 1 - this.firm);
    this.gaze += (target - this.gaze) * (1 - Math.exp(-dt * (target > this.gaze ? DISSOLVES : GATHERS)));
  }

  /** Rings up the body, the upper ones pushed sideways and tilted as it cranes, and the head's turned and bowed. */
  private paths(crane: number, turn = 0, bow = 0) {
    return RINGS.map(([y, width, depth, forward]) => {
      const t = Math.max(0, (y - CRANE_FROM) / (HEAD_HEIGHT - CRANE_FROM));
      const aside = crane * CRANE_REACH * Math.min(1.2, t * t);
      const tilt = crane * 0.9 * Math.min(1, t);
      const up = Math.min(1, Math.max(0, (y - NECK[0]) / (NECK[1] - NECK[0])));
      const [sin, cos] = [Math.sin(turn * up), Math.cos(turn * up)];
      return Array.from({ length: AROUND }, (_, i) => {
        const a = (i / AROUND) * Math.PI * 2;
        const [across, ahead] = [Math.cos(a) * width, -Math.sin(a) * depth];
        const x = across * cos + ahead * sin;
        const shrug = (x / SHOULDER[0]) * (UNEVEN / 2) * Math.max(0, 1 - Math.abs(y - 1.31) / 0.2);
        const point = bowed(y + shrug - x * Math.sin(tilt) - Math.abs(crane) * 0.06 * t, forward + ahead * cos - across * sin, bow * up);
        return new Vector3(aside + x * Math.cos(tilt), point.height, point.forward);
      });
    });
  }
}
