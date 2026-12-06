import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import type { Taped } from "./audio";
import type { Ghost } from "./ghost";
import { STEP_LENGTH } from "./ghost";
import { BARRIER } from "./house";
import { drawCarried, Item } from "./props";
import type { Happening, Household } from "./past";
import { vary } from "./vary";
import { isMotel } from "./site";
import type { World } from "./world";

/** On the chest in the hallway, with the rest of what the 12 before left. */
const AT = new Vector3(0.8, 0.905, 4.19);
/** Seconds of tape, and how much is kept of it. */
const LENGTH = 300;
const MOST = 90;
/** Of that, how much can be the player's own heart and feet. */
const MOST_OWN = 30;
/** And of a heart that isn't. */
const MOST_SMALL = 24;
/** Picked up sooner than this, what was on it is still there. */
const FALSE_START = 8;
/** How far off it's half as loud, and the share left next door and further. Fainter than the last isn't kept. */
const HALF_AT = 2.6;
const NEXT_DOOR = 0.42;
const FURTHER = 0.14;
const FAINTEST = 0.07;
/** It only runs on for this long with nothing to hear, as it's played. */
const GAP = 1.3;
/** Within this, hearts and breath are on it, and so are feet that make no sound to anybody. */
const CLOSE = 2.4;
const HEARS_FEET = 5.5;
const BREATHS = 2.7;
const MOST_BREATHS = 7;
/** How near it comes to speak, how likely that is, per second, and how much likelier with something of somebody's beside it. */
const SPEAKS_WITHIN = 3.2;
const SPEAKS = 0.035;
const PROMPTED = 5;
const BESIDE = 1.6;
const MOST_SAID = 2;
/** How often what it says with its own beside it is about who it was. Otherwise it could be anyone's. */
const SAYS_WHO = 0.8;
/** How often it goes on after the end, once it's working against them. */
const GOES_ON = 0.45;
/** How loud it is to the house as it's played. */
const PLAYS_AT = 0.28;

/** What it says on a tape that its own thing lies beside. */
const OF_ITS_OWN: Record<Household, string[]> = {
  family: ["...too small now. It was the right size...", "...three foot two. Three foot two. Three foot...", "...they said wait by the door with them on..."],
  elderly: ["...it stopped at supper. She never wound it...", "...forty years, and she never once turned over...", "...what time does she say it is..."],
  lodger: ["...paid to the end of the month. It's paid...", "...they changed the lock. I was in the room...", "...my brother will be asking..."],
  nurse: ["...she said she'd be right back with it...", "...I rang, and I rang, and it was somebody else came...", "...not thirsty. I said I wasn't thirsty..."],
};
/** When it was never one of them. */
const OF_THEIRS: Record<Household, string[]> = {
  family: ["...three of them. One small. It left a shoe..."],
  elderly: ["...two of them, and he wound it every night. I counted the clicks..."],
  lodger: ["...two of them, and only one had a key..."],
  nurse: ["...one in the bed and one in the chair. I carried the cup..."],
};
/** Where it happened, with nobody's beside it. */
const OF_THE_PLACE: Record<Happening, string[]> = {
  fire: ["...it's still warm. Feel it...", "...it didn't hurt the chair..."],
  drowned: ["...it's up to here. It's up to here...", "...dry. Everything's dry but me..."],
  "shut away": ["...if I knock lower down they might...", "...day thirty. Day thirty. Day thirty..."],
  vanished: ["...don't look away, don't look away...", "...I was only in the next room. I am only in the next room..."],
  killed: ["...he's always sorry after...", "...under the board. Under the rug. Under the board..."],
  left: ["...don't go. Sit down. Supper's...", "...they left the lamp on for me..."],
};
/** How often what it says unprompted is about why it's still here. */
const SAYS_WHY = 0.5;
/** Anywhere. */
const OF_NOTHING = ["...who left this on...", "...one, two. One, two. Is it listening...", "...they put it down and they go out, and they think...", "...I don't sound like that..."];
/** What it says when nothing in particular prompts it, by why it's still here: the likeliest thing on a tape to give that away. */
const WHY_STILL: Record<Ghost["haunting"]["name"], string[]> = {
  grieving: ["...I should have... I should have...", "...it keeps happening. Every night it happens again...", "...don't go in there. Please don't go in there..."],
  unaware: ["...who are you? Who let you in...", isMotel ? "...this is my room. Get out of my room..." : "...this is my house. Get out of my house...", "...why doesn't anybody answer me..."],
  unfinished: ["...not yet. Not till it's back...", "...you have to... you have to find it...", "...it isn't where I left it..."],
  spiteful: ["...you did it. Say you did it...", "...nobody saw. Nobody ever saw...", "...it wasn't me. It was never me..."],
};
const NOT_ITS = ["...whose is that...", "...take it away. It smells of them...", "...that isn't... no. No..."];

