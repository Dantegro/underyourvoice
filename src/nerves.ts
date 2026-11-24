import { vary } from "./vary";

/** Below this, 0..1, the officer talks as anyone would. */
const STEADY = 0.2;
/** Slips to expect at their worst, at least and for each word, and the most in one line. */
const SLIPS = 0.5;
const SLIPS_PER_WORD = 0.15;
const MOST_SLIPS = 3;
const MOST_STUTTERS = 2;
/** Words start to run into each other above this. */
const SLURS_ABOVE = 0.4;
/** How bad it has to be for them to say something about themselves, how often they do, and how many lines apart. */
const ASIDE_ABOVE = 0.6;
const ASIDE_CHANCE = 0.28;
const ASIDE_GAP = 4;
/** How often they don't finish the sentence off, at their worst. */
const TRAILS_OFF = 0.3;

/** Said before they can get to it, after it, and by themselves with nobody listening. */
const BEFORE = ["Okay. Okay...", "Hang on.", "Sorry.", "Dispatch, I...", "One second."];
const AFTER = ["Sorry. I'm okay.", "Give me a second.", "Just... give me a second.", "My hands won't stay still.", "I don't... sorry."];
const ALONE = ["Breathe", "My mouth's dry", "My hands won't stay still", "Can't feel my fingers", "Keep it together", "I need a second"];

