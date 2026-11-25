import type { Ghost } from "./ghost";
import { PASSAGES, type Room } from "./house";
import { shuffled, vary } from "./vary";

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const between = (min: number, max: number) => Math.round(min + Math.random() * (max - min));

/** How often it happened in the ghost's favorite room. Otherwise it was somewhere close by, so finding where isn't proof. */
const SAME_PLACE = 1 / 2;
/** How often the other thing happened there, when this didn't. */
const OTHER_THERE = 1 / 2;
/** How often something fits a temperament it isn't listed for. */
const UNLIKELY = 1;
/** When the first of them were gone, and how long after each other. */
const FIRST_GONE = [1958, 1966];
const YEARS_LATER = [7, 12];

export type Household = "family" | "elderly" | "lodger" | "nurse";
export type Happening = "fire" | "drowned" | "shut away" | "vanished" | "killed" | "left";

/** Something that once happened in the house, to whoever had it then. */
export interface Event {
  household: Household;
  happening: Happening;
  place: Room;
  year: number;
}

/**
 * What once happened in the house. Made up anew each visit, and only ever found out in pieces. It happened to one of three
 * households, and something else happened to another. That's over, but it left as much behind.
 */
export interface Past extends Event {
  other: Event;
  /** Nothing happened to these. */
  third: Pick<Event, "household" | "year">;
  /** On file. Neither says where, or which of them it was. */
  lived: string;
  happened: string;
  /** On newspaper cuttings, and on pages somebody left behind. */
  cuttings: { year: number; headline: string }[];
  pages: string[][];
  /** The year on the calendar. */
  stopped: number;
  /** For the report. */
  truth: string;
}

interface Home {
  /** Who lived there, after "it was". */
  people: string;
  victim: string;
  /** As it's put on file. */
  listed: string;
}

const HOMES: Record<Household, Home> = {
  family: { people: "a couple and their child", victim: "the child", listed: "a family with one kid" },
  elderly: { people: "an old couple", victim: "the old man", listed: "an old couple" },
  lodger: { people: "a landlord and one lodger", victim: "the lodger", listed: "a landlord and a lodger" },
  nurse: { people: "a patient and a live-in nurse", victim: "the patient", listed: "somebody sick, and a live-in nurse" },
};

/** All of them, for when it was never one of them. */
export const OF: Record<Household, string> = { family: "the family with a child", elderly: "the old couple", lodger: "the landlord and the lodger", nurse: "the patient and the nurse" };

export const VICTIMS = Object.fromEntries(Object.entries(HOMES).map(([h, { victim }]) => [h, victim])) as Record<Household, string>;

interface Account {
  /** How well it explains each temperament. */
  suits: Partial<Record<Ghost["temperament"]["name"], number>>;
  /** As it's put on file, to whomever it happened. */
  filed: string[];
  truth: (victim: string, place: string) => string;
}

const ACCOUNTS: Record<Happening, Account> = {
  fire: {
    suits: { hostile: 2, playful: 1.2 },
    filed: ["a fire that put itself out", "somebody burned, and nothing else was"],
    truth: (v, place) => `${cap(v)} died in a fire in the ${place}.`,
  },
  drowned: {
    suits: { playful: 2, shy: 1.5 },
    filed: ["a drowning, with the water off", "somebody drowned, in a dry room"],
    truth: (v, place) => `${cap(v)} drowned in the ${place}. There was no water in it.`,
  },
  "shut away": {
    suits: { shy: 2.5, hostile: 1.3 },
    filed: ["somebody kept locked in, a long time", "bolts, on the outside of a door"],
    truth: (v, place) => `${cap(v)} was shut in the ${place}, and left there.`,
  },
  vanished: {
    suits: { playful: 1.8, shy: 1.5 },
    filed: ["a missing person who never left the house", "somebody gone, with every door locked from inside"],
    truth: (v, place) => `${cap(v)} went into the ${place} and was never seen again.`,
  },
  killed: {
    suits: { hostile: 2.5 },
    filed: ["a killing, nobody charged", "a fall, that somebody's crossed out"],
    truth: (v, place) => `${cap(v)} was killed in the ${place}.`,
  },
  left: {
    suits: { shy: 1.2, playful: 1.2, hostile: 1.2 },
    filed: ["a household that walked out overnight", "supper left on the table, and everybody gone"],
    truth: (_, place) => `Something in the ${place} drove them out in one night.`,
  },
};

const DEATHS: Happening[] = ["fire", "drowned", "killed", "shut away"];
const ANY = Object.keys(ACCOUNTS) as Happening[];

