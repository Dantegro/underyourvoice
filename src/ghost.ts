import { Vector3, type TransformNode } from "@babylonjs/core";
import { ACTIONS, type Action, type ActionName } from "./ghostActions";
import { lightIn, type Room } from "./house";
import type { Ending } from "./notebook";
import type { HouseWindow } from "./window";
import { vary } from "./vary";
import type { World } from "./world";

/** Something the ghost did, and what the player would write down if they noticed. Leave out `heard` if it's silent. */
export interface Omen {
  at: Vector3;
  seen?: () => string;
  heard?: () => string;
  ending: Ending;
}

export interface Temperament {
  name: "shy" | "playful" | "hostile";
  /** Metres per second. */
  speed: number;
  /** How often it acts; 1 is average. */
  activity: number;
  /** How drawn it is to the player: below 1 avoids them, above 1 seeks them out. */
  approach: number;
  /** 0..1: how nasty its actions are, and how fast it gets worked up. */
  aggression: number;
  /** Preferences between actions; anything unlisted is 1. */
  likes: Partial<Record<ActionName, number>>;
}

export const TEMPERAMENTS: Temperament[] = [
  {
    name: "shy",
    speed: 0.9,
    activity: 0.8,
    approach: 0.3,
    aggression: 0.15,
    likes: { footsteps: 1.6, knock: 1.4, throw: 0.4, flashlight: 0.5, appear: 0.6, watch: 1.5 },
  },
  {
    name: "playful",
    speed: 1.1,
    activity: 1.2,
    approach: 2,
    aggression: 0.35,
    likes: { throw: 1.8, radio: 1.6, lights: 1.4, knock: 1.3, curtain: 1.5, appear: 0.8 },
  },
  {
    name: "hostile",
    speed: 1.4,
    activity: 1,
    approach: 2.5,
    aggression: 0.9,
    likes: { door: 1.6, flashlight: 1.6, throw: 1.4, window: 1.4, appear: 1.5, knock: 0.7 },
  },
];

const GRACE = 20;
/** After acting it usually holds off for a few seconds, but now and then it may act again right away. */
const PILE_UP_CHANCE = 0.15;
const MIN_PAUSE = 2;
const MAX_PAUSE = 5;
const QUIET_BELOW = 0.2;
const PRESSURE_DECAY = 1 / 40;
const STEP_LENGTH = 0.7;
const MAX_REFUSALS = 2;

/** Once dispatch has warned of something in a room, how much likelier the ghost is to go there, and to do it. */
const TEMPTED_FOR = 180;
const TEMPTED_TO_GO = 1.3;
const TEMPTED_TO_ACT = 1.5;

/** Seeing something well enough to be sure of it. Cosine of the angle from the middle of the view. */
const SURE_FACING = 0.92;
const SURE_WITHIN = 7;
/** Seconds a figure stays in the corner of the player's eye before it's gone, leaving them unsure. */
const GLIMPSE = 1.2;

/**
 * A ghost that lives in the house. It always has a real position and only acts on things near it.
 * `agitation` is how worked up it is. `pressure` is how much the player has been through lately: when it fills up,
 * the ghost goes quiet until it drains, so there are lulls between bursts of activity.
 */
export class Ghost {
  readonly position = new Vector3();
  readonly favorite: Room;
  agitation = 0;
  pressure = 0;
  quiet = false;
  manifested = false;
  /** Debug overlay data. */
  readonly history: string[] = [];
  lastScores: { name: string; score: number }[] = [];

  private started = 0;
  private path: Vector3[] = [];
  private audible = false;
  private stepped = 0;
  private dwell = 5;
  private nextDecision = 0;
  private readyAt = new Map<ActionName, number>();
  private seenFor = 0;
  private glimpsedFor = 0;
  /** When it was last in each room. */
  readonly lastIn = new Map<Room, number>();
  private temptations = new Map<Room, { action: ActionName; until: number }>();
  /** Things still happening that the player hasn't noticed, and might yet turn and see. */
  private unnoticed: { kind: Exclude<ActionName, "appear" | "watch">; omen: Omen; room: Room; cost: number; until: number }[] = [];
  private manifestAge = 0;
  /** The window it's showing itself outside of, if any. */
  private watching: HouseWindow | null = null;
  private refusals = 0;
  holdingExitUntil = 0;

