import type { Player } from "./player";
import { Afar, planAfar, type AfarPlan } from "./afar";
import { itsRooms, Purpose } from "./aims";
import type { Spot } from "./habits";
import { InTheirPlace, type PlacePlan } from "./inTheirPlace";
import type { Door } from "./door";
import { Gap, planGap, type GapPlan } from "./gap";
import { Den, planDen, type DenPlan } from "./den";
import { FarEnd, isFailing, PEEK_OUT, planFarEnd, type FarEndPlan } from "./farEnd";
import { Behind, Pass, planBehind, planPass, type BehindPlan, type PassPlan } from "./atWindow";
import { backdrop, lightAt, standsOut } from "./backdrop";
import { OnScreen, PLAIN } from "./onScreen";
import { Vector3 } from "./babylon";
import { canBeMadeOut, Emerge, planLintel, planLurk, planPane, type EmergePlan } from "./emerge";
import { ALL, AT_WINDOW_GIRTH, AT_WINDOW_STATURE, CROOKED, FROM_GROUND, HEAD_HEIGHT, type Figure } from "./figure";
import { Hang, planHang, type HangPlan } from "./hang";
import { ahead, Crossing, CROSSING_NEAREST, isLookedAt, openingsInto, Peek, planCrossing, planHallDash, planPeek, wouldSee, type CrossingPlan, type Glimpse, type Opening } from "./glimpse";
import { ACTIONS, type Action, type ActionName } from "./ghostActions";
import { Guise, isUnlit, Seeming, type Guises } from "./guise";
import { lampReaching, APART, PASSAGES, type Link, type Room } from "./house";
import type { Ending } from "./notebook";
import { Loom, planLoom, type LoomPlan } from "./loom";
import type { Officer } from "./officer";
import { planUniform, Uniform, type UniformPlan } from "./uniform";
import { planAhead, planBehindDoor, planEntry, planHere, Waiting, type WaitingPlan, type WaitingWay } from "./waiting";
import { Outside, Peep, type UnitDoor } from "./unitDoors";
import { Beyond } from "./beyond";
import { isInPit, Rim } from "./rim";
import { HideSpot } from "./hide";
import { Hand } from "./leading";
import { Longing } from "./longing";
import type { Lure } from "./lure";
import { familyOf, Rhythm, SHOWN_EVER } from "./rhythm";
import { recall, remember } from "./storage";
import { isFromCase } from "./caseNumber";
import { chooseRoutinePlace, planRoutine, Routine, type RoutinePlace, type RoutinePlan } from "./routine";
import { Caught, drawToThem, inFrontOf, Search, SENSES } from "./search";
import { Shade, type Run } from "./shade";
import { Weight, type Seat } from "./weight";
import { Cast } from "./cast";
import { Trail } from "./trail";
import { Threads } from "./thread";
import { Fixation } from "./fixation";
import { Answers } from "./answers";
import type { HouseWindow } from "./window";
import { isMotel, isStation } from "./site";
import { shuffled, vary, The, the } from "./vary";
import { Vigil } from "./vigil";
import { WANTS } from "./wants";
import type { World } from "./world";

/** Something the ghost did, and what the player would write down if they noticed. Leave out `heard` if it's silent. */
export interface Omen {
  at: Vector3;
  seen?: () => string;
  heard?: () => string;
  /** How far off it's noticed by eye, and by ear. 1 is ordinary. Also says which of two notes matters more. */
  sight?: number;
  sound?: number;
  /** High and thin, so a wall or a shut door nearly stops it. */
  thin?: boolean;
  /** How much they'd jump with it right in front of them, on top of its cost. Leave out for what isn't sudden. */
  jolt?: number;
  /** For sound that goes on until the ending: whether it's being made right now. Otherwise it's only heard as it starts. */
  sounding?: () => boolean;
  /** How many times it has to be heard to be sure of it. */
  enough?: number;
  /** For what's easily overlooked: how near the middle of the view it has to be, as a dot product, and for how many seconds on end. */
  facing?: number;
  steady?: number;
  /** For what's left to be found: whether it's still there. Otherwise it's over with the ending. */
  lasts?: () => boolean;
  ending: Ending;
}

/** An omen as it plays out. */
interface Happening {
  kind: ActionName;
  omen: Omen;
  room: Room;
  cost: number;
  until: number;
  /** Times the player has heard it. */
  heard: number;
  /** Since when they've had their eyes on it, without a break. */
  watchedFrom: number | null;
}

/**
 * Why it's still here, which decides how it goes about things and what it takes to let go (`Reading`). Grieving: it won't let
 * go of what happened, keeps to itself and relives it. Unaware: it doesn't know it's dead, goes about its life and takes them
 * for an intruder. Unfinished: it's waiting on something, and it's after them to see to it.
 */
export interface Haunting {
  name: "grieving" | "unaware" | "unfinished" | "spiteful";
  /** Metres per second. */
  speed: number;
  /** How often it acts; 1 is average. */
  activity: number;
  /** How drawn it is to the player: below 1 avoids them, above 1 seeks them out. */
  approach: number;
  /** 0..1: how nasty its actions are, and how fast it gets worked up. */
  aggression: number;
  /** Preferences between actions; anything unlisted is 1. */
  likes: Partial<Record<ActionName, number>>;
  /**
   * What it never does (2026-12-05), so that what it does says which it is: with every one drawing on all ninety-odd things at
   * odds of 0.4 to 2, the four couldn't be told apart by what they did, only by their searches.
   */
  never: ActionName[];
}

const HAUNTINGS: Haunting[] = [
  {
    name: "grieving",
    // Keeps to itself, cries, and goes over it again: what it hears, it says back.
    speed: 0.9,
    activity: 0.85,
    approach: 0.4,
    aggression: 0.25,
    likes: { den: 1.3, cast: 1.4, sob: 2, whisper: 1.5, lurk: 1.5, watch: 1.4, stand: 1.4, creep: 1.4, crack: 1.4, echo: 1.5, parrot: 1.5, mimic: 1.3, veil: 1.3, alter: 1.3, scratch: 1.2, knock: 1.2, guise: 1.2, throw: 0.4, flashlight: 0.6, search: 0.5, routine: 0.6 },
    never: ["ransack", "contrary", "snap"],
  },
  {
    name: "unaware",
    // Goes about the house as it did alive, and the player is somebody who shouldn't be in it.
    speed: 1,
    activity: 1.15,
    // Not below 1: under that it keeps out of the beam and away from what it hears, and this one comes to see who's there.
    approach: 1,
    aggression: 0.4,
    likes: { den: 1.5, cast: 1.3, routine: 2, rummage: 1.7, play: 1.6, water: 1.6, rock: 1.5, ring: 1.5, lights: 1.4, radio: 1.4, footsteps: 1.4, phone: 1.4, reply: 1.4, roll: 1.3, overhear: 1.4, toll: 1.3, turn: 1.3, curtain: 1.3, afar: 1.3, cross: 1.3, call: 0.8, search: 0.8, appear: 0.7 },
    never: ["sob", "parrot", "mimic", "echo", "contrary", "scrawl"],
  },
  {
    name: "unfinished",
    // After them, near them, to get something seen to. It doesn't copy them: it wants something of them.
    speed: 1.35,
    activity: 1.05,
    approach: 2.5,
    aggression: 0.75,
    likes: { cast: 1.3, trail: 1.3, door: 1.7, tend: 1.8, knock: 1.5, walkie: 1.4, stand: 1.4, appear: 1.4, scrawl: 1.4, gape: 1.4, cross: 1.3, peek: 1.3, pane: 1.3, flashlight: 1.3, call: 1.3, print: 1.3, ring: 1.3, reply: 0.5, roll: 0.5, overhear: 0.5, toll: 0.5, sob: 0.5 },
    never: ["mimic", "parrot", "echo", "contrary", "routine", "play", "rock"],
  },
  {
    name: "spiteful",
    // The one who did it, not the one it was done to. It knows, it isn't sorry, and it wants somebody else to sign for it: in
    // their voice, on their log. It undoes what they do, takes their things, lies when they call, and doesn't look away.
    speed: 1.1,
    activity: 1.1,
    approach: 1.8,
    aggression: 0.8,
    likes: { cast: 1.2, trail: 1.4, call: 2, "sign off": 1.8, touch: 1.5, lure: 1.8, taunt: 2, contrary: 2, pocket: 1.5, mimic: 1.6, parrot: 1.4, whisper: 1.4, watch: 1.6, appear: 1.5, loom: 1.4, stand: 1.4, guise: 1.3, door: 1.5, flashlight: 1.3, echo: 1.2, undo: 1.5, peek: 0.6, dash: 0.6, tend: 0.4, reply: 0.6, roll: 0.5, overhear: 0.6, toll: 0.5 },
    never: ["sob", "routine", "play", "rock", "water"],
  },
];

/** Things it does to the player, who'd know whether they happened. */
const DONE_TO_PLAYER = new Set<ActionName>(["flashlight", "walkie", "call", "beckon", "latch", "undo", "deaden", "stand", "mimic", "bare", "sign off", "tend", "parrot", "snap", "contrary", "roll", "reply", "overhear", "toll", "taunt"]);

/** How near it has to be to a frightened heart to learn from it, and how many seconds right beside one would teach it all. */
const HEARS_HEART = 8;
const HEART_LEARNED_IN = 48;

const GRACE = 12;
/** How much they push it (`Rhythm.provoke`): per loudness it hears, and per second in its rooms or with its thing in hand. */
const PROVOKED_BY_NOISE = 0.5;
const PROVOKED_IN_ITS_ROOMS = 0.012;
/**
 * Episodes (2026-11-29): as something builds, one thing it does may run on into one to three more, 2 to 5 s apart, and then
 * there's 10 to 24 s of nothing, all quicker by `Rhythm.tempo`. Evenly spaced, the same amount read as a slot machine; in runs,
 * with real gaps between, it reads as something happening, and the gap as waiting for the next.
 */
const EPISODE: Record<string, number> = { lull: 0, build: 0.5, peak: 0.65, hush: 0 };
const EPISODE_GAP = [2, 5];
const EPISODE_FOR = 25;
// Twice what it was (10 to 24, 2026-12-11): after a run of things the quiet has to be long enough to be listened into.
const EPISODE_REST = [20, 45];
const SINGLE_REST = [7, 16];
/**
 * A run of things is one thing rising (2026-12-11): what follows the first leans to its family (the knock, nearer; then the door)
 * and away from the rest. Peaks fired ten unrelated things in fifteen seconds, and nothing could be pinned on anything.
 */
const EPISODE_FAMILY = 3;
const EPISODE_OTHER = 0.35;
/**
 * How likely each decision is to come to anything, by phase (2026-12-11), so that idling is a share of what it could do rather
 * than a fixed weight against all of it: with 2.5 against the summed scores, how busy the first minutes were went by how many
 * things the house had to do, and stage 1, opening forty-odd, idled one time in five. More worked up, more of it; mid-run, nearly
 * always.
 */
const ACTS: Record<string, number> = { lull: 0.3, build: 0.5, peak: 0.65, hush: 0.3 };
const ACTS_EPISODE = 0.85;
/** Decisions come this much further apart in a lull: it's off somewhere, and not looking for something to do. */
const LULL_SLOWER = 1.5;
/** What's drawn from what it may let them notice (`Rhythm.canBeNoticed`) by nothing: it's what the visit is. */
const FREE_TO_NOTICE = new Set<ActionName>(["search", "sign off", "call"]);
/** Out of turn, something heard that's worn (`Rhythm.freshness`) is let go by at most this often: a step may come to nothing. */
const MOST_WORN = 0.3;
/** Of a whole sighting, how much it counts toward the hold half seen: something, perhaps, isn't the same as it. */
const HALF_SEEN_HOLDS = 0.5;
/**
 * Nearer as the night goes (2026-12-11): metres off, at least, it's seen whole at each stage of the hold. Before it has noticed
 * them it's only ever across the house; then through a doorway; then in the next room; then anywhere. How it's placed once it
 * shows is each kind's own; this only says how near any of them may be yet, so the visit can be read from the figure alone.
 */
const NEAREST_SEEN = [8, 5.5, 3.5, 0];
/** Times a visit, at most, that two things happen at once in places it can't both be (`both`). */
const MAX_IMPOSSIBLE = 2;
/**
 * Standing in wait (`waiting.ts`): how likely, each time they open a shut door onto it, by stage of the hold, dark and lit; each
 * time they come to the doorway of a dark room it's near; and while they run, every so often. Rolled once a time, not every
 * moment, so these are what they say. The ghost has to be near already, and ready to show itself.
 */
const DOOR_DARK = [0.1, 0.2, 0.3, 0.35];
const DOOR_LIT = [0, 0, 0.06, 0.06];
const ENTRY = [0.06, 0.1, 0.12, 0.14];
const WAIT_AHEAD = [0.08, 0.14, 0.16, 0.18];
const AHEAD_EVERY = 1.5;
/** Metres off, where there's nothing to be near. */
const NOWHERE = 400;
/** After acting it usually holds off for a few seconds, but now and then it may act again right away. */
const PILE_UP_CHANCE = 0.15;
const MIN_PAUSE = 2;
const MAX_PAUSE = 5;
const QUIET_BELOW = 0.2;
const PRESSURE_DECAY = 1 / 40;
/** How fast it gets worked up while it's kept from what it wants, and settles while it's given it, per second. */
const WANTS_BADLY = 0.01;
/** How much more a grieving one is stirred by its own thing being carried, and how much by somebody where it happened, per second. */
const REMINDED = 2.5;
const REMINDED_THERE = 0.006;
/** Seconds of being kept from it, or given it, for that to sink in. */
const SINKS_IN = 45;
export const STEP_LENGTH = 0.7;
/** The share of its steps on a walk that aren't heard. */
const MISSED_STEP = 0.18;
const MAX_REFUSALS = 2;
/** And once it has hold of them, though then only while they're frightened. */
const MAX_REFUSALS_HELD = 4;
/** It never settles below this, by stage, and how much the length of the visit adds. */
const NEVER_BELOW = [0, 0.1, 0.22, 0.36];
const LENGTH_ADDS = 0.1;
/**
 * Seconds it waits in a place to hide, and metres off they can go before it gives up on them coming back. It does nothing else
 * meanwhile, and 75 s of that was a minute and more of nothing.
 */
const LIES_IN_WAIT = 30;
/** Times a visit it takes hold of them from where it's hidden (`den.ts`), most of them and a nasty one, and seconds between. */
const TOUCHES_MOST = 1;
const TOUCHES_NASTY = 2;
const TOUCHES_APART = 240;
export const WAITS_WITHIN = 10;
/** How far in from the side of a bed it lies. */
const BED_EDGE = 0.32;
/** How loud something has to be to it, 0..1, for it to know it isn't alone. */
const NOT_ALONE = 0.1;
/** How often it answers when they call and dispatch isn't there. */
const ANSWERS = 0.6;
/**
 * How long anything has to be looked at to be sure of it, at the least (2026-12-10): one frame within sight of the middle of the
 * view was enough, and notes said they'd seen what they'd only had in front of them.
 */
const SURE_LOOK = 0.25;
/** How much of an action's cost counts toward pressure when the player missed it. */
const MISSED = 0.4;

/** Once dispatch has warned of something in a room, how much likelier the ghost is to go there, and to do it. */
const TEMPTED_FOR = 180;
const TEMPTED_TO_GO = 1.3;
const TEMPTED_TO_ACT = 1.5;

/** Seeing something ordinary well enough to be sure of it. Cosine of the angle from the middle of the view. */
const SURE_FACING = 0.92;
const SURE_WITHIN = 7;
/** Something that stands out can also be further off the middle, up to this much. */
const MAX_LEEWAY = 1.6;
/** Seconds of a clear look to be sure of something half shown, or of a shadow. */
const SURE_GLIMPSE = 0.25;
const SURE_SHADE = 0.4;
/** How much it favors rooms next to the player's, where it can show itself in part. */
const NEXT_DOOR = 2;
const between = ([min, max]: number[]) => min + Math.random() * (max - min);
/**
 * A shut door on its way: how likely it is to use it rather than go through, before nastiness and mood take some off, and
 * how much likelier if they shut it in the last while. Using it, it tries the handle and stands with it cracked a moment, which
 * may be leant on (`DOOR_STRUGGLE`), then it swings open. Shut behind it after, sometimes.
 */
const USES_DOOR = 0.75;
const USES_DOOR_RANGE = [0.15, 0.85];
const SHUT_ON_IT = { within: 90, likelier: 0.15, longer: 1.6 };
const DOOR_TRIES = [1.2, 2];
/** Seconds of two soft knocks before the handle, for one that knocked first in life (`person.ts`). */
const KNOCKS_FIRST = 0.9;
const DOOR_CRACKED = [0.5, 2.2];
const DOOR_STRUGGLE = [2.5, 5];
const DOOR_RATTLES = [0.45, 0.9];
/** Leant on to the end, how often it goes through anyway rather than going elsewhere. */
const GOES_THROUGH_ANYWAY = 0.5;
const DOOR_GAPES = 0.35;
/**
 * Looking for them, a shut door is always its way through (2026-12-08): the handle, heard, this many seconds, and flung, so that
 * a shut door says where it is and costs it time. Leant on, it struggles as ever; the first held against it in a search it lets go
 * of and goes round (`Search.heldOff`), knowing now; any after that it shoves through after this long.
 */
const SEARCH_TRIES = [0.6, 1.1];
const SEARCH_SHOVES = [1, 2];
const SHUTS_BEHIND = 0.3;
/** And to any of the rest, since it's a large house and it's easily too far off to be noticed. */
const FAR_OFF = 0.55;
/** How near an opening it has to be to use it. */
const OPENING_REACH = 7;
/**
 * A dash: never nearer where they look than this (cosine, about 26 degrees). Ahead of them turning or walking: from how fast
 * (rad/s, m/s), and how many seconds on it's timed for, about as long as it takes to reach the middle of its way.
 */
const DASH_ASIDE = 0.9;
const DASH_TURNING = 1;
const DASH_MOVING = 0.8;
const DASH_LEAD = 0.4;
/** How near a doorway off their passage it has to be, to come out of it. */
const HALL_DASH_REACH = 10;
/** How often it stands with its back turned, and how long the player can look before it turns or goes. */
const BACK_TURNED_CHANCE = 0.35;
const BACK_TURNED_FOR = 0.75;
/** Seconds of being looked at before it's gone, how much longer for a nasty one, and altogether, dark or not. */
const SHOWS_FOR = 0.32;
const SHOWS_LONGER = 0.25;
const SHOWS_AT_MOST = 1;
const BACK_AT_MOST = 1.6;
/** Right in front of them it's gone sooner: the share of that left at no distance, and how far off it's all of it. */
const SOONER = 0.45;
const SOONER_WITHIN = 8;
/** How much nearer it can be after the lights have failed for a moment, and how many times. */
const NEARER = [0.3, 0.6];
const STIRS = 2;

/** Seconds into it before it can be seen from outside, and how much a clear look frightens the player there. */
const OUTSIDE_FROM = 10;
const OUTSIDE_FRIGHT = 0.2;
/** How near it has to be already to be outside a door they're looking out through (`Outside`): it walks there, it doesn't jump. */
const OUTSIDE_REACH = 9;
const OUTSIDE_STANDS = 0.85;
/** How often its eyes are red from the yard, over calls earlier visits left standing. Inside, only as it takes them. */
const RED_OUTSIDE = 0.5;
/** Cosine of where they're already looking right at it. */
const DIRECT = 0.95;

/** Seconds a figure stays in the corner of the player's eye before it's gone, leaving them unsure. */
const GLIMPSE = 1.2;

/** How far off it shows itself, and how near the player can come before it's gone. */
const APPEAR_NEAREST = 3.6;
const APPEAR_FURTHEST = 10;
const TOO_NEAR = 2.8;
const TOO_NEAR_WINDOW = 1.4;
/** How high off the floor it stands outside a window. */
const AT_WINDOW = 0.22;
/** Seconds of a steady look before the lights near it start to fail, and of darkness as it goes. */
const STEADY_LOOK = 0.16;
const GONE_DARK = 0.45;
/**
 * How often, looked at, it walks out of sight instead: behind the frame of the doorway it's seen through, with the lights left
 * alone. How far off that has to be within, how fast it goes, and the longest it takes before the lights go after all.
 */
const WALKS_OFF = 0.4;
const OFF_WITHIN = 2.2;
const OFF_PACE = 1.15;
const OFF_AT_MOST = 2.6;
/** Sat down where they can see: seconds it stays, how near they come before it gets up, and how long a look at it takes. */
const SITS_THERE = [9, 20];
const GETS_UP = 1.4;
const SEAT_SEEN = 0.5;
/** Stood the other side of a shut door, in the light that comes under it: the same. */
const STANDS_AT_DOOR = [7, 16];
const STEPS_ASIDE = 1.3;
const FEET_SEEN = 0.6;
/** How far behind the door it stands. */
export const BEHIND_DOOR = 0.3;
/** Seconds after the lights it put out come back that what was read while they were out may still be coming back. */
const GUTTER_READ = 0.1;
/** How often it looks for the chance to half show itself, and how likely it is to take one. */
const CHANCE_EVERY = 0.5;
/** Running, a doorway goes by in a third of a second, so it looks oftener. Each look is as likely to be taken. */
const CHANCE_EVERY_RUNNING = 0.2;
const TAKE_CHANCE = 0.5;
/** Seen running, a look this long is enough to be written down, unsurely, and these are what's written that way. */
const SURE_RUNNING = 0.1;
/** Seen against the sky, or by its own eyes. */
/** Of `PLAIN`, how plain a shape has to be in the frame to be half seen at all: below it, it wasn't there to see. */
const HALF_SEEN = 0.4;
const NEEDS_LIGHT = new Set<Glimpse["kind"]>(["peek", "cross", "dash", "lurk", "lintel", "routine", "den"]);
const RAN_PAST = new Set<Glimpse["kind"]>(["afar", "peek", "cross", "dash", "lurk", "lintel", "loom", "end", "routine", "waits", "uniform"]);
/** In a lull, how much it's drawn to the rooms furthest from them, where it may be seen standing across the house. */
const FAR_DRIFT = 1.6;
const CHANCES_AT_ONCE = 2;
/** Seconds from when it was last there to see until it can be again: usually, and now and then. Never under two. */
const SHOWS_AGAIN = [16, 38];
const SHOWS_AGAIN_SOON = [4, 9];
const SOON_CHANCE = 0.18;
/**
 * After nothing but a shadow, while something builds or peaks, how soon something worse may follow: usually, and now and
 * then right away. Another shadow still waits the whole while, since two alike in a row felt wrong and a third is a stain.
 */
const WORSE_AFTER_SHADOW = [6, 16];
const WORSE_AT_ONCE = [1, 4];
const WORSE_AT_ONCE_CHANCE = 0.25;
const SHADOWS = new Set<ActionName>(["shadow", "corner", "flit", "beamshadow", "cast", "trail"]);
/**
 * Seconds after it was last seen whole (or came for them) before their nerves make a shadow (2026-12-04): shaken most just then,
 * they saw one in the corner a second after the figure, an echo that wore out what a shadow warns of. Its own already wait.
 */
const SHADOW_AFTER_WHOLE = [16, 38];
/**
 * The few ways of showing itself this one keeps to, a visit (2026-11-29): real accounts repeat themselves ("it was always the
 * woman in the hallway"), and leaning to whatever they'd never had made a first visit go through the lot like a showreel. How
 * many, and how much more and less it's drawn to them and the rest. What comes of something they did isn't counted.
 */
const FAVOURITES = [3, 5];
const FAVOURED = 2.5;
const UNFAVOURED = 0.5;
/** Picking them, how much likelier one they've never had in any visit is: that's where the variety is, between visits. */
const NEVER_HAD = 2;
// Nor its shadows, which are how anything starts, not what it is.
// Nor where it waits for them, hidden or coming back: those come of what they do, and took a place among the few (2026-11-29).
/** Its first vigil ever has been kept right outside where they hid. */
const VIGIL_NEAR = "vigilNear";
const NOT_FAVOURED = new Set<ActionName>(["behind", "pass", "usurp", "near", "end", "alone", "wait", ...SHADOWS]);
/**
 * Its peeks are what any of them mostly does, so they aren't halved when they aren't among its few: five among the twenty, they
 * mostly were, and a visit had none (2026-12-01). They can still be among them, so one that keeps to windows is a face at the glass,
 * but less so than the rest: already everybody's, at 2.5 a favourite peek was six of seven sightings.
 */
