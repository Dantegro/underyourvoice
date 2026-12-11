import type { Ghost } from "./ghost";
import type { Room } from "./house";
import { canSearchAgain, type Action, type ActionName } from "./ghostActions";
import { isFirstVisit } from "./endings";
import { Omen } from "./omen";
import { recall, remember } from "./storage";
import type { World } from "./world";

/** Nothing to notice, something about, and whatever it was coming to. */
type Phase = "lull" | "build" | "peak";

/** Seconds of each, and the share of that by stage of the hold. */
const LASTS: Record<Phase, number[]> = { lull: [32, 78], build: [38, 80], peak: [32, 60] };
const BY_STAGE: Record<Phase, number[]> = { lull: [1.1, 1, 0.85, 0.65], build: [1, 1, 0.9, 0.8], peak: [1, 1, 1.1, 1.3] };
/** How often a lull ends all at once, and what was building comes to nothing. */
const ALL_AT_ONCE = 0.22;
const COMES_TO_NOTHING = 0.2;
/** Seconds a peak goes on once it has shown itself, how often it isn't done, and how long then. */
const AFTER_SHOWN = [4, 9];
const NOT_DONE = 0.28;
const ONCE_MORE = [10, 26];

/** How much of what it would do is left, by phase: what's found later, what's heard or seen happening, and being seen itself. */
const FOUND: Record<Phase, number> = { lull: 1, build: 1, peak: 0.6 };
const HAPPENS: Record<Phase, number> = { lull: 0.1, build: 0.75, peak: 1.15 };
const SHOWS: Record<Phase, number> = { lull: 0.09, build: 0.42, peak: 1.7 };
/**
 * Its shadows have their own (2026-11-29): they're what tells them something's coming, so they're most of what's seen while
 * it builds, and no likelier at its height than then, where the rest of it is.
 */
const SHADOW_SHOWS: Record<Phase, number> = { lull: 0.15, build: 1, peak: 1 };
const SHADOWS = new Set<ActionName>(["shadow", "corner", "flit", "beamshadow", "cast", "trail"]);
/** Never quite nothing, once it's working against them. */
const SHOWS_IN_LULL = 0.18;
/** How drawn it is to where they are, by phase: off somewhere in a lull, and nearer as it builds, so what's heard comes closer. */
const NEARS: Record<Phase, number> = { lull: 0.6, build: 1.6, peak: 1 };
/**
 * Seconds of nothing of its own once they're in (2026-11-29): a door easing open 15 s in came too soon to mean anything, where
 * the same after a minute of the house's own noises lands. Two rolls averaged, so mostly near the middle, and never a set time.
 * Noise, slammed doors, calling out and going into its rooms bring it on sooner (`provoke`), never sooner than the least.
 */
// Was 35 to 80: measured by playstyle, one visit in five had nothing written down by a minute and a half (2026-12-05).
const OPENING = [28, 65];
const OPENING_LEAST = 25;
/** Seconds taken off the opening for each whole of provoking. */
const PROVOKE_OPENING = 12;
/**
 * How long its lulls are by stage of the hold, and how much shorter for how much they've provoked it lately (2026-11-29): sparse
 * at first, and denser as it takes hold or as they push it, so that what they do sets the pace. Provoking fades over about a minute.
 */
const LULL_PACE = [1.45, 1.15, 0.9, 0.75];
const PROVOKED_SHORTENS = 0.6;
const PROVOKED_FADES = 60;
/**
 * Seconds with nothing to notice, once it's begun, before a lull is cut short (2026-12-05): measured, one who kept to a room went
 * two minutes and more with nothing at all, which isn't dread, it's waiting. Only a lull: what builds is meant to be heard.
 */
const DROUGHT = 55;
const DROUGHT_NEARS = 2.5;
/**
 * Seconds with nothing to notice before it does something they'd hear, near them, out of turn, and how long before it would again,
 * and what. Cutting the lull short and drawing it nearer wasn't enough for one who keeps to a room and hides: still two minutes.
 * 65 s, from 80 (2026-12-09): the visit is held to 75 s at most with nothing, and 80 only ever broke a stretch after that. It
 * showed once they walked at 1.6 m/s, not 1.9, and came across less a minute: a third of quick runs went 81 to 95 s.
 */
