import { caseNumber, rollOf } from "./caseNumber";
import type { Event, Happening, Household, Past } from "./past";
import { CULPRITS, OF, VICTIMS } from "./past";
import { isMotel, isStation, PLACE_NAME } from "./site";
import type { Standing } from "./statement";
import { sentence } from "./tape";
import { shuffled, The, the } from "./vary";

export type Hand = "written" | "typed" | "printed" | "photograph" | "notebook";

/** Something to read, and what's remembered of it afterwards. */
export interface Paper {
  /** As in "Read the letter". */
  name: string;
  hand: Hand;
  lines: string[];
  /** For their case file. */
  gist: string;
  /** Who's in it, by height, if it's a photograph. The last of them is whoever it happened to. */
  people?: number[];
  /** How it looks, if not as its hand: what's pinned to the walls. */
  draw?: (c: CanvasRenderingContext2D) => void;
  /** Its stains and wobbles, picked when it's first drawn so that it's the same paper each time. */
  seed?: number;
  /** Whose it was, or what it's about: what reading it has found out, for the reading at the end (`reading.ts`). */
  of?: { household?: Household; happening?: Happening; keys?: boolean };
  /** Surnames on it that can be run on the car's terminal, besides a notice's (`records.ts`): the garage's work book names all three. */
  names?: Household[];
}

/** Who lived there, for somebody to put together. */
const WHO: Record<Household, (year: number) => Paper[]> = {
  family: (year) => [
    {
      name: "school report",
      hand: "typed",
      lines: [`LANE SCHOOL, ${year - 1}`, "", "Drawing: good. Always the", "same house. Always one", "more window than it has.", "", "Will not say who it is for."],
      gist: `A school report from ${year - 1}. There was a child here.`,
    },
    {
      name: "height chart",
      hand: "written",
      lines: ["Three foot one.", "Three foot two.", "Three foot two.", "", `We stopped measuring in ${year}.`, "", "Four foot. Four foot six."],
      gist: `Somebody kept a child's height until ${year}. Then somebody went on keeping it.`,
    },
  ],
  elderly: (year) => [
    {
      name: "pension book",
      hand: "typed",
      lines: [`JOINT PENSION, TO ${year}`, "", "Signed for by both", "until the spring.", "", "Signed for by both", "after that as well."],
      gist: `An old couple's pension, to ${year}.`,
    },
    {
      name: "letter",
      hand: "written",
      lines: ["He calls for me at night.", "I am in the bed with him.", "", "Forty years. He ought to", "know where I am.", "", "So who does he mean?"],
      gist: "A letter from an old woman, about her husband.",
    },
  ],
  lodger: (year) => [
    {
      name: "rent book",
      hand: "typed",
      lines: [isMotel ? "ROOM, BY THE WEEK" : "ROOM, WITH MEALS", "", "Week 39        paid", "Week 40        paid", "", `${year}. Paid to the end`, "of the month. Not seen."],
      gist: isMotel ? `A rent book that stops in ${year}. Somebody stayed by the week.` : `A rent book that stops in ${year}. They had a lodger.`,
    },
    {
      name: "telegram",
      hand: "printed",
      lines: [String(year), "", "NO REPLY TO LAST THREE", "IS MY BROTHER STILL", isMotel ? "STAYING WITH YOU" : "LODGING WITH YOU", "IF SO PLEASE STOP HIM", "TELEPHONING"],
      gist: isMotel ? `A telegram about a long-stay guest, ${year}.` : `A telegram about a lodger, ${year}.`,
    },
  ],
  nurse: (year) => [
    {
      name: "chart",
      hand: "typed",
      lines: [`PATIENT, ${year}`, "", "4 am         asleep", "5 am         asleep", "6 am         asleep", "", "7 am  I don't think it is", "sleep. I don't think it", "was sleep at 4."],
      gist: `A patient's chart, ${year}. Somebody was nursed here.`,
    },
    {
      name: "agency's letter",
      hand: "typed",
      lines: [String(year), "", "We have now sent you four", "nurses. Each asks not to", "go back.", "", "None of them will tell us", "who the second bed is for."],
      gist: `The nursing agency gave up on them in ${year}.`,
    },
  ],
};

