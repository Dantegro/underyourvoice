import { Color3, Effect, Mesh, ShaderMaterial, TransformNode, Vector3, Vector4, type Scene } from "./babylon";
import { bendBody, buildBody, buildJoint, buildLimb, UNEVEN, type Bend, type Build, type Light, type Ring } from "./bend";

/** A person, and nothing about them that's out of the ordinary but how little there is to see. Something hangs to the knee, and there are legs under that. */
const RINGS: Ring[] = [
  [0.5, 0.168, 0.125, 0],
  [0.6, 0.172, 0.13, 0],
  [0.74, 0.168, 0.126, 0],
  [0.88, 0.162, 0.118, 0],
  [1.02, 0.15, 0.108, 0.002],
  [1.16, 0.15, 0.108, 0.008],
  [1.28, 0.163, 0.114, 0.016],
  [1.37, 0.172, 0.112, 0.024],
  [1.445, 0.164, 0.1, 0.034],
  [1.495, 0.136, 0.09, 0.044],
  [1.535, 0.096, 0.08, 0.055],
  [1.565, 0.074, 0.084, 0.064],
  [1.59, 0.068, 0.086, 0.074],
  [1.615, 0.068, 0.086, 0.084],
  [1.65, 0.073, 0.096, 0.084],
  [1.69, 0.079, 0.102, 0.08],
  [1.735, 0.079, 0.1, 0.076],
  [1.775, 0.067, 0.086, 0.072],
  [1.802, 0.041, 0.055, 0.07],
  [1.815, 0.006, 0.008, 0.07],
];
const SHADOW: Build = { rings: RINGS, neck: [1.5, 1.6], neckForward: 0.045, shoulder: [0.165, 1.41, 0.03] };
const HIP = [0.082, 0.88];

/** How often there's anything of a face, how much of one, and how often its eyes catch the light when there's light to see by. */
const FACES = 0.55;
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
  varying float vHeight;
  float jolt(float t) { return fract(sin(t * 91.7) * 4375.5); }
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vec3 side = normalize(mat3(world) * vec3(1.0, 0.0, 0.0));
    // Clothes, or hair, or neither: only that nothing about its outline is smooth.
    float around = uv.x * 6.2832;
    float lumps = sin(around * 3.0 + odd + position.y * 9.0) + sin(around * 5.0 - odd * 2.0 + position.y * 17.0) + sin(position.y * 31.0 + odd * 3.0 + around);
    p.xyz += normalize(mat3(world) * normal) * lumps * mix(0.0055, 0.0038, smoothstep(1.5, 1.6, position.y));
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
  uniform float lit;
  // Pixels of the picture to each of its own.
  uniform float grain;
  uniform vec3 shine;
  // Height, how far from the middle, how big, and how much of a face there is.
  uniform vec4 features;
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
  float blob(vec2 p, vec2 at, vec2 size) { return exp(-dot((p - at) / size, (p - at) / size)); }
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
    float held = floor(time * 8.0) * alive;
    float speck = hash(vec3(floor(gl_FragCoord.xy / grain), held)) - 0.5;
    float block = hash(vec3(floor(gl_FragCoord.xy / (grain * 5.0)), held * 0.5)) - 0.5;
    float churn = noise(vPosition * 7.0 + vec3(0.0, held * 0.05, 0.0)) - 0.5;
    float rough = speck * 0.16 + block * 0.08 + churn * 0.22;
    float edge = smoothstep(0.03 * (1.0 - firm), mix(0.34 + 0.06 * gaze, 0.16, firm), facing + rough * (1.0 - 0.6 * firm));
    float low = smoothstep(tail.x, tail.y, vHeight + (churn + 0.5 * speck) * 0.4 * (tail.y - tail.x));
    float solid = edge * low * fade * mix(0.985 - 0.07 * gaze, 1.0, smoothstep(0.25, 0.6, firm));

    // Lifted a little off black, and blotched, as bad film does.
    float blotch = noise(vPosition * 4.0 + 7.0);
    vec3 tone = vec3(0.00034, 0.00032, 0.0003) * (0.3 + 1.2 * blotch) * (0.25 + 0.75 * lit);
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
    if (max(solid, shines) < 0.01) discard;
    gl_FragColor = vec4(max(tone, 0.0) + shine * shines, max(solid, min(1.0, shines * step(0.001, shine.r))));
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
  /** Its eyes are to be seen, whatever the light. */
  hasEyes = false;
  private readonly body: Mesh;
  private shines = false;
  private brightness = 1;

  constructor(scene: Scene, parent: TransformNode) {
    this.node = buildJoint(scene, Vector3.Zero(), parent);
    this.mat = new ShaderMaterial("shadowForm", scene, "shadowForm", {
      attributes: ["position", "normal", "uv"],
      uniforms: ["world", "viewProjection", "eye", "time", "odd", "fade", "tail", "gaze", "firm", "alive", "lit", "grain", "shine", "features"],
      needAlphaBlending: true,
    });
    this.body = buildBody(scene, SHADOW, this.node, this.mat);
    const limb = (joint: Vector3, at: TransformNode, side: number, path: [number, number, number, number][]) =>
      this.meshes.push(buildLimb(scene, joint, at, this.mat, path.map(([x, y, z]) => new Vector3(side * x, y, z)), path.map((p) => p[3])));
    const [shoulderX, shoulderY, shoulderZ] = SHADOW.shoulder;
    const [hipX, hipY] = HIP;
    for (const side of [-1, 1]) {
      // A few fingers too long: enough to be wrong, not enough to be sure of.
      const joint = new Vector3(side * shoulderX, shoulderY, shoulderZ);
      const arm = buildJoint(scene, joint.add(new Vector3(0, (side * UNEVEN) / 3, 0)), this.node);
      this.arms.push(arm);
      limb(joint, arm, side, [[0.12, 1.423, 0.034, 0.045], [0.162, 1.388, 0.03, 0.058], [0.186, 1.277, 0.024, 0.054], [0.196, 1.135, 0.02, 0.048], [0.2, 0.975, 0.045, 0.042], [0.196, 0.842, 0.08, 0.034], [0.193, 0.762, 0.094, 0.036], [0.188, 0.673, 0.098, 0.024], [0.186, 0.62, 0.096, 0.006]]);
      const hip = new Vector3(side * hipX, hipY, 0);
      const leg = buildJoint(scene, hip, this.node);
      this.legs.push(leg);
      limb(hip, leg, side, [[0.08, 0.96, 0, 0.07], [0.085, 0.82, 0.002, 0.086], [0.09, 0.6, 0.008, 0.07], [0.093, 0.46, 0.004, 0.056], [0.098, 0.3, -0.01, 0.055], [0.102, 0.1, -0.006, 0.042], [0.104, 0.02, 0.01, 0.046]]);
    }
    this.meshes.push(this.body);
    this.roll();
  }

  bend(bend: Bend) {
    bendBody(this.body, SHADOW, bend);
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
    this.mat.setColor3("shine", (isRed ? RED : SHINE).scale(shows ? this.brightness * open * (0.45 + 0.55 * lit) : 0));
  }
}
