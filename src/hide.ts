import { MeshBuilder, Vector3, type AbstractMesh, type UniversalCamera } from "./babylon";
import { isMotel, isStation } from "./site";
import * as motel from "./motelSpots";
import * as station from "./stationSpots";
import { controls } from "./controls";
import type { Room, RoomName } from "./house";
import type { Interactable, World } from "./world";

/** What it's like to be in: shut in, under something, or behind something hanging. */
type HideKind = "wardrobe" | "bed" | "coats" | "curtain";
/** A curtain looks and sounds like coats from behind, but the ghost can only stand among the coats. */
export const feltAs = (kind: HideKind) => (kind === "curtain" ? "coats" : kind);

/** Where they are while they're in it, and what they can see from there. */
interface Place {
  kind: HideKind;
  /** The back rooms may not be there. */
  room: RoomName;
  /** Of the boxes in that room that stand in for it, if it has some of its own. The first is the main one. */
  solid?: string;
  /** Their eyes, and which way they look out. */
  eye: [number, number, number];
  heading: number;
  /** How far they can turn and look up and down, in radians. */
  turn: number;
  up: number;
  down: number;
  /** Where the ghost stands to see whether anyone's in it. */
  front: [number, number];
  /** The share of a look at them, with a lamp on, that gets through. */
  shows: number;
  /** As in "Hide in the wardrobe". */
  where: string;
}

/** In furniture that's there anyway (`furnish.ts`), so it has to move with it. */
const PLACES: Place[] = [
  { kind: "wardrobe", room: "bedroom", solid: "wardrobe", eye: [-6.96, 1.5, 5.175], heading: Math.PI / 2, turn: 0.5, up: 0.25, down: 0.3, front: [-6.2, 5.35], shows: 0.07, where: "in the wardrobe" },
  { kind: "bed", room: "bedroom", solid: "bed", eye: [-7.72, 0.15, 7.4], heading: Math.PI / 2, turn: 0.95, up: 0.1, down: 0.12, front: [-6.85, 7.4], shows: 0.1, where: "under the bed" },
  { kind: "coats", room: "hallway", eye: [-0.7, 1.5, 3.42], heading: Math.PI / 2, turn: 1.15, up: 0.35, down: 0.4, front: [0.1, 3.5], shows: 0.22, where: "among the coats" },
  // Standing in the bath, behind the half of the curtain that's drawn.
  { kind: "curtain", room: "bathroom", solid: "shower-curtain", eye: [-4.2, 1.55, 9.8], heading: Math.PI, turn: 0.6, up: 0.3, down: 0.35, front: [-4.2, 9], shows: 0.2, where: "behind the shower curtain" },
  // Iron, with nothing hanging down: more shows than under the other.
  { kind: "bed", room: "spare room", solid: "bedstead", eye: [-3.6, 0.12, 12.03], heading: 0, turn: 0.95, up: 0.1, down: 0.12, front: [-3.6, 12.85], shows: 0.16, where: "under the bed" },
  // Between the chairs, under the cloth.
  { kind: "bed", room: "dining room", solid: "table", eye: [4.9, 0.15, 12.65], heading: Math.PI, turn: 0.95, up: 0.1, down: 0.12, front: [4.9, 11.2], shows: 0.12, where: "under the table" },
];

/** Seconds to get in or out. */
const GETS_IN = 0.6;
/** Seconds in it for it to count as having hidden there. */
export const COUNTS_AFTER = 4;

/** Seconds they can hold their breath, calm and in a full fright, and to get it back. */
const AIR = [15, 6];
const AIR_BACK = 5;
/** Below this much they have to catch it when they let go, and this is how loud that is, and running out. */
const SHORT = 0.45;
const CATCHES = 0.14;
const GASPS = 0.3;
/** Seconds after running out before they can hold it again. */
const WINDED_FOR = 2.6;
/** How hard holding it makes the heart go, at the end. */
const STRAINS = 0.46;
const STRAINS_BELOW = 0.6;
/** Seconds between one breath and the next, calm and in a full fright, and how loud each is. */
const BREATH = [3.6, 1.5];
const QUIETEST = 0.22;

const lerp = ([calm, scared]: number[], t: number) => calm + (scared - calm) * t;

/** Seconds somebody this frightened (0..1) can hold a full breath. */
export const breathLasts = (fear: number) => lerp(AIR, fear);

/** Something in the house that somebody could get into, behind or under. */
export class HideSpot implements Interactable {
  readonly kind: HideKind;
  readonly eye: Vector3;
  readonly front: Vector3;
  /** The main one of `meshes`, all of which are aimed at as it. */
  readonly mesh: AbstractMesh;
  /** Times they've hidden here that the ghost knows of. */
  known = 0;
  /** There's something in it already. Set by the ghost, which then does what it does. */
  isTaken: (isGettingIn?: boolean) => boolean = () => false;
  /** Another officer is in it, in their game (`pursuit.ts`). */
  isTakenElsewhere = () => false;

