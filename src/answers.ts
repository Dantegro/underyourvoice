import { Vector3 } from "./babylon";
import type { Door } from "./door";
import type { Ghost, Omen } from "./ghost";
import { canSpeakAsThem, spokeAsThem } from "./ghostActions";
import type { Done } from "./habits";
import type { Link, Room } from "./house";
import type { Item } from "./props";
import { floorAt } from "./rugs";
import { vary, The, the } from "./vary";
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
 *
 * And, each at most once a visit and most often not at all (2026-12-01), never by a ghost that doesn't know it's dead:
 * - **A held door**, tried: the handle tried back from the other side once they let go, a slow knock for each time they
 *   rattled it, or it lets go as they walk away, a gap opening behind them.
 * - **What they did, said back**: from the next room, in their voice and flat, as a note would be. Spiteful: what they just
 *   did, or that they left something open or on that they didn't, and then it is. Unfinished: one of their own notes, word for
 *   word. Grieving: its own whisper, to them as if they were somebody who lived here. Twice a visit at most, from the second
 *   stage, out of the same few times it says anything in their voice.
 * - **What they broke**: the pieces swept into a little heap where they lay, while they're out of the room.
 * - **What they studied**: something they stood looking at, close, put on the floor where they stood; the doll turned to it.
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
/**
 * The first thing of its they undo in a visit, it always does again (2026-12-05), from the start, wherever it is in the house,
 * and with longer to get there: measured, it answered about one in ten, so nobody could tell what they did had done anything.
 * Until it has, the next is the first.
 */
const FIRST_GIVES_UP = 40;
/**
 * After the first, how likely each later undoing is to be done again, the second, third and fourth time, and then never
 * (2026-12-11). It was answered five to ten times a visit, held back only by one cooldown shared with everything else it answers:
 * shutting a door that opened again every time became a rule to learn. Now it's the silence of it letting the door be, which is
 * the more frightening the second time it doesn't answer.
 */
const LATER_UNDOS = [0.6, 0.35, 0.2];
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

/** How readily it gives any of the once-a-visit answers, by why it's still here. One that doesn't know it's dead never does. */
const NOTICES: Record<string, number> = { grieving: 0.45, unaware: 0, unfinished: 0.55, spiteful: 0.7 };
/** Seconds of no rattling before they've stopped trying a held door, and how long it holds on for them to walk away. */
const RATTLED = 1.2;
const GIVES_WITHIN = 25;
/** Metres from them, and their back to it, that's walking away. */
const WALKED_AWAY = 2.5;
/** How often it says back what they did, of those it could; at most twice a visit, this many seconds apart, from this stage. */
const SAYS_BACK = 0.07;
const SAID_MOST = 2;
const SAID_APART = 240;
const SAYS_FROM = 2;
/** Seconds after they did it that it says so, and before it lets it go; and its notes, that old at least. */
const SAYS_AFTER = [4, 10];
const SAYS_WITHIN = 25;
const NOTE_OLD = 45;
/** Metres off it says it from: far enough to be another room, near enough to be heard. */
const SAYS_RANGE = [3, 12];
/** What they broke: seconds after before it's swept up, and after which it's left. And how drawn it is there meanwhile. */
const SWEPT_AFTER = 25;
const SWEPT_WITHIN = 300;
const BROKEN_DRAW = 1.6;
/** Studying something: within these metres, how squarely, and for how long; then seconds before and until it's answered. */
const STUDY_RANGE = 2.5;
const STUDY_FACING = 0.97;
const STUDY_FOR = 2.5;
const STUDIED_AFTER = 20;
const STUDIED_WITHIN = 240;
/** Things that aren't for moving about: what the visit turns on. */
const KEPT_STILL = new Set(["latchkey", "flashlight", "camera"]);
/** How long what's found stays worth noting, and seconds something put down has to settle. */
const FOUND_FOR = 300;
const SETTLING = 2;
/** Seconds after they last rattled a held door that it may still answer it. */
const RATTLE_FRESH = 4;
/** What it says they hid in. */
const HID_IN: Record<string, string> = { wardrobe: "in the wardrobe", bed: "under the bed", coats: "in the coats" };
/** Notes too plain or too much theirs to say back. */
const PLAIN_NOTES = new Set<string>(["figure", "glimpse", "shadow", "search", "lure", "exit", "hold", "shut in", "voice", "flashlight"]);

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

