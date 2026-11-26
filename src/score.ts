/** What the music follows. Never the ghost, so that nothing about where it is or what it's doing can be heard in it. */
export interface Mood {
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
/** Seconds between some of the tune coming back while they're in there, and how frightened is too frightened to hear it. */
const FRAGMENTS = [140, 260];
const FRAGMENT_FEAR = 0.45;
/** How far off the tune has gone, in semitones, and how much slower it is, by stage. */
const ASTRAY = [0, 0, 0.35, 0.9];
const DRAGS = [1, 1.1, 1.25, 1.4];
/** How much harder the bows bite into the strings, all of them at once, when the player is frightened. */
const PRESSES = 1.3;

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

/** The music: a low chord that closes in, and bowed notes that rise slowly out of it and go. Nothing in it starts suddenly. */
export class Score {
  readonly output: GainNode;
  private duck: GainNode;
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

  constructor(
    private ctx: BaseAudioContext,
    hall: AudioBuffer,
  ) {
    this.output = new GainNode(ctx, { gain: LEVEL });
    this.duck = new GainNode(ctx, { gain: 1 });
    this.duck.connect(this.output);
    this.space = new ConvolverNode(ctx, { buffer: hall });
    this.space.connect(this.duck);
    // Long enough that it isn't heard going round.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.voices = CHORDS[0][0].map((semitones, i) => this.build(this.root * up(semitones), i));
    this.dread = this.buildDread();
  }

  /** Player setting, 0 to 1. */
  set volume(level: number) {
    aim(this.ctx, this.output.gain, LEVEL * level * level, 0.02);
  }

  update({ hold, stage, fear, indoors, isListening, released }: Mood) {
    const { ctx } = this;
    const t = ctx.currentTime;
    aim(ctx, this.duck.gain, isListening ? DUCKED : 1, isListening ? 0.6 : 3);
    aim(ctx, this.dread.gain, released ? 0 : 0.02 * fear * fear, fear > 0.5 ? 1.2 : 3);
    // Once it's at rest the chord goes, slowly, and leaves the morning.
    const loud = released ? 0 : indoors ? 0.6 + 0.55 * hold : 0.4;
    for (let i = 0; i < this.voices.length; i++) {
      const { level, pressure } = this.voices[i];
      aim(ctx, level.gain, (i === 0 ? 0.07 : 0.05) * loud, released ? 5 : 4);
      aim(ctx, pressure.gain, 1 + PRESSES * fear, fear > 0.5 ? 1 : 3);
    }
    if (t >= this.nextChange || stage !== this.stage) this.change(stage);
    if (released) return;
    if (this.nextBow === 0) this.nextBow = t + rand(12, 26);
    if (t >= this.nextBow) {
      const [least, most] = BOWS[stage];
      this.nextBow = t + rand(least, most);
      if (indoors) this.bowed(stage, 0.02 + 0.02 * hold);
    }
    if (this.nextFragment === 0) this.nextFragment = t + rand(90, 160);
    if (t >= this.nextFragment) {
      this.nextFragment = t + rand(FRAGMENTS[0], FRAGMENTS[1]);
      if (indoors && !isListening && fear < FRAGMENT_FEAR && stage > 0) this.fragment(stage);
    }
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
    MOTIF.slice(0, notes).forEach((semitones, i) => this.glass(220 * octave * up(semitones + astray * rand(-0.6, 0.6)), at + i * NOTE * pace * rand(0.96, 1.06), strength * (i === MOTIF.length - 1 ? 1.15 : 1)));
  }

