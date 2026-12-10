import type { Ghost } from "./ghost";
import { APART, PASSAGES, type Room } from "./house";
import { seedOf } from "./caseNumber";
import { isMotel } from "./site";
import { shuffled, vary, the } from "./vary";

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const between = (min: number, max: number) => Math.round(min + Math.random() * (max - min));

/** How often it happened in the ghost's favorite room. Otherwise it was somewhere close by, so finding where isn't proof. */
const SAME_PLACE = 1 / 2;
/** How often the other thing happened there, when this didn't. */
const OTHER_THERE = 1 / 2;
/** How often it was somebody of the other household that did it. */
const BY_OTHER = 1 / 2;
/** How often something fits a haunting it isn't listed for. */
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
  /**
   * Whose it was that did it (2026-12-08): its own household's, or the other's, who had a key to the place in that year too.
   * The two things that happened were strangers to each other, and the second was only there to be ruled out. Now one of them
   * may have had a hand in both, and which is for the keys (`papers.ts`), its build and its own hand to say. Nothing when it
   * drove them out.
   */
  by: Household;
  /** Whether whoever did the other thing gave their key back, the year this happened: they didn't, if it was them. */
  keys: { year: number; holder: Household; isBack: boolean }[];
  /** Nothing happened to these. */
  third: Pick<Event, "household" | "year">;
  /** What each of the three was called. It's on their notice, their photograph and, at the motel, their card. */
  surnames: Record<Household, string>;
  /**
   * One of the three has a name the county already has at this address, from something laid to rest there on another night
   * (`endings.ts`): the same family, back. Any of the three, so it says nothing about which is still here.
   */
  kin: Household | null;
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
  /** The motel's three stays, in the order they came. None in the house. */
  stays: Stay[];
}

interface Home {
  /** Who lived there, after "it was". */
  people: string;
  victim: string;
  /** Who did it, if it was done: the one that stays out of spite. */
  culprit: string;
  /** As it's put on file. */
  listed: string;
}

/** In the motel they weren't households but guests, each a stay in the register (`Stay`): who signed in, and as what. */
const HOMES: Record<Household, Home> = isMotel
  ? {
      family: { people: "a family passing through, with one kid", victim: "the child", culprit: "the father", listed: "a family of three, passing through" },
      elderly: { people: "an old couple who came back every summer", victim: "the old man", culprit: "the old woman", listed: "an old couple, every summer" },
      lodger: { people: "the owner and one long-stay guest", victim: "the guest", culprit: "the owner", listed: "a guest by the week" },
      nurse: { people: "a sick man on his way to a clinic, and his nurse", victim: "the patient", culprit: "the nurse", listed: "a sick man and his nurse" },
    }
  : {
      family: { people: "a couple and their child", victim: "the child", culprit: "the father", listed: "a family with one kid" },
      elderly: { people: "an old couple", victim: "the old man", culprit: "the old woman", listed: "an old couple" },
      lodger: { people: "a landlord and one lodger", victim: "the lodger", culprit: "the landlord", listed: "a landlord and a lodger" },
      nurse: { people: "a patient and a live-in nurse", victim: "the patient", culprit: "the nurse", listed: "somebody sick, and a live-in nurse" },
    };

/**
 * A stay at the motel, as its registration card has it (`traces.ts`) and as dispatch finds it when the name is run
 * (`motelCase.ts`): one for each of the three, whether or not anything happened to them. Which unit they had isn't where it
 * happened, more often than not.
 */
export interface Stay {
  household: Household;
  /** As they signed. */
  name: string;
  /** The surname, as it's read out to dispatch. */
  surname: string;
  /** The unit they were given, by name ("room 3"). */
  unit: string;
  year: number;
  month: string;
  day: number;
  nights: number;
  /** What happened to them, if anything. */
  happening: Happening | null;
}
const SURNAMES = ["Harlan", "Pruitt", "Ostrander", "Keough", "Vance", "Lindqvist", "Mercer", "Dobbs", "Tolliver", "Ashby", "Quarles", "Renner", "Szabo", "Whitlock"];
/** The part of the case number that says whether a name on file is back, and whose it is. */
const KIN_PART = 83;
const STAY_MONTHS = ["January", "March", "April", "June", "July", "August", "September", "November"];
/** How they signed, by who they were. */
const SIGNED: Record<Household, (surname: string) => string> = {
  family: (s) => `${pick(["R.", "D.", "J."])} ${s} & family`,
  elderly: (s) => `Mr & Mrs ${pick(["A.", "W.", "E."])} ${s}`,
  lodger: (s) => `${pick(["T.", "L.", "C."])} ${s}`,
  nurse: (s) => `${pick(["H.", "G.", "F."])} ${s}, with nurse`,
};
/** How often a stay's unit is where it happened, when that was a unit. */
const IN_THEIR_UNIT = 0.55;

