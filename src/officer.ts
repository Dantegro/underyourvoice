import { Color3, Constants, Effect, Matrix, Mesh, MeshBuilder, Ray, ShaderMaterial, SpotLight, StandardMaterial, TransformNode, Vector3, type AbstractMesh, type Scene } from "./babylon";
import { firstMet } from "./acoustics";
import { lightIn, type Room } from "./house";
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
/** How fast it follows where they're said to be, per second. Quick enough to keep up, slow enough to hide the gaps. */
const FOLLOWS = 11;
/** Matt, like everything else (notes/looks.md): a uniform that shines reads as plastic. */
const NAVY = "#0b0e13";
const SKIN = "#33281f";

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
  private readonly legs: TransformNode[];
  private readonly arms: TransformNode[];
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
  private swing = 0;
  private raised = 0;
  private litIn: Room | null | undefined = undefined;
  private nextRay = 0;
  private reach = REACH;
  private readonly was = new Vector3();
  /** True to begin with, so that the constructor's `show(false)` really hides them. */
  private shown = true;

  constructor(private world: World) {
    const { scene } = world;
    this.root = new TransformNode("officer", scene);
    const cloth = new StandardMaterial("officer", scene);
    cloth.diffuseColor = Color3.FromHexString(NAVY);
    cloth.specularColor = Color3.Black();
    const skin = new StandardMaterial("officer-skin", scene);
    skin.diffuseColor = Color3.FromHexString(SKIN);
    skin.specularColor = Color3.Black();

    const merged = (parts: Mesh[], name: string, material: StandardMaterial, parent: TransformNode) => {
      const mesh = Mesh.MergeMeshes(parts, true)!;
      mesh.name = name;
      mesh.material = material;
      mesh.parent = parent;
      mesh.isPickable = false;
      return mesh;
    };
    const part = (mesh: Mesh, at: [number, number, number], scale?: [number, number, number], tilt = 0) => {
      mesh.position.set(...at);
      if (scale) mesh.scaling.set(...scale);
      mesh.rotation.x = tilt;
      return mesh;
    };

    // A jacket to the hip over trousers, and a cap. Broad enough to be a man in a coat, not a stick.
    const torso = part(MeshBuilder.CreateCylinder("o", { height: 0.66, diameterTop: 0.46, diameterBottom: 0.4, tessellation: 12 }, scene), [0, 1.2, 0], [1, 1, 0.58]);
    const hips = part(MeshBuilder.CreateCylinder("o", { height: 0.16, diameterTop: 0.4, diameterBottom: 0.36, tessellation: 12 }, scene), [0, 0.86, 0], [1, 1, 0.62]);
    const neck = part(MeshBuilder.CreateCylinder("o", { height: 0.1, diameter: 0.12, tessellation: 8 }, scene), [0, 1.56, 0]);
    const cap = part(MeshBuilder.CreateCylinder("o", { height: 0.08, diameterTop: 0.25, diameterBottom: 0.22, tessellation: 12 }, scene), [0, 1.76, -0.01]);
    const brim = part(MeshBuilder.CreateBox("o", { width: 0.2, height: 0.012, depth: 0.09 }, scene), [0, 1.72, 0.12], undefined, 0.15);
    const body = merged([torso, hips, neck, cap, brim], "officer", cloth, this.root);
    const head = merged([part(MeshBuilder.CreateSphere("o", { diameter: 0.21, segments: 8 }, scene), [0, 1.65, 0.01], [0.9, 1.08, 1])], "officer-head", skin, this.root);

    const limb = (name: string, at: [number, number, number], length: number, width: number) => {
      const pivot = new TransformNode(name, scene);
      pivot.parent = this.root;
      pivot.position.set(...at);
      const mesh = part(MeshBuilder.CreateCylinder("o", { height: length, diameterTop: width, diameterBottom: width * 0.85, tessellation: 8 }, scene), [0, -length / 2, 0]);
      return { pivot, mesh: merged([mesh], name, cloth, pivot) };
    };
    const legL = limb("officer-leg", [-0.1, 0.86, 0], 0.86, 0.15);
    const legR = limb("officer-leg", [0.1, 0.86, 0], 0.86, 0.15);
    const armL = limb("officer-arm", [-0.25, 1.48, 0], 0.62, 0.11);
    const armR = limb("officer-arm", [0.25, 1.48, 0], 0.62, 0.11);
    this.legs = [legL.pivot, legR.pivot];
    this.arms = [armL.pivot, armR.pivot];

    // The flashlight in the right hand, held out along the arm.
    const torch = part(MeshBuilder.CreateCylinder("o", { height: 0.2, diameterTop: 0.05, diameterBottom: 0.04, tessellation: 8 }, scene), [0, -0.66, 0.02], undefined, 0);
    const held = merged([torch], "officer-torch", skin, armR.pivot);
    held.material = cloth;
    // Placed where the hand is each frame, in the world and not in the body, which leans and crouches.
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

    this.meshes = [body, head, legL.mesh, legR.mesh, armL.mesh, armR.mesh, held, this.beam, this.pool, this.glint];
    this.nodes = [this.root, this.lens, ...this.legs, ...this.arms];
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
    return this.meshes.slice(0, 7);
  }

  set pose(pose: Pose | null) {
    if (pose && !this.target) {
      // The first: straight there.
      this.eyes.set(...pose.p);
      this.yaw = pose.yaw;
      this.pitch = pose.pitch;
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

  update(dt: number) {
    const pose = this.target;
    this.show(pose !== null && !pose.gone && !pose.h);
    if (!pose || pose.gone || pose.h) return;
    const k = 1 - Math.exp(-dt * FOLLOWS);
    this.was.copyFrom(this.eyes);
    this.eyes.x += (pose.p[0] - this.eyes.x) * k;
    this.eyes.y += (pose.p[1] - this.eyes.y) * k;
    this.eyes.z += (pose.p[2] - this.eyes.z) * k;
    let turn = pose.yaw - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += turn * k;
    this.pitch += (pose.pitch - this.pitch) * k;
    this.down += (pose.down - this.down) * k;
    this.light += (pose.light - this.light) * Math.min(1, dt * 30);

    // Crouching bends them rather than shrinking them.
    const crouch = Math.min(1, this.down / 0.6);
    const feetY = this.eyes.y - EYES + this.down;
    const at = this.root.position;
    if (at.x !== this.eyes.x || at.z !== this.eyes.z || at.y !== feetY) at.set(this.eyes.x, feetY, this.eyes.z);
    if (this.root.rotation.y !== this.yaw) this.root.rotation.y = this.yaw;
    const squash = 1 - 0.32 * crouch;
    if (this.root.scaling.y !== squash) this.root.scaling.y = squash;

    // Walking: legs and the free arm swing, and each step is heard where it falls.
    const went = Math.hypot(this.eyes.x - this.was.x, this.eyes.z - this.was.z);
    const speed = went / Math.max(0.001, dt);
    this.swing += ((speed > 0.3 ? Math.min(1, speed / 1.4) : 0) - this.swing) * (1 - Math.exp(-dt * 8));
    this.walked += went;
    const phase = Math.sin((this.walked / STRIDE) * Math.PI);
    this.legs[0].rotation.x = 0.45 * this.swing * phase;
    this.legs[1].rotation.x = -0.45 * this.swing * phase;
    this.toStep -= went;
    if (this.toStep <= 0 && speed > 0.3) {
      this.toStep = STRIDE;
      this.world.audio.officerStep(this.feet, Math.min(1.5, speed / 1.4) * (crouch > 0.5 ? 0.45 : 1), pose.run);
    }
    // The radio comes up to the face, otherwise the left arm swings.
    this.raised += ((pose.radio ? 1 : 0) - this.raised) * (1 - Math.exp(-dt * 6));
    this.arms[0].rotation.x = -0.35 * this.swing * phase * (1 - this.raised) - 2.3 * this.raised;
    this.arms[0].rotation.z = -0.5 * this.raised;
    // The light is held out where they look.
    this.arms[1].rotation.x = -Math.PI / 2 + this.pitch * 0.9 + 0.25;

    this.lightTheRoom();
    this.aimBeam();
  }

  private lightTheRoom() {
    const room = this.world.isIndoors(this.feet) ? this.world.roomAt(this.feet) : null;
    if (room === this.litIn) return;
    this.litIn = room;
    for (const mesh of this.lit) lightIn(room, this.world.rooms, mesh);
  }

  private aimBeam() {
    const strength = this.light;
    const isOn = strength > 0.02;
    this.beam.setEnabled(isOn);
    // The glint too, or it stays lit where the hand was when the light went off.
    this.glint.setEnabled(isOn);
    if (!isOn) {
      if (this.lamp.intensity !== 0) this.lamp.intensity = 0;
      return this.pool.setEnabled(false);
    }
    // From the hand: a little right of the eyes and below them.
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const from = new Vector3(this.eyes.x + 0.25 * c + 0.2 * s, this.eyes.y - 0.35, this.eyes.z - 0.25 * s + 0.2 * c);
    const aim = new Vector3(s * Math.cos(this.pitch), -Math.sin(this.pitch), c * Math.cos(this.pitch));
    this.lens.position.copyFrom(from);
    this.lens.rotation.set(this.pitch, this.yaw, 0);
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
