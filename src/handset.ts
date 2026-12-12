import { Color3, DirectionalLight, DynamicTexture, Matrix, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector2, Vector3, VertexBuffer, type UniversalCamera } from "./babylon";
import { drawTexture } from "./drawn";
import { bone, drawWeave, relief, shaded, slab, smooth, sweep, turned, wrapped, type Along, type Slab } from "./limb";
import { blend, lumps, sculpt, type Field } from "./sculpt";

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
const TREMBLES = 0.00162;
const TREMBLES_TURNING = 0.0162;
/**
 * At a walk, in metres: how far it dips at each step and is pushed on, and how far it goes aside with the body's weight, once
 * each way for two steps. The figure of eight games use, but held against the body rather than swung, so mostly up and down:
 * aside about a third of that, and on about a tenth, as Half-Life 2's is. Then how far it tips with them.
 */
const DIPS = 0.0026;
const PUSHES = 0.00026;
const SWINGS = 0.0009;
const TIPS = 0.005;
/** From the middle of the handset to its fingertips, plus a small gap. */
const REACH = 0.08;

/** Where the button at its side is, and how far that goes in. */
const BUTTON = -0.0415;
const PRESSES = 0.003;
/** Seconds between one moment of a bad signal and the next. */
const NOISE_EVERY = 0.033;
const WRIST_AT = new Vector3(-0.022, -0.117, 0.03);

/** Each finger: how high it comes around the side, how thick it is, where on the front its tip is, and how much it slopes down to there. From the first. */
const FINGERS: [number, number, number, number][] = [
  [-0.0075, 0.0104, 0.0175, 0.3],
  [-0.0282, 0.0109, 0.0115, 0.19],
  [-0.0484, 0.0105, 0.0145, 0.1],
  [-0.0668, 0.0093, 0.0225, -0.01],
];
/** How far out they come around it, and how far in front of it they lie. */
const SIDE = 0.0475;
const FRONT = -0.0282;

const LED = { off: "#101510", idle: "#3a4a20", send: "#ff3020", receive: "#30ff50", weak: "#ffa020" };
const COLORS = new Map<string, Color3>();
/** Made once each, since they are asked for every frame. */
const colorOf = (hex: string) => COLORS.get(hex) ?? COLORS.set(hex, Color3.FromHexString(hex)).get(hex)!;

interface HandsetState {
  up: boolean;
  off: boolean;
  sending: boolean;
  receiving: boolean;
  interference: number;
  /** A tape is playing: whether there's a heartbeat on it this moment. */
  beat: boolean | null;
  /** Idle, its light goes with what the chest mic has of their own heart: the one rule there is, always in their hand. */
  pulse?: boolean;
  /** What its screen says. */
  clock: string;
  /** How the hand holding it is shaking, about -1..1 each way. */
  tremor: { x: number; y: number };
  /** Where they are in their walk, a half turn a step, and how much they're walking, 1 at a walk. */
  walk: { step: number; amount: number };
  /** 0..1, how well lit the player's hands are. */
  light: number;
}

/** Seconds between measuring where the subtitles are. */
const MEASURE_EVERY = 0.5;

/** The walkie-talkie and the left hand holding it, seen left of the subtitles. */
export class Handset {
  private root: TransformNode;
  private light: DirectionalLight;
  private fill: DirectionalLight;
  private led: StandardMaterial;
  private noise = [0.5, 0.5, 0.5, 0.5];
  private nextNoise = 0;
  /** Half the subtitles' width in pixels, and when to measure it again. */
  private subtitlesFrom = 0;
  private nextMeasure = 0;
  private screen: StandardMaterial;
  private button: Mesh;
  private palm: Mesh;
  /** The palm and thumb as they're made, and how far the thumb has been moved since. */
  private shape: Float32Array;
  private bent = 0;
  private digits: DynamicTexture;
  private readout: Mesh;
  private shown = "";
  private raised = 0;
  private press = 0;
  private time = 0;

