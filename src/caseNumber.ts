import { hasChildOf, isDue } from "./occupants";

const real = Math.random;
const LOWEST = 10000;
const HIGHEST = 99999;
/** The part of it that says whether there's a child. */
const OCCUPANTS = 8;

/** The number this visit's house, ghost and past are made up from: the same number makes the same ones. `?case=` asks for one. */
export const caseNumber = (() => {
  const asked = Number(new URLSearchParams(location.search).get("case"));
  if (Number.isInteger(asked) && asked >= LOWEST && asked <= HIGHEST) return asked;
  const any = () => LOWEST + Math.floor(real() * (HIGHEST - LOWEST + 1));
  let number = any();
  while (!isDue(childIn(number))) number = any();
  return number;
})();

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
