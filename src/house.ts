import { Color3, Effect, FresnelParameters, Mesh, MeshBuilder, PointLight, Scene, StandardMaterial, TransformNode, Vector3, type AbstractMesh } from "./babylon";
import { MATT, sharpness } from "./surface";
import { Flicker, type Clock } from "./clock";
import { emboss, paintTexture } from "./drawn";
import { buildExterior, buildFence } from "./exterior";
import { decay } from "./decay";
import { furnish } from "./furnish";
import { alongWalls } from "./wallBase";
import { buildFinishes, Kit, mapFlat, type AddSolid, type Finishes, type Vec } from "./kit";
import { type Recipe } from "./recipes";
import { buildShutters, buildYard, rollYard, type YardLayout } from "./yard";
import { wear } from "./wear";
import { type WallStyle } from "./wallpaper";
import { shade } from "./textures";
import { isMotel, isRoadside, isStation, madeAs } from "./site";
import { stationPlan } from "./station";
import { PIT } from "./stationSpots";
import { motelPlan } from "./motel";

export const HEIGHT = 2.7;
export const DOOR_HEIGHT = 2.1;
const THICK = 0.2;
const SILL = 0.95;
/** 0.65 until 2026-11-28: with the flashlight dimmer too, a lit room is a little less of a refuge. */
const LAMP_INTENSITY = 0.6;
/**
 * How a lamp's light falls off. Babylon's standard material fades it in a straight line to nothing at its range, which lit a
 * room nearly evenly, and ignores a light's `falloffType`. So it's changed in the shader, below: about as a bulb's does, the
 * square of the distance softened up close, so there's a pool under each lamp, its ceiling glows round the rose, and the
 * corners are left to the dark. `LAMP_SOFT` is how near it stays soft, `LAMP_REACH` its range, and at `LAMP_AS_WAS`, about
 * the floor under it, it's as bright as it was. Only lamps are point lights.
 */
export const LAMP_SOFT = 2.8;
const LAMP_REACH = 9;
export const LAMP_AS_WAS = 2.4;
const fading = (far: number) => (1 / (1 + (far / LAMP_SOFT) ** 2)) * Math.max(0, 1 - (far / LAMP_REACH) ** 4) ** 2;
const LAMP_NORM = (1 - LAMP_AS_WAS / LAMP_REACH) / fading(LAMP_AS_WAS);
/** How much of a lamp's light reaches this far from it, as it's drawn: 1 at the floor under it, more nearer. */
export const lampReaching = (far: number) => fading(far) / fading(LAMP_AS_WAS);
/** What the shader multiplies a lamp's light by, this far from it. */
export const lampAttenuation = (far: number) => LAMP_NORM * fading(far);
{
  const { IncludesShadersStore: includes } = Effect;
  const LINEAR = "attenuation=max(0.,1.0-length(direction)/range);lightVectorW=normalize(direction);}";
  const lights = includes.lightsFragmentFunctions;
  // Only the first, which is the point lights' (spots have their own function).
  if (lights.indexOf(LINEAR) >= 0 && lights.indexOf(LINEAR) < lights.indexOf("computeSpotLighting")) {
    const f = (n: number) => n.toFixed(4);
    includes.lightsFragmentFunctions = lights.replace(
      LINEAR,
      `float far2=dot(direction,direction);float edge=max(0.,1.0-far2*far2/${f(LAMP_REACH ** 4)});` +
        `attenuation=${f(LAMP_NORM)}*edge*edge/(1.0+far2/${f(LAMP_SOFT ** 2)});lightVectorW=normalize(direction);}`,
    );
  } else console.warn("Babylon's shader has changed, so lamps light their rooms evenly again");
}
/**
 * What a lamp's light does after it has landed: it goes on off the floor, walls and ceiling and fills the room, into
 * corners and under things, where its own light doesn't reach. Each lamp's, in the rooms it lights and nowhere else, so it
 * doesn't change with where anybody is. It used to be the scene's one ambient light, turned up by the room the player was
 * in: two steps from a lit hall into the dark doorway beside it and the hall's light went out of everything (2026-11-28).
 * `LAMP_FILL` is how much of the lamp's light, falling off gently over `FILL_REACH` and to nothing at its range, more from
 * the lamp's side of things. Not shadowed: it comes from everywhere. It flickers, warms and goes out with the lamp. Only where
 * `lampBounce.ts` isn't: its light worked out round the room is put in its place.
 */
const LAMP_FILL = 0.42;
const FILL_REACH = 4.5;
{
  const { IncludesShadersStore: includes } = Effect;
  const fragment = includes.lightFragment;
  const end = fragment.trimEnd().lastIndexOf("#endif");
  if (fragment.startsWith("#ifdef LIGHT{X}") && end > 0 && fragment.includes("diffuseBase+=info.diffuse*shadow;")) {
    const f = (n: number) => n.toFixed(4);
    includes.lightFragment =
      fragment.slice(0, end) +
      "#if defined(POINTLIGHT{X}) && !defined(PBR) && !defined(SHADOWONLY) && !defined(LAMPBOUNCE)\n" +
      `{vec3 toLamp=light{X}.vLightData.xyz-vPositionW;float far2=dot(toLamp,toLamp);float edge=max(0.,1.0-far2/${f(LAMP_REACH ** 2)});` +
      `diffuseBase+=light{X}.vLightDiffuse.rgb*${f(LAMP_FILL)}*edge*edge*(0.6+0.4*dot(normalW,normalize(toLamp)))/(1.0+far2/${f(FILL_REACH ** 2)});}\n` +
      "#endif\n" +
      fragment.slice(end);
  } else console.warn("Babylon's shader has changed, so lamps don't fill their rooms");
}
/** How far a lamp hangs down, and how it swings. */
const HANGS = 0.3;
const SWAY_SPEED = 4.6;
const SWAY_SETTLES = 6;
const SWAY_STARTS = 4;
const BRASS_LIT = new Color3(0.3, 0.22, 0.11);
/** A lamp's glass when it's off, and its glow when it's on. */
const GLASS = "#57534a";
const GLOW = new Color3(0.72, 0.6, 0.45);
const LIGHT = new Color3(1, 0.85, 0.67);
/**
 * Bulbs that aren't the usual one (2026-12-10): a whiter, harder light where nobody chose it for comfort, and warmer through
 * the shades of the rooms that were lived in. With every lamp the same amber, every room was one colour under its walls.
 */
const BULBS: Partial<Record<RoomName, Color3>> = {
  kitchen: new Color3(0.93, 0.92, 0.8),
  "utility room": new Color3(0.96, 0.9, 0.8),
  bathroom: new Color3(0.9, 0.92, 0.88),
  washroom: new Color3(0.9, 0.92, 0.88),
  laundry: new Color3(0.96, 0.9, 0.8),
  office: new Color3(0.93, 0.92, 0.82),
  // The garage's tubes: hard and green-white, as nobody would light a home.
  shop: new Color3(0.86, 0.95, 0.88),
  workshop: new Color3(0.88, 0.94, 0.9),
  restroom: new Color3(0.88, 0.94, 0.9),
  stockroom: new Color3(0.9, 0.93, 0.86),
  "cold room": new Color3(0.84, 0.92, 0.96),
  "parts room": new Color3(0.9, 0.93, 0.86),
  "living room": new Color3(1, 0.78, 0.55),
  bedroom: new Color3(1, 0.76, 0.6),
};
/** A flashbulb: bluer than any lamp, and at its brightest well over twice as bright as the room's. */
const FLASHED = new Color3(0.86, 0.92, 1);
const FLASH_LAMP = 1.8;
const WARMING = new Color3(1, 0.5, 0.2);
/** How fast a filament lights up and goes dark, per second. */
const HEATS = 24;
const COOLS = 15;
/** A lamp that's off, with the house's heart going through it. */
const EMBER = new Color3(1, 0.3, 0.14);
/**
 * A tube's: per second, as it strikes and goes dark, near enough at once; the faint flutter of its gas when it's off and the
 * heart goes through it; and its glass lit, cold where a bulb's is warm.
 */
const TUBE_STRIKES = 90;
const TUBE_GHOST = new Color3(0.5, 0.62, 0.6);
const TUBE_GLOW = new Color3(0.62, 0.68, 0.62);
/**
 * How far a beat brightens one that's off and one that's on, and how much that one dims in between. Softer since 2026-12-01: at
 * 1.1 every lamp in the house went from black to full red on each beat, two thumps a beat, for the rest of the visit, which was
 * a strobe to sit through more than a heart to listen to. The beat still reads, and so does the ghost's wrong one.
 */
const BEAT_OFF = 0.8;
const BEAT_ON = 0.65;
const BETWEEN_BEATS = 0.25;
/** Boards around doors and windows: how wide, and how far they stand out. */
const CASING = 0.09;
const CASING_DEPTH = 0.022;
const WAINSCOT = 0.95;
/** Someone running goes up and over anything much lower than this. */
export const CLIMBABLE = 0.62;
/** Name of what only the player bumps into. */
export const BARRIER = "barrier";

