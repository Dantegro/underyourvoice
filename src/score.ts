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
}

const LEVEL = 1;
/** How much of it is left while there's something to listen to. */
const DUCKED = 0.3;
const ROOTS = [49, 51.9, 55, 58.3];
/** Semitones over the root, by stage: an open fifth, then closer and closer to it. */
const CHORDS = [[0, 7, 12], [0, 7, 13], [0, 6, 13], [0, 1, 6]];
const CHANGES = { min: 24, max: 44 };
/** Seconds from one bowed note to the next, by stage. */
const BOWS = [[34, 60], [24, 44], [16, 32], [26, 46]];
/** Semitones, a note for each word, or near enough: un-der your voice. The last never comes to rest. */
const MOTIF = [0, 3, 2, -5];
const NOTE = 1.9;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const up = (semitones: number) => 2 ** (semitones / 12);

interface Voice {
  oscillators: OscillatorNode[];
  bow: BiquadFilterNode;
  level: GainNode;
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
    this.voices = CHORDS[0].map((semitones, i) => this.build(this.root * up(semitones), i));
    this.dread = this.buildDread();
  }

  /** Player setting, 0 to 1. */
  set volume(level: number) {
    this.output.gain.value = LEVEL * level * level;
  }

  update({ hold, stage, fear, indoors, isListening }: Mood) {
    const t = this.ctx.currentTime;
    this.duck.gain.setTargetAtTime(isListening ? DUCKED : 1, t, isListening ? 0.6 : 3);
    this.dread.gain.setTargetAtTime(0.02 * fear * fear, t, fear > 0.5 ? 1.2 : 3);
    const loud = indoors ? 0.6 + 0.55 * hold : 0.4;
    this.voices.forEach(({ level }, i) => level.gain.setTargetAtTime((i === 0 ? 0.07 : 0.05) * loud, t, 4));
    if (t >= this.nextChange || stage !== this.stage) this.change(stage);
    if (this.nextBow === 0) this.nextBow = t + rand(12, 26);
    if (t >= this.nextBow) {
      const [least, most] = BOWS[stage];
      this.nextBow = t + rand(least, most);
      if (indoors) this.bow(this.root * up([12, 19, 24, 25, 30][Math.floor(rand(0, stage > 1 ? 5 : 3))]), 0.02 + 0.02 * hold);
    }
  }

  /** The title's music. Call every frame. */
  title() {
    const t = this.ctx.currentTime;
    if (this.nextMotif === Infinity) this.nextMotif = t + 5;
    if (t < this.nextMotif) return;
    this.nextMotif = t + rand(22, 30);
    this.motif();
  }

  /** The tune of the thing. `astray` is how far off it has gone, in semitones. */
  motif(astray = 0, strength = 1) {
    const at = this.ctx.currentTime + 0.1;
    MOTIF.forEach((semitones, i) => this.glass(220 * up(semitones + astray * rand(-0.6, 0.6)), at + i * NOTE * rand(0.96, 1.06), strength * (i === 3 ? 1.15 : 1)));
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
    rosin.connect(bow).connect(bowed).connect(level);
    rosin.start(0, rand(0, 1));
    sway.start();
    level.connect(this.duck);
    return { oscillators, bow, level };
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
    this.root = ROOTS[Math.floor(rand(0, ROOTS.length))];
    CHORDS[stage].forEach((semitones, i) => {
      const { oscillators, bow } = this.voices[i];
      const frequency = this.root * up(semitones);
      for (const osc of oscillators) osc.frequency.setTargetAtTime(frequency, t, rand(3, 5.5));
      bow.frequency.setTargetAtTime(frequency * [4, 6, 5][i], t, 4);
    });
  }

  /** One long note out of nothing and back. */
  private bow(frequency: number, strength: number) {
    const { ctx } = this;
    const t = ctx.currentTime;
    const [rises, stays, falls] = [rand(4, 6.5), rand(1, 4), rand(5, 8)];
    const ends = t + rises + stays + falls;
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(strength, t + rises);
    level.gain.setValueAtTime(strength, t + rises + stays);
    level.gain.linearRampToValueAtTime(0, ends);
    const rosin = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    for (const [harmonic, gain] of [[1, 5], [2, 3.5], [3, 1.5]]) {
      const string = new BiquadFilterNode(ctx, { type: "bandpass", frequency: frequency * harmonic, Q: 70 });
      string.frequency.linearRampToValueAtTime(frequency * harmonic * up(rand(-0.3, 0.3)), ends);
      rosin.connect(string).connect(new GainNode(ctx, { gain })).connect(level);
    }
    // A string and the box it's on, and a hand that isn't quite steady.
    const tone = new OscillatorNode(ctx, { type: "sawtooth", frequency });
    const sway = new OscillatorNode(ctx, { frequency: rand(4.2, 5.4) });
    sway.connect(new GainNode(ctx, { gain: frequency * 0.0028 })).connect(tone.frequency);
    for (const [body, gain] of [[280, 0.16], [520, 0.1], [1100, 0.035]]) tone.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: body, Q: 1.6 })).connect(new GainNode(ctx, { gain })).connect(level);
    sway.start(t);
    sway.stop(ends);
    this.place(level, rand(-0.7, 0.7), 0.6);
    rosin.start(t, rand(0, 1));
    tone.start(t);
    rosin.stop(ends);
    tone.stop(ends);
    tone.onended = () => level.disconnect();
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
