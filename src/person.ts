import { Vector3 } from "./babylon";
import { rollOf, seedOf } from "./caseNumber";
import type { Ghost } from "./ghost";
import { APART, PASSAGES, type Room } from "./house";
import type { Household, Past } from "./past";
import type { World } from "./world";

/**
 * Who it was. The ghost is always one of eight people: one it was done to, or, staying out of
 * spite, whoever did it. What kind of ghost it is says how it goes about things; who it was says how it does them: its step,
 * what's on the air near it, what it does with its hands, its hour, the room it keeps out of, what it does when their legs go,
 * and the words that slip into its copy of their voice. Every trait is shared by two people at least, and three times in ten
 * it's anybody's, so it leans toward who it was and never settles it, like the build it's given (`figure.ts`).
 */
/** What it has with it, seen or heard (`figure.ts`, `audio.ts`): each is two people's, as every trait is. */
export type Carried = "keys" | "watch" | "ember" | "wheels";
export type Who = "child" | "old man" | "lodger" | "patient" | "father" | "old woman" | "landlord" | "nurse";
export type Gait = "shuffle" | "heavy" | "light" | "even";
export type Smell = "pipe" | "cigarettes" | "antiseptic" | "sweet";
export type Habit = "knocks first" | "rounds" | "hums" | "coughs" | "counts" | "hides";
export type Down = "waits by" | "stands over" | "keeps off";

export const VICTIM: Record<Household, Who> = { family: "child", elderly: "old man", lodger: "lodger", nurse: "patient" };
export const CULPRIT: Record<Household, Who> = { family: "father", elderly: "old woman", lodger: "landlord", nurse: "nurse" };