  constructor(
    private world: World,
    readonly place: Place,
    readonly room: Room,
    readonly meshes: AbstractMesh[],
  ) {
    const { kind, eye, front } = place;
    this.kind = kind;
    this.mesh = meshes[0];
    this.eye = new Vector3(...eye);
    this.front = new Vector3(front[0], 0, front[1]);
  }

  label() {
    return `Hide ${this.place.where}${this.world.motelCase?.hintFor(this) ?? ""}`;
  }

  interact() {
    if (!this.isTakenElsewhere() && !this.isTaken(true)) this.world.player.hide(this);
  }
}

/** Before the player, who needs to be able to aim at them. */
export function buildHides(world: World) {
  const { scene, house } = world;
  const end = house.rooms["end room"];
  for (const place of isMotel ? [...motel.HIDES, ...(end ? [motel.endHide(end.minX)] : [])] : isStation ? station.HIDES : PLACES) {
    const { solid, eye } = place;
    const room = world.roomNamed(place.room);
    if (!room) continue;
    // Others elsewhere may have the same name.
    const isIn = (m: AbstractMesh) => m.position.x > room.minX && m.position.x < room.maxX && m.position.z > room.minZ && m.position.z < room.maxZ;
    const meshes: AbstractMesh[] = house.solids.filter((m) => m.name === solid && isIn(m));
    if (meshes.length === 0) {
      // Only to aim at: it's in nobody's way, and nothing's hidden by it.
      const mesh = MeshBuilder.CreateBox("hide", { width: 0.28, height: 1, depth: 1.1 }, scene);
      mesh.position.set(eye[0] - 0.16, 1.15, eye[2]);
      mesh.visibility = 0;
      // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
      mesh.computeWorldMatrix(true);
      meshes.push(mesh);
    }
    world.hides.push(new HideSpot(world, place, room, meshes));
  }
}

/** Somebody in one of them, as the ghost and the rest of the house go by: the player's own, or a guest's as their game tells it. */
export interface Hidden {
  readonly spot: HideSpot;
  readonly age: number;
  readonly isIn: boolean;
  readonly isHolding: boolean;
  readonly breath: number;
  readonly strain: number;
  readonly breathedAt: number;
  readonly breathedIn: boolean;
  readonly breaths: number;
  readonly prompt: string;
  /** The ghost saw or heard them get in or out, or came to suspect them in there: what it needs to learn the place (`Habits.hid`). */
  noticed: boolean;
  leave(): void;
  letGo(quietly?: boolean): void;
  holdBreath(): void;
  stop(): void;
  update(dt: number): boolean;
}

/** The player, in one of them. Silent and still, until they can't be. */
export class Hiding implements Hidden {
  age = 0;
  noticed = false;
  /** Breaths taken in it so far, so that a game told of them can tell a new one. */
  breaths = 0;
  /** 0..1, what's left of the breath they're holding. */
  air = 1;
  isHolding = false;
  private winded = 0;
  private nextBreath = 0.8;
  /** When they last breathed, on the clock, and which way. */
  breathedAt = 0;
  breathedIn = false;
  private inward = true;
  private leavingFor: number | null = null;
  /** Where they stood, and which way, before they got in: where they are for a visit left in the middle (`kept.ts`). */
  readonly from: Vector3;
  private hasGotIn = false;
  readonly fromYaw: number;
  private readonly fromPitch: number;
  private readonly element = document.getElementById("hide")!;
  /** What was last written to its style, so it isn't written again every frame. */
  private readonly written = new Map<string, string>();

  constructor(
    private world: World,
    readonly spot: HideSpot,
    private camera: UniversalCamera,
  ) {
    this.from = camera.position.clone();
    const { x, y } = camera.rotation;
    this.fromPitch = x;
    // The shorter way round.
    const off = y - spot.place.heading;
    this.fromYaw = spot.place.heading + Math.atan2(Math.sin(off), Math.cos(off));
    camera.checkCollisions = camera.applyGravity = false;
    this.element.dataset.kind = feltAs(spot.kind);
    world.audio.hideIn(feltAs(spot.kind));
    this.rustle();
    this.noticed = world.habits.notices(spot, this.from);
  }

  /** In it, and not still getting in. */
  get isIn() {
    return this.age >= GETS_IN && this.leavingFor === null;
  }

  get prompt() {
    if (!this.isIn) return "";
    const { walkie } = this.world;
    const keys = [`[${controls.label("use")}] Get out`];
    if (!this.isHolding && this.winded <= 0) keys.push(`[${controls.label("breath")}] Hold your breath`);
    if (walkie.canSwitchPower) keys.push(`[${controls.label("power")}] Radio ${walkie.isOff ? "on" : "off"}`);
    return keys.join("   ");
  }

  /** 0..1, how loudly they're breathing. */
  get breath() {
    if (this.isHolding) return 0;
    return this.winded > 0 ? 1 : QUIETEST + (1 - QUIETEST) * this.world.heart.nerves;
  }