/** What happened, but never to whom. */
const WHAT: Record<Happening, (year: number) => Paper[]> = {
  fire: (year) => [
    { name: "insurer's letter", hand: "typed", lines: [`Claim refused, ${year}.`, "", "The heat was enough to", "melt a wedding ring.", "", "The chair it was found in", "is not marked."], gist: `Something burned in ${year}, and nothing around it did.` },
    { name: "note", hand: "written", lines: ["It only smells of smoke", "where they used to sit.", "", "I have washed the wall.", "It was warm.", "", "It is warm every year."], gist: "A note about a warm wall, and smoke." },
  ],
  drowned: (year) => [
    { name: "coroner's slip", hand: "typed", lines: [String(year), "", "Lungs:   full", "Clothes: dry", "Floor:   dry", "", "Nearest water: a tap,", "which was off."], gist: `A drowning in ${year}, with no water.` },
    { name: "plumber's bill", hand: "printed", lines: [`${isMotel ? "LANE MOTEL" : isStation ? "LANE'S GARAGE" : "LANE HOUSE"}, ${year}`, "", "To finding the leak      nil", "To looking again         nil", "", "To the wet feet on my own", "stairs, since          no charge"], gist: `A plumber found no leak here in ${year}. Something followed him home.` },
  ],
  "shut away": (year) => [
    { name: "locksmith's bill", hand: "printed", lines: [String(year), "", "Two bolts, fitted to the", "OUTSIDE, as instructed.", "", "I did not like the job.", "I did not ask."], gist: `Two bolts, on the outside of a door, ${year}.` },
    { name: "note", hand: "written", lines: ["Day 9. Stopped knocking.", "", "Day 10. Started again,", "lower down.", "", "Day 30. We must have", "counted wrong."], gist: "Somebody kept count of the days somebody else knocked." },
  ],
  vanished: (year) => [
    { name: "notice", hand: "printed", lines: isMotel ? ["MISSING", String(year), "", "Last seen going into", "a room.", "", "The guests next door", "heard the door shut."] : ["MISSING FROM HOME", String(year), "", "Last seen going into", "a room.", "", "The family were in", "the next one."], gist: `Somebody went missing indoors, in ${year}.` },
    { name: "note", hand: "written", lines: ["We still hear the chair.", "We still set the place.", "", "If nobody looks straight", "at it, the food goes."], gist: "They went on setting a place for somebody they couldn't see." },
  ],
  killed: (year) => [
    { name: "statement", hand: "typed", lines: [String(year), "", "I was asleep.", "I heard nothing.", "I was asleep.", "", "(One hand has signed for", "all three witnesses.)"], gist: `Three witnesses in ${year}, and one handwriting.` },
    { name: "note", hand: "written", lines: ["It is under the board", "by the wall. I can feel", "it through the rug.", "", "I don't walk there.", "", "Somebody does."], gist: "Somebody hid what they did it with." },
  ],
  left: (year) => [
    { name: "removal firm's letter", hand: "typed", lines: [String(year), "", "Our men won't go back for", "the rest of it.", "", "They say it had been", "brought to the door", "to meet them."], gist: `They moved out in ${year} without their things.` },
    { name: "note", hand: "written", lines: ["Do not stop for the coats.", "Do not stop for the dog.", "", "It is only polite while", "we are sitting down."], gist: "Instructions for leaving in one night." },
  ],
};

/**
 * Who, and that there was a room, but not which (2026-12-08). It named the room, so one paper gave who and where and another
 * what, and the case was two pages put side by side. Where it happened is for the house to say: it's heard there again
 * (`residual.ts`), and what's still here keeps to it.
 */