  constructor(
    private scene: Scene,
    private camera: UniversalCamera,
    sign = "12",
  ) {
    this.root = new TransformNode("handset", scene);
    this.root.parent = camera;
    this.root.rotation.copyFrom(HELD);

    const radio = buildRadio(scene, sign);
    const hand = buildHand(scene);
    this.led = radio.led;
    this.screen = radio.screen;
    this.button = radio.button;
    this.digits = radio.digits;
    this.readout = radio.readout;
    this.palm = hand.palm;
    this.shape = new Float32Array(this.palm.getVerticesData(VertexBuffer.PositionKind)!);
    const wrist = new TransformNode("handset-wrist", scene);
    wrist.parent = this.root;
    wrist.position.copyFrom(WRIST_AT);
    wrist.rotation.copyFrom(WRIST);
    const meshes = [...radio.meshes, ...hand.meshes, ...hand.arm];

    // Lit by its own light, and not by the flashlight, which is close enough to burn it out.
    this.light = new DirectionalLight("handset-light", new Vector3(0.5, -0.6, 0.8), scene);
    this.light.parent = camera;
    this.light.specular = new Color3(1, 0.97, 0.92);
    this.light.includedOnlyMeshes = [...meshes];
    // A little from the right, so that the side the fingers come around isn't black.
    this.fill = new DirectionalLight("handset-fill", new Vector3(-0.9, -0.2, 0.3), scene);
    this.fill.parent = camera;
    this.fill.specular = new Color3(0.8, 0.9, 1);
    this.fill.includedOnlyMeshes = [...meshes];
    for (const other of scene.lights) {
      if (other !== this.light && other !== this.fill && other.includedOnlyMeshes.length === 0) other.excludedMeshes.push(...meshes);
    }
    for (const mesh of meshes) {
      mesh.parent = hand.arm.includes(mesh) ? wrist : this.root;
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true;
      // Drawn after the house, so it never pokes into walls.
      mesh.renderingGroupId = 1;
    }
    // Drawn out of view until the first update. Left until it's raised, its shaders would hold up the game as they compile.
    drawClock(this.digits, "");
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
    // Half the width of the subtitles, as they're laid out: they grow with the text and the window, and a width worked out
    // here from the stylesheet went stale when it changed, and the hand sat over the words. Measured now and then, since asking
    // the page where something is costs a layout.
    if (this.time >= this.nextMeasure) {
      this.nextMeasure = this.time + MEASURE_EVERY;
      this.subtitlesFrom = (document.getElementById("comms")?.getBoundingClientRect().width ?? 0) / 2;
    }
    const subtitles = this.subtitlesFrom * (halfHeight / (window.innerHeight / 2));
    // As fast however many frames are drawn.
    if (this.time >= this.nextNoise) {
      this.nextNoise = this.time + NOISE_EVERY;
      for (let i = 0; i < this.noise.length; i++) this.noise[i] = Math.random();
    }
    const [aside, up, breaks, weak] = this.noise;
    // Brought toward the mouth to talk, and jittery when the signal is.
    const jitter = state.interference * 0.0015;
    // Swung with the walk, the other way from the flashlight, and held steadier while talking into it.
    const { step, amount } = state.walk;
    const walking = amount * (1 - 0.6 * this.press);
    // Smooth, lowest just after each foot comes down.
    const settle = Math.sin(step - 0.4) ** 2 - 0.5;
    const swing = -SWINGS * walking * Math.sin(step - 0.6);
    this.root.position.set(
      Math.max(-subtitles - REACH, 0.04 - halfWidth) + this.press * 0.01 + state.tremor.x * TREMBLES + (aside - 0.5) * jitter + swing,
      -halfHeight + HEIGHT - DROP * (1 - this.raised) + this.press * 0.02 + Math.sin(this.time * 1.4) * 0.0015 + state.tremor.y * TREMBLES + (up - 0.5) * jitter + DIPS * walking * settle,
      DISTANCE - this.press * 0.03 + PUSHES * walking * Math.sin(2 * step - 1.2),
    );
    this.root.rotation.set(HELD.x + state.tremor.y * TREMBLES_TURNING - TIPS * walking * settle, HELD.y, HELD.z + state.tremor.x * TREMBLES_TURNING + (TIPS / 2) * walking * Math.sin(step - 0.6));
    this.button.position.x = BUTTON + this.press * PRESSES;
    this.bendThumb();

    const breakingUp = state.interference > 0.2 && breaks < 0.35 + 0.4 * state.interference;
    const color = state.off ? LED.off : state.beat !== null ? (state.beat ? LED.receive : LED.off) : state.sending ? LED.send : breakingUp ? (weak < 0.5 ? LED.weak : LED.off) : state.receiving || state.pulse ? LED.receive : LED.idle;
    this.led.emissiveColor = colorOf(color);
    this.readout.isVisible = !breakingUp && !state.off;
    if (state.clock !== this.shown) {
      this.shown = state.clock;
      drawClock(this.digits, state.clock);
    }
    this.screen.emissiveColor = colorOf(state.off ? "#050605" : breakingUp ? "#12180c" : "#2b3a1a");
  }

  /** The thumb goes in with the button. The rest of the hand stays where it is. */
  private bendThumb() {
    if (Math.abs(this.press - this.bent) < 0.01) return;
    this.bent = this.press;
    const positions = this.shape.slice();
    for (let i = 0; i < positions.length; i += 3) positions[i] += PRESSES * this.press * share((positions[i + 1] + 0.04) / 0.035) * share((-0.03 - positions[i]) / 0.01);
    this.palm.updateVerticesData(VertexBuffer.PositionKind, positions);
  }
}

const share = (n: number) => Math.max(0, Math.min(1, n));
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
type Ctx = CanvasRenderingContext2D;

