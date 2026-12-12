import { Vector3 } from "./babylon";
import type { Ghost, Omen } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { Link, Room } from "./house";
import { itsRooms } from "./aims";
import { vary, the } from "./vary";
import type { World } from "./world";

/**
 * What a build is going toward (2026-11-29). It used to pick each thing out of all it could do, so however much meaning went
 * into the odds, what came out was a shuffle. Now a build may follow one thread: what it does leans to the thread's few things,
 * and where it goes and what it does next follows from where they are and what they did. Nothing's a sequence: steps are
 * chosen as they come, any may come to nothing, a fifth of threads are dropped partway, and a build may have none.
 *
 * - `business`: going about the house as it did, in its own rooms, for them to catch it at.
 * - `coming`: to where they are, room by room along the way, heard, and stopping outside. What comes then is what they did.
 * - `leading`: always from the next room on toward where it happened, going on as they follow. What's there, is there.
 * - `testing`: something small next door; if they answer it, the same again nearer; if they don't, it's at their back.
 * - `keeping`: its aim, insisted on (`aims.ts`): doors and lamps, kept to.
 *
 * It's always really where the sounds are: it walks there.
 */
export type ThreadKind = "business" | "coming" | "leading" | "testing" | "keeping";

/** How likely each is, by why it's still here, once it has noticed them. `keeping` only with an aim to keep to. */
const BY_HAUNTING: Record<string, Record<ThreadKind, number>> = {
  grieving: { business: 0.9, leading: 1.3, testing: 0.8, coming: 0.5, keeping: 0.8 },
  unaware: { business: 1.6, leading: 0.4, testing: 0.6, coming: 0.7, keeping: 1.2 },
  unfinished: { business: 0.4, leading: 1.5, testing: 1, coming: 1.3, keeping: 0.5 },
  spiteful: { business: 0.3, leading: 0.5, testing: 1.5, coming: 1.4, keeping: 0.6 },
};
/** A build with no thread at all, as it all used to be: before it has noticed them, and seldom after (2026-12-05). */
const NONE = 0.6;
const NONE_NOTICED = 0.1;
/**
 * Once it has noticed them, going about its business is less of what it does: measured, directed threads (coming, leading,
 * testing, keeping) were 0 to 20% of what it did, and the rest a shuffle.
 */
const BUSINESS_NOTICED = 0.6;
/** Seconds after one thread is done before the next begins, while something's building. */
const NEXT_THREAD = [6, 14];
/** Seconds a thread that's going somewhere is let run on into a lull, to come to what it was coming to. */
const RUNS_ON = 40;
/** How often one is dropped partway, and when. */
const DROPPED = 0.2;
const DROPPED_AFTER = [8, 30];
/** What it does more of along a thread, and how much less of everything else: about two thirds of what it does is the thread's. */
// 1.8 and 0.55 until 2026-12-05, when what it did off a thread was still most of it.
const ON_THREAD = 3;
const OFF_THREAD = 0.3;
const POOLS: Record<ThreadKind, ActionName[]> = {
  business: ["rummage", "water", "play", "rock", "ring", "lights", "footsteps", "radio", "curtain", "routine", "cross", "afar", "sway", "creep", "phone"],
  coming: ["door", "knock", "scratch", "creep", "cast", "peek", "follow", "near", "echo"],
  leading: ["creep", "crack", "knock", "ring", "roll", "cast", "afar", "cross", "gape"],
  testing: ["scratch", "knock", "whisper", "echo", "creep", "shadow", "corner", "peek", "unsettle"],
  keeping: ["door", "lights", "footsteps", "knock", "creep", "gape", "shadow", "cast"],
};
/**
 * What of a thread's own breaks a silence: heard through a wall. Its shadow or a door eased a crack are only for somebody
 * looking, and measured, a silence broken by them went on to 80 to 146 s for one who kept to a room.
 */
