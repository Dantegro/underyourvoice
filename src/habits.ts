import { Vector3 } from "./babylon";
import type { Door } from "./door";
import type { Ghost } from "./ghost";
import type { HideSpot } from "./hide";
import { PASSAGES, type Room } from "./house";
import type { Item } from "./props";
import type { Curtain, HouseWindow } from "./window";
import type { Interactable, World } from "./world";
import { isItsOwn } from "./past";
import type { Player } from "./player";
import { the } from "./vary";

/** Somewhere the player stood a while, and which way they faced. */
export interface Spot {
  room: Room;
  at: Vector3;
  heading: number;
  seconds: number;
  /** The ghost has stood there since. */
  taken: boolean;
  /** Times they've come back to it to stand again. */
  returns: number;
  /** Times it has moved them off it. Each time, it's quicker to see they've gone back to it. */
  moved: number;
  /** Its `seconds` when it last moved them off. */
  movedAt: number;
  /** Whose it is, playing together. */
  by?: Player;
  /** The middle of the part of the room it is, for one that's an area. */
  middle?: Vector3;
}

/** Part of a room they keep to: `at` is where they last stood still in it, for it to stand in after. */
interface Area extends Spot {
  middle: Vector3;
  /** Seconds they've been in it, for how slowly its middle follows them. */
  weight: number;
}

/** Something they did themselves: shut or opened, lit or put out, threw, hid in. `name` is what it was done to. */
export interface Done {
  what: "door" | "lamp" | "window" | "curtain" | "threw" | "hid";
  name: string;
  /** Open, lit or drawn back, after. */
  on?: boolean;
  room: Room;
  time: number;
}

/** One officer's stays in parts of rooms. Together, each officer's are their own. */
class Keeping {
  areas: Area[] = [];
  area: Area | null = null;
  last: Area | null = null;
  /** Seconds of the stay going on, as `STILL_COUNTS` has them. */
  stay = 0;
  /** Seconds out of it. */
  out = 0;
}

/** How near it has to be to notice what they do, in metres. */
const NOTICES = 10;
/** Near enough, metres, to hear somebody getting in or out of somewhere to hide, wall or no wall. */
const HEARS_HIDING = 3;
/** How near it has to be, metres, for a door shut between them to be shut on it. */
const SHUT_ON_IT = 8;
/** Doors they went through before it's a habit, and the share of those they did the same with. */
const DOORS_SHUT = 3;
const DOORS_LEFT = 4;
const MOSTLY = 0.65;
/** When they've decided what to do about a door they went through: this far away, or after this long. */
const DONE_WITH_DOOR = 2.5;
const DECIDES_WITHIN = 8;
/** Lighting one lamp this often, or this many different ones, is a habit. */
const SAME_LAMP = 2;
const MANY_LAMPS = 3;
/** Seconds in a room that count as a visit, and visits that make it the one they keep going back to. */
const VISIT = 3;
const KEEPS_RETURNING = 3;
/** Seconds of standing that make a spot theirs, and how near to it counts as the same one. */
const STOOD = 8;
const SAME_SPOT = 1;
const DRAWN = 1.5;
/**
 * Keeping to one part of a room, as somewhere that feels safe (2026-12-01): within this many metres of where they've been in it,
 * about four across, whether they stand still or move about, which a single spot missed. A whole room was too much: searching one
 * properly would count. At five across it was the whole of the living room (5.3 by 5 m), so it's one end of it now.
 * Where it is follows them, the slower the longer they've been there, so walking through soon leaves it.
 */
const AREA = 2;
/** Seconds out of it before they've left it, so that a step out and back is the same stay. */
const LEFT_AREA = 4;
/** Standing still in it counts for this much more than moving about: the old 45 s stood still is about the same. */
const STILL_COUNTS = 1.5;
/** A stay of fewer seconds that came to nothing isn't kept: it was only on the way somewhere. */
const KEPT_AREA = 15;
/**
 * Seconds of one stay (as `STILL_COUNTS` has it) once they've come back to a place they kept to before, or in one go.
 * It's the third or so time it stops feeling safe, not the first.
 */