function painted(scene: Scene, name: string, color: string, sheen = 0, power = 20) {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.specularColor = new Color3(sheen, sheen, sheen);
  mat.specularPower = power;
  return mat;
}

/** One mesh for each material, and not one for each part. */
const merged = (group: Mesh[]) => [...new Set(group.map((m) => m.material))].map((mat) => Mesh.MergeMeshes(group.filter((m) => m.material === mat))!);

// ---- The walkie-talkie ----

/** The player sees the -z side. */
function buildRadio(scene: Scene, sign: string) {
  const body = painted(scene, "handset", "#ffffff", 0.04, 26);
  body.diffuseTexture = drawTexture(scene, "handset-face", 320, 640, drawFace);
  const plate = painted(scene, "handset-plate", "#0d0e10", 0.05, 60);
  const rubber = painted(scene, "handset-rubber", "#0c0c0d", 0.03, 12);
  const louver = painted(scene, "handset-louver", "#191a1c", 0.04, 24);
  const tick = painted(scene, "handset-tick", "#5d5f60");
  const alarm = painted(scene, "handset-alarm", "#7a2c0c", 0.04, 20);
  const led = painted(scene, "handset-led", "#000000", 0.05, 40);
  const screen = painted(scene, "handset-screen", "#000000");

  const parts: Mesh[] = [];
  const add = (mesh: Mesh, mat: StandardMaterial) => {
    mesh.material = mat;
    parts.push(mesh);
    return mesh;
  };
  const block = (mat: StandardMaterial, shape: Slab) => add(slab(scene, "handset-part", shape), mat);
  const round = (mat: StandardMaterial, profile: [number, number][], at: [number, number, number], more = {}) => add(turned(scene, "handset-part", profile, at, more), mat);

  // The set itself, and its battery, which clips on below. One picture goes over both.
  const whole = block(body, { size: [0.075, 0.113, 0.035], corner: [0.011, 0.0025], edge: 0.0042, at: [0, 0.0235, 0], worn: 0.9 });
  const battery = block(body, { size: [0.0742, 0.0415, 0.0345], corner: [0.0022, 0.009], edge: 0.0038, at: [0, -0.0545, 0.0003], worn: 0.9, taper: 0.03 });
  for (const mesh of [whole, battery]) {
    const at = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const uvs: number[] = [];
    for (let i = 0; i < at.length; i += 3) uvs.push(at[i] / 0.075 + 0.5, (at[i + 1] + 0.075) / 0.155);
    mesh.setVerticesData(VertexBuffer.UVKind, uvs);
  }
  block(rubber, { size: [0.0725, 0.003, 0.033], corner: 0.001, edge: 0.0005, at: [0, -0.0335, 0.0005] });
  // The screen, in its frame.
  block(plate, { size: [0.061, 0.0365, 0.004], corner: 0.004, edge: 0.0012, at: [0, 0.047, -0.0172], worn: 0.4 });
  block(screen, { size: [0.0515, 0.0265, 0.002], corner: 0.0015, edge: 0.0004, at: [0, 0.047, -0.0186] });
  for (let i = 0; i < 3; i++) block(rubber, { size: [0.0135, 0.0062, 0.004], corner: 0.0026, edge: 0.0016, at: [-0.0185 + i * 0.0185, 0.0205, -0.0185], worn: 0.8 });
  // The speaker.
  block(rubber, { size: [0.057, 0.0375, 0.001], corner: 0.0045, edge: 0.0006, at: [0, -0.0085, -0.0174] });
  for (let i = 0; i < 8; i++) block(louver, { size: [i === 0 || i === 7 ? 0.047 : 0.051, 0.0026, 0.0026], corner: 0.0012, edge: 0.0011, at: [0, 0.0069 - i * 0.0044, -0.0179], worn: 0.6 });

  // The antenna in its boot, the knob with its pointer, and the alarm button in its guard.
  const boot: [number, number][] = [[0, 0.0112], [0.006, 0.0112], [0.0075, 0.0098]];
  for (let i = 0; i < 5; i++) boot.push([0.0085 + i * 0.0042, 0.0092 - i * 0.0005], [0.011 + i * 0.0042, 0.0092 - i * 0.0005], [0.0113 + i * 0.0042, 0.0078 - i * 0.0005]);
  boot.push([0.031, 0.0062], [0.05, 0.0058], [0.075, 0.0053], [0.1, 0.005], [0.103, 0.0056], [0.109, 0.0056], [0.1115, 0.004], [0.112, 0]);
  round(rubber, boot, [-0.0235, 0.0785, 0.001], { lean: -0.22 });
  round(rubber, [[0, 0.0122], [0.0025, 0.0122], [0.0035, 0.011]], [0.0185, 0.079, 0], { around: 18 });
  round(plate, [[0.003, 0.0106], [0.0155, 0.0098], [0.0168, 0.009], [0.0172, 0.0075], [0.0172, 0]], [0.0185, 0.079, 0], { around: 28, flutes: 0.07 });
  block(tick, { size: [0.0018, 0.011, 0.0016], corner: 0.0007, edge: 0.0005, at: [0.0185, 0.0895, -0.0098] });
  round(rubber, [[0, 0.0072], [0.004, 0.0068], [0.0045, 0.0056]], [-0.0025, 0.079, -0.001]);
  round(alarm, [[0.003, 0.0052], [0.0072, 0.005], [0.0082, 0.0042], [0.0086, 0.0025], [0.0087, 0]], [-0.0025, 0.079, -0.001]);
  block(rubber, { size: [0.0105, 0.0105, 0.002], corner: 0.003, edge: 0.0008, at: [0.0285, 0.0718, -0.0172] });
  block(led, { size: [0.0078, 0.0078, 0.004], corner: 0.0034, edge: 0.0025, at: [0.0285, 0.0718, -0.0177] });

  // Screwed together.
  for (const [x, y] of [[-0.0305, -0.0685], [0.0305, 0.0105], [-0.0305, 0.0105]]) block(plate, { size: [0.004, 0.004, 0.001], corner: 0.0019, edge: 0.0005, at: [x, y, -0.0174] });

  // A strip of tape with the unit it belongs to.
  const tape = painted(scene, "handset-tape", "#ffffff");
  tape.diffuseTexture = drawTexture(scene, "handset-tape", 128, 64, (c, w, h) => drawTape(c, w, h, sign));
  const label = block(tape, { size: [0.0285, 0.0145, 0.0006], corner: 0.0005, edge: 0.0002 });
  label.position.set(-0.016, -0.053, -0.0172);
  label.rotation.z = 0.05;

  const ridges = [0, 1, 2, 3, 4].map((i) => slab(scene, "handset-part", { size: [0.0012, 0.0026, 0.012], corner: 0.0006, edge: 0.0005, at: [-0.0041, 0.012 - i * 0.006, 0] }));
  const button = Mesh.MergeMeshes([slab(scene, "handset-part", { size: [0.0085, 0.04, 0.02], corner: 0.0034, edge: 0.003 }), ...ridges])!;
  button.material = rubber;
  button.position.set(BUTTON, 0.026, 0);

  const digits = new DynamicTexture("handset-clock", { width: 192, height: 96 }, scene, true);
  const lcd = painted(scene, "handset-clock", "#000000");
  lcd.emissiveTexture = digits;
  const readout = MeshBuilder.CreatePlane("handset-part", { width: 0.049, height: 0.0245 }, scene);
  readout.position.set(0, 0.047, -0.02);
  readout.material = lcd;
  return { led, screen, button, digits, readout, meshes: [button, readout, ...merged(parts)] };
}

