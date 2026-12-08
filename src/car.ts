import { Color3, Constants, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexData } from "./babylon";
import { sharpness } from "./surface";
import { drawTexture } from "./drawn";
import { Kit, type Vec } from "./kit";
import type { World } from "./world";
import { isMotel } from "./site";
import { HIGHWAY } from "./motelSpots";

const GROUND = -0.15;
/** Beyond the fence, a little along from the gate, and the way it drives off. At the motel, on the gravel in front of the chain. */
const PARKED = new Vector3(4.7, GROUND, isMotel ? HIGHWAY.parked : -10.9);
const OFF = new Vector3(-1, 0, 0);
const BODY = "#16191f";
const DOORS = "#85877f";
const BUMPER = "#0e1013";

/**
 * How lit the inside of it is with somebody in it, how much more while they talk, and how fast that follows, per second. Sitting
 * quiet it's only just lit (2026-12-01): at 0.1 the whole cabin glowed like a lantern, and read as full of something. Talking it
 * comes up to about what it was, so their voice still shows.
 */
const IDLE = 0.045;
/** The light over the seats, left on while they're out of it. */
const DOME = 0.12;
const TALKING = 0.3;
const FOLLOWS = 9;
/** How bright the small lights along it are, and the headlights. */
const MARKERS = 0.75;
const HEADLIGHTS = 1.1;
/** Seconds they're all out for as the house takes hold. */
const HELD_OUT = 9;
/** Seconds to start it, metres per second each second, at most, and how far off it's gone. */
const STARTS_IN = 1.8;
const PULLS = 1.5;
const TOP_SPEED = 9;
const GONE = 60;
/** Seconds each headlight flash is on and off for, and how fast the lamps follow meanwhile. */
const FLASH_ON = 0.24;
const FLASH_OFF = 0.22;
const FLASH_FOLLOWS = 40;
/** Seconds after they're asked before they flash, about the time it takes to find the switch. */
const FLASH_AFTER = 0.9;
/** How much of the lit glass shows over what's inside: tinted, so the cabin is a dim space behind it rather than a lit box. */
const GLASS = 0.42;
/** How much of the light in there the near glass gives off itself. */
const NEAR_GLOW = 0.5;
/**
 * How much more of the glass shows while they talk (2026-12-01): the lit pane is most of what's seen, and they're a vague shape
 * behind it. Clear glass showed the dash, wheel and seats, and them as a hard black cut-out.
 */
const TALK_FOGS = 0.24;
/** How much of the cabin's light is on them, so they're a dim shape and not a black hole with a halo. */
const FIGURE_LIT = 0.1;
/** The light over the seats as it drives off with somebody in the back, both shapes seen through clearer glass. */
const LEAVING = 0.2;
/** Shells around somebody, each bigger and fainter, so their edge is soft and no detail of them can be made out. */
const SHELLS: [number, number][] = [
  [1.1, 0.3],
  [1.22, 0.1],
];
/** How much of the cabin's light falls on the seats and dash, so they're darker shapes than what's lit and lighter than them. */
const FITTINGS_LIT = 0.6;
const CABIN = new Vector3(-0.1, 1.1, 0.72);

interface Lamp {
  glow: Mesh;
  material: StandardMaterial;
  color: Color3;
}

/**
 * Dispatch's car, outside the fence. They're a shape against the lit glass, and the inside of it brightens as they talk, which
 * it doesn't for the ghost. While they're away from it the light over the seats is left on and the seat's empty, so somebody at a
 * window can tell. Asked, they flash the headlights, which nothing else can do for them.
 */
