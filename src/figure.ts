import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector2, Vector3 } from "./babylon";
import { bowed, CRANE_REACH, HEAD_FORWARD, MODEL_HEAD, TALLER } from "./bend";
import type { Clock } from "./clock";
import { drawTexture } from "./drawn";
import { ShadowForm } from "./shadowForm";

export { CROWN, HEAD_FORWARD, HEAD_HEIGHT } from "./bend";
/** Its head is never quite straight. */
export const CROOKED = 0.16;
/** Outside a window it's bigger: a tenth taller, and broader than that, so that it's a big man and not a thin tall thing. */
export const AT_WINDOW_STATURE = 1.1;
export const AT_WINDOW_GIRTH = 1.14;
/** Its head's never quite toward whoever it's looking at: how far off, and how far it hangs, in radians. */
const ASKANCE = [0.12, 0.5];
const HANGS = [0.02, 0.18];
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
/** How many of its own pixels there are up the picture, and the least of the picture's that each can be. */
const PIXELS = 320;
const FINEST = 2;
/**
 * Metres to a step, how far its legs go, in radians, how fast it has to be going for that, and how fast is being moved. Its legs go
 * too little for how fast it goes, so that it glides a little, and its arms don't swing at all: what people say of them afterwards.
 */
const STEP = 0.7;
const SWINGS = 0.22;
const FULL_STRIDE = 0.7;
const MOVED = 6;
/** Times a second it's moved, walking: fewer than everything else is. */
const HELD = 1 / 10;
/** How much there is of the murk around it. */
const MURK = 0.4;

/** How much of it shows, in metres up its body: nothing below the first, all of it above the second. */
export type Tail = [number, number];
/** Thins out toward the floor, where its feet would be. */
export const FROM_GROUND: Tail = [0.02, 0.55];
/** Head and shoulders, with nothing under them: the line of the shoulders is what makes it somebody. */
export const HEAD_ONLY: Tail = [1.1, 1.36];
export const ALL: Tail = [-2, -1];

const roll = ([min, max]: number[]) => min + Math.random() * (max - min);

