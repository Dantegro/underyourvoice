import { Vector3 } from "./babylon";
import type { Door } from "./door";
import type { Ghost, Omen } from "./ghost";
import type { Link, Room } from "./house";
import { vary } from "./vary";
import type { HouseWindow } from "./window";
import type { Interactable, World } from "./world";

/**
 * How it answers what they do, there and then (2026-11-29). What it learns of their habits it turns on them later, unseen
 * (`habits.ts`); this is the back and forth of real accounts: every time I shut it, it opened again.
 *
 * - **Undone**: a door it opened that they shut, a lamp it put out that they put on, a window it opened that they shut. It may
 *   do it again, a time or two or three, a little harder each time, and then it lets it be. About half the time at most, by
 *   why it's still here and how worked up it is, never before it has noticed them, and only if it's near enough to know: it
 *   goes there, unheard, and does it from the far side. Now and then another door does it instead.
 * - **Their light on it**: their beam on where it's standing unseen. A step back, heard; a board creaking where it stays; or
 *   their light dips, for the one that doesn't move.
 * - **Staring into the dark**: a dark doorway they keep looking into is where it goes, and what's seen next is likelier there.
 * - **Each new stage**: the first thing it does after is about them: their own words or what they threw, back at them, or
 *   footsteps next door that stop when theirs stop.
 */

/** How willing it is to answer, by why it's still here; times how worked up it is. */
const WILLING: Record<string, number> = { grieving: 0.35, unaware: 0.5, unfinished: 0.6, spiteful: 0.7 };
/** Started, it's likelier to keep on. */
const KEEPS_ON = 1.25;
/** Its own door is answered for more readily. */
const ITS_DOOR = 1.3;
/** Times it does it again, at most, for a door or lamp, and for a window. */
const ROUNDS = 3;
const WINDOW_ROUNDS = 2;
/** Seconds before it may start over on the same thing. */
const STARTS_OVER = 180;
/** Seconds before it does it again, by round. */
const DELAY = [
  [3, 8],
  [2.5, 6],
  [2, 5],
];
/** Metres from what was undone it has to be, to have known. */
const KNOWS_WITHIN = 14;
/** How long it remembers what it did, for their undoing it to count. */
const REMEMBERS = 120;
/** Metres around it that what it did is looked for in. */
const AROUND = 8;
/** How often it's another door instead. */
const ELSEWHERE = 0.2;
/** Seconds it tries to get there and do it before it lets it go. */
const GIVES_UP = 14;
/** Their light on it: seconds of beam, how likely then, and how long before it can be again. */
const LIT_FOR = 0.3;
const FLINCHES = 0.55;
const FLINCH_APART = 45;
/** Staring: seconds into a dark doorway, how squarely (cosine), metres off, and how long it's remembered. */
const STARE_FOR = 2.5;
const STARE_FACING = 0.94;
const STARE_RANGE = [2, 10];
const STARED_FOR = 25;
/** How much likelier it goes there, and is seen there. */
const STARED_DRAW = 2.5;
const STARED_SEEN = 1.8;
/** Seconds after a new stage it looks for something to do that's about them. */
const TURN_FOR = 45;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

type Thing = { kind: "door"; door: Door } | { kind: "lamp"; room: Room } | { kind: "window"; window: HouseWindow };

interface Doing {
  thing: Thing;
  /** What they'd use to undo it. */
  used: Interactable;
  /** Open, or lit, as it left it. */
  state: boolean;
  time: number;
}

interface Due {
  doing: Doing;
  round: number;
  at: number;
  until: number;
  elsewhere: boolean;
  sentFor: boolean;
}

type Step = { kind: "undone"; due: Due } | { kind: "flinch" } | { kind: "steps"; room: Room };

