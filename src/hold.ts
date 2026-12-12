import type { Vector3 } from "./babylon";
import { MINUTE } from "./clock";
import type { Ghost } from "./ghost";
import { LAST } from "./shift";
import { imitationOf, SECOND_THUMP, type Imitation } from "./tape";
import { vary } from "./vary";
import { isRoadside } from "./site";
import type { World } from "./world";

/** 0: it could all be explained. 1: it has noticed them. 2: it's working against them. 3: it has them, until they leave. */
export type Stage = 0 | 1 | 2 | 3;

/**
 * The first sooner and the last later (2026-12-05, `npm run pacing -- --matrix`): a five-minute visit hardly ever got as far as it
 * noticing them, and a player working the case reached the last stage at 6 to 10 minutes, the rest of the visit all climax.
 */
// The first 0.13 until 2026-12-11: with what it lets them notice held to a bank (`rhythm.ts`), a careful first visit had too little
// noticed in eight minutes to have it notice them at all. The second stays where it was, so it's now about eight minutes off, not five.
const REACHED_AT = [0, 0.11, 0.52, 0.97];
/**
 * Lulls that have to have passed since the last stage before the next is taken, and then only as something builds. However fast
 * it's earned, each stage gets room to be felt. Two before the last held it back four or five minutes past being earned, and on a
 * drowsy or short visit it often never came.
 */
const LULLS_BEFORE = [0, 1, 1, 1];
/** The most it comes to before something brings the last stage on. */
const MOST_UNBROUGHT = 0.9;
/**
 * What adds to it. None of it is time alone. What simply happens to them (being where it happened, being frightened near it) was
 * cut by about a third (2026-12-01): bots that only stood about reached the last stage in under six minutes, a third of it from
 * standing in that room and another third from their heart. What they do (calls caught, doing as told) is as it was, so playing
 * well brings it on as soon as before.
 */
const ADDS = {
  /** Something it did that they noticed, and it showing itself. */
  // Was 0.0165: once the bots caught calls as players do, one working the case had it all at six to eight minutes (2026-12-05).
  // Then 0.0145, until threads went somewhere and more of what it did was heard: the last stage came at 5.5 to 7.5 again.
  noticed: 0.013,
  shown: 0.05,
  /** Being found when it went looking for them. */
  found: 0.03,
  /** Doing as they were told in dispatch's voice. */
  obeyed: 0.12,
  /** Finding a call of its own out, and taking back one of theirs. */
  caught: 0.14,
  mistaken: 0.08,
  /** Letting it hear all of a frightened heart. */
  heart: 0.22,
  /** A second in the room where it happened, and a second of it being kept entirely from what it wants. */
  place: 0.0014,
  denied: 0.0013,
  /** Each note played on its own household's piano, or throw of its own household's ball: it teaches them something, and it costs. */
  handled: 0.005,
  /** Each line earlier visits left standing. */
  standing: 0.035,
};
/** What earlier visits left standing gives at most this head start: six lines of it was nearly the first stage before going in. */
const STANDING_MOST = 0.1;
/** Being given what it wants holds these back, down to a share of them. What the player does counts all the same. */
const LEAST_SHARE = 0.65;
const HELD_BACK = new Set<string>(["noticed", "place", "denied"]);

/** Seconds of silence before the house's heart is first heard, and between one door easing open and the next. */
const HUSH = 3;
const DOOR_GAP = 0.8;
/** How fast a beat shows in the lamps, and how long it takes to fade. */
const RISES = 16;
const FADES = 0.19;
/**
 * The ember left in every lamp between beats once it has them, as a share of a full beat: never quite out, so each beat is a
 * swell in a red that's always there rather than a flash out of black (2026-12-01).
 */
const EMBER_FLOOR = 0.12;
/** And by the end of the last stage, which rises all the way through. */
const EMBER_LAST = 0.4;
const IMITATED_STRENGTH = 0.8;
/** Per second, how fast the ember comes and goes with the beat being held back. */
const EMBER_FOLLOWS = 2;

/**
 * How far the house has got hold of the player. It's moved by what they do and never by the clock, and once it has reached a
 * stage it doesn't go back. In the last, the house beats like a heart: theirs, unless the ghost is in the room with them.
 */
