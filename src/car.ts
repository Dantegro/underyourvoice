import { Color3, Constants, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexData } from "./babylon";
import { Kit, type Vec } from "./kit";
import { drawTexture } from "./textures";
import type { World } from "./world";

const GROUND = -0.15;
/** Beyond the fence, a little along from the gate, and the way it drives off. */
const PARKED = new Vector3(4.7, GROUND, -10.9);
const OFF = new Vector3(-1, 0, 0);
const BODY = "#16191f";
const DOORS = "#85877f";
const BUMPER = "#0e1013";

/** How lit the inside of it is with somebody in it, how much more while they talk, and how fast that follows, per second. */
const IDLE = 0.05;
const TALKING = 0.24;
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

interface Lamp {
  glow: Mesh;
  material: StandardMaterial;
  color: Color3;
}

/**
 * Dispatch's car, outside the fence. They're never seen, but it's always there, and the inside of it brightens as they talk.
 * It doesn't for the ghost, and it's dark while they're away from it, so somebody at a window can tell.
 */
export class Car {
  private root: TransformNode;
  private glass: StandardMaterial;
  private markers: Lamp[] = [];
  private headlights: Lamp[] = [];
  private beam: StandardMaterial;
  /** How lit each is now. */
  private cabin = 0;
  private marked = 0;
  private lit = 0;
  private stage = 0;
  private outUntil = 0;
  private leavesAt: number | null = null;
  private speed = 0;
  private engine: ReturnType<World["audio"]["startEngine"]> | null = null;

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
    k.box("shiny", [0.05, 1.41, -0.56], [0.33, 1.53, -0.05], "#14224a");
    k.box("shiny", [0.05, 1.41, 0.05], [0.33, 1.53, 0.56], "#4a1414");
    k.rod("shiny", [1.9, 0.86, -0.6], [2.05, 1.75, -0.6], 0.012, "#0c0c0c", 0.004, 4);
    const built = k.build([]);

    this.glass = new StandardMaterial("car-glass", scene);
    this.glass.diffuseColor = Color3.FromHexString("#07090c");
    this.glass.specularColor = new Color3(0.25, 0.25, 0.25);
    const windows = new Mesh("car-glass", scene);
    slopes([-1.06, 1.46, 0.78, 0.79], [-0.48, 0.98, 1.34, 0.62]).applyToMesh(windows);
    windows.material = this.glass;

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
    for (const mesh of [...built, windows, ...lights]) {
      mesh.parent = this.root;
      mesh.isPickable = false;
    }
    this.light();
  }

  get meshes() {
    return this.root.getChildMeshes();
  }

  /** Dispatch has seen who they took for the player to it. */
  driveOff() {
    if (this.leavesAt !== null) return;
    this.leavesAt = this.world.clock.time + STARTS_IN;
    this.engine = this.world.audio.startEngine(this.root.position);
  }

  update(dt: number) {
    const { walkie, hold, clock, claim } = this.world;
    if (hold.stage !== this.stage) {
      if (hold.stage === 3) this.outUntil = clock.time + HELD_OUT;
      this.stage = hold.stage;
    }
    const isOut = clock.time < this.outUntil;
    // They think they're about to be off home.
    const isGoing = this.leavesAt !== null || claim.isOpen || walkie.isSignedOff;
    const ease = 1 - Math.exp(-dt * FOLLOWS);
    const voice = walkie.isDispatchTalking ? TALKING * (0.6 + 0.4 * Math.sin(clock.time * 13) * Math.sin(clock.time * 7.3)) : 0;
    this.cabin += ((isOut || walkie.isAway ? 0 : IDLE + voice) - this.cabin) * ease;
    this.marked += ((isOut ? 0 : MARKERS) - this.marked) * ease;
    this.lit += ((isOut || !isGoing ? 0 : HEADLIGHTS) - this.lit) * ease;
    this.light();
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
    this.root.position.addInPlace(OFF.scale(this.speed * dt));
    this.engine?.follow(this.root.position, this.speed / TOP_SPEED);
  }

  private light() {
    this.glass.emissiveColor.set(1.3 * this.cabin, this.cabin, 0.55 * this.cabin);
    for (const { material, color } of this.markers) color.scaleToRef(this.marked, material.emissiveColor);
    for (const { glow, material, color } of this.headlights) {
      color.scaleToRef(this.lit, material.emissiveColor);
      glow.isVisible = this.lit > 0.01;
    }
    this.beam.emissiveColor.set(0.16 * this.lit, 0.147 * this.lit, 0.12 * this.lit);
  }
}

/** Four sloping sides, from a low edge to a high one: x from and to, how high, and half how wide. */
function slopes([x1, x2, y1, z1]: number[], [x3, x4, y2, z2]: number[]) {
  const low = [[x1, y1, -z1], [x2, y1, -z1], [x2, y1, z1], [x1, y1, z1]];
  const high = [[x3, y2, -z2], [x4, y2, -z2], [x4, y2, z2], [x3, y2, z2]];
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const first = positions.length / 3;
    positions.push(...low[i], ...low[j], ...high[j], ...high[i]);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  // The first one faces -z.
  if (normals[2] > 0) {
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    VertexData.ComputeNormals(positions, indices, normals);
  }
  return Object.assign(new VertexData(), { positions, indices, normals });
}
