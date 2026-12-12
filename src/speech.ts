/**
 * Talking, worked out a sample at a time: breath and a throat, through a mouth that moves from one sound of a word to the next.
 * It really says the words, as well as anybody could who's hardly breathing them. No recordings, so it can say anything.
 */

import { lookUp } from "./lexicon";

type Sample = Float32Array<ArrayBuffer>;

/** Samples a second. There's nothing in a voice this quiet above half of it. */
export const SPOKEN_RATE = 24000;

/** Whose it is, and how they're saying it. */
export interface Throat {
  /** How short the mouth is: 1 is a grown man's. */
  size: number;
  /** Of the voice, in hertz. */
  pitch: number;
  /** 0 is all whisper, 1 is all voice. */
  voiced: number;
  /** 0..1, how unevenly it comes out: the pace, the pitch, and stopping for breath. Nothing living is at 0. */
  uneven: number;
  /** 0..1, how much the voice catches. */
  rough?: number;
  /** Times as slow as anyone would say it. Left out, it takes however long it's given. */
  slow?: number;
  /** 0..1, how often they stop on an "uh" where there's a comma, if they're uneven at all. */
  fillers?: number;
  /**
   * 0..1, how worn out they are: the voice sinks and goes to creak at the ends, the last words drag, there's a smack of dry lips
   * before they start and a sigh after. Hours into a night shift. Only for somebody alive (`uneven` above 0).
   */
  tired?: number;
  /** For a copy of somebody's voice: what comes out wrong, and how much, 0..1. */
  slips?: Slips;
}

/**
 * How a copy of a voice gives itself away: the weight on the wrong word or no lift to a question (`tune`), ends of words
 * drawn out or bitten off (`ends`), too steady and stopping where nobody would (`pace`), set a little high or low and
 * sinking (`pitch`), vowels not quite theirs (`vowels`), and the breath in the wrong place or none (`breath`).
 */
export type Slip = "tune" | "ends" | "pace" | "pitch" | "vowels" | "breath";
export type Slips = Partial<Record<Slip, number>>;
const SLIPS: Slip[] = ["tune", "ends", "pace", "pitch", "vowels", "breath"];

/** What's wrong with one copy, `tell` 0..1 being how much there is to catch: one way always, more the bigger it is. */
export function slipsFor(tell: number): Slips {
  const ways = [...SLIPS];
  for (let i = ways.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ways[i], ways[j]] = [ways[j], ways[i]];
  }
  const count = 1 + (Math.random() < tell ? 1 : 0) + (Math.random() < 0.4 * tell ? 1 : 0);
  return Object.fromEntries(ways.slice(0, count).map((way) => [way, Math.min(1, tell * rand(0.7, 1.25))]));
}

/** A sound: where the mouth rings, how much voice, breath and hiss there is in it, where the hiss is and how wide, and how long it lasts. */
interface Phone {
  f: [number, number, number];
  voice: number;
  breath: number;
  hiss: number;
  at: number;
  wide: number;
  ms: number;
}
const vowel = (f1: number, f2: number, f3: number, ms = 115): Phone => ({ f: [f1, f2, f3], voice: 1, breath: 0.1, hiss: 0, at: 4000, wide: 2000, ms });
const hum = (f1: number, f2: number, f3: number, ms: number, voice = 0.5): Phone => ({ ...vowel(f1, f2, f3, ms), voice });
const hiss = (at: number, wide: number, strength: number, ms: number, voice = 0): Phone => ({ f: [320, 1500, 2600], voice, breath: 0.05, hiss: strength, at, wide, ms });

const PHONES: Record<string, Phone> = {
  aa: vowel(730, 1090, 2440, 130), ae: vowel(660, 1720, 2410, 130), ah: vowel(640, 1190, 2390, 95), ao: vowel(570, 840, 2410, 130), ax: vowel(500, 1450, 2450, 58),
  eh: vowel(530, 1840, 2480, 105), er: vowel(490, 1350, 1690, 125), ih: vowel(390, 1990, 2550, 85), iy: vowel(280, 2250, 2950, 120), uh: vowel(440, 1020, 2240, 90), uw: vowel(310, 900, 2240, 125),
  l: hum(360, 1250, 2700, 62, 0.7), r: hum(320, 1120, 1450, 62, 0.7), w: hum(300, 650, 2150, 58, 0.7), y: hum(270, 2150, 3000, 52, 0.7),
  m: hum(260, 1050, 2200, 72), n: hum(260, 1600, 2500, 66), ng: hum(260, 1950, 2600, 76),
  // An s is as strong as anything in a voice, but up where nothing else is: at the vowels' loudness it was a hiss with words round it.
  s: hiss(5000, 1900, 0.19, 92), z: hiss(4800, 1900, 0.12, 70, 0.35), sh: hiss(2900, 1500, 0.22, 100), zh: hiss(2800, 1500, 0.13, 75, 0.35),
  f: hiss(4200, 4200, 0.12, 84), v: hiss(3800, 4200, 0.07, 56, 0.45), th: hiss(4600, 4200, 0.1, 80), dh: hiss(4000, 4200, 0.05, 44, 0.5),
  hh: { f: [500, 1450, 2450], voice: 0, breath: 0.75, hiss: 0, at: 3000, wide: 2000, ms: 60 },
};
const DARK_L = hum(450, 850, 2600, 80, 0.75);
/** Stopped, and let go: where the burst of it rings, how hard, whether there's voice behind it, and where the mouth is meanwhile. */
const STOPS: Record<string, [number, number, number, boolean, number]> = {
  p: [1000, 1400, 0.2, false, 950], b: [900, 1200, 0.16, true, 950], t: [3900, 2200, 0.3, false, 1750], d: [3500, 2000, 0.2, true, 1750], k: [2000, 1200, 0.3, false, 2050], g: [1800, 1100, 0.2, true, 2050],
};
/** Two sounds run together. */
const GLIDES: Record<string, string[]> = { ey: ["eh", "iy"], ay: ["aa", "iy"], ow: ["ao", "uw"], aw: ["aa", "uw"], oy: ["ao", "iy"], ch: ["t", "sh"], j: ["d", "zh"] };