const DROUGHT_NUDGE = 65;
const NUDGE_AGAIN = 25;
/**
 * Seconds from going in by which, with nothing yet to notice, it nudges all the same (2026-12-08): 80 s from an opening that ends
 * as late as 65 s in came at nearly two and a half minutes, and some visits went 100 s in with nothing written down.
 */
const FIRST_NUDGE = 60;
const NUDGES: ActionName[] = ["footsteps", "knock", "door", "creep", "whisper"];
/** How readily one thing it does runs on into the next, by stage: more of it at once, and closer together, as it goes on. */
const TEMPO = [0.7, 1, 1.15, 1.3];

/** How many notes they've made before it'd show itself without having taken any notice of them, and how much it's put off by that. */
const ENOUGH_NOTED = 2;
const EARLY = 0.5;

/** Done unseen, for somebody to come across. */
// The toilet too: it comes out of the quiet, so it belongs to a lull.
const UNSEEN = new Set<ActionName>(["fixate", "tread", "flush", "alter", "turn", "print", "undo", "deaden", "tend", "stand", "veil", "bare", "scrawl", "ransack", "contrary", "pocket", "crack", "creep", "disturb", "renumber", "den", "smell"]);
/** It comes of something they've done, or it's had its own reasons to wait. */
// The rest of a knock it owes them comes when it comes.
const ANY_TIME = new Set<ActionName>(["bits", "call", "sign off", "thread", "answer", "alone", "wait", "shut in", "latch", "mimic", "echo", "behind", "pass", "reply", "roll", "overhear", "toll", "touch", "unsettle", "usurp", "near", "follow", "misread"]);

/**
 * How much less it's drawn to a way of showing itself for each time this visit: little for the few it keeps to, which are meant to
 * come back, and more for the rest. What they've never had is leant to in choosing those few (`chooseFavourites`), not here.
 */
const WORN = 0.75;
const WORN_FAVOURED = 0.2;
/**
 * The way it showed itself last, for the next time (2026-12-01): accounts repeat over nights, not minutes, and the same trick
 * twice running reads as a loop. Its favourites still come back, just with something else between.
 */
const JUST_SHOWN = 0.35;
export const SHOWN_EVER = "shown";

/** Seconds from a stage being reached to when it's due to look for them, and of nothing at all first. */
// The first after it notices them sooner than the rest (2026-12-05): measured, a five-minute visit never saw one.
const SEARCH_DUE = [[0, 0], [20, 45], [60, 160], [20, 40]];
/**
 * And from one to the next, once it's working against them, and once it has them (2026-12-08). It only came back for them in the
 * last stage, which was most of a visit; now that's a few minutes, the middle of a visit has it looking again and again, and the
 * last has hardly a pause, less as it goes.
 */
const SEARCH_AGAIN = [[0, 0], [0, 0], [140, 230], [22, 45]];
const PRESSED = 0.5;
const HUSH = [7, 14];
/** Seconds from going in before it may look for them at all. */
// Later on somebody's first visit, so the house has done something quieter first than come looking.
const FIRST_SEARCH_AFTER = isFirstVisit ? 240 : 150;
/** How often the silence is short, and how short. */
const SHORT_HUSH = 0.12;
const SHORT = [3, 4.5];
/**
 * Seconds past the silence it's let wait for the chance before that's given up, and how worked up it is by then. Waiting 45 s
 * made a minute of nothing whenever it was too near them to start, or dispatch was talking.
 */
const GIVES_UP = 6;
const READY = 0.45;
/** Seconds before it tries again, having gone quiet and never looked. */
const TRIES_AGAIN = [25, 45];
/**
 * A search doesn't come out of nowhere on a timer (2026-12-05). When one is due within this many seconds and they slip it (go
 * dark, hide, shut a door on it), it comes of that, now: what they did is why it lost them. Given what it wanted in the silence
 * before it, it lets it go, and it's put off by this much again.
 */
