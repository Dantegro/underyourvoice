import { Vector3, type Camera } from "./babylon";
import type { SoundPath } from "./acoustics";
import * as samples from "./samples";
import type { Floor, Material } from "./samples";
import { Score } from "./score";

/** Seconds a short sound keeps being tracked; longer than any of them lasts. */
const SHORT_SOUND = 3;
/** Extra left/right difference on top of HRTF, which barely separates low sounds on speakers. */
const EXTRA_PAN = 0.5;
/** Output gain at full volume. */
const FULL = 0.75;

/** How a room answers. Outside there's nothing to. */
export type Space = "soft" | "hard" | "tiled" | "hall";
const ECHOES: Record<Space, { make: Parameters<typeof samples.echo>; wet: number }> = {
  soft: { make: [0.45, 2600, 0.022, 10], wet: 0.16 },
  hard: { make: [0.7, 4600, 0.03, 12], wet: 0.2 },
  tiled: { make: [1.25, 7200, 0.026, 18], wet: 0.3 },
  hall: { make: [1, 3800, 0.045, 9], wet: 0.26 },
};
/** How much less of the echo is left a metre further away. */
const WET_FADES = 0.3;

const FLOORS: Floor[] = ["planks", "lino", "tiles", "concrete", "porch", "grass"];
const MATERIALS: Material[] = ["metal", "glass", "paper", "rubber", "cloth", "wood"];
/** Some of a piano's keys, in semitones from middle C. The rest are played by way of these. */
const PIANO_KEYS = ["-22", "-12", "-2", "8", "18"];
const each = <K extends string>(prefix: string, kinds: K[], make: (kind: K) => Float32Array<ArrayBuffer>, volume: (kind: K) => number) =>
  Object.fromEntries(kinds.map((k) => [`${prefix} ${k}`, { make: () => make(k), volume: volume(k) }]));

/**
 * What's played from samples, and how loud. The ranges at which things are noticed go by how loud they are, so when one of
 * these changes, `sound` on the actions that make it may have to as well.
 */
const SOUNDS: Record<string, { make: () => Float32Array<ArrayBuffer>; volume: number }> = {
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
  ...each("piano", PIANO_KEYS, (k) => samples.pianoNote(Number(k)), () => 0.62),
  bolt: { make: samples.bolt, volume: 0.89 },
  sash: { make: samples.sash, volume: 0.8 },
  sashShut: { make: samples.sashShut, volume: 0.41 },
  sashSlam: { make: samples.sashSlam, volume: 2 },
  tap: { make: samples.tap, volume: 0.6 },
  curtain: { make: samples.curtain, volume: 0.56 },
  knock: { make: samples.knock, volume: 0.84 },
  shatter: { make: samples.shatter, volume: 0.8 },
  struck: { make: samples.struck, volume: 0.67 },
  bodyFall: { make: samples.bodyFall, volume: 0.81 },
  wallSwitch: { make: samples.wallSwitch, volume: 0.185 },
  button: { make: samples.button, volume: 0.26 },
  deadSwitch: { make: samples.deadSwitch, volume: 0.09 },
  drip: { make: samples.drip, volume: 0.4 },
  rock: { make: samples.rock, volume: 0.17 },
  servantBell: { make: samples.servantBell, volume: 0.6 },
  bulbDies: { make: samples.bulbDies, volume: 0.42 },
  key: { make: () => samples.key(Math.random() < 0.5), volume: 0.17 },
  ...each("impact", MATERIALS, samples.impact, (m) => ({ metal: 0.83, glass: 0.62, paper: 0.47, rubber: 0.32, cloth: 0.42, wood: 0.49 })[m]),
  ...each("boot", FLOORS, samples.bootStep, (f) => ({ planks: 0.24, lino: 0.25, tiles: 0.38, concrete: 0.25, porch: 0.24, grass: 0.21 })[f]),
  ...each("bare", FLOORS, samples.bareStep, (f) => ({ planks: 0.89, lino: 0.93, tiles: 0.96, concrete: 0.91, porch: 1.05, grass: 1.17 })[f]),
};
/** Semitones. */
const STINGS = [[0, 1, 7, 8, 25, 26], [0, 1, 6, 13, 24, 25], [0, 6, 11, 12, 23, 29], [0, 1, 2, 8, 27, 28]];
/** How many of each are kept. The same one is never played twice running. */
const VARIANTS = 7;
/** With this many already there, no more are made in play. A door takes long enough to drop a frame. */
const ENOUGH = 3;
/** Milliseconds of each frame that may go on making them meanwhile. */
const WARM_FOR = 6;
/** How much higher a child's voice is. */
const SMALL = 3.1;

