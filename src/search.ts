import type { Player } from "./player";
import type { Collapse } from "./collapse";
import { Vector3 } from "./babylon";
import { ALL, CHEST_UP, CROOKED, HEAD_FORWARD, HEAD_HEIGHT, type Figure } from "./figure";
import type { Ghost, Haunting } from "./ghost";
import type { Taking } from "./taken";
import type { Glimpse } from "./glimpse";
import { breathLasts, type Hidden, type HideSpot } from "./hide";
import type { Door } from "./door";
import type { Room } from "./house";
import { happened, may } from "./gags";
import { speakingTime } from "./nerves";
import { floorAt } from "./rugs";
import { isRoadside } from "./site";
import { shuffled, vary, the } from "./vary";
import type { World } from "./world";

/** What it goes by most, when it's looking for them. Only dispatch's file says which. */
export type Sense = "light" | "sound" | "heart";
export const SENSES: Sense[] = ["light", "sound", "heart"];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How much more it makes of what it goes by, and less of the rest. */
const KEEN = 1.7;
const DULL = 0.65;
/**
 * A heart, to one that doesn't go by it, counts for less again (2026-12-05): with it coming near, fear has their heart at its height
 * whatever they do, and in the open, dark and still, that alone found them from two or three metres, through walls too, in nearly
 * every search. What they can't help shouldn't be what gives them away to one that goes by something else.
 */
const HEART_DULL = 0.35;
/** How much likelier it is to go where they are while they're giving themselves away like that, and while they aren't. */
const DRAWN = 1.6;
const LOST = 0.55;

/**
 * How it comes on (2026-12-08): seconds it stands where it left off before it sets off, and when in that it breathes in; seconds
 * from setting off to its full pace; and, cold, how fast it walks, how loud its breath and steps are, and how much longer it stops.
 */
const OPENS = [2.5, 4];
const OPENS_BREATHES = 0.9;
const WARMS_UP = 25;
const COLD_PACE = 0.65;
const COLD_LOUD = 0.6;
const COLD_STOPS = 0.4;
/**
 * How many rooms it looks into, for how many seconds each, and altogether at most, with one room more and `LASTS_MORE` seconds more
 * for each of their voice, heart and ways it has (2026-12-08). It was 5 to 8 rooms and up to 170 s, whatever it had: hidden well,
 * that was two minutes of footsteps far off with nothing to decide. With nothing of them it's blind and soon gives up; with all of
 * them it's thorough.
 */
const ROOMS = [3, 5];
const LOOKS_FOR = [3.4, 5.8];
const LASTS = 75;
const LASTS_MORE = 20;
/** With nothing of them yet, how much longer it takes to be sure: it doesn't know what it's listening for. */
const BLIND = 1.25;
/**
 * With their voice (2026-12-08), it calls their radio as dispatch, as often as this, from this many seconds in and this far apart,
 * and listens for where its own call comes out of their set, as loud as this to it. Answered, it has their voice too. The radio
 * left on for dispatch's help is how it finds them: the set is the thing it knows.
 */
const RADIO_CALLS = 2;
const RADIO_AFTER = [8, 16];
const RADIO_AGAIN = [25, 40];
const RADIO_RINGS = 0.45;
const WHERE_ARE_YOU = ["What's your location?", "Give me your twenty.", "Where are you right now?", "Say your position.", "Are you still in the house? Where?"];
/** With their heart, how much further off it feels it pounding, through walls as ever, and how loud its own stops beat with it. */
const HEART_REACH = 1.4;
const HEART_ECHO = 0.3;
/** With their ways, how much likelier it looks in a place they've hidden, and goes to a room with one. */
const WAYS_LOOKS = 2;
const WAYS_ROOM = 0.7;
/**
 * Unsure of them, now and then it goes off to the far end of the house rather than next door, every step heard going away: a
 * window to move, for whoever's listening. Only once it has looked in two rooms, and less sure than this.
 */
const GOES_FAR = 0.3;
/** Seconds it stops for when it thinks it has something, and how sure it is by then, 0..1. */
const STOPS_FOR = 2;
const SUSPECTS = 0.45;
/** How fast it forgets, per second. */
const FORGETS = 0.12;

/** How far it sees them by a light, and how soon that gives them away, per second: under a lamp, and by flashlight. */
const SEES = 9;
const LAMP = 0.85;
const FLASHLIGHT = 0.55;
/** The beam alone, with them out of its sight. */
const BEAM = 0.2;
/** Creeping, walking and running, how far off that's heard, and what's left of it through a wall. */
const CREEPING = 0.2;
const WALKING = 0.4;
const RUNNING = 1.6;
const HEARS = 7;
const THROUGH_WALL = 0.4;
/** A full fright, from where it starts to tell, and how far off. */
const POUNDING = 0.75;
const POUNDS_FROM = 0.3;
const FEELS = 5;
/** Near enough to touch, however dark and quiet. */
const TOUCHES = 0.85;
const TOUCHED = 0.55;
/**
 * Near enough to be made out at all, standing in the open in the dark, and how soon that does it at the nearest. A body in a
 * corner was as safe as one in a wardrobe, so hiding was worth nothing (2026-11-29). Passing close doesn't do it; lingering does.
 */
const CLOSE = 1.8;
const CLOSE_RATE = 0.75;
/**
 * Of that, standing quite still with no light, as dispatch tells them to (2026-12-05): measured, a player doing exactly that in the
 * open was found in every search, 29 of 29, so the advice was a lie. Still a gamble: near enough to touch is as before.
 */
const STILL_DARK = 0.45;
/**
 * However much they give away, it takes this many seconds at the least to be sure: a moment to see it coming and do something.
 * Rolled for each search.
 */
const SUREST = [2.6, 4];
/** How often its suspecting them shows, by what it goes by, and how much less sure it has to fall to show again. */
const TELLS = 0.85;
const TELLS_AGAIN = 0.5;
/** How many places in a room it walks through once it has stood and listened, and how close to them one may be, the surer it is. */
const SWEEPS = [1, 2];
// 0.7 until 2026-12-05: measured, one standing dark and still in the open, as dispatch says to, was found every time.
const SWEEP_TOWARD = 0.5;
const SWEEP_NEAR = 1.1;
/** What a noise they make counts for, and how well it has to hear one to go and see. */
const NOISE = 0.9;
const GOES_TO = 0.12;
/** How much longer it stops where its own thing has been left. */
const LINGERS = 2.6;
/** A noise made this near them is theirs. */
const THEIRS = 1.6;
/** Seconds their own radio talk still counts as what gave them away. */
const VOICE_LATELY = 15;

/** Hidden, how loud their breathing is to it, and from how far off, and what's left of a pounding heart. */
const BREATHING = 0.5;
const BREATH_HEARD = 3.2;
const MUFFLED = 0.75;
/**
 * And of that while they hold their breath, to one that doesn't go by the heart and to one that does (2026-12-05). With it standing
 * near, fear has their heart at its height whatever they do, so hidden and holding their breath they were still found in four
 * seconds by a heart they had no way to quiet: 14 finds out of 14, every one with it a metre or two off. Holding their breath is
 * what they can do, so it's what counts; one that goes by the heart hears it all the same, only less.
 */
const HELD_DOWN = 0.3;
const HELD_DOWN_HEART = 0.4;
/** Out in the open, standing still and breathing slow, how much of a pounding heart it still feels. */
const BREATHED_DOWN = 0.6;
/** Seconds behind theirs that it breathes, once it has listened for them, and how often it lets one of theirs go by unanswered. */
const ECHOES_AFTER = 0.45;
const SKIPS_ECHO = 0.3;
/**
 * Seconds it stands before its first breath. Every noise of theirs sends it on a little, so starting at once had it breathing
 * all the way across a room, as easy to follow as footsteps. Was 2, which left one breath to a stop.
 */
const SETTLES = 1.5;
/**
 * How many breaths, in and out, it takes one after the other each time it stops, before it starts holding still to listen. One,
 * and a stop was mostly over before the second: a single breath said somebody was there, and not that it was staying.
 */
const BREATHES = 2;
/** A light on in there. */
const GIVEAWAY = 0.35;
/** How likely it goes on to the room they keep going back to, when that's next and it hasn't looked there yet. */
const TRIES_HAUNT = 0.6;
/** How often it looks in one of the places to hide in a room, more for each time it knows they have, and if it has something. */
const LOOKS_IN = 0.35;
const KNOWN = 0.25;
const ONTO = 0.4;
/** And for a noise from inside with it standing there. */
const HEARD_THERE = 0.6;
/** Seconds it's at it, and how soon that gives them away, per second, more for each time. */
const AT_IT = [2.6, 3.6];
/**
 * A place it hasn't learned gives little away when it looks in (2026-12-05): at 0.2 a hidden first-timer was found in 10 searches
 * out of 10, by its looking in the very place, and "go dark, don't move" was a death sentence. A place it knows is as bad as ever,
 * so where to hide is the thing to learn, not whether.
 */
const LEAKS = 0.08;
const LEAKS_KNOWN = 1.6;
/** How often it sits down on the bed, for how long, and how soon that does. */
const SITS = 0.4;
const SITS_FOR = [6, 9];
const SITTING = 0.15;
/** With them under it, the least it sits, and how much short of their breath it gets up. */
const SITS_LEAST = 4;
const SITS_SPARE = 0.8;
/** Now and then (`gags.ts`), sat down, it sighs, long, like somebody at the end of a shift: this many seconds after. */
const SIGHS_AFTER = 1.8;
/** The top of a bed, as `bed` in furniture.ts is called. */
const BED_TOP = 0.5;

/**
 * How it looks for them goes by why it's still here (2026-12-05): what it's after, what gives them away, and how it ends, so that
 * a search says which ghost this is, and what gets them through one is learned from it, not from a rule.
 * - Unaware: somebody's in its house, and it's the frightened one. It puts the lamps on as it goes, and the light is what shows them.
 *   It ends with its lamps going out one after another, and its own business taken up again.
 * - Grieving: it's looking for somebody who lived here, not for them. It calls under its breath, looks in the beds, is slow to be
 *   sure of them, and sits down at the end of it and sighs.
 * - Unfinished: it's looking for its thing. It goes through drawers, and what of its they carry draws it. It ends going back to
 *   where it happened.
 * - Spiteful: it's looking for them. Half the time it lets the house come back, walks off, and comes back (`FEINT`).
 */