/** As they're spelled, the longest first, for words that aren't in the lexicon. */
const SPELLED: [RegExp, string][] = (
  [
    ["tion", "sh.ax.n"], ["ought", "ao.t"], ["ough", "ao"], ["augh", "ao"], ["eigh", "ey"], ["igh", "ay"], ["tch", "ch"], ["dge", "j"], ["ing$", "ih.ng"], ["ed$", "d"], ["le$", "ax.l"],
    ["sh", "sh"], ["ch", "ch"], ["th", "th"], ["ph", "f"], ["wh", "w"], ["ck", "k"], ["ng", "ng"], ["nk", "ng.k"], ["qu", "k.w"], ["kn", "n"], ["wr", "r"], ["ss", "s"], ["ll", "l"], ["tt", "t"], ["pp", "p"], ["ff", "f"], ["nn", "n"], ["mm", "m"], ["rr", "r"], ["dd", "d"], ["bb", "b"], ["gg", "g"],
    ["ee", "iy"], ["ea", "iy"], ["oo", "uw"], ["ou", "aw"], ["ow", "ow"], ["oa", "ow"], ["ai", "ey"], ["ay", "ey"], ["oi", "oy"], ["oy", "oy"], ["au", "ao"], ["aw", "ao"], ["ew", "y.uw"], ["ie", "iy"], ["er", "er"], ["ir", "er"], ["ur", "er"], ["ar", "aa.r"], ["or", "ao.r"],
    ["a(?=[^aeiouy]e$)", "ey"], ["i(?=[^aeiouy]e$)", "ay"], ["o(?=[^aeiouy]e$)", "ow"], ["u(?=[^aeiouy]e$)", "uw"], ["e$", ""], ["y$", "iy"], ["^y", "y"], ["c(?=[eiy])", "s"], ["g(?=[ei])", "j"], ["x", "k.s"],
    ["a", "ae"], ["e", "eh"], ["i", "ih"], ["o", "aa"], ["u", "ah"], ["y", "ih"], ["c", "k"], ["q", "k"], ["h", "hh"], ["j", "j"],
  ] as [string, string][]
).map(([letters, said]) => [new RegExp(letters.startsWith("^") ? letters : `^(?:${letters})`), said]);

const VOWELS = new Set(["aa", "ae", "ah", "ao", "ax", "eh", "er", "ih", "iy", "uh", "uw", "ey", "ay", "ow", "aw", "oy"]);
const VOICELESS = new Set(["p", "t", "k", "f", "th", "s", "sh", "ch"]);
const SIBILANT = new Set(["s", "z", "sh", "zh", "ch", "j"]);
const plain = (sound: string) => sound.replace("1", "");

/** What an ending adds, by what it's put on. */
const ENDINGS: [string, (base: string[]) => string[]][] = [
  ["'s", (b) => (SIBILANT.has(plain(b[b.length - 1])) ? ["ih", "z"] : VOICELESS.has(plain(b[b.length - 1])) ? ["s"] : ["z"])],
  ["s", (b) => (SIBILANT.has(plain(b[b.length - 1])) ? ["ih", "z"] : VOICELESS.has(plain(b[b.length - 1])) ? ["s"] : ["z"])],
  ["ed", (b) => (["t", "d"].includes(plain(b[b.length - 1])) ? ["ih", "d"] : VOICELESS.has(plain(b[b.length - 1])) ? ["t"] : ["d"])],
  ["ing", () => ["ih", "ng"]],
  ["er", () => ["er"]],
  ["est", () => ["ax", "s", "t"]],
  ["ly", () => ["l", "iy"]],
];

/** A known word with an ending on it: walked, doors, nearer. */
function withEnding(word: string) {
  for (const [ending, adds] of ENDINGS) {
    if (!word.endsWith(ending) || word.length < ending.length + 2) continue;
    const stem = word.slice(0, -ending.length);
    const stems = [stem, `${stem}e`, stem.at(-1) === stem.at(-2) ? stem.slice(0, -1) : "", stem.endsWith("i") ? `${stem.slice(0, -1)}y` : "", ending === "s" && stem.endsWith("e") ? stem.slice(0, -1) : ""];
    for (const s of stems) {
      const base = s && lookUp(s);
      if (base) return [...base, ...adds([...base])];
    }
  }
  return undefined;
}

/** By the spelling, with the weight on its first full vowel. */
function spelled(word: string) {
  const out: string[] = [];
  const all = word.replace(/[^a-z]/g, "");
  for (let left = all; left; ) {
    const rule = SPELLED.find(([letters]) => (letters.source.startsWith("^y") ? left === all : true) && letters.test(left));
    const taken = rule ? rule[0].exec(left)![0] : left[0];
    const said = rule ? rule[1] : left[0];
    if (said) out.push(...said.split("."));
    left = left.slice(taken.length);
  }
  const first = out.findIndex((s) => VOWELS.has(s) && s !== "ax");
  if (first >= 0) out[first] += "1";
  return out;
}

/** One sound of a word, whether the weight's on it, and whether it's only the tail of a vowel that glides. */
interface Sound {
  name: string;
  isStressed: boolean;
  isTail: boolean;
}

/** Every word said so far by its spelling because the lexicon hasn't got it: those come out wrong, and the checks look here. */
export const spelledOut = new Set<string>();

function soundsOf(word: string): Sound[] {
  const said = lookUp(word) ?? withEnding(word) ?? (spelledOut.add(word), spelled(word));
  return said
    .flatMap((s) => {
      const name = plain(s);
      const isStressed = s !== name;
      const glide = GLIDES[name];
      if (!glide) return [{ name, isStressed, isTail: false }];
      // A vowel that glides is its start and a short tail. Stops run together aren't.
      const isVowel = VOWELS.has(name);
      return glide.map((g, i) => ({ name: g, isStressed: isStressed && i === 0, isTail: isVowel && i > 0 }));
    })
    .filter((s) => s.name in PHONES || s.name in STOPS);
}

