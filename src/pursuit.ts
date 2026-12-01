import { Mesh, Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import { Heart } from "./heart";
import type { Mirror } from "./mirror";
import type { Ending, Event } from "./notebook";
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
  /** Each guest's own last noise, which covers what else they'd hear as the host's does for them. */
  private readonly noises = new Map<number, { loudness: number; time: number }>();
  /** Notes for a guest, written once what they're about is over, as the host's notebook does. */
  private readonly notes: { seat: number; event: Event; ending: Ending; doneAt?: number }[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
    private mirror: Mirror,
    seats: number,
  ) {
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
      if (!pose) continue;
      player.follow(new Vector3(...pose.p), pose.yaw, pose.pitch, pose.down, pose.down > 0.3, pose.run, pose.light > 0);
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
    }
    world.company = Math.max(1, inside);
    this.sendNotes();
    // Not in the middle of something: a sighting is for whoever it was put on for, to its end.
    if (this.ghost.sighting !== null || this.world.clock.time < this.until) return;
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
    // Hidden or out of the house, they're out of its reach: it turns to someone else.
    if (!standIn || !pose || pose.gone) {
      if (this.seat !== 0) this.until = 0;
      this.seat = 0;
      return run();
    }
    this.as(this.seat, run);
  }

  /**
   * Runs something as if this officer were the player. What it puts off for later (`clock.after`) is run as them too when it
   * comes, whoever the ghost is after by then: a sighting that ends in a few seconds ends for the one who saw it start.
   */
  private as(seat: number, run: () => void) {
    const standIn = this.standIns.get(seat);
    // No pose check: something put off for later stays theirs even if they've left since (`asTarget` checks for itself).
    if (!standIn || this.running !== 0) return run();
    const { world } = this;
    const { clock } = world;
    const [player, heart, lastNoise, after] = [world.player, world.heart, world.lastNoise, clock.after];
    world.player = standIn.player;
    world.heart = standIn.heart;
    // Found, they go under in their own game.
    world.lost.elsewhere = () => together.send({ t: "me", to: seat, lost: true });
    // What covers other sounds for them is their own noise, not the host's.
    const theirs = (world.lastNoise = this.noises.get(seat) ?? { loudness: 0, time: 0 });
    world.audio.elsewhere = (name, args) => together.send({ t: "me", to: seat, sound: name, a: args });
    clock.after = (seconds, later) => after.call(clock, seconds, () => this.as(seat, later));
    this.running = seat;
    try {
      run();
    } finally {
      if (this.ghost.sighting !== this.lastSighting) {
        this.lastSighting = this.ghost.sighting;
        this.shownFor = seat;
        if (this.ghost.sighting !== null) this.lastShown.set(seat, this.world.clock.time);
      }
      this.running = 0;
      world.player = player;
      world.heart = heart;
      world.lost.elsewhere = null;
      // A noise made meanwhile (a door it slammed by them) covers what they hear, and stays theirs.
      if (world.lastNoise !== theirs) this.noises.set(seat, world.lastNoise);
      world.lastNoise = lastNoise;
      world.audio.elsewhere = null;
      clock.after = after;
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
    if (host.enteredAt !== null && !host.hiding && !host.isOut) officers.push({ seat: 0, at: host.position, room: host.room, quiet: !host.sprinting });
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
      // Infinity doesn't survive being sent: it's what's always written.
      together.send({ t: "me", to: note.seat, note: { ...note.event, weight: Number.isFinite(note.event.weight) ? note.event.weight : -1 } });
    }
  }
}