/** Something on the tape. */
interface Heard {
  time: number;
  strength: number;
  again: () => unknown;
  /** What it says, as near as anyone could make out. */
  words?: string;
}

/** A tape with nobody listening, until somebody does. */
export class Recorder extends Item {
  private tape: Heard[] = [];
  private before: Heard[] = [];
  private began: number | null = null;
  private stepped = 0;
  private ghostAt = Vector3.Zero();
  private nextBreath = 0;
  private breaths = 0;
  private inward = true;
  private nextBeat = 0;
  private said = 0;
  private own = 0;
  private smallBeats = 0;
  private nextSmallBeat = 0;
  private playing: { next: number; index: number; stop: () => void; cuts: (() => void)[]; isOver: boolean } | null = null;
  /** It once went on after the end. */
  private hasGoneOn = false;
  private readonly lamp: StandardMaterial;
  /** What it has said on a tape that they've listened to. */
  readonly wordsHeard: string[] = [];

  constructor(
    world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    // The last 12 left it where it is, and it has been running since. When they were the player, that's where they left it.
    const left = world.statement.recorderLeft;
    const there = left && Vector3.FromArray(left.at).addInPlaceFromFloats(0, 0.03, 0);
    // Another case's house may have furniture where it was left.
    const isThere =
      there !== null &&
      world.isIndoors(there) &&
      world.roomAt(there).name === left?.room &&
      !world.house.solids.some((m) => m.name !== BARRIER && m.getBoundingInfo().boundingBox.intersectsPoint(there));
    super(world, drawRecorder(world), isThere ? there : AT);
    this.lamp = new StandardMaterial("recorder-lamp", world.scene);
    this.lamp.diffuseColor = this.lamp.specularColor = Color3.Black();
    const lamp: Mesh = MeshBuilder.CreateSphere("recorder-lamp", { diameter: 0.009, segments: 6 }, world.scene);
    lamp.material = this.lamp;
    lamp.parent = this.mesh;
    lamp.position.set(0.085, 0.028, -0.045);
    lamp.isPickable = false;
    this.showLamp();
    world.items.push(this);
    world.player.knowOf(this);
    world.audio.listen((name, at, again) => this.hear(name, at, again));
    if (isThere) this.startRecording(true);
  }

  /** Where it was left, if it was left lying in the house. */
  leftAt() {
    const { position } = this.mesh;
    if (this.held || !this.isResting || !this.world.isIndoors(position)) return undefined;
    return { room: this.world.roomAt(position).name, at: [position.x, position.y, position.z] as [number, number, number] };
  }

  get isPlaying() {
    return this.playing !== null;
  }

  get isRecording() {
    return this.began !== null;
  }

  override get isHeldAside() {
    return true;
  }

  override label() {
    return this.isRecording ? "Take tape recorder (stops it)" : "Take tape recorder";
  }

  override useLabel() {
    if (this.playing) return "Stop it";
    // Not over the radio, which it won't play over.
    return this.tape.length > 0 && this.world.walkie.isFree ? "Play it back" : "";
  }

  override use() {
    if (this.playing) return this.stopPlaying();
    if (this.tape.length === 0) return this.world.audio.deadClick(this.mesh.position);
    this.play();
  }

  override get downNote() {
    // Only where it will.
    return this.world.isIndoors(this.mesh.position) ? ", recording" : "";
  }

  override setDown(on: Vector3, yaw: number) {
    super.setDown(on, yaw);
    this.stopPlaying();
    this.startRecording();
  }

