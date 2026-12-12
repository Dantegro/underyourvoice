import { BEATEN, caseNumber, ENDING_NAMES, placeOf, seedOf } from "./caseNumber";
import { established } from "./past";
import { isMotel, isStation, site, type Site } from "./site";
import { recall, remember } from "./storage";
import { vary, the } from "./vary";
import type { World } from "./world";
import type { Act } from "./reading";

/** How a visit came out, best first. */
export type Ending = (typeof ENDING_NAMES)[number];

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
  /**
   * Laid to rest: who it was, what was done to them and where, as the county has it from then on (2026-12-08). The record kept
   * how a visit came out and nothing of what was found out in it, so nothing learned about the place outlasted the night.
   */
  laid?: string;
  /** And the name it's filed under, which may turn up there again (`Past.kin`). */
  surname?: string;
  /** Where it was. Not in visits filed before 2026-12-11, whose place is their case number's (`placeOf`). */
  site?: Site;
}

/** The place a visit on record was in. */
export const siteOf = (v: Kept): Site => v.site ?? placeOf(v.number);

export const record = () => recall<Kept[]>(STORED, []).filter((v) => v?.ending in ENDINGS);

/**
 * Nothing on record yet: the first visit, which is one loop only, the log and the heart under it. Nobody alive is in the house
 * (`occupants.ts`), so nobody asks; the ghost doesn't call as dispatch and can't leave as them. Read once, as the page loads.
 */
export const isFirstVisit = record().length === 0;

/**
 * It can sign off and leave as them (`claim.ts`) from the third visit (2026-12-09). The second already brings somebody alive, the
 * hand, dispatch's voice used against them, the voice off one line only and the ways to end it: with the worst ending on top it
 * came in a third of second visits, to somebody still learning the rest. Dispatch's doubt still shows on the second, and comes
 * to nothing: it's what the third makes good on.
 */
export const canBeLeftAs = record().length >= 2;

/**
 * The name the county last filed something under at this address, on another night than this one's. Only the same place's:
 * a name laid to rest at the motel isn't "at that address" when the call is to the house.
 */
export const filedName = () => record().filter((v) => v.surname && v.number !== caseNumber && siteOf(v) === site).at(-1)?.surname ?? null;

