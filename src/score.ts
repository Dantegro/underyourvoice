import type { Act } from "./reading";
import { isMotel, isStation } from "./site";

/** What the music follows. Never the ghost, so that nothing about where it is or what it's doing can be heard in it. */
interface Mood {
  /** How far the house has hold of the player, 0..1, and its stage. */
  hold: number;
  stage: number;
  /** The player's own fright, 0..1. */
  fear: number;
  indoors: boolean;
  /** Somebody's on the radio, or a tape is playing. */
  isListening: boolean;
  /** It heard all of it, and it's at rest. Nothing goes on after that. */
  released: boolean;
}

const LEVEL = 1;
/** How much of it is left while there's something to listen to. */
const DUCKED = 0.3;
const ROOTS = [49, 51.9, 55, 58.3];
/**
 * Semitones over the root, by stage: an open fifth, then closer and closer to it. A few ways of each, as alike as can be in how
 * far from easy they are, so that it's never quite the same chord twice.
 */
const CHORDS = [
  [[0, 7, 12], [0, 7, 14], [0, 12, 19]],
  [[0, 7, 13], [0, 5, 13], [0, 8, 13]],
  [[0, 6, 13], [0, 6, 11], [0, 6, 12]],
  [[0, 1, 6], [0, 1, 13], [0, 6, 7]],
];
const CHANGES = { min: 24, max: 44 };
/** Seconds from one bowed note to the next, by stage. */
const BOWS = [[34, 60], [24, 44], [16, 32], [26, 46]];
/** Semitones over the root that they're played at. The last two only once it's working against them. */
const BOWED = [12, 19, 24, 25, 30];
/** Semitones, a note for each word, or near enough: un-der your voice. The last never comes to rest, but once. */
const MOTIF = [0, 3, 2, -5];
const NOTE = 1.9;
type Tune = "glass" | "box" | "bell" | "whistle";
/**
 * What the tune can be played on. Levels are by ear, not by number: the music box and the whistle sit where hearing is keenest
 * and carry over rain at a lower level than the glass, so they're quieter; the bell is an octave down, warm, and needs a little
 * more to come through the drone it shares a range with.
 */
const TUNES: Record<Tune, { partials: [number, number][]; peak: number; attack: number; decay: number; octave: number; vibrato: number }> = {
  glass: { partials: [[1, 1], [0.5, 0.5], [2.76, 0.16], [5.4, 0.05]], peak: 0.034, attack: 0.12, decay: 1.1, octave: 1, vibrato: 0 },
  // A comb's tine: bright, struck, gone in a second, with its high partial.
  box: { partials: [[1, 1], [3.98, 0.22], [8.1, 0.05]], peak: 0.022, attack: 0.008, decay: 0.45, octave: 2, vibrato: 0 },
  // A small tubular bell, low, its partials out of tune with each other as a bell's are.
  bell: { partials: [[1, 1], [2.0, 0.42], [2.76, 0.3], [5.4, 0.12], [0.5, 0.25]], peak: 0.032, attack: 0.01, decay: 2.2, octave: 0.5, vibrato: 0 },
  // Somebody whistling it somewhere, unsteadily: no partials, a slow breath in, a wavering held note.
  whistle: { partials: [[1, 1], [2, 0.04]], peak: 0.024, attack: 0.28, decay: 0.75, octave: 2, vibrato: 9 },
};
/** Seconds between some of the tune coming back while they're in there, and how frightened is too frightened to hear it. */
const FRAGMENTS = [140, 260];
const FRAGMENT_FEAR = 0.45;
/** How far off the tune has gone, in semitones, and how much slower it is, by stage. */
const ASTRAY = [0, 0, 0.35, 0.9];
const DRAGS = [1, 1.1, 1.25, 1.4];
/** How much harder the bows bite into the strings, all of them at once, when the player is frightened. */
const PRESSES = 1.3;
/** In the quiet before it looks for them (`still`): cents the chord sags flat, and how much of the music is left. */
const SAGS = -45;
const STILLED = 0.12;

/**
 * The reading, by what's being done for it: what the player chose, never what the ghost is, or it would tell them they'd chosen
 * wrong. `rises` is seconds for each note to come in, `bite` how hard the bow is, `pulse` a slow throb in the low note, per second.
 */
const RITES: Record<Act, { rises: number; bite: number; wet: number; pulse: number }> = {
  // What happened, read out: slow and warm, and something high and thin comes in over it.
  read: { rises: 7, bite: 0.7, wet: 0.9, pulse: 0 },
  // Told it's dead: plain, until it won't have it.
  truth: { rises: 5, bite: 1, wet: 0.7, pulse: 0 },
  // Put back: something that's been kept waiting.
  return: { rises: 5.5, bite: 0.9, wet: 0.75, pulse: 0.42 },
  // Charged: it fights every note, and one grinds against the top.
  charge: { rises: 3.5, bite: 1.7, wet: 0.6, pulse: 0 },
};
/** How much of the house's chord is left under the reading. */
const RITE_ROOM = 0.3;
/**
 * How loud what's over the low note is under dispatch's lines: at first, by how much more with each line, and at most; and while
 * it's waiting on them. About 12 dB from first to last, so that it's heard climbing.
 */
const SWELL = { from: 0.5, by: 0.28, most: 2, waiting: 0.12 };
/** In the quiet after each line it opens up this much more, and tucks back when the next line starts, so dispatch is always heard. */
const BLOOM = 1.55;
/** How much louder the low note gets with each line: the growing is kept low, away from where speech is. */
const LOW_GROWS = 0.009;
/** How far out of tune it is, in semitones, when it's started again after going wrong, and how much more after each time. */
const SOUR = [0.3, 0.25];
/** How much of the morning is left while dispatch speaks. */
const MORNING_DUCKED = 0.4;
/** It worked: seconds for all of it to swell to its height as it goes, how much louder it gets, and how quickly it's gone after. */
const RELEASE = { peak: 3, by: 1.35, falls: 0.22 };
/** After going wrong, the tune stops where it was cut off: oftener for this many seconds, and how frightened is too frightened. */
const WOUND_FRESH = 150;
const WOUND_FEAR = 0.6;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
const up = (semitones: number) => 2 ** (semitones / 12);

