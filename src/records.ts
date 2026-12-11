import { rollOf, seedOf } from "./caseNumber";
import type { Paper } from "./papers";
import { listedAs, type Happening, type Household, type Past } from "./past";
import { isStation } from "./site";
import { vary } from "./vary";
import type { World } from "./world";

/** A name that can be run: whose, and what's on file. A motel's stay is one, and a notice in the house. */
export interface Named {
  household: Household;
  surname: string;
  year: number;
  happening: Happening | null;
}

/** A name given to dispatch to run on the car's terminal. */
export interface NameRun {
  stay: Named;
  /** What dispatch said, or null while they're still looking. */
  answer: string | null;
  /** What the ghost said came back, as dispatch, while they looked: heard first, so it's on the file first. */
  misread?: string;
}

/** Names run for the visit, in the motel (`motelCase.ts`) or the house (`Records`): the walkie asks, the ghost lies. */
export interface NameRuns {
  readonly runs: NameRun[];
  /** Names they've read and not had run. */
  readonly toRun: Named[];
  readonly running: NameRun | null;
  /** Where the name was read, as they'd tell dispatch. */
  readonly readOn: string;
  run(named: Named): void;
  dropRunning(): void;
  answer(run: NameRun): string;
  falseAnswer(named: Named): string;
}

/**
 * The last call logged to the address under a name, as a neighbour put it (2026-12-10). Each fits two or three of the things
 * that can have happened, as every trait of who it was does: it leans and never settles, and never says which was whose.
 */
const CALLS: { said: string; fits: Happening[] }[] = [
  { said: "a smell nobody could place", fits: ["fire", "drowned", "killed"] },
  { said: "a light on in one room for days", fits: ["shut away", "vanished", "drowned"] },
  { said: "shouting, then nothing", fits: ["killed", "left", "shut away"] },
  { said: "nobody coming to the door for a week", fits: ["vanished", "shut away", "left"] },
  { said: "water running, day and night", fits: ["drowned", "vanished"] },
  { said: "a window broken from the inside", fits: ["fire", "killed", "left"] },
];
/** The parts of the case number the call on file is picked from, and which of the two has its folder flagged. */
const CALL_PART = 911;
const FLAGGED_PART = 913;

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
const yy = (year: number) => `'${String(year).slice(2)}`;
const gone = (happening: Happening | null) => (happening === "left" ? "Moved out in the night, rent owing." : happening === null ? "Moved out. Forwarding address." : "Never moved out.");

/** The call on file for one of the two it happened to, the same for the same case. */
function callFor(past: Past, named: Named) {
  const fits = CALLS.filter((c) => named.happening !== null && c.fits.includes(named.happening));
  const roll = rollOf(seedOf(CALL_PART + (named.household === past.household ? 0 : 1)));
  return fits[Math.floor(roll() * fits.length)]?.said ?? CALLS[0].said;
}

/**
 * In the house, the two surnames on the notices, for dispatch to run on the terminal in the car. What comes back is a line of
 * the record: one of the two, picked by the case, has its folder flagged and can't be opened from a car; the other has the
 * last call logged to the address under that name. And the kin's name, the one the county has had here before, is said to be.
 */
export class Records implements NameRuns {
  readonly runs: NameRun[] = [];
  readonly readOn = isStation ? "Off a notice in there, or the work book." : "Off a notice in there.";

  constructor(private world: World) {}

  /** The notices they've read, not yet run. */
  get toRun(): Named[] {
    const { finds, past } = this.world;
    const named = finds.found.flatMap((f) => this.namedOn(f.paper));
    return named.filter((n, i) => !this.runs.some((r) => r.stay.surname === n.surname) && named.findIndex((m) => m.surname === n.surname) === i);
  }

  private namedOn(paper: Paper): Named[] {
    const households = paper.names ?? (paper.name === "notice" && paper.of?.household ? [paper.of.household] : []);
    return households.map((h) => this.named(h)).filter((n): n is Named => n !== null);
  }

  /** Whose name it is, the year they were here, and what happened to them: nothing, for the third. */
  private named(household: Household): Named | null {
    const { past } = this.world;
    const event = [past, past.other].find((e) => e.household === household);
    if (event) return { household, surname: past.surnames[household], year: event.year, happening: event.happening };
    return past.third.household === household ? { household, surname: past.surnames[household], year: past.third.year, happening: null } : null;
  }

  get running() {
    return this.runs.find((r) => r.answer === null) ?? null;
  }

  run(named: Named) {
    this.runs.push({ stay: named, answer: null });
  }

  dropRunning() {
    const { running } = this;
    if (running) this.runs.splice(this.runs.indexOf(running), 1);
  }

  answer(run: NameRun) {
    const { past } = this.world;
    const { surname, household, year, happening } = run.stay;
    const who = cap(listedAs(household));
    const before = past.kin === household ? vary("run kin", [" Same name as the one before, at this address.", " And it's that name again. The one I told you about."]) : "";
    // Never both opened: two records side by side would say which happening was whose, which the house never says outright.
    const flagged = rollOf(seedOf(FLAGGED_PART))() < 0.5 ? past.household : past.other.household;
    if (happening === null)
      run.answer = vary("run nothing", [`${surname}. ${who}, ${yy(year)}. Nothing on file. No calls to the address under that name. ${gone(happening)}${before}`, `${surname}, ${yy(year)}. Clean. Never a call. ${gone(happening)}${before}`]);
    else if (household === flagged)
      run.answer = vary("run flagged", [`${surname}. ${who}, ${yy(year)}. There's a file, but it's flagged. I can't open it from the car. ${gone(happening)}${before}`, `Got ${surname}. ${who}, ${yy(year)}. Folder's restricted, it won't come up. ${gone(happening)}${before}`]);
    else {
      const call = callFor(past, run.stay);
      run.answer = vary("run call", [`${surname}. ${who}, ${yy(year)}. Last call to the address under that name was a neighbour. ${cap(call)}. ${gone(happening)}${before}`, `Here it is. ${surname}, ${yy(year)}. One call on file, from next door: ${call}. Nobody went in. ${gone(happening)}${before}`]);
    }
    return run.answer;
  }

  /** What the ghost says came back, in dispatch's voice, while they look: all in order, or a call that doesn't fit at all. */
  falseAnswer({ surname, happening }: Named) {
    const wrong = CALLS.filter((c) => happening === null || !c.fits.includes(happening));
    const call = wrong[Math.floor(Math.random() * wrong.length)] ?? CALLS[0];
    return vary("run false house", [`Nothing on ${surname}. Sold up and moved away. All in order. Go on.`, `${surname}. Last call under that name, ${call.said}. They're still at the address. Go and knock.`]);
  }

  keep() {
    return this.runs.filter((r) => r.answer !== null || r.misread).map(({ stay, answer, misread }) => ({ surname: stay.surname, answer, misread }));
  }

  restore(kept: ReturnType<Records["keep"]>) {
    const { past } = this.world;
    for (const { surname, answer, misread } of kept) {
      const household = (Object.keys(past.surnames) as Household[]).find((h) => past.surnames[h] === surname);
      const stay = household ? this.named(household) : null;
      if (stay) this.runs.push({ stay, answer, misread });
    }
  }
}