export type RoomName =
  | "hallway"
  | "back hall"
  | "passage"
  | "study"
  | "living room"
  | "kitchen"
  | "dining room"
  | "utility room"
  | "bathroom"
  | "bedroom"
  | "spare room"
  | "sewing room"
  // The motel's (`motel.ts`). Its rooms take the house's parts, so `rooms.hallway` is its reception: see `Rooms`.
  | "reception"
  | "office"
  | "corridor"
  | "lounge"
  | "washroom"
  | "laundry"
  | "room 1"
  | "room 2"
  | "room 3"
  | "room 4"
  | "room 5"
  // Lane's Garage (`station.ts`). Its office, kitchen, living room and bedrooms go by the names the others have.
  | "shop"
  | "workshop"
  | "back corridor"
  | "restroom"
  | "stockroom"
  | "cold room"
  | "parts room"
  // The one past the last number, at the end of the corridor, locked (`endRoom.ts`).
  | "end room";

/** Rooms along the back, which not every house has. */
export type Extra = "utility room" | "dining room" | "spare room" | "sewing room";
/**
 * Keyed by part, which in the house is also its name. In the motel each part is another room (`motel.ts`): the hallway is its
 * reception, the study its office, the bedroom and the four extras its units. Whatever goes by a room's name asks `room.name`.
 */
export type Part = "hallway" | "back hall" | "passage" | "study" | "living room" | "kitchen" | "bathroom" | "bedroom";
export type Rooms = Record<Part, Room> & Partial<Record<Extra | "end room", Room>>;

/** Which of them it has, besides the eight it always does. Mostly one or two. A dining room has to have the utility room beside it. */
const LAYOUTS: { odds: number; extras: Extra[] }[] = [
  { odds: 22, extras: ["utility room"] },
  { odds: 20, extras: ["spare room"] },
  { odds: 14, extras: ["utility room", "dining room"] },
  { odds: 13, extras: ["utility room", "spare room"] },
  { odds: 12, extras: ["spare room", "sewing room"] },
  { odds: 8, extras: ["utility room", "sewing room"] },
  { odds: 2, extras: ["utility room", "dining room", "spare room"] },
  { odds: 2, extras: ["utility room", "dining room", "sewing room"] },
  { odds: 2, extras: ["utility room", "spare room", "sewing room"] },
  { odds: 5, extras: ["utility room", "dining room", "spare room", "sewing room"] },
];
const ALWAYS = 8;

/** Dev only: ?rooms=12 and so on. */
function rollLayout() {
  const wanted = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("rooms")) : 0;
  const some = LAYOUTS.filter((l) => l.extras.length + ALWAYS === wanted);
  const options = some.length > 0 ? some : LAYOUTS;
  let left = Math.random() * options.reduce((sum, l) => sum + l.odds, 0);
  return options.find((l) => (left -= l.odds) <= 0) ?? options[0];
}

type Lamp = "bare" | "globe" | "arms" | "tube" | "drum";
const LAMPS: Partial<Record<RoomName, Lamp>> = { "utility room": "bare", "dining room": "arms", "sewing room": "arms" };

/**
 * Rooms lit by a lamp standing in them, low and to one side, instead of one hanging in the middle of the ceiling (2026-12-10):
 * with every room lit from the middle of its ceiling the house was evenly lit to its corners, a doll's house. A shade round
 * the bulb lets most of its light out only below and above it (`Room.gives`), and is in its own lamp's shadows, so the room
 * gets a pool under it, a splash on the ceiling and the rest from the side, with the far corners left dark. The house's only:
 * the motel's are its own (`motel.ts`).
 */
type Standing = "standard" | "desk" | "bedside";
const STANDS: Partial<Record<RoomName, Standing>> = { "living room": "standard", study: "desk", bedroom: "bedside" };
/**
 * How much of a shaded lamp's light comes through the shade itself, as its shadows have it (`castLampShadows`). Light that's
 * been round the shade and the room is what fills the rest, which is why it isn't less.
 */
export const THROUGH_SHADE = 0.4;
/** A standing lamp is a brighter bulb than one up in the ceiling, which most of its light has to get round a shade to leave. */
const STAND_GAIN = 1.75;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
/**
 * Each shade's openings, as how far from straight down and straight up the light gets out, as cosines: what comes out at a
 * steeper angle than these isn't through the shade. And how much it gives off when the lamp's on, being lit from inside.
 */
const SHADES: Record<Standing, { down: number; up: number; glow: Color3; cloth: string }> = {
  standard: { down: 0.46, up: 0.87, glow: new Color3(0.3, 0.21, 0.11), cloth: "#7a6c50" },
  bedside: { down: 0.54, up: 0.76, glow: new Color3(0.34, 0.24, 0.15), cloth: "#8a7a62" },
  // A banker's lamp: green glass, open underneath only.
  desk: { down: 0.15, up: 2, glow: new Color3(0.04, 0.16, 0.08), cloth: "#1f3a2c" },
};

