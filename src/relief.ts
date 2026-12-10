import { isFirstVisit, record } from "./endings";
import { rollOf, seedOf } from "./caseNumber";

/**
 * County takes the channel for a while: Marsh stays out in the car, off the air, and somebody at the county desk, a voice they've
 * never heard, has them. Not before the third visit, since the first ones are for getting to know Marsh, and only on some after.
 * Marsh comes back on afterwards, for real, or as soon as the house has them. Meanwhile whatever the ghost says as dispatch is
 * still in Marsh's voice, the one it has, and the car stays dark while it talks: what was a comfort is now its best way in.
 */
const RELIEF_PART = 617;
const FROM_VISIT = 2;
const CHANCE = 0.4;
/** Seconds after they've gone in before county may take over, and how long county keeps them. */
const AFTER = [360, 720];
const KEEPS = [420, 660];

export const HANDING = [
  "Twelve, Marsh. County wants the channel back for a while. I'm still out here, I'm just off the air. ...They've got you.",
  "Twelve. They're putting you through to County for a bit. I'm not going anywhere. I just can't talk. ...Be good.",
];
export const TAKING = [
  "County desk, to the unit at the house. ...Twelve, is it? Copy. I've got Marsh's log here. Go ahead when you need me.",
  "County to the car at the house. ...Your call sign's twelve? Copy, twelve. Marsh left me the log. I'm here.",
];
export const BACK = ["Twelve, Marsh. I'm back on. ...Couldn't sit out here listening to somebody else have you.", "Twelve. It's Marsh. County's handed you back. ...I read what you told them."];
/** What the ghost opens with, as Marsh, while county has them. */
export const STAYED = ["It's Marsh. I stayed on.", "It's me. Marsh. They don't need to hear this."];
/** County, asked whether that was them, when it came in Marsh's voice. */
export const NOT_MARSH = ["And it wasn't Marsh. Marsh is off the air. I'd hear them.", "Marsh is off the air, officer. Whoever that was, it wasn't either of us."];
/** County, asked to have the car flash its lights: they get Marsh on the car's own set. */
export const RELAYED = ["Stand by. ...I've raised Marsh on the car set. Look for them.", "Hold on, I'll get Marsh to do it. ...There. Look."];

export type Desk = "marsh" | "county";
export type Stage = "before" | "handing" | "county" | "back";

export class Relief {
  /** Who has the channel. */
  desk: Desk = "marsh";
  stage: Stage = "before";
  /** Seconds after going in that county takes over, if it will this visit, and the clock's time Marsh comes back. */
  readonly after: number | null;
  backAt = Infinity;
  /** The last thing the ghost said as dispatch came in Marsh's voice while county had them. */
  asMarsh = false;

  constructor() {
    const roll = rollOf(seedOf(RELIEF_PART));
    const will = !isFirstVisit && record().length >= FROM_VISIT && roll() < CHANCE;
    this.after = will ? AFTER[0] + roll() * (AFTER[1] - AFTER[0]) : null;
  }

  /** How long county keeps them, from now. */
  static keeps() {
    return KEEPS[0] + Math.random() * (KEEPS[1] - KEEPS[0]);
  }

  get isCounty() {
    return this.desk === "county";
  }

  keep(now: number) {
    return { stage: this.stage, backIn: Number.isFinite(this.backAt) ? this.backAt - now : null };
  }

  /** Taken up again: halfway through handing over is as good as handed over. */
  restore(kept: ReturnType<Relief["keep"]> | undefined, now: number) {
    if (!kept) return;
    const stage = kept.stage === "handing" ? "county" : kept.stage;
    if (stage !== "before" && stage !== "county" && stage !== "back") return;
    this.stage = stage;
    this.desk = stage === "county" ? "county" : "marsh";
    if (stage === "county") this.backAt = now + (typeof kept.backIn === "number" ? kept.backIn : Relief.keeps());
  }
}
