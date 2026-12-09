import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import { recall, remember } from "./storage";
import { vary } from "./vary";
import type { World } from "./world";

/** What it can have of them. */
export type Taking = "voice" | "heart" | "ways";
export const TAKINGS: Taking[] = ["voice", "heart", "ways"];

/**
 * How much each thing they do gives it, out of a whole. Talking on the radio near it, calling out where it hears, and the times it
 * talks for them get it their voice; how well it knows their heart (`testimony.heartKnown`), from their fear near it, gets it
 * that; and what it learns of how they go about (`habits.ts`) gets it their ways.
 */
const GIVES = {
  /** Their radio, near it. 0.22 until 2026-12-05: a player on the radio ten times a visit never once gave it their voice that way. */
  talked: 0.3,
  /** Calling out, heard. */
  calledOut: 0.28,
  /** It talked to dispatch for them and was believed. */
  answered: 0.3,
  /** Each of how well it knows their heart, 0..1. */
  heartKnown: 1.7,
  /** Their heart too fast for dispatch to tell it. */
  racing: 0.25,
  /** Each time it learned a place they hide in, a place they keep to, a lamp they always light, a thing they always throw. */
  hid: 0.2,
  camped: 0.3,
  lit: 0.1,
  threw: 0.1,
};
/**
 * How near it has to be to their voice for all of it to count, metres, and what counts from anywhere in the house. Near only, the
 * radio gave it their voice twice in 48 measured visits of eight to fourteen calls each: it was all from being found.
 */
const HEARS_VOICE = 9;
const OVERHEARD = 0.6;

/** Seconds after coming around, or after it leaves them be, that what it took shows. */
const SHOWS_AFTER = { voice: 11, heart: 2.5, ways: 4 };
/** How many of their own heartbeats the lamp over them keeps. */
const BEATS_SHOWN = 7;
/** Metres a step, and seconds between, of it walking off in their boots. */
const STRIDE = 0.75;
const STEP_EVERY = 0.52;
/** In how many visits dispatch says what each means, the first time it's gone: shown alone, nobody knew what had changed. */
const EXPLAINED = "takingsExplained";
const EXPLAINS = 2;
const MEANS: Record<Taking, string> = {
  voice: "Something in there has your voice now. From here on, not everything on this channel is me. If I sound wrong, ask me if that was me.",
  heart: "It's had a good listen to your heart. It'll feel it from further off now, when it's going hard. Get it down before it's near you.",
  ways: "It's been watching how you work. It'll look where you've hidden before, and it can pass for you, walking about. Don't do things the same way twice.",
};

/**
 * What it has of them (2026-12-05). The stages say how far it has got hold of them; this says what it can do with them. Each comes
 * of something they did, so two visits go two ways, and every way it gets worse can be traced back. Until it has their voice their
 * radio is their own, and dispatch is only dispatch; until it has their heart, dispatch takes their word; until it has their ways,
 * it can't be them. Being found gives it one, all at once (`take`). The last stage of the hold has all three.
 */
export class Taken {
  private readonly amount: Record<Taking, number> = { voice: 0, heart: 0, ways: 0 };
  /** In the order it got them, for the overlay and the report. */
  readonly order: Taking[] = [];
  /** Times it has found them this visit. The first, it lets them be. */
  found = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** For a visit left in the middle (`kept.ts`). */
  keep() {
    return { amount: { ...this.amount }, order: [...this.order], found: this.found };
  }

  restore(kept: ReturnType<Taken["keep"]>) {
    Object.assign(this.amount, kept.amount);
    this.order.push(...kept.order);
    this.found = kept.found;
  }

  /** It can use it: it got it, or it has them altogether. */
  has(what: Taking) {
    return this.amount[what] >= 1 || this.world.hold.stage === 3;
  }

  /** It got it itself, not only with the last stage. */
  got(what: Taking) {
    return this.amount[what] >= 1;
  }

  /** For the overlay: how far along each is. */
  get summary() {
    return TAKINGS.map((t) => `${t} ${this.amount[t] >= 1 ? "taken" : this.amount[t].toFixed(2)}`).join(", ");
  }

  add(what: Taking, amount: number) {
    // Once it's been read out it takes nothing more. It's what it has of the host only: while it's after a guest
    // (`pursuit.ts`, `world.player` is their stand-in), what it learns of them isn't the host's.
    if (amount <= 0 || this.amount[what] >= 1 || this.world.reading.isDone || this.world.lost.elsewhere) return;
    this.amount[what] = Math.min(1, this.amount[what] + amount);
    if (this.amount[what] < 1) return;
    this.order.push(what);
    // Got slowly, it shows all the same, once: every way it gets worse has a moment they can point to. Not at the last stage,
    // which has all of it and says so itself.
    if (this.world.hold.stage < 3) this.show(what);
  }