/** None of these says which of several things it was, or where, so that they've to be put together with what's in the rooms. */
const HEADLINES: { fits: Happening[]; text: string }[] = [
  { fits: ANY, text: "NEIGHBORS HEARD NOTHING ALL NIGHT" },
  { fits: ANY, text: "ONE FEWER AT THE LANE HOUSE" },
  { fits: ANY, text: "POLICE SATISFIED. STREET IS NOT" },
  { fits: DEATHS, text: "NO CAUSE GIVEN IN LANE DEATH" },
  { fits: ["fire", "drowned"], text: "CORONER: 'I CANNOT ACCOUNT FOR IT'" },
  { fits: ["fire", "killed", "drowned"], text: "ONE ROOM SEALED, REST 'FIT TO LIVE IN'" },
  { fits: ["shut away", "vanished", "left"], text: "LIGHTS SEEN. DOOR NEVER ANSWERED" },
  { fits: ["shut away", "vanished"], text: "'WE THOUGHT THERE WERE ONLY TWO OF THEM'" },
  { fits: ["vanished", "left"], text: "HOUSE SEARCHED AGAIN. TABLE STILL LAID" },
  { fits: ["killed", "vanished", "left"], text: "NOTHING TAKEN, NOTHING PACKED" },
];

const PAGES: { fits: Happening[]; lines: string[] }[] = [
  { fits: ["fire", "drowned", "killed"], lines: ["We scrubbed and scrubbed.", "It is back by morning,", "in the same shape.", "", "I have put the rug over it."] },
  { fits: ["fire", "killed", "shut away"], lines: ["If anybody asks,", "we were all asleep.", "", "We were all asleep.", "We were all asleep."] },
  { fits: ["fire", "drowned", "vanished"], lines: ["One minute talking to me", "and then not.", "", "I was only gone as long", "as it takes to boil water."] },
  { fits: ["drowned", "vanished", "left"], lines: ["I turned around and", "there were more of them.", "", "I do not turn around now."] },
  { fits: ["shut away", "left", "killed"], lines: ["It is better with the", "door shut.", "", "It is better for everyone.", "It will stop."] },
  { fits: ["shut away", "left", "vanished"], lines: ["Put the plate down.", "Do not look up.", "Come back down the hall.", "", "Count us."] },
  { fits: ["vanished", "left", "fire"], lines: ["I can still hear", "somebody moving about.", "", "He says it is the house.", "He does not look up."] },
  { fits: ["killed", "drowned", "shut away"], lines: ["He is always sorry after.", "", "I have hidden the key", "where even I", "will not think of it."] },
  { fits: ANY, lines: ["The doctor would not stay.", "The priest would not stay.", "The man for the bells", "would not be paid.", "", "We cannot sell it."] },
];

/** About the house itself, whoever had it. */
const HOUSE_PAGES = [
  ["I have counted the rooms", "from outside, and then", "from in here.", "", "It is not the same."],
  ["There is nobody to ring it.", "The wire goes up", "and through the ceiling", "and there is only", "the attic over us."],
  ["We nailed the hatch", "to the attic shut.", "That night we heard it", "being nailed again,", "", "from above."],
  ["Every one of us has slept", "in every room by now.", "", "It likes us better", "in some than in others."],
];

/** Chosen to suit the ghost: what it's like follows from this, as far as the player can tell. */
export function rollPast(ghost: Ghost): Past {
  const { world, temperament, favorite } = ghost;
  const weights = ANY.map((n) => ACCOUNTS[n].suits[temperament.name] ?? UNLIKELY);
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  const rolled = ANY[Math.max(0, weights.findIndex((w) => (left -= w) <= 0))];
  // The one that wants to be looked at.
  const happening = world.aggressive ? "vanished" : rolled;

  // Three households, one after the other. Nothing at all happened to one of them.
  let gone = between(FIRST_GONE[0], FIRST_GONE[1]);
  const homes = shuffled(Object.keys(HOMES) as Household[]).slice(0, 3).map((household, i) => ({ household, year: (gone += i ? between(YEARS_LATER[0], YEARS_LATER[1]) : 0) }));
  const [mine, theirs, third] = shuffled(homes);

  const close = closeTo(ghost);
  const place = Math.random() < SAME_PLACE ? favorite : pick(close);
  const elsewhere = close.filter((r) => r !== place);
  const otherPlace = place !== favorite && Math.random() < OTHER_THERE ? favorite : pick(elsewhere.length > 0 ? elsewhere : world.rooms.filter((r) => r !== place && !PASSAGES.includes(r.name)));
  const other: Event = { ...theirs, happening: pick(ANY.filter((h) => h !== happening)), place: otherPlace };

  const account = ACCOUNTS[happening];
  const events = shuffled([{ ...mine, happening }, other]);
  return {
    ...mine,
    happening,
    place,
    other,
    third,
    lived: vary("file lived", LIVED(homes.map(({ household, year }) => [HOMES[household].listed, `'${year % 100}`]))),
    happened: vary("file happened", HAPPENED(events.map((e) => vary(`filed ${e.happening}`, ACCOUNTS[e.happening].filed)))),
    cuttings: distinct(events, HEADLINES, (h) => h.text, "headline").map((headline, i) => ({ year: events[i].year, headline })),
    pages: [...distinct(events, PAGES, (p) => p.lines, "page"), vary("page house", HOUSE_PAGES)],
    stopped: pick(homes).year,
    truth: `In ${mine.year} it was ${HOMES[mine.household].people}. ${account.truth(HOMES[mine.household].victim, place.name)} What happened in the house in ${other.year} happened to somebody else, and it's over.`,
  };
}

