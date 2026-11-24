import { Color3, Effect, Mesh, MeshBuilder, Scene, ShaderMaterial, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { drawTexture } from "./textures";

/** How high its head is above its feet, standing. */
export const HEAD_HEIGHT = 1.6;
/** How far its head hangs in front of its feet. */
export const HEAD_FORWARD = 0.12;
/** Its head is never quite straight. */
export const CROOKED = 0.16;
/** How far its head goes sideways at full crane. */
const CRANE_REACH = 0.3;
const CRANE_FROM = 1.15;
const AROUND = 24;

/** Height, half width, half depth and how far forward, from the ground up. One unbroken shape, so nothing shows a joint. */
const RINGS = [
  [0, 0.11, 0.1, 0],
  [0.3, 0.13, 0.11, 0],
  [0.6, 0.155, 0.13, 0],
  [0.82, 0.18, 0.145, 0],
  [0.98, 0.17, 0.14, 0.01],
  [1.12, 0.195, 0.15, 0.02],
  [1.23, 0.24, 0.155, 0.03],
  [1.31, 0.255, 0.15, 0.05],
  [1.37, 0.235, 0.14, 0.065],
  [1.41, 0.18, 0.13, 0.08],
  [1.445, 0.12, 0.115, 0.09],
  [1.48, 0.092, 0.108, 0.1],
  [1.52, 0.1, 0.115, 0.11],
  [1.58, 0.122, 0.138, 0.122],
  [1.65, 0.126, 0.144, 0.125],
  [1.72, 0.11, 0.125, 0.122],
  [1.77, 0.075, 0.09, 0.12],
  [1.8, 0.004, 0.004, 0.12],
];

Effect.ShadersStore.figureVertexShader = `
  precision highp float;
  attribute vec3 position;
  attribute vec3 normal;
  uniform mat4 world;
  uniform mat4 viewProjection;
  uniform float feet;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying float vHeight;
  void main() {
    vec4 p = world * vec4(position, 1.0);
    vPosition = p.xyz;
    vNormal = normalize(mat3(world) * normal);
    vHeight = p.y - feet;
    gl_Position = viewProjection * p;
  }`;

// Black right through, thinning to nothing at the edges and toward the ground, and never quite still.
Effect.ShadersStore.figureFragmentShader = `
  precision highp float;
  uniform vec3 eye;
  uniform float time;
  uniform float fade;
  uniform float ground;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying float vHeight;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(eye - vPosition)));
    float churn = noise(vPosition * 9.0 + vec3(0.0, -time * 0.7, time * 0.3));
    float edge = smoothstep(0.1, 0.72, facing + (churn - 0.5) * 0.3);
    float low = mix(1.0, smoothstep(0.0, 1.05, vHeight + (churn - 0.5) * 0.35), ground);
    gl_FragColor = vec4(0.0, 0.0, 0.0, edge * low * fade);
  }`;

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
  private crane = 0;

  constructor(scene: Scene) {
    this.root = new TransformNode("figure", scene);

    this.mat = new ShaderMaterial("figure", scene, "figure", {
      attributes: ["position", "normal"],
      uniforms: ["world", "viewProjection", "eye", "time", "fade", "feet", "ground"],
      needAlphaBlending: true,
    });
    this.mat.backFaceCulling = true;
    this.mat.setFloat("fade", 1);
    this.mat.setFloat("ground", 1);
    let time = 0;
    this.mat.onBindObservable.add(() => {
      time += scene.getEngine().getDeltaTime() / 1000;
      this.mat.setFloat("time", time);
      this.mat.setFloat("feet", this.root.position.y);
      this.mat.setVector3("eye", scene.activeCamera!.globalPosition);
    });

    this.body = MeshBuilder.CreateRibbon("figure-body", { pathArray: this.paths(0), closePath: true, updatable: true }, scene);
    this.body.parent = this.root;
    this.body.material = this.mat;
    this.body.isPickable = false;
    // Its bounds don't follow its bending.
    this.body.alwaysSelectAsActiveMesh = true;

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

  /** `grounded` thins it out toward the floor, for when its feet would show. */
  show({ murk = false, grounded = true } = {}) {
    this.root.setEnabled(true);
    this.murk.setEnabled(murk);
    this.mat.setFloat("ground", grounded ? 1 : 0);
    this.fade(1);
  }

  hide() {
    this.root.setEnabled(false);
    this.grip.setEnabled(false);
    this.pose();
  }

  /** 1 is as solid as it gets. */
  fade(level: number) {
    this.mat.setFloat("fade", level);
    this.murk.visibility = level;
  }

  /** Turns to face along a horizontal direction. */
  face(direction: Vector3) {
    this.root.rotation.y = Math.atan2(direction.x, direction.z);
  }

  /** `lean` tips it sideways from the feet and `crane` bends its neck, both toward its own right. */
  pose(lean = 0, crane = 0) {
    this.root.rotation.z = -lean;
    if (crane === this.crane) return;
    this.crane = crane;
    MeshBuilder.CreateRibbon("figure-body", { pathArray: this.paths(crane), closePath: true, instance: this.body });
  }

  /** Where its head is. */
  get head() {
    const r = this.root.rotation;
    const x = this.crane * CRANE_REACH;
    const right = Math.cos(r.z) * x - Math.sin(r.z) * HEAD_HEIGHT;
    const up = Math.sin(r.z) * x + Math.cos(r.z) * HEAD_HEIGHT;
    const p = this.root.position;
    return new Vector3(
      p.x + Math.cos(r.y) * right + Math.sin(r.y) * HEAD_FORWARD,
      p.y + up,
      p.z - Math.sin(r.y) * right + Math.cos(r.y) * HEAD_FORWARD,
    );
  }

  /** Puts its fingers around an edge, pointing along `across`. */
  holdEdge(at: Vector3, across: Vector3) {
    this.grip.position.copyFrom(at);
    this.grip.rotation.y = Math.atan2(-across.z, across.x);
    this.grip.setEnabled(true);
  }

  /** Rings up the body, the upper ones pushed sideways and tilted as it cranes. */
  private paths(crane: number) {
    return RINGS.map(([y, width, depth, forward]) => {
      const t = Math.max(0, (y - CRANE_FROM) / (HEAD_HEIGHT - CRANE_FROM));
      const aside = crane * CRANE_REACH * Math.min(1.2, t * t);
      const tilt = crane * 0.9 * Math.min(1, t);
      return Array.from({ length: AROUND }, (_, i) => {
        const a = (i / AROUND) * Math.PI * 2;
        const x = Math.cos(a) * width;
        return new Vector3(aside + x * Math.cos(tilt), y - x * Math.sin(tilt) - Math.abs(crane) * 0.06 * t, forward + Math.sin(a) * depth);
      });
    });
  }
}
