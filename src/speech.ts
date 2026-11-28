/**
 * Talking, worked out a sample at a time: breath and a throat, through a mouth that moves from one sound of a word to the next.
 * It really says the words, as well as anybody could who's hardly breathing them. No recordings, so it can say anything.
 */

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
  s: hiss(5000, 1900, 0.34, 92), z: hiss(4800, 1900, 0.2, 70, 0.35), sh: hiss(2900, 1500, 0.34, 100), zh: hiss(2800, 1500, 0.2, 75, 0.35),
  f: hiss(4200, 4200, 0.12, 84), v: hiss(3800, 4200, 0.07, 56, 0.45), th: hiss(4600, 4200, 0.1, 80), dh: hiss(4000, 4200, 0.05, 44, 0.5),
  hh: { f: [500, 1450, 2450], voice: 0, breath: 0.75, hiss: 0, at: 3000, wide: 2000, ms: 60 },
};
/** Stopped, and let go: where the burst of it rings, how hard, whether there's voice behind it, and where the mouth is meanwhile. */
const STOPS: Record<string, [number, number, number, boolean, number]> = {
  p: [1000, 1400, 0.2, false, 950], b: [900, 1200, 0.16, true, 950], t: [3900, 2200, 0.3, false, 1750], d: [3500, 2000, 0.2, true, 1750], k: [2000, 1200, 0.3, false, 2050], g: [1800, 1100, 0.2, true, 2050],
};
/** Two sounds run together. */
const GLIDES: Record<string, string[]> = { ey: ["eh", "iy"], ay: ["aa", "iy"], ow: ["ao", "uw"], aw: ["aa", "uw"], oy: ["ao", "iy"], ch: ["t", "sh"], j: ["d", "zh"] };

