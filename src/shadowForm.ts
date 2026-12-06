import { Color3, Effect, Mesh, MeshBuilder, ShaderMaterial, StandardMaterial, TransformNode, Vector3, Vector4, type Scene } from "./babylon";
import { bendBody, bent, buildBody, buildJoint, buildLimb, UNEVEN, type Bend, type Build, type Light, type Ring } from "./bend";

/**
 * Somebody's outline and not much more (2026-12-01): a head that runs into its shoulders as under a hood, shoulders that slope
 * away rather than square off, and a body that narrows as it goes down and is lost before the knee. It had a person's build,
 * shoulders squared at 40 cm, a pinched neck and a round head on it, and in a lit room that was a man cut out of black card.
 * The line of the head and shoulders is kept: with less, it was a stain.
 *
 * Below the hem it's one column, not two legs (2026-12-06): two thin legs with daylight between them, side on, were a stalk on two
 * pins, and what made it most a man. The column narrows a little toward the floor and is lost over the shins (`FROM_GROUND`).
 */
const RINGS: Ring[] = [
  [0.02, 0.112, 0.098, 0.004],
  [0.12, 0.116, 0.1, 0.002],
  [0.24, 0.122, 0.102, 0],
  [0.37, 0.129, 0.104, 0],
  [0.5, 0.135, 0.105, 0],
  [0.6, 0.145, 0.112, 0],
  [0.74, 0.152, 0.116, 0],
  [0.88, 0.155, 0.116, 0],
  [1.02, 0.152, 0.11, 0.002],
  [1.16, 0.158, 0.112, 0.008],
  [1.28, 0.17, 0.116, 0.016],
  [1.37, 0.178, 0.116, 0.022],
  [1.43, 0.172, 0.11, 0.03],
  [1.475, 0.152, 0.104, 0.04],
  [1.515, 0.124, 0.098, 0.05],
  [1.55, 0.102, 0.094, 0.06],
  [1.58, 0.092, 0.094, 0.07],
  [1.615, 0.088, 0.096, 0.08],
  [1.65, 0.087, 0.1, 0.082],
  [1.69, 0.085, 0.102, 0.08],
  [1.735, 0.08, 0.098, 0.076],
  [1.775, 0.068, 0.084, 0.072],
  [1.802, 0.044, 0.056, 0.07],
  [1.815, 0.008, 0.01, 0.07],
];
const SHADOW: Build = { rings: RINGS, neck: [1.5, 1.6], neckForward: 0.045, shoulder: [0.19, 1.41, 0.03] };
const HIP = [0.082, 0.88];
/** How high its hands are when its arms hang past its head, in the model: 0.46 m beyond its crown. */
export const HANDS = 2.27;

/** How often there's anything of a face, how much of one, and how often its eyes catch the light when there's light to see by. */
const FACES = 0.44;
const FACE = [0.35, 1];
const SHINES = 0.22;
/** Their shine, in linear light: dull, and red when it's far gone. */
const SHINE = new Color3(0.2, 0.2, 0.185);
const RED = new Color3(0.26, 0.03, 0.02);
/** Less light on it than this is dark, when they're all there is to make out. */
const DARK = 0.12;
/** How far apart they are, how high, and how big, in metres. */
const APART = [0.026, 0.034];
const UP = [1.684, 1.7];
const SIZE = [0.004, 0.0062];