const PEEKING = new Set<ActionName>(["peek", "pane", "lurk", "lintel", "gap"]);
const FAVOURED_PEEK = 1.6;
/**
 * What's seen of it has to be somewhere it could have got to since they last had any sign of it, at its own pace, give or take
 * this many metres (2026-11-29). A door heard opening on the kitchen and it peeking out of the living room a second later read
 * as two of it. Long enough with nothing, and it could be anywhere again.
 */
const REACH_SLACK = 2.5;
/** A sign further than this from where it really is (dispatch's voice on their radio, something thrown) says nothing of where. */
const SIGN_NEAR = 5;
/** How loud one of its steps is, to them. */
const STEP_HEARD = 1.2;
/**
 * A door into their room it opened from the other side: seconds before anything comes of it (`follow`), and how long that waits
 * for the door to be open enough. Meanwhile it stands at the door, unseen.
 */
const FOLLOW_AFTER = [0.5, 1.4];
const INTENT_FOR = 7;
/**
 * Seconds something let go by for being worn stays let go by. What's tried again each frame (a follow, its hour) would otherwise
 * roll again each frame and never be let go by at all. A game minute, so its hour's one try is one roll.
 */
const LET_BY_FOR = 30;
const FOLLOW_SWINGS = 2;
/** How far into their room its steps come, and how near them they stop. */
const STEPS_IN = [1.2, 2.6];
const STEPS_STOP = 2.2;
/** Stood in the doorway, how far back from it, and how far they have to be: past `TOO_NEAR`, or it's gone as it comes. */
const IN_DOORWAY_BACK = 0.7;
const IN_DOORWAY_FROM = 3.2;
/** Seconds its shadow on a floor or through a doorway must have been looked at to be written down. */
const SURE_CAST = 0.4;
const SURE_TRAIL = 0.5;
/** How much likelier it is to be seen, and sooner again, on top of the player's setting. */
const SEEN_MORE = 1.1;
/**
 * Showing itself whole or in part is weighed by what it would be seen against (`backdrop`, `standsOut`, 2026-11-29): it's darker
 * than nearly anything, so it's a shape cut out of a lit wall, a doorway's light, a moonlit window, or the patch of their
 * flashlight, and in the pitch dark there's little to it but its eyes. That replaced a fifth more whenever they had a lamp or a
 * flashlight on, which said nothing about where it would be. What's for the dark (standing in it, in place of something, a
 * door's gap, down the hall as the light fails) and its shadows aren't weighed, so the dark still has those.
 */
/**
 * How often a sighting that's looked at has a sound with it (`GameAudio.jolt`, 2026-12-01), by what it is. As the look begins,
 * never as it comes, so it warns of nothing and is never heard for something missed. None where the quiet is the point: a
 * gap, the dark's far end, something in a thing's place. Their nerves get it as often as the ghost does, so it proves nothing.
 */
const JOLTS: Partial<Record<Glimpse["kind"], number>> = { dash: 0.5, waits: 0.5, outside: 0.7, spot: 0.5, lintel: 0.45, pane: 0.4, peek: 0.3, lurk: 0.3, pass: 0.3, cross: 0.25, afar: 0.25 };
const AGAINST: Partial<Record<ActionName, true>> = { hang: true, peek: true, cross: true, dash: true, lintel: true, pane: true, lurk: true, afar: true, appear: true, routine: true, usurp: true };
/** Where several places would do, how much what's behind each counts toward choosing it. */
const BACKLIT = 4;
/** Once it's curious about them, how much more it's drawn to a room they're on their way to, by stage of the hold. */
const AHEAD = [1, 1.6, 1.8, 1.4];
const AHEAD_FACING = 0.5;
/**
 * Seen by someone frightened enough, where nothing is: a shadow in a corner, gone when looked at, and never written down.
 * How shaken they have to be, the chance each second at their worst, and the fewest seconds between one and the next.
 */
const MISTAKES_FROM = 0.25;
const MISTAKE_CHANCE = 0.045;
/**
 * Of those, how often it's something in the room they make somebody of instead (`Seeming`, 2026-11-29): the coat, the sheet, the
 * dress form. And what they hear that isn't there: one more step just after they stop, as when it really does (`echo`), or the
 * house settling close by; the chance at their worst, and how far behind them the step is.
 */
const SEEMING = 0.4;
const ECHO_MISHEARD = 0.35;
const SETTLING_MISHEARD = 0.03;
const MISHEARD_BEHIND = [2.2, 3.8];
/** Some of the time, by stage, it really does then come where their nerves put it, so that "only nerves" is never safe. */
const COMES_WHERE_IMAGINED = [0, 0.2, 0.3, 0.4];
const MISTAKES_APART = 40;
/** In the hall, how often it's the coats' shadow they see a head on, and how far along the wall from the coats it stands. */
const BY_THE_COATS = 0.6;
const COATS_ASIDE = 0.45;
/** How much sooner the next can be at their worst: the more frightened, the more they see. */
const APART_SHAKEN = 0.5;
/**
 * Or, down a passage with their light failing, someone at the far end: the chance each second at their worst. The light failing
 * is the moment for it, so it's likelier than the shadow. Only where it's dark down there, and noted as if it were there.
 */
const END_MISTAKE = 0.3;
const NERVES_FRIGHT = 0.6;
/**
 * How they take being seen. Looked at for this long, it's been stared down: it keeps off, and resents it. In view this long and
 * never looked at, it's been ignored, and comes bolder. How far each goes, and how much more it's worked up after a stare.
 */
const STARED_DOWN = 1.1;
const IGNORED_FOR = 1;
const KEEPS_OFF = 0.35;
const BOLDER = 0.25;
const RESENTS = 0.12;
/** How much likelier to show itself at its boldest, and how much less when it's been stared down most. */
const EMBOLDENED_TASTE = 0.35;
/** How much worse it gets each second they go against what it's after, at its most insistent. */
const DEFIED_ANGERS = 0.008;
/**
 * Having moved them off the spot they keep to: how long something may wait for their coming back, how far they have to have
 * gone, and what it is, by chance. Often nothing. Or someone in their spot, in the doorway they come back through, or a breath
 * at their back as they put the lamp on again. How near it can be, and how far it can reach.
 */
const BAIT_LASTS = 75;
// From the middle of the part of the room they kept to, which is two metres round it (`AREA` in `habits.ts`).
const LEFT_SPOT = 3.5;
const BAIT_WAYS = { nothing: 0.3, spot: 0.35, door: 0.15, breath: 0.2 };
const USURP_NEAREST = 2.5;
const USURP_FURTHEST = 10;
const USURP_REACH = 16;
/** How much likelier it is to show itself where they've just come to see what a sound was, if they always do. */
const LURED = 2.5;

/** Reused each frame it walks. */
const TO_NEXT = new Vector3();

/** How often, after a sure sighting far off, it's still near for whoever goes to look; for how long; how close they have to come; and how much further on the step is. */
const STILL_NEAR = 0.5;
const STILL_NEAR_FOR = 14;
const COME_TO_LOOK = 2.2;
const STEPS_ON = 2;
const STILL_THERE = 3;

/**
 * A ghost that lives in the house. It always has a real position and only acts on things near it.
 * `agitation` is how worked up it is. `pressure` is how much the player has been through lately: when it fills up,
 * the ghost goes quiet until it drains, so there are lulls between bursts of activity.
 */
export class Ghost {
  readonly position = new Vector3();
  readonly favorite: Room;
  readonly sense = SENSES[Math.floor(Math.random() * SENSES.length)];
  agitation = 0;
  /** How far it's been kept from what it wants lately, -1 to 1. */
  longing = 0;
  pressure = 0;
  quiet = false;
  manifested = false;
  /** When it last did something that could be heard or seen. */
  stirredAt = -Infinity;
  /** What it's waiting for the player to do, having told them to as dispatch. */
  lure: Lure | null = null;
  lures = 0;
  /** Times it has touched them from behind or where they hid this visit (`touch`). */
  felt = 0;
  /** It has hold of the player's coat, as somebody alive would. */
  hand: Hand | null = null;
  /** It's going through the house for them. */
  search: Search | null = null;
  /** Times it has taken hold of them from where it was hidden, and when it last did. */
  touches = 0;
  touchedAt = -Infinity;
  private denPlan: DenPlan | null = null;
  /** Times it has hidden this visit, and where last: rarer each time, and somewhere else. */
  dens = 0;
  private lastDen: HideSpot | null = null;
  /** It's in one of the places they hide. */
  private waiting: { spot: HideSpot; until: number } | null = null;
  /** The last thing it did that the player wasn't there for and missed, as they'd have noted it. */
  missed: { note: () => string; room: Room; time: number } | null = null;
  /** It's walking out as the player, and does nothing else. */
  private goingOut = false;
  isAtRest = false;
  /** The visit is over. It still moves about, and can be seen from outside. */
  private settled = false;
  /** Debug overlay data. */
  readonly history: string[] = [];
  lastScores: { name: string; score: number }[] = [];

  private started = 0;
  /** When a visit taken up again began, on this clock (`kept.ts`): its length still pushes it on, though the grace starts afresh. */
  resumedFrom: number | null = null;
  /** Until when each thing let go by for being worn stays so (`tryTo`). */
  private readonly letBy = new Map<ActionName, number>();
  /** When the drive handed over and it began to be asked for chances: the drive there runs the clock, so it's from then. */
  private arrivedAt: number | null = null;
  private path: Vector3[] = [];
  private audible = false;
  private stepped = 0;
  /** It took a step out loud this frame. */
  isStepping = false;
  /** How many more of its steps are heard on this walk, before they just stop and it goes on unheard. */
  stepsLeft = Infinity;
  private dwell = 5;
  /** A stay given on the current walk, kept on arrival (`move`); a new walk drops it. */
  private stayFor = 0;
  private nextDecision = 0;
  /** What it's about to do, once the player has had their warning. */
  private readyAt = new Map<ActionName, number>();
  /** When there was last any of it to see, its shadow included, and how long until there can be again. */
  private lastShown = -Infinity;
  private showsAgainAfter = 0;
  /** All there was of it last time was its shadow, and how long until something worse can follow that. */
  private onlyShadow = false;
  /** When it was last seen whole or came for them, and how long until their nerves can make a shadow after that. */
  private lastWhole = -Infinity;
  private shadowAfterWhole = 0;
  private wasWhole = false;
  private worseAfter = 0;
  private wasShowing = false;
  /** What it's showing just now has been seen, and counted as shown. */
  private shownSeen = false;
  private seenFor = 0;
  private glimpsedFor = 0;
  /** How plain it is in the picture on screen. */
  readonly onScreen: OnScreen;
  /** Until when the lights it put out while looked at are still out (`gutter`), and whether it was plain before they went. */
  private gutteredUntil = -Infinity;
  private wasPlain = false;
  /** When it was last in each room. */
  readonly lastIn = new Map<Room, number>();
  private temptations = new Map<Room, { action: ActionName; until: number }>();
  /** Things still happening that the player hasn't noticed, and might yet see or hear. */
  private unnoticed: Happening[] = [];
  private manifestAge = 0;
  /** Seconds since it was first seen, and what it's done in the dark meanwhile. */
  private shownFor = 0;
  private stirs = 0;
  private hasStirred = false;
  /** The window it's showing itself outside of, if any. */
  private watching: HouseWindow | null = null;
  private backTurned = false;
  private nextChance = 0;
  private nextGutter = 0;
  private glimpse: Glimpse | null = null;
  /** What its choice was judged on, so that it's what it then does. */
  private standAt: Vector3 | null = null;
  private peekPlan: ReturnType<typeof planPeek> = null;
  private crossPlan: CrossingPlan | null = null;
  private dashPlan: CrossingPlan | null = null;
  private lintelPlan: EmergePlan | null = null;
  private hangPlan: HangPlan | null = null;
  /** The sighting whose sound has been decided on, with or without one. */
  private joltFor: Glimpse | null = null;
  private panePlan: EmergePlan | null = null;
  private lurkPlan: EmergePlan | null = null;
  private guisePlan: ReturnType<Guises["plan"]> = null;
  private loomPlan: LoomPlan | null = null;
  private uniformPlan: UniformPlan | null = null;
  private outsidePlan: UnitDoor | null = null;
  private beyondPlan: { bed: HideSpot; feet: Vector3 } | null = null;
  private rimPlan: Vector3 | null = null;
  /** Another officer's shape, for it to stand in a doorway as them (`uniform.ts`). Made by `mirror.ts`. */
  decoy: Officer | null = null;
  private presentPlan: WaitingPlan | null = null;
  private withinPlan: WaitingPlan | null = null;
  /** What it's been offered the chance of standing in wait for, while it decides. */
  private waitFor: { way: WaitingWay; door?: Door } | null = null;
  /** The doorway they last came to, so it's only one roll a doorway, and when it last rolled for running. */
  private cameTo: Link | null = null;
  private rolledAhead = 0;
  private afarPlan: AfarPlan | null = null;
  private gapPlan: GapPlan | null = null;
  /** The player was running when they looked at what's showing. */
  private ranPast = false;
  /** Somebody small was looked at in this glimpse (`Figure.small`). */
  private seenSmall = false;
  /** This sighting was made out plainly in the picture at some point, not only half. */
  private seenPlain = false;
  /** A shut door in its way that it's using, and how far it has got. */
  private atDoor: { door: Door; phase: "try" | "struggle" | "open"; until: number; struggleEnds: number; slow: boolean } | null = null;
  /** The door it last decided about, so it decides once. */
  private metDoor: Door | null = null;
  /** The last door it eased or cracked open, which it may then stand behind. */
  easedDoor: Door | null = null;
  private farEndPlan: FarEndPlan | null = null;
  /** What it's after with them just now. */
  readonly purpose = new Purpose(this);
  /** Having moved them off the spot they keep to, what waits for them to come back. */
  bait: { spot: Spot; lamp: Room | null; at: number; way: keyof typeof BAIT_WAYS; left: boolean; doorway: Vector3 | null } | null = null;
  private usurpPlan: PlacePlan | null = null;
  /** Where it was last seen standing far off or down a passage, which it goes back to, and how often they walked toward it down there. */
  private seenAt: Vector3 | null = null;
  private walkedAt = 0;
  /** Seconds what's showing has been in their view, looked at or not. */
  private inViewFor = 0;
  /** Where it was clearly seen standing, a moment ago. */
  private stoodAt: { at: Vector3; room: Room; until: number } | null = null;
  /** Just past where it was seen, out of sight, while they've come to look: where `near` steps. */
  nearStep: Vector3 | null = null;
  private behindPlan: BehindPlan | null = null;
  private passPlan: PassPlan | null = null;
  /** Where it goes about its routine, chosen the first time. Undefined until then. */
  private routinePlace: RoutinePlace | null | undefined = undefined;
  private routinePlan: RoutinePlan | null = null;
  /** How often they've watched it at that, and whether it has since turned to them. */
  private routinesSeen = 0;
  private hasTurned = false;
  /** A shadow in the corner that's only their nerves, and when there can next be one. */
  private isMistaken = false;
  private nextMistake = 0;
  /** When their nerves can next hear something, the stop it last heard a step after, and when it next wonders. */
  private nextMishear = 0;
  private misheardStop = -Infinity;
  private nextSettleCheck = 0;
  readonly shade: Shade;
  /** Its weight on what it sits on (`weight.ts`). */
  readonly weight: Weight;
  /** Sat on a bed or the sofa, unseen (`sit`). */
  private sitting: { seat: Seat; until: number; seenFor: number; noted: boolean } | null = null;
  /** Stood behind a shut door with the light on behind it (`sill`). */
  private atSill: { door: Door; foot: Vector3; until: number; seenFor: number; noted: boolean } | null = null;
  /** Walking out of their sight, in place of the lights failing. */
  private walkingOff: { to: Vector3; since: number } | null = null;
  /** Sat down or stood at a door, with nothing to call it away: it stays, whatever it hears (`update`), and walks nowhere. */
  get isSeated() {
    return (this.sitting !== null || this.atSill !== null) && !this.isCalledAway;
  }
  /** Something else has it, which a sit or a stand at a door gives way to. */
  private get isCalledAway() {
    return !!(this.search || this.goingOut || this.hand || this.lure || this.waiting || this.settled);
  }
  /**
   * Where its feet are, for the light under a door (`spill.ts`), or nowhere. A guest's game is sent it while it's by a door
   * (`mirror.ts`), since the guest's own ghost isn't where the host's is.
   */
  feet: () => Vector3 | null = () => (this.isAtRest ? null : this.position);
  /** Its shadow thrown through a lit doorway, and on the floor ahead of them from behind. */
  readonly cast: Cast;
  readonly trail: Trail;
  /**
   * The ways of showing itself it keeps to, this visit. Chosen the first time they're wanted, in play: they lean on what earlier
   * visits kept in the browser, which nothing made from the case number may (`isFromCase`).
   */
  private chosenFavourites: Set<ActionName> | null = null;
  private castNoted = false;
  private trailNoted = false;
  /** Where and when they last heard or saw anything of it. */
  private perceived: { at: Vector3; time: number } | null = null;
  /** Where what's being written down this frame was seen, when that isn't where it is (a glimpse's head, its shadow). */
  private seenThere: Vector3 | null = null;
  /** A door of their room it has just opened from the other side, for `follow`. */
  intent: { door: Door; room: Room; from: Room; at: number; after: number } | null = null;
  readonly rhythm: Rhythm;
  /** What a build is going toward, if anything (`thread.ts`). */
  readonly threads: Threads;
  /** How it answers what they do, there and then (`answers.ts`). */
  readonly answers: Answers;
  /** The one thing it keeps coming back to (`fixation.ts`). */
  readonly fixation: Fixation;
  /** A few things done close together, as one, and then a while of nothing. */
  /** A run of things it's in the middle of, and the family of the first, which the rest rise from (`EPISODE_FAMILY`). */
  private episode: { left: number; until: number; family: string } | null = null;
  /** Its own knock, and its own door, chosen the first time they're wanted, in play. */
  private knockGaps: number[] | null = null;
  /** How many times it has broken off what it was doing (`breakOff`): what was queued before is dropped. */
  private breaks = 0;
  private ownDoor: Door | null | undefined = undefined;
  /** Times it has made two things happen at once, far apart. */
  private impossibles = 0;
  private readonly wanting: Longing;
  private shadeNoted = false;
  private refusals = 0;
  holdingExitUntil = 0;

  constructor(
    readonly world: World,
    private figure: Figure,
    readonly haunting: Haunting = rollHaunting(),
  ) {
    const choices = world.rooms.filter((r) => !PASSAGES.includes(r.name) && !APART.includes(r.name));
    this.favorite = choices[Math.floor(Math.random() * choices.length)];
    this.position.copyFrom(this.favorite.randomPoint());
    this.shade = new Shade(world);
    this.weight = new Weight(world);
    this.cast = new Cast(world);
    this.onScreen = new OnScreen(world);
    this.trail = new Trail(world);
    this.trail.onNearer = (at) => world.audio.ghostStep(at);
    this.threads = new Threads(world, this);
    this.answers = new Answers(world, this);
    this.fixation = new Fixation(world, this);
    this.rhythm = new Rhythm(world, this);
    this.wanting = new Longing(world, this);
    world.onNoise.add(({ at, loudness, by }) => this.hear(at, loudness, by));
    world.onOpened.add((door) => this.opened(door));
    for (const spot of world.hides) spot.isTaken = (isGettingIn) => this.isIn(spot, isGettingIn);
  }

  /** What it's showing of itself just now, if it's a sighting (`mirror.ts`: some are only for whoever they're put on for). */
  get sighting() {
    // Standing there (`appear`, `watch`) is a sighting too, for whoever it was after when it began.
    return this.glimpse?.kind ?? (this.manifested ? "appear" : null);
  }

  get room() {
    return this.world.roomAt(this.position);
  }

  /** What it could do, with what's behind it. */
  private get actions() {
    const { past } = this.world;
    const { never } = this.haunting;
    return ACTIONS.filter((a) => (!a.wantedBy || a.wantedBy === past.happening) && !never.includes(a.name) && this.drawn(a) > 0);
  }

  /** How drawn it is to an action at this stage of the hold. From the yard it's somebody in a house they haven't been in yet. */
  private drawn({ name, byStage, fromOutside, needs }: Action) {
    const { hold, player, taken } = this.world;
    // Sent for, it comes whatever the stage.
    if (name === "search" && this.rhythm?.isDemanded) return 1;
    if (fromOutside && !this.world.isIndoors(player.position)) return 1;
    // What it hasn't got of them yet, it can't use, whatever the stage.
    if (needs && !taken.has(needs)) return 0;
    return byStage?.[hold.stage] ?? 1;
  }

  /** How much likelier this way of showing itself is, against what it would be seen against where it's planned. Plan first. */
  private standsOutFor({ name }: Action) {
    if (!AGAINST[name]) return 1;
    const head = this.plannedHead(name);
    return head ? standsOut(this.against(head)) : 1;
  }

  /** How much light is behind somewhere it might show its head, from where they are. */
  against(head: Vector3) {
    return backdrop(this.world, head, this.cast.patches);
  }

  /** Where its head would be in the last plan for this. */
  private plannedHead(name: ActionName) {
    const up = (at: Vector3 | null | undefined) => (at ? new Vector3(at.x, HEAD_HEIGHT, at.z) : null);
    switch (name) {
      case "peek":
        return this.peekPlan?.out ?? null;
      case "cross":
        return this.crossPlan?.middle ?? null;
      case "dash":
        return this.dashPlan?.middle ?? null;
      case "lintel":
        return this.lintelPlan?.out ?? null;
      case "hang":
        return this.hangPlan?.out ?? null;
      case "pane":
        return this.panePlan?.out ?? null;
      case "lurk":
        return this.lurkPlan?.out ?? null;
      case "afar":
        return up(this.afarPlan?.at);
      case "appear":
        return up(this.standAt);
      case "routine":
        return this.routinePlan?.seen ?? null;
      case "usurp":
        return up(this.usurpPlan?.at);
      default:
        return null;
    }
  }

  /** How it takes to an action, apart from whether it's the moment for it. */
  private taste(action: Action, leans = this.want.leans(this)) {
    const { visibility } = this.world;
    const { name, visible } = action;
    return this.rhythm.readiness(action) * (this.haunting.likes[name] ?? 1) * (leans[name] ?? 1) * this.drawn(action) * (visible ? visibility * SEEN_MORE * (1 + EMBOLDENED_TASTE * this.world.habits.emboldened) * this.luredHere : 1) * (action.likelier ?? 1) * this.purpose.leans(name) * this.threads.leans(name) * (visible && !NOT_FAVOURED.has(name) ? (this.favourites.has(name) ? (PEEKING.has(name) ? FAVOURED_PEEK : FAVOURED) : PEEKING.has(name) ? 1 : UNFAVOURED) : 1);
  }

  /** A few ways of showing itself, by what it's like: what it likes is likelier among them, and what they've never had. */
  private chooseFavourites() {
    const pool = ACTIONS.filter((a) => a.visible && !a.wantedBy && !NOT_FAVOURED.has(a.name) && !this.haunting.never.includes(a.name));
    const had = new Set(recall<ActionName[]>(SHOWN_EVER, []));
    const chosen = new Set<ActionName>();
    const many = Math.round(between(FAVOURITES));
    while (chosen.size < many && chosen.size < pool.length) {
      const left = pool.filter((a) => !chosen.has(a.name));
      const weights = left.map((a) => (this.haunting.likes[a.name] ?? 1) * (had.has(a.name) ? 1 : NEVER_HAD));
      let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
      const i = weights.findIndex((w) => (roll -= w) < 0);
      chosen.add(left[i < 0 ? left.length - 1 : i].name);
    }
    return chosen;
  }

  private get favourites() {
    if (isFromCase) return new Set<ActionName>();
    return (this.chosenFavourites ??= this.chooseFavourites());
  }

  /** One of the few ways of showing itself it keeps to this visit. */
  favours(name: ActionName) {
    return this.favourites.has(name);
  }

  /** Planned for `cast`: where it walks across a lamp's light into their room. */
  planCast() {
    return this.reachable(this.cast.plan(this.position, this.haunting.name), (p) => p.from);
  }