const LIGHTS_UP = 0.75;
/**
 * For one that puts the lamps on, seconds after it does that it's still blinking at its own light, and how much of them it sees by it
 * meanwhile: a lamp on over them was a find in three seconds, with nowhere to go (2026-12-05). The moment is theirs, to get out of
 * the light or behind something.
 */
const DAZZLED = 3;
const DAZZLED_SEES = 0.25;
/** Seconds between one of its lamps going out and the next, at the end. */
const LAMPS_OUT = 1.1;
/** How much longer one that isn't looking for them takes to be sure. */
const NOT_FOR_THEM = 1.3;
/** And one that's frightened itself, of whoever's in its house. */
const FRIGHTENED = 1.2;
/**
 * Seconds between its calls under its breath, walking, at most how many a search, and what it calls. Uncapped it was about fifteen
 * a search from five lines, and a voice heard that often is furniture.
 */
const CALLS_EVERY = [6, 10];
const CALLS_MOST = 3;
const CALLS = ["Where did you go", "Are you in here", "It's only me", "Come out now, it's late", "Where are you"];
/** How much likelier it looks in a bed, and how much more lying in one gives them away to it. */
const BEDS = 0.35;
const IN_ITS_BED = 1.6;
/** How likely one that's after its thing goes through what's in a room, stopping. */
const RUMMAGES = 0.7;
/**
 * How often a spiteful one pretends it's done: the outside comes back, it walks off, and this many seconds later it's back, from the
 * room they were in, without a sign, for this long and this many rooms. Once a search.
 */
const FEINTS = 0.25;
const FEINT = [7, 12];
const BACK_FOR = [28, 42];
const BACK_ROOMS = 2;

/**
 * With their ways (`taken.ts`), from the third stage, it looks for them as they would (2026-12-05): their boots, room after room,
 * and in their voice, low, calling each one. It calls the last clear in their voice too, and that's when it's over: it has filed a
 * report as them. How often it says a room, and at most how many.
 */
const SAYS_ROOM = 0.5;
const ROOMS_SAID = 3;
const ROOM_LINES = (room: string) => [`Checking ${the(room)}.`, `${cap(room)}. Nothing.`, `${cap(room)}, clear.`, "Clear.", `In ${the(room)} now.`];
const ALL_CLEAR = ["Nothing here.", "All clear. Coming out.", "Nobody here. Clear.", "That's clear."];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * A door leant on against it (2026-12-08): the first in a search it lets go of, goes on to another room, and comes back for that one
 * after, surer. It costs them nothing but tells it somebody's there: time to move, not a place to stay.
 */
const HELD_TELLS = SUSPECTS;
/**
 * Called out to in a search (2026-12-08), once a visit the right words end it, by why it's here: told to stay where it is, one
 * that's frightened of whoever's in its house runs; told who it is, one looking for somebody else knows it's the wrong one. One after
 * its thing has nothing to be told. To a spiteful one any voice is what it was listening for. Wrong, it comes to the voice.
 */
export type Called = "answer" | "come" | "stay" | "name";
const TURNS_AWAY: Record<Haunting["name"], Called[]> = { unaware: ["stay"], grieving: ["answer", "name"], unfinished: [], spiteful: [] };
const CALLED_TELLS = 0.15;
const SPITE_HEARS = 0.35;
/** How often a spiteful one, coming into a lit room on its way, puts the lamp out: it leaves no light to be seen against. */
const PUTS_OUT = 0.6;
/** With their heart, how much more it makes of it pounding. */
const HAS_HEART = 1.35;

/** How bright lamps glare for one that goes by light, and for how long, and how many beats it keeps of their heart. */
const GLARE = 2.1;
const GLARES_FOR = 0.9;
const BEATS = 5;

/** Seconds from finding them to being there. */
const RUSHES = 1.3;
const STEP_GAP = 0.2;
/** How often they hear it coming. Otherwise there's nothing until it's there. */
const HEARD_COMING = 0.3;
/** How far in front of them its face is, or failing that. How long it's there is in `TAKES_FOR`. */
const IN_FRONT = [0.95, 0.65];
const NEARER = 0.22;
const GONE_DARK = 0.6;
const FIRM = 0.62;
/**
 * As it takes them, what light its body gives back, and its edge. 0.0025 here (2026-11-29) made it a grey man at arm's length, the
 * very look dropped everywhere else: it's near black, seen by its edge against the stuttering light and its eyes.
 */
const TAKES_PRESENCE = 0.0007;
const TAKES_RIM = 2.2;
/**
 * How much of a face it has when it has them (2026-12-10), as `looks` gives it: up to three times the most it has anywhere
 * else, and whatever it had before. Up close, the face is drawn at under a third of that (`shadowForm.ts`), so this is a pale
 * smear with dark hollows round the eyes in their shaking light, not features. Without it, the catch was the same outline as
 * every sighting with two red points in it.
 */
const TAKES_FACE = 2.6;
/** The first time it has them: from 2 up its eyes are wet and its hands pale (`shadowForm.ts`); this is a fainter face round them. */
const FIRST_FACE = 2.1;
const CALMS = 0.4;
const LEARNS = 0.14;

/**
 * Now and then (`gags.ts`), stopping to listen, the telephone rings, and it goes and answers it. It lets it ring this many seconds
 * first, standing where it is, then walks to it, audibly; it's on the line this long, says a few words low in their voice this
 * far in, puts it down and carries on looking. Not until it's been looking this long, not with the telephone or them this near
 * it, and only so often when it could.
 */
const LETS_RING = [4, 6.5];
const RINGS_ON = 60;
const ON_THE_LINE = [7, 10];
const SAYS_AFTER = 3.2;
const CALLED_AFTER = 15;
const PHONE_AWAY = 4;
const ANSWERS_PHONE = 0.35;
const ON_THE_PHONE = ["No. ...Not yet.", "Yes. ...Still here.", "No. ...Still looking."];
/** Where it stands to answer it, from the telephone, into the hallway. */
const AT_PHONE = 0.55;
/** How loud it rang, for whether they heard it picked up (as the ghost's own ringing, `sound` on "phone"). */
const PHONE_HEARD = 1.8;

/** How much they're giving themselves away just now by what it goes by, as a draw to where they are. */
export function drawToThem({ sense, world }: Ghost) {
  const { player, heart } = world;
  if (sense === "sound") return heart.isRunning ? DRAWN : heart.isStill ? LOST : 1;
  if (sense === "heart") return heart.intensity > POUNDS_FROM ? DRAWN : LOST;
  return player.room.shining > 0 || player.flashlight.intensity > 0 ? DRAWN : LOST;
}

/**
 * It goes from room to room, opening doors, and stops in each to look and listen. Light, moving about and a pounding heart
 * give them away, and something thrown sends it elsewhere. It knows no more than that: it starts with where they were.
 */
export class Search {
  private endsAt: number;
  private readonly began: number;
  /** It has gone to answer the telephone, and how far it's got with that. */
  private call: { stage: "ringing" | "going" | "on"; until: number; began: number } | null = null;
  private hasCalled = false;
  private roomsLeft: number;
  /** How many of their voice, heart and ways it has. */
  private readonly knows: number;
  private radioCalls = 0;
  /** When its stops last beat with their heart, so that two stops close together don't beat over each other. */
  private echoedAt = -Infinity;
  private nextRadio: number;
  private readonly looked = new Set<Room>();
  private goal: Room;
  /** Until when it stands and listens. 0 while it's walking. */
  private until = 0;
  /** 0..1, how sure it is. */
  private notice = 0;
  /** When it'll be on them. */
  private arrivesAt: number | null = null;
  /** Where it stands breathing, and its next breath, in or out. */
  private standsAt = Vector3.Zero();
  private breathAt = 0;
  private breathIn = true;
  /** Breaths still to take before it listens. */
  private unbroken = 0;
  /** It has stopped to listen for theirs, and since then it breathes when they do, and the last of theirs it answered. */
  private isListening = false;
  private echoes = false;
  private answered = 0;
  private wasCloseBy = false;
  /** It's on its way to look in there, or at it. */
  private checking: { spot: HideSpot; isThere: boolean; leaks: number } | null = null;
  private readonly checked = new Set<HideSpot>();
  /** It heard somebody in there. */
  private onto: HideSpot | null = null;
  /** The fastest it can become sure, per second. */
  private readonly surest: number;
  /** Why it's still here, which says how it looks (see `LIGHTS_UP`). */
  private readonly way: Haunting["name"];
  /** It's looking as them, in their boots and their voice. */
  readonly isAsThem: boolean;
  private roomsSaid = 0;
  /** The lamps it put on, for one that does, and when. */
  private readonly itsLamps: Room[] = [];
  private readonly litAt = new Map<Room, number>();
  /** When it next calls under its breath, for one that does, and how many it has. */
  private nextCall = 0;
  private calls = 0;
  /** It's pretending it's done, until then, and they were here when it did. */
  private feint: { until: number; from: Room } | null = null;
  private hasFeinted = false;
  /** What's giving them away just now, by what it would take of them, and whether it heard their radio. */
  private parts = { light: 0, sound: 0, heart: 0 };
  private heardVoiceAt = -Infinity;
  /** It has shown that it suspects them, until it's less sure again. */
  private hasTold = false;
  /** Where it's still to walk in this room, and the rooms it has walked. */
  private sweeping: Vector3[] | null = null;
  private readonly swept = new Set<Room>();
  /** A door was held against it, and the room behind it it'll come back for. */
  private wasHeld = false;
  /** That hold came while it feigned going (`comeBack`). */
  private heldInFeint = false;
  private backFor: Room | null = null;
  /** Called out to, and that ended it. */
  private calledOff = false;
  /** Until when it stands where it left off, listening, before it sets off. 0 once it has. */
  private opensUntil = 0;
  private setOffAt = Infinity;

  /**
   * Who it's looking for. Playing together the ghost can turn to someone else (`pursuit.ts`), and the search ends there.
   */
  private readonly officer: Player;