  /** Left running, unless it's thrown. `isRunning` when it already was, before anybody came. */
  private startRecording(isRunning = false) {
    if (!this.world.isIndoors(this.mesh.position)) return;
    const { audio, clock } = this.world;
    if (!isRunning) audio.tapeKey(this.mesh.position);
    this.before = this.tape;
    this.tape = [];
    this.began = clock.time + 0.4;
    this.said = this.own = this.smallBeats = this.breaths = this.stepped = 0;
    this.nextBreath = this.nextBeat = clock.time + 2;
    this.ghostAt.copyFrom(this.ghost.position);
    this.showLamp();
  }

  override letGo(throwing: Vector3 | null) {
    super.letGo(throwing);
    this.stopPlaying();
    if (!throwing) this.startRecording();
  }

  override launch(velocity: Vector3, byPlayer: boolean) {
    super.launch(velocity, byPlayer);
    // Knocked or thrown about by nobody, it stops, with that on the end of it.
    if (!byPlayer && this.isRecording) this.stopRecording();
  }

  override pickUp() {
    super.pickUp();
    if (!this.isRecording) return;
    const { clock } = this.world;
    const lasted = clock.time - this.began!;
    this.stopRecording();
    if (lasted < FALSE_START) this.tape = this.before;
  }

  private stopRecording() {
    this.world.audio.tapeKey(this.mesh.position);
    this.began = null;
    this.showLamp();
  }

  private showLamp() {
    this.lamp.emissiveColor = this.isRecording ? Color3.FromHexString("#ff2a18") : Color3.FromHexString("#1a0705");
  }

  /** How loud something there is to it. */
  private loudness(at: Vector3) {
    const { house } = this.world;
    const here = this.mesh.position;
    const isInside = this.world.isIndoors(at);
    const [mine, theirs] = [this.room, isInside ? this.world.roomAt(at) : null];
    const beside = mine !== null && theirs !== null && house.links.some((l) => l.rooms.includes(mine) && l.rooms.includes(theirs));
    const left = mine === theirs ? 1 : beside ? NEXT_DOOR : FURTHER;
    return left / (1 + Vector3.Distance(at, here) / HALF_AT);
  }

  private hear(name: Taped, at: Vector3, again: () => unknown) {
    if (!this.isRecording || this.world.clock.time < this.began!) return;
    if (name === "footstep") this.putOwn(this.loudness(at), again);
    else this.put(this.loudness(at), again);
  }

  /** Or there'd be nothing else on it. */
  private putOwn(strength: number, again: () => unknown) {
    if (this.own >= MOST_OWN) return;
    if (this.put(strength, again)) this.own++;
  }

  private put(strength: number, again: () => unknown, words?: string) {
    if ((strength < FAINTEST || this.tape.length >= MOST) && !words) return false;
    this.tape.push({ time: this.world.clock.time, strength: Math.min(1, strength), again, words });
    return true;
  }

  override update(dt: number) {
    super.update(dt);
    if (this.isRecording) this.record(dt);
    if (this.playing) this.updatePlaying(this.playing);
  }

  private record(dt: number) {
    const { audio, clock, heart, player } = this.world;
    if (clock.time < this.began!) return;
    if (clock.time > this.began! + LENGTH) return this.stopRecording();
    const here = this.mesh.position;
    if (Vector3.Distance(player.position, here) < CLOSE + 1 && player.room === this.room && this.world.isIndoors(player.position) && clock.time >= this.nextBeat) {
      const { bpm, strength } = heart.pulse;
      this.nextBeat = clock.time + 60 / bpm;
      this.putOwn(0.5, () => audio.thump(0.7 * strength));
    }
    const { child } = this.world;
    if (child && !child.isOut && child.room === this.room && Vector3.Distance(child.position, here) < CLOSE + 1 && clock.time >= this.nextSmallBeat && this.smallBeats < MOST_SMALL) {
      this.smallBeats++;
      this.nextSmallBeat = clock.time + 60 / child.bpm;
      this.put(0.4, () => audio.thump(0.5, 1.5));
    }
    this.hearGhost(dt, here);
  }

