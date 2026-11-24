import { Vector3, type Camera } from "./babylon";
import type { SoundPath } from "./acoustics";

/** Seconds a short sound keeps being tracked; longer than any of them lasts. */
const SHORT_SOUND = 3;
/** Extra left/right difference on top of HRTF, which barely separates low sounds on speakers. */
const EXTRA_PAN = 0.5;

interface Voice {
  at: Vector3;
  expires: number;
  apply(path: SoundPath, pan: number, smoothing: number): void;
  end(): void;
  /** Makes no sound just now, so there's no need to follow it. */
  silent?(): boolean;
}

// All sounds are synthesized, so there are no audio files to load.
// Web Audio is right-handed and Babylon left-handed: z is negated at this boundary.
export class GameAudio {
  readonly ctx = new AudioContext();
  readonly master = this.ctx.createGain();
  readonly output = this.ctx.createGain();
  /** Small-speaker tone for the walkie-talkie, which the player carries, so it has no direction. */
  private walkie = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1500, Q: 0.7 });
  /** How a sound made at a point reaches the player. */
  tracePath: (at: Vector3) => SoundPath = (at) => ({ from: at, distance: 1, loss: 0 });
  /** Told of sounds loud enough to cover others, on the scale of `World.din`, and how long they last. */
  onLoud: (at: Vector3, loudness: number, seconds: number) => void = () => {};
  /** Everything playing at a place, updated every frame as the player moves and doors open. */
  private voices = new Set<Voice>();
  /** What's always there: the hum, the wind and the rain. */
  private bed = this.ctx.createGain();
  private weather!: { rain: GainNode; rainTone: BiquadFilterNode; roof: GainNode; wind: GainNode };
  private ear = new Vector3();
  private right = new Vector3(1, 0, 0);
  private noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);

  constructor() {
    // A safety net for several loud sounds at once. Single sounds must stay below it, or near and far sound the same.
    // The output gain offsets its built-in makeup gain.
    const limiter = new DynamicsCompressorNode(this.ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.2 });
    this.output.gain.value = 0.75;
    this.master.connect(limiter).connect(this.output).connect(this.ctx.destination);
    this.walkie.connect(this.master);
    this.bed.connect(this.master);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.startAmbience();
  }

  /** Browsers keep audio suspended until a user gesture. */
  resume() {
    return this.ctx.resume();
  }

  /** Freezes every sound in place until resume. */
  suspend() {
    return this.ctx.suspend();
  }

  updateListener(camera: Camera) {
    const p = camera.globalPosition;
    const f = camera.getForwardRay().direction;
    this.ear.copyFrom(p);
    Vector3.CrossToRef(Vector3.UpReadOnly, f, this.right);
    this.right.normalize();
    // Deprecated, but Firefox has no AudioListener.positionX.
    this.ctx.listener.setPosition(p.x, p.y, -p.z);
    this.ctx.listener.setOrientation(f.x, f.y, -f.z, 0, 1, 0);
    for (const voice of this.voices) {
      if (this.ctx.currentTime > voice.expires) {
        voice.end();
        this.voices.delete(voice);
      } else if (!voice.silent?.()) {
        this.place(voice, 0.06);
      }
    }
  }

  footstep() {
    this.burst(this.master, 0.12, 180 + Math.random() * 80, 1.4);
  }

  /** Slower and heavier than the player's. */
  ghostStep(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.18, 200 + Math.random() * 60, 2.3);
    this.drop(out, 90, 45, 0.15, 0.4);
    // The sole on the boards. The rest is too low to place, or for walls to muffle.
    this.burst(out, 0.08, 1300 + Math.random() * 400, 0.9);
  }

  /** Close by, in or out. */
  breath(at: Vector3, inward: boolean) {
    if (inward) this.burst(this.at(at), 1, 2200, 0.9, 0.6);
    else this.burst(this.at(at), 1.3, 1200, 1.2, 0.3);
  }

  impact(at: Vector3, strength: number) {
    const out = this.at(at);
    this.burst(out, 0.08, 2500, 0.55 * strength);
    this.drop(out, 420, 180, 0.12, 0.25 * strength);
  }

  click(at: Vector3) {
    this.burst(this.at(at), 0.03, 4000, 0.4);
  }

  /** A switch that does nothing: duller and softer than click. */
  deadClick(at: Vector3) {
    this.burst(this.at(at), 0.05, 900, 0.3);
  }

  /** Looping static at a fixed spot, silent until switched on. */
  createRadio(at: Vector3) {
    const { input: out, voice: heard } = this.voiceAt(at, Infinity);
    let on = false;
    let talksUntil = 0;
    heard.silent = () => !on && this.ctx.currentTime > talksUntil;
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    const volume = this.ctx.createGain();
    volume.gain.value = 0;
    hiss.connect(filter).connect(volume).connect(out);
    hiss.start();

    return {
      setOn: (now: boolean) => {
        if (!on && now) this.place(heard, 0);
        if (on && !now) talksUntil = Math.max(talksUntil, this.ctx.currentTime + 0.3); // as it fades
        on = now;
        volume.gain.setTargetAtTime(on ? 0.225 : 0, this.ctx.currentTime, 0.03);
      },
      /** Returns how long it lasts. */
      voice: () => {
        const duration = 1.5 + Math.random() * 1.5;
        talksUntil = this.ctx.currentTime + duration + 0.2;
        this.babble(out, duration);
        this.onLoud(at, 1, duration);
        return duration;
      },
    };
  }

  /** Walkie-talkie key click. */
  squelch(volume = 1) {
    this.burst(this.walkie, 0.06, 3000, 0.3 * volume);
  }

  /**
   * An open channel while dispatch talks: soft, wavering static with no voice. Interference, 0..1, makes it break up.
   * Returns how to cut it short.
   */
  dispatchNoise(duration: number, interference: number) {
    const t = this.ctx.currentTime;
    const { hiss, level } = this.lineStatic();
    for (let s = 0; s < duration - 0.15; s += 0.1 + Math.random() * 0.2) {
      level.setTargetAtTime(staticLevel(interference), t + s, 0.04);
    }
    level.setTargetAtTime(0, t + duration - 0.15, 0.04);
    hiss.stop(t + duration);
    return () => {
      const { currentTime } = this.ctx;
      level.cancelScheduledValues(currentTime);
      level.setTargetAtTime(0, currentTime, 0.02);
      hiss.stop(currentTime + 0.15);
    };
  }

  /** The same static with no set length. Call `waver` a few times a second, so that it follows the interference. */
  openLine() {
    const { hiss, level } = this.lineStatic();
    return {
      waver: (interference: number) => level.setTargetAtTime(staticLevel(interference), this.ctx.currentTime, 0.04),
      close: () => {
        level.setTargetAtTime(0, this.ctx.currentTime, 0.04);
        hiss.stop(this.ctx.currentTime + 0.3);
      },
    };
  }

  /** Silent until its level is raised. */
  private lineStatic() {
    const t = this.ctx.currentTime;
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const soften = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 1700 });
    const level = this.ctx.createGain();
    level.gain.setValueAtTime(0, t);
    hiss.connect(soften).connect(level).connect(this.walkie);
    hiss.start(t, Math.random());
    return { hiss, level: level.gain };
  }

  /** A footstep picked up by an open mic. `strength` 0..1. */
  lineStep(strength: number) {
    if (strength > 0) this.burst(this.walkie, 0.16, 800 + Math.random() * 200, 0.7 * strength, 0.01);
  }

  /** One breath, in or out, picked up by an open mic. `strength` 0..1. */
  lineBreath(strength: number, inward: boolean) {
    if (strength <= 0) return;
    if (inward) this.burst(this.walkie, 0.8, 2400, 0.24 * strength, 0.5);
    else this.burst(this.walkie, 1, 1300, 0.34 * strength, 0.25);
  }

  /** One thump of a heart on a tape, through a small speaker. `strength` 0..1. */
  tapeBeat(strength: number) {
    this.burst(this.walkie, 0.11, 600, 1.6 * strength, 0.01);
    this.drop(this.master, 95, 55, 0.13, 0.22 * strength);
  }

  /** The ghost's speech over the walkie-talkie. */
  lineVoice(duration: number) {
    const level = new GainNode(this.ctx, { gain: 0.9 });
    level.connect(this.walkie);
    this.babble(level, duration);
  }

  /** The ghost's garbled speech: a buzz through a vowel-like filter that keeps jumping. */
  private babble(out: AudioNode, duration: number) {
    const t = this.ctx.currentTime;
    const buzz = this.ctx.createOscillator();
    buzz.type = "sawtooth";
    const vowel = this.ctx.createBiquadFilter();
    vowel.type = "bandpass";
    vowel.Q.value = 5;
    const level = this.ctx.createGain();
    level.gain.setValueAtTime(0, t);
    for (let s = 0; s < duration - 0.15; s += 0.12 + Math.random() * 0.15) {
      buzz.frequency.setValueAtTime(75 + Math.random() * 35, t + s);
      vowel.frequency.setTargetAtTime(350 + Math.random() * 1400, t + s, 0.03);
      level.gain.setTargetAtTime(Math.random() < 0.2 ? 0 : 1.08, t + s, 0.02);
    }
    level.gain.setTargetAtTime(0, t + duration - 0.15, 0.03);
    buzz.connect(vowel).connect(level).connect(out);
    buzz.start(t);
    buzz.stop(t + duration);
  }

  /** `strength` 0..1. */
  heartbeat(strength: number) {
    this.drop(this.master, 85, 45, 0.16, 0.5 * strength);
    const second = this.ctx.currentTime + 0.22;
    const osc = this.ctx.createOscillator();
    osc.frequency.value = 60;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, second);
    g.gain.linearRampToValueAtTime(0.35 * strength, second + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, second + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(second);
    osc.stop(second + 0.16);
  }

  thud(at: Vector3) {
    this.burst(this.at(at), 0.2, 300, 2);
    this.onLoud(at, 0.6, 0.2);
  }

  knock(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.12, 500, 1);
    this.drop(out, 160, 70, 0.15, 0.4);
  }

  slam(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.5, 1800, 0.95);
    this.drop(out, 140, 35, 0.6, 0.5);
    this.onLoud(at, 1.2, 0.4);
  }

  creak(at: Vector3) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(70, t);
    for (let i = 1; i <= 8; i++) osc.frequency.linearRampToValueAtTime(60 + Math.random() * 70, t + i * 0.13);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    filter.Q.value = 6;
    osc.connect(filter).connect(this.fade(1.6, 1.1, 0.1)).connect(this.at(at));
    osc.start(t);
    osc.stop(t + 1.1);
    this.onLoud(at, 0.7, 1.1);
  }

  /** A hinge turning very slowly. */
  groan(at: Vector3) {
    const t = this.ctx.currentTime;
    const out = this.at(at);
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(34, t);
    for (let i = 1; i <= 12; i++) osc.frequency.linearRampToValueAtTime(26 + Math.random() * 26, t + i * 0.2);
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 620, Q: 9 });
    osc.connect(filter).connect(this.fade(1.3, 2.5, 0.5)).connect(out);
    osc.start(t);
    osc.stop(t + 2.5);
  }

  /** Wood or rope taking a weight, and giving it back. `strength` 0..1. */
  rock(at: Vector3, strength: number) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(95 + Math.random() * 30, t);
    osc.frequency.linearRampToValueAtTime(70 + Math.random() * 25, t + 0.35);
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 780, Q: 7 });
    osc.connect(filter).connect(this.fade(0.55 * strength + 0.02, 0.4, 0.08)).connect(this.at(at));
    osc.start(t);
    osc.stop(t + 0.4);
  }

  /** Words, or the shape of them, under the breath. Returns how long it lasts. */
  whisper(at: Vector3) {
    const t = this.ctx.currentTime;
    const { input } = this.voiceAt(at, 6);
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.noise;
    breath.loop = true;
    const mouth = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 2200, Q: 2.4 });
    const level = new GainNode(this.ctx, { gain: 0 });
    let s = 0;
    for (let i = 0, count = 5 + Math.floor(Math.random() * 6); i < count; i++) {
      mouth.frequency.setTargetAtTime(900 + Math.random() * 3200, t + s, 0.03);
      level.gain.setTargetAtTime(0.5 + Math.random() * 0.6, t + s, 0.02);
      const length = 0.08 + Math.random() * 0.2;
      level.gain.setTargetAtTime(0, t + s + length, 0.03);
      s += length + (Math.random() < 0.25 ? 0.35 : 0.06);
    }
    breath.connect(mouth).connect(level).connect(input);
    breath.start(t, Math.random());
    breath.stop(t + s + 0.3);
    return s + 0.2;
  }

  /** Nails, drawn down the inside of a wall. Returns how long it lasts. */
  scratch(at: Vector3) {
    const t = this.ctx.currentTime;
    const { input } = this.voiceAt(at, 8);
    const strokes = 2 + Math.floor(Math.random() * 4);
    const nails = this.ctx.createBufferSource();
    nails.buffer = this.noise;
    nails.loop = true;
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 2600, Q: 3 });
    const level = new GainNode(this.ctx, { gain: 0 });
    for (let i = 0; i < strokes; i++) {
      const from = t + i * 0.75;
      tone.frequency.setValueAtTime(3300, from);
      tone.frequency.linearRampToValueAtTime(1700, from + 0.5);
      // Catches on the way.
      for (let j = 0; j < 10; j++) level.gain.setTargetAtTime(0.2 + Math.random() * 0.75, from + j * 0.05, 0.01);
      level.gain.setTargetAtTime(0, from + 0.5, 0.03);
    }
    nails.connect(tone).connect(level).connect(input);
    nails.start(t, Math.random());
    nails.stop(t + strokes * 0.75);
    return strokes * 0.75;
  }

  /** A window sliding in its frame. */
  slide(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.9, 700, 1.3, 0.25);
    this.burst(out, 0.5, 2200, 0.25, 0.1);
    this.onLoud(at, 1.8, 0.9);
  }

  /** A knuckle on glass. */
  tap(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.04, 5000, 0.5);
    this.drop(out, 1700, 1300, 0.07, 0.25);
  }

  /** A drop landing in water. */
  drip(at: Vector3) {
    this.drop(this.at(at), 900 + Math.random() * 300, 1900, 0.09, 0.3);
  }

  /** A bolt shot home. */
  bolt(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.16, 1500, 0.7, 0.08);
    this.drop(out, 240, 120, 0.1, 0.35);
    this.onLoud(at, 0.6, 0.2);
  }

  /** A lamp with too much going through it. */
  surge(at: Vector3, seconds: number) {
    const t = this.ctx.currentTime;
    const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency: 120 });
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1400, Q: 1.5 });
    osc.connect(filter).connect(this.fade(0.5, seconds, seconds * 0.9)).connect(this.at(at, seconds + 1));
    osc.start(t);
    osc.stop(t + seconds);
  }

  /** Cloth dragged along a rail. */
  swish(at: Vector3) {
    this.burst(this.at(at), 0.8, 2600, 0.3, 0.2);
    this.onLoud(at, 0.6, 0.8);
  }

  /** Wind coming in at a window. Returns how to stop it. */
  startDraft(at: Vector3) {
    const { input, voice } = this.voiceAt(at, Infinity);
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 480, Q: 1.2 });
    const drift = new OscillatorNode(this.ctx, { frequency: 0.13 });
    const depth = new GainNode(this.ctx, { gain: 180 });
    drift.connect(depth).connect(filter.frequency);
    const level = new GainNode(this.ctx, { gain: 0 });
    level.gain.setTargetAtTime(0.3, this.ctx.currentTime, 0.4);
    wind.connect(filter).connect(level).connect(input);
    wind.start(0, Math.random());
    drift.start();
    return () => {
      const t = this.ctx.currentTime;
      level.gain.setTargetAtTime(0, t, 0.1);
      wind.stop(t + 1);
      drift.stop(t + 1);
      voice.expires = t + 1;
    };
  }

  sting(volume = 1) {
    const t = this.ctx.currentTime;
    const out = this.fade(0.3 * volume, 2.2, 0.02);
    out.connect(this.master);
    for (const freq of [233, 247, 349, 370, 988, 1047]) {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 2.2);
      const g = this.ctx.createGain();
      g.gain.value = 0.2;
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + 2.2);
    }
    this.drop(this.master, 110, 30, 1.2, 0.8 * volume);
  }

  /** How hard it's raining and blowing, 0..1, and how much of that gets in to where the player is. Only a little louder than a clear night: it goes on for the whole visit. */
  setWeather(rain: number, wind: number, exposure: number) {
    const t = this.ctx.currentTime;
    this.weather.rain.gain.setTargetAtTime(0.034 * rain * (0.35 + 0.65 * exposure), t, 0.3);
    this.weather.rainTone.frequency.setTargetAtTime(500 + 5500 * exposure, t, 0.3);
    // Drops on the roof, which are only made out from under it.
    this.weather.roof.gain.setTargetAtTime(exposure < 1 ? 0.03 * rain : 0, t, 0.3);
    this.weather.wind.gain.setTargetAtTime(0.0432 * (1 + 0.9 * wind * (0.5 + 0.5 * exposure)), t, 0.5);
  }

  /** `power` 0..1: a distant roll up to a crack overhead. */
  thunder(power: number, indoors: boolean) {
    const muffle = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: indoors ? 420 : 1600 });
    muffle.connect(this.master);
    if (power > 0.6) this.burst(muffle, 0.5, 3500, 0.9 * power, 0.01);
    this.drop(muffle, 80, 28, 1.4, 0.5 * power);
    const t = this.ctx.currentTime;
    const roll = this.ctx.createBufferSource();
    roll.buffer = this.noise;
    roll.loop = true;
    const low = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 130 + 160 * power });
    const level = new GainNode(this.ctx, { gain: 0 });
    const length = 4 + Math.random() * 4;
    for (let s = 0; s < length - 0.6; s += 0.15 + Math.random() * 0.45) {
      level.gain.setTargetAtTime(1.5 * power * (0.3 + Math.random() * 0.7) * (1 - s / length), t + s, 0.1);
    }
    level.gain.setTargetAtTime(0, t + length - 0.6, 0.3);
    roll.connect(low).connect(level).connect(muffle);
    roll.start(t, Math.random());
    roll.stop(t + length + 1.5);
    roll.onended = () => muffle.disconnect();
  }

  /** Looped noise through a filter, silent until it's turned up. */
  private loop(type: BiquadFilterType, frequency: number, Q: number) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const tone = new BiquadFilterNode(this.ctx, { type, frequency, Q });
    const level = new GainNode(this.ctx, { gain: 0 });
    source.connect(tone).connect(level).connect(this.bed);
    source.start(0, Math.random());
    return { tone, level };
  }

  private startAmbience() {
    for (const freq of [55, 58.3, 110.7]) {
      const osc = this.ctx.createOscillator();
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.0176;
      osc.connect(g).connect(this.bed);
      osc.start();
    }
    // Wind: looped noise whose filter drifts slowly.
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 350;
    filter.Q.value = 2;
    const drift = this.ctx.createOscillator();
    drift.frequency.value = 0.07;
    const depth = this.ctx.createGain();
    depth.gain.value = 150;
    drift.connect(depth).connect(filter.frequency);
    const g = this.ctx.createGain();
    g.gain.value = 0.0432;
    const rain = this.loop("lowpass", 3000, 0.4);
    const roof = this.loop("bandpass", 950, 0.8);
    this.weather = { rain: rain.level, rainTone: rain.tone, roof: roof.level, wind: g };
    wind.connect(filter).connect(g).connect(this.bed);
    wind.start();
    drift.start();
  }

  /** Everything that's always there stops, and comes back little by little. */
  hush(seconds: number) {
    const t = this.ctx.currentTime;
    this.bed.gain.setTargetAtTime(0, t, 0.12);
    this.bed.gain.setTargetAtTime(1, t + seconds, 2);
  }

  /** One thump of the house's heart. `strength` 0..1. */
  houseBeat(at: Vector3, strength: number) {
    const out = this.at(at, 0.8);
    this.burst(out, 0.2, 170, 2.2 * strength, 0.012);
    this.drop(out, 72, 40, 0.24, 0.8 * strength);
  }

  /** Destination for a sound made at a point in the house. */
  private at(p: Vector3, lifetime = SHORT_SOUND) {
    return this.voiceAt(p, lifetime).input;
  }

  private voiceAt(p: Vector3, lifetime: number) {
    const filter = this.ctx.createBiquadFilter();
    const volume = this.ctx.createGain();
    const panner = new PannerNode(this.ctx, { panningModel: "HRTF", refDistance: 1, rolloffFactor: 0.8 });
    const stereo = this.ctx.createStereoPanner();
    filter.connect(volume).connect(panner).connect(stereo).connect(this.master);

    const set = (param: AudioParam, value: number, smoothing: number) => {
      // Moves play out over several frames, since jumps would click.
      if (smoothing > 0) param.setTargetAtTime(value, this.ctx.currentTime, smoothing);
      else param.value = value;
    };
    const voice: Voice = {
      at: p.clone(),
      expires: this.ctx.currentTime + lifetime,
      apply: ({ from, loss }, pan, smoothing) => {
        set(filter.frequency, 300 + 19700 * Math.exp(-4 * loss), smoothing);
        set(volume.gain, Math.exp(-0.45 * loss), smoothing);
        set(panner.positionX, from.x, smoothing);
        set(panner.positionY, from.y, smoothing);
        set(panner.positionZ, -from.z, smoothing);
        set(stereo.pan, pan, smoothing);
      },
      end: () => stereo.disconnect(),
    };
    this.place(voice, 0);
    this.voices.add(voice);
    return { input: filter, voice };
  }

  private place(voice: Voice, smoothing: number) {
    const path = this.tracePath(voice.at);
    const toSound = path.from.subtract(this.ear);
    const pan = toSound.lengthSquared() > 0.01 ? Vector3.Dot(toSound.normalize(), this.right) * EXTRA_PAN : 0;
    voice.apply(path, pan, smoothing);
  }

  /** Gain that rises over `attack` seconds, then decays to silence by `duration`. */
  private fade(peak: number, duration: number, attack: number) {
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    return g;
  }

  private burst(out: AudioNode, duration: number, cutoff: number, volume: number, attack = 0.005) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    src.connect(filter).connect(this.fade(volume, duration, attack)).connect(out);
    src.start(0, Math.random());
    src.stop(this.ctx.currentTime + duration);
  }

  private drop(out: AudioNode, from: number, to: number, duration: number, volume: number) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    osc.connect(this.fade(volume, duration, 0.005)).connect(out);
    osc.start(t);
    osc.stop(t + duration);
  }
}

/** How loud the static is at a moment. It wavers, and interference makes it louder and drops it out. */
function staticLevel(interference: number) {
  if (Math.random() < interference * 0.35) return 0.01;
  return 0.055 * (1 + 0.8 * interference) * (0.75 + Math.random() * 0.25);
}
