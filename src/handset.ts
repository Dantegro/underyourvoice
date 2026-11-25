import { Color3, DirectionalLight, DynamicTexture, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector2, Vector3, VertexBuffer, VertexData, type UniversalCamera } from "./babylon";

const DISTANCE = 0.5;
const RAISE_SPEED = 5;
/** How far it drops out of view when put away. */
const DROP = 0.36;
/** How it's held, and how far a frightened hand shakes it, in metres and radians. */
const HELD = new Vector3(0.12, -0.22, 0.17);
/** The forearm comes up from the elbow, at the lower left and nearer the eye, so the wrist is bent. */
const WRIST = new Vector3(0.3, 0, -0.46);
/** How high its middle is above the bottom of the picture: enough to see the wrist. */
const HEIGHT = 0.145;
const TREMBLES = 0.0018;
const TREMBLES_TURNING = 0.018;
/** From the middle of the handset to its fingertips, plus a small gap. */
const REACH = 0.08;

const LED = { off: "#101510", idle: "#3a4a20", send: "#ff3020", receive: "#30ff50", weak: "#ffa020" };

export interface HandsetState {
  up: boolean;
  off: boolean;
  sending: boolean;
  receiving: boolean;
  interference: number;
  /** A tape is playing: whether there's a heartbeat on it this moment. */
  beat: boolean | null;
  /** What its screen says. */
  clock: string;
  /** How the hand holding it is shaking, about -1..1 each way. */
  tremor: { x: number; y: number };
  /** 0..1, how well lit the player's hands are. */
  light: number;
}

/** The walkie-talkie and the left hand holding it, seen left of the subtitles. */
export class Handset {
  private root: TransformNode;
  private light: DirectionalLight;
  private fill: DirectionalLight;
  private led: StandardMaterial;
  private screen: StandardMaterial;
  private button: Mesh;
  private thumb: Mesh;
  private digits: DynamicTexture;
  private readout: Mesh;
  private shown = "";
  private raised = 0;
  private press = 0;
  private time = 0;

  constructor(
    private scene: Scene,
    private camera: UniversalCamera,
  ) {
    this.root = new TransformNode("handset", scene);
    this.root.parent = camera;
    this.root.rotation.copyFrom(HELD);

    const paint = (name: string, color: string, glow = "#000000") => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.emissiveColor = Color3.FromHexString(glow);
      mat.specularColor = Color3.Black();
      return mat;
    };
    const plastic = paint("handset", "#34363a");
    const plate = paint("handset-plate", "#26282b");
    const dark = paint("handset-dark", "#131415");
    const tick = paint("handset-tick", "#8d8f92");
    const alarm = paint("handset-alarm", "#8a3d16");
    const glove = paint("glove", "#352f2a");
    const pad = paint("glove-pad", "#1f1c19");
    const sleeve = paint("sleeve", "#1c2438");
    const trim = paint("sleeve-trim", "#141a29");
    this.led = paint("handset-led", "#000000", LED.idle);
    this.screen = paint("handset-screen", "#000000", "#2b3a1a");

    const parts: Mesh[] = [];
    /** Flat sides and sharp edges throughout. `top` is how wide and deep its top is, next to its bottom. */
    const box = (mat: StandardMaterial, [w, h, d]: number[], [x, y, z]: number[], top = 1, [turnX, turnY, turnZ] = [0, 0, 0]) => {
      const mesh = MeshBuilder.CreateBox("handset-part", { width: w, height: h, depth: d }, scene);
      if (top !== 1) {
        const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
        const normals: number[] = [];
        for (let i = 0; i < at.length; i += 3) {
          if (at[i + 1] < 0) continue;
          at[i] *= top;
          at[i + 2] *= top;
        }
        VertexData.ComputeNormals(at, mesh.getIndices()!, normals);
        mesh.setVerticesData(VertexBuffer.PositionKind, at);
        mesh.setVerticesData(VertexBuffer.NormalKind, normals);
      }
      mesh.position.set(x, y, z);
      mesh.rotation.set(turnX, turnY, turnZ);
      mesh.material = mat;
      parts.push(mesh);
      return mesh;
    };

