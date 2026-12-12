import * as samples from "./samples";
import type { Floor, Material } from "./samples";
import { breathe, sniffle, sob, SPOKEN_RATE } from "./speech";

const FLOORS: Floor[] = ["planks", "lino", "tiles", "concrete", "porch", "grass", "carpet"];
const MATERIALS: Material[] = ["tin", "brass", "bell", "watch", "key", "camera", "recorder", "china", "glass", "paper", "rubber", "cloth", "wood", "box", "frame"];
/** Some of a piano's keys, in semitones from middle C. The rest are played by way of these. */
export const PIANO_KEYS = ["-22", "-12", "-2", "8", "18"];
const each = <K extends string>(prefix: string, kinds: K[], make: (kind: K) => Float32Array<ArrayBuffer>, volume: (kind: K) => number) =>
  Object.fromEntries(kinds.map((k) => [`${prefix} ${k}`, { make: () => make(k), volume: volume(k) }]));

/**
 * What's played from samples, and how loud. The ranges at which things are noticed go by how loud they are, so when one of
 * these changes, `sound` on the actions that make it may have to as well.
 */
export const SOUNDS: Record<string, { make: () => Float32Array<ArrayBuffer>; volume: number; rate?: number }> = {
  doorOpen: { make: samples.doorOpen, volume: 0.72 },
  doorClose: { make: samples.doorClose, volume: 0.65 },
  doorShut: { make: samples.doorShut, volume: 0.53 },
  doorRattle: { make: samples.doorRattle, volume: 0.55 },
  doorSlam: { make: samples.doorSlam, volume: 2.3 },
  doorGroan: { make: samples.doorGroan, volume: 0.32 },
  doorCrack: { make: samples.doorCrack, volume: 0.13 },
  doorThud: { make: samples.doorThud, volume: 0.6 },
  drawer: { make: samples.drawer, volume: 0.42 },
  cupboard: { make: samples.cupboard, volume: 0.3 },
  cupboardShut: { make: samples.cupboardShut, volume: 0.36 },
  pipes: { make: samples.pipes, volume: 0.5 },
  flush: { make: samples.flush, volume: 0.8 },
  ...each("piano", PIANO_KEYS, (k) => samples.pianoNote(Number(k)), () => 0.88),
  bolt: { make: samples.bolt, volume: 0.89 },
  sash: { make: samples.sash, volume: 0.8 },
  sashShut: { make: samples.sashShut, volume: 0.41 },
  sashSlam: { make: samples.sashSlam, volume: 2 },
  tap: { make: samples.tap, volume: 0.6 },
  curtain: { make: samples.curtain, volume: 0.56 },
  knock: { make: samples.knock, volume: 0.84 },
  // Measured at 2 m against a slammed door (2026-11-29): glass breaking was as quiet as a light switch, and the switch too
  // loud. Now the shatter sits about 7 dB under the slam, above a dropped tin, and the switch under a door opening.
  shatter: { make: samples.shatter, volume: 1.6 },
  struck: { make: samples.struck, volume: 0.67 },
  bodyFall: { make: samples.bodyFall, volume: 0.81 },
  wallSwitch: { make: samples.wallSwitch, volume: 0.15 },
  button: { make: samples.button, volume: 0.26 },
  deadSwitch: { make: samples.deadSwitch, volume: 0.09 },
  drip: { make: samples.drip, volume: 0.4 },
  // Weight shifting on boards: at 0.17 it was under the room's own quiet, whoever shifted.
  rock: { make: samples.rock, volume: 0.34 },
  timber: { make: samples.timber, volume: 0.2 },
  // A board that gives: a little under the boot on it, but up in the middle where the ear is keenest and over the rain's low
  // hush, it's heard over the step, as a creak underfoot is.
  board: { make: samples.board, volume: 0.3 },
  paneRattle: { make: samples.paneRattle, volume: 0.32 },
  // A bell on a spring, and the telephone's, which is the same strikes: both were under a dropped book.
  servantBell: { make: samples.servantBell, volume: 0.95 },
  // The garage's car: loud, as a horn is, in a tin shed.
  horn: { make: samples.horn, volume: 0.9 },
  hornLong: { make: samples.hornLong, volume: 0.9 },
  // The motel's board: keys, quieter than a bell, but carrying.
  hookKeys: { make: samples.hookKeys, volume: 0.7 },
  castor: { make: samples.castor, volume: 0.5 },
  fuse: { make: samples.fuse, volume: 0.8 },
  // Who it was (`person.ts`): a cough about as loud as a knock, and humming under it, as somebody does to themselves.
  cough: { make: samples.cough, volume: 0.6 },
  humNote: { make: samples.humNote, volume: 0.32 },
  bulbDies: { make: samples.bulbDies, volume: 0.42 },
  key: { make: () => samples.key(Math.random() < 0.5), volume: 0.17 },
  squelchTail: { make: samples.squelchTail, volume: 0.22 },
  // Dispatch's end of an open line: about as loud as their voice comes through.
  "car sip": { make: samples.sip, volume: 0.32 },
  "car seat": { make: samples.seat, volume: 0.28 },
  "car pen": { make: samples.pen, volume: 0.2 },
  "car hum": { make: samples.hum, volume: 0.4 },
  talkPermit: { make: samples.talkPermit, volume: 0.41 },
  courtesy: { make: samples.courtesy, volume: 0.355 },
  knob: { make: samples.knob, volume: 0.27 },
  // Small things are quieter. What they land on is on its own, and was a share of these.
  ...each("impact", MATERIALS, samples.impact, (m) => ({ tin: 0.8, brass: 0.85, bell: 0.6, watch: 0.5, key: 0.5, camera: 0.62, recorder: 0.66, china: 0.85, glass: 0.82, paper: 0.6, rubber: 0.53, cloth: 0.38, wood: 0.45, box: 0.45, frame: 0.45 })[m]),
  ...each("landing", FLOORS, samples.landing, (f) => ({ planks: 0.3, lino: 0.26, tiles: 0.3, concrete: 0.24, porch: 0.32, grass: 0.2, carpet: 0.2 })[f]),
  ...each("boot", FLOORS, samples.bootStep, (f) => ({ planks: 0.28, lino: 0.29, tiles: 0.44, concrete: 0.29, porch: 0.28, grass: 0.245, carpet: 0.2 })[f]),
  // A little under the same boots standing up, going as softly, as each is heard. Nearer that in the house.
  ...each("creep", FLOORS, samples.creepStep, (f) => ({ planks: 0.48, lino: 0.46, tiles: 1.15, concrete: 0.54, porch: 0.42, grass: 0.26, carpet: 0.3 })[f]),
  // The ghost's, softer than a child's bare feet, where they used to be the same.
  ...each("unseen", FLOORS, samples.unseenStep, (f) => ({ planks: 0.31, lino: 0.31, tiles: 0.27, concrete: 0.3, porch: 0.36, grass: 0.42, carpet: 0.25 })[f]),
  ...each("bare", FLOORS, samples.bareStep, (f) => ({ planks: 0.89, lino: 0.93, tiles: 0.96, concrete: 0.91, porch: 1.05, grass: 1.17, carpet: 0.7 })[f]),
  nails: { make: samples.nails, volume: 0.46 },
  sheet: { make: samples.sheet, volume: 0.2 },
  strings: { make: samples.strings, volume: 0.9 },
  // Through a throat.
  ghostIn: { make: () => breathe(true, 0.65 + 0.3 * Math.random(), 0.96, 0.5), volume: 0.42, rate: SPOKEN_RATE },
  ghostOut: { make: () => breathe(false, 0.85 + 0.4 * Math.random(), 0.94, 0.75), volume: 0.46, rate: SPOKEN_RATE },
  // Long and let all the way out, the breath of somebody sitting down at the end of a shift.
  sigh: { make: () => breathe(false, 2.1 + 0.5 * Math.random(), 0.97, 0.45), volume: 0.5, rate: SPOKEN_RATE },
  ownIn: { make: () => breathe(true, 0.8 + 0.2 * Math.random(), 1.02), volume: 0.16, rate: SPOKEN_RATE },
  ownOut: { make: () => breathe(false, 1 + 0.25 * Math.random()), volume: 0.16, rate: SPOKEN_RATE },
  gasp: { make: () => breathe(true, 0.42, 1.05, 0.15), volume: 0.4, rate: SPOKEN_RATE },
  // The throat pushing against a held breath: short, low and closed.
  strain: { make: () => breathe(false, 0.17, 0.72, 0.7), volume: 0.2, rate: SPOKEN_RATE },
  sniff: { make: sniffle, volume: 0.55, rate: SPOKEN_RATE },
  sob: { make: sob, volume: 0.45, rate: SPOKEN_RATE },
};