  constructor(
    readonly world: World,
    private figure: TransformNode,
    readonly temperament: Temperament = TEMPERAMENTS[Math.floor(Math.random() * TEMPERAMENTS.length)],
  ) {
    const choices = world.rooms.filter((r) => r.name !== "hallway" && r.name !== "back hall");
    this.favorite = choices[Math.floor(Math.random() * choices.length)];
    this.position.copyFrom(this.favorite.randomPoint());
    world.onNoise.add(({ at, loudness }) => this.hear(at, loudness));
  }

  get room() {
    return this.world.roomAt(this.position);
  }

  get playerDistance() {
    const p = this.world.player.position;
    return Math.hypot(p.x - this.position.x, p.z - this.position.z);
  }

  get playerInRoom() {
    return this.world.player.room === this.room;
  }

  /** Darkness emboldens it; a lit room holds it back. */
  get boldness() {
    const dark = this.room.lit ? 0.4 : 1;
    return this.world.player.flashlightOn ? dark : dark * 1.4;
  }

  get isWalkingAloud() {
    return this.audible && this.isMoving;
  }

  get isMoving() {
    return this.path.length > 0;
  }

  /** Head height at its position. */
  get head() {
    return new Vector3(this.position.x, 1.6, this.position.z);
  }

  update(dt: number) {
    const { player, clock } = this.world;
    if (player.enteredAt === null) {
      // The visit starts when they come in.
      this.started = clock.time;
      this.nextDecision = this.started + GRACE;
    }
    this.updateMood(dt);
    this.updateUnnoticed();
    if (this.manifested) {
      this.updateManifestation(dt);
      return;
    }
    this.move(dt);
    this.lastIn.set(this.room, clock.time);
    if (clock.time >= this.nextDecision) this.decide();
  }

  walkTo(room: Room, audible = false) {
    this.path = this.route(room);
    this.audible = audible;
    this.stepped = 0;
  }

  /** Nudges it toward doing something in a room. It may well not. */
  tempt(room: Room, action: ActionName) {
    this.temptations.set(room, { action, until: this.world.clock.time + TEMPTED_FOR });
  }

  private temptationIn(room: Room) {
    const temptation = this.temptations.get(room);
    return temptation && this.world.clock.time < temptation.until ? temptation.action : null;
  }

  pickDestination() {
    const weights = this.world.rooms.map((room) => {
      if (room === this.room) return 0;
      let w = room === this.favorite ? 3 : 1;
      const tempted = this.temptationIn(room) !== null;
      if (tempted) w *= TEMPTED_TO_GO;
      if (room.lit) w *= 0.5;
      // Enough to bring even a shy one in, despite the player.
      const { approach } = this.temperament;
      if (room === this.world.player.room) w *= tempted ? Math.max(1.5, approach * (0.5 + this.agitation)) : approach * (0.5 + this.agitation);
      return w;
    });
    return weighted(this.world.rooms, weights) ?? this.favorite;
  }

  /** An angry enough ghost holds the front door shut for a while when the player tries to leave. */
  refusesExit() {
    const now = this.world.clock.time;
    if (now < this.holdingExitUntil) return true;
    if (this.refusals >= MAX_REFUSALS || Math.random() > this.temperament.aggression * this.agitation) return false;
    this.refusals++;
    this.holdingExitUntil = now + 6 + Math.random() * 6;
    if (!this.manifested) this.walkTo(this.world.house.rooms.hallway, true);
    return true;
  }

  /** The player could see it through the window if it stood outside. */
  canWatchThrough(window: HouseWindow) {
    const { player } = this.world;
    const distance = Vector3.Distance(player.position, window.center);
    return window.curtain.isOpen && distance > 1.5 && distance < 8 && player.hasLineOfSight(window.outside);
  }

  /** Shows itself where it is, or just outside a window. */
  manifest(outsideOf: HouseWindow | null = null) {
    this.manifested = true;
    this.watching = outsideOf;
    this.seenFor = 0;
    this.glimpsedFor = 0;
    this.manifestAge = 0;
    this.path = [];
    this.figure.position.copyFrom(this.position);
    if (outsideOf) this.figure.position.set(outsideOf.outside.x, -0.15, outsideOf.outside.z);
    const room = outsideOf ? null : this.room;
    for (const mesh of this.figure.getChildMeshes()) lightIn(room, this.world.rooms, mesh);
    this.facePlayer();
    this.figure.setEnabled(true);
  }