const NOTICE = ({ household, happening, year }: Event, surname: string): Paper => ({
  name: "notice",
  hand: "printed",
  lines: [PLACE_NAME.toUpperCase(), String(year), "", `${surname}.`, ...(happening === "left" ? [...wrap(`${isMotel ? "Last booked by" : "Last let to"} ${OF[household]}.`, 24), "", ...wrap("One room is not to be shown.", 24)] : [...wrap(`${cap(VICTIMS[household])}, ${isMotel ? "a guest here." : "at home."}`, 24), "", ...wrap("The room is kept shut.", 24), "", "No flowers.", "No callers."])],
  gist: happening === "left" ? `${surname}. ${isMotel ? "Last booked by" : "Last let to"} ${OF[household]}, ${year}. One room wasn't to be shown.` : `${surname}. ${cap(VICTIMS[household])}, ${year}. It doesn't say which room.`,
});

/**
 * One that stays out of spite won't own what it did, and has put it on somebody else (2026-12-08): what happened, written out
 * again under the other household's year, so that the dates pair it with the wrong people and the wrong thing gets carried in.
 * It can only write in the hand it has, which is the officer's own: a police notebook's page, in ballpoint, among papers thirty
 * years older. And the true account is still in the house, with the other year on it. It finds nothing out (`of`).
 */
const FORGED = (past: Past): Paper => {
  const real = shuffled(WHAT[past.happening](past.other.year))[0];
  return { name: real.name, hand: "notebook", lines: real.lines, gist: `${real.gist} In ballpoint, on a page like mine.`, of: {} };
};

/**
 * Who else could get in, each of the two years (2026-12-08): somebody of the other household had a key out both times, and
 * gave it back or didn't. It names nobody as having done anything. Read with which year is the one still going on, it says
 * whether it could have been them; the year that's over says nothing, and reads just the same.
 */
const KEYS = (past: Past): Paper => {
  const keys = [...past.keys].sort((a, b) => a.year - b.year);
  const said = ({ year, holder, isBack }: Past["keys"][number]) => `${CULPRITS[holder]} in ${year}, ${isBack ? "given back" : "never given back"}`;
  return {
    name: "key book",
    hand: "typed",
    lines: [isMotel ? "LANE MOTEL. PASS KEYS." : isStation ? "LANE'S GARAGE. KEYS OUT." : "LANE HOUSE. KEYS OUT.", "", ...keys.flatMap(({ year, holder, isBack }) => [`${year}  ${CULPRITS[holder]}`, isBack ? "      returned, signed" : "      NOT RETURNED", ""]), "Locks not changed."],
    gist: `Keys lent out: ${said(keys[0])}; ${said(keys[1])}.`,
    of: { keys: true },
  };
};

/** Nothing happened to these. */
const NOTHING = (household: Household, year: number): Paper => ({
  name: "letter",
  hand: "written",
  lines: [String(year), "", "We were happy here.", "Nothing happened to us.", "", "I tell people that and", "they move their chairs.", "", `${LEFT_WELL[household]}`],
  gist: `${cap(OF[household])} left in ${year}. Nothing happened to them.`,
});
const LEFT_WELL: Record<Household, string> = {
  family: "All three of us. I counted.",
  elderly: "He still asks to go back.",
  lodger: isMotel ? "Our guest says the same." : "Our lodger says the same.",
  nurse: "My nurse says the same.",
};

const PEOPLE: Record<Household, number[]> = { family: [1, 0.93, 0.6], elderly: [0.9, 0.95], lodger: [1, 1.04], nurse: [0.95, 0.75] };
const PHOTOGRAPH = (household: Household, year: number): Paper => ({
  name: "photograph",
  hand: "photograph",
  lines: [`${cap(OF[household])}, ${year - 1}`],
  gist: `A photograph of ${OF[household]}, ${year - 1}.`,
  people: PEOPLE[household],
});

