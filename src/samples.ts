/**
 * Sounds worked out a sample at a time: something is struck or rubbed, and what it's made of rings. Every call comes out a
 * little different. All of them are equally loud, so that how loud each one is in the game is only decided where it's played.
 */

export type Floor = "planks" | "lino" | "tiles" | "concrete" | "porch" | "grass" | "carpet";
/** What something sounds like when it's dropped: what it's made of, and for a few things what's in them or on them. */
export type Material = "tin" | "brass" | "bell" | "watch" | "key" | "camera" | "recorder" | "china" | "glass" | "paper" | "rubber" | "cloth" | "wood" | "box" | "frame";
type Sample = Float32Array<ArrayBuffer>;
/** Frequency, seconds to fade by 60 dB, and strength. */
type Mode = [number, number, number];

let rate = 44100;
export function setRate(sampleRate: number) {
  rate = sampleRate;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const blank = (seconds: number): Sample => new Float32Array(Math.ceil(seconds * rate));
const at = (seconds: number) => Math.round(seconds * rate);
/** A little off, either way. */
const about = (value: number, by = 0.08) => value * rand(1 - by, 1 + by);

function add(out: Sample, what: Sample, from = 0, gain = 1) {
  const start = at(from);
  for (let i = 0; i < what.length && start + i < out.length; i++) out[start + i] += what[i] * gain;
}

/** To a peak of 1, so that parts can be mixed by how strong they should be. */
function unit(out: Sample) {
  let peak = 1e-9;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return out;
}

// ---- What sets things ringing ----

/** A blow. Harder things touch for less time, so there's more high in it. */
function blow(out: Sample, from: number, contact: number, force: number) {
  const length = Math.max(2, at(contact));
  for (let i = 0; i < length && at(from) + i < out.length; i++) out[at(from) + i] += force * Math.sin((Math.PI * i) / length) ** 2 * (1 + rand(-0.25, 0.25));
}

/** Noise between two frequencies, shaped by `level` over 0..1. */
function noise(seconds: number, low: number, high: number, level: (t: number) => number) {
  const out = blank(seconds);
  let [a, b, c] = [0, 0, 0];
  const [up, down] = [1 - Math.exp((-2 * Math.PI * high) / rate), 1 - Math.exp((-2 * Math.PI * low) / rate)];
  for (let i = 0; i < out.length; i++) {
    a += (rand(-1, 1) - a) * up;
    b += (a - b) * up;
    c += (b - c) * down;
    out[i] = (b - c) * level(i / out.length);
  }
  return unit(out);
}

const fadeOut = (power: number, attack = 0.02) => (t: number) => Math.min(1, t / attack) * (1 - t) ** power;

/** Everything that rings, set going by whatever is in `by`. */
function ring(by: Sample, modes: Mode[]) {
  const out: Sample = new Float32Array(by.length);
  for (const [frequency, fade, strength] of modes) {
    if (frequency > rate * 0.45) continue;
    const turn = (2 * Math.PI * frequency) / rate;
    const keep = Math.exp(-6.91 / (fade * rate));
    const [k1, k2, gain] = [2 * keep * Math.cos(turn), -keep * keep, strength * Math.sin(turn)];
    let [y1, y2] = [0, 0];
    for (let i = 0; i < by.length; i++) {
      const y = k1 * y1 + k2 * y2 + gain * by[i];
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
  return unit(out);
}

const modes = (base: number, ratios: number[], fade: number, spread: number): Mode[] =>
  ratios.map((r, i): Mode => [about(base * r, spread), about(fade / (1 + 0.55 * i), 0.2), about(1 / (1 + 0.5 * i), 0.35)]);

const panel = (base: number, fade = 0.16) => modes(base, [1, 1.57, 2.21, 2.93, 3.71, 4.8, 6.3], fade, 0.06);
const iron = (base: number, fade = 0.07) => modes(base, [1, 1.41, 2.09, 2.71, 3.64], fade, 0.07);
const glass = (base: number, fade = 0.09) => modes(base, [1, 1.83, 2.76, 3.9], fade, 0.04);

/** A part that catches and lets go, again and again, as dry hinges and boards do. `speed` is how often, per second. */
function stickSlip(out: Sample, from: number, seconds: number, speed: (t: number) => number, force: (t: number) => number) {
  let t = 0;
  while (t < 1) {
    const now = from + t * seconds;
    if (at(now) + 8 >= out.length) return;
    // Now and then it doesn't let go.
    if (Math.random() > 0.07) {
      const strength = force(t) * rand(0.55, 1.15);
      const length = at(rand(0.00025, 0.0007));
      for (let i = 0; i < length; i++) out[at(now) + i] += strength * Math.exp((-4 * i) / length) * (i ? rand(-0.4, 1) : 1);
    }
    t += (rand(0.82, 1.18) / Math.max(3, speed(t))) / seconds;
  }
}

/** A line that wanders through a few values, to be read over 0..1. */
function wander(...values: number[]) {
  const points = values.map((v) => about(v, 0.18));
  return (t: number) => {
    const x = Math.min(0.9999, Math.max(0, t)) * (points.length - 1);
    const i = Math.floor(x);
    const s = (1 - Math.cos((x - i) * Math.PI)) / 2;
    return points[i] + (points[i + 1] - points[i]) * s;
  };
}

const swell = (power = 0.7) => (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** power;

/** To the same loudness: how strong its strongest tenth of a second is, leaving out what's too low to hear well. */
function level(out: Sample, loops = false) {
  // Nothing may start or end on a step, unless it goes round.
  const edge = loops ? 0 : Math.min(at(0.0008), out.length >> 2);
  for (let i = 0; i < edge; i++) {
    out[i] *= i / edge;
    out[out.length - 1 - i] *= i / edge;
  }
  const window = at(0.1);
  const pole = Math.exp((-2 * Math.PI * 70) / rate);
  let [low, sum, most] = [0, 0, 0];
  const squares = new Float32Array(window);
  for (let i = 0; i < out.length; i++) {
    low = low * pole + out[i] * (1 - pole);
    const square = (out[i] - low) ** 2;
    sum += square - squares[i % window];
    squares[i % window] = square;
    most = Math.max(most, sum);
  }
  const scale = 0.1 / Math.sqrt(Math.max(1e-12, most / window));
  for (let i = 0; i < out.length; i++) out[i] *= scale;
  return out;
}

// ---- Doors ----

const HINGE: Mode[] = [[330, 0.05, 0.5], [560, 0.045, 0.8], [905, 0.04, 1], [1380, 0.03, 0.8], [2150, 0.022, 0.5], [3300, 0.015, 0.3]];

/** The tongue of a latch, and the spring of its handle. */
function latch(out: Sample, from: number, force = 1) {
  const metal = blank(0.16);
  blow(metal, 0, 0.0005, 0.7);
  blow(metal, rand(0.028, 0.06), 0.0004, 1);
  const wood = blank(0.16);
  blow(wood, 0.03, 0.003, 1);
  add(out, ring(metal, iron(rand(1900, 2700), 0.045)), from, 0.5 * force);
  add(out, ring(wood, panel(rand(210, 290), 0.09)), from, 0.35 * force);
}

function creaking(seconds: number) {
  const by = blank(seconds + 0.1);
  const kind = pick(["chirps", "groan", "squeal", "dry"] as const);
  if (kind === "chirps") {
    let from = 0.02;
    while (from < seconds - 0.12) {
      const length = rand(0.08, 0.24);
      const pitch = rand(90, 230);
      stickSlip(by, from, Math.min(length, seconds - from), wander(pitch * 0.7, pitch, pitch * rand(0.9, 1.5)), swell());
      from += length + rand(0.03, 0.2);
    }
  } else if (kind === "groan") {
    stickSlip(by, 0, seconds, wander(38, 85, 120, 70, 52), swell(0.5));
  } else if (kind === "squeal") {
    const pitch = rand(260, 430);
    stickSlip(by, rand(0.02, 0.15), seconds * rand(0.5, 0.75), wander(pitch * 0.8, pitch, pitch * 1.25, pitch * 0.95), swell(0.6));
    stickSlip(by, seconds * 0.6, seconds * 0.38, wander(80, 50, 40), (t) => 0.6 * (1 - t));
  } else {
    // Hardly more than ticking.
    stickSlip(by, 0, seconds, wander(22, 34, 26, 14), (t) => 0.7 * swell(0.4)(t) * (Math.random() < 0.6 ? 1 : 0.25));
  }
  const pitch = rand(0.86, 1.18);
  const out = ring(by, HINGE.map(([f, fade, s]): Mode => [about(f * pitch, 0.05), about(fade, 0.2), about(s, 0.3)]));
  // The door itself hums along.
  add(out, ring(by, panel(rand(105, 150), 0.12)), 0, 0.35);
  return out;
}

export function doorOpen() {
  const out = blank(1.35);
  latch(out, 0, 1.1);
  add(out, level(creaking(rand(0.85, 1.05))), 0.13, 1.5);
  // The air it moves.
  add(out, noise(1.1, 60, 380, swell(1)), 0.12, 0.12);
  return level(out);
}

export function doorClose() {
  const out = blank(1.2);
  add(out, level(creaking(rand(0.8, 0.95))), 0.02, 1.5);
  add(out, noise(1, 60, 420, (t) => t * swell(1)(t)), 0.05, 0.14);
  return level(out);
}

/** It meets its frame, and the latch drops in. */
export function doorShut() {
  const out = blank(0.6);
  const by = blank(0.6);
  blow(by, 0, rand(0.004, 0.006), 1);
  blow(by, rand(0.03, 0.05), 0.005, rand(0.2, 0.4));
  add(out, ring(by, panel(rand(78, 108), 0.22)));
  add(out, noise(0.09, 250, 2200, fadeOut(3)), 0, 0.5);
  latch(out, rand(0.012, 0.03), 0.9);
  return level(out);
}

/** A handle tried against something holding it. */
export function doorRattle() {
  const out = blank(0.85);
  let from = 0;
  for (let i = 0, count = 3 + Math.floor(rand(0, 3)); i < count; i++) {
    latch(out, from, rand(0.5, 1));
    const by = blank(0.2);
    blow(by, 0, 0.004, rand(0.5, 1));
    add(out, ring(by, panel(rand(95, 130), 0.12)), from + 0.01, 0.8);
    from += rand(0.085, 0.16);
  }
  return level(out);
}

export function doorSlam() {
  const out = blank(1.1);
  const by = blank(1.1);
  blow(by, 0, 0.0035, 1);
  blow(by, rand(0.018, 0.03), 0.004, 0.45);
  add(out, ring(by, panel(rand(62, 84), 0.4)));
  add(out, ring(by, panel(rand(170, 230), 0.16)), 0, 0.5);
  // The frame takes it.
  add(out, noise(0.16, 500, 5200, fadeOut(4, 0.005)), 0, 0.9);
  add(out, noise(0.5, 50, 260, fadeOut(2.5, 0.01)), 0, 0.6);
  // Whatever's loose.
  for (let t = rand(0.04, 0.07); t < 0.55; t += rand(0.025, 0.11)) {
    const tick = blank(0.08);
    blow(tick, 0, 0.0005, 1);
    add(out, ring(tick, iron(rand(1500, 3400), 0.035)), t, 0.22 * (1 - t / 0.6));
  }
  for (let t = 0.12; t < 0.9; t += rand(0.03, 0.12)) add(out, noise(0.012, 2500, 7000, fadeOut(2)), t, 0.12 * (1 - t));
  return level(out);
}

/** A hinge turning very slowly, each catch on its own. */
export function doorGroan() {
  const by = blank(2.6);
  stickSlip(by, 0, 2.45, wander(9, 15, 24, 11, 30, 17, 8), (t) => swell(0.35)(t) * (Math.sin(t * 19) > -0.75 ? 1 : 0.1));
  const out = ring(by, HINGE.map(([f, fade, s], i): Mode => [about(f * 0.72, 0.08), about(fade * 1.5, 0.2), s / (1 + 0.25 * i)]));
  add(out, ring(by, panel(rand(95, 130), 0.2)), 0, 0.5);
  return level(out);
}

/** A latch slipping, and the door just leaving its frame. */
export function doorCrack() {
  const out = blank(0.6);
  latch(out, 0, 0.7);
  const by = blank(0.5);
  stickSlip(by, 0, rand(0.15, 0.3), wander(18, 30, 14), (t) => 0.6 * (1 - t));
  add(out, ring(by, HINGE.map(([f, fade, s]): Mode => [about(f * 0.9, 0.06), fade, s])), 0.1, 0.35);
  return level(out);
}

/** A door brought up by its stop, or coming off its frame. */
export function doorThud() {
  const out = blank(0.5);
  const by = blank(0.5);
  blow(by, 0, rand(0.003, 0.005), 1);
  add(out, ring(by, panel(rand(95, 135), 0.18)));
  add(out, noise(0.06, 300, 2400, fadeOut(3)), 0, 0.35);
  const knob = blank(0.12);
  blow(knob, rand(0.01, 0.02), 0.0005, 1);
  add(out, ring(knob, iron(rand(1700, 2500), 0.04)), 0, 0.2);
  return level(out);
}

/** A drawer dragged on its runners, and brought up short. */
export function drawer() {
  const out = blank(0.75);
  const length = rand(0.34, 0.46);
  const by = blank(length + 0.05);
  stickSlip(by, 0, length, wander(130, 260, 340, 180), swell(0.5));
  add(out, level(ring(by, panel(rand(260, 360), 0.05))), 0, 0.9);
  add(out, noise(length, 300, 2600, swell(0.7)), 0, 0.14);
  const stop = blank(0.3);
  blow(stop, 0, 0.0022, 1);
  blow(stop, rand(0.02, 0.05), 0.002, 0.4);
  add(out, ring(stop, panel(rand(190, 260), 0.09)), length, 0.32);
  // What's in it.
  for (let t = rand(0.1, 0.2); t < length + 0.1; t += rand(0.05, 0.16)) {
    const tick = blank(0.1);
    blow(tick, 0, 0.0005, 1);
    add(out, ring(tick, iron(rand(1800, 3600), 0.04)), t, rand(0.02, 0.1));
  }
  return level(out);
}

/** A small door coming off its catch, on a small hinge. */
export function cupboard() {
  const out = blank(0.7);
  const catches = blank(0.14);
  blow(catches, 0, 0.0007, 1);
  add(out, ring(catches, panel(rand(520, 760), 0.045)), 0, 0.6);
  const by = blank(0.6);
  const pitch = rand(140, 330);
  stickSlip(by, 0, rand(0.35, 0.5), wander(pitch * 0.6, pitch, pitch * rand(0.8, 1.4)), swell(0.7));
  add(out, level(ring(by, HINGE.map(([f, fade, s]): Mode => [about(f * 1.5, 0.08), fade * 0.7, s]))), 0.05, 0.5);
  return level(out);
}

export function cupboardShut() {
  const out = blank(0.35);
  const by = blank(0.35);
  blow(by, 0, 0.0016, 1);
  blow(by, rand(0.02, 0.04), 0.0016, rand(0.2, 0.45));
  add(out, ring(by, panel(rand(230, 340), 0.09)));
  return level(out);
}

/** Old pipes with nothing in them: a groan, and a few knocks going away through the walls. */
export function pipes() {
  const out = blank(1.7);
  const by = blank(1);
  stickSlip(by, 0, rand(0.5, 0.8), wander(34, 58, 80, 46), swell(0.6));
  add(out, level(ring(by, modes(rand(150, 210), [1, 1.48, 2.3, 3.1, 4.4], 0.22, 0.05))), 0, 0.8);
  for (let t = rand(0.3, 0.6), f = 1; t < 1.4; t += rand(0.12, 0.3), f *= 0.72) {
    const knock = blank(0.3);
    blow(knock, 0, 0.0012, 1);
    add(out, ring(knock, iron(rand(380, 560), 0.16)), t, 0.6 * f);
  }
  add(out, noise(0.4, 1500, 6000, fadeOut(1.5, 0.2)), 0.05, 0.08);
  return level(out);
}

/**
 * A cistern let go: the handle, the bowl rushing and churning and gulped away, and the tank filling again behind it, a thin hiss
 * that rises as it fills and stops.
 */
export function flush() {
  const out = blank(7.5);
  const lever = blank(0.3);
  blow(lever, 0, 0.0009, 1);
  add(out, ring(lever, iron(rand(850, 1200), 0.05)), 0, 0.3);
  add(out, ring(lever, panel(rand(190, 260), 0.06)), 0.015, 0.25);
  const rush = rand(2.3, 2.9);
  const churn = rand(40, 60);
  add(out, noise(rush, 220, 2400, (t) => Math.min(1, t * 9) * (1 - t) ** 0.6 * (0.7 + 0.3 * Math.sin(t * churn + Math.sin(t * 15) * 3))), 0.12, 1);
  add(out, noise(rush * 0.8, 1200, 5500, (t) => Math.min(1, t * 7) * (1 - t) ** 1.6), 0.15, 0.3);
  // The last of it going down, in gulps.
  for (let i = 0, t = 0.12 + rush * 0.72; i < 4; i++, t += rand(0.14, 0.24)) add(out, noise(0.2, 110, 650, fadeOut(1.4, 0.03)), t, 0.55 * (1 - 0.2 * i));
  const fills = rand(3.6, 4.2);
  add(out, noise(fills, 1700, 7000, (t) => Math.min(1, t * 4) * Math.min(1, (1 - t) * 12) * (0.6 + 0.4 * t)), 0.12 + rush * 0.9, 0.2);
  return level(out);
}

/** One note of a piano nobody has tuned: two of its strings don't agree, and the felt's gone hard. `key` is in semitones from middle C. */
export function pianoNote(key: number) {
  const base = 261.6 * 2 ** (key / 12);
  const seconds = 2.2;
  const out = blank(seconds);
  const by = blank(seconds);
  blow(by, 0.004, 0.0012, 1);
  for (const detune of [1, 1 + rand(0.003, 0.009), 1 - rand(0.001, 0.006)]) {
    const strings = [1, 2, 3, 4, 5, 6, 8].map((n): Mode => [base * detune * n * Math.sqrt(1 + 0.0006 * n * n), (2.6 / (1 + 0.35 * n)) * Math.min(1.2, 220 / base + 0.4), 1 / n ** 1.15]);
    add(out, ring(by, strings), 0, 0.6);
  }
  const wood = blank(0.2);
  blow(wood, 0, 0.003, 1);
  add(out, ring(wood, panel(rand(130, 180), 0.06)), 0, 0.14);
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - i) / at(0.4));
  return level(out);
}

/** A bolt shot home. */
export function bolt() {
  const out = blank(0.5);
  const slide = rand(0.09, 0.17);
  const scrape = blank(slide);
  stickSlip(scrape, 0, slide, wander(240, 420, 600), (t) => 0.3 + 0.7 * t);
  add(out, ring(scrape, iron(rand(1300, 1800), 0.03)), 0, 0.5);
  const by = blank(0.3);
  blow(by, 0, 0.0007, 1);
  blow(by, rand(0.02, 0.035), 0.0007, 0.35);
  add(out, ring(by, iron(rand(820, 1150), 0.11)), slide, 1);
  const wood = blank(0.3);
  blow(wood, 0, 0.003, 1);
  add(out, ring(wood, panel(rand(110, 150), 0.15)), slide, 0.9);
  return level(out);
}

// ---- Windows and curtains ----

/** A sash running up or down in its frame, with the pane loose in it. */
export function sash() {
  const out = blank(1);
  const by = blank(1);
  const length = rand(0.75, 0.92);
  const catches = wander(1, 0.5, 1.2, 0.35, 0.9, 0.6);
  stickSlip(by, 0, length, wander(70, 130, 95, 150, 80), (t) => swell(0.4)(t) * catches(t));
  add(out, ring(by, panel(rand(190, 260), 0.07)), 0, 1.2);
  const rough = noise(length, 180, 1500, (t) => swell(0.4)(t) * catches(t) ** 2 * (0.55 + 0.45 * Math.sin(t * 97 + 5 * Math.sin(t * 23))));
  add(out, rough, 0, 0.4);
  for (let t = 0.05; t < length; t += rand(0.04, 0.16)) {
    const tick = blank(0.06);
    blow(tick, 0, 0.0005, 1);
    add(out, ring(tick, glass(rand(1700, 2600), 0.03)), t, 0.16 * catches(t / length));
  }
  return level(out);
}

const shudder = (out: Sample, from: number, seconds: number, strength: number) => {
  for (let t = 0; t < seconds; t += rand(0.016, 0.06)) {
    const tick = blank(0.12);
    blow(tick, 0, 0.0004, 1);
    add(out, ring(tick, glass(rand(1500, 2900), 0.07)), from + t, strength * (1 - t / seconds) * rand(0.4, 1));
  }
};

export function sashShut() {
  const out = blank(0.6);
  const by = blank(0.6);
  blow(by, 0, 0.004, 1);
  add(out, ring(by, panel(rand(120, 160), 0.14)));
  shudder(out, 0.004, 0.16, 0.22);
  return level(out);
}

export function sashSlam() {
  const out = blank(0.95);
  const by = blank(0.95);
  blow(by, 0, 0.0025, 1);
  blow(by, 0.024, 0.003, 0.4);
  add(out, ring(by, panel(rand(92, 124), 0.24)));
  add(out, noise(0.12, 700, 6000, fadeOut(4, 0.005)), 0, 0.8);
  shudder(out, 0.004, 0.5, 0.45);
  return level(out);
}

/** A knuckle or a nail on glass. */
export function tap() {
  const out = blank(0.35);
  const by = blank(0.35);
  blow(by, 0, rand(0.0003, 0.0007), 1);
  add(out, ring(by, glass(rand(1050, 1650), 0.07)));
  add(out, ring(by, panel(rand(240, 340), 0.05)), 0, 0.5);
  return level(out);
}

/** Rings along a rail, and the cloth after them. */
export function curtain() {
  const out = blank(0.95);
  const length = rand(0.6, 0.8);
  add(out, noise(length + 0.1, 500, 3600, (t) => swell(0.6)(t) * (0.7 + 0.3 * Math.sin(t * 40 + Math.sin(t * 13) * 4))), 0, 1);
  for (let t = rand(0.02, 0.06); t < length; t += rand(0.05, 0.13)) {
    const tick = blank(0.09);
    blow(tick, 0, 0.0006, 1);
    add(out, ring(tick, iron(rand(2100, 3300), 0.035)), t, rand(0.08, 0.2));
  }
  return level(out);
}

// ---- Knocks, and things hitting things ----

/** Knuckles on a wall or a door, one knock. */
export function knock() {
  const out = blank(0.42);
  const by = blank(0.42);
  blow(by, 0, rand(0.0013, 0.0024), 1);
  // The other knuckles.
  blow(by, rand(0.004, 0.011), 0.002, rand(0.15, 0.5));
  add(out, ring(by, panel(rand(150, 215), 0.13)));
  add(out, ring(by, [[rand(78, 100), 0.14, 0.9]]));
  add(out, noise(0.02, 1200, 4500, fadeOut(3, 0.05)), 0, 0.3);
  return level(out);
}

/** After the first blow, it comes down again and again, closer together and weaker. */
function bounces(by: Sample, contact: number, first: number, gap: [number, number], weaker: number, least = 0.12) {
  for (let t = first, f = 0.5; f > least; t += rand(...gap), f *= weaker) blow(by, t, contact, f * rand(0.8, 1.1));
}

/** Little knocks of something loose inside, ringing as `modes`, soon after it lands. */
function loose(out: Sample, count: number, over: number, modes: () => Mode[], gain: number) {
  const by = blank(over + 0.1);
  for (let i = 0; i < count; i++) blow(by, rand(0.008, over) * (0.4 + (0.6 * i) / count), 0.0003, rand(0.3, 1) * (1 - (0.6 * i) / count));
  add(out, ring(by, modes()), 0, gain);
}

/** A tine of a comb, struck: almost a sine, and long. Some notes of a minor scale, around the A over middle C. */
function tine(out: Sample, from: number, gain: number) {
  const pitch = 880 * 2 ** (pick([-5, -2, 0, 3, 5, 7]) / 12);
  const by = blank(1.4);
  blow(by, 0, 0.0004, 1);
  add(out, ring(by, [[pitch, 1.3, 1], [pitch * 6.27, 0.12, 0.25], [pitch * 17.55, 0.03, 0.08]]), from, gain);
}

/** Dropped, or knocked into something: what it's made of rings, and some things have more to them. Not what it lands on. */
export function impact(material: Material) {
  const out = blank(material === "bell" ? 1.6 : material === "box" ? 1.4 : 0.7);
  const by = blank(out.length / rate);
  if (material === "tin") {
    // A thin sheet of it, with air inside, and a lid or a seam that won't sit still.
    blow(by, 0, 0.0008, 1);
    bounces(by, 0.0008, rand(0.05, 0.09), [0.03, 0.08], 0.55);
    add(out, ring(by, modes(rand(650, 1000), [1, 1.37, 1.93, 2.51, 3.12, 3.86, 4.73, 5.9], 0.14, 0.1)));
    add(out, ring(by, [[rand(170, 240), 0.07, 1]]), 0, 0.25);
    loose(out, 4, 0.12, () => iron(rand(2200, 3200), 0.02), 0.22);
  } else if (material === "brass") {
    // Solid and heavy for its size: it rings clear, and long.
    blow(by, 0, 0.0004, 1);
    bounces(by, 0.0004, rand(0.06, 0.1), [0.04, 0.1], 0.5);
    add(out, ring(by, modes(rand(1100, 1600), [1, 2.32, 4.25, 6.63], 0.45, 0.03)));
    add(out, ring(by, [[rand(300, 420), 0.05, 1]]), 0, 0.35);
  } else if (material === "bell") {
    // Its own clapper goes on striking it from inside after it's down.
    blow(by, 0, 0.0005, 1);
    for (let t = rand(0.05, 0.08), f = 0.7; f > 0.1; t += rand(0.06, 0.16), f *= 0.62) blow(by, t, 0.0004, f);
    add(out, ring(by, modes(rand(900, 1200), [1, 1.19, 1.5, 2, 2.66, 3.36], 1.1, 0.01)));
  } else if (material === "watch") {
    // A small case that clicks on its hinge, and a glass over its face.
    blow(by, 0, 0.0003, 1);
    bounces(by, 0.0003, rand(0.025, 0.045), [0.02, 0.04], 0.45, 0.1);
    add(out, ring(by, modes(rand(3000, 4000), [1, 1.62, 2.31, 3.08], 0.06, 0.05)));
    const lid = blank(0.1);
    blow(lid, rand(0.006, 0.016), 0.0002, 1);
    add(out, ring(lid, panel(rand(4800, 6200), 0.008)), 0, 0.55);
    add(out, ring(by, glass(rand(5200, 6800), 0.02)), 0, 0.25);
  } else if (material === "key") {
    // Bright and small, skittering a little.
    blow(by, 0, 0.0003, 1);
    bounces(by, 0.0003, rand(0.02, 0.04), [0.015, 0.04], 0.6, 0.08);
    add(out, ring(by, iron(rand(2600, 3600), 0.12)));
  } else if (material === "camera" || material === "recorder") {
    // A hard case, hollow, and whatever's in it rattling: a lens and a shutter, or the reels.
    blow(by, 0, 0.0018, 1);
    blow(by, rand(0.05, 0.08), 0.0016, 0.3);
    add(out, ring(by, panel(material === "camera" ? rand(620, 820) : rand(440, 600), 0.035)));
    add(out, ring(by, [[rand(170, 230), 0.05, 1]]), 0, 0.5);
    if (material === "camera") {
      loose(out, 3, 0.07, () => glass(rand(2800, 3600), 0.02), 0.2);
      loose(out, 1, 0.03, () => [[rand(3800, 4600), 0.12, 1]], 0.08);
    } else loose(out, 7, 0.2, () => panel(rand(1300, 1800), 0.02), 0.3);
  } else if (material === "china") {
    // A clink, and the thick of it under that.
    blow(by, 0, 0.0005, 1);
    bounces(by, 0.0005, rand(0.05, 0.08), [0.03, 0.06], 0.45);
    add(out, ring(by, modes(rand(1500, 2300), [1, 2.1, 3.3, 4.8], 0.08, 0.05)));
    add(out, ring(by, [[rand(420, 560), 0.03, 1]]), 0, 0.5);
  } else if (material === "glass") {
    blow(by, 0, 0.0004, 1);
    bounces(by, 0.0004, rand(0.06, 0.1), [0.04, 0.1], 0.55, 0.1);
    add(out, ring(by, glass(rand(1300, 2100), 0.16)));
  } else if (material === "paper") {
    blow(by, 0, 0.004, 1);
    add(out, noise(0.16, 300, 3000, fadeOut(3)), 0, 1);
    add(out, noise(0.2, 1500, 6000, fadeOut(2, 0.2)), rand(0.03, 0.08), 0.4);
  } else if (material === "rubber") {
    const pitch = rand(150, 190);
    for (let i = 0, phase = 0; i < at(0.22); i++) {
      const t = i / at(0.22);
      phase += (2 * Math.PI * pitch * (1 - 0.35 * t)) / rate;
      out[i] += Math.sin(phase) * (1 - t) ** 3 * 0.8;
    }
    add(out, noise(0.03, 400, 2500, fadeOut(3)), 0, 0.8);
  } else if (material === "cloth") {
    blow(by, 0, 0.008, 0.8);
    add(out, noise(0.2, 120, 1400, fadeOut(3)), 0, 1.2);
    // Its head is hard.
    const head = blank(0.2);
    blow(head, 0, 0.0007, 1);
    add(out, ring(head, glass(rand(700, 950), 0.05)), rand(0.02, 0.07), 0.35);
  } else {
    blow(by, 0, 0.0015, 1);
    bounces(by, 0.0015, rand(0.05, 0.09), [0.03, 0.07], 0.55);
    // A thin frame rings higher than a box, and the glass in it rattles.
    add(out, ring(by, panel(material === "frame" ? rand(650, 850) : rand(380, 560), 0.06)));
    if (material === "frame") loose(out, 3, 0.06, () => glass(rand(2400, 3200), 0.03), 0.3);
    // Knocked, the comb inside sounds a note.
    if (material === "box") tine(out, rand(0.004, 0.012), 0.22);
  }
  return level(out);
}

/** What it came down on, by itself, so that it can be the floor that's there. */
export function landing(floor: Floor) {
  const { modes, contact, scuff } = FLOORS[floor];
  const out = blank(0.3);
  const by = blank(0.3);
  blow(by, 0, contact * 1.3, 1);
  add(out, ring(by, modes()));
  add(out, noise(0.06, 0.5 * scuff[0], 0.5 * scuff[1], fadeOut(3)), 0, 0.15 * scuff[2]);
  return level(out);
}

/** Glass or china, broken on something hard: the crack of it, and the pieces coming down. */
export function shatter() {
  const out = blank(1.1);
  const by = blank(0.5);
  blow(by, 0, 0.0003, 1);
  blow(by, 0.006, 0.0004, 0.7);
  add(out, ring(by, glass(rand(1700, 2500), 0.1)), 0, 0.9);
  add(out, noise(0.09, 2200, 9000, fadeOut(2.5)), 0, 1);
  for (let i = 0, t = rand(0.02, 0.05); i < 22 && t < 0.9; i++, t += rand(0.008, 0.06) * (1 + i * 0.07)) {
    const piece = blank(0.14);
    blow(piece, 0, 0.0003, 1);
    add(out, ring(piece, glass(rand(2400, 6200), rand(0.03, 0.09))), t, rand(0.12, 0.5) * (1 - t));
  }
  return level(out);
}

/** A blow that lands on somebody. */
export function struck() {
  const out = blank(0.3);
  add(out, noise(0.16, 70, 700, fadeOut(3, 0.01)), 0, 1.6);
  add(out, noise(0.025, 800, 3000, fadeOut(2)), 0, 0.6);
  return level(out);
}

/** Somebody going down, in pieces. */
export function bodyFall() {
  const out = blank(1.2);
  let from = 0;
  for (const [weight, gap] of [[0.6, rand(0.14, 0.22)], [1, rand(0.16, 0.26)], [0.45, 0.2]]) {
    const by = blank(0.4);
    blow(by, 0, 0.007, weight);
    add(out, ring(by, panel(rand(62, 88), 0.2)), from, 1.2);
    add(out, noise(0.2, 80, 900, fadeOut(3, 0.03)), from, 0.5 * weight);
    from += gap;
  }
  add(out, noise(0.5, 400, 2500, swell(1)), 0.05, 0.06);
  return level(out);
}

// ---- Steps ----

/** What each floor does with a step: how hollow it is, how hard, and how much it scuffs. */
const FLOORS: Record<Floor, { modes: () => Mode[]; contact: number; scuff: [number, number, number]; creaks: number }> = {
  // Seldom, since the boards that give always give where they are (`board`): a creak anywhere at all was nothing to learn.
  planks: { modes: () => panel(rand(92, 138), 0.13), contact: 0.0032, scuff: [350, 2200, 0.28], creaks: 0.07 },
  lino: { modes: () => panel(rand(125, 165), 0.06), contact: 0.0042, scuff: [500, 3600, 0.4], creaks: 0 },
  tiles: { modes: () => [...panel(rand(170, 220), 0.05), ...glass(rand(1300, 1900), 0.03).map(([hz, fade, s]): Mode => [hz, fade, 2.2 * s])], contact: 0.0009, scuff: [900, 4200, 0.2], creaks: 0 },
  concrete: { modes: () => panel(rand(140, 185), 0.04), contact: 0.0018, scuff: [700, 4200, 0.5], creaks: 0 },
  porch: { modes: () => panel(rand(72, 104), 0.2), contact: 0.0036, scuff: [300, 1900, 0.35], creaks: 0.14 },
  grass: { modes: () => [[rand(60, 80), 0.06, 1]], contact: 0.012, scuff: [1300, 6000, 1], creaks: 0 },
  // The motel's: a thud with the pile over it, a brush of the boot, and now and then the board under.
  carpet: { modes: () => panel(rand(84, 112), 0.035), contact: 0.009, scuff: [600, 2800, 0.7], creaks: 0.06 },
};

function boardCreak(out: Sample, from: number, gain: number) {
  const length = rand(0.12, 0.3);
  const by = blank(length + 0.1);
  const pitch = rand(55, 130);
  stickSlip(by, 0, length, wander(pitch, pitch * rand(0.7, 1.5), pitch * 0.8), swell());
  add(out, level(ring(by, HINGE.slice(0, 4).map(([f, fade, s]): Mode => [about(f * 0.8, 0.1), fade, s]))), from, gain);
}

/**
 * A board that gives under whoever steps on it, every time, where it always has: longer than the creak in a step, rising as
 * the weight comes onto it and falling as it's taken off, with the board itself sounding under it. Its pitch is where it is,
 * so it's played at that (`boardAt` in `audio.ts`), and made near one pitch here.
 */
export function board() {
  const out = blank(0.65);
  const length = rand(0.24, 0.42);
  const by = blank(length + 0.1);
  const pitch = rand(66, 82);
  stickSlip(by, 0, length, wander(pitch * 0.8, pitch * 1.3, pitch * 1.1, pitch * 0.7), swell(0.6));
  add(out, level(ring(by, HINGE.slice(0, 4).map(([f, fade, s]): Mode => [about(f * 0.75, 0.06), fade * 1.2, about(s, 0.25)]))), 0.01);
  add(out, ring(by, panel(rand(100, 125), 0.12)), 0.01, 0.3);
  return level(out);
}

/** A boot: the heel, then the rest of it. */
export function bootStep(floor: Floor) {
  const f = FLOORS[floor];
  const out = blank(0.55);
  const by = blank(0.4);
  const toe = rand(0.07, 0.12);
  blow(by, 0, f.contact, 1);
  blow(by, toe, f.contact * 1.8, rand(0.25, 0.5));
  add(out, ring(by, f.modes()));
  const [low, high, scuff] = f.scuff;
  add(out, noise(0.05, low, high, fadeOut(3, 0.1)), 0, scuff);
  add(out, noise(rand(0.08, 0.15), low, high, swell(1.6)), toe * 0.7, scuff * rand(0.15, 0.6));
  if (Math.random() < f.creaks) boardCreak(out, rand(0.03, 0.1), rand(0.15, 0.4));
  return level(out);
}

/** The same boot, crouching: let down on its edge, and then the weight goes onto it. */
export function creepStep(floor: Floor) {
  const f = FLOORS[floor];
  const out = blank(0.75);
  const by = blank(0.55);
  const rolls = rand(0.12, 0.2);
  const soft = (times: number) => Math.min(0.028, Math.max(0.009, f.contact * times));
  blow(by, 0, soft(4), rand(0.35, 0.55));
  blow(by, rolls, soft(5.5), 1);
  add(out, ring(by, f.modes().map(([hz, fade, s]): Mode => [hz * 0.87, fade * 0.85, s])));
  // The sole taking it, and no scrape.
  const [low, high, scuff] = f.scuff;
  add(out, noise(rand(0.13, 0.2), low * 0.6, high * 0.42, swell(1.5)), 0.01, scuff * rand(0.2, 0.36));
  add(out, noise(rand(0.1, 0.16), low * 0.6, high * 0.36, swell(1.8)), rolls * 0.9, scuff * rand(0.12, 0.26));
  if (Math.random() < 1.8 * f.creaks) boardCreak(out, rolls + rand(0, 0.08), rand(0.1, 0.24));
  return level(out);
}

/** Not a boot. Heavier and slower, and it doesn't quite lift its feet. The higher part is what makes it possible to place. */
export function bareStep(floor: Floor) {
  const f = FLOORS[floor];
  const out = blank(0.75);
  const by = blank(0.55);
  const rolls = rand(0.13, 0.2);
  blow(by, 0, Math.max(0.005, f.contact * 2), 1);
  blow(by, rolls, 0.009, rand(0.35, 0.6));
  add(out, ring(by, f.modes().map(([hz, fade, s]): Mode => [hz * 0.78, fade * 1.3, s])));
  // Skin.
  add(out, noise(0.045, 700, 3400, fadeOut(2.5, 0.06)), 0, 0.75);
  add(out, noise(0.06, 600, 2600, fadeOut(2, 0.15)), rolls, rand(0.3, 0.6));
  if (Math.random() < 0.5) add(out, noise(rand(0.14, 0.26), 400, 2200, swell(1.4)), rolls + 0.05, rand(0.08, 0.25));
  if (Math.random() < 1.6 * f.creaks) boardCreak(out, rand(0.06, 0.16), rand(0.2, 0.5));
  return level(out);
}

/**
 * The ghost's: the same bare foot, but let down as if it had all the time there is. No slap of skin, only weight arriving
 * through the boards, which give under it a moment late. Now and then the sole drags a little before it's lifted. Enough
 * of the skin is left, high and faint, that it can still be placed.
 */
export function unseenStep(floor: Floor) {
  const f = FLOORS[floor];
  const out = blank(0.95);
  const by = blank(0.7);
  const settles = rand(0.18, 0.3);
  blow(by, 0, Math.max(0.012, f.contact * 4), rand(0.45, 0.7));
  blow(by, settles, Math.max(0.02, f.contact * 6), 1);
  add(out, ring(by, f.modes().map(([hz, fade, s]): Mode => [hz * 0.7, fade * 1.5, s])));
  add(out, noise(0.07, 900, 3000, fadeOut(2.5, 0.2)), 0.005, 0.22);
  if (Math.random() < 0.45) add(out, noise(rand(0.22, 0.4), 250, 1500, swell(1.2)), settles + 0.04, rand(0.1, 0.22));
  if (Math.random() < 2.4 * f.creaks) boardCreak(out, settles + rand(0.04, 0.2), rand(0.25, 0.55));
  return level(out);
}

// ---- Small things ----

/** A wall switch going over. */
export function wallSwitch() {
  const out = blank(0.16);
  const by = blank(0.16);
  blow(by, 0, 0.0006, 0.45);
  blow(by, rand(0.012, 0.024), 0.0004, 1);
  add(out, ring(by, panel(rand(900, 1250), 0.03)));
  add(out, ring(by, [[rand(260, 340), 0.04, 0.8]]));
  return level(out);
}

/** The button on the flashlight, under a thumb. */
export function button() {
  const out = blank(0.12);
  const by = blank(0.12);
  blow(by, 0, 0.0011, 1);
  blow(by, rand(0.03, 0.05), 0.0009, rand(0.25, 0.45));
  add(out, ring(by, panel(rand(1700, 2300), 0.016)));
  return level(out);
}

export function deadSwitch() {
  const out = blank(0.14);
  const by = blank(0.14);
  blow(by, 0, 0.0028, 1);
  blow(by, rand(0.03, 0.05), 0.003, 0.5);
  add(out, ring(by, panel(rand(380, 480), 0.03)));
  return level(out);
}

/** A drop into what's already there. The bubble it leaves is what rings. */
export function drip() {
  const out = blank(0.3);
  const pitch = rand(620, 1250);
  const rises = rand(1.15, 1.7);
  const length = at(rand(0.04, 0.085));
  for (let i = 0, phase = 0; i < length; i++) {
    const t = i / length;
    phase += (2 * Math.PI * pitch * (1 + (rises - 1) * t * t)) / rate;
    out[at(0.012) + i] += Math.sin(phase) * (1 - t) ** 1.6 * Math.min(1, t * 12);
  }
  add(out, noise(0.01, 1800, 6000, fadeOut(2)), 0, 0.5);
  if (Math.random() < 0.4) add(out, noise(0.03, 2500, 7000, fadeOut(2)), rand(0.03, 0.07), 0.2);
  return level(out);
}

/** A small bell on a spring, jerked by its wire. The spring keeps it going for a while. */
export function servantBell() {
  const by = blank(2.2);
  const pitch = rand(1350, 1750);
  let when = 0.01;
  let force = 1;
  for (let i = 0; i < 15 && when < 1.7; i++) {
    blow(by, when, 0.0006, force * rand(0.75, 1));
    when += rand(0.085, 0.105) * (1 + i * 0.035);
    force *= 0.78;
  }
  const out = ring(by, [1, 2.02, 2.74, 3.76, 5.1, 6.6].map((ratio, i): Mode => [pitch * about(ratio, 0.012), 1.5 / (1 + 0.55 * i), 1 / (1 + 0.8 * i)]));
  // The wire dragging in the wall first.
  add(out, noise(0.12, 900, 3400, fadeOut(1.2)), 0, 0.1);
  return level(out);
}

/**
 * An old car's horn: two notes a third apart, each a diaphragm slapping its pole, so a narrow pulse rich in what's over it,
 * through the trumpet's throat. Flat for a moment as it catches, wavering a little on a weak battery, choked off at the end.
 */
function hornOf(seconds: number) {
  const out = blank(seconds + 0.12);
  const low = rand(395, 420);
  const notes = [low, low * rand(1.24, 1.27)];
  const phases = [0, 0];
  const held = at(seconds);
  let smooth = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const on = Math.min(1, t / 0.035) * (i < held ? 1 : Math.exp(-(t - seconds) / 0.025));
    const sag = 1 - 0.07 * Math.exp(-t / 0.07) + 0.005 * Math.sin(t * 2 * Math.PI * 5.5);
    let v = 0;
    notes.forEach((f, k) => {
      phases[k] = (phases[k] + (f * sag) / rate) % 1;
      v += (phases[k] < 0.18 ? 1 : -0.22) * (k ? 0.8 : 1);
    });
    smooth += (v * on * rand(0.9, 1) - smooth) * 0.3;
    out[i] = smooth;
  }
  return level(out);
}

/** A tap on the horn, and the horn held down by nobody. */
export const horn = () => hornOf(rand(0.4, 0.65));
export const hornLong = () => hornOf(rand(3.2, 4.2));

/**
 * A key on a ring knocked swinging on its hook: the key against the ring and the fob, quick and bright at first, then slower and
 * softer as it settles, and the fob tapping the board.
 */
/**
 * A fuse carrier in an old board, pulled or pushed: porcelain dragged out of its spring clips with a gritty scrape, the
 * clips letting go with a snap, and the hollow box ringing a little. A spark's crack first, sometimes, as the circuit breaks.
 */
export function fuse() {
  const out = blank(0.7);
  if (Math.random() < 0.6) add(out, noise(0.012, 2500, 9000, fadeOut(4, 0.0005)), 0, 0.5);
  const length = rand(0.07, 0.12);
  const by = blank(length + 0.05);
  stickSlip(by, 0, length, wander(500, 900, 400), swell(0.4));
  add(out, level(ring(by, glass(rand(1900, 2600), 0.04))), 0.01, 0.35);
  const snap = blank(0.4);
  blow(snap, 0, 0.0006, 1);
  blow(snap, rand(0.006, 0.014), 0.0008, 0.6);
  add(out, ring(snap, iron(rand(1400, 2000), 0.05)), length, 0.8);
  add(out, ring(snap, panel(rand(170, 240), 0.12)), length, 0.6);
  return level(out);
}

/**
 * A small dry wheel turning a little way under something pushed or pulled along: a drip stand's castor, a pull toy's. The axle
 * catching and letting go fast enough to be a squeak, rising and falling with the push, over the roll on the boards.
 */
export function castor() {
  const out = blank(0.6);
  const length = rand(0.16, 0.3);
  const by = blank(length + 0.05);
  stickSlip(by, 0, length, wander(rand(700, 1000), rand(1100, 1500), rand(800, 1100)), swell(0.6));
  add(out, level(ring(by, iron(rand(1700, 2300), 0.03))), 0, 0.55);
  add(out, noise(length + 0.08, 70, 420, swell(0.5)), 0, 0.3);
  return level(out);
}

export function hookKeys() {
  const by = blank(1.6);
  const pitch = rand(2600, 3400);
  let when = 0.005;
  let force = 1;
  for (let i = 0; i < 16 && when < 1.3; i++) {
    blow(by, when + rand(0, 0.012), 0.0003, force * rand(0.5, 1));
    if (Math.random() < 0.5) blow(by, when + rand(0.015, 0.03), 0.0003, force * rand(0.2, 0.5));
    when += rand(0.05, 0.08) * (1 + i * 0.06);
    force *= 0.8;
  }
  const out = ring(by, [1, 1.61, 2.37, 3.3, 4.4].map((ratio, i): Mode => [pitch * about(ratio, 0.03), 0.09 / (1 + 0.5 * i), 1 / (1 + 0.6 * i)]));
  // The fob against the board, a dull tap on each of the first swings.
  for (let i = 0; i < 3; i++) add(out, noise(0.02, 300, 1600, fadeOut(3)), 0.02 + i * rand(0.11, 0.15), 0.35 * 0.6 ** i);
  return level(out);
}

/**
 * A cough from a bad chest: the throat catching shut and the air forced out past it, two or three times, each shorter. A
 * voiced edge at the start of each, through a throat's resonances, under the rush of air.
 */
export function cough() {
  const times = Math.random() < 0.6 ? 2 : 3;
  const out = blank(1.5);
  let when = 0.01;
  for (let i = 0; i < times; i++) {
    const length = rand(0.16, 0.26) * (1 - 0.15 * i);
    const by = blank(length + 0.05);
    const f0 = rand(95, 130);
    for (let t = 0; t < length; t += 1 / (f0 * rand(0.9, 1.1))) blow(by, t, 0.0015, (1 - t / length) ** 2 * rand(0.6, 1));
    const voice = ring(by, [
      [rand(450, 620), 0.03, 1],
      [rand(1100, 1500), 0.02, 0.6],
      [rand(2300, 2800), 0.015, 0.3],
    ]);
    add(out, voice, when, 0.45);
    add(out, noise(length, 350, 3600, fadeOut(2.5, 0.008)), when, 1);
    when += length + rand(0.1, 0.22);
  }
  return level(out);
}

/**
 * One note hummed with the mouth shut, about 150 Hz before it's played higher or lower (`GameAudio.hum`): the pulse of a throat
 * coming out through the nose, with a slow wobble in it and a little breath.
 */
export function humNote() {
  const seconds = 0.62;
  const by = blank(seconds + 0.05);
  const f0 = 150;
  let t = 0;
  while (t < seconds) {
    blow(by, t, 0.0012, Math.sin((Math.PI * t) / seconds) ** 0.6 * rand(0.85, 1));
    t += 1 / (f0 * (1 + 0.012 * Math.sin(2 * Math.PI * 5.2 * t)));
  }
  const out = ring(by, [
    [about(250, 0.04), 0.06, 1],
    [about(1000, 0.05), 0.02, 0.18],
    [about(2300, 0.05), 0.015, 0.08],
  ]);
  add(out, noise(seconds, 200, 1200, swell(1)), 0, 0.04);
  return level(out);
}

/** A runner of a chair, or a rope, taking a weight. */
export function rock() {
  const by = blank(0.5);
  const pitch = rand(45, 95);
  stickSlip(by, 0, rand(0.25, 0.4), wander(pitch, pitch * rand(1.1, 1.6), pitch * 0.8), swell(0.8));
  const out = ring(by, HINGE.slice(0, 5).map(([f, fade, s]): Mode => [about(f * 0.85, 0.06), fade, s]));
  const wood = blank(0.4);
  blow(wood, 0, 0.01, 0.6);
  add(out, ring(wood, panel(rand(85, 110), 0.12)), rand(0.1, 0.2), 0.5);
  return level(out);
}

/** The frame of the house giving a little as it cools: a dry tick in the wall, and sometimes another right after it. */
export function timber() {
  const out = blank(0.35);
  const by = blank(0.35);
  blow(by, 0, rand(0.0004, 0.0009), 1);
  if (Math.random() < 0.35) blow(by, rand(0.03, 0.09), 0.0006, rand(0.3, 0.6));
  add(out, ring(by, panel(rand(420, 700), 0.035)));
  // The wall it's in.
  add(out, ring(by, panel(rand(140, 200), 0.08)), 0, 0.45);
  add(out, noise(0.008, 2000, 7000, fadeOut(2)), 0, 0.25);
  return level(out);
}

/** A pane loose in its frame, shaken by a gust: the sash knocking, and the glass chattering in it. */
export function paneRattle() {
  const out = blank(1.3);
  let from = 0.01;
  for (let i = 0, count = 2 + Math.floor(rand(0, 3)); i < count && from < 0.95; i++) {
    const strength = rand(0.5, 1) * (i ? 0.8 : 1);
    const by = blank(0.3);
    blow(by, 0, 0.003, strength);
    add(out, ring(by, panel(rand(140, 190), 0.08)), from, 0.5);
    shudder(out, from + 0.003, rand(0.06, 0.18), 0.3 * strength);
    from += rand(0.09, 0.3);
  }
  return level(out);
}

/** Nails drawn down plaster: each stroke catching and letting go, and the wall behind it. */
export function nails() {
  const out = blank(2.7);
  let from = 0.02;
  for (let i = 0, count = 2 + Math.floor(rand(0, 3)); i < count && from < 2.2; i++) {
    const length = rand(0.24, 0.6);
    const by = blank(length + 0.12);
    const speed = rand(120, 210);
    // More than one nail, and not quite together.
    for (let n = 0; n < 3; n++) stickSlip(by, 0.012 * n * Math.random(), length * rand(0.85, 1), wander(speed * 0.6, speed * 1.3, speed * rand(0.8, 1.6), speed * 0.7), (t) => (0.35 + 0.65 * swell(0.5)(t)) * (n ? 0.5 : 1));
    const stroke = ring(by, panel(rand(290, 400), 0.05));
    add(out, level(stroke), from, rand(0.8, 1.1));
    add(out, level(ring(by, modes(rand(1500, 1900), [1, 1.37, 1.9, 2.6], 0.012, 0.08))), from, 1.1);
    add(out, noise(length, 900, 3600, (t) => swell(0.5)(t) * (0.5 + 0.5 * Math.sin(t * 61 + 4 * Math.sin(t * 17)))), from, 0.2);
    from += length + rand(0.1, 0.5);
  }
  return level(out);
}

/** A sheet of paper, taken up: it's all small snaps. */
export function sheet() {
  const out = blank(0.5);
  const about1 = rand(0.1, 0.2);
  for (let i = 0; i < 46; i++) {
    const t = Math.min(0.44, Math.max(0, about1 + rand(-0.1, 0.1) + (Math.random() < 0.35 ? rand(0, 0.24) : 0)));
    add(out, noise(rand(0.003, 0.011), rand(700, 1500), rand(2600, 6500), fadeOut(2, 0.1)), t, Math.random() ** 2.2);
  }
  add(out, noise(0.4, 900, 3600, swell(1.2)), 0, 0.1);
  return level(out);
}

/** Water falling into a basin: a little hiss, and all the bubbles it makes. Loops. */
export function stream(seconds = 4) {
  const over = 0.4;
  const long = blank(seconds + over);
  add(long, noise(seconds + over, 900, 5200, () => 1), 0, 0.16);
  add(long, noise(seconds + over, 180, 600, (t) => 0.8 + 0.2 * Math.sin(t * 130)), 0, 0.2);
  for (let i = 0; i < 141 * (seconds + over); i++) {
    const start = at(rand(0, seconds + over - 0.05));
    const length = at(rand(0.007, 0.026));
    const [pitch, rises, loud] = [rand(380, 1700), rand(1.05, 1.5), 0.5 * Math.random() ** 1.6];
    for (let n = 0, phase = rand(0, 6); n < length && start + n < long.length; n++) {
      const t = n / length;
      phase += (2 * Math.PI * pitch * (1 + (rises - 1) * t)) / rate;
      long[start + n] += loud * Math.sin(phase) * (1 - t) ** 1.5 * Math.min(1, t * 10);
    }
  }
  return level(looped(long, over), true);
}

/** What rain falls on: the hush under it as bands of noise, drops a second, how long each is, how bright, and how loud. */
const RAIN = {
  ground: { hush: [[420, 2000, 0.26], [1700, 4400, 0.13]], drops: 600, long: [0.0012, 0.0045], bright: [1200, 3600], loud: 0.4 },
  roof: { hush: [[140, 650, 0.12]], drops: 200, long: [0.003, 0.009], bright: [600, 2200], loud: 0.5 },
  glass: { hush: [[900, 3200, 0.05]], drops: 90, long: [0.0018, 0.005], bright: [1300, 3800], loud: 0.5 },
};

/**
 * Rain: so many drops that hardly one is heard, and on the roof and the windows a patter. None has a pitch, or it's
 * running water. Loops.
 */
export function rainfall(on: keyof typeof RAIN, seconds = 7) {
  const { hush, drops, long: [least, most], bright: [dull, sharp], loud: volume } = RAIN[on];
  const over = 0.6;
  const long = blank(seconds + over);
  for (const [low, high, strength] of hush) add(long, noise(seconds + over, low, high, () => 1), 0, strength);
  for (let i = 0; i < drops * (seconds + over); i++) {
    const start = at(rand(0, seconds + over - 0.02));
    const length = at(rand(least, most));
    const open = 1 - Math.exp((-2 * Math.PI * rand(dull, sharp)) / rate);
    const loud = (volume * (0.25 + 0.75 * Math.random() ** 2.5)) / Math.sqrt(open);
    let [a, b] = [0, 0];
    for (let n = 0; n < length && start + n < long.length; n++) {
      const t = n / length;
      a += (rand(-1, 1) - a) * open;
      b += (a - b) * open;
      long[start + n] += loud * b * Math.min(1, t * 6) * (1 - t) ** 1.5;
    }
  }
  return level(looped(long, over), true);
}

/** Its end runs into its beginning. */
function looped(long: Sample, over: number): Sample {
  const out = long.slice(0, long.length - at(over));
  for (let i = 0; i < at(over); i++) {
    const t = i / at(over);
    out[i] = out[i] * Math.sqrt(t) + long[out.length + i] * Math.sqrt(1 - t);
  }
  return out;
}

/** The lowest strings of a piano, dragged across with something. */
export function strings() {
  const seconds = 2.8;
  const by = blank(seconds);
  stickSlip(by, 0, 1.5, wander(760, 420, 210, 90), (t) => (1 - t) ** 0.7);
  blow(by, 0, 0.004, 6);
  const out = blank(seconds);
  for (const base of [rand(35, 39), rand(42, 47)]) {
    add(out, ring(by, Array.from({ length: 13 }, (_, i): Mode => [base * (i + 1) * Math.sqrt(1 + 0.0011 * (i + 1) ** 2), 2.6 / (1 + 0.12 * i), 1 / (1 + 0.12 * i)])), 0, 0.5);
  }
  for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - i) / at(0.9));
  return level(out);
}

