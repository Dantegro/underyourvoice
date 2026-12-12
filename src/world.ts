import { Observable, Vector3, type AbstractMesh, type Scene } from "./babylon";
import { Acoustics } from "./acoustics";
import { shutOutBy, type GameAudio, type Space } from "./audio";
import type { Calling } from "./calling";
import type { Car } from "./car";
import type { Child, Sheet } from "./child";
import type { Claim } from "./claim";
import type { Clock } from "./clock";
import type { Door } from "./door";
import type { Finds } from "./finds";
import type { FlashCamera } from "./flashCamera";
import type { Guises } from "./guise";
import type { Habits } from "./habits";
import type { Heart } from "./heart";
import { feltAs, type HideSpot } from "./hide";
import type { Hold } from "./hold";
import type { Taken } from "./taken";
import { BARRIER, DECOR, type House, type Room, type RoomName } from "./house";
import type { Keepsakes } from "./keepsakes";
import type { Leading } from "./leading";
import type { Lesson } from "./lesson";
import type { Log } from "./log";
import type { LostTime } from "./lostTime";
import type { Shift } from "./shift";
import type { Movers } from "./movers";
import type { MotelLife } from "./motelLife";
import type { MotelCase } from "./motelCase";
import type { NameRuns, Records } from "./records";
import type { Fuses } from "./fuses";
import type { ShopBell } from "./shopBell";
import type { Pumps } from "./pumps";
import type { GarageCar } from "./garageCar";
import type { Drain } from "./garageFinds";
import type { Welfare } from "./welfare";
import type { UnitDoor } from "./unitDoors";
import type { Notebook } from "./notebook";
import type { Openable, Piano, Tap } from "./openables";
import type { Past } from "./past";
import type { Person } from "./person";
import type { Pictures } from "./pictures";
import type { Player } from "./player";
import type { Floor } from "./samples";
import type { FrontDoor, Item, LightSwitch, Radio } from "./props";
import type { Reading } from "./reading";
import type { Recorder } from "./recorder";
import type { Seep } from "./seep";
import type { Statement } from "./statement";
import type { Telephone } from "./telephone";
import type { RoomPhone } from "./roomPhones";
import type { Testimony } from "./testimony";
import type { Fog } from "./fog";
import type { Walkie } from "./walkie";
import type { Weather } from "./weather";
import { isMotel, isRoadside, isStation } from "./site";
import { POOL, walkwayRoof } from "./motelSpots";
import { SHOP } from "./stationSpots";
import type { Tracks } from "./tracks";
import type { HouseWindow } from "./window";

/** How well something has to carry to be noticed in silence, and how much more per unit of din. */
const NOTICEABLE = 0.2;
const DROWNED_OUT = 0.5;
/** Seconds for the player's own noise to stop covering other sounds. */
const DIN_FADES = 1.2;
/** And for a loud sound to, once it has ended. */
const LOUD_FADES = 0.4;
const RADIO_DIN = 0.5;
const DRAFT_DIN = 0.5;
const WATER_DIN = 0.35;
/**
 * How much more than other sounds a thin one loses to whatever takes its top off (`SoundPath.dull`), past an open doorway or two.
 * Through a shut door a thin sound loses no more than anything else (2026-12-10): it gets by the gaps round it and under it.
 * Measured by octave (`scripts/levels.mjs`), a door took 1 to 3 dB off a telephone or a tap on glass, and a wall 16 to 25.
 */
const THIN_LOSS = 2.5;
const THIN_FROM = 0.65;
const HEART_DIN = 0.3;
/** Sounds this near each other, in metres, are the same one. */
const SAME_PLACE = 0.3;

/** Boards in front of the front door. */
const PORCH = { halfWidth: 1.3, from: -2 };
/** How each room answers a sound. */
const SPACES: Record<RoomName, Space> = {
  hallway: "hall",
  "back hall": "hall",
  passage: "hall",
  study: "soft",
  "living room": "soft",
  bedroom: "soft",
  kitchen: "hard",
  "utility room": "hard",
  bathroom: "tiled",
  "dining room": "soft",
  "spare room": "soft",
  "sewing room": "soft",
  reception: "hall",
  office: "soft",
  corridor: "hall",
  lounge: "soft",
  washroom: "tiled",
  laundry: "hard",
  "room 1": "soft",
  "room 2": "soft",
  "room 3": "soft",
  "room 4": "soft",
  "room 5": "soft",
  "end room": "soft",
  shop: "hard",
  workshop: "hard",
  "back corridor": "hall",
  restroom: "tiled",
  stockroom: "hard",
  "cold room": "tiled",
  "parts room": "hard",
};

/** Something the player can use with E. */
export interface Interactable {
  readonly mesh: AbstractMesh;
  label(): string;
  interact(): void;
  /** Playing together, a guest using it has the host's game use it (`mirror.ts`), as a door is. */
  readonly shared?: boolean;
}