/**
 * Whose things these were: the ball the child's, the piano the old couple's. It answers only with its own household's, so what
 * answers says which of them is still there. The dispatcher's file may say whose they were, and never which is still there.
 */
const OWNS = { ball: "family", piano: "elderly", radio: "lodger", bell: "nurse" } as const satisfies Record<string, Household>;
export const isItsOwn = (past: Past, thing: keyof typeof OWNS) => past.household === OWNS[thing];

/** All of them, for when it was never one of them. */
export const OF: Record<Household, string> = isMotel
  ? { family: "the family passing through", elderly: "the old couple who came every summer", lodger: "the owner and the guest", nurse: "the sick man and his nurse" }
  : { family: "the family with a child", elderly: "the old couple", lodger: "the landlord and the lodger", nurse: "the patient and the nurse" };

export const VICTIMS = Object.fromEntries(Object.entries(HOMES).map(([h, { victim }]) => [h, victim])) as Record<Household, string>;
export const CULPRITS = Object.fromEntries(Object.entries(HOMES).map(([h, { culprit }]) => [h, culprit])) as Record<Household, string>;

interface Account {
  /** How well it explains each haunting. */
  suits: Partial<Record<Ghost["haunting"]["name"], number>>;
  /** As it's put on file, to whomever it happened. */
  filed: string[];
  truth: (victim: string, place: string) => string;
}

const ACCOUNTS: Record<Happening, Account> = {
  fire: {
    suits: { unaware: 2, grieving: 1.2, spiteful: 0.8 },
    filed: ["a fire that put itself out", "somebody burned, and nothing else was"],
    truth: (v, place) => `${cap(v)} died in a fire in ${the(place)}.`,
  },
  drowned: {
    suits: { grieving: 2, unaware: 1.5, spiteful: 1 },
    filed: ["a drowning, with the water off", "somebody drowned, in a dry room"],
    truth: (v, place) => `${cap(v)} drowned in ${the(place)}. There was no water in it.`,
  },
  "shut away": {
    suits: { unfinished: 2, grieving: 1.3, spiteful: 2.5 },
    filed: ["somebody kept locked in, a long time", "bolts, on the outside of a door"],
    truth: (v, place) => `${cap(v)} was shut in ${the(place)}, and left there.`,
  },
  vanished: {
    suits: { unfinished: 2, unaware: 1.3, spiteful: 0.8 },
    filed: isMotel ? ["a missing person who never left the building", "somebody gone, with every door locked from inside"] : ["a missing person who never left the house", "somebody gone, with every door locked from inside"],
    truth: (v, place) => `${cap(v)} went into ${the(place)} and was never seen again.`,
  },
  killed: {
    suits: { grieving: 2.5, unfinished: 1.3, spiteful: 2.5 },
    filed: ["a killing, nobody charged", "a fall, that somebody's crossed out"],
    truth: (v, place) => `${cap(v)} was killed in ${the(place)}.`,
  },
  left: {
    suits: { unaware: 1.5, unfinished: 1.2, spiteful: 0 },
    filed: ["a household that walked out overnight", "supper left on the table, and everybody gone"],
    truth: (_, place) => `Something in ${the(place)} drove them out in one night.`,
  },
};

const DEATHS: Happening[] = ["fire", "drowned", "killed", "shut away"];
const ANY = Object.keys(ACCOUNTS) as Happening[];

/** None of these says which of several things it was, or where, so that they've to be put together with what's in the rooms. */
const HEADLINES: { fits: Happening[]; text: string }[] = [
  { fits: ANY, text: isMotel ? "GUESTS HEARD NOTHING ALL NIGHT" : "NEIGHBORS HEARD NOTHING ALL NIGHT" },
  { fits: ANY, text: isMotel ? "ONE FEWER AT THE LANE MOTEL" : "ONE FEWER AT THE LANE HOUSE" },
  { fits: ANY, text: isMotel ? "POLICE SATISFIED. COUNTY IS NOT" : "POLICE SATISFIED. STREET IS NOT" },
  { fits: DEATHS, text: "NO CAUSE GIVEN IN LANE DEATH" },
  { fits: ["fire", "drowned"], text: "CORONER: 'I CANNOT ACCOUNT FOR IT'" },
  { fits: ["fire", "killed", "drowned"], text: "ONE ROOM SEALED, REST 'FIT TO LIVE IN'" },
  { fits: ["shut away", "vanished", "left"], text: "LIGHTS SEEN. DOOR NEVER ANSWERED" },
  { fits: ["shut away", "vanished"], text: "'WE THOUGHT THERE WERE ONLY TWO OF THEM'" },
  { fits: ["vanished", "left"], text: isMotel ? "MOTEL SEARCHED AGAIN. TABLE STILL LAID" : "HOUSE SEARCHED AGAIN. TABLE STILL LAID" },
  { fits: ["killed", "vanished", "left"], text: "NOTHING TAKEN, NOTHING PACKED" },
];