  private updateMood(dt: number) {
    const { aggression } = this.temperament;
    let change = -0.006;
    if (this.world.player.room === this.favorite) change = 0.008 + 0.01 * aggression;
    else if (this.playerInRoom) change = 0.006 * aggression;
    // It never fully settles: the longer the visit, the higher the floor.
    const floor = Math.min(0.4, (this.world.clock.time - this.started) / 600);
    this.agitation = Math.min(1, Math.max(floor, this.agitation + change * dt));

    this.pressure = Math.max(0, this.pressure - PRESSURE_DECAY * dt);
    if (this.pressure >= 1) this.quiet = true;
    else if (this.pressure < QUIET_BELOW) this.quiet = false;
  }

  private hear(at: Vector3, loudness: number) {
    const distance = Vector3.Distance(at, this.position);
    const heard = loudness / (1 + distance / 5);
    if (heard < 0.1) return;
    this.agitation = Math.min(1, this.agitation + heard * (0.04 + 0.08 * this.temperament.aggression));
    if (this.manifested || Math.random() > heard * 1.5) return;
    const room = this.world.roomAt(at);
    if (this.temperament.approach >= 1) this.walkTo(room);
    else if (room === this.room) this.walkTo(this.pickDestination());
  }

  private move(dt: number) {
    // A shy ghost won't stay in the beam.
    if (!this.isMoving && this.temperament.approach < 1 && this.playerDistance < 5 && this.world.player.isLighting(this.head)) {
      this.walkTo(this.pickDestination());
    }

    if (!this.isMoving) {
      this.dwell -= dt;
      if (this.dwell <= 0) this.walkTo(this.pickDestination());
      return;
    }

    let left = this.temperament.speed * (1 + this.agitation * 0.5) * dt;
    while (left > 0 && this.path.length > 0) {
      const toNext = this.path[0].subtract(this.position);
      const distance = toNext.length();
      if (distance > left) {
        this.position.addInPlace(toNext.scale(left / distance));
        this.stepped += left;
        break;
      }
      this.position.copyFrom(this.path[0]);
      this.path.shift();
      this.stepped += distance;
      left -= distance;
    }
    if (this.stepped >= STEP_LENGTH) {
      this.stepped = 0;
      if (this.audible) this.world.audio.ghostStep(this.position);
    }
    if (!this.isMoving) {
      this.audible = false;
      this.dwell = (8 + Math.random() * 12) / (1 + this.agitation);
    }
  }

  private decide() {
    const now = this.world.clock.time;
    const interval = 9 - 4.5 * this.agitation;
    this.nextDecision = now + (interval * (0.6 + Math.random() * 0.8)) / this.temperament.activity;
    if (this.quiet) return;

    const temptation = this.temptationIn(this.room);
    const scores = ACTIONS.map((action) => {
      if (now < (this.readyAt.get(action.name) ?? 0)) return 0;
      const tempted = action.name === temptation ? TEMPTED_TO_ACT : 1;
      return action.score(this) * (this.temperament.likes[action.name] ?? 1) * this.boldness * tempted;
    });
    // Sometimes it just waits, less so when agitated.
    const idle = 2.5 * (1 - 0.6 * this.agitation);
    this.lastScores = ACTIONS.map((a, i) => ({ name: a.name, score: scores[i] }));
    const choice = weighted<Action | null>([...ACTIONS, null], [...scores, idle]);
    if (!choice) return;
    this.perform(choice);
    if (Math.random() < PILE_UP_CHANCE) this.nextDecision = now + 1 + Math.random() * 2.5;
    else this.nextDecision += MIN_PAUSE + Math.random() * (MAX_PAUSE - MIN_PAUSE);
  }

  private perform(action: Action) {
    this.readyAt.set(action.name, this.world.clock.time + action.cooldown);
    this.history.unshift(`${this.world.clock.time.toFixed(0)}s ${action.name} (${this.room.name})`);
    this.history.length = Math.min(this.history.length, 6);
    const omen = action.run(this);
    const { room } = this;
    const noticed = this.witness(action.name, omen, room);
    // Things the player missed barely count toward how much they've been through.
    this.pressure += action.cost * (noticed ? 1 : 0.4);
    if (noticed) this.world.heart.frighten(action.cost);
    else if (omen?.seen && action.name !== "appear" && action.name !== "watch") {
      const until = this.world.clock.time + (omen.ending.after ?? 0);
      this.unnoticed.push({ kind: action.name, omen, room, cost: action.cost, until });
    }
  }