/** The ghost's visible form. Hidden until the ghost shows itself. */
export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  private readonly form: ShadowForm;
  /** Murk around it, so that even a good look doesn't settle anything. */
  private murk: Mesh;
  /** Fingers around the edge of a doorway, for peeking. */
  private grip: TransformNode;
  private bend = { crane: 0, turn: 0, bow: 0 };
  /** 1 when it's being looked straight at, and has been for a moment. */
  private gaze = 0;
  /** How solid it is to its edges, 0..1, and how little it comes apart. */
  private firm = 0;
  /** It doesn't sway, or come apart, or move at all but as it's told. */
  private isStill = false;
  private isRed = false;
  private open = 1;
  private light = 0;
  /** How far its head is from facing straight ahead, and how far it hangs, when nothing says otherwise. */
  private askance = 0.3;
  private hangs = 0.1;
  /** How far its arms are held out. */
  private held = [0, 0];
  /** Where it was last frame. Null when it's only just come. */
  private was: Vector3 | null = null;
  private readonly last = new Vector3();
  private readonly ahead = new Vector3();
  private walked = 0;
  private stride = 0;
  private nextStep = 0;
  /** Testing: a cartoon of itself. */
  private goofy = false;

  constructor(
    private scene: Scene,
    private clock: Clock,
  ) {
    this.root = new TransformNode("figure", scene);
    this.form = new ShadowForm(scene, this.root);
    this.stature = 1;
    const { mat, meshes } = this.form;
    this.meshes.push(...meshes);
    mat.setFloat("fade", 1);
    mat.setVector2("tail", new Vector2(...FROM_GROUND));
    mat.onBindObservable.add(() => {
      // Straight to the shader, since by now the material's own values for this frame have already gone.
      const effect = mat.getEffect()!;
      effect.setFloat("time", clock.time);
      effect.setFloat("gaze", this.gaze);
      effect.setFloat("firm", this.firm);
      effect.setFloat("alive", this.isStill ? 0 : 1);
      effect.setFloat("lit", this.light);
      effect.setFloat("grain", Math.max(FINEST, scene.getEngine().getRenderHeight() / PIXELS));
      effect.setVector3("eye", scene.activeCamera!.globalPosition);
    });

    scene.onBeforeRenderObservable.add(() => {
      if (!this.root.isEnabled()) {
        this.was = null;
        return;
      }
      const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
      this.updateGaze(dt);
      this.updateWalk(dt);
      if (this.goofy) this.form.jiggle(clock.time, this.stride);
    });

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
    this.meshes.push(this.murk);
    this.hide();
  }

  /** `eyes` are to be seen whatever the light. */
  show({ murk = false, tail = FROM_GROUND, firm = 0, still = false, eyes = false } = {}) {
    this.firm = firm;
    this.isStill = still;
    this.form.hasEyes = eyes;
    this.root.setEnabled(true);
    this.murk.setEnabled(murk);
    this.form.setGoofy(this.goofy, tail[0] < 0.6);
    this.form.mat.setVector2("tail", new Vector2(...tail));
    this.gaze = 0;
    this.fade(1);
    this.open = 1;
    this.form.bend(this.bend);
    this.applyArms();
    this.form.roll();
    this.lightEyes();
  }

  /** Pale unless it's told otherwise, until it hides. */
  set redEyes(red: boolean) {
    this.isRed = red;
    this.lightEyes();
  }

  /** How far its eyes are open, 0..1. */
  set eyesOpen(level: number) {
    if (level === this.open) return;
    this.open = level;
    this.lightEyes();
  }

  /** How much light there is on it, 0..1. */
  set lit(level: number) {
    if (level === this.light) return;
    this.light = level;
    this.lightEyes();
  }

  private lightEyes() {
    this.form.light({ open: this.open, isRed: this.isRed, lit: this.light });
  }

  /** Its body, leaving its fingers where they are. */
  hideBody() {
    this.root.setEnabled(false);
  }

  hide() {
    this.root.setEnabled(false);
    this.grip.setEnabled(false);
    this.askance = (Math.random() < 0.5 ? 1 : -1) * roll(ASKANCE);
    this.hangs = roll(HANGS);
    this.pose();
    this.reach(0, 0);
    this.stature = 1;
    this.girth = 1;
    this.redEyes = false;
    // It comes back standing still.
    this.stride = this.walked = this.nextStep = 0;
    for (const leg of this.form.legs) leg.rotation.x = 0;
  }

  /** 1 is as solid as it gets. */
  fade(level: number) {
    this.form.mat.setFloat("fade", level);
    this.murk.visibility = level * MURK;
    this.form.fadeGetup(level);
  }

  /** Testing: purple, in a party hat, with googly eyes. */
  set isGoofy(on: boolean) {
    this.goofy = on;
    this.form.setGoofy(on);
  }

  /** How tall it is. 1 is about as tall as a person. */
  get stature() {
    return this.root.scaling.y / TALLER;
  }

  set stature(size: number) {
    this.root.scaling.y = size * TALLER;
  }

  /** How broad and deep it is. 1 is ordinary. */
  set girth(size: number) {
    this.root.scaling.x = this.root.scaling.z = size;
  }

  /** How far each arm is held out in front of it, in radians. */
  reach(left: number, right: number) {
    this.held = [left, right];
    this.applyArms();
  }

  private applyArms() {
    this.form.arms.forEach((arm, i) => {
      if (arm.rotation.x !== -this.held[i]) arm.rotation.x = -this.held[i];
    });
  }

  /** Turns to face along a horizontal direction. */
  face(direction: Vector3) {
    const yaw = Math.atan2(direction.x, direction.z);
    if (this.root.rotation.y !== yaw) this.root.rotation.y = yaw;
  }

  /** `lean` tips it sideways from the feet, `crane` bends its neck and `toward` turns its head on it, all toward its own right. `down` hangs its head forward. Told neither, it's as it likes. */
  pose(lean = 0, crane = 0, toward?: number, down?: number) {
    if (this.root.rotation.z !== -lean) this.root.rotation.z = -lean;
    const isTold = toward !== undefined || down !== undefined;
    const turn = isTold ? (toward ?? 0) : this.askance;
    const bow = isTold ? (down ?? 0) : this.hangs;
    if (crane === this.bend.crane && turn === this.bend.turn && bow === this.bend.bow) return;
    this.bend = { crane, turn, bow };
    if (this.root.isEnabled()) this.form.bend(this.bend);
  }

  /** Where its head is. */
  get head() {
    const r = this.root.rotation;
    const x = this.bend.crane * CRANE_REACH;
    const { height: headHeight, forward } = bowed(this.form.build, MODEL_HEAD, HEAD_FORWARD, this.bend.bow);
    const height = headHeight * this.root.scaling.y;
    const right = Math.cos(r.z) * x - Math.sin(r.z) * height;
    const up = Math.sin(r.z) * x + Math.cos(r.z) * height;
    const p = this.root.position;
    return new Vector3(
      p.x + Math.cos(r.y) * right + Math.sin(r.y) * forward,
      p.y + up,
      p.z - Math.sin(r.y) * right + Math.cos(r.y) * forward,
    );
  }

  /** Its fingers come away from whatever they were holding. */
  letGo() {
    if (this.grip.isEnabled(false)) this.grip.setEnabled(false);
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
    camera.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, this.ahead);
    const dot = Vector3.Dot(this.ahead, toHead.normalize());
    const t = Math.min(1, Math.max(0, (dot - COMES_APART) / (APART - COMES_APART)));
    const target = t * t * (3 - 2 * t) * Math.max(LEAST_APART, Math.min(1, 1 - (distance - FAR_FROM) / FAR_OVER)) * (this.isStill ? 0 : 1 - this.firm);
    this.gaze += (target - this.gaze) * (1 - Math.exp(-dt * (target > this.gaze ? DISSOLVES : GATHERS)));
  }

  /** It goes on its feet, as far as it has any. */
  private updateWalk(dt: number) {
    const { position } = this.root;
    const went = this.was ? Math.hypot(position.x - this.was.x, position.z - this.was.z) : 0;
    const isMoved = went > MOVED * dt;
    this.was = this.last.copyFrom(position);
    if (!isMoved) this.walked += went;
    const speed = isMoved ? 0 : went / Math.max(0.001, dt);
    this.stride += (Math.min(1, speed / FULL_STRIDE) - this.stride) * (1 - Math.exp(-dt * 7));
    if (this.clock.time < this.nextStep) return;
    this.nextStep = this.clock.time + HELD;
    const swing = this.stride < 0.02 ? 0 : SWINGS * this.stride * Math.sin((this.walked / STEP) * Math.PI);
    this.form.legs.forEach((leg, i) => {
      const to = i ? -swing : swing;
      if (leg.rotation.x !== to) leg.rotation.x = to;
    });
  }
}
