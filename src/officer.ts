import { Color3, Constants, Effect, Matrix, Mesh, MeshBuilder, Ray, ShaderMaterial, SpotLight, StandardMaterial, TransformNode, Vector3, VertexBuffer, type AbstractMesh, type Scene } from "./babylon";
import { firstMet } from "./acoustics";
import { lightAt } from "./backdrop";
import type { Patch } from "./cast";
import { lightIn, type Room } from "./house";
import { tremor } from "./nerves";
import type { World } from "./world";

/** Where another officer is, as their game sends it about fifteen times a second. */
export interface Pose {
  /** Their eyes. */
  p: [number, number, number];
  yaw: number;
  pitch: number;
  /** How far crouching has their eyes down. */
  down: number;
  /** How bright their flashlight is, 0..1. */
  light: number;
  run: boolean;
  /** On the radio, with it up at their face. */
  radio: boolean;
  /** Lost time, or out of the house for good: nothing of them shows, and the ghost lets them be. */
  gone: boolean;
  /**
   * Hidden: which of `world.hides`, whether they're in yet, how loud they're breathing, holding it, breaths so far, the last one
   * in, seconds there, strain. Nothing of them shows, and the ghost goes by this as by a player's own hiding (`pursuit.ts`).
   */
  h?: number[];
  /** Their radio is switched off: nothing comes out of it where they are. */
  off?: boolean;
  /** 0..1, how frightened they are, as it shows: their light shakes, and they breathe hard. */
  n?: number;
}

/** Eye height standing, as the player's collision box makes it. */
const EYES = 1.7;
/** Metres a step, and how much of a step a run is. */
const STRIDE = 0.72;
/** How far the beam goes before it's lost in the dark, and half its spread, in radians. */
const REACH = 9;
const SPREAD = 0.3;
/** How bright the shaft, the patch it makes and the lens are, at their brightest: the house is lit very low, and the picture's curve is fitted to that, so a little is a lot. */
const BEAM = 0.012;
const POOL = 0.35;
const GLINT = 0.5;
/** Seconds between seeing again which rooms their light reaches: what's in a room changes as things are carried about. */
const LIGHTS_AGAIN = 0.5;

// Light of its own, added to what's behind it, in linear colour like the rest. A standard material's alpha did nothing to it.
Effect.ShadersStore.officerLightVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 viewProjection;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec2 vUV;
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vPosition = p.xyz;
    vNormal = mat3(world) * normal;
    vLocal = position;
    vUV = uv;
    gl_Position = viewProjection * p;
  }`;
Effect.ShadersStore.officerLightFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform float power;
  uniform float shape;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec2 vUV;
  void main() {
    float light;
    if (shape < 0.5) {
      // The shaft: brightest at the lens and gone before its end, and faint where it's seen edge on, which is all air.
      float along = clamp(vLocal.z, 0.0, 1.0);
      float face = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
      light = pow(1.0 - along, 2.2) * face * face;
    } else {
      // A soft round patch, from its middle out, with no edge.
      float r = length(vUV - 0.5) * 2.0;
      light = exp(-r * r * 3.0) * (1.0 - smoothstep(0.7, 1.0, r));
    }
    gl_FragColor = vec4(vec3(1.0, 0.9, 0.76) * power * light, 1.0);
  }`;

function lightMaterial(scene: Scene, name: string, shape: number) {
  const mat = new ShaderMaterial(name, scene, "officerLight", { attributes: ["position", "normal", "uv"], uniforms: ["world", "viewProjection", "eye", "power", "shape"], needAlphaBlending: true });
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setFloat("shape", shape);
  mat.setFloat("power", 0);
  mat.onBindObservable.add(() => mat.getEffect()?.setVector3("eye", scene.activeCamera!.globalPosition));
  return mat;
}
// Their outline as it's lost in the dark (`murk`): a dark, broken fringe where they're seen edge on, coarse like the figure's, so that
// far off or unlit another officer's shape comes apart as its does. Hashed without sine, which the desktop app gets wrong.
Effect.ShadersStore.officerMurkVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  uniform mat4 world;
  uniform mat4 viewProjection;
  varying vec3 vPosition;
  varying vec3 vNormal;
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vPosition = p.xyz;
    vNormal = mat3(world) * normal;
    gl_Position = viewProjection * p;
  }`;
Effect.ShadersStore.officerMurkFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform float murk;
  uniform float time;
  varying vec3 vPosition;
  varying vec3 vNormal;
  float hash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
    float rim = pow(1.0 - facing, 1.6);
    // In steps, as the figure sways by steps, and never smooth along its edge.
    float broken = hash(floor(vPosition * 13.0 + vec3(0.0, floor(time * 6.0) * 0.37, 0.0)));
    gl_FragColor = vec4(vec3(0.0), clamp(murk * rim * (0.25 + 0.95 * broken), 0.0, 1.0));
  }`;