  castNow() {
    const plan = this.cast.planned;
    if (!plan) return;
    this.halt();
    this.position.set(plan.from.x, 0, plan.from.z);
    this.cast.show(plan);
  }

  /** Its shadow in a lit room, with nothing seen to throw it. It's really standing there. */
  shadeNow(run: Run) {
    this.halt();
    this.position.set(run.from.x, 0, run.from.z);
    this.shade.show(run);
  }

  trailNow() {
    this.halt();
    this.trail.show();
    this.position.copyFrom(this.trail.at);
  }

  /** Where it could sit and be seen to: a bed or the sofa they have in sight, not right by them, with light enough on it. */
  planSeat() {
    const { player } = this.world;
    const seats = this.weight.seats.filter((seat) => {
      const far = Vector3.Distance(player.position, seat.at);
      if (far < 2.2 || far > 8 || !this.couldBeAt(seat.at)) return false;
      if (seat.room.shining < 0.15 && !(player.flashlightOn && player.room === seat.room)) return false;
      return player.hasLineOfSight(seat.at.add(new Vector3(0, 0.12, 0)));
    });
    return seats.length ? seats[Math.floor(Math.random() * seats.length)] : null;
  }

  /** It sits down there: nothing to see but what's under it going down. */
  sitNow(seat: Seat) {
    const { audio, clock } = this.world;
    this.halt();
    this.position.set(seat.at.x, 0, seat.at.z);
    this.weight.press(seat.at);
    audio.groan(seat.at);
    clock.after(0.4, () => audio.rock(seat.at, 0.8));
    const until = clock.time + SITS_THERE[0] + Math.random() * (SITS_THERE[1] - SITS_THERE[0]);
    this.sitting = { seat, until, seenFor: 0, noted: false };
    this.nextDecision = Math.max(this.nextDecision, until);
  }

  private updateSitting(dt: number) {
    const { sitting } = this;
    if (!sitting) return;
    const { player, clock, audio, notebook, heart, hold } = this.world;
    const { seat } = sitting;
    // Something else took it off.
    if (Math.hypot(this.position.x - seat.at.x, this.position.z - seat.at.z) > 0.3) {
      this.sitting = null;
      return;
    }
    const far = Vector3.Distance(player.position, seat.at);
    const lit = seat.room.shining > 0.15 || player.isLighting(seat.at);
    if (!sitting.noted && this.weight.depth > 0.5 && lit && far < 8 && player.isFacing(seat.at, 0.9) && player.canSee(seat.at.add(new Vector3(0, 0.12, 0)))) {
      sitting.seenFor += dt;
      if (sitting.seenFor > SEAT_SEEN) {
        sitting.noted = true;
        const on = seat.kind === "bed" ? "the bed" : "the sofa";
        const room = seat.room.name;
        const text = vary("note sit", [
          `${on[0].toUpperCase()}${on.slice(1)} in ${the(room)} went down on one side. As if somebody had sat on it`,
          `Something sat down on ${on} in ${the(room)}. I watched it give. Nobody there`,
          `There's a hollow in ${on} in ${the(room)}, the size of somebody sitting. It wasn't there before`,
        ]);
        notebook.addOnceOver({ text, kind: "sit", room, weight: 2.5 }, { after: 0.8 });
        heart.frighten(0.5);
        hold.add("noticed");
        this.rhythm.noticedOne("sit");
      }
    }
    if (clock.time < sitting.until && far > GETS_UP && !this.isCalledAway) return;
    // It gets up: the springs, and the hollow comes back slowly with nobody to have left it.
    this.sitting = null;
    this.weight.lift();
    audio.rock(seat.at, 0.5);
    // Left in front of it, not in its solid, whatever it's getting up for.
    this.position.set(seat.front.x, 0, seat.front.z);
    if (!this.search) this.nextDecision = clock.time + 1.5;
  }

  /**
   * A shut door of the room they're in with a lamp on behind it and less light on their side, near enough and in their sight
   * down at its foot, where the light comes under: it could stand just behind it, in that light.
   */
  planSill() {
    const { player, doors } = this.world;
    for (const door of doors) {
      if (door.isOpen || door.gap > 0.01 || door.isWide || !door.rooms.includes(player.room)) continue;
      const lit = door.rooms.find((r) => r !== player.room);
      if (!lit || lit.shining < 0.3 || player.room.shining > 0.35) continue;
      const { shutAngle, point } = door.spec;
      const across = new Vector3(Math.cos(shutAngle), 0, -Math.sin(shutAngle));
      if (((lit.minX + lit.maxX) / 2 - point.x) * across.x + ((lit.minZ + lit.maxZ) / 2 - point.z) * across.z < 0) across.scaleInPlace(-1);
      const at = new Vector3(door.center.x + across.x * BEHIND_DOOR, 0, door.center.z + across.z * BEHIND_DOOR);
      const foot = new Vector3(door.center.x - across.x * 0.1, 0.02, door.center.z - across.z * 0.1);
      const far = Vector3.Distance(player.position, foot);
      if (far < 1.8 || far > 6.5 || !this.couldBeAt(at) || !player.hasLineOfSight(foot)) continue;
      return { door, at, foot, aside: new Vector3(Math.sin(shutAngle), 0, Math.cos(shutAngle)) };
    }
    return null;
  }

  /** It stands there, and its feet are in the light under the door (`spill.ts`). */
  sillNow(plan: NonNullable<ReturnType<Ghost["planSill"]>>) {
    const { clock } = this.world;
    this.halt();
    this.position.copyFrom(plan.at);
    const until = clock.time + STANDS_AT_DOOR[0] + Math.random() * (STANDS_AT_DOOR[1] - STANDS_AT_DOOR[0]);
    this.atSill = { door: plan.door, foot: plan.foot, until, seenFor: 0, noted: false };
    this.sillAside = plan.aside;
    this.nextDecision = Math.max(this.nextDecision, until);
  }
  private sillAside = new Vector3();

  private updateSill(dt: number) {
    const sill = this.atSill;
    if (!sill) return;
    const { player, clock, notebook, heart, hold } = this.world;
    const { door, foot } = sill;
    const behind = Math.hypot(this.position.x - door.center.x, this.position.z - door.center.z);
    if (behind > 0.6) {
      this.atSill = null;
      return;
    }
    const far = Vector3.Distance(player.position, foot);
    if (!sill.noted && far < 6.5 && player.isFacing(foot, 0.92) && player.hasLineOfSight(foot)) {
      sill.seenFor += dt;
      if (sill.seenFor > FEET_SEEN) {
        sill.noted = true;
        const other = door.rooms.find((r) => r !== player.room) ?? door.rooms[0];
        const text = vary("note sill", [
          `Light under the door to ${the(other.name)}. Two gaps in it, where feet would be`,
          `Somebody was standing the other side of the door to ${the(other.name)}. I could see where their feet cut the light under it`,
          `The light under the door to ${the(other.name)} was broken in two places. Somebody stood right behind it`,
        ]);
        notebook.addOnceOver({ text, kind: "sill", room: player.room.name, weight: 2.5 }, { after: 0.8 });
        heart.frighten(0.55);
        hold.add("noticed");
        this.rhythm.noticedOne("sill");
      }
    }
    const lit = door.rooms.find((r) => r !== player.room);
    if (clock.time < sill.until && far > STEPS_ASIDE && !door.isOpen && !this.isCalledAway && (lit?.shining ?? 0) > 0.1) return;
    // It steps out of the doorway's line, along the wall: the light under the door is whole again, and opened, nobody's there.
    this.atSill = null;
    if (this.isCalledAway) {
      if (!this.search) this.nextDecision = clock.time + 1.5;
      return;
    }
    for (const sign of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      const to = this.position.add(this.sillAside.scale(sign * 1.1));
      if (!this.room.contains(to) || !this.room.isClear(to, 0.2)) continue;
      this.position.copyFrom(to);
      break;
    }
    this.nextDecision = clock.time + 1.5;
  }

  private updateCast(dt: number) {
    const { cast } = this;
    if (!cast.isShowing) {
      // Seen, it was in there, and may still be where it stopped, for whoever goes to look.
      if (this.castNoted && Math.random() < STILL_NEAR) {
        this.stoodAt = { at: this.position.clone(), room: this.world.roomAt(this.position), until: this.world.clock.time + STILL_NEAR_FOR };
        this.dwell = Math.max(this.dwell, STILL_NEAR_FOR);
      }
      this.castNoted = false;
      return;
    }
    cast.update(dt);
    if (cast.at) this.position.set(cast.at.x, 0, cast.at.z);
    if (this.castNoted || !cast.isShowing || cast.seenFor < SURE_CAST) return;
    this.castNoted = true;
    const from = cast.room!.name;
    const text = cast.isShape
      ? vary("note cast", [
          `A shadow went across the light from ${the(from)}. Somebody's`,
          `Somebody walked in front of ${the(from)} light. Their shadow came out the door`,
          `Something's shadow, on the floor by ${the(from)} door`,
          `There was a shadow in the light from ${the(from)}, like somebody standing just inside`,
        ])
      : vary("note cast dim", [
          `The light from ${the(from)} went dark for a second, as if somebody went past the lamp`,
          `Something passed in front of ${the(from)} light`,
          `The light coming out of ${the(from)} flickered. Not the bulb`,
        ]);
    this.noteSight(text, "shadow", 1.5, cast.isShape ? 0.35 : 0.2, () => !cast.isShowing, false, from);
  }

  private updateTrail(dt: number) {
    const { trail } = this;
    if (!trail.isShowing) {
      this.trailNoted = false;
      return;
    }
    trail.update(dt);
    this.position.set(trail.at.x, 0, trail.at.z);
    if (this.trailNoted || trail.seenFor < SURE_TRAIL) return;
    this.trailNoted = true;
    const room = trail.roomName ?? this.room.name;
    const text = vary("note trail", [
      `There was a shadow on the floor in front of me in ${the(room)}. From behind me`,
      "Somebody's shadow came past my feet. Nobody was behind me",
      "A shadow on the floor, going the way I was. I'd thought it was mine",
      `In ${the(room)}, a shadow kept up with me. It stopped after I did`,
    ]);
    this.noteSight(text, "shadow", 2, 0.45, undefined, false, room);
  }

  /** They always go to see what a sound was, and they've just come to see. */
  private get luredHere() {
    const { habits, player, clock } = this.world;
    const to = habits.luredTo;
    return habits.investigates && to && to.room === player.room && clock.time < to.until ? LURED : 1;
  }

  /** What it's after, which comes of what happened. */
  get want() {
    return WANTS[this.world.past.happening];
  }

  get playerDistance() {
    const p = this.world.player.position;
    return Math.hypot(p.x - this.position.x, p.z - this.position.z);
  }

  get playerInRoom() {
    // Out in the yard is no room: `roomAt` would call it the hallway.
    return !this.isAtRest && !this.hasGoneOut && this.world.player.room === this.room && this.world.isIndoors(this.world.player.position);
  }

  /** In its room or just outside it in the yard, looking in: for what mustn't be done where they are, not only whom it's with. */
  get playerHere() {
    return !this.isAtRest && !this.hasGoneOut && this.world.player.room === this.room;
  }

  /** It left as them, and it's out there. */
  private get hasGoneOut() {
    return this.settled && this.goingOut && !this.isMoving;
  }

  /** Darkness emboldens it; a lit room holds it back. */
  get boldness() {
    const dark = this.room.lit ? 0.4 : 1;
    return this.world.player.flashlightOn ? dark : dark * 1.4;
  }

  /** Right in front of them, or about to be. Nobody goes on reading then. */
  get isInTheirFace() {
    return this.manifested || this.glimpse instanceof Caught || this.search?.scareIn != null;
  }

  /** Its figure is out, for something it's doing. */
  get hasFigure() {
    return this.manifested || this.glimpse !== null;
  }

  /** Long enough since it was last seen whole for their nerves to make a shadow. */
  get canShadow() {
    return this.world.clock.time >= this.lastWhole + this.shadowAfterWhole;
  }

  /** How long since any of it was last out to be seen. */
  get sinceShown() {
    return this.world.clock.time - this.lastShown;
  }

  get isWalkingAloud() {
    return this.audible && this.isMoving;
  }

  /** Any of it can be seen, or is about to be, or it's out looking for them. */
  get isShowing() {
    return this.manifested || this.glimpse !== null || this.search !== null || this.cast.isShowing || this.trail.isShowing;
  }

  get isMoving() {
    return this.path.length > 0;
  }

  /** Keeping quite still to hear them: stopped in a search, lying in wait where they hide, or at its vigil. The radio's clean then. */
  get isListening() {
    return (this.search?.isStopped ?? false) || (this.waiting !== null && this.world.clock.time < this.waiting.until) || this.glimpse instanceof Vigil;
  }

  /** Head height at its position. */
  get head() {
    return new Vector3(this.position.x, 1.6, this.position.z);
  }

  update(dt: number) {
    const { player, clock } = this.world;
    this.seenThere = null;
    // Or it's out with them, holding on.
    if (this.isAtRest || this.hasGoneOut || (this.settled && this.hand)) return;
    if (player.enteredAt === null) {
      // The visit starts when they come in.
      this.started = clock.time;
      this.nextDecision = this.started + GRACE;
      this.arrivedAt ??= clock.time;
    }
    this.updateMood(dt);
    this.updateStoodAt();
    // Out after them, or walking where it's heard, it's doing something too, not only when an action runs (`Walkie.interference`).
    if (!this.isListening && (this.isShowing || this.isWalkingAloud)) this.stirredAt = clock.time;
    if (!this.settled) {
      this.rhythm.update();
      this.purpose.update(dt);
      this.updateBait();
    }
    this.learnHeart(dt);
    if (!player.isOut) this.updateUnnoticed();
    if (this.isMistaken && !this.shade.isShowing) this.isMistaken = false;
    // Their own nerves' sightings aren't its.
    const isNerves = this.glimpse?.isMistaken === true;
    const showing = this.manifested || (this.glimpse !== null && !isNerves) || (this.shade.isShowing && !this.isMistaken) || this.cast.isShowing || this.trail.isShowing;
    // However it was shown, even if no action says so, it's then a while until the next.
    if (showing && !this.wasShowing) {
      this.rollShowsAgain();
      this.shownSeen = false;
      this.onlyShadow = true;
    }
    // What was building came to it only once it's seen: shown to nobody, the peak was ended by a present nobody had, and then quiet.
    if (showing && !this.shownSeen && this.isSeenShowing(isNerves)) {
      this.shownSeen = true;
      this.rhythm.shown();
    }
    // Their own nerves' shadows aren't counted in showing, so this is only ever its own.
    if (this.manifested || (this.glimpse !== null && !isNerves)) this.onlyShadow = false;
    if (showing) this.lastShown = clock.time;
    this.wasShowing = showing;
    const whole = this.manifested || (this.glimpse !== null && !isNerves) || this.search !== null;
    if (whole && !this.wasWhole) this.shadowAfterWhole = between(SHADOW_AFTER_WHOLE) / Math.max(1, this.world.visibility);
    if (whole) this.lastWhole = clock.time;
    this.wasWhole = whole;
    this.updateShade(dt);
    this.cast.follow(this.search ? this.position : null, this.room, this.search !== null && this.isMoving && !this.atDoor, dt);
    // And in the lamp's light of whatever room it's in. Not while it's drawn: found, it's in front of them.
    this.shade.follow(this.search && !this.hasFigure ? this.position : null, this.room, dt);
    this.updateCast(dt);
    this.updateTrail(dt);
    this.updateSitting(dt);
    this.updateSill(dt);
    this.weight.update(dt, this.position);
    if (!showing && !player.isOut) {
      this.mistake();
      this.mishear();
    }
    if (this.manifested || this.glimpse) this.lightFigure();
    if (this.glimpse) {
      this.updateGlimpse(this.glimpse, dt);
      return;
    }
    if (this.manifested) {
      this.updateManifestation(dt);
      return;
    }
    // Its shadow is where it is, so it's there, and does nothing else meanwhile.
    if (this.cast.isShowing || this.trail.isShowing) {
      this.isStepping = false;
      return;
    }
    // Sat down, or stood at a door: it stays there, whatever it hears, until it gets up.
    if (this.isSeated) {
      this.isStepping = false;
      return;
    }
    // It only listens.
    if (this.world.reading.isOn || this.world.reading.isDone) {
      this.isStepping = false;
      return;
    }
    // It holds still while the player is being warned.
    else this.move(dt);
    this.lastIn.set(this.room, clock.time);
    if (this.settled) {
      // They're out, with the house behind them.
      this.takeChances();
      return;
    }
    if (this.goingOut) {
      this.dwell = Math.max(this.dwell, 1);
      this.nextDecision = Math.max(this.nextDecision, clock.time + MIN_PAUSE);
      return;
    }
    if (this.search) {
      this.dwell = Math.max(this.dwell, 1);
      this.nextDecision = Math.max(this.nextDecision, clock.time + MAX_PAUSE);
      if (!this.search.update(dt)) this.search = null;
      return;
    }
    if (this.waiting) {
      if (!this.isMoving && clock.time < this.waiting.until && this.playerDistance < WAITS_WITHIN) {
        this.dwell = Math.max(this.dwell, 1);
        return;
      }
      this.waiting = null;
    }
    if (this.hand) {
      // It does nothing else meanwhile.
      this.dwell = Math.max(this.dwell, 1);
      this.nextDecision = Math.max(this.nextDecision, clock.time + MAX_PAUSE);
      if (!this.hand.update(dt)) this.hand = null;
      return;
    }
    // They'd know nothing of it.
    if (player.isOut) return;
    if (this.lure) {
      // It does nothing else meanwhile, and goes nowhere else.
      this.dwell = Math.max(this.dwell, 1);
      this.nextDecision = Math.max(this.nextDecision, clock.time + MIN_PAUSE);
      if (!this.lure.update(dt)) this.lure = null;
      return;
    }
    this.updateIntent();
    // Stood at a door it has opened on them, it does nothing else until something comes of it: walking off first, `follow`
    // would bring it back to the door from wherever it had got to.
    if (this.intent) return;
    this.answers.update(dt);
    this.threads.update();
    this.fixation.update();
    // Not on the frame something has just begun, which isn't counted as shown until the next.
    if (!this.manifested && !this.glimpse) this.takeChances();
    if (!this.manifested && !this.glimpse && (!this.shade.isShowing || this.isMistaken) && clock.time >= this.nextDecision) this.decide();
  }

  /** Whatever it's in the middle of, it isn't any more. */
  leaveOff() {
    this.hand?.letGo();
    this.lure = this.hand = null;
    this.waiting = null;
    this.intent = null;
    this.search?.stopNow();
    this.search = null;
    if (this.glimpse) this.figure.hide();
    this.glimpse?.stop?.();
    this.glimpse = null;
    this.shade.hide();
    this.cast.hide();
    this.trail.hide();
    this.castNoted = this.trailNoted = false;
    // Up, or away from the door, on its next frame.
    if (this.sitting) this.sitting.until = 0;
    if (this.atSill) this.atSill.until = 0;
    // Gone at once: walking off out of sight is something it would still be in the middle of.
    if (this.manifested) this.vanish(true);
  }

  /** Stands wherever it's put while it's being told, and does nothing else. With nothing to see of it, it only stays there. */
  attend(audience: Glimpse | null, at: Vector3) {
    this.halt();
    this.position.set(at.x, 0, at.z);
    this.dwell = Math.max(this.dwell, 2);
    this.nextDecision = Math.max(this.nextDecision, this.world.clock.time + 12);
    this.isStepping = false;
    this.glimpse = audience;
  }

  /** It was never in this house, or isn't any more. */
  leave() {
    this.isAtRest = true;
    this.position.set(NOWHERE, 0, NOWHERE);
  }

  /** It takes hold of the player's coat, from behind, if it can. */
  takeHand() {
    if (this.isAtRest || this.isShowing || this.goingOut || this.settled || this.lure || this.quiet || this.rhythm.isHushed || this.world.reading.isOn || this.world.reading.isDone) return false;
    // It's no longer lying in wait anywhere, and doesn't set off anywhere else on the next frame.
    this.world.forHost();
    this.waiting = null;
    this.dwell = Math.max(this.dwell, 1);
    this.hand = new Hand(this.world, this);
    return true;
  }

  /** It's over, and there's nobody there. */
  rest() {
    this.settle();
    this.leave();
    this.agitation = this.longing = 0;
    this.holdingExitUntil = 0;
  }

  /** Does nothing more once the player is out. */
  settle() {
    this.settled = true;
    this.unnoticed = [];
    const { hand } = this;
    // Taken off first: `leaveOff` lets go, which is noted, and here it either keeps hold or is dropped unnoted.
    this.hand = null;
    this.leaveOff();
    // Whoever it has followed out, it keeps hold of.
    if (this.world.leading.hasFollowed) this.hand = hand;
    else hand?.drop();
  }

  walkTo(room: Room, audible = false) {
    // It's on its way to the front door, and nowhere else.
    if (this.goingOut || this.isSeated) return;
    this.path = this.route(room);
    this.stayFor = 0;
    this.audible = audible;
    this.stepsLeft = Infinity;
    this.stepped = 0;
  }

  /** To one spot, silently unless it doesn't care. Says, after, whether it's still on that walk and not on another since. */
  creepTo(room: Room, at: Vector3, audible = false) {
    if (this.goingOut || this.isSeated) return () => false;
    const path = (this.path = this.route(room, at));
    this.stayFor = 0;
    this.audible = audible;
    this.stepsLeft = Infinity;
    this.stepped = 0;
    return () => this.path === path;
  }

  /** The doors it's going through. */
  openDoors() {
    for (const door of this.world.doors) {
      // Looking for them, a shut one is tried at the handle first (`meetDoor`), unless it's already in it.
      if (this.search && !door.isOpen && Math.hypot(door.center.x - this.position.x, door.center.z - this.position.z) > 0.4) continue;
      if (!door.isWide && !door.isMoving && !door.isLocked && !door.chained && Math.hypot(door.center.x - this.position.x, door.center.z - this.position.z) < 0.9) door.fling(0.1 + 0.4 * this.agitation * Math.random());
    }
  }

  /** To the front door, by these, for anyone to hear. */
  goOut(by: Vector3[]) {
    this.goingOut = true;
    this.hand?.letGo();
    this.lure = this.hand = this.waiting = null;
    this.search?.stopNow();
    this.search = null;
    this.path = by.length ? [...this.route(this.world.house.rooms.hallway, by[0]), ...by.slice(1).map((p) => p.clone())] : this.route(this.world.house.rooms.hallway);
    this.audible = true;
    // Every step of it is heard, whatever walk it was on before.
    this.stepsLeft = Infinity;
    this.stepped = 0;
  }

  stayIn() {
    if (!this.goingOut) return;
    this.goingOut = false;
    this.walkTo(this.pickDestination(), true);
  }

  halt() {
    this.path = [];
  }

  /** Time has passed, and it's in some other room. */
  goElsewhere(than: Room) {
    // Never where whoever it was wouldn't go, nor behind a door kept shut (`APART`).
    const rooms = this.world.rooms.filter((r) => r !== than && r !== this.world.person?.shuns && !APART.includes(r.name));
    this.halt();
    this.position.copyFrom(rooms[Math.floor(Math.random() * rooms.length)].randomPoint());
    this.nextDecision = this.world.clock.time + MAX_PAUSE + 4;
  }

  /** Nothing else has it just now, for what it does along a thread or in answer. */
  get isFree() {
    const { reading } = this.world;
    return !this.isShowing && !this.search && !this.lure && !this.hand && !this.goingOut && !this.settled && !this.waiting && !this.isAtRest && !this.intent && !this.quiet && !this.rhythm.isHushed && !reading.isOn && !reading.isDone;
  }

  /** Stays where it is a while, rather than wandering off. */
  holdStill(seconds: number) {
    this.dwell = Math.max(this.dwell, seconds);
    if (this.isMoving) this.stayFor = Math.max(this.stayFor, seconds);
  }