  /** How hard holding it is on them. */
  get strain() {
    return this.isHolding ? STRAINS * Math.max(0, 1 - this.air / STRAINS_BELOW) : 0;
  }

  /** Back out to where they were. */
  leave() {
    if (this.leavingFor !== null) return;
    this.letGo();
    this.noticed ||= this.world.habits.notices(this.spot, this.from);
    this.count();
    // From wherever they've got to.
    this.leavingFor = Math.max(0, GETS_IN - this.age);
    this.world.audio.hideIn(null);
    this.rustle();
  }

  holdBreath() {
    if (this.isIn && this.winded <= 0) this.isHolding = true;
  }

  /** `quietly` is when it's only the game being paused. */
  letGo(quietly = false) {
    if (!this.isHolding) return;
    this.isHolding = false;
    if (this.air < SHORT && !quietly) this.gasp(CATCHES);
  }

  /** At once, however far they've got. */
  stop() {
    const { camera } = this;
    camera.position.copyFrom(this.from);
    camera.checkCollisions = camera.applyGravity = true;
    this.setStyle("opacity", "0");
    this.world.audio.hideIn(null);
  }

  /** False once they're out again. */
  update(dt: number) {
    this.age += dt;
    // Held as they got in, before there was any holding it. Only then: kept held after running out, it would gasp again and again.
    if (!this.isHolding && this.leavingFor === null && this.age - dt < GETS_IN && controls.isHeld("breath")) this.holdBreath();
    this.updateBreath(dt);
    if (this.leavingFor !== null) this.leavingFor += dt;
    const t = Math.min(1, this.leavingFor === null ? this.age / GETS_IN : 1 - this.leavingFor / GETS_IN);
    if (t <= 0) {
      this.stop();
      return false;
    }
    const eased = t * t * (3 - 2 * t);
    const { camera, spot } = this;
    const { heading, turn, up, down } = spot.place;
    Vector3.LerpToRef(this.from, spot.eye, eased, camera.position);
    if (this.leavingFor === null && t < 1) {
      camera.rotation.y = this.fromYaw + (heading - this.fromYaw) * eased;
      camera.rotation.x = this.fromPitch * (1 - eased);
    } else if (this.hasGotIn || t >= 1) {
      this.hasGotIn = true;
      camera.rotation.y = Math.min(heading + turn, Math.max(heading - turn, camera.rotation.y));
      camera.rotation.x = Math.min(down, Math.max(-up, camera.rotation.x));
    }
    // What's in front of their eyes, which doesn't turn with them.
    this.setStyle("opacity", Math.max(0, eased * 2 - 1).toFixed(3));
    this.setStyle("--turn", (camera.rotation.y - heading).toFixed(3));
    this.setStyle("--tip", camera.rotation.x.toFixed(3));
    this.setStyle("--air", (this.isHolding ? this.air : 1).toFixed(2));
    return true;
  }

  private setStyle(name: string, value: string) {
    if (this.written.get(name) === value) return;
    this.written.set(name, value);
    this.element.style.setProperty(name, value);
  }

  private updateBreath(dt: number) {
    const { audio, heart } = this.world;
    const fear = heart.nerves;
    this.winded = Math.max(0, this.winded - dt);
    if (this.isHolding) {
      const was = this.air;
      this.air -= dt / lerp(AIR, fear);
      // Past the last of it that can be let go quietly: the throat pushes and the heart thumps, so letting go late is learned.
      if (was >= SHORT && this.air < SHORT) {
        audio.strain();
        audio.heartbeat(0.6);
      }
      if (this.air > 0) return;
      this.air = 0;
      this.isHolding = false;
      this.winded = WINDED_FOR;
      this.gasp(GASPS);
      return;
    }
    this.air = Math.min(1, this.air + dt / AIR_BACK);
    this.nextBreath -= dt;
    if (!this.isIn || this.nextBreath > 0) return;
    audio.ownBreath(this.breath, this.inward);
    this.breathedAt = this.world.clock.time;
    this.breathedIn = this.inward;
    this.breaths++;
    this.inward = !this.inward;
    this.nextBreath = (this.winded > 0 ? 0.7 : lerp(BREATH, fear) / 2) * (0.9 + 0.2 * Math.random());
  }

  private gasp(loudness: number) {
    const { audio, player } = this.world;
    audio.gasp(loudness / GASPS);
    this.world.makeNoise(player.position, loudness);
    this.nextBreath = 0.6;
    this.inward = false;
  }

  /** It knows they hide here, if it made them out. Only from the next time, or the first would be no good. */
  private count() {
    if (this.age >= COUNTS_AFTER) this.world.habits.hid(this.spot, this.noticed);
  }

  private rustle() {
    const { audio } = this.world;
    const { kind, eye } = this.spot;
    if (kind === "wardrobe") audio.groan(eye);
    else audio.swish(eye);
    this.world.makeNoise(this.from, kind === "wardrobe" ? 0.18 : 0.1);
  }
}
