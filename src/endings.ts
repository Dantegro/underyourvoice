import { recall, remember } from "./storage";
import type { World } from "./world";
import type { Act } from "./reading";

/** How a visit came out, best first. */
export type Ending = "rest" | "brought" | "sent" | "closed" | "open" | "wrong" | "signed" | "left" | "followed" | "taken";

/** Whether the player says there's anybody alive still in there, as they come out. */
export type Verdict = "living" | "nobody";
export const VERDICTS: { verdict: Verdict; text: string; said: string[] }[] = [
  { verdict: "living", text: "Yes. Send somebody in", said: ["Yes. There's somebody alive in there.", "Somebody's hiding in there. They're alive."] },
  { verdict: "nobody", text: "No. Nothing alive", said: ["No. Whatever's in there isn't alive.", "Nobody. Nothing with a heart."] },
];

const STORED = "cases";
const MOST = 40;

/** What's stamped on it, and as it's put in the record. */
export const ENDINGS: Record<Ending, { stamp: string; kept: string }> = {
  rest: { stamp: "Laid to rest", kept: "It was let go, and it stopped." },
  brought: { stamp: "Brought out", kept: "You walked somebody out of there." },
  sent: { stamp: "Second car", kept: "You said they were in there. They were." },
  closed: { stamp: "Case closed", kept: "All of it on paper. It's still in there." },
  open: { stamp: "Left open", kept: "Only your own words on it." },
  wrong: { stamp: "Sent for nobody", kept: "You sent them in after a voice." },
  left: { stamp: "Left behind", kept: "There was somebody alive in there." },
  followed: { stamp: "Two came out", kept: "It had hold of your coat." },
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

/** Somebody alive still is, now that the player's out. */
const isLivingIn = ({ child }: World) => child !== null && !child.isOut;

/** How it was let go, for the page. */
const DONE_AS: Record<Act, string> = { read: "it was read out", truth: "it was told it was dead", return: "dispatch said it had been put back", charge: "its own name was read into the record against it" };

export function endingOf(world: World, wasTaken: boolean): Ending {
  const { child, leading, log, reading } = world;
  if (wasTaken) return "taken";
  if (leading.hasFollowed) return "followed";
  if (isLivingIn(world) && log.verdict !== "living") return "left";
  if (reading.isDone) return "rest";
  // Somebody alive brought out is what they were sent in for, and comes before what was left on the log.
  if (child?.isOut) return "brought";
  if (log.isSignedForIt) return "signed";
  if (!isLivingIn(world) && log.verdict === "living") return "wrong";
  if (child) return "sent";
  return log.missing.length === 0 ? "closed" : "open";
}

/** What came of what they said, for the page. `left` is when they came out. */
export function outcome(world: World, left: number) {
  const { child, clock, log, reading } = world;
  if (child?.isOut) return `A child of eight came out with you at ${clock.timeOfNight(left)}. They wouldn't let go of your coat.`;
  if (child && log.verdict === "living") return `The second car found a child of eight ${child.where}. They asked to hear the officer's heart first.`;
  if (child) return `A child of eight was still in there, ${child.where}. They'd been told to wait for a voice, and one came.`;
  if (log.verdict === "living" && reading.isDone) return "The second car went in after a voice. Two officers. Two came out, and said it was only a house.";
  if (log.verdict === "living") return "The second car went in after a voice. Two officers. One came out, and said there was nobody.";
  return null;
}

/** The last thing on the page. */
export function lastWords(ending: Ending, { past, clock, log, reading, testimony, player }: World) {
  // It isn't for the report to say, if they never found out.
  const place = reading.isDone || log.known.includes("where") ? `the ${past.place.name}` : "one of the rooms";
  const tookOut = testimony.calls.length === 0 ? "You signed for nothing you didn't say." : "You took out what wasn't yours.";
  const words: Record<Ending, string[]> = {
    rest: [`You stood in ${place} while ${DONE_AS[reading.doneAs]}, with it standing there, and then there was nobody standing there.`],
    brought: ["Two hearts came out of that house. Dispatch played the tape back twice, to be sure."],
    sent: ["You said it, and somebody went. On the second car's tape there's one voice too many."],
    left: ["They were good. They waited till they heard your voice again. It wasn't long."],
    followed: ["Dispatch had one heart on the line, all the way home. It sat in the back. It has hold of your coat now."],
    closed: ["It's all on paper, and none of it is in your voice by mistake. That isn't the same as it being over."],
    open: [`${tookOut} There's still a light on in ${place}. It comes and goes, as if somebody's walking past it.`],
    wrong: ["It had only said what you came to hear."],
    signed: ["Dispatch rang you at home, to thank you for calling in. You hadn't."],
    taken: [`It got in at ${clock.timeOfNight()}, and said it was a nice night. It's sleeping on your side of the bed.`, `You're in the ${player.room.name}. Somebody will be sent.`],
  };
  return words[ending];
}
