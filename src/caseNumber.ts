import { hasChildOf, isDue } from "./occupants";
import { forget, read, recall } from "./storage";

const real = Math.random;
const LOWEST = 10000;
const HIGHEST = 99999;
/** The part of it that says whether there's a child. */
const OCCUPANTS = 8;
/**
 * For a visit left in the middle (`kept.ts`, here so that the case can be had before the rest loads): raised when what's kept,
 * or the house a case number makes, changes. A visit kept by an older game is let go.
 */
export const KEPT_VERSION = 22;

/** What a dev address can ask for besides the case and the site, each of which makes another house. */
export const DEV_ASKS = ["weather", "rooms", "haunting"];

/** What the address asks for besides the case, which makes another house. */
export const asked = () => {
  const params = new URLSearchParams(location.search);
  // The site only when asked for, so that visits kept before there was a choice still match.
  const place = params.has("site") ? `&site=${params.get("site")}` : "";
  return DEV_ASKS.map((name) => `${name}=${params.get(name) ?? ""}`).join("&") + place;
};

/**
 * What a house is built from besides the case and the statement (`kept.ts`): whether there's anything on record (the welfare
 * check), how much up to two (the county desk, `relief.ts`), and how the last visit ended (the dropped flashlight). `cases` is
 * the record (`endings.ts`, which can't be asked from here), counted as it counts.
 */
export function progress() {
  const cases = recall<{ ending?: string }[]>("cases", []).filter((v) => (ENDING_NAMES as readonly unknown[]).includes(v?.ending));
  return `${cases.length > 0}|${cases[cases.length - 1]?.ending ?? ""}|${Math.min(cases.length, 2)}`;
}

/** The case of the visit left in the middle, if this game can take it up. */
export function keptCase(): number | null {
  const kept = recall<{ version?: number; case?: number; asked?: string; progress?: string }>("visit", {});
  // Kept by an older game, or before a visit played together changed the record: the house may not be the same one any more.
  // Let go, or it would be the case number every load and never taken up.
  if ((kept.version !== undefined && kept.version !== KEPT_VERSION) || (kept.progress !== undefined && kept.progress !== progress())) forget("visit");
  const { case: left } = kept;
  const isCase = left !== undefined && Number.isInteger(left) && left >= LOWEST && left <= HIGHEST;
  return kept.version === KEPT_VERSION && kept.asked === asked() && isCase ? left : null;
}

/** The places a case can be in (`site.ts`, notes/maps.md). */
export type Site = "house" | "motel" | "station";
export const SITES: Site[] = ["house", "motel", "station"];
/** The part of the case number that picks the place: a third each the motel, the garage and the house. */
const PLACE = 5113;
const MOTELS = 1 / 3;
const STATIONS = 2 / 3;
/** How many visits are to the house before a call may be to the motel. */
const FIRST_HOUSES = 2;
/** How a visit can end (`endings.ts`, which goes by this list): here so that the visits on record can be counted below. */
export const ENDING_NAMES = ["rest", "brought", "sent", "closed", "open", "wrong", "signed", "left", "followed", "taken"] as const;

export const placeOf = (number: number): Site => {
  const roll = rollOf(seedOf(PLACE, number))();
  return roll < MOTELS ? "motel" : roll < STATIONS ? "station" : "house";
};

/** Places where it's been laid to rest with nobody left behind (`endings.ts`). */
export const BEATEN = "beaten";
/** The place asked for on the title (`menu.ts`), if any. */
export const CHOSEN = "place";

/** Which places can be asked for: the ones beaten, and every one on the dev server. */
export const unlocked = (): Site[] => (import.meta.env.DEV ? SITES : SITES.filter((s) => recall<string[]>(BEATEN, []).includes(s)));

/** The place asked for, if it may still be. */
export function chosenPlace(): Site | null {
  const chosen = read(CHOSEN) as Site | null;
  return chosen && unlocked().includes(chosen) ? chosen : null;
}

/** The number this visit's house, ghost and past are made up from: the same number makes the same ones. `?case=` asks for one. */
export const caseNumber = (() => {
  const asked = Number(new URLSearchParams(location.search).get("case"));
  if (Number.isInteger(asked) && asked >= LOWEST && asked <= HIGHEST) return asked;
  // A visit left in the middle (`kept.ts`) is taken up in its own house.
  const left = keptCase();
  if (left !== null) return left;
  const any = () => LOWEST + Math.floor(real() * (HIGHEST - LOWEST + 1));
  // The first two calls are to the house (2026-12-09): the motel puts a sheet of rooms to call in on top of the log, and half of
  // all first visits met both at once. `cases` is the record (`endings.ts`, which can't be asked from here), counted as it counts.
  const visits = recall<{ ending?: string }[]>("cases", []).filter((v) => (ENDING_NAMES as readonly unknown[]).includes(v?.ending));
  const place = chosenPlace() ?? (visits.length < FIRST_HOUSES ? "house" : null);
  let number = any();
  while (!isDue(childIn(number)) || (place && placeOf(number) !== place)) number = any();
  return number;
})();

/**
 * This week's call: the same case number for everybody, from Monday to Monday by the world's
 * clock, so a house and whoever's in it can be talked about. Offered from a third visit, after the first two to the house.
 */
const WEEK = 7 * 24 * 3600 * 1000;
const FIRST_WEEK = Date.UTC(2026, 0, 5);
export function weeklyCase(at = Date.now()) {
  const week = Math.floor((at - FIRST_WEEK) / WEEK);
  return LOWEST + Math.floor(rollOf((week * 2654435761) >>> 0)() * (HIGHEST - LOWEST + 1));
}
export const isWeekly = caseNumber === weeklyCase();

/** There's somebody alive in the house this visit, hiding. Never announced. */
export const hasChild = childIn(caseNumber);

function childIn(number: number) {
  return hasChildOf(rollOf(seedOf(OCCUPANTS, number))());
}

/** What's random just now comes from the case number, so nothing kept in the browser may decide it. */
export let isFromCase = false;

/**
 * Until `rollFreely`, everything random comes from the case number. `part` starts over with something else of it, so that a part
 * that takes more or fewer rolls doesn't change the ones after it.
 */
export function rollFromCase(part: number) {
  isFromCase = true;
  Math.random = rollOf(seedOf(part));
}

export function seedOf(part: number, number = caseNumber) {
  return (number * 7919 + part * 104729) >>> 0;
}

export function rollOf(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `?play=N` in dev: play's chance comes from N as well, so the scripts can have a run again from the seed they print. As far
 * as play doesn't hang on timing: simulated with nothing drawn (pacing) it's the same each time, drawn frames between aren't.
 */
const playSeed = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("play")) || null : null;
let played = playSeed === null ? real : rollOf(playSeed >>> 0);

/** Going in starts the seeded stream over: how long the title ran, and what it rolled meanwhile, mustn't count. */
export function startPlay() {
  if (playSeed === null) return;
  played = rollOf(playSeed >>> 0);
  if (!isFromCase) Math.random = played;
}

/** In play it's all chance. One stream for the whole visit, carried on after each texture painted from the case. */
export function rollFreely() {
  isFromCase = false;
  Math.random = played;
}