export class Car {
  private root: TransformNode;
  private glass: StandardMaterial;
  private backdrop: StandardMaterial;
  private markers: Lamp[] = [];
  private headlights: Lamp[] = [];
  private beam: StandardMaterial;
  /** Seats, dash and wheel, faintly lit with the cabin. */
  private fittings!: StandardMaterial;
  /** Theirs, and whoever's in the back. */
  private figures: StandardMaterial[] = [];
  /** 0..1, how much they're talking just now, eased. */
  private talk = 0;
  /** How lit each is now. */
  private cabin = 0;
  private marked = 0;
  private lit = 0;
  /** The stage last seen in play: none until they're in, so a visit taken up again at its stage isn't that stage arriving. */
  private stage: number | null = null;
  private outUntil = 0;
  private leavesAt: number | null = null;
  private speed = 0;
  private engine: ReturnType<World["audio"]["startEngine"]> | null = null;
  /** Their shape against the window, and whoever's in the back as it drives off. */
  private driver: TransformNode;
  private passenger: TransformNode;
  private sway = 0;
  private flashFrom = -Infinity;

  constructor(private world: World) {
    const { scene, house } = world;
    this.root = new TransformNode("car", scene);
    this.root.position.copyFrom(PARKED);

    // Drawn around its own middle, its front toward -x.
    const k = new Kit(scene, house.finishes);
    k.box("shiny", [-2.3, 0.3, -0.88], [2.3, 0.76, 0.88], BODY);
    for (const [x1, x2] of [[-2.36, -2.2], [2.2, 2.36]]) k.box("shiny", [x1, 0.26, -0.84], [x2, 0.52, 0.84], BUMPER);
    k.box("shiny", [-2.22, 0.76, -0.8], [-1, 0.84, 0.8], BODY);
    k.box("shiny", [1.4, 0.76, -0.8], [2.24, 0.88, 0.8], BODY);
    for (const side of [-1, 1]) {
      const across = (from: number, to: number): [number, number] => (side > 0 ? [from, to] : [-to, -from]);
      const panel = (x1: number, x2: number, y1: number, y2: number, from: number, to: number, color: string) => {
        const [z1, z2] = across(from, to);
        k.box("shiny", [x1, y1, z1], [x2, y2, z2], color);
      };
      panel(-0.95, 0.08, 0.36, 0.75, 0.88, 0.895, DOORS);
      panel(0.11, 1.1, 0.36, 0.75, 0.88, 0.895, DOORS);
      panel(-0.95, -0.78, 0.93, 1.04, 0.86, 0.98, BODY);
      for (const x of [-1.5, 1.5]) {
        k.rod("matte", [x, 0.33, side * 0.7], [x, 0.33, side * 0.91], 0.66, "#0a0a0b", 0.66, 20);
        k.rod("shiny", [x, 0.33, side * 0.9], [x, 0.33, side * 0.92], 0.34, "#3d4043", 0.34, 14);
      }
      for (const [x1, x2] of [[-1.08, -0.5], [0.24, 0.22], [1.48, 1]]) k.rod("shiny", [x1, 0.78, side * 0.79], [x2, 1.36, side * 0.63], 0.07, BODY);
    }
    k.box("shiny", [-0.54, 1.33, -0.66], [1.04, 1.41, 0.66], BODY);
    // The light bar on its feet, blue and red either side of a clear middle.
    k.box("matte", [0.04, 1.41, -0.6], [0.34, 1.44, 0.6], "#0b0c0e");
    k.box("shiny", [0.06, 1.44, -0.58], [0.32, 1.54, -0.07], "#14224a");
    k.box("shiny", [0.06, 1.44, -0.07], [0.32, 1.52, 0.07], "#6d6e6a");
    k.box("shiny", [0.06, 1.44, 0.07], [0.32, 1.54, 0.58], "#4a1414");
    // Grille, headlamps and tail lamps, the bar across the front, and black round the wheels.
    k.box("matte", [-2.33, 0.44, -0.42], [-2.29, 0.72, 0.42], "#050607");
    for (const side of [-1, 1]) {
      const [z1, z2] = side > 0 ? [0.48, 0.82] : [-0.82, -0.48];
      k.box("shiny", [-2.33, 0.54, z1], [-2.29, 0.7, z2], "#b9b3a2");
      k.box("shiny", [2.29, 0.52, z1], [2.33, 0.7, z2], "#4c0b08");
      k.rod("matte", [-2.52, 0.3, side * 0.34], [-2.52, 0.8, side * 0.34], 0.05, "#08090a");
      k.rod("matte", [-2.52, 0.4, side * 0.34], [-2.34, 0.4, side * 0.34], 0.04, "#08090a");
      for (const x of [-1.5, 1.5]) k.box("matte", [x - 0.43, 0.3, side > 0 ? 0.88 : -0.886], [x + 0.43, 0.68, side > 0 ? 0.886 : -0.88], "#040405");
    }
    k.rod("matte", [-2.52, 0.74, -0.34], [-2.52, 0.74, 0.34], 0.05, "#08090a");
    k.rod("shiny", [1.9, 0.86, -0.6], [2.05, 1.75, -0.6], 0.012, "#0c0c0c", 0.004, 4);
    const built = k.build([]);

    this.glass = new StandardMaterial("car-glass", scene);
    this.glass.diffuseColor = Color3.FromHexString("#07090c");
    this.glass.specularColor = new Color3(0.04, 0.04, 0.04);
    this.glass.specularPower = sharpness(0.2);
    const windows = new Mesh("car-glass", scene);
    slopes([-1.06, 1.46, 0.78, 0.79], [-0.48, 0.98, 1.34, 0.62]).applyToMesh(windows);
    windows.material = this.glass;
    // After the soft edges of whoever's inside, so the glass is over them.
    windows.alphaIndex = 1;
    // The light inside, on the far side of the cabin: what they're seen against.
    this.backdrop = new StandardMaterial("car-inner", scene);
    this.backdrop.disableLighting = true;
    this.backdrop.diffuseColor = Color3.Black();
    this.backdrop.specularColor = Color3.Black();
    // Lit from the light over the seats: bright under the roof, falling off to nothing by the seats.
    this.backdrop.diffuseTexture = drawTexture(scene, "car-inner", 4, 64, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.45, "#b0b0b0");
      g.addColorStop(1, "#505050");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    const inner = new Mesh("car-inner", scene);
    slopes([-1.02, 1.42, 0.78, 0.75], [-0.46, 0.95, 1.33, 0.58], true).applyToMesh(inner);
    inner.material = this.backdrop;

    const halo = drawTexture(scene, "car-halo", 64, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.1, "#999");
      g.addColorStop(0.25, "#3a3a3a");
      g.addColorStop(0.5, "#101010");
      g.addColorStop(1, "#000");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    halo.getAlphaFromRGB = true;
    const glowing = () => {
      const m = new StandardMaterial("car-lamp", scene);
      m.disableLighting = true;
      m.diffuseColor = m.specularColor = Color3.Black();
      m.emissiveColor = Color3.Black();
      m.opacityTexture = halo;
      m.alphaMode = Constants.ALPHA_ADD;
      m.backFaceCulling = false;
      return m;
    };
    const lamp = (at: Vec, size: number, color: string): Lamp => {
      const material = glowing();
      const glow = MeshBuilder.CreatePlane("car-lamp", { size }, scene);
      glow.material = material;
      glow.position.set(...at);
      glow.billboardMode = Mesh.BILLBOARDMODE_ALL;
      return { glow, material, color: Color3.FromHexString(color) };
    };
    for (const side of [-1, 1]) {
      this.markers.push(lamp([-2.2, 0.6, side * 0.93], 0.5, "#c8791c"), lamp([2.2, 0.66, side * 0.93], 0.5, "#b01510"));
      this.headlights.push(lamp([-2.38, 0.62, side * 0.66], 1.8, "#fff0d0"));
    }
    // What they throw on the road.
    this.beam = glowing();
    const road = MeshBuilder.CreateGround("car-lamp", { width: 11, height: 4.6 }, scene);
    road.material = this.beam;
    road.position.set(-7.2, 0.03, 0);

    const lights = [road, ...[...this.markers, ...this.headlights].map((l) => l.glow)];
    for (const mesh of lights) mesh.applyFog = false;

    // Seen through the glass, which lets some of what's inside through, as dark shapes against the lit far side.
    this.glass.alpha = GLASS;
    this.glass.backFaceCulling = false;
    const dark = (name: string, alpha = 1) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true;
      m.diffuseColor = Color3.Black();
      m.specularColor = Color3.Black();
      m.emissiveColor = Color3.Black();
      m.alpha = alpha;
      return m;
    };
    this.fittings = dark("car-inside");
    const solid = this.fittings;
    const inside: Mesh[] = [];
    const block = (from: Vec, to: Vec) => {
      const b = MeshBuilder.CreateBox("car-inside", { width: to[0] - from[0], height: to[1] - from[1], depth: to[2] - from[2] }, scene);
      b.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
      b.material = solid;
      inside.push(b);
    };
    // The floor of it, over the top of the body, which the moon lit grey through the glass.
    block([-1.0, 0.755, -0.8], [1.4, 0.775, 0.8]);
    // The dash under the windscreen, and the wheel in front of them, seen side on as a bar tipped toward them.
    block([-1.02, 0.76, -0.68], [-0.74, 0.92, 0.68]);
    const wheel = MeshBuilder.CreateTorus("car-inside", { diameter: 0.36, thickness: 0.035, tessellation: 20 }, scene);
    wheel.position.set(-0.52, 1.0, 0.3);
    wheel.rotation.z = -0.95;
    wheel.material = solid;
    const column = MeshBuilder.CreateCylinder("car-inside", { height: 0.32, diameter: 0.05, tessellation: 8 }, scene);
    column.position.set(-0.66, 0.92, 0.3);
    column.rotation.z = -0.95;
    column.material = solid;
    inside.push(wheel, column);
    // Both front seat backs, well behind whoever's in them, with a headrest that reads as seat and not as somebody else.
    for (const side of [-1, 1]) {
      block([0.12, 0.76, side * 0.3 - 0.22], [0.22, 1.12, side * 0.3 + 0.22]);
      block([0.13, 1.12, side * 0.3 - 0.13], [0.21, 1.24, side * 0.3 + 0.13]);
    }
    // The back seat.
    block([0.98, 0.76, -0.62], [1.12, 1.0, 0.62]);
    this.driver = person(scene, dark, "car-driver", [-0.12, 0, 0.3]);
    this.passenger = person(scene, dark, "car-passenger", [0.72, 0, 0.3]);
    this.passenger.setEnabled(false);
    for (const node of [this.driver, this.passenger]) for (const mesh of node.getChildMeshes()) this.figures.push(mesh.material as StandardMaterial);