  constructor(
    private world: World,
    private ghost: Ghost,
    from: Room,
  ) {
    this.officer = world.player;
    this.knows = (["voice", "heart", "ways"] as const).filter((what) => world.taken.has(what)).length;
    this.endsAt = world.clock.time + LASTS + LASTS_MORE * this.knows;
    this.roomsLeft = Math.round(between(ROOMS)) + this.knows;
    this.nextRadio = world.clock.time + between(RADIO_AFTER);
    this.began = world.clock.time;
    this.way = ghost.haunting.name;
    this.surest = 1 / between(SUREST) / (this.way === "grieving" ? NOT_FOR_THEM : this.way === "unaware" ? FRIGHTENED : 1) / (this.knows === 0 ? BLIND : 1);
    this.isAsThem = world.taken.has("ways") && world.hold.stage >= 2;
    this.nextCall = world.clock.time + between(CALLS_EVERY) / 2;
    this.goal = from;
    // It doesn't set off at once: it stands where it left off and listens, one long breath in, and then goes (`OPENS`).
    ghost.halt();
    this.opensUntil = world.clock.time + between(OPENS);
    const at = ghost.head;
    world.clock.after(OPENS_BREATHES, () => ghost.search === this && this.opensUntil > 0 && world.audio.breath(at, true, this.loudness));
    // It goes quiet outside, and every lamp knows. With none on where they are, the one in their hand does.
    world.audio.hold(true);
    for (const room of world.rooms) if (room.lit) room.flicker.start(0.5);
    const { player } = world;
    if (!player.room.lit && player.flashlight.intensity > 0) player.flicker.start(0.35);
    this.tell();
  }

  /**
   * 0..1, how far it has warmed to it (2026-12-08): from the start, by time, or by how sure it is, whichever's further. It used to
   * look at full pace from the first second, so the change from the house's own doings to being hunted was a step. Now it starts
   * slow and unsure, and comes on as it goes or as it gets onto them.
   */
  private get warmth() {
    return Math.min(1, Math.max(0, (this.world.clock.time - this.setOffAt) / WARMS_UP, this.notice / SUSPECTS));
  }

  /** How fast it walks, against its usual (`Ghost.move`). */
  get pace() {
    return COLD_PACE + (1 - COLD_PACE) * this.warmth;
  }

  /** How loud its breath and steps are, against their usual. */
  get loudness() {
    return COLD_LOUD + (1 - COLD_LOUD) * this.warmth;
  }

  /** Seconds until it's in front of them. Null until it has found them. */
  get scareIn() {
    return this.arrivesAt === null ? null : Math.max(0, this.arrivesAt - this.world.clock.time);
  }

  /** It heard something, from 0 to 1 as loud as that was to it. */
  hear(at: Vector3, heard: number, by?: Player) {
    const { officer } = this;
    if (this.arrivesAt !== null || this.feint) return;
    // Only what the one it's looking for does gives them away. Another officer's steps beside where they hide were theirs.
    const isTheirs = by === officer && Vector3.Distance(at, officer.position) < THEIRS;
    // Their radio, talking, where they are: if that's how it has them, it's their voice it takes.
    if (isTheirs && this.world.walkie.isTalking && heard >= GOES_TO) this.heardVoiceAt = this.world.clock.time;
    if (isTheirs) this.notice += NOISE * heard * this.keenness("sound");
    if (heard < GOES_TO || this.call) return;
    // A voice in a wardrobe is all it needs.
    const spot = isTheirs ? officer.hiding?.spot : undefined;
    if (spot) {
      if (this.checking?.isThere && this.checking.spot === spot) {
        this.notice += HEARD_THERE;
        return;
      }
      this.checked.delete(spot);
      this.onto = spot;
    }
    const room = this.world.roomAt(at);
    this.looked.delete(room);
    if (room !== this.goal || this.until > 0) {
      this.checking = null;
      this.go(room);
    }
  }

  /** False once it's over, whether or not it found them. */
  update(dt: number) {
    const { world, ghost } = this;
    const { clock, player } = world;
    // Playing together it can turn to someone else mid-search (`pursuit.ts`): what it had on the one before isn't on them.
    if (player !== this.officer) return this.lose();
    if (this.calledOff) {
      if (!world.noAttacks && !world.lost.elsewhere) ghost.rhythm.omen.cameThrough();
      return this.way === "grieving" ? this.lose(true) : this.end();
    }
    const now = clock.time;
    // Gone outside, they're lost to it, as when it gives up anywhere else.
    if (!world.isIndoors(player.position)) return this.giveUp();
    if (this.arrivesAt !== null) {
      if (now < this.arrivesAt) return true;
      this.catch();
      return this.end();
    }
    if (this.feint) {
      ghost.openDoors();
      if (now < this.feint.until) return true;
      this.comeBack();
      return true;
    }

    if (this.call) return this.onCall(now);
    this.callOut(now);
    this.callRadio(now);
    const exposure = this.exposure() + world.keepsakes.exposure(ghost.playerDistance) + (world.child?.exposure(ghost.playerDistance) ?? 0);
    this.notice = Math.max(0, this.notice + (Math.min(exposure, this.surest + FORGETS) - FORGETS) * dt);
    if (!this.hasTold && this.notice > SUSPECTS) this.suspect();
    else if (this.hasTold && this.notice < SUSPECTS * TELLS_AGAIN) this.hasTold = false;
    if (world.noAttacks) this.notice = Math.min(this.notice, 0.99);
    else if (this.notice >= 1) {
      this.find();
      return true;
    }
    // Over in time even if noises keep sending it on before it ever finishes a stop. Not halfway into looking in something.
    if (now > this.endsAt && !this.checking?.isThere) {
      this.noteUnfound();
      return this.done();
    }
    if (this.opensUntil > 0) {
      if (now >= this.opensUntil) this.go(this.goal);
      return true;
    }
    if (this.until === 0) {
      ghost.openDoors();
      if (this.checking && !ghost.isMoving) this.lookIn(this.checking);
      else if (this.sweeping && !ghost.isMoving) this.sweepOn();
      // Where it has something, it stays the longer. On the way, it stops for it once in each room, or it would never get there.
      else if (!ghost.isMoving) this.stop(between(LOOKS_FOR) + (this.notice > SUSPECTS ? STOPS_FOR : 0));
      else if (!this.checking && this.notice > SUSPECTS && ghost.playerDistance < SEES && !this.looked.has(ghost.room)) this.stop(STOPS_FOR);
      return true;
    }
    if (!this.wasCloseBy && ghost.playerInRoom && world.canHear(ghost.head, 1.1, false)) this.wasCloseBy = true;
    this.breathe(now);
    if (now < this.until) return true;
    if (!this.checking && !this.sweeping && this.startSweep()) return true;
    if (this.sweeping) {
      this.sweepOn();
      return true;
    }
    if (!this.checking && this.startChecking()) return true;
    this.noteUnfound();
    this.checking = null;
    const arrived = ghost.room === this.goal;
    // However often a noise has sent it somewhere else.
    if (now > this.endsAt || (arrived && --this.roomsLeft <= 0)) return this.done();
    this.go(arrived ? this.next() : this.goal);
    return true;
  }

  private go(room: Room) {
    // Anything that sends it somewhere ends its standing still at the start.
    if (this.opensUntil > 0) {
      this.opensUntil = 0;
      this.setOffAt = this.world.clock.time;
    }
    this.goal = room;
    this.until = 0;
    this.sweeping = null;
    this.ghost.walkTo(room, true);
  }

  /** Stands there, breathing; `exactly` for a time that mustn't be stretched (a sit capped to their breath). */
  private stop(seconds: number, exactly = false) {
    const { world, ghost } = this;
    const { clock } = world;
    if (this.mayTakeCall()) return this.takeCall();
    ghost.halt();
    // Its own thing, lying there, is something to stop for. Not yet warmed to it, it stands longer.
    const { own } = world.keepsakes;
    this.until = clock.time + (exactly ? seconds : seconds * (!own.held && own.isFound && own.isAt(ghost.room) ? LINGERS : 1) * (1 + COLD_STOPS * (1 - this.warmth)));
    if (!this.looked.has(ghost.room) && !this.checking) this.cameInto(ghost.room);
    this.looked.add(ghost.room);
    if (ghost.room.lit) ghost.room.flicker.start(0.6);
    this.tell();
    // With their heart, where it stops it beats with theirs, softly: it's listening for it.
    if (world.taken.has("heart") && ghost.sense !== "heart" && clock.time - this.echoedAt > 3) {
      this.echoedAt = clock.time;
      const gap = 60 / world.heart.pulse.bpm;
      for (let i = 0; i < 3; i++) clock.after(0.4 + i * gap, () => ghost.search === this && this.isStopped && world.audio.houseBeat(ghost.head, HEART_ECHO));
    }
    this.standsAt = ghost.head;
    this.breathAt = clock.time + SETTLES;
    this.breathIn = true;
    this.unbroken = BREATHES;
  }

  /**
   * Standing there, it breathes as the living do. It has no need to: it's to be heard, and it stops to hear. When they hold their
   * breath where it could hear them, so does it, listening for theirs. When they let it go, it starts again a moment after,
   * and from then on it breathes when they do, a breath behind, as `echo` is a step behind. Only while they're hidden.
   */
  private breathe(now: number) {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    if (!this.isStill(this.standsAt)) return;
    const hiding = player.hiding?.isIn ? player.hiding : null;
    if (!hiding) this.isListening = this.echoes = false;
    else if (hiding.isHolding && ghost.playerDistance < BREATH_HEARD) {
      this.isListening = true;
      return;
    } else if (this.isListening) {
      this.isListening = false;
      this.echoes = true;
      this.answered = hiding.breathedAt;
    }
    if (hiding && this.echoes) {
      if (hiding.breathedAt <= this.answered) return;
      this.answered = hiding.breathedAt;
      if (Math.random() < SKIPS_ECHO) return;
      const [at, inward] = [this.standsAt, hiding.breathedIn];
      clock.after(ECHOES_AFTER, () => this.isStill(at) && audio.breath(at, inward, this.loudness));
      return;
    }
    if (now < this.breathAt) return;
    audio.breath(this.standsAt, this.breathIn, this.loudness);
    // A breath, in and out, and then it holds still and listens, as long as the breath took or longer. Now and then another.
    const listens = !this.breathIn && --this.unbroken <= 0 && Math.random() > 0.2;
    this.breathAt = now + (this.breathIn ? 1.1 : listens ? 3.5 + 4 * Math.random() : 1.4);
    this.breathIn = !this.breathIn;
  }