export function keep(visit: Kept) {
  remember(STORED, [...record(), visit].slice(-MOST));
  // Laid to rest with nobody left behind (\`endingOf\` puts "left" first): the place can be asked for from now on.
  const beaten = recall<string[]>(BEATEN, []);
  if (visit.ending === "rest" && !beaten.includes(site)) remember(BEATEN, [...beaten, site]);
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

/** How old the child is: the same for the same case, like everything else about it. */
const AGES = isMotel ? ["ten", "eleven", "twelve"] : ["six", "seven", "eight", "nine"];
const ageOf = () => AGES[seedOf(AGED) % AGES.length];
/** The part of the case number the age comes of. */
const AGED = 31;

/** What came of what they said, for the page. `left` is when they came out. */
export function outcome(world: World, left: number) {
  const { child, clock, log, reading } = world;
  const age = ageOf();
  if (isMotel && child) {
    // Nobody's child lives at a motel: a runaway from up the road, sleeping in a unit.
    const at = clock.timeOfNight(left);
    if (child.isOut) return vary("outcome brought motel", [`A runaway of ${age} came out with you at ${at}. They'd been sleeping in the units for a week. They wouldn't say who else had.`, `You came out at ${at} with a kid of ${age}, missing from a home up the road. They wouldn't let go of your coat.`]);
    if (log.verdict === "living") return vary("outcome sent motel", [`The second car found a runaway of ${age} ${child.where}. They asked to hear the officer's heart first.`, `A kid of ${age}, reported missing from up the road, was found ${child.where}. They wouldn't come out until the officer stood still and let them listen.`]);
    return vary("outcome left motel", [`A runaway of ${age} was still in there, ${child.where}. Somebody had told them to wait for a voice, and one came.`, `There was a kid of ${age} ${child.where} the whole time, run off from a home up the road. They heard you leave.`]);
  }
  if (child?.isOut) {
    const at = clock.timeOfNight(left);
    return vary("outcome brought", [`A child of ${age} came out with you at ${at}. They wouldn't let go of your coat.`, `You came out at ${at} with a child of ${age}. They'd been missing since supper. They wouldn't say who else was in there.`]);
  }
  if (child && log.verdict === "living") return vary("outcome sent", [`The second car found a child of ${age} ${child.where}. They asked to hear the officer's heart first.`, `A child of ${age} was found ${child.where}. They wouldn't come out until the officer stood still and let them listen.`]);
  if (child) return vary("outcome left", [`A child of ${age} was still in there, ${child.where}. They'd been told to wait for a voice, and one came.`, `There was a child of ${age} ${child.where} the whole time. They heard you leave.`]);
  if (log.verdict === "living" && reading.isDone) return isMotel ? "The second car went in after a voice. Two officers. Two came out, and said it was only an old motel." : isStation ? "The second car went in after a voice. Two officers. Two came out, and said it was only an old garage." : "The second car went in after a voice. Two officers. Two came out, and said it was only a house.";
  if (log.verdict === "living") return "The second car went in after a voice. Two officers. One came out, and said there was nobody.";
  return null;
}

/** What goes on the county's file when it's let go: all of it, since they found all of it. */
export function laidAs({ past, reading }: World) {
  const who = established(past, "who");
  return `${past.surnames[past.household]}. ${who[0].toUpperCase()}${who.slice(1)}, ${past.year}: ${established(past, "what")}, in ${established(past, "where")}. ${DONE_AS[reading.doneAs][0].toUpperCase()}${DONE_AS[reading.doneAs].slice(1)}.`;
}

/** The last thing on the page. */
export function lastWords(ending: Ending, { past, clock, log, reading, testimony, player }: World) {
  // It isn't for the report to say, if they never found out.
  const place = reading.isDone || log.known.includes("where") ? `${the(past.place.name)}` : "one of the rooms";
  const tookOut = testimony.calls.length === 0 ? "You signed for nothing you didn't say." : "You took out what wasn't yours.";
  const who = established(past, "who");
  // One of several, as everything said is. The last of being taken is always said.
  const words: Record<Ending, string[]> = {
    rest: isMotel
      ? [
          `You stood in ${place} while ${DONE_AS[reading.doneAs]}, with it standing there, and then there was nobody standing there.`,
          `What happened to ${who} is on file now, and nobody else has signed for it. The morning shift drove past at seven. Every curtain in the place was open.`,
          `The motel went up for sale that spring. Whoever views it gets shown ${place} last. Nothing in it has moved since.`,
        ]
      : [
      `You stood in ${place} while ${DONE_AS[reading.doneAs]}, with it standing there, and then there was nobody standing there.`,
      `What happened to ${who} is on file now, and nobody else has signed for it. The morning shift drove past at seven. Every curtain in the house was open.`,
      `The house went up for sale that spring. Whoever views it gets shown ${place} last. Nothing in it has moved since.`,
    ],
    brought: isMotel ? [
          "Two hearts came out of that motel. Dispatch played the tape back twice, to be sure.",
          "In the car they asked whether the other one was coming too. Dispatch said there was no other one.",
          "Dispatch logged two hearts at the door. On the tape there's a third, a step behind. Dispatch says it's the walkway.",
        ] : [
      "Two hearts came out of that house. Dispatch played the tape back twice, to be sure.",
      "In the car they asked whether the other one was coming too. Dispatch said there was no other one.",
      "Dispatch logged two hearts at the door. On the tape there's a third, a step behind. Dispatch says it's the porch.",
    ],
    sent: [
      "You said it, and somebody went. On the second car's tape there's one voice too many.",
      "The second car brought them out in a blanket. They said they'd been waiting for the one with a heart.",
      "Somebody went in because you said so, and came out with them. Neither of them will say who kept them company.",
    ],
    left: isMotel ? [
          "They were good. They waited till they heard your voice again. It wasn't long.",
          "They'd been told to stay hidden till somebody came back for them. Somebody did, in your voice.",
          "The motel was boarded up again that week. Drivers who sleep in the lot say something small knocks, some nights, from the inside.",
        ] : [
      "They were good. They waited till they heard your voice again. It wasn't long.",
      "They'd been told to stay hidden till somebody came back for them. Somebody did, in your voice.",
      "The house was boarded up that week. The neighbors say something small knocks, some nights, from the inside.",
    ],
    followed: [
      "Dispatch had one heart on the line, all the way home. It sat in the back. It has hold of your coat now.",
      "Dispatch logged one heart in the car. In the morning there were two cups on your table, and you'd put out one.",
      "You walked it out by the hand. It hasn't let go.",
    ],
    closed: isMotel ? [
          "It's all on paper, and none of it is in your voice by mistake. That isn't the same as it being over.",
          "Every line on the log is yours. The motel is up for sale again by the end of the month.",
          "The file's signed and in a drawer. Drivers still call about the noise.",
        ] : [
      "It's all on paper, and none of it is in your voice by mistake. That isn't the same as it being over.",
      "Every line on the log is yours. The house is up for sale again by the end of the month.",
      "The file's signed and in a drawer. The neighbors still call about the noise.",
    ],
    open: [
      `${tookOut} There's still a light on in ${place}. It comes and goes, as if somebody's walking past it.`,
      `${tookOut} Nobody's said yet what happened to ${log.known.includes("who") ? who : "whoever it was"}. The next unit gets your file, and your call sign.`,
    ],
    wrong: isMotel ? [
          "It had only said what you came to hear.",
          "The second car found an empty motel. On their tape, something small asks them to stay.",
          "They went through it twice, room by room. Something kept asking them where you'd gone.",
        ] : [
      "It had only said what you came to hear.",
      "The second car found an empty house. On their tape, something small asks them to stay.",
      "They went through it twice, room by room. Something kept asking them where you'd gone.",
    ],
    signed: [
      "Dispatch rang you at home, to thank you for calling in. You hadn't.",
      "It went in under your name. You'd remember saying most of it.",
      "Your statement went in as it was. One line of it is in a voice that isn't yours, and it's signed.",
    ],
    taken: [
      `It got in at ${clock.timeOfNight()}, and said it was a nice night. It's sleeping on your side of the bed.`,
      `Dispatch said good night to it at ${clock.timeOfNight()}. It knew which house was yours.`,
      "It drove home with dispatch and talked the whole way. Dispatch says you were never so chatty.",
    ],
  };
  const last = vary(`last words ${ending}`, words[ending]);
  return ending === "taken" ? [last, `You're in ${the(player.room.name)}. Somebody will be sent.`] : [last];
}