/** Everything the player and the ghost share. */
export class World {
  player!: Player;
  heart!: Heart;
  hold!: Hold;
  /** What it has of them: their voice, their heart, their ways (`taken.ts`). */
  taken!: Taken;
  habits!: Habits;
  claim!: Claim;
  doors: Door[] = [];
  windows: HouseWindow[] = [];
  fog!: Fog;
  switches: LightSwitch[] = [];
  items: Item[] = [];
  hides: HideSpot[] = [];
  /** The covers somebody could be under (`child.ts`). */
  sheets: Sheet[] = [];
  /** The motel's unit doors, with what's on them (`unitDoors.ts`), and what goes on there by itself (`motelLife.ts`). */
  unitDoors: UnitDoor[] = [];
  motel: MotelLife | null = null;
  /** The rooms called clear and the names run (`motelCase.ts`). Only in the motel. */
  motelCase: MotelCase | null = null;
  /** The names on the house's notices, run on the car's terminal (`records.ts`). Only in the house. */
  records: Records | null = null;
  /** The fuse board (`fuses.ts`). */
  fuses: Fuses | null = null;
  /** The bell over the garage's workshop door (`shopBell.ts`): null anywhere else. */
  shopBell: ShopBell | null = null;
  /** The garage's pumps (`pumps.ts`) and the car on its ramp (`garageCar.ts`): null anywhere else. */
  pumps: Pumps | null = null;
  garageCar: GarageCar | null = null;
  /** The drain in the garage's pit (`garageFinds.ts`). */
  drain: Drain | null = null;
  /** Names to run, wherever this is. */
  get names(): NameRuns | null {
    return this.motelCase ?? this.records;
  }
  /** Who the welfare check is on (`welfare.ts`). Only in the house, and not on a first visit. */
  welfare: Welfare | null = null;
  openables: Openable[] = [];
  taps: Tap[] = [];
  piano!: Piano;
  radio!: Radio;
  frontDoor!: FrontDoor;
  past!: Past;
  /** Who it was, and so how it does things (`person.ts`). */
  person!: Person;
  finds!: Finds;
  lesson!: Lesson;
  lost!: LostTime;
  shift!: Shift;
  reading!: Reading;
  telephone!: Telephone;
  /** The telephones in the motel's units (`roomPhones.ts`). None in the house. */
  roomPhones: RoomPhone[] = [];
  keepsakes!: Keepsakes;
  recorder!: Recorder;
  camera!: FlashCamera;
  calling!: Calling;
  leading!: Leading;
  /** Somebody alive in the house, if there's anybody. */
  child: Child | null = null;
  /** Player setting: how ready the house is for them. 1 is as designed. */
  wakefulness = 1;
  seep!: Seep;
  statement!: Statement;
  testimony!: Testimony;
  log!: Log;
  walkie!: Walkie;
  weather!: Weather;
  tracks!: Tracks;
  movers!: Movers;
  car!: Car;
  pictures!: Pictures;
  guises!: Guises;
  /** Player setting: scales how likely the ghost is to be seen (appear, watch, peek, cross, shadow). 1 is as designed, 0 never. Above 1 it's also ready again that much sooner. */
  visibility = 1;
  /** Testing only: it never gets to them, whether by finding them or lying in wait. */
  noAttacks = false;
  /** For testing: nothing is being drawn (`scripts/pacing.mjs`), so what's only for the eye needn't be worked out. */
  isUndrawn = false;
  /** Playing together, the ghost calling one officer in the other's voice (`channel.ts`), for `ghostActions.ts`. */
  asOther: { score(): number; run(): boolean } | null = null;
  /** A guest's own set (`guestRadio.ts`): in their game, what they hold and talk into in place of the walkie. */
  handheld: { readonly isTalking: boolean; readonly isInHand: boolean; readonly interference: number } | null = null;
  /** Until when this player can tell dispatch a call in their voice wasn't them, playing together. */
  deniableUntil = 0;