type Thing = { kind: "door"; door: Door } | { kind: "lamp"; room: Room } | { kind: "window"; window: HouseWindow };

type DoorWay = "try" | "knock" | "give";
type SayWay = "did" | "claim" | "noted" | "whisper";
interface Saying {
  how: SayWay;
  done: Done;
  at: number;
  until: number;
  sentFor: boolean;
}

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

type Step =
  | { kind: "undone"; due: Due }
  | { kind: "flinch" }
  | { kind: "steps"; room: Room }
  | { kind: "held"; door: Door; how: DoorWay; count: number }
  | { kind: "say"; saying: Saying }
  | { kind: "swept"; item: Item }
  | { kind: "studied"; item: Item; from: Vector3 };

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
  /** It has done again something they undid, this visit. */
  private hasAnswered = false;
  /** Times since the first it has done again something they undid (`LATER_UNDOS`). */
  private undosSince = 0;
  /** What it's answered once already this visit. */
  private once = new Set<string>();
  /** Kept with a visit left in the middle (`ghost.keepWays`): what it's done once already, it doesn't do again. */
  keep() {
    return { once: [...this.once], hasAnswered: this.hasAnswered, undosSince: this.undosSince, said: this.said };
  }
  restore(kept: { once?: string[]; hasAnswered?: boolean; undosSince?: number; said?: number }) {
    for (const o of kept.once ?? []) if (typeof o === "string") this.once.add(o);
    this.hasAnswered = kept.hasAnswered === true;
    this.undosSince = Number.isFinite(kept.undosSince) ? kept.undosSince! : 0;
    this.said = Number.isFinite(kept.said) ? kept.said! : 0;
  }
  private rattles: { door: Door; count: number; last: number } | null = null;
  private gives: { door: Door; until: number } | null = null;
  private saying: Saying | null = null;
  private said = 0;
  private saidAt = -Infinity;
  private heardDone: Done | null = null;
  private broken: { item: Item; room: Room; time: number } | null = null;
  private studying: { item: Item; seconds: number } | null = null;
  private studied: { item: Item; from: Vector3; room: Room; time: number } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    world.onRattled.add((door) => {
      const now = world.clock.time;
      if (this.rattles?.door === door) {
        this.rattles.count++;
        this.rattles.last = now;
      } else this.rattles = { door, count: 1, last: now };
    });
    world.onBroken.add((item) => {
      // Decided as it breaks, so that only what it will answer draws it there.
      if (world.isIndoors(item.mesh.position) && !this.once.has("swept") && this.willOnce()) this.broken = { item, room: world.roomAt(item.mesh.position), time: world.clock.time };
    });
  }

  /** Whether it'll give one of the once-a-visit answers this time. It's counted as given (`once`) only once it has. */
  private willOnce(odds = 1) {
    return Math.random() < (NOTICES[this.ghost.haunting.name] ?? 0) * odds;
  }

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

  /** Nothing they undid has been done again yet this visit: the next is the one sure answer. */
  get isFirst() {
    return !this.hasAnswered;
  }

  /** It's on its way to answer something, and wants nothing else meanwhile. */
  get isBusy() {
    return this.due?.sentFor === true || this.saying?.sentFor === true || this.world.clock.time < this.turnUntil;
  }

  /** A new stage of the hold: the next thing it does is about them. */
  turned() {
    this.turnUntil = this.world.clock.time + TURN_FOR;
    this.turnRoom = null;
  }

  /** How much likelier it goes to a room: the one they've been staring into. */
  draws(room: Room) {
    const stared = this.stared && this.stared.room === room && this.world.clock.time < this.stared.until ? STARED_DRAW : 1;
    return stared * (this.broken?.room === room && !this.once.has("swept") ? BROKEN_DRAW : 1);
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
    if (step.kind === "held") return this.answerHeld(step.door, step.how, step.count);
    if (step.kind === "say") return this.say(step.saying);
    if (step.kind === "swept") return this.sweep(step.item);
    if (step.kind === "studied") return this.moveStudied(step.item, step.from);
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
    this.watchStudy(dt);
    this.updateGives();
    if (!g.isFree) return;
    // Before it has noticed them, only the first thing undone.
    if (this.world.hold.stage === 0) {
      if (this.hasAnswered) return;
      this.watchUndone();
      this.updateDue();
      return;
    }
    this.watchUndone();
    this.watchBeam(dt);
    this.updateDue();
    this.updateTurn();
    this.watchRattles();
    this.watchDone();
    this.updateSaying();
    this.updateBroken();
    this.updateStudied();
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
    const first = !this.hasAnswered;
    const at = this.whereOf(doing.thing);
    if (!first && Math.hypot(at.x - g.position.x, at.z - g.position.z) > KNOWS_WITHIN) return;
    // Not every time: it isn't theirs to command.
    const isItsDoor = doing.thing.kind === "door" && doing.thing.door === g.itsDoor;
    const willing = (WILLING[g.haunting.name] ?? 0.5) * (0.8 + 0.5 * g.agitation) * (rounds > 0 ? KEEPS_ON : 1) * (isItsDoor ? ITS_DOOR : 1);
    if (!first && (this.undosSince >= LATER_UNDOS.length || Math.random() >= willing * LATER_UNDOS[this.undosSince])) return;
    // The last time, a gentle one may only let it be.
    if (rounds === most - 1 && g.haunting.aggression < 0.5 && g.agitation < 0.6 && Math.random() < 0.5) {
      this.rounds.set(key, { count: most, last: this.world.clock.time });
      return;
    }
    const now = this.world.clock.time;
    this.due = { doing, round: rounds + 1, at: now + between(DELAY[Math.min(rounds, DELAY.length - 1)]), until: now + (first ? FIRST_GIVES_UP : GIVES_UP), elsewhere: doing.thing.kind === "door" && Math.random() < ELSEWHERE, sentFor: false };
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
    // The first it keeps trying until it gives up: a door still swinging, or a moment it can't act in, isn't a reason.
    const isDoorBusy = thing.kind === "door" && (thing.door.isMoving || thing.door.isHeld);
    if (isDoorBusy && !this.hasAnswered) return;
    this.due = null;
    if (isDoorBusy) return;
    // Not now (something else of its going on, or what it may let them notice spent): still due, until it gives up.
    if (!this.act({ kind: "undone", due })) this.due = due;
  }

  /** It does it again, from the far side. */
  private undo(due: Due): Omen | null {
    const g = this.ghost;
    const { doing, round } = due;
    const { thing } = doing;
    const { audio, clock, player } = this.world;
    const key = this.keyOf(thing);
    this.rounds.set(key, { count: round, last: clock.time });
    if (this.hasAnswered) this.undosSince++;
    this.hasAnswered = true;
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
            seen: () => vary("note answer elsewhere", [`I'd shut ${the(name)} door. ${The(otherName)} one opened instead`, `Shut one door and ${the(otherName)} door went instead`]),
            heard: () => vary("note answer elsewhere heard", [`Shut ${the(name)} door, and another one went somewhere`, "As soon as I'd shut it, another door went"]),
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
            heard: () => vary("note undone knock", [`Knocking on ${the(name)} door, from the other side. I'd just shut it`, `Something knocked on ${the(name)} door. The one I'd shut`, `Knocking, on the other side of ${the(name)} door`]),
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
            ? vary(again ? "note answer reopened again" : "note answer reopened", again ? [`Shut it again. ${The(name)} door opened again`, `${The(name)} door won't stay shut`, `Again. I shut ${the(name)} door and it came open`] : [`I shut ${the(name)} door. It came open again`, `${The(name)} door opened again. I'd just shut it`, `Shut ${the(name)} door, and it eased open again`])
            : vary(again ? "note answer reshut again" : "note answer reshut", again ? [`${The(name)} door shut again. Again`, `I opened it again. It shut again`, `${The(name)} door won't stay open`] : [`I'd opened ${the(name)} door. It shut again`, `${The(name)} door shut itself again`, `Opened ${the(name)} door, and it swung shut`]),
        heard: () =>
          opened
            ? vary("note answer reopened heard", [`Heard ${the(name)} door come open again. I'd shut it`, "The door I'd shut opened again. I heard it", `Something opened ${the(name)} door again`])
            : vary("note answer reshut heard", [`Heard ${the(name)} door shut again`, "The door I'd opened shut again", `Something shut ${the(name)} door again`]),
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
            ? vary("note answer relit", [`${The(room.name)} light came back on. I'd switched it off`, `Switched ${the(room.name)} light off. It came on again`])
            : vary(again ? "note answer unlit again" : "note answer unlit", again ? [`${The(room.name)} light went again. As soon as I'd put it on`, `It put ${the(room.name)} light out again`, `Again. ${The(room.name)} light won't stay on`] : [`Put ${the(room.name)} light back on. It went out again`, `${The(room.name)} light went off again. I'd just switched it on`]),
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
      seen: () => vary("note answer window", [`${The(name)} window opened again. I'd shut it`, `I shut ${the(name)} window. It's open again`]),
      heard: () => vary("note answer window heard", [`Heard a window open. ${The(name)} one I'd shut?`, `A window slid open again, in ${the(name)}`]),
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
        heard: () => vary("note flinch spite", [`My light dipped. I had it on the corner of ${the(name)}`, "My flashlight went, right where I was pointing it", `The flashlight stuttered, pointed into ${the(name)}`]),
        sound: 3,
        jolt: 0.25,
        ending: { after: 1 },
      };
    }
    if (g.haunting.name === "unfinished") {
      audio.timber(at);
      return { at, heard: () => vary("note flinch creak", ["A board creaked, right where my light was", `Something creaked where I was shining my light, in ${the(name)}`]), sound: 0.9, jolt: 0.2, ending: { after: 1 } };
    }
    audio.ghostStep(at);
    this.world.clock.after(0.25, () => g.walkTo(g.pickDestination(), false));
    return { at, heard: () => vary("note flinch step", ["A step, right where my light was", `Something moved where I was shining my light, in ${the(name)}`, "I had my light on the spot and something stepped back"]), sound: 0.9, jolt: 0.25, ending: { after: 1 } };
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
      heard: () => vary("note answer steps", [`Footsteps in ${the(room.name)}. They stopped when I stopped`, `Somebody walking next door, when I walked. Then not`, `Steps in ${the(room.name)}, a beat after mine`]),
      sound: 1.1,
      jolt: 0.3,
      sounding,
      enough: 2,
      ending: { after: 0.4 + count * 0.45 },
    };
  }

  // A held door

  private watchRattles() {
    const r = this.rattles;
    const g = this.ghost;
    const { clock, player } = this.world;
    if (!r || clock.time - r.last < RATTLED) return;
    this.rattles = null;
    // Tried while it was busy with something else, it wasn't listening.
    if (clock.time - r.last > RATTLE_FRESH || this.gives) return;
    const { door } = r;
    // It's on the other side, near enough to be the one holding it.
    if (door.isOpen || g.room === player.room || !door.rooms.includes(g.room) || Math.hypot(g.position.x - door.center.x, g.position.z - door.center.z) > 8) return;
    const ways = (["try", "knock", "give"] as DoorWay[]).filter((w) => !this.once.has(`held ${w}`));
    if (ways.length === 0) return;
    const how = pick(ways);
    if (!this.willOnce(0.8)) return;
    if (how === "give") {
      door.holdShut(GIVES_WITHIN);
      this.gives = { door, until: clock.time + GIVES_WITHIN };
      return;
    }
    if (this.act({ kind: "held", door, how, count: r.count })) this.once.add(`held ${how}`);
  }

  /** It holds on until they walk away from it, and then lets go. */
  private updateGives() {
    const gives = this.gives;
    if (!gives) return;
    const { door } = gives;
    const { player, clock } = this.world;
    if (clock.time > gives.until || door.isOpen) {
      this.gives = null;
      door.holdShut(0);
      return;
    }
    const away = Math.hypot(player.position.x - door.center.x, player.position.z - door.center.z) > WALKED_AWAY && !player.isFacing(door.center, 0.3);
    if (away && this.act({ kind: "held", door, how: "give", count: 0 })) {
      this.gives = null;
      this.once.add("held give");
    }
  }

  private answerHeld(door: Door, how: DoorWay, count: number): Omen {
    const { audio, clock } = this.world;
    const at = door.center.clone();
    const name = door.spec.name;
    if (how === "try") {
      const wait = between([0.6, 1.4]);
      clock.after(wait, () => !door.isOpen && door.tryHandle(1.2));
      return {
        at,
        heard: () => vary("note held tried", [`I let go of ${the(name)}. Something tried the handle from the other side`, `The handle of ${the(name)} turned after I'd let go of it`, `Something on the other side of ${the(name)} tried it too`]),
        sound: 1,
        jolt: 0.35,
        ending: { after: wait + 1 },
      };
    }
    if (how === "knock") {
      // Once for each time they tried it, slowly.
      const n = Math.max(2, Math.min(5, count));
      const knockAt = at.add(new Vector3(0, 1.4, 0));
      for (let i = 0; i < n; i++) clock.after(0.9 + i * 1.1, () => audio.knock(knockAt));
      return {
        at,
        heard: () => vary("note held knocked", [`Slow knocks on ${the(name)}. As many as I'd tried it`, `I tried ${the(name)}. Something knocked back, as many times`, `Knocking on ${the(name)}, slowly, from the other side`]),
        sound: 1.1,
        jolt: 0.3,
        ending: { after: 1 + n * 1.1 },
      };
    }
    door.holdShut(0);
    door.crack();
    return {
      at,
      heard: () => vary("note held gave", [`I walked away from ${the(name)}. It came open behind me`, `As soon as I gave up on ${the(name)}, it opened`, `${The(name)} wouldn't open. Then it did, behind me`]),
      sound: 1,
      jolt: 0.3,
      ending: { after: 1.5 },
    };
  }

  // What they did, said back

  private watchDone() {
    const done = this.world.habits.lastDone;
    if (!done || done === this.heardDone) return;
    this.heardDone = done;
    const { clock, hold } = this.world;
    const { name } = this.ghost.haunting;
    // Only what's just been done: busy meanwhile, it wasn't listening.
    if (this.saying || this.said >= SAID_MOST || hold.stage < SAYS_FROM || clock.time - this.saidAt < SAID_APART || clock.time - done.time > 5) return;
    if (!NOTICES[name] || Math.random() >= SAYS_BACK) return;
    const how: SayWay = name === "grieving" ? "whisper" : name === "unfinished" ? (this.oldNote() ? "noted" : "did") : Math.random() < 0.45 && this.claimable() ? "claim" : "did";
    if (how !== "whisper" && !canSpeakAsThem()) return;
    const now = clock.time;
    this.saying = { how, done, at: now + between(SAYS_AFTER), until: now + SAYS_WITHIN, sentFor: false };
  }

  /** It goes next door to them, waits for the moment, and says it. */
  private updateSaying() {
    const s = this.saying;
    if (!s) return;
    const g = this.ghost;
    const { clock, player, walkie } = this.world;
    const now = clock.time;
    if (now > s.until) {
      this.saying = null;
      return;
    }
    const isWhisper = s.how === "whisper";
    const d = g.playerDistance;
    if (g.room === player.room || d < SAYS_RANGE[0] || d > (isWhisper ? 6 : SAYS_RANGE[1])) {
      if (!s.sentFor || !g.isMoving) {
        const next = this.nextTo(player.room);
        if (next) {
          s.sentFor = true;
          g.walkTo(next, false);
        }
      }
      return;
    }
    s.sentFor = false;
    if (g.isMoving) return;
    g.holdStill(1);
    if (now < s.at) return;
    if (isWhisper ? !this.world.canHear(g.head, 0.8, true) : !walkie.canCallIn || !walkie.isFree || !canSpeakAsThem() || !this.world.canHear(g.head, 1.3, false)) return;
    if (this.act({ kind: "say", saying: s })) this.saying = null;
  }

  private say(s: Saying): Omen {
    const g = this.ghost;
    const { walkie, audio, clock } = this.world;
    const at = g.head.clone();
    this.said++;
    this.saidAt = clock.time;
    if (s.how === "whisper") {
      const duration = audio.whisper(at, this.fondly(s.done));
      return {
        at,
        heard: () => vary("note said whisper", ["A whisper, next door. As if it knew me", "Something whispered to me like I'd lived here", "It whispered to me. It thought I was somebody else"]),
        sound: 0.8,
        thin: true,
        jolt: 0.25,
        sounding: () => true,
        ending: { after: duration },
      };
    }
    let line = s.how === "noted" ? this.oldNote() : null;
    const claim = s.how === "claim" ? this.claimable() : null;
    if (claim) line = claim.line;
    const how = line ? s.how : "did";
    line ??= this.saidBack(s.done);
    walkie.echo(line);
    spokeAsThem();
    // Wrong, and then it isn't: done once it's said, if nobody's looking.
    if (claim) clock.after(3, claim.make);
    const heard =
      how === "noted"
        ? () => vary("note said noted", ["It said one of my notes back to me. Word for word", "My own words, from the next room. What I'd written down", "It's read what I wrote. It said it, as me"])
        : claim
          ? () => vary("note said claim", [`My voice said I'd left ${the(claim.what)} ${claim.state}. I hadn't`, `I heard myself say I'd left ${the(claim.what)} ${claim.state}. I never touched it`])
          : () => vary("note said did", ["It said what I'd just done. In my voice", "My voice, next door, telling what I'd just done", "Something said what I did. It sounded like me"]);
    return { at, heard, sound: 1.3, jolt: 0.25, sounding: () => true, ending: { after: 3 } };
  }

  /** What they did, as they'd put it: flat, the way a note goes. Now and then with a little more. */
  private saidBack(d: Done) {
    const n = d.name;
    const [line, more]: [string, string[]] =
      d.what === "door"
        ? d.on
          ? [`I opened ${the(n)}.`, ["I wanted to see.", "There's nothing in there."]]
          : [`I shut ${the(n)}.`, ["I always shut them.", "Nobody's coming through that."]]
        : d.what === "lamp"
          ? d.on
            ? [`I put ${the(n)} light on.`, ["I don't like the dark.", "Now I can see."]]
            : [`I put ${the(n)} light out.`, ["Now nobody can see me.", "It's better in the dark."]]
          : d.what === "window"
            ? d.on
              ? [`I opened ${the(n)} window.`, ["I needed the air."]]
              : [`I shut ${the(n)} window.`, ["Nothing's getting in."]]
            : d.what === "curtain"
              ? [d.on ? `I opened ${the(n)} curtain.` : `I drew ${the(n)} curtain.`, ["Nobody's looking in.", "I thought I saw someone."]]
              : d.what === "threw"
                ? [`I threw ${the(n)}.`, ["Then I listened.", "To see what would happen."]]
                : [`I hid ${HID_IN[n] ?? "in here"}.`, ["I held my breath.", "Nobody found me."]];
    return Math.random() < 0.55 ? `${line} ${pick(more)}` : line;
  }

  /** In its own whisper, to them as if they were somebody it knew here. Nothing says who. */
  private fondly(d: Done) {
    const lines: Record<Done["what"], [string[], string[]]> = {
      door: [["you always left it open for me", "leave it open"], ["you always shut that one", "you never used to shut it"]],
      lamp: [["you left the light on for me", "you always left one on"], ["don't, I can't see you", "you never liked the dark"]],
      window: [["you always opened that one", "you'll catch cold"], ["you always shut it at night", "you'll catch cold"]],
      curtain: [["let them see in", "you always opened them"], ["you always drew them", "keep them shut"]],
      threw: [["you used to throw it to me", "careful"], ["you used to throw it to me", "careful"]],
      hid: [["you always hid in there", "I knew you'd be in there"], ["you always hid in there", "I knew you'd be in there"]],
    };
    return pick(lines[d.what][d.on === false ? 1 : 0]);
  }

  /** One of their own notes, from a while ago, as they'd say it: one about themselves if there is one. */
  private oldNote() {
    const { notebook, clock } = this.world;
    const old = notebook.noticed.filter((e) => !e.isPlain && !e.nerves && !PLAIN_NOTES.has(e.kind) && clock.time - e.time > NOTE_OLD);
    const mine = old.filter((e) => /^I /.test(e.text));
    const text = pick(mine.length ? mine : old)?.text;
    return text ? (/[.?!]$/.test(text) ? text : `${text}.`) : null;
  }

  /** Something they haven't left open or on, out of their sight, that it can say they did and then make so. */
  private claimable(): { line: string; what: string; state: string; make: () => void } | null {
    const { world } = this;
    const { rooms, doors, windows } = world;
    const options: { line: string; what: string; state: string; make: () => void }[] = [];
    // `world.player` read each time: made so later, it's whoever's player then (`pursuit.ts`).
    const isOutOfSight = (room: Room) => !room.lit && world.player.room !== room && !world.player.canSee(room.light.position);
    for (const room of rooms) {
      if (!isOutOfSight(room)) continue;
      options.push({ line: `I left ${the(room.name)} light on.`, what: `${room.name} light`, state: "on", make: () => isOutOfSight(room) && room.setLit(true) });
    }
    for (const door of doors) {
      const isOut = () => !door.isOpen && !door.isHeld && !door.isMoving && !door.rooms.includes(world.player.room) && !world.player.canSee(door.center);
      if (isOut()) options.push({ line: `I left ${the(door.spec.name)} open.`, what: door.spec.name, state: "open", make: () => isOut() && door.swapSilently() });
    }
    for (const window of windows) {
      const name = window.spec.room.name;
      const isOut = () => !window.isOpen && !window.isMoving && window.spec.room !== world.player.room && !world.player.canSee(window.center);
      if (isOut())
        options.push({
          line: `I left ${the(name)} window open.`,
          what: `${name} window`,
          state: "open",
          make: () => {
            if (!isOut()) return;
            window.openSilently();
            window.openedByGhost = true;
          },
        });
    }
    return options.length ? pick(options) : null;
  }

  private nextTo(room: Room) {
    const next = this.world.house.links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
    return next.sort((a, b) => this.distance(a) - this.distance(b))[0] ?? null;
  }

  // What they broke

  private updateBroken() {
    const b = this.broken;
    if (!b) return;
    const g = this.ghost;
    const { clock, player } = this.world;
    const since = clock.time - b.time;
    if (since > SWEPT_WITHIN || this.once.has("swept")) {
      this.broken = null;
      return;
    }
    if (since < SWEPT_AFTER || g.room !== b.room || player.room === b.room) return;
    const at = b.item.piecesAt;
    if (!at || player.canSee(at)) return;
    if (!this.act({ kind: "swept", item: b.item })) return;
    this.broken = null;
    this.once.add("swept");
  }

  private sweep(item: Item): Omen | null {
    item.sweepUp();
    const at = item.piecesAt;
    if (!at) return null;
    const { clock } = this.world;
    const since = clock.time;
    const { name } = item.mesh;
    return {
      at,
      seen: () => vary("note swept", [`${The(name)} I broke. Somebody's swept the pieces into a little heap`, `The pieces of ${the(name)} are in a heap. I left them all over the floor`, `Somebody's tidied up ${the(name)} I broke`]),
      sight: 0.6,
      lasts: () => clock.time - since < FOUND_FOR,
      ending: { after: 0.5 },
    };
  }

  // What they studied

  private watchStudy(dt: number) {
    if (this.studied || this.once.has("studied") || this.world.hold.stage === 0) return;
    const { player, items, keepsakes, clock } = this.world;
    const looking = items.find(
      (i) =>
        i.isResting &&
        !KEPT_STILL.has(i.mesh.name) &&
        Vector3.Distance(i.mesh.position, player.position) < STUDY_RANGE &&
        player.isFacing(i.mesh.position, STUDY_FACING) &&
        !keepsakes.all.some((k) => k === i) &&
        player.hasLineOfSight(i.mesh.position),
    );
    if (!looking) {
      this.studying = null;
      return;
    }
    const seconds = (this.studying?.item === looking ? this.studying.seconds : 0) + dt;
    this.studying = { item: looking, seconds };
    if (seconds < STUDY_FOR || !this.world.isIndoors(looking.mesh.position)) return;
    // Decided now; not this time, it isn't asked again until they've looked away.
    if (!this.willOnce()) {
      this.studying = { item: looking, seconds: -Infinity };
      return;
    }
    this.studied = { item: looking, from: player.position.clone(), room: player.room, time: clock.time };
    this.studying = null;
  }

  private updateStudied() {
    const st = this.studied;
    if (!st) return;
    const g = this.ghost;
    const { clock, player, movers } = this.world;
    const since = clock.time - st.time;
    if (since > STUDIED_WITHIN || !st.item.isResting) {
      this.studied = null;
      return;
    }
    const lies = this.world.roomAt(st.item.mesh.position);
    if (since < STUDIED_AFTER || g.room !== lies || player.room === lies) return;
    const floor = new Vector3(st.from.x, 0, st.from.z);
    floor.y = floorAt(floor.x, floor.z);
    const isDoll = st.item.mesh.name === "doll";
    if ((isDoll && movers.rocker.swing !== 0) || player.canSee(st.item.mesh.position) || player.canSee(floor.add(new Vector3(0, 0.1, 0)))) return;
    if (!this.act({ kind: "studied", item: st.item, from: floor })) return;
    this.studied = null;
    this.once.add("studied");
  }

  /** Put where they stood looking at it; the doll, turned to look back at where they stood. */
  private moveStudied(item: Item, from: Vector3): Omen {
    const { clock } = this.world;
    const isDoll = item.mesh.name === "doll";
    if (isDoll) item.face(from);
    else item.moveTo(from, Math.random() * 6);
    const at = item.mesh.position.clone();
    const since = clock.time;
    const { name } = item.mesh;
    return {
      at,
      seen: () =>
        isDoll
          ? vary("note studied doll", ["The doll's turned to where I stood looking at it", "The doll is facing the spot where I stood and looked at it"])
          : vary("note studied", [`${The(name)} is on the floor, right where I stood looking at it`, `I stood here looking at ${the(name)}. Now it's here, on the floor`]),
      sight: 0.8,
      // Put down, it takes a moment to settle.
      lasts: () => (item.isResting || clock.time - since < SETTLING) && Vector3.Distance(item.mesh.position, at) < 0.3 && clock.time - since < FOUND_FOR,
      ending: { after: 0.5 },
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
    const hall = this.world.house.rooms.hallway;
    const other = door.rooms.find((r) => r !== player.room) ?? door.rooms[0];
    return other === hall && door.rooms.some((r) => r !== hall) ? door.rooms.find((r) => r !== hall)!.name : other.name;
  }

  private distance(room: Room) {
    const p = this.ghost.position;
    return Math.hypot((room.minX + room.maxX) / 2 - p.x, (room.minZ + room.maxZ) / 2 - p.z);
  }
}