    for (const mesh of [...built, windows, inner, ...lights, ...inside]) {
      mesh.parent = this.root;
      mesh.isPickable = false;
    }
    for (const node of [this.driver, this.passenger]) node.parent = this.root;
    this.light();
  }

  get meshes() {
    return this.root.getChildMeshes();
  }

  /** About where their head is, to see whether the car can be seen. */
  get cabinAt() {
    return this.root.position.add(CABIN);
  }

  /** Two flashes of the headlights, a moment from now. Not while the house has every light out. */
  flash() {
    this.flashFrom = this.world.clock.time + FLASH_AFTER;
  }

  /** Dispatch has seen who they took for the player to it, and it's in the back. */
  driveOff() {
    if (this.leavesAt !== null) return;
    this.passenger.setEnabled(true);
    this.leavesAt = this.world.clock.time + STARTS_IN;
    this.engine = this.world.audio.startEngine(this.root.position);
  }

  /** Held dark, so it can't flash for them. */
  get isOut() {
    return this.world.clock.time < this.outUntil;
  }

  update(dt: number) {
    const { walkie, hold, clock, claim } = this.world;
    if (this.world.player.enteredAt === null) this.stage = null;
    else if (this.stage === null) this.stage = hold.stage;
    else if (hold.stage !== this.stage) {
      if (hold.stage === 3) this.outUntil = clock.time + HELD_OUT;
      this.stage = hold.stage;
    }
    const isOut = clock.time < this.outUntil;
    // They think they're about to be off home.
    const isGoing = this.leavesAt !== null || claim.isOpen || walkie.isSignedOff;
    const ease = 1 - Math.exp(-dt * FOLLOWS);
    const isTalking = walkie.isDispatchTalking;
    const voice = isTalking ? TALKING * (0.6 + 0.4 * Math.sin(clock.time * 13) * Math.sin(clock.time * 7.3)) : 0;
    const { isAway } = walkie;
    const isLeaving = this.leavesAt !== null;
    this.cabin += ((isOut ? 0 : isLeaving ? LEAVING : isAway ? DOME : IDLE + voice) - this.cabin) * ease;
    this.talk += ((isTalking && !isLeaving ? 1 : 0) - this.talk) * (1 - Math.exp(-dt * 4));
    this.glass.alpha = GLASS + TALK_FOGS * this.talk;
    this.marked += ((isOut ? 0 : MARKERS) - this.marked) * ease;
    // Flashed, they're the other way round from how they were.
    const since = clock.time - this.flashFrom;
    const isFlashing = !isOut && since > 0 && since < 2 * FLASH_ON + FLASH_OFF;
    const flipped = isFlashing && (since < FLASH_ON || since > FLASH_ON + FLASH_OFF);
    const on = !isOut && isGoing !== flipped;
    this.lit += ((on ? HEADLIGHTS : 0) - this.lit) * (isFlashing ? 1 - Math.exp(-dt * FLASH_FOLLOWS) : ease);
    this.light();
    // Out of the car they're not in it, and talking they move a little.
    if (this.driver.isEnabled(false) === isAway) this.driver.setEnabled(!isAway);
    const sway = isTalking ? 0.012 * Math.sin(clock.time * 2.3) + 0.006 * Math.sin(clock.time * 5.1) : 0;
    if (Math.abs(sway - this.sway) > 0.001) {
      this.driver.position.x += sway - this.sway;
      this.sway = sway;
    }
    if (this.leavesAt !== null && clock.time > this.leavesAt) this.drive(dt);
  }

  private drive(dt: number) {
    if (Vector3.Distance(this.root.position, PARKED) > GONE) {
      this.engine?.stop();
      this.engine = null;
      this.root.setEnabled(false);
      return;
    }
    this.speed = Math.min(TOP_SPEED, this.speed + PULLS * dt);
    OFF.scaleAndAddToRef(this.speed * dt, this.root.position);
    this.engine?.follow(this.root.position, this.speed / TOP_SPEED);
  }

  /** Seconds it's been driving off, for a guest's game (`Mirror.extras`), or null while it's parked. */
  get leaving() {
    const { leavesAt } = this;
    const gone = leavesAt === null ? -1 : this.world.clock.time - leavesAt;
    return gone > 0 ? Math.round(gone * 10) / 10 : null;
  }

  /** A guest's game: from when the host's set off, so it pulls away smoothly here rather than in the steps it's sent in. */
  followLeaving(gone: number | null) {
    if (gone === null) {
      this.leftAt = null;
      this.shownFar = -1;
      return;
    }
    const at = this.world.clock.time - gone;
    if (this.leftAt === null || Math.abs(this.leftAt - at) > 0.5) this.leftAt = at;
  }

  private leftAt: number | null = null;
  /** How far `showLeaving` last put it. */
  private shownFar = -1;

  /** Each frame in a guest's game: where it's got to, as the host's drives it (from rest, gathering speed to its top). */
  showLeaving() {
    if (this.leftAt === null || !this.root.isEnabled(false)) return;
    const t = this.world.clock.time - this.leftAt;
    const speeds = TOP_SPEED / PULLS;
    const far = Math.min(GONE + 1, t < speeds ? 0.5 * PULLS * t * t : 0.5 * PULLS * speeds * speeds + TOP_SPEED * (t - speeds));
    // Set only when it's moved: setting it at all redraws the shadows it's in.
    if (far === this.shownFar) return;
    this.shownFar = far;
    PARKED.addToRef(OFF.scale(far), this.root.position);
  }

  /** How lit it is, for a guest's game, which doesn't run `update` (`Mirror.extras`). */
  get lighting() {
    return [this.cabin, this.marked, this.lit, this.talk];
  }

  showLighting([cabin, marked, lit, talk]: number[]) {
    [this.cabin, this.marked, this.lit, this.talk] = [cabin ?? 0, marked ?? 0, lit ?? 0, talk ?? 0];
    this.glass.alpha = GLASS + TALK_FOGS * this.talk;
    this.light();
  }

  private light() {
    this.glass.emissiveColor.set(1.3 * this.cabin * NEAR_GLOW, this.cabin * NEAR_GLOW, 0.55 * this.cabin * NEAR_GLOW);
    this.backdrop.emissiveColor.set(1.3 * this.cabin, this.cabin, 0.55 * this.cabin);
    this.backdrop.emissiveColor.scaleToRef(FITTINGS_LIT, this.fittings.emissiveColor);
    for (const m of this.figures) this.backdrop.emissiveColor.scaleToRef(FIGURE_LIT, m.emissiveColor);
    for (const { material, color } of this.markers) color.scaleToRef(this.marked, material.emissiveColor);
    for (const { glow, material, color } of this.headlights) {
      color.scaleToRef(this.lit, material.emissiveColor);
      glow.isVisible = this.lit > 0.01;
    }
    this.beam.emissiveColor.set(0.16 * this.lit, 0.147 * this.lit, 0.12 * this.lit);
  }
}