  /** The first time it stops in a room: as itself, by why it's here, or as them. */
  private cameInto(room: Room) {
    const { world, ghost } = this;
    const { audio, clock } = world;
    if (this.isAsThem) {
      if (this.roomsSaid < ROOMS_SAID && Math.random() < SAYS_ROOM) {
        this.roomsSaid++;
        const line = vary("search as them room", ROOM_LINES(room.name));
        const at = ghost.head;
        clock.after(0.6 + Math.random(), () => this.isStill(at) && audio.mutter(at, speakingTime(line), line));
      }
    }
    if (this.way === "unaware" && !room.lit && !room.dead && Math.random() < LIGHTS_UP) {
      // Who's there? It puts the light on.
      clock.after(0.5 + 0.6 * Math.random(), () => {
        if (this.ghost.search !== this || room.lit) return;
        room.setLit(true);
        audio.click(room.light.position);
        this.itsLamps.push(room);
        this.litAt.set(room, this.world.clock.time);
      });
    } else if (this.way === "spiteful" && room.lit && room !== world.player.room && Math.random() < PUTS_OUT) {
      clock.after(0.4 + 0.5 * Math.random(), () => {
        if (this.ghost.search !== this || !room.lit || room === this.officer.room) return;
        room.setLit(false);
        audio.click(room.light.position);
      });
    } else if (this.way === "unfinished" && Math.random() < RUMMAGES) {
      // Through what's in here, for its thing.
      const at = ghost.position.add(new Vector3(0, 0.8, 0));
      const isThere = () => this.ghost.search === this && this.until > 0 && this.arrivesAt === null && !this.feint;
      clock.after(0.8 + Math.random(), () => isThere() && audio.drawer(at));
      clock.after(2 + Math.random(), () => isThere() && audio.rustle(at));
    }
  }

  /**
   * With their voice, it calls their radio as dispatch (`RADIO_CALLS`), and listens for where it comes out. Not while their set is
   * off, or busy with the real thing. Only the host's: the set, the notebook and what it has taken are the host's, and while it's
   * after a guest `world.player` is that guest's stand-in (`pursuit.ts`), so `world.sign` says whose search it is.
   */
  private callRadio(now: number) {
    const { world, ghost, officer } = this;
    const { walkie, clock, notebook } = world;
    if (!world.taken.has("voice") || this.radioCalls >= RADIO_CALLS || now < this.nextRadio || this.arrivesAt !== null || this.feint || this.call || officer !== world.player || world.sign !== "12") return;
    this.nextRadio = now + between(RADIO_AGAIN);
    if (walkie.isOff || !walkie.isFree || walkie.isSignedOff || walkie.isAway) return;
    this.radioCalls++;
    walkie.impersonate(vary("search radio", WHERE_ARE_YOU), false);
    // Where its own voice comes out of a set, somebody is.
    clock.after(1.4, () => {
      if (ghost.search !== this || walkie.isOff || this.arrivesAt !== null) return;
      world.makeNoise(officer.position.clone(), RADIO_RINGS, officer);
    });
    if (this.radioCalls === 1) {
      const text = vary("note radio search", ["Dispatch asked where I was. Right then, with it in the house looking", "The radio asked for my location. In the middle of it", "Dispatch wanted my position. While it was looking for me"]);
      notebook.addOnceOver({ text, kind: "voice", room: officer.room.name, weight: 2 }, { after: 3 });
    }
  }

  /** Walking, one that's looking for somebody else calls under its breath. Not as them: then it's their voice, and their job. */
  private callOut(now: number) {
    const { ghost, world } = this;
    if (this.way !== "grieving" || this.isAsThem || this.calls >= CALLS_MOST || now < this.nextCall || !ghost.isMoving || this.checking) return;
    this.nextCall = now + between(CALLS_EVERY);
    if (!world.canHear(ghost.head, 0.9, false)) return;
    this.calls++;
    world.audio.whisper(ghost.head, vary("search call", CALLS));
  }

  private mayTakeCall() {
    const { world, ghost } = this;
    const { telephone, player, clock } = world;
    const { hallway } = world.house.rooms;
    if (this.hasCalled || this.checking || this.notice > SUSPECTS || telephone.isRinging || world.walkie.isBusy || clock.time - this.began < CALLED_AFTER) return false;
    if (player.room === hallway || ghost.room === hallway || Vector3.Distance(player.position, telephone.at) < PHONE_AWAY) return false;
    return Math.random() < ANSWERS_PHONE && may("phone call");
  }

  /** The telephone rings. It stops where it is, and lets it. */
  private takeCall() {
    const { clock, telephone } = this.world;
    happened("phone call");
    this.hasCalled = true;
    this.ghost.halt();
    this.until = 0;
    telephone.ring(RINGS_ON);
    this.call = { stage: "ringing", until: clock.time + between(LETS_RING), began: clock.time };
  }

  private onCall(now: number) {
    const { call, ghost, world } = this;
    const { telephone, clock, audio, notebook } = world;
    if (!call) return true;
    if (call.stage === "ringing") {
      if (now < call.until) return true;
      call.stage = "going";
      const at = telephone.at;
      ghost.creepTo(world.house.rooms.hallway, new Vector3(at.x - AT_PHONE, 0, at.z), true);
      return true;
    }
    if (call.stage === "going") {
      ghost.openDoors();
      if (ghost.isMoving) return true;
      // Somebody got there first.
      if (!telephone.isRinging) return this.offCall(now);
      telephone.pickUp();
      call.stage = "on";
      call.until = now + between(ON_THE_LINE);
      const line = vary("on the phone", ON_THE_PHONE);
      const at = ghost.head;
      clock.after(SAYS_AFTER, () => this.call?.stage === "on" && audio.mutter(at, speakingTime(line), line));
      if (world.canHear(telephone.at, PHONE_HEARD, false)) {
        const text = vary("note phone answered", ["Something stopped looking for me to answer the telephone", "The telephone rang. It went and answered it", "It picked up the telephone. It's on the telephone"]);
        notebook.addOnceOver({ text, kind: "phone", room: world.house.rooms.hallway.name, weight: 1.5 }, { done: () => this.call === null, after: 0.5 });
      }
      return true;
    }
    if (now < call.until) return true;
    telephone.hangUp();
    return this.offCall(now);
  }

  /** Back to looking for them, with the time it was gone given back. */
  private offCall(now: number) {
    this.endsAt += now - (this.call?.began ?? now);
    this.call = null;
    this.go(this.goal);
    return true;
  }

  /** What it goes by shows in how it goes about it: at lamps, listening, or in time with their heart. */
  private tell() {
    const { ghost, world } = this;
    const { audio, clock, heart } = world;
    const at = ghost.head;
    if (ghost.sense === "light") {
      const { room } = ghost;
      const lamps = world.rooms.filter((r) => r.lit && (this.looked.size === 0 || r === room));
      for (const lamp of lamps) {
        lamp.flicker.surge(GLARES_FOR, GLARE);
        audio.surge(lamp.light.position, GLARES_FOR);
      }
    } else if (ghost.sense === "sound") {
      // As somebody would who can't see, and then they listen.
      for (let i = 0; i < 3; i++) clock.after(0.5 + i * 0.42, () => ghost.search === this && audio.tick(at));
    } else {
      const gap = 60 / heart.pulse.bpm;
      for (let i = 0; i < BEATS; i++) {
        clock.after(0.3 + i * gap, () => ghost.search === this && audio.houseBeat(ghost.head, 0.75));
        clock.after(0.3 + i * gap + 0.22, () => ghost.search === this && audio.houseBeat(ghost.head, 0.45));
      }
    }
  }

  /** Stood where it stopped, listening, not creeping to a place in the room. */
  get isStopped() {
    return this.until > this.world.clock.time && this.arrivesAt === null;
  }

  private isStill(at: Vector3) {
    return this.ghost.search === this && this.until > 0 && this.arrivesAt === null && Vector3.DistanceSquared(at, this.ghost.head) < 0.01;
  }

