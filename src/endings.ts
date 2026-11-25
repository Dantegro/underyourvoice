import { recall, remember } from "./storage";
import type { World } from "./world";

/** How a visit came out, best first. */
export type Ending = "rest" | "closed" | "open" | "wrong" | "signed" | "taken";

const STORED = "cases";
const MOST = 40;

/** What's stamped on it, and as it's put in the record. */
export const ENDINGS: Record<Ending, { stamp: string; kept: string }> = {
  rest: { stamp: "Laid to rest", kept: "It was read out, and it stopped." },
  closed: { stamp: "Case closed", kept: "All of it on paper. It's still in there." },
  open: { stamp: "Left open", kept: "Only your own words on it." },
  wrong: { stamp: "Closed in error", kept: "Signed for what wasn't so." },
  signed: { stamp: "Signed", kept: "Signed for what you never said." },
  taken: { stamp: "Signed off", kept: "It went home. You didn't." },
};

export interface Kept {
  number: number;
  ending: Ending;
  minutes: number;
  calls: number;
  caught: number;
  found: number;
  of: number;
}

export const record = () => recall<Kept[]>(STORED, []).filter((v) => v?.ending in ENDINGS);

export function keep(visit: Kept) {
  remember(STORED, [...record(), visit].slice(-MOST));
}

export function endingOf({ log, reading }: World, wasTaken: boolean): Ending {
  if (wasTaken) return "taken";
  if (log.isSignedForIt) return "signed";
  if (log.wrong.size > 0) return "wrong";
  if (reading.isDone) return "rest";
  return log.missing.length === 0 ? "closed" : "open";
}

/** The last thing on the page. */
export function lastWords(ending: Ending, { past, clock, log, testimony }: World) {
  // It isn't for the report to say, if they never found out.
  const place = log.known.includes("where") ? `the ${past.place.name}` : "one of the rooms";
  const tookOut = testimony.calls.length === 0 ? "You signed for nothing you didn't say, and left the rest blank." : "You took out what wasn't yours, and left the rest blank.";
  const words: Record<Ending, string[]> = {
    rest: [`You stood in ${place} while it was read out, with it standing there, and then there was nobody standing there.`, "The power company calls in the morning. The meter has stopped."],
    closed: ["It's all on paper now, and none of it is in your voice by mistake.", "That isn't the same as it being over. It knows what you know."],
    open: [tookOut, `There's still a light on in ${place}. It comes and goes, as if somebody's walking past it.`],
    wrong: ["You put your name to it, and it wasn't so.", "It will be by the time you go back. The house has been told, and it's very obliging."],
    signed: ["Something in the Lane house can say it was you, and has the paper to prove it.", "Dispatch rang you at home, to thank you for calling in. You hadn't."],
    taken: [`It got in at ${clock.timeOfNight()}, and said it was a nice night.`, "It knew which drawer the keys were in. It's sleeping on your side of the bed.", `You're in ${place}. Somebody will be sent.`],
  };
  return words[ending];
}
