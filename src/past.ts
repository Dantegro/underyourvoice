import type { Ghost } from "./ghost";
import type { Room } from "./house";
import { vary } from "./vary";

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** How often it happened in the ghost's favorite room. Otherwise it was somewhere close by, so finding where isn't proof. */
const SAME_PLACE = 2 / 3;
const YEARS = { from: 1961, to: 1996 };
/** Suits a temperament this well when it isn't listed. */
const UNLIKELY = 1;

export type Household = "family" | "elderly" | "lodger" | "nurse";
export type Happening = "fire" | "drowned" | "shut away" | "vanished" | "killed" | "left";

/** What once happened in the house. Made up anew each visit, and only ever found out in pieces. */
export interface Past {
  household: Household;
  happening: Happening;
  place: Room;
  year: number;
  /** On file. Neither says where. */
  lived: string;
  happened: string;
  /** On a newspaper cutting. */
  headline: string;
  /** On a page somebody left behind. */
  page: string[];
  /** For the report. */
  truth: string;
}

interface Home {
  /** Who lived there, after "it was". */
  people: string;
  victim: string;
  lived: (year: string) => string[];
}

const HOMES: Record<Household, Home> = {
  family: {
    people: "a couple and their child",
    victim: "the child",
    lived: (year) => [`A family had that place in ${year}. One kid.`, `There was a family there around ${year}. The kid never finished the school year.`],
  },
  elderly: {
    people: "an old couple",
    victim: "the old man",
    lived: (year) => [`Old couple had it, back in ${year}. Forty years in the one house.`, `In ${year} it was an old man and his wife. Kept to themselves.`],
  },
  lodger: {
    people: "a landlord and one lodger",
    victim: "the lodger",
    lived: (year) => [`It took in a lodger, around ${year}. Nobody here wrote down a name.`, `Somebody was renting a room there in ${year}. Paid in cash.`],
  },
  nurse: {
    people: "a patient and a live-in nurse",
    victim: "the patient",
    lived: (year) => [`Somebody was being looked after there in ${year}. Live-in nurse.`, `A nurse called it in, back in ${year}. She lived there with a patient.`],
  },
};

interface Account {
  /** How well it explains each temperament. */
  suits: Partial<Record<Ghost["temperament"]["name"], number>>;
  happened: (victim: string) => string[];
  headlines: string[];
  pages: string[][];
  truth: (victim: string, place: string) => string;
}