  /**
   * Its own knock (2026-11-29): the same number and the same rhythm every time this visit, one pause in it, so that it's
   * known again. Chosen the first time, in play, so the case's rolls are untouched. `count` for fewer of it.
   */
  knock(at: Vector3, count?: number) {
    const gaps = this.knockPattern;
    const n = Math.min(count ?? gaps.length + 1, gaps.length + 1);
    const breaks = this.breaks;
    // Returns when the last knock comes.
    let t = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) t += gaps[i - 1];
      // Broken off (`breakOff`), the rest never come.
      this.world.clock.after(t, () => breaks === this.breaks && this.world.audio.knock(at));
    }
    return t;
  }

  /**
   * The quiet before it looks for them has come (2026-12-08): whatever it was about, it leaves off there and then. Its steps stop
   * mid-way, a door it was easing stops where it is, a knock stops short of the rest. It used to just end, and the silence after
   * said nothing about why. Now the last thing it did is left unfinished: it's stopped minding the house, and is minding them.
   */
  breakOff() {
    this.breaks++;
    if (this.isMoving && this.audible) {
      this.halt();
      this.audible = false;
      // Stood there a moment, as somebody does who's heard something.
      this.dwell = Math.max(this.dwell, 2 + 2 * Math.random());
    }
    for (const door of this.world.doors) door.stopShort();
  }

  /**
   * What it has settled on and used up this visit, kept with a visit left in the middle (`kept.ts`): taken up again, it isn't a
   * fresh allowance or another ghost. Its door by its place in the doors (-1 none, -2 not chosen yet).
   */
  keepWays() {
    const door = this.ownDoor === undefined ? -2 : this.ownDoor === null ? -1 : this.world.doors.indexOf(this.ownDoor);
    const favourites = this.chosenFavourites ? [...this.chosenFavourites] : null;
    return { impossibles: this.impossibles, refusals: this.refusals, routinesSeen: this.routinesSeen, hasTurned: this.hasTurned, favourites, knock: this.knockGaps, door, answers: this.answers.keep(), fixation: this.fixation.keep(), emboldened: this.world.habits.emboldened };
  }

  restoreWays(w: Partial<ReturnType<Ghost["keepWays"]>>) {
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    this.impossibles = n(w.impossibles);
    this.refusals = n(w.refusals);
    this.routinesSeen = n(w.routinesSeen);
    this.hasTurned = w.hasTurned === true;
    const names = new Set(ACTIONS.map((a) => a.name));
    if (Array.isArray(w.favourites)) this.chosenFavourites = new Set(w.favourites.filter((f) => names.has(f)));
    if (Array.isArray(w.knock) && w.knock.length > 0 && w.knock.every((g) => typeof g === "number")) this.knockGaps = w.knock;
    if (typeof w.door === "number" && w.door >= -1) this.ownDoor = this.world.doors[w.door] ?? null;
    if (w.answers) this.answers.restore(w.answers);
    if (w.fixation) this.fixation.restore(w.fixation);
    this.world.habits.emboldened = n(w.emboldened);
  }

  get knockPattern() {
    if (!this.knockGaps) {
      const count = 3 + Math.floor(Math.random() * 3);
      const beat = 0.3 + Math.random() * 0.2;
      const pause = Math.floor(Math.random() * (count - 1));
      this.knockGaps = Array.from({ length: count - 1 }, (_, i) => (i === pause ? beat * 2.3 : beat));
    }
    return this.knockGaps;
  }

  /** Its own door: one of its favourite room's, which it uses and eases open more than any other. */
  get itsDoor() {
    if (this.ownDoor === undefined) {
      const own = this.world.doors.filter((d) => d.rooms.includes(this.favorite));
      this.ownDoor = own.length ? own[Math.floor(Math.random() * own.length)] : null;
    }
    return this.ownDoor;
  }

  /** Two things at once, far apart, at most this often a visit. */
  get canBeTwoPlaces() {
    return this.impossibles < MAX_IMPOSSIBLE;
  }

  wasTwoPlaces() {
    this.impossibles++;
  }

  /** It's right behind them. It only breathes, and walks off. */
  breathe() {
    const { audio, clock, player } = this.world;
    this.halt();
    audio.breath(this.head, true);
    clock.after(1.4, () => audio.breath(this.head, false));
    if (player.flashlightOn && player.flicker.level > 0) player.flicker.start(0.5, 1);
    this.lured(vary("note breath", ["Something breathed on my neck", "It was right behind me. I felt it breathe", "Something was standing at my back, breathing"]));
    clock.after(3.2, () => {
      if (!this.isShowing && !this.settled && !this.lure && !this.hand && !this.waiting && !this.goingOut && !this.isAtRest) this.walkTo(this.pickDestination(), !this.rhythm.isHushed);
    });
  }

  /** They've called, and dispatch isn't there. It may be. */
  answerForDispatch() {
    // Not in the quiet before a search, which a lure would put off.
    if (this.rhythm.isHushed || Math.random() >= ANSWERS) return false;
    // The call was the host's: the lure is for them, whoever it was after.
    this.world.forHost();
    return this.tryTo("lure");
  }

  /** It's there with them, and only a breath or a door says so. */
  lured(text: string) {
    this.noteSight(text, "lure", 2.5, 0.9);
    this.dwell = 4;
  }

  /** Nudges it toward doing something in a room. It may well not. */
  tempt(room: Room, action: ActionName) {
    this.temptations.set(room, { action, until: this.world.clock.time + TEMPTED_FOR });
  }

  private temptationIn(room: Room) {
    const temptation = this.temptations.get(room);
    return temptation && this.world.clock.time < temptation.until ? temptation.action : null;
  }

  pickDestination() {
    const { links } = this.world.house;
    const { player } = this.world;
    const here = this.room;
    const theirs = player.room;
    const away = (room: Room) => Math.hypot((room.minX + room.maxX) / 2 - player.position.x, (room.minZ + room.maxZ) / 2 - player.position.z);
    const furthest = Math.max(...this.world.rooms.map(away));
    /** 0 for theirs, to 1 for the room furthest from them, mostly the furthest few. */
    const farthest = (room: Room) => (away(room) / furthest) ** 2;
    const weights = this.world.rooms.map((room) => {
      if (room === here) return 0;
      // The room whoever it was kept out of (`person.ts`): it doesn't wander in. What it's after takes it anywhere.
      if (room === this.world.person?.shuns) return 0;
      // Its own room, and where it goes about its routine if that's elsewhere.
      let w = room === this.favorite ? 3 : room === this.routinePlace?.room ? 2 : 1;
      const tempted = this.temptationIn(room) !== null;
      if (tempted) w *= TEMPTED_TO_GO;
      if (room.lit) w *= 0.5;
      w *= this.want.draws?.(this, room) ?? 1;
      w *= this.world.habits.draw(room);
      w *= this.world.keepsakes.draw(room);
      w *= this.purpose.draws(room);
      w *= this.threads.draws(room) * this.answers.draws(room) * this.fixation.draws(room);
      if (room === theirs) w *= drawToThem(this);
      // Their own room is touched by all of its doorways, but isn't next to itself.
      const beside = room === theirs ? [] : links.filter((l) => l.rooms.includes(room) && l.rooms.includes(theirs));
      // In a lull it keeps off, and as something builds it comes closer, so that what's heard comes nearer before anything's seen.
      const { nears } = this.rhythm;
      // In the silence before it looks for them it keeps out of their room, or it would be too near them to start.
      if (room === theirs) w *= this.rhythm.isHushed ? 0 : Math.min(1, nears);
      if (beside.length > 0) {
        w *= NEXT_DOOR * nears;
        // Curious, it goes where they're going.
        if (beside.some((l) => player.isFacing(l.point, AHEAD_FACING))) w *= AHEAD[this.world.hold.stage];
      } else if (room !== this.favorite && room !== theirs) w *= FAR_OFF;
      // In a lull it keeps right off, to the far end of the house, where it's only standing when they come across it.
      if (this.rhythm.name === "lull" && room !== theirs) w *= 1 + FAR_DRIFT * farthest(room);
      // Enough to bring even a grieving one in, despite the player.
      const { approach } = this.haunting;
      if (room === theirs) w *= tempted ? Math.max(1.5, approach * (0.5 + this.agitation)) : approach * (0.5 + this.agitation);
      return w;
    });
    return weighted(this.world.rooms, weights) ?? this.favorite;
  }

  /** An angry enough ghost holds the front door shut for a while when the player tries to leave. */
  refusesExit() {
    const now = this.world.clock.time;
    // With hold of them, it would sooner come too.
    if (this.isAtRest || this.hand) return false;
    if (now < this.holdingExitUntil) return true;
    if (!this.canHoldExit) return false;
    // Once it has them, it has them by the heart. Calm, they can go.
    const { hold, heart } = this.world;
    // What wants them out lets them go, until it has hold of them.
    if (this.purpose.name === "out" && hold.stage < 3) return false;
    const lets = hold.stage === 3 ? !heart.isScared : Math.random() > this.haunting.aggression * this.agitation;
    if (lets) return false;
    this.holdExit();
    if (!this.isShowing && !this.goingOut) this.walkTo(this.world.house.rooms.hallway, true);
    return true;
  }

  get canHoldExit() {
    return this.refusals < (this.world.hold.stage === 3 ? MAX_REFUSALS_HELD : MAX_REFUSALS) && this.world.clock.time >= this.holdingExitUntil;
  }

  holdExit() {
    this.refusals++;
    this.holdingExitUntil = this.world.clock.time + 6 + Math.random() * 6;
  }

  /** The player could see it through the window if it stood outside. */
  canWatchThrough(window: HouseWindow) {
    const { player } = this.world;
    const distance = Vector3.Distance(player.position, window.center);
    return window.curtain.isOpen && distance > 1.5 && distance < 8 && player.hasLineOfSight(window.outside);
  }

  /** Long enough since it last did this, and since it was last seen if it would be. */
  private isReady({ name, visible }: Action) {
    const now = this.world.clock.time;
    if (now < (this.readyAt.get(name) ?? 0)) return false;
    if (!visible) return true;
    // What waits for them coming back can't wait the usual while.
    if (name === "usurp") return now >= this.lastShown + 2;
    // A shadow can be the first of it, with what cast it close behind.
    const { name: phase } = this.rhythm;
    const worse = this.onlyShadow && !SHADOWS.has(name) && (phase === "build" || phase === "peak");
    return now >= this.lastShown + (worse ? this.worseAfter : this.showsAgainAfter);
  }

  /** Half showing itself depends on where the player happens to be looking, so it's taken when the moment comes. */
  private takeChances() {
    const now = this.world.clock.time;
    if (now < this.nextChance) return;
    const outside = !this.world.isIndoors(this.world.player.position);
    if (outside ? now < (this.arrivedAt ?? -Infinity) + OUTSIDE_FROM : this.quiet || this.settled || now < this.started + GRACE) return;
    if (!outside && this.watchForWaiting()) return;
    this.nextChance = now + (this.world.heart.isRunning ? CHANCE_EVERY_RUNNING : CHANCE_EVERY);
    const ready = this.actions.filter((a) => a.opportune && (!outside || a.fromOutside) && this.isReady(a) && !this.isHeldBack(a));
    const usual = shuffled(ready.filter((a) => !a.fleeting));
    for (const action of [...ready.filter((a) => a.fleeting), ...usual.slice(0, CHANCES_AT_ONCE)]) {
      // Working out whether it could takes a while, so whether it would is settled first. No score here is above 1.
      const roll = Math.random() / (TAKE_CHANCE * this.taste(action));
      if (!(roll < 1) || roll >= action.score(this) * this.standsOutFor(action) * this.answers.staredAt(this.plannedHead(action.name)) || this.isNearerThanYet(action.name)) continue;
      this.perform(action);
      return;
    }
  }

  /**
   * Somewhere in its room to stand: far from the player, off in a corner or against a wall, and beyond a doorway from them
   * unless they're both in a passage. Standing in the open in the same room, it's only a figure.
   */
  planAppearance() {
    return (this.standAt = this.reachable(this.findAppearance(), (at) => at));
  }

  private findAppearance() {
    const { player } = this.world;
    const { room } = this;
    if (player.room === room && !PASSAGES.includes(room.name)) return null;
    let best: { at: Vector3; worth: number } | null = null;
    for (let i = 0; i < 24; i++) {
      const at = room.randomPoint();
      const head = at.add(new Vector3(0, 1.6, 0));
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      if (distance < APPEAR_NEAREST || distance > APPEAR_FURTHEST || !room.isClear(at, 0.3)) continue;
      if (!player.hasLineOfSight(head) || !player.hasLineOfSight(at.add(new Vector3(0, 1.1, 0)))) continue;
      const fromWall = Math.min(at.x - room.minX, room.maxX - at.x, at.z - room.minZ, room.maxZ - at.z);
      // Once the house has them it comes closer, where before it stood as far off as it could.
      const worth = (this.world.hold.stage === 3 ? -distance : distance) - fromWall * 1.5 + (player.canSee(head) ? 0 : 1) + BACKLIT * this.against(head) + Math.random();
      if (!best || worth > best.worth) best = { at, worth };
    }
    return best?.at ?? null;
  }

  appear() {
    const at = this.standAt;
    if (!at) return;
    this.position.copyFrom(at);
    this.manifest();
  }

  planPeek() {
    const small = this.figure.maySmall();
    return (this.peekPlan = this.openings().map((o) => planPeek(this.world, o, small)).find((p) => p) ?? null);
  }

  peek() {
    const plan = this.peekPlan;
    if (!plan) return;
    this.position.set(plan.feet.x, 0, plan.feet.z);
    this.startGlimpse(new Peek(this.world, this.figure, plan));
  }

  /**
   * Its routine, in its own room: the same each time, with no idea they're there. Over once it has turned to them. If its
   * favourite room has nowhere it could be seen at it from next door, another room (2026-11-29): until then a visit whose
   * favourite was such a room never had a routine at all. Chosen the first time it's wanted, in play, so the case's rolls are untouched.
   */
  planRoutine() {
    if (this.routinePlace === undefined) {
      const others = shuffled(this.world.rooms.filter((r) => r !== this.favorite && r !== this.world.person?.shuns && !PASSAGES.includes(r.name)));
      this.routinePlace = null;
      for (const room of [this.favorite, ...others]) if ((this.routinePlace = chooseRoutinePlace(this.world, room))) break;
    }
    if (this.hasTurned || !this.routinePlace || this.room !== this.routinePlace.room) return (this.routinePlan = null);
    return (this.routinePlan = this.reachable(planRoutine(this.world, this.routinePlace), (p) => p.from));
  }

  /** It's been watched at it enough to know, or the house has them far enough for it to. */
  get turnsNow() {
    const { stage } = this.world.hold;
    return !this.hasTurned && ((this.routinesSeen >= 2 && stage >= 1) || (this.routinesSeen >= 1 && stage >= 2));
  }

  routine() {
    const plan = this.routinePlan;
    if (!plan) return;
    this.position.set(plan.from.x, 0, plan.from.z);
    this.startGlimpse(new Routine(this.world, this.figure, plan, this.turnsNow));
  }

  planCrossing() {
    return (this.crossPlan = this.openings().map((o) => planCrossing(this.world, o, CROSSING_NEAREST)).find((p) => p) ?? null);
  }

  cross() {
    const plan = this.crossPlan;
    if (!plan) return;
    this.position.set(plan.from.x, 0, plan.from.z);
    this.startGlimpse(new Crossing(this.world, this.figure, plan));
  }

  /**
   * Across behind a doorway, too fast to be sure of, off to the side of where they're looking: where it is now, or where it
   * will be as they turn or walk, timed to be crossing as it comes into view. Or, with them in a passage, out of a doorway well
   * down it and into another.
   */
  planDash() {
    const { world } = this;
    const { player } = world;
    const openings = this.openings();
    const now = openings.map((o) => planCrossing(world, o)).find((p) => p && player.canSee(p.middle) && !player.isFacing(p.middle, DASH_ASIDE));
    if (now) return (this.dashPlan = now);
    if (player.pace.length() > DASH_MOVING || Math.abs(player.turning) > DASH_TURNING) {
      const view = ahead(world, DASH_LEAD);
      const soon = openings
        .map((o) => planCrossing(world, o, 0, view.at))
        .find((p) => p && !player.canSee(p.middle) && wouldSee(world, view, p.middle) && Vector3.Dot(view.forward, p.middle.subtract(view.at).normalize()) < DASH_ASIDE);
      if (soon) return (this.dashPlan = soon);
    }
    const hall = planHallDash(world, (at) => Math.hypot(at.x - this.position.x, at.z - this.position.z) < HALL_DASH_REACH && this.couldBeAt(at));
    return (this.dashPlan = hall);
  }

  dash() {
    const plan = this.dashPlan;
    if (!plan) return;
    this.position.set(plan.from.x, 0, plan.from.z);
    this.startGlimpse(new Crossing(this.world, this.figure, plan, true));
  }

  /** At the top of a doorway, from the room beyond it. */
  planLintel() {
    const plan = this.openings().map((o) => planLintel(this.world, o)).find((p) => p && canBeMadeOut(this.world, p)) ?? null;
    return (this.lintelPlan = plan);
  }

  lintel() {
    if (this.lintelPlan) this.emerge(this.lintelPlan);
  }

  /** Over a doorway, hanging down into it (`hang.ts`), where there's light to make it out by. */
  planHang() {
    const { player } = this.world;
    const isLit = (p: HangPlan) => p.room.lit || (player.flashlightOn && player.flicker.level > 0 && player.isFacing(p.out, 0.8) && player.beamReaching(p.out) >= 0.3);
    return (this.hangPlan = this.openings().map((o) => planHang(this.world, o)).find((p) => p && isLit(p)) ?? null);
  }

  /** They're turned to the doorway, so it can only fall into it. Otherwise it comes down unwatched, and swings. */
  hangFaced(plan: HangPlan) {
    return this.world.player.isFacing(plan.out, 0.86);
  }

  hang() {
    const plan = this.hangPlan;
    if (!plan) return;
    this.position.copyFrom(plan.stands);
    // Its sound and the fright come of it being made out as it falls (`updateGlimpse`), not of it falling: lit by the lamp's
    // reckoning wasn't always light enough on screen to see it by, and the loudest sting played at nothing.
    const hang = new Hang(this.world, this.figure, plan, this.hangFaced(plan) ? "drop" : "sway", () => {});
    this.startGlimpse(hang);
  }

  planPane() {
    const window = shuffled(this.world.windows.filter((w) => w.spec.room === this.room));
    return (this.panePlan = window.map((w) => planPane(this.world, w)).find((p) => p && this.couldBeAt(p.from)) ?? null);
  }

  pane() {
    if (this.panePlan) this.emerge(this.panePlan);
  }

  planLurk() {
    const plan = planLurk(this.world, this.room);
    return (this.lurkPlan = plan && canBeMadeOut(this.world, plan) && this.couldBeAt(plan.from) ? plan : null);
  }

  lurk() {
    if (this.lurkPlan) this.emerge(this.lurkPlan);
  }

  planGuise() {
    return (this.guisePlan = this.reachable(this.world.guises.plan(this.room, this.position), (p) => p.thing.at));
  }

  guise() {
    if (!this.guisePlan) return;
    const { thing } = this.guisePlan;
    this.position.set(thing.at.x, 0, thing.at.z);
    this.startGlimpse(new Guise(this.world, this.figure, thing));
  }

  planLoom() {
    return (this.loomPlan = this.reachable(planLoom(this.world, this.room, this.position), (p) => p.at));
  }

  loom() {
    if (!this.loomPlan) return;
    this.position.copyFrom(this.loomPlan.at);
    this.startGlimpse(new Loom(this.world, this.figure, this.loomPlan));
  }

  /** Playing together: in a doorway in the dark, as the other officer. */
  planUniform() {
    if (!this.decoy) return (this.uniformPlan = null);
    return (this.uniformPlan = this.reachable(planUniform(this.world, this.position, this.cast.patches), (p) => p.at));
  }

  uniform() {
    if (!this.uniformPlan || !this.decoy) return;
    this.position.copyFrom(this.uniformPlan.at);
    this.startGlimpse(new Uniform(this.world, this.decoy, this.uniformPlan));
  }

  /** Somewhere in their own room out of their sight, or at the edge of it in the dark. */
  planPresent() {
    return (this.presentPlan = this.reachable(planHere(this.world, this.position, this.lightAt), (p) => p.at));
  }

  present() {
    if (!this.presentPlan) return;
    this.position.copyFrom(this.presentPlan.at);
    this.startGlimpse(new Waiting(this.world, this.figure, this.presentPlan));
  }

  /** Only when it's been offered: behind the door they've opened, in the dark room they're coming into, ahead as they run. */
  planWithin() {
    const wait = this.waitFor;
    if (!wait) return (this.withinPlan = null);
    const { world, position } = this;
    const plan = wait.door ? planBehindDoor(world, position, wait.door, this.lightAt) : wait.way === "ahead" ? planAhead(world, position, this.lightAt) : planEntry(world, position, this.lightAt);
    return (this.withinPlan = this.reachable(plan, (p) => p.at));
  }

  within() {
    if (!this.withinPlan) return;
    this.position.copyFrom(this.withinPlan.at);
    this.startGlimpse(new Waiting(this.world, this.figure, this.withinPlan));
  }

  private lightAt = (head: Vector3) => lightAt(this.world, head, this.cast.patches);

  /** They've opened a shut door. If it's near, it may be standing in there. */
  private opened(door: Door) {
    const { world } = this;
    if (!world.isIndoors(world.player.position) || this.quiet || world.clock.time < this.started + GRACE) return;
    const beyond = door.rooms[0] === world.player.room ? door.rooms[1] : door.rooms[0];
    const chance = (isUnlit(world, beyond) ? DOOR_DARK : DOOR_LIT)[world.hold.stage];
    this.offerWait({ way: "door", door }, chance);
  }

  /** Coming to a dark doorway, or running: a roll for each doorway, and every so often while they run. */
  private watchForWaiting() {
    const { world } = this;
    const { player, house, clock } = world;
    const near = house.links.find((l) => l.rooms.includes(player.room) && Math.hypot(l.point.x - player.position.x, l.point.z - player.position.z) < 2.2) ?? null;
    if (near !== this.cameTo) {
      this.cameTo = near;
      if (near && !world.heart.isRunning && this.offerWait({ way: "entry" }, ENTRY[world.hold.stage])) return true;
    }
    if (!world.heart.isRunning || clock.time < this.rolledAhead + AHEAD_EVERY) return false;
    this.rolledAhead = clock.time;
    return this.offerWait({ way: "ahead" }, WAIT_AHEAD[world.hold.stage]);
  }

  private offerWait(wait: { way: WaitingWay; door?: Door }, chance: number) {
    if (Math.random() >= chance * this.world.visibility) return false;
    this.waitFor = wait;
    const done = this.tryTo("within");
    this.waitFor = null;
    return done;
  }

  planAfar() {
    return (this.afarPlan = this.reachable(planAfar(this.world, this.room, this.position, this.seenAt, (head) => BACKLIT * this.against(head)), (p) => p.at));
  }

  standAfar() {
    if (!this.afarPlan) return;
    this.position.copyFrom(this.afarPlan.at);
    this.startGlimpse(new Afar(this.world, this.figure, this.afarPlan));
  }

  planDen() {
    return (this.denPlan = this.reachable(planDen(this.world, this.room, this.position, this.lastDen), (p) => p.spot.front));
  }

  /** Into somewhere a person would hide, by itself. The place, if it got in. */
  den() {
    const plan = this.denPlan;
    if (!plan) return null;
    this.halt();
    this.position.set(plan.spot.eye.x, 0, plan.spot.eye.z);
    this.startGlimpse(new Den(this.world, this, this.figure, plan));
    this.dens++;
    this.lastDen = plan.spot;
    return plan.spot;
  }

  /** Whether it may take hold of them just now, from where it's hidden: seldom, never twice close together, and not if they've asked it not to. */
  mayTouch() {
    const { clock, hold, noAttacks } = this.world;
    const most = this.haunting.aggression >= 0.6 && hold.stage >= 2 ? TOUCHES_NASTY : TOUCHES_MOST;
    return !noAttacks && this.touches < most && clock.time - this.touchedAt > TOUCHES_APART;
  }

  touched() {
    this.touches++;
    this.touchedAt = this.world.clock.time;
    this.agitation = Math.min(1, this.agitation + 0.1);
    this.pressure += 0.4;
  }

  /** Something of it where it was hidden that wasn't a sight of it: heard, or felt. Always written when it's as plain as `weight` says. */
  noteDen(text: string, fright: number, weight = 2.5) {
    this.world.notebook.addOnceOver({ text, kind: "den", room: this.world.player.room.name, weight }, { after: 0.6 });
    this.world.heart.frighten(fright);
    this.world.hold.add("noticed");
    this.rhythm.noticedOne("den");
    this.see(this.position);
    this.pressure += fright / 2;
  }

  planGap() {
    return (this.gapPlan = this.reachable(planGap(this.world, this.room, this.position, this.easedDoor), (p) => p.at));
  }

  standInGap() {
    if (!this.gapPlan) return;
    this.position.copyFrom(this.gapPlan.at);
    this.startGlimpse(new Gap(this.world, this.figure, this.gapPlan));
  }

  /** Right outside a motel unit's door, for whoever has their eye to its peephole (`unitDoors.ts`). */
  planOutside() {
    const { peeping } = this.world.player;
    if (!(peeping instanceof Peep) || !peeping.isIn || this.room === peeping.at.unit) return (this.outsidePlan = null);
    const at = peeping.at.standsAt(OUTSIDE_STANDS);
    return (this.outsidePlan = Vector3.Distance(at, this.position) < OUTSIDE_REACH && this.couldBeAt(at) ? peeping.at : null);
  }

  standOutside() {
    const door = this.outsidePlan;
    if (!door) return;
    const at = door.standsAt(OUTSIDE_STANDS);
    this.position.set(at.x, 0, at.z);
    this.startGlimpse(new Outside(this.world, this.figure, door));
  }

  /** Across a motel bed from somebody down on the floor looking under it, for when they get up (`beyond.ts`), from near enough. */
  planBeyond() {
    const { motelCase, player } = this.world;
    const bed = player.aimed;
    if (!motelCase || !player.isCrouched || player.hiding || !(bed instanceof HideSpot) || bed.kind !== "bed" || bed.room !== player.room) return (this.beyondPlan = null);
    const feet = Beyond.feetFor(this.world, bed);
    return (this.beyondPlan = feet && Vector3.Distance(feet, this.position) < OUTSIDE_REACH && this.couldBeAt(feet) ? { bed, feet } : null);
  }

  standBeyond() {
    const plan = this.beyondPlan;
    if (!plan) return;
    this.position.set(plan.feet.x, 0, plan.feet.z);
    this.startGlimpse(new Beyond(this.world, this.figure, plan.bed, plan.feet));
  }

  /** Beside the garage's car, at the pit's edge, for somebody down in it (`rim.ts`), from near enough. */
  planRim() {
    const { player } = this.world;
    if (!isInPit(this.world) || player.hiding || player.isCrouched) return (this.rimPlan = null);
    const feet = Rim.feetFor(this.world, player.room);
    return (this.rimPlan = feet && Vector3.Distance(feet, this.position) < OUTSIDE_REACH && this.couldBeAt(feet) ? feet : null);
  }

  standRim() {
    const feet = this.rimPlan;
    if (!feet) return;
    this.position.set(feet.x, 0, feet.z);
    this.startGlimpse(new Rim(this.world, this.figure, this.world.player.room, feet));
  }

  planFarEnd() {
    return (this.farEndPlan = this.reachable(planFarEnd(this.world, this.position, { haunt: this.seenAt, nearer: this.walkedAt }), (p) => p.peek?.feet ?? p.at));
  }

  /** At the far end of their passage while their light fails: standing there, or round a doorway if there's a lamp on. */
  farEnd() {
    const plan = this.farEndPlan;
    if (!plan) return;
    if (plan.peek) {
      this.position.set(plan.peek.feet.x, 0, plan.peek.feet.z);
      this.startGlimpse(new Peek(this.world, this.figure, plan.peek, PEEK_OUT));
      return;
    }
    this.position.copyFrom(plan.at);
    this.startGlimpse(new FarEnd(this.world, this.figure, plan));
  }

  /** It has moved them off the spot they keep to. Something may wait for them to come back. */
  setBait(spot: Spot, lamp: Room | null) {
    let left = Math.random() * Object.values(BAIT_WAYS).reduce((a, b) => a + b, 0);
    let way = (Object.keys(BAIT_WAYS) as (keyof typeof BAIT_WAYS)[]).find((w) => (left -= BAIT_WAYS[w]) <= 0) ?? "nothing";
    if (way === "breath" && !lamp) way = "spot";
    // A spot it has had to move them off before, it's waiting in when they come back.
    if (spot.moved > 0 && way === "nothing" && Math.random() < 0.7) way = "spot";
    spot.moved++;
    spot.movedAt = spot.seconds;
    this.bait = { spot, lamp, at: this.world.clock.time, way, left: false, doorway: null };
  }

  private updateBait() {
    const { bait } = this;
    if (!bait) return;
    const { player, clock, house, audio, notebook, heart, hold } = this.world;
    if (clock.time - bait.at > BAIT_LASTS) {
      this.bait = null;
      return;
    }
    const { spot } = bait;
    // Together, it waits on the one it moved, not whoever it's after meanwhile.
    if (spot.by && spot.by !== player) return;
    if (!bait.left && Math.hypot(player.position.x - (spot.middle ?? spot.at).x, player.position.z - (spot.middle ?? spot.at).z) > LEFT_SPOT) {
      bait.left = true;
      if (bait.way === "nothing") return void (this.bait = null);
    }
    // The way out of that room they went, which is the way they'll come back.
    if (bait.left && !bait.doorway && player.room !== spot.room) {
      const link = house.links.find((l) => l.rooms.includes(spot.room) && l.rooms.includes(player.room));
      if (link) {
        const inward = new Vector3((spot.room.minX + spot.room.maxX) / 2 - link.point.x, 0, (spot.room.minZ + spot.room.maxZ) / 2 - link.point.z).normalize();
        bait.doorway = new Vector3(link.point.x + inward.x * 0.6, 0, link.point.z + inward.z * 0.6);
      }
    }
    // They've put the lamp back on. Right behind them as they do.
    if (bait.way === "breath" && bait.lamp?.lit && this.world.hasSwitched(bait.lamp, bait.at)) {
      this.bait = null;
      // Not now, and not later either: later it wouldn't be at the switch.
      if (this.isShowing || this.rhythm.isHushed) return;
      const at = player.position.subtract(player.forward.scale(0.45));
      at.y = player.position.y;
      audio.breath(at, false);
      notebook.addOnceOver({ text: vary("note bait breath", ["Something breathed behind me, at the switch", "I put the light on, and something breathed. Right behind me", "Something was behind me at the switch. I heard it breathe"]), kind: "unsettle", room: player.room.name, weight: 2 }, { after: 0.8 });
      heart.frighten(0.7);
      hold.add("noticed");
      this.rhythm.noticedOne("bait");
    }
  }

  /** Someone where they kept to, or in the doorway they come back through, put there while they aren't looking that way. */
  planUsurp() {
    const { bait } = this;
    this.usurpPlan = null;
    if (!bait?.left || (bait.way !== "spot" && bait.way !== "door")) return null;
    const { player, house } = this.world;
    const { spot } = bait;
    const at = bait.way === "spot" ? spot.at : bait.doorway;
    if (!at || (spot.by && spot.by !== player)) return null;
    const isBeside = player.room === spot.room || house.links.some((l) => l.rooms.includes(spot.room) && l.rooms.includes(player.room));
    const distance = Math.hypot(player.position.x - at.x, player.position.z - at.z);
    const head = new Vector3(at.x, HEAD_HEIGHT, at.z);
    if (!isBeside || distance < USURP_NEAREST || distance > USURP_FURTHEST || Vector3.Distance(this.position, at) > USURP_REACH) return null;
    if (player.canSee(head) || !player.hasLineOfSight(head) || !this.couldBeAt(at)) return null;
    return (this.usurpPlan = { room: spot.room, at: at.clone(), heading: bait.way === "spot" ? spot.heading : null });
  }

  usurp() {
    const plan = this.usurpPlan;
    if (!plan || !this.bait) return;
    this.bait.spot.taken = true;
    this.bait = null;
    this.position.set(plan.at.x, 0, plan.at.z);
    this.startGlimpse(new InTheirPlace(this.world, this.figure, plan));
  }

  planBehind() {
    return (this.behindPlan = this.reachable(planBehind(this.world, this.position), (p) => p.window.center));
  }

  standBehind() {
    if (!this.behindPlan) return;
    this.goTo(this.behindPlan.window);
    this.startGlimpse(new Behind(this.world, this.figure, this.behindPlan, 1));
  }

  planPass() {
    return (this.passPlan = this.reachable(planPass(this.world, this.position), (p) => p.window.center));
  }

  passBy() {
    if (!this.passPlan) return;
    this.goTo(this.passPlan.window);
    this.startGlimpse(new Pass(this.world, this.figure, this.passPlan));
  }

  /** It has found them, and is right in front of them. */
  catch(at: Vector3) {
    this.position.set(at.x, 0, at.z);
    this.startGlimpse(new Caught(this.world, this.figure, at, 1));
  }

  /** Right in front of them, if it can be seen there. */
  catchInFront() {
    const at = Math.random() < this.world.visibility ? inFrontOf(this.world) : null;
    if (at) this.catch(at);
    return at !== null;
  }

  /** In a place they've kept hiding, for them to come back to. */
  lieInWait(spot: HideSpot) {
    this.halt();
    this.position.set(spot.front.x, 0, spot.front.z);
    this.dwell = Math.max(this.dwell, 1);
    this.waiting = { spot, until: this.world.clock.time + LIES_IN_WAIT };
  }

  /** They've gone to hide, or looked in, and it's there. */
  private isIn(spot: HideSpot, isGettingIn = false) {
    const isCoat = spot.kind === "coats" && this.glimpse instanceof Guise && this.glimpse.thing.likeness.kind === "coat";
    // Only looked at, one hidden by itself is left to draw back.
    const den = isGettingIn && this.glimpse instanceof Den && this.glimpse.spot === spot && !this.glimpse.isOver ? this.glimpse : null;
    if (den && !this.search) {
      // In there by itself, it's beside them once they're in, and only the nastiest takes them for it, once the house has them.
      const takes = !this.world.noAttacks && this.haunting.aggression >= 0.6 && this.world.hold.stage >= 2 && !den.isHolding;
      if (!takes) {
        den.joined();
        return false;
      }
    }
    if ((this.waiting?.spot !== spot && !isCoat && !den) || this.world.noAttacks || this.search) return false;
    if (this.glimpse) this.figure.hide();
    this.glimpse?.stop?.();
    this.glimpse = null;
    this.waiting = null;
    this.agitation = Math.max(0, this.agitation - 0.3);
    this.world.hold.add("found");
    const at = new Vector3(spot.eye.x, 0, spot.eye.z);
    let along: Vector3 | undefined;
    if (spot.kind === "bed") {
      // Lying under it, its head at the edge they've come to, or the mattress would hide it, and its body along that edge, so
      // its face is turned out to them.
      const { minimumWorld: min, maximumWorld: max, centerWorld: middle } = spot.mesh.getBoundingInfo().boundingBox;
      const { position } = this.world.player;
      at.x = Math.min(max.x - BED_EDGE, Math.max(min.x + BED_EDGE, position.x));
      at.z = Math.min(max.z - BED_EDGE, Math.max(min.z + BED_EDGE, position.z));
      const isEnd = Math.min(at.x - min.x, max.x - at.x) < Math.min(at.z - min.z, max.z - at.z);
      along = isEnd ? new Vector3(0, 0, middle.z < at.z ? -1 : 1) : new Vector3(middle.x < at.x ? -1 : 1, 0, 0);
    }
    this.startGlimpse(new Caught(this.world, this.figure, at, 1, true, along));
    this.position.set(spot.front.x, 0, spot.front.z);
    return true;
  }

  /** Alone, as far as it knows. */
  keepVigil() {
    const { place } = this.world.past;
    // The first ever, it rises right outside where they're hidden, takes a breath, and goes: there's no missing that it went somewhere.
    const { hiding } = this.world.player;
    if (hiding && recall<string[]>(VIGIL_NEAR, []).length === 0 && hiding.spot.room !== place) {
      remember(VIGIL_NEAR, ["true"]);
      this.position.copyFrom(hiding.spot.front);
      this.world.audio.breath(this.head, true);
    }
    const path = this.route(place);
    // It's watched there, so it stands clear of the furniture, somewhere it can walk straight to from the doorway.
    const from = path.at(-2) ?? this.position;
    for (let i = 0; i < 24; i++) {
      const at = place.randomPoint();
      if (!place.isClear(at, 0.3) || !isClearWalk(place, from, at)) continue;
      path[path.length - 1] = at;
      break;
    }
    this.startGlimpse(new Vigil(this.world, this, this.figure, path));
  }

  /** They're in, and the house is still only itself (`OPENING` in rhythm.ts). */
  get isOpeningQuiet() {
    return this.rhythm.isOpening && this.world.player.enteredAt !== null && this.world.isIndoors(this.world.player.position);
  }

  /** Does it now if it can, out of turn. `promised` is never let go by for being worn: it said it would. Not while it sits or
   * stands at a door, which would refuse the walk and count it done all the same: a promise is tried again till it's due. */
  tryTo(name: ActionName, promised = false) {
    const action = this.actions.find((a) => a.name === name);
    // Nothing breaks the silence before a search but the search, or signing off as them.
    if (this.rhythm.isHushed && name !== "search" && name !== "sign off") return false;
    // Nor the house's opening quiet, once they're in.
    if (this.isOpeningQuiet) return false;
    // Nor the lull after a scare, but for what ends it.
    if (this.quiet && name !== "search" && name !== "sign off") return false;
    if (!action || this.isAtRest || this.isSeated || this.hand || this.lure || this.isShowing || this.goingOut || this.settled || this.world.reading.isOn || this.world.reading.isDone || !this.isReady(action) || this.isHeldBack(action) || action.score(this) === 0 || this.isNearerThanYet(name)) return false;
    // Something heard that they've had enough of lately is let go by, now and then: threads and nudges try another way.
    if (!promised && !action.visible && !FREE_TO_NOTICE.has(name) && name !== "answer" && name !== "thread") {
      const now = this.world.clock.time;
      if ((this.letBy.get(name) ?? -Infinity) > now) return false;
      if (Math.random() > Math.max(MOST_WORN, this.rhythm.freshness(name))) {
        this.letBy.set(name, now + LET_BY_FOR);
        return false;
      }
    }
    this.waiting = null;
    this.perform(action);
    // Out of turn isn't twice in a row: what it would have decided next waits as it would after any other.
    const { time } = this.world.clock;
    this.nextDecision = Math.max(this.nextDecision, time + MIN_PAUSE + Math.random() * (MAX_PAUSE - MIN_PAUSE));
    return true;
  }

  /**
   * It would be noticed, and it may not let them notice anything just now (`Rhythm.canBeNoticed`). What the visit is (a search,
   * signing off as them, their own calls) never waits, nor the first thing it answers, which is the one sure cause and effect of a
   * visit. What nobody would notice (not seen, not done to them, out of their room and their hearing) goes on regardless.
   */
  private isHeldBack(action: Action) {
    const { name } = action;
    if (this.rhythm.canBeNoticed || FREE_TO_NOTICE.has(name)) return false;
    if (name === "answer" && this.answers.isFirst && !this.rhythm.isWithdrawn) return false;
    return !!action.visible || DONE_TO_PLAYER.has(name) || this.rhythm.isInEarshot;
  }

  /** Where the frame can't say: lit by the room's lamp or their beam, or against the sky. */
  private couldMakeOut(head: Vector3, room: Room) {
    return !this.world.isIndoors(head) || room.lit || this.world.player.isLighting(head);
  }

  /** Whatever it's showing itself as has been looked at. */
  private isSeenShowing(isNerves: boolean) {
    if (this.manifested) return this.seenFor > 0;
    if (this.glimpse && !isNerves) return this.glimpse.seenFor > 0;
    return (this.shade.isShowing && !this.isMistaken && this.shade.seenFor > 0) || (this.cast.isShowing && this.cast.seenFor > 0) || (this.trail.isShowing && this.trail.seenFor > 0);
  }

  /** Planned nearer them than it's seen whole yet (`NEAREST_SEEN`). */
  private isNearerThanYet(name: ActionName) {
    const { player, hold } = this.world;
    if (name === "usurp" || !this.world.isIndoors(player.position)) return false;
    const head = this.plannedHead(name);
    return head !== null && Math.hypot(head.x - player.position.x, head.z - player.position.z) < NEAREST_SEEN[hold.stage];
  }

  /** It's something it would do by now, and it's long enough since it last did. */
  isReadyFor(name: ActionName) {
    const action = this.actions.find((a) => a.name === name);
    return action !== undefined && this.isReady(action);
  }

  /** However lately it did. */
  allow(name: ActionName) {
    this.readyAt.delete(name);
  }

  /** It could be talking to dispatch as them. */
  get canAnswerForThem() {
    const { hold, player } = this.world;
    return hold.stage > 0 && this.world.taken.has("voice") && this.world.isIndoors(player.position) && !this.isShowing && !this.goingOut && !this.settled && !this.lure && !this.hand && this.playerDistance > 2;
  }

  /** The camera beside it goes off. Where that was. */
  flash() {
    const { at, glimpse } = this.world.camera.goOff(this, this.world.clock.time >= this.lastShown + this.showsAgainAfter);
    if (glimpse) this.startGlimpse(glimpse);
    // The camera's own position, which moves with it if it's picked up or knocked.
    return at.clone();
  }

  startSearch() {
    // Outside a guest's turn, it's the host's doing (a call on their radio): the host it's looking for.
    this.world.forHost();
    this.waiting = null;
    this.search = new Search(this.world, this, this.rhythm.hushedIn ?? this.world.player.room);
  }

  /** Just inside, since anywhere outside counts as the hallway. */
  private goTo({ center }: HouseWindow) {
    this.position.set(center.x, 0, center.z);
  }

  private emerge(plan: EmergePlan) {
    if (plan.stands) this.position.copyFrom(plan.stands);
    this.startGlimpse(new Emerge(this.world, this.figure, plan, this.isDirect(plan)));
  }

  /**
   * Its eyes are red this time. Inside, only as it takes them (`Caught`): red eyes anywhere else were a film's (2026-11-29). From the
   * yard, over what earlier visits left standing, which is a sign more than a look.
   */
  private seesRed() {
    const { player, statement } = this.world;
    return !this.world.isIndoors(player.position) && statement.standing.length > 0 && Math.random() < RED_OUTSIDE;
  }

  /** They're looking right where it would be. */
  isDirect(plan: EmergePlan) {
    return this.world.player.isFacing(plan.out, DIRECT);
  }

  /** It opened a door of theirs from the other side, and stands at it. What comes of that is `follow`. */
  meant(door: Door) {
    const { player, clock } = this.world;
    const from = door.rooms[0] === player.room ? door.rooms[1] : door.rooms[0];
    if (this.isAtRest || this.world.reading.isOn || this.world.reading.isDone) return;
    if (!door.rooms.includes(player.room) || this.room === player.room || !this.world.isIndoors(player.position) || this.search || this.hand || this.lure || this.goingOut) return;
    // Nothing could come of it just now, and it would only stand there.
    if (this.rhythm.isHushed || !this.isReadyFor("follow")) return;
    this.intent = { door, room: player.room, from, at: clock.time, after: between(FOLLOW_AFTER) };
    this.atDoor = null;
    this.halt();
    // Or the next frame's wandering walks it off from the door it has just opened.
    this.holdStill(INTENT_FOR);
  }

  private updateIntent() {
    const { intent } = this;
    if (!intent) return;
    const since = this.world.clock.time - intent.at;
    if (since > INTENT_FOR || this.world.player.room !== intent.room || !intent.door.isOpen) {
      this.intent = null;
      if (!this.isMoving && !this.isShowing) this.walkTo(this.pickDestination());
      return;
    }
    // Once it's open enough to look round, or has been swinging long enough.
    if (since < intent.after || (!intent.door.isWide && since < FOLLOW_SWINGS)) return;
    if (this.tryTo("follow")) this.intent = null;
  }

  /** It waits where it is, unseen, for a while. */
  lingerFor(seconds: number) {
    this.halt();
    this.dwell = Math.max(this.dwell, seconds);
  }

  /** A few steps in through the door, heard, stopping short of them and off to one side. False if there's nowhere to stop. */
  stepIn(door: Door, room: Room) {
    const { player } = this.world;
    const inward = intoRoom(door, room);
    const across = new Vector3(inward.z, 0, -inward.x);
    let best: { at: Vector3; worth: number } | null = null;
    for (let i = 0; i < 16; i++) {
      const at = door.center.add(inward.scale(between(STEPS_IN))).addInPlace(across.scale(between([-1.6, 1.6])));
      at.y = 0;
      const distance = Math.hypot(at.x - player.position.x, at.z - player.position.z);
      if (distance < STEPS_STOP || !room.contains(at) || !room.isClear(at, 0.3) || !isClearWalk(room, door.center, at)) continue;
      // As far in as it can, without coming at them.
      const worth = Vector3.Dot(at.subtract(door.center), inward) + Math.random();
      if (!best || worth > best.worth) best = { at, worth };
    }
    if (!best) return false;
    this.creepTo(room, best.at, true);
    this.stepsLeft = Math.round(between([3, 6]));
    this.dwell = this.stayFor = between([6, 12]);
    return true;
  }

  /** Round the edge of the door it has just opened. */
  peekThrough(door: Door, from: Room) {
    const { player } = this.world;
    const opening = openingsInto(this.world, from, door).find(({ link }) => link === door.spec);
    if (!opening) return false;
    const distance = Math.hypot(opening.link.point.x - player.position.x, opening.link.point.z - player.position.z);
    const plan = distance > 2 ? planPeek(this.world, opening) : null;
    if (!plan || !this.couldBeAt(plan.feet)) return false;
    this.peekPlan = plan;
    this.peek();
    return true;
  }

  /** Standing just beyond the doorway it has opened, facing in. */
  standInDoorway(door: Door, from: Room) {
    const { player } = this.world;
    const inward = intoRoom(door, from);
    const across = new Vector3(inward.z, 0, -inward.x);
    // A door left at an angle may be in the way of the middle of it.
    const at = [0, 0.25, -0.25]
      .map((aside) => door.center.add(inward.scale(IN_DOORWAY_BACK)).addInPlace(across.scale(aside)).multiplyByFloats(1, 0, 1))
      .find((at) => Math.hypot(at.x - player.position.x, at.z - player.position.z) >= IN_DOORWAY_FROM && from.contains(at) && this.couldBeAt(at) && player.hasLineOfSight(at.add(new Vector3(0, HEAD_HEIGHT, 0))));
    if (!at) return false;
    this.position.copyFrom(at);
    this.manifest();
    return true;
  }

  /** Its shadow, across the light falling through that door. */
  castThrough(door: Door) {
    const plan = this.cast.plan(this.position, this.haunting.name);
    if (!plan || plan.link !== door.spec || this.world.player.isLighting(plan.look)) return false;
    this.castNow();
    return true;
  }

  /** They heard or saw something of it there, just now. Nothing if it was somewhere it isn't. */
  perceive(at: Vector3) {
    if (Math.hypot(at.x - this.position.x, at.z - this.position.z) > SIGN_NEAR) return;
    this.see(at);
  }

  /** They saw it there, whether or not that's where it really is. */
  private see(at: Vector3) {
    this.perceived = { at: at.clone(), time: this.world.clock.time };
  }

  /** If they could hear what it did there. */
  private heardAt(at: Vector3) {
    if (this.world.canHear(at, 1, false)) this.perceive(at);
  }

  /** It could have got there by now, from where they last knew it was. */
  couldBeAt(at: Vector3 | null | undefined) {
    const known = this.perceived;
    if (!at || !known) return true;
    const pace = this.haunting.speed * (1 + this.agitation * 0.5);
    return Math.hypot(at.x - known.at.x, at.z - known.at.z) <= REACH_SLACK + pace * (this.world.clock.time - known.time);
  }

  /** The plan, if it's somewhere it could be. */
  private reachable<T>(plan: T | null, at: (plan: T) => Vector3 | null | undefined): T | null {
    return plan && this.couldBeAt(at(plan)) ? plan : null;
  }

  private openings() {
    const { player } = this.world;
    // The ones with light in the room behind it first, so it's seen against that.
    const lit = (o: Opening) => lightAt(this.world, o.link.point.add(o.inward.scale(1.5)).addInPlaceFromFloats(0, HEAD_HEIGHT, 0), this.cast.patches) + 0.1 * Math.random();
    return openingsInto(this.world, this.room)
      .filter(({ link }) => Math.hypot(link.point.x - this.position.x, link.point.z - this.position.z) < OPENING_REACH)
      .filter(({ link }) => this.couldBeAt(link.point))
      .filter(({ link }) => {
        const distance = Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z);
        return distance > 2 && distance < 9;
      })
      .map((o) => ({ o, light: lit(o) }))
      .sort((a, b) => b.light - a.light)
      .map(({ o }) => o);
  }

  private startGlimpse(glimpse: Glimpse) {
    this.glimpse = glimpse;
    this.ranPast = false;
    this.seenSmall = false;
    this.seenPlain = false;
    this.inViewFor = 0;
    const red = this.seesRed();
    this.figure.redEyes = red;
    if (glimpse instanceof Peek) glimpse.redEyes = red;
    this.lightFigure();
    this.path = [];
    this.audible = false;
    // Its last step isn't still being heard while it's seen.
    this.isStepping = false;
  }

  /** No sting. It's only written down if the player got a clear look. */
  private updateGlimpse(glimpse: Glimpse, dt: number) {
    const { head } = glimpse;
    // Through a peephole the shut door still blocks line of sight: there, being at the hole is seeing it.
    const inView = glimpse instanceof Outside ? glimpse.isWatched : this.world.player.canSee(head);
    // Seen means seen: what's lit is asked of the picture as before, and the rest (a shape against light, eyes in a corner) by
    // how plain it is in the frame too, where the frame can say. Facing it with nothing in the way counted even when there was
    // nothing on screen to make out, and the sting and the note said it was there.
    const needsLight = NEEDS_LIGHT.has(glimpse.kind);
    const plain = needsLight || glimpse.kind === "caught" ? null : this.onScreen.plainness(head, "figure", glimpse);
    const shows = needsLight ? this.onScreen.shows(head, "figure", glimpse) : plain === null || (typeof plain === "number" && plain >= PLAIN * HALF_SEEN);
    const looking = isLookedAt(this.world, head, false, inView) && shows;
    // Where the frame can't say (none drawn lately, or no way to read it), plain is what the lamp, their beam or the sky behind
    // would make it: counted plain regardless, the loudest stings could still play at a black corner.
    const unread = plain === null && !needsLight && glimpse.kind !== "caught";
    const isPlain = typeof plain === "number" ? plain >= PLAIN : unread ? this.couldMakeOut(head, glimpse.room) : true;
    this.seenPlain ||= looking && isPlain;
    this.ranPast ||= looking && this.world.heart.isRunning;
    this.seenSmall ||= looking && this.figure.small;
    // Behind a curtain nobody pulled, or hidden with nothing showing, it wasn't there to be ignored.
    const waiting = (glimpse instanceof Hang || glimpse instanceof Beyond) && glimpse.isWaiting;
    if (inView && !(glimpse instanceof Behind && !glimpse.shown) && !(glimpse instanceof Den && !glimpse.shows) && !waiting) this.inViewFor += dt;
    // Only what's made out plainly has a sound with it: what's half seen is left to be doubted.
    if (looking && this.seenPlain && this.joltFor !== glimpse && !waiting) {
      this.joltFor = glimpse;
      if (glimpse instanceof Hang && glimpse.way === "drop") {
        // Falling into the doorway in front of them always has its sound, the loudest there is, as it's made out: the frame
        // says so within a frame or two of it coming down, so it still frightens as it falls, not once it's written.
        this.world.audio.jolt(0.9);
        this.world.heart.frighten(0.7);
      } else {
        // Swinging in a doorway is looked at for longer than anything, so it nearly always has it.
        const chance = glimpse instanceof Hang ? 0.8 : (JOLTS[glimpse.kind] ?? 0);
        const { x, z } = this.world.player.position;
        if (Math.random() < chance) this.world.audio.jolt(0.85 - 0.35 * Math.min(1, Math.hypot(head.x - x, head.z - z) / 12));
      }
    }
    if (glimpse.update(dt, looking)) return;
    this.glimpse = null;
    this.seenThere = head.clone();
    if (glimpse.isMistaken) return glimpse instanceof FarEnd ? this.noteNerves(glimpse) : undefined;
    if (glimpse.kind === "audience") return;
    // Its own business is there to be watched, and isn't stared down.
    if (!(glimpse instanceof Vigil) && !(glimpse instanceof Caught) && !(glimpse instanceof Routine)) this.reactedTo(glimpse);
    if (glimpse instanceof Crossing || glimpse instanceof Routine) this.position.set(glimpse.end.x, 0, glimpse.end.z);
    if (glimpse instanceof Routine && glimpse.turned) this.hasTurned = true;
    const { player } = this.world;
    if (glimpse instanceof Vigil && glimpse.wasDisturbed && player.hiding) this.tryTo("search");
    const ranPast = this.ranPast && RAN_PAST.has(glimpse.kind);
    if (glimpse.seenFor < (ranPast ? SURE_RUNNING : SURE_GLIMPSE)) return;
    // Outside there's nothing written. They're on their own with it.
    if (!this.world.isIndoors(this.world.player.position)) return this.world.heart.frighten(OUTSIDE_FRIGHT);
    const { name } = glimpse.room;
    if (this.seenSmall && !ranPast) return this.noteSmall(glimpse);
    // Never made out plainly: something, perhaps, and nothing of what it was.
    if (!this.seenPlain && !ranPast && !(glimpse instanceof Caught)) {
      const text = vary("note half seen", [
        `I thought there was something in ${the(name)}. I couldn't make it out`,
        `Something in ${the(name)}, maybe. It was too dark to say`,
        `There might have been somebody in ${the(name)}. Or a shape in the dark`,
        `${The(name)}. Something there, or nothing. I couldn't tell`,
      ]);
      return this.noteSight(text, "glimpse", 1.5, 0.3, undefined, false, this.room.name, HALF_SEEN_HOLDS);
    }
    if (ranPast) {
      // Going past at a run, nobody's sure what they saw, and doesn't go back to look.
      const text = vary("note ran past", [
        `Something was in ${the(name)}. I didn't stop`,
        `Ran past ${the(name)}. Somebody was in there`,
        `There was someone in ${the(name)}, I think. I was running`,
        `Saw somebody in ${the(name)} as I went by. I didn't look back`,
      ]);
      return this.noteSight(text, "glimpse", 2, 0.45);
    }
    if (glimpse instanceof Vigil) {
      const { place } = this.world.past;
      if (glimpse.wasFollowed) {
        const isHere = place === this.world.player.room;
        const text = glimpse.wasDisturbed ? vary("note vigil disturbed", [`It stood in ${the(place.name)} with its head down. Then it looked around`, `It went to ${the(place.name)} by itself, and stood there, until it heard me`]) : isHere ? vary("note vigil here", [`It came into ${the(place.name)} and stood there, by itself. It didn't know I was watching`, `It thought it was alone in ${the(place.name)}. It hung its head`]) : vary("note vigil", [`It went to ${the(place.name)} by itself, and stood there. It didn't know I was watching`, `Watched it go into ${the(place.name)}. It hung its head`, `It thought it was alone. It went and stood in ${the(place.name)}`]);
        this.noteSight(text, "alone", 3, 0.3);
      } else {
        const text = vary("note vigil past", glimpse.wasDisturbed ? ["It went right by me, and stopped, and looked around", "It walked past with its head down. Then it heard me"] : ["It went right by me. It thought it was alone", "It walked past, with its head down. It didn't know I was there", "Watched it go by. It wasn't looking for anyone"]);
        this.noteSight(text, "figure", 3, 0.3, undefined, true);
      }
    } else if (glimpse instanceof Caught) {
      const text = glimpse.wasWaiting ? vary("note waiting", [
        "It was in there already",
        "Went to hide. It was hiding there",
        "It was waiting where I hide",
        "I went to hide, and it looked back at me",
      ]) : vary("note caught", [
        "It found me. It was right there, with its arms out",
        `It found me in ${the(name)}. I could have touched it`,
        "It was looking for me. It's stopped looking",
        ...(player.flashlightOn || glimpse.room.lit ? ["The light came back, and it was in front of me"] : []),
      ]);
      // It frightened them as they saw it.
      this.noteSight(text, "figure", Infinity, 0);
      this.pressure += 0.5;
    } else if (glimpse instanceof Hang) {
      const text = glimpse.way === "drop"
        ? vary("note hang drop", [`Something fell into ${the(name)} doorway, head first, and stopped`, "It came down out of the top of the door, right in front of me. It hung there", `Somebody dropped into ${the(name)} doorway upside down. Their arms hung lower`])
        : vary("note hang", [`Something was hanging in ${the(name)} doorway, the wrong way up. Swinging`, `Somebody hung by their legs in ${the(name)} doorway. Their hands nearly reached the floor`, `There were arms hanging down in ${the(name)} doorway, and a head between them`]);
      this.noteSight(text, "glimpse", 3, glimpse.way === "drop" ? 0.2 : 0.6);
    } else if (glimpse instanceof Emerge) {
      const { kind, way } = glimpse.plan;
      const upsideDown = ["A head at the window. It was the wrong way up", `Something hung down outside ${the(name)} window, and looked in`, "Saw something at the top of the window. Upside down"];
      const atWindow = [`Something looked in at ${the(name)} window`, `There was something at the edge of ${the(name)} window`, `A head, at the side of ${the(name)} window. Then it wasn't`];
      const behind = [`Something was behind the furniture in ${the(name)}`, `Something put its head out in ${the(name)}, and took it back`, `There was something crouched in ${the(name)}`];
      const atDoorway = way === "above"
        ? [`Something hung down from the top of ${the(name)} doorway. Upside down`, `A head at the top of ${the(name)} door. The wrong way up`, "Something was looking down from over the door. Then it wasn't"]
        : [`Something looked round ${the(name)} doorway, right up at the top`, `There was a head at the top of ${the(name)} door frame. Too high up`, "A face round the door frame, up by the top. Higher than anybody"];
      const what = kind === "lintel" ? (way === "above" ? "lintel above" : "lintel") : way === "above" ? "upside down" : kind;
      this.noteSight(vary(`note ${what}`, kind === "lintel" ? atDoorway : way === "above" ? upsideDown : kind === "pane" ? atWindow : behind), "glimpse", 2, 0.4);
    } else if (glimpse instanceof Guise) {
      const options = {
        coat: isStation ? ["One of the overalls in the workshop had a head", "There was somebody hanging with the overalls", "One of the overalls looked at me"] : [isMotel ? "One of the coats in there had a head" : "One of the coats in the hallway had a head", "There was somebody hanging with the coats", "One of the coats looked at me"],
        gown: ["Someone was in the nightgown. They weren't touching the floor", "There was somebody hanging from the line", "The nightgown had a head"],
        covered: ["Someone stood where the sheet was", "There was no sheet. Somebody was standing there", "What was under the sheet wasn't under it"],
        form: ["One of the dressmaker's forms had a head", "There was one too many of those forms", "The dress had somebody in it"],
        chair: ["Somebody was sitting in the covered chair", "There was someone in the armchair. No sheet", "The chair had somebody in it"],
      };
      const { kind } = glimpse.thing.likeness;
      this.noteSight(vary(`note guise ${kind}`, options[kind]), "glimpse", 2.5, 0.7);
    } else if (glimpse instanceof Waiting) {
      const { way, dark } = glimpse.plan;
      const options = {
        here: dark
          ? [`Somebody was standing in the corner of ${the(name)}, in the dark. In here with me`, `I turned round. There was somebody against the wall in ${the(name)}`, `Eyes, in the corner of ${the(name)}. The room I was in`]
          : [`Somebody was standing in the corner of ${the(name)}. In the room with me`, `I turned round and somebody was in ${the(name)} with me. Then they weren't`, `There was someone behind me in ${the(name)}, by the wall`],
        door: dark
          ? [`Opened ${the(name)} door. Somebody was standing in there in the dark`, `It was in ${the(name)} before I opened the door. In the corner`, `Somebody was waiting in ${the(name)}, behind the door`]
          : [`Opened ${the(name)} door and somebody was standing in the corner`, `${The(name)} light was on. Somebody was in there, by the wall`, `Somebody was in ${the(name)} with the door shut. Just standing`],
        entry: [`Somebody was standing in the dark in ${the(name)}, in the corner`, `Went into ${the(name)}. There was somebody against the wall`, `It was in ${the(name)} already, in the dark. Waiting`],
        ahead: [`Somebody was standing in the dark in ${the(name)}`, `There was somebody in the corner of ${the(name)}, in the dark`, `It was in ${the(name)} before I got there`],
      };
      this.noteSight(vary(`note waits ${way}${dark ? "" : " lit"}`, options[way]), "figure", 3, 0.8);
    } else if (glimpse instanceof Uniform) {
      const { sign } = glimpse.plan;
      const text = glimpse.vanished
        ? vary("note uniform vanished", [`${sign} was in ${the(name)} doorway. I put my light on them and there was nobody there`, `Somebody in a cap in ${the(name)} doorway. I thought it was ${sign}. Then there was nobody`])
        : glimpse.steppedBack
          ? vary("note uniform stepped back", [`${sign} was standing in ${the(name)} doorway, no light on. Didn't say anything. Just stepped back out of sight`, `Somebody in uniform in ${the(name)} doorway with their light off. They didn't answer. They walked off`])
          : vary("note uniform", [`Somebody in uniform was standing in ${the(name)} doorway in the dark. I thought it was ${sign}`, `${sign} was in ${the(name)} doorway with no light, looking at me`]);
      this.noteSight(text, "glimpse", 3, glimpse.vanished ? 0.6 : 0.35);
    } else if (glimpse instanceof Outside) {
      const unit = glimpse.at.unit.name;
      const text = vary("note outside", [`Looked out through the peephole in ${unit}. Somebody was standing right outside the door`, `There was somebody in the corridor, up against the door of ${unit}. Then its face was all I could see`, `Put my eye to the peephole in ${unit}. It was already looking in`]);
      this.noteSight(text, "figure", Infinity, 0.6);
      this.pressure += 0.4;
    } else if (glimpse instanceof Beyond) {
      const text = vary("note beyond", [`Nothing under the bed in ${the(name)}. I stood up and somebody was on the other side of it`, `Got up from looking under the bed. Somebody was standing right up against the far side`, `Looked under the bed. Nobody. Stood up. Somebody, across it from me. Then nobody`]);
      this.noteSight(text, "figure", Infinity, 0.5);
      this.pressure += 0.3;
    } else if (glimpse instanceof Rim) {
      const text = vary("note rim", ["I was down in the pit under the car. Somebody was standing beside it. I saw their boots", "From down in the pit you see the floor under the car. There were feet at the edge. Then there weren't", "Somebody stood at the edge of the pit while I was in it. Right by my head"]);
      this.noteSight(text, "figure", Infinity, 0.5);
      this.pressure += 0.3;
    } else if (glimpse.kind === "loom") {
      const text = vary("note loom", [
        `Someone was standing in ${the(name)}, in the dark`,
        `There was somebody in ${the(name)} with the lights off. Then there wasn't`,
        `Eyes, in the dark, in ${the(name)}`,
        `It was standing in the dark in ${the(name)}. Looking at me`,
      ]);
      this.noteSight(text, "figure", 3, 0.8);
    } else if (glimpse instanceof Afar && glimpse.turned && glimpse.down) {
      const text = vary("note afar lifted", [
        `Someone was standing in ${the(name)} with their head down. Then they lifted it`,
        `Somebody in ${the(name)}, head hung. It came up, and they were looking at me`,
        `There was someone facing me in ${the(name)}, head down. They looked up`,
      ]);
      this.noteSight(text, "figure", 3, 0.75);
    } else if (glimpse instanceof Afar && glimpse.unaware && glimpse.down) {
      const text = vary("note afar hung", [
        `Someone was standing in ${the(name)} with their head down`,
        `Somebody in ${the(name)}, facing me, head down. Like they were asleep on their feet`,
        `Thought I saw someone in ${the(name)}, standing with their head hung`,
      ]);
      this.noteSight(text, "figure", 3, 0.5);
    } else if (glimpse instanceof Afar && glimpse.turned) {
      const text = vary("note afar turned", [
        `Somebody in ${the(name)}. Their head came round to me, and then they weren't there`,
        `There was someone in ${the(name)}, turned away. Then they looked at me`,
        `Someone was standing in ${the(name)}. They turned their head. Just their head`,
      ]);
      this.noteSight(text, "figure", 3, 0.7);
    } else if (glimpse instanceof Afar && glimpse.unaware) {
      const text = vary("note afar unaware", [
        `Somebody was standing in ${the(name)} with their back to me`,
        `Someone in ${the(name)}, just standing there. Not looking at anything`,
        `There was somebody in ${the(name)}. They didn't know I was there`,
      ]);
      this.noteSight(text, "figure", 3, 0.45);
    } else if (glimpse.kind === "afar") {
      const text = vary("note afar", [
        `Someone was standing in ${the(name)}, a long way off. Then there wasn't anyone`,
        `There was somebody in ${the(name)}. Just standing there`,
        `Thought I saw someone in ${the(name)}, out of the corner of my eye`,
        `Somebody was watching me from ${the(name)}. Then they weren't there`,
      ]);
      this.noteSight(text, "figure", 3, 0.5);
    } else if (glimpse instanceof Den) {
      glimpse.note();
    } else if (glimpse instanceof Gap) {
      const door = glimpse.door.spec.name;
      const text = glimpse.plan.isClose
        ? vary("note gap close", [
            `In the gap of ${the(door)}, close. Somebody's shoulder`,
            `Something was right behind ${the(door)}, looking through the gap`,
            `Somebody was standing behind ${the(door)}. Right behind it`,
          ])
        : vary("note gap", [
            `Something behind ${the(door)}? Couldn't tell`,
            `${The(door)} was open a crack. I think somebody was standing in there`,
            `Kept looking at the gap in ${the(door)}. It was darker in one place`,
            `There was something in the gap of ${the(door)}. Or there wasn't`,
          ]);
      this.noteSight(text, glimpse.plan.isClose ? "figure" : "glimpse", 2, glimpse.plan.isClose ? 0.6 : 0.25);
    } else if (glimpse instanceof InTheirPlace) {
      const text =
        glimpse.plan.heading === null
          ? vary("note usurp door", [`Somebody was standing in ${the(name)} doorway when I came back`, `I came back, and someone was in the doorway. Waiting`, `There was someone in ${the(name)} doorway. Right where I'd come through`])
          : vary("note usurp spot", ["Somebody was standing where I'd been standing", "Someone was in my spot. Facing the way I'd faced", `I came back to ${the(name)}, and somebody was standing where I'd been`]);
      this.noteSight(text, "figure", 3, 0.85);
    } else if (glimpse.kind === "end") {
      this.noteSight(noteEnd(name), "figure", 3, 0.8);
    } else if (glimpse instanceof Behind) {
      const text = vary("note behind", [
        `Pulled ${the(name)} curtain. Someone was standing right there`,
        "There was somebody behind the curtain. On the other side of the window",
        `Someone was outside ${the(name)} window, up against it. Waiting for me to look`,
        "It was standing behind the curtain. It was looking at me already",
      ]);
      // It frightened them as they saw it.
      this.noteSight(text, "figure", 3, 0);
      this.pressure += 0.5;
    } else if (glimpse instanceof Pass) {
      const text = vary("note pass", [
        `Someone walked past ${the(name)} window. Right outside`,
        `Somebody walked by ${the(name)} window as I got to it`,
        "Something went past the open window, close enough to touch",
        `Somebody crossed outside ${the(name)} window. No footsteps`,
      ]);
      this.noteSight(text, "figure", 3, 0.7, undefined, true);
    } else if (glimpse instanceof Routine) {
      const { window } = glimpse.plan.place;
      const where = window ? `the window in ${the(name)}` : `the wall in ${the(name)}`;
      this.routinesSeen++;
      const text = glimpse.turned
        ? vary("note routine turned", [
            `It was at ${where} again. This time it turned around`,
            "It knows I'm here. It turned and looked at me",
            `Same as before, in ${the(name)}. Except it stopped, and its head came round`,
            "It looked over its shoulder at me. Then the rest of it turned",
          ])
        : this.routinesSeen > 1
          ? vary("note routine again", [`It was at ${where} again. Same as before`, `It did the same thing in ${the(name)}. Walked to ${where} and stood there`, "Same place, same as last time. Its back to me"])
          : window
            ? vary("note routine window", [`Someone walked across ${the(name)} and stood at the window, looking out`, `Somebody was standing at ${the(name)} window. Their back to me`, `Someone in ${the(name)}, looking out of the window. They didn't know I was there`])
            : vary("note routine wall", [`Someone walked across ${the(name)} and stood facing the wall`, `Somebody was standing in ${the(name)} with their face to the wall`, `Someone in ${the(name)}, facing the wall. They didn't know I was there`]);
      this.noteSight(text, "figure", 3, glimpse.turned ? 0.9 : 0.4, undefined, !glimpse.turned);
    } else if (glimpse.kind === "flashed") {
      this.noteSight(vary("note flashed", ["The camera went off, and somebody was standing next to it", `The flash lit up ${the(name)}. There was somebody in it`, "Something took a picture. I saw what, for as long as the flash lasted"]), "figure", 3, 0.8);
    } else if (glimpse instanceof Peek && glimpse.hasReturned) {
      const text = vary("note peek again", [
        "It pulled back when I looked. Then it looked again",
        `Something looked out of ${the(name)}, and when I looked away it was back`,
        "It came back to look at me",
      ]);
      this.noteSight(text, "glimpse", 2.5, 0.55);
    } else if (glimpse.kind === "peek") {
      const text = vary("note peek", [
        "Something was watching me around the corner",
        `Someone leaned out of ${the(name)}. Then they didn't`,
        `Eyes, at the edge of ${the(name)}`,
        "It pulled back when I looked",
      ]);
      this.noteSight(text, "glimpse", 2, 0.4);
    } else if (glimpse.kind === "dash") {
      const text = vary("note dash", [
        `Something went across ${the(name)}. Fast`,
        "Something ran past the doorway. I only saw it go",
        `Out of the corner of my eye, something crossed ${the(name)}. Low, and quick`,
        "Thought something ran past. There was nothing there when I looked",
      ]);
      this.noteSight(text, "glimpse", 1.5, 0.4, undefined, true);
    } else {
      const text = vary("note cross", [
        `Someone walked through ${the(name)}`,
        `Something crossed ${the(name)}`,
        `Saw someone walk past, in ${the(name)}. Didn't make a sound`,
      ]);
      this.noteSight(text, "figure", 3, 0.6, undefined, true);
    }
  }

  private lightFigure() {
    const { camera, player } = this.world;
    const at = this.figure.head;
    // A lamp lights it as it does the room: fully under it, and less the further into a corner it stands.
    const room = this.world.isIndoors(at) ? this.world.roomAt(at) : null;
    const lamp = room ? room.shining * 0.7 * Math.min(1, lampReaching(Vector3.Distance(at, room.light.position)) * room.sends(at.subtract(room.light.position))) : Math.min(1, 0.35 + this.world.weather.flash);
    // Far down the beam it's only partly lit, a shape more than somebody.
    const beam = player.isLighting(at) ? Math.min(1, player.flicker.level) * player.beamReaching(at) : 0;
    this.figure.lit = Math.max(beam, lamp, Math.min(1, 2 * camera.light));
  }

  private updateShade(dt: number) {
    const { shade } = this;
    if (!shade.isShowing) {
      this.shadeNoted = false;
      return;
    }
    if (isLookedAt(this.world, shade.center)) shade.seenFor += dt;
    // Gone past, there's less of it to look at.
    if (!this.shadeNoted && !this.isMistaken && shade.seenFor > (shade.form === "darts" ? SURE_SHADE / 2 : SURE_SHADE)) {
      this.shadeNoted = true;
      const where = the(shade.room!.name);
      const text =
        shade.lightBy === "beam"
          ? vary("note shadow beam", [
              "A shadow on the wall in my light, like someone stood in front of it. Nobody did",
              "My light had a shadow in it. Somebody's. There was nothing between me and the wall",
              `Something stood in my flashlight in ${where}. I only saw its shadow`,
            ])
          : shade.form === "darts"
          ? vary("note shadow past", [
              `Something's shadow went across ${where}. Fast. Nothing went with it`,
              "A shadow crossed the floor and was gone. Nothing there to throw it",
              "The light dipped, like something went past the lamp. Nothing did",
            ])
          : !shade.isStill
            ? vary("note shadow", [
                "Saw a shadow with nothing to cast it",
                "A shadow went across the floor and up the wall. Not mine",
                `Something's shadow, in ${where}`,
                "There was a shadow under the lamp. It walked",
              ])
            : shade.isInCorner
              ? vary("note shadow still", [
                  `There was a shadow in the corner of ${where}. Like someone standing there`,
                  "A shadow in the corner, the shape of somebody. I looked, and it wasn't",
                  `Something's shadow, standing in the corner of ${where}`,
                  "I think there was a shadow in the corner. I think",
                ])
              : vary("note shadow stood", [
                  `A shadow on the floor of ${where}, as if someone stood under the lamp. Nobody did`,
                  "Something's shadow, quite still. I looked for what threw it. Nothing",
                  `There was a shadow lying across ${where}. Then there wasn't`,
                ]);
      this.seenThere = shade.center.clone();
      // In their own light it's nearer, and meant.
      this.noteSight(text, "shadow", shade.lightBy === "beam" ? 2 : 1.5, shade.lightBy === "beam" ? 0.5 : 0.3, () => !shade.isShowing);
    }
    shade.update(dt);
    // Their nerves' own isn't it, and it stays where it was.
    if (shade.isShowing && !this.isMistaken) this.position.set(shade.at.x, 0, shade.at.z);
  }

  /** Their nerves, not the house: frightened people see more, and the calm see nothing. It has nothing to do with the ghost. */
  private mistake() {
    const { clock, heart, reading } = this.world;
    const now = clock.time;
    // Not over what it's doing itself, which a glimpse would stop until it ended.
    if (now < this.nextMistake || this.shade.isShowing || this.cast.isShowing || this.trail.isShowing || this.glimpse || this.search || this.hand || this.lure || this.goingOut || reading.isOn || reading.isDone || this.rhythm.isHushed) return;
    this.nextMistake = now + 1;
    const shaken = (heart.nerves - MISTAKES_FROM) / (1 - MISTAKES_FROM);
    if (shaken <= 0) return;
    const apart = MISTAKES_APART * (1 - APART_SHAKEN * shaken);
    if (isFailing(this.world) && Math.random() < END_MISTAKE * shaken * this.world.visibility) {
      const end = planFarEnd(this.world, null, { haunt: this.seenAt, darkOnly: true });
      if (end) {
        this.nextMistake = now + apart;
        // Not its own: it isn't moved, and only stops what it was at while this lasts.
        this.glimpse = new FarEnd(this.world, this.figure, end, true);
        // And where they saw nobody, it may stand next time the light goes.
        if (Math.random() < COMES_WHERE_IMAGINED[this.world.hold.stage]) this.seenAt = end.at.clone();
        // Nor is it heard walking meanwhile: the frames of this skip `move`, which would clear its last step.
        this.isStepping = false;
        this.figure.redEyes = false;
        this.lightFigure();
        return;
      }
    }
    if (Math.random() > MISTAKE_CHANCE * shaken * this.world.visibility) return;
    const thing = Math.random() < SEEMING ? this.world.guises.seeming() : null;
    if (thing) {
      this.nextMistake = now + apart;
      this.glimpse = new Seeming(this.world, this.figure, thing);
      this.isStepping = false;
      this.lightFigure();
      this.imagined(thing.room, "guise");
      return;
    }
    if (!this.canShadow) return;
    const plan = (Math.random() < BY_THE_COATS ? this.besideCoats() : null) ?? this.shade.planStill();
    if (!plan) return;
    this.isMistaken = true;
    this.nextMistake = now + apart;
    this.shade.show(plan);
    this.imagined(plan.room, "corner");
  }

  /** What they made of nothing, it may come and make something of: drawn to that room, and to doing that there. */
  private imagined(room: Room, action: ActionName) {
    if (Math.random() < COMES_WHERE_IMAGINED[this.world.hold.stage]) this.tempt(room, action);
  }

  /** Their nerves, by ear: a step behind them just after they stop, or the house settling near them. Not written down. */
  private mishear() {
    const { clock, heart, audio, player, reading } = this.world;
    const now = clock.time;
    if (now < this.nextMishear || this.glimpse || this.shade.isShowing || this.search || this.hand || this.lure || this.goingOut || reading.isOn || reading.isDone || this.rhythm.isHushed || player.hiding) return;
    const shaken = (heart.nerves - MISTAKES_FROM) / (1 - MISTAKES_FROM);
    if (shaken <= 0) return;
    const apart = MISTAKES_APART * (1 - APART_SHAKEN * shaken);
    if (now - heart.stoppedAt < 0.3 && this.misheardStop !== heart.stoppedAt) {
      this.misheardStop = heart.stoppedAt;
      const behind = player.camera.getDirection(Vector3.Forward()).multiplyByFloats(-1, 0, -1).normalize().scaleInPlace(between(MISHEARD_BEHIND));
      const at = player.position.add(behind).multiplyByFloats(1, 0, 1);
      // In their own room, not in a wall or past it.
      if (Math.random() > ECHO_MISHEARD * shaken || !player.room.contains(at) || !player.room.isClear(at, 0.3)) return;
      // Only they hear it: no tape takes it down.
      clock.after(between([0.2, 0.45]), () => audio.unrecorded(() => audio.ghostStep(at)));
      this.nextMishear = now + apart;
      return;
    }
    if (now < this.nextSettleCheck) return;
    this.nextSettleCheck = now + 1;
    if (Math.random() > SETTLING_MISHEARD * shaken) return;
    const near = this.world.rooms.filter((r) => r === player.room || this.world.house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(player.room)));
    const room = near[Math.floor(Math.random() * near.length)];
    const at = room.randomPoint();
    at.y = 1.2 + Math.random();
    audio.unrecorded(() => (Math.random() < 0.7 ? audio.timber(at) : audio.knock(at)));
    this.nextMishear = now + apart;
  }

  /**
   * The coats in the hall throw a shadow of their own on the wall behind them. Shaken, they see it have a head, beside the
   * coats and half over theirs, as people do with a coat on a door at night.
   */
  private besideCoats() {
    const coats = this.world.hides.find((h) => h.kind === "coats");
    const { player } = this.world;
    if (!coats || player.room !== coats.room) return null;
    const { room, eye } = coats;
    const isLowX = eye.x < (room.minX + room.maxX) / 2;
    const side = Math.random() < 0.5 ? 1 : -1;
    const at = new Vector3(isLowX ? room.minX : room.maxX, 0, eye.z + side * COATS_ASIDE);
    return this.shade.planAt(room, at, new Vector3(isLowX ? 1 : -1, 0, 0));
  }

  /** Somebody at the end of the passage, written down as if they were there. Nothing else comes of it. */
  private noteNerves(glimpse: FarEnd) {
    if (glimpse.seenFor < SURE_GLIMPSE || !this.world.isIndoors(this.world.player.position)) return;
    this.world.notebook.addOnceOver({ text: noteEnd(glimpse.room.name), kind: "figure", room: glimpse.room.name, weight: Infinity, nerves: true }, { after: 0.6 });
    this.world.heart.frighten(NERVES_FRIGHT);
  }

  /**
   * What comes of how they took it: stared down, it keeps off and resents it, and ignored, it comes bolder. Seen standing far
   * off or down a passage, it goes back there, and nearer down a passage they walked toward it in.
   */
  private reactedTo(glimpse: Glimpse) {
    const { habits } = this.world;
    if (glimpse.seenFor > STARED_DOWN) {
      // The one who did it takes being stared at as a dare, and comes bolder for it.
      const dared = this.haunting.name === "spiteful";
      habits.emboldened = dared ? Math.min(1, habits.emboldened + BOLDER) : Math.max(-1, habits.emboldened - KEEPS_OFF);
      this.agitation = Math.min(1, this.agitation + RESENTS * (dared ? 1.5 : 1));
    } else if (!(glimpse instanceof Den && glimpse.wasSeen) && this.inViewFor > IGNORED_FOR && glimpse.seenFor < SURE_GLIMPSE) habits.emboldened = Math.min(1, habits.emboldened + BOLDER);
    if (glimpse.seenFor < SURE_GLIMPSE) return;
    // Where it was seen, it may still be, just out of sight, for whoever goes to look.
    if ((glimpse instanceof FarEnd || glimpse instanceof Afar) && Math.random() < STILL_NEAR) {
      const at = glimpse instanceof FarEnd ? glimpse.plan.at : glimpse.at;
      this.stoodAt = { at: at.clone(), room: this.world.roomAt(at), until: this.world.clock.time + STILL_NEAR_FOR };
      this.dwell = Math.max(this.dwell, STILL_NEAR_FOR);
    }
    if (glimpse instanceof FarEnd) {
      this.seenAt = glimpse.plan.at.clone();
      if (glimpse.approached) this.walkedAt++;
    } else if (glimpse instanceof Afar) this.seenAt = glimpse.at.clone();
  }

  /** They've come to where it was just seen: one step, from further on, out of sight (`near`). Only the once. */
  private updateStoodAt() {
    const was = this.stoodAt;
    if (!was) return;
    const { player, clock, reading } = this.world;
    // It really is still there, or it isn't heard.
    const hasMoved = Math.hypot(this.position.x - was.at.x, this.position.z - was.at.z) > STILL_THERE;
    if (clock.time > was.until || reading.isOn || reading.isDone || hasMoved) return void (this.stoodAt = null);
    if (Math.hypot(player.position.x - was.at.x, player.position.z - was.at.z) > COME_TO_LOOK) return;
    this.stoodAt = null;
    const away = was.at.subtract(player.position);
    away.y = 0;
    const step = was.at.add(away.normalize().scale(STEPS_ON));
    const { room } = was;
    step.x = Math.max(room.minX + 0.3, Math.min(room.maxX - 0.3, step.x));
    step.z = Math.max(room.minZ + 0.3, Math.min(room.maxZ - 0.3, step.z));
    if (player.canSee(step.add(new Vector3(0, 1.4, 0)))) return;
    this.nearStep = step;
    this.tryTo("near");
    this.nearStep = null;
  }

  /**
   * Somebody small was seen (`Figure.small`): written as what it looked like, a child, and never as the ghost. In a house with a
   * child hiding it's the same words, so a note of one is no help with whether anybody's alive in there.
   */
  private noteSmall(glimpse: Glimpse) {
    const { name } = glimpse.room;
    const isWindow = glimpse instanceof Behind || glimpse.kind === "pass";
    if (glimpse instanceof Peek)
      return this.noteSight(vary("note small peek", [`A face came round ${the(name)} doorway. Low down, about where a kid's would be`, `Something small looked round the door frame in ${the(name)}, and pulled back`, `There was a kid's head round the edge of ${the(name)} doorway. Its eyes were white in the light`]), "glimpse", 3, 0.75);
    if (isWindow)
      return this.noteSight(vary("note small window", [`A small face at ${the(name)} window, just over the sill. Outside`, `There was a child at ${the(name)} window, looking in. Its chin on the sill`, `Something the size of a kid was outside ${the(name)} window. Pale eyes`]), "figure", 3, 0.85);
    if (glimpse instanceof Crossing)
      return this.noteSight(vary(`note small ${glimpse.kind}`, glimpse.kind === "dash" ? [`Something small ran across ${the(name)}. Bare feet`, `A kid ran past in ${the(name)}. Quick`, `Somebody small went across ${the(name)}, running`] : [`A child walked across ${the(name)}. Didn't look at me`, `Somebody small went across ${the(name)}. Took its time`, `Something the size of a kid crossed ${the(name)}, and was gone`]), "figure", 3, 0.7, undefined, true);
    return this.noteSight(vary("note small standing", [`There was a child standing in ${the(name)}. Just standing`, `Somebody small in ${the(name)}, facing me. Its eyes caught the light`, `Something the size of a kid was in ${the(name)}. It didn't move`, `A kid, in ${the(name)}, by the wall. Then nobody`]), "figure", 3, 0.8);
  }

  noteSight(text: string, kind: "glimpse" | "figure" | "shadow" | "lure" | "shut in" | "search" | "alone", weight: number, fright: number, done?: () => boolean, moving = false, room = this.room.name, holds = 1) {
    // Seeing somebody is always written.
    const event = { text, kind, room, weight: kind === "figure" ? Infinity : weight, moving };
    // What was seen is written a while after, not as it goes: words on screen at once explained it as it happened.
    this.world.notebook.addOnceOver(event, { done, after: kind === "glimpse" || kind === "figure" ? 2.5 : 0.6 });
    this.world.heart.frighten(fright);
    if (kind !== "lure") this.world.hold.add("noticed", holds);
    if (kind !== "search") this.rhythm.noticedOne(kind);
    // Where it was seen, which a glimpse or a shadow may have put a way off from where it is.
    if (kind === "glimpse" || kind === "figure" || kind === "shadow") this.see(this.seenThere ?? this.position);
    this.seenThere = null;
    this.pressure += fright / 2;
  }

  /** Shows itself where it is, or just outside a window. */
  manifest(outsideOf: HouseWindow | null = null) {
    this.manifested = true;
    this.watching = outsideOf;
    this.seenFor = 0;
    this.glimpsedFor = 0;
    this.manifestAge = 0;
    this.shownFor = 0;
    this.stirs = 0;
    this.hasStirred = false;
    this.path = [];
    this.isStepping = false;
    this.backTurned = !outsideOf && Math.random() < BACK_TURNED_CHANCE;
    const at = this.figure.root.position;
    at.copyFrom(this.position);
    // Outside its feet can't be seen, so its head is put at the height of the player's.
    // Half of what it's grown is let down, so its head stays in the window.
    if (outsideOf) at.set(outsideOf.outside.x, AT_WINDOW - (HEAD_HEIGHT * (AT_WINDOW_STATURE - 1)) / 2, outsideOf.outside.z);
    this.facePlayer();
    this.figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED);
    if (outsideOf) {
      this.figure.stature = AT_WINDOW_STATURE;
      this.figure.girth = AT_WINDOW_GIRTH;
    } else this.figure.stature = 0.96 + Math.random() * 0.15;
    this.figure.show({ murk: !outsideOf, tail: outsideOf ? ALL : FROM_GROUND });
    this.figure.redEyes = this.seesRed();
    this.lightFigure();
  }

  private updateMood(dt: number) {
    const { aggression } = this.haunting;
    let change = -0.006;
    if (this.world.player.room === this.favorite) change = 0.008 + 0.01 * aggression;
    else if (this.playerInRoom) change = 0.006 * aggression;
    if (this.world.player.enteredAt !== null) {
      const denied = this.want.denied(this);
      change += WANTS_BADLY * denied;
      this.longing += (denied - this.longing) * (1 - Math.exp(-dt / SINKS_IN));
      if (!this.settled) this.wanting.update(dt, denied);
      // Grieving, what reminds it sets it off: its own thing in somebody's hand, somebody where it happened.
      const { mood } = this.world.keepsakes;
      const isGrieving = this.haunting.name === "grieving";
      change += isGrieving && mood > 0 ? REMINDED * mood : mood;
      if (isGrieving && this.world.player.room === this.world.past.place) change += REMINDED_THERE;
      // Being in its rooms, or carrying its thing, pushes it.
      if (itsRooms(this).includes(this.world.player.room) || mood > 0) this.rhythm.provoke(PROVOKED_IN_ITS_ROOMS * dt);
      if (!this.settled) change += DEFIED_ANGERS * Math.max(0, this.purpose.defied) * (0.5 + this.purpose.insistence);
    }
    // The more hold it has, the less it settles, unless it's given what it wants.
    const floor = (NEVER_BELOW[this.world.hold.stage] + Math.min(LENGTH_ADDS, (this.world.clock.time - (this.resumedFrom ?? this.started)) / 3000)) * (1 + this.longing);
    this.agitation = Math.min(1, Math.max(floor, this.agitation + change * dt));

    this.pressure = Math.max(0, this.pressure - PRESSURE_DECAY * dt);
    if (this.pressure >= 1) this.quiet = true;
    else if (this.pressure < QUIET_BELOW) this.quiet = false;
  }

  /** What it knows of hearts, it knows from the player's pounding near it. */
  private learnHeart(dt: number) {
    const { heart, testimony } = this.world;
    const near = 1 - this.playerDistance / HEARS_HEART;
    if (this.settled || near <= 0 || !heart.isScared) return;
    const before = testimony.heartKnown;
    testimony.heartKnown = Math.min(1, before + (near * heart.intensity * dt) / HEART_LEARNED_IN);
    this.world.hold.add("heart", testimony.heartKnown - before);
    this.world.taken.heartLearned(testimony.heartKnown - before);
  }

  private hear(at: Vector3, loudness: number, by?: Player) {
    const distance = Vector3.Distance(at, this.position);
    const heard = loudness / (1 + distance / 5);
    if (heard < 0.1 || this.isAtRest || this.hand) return;
    // Shared out among the officers in the house: two making noise are a house as noisy as one, not twice as worked up.
    const share = 1 / this.world.company;
    this.agitation = Math.min(1, this.agitation + share * heard * (0.04 + 0.08 * this.haunting.aggression));
    // Noise brings it on: sooner at first, and closer together after.
    this.rhythm.provoke(share * heard * PROVOKED_BY_NOISE);
    this.threads.heard();
    if (this.search) return this.search.hear(at, heard, by);
    if (this.glimpse instanceof Vigil && heard > NOT_ALONE) return this.glimpse.disturb();
    // Lying in wait where they hide, it keeps still for them, whatever it hears.
    // Nor at a door it opened, about to follow it up (`intent`): it'd walk off and be put back at the door.
    if (this.isShowing || this.lure || this.goingOut || this.waiting || this.intent || Math.random() > heard * 1.5) return;
    // In the silence before it looks for them it keeps its distance: in their room it couldn't start.
    if (this.rhythm.isHushed) return;
    const room = this.world.roomAt(at);
    if (this.haunting.approach >= 1) this.walkTo(room);
    else if (room === this.room) this.walkTo(this.pickDestination());
  }

  private move(dt: number) {
    this.isStepping = false;
    // A grieving ghost won't stay in the beam.
    const isBusy = this.goingOut || this.lure || this.search || this.hand || this.waiting;
    if (!isBusy && !this.isMoving && this.haunting.approach < 1 && this.playerDistance < 5 && this.world.player.isLighting(this.head)) {
      this.walkTo(this.pickDestination());
    }

    if (!this.isMoving) {
      this.dwell -= dt;
      if (this.dwell <= 0) this.walkTo(this.pickDestination());
      return;
    }

    if (this.atDoor ? this.useDoor(this.atDoor) : this.meetDoor()) return;

    // Looking for them, slower at first (`Search.pace`).
    let left = this.haunting.speed * (1 + this.agitation * 0.5) * (this.search?.pace ?? 1) * dt;
    while (left > 0 && this.path.length > 0) {
      const toNext = this.path[0].subtractToRef(this.position, TO_NEXT);
      const distance = toNext.length();
      if (distance > left) {
        this.position.addInPlace(toNext.scaleInPlace(left / distance));
        this.stepped += left;
        break;
      }
      this.position.copyFrom(this.path[0]);
      this.path.shift();
      this.stepped += distance;
      left -= distance;
    }
    if (this.stepped >= STEP_LENGTH) {
      this.stepped = 0;
      // Now and then one isn't heard, as if it had stopped, though it hasn't. Never while it's looking for them: those are how it's known.
      this.isStepping = this.audible && (!!this.search || Math.random() > MISSED_STEP);
      if (this.isStepping) {
        // Looking for them as them, it's their boots.
        if (this.search?.isAsThem) this.world.audio.searcherStep(this.position);
        else this.world.audio.ghostStep(this.position, this.search?.loudness ?? 1);
        if (this.world.canHear(this.position, STEP_HEARD, false)) this.perceive(this.position);
      }
      if (this.audible && --this.stepsLeft <= 0) this.audible = false;
    }
    if (!this.isMoving) {
      this.audible = false;
      // A stay it was given on the way (`stepIn`, `holdStill`) isn't cut short by arriving.
      this.dwell = Math.max(this.stayFor, (8 + Math.random() * 12) / (1 + this.agitation));
      this.stayFor = 0;
    }
  }

  private decide() {
    const now = this.world.clock.time;
    const interval = 9 - 4.5 * this.agitation;
    const { name: phase } = this.rhythm;
    this.nextDecision = now + (interval * (0.6 + Math.random() * 0.8) * (phase === "lull" ? LULL_SLOWER : 1)) / (this.haunting.activity * this.world.wakefulness);
    if (this.quiet) return;
    // One thing at a time, then room to hear it: what it may let them notice is a bank shared with everything it does out of turn
    // (`Rhythm.canBeNoticed`), so with it spent only what nobody would notice is left to choose from.

    if (this.episode && now > this.episode.until) this.episode = null;
    const temptation = this.temptationIn(this.room);
    const leans = this.want.leans(this);
    const { actions } = this;
    const family = this.episode?.family ?? null;
    const scores = actions.map((action) => {
      if (action.opportune || !this.isReady(action) || this.isHeldBack(action)) return 0;
      // From the yard only what's meant to be seen from outside: the rest is through glass from in the house.
      if (action.visible && !action.fromOutside && !this.world.isIndoors(this.world.player.position)) return 0;
      const tempted = action.name === temptation ? TEMPTED_TO_ACT : 1;
      const rising = family === null ? 1 : familyOf(action.name) === family ? EPISODE_FAMILY : EPISODE_OTHER;
      // Scoring plans where it would be, which takes a while, so not for what it isn't ready for at all just now.
      const taste = this.taste(action, leans);
      if (taste <= 0) return 0;
      const score = action.score(this);
      return score > 0 && !this.isNearerThanYet(action.name) ? score * this.standsOutFor(action) * this.answers.staredAt(this.plannedHead(action.name)) * taste * this.boldness * tempted * rising : 0;
    });
    // Sometimes it just waits, less so when agitated, and hardly in the middle of something: a share of what it could do, so
    // that how much it could do doesn't make it busier.
    const acts = this.episode ? ACTS_EPISODE : Math.min(0.9, (ACTS[phase] ?? 0.3) * (1 + 0.6 * this.agitation));
    const idle = (scores.reduce((a, b) => a + b, 0) * (1 - acts)) / acts;
    this.lastScores = actions.map((a, i) => ({ name: a.name, score: scores[i] }));
    const choice = weighted<Action | null>([...actions, null], [...scores, idle]);
    if (!choice) {
      if (this.episode) this.nextDecision = now + between(EPISODE_GAP) / this.rhythm.tempo;
      return;
    }
    this.act(choice);
  }

  private act(action: Action) {
    const now = this.world.clock.time;
    this.perform(action);
    const { tempo, name: phase } = this.rhythm;
    const { episode } = this;
    if (episode) {
      // In the middle of something: the next is close, or that was the last of it, and there's a while of nothing.
      if (--episode.left > 0 && now < episode.until) this.nextDecision = now + between(EPISODE_GAP) / tempo;
      else {
        this.episode = null;
        this.nextDecision = now + between(EPISODE_REST) / tempo;
      }
      return;
    }
    if (Math.random() < (EPISODE[phase] ?? 0) * tempo) {
      // This one runs on: one to three more, more of them as it goes on.
      this.episode = { left: 1 + Math.floor(Math.random() * (tempo > 1.1 ? 3 : 2)), until: now + EPISODE_FOR, family: familyOf(action.name) };
      this.nextDecision = now + between(EPISODE_GAP) / tempo;
      return;
    }
    if (phase === "build" || phase === "peak") {
      // On its own, and then a while of nothing too, shorter than after a run of them.
      this.nextDecision = now + between(SINGLE_REST) / tempo;
      return;
    }
    if (Math.random() < PILE_UP_CHANCE) this.nextDecision = now + 1 + Math.random() * 2.5;
    else this.nextDecision = Math.max(now, this.nextDecision) + MIN_PAUSE + Math.random() * (MAX_PAUSE - MIN_PAUSE);
  }

  private rollShowsAgain() {
    const [min, max] = Math.random() < SOON_CHANCE ? SHOWS_AGAIN_SOON : SHOWS_AGAIN;
    // Turned up past what's designed for, testing, it's ready to be seen again that much sooner too.
    this.showsAgainAfter = (min + Math.random() * (max - min)) / Math.max(1, this.world.visibility);
    const [least, most] = Math.random() < WORSE_AT_ONCE_CHANCE ? WORSE_AT_ONCE : WORSE_AFTER_SHADOW;
    this.worseAfter = Math.min(this.showsAgainAfter, (least + Math.random() * (most - least)) / Math.max(1, this.world.visibility));
  }

  private perform(action: Action) {
    const sooner = action.visible ? Math.max(1, this.world.visibility * SEEN_MORE) : 1;
    this.readyAt.set(action.name, this.world.clock.time + action.cooldown / sooner);
    this.rhythm.did(action);
    this.history.unshift(`${this.world.clock.time.toFixed(0)}s ${action.name} (${this.room.name})`);
    this.history.length = Math.min(this.history.length, 6);
    const around = this.answers.before();
    const omen = action.run(this);
    this.answers.after(around);
    // Once it has their voice, the radio breaks up with whatever it does that could be heard or seen (`Walkie.interference`).
    if (omen?.heard || omen?.seen) this.stirredAt = this.world.clock.time;
    const { room } = this;
    // Things the player missed barely count toward how much they've been through.
    this.pressure += action.cost * MISSED;
    if (!omen) return;
    const until = this.world.clock.time + (omen.ending.after ?? 0);
    const happening = { kind: action.name, omen, room, cost: action.cost, until, heard: 0, watchedFrom: null };
    if (this.witness(happening, true)) return;
    if (omen.seen || omen.sounding || omen.lasts) this.unnoticed.push(happening);
    else this.miss(happening);
  }

  private miss({ kind, omen, room }: Happening) {
    const note = omen.seen ?? omen.heard;
    if (!note || room === this.world.player.room || DONE_TO_PLAYER.has(kind)) return;
    this.missed = { note, room, time: this.world.clock.time };
  }

  /** Writes the omen down if the player saw or heard it. Something half-seen or drowned out goes unwritten. */
  private witness(happening: Happening, starting: boolean) {
    const { kind, omen, room, cost } = happening;
    // Showing itself is written down by updateManifestation, if the player sees it.
    if (kind === "appear" || kind === "watch" || kind === "peek" || kind === "cross" || kind === "dash" || kind === "lintel" || kind === "hang" || kind === "corner" || kind === "flit" || kind === "beamshadow" || kind === "pane" || kind === "lurk" || kind === "guise" || kind === "loom" || kind === "uniform" || kind === "present" || kind === "within" || kind === "afar" || kind === "gap" || kind === "end" || kind === "outside" || kind === "beyond" || kind === "rim" || kind === "behind" || kind === "pass" || kind === "shadow" || kind === "cast" || kind === "trail") return false;
    const { sight = 1, sound = 1, thin = false, enough = 1, jolt = 0, steady = SURE_LOOK } = omen;
    const looking = !!omen.seen && this.isSeenClearly(omen.at, sight, omen.facing);
    happening.watchedFrom = looking ? (happening.watchedFrom ?? this.world.clock.time) : null;
    const seen = looking && this.world.clock.time - happening.watchedFrom! >= steady;
    const audible = omen.sounding ? omen.sounding() : starting;
    if (audible && omen.heard && this.world.canHear(omen.at, sound, thin)) {
      happening.heard++;
      this.perceive(omen.at);
      if (happening.heard >= enough) this.world.walkie.overhear(kind, omen.at, sound, thin);
    }
    if (seen) this.perceive(omen.at);
    // Still being looked at, and not for long enough yet: it's what they see that's written, not that they heard it.
    if (looking && !seen) return false;
    if (!seen && happening.heard < enough) return false;
    if (!seen) this.world.habits.heardFrom(room);

    const text = seen ? omen.seen!() : omen.heard!();
    // Written however sudden it was: what's noticed is written, and only what's half noticed isn't (2026-12-10).
    this.world.notebook.addOnceOver({ text, kind, room: room.name, weight: seen ? sight : sound }, omen.ending);
    if (!FREE_TO_NOTICE.has(kind)) this.rhythm.noticedOne(kind);
    this.pressure += cost * (1 - MISSED);
    this.world.heart.startle(cost, omen.at, jolt, !!seen, kind);
    this.world.hold.add("noticed");
    return true;
  }

  /** Lit, close enough and near enough to the middle of the view to be sure of. */
  private isSeenClearly(at: Vector3, sight: number, atLeast = 0) {
    const { world } = this;
    const { player } = world;
    const facing = Math.max(atLeast, 1 - (1 - SURE_FACING) * Math.min(MAX_LEEWAY, Math.max(1, sight)));
    if (Vector3.Distance(player.position, at) > SURE_WITHIN * sight || !player.isFacing(at, facing)) return false;
    return player.canSee(at) && this.onScreen.shows(at, "thing");
  }

  /** The player may turn and catch something, or come within earshot, before it's over. */
  private updateUnnoticed() {
    if (this.unnoticed.length === 0) return;
    this.unnoticed = this.unnoticed.filter((happening) => {
      const { omen, until } = happening;
      if (this.witness(happening, false)) return false;
      const { lasts, ending } = omen;
      const goingOn = lasts ? lasts() : ending.done ? !ending.done() : this.world.clock.time < until;
      if (!goingOn) this.miss(happening);
      return goingOn;
    });
  }

  private updateManifestation(dt: number) {
    const { player, audio } = this.world;
    this.manifestAge += dt;
    if (this.walkingOff) return this.walkOff(dt);
    if (!this.backTurned) this.facePlayer();

    const { watching } = this;
    if (this.seenFor > 0) {
      this.shownFor += dt;
      this.stir();
    }
    // Outside, the sky behind is enough to make it out.
    const visible = watching
      ? watching.curtain.isOpen && player.canSee(watching.outside)
      : player.canSee(this.head) && this.isPlain();
    const target = watching?.outside ?? this.head;
    if (visible && !player.isFacing(target, SURE_FACING) && this.seenFor === 0) {
      this.glimpsedFor += dt;
    } else if (visible) {
      // With its back turned it's only a shape standing there, until it turns.
      if (this.seenFor === 0) {
        if (!this.backTurned) audio.sting();
        const room = this.room.name;
        const where = watching ? `outside ${the(room)} window` : `in ${the(room)}`;
        const text = vary("note figure", [
          `Saw a figure ${where}`,
          `Someone was standing ${where}`,
          `There was somebody ${where}`,
          `There was a shape ${where}. I think it was a person`,
          `Something was ${where}. I couldn't make it out`,
          `Someone ${where}. The light wouldn't stay on them`,
        ]);
        const sighting = { text, kind: "figure" as const, room, weight: Infinity };
        this.world.notebook.addOnceOver(sighting, { done: () => !this.manifested, after: 1 });
        this.world.heart.frighten(1);
        this.world.hold.add("shown");
        this.pressure += 0.5;
      }
      this.seenFor += dt;
      if (this.seenFor > STEADY_LOOK) this.gutter();
    }
    if (this.backTurned && this.seenFor > BACK_TURNED_FOR && this.haunting.aggression > Math.random()) {
      this.backTurned = false;
      this.seenFor = 0.01;
      this.shownFor = SHOWS_AT_MOST / 3;
      this.facePlayer();
      audio.sting();
    }
    const distance = Vector3.Distance(player.position, target);
    const sooner = SOONER + (1 - SOONER) * Math.min(1, distance / SOONER_WITHIN);
    const patience = this.backTurned ? BACK_TURNED_FOR : (SHOWS_FOR + SHOWS_LONGER * this.haunting.aggression) * sooner;
    if (this.seenFor > patience || this.shownFor > (this.backTurned ? BACK_AT_MOST : SHOWS_AT_MOST) || this.glimpsedFor > GLIMPSE || this.manifestAge > 12 || distance < (watching ? TOO_NEAR_WINDOW : TOO_NEAR)) this.vanish();
  }

  /**
   * Whether it's plain in the picture. While the lights it put out itself are failing, and for the frames read then, it stays as
   * it was before they went, or looking at it would put off its own ending.
   */
  private isPlain() {
    if (this.world.clock.time < this.gutteredUntil) return this.wasPlain;
    return (this.wasPlain = this.onScreen.shows(this.head, "figure", this, this.room));
  }

  /** The lights near it fail while it's looked at, so it's only ever seen in pieces. */
  private gutter() {
    const now = this.world.clock.time;
    if (now < this.nextGutter) return;
    this.nextGutter = now + 0.3;
    // What's read during it comes back a few frames late.
    this.gutteredUntil = now + 0.28 + GUTTER_READ;
    this.world.player.flicker.start(0.28);
    if (!this.watching && this.room.lit) this.room.flicker.start(0.28);
  }

  /** When the light comes back it isn't quite where it was, or how it was. Only while there's none at all to see it by. */
  private stir() {
    const { player } = this.world;
    const isDark = player.flicker.level === 0 && (this.watching !== null || !this.room.lit || this.room.flicker.level === 0);
    if (!isDark) this.hasStirred = false;
    if (!isDark || this.hasStirred || this.stirs >= STIRS || this.backTurned) return;
    this.hasStirred = true;
    this.stirs++;
    this.figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * (CROOKED + Math.random() * 0.4));
    const arm = Math.random() < 0.5 ? 0.9 + Math.random() * 0.5 : 0;
    this.figure.reach(...((Math.random() < 0.5 ? [arm, 0] : [0, arm]) as [number, number]));
    if (this.watching) return;
    const toward = player.position.subtract(this.position);
    toward.y = 0;
    const step = NEARER[0] + Math.random() * (NEARER[1] - NEARER[0]);
    const to = this.position.add(toward.normalizeToNew().scaleInPlace(step));
    if (toward.length() - step < TOO_NEAR + 0.2 || !this.room.isClear(to, 0.25)) return;
    this.position.copyFrom(to);
    this.figure.root.position.copyFrom(to);
  }

  /**
   * Somewhere a couple of steps off that they can't see, in its room: behind the frame of the doorway it's seen through, mostly.
   * Only sideways to their line of sight, so it's a walk out of view and not toward or away from them.
   */
  private wayOff() {
    const { player } = this.world;
    const from = this.position;
    const toThem = new Vector3(player.position.x - from.x, 0, player.position.z - from.z).normalize();
    const side = new Vector3(toThem.z, 0, -toThem.x);
    const eye = new Vector3();
    for (const sign of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      for (let far = 0.9; far <= OFF_WITHIN; far += 0.3) {
        const to = from.add(side.scale(sign * far));
        if (!this.room.contains(to) || !this.room.isClear(to, 0.25)) break;
        eye.set(to.x, HEAD_HEIGHT, to.z);
        const low = new Vector3(to.x, 0.5, to.z);
        // Clear of the opening by a little more, so it's all of it that's gone.
        const past = from.add(side.scale(sign * (far - 0.35)));
        if (!player.hasLineOfSight(eye) && !player.hasLineOfSight(low) && !player.hasLineOfSight(new Vector3(past.x, HEAD_HEIGHT, past.z))) return to;
      }
    }
    return null;
  }

  /** It turns and walks out of sight. If they can still see it at the end of that, the lights go as they would have. */
  private walkOff(dt: number) {
    const off = this.walkingOff!;
    const { clock, player } = this.world;
    const left = new Vector3(off.to.x - this.position.x, 0, off.to.z - this.position.z);
    const distance = left.length();
    if (distance < 0.05 || clock.time - off.since > OFF_AT_MOST) {
      this.walkingOff = null;
      const seen = player.canSee(this.head);
      if (seen) return this.vanish(true);
      this.manifested = false;
      this.figure.hide();
      this.agitation = Math.max(0, this.agitation - 0.35);
      // It's round the corner, and stays a moment: gone to look, there's nobody. Unless it's been sent somewhere meanwhile.
      if (!this.goingOut) this.halt();
      this.nextDecision = Math.max(this.nextDecision, clock.time + 1.5);
      return;
    }
    const step = Math.min(distance, OFF_PACE * dt);
    this.position.addInPlace(left.scaleInPlace(step / distance));
    this.figure.root.position.copyFrom(this.position);
    this.figure.face(left);
  }

  private vanish(lightsGo = false) {
    const walks = !lightsGo && this.seenFor > 0 && !this.watching && this.playerDistance > TOO_NEAR + 0.5 && Math.random() < WALKS_OFF ? this.wayOff() : null;
    if (walks) {
      this.walkingOff = { to: walks, since: this.world.clock.time };
      this.figure.pose(0, 0);
      this.figure.reach(0, 0);
      return;
    }
    this.walkingOff = null;
    if (this.seenFor > 0) {
      // Gone by the time there's light to see by.
      this.world.player.flicker.start(0.1, GONE_DARK);
      if (!this.watching) this.room.flicker.start(0.1, GONE_DARK);
    }
    this.manifested = false;
    this.figure.hide();
    this.agitation = Math.max(0, this.agitation - 0.35);
    this.walkTo(this.pickDestination());
  }

  private facePlayer() {
    const p = this.world.player.position;
    const at = this.figure.root.position;
    this.figure.face(p.subtract(at).scaleInPlace(this.backTurned ? -1 : 1));
  }

  /** A shut door just ahead on its way: it goes through it as it goes through walls, or uses it. True while it stops for it. */
  private meetDoor() {
    const { world } = this;
    if (this.metDoor && Math.hypot(this.metDoor.center.x - this.position.x, this.metDoor.center.z - this.position.z) > 1.5) this.metDoor = null;
    // Going about the house in its opening quiet, it goes through doors as ghosts do: a handle tried 5 s in was the first thing of it.
    // So it does in the silence before a search, and while it keeps still.
    if (this.hand || this.isAtRest || this.isOpeningQuiet || this.rhythm.isHushed || this.quiet) return false;
    const next = this.path[0];
    const door = world.doors.find(
      (d) => d !== this.metDoor && !d.isWide && !d.isHeld && Math.hypot(d.center.x - next.x, d.center.z - next.z) < 0.3 && Math.hypot(d.center.x - this.position.x, d.center.z - this.position.z) < 0.8,
    );
    if (!door || (this.search && (door.isOpen || door.isLocked || door.chained))) return false;
    this.metDoor = door;
    const now = world.clock.time;
    if (this.search) {
      const until = now + between(SEARCH_TRIES);
      door.tryHandle(until - now + 0.4);
      this.heardAt(door.center);
      this.atDoor = { door, phase: "try", until, struggleEnds: 0, slow: false };
      return true;
    }
    const shutOnIt = !door.isOpen && world.player.hasUsed(door, now - SHUT_ON_IT.within);
    const [least, most] = USES_DOOR_RANGE;
    const uses = USES_DOOR - 0.35 * this.haunting.aggression - 0.3 * this.agitation + (shutOnIt ? SHUT_ON_IT.likelier : 0) - door.asks;
    if (Math.random() > Math.min(most, Math.max(least, uses))) return false;
    // Already ajar, there's no handle to try.
    if (door.isOpen) this.atDoor = { door, phase: "open", until: now + between(DOOR_CRACKED), struggleEnds: 0, slow: shutOnIt };
    else if (this.world.person?.has("knocks first")) {
      // Whoever it was knocked before going into a room (`person.ts`): twice, softly, and then the handle.
      const { audio, clock } = world;
      audio.knock(door.center);
      const { breaks } = this;
      clock.after(KNOCKS_FIRST / 2, () => breaks === this.breaks && audio.knock(door.center));
      const until = now + KNOCKS_FIRST + between(DOOR_TRIES);
      clock.after(KNOCKS_FIRST, () => this.atDoor?.door === door && door.tryHandle(until - world.clock.time + 0.6));
      this.heardAt(door.center);
      this.atDoor = { door, phase: "try", until, struggleEnds: 0, slow: shutOnIt };
    } else {
      const until = now + between(DOOR_TRIES);
      door.tryHandle(until - now + 0.6);
      this.heardAt(door.center);
      this.atDoor = { door, phase: "try", until, struggleEnds: 0, slow: shutOnIt };
    }
    return true;
  }

  /** At the door: the handle, maybe a struggle with whoever leans on it, then a moment with it cracked, and through. */
  private useDoor(at: NonNullable<Ghost["atDoor"]>) {
    const { door } = at;
    const now = this.world.clock.time;
    // Sent elsewhere, or taken off somewhere, since.
    const next = this.path[0];
    if (this.hand || this.isOpeningQuiet || this.rhythm.isHushed || this.quiet || !next || Math.hypot(door.center.x - next.x, door.center.z - next.z) > 0.3 || Math.hypot(door.center.x - this.position.x, door.center.z - this.position.z) > 1.5) {
      this.atDoor = null;
      return false;
    }
    // Begun before it went looking for them: through, as ghosts go.
    if (this.search && at.phase === "open") {
      this.atDoor = null;
      return false;
    }
    if (at.phase === "try" || at.phase === "struggle") {
      if (door.isOpen || door.isHeld) {
        // They opened it for it, or it's held: it goes through as ghosts do.
        this.atDoor = null;
        return false;
      }
      if (door.isBraced) {
        const shoves = this.search?.shoves ?? false;
        if (at.phase === "try") Object.assign(at, { phase: "struggle", struggleEnds: now + between(shoves ? SEARCH_SHOVES : DOOR_STRUGGLE) });
        if (now >= at.until) {
          at.until = now + between(DOOR_RATTLES);
          door.tryHandle(at.until - now + 0.6);
        }
        if (now < at.struggleEnds) return true;
        this.atDoor = null;
        this.agitation = Math.min(1, this.agitation + 0.1);
        if (this.search) {
          if (this.search.heldOff(door)) {
            // Back for this door later, it's tried again, and shoved (`SEARCH_SHOVES`).
            this.metDoor = null;
            return true;
          }
          door.fling(1);
          this.heardAt(door.center);
          return false;
        }
        if (Math.random() < GOES_THROUGH_ANYWAY) return false;
        // Elsewhere, and not by this door: kept out, it doesn't then come through it after all.
        const isThrough = () => Math.hypot(door.center.x - this.path[0].x, door.center.z - this.path[0].z) < 0.3;
        for (let i = 0; i < 4 && (i === 0 || isThrough()); i++) this.walkTo(this.pickDestination());
        if (isThrough()) this.walkTo(this.room);
        return true;
      }
      if (now < at.until) return true;
      if (this.search) {
        this.atDoor = null;
        door.fling(0.4 + 0.4 * this.agitation);
        this.heardAt(door.center);
        return false;
      }
      door.crack();
      this.heardAt(door.center);
      Object.assign(at, { phase: "open", until: now + between(DOOR_CRACKED) * (at.slow ? SHUT_ON_IT.longer : 1) });
      return true;
    }
    if (now < at.until) return true;
    this.atDoor = null;
    if (door.isWide || door.isHeld) return false;
    if (Math.random() < DOOR_GAPES) door.gape();
    else door.fling(0.05 + 0.3 * this.agitation);
    this.heardAt(door.center);
    this.meant(door);
    if (this.intent) return true;
    if (Math.random() < SHUTS_BEHIND) {
      this.world.clock.after(1.4 + Math.random() * 1.4, () => {
        if (!this.isAtRest && !this.rhythm.isHushed && !this.world.reading.isOn && !door.isMoving && door.isOpen && door.playerDistance > 1.2) door.shove(0.15);
      });
    }
    return false;
  }

  /**
   * Waypoints through doorways to a spot in the room (`end`, or somewhere clear it can walk straight to from the doorway), and round
   * whatever's in the way of each straight leg. It walked straight lines, so it went through beds and tables, and over the garage's
   * open pit, wherever a doorway and the spot it chose had them between.
   */
  private route(target: Room, end?: Vector3) {
    const { links } = this.world.house;
    const cameFrom = new Map<Room, { room: Room; via: Vector3 } | null>([[this.room, null]]);
    const queue = [this.room];
    for (let room = queue.shift(); room && room !== target; room = queue.shift()) {
      for (const link of links) {
        if (!link.rooms.includes(room)) continue;
        const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
        if (cameFrom.has(next)) continue;
        cameFrom.set(next, { room, via: link.point });
        queue.push(next);
      }
    }
    // Each leg's room: the one it's walking through before each doorway, and the one it ends in.
    const vias: Vector3[] = [];
    const rooms: Room[] = [target];
    for (let step = cameFrom.get(target); step; step = cameFrom.get(step.room)) {
      vias.unshift(step.via);
      rooms.unshift(step.room);
    }
    const last = vias.at(-1) ?? this.position;
    let to = end?.clone() ?? null;
    for (let i = 0; i < 24 && !to; i++) {
      const at = target.randomPoint();
      if (target.isClear(at, CLEAR_OF) && isClearWalk(target, last, at)) to = at;
    }
    const points = [...vias, to ?? target.randomPoint()];
    const path: Vector3[] = [];
    let from = this.position;
    points.forEach((point, i) => {
      const room = rooms[i] ?? target;
      const by = isClearLeg(room, from, point) ? null : detour(room, from, point);
      if (by) path.push(by);
      path.push(point);
      from = point;
    });
    return path;
  }
}