/** A bulb that's had too much. */
export function bulbDies() {
  const out = blank(0.5);
  const by = blank(0.5);
  blow(by, 0, 0.0003, 1);
  add(out, ring(by, glass(rand(2600, 3800), 0.28)));
  add(out, noise(0.03, 1500, 7000, fadeOut(3)), 0, 0.6);
  return level(out);
}

/** A walkie-talkie's key. `up` is letting it go. */
export function key(up: boolean) {
  const out = blank(0.14);
  const by = blank(0.14);
  blow(by, 0, 0.0005, 1);
  add(out, ring(by, panel(rand(1300, 1900), 0.02)), 0, 0.7);
  add(out, noise(up ? rand(0.06, 0.11) : rand(0.03, 0.05), 900, 5000, up ? fadeOut(1.2, 0.05) : fadeOut(2.5, 0.05)), 0.006, 1);
  return level(out);
}

/**
 * What's heard when the other end lets go of their key: the carrier drops, and for a moment there's the rush an FM radio
 * makes with nothing to listen to, until its squelch shuts on it with a tick.
 */
export function squelchTail() {
  const seconds = rand(0.13, 0.22);
  const out = blank(seconds + 0.01);
  // FM noise rises with frequency: more hiss than rumble.
  add(out, noise(seconds, 1600, 9000, (t) => Math.min(1, t / 0.04) * (t < 0.7 ? 1 : (1 - t) / 0.3)), 0, 1);
  add(out, noise(seconds, 350, 2200, fadeOut(1.5, 0.05)), 0, 0.3);
  blow(out, seconds - 0.002, 0.0005, 0.5);
  return level(out);
}