const ACCOUNTS: Record<Happening, Account> = {
  fire: {
    suits: { hostile: 2, playful: 1.2 },
    happened: (v) => [`There's a fire report. Small fire, out on its own. ${cap(v)} didn't get out.`, `Fire department was there once. Burned hot and only in one spot. They lost ${v}.`],
    headlines: ["ONE DEAD IN FIRE NO ONE SAW", "FIRE CLAIMS ONE, HOUSE STILL STANDS"],
    pages: [
      ["It was cold again this", "morning where it burned.", "We scrubbed and scrubbed.", "The black comes back."],
      ["I keep smelling smoke.", "He says there isn't any.", "", "I touched the wall.", "It was warm."],
    ],
    truth: (v, place) => `${cap(v)} died in a fire in the ${place}.`,
  },
  drowned: {
    suits: { playful: 2, shy: 1.5 },
    happened: (v) => [`Coroner says ${v} drowned. The water to the house was off.`, `There's a drowning on file. ${cap(v)} was found in a dry room.`],
    headlines: ["DROWNED IN A DRY ROOM, SAYS CORONER", "CORONER BAFFLED BY DROWNING"],
    pages: [
      ["Wet feet on the floor", "again. I dried them.", "", "I turned around and", "there were more."],
      ["The plumber found nothing.", "He would not stay to", "be paid.", "", "I can hear it dripping."],
    ],
    truth: (v, place) => `${cap(v)} drowned in the ${place}. There was no water in it.`,
  },
  "shut away": {
    suits: { shy: 2.5, hostile: 1.3 },
    happened: (v) => [`They found ${v} locked in. It had been going on a long time.`, `Says here ${v} was kept shut in. The bolts were on the outside.`],
    headlines: ["KEPT LOCKED IN FOR YEARS", "NEIGHBORS NEVER KNEW ANYONE WAS THERE"],
    pages: [
      ["It is better with the", "door shut.", "It is better for everyone.", "", "The scratching will stop."],
      ["Do not open it.", "Do not answer.", "Put the plate down and", "go back down the hall."],
    ],
    truth: (v, place) => `${cap(v)} was shut in the ${place}, and left there.`,
  },
  vanished: {
    suits: { playful: 1.8, shy: 1.5 },
    happened: (v) => [`${cap(v)} went missing. Every door was locked from the inside.`, `It's still open as a missing person. ${cap(v)} never left the house, as far as anyone can tell.`],
    headlines: ["STILL NO TRACE", "SEARCH CALLED OFF, HOUSE 'EMPTY'"],
    pages: [
      ["One minute talking to me", "and then not.", "", "I was only gone as long", "as it takes to boil water."],
      ["They looked everywhere.", "I told them to look again.", "", "I can still hear", "somebody moving about."],
    ],
    truth: (v, place) => `${cap(v)} went into the ${place} and was never seen again.`,
  },
  killed: {
    suits: { hostile: 2.5 },
    happened: (v) => [`${cap(v)} was killed in there. Nobody was ever charged.`, `It's a homicide file. ${cap(v)}. There was a struggle.`],
    headlines: ["DEATH 'WAS NO ACCIDENT'", "NO ARREST IN HOUSE KILLING"],
    pages: [
      ["He has a temper but he is", "always sorry after.", "", "I have hidden the key."],
      ["If anything happens to me", "it was not a fall.", "", "Show this to somebody."],
    ],
    truth: (v, place) => `${cap(v)} was killed in the ${place}.`,
  },
  left: {
    suits: { shy: 1.2, playful: 1.2, hostile: 1.2 },
    happened: () => ["They left in the night. All of them. Never came back for their things.", "Walked out overnight, it says. Supper was still on the table."],
    headlines: ["GONE BY MORNING", "SUPPER STILL ON THE TABLE"],
    pages: [
      ["Pack only what we need.", "Do not tell it.", "", "We go when it is quiet."],
      ["It knows our names now.", "It says them in the order", "we go to bed.", "", "We are not staying."],
    ],
    truth: (_, place) => `Something in the ${place} drove them out in one night.`,
  },
};

const HALLS = new Set<Room["name"]>(["hallway", "back hall"]);

/** Chosen to suit the ghost: what it's like follows from this, as far as the player can tell. */
export function rollPast(ghost: Ghost): Past {
  const names = Object.keys(ACCOUNTS) as Happening[];
  const weights = names.map((n) => ACCOUNTS[n].suits[ghost.temperament.name] ?? UNLIKELY);
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  const rolled = names[Math.max(0, weights.findIndex((w) => (left -= w) <= 0))];
  // The one that wants to be looked at.
  const happening = ghost.world.aggressive ? "vanished" : rolled;
  const household = pick(Object.keys(HOMES) as Household[]);

  const place = Math.random() < SAME_PLACE ? ghost.favorite : pick(closeTo(ghost));
  const year = Math.round(YEARS.from + Math.random() * (YEARS.to - YEARS.from));
  const home = HOMES[household];
  const account = ACCOUNTS[happening];
  return {
    household,
    happening,
    place,
    year,
    lived: vary("file lived", home.lived(`'${year % 100}`)),
    happened: vary(`file ${happening}`, account.happened(home.victim)),
    headline: vary(`headline ${happening}`, account.headlines),
    page: vary(`page ${happening}`, account.pages),
    truth: `In ${year} it was ${home.people}. ${account.truth(home.victim, place.name)}`,
  };
}

/** Other rooms next to its favorite, or across a hall from it. */
function closeTo(ghost: Ghost) {
  const { house } = ghost.world;
  const beside = (room: Room) => house.links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
  const near = beside(ghost.favorite);
  const across = near.filter((r) => HALLS.has(r.name)).flatMap(beside);
  return [...new Set([...near, ...across])].filter((r) => r !== ghost.favorite && !HALLS.has(r.name));
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