const CAMPS = 45;
const CAMPS_AT_ONCE = 75;
/** Seconds of running, and the share of their moving about, that make them somebody who runs. */
const RUNS_FOR = 15;
const RUNS_SHARE = 0.3;
/** Seconds after something's heard elsewhere that going there counts as going to see, how many times make a habit, and the share. */
const GOES_TO_SEE_WITHIN = 15;
const GOES_TO_SEE = 3;
const GOES_TO_SEE_SHARE = 0.5;
/** Seconds after they get there that it's worth being there. */
const LURED_FOR = 12;
/** Curtains drawn, or windows shut, before it's a habit. */
const KEPT_SHUT = 2;
/** Things thrown before it's a habit. */
const THROWN = 3;

/** How they last left each one they used, and how often they've shut one. */
interface Kept<T> {
  open: Map<T, boolean>;
  shut: number;
}

/** What the player does the same way each time, as far as the ghost was near enough to notice. Nothing else counts. */
export class Habits {
  private shut = 0;
  private left = 0;
  private lit = new Map<Room, number>();
  private visits = new Map<Room, number>();
  private spots: Spot[] = [];
  /** How they last left each door themselves. */
  private leftAs = new Map<Door, { open: boolean; time: number }>();
  private passed: { door: Door; time: number } | null = null;
  private room: Room | null = null;
  /** In the dark or hidden, last frame, with the flashlight and room it was. */
  private wasGone = false;
  private wasLightOn = true;
  private wasIn: Room | null = null;
  private since = 0;
  private counted = false;
  private spot: Spot | null = null;
  private lastSpot: Spot | null = null;
  private keeping = new Map<Player, Keeping>();
  private curtains: Kept<Curtain> = { open: new Map(), shut: 0 };
  private running = 0;
  private moving = 0;
  /** Where it was heard from lately, and how often they went to see. */
  private heard: { room: Room; time: number }[] = [];
  private wentToSee = 0;
  private couldHaveGone = 0;
  /** They've just come to where it was heard, and until when it's worth being there. */
  luredTo: { room: Room; until: number } | null = null;
  private windows: Kept<HouseWindow> = { open: new Map(), shut: 0 };
  private throws = 0;
  /** How they take being seen: ignored it comes bolder, up to 1, and stared down it keeps off, down to -1. */
  emboldened = 0;
  /** The last time they threw the ball, noticed or not, for it to answer. */
  thrownBall: { item: Item; time: number } | null = null;
  /** The last time they rang the hand bell, for it to answer (`toll`). */
  rungBell: { item: Item; time: number; answered: boolean } | null = null;
  /** The last thing they threw that it noticed. */
  lastThrow: { item: Item; time: number } | null = null;
  /** The last thing they did themselves, for it to say back to them (`answers.ts`). */
  lastDone: Done | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** Only while it's after the host: these are the host's doing, and a guest's search isn't brought on by them. */
  private lostThem() {
    if (this.world.isAfterHost()) this.ghost.rhythm.lostThem();
  }