/** Worn plastic, over both the set and its battery. */
function drawFace(c: Ctx, w: number, h: number) {
  const rand = (from: number, to: number) => from + Math.random() * (to - from);
  // In metres, as it's built.
  const x = (m: number) => (m / 0.075 + 0.5) * w;
  const y = (m: number) => (1 - (m + 0.075) / 0.155) * h;
  const soft = (mx: number, my: number, rx: number, ry: number, color: string, strength: number) => {
    c.save();
    c.translate(x(mx), y(my));
    c.scale((rx / 0.075) * w, (ry / 0.155) * h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${color},${strength})`);
    g.addColorStop(0.5, `rgba(${color},${strength * 0.55})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  c.fillStyle = "#222427";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "120,124,130"},${rand(0.02, 0.09)})`;
    c.fillRect(rand(0, w), rand(0, h), rand(1, 2.4), rand(1, 2.4));
  }
  // Rubbed where it's held and set down, and grimy around what stands out.
  for (const [mx, my, rx, ry, strength] of [[-0.03, 0.074, 0.014, 0.016, 0.16], [0.032, 0.07, 0.01, 0.02, 0.14], [-0.034, -0.02, 0.008, 0.04, 0.14], [0, -0.07, 0.036, 0.008, 0.13], [0.01, 0.028, 0.03, 0.006, 0.07]]) soft(mx, my, rx, ry, "150,150,146", strength);
  for (const [my, ry] of [[0.047, 0.027], [0.0205, 0.011], [-0.0085, 0.028]]) soft(0, my, 0.042, ry, "0,0,0", 0.6);
  soft(-0.016, -0.053, 0.02, 0.012, "0,0,0", 0.4);
  c.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const [px, py, angle, length] = [rand(0, w), rand(0, h), rand(-0.9, 0.9) + (Math.random() < 0.5 ? Math.PI / 2 : 0), rand(6, 42)];
    c.strokeStyle = `rgba(165,168,170,${rand(0.06, 0.3)})`;
    c.lineWidth = rand(0.6, 1.5);
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px + Math.cos(angle) * length, py + Math.sin(angle) * length);
    c.stroke();
  }
  // Knocked corners and edges.
  for (let i = 0; i < 60; i++) {
    const isSide = Math.random() < 0.6;
    const [px, py] = isSide ? [Math.random() < 0.5 ? rand(0, 11) : rand(w - 11, w), rand(0, h)] : [rand(0, w), Math.random() < 0.5 ? rand(0, 12) : rand(h - 12, h)];
    c.fillStyle = `rgba(150,152,152,${rand(0.06, 0.28)})`;
    c.beginPath();
    c.ellipse(px, py, rand(0.8, 2.2), rand(1, 4.5), rand(-0.4, 0.4), 0, 7);
    c.fill();
  }
  c.fillStyle = "rgba(190,192,186,0.5)";
  c.font = "bold 17px Arial, sans-serif";
  c.fillText("RX 40", x(-0.0285), y(0.0695));
  // What the fingers keep the light from.
  for (const [at, thick, tip, slopes] of FINGERS) {
    for (let mx = tip - 0.008; mx < 0.04; mx += 0.005) soft(mx, at - 0.004 + (mx - SIDE) * slopes, 0.011, thick * 1.5, "0,0,0", 0.45);
  }
}

/** Marker strokes for each figure on the tape, from its top left, about 28 wide and 40 high. */
const MARKER: Record<string, number[][][]> = {
  "0": [[[14, 0], [4, 6], [1, 20], [4, 35], [14, 40], [24, 34], [27, 20], [24, 5], [14, 0]]],
  "1": [[[0, 9], [12, 0], [11, 40]]],
  "2": [[[0, 10], [6, 0], [20, 0], [24, 11], [16, 22], [0, 39], [28, 38]]],
  "3": [[[2, 4], [12, 0], [23, 4], [22, 15], [11, 19], [24, 25], [24, 36], [12, 40], [1, 36]]],
  "4": [[[19, 40], [19, 0], [0, 28], [27, 27]]],
  "5": [[[25, 1], [5, 1], [3, 18], [15, 15], [25, 22], [24, 35], [13, 40], [1, 36]]],
  "6": [[[22, 2], [12, 0], [3, 12], [0, 28], [5, 39], [17, 40], [24, 31], [20, 22], [9, 21], [2, 27]]],
  "7": [[[0, 1], [27, 0], [12, 40]]],
  "8": [[[14, 19], [4, 13], [5, 3], [14, 0], [22, 4], [22, 13], [14, 19], [3, 26], [3, 36], [13, 40], [24, 36], [24, 26], [14, 19]]],
  "9": [[[25, 13], [18, 19], [7, 18], [3, 9], [9, 1], [20, 0], [25, 9], [24, 26], [16, 40], [5, 39]]],
};

function drawTape(c: Ctx, w: number, h: number, sign: string) {
  c.fillStyle = "#6d6650";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${Math.random() < 0.6 ? "30,24,12" : "170,160,130"},${Math.random() * 0.16})`;
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 7, 1 + Math.random() * 2);
  }
  const edge = c.createLinearGradient(0, 0, w, 0);
  for (const [at, strength] of [[0, 0.5], [0.12, 0], [0.85, 0], [1, 0.6]]) edge.addColorStop(at, `rgba(24,18,8,${strength})`);
  c.fillStyle = edge;
  c.fillRect(0, 0, w, h);
  // In marker.
  c.strokeStyle = "#0d0b09";
  c.lineWidth = 8.5;
  c.lineCap = c.lineJoin = "round";
  const figures = [...sign];
  figures.forEach((figure, i) => {
    const left = 37 + (i - (figures.length - 2) / 2) * 29;
    for (const line of MARKER[figure] ?? []) {
      c.beginPath();
      for (const [x, y] of line) c.lineTo(left + x, 12 + y);
      c.stroke();
    }
  });
}

