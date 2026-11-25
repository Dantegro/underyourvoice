import { recall, remember } from "./storage";
import type { World } from "./world";

/** How a visit came out, best first. */
export type Ending = "rest" | "brought" | "sent" | "clear" | "closed" | "open" | "wrong" | "signed" | "left" | "followed" | "taken";

/** Who the player says is still in there, as they come out. */
export type Verdict = "nobody" | "living" | "else" | "both";
export const VERDICTS: { verdict: Verdict; text: string; said: string[] }[] = [
  { verdict: "nobody", text: "Nobody", said: ["Nobody. It's empty.", "Nobody. I went through all of it."] },
  { verdict: "living", text: "Somebody living", said: ["There's somebody alive in there.", "Somebody living. They're hiding."] },
  { verdict: "else", text: "Something else", said: ["Something. It isn't somebody.", "There's something in there. It isn't alive."] },
  { verdict: "both", text: "Somebody living, and something else", said: ["There's somebody alive in there. And they're not alone.", "Both. Somebody's hiding from it."] },
];

const STORED = "cases";
const MOST = 40;

/** What's stamped on it, and as it's put in the record. */
export const ENDINGS: Record<Ending, { stamp: string; kept: string }> = {
  rest: { stamp: "Laid to rest", kept: "It was read out, and it stopped." },
  brought: { stamp: "Brought out", kept: "You walked somebody out of there." },
  sent: { stamp: "Second car", kept: "You said they were in there. They were." },
  clear: { stamp: "All clear", kept: "Nobody there, and you said so." },
  closed: { stamp: "Case closed", kept: "All of it on paper. It's still in there." },
  open: { stamp: "Left open", kept: "Only your own words on it." },
  wrong: { stamp: "Closed in error", kept: "Signed for what wasn't so." },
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
  haunted: boolean;
}

export const record = () => recall<Kept[]>(STORED, []).filter((v) => v?.ending in ENDINGS);

export function keep(visit: Kept) {
  remember(STORED, [...record(), visit].slice(-MOST));
}

/** Who really is, now that they're out. */
export function stillIn({ child, isHaunted, leading, reading }: World): Verdict {
  const isLiving = child !== null && !child.isOut;
  const isElse = isHaunted && !reading.isDone && !leading.hasFollowed;
  return isLiving ? (isElse ? "both" : "living") : isElse ? "else" : "nobody";
}

const saysLiving = (verdict: Verdict | null) => verdict === "living" || verdict === "both";

export function endingOf(world: World, wasTaken: boolean): Ending {
  const { child, leading, log, reading } = world;
  if (wasTaken) return "taken";
  if (leading.hasFollowed) return "followed";
  const truth = stillIn(world);
  if (saysLiving(truth) && !saysLiving(log.verdict)) return "left";
  if (log.isSignedForIt) return "signed";
  if (log.wrong.size > 0 || (log.verdict !== null && log.verdict !== truth)) return "wrong";
  if (reading.isDone) return "rest";
  if (child) return child.isOut ? "brought" : "sent";
  if (truth === "nobody") return log.verdict === null ? "open" : "clear";
  return log.missing.length === 0 ? "closed" : "open";
}

/** What came of what they said, for the page. `left` is when they came out. */
export function outcome(world: World, left: number) {
  const { child, clock, leading, log } = world;
  const said = VERDICTS.find((v) => v.verdict === log.verdict);
  const lines = [said ? `You told dispatch who was still in there: ${said.text.toLowerCase()}.` : "You didn't say who was still in there."];
  const truth = stillIn(world);
  if (child?.isOut) lines.push(`A child of eight came out with you at ${clock.timeOfNight(left)}. They wouldn't let go of your coat.`);
  else if (child) lines.push(saysLiving(log.verdict) ? `The second car found a child of eight ${child.where}. They asked to hear the officer's heart first.` : `A child of eight was still in there, ${child.where}. They'd been told to wait for a voice, and one came.`);
  if (truth === "nobody" && log.verdict !== "nobody" && !leading.hasFollowed) lines.push("They went through it in the morning, every room. There was nobody in it.");
  if (truth === "else" && log.verdict === "nobody") lines.push("It was locked up as empty. The neighbors say there's somebody at the window.");
  if (truth === "both" && log.verdict === "living") lines.push("Nobody had told the second car there was anything else in there.");
  return lines;
}

/** The last thing on the page. */
export function lastWords(ending: Ending, { past, clock, isHaunted, log, testimony }: World) {
  // It isn't for the report to say, if they never found out.
  const place = log.known.includes("where") ? `the ${past.place.name}` : "one of the rooms";
  const tookOut = testimony.calls.length === 0 ? "You signed for nothing you didn't say, and left the rest blank." : "You took out what wasn't yours, and left the rest blank.";
  const words: Record<Ending, string[]> = {
    rest: [`You stood in ${place} while it was read out, with it standing there, and then there was nobody standing there.`, "The power company calls in the morning. The meter has stopped."],
    brought: ["Two hearts came out of that house. Dispatch played the tape back twice, to be sure.", isHaunted ? "They asked you not to call anybody by name, going past the stairs. There aren't any stairs." : "They'd only gone in for a dare. They said the house had been very quiet."],
    sent: ["You said it, and somebody went. That's the job.", isHaunted ? "On the second car's tape there's one voice too many." : "They slept all the way home."],
    clear: ["An old house, and the pipes, and the dark. You said so, and you were right.", "You'd have sworn, once or twice."],
    left: ["You told them it could be locked.", "They were good. They waited till they heard your voice again. It wasn't long."],
    followed: ["Dispatch had one heart on the line, all the way home.", "It sat in the back. It was very well behaved. It has hold of your coat now."],
    closed: ["It's all on paper now, and none of it is in your voice by mistake.", "That isn't the same as it being over. It knows what you know."],
    open: isHaunted ? [tookOut, `There's still a light on in ${place}. It comes and goes, as if somebody's walking past it.`] : ["You signed for nothing you weren't sure of.", "They'll send somebody else to be sure."],
    wrong: ["You put your name to it, and it wasn't so.", isHaunted ? "It will be by the time you go back. The house has been told, and it's very obliging." : "Somebody stood in every one of those rooms, after you, listening for what you'd said was there."],
    signed: ["Something in the Lane house can say it was you, and has the paper to prove it.", "Dispatch rang you at home, to thank you for calling in. You hadn't."],
    taken: [`It got in at ${clock.timeOfNight()}, and said it was a nice night.`, "It knew which drawer the keys were in. It's sleeping on your side of the bed.", `You're in ${place}. Somebody will be sent.`],
  };
  return words[ending];
}