const HEARD: ActionName[] = ["footsteps", "knock", "door", "scratch", "whisper", "ring", "echo"];
/** How much likelier it is to go to its own rooms going about its business, and to where it keeps them out of. */
const ITS_ROOMS = 3;
/** Seconds it stops in each room on its way to them, and waits outside before what comes. */
const STOPS_ON_WAY = [2.5, 6];
const WAITS_OUTSIDE = [1.5, 4];
/** Metres back from the doorway it stands, on its side. */
const OUTSIDE = 1;
/** Times it follows them on to another room, before it's lost them. */
const RETARGETS = 3;
/** Seconds it waits for them to come, leading, before it calls again, and then gives up. */
const LEAD_WAITS = 18;
/** Metres they have to come within of it, leading, for it to go on. */
const COME_WITHIN = 5;
/** Testing: seconds it waits for an answer, how squarely they have to turn to it (cosine), and how much nearer they have to come. */
const ANSWER_WITHIN = 4.5;
const TURNS_TO = 0.85;
const COMES_NEARER = 1.5;
/** Metres behind them it comes to, unheard, when they don't answer. */
const AT_THEIR_BACK = 1.3;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

const centre = (room: Room) => new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);

function pick<T>(weights: [T, number][]): T | null {
  let roll = Math.random() * weights.reduce((a, [, w]) => a + w, 0);
  for (const [option, w] of weights) if (w > 0 && (roll -= w) <= 0) return option;
  return null;
}

interface Thread {
  kind: ThreadKind;
  dropAt: number;
  /** Rooms it's going by, `coming` and `leading`. */
  target: Room | null;
  /** How far along: steps taken, testing; the room it's got to, leading. */
  step: number;
  /** When it's to do the next thing, or give up waiting. */
  at: number;
  /** Where its last sound was, and where they were then, testing. */
  sound: Vector3 | null;
  from: Vector3 | null;
  soundAt: number;
  wasFacing: boolean;
  retargets: number;
  calledAgain: boolean;
  /** It's going to its next place, and does nothing else on the way. */
  going: Vector3 | null;
  done: boolean;
}

