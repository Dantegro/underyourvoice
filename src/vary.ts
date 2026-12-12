import { isFromCase } from "./caseNumber";
import { forget, recall, remember } from "./storage";
import { isStation } from "./site";

const STORED = "wordings";
/** Kept between visits, so that a new one doesn't start on the same lines. */
const bags = new Map(recall<[string, { left: number[]; last: number }][]>(STORED, []).filter((bag) => Array.isArray(bag) && Array.isArray(bag[1]?.left)));
/** Writing them out takes a while, so not with every line. */
let isKept = true;
function keepSoon() {
  if (!isKept) return;
  isKept = false;
  setTimeout(keepNow, 5000);
}
function keepNow() {
  if (isKept) return;
  isKept = true;
  remember(STORED, [...bags]);
}
addEventListener("pagehide", keepNow);

export function forgetWordings() {
  bags.clear();
  forget(STORED);
}

/** In any order, each as likely as any other. Sorting at random isn't, and comes out differently in each browser. */
export function shuffled<T>(options: readonly T[]) {
  const all = [...options];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/**
 * One of several ways to say something. Goes through all of them before repeating any, and never says the same one twice
 * running. `key` names what's being said, since the wording itself may have names filled in.
 */
export function vary<T>(key: string, options: T[]) {
  if (isFromCase) return garage(options[Math.floor(Math.random() * options.length)]);
  const bag = bags.get(key) ?? { left: [], last: -1 };
  bags.set(key, bag);
  // The list can be shorter than last time, if some options depend on the situation.
  bag.left = bag.left.filter((i) => i < options.length);
  if (bag.left.length === 0) {
    bag.left = options.map((_, i) => i).filter((i) => options.length === 1 || i !== bag.last);
  }
  const [index] = bag.left.splice(Math.floor(Math.random() * bag.left.length), 1);
  bag.last = index;
  keepSoon();
  return garage(options[index]);
}

/**
 * The garage is spoken of in the house's lines, with its own words for the house's parts: the place itself, its front room
 * (the shop), and the roof that has no attic under it. Its own lines are written as they are and come through unchanged.
 */
const GARAGE_WORDS: [RegExp, string][] = [
  [/\b[Tt]he Lane house\b/g, "Lane's Garage"],
  [/\bin the attic\b/g, "on the roof"],
  [/\bIn the attic\b/g, "On the roof"],
  [/\battic\b/g, "roof"],
  // Said of somebody living there, which "keeps garage" isn't.
  [/\bkeeps house\b/g, "lives"],
  [/\bhouse\b/g, "garage"],
  [/\bHouse\b/g, "Garage"],
  [/\bhallway\b/g, "shop"],
  [/\bHallway\b/g, "Shop"],
  [/\bthe passage\b/g, "the corridor"],
  // The flat's rooms open off the back corridor: there's no hall, and the shop is the front room.
  [/\bhall\b/g, "corridor"],
  // On the highway, not a lane.
  [/\bacross the lane\b/g, "across the road"],
  [/\bporch light\b/g, "light over the door"],
  [/\bporch\b/g, "step"],
];
/** A line written for the house, in the garage's words: for what's said or filed without going through `vary`. */
export function garage<T>(option: T): T {
  if (!isStation || typeof option !== "string") return option;
  return GARAGE_WORDS.reduce((text, [word, said]) => text.replace(word, said), option as string) as T;
}

/** A unit in the motel goes by its number ("room 3"), and isn't "the room 3": anywhere else, "the" before its name. */
export const the = (name: string) => (/^room \d+$/.test(name) ? name : `the ${name}`);
/** The same at the start of a sentence. */
export const The = (name: string) => (/^room \d+$/.test(name) ? `R${name.slice(1)}` : `The ${name}`);
