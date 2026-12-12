import { together } from "./together";
import { Vector3 } from "./babylon";
import type { GameAudio, Spoken } from "./audio";
import { WAVERS_ABOVE } from "./claim";
import { MINUTE } from "./clock";
import { controls } from "./controls";
import { Dispatch, type Order } from "./dispatch";
import { STEP_LENGTH, type Ghost } from "./ghost";
import type { Lure } from "./lure";
import type { ActionName } from "./ghostActions";
import type { Handset } from "./handset";
import type { Room } from "./house";
import type { RoomState } from "./motelCase";
import { CULPRITS } from "./past";
import { Delivery, speakingTime } from "./nerves";
import type { LogLine } from "./log";
import type { Player } from "./player";
import type { Act } from "./reading";
import type { Entry } from "./notebook";
import { answerCaught, HEARD_IMITATION, imitationOf, SECOND_THUMP, sentence, slipsOf, Tape, type Hearts, type Imitation } from "./tape";
import { learned } from "./lesson";
import { remember } from "./storage";
import { slipsFor } from "./speech";
import { ASK_CALLER_AFTER, NO_SIGN_AFTER, NO_SIGN_STIRS } from "./welfare";
import { isFirstVisit } from "./endings";
import { happened, may } from "./gags";
import type { Call } from "./testimony";
import { isMotel, isRoadside, PLACE } from "./site";
import { BACK, HANDING, NOT_MARSH, RELAYED, Relief, STAYED, TAKING } from "./relief";
import { vary, The, the } from "./vary";
import type { World } from "./world";

export const CALL_SIGN = "Unit 12";
const SAY_AGAIN = "say again";
/** What the keys do while the log plays. */
const TAKE_VOICE_OFF = "Take the voice off it (once)";
const HANG_UP = "Hang up";
/** What stopping a line of the log is called, wherever it plays. */
export const NOT_RIGHT = "That's not right";

/** Interference 0..1. Above these, the player can't get through, or can't make out the reply. */
const CANT_SEND = 0.55;
const CANT_HEAR = 0.75;
const CRACKLES = 0.2;

const TALK_NOISE = 0.35;
const SPEAKER_NOISE = 0.2;
/** How near it has to be, looking for them, for dispatch to pick that moment. */
const STAPLER_NEAR = 8;
/** While it's looking for them there's nothing else to hear. */
const SPEAKER_IN_SILENCE = 0.45;
/**
 * How much the speaker covers other sounds for as long as it's talking (`audio.onLoud`). `SPEAKER_NOISE` is what the house
 * hears of it, once, and as cover that was gone a second and a half into a line of five: things far off were noted that
 * nobody could have heard under a voice in their hand.
 */
const SPEAKER_COVERS = 0.4;

/**
 * The rest of the county on the same channel, heard and not shown: which car (-1 is dispatch calling one), what they say,
 * and what dispatch answers. Nothing in them is about the house except that it's still there.
 */
const CHATTER: [number, string | null, string | null][] = [
  [0, "Dispatch, fourteen. Clear at the gas station, back in service.", "Copy, fourteen."],
  [1, "Seven. I'm out at the diner on the highway for a while.", "Copy, seven."],
  [2, "Nine. Nothing at the farm. Heading back in.", "Copy, nine."],
  [0, "Fourteen. That alarm on Mill Road was the wind again.", "Wind again. Copy."],
  [1, "Dispatch, seven. Car off the road by the bridge. Nobody in it.", "Copy, seven. I'll call for a tow."],
  [2, "Nine. Cattle out on the county road, past the church.", "Copy. I'll ring the farm."],
  [3, "Dispatch, twenty two. Can you run a plate for me?", "Go ahead, twenty two."],
  [1, "Seven. Deer in the road on the highway. I'm moving it.", "Copy. Careful."],
  [3, "Twenty two, ten minutes out.", "Ten four."],
  [0, "Fourteen. Kids on the bridge again. Sent them home.", "Copy that."],
  [1, "Dispatch, seven. Quiet out here tonight.", "Don't say that, seven."],
  [2, `Nine. Is twelve still at that ${PLACE}?`, "Still there."],
  [3, "Twenty two. Can't read you, dispatch. Say again?", null],
  [-1, null, "Nine, call in when you can."],
  [0, "Fourteen. Going for coffee. Anybody want one?", "Not tonight, fourteen."],
  [3, "Twenty two. Show me at the hospital.", "Copy, twenty two."],
];
/**
 * Now and then (`gags.ts`) another car's night runs on through the visit, a few calls apart, as flat as the rest of the channel:
 * one of these, from the start, in order, and always answered the same dry way. Away from the house, it's somebody else's
 * problem, which is what makes theirs lonelier.
 */
const SAGAS: [number, string, string | null][][] = [
  [
    [1, "Dispatch, seven. There's a goat on the roof of the feed store.", "On the roof? ...Copy, seven."],
    [1, "Seven. Goat's still on the roof. It's looking at me.", "Copy. Leave it be, seven."],
    [1, "Seven. Fire truck's here. ...Goat's not coming down.", "Copy."],
    [1, "Dispatch, seven. ...There's two goats now.", "...Copy, seven."],
  ],
  [
    [0, "Fourteen. Caller on Elm says somebody keeps moving her garden gnome.", "Copy, fourteen. Go and have a look."],
    [0, "Fourteen. Gnome's in her kitchen now. She says she didn't put it there.", "...Copy."],
    [0, "Fourteen. I've put the gnome in the car. Bringing it in.", "Copy. Bring it in."],
    [0, "Fourteen. ...The gnome's not in the car.", null],
  ],
];
/** How often, once it's begun, the next call on the channel is the next of it. */
const SAGA_NEXT = 0.6;

/** How far off each car is, 0..1: the further, the weaker and more broken up. */
const FAINT = [0.3, 0.5, 0.2, 0.7];
/** Seconds between, at first. Each stage of the hold spaces it out more, and in the last the county's gone quiet. */
const CHATTER_EVERY: [number, number] = [45, 110];

const LISTEN_FOR = 4;
const LISTEN_COOLDOWN = 40;
/** How loud the key click is after listening, so that it doesn't cover what came before it. */
const SOFT_CLICK = 0.25;
/** Seconds from a breath in to a breath out. */
const BREATH = 1.3;
/** How badly the line breaks up when the ghost speaks on it. */
const BREAK_IN_STATIC = 0.6;
/** Dispatch hears nothing else if the player moves for more of it than this. */
const MAX_MOVING = 0.35;

/** A mic doesn't pick up quite as much as the player's ears do. */
const MIC = 0.8;
/** Seconds dispatch takes to react to a sound, at least and at most. Something thrown has to land first. */
const REACT_FROM = 0.45;
const REACT_TO = 0.9;
const LANDS_AFTER = 0.6;
/** How much longer they'll hold a reaction while they can't get a word in. */
const STILL_WORTH_SAYING = 1;
/** Seconds of silence after they cut themselves off. */
const TAKEN_ABACK = 0.6;

/** How hard the player's own heart can pound before they can't make out the one on a tape. */
const HEART_IN_THE_WAY = 0.1;
/** How worked up it gets when a call of its own is found out. */
const FOUND_OUT = 0.12;

/** How near the ghost has to be to pick up what dispatch says, and how much of it it keeps. */
const HEARS_SPEAKER = 8;
const KEEPS = 12;
/** Seconds after a call that the player can ask whether it was really dispatch. */
const DOUBT_WITHIN = 40;
/** What it calls the player, when it gets that wrong, and how many minutes its idea of the time is out. */
const WRONG_SIGNS = ["Unit 21", "Unit 11", "Unit 2"];
const WRONG_SIGN_CHANCE = 0.4;
const WRONG_BY = [-31, -22, -14, 13, 19, 27];

/** Seconds the radio is keyed when it's the ghost calling, and how often dispatch answers out loud. */
const KEYED_FOR = 1.6;
/**
 * What gives its dispatch away, that it can put right (2026-12-05): the key's click and the carrier's drop, a carrier keeping
 * the static down, the channel busy and the light on. It was all of them every time, so once learned it was solved. Each time
 * it's caught it puts one more right, which one by chance. The even voice and the time it gets wrong stay.
 */
type Tell = "click" | "carrier" | "channel";
const TELLS: Tell[] = ["click", "carrier", "channel"];
const COPY_CHANCE = 0.75;
/** Seconds after that the player can say it wasn't them. */
const DENY_WITHIN = 25;
/**
 * Seconds after it has called as them that they can say so and be checked against it, there and then (2026-12-08). Catching
 * a call was only ever done afterwards, off the tape, standing still somewhere safe: the radio keying itself was the fright,
 * and the answer to it came minutes later. Now the answer is at the moment, where it is and as they are.
 */
export const LIVE_FOR = 20;
/** Seconds dispatch waits for a name to charge. */
const NAMED_WITHIN = 40;
/** Seconds that proving who they are takes, at most. */
const CHALLENGED_FOR = 20;

/** From the end of one play. The ghost can't call in while the log is playing, so it needs time in between. */
const LOG_COOLDOWN = 60;
/**
 * Unless dispatch has offered, longer before they can ask: checking every minute was half a minute of noise for nothing,
 * most times. Dispatch offers once a call of its has been on the log a while, and only then (2026-12-08).
 */
const ASK_COOLDOWN = 150;
const OFFER_AFTER = 40;

/** Beats of the player's own heart they're played before they go in, and the pause on either side. */
const CHECK_BEATS = 4;
const CHECK_PAUSE = 0.6;

/** Seconds after dispatch has been sure of them before they ask again, and how often they then do. */
const SURE_FOR = 80;
const CHALLENGE_CHANCE = 0.6;
/**
 * Seconds after dispatch couldn't tell their heart for how fast it went, during which they don't hold that against them
 * again (2026-12-01). In the last stage a heart is always racing, and every question was answered "calm down": a dead end
 * nothing on screen got them out of. Now dispatch stays on the line to steady them at once, and the next answer comes.
 */
const RACING_FORGIVEN = 60;
/**
 * The ghost close by jams the radio in bursts, not all of it: seconds at a time that are lost, and longer that are only
 * broken up. As a wall of static it took whole answers for as long as it stood there.
 */
const BURST_EVERY = 5.5;
const BURST_FOR = 1.6;
const BETWEEN_BURSTS = 0.6;
/** Before it has their voice: how far off it leans in to a radio in use, at full strength from 2 m. */
const LEANS_IN_FROM = 8;
/** After: seconds the static of something it did takes to die away. */
const STIRS_FOR = 2.5;
/** How near the ghost has to be, and how well it has to know their heart, for dispatch to hear two. */
const SECOND_HEART_WITHIN = 6;
const SECOND_HEART_KNOWN = 0.2;
/** How much quieter it is, and how far behind. */
const SECOND_HEART = 0.55;
const SECOND_HEART_LATE = 0.37;

/** Seconds the player's own words stay up once they're all out. */
const STAYS_UP = 1;

const COMPANY_FOR = 25;
const COMPANY_COOLDOWN = 90;
/** Seconds between the small sounds of their end while they stay on the line, and the room one needs before their next words. */
const LIFE_EVERY = [4, 8];
const LIFE_ROOM = 3;
/** Seconds before they'll flash their lights again. */
const FLASH_AGAIN = 40;
/** How square on to the car they have to be looking, as the cosine of the angle off. */
const SEES_CAR = 0.8;
const YARD_EDGE = "yard-edge";

const ROOM_COOLDOWN = 25;
/** Seconds before the same room can be asked about again. */
const ASK_AGAIN = 120;
/** Seconds after seeing a figure that it's still worth describing. */
const FRESH_SIGHTING = 60;
const TALKED_DOWN_FOR = 12;
const POWER_FOR = 6;
/** How many lamps can be lit for the player to ask for power. */
const MAX_LIT = 1;

/** Things dispatch will look up without being told anything in return. */
const FREE_CLUES = 2;

/** Seconds dispatch is away from the radio, and how soon they're back if the player needs them. */
const AWAY_FOR = [40, 75];
/** Seconds dispatch is off the radio running a name through records, in the motel. */
const RUN_FOR = [25, 40];
const BACK_WITHIN = 7;
/** How often a call of theirs is to say that they're going, not before this long in, and how many seconds apart. */
const CALLED_AWAY_CHANCE = 0.3;
/** Seconds between Marsh going off the air, handing them to county, and county keying up. */
const COUNTY_AFTER = 1.4;
const CALLED_AWAY_FROM = 150;
const CALLED_AWAY_GAP = 240;
/** Seconds of nothing but static for calling them meanwhile. */
const UNANSWERED = 2.5;
/** Seconds the radio has to have been off for it to answer for them, and between one answer and the next. */
const ANSWERS_AFTER = [14, 26];
const ANSWERS_AGAIN = [24, 44];
/** How often it says where they are. */
const SAYS_WHERE = 0.35;
/** Seconds off for dispatch to say something about it. */
const MISSED_THEM = 18;
/** How well its voice in the house carries. */
const VOICE_CARRIES = 1.3;
const IN_THE_HOUSE = isRoadside ? "Your voice, in the building" : "Your voice, in the house";
/** How unevenly a frightened child talks, 0..1, and how much slower. */
const FALTERS = 0.85;
const FALTERS_BY = 1.25;
/** How loud a small heart is through the mic, right beside it. */
const SMALL_HEART = 0.6;
/** Seconds hidden with the radio on before dispatch wonders, and how often they do. */
const WONDERS_AFTER = [11, 24];
const WONDERS = 0.65;
/** Seconds after watching it that it's still worth telling. */
const FRESH_VIGIL = 150;
/** How much slower they are with a frightened player on the line. */
const SOOTHING = 1.22;

/** Dispatch only calls when nothing has been noted for this long. */
const CALM_AFTER = 8;
/** Seconds after the first catch that they say how it's ended, and how far it has to pass for the player for them to say so. */
const TELLS_AFTER = 9;
/** Seconds it waits for that quiet before saying it anyway. */
const TELLS_ANYWAY = 45;
/** And only once this much of the past is known, or the house has got this far. */
const ENDS_ON = 2;
const ENDS_AT_STAGE = 2;
const UNSURE_ABOVE = [0.6, 0.95];
/** Seconds between their saying so and saying so again, and from that until they'd believe anything. */
const UNSURE_AGAIN = 80;
const BELIEVES_AFTER = 100;
/** In the motel dispatch is working down a sheet, and asks after rooms far more. */
const MAX_ORDERS = isMotel ? 6 : 2;
const ORDER_CHANCE = isMotel ? 0.6 : 0.35;
/** Seconds in a motel room before it can be called clear: they've had a look. */
const CLEAR_AFTER = 6;
/** Seconds before an order nobody carried out is let drop, so that another can be given. */
const ORDER_LAPSE = 240;
const ANSWER_WITHIN = 20;
/** How many calls there are to choose from at once. */
const MOST_CALLS = 3;
/** How unevenly dispatch talks, calm. */
const DISPATCH_UNEVEN = 0.32;
/** Letters of what's said on screen at once, about two lines. */
const MOST_SHOWN = 110;
const RECENT = 100;
const MAX_ANSWERS = 2;

export interface Choice {
  /** What choosing it does. Stays the same, so it can be learned; what's said varies. */
  label: string;
  say(): string;
  /** Dispatch may want to hear that it's really them first. Not for what a frightened player needs. */
  wantsProof?: boolean;
  /** Called if the message gets through. */
  send(): void;
}

export interface Reply {
  line: string;
  /** Seconds the text stays up after the voice stops, on top of the usual. */
  linger?: number;
  /** Shown before it, in place of dispatch. */
  speaker?: string;
  /** The ghost, as dispatch. It isn't on the air: it takes no click and no signal, and the radio doesn't know of it. */
  impostor?: boolean;
  /** The lure this line asks for, at its end. */
  lure?: Lure;
  /** This set broke it off, or won't see it through: what `heard` and `ended` were for may still be wanted elsewhere. */
  cut?: () => void;
  /** Not over the radio at all, but by the ghost, where it is. */
  inHouse?: boolean;
  /** Somebody small, from there, and whether they're alive. */
  from?: Vector3;
  isLiving?: boolean;
  /** Not somebody small: the ghost answering to a grown-up's name. */
  isGrown?: boolean;
  /** The car's right outside, so nothing breaks it up. */
  isClear?: boolean;
  /** Comes on with hardly a click. */
  softly?: boolean;
  /** How slowly it's said, in place of how they'd be speaking just now. */
  pace?: number;
  /** The player's mic is open during it, so a noise in the house can cut it off. */
  micOpen?: boolean;
  /** Says it out loud, if it isn't dispatch who does. Not if there's too much static for words. */
  voice?: () => Spoken | null;
  heard?: () => void;
  /** Called when the voice stops, whether or not it was understood. Not if it's cut off. */
  ended?: () => void;
}