  /** Writes the omen down if the player saw or heard it. Something half-seen or drowned out goes unwritten. */
  private witness(kind: ActionName, omen: Omen | null, room: Room) {
    // Showing itself is written down by updateManifestation, if the player sees it.
    if (!omen || kind === "appear" || kind === "watch") return false;
    let note: string | undefined;
    if (omen.seen && this.isSeenClearly(omen.at)) note = omen.seen();
    else if (omen.heard && this.world.canHear(omen.at)) note = omen.heard();
    if (note) this.world.notebook.addOnceOver({ text: note, kind, room: room.name }, omen.ending);
    return note !== undefined;
  }

  /** Lit, close enough and near enough to the middle of the view to be sure of. */
  private isSeenClearly(at: Vector3) {
    const { world } = this;
    const { player } = world;
    if (Vector3.Distance(player.position, at) > SURE_WITHIN || !player.isFacing(at, SURE_FACING)) return false;
    return (world.roomAt(at).lit || player.isLighting(at)) && player.canSee(at);
  }

  /** The player may turn and catch something before it's over. */
  private updateUnnoticed() {
    this.unnoticed = this.unnoticed.filter(({ kind, omen, room, cost, until }) => {
      if (this.isSeenClearly(omen.at)) {
        this.world.notebook.addOnceOver({ text: omen.seen!(), kind, room: room.name }, omen.ending);
        this.world.heart.frighten(cost);
        return false;
      }
      return omen.ending.done ? !omen.ending.done() : this.world.clock.time < until;
    });
  }

  private updateManifestation(dt: number) {
    const { player, audio } = this.world;
    this.manifestAge += dt;
    this.facePlayer();

    const { watching } = this;
    // Outside, the sky behind is enough to make it out.
    const visible = watching
      ? watching.curtain.isOpen && player.canSee(watching.outside)
      : player.canSee(this.head) && (this.room.lit || player.isLighting(this.head));
    const target = watching?.outside ?? this.head;
    if (visible && !player.isFacing(target, SURE_FACING) && this.seenFor === 0) {
      this.glimpsedFor += dt;
    } else if (visible) {
      if (this.seenFor === 0) {
        audio.sting();
        const room = this.room.name;
        const where = watching ? `outside the ${room} window` : `in the ${room}`;
        const text = vary("note figure", [
          `Saw a figure ${where}`,
          `Someone was standing ${where}`,
          `There was somebody ${where}`,
          `Saw someone ${where}. Too tall`,
        ]);
        const sighting = { text, kind: "figure" as const, room };
        this.world.notebook.addOnceOver(sighting, { done: () => !this.manifested, after: 1 });
        this.world.heart.frighten(1);
        this.pressure += 0.5;
      }
      this.seenFor += dt;
    }
    const distance = Vector3.Distance(player.position, target);
    const patience = 0.6 + 0.8 * this.temperament.aggression;
    if (this.seenFor > patience || this.glimpsedFor > GLIMPSE || this.manifestAge > 12 || distance < 1.6) this.vanish();
  }

  private vanish() {
    if (this.seenFor > 0) this.world.player.flicker.start(0.5, 0.3);
    this.manifested = false;
    this.figure.setEnabled(false);
    this.agitation = Math.max(0, this.agitation - 0.35);
    this.walkTo(this.pickDestination());
  }

  private facePlayer() {
    const p = this.world.player.position;
    const at = this.figure.position;
    this.figure.rotation.y = Math.atan2(p.x - at.x, p.z - at.z);
  }

  /** Waypoints through doorways to a random spot in the room. */
  private route(target: Room) {
    const { links } = this.world.house;
    const cameFrom = new Map<Room, { room: Room; via: Vector3 } | null>([[this.room, null]]);
    const queue = [this.room];
    for (let room = queue.shift(); room && room !== target; room = queue.shift()) {
      for (const link of links) {
        if (!link.rooms.includes(room)) continue;
        const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
        if (cameFrom.has(next)) continue;
        cameFrom.set(next, { room, via: link.point });
        queue.push(next);
      }
    }
    const path = [target.randomPoint()];
    for (let step = cameFrom.get(target); step; step = cameFrom.get(step.room)) path.unshift(step.via);
    return path;
  }
}

function weighted<T>(options: T[], weights: number[]): T | null {
  let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    pick -= weights[i];
    if (weights[i] > 0 && pick <= 0) return options[i];
  }
  return null;
}