  /** It hears what nobody would: bare feet that make no sound, and breath. */
  private hearGhost(dt: number, here: Vector3) {
    const { ghost } = this;
    const { audio, clock } = this.world;
    const walked = Vector3.Distance(ghost.position, this.ghostAt);
    this.ghostAt.copyFrom(ghost.position);
    if (ghost.isAtRest || ghost.room !== this.room) return;
    const distance = Math.hypot(ghost.position.x - here.x, ghost.position.z - here.z);
    if (walked < 1.5) this.stepped += walked;
    if (this.stepped >= STEP_LENGTH) {
      this.stepped = 0;
      const at = ghost.position.clone();
      // Out loud, it's on there already.
      if (!ghost.isWalkingAloud && distance < HEARS_FEET) this.put(0.5 * (1 - distance / HEARS_FEET) + 0.1, () => audio.ghostStep(at));
    }
    if (ghost.isMoving || distance > SPEAKS_WITHIN) return;
    if (distance < CLOSE && clock.time >= this.nextBreath && this.breaths < MOST_BREATHS) {
      this.breaths++;
      this.nextBreath = clock.time + BREATHS * (0.8 + 0.4 * Math.random());
      const { inward } = this;
      this.inward = !inward;
      const at = ghost.head;
      this.put(0.85 * (1 - distance / (CLOSE * 1.6)), () => audio.breath(at, inward));
    }
    this.speak(dt, here);
  }

  private speak(dt: number, here: Vector3) {
    const { ghost } = this;
    const { audio, keepsakes, past, player } = this.world;
    if (this.said >= MOST_SAID || this.tape.length < 2 || ghost.isShowing || (player.room === this.room && this.world.isIndoors(player.position))) return;
    const beside = keepsakes.all.find((k) => k.isResting && Vector3.Distance(k.mesh.position, here) < BESIDE);
    const isHome = this.room === past.place;
    if (Math.random() > SPEAKS * (beside || isHome ? PROMPTED : 1) * dt) return;
    this.said++;
    const words = this.wordsFor(beside === keepsakes.own, beside === keepsakes.other, isHome);
    const at = ghost.head;
    this.put(0.9, () => audio.whisper(at, words), words);
  }

  private wordsFor(isOwn: boolean, isOther: boolean, isHome: boolean) {
    const { past } = this.world;
    if (isOwn && Math.random() < SAYS_WHO) {
      const theirs = past.happening === "left" ? OF_THEIRS : OF_ITS_OWN;
      return vary(`tape own ${past.happening === "left"} ${past.household}`, theirs[past.household]);
    }
    if (isOther && Math.random() < SAYS_WHO) return vary("tape not its", NOT_ITS);
    if (isHome && Math.random() < SAYS_WHO) return vary(`tape place ${past.happening}`, OF_THE_PLACE[past.happening]);
    const { name } = this.ghost.haunting;
    if (Math.random() < SAYS_WHY) return vary(`tape why ${name}`, WHY_STILL[name]);
    return vary("tape nothing", OF_NOTHING);
  }

  // ---- Played back ----

  private play() {
    const { audio, clock, heart, walkie } = this.world;
    if (!walkie.isFree) return audio.deadClick(this.mesh.position);
    audio.tapeKey(this.mesh.position);
    // Or it couldn't be told from the one on the tape.
    heart.hushed = true;
    this.playing = { next: clock.time + 0.8, index: 0, stop: audio.startTape(), cuts: [], isOver: false };
    this.show("");
  }

  stopPlaying() {
    if (!this.playing) return;
    const { audio, heart, lost, walkie } = this.world;
    this.playing.stop();
    for (const cut of this.playing.cuts) cut();
    this.playing = null;
    this.element.classList.remove("show");
    if (!walkie.isTaping && !lost.isOn) heart.hushed = false;
    audio.tapeKey(this.mesh.position);
  }