    // The player sees the -z side.
    box(plastic, [0.075, 0.15, 0.035], [0, 0, 0]);
    box(plastic, [0.075, 0.01, 0.035], [0, 0.08, 0], 0.88);
    box(plate, [0.064, 0.04, 0.004], [0, 0.047, -0.018]);
    box(this.screen, [0.05, 0.026, 0.004], [0, 0.047, -0.0195]);
    for (let i = 0; i < 3; i++) box(dark, [0.012, 0.005, 0.005], [-0.018 + i * 0.018, 0.0205, -0.0185]);
    box(plate, [0.056, 0.034, 0.002], [0, -0.005, -0.018]);
    for (let i = 0; i < 4; i++) box(dark, [0.046, 0.004, 0.004], [0, 0.0065 - i * 0.0078, -0.0185]);
    // The antenna, the channel knob with its pointer, and the alarm button.
    box(dark, [0.022, 0.016, 0.022], [-0.024, 0.092, 0], 0.85);
    box(dark, [0.015, 0.088, 0.015], [-0.024, 0.143, 0], 0.6);
    box(dark, [0.011, 0.008, 0.011], [-0.024, 0.19, 0]);
    box(plate, [0.022, 0.016, 0.022], [0.019, 0.093, 0], 0.82);
    box(tick, [0.003, 0.012, 0.003], [0.019, 0.093, -0.0105]);
    box(alarm, [0.011, 0.007, 0.011], [-0.0025, 0.088, 0], 0.8);
    box(this.led, [0.008, 0.008, 0.005], [0.029, 0.0715, -0.018]);
    this.button = box(dark, [0.008, 0.038, 0.018], [-0.041, 0.026, 0]);

    this.digits = new DynamicTexture("handset-clock", { width: 128, height: 64 }, scene);
    const lcd = paint("handset-clock", "#000000");
    lcd.emissiveTexture = this.digits;
    this.readout = MeshBuilder.CreatePlane("handset-part", { width: 0.048, height: 0.024 }, scene);
    this.readout.position.set(0, 0.047, -0.022);
    this.readout.material = lcd;

    // A strip of tape with the unit it belongs to.
    const unit = new DynamicTexture("handset-tape", { width: 128, height: 64 }, scene);
    unit.drawText("12", null, 50, "bold 54px monospace", "#1d1a14", "#8b8468");
    const tape = paint("handset-tape", "#ffffff");
    tape.diffuseTexture = unit;
    const label = MeshBuilder.CreatePlane("handset-part", { width: 0.028, height: 0.014 }, scene);
    label.position.set(-0.017, -0.052, -0.0182);
    label.rotation.z = 0.05;
    label.material = tape;
    parts.push(label);

    // The palm behind it, and the heel of the hand below.
    box(glove, [0.078, 0.09, 0.028], [0.005, -0.045, 0.034]);
    box(glove, [0.054, 0.05, 0.036], [-0.013, -0.098, 0.03], 1.28, [0, 0, -0.3]);
    // Each finger comes around the side, bends, and lies across the front, a little lower at its tip.
    for (const [i, reach] of [0.028, 0.033, 0.031, 0.024].entries()) {
      const y = -0.01 - i * 0.0198;
      const thick = i === 3 ? 0.015 : 0.0168;
      box(glove, [0.015, thick, 0.048], [0.047, y, 0.016]);
      box(pad, [0.013, thick - 0.004, 0.02], [0.0492, y, 0.016]);
      box(glove, [0.016, thick, 0.022], [0.0475, y - 0.0005, -0.016], 1, [0, 0.7, 0]);
      box(glove, [thick, reach, 0.014], [0.044 - reach / 2, y - 0.002, -0.0245], 0.82, [0, 0, Math.PI / 2 + 0.07]);
    }
    // The ball of the thumb, and the thumb on the button.
    box(glove, [0.036, 0.068, 0.046], [-0.043, -0.05, 0.012], 0.72, [0, 0, 0.2]);
    this.thumb = box(glove, [0.024, 0.056, 0.03], [-0.053, 0, 0.001], 0.74, [0.06, 0, -0.24]);
    // The glove's cuff and its strap, then the sleeve, in folds.
    const wrist = new TransformNode("handset-wrist", scene);
    wrist.parent = this.root;
    wrist.position.set(-0.022, -0.117, 0.03);
    wrist.rotation.copyFrom(WRIST);
    const sleeved = [
      box(glove, [0.07, 0.04, 0.056], [0, -0.008, 0], 0.84),
      box(pad, [0.069, 0.011, 0.056], [0, -0.004, 0], 0.97),
      box(plate, [0.018, 0.015, 0.004], [0.016, -0.004, -0.0285]),
      box(trim, [0.087, 0.012, 0.07], [0, -0.031, 0]),
      box(sleeve, [0.094, 0.032, 0.076], [0, -0.052, 0], 0.9),
      box(sleeve, [0.1, 0.04, 0.082], [0, -0.087, 0], 0.9),
      box(sleeve, [0.112, 0.2, 0.092], [0, -0.205, 0], 0.86),
    ];

    /** One mesh for each material, and not one for each part. */
    const merged = (group: Mesh[]) => [...new Set(group.map((m) => m.material))].map((mat) => Mesh.MergeMeshes(group.filter((m) => m.material === mat))!);
    const moving = [this.button, this.thumb];
    const arm = merged(sleeved);
    const meshes = [...moving, this.readout, ...arm, ...merged(parts.filter((m) => !moving.includes(m) && !sleeved.includes(m)))];