/** A shade round a bulb at y = 0, and what holds them. */
function standingParts(scene: Scene, kind: Standing) {
  const turned = (points: [number, number][], tessellation = 24) =>
    MeshBuilder.CreateLathe("lamp-part", { shape: points.map(([r, y]) => new Vector3(r, y, 0)), tessellation, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const bulb = MeshBuilder.CreateSphere("lamp-part", { diameterX: 0.05, diameterY: 0.075, diameterZ: 0.05, segments: 8 }, scene);
  if (kind === "desk") {
    // Long, under a half-round of glass with its ends closed, the bulb off to the side of the stem it stands on.
    bulb.scaling.set(0.8, 0.8, 0.8);
    bulb.position.set(0.06, -0.012, 0);
    bulb.bakeCurrentTransformIntoVertices();
    // Babylon's half cylinder is the half at z <= 0, cut along its axis. Laid along x, then turned about it so that half is
    // above the cut: open underneath, and only there (no `enclose`), as `SHADES.desk` and its shadows have it.
    const hood = MeshBuilder.CreateCylinder("lamp-part", { height: 0.24, diameter: 0.11, arc: 0.5, tessellation: 20, cap: Mesh.CAP_ALL, sideOrientation: Mesh.DOUBLESIDE }, scene);
    hood.rotation.set(0, 0, Math.PI / 2);
    hood.bakeCurrentTransformIntoVertices();
    hood.rotation.set(Math.PI / 2, 0, 0);
    hood.bakeCurrentTransformIntoVertices();
    const caps = [-0.125, 0.125].map((x) => {
      const cap = MeshBuilder.CreateCylinder("lamp-part", { height: 0.012, diameter: 0.118, tessellation: 16 }, scene);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = x;
      cap.bakeCurrentTransformIntoVertices();
      return cap;
    });
    return { glass: [bulb], shade: [hood], metal: caps };
  }
  bulb.position.y = -0.02;
  bulb.bakeCurrentTransformIntoVertices();
  const socket = turned([[0.012, -0.2], [0.012, -0.07], [0.018, -0.065], [0.018, -0.045], [0.002, -0.045]], 10);
  if (kind === "bedside") {
    // A pleated drum, a little narrower at the top.
    const shade = turned([[0.14, -0.09], [0.135, -0.04], [0.115, 0.04], [0.085, 0.1]], 28);
    return { glass: [bulb], shade: [shade], metal: [socket] };
  }
  // An empire shade with a fringe whose ends are uneven, so its edge breaks up where it's thrown on the wall.
  const shade = turned([[0.23, -0.12], [0.225, -0.1], [0.18, -0.02], [0.14, 0.08], [0.1, 0.16], [0.1, 0.18]], 28);
  const fringe: Mesh[] = [];
  for (let i = 0; i < 40; i++) {
    if (Math.random() < 0.12) continue;
    const a = (i / 40) * Math.PI * 2;
    const long = 0.035 + Math.random() * 0.03;
    const strand = MeshBuilder.CreateBox("lamp-part", { width: 0.008, height: long, depth: 0.004 }, scene);
    strand.rotation.y = a;
    strand.position.set(Math.sin(a) * 0.232, -0.12 - long / 2, Math.cos(a) * 0.232);
    strand.bakeCurrentTransformIntoVertices();
    fringe.push(strand);
  }
  return { glass: [bulb], shade: [shade, ...fringe], metal: [socket] };
}

/** Hung from y = 0, its light coming from as far down as they all do. */
function lampParts(scene: Scene, kind: Lamp) {
  const turned = (points: [number, number][], at: [number, number, number] = [0, 0, 0], tessellation = 24) => {
    const mesh = MeshBuilder.CreateLathe("lamp-part", { shape: points.map(([r, y]) => new Vector3(r, y, 0)), tessellation, sideOrientation: Mesh.DOUBLESIDE }, scene);
    mesh.position.set(...at);
    mesh.bakeCurrentTransformIntoVertices();
    return mesh;
  };
  const tube = (points: [number, number][], turn: number, radius: number) => {
    const path = points.map(([out, y]) => new Vector3(Math.sin(turn) * out, y, Math.cos(turn) * out));
    return MeshBuilder.CreateTube("lamp-part", { path, radius, tessellation: 8, cap: Mesh.CAP_ALL }, scene);
  };
  if (kind === "bare") {
    const globe = MeshBuilder.CreateSphere("lamp-part", { diameter: 0.1, segments: 12 }, scene);
    globe.position.y = -HANGS;
    globe.bakeCurrentTransformIntoVertices();
    return { glass: [globe], metal: [turned([[0.008, 0], [0.008, -HANGS + 0.06], [0.022, -HANGS + 0.055], [0.024, -HANGS + 0.03], [0.01, -HANGS + 0.03]])] };
  }
  if (kind === "tube") {
    // A batten up against the ceiling on two short drops, and the tube under it.
    const box = (w: number, h: number, d: number, y: number) => {
      const mesh = MeshBuilder.CreateBox("lamp-part", { width: w, height: h, depth: d }, scene);
      mesh.position.y = y;
      mesh.bakeCurrentTransformIntoVertices();
      return mesh;
    };
    const glow = MeshBuilder.CreateCylinder("lamp-part", { diameter: 0.032, height: 1.16, tessellation: 10 }, scene);
    glow.rotation.z = Math.PI / 2;
    glow.position.y = -0.105;
    glow.bakeCurrentTransformIntoVertices();
    return { glass: [glow], metal: [box(1.24, 0.045, 0.07, -0.06), box(0.03, 0.04, 0.03, -0.02).clone("lamp-part"), box(0.03, 0.04, 0.03, -0.02)].map((m, i) => {
      if (i > 0) {
        m.position.x = i === 1 ? -0.5 : 0.5;
        m.bakeCurrentTransformIntoVertices();
      }
      return m;
    }) };
  }
  if (kind === "drum") {
    const glow = MeshBuilder.CreateCylinder("lamp-part", { diameter: 0.3, height: 0.07, tessellation: 24 }, scene);
    glow.position.y = -0.055;
    glow.bakeCurrentTransformIntoVertices();
    return { glass: [glow], metal: [turned([[0.16, 0], [0.16, -0.02], [0.152, -0.024], [0.152, -0.016], [0.002, -0.016]], [0, 0, 0], 24)] };
  }
  const canopy: [number, number][] = [[0.085, 0], [0.085, -0.012], [0.06, -0.026], [0.03, -0.034], [0.012, -0.044]];
  if (kind === "globe") {
    const y = -HANGS;
    return {
      // Opal glass, in steps.
      glass: [turned([[0.055, y + 0.1], [0.06, y + 0.085], [0.085, y + 0.07], [0.118, y + 0.035], [0.13, y], [0.126, y - 0.035], [0.1, y - 0.07], [0.06, y - 0.092], [0.002, y - 0.1]], [0, 0, 0], 28)],
      metal: [turned([...canopy, [0.009, -0.06], [0.009, y + 0.15], [0.02, y + 0.145], [0.024, y + 0.13], [0.05, y + 0.12], [0.066, y + 0.104], [0.066, y + 0.09], [0.05, y + 0.09]]), turned([[0.002, y - 0.135], [0.012, y - 0.126], [0.006, y - 0.114], [0.02, y - 0.106], [0.024, y - 0.096], [0.002, y - 0.094]], [0, 0, 0], 12)],
    };
  }
  // Three arms, which were for gas.
  const glass: Mesh[] = [];
  const metal = [turned([...canopy, [0.008, -0.06], [0.008, -0.18], [0.026, -0.19], [0.034, -0.21], [0.02, -0.23], [0.03, -0.25], [0.046, -0.28], [0.04, -0.31], [0.018, -0.33], [0.024, -0.345], [0.012, -0.365], [0.002, -0.38]])];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    metal.push(tube([[0.03, -0.28], [0.08, -0.335], [0.14, -0.35], [0.2, -0.335], [0.235, -0.3], [0.24, -0.27]], a, 0.0075));
    const at: [number, number, number] = [Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24];
    metal.push(turned([[0.004, -0.275], [0.03, -0.268], [0.042, -0.255], [0.04, -0.248], [0.01, -0.25]], at, 14));
    // Like something about to open.
    glass.push(turned([[0.03, -0.252], [0.052, -0.235], [0.068, -0.205], [0.066, -0.18], [0.054, -0.155], [0.058, -0.138], [0.072, -0.125]], at, 20));
    const bulb = MeshBuilder.CreateSphere("lamp-part", { diameterX: 0.04, diameterY: 0.07, diameterZ: 0.04, segments: 8 }, scene);
    bulb.position.set(at[0], -0.205, at[2]);
    bulb.bakeCurrentTransformIntoVertices();
    glass.push(bulb);
  }
  return { glass, metal };
}

/** A stretch of the ground, seen from above. */
interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** What the house stands on, to the outside of its walls: the main part, what was built on behind it, and the wing to the west. */
export interface Outline {
  main: Rect;
  rear: Rect;
  wing: Rect;
}

/** Ways from one room to another, where nobody would stay. */
export const PASSAGES: RoomName[] = ["hallway", "back hall", "passage", "reception", "corridor", "back corridor"];
/**
 * Never where the visit's about: the room with no number (`endRoom.ts`) explains nothing, so nothing happened in it, it isn't
 * the ghost's own and nothing to find is put in it.
 */
export const APART: RoomName[] = ["end room"];

export class Room {
  lit = false;
  /** The ghost has seen to it that its switch does nothing. */
  dead = false;
  readonly light: PointLight;
  readonly flicker: Flicker;
  private readonly bulb: StandardMaterial;
  private readonly brass: StandardMaterial;
  private readonly hook: TransformNode;
  /** The lamp itself. Its own light doesn't light it. */
  readonly fittings: Mesh[];
  /** A standing lamp's shade, which is in its own lamp's shadows. None for one that hangs. */
  readonly casters: Mesh[] = [];
  /** It hangs from the ceiling, so it swings. One that stands doesn't (`STANDS`). */
  readonly hangs: boolean;
  /** Hung on a flex, so it can swing: not a batten or a drum fixed to the ceiling. */
  readonly swings: boolean;
  /** A fluorescent tube: it strikes and goes dark at once, and never glows red as a cooling filament does. */
  readonly isTube: boolean;
  private readonly bulbColor: Color3;
  private readonly standing: Standing | undefined;
  private shadeMat: StandardMaterial | null = null;
  /** How far its lamp is swinging, in radians, and which way. */
  private swing = 0;
  private swingTo = 0;
  private swingAlong = 0;
  private swingTime = 0;
  /** The house's heart in it, and whether the house has one. */
  private beat = 0;
  private isHeld = false;
  /** How hot its filament is. It takes a moment to light up and to go dark. */
  private glow = 0;
  /** A camera's flash going off in here, 0..1 of the brightest. */
  private flashed = 0;
  /** Furniture footprints, so things don't appear inside them. */
  readonly obstacles: Rect[] = [];

  constructor(
    scene: Scene,
    clock: Clock,
    readonly name: RoomName,
    readonly minX: number,
    readonly maxX: number,
    readonly minZ: number,
    readonly maxZ: number,
  ) {
    this.light = new PointLight(`${name}-light`, new Vector3((minX + maxX) / 2, HEIGHT - HANGS, (minZ + maxZ) / 2), scene);
    this.bulbColor = BULBS[name] ?? LIGHT;
    this.light.diffuse = this.bulbColor.clone();
    this.light.specular = this.light.diffuse;
    this.light.range = LAMP_REACH;
    this.bulb = new StandardMaterial("bulb", scene);
    this.bulb.diffuseColor = Color3.FromHexString(GLASS);
    // Frosted: it's brightest straight through.
    this.bulb.emissiveFresnelParameters = new FresnelParameters({ leftColor: new Color3(0.62, 0.5, 0.36), rightColor: Color3.White(), power: 1.4, bias: 0.05 });
    this.brass = new StandardMaterial("lamp-rod", scene);
    // A metal: its colour is in what it sends back, and little comes off it any other way.
    this.brass.diffuseColor = Color3.FromHexString("#2b2416");
    this.brass.specularColor = new Color3(0.42, 0.34, 0.19);
    this.brass.specularPower = sharpness(0.55);
    this.hook = new TransformNode("lamp-hook", scene);
    this.hook.position.set(this.light.position.x, HEIGHT, this.light.position.z);
    this.standing = STANDS[name];
    this.hangs = !this.standing;
    // By trade too: a tube on a batten in the garage's working rooms, as their light's colour already said, and a flat opal drum
    // close up to a motel ceiling, instead of the house's glass globe on a rose everywhere.
    const made = madeAs({ name });
    const kind: Lamp = made === "working" ? "tube" : made === "builder" ? "drum" : (LAMPS[name] ?? "globe");
    const { glass, metal } = this.standing ? { glass: [], metal: [] } : lampParts(scene, kind);
    this.swings = this.hangs && kind !== "tube" && kind !== "drum";
    this.isTube = this.hangs && kind === "tube";
    // A batten or a drum's rim is enamelled steel, not brass.
    if (!this.swings && this.hangs) {
      this.brass.diffuseColor = Color3.FromHexString("#8c8a82");
      this.brass.specularColor.setAll(0.04);
    }
    const join = (parts: Mesh[], name: string, material: StandardMaterial) => {
      const mesh = Mesh.MergeMeshes(parts)!;
      mesh.name = name;
      mesh.material = material;
      mesh.isPickable = false;
      // It's what keeps the moon off it.
      mesh.receiveShadows = true;
      mesh.parent = this.hook;
      return mesh;
    };
    this.fittings = this.standing ? [] : [join(glass, "bulb", this.bulb), join(metal, "lamp-rod", this.brass)];
    if (this.standing) {
      const parts = standingParts(scene, this.standing);
      const { cloth } = SHADES[this.standing];
      this.shadeMat = new StandardMaterial("lampshade", scene);
      this.shadeMat.diffuseColor = Color3.FromHexString(cloth);
      this.shadeMat.specularColor.setAll(this.standing === "desk" ? 0.04 : 0);
      this.shadeMat.specularPower = sharpness(this.standing === "desk" ? 0.25 : 0.9);
      const shade = join(parts.shade, "lampshade", this.shadeMat);
      this.fittings.push(join(parts.glass, "bulb", this.bulb), join(parts.metal, "lamp-rod", this.brass), shade);
      this.casters.push(shade);
    }
    this.flicker = new Flicker(clock, () => this.applyLight());
    this.flicker.isTube = this.isTube;
    this.applyLight();
  }

  /**
   * Puts its standing lamp's bulb here, turned and tipped as the lamp is drawn (`furnish.ts`). Only before the house is built
   * round it, and only for a room that has one (`STANDS`).
   */
  standAt(at: Vector3, turn = 0, tip = 0) {
    if (!this.standing) throw new Error(`${this.name} has no standing lamp`);
    this.hook.position.copyFrom(at);
    this.hook.rotation.set(0, turn, tip);
    this.light.position.copyFrom(at);
  }

  /**
   * How much of its light goes out this way (a direction away from it), 0..1: all of it from a lamp that hangs, and from one
   * that stands, all below and above its shade and `THROUGH_SHADE` through it, softened over the shade's edge.
   */
  gives(way: Vector3) {
    if (!this.standing) return 1;
    const { down, up } = SHADES[this.standing];
    const length = way.length() || 1;
    const y = way.y / length;
    const open = Math.max(smooth((-y - down + 0.08) / 0.16), smooth((y - up + 0.08) / 0.16));
    return THROUGH_SHADE + (1 - THROUGH_SHADE) * open;
  }

  /**
   * How bright its lamp is this way next to one that hangs, for estimates of what it lights that don't go by its intensity:
   * `gives`, and a standing lamp's brighter bulb (`STAND_GAIN`).
   */
  sends(way: Vector3) {
    return this.gives(way) * (this.hangs ? 1 : STAND_GAIN);
  }

  setLit(lit: boolean) {
    this.lit = lit;
    if (lit) this.dead = false;
    this.applyLight();
  }

  /** How hot its filament is just now, 0..1 and over in a surge: what's seen of a flicker, eased as `shining` isn't. */
  get heat() {
    return this.glow;
  }

  /** 0..1, how much of its lamp's own light there is. The house's heart in it isn't light to see by. */
  get shining() {
    return Math.min(1, this.steady);
  }

  private get steady() {
    return this.lit ? this.flicker.level * (this.isHeld ? 1 - BETWEEN_BEATS : 1) : 0;
  }

  /** Only this room's lamp lights only this room, so a flash in it spills through its doorways and nowhere else. */
  setFlash(flash: number) {
    if (flash === this.flashed) return;
    this.flashed = flash;
    this.applyLight();
  }

  setBeat(beat: number, isHeld: boolean) {
    if (beat === this.beat && isHeld === this.isHeld) return;
    this.beat = beat;
    this.isHeld = isHeld;
    this.applyLight();
  }

  /** Sets its lamp swinging. A slam nearby is about 0.15. A lamp that stands doesn't. */
  sway(radians: number) {
    if (!this.swings || radians <= this.swingTo) return;
    this.swingTo = radians;
    // One that's already swinging only swings harder.
    if (this.swing > 0) return;
    this.swingAlong = Math.random() * Math.PI;
    this.swingTime = 0;
  }

  get isSwaying() {
    return this.swingTo > 0.04;
  }

  updateGlow(dt: number) {
    const { steady } = this;
    if (this.glow === steady) return;
    this.glow += (steady - this.glow) * (1 - Math.exp(-dt * (this.isTube ? TUBE_STRIKES : steady > this.glow ? HEATS : COOLS)));
    if (Math.abs(this.glow - steady) < 0.004) this.glow = steady;
    this.applyLight();
  }

  updateSway(dt: number) {
    if (this.swing === 0 && this.swingTo === 0) return;
    this.swingTime += dt;
    this.swingTo *= Math.exp(-dt / SWAY_SETTLES);
    this.swing += (this.swingTo - this.swing) * (1 - Math.exp(-dt * SWAY_STARTS));
    if (this.swingTo < 0.015) this.swing = this.swingTo = 0;
    const lean = this.swing * Math.sin(this.swingTime * SWAY_SPEED);
    const [x, z] = [Math.sin(lean) * Math.cos(this.swingAlong), Math.sin(lean) * Math.sin(this.swingAlong)];
    this.hook.rotation.set(-z, 0, x);
    this.light.position.copyFrom(this.hook.position).addInPlaceFromFloats(x * HANGS, -Math.cos(lean) * HANGS, z * HANGS);
  }

  /** Hangs its lamp somewhere other than the middle of its ceiling. Only before the house is built round it. */
  hangAt(x: number, z: number) {
    this.hook.position.set(x, HEIGHT, z);
    this.light.position.set(x, HEIGHT - HANGS, z);
  }

  /** By default room edges meet in the middle of their shared wall, so doorways belong to one side or the other. */
  contains(p: Vector3, m = THICK / 2) {
    return p.x >= this.minX - m && p.x < this.maxX + m && p.z >= this.minZ - m && p.z < this.maxZ + m;
  }

  isClear(p: Vector3, margin = 0.4) {
    const inside =
      p.x > this.minX + margin && p.x < this.maxX - margin && p.z > this.minZ + margin && p.z < this.maxZ - margin;
    return inside && !this.obstacles.some((o) => p.x > o.minX - margin && p.x < o.maxX + margin && p.z > o.minZ - margin && p.z < o.maxZ + margin);
  }

  randomPoint() {
    const p = new Vector3();
    for (let i = 0; i < 50; i++) {
      p.x = this.minX + Math.random() * (this.maxX - this.minX);
      p.z = this.minZ + Math.random() * (this.maxZ - this.minZ);
      if (this.isClear(p)) break;
    }
    return p;
  }

  private applyLight() {
    // Zero intensity rather than setEnabled, which would recompile shaders on every flicker.
    const level = this.glow + this.beat * this.flicker.level * (this.lit ? BEAT_ON : BEAT_OFF);
    const isOn = this.lit || this.glow > this.beat;
    // Redder while it's cooler. A tube has no filament: dimmer it's still its own colour, and off, the heart going through it
    // is a cold flutter of its gas.
    if (this.isTube) this.light.diffuse.copyFrom(isOn ? this.bulbColor : TUBE_GHOST);
    else {
      Color3.LerpToRef(WARMING, this.bulbColor, Math.min(1, level), this.light.diffuse);
      if (!isOn) this.light.diffuse.copyFrom(EMBER);
    }
    const ember = this.isTube ? TUBE_GHOST : EMBER;
    this.light.intensity = LAMP_INTENSITY * (this.hangs ? 1 : STAND_GAIN) * level;
    (isOn ? (this.isTube ? TUBE_GLOW : GLOW) : ember).scaleToRef(level, this.bulb.emissiveColor);
    // Its own lamp doesn't light it.
    (isOn ? BRASS_LIT : ember).scaleToRef(0.35 * level, this.brass.emissiveColor);
    // A shade lit from inside: the light through it is what's seen of it.
    if (this.shadeMat && this.standing) (isOn ? SHADES[this.standing].glow : ember).scaleToRef(isOn ? level : 0.3 * level, this.shadeMat.emissiveColor);
    if (this.flashed === 0) return;
    Color3.LerpToRef(this.light.diffuse, FLASHED, this.flashed / (this.flashed + level), this.light.diffuse);
    this.light.intensity += FLASH_LAMP * this.flashed;
  }
}

/** Two rooms joined at a point: a door, or an open archway. */
export interface Link {
  rooms: [Room, Room];
  point: Vector3;
  width: number;
}

export interface DoorSpec extends Link {
  /** For notes and orders, such as "kitchen door". */
  name: string;
  /** Hinge position, at the low end of the 1 m doorway. */
  x: number;
  z: number;
  /** Angle about y when shut. */
  shutAngle: number;
  /** Which way it opens: 1 turns clockwise seen from above. */
  turn: 1 | -1;
}

export interface WindowSpec {
  room: Room;
  /** Middle of the opening, in the middle of the wall. */
  x: number;
  z: number;
  width: number;
  sill: number;
  top: number;
  /** Unit vector into the room. */
  inward: Vector3;
}

export interface House {
  rooms: Rooms;
  outline: Outline;
  links: Link[];
  doors: DoorSpec[];
  /** Kept out of `doors` and `links`: it doesn't join two rooms, and the ghost doesn't use it. */
  frontDoor: DoorSpec;
  windows: WindowSpec[];
  /** What's seen, and casts shadows. */
  meshes: Mesh[];
  /** What's only outdoors. */
  yard: Mesh[];
  /** What's in the way. Mostly invisible boxes, standing in for the shapes drawn over them. */
  solids: Mesh[];
  finishes: Finishes;
  /** For drawing more in a room. */
  kits: Map<Room, Kit>;
  /** Where the graves, well, tree and scarecrow are, and the paint. */
  grounds: YardLayout;
  /** For putting something in the way outside. */
  addSolid: AddSolid;
}

type FloorStyle = "planks" | "dark planks" | "lino" | "tiles" | "concrete" | "carpet";

export const DECOR: Record<RoomName, { walls: WallStyle; color: string; trim: string; floor: FloorStyle; wainscot?: string }> = {
  hallway: { walls: "stripes", color: "#79765f", trim: "#3d2c20", floor: "dark planks", wainscot: "#46331f" },
  "back hall": { walls: "damask", color: "#5f584e", trim: "#33251b", floor: "dark planks" },
  passage: { walls: "stripes", color: "#5d5b4b", trim: "#2e2219", floor: "dark planks", wainscot: "#38291b" },
  study: { walls: "paint", color: "#5f6a56", trim: "#35261b", floor: "dark planks", wainscot: "#3d2c1f" },
  "living room": { walls: "damask", color: "#85684f", trim: "#4a3828", floor: "planks" },
  kitchen: { walls: "paint", color: "#86917a", trim: "#7d7863", floor: "lino" },
  "dining room": { walls: "damask", color: "#6b3f38", trim: "#2f2018", floor: "dark planks", wainscot: "#35241a" },
  "utility room": { walls: "plaster", color: "#7d7a72", trim: "#57534b", floor: "concrete" },
  bathroom: { walls: "tile", color: "#7d8d88", trim: "#6f7068", floor: "tiles" },
  bedroom: { walls: "floral", color: "#8c7c76", trim: "#6e6659", floor: "planks" },
  "spare room": { walls: "floral", color: "#6b7678", trim: "#57544b", floor: "planks" },
  "sewing room": { walls: "damask", color: "#5f716b", trim: "#4b4234", floor: "planks" },
  reception: { walls: "paint", color: "#7a7462", trim: "#3f3326", floor: "lino", wainscot: "#4a3a2a" },
  office: { walls: "paint", color: "#6c6f60", trim: "#3a3128", floor: "lino" },
  corridor: { walls: "stripes", color: "#6f6a58", trim: "#3b3024", floor: "carpet" },
  lounge: { walls: "damask", color: "#76604c", trim: "#3f3024", floor: "carpet" },
  washroom: { walls: "tile", color: "#7f8676", trim: "#68695f", floor: "tiles" },
  laundry: { walls: "plaster", color: "#77756c", trim: "#55524a", floor: "concrete" },
  "room 1": { walls: "floral", color: "#7d7466", trim: "#4f4536", floor: "carpet" },
  "room 2": { walls: "floral", color: "#6e7469", trim: "#4f4536", floor: "carpet" },
  "room 3": { walls: "floral", color: "#7f6d63", trim: "#4f4536", floor: "carpet" },
  "room 4": { walls: "floral", color: "#6c6f74", trim: "#4f4536", floor: "carpet" },
  "room 5": { walls: "floral", color: "#7a7560", trim: "#4f4536", floor: "carpet" },
  "end room": { walls: "damask", color: "#58614f", trim: "#3a3127", floor: "carpet" },
  shop: { walls: "paint", color: "#7f7a66", trim: "#5a2a22", floor: "lino" },
  workshop: { walls: "plaster", color: "#6a675e", trim: "#4a4842", floor: "concrete" },
  "back corridor": { walls: "paint", color: "#6f6d60", trim: "#4a3f30", floor: "lino" },
  restroom: { walls: "tile", color: "#7a7f74", trim: "#5f615a", floor: "tiles" },
  stockroom: { walls: "plaster", color: "#73716a", trim: "#55524a", floor: "concrete" },
  "cold room": { walls: "plaster", color: "#80847f", trim: "#6a6e6a", floor: "concrete" },
  "parts room": { walls: "plaster", color: "#66645c", trim: "#4a4842", floor: "concrete" },
};

/**
 * The sewing, spare, utility and dining rooms are each only in some houses, and where one's missing there's yard.
 *
 * Units are metres. Seen from above, with +z up and +x right; "d" is a door:
 *
 *     +---------+----------+---------+-------+----------+
 *     |         |          |         |       |          |
 *     | sewing  d  spare   d      utility    |  dining  |
 *     |  room   |   room   |         | room  |   room   |
 *     +-------d-+----------+ passage +--d----+---d------+
 *     |         | bathroom |         |                  |
 *     |         d          |         |                  |
 *     | bedroom +-------d--+--     --+     kitchen      |
 *     |         d back hall          d                  |
 *     +---------+----------+         +-------    -------+
 *               |          |         |                  |
 *               |  study   | hallway d   living room    |
 *               |          d         |                  |
 *               +----------+--front--+------------------+
 */
export function buildHouse(scene: Scene, clock: Clock): House {
  // The motel rolls its own (`motel.ts`), and the house's isn't rolled at all there.
  const extras = isMotel || isStation ? [] : rollLayout().extras;
  const grounds = rollYard();
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  };
  const textured = (name: string, recipe: Recipe, relief: number, shine = 0, rough = MATT) => {
    const m = material(name, "#ffffff");
    m.diffuseTexture = paintTexture(scene, name, 1024, 1024, recipe);
    emboss(m, relief);
    m.specularColor = new Color3(shine, shine, shine);
    m.specularPower = sharpness(rough);
    return m;
  };
  const floors: Record<FloorStyle, StandardMaterial> = {
    // Worn: the flashlight is where the eye is, so a sharper shine showed in every board. A lamp beyond them still shows along them.
    planks: textured("planks", ["planks", "#6b543c"], 2.2, 0.035, 0.6),
    "dark planks": textured("dark-planks", ["planks", "#533d2b"], 2.2, 0.04, 0.6),
    lino: textured("lino", ["tiles", 6, "#8a8066", "#4b3a31"], 0.7, 0.04, 0.5),
    tiles: textured("tiles", ["tiles", 14, "#7f8580", "#767c77"], 1.6, 0.05, 0.4),
    concrete: textured("concrete", ["concrete", "#5f5c56"], 1.6),
    // Only the motel's: made only there, since every texture adds to loading.
    ...(isMotel && { carpet: textured("carpet", ["carpet", "#3a2a22", "#5a4630"], 1.4, 0.02, 0.8) }),
  } as Record<FloorStyle, StandardMaterial>;
  const ceilingMat = textured("ceiling", ["ceiling", "#8b877b"], 1.2);
  const sidingMat = textured("siding", ["siding", grounds.siding], 1.8);
  const porchMat = material("porch", "#6e6a62");
  const finishes = buildFinishes(scene);

  const plan = isMotel ? motelPlan(scene, clock) : isStation ? stationPlan(scene, clock) : housePlan(scene, clock, extras);
  const { rooms, outline } = plan;

  const meshes: Mesh[] = [];
  const solids: Mesh[] = [];

  /** Solid box spanning two opposite corners. */
  const box = (name: string, [x1, y1, z1]: Vec, [x2, y2, z2]: Vec) => {
    const mesh = MeshBuilder.CreateBox(name, { width: x2 - x1, height: y2 - y1, depth: z2 - z1 }, scene);
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    mesh.checkCollisions = true;
    mesh.computeWorldMatrix(true); // item physics reads these bounds, possibly before the first render
    mesh.freezeWorldMatrix();
    solids.push(mesh);
    return mesh;
  };
  const visibleBox = (name: string, from: Vec, to: Vec, mat: StandardMaterial, litBy: Room[]) => {
    const mesh = box(name, from, to);
    mesh.material = mat;
    mesh.receiveShadows = true;
    for (const room of litBy) room.light.includedOnlyMeshes.push(mesh);
    meshes.push(mesh);
    return mesh;
  };
  const hiddenBox = (name: string, from: Vec, to: Vec) => {
    // Not `isVisible`, so that it still stops the player reaching through it.
    box(name, from, to).visibility = 0;
    if (to[1] >= CLIMBABLE) return;
    // Stops the player alone: things still land on what's really there, and it isn't in the way of seeing or reaching.
    barrierBox([from[0], 0, from[2]], [to[0], CLIMBABLE, to[2]]);
  };
  const barrierBox = (from: Vec, to: Vec) => {
    const barrier = box(BARRIER, from, to);
    solids.pop();
    barrier.visibility = 0;
    barrier.isPickable = false;
  };

  const kits = new Map<Room, Kit>();
  for (const room of Object.values(rooms)) {
    const addSolid = (name: string, from: Vec, to: Vec) => {
      // Keeps the player out of a space the ghost still uses, so it's no obstacle to anything else.
      if (name === BARRIER) return barrierBox(from, to);
      hiddenBox(name, from, to);
      room.obstacles.push({ minX: from[0], maxX: to[0], minZ: from[2], maxZ: to[2] });
    };
    kits.set(room, new Kit(scene, finishes, addSolid));
  }
  const outdoors = new Kit(scene, finishes, hiddenBox);

  /** A point given by how far along a wall, how high, and how far across it. */
  const corner = (along: Axis, p: number, y: number, q: number): Vec => (along === "x" ? [p, y, q] : [q, y, p]);

  /**
   * One piece of wall; `at` is its low face. Each side is drawn separately, lit by its own room's lamp, since walls
   * don't stop lamps and they'd show through. With only one room, the other side is the outside of the house.
   */
  const wall = (along: Axis, at: number, from: number, to: number, between: Room[], y1 = 0, y2 = HEIGHT) => {
    hiddenBox("wall", corner(along, from, y1, at), corner(along, to, y2, at + THICK));
    const [min, max] = along === "x" ? (["minX", "maxX"] as const) : (["minZ", "maxZ"] as const);
    const low = between.find((r) => r[along === "x" ? "maxZ" : "maxX"] < at + THICK / 2);
    const high = between.find((r) => r !== low);
    for (const [room, face, dir] of [[low, at, -1], [high, at + THICK, 1]] as const) {
      /** From `back` behind the face to `front` in front of it. */
      const slab = (a: number, b: number, bottom: number, top: number, back: number, front: number): [Vec, Vec] => {
        const [q1, q2] = dir > 0 ? [face - back, face + front] : [face - front, face + back];
        return [corner(along, a, bottom, q1), corner(along, b, top, q2)];
      };
      if (!room) {
        // Down to the ground, and up to the roof. At a corner each wall's siding runs on to the outside of the other's, and the
        // end of one was drawn where the face of the other is: those along x stand 2 mm proud and those along z 1 mm, so every
        // face at a corner is in front of the end it meets.
        outdoors.wall("siding", ...slab(from, to, y1 === 0 ? -THICK : y1, y2 === HEIGHT ? HEIGHT + THICK : y2, THICK / 2, along === "x" ? 0.002 : 0.001));
        continue;
      }
      const kit = kits.get(room)!;
      // No further along than the room and the walls round it: past that its end reached the outside face at a corner of
      // the house, where it was drawn in the same place as the siding and showed through it, lit by the lamp within.
      const [lo, hi] = [Math.max(from, room[min] - THICK / 2 + 0.002), Math.min(to, room[max] + THICK / 2 - 0.002)];
      if (hi > lo) kit.wall("wall", ...slab(lo, hi, y1, y2, THICK / 2, 0));
      /** Stands out from the face, kept inside the room so it doesn't poke through the walls it meets, and just short of openings. */
      // Each one a little shorter than the last, so the ends of those that run the same way aren't drawn in the same place.
      let drawn = 0;
      const board = (color: string, a: number, b: number, bottom: number, top: number, depth: number) => {
        const short = 0.001 + 0.0002 * Math.min(drawn++, 20);
        const start = Math.max(a + short, room[min]);
        const end = Math.min(b - short, room[max]);
        // Where two walls' boards meet in a corner they overlap. Those along z are a hair taller, so their tops and bottoms aren't drawn in the same place.
        const proud = along === "z" ? 0.0006 : 0;
        if (end - start > 0.005) kit.box("wood", ...slab(start, end, bottom - proud, top + proud, 0, depth), color);
      };
      const { trim, wainscot } = DECOR[room.name];
      // Each place by its own trade: a parlour's stepped skirting and crown in the house, a builder's plain board and small
      // cove in the motel, and in the garage's working rooms a dark base and nothing at the ceiling.
      const made = madeAs(room);
      const skirting = made === "parlour" ? [[0, 0.112, 0.02], [0.108, 0.128, 0.015], [0.124, 0.14, 0.009]] : made === "builder" ? [[0, 0.09, 0.016]] : [[0, 0.1, 0.006]];
      const crown = made === "parlour" ? [[0.08, 0.054, 0.014], [0.058, 0.026, 0.036], [0.03, 0, 0.062]] : made === "builder" ? [[0.035, 0, 0.022]] : [];
      const base = made === "working" ? "#2a2826" : trim;
      if (y1 === 0) for (const [bottom, top, depth] of skirting) board(base, from, to, bottom, top, depth);
      if (y2 === HEIGHT) for (const [bottom, top, depth] of crown) board(trim, from, to, HEIGHT - bottom, HEIGHT - top, depth);
      if (wainscot && y1 === 0) {
        const top = Math.min(y2 - 0.002, WAINSCOT);
        board(wainscot, from, to, 0.1, top - 0.02, 0.008);
        // Less deep than a door's casing, or they'd flicker where they cross.
        // Its foot is off a window's sill, which is at the same height.
        board(trim, from, to, top - 0.049, top - 0.003, 0.0195);
        for (let p = from; p < to; p += 0.45) {
          board(trim, p, Math.min(p + 0.07, to), 0.1, top - 0.03, 0.016);
          if (p + 0.45 > to || top < 0.5) continue;
          // A panel.
          board(shade(wainscot, 1.12), p + 0.115, p + 0.405, 0.21, top - 0.11, 0.013);
        }
        // Just under the top, which a window's casing may also come to.
        board(shade(trim, 1.15), from, to, top - 0.014, top - 0.0015, 0.028);
      }
    }
  };

  /** Boards around an opening, on one face of a wall. `dir` is which way that face looks. */
  const casing = (kit: Kit, along: Axis, face: number, dir: number, from: number, to: number, sill: number, color: string) => {
    const board = (a: number, b: number, bottom: number, top: number, depth = CASING_DEPTH) => {
      const [q1, q2] = dir > 0 ? [face, face + depth] : [face - depth, face];
      kit.box("wood", corner(along, a, bottom, q1), corner(along, b, top, q2), color);
    };
    board(from - CASING, from, sill, DOOR_HEIGHT + CASING);
    board(to, to + CASING, sill, DOOR_HEIGHT + CASING);
    board(from, to, DOOR_HEIGHT, DOOR_HEIGHT + CASING);
    // Flat boards and the lining alone, away from the house: rosettes and a head over every door made the motel and the
    // garage the same parlour again.
    const fancy = kit === outdoors ? !isRoadside : [...kits].every(([room, k]) => k !== kit || madeAs(room) === "parlour");
    if (fancy) {
      // Raised down the middle, with a block at each corner and at each foot, and a shelf over it all.
      const tint = shade(color, 1.14);
      const raised = (a: number, b: number, bottom: number, top: number, depth: number, color = tint) => {
        const [q1, q2] = dir > 0 ? [face, face + depth] : [face - depth, face];
        kit.box("wood", corner(along, a, bottom, q1), corner(along, b, top, q2), color);
      };
      for (const [a, b] of [[from - CASING, from], [to, to + CASING]]) {
        raised(a + 0.026, b - 0.026, sill + (sill > 0 ? 0 : 0.2), DOOR_HEIGHT, CASING_DEPTH + 0.008);
        raised(a - 0.004, b + 0.004, DOOR_HEIGHT - 0.004, DOOR_HEIGHT + CASING + 0.004, CASING_DEPTH + 0.01, color);
        const [middle, size] = [(a + b) / 2, dir * (CASING_DEPTH + 0.01)];
        kit.ball("wood", corner(along, middle, DOOR_HEIGHT + CASING / 2, face + size), along === "x" ? [0.06, 0.06, 0.018] : [0.018, 0.06, 0.06], tint);
        if (sill === 0) raised(a - 0.006, b + 0.002, 0, 0.2, CASING_DEPTH + 0.01, color);
      }
      raised(from, to, DOOR_HEIGHT + 0.026, DOOR_HEIGHT + CASING - 0.026, CASING_DEPTH + 0.008);
      raised(from - CASING - 0.012, to + CASING + 0.012, DOOR_HEIGHT + CASING, DOOR_HEIGHT + CASING + 0.018, CASING_DEPTH + 0.014, color);
      raised(from - CASING - 0.028, to + CASING + 0.028, DOOR_HEIGHT + CASING + 0.018, DOOR_HEIGHT + CASING + 0.036, CASING_DEPTH + 0.032);
    }
    // Lines its half of the opening.
    const lining = (a: number, b: number, bottom: number, top: number) => {
      const [q1, q2] = dir > 0 ? [face - THICK / 2, face] : [face, face + THICK / 2];
      kit.box("wood", corner(along, a, bottom, q1), corner(along, b, top, q2), color);
    };
    lining(from - 0.001, from + 0.004, sill, DOOR_HEIGHT);
    lining(to - 0.004, to + 0.001, sill, DOOR_HEIGHT);
    lining(from, to, DOOR_HEIGHT - 0.004, DOOR_HEIGHT + 0.001);
    if (sill > 0) lining(from, to, sill - 0.001, sill + 0.004);
    if (sill > 0) board(from - CASING - 0.03, to + CASING + 0.03, sill - 0.05, sill, CASING_DEPTH + 0.012);
  };
  const trimOf = (room: Room) => DECOR[room.name].trim;

  for (const r of Object.values(rooms)) {
    const m = THICK / 2;
    // The garage's workshop has the pit in its floor (`PIT`): the floor goes round it, in four. Its edges stop short inside
    // the pit's walls, under their timber, where they were level with the walls' faces and flickered with them. Not at the
    // steps' end, where its edge is the only one.
    const hole = isStation && r.name === "workshop" ? PIT : null;
    const short = 0.005;
    const pieces: [number, number, number, number][] = hole
      ? [
          [r.minX - m, hole.minX - short, r.minZ - m, r.maxZ + m],
          [hole.maxX + short, r.maxX + m, r.minZ - m, r.maxZ + m],
          [hole.minX - short, hole.maxX + short, r.minZ - m, hole.minZ - short],
          [hole.minX - short, hole.maxX + short, hole.maxZ, r.maxZ + m],
        ]
      : [[r.minX - m, r.maxX + m, r.minZ - m, r.maxZ + m]];
    for (const [x1, x2, z1, z2] of pieces) mapFlat(visibleBox("floor", [x1, -THICK, z1], [x2, 0, z2], floors[DECOR[r.name].floor], [r]), 2);
    const ceiling = visibleBox("ceiling", [r.minX - m, HEIGHT, r.minZ - m], [r.maxX + m, HEIGHT + THICK, r.maxZ + m], ceilingMat, [r]);
    mapFlat(ceiling, 3);
    const { x, z } = r.light.position;
    // Only under a lamp hung on a flex: a batten or a drum is screwed to the ceiling, and its rose showed either side of it.
    if (r.swings) ceilingRose(kits.get(r)!, x, z, LAMPS[r.name] === "arms");
  }

  const links: Link[] = [];
  const doors: DoorSpec[] = [];
  /** Wall between two rooms, running along an axis. `at` is its low face on the other axis. */
  const divider = (along: Axis, at: number, from: number, to: number, between: [Room, Room], opening?: Opening) => {
    const piece = (a: number, b: number, y1 = 0) => wall(along, at, a, b, between, y1);
    if (!opening) return piece(from, to);
    piece(from, opening.from);
    piece(opening.to, to);
    piece(opening.from, opening.to, DOOR_HEIGHT);

    const middle = at + THICK / 2;
    for (const room of between) {
      const dir = room[along === "x" ? "minZ" : "minX"] > middle ? 1 : -1;
      casing(kits.get(room)!, along, dir > 0 ? at + THICK : at, dir, opening.from, opening.to, 0, trimOf(room));
    }
    const place = (p: number) => (along === "z" ? new Vector3(middle, 0, p) : new Vector3(p, 0, middle));
    const link: Link = { rooms: between, point: place((opening.from + opening.to) / 2), width: opening.to - opening.from };
    if (!opening.door) {
      links.push(link);
      return;
    }
    const { x, z } = place(opening.from);
    const door: DoorSpec = { ...link, ...opening.door, x, z, shutAngle: along === "z" ? 0 : Math.PI / 2 };
    links.push(door);
    doors.push(door);
  };

  const windows: WindowSpec[] = [];
  /** Outside wall of one room, with at most one window. `at` is its low face, as for dividers. */
  const outer = (along: Axis, at: number, from: number, to: number, room: Room, gap?: { from: number; to: number; sill?: number }) => {
    const piece = (a: number, b: number, y1 = 0, y2 = HEIGHT) => wall(along, at, a, b, [room], y1, y2);
    if (!gap) return piece(from, to);
    const { sill = SILL } = gap;
    piece(from, gap.from);
    piece(gap.to, to);
    piece(gap.from, gap.to, 0, sill);
    piece(gap.from, gap.to, DOOR_HEIGHT);

    const across = at + THICK / 2;
    const middle = (gap.from + gap.to) / 2;
    const [x, z] = along === "z" ? [across, middle] : [middle, across];
    const inward = along === "z" ? new Vector3(Math.sign(room.minX - x), 0, 0) : new Vector3(0, 0, Math.sign(room.minZ - z));
    const into = along === "z" ? inward.x : inward.z;
    const kit = kits.get(room)!;
    casing(kit, along, into > 0 ? at + THICK : at, into, gap.from, gap.to, sill, trimOf(room));
    casing(outdoors, along, into > 0 ? at : at + THICK, -into, gap.from, gap.to, sill, grounds.trim);
    const railAt = (p: number) => corner(along, p, DOOR_HEIGHT + 0.14, across + into * 0.17);
    const ends = [railAt(gap.from - 0.25), railAt(gap.to + 0.25)];
    kit.rod("shiny", ends[0], ends[1], 0.022, "#2a2620");
    for (const end of ends) kit.ball("shiny", end, 0.05, "#2a2620");
    // What holds it up.
    for (const p of [gap.from - 0.2, gap.to + 0.2]) kit.rod("shiny", corner(along, p, DOOR_HEIGHT + 0.14, across + into * 0.1), railAt(p), 0.014, "#2a2620", 0.014, 6);
    if (CURTAINED[room.name]) {
      const half = (gap.to - gap.from) / 2 + 0.26;
      kit.place(corner(along, middle, 0, across + into * 0.1), Math.atan2(inward.x, inward.z), () => pelmet(kit, half, CURTAINED[room.name]!, trimOf(room)));
    }
    windows.push({ room, x, z, width: gap.to - gap.from, sill, top: DOOR_HEIGHT, inward });
  };

  const shell: Shell = { wall, divider, outer, casing, visibleBox, kits, outdoors, trimOf, grounds, porch: porchMat };
  const frontDoor = plan.build(shell);

  // Not in `meshes`: casting shadows this far out would spread the moon's shadow map too thin.
  const fence = new Kit(scene, finishes, hiddenBox);
  plan.dress(shell, fence, windows, frontDoor);
  wear(kits, windows, [...links, frontDoor]);
  alongWalls(Object.values(rooms), kits, [...links, frontDoor], solids);
  const yard = fence.build([]);
  for (const [room, kit] of kits) {
    const { walls, color } = DECOR[room.name];
    const built = kit.build([room], { wall: textured(`${room.name}-wall`, ["wall", walls, color], walls === "tile" ? 1.5 : 0.6, walls === "tile" ? 0.14 : 0) });
    for (const mesh of built) mesh.freezeWorldMatrix();
    meshes.push(...built.filter((m) => m.material !== finishes.mark)); // marks would cast the shadow of their whole square
  }
  const outside = outdoors.build([], { siding: sidingMat });
  yard.push(...outside, ...meshes.filter((m) => m.name === "porch"));
  meshes.push(...outside.filter((m) => m.material !== finishes.mark));
  for (const mesh of yard) mesh.freezeWorldMatrix();

  return { rooms, outline, links, doors, frontDoor, windows, meshes, yard, solids, finishes, kits, grounds, addSolid: hiddenBox };
}