/** Words that aren't said as they're spelled. */
const WORDS = Object.fromEntries(
  `i:ay a:ax the:dh.ax you:y.uw your:y.ao.r my:m.ay is:ih.z it:ih.t its:ih.t.s was:w.ah.z were:w.er are:aa.r of:ah.v to:t.uw do:d.uw one:w.ah.n two:t.uw once:w.ah.n.s
  there:dh.eh.r their:dh.eh.r they:dh.ey them:dh.eh.m then:dh.eh.n that:dh.ae.t this:dh.ih.s than:dh.ae.n those:dh.ow.z these:dh.iy.z here:hh.iy.r where:w.eh.r who:hh.uw what:w.ah.t why:w.ay
  don't:d.ow.n.t won't:w.ow.n.t can't:k.ae.n.t i'm:ay.m i've:ay.v i'll:ay.l i'd:ay.d it's:ih.t.s that's:dh.ae.t.s you're:y.ao.r you've:y.uw.v he's:hh.iy.z she's:sh.iy.z isn't:ih.z.ax.n.t wasn't:w.ah.z.ax.n.t didn't:d.ih.d.ax.n.t
  have:hh.ae.v said:s.eh.d says:s.eh.z some:s.ah.m come:k.ah.m something:s.ah.m.th.ih.ng somebody:s.ah.m.b.ax.d.iy nobody:n.ow.b.ax.d.iy anybody:eh.n.iy.b.ax.d.iy anyone:eh.n.iy.w.ah.n nothing:n.ah.th.ih.ng
  police:p.ax.l.iy.s heart:hh.aa.r.t voice:v.oy.s house:hh.aw.s light:l.ay.t night:n.ay.t right:r.ay.t dispatch:d.ih.s.p.ae.ch hear:hh.iy.r heard:hh.er.d again:ax.g.eh.n door:d.ao.r dark:d.aa.r.k
  be:b.iy me:m.iy we:w.iy he:hh.iy she:sh.iy no:n.ow so:s.ow go:g.ow gone:g.ao.n could:k.uh.d would:w.uh.d should:sh.uh.d good:g.uh.d look:l.uh.k put:p.uh.t know:n.ow knew:n.y.uw now:n.aw how:hh.aw down:d.aw.n
  never:n.eh.v.er ever:eh.v.er every:eh.v.r.iy over:ow.v.er other:ah.dh.er into:ih.n.t.uw little:l.ih.t.ax.l people:p.iy.p.ax.l still:s.t.ih.l wait:w.ey.t only:ow.n.l.iy alone:ax.l.ow.n always:ao.l.w.ey.z all:ao.l
  hold:hh.ow.l.d cold:k.ow.l.d old:ow.l.d walk:w.ao.k walking:w.ao.k.ih.ng talk:t.ao.k watch:w.ao.ch water:w.ao.t.er room:r.uw.m real:r.iy.l sure:sh.uh.r crying:k.r.ay.ih.ng coming:k.ah.m.ih.ng move:m.uw.v turn:t.er.n
  mother:m.ah.dh.er father:f.aa.dh.er child:ch.ay.l.d behind:b.ax.hh.ay.n.d find:f.ay.n.d kind:k.ay.n.d quiet:k.w.ay.ax.t please:p.l.iy.z safe:s.ey.f sorry:s.ao.r.iy stay:s.t.ey thank:th.ae.ng.k friend:f.r.eh.n.d
  bed:b.eh.d red:r.eh.d fed:f.eh.d led:l.eh.d she'd:sh.iy.d he'd:hh.iy.d we'd:w.iy.d they'd:dh.ey.d you'd:y.uw.d o'clock:ax.k.l.aa.k oh:ow four:f.ao.r seven:s.eh.v.ax.n fourteen:f.ao.r.t.iy.n nineteen:n.ay.n.t.iy.n twenty:t.w.eh.n.t.iy thirty:th.er.t.iy forty:f.ao.r.t.iy fifty:f.ih.f.t.iy ninety:n.ay.n.t.iy`
    .split(/\s+/)
    .map((entry) => entry.split(":") as [string, string]),
);
/** As they're spelled, the longest first. */
const SPELLED: [RegExp, string][] = (
  [
    ["tion", "sh.ax.n"], ["ought", "ao.t"], ["ough", "ao"], ["augh", "ao"], ["eigh", "ey"], ["igh", "ay"], ["tch", "ch"], ["dge", "j"], ["ing$", "ih.ng"], ["ed$", "d"], ["le$", "ax.l"],
    ["sh", "sh"], ["ch", "ch"], ["th", "th"], ["ph", "f"], ["wh", "w"], ["ck", "k"], ["ng", "ng"], ["nk", "ng.k"], ["qu", "k.w"], ["kn", "n"], ["wr", "r"], ["ss", "s"], ["ll", "l"], ["tt", "t"], ["pp", "p"], ["ff", "f"], ["nn", "n"], ["mm", "m"], ["rr", "r"], ["dd", "d"], ["bb", "b"], ["gg", "g"],
    ["ee", "iy"], ["ea", "iy"], ["oo", "uw"], ["ou", "aw"], ["ow", "ow"], ["oa", "ow"], ["ai", "ey"], ["ay", "ey"], ["oi", "oy"], ["oy", "oy"], ["au", "ao"], ["aw", "ao"], ["ew", "y.uw"], ["ie", "iy"], ["er", "er"], ["ir", "er"], ["ur", "er"], ["ar", "aa.r"], ["or", "ao.r"],
    ["a(?=[^aeiouy]e$)", "ey"], ["i(?=[^aeiouy]e$)", "ay"], ["o(?=[^aeiouy]e$)", "ow"], ["u(?=[^aeiouy]e$)", "uw"], ["e$", ""], ["y$", "iy"], ["^y", "y"], ["c(?=[eiy])", "s"], ["g(?=[ei])", "j"], ["x", "k.s"],
    ["a", "ae"], ["e", "eh"], ["i", "ih"], ["o", "aa"], ["u", "ah"], ["y", "ih"], ["c", "k"], ["q", "k"], ["h", "hh"], ["j", "j"],
  ] as [string, string][]
).map(([letters, said]) => [new RegExp(letters.startsWith("^") ? letters : `^(?:${letters})`), said]);

