import { rollOf, seedOf } from "./caseNumber";
import type { Household } from "./past";
import { isStation } from "./site";
import { garage, vary } from "./vary";
import type { World } from "./world";

/**
 * The house's own case (notes/house.md, "The house's own case"): a welfare check on somebody by name, called in by somebody who
 * left no number. The motel's is the premises, room by room (`motelCase.ts`).
 */

/** The part of the case number that says who it's for, apart from the rolls that build the house. */
const WHO_FOR = 41;
const SURNAMES = ["Harlan", "Pruitt", "Keough", "Vance", "Mercer", "Dobbs", "Ashby", "Quarles", "Renner", "Whitlock"];
/** Who in each household the caller asks after, and how dispatch puts it. */
const PEOPLE: Record<Household, { names: string[]; she: boolean; put: (name: string) => string }> = {
  family: { names: ["Ruth", "Ellen"], she: true, put: (n) => `${n}, and her boy` },
  elderly: { names: ["Walter", "Arthur"], she: false, put: (n) => `an old man, ${n}` },
  lodger: { names: ["Tom", "Leonard"], she: false, put: (n) => `${n}. Rents a room there` },
  nurse: { names: ["Edith", "Irene"], she: true, put: (n) => `${n}. Live-in nurse` },
};
/**
 * Where the call that sent them came from, of the case number. Most are somebody alive, so that asking is finding out and not a
 * turn that's the same each visit; the house's own line is likelier when it's one of its own being asked after, so it leans.
 */
export type Origin = "house" | "neighbour" | "payphone";
const ORIGINS: Record<"own" | "other", [Origin, number][]> = {
  own: [["house", 0.6], ["payphone", 0.2], ["neighbour", 0.2]],
  other: [["neighbour", 0.5], ["payphone", 0.3], ["house", 0.2]],
};
/** How much saying there's no sign of them pushes one whose name it is (`Rhythm.provoke`). */
export const NO_SIGN_STIRS = 0.7;
/** Rooms they've been in before they can say there's no sign of them. */
export const NO_SIGN_AFTER = 5;
/** Seconds inside before they can ask who called it in. */
export const ASK_CALLER_AFTER = 120;

export interface Subject {
  household: Household;
  /** First name and surname. */
  name: string;
  surname: string;
  year: number;
  she: boolean;
}

export class Welfare {
  readonly subject: Subject;
  readonly origin: Origin;
  /** The neighbour who rings, if it's one. */
  private readonly neighbour: string;
  /** They've had the call that sent them played back. */
  askedCaller = false;
  /** They've said there's no sign of them. */
  saidNoSign = false;

  constructor(private world: World) {
    // Its own roll, so that the house the case builds is the same as before there was a check.
    const roll = rollOf(seedOf(WHO_FOR));
    const { past } = world;
    const homes = [past, past.other, past.third];
    const { household, year } = homes[Math.floor(roll() * homes.length)];
    const person = PEOPLE[household];
    const surname = SURNAMES[Math.floor(roll() * SURNAMES.length)];
    this.subject = { household, name: `${person.names[Math.floor(roll() * person.names.length)]} ${surname}`, surname, year, she: person.she };
    // After the subject's rolls, so that who it's for is who it was before the call had anywhere to come from.
    let at = roll();
    this.origin = (ORIGINS[household === past.household ? "own" : "other"].find(([, share]) => (at -= share) < 0) ?? ["house"])[0];
    this.neighbour = SURNAMES.filter((n) => n !== surname)[Math.floor(roll() * (SURNAMES.length - 1))];
  }

  /** It's one of the ghost's own they were sent to look for. */
  get isItsOwn() {
    return this.subject.household === this.world.past.household;
  }

  keep() {
    return { askedCaller: this.askedCaller, saidNoSign: this.saidNoSign };
  }

  restore(kept: ReturnType<Welfare["keep"]>) {
    Object.assign(this, kept);
  }

  /** As dispatch puts it at the door, and in the case file. */
  get who() {
    const { household, name } = this.subject;
    return PEOPLE[household].put(name);
  }

  /** Said at the door, after what they're there for. */
  intro() {
    return vary("welfare intro", [`Caller's asking after ${this.who}. Hasn't answered the phone in a week.`, `It's for ${this.who}. Somebody rang, worried. Hasn't been seen in a week.`]);
  }

  /** A call of the ghost's, in their voice, left on the log, that has them found. */
  get foundCall() {
    const { log } = this.world;
    log.sync();
    return log.lines.find((l) => l.call?.finds && !l.struck) ?? null;
  }