/** Pure tones, one after another: hertz, seconds, and the gap after it. Small radios put them out a little rough. */
function tones(...parts: [number, number, number][]) {
  const out = blank(parts.reduce((sum, [, seconds, gap]) => sum + seconds + gap, 0.01));
  let from = 0;
  for (const [hertz, seconds, gap] of parts) {
    const start = at(from);
    const length = at(seconds);
    const edge = at(0.004);
    for (let i = 0; i < length; i++) {
      const shape = Math.min(1, i / edge, (length - i) / edge);
      const wave = Math.sin((2 * Math.PI * hertz * i) / rate);
      out[start + i] += shape * Math.tanh(1.6 * wave);
    }
    from += seconds + gap;
  }
  return level(out);
}

/** The walkie-talkie's power knob turned past its stop: a ratchet's tick or two, and the switch under it snapping over. */
export function knob() {
  const out = blank(0.1);
  const by = blank(0.1);
  blow(by, 0, 0.0004, 0.35);
  blow(by, rand(0.012, 0.02), 0.0004, 0.3);
  const snap = rand(0.03, 0.045);
  blow(by, snap, 0.0003, 1);
  add(out, ring(by, panel(rand(2600, 3200), 0.008)));
  // The plastic body around it, duller.
  add(out, noise(0.02, 400, 1800, fadeOut(3, 0.05)), snap, 0.25);
  return level(out);
}

