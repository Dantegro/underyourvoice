import { Color3, Effect, Matrix, Mesh, MeshBuilder, ShaderMaterial, StandardMaterial, TransformNode, Vector3, Vector4, type Scene } from "./babylon";
import { bendBody, bent, buildBody, buildJoint, buildLimb, CRANE_FROM, HEAD_FORWARD, MODEL_HEAD, UNEVEN, type Bend, type Build, type Light, type Ring } from "./bend";

/**
 * Somebody's outline and not much more (2026-12-01): a head that runs into its shoulders as under a hood, shoulders that slope
 * away rather than square off, and a body that narrows as it goes down and is lost before the knee. It had a person's build,
 * shoulders squared at 40 cm, a pinched neck and a round head on it, and in a lit room that was a man cut out of black card.
 * The line of the head and shoulders is kept: with less, it was a stain.
 *
 * Below the hem it's one column, not two legs (2026-12-06): two thin legs with daylight between them, side on, were a stalk on two
 * pins, and what made it most a man. The column narrows a little toward the floor and is lost over the shins (`FROM_GROUND`).
 */
/**
 * From the waist up, the same whatever it wears. A neck a good deal narrower than the head on it, and a jaw and the breadth of
 * the ears above that (2026-12-11): with the neck as broad as the head, the head ran down into the shoulders as under a hood,
 * and from the front it was a monk's cowl in every lit doorway.
 */
const UPPER: Ring[] = [
  [1.16, 0.158, 0.112, 0.012],
  [1.28, 0.172, 0.116, 0.026],
  [1.37, 0.184, 0.116, 0.038],
  [1.43, 0.188, 0.11, 0.046],
  [1.465, 0.17, 0.1, 0.056],
  [1.49, 0.128, 0.09, 0.064],
  [1.512, 0.082, 0.074, 0.074],
  [1.535, 0.06, 0.062, 0.086],
  [1.565, 0.062, 0.07, 0.1],
  [1.6, 0.077, 0.082, 0.11],
  [1.64, 0.082, 0.085, 0.113],
  [1.68, 0.079, 0.083, 0.111],
  // A crown as round as a head's: narrowing to a point over its last 4 cm, from the front it was a cowl, and a reaper.
  [1.712, 0.069, 0.074, 0.108],
  [1.735, 0.052, 0.057, 0.106],
  [1.749, 0.03, 0.034, 0.105],
  [1.755, 0.008, 0.01, 0.104],
];
/**
 * What it wears, from its build and so from who it was (`Frame.garment`), below the waist: always nine rings, so one body can
 * change into another. Each has a hem a little wider than what's under it, and the hem is ragged (`hem` in the shader): a
 * straight edge round the bottom of it was a cutout's. Under the hem, one column, never two legs (2026-12-06).
 */
