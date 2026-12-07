import { isFromCase } from "./caseNumber";
import { forget, recall, remember } from "./storage";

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
  if (isFromCase) return options[Math.floor(Math.random() * options.length)];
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
  return options[index];
}

/** A unit in the motel goes by its number ("room 3"), and isn't "the room 3": anywhere else, "the" before its name. */
export const the = (name: string) => (/^room \d+$/.test(name) ? name : `the ${name}`);
/** The same at the start of a sentence. */
export const The = (name: string) => (/^room \d+$/.test(name) ? `R${name.slice(1)}` : `The ${name}`);