/** What the keys do while something else has the radio. */
export interface Keys {
  object?(): void;
  choose?(index: number): void;
}

/** Dispatch in the middle of saying something. */
interface Speech {
  reply: Reply;
  /** As it came through, which is all static if it was lost. */
  text: string;
  cue: string;
  lost: boolean;
  began: number;
  delivery: Delivery;
  cutStatic: () => void;
}

/** Dispatch listening through an open mic. The player hears what it picks up. */
interface Listening {
  until: number;
  /** Seconds the player has spent moving. */
  moved: number;
  line: ReturnType<GameAudio["openLine"]>;
  nextWaver: number;
  nextBreath: number;
  inward: boolean;
  /** Where the ghost was, and how far it's gone since its last step. */
  from: Vector3;
  walked: number;
  brokenInto: boolean;
  nextSmallBeat: number;
}

/** Seconds between working out what there is to say on the radio, while it's held out. */
const RECHOOSE = 0.25;

/** The officer's radio: a few calls worth making, a dispatcher who answers, and a ghost that hears and jams it. */

export class Walkie {
  readonly dispatch: Dispatch;
  /** Who has the channel: Marsh, or for a while on some nights the county desk. */
  readonly relief = new Relief();
  /** Marsh handing them over, while it's being said, and when county keys up once it's over. */
  private handing: Reply | null = null;
  private countyAt = Infinity;
  private open = false;
  private choices: Choice[] = [];
  private busyUntil = 0;
  private nextContact: number;
  /** Other cars on the channel: what's being said, until when, and when next. */
  private chatter: Spoken | null = null;
  private chatterUntil = 0;
  private nextChatter = 0;
  private lastChatter = -1;
  /** Another car's night, if this visit has one, and how far into it the channel is. */
  private saga: { calls: [number, string, string | null][]; next: number } | null = null;
  private nextHiss = 0;
  private lineId = 0;
  /** Cuts off the end of the last line, let run on a moment after it was over. */
  private lingering: (() => void) | null = null;
  /** The player made this call, so the handset stays up until it's over. */
  private inCall = false;
  private sendingUntil = 0;
  private receivingUntil = 0;
  private speech: Speech | null = null;
  /** The player, in the middle of saying something. */
  private talk: { delivery: Delivery; began: number } | null = null;
  /** What dispatch is about to say about a noise they just heard. */
  private reaction: { line: string; at: number } | null = null;
  /** The last thing dispatch said, if it didn't come through clearly. */
  private unclear: Reply | null = null;

  private listenReady = 0;
  private listening: Listening | null = null;
  /** The ghost is speaking on the line. */
  private voiceUntil = 0;
  private companyReady = 0;
  private companyUntil = 0;
  private nextCompany = 0;
  private nextLife = 0;
  private flashReady = 0;
  /** They've said something of the 12 before since they came on the line. */
  private hasConfided = false;
  /** Dispatch isn't at the radio until then. 0 while they are. */
  private awayUntil = 0;
  private awayReady = 0;
  /** The ghost has called them meanwhile. */
  private hasMessage = false;
  /** The player has switched it off, and when. */
  isOff = false;
  private offSince = 0;
  private nextAnswer = 0;
  private hasAnswered = false;
  /** What's to come of the ghost signing off, if it's in the middle of it. */
  private afterSignOff: (() => void) | null = null;
  private wondersAt: number | null = null;
  private hasWondered = false;
  private cluesTold = 0;
  /** When the radio's choices were last worked out, and for what. */
  private choicesAt = -Infinity;
  private choicesFor = "";
  /** What they've been read of the file. */
  readonly told: string[] = [];
  /** Goes up with each call they make, and when one's broken off, so that nothing more comes of those before. */
  private callId = 0;
  /** Which time they've listened for a heart, and whether they're at it. */
  private heartId = 0;
  private isHearing = false;
  private asking: { heading: string; labels: string[] } | null = null;
  private roomReady = 0;
  /** When each room was last answered for. */
  private askedAbout = new Map<Room, number>();
  private described = new Set<Entry>();
  /** The hold on the front door that's already been talked about. */
  private talkedDownFrom = 0;
  private talkedDownUntil = 0;
  private powerUsed = false;
  private cluesAllowed = FREE_CLUES;

  /** Dispatch asked what's going on, and is waiting for an answer until this time. */
  private askedUntil = 0;
  /** In the motel, the room dispatch has asked them what's in (`callClear`), while that's what they're asked. */
  private reporting: Room | null = null;
  /** Dispatch just answered something the player didn't say. */
  private denyUntil = 0;
  /** The visit is over. */
  private signedOff = false;
  /** A tape is playing, and this is all that the keys do now. */
  private keys: Keys | null = null;
  /** The player's log, being played to them during the visit. */
  private tape: Tape | null = null;
  /** Telling them their log's about to be read back to them, which switching off would lose for good. */
  private isTeaching = false;
  private logReady = 0;
  private askReady = 0;
  /** Dispatch has said there's something on the log to hear, and it can be asked for now. */
  private logOffered = false;
  /** Things dispatch has said with the ghost near enough to hear. */
  readonly heardByGhost: string[] = [];
  private impostorUntil = 0;
  /** When the real one last spoke. */
  private lastSpoke = 0;
  private doubtUntil = 0;
  private wasImpostor = false;
  /** When they'd last spoken, when it did. */
  private silentSince = 0;
  /** When it last spoke as dispatch, so that what dispatch really said after isn't denied. */
  private impostorAt = 0;
  /** What it has put right of its dispatch, from being caught at it. */
  private mended = new Set<Tell>();
  /** Its dispatch, once it has the channel, shows it busy without being so: they can still talk over it. */
  private seemsBusyUntil = 0;
  /** Dispatch gives the time first, so that the player can tell. The ghost tries to. */
  private givesTime = false;
  private readonly wrongBy = WRONG_BY[Math.floor(Math.random() * WRONG_BY.length)];
  /** Dispatch is playing the player a tape. The light on the radio follows the heart on it. */
  isTaping = false;
  private beatUntil = 0;
  private question = "";
  /** Told how long each frame was, while they have to stand still. */
  private watching: ((dt: number) => void) | null = null;
  private sureUntil = 0;
  /** When dispatch last couldn't tell their heart for how fast it went, and stayed on the line to steady them. */
  private racingAt = -Infinity;
  /** They've asked who it is, and couldn't tell. */
  private isUnsure = false;
  private answered = new Set<Entry>();
  /** What there is to deny was said while the radio was off. */
  private isTalkedFor = false;
  /** A call it has only just made as them, and until when they can say it wasn't theirs. */
  private live: { call: Call; until: number } | null = null;
  private order: Order | null = null;
  private orderDone = false;
  private orderedAt = 0;
  /** Dispatch's opening words haven't finished, which is the only part that can be hurried. */
  isOpening = true;
  /** For testing: none of what's said before going in is said. */
  private isIntroSkipped = false;
  /** Where dispatch's head is while they're beside them in the car (`ride.ts`): what they say is said there, not on the air. */
  beside: Vector3 | null = null;
  private ordersGiven = 0;
  /** They've been told how it can be ended, and when they will be. */
  hasToldEnd = false;
  /** Since when how it's ended has been there to say. */
  private dueSince: number | null = null;
  /** They've asked for it to be charged, there, and dispatch is waiting for whose name. */
  private chargeAt: { room: Room; until: number } | null = null;
  /** On a first visit: that every call is off their log, and they can come out. */
  private hasToldOut = false;
  private tellsAt = 0;
  /** How far dispatch has let on that they no longer know who they're talking to. */
  private saidUnsure = 0;
  /** Something to tell them at the next quiet moment, said again until it's heard. */
  private toTell: string | null = null;
  private unsureAt = -Infinity;
  /** They said so last with the radio off, to nobody. */
  private isUnsureUnheard = false;

  /** The host's own officer, who carries this set: `world.player` is someone else's stand-in while the ghost is after them. */
  private readonly holder: Player;

  constructor(
    private world: World,
    private ghost: Ghost,
    private menu: HTMLElement,
    private line: HTMLElement,
    private handset: Handset,
  ) {
    const { clock } = world;
    this.holder = world.player;
    this.dispatch = new Dispatch(world, ghost);
    this.nextContact = clock.time + 90 + Math.random() * 40;
    this.nextChatter = clock.time + between(CHATTER_EVERY);
    this.busyUntil = clock.time + 3.1; // until the opening call
    clock.after(3, () =>
      this.isIntroSkipped ||
      this.receive({
        line: this.beside ? this.dispatch.opening(true) : `${CALL_SIGN}, ${this.dispatch.opening()}`,
        ended: () => {
          this.isOpening = false;
          this.micCheck();
        },
      }),
    );

    controls.onPress.add(({ control, down, index }) => {
      // A guest's keys work their own radio (`guestRadio.ts`): this one, in their game, is nobody's.
      if (!down || !world.player.isActive || world.player.isOut || together.role === "guest") return;
      if (this.keys) {
        if (control === "radio") this.keys.object?.();
        if (control === "choose") this.keys.choose?.(index);
        return;
      }
      // Beside them in the car there's nothing to key: switched off there, what they said in person would be lost with it.
      if (this.signedOff || world.player.isSeated) return;
      if (control === "radio") this.toggle();
      if (control === "power") this.switchPower();
      if (control === "choose" && this.open) this.choose(index);
    });
  }

  /** What of the goal is still to be said, driven there: why, once parked, and until when, once they're out. */
  private goalWaits: "car" | "radio" | null = null;

  /** Parked, and the picture's back: why they're there, said beside them. */
  arrived() {
    if (this.goalWaits !== "car") return;
    this.goalWaits = "radio";
    if (!this.isIntroSkipped) this.receive({ line: this.dispatch.goal("car"), linger: 1.5 });
  }

  /** Out of the car: until when, over the radio now, the first thing on it. */
  gotOut() {
    const waited = this.goalWaits;
    if (waited === null) return;
    this.goalWaits = null;
    // Out before a word of it was said beside them: all of it on the radio.
    this.world.clock.after(1.8, () => this.isIntroSkipped || this.receive({ line: `${CALL_SIGN}. ${this.dispatch.goal(waited === "car" ? "all" : "radio")}` }));
  }

  /** The player hears their own heart, as dispatch does, and then the door can be opened. */
  private micCheck() {
    const { clock, frontDoor } = this.world;
    this.inCall = true;
    const heard = () => this.hearHeart((counted) => this.receive({ line: this.dispatch.micHeard(counted), softly: true, ended: () => {
      frontDoor.unlocked = true;
      this.busyUntil = this.now + CHECK_PAUSE + 0.1;
      // Driven there, the rest waits till they've pulled up (`arrived`, `gotOut`).
      if (this.beside) return void (this.goalWaits = "car");
      clock.after(CHECK_PAUSE, () => this.isIntroSkipped || this.receive({ line: this.dispatch.goal(), linger: 2.5 }));
    } }));
    this.busyUntil = this.now + CHECK_PAUSE + 0.1;
    clock.after(CHECK_PAUSE, () => this.isIntroSkipped || this.receive({ line: this.dispatch.micCheck(), softly: true, ended: heard }));
  }

  /**
   * What dispatch had come to believe and promised, for a visit left in the middle (`kept.ts`, notes/play.md): the tells
   * it has put right and giving the time, how far it has let on it's unsure of them, what of the file they've been told.
   */
  keep() {
    return {
      givesTime: this.givesTime,
      mended: [...this.mended],
      saidUnsure: this.saidUnsure,
      unsureAt: Number.isFinite(this.unsureAt) ? this.unsureAt : null,
      isUnsureUnheard: this.isUnsureUnheard,
      hasToldEnd: this.hasToldEnd,
      cluesTold: this.cluesTold,
      cluesAllowed: this.cluesAllowed,
      told: [...this.told],
      powerUsed: this.powerUsed,
      hasToldOut: this.hasToldOut,
      ordersGiven: this.ordersGiven,
      relief: this.relief.keep(this.now),
      dispatch: this.dispatch.keep(this.world.notebook.entries),
    };
  }

  restore(kept: ReturnType<Walkie["keep"]>, earlier: number) {
    this.givesTime = kept.givesTime === true;
    for (const tell of kept.mended ?? []) if (tell === "click" || tell === "carrier" || tell === "channel") this.mended.add(tell);
    this.saidUnsure = kept.saidUnsure ?? 0;
    if (typeof kept.unsureAt === "number") this.unsureAt = kept.unsureAt - earlier;
    this.isUnsureUnheard = kept.isUnsureUnheard === true;
    this.hasToldEnd = kept.hasToldEnd === true;
    this.cluesTold = kept.cluesTold ?? 0;
    this.cluesAllowed = Math.max(this.cluesAllowed, kept.cluesAllowed ?? 0);
    this.told.push(...(kept.told ?? []).filter((t) => typeof t === "string"));
    this.powerUsed = kept.powerUsed === true;
    this.hasToldOut = kept.hasToldOut === true;
    this.ordersGiven = kept.ordersGiven ?? 0;
    this.relief.restore(kept.relief, this.now);
    if (kept.dispatch) this.dispatch.restore(kept.dispatch, this.world.notebook.entries);
  }

  /** The opening was skipped, so there's nothing to drive them there through (`ride.ts`). */
  get wasIntroSkipped() {
    return this.isIntroSkipped;
  }

  /** For testing: the opening, the mic check and what they're there for are all left unsaid, and the door is open to them. */
  skipIntro() {
    if (this.isIntroSkipped || this.world.frontDoor.unlocked) return;
    this.isIntroSkipped = true;
    this.isOpening = this.inCall = false;
    this.callId++;
    this.stopHearing();
    const { speech } = this;
    this.speech = null;
    speech?.cutStatic();
    this.lineId++;
    this.line.classList.remove("show");
    this.busyUntil = this.receivingUntil = this.now;
    this.world.frontDoor.unlocked = true;
  }

  /** A few beats of their own heart over the open line, as dispatch hears it, and any other that's there. */
  private hearHeart(then: (bpm: number) => void, second: Imitation | null = null) {
    const { audio, clock, heart } = this.world;
    const { bpm, strength } = heart.pulse;
    const id = this.callId;
    const heartId = ++this.heartId;
    const isOn = () => heartId === this.heartId;
    const line = audio.openLine();
    line.waver(this.interference);
    heart.hushed = this.isTaping = this.isHearing = true;
    let at = CHECK_PAUSE;
    for (let i = 0; i < CHECK_BEATS; i++) {
      clock.after(at, () => isOn() && this.tapeBeat(strength));
      clock.after(at + SECOND_THUMP, () => isOn() && this.tapeBeat(0.65 * strength));
      at += (60 / bpm) * (0.95 + 0.1 * Math.random());
    }
    if (second) {
      let late = CHECK_PAUSE + SECOND_HEART_LATE;
      for (let i = 0; late < at; i++) {
        for (const thump of second.thumps(i)) clock.after(late + thump, () => isOn() && this.isTaping && audio.tapeBeat(SECOND_HEART));
        late += second.gap(i);
      }
    }
    const counted = Math.round((60 * CHECK_BEATS) / (at - CHECK_PAUSE));
    this.busyUntil = this.now + at + 0.1;
    clock.after(at, () => {
      line.close();
      if (!isOn()) return;
      this.stopHearing();
      if (id === this.callId && !this.signedOff) then(counted);
    });
  }

  private stopHearing() {
    if (!this.isHearing) return;
    this.heartId++;
    this.isTaping = this.isHearing = false;
    // The readback has its own use for it.
    if (!this.signedOff && !this.world.lost.isOn) this.world.heart.hushed = false;
  }

  /** They say the call just made wasn't theirs. Dispatch listens for the heart that would have been under it. */
  private checkLive(live: NonNullable<Walkie["live"]>) {
    // They can ask once more, if their heart or their feet were in the way.
    live.until = this.now + CHALLENGED_FOR + LIVE_FOR / 2;
    this.world.deniableUntil = 0;
    this.denyUntil = 0;
    this.challenge(() => this.caughtLive(live.call), this.dispatch.liveCheck(!this.world.log.learned));
  }