export type Garment = "coat" | "gown" | "jacket";
const LOWER: Record<Garment, Ring[]> = {
  // Something that hangs to the knee: what it always wore until each case's had its own.
  coat: [
    [0.02, 0.108, 0.096, 0.004],
    [0.14, 0.11, 0.098, 0.002],
    [0.28, 0.114, 0.1, 0],
    [0.42, 0.118, 0.1, 0],
    [0.535, 0.122, 0.1, 0],
    [0.58, 0.156, 0.12, 0],
    [0.74, 0.153, 0.117, 0],
    [0.88, 0.155, 0.116, 0],
    [1.02, 0.152, 0.11, 0.002],
  ],
  // A nightdress, or a long one: narrow at the chest and full at the hem, down to the shins.
  gown: [
    [0.02, 0.09, 0.08, 0.004],
    [0.14, 0.094, 0.084, 0.004],
    [0.295, 0.1, 0.088, 0.004],
    [0.34, 0.158, 0.13, 0.006],
    [0.5, 0.15, 0.122, 0.004],
    [0.62, 0.145, 0.115, 0.002],
    [0.76, 0.142, 0.11, 0],
    [0.9, 0.141, 0.108, 0],
    [1.02, 0.143, 0.106, 0.002],
  ],
  // A work jacket or a cardigan to the hip, and trousers under it.
  jacket: [
    [0.02, 0.1, 0.09, 0.006],
    [0.14, 0.102, 0.092, 0.004],
    [0.3, 0.106, 0.094, 0.002],
    [0.46, 0.11, 0.096, 0],
    [0.62, 0.116, 0.098, 0],
    [0.78, 0.124, 0.1, 0],
    [0.9, 0.132, 0.104, 0],
    [0.95, 0.165, 0.122, 0.002],
    [1.04, 0.16, 0.116, 0.004],
  ],
};
/** Where each hem is, up its body, and how much of the usual tail it keeps (`FROM_GROUND`), so a long hem isn't smoke. */
export const HEMS: Record<Garment, { at: number; tail: number }> = { coat: { at: 0.58, tail: 1 }, gown: { at: 0.34, tail: 0.6 }, jacket: { at: 0.95, tail: 1 } };
const RINGS: Ring[] = [...LOWER.coat, ...UPPER];
/**
 * Read in half a second as somebody, and as wrong (2026-12-08). The hood made the front a monk and the side a slug: its shoulders
 * now hold their line higher and turn in quickly, to a neck a little narrower than a smaller head, and the head and shoulders come
 * forward of the body as somebody's do who's been looking at you a long time. Not pinched or squared as in November (a man cut
 * out of card), and the head no further forward than about 15 cm (11 before), once `DEPTH` has it: further, from the side, it was a hook.
 */
const SHADOW: Build = { rings: RINGS, neck: [1.48, 1.58], neckForward: 0.07, shoulder: [0.19, 1.43, 0.045], head: MODEL_HEAD, headForward: HEAD_FORWARD, craneFrom: CRANE_FROM };
const HIP = [0.082, 0.88];
/** Arms and legs, as points along them from the joint down: across, up, forward, thickness. */
type Path = [number, number, number, number][];
// To the wrist: the hand is its own (`HAND`).
const ARM: Path = [[0.13, 1.42, 0.05, 0.05], [0.17, 1.38, 0.046, 0.057], [0.187, 1.29, 0.036, 0.053], [0.189, 1.13, 0.026, 0.046], [0.187, 0.97, 0.042, 0.039], [0.184, 0.83, 0.07, 0.031], [0.181, 0.745, 0.082, 0.024], [0.179, 0.7, 0.084, 0.02], [0.178, 0.684, 0.085, 0.017]];
/**
 * Hands (2026-12-11). Its arms thinned to points where hands would be, and that, more than anything, made it a reaper: nothing
 * about it could be a person's. These are long, about a fifth longer than a hand should be, flat, and hang still against its
 * legs with the palm turned a little back, as nobody's hangs. The fingers are run together into two, and a thumb: drawn apart,
 * five of them were a model's, and a cartoon's at a distance.
 *
 * Each piece along it from the wrist, flat across the palm: down, forward, thickness at each point; then how flat the hand is,
 * how far it's turned back, and where its wrist is on the body.
 */
interface Hand {
  pieces: { path: [number, number, number][]; thick: number[] }[];
  flat: number;
  turned: number;
  wrist: [number, number, number];
  scale: number;
}
const HAND_PIECES: Hand["pieces"] = [
  // Palm.
  { path: [[0, 0.01, 0], [0, -0.05, 0.004], [0, -0.095, 0.006]], thick: [0.024, 0.036, 0.033] },
  // The first two fingers, and the last two, each run into one.
  { path: [[0, -0.085, 0.014], [0, -0.15, 0.019], [0, -0.2, 0.013], [0, -0.228, 0.004]], thick: [0.017, 0.014, 0.0095, 0.004] },
  { path: [[0, -0.085, -0.015], [0, -0.14, -0.017], [0, -0.182, -0.012], [0, -0.203, -0.007]], thick: [0.015, 0.012, 0.008, 0.003] },
  // Thumb, down and forward.
  { path: [[0.004, -0.025, 0.028], [0.006, -0.065, 0.044], [0.006, -0.098, 0.045]], thick: [0.013, 0.01, 0.004] },
];
const HAND: Hand = { pieces: HAND_PIECES, flat: 0.42, turned: 0.4, wrist: [0.178, 0.69, 0.085], scale: 1 };
const LEG: Path = [[0.06, 0.96, 0, 0.06], [0.058, 0.82, 0.002, 0.064], [0.056, 0.6, 0.006, 0.055], [0.054, 0.46, 0.004, 0.048], [0.052, 0.3, -0.004, 0.045], [0.05, 0.1, -0.002, 0.04], [0.05, 0.02, 0.006, 0.04]];