/** What a recorder picks up. All of them are made at a place, which comes first. */
const TAPED = ["ghostStep", "breath", "mutter", "impact", "shatter", "click", "deadClick", "drawer", "cupboard", "cupboardShut", "telephone", "overhead", "paper", "pipes", "piano", "rattle", "knock", "doorOpen", "doorClose", "doorShut", "slam", "doorCrack", "doorThud", "groan", "rock", "struck", "bodyFall", "whisper", "scratch", "slide", "sashShut", "sashSlam", "tap", "servantBell", "threadBell", "drip", "bolt", "swish", "smallVoice", "sniff", "whimper", "smallStep"] as const satisfies readonly (keyof GameAudio)[];
export type Taped = (typeof TAPED)[number] | "footstep";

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
  /** Told of sounds loud enough to cover others, on the scale of `World.din`, and how long they last. Returns how to end one early. */
  onLoud: (at: Vector3, loudness: number, seconds: number) => void | (() => void) = () => {};
  /** Everything playing at a place, updated every frame as the player moves and doors open. */
  private voices = new Set<Voice>();
  /** What's always there: the hum, the wind and the rain. */
  private bed = this.ctx.createGain();
  /** The same without the music, which never follows the ghost. */
  private outside = this.ctx.createGain();
  private weather!: { rain: GainNode; rainTone: BiquadFilterNode; roof: GainNode; wind: GainNode };
  /** What's underfoot somewhere, and how the room there answers. Null outside. */
  floorAt: (at: Vector3) => Floor = () => "planks";
  spaceAt: (at: Vector3) => Space | null = () => "soft";
  readonly score: Score;
  /** It's still a night that crickets would sing in. */
  insects = true;
  private crickets: GainNode;
  private spaces: Record<Space, ConvolverNode>;
  /** How many of each sound there are, at least. */
  private warmed = 0;
  /** Where everything that's made just now goes, in place of where it is. */
  private speaker: AudioNode | null = null;
  private bank = new Map<string, { buffers: AudioBuffer[]; last: number }>();
  private ear = new Vector3();
  private right = new Vector3(1, 0, 0);
  private noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);

  constructor() {
    // A safety net for several loud sounds at once. Single sounds must stay below it, or near and far sound the same.
    // The output gain offsets its built-in makeup gain.
    const limiter = new DynamicsCompressorNode(this.ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.2 });
    this.output.gain.value = FULL;
    this.master.connect(limiter).connect(this.output).connect(this.ctx.destination);
    this.walkie.connect(this.master);
    this.bed.connect(this.master);
    this.outside.connect(this.bed);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    samples.setRate(this.ctx.sampleRate);
    const space = ({ make }: (typeof ECHOES)[Space]) => {
      const [left, right] = samples.echo(...make);
      const buffer = this.ctx.createBuffer(2, left.length, this.ctx.sampleRate);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      return buffer;
    };
    this.spaces = Object.fromEntries(
      Object.entries(ECHOES).map(([name, kind]) => {
        const node = new ConvolverNode(this.ctx, { buffer: space(kind) });
        node.connect(this.master);
        return [name, node];
      }),
    ) as Record<Space, ConvolverNode>;
    this.startAmbience();
    this.crickets = this.startCrickets();
    this.score = new Score(this.ctx, space({ make: [3.2, 2400, 0.09, 24], wet: 1 }));
    this.score.output.connect(this.bed);
  }

  /** Makes some more of what's going to be played, so that as little as possible is made in play. Call every frame. */
  warm() {
    const until = performance.now() + WARM_FOR;
    // The first of everything, then the second.
    for (; this.warmed < VARIANTS; this.warmed++) {
      for (const [name, { make }] of Object.entries(SOUNDS)) {
        const kept = this.kept(name);
        if (kept.buffers.length > this.warmed) continue;
        this.keep(kept, make());
        if (performance.now() > until) return;
      }
    }
  }

  private kept(name: string) {
    let kept = this.bank.get(name);
    if (!kept) this.bank.set(name, (kept = { buffers: [], last: -1 }));
    return kept;
  }

  private keep({ buffers }: { buffers: AudioBuffer[] }, data: Float32Array<ArrayBuffer>) {
    const buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    buffers.push(buffer);
  }

  /** One of its variants, at a slightly different pitch and strength every time. Returns how long it lasts. */
  private play(name: string, out: AudioNode, { strength = 1, pitch = 1, wait = 0 } = {}) {
    const { make, volume } = SOUNDS[name];
    const kept = this.kept(name);
    if (kept.buffers.length < ENOUGH) {
      this.keep(kept, make());
      kept.last = kept.buffers.length - 1;
    } else {
      const others = kept.buffers.map((_, i) => i).filter((i) => i !== kept.last);
      kept.last = others[Math.floor(Math.random() * others.length)];
    }
    const buffer = kept.buffers[kept.last];
    const rate = pitch * (0.96 + 0.08 * Math.random());
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.ctx, { gain: volume * strength * (0.88 + 0.2 * Math.random()) })).connect(out);
    source.start(this.ctx.currentTime + wait);
    return buffer.duration / rate;
  }

  /** Every door and window has a voice of its own, for as long as the house stands. */
  private voiceOf({ x, z }: Vector3) {
    const mixed = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return 0.87 + 0.27 * (mixed - Math.floor(mixed));
  }

  /** Player setting, 0 to 1. Squared, so that halfway sounds about half as loud. */
  set volume(level: number) {
    this.output.gain.value = FULL * level * level;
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

  /** Tells of everything made at a place, with how to make it again. */
  listen(heard: (name: Taped, at: Vector3, again: () => void) => void) {
    const made = this as unknown as Record<string, (at: Vector3, ...rest: unknown[]) => unknown>;
    for (const name of TAPED) {
      const make = made[name].bind(this);
      made[name] = (at, ...rest) => {
        // What's being played back isn't taken down again.
        if (!this.speaker) {
          const where = at.clone();
          heard(name, where, () => make(where, ...rest));
        }
        return make(at, ...rest);
      };
    }
    const footstep = this.footstep.bind(this);
    this.footstep = (strength) => {
      const boot = `boot ${this.floorAt(this.ear)}`;
      heard("footstep", this.ear.clone(), () => this.speaker && this.play(boot, this.speaker, { strength }));
      footstep(strength);
    };
  }

  /** Makes it again, through a small speaker in the player's hand. */
  playBack(again: () => void, strength: number) {
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1250, Q: 0.55 });
    tone.connect(new GainNode(this.ctx, { gain: 1.5 * strength })).connect(this.master);
    const { onLoud } = this;
    this.speaker = tone;
    this.onLoud = () => {};
    try {
      again();
    } finally {
      this.speaker = null;
      this.onLoud = onLoud;
    }
  }

  /** One thump of a heart, on a tape. `strength` 0..1. A small one is higher. */
  thump(strength: number, pitch = 1) {
    const out = this.speaker ?? this.master;
    this.burst(out, 0.11, 600, 1.5 * strength, 0.01);
    this.drop(out, 180 * pitch, 90 * pitch, 0.12 / pitch, 0.5 * strength);
  }

  /** A tape running. Returns how to stop it. */
  startTape() {
    const { hiss, level } = this.lineStatic();
    level.setTargetAtTime(0.03, this.ctx.currentTime, 0.1);
    return () => {
      level.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      hiss.stop(this.ctx.currentTime + 0.3);
    };
  }

  /** A big button going in, or coming out. */
  tapeKey(at: Vector3) {
    const out = this.at(at);
    this.play("wallSwitch", out, { strength: 1.5, pitch: 0.72 });
    this.play("button", out, { strength: 0.8, pitch: 0.6, wait: 0.03 });
  }

  /** A bell the size of a thumbnail. */
  threadBell(at: Vector3) {
    const out = this.at(at);
    for (let i = 0; i < 3; i++) this.play("servantBell", out, { strength: 0.5 - 0.12 * i, pitch: 1.9 + 0.1 * (i % 2), wait: i * 0.11 });
  }

  /** A shutter, and the print being pushed out. */
  shutter(at: Vector3) {
    const out = this.at(at);
    this.play("button", out, { strength: 1.8, pitch: 1.25 });
    const t = this.ctx.currentTime;
    const motor = new OscillatorNode(this.ctx, { type: "sawtooth", frequency: 92 });
    const level = new GainNode(this.ctx, { gain: 0 });
    level.gain.setTargetAtTime(0.09, t + 0.25, 0.03);
    level.gain.setTargetAtTime(0, t + 1.25, 0.05);
    motor.frequency.setValueAtTime(92, t + 0.25);
    motor.frequency.linearRampToValueAtTime(78, t + 1.3);
    motor.connect(new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 900 })).connect(level).connect(out);
    motor.start(t);
    motor.stop(t + 1.6);
  }

  /** Over 1 is running. */
  footstep(strength: number) {
    const out = new GainNode(this.ctx);
    out.connect(this.master);
    const space = this.spaceAt(this.ear);
    if (space) out.connect(new GainNode(this.ctx, { gain: 1.4 * ECHOES[space].wet })).connect(this.spaces[space]);
    this.play(`boot ${this.floorAt(this.ear)}`, out, { strength, pitch: strength > 1 ? 1.06 : 1 });
  }

  /** Slower and heavier than the player's. */
  ghostStep(at: Vector3) {
    this.play(`bare ${this.floorAt(at)}`, this.at(at));
  }

  /** A child's, hurrying. */
  smallStep(at: Vector3) {
    this.play(`bare ${this.floorAt(at)}`, this.at(at), { strength: 0.55, pitch: 1.32 });
  }

  /** Somebody small saying something, hardly out loud. */
  smallVoice(at: Vector3, duration: number) {
    const level = new GainNode(this.ctx, { gain: 0.34 });
    level.connect(this.at(at, duration + 1));
    this.babble(level, duration, SMALL);
    this.burst(level, duration, 3600, 0.25, 0.2);
  }

  /** Through the nose, and trying not to. */
  sniff(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.26, 3400, 0.5, 0.09);
    if (Math.random() < 0.4) {
      const again = new DelayNode(this.ctx, { delayTime: 0.42, maxDelayTime: 1 });
      again.connect(out);
      this.burst(again, 0.2, 3000, 0.36, 0.07);
    }
  }

  /** Somebody small, crying with their mouth shut. */
  whimper(at: Vector3) {
    const t = this.ctx.currentTime;
    const duration = 0.7 + 0.5 * Math.random();
    const voice = new OscillatorNode(this.ctx, { type: "triangle", frequency: 420 + 60 * Math.random() });
    voice.frequency.linearRampToValueAtTime(330 + 50 * Math.random(), t + duration);
    const shakes = new OscillatorNode(this.ctx, { frequency: 6.5 });
    shakes.connect(new GainNode(this.ctx, { gain: 14 })).connect(voice.frequency);
    const mouth = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 900, Q: 1.2 });
    const out = this.at(at, duration + 1);
    voice.connect(mouth).connect(this.fade(0.3, duration, 0.12)).connect(out);
    voice.start(t);
    shakes.start(t);
    voice.stop(t + duration);
    shakes.stop(t + duration);
    this.burst(out, duration * 0.8, 2600, 0.16, 0.2);
  }

  /** Close by, in or out. */
  breath(at: Vector3, inward: boolean) {
    if (inward) this.burst(this.at(at), 1, 2200, 0.9, 0.6);
    else this.burst(this.at(at), 1.3, 1200, 1.2, 0.3);
  }

  /** The player's own, kept as quiet as they can. `strength` 0..1. */
  ownBreath(strength: number, inward: boolean) {
    if (inward) this.burst(this.master, 0.9, 1900, 0.075 * strength, 0.4);
    else this.burst(this.master, 1.1, 1050, 0.11 * strength, 0.2);
  }

  /** Having to breathe. */
  gasp(strength: number) {
    this.burst(this.master, 0.45, 2600, 0.1 + 0.28 * strength, 0.06);
  }

  /** Somebody talking, in another room or in this one. */
  mutter(at: Vector3, duration: number) {
    const level = new GainNode(this.ctx, { gain: 0.55 });
    level.connect(this.at(at, duration + 1));
    this.babble(level, duration);
  }

  impact(at: Vector3, strength: number, material: Material = "wood") {
    this.play(`impact ${material}`, this.at(at), { strength, pitch: 1.06 - 0.1 * strength });
  }

  shatter(at: Vector3) {
    this.play("shatter", this.at(at));
    this.onLoud(at, 0.8, 0.5);
  }

  /** A switch on a wall. */
  click(at: Vector3) {
    this.play("wallSwitch", this.at(at));
  }

  /** The player's own flashlight. */
  button() {
    this.play("button", this.master);
  }

  /** A switch that does nothing: duller and softer. */
  deadClick(at: Vector3) {
    this.play("deadSwitch", this.at(at));
  }

  drawer(at: Vector3) {
    this.play("drawer", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.4, 0.4);
  }

  cupboard(at: Vector3) {
    this.play("cupboard", this.at(at), { pitch: this.voiceOf(at) });
  }

  cupboardShut(at: Vector3) {
    this.play("cupboardShut", this.at(at), { pitch: this.voiceOf(at) });
  }

  /** One ring, in two. */
  telephone(at: Vector3) {
    const out = this.at(at, 4);
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 2300, Q: 0.7 });
    tone.connect(out);
    for (const from of [0, 0.75]) for (let i = 0; i < 9; i++) this.play("servantBell", tone, { strength: 0.34 + 0.1 * (i % 2), pitch: i % 2 ? 1.42 : 1.5, wait: from + i * 0.05 });
  }

  /** A boot on the boards over the ceiling. */
  overhead(at: Vector3) {
    const through = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 360, Q: 0.8 });
    through.connect(new GainNode(this.ctx, { gain: 2.6 })).connect(this.at(at));
    this.play("boot planks", through, { strength: 1.15, pitch: 0.7 });
    if (Math.random() < 0.3) this.play("rock", through, { strength: 0.8, pitch: 0.8, wait: 0.12 });
  }

  /** A sheet of it, picked up. */
  paper(at: Vector3) {
    const out = this.at(at);
    this.burst(out, 0.16, 4200, 0.16, 0.05);
    this.burst(out, 0.3, 2900, 0.1, 0.12);
  }

  /** A tap, with nothing coming. */
  pipes(at: Vector3) {
    this.play("pipes", this.at(at));
    this.onLoud(at, 0.4, 0.8);
  }

  /** `along` the keys, from -1 to 1. */
  piano(at: Vector3, along: number, strength: number) {
    const key = Math.round(-24 + 24 * (along + 1));
    const near = PIANO_KEYS.reduce((best, k) => (Math.abs(Number(k) - key) < Math.abs(Number(best) - key) ? k : best));
    this.play(`piano ${near}`, this.at(at, 4), { strength, pitch: 2 ** ((key - Number(near)) / 12) });
    this.onLoud(at, 0.8 * strength, 1);
  }

  /** Water running from a tap. Returns how to stop it. */
  startWater(at: Vector3) {
    const { input, voice } = this.voiceAt(at, Infinity);
    const water = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const level = new GainNode(this.ctx, { gain: 0 });
    level.gain.setTargetAtTime(0.2, this.ctx.currentTime + 0.25, 0.2);
    // The rush of it, and its drumming on what it falls in.
    for (const [frequency, Q, gain] of [[2400, 0.6, 0.7], [520, 2.2, 1.1]]) {
      const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency, Q });
      water.connect(tone).connect(new GainNode(this.ctx, { gain })).connect(level);
    }
    const gush = new OscillatorNode(this.ctx, { frequency: 5.3 });
    gush.connect(new GainNode(this.ctx, { gain: 0.03 })).connect(level.gain);
    level.connect(input);
    water.start(0, Math.random());
    gush.start();
    this.play("pipes", input);
    return () => {
      const t = this.ctx.currentTime;
      level.gain.setTargetAtTime(0, t, 0.06);
      water.stop(t + 0.6);
      gush.stop(t + 0.6);
      voice.expires = t + 1;
    };
  }

  /** Looping static at a fixed spot, silent until switched on. */
  createRadio(at: Vector3) {
    const { input: out, voice: heard } = this.voiceAt(at, Infinity);
    let on = false;
    let talksUntil = 0;
    let endTalk: void | (() => void);
    heard.silent = () => !on && this.ctx.currentTime > talksUntil;
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    const volume = this.ctx.createGain();
    volume.gain.value = 0;
    // Whatever comes out of it stops when it's switched off.
    const speaker = this.ctx.createGain();
    hiss.connect(filter).connect(volume).connect(speaker).connect(out);
    hiss.start();

    return {
      setOn: (now: boolean) => {
        if (!on && now) this.place(heard, 0);
        if (on && !now) talksUntil = Math.max(talksUntil, this.ctx.currentTime + 0.3); // as it fades
        if (!now) endTalk?.();
        on = now;
        volume.gain.setTargetAtTime(on ? 0.225 : 0, this.ctx.currentTime, 0.03);
        speaker.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.03);
      },
      /** Returns how long it lasts. */
      voice: () => {
        const duration = 1.5 + Math.random() * 1.5;
        talksUntil = this.ctx.currentTime + duration + 0.2;
        this.babble(speaker, duration);
        endTalk = this.onLoud(at, 1, duration);
        return duration;
      },
    };
  }

  /** Walkie-talkie key click. */
  squelch(volume = 1) {
    this.play("key", this.walkie, { strength: volume });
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
  private babble(out: AudioNode, duration: number, pitch = 1) {
    const t = this.ctx.currentTime;
    const buzz = this.ctx.createOscillator();
    buzz.type = "sawtooth";
    const vowel = this.ctx.createBiquadFilter();
    vowel.type = "bandpass";
    vowel.Q.value = 5;
    const level = this.ctx.createGain();
    level.gain.setValueAtTime(0, t);
    for (let s = 0; s < duration - 0.15; s += 0.12 + Math.random() * 0.15) {
      buzz.frequency.setValueAtTime((75 + Math.random() * 35) * pitch, t + s);
      vowel.frequency.setTargetAtTime((350 + Math.random() * 1400) * Math.sqrt(pitch), t + s, 0.03);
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

  /** Something trying a handle that's held. */
  rattle(at: Vector3) {
    this.play("doorRattle", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.6, 0.4);
  }

  knock(at: Vector3) {
    this.play("knock", this.at(at), { strength: 0.8 + 0.4 * Math.random() });
  }

  doorOpen(at: Vector3) {
    this.play("doorOpen", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.7, 1.1);
  }

  doorClose(at: Vector3) {
    this.play("doorClose", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.7, 1.1);
  }

  /** It meets its frame. */
  doorShut(at: Vector3) {
    this.play("doorShut", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.6, 0.2);
  }

  slam(at: Vector3) {
    this.play("doorSlam", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 1.2, 0.4);
  }

  doorCrack(at: Vector3) {
    this.play("doorCrack", this.at(at), { pitch: this.voiceOf(at) });
  }

  /** It hits its stop, or its frame and comes back. `strength` 0..1. */
  doorThud(at: Vector3, strength: number) {
    this.play("doorThud", this.at(at), { strength: 0.25 + 0.75 * strength, pitch: this.voiceOf(at) });
    this.onLoud(at, 0.6 * strength, 0.2);
  }

  /** A hinge turning very slowly. */
  groan(at: Vector3) {
    this.play("doorGroan", this.at(at), { pitch: this.voiceOf(at) });
  }

  /** Wood or rope taking a weight, and giving it back. `strength` 0..1. */
  rock(at: Vector3, strength: number) {
    this.play("rock", this.at(at), { strength: 0.04 + 0.96 * strength });
  }

  /** A blow, and somebody going down. */
  struck(at: Vector3) {
    this.play("struck", this.at(at));
  }

  bodyFall(at: Vector3) {
    this.play("bodyFall", this.at(at));
    this.onLoud(at, 0.6, 0.6);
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
    let from = t;
    const nails = this.ctx.createBufferSource();
    nails.buffer = this.noise;
    nails.loop = true;
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 2600, Q: 3 });
    const level = new GainNode(this.ctx, { gain: 0 });
    for (let i = 0; i < strokes; i++) {
      const length = 0.22 + 0.45 * Math.random();
      const [high, low] = [2700 + 1100 * Math.random(), 1400 + 600 * Math.random()];
      const isUp = Math.random() < 0.25;
      tone.frequency.setValueAtTime(isUp ? low : high, from);
      tone.frequency.linearRampToValueAtTime(isUp ? high : low, from + length);
      // Catches on the way.
      for (let s = 0; s < length; s += 0.03 + 0.04 * Math.random()) level.gain.setTargetAtTime(0.2 + Math.random() * 0.75, from + s, 0.01);
      level.gain.setTargetAtTime(0, from + length, 0.03);
      from += length + 0.12 + 0.5 * Math.random() ** 2;
    }
    nails.connect(tone).connect(level).connect(input);
    nails.start(t, Math.random());
    nails.stop(from + 0.2);
    return from - t;
  }

  /** A window sliding in its frame. */
  slide(at: Vector3) {
    this.play("sash", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 1.8, 0.9);
  }

  sashShut(at: Vector3) {
    this.play("sashShut", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.6, 0.2);
  }

  sashSlam(at: Vector3) {
    this.play("sashSlam", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 1.2, 0.4);
  }

  /** A knuckle on glass. */
  tap(at: Vector3) {
    this.play("tap", this.at(at), { strength: 0.8 + 0.4 * Math.random() });
  }

  /** A drop landing in water. */
  servantBell(at: Vector3) {
    this.play("servantBell", this.at(at), { strength: 0.8 + 0.2 * Math.random() });
  }

  drip(at: Vector3) {
    this.play("drip", this.at(at), { strength: 0.7 + 0.5 * Math.random() });
  }

  /** A bolt shot home. */
  bolt(at: Vector3) {
    this.play("bolt", this.at(at));
    this.onLoud(at, 0.6, 0.2);
  }

  /** A lamp with too much going through it, and then not enough of it left. */
  surge(at: Vector3, seconds: number) {
    const t = this.ctx.currentTime;
    const out = this.at(at, seconds + 1);
    const hum = 110 + 20 * Math.random();
    const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency: hum });
    osc.frequency.linearRampToValueAtTime(hum * 1.06, t + seconds);
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 900, Q: 1.5 });
    filter.frequency.linearRampToValueAtTime(2600, t + seconds);
    // It isn't steady.
    const fault = new GainNode(this.ctx);
    for (let s = 0; s < seconds; s += 0.03 + 0.06 * Math.random()) fault.gain.setTargetAtTime(Math.random() < 0.2 ? 0.25 : 0.8 + 0.4 * Math.random(), t + s, 0.008);
    osc.connect(filter).connect(fault).connect(this.fade(0.6, seconds, seconds * 0.9)).connect(out);
    osc.start(t);
    osc.stop(t + seconds);
    this.play("bulbDies", out, { wait: seconds });
  }

  /** Cloth dragged along a rail. */
  swish(at: Vector3) {
    this.play("curtain", this.at(at));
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

  /** A car starting, and idling there. It can be followed as it drives off. */
  startEngine(at: Vector3) {
    const t = this.ctx.currentTime;
    const { input, voice } = this.voiceAt(at, Infinity);
    const low = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 170, Q: 1.1 });
    const level = new GainNode(this.ctx, { gain: 0 });
    // The starter, and then it catches.
    const cranks = 0.9;
    for (let s = 0; s < cranks; s += 0.11) {
      level.gain.setTargetAtTime(0.22, t + s, 0.012);
      level.gain.setTargetAtTime(0.07, t + s + 0.06, 0.012);
    }
    level.gain.setTargetAtTime(0.75, t + cranks, 0.05);
    level.gain.setTargetAtTime(0.34, t + cranks + 0.35, 0.3);
    const parts = [1, 1.5, 2.02].map((ratio) => {
      const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency: 26 * ratio });
      osc.frequency.setTargetAtTime(46 * ratio, t + cranks, 0.05);
      osc.frequency.setTargetAtTime(29 * ratio, t + cranks + 0.35, 0.25);
      osc.connect(low);
      osc.start(t);
      return { osc, ratio };
    });
    low.connect(level).connect(input);
    return {
      /** `rev` 0..1. */
      follow: (to: Vector3, rev: number) => {
        voice.at.copyFrom(to);
        for (const { osc, ratio } of parts) osc.frequency.setTargetAtTime((29 + 34 * rev) * ratio, this.ctx.currentTime, 0.2);
        low.frequency.setTargetAtTime(170 + 260 * rev, this.ctx.currentTime, 0.2);
      },
      stop: () => {
        const now = this.ctx.currentTime;
        level.gain.cancelScheduledValues(now);
        level.gain.setTargetAtTime(0, now, 0.3);
        for (const { osc } of parts) osc.stop(now + 2);
        voice.expires = now + 2;
      },
    };
  }

  /** Never the same chord, and it goes up as often as down. */
  sting(volume = 1) {
    const t = this.ctx.currentTime;
    const out = this.fade(0.3 * volume, 2.2, 0.02);
    out.connect(this.master);
    out.connect(new GainNode(this.ctx, { gain: 0.5 })).connect(this.spaces.hall);
    const base = 208 + 50 * Math.random();
    const cluster = STINGS[Math.floor(Math.random() * STINGS.length)];
    const glide = Math.random() < 0.5 ? 0.93 : 1.05;
    for (const semitones of cluster) {
      const frequency = base * 2 ** (semitones / 12);
      const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency, detune: 24 * (Math.random() - 0.5) });
      osc.frequency.linearRampToValueAtTime(frequency * glide, t + 2.2);
      osc.connect(new GainNode(this.ctx, { gain: 0.2 })).connect(out);
      osc.start(t);
      osc.stop(t + 2.2);
    }
    // Dragged across the strings.
    const scrape = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1800 + 1500 * Math.random(), Q: 2.5 });
    tone.frequency.linearRampToValueAtTime(700, t + 0.7);
    scrape.connect(tone).connect(this.fade(0.35 * volume, 0.8, 0.01)).connect(this.master);
    scrape.start(t, Math.random());
    scrape.stop(t + 0.8);
    this.drop(this.master, 95 + 30 * Math.random(), 28, 1.2, 0.8 * volume);
  }

  /** How hard it's raining and blowing, 0..1, and how much of that gets in to where the player is. Only a little louder than a clear night: it goes on for the whole visit. */
  setWeather(rain: number, wind: number, exposure: number) {
    const t = this.ctx.currentTime;
    this.weather.rain.gain.setTargetAtTime(0.034 * rain * (0.35 + 0.65 * exposure), t, 0.3);
    this.weather.rainTone.frequency.setTargetAtTime(500 + 5500 * exposure, t, 0.3);
    // Drops on the roof, which are only made out from under it.
    this.weather.roof.gain.setTargetAtTime(exposure < 1 ? 0.03 * rain : 0, t, 0.3);
    const night = exposure === 1 ? 1 : 0.2 * exposure;
    this.crickets.gain.setTargetAtTime(this.insects ? 0.14 * night * Math.max(0, 1 - 2.5 * rain) * (1 - 0.6 * wind) : 0, t, 1.2);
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
    source.connect(tone).connect(level).connect(this.outside);
    source.start(0, Math.random());
    return { tone, level };
  }

  private startAmbience() {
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
    wind.connect(filter).connect(g).connect(this.outside);
    wind.start();
    drift.start();
  }

  private startCrickets() {
    const data = samples.crickets();
    const buffer = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
    const level = new GainNode(this.ctx, { gain: 0 });
    source.connect(level).connect(this.outside);
    source.start();
    return level;
  }

  /** Everything that's always there stops, and comes back little by little. */
  hush(seconds: number) {
    const t = this.ctx.currentTime;
    this.bed.gain.cancelScheduledValues(t);
    this.bed.gain.setTargetAtTime(0, t, 0.12);
    this.bed.gain.setTargetAtTime(1, t + seconds, 2);
  }

  /** Only what's outside, for as long as it's kept up, and not all the way. */
  hold(quiet: boolean) {
    const t = this.ctx.currentTime;
    this.outside.gain.cancelScheduledValues(t);
    this.outside.gain.setTargetAtTime(quiet ? 0.06 : 1, t, quiet ? 1.2 : 3);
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

  private voiceAt(p: Vector3, lifetime: number): { input: AudioNode; voice: Voice } {
    if (this.speaker) return { input: this.speaker, voice: { at: p.clone(), expires: 0, apply: () => {}, end: () => {} } };
    const filter = this.ctx.createBiquadFilter();
    const volume = this.ctx.createGain();
    const panner = new PannerNode(this.ctx, { panningModel: "HRTF", refDistance: 1, rolloffFactor: 0.8 });
    const stereo = this.ctx.createStereoPanner();
    filter.connect(volume).connect(panner).connect(stereo).connect(this.master);
    const space = this.spaceAt(p);
    const wet = new GainNode(this.ctx, { gain: 0 });
    if (space) volume.connect(wet).connect(this.spaces[space]);

    const set = (param: AudioParam, value: number, smoothing: number) => {
      // Moves play out over several frames, since jumps would click.
      if (smoothing > 0) param.setTargetAtTime(value, this.ctx.currentTime, smoothing);
      else param.value = value;
    };
    const voice: Voice = {
      at: p.clone(),
      expires: this.ctx.currentTime + lifetime,
      apply: ({ from, loss, distance }, pan, smoothing) => {
        if (space) set(wet.gain, ECHOES[space].wet / (1 + WET_FADES * Math.max(0, distance - 1)), smoothing);
        set(filter.frequency, 300 + 19700 * Math.exp(-4 * loss), smoothing);
        set(volume.gain, Math.exp(-0.45 * loss), smoothing);
        set(panner.positionX, from.x, smoothing);
        set(panner.positionY, from.y, smoothing);
        set(panner.positionZ, -from.z, smoothing);
        set(stereo.pan, pan, smoothing);
      },
      end: () => {
        stereo.disconnect();
        wet.disconnect();
      },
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