  /** On through a doorway, and where it hasn't been if it can. */
  private next() {
    const { links } = this.world.house;
    const { room } = this.ghost;
    // Got there another way: it's looked.
    if (this.backFor === room) this.backFor = null;
    if (this.backFor) {
      const back = this.backFor;
      this.backFor = null;
      return back;
    }
    const joined = links.filter((l) => l.rooms.includes(room)).map((l) => (l.rooms[0] === room ? l.rooms[1] : l.rooms[0]));
    const fresh = joined.filter((r) => !this.looked.has(r));
    const { own } = this.world.keepsakes;
    const lies = fresh.find((r) => !own.held && own.isFound && own.isAt(r));
    if (lies) return lies;
    // With their ways, it goes where they'd hide: a room with a place they've used.
    const theirs = this.world.taken.has("ways") ? fresh.find((r) => this.world.hides.some((h) => h.room === r && h.known > 0)) : undefined;
    if (theirs && Math.random() < WAYS_ROOM) return theirs;
    // Unsure, now and then it goes off to the far end of the house: heard going away, a window to move.
    if (this.notice < SUSPECTS / 2 && this.looked.size >= 2 && Math.random() < GOES_FAR) {
      const { position } = this.officer;
      // Only where a doorway goes, or its way there is through walls (`Ghost.route`), and one of the two furthest, not always the same.
      const far = this.world.rooms
        .filter((r) => !this.looked.has(r) && r !== room && links.some((l) => l.rooms.includes(r)))
        .sort((a, b) => Vector3.DistanceSquared(b.light.position, position) - Vector3.DistanceSquared(a.light.position, position))
        .slice(0, 2);
      const pick = far[Math.floor(Math.random() * far.length)];
      if (pick) return pick;
    }
    // It has learned where they keep going back to, and looks there first when it's next door.
    const { haunt } = this.world.habits;
    if (haunt && fresh.includes(haunt) && Math.random() < TRIES_HAUNT) return haunt;
    const choices = fresh.length > 0 ? fresh : joined;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  /**
   * Having stood and listened, it walks the room, slowly, to a place or two in it. Where it's surer, one of them is nearer where
   * they are, which it doesn't know but has a feeling for. Anyone standing in the open near its way is likely found.
   */
  private startSweep() {
    const { ghost, world } = this;
    const { room } = ghost;
    if (this.swept.has(room) || ghost.room !== this.goal) return false;
    this.swept.add(room);
    const points: Vector3[] = [];
    const count = Math.round(between(SWEEPS));
    const { player } = world;
    for (let i = 0; i < count; i++) {
      let at: Vector3 | null = null;
      if (player.room === room && !player.hiding?.isIn && Math.random() < SWEEP_TOWARD * Math.min(1, 0.6 + this.notice)) {
        for (let k = 0; k < 8 && !at; k++) {
          const p = player.position.add(new Vector3((Math.random() - 0.5) * 2 * SWEEP_NEAR, 0, (Math.random() - 0.5) * 2 * SWEEP_NEAR));
          p.y = 0;
          if (room.contains(p) && room.isClear(p, 0.3)) at = p;
        }
      }
      at ??= room.randomPoint();
      points.push(at);
    }
    this.sweeping = points;
    this.sweepOn();
    return true;
  }

  /** On to the next place, or done and listening once more. */
  private sweepOn() {
    const { ghost } = this;
    const next = this.sweeping?.shift();
    if (!next) {
      this.sweeping = null;
      this.stop(between(LOOKS_FOR) / 2 + (this.notice > SUSPECTS ? STOPS_FOR : 0));
      return;
    }
    this.until = 0;
    ghost.creepTo(ghost.room, next, true);
  }

  /**
   * It's nearly sure, and it shows in what it goes by: the lamp by them buzzes or their beam gutters, its steps stop and it clicks
   * its tongue, or their own heart is suddenly loud. Not always, and not always plainly: a moment to put the light out or keep still.
   */
  private suspect() {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    this.hasTold = true;
    // Onto them where they hide: if they get away with it, it knows the place.
    if (this.officer.hiding?.isIn) this.officer.hiding.noticed = true;
    if (Math.random() > TELLS) return;
    const plain = 0.4 + 0.6 * Math.random();
    if (ghost.sense === "light") {
      if (player.room.lit && Math.random() < 0.6) {
        audio.surge(player.room.light.position, 0.5 * plain);
        player.room.flicker.start(0.15 + 0.25 * plain);
      } else if (player.flashlight.intensity > 0) {
        player.flicker.start(0.15 + 0.3 * plain);
      }
    } else if (ghost.sense === "sound") {
      if (!this.checking && !this.sweeping) ghost.halt();
      clock.after(0.5 + 0.6 * Math.random(), () => ghost.search === this && this.arrivesAt === null && audio.tick(ghost.head));
    } else {
      audio.heartbeat(0.45 + 0.4 * plain);
      clock.after(0.3, () => ghost.search === this && audio.heartbeat(0.35 + 0.3 * plain));
    }
  }

  /** Goes to look in one of the places to hide here, whether or not they're in it. */
  private startChecking() {
    const { ghost } = this;
    const onto = this.notice > SUSPECTS / 2 ? ONTO : 0;
    const spots = shuffled(this.world.hides.filter((s) => s.room === ghost.room && !this.checked.has(s))).sort((a, b) => b.known - a.known);
    // One that's looking for somebody who lived here looks where they'd have been: in bed.
    const beds = (s: HideSpot) => (this.way === "grieving" && s.kind === "bed" ? BEDS : 0);
    const spot = spots.find((s) => s === this.onto) ?? spots.find((s) => Math.random() < LOOKS_IN + KNOWN * s.known * (this.world.taken.has("ways") ? WAYS_LOOKS : 1) + onto + beds(s));
    if (!spot) return false;
    this.onto = null;
    this.checked.add(spot);
    this.checking = { spot, isThere: false, leaks: 0 };
    this.until = 0;
    ghost.creepTo(ghost.room, spot.front, true);
    return true;
  }

  /** Right up to it. */
  private lookIn(checking: NonNullable<Search["checking"]>) {
    const { audio, clock } = this.world;
    const { spot } = checking;
    checking.isThere = true;
    const sits = spot.kind === "bed" && Math.random() < SITS;
    checking.leaks = (sits ? SITTING : LEAKS * (1 + LEAKS_KNOWN * spot.known)) * (this.way === "grieving" && spot.kind === "bed" ? IN_ITS_BED : 1);
    // Over them.
    if (sits) this.ghost.position.set(spot.eye.x - 0.2, 0, spot.eye.z);
    // The mattress goes down under it (`weight.ts`), and comes back when it's gone.
    if (sits && spot.place.solid !== "table") this.ghost.weight.press(new Vector3(spot.eye.x - 0.2, BED_TOP, spot.eye.z));
    // Never longer over them than a breath they could hold through it: frightened, that's six seconds, and it sat for up to nine,
    // so they gasped right under it whatever they did (2026-12-08).
    const isUnder = this.world.player.hiding?.spot === spot;
    const sitsFor = isUnder ? Math.min(between(SITS_FOR), Math.max(SITS_LEAST, breathLasts(this.world.heart.nerves) - SITS_SPARE)) : between(SITS_FOR);
    this.stop(sits ? sitsFor : between(AT_IT), sits && isUnder);
    if (sits) {
      audio.groan(spot.eye);
      clock.after(0.5, () => audio.rock(spot.eye, 1));
      // Only when there's somebody to hear it, or it's used up for nothing.
      const { player } = this.world;
      const under = player.hiding?.spot === spot;
      if ((under || this.world.canHear(spot.eye, 1, false)) && may("sigh")) {
        happened("sigh");
        const at = this.ghost.head;
        clock.after(SIGHS_AFTER, () => {
          // Not once it has found them, or gone: it sighed over the catch.
          if (this.ghost.search !== this || this.arrivesAt !== null || this.checking !== checking) return;
          audio.sigh(at);
          if (!under || player.hiding?.spot !== spot) return;
          const on = spot.place.solid === "table" ? "the table" : "the bed";
          const text = vary("note sigh", [`It sat on ${on}. Right over me. It sighed`, `It sat down on ${on} I'm under, and sighed. Like it was tired of looking`, `It sat on ${on} and let out a long breath. Like somebody at the end of a shift`]);
          this.world.notebook.addOnceOver({ text, kind: "sigh", room: spot.room.name, weight: 2 }, { after: 2.5 });
        });
      }
    } else if (spot.kind === "wardrobe") {
      clock.after(0.5, () => audio.scratch(spot.eye));
    } else {
      clock.after(0.4, () => audio.swish(spot.eye));
    }
  }


  /** A door leant on against it from now on only holds it a moment. */
  get shoves() {
    return this.wasHeld;
  }

  /**
   * They held the door against it, to the end. The first time, it lets go and goes on to another room, and comes back for that one:
   * it knows now. True if it let go.
   */
  heldOff(door: Door) {
    // On its way to the phone, it goes through; pretending it's gone, it doesn't give itself away.
    if (this.wasHeld || this.arrivesAt !== null || this.call) return false;
    this.wasHeld = true;
    this.heldInFeint = this.feint !== null;
    const { world, ghost } = this;
    const behind = door.rooms[0] === ghost.room ? door.rooms[1] : door.rooms[0];
    this.notice = Math.max(this.notice, HELD_TELLS);
    if (!this.hasTold && !this.feint) this.suspect();
    this.backFor = behind;
    this.looked.delete(behind);
    this.swept.delete(behind);
    this.roomsLeft++;
    const elsewhere = world.house.links
      .filter((l) => l.rooms.includes(ghost.room) && !l.rooms.includes(behind))
      .map((l) => (l.rooms[0] === ghost.room ? l.rooms[1] : l.rooms[0]));
    // Nowhere else to go from here: it stands outside, and listens.
    if (this.feint) {
      // Pretending it's gone, it goes on going, every step heard, another way.
      if (elsewhere.length > 0) ghost.walkTo(elsewhere[Math.floor(Math.random() * elsewhere.length)], true);
      else ghost.halt();
    } else if (elsewhere.length === 0) {
      this.goal = ghost.room;
      ghost.halt();
      this.stop(between(LOOKS_FOR));
    } else this.go(elsewhere[Math.floor(Math.random() * elsewhere.length)]);
    const text = vary("note held off", ["I held the door. It stopped trying. It's still out there", "Something tried the door I was holding, and let go", "It wanted the door. I held it, and it went. Not far"]);
    world.notebook.addOnceOver({ text, kind: "search", room: world.player.room.name, weight: 2 }, { after: 1.5 });
    return true;
  }

  /**
   * They called out, and it heard. The right words, once a visit, and it's over (`TURNS_AWAY`); otherwise it comes to the voice.
   * True if it ended it.
   */
  calledOut(call: Called, canTurn: boolean) {
    const { world, ghost } = this;
    const { notebook, player } = world;
    if (this.arrivesAt !== null || this.calledOff) return false;
    if (canTurn && !this.feint && TURNS_AWAY[this.way].includes(call)) {
      this.calledOff = true;
      let lines: string[];
      if (this.way === "unaware") {
        // Somebody in its house told it to stay where it is. It runs, every step heard, as far from them as the house goes.
        lines = ["I told it to stay where it was. It ran", "I called out, and it ran from me. Like I was the one it was afraid of", "It ran when I spoke. All the way to the other end of the house"];
        const far = world.rooms.filter((r) => r !== player.room).sort((a, b) => Vector3.DistanceSquared(b.light.position, player.position) - Vector3.DistanceSquared(a.light.position, player.position))[0];
        ghost.agitation = Math.max(ghost.agitation, 0.8);
        if (far) ghost.walkTo(far, true);
      } else {
        // Not who it's looking for. It knows that voice isn't theirs.
        // It sighs as it gives up (`lose`).
        lines = ["I said who I was. It stopped looking", "I told it I was police. It went quiet, like I'd let it down", "It heard my voice and it stopped. I'm not who it wants"];
      }
      notebook.addOnceOver({ text: vary("note called off " + this.way, lines), kind: "search", room: player.room.name, weight: 2 }, { after: 2 });
      return true;
    }
    // A spiteful one was listening for exactly that. Back at once, if it was pretending, to where the voice was.
    if (this.feint) {
      this.feint.from = player.room;
      this.comeBack();
    }
    this.notice = Math.min(0.95, this.notice + (this.way === "spiteful" ? SPITE_HEARS : CALLED_TELLS));
    // On the phone, it hears, and comes once it's hung up.
    if (!this.call && ghost.room !== player.room && this.goal !== player.room) {
      this.looked.delete(player.room);
      this.checking = null;
      this.go(player.room);
    }
    return false;
  }

  private keenness(sense: Sense) {
    return this.ghost.sense === sense ? KEEN : sense === "heart" ? HEART_DULL : DULL;
  }

  /** How fast they're giving themselves away, per second. */
  private exposure() {
    const { ghost, world } = this;
    const { player, heart } = world;
    if (player.hiding?.isIn) return this.hiddenExposure(player.hiding);
    const distance = ghost.playerDistance;
    const isInSight = player.hasLineOfSight(ghost.head);
    const beam = player.flashlight.intensity > 0;

    let light = 0;
    if (isInSight && distance < SEES) light = Math.max(LAMP * player.room.shining, beam ? FLASHLIGHT : 0);
    else if (beam && ghost.playerInRoom) light = BEAM;
    const heard = Math.max(0, 1 - distance / HEARS) * (isInSight ? 1 : THROUGH_WALL);
    const sound = heart.isStill ? 0 : heard * (heart.isRunning ? RUNNING : player.isCreeping ? CREEPING : WALKING);
    const pounding = Math.max(0, heart.intensity - POUNDS_FROM) / (1 - POUNDS_FROM);
    const felt = POUNDING * pounding * Math.max(0, 1 - distance / this.feels) * (player.isSteadying && heart.isStill ? BREATHED_DOWN : 1);
    const still = heart.isStill && !beam && player.room.shining === 0 ? STILL_DARK : 1;
    const touch = isInSight && distance < CLOSE ? CLOSE_RATE * still * (1 - distance / CLOSE) + (distance < TOUCHES ? TOUCHED : 0) : 0;
    this.parts = {
      light: light * this.keenness("light") * this.dazzled + touch,
      sound: sound * this.keenness("sound"),
      heart: felt * this.keenness("heart") * this.heartKept,
    };
    return this.parts.light + this.parts.sound + this.parts.heart;
  }

  /** Just after it put the lamp on where they are, it hardly sees by it. */
  private get dazzled() {
    const at = this.litAt.get(this.world.player.room);
    return at !== undefined && this.world.clock.time - at < DAZZLED ? DAZZLED_SEES : 1;
  }

  /** How far off it feels a heart pounding: further once it has theirs. */
  private get feels() {
    return this.world.taken.has("heart") ? FEELS * HEART_REACH : FEELS;
  }

  /** It has their heart, and knows it when it's near. */
  private get heartKept() {
    return this.world.taken.has("heart") ? HAS_HEART : 1;
  }

  /** Hidden, it's mostly their breath. */
  private hiddenExposure({ spot, breath }: Hidden) {
    const { ghost, world, checking } = this;
    const { player, heart } = world;
    const distance = ghost.playerDistance;
    const isNear = ghost.playerInRoom || player.hasLineOfSight(ghost.head);
    const beam = isNear && player.flashlight.intensity > 0 ? GIVEAWAY : 0;
    const seen = ghost.playerInRoom && distance < SEES ? LAMP * player.room.shining * spot.place.shows : 0;
    const heard = BREATHING * breath * Math.max(0, 1 - distance / BREATH_HEARD);
    const pounding = Math.max(0, heart.intensity - POUNDS_FROM) / (1 - POUNDS_FROM);
    const held = this.world.player.hiding?.isHolding ? (ghost.sense === "heart" ? HELD_DOWN_HEART : HELD_DOWN) : 1;
    const felt = MUFFLED * POUNDING * pounding * Math.max(0, 1 - distance / this.feels) * held;
    const leaks = checking?.isThere && checking.spot === spot ? checking.leaks : 0;
    // Hidden, what gives them away is their body: breath and heart, and the light.
    this.parts = {
      light: Math.max(beam, seen) * this.keenness("light") * this.dazzled,
      sound: 0,
      heart: heard * this.keenness("sound") + felt * this.keenness("heart") * this.heartKept + leaks,
    };
    return this.parts.light + this.parts.heart;
  }

  /** What it takes of them for having found them (`taken.ts`): what gave them away. */
  private cause(): Taking {
    const { light, sound, heart } = this.parts;
    if (this.world.clock.time - this.heardVoiceAt < VOICE_LATELY) return "voice";
    // None of the three (a noise, or what they carry): it learned how they go about.
    if (heart > 0 && heart >= light && heart >= sound) return "heart";
    // Their steps, to one that goes by sound, are how they talk to the house.
    if (sound > light && this.ghost.sense === "sound") return "voice";
    return "ways";
  }

  /** The light goes, and it comes, mostly without a sound. */
  private find() {
    const { world, ghost } = this;
    const { audio, clock, player } = world;
    const seconds = RUSHES;
    this.arrivesAt = clock.time + seconds;
    ghost.halt();
    player.flicker.start(0.2, seconds + 0.4);
    if (player.room.lit) player.room.flicker.start(0.2, seconds + 0.9);
    if (Math.random() > HEARD_COMING) return;
    const from = ghost.position.clone();
    for (let s = seconds - RUSHES + 0.1; s < seconds - 0.1; s += STEP_GAP) {
      const t = (s - (seconds - RUSHES)) / RUSHES;
      clock.after(s, () => this.ghost.search === this && audio.ghostStep(Vector3.Lerp(from, new Vector3(player.position.x, 0, player.position.z), t)));
    }
  }

  private catch() {
    const { world, ghost } = this;
    const { audio, player, testimony, hold } = world;
    ghost.agitation = Math.max(0, ghost.agitation - CALMS);
    testimony.heartKnown = Math.min(1, testimony.heartKnown + LEARNS);
    hold.add("found");
    const { taken, lost } = world;
    let isSpared = false;
    // Playing together, a guest found goes under in their game (`pursuit.ts`). `taken` is what it has of the host only, so a guest
    // is never spared and nothing is taken of them.
    if (lost.elsewhere) {
      lost.begin();
    } else {
      const took = taken.take(this.cause());
      // The first time in a visit it has them, it only looks, takes what it came for, and lets them be: being found is a turn in
      // the visit, not its end, and the cost is in what it can do with them from now on (2026-12-05). Not a spiteful one: it was
      // looking for them, and it has them.
      isSpared = taken.found++ === 0 && this.way !== "spiteful";
      if (isSpared) this.spare(took);
      else {
        lost.showing = took;
        lost.begin();
      }
    }
    if (ghost.catchInFront()) return;
    // Nowhere to be seen from, so only at their ear. Spared too: a note alone, 2.5 s later, was nothing happening at all.
    audio.breath(player.position.subtract(player.forward.scale(0.3)), true);
    audio.whisper(player.position.subtract(player.forward.scale(0.3)));
    world.heart.frighten(0.8);
    if (isSpared) return;
    const text = vary("note found", ["It found me. It was at my ear", "It found me in the dark. I felt it breathe", "It came straight to me"]);
    ghost.noteSight(text, "search", 2.5, 0, undefined, false, player.room.name);
  }

  /**
   * Found for the first time this visit: it had them, and it's gone, with something of theirs. How it lets them be says why it's
   * here: one that thought somebody was in its house finds it was right and runs from them; one looking for somebody else sees it
   * isn't them, and sighs; one after its thing takes it out of their hands, if that's what they're holding.
   */
  private spare(took: Taking | null) {
    const { world, ghost } = this;
    const { audio, clock, keepsakes, notebook, past, player, taken } = world;
    const room = player.room;
    let lines = ["It found me. It looked at me, and it let me be", "It was right in front of me. Then it wasn't. It took something", "It had me. It didn't do anything. That's worse"];
    if (this.way === "unaware") {
      lines = ["It found me, and it was frightened. Of me. It ran", isRoadside ? "It saw me and it ran, like I was what's wrong with this place" : "It saw me and it ran, like I was what's wrong with this house", "It was right in front of me. It backed away from me and it ran"];
      // Away, every step heard, as far from them as the house goes.
      const far = world.rooms.filter((r) => r !== room).sort((a, b) => Vector3.DistanceSquared(b.light.position, player.position) - Vector3.DistanceSquared(a.light.position, player.position))[0];
      if (far) clock.after(1.1, () => !ghost.search && ghost.walkTo(far, true));
    } else if (this.way === "grieving") {
      lines = ["It found me. It looked at me like I was the wrong one", "It looked right at me. I wasn't who it wanted. It sighed", "It had me, and it let me go. It's looking for somebody else"];
      const at = ghost.head;
      clock.after(1.6, () => !ghost.search && audio.sigh(at));
    } else if (this.way === "unfinished") {
      const { own } = keepsakes;
      if (player.holding === own) {
        lines = ["It took it out of my hands. It's gone back to where it happened", "It found me, and it took what I was holding. That's all it wanted", "It had me. It only wanted what was in my hand"];
        player.letGoOf();
        for (let i = 0; i < 20; i++) {
          const p = past.place.randomPoint();
          p.y = floorAt(p.x, p.z);
          if (past.place.isClear(p, 0.15) && !player.canSee(p.add(new Vector3(0, 0.06, 0)))) {
            own.moveTo(p, Math.random() * 6);
            break;
          }
        }
      } else lines = ["It found me. It looked at my hands. Then it was gone", "It had me. It looked at what I was carrying, and it let me be", "It found me, and it wanted something I didn't have"];
    }
    notebook.addOnceOver({ text: vary("note spared " + this.way, lines), kind: "search", room: room.name, weight: Infinity }, { after: 2.5 });
    if (took) clock.after(1, () => taken.show(took));
  }

  /** It has been round the house, and it's over, one way or another, by why it's here. */
  private done() {
    const { world } = this;
    if (this.way === "spiteful" && !this.hasFeinted && world.isIndoors(world.player.position) && Math.random() < FEINTS) return this.pretend();
    // Already called clear when it pretended it was done.
    if (this.isAsThem && !this.hasFeinted) this.callClear();
    return this.giveUp();
  }

  private giveUp() {
    const { ghost, world } = this;
    // Still in the house and never found: they know what to do now. Not when it couldn't have found them anyway, nor for a guest.
    const isIndoors = world.isIndoors(world.player.position);
    if (isIndoors && !world.noAttacks && !world.lost.elsewhere) ghost.rhythm.omen.cameThrough();
    // Only given up in the house does it end the way it would: gone outside, they've just slipped it.
    return this.lose(isIndoors);
  }

  /** It goes about its business again. Given up in the house, how it ends says which it is. */
  private lose(isOver = false) {
    const { ghost, world } = this;
    ghost.agitation = Math.max(0, ghost.agitation - CALMS);
    const { audio, clock, past } = world;
    if (isOver && this.way === "unaware") {
      // Its lamps go out, one after another, and it goes back to what it was doing.
      const lamps = this.itsLamps.filter((r) => r.lit);
      this.itsLamps.length = 0;
      lamps.forEach((room, i) =>
        clock.after(0.8 + i * LAMPS_OUT, () => {
          if (!room.lit) return;
          room.setLit(false);
          audio.click(room.light.position);
        }),
      );
      clock.after(1.5 + lamps.length * LAMPS_OUT, () => !ghost.search && ghost.tryTo("routine"));
    } else if (isOver && this.way === "grieving") {
      // It sits down where it is, as it were, and lets out a long breath. Then it goes.
      ghost.halt();
      const at = ghost.head;
      clock.after(0.8, () => !ghost.search && audio.sigh(at));
      clock.after(3.2, () => !ghost.search && !ghost.isMoving && ghost.walkTo(ghost.pickDestination(), true));
      return this.end();
    } else if (isOver && this.way === "unfinished") {
      // Back to where it happened, as if its thing might be there after all.
      ghost.walkTo(past.place, true);
      return this.end();
    }
    ghost.walkTo(ghost.pickDestination(), true);
    return this.end();
  }

  /** As them, it calls it clear in their voice, and it's filed: dispatch has it from them that the house is clear. */
  private callClear() {
    const { world, ghost } = this;
    const { audio, claim, notebook } = world;
    const line = vary("search as them clear", ALL_CLEAR);
    const at = ghost.head;
    audio.mutter(at, speakingTime(line), line);
    claim.answeredForThem();
    if (!world.canHear(at, 0.8, false)) return;
    const text = vary("note called clear", ["It called the room clear. In my voice", "My voice, in the next room: nothing here. I'm not in the next room", "It said it was all clear. It sounded like me"]);
    notebook.addOnceOver({ text, kind: "voice", room: ghost.room.name, weight: 2.5 }, { after: speakingTime(line) + 0.5 });
  }

  /**
   * A spiteful one lets the house come back, and walks off, every step heard going away. Then, without a sign, it's back where they
   * were when it left: the end of a search is something they have to be sure of, not something they're told.
   */
  private pretend() {
    const { world, ghost } = this;
    const { clock, audio, player } = world;
    this.hasFeinted = true;
    this.feint = { until: clock.time + between(FEINT), from: player.room };
    this.checking = this.sweeping = null;
    this.until = 0;
    if (this.isAsThem) this.callClear();
    // All of it back but the crickets, which never are until it's really gone: the one thing a careful ear could have.
    audio.hold(false, false);
    const rooms = world.rooms.filter((r) => r !== player.room && r !== ghost.room);
    const far = rooms.sort((a, b) => Vector3.DistanceSquared(b.light.position, player.position) - Vector3.DistanceSquared(a.light.position, player.position))[0];
    if (far) ghost.walkTo(far, true);
    return true;
  }

  private comeBack() {
    const { world, ghost } = this;
    const { clock, audio } = world;
    const from = this.feint?.from ?? world.player.room;
    this.feint = null;
    // A door held against it while it feigned going is still what it knows: it comes back surer.
    this.notice = this.heldInFeint ? HELD_TELLS : 0;
    this.hasTold = false;
    this.endsAt = clock.time + between(BACK_FOR);
    this.roomsLeft = BACK_ROOMS;
    this.looked.delete(from);
    this.swept.delete(from);
    audio.thin(0.06, 0.5);
    ghost.agitation = Math.max(ghost.agitation, 0.5);
    this.go(from);
  }

  /** It's moving on, having stood there with them. */
  private noteUnfound() {
    if (!this.wasCloseBy) return;
    this.wasCloseBy = false;
    const { hiding } = this.world.player;
    const text = hiding && this.checking?.isThere && this.checking.spot === hiding.spot ? vary("note looked in", [
      "It was right there. It didn't find me",
      `It came up to where I was, ${hiding.spot.place.where}. It went away again`,
      "I kept still, and it stood there, and it left",
    ]) : vary("note unfound", ["It came in, and stood there, and went. I didn't breathe", "It was in here with me, looking", "It stood there and listened. So did I"]);
    this.ghost.noteSight(text, "search", 2.5, 0.15);
  }

  private end() {
    const { telephone, clock, audio } = this.world;
    // However it ended, the lamps it put on don't stay on. Given up, they've already gone out one by one (`lose`).
    this.itsLamps.forEach((room, i) =>
      clock.after(2 + i * LAMPS_OUT, () => {
        if (!room.lit) return;
        room.setLit(false);
        audio.click(room.light.position);
      }),
    );
    this.itsLamps.length = 0;
    if (this.call?.stage === "on") telephone.hangUp();
    else if (this.call) telephone.stopRinging();
    this.call = null;
    this.world.audio.hold(false);
    return false;
  }

  /** It's called off. */
  stopNow() {
    this.end();
  }
}

/**
 * Where it is, right in front of their face: on the floor, below where its head will be. Low (crouched, or under something), its
 * face is brought down to theirs by how it holds itself (`Caught`), never by sinking it into the floor, which it was until 2026-12-07.
 */
export function inFrontOf({ player }: World) {
  const ahead = new Vector3(player.forward.x, 0, player.forward.z).normalize();
  const isLow = player.position.y < LOW_BELOW;
  for (const distance of IN_FRONT) {
    const head = player.position.add(ahead.scale(distance + 0.15));
    if (!player.hasLineOfSight(head) || (!isLow && !player.hasLineOfSight(head.add(new Vector3(0, -0.5, 0))))) continue;
    return new Vector3(player.position.x, 0, player.position.z).addInPlace(ahead.scale(distance));
  }
  return null;
}

/**
 * Right in front of them as the light stutters. How it is when it has them (2026-12-01): one way every time read as a canned
 * animation after the first. Never the same twice running. Coming on, its head lowering to theirs; already there and quite
 * still, head over, its eyes opening as the light goes; low and bent, rising into their face; or with its back to them, its head
 * coming round. To someone crouched, it tips stiffly forward from where it stands until its face is level with theirs, or rises
 * from low. To someone under something, it lies on the floor along the gap with its face turned to them (2026-12-07).
 *
 * It keeps in front of them (2026-12-07): placed once, it was left where they ran from, coming at nothing. Its arms stay at its
 * sides: held out, two thin ones off a dark mass, it was something from a zoo.
 */
type Takes = "comes" | "still" | "rises" | "turns" | "leans" | "lies";
const STANDING: Takes[] = ["comes", "still", "rises", "turns"];
const CROUCHING: Takes[] = ["leans", "rises"];
/** Seconds each is there before the light goes. What's slow has to be seen happening, and still be over before it's believed. */
const TAKES_FOR: Record<Takes, number> = { comes: 0.6, still: 0.95, rises: 0.85, turns: 0.9, leans: 0.8, lies: 0.95 };
let tookLast: Takes | null = null;
/** It has had them once already this visit, and shows its face from now on. */
let hasTaken = false;
/** Eyes lower than these, in metres, are crouched, and under something. */
const LOW_BELOW = 1.3;
const LIES_BELOW = 0.6;
/** How low it starts, rising, as a share of its height, and how far it's bowed. */
const CROUCHED = 0.7;
const BOWED = 0.7;
/** Coming on: how much nearer it gets, how far its head lowers to theirs, how much broader it is. */
const COMES_NEARER = 0.3;
const COMES_BOWS = 0.3;
const COMES_BROAD = 1.12;
/** Tipping: how far in front of their eyes its face ends, and the share of its time it takes to get there, falling. */
const LEANS_TO = 0.7;
const LEANS_IN = 0.6;
/** Lying: how high its middle is off the floor, how narrow it is to fit under a bed, and how far its face starts turned away. */
const LIES_AT = 0.15;
const LIES_GIRTH = 0.85;
const LIES_TURNED = 0.9;
/**
 * What having them does to them, by how it takes them: how hard it holds their look (0..1) and how far it shoves them back.
 * And radians it bows its head after them as they go lower.
 */
const HOLDS: Record<Takes, { grip: number; back: number }> = {
  comes: { grip: 0.7, back: 0.45 },
  leans: { grip: 0.85, back: 0.2 },
  rises: { grip: 0.7, back: 0.3 },
  lies: { grip: 0.6, back: 0.35 },
  still: { grip: 1, back: 0 },
  turns: { grip: 0.5, back: 0 },
};
const BOWS_AFTER = 0.5;
/** How fast it comes round as they turn, per second. Fast enough to be there; slow enough to be seen coming round. */
const KEEPS_UP = 9;

export class Caught implements Glimpse {
  readonly kind = "caught";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private toward: Vector3;
  private readonly takes: Takes;
  private readonly crooked: number;
  private readonly lasts: number;
  /** Where it is from them, as a heading, and how far, while it keeps in front of them. */
  private bearing: number;
  private off: number;
  private readonly follows: boolean;
  /** Tipping, how far it goes. */
  private pitch = 0;
  /** Lying, how it's tipped over, and which side its face starts turned to. */
  private lean = 0;
  private side = 1;
  /** What its body and edge gave back before it came for them. */
  private readonly was: { presence: number; rim: number };
  private readonly hadFace: number;
  /** Their eyes when it came, to bow to them as they go lower; and whose body it has hold of (`collapse.ts`). */
  private readonly eye: number;
  private readonly holds: Collapse;
  /** Who it came for: `world.player` is someone else's stand-in, or the host, outside the ghost's own update (`pursuit.ts`). */
  private readonly officer: Player;