/**
 * Somebody small (2026-12-08): what it was, if it was the child, or what it wears to pass for one. About 1.2 m, at its own size
 * rather than the grown one's made smaller: the head is big for the body and stands clear of narrow shoulders, a smock or
 * nightdress to the knee with the hem a little out, two thin legs under it, and the same smoke. Neither a boy nor a girl: there's no hair, which made the grown one a
 * film's ghost, and nothing to say which. Its face is drawn where the grown one's is (`uvLift`), so the same eyes are a child's.
 */
const CHILD_RINGS: Ring[] = [
  [0.02, 0.058, 0.05, 0.004],
  [0.1, 0.06, 0.052, 0.002],
  [0.2, 0.062, 0.054, 0],
  [0.3, 0.066, 0.056, 0],
  [0.36, 0.08, 0.064, 0],
  [0.4, 0.118, 0.09, 0],
  [0.46, 0.114, 0.088, 0],
  [0.56, 0.106, 0.082, 0],
  [0.66, 0.102, 0.078, 0],
  [0.74, 0.104, 0.077, 0.002],
  [0.81, 0.112, 0.078, 0.006],
  [0.865, 0.128, 0.08, 0.012],
  [0.9, 0.134, 0.079, 0.016],
  [0.925, 0.124, 0.074, 0.02],
  [0.945, 0.092, 0.062, 0.024],
  [0.962, 0.056, 0.05, 0.028],
  [0.98, 0.052, 0.05, 0.03],
  [1.0, 0.064, 0.064, 0.033],
  [1.03, 0.076, 0.078, 0.036],
  [1.07, 0.082, 0.086, 0.038],
  [1.11, 0.083, 0.088, 0.038],
  [1.15, 0.078, 0.084, 0.037],
  [1.18, 0.066, 0.072, 0.035],
  [1.202, 0.042, 0.048, 0.034],
  [1.214, 0.008, 0.01, 0.034],
];
/** Its eyes in its own model, which the grown one's face is drawn at once lifted by `uvLift`. */
const CHILD_EYES = 1.1;
const CHILD: Build = { rings: CHILD_RINGS, neck: [0.945, 0.99], neckForward: 0.026, shoulder: [0.124, 0.89, 0.016], head: CHILD_EYES, headForward: 0.038, craneFrom: 0.78, uvLift: 1.646 - CHILD_EYES };
const CHILD_HIP = [0.04, 0.5];
// To mid-thigh, thin: a child's arms, hanging straight.
const CHILD_ARM: Path = [[0.09, 0.89, 0.018, 0.034], [0.116, 0.865, 0.016, 0.036], [0.127, 0.8, 0.012, 0.033], [0.129, 0.69, 0.01, 0.029], [0.128, 0.59, 0.018, 0.025], [0.126, 0.51, 0.028, 0.019], [0.124, 0.478, 0.031, 0.014], [0.1235, 0.466, 0.032, 0.012]];
// The same hands, smaller, and as long for a child as the grown one's are for it.
const CHILD_HAND: Hand = { ...HAND, wrist: [0.1235, 0.472, 0.032], scale: 0.6 };
// Two thin legs under the hem, the one thing about it that's most a child's: a grown one's made it a man, a child's make it small.
const CHILD_LEG: Path = [[0.04, 0.5, 0, 0.034], [0.04, 0.4, 0.002, 0.03], [0.039, 0.3, 0.004, 0.026], [0.038, 0.16, 0, 0.024], [0.038, 0.03, 0.01, 0.024]];

