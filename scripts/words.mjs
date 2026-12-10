// Words that would be said by their spelling, because the lexicon (src/lexicon.ts) doesn't have them, nor them with an ending
// taken off. Reads the strings in the files given (or every file in src/ that has lines said aloud) and prints each unknown
// word once, with where. Spelled words come out wrong, so each wants an entry.
//
//   node scripts/words.mjs src/thatNight.ts
import { readFileSync, readdirSync } from "node:fs";

const lexicon = readFileSync("src/lexicon.ts", "utf8");
const known = new Set([...lexicon.matchAll(/(?:^|\s)([a-z']+):[a-z0-9.]+/gm)].map((m) => m[1]));
const ENDINGS = ["'s", "s", "ed", "ing", "er", "est", "ly"];
const isKnown = (word) => {
  if (known.has(word)) return true;
  for (const ending of ENDINGS) {
    if (!word.endsWith(ending) || word.length < ending.length + 2) continue;
    const stem = word.slice(0, -ending.length);
    const stems = [stem, `${stem}e`, stem.at(-1) === stem.at(-2) ? stem.slice(0, -1) : "", stem.endsWith("i") ? `${stem.slice(0, -1)}y` : "", ending === "s" && stem.endsWith("e") ? stem.slice(0, -1) : ""];
    if (stems.some((s) => s && known.has(s))) return true;
  }
  return false;
};

const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync("src").filter((f) => f.endsWith(".ts")).map((f) => `src/${f}`);
const unknown = new Map();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const [, string] of text.matchAll(/"([^"\n]*[a-z][^"\n]*)"/g)) {
    // Only what reads as a sentence: something with a space in it.
    if (!/\s/.test(string)) continue;
    for (const raw of string.toLowerCase().replace(/\$\{[^}]*\}/g, " ").split(/[^a-z']+/)) {
      const word = raw.replace(/^'+|'+$/g, "");
      if (word.length > 1 && !isKnown(word) && !unknown.has(word)) unknown.set(word, file);
    }
  }
}
for (const [word, file] of unknown) console.log(`${word}\t${file}`);
console.log(`${unknown.size} unknown`);
