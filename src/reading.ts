import { Vector3 } from "./babylon";
import { CROOKED, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import { PASSAGES, type Room } from "./house";
import { CULPRITS, type Household } from "./past";
import { replayOf } from "./residual";
import { isMotel, PLACE_NAME } from "./site";
import { shuffled, vary, the } from "./vary";
import type { World } from "./world";

/** Seconds between one line and the next, and that they can be out of the room before it's broken off. */
const GAP = 1.7;
const STEPS_OUT = 2.2;
/** Seconds before it can be tried again, and from going wrong until it comes looking. Longer each time it's gone wrong. */
const AGAIN = 60;
const AGAIN_MORE = 30;
/** How much each wrong try after the first tightens its hold on them, as a mistake does. */
const WRONG_HOLDS = 1.5;
const COMES_IN = 7;
/** How near it stands, from one line to the next, and how much each frightens them. */
const NEARER = [5, 3.1, 2.1, 1.35, 0.95];
const FRIGHTENS = 0.28;
/** Seconds of dark as it comes nearer, and for it to go. */
const DARK = 0.45;
const GOES = 4.5;
const AGITATES = 0.3;
/** Seconds between one lamp and the next, once it's over. */
const LAMP_GAP = 0.55;
/** Minutes past midnight that it's got to by then. */
const MORNING = 5 * 60 + 41;

/**
 * From the first line to the last it grows over them (2026-12-05): taller, broader, its head bowed further down at them and hung
 * further over. Taller and stooping only reads as close at arm's length, where they have to look up at it.
 */
const LOOMS = { stature: [1, 1.17], girth: [1, 1.3], stoops: [0.08, 0.55], crooked: [1, 2.4] };

/**
 * It's heard what's being said, and stands there for it. It's the one they've seen all night (2026-12-05): shown whole and firm
 * here, legs and all, it was a thin man standing in a lit room, and the last of it was the least like it.
 */
class Audience implements Glimpse {
  readonly kind = "audience";
  seenFor = 0;
  isGoing = false;
  private gone = 0;
  private readonly side = Math.random() < 0.5 ? 1 : -1;

  constructor(
    private world: World,
    private figure: Figure,
    readonly room: Room,
    at: Vector3,
  ) {
    figure.root.position.copyFrom(at);
    figure.show();
    this.loom(0);
    this.turn();
  }

  /** How far it's grown over them, 0..1. */
  private loom(t: number) {
    const at = ([from, to]: number[]) => from + (to - from) * t;
    this.figure.stature = at(LOOMS.stature);
    this.figure.girth = at(LOOMS.girth);
    this.figure.pose(0, this.side * CROOKED * at(LOOMS.crooked), 0, at(LOOMS.stoops));
  }

  get head() {
    return this.figure.head;
  }

  get position() {
    return this.figure.root.position;
  }

  turn() {
    this.figure.face(this.world.player.position.subtract(this.position));
  }

  /** `grown` is how far through what's read they are, 0..1. */
  stand(at: Vector3, grown: number) {
    this.position.copyFrom(at);
    this.loom(Math.min(1, grown));
    this.turn();
  }

  update(dt: number) {
    const { figure } = this;
    figure.redEyes = false;
    if (!this.isGoing) return true;
    this.gone += dt;
    figure.eyesOpen = Math.max(0, 1 - this.gone / (GOES * 0.4));
    figure.fade(Math.max(0, 1 - Math.max(0, this.gone - GOES * 0.4) / (GOES * 0.6)));
    if (this.gone < GOES) return true;
    figure.hide();
    return false;
  }

  stop() {
    this.figure.hide();
  }
}

/** They aren't where it's to be read. */
const BROKEN_OFF = ["You've moved. It's no good without somebody standing there. Ask me again when you can.", "Where are you? I've stopped. It has to be in that room, and it has to be all of it."];

/**
 * What dispatch hasn't got to read out (2026-12-07): it was the right room, thing and act, guessed at until one took, and the
 * past was never needed. Now it's read from what they've found: who it was, from something of theirs that names them or a call
 * of its own that said; what was done to them, from what was written about it, what's heard again in there or a call. Missing
 * either, nothing starts and nothing's lost. It says which is missing, never what the answer is.
 */
const NOT_FOUND = {
  both: ["I can't read anything out for them. I don't know who they were, and I don't know what was done to them. Find out, and ask me again.", "For who? And for what? I've got nothing to read, 12. Find out who they were and what happened to them."],
  who: ["I've got what happened. I haven't got who it happened to. I won't read it out over nobody. Find out who they were.", "Whose is it? I can't put this on file without knowing who they were. Find me that, then ask."],
  what: ["I know who they were. I don't know what was done to them, and I'm not reading out a blank. Find out what happened.", "Who, I've got. What happened to them, I haven't. Find it written down somewhere, or hear it, and ask me again."],
};
/** After the first wrong try, dispatch stops guessing at why. */
const WRONG_AGAIN = ["It didn't take. Get out of there, 12. Now.", "Nothing. Again. Move, 12. It's coming, and it's angrier."];

/**
 * What letting it go takes, by why it's still here. Grieving, what happened has to be read out and heard. Unaware, it has to be
 * told it's dead, which it takes badly. Unfinished, its thing has to be put back where it was, and that said. Spiteful, it's the one
 * who did it, and has to be charged: its name read into the record against what it did, so that nobody else signs for it.
 * Which of two it was has to be said (`Past.by`): charged in the wrong name, it doesn't take.
 */
export type Act = "read" | "truth" | "return" | "charge";
const ACT_FOR: Record<Ghost["haunting"]["name"], Act> = { grieving: "read", unaware: "truth", unfinished: "return", spiteful: "charge" };
/** How much more each line frightens them while it's being told it's dead. */
const DENIES = 1.6;

/**
 * The end of it: stand where it happened, with something of theirs, and have dispatch say what lets it go. It comes to listen,
 * and nearer with every line. They have to stay, and stay calm. Which room, whose thing and what it needs is for them to have
 * worked out: anything else starts as well, and goes wrong.
 */
export class Reading {
  isDone = false;
  private lines: string[] = [];
  private at = -1;
  private leftFor = 0;
  /** Until their heart has come down. */
  private isWaiting = false;
  private ready = 0;
  private audience: Audience | null = null;
  private last = Vector3.Zero();
  /** Where it's being read. */
  private place: Room;
  /** It's the wrong room, somebody else's thing, or not what it needs. */
  private wrong: "place" | "thing" | "act" | "name" | null = null;
  private act: Act = "read";
  /** Times it's started and gone wrong this visit. */
  private wrongs = 0;
  /** What the house does as it comes nearer, one for each line after the first: drawn anew each time (`drawBeats`). */
  private beats: (() => void)[] = [];
  /** For a visit left in the middle (`kept.ts`): how often it's gone wrong, and when it can be tried again. */
  keep() {
    return { wrongs: this.wrongs, ready: this.ready };
  }

  /** `earlier`: the kept visit's clock time, which this one's starts after. */
  restore(kept: ReturnType<Reading["keep"]>, earlier: number) {
    this.wrongs = kept.wrongs;
    this.ready = kept.ready - earlier;
  }

  /** What was done for it, once it has worked. */
  get doneAs() {
    return this.act;
  }

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
  ) {
    this.place = world.past.place;
  }

  get isOn() {
    return this.at >= 0;
  }

  /** They've been told how, and they have something of somebody's with them. */
  get isOffered() {
    const { claim, clock, walkie } = this.world;
    if (this.isDone || this.isOn || clock.time < this.ready || this.ghost.isShowing || claim.isOpen || this.world.lost.isOn || !this.couldBeHere) return false;
    // In the motel nobody tells them it can be done (notes/maps.md): it's there to ask for once they've found out who and what.
    if (isMotel) return this.missing(this.world.player.room) === null;
    return walkie.hasToldEnd;
  }

  /** Whose it would be read for, there: theirs whose thing is in the room, its own if both are. */
  private whose(room: Room): Household {
    const { keepsakes, past } = this.world;
    return keepsakes.own.isAt(room) ? past.household : past.other.household;
  }

  /**
   * What they've found out about its own household without being told it on a call: who from a paper, what from a paper or
   * from hearing it again. A case is as known from what's lying about the place as from calls caught.
   */
  get foundOut(): ("who" | "what")[] {
    const { finds, notebook, past } = this.world;
    const read = finds.found.map((f) => f.paper.of ?? {});
    const who = read.some((o) => o.household === past.household);
    const what = read.some((o) => o.happening === past.happening) || notebook.entries.some((e) => e.kind === "residual");
    return [...(who ? ["who" as const] : []), ...(what ? ["what" as const] : [])];
  }

  /** What they haven't found out about whoever it'd be read for there, if anything (`NOT_FOUND`). */
  private missing(room: Room): keyof typeof NOT_FOUND | null {
    const { finds, log, notebook, past } = this.world;
    const household = this.whose(room);
    const event = household === past.household ? past : past.other;
    const isIts = event === past;
    const read = finds.found.map((f) => f.paper.of ?? {});
    const who = read.some((o) => o.household === household) || (isIts && log.known.includes("who"));
    const heard = isIts && notebook.entries.some((e) => e.kind === "residual");
    const what = read.some((o) => o.happening === event.happening) || (isIts && (log.known.includes("what") || heard));
    return who && what ? null : !who && !what ? "both" : !who ? "who" : "what";
  }

  private get isWrong() {
    return this.wrong !== null;
  }

  /**
   * What they could ask for where they are. All four, always: putting it back was once offered only with the thing already
   * on the floor, and nobody holding it ever learned it was there (2026-12-01). Held, it's put down as it's asked for.
   */
  get acts(): Act[] {
    return ["read", "truth", "return", "charge"];
  }

  private get couldBeHere() {
    const { keepsakes, player } = this.world;
    const { room } = player;
    // Standing there, where it can come to them: not shut in a wardrobe.
    return !player.hiding && this.world.isIndoors(player.position) && !PASSAGES.includes(room.name) && keepsakes.all.some((k) => k.isFound && k.isAt(room));
  }

  /** In the room they asked for it in. */
  begin(room: Room, act: Act, by?: Household) {
    const { keepsakes, past, player, walkie } = this.world;
    if (player.room !== room || !this.couldBeHere || !this.acts.includes(act)) return walkie.say({ line: vary("reading broken", BROKEN_OFF) });
    const missing = this.missing(room);
    if (missing) return walkie.say({ line: vary(`reading not found ${missing}`, NOT_FOUND[missing]) });
    this.place = room;
    this.act = act;
    // Judged before it's let go of: held, it's in the room they're in, and dropped it may still be falling, or in a wall.
    const isTheirs = keepsakes.own.isAt(this.place);
    // Put back means put down, not held: a keepsake in their hand goes down where they stand.
    if (act === "return" && keepsakes.all.some((k) => k === player.holding)) player.letGoOf();
    this.wrong = this.place !== past.place ? "place" : !isTheirs ? "thing" : act !== ACT_FOR[this.ghost.haunting.name] ? "act" : act === "charge" && by !== past.by ? "name" : null;
    const told = past.truth.match(/[^.]+\./g)!.map((s) => s.trim());
    // What was over already needn't be read.
    const said = told.slice(0, -1);
    const right: Record<Act, string[]> = {
      read: [
        `This is for the record. ${said[0]}`,
        ...said.slice(1),
        "It was seen. It was written down, and nobody has put their own name to it.",
        "That's the whole of it, and it's been read, and somebody stood there and heard. You can stop.",
      ],
      truth: [
        `This is for whoever's still in ${the(this.place.name)}. Listen to me.`,
        ...said.slice(1),
        isMotel
          ? past.year >= Math.max(past.other.year, past.third.year)
            ? `That was in ${past.year}. Nobody's stayed here since.`
            : `That was in ${past.year}. Other people have stayed here since. None of them were you.`
          : past.year >= Math.max(past.other.year, past.third.year) ? `That was in ${past.year}. Nobody's lived here since.` : `That was in ${past.year}. Other people have lived here since. None of them were you.`,
        isMotel ? "You're dead. You've been dead a long time. There's nobody left to keep the rooms for." : "You're dead. You've been dead a long time. There's nobody left to keep house for.",
        "That's the truth of it, and somebody stood in there and said it to you. You can go.",
      ],
      return: [
        `This is for the record. ${PLACE_NAME}, ${the(this.place.name)}.`,
        ...said.slice(1),
        "What was theirs is back where it was left. Nobody's going to move it again.",
        "Whatever it was waiting on has been seen to, and somebody stood there and saw it done. You can stop.",
      ],
      charge: [
        `This is for the record. ${PLACE_NAME}, ${the(this.place.name)}, ${past.year}.`,
        ...said.slice(1),
        `It was ${CULPRITS[past.by]} that did it${past.by === past.household ? "" : ", with a key that never came back"}. That's the name that goes on it. Not ours. Not the officer's.`,
        "It's on file now, in its own name, and it stays there. Nobody else is signing for it.",
        "That's the charge, read out in there with you standing in it. It's yours. You're done.",
      ],
    };
    this.lines = this.isWrong ? [`This is for the record. ${PLACE_NAME}, ${the(this.place.name)}.`, "Something happened to somebody in here, and nobody has put their own name to it."] : right[act];
    this.at = 0;
    this.leftFor = 0;
    this.beats = this.drawBeats();
    // It's read in a house that has them: asked for early, this is what brings that on.
    this.world.hold.takeHoldNow();
    this.ghost.hand?.letGo();
    this.ghost.leaveOff();
    walkie.drop();
    walkie.takeKeys({});
    this.world.audio.score.beginRite(act);
    this.arrive();
    this.say(vary("reading begins", ["Stand where you are. Don't talk. Whatever comes, keep it slow. I'm reading.", "All right. Don't run, and don't let your heart run. I'm going to read it out."]), () => this.next());
  }

  /** The lamp goes, and it's across the room. */
  private arrive() {
    const { audio, clock, player, visibility } = this.world;
    const { place } = this;
    if (place.lit) {
      place.flicker.start(0.8);
      clock.after(0.8, () => {
        place.setLit(false);
        audio.click(place.light.position);
      });
    }
    player.flicker.start(0.8, DARK);
    audio.hold(true);
    this.last = this.far();
    clock.after(0.9, () => {
      if (!this.isOn) return;
      audio.breath(new Vector3(this.last.x, 1.6, this.last.z), true);
      if (visibility === 0) return this.ghost.attend(null, this.last);
      this.audience = new Audience(this.world, this.figure, place, this.last);
      this.ghost.attend(this.audience, this.last);
    });
  }

  private far() {
    const { player } = this.world;
    let best: Vector3 | null = null;
    for (let i = 0; i < 30; i++) {
      const p = this.place.randomPoint();
      if (!this.place.isClear(p, 0.22) || !player.hasLineOfSight(p.add(new Vector3(0, 1.6, 0)))) continue;
      if (!best || Vector3.DistanceSquared(p, player.position) > Vector3.DistanceSquared(best, player.position)) best = p;
    }
    return best ?? this.near(NEARER[0]);
  }

  /** `spoken` as soon as it's been said, `ended` after the pause that follows. */
  private say(line: string, ended: () => void, spoken = () => {}) {
    this.world.walkie.say({
      line,
      pace: 1.18,
      linger: 1.2,
      ended: () => {
        if (this.isOn) spoken();
        this.world.clock.after(GAP, () => this.isOn && ended());
      },
    });
  }

  private next() {
    const { audio, heart } = this.world;
    audio.score.stallRite(heart.isScared);
    if (heart.isScared) {
      this.isWaiting = true;
      const line = vary("reading waits", ["I won't read over that. Get your heart down. It's listening to it.", "Wait. Breathe. I'm not going on till that slows.", "Easy. Stand still. Let it settle."]);
      this.world.walkie.say({ line });
      return;
    }
    this.isWaiting = false;
    const line = this.lines[this.at];
    if (this.at > 0) this.come(this.at);
    audio.score.riteLine();
    this.say(
      line,
      () => {
        if (this.isWrong && this.at > 0) return this.refuse();
        this.at++;
        if (this.at >= this.lines.length) this.finish();
        else this.next();
      },
      // In the quiet after the line: the next note, or, wrong, the music stopping dead before anything else happens.
      () => {
        if (this.isWrong && this.at > 0) audio.score.cutRite();
        else if (this.at + 1 < this.lines.length) audio.score.riteStep();
      },
    );
  }

  /** Nearer, in the dark. The house doesn't care for it. */
  private come(step: number) {
    const { audio, clock, heart, player } = this.world;
    player.flicker.start(0.35, DARK);
    clock.after(0.45, () => {
      if (!this.isOn) return;
      const at = this.near(NEARER[Math.min(step, NEARER.length - 1)]);
      this.last = at;
      this.audience?.stand(at, step / Math.max(1, this.lines.length - 1));
      this.ghost.attend(this.audience, at);
      const head = new Vector3(at.x, 1.6, at.z);
      audio.breath(head, step % 2 === 0);
      // Told it's dead, it won't have it, until it does.
      const isDenied = this.act === "truth" && !this.isWrong;
      if (isDenied && step === 2) {
        audio.whisper(head, vary("denies", isMotel ? ["...no. No, this is my place...", "...that isn't so. I'm right here..."] : ["...no. No, this is my house...", "...that isn't so. I'm right here..."]));
        audio.score.denyRite();
        audio.sting(0.5);
        player.flicker.start(1.2, DARK * 3);
      } else if (step > 2) audio.whisper(head);
      heart.frighten(FRIGHTENS * (isDenied ? DENIES : 1));
    });
    this.beats[step - 1]?.();
  }

  /**
   * What the house does while it's read, one thing for each time it comes nearer (2026-12-08). It was the doors slamming, five
   * knocks, and the lamps swaying, in that order, every time: the one fixed sequence in a game that has none. Now it's drawn
   * each time from what a house can do, from what this one is still here for, and, where it's the right room, from what
   * happened there, heard again as it's read out. In the wrong room nothing of that answers, which a careful ear can have.
   */
  private drawBeats() {
    const { audio, clock, doors, past, player, rooms } = this.world;
    const { place } = this;
    const on = (run: () => void) => () => void (this.isOn && run());
    const wall = (height: number) => new Vector3(Math.random() < 0.5 ? place.minX + 0.2 : place.maxX - 0.2, height, player.position.z);
    const head = () => new Vector3(this.last.x, 1.6, this.last.z);
    const slam = () => doors.filter((d) => d.rooms.includes(place) && d.isOpen).forEach((d) => d.slam());
    const knocks = () => {
      const at = wall(1.3);
      const times = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < times; i++) clock.after(1 + i * 0.5, on(() => audio.knock(at)));
    };
    const house = [
      slam,
      knocks,
      () => {
        for (const room of rooms) room.sway(0.5);
        audio.scratch(wall(1.1));
      },
      // Every other lamp in the place stutters, seen through the doorways and under the doors.
      () => rooms.filter((r) => r !== place && r.lit).forEach((r) => r.flicker.start(0.9)),
      // Something walks once round them.
      () => {
        const turn = Math.random() * Math.PI * 2;
        for (let i = 0; i < 6; i++) clock.after(0.8 + i * 0.42, on(() => audio.ghostStep(new Vector3(player.position.x + Math.sin(turn + i) * 1.7, 0, player.position.z + Math.cos(turn + i) * 1.7))));
      },
    ];
    const wants: Record<Ghost["haunting"]["name"], (() => void)[]> = {
      // It was only ever looking for somebody.
      grieving: [() => clock.after(1, on(() => audio.whimper(head()))), () => clock.after(1.2, on(() => audio.sigh(head())))],
      // It puts the lamp on, as it has all night, to see who's in its room.
      unaware: [
        () => {
          const wasLit = place.lit;
          const since = clock.time;
          place.setLit(true);
          place.flicker.start(0.5);
          audio.click(place.light.position);
          clock.after(2.6, () => {
            // Let go meanwhile, the lamps are the morning's; and a lamp that was on, or that they've switched since, is theirs.
            if (this.isDone || wasLit || this.world.hasSwitched(place, since)) return;
            place.setLit(false);
            audio.click(place.light.position);
          });
        },
      ],
      // It goes through the drawers once more.
      unfinished: [() => [0.8, 1.7, 2.3].forEach((s) => clock.after(s, on(() => audio.drawer(place.randomPoint().add(new Vector3(0, 0.8, 0))))))],
      // It would sooner they left.
      spiteful: [
        () => {
          slam();
          knocks();
        },
      ],
    };
    const steps = Math.max(1, this.lines.length - 1);
    if (this.isWrong) return shuffled(house).slice(0, steps);
    const drawn = shuffled([...shuffled(house).slice(0, 2), ...wants[this.ghost.haunting.name]]).slice(0, steps - 1);
    // What happened, where it happened, as it's said.
    const at = place.light.position.clone();
    at.y = 1;
    const again = () => void replayOf(past.happening)(audio, at, (seconds, then) => clock.after(0.8 + seconds, on(then)), 1);
    drawn.splice(Math.floor(Math.random() * (drawn.length + 1)), 0, again);
    return drawn;
  }

  /** In front of them if it can be, and that far off. */
  private near(distance: number) {
    const { player } = this.world;
    const ahead = Math.atan2(player.forward.x, player.forward.z);
    for (const turn of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const p = new Vector3(player.position.x + Math.sin(ahead + turn) * distance, 0, player.position.z + Math.cos(ahead + turn) * distance);
      if (this.place.isClear(p, 0.22) && player.hasLineOfSight(p.add(new Vector3(0, 1.6, 0)))) return p;
    }
    return this.last;
  }

  update(dt: number) {
    if (!this.isOn) return;
    const { heart, player, walkie } = this.world;
    // Hiding from it is as good as leaving.
    this.leftFor = player.room === this.place && !player.hiding && this.world.isIndoors(player.position) ? 0 : this.leftFor + dt;
    // Switched off, by them or for them, it's lost what it was saying and would wait for it forever.
    if (this.leftFor > STEPS_OUT || player.isOut || walkie.isSignedOff || walkie.isOff) return this.breakOff();
    if (this.isWaiting && !heart.isScared && !walkie.isBusy) this.next();
  }

  /** It's the wrong place, or it's been brought something of somebody else's. */
  private refuse() {
    const { audio, clock, heart, keepsakes, player } = this.world;
    // What they've got out of there meanwhile is out of its reach.
    // Not from inside a shut drawer: let go there, it would be thrown out through the furniture.
    const here = keepsakes.all.filter((k) => k.isAt(this.place) && !this.world.openables.some((o) => o.shutsIn(k.mesh.position)));
    const thing = here.find((k) => k !== keepsakes.own) ?? here[0];
    if (thing) {
      if (player.holding === thing) player.letGoOf();
      const away = thing.mesh.position.subtract(this.last);
      away.y = 0;
      thing.launch(away.normalize().scale(5.5).add(new Vector3(0, 2.2, 0)).scaleInPlace(thing.heft), false);
    }
    for (const door of this.world.doors.filter((d) => d.rooms.includes(this.place) && d.isOpen)) door.slam();
    player.flicker.start(0.6, 2.2);
    audio.score.cutRite();
    audio.sting(0.8);
    heart.frighten(0.8);
    const at = this.last.clone();
    clock.after(0.4, () => audio.whisper(at.add(new Vector3(0, 1.6, 0))));
    this.ghost.agitation = 1;
    clock.after(COMES_IN, () => this.ghost.rhythm.demandSearch());
    // Guessing till it takes was the way to win without knowing anything (2026-12-07): the second time, it costs, and there's no hint.
    if (++this.wrongs > 1) {
      this.world.hold.add("mistaken", WRONG_HOLDS);
      return this.breakOff(vary("reading wrong again", WRONG_AGAIN));
    }
    // Dispatch no longer guesses which of the three it was (2026-12-08): the hunch named the wrong part, so the first wrong try
    // was the investigation, done for them. What was wrong is in what answered and what didn't.
    this.breakOff(vary("reading wrong", ["It didn't take. Something about it isn't right, and I can't tell what from out here. Get out of there, 12. It's coming.", "Nothing. It heard me, and it isn't having it. I don't know why. Move, 12. Get somewhere small."]));
  }

  /** They've gone. Nothing's been lost but the place. */
  private breakOff(line = vary("reading broken", BROKEN_OFF)) {
    const { audio, clock, walkie } = this.world;
    this.at = -1;
    this.isWaiting = false;
    this.ready = clock.time + AGAIN + AGAIN_MORE * Math.max(0, this.wrongs - 1);
    this.ghost.attend(null, this.last);
    this.audience?.stop();
    this.audience = null;
    audio.hold(false);
    audio.score.dropRite();
    if (walkie.isSignedOff) return;
    walkie.drop();
    walkie.giveBackKeys();
    this.ghost.agitation = Math.min(1, this.ghost.agitation + AGITATES);
    // Clear whatever's near: which of the three was wrong has to be heard.
    walkie.say({ line, isClear: true });
  }

  private finish() {
    const { audio, clock, heart, hold, notebook, past, player, walkie, weather } = this.world;
    this.at = -1;
    this.isDone = true;
    if (this.audience) this.audience.isGoing = true;
    audio.hold(false);
    audio.hush(GOES);
    // All of it swells as it goes and is gone with it, a note short of the tune: the morning has the rest.
    audio.score.releaseRite();
    hold.release();
    clock.after(GOES + 0.2, () => {
      this.audience = null;
      this.ghost.rest();
      heart.settle();
      // Dispatch waits for the tune to come to rest before saying anything.
      const rests = audio.score.dawn();
      this.world.fuses?.mend();
      const order = [past.place, ...shuffled(this.world.rooms.filter((r) => r !== past.place))];
      order.forEach((room, i) =>
        clock.after(1 + i * LAMP_GAP, () => {
          room.dead = false;
          room.setLit(true);
          audio.click(room.light.position);
        }),
      );
      // It took all night.
      clock.skipTo(MORNING + Math.floor(Math.random() * 8));
      weather.breakDay();
      const { child } = this.world;
      // Nobody could hear it before, over the other.
      const isAnother = child !== null && !child.isOut && !child.isFollowing;
      // Holding on to their coat, so there's no finding them, though there are still two hearts.
      const isWithThem = child !== null && !child.isOut && child.isFollowing;
      // It goes on the log as theirs, so it can't say what isn't so.
      const rest = ["It heard all of it. Then there was nobody there", "It shut its eyes, and it was gone. I can hear the birds"];
      const text = isAnother || isWithThem ? vary("note rest with another", rest) : vary("note rest", [...rest, isMotel ? "There's only one heart in this place" : "There's only one heart in this house"]);
      notebook.addOnceOver({ text, kind: "hold", room: past.place.name, weight: Infinity }, { after: 1.5 });
      clock.after(Math.max(6, rests + 3), () => {
        // They may be out already, with their log being read back.
        if (walkie.isSignedOff) return;
        walkie.giveBackKeys();
        walkie.say({
          line: isWithThem
            ? vary("reading over with them", ["...It's stopped. Two hearts, yours and a little one right by you. Bring them out, 12.", "...Two of you on here now, and nothing else. It's getting light. Bring the little one out."])
            : isAnother
            ? vary("reading over both", ["...It's stopped. That's you, and. ...Wait. There's another, 12. It's very small. Find them and bring them out.", "...One heart. No. Two. There's a little one, going like anything. They're still in there. Find them."])
            : vary("reading over", ["...One heart. Just the one, and I'd know it anywhere. It's getting light. Come on out, 12.", "I've nothing on here but you. It's over. Come out, the sun's nearly up."]),
          linger: 2,
        });
      });
      player.flicker.start(0);
    });
  }
}