  /** What its call says, in their voice. */
  found() {
    const { surname } = this.subject;
    const they = this.subject.she ? "She" : "He";
    return vary("log found", [`Found ${surname}. ${they}'s all right. Up in the attic`, `${surname}'s here. Safe. In the attic, hiding`, `Got ${surname}. Up in the attic. ${they}'s fine`]);
  }

  /** Dispatch, glad of it. */
  copyFound() {
    const { surname } = this.subject;
    const them = this.subject.she ? "her" : "him";
    return vary("copy found", [`Found ${surname}? Oh, thank God. I'll close it. Bring ${them} down when you can.`, `Copy, ${surname} found, safe. I'll close the check. Bring ${them} out with you.`]);
  }

  /** The call that sent them, as it was taken: from the house in their voice, or near it; otherwise in the caller's. */
  callerWords(callSign: string) {
    const { name } = this.subject;
    const them = this.subject.she ? "her" : "him";
    if (this.origin === "neighbour") return vary("caller neighbour", [`It's the Lane house again. I'm sorry. Will somebody look in on ${name}? I've not seen a light there.`, `I'm across from the Lane house. It's about ${name}. I know I've rung before. Will you send somebody?`]);
    if (this.origin === "payphone") return vary("caller payphone", [`${name}. The Lane house. Send somebody tonight. Send ${callSign}.`, `Somebody should look in on ${name}. At the Lane house. Ask ${callSign}. They'll know ${them}.`]);
    return vary("caller", [`I'm calling about ${name}. At the Lane house. Nobody's seen them. Please send somebody. Send ${callSign}.`, `It's about ${name}. They won't come to the phone. Will you send somebody? Send ${callSign}. Please.`]);
  }

  /** Where it came from. */
  traced() {
    const { past } = this.world;
    const { name, year } = this.subject;
    const they = this.subject.she ? "She" : "He";
    const yy = (y: number) => `'${String(y).slice(2)}`;
    // Somebody who knew them, and still asks: true, and no more than sad.
    if (this.origin === "neighbour") return vary("caller neighbour traced", [`That's Mrs ${this.neighbour}, across the lane. She rings about ${name} every year, about now. ${they}'s been gone since ${yy(year)}. I send a car when I've one spare.`, `Mrs ${this.neighbour}, lives opposite. She's rung about ${name} before. ${they} hasn't lived there since ${yy(year)}. She forgets.`]);
    if (this.origin === "payphone") return vary("caller payphone traced", ["That's all of it. Came from the payphone out on the county road. No name. ...They knew your call sign, though.", "Payphone, out on the county road. Wouldn't give a name. Asked for you, and hung up."]);
    // Cut off once the last of them was gone, so dead since before whoever rang could have.
    const cut = yy(Math.max(past.year, past.other.year, past.third.year));
    return vary("caller traced", [`That's it. It came in from the house's own number. That line's been dead since ${cut}. ...I thought it was you, the first time.`, `Number it came from is the house. The line there was cut in ${cut}. Funny. I thought it was you.`]);
  }

  /** Where the call came from, for the report and the file. */
  private get from() {
    return garage({ house: "The call that sent you came from the house's own line, which was cut years ago.", neighbour: `The call that sent you was Mrs ${this.neighbour}'s, from across the lane. She rings every year.`, payphone: "The call that sent you came from a payphone on the county road. The caller gave no name, and asked for you." }[this.origin]);
  }

  /** They report there's nobody by that name. */
  noSign() {
    const { name } = this.subject;
    return vary("welfare no sign", [`Copy. No sign of ${name}. I'd call the caller back, but they never left a number.`, `No sign. Copy. I've nobody to tell. There's no number on the call.`]);
  }

  /** For the report, if there's anything to say. */
  report() {
    const { name, year } = this.subject;
    // The garage has no attic and no way up on its roof from inside.
    if (this.foundCall) return isStation ? `The welfare check on ${name} was closed on your word: found safe, up on the roof. There's no way up there from inside.` : `The welfare check on ${name} was closed on your word: found safe, in the attic. The attic hatch was nailed shut, from above.`;
    const from = this.askedCaller ? ` ${this.from}` : "";
    if (this.saidNoSign) return `You reported no sign of ${name}. Nobody by that name has lived at the address since ${year}.${from}`;
    return from ? from.trim() : null;
  }

  /** For the case file. */
  onFile() {
    const lines = [`Welfare check: ${this.who}.`];
    if (this.askedCaller) lines.push(this.from);
    if (this.foundCall) lines.push(garage(`Dispatch has ${this.subject.name} found, in the attic. Closed.`));
    else if (this.saidNoSign) lines.push(`You reported no sign of ${this.subject.name}.`);
    return lines;
  }
}