const LOST_WITHIN = 45;
const AVERTED_FOR = 2;
/** Seconds between asking whether it can search. */
const ASKS_EVERY = 0.25;
/**
 * How often what's over is followed by the same silence and signs as before a search, with nothing after it, how long that is,
 * and seconds into the lull it comes. Only once they've had a search, ever: before that a silence is nothing to them.
 */
// 0.14 until 2026-12-08: a silence for nothing, come of nothing they did, only taught them that hiding is sometimes wasted. Now
// most silences that come to nothing come of how they took it (`GONE_TO_GROUND`).
const FALSE_HUSH = 0.05;
const FALSE_LASTS = [6, 12];
const FALSE_AFTER = [4, 20];
const SEARCHED = "searched";
/**
 * A silence before a search taken well lets it go (2026-12-08): how much of its second half they spent gone to ground (hidden, or
 * dark and still, or out of the room it went quiet in), and how likely that is then to make it listen, hear nothing, and let it be.
 * Never the first search ever, which is how they learn what the quiet is, and never twice running: going to ground can't be a way to
 * never be looked for. So hiding in a silence is never sure to have been needed, and never sure to have been wasted.
 */
const GONE_TO_GROUND = 0.6;
const LETS_GO = 0.5;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * When it leaves them alone, and when it doesn't. Nothing here says what happens: only how ready it is to, so that there's
 * silence for something to come out of. None of it is the same length twice, and any of it may be cut short.
 */
