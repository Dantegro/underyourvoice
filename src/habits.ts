import { Vector3 } from "./babylon";
import type { Door } from "./door";
import type { Ghost } from "./ghost";
import type { HideSpot } from "./hide";
import { PASSAGES, type Room } from "./house";
import type { Item } from "./props";
import type { Curtain, HouseWindow } from "./window";
import type { Interactable, World } from "./world";
import { isItsOwn } from "./past";

/** Somewhere the player stood a while, and which way they faced. */
export interface Spot {
  room: Room;
  at: Vector3;
  heading: number;
  seconds: number;
  /** The ghost has stood there since. */
  taken: boolean;
}

/** How near it has to be to notice what they do, in metres. */
const NOTICES = 10;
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
  private since = 0;
  private counted = false;
  private spot: Spot | null = null;
  private curtains: Kept<Curtain> = { open: new Map(), shut: 0 };
  private windows: Kept<HouseWindow> = { open: new Map(), shut: 0 };
  private throws = 0;
  /** How they take being seen: ignored it comes bolder, up to 1, and stared down it keeps off, down to -1. */
  emboldened = 0;
  /** The last time they threw the ball, noticed or not, for it to answer. */
  thrownBall: { item: Item; time: number } | null = null;
  /** The last thing they threw that it noticed. */
  lastThrow: { item: Item; time: number } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  update(dt: number) {
    const { player, clock, doors, heart } = this.world;
    if (!this.world.isIndoors(player.position)) {
      this.room = null;
      return;
    }
    const { room } = player;
    if (room !== this.room) {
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
    if (heart.isStill && this.isNoticed) this.stand(room, dt);
    else this.spot = null;
  }

  /** The player has just used something. */
  used(thing: Interactable) {
    const { doors, switches, windows } = this.world;
    const door = doors.find((d) => d === thing);
    // Trying the handle of one that's held shut changes nothing.
    if (door && !door.isHeld) this.leftAs.set(door, { open: door.isOpen, time: this.world.clock.time });
    const lamp = switches.find((s) => s === thing);
    if (lamp?.room.lit && this.isNoticed) this.lit.set(lamp.room, (this.lit.get(lamp.room) ?? 0) + 1);
    const window = windows.find((w) => w === thing);
    if (window) this.leave(this.windows, window);
    const curtain = windows.find((w) => w.curtain === thing)?.curtain;
    if (curtain) this.leave(this.curtains, curtain);
  }

  /** The player has just thrown something, and not only put it down. */
  threw(item: Item) {
    if (item.mesh.name === "ball" && this.world.isIndoors(this.world.player.position)) {
      this.thrownBall = { item, time: this.world.clock.time };
      if (isItsOwn(this.world.past, "ball")) this.world.hold.add("handled", 3);
    }
    if (!this.isNoticed || !this.world.isIndoors(this.world.player.position)) return;
    this.throws++;
    this.lastThrow = { item, time: this.world.clock.time };
  }

  /** They've hidden there. */
  hid(spot: HideSpot) {
    if (this.isNoticed) spot.known++;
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
      lamps.length > 0 && `lights the ${lamps.join(", ")}`,
      this.haunt && `keeps to the ${this.haunt.name}`,
      this.drawsCurtains && "draws curtains",
      this.shutsWindows && "shuts windows",
      this.throwsThings && "throws things",
      hidden.length > 0 && `hides ${hidden.join(", ")}`,
      stood.length > 0 && `stands in the ${[...new Set(stood)].join(", ")}`,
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
      this.spot = this.spots.find(here) ?? { room, at: new Vector3(x, 0, z), heading: 0, seconds: 0, taken: false };
      if (!this.spots.includes(this.spot)) this.spots.push(this.spot);
    }
    this.spot.seconds += dt;
    this.spot.heading = Math.atan2(player.forward.x, player.forward.z);
  }
}