function rollHaunting() {
  // On the dev server, ?haunting=spiteful and the like picks it.
  const asked = import.meta.env.DEV ? HAUNTINGS.find((h) => h.name === new URLSearchParams(location.search).get("haunting")) : undefined;
  const rolled = HAUNTINGS[Math.floor(Math.random() * HAUNTINGS.length)];
  return asked ?? rolled;
}

/** Square to the wall a door is in, into the room. */
function intoRoom(door: Door, room: Room) {
  const { x, z } = door.center;
  const byX = Math.min(Math.abs(x - room.minX), Math.abs(x - room.maxX));
  const byZ = Math.min(Math.abs(z - room.minZ), Math.abs(z - room.maxZ));
  if (byX < byZ) return new Vector3(Math.abs(x - room.minX) < Math.abs(x - room.maxX) ? 1 : -1, 0, 0);
  return new Vector3(0, 0, Math.abs(z - room.minZ) < Math.abs(z - room.maxZ) ? 1 : -1);
}

/** Metres it keeps from furniture and the walls, walking. */
const CLEAR_OF = 0.25;
/** Metres at either end of a leg not looked at: a doorway, or where it stands up out of a hiding place. */
const LEG_ENDS = 0.5;

/** Nothing in the way of walking straight from one to the other, but at its ends. */
function isClearLeg(room: Room, from: Vector3, to: Vector3) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  for (let d = LEG_ENDS; d < length - LEG_ENDS; d += 0.2) {
    const t = d / length;
    if (!room.isClear(new Vector3(from.x + (to.x - from.x) * t, 0, from.z + (to.z - from.z) * t), CLEAR_OF)) return false;
  }
  return true;
}