type Axis = "x" | "z";
type Opening = { from: number; to: number; door?: { name: string; turn: 1 | -1 } };

/** What the builder lends a place's plan to put up its walls with (`buildHouse`). */
export interface Shell {
  /** One piece of wall, drawn on each side by the room there, or the outside. `at` is its low face. */
  wall(along: Axis, at: number, from: number, to: number, between: Room[], y1?: number, y2?: number): void;
  /** Wall between two rooms, with at most one opening, a door if it says so. */
  divider(along: Axis, at: number, from: number, to: number, between: [Room, Room], opening?: Opening): void;
  /** Outside wall of one room, with at most one window. */
  outer(along: Axis, at: number, from: number, to: number, room: Room, gap?: { from: number; to: number; sill?: number }): void;
  casing(kit: Kit, along: Axis, face: number, dir: number, from: number, to: number, sill: number, color: string): void;
  visibleBox(name: string, from: Vec, to: Vec, mat: StandardMaterial, litBy: Room[]): Mesh;
  kits: Map<Room, Kit>;
  outdoors: Kit;
  trimOf(room: Room): string;
  grounds: YardLayout;
  porch: StandardMaterial;
}

/** What a place is, apart from what every place is built of: its rooms, its walls and what's in and around it. */
export interface Plan {
  rooms: Rooms;
  outline: Outline;
  /** Puts up its walls, doors and windows, and gives its front door. */
  build(shell: Shell): DoorSpec;
  /** Furnishes it, and puts up what's outside: the fence, and the yard's things in `fence`. */
  dress(shell: Shell, fence: Kit, windows: WindowSpec[], frontDoor: DoorSpec): void;
}