  /** Noise the player causes, loudness 0..1. The ghost listens to this. */
  readonly onNoise = new Observable<{ at: Vector3; loudness: number; by?: Player }>();
  /**
   * Officers in the house, playing together (`pursuit.ts`): what the house makes of what they do is shared out among them, so
   * that two don't bring it on twice as fast as one (2026-12-01: the last stage came in five minutes).
   */
  company = 1;
  /** Whoever's the player just now: their number on the radio. Only the host's (12) has a set the ghost can use (`pursuit.ts`). */
  sign = "12";
  /** When whoever's the player last noted anything: their own notebook, or what `pursuit.ts` sent a guest. */
  lastNoted: () => number | null = () => this.notebook.noticed.at(-1)?.time ?? null;
  /** How many things whoever's the player just now has noted: their own notebook, or what `pursuit.ts` sent a guest. */
  notedCount: () => number = () => this.notebook.noticed.length;
  /** Whoever's the player just now is the host, with the notebook on this machine (`pursuit.ts` says otherwise for a guest). */
  isHostsTurn = true;
  /** The officers in the house besides whoever's the player just now, and their numbers on the radio (`pursuit.ts`). */
  others: () => { player: Player; sign: string }[] = () => [];
  /**
   * Something of the host's own (their call to dispatch, their calling out) has set the ghost on them: it's the host it's after
   * now, or what began for them is carried on against whichever guest it was after (`pursuit.ts`).
   */
  forHost: () => void = () => {};
  /** The ghost is after the host, not a guest (`pursuit.ts`): what the host alone does loses it only then. */
  isAfterHost: () => boolean = () => true;
  /** Every officer in the visit, the host first, indoors or out (`pursuit.ts`). */
  officers: () => Player[] = () => [this.player];
  /** The player opened a door that was shut. */
  readonly onOpened = new Observable<Door>();
  /** Somebody tried a door that's held shut against them. */
  readonly onRattled = new Observable<Door>();
  /** Something they threw has broken. */
  readonly onBroken = new Observable<Item>();
  /** The ghost spoke as dispatch, and they did as it said. */
  readonly onFooled = new Observable<void>();
  /** The player's own last noise, as it reached them. Another officer's, while the ghost is after them (`pursuit.ts`). */
  lastNoise = { loudness: 0, time: 0 };
  /** Loud sounds lately, whoever made them. */
  private loud: { at: Vector3; loudness: number; began: number; until: number }[] = [];

  readonly rooms: Room[];
  private solids: AbstractMesh[] | null = null;
  /** What's covering other sounds at the moment, and where it comes from. */
  private cover: { time: number; sounds: { at: Vector3; level: number }[] } = { time: -1, sounds: [] };

  constructor(
    readonly scene: Scene,
    readonly clock: Clock,
    readonly audio: GameAudio,
    readonly house: House,
    readonly notebook: Notebook,
  ) {
    this.rooms = Object.values(house.rooms);
    const forget = () => void (this.solids = null);
    scene.onNewMeshAddedObservable.add(forget);
    scene.onMeshRemovedObservable.add(forget);
    const acoustics = new Acoustics(this);
    audio.onLoud = (at, loudness, seconds) => {
      const now = clock.time;
      const sound = { at: at.clone(), loudness, began: now, until: now + seconds };
      this.loud.push(sound);
      return () => void (sound.until = Math.min(sound.until, clock.time));
    };
    audio.floorAt = (at) => this.floorAt(at);
    audio.spaceAt = (at) => (this.isIndoors(at) ? SPACES[this.roomAt(at).name] : null);
    // The radio is built before the player.
    audio.tracePath = (at, ear) => (this.player ? acoustics.pathFrom(at, ear) : { from: at, distance: 1, loss: 0, dull: 0 });
  }

  /** Everything that could be in the way of a look or a sound, if not just now: doors let go of people they swing into. */
  get solid() {
    const { scene, doors, frontDoor } = this;
    return (this.solids ??= scene.meshes.filter((m) => (m.checkCollisions && m.name !== BARRIER) || m.name === "window" || m === frontDoor?.mesh || doors.some((d) => d.mesh === m)));
  }

  get interactables(): Interactable[] {
    const windows = this.windows.flatMap((w) => [w, w.curtain]);
    return [...this.doors, ...windows, ...this.switches, ...this.items, ...this.openables, ...this.taps, this.piano, ...this.hides, this.radio, this.frontDoor];
  }

  /** The room called this, if this place has one: in the motel a room's name isn't its part (`Rooms`). */
  roomNamed(name: RoomName) {
    return this.rooms.find((r) => r.name === name);
  }

  /** The room a motel unit's door says it is: its partner's, while their plates are swapped (`UnitDoor.renumber`). */
  saysOnDoor(room: Room) {
    const unit = this.unitDoors.find((u) => u.unit === room);
    return unit?.isRenumbered && unit.partner ? unit.partner.unit : room;
  }

  roomAt(p: Vector3) {
    return this.rooms.find((r) => r.contains(p)) ?? this.house.rooms.hallway;
  }