  /**
   * Once, when it's at rest: the only time anything in the music is settled. Low strings under the tune, slowly, and this once
   * it comes to rest. As it does, the chord under it turns from minor to major, and then all of it goes.
   */
  dawn() {
    const t = this.ctx.currentTime + 1.5;
    const pace = NOTE * 1.6;
    const tune = t + 7;
    const rests = tune + MOTIF.length * pace;
    const root = 110;
    for (const [semitones, strength, airy] of [[-12, 0.026, false], [0, 0.03, false], [7, 0.024, false], [15, 0.02, false], [24, 0.01, true]] as const) {
      const from = t + rand(0, 1.5);
      // Held until a little after the tune has come to rest, and let go of slowly.
      const glide = this.string(root * up(semitones), from, 8, rests + 4 - from - 8, 20, strength, { airy, drifts: false, wet: 0.9 });
      if (semitones === 15) glide(root * up(16), rests, 3.5);
    }
    [...MOTIF, 0].forEach((semitones, i) => this.glass(220 * up(semitones), tune + i * pace * rand(0.98, 1.03), i === MOTIF.length ? 1.05 : 0.85));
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
      const osc = new OscillatorNode(ctx, { type: "sawtooth", frequency, detune: side * rand(4, 8) + rand(-1.5, 1.5) });
      const part = new GainNode(ctx, { gain: 0.36 });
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
    this.root = pick(ROOTS);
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
  private string(frequency: number, at: number, rises: number, holds: number, falls: number, strength: number, { airy = false, sighs = 0, drifts = true, wet = 0.6 } = {}) {
    const { ctx } = this;
    const letsGo = at + rises + holds;
    const ends = letsGo + falls;
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(strength, at + rises);
    level.gain.setValueAtTime(strength, letsGo);
    level.gain.linearRampToValueAtTime(0, ends);
    /** What has to move with it when it moves, and how far up from it each one is. */
    const pitched: [AudioParam, number][] = [];
    const rosin = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    for (const [harmonic, gain] of airy ? [[1, 2.2]] : [[1, 5], [2, 3.5], [3, 1.5]]) {
      const string = new BiquadFilterNode(ctx, { type: "bandpass", frequency: frequency * harmonic, Q: airy ? 120 : 70 });
      if (drifts && !sighs) string.frequency.setValueAtTime(frequency * harmonic, at).linearRampToValueAtTime(frequency * harmonic * up(rand(-0.3, 0.3)), ends);
      pitched.push([string.frequency, harmonic]);
      rosin.connect(string).connect(new GainNode(ctx, { gain })).connect(level);
    }
    // A string and the box it's on, and a hand that isn't quite steady. A harmonic has hardly anything of the box in it.
    const tone = new OscillatorNode(ctx, { type: airy ? "sine" : "sawtooth", frequency });
    pitched.push([tone.frequency, 1]);
    const sway = new OscillatorNode(ctx, { frequency: rand(4.2, 5.4) });
    sway.connect(new GainNode(ctx, { gain: frequency * (airy ? 0.0012 : 0.0028) })).connect(tone.frequency);
    if (airy) tone.connect(new GainNode(ctx, { gain: 0.09 })).connect(level);
    else for (const [body, gain] of [[280, 0.16], [520, 0.1], [1100, 0.035]]) tone.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: body, Q: 1.6 })).connect(new GainNode(ctx, { gain })).connect(level);
    const glide = (to: number, from: number, over: number) => {
      for (const [param, harmonic] of pitched) param.setValueAtTime(param.value, from).exponentialRampToValueAtTime(to * harmonic, from + over);
    };
    if (sighs) glide(frequency * up(-sighs), letsGo, falls);
    sway.start(at);
    sway.stop(ends);
    this.place(level, rand(-0.7, 0.7), wet);
    rosin.start(at, rand(0, 1));
    tone.start(at);
    rosin.stop(ends);
    tone.stop(ends);
    tone.onended = () => level.disconnect();
    return glide;
  }

  private glass(frequency: number, at: number, strength: number) {
    const { ctx } = this;
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.034 * strength, at + 0.12);
    level.gain.setTargetAtTime(0, at + 0.3, 1.1);
    const ends = at + 6;
    let last: OscillatorNode | null = null;
    for (const [ratio, gain] of [[1, 1], [0.5, 0.5], [2.76, 0.16], [5.4, 0.05]]) {
      const osc = new OscillatorNode(ctx, { frequency: frequency * ratio, detune: rand(-5, 5) });
      osc.connect(new GainNode(ctx, { gain })).connect(level);
      osc.start(at);
      osc.stop(ends);
      last = osc;
    }
    this.place(level, rand(-0.25, 0.25), 1.1);
    last!.onended = () => level.disconnect();
  }

  private place(from: GainNode, pan: number, wet: number) {
    const side = new StereoPannerNode(this.ctx, { pan });
    from.connect(side).connect(this.duck);
    from.connect(new GainNode(this.ctx, { gain: wet })).connect(this.space);
  }
}