/** A word or two of theirs that gets into a line it says as the officer. Null when it doesn't fit that line. */
type Leak = (text: string) => string | null;
const after = (words: string) => (text: string) => `${text.replace(/[.?!]*$/, "")}. ${words}`;
const before = (words: string) => (text: string) => `${words} ${text[0].toLowerCase()}${text.slice(1)}`;
const swap = (from: RegExp, to: string) => (text: string) => (from.test(text) ? text.replace(from, to) : null);
/** A nurse's "we", which is nobody's but a nurse's (or a parent's to a child). */
const WE: Leak = (text) => {
  if (!/\b(I|I'm|I've|my|me)\b/.test(text)) return null;
  return text.replace(/\bI'm\b/g, "we're").replace(/\bI've\b/g, "we've").replace(/\bI\b/g, "we").replace(/\bmy\b/g, "our").replace(/\bme\b/g, "us").replace(/^we/, "We");
};

interface Profile {
  gait: Gait;
  smell: Smell;
  habits: [Habit, Habit];
  down: Down;
  carries: Carried;
  /** Lower or higher than the hum and cough are made at. */
  voice: number;
  leaks: Leak[];
}
const PROFILES: Record<Who, Profile> = {
  child: { gait: "light", smell: "sweet", carries: "wheels", habits: ["counts", "hides"], down: "waits by", voice: 1.5, leaks: [after("Don't tell."), swap(/\bthe (house|building)\b/, "our $1")] },
  "old man": { gait: "shuffle", smell: "pipe", carries: "watch", habits: ["hums", "coughs"], down: "keeps off", voice: 0.82, leaks: [before("Now then."), after("Mind how you go.")] },
  lodger: { gait: "even", smell: "cigarettes", carries: "ember", habits: ["coughs", "hides"], down: "keeps off", voice: 1, leaks: [after("Not my business."), after("I keep to my room.")] },
  patient: { gait: "shuffle", smell: "antiseptic", carries: "wheels", habits: ["coughs", "counts"], down: "keeps off", voice: 1.05, leaks: [after("I'm so tired."), after("Is it time?")] },
  father: { gait: "heavy", smell: "cigarettes", carries: "ember", habits: ["rounds", "coughs"], down: "stands over", voice: 0.9, leaks: [before("Right."), after("Nobody goes in there.")] },
  "old woman": { gait: "light", smell: "sweet", carries: "watch", habits: ["hums", "knocks first"], down: "waits by", voice: 1.35, leaks: [before("Oh dear."), after("Mind your feet, dear.")] },
  landlord: { gait: "heavy", smell: "pipe", carries: "keys", habits: ["rounds", "knocks first"], down: "stands over", voice: 0.92, leaks: [swap(/\bthe (house|building)\b/, "the property"), after("I've the keys.")] },
  nurse: { gait: "even", smell: "antiseptic", carries: "keys", habits: ["knocks first", "hums"], down: "waits by", voice: 1.3, leaks: [WE, after("There we are.")] },
};
const ALL_GAITS: Gait[] = ["shuffle", "heavy", "light", "even"];
const ALL_SMELLS: Smell[] = ["pipe", "cigarettes", "antiseptic", "sweet"];
const ALL_HABITS: Habit[] = ["knocks first", "rounds", "hums", "coughs", "counts"];
const ALL_CARRIED: Carried[] = ["keys", "watch", "ember", "wheels"];
const ALL_DOWNS: Down[] = ["waits by", "stands over", "keeps off"];

/** How often a trait is who it was, and not anybody's. */
const TRUE_TRAIT = 0.7;
/** How often there's a room it keeps out of. */
const SHUNS = 0.6;
/** Semitones its three hummed notes can be, from the first: a phrase anybody might have, never a known tune. */
const HUM_STEPS = [-5, -3, -2, 2, 3, 4, 5, 7];
/** How often a call it makes as them has a word of its own in it (`Testimony.call`). */
export const LEAKS = 0.35;
/** Metres from them it goes to wait by them, or stand over them, when their legs have gone; and the furthest it comes from. */
const BY = 1.4;
const OVER = 0.7;
const COMES_FROM = 16;
/** Seconds between its breaths while it waits by them. */
const BREATHES = [4, 6.5];
/** The part of the case number that's who it was: apart from the rolls that build the house, so the house stays the same. */
const PERSON_PART = 431;
/** Metres from it its watch is heard ticking, and where on it the watch is, from its head. */
const WATCH_HEARD = 2.2;
const WRIST = new Vector3(0, 0.6, 0);

export class Person {
  readonly who: Who;
  readonly gait: Gait;
  readonly smell: Smell;
  readonly habits: Habit[];
  readonly down: Down;
  /**
   * What it has with it: a child's pull toy or a drip stand on castors, a bunch of keys, a watch, or a lit cigarette. Heard with its
   * steps or, the watch, ticking when it's near and still; the keys, watch and cigarette seen on the figure.
   */
  readonly carries: Carried;
  /** Minutes past the hour on the radio's clock when it does its own small thing, every hour it's there. */
  readonly hour: number;
  /** Its three hummed notes, as how much higher than the sample each is. */
  readonly tune: number[];
  readonly voice: number;
  /** A room it never goes into of its own accord. A search, or something it's after, still does. */
  readonly shuns: Room | null;
  readonly leaks: Leak[];
  /** Its hour is now, while `tryTo` asks whether it would. */
  isHour = false;
  /** How many pieces of that night have been heard so far (`thatNight.ts`), so the next is the one after. */
  relived = 0;
  private lastHour = -1;
  /** When its watch ticks next, and whether it's the tock. */
  private nextTick = 0;
  private isTock = false;
  private wasDown = false;
  private waiting: { until: number; nextBreath: number; at: Vector3 } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
    past: Past,
  ) {
    const roll = rollOf(seedOf(PERSON_PART));
    const pick = <T>(own: T, all: T[]) => (roll() < TRUE_TRAIT ? own : all[Math.floor(roll() * all.length)]);
    this.who = ghost.haunting.name === "spiteful" ? CULPRIT[past.by] : VICTIM[past.household];
    const profile = PROFILES[this.who];
    this.gait = pick(profile.gait, ALL_GAITS);
    this.smell = pick(profile.smell, ALL_SMELLS);
    // One of its two may be anybody's. Never left with only hiding, which isn't something it does on its hour.
    const habits = [profile.habits[0], pick(profile.habits[1], ALL_HABITS)];
    this.habits = [...new Set(habits)];
    this.down = pick(profile.down, ALL_DOWNS);
    this.voice = profile.voice;
    this.leaks = profile.leaks;
    this.hour = Math.floor(roll() * 60);
    this.tune = [0, HUM_STEPS[Math.floor(roll() * HUM_STEPS.length)], HUM_STEPS[Math.floor(roll() * HUM_STEPS.length)]].map((s) => profile.voice * 2 ** (s / 12));
    const shunned = world.rooms.filter((r) => !PASSAGES.includes(r.name) && !APART.includes(r.name) && r !== ghost.favorite && r !== past.place && r !== past.other.place);
    const shuns = roll() < SHUNS && shunned.length > 0 ? shunned[Math.floor(roll() * shunned.length)] : null;
    this.shuns = shuns;
    // Rolled last, so that every case's other traits stay what they were.
    this.carries = pick(profile.carries, ALL_CARRIED);
    world.audio.belongings = this.carries;
    world.audio.gait = this.gait;
    if (import.meta.env.DEV) {
      const asked = new URLSearchParams(location.search).get("who");
      if (asked && asked in PROFILES) {
        const chosen = PROFILES[asked as Who];
        Object.assign(this, { who: asked as Who, ...chosen, habits: chosen.habits, tune: this.tune.map((t) => (t / profile.voice) * chosen.voice) });
      }
      world.audio.gait = this.gait;
      world.audio.belongings = this.carries;
    }
  }

  has(habit: Habit) {
    return this.habits.includes(habit);
  }

  /** A word of its own into a line it says as them, or the line as it was if none fits. */
  leak(text: string) {
    for (const leak of [...this.leaks].sort(() => Math.random() - 0.5)) {
      const leaked = leak(text);
      if (leaked) return leaked;
    }
    return text;
  }

  /** Each frame, on the host. */
  update() {
    const { world, ghost } = this;
    const { clock, player } = world;
    if (ghost.isAtRest || world.reading.isOn || world.reading.isDone || player.enteredAt === null) return;
    // Its watch, heard only right beside it while it keeps still: in the dark, or from inside where they hide.
    if (this.carries === "watch" && clock.time >= this.nextTick) {
      this.nextTick = clock.time + 0.5;
      this.isTock = !this.isTock;
      const near = Math.hypot(ghost.position.x - player.position.x, ghost.position.z - player.position.z);
      if (!ghost.isMoving && near < WATCH_HEARD) world.audio.watchTick(ghost.head.subtract(WRIST), this.isTock);
    }
    // Its hour, on the radio's clock, which is the only one that goes: once an hour, if it's free to.
    const minutes = clock.minutesAt();
    if (minutes % 60 === this.hour && minutes !== this.lastHour && world.isIndoors(player.position)) {
      // Tried until it's done, for as long as it's that minute: it may be busy just as the minute comes.
      this.isHour = true;
      if (ghost.tryTo("habit")) this.lastHour = minutes;
      this.isHour = false;
    }
    this.watchThemDown();
  }

  /** Their legs gone (`collapse.ts`): what it does about somebody on the floor is who it was. */
  private watchThemDown() {
    const { world, ghost } = this;
    const { player, clock, audio } = world;
    const { phase, kind } = player.collapse;
    const isDown = phase !== null && kind !== "wall";
    if (isDown && !this.wasDown) this.cameDown();
    this.wasDown = isDown;
    const { waiting } = this;
    if (!waiting) return;
    if (!isDown || clock.time > waiting.until || ghost.search || ghost.isShowing) {
      this.waiting = null;
      return;
    }
    if (clock.time < waiting.nextBreath || Vector3.Distance(ghost.position, waiting.at) > 0.8) return;
    waiting.nextBreath = clock.time + BREATHES[0] + Math.random() * (BREATHES[1] - BREATHES[0]);
    const loud = this.down === "stands over" ? 1.3 : 0.8;
    audio.breath(ghost.head, false, loud);
  }

  private cameDown() {
    const { world, ghost } = this;
    const { player, clock } = world;
    if (ghost.isSeated || ghost.search || ghost.hand || ghost.lure || ghost.isShowing || ghost.quiet || ghost.rhythm.isHushed || ghost.isOpeningQuiet) return;
    const from = Vector3.Distance(ghost.position, player.position);
    if (from > COMES_FROM || !world.isIndoors(player.position)) return;
    const room = player.room;
    if (this.down === "keeps off") {
      // Away from them, and heard going: whoever it was wants nothing to do with it.
      const far = [...world.rooms].filter((r) => r !== room && !APART.includes(r.name)).sort((a, b) => distanceTo(b, player.position) - distanceTo(a, player.position))[0];
      if (far) ghost.walkTo(far, true);
      return;
    }
    const toward = ghost.position.subtract(player.position);
    toward.y = 0;
    if (toward.lengthSquared() < 0.01) toward.set(1, 0, 0);
    const at = player.position.add(toward.normalize().scale(this.down === "stands over" ? OVER : BY));
    at.x = Math.min(room.maxX - 0.35, Math.max(room.minX + 0.35, at.x));
    at.z = Math.min(room.maxZ - 0.35, Math.max(room.minZ + 0.35, at.z));
    at.y = ghost.position.y;
    ghost.creepTo(room, at, true);
    this.waiting = { until: clock.time + 20, nextBreath: clock.time + 2, at };
  }
}

const distanceTo = (room: Room, p: Vector3) => Math.hypot((room.minX + room.maxX) / 2 - p.x, (room.minZ + room.maxZ) / 2 - p.z);
