import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Room } from "./house";
import type { Happening } from "./past";
import type { World } from "./world";

/**
 * What it's after with the player just now: left alone in its rooms, them gone from the house, to be noticed, them away from the
 * spot they keep to, or to hurt them. Its mood says how it goes about it, and this says what for: which door, which lamp, and
 * where it goes. It's a request, and the player answers it by what they do. Doing as it wants settles it; going against it, it
 * insists, more and more.
 */
type AimName = "alone" | "out" | "noticed" | "dislodge" | "hurt";

interface Aim {
  /** What it does more of for it. Anything left out is 1. */
  leans: Partial<Record<ActionName, number>>;
  /** How much likelier it is to go to a room for it. */
  draws(g: Ghost, room: Room): number;
  /** 1 while they go against it, -1 while they do as it wants, 0 neither. */
  defied(g: Ghost): number;
}

/** Seconds an aim lasts before it's thought over, unless something calls for another sooner. */
const LASTS = [50, 110];
/** How fast it comes to insist, per second of being gone against, and to let it go, per second of being heeded. */
const INSISTS = 0.02;
const EASES = 0.05;
/** Heeded once it had come to insist this much, it's what it wanted: it settles, by this much. */
const WORKED_AT = 0.3;
const SETTLES = 0.25;
/** Seconds since they last noticed anything for it to feel ignored, and under which they've noticed it. */
const IGNORED_AFTER = 60;
const NOTICED_WITHIN = 25;
/** Metres from the front door that count as leaving. */
const BY_THE_DOOR = 4;
/** How worked up it has to be to want to hurt them, and from what stage. */
const HURTS_ABOVE = 0.55;
const HURTS_FROM = 2;

/** What's after what, by what happened: it goes with what it wants, never against it. Anything left out is a little. */
const BY_PAST: Record<Happening, Partial<Record<AimName, number>>> = {
  fire: { alone: 1.5, out: 0.8, noticed: 0.4 },
  drowned: { alone: 1.2, noticed: 0.8, out: 0.5 },
  "shut away": { alone: 1.5, noticed: 0.6, out: 0.3 },
  vanished: { noticed: 2, alone: 0.5 },
  killed: { noticed: 1.2, out: 1, alone: 0.6 },
  // It wants them to stay, so it never wants them out.
  left: { noticed: 1.5, alone: 0.6, out: 0 },
};
const BY_HAUNTING: Record<string, Partial<Record<AimName, number>>> = {
  grieving: { alone: 1.6, noticed: 1.2 },
  unaware: { out: 1.5, alone: 1.4, noticed: 0.7 },
  unfinished: { noticed: 2, out: 0.7 },
  // It wants them to know it's there, and seldom wants them gone: somebody has to sign for it.
  spiteful: { noticed: 2, alone: 0.4, out: 0.4 },
};
const A_LITTLE = 0.2;

/** Its own rooms: its favourite, and where it happened. */
export const itsRooms = ({ favorite, world }: Ghost) => [favorite, world.past.place];
const isNext = (world: World, a: Room, b: Room) => a !== b && world.house.links.some((l) => l.rooms.includes(a) && l.rooms.includes(b));
/** A room they can see into from where they are, through an open way. */
export const isInView = ({ world }: Ghost, room: Room) => {
  const { player, house } = world;
  return house.links.some((l) => l.rooms.includes(room) && l.rooms.includes(player.room) && player.isFacing(l.point, 0.5) && player.hasLineOfSight(new Vector3(l.point.x, 1.2, l.point.z)));
};

const AIMS: Record<AimName, Aim> = {
  alone: {
    leans: { door: 1.6, lights: 1.4, cast: 1.3, footsteps: 1.3, knock: 1.3, whisper: 1.2, scratch: 1.2, creep: 0.5, gape: 0.4, appear: 0.8, watch: 0.8 },
    // It keeps to its own rooms, and comes to them in there.
    draws: (g, room) => (itsRooms(g).includes(room) ? 2.5 : 1),
    defied: (g) => {
      const { player } = g.world;
      const mine = itsRooms(g);
      if (mine.includes(player.room)) return 1;
      return mine.some((r) => isNext(g.world, r, player.room)) ? 0.2 : -1;
    },
  },
  out: {
    leans: { door: 1.5, lights: 1.5, footsteps: 1.4, creep: 1.4, gape: 1.5, latch: 0.1, "shut in": 0.1 },
    // Where they are, to push, and the hall, to show the way.
    draws: ({ world }, room) => (room === world.player.room ? 2 : room === world.house.rooms.hallway ? 1.5 : 1),
    defied: ({ world }) => {
      const { player, frontDoor, house } = world;
      if (!world.isIndoors(player.position)) return -1;
      if (Math.hypot(player.position.x - frontDoor.center.x, player.position.z - frontDoor.center.z) < BY_THE_DOOR) return -1;
      return player.room === house.rooms.hallway ? 0 : 0.4;
    },
  },
  noticed: {
    leans: { creep: 1.5, knock: 1.4, lights: 1.4, cast: 1.4, play: 1.4, ring: 1.4, peek: 1.3, afar: 1.3, mimic: 1.3, reply: 1.3, roll: 1.3 },
    draws: ({ world }, room) => (isNext(world, room, world.player.room) ? 1.5 : 1),
    defied: ({ world }) => {
      const last = world.lastNoted() ?? world.player.enteredAt ?? 0;
      const since = world.clock.time - last;
      return since > IGNORED_AFTER ? 1 : since < NOTICED_WITHIN ? -1 : 0;
    },
  },
  dislodge: {
    // Or it calls them away from it, in dispatch's voice or their own, and their light goes.
    leans: { unsettle: 3, lights: 1.8, knock: 1.6, scratch: 1.5, door: 1.3, window: 1.4, veil: 2, lure: 1.8, call: 1.4, flashlight: 1.6 },
    // Their room, whatever they're watching, and the other side of their walls.
    draws: (g, room) => (room === g.world.player.room ? 3 : isInView(g, room) ? 2 : isNext(g.world, room, g.world.player.room) ? 2 : 1),
    defied: ({ world }) => (world.habits.camp ? 1 : -1),
  },
  hurt: {
    leans: { door: 1.6, throw: 1.6, flashlight: 1.5, snap: 1.3 },
    draws: ({ world }, room) => (room === world.player.room || isNext(world, room, world.player.room) ? 2 : 1),
    defied: () => 0,
  },
};

