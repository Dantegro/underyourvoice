import { Mesh, Vector3 } from "./babylon";
import { signOf } from "./channel";
import type { Ghost } from "./ghost";
import { COUNTS_AFTER, type Hidden, type HideSpot } from "./hide";
import { Heart } from "./heart";
import type { Mirror } from "./mirror";
import { isActivity, type Ending, type EntryKind, type Event } from "./notebook";
import { Player } from "./player";
import { together } from "./together";
import type { World } from "./world";

/** Seconds the ghost keeps to one officer at least, and at most, before it may turn to another. */
const KEEPS_TO = [25, 50];
/** Metres apart, and not in one room, for an officer to count as on their own. */
const APART = 6;
/** How much each counts toward being the one it's after (notes/multiplayer.md, Who it's after). */
const ALONE = 1.6;
const QUIET = 0.8;
const CHANCE = 0.6;
/**
 * And how much going without counts: whoever's had nothing put on for them longest is likelier, up to this after `STARVES`
 * seconds (2026-12-01). Alone and quiet decided it before, and in the first visit played by two one of them saw nothing all night.
 */
const STARVED = 1.4;
const STARVES = 120;
/** Seconds for a guest's own noise to stop covering other sounds, as the host's does (`DIN_FADES` in `world.ts`). */
const NOISE_FADES = 1.2;
/** Seconds between working out how badly the ghost is getting into each guest's set. */
const JAM_EVERY = 1 / 15;

/**
 * Who the ghost is after, when there's more than one officer (notes/multiplayer.md): one at a time, chosen from who's on their
 * own and quiet, and kept to for a while. For a guest, the host's game has a stand-in `Player` that's put where their game says
 * they are, and while the ghost is after them it's the player as far as the ghost is concerned. What it does to them (the
 * fright, the notes, the sting, their flashlight failing, losing time when it finds them) goes to their game.
 */
export class Pursuit {
  /** Seat of the one it's after: 0 is the host. */
  seat = 0;
  /** Seat the ghost is being run for just now (`asTarget`), 0 outside it. */
  private running = 0;
  /** Who the sighting going on was put on for, and which it was, as last known here. */
  private shownFor = 0;
  private lastSighting: string | null = null;
  private readonly standIns = new Map<number, { player: Player; heart: Heart }>();
  private until = 0;
  /** When something was last put on for each, by seat. */
  private readonly lastShown = new Map<number, number>();
  /** Guests it has put out of where they hid, and how long they'd been in, until their game says they're out. */
  private readonly putOut = new Map<number, { spot: HideSpot; age: number }>();
  /** Each guest's own last noise, which covers what else they'd hear as the host's does for them. */
  private readonly noises = new Map<number, { loudness: number; time: number }>();
  /** Notes for a guest, written once what they're about is over, as the host's notebook does. */
  private readonly notes: { seat: number; event: Event; ending: Ending; doneAt?: number }[] = [];
  /** When each guest was last sent anything to note, for whether they noticed it (`aims.ts`). */
  private readonly notedAt = new Map<number, number>();
  /** How many things each guest has noted, as `notebook.noticed` counts the host's. */
  private readonly notedCount = new Map<number, number>();
  /** Guests reading something just now, by seat. */
  private readonly reading = new Set<number>();
  /** How badly the ghost is getting into each guest's set, as last sent them, and when it's next worked out. */
  private readonly jamSent = new Map<number, number>();
  private nextJam = 0;
  /** Whether a guest's own set is in use with something of its own just now (`channel.ts`). */
  isUsing: (seat: number) => boolean = () => false;