/** Your own radio letting you talk: the channel is yours. Trunked sets from the late eighties did it. */
export const talkPermit = () => tones([910, 0.04, 0.025], [910, 0.04, 0.025], [910, 0.05, 0]);

/** The repeater on the hill, after anyone lets go: it heard you, and the channel's free. */
export const courtesy = () => tones([rand(1150, 1190), 0.085, 0]);

// ---- Dispatch's end, while they stay on the line ----

/** A sip of something hot through a lid: air drawn over it, unevenly, and a swallow. */
export function sip() {
  const seconds = rand(0.7, 0.95);
  const out = blank(seconds);
  const pull = rand(0.25, 0.4);
  const flutter = rand(40, 70);
  const draw = noise(pull, 1400, 5200, (t) => Math.min(1, t / 0.15) * (1 - t) ** 0.6 * (0.55 + 0.45 * Math.sin(t * flutter) ** 2));
  add(out, draw, 0.02, 0.6);
  add(out, noise(pull, 300, 1100, fadeOut(1, 0.2)), 0.02, 0.25);
  add(out, noise(0.12, 120, 520, fadeOut(2, 0.25)), pull + rand(0.12, 0.25), 0.8);
  return level(out);
}

/** The seat, as somebody shifts their weight in it. */
export function seat() {
  const by = blank(1.1);
  stickSlip(by, 0.02, rand(0.4, 0.8), wander(30, 55, 22, 40), (t) => 0.5 * Math.sin(Math.PI * t));
  const out = ring(by, panel(rand(150, 210), 0.06));
  add(out, noise(0.5, 200, 900, (t) => Math.sin(Math.PI * t) ** 2), 0.05, 0.2);
  return level(out);
}