const PAGES: { fits: Happening[]; lines: string[] }[] = [
  { fits: ["fire", "drowned", "killed"], lines: ["We scrubbed and scrubbed.", "It is back by morning,", "in the same shape.", "", "I have put the rug over it."] },
  { fits: ["fire", "killed", "shut away"], lines: ["If anybody asks,", "we were all asleep.", "", "We were all asleep.", "We were all asleep."] },
  { fits: ["fire", "drowned", "vanished"], lines: ["One minute talking to me", "and then not.", "", "I was only gone as long", "as it takes to boil water."] },
  { fits: ["drowned", "vanished", "left"], lines: ["I turned around and", "there were more of them.", "", "I do not turn around now."] },
  { fits: ["shut away", "left", "killed"], lines: ["It is better with the", "door shut.", "", "It is better for everyone.", "It will stop."] },
  { fits: ["shut away", "left", "vanished"], lines: isMotel ? ["Put the plate down.", "Do not look up.", "Come back down the corridor.", "", "Count us."] : ["Put the plate down.", "Do not look up.", "Come back down the hall.", "", "Count us."] },
  { fits: ["vanished", "left", "fire"], lines: isMotel ? ["I can still hear", "somebody moving about.", "", "He says it is the building.", "He does not look up."] : ["I can still hear", "somebody moving about.", "", "He says it is the house.", "He does not look up."] },
  { fits: ["killed", "drowned", "shut away"], lines: ["He is always sorry after.", "", "I have hidden the key", "where even I", "will not think of it."] },
  { fits: ANY, lines: isMotel ? ["The doctor would not stay.", "The priest would not stay.", "The man for the switchboard", "would not be paid.", "", "We cannot sell it."] : ["The doctor would not stay.", "The priest would not stay.", "The man for the bells", "would not be paid.", "", "We cannot sell it."] },
];

/** About the house itself, whoever had it. */
const HOUSE_PAGES = isMotel
  ? [
      ["I have counted the rooms", "from outside, and then", "from in here.", "", "It is not the same."],
      ["Nobody is in that room.", "Its light comes on", "at the switchboard", "every night at two.", "", "I have stopped answering."],
      ["We boarded the doors", "to the walkway shut.", "That night we heard it", "being boarded again,", "", "from outside."],
      ["Every one of us has slept", "in every room by now.", "", "It likes us better", "in some than in others."],
    ]
  : [
  ["I have counted the rooms", "from outside, and then", "from in here.", "", "It is not the same."],
  ["There is nobody to ring it.", "The wire goes up", "and through the ceiling", "and there is only", "the attic over us."],
  ["We nailed the hatch", "to the attic shut.", "That night we heard it", "being nailed again,", "", "from above."],
  ["Every one of us has slept", "in every room by now.", "", "It likes us better", "in some than in others."],
];