  update(dt: number) {
    const { player, clock, doors, heart } = this.world;
    this.keepTo(player, heart.isStill, dt);
    // Gone dark, or into hiding: it loses them, and a search that was coming comes of it (`Rhythm.lostThem`).
    // Their own doing: hiding, their switch, or walking into the dark. Not the flashlight failing, going under, or the ghost putting
    // their lamp out (their own lamp switch is in `used`).
    const isGone = Boolean(player.hiding) || (!player.flashlightOn && !player.room.lit);
    const isTheirs = (Boolean(player.hiding) && !this.wasGone) || player.flashlightOn !== this.wasLightOn || player.room !== this.wasIn;
    if (isGone && !this.wasGone && isTheirs && !player.isOut && !this.world.lost.isOn && this.world.isIndoors(player.position)) this.lostThem();
    this.wasGone = isGone;
    this.wasLightOn = player.flashlightOn;
    this.wasIn = player.room;
    if (!this.world.isIndoors(player.position)) {
      this.room = null;
      return;
    }
    const { room } = player;
    if (this.isNoticed && player.pace.length() > 0.5) {
      this.moving += dt;
      if (heart.isRunning) this.running += dt;
    }
    if (room !== this.room) {
      // Going to see what that was.
      const went = this.heard.find((h) => h.room === room && clock.time - h.time < GOES_TO_SEE_WITHIN);
      if (went) {
        this.wentToSee++;
        this.heard = this.heard.filter((h) => h !== went);
        this.luredTo = { room, until: clock.time + LURED_FOR };
      }
      const before = this.room;
      const door = doors.find((d) => before && d.rooms.includes(before) && d.rooms.includes(room));
      if (door) {
        this.judge(true);
        this.passed = { door, time: clock.time };
      }
      this.room = room;
      this.since = clock.time;
      this.counted = false;
    }
    this.judge(false);
    if (!this.counted && this.isNoticed && clock.time - this.since > VISIT) {
      this.counted = true;
      this.visits.set(room, (this.visits.get(room) ?? 0) + 1);
    }
    // Keeping still in a hiding place isn't standing about: hiding is learned once they've left it.
    if (heart.isStill && this.isNoticed && !player.hiding) this.stand(room, dt);
    else {
      this.forgetPassing();
      this.spot = null;
    }
  }

  /** A moment's pause on the way somewhere isn't a place they stand, and would only pile up. */
  private forgetPassing() {
    const { spot } = this;
    if (!spot || spot.seconds >= 1 || spot.returns > 0 || spot.taken) return;
    this.spots.splice(this.spots.indexOf(spot), 1);
    if (this.lastSpot === spot) this.lastSpot = null;
  }

  /** The player has just used something. */
  used(thing: Interactable) {
    const { doors, switches, windows } = this.world;
    const door = doors.find((d) => d === thing);
    // Trying the handle of one that's held shut changes nothing.
    if (door && !door.isHeld) this.leftAs.set(door, { open: door.isOpen, time: this.world.clock.time });
    // A door shut between them and it, with it near: it's lost them.
    if (door && !door.isHeld && !door.wasOpening && !this.ghost.playerInRoom && this.ghost.playerDistance < SHUT_ON_IT) this.lostThem();
    this.lastDone = this.doneWith(thing);
    const lamp = switches.find((s) => s === thing);
    // Their own lamp out over them, their flashlight off: gone dark.
    const { player } = this.world;
    if (lamp && !lamp.room.lit && lamp.room === player.room && !player.flashlightOn && !player.hiding) this.lostThem();
    if (lamp?.room.lit && this.isNoticed) {
      this.lit.set(lamp.room, (this.lit.get(lamp.room) ?? 0) + 1);
      // The same one again is a way of theirs.
      if ((this.lit.get(lamp.room) ?? 0) > 1) this.world.taken.learned("lit");
    }
    const window = windows.find((w) => w === thing);
    if (window) this.leave(this.windows, window);
    const curtain = windows.find((w) => w.curtain === thing)?.curtain;
    if (curtain) this.leave(this.curtains, curtain);
  }

  private doneWith(thing: Interactable): Done | null {
    const { doors, switches, windows, player, clock } = this.world;
    const at = { room: player.room, time: clock.time };
    const door = doors.find((d) => d === thing);
    if (door) return door.isHeld ? this.lastDone : { what: "door", name: door.spec.name, on: door.wasOpening, ...at };
    const lamp = switches.find((s) => s === thing);
    if (lamp) return { what: "lamp", name: lamp.room.name, on: lamp.room.lit, ...at };
    const window = windows.find((w) => w === thing);
    if (window) return { what: "window", name: window.spec.room.name, on: window.isOpen, ...at };
    const curtain = windows.find((w) => w.curtain === thing);
    if (curtain) return { what: "curtain", name: curtain.spec.room.name, on: curtain.curtain.isOpen, ...at };
    return this.lastDone;
  }

