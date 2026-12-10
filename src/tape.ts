import type { GameAudio } from "./audio";
import { slipsFor } from "./speech";
import { isFirstVisit } from "./endings";
import { learned } from "./lesson";
import { remember } from "./storage";
import { MAX_MISTAKES, type Log, type LogLine } from "./log";
import { speakingTime } from "./nerves";
import type { Call } from "./testimony";
import { vary, the } from "./vary";
import type { Reply, Walkie } from "./walkie";
import type { World } from "./world";

/** They've caught it putting a heart under its voice, once ever: it's in what the Record says they know. */
export const HEARD_IMITATION = "heardImitation";

/** Seconds the tape runs on after each line, in which the player can still disown it, and with the voice taken off it. */
const PAUSE = 2.8;
const HEART_ONLY = 5.5;
/** What the ghost learns of their heart from having it played out loud. */
const OVERHEARS = 0.05;
const BEAT = 0.9;
/** Seconds between the two thumps of a beat. */
export const SECOND_THUMP = 0.22;
/** A heart of the ghost's making: when each beat's thumps come, and the seconds from each beat to the next. */
export interface Imitation {
  name: string;
  thumps(beat: number): number[];
  gap(beat: number): number;
  /** What's wrong with it. */
  why: string[];
}

/**
 * Crude ones first. The more it has heard of the player's, the closer it gets. Always wrong in the rhythm, so that the light
 * on the radio shows it too, and always within four beats, which is about as many as a short line has.
 */
const IMITATIONS: Imitation[][] = [
  [
    {
      name: "single",
      thumps: () => [0],
      gap: () => 0.72,
      why: ["One thump at a time. That's not how a heart goes. It's out.", "That's half a heartbeat, over and over. Something's learning. Struck."],
    },
    {
      name: "triple",
      thumps: () => [0, 0.2, 0.4],
      gap: () => 1.05,
      why: ["Three to a beat. Hearts don't do three. It's out.", "It's put a heart on it, with one thump too many. Struck."],
    },
  ],
  [
    {
      name: "stalls",
      thumps: () => [0, SECOND_THUMP],
      gap: (beat) => (beat % 2 === 0 ? 0.85 : 2.4),
      why: ["It keeps stopping. You'd be on the floor. It's out. ...It's been listening to yours.", "Two beats, then nothing. It's heard a heart, and it can't keep one going. Struck."],
    },
    {
      name: "races",
      thumps: () => [0, 0.16],
      gap: (beat) => Math.max(0.36, 1.1 * 0.8 ** beat),
      why: ["Nobody's heart runs off like that. It's copying you, scared. It's out.", "That's yours, frightened, and then some. It's been close enough to hear it. Struck."],
    },
  ],
  [
    {
      name: "limps",
      thumps: () => [0, SECOND_THUMP],
      gap: (beat) => (beat % 2 === 0 ? 0.55 : 1.2),
      why: ["Short, long, short, long. That's nearly yours. It's out. Keep calm in there, it's learning from you.", "It limps. Yours doesn't. But it's had a good long listen to you. Struck."],
    },
    {
      name: "drops",
      thumps: (beat) => (beat % 3 === 1 ? [0] : [0, SECOND_THUMP]),
      gap: () => 0.9,
      why: ["It drops a thump. One more fright near it and I couldn't tell. It's out.", "Nearly. It's missing half a beat, every third. It's learned that from you, officer. Struck."],
    },
  ],
];

/** The best it could do, for how well it knows theirs. `better` is steps closer than that. */
export function imitationOf(known: number, better = 0) {
  const step = Math.min(IMITATIONS.length - 1, Math.floor(known * IMITATIONS.length) + better);
  return vary(`imitation ${step}`, IMITATIONS[step]);
}

/**
 * How much its copy of their voice gives away, 0..1, kept with the line so it's said the same way if it's played again.
 * Mostly slight. Now and then plain, and plain more often where the rest blends in: its heart near enough to theirs, or
 * their own words, which only the place gives away. Never a rule: a well hidden line can still come out nearly perfect.
 * The exception is the first it ever makes: plain, so that a new player hears the voice is off where the heart is missing,
 * and knows to listen for it later, when the heart is only theirs to check once a go.
 */
function tellOf({ call, imitated }: LogLine, world: World) {
  if (isFirstVisit && call && world.testimony.calls[0] === call) return 0.8 + 0.2 * Math.random();
  const step = imitated ? IMITATIONS.findIndex((kinds) => kinds.includes(imitated)) / (IMITATIONS.length - 1) : -1;
  const blends = (call?.forged ? 0.4 : 0) + (step >= 0 ? 0.25 + 0.35 * step : 0);
  const plain = Math.random() < 0.2 + 0.5 * blends ? 0.25 + 0.3 * Math.random() : 0;
  return Math.min(1, 0.12 + 0.4 * Math.random() + plain);
}

