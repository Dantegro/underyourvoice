import { isFirstVisit, record } from "./endings";
import { recall, remember } from "./storage";

/**
 * The world being ordinary at the worst moment, played straight (2026-12-01): dispatch asking after a stapler mid-search, the
 * ghost going to answer the telephone, a toilet flushing in the dead quiet, a door that won't slam, a wrong number. Never a wink:
 * nothing in the game knows it's funny. Each is rare, so that it's told about and not believed: never on the first visit (but
 * the door), then only once in so many visits, and at most once a visit. Whether this visit may is rolled the first time it's
 * asked, during play, never while the house is built, which takes its randomness from the case number.
 */
export type Gag = "stapler" | "phone call" | "flush" | "sticks" | "wrong number" | "rehearse" | "knock" | "piano" | "sigh" | "flop" | "paperwork" | "saga";

/**
 * However many are allowed, no more than this many happen in a visit (2026-12-01), and often none. Past that the house would be
 * a comedy: one is a story they tell, three is the game being silly. The officer's tired notes aren't counted: they're their
 * character, not something that happens.
 */
const MOST = 2;

/** From which visit (the first is 1), how many visits apart at least, and the chance for a visit that's allowed it. */
const RULES: Record<Gag, { from: number; apart: number; chance: number }> = {
  stapler: { from: 2, apart: 3, chance: 0.8 },
  "phone call": { from: 2, apart: 3, chance: 0.7 },
  flush: { from: 2, apart: 2, chance: 0.5 },
  sticks: { from: 1, apart: 2, chance: 0.4 },
  "wrong number": { from: 2, apart: 3, chance: 0.5 },
  rehearse: { from: 2, apart: 3, chance: 0.5 },
  knock: { from: 2, apart: 3, chance: 0.5 },
  piano: { from: 2, apart: 2, chance: 0.5 },
  sigh: { from: 2, apart: 2, chance: 0.6 },
  flop: { from: 1, apart: 2, chance: 0.4 },
  paperwork: { from: 2, apart: 2, chance: 0.5 },
  saga: { from: 2, apart: 3, chance: 0.4 },
};

const KEPT = "gags";
const kept = recall<{ visit?: number; last?: Partial<Record<Gag, number>> }>(KEPT, {});
const last = kept.last ?? {};
let visit = 0;

/**
 * Counted the first time a gag is asked about, which is during play, so a page that's only loaded (the title, a Leave) isn't a
 * visit. The first visit is the one with nothing on record, whatever was counted before; one already on record counts too.
 */
function thisVisit() {
  if (visit) return visit;
  visit = isFirstVisit ? 1 : Math.max(kept.visit ?? 0, record().length) + 1;
  remember(KEPT, { visit, last });
  return visit;
}

/** `?gags` on the dev server: every one allowed, once each, and any number. */
const always = import.meta.env.DEV && new URLSearchParams(location.search).has("gags");
const rolled = new Map<Gag, boolean>();
let happenedHere = 0;

/** It may happen this visit, hasn't yet, and the visit hasn't had its share. */
export function may(gag: Gag) {
  if (happenedHere >= MOST && !always) return false;
  if (!rolled.has(gag)) {
    const { from, apart, chance } = RULES[gag];
    const visit = thisVisit();
    rolled.set(gag, always || (visit >= from && visit - (last[gag] ?? -Infinity) >= apart && Math.random() < chance));
  }
  return rolled.get(gag)!;
}

/** It happened: not again this visit, nor for a while. */
export function happened(gag: Gag) {
  rolled.set(gag, false);
  happenedHere++;
  last[gag] = thisVisit();
  remember(KEPT, { visit, last });
}

/** A visit left in the middle (`kept.ts`) is the same visit taken up again: not counted twice, and its share already had. */
export function keepGags() {
  return { visit: thisVisit(), happenedHere, rolled: [...rolled] };
}
export function restoreGags(was: ReturnType<typeof keepGags>) {
  if (!Number.isInteger(was.visit) || was.visit < 1) return;
  visit = was.visit;
  happenedHere = was.happenedHere ?? 0;
  rolled.clear();
  for (const [gag, may] of was.rolled ?? []) if (gag in RULES) rolled.set(gag, may);
  remember(KEPT, { visit, last });
}