export class Rhythm {
  private phase: Phase = "lull";
  /** The way it last showed itself. */
  private lastShown: ActionName | null = null;
  /** Lulls that have come to an end this visit, so that the hold can wait for something to build before it goes further. */
  lullsEnded = 0;
  private until: number | null = null;
  private stage = 0;
  /** When it's next due to go looking for them. */
  private searchAt = Infinity;
  /** When it next asks whether a search could come of it. */
  private nextAsk = 0;
  /** They've brought the next on themselves. */
  isDemanded = false;
  /** The silence before that, and when it's given up on. */
  private hush: { until: number; end: number; from: Room; idle?: boolean; began: number; ground: number; decided?: boolean } | null = null;
  /** The last real silence came to nothing for how they took it, so the next one won't. */
  private letGoLast = false;
  /** When a silence that comes to nothing is due. */
  private falseHushAt = Infinity;
  /** The signs before it. */
  readonly omen: Omen;
  /** A search was on last frame. */
  private wasSearching = false;
  /** When its opening silence ends, once they're in. */
  private openingEnds: number | null = null;
  /** 0..1, how much they've pushed it lately. */
  provoked = 0;
  private lastTime = 0;
  /** When it may next do something out of turn for there having been nothing to notice. */
  private nudgeAt = 0;
  /** Seconds with nothing to notice since they last had something, counting only time they could have noticed anything. */
  private dryFor = 0;
  private lastNoticed = NaN;
  /** When the last silence began. */
  private lastHush = -Infinity;
  private lastAsked = 0;
  private readonly times = new Map<ActionName, number>();
  private readonly everShown = new Set(recall<ActionName[]>(SHOWN_EVER, []));

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.omen = new Omen(world, ghost);
  }

  get isLull() {
    return this.phase === "lull";
  }

  /** For the overlay. */
  get name() {
    return this.hush ? "hush" : this.phase;
  }

  /** The house is still only itself: nothing of its own yet. */
  get isOpening() {
    return this.openingEnds === null || this.world.clock.time < this.openingEnds;
  }

  /** How readily what it does comes in runs, and how close together: by stage, and by how much they've pushed it. */
  get tempo() {
    return TEMPO[this.world.hold.stage] * (1 + 0.5 * this.provoked);
  }

  /** They've pushed it: noise near it, being in its rooms. `amount` about 0..1. */
  provoke(amount: number) {
    this.provoked = Math.min(1, this.provoked + amount);
    const { player, clock } = this.world;
    if (this.openingEnds === null || player.enteredAt === null || clock.time >= this.openingEnds) return;
    this.openingEnds = Math.max(player.enteredAt + OPENING_LEAST, this.openingEnds - PROVOKE_OPENING * amount);
    // The lull it's in ends with it, so what comes after comes sooner too.
    this.until = this.openingEnds;
  }

  update() {
    const { clock, hold, player } = this.world;
    const now = clock.time;
    const dt = Math.max(0, now - this.lastTime);
    this.lastTime = now;
    this.provoked *= Math.exp(-dt / PROVOKED_FADES);
    if (player.enteredAt === null || this.ghost.isAtRest) return;
    if (this.openingEnds === null) {
      this.openingEnds = player.enteredAt + Math.max(OPENING_LEAST, (between(OPENING) + between(OPENING)) / 2 / this.world.wakefulness);
      this.until = this.openingEnds;
    }
    if (now < this.openingEnds) return;
    // Too long with nothing to notice: the lull ends now, and longer still, it does something they'd hear.
    const { world } = this;
    const isAway = !world.isIndoors(player.position) || player.isOut || world.lost.isOn || world.claim.isOpen || world.reading.isOn;
    const noticed = this.noticedAt(now);
    if (noticed !== this.lastNoticed) {
      this.lastNoticed = noticed;
      this.dryFor = Math.max(0, now - noticed);
    } else if (!isAway) this.dryFor += dt;
    const dry = !this.hush && !this.ghost.search && !isAway ? this.dryFor : 0;
    if (this.phase === "lull" && this.until !== null && this.until > now && dry > DROUGHT) this.until = now;
    const isFirst = noticed <= player.enteredAt || noticed === this.openingEnds;
    const nudgeAfter = isFirst ? Math.min(DROUGHT_NUDGE, player.enteredAt + FIRST_NUDGE - this.openingEnds) : DROUGHT_NUDGE;
    // Never while they're away, hushed or searched for (`dry` is 0 then), even after an opening that ran past the first's time.
    if (dry > Math.max(0, nudgeAfter) && now >= this.nudgeAt) {
      // The first is tried again sooner: what it does near them isn't always heard well enough to write down.
      this.nudgeAt = now + (isFirst ? NUDGE_AGAIN / 2.5 : NUDGE_AGAIN);
      // Along a thread if it can (2026-12-05): a sound on its own was one more thing going nowhere.
      if (!this.ghost.threads.hurry()) for (const name of [...NUDGES].sort(() => Math.random() - 0.5)) if (this.ghost.tryTo(name)) break;
    }
    if (hold.stage > this.stage) {
      // Noticing them for the first time, and never seen yet this visit: what's coming comes now, not after another lull. A visit of
      // five minutes saw nothing of it at all, measured, two times in three.
      if (this.stage === 0 && this.lastShown === null && this.phase === "lull" && this.until !== null) this.until = Math.min(this.until, now + 4);
      this.stage = hold.stage;
      // Never in the first minutes in, however fast the first stage came: measured, a player quick about the house had it at two.
      this.searchAt = Math.min(this.searchAt, Math.max(now + between(SEARCH_DUE[this.stage]), player.enteredAt + FIRST_SEARCH_AFTER));
      this.ghost.answers.turned();
      // Noticing them, or more of them, mid-build: what's building now goes somewhere.
      if (this.phase !== "lull" && !this.ghost.threads.isDirected) this.ghost.threads.begin(true);
    }
    this.updateSearch(now);
    // The quiet after a search starts once it's over, so it's held meanwhile.
    if (this.hush || this.ghost.search || (this.until !== null && now < this.until)) return;
    if (this.phase === "lull") this.begin(Math.random() < ALL_AT_ONCE && hold.stage > 0 ? "peak" : "build");
    else if (this.phase === "build") this.begin(Math.random() < COMES_TO_NOTHING ? "lull" : "peak");
    else this.begin("lull");
  }

  private begin(phase: Phase) {
    const wasLull = this.phase === "lull";
    if (wasLull && phase !== "lull") this.lullsEnded++;
    this.phase = phase;
    this.until = this.world.clock.time + this.length(phase);
    // What builds may be going somewhere: a thread of it, from the lull it comes out of until the next.
    if (phase === "lull") this.ghost.threads.end();
    else if (wasLull) this.ghost.threads.begin();
    // A false silence due in a lull that ended sooner would cut into the build after it.
    if (phase !== "lull") this.falseHushAt = Infinity;
    // Out of what was building, now and then a silence like the one before it looks for them.
    if (phase === "lull" && !wasLull && this.world.hold.stage > 0 && recall<string[]>(SEARCHED, []).length > 0 && Math.random() < FALSE_HUSH) this.falseHushAt = this.world.clock.time + between(FALSE_AFTER);
  }

  /** Seconds until it's due to look for them again. */
  private searchesAgain() {
    return between(SEARCH_AGAIN[this.stage]) * (1 - PRESSED * this.world.hold.pressure);
  }

  private length(phase: Phase) {
    const { stage } = this.world.hold;
    const share = BY_STAGE[phase][stage];
    const pace = phase === "lull" ? LULL_PACE[stage] / (1 + PROVOKED_SHORTENS * this.provoked) / this.world.wakefulness : 1;
    return between(LASTS[phase]) * share * pace;
  }

  private updateSearch(now: number) {
    const { ghost, world } = this;
    if (ghost.search) {
      // Only as it starts, so that a stage reached during it still brings the next.
      if (this.wasSearching) return;
      this.wasSearching = true;
      // Whatever comes of it, it's quiet afterwards. It's also what was due.
      this.hush = null;
      this.falseHushAt = Infinity;
      this.omen.handOver();
      remember(SEARCHED, ["true"]);
      this.isDemanded = false;
      // Once there's no stage left to bring one, a long visit's extra one is asked for later.
      this.searchAt = this.stage >= 2 ? now + this.searchesAgain() : Infinity;
      this.begin("lull");
      // begin may have set one, and this search has just made it possible.
      this.falseHushAt = Infinity;
      return;
    }
    if (this.wasSearching) {
      this.wasSearching = false;
      // Not straight after this one, whatever stage came meanwhile.
      this.searchAt = Math.max(this.searchAt, now + between(HUSH));
      // The whole of the quiet afterwards, from now.
      this.begin("lull");
    }
    if (!world.isIndoors(world.player.position) || world.lost.isOn || world.reading.isOn || world.claim.isOpen) {
      // Put off until it's the time for it.
      if (this.hush && !this.hush.idle) this.searchAt = now;
      if (this.hush) this.omen.end();
      this.hush = null;
      return;
    }
    if (!this.hush && now >= this.falseHushAt) this.falseHush(now);
    if (!this.hush) {
      if (now < this.searchAt || ghost.isShowing || ghost.quiet) return;
      if (!canSearchAgain(world) && !this.isDemanded) {
        // A long enough visit earns one more, so it asks again later.
        this.searchAt = now + between(SEARCH_DUE[3]);
        return;
      }
      // No silence for something that couldn't come of it. Asking isn't free, so not every frame.
      if (now < this.nextAsk) return;
      this.nextAsk = now + ASKS_EVERY;
      if (!ghost.isReadyFor("search")) return;
      // Not a silence that would be held while it's kept from searching by what's going on.
      const { walkie, notebook } = world;
      if (walkie.isBusy || walkie.isTaping || notebook.isWriting || ghost.lure || ghost.hand) return;
      this.searchAt = Infinity;
      // Mostly long enough to do something in, and now and then hardly any warning at all.
      const until = now + (Math.random() < SHORT_HUSH ? between(SHORT) : between(HUSH));
      this.hush = { until, end: until + GIVES_UP, from: world.player.room, began: now, ground: 0 };
      this.lastHush = this.lastAsked = now;
      this.omen.begin(until - now, false);
      return;
    }
    if (now < this.hush.until) {
      // How they're taking it, through its second half.
      if (!this.hush.idle && now > (this.hush.began + this.hush.until) / 2 && this.isGoneToGround(this.hush.from)) this.hush.ground += now - this.lastAsked;
      this.lastAsked = now;
      return;
    }
    if (!this.hush.idle && this.mayLetGo(this.hush)) {
      // It listened, and heard nothing. Put off, and what it was listening for shows, as for a silence that was for nothing.
      this.hush = null;
      this.letGoLast = true;
      this.omen.end();
      this.omen.listened();
      this.searchAt = now + 1.5 * between(TRIES_AGAIN);
      return;
    }
    if (this.hush.idle) {
      // It listened, and let it be: what it was listening for shows, somewhere off, if it was anything.
      this.hush = null;
      this.omen.end();
      this.omen.listened();
      return;
    }
    if (now > this.hush.end) {
      // It never looked, so it's still due, and soon: what was asked for still is.
      this.hush = null;
      this.omen.end();
      this.searchAt = now + between(TRIES_AGAIN);
      return;
    }
    ghost.agitation = Math.max(ghost.agitation, READY);
    if (now < this.nextAsk) return;
    this.nextAsk = now + ASKS_EVERY;
    ghost.tryTo("search");
  }

  /** The same silence and signs, for nothing. Not while something else is going on, or it would be held. */
  private falseHush(now: number) {
    const { ghost, world } = this;
    this.falseHushAt = Infinity;
    if (ghost.search || ghost.isShowing || ghost.lure || ghost.hand || world.walkie.isBusy || world.notebook.isWriting) return;
    const until = now + between(FALSE_LASTS);
    this.hush = { until, end: until, from: world.player.room, idle: true, began: now, ground: 0 };
    this.lastHush = now;
    this.omen.begin(until - now, true);
  }

  /** Hidden, or dark and still, or gone from the room it went quiet in. */
  private isGoneToGround(from: Room) {
    const { player, heart } = this.world;
    if (player.hiding?.isIn || player.room !== from) return true;
    return player.flashlight.intensity === 0 && player.room.shining === 0 && heart.isStill;
  }

  /** Whether the silence they took well comes to nothing (`GONE_TO_GROUND`). */
  private mayLetGo(hush: NonNullable<Rhythm["hush"]>) {
    // Once a silence, as it ends: not again each moment until it looks.
    if (hush.decided) return false;
    hush.decided = true;
    const wasLetGo = this.letGoLast;
    this.letGoLast = false;
    if (wasLetGo || this.isDemanded || recall<string[]>(SEARCHED, []).length === 0) return false;
    const half = (hush.until - hush.began) / 2;
    return hush.ground >= GONE_TO_GROUND * half && Math.random() < LETS_GO;
  }

  /** When they last had something to notice: a note written, a silence, or the opening ending. */
  private noticedAt(now: number) {
    const { entries } = this.world.notebook;
    // A guest's, while it's after one: the host's notebook is the host's.
    const last = !this.world.isHostsTurn ? (this.world.lastNoted() ?? -Infinity) : entries.length ? entries[entries.length - 1].time : -Infinity;
    return Math.max(last, this.openingEnds ?? now, this.lastHush);
  }

  /** How much likelier it is to go near them just now. */
  get nears() {
    // Before it has noticed them it keeps its distance, building or not: the first of it is off somewhere.
    if (this.hush || (this.world.hold.stage === 0 && this.phase === "build")) return 1;
    // Long with nothing they could have noticed, what it does comes where they'd hear it: one keeping to a room went two minutes
    // and more with all of it off at the far end of the house.
    return NEARS[this.phase] * (this.dryFor > DROUGHT ? DROUGHT_NEARS : 1);
  }

  /** Where they were when it went quiet: it comes there first, so that slipping away in the silence is worth it. */
  get hushedIn() {
    return this.hush?.from ?? null;
  }

  /** There's to be nothing at all. */
  get isHushed() {
    return this.hush !== null;
  }

  /** Back in a visit they left while it was looking for them (`kept.ts`): it still is, `after` seconds from now at the latest. */
  stillLooking(after: number) {
    this.searchAt = Math.min(this.searchAt, this.world.clock.time + after);
  }

  /** They've slipped it: gone dark, hidden, shut a door on it. A search due soon comes of it now. */
  lostThem() {
    const now = this.world.clock.time;
    if (this.hush || this.ghost.search || this.searchAt === Infinity || this.searchAt <= now || this.searchAt - now > LOST_WITHIN) return;
    this.searchAt = now;
  }

  /**
   * It had what it wanted of them, in the silence before it looked (`aims.ts`): it listened, and lets it be. What was coming
   * still comes, later. Not once it's looking.
   */
  averted() {
    const { hush } = this;
    if (!hush || hush.idle || this.ghost.search) return;
    const now = this.world.clock.time;
    hush.idle = true;
    hush.until = Math.min(hush.until, now + 1.5);
    this.searchAt = now + AVERTED_FOR * between(TRIES_AGAIN);
  }

  /** It's to come looking for them, and soon, however often it has. */
  demandSearch() {
    this.isDemanded = true;
    this.ghost.allow("search");
    this.searchAt = this.world.clock.time;
  }

  /** It's had what it wanted, and leaves them be. */
  settle() {
    // Already quiet, it stays as long as it was going to.
    if (this.phase !== "lull") this.begin("lull");
  }

  /** It has shown itself, however that was. */
  shown() {
    if (this.phase === "peak") this.until = this.world.clock.time + between(Math.random() < NOT_DONE ? ONCE_MORE : AFTER_SHOWN);
  }

  /** What it's done, so that the next is something else. */
  did({ name, visible }: Action) {
    this.times.set(name, (this.times.get(name) ?? 0) + 1);
    if (visible) this.lastShown = name;
    if (!visible || this.everShown.has(name)) return;
    this.everShown.add(name);
    remember(SHOWN_EVER, [...this.everShown]);
  }

  /** How ready it is to, next to how it would be otherwise. */
  readiness({ name, visible }: Action) {
    const { hold, notebook, player } = this.world;
    const times = this.times.get(name) ?? 0;
    const isOutside = !this.world.isIndoors(player.position);
    const hush = isOutside ? null : this.hush;
    // Nothing of its own while the house is only itself: from the yard only what's seen out there, or they'd come back in to
    // find it already worked on. And that only on the way up to it: at the motel every room is reached by way of outside, and
    // it was at the office window 14 s into a visit.
    if (this.isOpening && !(isOutside && visible && player.enteredAt === null)) return 0;
    if (ANY_TIME.has(name)) return hush && name !== "sign off" ? 0 : 1 / (1 + 0.3 * times);
    if (hush) return name === "search" && this.world.clock.time >= hush.until ? 1 : 0;
    // A search only comes out of a silence, or of being heard while it was near (`tryTo`), never as one more thing to do.
    if (name === "search") return 0;
    if (visible) {
      const fresh = (name === this.lastShown ? JUST_SHOWN : 1) / (1 + (this.ghost.favours(name) ? WORN_FAVOURED : WORN) * times);
      // From the yard it's somebody in the house they haven't been in yet.
      if (isOutside) return fresh;
      // Nothing, until they've had enough to wonder about.
      const shows = SHADOWS.has(name) ? SHADOW_SHOWS : SHOWS;
      if (hold.stage === 0) return this.world.notedCount() < ENOUGH_NOTED ? 0 : EARLY * fresh * shows[this.phase];
      return fresh * (this.phase === "lull" && hold.stage >= 2 ? Math.max(SHOWS_IN_LULL, shows.lull) : shows[this.phase]);
    }
    const worn = 1 / (1 + 0.15 * times);
    if (UNSEEN.has(name)) return FOUND[this.phase] * worn;
    return HAPPENS[this.phase] * worn;
  }
}