  /** The player has just thrown something, and not only put it down. */
  threw(item: Item) {
    if (item.mesh.name === "ball" && this.world.isIndoors(this.world.player.position)) {
      this.thrownBall = { item, time: this.world.clock.time };
      if (isItsOwn(this.world.past, "ball")) this.world.hold.add("handled", 3);
    }
    if (this.world.isIndoors(this.world.player.position)) this.lastDone = { what: "threw", name: item.mesh.name, room: this.world.player.room, time: this.world.clock.time };
    if (!this.isNoticed || !this.world.isIndoors(this.world.player.position)) return;
    this.throws++;
    this.lastThrow = { item, time: this.world.clock.time };
    if (this.throws > 1) this.world.taken.learned("threw");
  }

  /**
   * They're out of there again. It learns the place only if it made them out: saw or heard them get in or out, or came to suspect
   * them while they were in (`Hidden.noticed`). Learning it from wherever it was, or twice from one long wait, was the game knowing,
   * not the ghost, and one good hide spoilt the place for good (2026-12-08). Once per time, so it lies in wait only after two.
   */
  hid(spot: HideSpot, noticed: boolean) {
    this.lastDone = { what: "hid", name: spot.kind, room: this.world.player.room, time: this.world.clock.time };
    if (!noticed) return;
    spot.known++;
    this.world.taken.learned("hid");
  }

  /** Whether it would make out the player getting in or out of `spot` just now, from `from`: in sight of them, or near enough to hear. */
  notices(spot: HideSpot, from: Vector3) {
    const { ghost } = this;
    if (ghost.isAtRest) return false;
    if (Vector3.Distance(ghost.position, spot.eye) < HEARS_HIDING) return true;
    return Vector3.Distance(ghost.position, from) < NOTICES && this.world.player.hasLineOfSight(ghost.head, from);
  }

  get drawsCurtains() {
    return this.keepsShut(this.curtains);
  }

  get shutsWindows() {
    return this.keepsShut(this.windows);
  }

  /** They drew it themselves, and it's still drawn. */
  hasDrawn(curtain: Curtain) {
    return this.curtains.open.get(curtain) === false && !curtain.isOpen && !curtain.isMoving;
  }

  get throwsThings() {
    return this.throws >= THROWN;
  }

  get shutsDoors() {
    return this.shut >= DOORS_SHUT && this.shut / (this.shut + this.left) >= MOSTLY;
  }

  get leavesDoors() {
    return this.left >= DOORS_LEFT && this.left / (this.shut + this.left) >= MOSTLY;
  }

  /** It's just as they left it, and as they always leave them. */
  isAsTheyLeaveIt(door: Door) {
    const own = this.leftAs.get(door);
    if (!own || door.isMoving || door.isOpen !== own.open) return false;
    return own.open ? this.leavesDoors : this.shutsDoors;
  }

  /** They shut it themselves, and nothing they've done since has opened it. */
  leftShut(door: Door) {
    return this.leftAs.get(door)?.open === false && !door.isOpen && !door.isMoving;
  }

  /** They'd go for its switch. */
  alwaysLights(room: Room) {
    const times = this.lit.get(room) ?? 0;
    return times >= SAME_LAMP || (times > 0 && this.lit.size >= MANY_LAMPS);
  }

  /** Where they're keeping to just now, if it's somewhere they keep to. Whoever's the player: together, the one it's after. */
  get camp() {
    const keeping = this.keeping.get(this.world.player);
    const area = keeping?.area;
    if (!keeping || !area || area.taken || keeping.out > 0) return null;
    // Somewhere it has moved them off before is somewhere it's watching.
    // Counted from when it last moved them off, or the whole stay would still count.
    const sooner = 1 + area.moved;
    const stood = Math.min(keeping.stay, area.seconds - area.movedAt);
    return (area.returns > 0 && stood >= CAMPS / sooner) || stood >= CAMPS_AT_ONCE / sooner ? area : null;
  }