  constructor(
    private world: World,
    private ghost: Ghost,
    private mirror: Mirror,
    seats: number,
  ) {
    // Sent afresh, whatever was last sent may not have come: each guest's static is sent again, whatever it is.
    mirror.whenFresh.push(() => {
      for (let seat = 1; seat <= seats; seat++) this.jamSent.set(seat, -1);
    });
    // Made with the house, so that nothing about them is new in play. Their flashlight lights nothing: it's only where it points.
    const nothing = new Mesh("stand-in", world.scene);
    for (let seat = 1; seat <= seats; seat++) {
      const player = new Player(world, document.createElement("div"));
      player.flashlight.includedOnlyMeshes = [nothing];
      player.flashlight.setEnabled(false);
      player.camera.checkCollisions = false;
      player.camera.applyGravity = false;
      const heart = new Heart(world);
      const frighten = heart.frighten.bind(heart);
      heart.frighten = (amount) => {
        frighten(amount);
        together.send({ t: "me", to: seat, heart: amount });
      };
      // Their flashlight failing is theirs.
      const { flicker } = player;
      const [start, surge, dip] = [flicker.start.bind(flicker), flicker.surge.bind(flicker), flicker.dip.bind(flicker)];
      const tell = (name: string, args: number[]) => together.send({ t: "me", to: seat, flicker: name, a: args });
      flicker.start = (seconds, blackout = 0) => (tell("start", [seconds, blackout]), start(seconds, blackout));
      flicker.surge = (seconds, level) => (tell("surge", [seconds, level]), surge(seconds, level));
      flicker.dip = (seconds, level) => (tell("dip", [seconds, level]), dip(seconds, level));
      this.standIns.set(seat, { player, heart });
    }
    const add = world.notebook.addOnceOver.bind(world.notebook);
    world.notebook.addOnceOver = (event, ending) => (this.running === 0 ? add(event, ending) : void this.notes.push({ seat: this.running, event, ending }));
    // Everybody but the one it's after, for it to know where the real ones are before it's one of them.
    const host = world.player;
    world.others = () => {
      const guests = [...this.standIns].filter(([seat]) => this.mirror.poseOf(seat) && !this.mirror.poseOf(seat)!.gone).map(([seat, s]) => ({ player: s.player, sign: signOf(seat) }));
      return [{ player: host, sign: signOf(0) }, ...guests].filter((o) => o.player !== world.player && !o.player.isOut && world.isIndoors(o.player.position));
    };
    // Every officer in the visit, wherever they are, for what they leave behind them (`tracks.ts`).
    world.officers = () => [host, ...[...this.standIns].filter(([seat]) => this.mirror.poseOf(seat) && !this.mirror.poseOf(seat)!.gone).map(([, s]) => s.player)];
    // Begun by the host's own doing, outside any guest's turn: it's the host's to its end.
    world.isAfterHost = () => this.seat === 0;
    world.forHost = () => {
      if (this.running !== 0 || this.seat === 0) return;
      this.seat = 0;
      this.until = 0;
    };
    // A guest hidden in it in their game: the host can't get in with them. Only while they're in the visit: gone from it
    // while hidden, their stand-in is never updated again once nobody's left (`update` runs only with guests), and the
    // place stayed taken for the rest of the night.
    for (const spot of world.hides) spot.isTakenElsewhere = () => [...this.standIns].some(([seat, s]) => this.mirror.poseOf(seat) !== null && s.player.hiding?.spot === spot);
    // Reading something in their game, they're reading as far as the ghost is concerned while it's after them.
    const { finds } = world;
    const ownReading = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(finds), "isReading")!.get!;
    Object.defineProperty(finds, "isReading", { get: () => (this.running === 0 ? ownReading.call(finds) : this.reading.has(this.running)), configurable: true });
  }

  /** A guest's game says they've picked something up to read, or put it down. */
  read(seat: number, on: boolean) {
    if (on) this.reading.add(seat);
    else this.reading.delete(seat);
  }

  /** The host's game's stand-in for a guest, the one their noises are put down to. */
  standInFor(seat: number) {
    return this.standIns.get(seat)?.player;
  }

  /** Each frame in the host's game: puts each guest's stand-in where they are, and sees to who it's after. */
  update(dt: number) {
    const { world } = this;
    // Everyone in the house right now, for what the house makes of what they do. Out at the car, they're not.
    let inside = world.isIndoors(world.player.position) ? 1 : 0;
    for (const [seat, { player, heart }] of this.standIns) {
      const pose = this.mirror.poseOf(seat);
      // Gone from the visit while hidden, their hiding place isn't kept taken.
      if (!pose) {
        if (player.hiding) this.followHiding(seat, player, undefined);
        continue;
      }
      player.follow(new Vector3(...pose.p), pose.yaw, pose.pitch, pose.down, pose.down > 0.3, pose.run, pose.light > 0);
      this.followHiding(seat, player, pose.h);
      if (world.isIndoors(player.position)) inside++;
      // Kept up whether or not it's after them. Its beats aren't sent: their own heart beats in their game, from the fright sent.
      const host = world.player;
      world.player = player;
      world.audio.elsewhere = () => {};
      try {
        heart.update(dt);
      } finally {
        world.player = host;
        world.audio.elsewhere = null;
      }
      // Where they keep to is theirs, for when it's after them.
      world.habits.keepTo(player, heart.isStill, dt);
    }
    this.sendJamming();
    world.company = Math.max(1, inside);
    this.sendNotes();
    // Not in the middle of something: a sighting, a search, a lure or its hand is for whoever it began for, to its end.
    const { ghost } = this;
    // Nor in the silence before a search: its signs were for them, and the search is to be in their room.
    // The trail and the cast shadow ride on the ghost's own position, aimed at whoever it's after, so they count too.
    if (ghost.sighting !== null || ghost.search || ghost.trail.isShowing || ghost.cast.isShowing || ghost.lure || ghost.hand || ghost.rhythm.isHushed || this.world.clock.time < this.until) return;
    this.choose();
  }

  /**
   * Who what the ghost is showing of itself was put on for, by seat: a guest's only if it began while the ghost was after them.
   * Anything else (the host's own photo, the reading) is the host's.
   */
  get sightingFor() {
    const sighting = this.ghost.sighting;
    if (sighting !== this.lastSighting) {
      this.lastSighting = sighting;
      this.shownFor = 0;
      if (sighting !== null) this.lastShown.set(0, this.world.clock.time);
    }
    return sighting === null ? 0 : this.shownFor;
  }

  /** Runs the ghost with the one it's after as its player. */
  asTarget(run: () => void, dt: number) {
    void this.sightingFor;
    const standIn = this.seat === 0 ? undefined : this.standIns.get(this.seat);
    const pose = this.mirror.poseOf(this.seat);
    // Come round elsewhere, or out of the house, they're out of its reach: it turns to someone else. Hidden, they aren't.
    if (!standIn || !pose || pose.gone) {
      if (this.seat !== 0) this.until = 0;
      this.seat = 0;
      run();
      // Begun for the host, it's the host's now: something put off for later as a guest, run before this was next asked,
      // took it for theirs, and it was drawn in their game and not the host's.
      void this.sightingFor;
      return;
    }
    this.as(this.seat, run);
  }

  /** Something a guest did in the host's game (a telephone they answered), run as them: their room, their heart. */
  asOfficer<T>(seat: number, run: () => T): T {
    return this.as(seat, run);
  }

  /**
   * Runs something as if this officer were the player. What it puts off for later (`clock.after`) is run as them too when it
   * comes, whoever the ghost is after by then: a sighting that ends in a few seconds ends for the one who saw it start.
   */
  private as<T>(seat: number, run: () => T): T {
    const standIn = this.standIns.get(seat);
    // No pose check: something put off for later stays theirs even if they've left since (`asTarget` checks for itself).
    if (!standIn || this.running !== 0) return run();
    const { world } = this;
    const { clock } = world;
    const [player, heart, lastNoise, after, sign, copying, lastNoted, notedCount] = [world.player, world.heart, world.lastNoise, clock.after, world.sign, world.audio.copying, world.lastNoted, world.notedCount];
    world.player = standIn.player;
    world.heart = standIn.heart;
    // Their number, and their voice for what it copies of them.
    world.sign = signOf(seat);
    world.audio.copying = seat;
    world.lastNoted = () => this.notedAt.get(seat) ?? null;
    world.notedCount = () => this.notedCount.get(seat) ?? 0;
    world.isHostsTurn = false;
    // Found, they go under in their own game.
    world.lost.elsewhere = () => together.send({ t: "me", to: seat, lost: true });
    // What covers other sounds for them is their own noise, not the host's.
    const theirs = (world.lastNoise = this.noises.get(seat) ?? { loudness: 0, time: 0 });
    world.audio.elsewhere = (name, args) => together.send({ t: "me", to: seat, sound: name, a: args });
    clock.after = (seconds, later) => after.call(clock, seconds, () => this.as(seat, later));
    this.running = seat;
    try {
      return run();
    } finally {
      if (this.ghost.sighting !== this.lastSighting) {
        this.lastSighting = this.ghost.sighting;
        this.shownFor = seat;
        if (this.ghost.sighting !== null) this.lastShown.set(seat, this.world.clock.time);
      }
      this.running = 0;
      world.player = player;
      world.heart = heart;
      world.sign = sign;
      world.audio.copying = copying;
      world.lastNoted = lastNoted;
      world.notedCount = notedCount;
      world.isHostsTurn = true;
      world.lost.elsewhere = null;
      // A noise made meanwhile (a door it slammed by them) covers what they hear, and stays theirs.
      if (world.lastNoise !== theirs) this.noises.set(seat, world.lastNoise);
      world.lastNoise = lastNoise;
      world.audio.elsewhere = null;
      clock.after = after;
    }
  }

  /**
   * Hidden in their game, they're hidden here: the ghost listens for them, looks in, and learns the place as it does the host's.
   * Gone in where it's waiting, it's there for them, and they're put out of it in their game.
   */
  private followHiding(seat: number, player: Player, h: number[] | undefined) {
    const spot = h ? this.world.hides[h[0]] : undefined;
    // Put out, they're out here at once, though their game takes a moment to say so: until it does (or they're in again), what it sends is old.
    const out = this.putOut.get(seat);
    if (out && (!h || out.spot !== spot || h[6] < out.age)) this.putOut.delete(seat);
    else if (out) return;
    const was = player.hiding instanceof HiddenElsewhere ? player.hiding : null;
    if (was && was.spot !== spot) this.leftHiding(seat, player, was);
    if (!h || !spot) return;
    if (!player.hiding) {
      const hidden: HiddenElsewhere = new HiddenElsewhere(spot, () => {
        together.send({ t: "me", to: seat, out: true });
        this.putOut.set(seat, { spot, age: hidden.age });
        if (player.hiding === hidden) this.leftHiding(seat, player, hidden);
      });
      player.hiding = hidden;
      hidden.noticed = this.as(seat, () => this.world.habits.notices(spot, player.position));
      // Somebody's in it already: the ghost, the child, or another officer.
      const host = this.world.player.hiding?.spot === spot;
      const guest = [...this.standIns].some(([other, s]) => other !== seat && s.player.hiding?.spot === spot);
      if (host || guest || this.as(seat, () => spot.isTaken(true))) return hidden.leave();
    }
    (player.hiding as HiddenElsewhere).follow(h, this.world.clock.time);
  }

  /** Out of it, as the host's own `Hiding.count` has it: it knows they hide there only if they stayed a while and it made them out. */
  private leftHiding(seat: number, player: Player, was: HiddenElsewhere) {
    player.hiding = null;
    if (was.age < COUNTS_AFTER) return;
    this.as(seat, () => this.world.habits.hid(was.spot, was.noticed || this.world.habits.notices(was.spot, player.position)));
  }

  /**
   * The ghost in each guest's set as in the host's: one channel, so it's in use for all of them at once, but how near the
   * ghost is is measured from where they are. Sent when it's changed enough to show, at most as often as the house is.
   */
  private sendJamming() {
    const { world } = this;
    if (world.clock.time < this.nextJam) return;
    this.nextJam = world.clock.time + JAM_EVERY;
    for (const seat of this.standIns.keys()) {
      const pose = this.mirror.poseOf(seat);
      const jam = pose && !pose.gone ? Math.round(this.as(seat, () => world.walkie.interferenceWith(this.isUsing(seat))) * 20) / 20 : 0;
      const was = this.jamSent.get(seat) ?? 0;
      if (jam === was) continue;
      this.jamSent.set(seat, jam);
      together.send({ t: "me", to: seat, jam });
    }
  }

  /** A guest's game says they made a noise: kept as their own, as loud as it was where they are. */
  heard(seat: number, loudness: number) {
    const last = this.noises.get(seat);
    const now = this.world.clock.time;
    if (!last || loudness > last.loudness * Math.exp(-(now - last.time) / NOISE_FADES)) this.noises.set(seat, { loudness, time: now });
  }

  private choose() {
    const { world } = this;
    const officers: { seat: number; at: Vector3; room: unknown; quiet: boolean }[] = [];
    const host = world.player;
    // Hidden counts: hiding is how they get through it, not a way out of being chosen (2026-12-01).
    if (host.enteredAt !== null && !host.isOut) officers.push({ seat: 0, at: host.position, room: host.room, quiet: !host.sprinting });
    for (const [seat, { player }] of this.standIns) {
      const pose = this.mirror.poseOf(seat);
      if (pose && !pose.gone && player.enteredAt !== null) officers.push({ seat, at: player.position, room: player.room, quiet: !pose.run });
    }
    this.until = world.clock.time + KEEPS_TO[0] + Math.random() * (KEEPS_TO[1] - KEEPS_TO[0]);
    if (officers.length < 2) {
      this.seat = officers[0]?.seat ?? 0;
      return;
    }
    let best = officers[0];
    let bestScore = -Infinity;
    for (const officer of officers) {
      const alone = officers.every((o) => o === officer || (o.room !== officer.room && Vector3.Distance(o.at, officer.at) > APART));
      const since = world.clock.time - (this.lastShown.get(officer.seat) ?? 0);
      const score = (alone ? ALONE : 0) + (officer.quiet ? QUIET : 0) + STARVED * Math.min(1, since / STARVES) + CHANCE * Math.random();
      if (score > bestScore) [best, bestScore] = [officer, score];
    }
    this.seat = best.seat;
  }

  /** The visit's over: what's still waiting goes now, as the host's notebook writes all of its own (`flush`). */
  flush() {
    this.sendNotes(true);
  }

  private sendNotes(all = false) {
    const now = this.world.clock.time;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const note = this.notes[i];
      if (note.doneAt === undefined && (note.ending.done?.() ?? true)) note.doneAt = now;
      if (!all && (note.doneAt === undefined || now < note.doneAt + (note.ending.after ?? 0))) continue;
      this.notes.splice(i, 1);
      // When it's written, as the host's own notebook dates its entries.
      this.notedAt.set(note.seat, now);
      if (isActivity(note.event as { kind: EntryKind })) this.notedCount.set(note.seat, (this.notedCount.get(note.seat) ?? 0) + 1);
      // Infinity doesn't survive being sent: it's what's always written.
      together.send({ t: "me", to: note.seat, note: { ...note.event, weight: Number.isFinite(note.event.weight) ? note.event.weight : -1 } });
    }
  }
}

/** A guest hidden in their game, as the host's has it: what the ghost goes by, from what their game sends. */
class HiddenElsewhere implements Hidden {
  age = 0;
  isIn = false;
  isHolding = false;
  breath = 0;
  strain = 0;
  breathedAt = 0;
  breathedIn = false;
  breaths = -1;
  noticed = false;
  readonly prompt = "";
  private isOut = false;

  constructor(
    readonly spot: HideSpot,
    private readonly putOut: () => void,
  ) {}

  follow([, isIn, breath, isHolding, breaths, breathedIn, age, strain]: number[], now: number) {
    Object.assign(this, { isIn: isIn === 1, breath, isHolding: isHolding === 1, age, strain });
    // A breath is when the host's game hears of it, which is near enough for something listening at the door.
    if (breaths !== this.breaths && this.breaths >= 0) [this.breathedAt, this.breathedIn] = [now, breathedIn === 1];
    this.breaths = breaths;
  }

  /** Found, they come out in their game, and its next word on them says so. */
  leave() {
    if (this.isOut) return;
    this.isOut = true;
    this.putOut();
  }

  letGo() {}
  holdBreath() {}
  stop() {}
  update() {
    return true;
  }
}