const aimed = new WeakMap<AudioParam, { value: number; smoothing: number }>();
/**
 * Eases `param` toward `value`, or sets it at once with no `smoothing`. Asked every frame for the same, it's left alone: the
 * curve would be no different, and each time is one more on the param's timeline. Only for what nothing else sets.
 */
export function aim(ctx: BaseAudioContext, param: AudioParam, value: number, smoothing: number) {
  // It would throw, every frame from then on.
  if (!Number.isFinite(value)) return;
  const last = aimed.get(param);
  if (last && last.value === value && last.smoothing === smoothing) return;
  if (smoothing > 0) param.setTargetAtTime(value, ctx.currentTime, smoothing);
  else param.value = value;
  if (!last) return void aimed.set(param, { value, smoothing });
  last.value = value;
  last.smoothing = smoothing;
}

interface Voice {
  oscillators: OscillatorNode[];
  bow: BiquadFilterNode;
  level: GainNode;
  pressure: GainNode;
}

/** How the tune is played: how much of it, how slowly, and how high. */
interface Telling {
  notes?: number;
  pace?: number;
  octave?: number;
}

/** How a string is bowed, and where it goes. */
interface BowOptions {
  airy?: boolean;
  wet?: number;
  bite?: number;
  pan?: number;
  into?: Into;
}

/** Where a note goes: straight out, and into a hall. */
interface Into {
  dry: AudioNode;
  wet: AudioNode;
}

/** A note that's held until it's let go of. `frequency` is where it is in tune. */
interface Held {
  frequency: number;
  level: GainNode;
  glide: (to: number, from: number, over: number) => void;
  stop: (at: number) => void;
}

/** The reading going on: the tune built up a note a line, over a low one. */
interface Rite {
  act: Act;
  root: number;
  /** All of it, and its hall: what's let go of, or cut. */
  base: GainNode;
  hall: GainNode;
  space: ConvolverNode;
  /** Where the notes over the low one go, which thin out while it's waiting on them. */
  over: Into & { gains: GainNode[] };
  notes: Held[];
  /** The tune's own notes, in order, without what's added over them. */
  tune: Held[];
  /** The note of the tune it was cut off at last time, which it's sour until it gets to. */
  sourTill: number;
  steps: number;
  grown: number;
  isWaiting: boolean;
  /** Semitones out of tune, and whether because it won't have what it's being told. */
  off: number;
  isDenied: boolean;
  pulse: { lfo: OscillatorNode; depth: GainNode } | null;
}

/** The music: a low chord that closes in, and bowed notes that rise slowly out of it and go. Nothing in it starts suddenly. */
export class Score {
  readonly output: GainNode;
  private duck: GainNode;
  /** The quiet before it looks for them (`still`): all of the house's music, and how far out of tune its chord has sagged, in cents. */
  private stilled: GainNode;
  private sag: ConstantSourceNode;
  /** Until when, on the audio clock, nothing new comes in. */
  private stillUntil = 0;
  private space: ConvolverNode;
  private noise: AudioBuffer;
  private dread: GainNode;
  private voices: Voice[];
  private root = 51.9;
  private stage = 0;
  private nextChange = 0;
  private nextBow = 0;
  private nextMotif = Infinity;
  private nextFragment = 0;
  private titles = 0;
  /**
   * The reading's music, and what comes after the visit, go out here: never turned down for the radio, and not stilled with the
   * house, so that it can let go in the quiet after it's over.
   */
  readonly apart: GainNode;
  /** Dawn's way out, into `apart`, with a hall of its own. */
  private morning: GainNode;
  private morningSpace: ConvolverNode;
  /** Semitones from A: the key the reading is in this visit, and the morning after it. */
  private key = pick([-3, -2, -1, 0, 1, 2]);
  /**
   * What the tune is played on and what the drone under it is made of, this visit. The same glass over the same saws every
   * night made the third visit sound like the first: these keep the tune and the chords (they're what it is) and change the
   * instruments, each place leaning to its own.
   */
  private sound = (() => {
    const tunes: Tune[] = isMotel ? ["box", "box", "glass", "whistle"] : isStation ? ["bell", "bell", "glass", "whistle"] : ["glass", "glass", "box", "bell", "whistle"];
    return { tune: pick(tunes), drone: pick<OscillatorType>(["sawtooth", "sawtooth", "triangle", "square"]) };
  })();
  private rite: Rite | null = null;
  /** The reading went wrong, how many times, how long ago, and which note of the tune it was cut off at. */
  private wound: { count: number; since: number; at: number } | null = null;

  constructor(
    private ctx: BaseAudioContext,
    private hallBuffer: AudioBuffer,
  ) {
    this.apart = new GainNode(ctx, { gain: LEVEL });
    this.output = new GainNode(ctx, { gain: LEVEL });
    this.morning = new GainNode(ctx, { gain: 1 });
    this.morning.connect(this.apart);
    this.morningSpace = new ConvolverNode(ctx, { buffer: hallBuffer });
    this.morningSpace.connect(this.morning);
    this.duck = new GainNode(ctx, { gain: 1 });
    this.stilled = new GainNode(ctx, { gain: 1 });
    this.duck.connect(this.stilled).connect(this.output);
    this.sag = new ConstantSourceNode(ctx, { offset: 0 });
    this.sag.start();
    this.space = new ConvolverNode(ctx, { buffer: hallBuffer });
    this.space.connect(this.duck);
    // Long enough that it isn't heard going round.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.voices = CHORDS[0][0].map((semitones, i) => this.build(this.root * up(semitones), i));
    this.dread = this.buildDread();
    this.placeIt();
  }