const IMITATED_STRENGTH = 0.75;
/** How unevenly they're heard talking, calm and frightened. What isn't alive is never uneven at all. */
export const UNEVEN = [0.4, 0.9];
/** Seconds of their own heart alone, after a mistake. */
const HEART_ALONE = 4.2;
const ANSWERS_FOR = 7;
/** It was on the statement of the 12 before, who was the player. */
const OLD = [
  "That's on the last 12's statement, word for word. I'm taking it out of there too.",
  "The last 12 signed for that one. So it wasn't them, either. Struck, both places.",
  "I've read that before. The last one put their name to it. I'm crossing it out.",
];

interface Playing {
  line: LogLine;
  nextThump: number;
  beats: number;
  hiss: ReturnType<GameAudio["openLine"]> | null;
  nextWaver: number;
  /** It came through, and wasn't all static. */
  cameThrough: boolean;
}

/** Under every line, only where dispatch is asked to take the voice off one, or not at all. */
export type Hearts = "always" | "once" | "never";

interface Hooks {
  hearts: Hearts;
  /** Shown while a line can be disowned. `canCheck` is whether the voice can still be taken off one. */
  panel(canCheck: boolean): string;
  caught?(): void;
  /** All of it has been played, or dispatch has stopped listening. */
  done(): void;
}

/**
 * Dispatch playing the player their log, which isn't all theirs. They can tell which lines are by where and when they were, by how
 * it's said, and, for one line each time, by the heart under it.
 */
export class Tape {
  private index = -1;
  private playing: Playing | null = null;
  private canObject = false;
  private stopped = false;
  private canCheck: boolean;
  /** The voice is off it, and there's only what's under it. */
  private isBare = false;
  /** It's got as far as what was said. */
  private hasSpoken = false;
  private cutVoice = () => {};
  /** Counts lines and objections, so that a line disowned late doesn't also move on by itself. */
  private turn = 0;

  constructor(
    private world: World,
    private walkie: Walkie,
    private log: Log,
    private lines: LogLine[],
    private hooks: Hooks,
  ) {
    this.canCheck = hooks.hearts === "once";
  }

  begin(intro: string) {
    this.say(intro, () => this.next());
  }

  /** Whether a line is playing, so that nothing is lost by hanging up, and one more could be added. */
  get isBetweenVerdicts() {
    return this.canObject;
  }

  add(line: LogLine) {
    this.lines.push(line);
  }

  /** Nothing more happens, whatever was about to. */
  stop() {
    this.stopped = true;
    this.stopPlaying();
    this.walkie.interrupt();
  }

  update() {
    const { playing } = this;
    const { clock } = this.world;
    if (!playing) return;
    if (playing.hiss && clock.time >= playing.nextWaver) {
      playing.hiss.waver(this.walkie.interference);
      playing.nextWaver = clock.time + 0.1 + Math.random() * 0.2;
    }
    if (clock.time < playing.nextThump || (this.hooks.hearts !== "always" && !this.isBare)) return;
    const { pulse, imitated } = playing.line;
    if (pulse) {
      this.walkie.tapeBeat(pulse.strength);
      this.after(SECOND_THUMP, () => this.playing === playing && this.walkie.tapeBeat(0.65 * pulse.strength));
      playing.nextThump = clock.time + (60 / pulse.bpm) * (0.95 + 0.1 * Math.random());
    } else if (imitated) {
      for (const at of imitated.thumps(playing.beats)) this.after(at, () => this.playing === playing && this.walkie.tapeBeat(IMITATED_STRENGTH));
      playing.nextThump = clock.time + imitated.gap(playing.beats++);
    }
  }

  object() {
    if (!this.canObject) return;
    this.turn++;
    this.stopPlaying();
    const line = this.lines[this.index];
    this.walkie.interrupt();
    const words = !this.walkie.dispatch.isOntoIt
      ? vary("object routine", ["Stop. That's not right.", "Hold on. I didn't call that in.", "No. That one's wrong. Take it out."])
      : vary("object", ["Stop. That wasn't me.", "I never said that.", "That one isn't mine.", "No. I didn't call that in."]);
    const heard = this.walkie.canSend;
    this.after(0.5, () =>
      this.walkie.officerSays(words, () => {
        if (this.stopped) return;
        if (!heard) return this.sayAgain();
        line.struck = line.heard = line.passed = true;
        if (line.call) this.caught(line, line.call);
        else this.mistaken(line);
      }),
    );
  }