/** Somewhere in the room to go by on the way from one to the other, with nothing between: the shortest way round of a few tried. */
function detour(room: Room, from: Vector3, to: Vector3) {
  let best: Vector3 | null = null;
  let shortest = Infinity;
  for (let i = 0; i < 32; i++) {
    const at = new Vector3(room.minX + Math.random() * (room.maxX - room.minX), 0, room.minZ + Math.random() * (room.maxZ - room.minZ));
    if (!room.isClear(at, CLEAR_OF + 0.1)) continue;
    const length = Math.hypot(at.x - from.x, at.z - from.z) + Math.hypot(to.x - at.x, to.z - at.z);
    if (length >= shortest || !isClearLeg(room, from, at) || !isClearLeg(room, at, to)) continue;
    best = at;
    shortest = length;
  }
  return best;
}

/** Nothing in the way of walking straight from one to the other, once it's through the doorway. */
function isClearWalk(room: Room, from: Vector3, to: Vector3) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  for (let d = 0.6; d < length; d += 0.2) {
    const t = d / length;
    if (!room.isClear(new Vector3(from.x + (to.x - from.x) * t, 0, from.z + (to.z - from.z) * t), 0.2)) return false;
  }
  return true;
}

function weighted<T>(options: T[], weights: number[]): T | null {
  let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    pick -= weights[i];
    if (weights[i] > 0 && pick <= 0) return options[i];
  }
  return null;
}

/** Somebody at the end of a passage, while the light failed. */
function noteEnd(name: string) {
  return vary("note end", [
    `My light went, and there was somebody at the far end of ${the(name)}`,
    `Someone was standing down in ${the(name)}. Only while my flashlight was going`,
    `Saw someone at the end of ${the(name)}, in the flicker. The light came back and they weren't there`,
    `Something at the far end of ${the(name)}, facing me. Then my light steadied`,
  ]);
}