export class Answers {
  private doings: Doing[] = [];
  private rounds = new Map<object, { count: number; last: number }>();
  private due: Due | null = null;
  private step: Step | null = null;
  private litFor = 0;
  private nextFlinch = 0;
  private stares = new Map<Link, number>();
  private stared: { link: Link; room: Room; until: number } | null = null;
  private turnUntil = 0;
  private turnRoom: Room | null = null;
  private wasWalking = false;
  private nextTurnTry = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** What's around it, before it acts, to tell afterwards what it changed. */
  before() {
    const g = this.ghost;
    const near = (at: Vector3) => Math.hypot(at.x - g.position.x, at.z - g.position.z) < AROUND;
    const room = g.room;
    return {
      doors: this.world.doors.filter((d) => near(d.center)).map((door) => ({ door, open: door.isOpen })),
      windows: this.world.windows.filter((w) => near(w.center)).map((window) => ({ window, open: window.isOpen })),
      lamp: { room, lit: room.lit },
    };
  }

  /** What it changed, now and as it finishes (a lamp goes after its flicker). */
  after(before: ReturnType<Answers["before"]>) {
    const { player, clock } = this.world;
    const began = clock.time;
    // What they've used themselves meanwhile was their doing, not its.
    const its = (used: Interactable) => !player.hasUsed(used, began);
    const look = () => {
      const now = clock.time;
      for (const { door, open } of before.doors) if (door.isOpen !== open && its(door)) this.remember({ kind: "door", door }, door, door.isOpen, now);
      for (const { window, open } of before.windows) if (window.isOpen !== open && its(window)) this.remember({ kind: "window", window }, window, window.isOpen, now);
      const { room, lit } = before.lamp;
      const lamp = this.world.switches.find((s) => s.room === room);
      if (lamp && room.lit !== lit && its(lamp)) this.remember({ kind: "lamp", room }, lamp, room.lit, now);
    };
    look();
    this.world.clock.after(2.2, look);
  }

  private remember(thing: Thing, used: Interactable, state: boolean, time: number) {
    this.doings = this.doings.filter((d) => d.used !== used);
    this.doings.push({ thing, used, state, time });
  }

  /** It's on its way to answer something, and wants nothing else meanwhile. */
  get isBusy() {
    return this.due?.sentFor === true || this.world.clock.time < this.turnUntil;
  }

  /** A new stage of the hold: the next thing it does is about them. */
  turned() {
    this.turnUntil = this.world.clock.time + TURN_FOR;
    this.turnRoom = null;
  }

  /** How much likelier it goes to a room: the one they've been staring into. */
  draws(room: Room) {
    return this.stared && this.stared.room === room && this.world.clock.time < this.stared.until ? STARED_DRAW : 1;
  }

  /** How much likelier something seen with its head there is: in, or at, the doorway they keep staring into. */
  staredAt(head: Vector3 | null) {
    const s = this.stared;
    if (!s || !head || this.world.clock.time >= s.until) return 1;
    const atDoorway = Math.hypot(head.x - s.link.point.x, head.z - s.link.point.z) < 2.5;
    return atDoorway || this.world.roomAt(head) === s.room ? STARED_SEEN : 1;
  }

  get hasStep() {
    return this.step !== null;
  }

  /** Done through the "answer" action, so it's noted as anything else is. */
  runStep(): Omen | null {
    const step = this.step;
    this.step = null;
    if (!step) return null;
    if (step.kind === "flinch") return this.flinch();
    if (step.kind === "steps") return this.steps(step.room);
    return this.undo(step.due);
  }

  private act(step: Step) {
    this.step = step;
    const done = this.ghost.tryTo("answer");
    this.step = null;
    return done;
  }

  update(dt: number) {
    const g = this.ghost;
    if (!this.world.isIndoors(this.world.player.position)) return;
    this.watchStares(dt);
    if (this.world.hold.stage === 0 || !g.isFree) return;
    this.watchUndone();
    this.watchBeam(dt);
    this.updateDue();
    this.updateTurn();
  }

  // Undone

  private watchUndone() {
    const { player, clock } = this.world;
    const now = clock.time;
    this.doings = this.doings.filter((d) => now - d.time < REMEMBERS);
    for (const doing of [...this.doings]) {
      if (!player.hasUsed(doing.used, doing.time) || this.stateOf(doing.thing) === doing.state) continue;
      this.doings.splice(this.doings.indexOf(doing), 1);
      this.consider(doing);
    }
  }