/** Which bars of a figure are lit for each digit: from the top, clockwise, and then the one in the middle. */
const BARS = ["1111110", "0110000", "1101101", "1111001", "0110011", "1011011", "1011111", "1110000", "1111111", "1111011"];
const LIT = "#9fd06a";
const UNLIT = "rgba(159,208,106,0.07)";

function drawClock(texture: DynamicTexture, text: string) {
  const c = texture.getContext() as Ctx;
  const { width: w, height: h } = texture.getSize();
  const back = c.createLinearGradient(0, 0, 0, h);
  back.addColorStop(0, "#151f0c");
  back.addColorStop(1, "#213013");
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  const [wide, high, thick, gap] = [34, 72, 10, 10];
  const widths = [...text].map((ch) => (ch === ":" ? 10 : wide));
  let x = (w - widths.reduce((sum, n) => sum + n + gap, -gap)) / 2;
  const top = (h - high) / 2;
  c.save();
  // Leaning, as they do.
  c.transform(1, 0, -0.08, 1, 0.08 * (h / 2), 0);
  c.lineWidth = thick;
  for (const [i, ch] of [...text].entries()) {
    c.fillStyle = LIT;
    if (ch === ":") for (const y of [0.3, 0.7]) c.fillRect(x, top + high * y - 5, 10, 10);
    else drawFigure(c, BARS[Number(ch)], x, top, wide, high, thick);
    x += widths[i] + gap;
  }
  c.restore();
  texture.update();
}