const UNITS = ["oh", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** As it's read out. Long ones are, a figure at a time. */
function numberSaid(figures: string) {
  const n = Number(figures);
  if (figures.length > 2 || (figures.length > 1 && n < 10)) return [...figures].map((f) => UNITS[Number(f)]).join(" ");
  return n < 20 ? UNITS[n] : `${TENS[Math.floor(n / 10)]} ${n % 10 ? UNITS[n % 10] : ""}`.trim();
}

function figuresSaid(line: string) {
  const times = line.replace(/(\d+):(\d\d)/g, (_, hour, minute) => `${numberSaid(hour)} ${minute === "00" ? "o'clock" : numberSaid(minute)}`);
  return times.replace(/\d+/g, numberSaid);
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
/** Seconds to a step of the mouth's, and how many steps it takes to get somewhere. */
const STEP = 0.005;
const MOVES = 3.6;
const GLIDE = 8;
const OPENS = 1.8;
/** The share of each beat of the voice that it's open for, and how much there is of what's made at the teeth. */
const OPEN = 0.6;
const HISSES = 0.4;
const REST: Phone = { f: [500, 1450, 2450], voice: 0, breath: 0, hiss: 0, at: 4000, wide: 2000, ms: 0 };

interface Moment extends Phone {
  seconds: number;
  /** Of the voice, against its usual. */
  pitch: number;
  /** How hard it's said, about 1 where the weight falls. */
  loud: number;
  /** How much goes through the nose, and whether the mouth's shut so that all of it does (a hum), and where that leaves a hole. */
  nasal: number;
  murmur: number;
  zero: number;
  /** 0..1, the voice dropping into a creak, as it does at the end of a sentence. */
  creak: number;
}

/** Where a shut mouth takes out a band of a hum: further back is higher. */
const HUMMED: Record<string, number> = { m: 1100, n: 1700, ng: 2700 };
const VOICED_STOPPED = new Set(["b", "d", "g", "v", "z", "dh", "zh"]);
const ASKING = new Set(["what", "where", "when", "why", "who", "how", "which", "whose"]);
/** Where an unstressed vowel goes, the mouth at rest. */
const SCHWA = [500, 1500, 2500] as const;

/** Where the tongue or the lips make each hiss, on the scale of a stop's locus: the mouth either side of it bends toward there. */
const HISS_AT: Record<string, number> = { s: 1750, z: 1750, sh: 2100, zh: 2100, f: 1100, v: 1100, th: 1450, dh: 1450 };

/** The shape of the mouth for a sound, as what's beside it sees it. A hiss or an h has none of its own. */
function shapeOf(name?: string): readonly [number, number, number] | null {
  if (!name || name === "hh" || name in HISS_AT) return null;
  const stop = STOPS[name];
  if (stop) return [300, stop[4], 2500];
  return PHONES[name]?.f ?? null;
}

/**
 * The mouth doesn't stop to hiss. An h is the vowel after it, breathed; the others are made at their own place while the
 * tongue is already on its way from the sound before to the one after, more toward that one. Held at one shape for all of
 * them, the second formant leapt to it and back in every s and h, a wobble like a machine's.
 */
function hissShape(name: string, before?: string, after?: string): [number, number, number] {
  const [from, to] = [shapeOf(before), shapeOf(after)];
  if (name === "hh") return [...(to ?? from ?? REST.f)];
  const side = from && to ? from.map((f, k) => 0.35 * f + 0.65 * to[k]) : (to ?? from ?? REST.f);
  // Narrowed to hiss, the first formant is low; with the lips rounded for sh, the third comes down a little.
  return [280 + 0.3 * (side[0] - 280), 0.5 * HISS_AT[name] + 0.5 * side[1], side[2] * (name === "sh" || name === "zh" ? 0.92 : 1)];
}

/** A word as it's written in the line, how it's said, and what comes after it. */
interface Word {
  text: string;
  sounds: Sound[];
  /** Whether it carries anything: the little words don't. */
  isFull: boolean;
  /** What stops it: "." "?" "," or nothing. */
  ends: string;
}

function wordsOf(line: string): Word[] {
  const tokens = figuresSaid(line).toLowerCase().replace(/[’]/g, "'").replace(/—/g, ", ").replace(/([a-z])-([a-z])/g, "$1 $2").split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    const text = token.replace(/^[^a-z']+|[^a-z']+$/g, "").replace(/^'+|'+$/g, "");
    const sounds = text ? soundsOf(text) : [];
    const ends = /\?["')]*$/.test(token) ? "?" : /[.!…]["')]*$/.test(token) ? "." : /[,;:]["')]*$/.test(token) ? "," : "";
    return { text, sounds, isFull: sounds.some((s) => s.isStressed), ends };
  });
}

/** Whether anything about it is a copy's. */
const slipped = (slips: Slips) => Object.values(slips).some((v) => v);