  /**
   * Each place's own colour under the same chords, so that a motel night and a garage night don't sound like the house: the
   * motel's as if off a worn tape, wavering; the garage's with sheet metal ringing somewhere under it, as if bowed. Fixed
   * numbers, not the stream: this is made while the visit is.
   */
  private taped: GainNode[] = [];
  private layer!: GainNode;
  private throb: { osc: OscillatorNode; beat: OscillatorNode } | null = null;
  /** The root the drone is gliding from, and since when: the tune follows where the drone is heard to be, not where it's going. */
  private rootWas = 51.9;
  private rootSince = 0;

  private heardRoot() {
    const k = 1 - Math.exp(-(this.ctx.currentTime - this.rootSince) / 4.2);
    return this.rootWas + (this.root - this.rootWas) * k;
  }

  private placeIt() {
    this.layer = new GainNode(this.ctx, { gain: 0 });
    const { ctx } = this;
    if (isMotel) {
      // The tape's own speed this visit, as no two machines run alike.
      const wow = new OscillatorNode(ctx, { frequency: rand(0.33, 0.55) });
      const flutter = new OscillatorNode(ctx, { frequency: rand(4.8, 6.6) });
      const wowDepth = new GainNode(ctx, { gain: rand(8, 14) });
      const flutterDepth = new GainNode(ctx, { gain: rand(1.8, 3.2) });
      wow.connect(wowDepth);
      flutter.connect(flutterDepth);
      // Everything on the tape wavers with it, the tune and the strings as well as the drone: only the drone going, it was a
      // steady tune over a wobbling chord, not a worn tape.
      this.taped = [wowDepth, flutterDepth];
      for (const { oscillators } of this.voices) for (const osc of oscillators) this.onTape(osc);
      wow.start();
      flutter.start();
    } else if (isStation) {
      const metal = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
      const swell = new OscillatorNode(ctx, { frequency: rand(0.017, 0.031) });
      const swellDepth = new GainNode(ctx, { gain: 0.5 });
      const ring = new GainNode(ctx, { gain: 0.5 });
      swell.connect(swellDepth).connect(ring.gain);
      // A different sheet each visit: its modes keep a plate's uneven ratios, moved together.
      const sheet = rand(0.86, 1.16);
      for (const [frequency, q] of [[311, 70], [467, 55], [933, 90]] as const) metal.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: frequency * sheet, Q: q })).connect(ring);
      // Under the drone, not over it: at 2.4 the garage's music measured about 20 dB over the house's and well over a footstep,
      // and sharp with it, since it rings where the ear is keenest and the drone doesn't.
      ring.connect(new GainNode(ctx, { gain: 0.165 })).connect(this.space);
      metal.start(0, rand(0, 8));
      swell.start();
    } else {
      // The house's own: the chord through an old wooden body, two broad resonances of a room of panelling and a piano case,
      // faint, so that the house's music has a grain of its own and isn't the bare drone the roadside places colour.
      const body = new GainNode(ctx, { gain: 0.5 });
      // Taken after the duck and put back after it, never into the hall, which feeds the duck: that would ring for ever.
      for (const [frequency, q] of [[rand(170, 210), 6], [rand(380, 450), 9]] as const) this.duck.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency, Q: q })).connect(body);
      body.connect(new GainNode(ctx, { gain: 0.35 })).connect(this.stilled);
    }
    // What comes in later in the night: a slow throb under it from the second stage, quicker and swelling at the last.
    const throb = new OscillatorNode(ctx, { type: "triangle", frequency: this.root * 2 });
    const beat = new OscillatorNode(ctx, { frequency: 0.5 });
    const beating = new GainNode(ctx, { gain: 0.5 });
    const pulse = new GainNode(ctx, { gain: 0.5 });
    beat.connect(beating).connect(pulse.gain);
    throb.connect(pulse).connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 260, Q: 0.7 })).connect(this.layer);
    this.layer.connect(this.duck);
    throb.start();
    beat.start();
    this.throb = { osc: throb, beat };
  }

  /** On the motel's tape, if this is the motel. */
  private onTape(osc: OscillatorNode) {
    for (const depth of this.taped) depth.connect(osc.detune);
  }

  /** Player setting, 0 to 1. */
  set volume(level: number) {
    aim(this.ctx, this.output.gain, LEVEL * level * level, 0.02);
    aim(this.ctx, this.apart.gain, LEVEL * level * level, 0.02);
  }

  update({ hold, stage, fear, indoors, isListening, released }: Mood) {
    const { ctx } = this;
    const t = ctx.currentTime;
    aim(ctx, this.duck.gain, isListening ? DUCKED : 1, isListening ? 0.6 : 3);
    // The morning only steps back a little: it's the one time the music is meant to be heard.
    aim(ctx, this.morning.gain, isListening ? MORNING_DUCKED : 1, isListening ? 0.6 : 2.5);
    aim(ctx, this.dread.gain, released ? 0 : 0.02 * fear * fear, released ? 0.5 : fear > 0.5 ? 1.2 : 3);
    // Felt more than heard, under the chord: a laptop's speaker gives its overtones, headphones its body.
    aim(ctx, this.layer.gain, released || this.rite ? 0 : stage >= 3 ? 0.05 * (0.6 + 0.4 * Math.sin(t * 0.09)) : stage === 2 ? 0.032 : 0, 6);
    if (this.throb) aim(ctx, this.throb.beat.frequency, stage >= 3 ? 0.72 : 0.5, 8);
    // Once it's at rest the chord goes, slowly, and leaves the morning.
    // Under the reading it all but goes, so that what's being built over it can be heard.
    const loud = released ? 0 : (indoors ? 0.6 + 0.55 * hold : 0.4) * (this.rite ? RITE_ROOM : 1);
    for (let i = 0; i < this.voices.length; i++) {
      const { level, pressure } = this.voices[i];
      // Released, gone quickly enough to leave the silence before the morning empty.
      aim(ctx, level.gain, (i === 0 ? 0.07 : 0.05) * loud, released ? 1 : 4);
      aim(ctx, pressure.gain, 1 + PRESSES * fear, fear > 0.5 ? 1 : 3);
    }
    // Stilled, nothing new, the chord held where it is too (`still`).
    if (t >= this.stillUntil && (t >= this.nextChange || stage !== this.stage)) this.change(stage);
    if (released) return;
    if (this.nextBow === 0) this.nextBow = t + rand(12, 26);
    if (t >= this.nextBow) {
      const [least, most] = BOWS[stage];
      this.nextBow = t + rand(least, most);
      // Not over the reading, which is in a key of its own.
      if (indoors && !this.rite) this.bowed(stage, 0.02 + 0.02 * hold);
    }
    if (this.nextFragment === 0) this.nextFragment = t + rand(90, 160);
    if (t >= this.nextFragment) {
      if (this.wound) {
        // Where it was cut off, oftener at first, and then as the tune would have come anyway.
        const fresh = Math.max(0, 1 - (t - this.wound.since) / WOUND_FRESH);
        this.nextFragment = t + (fresh > 0 ? rand(35, 60) : rand(FRAGMENTS[0], FRAGMENTS[1]));
        if (indoors && !isListening && !this.rite && fear < WOUND_FEAR) this.broken(0.4 + 0.5 * fresh);
      } else {
        this.nextFragment = t + rand(FRAGMENTS[0], FRAGMENTS[1]);
        if (indoors && !isListening && fear < FRAGMENT_FEAR && stage > 0) this.fragment(stage);
      }
    }
  }

  /**
   * The quiet before it looks for them, for `seconds` (`GameAudio.goStill`). The music stops moving before it goes: nothing new comes
   * in, the chord holds and sags flat, then fades to a thread of itself. After, it comes back slowly and in tune.
   */
  still(seconds: number) {
    const t = this.ctx.currentTime;
    this.stillUntil = t + seconds;
    // What's to come is put off until after, once: a bow a few seconds on, a fragment later, the chord's change after both.
    this.nextBow = Math.max(this.nextBow, this.stillUntil + rand(4, 10));
    this.nextFragment = Math.max(this.nextFragment, this.stillUntil + rand(20, 40));
    this.nextChange = Math.max(this.nextChange, this.stillUntil + rand(6, 14));
    const { gain } = this.stilled;
    const { offset } = this.sag;
    for (const param of [gain, offset]) {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
    }
    offset.setTargetAtTime(SAGS, t, 1.2);
    gain.setTargetAtTime(STILLED, t + 0.8, 1.1);
    offset.setTargetAtTime(0, t + seconds, 3);
    gain.setTargetAtTime(1, t + seconds, 3);
  }

  /** The reading's begun: a low note, that the tune will be built over. */
  beginRite(act: Act) {
    if (this.rite) this.dropRite(0.5);
    const { ctx } = this;
    const t = ctx.currentTime + 0.3;
    const colour = RITES[act];
    const base = new GainNode(ctx, { gain: 1 });
    base.connect(this.apart);
    const space = new ConvolverNode(ctx, { buffer: this.hallBuffer });
    const hall = new GainNode(ctx, { gain: 1 });
    space.connect(hall).connect(this.apart);
    const gains = [new GainNode(ctx, { gain: SWELL.from }), new GainNode(ctx, { gain: SWELL.from })];
    gains[0].connect(base);
    gains[1].connect(space);
    const root = 110 * up(this.key);
    // Started again after it went wrong, it's still out of tune where it was left, until it's got past there.
    const off = this.wound ? -(SOUR[0] + SOUR[1] * (this.wound.count - 1)) : 0;
    const rite: Rite = { act, root, base, hall, space, over: { dry: gains[0], wet: gains[1], gains }, notes: [], tune: [], sourTill: this.wound?.at ?? 0, steps: 0, grown: SWELL.from, isWaiting: false, off, isDenied: false, pulse: null };
    this.rite = rite;
    const low = this.sustain(root * up(-12), off, t, colour.rises + 2, 0.045, { bite: colour.bite, wet: colour.wet, pan: 0, into: { dry: base, wet: space } });
    rite.notes.push(low);
    if (colour.pulse) {
      const lfo = new OscillatorNode(ctx, { frequency: colour.pulse });
      const depth = new GainNode(ctx, { gain: 0.015 });
      lfo.connect(depth).connect(low.level.gain);
      lfo.start(t + colour.rises + 2);
      rite.pulse = { lfo, depth };
    }
  }

  /** A line's been read: the next note of the tune comes in and stays, and all of it a little louder. */
  riteStep() {
    const rite = this.rite;
    if (!rite) return;
    const t = this.ctx.currentTime + 0.1;
    const k = rite.steps++;
    const colour = RITES[rite.act];
    const into = rite.over;
    // Past where it was cut off last time, or once it's had to hear it, it's in tune again.
    if (rite.off !== 0 && k >= (rite.isDenied ? 1 : rite.sourTill)) {
      this.tune(rite, 0, rite.isDenied ? 3 : 4);
      rite.isDenied = false;
    }
    const opts = { bite: colour.bite, wet: colour.wet, into };
    if (k < MOTIF.length) {
      // Where each note sits is chosen afresh every time.
      const semitones = MOTIF[k] + (Math.random() < 0.5 ? 12 : 0);
      const note = this.sustain(rite.root * up(semitones), rite.off, t, colour.rises, 0.03 + 0.005 * k, opts);
      rite.notes.push(note);
      rite.tune.push(note);
      this.glass(220 * up(this.key + MOTIF[k] + rite.off), t + 0.3, 0.35, into);
    } else {
      // More lines than the tune has notes: one of them doubled, high and thin.
      const under = rite.tune[(k - MOTIF.length) % MOTIF.length] ?? rite.notes[0];
      rite.notes.push(this.sustain(under.frequency * 2, rite.off, t, colour.rises + 1, 0.02, { ...opts, airy: true, wet: 0.9 }));
    }
    if (k === 2 && rite.act === "charge") {
      const top = Math.max(...rite.notes.map((n) => n.frequency));
      rite.notes.push(this.sustain(top * up(1), rite.off, t + 1.5, colour.rises, 0.02, { ...opts, bite: 2 }));
    }
    if (k === 2 && rite.act === "read") rite.notes.push(this.sustain(rite.root * up(19), rite.off, t + 2, colour.rises + 2, 0.017, { ...opts, airy: true, wet: 1 }));
    // A fifth under it all from the second line, and the low note fuller each time: it grows from the bottom, under the voice.
    if (k === 1) rite.notes.push(this.sustain(rite.root * up(-5), rite.off, t, colour.rises + 1, 0.03, { ...opts, pan: 0 }));
    aim(this.ctx, rite.notes[0].level.gain, 0.045 + LOW_GROWS * (k + 1), 3);
    rite.grown = Math.min(SWELL.most, SWELL.from + SWELL.by * (k + 1));
    // It opens up in the quiet, until the next line.
    if (!rite.isWaiting) for (const gain of rite.over.gains) aim(this.ctx, gain.gain, rite.grown * BLOOM, 1.2);
    rite.pulse?.depth.gain.setTargetAtTime(Math.min(0.038, 0.015 + 0.006 * (k + 1)), t, 2);
  }

  /** Dispatch is reading a line: what opened up in the quiet tucks back under the voice. */
  riteLine() {
    const rite = this.rite;
    if (!rite || rite.isWaiting) return;
    for (const gain of rite.over.gains) aim(this.ctx, gain.gain, rite.grown, 0.5);
  }

  /**
   * It worked: all of it swells as it goes, louder than it's been, and is gone as it is, leaving nothing at all before the
   * morning. Not one note more of the tune: the morning has the rest.
   */
  releaseRite() {
    const rite = this.rite;
    if (!rite) return;
    const t = this.ctx.currentTime;
    const top = t + RELEASE.peak;
    this.rite = null;
    for (const [param, to] of [...rite.over.gains.map((g) => [g.gain, SWELL.most * BLOOM] as const), [rite.base.gain, RELEASE.by] as const, [rite.hall.gain, RELEASE.by] as const]) {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.setTargetAtTime(to, t, RELEASE.peak / 3);
      param.setTargetAtTime(0, top, param === rite.hall.gain ? RELEASE.falls * 1.6 : RELEASE.falls);
    }
    this.retire(rite, top + 3);
  }

  /** It's waiting on them to calm down: down to the low note, and nothing grows till it goes on. */
  stallRite(isWaiting: boolean) {
    const rite = this.rite;
    if (!rite || rite.isWaiting === isWaiting) return;
    rite.isWaiting = isWaiting;
    for (const gain of rite.over.gains) aim(this.ctx, gain.gain, isWaiting ? SWELL.waiting : rite.grown, isWaiting ? 1.2 : 2.5);
  }

  /** Told it's dead, it won't have it: all of it drags off key, till the next line's been read. */
  denyRite() {
    const rite = this.rite;
    if (!rite) return;
    this.tune(rite, -0.7, 1.4);
    rite.isDenied = true;
  }

  /** It was wrong: all of it stops dead, and the house keeps the note it stopped on. */
  cutRite() {
    const rite = this.rite;
    if (!rite) return;
    const t = this.ctx.currentTime;
    this.rite = null;
    for (const [param, smoothing] of [[rite.base.gain, 0.012], [rite.hall.gain, 0.3]] as const) {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.setTargetAtTime(0, t, smoothing);
    }
    this.wound = { count: (this.wound?.count ?? 0) + 1, since: t, at: Math.min(Math.max(rite.steps, 1), MOTIF.length - 1) };
    this.nextFragment = t + rand(30, 45);
    this.retire(rite, t + 2.5);
  }

  /** They've left it: it falls away, and nothing's kept of it. Also how it ends when it's worked, in the quiet after. */
  dropRite(over = 3) {
    const rite = this.rite;
    if (!rite) return;
    const t = this.ctx.currentTime;
    this.rite = null;
    for (const param of [rite.base.gain, rite.hall.gain]) {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.setTargetAtTime(0, t, over / 3);
    }
    // Six of the fade's time constants and more, or what's still sounding is cut off with a click.
    this.retire(rite, t + 2 * over + 1);
  }

  /**
   * Over the page at the end, once, when it wasn't let go. The tune, all of it but never coming to rest, over the chord it would
   * have turned from. Taken, it's lower, and stops a note short.
   */
  closing(isTaken: boolean) {
    const { ctx } = this;
    const t = ctx.currentTime + 2.5;
    // The house's chord is gone, with the house.
    for (const { level } of this.voices) aim(ctx, level.gain, 0, 1.5);
    aim(ctx, this.dread.gain, 0, 1.5);
    const space = new ConvolverNode(ctx, { buffer: this.hallBuffer });
    space.connect(this.apart);
    const into = { dry: this.apart, wet: space };
    const root = 110 * up(this.key);
    const notes = isTaken ? 3 : MOTIF.length;
    const pace = NOTE * (isTaken ? 1.5 : 1.3);
    const tune = t + 6;
    for (const [semitones, strength] of [[-12, 0.024], [0, 0.02], [3, 0.017]]) this.string(root * up(semitones), t + rand(0, 1.2), 6, 6 + notes * pace, 12, strength, { drifts: false, wet: 0.9, into });
    MOTIF.slice(0, notes).forEach((semitones, i) => this.glass(220 * (isTaken ? 0.5 : 1) * up(this.key + semitones), tune + i * pace * rand(0.98, 1.03), 0.85, into));
  }

  /** The title's music. Call every frame. Mostly the same, but not always, so that it's never only something going round. */
  title() {
    const t = this.ctx.currentTime;
    if (this.nextMotif === Infinity) this.nextMotif = t + 5;
    if (t < this.nextMotif) return;
    this.nextMotif = t + rand(22, 30);
    const other = this.titles++ > 0 ? Math.random() : 1;
    if (other < 0.18) this.motif(0, 0.8, { octave: 0.5, pace: 1.15 });
    else if (other < 0.32) this.motif(0, 0.9, { notes: 3 });
    else this.motif();
  }

  /** The tune of the thing. `astray` is how far off it has gone, in semitones. */
  motif(astray = 0, strength = 1, { notes = MOTIF.length, pace = 1, octave = 1 }: Telling = {}) {
    const at = this.ctx.currentTime + 0.1;
    // In the key of the chord under it, two octaves up from its root: at a fixed 220 it was off the chord three times in four,
    // and its drifting astray couldn't be told from that.
    MOTIF.slice(0, notes).forEach((semitones, i) => this.glass(this.heardRoot() * 4 * octave * up(semitones + astray * rand(-0.6, 0.6)), at + i * NOTE * pace * rand(0.96, 1.06), strength * (i === MOTIF.length - 1 ? 1.15 : 1)));
  }

  /**
   * Once, when it's at rest: the only time anything in the music is settled. Low strings under the tune, slowly, and this once
   * it comes to rest. As it does, the chord under it turns from minor to major, and then all of it goes. Returns seconds until
   * it's come to rest.
   */
  dawn() {
    const { ctx } = this;
    const now = ctx.currentTime;
    const t = now + 0.8;
    const pace = NOTE * 1.35;
    const tune = t + 4;
    const rests = tune + MOTIF.length * pace;
    // In the key the reading was in.
    const root = 110 * up(this.key);
    const into = { dry: this.morning, wet: this.morningSpace };
    // The note it was cut off at, when it went wrong, is the one that turns: louder, and slower to.
    const wounded = this.wound !== null;
    this.wound = null;
    // The fullest the music ever is: wide, from a low fifth to harmonics high over it, and louder as it comes to rest.
    const voices = [[-12, 0.06, false], [-5, 0.04, false], [0, 0.065, false], [7, 0.05, false], [15, wounded ? 0.075 : 0.06, false], [19, 0.035, false], [24, 0.028, true], [31, 0.016, true]] as const;
    for (const [semitones, strength, airy] of voices) {
      const from = t + rand(0, 1.2);
      // Held until a while after the tune has come to rest, and let go of slowly.
      const { level, glide, stop } = this.sustain(root * up(semitones), 0, from, 5, strength, { airy, wet: 0.95, into });
      level.gain.setValueAtTime(strength, rests - 2.5);
      level.gain.linearRampToValueAtTime(strength * 1.5, rests + 0.5);
      level.gain.setValueAtTime(strength * 1.5, rests + 5);
      level.gain.linearRampToValueAtTime(0, rests + 21);
      stop(rests + 22);
      if (semitones === 15) glide(root * up(16), rests, wounded ? 5 : 3);
    }
    [...MOTIF, 0].forEach((semitones, i) => this.glass(220 * up(this.key + semitones), tune + i * pace * rand(0.98, 1.03), i === MOTIF.length ? 2 : 1.4, into));
    // As it comes to rest, the major chord rung out over it.
    for (const [semitones, delay] of [[12, 0.25], [16, 0.6], [19, 0.95]]) this.glass(220 * up(this.key + semitones), rests + delay, 0.9, into);
    return rests - now;
  }

  /**
   * What the house kept of a reading that went wrong: the tune as far as it got, the last of it flat and held, over a low note.
   * Sourer each time it's gone wrong.
   */
  private broken(strength: number) {
    const { count, at } = this.wound!;
    const t = this.ctx.currentTime + 0.1;
    const sour = SOUR[1] * (count - 1);
    const root = 110 * up(this.key);
    const pace = NOTE * 1.2;
    const held = t + at * pace;
    MOTIF.slice(0, at + 1).forEach((semitones, i) => this.glass(220 * up(this.key + semitones - (i === at ? 0.15 + sour : 0)), t + i * pace, 0.6 * strength * (i === at ? 1.2 : 1)));
    this.string(root * up(-12), t, 4, at * pace + 3, 7, 0.016 * strength, { drifts: false, wet: 0.8 });
    this.string(root * up(MOTIF[at] + 12 - sour), held, 2.5, 3, 6, 0.014 * strength, { sighs: count > 1 ? 1 : 0 });
    if (count > 1) this.string(root * up(MOTIF[at] + 13), held + 1.5, 3, 2, 5, 0.01 * strength);
  }

  /** All of what's held, `off` semitones from in tune. */
  private tune(rite: Rite, off: number, over: number) {
    const t = this.ctx.currentTime;
    for (const note of rite.notes) note.glide(note.frequency * up(off), t, over);
    rite.off = off;
  }

  /** Stops what's left of a reading by `at`, and lets go of it after. */
  private retire(rite: Rite, at: number) {
    for (const note of rite.notes) note.stop(at);
    rite.pulse?.lfo.stop(at);
    const timer = new ConstantSourceNode(this.ctx, { offset: 0 });
    timer.connect(rite.base);
    timer.start();
    timer.stop(at + 4);
    timer.onended = () => {
      for (const node of [rite.base, rite.hall, rite.space, ...rite.over.gains]) node.disconnect();
    };
  }

  /** A note that rises in from `at` and is held until it's stopped, `off` semitones from in tune. */
  private sustain(frequency: number, off: number, at: number, rises: number, strength: number, opts: BowOptions): Held {
    const { level, glide, stop } = this.bow(frequency * up(off), at, opts);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(strength, at + rises);
    return { frequency, level, glide, stop };
  }

  /** Some of the tune, now and then while they're in there: less of it, slower and further off, the more hold the house has. */
  private fragment(stage: number) {
    const notes = stage === 1 ? pick([2, 3]) : stage === 2 ? 3 : 4;
    this.motif(ASTRAY[stage], 0.5, { notes, pace: DRAGS[stage], octave: stage > 1 && Math.random() < 0.5 ? 0.5 : 1 });
  }

  /** A long note, played one of a few ways. */
  private bowed(stage: number, strength: number) {
    const t = this.ctx.currentTime;
    const frequency = this.root * up(pick(BOWED.slice(0, stage > 1 ? 5 : 3)));
    const [rises, holds, falls] = [rand(4, 6.5), rand(1, 4), rand(5, 8)];
    // High and thin, a finger only touching the string: oftener before the house has much hold.
    if (Math.random() < (stage < 2 ? 0.3 : 0.12)) return void this.string(frequency * 2, t, rises + 1, holds, falls + 2, 0.8 * strength, { airy: true });
    // Later on they sigh as they go, and another comes in against them.
    const sighs = stage > 1 && Math.random() < 0.4 ? 1 : 0;
    this.string(frequency, t, rises, holds, falls, strength, { sighs });
    if (stage === 3 || (stage === 2 && Math.random() < 0.25)) {
      const late = rand(1.5, 3);
      this.string(frequency * up(1), t + late, rises, holds, Math.max(2, falls - late), 0.7 * strength);
    }
  }

  private build(frequency: number, index: number): Voice {
    const { ctx } = this;
    const level = new GainNode(ctx, { gain: 0 });
    const soft = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 250 + 90 * index, Q: 0.4 });
    // A few of them, that don't quite agree, from either side.
    const oscillators = [-1, 0, 1].map((side) => {
      const osc = new OscillatorNode(ctx, { type: this.sound.drone, frequency, detune: side * rand(4, 8) + rand(-1.5, 1.5) });
      this.sag.connect(osc.detune);
      // About as much power as the saws under the same filter (a triangle's is nearly all in its fundamental, a square's odd
      // partials carry 5 dB more than a saw's), a little under that where the ear finds it brighter.
      const part = new GainNode(ctx, { gain: { sawtooth: 0.36, triangle: 0.45, square: 0.19 }[this.sound.drone as "sawtooth"] ?? 0.36 });
      osc.connect(part).connect(new StereoPannerNode(ctx, { pan: 0.55 * side })).connect(soft);
      osc.start();
      return osc;
    });
    // The very bottom of it only takes up room.
    soft.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: 42, Q: 0.3 })).connect(level);
    // It breathes, each at its own pace.
    const breath = new OscillatorNode(ctx, { frequency: rand(0.035, 0.08) });
    const depth = new GainNode(ctx, { gain: 55 });
    breath.connect(depth).connect(soft.frequency);
    breath.start();
    // Something dragged across it, higher up, or small speakers would play nothing at all.
    const rosin = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const bow = new BiquadFilterNode(ctx, { type: "bandpass", frequency: frequency * 4, Q: 45 });
    const bowed = new GainNode(ctx, { gain: 2.6 });
    const sway = new OscillatorNode(ctx, { frequency: rand(0.05, 0.11) });
    const swayed = new GainNode(ctx, { gain: 1.2 });
    sway.connect(swayed).connect(bowed.gain);
    const pressure = new GainNode(ctx, { gain: 1 });
    rosin.connect(bow).connect(bowed).connect(pressure).connect(level);
    rosin.start(0, rand(0, 1));
    sway.start();
    level.connect(this.duck);
    return { oscillators, bow, level, pressure };
  }

  /** Violins a long way off, close together and shaking. Silent unless the player is frightened. */
  private buildDread() {
    const { ctx } = this;
    const level = new GainNode(ctx, { gain: 0 });
    const far = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1150, Q: 0.3 });
    far.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: 240, Q: 0.3 })).connect(level);
    [294, 311, 329.6, 349, 587, 622].forEach((frequency, i) => {
      const part = new GainNode(ctx, { gain: i < 4 ? 0.42 : 0.16 });
      // Two rates to each, or they'd all shake as one.
      for (const [least, most, by] of [[8.5, 12.5, 0.17], [0.11, 0.27, 0.15]]) {
        const shake = new OscillatorNode(ctx, { frequency: rand(least, most) });
        shake.connect(new GainNode(ctx, { gain: i < 4 ? by : by * 0.35 })).connect(part.gain);
        shake.start();
      }
      for (const detune of [-7, 6]) {
        const osc = new OscillatorNode(ctx, { type: "sawtooth", frequency, detune: detune + rand(-4, 4) });
        osc.connect(part);
        osc.start();
      }
      part.connect(new StereoPannerNode(ctx, { pan: rand(-0.7, 0.7) })).connect(far);
    });
    level.connect(this.duck);
    level.connect(new GainNode(ctx, { gain: 0.8 })).connect(this.space);
    return level;
  }

  /** Slides to another chord, too slowly to hear it go. */
  private change(stage: number) {
    const t = this.ctx.currentTime;
    this.nextChange = t + rand(CHANGES.min, CHANGES.max);
    this.stage = stage;
    this.rootWas = this.heardRoot();
    this.rootSince = t;
    this.root = pick(ROOTS);
    this.throb?.osc.frequency.setTargetAtTime(this.root * 2, t, 4.2);
    pick(CHORDS[stage]).forEach((semitones, i) => {
      const { oscillators, bow } = this.voices[i];
      const frequency = this.root * up(semitones);
      for (const osc of oscillators) osc.frequency.setTargetAtTime(frequency, t, rand(3, 5.5));
      bow.frequency.setTargetAtTime(frequency * [4, 6, 5][i], t, 4);
    });
  }

  /**
   * One long note out of nothing from `at`, held, and back to nothing. `airy` is a harmonic, a finger only resting on the string,
   * which is nearly all breath; `sighs` is how many semitones it falls as it goes. Returns how to slide it somewhere else.
   */
  private string(frequency: number, at: number, rises: number, holds: number, falls: number, strength: number, { sighs = 0, drifts = true, ...opts }: BowOptions & { sighs?: number; drifts?: boolean } = {}) {
    const letsGo = at + rises + holds;
    const ends = letsGo + falls;
    const { level, glide, stop, strings } = this.bow(frequency, at, opts);
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(strength, at + rises);
    level.gain.setValueAtTime(strength, letsGo);
    level.gain.linearRampToValueAtTime(0, ends);
    if (drifts && !sighs) for (const [param, harmonic] of strings) param.setValueAtTime(frequency * harmonic, at).linearRampToValueAtTime(frequency * harmonic * up(rand(-0.3, 0.3)), ends);
    if (sighs) glide(frequency * up(-sighs), letsGo, falls);
    stop(ends);
    return glide;
  }

  /**
   * A bowed string from `at`, silent until its `level` is raised, and sounding until it's stopped. `airy` is a harmonic, a finger
   * only resting on the string, which is nearly all breath; `bite` is how hard the bow is.
   */
  private bow(frequency: number, at: number, { airy = false, wet = 0.6, bite = 1, pan = rand(-0.7, 0.7), into }: BowOptions = {}) {
    const { ctx } = this;
    const level = new GainNode(ctx, { gain: 0 });
    /** What has to move with it when it moves, and how far up from it each one is. */
    const pitched: [AudioParam, number][] = [];
    const rosin = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    for (const [harmonic, gain] of airy ? [[1, 2.2]] : [[1, 5], [2, 3.5], [3, 1.5]]) {
      const string = new BiquadFilterNode(ctx, { type: "bandpass", frequency: frequency * harmonic, Q: airy ? 120 : 70 });
      pitched.push([string.frequency, harmonic]);
      rosin.connect(string).connect(new GainNode(ctx, { gain: gain * bite })).connect(level);
    }
    const strings = [...pitched];
    // A string and the box it's on, and a hand that isn't quite steady. A harmonic has hardly anything of the box in it.
    const tone = new OscillatorNode(ctx, { type: airy ? "sine" : "sawtooth", frequency });
    this.onTape(tone);
    pitched.push([tone.frequency, 1]);
    const sway = new OscillatorNode(ctx, { frequency: rand(4.2, 5.4) });
    sway.connect(new GainNode(ctx, { gain: frequency * (airy ? 0.0012 : 0.0028) })).connect(tone.frequency);
    if (airy) tone.connect(new GainNode(ctx, { gain: 0.09 })).connect(level);
    else for (const [body, gain] of [[280, 0.16], [520, 0.1], [1100, 0.035]]) tone.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: body, Q: 1.6 })).connect(new GainNode(ctx, { gain })).connect(level);
    const glide = (to: number, from: number, over: number) => {
      for (const [param, harmonic] of pitched) param.setValueAtTime(param.value, from).exponentialRampToValueAtTime(to * harmonic, from + over);
    };
    sway.start(at);
    this.place(level, pan, wet, into);
    rosin.start(at, rand(0, 1));
    tone.start(at);
    const stop = (when: number) => {
      for (const source of [sway, rosin, tone]) source.stop(when);
    };
    tone.onended = () => level.disconnect();
    return { level, glide, stop, strings };
  }

  private glass(frequency: number, at: number, strength: number, into?: Into) {
    const { ctx } = this;
    const { partials, peak, attack, decay, octave, vibrato } = TUNES[this.sound.tune];
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(peak * strength, at + attack);
    level.gain.setTargetAtTime(0, at + attack + 0.18, decay);
    // Long enough for the slowest to have died away: cut sooner, the bell's tail stopped with a tick.
    const ends = at + 2 + decay * 8;
    let last: OscillatorNode | null = null;
    const wobble = vibrato ? new OscillatorNode(ctx, { frequency: rand(4.6, 5.6) }) : null;
    const wobbled = wobble ? new GainNode(ctx, { gain: vibrato }) : null;
    if (wobble && wobbled) {
      wobble.connect(wobbled);
      wobble.start(at);
      wobble.stop(ends);
    }
    for (const [ratio, gain] of partials) {
      const osc = new OscillatorNode(ctx, { frequency: frequency * octave * ratio, detune: rand(-5, 5) });
      this.onTape(osc);
      if (wobbled) wobbled.connect(osc.detune);
      osc.connect(new GainNode(ctx, { gain })).connect(level);
      osc.start(at);
      osc.stop(ends);
      last = osc;
    }
    this.place(level, rand(-0.25, 0.25), 1.1, into);
    last!.onended = () => level.disconnect();
  }

  private place(from: GainNode, pan: number, wet: number, { dry, wet: hall }: Into = { dry: this.duck, wet: this.space }) {
    const side = new StereoPannerNode(this.ctx, { pan });
    from.connect(side).connect(dry);
    from.connect(new GainNode(this.ctx, { gain: wet })).connect(hall);
  }
}