/** Those of its bars that aren't lit can still be made out. */
function drawFigure(c: Ctx, bars: string, x: number, y: number, w: number, h: number, thick: number) {
  const [l, r, t, m, b, s] = [x + thick / 2, x + w - thick / 2, y + thick / 2, y + h / 2, y + h - thick / 2, 2.5];
  const lines = [[l + s, t, r - s, t], [r, t - 2, r, m - 1], [r, m + 1, r, b + 2], [l + s, b, r - s, b], [l, m + 1, l, b + 2], [l, t - 2, l, m - 1], [l + s, m, r - s, m]];
  for (const [i, [x1, y1, x2, y2]] of lines.entries()) {
    c.strokeStyle = bars[i] === "1" ? LIT : UNLIT;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
}

// ---- The hand, in a leather glove ----

/** A finger around the side: each point of it, and how thick it is there. Padded between its joints. */
function fingerAlong([at, thick, tip, slopes]: (typeof FINGERS)[number]): Along[] {
  const points: [number, number, number, number][] = [
    [0.01, 0.045, 1.08, 1],
    [0.036, 0.0395, 1.1, 1],
    [SIDE - 0.001, 0.024, 1.07, 1],
    [SIDE + 0.0012, 0.004, 0.96, 1],
    [SIDE + 0.0006, -0.0135, 1.08, 1],
    [0.0415, -0.0258, 1.1, 0.98],
    [(0.0405 + tip) / 2 + 0.003, FRONT - 0.0016, 0.99, 0.95],
    [(0.04 + 2 * tip) / 3, FRONT - 0.0008, 1.02, 0.94],
    [tip + 0.003, FRONT + 0.0012, 0.95, 0.9],
    [tip - 0.0015, FRONT + 0.0026, 0.82, 0.88],
  ];
  return points.map(([x, z, by, flat]) => [x, at + (x - SIDE) * slopes, z, thick * by, thick * by * flat]);
}

function buildHand(scene: Scene) {
  const leather = painted(scene, "glove", "#1b1815", 0.04, 15);
  leather.bumpTexture = drawTexture(scene, "glove-bump", 256, 256, drawLeather);
  const fingered = painted(scene, "glove-finger", "#1b1815", 0.04, 15);
  fingered.bumpTexture = drawTexture(scene, "glove-finger-bump", 128, 256, drawFinger);

  const tubes = FINGERS.map(fingerAlong);
  const fingers = tubes.map(bone);
  const set: Field = (p) => Math.hypot(Math.max(0, Math.abs(p.x) - 0.0335), Math.max(0, Math.abs(p.y - 0.0025) - 0.0735), Math.max(0, Math.abs(p.z) - 0.0135)) - 0.004;
  const inPalm = palmField();
  const around = (except: number): Field => (p) => Math.min(set(p), inPalm(p), ...fingers.map((f, i) => (i === except ? Infinity : f(p))));

  const flesh = sculpt(scene, "glove", inPalm, v(-0.078, -0.15, -0.026), v(0.064, 0.05, 0.05), 0.003, worn);
  // Neither its back nor what's behind the set is ever seen.
  wrapped(flesh, 26, (normal, p) => normal.z < 0.45 && (p.z < 0.02 || Math.abs(p.x) > 0.034 || p.y < -0.068));
  shaded(flesh, around(-1), 0.016, 0.85);
  // With a seam down the thumb to the heel of the hand, which goes where the thumb does.
  const palm = Mesh.MergeMeshes([flesh, piping(scene, THUMB.slice(1).map(([x, y, z, r]) => v(x - 0.72 * r, y, z - 0.69 * r)), v(0, 0, 1), around(-1))])!;
  palm.setVerticesData(VertexBuffer.PositionKind, palm.getVerticesData(VertexBuffer.PositionKind)!, true);
  palm.material = leather;

  const near = (along: number, joint: number, spread: number) => Math.exp(-(((along - joint) / spread) ** 2));
  const pinched = (along: number) => -0.03 * near(along, 0.6, 0.02) - 0.035 * near(along, 0.715, 0.018) - 0.022 * near(along, 0.82, 0.02);
  const creased = (along: number) => 1 - 0.3 * near(along, 0.6, 0.012) - 0.4 * near(along, 0.715, 0.01) - 0.25 * near(along, 0.82, 0.016);
  const gloved = tubes.map((points, i) => {
    const slopes = Math.atan(FINGERS[i][3]);
    const tube = sweep(scene, "glove-finger", smooth(points, 5), v(-Math.sin(slopes), Math.cos(slopes), 0), { around: 16, round: 4, swell: pinched, tint: creased });
    tube.material = fingered;
    return shaded(tube, around(i), 0.012, 0.8);
  });
  // And one along the near side of each finger.
  for (const [i, points] of tubes.entries()) {
    const [, , , slopes] = FINGERS[i];
    const seam = piping(scene, points.slice(3).map(([x, y, z, wide, deep], n, all) => {
      const [before, after] = [all[Math.max(0, n - 1)], all[Math.min(all.length - 1, n + 1)]];
      const on = v(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize();
      const up = v(-slopes, 1, 0).normalize();
      const out = Vector3.Cross(on, up);
      return v(x, y, z).add(up.scale(wide * 0.79)).add(out.scale(deep * 0.61));
    }), v(0, 1, 0), around(i));
    seam.material = fingered;
    gloved.push(seam);
  }
  return { palm, meshes: [palm, ...merged(gloved)], arm: buildArm(scene, leather.bumpTexture as DynamicTexture) };
}

/** A seam, standing a little out of the leather. */
function piping(scene: Scene, points: Vector3[], reference: Vector3, over: Field) {
  const tube = sweep(scene, "glove-seam", smooth(points.map((p) => [p.x, p.y, p.z, 0.0009, 0.0009]), 4), reference, { around: 5, round: 2 });
  return shaded(tube, over, 0.01, 0.8);
}

/** Rubbed paler in places. */
function worn(p: Vector3): [number, number, number] {
  const by = 1 + 0.2 * lumps(p, 0.016) + 0.12 * lumps(p, 0.006);
  return [by, by, by];
}

/** The thumb, up from the heel of the hand, and how thick it is. */
const THUMB: Along[] = [[-0.016, -0.098, 0.022, 0.021], [-0.036, -0.07, 0.013, 0.0205], [-0.0475, -0.038, 0.004, 0.0158], [-0.0535, -0.01, -0.0015, 0.0122], [-0.0545, 0.006, -0.0045, 0.0118], [-0.0515, 0.021, -0.0085, 0.0117], [-0.0465, 0.0335, -0.012, 0.0095]];

/** The thumb, the ball of it, and the heel of the hand, all of a piece. */
function palmField(): Field {
  const turn = Matrix.RotationYawPitchRoll(WRIST.y, WRIST.x, WRIST.z);
  const inWrist = (y: number) => Vector3.TransformCoordinates(v(0, y, 0), turn).add(WRIST_AT);
  const bones = FINGERS.map(([at]) => bone([[0.03, at - 0.002, 0.038, 0.0115], [-0.014, -0.1, 0.034, 0.019]]));
  const heel = bone([[0.036, -0.066, 0.03, 0.0145], [0.016, -0.093, 0.026, 0.0205], [-0.01, -0.108, 0.026, 0.021]]);
  const wrist = bone([[-0.016, -0.1, 0.028, 0.026], [...inWrist(-0.03).asArray(), 0.0255]]);
  const whole = blend([blend(bones, 0.01), wrist, heel, bone(smooth(THUMB, 3))], 0.014);
  /** At the thumb's joints. */
  const crease = (p: Vector3, x: number, y: number) => (p.x < x + 0.02 ? 0.0008 * Math.exp(-(((p.y - y + (p.x - x) * 0.4) / 0.0022) ** 2)) : 0);
  return (p) => whole(p) + 0.0005 * lumps(p, 0.008) + crease(p, -0.0545, 0.004) + crease(p, -0.0545, 0.009) + crease(p, -0.0475, -0.036);
}

/** The glove's cuff and its strap, then the sleeve, in folds. Down from the wrist. */
function buildArm(scene: Scene, pores: DynamicTexture) {
  const cuff = painted(scene, "glove-cuff", "#191613", 0.04, 14);
  cuff.bumpTexture = pores;
  const strap = painted(scene, "glove-strap", "#0f0c0a", 0.03, 18);
  const snap = painted(scene, "glove-snap", "#2a2926", 0.12, 30);
  const cloth = painted(scene, "sleeve", "#12151c", 0.02, 8);
  cloth.bumpTexture = drawTexture(scene, "sleeve-bump", 128, 128, drawWeave);
  const parts: Mesh[] = [];
  const tube = (mat: StandardMaterial, rings: Along[], more: Parameters<typeof sweep>[4]) => {
    const mesh = sweep(scene, "sleeve-part", rings, v(1, 0, 0), more);
    mesh.material = mat;
    parts.push(mesh);
  };
  // Each is how far down, how wide and how deep.
  const rings = (...list: [number, number, number][]): Along[] => list.map(([y, wide, deep]) => [0, y, 0, wide, deep]);
  const gathers = (_: number, a: number) => 0.02 * Math.sin(a * 11) + 0.012 * Math.sin(a * 17 + 1);
  tube(cuff, smooth(rings([0.012, 0.025, 0.022], [0.002, 0.0305, 0.0265], [-0.012, 0.0315, 0.0275], [-0.02, 0.0335, 0.029], [-0.034, 0.036, 0.031], [-0.05, 0.036, 0.031]), 3), { around: 36, density: 26, swell: gathers, tint: (along) => 1 - 0.75 * share((along - 0.35) / 0.3) });
  tube(strap, rings([-0.0035, 0.0315, 0.0275], [-0.004, 0.0335, 0.0295], [-0.0148, 0.0335, 0.0295], [-0.0155, 0.0315, 0.0275]), { around: 28 });
  const button = turned(scene, "sleeve-part", [[0, 0.0052], [0.0012, 0.005], [0.002, 0.0038], [0.0016, 0.002], [0.0022, 0.0015], [0.0023, 0]], [0, 0, 0]);
  button.rotation.x = -Math.PI / 2;
  button.position.set(0.006, -0.0093, -0.029);
  button.material = snap;
  parts.push(button);

  /** It bunches above the wrist, and hangs in long folds below. */
  const folds = (along: number, a: number) => share((along - 0.28) / 0.12) * (0.05 * Math.sin(along * 34 + 2.2 * Math.sin(a + 0.6)) * (1 - 0.6 * along) + 0.03 * Math.sin(a * 3 + along * 9) + 0.018 * Math.sin(a * 7 - along * 16));
  tube(cloth, smooth(rings([-0.055, 0.035, 0.031], [-0.034, 0.0385, 0.0345], [-0.0285, 0.0405, 0.0365], [-0.03, 0.0432, 0.039], [-0.04, 0.0438, 0.0395], [-0.058, 0.0445, 0.04], [-0.0605, 0.0445, 0.04], [-0.063, 0.0468, 0.0425], [-0.09, 0.0485, 0.0445], [-0.13, 0.051, 0.047], [-0.18, 0.055, 0.05], [-0.3, 0.062, 0.056]), 5), { around: 30, density: 30, swell: folds });
  return merged(parts);
}

/** Pores, and the creases that come of wearing it. */
function drawLeather(c: Ctx, w: number, h: number) {
  const rand = (from: number, to: number) => from + Math.random() * (to - from);
  /** Past each edge too, so that it repeats. */
  const everywhere = (draw: () => void) => {
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        c.save();
        c.translate(dx, dy);
        draw();
        c.restore();
      }
    }
  };
  c.fillStyle = "#888";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    const [x, y, r, shade] = [rand(0, w), rand(0, h), rand(3, 7), Math.random() < 0.5 ? 60 : 190];
    everywhere(() => {
      c.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
      c.beginPath();
      c.ellipse(x, y, r, r * 0.8, 0, 0, 7);
      c.fill();
    });
  }
  for (let i = 0; i < 26; i++) {
    const [x, y, angle, length, sway, strength, wide] = [rand(0, w), rand(0, h), rand(-0.5, 0.5), rand(20, 90), rand(-16, 16), rand(0.15, 0.45), rand(1.5, 4)];
    everywhere(() => {
      c.translate(x, y);
      c.rotate(angle);
      c.strokeStyle = `rgba(0,0,0,${strength})`;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(length / 2, sway, length, 0);
      c.stroke();
    });
  }
  relief(c, w, h, 2.6);
}

