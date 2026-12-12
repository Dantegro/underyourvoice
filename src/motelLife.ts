import { Color3, Constants, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "./babylon";
import { Flicker } from "./clock";
import { drawTexture } from "./drawn";
import type { Ghost } from "./ghost";
import type { Room } from "./house";
import { UNIT_DEEP } from "./motel";
import { SCREENS, type Screen } from "./motelFurnish";
import { BOARDED, LOT_LAMP, VACANCY } from "./motelOutside";
import { HIGHWAY } from "./motelSpots";
import { sharpness } from "./surface";
import { the, vary } from "./vary";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** A set left on in the room with no number comes back on by itself, this long after it's switched off and they've gone out. */
const BACK_ON = [18, 40];
/** How far in front of a screen its light lies on the floor, and how wide. */
const GLOW_OUT = 1.25;
const GLOW_WIDE = 2.6;

/** The ice machine, in the corridor opposite reception: where its front is. */
const ICE = new Vector3(-0.55, 1.1, 6.02);
/** Seconds between its runs, and of a run, which ends with the ice let go. It runs sooner with the ghost by it. */
const ICE_RESTS = [70, 160];
const ICE_RUNS = [10, 22];
const ICE_NEAR = 5;
const ICE_NEAR_RESTS = 25;
/** How loud its compressor is to anything listening, and ice asked for by hand. */
const ICE_COVERS = 0.6;
const ICE_ASKED = 0.9;

/** The road past the lot: where a car's heard from, how far it's seen along it, and how long it takes to go by. */
// In the far lane of the highway (`motelOutside.ts`), going east, on the right: clear of the police car on the near shoulder.
// From where it comes out of the fog to where it goes back in: about 80 km/h.
const ROAD = { z: HIGHWAY.lane, from: -170, to: 170, y: 0.5 };
const PASSES = 15;
/**
 * Where along the road its lights cross the units' back walls, through their front windows: from well before it's level
 * with them, its lamps pointing ahead, so that the sweep takes about three seconds at its speed and can be looked at.
 */
const WALLS_FROM = -50;
const WALLS_TO = 18;
/** Seconds it's heard for, round the moment it's in front of the lot: further off, it's lost in the fog's quiet. */
const HEARD = 7.5;
/** Seconds between one car and the next, and before the first, from when they went in. */
const CARS = [150, 330];
const FIRST_CAR = [50, 110];
/**
 * The lot's sodium lamp, failing as they do at the end: off a while, then it strikes, a dim pink that flickers, warms through
 * to orange, and cuts out. Seconds in each go round, and when in it each part ends: the strike, the warming, out again.
 */
const CYCLE = 97;
const LAMP_STRIKES = 52;
const LAMP_WARM = 61;
const LAMP_OUT = 84;
/** How bright it gets at most, the glass and the pool of it on the ground, and how wide the pool is. */
const LAMP_GLASS = 1.4;
const LAMP_POOL = 0.11;
const POOL_WIDE = 11;
const PINK = new Color3(0.85, 0.42, 0.5);
const SODIUM = new Color3(1, 0.52, 0.16);
/** Its lights across a unit's back wall: how wide and tall the patch, how high its middle, and how much of the wall it crosses. */
const PATCH = { width: 0.95, height: 1.05, y: 1.5, from: 1.62, to: 0.58 };
/** How often somebody's standing in them, in the room they're in, by stage of the hold, and seconds before it can be again. */
const STANDS_IN = [0, 0.3, 0.5, 0.6];
const STANDS_APART = 240;

/** How agitated it has to be for the sign to come on, and seconds it stays on after the hold tightens. */
const SIGN_STIRRED = 0.5;
const SIGN_MARKS = 30;

/** A television in one of the rooms: nothing to see until something turns it on, with no power to it. */
export class Television {
  readonly room: Room;
  /** The middle of its screen. */
  readonly at: Vector3;
  private readonly screen: Mesh;
  private readonly glow: Mesh;
  /** Left on, in the room with no number. Switched off, it's on again when they come back. */
  readonly isLeftOn: boolean;
  private backAt: number | null = null;
  /** Turned on by something, it goes off again by itself then. */
  private offAt: number | null = null;
  /** How to stop the hiss of it, while it's on. */
  private stop: (() => void) | null = null;

  constructor(
    private world: World,
    { room, at, out }: Screen,
    snow: StandardMaterial,
    light: StandardMaterial,
  ) {
    const { scene } = world;
    this.room = room;
    this.at = at;
    this.isLeftOn = room === world.house.rooms["end room"];
    this.screen = MeshBuilder.CreatePlane("tv-screen", { width: 0.4, height: 0.34 }, scene);
    this.screen.position.copyFrom(at);
    // A plane faces -z: turned to face out of the set.
    this.screen.rotation.y = Math.atan2(-out.x, -out.z);
    this.screen.material = snow;
    this.glow = MeshBuilder.CreateGround("tv-glow", { width: GLOW_WIDE, height: GLOW_WIDE }, scene);
    this.glow.position.set(at.x + out.x * GLOW_OUT, 0.02, at.z + out.z * GLOW_OUT);
    this.glow.material = light;
    this.glow.isPickable = false;
    clipTo(this.glow, room);
    this.turn(this.isLeftOn);
    world.player.knowOf({
      mesh: this.screen,
      shared: true,
      label: () => "Switch it off",
      interact: () => {
        this.switchOff();
        world.audio.click(at);
      },
    });
  }

  get isOn() {
    return this.screen.isEnabled();
  }

  /** By hand, or as a visit left in the middle had it (`kept.ts`): the one left on comes back on later. */
  switchOff() {
    this.offAt = null;
    this.turn(false);
    if (this.isLeftOn) this.backAt = this.world.clock.time + between(BACK_ON);
  }

  turn(on: boolean) {
    if (on === this.isOn) return;
    // Not on a circuit whose fuse is out (`fuses.ts`).
    if (on && this.world.fuses?.isDark(this.room)) return;
    this.screen.setEnabled(on);
    this.glow.setEnabled(on);
    if (on) this.world.audio.click(this.at);
  }

  /** Something turns it on, for so many seconds. The one left on stays on: it's how it was found. */
  comeOn(seconds: number) {
    this.turn(true);
    this.backAt = null;
    this.offAt = this.isLeftOn ? null : this.world.clock.time + seconds;
  }

  /** In the game that runs the house. */
  update() {
    const { world } = this;
    if (this.offAt !== null && world.clock.time >= this.offAt) {
      this.offAt = null;
      this.turn(false);
    }
    if (this.backAt === null || world.clock.time < this.backAt || world.player.room === this.room || world.reading.isOn || world.reading.isDone) return;
    this.backAt = null;
    this.turn(true);
  }

  /** In every game: the hiss goes with the picture. */
  show(heard: boolean) {
    const on = this.isOn && heard;
    if (on && !this.stop) this.stop = this.world.audio.startDrone(this.at, "static");
    else if (!on && this.stop) {
      this.stop();
      this.stop = null;
    }
  }
}

/**
 * Only on the floor of its own room: a set near a wall lit the floor through it (the lounge's, the corridor's). The corners are
 * pulled in, and what of the picture is on them with them, so the light stays where it would have been.
 */
function clipTo(mesh: Mesh, room: Room) {
  const position = mesh.getVerticesData("position");
  const uv = mesh.getVerticesData("uv");
  if (!position || !uv) return;
  const { x: cx, z: cz } = mesh.position;
  const count = position.length / 3;
  // How the picture runs along each way, from any two corners that differ that way.
  const slope = (axis: 0 | 2, along: 0 | 1) => {
    for (let i = 1; i < count; i++) {
      const d = position[i * 3 + axis] - position[axis];
      if (Math.abs(d) > 1e-6) return (uv[i * 2 + along] - uv[along]) / d;
    }
    return 0;
  };
  const [su, sv] = [slope(0, 0), slope(2, 1)];
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  for (let i = 0; i < count; i++) {
    const [x, z] = [position[i * 3], position[i * 3 + 2]];
    const [nx, nz] = [clamp(x, room.minX - cx, room.maxX - cx), clamp(z, room.minZ - cz, room.maxZ - cz)];
    uv[i * 2] += (nx - x) * su;
    uv[i * 2 + 1] += (nz - z) * sv;
    position[i * 3] = nx;
    position[i * 3 + 2] = nz;
  }
  mesh.setVerticesData("position", position);
  mesh.setVerticesData("uv", uv);
  mesh.refreshBoundingInfo();
}

/**
 * What goes on at the motel that the house hasn't got (notes/maps.md): the televisions, the ice machine in the corridor, the
 * sign by the road, and cars going by on it. None of it is the ghost's own doing, except that it uses them: a set comes on
 * where it is, the machine runs when it's near and covers its steps, the sign lights when it's stirred up.
 *
 * `update` is for the game that runs the house. What's drawn and heard of it (`show`) goes by what's switched on and where
 * it is, which is all a guest's game is sent.
 */
export class MotelLife {
  readonly sets: Television[];
  private readonly snow: StandardMaterial;
  private readonly light: StandardMaterial;
  /** The machine's compressor is going: a node, so that a guest's game knows. */
  private readonly running: TransformNode;
  private iceAt = between(ICE_RESTS);
  private iceUntil = 0;
  private iceAsked = 0;
  private stopHum: (() => void) | null = null;
  /** The sign's two words, on both its faces. */
  private readonly vacancy: Mesh[] = [];
  private readonly no: Mesh[] = [];
  private stopBuzz: (() => void) | null = null;
  private signUntil = 0;
  private litAt = -Infinity;
  /** The stage last seen in play: none until they're in, so a visit taken up again at its stage isn't that stage arriving. */
  private lastStage: number | null = null;
  private nextFlicker = 0;
  /** A car's lights, on the road, and what they throw on the units' back walls. */
  private readonly car: Mesh;
  private readonly patches: { room: Room; mesh: Mesh; from: number; to: number }[] = [];
  private readonly plain: StandardMaterial;
  private readonly stood: StandardMaterial;
  private carAt: number | null = null;
  private passing: { since: number; stands: Mesh | null; looked: number; noted: boolean; heard: boolean } | null = null;
  private stoodAt = -Infinity;
  private hasNotedCar = false;
  /** The lamp over the lot: its glass, and its light on the ground. */
  private readonly lampGlass: StandardMaterial;
  private readonly lampPool: StandardMaterial;
  private readonly lampMeshes: Mesh[];

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { scene } = world;
    const glowing = (name: string, color: Color3) => {
      const mat = new StandardMaterial(name, scene);
      mat.disableLighting = true;
      mat.diffuseColor = mat.specularColor = Color3.Black();
      mat.emissiveColor = color;
      return mat;
    };
    // Snow: a still of it, thrown about the screen each frame.
    this.snow = glowing("tv-snow", Color3.Black());
    const snow = drawTexture(scene, "tv-snow", 128, 128, (c, w, h) => {
      const image = c.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const v = Math.random() < 0.5 ? 20 + Math.random() * 70 : 110 + Math.random() * 145;
        image.data.set([v * 0.55, v * 0.6, v * 0.7, 255], i * 4);
      }
      c.putImageData(image, 0, 0);
    });
    snow.wrapU = snow.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE;
    snow.uScale = 0.8;
    snow.vScale = 0.7;
    this.snow.emissiveTexture = snow;
    // Its light on the floor in front of it.
    this.light = glowing("tv-light", new Color3(0.2, 0.25, 0.33));
    this.light.opacityTexture = drawTexture(scene, "tv-light", 128, 128, (c, w, h) => {
      const fade = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      fade.addColorStop(0, "rgba(255,255,255,0.75)");
      fade.addColorStop(0.5, "rgba(255,255,255,0.3)");
      fade.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
    }, true);
    this.light.alphaMode = Constants.ALPHA_ADD;
    this.sets = SCREENS.map((screen) => new Television(world, screen, this.snow, this.light));

    this.running = new TransformNode("ice-running", scene);
    this.running.setEnabled(false);
    const press = MeshBuilder.CreateBox("ice-press", { width: 0.6, height: 0.6, depth: 0.05 }, scene);
    press.position.copyFrom(ICE);
    press.visibility = 0;
    // Never drawn, so nothing else works out where it is.
    press.computeWorldMatrix(true);
    world.player.knowOf({
      mesh: press,
      shared: true,
      label: () => (world.clock.time < this.iceAsked ? "" : "Press for ice"),
      interact: () => {
        if (world.clock.time < this.iceAsked) return;
        this.iceAsked = world.clock.time + 2.5;
        // Loud enough to bring it: something to send it to the corridor with.
        world.audio.iceDrop(ICE);
        world.makeNoise(ICE, ICE_ASKED);
      },
    });

    // The sign: VACANCY, and NO in front of it, in tubes that haven't had power since it shut.
    const tubes = (name: string, text: string, across: number) => {
      const mat = glowing(name, new Color3(1, 0.26, 0.12));
      const drawn = drawTexture(scene, name, across, 128, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.font = "bold 92px Arial, Helvetica, sans-serif";
        c.textAlign = "center";
        c.shadowColor = "#fff";
        c.shadowBlur = 14;
        c.strokeStyle = "#fff";
        c.lineWidth = 5;
        c.strokeText(text, w / 2, 98, w * 0.92);
      }, true);
      mat.opacityTexture = drawn;
      mat.alphaMode = Constants.ALPHA_ADD;
      return mat;
    };
    const [vacancy, no] = [tubes("sign-vacancy", "VACANCY", 512), tubes("sign-no", "NO", 160)];
    for (const { front, back } of VACANCY) {
      const through = back.subtract(front);
      for (const [at, yaw] of [[front, Math.atan2(through.x, through.z)], [back, Math.atan2(-through.x, -through.z)]] as const) {
        // To the left of whoever's reading it, on either face.
        const left = new Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
        const word = (name: string, mat: StandardMaterial, width: number, along: number) => {
          const plane = MeshBuilder.CreatePlane(name, { width, height: 0.42 }, scene);
          plane.position.copyFrom(at).addInPlace(left.scale(along));
          plane.rotation.y = yaw;
          plane.material = mat;
          plane.isPickable = false;
          plane.setEnabled(false);
          return plane;
        };
        this.vacancy.push(word("sign-vacancy", vacancy, 1.4, -0.22));
        this.no.push(word("sign-no", no, 0.42, 0.74));
      }
    }

    // The lamp over the lot: the glass under its head, and the round of light it throws on the lot.
    const { x, z, reach, top } = LOT_LAMP;
    this.lampGlass = glowing("lot-lamp", Color3.Black());
    const glass = MeshBuilder.CreateDisc("lot-lamp", { radius: 0.2, tessellation: 16 }, scene);
    glass.scaling.set(0.7, 1.45, 1);
    glass.rotation.x = -Math.PI / 2;
    glass.position.set(x, -0.15 + top - 0.012, z + reach + 0.3);
    this.lampPool = glowing("lot-lamp-pool", Color3.Black());
    this.lampPool.opacityTexture = drawTexture(scene, "lot-lamp-pool", 128, 128, (c, w, h) => {
      const fade = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      fade.addColorStop(0, "rgba(255,255,255,0.9)");
      fade.addColorStop(0.3, "rgba(255,255,255,0.5)");
      fade.addColorStop(0.65, "rgba(255,255,255,0.12)");
      fade.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
    }, true);
    this.lampPool.alphaMode = Constants.ALPHA_ADD;
    const pool = MeshBuilder.CreateGround("lot-lamp-pool", { width: POOL_WIDE, height: POOL_WIDE }, scene);
    pool.position.set(x, -0.15 + 0.03, z + reach + 0.3);
    pool.material = this.lampPool;
    this.lampMeshes = [glass, pool];
    for (const mesh of this.lampMeshes) {
      mesh.isPickable = false;
      mesh.setEnabled(false);
    }
    glass.material = this.lampGlass;

    // A car on the road, heading east: a dark body under the moon, its headlamps and the glare round them, the road lit
    // ahead of it, and its tail lights. Everything rides on the body.
    this.car = MeshBuilder.CreateBox("car", { width: 4.5, height: 0.62, depth: 1.78 }, scene);
    const paint = new StandardMaterial("car", scene);
    paint.diffuseColor = new Color3(0.07, 0.075, 0.08);
    paint.specularColor = new Color3(0.04, 0.04, 0.04);
    paint.specularPower = sharpness(0.6);
    this.car.material = paint;
    const parts: Mesh[] = [];
    const part = (mesh: Mesh, x: number, y: number, z: number, mat = paint) => {
      mesh.material = mat;
      mesh.parent = this.car;
      mesh.position.set(x, y, z);
      parts.push(mesh);
      return mesh;
    };
    // The cabin, narrower and set back: dark glass all round, under its roof.
    const pane = new StandardMaterial("car-glass", scene);
    pane.diffuseColor = new Color3(0.11, 0.13, 0.16);
    pane.specularColor = new Color3(0.04, 0.04, 0.04);
    pane.specularPower = sharpness(0.15);
    part(MeshBuilder.CreateBox("car-glass", { width: 2.1, height: 0.4, depth: 1.5 }, scene), -0.35, 0.51, 0, pane);
    part(MeshBuilder.CreateBox("car", { width: 2.2, height: 0.06, depth: 1.56 }, scene), -0.4, 0.74, 0);
    // The bumpers, a shade lighter.
    const chrome = new StandardMaterial("car-bumper", scene);
    chrome.diffuseColor = new Color3(0.2, 0.2, 0.2);
    chrome.specularColor = new Color3(0.1, 0.1, 0.1);
    chrome.specularPower = sharpness(0.5);
    for (const x of [-2.28, 2.28]) part(MeshBuilder.CreateBox("car-bumper", { width: 0.08, height: 0.12, depth: 1.82 }, scene), x, -0.12, 0, chrome);
    const tyre = new StandardMaterial("car-tyre", scene);
    tyre.diffuseColor = new Color3(0.02, 0.02, 0.02);
    tyre.specularColor = Color3.Black();
    for (const x of [-1.45, 1.4]) for (const z of [-0.8, 0.8]) {
      const wheel = part(MeshBuilder.CreateCylinder("car-tyre", { diameter: 0.64, height: 0.22, tessellation: 14 }, scene), x, -0.32, z, tyre);
      wheel.rotation.x = Math.PI / 2;
      const hub = part(MeshBuilder.CreateCylinder("car-bumper", { diameter: 0.34, height: 0.24, tessellation: 12 }, scene), x, -0.32, z, chrome);
      hub.rotation.x = Math.PI / 2;
    }
    const lamp = glowing("car-lamp", new Color3(1, 0.93, 0.74));
    const tail = glowing("car-tail", new Color3(0.55, 0.03, 0.02));
    for (const z of [-0.6, 0.6]) {
      part(MeshBuilder.CreateBox("car-lamp", { width: 0.04, height: 0.13, depth: 0.3 }, scene), 2.26, 0.08, z, lamp);
      part(MeshBuilder.CreateBox("car-tail", { width: 0.04, height: 0.1, depth: 0.32 }, scene), -2.26, 0.12, z, tail);
    }
    const soft = (name: string, stops: [number, number][]) =>
      drawTexture(scene, name, 128, 128, (c, w, h) => {
        const fade = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        for (const [at, a] of stops) fade.addColorStop(at, `rgba(255,255,255,${a})`);
        c.clearRect(0, 0, w, h);
        c.fillStyle = fade;
        c.fillRect(0, 0, w, h);
      }, true);
    // The glare round each lamp, which is most of what's seen of a car at night, and a fainter red round the tail lights.
    const glare = glowing("car-glare", new Color3(0.9, 0.82, 0.62));
    glare.opacityTexture = soft("car-glare", [[0, 0.9], [0.12, 0.45], [0.4, 0.08], [1, 0]]);
    glare.alphaMode = Constants.ALPHA_ADD;
    const redGlare = glowing("car-red-glare", new Color3(0.4, 0.02, 0.01));
    redGlare.opacityTexture = glare.opacityTexture;
    redGlare.alphaMode = Constants.ALPHA_ADD;
    for (const z of [-0.6, 0.6]) {
      part(MeshBuilder.CreatePlane("car-glare", { size: 1.6 }, scene), 2.32, 0.08, z, glare).billboardMode = Mesh.BILLBOARDMODE_ALL;
      part(MeshBuilder.CreatePlane("car-glare", { size: 0.7 }, scene), -2.32, 0.12, z, redGlare).billboardMode = Mesh.BILLBOARDMODE_ALL;
    }
    // What the lamps throw on the road ahead: long, brightest a few metres out, fading off at the edges.
    const beam = glowing("car-beam", new Color3(0.34, 0.31, 0.24));
    beam.opacityTexture = soft("car-beam", [[0, 1], [0.35, 0.6], [0.7, 0.15], [1, 0]]);
    beam.alphaMode = Constants.ALPHA_ADD;
    part(MeshBuilder.CreateGround("car-beam", { width: 20, height: 5.5 }, scene), 11.5, -ROAD.y - 0.125, 0, beam);
    for (const mesh of [this.car, ...parts]) mesh.isPickable = false;
    this.car.position.set(ROAD.from, ROAD.y, ROAD.z);
    this.car.setEnabled(false);
    const thrown = (name: string, stands: boolean) => {
      const mat = glowing(name, new Color3(0.5, 0.45, 0.33));
      mat.opacityTexture = drawTexture(scene, name, 128, 128, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.filter = "blur(5px)";
        c.fillStyle = "rgba(255,255,255,0.8)";
        // Leaning, as light does that comes in low and from the side.
        c.transform(1, 0, -0.16, 1, 16, 0);
        c.fillRect(14, 14, w - 34, h - 28);
        c.globalCompositeOperation = "destination-out";
        c.fillStyle = "#000";
        // The bars of the sash, and the curtain's edge.
        c.fillRect(w / 2 - 9, 8, 6, h - 16);
        c.fillRect(8, h / 2 - 3, w - 16, 6);
        c.fillRect(8, 8, 16, h - 16);
        if (stands) {
          // Head and shoulders, and the rest of them down to the sill.
          c.beginPath();
          c.ellipse(w * 0.66, h * 0.4, 11, 14, 0, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.ellipse(w * 0.66, h * 0.72, 25, 24, 0, 0, Math.PI * 2);
          c.fill();
          c.fillRect(w * 0.66 - 25, h * 0.7, 50, h * 0.3);
        }
      }, true);
      mat.alphaMode = Constants.ALPHA_ADD;
      return mat;
    };
    this.plain = thrown("car-thrown", false);
    this.stood = thrown("car-stood", true);
    const end = world.house.rooms["end room"];
    for (const room of world.rooms) {
      const isUnit = room.name.startsWith("room ");
      if ((!isUnit && room !== end) || BOARDED.has(room)) continue;
      const mesh = MeshBuilder.CreatePlane("car-thrown", { width: PATCH.width, height: PATCH.height }, scene);
      mesh.material = this.plain;
      mesh.isPickable = false;
      mesh.visibility = 0;
      mesh.setEnabled(false);
      // On the wall across from its window: the unit's back wall, or the end room's.
      const z = (isUnit ? UNIT_DEEP : room.maxZ) - 0.012;
      // Clear of the unit's door from the corridor, and of the end room's corner.
      const from = room.minX + (isUnit ? PATCH.from : 2.9);
      const to = room.minX + (isUnit ? PATCH.to : 1.75);
      mesh.position.set(from, PATCH.y, z);
      this.patches.push({ room, mesh, from, to });
    }
  }

  /** The set in a room, if it has one. */
  setIn(room: Room) {
    return this.sets.find((s) => s.room === room);
  }

  /** In the game that runs the house. */
  update(dt: number) {
    const { world, ghost } = this;
    const { clock, player, reading } = world;
    const now = clock.time;
    // Once it's been read out of the place, the place is only a shut motel.
    const isOver = reading.isDone;
    for (const set of this.sets) {
      if (isOver) set.turn(false);
      else set.update();
    }

    // The ice machine: by itself, and sooner with the ghost near it.
    const isRunning = this.running.isEnabled();
    if (isRunning && now >= this.iceUntil) {
      this.running.setEnabled(false);
      world.audio.iceDrop(ICE);
      this.iceAt = now + between(ICE_RESTS);
    } else if (!isRunning && !isOver && player.enteredAt !== null) {
      const near = Math.hypot(ghost.position.x - ICE.x, ghost.position.z - ICE.z) < ICE_NEAR && world.hold.stage > 0;
      if (near) this.iceAt = Math.min(this.iceAt, Math.max(now, this.iceUntil + ICE_NEAR_RESTS));
      if (now >= this.iceAt) {
        this.iceUntil = now + between(ICE_RUNS);
        this.running.setEnabled(true);
        world.audio.onLoud(ICE, ICE_COVERS, this.iceUntil - now);
      }
    }

    // The sign, with the hold: a while each time it tightens, and whenever it's stirred up or looking for them after that.
    const { stage } = world.hold;
    if (this.lastStage !== null && stage > this.lastStage && stage >= 2) this.signUntil = now + SIGN_MARKS;
    this.lastStage = world.player.enteredAt === null ? null : stage;
    const wanted = !isOver && stage >= 2 && (now < this.signUntil || ghost.search !== null || ghost.agitation > SIGN_STIRRED);
    if (now >= this.nextFlicker) {
      // Tubes that old don't stay lit: they drop out and catch again. With less flashing asked for, they come on and stay.
      this.nextFlicker = now + 0.07 + Math.random() * 0.25;
      const lit = wanted && (Flicker.isGentle || Math.random() > 0.14);
      for (const word of this.vacancy) if (word.isEnabled() !== lit) word.setEnabled(lit);
      const full = lit && stage >= 3 && (Flicker.isGentle || Math.random() > 0.2);
      for (const word of this.no) if (word.isEnabled() !== full) word.setEnabled(full);
    }

    // The lamp over the lot: whether it's on is this game's, and a guest's is sent it.
    const lampOn = this.lampAt(now)[1] > 0;
    if (this.lampMeshes[0].isEnabled() !== lampOn) for (const mesh of this.lampMeshes) mesh.setEnabled(lampOn);

    this.drive(dt, isOver);
  }

  /** The car `t` of the way along the road, and its lights across the units' walls. */
  private placePass(t: number) {
    this.car.position.x = ROAD.from + (ROAD.to - ROAD.from) * t;
    // On the walls only while it's passing the front of the building: the middle of its way.
    const across = Math.min(1, Math.max(0, (this.car.position.x - WALLS_FROM) / (WALLS_TO - WALLS_FROM)));
    const bright = Math.round(Math.sin(across * Math.PI) ** 0.6 * 20) / 20;
    for (const { mesh, from, to } of this.patches) {
      if (mesh.visibility !== bright) mesh.visibility = bright;
      if (bright > 0) mesh.position.x = from + (to - from) * across;
    }
  }

  /** How far a car's gone by and which patch has somebody standing in it, for a guest's game (`Mirror.extras`). */
  get passed(): [number, number] | null {
    const pass = this.passing;
    if (!pass) return null;
    return [Math.round((this.world.clock.time - pass.since) * 10) / 10, this.patches.findIndex((p) => p.mesh === pass.stands)];
  }

  /** A guest's game: goes by smoothly on its own clock, from when the host's set off, not in the steps it's sent in. */
  followPass(passed: [number, number] | null) {
    if (!passed) return void (this.heardPass = null);
    const [gone, stood] = passed;
    const since = this.world.clock.time - gone;
    if (this.heardPass && this.heardPass.stood === stood && Math.abs(this.heardPass.since - since) < 0.5) return;
    this.heardPass = { since, stood };
    this.patches.forEach(({ mesh }, i) => (mesh.material = i === stood ? this.stood : this.plain));
  }

  private heardPass: { since: number; stood: number } | null = null;

  /** A car on the road, now and then: heard, its lights seen from the lot, and thrown across the units' walls as it goes by. */
  private drive(dt: number, isOver: boolean) {
    const { world } = this;
    const { clock, player } = world;
    const now = clock.time;
    if (player.enteredAt === null) return;
    this.carAt ??= now + between(FIRST_CAR);
    if (!this.passing) {
      if (isOver || now < this.carAt || world.reading.isOn) return;
      this.carAt = now + between(CARS);
      // In the room they're in, if it's one with a front window: somebody between it and the road.
      const mine = this.patches.find((p) => p.room === player.room);
      const stands = mine && now - this.stoodAt > STANDS_APART && Math.random() < STANDS_IN[world.hold.stage] ? mine.mesh : null;
      if (stands) this.stoodAt = now;
      for (const { mesh } of this.patches) mesh.material = mesh === stands ? this.stood : this.plain;
      this.passing = { since: now, stands, looked: 0, noted: false, heard: false };
      this.car.setEnabled(true);
      for (const { mesh } of this.patches) mesh.setEnabled(true);
    }
    const pass = this.passing;
    const t = (now - pass.since) / PASSES;
    if (t >= 1) {
      this.passing = null;
      this.car.setEnabled(false);
      for (const { mesh } of this.patches) {
        mesh.setEnabled(false);
        mesh.visibility = 0;
      }
      return;
    }
    this.placePass(t);
    // Heard as it nears the lot, loudest as it's in front of it (the middle of the road, half way through).
    if (!pass.heard && now - pass.since >= (PASSES - HEARD) / 2) {
      pass.heard = true;
      world.audio.carPass(new Vector3((ROAD.from + ROAD.to) / 2, 1, ROAD.z), HEARD);
    }
    const bright = this.patches[0]?.mesh.visibility ?? 0;
    const seen = this.patches.find((p) => p.room === player.room);
    if (!seen || bright < 0.4 || !player.isFacing(seen.mesh.position, 0.8) || !player.hasLineOfSight(seen.mesh.position.add(new Vector3(0, 0, -0.1)))) return;
    pass.looked += dt;
    if (pass.noted || pass.looked < 0.35) return;
    pass.noted = true;
    const { name } = seen.room;
    if (pass.stands === seen.mesh) {
      const text = vary("note stood in lights", [`Headlights came across the wall in ${the(name)}. Somebody's shadow was in them. Standing at the window`, `A car went by. Its lights put a shadow on the wall, of somebody outside the window of ${the(name)}`, `Somebody was standing between the window and the road. I only saw the shadow`]);
      world.notebook.addOnceOver({ text, kind: "shadow", room: name, weight: 3 }, { after: 0.6 });
      world.heart.frighten(0.35);
      world.hold.add("noticed");
    } else if (!this.hasNotedCar) {
      this.hasNotedCar = true;
      const text = vary("note car", ["Headlights across the wall. A car on the road, not stopping", "A car went by out on the road. It didn't slow down", "Lights went across the room. Somebody driving past"]);
      world.notebook.addOnceOver({ text, kind: "settle", room: name, weight: 0.6, isPlain: true }, { after: 0.6 });
    }
  }

  /** The lamp over the lot by the time alone: its colour, and how bright (0, out). */
  private lampAt(time: number): [Color3, number] {
    const t = time % CYCLE;
    let [color, bright] = [PINK, 0];
    if (t >= LAMP_STRIKES && t < LAMP_WARM) {
      // Struck: catching and dropping, dim and pink.
      const catching = Math.sin(t * 23) * Math.sin(t * 7.1) > -0.2;
      bright = catching ? 0.12 + 0.06 * Math.sin(t * 40) : 0.02;
    } else if (t >= LAMP_WARM && t < LAMP_OUT) {
      const warm = Math.min(1, (t - LAMP_WARM) / 14);
      color = PINK.scale(1 - warm).addInPlace(SODIUM.scale(warm));
      // The last few seconds before it goes, unsteady.
      const failing = t > LAMP_OUT - 4 && Math.sin(t * 31) * Math.sin(t * 13) < -0.3;
      bright = failing ? 0.05 : 0.16 + 0.84 * warm;
    }
    return [color, Math.round(bright * 40) / 40];
  }

  /** In every game, each frame: what's on is seen and heard. */
  show() {
    const { world } = this;
    const heard = world.player.enteredAt !== null;
    if (this.heardPass) {
      const t = (world.clock.time - this.heardPass.since) / PASSES;
      if (t < 1) this.placePass(Math.max(0, t));
    }
    for (const set of this.sets) set.show(heard);
    const snow = this.snow.emissiveTexture as unknown as { uOffset: number; vOffset: number };
    snow.uOffset = Math.random();
    snow.vOffset = Math.random();
    this.light.alpha = 0.5 + 0.5 * Math.random();
    const hums = this.running.isEnabled() && heard;
    if (hums && !this.stopHum) this.stopHum = world.audio.startDrone(ICE, "hum");
    else if (!hums && this.stopHum) {
      this.stopHum();
      this.stopHum = null;
    }
    // The tubes' buzz doesn't stop for every dropout: only once it's been dark a moment.
    if (this.vacancy[0]?.isEnabled()) this.litAt = world.clock.time;
    const buzzes = heard && world.clock.time - this.litAt < 0.8;
    // How it looks while it's on, by this game's clock: never out while the host has it on.
    if (this.lampMeshes[0].isEnabled()) {
      const [color, bright] = this.lampAt(world.clock.time);
      color.scaleToRef(Math.max(bright, 0.025) * LAMP_GLASS, this.lampGlass.emissiveColor);
      color.scaleToRef(Math.max(bright, 0.025) * LAMP_POOL, this.lampPool.emissiveColor);
    }
    if (buzzes && !this.stopBuzz) this.stopBuzz = world.audio.startDrone(this.vacancy[0].position, "buzz");
    else if (!buzzes && this.stopBuzz) {
      this.stopBuzz();
      this.stopBuzz = null;
    }
  }
}