/** Whoever had the call sign before, from in here. */
const NOTEBOOK: string[][] = [
  ["12. In at ten past one.", "Nobody home.", "Called it in.", "", "Dispatch said I already", "had."],
  ["Found somewhere to sit,", "in with the coats.", "", "I can hear me in the", "kitchen. I'm telling them", "I'm fine."],
  ["If you find this, and you", "had my number after me:", "", "it only answers when", "you can't."],
  ["It has my heart by now.", "All but one part.", "", "I'm holding my breath so", "it can't hear the rest."],
  ["I signed it. I was so tired", "and they were all things", "I could have said."],
  ["There's somebody outside", "in my car, talking to", "dispatch about the", "weather."],
  ["Gone two. My heart's", "going like anything.", "", "Dispatch says I sound", "calm. Says they've never", "heard me so calm."],
  isMotel ? ["Counted the coats in", "the rooms. Seven.", "", "Counted them on the", "way back. Eight.", "", "I didn't go back", "a third time."] : ["Counted the coats in", "the hall. Seven.", "", "Counted them on the", "way back. Eight.", "", "I didn't go back", "a third time."],
];

/** The end of what's on a page, in whole sentences, as it's remembered. */
function lastSaid(lines: string[]) {
  const said = lines.filter(Boolean).join(" ").match(/[^.?!]+[.?!]+/g) ?? [lines.join(" ")];
  const last = said.slice(-2).join("").trim();
  return last.length <= 70 ? last : said[said.length - 1].trim();
}

/** Something they once let stand, in their own hand. */
const YOURS = ({ text, from, at }: Standing): Paper => ({
  name: "notebook page",
  hand: "notebook",
  lines: [`${at}. ${The(from)}.`, "", ...wrap(sentence(text), 24), "", "This is my writing.", "I don't remember it."],
  gist: `A page in my own handwriting. "${sentence(text)}"`,
});

/** More that turns out to be written on something they've already read, once it's working against them. */
export const ADDED = [
  "you read this already",
  "they're reading it again",
  "read it aloud",
  "look up",
  "I like it when you stand still",
  "you breathe through your mouth when you read",
  "put it back where I left it",
];

/** Everything left lying about for this visit. Both of those it happened to have left as much. */
export function writePapers(past: Past, third: { household: Household; year: number }, standing: readonly Standing[], forges = false): Paper[] {
  const events: Event[] = [past, past.other];
  const one = (of: Paper[]) => shuffled(of)[0];
  const ofEvents = events.flatMap((e) => [
    { ...one(WHO[e.household](e.year)), of: { household: e.household } },
    { ...one(WHAT[e.happening](e.year)), of: { happening: e.happening } },
    { ...NOTICE(e, past.surnames[e.household]), of: { household: e.household } },
  ]);
  const [pictured] = shuffled(events);
  const pages = shuffled(NOTEBOOK).slice(0, 2);
  const left: Paper[] = [
    ...ofEvents,
    { ...NOTHING(third.household, third.year), of: { household: third.household } },
    { ...PHOTOGRAPH(pictured.household, pictured.year), of: { household: pictured.household } },
    ...pages.map((lines): Paper => ({ name: "notebook page", hand: "notebook", lines, gist: `A police notebook. "${lastSaid(lines)}"` })),
    ...(forges ? [FORGED(past)] : []),
    // With nobody to have done anything there's none.
    ...(past.happening === "left" ? [] : [KEYS(past)]),
  ];
  // Theirs come last and take no rolls, so that what's kept in the browser doesn't move the rest about.
  const own = standing.length > 0 ? [YOURS(standing[caseNumber % standing.length])] : [];
  return [...shuffled(left), ...own];
}

/** Breaks it into lines at most this long. */
export function wrap(text: string, most: number) {
  const lines: string[] = [""];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && last.length + word.length + 1 > most) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

// ---- How they're drawn ----