Effect.ShadersStore.shadowFormVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 viewProjection;
  uniform float time;
  // 0 keeps it as still as a thing.
  uniform float alive;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vUv;
  // Where it's uneven, this time.
  uniform float odd;
  // How lumpy its outline is: 1 for its body, less for what's thin.
  uniform float lumpy;
  varying float vHeight;
  // Without sine, which the desktop app gets wrong far from zero, and time only grows.
  float jolt(float t) {
    t = fract(t * 0.1031);
    t *= t + 33.33;
    t *= t + t;
    return fract(t);
  }
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vec3 side = normalize(mat3(world) * vec3(1.0, 0.0, 0.0));
    // Clothes, or hair, or neither: only that nothing about its outline is smooth.
    float around = uv.x * 6.2832;
    float lumps = sin(around * 3.0 + odd + position.y * 9.0) + sin(around * 5.0 - odd * 2.0 + position.y * 17.0) + sin(position.y * 31.0 + odd * 3.0 + around);
    p.xyz += normalize(mat3(world) * normal) * lumps * lumpy * mix(0.0055, 0.0038, smoothstep(1.5, 1.6, position.y));
    // As if it had been filmed, at fewer frames a second than everything else: it sways by steps, and now and then is a little over.
    float held = floor(time * 8.0);
    float sway = sin(held * 0.11) * 0.011 + sin(held * 0.29 + 1.0) * 0.005;
    float slip = step(0.95, jolt(floor(time * 2.6))) * (jolt(held) - 0.5) * 0.05;
    p.xyz += side * alive * (sway * smoothstep(0.2, 1.8, position.y) + slip);
    vPosition = p.xyz;
    vNormal = normalize(mat3(world) * normal);
    vHeight = position.y;
    vUv = uv;
    gl_Position = viewProjection * p;
  }`;

// A person, put into the picture by somebody who wasn't very good at it. It's dark without being black, so it doesn't belong to
// the dark behind it. It's coarser than what's around it, its outline is soft and unsteady, and the light in the room makes no
// difference to one side of it or the other. What face there is, is a smear.
Effect.ShadersStore.shadowFormFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform float time;
  uniform float fade;
  uniform float gaze;
  uniform float alive;
  // 1 is solid to its edges, as cloth is.
  uniform float firm;
  // How much it's on the move, 0..1: going somewhere, it thins and its outline loosens, as people say it glided.
  uniform float drift;
  // Going fast, 0..1: its legs are lost further up, and its outline is looser still.
  uniform float glide;
  // How much light its body gives back, in linear light, and the smoky edge it has where nothing lights it.
  uniform float presence;
  uniform float rim;
  uniform float lit;
  // Where the middle of its body is, at its feet, and which way is up its body as it leans. An arm's side toward it is drawn
  // over its body, and has no outline there.
  uniform vec3 centre;
  uniform vec3 upright;
  // Pixels of the picture to each of its own.
  uniform float grain;
  uniform vec3 shine;
  // Height, how far from the middle, how big, and how much of a face there is.
  uniform vec4 features;
  uniform vec2 tail;
  // Testing: a cartoon of itself, flat purple with a dark edge, and all of it there.
  uniform float goofy;
  // The scene's. Babylon's own materials mix it in before they turn their colour linear, so it's mixed in the same way here.
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vHeight;
  #include<outdoorFog>
  // Without sine: it's given pixels and time, far past where the desktop app's is right.
  float hash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float blob(vec2 p, vec2 at, vec2 size) { return exp(-dot((p - at) / size, (p - at) / size)); }
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
    // The side of an arm or leg that's toward its body (2026-11-29): with an outline of its own there, a pale seam ran down over
    // its shoulder and chest, and the arm looked fixed on. Its body never faces in, so this is only ever a limb.
    // Measured from the line up its body, leaning as it leans, and only below its neck, which bows forward off that line.
    vec3 fromMiddle = vPosition - centre;
    fromMiddle -= upright * dot(fromMiddle, upright);
    float inward = smoothstep(0.1, 0.45, -dot(normalize(vNormal), fromMiddle / max(length(fromMiddle), 0.001))) * (1.0 - smoothstep(1.44, 1.5, vHeight));
    facing = mix(facing, 1.0, inward);
    float held = floor(time * 8.0) * alive;
    float speck = hash(vec3(floor(gl_FragCoord.xy / grain), held)) - 0.5;
    float block = hash(vec3(floor(gl_FragCoord.xy / (grain * 5.0)), held * 0.5)) - 0.5;
    float churn = noise(vPosition * 7.0 + vec3(0.0, held * 0.05, 0.0)) - 0.5;
    float rough = speck * 0.16 + block * 0.08 + churn * 0.22;
    // Its outline is smoke rather than an edge (2026-12-01): dense in the middle, thinning over the outer part of it, and broken by
    // wisps that drift up it, so in a lit room it's a darker patch in somebody's shape and not a figure cut out of black.
    float wisp = noise(vPosition * vec3(6.0, 2.2, 6.0) - vec3(0.0, held * 0.06, 0.0)) - 0.5;
    float edge = smoothstep(0.03 * (1.0 - firm), mix(0.62 + 0.06 * gaze, 0.16, firm), facing + (rough * (1.0 + 0.8 * drift + 0.6 * glide) + wisp * 0.3) * (1.0 - 0.6 * firm));
    vec2 lost = tail + vec2(0.35, 0.3) * glide * step(0.0, tail.x);
    float low = smoothstep(lost.x, lost.y, vHeight + (churn + 0.5 * speck) * 0.4 * (lost.y - lost.x));
    float solid = edge * low * fade * mix(0.985 - 0.07 * gaze, 1.0, smoothstep(0.25, 0.6, firm)) * (1.0 - 0.45 * drift * (1.0 - firm));

    // Lifted a little off black, and blotched, as bad film does.
    float blotch = noise(vPosition * 4.0 + 7.0);
    vec3 tone = vec3(0.00034, 0.00032, 0.0003) * (0.3 + 1.2 * blotch) * (0.25 + 0.75 * lit);
    // A little of what light is on it comes back, so it's a textured black in the beam, not a hole.
    tone += vec3(1.0, 0.96, 0.92) * presence * (0.3 + 1.1 * blotch) * (0.4 + 0.6 * lit);
    // Where nothing lights it, a faint smoke along its outline, broken up: as much of it as there is to see in the dark.
    float smoke = smoothstep(0.55, 0.22, facing) * smoothstep(0.04, 0.14, facing) * smoothstep(0.3, 0.7, noise(vPosition * 6.0 + vec3(0.0, held * 0.08, 0.0)));
    tone += vec3(0.92, 0.95, 1.0) * rim * smoke * (1.0 - lit);
    tone += speck * 0.0003 * (0.3 + 0.7 * lit);
    // Where it was cut out there's a pale line, not all the way round.
    tone += vec3(0.0013, 0.0012, 0.0011) * lit * smoothstep(0.5, 0.2, facing) * smoothstep(0.35, 0.65, noise(vPosition * 5.0 + 3.0)) * (1.0 - firm);

    // Across and up the front of its head, in metres, and no finer than it would have been filmed.
    vec2 p = vec2((vUv.x - 0.75) * 0.58, vUv.y);
    vec2 q = p + (vec2(noise(vec3(p * 60.0, held * 0.4)), noise(vec3(p * 60.0, 9.0 + held * 0.4))) - 0.5) * 0.026;
    q = mix(q, floor(q * 130.0) / 130.0, 0.6);
    float front = smoothstep(0.25, 0.7, facing);
    float pale = blob(q, vec2(0.0, 1.672), vec2(0.048, 0.074));
    float hollow = blob(q, vec2(features.y, features.x), vec2(0.023, 0.017)) + blob(q, vec2(-features.y, features.x - 0.005), vec2(0.025, 0.02));
    float mouth = blob(q, vec2(0.005, 1.618), vec2(0.016, 0.02));
    // The nearer it is, the less of one.
    float face = mix(0.3, 1.0, smoothstep(0.9, 3.2, distance(eye, vPosition))) * pale * max(0.0, 1.0 - 1.05 * hollow - 0.9 * mouth) * features.w * front;
    tone += vec3(0.0078, 0.0071, 0.006) * face * (0.03 + 0.97 * lit) * (1.0 + 0.5 * speck);

    // Far off they're kept big enough to be seen at all.
    float size = max(features.z, 0.0011 * distance(eye, vPosition));
    float shines = blob(p, vec2(features.y, features.x), vec2(size)) + 0.8 * blob(p, vec2(-features.y, features.x - 0.005), vec2(size));
    shines = smoothstep(0.25, 0.9, shines) * front * low * fade * (1.0 - 0.4 * gaze);
    // Goofy, only its colour changes: the same outline, coming apart and thinning out just as it would.
    if (goofy > 0.5) {
      shines = 0.0;
      tone = vec3(0.16, 0.05, 0.42) * (0.55 + 0.45 * facing) * (0.85 + 0.3 * blotch);
    }
    if (max(solid, shines) < 0.01) discard;
    // Far off in fog it goes the way everything else does, or it's a cutout.
    float far = fogDepth(eye, vPosition, fogDensity);
    float clear = clamp(exp(-far * far), 0.0, 1.0);
    vec3 color = pow(mix(fogColor, pow(max(tone, 0.0) + shine * shines, vec3(1.0 / 2.2)), clear), vec3(2.2));
    gl_FragColor = vec4(color, max(solid, min(1.0, shines * step(0.001, shine.r))));
  }`;