  /** It's them, here, so what called from there wasn't. Struck as it would be off the tape, with the house still listening. */
  private caughtLive(call: Call) {
    const { audio, claim, clock, hold, log } = this.world;
    const line = log.lineFor(call);
    this.live = null;
    if (line.struck || this.signedOff) return;
    const isFirst = !log.learned;
    line.struck = line.heard = line.passed = true;
    learned();
    if (line.imitated) remember(HEARD_IMITATION, ["true"]);
    log.learned = true;
    hold.add("caught");
    if (log.missing.length === 0) hold.complete();
    claim.disowned();
    this.isTalkedFor = false;
    this.ghost.agitation = Math.min(1, this.ghost.agitation + FOUND_OUT);
    const carried = call.forged?.carried;
    if (carried && carried.text === line.text) this.world.statement.strike(carried);
    const after = () => {
      this.busyUntil = this.now + CHECK_PAUSE + 0.1;
      clock.after(CHECK_PAUSE, () => {
        if (this.signedOff) return;
        if (isFirst) return this.receive({ line: this.dispatch.liveTaught(), linger: 2 });
        this.confide();
      });
    };
    this.receive({
      // Where it really was: the log may have it from their own room by now (`Testimony.asLogged`). A forged one is from where
      // it said, which is somewhere they weren't.
      line: this.dispatch.liveCaught(call.forged ? this.world.testimony.asLogged(call).from : call.room.name),
      ended: () => {
        if (this.signedOff) return;
        answerCaught(this.world, call);
        const { seconds } = audio.lineVoice(1.6, call.words, slipsOf(line, this.world));
        this.busyUntil = this.now + seconds + 0.3;
        clock.after(seconds + 0.2, () => this.signedOff || this.receive({ line: `"${call.words}"`, speaker: "Your voice, still on the channel", linger: 1.6, ended: after }));
      },
    });
  }

  /**
   * The further the house has hold of them, the less dispatch takes their word for who they are, but only with something in their
   * name they can't square. A clean log has earned their trust.
   */
  private doubts({ wantsProof }: Choice) {
    const { claim, hold, player } = this.world;
    const wavers = claim.level > WAVERS_ABOVE ? claim.level : 0;
    // Nothing in their name left to doubt: a heart they couldn't steady earlier no longer counts against them.
    if (claim.level <= 0) this.isUnsure = false;
    if (!wantsProof || (hold.stage < 2 && wavers === 0) || claim.level <= 0 || !this.world.isIndoors(player.position)) return false;
    return this.isUnsure || (this.now > this.sureUntil && Math.random() < Math.max(wavers, hold.stage < 2 ? 0 : CHALLENGE_CHANCE));
  }

  /** They only do as they're asked once they've heard that it's the player: still or crouched, calm, and alone. */
  private challenge(proven: () => void, line = this.dispatch.challenge(this.isUnsure)) {
    const { ghost, dispatch } = this;
    const { claim, heart, testimony } = this.world;
    const check = () => {
      let moved = 0;
      this.watching = (dt) => (moved += this.isQuietForMic ? 0 : dt);
      const isRacing = heart.isScared && this.now - this.racingAt > RACING_FORGIVEN;
      const isNear = ghost.playerDistance < SECOND_HEART_WITHIN && testimony.heartKnown >= SECOND_HEART_KNOWN;
      this.hearHeart((bpm) => {
        this.watching = null;
        const why = moved > LISTEN_FOR * MAX_MOVING ? "moving" : isRacing ? "racing" : isNear ? "two" : null;
        this.isUnsure = why !== null;
        if (why === "racing") {
          // Not a refusal to be left with: dispatch talks them down there and then.
          this.racingAt = this.now;
          // Somewhere in the house, it was listening to that too.
          this.world.taken.racing();
          // Already on the line, or only just off it, they stay with what they have.
          return this.receive({ line: dispatch.cantBeSure(why), softly: true, ended: () => this.canKeepCompany && this.keepCompany() });
        }
        if (why) return this.receive({ line: dispatch.cantBeSure(why), softly: true });
        claim.proven();
        // They'd have to say it again before they'd believe anybody else.
        this.saidUnsure = Math.min(this.saidUnsure, 1);
        this.isUnsureUnheard = false;
        this.sureUntil = this.now + SURE_FOR;
        this.receive({ line: dispatch.itsYou(bpm), softly: true, ended: proven });
      }, isNear ? imitationOf(testimony.heartKnown) : null);
    };
    this.receive({ line, softly: true, ended: check });
  }

  /**
   * How badly the ghost is getting into the signal (2026-12-05). It was its being within 4 m, always, so the radio held out was
   * a meter of how near it was. Now it's what it's doing with the radio: until it has their voice it leans in to a radio in
   * use, from as far as it would hear one; once it has it, it doesn't need to, and the static comes with what it does, from
   * anywhere, saying nothing of where. Keeping still to listen, it's clean, however near.
   */
  get interference() {
    return this.jamming(this.isInUse);
  }

  /** As `interference`, for a set on the same channel that's in use of its own (a guest's, `pursuit.ts`). */
  interferenceWith(inUse: boolean) {
    return this.jamming(inUse || this.isInUse);
  }

  /** Something's going out or coming in, or about to. Holding it out isn't using it. */
  private get isInUse() {
    return this.isTalking || this.inCall || this.isBusy || this.isTaping || this.now < this.sendingUntil || this.now < this.receivingUntil || this.now < this.chatterUntil || this.now < this.companyUntil;
  }

  /** What something coming in gets: it puts the radio in use, though it isn't marked so until it's begun. */
  private get incoming() {
    return this.jamming(true);
  }

  private jamming(inUse: boolean) {
    const { ghost } = this;
    // It's listening.
    if (this.signedOff || this.world.reading.isOn || ghost.isAtRest) return 0;
    if (ghost.manifested) return 1;
    if (ghost.isListening) return 0;
    if (this.world.taken.has("voice")) {
      const since = this.now - ghost.stirredAt;
      return since < STIRS_FOR ? (1 - since / STIRS_FOR) * (0.5 + 0.5 * ghost.agitation) : 0;
    }
    if (!inUse) return 0;
    const near = Math.min(1, Math.max(0, (LEANS_IN_FROM - ghost.playerDistance) / (LEANS_IN_FROM - 2)));
    const jam = near * (0.5 + 0.5 * ghost.agitation);
    // In bursts: each a little off the last, so they can't be counted on.
    const t = this.now + 1.7 * Math.sin(this.now * 0.37);
    return (t % BURST_EVERY) < BURST_FOR ? jam : jam * BETWEEN_BURSTS;
  }

  update(dt: number) {
    this.dispatch.update(dt);
    this.updateReaction();
    this.updateSpeech();
    this.updateTalk();
    this.updateListening(dt);
    this.watching?.(dt);
    this.updateCompany();
    this.updateLife();
    this.updateAway();
    this.updateRelief();
    this.updateOff(dt);
    this.updateWondering();
    this.updateStapler();
    this.updateOrder(dt);
    this.updateTelling();
    this.updateChatter();
    this.tape?.update();
    this.updateOffer();
    if (this.now >= this.nextContact && this.isCalm && !this.signedOff) {
      // There's nothing to ask about until they've gone in.
      if (this.world.player.enteredAt === null) this.nextContact = this.now + contactDelay();
      else this.makeContact();
    }
    if (this.asking) this.renderAsking(this.asking);
    else if (this.open) {
      this.render();
      this.hiss();
    }
    this.updateHandset(dt);
  }

  private updateHandset(dt: number) {
    const { player, heart } = this.world;
    if (this.inCall && !this.isBusy && this.now > this.busyUntil + 0.6) this.inCall = false;
    // Up in the hand it's near and clear; at the belt it's muffled, and the room has more of it.
    this.world.audio.holdWalkie(this.isInHand || this.isTaping);
    const flashlight = player.flashlightOn ? 0.4 * player.flicker.level : 0;
    this.handset.update(dt, {
      up: this.isInHand,
      off: this.isOff,
      sending: this.now < this.sendingUntil || this.listening !== null,
      receiving: this.now < this.receivingUntil,
      interference: this.interference,
      // Their own heart pounding drowns it out, light and all.
      beat: this.isTaping && (heart.hushed || heart.intensity < HEART_IN_THE_WAY) ? this.now < this.beatUntil : null,
      pulse: !heart.hushed && heart.isThumping,
      clock: this.world.clock.timeOfNight(),
      tremor: heart.tremor(3),
      walk: player.walk,
      light: Math.min(1, flashlight + (player.room.lit ? 0.6 * player.room.flicker.level : 0)),
    });
  }

  private get now() {
    return this.world.clock.time;
  }

  /** Dispatch would stay on the line if asked: not on it already, and not only just off it (`companyReady` is past both). */
  get canKeepCompany() {
    return this.now >= this.companyReady;
  }

  /** The player is holding it up. */
  get isInHand() {
    // Beside them in the car, dispatch isn't talked to through it, and going home it's put away.
    return this.open || ((this.inCall || this.signedOff) && !this.beside) || this.keys !== null;
  }

  /** The player is in the middle of saying something into it. */
  get isTalking() {
    return this.talk !== null;
  }

  get isBusy() {
    return this.now < this.busyUntil || this.listening !== null || this.tape !== null;
  }

  /** Nobody's saying anything, or about to. */
  /** The ghost is on the air in somebody's voice. */
  get isImpersonating() {
    return this.now < this.impostorUntil;
  }

  /** On the air in a voice that isn't who it says, so a guest whose set is off still gets its words (`mirror.ts`). */
  get isSayingFalsely() {
    return this.speech?.reply.impostor === true;
  }

  get isFree() {
    return !this.isBusy && this.speech === null && this.keys === null && !this.signedOff;
  }

  /** Only in the house, and not while something's being played to them. */
  private switchPower() {
    const { audio, player, claim } = this.world;
    if (!this.world.isIndoors(player.position) || this.signedOff || this.tape || this.isTeaching) return;
    this.isOff = !this.isOff;
    // Still in hand if it was. Only T puts it away.
    if (this.open) this.render();
    // Its own knob, not the flashlight's switch.
    audio.radioKnob();
    if (this.isOff) return this.switchOff();
    const offFor = this.now - this.offSince;
    const { hasAnswered } = this;
    // Kept till dispatch is back to bring it up.
    if (!this.isAway) this.hasAnswered = false;
    this.nextContact = this.now + contactDelay();
    audio.squelch();
    this.world.makeNoise(player.position, SPEAKER_NOISE / 2);
    this.busyUntil = this.now + CHECK_PAUSE + 0.1;
    // Something that answered for them is always brought up, or they'd have no chance to say it wasn't them.
    if ((offFor < MISSED_THEM && !hasAnswered) || claim.isOpen || this.isAway) return;
    const heard = () => {
      if (!hasAnswered) return;
      this.denyUntil = this.now + DENY_WITHIN;
      this.isTalkedFor = true;
    };
    // Not over a voice that's still speaking in the house (it, or the telephone): when that's done.
    const welcome = () => {
      if (this.signedOff || this.world.claim.isOpen || this.isOff) return;
      if (this.speech || this.now < this.impostorUntil) return void this.world.clock.after(0.5, welcome);
      this.receive({ line: this.unprompted(this.dispatch.backOn(hasAnswered)), heard });
    };
    this.world.clock.after(CHECK_PAUSE, welcome);
  }

  /** Getting into a hiding place switches it off as R would, and leaves it in hand to switch back on. */
  hideWith() {
    if (this.isOff ? this.signedOff : !this.canSwitchPower) return;
    if (!this.isOff) this.switchPower();
    if (this.isOff && !this.open) {
      this.open = true;
      this.menu.hidden = false;
      this.render();
    }
  }

  /** It has been switched off for them. */
  beOff() {
    if (this.isOff) return;
    this.isOff = true;
    this.switchOff();
  }

  private switchOff() {
    this.callId++;
    this.stopHearing();
    // What's said in the house, the telephone too, isn't theirs to switch off.
    if (this.speech && !this.speech.reply.inHouse) {
      // What it wants comes last, so they haven't heard it (as in `choose`).
      this.forgetLure(this.speech.reply);
      this.cutOff(this.speech);
    }
    this.world.audio.cutWalkie();
    if (this.listening) this.stopListening(this.listening);
    this.reaction = this.unclear = this.watching = null;
    this.inCall = this.isTeaching = false;
    this.askedUntil = this.companyUntil = this.denyUntil = this.talkedDownUntil = 0;
    this.sendingUntil = this.receivingUntil = this.now;
    this.busyUntil = this.now;
    this.offSince = this.now;
    this.nextAnswer = this.now + between(ANSWERS_AFTER);
    // It has been heard, and needn't be heard out.
    this.finishSignOff();
  }

  private finishSignOff() {
    const { afterSignOff } = this;
    this.afterSignOff = null;
    afterSignOff?.();
  }

  /** Dispatch is asking for them, and they can't hear it. Something answers. */
  private updateOff(dt: number) {
    if (!this.isOff) return;
    const { claim, player } = this.world;
    claim.wentSilent(dt);
    if (this.howUnsure > this.saidUnsure && !this.isAway && !claim.isOpen && this.now >= this.unsureAt + UNSURE_AGAIN) {
      this.saidUnsure++;
      this.unsureAt = this.now;
      this.isUnsureUnheard = true;
    }
    if (this.now < this.nextAnswer || this.isBusy || this.isAway || claim.isOpen || this.now < this.impostorUntil || !this.ghost.canAnswerForThem) return;
    this.nextAnswer = this.now + between(ANSWERS_AGAIN);
    this.hasAnswered = true;
    claim.answeredForThem();
    const where = player.hiding && Math.random() < SAYS_WHERE ? player.room : null;
    this.sayInHouse(this.dispatch.answering(where));
    // Having said so, it knows.
    if (where) this.world.clock.after(3, () => player.hiding && this.ghost.tryTo("search"));
  }

  /** The ghost, in the player's voice, from where it is. Only if they'd hear it, or have to. */
  private sayInHouse(line: string, { always = false, ended }: { always?: boolean; ended?: () => void } = {}) {
    if (!always && !this.world.canHear(this.ghost.head, VOICE_CARRIES, false)) return;
    this.receive({ line: sentence(line), speaker: IN_THE_HOUSE, impostor: true, inHouse: true, ended });
  }

  /** Dispatch listens for them moving about, and somebody hidden doesn't. */
  private updateWondering() {
    const { hiding } = this.world.player;
    if (!hiding) {
      this.wondersAt = null;
      return;
    }
    if (this.wondersAt === null) {
      this.wondersAt = this.now + between(WONDERS_AFTER);
      this.hasWondered = Math.random() > WONDERS;
    }
    if (this.hasWondered || this.now < this.wondersAt || this.isOff || this.isBusy || this.isAway || this.signedOff || this.world.claim.isOpen || this.now < this.companyUntil || this.now < this.impostorUntil) return;
    this.hasWondered = true;
    this.receive({ line: this.unprompted(this.dispatch.wentStill()) });
  }

  /**
   * The desk's own business, once in a while (`gags.ts`), at the worst time: it's looking for them, near, and they've gone still
   * or hidden with the set on. Said out loud like anything else from the speaker, so it's heard (`SPEAKER_IN_SILENCE`).
   */
  private updateStapler() {
    const { search } = this.ghost;
    const { player, heart, claim } = this.world;
    if (!search || search.scareIn !== null || this.ghost.playerDistance > STAPLER_NEAR || !(player.hiding?.isIn || heart.isStill)) return;
    // Marsh's own business, in the car: county has none of it.
    if (this.isOff || !this.isFree || this.isAway || this.relief.isCounty || claim.isOpen || this.now < this.impostorUntil || this.now < this.chatterUntil || !may("stapler")) return;
    happened("stapler");
    this.receive({ line: this.unprompted(this.dispatch.stapler()) });
  }

  /** Dispatch has left the radio. Nobody answers, or nobody who should. */
  get isAway() {
    return this.awayUntil > 0;
  }

  get isSignedOff() {
    return this.signedOff;
  }

  /** When dispatch, or whoever had the channel, was last cut off before the end: what they were saying wasn't heard through. */
  lastCutAt = -Infinity;