/** Only when it changes: setting a position, rotation or scaling counts as moving it, and has shadows drawn again. */
function set<T extends object, K extends keyof T>(on: T, key: K, value: T[K]) {
  if (on[key] !== value) on[key] = value;
}

/** 0 below `edge[0]`, 1 above `edge[1]`, smoothly between. */
function smooth([from, to]: number[], value: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** How fast it follows where they're said to be, per second. Quick enough to keep up, slow enough to hide the gaps. */
const FOLLOWS = 11;
/** How far their head turns before their body comes round after it, in radians, and how fast it does when they walk. */
const HEAD_TURNS = 0.75;
const BODY_FOLLOWS = 3;
/**
 * Matt, like everything else (notes/looks.md): a uniform that shines reads as plastic. Dark on purpose: in a dark house another
 * officer standing still is hard to tell from what else might stand there, which is worth keeping.
 */
const NAVY = "#0b0e13";
const SKIN = "#271d15";
const LEATHER = "#050506";
const BRASS = "#2a2216";
/** Hips, thigh and shin, in metres. Two parts to a leg, so a crouch bends the knees instead of squashing them. */
const HIP = 0.92;
const THIGH = 0.46;
const SHIN = 0.46;
/** From the hips to the eyes, which a crouch leans forward over once the knees have given what they can. */
const SPINE = 0.78;
const KNEES_GIVE = 0.42;
/**
 * How far they're lost in the dark (2026-12-01): what the eye loses first at night is colour, then the small things, then a
 * clean edge. Unlit and far off, the cap's brim, the belt's holster and radio sink in, their colours go to black and their outline
 * breaks up like the figure's. Lit, or near, they're plainly somebody in uniform. Moving, their walk still gives them away,
 * which the figure's doesn't (notes/multiplayer.md, The other officer).
 */
const MURK_LIGHT = [0.03, 0.3];
const MURK_FAR = [2.5, 9];
const MURK_NEAR = 0.35;
const MURK_FOLLOWS = 2;
/** How much of the brim and the belt's things are left, fully lost, and how dark their colours go. */
const DETAIL_LEFT = 0.25;
const DARKEST = 0.3;
/** How far the light shakes in frightened hands, in radians. */
const SHAKES = 0.035;

/**
 * Another officer, seen by the one who isn't them (notes/multiplayer.md, The other officer). Made in code like everything
 * else. Indoors their flashlight is a light like one's own, with the same beam, so that what they light is lit as they see it
 * lit. It casts no shadows, which would be a second picture of the house every frame, so it only lights what's in the room
 * they're in and the room its beam lands in (a lamp's own list, as lamps do): through a wall it would light the far side.
 * A faint shaft and the lens are drawn on top. Outdoors, where nothing is in a room's list, it's the shaft and a soft patch.
 */
export class Officer {
  readonly meshes: Mesh[];
  /** Everything of theirs that moves, for `mirror.ts` to leave alone: each game works out its own view of them. */
  readonly nodes: TransformNode[];
  /** Their eyes, as last drawn. */
  readonly eyes = new Vector3();
  private readonly root: TransformNode;
  private readonly hips: TransformNode;
  private readonly torso: TransformNode;
  private readonly head: TransformNode;
  private readonly brim: TransformNode;
  private readonly gear: TransformNode;
  private readonly thighs: TransformNode[];
  private readonly knees: TransformNode[];
  private readonly shoulders: TransformNode[];
  private readonly elbows: TransformNode[];
  /** The end of their flashlight, where the light comes from. */
  private readonly tip: TransformNode;
  /** What's lit like anything else: them, as the room's lamp and the lights reaching it light them. */
  private readonly body: Mesh[];
  private readonly cloth: StandardMaterial;
  private readonly murkMat: ShaderMaterial;
  private readonly fringe: Mesh[];
  /** 0..1, how far they're lost in the dark to whoever's looking. */
  private murk = 0;
  private murkShown = -1;
  /** Just come into view: how lost in the dark they are is taken at once, not eased into. */
  private murkSnaps = true;
  private bodyYaw = 0;
  private breath = 0;
  private nerves = 0;
  /** Its steps aren't heard here: the ghost in a guest's shape, put on for them, is still moved in the host's game. */
  quiet = false;
  /** What lights things where they are: the lamps of rooms next door, through the doorways (`Cast.patches`). */
  patches: (room: Room) => Patch[] = () => [];
  private readonly lens: TransformNode;
  private readonly beam: Mesh;
  private readonly pool: Mesh;
  /** The lens, seen from in front: their light in your eyes. */
  private readonly glint: Mesh;
  private readonly glintMat: ShaderMaterial;
  /** Their flashlight, as a light. Off until somebody's playing together, so that alone no shader has it. */
  private readonly lamp: SpotLight;
  private readonly full: number;
  private lighting: Room[] = [];
  private lightsAll = false;
  private nextLit = 0;
  private landsIn: Room | null = null;
  private readonly beamMat: ShaderMaterial;
  private readonly poolMat: ShaderMaterial;
  private poolPower = 0;
  private target: Pose | null = null;
  private yaw = 0;
  private pitch = 0;
  private down = 0;
  private light = 0;
  private walked = 0;
  private toStep = STRIDE;
  private strideLength = STRIDE;
  private stridePhase = 0;
  private swing = 0;
  private raised = 0;
  private crouch = 0;
  private litIn: Room | null | undefined = undefined;
  private nextRay = 0;
  private reach = REACH;
  private readonly was = new Vector3();
  /** True to begin with, so that the constructor's `show(false)` really hides them. */
  private shown = true;

  constructor(private world: World) {
    const { scene } = world;
    this.root = new TransformNode("officer", scene);
    // One material, the colours in the vertices: a mesh for each part that moves and no more, since each is a draw.
    const cloth = (this.cloth = new StandardMaterial("officer", scene));
    cloth.diffuseColor = Color3.White();
    cloth.specularColor = Color3.Black();

    type Three = [number, number, number];
    const node = (name: string, parent: TransformNode, at: Three) => {
      const n = new TransformNode(name, scene);
      n.parent = parent;
      n.position.set(...at);
      return n;
    };
    const merged = (name: string, parent: TransformNode, parts: Mesh[]) => {
      const mesh = Mesh.MergeMeshes(parts, true)!;
      mesh.name = name;
      mesh.material = cloth;
      mesh.parent = parent;
      mesh.isPickable = false;
      return mesh;
    };
    const part = (mesh: Mesh, colour: string, at: Three, scale?: Three, tilt?: Three) => {
      mesh.position.set(...at);
      if (scale) mesh.scaling.set(...scale);
      if (tilt) mesh.rotation.set(...tilt);
      const c = Color3.FromHexString(colour);
      const colours = new Float32Array(mesh.getTotalVertices() * 4);
      for (let i = 0; i < colours.length; i += 4) colours.set([c.r, c.g, c.b, 1], i);
      mesh.setVerticesData(VertexBuffer.ColorKind, colours);
      return mesh;
    };
    const tube = (colour: string, at: Three, height: number, top: number, bottom: number, depth = 1, tilt?: Three) =>
      part(MeshBuilder.CreateCylinder("o", { height, diameterTop: top, diameterBottom: bottom, tessellation: 14 }, scene), colour, at, [1, 1, depth], tilt);
    const box = (colour: string, at: Three, [width, height, depth]: Three, tilt?: Three) => part(MeshBuilder.CreateBox("o", { width, height, depth }, scene), colour, at, undefined, tilt);
    const ball = (colour: string, at: Three, diameter: number, scale?: Three) => part(MeshBuilder.CreateSphere("o", { diameter, segments: 10 }, scene), colour, at, scale);

    // Hips, then the body over them, which leans; the head on the body, which turns ahead of it.
    this.hips = node("officer-hips", this.root, [0, HIP, 0]);
    this.torso = node("officer-torso", this.hips, [0, 0, 0]);
    this.head = node("officer-head", this.torso, [0, 0.72, 0]);
    this.brim = node("officer-brim", this.head, [0, 0.118, 0.098]);
    this.gear = node("officer-gear", this.torso, [0, 0.1, 0]);

    // A shirt over the chest, belted at the waist with a duty belt, shoulders that round off, a collar, and a badge and a
    // radio's microphone on the chest. Built like somebody, not a tube.
    const trunk = merged("officer", this.torso, [
      tube(NAVY, [0, 0, 0], 0.2, 0.37, 0.34, 0.62),
      tube(LEATHER, [0, 0.1, 0], 0.055, 0.4, 0.4, 0.64),
      tube(NAVY, [0, 0.38, 0], 0.5, 0.45, 0.37, 0.56),
      ball(NAVY, [-0.19, 0.56, 0], 0.15, [1, 0.85, 1]),
      ball(NAVY, [0.19, 0.56, 0], 0.15, [1, 0.85, 1]),
      tube(NAVY, [0, 0.645, 0.005], 0.05, 0.16, 0.2, 0.9),
      tube(SKIN, [0, 0.69, 0.01], 0.08, 0.11, 0.12),
      box(BRASS, [-0.105, 0.44, 0.119], [0.045, 0.055, 0.01]),
      box(BRASS, [0.1, 0.43, 0.118], [0.06, 0.014, 0.008]),
      box(LEATHER, [-0.14, 0.53, 0.112], [0.04, 0.06, 0.03]),
    ]);
    // What hangs off the belt and breaks up the line of the hips: the holster and its grip, the radio and its aerial, pouches.
    const belt = merged("officer-gear", this.gear, [
      box(LEATHER, [0.205, -0.07, 0.01], [0.065, 0.2, 0.09]),
      box(LEATHER, [0.205, 0.06, -0.01], [0.04, 0.07, 0.05], [0.3, 0, 0]),
      box(LEATHER, [-0.205, -0.02, -0.03], [0.05, 0.13, 0.07]),
      tube(LEATHER, [-0.205, 0.12, -0.045], 0.16, 0.01, 0.014),
      box(LEATHER, [0.08, -0.01, 0.135], [0.05, 0.07, 0.035]),
      box(LEATHER, [-0.08, -0.01, 0.135], [0.05, 0.07, 0.035]),
      box(LEATHER, [0, -0.01, -0.135], [0.09, 0.06, 0.035]),
    ]);
    // A face with nothing to make out on it but a nose and ears, and a peaked cap: the crown wider than the band.
    const head = merged("officer-head", this.head, [
      ball(SKIN, [0, 0.08, 0.005], 0.21, [0.9, 1.1, 1.02]),
      box(SKIN, [0, 0.055, 0.105], [0.03, 0.045, 0.03]),
      ball(SKIN, [-0.095, 0.07, 0], 0.05, [0.4, 1, 0.7]),
      ball(SKIN, [0.095, 0.07, 0], 0.05, [0.4, 1, 0.7]),
      tube(LEATHER, [0, 0.135, 0.005], 0.045, 0.2, 0.198),
      tube(NAVY, [0, 0.19, 0], 0.07, 0.27, 0.205, 1.05),
      box(BRASS, [0, 0.17, 0.113], [0.03, 0.035, 0.01]),
    ]);
    const visor = merged("officer-brim", this.brim, [box(LEATHER, [0, 0, 0.04], [0.19, 0.012, 0.085], [0.32, 0, 0])]);

    // Legs in trousers and boots, bent at the knee.
    this.thighs = [];
    this.knees = [];
    const legs: Mesh[] = [];
    for (const side of [-1, 1]) {
      const thigh = node("officer-thigh", this.hips, [0.095 * side, 0, 0]);
      const knee = node("officer-knee", thigh, [0, -THIGH, 0]);
      legs.push(merged("officer-thigh", thigh, [tube(NAVY, [0, -THIGH / 2, 0], THIGH, 0.165, 0.125)]));
      legs.push(merged("officer-shin", knee, [tube(NAVY, [0, -0.19, 0], 0.38, 0.125, 0.11), tube(LEATHER, [0, -0.35, 0], 0.06, 0.11, 0.115), box(LEATHER, [0, -0.41, 0.035], [0.105, 0.1, 0.26])]));
      this.thighs.push(thigh);
      this.knees.push(knee);
    }
    // Arms bent at the elbow: a hand on the left, and in the right the flashlight, a long one, held as police hold them.
    this.shoulders = [];
    this.elbows = [];
    const arms: Mesh[] = [];
    for (const side of [-1, 1]) {
      const shoulder = node("officer-shoulder", this.torso, [0.215 * side, 0.555, 0]);
      const elbow = node("officer-elbow", shoulder, [0, -0.3, 0]);
      arms.push(merged("officer-arm", shoulder, [tube(NAVY, [0, -0.15, 0], 0.3, 0.115, 0.095)]));
      const fore = [tube(NAVY, [0, -0.13, 0], 0.26, 0.09, 0.08)];
      if (side < 0) fore.push(box(SKIN, [0, -0.31, 0.01], [0.035, 0.09, 0.08]));
      else fore.push(box(SKIN, [0, -0.3, 0], [0.06, 0.07, 0.07]), tube(LEATHER, [0, -0.33, 0], 0.24, 0.036, 0.032), tube(LEATHER, [0, -0.46, 0], 0.05, 0.055, 0.04));
      arms.push(merged("officer-forearm", elbow, fore));
      this.shoulders.push(shoulder);
      this.elbows.push(elbow);
    }
    this.tip = node("officer-tip", this.elbows[1], [0, -0.49, 0]);
    this.body = [trunk, belt, head, visor, ...legs, ...arms];

    // The fringe their outline comes apart into, in the dark: over the body, the head and the legs.
    this.murkMat = new ShaderMaterial("officer-murk", scene, "officerMurk", { attributes: ["position", "normal"], uniforms: ["world", "viewProjection", "eye", "murk", "time"], needAlphaBlending: true });
    this.murkMat.backFaceCulling = true;
    this.murkMat.disableDepthWrite = true;
    this.murkMat.setFloat("murk", 0);
    this.murkMat.onBindObservable.add(() => {
      const effect = this.murkMat.getEffect();
      effect?.setVector3("eye", scene.activeCamera!.globalPosition);
      effect?.setFloat("time", this.world.clock.time);
    });
    const shell = (parent: TransformNode, mesh: Mesh, at: Three, scale: Three = [1, 1, 1]) => {
      mesh.parent = parent;
      mesh.position.set(...at);
      mesh.scaling.set(...scale);
      mesh.material = this.murkMat;
      mesh.isPickable = false;
      return mesh;
    };
    const capsule = (height: number, radius: number) => MeshBuilder.CreateCapsule("officer-murk", { height, radius, tessellation: 12, subdivisions: 2 }, scene);
    this.fringe = [
      shell(this.torso, capsule(0.9, 0.26), [0, 0.32, 0], [1, 1, 0.62]),
      shell(this.head, MeshBuilder.CreateSphere("officer-murk", { diameter: 0.33, segments: 8 }, scene), [0, 0.11, 0]),
      ...this.thighs.map((t) => shell(t, capsule(0.56, 0.11), [0, -0.23, 0])),
      ...this.knees.map((k) => shell(k, capsule(0.52, 0.09), [0, -0.22, 0])),
    ];

    // Placed at the end of their flashlight each frame.
    this.lens = new TransformNode("officer-lens", scene);

    // A shaft, faint in the middle of the air and fading out to its sides and its far end.
    const cone = MeshBuilder.CreateCylinder("officer-beam", { height: 1, diameterTop: 0.05, diameterBottom: 2 * Math.tan(SPREAD), tessellation: 20, cap: Mesh.NO_CAP }, scene);
    cone.bakeTransformIntoVertices(Matrix.Translation(0, -0.5, 0).multiply(Matrix.RotationX(-Math.PI / 2)));
    this.beam = cone;
    this.beam.parent = this.lens;
    this.beam.isPickable = false;
    this.beamMat = lightMaterial(scene, "officer-beam", 0);
    this.beam.material = this.beamMat;

    this.pool = MeshBuilder.CreateDisc("officer-pool", { radius: 0.5, tessellation: 24 }, scene);
    this.pool.isPickable = false;
    this.poolMat = lightMaterial(scene, "officer-pool", 1);
    this.pool.material = this.poolMat;

    this.glint = MeshBuilder.CreatePlane("officer-glint", { size: 0.3 }, scene);
    this.glint.parent = this.lens;
    this.glint.billboardMode = Mesh.BILLBOARDMODE_ALL;
    this.glint.isPickable = false;
    this.glintMat = lightMaterial(scene, "officer-glint", 1);
    this.glint.material = this.glintMat;

    // The same light as the player's own, beam and all, so the two can't be told apart by how they light a wall.
    const own = world.player.flashlight;
    this.full = own.intensity || 1.45;
    this.lamp = new SpotLight("officer-flashlight", Vector3.Zero(), new Vector3(0, 0, 1), own.angle, own.exponent, scene);
    this.lamp.diffuse = own.diffuse.clone();
    this.lamp.specular = this.lamp.diffuse;
    this.lamp.range = own.range;
    this.lamp.projectionTexture = own.projectionTexture;
    this.lamp.projectionTextureLightNear = own.projectionTextureLightNear;
    this.lamp.projectionTextureLightFar = own.projectionTextureLightFar;
    this.lamp.intensity = 0;
    this.lamp.includedOnlyMeshes = [this.beam];
    this.lamp.setEnabled(false);

    this.meshes = [...this.body, ...this.fringe, this.beam, this.pool, this.glint];
    this.nodes = [this.root, this.hips, this.torso, this.head, this.brim, this.gear, ...this.thighs, ...this.knees, ...this.shoulders, ...this.elbows, this.tip, this.lens];
    this.show(false);
  }

  /** Somebody's playing together: from now on their flashlight is a light. Never switched off again, which would be new shaders in play. */
  lightUp() {
    this.lamp.setEnabled(true);
  }

  /**
   * While it's loading: their light on everything, so that every shader is worked out with it as well as without. After
   * that, a mesh coming into its light or going out of it only changes to a shader that's already there.
   */
  set reachesAll(all: boolean) {
    this.lightsAll = all;
    this.lamp.includedOnlyMeshes = all ? [] : [this.beam];
    this.lighting = [];
  }

  /** What's lit by the room they're in, so that a lamp lights them and `sight.ts` draws them only where that room is seen. */
  private get lit() {
    return this.body;
  }

  set pose(pose: Pose | null) {
    if (pose && !this.target) {
      // The first: straight there.
      this.eyes.set(...pose.p);
      this.yaw = pose.yaw;
      this.pitch = pose.pitch;
      // Their body faces where they look, and they're as lost in the dark as they are here, not as they were where last seen.
      this.bodyYaw = pose.yaw;
      this.murkSnaps = true;
    }
    this.target = pose;
  }

  get pose() {
    return this.target;
  }

  /** Where their feet are. */
  get feet() {
    return this.root.position;
  }

  /** Hidden or gone the last frame, so the next pose is taken as it is. */
  private wasAway = true;

  update(dt: number) {
    const pose = this.target;
    this.show(pose !== null && !pose.gone && !pose.h);
    if (!pose || pose.gone || pose.h) {
      this.wasAway = true;
      return;
    }
    // Back from hiding, or far from where they were last seen (a door gone through while the line stalled): put there at once.
    // Eased, they glided out of the wardrobe and through the walls between.
    const far = (pose.p[0] - this.eyes.x) ** 2 + (pose.p[2] - this.eyes.z) ** 2 > 2.5 ** 2;
    const k = this.wasAway || far ? 1 : 1 - Math.exp(-dt * FOLLOWS);
    this.wasAway = false;
    this.was.copyFrom(this.eyes);
    // Put there isn't walked there: no steps heard on the way.
    if (k === 1) this.was.set(pose.p[0], pose.p[1], pose.p[2]);
    this.eyes.x += (pose.p[0] - this.eyes.x) * k;
    this.eyes.y += (pose.p[1] - this.eyes.y) * k;
    this.eyes.z += (pose.p[2] - this.eyes.z) * k;
    let turn = pose.yaw - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += turn * k;
    this.pitch += (pose.pitch - this.pitch) * k;
    this.down += (pose.down - this.down) * k;
    this.light += (pose.light - this.light) * Math.min(1, dt * 30);

    this.nerves += ((pose.n ?? 0) - this.nerves) * Math.min(1, dt * 3);
    const crouch = Math.min(1, this.down / 0.6);

    // Walking: legs and the free arm swing, and each step is heard where it falls.
    const went = Math.hypot(this.eyes.x - this.was.x, this.eyes.z - this.was.z);
    const speed = went / Math.max(0.001, dt);
    this.swing += ((speed > 0.3 ? Math.min(1, speed / 1.4) : 0) - this.swing) * (1 - Math.exp(-dt * 8));
    this.walked += went;
    // Longer strides running and short ones crouched, eased between: at one length the legs spun when they ran. The phase is
    // added up step by step so that a change of length doesn't jump the legs.
    const length = STRIDE * (pose.run ? 1.6 : 1) * (1 - 0.35 * crouch);
    this.strideLength += (length - this.strideLength) * (1 - Math.exp(-dt * 4));
    this.stridePhase += (went / this.strideLength) * Math.PI;
    const stride = this.stridePhase;
    const phase = Math.sin(stride);
    this.toStep -= went;
    if (this.toStep <= 0 && speed > 0.3 && !this.quiet) {
      this.toStep = this.strideLength;
      this.world.audio.officerStep(this.feet, Math.min(1.5, speed / 1.4) * (crouch > 0.5 ? 0.45 : 1), pose.run);
    }

    // The head goes where they look; the body comes round after it, once it's turned too far or they walk.
    let ahead = Math.atan2(Math.sin(this.yaw - this.bodyYaw), Math.cos(this.yaw - this.bodyYaw));
    if (Math.abs(ahead) > HEAD_TURNS) this.bodyYaw += ahead - Math.sign(ahead) * HEAD_TURNS;
    this.bodyYaw += (ahead = Math.atan2(Math.sin(this.yaw - this.bodyYaw), Math.cos(this.yaw - this.bodyYaw))) * Math.min(1, dt * BODY_FOLLOWS * (0.3 + this.swing));
    ahead = Math.atan2(Math.sin(this.yaw - this.bodyYaw), Math.cos(this.yaw - this.bodyYaw));
    set(this.root.rotation, "y", this.bodyYaw);

    // Crouching bends the knees, then leans them forward over them. The hips go back so the head stays over where they are.
    // Their eyes further down than kneeling puts them is their legs gone, on their back (`collapse.ts`): bent as if kneeling,
    // and tipped back from the feet, propped up.
    const lying = Math.min(1, Math.max(0, (this.down - 0.8) / 0.44));
    const tipped = 1.2 * lying;
    set(this.root.rotation, "x", -tipped);
    const bent = Math.min(this.down, 0.74);
    // The feet go where the eyes end up where they are: under them standing, out in front lying back.
    const tall = EYES - bent;
    const out = tall * Math.sin(tipped);
    const at = this.root.position;
    const [x, y, z] = [this.eyes.x + Math.sin(this.bodyYaw) * out, this.eyes.y - tall * Math.cos(tipped), this.eyes.z + Math.cos(this.bodyYaw) * out];
    if (at.x !== x || at.y !== y || at.z !== z) at.set(x, y, z);
    const drop = Math.min(KNEES_GIVE, bent * 0.75);
    const lean = Math.acos(Math.max(0, 1 - Math.max(0, bent - drop) / SPINE)) + 0.07 * this.nerves;
    // The feet stay where they stand with the hips back: the legs reach forward from the hips to them, bent at the knee.
    const back = 0.7 * SPINE * Math.sin(lean);
    const high = THIGH + SHIN - drop;
    const reach = Math.atan2(back, high);
    const bend = Math.acos(Math.min(1, Math.hypot(back, high) / (THIGH + SHIN)));
    // Breathing: slow, and quick and deep when they're frightened or have run.
    this.breath += dt * (1.6 + 3.5 * this.nerves + (pose.run ? 2.5 : 0));
    const breathing = (0.012 + 0.02 * this.nerves) * Math.sin(this.breath);
    set(this.hips.position, "y", HIP - drop);
    set(this.hips.position, "z", -back);
    set(this.torso.rotation, "x", lean + breathing + 0.04 * this.swing);
    set(this.head.rotation, "x", this.pitch * 0.75 - lean - breathing);
    set(this.head.rotation, "y", ahead);
    for (const [i, side] of [1, -1].entries()) {
      const step = side * phase;
      set(this.thighs[i].rotation, "x", -reach - bend - 0.45 * this.swing * step);
      set(this.knees[i].rotation, "x", 2 * bend + 0.6 * this.swing * Math.max(0, side * Math.cos(stride)));
    }

    // The radio comes up to the face, otherwise the left arm swings, a little bent.
    this.raised += ((pose.radio ? 1 : 0) - this.raised) * (1 - Math.exp(-dt * 6));
    const free = 1 - this.raised;
    set(this.shoulders[0].rotation, "x", 0.35 * this.swing * phase * free - 0.55 * this.raised);
    set(this.shoulders[0].rotation, "y", 0.45 * this.raised);
    set(this.shoulders[0].rotation, "z", -0.06 * free - 0.45 * this.raised);
    set(this.elbows[0].rotation, "x", -(0.15 + 0.25 * this.swing) * free - 2.25 * this.raised);
    // The light held in front of the chest, elbow down by their side and the forearm along where they look, shaking as their
    // hands do. Held out at arm's length it was a signpost.
    const shake = tremor(this.world.clock.time, this.nerves, 1, 3);
    set(this.shoulders[1].rotation, "x", -(0.55 - 0.3 * this.pitch) + SHAKES * shake.y);
    set(this.shoulders[1].rotation, "y", -0.25 + ahead * 0.85 + SHAKES * shake.x);
    set(this.shoulders[1].rotation, "z", 0.08);
    set(this.elbows[1].rotation, "x", -(1.1 - 0.5 * this.pitch));

    this.loseInTheDark(dt);
    this.lightTheRoom();
    this.aimBeam(shake);
  }

  /** How far they're lost in the dark to whoever's looking, and what of them that takes. */
  private loseInTheDark(dt: number) {
    const eye = this.world.scene.activeCamera?.globalPosition;
    if (!eye) return;
    const head = this.head.getAbsolutePosition();
    // The light on the side of them that's seen: a doorway's light at their back leaves their front dark, a shape cut out of it.
    const near = head.add(eye.subtract(head).normalize().scale(Math.min(1, 0.5 * Vector3.Distance(eye, head))));
    const light = lightAt(this.world, near, this.patches);
    const unlit = 1 - smooth(MURK_LIGHT, light);
    const far = smooth(MURK_FAR, Vector3.Distance(eye, head));
    this.murk += (unlit * (MURK_NEAR + (1 - MURK_NEAR) * far) - this.murk) * (this.murkSnaps ? 1 : Math.min(1, dt * MURK_FOLLOWS));
    this.murkSnaps = false;
    const murk = Math.round(this.murk * 100) / 100;
    if (murk === this.murkShown) return;
    this.murkShown = murk;
    this.murkMat.setFloat("murk", murk);
    for (const mesh of this.fringe) mesh.setEnabled(murk > 0.02);
    // The small things go first: the brim back into the cap, the belt's things into the belt.
    const left = 1 - (1 - DETAIL_LEFT) * murk;
    set(this.brim.scaling, "z", left);
    set(this.gear.scaling, "x", 0.85 + 0.15 * left);
    set(this.gear.scaling, "z", 0.85 + 0.15 * left);
    set(this.gear.scaling, "y", left);
    // And their colours toward black.
    const dark = 1 - (1 - DARKEST) * murk;
    this.cloth.diffuseColor.set(dark, dark, dark);
  }

  private lightTheRoom() {
    const room = this.world.isIndoors(this.feet) ? this.world.roomAt(this.feet) : null;
    if (room === this.litIn) return;
    this.litIn = room;
    for (const mesh of this.lit) lightIn(room, this.world.rooms, mesh);
  }

  private aimBeam(shake: { x: number; y: number }) {
    const strength = this.light;
    const isOn = strength > 0.02;
    this.beam.setEnabled(isOn);
    // The glint too, or it stays lit where the hand was when the light went off.
    this.glint.setEnabled(isOn);
    if (!isOn) {
      if (this.lamp.intensity !== 0) this.lamp.intensity = 0;
      return this.pool.setEnabled(false);
    }
    // From the end of the flashlight in their hand, where they look, as their hands shake it.
    const [yaw, pitch] = [this.yaw + SHAKES * shake.x, this.pitch + SHAKES * shake.y];
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    // Each from its parent's, which is only worked out again as the frame is drawn.
    for (const n of [this.root, this.hips, this.torso, this.shoulders[1], this.elbows[1]]) n.computeWorldMatrix(true);
    const from = this.tip.computeWorldMatrix(true).getTranslation();
    const aim = new Vector3(s * Math.cos(pitch), -Math.sin(pitch), c * Math.cos(pitch));
    this.lens.position.copyFrom(from);
    this.lens.rotation.set(pitch, yaw, 0);
    const now = this.world.clock.time;
    let hit = null;
    if (now >= this.nextRay) {
      this.nextRay = now + 1 / 20;
      hit = firstMet(new Ray(from, aim, REACH), this.world.solid, (m) => m.isEnabled() && !this.meshes.includes(m as Mesh));
      this.reach = hit?.hit ? Math.max(0.2, hit.distance) : REACH;
      const landed = hit?.pickedPoint ? hit.pickedPoint.subtract(aim.scale(0.15)) : null;
      this.landsIn = landed && this.world.isIndoors(landed) ? this.world.roomAt(landed) : null;
      // Indoors the light itself lands on things: the patch is only for where no room's list has what it lands on.
      if (this.litIn) this.pool.setEnabled(false);
      else if (hit?.hit && hit.pickedPoint) {
        const normal = hit.getNormal(true) ?? aim.scale(-1);
        const size = Math.max(0.25, 2 * this.reach * Math.tan(SPREAD) * 0.9);
        this.pool.position.copyFrom(hit.pickedPoint).addInPlace(normal.scale(0.015));
        this.pool.lookAt(this.pool.position.subtract(normal));
        this.pool.scaling.setAll(size);
        this.pool.setEnabled(true);
        // Spread over more, each part of it is dimmer.
        this.poolPower = POOL * Math.min(1, 1.2 / Math.max(0.6, this.reach * 0.45));
      } else this.pool.setEnabled(false);
    }
    this.beam.scaling.setAll(this.reach);
    // Through their setters: a spot light's beam is only worked out again when they're set, not when what they hold changes.
    this.lamp.position = from;
    this.lamp.direction = aim;
    const level = this.full * strength;
    if (this.lamp.intensity !== level) this.lamp.intensity = level;
    this.lightRooms(now);
    // Pointed at you, it's in your eyes; from the side, only the lens shows.
    const eye = this.world.scene.activeCamera?.globalPosition;
    const toEye = eye ? eye.subtract(from) : aim;
    const distance = Math.max(0.3, toEye.length());
    const facing = Math.max(0, Vector3.Dot(aim, toEye.normalize()));
    // A shaft is seen from outside it. From in it there's only the light in your eyes, which the glint is: the cone all round
    // the view lit the whole picture.
    const inside = Math.min(1, Math.max(0, (facing - Math.cos(1.7 * SPREAD)) / (Math.cos(0.9 * SPREAD) - Math.cos(1.7 * SPREAD))));
    // The house is lit very low, and the picture's curve is fitted to it: a little added is a lot.
    this.beamMat.setFloat("power", BEAM * strength * (1 - inside));
    this.glintMat.setFloat("power", strength * GLINT * (0.04 + 0.96 * facing ** 6 * Math.min(1, 3 / distance)));
    this.glint.scaling.setAll(0.35 + 0.65 * facing ** 8);
    this.poolMat.setFloat("power", this.poolPower * strength);
  }

  /** Their light reaches what's in their room and in the room its beam lands in, as those rooms' lamps do. */
  private lightRooms(now: number) {
    if (this.lightsAll || now < this.nextLit) return;
    this.nextLit = now + LIGHTS_AGAIN;
    const rooms = [...new Set([this.litIn, this.landsIn])].filter((r): r is Room => !!r);
    const lit = new Set<AbstractMesh>(rooms.flatMap((r) => r.light.includedOnlyMeshes));
    lit.add(this.beam);
    const before = this.lamp.includedOnlyMeshes;
    // Only when it's different: setting it has every mesh look again at which lights reach it.
    if (rooms.length === this.lighting.length && rooms.every((r, i) => r === this.lighting[i]) && before.length === lit.size && before.every((m) => lit.has(m))) return;
    this.lighting = rooms;
    this.lamp.includedOnlyMeshes = [...lit];
  }

  private show(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    if (!on) this.lamp.intensity = 0;
    this.root.setEnabled(on);
    this.lens.setEnabled(on);
    this.pool.setEnabled(on && this.pool.isEnabled());
  }
}