const roll = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How it nearly always looks: like somebody, and like nothing that could be sworn to. */
export class ShadowForm {
  readonly build = SHADOW;
  readonly node: TransformNode;
  readonly mat: ShaderMaterial;
  readonly meshes: Mesh[] = [];
  readonly arms: TransformNode[] = [];
  readonly legs: TransformNode[] = [];
  /** Its arms as they hang past its head when it's the wrong way up (`dangle`), each on a joint at its shoulder. */
  private readonly hung: TransformNode[] = [];
  private readonly hungArms: Mesh[] = [];
  private readonly ownArms: Mesh[] = [];
  /** Its eyes are to be seen, whatever the light. */
  hasEyes = false;
  private readonly body: Mesh;
  private shines = false;
  private brightness = 1;
  /** What its eyes give off now. Kept, since the material holds on to it. */
  private readonly shine = new Color3();
  /** Testing: what it wears when it's goofy, and where on its head each is, as `bent` has it. */
  private readonly getup: Mesh[] = [];
  private readonly onHead: { mesh: Mesh; y: number; across: number; ahead: number; forward: number; tip: number }[] = [];
  private readonly pupils: Mesh[] = [];
  private readonly gloves: Mesh[] = [];
  private bendNow: Bend = { crane: 0, turn: 0, bow: 0 };