  private updatePlaying(playing: NonNullable<Recorder["playing"]>) {
    const { clock, player, walkie } = this.world;
    if (!this.held || player.isOut || walkie.isBusy || walkie.isTaping || this.ghost.isInTheirFace) return this.stopPlaying();
    if (clock.time < playing.next) return;
    const heard = this.tape[playing.index];
    if (!heard) {
      if (playing.isOver || !this.goesOn()) return this.stopPlaying();
      playing.isOver = true;
      playing.next = clock.time + 5.5;
      return;
    }
    // Seconds, of what's said.
    let lasts = 0;
    playing.cuts.push(this.world.audio.playBack(() => (lasts = Number(heard.again()) || 0), 0.35 + 0.65 * heard.strength));
    this.world.makeNoise(player.position, PLAYS_AT * (0.4 + 0.6 * heard.strength));
    this.show(heard.words ?? "", heard.time);
    if (heard.words) this.hearWords(heard.words);
    playing.index++;
    const next = this.tape[playing.index];
    const gap = next ? Math.max(0.06, Math.min(GAP, next.time - heard.time)) : GAP;
    playing.next = clock.time + (heard.words ? Math.max(gap, lasts) : gap);
  }

  private hearWords(words: string) {
    const { heart, hold } = this.world;
    if (this.wordsHeard.includes(words)) return;
    this.wordsHeard.push(words);
    heart.frighten(0.35);
    hold.add("noticed");
  }

  /** That was the end of it, and it hasn't stopped. Once, and not with every tape. */
  private goesOn() {
    const { audio, clock, heart, hold, player } = this.world;
    const { playing } = this;
    const isOn = () => this.playing === playing;
    if (this.hasGoneOn || hold.stage < 2 || Math.random() > GOES_ON) return false;
    this.hasGoneOn = true;
    const { bpm } = heart.pulse;
    // Theirs, as it is now, and then something that isn't.
    for (let i = 0; i < 5; i++) clock.after(0.7 + (i * 60) / bpm, () => isOn() && playing!.cuts.push(audio.playBack(() => audio.thump(0.8), 1)));
    const behind = player.position.subtract(player.forward.scale(0.4));
    clock.after(3.4, () => isOn() && playing!.cuts.push(audio.playBack(() => audio.breath(behind, true), 1)));
    clock.after(4.6, () => {
      if (!isOn()) return;
      audio.breath(behind, false);
      heart.frighten(0.6);
      hold.add("noticed");
    });
    this.show("", clock.time);
    return true;
  }

  /** When that was, and what was said. */
  private show(words: string, time?: number) {
    const { clock } = this.world;
    const when = document.createElement("time");
    when.textContent = time === undefined ? "tape" : clock.timeOfNight(time);
    const said = document.createElement("span");
    said.textContent = words;
    this.element.replaceChildren(when, said);
    this.element.classList.add("show");
  }
}

function drawRecorder(world: World) {
  return drawCarried(world, "tape recorder", "shiny", (k, f) => {
    k.box(f, [-0.11, -0.03, -0.07], [0.11, 0.024, 0.07], "#2b2a28");
    k.box(f, [-0.1, 0.022, -0.02], [0.045, 0.029, 0.06], "#45423b");
    // The window, with two reels behind it.
    k.box(f, [-0.085, 0.028, 0], [0.03, 0.031, 0.048], "#14120f");
    for (const x of [-0.058, 0.003]) {
      k.cylinder(f, [x, 0.03, 0.024], 0.003, 0.034, "#7a6a4a", 0.034, 14);
      k.cylinder(f, [x, 0.032, 0.024], 0.003, 0.012, "#b5ad9a", 0.012, 8);
    }
    for (let i = 0; i < 4; i++) k.box(f, [-0.098 + i * 0.037, 0.022, -0.064], [-0.066 + i * 0.037, 0.034, -0.034], i === 0 ? "#7a231a" : "#8d877a");
    // What it talks and listens through.
    for (let i = 0; i < 6; i++) k.box(f, [0.056, 0.023, -0.016 + i * 0.013], [0.1, 0.0265, -0.011 + i * 0.013], "#121110");
    k.rod(f, [-0.1, 0.005, 0.078], [0.1, 0.005, 0.078], 0.014, "#57534a", 0.014, 8);
    for (const x of [-0.1, 0.1]) k.rod(f, [x, 0.005, 0.066], [x, 0.005, 0.078], 0.014, "#57534a", 0.014, 8);
  });
}