  private consider(doing: Doing) {
    const g = this.ghost;
    const key = this.keyOf(doing.thing);
    const was = this.rounds.get(key);
    const rounds = was && this.world.clock.time - was.last < STARTS_OVER ? was.count : 0;
    const most = doing.thing.kind === "window" ? WINDOW_ROUNDS : ROUNDS;
    if (rounds >= most || this.due) return;
    const at = this.whereOf(doing.thing);
    if (Math.hypot(at.x - g.position.x, at.z - g.position.z) > KNOWS_WITHIN) return;
    // Not every time: it isn't theirs to command.
    const isItsDoor = doing.thing.kind === "door" && doing.thing.door === g.itsDoor;
    const willing = (WILLING[g.haunting.name] ?? 0.5) * (0.8 + 0.5 * g.agitation) * (rounds > 0 ? KEEPS_ON : 1) * (isItsDoor ? ITS_DOOR : 1);
    if (Math.random() >= willing) return;
    // The last time, a gentle one may only let it be.
    if (rounds === most - 1 && g.haunting.aggression < 0.5 && g.agitation < 0.6 && Math.random() < 0.5) {
      this.rounds.set(key, { count: most, last: this.world.clock.time });
      return;
    }
    const now = this.world.clock.time;
    this.due = { doing, round: rounds + 1, at: now + between(DELAY[Math.min(rounds, DELAY.length - 1)]), until: now + GIVES_UP, elsewhere: doing.thing.kind === "door" && Math.random() < ELSEWHERE, sentFor: false };
  }

  private updateDue() {
    const due = this.due;
    if (!due) return;
    const g = this.ghost;
    const { player, clock } = this.world;
    const now = clock.time;
    if (now > due.until) {
      this.due = null;
      return;
    }
    const { thing } = due.doing;
    // It does it from the far side of where they are, or where they can't see it.
    const room = thing.kind === "door" ? (thing.door.rooms[0] === player.room ? thing.door.rooms[1] : thing.door.rooms[0]) : thing.kind === "lamp" ? thing.room : this.world.roomAt(thing.window.center);
    if (thing.kind === "window" && (player.room === room || player.isFacing(thing.window.center, 0.5))) return;
    const spot = thing.kind === "door" ? this.beyond(thing.door, room) : null;
    const isThere = spot ? Math.hypot(g.position.x - spot.x, g.position.z - spot.z) < 1.2 : g.room === room;
    if (!isThere) {
      if (!due.sentFor || !g.isMoving) {
        due.sentFor = true;
        if (spot) g.creepTo(room, spot, false);
        else g.walkTo(room, false);
      }
      return;
    }
    due.sentFor = false;
    if (now < due.at) {
      // There, it waits for the moment rather than wandering off.
      g.holdStill(1);
      return;
    }
    if (g.isMoving) return;
    this.due = null;
    if (thing.kind === "door" && (thing.door.isMoving || thing.door.isHeld)) return;
    this.act({ kind: "undone", due });
  }