function soundsOf(word: string) {
  const known = WORDS[word];
  const out: string[] = [];
  if (known !== undefined) out.push(...known.split("."));
  else {
    const all = word.replace(/[^a-z]/g, "");
    for (let left = all; left; ) {
      const rule = SPELLED.find(([letters]) => (letters.source.startsWith("^y") ? left === all : true) && letters.test(left));
      const taken = rule ? rule[0].exec(left)![0] : left[0];
      const said = rule ? rule[1] : left[0];
      if (said) out.push(...said.split("."));
      left = left.slice(taken.length);
    }
  }
  return out.flatMap((s) => GLIDES[s] ?? [s]).filter((s) => s in PHONES || s in STOPS);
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
const OPENS = 1.8;
/** The share of each beat of the voice that it's open for, and how much there is of what's made at the teeth. */
const OPEN = 0.6;
const HISSES = 0.4;
const REST: Phone = { f: [500, 1450, 2450], voice: 0, breath: 0, hiss: 0, at: 4000, wide: 2000, ms: 0 };

interface Moment extends Phone {
  seconds: number;
  /** Of the voice, against its usual. */
  pitch: number;
}

/** What the mouth does, one thing after another. */
function plan(line: string, { uneven }: Throat): Moment[] {
  const out: Moment[] = [];
  const words = figuresSaid(line).toLowerCase().replace(/[’]/g, "'").replace(/—/g, ", ").split(/\s+/).filter(Boolean);
  const push = (phone: Phone, seconds: number, pitch: number) => out.push({ ...phone, seconds, pitch });
  const isAsked = line.includes("?");
  words.forEach((word, n) => {
    const through = n / Math.max(1, words.length - 1);
    // It falls as it goes on, or lifts to ask.
    const lilt = 1 + (0.1 - 0.2 * through + (isAsked && through > 0.75 ? 0.22 : 0)) * Math.min(1, uneven * 2) + rand(-0.06, 0.06) * uneven;
    const pace = 1 + rand(-0.24, 0.34) * uneven;
    const sounds = soundsOf(word.replace(/^[^a-z']+|[^a-z']+$/g, ""));
    sounds.forEach((name, i) => {
      const bends = lilt * (1 + 0.03 * uneven * Math.sin(i * 2 + n));
      const stop = STOPS[name];
      if (!stop) return push(PHONES[name], (PHONES[name].ms / 1000) * pace * (i === sounds.length - 1 ? 1.12 : 1), bends);
      const [at, wide, strength, isVoiced, locus] = stop;
      const after = PHONES[sounds[i + 1]] ?? REST;
      const next: Phone = { ...after, f: [230, 0.6 * locus + 0.4 * after.f[1], after.f[2]] };
      push({ ...next, voice: isVoiced ? 0.12 : 0, breath: 0, hiss: 0 }, 0.048 * pace, bends);
      push({ ...next, voice: 0, breath: 0.12, hiss: strength, at, wide }, 0.013, bends);
      if (!isVoiced) push({ ...after, voice: 0, breath: 0.4, hiss: 0 }, 0.032 * pace, bends);
    });
    const ends = /[.?!…]["']?$/.test(word) ? 0.3 : /[,;:]["']?$/.test(word) ? 0.17 : 0.028;
    const isLast = n === words.length - 1;
    if (isLast) return;
    const gap = ends * (1 + rand(-0.3, 0.6) * uneven);
    // Somebody alive stops to breathe.
    if (uneven > 0.5 && ends > 0.25) {
      push(REST, gap * 0.35, 1);
      push({ ...REST, f: [620, 1650, 2700], breath: 0.34 }, 0.2, 1);
    }
    push({ ...(out[out.length - 1] ?? REST), voice: 0, breath: 0.02, hiss: 0 }, gap, 1);
  });
  return out;
}

/** Rings at one frequency, and passes what's under it. */
class Resonator {
  private a = 1;
  private b = 0;
  private c = 0;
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

/** What a throat does, step by step. */
export interface Utterance {
  throat: Throat;
  steps: number;
  track: Record<"f1" | "f2" | "f3" | "voice" | "breath" | "hiss" | "at" | "wide" | "pitch", Float32Array>;
}

const PER_STEP = Math.round(STEP * SPOKEN_RATE);
/** Seconds. */
export const takes = ({ steps }: Utterance) => (steps * PER_STEP) / SPOKEN_RATE;

/** How the line will be said, which is little work. `seconds` is how long it should take, if it matters. */
export function utter(line: string, throat: Throat, seconds?: number): Utterance {
  const moments = plan(line, throat);
  if (moments.length === 0) moments.push({ ...REST, seconds: 0.2, pitch: 1 });
  const natural = moments.reduce((sum, m) => sum + m.seconds, 0);
  const stretch = throat.slow ?? (seconds ? Math.min(1.9, Math.max(0.75, (seconds - 0.12) / natural)) : 1.1);
  // A line as it would be moment by moment, and then no faster than a mouth can go.
  const steps = Math.ceil((natural * stretch + 0.16) / STEP);
  const track = { f1: new Float32Array(steps), f2: new Float32Array(steps), f3: new Float32Array(steps), voice: new Float32Array(steps), breath: new Float32Array(steps), hiss: new Float32Array(steps), at: new Float32Array(steps), wide: new Float32Array(steps), pitch: new Float32Array(steps) };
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
  }
  for (const name of ["f1", "f2", "f3", "pitch"] as const) smooth(track[name], MOVES);
  for (const name of ["voice", "breath", "hiss"] as const) smooth(track[name], OPENS);
  return { throat, steps, track };
}

/** It, said, which is a lot. */
export function speak({ throat, steps, track }: Utterance): Sample {
  const out: Sample = new Float32Array(steps * PER_STEP);
  const { size, voiced, uneven, rough = 0 } = throat;
  const mouth = [0, 1, 2, 3, 4].map(() => new Resonator());
  const teeth = [new Resonator(), new Resonator()];
  // A whisper's first formant is higher.
  const open = 1 + 0.2 * (1 - voiced);
  let [phase, catches, tilt, lastTilt, lastHiss, soft] = [0, 0, 0, 0, 0, 0];
  let flutter = 0;
  const breathy = 1 - voiced;
  // The upper two stay where they are.
  mouth[3].tune(3500 * size, 260);
  mouth[4].tune(4400 * size, 380);
  for (let i = 0; i < steps; i++) {
    mouth[0].tune(track.f1[i] * size * open, 70 + 90 * breathy);
    mouth[1].tune(track.f2[i] * size, 95 + 80 * breathy);
    mouth[2].tune(track.f3[i] * size, 140 + 90 * breathy);
    teeth[0].tune(track.at[i] * Math.sqrt(size), track.wide[i]);
    teeth[1].tune(track.at[i] * 1.25 * Math.sqrt(size), track.wide[i] * 1.3);
    flutter += (rand(-1, 1) - flutter) * 0.25;
    if (Math.random() < 0.03 * rough) catches = rand(0.4, 1);
    catches *= 0.9;
    const f0 = throat.pitch * track.pitch[i] * (1 + 0.035 * uneven * flutter - 0.35 * catches * rough);
    const voice = track.voice[i] * voiced * (1 - 0.5 * catches * rough);
    const air = track.breath[i] + track.voice[i] * (0.14 + 0.86 * breathy);
    for (let n = 0; n < PER_STEP; n++) {
      phase += f0 / SPOKEN_RATE;
      if (phase >= 1) phase -= 1 + rand(-0.012, 0.012) * (0.4 + uneven);
      const p = Math.max(0, phase) / OPEN;
      // It opens slowly and shuts all at once, and the shutting is what rings.
      const pulse = p < 1 ? 2 * p - 3 * p * p : 0;
      const isOpen = p < 1 ? p : 0;
      tilt += (rand(-1, 1) - tilt) * 0.42;
      const puff = tilt - lastTilt;
      lastTilt = tilt;
      // With voice in it, the breath comes in puffs.
      let y = 0.85 * voice * pulse + 0.95 * air * (puff + 0.18 * tilt) * (1 - 0.6 * voiced + 1.2 * voiced * isOpen);
      for (const part of mouth) y = part.next(y);
      const hissed = teeth[1].next(teeth[0].next(rand(-1, 1) * track.hiss[i]));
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