  /** It's really them talking. */
  get isDispatchTalking() {
    return this.speech !== null && !this.speech.reply.impostor && !this.speech.reply.speaker;
  }

  /** It's really them talking, and coming through: not lost to static. */
  get isDispatchHeard() {
    return this.isDispatchTalking && !this.speech!.lost;
  }

  /** It's really Marsh talking, out in the car, and not the county desk. */
  get isMarshTalking() {
    return this.isDispatchTalking && !this.relief.isCounty;
  }

  private get isAsked() {
    return this.now < this.askedUntil;
  }

  /** Nothing is happening that dispatch would talk over. */
  private get isCalm() {
    const { notebook, heart } = this.world;
    const last = notebook.noticed.at(-1);
    const quiet = !notebook.isWriting && this.now - (last?.time ?? -Infinity) > CALM_AFTER;
    return quiet && !this.isBusy && !this.world.reading.isOn && !this.isAway && !this.isOff && !this.world.claim.isOpen && this.now > this.impostorUntil && !this.ghost.manifested && !heart.isScared && this.now > this.companyUntil && this.now > this.chatterUntil;
  }

  /** Now and then another car on the channel, and dispatch answering them, while nothing else is going on. */
  private updateChatter() {
    if (this.now < this.nextChatter) return;
    const stage = this.world.hold.stage;
    this.nextChatter = this.now + between(CHATTER_EVERY) * (1 + stage);
    const { audio, heart, reading } = this.world;
    const isFree = !this.isBusy && !this.speech && !this.talk && !this.inCall && !this.signedOff && !this.isOff && !this.tape && this.now >= this.companyUntil && !this.isAsked && !this.world.claim.isOpen;
    if (stage === 3 || !isFree || reading.isOn || heart.isScared || this.ghost.manifested || this.now < this.impostorUntil + 5) return;
    const [unit, call, answer] = this.nextSaga() ?? this.anyChatter();
    const id = this.callId;
    const reply = () => {
      // Away from the radio, nobody answers them either.
      // Nor when dispatch talked over them (`receiveNow` lets go of it).
      if (!answer || id !== this.callId || (call && !this.chatter) || this.isOff || this.isAway || this.speech || this.talk || this.world.hold.stage === 3 || heart.isScared) return void (this.chatter = null);
      this.chatter = audio.chatterReply(answer, this.relief.desk);
      if (this.chatter) this.chatterUntil = this.now + this.chatter.seconds + 1;
    };
    if (unit < 0 || !call) return reply();
    this.chatter = audio.chatter(call, unit, FAINT[unit], this.incoming, this.incoming >= CANT_HEAR);
    this.chatterUntil = this.now + this.chatter.seconds + 3;
    // What's turned up loud on the radio gets heard.
    this.world.makeNoise(this.world.player.position, SPEAKER_NOISE * 0.6);
    this.world.clock.after(this.chatter.seconds + 0.4 + 0.6 * Math.random(), reply);
  }

  private anyChatter() {
    let n = Math.floor(Math.random() * CHATTER.length);
    if (n === this.lastChatter) n = (n + 1) % CHATTER.length;
    this.lastChatter = n;
    return CHATTER[n];
  }

  /** The next of another car's night, if this visit has one going and it's its turn. */
  private nextSaga() {
    if (!this.saga) {
      if (!may("saga")) return null;
      happened("saga");
      this.saga = { calls: SAGAS[Math.floor(Math.random() * SAGAS.length)], next: 0 };
    } else if (Math.random() > SAGA_NEXT) return null;
    return this.saga.calls[this.saga.next++] ?? null;
  }

  /** R would do something. */
  get canSwitchPower() {
    // A guest's own radio is `guestRadio.ts`: this one is nobody's in their game.
    return !this.signedOff && !this.tape && !this.isTeaching && !this.keys && together.role !== "guest";
  }

  private toggle() {
    this.open = !this.open;
    this.menu.hidden = !this.open;
    if (this.open) {
      this.world.audio.squelch();
      this.render();
    }
  }

  private render() {
    if (this.isOff) {
      this.choices = [];
      this.choicesAt = -Infinity;
      const off = `${CALL_SIGN}, off\n\n${controls.label("power")}  Switch on\n${controls.label("radio")}  Put away`;
      if (this.menu.textContent !== off) this.menu.textContent = off;
      return;
    }
    // Worked out a few times a second, not every frame, unless what's asked of them has just changed.
    const state = `${this.isBusy} ${this.isAsked} ${this.isAway} ${this.world.claim.isOpen}`;
    if (this.now >= this.choicesAt + RECHOOSE || state !== this.choicesFor) {
      this.choices = this.isBusy ? [] : this.available();
      this.choicesAt = this.now;
      this.choicesFor = state;
    }
    const { isOpen } = this.world.claim;
    const order = this.order && !this.orderDone && !isOpen ? `Dispatch wants:\n${this.order.line}\n\n` : "";
    const heading = this.isBusy || this.now < this.seemsBusyUntil ? "Channel busy" : isOpen ? "Dispatch thinks you're leaving" : this.isAway ? "Dispatch is away from the radio" : this.isAsked ? `Dispatch asked:\n"${this.question}"\n\nYour answer:` : this.choices.length > 0 ? "Call dispatch:" : "Nothing to ask for just now";
    const list = this.isBusy || this.now < this.seemsBusyUntil ? "" : numbered(this.choices.map((c) => c.label));
    const signal = this.interference > CANT_SEND ? "no signal" : this.interference > CRACKLES ? "weak signal" : "good signal";
    const text = `${CALL_SIGN}, ${signal}\n\n${this.isAsked && !isOpen ? "" : order}${heading}\n${list}\n\n${controls.label("radio")}  Put away`;
    if (this.menu.textContent !== text) this.menu.textContent = text;
  }

  /** Static while holding the radio out, so a bad signal can be heard as well as read. */
  private hiss() {
    if (this.isOff || this.interference <= CRACKLES || this.isBusy || this.now < this.nextHiss) return;
    // 3 dB under the static of a call (both 2 dB down): it's only the ghost at the set, and it came every second.
    this.world.audio.dispatchNoise(1.2, this.interference, false, 0.56);
    this.nextHiss = this.now + 1;
  }

  private available(): Choice[] {
    const choices: Choice[] = [];
    const { unclear } = this;
    if (unclear) {
      const say = () => this.speak("say again", ["Say again, dispatch?", "You broke up. Repeat that?", "Didn't catch that. One more time."], ["Say again. Say again!", "I lost you. Dispatch?", "What? What did you say?"]);
      choices.push({ label: SAY_AGAIN, say, send: () => this.receive(unclear) });
    }
    if (this.world.claim.isOpen) return [...choices, this.contest()];
    if (this.isAway) return [this.callAnyway()];
    return [...choices, ...this.forOthers(), ...(this.isAsked ? [...this.answers(), ...this.help()] : this.calls().slice(0, Math.max(MOST_CALLS, this.world.reading.isOffered ? this.world.reading.acts.length : 0)))];
  }

  /** Playing together, what the other officer on the channel makes worth calling about (`channel.ts`). */
  forOthers: () => Choice[] = () => [];

  /**
   * Something for everyone on the channel, said as soon as nothing else is: false if it can't be now. Playing together, the
   * other officer's calls and what dispatch says back to them go out this way (`channel.ts`).
   */
  air(reply: Reply) {
    // What the ghost says comes out of a set that's off, and out of one nobody's at the desk for.
    // Away, nobody's at the desk, but the other officers on the channel still get through.
    if ((this.isOff && !reply.impostor) || !this.isFree || this.listening || (this.isAway && !reply.impostor && !reply.speaker) || this.now < this.impostorUntil) return false;
    this.receive(reply);
    return true;
  }

  /** To dispatch they're on their way out, so this is all they can call about. */
  private contest(): Choice {
    return {
      label: "say I'm still inside",
      say: () => this.speak("contest", ["Dispatch, that wasn't me. I'm still in here.", "I haven't signed off. I'm still inside.", "Don't let it out. That's not me."], ["That wasn't me! I'm still in here!", "I'm still inside. Dispatch, I'm still inside!", "It's not me. Don't close it. It's not me!"]),
      send: () => {
        const proven = () => this.world.claim.beat() && this.receive({ line: this.dispatch.restored(), linger: 1.5 });
        this.challenge(proven, this.dispatch.stillThere(this.isUnsure));
      },
    };
  }

  /** Nobody's there. Something may answer. */
  private callAnyway(): Choice {
    return {
      label: "call anyway",
      say: () => this.speak("call anyway", ["Dispatch? You back yet?", "Anybody there?", "Dispatch, 12. Pick up."], ["Dispatch? Please. Pick up.", "Is anybody there?", "Come back. Dispatch, come back."]),
      send: () => this.comeBack(),
    };
  }

  private unanswered() {
    this.busyUntil = this.now;
    if (this.ghost.answerForDispatch()) return;
    this.busyUntil = this.now + UNANSWERED;
    this.world.audio.dispatchNoise(UNANSWERED, 0.35);
  }

  private goAway() {
    this.awayUntil = this.now + AWAY_FOR[0] + Math.random() * (AWAY_FOR[1] - AWAY_FOR[0]);
    this.awayReady = this.awayUntil + CALLED_AWAY_GAP;
    this.hasMessage = false;
  }

  /** What a frightened player needs is never kept from them for long. */
  private updateAway() {
    if (!this.isAway) return;
    if (this.isOff) {
      // Back, with nobody to tell. A name they were running can be asked for again.
      if (this.now >= this.awayUntil) {
        this.awayUntil = 0;
        this.world.names?.dropRunning();
      }
      return;
    }
    if (this.isNeeded) this.awayUntil = Math.min(this.awayUntil, this.now + BACK_WITHIN);
    if (this.now >= this.awayUntil && !this.isBusy && this.now > this.impostorUntil && !this.signedOff) this.comeBack();
  }

  /** Somebody else on the channel needs them (`channel.ts`): back within seconds, as for a frightened host. */
  hurryBack() {
    if (this.isAway) this.awayUntil = Math.min(this.awayUntil, this.now + BACK_WITHIN);
  }

  private get isNeeded() {
    return this.world.heart.isScared || this.now < this.ghost.holdingExitUntil;
  }

  /** There's something said for them to deny. What was said while the radio was off has to have been denied by then. */
  private mayDeny() {
    if (this.now >= this.denyUntil) this.isTalkedFor = false;
    this.denyUntil = this.now + DENY_WITHIN;
  }

  private comeBack() {
    const { hasMessage } = this;
    this.awayUntil = 0;
    const { isNeeded } = this;
    const heard = () => {
      // Needed, they don't mention it.
      if (hasMessage && !isNeeded) this.mayDeny();
      if (this.now < this.doubtUntil) return;
      this.doubtUntil = this.now + DOUBT_WITHIN;
      this.wasImpostor = false;
    };
    // Back from running a name, with it.
    const { names } = this.world;
    const running = names?.running;
    if (names && running) return this.receive({ line: this.unprompted(`${CALL_SIGN}. ${names.answer(running)}`), heard, linger: 2 });
    this.receive({ line: this.unprompted(this.dispatch.back(isNeeded, hasMessage)), heard });
  }

  /**
   * County taking the channel from Marsh, once, on the nights it does: when it's quiet, never with the house holding them. Marsh
   * says so first, in their own voice, then the county desk comes on. Marsh is back when county's time is up, or at once when
   * the house takes hold, with nothing else going on.
   */
  private updateRelief() {
    const { relief } = this;
    const { player, hold } = this.world;
    if (relief.stage === "before") {
      if (relief.after === null || player.enteredAt === null || this.now - player.enteredAt < relief.after) return;
      if (hold.stage === 3 || !this.isCalm || this.speech || this.talk || this.signedOff) return;
      relief.stage = "handing";
      // Once Marsh has said it all: `heard` is as it starts, and county coming on then would cut them off.
      const handing: Reply = { line: this.unprompted(vary("marsh hands", HANDING)) };
      handing.ended = () => {
        this.handing = null;
        this.countyAt = this.now + COUNTY_AFTER;
      };
      this.handing = handing;
      this.receive(this.handing);
      return;
    }
    if (relief.stage === "handing") {
      // Cut off by something else, or never heard with the set off: county's on all the same.
      if (this.handing && this.speech?.reply !== this.handing) {
        this.handing = null;
        this.countyAt = this.now;
      }
      // Not over anything that started in the moment between: their call, or the ghost on the air.
      if (!this.handing && this.now >= this.countyAt && !this.signedOff && (this.isOff || (this.isFree && !this.talk && !this.listening && this.now >= this.impostorUntil))) this.countyTakes();
      return;
    }
    if (relief.stage !== "county" || (this.now < relief.backAt && hold.stage < 3)) return;
    if (this.speech || this.talk || this.isBusy || this.listening || this.isAway || this.isOff || this.now < this.impostorUntil || this.signedOff || this.world.claim.isOpen) return;
    relief.stage = "back";
    relief.desk = "marsh";
    relief.asMarsh = false;
    this.receive({ line: this.unprompted(vary("marsh back", BACK)) });
  }

  private countyTakes() {
    const { relief } = this;
    if (relief.stage !== "handing") return;
    this.handing = null;
    relief.stage = "county";
    relief.desk = "county";
    relief.backAt = this.now + Relief.keeps();
    this.receive({ line: this.unprompted(vary("county takes", TAKING)) });
  }

  /** Anything dispatch starts saying themselves. Once the ghost has been caught as them, it opens with the time, as they promised. */
  unprompted(line: string) {
    return this.givesTime ? `${this.world.clock.timeOfNight()}. ${line}` : line;
  }

  /** What's never kept from a frightened player, even by a question. */
  private help() {
    if (this.now < this.ghost.holdingExitUntil && this.ghost.holdingExitUntil !== this.talkedDownFrom) return this.situational();
    return this.world.heart.isScared && this.now >= this.companyReady ? [this.company()] : [];
  }

  /** Only what would do something now: whatever's pressing, somebody to listen or to stay, and something to hear. */
  private calls(): Choice[] {
    const { claim, heart, log } = this.world;
    const isScared = heart.isScared || heart.nerves > 0.5;
    const canCompany = this.now >= this.companyReady;
    const choices = this.situational();
    const clear = this.callClear();
    if (clear && choices.length === 0) choices.push(clear);
    const run = this.runName();
    if (run && choices.length < MOST_CALLS - 1) choices.push(run);
    const welfare = this.askCaller() ?? this.noSign();
    if (welfare && choices.length < MOST_CALLS - 1) choices.push(welfare);
    if (claim.level > UNSURE_ABOVE[0] && this.now > this.sureUntil) choices.push(this.prove());
    if (isScared && canCompany) choices.push(this.company());
    else if (this.now >= this.listenReady) choices.push(this.listenIn());
    // Only while the car's in sight, so it would do something.
    if (this.now >= this.flashReady && !this.world.car.isOut && this.seesCar) choices.push(this.flashLights());
    if (!log.isClosed && log.hasNew && this.now >= (this.logOffered ? this.logReady : Math.max(this.logReady, this.askReady))) choices.push(this.myLog());
    else if (this.cluesTold < Math.min(this.cluesAllowed, this.dispatch.clueCount)) choices.push(this.checkFile());
    if (choices.length < MOST_CALLS) choices.push(...this.lookUp());
    return choices.length > 0 || !canCompany ? choices : [this.company()];
  }

  /**
   * In the motel, a room they've been through, to report to dispatch: they say they're done with it, dispatch asks what's in
   * there, and what they answer goes on the sheet (`MotelCase.report`, 2026-12-07). It was yes or no, and too easy.
   */
  private callClear(): Choice | null {
    const { world, dispatch } = this;
    const { motelCase, player } = world;
    // What's on the sheet is what the door they came in by says.
    const room = world.saysOnDoor(player.room);
    if (!motelCase || !world.isIndoors(player.position) || !motelCase.toClear.includes(room) || motelCase.hasReported(room) || dispatch.timeIn(player.room) < CLEAR_AFTER) return null;
    return {
      label: `report ${the(room.name)}`,
      wantsProof: true,
      say: () => this.speak("say done in", [`Dispatch, I'm done in ${the(room.name)}.`, `${The(room.name)}, dispatch. I've been through it.`, `Through ${the(room.name)}. Ready to report.`], [`${The(room.name)}. I'm done in ${the(room.name)}.`, `Dispatch. ${The(room.name)}. Are you there?`]),
      send: () => {
        // The room they're in, whatever its door says: it's theirs to have looked through.
        const [unlooked] = motelCase.unlooked(player.room);
        if (unlooked) return this.receive({ line: motelCase.askLooked(room, unlooked) });
        const question = vary("ask report", [`Go ahead. What have you got in ${the(room.name)}?`, `Copy. And? What's ${the(room.name)} like?`, `${The(room.name)}. Tell me what you've got.`]);
        this.receive({
          line: question,
          heard: () => {
            this.reporting = room;
            this.question = question;
            this.askedUntil = this.now + speakingTime(question) + ANSWER_WITHIN;
          },
        });
      },
    };
  }