/** A few words written on a clipboard. */
export function pen() {
  const out = blank(1.6);
  let from = 0.02;
  for (let strokes = 3 + Math.floor(rand(0, 4)); strokes > 0 && from < 1.3; strokes--) {
    const long = rand(0.07, 0.22);
    const scratch = rand(25, 45);
    add(out, noise(long, 2200, 7500, (t) => Math.sin(Math.PI * t) * (0.6 + 0.4 * Math.sin(t * scratch))), from, rand(0.5, 1));
    from += long + rand(0.03, 0.15);
  }
  return level(out);
}

/** A few notes hummed under the breath, through the nose, never the same tune. */
export function hum() {
  // Five notes that sit together, around where somebody's voice is.
  const base = rand(120, 175);
  const steps = [0, 2, 4, 7, 9].map((s) => base * 2 ** (s / 12));
  const notes = Array.from({ length: 3 + Math.floor(rand(0, 4)) }, () => [pick(steps), rand(0.25, 0.6)] as const);
  const seconds = notes.reduce((sum, [, long]) => sum + long, 0.15);
  const out = blank(seconds);
  let phase = 0;
  let hz = notes[0][0];
  let i = 0;
  for (const [note, long] of notes) {
    const end = i + at(long);
    for (; i < end && i < out.length; i++) {
      // Slides between notes, and wavers a little.
      hz += (note - hz) * 0.0015;
      phase += (2 * Math.PI * hz * (1 + 0.006 * Math.sin((2 * Math.PI * 5 * i) / rate))) / rate;
      let v = 0;
      for (let n = 1; n <= 8; n++) v += Math.sin(n * phase) / n ** 1.6;
      out[i] = v;
    }
  }
  // The nose: all of it under a kilohertz or so.
  let low = 0;
  let lower = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 650) / rate);
  for (let j = 0; j < out.length; j++) {
    low += (out[j] - low) * k;
    lower += (low - lower) * k;
    const t = j / out.length;
    out[j] = lower * Math.min(1, t / 0.08) * Math.min(1, (1 - t) / 0.2) * (0.7 + 0.3 * Math.sin(t * 9));
  }
  return level(out);
}

