import type { Player } from "./player";
import { Vector3 } from "./babylon";
import { ALL, CROOKED, HEAD_HEIGHT, HEAD_ONLY, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import type { Hidden, HideSpot } from "./hide";
import type { Room } from "./house";
import { happened, may } from "./gags";
import { speakingTime } from "./nerves";
import { shuffled, vary } from "./vary";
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
const ROOMS = [5, 8];
const LOOKS_FOR = [3.4, 5.8];
const LASTS = 170;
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
/** Creeping, walking and running, how far off that's heard, and what's left of it through a wall. */
const CREEPING = 0.2;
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
/**
 * Near enough to be made out at all, standing in the open in the dark, and how soon that does it at the nearest. A body in a
 * corner was as safe as one in a wardrobe, so hiding was worth nothing (2026-11-29). Passing close doesn't do it; lingering does.
 */
const CLOSE = 1.8;
const CLOSE_RATE = 0.75;
/**
 * However much they give away, it takes this many seconds at the least to be sure: a moment to see it coming and do something.
 * Rolled for each search.
 */
const SUREST = [2.6, 4];
/** How often its suspecting them shows, by what it goes by, and how much less sure it has to fall to show again. */
const TELLS = 0.85;
const TELLS_AGAIN = 0.5;
/** How many places in a room it walks through once it has stood and listened, and how close to them one may be, the surer it is. */
const SWEEPS = [1, 2];
const SWEEP_TOWARD = 0.7;
const SWEEP_NEAR = 1.1;
/** What a noise they make counts for, and how well it has to hear one to go and see. */
const NOISE = 0.9;
const GOES_TO = 0.12;
/** How much longer it stops where its own thing has been left. */
const LINGERS = 2.6;
/** A noise made this near them is theirs. */
const THEIRS = 1.6;

/** Hidden, how loud their breathing is to it, and from how far off, and what's left of a pounding heart. */
const BREATHING = 0.5;
const BREATH_HEARD = 3.2;
const MUFFLED = 0.75;
/** Seconds behind theirs that it breathes, once it has listened for them, and how often it lets one of theirs go by unanswered. */
const ECHOES_AFTER = 0.45;
const SKIPS_ECHO = 0.3;
/**
 * Seconds it stands before its first breath. Every noise of theirs sends it on a little, so starting at once had it breathing
 * all the way across a room, as easy to follow as footsteps. Was 2, which left one breath to a stop.
 */
const SETTLES = 1.5;
/**
 * How many breaths, in and out, it takes one after the other each time it stops, before it starts holding still to listen. One,
 * and a stop was mostly over before the second: a single breath said somebody was there, and not that it was staying.
 */
const BREATHES = 2;
/** A light on in there. */
const GIVEAWAY = 0.35;
/** How likely it goes on to the room they keep going back to, when that's next and it hasn't looked there yet. */
const TRIES_HAUNT = 0.6;
/** How often it looks in one of the places to hide in a room, more for each time it knows they have, and if it has something. */
const LOOKS_IN = 0.35;
const KNOWN = 0.25;
const ONTO = 0.4;
/** And for a noise from inside with it standing there. */
const HEARD_THERE = 0.6;
/** Seconds it's at it, and how soon that gives them away, per second, more for each time. */
const AT_IT = [2.6, 3.6];
const LEAKS = 0.2;
const LEAKS_KNOWN = 0.85;
/** How often it sits down on the bed, for how long, and how soon that does. */
const SITS = 0.4;
const SITS_FOR = [6, 9];
const SITTING = 0.15;
/** Now and then (`gags.ts`), sat down, it sighs, long, like somebody at the end of a shift: this many seconds after. */
const SIGHS_AFTER = 1.8;

/** How bright lamps glare for one that goes by light, and for how long, and how many beats it keeps of their heart. */
const GLARE = 2.1;
const GLARES_FOR = 0.9;
const BEATS = 5;

/** Seconds from finding them to being there. */
const RUSHES = 1.3;
const STEP_GAP = 0.2;
/** How often they hear it coming. Otherwise there's nothing until it's there. */
const HEARD_COMING = 0.3;
/** How far in front of them its face is, or failing that. How long it's there is in `TAKES_FOR`. */
const IN_FRONT = [0.95, 0.65];
const NEARER = 0.22;
const REACHES = 1.3;
const GONE_DARK = 0.6;
const FIRM = 0.62;
/**
 * As it takes them, what light its body gives back, and its edge. 0.0025 here (2026-11-29) made it a grey man at arm's length, the
 * very look dropped everywhere else: it's near black, seen by its edge against the stuttering light and its eyes.
 */
const TAKES_PRESENCE = 0.0007;
const TAKES_RIM = 2.2;
const CALMS = 0.4;
const LEARNS = 0.14;

/**
 * Now and then (`gags.ts`), stopping to listen, the telephone rings, and it goes and answers it. It lets it ring this many seconds
 * first, standing where it is, then walks to it, audibly; it's on the line this long, says a few words low in their voice this
 * far in, puts it down and carries on looking. Not until it's been looking this long, not with the telephone or them this near
 * it, and only so often when it could.
 */
const LETS_RING = [4, 6.5];
const RINGS_ON = 60;
const ON_THE_LINE = [7, 10];
const SAYS_AFTER = 3.2;
const CALLED_AFTER = 15;
const PHONE_AWAY = 4;
const ANSWERS_PHONE = 0.35;
const ON_THE_PHONE = ["No. ...Not yet.", "Yes. ...Still here.", "No. ...Still looking."];
/** Where it stands to answer it, from the telephone, into the hallway. */
const AT_PHONE = 0.55;
/** How loud it rang, for whether they heard it picked up (as the ghost's own ringing, `sound` on "phone"). */
const PHONE_HEARD = 1.8;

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
  private endsAt: number;
  private readonly began: number;
  /** It has gone to answer the telephone, and how far it's got with that. */
  private call: { stage: "ringing" | "going" | "on"; until: number; began: number } | null = null;
  private hasCalled = false;
  private roomsLeft = Math.round(between(ROOMS));
  private readonly looked = new Set<Room>();
  private goal: Room;
  /** Until when it stands and listens. 0 while it's walking. */
  private until = 0;
  /** 0..1, how sure it is. */
  private notice = 0;
  /** When it'll be on them. */
  private arrivesAt: number | null = null;
  /** Where it stands breathing, and its next breath, in or out. */
  private standsAt = Vector3.Zero();
  private breathAt = 0;
  private breathIn = true;
  /** Breaths still to take before it listens. */
  private unbroken = 0;
  /** It has stopped to listen for theirs, and since then it breathes when they do, and the last of theirs it answered. */
  private isListening = false;
  private echoes = false;
  private answered = 0;
  private wasCloseBy = false;
  /** It's on its way to look in there, or at it. */
  private checking: { spot: HideSpot; isThere: boolean; leaks: number } | null = null;
  private readonly checked = new Set<HideSpot>();
  /** It heard somebody in there. */
  private onto: HideSpot | null = null;
  /** The fastest it can become sure, per second. */
  private readonly surest = 1 / between(SUREST);
  /** It has shown that it suspects them, until it's less sure again. */
  private hasTold = false;
  /** Where it's still to walk in this room, and the rooms it has walked. */
  private sweeping: Vector3[] | null = null;
  private readonly swept = new Set<Room>();

  /**
   * Who it's looking for. Playing together the ghost can turn to someone else (`pursuit.ts`), and the search ends there.
   */
  private readonly officer: Player;

  constructor(
    private world: World,
    private ghost: Ghost,
    from: Room,
  ) {
    this.officer = world.player;
    this.endsAt = world.clock.time + LASTS;
    this.began = world.clock.time;
    this.goal = from;
    this.go(this.goal);
    // It goes quiet outside, and every lamp knows. With none on where they are, the one in their hand does.
    world.audio.hold(true);
    for (const room of world.rooms) if (room.lit) room.flicker.start(0.5);
    const { player } = world;
    if (!player.room.lit && player.flashlight.intensity > 0) player.flicker.start(0.35);
    this.tell();
  }

  /** Seconds until it's in front of them. Null until it has found them. */
  get scareIn() {
    return this.arrivesAt === null ? null : Math.max(0, this.arrivesAt - this.world.clock.time);
  }

  /** It heard something, from 0 to 1 as loud as that was to it. */
  hear(at: Vector3, heard: number, by?: Player) {
    const { officer } = this;
    if (this.arrivesAt !== null) return;
    // Only what the one it's looking for does gives them away. Another officer's steps beside where they hide were theirs.
    const isTheirs = by === officer && Vector3.Distance(at, officer.position) < THEIRS;
    if (isTheirs) this.notice += NOISE * heard * this.keenness("sound");
    if (heard < GOES_TO || this.call) return;
    // A voice in a wardrobe is all it needs.
    const spot = isTheirs ? officer.hiding?.spot : undefined;
    if (spot) {
      if (this.checking?.isThere && this.checking.spot === spot) {
        this.notice += HEARD_THERE;
        return;
      }
      this.checked.delete(spot);
      this.onto = spot;
    }
    const room = this.world.roomAt(at);
    this.looked.delete(room);
    if (room !== this.goal || this.until > 0) {
      this.checking = null;
      this.go(room);
    }
  }

  /** False once it's over, whether or not it found them. */
  update(dt: number) {
    const { world, ghost } = this;
    const { clock, player } = world;
    // Playing together it can turn to someone else mid-search (`pursuit.ts`): what it had on the one before isn't on them.
    if (player !== this.officer) return this.lose();
    const now = clock.time;
    // Gone outside, they're lost to it, as when it gives up anywhere else.
    if (!world.isIndoors(player.position)) return this.giveUp();
    if (this.arrivesAt !== null) {
      if (now < this.arrivesAt) return true;
      this.catch();
      return this.end();
    }

    if (this.call) return this.onCall(now);
    const exposure = this.exposure() + world.keepsakes.exposure(ghost.playerDistance) + (world.child?.exposure(ghost.playerDistance) ?? 0);
    this.notice = Math.max(0, this.notice + (Math.min(exposure, this.surest + FORGETS) - FORGETS) * dt);
    if (!this.hasTold && this.notice > SUSPECTS) this.suspect();
    else if (this.hasTold && this.notice < SUSPECTS * TELLS_AGAIN) this.hasTold = false;
    if (world.noAttacks) this.notice = Math.min(this.notice, 0.99);
    else if (this.notice >= 1) {
      this.find();
      return true;
    }
    // Over in time even if noises keep sending it on before it ever finishes a stop. Not halfway into looking in something.
    if (now > this.endsAt && !this.checking?.isThere) {
      this.noteUnfound();
      return this.giveUp();
    }
    if (this.until === 0) {
      ghost.openDoors();
      if (this.checking && !ghost.isMoving) this.lookIn(this.checking);
      else if (this.sweeping && !ghost.isMoving) this.sweepOn();
      // Where it has something, it stays the longer. On the way, it stops for it once in each room, or it would never get there.
      else if (!ghost.isMoving) this.stop(between(LOOKS_FOR) + (this.notice > SUSPECTS ? STOPS_FOR : 0));
      else if (!this.checking && this.notice > SUSPECTS && ghost.playerDistance < SEES && !this.looked.has(ghost.room)) this.stop(STOPS_FOR);
      return true;
    }
    if (!this.wasCloseBy && ghost.playerInRoom && world.canHear(ghost.head, 1.1, false)) this.wasCloseBy = true;
    this.breathe(now);
    if (now < this.until) return true;
    if (!this.checking && !this.sweeping && this.startSweep()) return true;
    if (this.sweeping) {
      this.sweepOn();
      return true;
    }
    if (!this.checking && this.startChecking()) return true;
    this.noteUnfound();
    this.checking = null;
    const arrived = ghost.room === this.goal;
    // However often a noise has sent it somewhere else.
    if (now > this.endsAt || (arrived && --this.roomsLeft <= 0)) return this.giveUp();
    this.go(arrived ? this.next() : this.goal);
    return true;
  }

  private go(room: Room) {
    this.goal = room;
    this.until = 0;
    this.sweeping = null;
    this.ghost.walkTo(room, true);
  }

  /** Stands there, breathing. */
  private stop(seconds: number) {
    const { world, ghost } = this;
    const { clock } = world;
    if (this.mayTakeCall()) return this.takeCall();
    ghost.halt();
    // Its own thing, lying there, is something to stop for.
    const { own } = world.keepsakes;
    this.until = clock.time + seconds * (!own.held && own.isFound && own.isAt(ghost.room) ? LINGERS : 1);
    this.looked.add(ghost.room);
    if (ghost.room.lit) ghost.room.flicker.start(0.6);
    this.tell();
    this.standsAt = ghost.head;
    this.breathAt = clock.time + SETTLES;
    this.breathIn = true;
    this.unbroken = BREATHES;
  }

  /**
   * Standing there, it breathes as the living do. It has no need to: it's to be heard, and it stops to hear. When they hold their
   * breath where it could hear them, so does it, listening for theirs. When they let it go, it starts again a moment after,
   * and from then on it breathes when they do, a breath behind, as `echo` is a step behind. Only while they're hidden.
   */
  private breathe(now: number) {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    if (!this.isStill(this.standsAt)) return;
    const hiding = player.hiding?.isIn ? player.hiding : null;
    if (!hiding) this.isListening = this.echoes = false;
    else if (hiding.isHolding && ghost.playerDistance < BREATH_HEARD) {
      this.isListening = true;
      return;
    } else if (this.isListening) {
      this.isListening = false;
      this.echoes = true;
      this.answered = hiding.breathedAt;
    }
    if (hiding && this.echoes) {
      if (hiding.breathedAt <= this.answered) return;
      this.answered = hiding.breathedAt;
      if (Math.random() < SKIPS_ECHO) return;
      const [at, inward] = [this.standsAt, hiding.breathedIn];
      clock.after(ECHOES_AFTER, () => this.isStill(at) && audio.breath(at, inward));
      return;
    }
    if (now < this.breathAt) return;
    audio.breath(this.standsAt, this.breathIn);
    // A breath, in and out, and then it holds still and listens, as long as the breath took or longer. Now and then another.
    const listens = !this.breathIn && --this.unbroken <= 0 && Math.random() > 0.2;
    this.breathAt = now + (this.breathIn ? 1.1 : listens ? 3.5 + 4 * Math.random() : 1.4);
    this.breathIn = !this.breathIn;
  }

  private mayTakeCall() {
    const { world, ghost } = this;
    const { telephone, player, clock } = world;
    const { hallway } = world.house.rooms;
    if (this.hasCalled || this.checking || this.notice > SUSPECTS || telephone.isRinging || world.walkie.isBusy || clock.time - this.began < CALLED_AFTER) return false;
    if (player.room === hallway || ghost.room === hallway || Vector3.Distance(player.position, telephone.at) < PHONE_AWAY) return false;
    return Math.random() < ANSWERS_PHONE && may("phone call");
  }

  /** The telephone rings. It stops where it is, and lets it. */
  private takeCall() {
    const { clock, telephone } = this.world;
    happened("phone call");
    this.hasCalled = true;
    this.ghost.halt();
    this.until = 0;
    telephone.ring(RINGS_ON);
    this.call = { stage: "ringing", until: clock.time + between(LETS_RING), began: clock.time };
  }

  private onCall(now: number) {
    const { call, ghost, world } = this;
    const { telephone, clock, audio, notebook } = world;
    if (!call) return true;
    if (call.stage === "ringing") {
      if (now < call.until) return true;
      call.stage = "going";
      const at = telephone.at;
      ghost.creepTo(world.house.rooms.hallway, new Vector3(at.x - AT_PHONE, 0, at.z), true);
      return true;
    }
    if (call.stage === "going") {
      ghost.openDoors();
      if (ghost.isMoving) return true;
      // Somebody got there first.
      if (!telephone.isRinging) return this.offCall(now);
      telephone.pickUp();
      call.stage = "on";
      call.until = now + between(ON_THE_LINE);
      const line = vary("on the phone", ON_THE_PHONE);
      const at = ghost.head;
      clock.after(SAYS_AFTER, () => this.call?.stage === "on" && audio.mutter(at, speakingTime(line), line));
      if (world.canHear(telephone.at, PHONE_HEARD, false)) {
        const text = vary("note phone answered", ["Something stopped looking for me to answer the telephone", "The telephone rang. It went and answered it", "It picked up the telephone. It's on the telephone"]);
        notebook.addOnceOver({ text, kind: "phone", room: "hallway", weight: 1.5 }, { done: () => this.call === null, after: 0.5 });
      }
      return true;
    }
    if (now < call.until) return true;
    telephone.hangUp();
    return this.offCall(now);
  }

  /** Back to looking for them, with the time it was gone given back. */
  private offCall(now: number) {
    this.endsAt += now - (this.call?.began ?? now);
    this.call = null;
    this.go(this.goal);
    return true;
  }

  /** What it goes by shows in how it goes about it: at lamps, listening, or in time with their heart. */
  private tell() {
    const { ghost, world } = this;
    const { audio, clock, heart } = world;
    const at = ghost.head;
    if (ghost.sense === "light") {
      const { room } = ghost;
      const lamps = world.rooms.filter((r) => r.lit && (this.looked.size === 0 || r === room));
      for (const lamp of lamps) {
        lamp.flicker.surge(GLARES_FOR, GLARE);
        audio.surge(lamp.light.position, GLARES_FOR);
      }
    } else if (ghost.sense === "sound") {
      // As somebody would who can't see, and then they listen.
      for (let i = 0; i < 3; i++) clock.after(0.5 + i * 0.42, () => ghost.search === this && audio.tick(at));
    } else {
      const gap = 60 / heart.pulse.bpm;
      for (let i = 0; i < BEATS; i++) {
        clock.after(0.3 + i * gap, () => ghost.search === this && audio.houseBeat(ghost.head, 0.75));
        clock.after(0.3 + i * gap + 0.22, () => ghost.search === this && audio.houseBeat(ghost.head, 0.45));
      }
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
    const { own } = this.world.keepsakes;
    const lies = fresh.find((r) => !own.held && own.isFound && own.isAt(r));
    if (lies) return lies;
    // It has learned where they keep going back to, and looks there first when it's next door.
    const { haunt } = this.world.habits;
    if (haunt && fresh.includes(haunt) && Math.random() < TRIES_HAUNT) return haunt;
    const choices = fresh.length > 0 ? fresh : joined;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  /**
   * Having stood and listened, it walks the room, slowly, to a place or two in it. Where it's surer, one of them is nearer where
   * they are, which it doesn't know but has a feeling for. Anyone standing in the open near its way is likely found.
   */
  private startSweep() {
    const { ghost, world } = this;
    const { room } = ghost;
    if (this.swept.has(room) || ghost.room !== this.goal) return false;
    this.swept.add(room);
    const points: Vector3[] = [];
    const count = Math.round(between(SWEEPS));
    const { player } = world;
    for (let i = 0; i < count; i++) {
      let at: Vector3 | null = null;
      if (player.room === room && !player.hiding?.isIn && Math.random() < SWEEP_TOWARD * Math.min(1, 0.6 + this.notice)) {
        for (let k = 0; k < 8 && !at; k++) {
          const p = player.position.add(new Vector3((Math.random() - 0.5) * 2 * SWEEP_NEAR, 0, (Math.random() - 0.5) * 2 * SWEEP_NEAR));
          p.y = 0;
          if (room.contains(p) && room.isClear(p, 0.3)) at = p;
        }
      }
      at ??= room.randomPoint();
      points.push(at);
    }
    this.sweeping = points;
    this.sweepOn();
    return true;
  }

  /** On to the next place, or done and listening once more. */
  private sweepOn() {
    const { ghost } = this;
    const next = this.sweeping?.shift();
    if (!next) {
      this.sweeping = null;
      this.stop(between(LOOKS_FOR) / 2 + (this.notice > SUSPECTS ? STOPS_FOR : 0));
      return;
    }
    this.until = 0;
    ghost.creepTo(ghost.room, next, true);
  }

  /**
   * It's nearly sure, and it shows in what it goes by: the lamp by them buzzes or their beam gutters, its steps stop and it clicks
   * its tongue, or their own heart is suddenly loud. Not always, and not always plainly: a moment to put the light out or keep still.
   */
  private suspect() {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    this.hasTold = true;
    if (Math.random() > TELLS) return;
    const plain = 0.4 + 0.6 * Math.random();
    if (ghost.sense === "light") {
      if (player.room.lit && Math.random() < 0.6) {
        audio.surge(player.room.light.position, 0.5 * plain);
        player.room.flicker.start(0.15 + 0.25 * plain);
      } else if (player.flashlight.intensity > 0) {
        player.flicker.start(0.15 + 0.3 * plain);
      }
    } else if (ghost.sense === "sound") {
      if (!this.checking && !this.sweeping) ghost.halt();
      clock.after(0.5 + 0.6 * Math.random(), () => ghost.search === this && this.arrivesAt === null && audio.tick(ghost.head));
    } else {
      audio.heartbeat(0.45 + 0.4 * plain);
      clock.after(0.3, () => ghost.search === this && audio.heartbeat(0.35 + 0.3 * plain));
    }
  }

  /** Goes to look in one of the places to hide here, whether or not they're in it. */
  private startChecking() {
    const { ghost } = this;
    const onto = this.notice > SUSPECTS / 2 ? ONTO : 0;
    const spots = shuffled(this.world.hides.filter((s) => s.room === ghost.room && !this.checked.has(s))).sort((a, b) => b.known - a.known);
    const spot = spots.find((s) => s === this.onto) ?? spots.find((s) => Math.random() < LOOKS_IN + KNOWN * s.known + onto);
    if (!spot) return false;
    this.onto = null;
    this.checked.add(spot);
    this.checking = { spot, isThere: false, leaks: 0 };
    this.until = 0;
    ghost.creepTo(ghost.room, spot.front, true);
    return true;
  }

  /** Right up to it. */
  private lookIn(checking: NonNullable<Search["checking"]>) {
    const { audio, clock } = this.world;
    const { spot } = checking;
    checking.isThere = true;
    const sits = spot.kind === "bed" && Math.random() < SITS;
    checking.leaks = sits ? SITTING : LEAKS * (1 + LEAKS_KNOWN * spot.known);
    // Over them.
    if (sits) this.ghost.position.set(spot.eye.x - 0.2, 0, spot.eye.z);
    this.stop(between(sits ? SITS_FOR : AT_IT));
    if (sits) {
      audio.groan(spot.eye);
      clock.after(0.5, () => audio.rock(spot.eye, 1));
      // Only when there's somebody to hear it, or it's used up for nothing.
      const { player } = this.world;
      const under = player.hiding?.spot === spot;
      if ((under || this.world.canHear(spot.eye, 1, false)) && may("sigh")) {
        happened("sigh");
        const at = this.ghost.head;
        clock.after(SIGHS_AFTER, () => {
          if (this.checking !== checking) return;
          audio.sigh(at);
          if (!under || player.hiding?.spot !== spot) return;
          const on = spot.place.solid === "table" ? "the table" : "the bed";
          const text = vary("note sigh", [`It sat on ${on}. Right over me. It sighed`, `It sat down on ${on} I'm under, and sighed. Like it was tired of looking`, `It sat on ${on} and let out a long breath. Like somebody at the end of a shift`]);
          this.world.notebook.addOnceOver({ text, kind: "sigh", room: spot.room.name, weight: 2 }, { after: 2.5 });
        });
      }
    } else if (spot.kind === "wardrobe") {
      clock.after(0.5, () => audio.scratch(spot.eye));
    } else {
      clock.after(0.4, () => audio.swish(spot.eye));
    }
  }


  private keenness(sense: Sense) {
    return this.ghost.sense === sense ? KEEN : DULL;
  }

  /** How fast they're giving themselves away, per second. */
  private exposure() {
    const { ghost, world } = this;
    const { player, heart } = world;
    if (player.hiding?.isIn) return this.hiddenExposure(player.hiding);
    const distance = ghost.playerDistance;
    const isInSight = player.hasLineOfSight(ghost.head);
    const beam = player.flashlight.intensity > 0;

    let light = 0;
    if (isInSight && distance < SEES) light = Math.max(LAMP * player.room.shining, beam ? FLASHLIGHT : 0);
    else if (beam && ghost.playerInRoom) light = BEAM;
    const heard = Math.max(0, 1 - distance / HEARS) * (isInSight ? 1 : THROUGH_WALL);
    const sound = heart.isStill ? 0 : heard * (heart.isRunning ? RUNNING : player.isCreeping ? CREEPING : WALKING);
    const pounding = Math.max(0, heart.intensity - POUNDS_FROM) / (1 - POUNDS_FROM);
    const felt = POUNDING * pounding * Math.max(0, 1 - distance / FEELS);
    const touch = isInSight && distance < CLOSE ? CLOSE_RATE * (1 - distance / CLOSE) + (distance < TOUCHES ? TOUCHED : 0) : 0;
    return light * this.keenness("light") + sound * this.keenness("sound") + felt * this.keenness("heart") + touch;
  }

  /** Hidden, it's mostly their breath. */
  private hiddenExposure({ spot, breath }: Hidden) {
    const { ghost, world, checking } = this;
    const { player, heart } = world;
    const distance = ghost.playerDistance;
    const isNear = ghost.playerInRoom || player.hasLineOfSight(ghost.head);
    const beam = isNear && player.flashlight.intensity > 0 ? GIVEAWAY : 0;
    const seen = ghost.playerInRoom && distance < SEES ? LAMP * player.room.shining * spot.place.shows : 0;
    const heard = BREATHING * breath * Math.max(0, 1 - distance / BREATH_HEARD);
    const pounding = Math.max(0, heart.intensity - POUNDS_FROM) / (1 - POUNDS_FROM);
    const felt = MUFFLED * POUNDING * pounding * Math.max(0, 1 - distance / FEELS);
    const leaks = checking?.isThere && checking.spot === spot ? checking.leaks : 0;
    return Math.max(beam, seen) * this.keenness("light") + heard * this.keenness("sound") + felt * this.keenness("heart") + leaks;
  }

  /** The light goes, and it comes, mostly without a sound. */
  private find() {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    const seconds = RUSHES;
    this.arrivesAt = clock.time + seconds;
    ghost.halt();
    player.flicker.start(0.2, seconds + 0.4);
    if (player.room.lit) player.room.flicker.start(0.2, seconds + 0.9);
    if (Math.random() > HEARD_COMING) return;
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
    world.lost.begin();
    if (ghost.catchInFront()) return;
    // Nowhere to be seen from, so only at their ear.
    audio.breath(player.position.subtract(player.forward.scale(0.3)), true);
    audio.whisper(player.position.subtract(player.forward.scale(0.3)));
    world.heart.frighten(0.8);
    const text = vary("note found", ["It found me. It was at my ear", "It found me in the dark. I felt it breathe", "It came straight to me"]);
    ghost.noteSight(text, "search", 2.5, 0, undefined, false, player.room.name);
  }

  private giveUp() {
    const { ghost, world } = this;
    // Still in the house and never found: they know what to do now. Not when it couldn't have found them anyway, nor for a guest.
    if (world.isIndoors(world.player.position) && !world.noAttacks && !world.lost.elsewhere) ghost.rhythm.omen.cameThrough();
    return this.lose();
  }

  /** It goes about its business again. */
  private lose() {
    const { ghost } = this;
    ghost.agitation = Math.max(0, ghost.agitation - CALMS);
    ghost.walkTo(ghost.pickDestination(), true);
    return this.end();
  }

  /** It's moving on, having stood there with them. */
  private noteUnfound() {
    if (!this.wasCloseBy) return;
    this.wasCloseBy = false;
    const { hiding } = this.world.player;
    const text = hiding && this.checking?.isThere && this.checking.spot === hiding.spot ? vary("note looked in", [
      "It was right there. It didn't find me",
      `It came up to where I was, ${hiding.spot.place.where}. It went away again`,
      "I kept still, and it stood there, and it left",
    ]) : vary("note unfound", ["It came in, and stood there, and went. I didn't breathe", "It was in here with me, looking", "It stood there and listened. So did I"]);
    this.ghost.noteSight(text, "search", 2.5, 0.15);
  }

  private end() {
    const { telephone } = this.world;
    if (this.call?.stage === "on") telephone.hangUp();
    else if (this.call) telephone.stopRinging();
    this.call = null;
    this.world.audio.hold(false);
    return false;
  }

  /** It's called off. */
  stopNow() {
    this.end();
  }
}

/** Where its feet would be, for its face to be right in front of theirs. On the floor, if that's where theirs is, and some way into it if they're crouching. */
export function inFrontOf({ player }: World) {
  const ahead = new Vector3(player.forward.x, 0, player.forward.z).normalize();
  const isLow = player.position.y < 1;
  for (const distance of IN_FRONT) {
    const head = player.position.add(ahead.scale(distance + 0.15));
    if (!player.hasLineOfSight(head) || (!isLow && !player.hasLineOfSight(head.add(new Vector3(0, -0.5, 0))))) continue;
    return new Vector3(player.position.x, isLow ? player.position.y - HEAD_HEIGHT : -player.lowered, player.position.z).addInPlace(ahead.scale(distance));
  }
  return null;
}

/**
 * Right in front of them as the light stutters. How it is when it has them (2026-12-01): one way every time read as a canned animation after the first. Never the same twice
 * running. Reaching out and coming on; already there and quite still, head over, its eyes opening as the light goes; low and
 * bent, rising into their face; or with its back to them, its head coming round.
 */
type Takes = "reaches" | "still" | "rises" | "turns";
const TAKES: Takes[] = ["reaches", "still", "rises", "turns"];
/** Seconds each is there before the light goes. What's slow has to be seen happening, and still be over before it's believed. */
const TAKES_FOR: Record<Takes, number> = { reaches: 0.6, still: 0.95, rises: 0.85, turns: 0.9 };
let tookLast: Takes | null = null;
/** How low it starts, rising, as a share of its height, and how far it's bowed. */
const CROUCHED = 0.7;
const BOWED = 0.7;

export class Caught implements Glimpse {
  readonly kind = "caught";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private readonly toward: Vector3;
  private readonly takes: Takes;
  private readonly crooked: number;
  private readonly lasts: number;
  /** What its body and edge gave back before it came for them. */
  private readonly was: { presence: number; rim: number };

  constructor(
    private world: World,
    private figure: Figure,
    private at: Vector3,
    /** Of its sting. */
    volume: number,
    /** It was there already, and they went to it. */
    readonly wasWaiting = false,
  ) {
    const { audio, heart, hold, player } = world;
    this.room = player.room;
    this.toward = new Vector3(player.position.x - at.x, 0, player.position.z - at.z).normalize();
    const ways = TAKES.filter((t) => t !== tookLast);
    this.takes = tookLast = ways[Math.floor(Math.random() * ways.length)];
    this.crooked = (Math.random() < 0.5 ? 1 : -1) * (CROOKED + 0.3 * Math.random());
    this.lasts = TAKES_FOR[this.takes];
    figure.root.position.copyFrom(at);
    if (this.takes === "still") figure.root.position.addInPlace(this.toward.scale(NEARER));
    figure.face(this.takes === "turns" ? this.toward.scale(-1) : this.toward);
    figure.stature = this.takes === "rises" ? CROUCHED : 1 + 0.06 * Math.random();
    if (this.takes === "still") figure.pose(0, 1.6 * this.crooked, 0, 0.15);
    else if (this.takes === "rises") figure.pose(0, 0, 0, BOWED);
    else figure.pose(0, this.crooked, 0, 0);
    if (this.takes === "reaches") figure.reach(REACHES, REACHES * (0.75 + 0.25 * Math.random()));
    else figure.reach(this.takes === "rises" ? 0.5 : 0, this.takes === "rises" ? 0.4 : 0);
    figure.show({ tail: at.y < -1 ? HEAD_ONLY : ALL, firm: FIRM, eyes: true });
    if (this.takes === "still") figure.eyesOpen = 0;
    // Right in front of them in a stuttering light, it can't be only the dark, or it's a sting and two red points.
    this.was = { presence: figure.presence, rim: figure.rim };
    figure.presence = TAKES_PRESENCE;
    figure.rim = this.was.rim * TAKES_RIM;
    player.flicker.start(this.lasts, GONE_DARK);
    if (this.room.lit) this.room.flicker.start(this.lasts, GONE_DARK);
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
    const t = Math.min(1, this.age / this.lasts);
    const eased = t * t * (3 - 2 * t);
    if (this.takes === "reaches") figure.root.position.copyFrom(this.at).addInPlace(this.toward.scale(NEARER * t));
    else if (this.takes === "still") figure.eyesOpen = eased;
    else if (this.takes === "rises") {
      figure.stature = CROUCHED + (1.04 - CROUCHED) * eased;
      figure.pose(0, this.crooked * eased, 0, BOWED * (1 - eased));
    } else {
      // Only its head comes round, as far as a neck goes, and then a little further.
      figure.pose(0, this.crooked * 0.5, Math.PI * 0.9 * eased, 0);
    }
    if (this.age < this.lasts) return true;
    // There's nothing left to hide from.
    this.world.player.hiding?.leave();
    figure.hide();
    this.stop();
    return false;
  }

  /** Cut short or over, its body and edge go back to what they were. */
  stop() {
    Object.assign(this.figure, this.was);
  }
}