/** What the mouth does, one thing after another. */
function plan(line: string, { uneven, fillers = 0, tired: worn = 0, slips = {} }: Throat): Moment[] {
  const out: Moment[] = [];
  const words = wordsOf(line).filter((w) => w.sounds.length || w.ends);
  const { tune = 0, ends: endSlip = 0, pace: paceSlip = 0, pitch: pitchSlip = 0, vowels = 0, breath = 0 } = slips;
  // A copy sits a semitone or two off theirs, and sinks as it goes.
  const offKey = pitchSlip ? 2 ** (((Math.random() < 0.5 ? -1 : 1) * rand(0.8, 2.2) * pitchSlip) / 12) : 1;
  const bites = Math.random() < 0.5;
  const breathesAfter = Math.random() < breath;
  let creak = 0;
  let spoken = 0;
  const push = (phone: Phone, seconds: number, pitch: number, loud = 1, nasal = 0, murmur = 0, zero = 1000) =>
    out.push({ ...phone, seconds, pitch: pitch * offKey * (1 - 0.07 * pitchSlip * (spoken / Math.max(1, words.length))), loud, nasal, murmur, zero, creak });
  // Nothing living says it evenly: the tune of it is only theirs.
  const lively = Math.min(1, uneven * 2);
  // How much of a tune there is. Anyone alive has most of one, however calm: scaled by evenness alone, calm dispatch spanned
  // under four semitones, where people talking span seven to ten. Only what's even (the ghost as itself) is flat.
  // What's even (the ghost as itself, or as somebody) doesn't drone: it recites. The same lift on every word that carries
  // anything, every phrase begun at the same height and none of them sinking, like words learnt by heart from somebody who meant
  // them. A monotone sounded like a machine; this sounds like a person who isn't there.
  const recited = uneven === 0;
  const tuneful = recited ? 0.55 : Math.min(1.2, 0.6 + 0.8 * uneven) * (1 - 0.2 * worn);
  // Nothing even is worn out: tiredness is the living's.
  const tired = uneven > 0 ? worn : 0;
  // Dry lips coming apart before the first word: the smallest sound there is, and the most human. A copy never has it.
  if (uneven > 0.2 && !slipped(slips) && Math.random() < 0.2 + 0.45 * tired) {
    push(REST, rand(0.02, 0.06), 1);
    push({ ...REST, f: [400, 1300, 2400], hiss: 0.12, at: 1700, wide: 1600, breath: 0.02 }, 0.006, 1, 0.5);
    push(REST, rand(0.05, 0.12), 1);
    if (Math.random() < 0.4) push({ ...REST, f: [400, 1300, 2400], hiss: 0.07, at: 2200, wide: 1800 }, 0.005, 1, 0.4);
  }
  // Somebody alive takes a breath before they start. A copy may forget to.
  if (uneven > 0.2 && !breathesAfter && Math.random() >= breath) {
    // Faint: any louder and it's heard as a word.
    push({ ...REST, f: [620, 1650, 2700], breath: 0.1 }, 0.16, 1, 0.8);
    push(REST, 0.05, 1);
  }
  // A phrase at a time: where it starts, falls, carries its weight, and ends.
  let sentenceStart = 0;
  let phraseInSentence = 0;
  for (let a = 0; a < words.length; ) {
    let b = a;
    while (b < words.length - 1 && !words[b].ends) b++;
    const ends = words[b].ends || ".";
    // A copy may not lift a question, or leans on the first thing that carries weight rather than the last.
    const isAsking = ends === "?" && !ASKING.has(words[sentenceStart]?.text ?? "") && Math.random() >= tune;
    let nuclear = -1;
    if (Math.random() < tune) for (let i = a; i <= b && nuclear < 0; i++) if (words[i].isFull) nuclear = i;
    for (let i = b; i >= a && nuclear < 0; i--) if (words[i].isFull) nuclear = i;
    // Each phrase pitched a little afresh, and falling further than it did.
    const top = recited ? 1.06 : 1.08 - 0.04 * phraseInSentence - 0.03 * tired + rand(-0.04, 0.04) * tuneful;
    const bottom = top - 0.18;
    for (let i = a; i <= b; i++) {
      const word = words[i];
      const { sounds } = word;
      spoken = i;
      const through = (i - a) / Math.max(1, b - a);
      const isNuclear = i === nuclear;
      const isAfter = nuclear >= 0 && i > nuclear;
      const base = top + (bottom - top) * through - (isAfter ? 0.05 : 0);
      // The last word that carries anything carries the most; the others now and then. A copy leans on little words too.
      const misplaced = !word.isFull && Math.random() < 0.4 * tune ? 0.09 : 0;
      const accent = recited
        ? word.isFull ? (isNuclear && !isAsking ? 0.22 : 0.14) : 0
        : !word.isFull ? misplaced : isNuclear ? (isAsking ? 0.04 : 0.3 * rand(0.85, 1.15)) : Math.random() < 0.72 ? 0.16 * rand(0.7, 1.25) * (Math.random() < 0.2 ? 1.35 : 1) : 0;
      // A copy keeps too steady a pace, and stops where nobody would, before a word that matters.
      if (i > a && word.isFull && Math.random() < 0.3 * paceSlip) push({ ...(out[out.length - 1] ?? REST), voice: 0, breath: 0.01, hiss: 0 }, rand(0.14, 0.26), 1, 0.5);
      const pace = (1 + rand(-0.2, 0.3) * uneven * (1 - paceSlip)) * (word.isFull ? 1 : 0.74 + 0.2 * paceSlip) * (1 + 0.07 * tired);
      const stressAt = sounds.findIndex((s) => s.isStressed);
      const lastVowel = sounds.reduce((found, s, j) => (VOWELS.has(s.name) ? j : found), -1);
      const isFinal = i === b;
      // The little words are lighter, not lost: much quieter and they and the ends of words drop out on a radio.
      const loudness = word.isFull ? 0.95 : 0.86;
      // A man's voice often settles into a creak on the last syllable of a sentence.
      // Worn out, the voice goes down into it at the end of nearly everything, and further.
      const creaks = isFinal && ends === "." && Math.random() < 0.3 * lively + 0.45 * tired;
      const creakHow = 0.5 + 0.25 * tired;
      sounds.forEach(({ name, isStressed, isTail }, j) => {
        creak = creaks && j >= Math.max(0, lastVowel - 1) ? creakHow : 0;
        let p = base;
        if (accent && j === stressAt) p += accent;
        else if (accent && stressAt >= 0 && j > stressAt) p += accent * (isNuclear ? -0.2 : 0.4);
        if (isFinal && j >= Math.max(0, lastVowel - 1)) {
          if (isAsking) p = base + 0.35 * ((j - lastVowel + 2) / (sounds.length - lastVowel + 1));
          else if (ends === ",") p = base + 0.06;
          else if (!(isNuclear && j === stressAt)) p = bottom - 0.06;
        }
        // The throat slackens on a voiced stop, and the voice comes in high after a breathy one.
        const micro = VOICED_STOPPED.has(name) ? 0.96 : j > 0 && VOICELESS.has(sounds[j - 1].name) && VOWELS.has(name) ? 1.04 : 1;
        const bends = (1 + (p - 1) * tuneful + rand(-0.025, 0.025) * uneven) * micro;
        const isVowel = VOWELS.has(name);
        const next = sounds[j + 1]?.name;
        let lasts = pace;
        let loud = loudness;
        const isWordEnd = j === sounds.length - 1 && !isVowel;
        if (isVowel) {
          // A copy's vowels don't glide as theirs do, and drawl where the weight is.
          lasts *= isTail ? 0.55 * (1 - 0.6 * vowels) : isStressed ? (isNuclear ? 1.32 : 1.18) * (1 + 0.25 * vowels) : 0.78;
          loud = isStressed ? (isNuclear ? 1.08 : 1) : loudness * 0.92;
          // Longer before a voiced sound, shorter before a breathed one.
          if (next && !VOWELS.has(next)) lasts *= VOICELESS.has(next) ? 0.88 : 1.12;
        } else if ((j > 0 && !VOWELS.has(sounds[j - 1].name)) || (next && !VOWELS.has(next))) lasts *= 0.86;
        // Every word is let go of a little slowly, and a phrase slows into its stop.
        if (j === sounds.length - 1) lasts *= 1.12;
        if (isFinal && j >= lastVowel) lasts *= 1.3 + 0.25 * tired;
        if (isFinal && ends !== "," && !isAsking && j > stressAt && isNuclear) loud *= 0.95;
        // A copy ends its words its own way, the same way all through: drawn out, or bitten off.
        if (isWordEnd && endSlip) lasts *= bites ? 1 - 0.45 * endSlip : 1 + 1.1 * endSlip;
        const stop = STOPS[name];
        if (!stop) {
          let phone = PHONES[name];
          // An l after a vowel and not before one is dark, the back of the tongue raised: "twelve", "call", "hold".
          if (name === "l" && j > 0 && VOWELS.has(sounds[j - 1].name) && !(next && VOWELS.has(next))) phone = DARK_L;
          // What isn't leant on goes slack, towards the middle of the mouth.
          if (isVowel && !isStressed && !isTail) phone = { ...phone, f: [0, 1, 2].map((k) => phone.f[k] + (SCHWA[k] - phone.f[k]) * 0.28) as [number, number, number] };
          // And where it is leant on, a copy's mouth is a little too open and too far back: not quite their vowels.
          if (isVowel && isStressed && vowels) phone = { ...phone, f: [phone.f[0] * (1 + 0.13 * vowels), phone.f[1] * (1 - 0.1 * vowels), phone.f[2]] };
          // Nobody says a vowel the same way twice; what's even says each one exactly as it did before.
          if (isVowel && lively) phone = { ...phone, f: phone.f.map((f) => f * (1 + rand(-0.035, 0.035) * lively)) as [number, number, number] };
          if (name === "hh" || name in HISS_AT) phone = { ...phone, f: hissShape(name, sounds[j - 1]?.name, next ?? words[i + 1]?.sounds[0]?.name) };
          const nasal = name in HUMMED ? 1 : isVowel && next && next in HUMMED ? 0.35 : 0;
          return push(phone, (phone.ms / 1000) * lasts, bends, loud, nasal, name in HUMMED ? 1 : 0, HUMMED[name] ?? 1000);
        }
        const [at, wide, strength, isVoiced, locus] = stop;
        const after = PHONES[next ?? ""] ?? REST;
        const toward: Phone = { ...after, f: [230, 0.6 * locus + 0.4 * after.f[1], after.f[2]] };
        const before = sounds[j - 1];
        // Between vowels with the weight before it, an American t or d is only a tap of the tongue: water, better, little.
        if ((name === "t" || name === "d") && before && (VOWELS.has(before.name) || before.name === "r") && next && VOWELS.has(next) && !sounds[j + 1].isStressed) {
          return push({ ...toward, f: [300, 0.5 * locus + 0.5 * after.f[1], after.f[2]], voice: 0.55, breath: 0.05, hiss: 0 }, 0.026, bends, loud * 0.8);
        }
        push({ ...toward, voice: isVoiced ? 0.12 : 0, breath: 0, hiss: 0 }, 0.048 * lasts, bends, loud);
        // Bitten off, a stop at the end of a word is shut and never let go.
        if (isWordEnd && bites && Math.random() < endSlip) return;
        // As anybody American says "that's not it": a t before another word's consonant is held in the throat and never let go.
        const onward = words[i + 1]?.sounds[0]?.name;
        if (name === "t" && isWordEnd && !isFinal && onward && !VOWELS.has(onward) && Math.random() < 0.7 * lively) return;
        push({ ...toward, voice: 0, breath: 0.12, hiss: strength, at, wide }, 0.013, bends, loud);
        // A breathed stop puffs longest before a vowel that's leant on.
        const puff = sounds[j + 1]?.isStressed ? 0.05 : next && VOWELS.has(next) ? 0.03 : 0.024;
        if (!isVoiced) push({ ...after, voice: 0, breath: 0.4, hiss: 0 }, puff * lasts, bends * 1.03, loud);
      });
      if (i === words.length - 1) {
        // Let go of, with the breath behind it, rather than cut off.
        const last = out[out.length - 1];
        if (last) push({ ...last, voice: 0, breath: 0.07, hiss: 0 }, 0.08, last.pitch * 0.97, last.loud * 0.7);
        // Tired, they let the rest of the breath go after it, not quite a sigh.
        if (!breathesAfter && tired && Math.random() < 0.55 * tired) {
          push(REST, rand(0.04, 0.12), 1);
          push({ ...REST, f: [480, 1250, 2400], breath: 0.12 }, rand(0.3, 0.45), 1, 0.7);
        }
        // A copy may draw its breath after, as if it had only just remembered how.
        if (breathesAfter) {
          push(REST, 0.12, 1);
          push({ ...REST, f: [620, 1650, 2700], breath: 0.16 }, 0.24, 1, 0.8);
        }
        break;
      }
      // Run together within a phrase, as people do.
      const pause = !word.ends ? 0.008 : word.ends === "," ? 0.17 : 0.3;
      const gap = pause * (1 + rand(-0.3, 0.6) * uneven);
      const last = out[out.length - 1] ?? { ...REST, seconds: 0, pitch: 1, loud: 1, nasal: 0, murmur: 0, zero: 1000 };
      if (word.ends === "," && Math.random() < fillers * lively) {
        // Uh, or um: low and level, held while they find the word.
        const held = (1 + (bottom - 1) * lively) * 0.97;
        push(REST, gap * 0.4, 1);
        if (Math.random() < 0.4) {
          push({ ...PHONES.ah, f: [560, 1400, 2450] }, rand(0.12, 0.2), held, 0.7, 0.35);
          push(PHONES.m, rand(0.14, 0.24), held * 0.98, 0.6, 1, 1, HUMMED.m);
        } else push({ ...PHONES.ah, f: [560, 1400, 2450] }, rand(0.18, 0.3) * (1 + 0.3 * tired), held, 0.7);
        push(REST, gap * 0.6, 1);
        continue;
      }
      // Somebody alive stops to breathe: the frightened at every stop, the worn out at most.
      if (pause > 0.25 && (uneven > 0.5 || Math.random() < 0.8 * tired)) {
        push(REST, gap * 0.35, 1);
        push({ ...REST, f: [620, 1650, 2700], breath: 0.34 }, 0.2, 1);
      }
      push({ ...last, voice: 0, breath: 0.02, hiss: 0 }, gap, 1, last.loud, 0, 0, last.zero);
    }
    if (ends === ",") phraseInSentence++;
    else {
      phraseInSentence = 0;
      sentenceStart = b + 1;
    }
    a = b + 1;
  }
  return out;
}

