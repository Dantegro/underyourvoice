import { MINUTE } from "./clock";
import type { World } from "./world";

/**
 * Minutes on the night's clock from going in to dispatch calling it. Half that in the player's own minutes (`MINUTE`): a visit
 * worked to its end is about twenty of theirs, so there's room, and every time it has them under takes nine to seventeen
 * off it (`lostTime.ts`). Twice under leaves a careful player enough; three times leaves almost none.
 */
const SHIFT = 64;
/** Minutes left when dispatch first says so, and what the last stage gets once it has taken hold: five and a half of theirs
 * (three and a half left one wrong try at the reading no time for a second). */
const WARNS_AT = 16;
/** Minutes allowed for getting to the door, when the end is said before they've gone in. */
const WALK_IN = 2;
export const LAST = 11;
/** Seconds they have to walk out once it's called, before dispatch comes in for them. */
const OUT_WITHIN = 55;
/** And when it was never heard, the radio being off. */
const UNHEARD_WITHIN = 110;
/** How much of them it has to have, to try leaving as them when the time's up (`claim.level`). */
const PASSES_FROM = 0.34;

/**
 * The end of the shift (2026-12-08). The night's clock was only what the radio said: being found lost them minutes that nothing
 * depended on, and the last stage of the hold, once reached, went on for as long as they stayed. Now dispatch has them until a
 * time they're told, on the clock they carry. Lost time comes off it. With a few minutes left the house takes hold, if it
 * hasn't; and the house taking hold, however it's brought on, leaves only those few minutes. When they're gone it tries to leave
 * as them, if it can pass for them, and then dispatch has them out, on their feet or carried.
 */
export class Shift {
  /** Minutes past midnight it ends, by the clock that counts what they lost. Infinity until they're in. */
  private endsAt = Infinity;
  private hasWarned = false;
  private hasToldLast = false;
  /** It's been called: when, on the game's clock, and whether dispatch has said so. */
  private calledAt: number | null = null;
  private hasSaidOver = false;
  private isOverHeard = false;
  private isCarrying = false;
  /** To say when the radio's free: the latest only. */
  private toSay: { line: string; heard?: () => void } | null = null;

  constructor(private world: World) {}

  /** For a visit left in the middle (`kept.ts`): how much of it was left. */
  keep() {
    return { left: this.left, hasWarned: this.hasWarned, hasToldLast: this.hasToldLast };
  }

  restore(kept: ReturnType<Shift["keep"]>) {
    if (Number.isFinite(kept.left)) this.endsAt = this.world.clock.minutesAt() + Math.max(LAST, kept.left);
    this.hasWarned = kept.hasWarned;
    this.hasToldLast = kept.hasToldLast;
  }

  /** Minutes of it left, on the night's clock. */
  get left() {
    return this.endsAt - this.world.clock.minutesAt();
  }

  /** What a clock will say when it's over. Asked before they're in, that's when it's counted from: dispatch has said it. */
  get ends() {
    if (this.endsAt === Infinity) this.endsAt = this.world.clock.minutesAt() + SHIFT + WALK_IN;
    return this.timeAt(this.endsAt);
  }

  /** It's been called, and they're to come out. */
  get isCalled() {
    return this.calledAt !== null;
  }

  private timeAt(minutes: number) {
    return `${Math.floor(minutes / 60) % 24}:${String(Math.floor(minutes) % 60).padStart(2, "0")}`;
  }

  /** The house has taken hold: whatever was left of the night, only the last of it is now. */
  lastStage() {
    if (this.endsAt === Infinity) return;
    this.endsAt = Math.min(this.endsAt, this.world.clock.minutesAt() + LAST);
    if (this.hasToldLast) return;
    this.hasToldLast = this.hasWarned = true;
    this.world.clock.after(12, () => this.say(this.world.walkie.dispatch.lastMinutes(this.ends)));
  }

  private say(line: string, heard?: () => void) {
    this.toSay = { line, heard };
  }

  update() {
    const { claim, clock, hold, lost, player, reading, walkie } = this.world;
    if (player.enteredAt === null || reading.isDone || walkie.isSignedOff || this.isCarrying) return;
    if (this.endsAt === Infinity) this.endsAt = clock.minutesAt(player.enteredAt) + SHIFT;
    if (this.toSay && walkie.isFree && !walkie.isOff && !lost.isOn && !reading.isOn && !claim.isOpen) {
      const { line, heard } = this.toSay;
      this.toSay = null;
      walkie.say({ line: walkie.unprompted(line), linger: 2, heard });
    }
    const { left } = this;
    if (!this.hasWarned && left <= WARNS_AT) {
      this.hasWarned = true;
      this.say(walkie.dispatch.shiftEnding(Math.max(1, Math.round(left * (MINUTE / 60))), this.ends));
    }
    // With only the last of it left, the house takes hold, if nothing they did has brought it on.
    if (left <= LAST && hold.stage < 3) hold.bringOn();
    if (left > 0 || lost.isOn || reading.isOn) return;
    // Out of the house, nothing's called and nothing goes out as them: it waits for them to be back in.
    if (this.calledAt === null && !this.world.isIndoors(player.position)) return;
    if (this.calledAt === null) {
      this.calledAt = clock.time;
      // It goes as them, if it can pass for them. Once.
      if (claim.level >= PASSES_FROM && claim.beginNow()) return;
    }
    if (claim.isOpen || !this.world.isIndoors(player.position)) return void (this.calledAt = clock.time);
    if (!this.hasSaidOver) {
      this.hasSaidOver = true;
      this.calledAt = clock.time;
      // Counted from when they hear it. With the radio off they never do: dispatch gives them longer, and comes in all the same.
      return this.say(walkie.dispatch.shiftOver(), () => {
        this.isOverHeard = true;
        this.calledAt = this.world.clock.time;
      });
    }
    if (clock.time - this.calledAt > (this.isOverHeard ? OUT_WITHIN : UNHEARD_WITHIN) && walkie.isFree) {
      this.isCarrying = true;
      lost.carryOut();
    }
  }
}