/** The house: see the drawing over `buildHouse`. */
function housePlan(scene: Scene, clock: Clock, extras: Extra[]): Plan {
  const hall = new Room(scene, clock, "hallway", -1, 1, 0, 7);
  const passage = new Room(scene, clock, "passage", -1, 1, 7.2, 14.8);
  const back = new Room(scene, clock, "back hall", -5, -1.2, 5.2, 7);
  const study = new Room(scene, clock, "study", -5, -1.2, 0, 5);
  const living = new Room(scene, clock, "living room", 1.2, 6.5, 0, 5);
  const kitchen = new Room(scene, clock, "kitchen", 1.2, 6.5, 5.2, 10.2);
  const extra = (name: Extra, minX: number, maxX: number) => (extras.includes(name) ? new Room(scene, clock, name, minX, maxX, 10.4, 14.8) : undefined);
  const dining = extra("dining room", 3, 6.5);
  const utility = extra("utility room", 1.2, 2.8);
  const bath = new Room(scene, clock, "bathroom", -5, -1.2, 7.2, 10.2);
  const bed = new Room(scene, clock, "bedroom", -9.4, -5.2, 4.6, 10.2);
  const spare = extra("spare room", -5, -1.2);
  const sewing = extra("sewing room", -9.4, -5.2);
  const rooms: Rooms = {
    hallway: hall,
    "back hall": back,
    passage,
    study,
    "living room": living,
    kitchen,
    ...(dining && { "dining room": dining }),
    ...(utility && { "utility room": utility }),
    bathroom: bath,
    bedroom: bed,
    ...(spare && { "spare room": spare }),
    ...(sewing && { "sewing room": sewing }),
  };
  const BACK = 15;
  const outline: Outline = {
    main: { minX: -5.2, maxX: 6.7, minZ: -0.2, maxZ: 10.4 },
    rear: { minX: spare ? -5.2 : -1.2, maxX: dining ? 6.7 : utility ? 3 : 1.2, minZ: 10.4, maxZ: BACK },
    wing: { minX: -9.6, maxX: -5.2, minZ: 4.4, maxZ: sewing ? BACK : 10.4 },
  };
  return {
    rooms,
    outline,
    build({ wall, divider, outer, casing, visibleBox, kits, outdoors, trimOf, grounds, porch: porchMat }) {
      divider("z", -1.2, 0, 5.1, [hall, study], { from: 1.5, to: 2.5, door: { name: "study door", turn: -1 } });
      divider("z", -1.2, 5.1, 7.1, [hall, back], { from: 5.4, to: 6.8 });
      divider("z", -1.2, 7.1, 10.3, [bath, passage]);
      divider("z", 1, 0, 5.1, [hall, living], { from: 2, to: 3, door: { name: "living room door", turn: 1 } });
      divider("z", 1, 5.1, 7.1, [hall, kitchen], { from: 5.6, to: 6.6, door: { name: "kitchen door", turn: 1 } });
      divider("z", 1, 7.1, 10.3, [kitchen, passage]);
      divider("z", -5.2, 4.4, 5.1, [study, bed]);
      divider("z", -5.2, 5.1, 7.1, [back, bed], { from: 5.6, to: 6.6, door: { name: "bedroom door", turn: -1 } });
      divider("z", -5.2, 7.1, 10.3, [bath, bed], {
        from: 8,
        to: 9,
        door: { name: "door between the bedroom and bathroom", turn: -1 },
      });
      divider("x", 5, -5, -1.2, [study, back]);
      divider("x", 5, 1.2, 6.5, [living, kitchen], { from: 3.3, to: 4.5 });
      divider("x", 7, -5, -1.2, [back, bath], { from: -2.6, to: -1.6, door: { name: "bathroom door", turn: -1 } });
      divider("x", 7, -1, 1, [hall, passage], { from: -0.7, to: 0.7 });

      outer("x", -THICK, -5.2, -1.1, study, { from: -3.2, to: -1.9 });
      wall("x", -THICK, -1.1, -0.5, [hall]);
      wall("x", -THICK, 0.5, 1.1, [hall]);
      wall("x", -THICK, -0.5, 0.5, [hall], DOOR_HEIGHT);
      casing(kits.get(hall)!, "x", 0, 1, -0.5, 0.5, 0, trimOf(hall));
      casing(outdoors, "x", -THICK, -1, -0.5, 0.5, 0, grounds.trim);
      outer("x", -THICK, 1.1, 6.7, living, { from: 4, to: 5.4 });
      outer("z", 6.5, 0, 5.1, living, { from: 3.6, to: 4.7 });
      outer("z", 6.5, 5.1, dining ? 10.3 : 10.4, kitchen, { from: 6.4, to: 7.8 });
      outer("x", 14.8, -1.1, 1.1, passage, { from: -0.8, to: 0.1 });
      outer("z", -9.6, 4.4, sewing ? 10.3 : 10.4, bed, { from: 4.95, to: 6.15 });
      if (dining) {
        outer("z", 6.5, 10.3, BACK, dining, { from: 11.9, to: 13.3 });
        outer("x", 14.8, 2.9, 6.5, dining, { from: 4.1, to: 5.4 });
      }
      if (utility) outer("x", 14.8, 1.1, 2.9, utility);
      if (spare) outer("x", 14.8, -5.1, -1.1, spare, { from: -3.7, to: -2.5 });
      if (sewing) {
        outer("x", 14.8, -9.6, -5.1, sewing, { from: -8.2, to: -7 });
        outer("z", -9.6, 10.3, 14.8, sewing, { from: 11.6, to: 12.9 });
      }
      /** Between two rooms that may not be there. With only one of them it's the outside of the house, and reaches its corner. */
      const between = (along: Axis, at: number, from: number, to: number, a: Room | undefined, b: Room | undefined, opening?: Opening) => {
        if (a && b) divider(along, at, from, to, [a, b], opening);
        else if (a ?? b) outer(along, at, from, along === "z" && to > 14 ? BACK : to, (a ?? b)!);
      };
      between("z", -1.2, 10.3, 14.8, spare, passage, { from: 12.4, to: 13.4, door: { name: "spare room door", turn: -1 } });
      between("z", 1, 10.3, 14.8, utility, passage, { from: 12.55, to: 13.55 });
      between("z", 2.8, utility && dining ? 10.4 : 10.3, 14.8, utility, dining);
      between("z", -5.2, 10.3, 14.8, spare, sewing, { from: 13.2, to: 14.2, door: { name: "door between the spare room and sewing room", turn: -1 } });
      between("x", 10.2, spare ? -5 : -5.2, -1.2, bath, spare);
      between("x", 10.2, sewing ? -9.4 : -9.6, -5.2, bed, sewing, { from: -6.4, to: -5.4, door: { name: "sewing room door", turn: -1 } });
      between("x", 10.2, 1.2, 2.9, kitchen, utility, { from: 1.6, to: 2.6, door: { name: "utility room door", turn: 1 } });
      between("x", 10.2, 2.9, 6.5, kitchen, dining, { from: 4.3, to: 5.3, door: { name: "dining room door", turn: -1 } });
      outer("x", 4.4, -9.4, -5.2, bed, { from: -6.7, to: -5.7 });
      outer("z", -5.2, 0, 4.4, study, { from: 1.1, to: 2.3 });

      // Opens inward. Outdoors counts as the hallway, so that's on both sides of it.
      const doorway = new Vector3(0, 0, -THICK / 2);
      const frontDoor: DoorSpec = { name: "front door", rooms: [hall, hall], point: doorway, width: 1, x: -0.5, z: doorway.z, shutAngle: Math.PI / 2, turn: -1 };
      // Its back a little short of the middle of the wall, where the siding's back is.
      visibleBox("porch", [-1.3, -THICK, -1.7], [1.3, 0, -THICK / 2 - 0.004], porchMat, []);
      visibleBox("porch", [-0.8, -THICK, -2], [0.8, -0.075, -1.7], porchMat, []); // a step up from the yard
      return frontDoor;
    },
    dress({ kits, outdoors, grounds }, fence, windows, frontDoor) {
      furnish(rooms, kits);
      decay(rooms, kits);
      buildShutters(outdoors, windows, outline);
      buildExterior(outdoors, outline, [...windows, { x: frontDoor.point.x, z: frontDoor.point.z, width: frontDoor.width }], grounds);
      buildFence(fence);
      buildYard(fence, grounds);
    },
  };
}

