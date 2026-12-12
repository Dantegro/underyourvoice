import { Vector3, type Camera } from "./babylon";
import type { SoundPath } from "./acoustics";
import * as samples from "./samples";
import type { Floor, Material } from "./samples";
import { aim, Score } from "./score";
import type { MadeSound, SoundOrder } from "./soundMaker";
import type { Carried, Gait, Who } from "./person";
import type { Desk } from "./relief";
import { ALIVE, THROATS } from "./throats";
import { PIANO_KEYS, SOUNDS } from "./sounds";
import { slipsFor, speak, SPOKEN_RATE, takes, utter, type Slips, type Throat, type Utterance } from "./speech";

/**
 * Seconds a sound at a place is tracked for at least. What's played there says how much longer it lasts (`follow`), so
 * anything made there some other way has to give its own.
 */
const SHORT_SOUND = 0.5;
/** Seconds between working out again how a sound gets to the player, which is slow. Its direction follows every frame. */
const RETRACE = 0.05;
/** Extra left/right difference on top of HRTF, which barely separates low sounds on speakers. */
const EXTRA_PAN = 0.5;
/** How far each foot is to its own side. */
const FOOT_PAN = 0.09;
/** How loud the player's own steps are, in the house and out of it. */
const STEPS_INSIDE = 0.95;
const STEPS_OUTSIDE = 0.73;
/** How fast walls take the top off a sound, and how fast the air does, a metre, past the first two. */
const DULLS = 3.5;
const AIR = 0.04;
/** How much of a sound from elsewhere the room they're in answers to. */
const ANSWERS = 0.5;
/** What the limiter adds to everything that goes through it. What doesn't is made up by as much. */
const MADE_UP = 1.217;
/** Seconds a sound is followed for after it's over. */
const LINGERS = 0.3;
/** A heartbeat driven into overtones (`beat`): nearly square, so its third and fifth are strong. */
const THUMPED = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(4 * (i / 512 - 1)) / Math.tanh(4));
/**
 * How much of them. Worked out with a laptop's speakers taken as a steep cut under 200 Hz: at this, the first beat comes 6 dB
 * further out of them and the second 15, and on headphones the peak is where it was, the overtones about as loud to the ear
 * as the beat they come from (which is that much less sensitive down there).
 */
const OVERTONES = 0.5;
/** A small speaker pushed hard: as it was below, flattening above. */
const DRIVEN = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(2 * (i / 512 - 1)) / 2);
/** About 3.5 dB over what matched the plain filter it had before: through it, everything on the radio sat under the house. */
const WALKIE_LEVEL = 0.7;
/** After the receiver's gain control, so that what it doesn't hold down (beeps, clicks, static between words) comes up. */
/** The radio up in the hand, and at the belt: further round, muffled by the body, and quieter. */
const HELD = { pan: 0.18, top: 9000, level: 1, chest: 0 };
/** Down at the belt or on the chest: the body takes the top off and makes it boxy, and it's about 4.5 dB quieter. */
const WORN = { pan: 0.35, top: 1600, level: 0.6, chest: 4 };
/** Seconds to get most of the way, about as long as raising or lowering it takes. */
const RAISES = 0.22;
/** How much of the room the radio is heard in, against a footstep's share. */
const RADIO_ECHO = 1.1;
const AGC_MAKEUP = 0.43;
/** A transmitter's limiter: as it was up to the loudest of a voice, held there beyond. */
const LIMITED = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.8 * (i / 512 - 1)) / 1.8);
/** Dispatch, a little over the 0.8 of the tapes and the ghost on the line: at 0.6 they hardly cleared the house at night. */
const DISPATCH_VOLUME = 2.08;
/** The ghost as dispatch, which goes through no limiter: at `DISPATCH_VOLUME` it was far louder than dispatch, and clipped. */
const IMPOSTOR_VOLUME = 0.8;
/**
 * A tape's voice, and how much of the static an open line has while one plays (2026-12-10). Measured at the output
 * (`scripts/levels.mjs`), the voice at 0.8 was under 1 dB over its static, where dispatch is 11 dB over theirs, and 3 dB
 * under dispatch: what's wrong with a copy is in the voice, and it couldn't be made out. Now level with dispatch and about
 * 7 dB over the static, which is still a worse line than theirs. A heart on the tape clears it by as much.
 */
const TAPE_VOLUME = 1.5;
const OPEN_LINE = 0.45;
/** Lower than this, something knocked is on the floor, or near enough, and the floor is heard too. */
const LANDS_BELOW = 0.25;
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
/** What of a sound outside the room they're in indoors answers, as if it were the echo of a room. */
const COMES_IN = 0.2;
/** How much less of the echo is left a metre further away. */
const WET_FADES = 0.3;

/**
 * The ghost in the player's voice: close, with some of their unevenness, but never all of it, and something always
 * wrong (`slipsFor`). `tell` 0..1 is how much: mostly slight, now and then plain.
 */
function mimicked(officer: Throat, tell = Math.min(1, rand01(0.15, 0.55) + (Math.random() < 0.25 ? rand01(0.25, 0.5) : 0))): Throat {
  return { ...officer, uneven: rand01(0.12, 0.3), rough: 0.24, fillers: 0.05, slips: slipsFor(tell) };
}
const rand01 = (min: number, max: number) => min + Math.random() * (max - min);
/**
 * Heard, if they're heard at all, as words. None of them says anything about whose house it was. Fifty, so that the few of a
 * visit are hardly ever the last visit's few.
 */
const WHISPERED = ["come here", "don't turn around", "I can hear your heart", "stay with me", "over here", "behind you", "you came back", "don't leave", "say it again", "let me in", "I know you're there", "put out the light", "who is that with you", "not yet", "I'm right here", "listen", "you said you would stay", "it isn't locked", "that isn't your voice", "so warm",
  "closer", "don't look at it", "I saw you come in", "you can't stay", "turn it off", "you've been here before", "I waited for you", "it's so cold", "why did you come", "hold still", "nobody came", "you left the door open", "can you hear me", "don't go up there", "somebody's coming", "it's late", "you know me", "breathe", "not that way", "I'm still here", "keep walking", "you forgot something", "wake up", "I followed you", "we're alone now", "shh", "where are you going", "look at me", "you heard that", "are you alone"];
const MUMBLED = ["and in the early hours, rain, and after that nothing at all", "if you are listening, stay where you are and do not answer", "she was last seen going in, and she was last seen coming out", "and now the names again, and now the names again", "this is a message for the officer, this is a message", "it is the same time as it was"];
/** How a place to hide shuts out the rest: what gets in, in hertz, and how much of it. */
/** And an ear pressed to something, listening through a stethoscope. */
const COVERS = { wardrobe: [1250, 0.72], bed: [3400, 0.86], coats: [4800, 0.92], ear: [320, 0.3] } as const;
export type Shut = keyof typeof COVERS;
/**
 * What something they're in, or have an ear pressed to, lets by of the rest: how much, and how much of its top is taken off, on
 * the scale of a sound path's `dull`. What's noted goes by it as what's heard does (`World.canHear`).
 */
export function shutOutBy(kind: Shut | null) {
  if (!kind) return { share: 1, dull: 0 };
  const [frequency, share] = COVERS[kind];
  return { share, dull: Math.log(19700 / Math.max(1, frequency - 300)) / DULLS };
}
/** Semitones. */
const STINGS = [[0, 1, 7, 8, 25, 26], [0, 1, 6, 13, 24, 25], [0, 6, 11, 12, 23, 29], [0, 1, 2, 8, 27, 28]];
/** How many of each are kept. The same one is never played twice running. */
const VARIANTS = 7;
/** How many are made as they're wanted where there are no workers. A door takes long enough to drop a frame. */
const ENOUGH = 3;
/** What a looped take (rain, a tap) is made at: everything in them is under half of it. */
const TAKES_RATE = 24000;
/** Every so many times a sound is played, one of its versions is made again (`renew`). */
const RENEWS = 4;
/** A sound's versions, which was played last, how often it's been played, and which to make again next. */
interface Kept {
  buffers: AudioBuffer[];
  last: number;
  plays: number;
  oldest: number;
  isRenewing: boolean;
}

/** What a recorder picks up. All of them are made at a place, which comes first. */
/**
 * How its steps go, by who it was (`person.ts`): how hard against its usual and how much that varies, how high, and how much
 * of a scuff comes after. Shuffling, a foot drags; heavy, every step lands; light, they're quick and small; even, all alike.
 */
const GAITS: Record<Gait, { base: number; spread: number; pitch: number; drag: number }> = {
  // All about as loud on the whole as the one step it had before (0.79 of full), so it's heard about as often.
  shuffle: { base: 0.48, spread: 0.3, pitch: 0.9, drag: 0.3 },
  heavy: { base: 0.62, spread: 0.4, pitch: 0.82, drag: 0 },
  light: { base: 0.48, spread: 0.35, pitch: 1.12, drag: 0 },
  even: { base: 0.74, spread: 0.08, pitch: 0.96, drag: 0 },
};

/** Floors whose boards give (`boardAt`), what share of them, and how wide a board's stretch of floor is, in metres. */
const GIVES: Partial<Record<Floor, number>> = { planks: 1 / 6, porch: 1 / 4 };
const BOARD = 0.55;

/** How many of its steps the keys it carries are heard on. */
const KEYS_JINGLE = 0.55;

const TAPED = ["ghostStep", "cough", "hum", "relived", "overheard", "fuse", "searcherStep", "breath", "mutter", "impact", "shatter", "click", "deadClick", "drawer", "cupboard", "cupboardShut", "telephone", "overhead", "paper", "pipes", "piano", "rattle", "knock", "doorOpen", "doorClose", "doorShut", "slam", "doorCrack", "doorThud", "groan", "rock", "timber", "paneRattle", "struck", "bodyFall", "whisper", "scratch", "slide", "sashShut", "sashSlam", "tap", "servantBell", "horn", "hookKeys", "shutter", "tick", "surge", "drip", "bolt", "swish", "rustle", "flush", "sigh", "rehearsal", "smallVoice", "sniff", "whimper", "smallStep", "houseBeat", "scurry", "startWater", "startDraft", "startDrone", "carPass", "iceDrop", "radioHiss", "radioTalk", "phoneVoice", "strangerVoice"] as const satisfies readonly (keyof GameAudio)[];
export type Taped = (typeof TAPED)[number] | "footstep";
/** Seconds between one jolt and the last, or a sting: about two a visit's worth of builds. */
const JOLT_APART = 100;
/**
 * What only the one it's happening to hears: the sting, their own heart and breath, the house going quiet on them. While the
 * ghost is after another officer, these go to them (`elsewhere`), and the host hears none of it. Not `hold`: it's let go of
 * later, maybe while it's after someone else, and the release would go to the wrong officer.
 */
const PERSONAL = ["sting", "jolt", "heartbeat", "hush", "goStill", "gasp", "strain", "ownBreath"] as const satisfies readonly (keyof GameAudio)[];
/**
 * The quiet before it looks for them (`goStill`): how quickly the crickets stop (a time constant: gone in a tenth of a second, as
 * real ones do), how far the wind drops, and seconds after the rest is let back that the crickets come back, last.
 */
const CRICKETS_STOP = 0.03;
const WIND_DROPS = 0.3;
const CRICKETS_LATE = 6;
/** A sound a guest's own game doesn't make: stopped and cut off already, and over at once. */
const UNMADE = Object.assign(() => {}, { seconds: 0, cut: () => {} });
/** What a guest hears of the host's game (`share`): sounds at places, and the radio, which everyone hears. */
const SHARED = [
  ...TAPED.filter((name) => !["startWater", "startDraft", "startDrone", "radioHiss"].includes(name)),
  // A watch on it ticks twice a second: too faint for a recorder, and taped it would fill the tape and leave out the rest.
  ...(["watchTick", "chatter", "chatterReply", "officerVoice", "dispatchVoice", "dispatchNoise", "dispatchLife", "squelch", "carrierDrop", "keyDown", "keyUp", "lineVoice", "lineStep", "lineBreath", "tapeBeat", "tapeVoice", "callerVoice", "besideVoice"] as const),
] satisfies readonly (keyof GameAudio)[];
/** Seconds of something that goes on till it's stopped (water, a draft, the radio's static) that a tape plays back. */
const REPLAYED = 3;

/** How much duller and quieter a sound straight behind is than one in front. */
const BEHIND_DULLS = 0.45;
const LOCAL_AHEAD = new Vector3(0, 0, 1);
const BEHIND_QUIETER = 0.2;

/** Something said over the radio: how long it lasts, and how to cut it off. */
export interface Spoken {
  seconds: number;
  cut: () => void;
}

interface Voice {
  at: Vector3;
  expires: number;
  /** How it got to the player when last worked out, and when that was. */
  path?: SoundPath;
  tracedAt?: number;
  /** How many things said there are still being made. It's kept for them, however late they come. */
  waiting?: number;
  /** `behind` is 0 in front or to the side, up to 1 straight behind. */
  apply(path: SoundPath, pan: number, smoothing: number, behind: number): void;
  end(): void;
}