export class Threads {
  private thread: Thread | null = null;
  /** The step being done through the "thread" action, for its note. */
  private step: (() => Omen | null) | null = null;
  /** When they last made a noise it could hear. */
  private heardAt = -Infinity;
  /** When the next thread begins, one having come to its end while something's still building. */
  private nextAt = Infinity;
  /** What it did along threads lately, for the overlay and for checking. */
  readonly trace: string[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  get kind() {
    return this.thread && !this.thread.done ? this.thread.kind : null;
  }

  /** A build has begun, or what it was doing has come to an end: it may be going somewhere. `going`: only somewhere, after them. */
  begin(going = false) {
    const { hold } = this.world;
    const g = this.ghost;
    const aim = g.purpose.name;
    const likes = BY_HAUNTING[g.haunting.name] ?? BY_HAUNTING.grieving;
    // Before it has noticed them it can only be going about its own business.
    const options: [ThreadKind | null, number][] =
      hold.stage === 0
        ? [["business", 1], [null, NONE]]
        : [
            ["business", going ? 0 : likes.business * BUSINESS_NOTICED],
            ["coming", likes.coming],
            ["leading", this.world.player.room === this.world.past.place ? 0 : likes.leading],
            ["testing", likes.testing],
            ["keeping", aim === "alone" || aim === "out" ? likes.keeping : 0],
            [null, going ? 0 : NONE_NOTICED],
          ];
    const kind = pick(options);
    const now = this.world.clock.time;
    // Nothing to follow: it may find something later in the same build.
    this.nextAt = kind ? Infinity : now + 2 * between(NEXT_THREAD);
    this.thread = kind
      ? { kind, dropAt: Math.random() < DROPPED ? now + between(DROPPED_AFTER) : Infinity, target: null, step: 0, at: now, sound: null, from: null, soundAt: 0, wasFacing: false, retargets: 0, calledAgain: false, going: null, done: false }
      : null;
    if (this.thread) this.note(`${kind} begins`);
  }

  /** A lull: what was building is over, but what was coming somewhere is let get there first. */
  end() {
    this.nextAt = Infinity;
    const t = this.thread;
    if (t && !t.done && this.isLeading) {
      t.dropAt = Math.min(t.dropAt, this.world.clock.time + RUNS_ON);
      return;
    }
    this.thread = null;
  }

  /**
   * Long with nothing to notice (`DROUGHT_NUDGE` in `rhythm.ts`): what's next along the thread comes now, or one begins, so that
   * the silence is broken by something going somewhere rather than a sound on its own. True if that's what it did.
   */
  hurry() {
    if (this.world.hold.stage === 0) return false;
    if (!this.isDirected) this.begin(true);
    const t = this.thread;
    if (!t || t.done || !this.isDirected) return false;
    // Its next step comes sooner, and something of the thread's own now: a step that's only walking, or waiting on them, would
    // leave the silence as it was.
    if (!t.going) t.at = Math.min(t.at, this.world.clock.time);
    return this.tryAny(POOLS[t.kind].filter((name) => HEARD.includes(name)));
  }

  /** They made a noise it could hear. */
  heard() {
    this.heardAt = this.world.clock.time;
  }

  /** What it does more of along the thread, and less of besides. */
  leans(name: ActionName) {
    const kind = this.kind;
    if (!kind || name === "thread" || name === "answer") return 1;
    return POOLS[kind].includes(name) ? ON_THREAD : OFF_THREAD;
  }

  /** Where it's drawn to go along it. The threads that go somewhere in particular walk there themselves. */
  draws(room: Room) {
    const kind = this.kind;
    const g = this.ghost;
    if (kind === "business") return room === g.favorite || itsRooms(g).includes(room) ? ITS_ROOMS : 1;
    if (kind === "keeping" && g.purpose.name === "alone") return itsRooms(g).includes(room) ? ITS_ROOMS : 1;
    if (kind === "keeping" && g.purpose.name === "out") return room === this.world.player.room ? 2 : 1;
    return 1;
  }

  /** On a thread with somewhere or someone to it, keeping included: not to be swapped for another partway. */
  get isDirected() {
    const kind = this.kind;
    return kind !== null && kind !== "business";
  }

  /** It's walking a thread of its own just now, and isn't to wander off. */
  get isLeading() {
    const kind = this.kind;
    return kind === "coming" || kind === "leading" || kind === "testing";
  }

  /** Done through the "thread" action, so that it's noted as anything else is. */
  runStep() {
    const step = this.step;
    this.step = null;
    return step ? step() : null;
  }

  get hasStep() {
    return this.step !== null;
  }

  private act(step: () => Omen | null) {
    this.step = step;
    const done = this.ghost.tryTo("thread");
    this.step = null;
    return done;
  }

  /** The first of these it can do now, the freshest to them likeliest first: what they've heard most of lately, last. */
  private tryAny(names: ActionName[]) {
    const { rhythm } = this.ghost;
    const order = names.map((name) => ({ name, by: Math.random() * rhythm.freshness(name) })).sort((a, b) => b.by - a.by);
    return order.some(({ name }) => this.ghost.tryTo(name));
  }

  /**
   * Its knock, if it hasn't knocked too lately. It used to knock by hand on the nearest wall whenever the knock itself couldn't be
   * had, which went round knock's wait, twice over, and knocks were the most repeated thing in a visit: now the step is nothing.
   */
  private knock() {
    return this.ghost.tryTo("knock");
  }

  update() {
    const g = this.ghost;
    const now = this.world.clock.time;
    // One done, and still building: the next comes of it.
    if ((!this.thread || this.thread.done) && now >= this.nextAt && !g.rhythm.isLull && !g.rhythm.isHushed && !g.search) this.begin();
    const t = this.thread;
    if (!t || t.done || !this.isLeading || !g.isFree || g.answers.isBusy) return;
    if (now >= t.dropAt) return this.finish();
    // On its way, it gets there first.
    if (t.going) {
      if (g.isMoving) return g.holdStill(1);
      t.going = null;
    }
    g.holdStill(1.5);
    if (t.kind === "coming") this.coming(t, now);
    else if (t.kind === "leading") this.leading(t, now);
    else this.testing(t, now);
  }

  private finish(why = "") {
    if (this.thread && !this.thread.done) this.note(`${this.thread.kind} done${why ? ` (${why})` : ""}`);
    if (this.thread) this.thread.done = true;
    this.nextAt = this.world.clock.time + between(NEXT_THREAD);
  }

  private note(what: string) {
    this.trace.push(`${this.world.clock.time.toFixed(0)}s ${what}`);
    if (this.trace.length > 30) this.trace.shift();
  }

  private go(t: Thread, room: Room, at: Vector3 | null, audible: boolean) {
    const g = this.ghost;
    if (at) g.creepTo(room, at, audible);
    else g.walkTo(room, audible);
    t.going = at ?? centre(room);
    g.holdStill(1);
  }

  /** Room by room to where they are, heard, then outside their door. */
  private coming(t: Thread, now: number) {
    const g = this.ghost;
    const { player } = this.world;
    t.target ??= player.room;
    if (player.room !== t.target) {
      // They've moved on. It goes after them, a time or two, and then it's lost them.
      if (++t.retargets > RETARGETS || !this.world.isIndoors(player.position)) return this.finish();
      t.target = player.room;
    }
    if (g.room === t.target) return this.finish();
    const rooms = this.rooms(g.room, t.target);
    if (rooms.length < 2) return this.finish();
    if (now < t.at) return;
    if (rooms.length > 2) {
      // Now and then it does something where it's got to, on its way: a door, a knock, a scratch.
      if (t.step > 0 && Math.random() < 0.45) this.tryAny(["knock", "door", "scratch", "creep"]);
      this.note(`coming via ${rooms[1].name}`);
      t.step++;
      this.walkOn(t, rooms[1]);
      return;
    }
    // Next door to them: it comes to the doorway, on its own side, and stops.
    const link = this.linkBetween(g.room, t.target)!;
    const outside = this.outside(link, g.room);
    if (Math.hypot(g.position.x - outside.x, g.position.z - outside.z) > 0.5) {
      this.go(t, g.room, outside, true);
      t.at = now + between(WAITS_OUTSIDE);
      return;
    }
    this.cameTo(link, t.target);
    this.finish();
  }

  private walkOn(t: Thread, room: Room) {
    const isFirst = t.step === 1;
    // The first leg is noted, as footsteps coming nearer, if it's heard.
    if (isFirst) this.act(() => this.footsteps(room, "nearer"));
    else this.go(t, room, null, true);
    t.going = centre(room);
    t.at = this.world.clock.time + between(STOPS_ON_WAY);
  }

  /** Outside their door, having come: what comes of it is what they're doing. */
  private cameTo(link: Link, theirs: Room) {
    const g = this.ghost;
    const { player, doors, hold } = this.world;
    const door = doors.find((d) => d.rooms.includes(theirs) && d.rooms.includes(g.room) && Math.hypot(d.center.x - link.point.x, d.center.z - link.point.z) < 1.2);
    const watching = player.isFacing(link.point, 0.7);
    const way = pick<"nothing" | "handle" | "look" | "behind" | "in">([
      // Less often nothing than it was (0.35): three comings in four ended outside their door with nothing.
      ["nothing", 0.2],
      ["handle", door && !door.isOpen ? 1.3 : 0],
      ["look", (!door || door.isOpen) && watching ? 1.1 : 0],
      ["behind", !watching ? 1 : 0],
      ["in", (!door || door.isWide) && hold.stage >= 2 ? 0.6 : 0],
    ]);
    this.note(`coming outside ${the(theirs.name)}: ${way}`);
    if (way === "handle") {
      // It comes on through, and the door it meets is tried: held, or not.
      g.walkTo(theirs, true);
    } else if (way === "look") {
      if (!this.tryAny(["peek", "cast", "dash", "lintel"])) this.knock();
    } else if (way === "behind") {
      if (!this.tryAny(["echo", "whisper"])) this.knock();
    } else if (way === "in") {
      // Its steps come in through the doorway and stop short of them.
      const into = this.outside(link, theirs);
      const toward = new Vector3(player.position.x - into.x, 0, player.position.z - into.z);
      const length = toward.length();
      const stop = length > 2.2 ? into.add(toward.scale((length - 2.2) / length / 2)) : into;
      this.act(() => {
        g.creepTo(theirs, stop, true);
        return {
          at: g.position,
          heard: () => vary("note thread in", [`Footsteps came in through ${the(link.rooms.find((r) => r !== theirs)!.name)} doorway and stopped`, "Something walked into the room with me, and stopped", "Steps, into the room. Then nothing"]),
          sound: 1.3,
          jolt: 0.25,
          sounding: () => g.isStepping,
          enough: 2,
          ending: { done: () => !g.isWalkingAloud, after: 0.3 },
        };
      });
    }
  }

  /** From the next room on toward where it happened, going on as they come. */
  private leading(t: Thread, now: number) {
    const g = this.ghost;
    const { player, past } = this.world;
    const path = this.rooms(player.room, past.place);
    if (t.step === 0) {
      // First it goes, unheard, to the room past theirs on the way there.
      if (path.length < 2) return this.finish();
      t.target = path[1];
      t.step = 1;
      if (g.room !== t.target) return this.go(t, t.target, null, false);
    }
    const here = t.target!;
    if (g.room !== here) return this.go(t, here, null, false);
    if (t.step === 1) {
      // There, it calls.
      this.note(`leading calls from ${here.name}`);
      t.step = 2;
      t.at = now + LEAD_WAITS;
      if (!this.tryAny(["knock", "creep", "crack", "ring", "scratch"])) this.act(() => this.footsteps(here, "away"));
      return;
    }
    const isThere = here === past.place;
    const near = Math.hypot(player.position.x - g.position.x, player.position.z - g.position.z) < COME_WITHIN;
    if (isThere && (player.room === here || near)) {
      this.arrived();
      return this.finish();
    }
    if (player.room === here || near) {
      // They've come. It goes on ahead, heard going.
      const on = this.rooms(here, past.place)[1];
      if (!on) return this.finish();
      t.target = on;
      t.at = now + LEAD_WAITS;
      t.calledAgain = false;
      this.note(`leading on to ${on.name}`);
      this.act(() => this.footsteps(on, "away"));
      t.going = centre(on);
      return;
    }
    if (now < t.at) return;
    if (t.calledAgain) return this.finish();
    // Not come: it calls once more, harder, and then lets it be.
    t.calledAgain = true;
    t.at = now + LEAD_WAITS;
    if (!this.tryAny(["knock", "door", "gape"])) this.act(() => this.footsteps(here, "away"));
  }

  /** They followed it to where it happened. What's there is there, or isn't. */
  private arrived() {
    const g = this.ghost;
    const own: Record<string, ActionName[]> = { grieving: ["sob", "whisper"], unaware: ["rummage", "play", "water"], unfinished: ["tend", "knock"], spiteful: ["taunt", "whisper"] };
    // Followed all the way, it always comes to something (2026-12-05): "nothing" here was a third of the time, and the one lead a
    // player took to its end paid them nothing.
    const way = pick<"seen" | "own">([
      ["seen", 0.9],
      ["own", 0.9],
    ]);
    this.note(`leading arrived: ${way}`);
    const did = way === "seen" ? this.tryAny(["afar", "routine", "cross", "peek", "present"]) || this.tryAny(own[g.haunting.name] ?? ["knock"]) : this.tryAny(own[g.haunting.name] ?? ["knock"]);
    // Nothing else it could do just then: its own knock, from there, if it hasn't knocked too lately.
    if (!did) this.knock();
  }

  /** Something small, and then whether they answered it. */
  private testing(t: Thread, now: number) {
    const g = this.ghost;
    const { player } = this.world;
    const theirs = player.room;
    if (t.step === 0 || t.step === 2) {
      // First next door to them, then just outside their doorway.
      const rooms = this.world.house.links.filter((l) => l.rooms.includes(theirs)).map((l) => (l.rooms[0] === theirs ? l.rooms[1] : l.rooms[0]));
      const nextDoor = rooms.includes(g.room) ? g.room : rooms.sort((a, b) => this.distanceTo(a) - this.distanceTo(b))[0];
      if (!nextDoor || !this.world.isIndoors(player.position)) return this.finish();
      if (g.room !== nextDoor) return this.go(t, nextDoor, null, false);
      if (t.step === 2) {
        const outside = this.outside(this.linkBetween(nextDoor, theirs)!, nextDoor);
        if (Math.hypot(g.position.x - outside.x, g.position.z - outside.z) > 0.6) return this.go(t, nextDoor, outside, false);
      }
      const small: ActionName[] = t.step === 0 ? ["scratch", "knock"] : ["knock", "creep", "whisper"];
      // What it has to hand, or its own knock on the wall, if it hasn't knocked too lately: otherwise the step is nothing.
      if (!this.tryAny(small)) this.knock();
      this.note(`testing step ${t.step} from ${g.room.name}`);
      t.sound = g.head;
      t.from = player.position.clone();
      t.soundAt = now;
      t.wasFacing = player.isFacing(t.sound, TURNS_TO);
      t.at = now + ANSWER_WITHIN;
      t.step++;
      return;
    }
    // Did they answer it: turn to it, go toward it, or make a sound?
    const sound = t.sound!;
    const nearer = Math.hypot(t.from!.x - sound.x, t.from!.z - sound.z) - Math.hypot(player.position.x - sound.x, player.position.z - sound.z);
    const answered = (!t.wasFacing && player.isFacing(sound, TURNS_TO)) || nearer > COMES_NEARER || this.heardAt > t.soundAt + 0.2;
    if (answered) {
      if (t.step === 1) {
        t.step = 2;
        return;
      }
      // Answered twice, it's heard enough: mostly it's behind them after all, and now and then nothing more.
      if (Math.random() < 0.75) this.atTheirBack(t);
      return this.finish();
    }
    if (now < t.at) return;
    // Not answered: it's at their back.
    this.atTheirBack(t);
    this.finish();
  }

  /** Unheard, right behind them, and then breath, or a whisper, or a step. */
  private atTheirBack(t: Thread) {
    this.note("testing: at their back");
    const g = this.ghost;
    const { player } = this.world;
    const f = player.forward;
    const back = new Vector3(player.position.x - f.x * AT_THEIR_BACK, 0, player.position.z - f.z * AT_THEIR_BACK);
    const room = this.world.roomAt(back);
    if (room !== player.room || !room.isClear(back, 0.25)) {
      this.knock();
      return;
    }
    g.creepTo(room, back, false);
    t.going = back;
    // Once there, if they still haven't turned.
    const when = this.world.clock.time;
    const check = () => {
      if (!g.isFree || this.world.clock.time > when + 10) return;
      if (g.isMoving) return void this.world.clock.after(0.3, check);
      if (player.isFacing(g.head, 0.3)) return;
      if (!this.tryAny(["echo", "whisper"])) g.breathe();
    };
    this.world.clock.after(0.3, check);
  }

  private footsteps(room: Room, way: "nearer" | "away"): Omen {
    const g = this.ghost;
    g.walkTo(room, true);
    const heard =
      way === "nearer"
        ? () => vary("note thread nearer", ["Footsteps, coming my way", "Somebody walking. Getting nearer", "Steps, a room away. Then nearer"])
        : () => vary("note thread away", [`Footsteps, going off toward ${the(room.name)}`, "Somebody walking away from me", "Steps going away. Into the next room"]);
    return { at: g.position, heard, sound: 1.2, sounding: () => g.isStepping, enough: 2, ending: { done: () => !g.isWalkingAloud, after: 0.3 } };
  }

  private distanceTo(room: Room) {
    const p = this.ghost.position;
    const c = centre(room);
    return Math.hypot(c.x - p.x, c.z - p.z);
  }

  /** The rooms on the way from one to the other, both included. */
  private rooms(from: Room, to: Room) {
    const { links } = this.world.house;
    const cameFrom = new Map<Room, Room | null>([[from, null]]);
    const queue = [from];
    for (let room = queue.shift(); room && room !== to; room = queue.shift()) {
      for (const link of links) {
        if (!link.rooms.includes(room)) continue;
        const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
        if (cameFrom.has(next)) continue;
        cameFrom.set(next, room);
        queue.push(next);
      }
    }
    if (!cameFrom.has(to)) return [];
    const path: Room[] = [];
    for (let room: Room | null | undefined = to; room; room = cameFrom.get(room)) path.unshift(room);
    return path;
  }

  private linkBetween(a: Room, b: Room) {
    return this.world.house.links.find((l) => l.rooms.includes(a) && l.rooms.includes(b));
  }

  /** A little back from a doorway, in this room. */
  private outside(link: Link, room: Room) {
    const c = centre(room);
    const toward = new Vector3(c.x - link.point.x, 0, c.z - link.point.z);
    const length = toward.length();
    return link.point.add(toward.scale(Math.min(OUTSIDE, length * 0.5) / Math.max(0.01, length)));
  }
}