  /**
   * Each frame for each officer in the house: the part of a room they're keeping to. The host's from `update`, a guest's from
   * `pursuit.ts`, so it's known whoever it's after.
   */
  keepTo(player: Player, still: boolean, dt: number) {
    let keeping = this.keeping.get(player);
    if (!keeping) this.keeping.set(player, (keeping = new Keeping()));
    // Hiding is learned once they've left it (`hid`), outside isn't anywhere, and the reading is where they have to be.
    if (!this.world.isIndoors(player.position) || player.hiding || player.isOut || this.world.reading.isOn) return this.leaveArea(keeping);
    const { room } = player;
    const { x, z } = player.position;
    // Somewhere it has stood in since starts again: a stretch of room that's never a camp again is too big a gift.
    const within = (a: Area) => a.room === room && !a.taken && Math.hypot(a.middle.x - x, a.middle.z - z) < AREA;
    if (keeping.area && !within(keeping.area)) {
      keeping.out += dt;
      if (keeping.out < LEFT_AREA) return;
      this.leaveArea(keeping);
    }
    keeping.out = 0;
    if (!keeping.area) {
      const again = keeping.areas.find(within);
      // Back after being somewhere else.
      if (again && again !== keeping.last) again.returns++;
      keeping.area = again ?? { room, at: new Vector3(x, 0, z), middle: new Vector3(x, 0, z), weight: 0, heading: Math.atan2(player.forward.x, player.forward.z), seconds: 0, taken: false, returns: 0, moved: 0, movedAt: 0, by: player };
      if (!again) keeping.areas.push(keeping.area);
      keeping.last = keeping.area;
    }
    const area = keeping.area;
    area.weight += dt;
    const follows = dt / area.weight;
    area.middle.x += (x - area.middle.x) * follows;
    area.middle.z += (z - area.middle.z) * follows;
    if (still) {
      area.at.set(x, 0, z);
      area.heading = Math.atan2(player.forward.x, player.forward.z);
    }
    if (Math.hypot(player.position.x - this.ghost.position.x, player.position.z - this.ghost.position.z) >= NOTICES) return;
    const counts = still ? STILL_COUNTS * dt : dt;
    area.seconds += counts;
    keeping.stay += counts;
  }

  private leaveArea(keeping: Keeping) {
    const { area } = keeping;
    keeping.area = null;
    keeping.stay = keeping.out = 0;
    if (!area || area.seconds >= KEPT_AREA || area.returns > 0 || area.moved > 0 || area.taken) return;
    keeping.areas.splice(keeping.areas.indexOf(area), 1);
    if (keeping.last === area) keeping.last = null;
  }

  /** They run about the house. */
  get runs() {
    return this.running >= RUNS_FOR && this.running / Math.max(1, this.moving) >= RUNS_SHARE;
  }

  /** They go to see what every sound was. */
  get investigates() {
    return this.wentToSee >= GOES_TO_SEE && this.wentToSee / Math.max(1, this.couldHaveGone) >= GOES_TO_SEE_SHARE;
  }

  /** Something of its was heard from another room. */
  heardFrom(room: Room) {
    const { player, clock } = this.world;
    if (!this.isNoticed || room === player.room) return;
    this.couldHaveGone++;
    this.heard = [...this.heard.filter((h) => clock.time - h.time < GOES_TO_SEE_WITHIN && h.room !== room), { room, time: clock.time }];
  }

  /** The room they keep going back to, if there's one. */
  get haunt() {
    const often = [...this.visits].filter(([r, n]) => n >= KEEPS_RETURNING && !PASSAGES.includes(r.name)).sort((a, b) => b[1] - a[1]);
    return often.length > 0 && often[0][1] > (often[1]?.[1] ?? 0) ? often[0][0] : null;
  }

  /** Where in a room they've stood longest that it hasn't been. */
  spotIn(room: Room) {
    return this.spots.filter((s) => s.room === room && !s.taken && s.seconds >= STOOD).sort((a, b) => b.seconds - a.seconds)[0] ?? null;
  }