/** Which of the two bodies, and what goes with it. */
export interface Kind {
  build: Build;
  hip: number[];
  arm: Path;
  leg: Path;
  hand: Hand;
  /** How often its eyes catch the light, and how bright they are then. */
  shines: number;
  shine: Color3;
}
export const GROWN: Kind = { build: SHADOW, hip: HIP, arm: ARM, leg: LEG, hand: HAND, shines: 0.22, shine: new Color3(0.2, 0.2, 0.185) };
// The small one's eyes are pale and catch the light far more often: what's remembered of it is two white points low in a doorway.
export const SMALL: Kind = { build: CHILD, hip: CHILD_HIP, arm: CHILD_ARM, leg: CHILD_LEG, hand: CHILD_HAND, shines: 0.7, shine: new Color3(0.27, 0.27, 0.26) };
/** For what's measured up its body (`Figure.show`'s `tail`): less than its height to the grown one's, so its legs show. */
export const SMALL_SHARE = 0.4;

/** How often there's anything of a face, how much of one, and how often its eyes catch the light when there's light to see by. */
const FACES = 0.44;
const FACE = [0.35, 1];
/** Their shine, in linear light, is the kind's: dull, and red when it's far gone. */
const RED = new Color3(0.26, 0.03, 0.02);
/**
 * As it takes them, its eyes are wet, and what's in them is their own flashlight: two small hard points of it in dark hollows,
 * as somebody's eyes are in a torch beam at arm's length (2026-12-11). Red points there were a film's, and the one image every
 * catch shared.
 */