  /** It does it again, from the far side. */
  private undo(due: Due): Omen | null {
    const g = this.ghost;
    const { doing, round } = due;
    const { thing } = doing;
    const { audio, clock, player } = this.world;
    const key = this.keyOf(thing);
    this.rounds.set(key, { count: round, last: clock.time });
    const isNasty = g.haunting.aggression >= 0.5 || g.agitation > 0.6;
    const again = round > 1;
    if (thing.kind === "door") {
      let door = thing.door;
      const name = this.doorName(door);
      if (due.elsewhere) {
        const other = this.world.doors.find((d) => d !== door && d.isOpen === door.isOpen && !d.isMoving && !d.isHeld && Math.hypot(d.center.x - g.position.x, d.center.z - g.position.z) < 6);
        if (other) {
          door = other;
          const otherName = this.doorName(other);
          if (doing.state) door.ease();
          else door.close();
          this.remember({ kind: "door", door }, door, door.isOpen, clock.time);
          return {
            at: door.center.clone(),
            seen: () => vary("note answer elsewhere", [`I'd shut the ${name} door. The ${otherName} one opened instead`, `Shut one door and the ${otherName} door went instead`]),
            heard: () => vary("note answer elsewhere heard", [`Shut the ${name} door, and another one went somewhere`, "As soon as I'd shut it, another door went"]),
            sound: 1.1,
            jolt: 0.25,
            ending: { after: 1.5 },
          };
        }
      }
      if (doing.state) {
        // It had opened it, and they shut it.
        const knocks = round === 2 ? Math.random() < 0.4 : round === 3 && !isNasty;
        if (knocks) {
          g.knock(door.center.add(new Vector3(0, 1.4, 0)), round === 3 ? 1 : undefined);
          this.remember(thing, door, true, clock.time - 0.1);
          return {
            at: door.center.clone(),
            heard: () => vary("note undone knock", [`Knocking on the ${name} door, from the other side. I'd just shut it`, `Something knocked on the ${name} door. The one I'd shut`, `Knocking, on the other side of the ${name} door`]),
            sound: 1.1,
            jolt: 0.3,
            ending: { after: 2 },
          };
        }
        if (round === 1) Math.random() < 0.6 ? door.ease() : door.crack();
        else door.fling(round === 3 ? 0.9 : between([0.3, 0.6]));
      } else {
        // It had shut it, and they opened it.
        if (round === 1) door.close();
        else if (round === 2) door.shove(0.7);
        else if (isNasty) door.slam();
        else door.close();
      }
      this.remember(thing, door, door.isOpen, clock.time);
      const opened = doing.state;
      return {
        at: door.center.clone(),
        seen: () =>
          opened
            ? vary(again ? "note answer reopened again" : "note answer reopened", again ? [`Shut it again. The ${name} door opened again`, `The ${name} door won't stay shut`, `Again. I shut the ${name} door and it came open`] : [`I shut the ${name} door. It came open again`, `The ${name} door opened again. I'd just shut it`, `Shut the ${name} door, and it eased open again`])
            : vary(again ? "note answer reshut again" : "note answer reshut", again ? [`The ${name} door shut again. Again`, `I opened it again. It shut again`, `The ${name} door won't stay open`] : [`I'd opened the ${name} door. It shut again`, `The ${name} door shut itself again`, `Opened the ${name} door, and it swung shut`]),
        heard: () =>
          opened
            ? vary("note answer reopened heard", [`Heard the ${name} door come open again. I'd shut it`, "The door I'd shut opened again. I heard it", `Something opened the ${name} door again`])
            : vary("note answer reshut heard", [`Heard the ${name} door shut again`, "The door I'd opened shut again", `Something shut the ${name} door again`]),
        sight: 1.5,
        sound: opened && round === 1 ? 0.8 : 1.2,
        jolt: 0.15 + 0.1 * round,
        ending: { after: 2 },
      };
    }
    if (thing.kind === "lamp") {
      const { room } = thing;
      const lamp = doing.used;
      const since = clock.time;
      if (doing.state) {
        // It had lit it, and they put it out: on again.
        room.setLit(true);
        room.flicker.start(0.6);
        audio.click(room.light.position);
        this.remember(thing, lamp, true, clock.time);
      } else {
        // It had put it out, and they put it back on: out again.
        const stutter = round === 1 ? 1.2 : round === 2 ? 0.4 : 2;
        room.flicker.start(stutter);
        clock.after(stutter, () => {
          if (this.world.hasSwitched(room, since)) return;
          room.setLit(false);
          audio.click(room.light.position);
          this.remember(thing, lamp, false, clock.time);
        });
      }
      const lit = doing.state;
      const at = room.contains(player.position, 0) ? player.position.clone() : room.light.position.clone();
      return {
        at,
        seen: () =>
          lit
            ? vary("note answer relit", [`The ${room.name} light came back on. I'd switched it off`, `Switched the ${room.name} light off. It came on again`])
            : vary(again ? "note answer unlit again" : "note answer unlit", again ? [`The ${room.name} light went again. As soon as I'd put it on`, `It put the ${room.name} light out again`, `Again. The ${room.name} light won't stay on`] : [`Put the ${room.name} light back on. It went out again`, `The ${room.name} light went off again. I'd just switched it on`]),
        sight: 2,
        jolt: 0.15 + 0.1 * round,
        ending: { after: 2.5 },
      };
    }
    const { window } = thing;
    window.open();
    this.remember(thing, window, true, clock.time);
    const name = this.world.roomAt(window.center).name;
    return {
      at: window.center.clone(),
      seen: () => vary("note answer window", [`The ${name} window opened again. I'd shut it`, `I shut the ${name} window. It's open again`]),
      heard: () => vary("note answer window heard", [`Heard a window open. The ${name} one I'd shut?`, `A window slid open again, in the ${name}`]),
      sound: 1,
      jolt: 0.2,
      lasts: () => window.isOpen,
      ending: { after: 1.5 },
    };
  }