export class Hold {
  stage: Stage = 0;
  /** 0..1 */
  level: number;
  /** The visit is over, something was left standing, and it's still going. */
  goesOn = false;
  /** There's nothing to have hold of them. */
  private isReleased = false;
  /** For testing: the stage it's kept at. */
  private keptAt: Stage | null = null;
  private beatsFrom = Infinity;
  /** The ember between beats just now: out while the beat is held back, so the quiet is quiet. */
  private ember = 0;
  private imitation: Imitation | null = null;
  private nextBeat = 0;
  private beats = 0;
  private thump = 0;
  private shown = 0;
  /** How many lulls had ended when the stage was last reached. */
  private lullsAtStage = 0;
  /** Every call has been caught. */
  private isComplete = false;
  /** Their own heartbeats the lamps still have to show, before the last stage: it has their heart now (`taken.ts`). */
  private borrowed = 0;
  /** Something has brought the last stage on (`bringOn`). Without it, however much it has of them, it waits. */
  private isBroughtOn = false;
  /** When it took hold, on the game's clock. */
  private heldAt = Infinity;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.level = Math.min(STANDING_MOST, ADDS.standing * world.statement.standing.length);
    world.heart.onBeat = () => this.theirs();
  }

  add(what: Exclude<keyof typeof ADDS, "standing">, amount = 1) {
    if (this.isReleased || this.keptAt !== null) return;
    const share = HELD_BACK.has(what) ? Math.min(1, Math.max(LEAST_SHARE, 1 + this.ghost.longing)) : 1;
    // What happens to each officer counts for their share: the time it's kept from what it wants is the house's, and counts whole.
    const company = what === "denied" || what === "place" ? 1 : this.world.company;
    // Short of the last stage, which isn't had by adding up (`bringOn`).
    this.level = Math.min(this.isBroughtOn ? 1 : MOST_UNBROUGHT, this.level + (ADDS[what] * amount * share * this.world.wakefulness) / company);
  }

  /** Everything it had to say has come out. What's left comes with the next thing to build, without waiting out a lull. */
  complete() {
    if (this.isReleased || this.keptAt !== null) return;
    this.isComplete = true;
    this.bringOn();
  }

  /**
   * The last stage is theirs to bring on, or the night's (2026-12-08). It came of what the house did, at its own pace, at eight
   * or nine minutes into visits of twenty, and then never ended: most of a visit was the climax. Now it takes hold when they've
   * caught every call, when they ask for it to be let go (right or wrong: standing there with the means brought it on at
   * first, which started the last minutes for somebody only walking through with a thing in their hand),
   * when it starts to leave as them, or when the shift has only minutes left (`shift.ts`). And it lasts those minutes.
   */
  bringOn() {
    if (this.isReleased || this.keptAt !== null) return;
    this.isBroughtOn = true;
    this.level = 1;
  }

  /** At once, whatever it's doing: what they've begun (`reading.ts`) is done in a house that has hold of them, never before it. */
  takeHoldNow() {
    if (this.isReleased || this.keptAt !== null || this.stage === 3) return;
    this.isBroughtOn = true;
    this.level = 1;
    this.takeHold();
  }

  /** 0..1 through the last stage: how near the end of it is. What it does comes faster, and the lamps never go as far down. */
  get pressure() {
    if (this.stage < 3 || this.isReleased) return 0;
    return Math.min(1, Math.max(0, (this.world.clock.time - this.heldAt) / (LAST * MINUTE)));
  }

  /** For a visit left in the middle (`kept.ts`). */
  keep() {
    return { level: this.level, stage: this.stage, isComplete: this.isComplete, isBroughtOn: this.isBroughtOn };
  }

  /** It has them as far as it had. The last stage takes hold again at its next chance, as it did the first time. */
  restore(kept: ReturnType<Hold["keep"]>) {
    this.level = kept.level;
    this.stage = Math.min(2, kept.stage) as Stage;
    this.isComplete = kept.isComplete;
    this.isBroughtOn = kept.isBroughtOn ?? kept.stage === 3;
    // Had it taken hold, the lulls it waits for were waited for then.
    this.lullsAtStage = this.ghost.rhythm.lullsEnded - (kept.stage === 3 ? LULLS_BEFORE[3] : 0);
  }

  /** For testing: goes to a stage and stays there, as if just reached. From null it goes on from where it is. */
  keepAt(stage: Stage | null) {
    if (this.isReleased) return;
    this.keptAt = stage;
    if (stage === null) return;
    this.level = REACHED_AT[stage];
    this.isBroughtOn = stage === 3;
    // The last has to take hold, which waits for its chance, and only for that: not for the stages before it to come in turn.
    if (stage === 3) {
      if (this.stage < 2) this.stage = 2;
      return;
    }
    this.stage = stage;
    this.lullsAtStage = this.ghost.rhythm.lullsEnded;
    this.stopBeating();
  }

  /** It lets go of them. */
  release() {
    this.isReleased = true;
    this.stage = 0;
    this.level = 0;
    this.stopBeating();
  }

  private stopBeating() {
    this.beatsFrom = Infinity;
    this.imitation = null;
    this.borrowed = 0;
    this.thump = this.shown = 0;
    for (const room of this.world.rooms) room.setBeat(0, false);
  }

  update(dt: number) {
    const { player, past } = this.world;
    if (this.isReleased) return;
    if (player.enteredAt !== null && this.world.isIndoors(player.position)) {
      this.add("denied", Math.max(0, this.ghost.longing) * dt);
      if (player.room === past.place) this.add("place", dt);
      this.advance();
    }
    this.updateBeat(dt);
  }

  private advance() {
    const { stage } = this;
    if (stage === 3 || this.level < REACHED_AT[stage + 1]) return;
    if (stage === 2 && !this.isBroughtOn) return;
    const { rhythm } = this.ghost;
    const isKept = this.keptAt === 3;
    // Brought on, it doesn't wait for the house's own pace: what they did is what it answers.
    const waits = this.isBroughtOn ? false : rhythm.isLull || (!this.isComplete && rhythm.lullsEnded - this.lullsAtStage < LULLS_BEFORE[stage + 1]);
    if (!isKept && waits) return;
    if (stage < 2) {
      this.stage = (stage + 1) as Stage;
      this.lullsAtStage = rhythm.lullsEnded;
    } else if (this.world.claim.state === null && !this.world.walkie.isBusy && !this.world.notebook.isWriting && !this.ghost.isShowing && !this.ghost.rhythm.isHushed && !this.world.lost.isOn && !this.world.reading.isOn) this.takeHold();
  }

  /** The lamps go, and the sounds outside. Then a heart, from where it happened, and every door opens a hand's width. */
  private takeHold() {
    this.stage = 3;
    const { audio, clock, doors, heart, notebook, player, rooms } = this.world;
    this.heldAt = clock.time;
    this.world.shift.lastStage();
    this.beatsFrom = clock.time + HUSH;
    audio.hush(HUSH + 4);
    for (const room of rooms.filter((r) => r.lit)) {
      room.flicker.start(0.5);
      clock.after(0.5, () => {
        if (this.isReleased) return;
        room.setLit(false);
        audio.click(room.light.position);
      });
    }
    player.flicker.start(0.5, HUSH - 0.5);
    const shut = doors.filter((d) => !d.isOpen && !d.isMoving && !d.isLocked);
    shut.forEach((door, i) => clock.after(HUSH + 2 + i * DOOR_GAP, () => this.isReleased || door.isOpen || door.isMoving || door.ease()));
    const text = vary("note hold", isRoadside ? ["It all went out. Then there was a heart, in the walls", "The building has a heartbeat. I think it's mine", "Everything stopped, and then the building began to beat"] : ["It all went out. Then there was a heart, in the walls", "The house has a heartbeat. I think it's mine", "Everything stopped, and then the house began to beat"]);
    notebook.addOnceOver({ text, kind: "hold", room: player.room.name, weight: Infinity }, { after: HUSH + 2.5 });
    clock.after(HUSH, () => heart.frighten(0.7));
    clock.after(HUSH + 6, () => audio.score.motif(0.8));
  }

  /** Nothing that could be mistaken for the heart on a tape. */
  private get isBeating() {
    const { clock, heart, walkie } = this.world;
    return clock.time >= this.beatsFrom && !walkie.isTaping && (!heart.hushed || this.goesOn);
  }

  /**
   * The next `beats` of their own heart are in the lamp over them, as every lamp's will be at the last stage, and then gone: a
   * moment of knowing it has their heart, long before it has them.
   */
  borrow(beats: number) {
    if (this.isReleased || this.stage === 3) return;
    this.borrowed = beats;
  }

  /** One beat of the player's own heart. */
  private theirs() {
    if (this.borrowed > 0 && this.stage < 3 && !this.isReleased && !this.world.heart.hushed && !this.world.walkie.isTaping) {
      this.borrowed--;
      const { strength } = this.world.heart.pulse;
      // From the lamp over them, not from where it happened: it's theirs.
      const at = this.world.player.room.light.position;
      this.beat(0.5 + 0.5 * strength, at);
      this.world.clock.after(SECOND_THUMP, () => this.isReleased || this.world.walkie.isTaping || this.beat(0.3 + 0.3 * strength, at));
      return;
    }
    if (!this.isBeating || this.imitation || this.goesOn) return;
    const { strength } = this.world.heart.pulse;
    this.beat(strength);
    this.world.clock.after(SECOND_THUMP, () => this.isBeating && this.beat(0.6 * strength));
  }

  private updateBeat(dt: number) {
    if (this.stage < 3) return this.updateBorrowed(dt);
    const { clock, testimony, rooms } = this.world;
    const isWithThem = this.goesOn || (this.ghost.playerInRoom && this.world.isIndoors(this.world.player.position));
    if (!isWithThem) this.imitation = null;
    else if (!this.imitation) {
      this.imitation = imitationOf(testimony.heartKnown, 1);
      this.beats = 0;
      this.nextBeat = clock.time + 0.5;
    }
    if (this.imitation && this.isBeating && clock.time >= this.nextBeat) {
      for (const at of this.imitation.thumps(this.beats)) clock.after(at, () => this.isBeating && this.beat(IMITATED_STRENGTH));
      this.nextBeat = clock.time + this.imitation.gap(this.beats++);
    }

    this.thump *= Math.exp(-dt / FADES);
    this.shown += (this.thump - this.shown) * (1 - Math.exp(-dt * RISES));
    const isHeld = clock.time >= this.beatsFrom;
    const shown = this.shown < 0.004 ? 0 : this.shown;
    const ember = this.isBeating ? EMBER_FLOOR + (EMBER_LAST - EMBER_FLOOR) * this.pressure : 0;
    this.ember += (ember - this.ember) * (1 - Math.exp(-dt * EMBER_FOLLOWS));
    if (Math.abs(ember - this.ember) < 1e-3) this.ember = ember;
    const beat = isHeld ? this.ember + (1 - this.ember) * shown : shown;
    for (const room of rooms) room.setBeat(beat, isHeld);
  }

  /**
   * Before the last stage, only what's borrowed, and only in the lamp over them: every lamp in the house beating red is the last
   * stage's, and spent mid-visit it was spent. Nothing every frame once that's gone.
   */
  private updateBorrowed(dt: number) {
    if (this.borrowed <= 0 && this.shown === 0 && this.thump === 0) return;
    this.thump *= Math.exp(-dt / FADES);
    this.shown += (this.thump - this.shown) * (1 - Math.exp(-dt * RISES));
    if (this.thump < 0.004 && this.shown < 0.004) this.thump = this.shown = 0;
    const over = this.world.isIndoors(this.world.player.position) ? this.world.player.room : null;
    for (const room of this.world.rooms) room.setBeat(room === over ? this.shown : 0, false);
  }

  private beat(strength: number, at = this.source) {
    this.thump = Math.max(this.thump, strength);
    this.world.audio.houseBeat(at, strength);
  }

  private get source(): Vector3 {
    const at = this.world.past.place.light.position.clone();
    at.y = 0.6;
    return at;
  }
}