  /** The answers to what's in a room they've reported (`callClear`), one for each kind of room. */
  private reports(room: Room): Choice[] {
    const motelCase = this.world.motelCase!;
    const name = room.name;
    const said: Record<RoomState, { label: string; calm: string[]; scared: string[] }> = {
      shut: { label: "Shut up. Nobody's been in", calm: [`Nobody's been in. Dust on everything, bed's bare.`, `Shut up. Cold. Nobody's been in ${the(name)} in years.`], scared: ["Nothing. Nobody. Just dust.", "Nobody. There's nobody in it."] },
      broken: { label: "Somebody's broken in", calm: ["Somebody's forced their way in. Drawers out. They're gone now.", "Broken into. Window catch is bent. Nobody there now."], scared: ["Somebody broke in. They're gone. I think they're gone."] },
      staying: { label: "Somebody's sleeping in there", calm: ["Somebody's been sleeping in there. The bedding's still warm.", "Somebody's living in it. There's food. It's warm."], scared: ["It's warm. Somebody was just in there."] },
      kept: { label: "Made up, like a guest's still in it", calm: ["It's made up. Like somebody's still checked in. And it's cold.", "Somebody's things, laid out. Bed made. Ice cold in there."], scared: ["It's made up for somebody. It's so cold in there."] },
    };
    return (Object.keys(said) as RoomState[]).map((as) => ({
      label: said[as].label,
      say: () => this.speak(`report ${as}`, said[as].calm, said[as].scared),
      send: () => {
        this.reporting = null;
        motelCase.report(room, as);
        this.receive({ line: motelCase.copyReport(room, as) });
      },
    }));
  }

  /**
   * A name off a card or a notice they've read, for dispatch to run on the terminal in the car. They're off the radio while
   * they do, at the screen, which is when the ghost can answer for them.
   */
  private runName(): Choice | null {
    const { names } = this.world;
    const stay = names && !names.running ? names.toRun[0] : undefined;
    if (!names || !stay) return null;
    const { surname } = stay;
    const when = names === this.world.motelCase ? `Stayed here in ${stay.year}.` : `Lived here in ${stay.year}.`;
    return {
      label: `run the name ${surname}`,
      wantsProof: true,
      say: () => this.speak("ask run", [`Can you run a name for me? ${surname}. ${names.readOn}`, `Run ${surname} for me. ${when}`, `I've got a name. ${surname}. What've you got on it?`], [`Run ${surname}. Please. Now.`, `${surname}. Who were they? Run it.`]),
      send: () => {
        const line = vary("run stand by", [`${surname}. Stand by, I'll have to pull it. Give me a minute.`, `Copy, ${surname}. Going to the records. Stay off the air till I'm back.`, `${surname}. Hold on, that's in the old files.`]);
        this.receive({
          line,
          heard: () => {
            names.run(stay);
            this.awayUntil = this.now + RUN_FOR[0] + Math.random() * (RUN_FOR[1] - RUN_FOR[0]);
            this.awayReady = this.awayUntil + CALLED_AWAY_GAP;
            this.hasMessage = false;
          },
        });
      },
    };
  }

  /** In the house, the call that sent them, played back: once, a while in. */
  private askCaller(): Choice | null {
    const { welfare, player, audio } = this.world;
    if (!welfare || welfare.askedCaller || this.world.clock.time - (player.enteredAt ?? Infinity) < ASK_CALLER_AFTER) return null;
    return {
      label: "ask who called it in",
      wantsProof: true,
      say: () => this.speak("ask caller", ["Who called this in, dispatch?", "Can you play me the call that sent me here?", "Who was it rang about this place?"], ["Who called this in? Who sent me here?", "Play me the call. Who rang?"]),
      send: () => {
        welfare.askedCaller = true;
        const words = sentence(welfare.callerWords(CALL_SIGN));
        // From the house, their own voice, or near it: the copy the log's fakes are, with its slips. Otherwise whoever rang.
        const slips = slipsFor(0.5);
        const fromHouse = welfare.origin === "house";
        this.receive({
          line: vary("caller play", ["Hang on. I'll play it you.", "Give me a second. Here it is, as it came in."]),
          ended: () =>
            this.receive({
              line: `"${words}"`,
              speaker: "On the tape",
              softly: true,
              voice: () => (fromHouse ? audio.tapeVoice(words, speakingTime(words), 0, slips) : audio.callerVoice(words, speakingTime(words), welfare.origin === "neighbour")),
              ended: () => this.receive({ line: welfare.traced(), linger: 2 }),
            }),
        });
      },
    };
  }

  /** In the house, once they've been about it: nobody by that name. Not once it's closed on a call of theirs. */
  private noSign(): Choice | null {
    const { welfare, rooms } = this.world;
    if (!welfare || welfare.saidNoSign || welfare.foundCall || rooms.filter((r) => this.dispatch.timeIn(r) > 0).length < NO_SIGN_AFTER) return null;
    const { name, surname } = welfare.subject;
    return {
      label: `report no sign of ${surname}`,
      wantsProof: true,
      say: () => this.speak("say no sign", [`No sign of ${name}. Nobody's lived here in years.`, `There's nobody here called ${surname}, dispatch. Not for a long time.`], [`${surname}'s not here. Nobody's here. Nobody alive.`]),
      send: () => {
        welfare.saidNoSign = true;
        // Said of one of its own, in its hearing: it's been told it isn't there.
        if (welfare.isItsOwn) this.ghost.rhythm.provoke(NO_SIGN_STIRS);
        this.receive({ line: welfare.noSign() });
      },
    };
  }

  private listenIn(): Choice {
    return {
      label: "listen in",
      wantsProof: true,
      say: () =>
        this.speak(
          "ask listen",
          ["Holding the mic open. Tell me what you pick up.", "Dispatch, listen in for a second. Is it just me in here?", "Can you hear anything on your end?", "I'm keying the mic. Anything besides me?", "Tell me that's nothing."],
          ["Dispatch. Listen. Please.", "Is there someone in here with me?", "Listen. Just listen.", "Tell me it's not close."],
        ),
      send: () => this.listen(),
    };
  }

  private checkFile(): Choice {
    return {
      label: "check the file",
      wantsProof: true,
      say: () =>
        this.speak(
          "ask file",
          isMotel ? ["What have you got on this address?", "Pull the file on this place for me.", "Anyone call about this place before?", "Dispatch, what's the history here?", "Who used to stay here?"] : ["What have you got on this address?", "Pull the file on this house for me.", "Anyone call about this place before?", "Dispatch, what's the history here?", "Who used to live here?"],
          ["What is this place?", "The file. What's in the file?", "What happened in here?"],
        ),
      send: () => {
        const index = this.cluesTold;
        // Only used up once it's actually heard.
        const line = this.dispatch.clue(index);
        const told = () => {
          this.cluesTold = index + 1;
          this.told.push(line);
        };
        this.receive(this.heardOut({ line }, told));
      },
    };
  }

  private myLog(): Choice {
    return {
      label: "play my log",
      say: () => this.speak("ask log", ["Play me my log.", "What have you got from me so far?", "Run my log back.", "Let me hear what I've called in."], ["Play it back. All of it.", "What have I been saying? Play it."]),
      send: () => this.playLog(),
    };
  }

  /** Dispatch is no longer sure, and they can settle it. */
  private prove(): Choice {
    return {
      label: "let them hear it's me",
      say: () => this.speak("prove", ["It's me. Listen, if you don't believe it.", "Open the mic. That's me. Count it.", "I'm standing still. Tell me whose that is."], ["It's me. It's me. Listen.", "That's my heart. That's mine."]),
      send: () => this.challenge(() => {}),
    };
  }

  /** They're looking toward the car, and there's nothing in the way but the invisible edge of the yard, which is past the fence. */
  private get seesCar() {
    const { player, car } = this.world;
    const at = car.cabinAt;
    return player.isFacing(at, SEES_CAR) && (player.blockerTo(at)?.mesh.name ?? YARD_EDGE) === YARD_EDGE;
  }

  /** Something they can see from where they are, that the ghost can't do for them. Never doubted: it's for comfort. */
  private flashLights(): Choice {
    return {
      label: "flash your lights",
      say: () => this.speak("ask flash", ["Flash your lights for me, dispatch.", "Give me your headlights. I want to see you.", "I'm at the window. Flash me."], ["Flash your lights. Please. I need to see you.", "Show me you're there. Lights.", "Your lights. Now. Please."]),
      send: () => {
        this.flashReady = this.now + FLASH_AGAIN;
        this.world.car.flash();
        this.receive({ line: this.relief.isCounty ? vary("relayed", RELAYED) : this.dispatch.flashing() });
      },
    };
  }

  private company(): Choice {
    return {
      label: "stay on the line",
      say: () => this.speak("ask company", ["Stay on the line with me.", "Keep talking to me, would you?", "Don't hang up. Just stay on.", "I could use the company, dispatch."], ["Don't go. Stay on.", "Talk to me. Anything.", "Please. Just keep talking."]),
      send: () => this.keepCompany(),
    };
  }

  /** One more call, for whatever is going on. The most pressing that fits, or none. */
  private situational(): Choice[] {
    const { world, ghost, dispatch } = this;
    const { heart, rooms, notebook } = world;

    if (this.now < ghost.holdingExitUntil && ghost.holdingExitUntil !== this.talkedDownFrom) {
      return [
        {
          label: "talk me through this",
          say: () => this.speak("ask locked in", ["The front door won't open.", "Dispatch, I'm locked in here.", "Something's holding the door."], ["It won't open. It won't open!", "I can't get out.", "It's not letting me out."]),
          send: () => {
            this.talkedDownFrom = ghost.holdingExitUntil;
            this.receive({ line: dispatch.aboutLockedIn(), heard: () => (this.talkedDownUntil = this.now + TALKED_DOWN_FOR) });
          },
        },
      ];
    }

    // The call it's only just made as them comes first: it can only be caught as it's made, and asking can wait.
    const { live } = this;
    if (live && this.now < live.until && !world.log.lineFor(live.call).struck) {
      return [
        {
          label: "say that wasn't me",
          say: () => this.speak("deny live", ["Dispatch, that wasn't me. I didn't key up.", "I haven't called. Whatever you just got, it isn't mine.", "That wasn't me on the air just now."], ["That wasn't me! I didn't touch it.", "I didn't say that. That wasn't me.", "Not me. That wasn't me, dispatch."]),
          send: () => this.checkLive(live),
        },
      ];
    }

    if (this.now < this.doubtUntil) {
      return [
        {
          label: "ask if that was them",
          say: () => this.speak("doubt", ["Dispatch, was that you just now?", "Say again who that was. Was that you?", "Did you just call me?"], ["Was that you? Tell me that was you.", "Who was that? Dispatch, who was that?"]),
          send: () => this.askIfReal(),
        },
      ];
    }

    if (this.now < this.denyUntil) {
      return [
        {
          label: "say that wasn't me",
          say: () => this.speak("deny", ["I didn't say anything, dispatch.", "Who are you talking to?", "That wasn't me. I haven't called."], ["I didn't say anything!", "That wasn't me. That wasn't me.", "Who was that? What did they say?"]),
          send: () => {
            this.denyUntil = 0;
            if (!this.isTalkedFor) return this.receive({ line: dispatch.itWasYou() });
            // Dispatch may not be able to tell, and they can ask again.
            this.denyUntil = this.now + CHALLENGED_FOR + DENY_WITHIN;
            // What was said while the radio was off goes with it, if it's them.
            this.challenge(() => {
              this.denyUntil = 0;
              this.isTalkedFor = false;
              this.world.claim.disowned();
            });
          },
        },
      ];
    }

    if (world.reading.isOffered) {
      const { room } = world.player;
      const asks: Record<Act, Choice> = {
        read: {
          label: "have it read out, here",
          say: () => this.speak("ask reading", ["Read it out. All of it. I'm standing where it was.", "I know who it was, dispatch. Say it. Out loud, in here."], ["Read it out. Read it, please.", "Say it. Say what happened. It's here."]),
          send: () => world.reading.begin(room, "read"),
        },
        truth: {
          label: "have it told it's dead",
          say: () => this.speak("ask truth", ["Tell it, dispatch. It doesn't know. Tell it it's dead.", "Read it the notice. It has to hear it's dead."], ["Tell it. Tell it it's dead, please.", "It doesn't know. Say it."]),
          send: () => world.reading.begin(room, "truth"),
        },
        return: {
          label: "say it's been put back",
          say: () => this.speak("ask return", ["It's back where it was, dispatch. Put that on the record.", "I've put it back. Say so. Out loud, in here."], ["It's back. Say it's back.", "I put it back. Tell it."]),
          send: () => world.reading.begin(room, "return"),
        },
        charge: {
          label: "have it charged",
          say: () => this.speak("ask charge", ["It's the one that did it, dispatch. Read its name in. Charge it.", "Put it on the record. Its name, not mine. Out loud, in here."], ["Charge it. Say its name. Please.", "It did it. Say so. Say who."]),
          // A charge is against somebody: dispatch wants the name, and there are two it could be (`Past.by`).
          send: () => {
            this.chargeAt = { room, until: this.now + NAMED_WITHIN };
            this.receive({ line: vary("charge who", ["Against who? I can't read a charge in with no name on it. Give me one name.", "Charged as who, 12? It goes in under a name or it doesn't go in. Whose?"]) });
          },
        },
      };
      const { chargeAt } = this;
      if (chargeAt && chargeAt.room === room && this.now < chargeAt.until) {
        const { past } = world;
        // In the order they had the place, which says nothing about which.
        return [past, past.other]
          .sort((a, b) => a.year - b.year)
          .map(({ household }): Choice => ({
            label: `name ${CULPRITS[household]}`,
            say: () => this.speak(`name ${household}`, [`It was ${CULPRITS[household]}. Put that name on it.`, `${CULPRITS[household][0].toUpperCase()}${CULPRITS[household].slice(1)}. That's who did it. Read it in.`], [`${CULPRITS[household][0].toUpperCase()}${CULPRITS[household].slice(1)}! It was ${CULPRITS[household]}!`]),
            send: () => {
              this.chargeAt = null;
              world.reading.begin(room, "charge", household);
            },
          }));
      }
      return world.reading.acts.map((act) => asks[act]);
    }

    const vigil = notebook.entries.filter((e) => e.kind === "alone" && this.now - e.time < FRESH_VIGIL && !this.described.has(e)).at(-1);
    if (vigil) {
      return [
        {
          label: "tell them where it went",
          say: () => this.speak("tell vigil", ["I watched it. It didn't know I was there.", "I was out of sight. I saw where it goes."], ["I saw where it goes. It didn't see me."]),
          send: () => {
            this.described.add(vigil);
            this.receive({ line: dispatch.aboutAlone(world.past.place.name), heard: () => world.log.witnessed.add("where") });
          },
        },
      ];
    }

    const sighting = notebook.entries.filter((e) => e.kind === "figure" && this.now - e.time < FRESH_SIGHTING && !this.described.has(e)).at(-1);
    if (sighting) {
      return [
        {
          label: "tell them what I saw",
          say: () => sighting.moving ? this.speak("ask passing", ["Somebody walked past. I saw them, dispatch.", "Someone just went by. It wasn't me.", "There was someone, walking. I only saw them cross."], ["Somebody just walked by me.", "It went right past. I saw it."]) : this.speak("ask figure", ["There was someone. Tall. Just standing there.", "I saw it, dispatch. I'm not making this up.", "It had no face. I don't think it had a face."], ["There's someone in here.", "I saw it. I saw it.", "No face. Dispatch, no face."]),
          send: () => {
            this.described.add(sighting);
            this.receive({ line: dispatch.aboutFigure(sighting) });
          },
        },
      ];
    }

    if (!this.powerUsed && heart.isScared && rooms.filter((r) => r.lit).length <= MAX_LIT) {
      return [
        {
          label: "get the power on",
          say: () => vary("ask power", ["Can you get me some light in here?", "Dispatch, get the power on. Any way you can.", "I need lights. Now."]),
          send: () => {
            this.powerUsed = true;
            const line = dispatch.aboutPower();
            this.receive({ line });
            world.clock.after(speakingTime(line) + 1.5, () => this.powerOn());
          },
        },
      ];
    }

    return [];
  }