  constructor(
    private readonly scene: Scene,
    parent: TransformNode,
  ) {
    this.node = buildJoint(scene, Vector3.Zero(), parent);
    this.mat = new ShaderMaterial("shadowForm", scene, "shadowForm", {
      attributes: ["position", "normal", "uv"],
      uniforms: ["world", "viewProjection", "eye", "time", "odd", "lumpy", "fade", "tail", "gaze", "firm", "drift", "glide", "presence", "rim", "centre", "upright", "alive", "lit", "grain", "shine", "features", "goofy", "fogColor", "fogDensity"],
      needAlphaBlending: true,
    });
    this.body = buildBody(scene, SHADOW, this.node, this.mat);
    const limb = (joint: Vector3, at: TransformNode, side: number, path: [number, number, number, number][]) =>
      this.meshes.push(buildLimb(scene, joint, at, this.mat, path.map(([x, y, z]) => new Vector3(side * x, y, z)), path.map((p) => p[3])));
    const [shoulderX, shoulderY, shoulderZ] = SHADOW.shoulder;
    const [hipX, hipY] = HIP;
    for (const side of [-1, 1]) {
      // A few fingers too long: enough to be wrong, not enough to be sure of. Coming out from under its shoulder and hanging against
      // its sides, as in something that hangs to the knee (2026-11-29): from the top of the shoulder, with daylight between arm and
      // waist, they looked fixed on.
      const joint = new Vector3(side * shoulderX, shoulderY, shoulderZ);
      const arm = buildJoint(scene, joint.add(new Vector3(0, (side * UNEVEN) / 3, 0)), this.node);
      this.arms.push(arm);
      // Thin and run into its sides, gone toward where hands would be (2026-12-01): arms of their own, a hand's width round, were
      // much of what made it a man.
      limb(joint, arm, side, [[0.13, 1.4, 0.034, 0.042], [0.165, 1.36, 0.03, 0.048], [0.18, 1.277, 0.024, 0.044], [0.182, 1.135, 0.02, 0.038], [0.18, 0.975, 0.04, 0.032], [0.178, 0.842, 0.07, 0.026], [0.175, 0.762, 0.082, 0.02], [0.172, 0.68, 0.086, 0.01], [0.17, 0.64, 0.086, 0.003]]);
      this.ownArms.push(this.meshes[this.meshes.length - 1]);
      // The same arms hanging the other way, for when it hangs by its legs: past its head, a little forward, ending in the
      // smear of a hand. One hangs straight and the other is bent and shorter, as arms let go of do.
      const hung = buildJoint(scene, joint, this.node);
      this.hung.push(hung);
      const [bent, short] = side > 0 ? [0.035, 0.07] : [0, 0];
      limb(joint, hung, side, [[0.14, 1.39, 0.034, 0.04], [0.18, 1.46, 0.04, 0.046], [0.2 + bent, 1.62, 0.05, 0.042], [0.205 + 1.5 * bent, 1.8, 0.07, 0.036], [0.19 + bent, 1.98 - short / 2, 0.085, 0.03], [0.175, 2.1 - short, 0.09, 0.023], [0.168, 2.16 - short, 0.09, 0.03], [0.162, 2.22 - short, 0.088, 0.027], [0.158, HANDS - short, 0.085, 0.008]]);
      const hungArm = this.meshes[this.meshes.length - 1];
      hungArm.setEnabled(false);
      this.hungArms.push(hungArm);
      const hip = new Vector3(side * hipX, hipY, 0);
      const leg = buildJoint(scene, hip, this.node);
      this.legs.push(leg);
      // Inside the column, so that walking shows only as it shifting, not as legs (2026-12-06).
      limb(hip, leg, side, [[0.06, 0.96, 0, 0.06], [0.058, 0.82, 0.002, 0.064], [0.056, 0.6, 0.006, 0.055], [0.054, 0.46, 0.004, 0.048], [0.052, 0.3, -0.004, 0.045], [0.05, 0.1, -0.002, 0.04], [0.05, 0.02, 0.006, 0.04]]);
    }
    this.meshes.push(this.body);
    this.mat.setFloat("goofy", 0);
    this.mat.setFloat("lumpy", 1);
    this.roll();
  }