/** Plaster, around where a lamp hangs. The plain ones are only a plate. */
function ceilingRose(k: Kit, x: number, z: number, isFine: boolean) {
  if (!isFine) return k.cylinder("shiny", [x, HEIGHT - 0.03, z], 0.03, 0.16, "#4c463a");
  const color = "#7d796c";
  k.lathe("matte", [x, HEIGHT - 0.05, z], [[0, 0.13], [0.008, 0.2], [0.02, 0.23], [0.026, 0.3], [0.03, 0.46], [0.038, 0.5], [0.04, 0.6], [0.05, 0.64]], color, 40);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [c, s] = [Math.sin(a), Math.cos(a)];
    k.place([x + c * 0.18, HEIGHT - 0.026, z + s * 0.18], a, () => k.ball("matte", [0, 0, 0], [0.05, 0.016, 0.11], color));
  }
}

/** What hangs over the curtains, by the room it's in. */
const CURTAINED: Partial<Record<RoomName, string>> = { "living room": "#4e2b26", "dining room": "#3c2024", bedroom: "#54454a" };

/** A board over a window with cloth hung from it in swags, and a fringe. Its back's at z = 0. */
function pelmet(k: Kit, half: number, color: string, trim: string) {
  k.box("wood", [-half - 0.03, 2.295, 0], [half + 0.03, 2.335, 0.16], trim);
  k.box("wood", [-half - 0.045, 2.33, 0], [half + 0.045, 2.35, 0.18], shade(trim, 1.15));
  const count = Math.max(2, Math.round(half / 0.36));
  for (let i = 0; i < count; i++) {
    const [from, to] = [-half + (half * 2 * i) / count, -half + (half * 2 * (i + 1)) / count];
    const across = 11;
    const rows = Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: across }, (_, j): Vec => {
        const t = j / (across - 1);
        const sag = 4 * t * (1 - t);
        return [to + (from - to) * t, 2.298 - (r / 5) * (0.09 + 0.15 * sag), 0.148 + 0.02 * Math.sin((r / 5) * Math.PI * 3) * sag + 0.012];
      }),
    );
    k.surface("cloth", rows, color);
    for (let j = 1; j < 16; j++) {
      const t = j / 16;
      const y = 2.208 - 0.15 * 4 * t * (1 - t);
      k.rod("cloth", [from + (to - from) * t, y + 0.006, 0.16], [from + (to - from) * t, y - 0.028, 0.16], 0.009, shade("#6a5a36", 0.7 + 0.3 * Math.random()), 0.004, 4);
    }
    if (i === 0) continue;
    k.lathe("cloth", [from, 2.03, 0.165], [[0, 0.034], [0.04, 0.036], [0.09, 0.02], [0.1, 0.03], [0.115, 0.03], [0.13, 0.012]], "#6a5a36", 10);
    k.rod("cloth", [from, 2.16, 0.165], [from, 2.295, 0.16], 0.008, "#5a4a2c", 0.008, 5);
  }
}

/** Makes meshes of what's been drawn since the house was built. */
export function buildAdditions(house: House) {
  for (const [room, kit] of house.kits) {
    const built = kit.build([room]);
    for (const mesh of built) mesh.freezeWorldMatrix();
    house.meshes.push(...built.filter((m) => m.material !== house.finishes.mark));
  }
}

let changes = 0;
/** Goes up whenever something has changed rooms. */
export const lightChanges = () => changes;

/**
 * Lights something movable with the lamp of the room it's in, or none outdoors. Call again whenever it may have
 * changed rooms. Several rooms' lamps for something lit from more than one, as a door is.
 * Lighting it with every lamp instead stops working at nine rooms: graphics cards only promise 12 uniform blocks.
 */
export function lightIn(current: Room | readonly Room[] | null, rooms: Room[], mesh: AbstractMesh) {
  const lit: readonly Room[] = current === null ? [] : "light" in current ? [current] : current;
  for (const room of rooms) {
    const { light } = room;
    const index = light.includedOnlyMeshes.indexOf(mesh);
    if (lit.includes(room) === index >= 0) continue;
    changes++;
    if (index < 0) light.includedOnlyMeshes.push(mesh);
    else light.includedOnlyMeshes.splice(index, 1);
  }
}