  /** Something about the room they're in. */
  private lookUp(): Choice[] {
    const { world, ghost, dispatch } = this;
    const { room } = world.player;
    if (!world.isIndoors(world.player.position) || this.now < this.roomReady || this.now - (this.askedAbout.get(room) ?? -Infinity) < ASK_AGAIN) return [];
    return [
      {
        label: `look up ${the(room.name)}`,
        wantsProof: true,
        say: () => this.speak("ask room", [`I'm in ${the(room.name)}. Anything on it?`, `What about ${the(room.name)}?`, `Tell me about ${the(room.name)}.`], [`${The(room.name)}. Is it safe?`, `I'm in ${the(room.name)}. Should I be?`, `${The(room.name)}. Quick.`]),
        send: () => {
          const { line, warning } = dispatch.aboutRoom(room);
          // Can be asked again at once if the answer is lost.
          const heard = () => {
            this.roomReady = this.now + ROOM_COOLDOWN;
            this.askedAbout.set(room, this.now);
            if (warning) ghost.tempt(room, warning);
          };
          this.receive({ line, heard });
        },
      },
    ];
  }

  /** Every lamp in the house comes on, then the ones the player hadn't lit go back off. */
  private powerOn() {
    const { world } = this;
    const since = world.clock.time;
    const dark = world.rooms.filter((r) => !r.lit);
    for (const room of dark) {
      room.setLit(true);
      room.flicker.start(0.5);
      world.audio.click(room.light.position);
    }
    world.clock.after(POWER_FOR, () => {
      for (const room of dark.filter((r) => r.lit && !world.hasSwitched(r, since))) {
        room.setLit(false);
        world.audio.click(room.light.position);
      }
    });
  }

  private answers(): Choice[] {
    if (this.reporting) return this.reports(this.reporting);
    // What a room was like is for reporting the room, not news.
    const recent = this.world.notebook.entries.filter((e) => this.now - e.time < RECENT && !this.answered.has(e) && e.kind !== "searched");
    const kinds = [...new Set(recent.map((e) => e.kind).reverse())].slice(0, MAX_ANSWERS);
    const choices: Choice[] = kinds.map((kind) => {
      // The same kind of thing happening twice is one answer, in the latest words.
      const same = recent.filter((e) => e.kind === kind);
      const latest = same[same.length - 1];
      return {
        label: latest.text,
        say: () => this.speak("report", [`${latest.text}.`], [`Dispatch. ${latest.text}.`, `${latest.text}. Did you get that?`, `${latest.text}. I'm not imagining it.`]),
        send: () => {
          for (const e of same) this.answered.add(e);
          this.receive(this.reactTo(latest));
        },
      };
    });
    const say = () => this.speak("nothing", isMotel ? ["Nothing to report.", "All quiet.", "Nothing so far.", "Nothing. Just an empty motel."] : ["Nothing to report.", "All quiet.", "Nothing so far.", "Nothing. Just an empty house."], ["Nothing.", "No. Nothing I could swear to.", "Nothing. I'm fine."]);
    return [...choices, { label: "Nothing", say, send: () => this.receive({ line: this.dispatch.reactToNothing() }) }];
  }

  /** The officer's words, more urgent when frightened. */
  private speak(key: string, calm: string[], scared: string[]) {
    return this.world.heart.isScared ? vary(`${key} scared`, scared) : vary(key, calm);
  }

  /** Telling dispatch something gets them to look into it, which is worth another clue. */
  private reactTo(entry: Entry): Reply {
    const reaction = this.dispatch.reactTo(entry);
    if (this.cluesAllowed >= this.dispatch.clueCount) return { line: reaction };
    return { line: `${reaction} ${this.dispatch.lookingInto()}`, heard: () => this.cluesAllowed++ };
  }

  private choose(index: number) {
    const choice = this.choices[index];
    if (!choice || this.isBusy) return;
    const { audio, clock, player } = this.world;
    this.toggle();
    if (this.speech?.reply.impostor) {
      const { reply } = this.speech;
      this.cutOff(this.speech);
      // What it wants comes last, so they haven't heard it. Unless it was the house talking, not their radio.
      if (!reply.inHouse) this.forgetLure(reply);
    }

    this.inCall = true;
    const id = ++this.callId;
    this.chatter?.cut();
    const gotThrough = this.canSend;
    audio.keyDown(gotThrough);
    const talking = this.utter(choice.say(), gotThrough);
    const wait = 0.7 + Math.random() * 0.8;
    this.busyUntil = this.now + talking + wait + 0.1;
    this.world.makeNoise(player.position, TALK_NOISE);
    this.world.taken.heardVoice(this.ghost, player.position, "talked");
    // Only the repeater's beep says it got out.
    clock.after(talking, () => this.isOff || audio.keyUp(gotThrough));

    const answering = this.isAsked;
    clock.after(talking + wait, () => {
      if (id !== this.callId || this.signedOff || this.isOff) return;
      if (this.isAway) return this.unanswered();
      if (!gotThrough) {
        const line = vary("breaking up", ["you're breaking up. Say again?", "I'm only getting static. Try again?", "couldn't read that. You there?"]);
        return this.receive({ line: `${CALL_SIGN}, ${line}` });
      }
      if (answering && choice.label !== SAY_AGAIN) this.askedUntil = 0;
      if (this.doubts(choice)) this.challenge(() => this.signedOff || choice.send());
      else choice.send();
    });
  }

  private askIfReal() {
    this.doubtUntil = 0;
    if (!this.wasImpostor) return this.receive({ line: this.dispatch.thatWasMe() });
    const { clock } = this.world;
    // In the same minute, the time would say nothing.
    const since = clock.timeOfNight(this.silentSince);
    const notMe = this.dispatch.thatWasNotMe(since === clock.timeOfNight() ? null : since, this.givesTime, this.lastSpoke > this.impostorAt);
    const line = this.relief.isCounty && this.relief.asMarsh ? `${notMe} ${vary("not marsh", NOT_MARSH)}` : notMe;
    const heard = () => {
      this.givesTime = true;
      // It knows it's been found out, and what gave it away.
      this.ghost.lure = null;
      const left = TELLS.filter((tell) => !this.mended.has(tell));
      if (left.length > 0) this.mended.add(left[Math.floor(Math.random() * left.length)]);
    };
    this.receive({ line, heard });
  }

  /** The ghost speaks as dispatch, starting with something it heard them say. */
  impersonate(ask: string, echoes = true) {
    const { clock } = this.world;
    const sign = !this.givesTime && Math.random() < WRONG_SIGN_CHANCE ? vary("wrong sign", WRONG_SIGNS) : CALL_SIGN;
    const time = this.givesTime ? `${clock.timeOfNight(this.now + MINUTE * this.wrongBy)}. ` : "";
    const echo = echoes ? this.heardByGhost[Math.floor(Math.random() * this.heardByGhost.length)] : undefined;
    // With county on, it can only be Marsh, whose voice it has: so it says it is, and that it stayed.
    const { relief } = this;
    relief.asMarsh = relief.isCounty;
    const stayed = relief.asMarsh ? `${vary("stayed", STAYED)} ` : "";
    const line = `${time}${sign}. ${stayed}${echo ? `${echo} ` : ""}${ask}`;
    // Only the lure's own line carries its ask: something else it says as dispatch, cut off, leaves the lure waiting.
    const { lure } = this.ghost;
    this.receive({ line, impostor: true, lure: lure?.line === ask ? lure : undefined });
    this.doubtUntil = this.now + DOUBT_WITHIN;
    this.wasImpostor = true;
    this.silentSince = this.lastSpoke;
    this.impostorAt = this.now;
    // How long it takes to say, all of it at the one speed.
    return speakingTime(line);
  }