  // Their light on it

  private watchBeam(dt: number) {
    const g = this.ghost;
    const { player, clock } = this.world;
    const d = g.playerDistance;
    const lit = player.flashlightOn && !g.isMoving && d > 1.5 && d < 9 && player.isLighting(g.head) && player.hasLineOfSight(g.head);
    this.litFor = lit ? this.litFor + dt : 0;
    if (this.litFor < LIT_FOR || clock.time < this.nextFlinch) return;
    this.nextFlinch = clock.time + FLINCH_APART;
    if (Math.random() < FLINCHES) this.act({ kind: "flinch" });
  }

  private flinch(): Omen {
    const g = this.ghost;
    const { audio, player } = this.world;
    const at = g.position.clone();
    const name = g.room.name;
    if (g.haunting.name === "spiteful") {
      // It doesn't move. Their light does.
      player.flicker.start(0.6, 0.15);
      return {
        at: player.position.clone(),
        heard: () => vary("note flinch spite", [`My light dipped. I had it on the corner of the ${name}`, "My flashlight went, right where I was pointing it", `The flashlight stuttered, pointed into the ${name}`]),
        sound: 3,
        jolt: 0.25,
        ending: { after: 1 },
      };
    }
    if (g.haunting.name === "unfinished") {
      audio.timber(at);
      return { at, heard: () => vary("note flinch creak", ["A board creaked, right where my light was", `Something creaked where I was shining my light, in the ${name}`]), sound: 0.9, jolt: 0.2, ending: { after: 1 } };
    }
    audio.ghostStep(at);
    this.world.clock.after(0.25, () => g.walkTo(g.pickDestination(), false));
    return { at, heard: () => vary("note flinch step", ["A step, right where my light was", `Something moved where I was shining my light, in the ${name}`, "I had my light on the spot and something stepped back"]), sound: 0.9, jolt: 0.25, ending: { after: 1 } };
  }

  // Staring into the dark