  private after(seconds: number, run: () => void) {
    this.world.clock.after(seconds, () => this.stopped || run());
  }

  /** Dispatch speaks, and after a moment something follows. */
  private say(line: string, then: () => void, wait = BEAT, more: Partial<Reply> = {}) {
    this.walkie.say({ line, ...more, ended: () => this.after(wait, then) });
  }

  private next() {
    this.index++;
    const line = this.lines[this.index];
    if (!line) return this.finish();
    this.play(line);
  }

  private finish() {
    this.stopped = true;
    this.walkie.showPanel(null);
    this.hooks.done();
  }

  private play(line: LogLine) {
    const { audio, clock } = this.world;
    const turn = ++this.turn;
    this.canObject = true;
    this.isBare = this.hasSpoken = false;
    this.walkie.showPanel(this.hooks.panel(false));
    this.walkie.isTaping = true;
    const playing: Playing = { line, nextThump: clock.time + 0.4, beats: 0, hiss: null, nextWaver: 0, cameThrough: false };
    this.playing = playing;
    // Where it says it was from may have stopped being somewhere else since it was chosen.
    if (line.call && !line.heard) Object.assign(line, this.world.testimony.asLogged(line.call));
    // What was once on the tape stays on it.
    if (line.call && !line.heard) line.imitated ??= this.imitation();
    const words = sentence(line.text);
    const isCurrent = () => !this.stopped && turn === this.turn;
    this.walkie.say({
      line: `${clock.timeOfNight(line.time)}, from ${the(line.from)}.`,
      ended: () => {
        if (!isCurrent()) return;
        playing.hiss = audio.openLine();
        // Somebody about to say something breathes in. The ghost has learned to, now and then.
        if (line.pulse || Math.random() < 0.3) audio.lineBreath(0.55, true);
        this.after(0.45, () => {
          if (!isCurrent()) return;
          const [calm, scared] = UNEVEN;
          this.hasSpoken = true;
          this.walkie.showPanel(this.hooks.panel(this.canCheck));
          this.walkie.say({
            line: `"${words}"`,
            speaker: "On the tape",
            softly: true,
            voice: () => {
              const spoken = line.pulse ? audio.tapeVoice(words, speakingTime(words), calm + (scared - calm) * line.pulse.strength) : audio.tapeVoice(words, speakingTime(words), 0, (line.slips ??= slipsFor(tellOf(line, this.world))));
              this.cutVoice = spoken.cut;
              return spoken;
            },
            heard: () => (playing.cameThrough = true),
            ended: () => isCurrent() && this.after(PAUSE, () => isCurrent() && this.pass()),
          });
        });
      },
    });
  }

  /** It's been let by. */
  private pass() {
    const { line, cameThrough } = this.playing ?? { line: this.lines[this.index], cameThrough: true };
    if (cameThrough) line.heard = line.passed = true;
    this.stopPlaying();
    this.next();
  }

  /** The voice is taken off this one, so there's only what's under it. Once each time, and the house hears it too. */
  check() {
    if (!this.canObject || !this.canCheck || !this.hasSpoken || !this.playing) return;
    const { clock, testimony } = this.world;
    const turn = ++this.turn;
    const { playing } = this;
    this.canCheck = false;
    this.cutVoice();
    this.walkie.interrupt();
    playing.cameThrough = true;
    testimony.heartKnown = Math.min(1, testimony.heartKnown + OVERHEARS);
    this.walkie.showPanel(this.hooks.panel(false));
    this.walkie.say({
      line: vary("tape bare", ["Taking the voice off it. Listen.", "Voice down. That's all that's under it.", "Here's that one with nobody talking."]),
      softly: true,
      ended: () => {
        if (this.stopped || turn !== this.turn) return;
        playing.hiss ??= this.world.audio.openLine();
        this.isBare = true;
        playing.beats = 0;
        playing.nextThump = clock.time + 0.5;
        this.after(HEART_ONLY, () => turn === this.turn && this.pass());
      },
    });
  }

  /** It knows it needs one from being caught without, or from having heard all of the player's. */
  private imitation() {
    const { testimony, hold } = this.world;
    // Not the first visit, while "no heart, not you" is still being learned: it starts the next time one's caught.
    if (isFirstVisit || (!this.log.learned && testimony.heartKnown < 1)) return null;
    return imitationOf(testimony.heartKnown, hold.stage >= 2 ? 1 : 0);
  }