  /** Its arms hang past its head, each this far off straight, in radians. Told nothing, they're at its sides again. */
  dangle(left?: number, right?: number) {
    const on = left !== undefined;
    for (const arm of this.hungArms) if (arm.isEnabled(false) !== on) arm.setEnabled(on);
    for (const arm of this.ownArms) if (arm.isEnabled(false) === on) arm.setEnabled(!on);
    [left ?? 0, right ?? 0].forEach((angle, i) => {
      if (this.hung[i].rotation.z !== angle) this.hung[i].rotation.z = angle;
    });
  }

  bend(bend: Bend) {
    this.bendNow = bend;
    bendBody(this.body, SHADOW, bend);
    this.placeHeadwear();
  }

  /** Testing: the cartoon version, and the getup with it. Gloves only where there's an arm to see. */
  setGoofy(on: boolean, armsShow = true) {
    // Only made if it's ever wanted, which in a build it never is.
    if (on && this.getup.length === 0) this.dressUp(this.scene);
    this.mat.setFloat("goofy", on ? 1 : 0);
    for (const mesh of this.getup) mesh.setEnabled(on && (armsShow || !this.gloves.includes(mesh)));
  }

  /** Testing: the getup fades as the rest of it does. */
  fadeGetup(level: number) {
    for (const mesh of this.getup) if (mesh.visibility !== level) mesh.visibility = level;
  }