  /** How much likelier the ghost is to go there. */
  draw(room: Room) {
    if (this.world.hold.stage === 0 || room === this.world.player.room) return 1;
    return (room === this.haunt ? DRAWN : 1) * (this.spotIn(room) ? DRAWN : 1);
  }

  /** For the menu and the debug overlay. */
  get summary() {
    const doors = this.shutsDoors ? "shuts doors" : this.leavesDoors ? "leaves doors" : null;
    const lamps = this.world.rooms.filter((r) => this.alwaysLights(r)).map((r) => r.name);
    const stood = this.spots.filter((s) => s.seconds >= STOOD).map((s) => s.room.name);
    const hidden = this.world.hides.filter((h) => h.known > 0).map((h) => `${h.place.where} (${h.known})`);
    return [
      doors ?? `doors ${this.shut} shut, ${this.left} left`,
      lamps.length > 0 && `lights ${lamps.map(the).join(", ")}`,
      this.haunt && `keeps to ${the(this.haunt.name)}`,
      this.drawsCurtains && "draws curtains",
      this.shutsWindows && "shuts windows",
      this.throwsThings && "throws things",
      this.camp && `camps in ${the(this.camp.room.name)}`,
      this.runs && "runs",
      this.investigates && "goes to see",
      hidden.length > 0 && `hides ${hidden.join(", ")}`,
      stood.length > 0 && `stands in ${[...new Set(stood)].map(the).join(", ")}`,
    ]
      .filter(Boolean)
      .join("; ");
  }

  private get isNoticed() {
    return this.ghost.playerDistance < NOTICES;
  }

  /** Opening one and then shutting it again counts as shut: they may only have wanted what's behind it. */
  private leave<T extends { isOpen: boolean }>(kept: Kept<T>, thing: T) {
    if (!this.isNoticed) {
      kept.open.delete(thing);
      return;
    }
    kept.open.set(thing, thing.isOpen);
    if (!thing.isOpen) kept.shut++;
  }

  private keepsShut({ open, shut }: Kept<unknown>) {
    const left = [...open.values()];
    return shut >= KEPT_SHUT && left.filter((isOpen) => !isOpen).length >= MOSTLY * left.length;
  }

  /** Did they shut the last door they went through, or leave it? What the ghost does with it counts for nothing. */
  private judge(now: boolean) {
    if (!this.passed) return;
    const { door, time } = this.passed;
    const { player, clock } = this.world;
    const away = Math.hypot(player.position.x - door.center.x, player.position.z - door.center.z) > DONE_WITH_DOOR;
    if (!now && !away && clock.time - time < DECIDES_WITHIN) return;
    this.passed = null;
    if (!this.isNoticed) return;
    const own = this.leftAs.get(door);
    const used = own && own.time >= time ? own : null;
    if (used ? used.open : door.isOpen) this.left++;
    else if (used) this.shut++;
    else return;
    // Left open counts as theirs even if somebody else opened it.
    if (!used) this.leftAs.set(door, { open: true, time: clock.time });
  }

  private stand(room: Room, dt: number) {
    const { player } = this.world;
    const { x, z } = player.position;
    const here = (s: Spot) => s.room === room && Math.hypot(s.at.x - x, s.at.z - z) < SAME_SPOT;
    if (!this.spot || !here(this.spot)) {
      this.forgetPassing();
      const again = this.spots.find(here);
      // Back after standing somewhere else.
      if (again && again !== this.lastSpot) again.returns++;
      this.spot = again ?? { room, at: new Vector3(x, 0, z), heading: 0, seconds: 0, taken: false, returns: 0, moved: 0, movedAt: 0 };
      if (!again) this.spots.push(this.spot);
      this.lastSpot = this.spot;
    }
    this.spot.seconds += dt;
    this.spot.heading = Math.atan2(player.forward.x, player.forward.z);
  }
}
