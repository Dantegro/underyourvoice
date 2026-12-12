import { Color3, Constants, Matrix, Mesh, MeshBuilder, Scene, ShaderMaterial, StandardMaterial, TransformNode, Vector2, Vector3 } from "./babylon";
import type { Carried } from "./person";
import { bowedForward, bowedHeight, CRANE_REACH, TALLER } from "./bend";
import { rollOf, seedOf } from "./caseNumber";
import type { Clock } from "./clock";
import { drawTexture } from "./drawn";
import type { Household, Past } from "./past";
import { HEMS, ShadowForm, SMALL, SMALL_SHARE, type Garment } from "./shadowForm";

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
 * How far its legs go, in radians (metres to a step are its build's, `Frame`), how fast it has to be going for that, and how fast is being moved. Its legs go
 * too little for how fast it goes, so that it glides a little, and its arms don't swing at all: what people say of them afterwards.
 */
// Halved (2026-12-06), so its legs stay inside the column it is below the hem: a step shows as the column shifting.
const SWINGS = 0.11;
const FULL_STRIDE = 0.7;
const MOVED = 6;
/**
 * Its shape, deeper front to back than a person's (2026-11-29): from the side at a person's depth it was a stalk, and goofy.
 * Walking it fills out a little, and going fast (a dash, a rush down the hall) it's broader and deeper still, its legs hardly
 * going and lost toward the floor: something gliding, with somebody's outline. How fast is fast, in metres a second.
 */
// 1.32 since 2026-12-06: at 1.22, side on, it was still thinner than somebody standing there.
const DEPTH = 1.32;
/**
 * How much light its body gives back, in linear light, and the smoky edge it has where nothing lights it (2026-11-29). A dim grey
 * body (0.0025) made it visible in the dark but a grey man, not a shadow: it's near black again, and is seen against what's lit
 * behind it, which is where it now chooses to be (`backdrop.ts`). In the dark all there is of it is that edge and its eyes.
 * Changed live as `figure.presence` and `figure.rim` in the dev console.
 */
export const PRESENCE = 0.0005;
export const RIM = 0.0045;
/**
 * How much of the light on it comes back where light would catch its shape: the tops of its shoulders and head, its edges, its
 * folds (2026-12-11). At most about a twentieth of what a pale wall gives back, so it's still a dark figure, but one with a body
 * rather than a hole. Changed live as `figure.shaping`.
 */
export const FORM = 0.005;
/** How dark the floor is under it, at most: it stands in a darkness of its own, which gives what has no feet a weight. */
const UNDERFOOT = 0.5;
// Walking it's a little more than somebody (2026-12-01, was 0.06 and 0.14): crossing a doorway it was thin enough to be a person.
const WALKING_BROADER = [0.2, 0.75];
/**
 * How much more it fills out on the move, rolled each time it shows itself (2026-12-01): most often as above, sometimes more, now
 * and then a good deal more, so that some of what people see go past is nearer a shape than a person. Only on the move, which is
 * when the accounts of something like a blob come; standing, it's its own build. Chances, and how much each fills out by.
 */
const BULKS: [number, [number, number]][] = [
  [0.55, [1, 1]],
  [0.3, [1.2, 1.4]],
  [0.15, [1.5, 1.8]],
];
const GLIDING_BROADER = [0.25, 0.5];
const GLIDES = [1.6, 4];
/** How much there is of the murk around it. */
const MURK = 0.4;
/** How much of it shows, in metres up its body: nothing below the first, all of it above the second. */
export type Tail = [number, number];
/**
 * All there to the knee, thinning over the shins to nothing a hand above the floor (2026-12-06), as one column of smoke rather than
 * legs (`RINGS` in `shadowForm.ts`). From the hips, with nothing below the knee (2026-12-01), it was half a body; to the ankle, two
 * clear legs under it (2026-12-05), it was a man standing.
 */
export const FROM_GROUND: Tail = [0.15, 0.55];
/** Head and shoulders, with nothing under them: the line of the shoulders is what makes it somebody. */
export const HEAD_ONLY: Tail = [1.1, 1.36];
export const ALL: Tail = [-2, -1];
/** Head, shoulders and chest: what hangs down into a doorway (`hang.ts`). */
export const CHEST_UP: Tail = [0.98, 1.3];

const roll = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * Whose build it has (2026-12-08). One figure for every case was learned: after a few visits it was the ghost, and a ghost that's
 * known stops frightening. Now each case's has a build of its own, from who it was, and as near as smoke comes to a person's
 * walk: an old man's stoop and slower step, a patient's thinness, a father's weight. Three times in ten it's any of them, so a
 * build leans toward who it was without settling it, like everything else that's found out. Always somebody's outline, never a
 * creature's: none is further from the first than a person is from another.
 */
export interface Frame {
  name: string;
  /** Height, breadth and depth, to the ordinary one's. */
  stature: number;
  girth: number;
  depth: number;
  /** Radians its head hangs more, its body leans to one side, and how much of the usual turn away its head has. */
  bow: number;
  lean: number;
  askance: number;
  /** Arm length, metres to a step, and how often its stepping is drawn, a second: fewer than everything else is. */
  arms: number;
  step: number;
  cadence: number;
  /** What it wears, which with its build is what tells one person's outline from another's (`LOWER` in shadowForm.ts). */
  garment: Garment;
}
// Further apart than they were (2026-12-11): at girth 0.82 to 1.2 and a stoop of 0.2, side by side they were one figure, and
// only the cadence told them apart. Still nothing further from the first than a person is from another.
export const FRAMES: Record<string, Frame> = {
  ordinary: { name: "ordinary", stature: 1, girth: 1, depth: 1, bow: 0, lean: 0, askance: 1, arms: 1, step: 0.7, cadence: 10, garment: "coat" },
  // Bent at the neck and slow: its head is lower than its shoulders from the side. An old man's cardigan.
  stooped: { name: "stooped", stature: 0.93, girth: 1.04, depth: 1.1, bow: 0.32, lean: 0, askance: 0.8, arms: 1.05, step: 0.52, cadence: 7, garment: "jacket" },
  // Small and narrow, with short steps, and the same stoop a little less: an old woman in her nightdress.
  slight: { name: "slight", stature: 0.88, girth: 0.8, depth: 0.9, bow: 0.16, lean: 0, askance: 1.1, arms: 0.97, step: 0.5, cadence: 8, garment: "gown" },
  // Thin as somebody who was a long time ill, long in the arm, and drawn less often, so it jerks. In what they were ill in.
  gaunt: { name: "gaunt", stature: 1.05, girth: 0.72, depth: 0.82, bow: 0.06, lean: 0, askance: 1.2, arms: 1.1, step: 0.72, cadence: 6, garment: "gown" },
  // Broad and deep, a heavy man, its head held up and its step long, in a long coat.
  heavy: { name: "heavy", stature: 0.97, girth: 1.3, depth: 1.22, bow: -0.03, lean: 0, askance: 0.6, arms: 0.96, step: 0.82, cadence: 10, garment: "coat" },
  // Always a little off upright to one side, as if one leg were shorter. A work jacket.
  crooked: { name: "crooked", stature: 1, girth: 0.96, depth: 1, bow: 0.07, lean: 0.075, askance: 1.3, arms: 1.02, step: 0.64, cadence: 9, garment: "jacket" },
  // Upright and very straight, and looking nearly straight at whoever it looks at. A uniform's dress to the knee.
  upright: { name: "upright", stature: 1.02, girth: 0.9, depth: 0.94, bow: -0.06, lean: 0, askance: 0.35, arms: 1, step: 0.66, cadence: 12, garment: "coat" },
};
/** Who it was, if it stayed for what was done to it, and if it stayed for what it did. */
const VICTIMS: Record<Household, string> = { family: "gaunt", elderly: "stooped", lodger: "crooked", nurse: "gaunt" };
const CULPRITS: Record<Household, string> = { family: "heavy", elderly: "slight", lodger: "heavy", nurse: "upright" };
/** Where on its grown shape what it has with it is, from its feet: keys at the right hip, a watch on the left wrist, a cigarette in the right hand. */
const BELONGINGS: Record<"keys" | "watch" | "ember", [number, number, number]> = { keys: [0.24, 0.92, 0.03], watch: [-0.27, 0.86, 0.05], ember: [0.27, 0.98, 0.1] };
/** How bright a glint is, with the flashlight full on it, and how fast a cigarette is drawn on. */
const GLINT = 0.5;
const EMBER_DRAWN = 0.7;

/** How often the build is who it was, and not any. */
const TRUE_FRAME = 0.7;
/**
 * How often, where it could, it shows small (`SMALL` in `shadowForm.ts`): the child it was, the child a father wears to lead them on,
 * or the hiding child a spiteful one passes for. Never in any other case, so a small one seen is something learned.
 */
const SMALL_IF_CHILD = 0.45;
const SMALL_IF_FATHER = 0.3;
const SMALL_IF_CHILD_HIDING = 0.2;
/** Rolled apart from everything else the case makes, so that no other case changes. */
const FRAME_PART = 61;
const SMALL_PART = 67;
/** The small one's step. */
const SMALL_STEP = 0.4;
const SMALL_CADENCE = 12;

/** The ghost's visible form. Hidden until the ghost shows itself. */
export class Figure {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  /**
   * What it has with it that can be seen (`person.ts`): keys at the hip, a watch at the wrist, a lit cigarette in the hand. The
   * only real things about it. Not lit by the lamps, like the rest of it: the keys and the watch show only as the flashlight
   * catches them, and the cigarette by its own glow, brighter as it's drawn on. Only on its grown shape.
   */
  private belonging: { mesh: Mesh; mat: StandardMaterial; kind: Carried } | null = null;
  /** How much of the flashlight falls on a point, 0 to 1: given by the game, which has the light. */
  glint: (at: Vector3) => number = () => 0;
  /** What it nearly always is, and somebody small. Only one is shown. */
  private readonly grown: ShadowForm;
  private readonly smallForm: ShadowForm;
  private form: ShadowForm;
  /** It's small this time. */
  private isSmall = false;
  /** This case's build, and how often it shows small where it could. */
  frame: Frame = FRAMES.ordinary;
  private smallChance = 0;
  private smallRolls = rollOf(seedOf(SMALL_PART));
  /** How tall and broad it is, as asked, before its build. */
  private tall = 1;
  private wide = 1;
  /** Murk around it, so that even a good look doesn't settle anything. */
  private murk: Mesh;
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
  /** What `pose` was last told, so that changing body or build poses it again the same. */
  private posed: [number, number, number | undefined, number | undefined] = [0, 0, undefined, undefined];
  /** How far its arms are held out. */
  private readonly held = [0, 0];
  /** Where it was last frame. Null when it's only just come. */
  private was: Vector3 | null = null;
  private readonly last = new Vector3();
  private readonly ahead = new Vector3();
  private readonly toHead = new Vector3();
  private readonly turned = new Matrix();
  /** Up its body, as it leans. */
  private readonly upright = new Vector3();
  private walked = 0;
  private stride = 0;
  /** How fast it's going, as a share of gliding outright, and how broad it is otherwise. */
  private glide = 0;
  /** How much it fills out on the move this time (`BULKS`). */
  private filledOut = 1;
  presence = PRESENCE;
  rim = RIM;
  shaping = FORM;
  /** The darkness on the floor under it. */
  private underfoot: Mesh;
  /** What `show` was told of how much of it shows. */
  private tail: Tail = FROM_GROUND;
  /** How lumpy its outline is this time, before its hands have less. */
  private lumpy = 1;
  /** What `fade` was last told. */
  solidity = 1;
  private size = 1;
  private nextStep = 0;
  /** Testing: a cartoon of itself. */
  private goofy = false;

  constructor(
    private scene: Scene,
    private clock: Clock,
  ) {
    this.root = new TransformNode("figure", scene);
    this.form = this.grown = new ShadowForm(scene, this.root);
    this.smallForm = new ShadowForm(scene, this.root, SMALL, this.grown.mat);
    this.smallForm.node.setEnabled(false);
    this.stature = 1;
    const { mat } = this.form;
    this.meshes.push(...this.grown.meshes, ...this.smallForm.meshes);
    mat.setFloat("fade", 1);
    mat.setVector2("tail", new Vector2(...FROM_GROUND));
    const bind = (material: ShaderMaterial, mesh: Mesh) => {
      // Straight to the shader, since by now the material's own values for this frame have already gone.
      const effect = material.getEffect()!;
      // Per piece of it, since its body, arms and hands are one material.
      const part = this.form.partOf(mesh);
      effect.setFloat("part", part);
      effect.setFloat("hem", part === 0 ? this.form.hem : -1);
      effect.setFloat("lumpy", this.lumpy * (part === 2 ? 0.2 : 1));
      effect.setFloat("form", this.shaping);
      const camera = scene.activeCamera!;
      effect.setFloat("pixel", (2 * Math.tan(camera.fov / 2)) / scene.getEngine().getRenderHeight());
      effect.setFloat("time", clock.time);
      effect.setFloat("gaze", this.gaze);
      effect.setFloat("firm", this.firm);
      effect.setFloat("drift", this.stride);
      effect.setFloat("glide", this.glide);
      effect.setFloat("presence", this.presence);
      effect.setFloat("rim", this.rim);
      effect.setVector3("centre", this.root.getAbsolutePosition());
      this.root.getDirectionToRef(Vector3.UpReadOnly, this.upright);
      effect.setVector3("upright", this.upright.normalize());
      effect.setFloat("alive", this.isStill ? 0 : 1);
      effect.setFloat("lit", this.light);
      effect.setFloat("grain", Math.max(FINEST, scene.getEngine().getRenderHeight() / PIXELS));
      effect.setVector3("eye", scene.activeCamera!.globalPosition);
      effect.setColor3("fogColor", scene.fogColor);
      effect.setFloat("fogDensity", scene.fogEnabled && scene.fogMode === Scene.FOGMODE_EXP2 ? scene.fogDensity : 0);
    };
    mat.onBindObservable.add((mesh) => bind(mat, mesh as Mesh));

    scene.onBeforeRenderObservable.add(() => {
      if (!this.root.isEnabled()) {
        this.was = null;
        return;
      }
      const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
      this.updateGaze(dt);
      this.updateWalk(dt);
      this.updateBelonging();
      this.updateUnderfoot();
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

    this.meshes.push(this.murk);

    // Lying on the floor, drawn by the same soft round as its murk.
    this.underfoot = MeshBuilder.CreatePlane("figure-underfoot", { width: 1.1, height: 0.95 }, scene);
    this.underfoot.parent = this.root;
    this.underfoot.rotation.x = Math.PI / 2;
    this.underfoot.position.y = 0.012;
    this.underfoot.isPickable = false;
    this.underfoot.material = murkMat;
    this.meshes.push(this.underfoot);
    this.hide();
  }

  /**
   * This case's build and whether it ever shows small, from what happened in the house: the same case is always the same. Before
   * it's first shown.
   */
  cast(past: Past, haunting: string, childHiding: boolean) {
    const rolls = rollOf(seedOf(FRAME_PART));
    const isCulprit = haunting === "spiteful";
    // The one that did it may not have been of the household it was done to (`Past.by`): then its build is theirs.
    const own = isCulprit ? CULPRITS[past.by] : VICTIMS[past.household];
    const names = Object.keys(FRAMES);
    let frame = FRAMES[rolls() < TRUE_FRAME ? own : names[Math.floor(rolls() * names.length)]];
    // Which side it leans to, for one that does.
    if (frame.lean && rolls() < 0.5) frame = { ...frame, lean: -frame.lean };
    const isFamily = past.household === "family";
    this.smallChance = isFamily ? (isCulprit ? SMALL_IF_FATHER : SMALL_IF_CHILD) : isCulprit && childHiding ? SMALL_IF_CHILD_HIDING : 0;
    // In dev, `?frame=` asks for a build and `?small` for somebody small every time it could be.
    if (import.meta.env.DEV) {
      const params = new URLSearchParams(location.search);
      frame = FRAMES[params.get("frame") ?? ""] ?? frame;
      if (params.has("small")) this.smallChance = 1;
    }
    this.setFrame(frame);
  }

  /** What it has with it, from who it was. Made as the visit loads, so its shader is worked out then (`rehearsal.ts`). */
  carry(kind: Carried) {
    // Heard, never seen: low down in the dark, and a child's toy shouldn't show on a grown shape.
    if (kind === "wheels") return;
    const mat = new StandardMaterial("figure-belonging", this.scene);
    mat.disableLighting = true;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    // Added to what's behind it, so that unlit it's nothing at all, not a black speck.
    mat.alpha = 0.99;
    mat.alphaMode = Constants.ALPHA_ADD;
    const [mesh, at] =
      kind === "keys"
        ? [MeshBuilder.CreateBox("figure-belonging", { width: 0.03, height: 0.05, depth: 0.015 }, this.scene), BELONGINGS.keys]
        : kind === "watch"
          ? [MeshBuilder.CreateCylinder("figure-belonging", { diameter: 0.034, height: 0.008, tessellation: 12 }, this.scene), BELONGINGS.watch]
          : [MeshBuilder.CreateSphere("figure-belonging", { diameter: 0.026, segments: 6 }, this.scene), BELONGINGS.ember];
    mesh.parent = this.grown.node;
    mesh.position.set(...at);
    if (kind === "watch") mesh.rotation.z = Math.PI / 2;
    mesh.material = mat;
    mesh.isPickable = false;
    // One of its meshes, so that whatever hides it from one officer (`mirror.ts`) or looks past it hides and passes this too.
    this.meshes.push(mesh);
    this.belonging = { mesh, mat, kind };
  }

  /**
   * Only standing, with its body going down toward the floor and its feet on it: not upside down in a doorway, lying, tipped, or
   * lifted to a window's sill. Fades as it does.
   */
  private updateUnderfoot() {
    const { root } = this;
    const r = root.rotation;
    const isStanding = this.tail[0] < 0.6 && Math.abs(r.x) < 0.25 && Math.abs(r.z) < 0.3 && root.scaling.y > 0 && Math.abs(root.position.y) < 0.05;
    const level = isStanding ? UNDERFOOT * Math.max(0, Math.min(1, this.solidity)) * (1 - 0.5 * this.stride) : 0;
    if (this.underfoot.isEnabled(false) !== level > 0) this.underfoot.setEnabled(level > 0);
    if (level > 0 && Math.abs(this.underfoot.visibility - level) > 0.01) this.underfoot.visibility = level;
  }

  private updateBelonging() {
    const { belonging } = this;
    if (!belonging || this.isSmall) return;
    const { mesh, mat, kind } = belonging;
    const shown = Math.max(0, Math.min(1, this.solidity));
    const t = this.clock.time;
    if (kind === "ember") {
      // Drawn on now and then, and fading back.
      const drawn = 0.45 + 0.55 * Math.max(0, Math.sin(t * EMBER_DRAWN)) ** 6;
      mat.emissiveColor.set(1.6 * drawn * shown, 0.45 * drawn * shown, 0.08 * drawn * shown);
      return;
    }
    // Caught by the light: keys swinging with its walk, so they flash and go; a watch's face steadier.
    const caught = this.glint(mesh.getAbsolutePosition()) * shown;
    const swing = kind === "keys" ? 0.35 + 0.65 * Math.abs(Math.sin(t * 7 + this.walked * 4)) ** 3 : 1;
    const v = GLINT * caught * swing;
    mat.emissiveColor.set(v, 0.92 * v, 0.75 * v);
  }

  /** Its build from now on. While it's hidden. */
  setFrame(frame: Frame) {
    this.frame = frame;
    this.grown.wear(frame.garment);
    for (const arm of this.grown.arms) arm.scaling.y = frame.arms;
    this.stature = 1;
    this.girth = 1;
    // No rolls here: it's cast while the case's own are being drawn, and one more would move every one after it.
    this.pose(...this.posed);
  }

  /** Whether to show small this time, for a sighting where somebody small could be: from the case's own rolls, not play's. */
  maySmall() {
    return this.smallChance > 0 && this.smallRolls() < this.smallChance;
  }

  /** Small this time. */
  get small() {
    return this.isSmall;
  }

  /** Where its eyes are above its feet, standing, as it is now. */
  get eyeHeight() {
    return this.form.build.head * this.root.scaling.y;
  }

  /** `eyes` are to be seen whatever the light. `small`, it's somebody small, for sightings where that could be. */
  show({ murk = false, tail = FROM_GROUND, firm = 0, still = false, eyes = false, small = false } = {}) {
    this.firm = firm;
    this.isStill = still;
    this.setSmall(small);
    this.form.hasEyes = eyes;
    this.root.setEnabled(true);
    this.murk.setEnabled(murk);
    this.grown.setGoofy(this.goofy && !small, tail[0] < 0.6);
    // Up its body, by its own height; and a long hem keeps more of it, or what it wears is lost in the smoke.
    const share = tail[0] < 0 ? 1 : small ? SMALL_SHARE : tail[0] === FROM_GROUND[0] && tail[1] === FROM_GROUND[1] ? HEMS[this.frame.garment].tail : 1;
    this.form.mat.setVector2("tail", new Vector2(tail[0] * share, tail[1] * share));
    this.tail = tail;
    this.lumpy = small ? 0.7 : 1;
    this.gaze = 0;
    this.fade(1);
    this.open = 1;
    this.form.bend(this.bend);
    this.applyArms();
    this.form.roll();
    let chance = Math.random();
    const [, range] = BULKS.find(([share]) => (chance -= share) < 0) ?? BULKS[0];
    this.filledOut = roll(range);
    this.lightEyes();
  }

  /** How much it fills out on the move, as rolled by `show`: set so a guest's is the host's. */
  get bulk() {
    return this.filledOut;
  }

  set bulk(level: number) {
    this.filledOut = level;
  }

  /**
   * What `show` and `hide` rolled of how it looks: its face and eyes, and how its head's turned and hangs. Told to a guest's
   * game after each, so the two officers see the same one (`mirror.ts`).
   */
  get looks() {
    return [...this.form.looks, this.askance, this.hangs];
  }

  set looks(looks: number[]) {
    if (!Array.isArray(looks) || looks.length < 9) return;
    this.form.looks = looks.slice(0, 7);
    [this.askance, this.hangs] = looks.slice(7);
    this.lightEyes();
    this.pose(...this.posed);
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

  private setSmall(small: boolean) {
    if (small === this.isSmall) return;
    this.isSmall = small;
    this.form = small ? this.smallForm : this.grown;
    this.grown.node.setEnabled(!small);
    this.smallForm.node.setEnabled(small);
    this.stature = this.tall;
    this.girth = this.wide;
    this.pose(...this.posed);
  }

  hide() {
    this.root.setEnabled(false);
    this.setSmall(false);
    this.askance = (Math.random() < 0.5 ? 1 : -1) * roll(ASKANCE);
    this.hangs = roll(HANGS);
    this.pose();
    this.tip(0);
    this.reach(0, 0);
    this.stature = 1;
    // It comes back standing still, and its build with it.
    this.stride = this.walked = this.nextStep = this.glide = 0;
    this.girth = 1;
    this.redEyes = false;
    for (const leg of this.form.legs) leg.rotation.x = 0;
  }

  /** 1 is as solid as it gets. */
  fade(level: number) {
    this.solidity = level;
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
    return this.tall;
  }

  set stature(size: number) {
    this.tall = size;
    // Small, it's its own size, and only as tall as asked.
    const y = size * (this.isSmall ? 1 : TALLER * this.frame.stature);
    if (this.root.scaling.y !== y) this.root.scaling.y = y;
  }

  /** How broad and deep it is. 1 is ordinary. */
  set girth(size: number) {
    this.wide = size;
    this.size = size * (this.isSmall ? 1 : this.frame.girth);
    this.applyShape();
  }

  /** Its build, filled out by how it's moving. Set only when that changes, since setting it counts as moving it. */
  private applyShape() {
    const { scaling } = this.root;
    const x = this.size * (1 + (WALKING_BROADER[0] * this.stride + GLIDING_BROADER[0] * this.glide) * this.filledOut);
    const z = this.size * DEPTH * (this.isSmall ? 1 : this.frame.depth) * (1 + (WALKING_BROADER[1] * this.stride + GLIDING_BROADER[1] * this.glide) * this.filledOut);
    if (Math.abs(scaling.x - x) > 1e-3 || Math.abs(scaling.z - z) > 1e-3) scaling.set(x, scaling.y, z);
  }

  /** How far each arm is held out in front of it, in radians. */
  reach(left: number, right: number) {
    this.held[0] = left;
    this.held[1] = right;
    this.applyArms();
  }

  /** Tipped stiffly forward from its feet, in radians, as nobody leans: for its face to come down to someone low. Until it hides. */
  tip(pitch: number) {
    if (this.root.rotation.x !== pitch) this.root.rotation.x = pitch;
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
    this.posed = [lean, crane, toward, down];
    // Its build's lean, turn and bow are the grown one's, never the small one's.
    const frame = this.isSmall ? FRAMES.ordinary : this.frame;
    const leans = lean + frame.lean;
    if (this.root.rotation.z !== -leans) this.root.rotation.z = -leans;
    const isTold = toward !== undefined || down !== undefined;
    const turn = isTold ? (toward ?? 0) : this.askance * frame.askance;
    const bow = isTold ? (down ?? 0) : this.hangs + frame.bow;
    if (crane === this.bend.crane && turn === this.bend.turn && bow === this.bend.bow) return;
    this.bend = { crane, turn, bow };
    if (this.root.isEnabled()) this.form.bend(this.bend);
  }

  /** How its head is turned and hangs when nothing says otherwise, as `pose` gives it: for easing back to that. */
  get rest() {
    const frame = this.isSmall ? FRAMES.ordinary : this.frame;
    return { turn: this.askance * frame.askance, bow: this.hangs + frame.bow };
  }

  /** Where its head is. */
  get head() {
    return this.headToRef(new Vector3());
  }

  headToRef(ref: Vector3) {
    const r = this.root.rotation;
    const x = this.bend.crane * CRANE_REACH;
    const { build } = this.form;
    const height = bowedHeight(build, build.head, build.headForward, this.bend.bow) * this.root.scaling.y;
    const forward = bowedForward(build, build.head, build.headForward, this.bend.bow);
    // Leaned, tipped and turned as its root is.
    Matrix.RotationYawPitchRollToRef(r.y, r.x, r.z, this.turned);
    return Vector3.TransformCoordinatesFromFloatsToRef(x, height, forward, this.turned, ref).addInPlace(this.root.position);
  }

  /** It comes apart when it's looked straight at, and gathers again when it isn't. */
  private updateGaze(dt: number) {
    const camera = this.scene.activeCamera;
    if (!camera) return;
    const toHead = this.headToRef(this.toHead).subtractInPlace(camera.globalPosition);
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
    const fast = Math.min(1, Math.max(0, (speed - GLIDES[0]) / (GLIDES[1] - GLIDES[0])));
    this.glide += (fast - this.glide) * (1 - Math.exp(-dt * (fast > this.glide ? 10 : 4)));
    this.applyShape();
    if (this.clock.time < this.nextStep) return;
    this.nextStep = this.clock.time + 1 / (this.isSmall ? SMALL_CADENCE : this.frame.cadence);
    // Gliding, its legs hardly go.
    const step = this.isSmall ? SMALL_STEP : this.frame.step;
    const swing = this.stride < 0.02 ? 0 : SWINGS * this.stride * (1 - 0.8 * this.glide) * Math.sin((this.walked / step) * Math.PI);
    this.form.legs.forEach((leg, i) => {
      const to = i ? -swing : swing;
      if (leg.rotation.x !== to) leg.rotation.x = to;
    });
  }
}