  constructor(
    private world: World,
    private figure: Figure,
    /** Its feet; lying, under its head. */
    at: Vector3,
    /** Of its sting. */
    volume: number,
    /** It was there already, and they went to it. */
    readonly wasWaiting = false,
    /** Lying, which way its body goes from its head. */
    along?: Vector3,
  ) {
    const { audio, heart, hold, player } = world;
    this.officer = player;
    this.room = player.room;
    const eye = player.position.y;
    this.toward = new Vector3(player.position.x - at.x, 0, player.position.z - at.z).normalize();
    this.bearing = Math.atan2(at.x - player.position.x, at.z - player.position.z);
    this.off = Math.hypot(at.x - player.position.x, at.z - player.position.z);
    const lies = along !== undefined || eye < LIES_BELOW;
    const choices: Takes[] = lies ? ["lies"] : eye < LOW_BELOW ? CROUCHING : STANDING;
    const ways = choices.filter((t) => t !== tookLast);
    const from = ways.length > 0 ? ways : choices;
    let takes = from[Math.floor(Math.random() * from.length)];
    if (takes === "leans" && !this.leanFrom(eye)) takes = "rises";
    this.takes = tookLast = takes;
    this.eye = eye;
    this.follows = !wasWaiting && takes !== "lies";
    this.crooked = (Math.random() < 0.5 ? 1 : -1) * (CROOKED + 0.3 * Math.random());
    this.lasts = TAKES_FOR[takes];
    if (takes === "still") this.off = Math.max(0.4, this.off - NEARER);
    figure.reach(0, 0);
    figure.stature = takes === "rises" ? CROUCHED : takes === "lies" || takes === "leans" ? 1 : 1 + 0.06 * Math.random();
    if (takes === "lies") this.lie(at, along);
    else this.place();
    if (takes === "comes") figure.girth = COMES_BROAD;
    if (takes === "still") figure.pose(0, 1.6 * this.crooked, 0, 0.15);
    else if (takes === "rises") figure.pose(0, 0, 0, BOWED);
    else if (takes !== "lies") figure.pose(0, takes === "leans" ? 0.4 * this.crooked : this.crooked, 0, 0);
    figure.show({ tail: takes === "lies" ? CHEST_UP : ALL, firm: FIRM, eyes: true, murk: takes === "comes" });
    if (takes === "still" || takes === "lies") figure.eyesOpen = 0;
    // Right in front of them in a stuttering light, it can't be only the dark, or it's a sting and two red points.
    this.was = { presence: figure.presence, rim: figure.rim };
    this.hadFace = figure.looks[3];
    figure.presence = TAKES_PRESENCE;
    // The whole face is kept for after the first time it has them in a visit, or it was spent minutes in before anything subtler
    // had happened. Counted from what's kept of the visit too: taken up again after a quit, the next catch isn't the first.
    // The first time is less of a face, but never none (2026-12-11): what it is up close is a person, its eyes wet in the hollows
    // (`WET` in shadowForm.ts) and its hands as pale as what face there is. An outline with two red points was a film's.
    const face = hasTaken || this.world.taken.found > 1 ? TAKES_FACE : FIRST_FACE;
    figure.looks = figure.looks.map((v, i) => (i === 3 ? face : v));
    hasTaken = true;
    figure.rim = this.was.rim * TAKES_RIM;
    player.flicker.start(this.lasts, GONE_DARK);
    if (this.room.lit) this.room.flicker.start(this.lasts, GONE_DARK);
    audio.sting(volume);
    // It has hold of them: what they do is what it does. Coming at them shoves them back; tipped to their face, they bend away;
    // still, or turning its head round, they can't look away (2026-12-08).
    this.holds = player.collapse;
    this.holds.seize(() => (this.figure.root.isEnabled() ? this.figure.head : null), HOLDS[takes].grip, HOLDS[takes].back);
    heart.frighten(1);
    hold.add("shown");
  }