export const SHEET = { width: 512, height: 640 };
const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function paper(c: CanvasRenderingContext2D, color: string) {
  c.fillStyle = color;
  c.fillRect(0, 0, SHEET.width, SHEET.height);
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [rand(0, SHEET.width), rand(0, SHEET.height), rand(30, 150)];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(58,40,16,${rand(0.05, 0.2)})`);
    g.addColorStop(1, "rgba(58,40,16,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, SHEET.width, SHEET.height);
  }
}

const FONTS: Record<Exclude<Hand, "photograph">, { font: string; ink: string; color: string; left: number }> = {
  written: { font: "italic 38px 'Segoe Script', 'Brush Script MT', cursive", ink: "#1d2230", color: "#b8b09c", left: 34 },
  notebook: { font: "34px 'Segoe Print', 'Bradley Hand', cursive", ink: "#22345a", color: "#bdb9a6", left: 70 },
  typed: { font: "bold 29px 'Courier New', monospace", ink: "#26221c", color: "#b3aa92", left: 40 },
  printed: { font: "bold 33px Georgia, serif", ink: "#1c1814", color: "#aea58c", left: 40 },
};

/** `looks` is how many times it's been looked at, and `added` what's turned up on it since. */
export function drawPaper(c: CanvasRenderingContext2D, paper: Paper, looks = 0, added?: string) {
  paper.seed ??= Math.floor(Math.random() * 2 ** 32);
  const usual = Math.random;
  Math.random = rollOf(paper.seed);
  try {
    if (paper.draw) paper.draw(c);
    else drawHand(c, paper, looks);
  } finally {
    Math.random = usual;
  }
  if (!added || paper.hand === "photograph") return;
  c.save();
  c.translate(SHEET.width / 2, SHEET.height - 48);
  c.rotate(-0.04);
  c.textAlign = "center";
  c.font = "36px 'Segoe Print', 'Bradley Hand', cursive";
  c.fillStyle = "#5c140e";
  c.fillText(added, 0, 0, SHEET.width - 40);
  c.restore();
}

function drawHand(c: CanvasRenderingContext2D, { hand, lines, people }: Paper, looks: number) {
  if (hand === "photograph") return drawPhotograph(c, lines[0], people ?? [], looks);
  const { font, ink, color, left } = FONTS[hand];
  paper(c, color);
  if (hand === "written" || hand === "notebook") {
    c.fillStyle = "rgba(70,90,110,0.35)";
    for (let y = 80; y < SHEET.height; y += 56) c.fillRect(0, y, SHEET.width, 2);
  }
  if (hand === "notebook") {
    c.fillStyle = "rgba(150,50,40,0.45)";
    c.fillRect(52, 0, 2, SHEET.height);
    c.fillStyle = "#1a1712";
    for (let x = 30; x < SHEET.width; x += 46) c.fillRect(x, 8, 12, 20);
  }
  c.font = font;
  c.fillStyle = ink;
  c.textAlign = hand === "printed" ? "center" : "left";
  const step = hand === "typed" || hand === "printed" ? 48 : 56;
  lines.forEach((line, i) => {
    c.save();
    c.translate(hand === "printed" ? SHEET.width / 2 : left, 126 + i * step);
    c.rotate(hand === "typed" || hand === "printed" ? 0 : rand(-0.012, 0.012));
    c.globalAlpha = hand === "typed" ? rand(0.78, 1) : 1;
    c.fillText(line, 0, 0, SHEET.width - left - 24);
    c.restore();
  });
}

/** Somebody stands behind them who isn't one of them, and is nearer each time. */
function drawPhotograph(c: CanvasRenderingContext2D, caption: string, people: number[], looks: number) {
  paper(c, "#a89d82");
  const [x, y, w, h] = [40, 46, SHEET.width - 80, 450];
  const sky = c.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, "#6d6450");
  sky.addColorStop(0.62, "#82765c");
  sky.addColorStop(0.63, "#4c4433");
  sky.addColorStop(1, "#37301f");
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  // The house, behind them.
  c.fillStyle = "#4a412f";
  c.fillRect(x + 60, y + 110, w - 120, 190);
  c.beginPath();
  c.moveTo(x + 40, y + 112);
  c.lineTo(x + w / 2, y + 30);
  c.lineTo(x + w - 40, y + 112);
  c.fill();
  c.fillStyle = "#1d1810";
  for (const at of [100, 180, w - 200, w - 120]) c.fillRect(x + at, y + 150, 34, 54);
  c.fillRect(x + w / 2 - 16, y + 62, 32, 36);
  const person = (middle: number, floor: number, size: number, coat: string, face: string | null) => {
    const at = (x: number, up: number): [number, number] => [middle + x * size, floor - up * size];
    c.fillStyle = coat;
    c.beginPath();
    c.moveTo(...at(-0.12, 0));
    c.bezierCurveTo(...at(-0.15, 0.3), ...at(-0.13, 0.5), ...at(-0.15, 0.62));
    c.bezierCurveTo(...at(-0.15, 0.72), ...at(-0.07, 0.75), ...at(-0.035, 0.78));
    c.lineTo(...at(0.035, 0.78));
    c.bezierCurveTo(...at(0.07, 0.75), ...at(0.15, 0.72), ...at(0.15, 0.62));
    c.bezierCurveTo(...at(0.13, 0.5), ...at(0.15, 0.3), ...at(0.12, 0));
    c.fill();
    // Arms, hanging. Its are too long.
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(...at(side * 0.155, face ? 0.46 : 0.38), size * 0.035, size * (face ? 0.2 : 0.31), side * -0.06, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = face ?? coat;
    c.beginPath();
    c.ellipse(...at(0, 0.87), size * 0.062, size * 0.085, 0, 0, Math.PI * 2);
    c.fill();
    if (!face) return;
    c.fillStyle = "#241c12";
    c.beginPath();
    c.ellipse(...at(0, 0.915), size * 0.066, size * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    for (const side of [-1, 1]) {
      const [ex, ey] = at(side * 0.025, 0.875);
      c.fillRect(ex - size * 0.012, ey - 2, size * 0.024, size * 0.016);
    }
    const [mx, my] = at(0, 0.825);
    c.fillRect(mx - size * 0.018, my, size * 0.036, 2);
  };
  c.filter = "blur(1.2px)";
  // It, from a window to over their shoulders.
  const near = Math.min(4, looks);
  if (near === 0) person(x + w - 103, y + 206, 70, "#0c0906", null);
  else person(x + w / 2 + (near % 2 ? 70 : -60) / near, y + 300 + near * 30, 120 + near * 78, "#0c0906", null);
  const gap = Math.min(120, 320 / people.length);
  people.forEach((height, i) => person(x + w / 2 + (i - (people.length - 1) / 2) * gap, y + 420, 270 * height, i % 2 ? "#3a3122" : "#2e281d", "#b9a986"));
  // Whoever it was has been gone over with a pin.
  const last = x + w / 2 + ((people.length - 1) / 2) * gap;
  const face = y + 420 - 270 * people[people.length - 1] * 0.87;
  c.filter = "none";
  c.strokeStyle = "rgba(205,195,170,0.9)";
  c.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    c.beginPath();
    c.moveTo(last + rand(-20, 20), face + rand(-27, 27));
    c.lineTo(last + rand(-20, 20), face + rand(-27, 27));
    c.stroke();
  }
  const edge = c.createRadialGradient(x + w / 2, y + h / 2, 120, x + w / 2, y + h / 2, 330);
  edge.addColorStop(0, "rgba(10,7,3,0)");
  edge.addColorStop(1, "rgba(10,7,3,0.75)");
  c.fillStyle = edge;
  c.fillRect(x, y, w, h);
  c.fillStyle = "rgba(20,14,6,0.16)";
  for (let i = 0; i < 900; i++) c.fillRect(x + rand(0, w), y + rand(0, h), 2, 2);
  c.restore();
  c.fillStyle = "#1d2230";
  c.textAlign = "center";
  c.font = "italic 25px 'Segoe Script', 'Brush Script MT', cursive";
  c.fillText(caption, SHEET.width / 2, 556, SHEET.width - 50);
}