/** Chosen to suit the ghost: what it's like follows from this, as far as the player can tell. */
export function rollPast(ghost: Ghost, filed: string | null = null): Past {
  const { world, haunting, favorite } = ghost;
  const weights = ANY.map((n) => ACCOUNTS[n].suits[haunting.name] ?? UNLIKELY);
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  const happening = ANY[Math.max(0, weights.findIndex((w) => (left -= w) <= 0))];

  // Three households, one after the other. Nothing at all happened to one of them.
  let gone = between(FIRST_GONE[0], FIRST_GONE[1]);
  const homes = shuffled(Object.keys(HOMES) as Household[]).slice(0, 3).map((household, i) => ({ household, year: (gone += i ? between(YEARS_LATER[0], YEARS_LATER[1]) : 0) }));
  const [mine, theirs, third] = shuffled(homes);
  const drawn = shuffled(SURNAMES);
  const surnames = Object.fromEntries((Object.keys(HOMES) as Household[]).map((h, i) => [h, drawn[i]])) as Record<Household, string>;
  // A name on file comes back one visit in two, by the case and not by a roll: what's kept in the browser moves nothing else.
  const isBack = filed !== null && !homes.some((h) => surnames[h.household] === filed) && seedOf(KIN_PART) % 2 === 0;
  if (isBack) surnames[homes[seedOf(KIN_PART + 1) % homes.length].household] = filed;
  const kin = filed === null ? null : (homes.find((h) => surnames[h.household] === filed)?.household ?? null);

  const close = closeTo(ghost);
  // A favorite with nothing close by but passages has only itself.
  const place = Math.random() < SAME_PLACE || close.length === 0 ? favorite : pick(close);
  const elsewhere = close.filter((r) => r !== place);
  const otherPlace = place !== favorite && Math.random() < OTHER_THERE ? favorite : pick(elsewhere.length > 0 ? elsewhere : world.rooms.filter((r) => r !== place && !PASSAGES.includes(r.name) && !APART.includes(r.name)));
  const other: Event = { ...theirs, happening: pick(ANY.filter((h) => h !== happening)), place: otherPlace };

  const account = ACCOUNTS[happening];
  const by = happening !== "left" && Math.random() < BY_OTHER ? other.household : mine.household;
  // What the other household's key was doing in each of the two years: out, if it was theirs that did it. The other year says
  // nothing either way.
  const keys = [
    { year: mine.year, holder: other.household, isBack: by === mine.household },
    { year: other.year, holder: mine.household, isBack: Math.random() < 0.5 },
  ];
  const events = shuffled([{ ...mine, happening }, other]);
  const stays = isMotel ? rollStays(world.rooms, homes, [{ ...mine, happening, place }, other], surnames) : [];
  return {
    ...mine,
    happening,
    place,
    other,
    by,
    keys,
    third,
    surnames,
    kin,
    lived: vary("file lived", LIVED(homes.map(({ household, year }) => [HOMES[household].listed, `'${year % 100}`]))),
    happened: vary("file happened", HAPPENED(events.map((e) => vary(`filed ${e.happening}`, ACCOUNTS[e.happening].filed)))),
    cuttings: distinct(events, HEADLINES, (h) => h.text, "headline").map((headline, i) => ({ year: events[i].year, headline })),
    pages: [...distinct(events, PAGES, (p) => p.lines, "page"), vary("page house", HOUSE_PAGES)],
    stopped: pick(homes).year,
    stays,
    truth: `In ${mine.year} it was ${HOMES[mine.household].people}. ${account.truth(HOMES[mine.household].victim, place.name)} What happened in the ${isMotel ? "motel" : "house"} in ${other.year} happened to somebody else, and it's over.`,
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
  `There's two reports on that ${isMotel ? "motel" : "house"}, years apart. One's ${a}. The other's ${b}. Somebody's torn the dates off.`,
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
  return { who: whose(past)[past.household], what: SAID[past.happening], where: `${the(past.place.name)}` }[piece];
}

/** Each of the three as they signed in, given a unit: the one it happened in now and then, if that was one. */
function rollStays(rooms: Room[], homes: { household: Household; year: number }[], events: Event[], surnames: Record<Household, string>): Stay[] {
  const units = rooms.filter((r) => /^room \d+$/.test(r.name));
  return homes.map(({ household, year }) => {
    const event = events.find((e) => e.household === household);
    const isUnit = event && units.includes(event.place);
    const unit = isUnit && Math.random() < IN_THEIR_UNIT ? event.place : pick(units);
    const surname = surnames[household];
    return { household, name: SIGNED[household](surname), surname, unit: unit.name, year, month: pick(STAY_MONTHS), day: between(1, 26), nights: between(1, household === "lodger" ? 30 : 6), happening: event?.happening ?? null };
  });
}

/** Who they were, as dispatch has them on file. */
export const listedAs = (household: Household) => HOMES[household].listed;
export const saidAs = (happening: Happening) => SAID[happening];

/** Other rooms next to its favorite, or across a hall from it. */
function closeTo(ghost: Ghost) {
  const { house } = ghost.world;
  const beside = (room: Room) => house.links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
  const near = beside(ghost.favorite);
  const across = near.filter((r) => PASSAGES.includes(r.name)).flatMap(beside);
  return [...new Set([...near, ...across])].filter((r) => r !== ghost.favorite && !PASSAGES.includes(r.name) && !APART.includes(r.name));
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