  private stopPlaying() {
    this.cutVoice();
    this.playing?.hiss?.close();
    this.playing = null;
    this.walkie.isTaping = this.isBare = false;
    this.canObject = false;
    this.walkie.showPanel(null);
  }

  /** The player couldn't get through, so the line is played again. */
  private sayAgain() {
    const line = vary("tape breaking up", ["You're breaking up. I'll play it again.", "Didn't get that. Once more.", "Static. I'm running it back."]);
    this.say(line, () => this.play(this.lines[this.index]));
  }

  private caught(line: LogLine, call: Call) {
    const isFirst = !this.log.learned;
    learned();
    if (line.imitated) remember(HEARD_IMITATION, ["true"]);
    this.log.learned = true;
    this.world.hold.add("caught");
    if (this.log.missing.length === 0) this.world.hold.complete();
    this.hooks.caught?.();
    // It's happened to them before, whether or not they've said so.
    const agree = isFirst
      ? vary("tape first", ["...No. Not again. That isn't you. Listen, it's still going.", "...Oh no. That's not you. I know what this is. It keeps talking."])
      : vary("tape its", ["...You're right. That isn't you. It keeps talking.", "...No. That's not you. Listen. There's more of it.", "...Then who is that? It's still going."]);
    const why = line.imitated
      ? vary(`tape ${line.imitated.name}`, line.imitated.why)
      : vary("tape believed", ["There's no heart under that one. I'm striking it.", "There's nobody behind that voice. No pulse. It's out."]);
    const { statement } = this.world;
    const carried = call.forged?.carried;
    const isOld = carried !== undefined && carried.text === line.text;
    if (isOld) statement.strike(carried);
    const next = () => (isOld ? this.say(vary("tape old", OLD), () => this.next()) : this.next());
    // No stamp: dispatch says what they make of it, and that's all there is to go on.
    this.walkie.showPanel(null);
    this.say(agree, () => {
      this.answer(call);
      const { seconds } = this.world.audio.lineVoice(1.6, call.words, (line.slips ??= slipsFor(tellOf(line, this.world))));
      this.after(seconds + 0.2, () => this.say(`"${call.words}"`, () => this.say(why, next), 1.6, { speaker: "Your voice, on the tape" }));
    });
  }

  private answer(call: Call) {
    answerCaught(this.world, call);
  }

  private mistaken({ pulse }: LogLine) {
    this.log.mistakes++;
    this.world.hold.add("mistaken");
    this.walkie.dispatch.lastDenied = this.world.clock.time;
    // Their own heart, with nothing over it.
    this.walkie.isTaping = true;
    for (let i = 0; i < 4; i++) {
      const beat = i * (60 / (pulse?.bpm ?? 60));
      this.after(beat, () => this.walkie.tapeBeat(1));
      this.after(beat + SECOND_THUMP, () => this.walkie.tapeBeat(0.65));
    }
    const left = MAX_MISTAKES - this.log.mistakes;
    const warning = left > 2 ? `${left} more times` : left === 2 ? "Twice more" : "Once more";
    // How much patience is left, not a verdict: dispatch's voice gives that.
    this.walkie.showPanel(left > 0 ? `${warning} and dispatch stops listening.` : "Dispatch has stopped listening.");
    this.after(HEART_ALONE, () => {
      this.walkie.isTaping = false;
      if (this.log.isClosed) {
        this.say(vary("tape enough", ["That's your heart, officer. That's enough. The rest stands as it is.", "No. That's you again. I'm not striking any more of it."]), () => this.finish());
      } else {
        this.say(vary("tape mistaken", ["That's your heart under it. That was you. ...Fine. It's out.", "Hear that? That's you. But all right. Struck."]), () => this.next());
      }
    });
  }
}

/** The house heard a call of its being found out. The light comes on where it was made. */
export function answerCaught(world: World, { room }: Call) {
  const { audio, clock } = world;
  const wasLit = room.lit;
  const since = clock.time;
  room.setLit(true);
  room.flicker.start(1.2);
  audio.click(room.light.position);
  clock.after(ANSWERS_FOR, () => {
    if (world.hasSwitched(room, since)) return;
    if (wasLit) return room.flicker.start(0.8);
    room.setLit(false);
    audio.click(room.light.position);
  });
}

/** How its copy of their voice gives itself away on this line, worked out once and kept with it. */
export const slipsOf = (line: LogLine, world: World) => (line.slips ??= slipsFor(tellOf(line, world)));

export const sentence = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);

/** One of them by its name, for a visit left in the middle (`kept.ts`). */
export const imitationNamed = (name: string) => IMITATIONS.flat().find((i) => i.name === name) ?? null;