/** Words that get said twice, or that a sentence is picked up again from. */
const LITTLE = new Set(["i", "it", "the", "a", "there", "there's", "was", "something", "someone", "somebody", "in", "at", "on", "behind", "from", "through", "out", "and", "that", "it's", "my", "i'm", "who", "what"]);
/** What a name for something comes after, where they'd lose the word. */
const BEFORE_A_NAME = new Set(["the", "a", "my", "that", "this", "some", "was"]);
/** Nobody stumbles on these. */
const PASSED_OVER = new Set(["that", "with", "from", "them", "then", "than", "they", "this"]);
const SLURRED: [RegExp, string][] = [
  [/^(some|any|no)thing(?!')/i, "$1thin'"],
  [/^and$/i, "an'"],
  [/^them([.,?!]*)$/i, "'em$1"],
  [/^(.*[aeiouy].*)ing([.,?!]*)$/i, "$1in'$2"],
  [/^(did|could|was|would)n't/i, "$1n'"],
  [/^just$/i, "jus'"],
];

type Slip = "stutter" | "repeat" | "restart" | "lost" | "slur";

let sinceAside = ASIDE_GAP;

const lower = (word: string) => (/^I\b/.test(word) ? word : word[0].toLowerCase() + word.slice(1));
const bare = (word: string) => word.toLowerCase().replace(/[^a-z']/g, "");
/** A sentence, or part of one, goes on after it. */
const goesOn = (word: string | undefined) => word !== undefined && !/[.,?!—"]$/.test(word);

/** The first sound of it, again. Null if it doesn't start with one that would catch. */
function stutter(word: string, level: number) {
  if (/^(kn|wr|gn|ps|hour|hon)/i.test(word) || !/^[a-z]/i.test(word) || bare(word).length < 4 || PASSED_OVER.has(bare(word))) return null;
  const sound = /^(th|sh|ch|wh|ph|[a-z])/i.exec(word)![0];
  if (word.startsWith("I'")) return null;
  const again = Math.random() < level * 0.25 ? `${sound.toLowerCase()}-` : "";
  return `${sound}-${again}${lower(word)}`;
}

function slur(word: string) {
  const rule = bare(word).length < 3 ? undefined : SLURRED.find(([pattern]) => pattern.test(word));
  const said = rule ? word.replace(rule[0], rule[1]) : word;
  return said === word ? null : said;
}

/** Any one slip at a word, or null if it can't be made there. */
function slipAt(words: string[], i: number, kind: Slip, level: number, aloud: boolean): string | null {
  const word = words[i];
  if (kind === "stutter") return stutter(word, level);
  if (kind === "slur") return slur(word);
  if (kind === "repeat") return LITTLE.has(bare(word)) && goesOn(word) && i < words.length - 1 ? `${word}... ${lower(word)}` : null;
  if (kind === "lost") {
    if (i === 0 || !BEFORE_A_NAME.has(bare(words[i - 1])) || !goesOn(words[i - 1]) || bare(word).length < 4) return null;
    return aloud && Math.random() < 0.6 ? `... ${Math.random() < 0.7 ? "uh" : "um"}, ${word}` : `... ${word}`;
  }
  const before = words[i - 1];
  if (i < 2 || !LITTLE.has(bare(before)) || ["i", "it", "a"].includes(bare(before)) || !goesOn(before) || !goesOn(words[i - 2])) return null;
  // "in the— in the hallway": the word before it, and one more if that's little too.
  const from = LITTLE.has(bare(words[i - 2])) ? i - 2 : i - 1;
  return `— ${words.slice(from, i).map(lower).join(" ")} ${word}`;
}

/**
 * The same words as they come out of somebody frightened, 0..1: caught on, said twice, lost, run together. `aloud` is over
 * the radio, with somebody listening. Nothing is left out of them, and at 0 they're as they were.
 */
export function falter(line: string, level: number, aloud: boolean) {
  if (level <= STEADY) return line;
  const shaken = (level - STEADY) / (1 - STEADY);
  const words = line.split(" ");
  const said = [...words];
  const expected = Math.min(MOST_SLIPS, shaken * (SLIPS + SLIPS_PER_WORD * words.length) * (0.6 + 0.8 * Math.random()));
  let left = Math.floor(expected) + (Math.random() < expected % 1 ? 1 : 0);

  // Said over already, it would only be a muddle.
  const isRepeating = new Set(words.map(bare)).size < words.length * 0.75;
  const kinds: Slip[] = isRepeating ? ["stutter"] : ["stutter", "stutter", "repeat", "restart", "lost"];
  if (level > SLURS_ABOVE) kinds.push("slur", "slur");
  const spots = words.map((_, i) => i).sort(() => Math.random() - 0.5);
  const taken: number[] = [];
  const done = new Set<Slip>();
  let stutters = 0;
  for (const i of spots) {
    if (left <= 0) break;
    if (taken.some((t) => Math.abs(t - i) < 2)) continue;
    for (const kind of kinds.sort(() => Math.random() - 0.5)) {
      // The same thing twice in a line is a habit, and not nerves.
      if (kind === "stutter" ? stutters >= MOST_STUTTERS : done.has(kind)) continue;
      const slip = slipAt(words, i, kind, shaken, aloud);
      if (slip === null) continue;
      said[i] = slip;
      taken.push(i);
      done.add(kind);
      if (kind === "stutter") stutters++;
      left--;
      break;
    }
  }

  let text = said.join(" ").replace(/ (\.\.\.|—)/g, "$1");
  if (/[a-z]\.$/.test(text) && Math.random() < TRAILS_OFF * shaken) text += "..";
  return aside(text, level, aloud);
}

/** Now and then, something about themselves with it. */
function aside(text: string, level: number, aloud: boolean) {
  sinceAside++;
  if (level < ASIDE_ABOVE || sinceAside < ASIDE_GAP || Math.random() > ASIDE_CHANCE || /\b(okay|fine|please|sorry|second)\b/i.test(text)) return text;
  sinceAside = 0;
  if (!aloud) return `${text}${/[.?!]$/.test(text) ? "" : "."} ${vary("aside alone", ALONE)}`;
  // After a question they wait for the answer.
  if (text.endsWith("?") || Math.random() < 0.5) return `${vary("aside before", BEFORE.filter((b) => !(/dispatch/i.test(text) && /dispatch/i.test(b))))} ${text}`;
  return `${text} ${vary("aside after", AFTER)}`;
}

const pausesIn = (text: string) => (text.match(/\.\.\.|—/g) ?? []).length;

/** However much there is to say. */
const LONGEST = 8.5;
/** Seconds it takes to say over the radio. */
export const speakingTime = (text: string) => Math.min(LONGEST, Math.max(1.2, text.length * 0.055));
/** Seconds it takes when frightened. */
const shakenTime = (text: string, level: number) => Math.min(LONGEST + 2 * level, Math.max(1.2, text.length * 0.055) + 0.3 * level * pausesIn(text));
/** Seconds for a note to come out. A calm one is there at once. */
const notingTime = (text: string, level: number) => (level <= STEADY ? 0 : Math.min(2.4, (0.1 * text.split(" ").length + 0.3 * pausesIn(text)) * level));

/** Words coming out one after another, and the less evenly the more frightened they are. */
export class Delivery {
  /** Seconds before the first word, and altogether. */
  private lead: number;
  readonly seconds: number;
  /** When each word is out, 0..1 of what's left after the lead. */
  private ends: number[];
  private words: string[];

  private constructor(
    readonly text: string,
    seconds: number,
    level: number,
    lead: number,
  ) {
    this.words = text.split(" ");
    const shares = this.words.map((word) => {
      const pause = /(\.\.\.|—)$/.test(word) ? 8 : /[.?!]$/.test(word) ? 4 : /,$/.test(word) ? 2 : 0;
      return (word.length + 1 + pause * (0.5 + level)) * (1 + level * 0.9 * Math.random());
    });
    const total = shares.reduce((a, b) => a + b, 0);
    let sum = 0;
    this.ends = shares.map((share) => {
      const starts = sum / total;
      sum += share;
      return starts;
    });
    this.lead = lead;
    this.seconds = seconds + lead;
  }

  /** Over the radio. Frightened, they may hold it open a moment before anything comes. */
  static aloud(line: string, level: number) {
    const text = falter(line, level, true);
    return new Delivery(text, shakenTime(text, level), level, Math.random() * 0.8 * Math.max(0, level - STEADY));
  }

  /** Said by somebody else, just as it's written. `unevenly` is 0..1. */
  static spoken(line: string, seconds: number, unevenly: number) {
    return new Delivery(line, seconds, unevenly, 0);
  }

  static noted(line: string, level: number) {
    const text = falter(line, level, false);
    return new Delivery(text, notingTime(text, level), level, 0);
  }

  /** What's out after this many seconds. */
  said(after: number) {
    if (after >= this.seconds) return this.text;
    const t = (after - this.lead) / (this.seconds - this.lead);
    const out = this.ends.filter((start) => start <= t).length;
    return this.words.slice(0, out).join(" ");
  }
}

/** The shaking of a frightened hand, about -1..1 each way: quick, in bouts, and a little lower with each beat of the heart. */
export function tremor(time: number, level: number, sinceBeat: number, seed: number) {
  const size = level ** 1.2 * (0.6 + 0.4 * Math.sin(time * 0.83 + seed * 2.1) * Math.sin(time * 0.31 + seed));
  const quiver = (a: number, b: number, phase: number) => (Math.sin(time * a + phase) + 0.55 * Math.sin(time * b + phase * 3)) / 1.55;
  return { x: size * quiver(52, 71, seed), y: size * (quiver(47, 66, seed * 1.7) - 0.7 * Math.exp(-sinceBeat / 0.14)) };
}