  /** The sentences of it that could be said at any time. */
  private learn(line: string) {
    const said = line.match(/[^.?!]+[.?!]+/g) ?? [];
    for (const sentence of said.map((s) => s.trim())) {
      if (sentence.length < 8 || sentence.length > 45 || /[\d"]|Unit|\.\.\./.test(sentence) || this.heardByGhost.includes(sentence)) continue;
      this.heardByGhost.push(sentence);
    }
    this.heardByGhost.splice(0, this.heardByGhost.length - KEEPS);
  }

  /** Dispatch calls on its own: usually a question, now and then something to do. */
  private makeContact() {
    const opening = this.unprompted(`${CALL_SIGN}.`);
    const called = () => {
      this.doubtUntil = this.now + DOUBT_WITHIN;
      this.wasImpostor = false;
    };
    // Called away from the car, which the county desk isn't in.
    const canGo = this.now > this.awayReady && this.now - (this.world.player.enteredAt ?? Infinity) > CALLED_AWAY_FROM && !this.relief.isCounty;
    if (canGo && Math.random() < CALLED_AWAY_CHANCE) return this.receive({ line: `${opening} ${this.dispatch.calledAway()}`, ended: () => this.goAway() });
    const order = this.ordersGiven < MAX_ORDERS && !this.order && Math.random() < ORDER_CHANCE ? this.dispatch.order() : null;
    if (order) {
      const heard = () => {
        this.order = order;
        order.given?.();
        this.orderDone = false;
        this.orderedAt = this.now;
        this.ordersGiven++;
        called();
      };
      this.receive({ line: `${opening} ${order.line}`, heard });
      return;
    }
    const question = this.dispatch.question();
    const line = `${opening} ${question}`;
    const heard = () => {
      called();
      this.reporting = null;
      this.question = question;
      this.askedUntil = this.now + speakingTime(line) + ANSWER_WITHIN;
    };
    this.receive({ line, heard }, `  [${controls.label("radio")} to answer]`);
  }

  private listen() {
    this.listenReady = this.now + LISTEN_COOLDOWN;
    const ended = () => {
      const { now } = this;
      this.listening = {
        until: now + LISTEN_FOR,
        moved: 0,
        line: this.world.audio.openLine(),
        nextWaver: now,
        nextBreath: now + 0.4 + Math.random() * 0.6,
        inward: true,
        from: this.ghost.position.clone(),
        walked: 0,
        brokenInto: false,
        nextSmallBeat: now + 0.5,
      };
    };
    this.receive({ line: this.dispatch.quiet(), micOpen: true, ended });
  }

  private updateListening(dt: number) {
    const { listening } = this;
    if (!listening) return;
    if (!this.isQuietForMic) listening.moved += dt;
    this.pickUp(listening);
    if (this.now < listening.until) return;
    this.stopListening(listening);
    if (listening.brokenInto) {
      this.receive({ line: this.dispatch.brokenInto(), softly: true });
    } else if (listening.moved > LISTEN_FOR * MAX_MOVING) {
      this.listenReady = this.now + 5;
      this.receive({ line: this.dispatch.onlyYou(), softly: true, micOpen: true });
    } else {
      const line = this.dispatch.hear();
      const heard = () => this.dispatch.heardHeart && this.world.calling.keep("Dispatch heard a second heart.");
      this.receive({ line, softly: true, micOpen: true, heard });
    }
  }

  /** Standing still, or crouched: going that softly, their boots don't cover what the mic picks up. */
  private get isQuietForMic() {
    return this.world.heart.isStill || this.world.player.isCreeping;
  }

  private stopListening({ line }: Listening) {
    this.listening = null;
    line.close();
  }

  /** Dispatch would hear a noise in the house: they're listening in, or staying on the line. */
  private get isMicOpen() {
    if (!this.canSend) return false;
    if (this.listening) return !this.listening.brokenInto;
    if (this.speech) return this.speech.reply.micOpen ?? false;
    return this.now < this.companyUntil && !this.isBusy;
  }

  /** The ghost made a sound the player heard, so dispatch may react to it, even in the middle of a sentence. */
  overhear(kind: ActionName, at: Vector3, loudness: number, thin: boolean) {
    if (this.reaction || !this.isMicOpen || !this.world.canHear(at, loudness * MIC, thin)) return;
    const line = this.dispatch.overheard(kind, at);
    if (!line) return;
    const delay = REACT_FROM + Math.random() * (REACT_TO - REACT_FROM) + (kind === "throw" ? LANDS_AFTER : 0);
    this.reaction = { line, at: this.now + delay };
  }

  private updateReaction() {
    const { reaction } = this;
    if (!reaction || this.now < reaction.at) return;
    // Nor over the ghost's voice or the house's, which don't make it busy.
    if ((this.isBusy || this.speech) && !this.isMicOpen) {
      if (this.now > reaction.at + STILL_WORTH_SAYING) this.reaction = null;
      return;
    }
    this.reaction = null;
    const reply = { line: reaction.line, softly: true };
    if (this.listening) this.stopListening(this.listening);
    if (!this.speech) return this.react(reply);
    this.cutOff(this.speech);
    this.busyUntil = this.now + TAKEN_ABACK + 0.1;
    this.world.clock.after(TAKEN_ABACK, () => this.react(reply));
  }

  private react(reply: Reply) {
    if (this.signedOff) return;
    this.receive(reply);
    this.nextCompany = Math.max(this.nextCompany, this.now + speakingTime(reply.line) + 4);
  }

  /** What the open mic picks up, as the player hears it. Their own moving covers everything but the static. */
  private pickUp(listening: Listening) {
    const { ghost, now } = this;
    const { audio, child } = this.world;
    if (now >= listening.nextWaver) {
      listening.line.waver(this.interference);
      listening.nextWaver = now + 0.1 + Math.random() * 0.2;
    }

    const covered = !this.isQuietForMic || now < this.voiceUntil;
    const small = this.dispatch.smallPickup;
    if (child && small > 0 && now >= listening.nextSmallBeat) {
      listening.nextSmallBeat = now + 60 / child.bpm;
      if (!covered) audio.tapeBeat(SMALL_HEART * small);
    }
    listening.walked += Vector3.Distance(ghost.position, listening.from);
    listening.from.copyFrom(ghost.position);
    if (listening.walked >= STEP_LENGTH) {
      listening.walked = 0;
      if (!covered) audio.lineStep(this.dispatch.pickup);
    }
    if (ghost.isMoving || now < listening.nextBreath) return;
    if (!covered) audio.lineBreath(this.dispatch.pickup, listening.inward);
    listening.inward = !listening.inward;
    listening.nextBreath = now + BREATH * (0.9 + Math.random() * 0.2);
  }

  get isListening() {
    return this.listening !== null;
  }

  /** Nobody is talking, so the ghost could. */
  get canBreakIn() {
    if (this.isOff) return false;
    return this.listening ? !this.listening.brokenInto : !this.isBusy && this.now > this.impostorUntil;
  }

  /** The ghost speaks on the line. Returns how long it lasts. */
  breakIn() {
    const { audio, clock, player } = this.world;
    const duration = 1.2 + Math.random();
    this.voiceUntil = this.now + duration;
    this.receivingUntil = this.voiceUntil;
    this.busyUntil = this.voiceUntil + 0.3;
    if (this.listening) {
      this.listening.brokenInto = true;
      this.listening.until = Math.max(this.listening.until, this.voiceUntil + 0.6);
    }
    audio.squelch();
    audio.dispatchNoise(duration, BREAK_IN_STATIC);
    audio.lineVoice(duration);
    audio.onLoud(player.position, SPEAKER_NOISE, duration);
    clock.after(duration, () => this.isOff || audio.squelch(SOFT_CLICK));
    return duration;
  }

  /** Nobody is using the radio, so it could be used for them. */
  get canCallIn() {
    return !this.isBusy && this.now > this.impostorUntil && !this.open && !this.isAsked && !this.reaction && this.now > this.companyUntil;
  }

  /** The ghost calls dispatch as the player, who hears only their radio being keyed, and maybe the answer. Returns how long it's keyed. */
  /** `copy`, dispatch always answers with it: a room it's called clear (`testimony.ts`). */
  callIn(text: string, copy?: () => string, call?: Call) {
    if (call && !this.isOff && together.role !== "guest") {
      this.live = { call, until: this.now + LIVE_FOR };
      this.world.deniableUntil = this.world.clock.time + LIVE_FOR;
    }
    if (this.isOff) {
      // Only dispatch, there, could have answered: away, there's nobody it said it to.
      if (!this.isAway) this.hasAnswered = true;
      this.sayInHouse(text, { always: true });
      return KEYED_FOR;
    }
    this.keyItself();
    this.world.clock.after(KEYED_FOR + 0.8, () => {
      if (this.signedOff) return;
      if (this.isAway) this.hasMessage = true;
      if (this.isAway || (!copy && Math.random() > COPY_CHANCE)) return;
      this.receive({ line: this.unprompted(copy?.() ?? this.dispatch.copy()), heard: () => this.mayDeny() });
    });
    return KEYED_FOR;
  }

  /** The ghost takes its leave as the player, out loud, and dispatch lets it. */
  signOffAsThem(then: () => void) {
    const { clock, audio } = this.world;
    this.backWithout();
    this.askedUntil = 0;
    // Having failed to prove it over something else is no reason to be short with them.
    this.isUnsure = false;
    this.denyUntil = this.doubtUntil = 0;
    this.afterSignOff = then;
    // Off, they hear it say so for itself, and not what dispatch makes of it.
    if (this.isOff) return this.sayInHouse(this.dispatch.signingOff(), { always: true, ended: () => this.finishSignOff() });
    this.keyItself();
    const answer = () => {
      if (this.signedOff) return;
      this.receive({ line: this.unprompted(this.dispatch.signedOff()), linger: 2, ended: () => this.finishSignOff() }, `  [${controls.label("radio")} to answer]`);
    };
    const pause = () => {
      this.busyUntil = this.now + CHECK_PAUSE + 0.1;
      clock.after(CHECK_PAUSE, answer);
    };
    clock.after(KEYED_FOR, () => {
      if (this.signedOff) return;
      const line = this.dispatch.signingOff();
      this.receive({ line, speaker: "Your voice", softly: true, ended: pause, voice: () => audio.lineVoice(speakingTime(line), line) });
    });
  }

  keyItself() {
    const { audio, clock } = this.world;
    this.busyUntil = this.now + KEYED_FOR + 0.9;
    this.sendingUntil = this.now + KEYED_FOR;
    // Its beeps as if they'd pressed it themselves.
    audio.keyDown(this.canSend);
    audio.dispatchNoise(KEYED_FOR, 0);
    clock.after(KEYED_FOR, () => this.isOff || audio.keyUp(this.canSend));
  }

  /** Nothing's going on that reading the log back would break into. */
  get canReadBack() {
    return this.isCalm && this.canSend && !this.open && !this.keys && !this.isAsked;
  }

  /** Dispatch says there's something on the log worth hearing: always once a call of its has waited a while, now and then when there's nothing. */
  private updateOffer() {
    const { log, lesson, player } = this.world;
    if (this.logOffered || this.now < this.logReady || together.role === "guest" || !this.canReadBack || !this.world.isIndoors(player.position)) return;
    if (log.isClosed) return;
    // The lesson reads it back itself, the first time.
    if (lesson.isNeeded && !log.lines.some((l) => l.heard)) return;
    const waiting = log.lines.some((l) => l.call && !l.heard && !l.struck && this.now >= l.time + OFFER_AFTER);
    // Only for a call that got by them (2026-12-08): offered now and then with nothing on it, most readbacks were half a minute
    // of their own notes. What they catch as it's made (`checkLive`) never needs playing.
    if (!waiting) return;
    this.logOffered = true;
    this.receive({ line: this.unprompted(this.dispatch.offerLog()), linger: 1.5 });
  }

  /** The log is read back to somebody who has never asked for it. */
  teach(lines: LogLine[], done: (caught: number) => void, isFirst = true) {
    const play = () => this.playLog(lines, this.dispatch.lessonHow(isFirst), "always", done);
    if (!isFirst) return play();
    this.inCall = this.isTeaching = true;
    this.receive({
      line: this.unprompted(this.dispatch.lesson()),
      ended: () => {
        this.isTeaching = false;
        play();
      },
    });
  }

  /** Dispatch is back at the radio for something it does, without coming back on: a name they were running can be asked again. */
  private backWithout() {
    if (!this.isAway) return;
    this.awayUntil = 0;
    this.world.names?.dropRunning();
  }

  /** They've lost hold of it. */
  drop() {
    this.callId++;
    this.stopHearing();
    this.world.audio.cutWalkie();
    if (this.tape) this.closeLog();
    if (this.open) this.toggle();
    if (this.listening) this.stopListening(this.listening);
    // What's said in the house, the telephone too, isn't on the radio they've let go of.
    if (this.speech && !this.speech.reply.inHouse) {
      this.forgetLure(this.speech.reply);
      // A guest's line still ends on their set: `cut` passes what it was for on.
      if (!this.speech.reply.cut) this.speech.reply.ended = undefined;
      this.cutOff(this.speech);
      // As when it's switched off: a sign-off it was saying as them has been heard, and isn't left waiting.
      this.finishSignOff();
    }
    this.reaction = this.watching = this.unclear = null;
    this.inCall = this.isTeaching = false;
    this.askedUntil = this.companyUntil = 0;
    this.busyUntil = this.now;
  }

  /** The ghost calls in with nobody to stop it, for anyone to hear, and dispatch writes it down. */
  callAsThem(text: string, then: () => void) {
    const { audio, clock } = this.world;
    if (this.isOff) return this.sayInHouse(text, { always: true, ended: then });
    this.backWithout();
    this.keyItself();
    clock.after(KEYED_FOR, () => {
      if (this.signedOff) return;
      const answer = () => {
        this.busyUntil = this.now + CHECK_PAUSE + 0.1;
        clock.after(CHECK_PAUSE, () => this.receive({ line: this.unprompted(this.dispatch.copy()), linger: 1, ended: then }));
      };
      this.receive({ line: sentence(text), speaker: "Your voice", softly: true, linger: 1, ended: answer, voice: () => audio.lineVoice(speakingTime(text), text) });
    });
  }

  /** Out of the telephone, in the player's own voice, or nothing but the line, or (`stranger`) somebody who's got the wrong number. */
  overPhone(line: string, isVoice: boolean, stranger = false, at = this.world.telephone.at) {
    const { audio } = this.world;
    const voice = stranger ? () => audio.strangerVoice(at, speakingTime(line), line) : isVoice ? () => audio.phoneVoice(at, speakingTime(line), line) : undefined;
    this.receive({ line, speaker: stranger ? "Somebody, on the telephone" : isVoice ? "Your voice, on the telephone" : "The telephone", impostor: true, inHouse: true, linger: 1.5, voice });
  }

  /** Something they could say wasn't them, if it's a moment to bring it up. */
  remark(line: string) {
    // Nor over something speaking in the house or as dispatch, which would carry on under it.
    if (this.isOff || this.isBusy || this.now < this.impostorUntil || this.signedOff || this.isAway || this.world.claim.isOpen || this.incoming > CRACKLES) return;
    this.receive({ line: this.unprompted(line), heard: () => this.mayDeny() });
  }

  /** Low and slow, the once dispatch can tell them what to do when it goes quiet. False if it couldn't be said now. */
  warn(line: string) {
    if (this.isOff || this.isBusy || this.signedOff || this.isAway || this.world.claim.isOpen || this.now < this.impostorUntil) return false;
    this.receive({ line: this.unprompted(line), softly: true, pace: 1.3, linger: 1.5 });
    return true;
  }

  /** Puts something to the player, who has to choose. */
  ask(heading: string, labels: string[], done: (index: number) => void) {
    this.asking = { heading, labels };
    this.menu.hidden = false;
    this.takeKeys({
      choose: (index) => {
        if (index >= labels.length) return;
        this.keys = this.asking = null;
        this.showPanel(null);
        done(index);
      },
    });
  }

  private renderAsking({ heading, labels }: NonNullable<Walkie["asking"]>) {
    const text = `${heading}\n\n${numbered(labels)}`;
    if (this.menu.textContent !== text) this.menu.textContent = text;
  }

  private playLog(lines = this.world.log.takeNew(), intro = this.dispatch.startLog(), hearts: Hearts = isFirstVisit ? "always" : "once", after?: (caught: number) => void) {
    const { log, clock } = this.world;
    const caught = log.caught.length;
    // The same words all night, and they give nothing away: "I never said that" told of the mimic before it had been heard.
    const says = `${controls.label("radio")}  ${NOT_RIGHT}`;
    // Numbered by what's left to do this time it plays, not this moment, so that a key never changes under them mid-line.
    let isChecking = false;
    let hasChecked = hearts !== "once";
    const options = () => (hasChecked ? [HANG_UP] : [TAKE_VOICE_OFF, HANG_UP]);
    const panel = (canCheck: boolean) => {
      // The voice has just been taken off one.
      if (isChecking && !canCheck) hasChecked = true;
      return `Your log\n\n${says}\n${numbered(options())}`;
    };
    const tape: Tape = new Tape(this.world, this, log, lines, {
      hearts,
      // Nothing on it about the heart: it's heard, and seen in the radio's light, and not stamped (2026-12-09).
      panel,
      caught: () => (this.ghost.agitation = Math.min(1, this.ghost.agitation + FOUND_OUT)),
      done: () => {
        this.closeLog();
        const ended = () => {
          if (log.caught.length === caught || log.isClosed) return;
          this.busyUntil = this.now + CHECK_PAUSE + 0.1;
          clock.after(CHECK_PAUSE, () => this.signedOff || this.confide());
        };
        if (after) return after(log.caught.length - caught);
        if (log.missing.length === 0 && !isMotel && !(isFirstVisit && !this.world.child)) this.hasToldEnd = true;
        this.receive({ line: this.dispatch.afterLog(), ended });
      },
    });
    this.tape = tape;
    const hangUp = () => {
      if (!tape.isBetweenVerdicts) return;
      this.closeLog();
      this.world.audio.squelch();
    };
    const check = () => {
      isChecking = true;
      tape.check();
      isChecking = false;
    };
    this.takeKeys({ object: () => tape.object(), choose: (i) => (options()[i] === HANG_UP ? hangUp() : options()[i] === TAKE_VOICE_OFF ? check() : undefined) });
    tape.begin(intro);
  }

  private closeLog() {
    this.tape?.stop();
    this.tape = null;
    this.logReady = this.now + LOG_COOLDOWN;
    this.askReady = this.now + ASK_COOLDOWN;
    this.logOffered = false;
    this.keys = null;
    this.unclear = null;
    this.busyUntil = this.now + 0.5;
  }

  /** The ghost could put one more line on the tape that's playing. */
  get canAddToTape() {
    return this.tape?.isBetweenVerdicts ?? false;
  }

  addToTape(call: Call) {
    this.tape?.add(this.world.log.lineFor(call));
  }

  /** Its menu is put away, if that's all that's up. */
  putAway() {
    if (this.open && !this.inCall && !this.keys && !this.signedOff) this.toggle();
  }

  takeKeys(keys: Keys) {
    // Or its menu would go on being drawn over whatever took them.
    if (this.open) this.toggle();
    this.keys = keys;
  }

  giveBackKeys() {
    this.keys = null;
  }

  /** The player's words would get through. */
  get canSend() {
    return this.jamming(true) < CANT_SEND;
  }

  /** The player is out. From here dispatch only says what it's given. */
  signOff() {
    const { audio } = this.world;
    // Nothing still being made is said once they're out.
    this.callId++;
    if (this.tape) this.closeLog();
    if (this.open) this.toggle();
    if (this.speech?.reply.impostor) this.cutOff(this.speech);
    if (this.listening) this.stopListening(this.listening);
    // Whatever was to come of what's being said.
    if (this.speech) {
      this.speech.reply.cut?.();
      this.speech.reply.ended = undefined;
    }
    if (this.isOff) audio.squelch();
    this.isOff = false;
    this.watching = null;
    this.signedOff = true;
    this.order = null;
    this.reaction = null;
    this.companyUntil = this.awayUntil = 0;
    // Seeing them out is Marsh in the car, whoever had the channel.
    this.handing = null;
    if (this.relief.stage === "handing" || this.relief.isCounty) {
      this.relief.stage = "back";
      this.relief.desk = "marsh";
      this.relief.asMarsh = false;
    }
  }

  /** In place of the menu. */
  showPanel(text: string | null) {
    this.menu.hidden = text === null;
    this.menu.textContent = text ?? "";
  }

  say(reply: Reply) {
    this.receive(reply);
  }

  /** The last thing they said that went out over the air, and whether the lodger's wireless has played it back. */
  lastSent: { text: string; time: number; answered: boolean } | null = null;

  tapeBeat(strength: number) {
    this.world.audio.tapeBeat(strength);
    this.beatUntil = this.now + 0.1;
  }

  interrupt() {
    if (this.speech) this.cutOff(this.speech);
  }

  /** Something the player says without choosing it from the menu. */
  officerSays(words: string, then: () => void) {
    const { audio, clock } = this.world;
    this.chatter?.cut();
    audio.keyDown(this.canSend);
    const talking = this.utter(words, this.canSend);
    this.busyUntil = this.now + talking + 1;
    clock.after(talking, () => this.isOff || audio.keyUp(this.canSend));
    clock.after(talking + 0.9, then);
  }

  /** The player, to whatever's there, and not into the radio. Returns how long it takes. */
  sayAloud(words: string) {
    const seconds = this.utter(words);
    this.sendingUntil = this.now;
    this.busyUntil = Math.max(this.busyUntil, this.now + seconds + 0.3);
    return seconds;
  }

  /** The ghost, with something of theirs, from wherever it is. */
  echo(line: string) {
    this.sayInHouse(line, { always: true });
  }

  /** Somebody small, from where they are. Only somebody alive gets it out unevenly. */
  smallVoice(line: string, from: Vector3, isLiving: boolean, isGrown = false) {
    this.receive({ line, speaker: isGrown ? "A voice" : "A small voice", impostor: true, inHouse: true, from, isLiving, isGrown, linger: 1.2 });
  }

  /**
   * The player's own words, as frightened as they are. Returns how long it takes to get them out. `isSent` over the air:
   * playing together, the other officers hear them in this officer's voice, as they hear the ghost's copy of it.
   */
  private utter(words: string, isSent = false) {
    const delivery = Delivery.aloud(words, this.world.heart.nerves);
    if (isSent) this.world.audio.officerVoice(delivery.text, delivery.seconds, 0, false);
    // What went out on the air, for whoever listened in on it (`overhear`).
    if (isSent) this.lastSent = { text: words, time: this.world.clock.time, answered: false };
    this.sendingUntil = this.now + delivery.seconds;
    this.show("", delivery.seconds + STAYS_UP);
    this.talk = { delivery, began: this.now };
    this.updateTalk();
    return delivery.seconds;
  }

  private updateTalk() {
    if (!this.talk) return;
    const { delivery, began } = this.talk;
    const said = delivery.said(this.now - began);
    this.put("You", said, delivery.text.slice(said.length));
    if (said === delivery.text) this.talk = null;
  }

  private keepCompany() {
    const line = this.dispatch.companyStart();
    this.receive({ line, micOpen: true });
    this.companyUntil = this.now + COMPANY_FOR;
    this.companyReady = this.now + COMPANY_COOLDOWN;
    this.hasConfided = false;
    this.nextCompany = this.now + speakingTime(line) + 6;
    this.nextLife = this.now + speakingTime(line) + 1.5;
  }

  /** Between their words, their end of it: never over anything, and never through so much static that it's only noise. */
  private updateLife() {
    if (this.now < this.nextLife || this.now >= this.companyUntil || this.speech || this.talk || this.listening || this.isBusy) return;
    if (this.nextCompany - this.now < LIFE_ROOM || this.incoming >= CANT_HEAR || this.now < this.impostorUntil || this.now < this.chatterUntil) return;
    // A desk in town has none of the car's: the sips and the seat were Marsh's.
    if (this.relief.isCounty) return;
    // Nobody hums to somebody frightened.
    const kinds = ["sip", "seat", "pen", "cup", ...(this.world.heart.isScared ? [] : ["hum" as const])] as const;
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const seconds = this.world.audio.dispatchLife(kind, this.incoming);
    this.receivingUntil = Math.max(this.receivingUntil, this.now + seconds);
    this.nextLife = this.now + seconds + between(LIFE_EVERY);
  }

  /** A voice on the line steadies the player's heart, as long as it can be heard. The ghost hears it too. */
  private updateCompany() {
    const onLine = this.now < this.companyUntil;
    this.world.heart.steadied = (onLine || this.now < this.talkedDownUntil) && this.interference < CANT_HEAR;
    // Not over the telephone or a voice in the house, which would go on under it and lose its words.
    if (this.isBusy || this.now < this.impostorUntil) return;
    if (this.companyUntil > 0 && !onLine) {
      this.companyUntil = 0;
      // They only leave somebody who'll be all right without them.
      const { isScared } = this.world.heart;
      this.receive({ line: this.unprompted(this.dispatch.companyEnd()), ended: () => isScared || this.isNeeded || this.world.claim.isOpen || this.relief.isCounty || this.goAway() });
    } else if (onLine && this.now >= this.nextCompany) {
      this.nextCompany = this.now + 7 + Math.random() * 3;
      if (!this.hasConfided && this.confide()) this.hasConfided = true;
      else this.receive({ line: this.dispatch.company(), micOpen: true, pace: this.world.heart.isScared ? SOOTHING : undefined });
    }
  }

  /** Dispatch tells the player some of what happened to the 12 before, unless there's nothing they'd tell yet. */
  private confide() {
    const line = this.dispatch.confidence();
    if (line === null) return false;
    // Kept for later if it was lost, or if they broke off. Lost and asked again, it's told once the second time is through.
    this.receive(this.heardOut({ line, linger: 1.5, micOpen: true }, () => this.dispatch.confided(line)));
    return true;
  }

  /** Dispatch tells them this at the next quiet moment, or no longer needs to. */
  tellWhenQuiet(line: string | null) {
    this.toTell = line;
  }

  /** What they'd say without being asked, at a quiet moment: how it's ended, once it's been caught, and that they're no longer sure. */
  private updateTelling() {
    const { log, player } = this.world;
    const isOneLoop = isFirstVisit && !this.world.child;
    // Known from calls caught or from what they've read and heard there: a case worked out from its papers alone is as done.
    const known = new Set<string>([...log.known, ...this.world.reading.foundOut]).size;
    const isDue = !isMotel && !isOneLoop && !this.hasToldEnd && known > 0 && (known >= ENDS_ON || this.world.hold.stage >= ENDS_AT_STAGE);
    if (isDue) this.dueSince ??= this.now;
    // How it's ended doesn't wait for a quiet house for ever (2026-12-08): from the middle of a visit there were five calm
    // seconds in ten minutes, it was never said, and the visit went to whatever took them first. Said over what's going on, then.
    const isPressed = isDue && this.now - (this.dueSince ?? this.now) > TELLS_ANYWAY && !this.isBusy && !this.speech && this.now >= this.impostorUntil && !this.isOff && !this.isAway && !this.world.claim.isOpen && !this.world.reading.isOn && !this.world.lost.isOn && !this.ghost.manifested;
    if (player.enteredAt === null || this.signedOff || (!this.isCalm && !isPressed) || !this.canSend || this.isAsked || !this.world.isIndoors(player.position)) return;
    if (this.toTell && !isPressed) {
      const line = this.toTell;
      return this.receive(this.heardOut({ line: this.unprompted(`${CALL_SIGN}. ${line}`), linger: 2 }, () => this.toTell === line && (this.toTell = null)));
    }
    // Not on the first thing caught: told that early, somebody who knows the game was done before it was at its worst (2026-12-07).
    // Never in the motel: nobody there knows that it can be laid to rest (notes/maps.md).
    // The first visit ends with its calls caught: that there's more to it is the next one's (notes/play.md).
    if (isOneLoop && !this.hasToldOut && this.world.testimony.isOver && !log.isSignedForIt && log.caught.length > 0) {
      return this.receive(this.heardOut({ line: this.unprompted(`${CALL_SIGN}. ${this.dispatch.allCaught()}`), linger: 2.5 }, () => (this.hasToldOut = true)));
    }
    if (isDue) {
      if (this.now < this.tellsAt && !isPressed) return;
      if (this.tellsAt === 0 && !isPressed) return void (this.tellsAt = this.now + TELLS_AFTER);
      return this.receive(this.heardOut({ line: this.unprompted(this.dispatch.canEnd()), linger: 2.5 }, () => (this.hasToldEnd = true)));
    }
    // One at a time, however far it's gone meanwhile. What nobody heard is said again, and at once.
    const next = this.isUnsureUnheard ? this.saidUnsure : this.saidUnsure + 1;
    if (this.howUnsure < next || (!this.isUnsureUnheard && this.now < this.unsureAt + UNSURE_AGAIN)) return;
    const told = () => {
      this.saidUnsure = next;
      this.unsureAt = this.now;
      this.isUnsureUnheard = false;
    };
    this.receive(this.heardOut({ line: this.unprompted(`${CALL_SIGN}. ${this.dispatch.unsure(next)}`), linger: 1.5 }, told));
  }

  /**
   * `told` once the line has come through and been heard to the end: not when it's cut off by switching off, so it's said
   * again later. Lost to static and asked again, it counts when the second time has been heard to the end.
   */
  private heardOut(reply: Reply, told: () => void): Reply {
    // Only the playing that came through waits for its end: `ended` is let go after each one.
    reply.heard = () => void (reply.ended = told);
    return reply;
  }

  /** How far the claim has got with them, 0 to 2. */
  private get howUnsure() {
    const { level } = this.world.claim;
    return UNSURE_ABOVE.filter((above) => level > above).length;
  }

  /** They've said twice that they don't know who it is, and nobody has put them right. With the radio on, it has to have been heard. */
  get wouldBelieve() {
    return this.saidUnsure > 1 && this.now > this.unsureAt + BELIEVES_AFTER && (this.isOff || !this.isUnsureUnheard);
  }

  private updateOrder(dt: number) {
    if (!this.order) return;
    if (!this.orderDone) this.orderDone = this.order.check(dt);
    // Dispatch has moved on, and doesn't say so.
    if (!this.orderDone && this.now - this.orderedAt > ORDER_LAPSE) return void (this.order = null);
    // Mentioned in passing when there's a quiet moment; the player doesn't have to do anything.
    // What they've already told dispatch themselves needs no saying again.
    if (this.orderDone && this.order.quiet) return void (this.order = null);
    if (!this.orderDone || !this.isCalm || !this.canSend) return;
    const say = `${this.order.report}, dispatch.`;
    this.order.done?.();
    this.world.audio.keyDown();
    const talking = this.utter(say, true);
    this.order = null;
    this.inCall = true;
    this.busyUntil = this.now + talking + 0.9;
    this.world.makeNoise(this.world.player.position, TALK_NOISE);
    this.world.taken.heardVoice(this.ghost, this.world.player.position, "talked");
    this.world.clock.after(talking, () => this.isOff || this.world.audio.keyUp(true));
    this.world.clock.after(talking + 0.8, () => this.signedOff || this.receive({ line: vary("thanks", ["Copy. Thanks.", "Good. That helps.", "Copy that. Appreciate it."]) }));
  }

  /** `cue` is shown once the words have been said but isn't spoken, and is left off if they're lost. */
  private receive(reply: Reply, cue = "") {
    if (this.isOff && !reply.impostor) return;
    this.receiveNow(reply, cue);
  }

  private receiveNow(reply: Reply, cue: string) {
    const { audio, clock } = this.world;
    const { impostor = false, inHouse = false } = reply;
    if (this.isOff && !impostor) return;
    // Whatever was still being said on the radio is broken off, not left going on under it with nothing to show or end it.
    // What's said in the house, the telephone too, isn't the radio's to cut.
    if (this.speech && this.speech.reply !== reply && !this.speech.reply.inHouse) {
      // What it wants comes last, so they haven't heard it (as in `choose`).
      this.forgetLure(this.speech.reply);
      this.cutOff(this.speech);
    }
    // Nothing else on the channel while it's said, nor the end of what came before.
    this.chatter?.cut();
    this.chatter = null;
    this.lingering?.();
    this.lingering = null;
    const interference = impostor || reply.isClear ? 0 : this.incoming;
    const lost = interference >= CANT_HEAR;
    // The ghost says everything at the one speed.
    const takes = speakingTime(reply.line) * (reply.isLiving ? FALTERS_BY : impostor || reply.speaker ? 1 : (reply.pace ?? this.dispatch.pace));
    // What's done as dispatch is said as evenly as ever. Too much static, and there are no words to it.
    const isDispatch = !inHouse && !reply.speaker && !lost;
    // Beside them in the car there's no radio in it: no click, no carrier, no static.
    const beside = isDispatch && !impostor ? this.beside : null;
    const spoken = lost ? null : (reply.voice?.() ?? (beside ? audio.besideVoice(beside, takes, reply.line, DISPATCH_UNEVEN) : isDispatch ? audio.dispatchVoice(reply.line, takes, impostor ? 0 : DISPATCH_UNEVEN + 0.4 * this.dispatch.unease, interference, this.relief.desk) : null));
    // Said in the house, where it is, and broken off with the rest of it.
    const placed = inHouse && reply.speaker === IN_THE_HOUSE ? audio.mutter(this.ghost.head, takes, reply.line) : reply.from ? audio.smallVoice(reply.from, takes, reply.line, reply.isLiving ?? false, reply.isGrown) : null;
    const duration = Math.max(takes, spoken?.seconds ?? 0, placed?.seconds ?? 0);
    this.nextContact = this.now + contactDelay();
    // As dispatch, what it has learned of the channel.
    const as = (tell: Tell) => impostor && !inHouse && this.mended.has(tell);
    if (impostor) {
      this.impostorUntil = this.now + duration + 0.3;
      if (!inHouse) audio.lineBreath(0.6, true);
      if (as("click")) audio.squelch(reply.softly ? SOFT_CLICK : 1);
      if (as("channel")) this.receivingUntil = this.seemsBusyUntil = this.now + duration;
    } else {
      this.busyUntil = this.now + duration + 0.3;
      this.receivingUntil = this.now + duration;
      this.lastSpoke = this.now;
      if (!beside) audio.squelch(reply.softly ? SOFT_CLICK : 1);
    }
    // A real carrier keeps the static down. What the ghost puts on the air has none.
    const noise = inHouse || beside ? () => {} : audio.dispatchNoise(duration, interference, !impostor || as("carrier"), 0.79);
    // Only what comes out of the set in their hand: what's said in the house, or beside them, covers where it's said (`sayAt`).
    const uncover = !inHouse && !reply.from && !beside ? audio.onLoud(this.holder.position, SPEAKER_COVERS, duration) : undefined;
    const cutStatic = () => {
      noise();
      uncover?.();
      spoken?.cut();
      placed?.cut();
    };
    // The ghost doesn't come to its own voice.
    // At the set, not `world.player`: while it's after a guest, that's their stand-in.
    const held = this.holder.position;
    if (!impostor) this.world.makeNoise(held, this.ghost.search ? SPEAKER_IN_SILENCE : SPEAKER_NOISE, this.holder);

    if (!impostor) this.unclear = interference > CRACKLES && !reply.speaker ? reply : null;
    const fromSet = Math.hypot(held.x - this.ghost.position.x, held.z - this.ghost.position.z);
    if (!impostor && !lost && fromSet < HEARS_SPEAKER && !reply.speaker && !this.tape) this.learn(reply.line);
    const text = lost ? "(static)" : garble(reply.line, interference);
    const delivery = Delivery.spoken(text, duration, reply.isLiving ? FALTERS : impostor || reply.speaker ? 0 : this.dispatch.unease);
    const speech: Speech = { reply, text, cue: lost ? "" : cue, lost, began: this.now, delivery, cutStatic };
    this.speech = speech;
    this.show("", duration + (cue ? ANSWER_WITHIN / 2 : 1.5) + (reply.linger ?? 0));
    if (!lost) {
      // Asking again shouldn't count twice.
      reply.heard?.();
      reply.heard = undefined;
    }
    this.updateSpeech();
    clock.after(duration, () => {
      if (this.speech !== speech) return; // cut off
      this.showSaid(speech, speech.text + speech.cue);
      this.speech = null;
      // Their carrier dropping. Only the radio's own: the house has no key to let go of.
      if (!impostor && !beside) inHouse ? audio.squelch() : audio.carrierDrop(reply.softly ? SOFT_CLICK : 1);
      else if (impostor && as("click")) audio.carrierDrop(reply.softly ? SOFT_CLICK : 1);
      // The static's still going if the clock was hurried. The voice is let finish: made in a worker, it can start late,
      // and cut now it lost its last syllable.
      noise();
      const linger = () => {
        spoken?.cut();
        placed?.cut();
        if (this.lingering === linger) this.lingering = null;
      };
      this.lingering = linger;
      clock.after(0.5, linger);
      // Once only, though it may be asked to be said again.
      const { ended } = reply;
      reply.ended = undefined;
      ended?.();
    });
  }

  /** Dispatch's words appear as they're said. */
  private updateSpeech() {
    if (this.speech) this.showSaid(this.speech, this.said(this.speech));
  }

  /** The words said so far, starting with the first. */
  private said({ text, lost, began, delivery }: Speech) {
    return lost ? text : delivery.said(this.now - began);
  }

  /** What's still to come takes up its space, so the line doesn't shift as it grows. */
  private showSaid({ reply, text, cue }: Speech, said: string) {
    this.put(reply.speaker ?? "Dispatch", said, (text + cue).slice(said.length));
  }

  private put(speaker: string, said: string, toCome: string) {
    // A sentence or two at a time, however long it is.
    const { from, to } = partOf(said + toCome, said.length);
    const key = `${speaker}${from} ${said}`;
    if (this.line.dataset.key === key && this.line.firstChild) return;
    this.line.dataset.key = key;
    const name = document.createElement("b");
    name.textContent = `${speaker}:`;
    const rest = document.createElement("span");
    rest.style.visibility = "hidden";
    rest.textContent = (said + toCome).slice(Math.max(from, said.length), to);
    this.line.replaceChildren(name, said.slice(from, to), rest);
  }

  /** The lure whose ask was in this line is given up when the line is cut off before it. */
  private forgetLure(reply: Reply) {
    if (reply.lure && this.ghost.lure === reply.lure) this.ghost.lure = null;
  }

  /** Dispatch stops in the middle of a sentence. */
  private cutOff(speech: Speech) {
    const said = this.said(speech);
    this.speech = null;
    this.lastCutAt = this.now;
    speech.reply.cut?.();
    if (speech.reply.inHouse) this.finishSignOff();
    this.receivingUntil = this.seemsBusyUntil = this.now;
    speech.cutStatic();
    this.show("", TAKEN_ABACK + 1);
    this.showSaid(speech, speech.lost ? said : `${said.replace(/[\s.,?!]+$/, "")}\u2014`);
  }

  private show(text: string, seconds: number) {
    const id = ++this.lineId;
    this.talk = null;
    this.line.textContent = text;
    this.line.classList.add("show");
    this.world.clock.after(seconds, () => id === this.lineId && this.line.classList.remove("show"));
  }
}

/** Choices as they're listed, with the key for each. */
function numbered(labels: string[]) {
  return labels.map((label, i) => `${i + 1}  ${label}`).join("\n");
}

/** The sentences of it to show, by how much has been said: as many as come to `MOST_SHOWN`, and where they start and end. */
function partOf(text: string, saidTo: number) {
  let from = 0;
  let to = 0;
  // Every letter has to be in one or another, or the end of it is never shown.
  for (const [sentence] of text.matchAll(/\.*[^.?!]+[.?!]*["']?\s*|[.?!]+["']?\s*/g)) {
    if (to > from && to - from + sentence.length > MOST_SHOWN) {
      if (saidTo <= to) break;
      from = to;
    }
    to += sentence.length;
  }
  return { from, to: Math.max(to, from) };
}

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const contactDelay = () => 110 + Math.random() * 70;

/** Drops words to static. */
function garble(text: string, interference: number) {
  if (interference <= CRACKLES) return text;
  return text
    .split(" ")
    .map((word) => (Math.random() < interference * 0.5 ? "..." : word))
    .join(" ");
}