  /** Outside the motel: boards along the walkway, tarmac across the lot (`motelOutside.ts`), weeds past it. */
  private lotAt(p: Vector3): Floor {
    // The garage's: the step at the shop, and the forecourt's concrete out to the road (`stationOutside.ts`).
    if (isStation) return p.x > SHOP.minX - 0.1 && p.x < SHOP.maxX + 0.1 && p.z > -0.9 ? "porch" : p.x > -11.6 && p.x < 19 && p.z > -9 ? "concrete" : "grass";
    const west = Math.min(...this.rooms.map((r) => r.minX));
    const [minX, maxX, minZ] = walkwayRoof(west);
    if (p.x > minX && p.x < maxX && p.z > minZ) return "porch";
    const d = POOL.deck;
    if (p.x > POOL.minX - d && p.x < POOL.maxX + d && p.z > POOL.minZ - d && p.z < POOL.maxZ + d) return "concrete";
    return p.x > west - 4 && p.x < 11 && p.z > -9 && p.z < 0 ? "concrete" : "grass";
  }

  private floorAt(p: Vector3): Floor {
    if (!this.isIndoors(p)) return isRoadside ? this.lotAt(p) : Math.abs(p.x) < PORCH.halfWidth && p.z > PORCH.from ? "porch" : "grass";
    const { floor } = DECOR[this.roomAt(p).name];
    return floor === "dark planks" ? "planks" : floor;
  }

  isIndoors(p: Vector3) {
    return this.rooms.some((r) => r.contains(p));
  }

  /**
   * The player would notice something this loud here, over whatever else they're hearing. 1 is ordinary. Hidden, or with an ear
   * to something, it's through that (2026-12-10): in the wardrobe a whisper or a tap on glass is all but gone, as it sounds.
   * Whoever's the player just now: while it's after another officer, it's their hiding place, not this game's.
   */
  canHear(at: Vector3, loudness: number, thin: boolean) {
    const { hiding } = this.player;
    // The stethoscope is only ever the host's own (`Stethoscope.use`), so its ear is only for the host's turn.
    const { share, dull } = shutOutBy(hiding ? feltAs(hiding.spot.kind) : this.isHostsTurn && this.audio.shutBy === "ear" ? "ear" : null);
    const through = share * (thin ? Math.exp(-THIN_LOSS * dull) : 1);
    return loudness * through * this.carries(at, thin) > NOTICEABLE + DROWNED_OUT * this.dinExcept(at);
  }

  /** How much everything else covers a sound: 0.5 is running, or a radio next to the player. */
  get din() {
    return this.dinExcept(null);
  }

  /** Leaving out whatever comes from this very place, since a sound doesn't cover itself. */
  private dinExcept(at: Vector3 | null) {
    const now = this.clock.time;
    if (this.cover.time !== now) this.cover = { time: now, sounds: this.covering(now) };
    let most = Math.max(this.ownNoise, this.weather.din, HEART_DIN * this.heart.intensity);
    for (const s of this.cover.sounds) if (!at || Vector3.DistanceSquared(s.at, at) > SAME_PLACE ** 2) most = Math.max(most, s.level);
    return most;
  }

  private covering(now: number) {
    this.loud = this.loud.filter((s) => now < s.until + 5 * LOUD_FADES);
    // Not what began just now, which may be the very sound in question.
    const sounds = this.loud
      .filter((s) => s.began < now)
      .map((s) => ({ at: s.at, level: s.loudness * this.carries(s.at) * Math.exp(-Math.max(0, now - s.until) / LOUD_FADES) }));
    for (const w of this.windows) if (w.isOpen) sounds.push({ at: w.center, level: DRAFT_DIN * this.carries(w.center) });
    for (const t of this.taps) if (t.isRunning) sounds.push({ at: t.at, level: WATER_DIN * this.carries(t.at) });
    if (this.radio.on) sounds.push({ at: this.radio.mesh.position, level: RADIO_DIN * this.carries(this.radio.mesh.position, true) });
    return sounds;
  }

  private get ownNoise() {
    const { loudness, time } = this.lastNoise;
    return loudness * Math.exp(-(this.clock.time - time) / DIN_FADES);
  }

  /** 0..1, how well a sound made here reaches the player. Thin ones hardly get through a wall or a shut door. */
  carries(at: Vector3, thin = false) {
    const { distance, loss, dull } = this.audio.tracePath(at);
    const muffled = thin ? THIN_LOSS * Math.max(0, dull - THIN_FROM) : 0;
    return Math.exp(-0.45 * loss - muffled) * Math.min(1, 2 / distance);
  }

  /** The player has used a room's switch since then, so it's as they want it. */
  hasSwitched(room: Room, since: number) {
    const lamp = this.switches.find((s) => s.room === room);
    return lamp !== undefined && this.player.hasUsed(lamp, since);
  }

  /** Returns how loud it was where the player is. */
  makeNoise(at: Vector3, loudness: number, by: Player = this.player) {
    const here = loudness * this.carries(at);
    if (here > this.ownNoise) this.lastNoise = { loudness: here, time: this.clock.time };
    this.onNoise.notifyObservers({ at: at.clone(), loudness, by });
    return here;
  }
}
