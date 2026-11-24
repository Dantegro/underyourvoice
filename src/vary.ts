const STORED = "wordings";
/** Kept between visits, so that a new one doesn't start on the same lines. */
const bags = new Map<string, { left: number[]; last: number }>(JSON.parse(localStorage.getItem(STORED) ?? "[]"));

/**
 * One of several ways to say something. Goes through all of them before repeating any, and never says the same one twice
 * running. `key` names what's being said, since the wording itself may have names filled in.
 */
export function vary<T>(key: string, options: T[]) {
  const bag = bags.get(key) ?? { left: [], last: -1 };
  bags.set(key, bag);
  // The list can be shorter than last time, if some options depend on the situation.
  bag.left = bag.left.filter((i) => i < options.length);
  if (bag.left.length === 0) {
    bag.left = options.map((_, i) => i).filter((i) => options.length === 1 || i !== bag.last);
  }
  const [index] = bag.left.splice(Math.floor(Math.random() * bag.left.length), 1);
  bag.last = index;
  localStorage.setItem(STORED, JSON.stringify([...bags]));
  return options[index];
}