  get head() {
    return this.figure.head;
  }

  /**
   * Tipping until its face is level with theirs, it has to stand back as far as it will tip, with room to: how far it tips, and
   * how far off it stands. False if there's no room.
   */
  private leanFrom(eye: number) {
    const player = this.officer;
    // Its head is ahead of its feet as well as over them, so it's that point tipped down to their eyes.
    const length = Math.hypot(HEAD_HEIGHT, HEAD_FORWARD);
    const ahead = Math.atan2(HEAD_FORWARD, HEAD_HEIGHT);
    const pitch = Math.acos(Math.min(1, Math.max(0.2, eye / length))) - ahead;
    const off = LEANS_TO + Math.sin(pitch + ahead) * length;
    const x = player.position.x + Math.sin(this.bearing) * off;
    const z = player.position.z + Math.cos(this.bearing) * off;
    if (!player.hasLineOfSight(new Vector3(x, HEAD_HEIGHT, z)) || !player.hasLineOfSight(new Vector3(x, 0.9, z))) return false;
    this.pitch = pitch;
    this.off = off;
    return true;
  }

  /** On its side on the floor, its head at `head`, its body going off along the gap and its face turned to them. */
  private lie(head: Vector3, along?: Vector3) {
    const { figure } = this;
    const player = this.officer;
    if (!along) {
      // Across their view, whichever way there's floor for it.
      const across = new Vector3(-this.toward.z, 0, this.toward.x);
      along = this.room.isClear(head.add(across.scale(0.9)), 0.2) ? across : across.scale(-1);
    }
    // Square across its body, toward them.
    let facing = new Vector3(-along.z, 0, along.x);
    if (facing.x * (player.position.x - head.x) + facing.z * (player.position.z - head.z) < 0) facing = facing.scale(-1);
    this.toward = facing;
    figure.face(facing);
    figure.girth = LIES_GIRTH;
    // Tipped right over, its head goes to whichever side it's tipped toward: the side that puts its body along `along`.
    const yaw = Math.atan2(facing.x, facing.z);
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.lean = (right.x * along.x + right.z * along.z > 0 ? -1 : 1) * (Math.PI / 2);
    this.side = Math.random() < 0.5 ? 1 : -1;
    figure.pose(this.lean, 0, LIES_TURNED * this.side, 0);
    figure.root.position.set(head.x + along.x * HEAD_HEIGHT - facing.x * HEAD_FORWARD, LIES_AT, head.z + along.z * HEAD_HEIGHT - facing.z * HEAD_FORWARD);
  }