/** One for each event, of those that could be about it, and not the same one. */
function distinct<T extends { fits: Happening[] }, U>(events: { happening: Happening }[], from: T[], get: (option: T) => U, key: string) {
  const used = new Set<T>();
  return events.map(({ happening }) => {
    const option = vary(`${key} ${happening}`, from.filter((o) => o.fits.includes(happening)));
    const chosen = used.has(option) ? pick(from.filter((o) => o.fits.includes(happening) && !used.has(o))) : option;
    used.add(chosen);
    return get(chosen);
  });
}

const LIVED = ([a, b, c]: string[][]) => [
  `Three lots had that place. ${cap(a[0])}, until ${a[1]}. ${cap(b[0])}, until ${b[1]}. Then ${c[0]}. Last of them gone by ${c[1]}.`,
  `County has ${a[0]} in there to ${a[1]}, ${b[0]} to ${b[1]}, and ${c[0]} to ${c[1]}. Nobody since.`,
];
const HAPPENED = ([a, b]: string[]) => [
  `There's two reports on that house, years apart. One's ${a}. The other's ${b}. Somebody's torn the dates off.`,
  `Two things on file. ${cap(a)}. And ${b}. It doesn't say which of them's still in there. ...It wouldn't, would it.`,
  `It's down for ${a}, and for ${b}. Different years, different people. Don't ask me which is yours.`,
];

const SAID: Record<Happening, string> = {
  fire: "a fire",
  drowned: "a drowning",
  "shut away": "somebody shut in and left",
  vanished: "somebody who went missing indoors",
  killed: "a killing",
  left: "something that drove them out",
};

/** Who it could have been. When it drove them out, it was all of them. */
const whose = ({ happening }: Past) => (happening === "left" ? OF : VICTIMS);

/** As it's put in their case file. */
export function established(past: Past, piece: "who" | "what" | "where") {
  return { who: whose(past)[past.household], what: SAID[past.happening], where: `the ${past.place.name}` }[piece];
}

/** What the player could say it was: what it was, what's over, and something it never was. */
export function guesses(past: Past, rooms: Room[]): Record<"who" | "what" | "where", { text: string; isRight: boolean }[]> {
  const { other, third } = past;
  const asked = (right: string, ...wrong: string[]) => shuffled([{ text: right, isRight: true }, ...[...new Set(wrong)].filter((w) => w !== right).map((text) => ({ text, isRight: false }))]);
  const neither = pick(ANY.filter((h) => h !== past.happening && h !== other.happening));
  const elsewhere = pick(rooms.filter((r) => r !== past.place && r !== other.place && !PASSAGES.includes(r.name)));
  return {
    who: asked(whose(past)[past.household], whose(past)[other.household], whose(past)[third.household]),
    what: asked(SAID[past.happening], SAID[other.happening], SAID[neither]),
    where: asked(`the ${past.place.name}`, `the ${other.place.name}`, `the ${elsewhere.name}`),
  };
}

/** Other rooms next to its favorite, or across a hall from it. */
function closeTo(ghost: Ghost) {
  const { house } = ghost.world;
  const beside = (room: Room) => house.links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
  const near = beside(ghost.favorite);
  const across = near.filter((r) => PASSAGES.includes(r.name)).flatMap(beside);
  return [...new Set([...near, ...across])].filter((r) => r !== ghost.favorite && !PASSAGES.includes(r.name));
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