/** All of a finger, with a seam down either side and its joints wrinkled. */
function drawFinger(c: Ctx, w: number, h: number) {
  const rand = (from: number, to: number) => from + Math.random() * (to - from);
  c.fillStyle = "#888";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const shade = Math.random() < 0.5 ? 60 : 190;
    c.fillStyle = `rgba(${shade},${shade},${shade},0.14)`;
    c.beginPath();
    c.ellipse(rand(0, w), rand(0, h), rand(2, 5), rand(1.5, 4), 0, 0, 7);
    c.fill();
  }
  for (const [at, spread] of [[0.655, 0.075], [0.82, 0.03]]) {
    for (let i = 0; i < 9; i++) {
      const y = h * (1 - at + rand(-1, 1) * spread);
      c.strokeStyle = `rgba(0,0,0,${rand(0.12, 0.34)})`;
      c.lineWidth = rand(2.5, 5.5);
      c.beginPath();
      c.moveTo(-4, y);
      c.bezierCurveTo(w * 0.3, y + rand(-7, 7), w * 0.7, y + rand(-7, 7), w + 4, y);
      c.stroke();
    }
  }
  for (const x of [0, w / 2, w]) {
    c.fillStyle = "rgba(0,0,0,0.7)";
    c.fillRect(x - 1.5, 0, 3, h);
    c.fillStyle = "rgba(255,255,255,0.5)";
    for (let y = 0; y < h; y += 7) c.fillRect(x - 6, y, 2.5, 4);
  }
  relief(c, w, h, 2.6);
}