/**
 * Crickets, for a night that's still all right. Loops, but long enough, and each insect leaving off on a rhythm of its own that
 * doesn't divide into the others', not to be heard going round: nine seconds of four, all pausing together, was.
 */
export function crickets() {
  const seconds = 37;
  const out = blank(seconds);
  for (let who = 0; who < 5; who++) {
    const pitch = rand(3700, 5000);
    const every = rand(0.55, 1.05);
    const pulses = Math.round(rand(2, 5));
    const loud = rand(0.2, 1);
    const rest = [0.53, 0.71, 0.37, 0.89, 0.61][who];
    for (let t = rand(0, every); t < seconds - 0.3; t += about(every, 0.08) * (1 + 0.08 * Math.sin(t * 0.13 + who))) {
      // They leave off for a while, each on its own.
      if (Math.sin(t * rest + who * 2.1) + 0.4 * Math.sin(t * rest * 2.7 + who) < -0.6) continue;
      for (let p = 0; p < pulses; p++) {
        const start = at(t + p * 0.024);
        const length = at(0.016);
        for (let i = 0; i < length && start + i < out.length; i++) out[start + i] += loud * Math.sin((2 * Math.PI * pitch * i) / rate) * Math.sin((Math.PI * i) / length);
      }
    }
  }
  return level(out);
}

/** What a space does with a sound, left and right. */
export function echo(seconds: number, bright: number, early: number, dense: number) {
  return [0, 1].map(() => {
    const out = blank(seconds);
    for (let i = 0; i < dense; i++) {
      const t = early * Math.random() ** 0.8;
      out[at(0.003 + t)] += (Math.random() < 0.5 ? -1 : 1) * rand(0.3, 0.8) * (1 - (0.6 * t) / early);
    }
    let low = 0;
    for (let i = at(0.004); i < out.length; i++) {
      const t = i / out.length;
      // The highest of it goes first.
      const open = 1 - Math.exp((-2 * Math.PI * bright * (1 - 0.75 * t)) / rate);
      low += (rand(-1, 1) - low) * open;
      out[i] += low * 10 ** (-3 * t) * Math.min(1, i / at(early)) * 0.55;
    }
    return out;
  });
}