/**
 * Somebody sitting, seen only as a dark shape: a head, shoulders and nothing more, in fainter shells that blur where they end.
 * Sat at `at`, which is the floor under them; the shells grow from about their chest.
 */
function person(scene: Mesh["_scene"], dark: (name: string, alpha?: number) => StandardMaterial, name: string, at: Vec) {
  const node = new TransformNode(name, scene);
  node.position.set(at[0], at[1] + 1, at[2]);
  const head = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 10 }, scene);
  head.scaling.set(0.19, 0.24, 0.18);
  head.position.y = 0.17;
  const neck = MeshBuilder.CreateCylinder(name, { height: 0.12, diameter: 0.1, tessellation: 10 }, scene);
  neck.position.y = 0.04;
  const torso = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 12 }, scene);
  torso.scaling.set(0.3, 0.46, 0.52);
  torso.position.y = -0.13;
  // A peaked cap, so it's an officer's shape and not just somebody's.
  const crown = MeshBuilder.CreateCylinder(name, { height: 0.07, diameterTop: 0.23, diameterBottom: 0.19, tessellation: 12 }, scene);
  crown.position.y = 0.29;
  const peak = MeshBuilder.CreateBox(name, { width: 0.1, height: 0.015, depth: 0.17 }, scene);
  peak.position.set(-0.11, 0.255, 0);
  peak.rotation.z = 0.25;
  const body = Mesh.MergeMeshes([head, neck, torso, crown, peak], true)!;
  body.material = dark(name);
  const meshes = [body];
  for (const [size, alpha] of SHELLS) {
    const shell = body.clone(name);
    shell.scaling.setAll(size);
    shell.material = dark(name, alpha);
    shell.alphaIndex = 0;
    meshes.push(shell);
  }
  for (const mesh of meshes) {
    mesh.parent = node;
    mesh.isPickable = false;
  }
  return node;
}

/** Four sloping sides, from a low edge to a high one: x from and to, how high, and half how wide. */
function slopes([x1, x2, y1, z1]: number[], [x3, x4, y2, z2]: number[], isInward = false) {
  const low = [[x1, y1, -z1], [x2, y1, -z1], [x2, y1, z1], [x1, y1, z1]];
  const high = [[x3, y2, -z2], [x4, y2, -z2], [x4, y2, z2], [x3, y2, z2]];
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const first = positions.length / 3;
    positions.push(...low[i], ...low[j], ...high[j], ...high[i]);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  // The first one faces -z, or +z from inside.
  if (normals[2] > 0 !== isInward) {
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    VertexData.ComputeNormals(positions, indices, normals);
  }
  return Object.assign(new VertexData(), { positions, indices, normals, uvs });
}