export class Purpose {
  /** Null before it has noticed them: it's going about its own business. */
  name: AimName | null = null;
  /** 0..1, how much it has come to insist. */
  insistence = 0;
  private until = 0;
  /** It has been gone against since it was last heeded, for telling when it gets its way. */
  private wasDefied = false;
  /** The camp it last knew of, for each officer: together, whoever it's after is the player. */
  private camps = new WeakMap<object, object | null>();

  constructor(private ghost: Ghost) {}

  private get aim() {
    return this.name ? AIMS[this.name] : null;
  }

  /** What it does more of, insisting harder the longer it's been gone against. */
  leans(name: ActionName) {
    const lean = this.aim?.leans[name] ?? 1;
    return lean > 1 ? lean ** (1 + this.insistence) : lean;
  }

  draws(room: Room) {
    return this.aim ? this.aim.draws(this.ghost, room) ** (1 + 0.5 * this.insistence) : 1;
  }

  /** As in `Aim`, for its mood. */
  get defied() {
    return this.aim?.defied(this.ghost) ?? 0;
  }

  update(dt: number) {
    const g = this.ghost;
    const { clock, hold, habits } = g.world;
    const now = clock.time;
    if (hold.stage === 0) {
      this.name = null;
      return;
    }
    // Some things can't wait for it to think it over.
    const wantsToHurt = g.agitation > HURTS_ABOVE && hold.stage >= HURTS_FROM && g.haunting.aggression >= 0.5;
    // Camping somewhere, or back at a spot it was camped on before, it wants them off it before anything else.
    const camp = habits.camp;
    const newCamp = camp !== null && camp !== (this.camps.get(g.world.player) ?? null);
    this.camps.set(g.world.player, camp);
    // Not over wanting to hurt them, which it has come to on its own.
    if (newCamp && camp) g.world.taken.learned("camped");
    if (newCamp && this.name !== "hurt") this.take("dislodge");
    else if (now >= this.until || !this.name) this.choose();
    // Only a change to hurting them: re-rolling to another aim would throw away how much it has come to insist.
    else if (wantsToHurt && this.name !== "hurt" && Math.random() < dt / 10) this.choose("hurt");
    const defied = this.defied;
    if (defied > 0) {
      this.insistence = Math.min(1, this.insistence + INSISTS * defied * dt);
      this.wasDefied = true;
    } else if (defied < 0) {
      // Done as it wanted, after it had to insist: that's what it was after.
      if (this.wasDefied && this.insistence > WORKED_AT) g.agitation = Math.max(0, g.agitation - SETTLES);
      // Giving way to it in the silence before it looks for them is enough: it lets them be.
      if (this.wasDefied) g.rhythm.averted();
      this.wasDefied = false;
      this.insistence = Math.max(0, this.insistence - EASES * dt);
      // Off their spot, there's nothing more to it.
      if (this.name === "dislodge") this.until = Math.min(this.until, now + 10);
    }
  }

  /** Thinks it over. With `onlyIf`, anything else it would choose leaves it as it was. */
  private choose(onlyIf?: AimName) {
    const g = this.ghost;
    const { past, habits, hold } = g.world;
    const weight = (name: AimName) => {
      if (name === "dislodge") return habits.camp ? 4 : 0;
      if (name === "hurt") return g.agitation > HURTS_ABOVE && hold.stage >= HURTS_FROM && g.haunting.aggression >= 0.5 ? 3 * g.haunting.aggression * g.agitation : 0;
      const byPast = BY_PAST[past.happening][name] ?? A_LITTLE;
      return byPast * (BY_HAUNTING[g.haunting.name]?.[name] ?? 1);
    };
    const names: AimName[] = ["alone", "out", "noticed", "dislodge", "hurt"];
    const weights = names.map(weight);
    let left = Math.random() * weights.reduce((a, b) => a + b, 0);
    const chosen = names[Math.max(0, weights.findIndex((w) => (left -= w) <= 0))];
    if (onlyIf && chosen !== onlyIf) return;
    this.take(chosen);
  }

  private take(chosen: AimName) {
    const now = this.ghost.world.clock.time;
    this.until = now + LASTS[0] + Math.random() * (LASTS[1] - LASTS[0]);
    if (chosen !== this.name) {
      this.insistence = 0;
      this.wasDefied = false;
    }
    this.name = chosen;
  }
}