const WET = new Color3(0.62, 0.58, 0.5);
/** Less light on it than this is dark, when they're all there is to make out. */
const DARK = 0.12;
/** How far apart they are, how high, and how big, in metres. */
const APART = [0.026, 0.034];
const UP = [1.638, 1.654];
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
    // Clothes, or hair, or neither: only that nothing about its outline is smooth. Less on its hands, or they're lumps.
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
  // Where it's uneven, this time.
  uniform float odd;
  // Which piece of it this is: 0 its body, 1 an arm or leg, 2 a hand.
  uniform float part;
  // Up its body, where its hem is; below zero, none.
  uniform float hem;
  // How much of the light on it comes back where it catches its shape, in linear light.
  uniform float form;
  // Metres across a pixel of the picture, a metre away.
  uniform float pixel;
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
    // Puffs, not strands (2026-12-07): stretched nearly three times up its height, they hung down its head and hem like long hair.
    float wisp = noise(vPosition * vec3(5.0, 3.6, 5.0) - vec3(0.0, held * 0.06, 0.0)) - 0.5;
    float edge = smoothstep(0.03 * (1.0 - firm), mix(0.62 + 0.06 * gaze, 0.16, firm), facing + (rough * (1.0 + 0.8 * drift + 0.6 * glide) + wisp * 0.3) * (1.0 - 0.6 * firm));
    vec2 lost = tail + vec2(0.35, 0.3) * glide * step(0.0, tail.x);
    float low = smoothstep(lost.x, lost.y, vHeight + (churn + 0.5 * speck) * 0.4 * (lost.y - lost.x));
    float hand = step(1.5, part);
    float around = vUv.x * 6.2832;
    // Its hem is ragged (2026-12-11): torn up into it here and hanging there, so what's under it shows through, and the outline
    // round the bottom of it is broken. Only its body has one.
    float rag = noise(vec3(cos(around) * 4.0, sin(around) * 4.0, odd)) * 0.075 + noise(vec3(cos(around) * 11.0, sin(around) * 11.0, odd + 5.0)) * 0.04 - 0.05;
    low *= 1.0 - step(part, 0.5) * step(hem - 0.045, vHeight) * step(vHeight, hem + rag);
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
    // Where the light catches its shape (2026-12-11): the tops of its shoulders and head take what comes from above, what faces
    // the beam a little, and its edges a dull sheen as worn wool has, broken by folds that hang from the shoulders. Never enough to
    // make it grey: the most of it is a twentieth of a pale wall's. With one flat value it was a void cut out of the room.
    vec3 n = normalize(vNormal);
    float catches = 0.25 * facing * facing + 0.75 * pow(max(n.y, 0.0), 2.0) + 0.6 * pow(1.0 - facing, 3.0);
    float fold = noise(vec3(cos(around) * 3.4, sin(around) * 3.4, vHeight * 2.2 + odd));
    fold = mix(1.0, 0.25 + 1.5 * fold, smoothstep(1.45, 1.25, vHeight) * (1.0 - hand) * step(part, 0.5));
    tone += vec3(1.0, 0.95, 0.88) * form * lit * catches * fold * (0.6 + 0.8 * blotch);

    // Across and up the front of its head, in metres, and no finer than it would have been filmed.
    vec2 p = vec2((vUv.x - 0.75) * 0.58, vUv.y);
    vec2 q = p + (vec2(noise(vec3(p * 60.0, held * 0.4)), noise(vec3(p * 60.0, 9.0 + held * 0.4))) - 0.5) * 0.026;
    q = mix(q, floor(q * 130.0) / 130.0, 0.6);
    float front = smoothstep(0.25, 0.7, facing);
    float pale = blob(q, vec2(0.0, 1.628), vec2(0.046, 0.07));
    float hollow = blob(q, vec2(features.y, features.x), vec2(0.023, 0.017)) + blob(q, vec2(-features.y, features.x - 0.005), vec2(0.025, 0.02));
    float mouth = blob(q, vec2(0.005, 1.576), vec2(0.016, 0.02));
    // The nearer it is, the less of one.
    float face = mix(0.3, 1.0, smoothstep(0.9, 3.2, distance(eye, vPosition))) * pale * max(0.0, 1.0 - 1.05 * hollow - 0.9 * mouth) * features.w * front;
    // Past its usual most, when it has them (TAKES_FACE in search.ts), it's pale with no light on it: their beam stutters
    // out as it comes, and the face is what's left to see.
    float taken = clamp(features.w - 1.0, 0.0, 1.0);
    tone += vec3(0.0078, 0.0071, 0.006) * face * max(0.03 + 0.97 * lit, 0.5 * taken) * (1.0 + 5.0 * taken) * (1.0 + 0.5 * speck);
    // Its hands are paler than the rest of it, as anybody's are against dark clothes: the one thing about it plainly a person's.
    // As it takes them, as pale as its face.
    tone += vec3(0.0034, 0.0031, 0.0028) * hand * (0.15 + 0.85 * max(lit, 0.5 * taken)) * (0.55 + 0.45 * facing) * (1.0 + 4.0 * taken) * (0.6 + 0.8 * blotch);

    // Far off they're kept big enough to be seen at all: four pixels across at the least, whatever the picture's sharpness
    // (2026-12-11). Kept to a share of the distance, they were a pixel, and flickered as it swayed, and were gone when Pace
    // lowered the sharpness. Wet, as it takes them, they're smaller and harder, points of light rather than glows.
    float size = max(features.z * (1.0 - 0.45 * taken), 1.7 * pixel * distance(eye, vPosition));
    float shines = blob(p, vec2(features.y, features.x), vec2(size)) + 0.8 * blob(p, vec2(-features.y, features.x - 0.005), vec2(size));
    shines = smoothstep(0.25, mix(0.9, 0.5, taken), shines) * front * low * fade * (1.0 - 0.4 * gaze) * (1.0 - hand);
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
  /** Its own, since what it wears below the waist can change (`wear`). */
  readonly build: Build;
  /** Its hands, and its arms and legs, by the meshes they are, for what's drawn differently on each (`part` in the shader). */
  readonly hands = new Set<Mesh>();
  readonly limbs = new Set<Mesh>();
  /** Up its body, where its hem is; none on somebody small, whose smock was never ragged. */
  hem = -1;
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
    readonly kind: Kind = GROWN,
    /** Another body's, so both are the one material and only one shader is ever worked out. */
    mat?: ShaderMaterial,
  ) {
    this.build = { ...kind.build, rings: [...kind.build.rings] };
    this.node = buildJoint(scene, Vector3.Zero(), parent);
    this.mat =
      mat ??
      new ShaderMaterial("shadowForm", scene, "shadowForm", {
        attributes: ["position", "normal", "uv"],
        uniforms: ["world", "viewProjection", "eye", "time", "odd", "lumpy", "fade", "tail", "gaze", "firm", "drift", "glide", "presence", "rim", "centre", "upright", "alive", "lit", "grain", "shine", "features", "goofy", "fogColor", "fogDensity", "part", "hem", "form", "pixel"],
        needAlphaBlending: true,
      });
    this.body = buildBody(scene, this.build, this.node, this.mat);
    const limb = (joint: Vector3, at: TransformNode, side: number, path: Path) => {
      const mesh = buildLimb(scene, joint, at, this.mat, path.map(([x, y, z]) => new Vector3(side * x, y, z)), path.map((p) => p[3]));
      this.limbs.add(mesh);
      this.meshes.push(mesh);
    };
    const [shoulderX, shoulderY, shoulderZ] = this.build.shoulder;
    const [hipX, hipY] = kind.hip;
    for (const side of [-1, 1]) {
      // A few fingers too long: enough to be wrong, not enough to be sure of. Coming out from under its shoulder and hanging against
      // its sides, as in something that hangs to the knee (2026-11-29): from the top of the shoulder, with daylight between arm and
      // waist, they looked fixed on.
      const joint = new Vector3(side * shoulderX, shoulderY, shoulderZ);
      const arm = buildJoint(scene, joint.add(new Vector3(0, (side * UNEVEN) / 3, 0)), this.node);
      this.arms.push(arm);
      // Thin and run into its sides, gone toward where hands would be (2026-12-01): arms of their own, a hand's width round, were
      // much of what made it a man.
      // Longer since 2026-12-08, with its height, and a fifth thicker: ending a hand above the knee they were spindly, insect's arms.
      limb(joint, arm, side, kind.arm);
      const hand = buildHand(scene, kind.hand, side, joint, arm, this.mat);
      this.hands.add(hand);
      this.meshes.push(hand);
      const hip = new Vector3(side * hipX, hipY, 0);
      const leg = buildJoint(scene, hip, this.node);
      this.legs.push(leg);
      // Inside the column, so that walking shows only as it shifting, not as legs (2026-12-06).
      limb(hip, leg, side, kind.leg);
    }
    this.meshes.push(this.body);
    if (!mat) {
      this.mat.setFloat("goofy", 0);
      this.mat.setFloat("lumpy", 1);
    }
    this.roll();
  }

  /** What it wears below the waist, from now on. Only the grown one changes. */
  wear(garment: Garment) {
    if (this.kind !== GROWN) return;
    this.build.rings.splice(0, LOWER[garment].length, ...LOWER[garment]);
    this.hem = HEMS[garment].at;
    bendBody(this.body, this.build, this.bendNow);
  }

  /** Which piece of it a mesh is, for the shader: 0 its body, 1 an arm or leg, 2 a hand. */
  partOf(mesh: Mesh) {
    return this.hands.has(mesh) ? 2 : this.limbs.has(mesh) ? 1 : 0;
  }

  bend(bend: Bend) {
    this.bendNow = bend;
    bendBody(this.body, this.build, bend);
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
      const eye = head(MeshBuilder.CreateSphere("goofy-eye", { diameter: 0.075, segments: 10 }, scene), white, 1.665, side * 0.042, 0.08, 0.11);
      eye.scaling.z = 0.6;
      const pupil = wear(MeshBuilder.CreateSphere("goofy-pupil", { diameter: 0.036, segments: 8 }, scene), black, eye);
      pupil.position.z = 0.42;
      pupil.scaling.z = 0.5;
      this.pupils.push(pupil);
    }
    head(MeshBuilder.CreateSphere("goofy-nose", { diameter: 0.05, segments: 10 }, scene), red, 1.61, 0, 0.095, 0.112);
    head(MeshBuilder.CreateCylinder("goofy-hat", { height: 0.24, diameterTop: 0, diameterBottom: 0.13, tessellation: 16 }, scene), yellow, 1.855, 0, 0, 0.1, 0.25);
    head(MeshBuilder.CreateSphere("goofy-pompom", { diameter: 0.05, segments: 8 }, scene), red, 1.985, 0.03, 0, 0.1);
    this.arms.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      const glove = wear(MeshBuilder.CreateSphere("goofy-glove", { diameter: 0.1, segments: 10 }, scene), white, arm);
      glove.position.set(side * 0.202, 0.62, 0.096).subtractInPlace(arm.position);
      glove.scaling.set(0.8, 1.1, 0.7);
      this.gloves.push(glove);
    });
    this.placeHeadwear();
  }

  private placeHeadwear() {
    const { turn, crane } = this.bendNow;
    for (const { mesh, y, across, ahead, forward, tip } of this.onHead) {
      mesh.position.copyFrom(bent(this.build, y, across, ahead, forward, this.bendNow));
      mesh.rotation.set(0, turn, -crane * 0.9 - tip * 0.3);
    }
  }

  roll() {
    const face = Math.random() < FACES ? roll(FACE) : 0;
    this.looks = [roll(UP), roll(APART), roll(SIZE), face, Math.random() * 20, Math.random() < this.kind.shines ? 1 : 0, roll([0.6, 1])];
  }

  /** What `roll` gave it: features, oddness, whether its eyes shine and how brightly. Set so a guest's is the host's. */
  get looks() {
    return this.rolled;
  }

  set looks(looks: number[]) {
    const [up, apart, size, face, odd, shines, brightness] = looks;
    this.rolled = [...looks];
    this.mat.setVector4("features", new Vector4(up, apart, size, face));
    this.mat.setFloat("odd", odd);
    this.shines = shines === 1;
    this.brightness = brightness;
  }

  private rolled: number[] = [];

  light({ open, isRed, lit }: Light) {
    const shows = this.hasEyes || this.shines || isRed || lit < DARK;
    // More of a face than it ever has otherwise is its having them (`TAKES_FACE` in search.ts), which a guest's game is told too.
    const isTaking = (this.rolled[3] ?? 0) > 1;
    const color = isRed ? RED : isTaking ? WET : this.kind.shine;
    this.mat.setColor3("shine", color.scaleToRef(shows ? (isTaking ? 1 : this.brightness) * open * (0.45 + 0.55 * lit) : 0, this.shine));
  }
}

/** One hand, from its pieces, put where the wrist is on the body and hung from the arm, as its arm's own tube is. */
function buildHand(scene: Scene, hand: Hand, side: number, joint: Vector3, arm: TransformNode, mat: ShaderMaterial) {
  const pieces = hand.pieces.map(({ path, thick }) =>
    MeshBuilder.CreateTube("figure-hand", { path: path.map(([x, y, z]) => new Vector3(side * x, y, z)), radiusFunction: (i) => thick[i], tessellation: 10, cap: Mesh.CAP_ALL }, scene),
  );
  const mesh = Mesh.MergeMeshes(pieces, true, true)!;
  mesh.name = "figure-hand";
  // Flat across the palm, turned a little back, and as big as its body: in the body's own heights, as its arms are, so what's
  // drawn by height up its body (its tail, its hem) is right on it.
  const [x, y, z] = hand.wrist;
  mesh.bakeTransformIntoVertices(Matrix.Scaling(hand.flat * hand.scale, hand.scale, hand.scale).multiply(Matrix.RotationY(side * hand.turned)).multiply(Matrix.Translation(side * x, y, z)));
  mesh.parent = arm;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.position.copyFrom(joint).scaleInPlace(-1);
  return mesh;
}