  /** In front of them by its bearing, turned to them, or away. */
  private place(off = this.off) {
    const player = this.officer;
    const x = player.position.x + Math.sin(this.bearing) * off;
    const z = player.position.z + Math.cos(this.bearing) * off;
    this.figure.root.position.set(x, 0, z);
    this.toward.set(player.position.x - x, 0, player.position.z - z).normalize();
    this.figure.face(this.takes === "turns" ? this.toward.scale(-1) : this.toward);
  }

  /** Round to where they're looking, as they turn and run, as long as it can be seen there. */
  private follow(dt: number) {
    const player = this.officer;
    const look = Math.atan2(player.forward.x, player.forward.z);
    const by = Math.atan2(Math.sin(look - this.bearing), Math.cos(look - this.bearing));
    const bearing = this.bearing + by * (1 - Math.exp(-dt * KEEPS_UP));
    const off = this.takes === "comes" ? this.off - COMES_NEARER * Math.min(1, this.age / this.lasts) : this.off;
    const x = player.position.x + Math.sin(bearing) * off;
    const z = player.position.z + Math.cos(bearing) * off;
    // Not through a wall: held where it last could be, until it can be again.
    if (!player.hasLineOfSight(new Vector3(x, Math.min(player.position.y, HEAD_HEIGHT), z))) return;
    this.bearing = bearing;
    this.place(off);
  }

  update(dt: number) {
    const { figure } = this;
    this.age += dt;
    this.seenFor = this.age;
    const t = Math.min(1, this.age / this.lasts);
    const eased = t * t * (3 - 2 * t);
    if (this.follows) this.follow(dt);
    // As they go lower, crouching or their legs going, it bows its head down after them.
    const after = BOWS_AFTER * Math.max(0, Math.min(1, (this.eye - this.officer.position.y) / 0.7));
    if (this.takes === "comes") figure.pose(0, this.crooked, 0, COMES_BOWS * eased + after);
    else if (this.takes === "still") {
      figure.eyesOpen = eased;
      if (after > 0) figure.pose(0, 1.6 * this.crooked, 0, 0.15 + after);
    } else if (this.takes === "rises") {
      figure.stature = CROUCHED + (1.04 - CROUCHED) * eased;
      figure.pose(0, this.crooked * eased, 0, BOWED * (1 - eased) + after);
    } else if (this.takes === "leans") {
      // Stiff, as something falls: slow off the upright and quicker as it goes, and then still. Down to their eyes wherever
      // they've gone.
      // Only how far it tips: moved nearer, it was in them, and pushed them up off the floor.
      const off = this.off;
      if (this.leanFrom(this.officer.position.y)) this.off = off;
      const fell = Math.min(1, this.age / (this.lasts * LEANS_IN));
      figure.tip(this.pitch * fell * fell);
    } else if (this.takes === "lies") {
      // Its face comes round to them, and its eyes open on them.
      figure.pose(this.lean, 0, LIES_TURNED * this.side * (1 - eased), 0);
      figure.eyesOpen = eased;
    } else {
      // Only its head comes round, as far as a neck goes, and then a little further.
      figure.pose(0, this.crooked * 0.5, Math.PI * 0.9 * eased, after);
    }
    if (this.age < this.lasts) return true;
    // There's nothing left to hide from. The one it had, who may not be `world.player` by now (above).
    this.officer.hiding?.leave();
    figure.hide();
    this.stop();
    return false;
  }

  /** Cut short or over, its body and edge go back to what they were, and it lets go of them. */
  stop() {
    Object.assign(this.figure, this.was);
    this.figure.looks = this.figure.looks.map((v, i) => (i === 3 ? this.hadFace : v));
    this.holds.release(this.world.lost.isOn, HOLDS[this.takes].back >= 0.25);
  }
}