  /** Something they said, out loud or on the radio, at `at`. `kind` what it was. */
  heardVoice(ghost: Ghost, at: Vector3, kind: "talked" | "calledOut") {
    if (this.world.hold.stage === 0) return;
    this.add("voice", GIVES[kind] * (Vector3.Distance(at, ghost.position) > HEARS_VOICE ? OVERHEARD : 1));
  }

  answered() {
    this.add("voice", GIVES.answered);
  }

  heartLearned(amount: number) {
    this.add("heart", GIVES.heartKnown * amount);
  }

  racing() {
    this.add("heart", GIVES.racing);
  }

  learned(what: "hid" | "camped" | "lit" | "threw", times = 1) {
    this.add("ways", GIVES[what] * times);
  }

  /** All of one at once. Which goes by how it found them; what it already has, the next it hasn't. Null if it has everything. */
  take(prefer: Taking): Taking | null {
    const what = !this.got(prefer) ? prefer : TAKINGS.find((t) => !this.got(t));
    if (!what) return null;
    this.amount[what] = 1;
    this.order.push(what);
    return what;
  }

  /**
   * One plain thing to say it's gone, once they're on their feet: dispatch answering a call they never made, the lamp over them
   * catching their own pulse, or their own boots walking off in the next room and a door shut the way they shut doors.
   */
  show(what: Taking, tries = 6) {
    const { clock } = this.world;
    clock.after(SHOWS_AFTER[what], () => {
      // Not once it's been read out, and not over something bigger: gone under, looking for them, or shown to them just now.
      const { lost, player, reading } = this.world;
      if (reading.isDone) return;
      if (lost.isOn || this.ghost.search || this.ghost.isShowing || !this.world.isIndoors(player.position)) {
        if (tries > 0) this.show(what, tries - 1);
        return;
      }
      this.explain(what);
      if (what === "voice") this.showVoice();
      else if (what === "heart") this.world.hold.borrow(BEATS_SHOWN);
      else this.showWays();
    });
  }

  /** What it means for them, from dispatch at the next quiet moment, in their first visits that it happens in. */
  private explain(what: Taking) {
    const told = recall<Record<string, number>>(EXPLAINED, {});
    if ((told[what] ?? 0) >= EXPLAINS) return;
    remember(EXPLAINED, { ...told, [what]: (told[what] ?? 0) + 1 });
    this.world.walkie.tellWhenQuiet(MEANS[what]);
  }

  private showVoice(tries = 6) {
    const { walkie, clock, reading } = this.world;
    if (walkie.isSignedOff || reading.isDone) return;
    const line = vary("taken voice", [
      "Twelve, say again. You cut out after all quiet.",
      "Copy your last, Twelve. You sounded a long way off.",
      "Twelve, you just called it clear. Confirm?",
      "Go ahead, Twelve. You keyed up and said nothing.",
    ]);
    if (!walkie.isOff && walkie.isFree) return void walkie.remark(line);
    if (tries > 0) clock.after(3, () => this.showVoice(tries - 1));
  }

  /** Boots, theirs, going away through the next room, and a door eased shut behind them. */
  private showWays() {
    const { audio, clock, doors, player, reading } = this.world;
    if (reading.isDone) return;
    // Not one they're standing in.
    const door = doors.filter((d) => d.rooms[0] !== d.rooms[1] && d.rooms.includes(player.room) && !d.isMoving && Vector3.Distance(d.center, player.position) > 1.6).sort((a, b) => Vector3.DistanceSquared(a.center, player.position) - Vector3.DistanceSquared(b.center, player.position))[0];
    if (!door) return;
    const beyond = door.rooms[0] === player.room ? door.rooms[1] : door.rooms[0];
    const from = new Vector3(door.center.x, 0, door.center.z);
    const away = beyond.light.position.subtract(from);
    away.y = 0;
    const toward = away.length() > 0.01 ? away.normalize() : Vector3.Zero();
    const steps = 6;
    for (let i = 0; i < steps; i++) clock.after(i * STEP_EVERY, () => audio.searcherStep(from.add(toward.scale(0.6 + i * STRIDE))));
    clock.after(steps * STEP_EVERY + 0.6, () => {
      if (reading.isDone) return;
      if (door.isOpen && !door.isMoving && !door.isHeld) door.close();
    });
  }
}