    // Lit by its own light, and not by the flashlight, which is close enough to burn it out.
    this.light = new DirectionalLight("handset-light", new Vector3(0.5, -0.6, 0.8), scene);
    this.light.parent = camera;
    this.light.specular = Color3.Black();
    this.light.includedOnlyMeshes = [...meshes];
    // A little from the right, so that the side the fingers come around isn't black.
    this.fill = new DirectionalLight("handset-fill", new Vector3(-0.9, -0.2, 0.3), scene);
    this.fill.parent = camera;
    this.fill.specular = Color3.Black();
    this.fill.includedOnlyMeshes = [...meshes];
    for (const other of scene.lights) {
      if (other !== this.light && other !== this.fill && other.includedOnlyMeshes.length === 0) other.excludedMeshes.push(...meshes);
    }
    for (const mesh of meshes) {
      mesh.parent = arm.includes(mesh) ? wrist : this.root;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      // Drawn after the house, so it never pokes into walls.
      mesh.renderingGroupId = 1;
    }
    // Drawn out of view until the first update. Left until it's raised, its shaders would hold up the game as they compile.
    this.digits.drawText("", null, 50, "bold 52px monospace", "#9fd06a", "#1c2811");
    this.root.position.y = -20;
  }

  /** Lights something else of theirs the same way. */
  lightToo(meshes: Mesh[]) {
    this.light.includedOnlyMeshes.push(...meshes);
    this.fill.includedOnlyMeshes.push(...meshes);
    for (const other of this.scene.lights) {
      if (other !== this.light && other !== this.fill && other.includedOnlyMeshes.length === 0) other.excludedMeshes.push(...meshes);
    }
  }

  /** How much of the picture the lens leaves at the middle of the sides and the top. */
  visible = new Vector2(1, 1);

  update(dt: number, state: HandsetState) {
    this.time += dt;
    const ease = 1 - Math.exp(-RAISE_SPEED * dt);
    this.raised += ((state.up ? 1 : 0) - this.raised) * ease;
    this.press += ((state.sending ? 1 : 0) - this.press) * (1 - Math.exp(-18 * dt));
    this.light.intensity = 0.5 + 1.3 * state.light;
    this.fill.intensity = 0.3 * this.light.intensity;
    this.root.setEnabled(this.raised > 0.01);
    if (this.raised <= 0.01) return;

    const fullHeight = Math.tan(this.camera.fov / 2) * DISTANCE;
    const halfHeight = fullHeight * this.visible.y;
    const halfWidth = fullHeight * this.visible.x * this.scene.getEngine().getAspectRatio(this.camera);
    // Half the width of the subtitles, as #comms in index.html sets it.
    const subtitles = Math.min(310, window.innerWidth * 0.3) * (halfHeight / (window.innerHeight / 2));
    // Brought toward the mouth to talk, and jittery when the signal is.
    const jitter = state.interference * 0.0015;
    this.root.position.set(
      Math.max(-subtitles - REACH, 0.04 - halfWidth) + this.press * 0.01 + state.tremor.x * TREMBLES + (Math.random() - 0.5) * jitter,
      -halfHeight + HEIGHT - DROP * (1 - this.raised) + this.press * 0.02 + Math.sin(this.time * 1.4) * 0.0015 + state.tremor.y * TREMBLES + (Math.random() - 0.5) * jitter,
      DISTANCE - this.press * 0.03,
    );
    this.root.rotation.set(HELD.x + state.tremor.y * TREMBLES_TURNING, HELD.y, HELD.z + state.tremor.x * TREMBLES_TURNING);
    this.button.position.x = -0.041 + this.press * 0.003;
    this.thumb.position.x = -0.053 + this.press * 0.003;

    const breakingUp = state.interference > 0.2 && Math.random() < 0.35 + 0.4 * state.interference;
    const color = state.off ? LED.off : state.beat !== null ? (state.beat ? LED.receive : LED.off) : state.sending ? LED.send : breakingUp ? (Math.random() < 0.5 ? LED.weak : LED.off) : state.receiving ? LED.receive : LED.idle;
    this.led.emissiveColor = Color3.FromHexString(color);
    this.readout.isVisible = !breakingUp && !state.off;
    if (state.clock !== this.shown) {
      this.shown = state.clock;
      this.digits.drawText(state.clock, null, 50, "bold 52px monospace", "#9fd06a", "#1c2811");
    }
    this.screen.emissiveColor = Color3.FromHexString(state.off ? "#050605" : breakingUp ? "#12180c" : "#2b3a1a");
  }
}