  /** Testing: its googly eyes roll about. */
  jiggle(time: number, moving: number) {
    this.pupils.forEach((pupil, i) => {
      const wobble = 0.35 + moving;
      pupil.position.x = 0.32 * Math.sin(time * (7 + i * 2.3) * wobble + i) * Math.min(1, wobble);
      pupil.position.y = 0.32 * Math.cos(time * (5.5 + i * 1.7) * wobble + i * 2) * Math.min(1, wobble) - 0.1;
    });
  }

  /** Googly eyes, a clown's nose, a party hat and white gloves, worn on top of what it already has: its outline stays its own. */
  private dressUp(scene: Scene) {
    const flat = (name: string, color: Color3) => {
      const mat = new StandardMaterial(`goofy-${name}`, scene);
      mat.diffuseColor = mat.specularColor = Color3.Black();
      mat.emissiveColor = color;
      mat.disableLighting = true;
      return mat;
    };
    const white = flat("white", new Color3(0.5, 0.5, 0.5));
    const black = flat("black", new Color3(0.003, 0.003, 0.003));
    const red = flat("red", new Color3(0.5, 0.02, 0.02));
    const yellow = flat("yellow", new Color3(0.5, 0.38, 0.02));
    const wear = (mesh: Mesh, mat: StandardMaterial, parent: TransformNode) => {
      mesh.material = mat;
      mesh.parent = parent;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.getup.push(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    const head = (mesh: Mesh, mat: StandardMaterial, y: number, across: number, ahead: number, forward: number, tip = 0) => {
      wear(mesh, mat, this.node);
      this.onHead.push({ mesh, y, across, ahead, forward, tip });
      return mesh;
    };
    for (const side of [-1, 1]) {
      const eye = head(MeshBuilder.CreateSphere("goofy-eye", { diameter: 0.075, segments: 10 }, scene), white, 1.71, side * 0.042, 0.085, 0.08);
      eye.scaling.z = 0.6;
      const pupil = wear(MeshBuilder.CreateSphere("goofy-pupil", { diameter: 0.036, segments: 8 }, scene), black, eye);
      pupil.position.z = 0.42;
      pupil.scaling.z = 0.5;
      this.pupils.push(pupil);
    }
    head(MeshBuilder.CreateSphere("goofy-nose", { diameter: 0.05, segments: 10 }, scene), red, 1.655, 0, 0.1, 0.084);
    head(MeshBuilder.CreateCylinder("goofy-hat", { height: 0.24, diameterTop: 0, diameterBottom: 0.13, tessellation: 16 }, scene), yellow, 1.9, 0, 0, 0.07, 0.25);
    head(MeshBuilder.CreateSphere("goofy-pompom", { diameter: 0.05, segments: 8 }, scene), red, 2.03, 0.03, 0, 0.07);
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      const glove = wear(MeshBuilder.CreateSphere("goofy-glove", { diameter: 0.1, segments: 10 }, scene), white, arm);
      glove.position.set(side * 0.199, 0.66, 0.096).subtractInPlace(arm.position);
      glove.scaling.set(0.8, 1.1, 0.7);
      this.gloves.push(glove);
    });
    this.placeHeadwear();
  }

  private placeHeadwear() {
    const { turn, crane } = this.bendNow;
    for (const { mesh, y, across, ahead, forward, tip } of this.onHead) {
      mesh.position.copyFrom(bent(SHADOW, y, across, ahead, forward, this.bendNow));
      mesh.rotation.set(0, turn, -crane * 0.9 - tip * 0.3);
    }
  }

  roll() {
    const face = Math.random() < FACES ? roll(FACE) : 0;
    this.mat.setVector4("features", new Vector4(roll(UP), roll(APART), roll(SIZE), face));
    this.mat.setFloat("odd", Math.random() * 20);
    this.shines = Math.random() < SHINES;
    this.brightness = roll([0.6, 1]);
  }

  light({ open, isRed, lit }: Light) {
    const shows = this.hasEyes || this.shines || isRed || lit < DARK;
    this.mat.setColor3("shine", (isRed ? RED : SHINE).scaleToRef(shows ? this.brightness * open * (0.45 + 0.55 * lit) : 0, this.shine));
  }
}