  private watchStares(dt: number) {
    const { player, house, clock } = this.world;
    const theirs = player.room;
    let looking: Link | null = null;
    for (const link of house.links) {
      if (!link.rooms.includes(theirs)) continue;
      const beyond = link.rooms[0] === theirs ? link.rooms[1] : link.rooms[0];
      const d = Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z);
      if (beyond.lit || d < STARE_RANGE[0] || d > STARE_RANGE[1]) continue;
      const at = new Vector3(link.point.x, 1.2, link.point.z);
      if (player.isFacing(at, STARE_FACING) && player.hasLineOfSight(at)) looking = link;
    }
    for (const link of [...this.stares.keys()]) if (link !== looking) this.stares.set(link, Math.max(0, this.stares.get(link)! - dt * 0.5));
    if (!looking) return;
    const held = (this.stares.get(looking) ?? 0) + dt;
    this.stares.set(looking, held);
    if (held < STARE_FOR) return;
    const room = looking.rooms[0] === theirs ? looking.rooms[1] : looking.rooms[0];
    this.stared = { link: looking, room, until: clock.time + STARED_FOR };
  }

  // Each new stage

  private updateTurn() {
    const g = this.ghost;
    const { player, clock, heart } = this.world;
    const now = clock.time;
    if (now >= this.turnUntil) return;
    // Their own words, or what they threw, back at them, if it has that to hand.
    if (now < this.nextTurnTry) return;
    this.nextTurnTry = now + 0.25;
    if (g.tryTo("parrot") || g.tryTo("mimic") || g.tryTo("contrary")) {
      this.turnUntil = 0;
      return;
    }
    // Otherwise next door to them, to walk when they walk and stop when they stop.
    const theirs = player.room;
    const nextDoor = this.world.house.links.filter((l) => l.rooms.includes(theirs)).map((l) => (l.rooms[0] === theirs ? l.rooms[1] : l.rooms[0]));
    if (!nextDoor.includes(g.room)) {
      if (!g.isMoving && this.turnRoom === null) {
        this.turnRoom = nextDoor.sort((a, b) => this.distance(a) - this.distance(b))[0] ?? null;
        if (this.turnRoom) g.walkTo(this.turnRoom, false);
      } else if (!g.isMoving) this.turnRoom = null;
      return;
    }
    g.holdStill(1);
    if (!heart.isStill) {
      this.wasWalking = true;
      return;
    }
    if (!this.wasWalking || now - heart.stoppedAt > 0.3) return;
    this.wasWalking = false;
    if (this.act({ kind: "steps", room: g.room })) this.turnUntil = 0;
  }

  /** Its steps next door, going on a moment after theirs stop, and stopping. */
  private steps(room: Room): Omen {
    const g = this.ghost;
    const { audio, clock } = this.world;
    const count = Math.random() < 0.5 ? 2 : 3;
    for (let i = 0; i < count; i++) clock.after(0.3 + i * 0.45, () => audio.ghostStep(g.position));
    let left = count;
    const sounding = () => left > 0;
    for (let i = 0; i < count; i++) clock.after(0.35 + i * 0.45, () => left--);
    return {
      at: g.position.clone(),
      heard: () => vary("note answer steps", [`Footsteps in the ${room.name}. They stopped when I stopped`, `Somebody walking next door, when I walked. Then not`, `Steps in the ${room.name}, a beat after mine`]),
      sound: 1.1,
      jolt: 0.3,
      sounding,
      enough: 2,
      ending: { after: 0.4 + count * 0.45 },
    };
  }

  // Helpers

  private stateOf(thing: Thing) {
    return thing.kind === "door" ? thing.door.isOpen : thing.kind === "lamp" ? thing.room.lit : thing.window.isOpen;
  }

  private keyOf(thing: Thing): object {
    return thing.kind === "door" ? thing.door : thing.kind === "lamp" ? thing.room : thing.window;
  }

  private whereOf(thing: Thing) {
    return thing.kind === "door" ? thing.door.center : thing.kind === "lamp" ? thing.room.light.position : thing.window.center;
  }

  /** Just through a door, on this side of it. */
  private beyond(door: Door, room: Room) {
    const c = new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);
    const toward = new Vector3(c.x - door.center.x, 0, c.z - door.center.z);
    const length = Math.max(0.01, toward.length());
    return new Vector3(door.center.x, 0, door.center.z).add(toward.scale(Math.min(0.8, length * 0.5) / length));
  }

  private doorName(door: Door) {
    const { player } = this.world;
    const other = door.rooms.find((r) => r !== player.room) ?? door.rooms[0];
    return other.name === "hallway" && door.rooms.some((r) => r.name !== "hallway") ? door.rooms.find((r) => r.name !== "hallway")!.name : other.name;
  }

  private distance(room: Room) {
    const p = this.ghost.position;
    return Math.hypot((room.minX + room.maxX) / 2 - p.x, (room.minZ + room.maxZ) / 2 - p.z);
  }
}
