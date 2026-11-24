import { Vector3 } from "./babylon";
import { ALL, CROOKED, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import { vary } from "./vary";
import type { World } from "./world";

/** What it goes by most, when it's looking for them. Only dispatch's file says which. */
export type Sense = "light" | "sound" | "heart";
export const SENSES: Sense[] = ["light", "sound", "heart"];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How much more it makes of what it goes by, and less of the rest. */
const KEEN = 1.7;
const DULL = 0.65;
/** How much likelier it is to go where they are while they're giving themselves away like that, and while they aren't. */
const DRAWN = 1.6;
const LOST = 0.55;

/** How many rooms it looks into, for how many seconds each, and altogether at most. */
const ROOMS = [3, 5];
const LOOKS_FOR = [3.2, 5.2];
const LASTS = 100;
/** Seconds it stops for when it thinks it has something, and how sure it is by then, 0..1. */
const STOPS_FOR = 2;
const SUSPECTS = 0.45;
/** How fast it forgets, per second. */
const FORGETS = 0.12;

/** How far it sees them by a light, and how soon that gives them away, per second: under a lamp, and by flashlight. */
const SEES = 9;
const LAMP = 0.85;
const FLASHLIGHT = 0.55;
/** The beam alone, with them out of its sight. */
const BEAM = 0.2;
/** Walking and running, how far off that's heard, and what's left of it through a wall. */
const WALKING = 0.4;
const RUNNING = 1.6;
const HEARS = 7;
const THROUGH_WALL = 0.4;
/** A full fright, from where it starts to tell, and how far off. */
const POUNDING = 0.75;
const POUNDS_FROM = 0.3;
const FEELS = 5;
/** Near enough to touch, however dark and quiet. */
const TOUCHES = 0.85;
const TOUCHED = 0.55;
/** What a noise they make counts for, and how well it has to hear one to go and see. */
const NOISE = 0.9;
const GOES_TO = 0.12;
/** A noise made this near them is theirs. */
const THEIRS = 1.6;

/** Seconds from finding them to being there. */
const RUSHES = 1.3;
const STEP_GAP = 0.2;
/** How far in front of them its face is, or failing that, and for how long. */
const IN_FRONT = [0.95, 0.65];
const SHOWS_FOR = 0.6;
const NEARER = 0.22;
const REACHES = 1.3;
const GONE_DARK = 0.6;
const FIRM = 0.62;
const CALMS = 0.4;
const LEARNS = 0.14;

/** How much they're giving themselves away just now by what it goes by, as a draw to where they are. */
export function drawToThem({ sense, world }: Ghost) {
  const { player, heart } = world;
  if (sense === "sound") return heart.isRunning ? DRAWN : heart.isStill ? LOST : 1;
  if (sense === "heart") return heart.intensity > POUNDS_FROM ? DRAWN : LOST;
  return player.room.shining > 0 || player.flashlight.intensity > 0 ? DRAWN : LOST;
}

/**
 * It goes from room to room, opening doors, and stops in each to look and listen. Light, moving about and a pounding heart
 * give them away, and something thrown sends it elsewhere. It knows no more than that: it starts with where they were.
 */
export class Search {
  private readonly endsAt: number;
  private roomsLeft = Math.round(between(ROOMS));
  private readonly looked = new Set<Room>();
  private goal: Room;
  /** Until when it stands and listens. 0 while it's walking. */
  private until = 0;
  /** 0..1, how sure it is. */
  private notice = 0;
  /** When it'll be on them. */
  private arrivesAt: number | null = null;
  private wasCloseBy = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.endsAt = world.clock.time + LASTS;
    this.goal = world.player.room;
    this.go(this.goal);
    // It goes quiet outside, and every lamp knows.
    world.audio.hold(true);
    for (const room of world.rooms) if (room.lit) room.flicker.start(0.5);
  }

  /** Seconds until it's in front of them. Null until it has found them. */
  get scareIn() {
    return this.arrivesAt === null ? null : Math.max(0, this.arrivesAt - this.world.clock.time);
  }

  /** It heard something, from 0 to 1 as loud as that was to it. */
  hear(at: Vector3, heard: number) {
    if (this.arrivesAt !== null) return;
    const { player } = this.world;
    if (Vector3.Distance(at, player.position) < THEIRS) this.notice += NOISE * heard * this.keenness("sound");
    if (heard < GOES_TO) return;
    const room = this.world.roomAt(at);
    this.looked.delete(room);
    if (room !== this.goal || this.until > 0) this.go(room);
  }

  /** False once it's over, whether or not it found them. */
  update(dt: number) {
    const { world, ghost } = this;
    const { clock, player } = world;
    const now = clock.time;
    if (!world.isIndoors(player.position)) return this.end();
    if (this.arrivesAt !== null) {
      if (now < this.arrivesAt) return true;
      this.catch();
      return this.end();
    }

    this.notice = Math.max(0, this.notice + (this.exposure() - FORGETS) * dt);
    if (this.notice >= 1) {
      this.find();
      return true;
    }
    if (this.until === 0) {
      this.openDoors();
      if (this.notice > SUSPECTS && ghost.playerDistance < SEES) this.stop(STOPS_FOR);
      else if (!ghost.isMoving) this.stop(between(LOOKS_FOR));
      return true;
    }
    if (ghost.playerInRoom && world.canHear(ghost.head, 1.1, false)) this.wasCloseBy = true;
    if (now < this.until) return true;
    this.noteUnfound();
    const arrived = ghost.room === this.goal;
    if (arrived && (--this.roomsLeft <= 0 || now > this.endsAt)) return this.giveUp();
    this.go(arrived ? this.next() : this.goal);
    return true;
  }

  private go(room: Room) {
    this.goal = room;
    this.until = 0;
    this.ghost.walkTo(room, true);
  }

  /** Stands there, breathing. */
  private stop(seconds: number) {
    const { world, ghost } = this;
    const { audio, clock } = world;
    ghost.halt();
    this.until = clock.time + seconds;
    this.looked.add(ghost.room);
    if (ghost.room.lit) ghost.room.flicker.start(0.6);
    const at = ghost.head;
    for (let s = 0.4; s + 1 < seconds; s += 2.4) {
      clock.after(s, () => this.isStill(at) && audio.breath(at, true));
      clock.after(s + 1.1, () => this.isStill(at) && audio.breath(at, false));
    }
  }

  private isStill(at: Vector3) {
    return this.ghost.search === this && this.until > 0 && this.arrivesAt === null && Vector3.DistanceSquared(at, this.ghost.head) < 0.01;
  }

  /** On through a doorway, and where it hasn't been if it can. */
  private next() {
    const { links } = this.world.house;
    const { room } = this.ghost;
    const joined = links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
    const fresh = joined.filter((r) => !this.looked.has(r));
    const choices = fresh.length > 0 ? fresh : joined;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  private openDoors() {
    const { position } = this.ghost;
    for (const door of this.world.doors) {
      if (!door.isOpen && !door.isMoving && Math.hypot(door.center.x - position.x, door.center.z - position.z) < 0.9) door.open();
    }
  }

  private keenness(sense: Sense) {
    return this.ghost.sense === sense ? KEEN : DULL;
  }

  /** How fast they're giving themselves away, per second. */
  private exposure() {
    const { ghost, world } = this;
    const { player, heart } = world;
    const distance = ghost.playerDistance;
    const isInSight = player.hasLineOfSight(ghost.head);
    const beam = player.flashlight.intensity > 0;

    let light = 0;
    if (isInSight && distance < SEES) light = Math.max(LAMP * player.room.shining, beam ? FLASHLIGHT : 0);
    else if (beam && ghost.playerInRoom) light = BEAM;
    const heard = Math.max(0, 1 - distance / HEARS) * (isInSight ? 1 : THROUGH_WALL);
    const sound = heart.isStill ? 0 : heard * (heart.isRunning ? RUNNING : WALKING);
    const pounding = Math.max(0, heart.intensity - POUNDS_FROM) / (1 - POUNDS_FROM);
    const felt = POUNDING * pounding * Math.max(0, 1 - distance / FEELS);
    const touch = isInSight && distance < TOUCHES ? TOUCHED : 0;
    return light * this.keenness("light") + sound * this.keenness("sound") + felt * this.keenness("heart") + touch;
  }

  /** The light goes, and it comes. */
  private find() {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    const seconds = world.warnsOfScares ? Math.max(RUSHES, ghost.warning) : RUSHES;
    this.arrivesAt = clock.time + seconds;
    ghost.halt();
    player.flicker.start(0.2, seconds + 0.4);
    if (player.room.lit) player.room.flicker.start(0.2, seconds + 0.9);
    const from = ghost.position.clone();
    for (let s = seconds - RUSHES + 0.1; s < seconds - 0.1; s += STEP_GAP) {
      const t = (s - (seconds - RUSHES)) / RUSHES;
      clock.after(s, () => this.ghost.search === this && audio.ghostStep(Vector3.Lerp(from, new Vector3(player.position.x, 0, player.position.z), t)));
    }
  }

  private catch() {
    const { world, ghost } = this;
    const { audio, player, testimony, hold } = world;
    ghost.agitation = Math.max(0, ghost.agitation - CALMS);
    testimony.heartKnown = Math.min(1, testimony.heartKnown + LEARNS);
    hold.add("found");
    const at = Math.random() < world.visibility ? this.inFront() : null;
    if (at) return ghost.catch(at);
    // Nowhere to be seen from, so only at their ear.
    audio.breath(player.position.subtract(player.forward.scale(0.3)), true);
    audio.whisper(player.position.subtract(player.forward.scale(0.3)));
    world.heart.frighten(0.8);
    const text = vary("note found", ["It found me. It was at my ear", "It found me in the dark. I felt it breathe", "It came straight to me"]);
    ghost.noteSight(text, "search", 2.5, 0);
  }

  /** Where its feet would be, for its face to be right in front of theirs. */
  private inFront() {
    const { player } = this.world;
    const ahead = new Vector3(player.forward.x, 0, player.forward.z).normalize();
    for (const distance of IN_FRONT) {
      const head = player.position.add(ahead.scale(distance + 0.15));
      if (player.hasLineOfSight(head) && player.hasLineOfSight(head.add(new Vector3(0, -0.5, 0)))) return new Vector3(player.position.x, 0, player.position.z).addInPlace(ahead.scale(distance));
    }
    return null;
  }

  private giveUp() {
    const { ghost } = this;
    ghost.agitation = Math.max(0, ghost.agitation - CALMS);
    ghost.walkTo(ghost.pickDestination(), true);
    return this.end();
  }

  /** It's moving on, having stood there with them. */
  private noteUnfound() {
    if (!this.wasCloseBy) return;
    this.wasCloseBy = false;
    const text = vary("note unfound", ["It came in, and stood there, and went. I didn't breathe", "It was in here with me, looking", "It stood there and listened. So did I"]);
    this.ghost.noteSight(text, "search", 2.5, 0.15);
  }

  private end() {
    this.world.audio.hold(false);
    return false;
  }

  /** It's called off. */
  stopNow() {
    this.end();
  }
}

/** Right in front of them as the light stutters, with its arms out. */
export class Caught implements Glimpse {
  readonly kind = "caught";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private readonly toward: Vector3;

  constructor(
    world: World,
    private figure: Figure,
    private at: Vector3,
    /** Of its sting. */
    volume: number,
  ) {
    const { audio, heart, hold, player } = world;
    this.room = player.room;
    this.toward = new Vector3(player.position.x - at.x, 0, player.position.z - at.z).normalize();
    figure.root.position.copyFrom(at);
    figure.face(this.toward);
    figure.stature = 1 + 0.06 * Math.random();
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * (CROOKED + 0.3 * Math.random()));
    figure.reach(REACHES, REACHES * (0.75 + 0.25 * Math.random()));
    figure.show({ tail: ALL, firm: FIRM });
    player.flicker.start(SHOWS_FOR, GONE_DARK);
    if (this.room.lit) this.room.flicker.start(SHOWS_FOR, GONE_DARK);
    audio.sting(volume);
    heart.frighten(1);
    hold.add("shown");
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number) {
    const { figure } = this;
    this.age += dt;
    this.seenFor = this.age;
    figure.redEyes = true;
    figure.root.position.copyFrom(this.at).addInPlace(this.toward.scale(NEARER * Math.min(1, this.age / SHOWS_FOR)));
    if (this.age < SHOWS_FOR) return true;
    figure.hide();
    return false;
  }
}