// All sounds are synthesized, so there are no audio files to load.
// Web Audio is right-handed and Babylon left-handed: z is negated at this boundary.
export class GameAudio {
  readonly ctx = new AudioContext();
  readonly master = this.ctx.createGain();
  readonly output = this.ctx.createGain();
  /** Small-speaker tone for the walkie-talkie, which the player carries, so it has no direction. */
  private walkie!: BiquadFilterNode;
  private walkieLevel!: GainNode;
  /** Where the walkie-talkie is: in the hand in front of them, or down at the belt, and the room it fills (`holdWalkie`). */
  private walkieOut: { pan: StereoPannerNode; body: BiquadFilterNode; chest: BiquadFilterNode; level: GainNode; wet: GainNode; echo: Space | null; held: boolean } | null = null;
  /** How a sound made at a point reaches the player. */
  /** From `at` to whoever's the player just now, or to `ear`: what's heard here is traced to this machine's own listener. */
  tracePath: (at: Vector3, ear?: Vector3) => SoundPath = (at) => ({ from: at, distance: 1, loss: 0, dull: 0 });
  /** Told of sounds loud enough to cover others, on the scale of `World.din`, and how long they last. Returns how to end one early. */
  onLoud: (at: Vector3, loudness: number, seconds: number) => void | (() => void) = () => {};
  /** Everything playing at a place, updated every frame as the player moves and doors open. */
  private voices = new Set<Voice>();
  /** What's always there: the hum, the wind and the rain. */
  private bed = this.ctx.createGain();
  /** When the last `hush` lets it come back, on the audio clock. */
  private hushedUntil = 0;
  /** The same without the music, which never follows the ghost. */
  private outside = this.ctx.createGain();
  /** Thunder, stilled with what's outside but too loud to go around the limiter. */
  private storm = this.ctx.createGain();
  /** And with everything that's always there, as `bed` is. */
  private stormHushed = this.ctx.createGain();
  /** Everything that isn't the player's own goes by way of whatever they're hiding in. */
  private cover = this.buildCover();
  /** And what's always there, which is never turned down to make room for something loud, as the limiter would. */
  private bedCover = this.buildCover();
  /** Where each sound goes in, and what follows it. */
  private following = new WeakMap<AudioNode, Voice>();
  private left = false;
  private lastWhispered = -1;
  /** What hasn't been whispered yet, since they were all last said. */
  private unwhispered: number[] = [];
  private weather!: { rain: GainNode; rainTone: BiquadFilterNode; roof: GainNode; glass: GainNode; wind: GainNode; howl: GainNode };
  /** What's underfoot somewhere, and how the room there answers. Null outside. */
  floorAt: (at: Vector3) => Floor = () => "planks";
  spaceAt: (at: Vector3) => Space | null = () => "soft";
  readonly score: Score;
  /** It's still a night that crickets would sing in. */
  insects = true;
  /** Testing: the ghost showing itself makes no sound of its own. */
  stings = true;
  /** When the last sting or jolt was, and which jolt, so neither comes twice running. */
  private stungAt = -Infinity;
  private lastJolt = -1;
  private crickets: GainNode;
  /**
   * The crickets and the wind on their own, for the quiet before it looks (`goStill`): the crickets stop all at once, as they do
   * when something's near, and the wind drops before the rest goes. Coming back, the crickets are last (`hold`).
   */
  private cricketsGate = this.ctx.createGain();
  private windGate = this.ctx.createGain();
  /** What's outside is held down just now (`thin`), so the crickets can be let back last. */
  private isThinned = false;
  /** Kept out when the rest came back (`hold` with `crickets` false), to be let back when it's let go of again. */
  private cricketsWithheld = false;
  private spaces: Record<Space, ConvolverNode>;
  /** Makes sounds on a thread of its own. Null where that can't be had, and they're made here. */
  private maker: Worker | null = null;
  private lastOrder = 0;
  /** What it's been asked for, and how to do without it. */
  private orders = new Map<number, { then: (data: Float32Array<ArrayBuffer>) => void; here: () => Float32Array<ArrayBuffer> }>();
  private isWarming = false;
  /** Where everything that's made just now goes, in place of where it is. */
  private speaker: AudioNode | null = null;
  /** What's being made now is only their nerves (`unrecorded`), and no tape takes it down. */
  private isUnrecorded = false;
  /** Two takes of a tap running, of lengths that never line up. */
  private streams: AudioBuffer[];
  private bank = new Map<string, Kept>();
  private ear = new Vector3();
  /** How the room they're in answers, as of the last `updateListener`. */
  private earSpace: Space | null = null;
  private right = new Vector3(1, 0, 0);
  private ahead = new Vector3(0, 0, 1);
  private toSound = new Vector3();
  /** Toward a value, and only told again when it's another. */
  private ease = (param: AudioParam, value: number, smoothing: number) => aim(this.ctx, param, value, smoothing);
  // Nine seconds: two went round audibly under the radio's static, the room's air and the thunder's roll.
  private noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 9, this.ctx.sampleRate);
  /** Two sides of it, too long to be heard going round. */
  private wide = this.ctx.createBuffer(2, this.ctx.sampleRate * 11, this.ctx.sampleRate);

  constructor() {
    // Held until something's pressed (`resume`). Left to wait for that by itself, every sound started meanwhile asks the browser
    // again, and is refused with a warning.
    if (this.ctx.state === "suspended") void this.ctx.suspend();
    // A safety net for several loud sounds at once. Single sounds must stay below it, or near and far sound the same.
    // The output gain offsets its built-in makeup gain.
    const limiter = new DynamicsCompressorNode(this.ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.12 });
    this.output.gain.value = FULL;
    this.master.connect(limiter).connect(this.output).connect(this.ctx.destination);
    this.openWalkie();
    this.cover.out.connect(this.master);
    this.bedCover.out.connect(new GainNode(this.ctx, { gain: MADE_UP })).connect(this.output);
    this.bed.connect(this.bedCover.tone);
    this.outside.connect(this.bed);
    this.storm.connect(this.stormHushed).connect(this.cover.tone);
    // From a generator of its own, not the visit's stream: a few hundred thousand draws there moved everything after them.
    let x = 0x9e3779b9;
    const noise = () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 2147483648 - 1;
    };
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = noise();
    for (const side of [0, 1]) {
      const wide = this.wide.getChannelData(side);
      for (let i = 0; i < wide.length; i++) wide[i] = noise();
    }
    samples.setRate(this.ctx.sampleRate);
    this.hire();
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
        node.connect(this.cover.tone);
        return [name, node];
      }),
    ) as Record<Space, ConvolverNode>;
    this.startAmbience();
    this.crickets = this.startCrickets();
    samples.setRate(TAKES_RATE);
    this.streams = [4.1, 5.3].map((seconds) => this.bufferOf([samples.stream(seconds)], TAKES_RATE));
    samples.setRate(this.ctx.sampleRate);
    this.score = new Score(this.ctx, space({ make: [3.2, 2400, 0.09, 24], wet: 1 }));
    this.score.output.connect(this.bed);
    // Around the hush, so the reading's music can be let go of in the quiet after it.
    this.score.apart.connect(this.bedCover.tone);
  }

  private openWalkie() {
    // A narrow FM channel through a small speaker: nothing under 300 Hz or much over 3 kHz, a cone that honks a little,
    // and driven hard enough to flatten the loudest of it.
    this.walkie = new BiquadFilterNode(this.ctx, { type: "highpass", frequency: 320, Q: 0.7 });
    const top = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 3100, Q: 0.8 });
    const steeper = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 3600, Q: 0.6 });
    const cone = new BiquadFilterNode(this.ctx, { type: "peaking", frequency: 1800, Q: 1.1, gain: 4 });
    // The receiver's own gain control, shared by everything that comes in: a voice pulls the static down under it, and
    // between words it swells back. That's what makes the two one sound and not a voice with static laid over it.
    // Gentle and not too quick, or it pulls down the soft syllables after a loud one and the ends of words go.
    const agc = new DynamicsCompressorNode(this.ctx, { threshold: -27, knee: 10, ratio: 2.2, attack: 0.012, release: 0.3 });
    const makeUp = new GainNode(this.ctx, { gain: AGC_MAKEUP });
    const driven = new WaveShaperNode(this.ctx, { curve: DRIVEN, oversample: "2x" });
    this.walkieLevel = new GainNode(this.ctx, { gain: WALKIE_LEVEL });
    this.walkie.connect(top).connect(steeper).connect(cone).connect(agc).connect(makeUp).connect(driven).connect(this.walkieLevel).connect(this.radioHand().pan);
  }

  /**
   * A small speaker in the hand, not a voice in the head: a little to the right, and heard in the room they're in as well as
   * straight from it. Made once; what comes out of the radio is joined to it each time it's opened.
   */
  private radioHand() {
    if (this.walkieOut) return this.walkieOut;
    const pan = new StereoPannerNode(this.ctx, { pan: HELD.pan });
    const body = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: HELD.top, Q: 0.7 });
    const chest = new BiquadFilterNode(this.ctx, { type: "peaking", frequency: 480, Q: 0.9, gain: HELD.chest });
    const level = new GainNode(this.ctx, { gain: HELD.level });
    const wet = new GainNode(this.ctx, { gain: 0 });
    pan.connect(body).connect(chest).connect(level).connect(this.master);
    chest.connect(wet);
    this.walkieOut = { pan, body, chest, level, wet, echo: null, held: true };
    return this.walkieOut;
  }

  /** Each frame: whether it's up in their hand, and which room answers it. Only changes are set. */
  holdWalkie(held: boolean) {
    const out = this.radioHand();
    const t = this.ctx.currentTime;
    if (held !== out.held) {
      out.held = held;
      const at = held ? HELD : WORN;
      out.pan.pan.setTargetAtTime(at.pan, t, RAISES);
      out.body.frequency.setTargetAtTime(at.top, t, RAISES);
      out.chest.gain.setTargetAtTime(at.chest, t, RAISES);
      out.level.gain.setTargetAtTime(at.level, t, RAISES);
    }
    if (this.earSpace !== out.echo) {
      out.wet.disconnect();
      out.echo = this.earSpace;
      if (out.echo) out.wet.connect(this.spaces[out.echo]);
      out.wet.gain.setTargetAtTime(out.echo ? RADIO_ECHO * ECHOES[out.echo].wet : 0, t, 0.1);
    }
  }

  /**
   * Somebody's radio sending: a hand mic close to the mouth, its limiter holding the voice to the channel, the hum and room
   * of where they are, and on the way here, as much of the static as gets into the signal itself, roughening the voice and
   * dropping out with the interference. Returns where to say into, and when to stop it.
   */
  private transmitter(interference: number, room = 1, out: AudioNode = this.walkie) {
    const t = this.ctx.currentTime;
    const input = new GainNode(this.ctx);
    const mic = new BiquadFilterNode(this.ctx, { type: "peaking", frequency: 2400, Q: 0.9, gain: 3 });
    const bassCut = new BiquadFilterNode(this.ctx, { type: "highpass", frequency: 260, Q: 0.6 });
    const limiter = new WaveShaperNode(this.ctx, { curve: LIMITED, oversample: "2x" });
    const signal = new GainNode(this.ctx);
    input.connect(bassCut).connect(mic).connect(limiter).connect(signal).connect(out);
    // Static in the signal: the voice's strength flutters with it, more the weaker it is.
    const flutter = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    flutter.connect(new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 1100 })).connect(new GainNode(this.ctx, { gain: 0.1 + 0.4 * interference })).connect(signal.gain);
    // The mains hum of the desk's set, and the room around the mic.
    const hum = new OscillatorNode(this.ctx, { type: "sawtooth", frequency: 60 });
    hum.connect(new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 700 })).connect(new GainNode(this.ctx, { gain: 0.006 * room })).connect(limiter);
    const air = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    air.connect(new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 650, Q: 0.6 })).connect(new GainNode(this.ctx, { gain: 0.012 * room })).connect(limiter);
    for (const source of [flutter, hum, air]) source.start(t, source instanceof AudioBufferSourceNode ? Math.random() * this.noise.duration : 0);
    return {
      input,
      /** Seconds from now. Interference, it drops out now and then meanwhile. */
      stopAfter: (seconds: number) => {
        for (let s = 0.1; s < seconds && interference > 0.15; s += 0.08 + 0.25 * Math.random()) {
          if (Math.random() < 0.35 * interference) signal.gain.setTargetAtTime(0.1, t + s, 0.01).setTargetAtTime(1, t + s + 0.04 + 0.08 * Math.random(), 0.02);
        }
        for (const source of [flutter, hum, air]) source.stop(t + seconds + 0.3);
      },
    };
  }

  /** Whatever's coming out of the walkie-talkie stops. */
  cutWalkie() {
    this.walkieLevel.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    this.openWalkie();
  }

  private hire() {
    const fire = () => {
      this.maker?.terminate();
      this.maker = null;
      const left = [...this.orders.values()];
      this.orders.clear();
      for (const { then, here } of left) then(this.offStream(here));
    };
    try {
      this.maker = new Worker(new URL("./soundMaker.ts", import.meta.url), { type: "module" });
    } catch {
      return;
    }
    this.maker.onerror = fire;
    this.maker.onmessage = ({ data: { id, data } }: MessageEvent<MadeSound>) => {
      const order = this.orders.get(id);
      this.orders.delete(id);
      order?.then(data);
    };
  }

  /** Has it made there, or `here` if it can't be. From there it's a moment late. */
  private order(what: { name: string; rate: number } | { said: Utterance }, here: () => Float32Array<ArrayBuffer>, then: (data: Float32Array<ArrayBuffer>) => void) {
    if (!this.maker) return then(this.offStream(here));
    const id = ++this.lastOrder;
    this.orders.set(id, { then, here });
    this.maker.postMessage({ id, ...what } satisfies SoundOrder);
  }

  /** Begins making what's going to be played: the first of everything, then the second. */
  warm() {
    if (this.isWarming) return;
    this.isWarming = true;
    const names = Object.keys(SOUNDS);
    // One at a time, so that nothing said waits behind all of them.
    const next = (i: number): void => {
      // Without it, they're made as they're wanted.
      if (i === names.length * VARIANTS || !this.maker) return;
      const name = names[i % names.length];
      const { make, rate } = SOUNDS[name];
      if (this.kept(name).buffers.length > Math.floor(i / names.length)) return next(i + 1);
      this.order({ name, rate: this.ctx.sampleRate }, make, (data) => {
        this.keep(this.kept(name), data, rate);
        next(i + 1);
      });
    };
    next(0);
  }

  private kept(name: string) {
    let kept = this.bank.get(name);
    if (!kept) this.bank.set(name, (kept = { buffers: [], last: -1, plays: 0, oldest: 0, isRenewing: false }));
    return kept;
  }

  private keep({ buffers }: { buffers: AudioBuffer[] }, data: Float32Array<ArrayBuffer>, rate?: number) {
    buffers.push(this.bufferOf([data], rate));
  }

  /**
   * One of a sound's versions made afresh, in place of the oldest that isn't the one just played. Kept all visit, seven of each
   * came round again: the same creak in a step every seven or so, anywhere in the house. Only once they're all made, and only
   * when nothing else is waiting on the worker, so that nothing said is held up behind it; the worker draws on its own chance.
   */
  private renew(name: string, kept: Kept) {
    const { make, rate } = SOUNDS[name];
    kept.isRenewing = true;
    this.order({ name, rate: this.ctx.sampleRate }, make, (data) => {
      kept.isRenewing = false;
      let i = kept.oldest % kept.buffers.length;
      if (i === kept.last) i = (i + 1) % kept.buffers.length;
      kept.buffers[i] = this.bufferOf([data], rate);
      kept.oldest = i + 1;
    });
  }

  /**
   * Made here, where there's no worker: by a chance of its own. On the seeded stream play shares, a sound's thousands of draws
   * moved everything after them, by how soon it was wanted.
   */
  private offStream<T>(make: () => T): T {
    const played = Math.random;
    Math.random = this.loose;
    try {
      return make();
    } finally {
      Math.random = played;
    }
  }

  private bufferOf(sides: Float32Array<ArrayBuffer>[], rate = this.ctx.sampleRate) {
    const buffer = this.ctx.createBuffer(sides.length, sides[0].length, rate);
    sides.forEach((data, i) => buffer.copyToChannel(data, i));
    return buffer;
  }

  /** One of its variants, at a slightly different pitch and strength every time. Returns how long until it's over, from now. */
  /** `steady`: at exactly this pitch, for notes that have to stay in tune with each other. */
  /** `chance` varies it: the seeded stream by default, or one of its own for what mustn't move seeded play. */
  private play(name: string, out: AudioNode, { strength = 1, pitch = 1, wait = 0, steady = false, chance = Math.random } = {}) {
    const { make, volume, rate: made } = SOUNDS[name];
    const kept = this.kept(name);
    if (kept.buffers.length < (this.maker ? 1 : ENOUGH)) {
      this.keep(kept, this.offStream(make), made);
      kept.last = kept.buffers.length - 1;
    } else if (kept.buffers.length === 1) kept.last = 0;
    else {
      const others = kept.buffers.map((_, i) => i).filter((i) => i !== kept.last);
      kept.last = others[Math.floor(chance() * others.length)];
    }
    const buffer = kept.buffers[kept.last];
    if (++kept.plays % RENEWS === 0 && this.maker && !kept.isRenewing && kept.buffers.length >= VARIANTS && !this.orders.size) this.renew(name, kept);
    const rate = pitch * (steady ? 1 : 0.96 + 0.08 * chance());
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    const gain = new GainNode(this.ctx, { gain: volume * strength * (0.88 + 0.2 * chance()) });
    // Soft is duller as well as quieter, as a light step or a tap is: only turned down, it was a loud one far off.
    if (strength < 0.95) source.connect(new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 1500 + 12000 * Math.max(0, strength) ** 1.5, Q: 0.5 })).connect(gain);
    else source.connect(gain);
    gain.connect(out);
    source.start(this.ctx.currentTime + wait);
    this.follow(out, wait + buffer.duration / rate);
    return wait + buffer.duration / rate;
  }

  /** Every door and window has a voice of its own, for as long as the house stands. */
  private voiceOf({ x, z }: Vector3) {
    const mixed = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return 0.87 + 0.27 * (mixed - Math.floor(mixed));
  }

  /** Player setting, 0 to 1. Squared, so that halfway sounds about half as loud. */
  set volume(level: number) {
    // Eased, or dragging the slider crackles.
    this.ease(this.output.gain, FULL * level * level, 0.02);
  }

  /** Browsers keep audio suspended until a user gesture. */
  resume() {
    return this.ctx.resume();
  }

  /** Freezes every sound in place until resume. */
  suspend() {
    return this.ctx.suspend();
  }

  /** The page at the end has music of its own (`closing`), which pausing mustn't stop. */
  isClosing = false;

  /** Over the page at the end, when it wasn't let go: the house goes quiet for good, and only the music is left to say so. */
  closing(isTaken: boolean) {
    const t = this.ctx.currentTime;
    this.isClosing = true;
    this.hushedUntil = Infinity;
    for (const { gain } of [this.master, this.bed, this.stormHushed]) {
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(0, t, 0.4);
    }
    void this.ctx.resume();
    this.score.closing(isTaken);
  }

  updateListener(camera: Camera) {
    const p = camera.globalPosition;
    camera.getDirectionToRef(LOCAL_AHEAD, this.ahead);
    const f = this.ahead;
    this.ear.copyFrom(p);
    this.earSpace = this.spaceAt(this.ear);
    Vector3.CrossToRef(Vector3.UpReadOnly, f, this.right);
    this.right.normalize();
    // Deprecated, but Firefox has no AudioListener.positionX.
    this.ctx.listener.setPosition(p.x, p.y, -p.z);
    this.ctx.listener.setOrientation(f.x, f.y, -f.z, 0, 1, 0);
    for (const voice of this.voices) {
      if (this.ctx.currentTime > voice.expires && !voice.waiting) {
        voice.end();
        this.voices.delete(voice);
      } else this.place(voice, 0.06);
    }
  }

  /**
   * Makes something at a place that no tape takes down and that isn't shared playing together: what only their nerves hear
   * (`mishear` in `ghost.ts`), and each officer's own drive there (`ride.ts`), which a guest's game makes for itself.
   */
  unrecorded(make: () => void) {
    this.isUnrecorded = true;
    try {
      make();
    } finally {
      this.isUnrecorded = false;
    }
  }

  /** Tells of everything made at a place, with how to make it again. */
  listen(heard: (name: Taped, at: Vector3, again: () => void) => void) {
    const made = this as unknown as Record<string, (at: Vector3, ...rest: unknown[]) => unknown>;
    for (const name of TAPED) {
      const make = made[name].bind(this);
      made[name] = (at, ...rest) => {
        // What's being played back isn't taken down again, nor what only their nerves hear.
        if (!this.speaker && !this.isUnrecorded) {
          // It says the same thing however often it's played.
          // Every part of it, or a tape played back says the same words over another voice, a moment off.
          if (name === "whisper") {
            rest[0] ??= this.whispered();
            rest[1] ??= this.whispered();
            rest[2] ??= 0.5 + 0.2 * Math.random();
          }
          const where = at.clone();
          heard(name, where, () => make(where, ...rest));
        }
        return make(at, ...rest);
      };
    }
    const footstep = this.footstep.bind(this);
    this.footstep = (strength, isCreeping) => {
      const boot = this.ownStep(isCreeping);
      heard("footstep", this.ear.clone(), () => this.speaker && this.play(boot, this.speaker, { strength }));
      footstep(strength, isCreeping);
    };
  }

  /**
   * Playing together (notes/multiplayer.md): the host's sounds at places and on the radio are made again in each guest's
   * game, where they are. Not what only the host's nerves hear, nor what goes on till it's stopped. A guest's own house makes
   * none of these: they come only from the host, so nothing is heard twice. Their flashlight's click is their own.
   */
  share(send: (name: string, args: unknown[], voice: number) => void) {
    const made = this as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const name of SHARED) {
      const make = made[name].bind(this);
      made[name] = (...args) => {
        // What's kept of a sound (how to stop it, how long it's said for) has to be there even when it isn't made.
        // Played straight into their own tape (`playBack`) is theirs, and made here.
        // So is what's only theirs (`unrecorded`), such as their own drive there.
        if (this.hearsOnlyHost && !this.isReplaying && !this.speaker && !this.isUnrecorded && name !== "click") return UNMADE;
        if (!this.hearsOnlyHost && !this.speaker && !this.isUnrecorded) {
          // What each game would choose for itself is chosen once, here, so that everyone hears the same words.
          if (name === "whisper") {
            args[1] ??= this.whispered();
            args[2] ??= this.whispered();
            args[3] ??= 0.5 + 0.2 * Math.random();
          }
          if (name === "lineVoice" && args[1] == null) args[3] ??= this.whispered();
          send(name, args, this.copying);
        }
        return make(...args);
      };
    }
    for (const name of PERSONAL) {
      const make = made[name].bind(this);
      made[name] = (...args) => {
        if (!this.elsewhere) return make(...args);
        this.elsewhere(name, args);
        return UNMADE;
      };
    }
  }

  /** While the ghost is after another officer: where what only they would hear goes instead (`mirror.ts`). */
  elsewhere: ((name: string, args: unknown[]) => void) | null = null;

  /** A guest's game: what the host's made, made again here. */
  hearsOnlyHost = false;
  private isReplaying = false;

  replay(name: string, args: unknown[], voice = this.copying) {
    if (![...SHARED, ...PERSONAL].includes(name as never)) return;
    const kept = this.copying;
    this.isReplaying = true;
    this.copying = voice;
    try {
      (this as unknown as Record<string, (...args: unknown[]) => unknown>)[name](...args);
    } finally {
      this.isReplaying = false;
      this.copying = kept;
    }
  }

  /** Another officer's step, heavier than the ghost's and never soft: boots, where they really are. */
  officerStep(at: Vector3, strength: number, isRunning: boolean) {
    const out = this.at(at);
    this.play(`boot ${this.floorAt(at)}`, out, { strength: 0.8 * strength, pitch: isRunning ? 1.04 : 0.97 });
    this.creak(at, out, 0.85 * strength);
  }

  /** Makes it again, through a small speaker in the player's hand. Returns how to cut it off. */
  playBack(again: () => void, strength: number) {
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1250, Q: 0.55 });
    const level = new GainNode(this.ctx, { gain: 1.5 * strength });
    tone.connect(level).connect(this.master);
    const { onLoud } = this;
    this.speaker = tone;
    this.onLoud = () => {};
    try {
      again();
    } finally {
      this.speaker = null;
      this.onLoud = onLoud;
    }
    return () => void level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
  }

  /** One thump of a heart, on a tape. `strength` 0..1. A small one is higher. */
  thump(strength: number, pitch = 1) {
    const out = this.speaker ?? this.master;
    this.burst(out, 0.11, 600, 1.5 * strength, 0.01);
    this.drop(out, 180 * pitch, 90 * pitch, 0.12 / pitch, 0.5 * strength);
  }

  /** A tape running. Returns how to stop it. Not by way of the walkie-talkie, or switching that off would silence it. */
  startTape() {
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1500, Q: 0.7 });
    tone.connect(this.master);
    const { hiss, level } = this.lineStatic(tone);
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

  /** A shutter, and the print being pushed out. */
  shutter(at: Vector3) {
    const out = this.at(at, 1.7);
    // The shutter's clack, about 4 dB under where it peaked nearly as high as a slammed door.
    this.play("button", out, { strength: 1.1, pitch: 1.25 });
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

  private ownStep(isCreeping: boolean) {
    return `${isCreeping ? "creep" : "boot"} ${this.floorAt(this.ear)}`;
  }

  /** Over 1 is running. */
  footstep(strength: number, isCreeping: boolean) {
    this.left = !this.left;
    const out = new StereoPannerNode(this.ctx, { pan: this.left ? -FOOT_PAN : FOOT_PAN });
    out.connect(this.master);
    const space = this.spaceAt(this.ear);
    if (space) out.connect(new GainNode(this.ctx, { gain: 1.4 * ECHOES[space].wet })).connect(this.spaces[space]);
    this.play(this.ownStep(isCreeping), out, { strength: strength * (space ? STEPS_INSIDE : STEPS_OUTSIDE), pitch: strength > 1 ? 1.06 : 1 });
    // Creeping, it's quieter and lower, the weight let down slowly, but it gives all the same.
    this.creak(this.ear, out, isCreeping ? 0.55 : 0.85 * Math.min(1.2, strength), isCreeping ? 1.08 : 1);
  }

  /**
   * Whether the floor gives here, and at what pitch: about one board in six where it's boards, one in four on the porch, the
   * same ones for as long as the house stands, as with a door's voice. Learnt, a board is somewhere to step round, and heard
   * creak with nobody on it, somewhere to be afraid of.
   */
  private boardAt(at: Vector3) {
    const share = GIVES[this.floorAt(at)];
    const { x, z } = at;
    if (!share) return null;
    // Boards run long one way: a stretch of one is narrow across and longer along.
    let h = Math.imul(Math.floor(x / BOARD), 0x27d4eb2d) ^ Math.imul(Math.floor(z / (2.5 * BOARD)), 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    const u = ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
    return u < share ? 0.8 + 0.45 * (u / share) : null;
  }

  /** Somebody's weight on a board that gives, if there's one where they step. By a chance of its own, not the seeded stream. */
  private creak(at: Vector3, out: AudioNode, strength: number, slow = 1) {
    const pitch = this.boardAt(at);
    if (pitch === null) return;
    const chance = this.loose;
    this.play("board", out, { strength, pitch: pitch / slow, wait: (0.04 + 0.08 * chance()) * slow, chance });
  }

  /** Slower and heavier than the player's, and softer: some of them hardly there at all. */
  /** `loudness` against its usual: softer as a search starts (`Search.loudness`). */
  ghostStep(at: Vector3, loudness = 1) {
    // Its tread is who it was (`person.ts`), set the same in a guest's game from the same case.
    const { base, spread, pitch, drag } = GAITS[this.gait];
    const name = `unseen ${this.floorAt(at)}`;
    const out = this.at(at);
    this.play(name, out, { strength: 3 * (base + spread * Math.random() ** 0.6) * loudness, pitch });
    // A foot not quite lifted, scuffed along after the step.
    if (drag) this.play(name, out, { strength: 3 * drag * loudness, pitch: 0.7 * pitch, wait: 0.07 + 0.05 * Math.random() });
    // As heavy as anyone on a board that gives, however softly it treads: heard with nothing there, this is what it gives away.
    this.creak(at, out, 1.4 * Math.max(0.6, loudness), 1.12);
    // What it has with it, heard as it goes: keys at the hip on most steps, a castor turning on every one. Varied by a stream of
    // their own, not the seeded one play shares: these mustn't change what else it rolls.
    const { loose: chance } = this;
    if (this.belongings === "keys" && chance() < KEYS_JINGLE) this.play("hookKeys", out, { strength: 0.3 * loudness * (0.6 + 0.4 * chance()), pitch: 1.1 + 0.2 * chance(), wait: 0.04, chance });
    if (this.belongings === "wheels") this.play("castor", out, { strength: 0.45 * loudness * (0.7 + 0.3 * chance()), pitch: 0.9 + 0.2 * chance(), wait: 0.06 + 0.06 * chance(), chance });
  }

  /** How its steps go, by who it was. */
  gait: Gait = "even";
  /** What it carries, by who it was (`person.ts`). */
  belongings: Carried | null = null;
  /** Chance for what it carries, apart from the seeded stream. */
  private readonly loose = (() => {
    let state = 20261210;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
  })();

  /** A cough from a bad chest, at its own pitch. */
  cough(at: Vector3, pitch: number) {
    this.play("cough", this.at(at), { strength: 0.8 + 0.3 * Math.random(), pitch });
  }

  /** Three notes hummed with the mouth shut, the same three every time: `tune` is each one's pitch. */
  hum(at: Vector3, tune: number[]) {
    const out = this.at(at);
    let wait = 0;
    for (const [i, pitch] of tune.entries()) wait += this.play("humNote", out, { strength: i === tune.length - 1 ? 0.75 : 1, pitch, wait, steady: true }) - wait - 0.08;
  }

  /**
   * The ghost in their boots (`taken.ts`): the player's own tread, at their pace, where it is. Not `officerStep`, which is a real
   * officer's and isn't sent to guests: this is the host's ghost, and everyone hears it.
   */
  searcherStep(at: Vector3) {
    const out = this.at(at);
    this.play(`boot ${this.floorAt(at)}`, out, { strength: 0.9 + 0.15 * Math.random(), pitch: 0.99 });
    this.creak(at, out, 0.85);
  }

  /** A child's, hurrying. */
  smallStep(at: Vector3) {
    const out = this.at(at);
    this.play(`bare ${this.floorAt(at)}`, out, { strength: 0.55, pitch: 1.32 });
    // Somebody small is light: hardly a creak.
    this.creak(at, out, 0.35, 0.95);
  }

  /** Somebody small saying something, hardly out loud. The same voice whoever it is: only somebody alive says it unevenly. */
  smallVoice(at: Vector3, duration: number, line: string, isLiving: boolean, isGrown = false) {
    return this.sayAt(at, line, isGrown ? THROATS.asGrown : isLiving ? THROATS.child : THROATS.asChild, 0.8, duration);
  }

  /** Said at a place, and can be stopped there. `tone` is what it goes through on the way, first to last. */
  private sayAt(at: Vector3, line: string, throat: Throat, volume: number, seconds?: number, tone: AudioNode[] = []): Spoken {
    const { input, voice } = this.voiceAt(at, SHORT_SOUND);
    const level = new GainNode(this.ctx);
    level.connect(input);
    const mouth = tone[0] ?? level;
    tone.forEach((node, i) => node.connect(tone[i + 1] ?? level));
    // Followed for as long as it's said, however late it's made.
    this.following.set(mouth, voice);
    const took = this.say(mouth, line, throat, volume, seconds);
    return { seconds: took, cut: () => void level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015) };
  }

  /** Through the nose, and trying not to. */
  sniff(at: Vector3) {
    this.play("sniff", this.at(at));
  }

  /** Somebody saying something. Returns how long it takes. */
  private say(out: AudioNode, line: string, throat: Throat, volume: number, seconds?: number, wait = 0) {
    const said = utter(line, throat, seconds);
    const at = this.ctx.currentTime + wait;
    const here = () => speak(said);
    // Made later than it was followed for, it would be said into nothing.
    const voice = this.following.get(out);
    if (voice) voice.waiting = (voice.waiting ?? 0) + 1;
    this.order({ said }, here, (data) => {
      if (voice) voice.waiting!--;
      const source = new AudioBufferSourceNode(this.ctx, { buffer: this.bufferOf([data], SPOKEN_RATE) });
      source.connect(new GainNode(this.ctx, { gain: volume })).connect(out);
      const starts = Math.max(at, this.ctx.currentTime);
      source.start(starts);
      // Made late, it's followed for longer.
      this.follow(out, starts - this.ctx.currentTime + takes(said));
    });
    this.follow(out, wait + takes(said));
    return takes(said);
  }

  /** For as long as it lasts, or its end would be cut off. */
  private follow(out: AudioNode, seconds: number) {
    const voice = this.following.get(out);
    if (voice) voice.expires = Math.max(voice.expires, this.ctx.currentTime + seconds + LINGERS);
  }

  /** What they're in, or have an ear pressed to, as it's heard here (`hideIn`). */
  shutBy: Shut | null = null;

  /** The player has got into something, or out of it. */
  hideIn(kind: Shut | null) {
    const t = this.ctx.currentTime;
    const [frequency, share] = kind ? COVERS[kind] : [20000, 1];
    this.shutBy = kind;
    for (const { tone, out } of [this.cover, this.bedCover]) {
      tone.frequency.setTargetAtTime(frequency, t, 0.16);
      out.gain.setTargetAtTime(share, t, 0.16);
    }
  }

  private buildCover() {
    const tone = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 20000, Q: 0 });
    const out = this.ctx.createGain();
    tone.connect(out);
    return { tone, out };
  }

  /** Somebody small, crying with their mouth shut. */
  whimper(at: Vector3) {
    this.play("sob", this.at(at));
  }

  /** Close by, in or out. */
  /** `loudness` against its usual: softer as a search starts (`Search.loudness`). */
  breath(at: Vector3, inward: boolean, loudness = 1) {
    this.play(inward ? "ghostIn" : "ghostOut", this.at(at), { strength: loudness });
  }

  /** The player's own, kept as quiet as they can. `strength` 0..1. */
  ownBreath(strength: number, inward: boolean) {
    this.play(inward ? "ownIn" : "ownOut", this.master, { strength });
  }

  /** A held breath pushing to be let go: from here on, letting it go is heard. Nobody else hears it. */
  strain() {
    this.play("strain", this.master);
  }

  /** Having to breathe. */
  gasp(strength: number) {
    this.play("gasp", this.master, { strength: 0.3 + 0.7 * strength });
  }

  /** The ghost, in the player's voice, in another room or in this one. */
  mutter(at: Vector3, duration: number, line: string) {
    return this.sayAt(at, line, mimicked(this.copied), 0.62, duration);
  }

  /**
   * One of the people of the house, alive, on that night (`thatNight.ts`): heard where it happened, through whatever's
   * between, with the top taken off as if from a long way back.
   */
  relived(at: Vector3, duration: number, line: string, who: Who) {
    return this.sayAt(at, line, ALIVE[who], 0.5, duration, [new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 2300, Q: 0.5 })]);
  }

  /**
   * What they said on the air, out of the lodger's wireless (`overhear`): in their voice, the ghost's copy of it, as a set
   * tuned between stations gives a voice, thin and boxed in.
   */
  overheard(at: Vector3, duration: number, line: string, tell: number) {
    return this.sayAt(at, line, { ...mimicked(this.copied, tell), rough: 0.35 }, 0.7, duration, [new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1400, Q: 1.1 })]);
  }

  /** Dispatch beside them in the car (`ride.ts`): their own voice in the air, with no radio in it. */
  besideVoice(at: Vector3, duration: number, line: string, uneven: number) {
    if (!this.hearsDispatch) return null;
    return this.sayAt(at, line, { ...THROATS.dispatch, uneven }, 0.8, duration);
  }

  /** The player's voice out of a telephone receiver, where it lies. */
  phoneVoice(at: Vector3, duration: number, line: string) {
    return this.sayAt(at, line, { ...mimicked(this.copied), rough: 0.4 }, 0.85, duration, [new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1700, Q: 0.9 })]);
  }

  /** Somebody nobody knows, out of the same receiver: a voice like one of the other cars', and nothing like theirs. */
  strangerVoice(at: Vector3, duration: number, line: string) {
    return this.sayAt(at, line, { ...THROATS.unit2, pitch: 118, fillers: 0.5 }, 0.8, duration, [new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1700, Q: 0.9 })]);
  }

  /** Sat down, it lets one out. */
  sigh(at: Vector3) {
    this.play("sigh", this.at(at));
  }

  /** Their voice, as it's got it so far: `tell` 0..1 how far off it still is, so a practice can get better as it goes. */
  rehearsal(at: Vector3, duration: number, line: string, tell: number) {
    return this.sayAt(at, line, { ...this.copied, uneven: 0.2 + 0.3 * tell, rough: 0.24, fillers: 0, slips: slipsFor(tell) }, 0.6, duration);
  }

  /** A cistern let go somewhere in the house. */
  flush(at: Vector3) {
    this.play("flush", this.at(at));
    this.onLoud(at, 0.9, 3);
  }

  /**
   * `strength` 0..1, and `mass` in kilograms: heavier things ring lower and are heard on the floor more. A soft knock touches
   * for longer, so there's less high in it, and grass takes most of the ring out of anything.
   */
  impact(at: Vector3, strength: number, material: Material = "wood", mass = 0.5) {
    const out = this.at(at);
    const floor = at.y < LANDS_BELOW ? this.floorAt(at) : null;
    const dull = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: floor === "grass" ? 1600 : 2500 + 16000 * Math.min(1, strength * 1.6), Q: 0.4 });
    dull.connect(out);
    const pitch = Math.min(1.25, Math.max(0.8, (0.5 / mass) ** 0.15));
    this.follow(out, this.play(`impact ${material}`, dull, { strength: floor === "grass" ? 0.5 * strength : strength, pitch }));
    if (floor) this.play(`landing ${floor}`, out, { strength: strength * Math.min(1.6, 0.4 + mass), pitch: Math.min(1.1, Math.max(0.85, pitch)) });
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

  /** One ring, in two. Returns how to stop it. */
  telephone(at: Vector3) {
    const out = this.at(at, 4);
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 2300, Q: 0.7 });
    // A fifth louder than it was, and heard that much further off (`sound` on "phone").
    const level = new GainNode(this.ctx, { gain: 1.2 });
    tone.connect(level).connect(out);
    for (const from of [0, 0.75]) for (let i = 0; i < 9; i++) this.play("servantBell", tone, { strength: 0.34 + 0.1 * (i % 2), pitch: i % 2 ? 1.42 : 1.5, wait: from + i * 0.05 });
    return () => void level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
  }

  /** A boot on the boards over the ceiling. */
  overhead(at: Vector3) {
    const through = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 360, Q: 0.8 });
    const out = this.at(at);
    through.connect(new GainNode(this.ctx, { gain: 2.6 })).connect(out);
    this.follow(out, this.play("boot planks", through, { strength: 1.15, pitch: 0.7 }));
    if (Math.random() < 0.3) this.follow(out, this.play("rock", through, { strength: 0.8, pitch: 0.8, wait: 0.12 }));
  }

  /** Small feet over the ceiling: only the low end of them comes through the plaster. */
  scurry(at: Vector3) {
    const through = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 650 + 300 * Math.random(), Q: 0.6 });
    const out = this.at(at);
    through.connect(new GainNode(this.ctx, { gain: 3.5 })).connect(out);
    this.follow(out, this.play("impact wood", through, { strength: 0.07, pitch: 1.15 + 0.2 * Math.random() }));
  }

  /** A sheet of it, picked up. */
  paper(at: Vector3) {
    this.play("sheet", this.at(at));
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
    this.play(`piano ${near}`, this.at(at), { strength, pitch: 2 ** ((key - Number(near)) / 12) });
    this.onLoud(at, 0.8 * strength, 1);
  }

  /**
   * Water running from a tap. Returns how to stop it. Both takes at once, each coming up as the other goes down, slower than
   * either goes round: one take on its own came round every four seconds, the same bubbles in the same order.
   */
  startWater(at: Vector3) {
    const { input, voice } = this.voiceAt(at, Infinity);
    const t = this.ctx.currentTime;
    const level = new GainNode(this.ctx, { gain: 0 });
    level.gain.setTargetAtTime(0.5, t + 0.25, 0.2);
    level.connect(input);
    // One draw on the seeded stream, as it always was; the rest of it by a chance of its own.
    const from = Math.random();
    const running = this.streams.flatMap((buffer, i) => {
      const water = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
      const share = new GainNode(this.ctx, { gain: 0.72 });
      const turn = new OscillatorNode(this.ctx, { frequency: 1 / (11 + 6 * this.loose()), type: "sine" });
      turn.connect(new GainNode(this.ctx, { gain: i ? -0.28 : 0.28 })).connect(share.gain);
      water.connect(share).connect(level);
      water.start(t, (i ? this.loose() : from) * buffer.duration);
      turn.start(t);
      return [water, turn];
    });
    // Taped along with it.
    this.play("pipes", input);
    const stop = (after: number) => {
      const end = this.ctx.currentTime + after;
      level.gain.setTargetAtTime(0, end, 0.06);
      for (const source of running) source.stop(end + 0.6);
      return end;
    };
    if (this.speaker) stop(REPLAYED);
    return () => {
      voice.expires = stop(0) + 1;
    };
  }

  /** A radio at a fixed spot, silent until switched on. */
  createRadio(at: Vector3) {
    let stopHiss: (() => void) | null = null;
    let talk: { cut: () => void; endLoud: void | (() => void) } | null = null;
    return {
      setOn: (now: boolean) => {
        if (now) stopHiss ??= this.radioHiss(at);
        if (now) return;
        // Whatever comes out of it stops when it's switched off.
        stopHiss?.();
        stopHiss = null;
        talk?.cut();
        talk?.endLoud?.();
        talk = null;
      },
      /** Returns how long it lasts. */
      voice: () => {
        const line = MUMBLED[Math.floor(Math.random() * MUMBLED.length)].split(" ");
        const from = Math.floor(Math.random() * Math.max(1, line.length - 6));
        // One station at a time: what it was saying stops, or switching it off would leave that going.
        talk?.cut();
        talk?.endLoud?.();
        const { seconds, cut } = this.radioTalk(at, line.slice(from, from + 6).join(" "), 1.7 + 0.8 * Math.random());
        talk = { cut, endLoud: this.onLoud(at, 1, seconds) };
        return seconds;
      },
    };
  }

  /** The radio's static, from when it's switched on. Returns how to stop it. */
  radioHiss(at: Vector3) {
    const { input, voice } = this.voiceAt(at, Infinity);
    const hiss = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const volume = new GainNode(this.ctx, { gain: 0 });
    volume.gain.setTargetAtTime(0.225, this.ctx.currentTime, 0.03);
    hiss.connect(new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1800 })).connect(volume).connect(input);
    hiss.start(0, Math.random() * this.noise.duration);
    const stop = (after = 0) => {
      const t = this.ctx.currentTime + after;
      volume.gain.setTargetAtTime(0, t, 0.03);
      hiss.stop(t + 0.3);
      voice.expires = t + 0.3;
    };
    if (this.speaker) stop(REPLAYED);
    return () => stop();
  }

  /** Words on the radio: as much as a small speaker makes of them, with the station drifting off. */
  radioTalk(at: Vector3, words: string, seconds: number) {
    const drift = new GainNode(this.ctx);
    for (let s = 0.2; s < 3.5; s += 0.25) drift.gain.setTargetAtTime(Math.random() < 0.18 ? 0.25 : 0.75 + 0.35 * Math.random(), this.ctx.currentTime + s, 0.06);
    return this.sayAt(at, words, THROATS.radio, 1.5, seconds, [new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 1350, Q: 0.8 }), drift]);
  }

  /** Walkie-talkie key click. */
  squelch(volume = 1) {
    this.play("key", this.walkie, { strength: volume });
  }

  /** Its power knob, in the hand: not through its speaker, which is off or not yet on. */
  radioKnob() {
    this.play("knob", this.master);
  }

  /** The player keying up to talk: the click, and, if the system can hear them (`canSend`), the beeps saying the channel is theirs. */
  keyDown(canSend = true) {
    this.play("key", this.walkie, { strength: 0.7 });
    if (canSend) this.play("talkPermit", this.walkie, { wait: 0.08 });
  }

  /** The player letting go. If they got out, the repeater beeps after them and its carrier drops. */
  keyUp(gotOut: boolean) {
    this.play("key", this.walkie);
    if (!gotOut) return;
    const wait = 0.2 + 0.08 * Math.random();
    this.play("courtesy", this.walkie, { wait });
    this.play("squelchTail", this.walkie, { wait: wait + 0.11, strength: 0.75 });
  }

  /** The other end letting go: the rush as their carrier drops, and the squelch shutting. */
  carrierDrop(strength = 1) {
    // A moment late: a voice made in a worker can start late, and the rush landed on its last syllable.
    this.play("squelchTail", this.walkie, { strength, wait: 0.2 });
  }

  /**
   * Another car on the channel, far off: their key, what they say, broken up by how weak they are (`faint` 0..1) and by
   * the interference, and their carrier dropping. `lost`, there are no words in it, only static. Returns how long it takes and
   * how to cut it off.
   */
  chatter(line: string, unit: number, faint: number, interference: number, lost = false): Spoken {
    const t = this.ctx.currentTime;
    const level = new GainNode(this.ctx, { gain: 0.75 - 0.35 * faint });
    level.connect(this.walkie);
    this.play("key", level, { strength: 0.7 });
    const throat = [THROATS.unit0, THROATS.unit1, THROATS.unit2, THROATS.unit3][unit % 4];
    const breaking = Math.max(interference, 0.25 + 0.5 * faint);
    const sent = this.transmitter(breaking, 0.7, level);
    const seconds = lost ? 0.06 * line.length : this.say(sent.input, line, throat, 0.8, undefined, 0.1);
    sent.stopAfter(seconds + 0.1);
    const { hiss, level: noise } = this.lineStatic(level);
    for (let s = 0.05; s < seconds; s += 0.1 + Math.random() * 0.2) noise.setTargetAtTime(staticLevel(breaking), t + s, 0.04);
    noise.setTargetAtTime(0, t + seconds + 0.1, 0.02);
    hiss.stop(t + seconds + 0.5);
    this.play("squelchTail", level, { wait: seconds + 0.12, strength: 0.9 });
    return { seconds: seconds + 0.35, cut: () => level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015) };
  }

  /** Dispatch answering another car, if dispatch is heard at all: their click, the line, and the carrier dropping. */
  chatterReply(line: string, desk: Desk = "marsh"): Spoken | null {
    if (!this.hearsDispatch) return null;
    const t = this.ctx.currentTime;
    const level = new GainNode(this.ctx);
    level.connect(this.walkie);
    this.play("key", level);
    const sent = this.transmitter(0, 1, level);
    const seconds = this.say(sent.input, line, { ...THROATS[desk === "county" ? "county" : "dispatch"], uneven: 0.4 }, DISPATCH_VOLUME, undefined, 0.08);
    sent.stopAfter(seconds + 0.1);
    const { hiss, level: noise } = this.lineStatic(level);
    for (let s = 0.05; s < seconds; s += 0.1 + Math.random() * 0.2) noise.setTargetAtTime(0.4 * staticLevel(0), t + s, 0.04);
    noise.setTargetAtTime(0, t + seconds + 0.08, 0.02);
    hiss.stop(t + seconds + 0.5);
    this.play("squelchTail", level, { wait: seconds + 0.1 });
    return { seconds: seconds + 0.3, cut: () => level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015) };
  }

  /**
   * Dispatch's end, while they stay on the line with their key down between words: a sip, the seat, a pen, a mug put down, a
   * tune under their breath. On their carrier, so it's under little static and drops with a squelch tail. Returns how long it takes.
   */
  dispatchLife(kind: "sip" | "seat" | "pen" | "cup" | "hum", interference: number) {
    const sent = this.transmitter(interference, 1.5);
    const seconds = kind === "cup" ? this.play("impact china", sent.input, { strength: 0.35, pitch: 0.8 }) : this.play(`car ${kind}`, sent.input);
    sent.stopAfter(seconds + 0.2);
    this.dispatchNoise(seconds + 0.35, interference, true, 0.5);
    this.play("squelchTail", this.walkie, { wait: seconds + 0.3, strength: 0.6 });
    return seconds + 0.5;
  }

  /**
   * An open channel while dispatch talks: soft, wavering static with no voice. Interference, 0..1, makes it break up.
   * With `carrier` there's a signal under it, and FM keeps the static down as long as nothing gets in the way.
   * Returns how to cut it short.
   */
  dispatchNoise(duration: number, interference: number, carrier = false, volume = 1) {
    const t = this.ctx.currentTime;
    const { hiss, level } = this.lineStatic();
    const quiets = (carrier ? 0.6 + 0.4 * interference : 1) * volume;
    for (let s = 0; s < duration - 0.15; s += 0.1 + Math.random() * 0.2) {
      level.setTargetAtTime(staticLevel(interference) * quiets, t + s, 0.04);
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
      waver: (interference: number) => level.setTargetAtTime(OPEN_LINE * staticLevel(interference), this.ctx.currentTime, 0.04),
      close: () => {
        level.setTargetAtTime(0, this.ctx.currentTime, 0.04);
        hiss.stop(this.ctx.currentTime + 0.3);
      },
    };
  }

  /** Silent until its level is raised. */
  private lineStatic(out: AudioNode = this.walkie) {
    const t = this.ctx.currentTime;
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const soften = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 1700 });
    const level = this.ctx.createGain();
    level.gain.setValueAtTime(0, t);
    hiss.connect(soften).connect(level).connect(out);
    hiss.start(t, Math.random() * this.noise.duration);
    return { hiss, level: level.gain };
  }

  /** A footstep picked up by an open mic. `strength` 0..1. */
  lineStep(strength: number) {
    if (strength > 0) this.burst(this.walkie, 0.16, 800 + Math.random() * 200, 0.7 * strength, 0.01);
  }

  /** One breath, in or out, picked up by an open mic. `strength` 0..1. */
  lineBreath(strength: number, inward: boolean) {
    if (strength <= 0) return;
    this.play(inward ? "ghostIn" : "ghostOut", this.walkie, { strength: 0.4 * strength });
  }

  /** One thump of a heart on a tape, through a small speaker. `strength` 0..1. */
  tapeBeat(strength: number) {
    this.burst(this.walkie, 0.11, 600, 1.6 * strength, 0.01);
    this.drop(this.master, 95, 55, 0.13, 0.22 * strength);
  }

  /** Player setting: dispatch is heard talking, and not only read. */
  hearsDispatch = true;

  /**
   * Dispatch, over the radio, if they're heard. `uneven` is 0 if it isn't them: then it's in Marsh's voice whoever has the
   * channel, since that's the one the ghost has. `desk` is who has it.
   */
  dispatchVoice(line: string, duration: number, uneven: number, interference = 0, desk: Desk = "marsh"): Spoken | null {
    if (!this.hearsDispatch) return null;
    // What the ghost does as dispatch isn't sent from anywhere: no desk, no mic, nothing in the signal.
    if (uneven === 0) return this.sayUntilCut(line, { ...THROATS.dispatch, uneven }, IMPOSTOR_VOLUME, duration);
    const sent = this.transmitter(interference);
    const spoken = this.sayUntilCut(line, { ...THROATS[desk === "county" ? "county" : "dispatch"], uneven }, DISPATCH_VOLUME, duration, sent.input);
    sent.stopAfter(spoken.seconds + 0.2);
    return spoken;
  }

  /** This game's officer, playing together: 0 for the host. Whose voice is whose depends on it (`officerVoice`). */
  seat = 0;
  /**
   * Whose voice the ghost's copies and their own tapes are in, by seat: in the host's game, whoever the ghost is after
   * (`pursuit.ts`); in a guest's, what the host's game said it was. Otherwise everyone heard their own.
   */
  copying = 0;

  private get copied() {
    return this.throatOf(this.copying);
  }

  /** This game's officer's own voice, or the other's. */
  private throatOf(seat: number): Throat {
    return seat === this.seat ? THROATS.officer : THROATS.partner;
  }

  /**
   * An officer on the radio, playing together (`channel.ts`): `seat`'s voice, sent over the air, or with `isFake` the ghost's
   * copy of it, which has no carrier and gives itself away now and then. Nobody hears their own real call on their own set.
   */
  officerVoice(line: string, duration: number, seat: number, isFake: boolean): Spoken | null {
    if (!this.hearsDispatch || (seat === this.seat && !isFake)) return null;
    const theirs = this.throatOf(seat);
    if (isFake) return this.sayUntilCut(line, { ...theirs, uneven: rand01(0.12, 0.3), rough: 0.3, slips: slipsFor(rand01(0.25, 0.6)) }, IMPOSTOR_VOLUME, duration);
    const sent = this.transmitter(0);
    const spoken = this.sayUntilCut(line, theirs, DISPATCH_VOLUME, duration, sent.input);
    sent.stopAfter(spoken.seconds + 0.2);
    return spoken;
  }

  /**
   * The night's tape as a file to keep: dispatch reading out the case, then each line as
   * the tape has it, the time and place by dispatch and the words in their voice, or the ghost's copy of it with its slips.
   * Made away from the game and mixed offline, through a telephone's band with hiss and the clunk of the machine.
   */
  async tapeFile(header: string, lines: { stamp: string; words: string; uneven: number; slips?: Slips }[]): Promise<Blob> {
    const made = (line: string, throat: Throat) => {
      const said = utter(line, throat);
      return new Promise<Float32Array<ArrayBuffer>>((ok) => this.order({ said }, () => speak(said), ok));
    };
    const parts: { data: Float32Array<ArrayBuffer>; gap: number; click: boolean }[] = [{ data: await made(header, THROATS.dispatch), gap: 0.9, click: false }];
    for (const { stamp, words, uneven, slips } of lines) {
      parts.push({ data: await made(stamp, THROATS.dispatch), gap: 0.5, click: false });
      parts.push({ data: await made(words, slips ? { ...mimicked(this.copied), slips } : { ...this.copied, uneven }), gap: 1.1, click: true });
    }
    const rate = SPOKEN_RATE;
    const lead = 0.6;
    const length = Math.ceil(rate * (lead + parts.reduce((all, p) => all + p.data.length / rate + p.gap + (p.click ? 0.25 : 0), 0) + 0.8));
    const offline = new OfflineAudioContext(1, length, rate);
    const band = new BiquadFilterNode(offline, { type: "highpass", frequency: 280, Q: 0.6 });
    band.connect(new BiquadFilterNode(offline, { type: "lowpass", frequency: 3600, Q: 0.6 })).connect(offline.destination);
    // The tape's own hiss under all of it.
    const hiss = offline.createBuffer(1, length, rate);
    const noise = hiss.getChannelData(0);
    let low = 0;
    for (let i = 0; i < length; i++) noise[i] = low += ((Math.random() * 2 - 1) * 0.5 - low) * 0.35;
    const hissing = new AudioBufferSourceNode(offline, { buffer: hiss });
    hissing.connect(new GainNode(offline, { gain: 0.024 })).connect(offline.destination);
    hissing.start(0);
    const clunk = (at: number, strength: number) => {
      const n = Math.round(rate * 0.06);
      const buffer = offline.createBuffer(1, n, rate);
      const d = buffer.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (rate * 0.008)) * strength;
      const source = new AudioBufferSourceNode(offline, { buffer });
      source.connect(offline.destination);
      source.start(at);
    };
    clunk(0.05, 0.5);
    let at = lead;
    for (const { data, gap, click } of parts) {
      if (click) {
        clunk(at, 0.25);
        at += 0.25;
      }
      const buffer = offline.createBuffer(1, data.length, rate);
      buffer.copyToChannel(data, 0);
      const source = new AudioBufferSourceNode(offline, { buffer });
      source.connect(band);
      source.start(at);
      at += data.length / rate + gap;
    }
    clunk(at + 0.3, 0.6);
    const out = (await offline.startRendering()).getChannelData(0);
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    const scale = peak > 0 ? 0.9 / peak : 1;
    // 16-bit mono WAV, which anything plays.
    const bytes = new DataView(new ArrayBuffer(44 + out.length * 2));
    const text = (offset: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(offset + i, c.charCodeAt(0)));
    text(0, "RIFF");
    bytes.setUint32(4, 36 + out.length * 2, true);
    text(8, "WAVEfmt ");
    bytes.setUint32(16, 16, true);
    bytes.setUint16(20, 1, true);
    bytes.setUint16(22, 1, true);
    bytes.setUint32(24, rate, true);
    bytes.setUint32(28, rate * 2, true);
    bytes.setUint16(32, 2, true);
    bytes.setUint16(34, 16, true);
    text(36, "data");
    bytes.setUint32(40, out.length * 2, true);
    out.forEach((v, i) => bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v * scale)) * 32767, true));
    return new Blob([bytes.buffer], { type: "audio/wav" });
  }

  /** A line on a tape in the player's voice: theirs, how unevenly they said it, or with `slips` the ghost's copy of it. */
  tapeVoice(line: string, duration: number, uneven: number, slips?: Slips): Spoken {
    return this.sayUntilCut(line, slips ? { ...mimicked(this.copied), slips } : { ...this.copied, uneven }, TAPE_VOLUME, duration);
  }

  /** Whoever rang dispatch, on dispatch's tape: an old neighbour, or somebody at a payphone. Nothing like the officer. */
  callerVoice(line: string, duration: number, isOld: boolean): Spoken {
    return this.sayUntilCut(line, isOld ? { ...THROATS.unit1, size: 1.1, pitch: 196, fillers: 0.6, uneven: 0.6 } : { ...THROATS.unit2, pitch: 118, fillers: 0.5 }, 0.8, duration);
  }

  /** The ghost's speech over the walkie-talkie: anything, if it isn't to be made out, or `line` in the player's voice, with `slips` if it's to give itself away as it did before. */
  lineVoice(duration: number, line?: string, slips?: Slips, unclear?: string): Spoken {
    const copied = () => ({ ...mimicked(this.copied), rough: 0.4, ...(slips && { slips }) });
    return this.sayUntilCut(line ?? unclear ?? this.whispered(), line ? copied() : THROATS.line, 0.85, duration);
  }

  /** It may take longer than it's given: a mouth only goes so fast. */
  private sayUntilCut(line: string, throat: Throat, volume: number, duration: number, into: AudioNode = this.walkie): Spoken {
    const level = new GainNode(this.ctx);
    level.connect(into);
    const seconds = this.say(level, line, throat, volume, duration);
    return { seconds, cut: () => void level.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015) };
  }

  /**
   * Each said once before any comes again, and never the same twice running, as from a bag. Still one draw on the seeded stream
   * each, as it always was: which it is decides how long it takes, and that's part of play.
   */
  private whispered() {
    const pick = Math.random();
    if (!this.unwhispered.length) this.unwhispered = WHISPERED.map((_, i) => i).filter((i) => i !== this.lastWhispered);
    const [i] = this.unwhispered.splice(Math.floor(pick * this.unwhispered.length), 1);
    this.lastWhispered = i;
    return WHISPERED[i];
  }

  /** `strength` 0..1. Lub, and dub: the second shorter, a little higher and tighter, as a valve shutting is. */
  heartbeat(strength: number) {
    const t = this.ctx.currentTime;
    this.beat(t, 85, 45, 0.16, 0.5 * strength);
    // What of it there is on small speakers.
    this.burst(this.master, 0.1, 190, 0.5 * strength, 0.014);
    this.beat(t + 0.22, 72, 52, 0.13, 0.36 * strength);
  }

  /**
   * One beat, felt more than heard: a sine falling as it fades, and with it the same sine driven into overtones. A laptop's
   * speakers play nothing at 40 to 85 Hz, and the second beat, a bare sine, wasn't there at all on them; they do play the
   * overtones, and the ear hears the low note they belong to though it isn't there. Kept under 600 Hz, so it's still a thump
   * in the chest and not a knock at the door.
   */
  private beat(at: number, from: number, to: number, seconds: number, volume: number) {
    const osc = new OscillatorNode(this.ctx, { frequency: from });
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
    const shape = new GainNode(this.ctx, { gain: 0 });
    shape.gain.setValueAtTime(0, at);
    shape.gain.linearRampToValueAtTime(1, at + 0.008);
    shape.gain.setTargetAtTime(0, at + 0.025, seconds / 4.5);
    osc.connect(shape);
    shape.connect(new GainNode(this.ctx, { gain: volume })).connect(this.master);
    const overtones = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 600, Q: 0.6 });
    shape
      .connect(new WaveShaperNode(this.ctx, { curve: THUMPED }))
      .connect(new BiquadFilterNode(this.ctx, { type: "highpass", frequency: 120, Q: 0.6 }))
      .connect(overtones)
      .connect(new GainNode(this.ctx, { gain: OVERTONES * volume }))
      .connect(this.master);
    osc.start(at);
    osc.stop(at + seconds + 0.25);
  }

  /** Something trying a handle that's held. */
  rattle(at: Vector3) {
    this.play("doorRattle", this.at(at), { pitch: this.voiceOf(at) });
    this.onLoud(at, 0.6, 0.4);
  }

  /**
   * A watch on it, ticking (`person.ts`): only heard close to, a tiny bright click, the tock a little duller than the tick, and
   * so quiet that the player's own breathing hides it.
   */
  watchTick(at: Vector3, isTock: boolean) {
    const out = this.at(at, 0.3);
    // Not by the seeded stream play shares: a tick every half second would change everything else it rolls.
    this.burst(out, 0.005, isTock ? 4200 : 5600, 0.16, 0.0005, this.loose());
  }

  /** A fuse pulled from the board, or pushed back in (`fuses.ts`). */
  fuse(at: Vector3) {
    this.play("fuse", this.at(at));
  }

  /** A tongue, off the roof of a mouth. */
  tick(at: Vector3) {
    const out = this.at(at, 0.5);
    // A clock's tick, 7 dB down from where it peaked as high as a slammed door.
    this.burst(out, 0.018, 2600, 1.15, 0.001);
    this.burst(out, 0.05, 900, 0.5, 0.002);
  }

  /** Each door or stretch of wall has its own, as a door's hinges do: knocked on in one place, the whole house was one panel. */
  knock(at: Vector3) {
    this.play("knock", this.at(at), { strength: 0.8 + 0.4 * Math.random(), pitch: this.voiceOf(at) });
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

  /** The frame of the house giving a little, as it cools. */
  timber(at: Vector3) {
    this.play("timber", this.at(at), { strength: 0.6 + 0.6 * Math.random() });
  }

  /** A pane loose in its frame, in a gust. Each window's own. */
  paneRattle(at: Vector3) {
    this.play("paneRattle", this.at(at), { strength: 0.7 + 0.5 * Math.random(), pitch: this.voiceOf(at) });
  }

  /** A blow, and somebody going down. */
  struck(at: Vector3) {
    this.play("struck", this.at(at));
  }

  bodyFall(at: Vector3) {
    this.play("bodyFall", this.at(at));
    this.onLoud(at, 0.6, 0.6);
  }

  /** Under the breath, and somebody else a little behind it. Returns how long it lasts. */
  whisper(at: Vector3, line = this.whispered(), under = this.whispered(), lag = 0.5 + 0.2 * Math.random()) {
    const out = this.at(at);
    this.play("ghostIn", out, { strength: 0.22 });
    const seconds = this.say(out, line, THROATS.whisper, 0.36, undefined, 0.5);
    this.say(out, under, THROATS.under, 0.13, undefined, lag);
    return seconds + 0.6;
  }

  /** Nails, drawn down the inside of a wall. Returns how long it lasts. */
  scratch(at: Vector3) {
    return this.play("nails", this.at(at));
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

  servantBell(at: Vector3) {
    this.play("servantBell", this.at(at), { strength: 0.8 + 0.2 * Math.random() });
  }

  /** The garage's car's horn (`garageCar.ts`): a tap, or held down by nobody. */
  horn(at: Vector3, long = false) {
    this.play(long ? "hornLong" : "horn", this.at(at));
  }

  /** A key swinging on its hook, at the motel's board. */
  hookKeys(at: Vector3) {
    this.play("hookKeys", this.at(at), { strength: 0.8 + 0.2 * Math.random() });
  }

  /** A drop landing in water. */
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
    osc.frequency.setValueAtTime(hum, t).linearRampToValueAtTime(hum * 1.06, t + seconds);
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 900, Q: 1.5 });
    filter.frequency.setValueAtTime(900, t).linearRampToValueAtTime(2600, t + seconds);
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

  /** Cloth brushed past: the same as a curtain drawn, but soft and short, as a sleeve against it would be. */
  rustle(at: Vector3) {
    this.play("curtain", this.at(at), { strength: 0.28, pitch: 1.3 });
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
    wind.start(0, Math.random() * this.noise.duration);
    drift.start();
    const stop = (after = 0) => {
      const t = this.ctx.currentTime + after;
      level.gain.setTargetAtTime(0, t, 0.1);
      wind.stop(t + 1);
      drift.stop(t + 1);
      voice.expires = t + 1;
    };
    if (this.speaker) stop(REPLAYED);
    return () => stop();
  }

  /**
   * Something at the motel that goes on till it's stopped: a television's static, the ice machine's compressor, the sign's
   * tubes. Returns how to stop it.
   */
  startDrone(at: Vector3, kind: "static" | "hum" | "buzz") {
    const { ctx } = this;
    const { input, voice } = this.voiceAt(at, Infinity);
    const level = new GainNode(ctx, { gain: 0 });
    level.connect(input);
    const noise = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const mains = new OscillatorNode(ctx, { type: "sawtooth", frequency: kind === "buzz" ? 120 : 60 });
    const through = (from: AudioNode, type: BiquadFilterType, frequency: number, gain: number, Q = 0.7) =>
      from.connect(new BiquadFilterNode(ctx, { type, frequency, Q })).connect(new GainNode(ctx, { gain })).connect(level);
    if (kind === "static") {
      through(noise, "highpass", 1800, 0.5);
      through(mains, "lowpass", 300, 0.06);
    } else if (kind === "hum") {
      through(noise, "lowpass", 260, 0.5);
      through(mains, "lowpass", 190, 0.5);
    } else {
      through(noise, "bandpass", 4200, 0.05, 1.5);
      through(mains, "bandpass", 1900, 0.2, 0.6);
      through(mains, "lowpass", 400, 0.2);
    }
    level.gain.setTargetAtTime({ static: 0.2, hum: 0.26, buzz: 0.3 }[kind], ctx.currentTime, 0.08);
    noise.start(0, Math.random() * this.noise.duration);
    mains.start();
    const stop = (after = 0) => {
      const t = ctx.currentTime + after;
      level.gain.setTargetAtTime(0, t, 0.05);
      noise.stop(t + 0.5);
      mains.stop(t + 0.5);
      voice.expires = t + 1;
    };
    if (this.speaker) stop(REPLAYED);
    return () => stop();
  }

  /** A car on the road past the motel, coming and going over this many seconds. */
  carPass(at: Vector3, seconds: number) {
    const { ctx } = this;
    const t = ctx.currentTime;
    const { input } = this.voiceAt(at, seconds + 1);
    const tyres = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const road = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 300, Q: 0.6 });
    road.frequency.setTargetAtTime(900, t, seconds * 0.25);
    road.frequency.setTargetAtTime(240, t + seconds * 0.5, seconds * 0.2);
    const engine = new OscillatorNode(ctx, { type: "sawtooth", frequency: 92 });
    engine.frequency.setTargetAtTime(78, t + seconds * 0.5, seconds * 0.15);
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setTargetAtTime(0.5, t, seconds * 0.22);
    level.gain.setTargetAtTime(0, t + seconds * 0.5, seconds * 0.16);
    tyres.connect(road).connect(level).connect(input);
    engine.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 210 })).connect(new GainNode(ctx, { gain: 0.35 })).connect(level);
    tyres.start(0, Math.random() * this.noise.duration);
    engine.start();
    tyres.stop(t + seconds + 0.5);
    engine.stop(t + seconds + 0.5);
  }

  /**
   * Pulling up (`ride.ts`): `seconds` of tyres rolling slower over grit, crackles thinning out to nothing, then the handbrake's
   * ratchet. On the highway the indicator's relay too, ticking under the dash as they pull over. By chances of its own.
   */
  pullUp(at: Vector3, seconds: number, hasIndicator: boolean) {
    const { ctx } = this;
    const t = ctx.currentTime;
    const { input } = this.voiceAt(at, seconds + 1.5);
    const grit = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1300, Q: 0.6 });
    grit.connect(input);
    const tap = (when: number, peak: number, long: number, into: AudioNode) => {
      const src = new AudioBufferSourceNode(ctx, { buffer: this.noise });
      const level = new GainNode(ctx, { gain: 0.0001 });
      level.gain.setValueAtTime(0.0001, when);
      level.gain.exponentialRampToValueAtTime(peak, when + 0.002);
      level.gain.exponentialRampToValueAtTime(0.0001, when + long);
      src.connect(level).connect(into);
      src.start(when, this.loose() * (this.noise.duration - 0.1));
      src.stop(when + long + 0.01);
    };
    for (let s = 0; s < seconds; ) {
      const left = 1 - s / seconds;
      tap(t + s, 0.03 + 0.12 * left * this.loose(), 0.025, grit);
      s += 0.015 + (0.05 * this.loose()) / (0.25 + left);
    }
    const click = new BiquadFilterNode(ctx, { type: "highpass", frequency: 1800 });
    click.connect(input);
    for (let i = 0; i < 7; i++) tap(t + seconds + 0.15 + i * (0.045 + 0.01 * i), 0.22, 0.012, click);
    if (hasIndicator) for (let s = 0; s < seconds; s += 0.36) tap(t + s, s % 0.72 < 0.36 ? 0.3 : 0.2, 0.015, click);
  }

  /** Ice let go into the machine's bin: a handful of cubes, one after another. */
  iceDrop(at: Vector3) {
    const { ctx } = this;
    const input = this.at(at, 2);
    let t = ctx.currentTime;
    const cubes = 7 + Math.floor(Math.random() * 6);
    for (let i = 0; i < cubes; i++) {
      t += 0.02 + Math.random() * 0.11;
      const cube = new AudioBufferSourceNode(ctx, { buffer: this.noise, playbackRate: 0.7 + Math.random() * 0.8 });
      const level = new GainNode(ctx, { gain: 0 });
      level.gain.setValueAtTime(0.25 + Math.random() * 0.3, t);
      level.gain.setTargetAtTime(0, t, 0.012 + Math.random() * 0.02);
      cube.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1400 + Math.random() * 2600, Q: 2.5 })).connect(level).connect(input);
      cube.start(t, Math.random() * (this.noise.duration - 0.5));
      cube.stop(t + 0.25);
    }
    this.onLoud(at, 0.7, 1);
  }

  /** A car starting, and idling there. It can be followed as it drives off. Not taped: it's parked too far out for a recorder. */
  startEngine(at: Vector3, isRunning = false) {
    const t = this.ctx.currentTime;
    const { input, voice } = this.voiceAt(at, Infinity);
    const low = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 170, Q: 1.1 });
    const level = new GainNode(this.ctx, { gain: 0 });
    // The starter, and then it catches. Not when it's been going all along (`ride.ts`).
    const cranks = isRunning ? 0 : 0.9;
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

  /**
   * What goes with a sighting that's looked at, sometimes (2026-12-01): under a second, where the sting is two or three, and
   * nothing like it, so the sting still means being found. Three of them, never the same one twice running: a bow that yelps and
   * is lifted off, wood on the strings with a thump under it, and a breath drawn in that stops. Not within `JOLT_APART` of the
   * last one or of a sting, unless it's `sure`: heard at every other peek it would be a doorbell.
   */
  jolt(volume = 1, sure = false) {
    if (!this.stings) return;
    const t = this.ctx.currentTime;
    if (!sure && t - this.stungAt < JOLT_APART) return;
    this.stungAt = t;
    const kinds = [0, 1, 2].filter((k) => k !== this.lastJolt);
    const kind = (this.lastJolt = kinds[Math.floor(Math.random() * kinds.length)]);
    const hall = new GainNode(this.ctx, { gain: 0.5 });
    hall.connect(this.spaces.hall);
    if (kind === 0) {
      // Two notes a semitone apart, high, pressed sharp as they sound, and lifted off.
      const lasts = 0.2 + 0.14 * Math.random();
      const base = 1150 + 500 * Math.random();
      const out = new GainNode(this.ctx, { gain: 0 });
      out.gain.setValueAtTime(0, t).linearRampToValueAtTime(0.2 * volume, t + 0.03);
      out.gain.setTargetAtTime(0, t + lasts, 0.045);
      const bowed = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: base * 1.3, Q: 0.9 });
      bowed.connect(out).connect(this.master);
      out.connect(hall);
      for (const [i, frequency] of [base, base * 2 ** (1 / 12), base / 2].entries()) {
        const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency, detune: 10 * (Math.random() - 0.5) });
        osc.frequency.setValueAtTime(frequency, t).linearRampToValueAtTime(frequency * 1.045, t + lasts);
        osc.connect(new GainNode(this.ctx, { gain: i === 2 ? 0.45 : 1 })).connect(new StereoPannerNode(this.ctx, { pan: [-0.4, 0.4, 0][i] })).connect(bowed);
        osc.start(t);
        osc.stop(t + lasts + 0.4);
      }
    } else if (kind === 1) {
      // The wood of the bow on the strings, and something heavy under it.
      this.burst(this.master, 0.06, 2600 + 1400 * Math.random(), 0.5 * volume, 0.002);
      this.burst(hall, 0.06, 3000, 0.4 * volume, 0.002);
      this.drop(this.master, 120 + 40 * Math.random(), 42, 0.5, 0.6 * volume);
      const ring = new OscillatorNode(this.ctx, { frequency: 2000 + 700 * Math.random() });
      ring.connect(this.fade(0.035 * volume, 0.8, 0.004)).connect(hall);
      ring.start(t);
      ring.stop(t + 0.8);
    } else {
      // A breath drawn in, sharper as it goes, cut off: and where it stops, a low string.
      const lasts = 0.3 + 0.14 * Math.random();
      const breath = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
      const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 500, Q: 1.6 });
      tone.frequency.setValueAtTime(500, t).exponentialRampToValueAtTime(3000 + 900 * Math.random(), t + lasts);
      const drawn = new GainNode(this.ctx, { gain: 0.0001 });
      drawn.gain.setValueAtTime(0.004, t).exponentialRampToValueAtTime(0.55 * volume, t + lasts);
      drawn.gain.setTargetAtTime(0, t + lasts, 0.012);
      breath.connect(tone).connect(drawn).connect(this.master);
      drawn.connect(hall);
      breath.start(t, Math.random() * this.noise.duration);
      breath.stop(t + lasts + 0.2);
      const low = new OscillatorNode(this.ctx, { type: "triangle", frequency: 62 + 14 * Math.random() });
      const struck = new GainNode(this.ctx, { gain: 0 });
      struck.gain.setValueAtTime(0, t + lasts).linearRampToValueAtTime(0.4 * volume, t + lasts + 0.008);
      struck.gain.setTargetAtTime(0, t + lasts + 0.05, 0.16);
      low.connect(struck).connect(this.master);
      low.start(t + lasts);
      low.stop(t + lasts + 0.9);
    }
  }

  /**
   * All of it at once, and then strings that take a while to let go. Never the same chord, and it goes up as often as down.
   * Never the same length either: everything after the hit is drawn out by `s`, mostly toward the short end, where it
   * jolts and is gone rather than hanging about.
   */
  sting(volume = 1) {
    if (!this.stings) return;
    const t = this.ctx.currentTime;
    this.stungAt = t;
    const s = 0.65 + 0.25 * Math.random() ** 1.5;
    const lasts = 2.8 * s;
    // Bows bitten into, and let up.
    // Bright for most of a second: let up at once, it read as a thud rather than a shriek.
    const pressed = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 9000, Q: 0.6 });
    pressed.frequency.setTargetAtTime(3400, t + 0.6 * s, 0.4 * s);
    const out = new GainNode(this.ctx, { gain: 0 });
    out.gain.setValueAtTime(0, t).linearRampToValueAtTime(volume, t + 0.006);
    out.gain.setTargetAtTime(0.75 * volume, t + 0.1 * s, 0.25 * s);
    out.gain.setTargetAtTime(0, t + 1.1 * s, 0.45 * s);
    pressed.connect(out).connect(this.master);
    out.connect(new GainNode(this.ctx, { gain: 0.6 })).connect(this.spaces.hall);
    const base = 208 + 50 * Math.random();
    const cluster = STINGS[Math.floor(Math.random() * STINGS.length)];
    const glide = Math.random() < 0.5 ? 0.93 : 1.05;
    for (const [i, semitones] of cluster.entries()) {
      const frequency = base * 2 ** (semitones / 12);
      const bow = new GainNode(this.ctx, { gain: 0.13 });
      // Steady as it hits, and shaking after.
      const shakes = new OscillatorNode(this.ctx, { frequency: 9 + 5 * Math.random() });
      const shaking = new GainNode(this.ctx, { gain: 0 });
      shaking.gain.setTargetAtTime(0.06, t + 0.2 * s, 0.3 * s);
      shakes.connect(shaking).connect(bow.gain);
      bow.connect(new StereoPannerNode(this.ctx, { pan: (i / (cluster.length - 1) - 0.5) * 1.3 })).connect(pressed);
      for (const detune of [-11, 9]) {
        const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency, detune: detune + 12 * (Math.random() - 0.5) });
        osc.frequency.setValueAtTime(frequency, t).linearRampToValueAtTime(frequency * glide, t + lasts);
        osc.connect(bow);
        osc.start(t);
        osc.stop(t + lasts);
      }
      shakes.start(t);
      shakes.stop(t + lasts);
    }
    // A semitone grinding near 1 kHz, above the chord and around its filter, where the ear is sharpest. Without it the
    // chord could land low and the hit was all body and no edge.
    const shriek = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 7000, Q: 0.5 });
    shriek.connect(this.fade(0.16 * volume, 1.6 * s, 0.004)).connect(out);
    const high = 940 + 120 * Math.random();
    for (const [i, frequency] of [high, high * 2 ** (1 / 12)].entries()) {
      const osc = new OscillatorNode(this.ctx, { type: "sawtooth", frequency, detune: 6 * (Math.random() - 0.5) });
      osc.frequency.setValueAtTime(frequency, t).linearRampToValueAtTime(frequency * glide, t + lasts);
      osc.connect(new StereoPannerNode(this.ctx, { pan: i ? 0.35 : -0.35 })).connect(shriek);
      osc.start(t);
      osc.stop(t + 1.7 * s);
    }
    // Dragged across the strings, either way.
    const scrape = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const [from, to] = Math.random() < 0.5 ? [1800 + 1500 * Math.random(), 700] : [900, 2600 + 900 * Math.random()];
    const tone = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: from, Q: 2.5 });
    tone.frequency.setValueAtTime(from, t).linearRampToValueAtTime(to, t + 0.7 * s);
    scrape.connect(tone).connect(this.fade(0.7 * volume, 0.9 * s, 0.006)).connect(this.master);
    scrape.start(t, Math.random() * this.noise.duration);
    scrape.stop(t + 0.9 * s);
    // Made at full length, so let go of sooner, ending where the rest does.
    const strings = new GainNode(this.ctx, { gain: 1 });
    strings.gain.setValueAtTime(1, t + 0.1 + 1.9 * s).linearRampToValueAtTime(0, t + 0.1 + 2.8 * s);
    strings.connect(this.master);
    this.play("strings", strings, { strength: 0.5 * volume, wait: 0.1 });
    // Under the rest, not over it: louder, the limiter pulled the shriek down with it.
    this.drop(this.master, 95 + 30 * Math.random(), 30, 1.2 * s, 0.55 * volume);
  }

  /**
   * How hard it's raining and blowing, 0..1, how much of that gets in to where the player is, and how near they are to
   * windows it beats on. Only a little louder than a clear night: it goes on for the whole visit. The rain is kept above
   * the wind and the music, where there's little else.
   */
  setWeather(rain: number, wind: number, exposure: number, glass: number) {
    const { ease: set } = this;
    set(this.weather.rain.gain, 0.098 * rain * (0.35 + 0.65 * exposure), 0.3);
    set(this.weather.rainTone.frequency, 900 + 4100 * exposure, 0.3);
    // Drops on the roof, which are only made out from under it.
    set(this.weather.roof.gain, exposure < 1 ? 0.07 * rain : 0, 0.3);
    set(this.weather.glass.gain, 0.095 * rain * glass, 0.3);
    const night = exposure === 1 ? 1 : 0.2 * exposure;
    set(this.crickets.gain, this.insects ? 0.14 * night * Math.max(0, 1 - 2.5 * rain) * (1 - 0.6 * wind) : 0, 1.2);
    set(this.weather.wind.gain, 0.0432 * (1 + 0.9 * wind * (0.5 + 0.5 * exposure)), 0.5);
    set(this.weather.howl.gain, 0.2 * wind ** 2 * (0.45 + 0.55 * exposure), 1.2);
  }

  /**
   * `power` 0..1: a distant roll up to a crack overhead. `exposure` as for the weather. The seeded stream is drawn on as it
   * always was (a storm is part of play); all that's been added to it is by a chance of its own.
   */
  thunder(power: number, exposure: number) {
    const muffle = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 90 + 1510 * exposure });
    muffle.connect(this.storm);
    const { loose: chance } = this;
    let crack: BiquadFilterNode | null = null;
    if (power > 0.6) {
      // Overhead, it cracks: so much of a crack is high that walls leave more of it than of a far roll, and through the same
      // filter as the roll it was only ever a thud.
      crack = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 700 + 6300 * exposure, Q: 0.5 });
      crack.connect(this.storm);
      this.burst(crack, 0.5, 3500, 0.9 * power, 0.01);
      this.rip(crack, (power - 0.6) / 0.4, power);
    }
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
    roll.start(t, Math.random() * this.noise.duration);
    roll.stop(t + length + 1.5);
    // And the rest of the bolt, heard from further along it: rolls one after another, each lower or higher, from its own side,
    // fewer the further off it is and coming later. One roll, it was the same far grumble every time.
    let ends = { at: t + length + 1.5, source: roll };
    let from = 0.6 + 1.4 * chance() + 1.5 * (1 - power);
    for (let n = Math.floor((1 + 2.5 * power) * chance()); n >= 0; n--) {
      const lasts = 2 + 3.5 * chance();
      const source = this.rumble(muffle, t + from, lasts, power * (0.45 + 0.45 * chance()), 70 + 160 * chance() * (0.5 + power), 0.7 * (2 * chance() - 1));
      if (t + from + lasts + 1.5 > ends.at) ends = { at: t + from + lasts + 1.5, source };
      from += 1 + 2.5 * chance();
    }
    ends.source.onended = () => {
      muffle.disconnect();
      crack?.disconnect();
    };
  }

  /** A run of snaps tearing through the air, `near` 0..1, the first and hardest of a crack overhead. */
  private rip(out: AudioNode, near: number, power: number) {
    const { loose: chance } = this;
    const t = this.ctx.currentTime;
    const rip = new AudioBufferSourceNode(this.ctx, { buffer: this.noise });
    const snaps = new GainNode(this.ctx, { gain: 0 });
    rip.connect(new BiquadFilterNode(this.ctx, { type: "highpass", frequency: 900, Q: 0.5 })).connect(snaps).connect(out);
    let s = 0;
    const count = 5 + Math.floor(9 * near * chance());
    for (let n = 0; n < count; n++) {
      s += 0.008 + 0.045 * chance() * (1 + (2 * n) / count);
      snaps.gain.setValueAtTime(0.8 * power * (1 - (0.6 * n) / count) * (0.5 + 0.5 * chance()), t + s);
      snaps.gain.setTargetAtTime(0, t + s + 0.002, 0.005 + 0.012 * chance());
    }
    rip.start(t, chance() * (this.noise.duration - 1));
    rip.stop(t + s + 0.2);
  }

  /** One roll of thunder: swelling, uneven, and dying away. Returns what to wait on for its end. */
  private rumble(out: AudioNode, at: number, seconds: number, strength: number, top: number, pan: number) {
    const { loose: chance } = this;
    const roll = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const level = new GainNode(this.ctx, { gain: 0 });
    level.gain.setTargetAtTime(strength * (0.6 + 0.4 * chance()), at, 0.25 + 0.4 * chance());
    for (let s = 0.4; s < seconds - 0.6; s += 0.15 + 0.5 * chance()) level.gain.setTargetAtTime(1.3 * strength * (0.25 + 0.75 * chance()) * (1 - s / seconds), at + s, 0.12);
    level.gain.setTargetAtTime(0, at + seconds - 0.6, 0.4);
    roll.connect(new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: top, Q: 0.7 })).connect(level).connect(new StereoPannerNode(this.ctx, { pan })).connect(out);
    roll.start(at, chance() * this.noise.duration);
    roll.stop(at + seconds + 1.5);
    return roll;
  }

  /**
   * Looped, through a filter, silent until it's turned up. Every take at once, each its own share coming and going, slower
   * than any of them goes round and none in step: what one take does again comes back over a different mix every time.
   */
  private loop(takes: AudioBuffer[], frequency: number, ...cycles: number[]) {
    const tone = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency, Q: 0.4 });
    const level = new GainNode(this.ctx, { gain: 0 });
    tone.connect(level).connect(this.outside);
    takes.forEach((buffer, i) => {
      const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
      const share = new GainNode(this.ctx, { gain: 0.72 });
      this.wanders(share.gain, 0.28, cycles[i], cycles[i] * 1.618);
      source.connect(share).connect(tone);
      source.start(0, this.loose() * buffer.duration);
    });
    return { tone, level };
  }

  /** Comes and goes, and never the same way twice: none of these keep time with each other. */
  private wanders(param: AudioParam, by: number, ...cycles: number[]) {
    for (const seconds of cycles) {
      const turn = new OscillatorNode(this.ctx, { frequency: 1 / seconds });
      turn.connect(new GainNode(this.ctx, { gain: by / cycles.length })).connect(param);
      turn.start(this.ctx.currentTime);
    }
  }

  private startAmbience() {
    const wind = new AudioBufferSourceNode(this.ctx, { buffer: this.wide, loop: true });
    const filter = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency: 330, Q: 1.6 });
    this.wanders(filter.frequency, 170, 14.3, 6.1, 23.7);
    const level = new GainNode(this.ctx, { gain: 0.0432 });
    wind.connect(filter).connect(level).connect(this.windGate).connect(this.outside);
    // Around the eaves, once it's up.
    const howl = new GainNode(this.ctx, { gain: 0 });
    for (const [frequency, side] of [[410, -0.5], [545, 0.45]]) {
      const eave = new BiquadFilterNode(this.ctx, { type: "bandpass", frequency, Q: 24 });
      this.wanders(eave.frequency, 120, 7.9 + side, 17.3, 4.7);
      const comes = new GainNode(this.ctx, { gain: 0.4 });
      this.wanders(comes.gain, 0.5, 9.7 - side, 21.1, 5.3);
      wind.connect(eave).connect(comes).connect(new StereoPannerNode(this.ctx, { pan: side })).connect(howl);
    }
    howl.connect(this.windGate);
    wind.start();
    // The other side of each take is the same half a turn on, which nobody could tell from another rain. Two takes of each, of
    // lengths that never line up (`loop`): one take, with that, was the same seven seconds in both ears, a loop anybody waiting
    // in the dark would catch. Made at a lower rate, which is all there is under the filters they go through.
    const takes = (on: Parameters<typeof samples.rainfall>[0], rate: number, lengths: number[]) => {
      samples.setRate(rate);
      const made = lengths.map((seconds) => {
        const fall = samples.rainfall(on, seconds);
        const half = fall.length >> 1;
        const other = fall.slice();
        other.set(fall.subarray(half), 0);
        other.set(fall.subarray(0, half), fall.length - half);
        return this.bufferOf([fall, other], rate);
      });
      samples.setRate(this.ctx.sampleRate);
      return made;
    };
    const rain = this.loop(takes("ground", 32000, [7.3, 9.7]), 3000, 19.3, 27.1);
    const roof = this.loop(takes("roof", TAKES_RATE, [8.1, 6.7]), 2400, 23.9, 15.7);
    const glass = this.loop(takes("glass", TAKES_RATE, [5.9, 8.9]), 4200, 13.3, 21.7);
    this.weather = { rain: rain.level, rainTone: rain.tone, roof: roof.level, glass: glass.level, wind: level, howl };
  }

  private startCrickets() {
    const buffer = this.bufferOf([samples.crickets(), samples.crickets()]);
    const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
    const level = new GainNode(this.ctx, { gain: 0 });
    source.connect(level).connect(this.cricketsGate).connect(this.outside);
    source.start();
    return level;
  }

  /** Everything that's always there stops, and comes back little by little, or as fast as `back` says (a time constant). */
  hush(seconds: number, back = 2) {
    const t = this.ctx.currentTime;
    // A longer one already going on isn't cut short.
    if (t + seconds < this.hushedUntil) return;
    this.hushedUntil = t + seconds;
    for (const { gain } of [this.bed, this.stormHushed]) {
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(0, t, 0.12);
      // The thunder stays down for a stillness that lasts longer (`goStill`).
      gain.setTargetAtTime(1, gain === this.stormHushed.gain ? Math.max(t + seconds, this.stillUntil) : t + seconds, back);
    }
  }

  /** When the stillness before it looks for them ends (`goStill`). */
  private stillUntil = 0;

  /**
   * The quiet before it looks for them, for `seconds` (2026-12-08). `hush` took the music and everything outside to nothing in a
   * third of a second, so the outside thinning a step at a time (`thin`, `omen.ts`) was never heard: a switch. Now nothing goes
   * evenly. The crickets stop dead, as they do when something's near; the music stops moving and sags out of tune before it
   * fades; the wind drops a few seconds on. A change that's plain, and not a cut. Back by itself after, as `hush` was: the
   * crickets go on under what's held down meanwhile, and are let back last when it's let go (`hold`).
   */
  goStill(seconds: number) {
    const t = this.ctx.currentTime;
    const { cricketsGate, windGate, stormHushed } = this;
    for (const { gain } of [cricketsGate, windGate, stormHushed]) gain.cancelScheduledValues(t);
    this.stillUntil = t + seconds;
    cricketsGate.gain.setTargetAtTime(0, t, CRICKETS_STOP);
    // Not if a spiteful one has kept them out for good (`hold`).
    if (!this.cricketsWithheld) cricketsGate.gain.setTargetAtTime(1, t + seconds, 3);
    windGate.gain.setTargetAtTime(WIND_DROPS, t + seconds * 0.3, 1.2);
    windGate.gain.setTargetAtTime(1, t + seconds, 3);
    stormHushed.gain.setTargetAtTime(0, t, 0.8);
    // Nor before a hush that's still going on (`hush`).
    const back = Math.max(t + seconds, this.hushedUntil);
    if (Number.isFinite(back)) stormHushed.gain.setTargetAtTime(1, back, 2);
    this.score.still(seconds);
  }

  /**
   * Only what's outside, for as long as it's kept up, and not all the way. Let go, it comes back slowly, and the crickets last of
   * all (`CRICKETS_LATE`), unless `crickets` is false: a spiteful one pretending it's done lets the rest come back, never them.
   */
  hold(quiet: boolean, crickets = true) {
    const t = this.ctx.currentTime;
    const { gain } = this.cricketsGate;
    // Held down, the crickets can't be heard go: they're taken out under it so that they're the last thing back. Kept out
    // before, they're still out, whether or not the rest was held down since.
    if (!quiet && (this.isThinned || this.cricketsWithheld)) {
      gain.cancelScheduledValues(t);
      gain.setValueAtTime(0, t);
      if (crickets) gain.setTargetAtTime(1, t + CRICKETS_LATE, 2.5);
      this.cricketsWithheld = !crickets;
    }
    this.thin(quiet ? 0.06 : 1, quiet ? 1.2 : 3);
  }

  /**
   * Only what's outside, down to `level` of itself, over about `seconds` (a time constant): the house going quiet on them a step at
   * a time, so that the silence before it looks is something that comes, not something switched (2026-12-05).
   */
  thin(level: number, seconds = 1.6) {
    const t = this.ctx.currentTime;
    this.isThinned = level < 0.5;
    for (const { gain } of [this.outside, this.storm]) {
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(level, t, seconds);
    }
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
    filter.connect(volume).connect(panner).connect(stereo).connect(this.cover.tone);
    const space = this.spaceAt(p);
    const wet = new GainNode(this.ctx, { gain: 0 });
    volume.connect(wet);
    if (space) wet.connect(this.spaces[space]);
    // From somewhere else, the room they're in answers it too, whichever that is by now. From outside as well: it comes in.
    const answer = new GainNode(this.ctx, { gain: ANSWERS });
    wet.connect(answer);
    let answering: Space | null = null;
    const answerFrom = (here: Space | null) => {
      const now = here !== space ? here : null;
      if (now === answering) return;
      answer.disconnect();
      if (now) answer.connect(this.spaces[now]);
      answering = now;
    };

    // Moves play out over several frames, since jumps would click.
    const { ease: set } = this;
    const voice: Voice = {
      at: p.clone(),
      expires: this.ctx.currentTime + lifetime,
      apply: ({ from, loss, dull, distance }, pan, smoothing, behind) => {
        answerFrom(this.earSpace);
        set(wet.gain, (space ? ECHOES[space].wet : COMES_IN) / (1 + WET_FADES * Math.max(0, distance - 1)), smoothing);
        // The head is in the way of what's behind: duller and a little quieter, which carries on speakers too.
        set(filter.frequency, (300 + 19700 * Math.exp(-DULLS * dull)) * Math.exp(-AIR * Math.max(0, distance - 2)) * (1 - BEHIND_DULLS * behind), smoothing);
        set(volume.gain, Math.exp(-0.45 * loss) * (1 - BEHIND_QUIETER * behind), smoothing);
        set(panner.positionX, from.x, smoothing);
        set(panner.positionY, from.y, smoothing);
        set(panner.positionZ, -from.z, smoothing);
        set(stereo.pan, pan, smoothing);
      },
      end: () => {
        stereo.disconnect();
        wet.disconnect();
        answer.disconnect();
      },
    };
    this.place(voice, 0);
    this.voices.add(voice);
    this.following.set(filter, voice);
    return { input: filter, voice };
  }

  /**
   * The car was put somewhere else (`ride.ts`) while somebody in it was talking: what's said there goes with it. A voice is
   * placed where it began, so left alone it would go on being said back on the road, and be gone from the cabin mid-sentence.
   */
  carried(from: Vector3, to: Vector3) {
    const by = to.subtract(from);
    for (const voice of this.voices) {
      if (Vector3.DistanceSquared(voice.at, from) > 9) continue;
      voice.at.addInPlace(by);
      this.place(voice, 0);
    }
  }

  /** Placed at once, it's worked out again. Otherwise only now and then, but the way it's turned to them every time. */
  private place(voice: Voice, smoothing: number) {
    const now = performance.now() / 1000;
    if (!voice.path || smoothing === 0 || now - voice.tracedAt! >= RETRACE) {
      // To this game's own ear, not whoever's the player just now: while it's after a guest, that's their stand-in.
      voice.path = this.tracePath(voice.at, this.ear);
      voice.tracedAt = now;
    }
    const toSound = voice.path.from.subtractToRef(this.ear, this.toSound);
    const isAway = toSound.lengthSquared() > 0.01;
    if (isAway) toSound.normalize();
    const pan = isAway ? Vector3.Dot(toSound, this.right) * EXTRA_PAN : 0;
    const behind = isAway ? Math.max(0, -Vector3.Dot(toSound, this.ahead)) : 0;
    voice.apply(voice.path, pan, smoothing, behind);
  }

  /** Gain that rises over `attack` seconds, then decays to silence by `duration`. */
  private fade(peak: number, duration: number, attack: number) {
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // A ramp to nothing at all throws, and so would whatever asked for it.
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    return g;
  }

  /**
   * `from` is how far into the noise it starts, 0 to 1: chance by default, given for what mustn't draw on the seeded stream.
   * Spread over all of it, so that no two bursts open on the same stretch.
   */
  private burst(out: AudioNode, duration: number, cutoff: number, volume: number, attack = 0.005, from = Math.random()) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    src.connect(filter).connect(this.fade(volume, duration, attack)).connect(out);
    src.start(0, from * Math.max(0, this.noise.duration - duration - 0.05));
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
  return 0.095 * (1 + 0.8 * interference) * (0.75 + Math.random() * 0.25);
}