/** Rings at one frequency, and passes what's under it. */
class Resonator {
  a = 1;
  b = 0;
  c = 0;
  private y1 = 0;
  private y2 = 0;

  tune(frequency: number, width: number) {
    const keep = Math.exp((-Math.PI * width) / SPOKEN_RATE);
    this.c = -keep * keep;
    this.b = 2 * keep * Math.cos((2 * Math.PI * Math.min(frequency, SPOKEN_RATE * 0.46)) / SPOKEN_RATE);
    this.a = 1 - this.b - this.c;
  }

  next(x: number) {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Lets through what's above a frequency: what the teeth make has nothing of the throat's low end in it. */
class Above {
  private a0 = 1;
  private a1 = 0;
  private a2 = 0;
  private b1 = 0;
  private b2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  tune(frequency: number) {
    const w = (2 * Math.PI * Math.min(frequency, SPOKEN_RATE * 0.45)) / SPOKEN_RATE;
    const alpha = Math.sin(w) / (2 * 0.7071);
    const cos = Math.cos(w);
    const norm = 1 + alpha;
    [this.a0, this.a1, this.a2] = [(1 + cos) / 2 / norm, -(1 + cos) / norm, (1 + cos) / 2 / norm];
    [this.b1, this.b2] = [(-2 * cos) / norm, (1 - alpha) / norm];
  }

  next(x: number) {
    const y = this.a0 * x + this.a1 * this.x1 + this.a2 * this.x2 - this.b1 * this.y1 - this.b2 * this.y2;
    [this.x2, this.x1, this.y2, this.y1] = [this.x1, x, this.y1, y];
    return y;
  }
}

/** Takes out what a `Resonator` at the same frequency would ring at: what a shut mouth does to a hum. */
class Hole {
  private a = 1;
  private b = 0;
  private c = 0;
  private x1 = 0;
  private x2 = 0;
  private readonly ring = new Resonator();

  tune(frequency: number, width: number) {
    this.ring.tune(frequency, width);
    const { a, b, c } = this.ring;
    [this.a, this.b, this.c] = [1 / a, -b / a, -c / a];
  }

  next(x: number) {
    const y = this.a * x + this.b * this.x1 + this.c * this.x2;
    this.x2 = this.x1;
    this.x1 = x;
    return y;
  }
}

const TRACKS = ["f1", "f2", "f3", "voice", "breath", "hiss", "at", "wide", "pitch", "loud", "nasal", "murmur", "zero", "creak"] as const;

/** What a throat does, step by step. */
export interface Utterance {
  throat: Throat;
  steps: number;
  track: Record<(typeof TRACKS)[number], Float32Array>;
}

const PER_STEP = Math.round(STEP * SPOKEN_RATE);
/** Seconds. */
export const takes = ({ steps }: Utterance) => (steps * PER_STEP) / SPOKEN_RATE;

/** How the line will be said, which is little work. `seconds` is how long it should take, if it matters. */
export function utter(line: string, throat: Throat, seconds?: number): Utterance {
  const moments = plan(line, throat);
  if (moments.length === 0) moments.push({ ...REST, seconds: 0.2, pitch: 1, loud: 1, nasal: 0, murmur: 0, zero: 1000, creak: 0 });
  const natural = moments.reduce((sum, m) => sum + m.seconds, 0);
  // Hardly any quicker than it would be said: squeezed to fit the time it was given, the ends of words went.
  const stretch = throat.slow ?? (seconds ? Math.min(1.9, Math.max(0.93, (seconds - 0.12) / natural)) : 1.1);
  // A line as it would be moment by moment, and then no faster than a mouth can go.
  const steps = Math.ceil((natural * stretch + 0.16) / STEP);
  const track = Object.fromEntries(TRACKS.map((name) => [name, new Float32Array(steps)])) as Utterance["track"];
  let [m, until] = [0, moments[0].seconds * stretch];
  for (let i = 0; i < steps; i++) {
    while (i * STEP >= until && m < moments.length - 1) until += moments[++m].seconds * stretch;
    const isOver = i * STEP >= until;
    const now = moments[m];
    [track.f1[i], track.f2[i], track.f3[i]] = now.f;
    track.voice[i] = isOver ? 0 : now.voice;
    track.breath[i] = isOver ? 0 : now.breath;
    track.hiss[i] = isOver ? 0 : now.hiss;
    track.at[i] = now.at;
    track.wide[i] = now.wide;
    track.pitch[i] = now.pitch;
    track.loud[i] = now.loud;
    track.nasal[i] = now.nasal;
    track.murmur[i] = now.murmur;
    track.zero[i] = now.zero;
    track.creak[i] = now.creak;
  }
  // The tongue and lips glide from one place to the next, taking about 40 ms: a mouth that jumped between them in 10 sounded
  // like a machine putting sounds side by side. Short sounds never quite get there, as in anybody's quick speech.
  for (const name of ["f1", "f2", "f3"] as const) smooth(track[name], GLIDE);
  // The voice's pitch changes more slowly still.
  smooth(track.pitch, GLIDE * 1.4);
  for (const name of ["zero", "creak"] as const) smooth(track[name], MOVES);
  // The voice comes and goes a little more slowly than the hiss, or every vowel stops dead.
  for (const name of ["voice", "breath", "loud", "nasal", "murmur"] as const) smooth(track[name], OPENS * 1.5);
  smooth(track.hiss, OPENS);
  return { throat, steps, track };
}

/** It, said, which is a lot. */
export function speak({ throat, steps, track }: Utterance): Sample {
  const out: Sample = new Float32Array(steps * PER_STEP);
  const { size, voiced, uneven, rough = 0 } = throat;
  const mouth = [0, 1, 2, 3, 4].map(() => new Resonator());
  const teeth = [new Resonator(), new Resonator()];
  // A resonator passes all that's under it: the hiss went down to nothing, a rumble under every s and t.
  const edge = new Above();
  // The nose: a low ring, and a hole that cancels it while the way to the nose is shut.
  const nose = new Resonator();
  const noseShut = new Hole();
  const shutMouth = new Hole();
  // The hole's own pair: a low ring that takes back the top a hole on its own lifts by 20 dB and more.
  const hum = new Resonator();
  nose.tune(270 * size, 100);
  hum.tune(300 * size, 120);
  // A whisper's first formant is higher.
  const open = 1 + 0.2 * (1 - voiced);
  let [phase, catches, tilt, lastTilt, lastHiss, soft, dull, beat] = [0, 0, 0, 0, 0, 0, 0, 1];
  let [flutter, wander] = [0, 0];
  const breathy = 1 - voiced;
  // Voices differ by more than their size. A high one (most women's, a child's) lets more air by in each beat, is softer at
  // the top and rings more broadly; a rough one is pressed, shut for longer and brighter; a worn-out one goes slack. Alike in
  // all of that, everybody was the same voice at different sizes.
  const light = Math.min(1, Math.max(0, (throat.pitch - 110) / 120));
  const lax = 0.1 * light + 0.06 * (throat.tired ?? 0) - 0.05 * rough;
  const broad = 1 + 0.3 * light;
  const top = 1 - 0.12 * light;
  // How much each beat of the voice differs from the last in strength.
  const shimmer = 0.03 + 0.12 * uneven;
  // The upper two stay where they are.
  mouth[3].tune(3500 * size, 260);
  mouth[4].tune(4400 * size, 380);
  for (let i = 0; i < steps; i++) {
    const loud = track.loud[i];
    const nasal = track.nasal[i];
    const murmur = track.murmur[i];
    // Shut, the mouth damps what rings in it.
    mouth[0].tune(track.f1[i] * size * open, (70 + 90 * breathy + 80 * murmur) * broad);
    mouth[1].tune(track.f2[i] * size, (95 + 80 * breathy + 60 * murmur) * broad);
    mouth[2].tune(track.f3[i] * size, (140 + 90 * breathy) * broad);
    teeth[0].tune(track.at[i] * Math.sqrt(size), track.wide[i]);
    teeth[1].tune(track.at[i] * 1.25 * Math.sqrt(size), track.wide[i] * 1.3);
    edge.tune(track.at[i] * 0.55 * Math.sqrt(size));
    noseShut.tune((270 + 330 * nasal) * size, 100);
    shutMouth.tune(track.zero[i] * size, 220);
    flutter += (rand(-1, 1) - flutter) * 0.25;
    // And a slower wander under it, a second or so across, as a voice held on a note never quite holds it.
    wander += (rand(-1, 1) - wander) * 0.012;
    if (Math.random() < 0.03 * rough) catches = rand(0.4, 1);
    catches *= 0.9;
    // A creak is low, slow and ragged, beat by beat, and pressed shut.
    const creak = track.creak[i];
    const f0 = throat.pitch * track.pitch[i] * (1 + 0.035 * uneven * flutter + 0.1 * Math.min(1, uneven * 2) * wander - 0.35 * catches * rough) * (1 - 0.3 * creak);
    const voice = track.voice[i] * voiced * (1 - 0.5 * catches * rough) * loud;
    const air = (track.breath[i] + track.voice[i] * (0.14 + 0.86 * breathy)) * (0.6 + 0.4 * loud) * (1 - 0.5 * creak);
    // Said softly, the folds stay open longer and the voice is duller; leant on, it's brighter.
    const opens = Math.min(0.8, Math.max(0.35, OPEN + lax + 0.24 * (1 - loud) + 0.1 * breathy - 0.18 * creak));
    const keeps = Math.min(1, 0.3 + 0.62 * loud) * top;
    for (let n = 0; n < PER_STEP; n++) {
      phase += f0 / SPOKEN_RATE;
      if (phase >= 1) {
        phase -= 1 + rand(-0.012, 0.012) * (0.4 + uneven) + rand(-0.15, 0.15) * creak;
        beat = 1 + rand(-1, 1) * (shimmer + 0.35 * creak);
      }
      const p = Math.max(0, phase) / opens;
      // It opens slowly and shuts all at once, and the shutting is what rings.
      const pulse = p < 1 ? 2 * p - 3 * p * p : 0;
      const isOpen = p < 1 ? p : 0;
      dull += (pulse * beat - dull) * keeps;
      tilt += (rand(-1, 1) - tilt) * 0.42;
      const puff = tilt - lastTilt;
      lastTilt = tilt;
      // With voice in it, the breath comes in puffs.
      let y = 0.85 * voice * dull + 0.95 * air * (puff + 0.18 * tilt) * (1 - 0.6 * voiced + 1.2 * voiced * isOpen);
      y = nose.next(noseShut.next(y));
      for (const part of mouth) y = part.next(y);
      const hummed = hum.next(shutMouth.next(y));
      if (murmur > 0.01) y += murmur * 0.85 * (hummed - y);
      const hissed = edge.next(teeth[1].next(teeth[0].next(rand(-1, 1) * track.hiss[i])));
      const sharp = hissed - lastHiss;
      lastHiss = hissed;
      soft += (y + HISSES * sharp - soft) * 0.8;
      out[i * PER_STEP + n] = soft;
    }
  }
  return evened(out);
}

/** A breath, through a mouth and not a filter. `rasp` 0..1 is how much there is in the way of it. */
export function breathe(inward: boolean, seconds: number, size = 1, rasp = 0): Sample {
  const out: Sample = new Float32Array(Math.ceil(seconds * SPOKEN_RATE));
  const formants = inward ? [640, 1720, 2750, 3700] : [470, 1180, 2400, 3500];
  const mouth = formants.map(() => new Resonator());
  const drift = rand(0.9, 1.1);
  let [tilt, last, slow, gate] = [0, 0, 0, 1];
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    if (i % 64 === 0) {
      mouth.forEach((r, n) => r.tune(formants[n] * size * drift * (1 + (inward ? 0.16 : -0.2) * t), 150 + 110 * n));
      slow += (rand(-1, 1) - slow) * 0.08;
      if (Math.random() < 0.09) gate = rand(1 - 0.8 * rasp, 1);
    }
    // In, it's drawn up and stopped. Out, it's let go and dies away.
    const shape = inward ? Math.sin(Math.PI * t ** 1.5) ** 1.1 : Math.min(1, t / 0.12) ** 1.4 * (1 - t) ** 1.7;
    tilt += (rand(-1, 1) - tilt) * (inward ? 0.5 : 0.33);
    let y = tilt * shape * (1 + 0.9 * slow) * gate;
    for (const part of mouth) y = part.next(y);
    out[i] = y - 0.8 * last;
    last = y;
  }
  return evened(out);
}

/** Up the nose: short, narrow, and wet at the end of it. */
export function sniffle(): Sample {
  const goes = Math.random() < 0.45 ? 2 : 1;
  const out: Sample = new Float32Array(Math.ceil((0.3 + 0.36 * (goes - 1)) * SPOKEN_RATE));
  for (let n = 0; n < goes; n++) {
    const from = Math.round(n * rand(0.3, 0.36) * SPOKEN_RATE);
    const length = Math.round(rand(0.17, 0.26) * SPOKEN_RATE * (n ? 0.75 : 1));
    const nose = [new Resonator(), new Resonator(), new Resonator()];
    let [tilt, last, wet] = [0, 0, 1];
    for (let i = 0; i < length && from + i < out.length; i++) {
      const t = i / length;
      if (i % 48 === 0) {
        nose[0].tune(760 + 420 * t, 260);
        nose[1].tune(1750 + 700 * t, 380);
        nose[2].tune(3100 + 500 * t, 620);
        wet = t > 0.45 && Math.random() < 0.4 ? rand(0.25, 0.7) : 1;
      }
      tilt += (rand(-1, 1) - tilt) * 0.55;
      let y = tilt * Math.min(1, t / 0.16) * (1 - t) ** 0.55 * wet;
      for (const part of nose) y = part.next(y);
      out[from + i] += (y - 0.85 * last) * (n ? 0.6 : 1);
      last = y;
    }
  }
  return evened(out);
}

/** Somebody small, crying with their mouth shut: a few held-in sobs, with the breath catching between them. */
export function sob(): Sample {
  const count = 1 + Math.floor(rand(0, 3));
  const out: Sample = new Float32Array(Math.ceil((0.5 + 0.62 * count) * SPOKEN_RATE));
  let from = 0.02;
  for (let n = 0; n < count; n++) {
    const seconds = rand(0.22, 0.42);
    const length = Math.round(seconds * SPOKEN_RATE);
    const nose = [new Resonator(), new Resonator(), new Resonator(), new Resonator()];
    const top = rand(300, 360) * (1 - 0.05 * n);
    let [phase, tilt, last, flutter] = [0, 0, 0, 0];
    for (let i = 0; i < length; i++) {
      const t = i / length;
      if (i % 96 === 0) {
        nose[0].tune(300 + 60 * t, 90);
        nose[1].tune(1150, 220);
        nose[2].tune(2450, 320);
        nose[3].tune(3600, 500);
        flutter += (rand(-1, 1) - flutter) * 0.35;
      }
      const pitch = top * (1 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.6)) - 0.2 * t + 0.05 * flutter);
      phase += pitch / SPOKEN_RATE;
      if (phase >= 1) phase -= 1 + rand(-0.02, 0.02);
      const flow = phase < 0.66 ? 0.5 * (1 - Math.cos((2 * Math.PI * Math.max(0, phase)) / 0.66)) : 0;
      tilt += (rand(-1, 1) - tilt) * 0.4;
      let y = (flow + 0.8 * tilt * (0.4 + flow)) * Math.min(1, t / 0.12) * (1 - t) ** 0.8 * (1 + 0.35 * flutter);
      for (const part of nose) y = part.next(y);
      const at = Math.round(from * SPOKEN_RATE) + i;
      if (at < out.length) out[at] += (y - 0.8 * last) * (1 - 0.18 * n);
      last = y;
    }
    from += seconds + rand(0.03, 0.08);
    // The breath snatched in after it.
    const snatch = breathe(true, rand(0.16, 0.24), 1.25);
    for (let i = 0; i < snatch.length; i++) {
      const at = Math.round(from * SPOKEN_RATE) + i;
      if (at < out.length) out[at] += snatch[i] * 0.035 * (1 - 0.15 * n);
    }
    from += rand(0.2, 0.3);
  }
  return evened(out);
}

/** Follows it only so fast. */
function smooth(line: Float32Array, steps: number) {
  const follow = 1 - Math.exp(-1 / (steps / 2));
  // There and back, so that it's as early as it's late.
  for (let i = 1; i < line.length; i++) line[i] = line[i - 1] + (line[i] - line[i - 1]) * follow;
  for (let i = line.length - 2; i >= 0; i--) line[i] = line[i + 1] + (line[i] - line[i + 1]) * follow;
}

/** To the same loudness as everything in `samples.ts`: its strongest tenth of a second. */
export function evened(out: Sample): Sample {
  const edge = Math.min(Math.round(0.004 * SPOKEN_RATE), out.length >> 2);
  for (let i = 0; i < edge; i++) {
    out[i] *= i / edge;
    out[out.length - 1 - i] *= i / edge;
  }
  const window = Math.round(0.1 * SPOKEN_RATE);
  let [sum, most] = [0, 0];
  for (let i = 0; i < out.length; i++) {
    sum += out[i] ** 2 - (i >= window ? out[i - window] ** 2 : 0);
    most = Math.max(most, sum);
  }
  const scale = 0.1 / Math.sqrt(Math.max(1e-12, most / window));
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return out;
}
