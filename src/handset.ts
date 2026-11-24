import { Color3, DirectionalLight, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3, type Mesh, type UniversalCamera } from "@babylonjs/core";

const DISTANCE = 0.5;
const RAISE_SPEED = 5;
/** How far it drops out of view when put away. */
const DROP = 0.32;
/** From the middle of the handset to its fingertips, plus a small gap. */
const REACH = 0.08;

const LED = { off: "#101510", idle: "#3a4a20", send: "#ff3020", receive: "#30ff50", weak: "#ffa020" };

export interface HandsetState {
  up: boolean;
  sending: boolean;
  receiving: boolean;
  interference: number;
  /** 0..1, how well lit the player's hands are. */
  light: number;
}

/** The walkie-talkie and the left hand holding it, seen left of the subtitles. */
export class Handset {
  private root: TransformNode;
  private light: DirectionalLight;
  private led: StandardMaterial;
  private screen: StandardMaterial;
  private button: Mesh;
  private raised = 0;
  private press = 0;
  private time = 0;

  constructor(
    private scene: Scene,
    private camera: UniversalCamera,
  ) {
    this.root = new TransformNode("handset", scene);
    this.root.parent = camera;
    this.root.rotation.set(0.12, -0.3, -0.1);

    const paint = (name: string, color: string, glow = "#000000") => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.emissiveColor = Color3.FromHexString(glow);
      mat.specularColor = Color3.Black();
      return mat;
    };
    const plastic = paint("handset", "#34363a");
    const dark = paint("handset-dark", "#17181a");
    const glove = paint("glove", "#2a2622");
    const sleeve = paint("sleeve", "#1c2438");
    this.led = paint("handset-led", "#000000", LED.idle);
    this.screen = paint("handset-screen", "#000000", "#2b3a1a");

    const meshes: Mesh[] = [];
    const box = (mat: StandardMaterial, [w, h, d]: number[], [x, y, z]: number[]) => {
      const mesh = MeshBuilder.CreateBox("handset-part", { width: w, height: h, depth: d }, scene);
      mesh.position.set(x, y, z);
      mesh.material = mat;
      meshes.push(mesh);
      return mesh;
    };

    // The player sees the -z side.
    box(plastic, [0.075, 0.15, 0.035], [0, 0, 0]);
    box(this.screen, [0.05, 0.026, 0.004], [0, 0.046, -0.018]);
    for (let i = 0; i < 4; i++) box(dark, [0.046, 0.004, 0.004], [0, 0.016 - i * 0.01, -0.018]);
    box(dark, [0.014, 0.1, 0.014], [-0.024, 0.122, 0]);
    box(dark, [0.018, 0.018, 0.018], [0.018, 0.084, 0]);
    box(this.led, [0.008, 0.008, 0.005], [0.029, 0.067, -0.018]);
    this.button = box(dark, [0.008, 0.034, 0.018], [-0.041, 0.03, 0]);

    box(glove, [0.07, 0.085, 0.03], [0.006, -0.05, 0.032]);
    for (let i = 0; i < 4; i++) box(glove, [0.026, 0.017, 0.05], [0.043, -0.012 - i * 0.02, -0.002]);
    box(glove, [0.02, 0.05, 0.028], [-0.046, -0.008, 0.012]);
    const arm = box(sleeve, [0.085, 0.3, 0.075], [0.035, -0.235, 0.06]);
    arm.rotation.z = 0.18;

    // Lit by its own light, and not by the flashlight, which is close enough to burn it out.
    this.light = new DirectionalLight("handset-light", new Vector3(0.5, -0.6, 0.8), scene);
    this.light.parent = camera;
    this.light.specular = Color3.Black();
    this.light.includedOnlyMeshes = [...meshes];
    for (const other of scene.lights) {
      if (other !== this.light && other.includedOnlyMeshes.length === 0) other.excludedMeshes.push(...meshes);
    }
    for (const mesh of meshes) {
      mesh.parent = this.root;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      // Drawn after the house, so it never pokes into walls.
      mesh.renderingGroupId = 1;
    }
    this.root.setEnabled(false);
  }

  update(dt: number, state: HandsetState) {
    this.time += dt;
    const ease = 1 - Math.exp(-RAISE_SPEED * dt);
    this.raised += ((state.up ? 1 : 0) - this.raised) * ease;
    this.press += ((state.sending ? 1 : 0) - this.press) * (1 - Math.exp(-18 * dt));
    this.root.setEnabled(this.raised > 0.01);
    if (this.raised <= 0.01) return;

    const halfHeight = Math.tan(this.camera.fov / 2) * DISTANCE;
    const halfWidth = halfHeight * this.scene.getEngine().getAspectRatio(this.camera);
    // Half the width of the subtitles, as #comms in index.html sets it.
    const subtitles = Math.min(310, window.innerWidth * 0.3) * (halfHeight / (window.innerHeight / 2));
    // Brought toward the mouth to talk, and jittery when the signal is.
    const jitter = state.interference * 0.0015;
    this.root.position.set(
      Math.max(-subtitles - REACH, 0.04 - halfWidth) + this.press * 0.01 + (Math.random() - 0.5) * jitter,
      -halfHeight + 0.1 - DROP * (1 - this.raised) + this.press * 0.02 + Math.sin(this.time * 1.4) * 0.0015 + (Math.random() - 0.5) * jitter,
      DISTANCE - this.press * 0.03,
    );
    this.button.position.x = -0.041 + this.press * 0.003;

    this.light.intensity = 0.5 + 1.3 * state.light;
    const breakingUp = state.interference > 0.2 && Math.random() < 0.35 + 0.4 * state.interference;
    const color = state.sending ? LED.send : breakingUp ? (Math.random() < 0.5 ? LED.weak : LED.off) : state.receiving ? LED.receive : LED.idle;
    this.led.emissiveColor = Color3.FromHexString(color);
    this.screen.emissiveColor = Color3.FromHexString(breakingUp ? "#12180c" : "#2b3a1a");
  }
}
