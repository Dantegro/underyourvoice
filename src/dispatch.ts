import type { Vector3 } from "./babylon";
import { caseNumber, rollOf, seedOf } from "./caseNumber";
import { WAVERS_ABOVE } from "./claim";
import type { Ghost } from "./ghost";
import type { ActionName, Signature } from "./ghostActions";
import { canBeLeftAs, isFirstVisit, record, siteOf, type Verdict } from "./endings";
import { APART, type Room } from "./house";
import type { Entry, EntryKind } from "./notebook";
import { isItsOwn, type Happening } from "./past";
import type { Sense } from "./search";
import type { Statement } from "./statement";
import { recall, remember } from "./storage";
import { speakingTime } from "./nerves";
import { sentence } from "./tape";
import { happened, may } from "./gags";
import { isMotel, isRoadside, isStation, site } from "./site";
import { shuffled, vary, The, the } from "./vary";
import type { World } from "./world";

/** Something dispatch has asked for. Optional, and noticed without reporting back. */
export interface Order {
  /** As dispatch says it. */
  line: string;
  /** What the officer says once it's done. */
  report: string;
  /** Called every frame; true once it's been carried out. */
  check(dt: number): boolean;
  /** Once they've said so. */
  done?(): void;
  /** Once it's been heard. */
  given?(): void;
  /** Done is enough: they've told dispatch already, some other way. */
  quiet?: boolean;
}

const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];
/** "a minute", or so many: never "1 minutes". */
const minutesOf = (minutes: number) => (minutes === 1 ? "a minute" : `${minutes} minutes`);
const upper = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}`;

const NEXT_TO_YOU = 2.5;
const NEARBY = 5.5;
const FAINT = 9;
/** How much nearer the ghost has to be than a heart for it to be all they hear. */
const DROWNS_OUT = 2.5;
const CANT_TELL_CHANCE = 0.12;
const HELD_HEAR_CHANCE = 0.5;
/** Rooms starting beyond these are in the middle of the house, and at the back of it. */
const FRONT_TO = 4;
const MIDDLE_TO = 10;

const OPENINGS = isStation
  ? [
      "a driver pulled in for gas and says somebody waved from the shop. That place closed when the old man died. Take a look around. I'll be in the car if you need me.",
      "got a noise complaint for that address. Nobody's supposed to be living there. Have a look, and call me if you need me.",
      "third call tonight about that garage. Caller hung up each time. See what's going on. I'll be out front, on this channel.",
      "someone reported lights on in there, and the place is empty. Walk it through for me. I'm here if you need anything.",
      "a trucker heard screaming from the workshop, then nothing. Probably kids. Check it out, and I'll be right here in the car.",
      "we had a call from the garage's own line. That line was disconnected years ago. Go and see who's in there.",
      "there's a kid not home tonight, a few miles up the road, and somebody saw that door open. Might be nothing. Go and see.",
      "somebody stopped on the forecourt to sleep and heard a child in there. Or a cat. Walk it through, and tell me which.",
      "that garage is meant to be locked up. A driver says it isn't, and says it isn't empty. Have a look for me.",
    ]
  : isMotel
  ? [
      "a truck driver says there's a light on in one of the rooms at that motel. It's been shut for years. Take a look around. I'll be in the car if you need me.",
      "got a noise complaint for that address. Nobody's supposed to be staying there. Have a look, and call me if you need me.",
      "third call tonight about that motel. Caller hung up each time. See what's going on. I'll be out front, on this channel.",
      "someone reported lights on in there, and the place is empty. Walk it through for me. I'm here if you need anything.",
      "somebody pulled in off the highway and heard screaming, then nothing. Probably kids. Check it out, and I'll be right here in the car.",
      "we had a call from the front desk of that motel. That line was disconnected years ago. Go and see who's in there.",
      "there's a kid not home tonight, a few miles up the road, and somebody saw that door open. Might be nothing. Go and see.",
      "somebody stopped in the lot to sleep and heard a child in there. Or a cat. Walk it through, and tell me which.",
      "that motel is meant to be locked up. A driver says it isn't, and says it isn't empty. Have a look for me.",
    ]
  : [
  "neighbors say there's noise in that house and nobody's answering. Take a look around. I'll be in the car if you need me.",
  "got a noise complaint for that address. Nobody's supposed to be living there. Have a look, and call me if you need me.",
  "third call tonight about that house. Caller hung up each time. See what's going on. I'll be out front, on this channel.",
  "someone reported lights on in there, and the place is empty. Walk it through for me. I'm here if you need anything.",
  "a neighbor heard screaming, then nothing. Probably kids. Check it out, and I'll be right here in the car.",
  "we had a call from inside that house. That line was disconnected years ago. Go and see who's in there.",
  "there's a kid not home tonight, two streets over, and somebody saw that door open. Might be nothing. Go and see.",
  "somebody walking a dog heard a child in there. Or a cat. Walk it through, and tell me which.",
  "that house is meant to be locked up. The neighbors say it isn't, and they say it isn't empty. Have a look for me.",
];

/**
 * Before the player goes in. It's how they come to hear their own heart, and to know that dispatch can. The mic is the county's,
 * for an officer who goes down in a building, and checked like any other kit (2026-12-09, notes/log.md "Why a heart"): what
 * else it's good for isn't said until a call has been caught.
 */
const MIC_CHECKS = [
  "You're on a chest mic. County puts one on anybody I send inside, in case you go down. Say nothing a moment, and let me check it.",
  "Before you go in. That mic on your chest is the county's. It gets more than your voice. Don't talk, I'm checking it.",
  "Chest mic check. It's so I know you're still on your feet in there. Not a word. Let me hear it's working.",
];
/** The second visit: the same thing, put another way, and why they listen longer than the county asks. */
const MIC_CHECKS_SECOND = [
  "Chest mic again. Quiet. County wants to know you're on your feet. I listen for more than that.",
  "Same as last time. Not a word. A voice can be anybody's. What's under it can't.",
];
/** Once they know what it is. */
const MIC_CHECKS_AGAIN = ["Chest mic. Quiet a second.", "Mic check. You know how this goes.", "Same as always. Not a word."];
const MIC_CHECKED = "micChecked";
/** Whether they've been told where to start in the motel: once, on their first visit there, whenever it comes. */
const MOTEL_SHOWN = "motelShown";
/** When the player once signed for calls that weren't theirs, and when they last signed for none. */
const MIC_CHECKS_STANDING = [
  "The last 12 signed for things they never said. So, not a word. Let me hear you.",
  "Mic check. The last statement's still wrong. I want to be sure of you.",
  "Quiet. I've got calls on file that nobody made. Let me hear a heart.",
];
const MIC_CHECKS_CLEAN = ["Last statement was clean. Every line had a heart. Same again. Quiet.", "Mic check. Only one voice on the last tape. Let's keep it so."];
const MIC_HEARD = (bpm: number) => [`There you are. ${bpm}. Go on in.`, `${bpm}. That's you. I'd know it now. Go ahead.`, `Got you. ${bpm}. Keep it down there, if you can.`, `${bpm}. Working. The last 12 ran slower. Go on in.`];
/**
 * Why they listen, in one breath, the first time a call is ever caught: the reason comes with the rule, not four confidences
 * later (2026-12-09). It's the 12 before in short, and holds for every way that story ends.
 */
const WHY_THEY_LISTEN = "I had a 12 in there before you. Something called in as them all night, and I answered every one. I only found it on the tape, after.";

/** Whoever had the call sign before. Dispatch answered them all night, and how that ended is why they listen for a heart. */
const BEFORE = {
  who: isMotel ? [
        "There was a 12 before you. Same call sign. They sent them to the same motel, and I was on that night too.",
        "You're not the first 12, you know. They gave you the number back after. I had the last one on this channel.",
        "I had another 12 once, in that motel. They told me it was bad luck to give the number out again. Then they gave it to you.",
      ] : [
    "There was a 12 before you. Same call sign. They sent them to the same house, and I was on that night too.",
    "You're not the first 12, you know. They gave you the number back after. I had the last one on this channel.",
    "I had another 12 once, in that house. They told me it was bad luck to give the number out again. Then they gave it to you.",
  ],
  calls: isMotel ? [
        "They called in all night. Every ten minutes, polite as you like. I answered every one.",
        "Kept calling in. Office is clear, corridor's clear. Over and over. I wrote it all down.",
        "I talked to them till it got light. They never asked to come out. I thought that was nerve.",
      ] : [
    "They called in all night. Every ten minutes, polite as you like. I answered every one.",
    "Kept calling in. Kitchen's clear, hall's clear. Over and over. I wrote it all down.",
    "I talked to them till it got light. They never asked to come out. I thought that was nerve.",
  ],
  end: isMotel ? [
        "They found them sitting in the car. Had been since two, the doctor said. I'd logged their last call at five.",
        "They'd walked out at two and gone home. Slept right through. It was still calling me at five, in their voice.",
        "When we opened the door there was nobody. The radio was on the corridor floor, warm. Keyed down.",
      ] : [
    "They found them sitting in the car. Had been since two, the doctor said. I'd logged their last call at five.",
    "They'd walked out at two and gone home. Slept right through. It was still calling me at five, in their voice.",
    "When we opened the door there was nobody. The radio was on the hall floor, warm. Keyed down.",
  ],
  tape: [
    "I played the tape back, after. Under the early calls there's a heart. Under the rest there's nothing. I never noticed. I notice now.",
    "You can't hear a heart under a live call. Only on the tape, with the voice turned down. Theirs stops a little after two. So now I listen.",
    "It took me a year to play that tape. There's a heart on it, and then there isn't, and I'm saying 'copy' the whole way through. That's why I listen for yours.",
  ],
};
/**
 * One of the lines they left standing, by a roll of its own so that a stored statement takes none from the case's (`?case=`), and
 * where it was said only if this house has that room: the last visit was often another house.
 */
function standingLine({ standing }: Statement, house: World["house"], roll: () => number) {
  const here = standing.filter((s) => Object.values(house.rooms).some((r) => r?.name === s.from));
  const options = here.length ? here : standing;
  const { at, from, text } = options[Math.floor(roll() * options.length)];
  return { at, text, where: here.length ? `, from ${the(from)}` : "" };
}
const STANDING_PART = 11;

/** The same, when the 12 before was the player. All of it is what they really left behind. */
function beforeYou(statement: Statement, house: World["house"], roll: () => number) {
  const { standing, out, wasTaken } = statement;
  const { at, where, text } = standingLine(statement, house, roll);
  const count = standing.length === 1 ? "There's one line on it nobody" : `There are ${COUNTED[standing.length] ?? "more"} lines on it nobody`;
  return {
    who: ["There was a 12 here before you. Same call sign. Same voice, near enough.", "You're not the first 12 through that door. You move about the place just like the last one."],
    calls: [`${at}${where}, they told me: "${sentence(text)}" I said copy.`, `One of theirs was "${sentence(text)}" ${at}${where}. I wrote it down and thought nothing of it.`],
    end: wasTaken ? [`They signed off at ${out}. I saw them out, and drove them home. They never said a word. I don't know who I drove.`, `${out}, somebody walked out of there and got in my car. I said good night to it. They were still inside.`] : [`They came out at ${out}. I saw them out, and they signed. Then the radio keyed up, inside, and I answered it.`, `${out}, they walked out of there and put their name to all of it. And something knocked on the door behind them.`],
    tape: [`I played their statement back, after. ${count} alive said. That's why I listen for a heart.`, `I went back over the statement. ${count} with a heart could have made. I signed off on it. Now I listen.`],
  };
}
/** Said out loud, so in words. Six at most are kept. */
const COUNTED = ["no", "one", "two", "three", "four", "five", "six"];

/** How much the player has to have told them, or caught, for each part of it. A catch counts as two. */
const CONFIDES_AFTER = [1, 3, 5, 7];

/** Asked out of the blue, so being asked gives nothing away about what's real. */
const QUESTIONS = [
  "Anything to report?",
  "It's gone quiet. What's happening in there?",
  "Talk to me. What have you got?",
  "Checking in. Seen anything?",
  "How's it looking in there?",
  "You've been quiet a while. Anything?",
  "Need something for the log. What have you got?",
  "Still with me? What's going on?",
  "Haven't heard from you. Everything okay?",
  "Give me an update when you can. What have you seen?",
  isRoadside ? "Run me through it. What's the place like?" : "Run me through it. What's the house like?",
  "Anyone in there with you?",
  "Status check. Anything for me?",
  "Where are you at in there? Anything?",
];

/** Asked instead of those, the more they've been told. */
const UNEASY_QUESTIONS = [
  "12, status check. You all right in there?",
  "12, I need a status. Talk to me.",
  "12, I've been through your log twice now. Anything new?",
  "12, sarge is standing over me asking about you. What have you got?",
  "12, you still with me? Give me a status.",
];

/** Asking after something the player told them, by when they said it. */
const RECALLING = (what: string, at: string) => [
  `12, your report from ${at}, ${what}. Anything since?`,
  `12, need an update on ${what}.`,
  `12, going back to ${at}. Anything more on ${what}?`,
];
const RECALL_CHANCE = 0.25;

/** Once the ghost makes a better 12 than the player does. */
const WAVERING_QUESTIONS = [
  "You sounded calmer the last time you called. What's going on?",
  "I've had you on here more than I've had you answering. Anything?",
  "You don't sound like you. What have you got?",
  "One minute you're chatty, the next I can't raise you. Which is it?",
];
const WAVERS_CHANCE = 0.6;

/** Once the house has hold of them. */
const HELD_QUESTIONS = [
  "I want you out of there. Slowly. What's between you and the door?",
  "There's a beat on this line when you're not on it. What's happening in there?",
  "Is it still going? Is it still yours?",
  "Anyone in the room with you? Listen before you answer.",
];
const HELD_CHANCE = 0.6;
/** How well the ghost knows the player's heart for dispatch to go by it. */
const SOUNDS_RIGHT = 0.6;

/** Asked to prove it's them, before dispatch does anything for them. */
const CHALLENGES = [
  "Hold on. Before I do. Don't talk. Let me hear you.",
  "Say nothing for a second. I want to know who's asking.",
  "Wait. Quiet. I'm not doing anything till I've heard a heart.",
];
const CHALLENGES_CALLED = ["Hold on. I've had you on here tonight when it wasn't you. Don't talk. Let me hear you.", "You've got a way of calling me that isn't you. Quiet. Let me hear a heart."];
const CHALLENGES_AGAIN = ["Again. Not a word, and don't move.", "Same as before. Let me hear you.", "Once more. Stand still."];

/** What dispatch calls things they've been told about before. */
const NAMES: Partial<Record<EntryKind, string>> = {
  footsteps: "footsteps",
  knock: "that knocking",
  door: "the doors",
  lights: "the lights",
  radio: "that radio",
  walkie: "a voice on this channel",
  throw: "things being thrown",
  flare: "that lamp",
  drip: "dripping",
  "shut in": "being shut in",
  beckon: "that tapping",
  fall: "somebody falling",
  latch: "the front door locking",
  echo: "those extra footsteps",
  undo: "doors not being how you left them",
  deaden: "a light that won't come on",
  stand: "those bare feet",
  mimic: "things thrown after you throw them",
  bare: "curtains not being how you left them",
  "sign off": "something signing off for you",
  hold: "that heartbeat",
  flashlight: "your flashlight",
  phone: "that telephone",
  scrawl: "what's written on the walls",
  attic: isRoadside ? "whoever's on the roof" : "whoever's in the attic",
  window: "the windows",
  curtain: "the curtains",
  rock: "that chair",
  ring: isRoadside ? "the keys" : "the bells",
  static: "the televisions",
  housekeeping: "whoever's knocking",
  disturb: "that card",
  unlock: "the end room",
  renumber: "the numbers on the doors",
  chain: "those chains",
  rummage: "cupboards and drawers",
  ransack: "everything being open",
  water: "water running",
  play: "the piano",
  crack: "doors not staying shut",
  gape: "doors opening wide",
  creep: "doors easing open",
  whisper: "whispering",
  scratch: "that scratching",
  sway: "the lamps",
  figure: "someone in there",
  exit: "the front door",
  call: "your radio keying itself",
  lure: "it getting that close",
  alone: "where it goes",
  search: "it looking for you",
  tend: "things being moved",
  answer: "something answering you",
  parrot: "your own voice calling",
  voice: "somebody small in there",
  hand: "a hand on your coat",
  settle: isRoadside ? "the building creaking" : "the house creaking",
  eased: "it going quiet",
  sob: "somebody crying",
  snap: "that camera",
  taunt: "it saying you did it",
  near: "it keeping just out of sight",
  follow: "it coming in after you",
  contrary: "it undoing what you do",
  unsettle: "things at your back",
  residual: "those sounds that come back the same",
  sit: "something sitting down",
  sill: "feet behind a door",
  brush: "something brushing past",
  flush: "that toilet",
  rehearse: "your call sign being practised",
  bits: "knocks being finished",
  reply: "the piano answering",
  roll: "that ball",
  thread: "footsteps going room to room",
  both: "two at once",
  tread: "footprints",
  fixate: "things put where you stood",
  den: "something hiding",
  smell: "that smell",
  habit: "the same thing again and again",
  relive: "those voices",
  overhear: "your voice on that set",
  toll: "that bell",
  touch: "being touched",
  fuse: "the lights going at once",
  pump: "the pump",
  coldroom: "the cold room",
  horn: "that car",
  glimpse: "something half seen",
  stuck: "doors that won't slam",
  sigh: "it sitting over you",
  listened: "what you heard through the walls",
  dial: "the pump's dial",
  key: "that key",
  wait: "it waiting for you",
};

/**
 * As a dispatcher keeps a log: by when each report came in. Names only ever follow "of", "on" or "about", since some are
 * things it did, which can't stand alone.
 */
const TOLD_TWICE = (what: string, first: string) => [
  `Copy. Second report of ${what}. First one I've got at ${first}.`,
  `Received. Logging it with your ${first}.`,
  `Same as your ${first}? ...Copy. Logged.`,
  `Copy, 12. That's two on ${what}. I'll keep a count.`,
];
const TOLD_OFTEN = (what: string, first: string, last: string, count?: string) => [
  ...(count ? [`Copy. That's ${count} reports of ${what} since ${first}.`, `Received. That makes ${count}. Last one was ${last}.`] : []),
  "Adding it to the others. Supervisor's going to want to see this log.",
  `Logged. That's another on ${what}, 12. I'm not going to stop writing them down.`,
];
const REMEMBER_CHANCE = 0.6;

/** What two things the player told them might add up to, in either order. Each is only said once. */
const CONNECTIONS: { kinds: [EntryKind, EntryKind]; line: string }[] = [
  { kinds: ["footsteps", "door"], line: "Copy. Footsteps, and now doors. Sounds like it's moving room to room, 12." },
  { kinds: ["footsteps", "knock"], line: "Footsteps and knocking. Treat that as one subject till you know different." },
  { kinds: ["footsteps", "figure"], line: "Copy. Then I'm putting the footsteps down to your subject." },
  { kinds: ["lights", "flashlight"], line: isRoadside ? "The lights in there, and now yours. Have you got a spare on you, 12?" : "House lights, and now yours. Have you got a spare on you, 12?" },
  { kinds: ["radio", "walkie"], line: "The radio in there, and now this channel. I'm logging both as unknown voice." },
  { kinds: ["window", "curtain"], line: "Windows and curtains. Stay out of view of the glass, 12." },
  { kinds: ["knock", "window"], line: "Knocking, now the windows. Check your points of entry, 12." },
  { kinds: ["throw", "figure"], line: "Subject in there, and things being thrown. Keep your distance, 12. Don't engage." },
  { kinds: ["undo", "deaden"], line: "Your doors, and now your light. Whatever it is, it's watching how you work." },
  { kinds: ["undo", "stand"], line: "Changing your doors, standing where you stood. It's been watching you, 12." },
  { kinds: ["door", "exit"], line: "Inside doors, and now the front. Keep that exit in mind, 12." },
];
const CONNECT_CHANCE = 0.5;

/** What makes dispatch uneasy twice as fast. */
const ALARMING = new Set<EntryKind>(["figure", "walkie", "exit", "hold"]);
const UNEASY_AFTER = 6;

/** Below this much light, as they'd trust it, the player is in the dark, and how often that's what dispatch says to a frightened one. */
const DARK = 0.2;
const DARK_CHANCE = 0.6;
/** Said first, when they can hear that the player is frightened. */
const STEADYING = ["Keep that heart down. You're not the only one who hears it.", "You're breathing hard.", "Slow down.", "Breathe first.", "Easy. I'm here.", "I can hear it in your voice."];
const STEADY_CHANCE = 0.6;

/** Told of somebody seen a third time and after: it costs the officer, whether or not anybody was there. */
const DOUBTED = (count: string) => ["Copy... You're sure, 12?", "Another one. ...Copy. I'm writing it down.", `That's ${count} now, 12. I'm not saying you didn't. I'm saying it's ${count}.`, "Copy. When did you last eat, 12? ...Never mind. Go on."];
const COUNTS = ["three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const SEEN_AGAIN = ["Second sighting. Same description? ...Copy.", "Copy. That's your second sighting, 12. Logged.", "Again? Copy. I'll put it with the first."];

/** Reactions to what the player chooses to tell. They never explain it away. */
const REACTIONS: Partial<Record<EntryKind, string[]>> = {
  sob: [
    "Crying? How small did it sound? ...Get near it, keep still, and have me listen. If there's a heart, I'll hear it.",
    "Could be a kid. Could be something that knows we're looking for one. Let me listen before you go to it.",
    "Don't call out to it. A kid that's hiding won't come out for a voice. Get close, and ask me to listen.",
  ],
  taunt: ["Did what? ...Don't argue with it. You weren't here. I can say so.", "It wants somebody to pin it on. It doesn't get to pick you.", "Don't answer it. Whatever it says you did, it's the one saying it."],
  near: ["It hadn't gone, then. Don't go round after it.", "Let it keep its distance. Keep yours.", "Where you saw it? ...Stop going to where you saw it."],
  follow: ["It opened your door? ...Then don't stand where it can see you from it.", "If it came in, it's in there with you. Go out the other way.", "Shut it again. It wants to see whether you will."],
  contrary: ["Undone behind you? ...Then it's keeping up with you. Do less, for a bit.", "It's answering whatever you do. Don't give it so much to answer.", "Leave things how they are for a while. See what it does with nothing."],
  unsettle: ["Behind you? ...Don't stand with your back to a wall in there.", "It doesn't want you settled. Keep moving.", "Pick somewhere else to stand. Then somewhere else again."],
  residual: [
    "The same each time? Like a tape. ...Then listen to all of it, the way you'd listen to one.",
    "Note where you were standing. It may be telling you what happened, and where.",
    "If it's the same to the second, it isn't happening now. Something did, though. Listen to it again.",
  ],
  tend: ["You're sure where you'd put it? ...Then somebody wants it somewhere else.", "Note which one it moved. And which one it didn't.", "Put it down again, somewhere else. See if it minds."],
  // Calling out answered, and as much what they did answered back (`answers.ts`): a door, a light, a step, their own words.
  answer: ["It answered you? ...Then it's listening to everything you do. Give it less.", "Whatever you do in there, it does something back. Don't answer it back.", "Copy. If it's a voice, get close and have me listen. If it's not, leave it."],
  reply: ["Your notes? ...Then play something else. See what it does with that.", "That piano came with the old couple. Nobody ever moved it out."],
  roll: ["It rolled it back. ...Somebody liked that game, once.", "That'll be the kid's ball. From the family. ...Don't throw it again."],
  overhear: ["Your own voice. ...Then whatever's in there is listening to this channel. Watch what you say.", "That set was the lodger's. He kept it on all night, they said."],
  fuse: [`Half the house gone dark? ...The board's ${isMotel ? "behind the desk" : isStation ? "over the bench in the workshop" : "in the passage"}. Go and look at it, and take your light. Don't run.`, "All at once? That's the fuse, 12. Find the board. Whatever pulled it might still be by it."],
  touch: ["Touched you? ...Move. Don't stand still for it again. Keep walking, and keep talking to me.", "Where are you standing? ...Get your back to a wall, 12."],
  toll: ["A bell. ...Don't ring it again, 12. Whoever it's for isn't you.", "That'll be the bell from the sickroom. From when there was a nurse in the house."],
  relive: ["Voices. ...Copy. There's nobody else on the property, 12. I'd know.", "Two of them. ...Don't go in, 12. Not yet. Just listen."],
  parrot: ["I heard you call that. Just now. I thought it was you.", "Then it's got your voice, and what you call out. Call out less."],
  voice: ["How small? ...Get near it, and have me listen in.", "Could be somebody. Could be it knows what you'd come to.", "Stand by it and ask me to listen. If there's a heart, I'll hear it."],
  hand: ["Don't turn round. Ask me to listen.", "Whose? ...Stand still. Let me count.", "Can you hear them walking? ...Listen for that."],
  settle: isRoadside ? ["Old building. It does that.", "Copy. That could be anything.", "Could be the pipes. Could be."] : ["Old house. It does that.", "Copy. That could be anything.", "Could be the pipes. Could be."],
  snap: ["Leave it where it is.", "There's no film in that. The last 12 used all of it."],
  eased: ["Quiet isn't the same as gone.", "It let you be? ...Copy. Don't thank it.", "It went quiet? ...I don't like that either."],
  "sign off": ["I heard you say it. I'd have sworn to it.", "I'd have let it walk. I'd have said good night to it."],
  undo: ["You're sure? ...No. I believe you.", "Then something knows which way you leave them.", "Do it differently next time. See if it minds.", "It's been behind you, then. Copy."],
  deaden: isMotel ? ["Was it working before? ...Then it isn't the bulb.", "It picked that one, did it? Copy. Use your flashlight.", "Power's on to the whole building, officer. I can see it from here."] : ["Was it working before? ...Then it isn't the bulb.", "It picked that one, did it? Copy. Use your flashlight.", "Power's on to the whole house, officer. I can see it from here."],
  stand: ["Which way are they facing? ...Copy.", "Don't stand in one place too long.", "That close to where you stood. And you never heard it. Copy."],
  bare: ["Leave them how they are now. Don't go drawing them again.", "Then somebody wants you looking out. Or wants to see in.", "You're sure you drew it? ...Okay. Copy."],
  mimic: ["You threw first? ...Copy. Stop throwing things.", "Then it's watching your hands.", "Don't start a game with it, officer."],
  alone: ["You watched it? ...And it never knew. Copy."],
  search: ["If it comes again, get in somewhere small. Turn me off if you have to, I'm loud. Just don't stay off long.", "Looking for what? ...For you. All right. Light out, and stand still, if it comes again.", "Keep that heart down when it does. It can't see in the dark any better than you.", "Throw something. Anything. Let it go and look at that.", "Copy. If it looks again, be somewhere else."],
  lure: ["I never told you to do that. I never called.", "Who told you to? ...It wasn't me.", "Listen to me. Check the time before you do anything I say."],
  call: ["It isn't stuck, is it? I've been hearing you fine.", "Every time it's keyed up tonight, there's been somebody talking.", "Copy. I took that for you."],
  footsteps: [
    "Copy. It's you in there and me out here. That's everybody.",
    "Copy. I've had my eyes on that door, officer. Nobody's followed you in.",
    "Footsteps. Copy. Don't follow them.",
    "Were they coming or going? ...No, never mind.",
    "How heavy? ...All right. Keep your light up.",
    "If they stop when you stop, tell me.",
  ],
  knock: [
    "Copy knocking. Don't answer it.",
    "The last caller said the same.",
    "How many? ...All right.",
    "Don't knock back. Copy?",
    "From inside the walls, or outside? Don't go and check.",
    "Copy. It's in the report from last winter, too.",
  ],
  door: [
    "Copy. Keep a clear path to the exit.",
    "Doors. That's in the old reports too.",
    "Don't let one close behind you.",
    "Copy that. Which ones did you leave open?",
    "Did you see a hand on it? ...Good. I think.",
    "Keep count of which ones are shut.",
  ],
  lights: isMotel
    ? [
        "Power company shows no faults on that stretch of road.",
        "Copy. Keep that flashlight close.",
        "Nobody else in there to flip a switch, officer.",
        "If they go out, stay where you are.",
        "At least there's power. Keep moving.",
        "Copy. Somebody's home, then. Be careful.",
      ]
    : [
    "Power company shows no faults on that street.",
    "Copy. Keep that flashlight close.",
    "Nobody else in there to flip a switch, officer.",
    "If they go out, stay where you are.",
    "At least there's power. Keep moving.",
    "Copy. Somebody's home, then. Be careful.",
  ],
  radio: [
    "That's not us, officer.",
    "Nothing's broadcasting on that band.",
    "Copy. Don't listen to it.",
    "A voice. Copy. Did it know your name?",
    "If it starts answering you, turn it off and walk away.",
    "Was it talking to you, or to someone else?",
  ],
  walkie: [
    "That wasn't me, officer.",
    "Nobody else is on this channel.",
    "I didn't send anything. What did it say?",
    "I've got nothing on this end. Not a click.",
    "Copy. If it says your name, don't answer.",
  ],
  throw: [
    "Keep moving. Don't stand in one place.",
    "Things don't move on their own, officer.",
    "At you, or near you?",
    "Copy. Keep something solid at your back.",
    "It's getting your attention. Don't give it.",
    "Put down anything you're carrying.",
  ],
  flashlight: [
    "That's a new flashlight, officer.",
    "Copy. If you can't see, don't move.",
    "Find a light switch, just in case.",
    "Same thing happened to the last unit.",
    "That means it's close. Somebody wrote that in the file.",
    "Copy. Count to ten. It comes back, they say.",
  ],
  window: isMotel
    ? [
        "That place was locked up, officer.",
        "Copy. Shut it, and stay away from the glass.",
        "Nothing should be able to open those.",
        "Windows. Copy. Was anything outside?",
        "Did it get colder in there?",
        "Don't lean out to look.",
      ]
    : [
    "That house was locked up, officer.",
    "Copy. Shut it, and stay away from the glass.",
    "Nothing should be able to open those.",
    "Windows. Copy. Was anything outside?",
    "Did it get colder in there?",
    "Don't lean out to look.",
  ],
  curtain: [
    "Copy. Don't look behind it.",
    "Curtains. Copy.",
    "Leave it alone.",
    "Is the window behind it shut?",
    "Someone looking out, or looking in?",
    "Copy. Pull them all open, if it helps.",
  ],
  flare: ["Brighter? Not just out? ...Copy.", "Was the glass hot?", "That's not how a bulb goes, officer."],
  drip: ["There's nothing in those pipes to drip.", "Copy. Dripping on what?", "Check your boots aren't wet."],
  "shut in": ["Bolted? Which side was the bolt on?", "Copy. Don't fight the door. Wait.", "Was it in there with you? ...Don't answer that."],
  beckon: ["Did you look?", "It wants your attention. I'd think about whether to give it.", "Copy. Then it knows exactly where you are."],
  fall: ["I'm not showing anyone else in there to fall.", "One person, or two?", "Copy. Did anybody get up?"],
  echo: ["Copy. Then it's keeping up with you.", "How many more? One? ...Copy.", "Walk, and stop, and tell me if it does it again. No. Don't."],
  hold: ["In the walls. And it goes when yours goes? ...Come out of there. Slowly.", "I've been hearing it on your mic. I thought it was you. Listen to it. If it goes wrong, it's in the room.", "Whose does it sound like? ...Then you'll know when it isn't."],
  latch: ["Copy. Nobody out here touched it.", "It locked itself? Stay where I can hear you.", "Give it a moment. Step back from it, maybe."],
  phone: isMotel ? ["That line was cut off years ago, officer. ...Did you answer it?", "I've got no number for that place. Nobody has.", "Copy. If it says a time, write it down."] : ["That line was cut off years ago, officer. ...Did you answer it?", "I've got no number for that house. Nobody has.", "Copy. If it says a time, write it down."],
  scrawl: ["Word for word? ...You told that to me. Nobody else was on here.", "Don't read it out.", "Is it what you said, or what's on the log? Think about it."],
  attic: isRoadside ? ["There's no way up on that roof from inside. Copy.", "Stop walking. ...Did it stop?", "Nobody's been up there since it closed."] : ["That hatch is nailed. Both sides, it says here. Copy.", "Stop walking. ...Did it stop?", "Nobody's been up there since they built it."],
  rock: ["Don't sit in it.", "Is it still going? ...Don't put a hand on it to stop it.", "Leave it. Let it stop by itself."],
  ring: isRoadside
    ? ["The keys? Nobody's handed one of those out since it closed.", "Copy. Which one? ...Then that's where it was. Was.", "Don't go because you're called."]
    : ["Bells? Nobody's answered those since they were put in.", "Copy. Which one? ...Then that's where it was. Was.", "Don't go because you're called."],
  rummage: ["Is anything missing?", "Looking for something, then. I wouldn't help.", "Copy. Leave it how it is."],
  ransack: ["Everything? ...And you heard nothing. Copy.", "Don't go putting it all back.", "How long were you out of there? ...Copy."],
  water: isMotel ? ["Water's been shut off out there for years.", "Copy. Turn it off, if it'll turn.", "That can't be, officer. They capped it. ...Copy."] : ["Water's been off at the street for years.", "Copy. Turn it off, if it'll turn.", "That can't be, officer. They capped it. ...Copy."],
  play: ["Was it a tune? ...Good.", "Nobody's tuned that since it went in. Copy.", "Copy. Don't sit down at it."],
  crack: ["Copy. Shut it and put something against it.", "How wide? ...Wide enough.", "Copy. Don't put your eye to it."],
  gape: ["Anyone in the doorway?", "It's being polite, then. Let it go first.", "Copy. Wait till it stops before you go near."],
  creep: ["Copy. Don't look through the gap.", "Shut it again. Then tell me if it stays.", "How far open? ...Keep an eye on that."],
  whisper: ["Don't answer it.", "Copy. If it was words, I don't want to know which.", "Was it talking to you?"],
  scratch: ["From which side?", "They've had pest control out there. Twice.", "Copy. Keep away from that wall."],
  sway: ["Are the windows shut?", "Copy. Don't watch the light. Watch what it isn't lighting.", "Something's walking about, then. Or hanging on it. Sorry. Copy."],
  figure: isMotel
    ? [
        "Say again? That place is supposed to be empty.",
        "Copy. Don't go near it.",
        "...Copy. What did it look like? Actually, don't tell me.",
        "If you want out, the door's your call.",
        "Nobody here is going to laugh at you. Keep your distance.",
        "Copy. Don't turn your back on where it was.",
      ]
    : [
    "Say again? That house is supposed to be empty.",
    "Copy. Don't go near it.",
    "...Copy. What did it look like? Actually, don't tell me.",
    "If you want out, the door's your call.",
    "Nobody here is going to laugh at you. Keep your distance.",
    "Copy. Don't turn your back on where it was.",
  ],
  glimpse: [
    "Copy. Did it know you saw it?",
    "Only part of it? Give corners some room, then.",
    "If it's hiding, let it hide.",
    "That's how it starts, going by these.",
  ],
  shadow: [
    "Copy. Is there anyone in the room with you?",
    "Check where the light's coming from. Then don't think about it.",
    "Keep your own shadow in front of you.",
    "Somebody else said that. Same wall, I'd bet.",
  ],
  exit: [
    "Stay calm. Wait, then try it again.",
    "Copy. Don't stop trying that door.",
    "Give it a few seconds. Don't turn your back.",
    "It opened fine for you on the way in. Try again.",
    "The last unit waited it out. You can too.",
  ],
  // Every other kind of note, each with its own (2026-12-12): until then most had only "Copy that."
  sit: ["Went down like somebody sat? ...Don't sit there yourself, 12.", "Nobody sat on it. I'm writing down that nobody sat on it.", "Leave it be. Let it get up in its own time."],
  sill: ["Feet, behind the door? ...Then don't open it. Not yet.", "Watch the light under it. If it changes, tell me.", "Copy. Stand back from that door. Let whoever it is go first."],
  brush: ["Brushed past? ...Then something went by you close enough to touch.", "The coats. ...Copy. Don't stand by them.", "Something's going about in there like it lives there, 12."],
  flush: ["There's no water to that house. ...I've got the bill.", "Copy. I'm not even going to ask.", "Don't go in to look. Somebody might be finishing up."],
  rehearse: ["Your call sign? ...Then it's learning to be you. Don't talk near it.", "Copy. If I hear you, I'll ask you something only you'd know.", "It's practising. Keep it short on here, 12. Every word's a lesson."],
  bits: ["It finished the knock? ...Don't start one again.", "Copy. Then it's keeping time with you.", "Half a knock, and it knew the rest. Don't give it the other halves."],
  thread: ["Walking where? ...Don't follow it. Let it walk.", "Copy. Keep a wall between you and it.", "Count the steps if you can. If they stop, you stop."],
  both: ["Both at once? ...Then it isn't only the one, or it's quicker than it should be.", "Two places, same moment. Copy. I'm logging both.", "Stay where you are. Don't go to either."],
  "as other": ["That wasn't them. Whoever calls you anywhere, check with me first.", "Copy. From here on, nobody sends you into a room but me."],
  tread: ["Prints? ...Whose, 12? Don't put your boot next to them.", "Copy. Mind where you walk. It's minding where you walk.", "Leave them. I want them there in the morning."],
  fixate: ["Where you stood? ...Then it's keeping track of you.", "Copy. Don't stand there again.", "Leave it how it is. Don't pick it up."],
  static: ["Snow on a set with no power. ...Copy. Don't stand in front of it.", "Leave it on. Switching it off won't help, and you'll be by it.", "The televisions. ...Turn your back to the screen, 12. Not to the room."],
  housekeeping: ["Don't say come in. Whatever you do.", "There's no housekeeping. There's been no staff since it shut.", "Copy. If it knocks again, keep quiet. Let it think the room's empty."],
  disturb: ["Turned over? ...Somebody wants in, then.", "Copy. You didn't hang it. I believe you.", "Leave the card. Don't touch it again."],
  unlock: ["The end room? ...Nobody's had a key to it in years.", "Don't go in just because it opened.", "Copy. Is anybody in the doorway? ...Don't go and see."],
  renumber: ["Write down what it says now. Then look again in a minute.", "Copy. Go by where the room is, not what it says.", "The numbers. ...Don't trust a door because of what's on it."],
  chain: ["From inside? ...Then who's inside, 12?", "Don't reach in for it. Back off.", "Copy. Knock first. Then wait."],
  misread: ["That's not what I've got. I never read you that.", "Whatever you were told on that, it wasn't from this desk."],
  den: ["Don't put your hand in anywhere, 12.", "It's hiding? ...Then let it hide. You keep moving.", "Copy. Leave that one. Don't look in again."],
  smell: ["What kind of smell? ...No. Don't go looking for where it comes from.", "Copy. If it gets stronger, it's closer. Tell me.", "The callers had that too. Keep breathing through your mouth."],
  habit: ["Same as before? ...Then it's still doing what it did.", "Copy. Like it never stopped. Note when it comes.", "It's not doing it for you, 12. It's just doing it."],
  pump: ["What did it stop at? ...Write it down. All of it.", "Copy. There's no power out there. There's been none in years.", "Note the number. Don't go out to it."],
  coldroom: ["Shut in? ...Find the release. Slow. Your hands will go first.", "Copy. Prop it next time. With anything.", "Talk to me while you work it. Keep talking."],
  horn: ["No battery in it. ...Copy. Get out of its lights.", "Don't stand in front of it.", "Copy. Leave the car alone, 12. It isn't anybody's now."],
  wait: ["Was it waiting for you? ...Copy. Don't go where it's been waiting.", "It got there first. Copy."],
  stuck: ["It couldn't shut it? ...Good. Leave it open.", "Something's slamming doors and they won't take. Stay out of the doorways.", "Copy. Don't go and help it."],
  sigh: ["It sat over you? ...Don't move. Don't answer it.", "Tired of looking. ...Good. Let it be tired.", "Copy. Stay under till it's gone."],
  listened: ["Copy. Write down how it went. Fast, slow, or nothing.", "What you hear through a wall's not proof. But it's something.", "Copy. If it was too steady, don't knock."],
  key: ["The one with no number? ...Copy. Keep it on you.", "Copy. That key's not on the inventory. Never has been.", "Keep it in your pocket, 12. Not your hand."],
  dial: ["Copy. Read it me again. ...Logged.", "Gallons, or a year. ...Write down both.", "Copy. I'll look it up when I can."],
};
const OTHER_REACTIONS = ["Copy that.", "Copy. Stay sharp in there.", "Copy. It's going in the log.", "Copy. Keep telling me."];

const HAUNTING_CLUES: Record<Ghost["haunting"]["name"], string[]> = {
  grieving: isMotel
    ? [
        "Drivers who sleep in the lot hear crying from in there. Same time, most nights.",
        "One note here says it keeps going back to the same room.",
        "Somebody wrote: it isn't after anybody. It's sorry.",
        "A caller covered every mirror before she'd stay the night. Said it couldn't stand to see itself.",
      ]
    : [
    "Neighbors hear crying from that house. Same time, most nights.",
    "One note here says it keeps going back to the same room.",
    "Somebody wrote: it isn't after anybody. It's sorry.",
    "A caller covered every mirror before she'd stay the night. Said it couldn't stand to see itself.",
  ],
  unaware: isMotel
    ? [
        "Old reports say somebody still runs the place. Lamp on at the desk, beds turned down.",
        "A guest said it told her to get out of its room. Like she was the stranger.",
        "Caller last year said it walked right past him, like it was late for something.",
        "A babysitter said the kettle went on every evening at six. The power was off.",
      ]
    : [
    "Old reports say somebody still keeps house in there. Cups put out, beds turned down.",
    "A tenant said it told her to get out of its house. Like she was the stranger.",
    "Caller last year said it walked right past him, like it was late for something.",
    "A babysitter said the kettle went on every evening at six. The power was off.",
  ],
  unfinished: [
    "The last officer out there wouldn't go back in. Said it followed him room to room, like it wanted something.",
    "Every report says the same. It won't leave you alone. It wants something done.",
    "There's a warning on this file. Doesn't say what for. Just: don't go alone.",
    "A priest went out there once. Said it wasn't angry. It was waiting.",
  ],
  spiteful: isMotel
    ? [
        "Every owner after them said the same. Somebody in there's still angry. Not sad. Angry.",
        "Last owners had a priest out. He wouldn't say what he thought it was.",
        "A caller said it laughed at her. She said it wasn't a nice laugh.",
        "Somebody's written in the margin: it isn't the one it happened to. It's the other one.",
      ]
    : [
    "Every family after them said the same. Somebody in there's still angry. Not sad. Angry.",
    "Last family had a priest out. He wouldn't say what he thought it was.",
    "A caller said it laughed at her. She said it wasn't a nice laugh.",
    "Somebody's written in the margin: it isn't the one it happened to. It's the other one.",
  ],
};

const HABIT_CLUES: Record<Exclude<ActionName, Signature>, string[]> = {
  smell: ["Two callers mentioned a smell in there. They didn't agree on what.", "Somebody's written: you smell it before anything else. Then it's close."],
  habit: ["A neighbour says you could set your watch by it. Same time, every hour.", "Somebody's written: it still does what it did. Like it never stopped."],
  relive: isMotel ? ["A guest asked for another room. Said the two next door were having it out all night. Nobody was next door.", "Somebody's written: they're still having it out. The same night, over and over."] : ["The last owners wouldn't sleep in the house. Said they heard the people before them, talking, in one room.", "Somebody's written: they're still having it out. The same night, over and over."],
  overhear: ["The landlord had a lodger who kept to himself. Listened to his wireless all night, they say. Through the wall.", "Somebody's written: don't say anything on the radio you don't want said back."],
  fuse: [isMotel ? "Somebody went in there with an electrician once. Half the building went at once. He said the board was fine." : "Somebody went in there with an electrician once. Half the house went at once. He said the board was fine.", "Somebody's written: it knows where the fuse board is. Know where it is too, before you need it."],
  touch: ["A man who went in for a bet came out holding his neck. Wouldn't say why.", "Somebody's written: don't stand still in the dark in there. Keep moving."],
  toll: ["There was somebody sick in there once. Rang for the nurse at all hours. A neighbour still hears it.", "Somebody's written: if you hear a bell, it isn't for you."],
  den: ["A child who stayed the night said somebody was under the bed. The mother looked. She wouldn't say what she saw.", "Somebody's written: it hides. Like it's the one that's scared. Don't go putting your hand in anywhere."],
  static: ["A guest complained the set in his room came on in the night. The owner said it wasn't plugged in.", "Somebody's written: the televisions. All of them, the last week it was open."],
  housekeeping: ["The last maid quit in 'seventy-four. Three guests after that said she'd knocked.", "A caller says if it says housekeeping, don't say come in."],
  disturb: ["One guest hung the card out and slept. In the morning it was on the inside. The door was still chained.", "It says the owner took the cards off every door. They were back on by the weekend."],
  rim: ["The mechanic's boy wouldn't go down the pit after. Said somebody always came and stood by the car while you were under it.", "Somebody wrote: in the pit you see the floor, under the car. Watch the floor."],
  pump: ["Driver says one of the pumps lit up as he passed. Bell going. There's no power to them.", "Somebody here says read what the pump says when it stops. It's always the same."],
  coldroom: ["The cold room door. Prop it. That's all the note says.", "Somebody was shut in the cold room there for an hour. Says the release on the inside sticks. Says it was let go of."],
  horn: ["Neighbor up the road says the car horn goes in there at night. Battery's been out of it for years.", "Caller heard a horn from the garage. Long. Then the lights on the car came up through the door."],
  beyond: ["A guest said she got down to look for an earring under the bed. When she stood up somebody was on the other side of it. She was alone.", "Somebody here says: if you look under the beds, don't look for long."],
  outside: ["There's a statement from a salesman. He looked out through the door before he opened it. He left by the window.", "Somebody here says don't use the peepholes. It doesn't say why. It's underlined."],
  renumber: ["A guest swore he'd gone into his own room. The key fit. It wasn't his room.", "The owner had the numbers screwed on twice. Somebody kept turning the screws back."],
  chain: ["There's a note here: rooms chained from inside, nobody in them. The owner stopped renting the ones it liked.", "A caller says if a door's on the chain, don't reach in for it. Knock first. Wait."],
  misread: ["Somebody here's written it twice: records don't call you back. You call them.", "One of ours had a name run in there once. Got two answers. Only one was from this desk."],
  unlock: ["The owner kept one room off the books. Kept it made up. Nobody's got a key for it on file.", "A guest asked who was in the end room. The owner gave him his money back."],
  fixate: isMotel ? ["A guest said one thing in there kept turning up where she'd been sitting. Always the same thing.", "Somebody's underlined a line in a statement: it was nearer every time."] : ["A tenant said one thing in the house kept turning up where she'd been sitting. Always the same thing.", "Somebody's underlined a line in a statement: it was nearer every time."],
  tread: ["One of ours tracked mud in on a wet night. Went back over their own prints and wouldn't say what they saw.", "A caller asks that you wipe your feet. Not for the floor's sake."],
  tend: ["A caller kept putting a thing away in a drawer. Every morning it was out, in the same room.", "It says here it knows its own things. It doesn't say how anyone found out."],
  parrot: isMotel ? ["One of them held a seance in there. The place asked the questions.", "A caller says don't talk to it. Not because it won't answer."] : ["One of them held a seance in there. The house asked the questions.", "A caller says don't talk to it. Not because it won't answer."],
  sob: isMotel ? ["There's a page of these. Guests, hearing a child. There were no children by then.", "One of ours followed the crying all night. It kept to the next room."] : ["There's a page of these. Neighbors, hearing a child. There were no children by then.", "One of ours followed the crying all night. It kept to the next room."],
  snap: ["There's a roll of film in evidence. Nobody's ever owned up to taking it.", "One of ours took a camera in. All the pictures were of one of ours."],
  search: isMotel ? ["One guest used to hear it try every door. They'd sit in the dark till it was done.", "Somebody here says it isn't haunting the place. It's looking for somebody."] : ["One tenant used to hear it try every door. They'd sit in the dark till it was done.", "Somebody here says it isn't haunting the place. It's looking for somebody."],
  lure: isMotel ? ["One of ours took orders from us all night in that motel. We hadn't sent any.", "Somebody in there does voices. It doesn't say whose."] : ["One of ours took orders from us all night in that house. We hadn't sent any.", "Somebody in there does voices. It doesn't say whose."],
  "as other": ["Two of ours went in together once. Each of them said the other one called them in.", "It says here a partner called for help from inside. The partner was standing right next to them."],
  call: ["The last officer we sent there denied half their own log.", "Whoever was there before you called in all night. They swore they hadn't."],
  footsteps: ["One caller only ever complained about someone walking.", "Old complaint here about pacing, all night."],
  knock: ["One caller kept asking who was knocking.", "There's a list here of times. All of them say: knocked again."],
  door: isMotel ? ["Last owners took half the doors off before they left.", "The owner replaced the hinges in there twice."] : ["Last tenants took half the doors off before they left.", "Landlord replaced the hinges in there twice."],
  lights: ["Power company's been out there nine times. Never found a fault.", "Every electrician that went out there refused to go back."],
  radio: isMotel ? ["There's a complaint here about a radio. Says it talked back.", "The owner threw out four radios in a month."] : ["There's a complaint here about a radio. Says it talked back.", "One tenant threw out four radios in a month."],
  walkie: ["Two units reported someone else on the channel in there.", "Last unit kept asking who was talking. Nobody was."],
  throw: isMotel ? ["Last guest had stitches. Said something was thrown.", "One report's just a list of broken dishes."] : ["Last tenant had stitches. Said something was thrown.", "One report's just a list of broken dishes."],
  flashlight: ["An officer lost their light in there once. Batteries were fine.", "Last unit's report says: bring spare batteries. Underlined."],
  window: ["Every caller mentioned the windows. Always open, whatever the weather.", "The windows were painted shut. Didn't help, it says."],
  curtain: isMotel ? ["One guest nailed the curtains shut.", "A driver says the curtains move. Place has been empty for years."] : ["One tenant nailed the curtains shut.", "Neighbor says the curtains move. Place has been empty for months."],
  rehearse: ["One caller kept hearing herself in the next room. Saying her own name. Like she was learning it.", "There's a tape in evidence of an officer saying his call sign. He says he never made it."],
  bits: ["One caller says it knocks half a knock, and you wait for the rest. It comes. Later, it says.", "Somebody wrote: if it starts a knock, don't finish it for it."],
  flush: ["There's a plumber's bill in here. Nothing wrong with it, it says. Underlined.", "One caller just kept saying, the toilet. Wouldn't say what about it."],
  brush: isMotel ? ["One caller kept walking into a draft in there. In the middle of the room, with the windows shut.", "Says here the coats in the rooms move when somebody goes by. Nobody went by."] : ["One caller kept walking into a draft in there. In the middle of the room, with the windows shut.", "Says here the coats in the hall move when somebody goes by. Nobody went by."],
  peek: ["Kids used to dare each other to look around the corners in there.", "Half these callers say it watches from doorways."],
  pane: isMotel ? ["Kid across the road drew what they saw at that window. Everyone told them they had it upside down.", "Somebody out there counts who is at the windows. Then counts who's staying there."] : ["Kid across the road drew what they saw at that window. Everyone told them they had it upside down.", "Somebody out there counts who is at the windows. Then counts who lives there."],
  lurk: ["They cleared the furniture out of there once. Said there was nowhere left for it to be.", "One caller kept moving the sofa away from the wall. To check."],
  guise: isMotel ? ["One caller counted the coats in the rooms. Every time they went past.", "They pulled the sheets off everything in there. Had to be sure, it says."] : ["One caller counted the coats in the hall. Every time they went past.", "They pulled the sheets off everything in there. Had to be sure, it says."],
  behind: ["Last one who went to shut a window in there had to draw the curtain first. Wouldn't say what was behind it.", "One caller kept every curtain in the place open. So they'd know, they said."],
  pass: isMotel ? ["Callers kept seeing someone go by the window. There's nothing on that side to walk to.", "One guest stopped shutting the windows. Didn't like what went past."] : ["Callers kept seeing someone go by the window. There's nothing on that side to walk to.", "One tenant stopped shutting the windows. Didn't like what went past."],
  present: ["A caller says she'd turn round in her own kitchen and someone would be by the wall. Every time she turned back, nobody.", "One of ours wrote: don't stand with your back to the room in there."],
  within: isMotel ? ["The owners stopped shutting the doors in there. They said it was worse opening them.", "It says here: switch the light on before you go in. Not after."] : ["A family stopped shutting the doors in there. They said it was worse opening them.", "It says here: switch the light on before you go in. Not after."],
  loom: isMotel ? ["One guest never turned a light off again. Wouldn't say what was in the corner.", "It says here: if the lights go, don't look down the far end."] : ["One tenant never turned a light off again. Wouldn't say what was in the corner.", "It says here: if the lights go, don't look down the far end."],
  afar: isMotel ? ["Caller kept seeing somebody at the other end of the building. Never when they looked.", "One of these says to keep the doors shut. So you can't see through."] : ["Caller kept seeing somebody at the other end of the house. Never when they looked.", "One of these says to keep the doors shut. So you can't see through."],
  gap: isMotel ? ["Caller said never to leave a door half open in that motel. Shut, or all the way.", "Somebody wrote that they kept looking at the gap in a door. They couldn't say what at."] : ["Caller said never to leave a door half open in that house. Shut, or all the way.", "Somebody wrote that they kept looking at the gap in a door. They couldn't say what at."],
  unsettle: ["Somebody who sat up in there all night wrote that it doesn't like you settling. Anywhere.", "A caller said the lamp they sat by kept going. Only that one."],
  usurp: ["One caller says she went to fix a lamp, and when she turned round someone was in her chair.", "Says here: don't keep to one spot in there. Doesn't say why."],
  reply: ["The piano was the old couple's. Too heavy to move, so it stayed when they went.", "Inventory has a piano. The old couple's. Says they played it every night."],
  roll: ["There's a ball on the inventory. The kid's. Nobody's thrown it out.", "The family with the kid left a ball. Somebody keeps finding it in the middle of the floor."],
  end: isMotel ? ["Says here batteries don't last in that motel. Says they saw someone down the corridor every time one went.", "A caller's flashlight kept going in the corridor. Wrote that they stopped looking down it when it did."] : ["Says here batteries don't last in that house. Says they saw someone down the hall every time one went.", "A caller's flashlight kept going in the hallway. Wrote that they stopped looking down it when it did."],
  cross: isMotel ? ["Lots of people saw someone walk past in there. No one ever saw where to.", "A caller chased someone down the corridor. Ran out of corridor."] : ["Lots of people saw someone walk past in there. No one ever saw where to.", "A caller chased someone through the house. Ran out of house."],
  routine: isMotel ? ["A driver says there's somebody at one of the windows most nights. Same window. Never turns around.", "A caller watched somebody do the same thing in there, twice. Says the third time it noticed them."] : ["Neighbor says there's somebody at one of the windows most nights. Same window. Never turns around.", "A caller watched somebody do the same thing in there, twice. Says the third time it noticed them."],
  shadow: ["Someone photographed the walls. Every picture has a shadow in it.", "Complaint about shadows. Dated the week the lights were off."],
  sit: ["A caller said the bed went down beside her every night. Same side. Nobody there when she put the lamp on.", "Somebody's written: check the cushions. If one's pressed in and nobody's home, leave."],
  sill: ["A caller watched the light under her bedroom door all night. Said the feet never moved. Nobody was in the hall.", "Note here says: look at the bottom of a shut door before you open it."],
  beamshadow: ["An officer's note, years old: shadow in my light, nobody casting it. He asked for a new flashlight.", "Somebody's written: it stands in your light. You only get the shadow."],
  flit: ["A caller said every lamp was on and something kept going past them. Nothing she could see. Only the light went.", "Somebody's written: shadows cross the floor here. Fast. Nothing with them."],
  corner: isMotel ? ["A caller kept a lamp on in every corner of that room. Said it helped. For a while.", "Somebody wrote: it stands in the corners. Then crossed it out."] : ["A caller kept a lamp on in every corner of that house. Said it helped. For a while.", "Somebody wrote: it stands in the corners. Then crossed it out."],
  cast: isMotel ? ["A caller said she'd sit in the dark corridor and watch the light from the kitchen. Somebody'd go past the lamp. Nobody was in the kitchen.", "Note here says keep the corridor light on, or the next room's off. One or the other."] : ["A caller said she'd sit in the dark hall and watch the light from the kitchen. Somebody'd go past the lamp. Nobody was in the kitchen.", "Note here says keep the hall light on, or the next room's off. One or the other."],
  trail: isMotel ? ["Caller said he'd see two shadows going down the corridor. He only had the one.", "It says: don't walk the corridor with your flashlight off. That's all it says."] : ["Caller said he'd see two shadows going down the hall. He only had the one.", "It says: don't walk the hallway with your flashlight off. That's all it says."],
  thread: ["Caller said it'd walk to whatever room she was in. Room by room. She could hear it coming.", "Note says if you hear it going away from you, it wants you to follow. Doesn't say whether to."],
  answer: ["One family said whatever you shut, it opened. Whatever you opened, it shut. Like it was arguing.", "Says here: don't fight it over the doors. It'll keep on."],
  both: isMotel ? ["One caller swore there were two of them. Doors shutting both ends of the corridor at once.", "Somebody's written: it can't be in two places. Underlined, twice."] : ["One caller swore there were two of them. Doors shutting both ends of the house at once.", "Somebody's written: it can't be in two places. Underlined, twice."],
  dash: ["Caller said something kept running past the doorways. Their dog wouldn't go near them.", "The note says, don't watch the doorways. Watch beside them."],
  uniform: isMotel ? ["Two of ours went in together once. One of them waited a long time in a doorway for the other, who was out in the lot.", "There's a note: if your partner's got no light on, call them before you go to them."] : ["Two of ours went in together once. One of them waited a long time in a doorway for the other, who was upstairs.", "There's a note: if your partner's got no light on, call them before you go to them."],
  hang: isMotel ? ["Caller wouldn't walk under a door frame in that motel. Went round by the walkway.", "There's a note: look up before you go through. Somebody's written 'at what' under it."] : ["Caller wouldn't walk under a door frame in that house. Went round by the porch.", "There's a note: look up before you go through. Somebody's written 'at what' under it."],
  lintel: ["One caller asked us to check above the doors. Nobody knew what they meant.", "A kid out there said it was taller than the doors. They wouldn't say how they knew."],
  watch: isMotel ? ["A driver reported a face at the glass. From the outside.", "Someone out there keeps reporting a prowler. Never any footprints."] : ["A neighbor reported a face at the glass. From the outside.", "Someone out there keeps reporting a prowler. Never any footprints."],
  rock: ["Caller said somebody sits up with them at night. They could hear the chair.", "They took a rocking chair out of there three times. It's on the inventory again."],
  ring: isStation ? ["One caller took every key off the hooks in that shop. Next night they were all back on them, one of them swinging.", "It says there's a board of keys behind the counter. Somebody's written: go and see which."] : isMotel ? ["One caller took every key off the board. Next night they were all back on it, one of them swinging.", "It says there's a key board behind the desk. Somebody's written: go and see which."] : ["One caller cut the wires to the bells. Then asked us who was ringing.", "It says there's a board in the passage. Somebody's written: go and see which."],
  rummage: ["Nothing was ever taken from there. Just gone through.", "One caller kept finding the drawers open. Nailed them shut. Kept finding them open."],
  ransack: ["Last unit came back to a room and everything in it was open. Took them a while to write that down.", "There's a photo here. Every cupboard in the place. They'd only gone to answer the door."],
  water: ["Water company's been out twice about somebody using it. There's no supply.", "One of these says not to wash in there. Doesn't say what with."],
  play: isMotel ? ["They sold the piano. It's on the inventory again.", "Guest's complaint: somebody practicing, at four in the morning. Badly."] : ["They sold the piano. It's on the inventory again.", "Neighbor's complaint: somebody practicing, at four in the morning. Badly."],
  crack: isMotel ? ["There's a page here that's only doors and widths. An inch. Two inches. An inch.", "The owner taped every door in the place. It's all been slit."] : ["There's a page here that's only doors and widths. An inch. Two inches. An inch.", "One tenant taped every door in the place. It's all been slit."],
  gape: ["Caller said the doors open for somebody. Slowly, like they've their hands full.", "One of these just says: it holds the door. It waits."],
  creep: ["Nobody ever sees the doors open. They're just open.", "One note says: check which doors you shut. Then check again."],
  whisper: ["Somebody in here says it knows your name. It says it quietly.", "Half of these mention whispering. None of them say what."],
  scratch: ["They opened the walls up for rats. No rats.", "Complaint about scratching. Dated the week after they laid poison."],
  sway: ["Electrician's note: fitting swings. No draft. Not coming back.", "Somebody filmed the lamps swinging. All of them. In time."],
  print: ["They painted over the hands four times, it says.", "Cleaner quit. Said she'd wash the walls and find more."],
  contrary: isMotel ? ["A guest said she'd leave a light on and come back to it off. Every time. Like it was the opposite of her.", "It says here: whatever you do in there, it undoes."] : ["A tenant said she'd leave a light on and come back to it off. Every time. Like it was the opposite of her.", "It says here: whatever you do in there, it undoes."],
  pocket: isMotel ? ["Things go missing in that motel, and turn up all together. In the one room.", "Somebody lost their keys in there. Found them a week later, in a room they never went in."] : ["Things go missing in that house, and turn up all together. In the one room.", "Somebody lost their keys in there. Found them a week later, in a room they never went in."],
  taunt: ["A caller said it whispered that she'd done it. Done what, she asked. It laughed.", "Somebody wrote: don't let it tell you what you did."],
  near: isMotel ? ["A caller saw it at the end of the corridor and went to look. It said they shouldn't have.", "It says when you've seen it, it hasn't gone. It's gone round the corner."] : ["A caller saw it at the end of the hall and went to look. It said they shouldn't have.", "It says when you've seen it, it hasn't gone. It's gone round the corner."],
  follow: ["A caller heard it open the door to the room she was in. She says it came in. Some nights it didn't.", "It says here: when it opens your door, don't wait to see if it comes through."],
  echo: isMotel ? ["One caller said they were never the last one walking.", "Somebody used to stop dead in the corridor and count. Every night, it says."] : ["One caller said they were never the last one walking.", "Somebody used to stop dead in the hall and count. Every night, it says."],
  "sign off": ["Somebody's marked one of these visits closed. Then somebody's crossed it out.", "Two people signed out of there the same night. One went in."],
  undo: isMotel ? ["The owner got locks for every door. Said it only ever undid the ones they'd shut.", "Somebody here says it learned their rounds. Took it one night."] : ["One tenant got locks for every door. Said it only ever undid the ones they'd shut.", "Somebody here says it learned their rounds. Took it one night."],
  deaden: ["A note here says: it's always the lamp you go for first.", "One caller said the lights worked fine for everyone but them."],
  phone: ["That number's been dead since they left. We still get calls from it.", "One caller said the telephone told them what they'd had for breakfast. The day before they had it."],
  scrawl: ["There's a photo here of a wall. It's the last unit's own report, word for word. From before they'd filed it.", "They painted the walls every year. It says they had to, to stop reading them."],
  stand: ["Caller used the phone in the same spot every night. They stopped when they looked at the floor.", "Complaint about bare footprints. Always behind the caller's own."],
  bare: isMotel ? ["One guest pinned the curtains shut every night. They'd wake up to moonlight.", "Complaint about the curtains. They kept them drawn. Something didn't."] : ["One tenant pinned the curtains shut every night. They'd wake up to moonlight.", "Complaint about the curtains. They kept them drawn. Something didn't."],
  veil: ["Caller kept shutting the same window. Then they stopped going near the curtain. Wouldn't say why.", "One of these just says: if there's a draft, leave the curtain alone."],
  mimic: isMotel ? ["Kids here used to throw a ball down the corridor. Says here it got thrown back.", "One caller dropped a plate. Then heard another one go."] : ["Kids here used to throw a ball down the hall. Says here it got thrown back.", "One caller dropped a plate. Then heard another one go."],
  turn: isMotel ? ["One guest turned every doll in the room to the wall. They didn't stay.", "Somebody wrote: it was facing the road this morning. Doesn't say what was."] : ["One tenant turned every doll in the house to the wall. They didn't stay.", "There's a scarecrow mentioned. Just: it was facing the road this morning."],
  alter: isMotel ? ["The owner photographed every picture in the place. Then kept checking.", "Caller said the pictures were wrong. Officer looked, and they were fine."] : ["One tenant photographed every picture in the house. Then kept checking.", "Caller said the pictures were wrong. Officer looked, and they were fine."],
  appear: ["Two people have reported seeing someone in there. Same description.", "There's a sketch in this file. I'd rather not describe it."],
};

/** What it's after, as somebody who lived with it found out. */
const WANT_CLUES: Record<Happening, string[]> = {
  fire: isMotel ? ["One guest lived in there in the dark. Said it was quieter that way.", "Somebody took out every bulb in the place. Complaints stopped for a month."] : ["One tenant lived in there in the dark. Said it was quieter that way.", "Somebody took out every bulb in the house. Complaints stopped for a month."],
  drowned: isMotel ? ["One guest slept with the windows up, all winter. Only one who lasted.", "Somebody's written in the margin: if it gets bad, open a window."] : ["One tenant slept with the windows up, all winter. Only one who lasted.", "Somebody's written in the margin: if it gets bad, open a window."],
  "shut away": ["One caller said it only let up when they shut themselves in a room.", "A note here says: shut the door. With you on the inside."],
  vanished: ["Somebody wrote: it's worse if you don't look.", "One kid said it stops if you turn around. So they turned around."],
  killed: isMotel ? ["One guest wrote down everything it did. Said it liked being written down.", "Every officer who filed this as nothing had to come back."] : ["One tenant wrote down everything it did. Said it liked being written down.", "Every officer who filed this as nothing had to come back."],
  left: isMotel ? ["It's always worse when they go for the door, it says here.", "The owner used to sit still with it, evenings. Said it was company."] : ["It's always worse when they go for the door, it says here.", "One tenant used to sit still with it, evenings. Said it was company."],
};

/** What only each place has: the motel's rooms and cards, the garage's pit, pumps, cold room and car. */
const PLACE_HABITS: (keyof typeof HABIT_CLUES)[] = isMotel ? ["static", "housekeeping", "disturb", "outside", "beyond", "unlock", "renumber", "chain", "misread"] : isStation ? ["rim", "pump", "coldroom", "horn"] : [];
/** What whoever it was does (`person.ts`) and any of them may: no kind of ghost likes these more than another. */
const PERSON_HABITS: (keyof typeof HABIT_CLUES)[] = ["smell", "habit", "relive", "fuse", "touch"];
/** How likely each of those is to be the habit on file, against what it likes: a liking of 1.4 is 4. */
const PLACE_HABIT = 4;
const PERSON_HABIT = 3;

const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
/** Minutes past the hour as they'd be said. */
function pastTheHour(minute: number) {
  if (minute === 0) return "On the hour";
  if (minute === 15) return "Quarter past";
  if (minute === 30) return "Half past";
  if (minute === 45) return "Quarter to";
  const words = minute < 20 ? NUMBERS[minute] : `${TENS[Math.floor(minute / 10)]}${minute % 10 ? `-${NUMBERS[minute % 10]}` : ""}`;
  return `${words[0].toUpperCase()}${words.slice(1)} ${minute === 1 ? "minute" : "minutes"} past`;
}
/**
 * Its hour, to the minute (`Person.hour`): a time on the radio's clock that they can watch come round. Dispatch said only that
 * it was the same time every hour, and there was nothing to wait for.
 */
const HOUR_CLUES = (minute: number) => [`${isRoadside ? "A driver who stops out there" : "A neighbour"} says you could set your watch by it. ${pastTheHour(minute)}, every hour.`, `It's on the hour, near enough, every hour. ${pastTheHour(minute)}. Somebody's written that down four times.`];

/** In the motel nobody tells them it can be let go: a note in the county's file is all there is of it. */
const MOTEL_REST = ["Somebody's written in the margin: find out who it was, and what was done to them. Then something of theirs, in the room it happened in. And call it in from there.", "There's a note here from the last owners. It let one of them go, once they knew who it had been. Something of theirs, in the room where it happened."];

/** What it goes by when it's looking for somebody. */
const SENSE_CLUES: Record<Sense, string[]> = {
  light: isMotel ? ["One guest lit the place up like a church. It found them every time. Then the bulb went, and it walked right past.", "Somebody wrote this inside the cover. When it comes looking, put your light out."] : ["One tenant lit the place up like a church. It found them every time. Then the bulb went, and it walked right past.", "Somebody wrote this inside the cover. When it comes looking, put your light out."],
  sound: isMotel ? ["Somebody here hid with every light on. Says it came in, and stood there, and left. They hadn't moved a finger.", "A guest wrote: when it's looking for you, don't take a step. Not one."] : ["Somebody here hid with every light on. Says it came in, and stood there, and left. They hadn't moved a finger.", "A tenant wrote: when it's looking for you, don't take a step. Not one."],
  heart: ["One caller said it walked past her husband, with the light on, and came straight to her. She was the one who was frightened.", "One note just says: when it comes, don't be afraid. As if you could help it."],
};

/** About the house and not who's in it. It doesn't add up, and nobody says why. */
const HOUSE_CLUES = isStation
  ? [
      "There's a plan on file. It's a room short. It's been a different room every time I've pulled it.",
      "Man who ran it hung a key for every room behind the counter. Then one more key. Nobody knows what for.",
      "Power company reads that meter as occupied. All night, every night. It's the cold room.",
      "Three lots of people, and they all say the same thing about it. It's quieter when you're asleep.",
      "Driver says the bell on the forecourt went as he passed. Twice. Nobody at the pumps.",
      "There was a pit under that car when it was built. It says here it was filled in. It says that twice, different years.",
      "There's a car still on the ramp. Nobody ever came for it. The owner wrote every job in a work book. Should be in the office.",
    ]
  : isMotel
  ? [
      "There's a plan on file. It's a room short. It's been a different room every time I've pulled it.",
      "Man who built it ran it alone and had a key cut for every room. Then one more key.",
      "Power company reads that meter as occupied. All night, every night. It's one of the rooms.",
      "Three lots of people, and they all say the same thing about it. It's quieter when you're asleep.",
      "Trucker parked in the lot overnight. Says somebody knocked on his cab and asked if there was a vacancy.",
      "Register's got a guest in the last room down the corridor. That motel hasn't got a number for it.",
      "County had the sign disconnected in 'seventy-five. There's a report every year since that it's lit.",
    ]
  : [
  "There's an attic on the drawings, with a stair up to it. It says here the hatch was nailed. Both sides.",
  "There's a plan on file. It's a room short. It's been a different room every time I've pulled it.",
  "Man who built it lived in it alone and had bells put in every room. Then one more bell.",
  "Power company reads that meter as occupied. All night, every night. It's the attic.",
  "Three lots of people, and they all say the same thing about it. It's quieter when you're asleep.",
];

/** Only roughly where, so that the house still has to be walked to find out. */
const AREA_CLUES = (area: string) => [
  `Every report's about ${area}.`,
  `It's always ${area}, according to this.`,
  `Nobody's ever complained about anywhere but ${area}.`,
  `The last owners stopped using ${area}.`,
];

type Warning = Exclude<ActionName, "pump" | "coldroom" | "horn" | "sit" | "sill" | "den" | "brush" | "flush" | "rehearse" | "bits" | "appear" | "watch" | "walkie" | "peek" | "cross" | "pane" | "lurk" | "guise" | "loom" | "present" | "within" | "afar" | "gap" | "end" | "behind" | "pass" | "shadow" | "corner" | "flit" | "beamshadow" | "cast" | "trail" | "dash" | "lintel" | "hang" | "uniform" | "tread" | "fixate" | "call" | "lure" | "search" | "rock" | "print" | "turn" | "alter" | "ring" | "echo" | "undo" | "deaden" | "stand" | "mimic" | "bare" | "veil" | "rummage" | "ransack" | "water" | "play" | "crack" | "gape" | "phone" | "scrawl" | "sign off" | "tend" | "parrot" | "snap" | "sob" | "routine" | "reply" | "roll" | "unsettle" | "usurp" | "near" | "follow" | "contrary" | "pocket" | "taunt" | "thread" | "answer" | "both" | "as other" | "static" | "housekeeping" | "disturb" | "outside" | "beyond" | "rim" | "unlock" | "renumber" | "chain" | "misread" | "smell" | "habit" | "relive" | "overhear" | "toll" | "touch" | "fuse" | Signature>;

/** What to look out for in a room, never whether the ghost keeps to it. Every room gets one, so none can be ruled out. */
const WARNINGS: Record<Warning, string[]> = {
  footsteps: ["Two people heard steps in there. Both were alone.", "Somebody wrote: stand still in there and listen.", "One caller said it paces. In there, mostly at night."],
  knock: ["If something knocks in there, don't knock back.", "There's a knocking complaint. They opened up the walls. Nothing.", "Caller said the walls answer, in there."],
  door: ["Watch that door. Two people mentioned it.", "Keep something between you and the door in there.", "One report just says: the door, the door, the door."],
  lights: ["Don't trust the light in there. That's a quote.", "The lamp in there's been replaced five times.", "Caller said the light gives you away in there."],
  radio: ["Keep your hands off the radio in there. No reason given.", "If the radio comes on in there, don't answer it.", "Someone left a radio running in there. Nobody plugged it in."],
  throw: ["Watch the shelves in there. Someone got hit.", "Don't leave anything loose in there. It gets thrown.", "Caller said things don't stay where you put them."],
  flashlight: ["Last unit lost their light in there.", "Check your batteries before you stay in there.", "Somebody wrote: it goes dark in there. Not the room. You."],
  window: ["Keep those windows shut in there.", "Caller said the windows in there let something in.", "Stand clear of the glass in there. It's underlined."],
  creep: ["Shut the door in there and watch it. Somebody wrote that.", "Doors don't stay shut in there. They go slowly, it says.", "Count how far that door's open when you go in."],
  whisper: ["If you hear your name in there, don't turn around.", "Somebody's written: don't listen too close in there.", "It talks in there. Low. That's all I've got."],
  scratch: ["There's scratching in those walls. They checked.", "Keep off the walls in there.", "Caller said the plaster in there's hollow. And it isn't empty."],
  sway: ["If the lamp moves in there, leave.", "Watch the shadows in there when the light swings.", "Electrician won't go back in there. Says the lamp wouldn't hang still."],
  curtain: isMotel ? ["Caller said not to turn your back on the curtains in there.", "If the curtains move in there, let them.", "One guest took the curtains down. They were back by morning."] : ["Caller said not to turn your back on the curtains in there.", "If the curtains move in there, let them.", "One tenant took the curtains down. They were back by morning."],
};

/** Someone across the street, who can only see what's at a window. */
const SIGHTINGS = (when: string) =>
  isRoadside
    ? [
        `Got a driver on the other line. Says something crossed that window ${when}.`,
        `Somebody parked out by the road saw a shape in there ${when}. It wasn't you.`,
        `There's a truck in the lot with somebody awake in it. Somebody was at that window, ${when}.`,
      ]
    : [
  `Neighbor's on the other line. Says something crossed that window ${when}.`,
  `Caller across the street saw a shape in there ${when}. It wasn't you.`,
  `Got a neighbor watching the house. Somebody was at that window, ${when}.`,
];
/** Seconds back that a neighbor would still bring it up, and how often they were looking. */
const SIGHTING_WITHIN = 180;
const SIGHTING_CHANCE = 0.5;

/** After the player has seen it clearly. Hints at its haunting. */
const DESCRIBED: Record<Ghost["haunting"]["name"], string[]> = {
  grieving: ["Did it look at you? ...They say it doesn't, mostly. It looks at the floor.", "It went, didn't it? It always goes back to where it was.", "Sounds like it's still crying over something. I know how that sounds."],
  unaware: [isMotel ? "Did it look at you like you shouldn't be there? ...That's what the guest said." : "Did it look at you like you shouldn't be there? ...That's what the tenant said.", "Sounds like it was on its way somewhere. Don't stand in its way.", "Like it was busy? ...Somebody else said that. Busy."],
  unfinished: ["That matches the last officer's statement. Word for word.", "Did it come towards you? ...The last officer said it kept coming.", "Then it's seen you. It won't let you go now, not till it's done."],
  spiteful: ["Did it look straight at you? ...That's the one. It doesn't look away.", "It wanted you to see it. Don't give it that again.", "Then it knows your face. Don't let it have your voice too."],
};
/** Just as often, nothing about which: a reply that always hinted made a solve sheet of the case file (2026-11-30). */
const DESCRIBED_CHANCE = 0.5;
/**
 * The form still has to be filled in (`gags.ts`): once in a while, after the worst thing they've had to report, said as flatly
 * as the rest, and how often it's at a report when it may be.
 */
const PAPERWORK = [
  "...For the form. Would you call that a disturbance, or a noise complaint? ...I'll put other.",
  "...Male or female? ...I'll put unknown.",
  "...Height? Roughly. ...I'll put tall.",
  "...Does it want to press charges? ...I'll leave that blank.",
];
const PAPERWORK_CHANCE = 0.5;
/** In the motel there's nothing on file to hold it up against, so dispatch asks instead. */
const DESCRIBED_MOTEL = [
  "Which room were you in? ...Copy. I've got nothing on that place to put next to it.",
  "Say it again, slower. ...All right. It's down. I can't tell you who that is. Nobody can.",
  "Copy. Was it staying, or passing through? ...Never mind. Write down the room.",
  "I've got no guests on file for tonight, 12. Whatever that was, it didn't sign in.",
];
const DESCRIBED_PLAIN = ["Copy. I've written down what you told me.", "All right. I'm putting it in the file, word for word.", "I've got that. I don't know what to tell you about it.", "Copy. I won't pretend I know what that was."];

const LOCKED_IN = [
  "Okay. Breathe. It lets go, every time. Keep a hand on that door.",
  "Stay with me. Don't fight it, just wait, then try again.",
  isMotel ? "I'm right here. Watch the room, not the door. Try it again in a second." : "I'm right here. Watch the hallway, not the door. Try it again in a second.",
  "Easy. Last unit was in there two minutes. Felt longer. Keep trying.",
];

const POWER = [
  "I can get the utility to push power to the block. Few seconds, that's all you'll get.",
  "Hold on, I'll call it in. You'll have light, but not for long.",
  "Doing it now. Look fast, they won't leave it on.",
];

const COMPANY = [
  "Still with you.",
  "Breathe. You're all right.",
  "I'm right here.",
  "Take your time.",
  "Nice and slow.",
  "You're doing fine.",
  "I've got all night.",
  "I'm looking at the front door. I'll be looking at it till you come out.",
  "It's dark out here too, if it helps.",
  "Coffee's terrible tonight, if you were wondering.",
  "Quiet night everywhere else. Just you and me.",
  "Keep one hand on the wall. Helps, in the dark.",
  "You'll laugh about this one. Maybe.",
];

/** The county desk keeping them company: not Marsh, and doesn't pretend to be. */
const COUNTY_COMPANY = ["Still here, twelve.", "Take your time. I've got nothing else on.", "I'm writing down everything you tell me.", "Marsh said you'd be fine. I believe them.", "It's quiet at the desk. Talk if you want."];

/** What the weather's doing to them, out in the car. */
const COMPANY_WEATHER: Record<string, string[]> = {
  clear: ["Cold one tonight. I can see my breath in here.", "There's a lot of stars out here. Wasted on me."],
  fog: isMotel ? ["Fog's so thick I can only just see the walkway. I'm still looking at it.", "Can't see the road for fog. I can see your door, though."] : ["Fog's so thick I can only just see the porch light. I'm still looking at it.", "Can't see the end of the street for fog. I can see your door, though."],
  rain: ["Rain's loud on the roof out here. If I go quiet, that's all it is.", "Wipers on, so I can see the door. Squeak, squeak. Riveting."],
  storm: ["That last one was close. Car's fine. Don't worry about me.", "Wind's rocking the car about. Lucky I'm heavy."],
};

/**
 * Who they are, a little at a time, and never the same twice: one each visit at most, told only to somebody calm, kept between
 * visits. The coffee is the two cups in an ending (`endings.ts`).
 */
const SELF = [
  "Eleven years of nights, I've done. You stop noticing the dark. Mostly.",
  "There's a drawing taped to my dash. A house and a big sun. My kid says it's this car.",
  "I bring two coffees. Habit. The last 12 used to drink the other one.",
  "My mother kept the radio on all night in case somebody called. I suppose I do too.",
  "I know your boots now. I'd know them on any floor.",
  "When you're out, I'm putting the heater on and saying nothing for ten minutes. You can join me.",
  "Marsh isn't my first name. Nobody's used that in years. Maybe on a quiet night I'll tell you.",
  // Only on a quiet night, as promised (`self`).
  "It's Frances. My first name. Don't go putting it on the air. ...I suppose I just did.",
];
/** Told only while the house is still quiet with them. */
const FIRST_NAME = SELF.length - 1;
const SELF_TOLD = "dispatchSelf";
const SELF_CHANCE = 0.45;
/** Seconds it has to begin in, and how much of its length it has to be talked for, to have been heard. */
const SELF_STARTS_WITHIN = 15;
const HEARD_THROUGH = 0.85;
const WEATHER_CHANCE = 0.2;
/** Their name, the first time the player ever hears from them. */
const MET = "dispatchMet";
/** Visits at whose door dispatch says it's a welfare check. */
const WELFARE_SAID = 3;
/** They've been told what answering for them with the radio off does. */
const WARNED_OFF = "dispatchWarnedOff";

const FLASHING = ["Flashing you now.", "There. Twice. That's me.", "Lights. See me? I'm right here.", "Watch the road. That's me, and I'm not going anywhere."];
const FLASHING_SCARED = ["There. That's me. I'm right outside.", "See them? I'm here. Breathe."];

/** Mostly they keep it light, to be a comfort. */
const UNEASY_COMPANY_CHANCE = 0.4;

/** Said at once when something sounds in the house while the mic is open. Only what it might be, and never where. */
const OVERHEARD: Partial<Record<ActionName, string[]>> = {
  footsteps: ["Wait. Was that you walking?", "Stop. Are you moving? Somebody is.", "Hold on. Those aren't your steps, are they?"],
  search: ["That's somebody walking. Don't talk to me. Don't move.", "Wait. It's going room to room. Put your light out.", "Stop. Stand still. It's looking for you."],
  knock: ["What was that? Was that knocking?", "Hang on. Is somebody knocking?", "Did you just knock on something?"],
  door: ["What was that? A door?", "Wait. Was that a door?", "Hold on. Tell me that was you at the door."],
  radio: ["Hold on. Have you got a radio in there?", "What was that? A radio?", "That's not this channel. Is there a radio near you?"],
  throw: ["What was that? Did you drop something?", "Wait. Something just fell.", "Hold on. What did you knock over?"],
  mimic: ["Did you throw something? ...Twice?", "What was that? Another one?", "Wait. Something else just fell."],
  window: ["What was that? A window?", "Wait. Are you at a window?", "Hold on. Was that a window? Was that you?"],
  scratch: ["What's that? Is that scratching?", "Hold on. Something's scraping."],
  rummage: ["What was that? A drawer?", "Are you going through their things? ...Then who is?"],
  gape: ["Is that a door? It's still going.", "What's that creaking? It hasn't stopped."],
  water: ["Is that water?", "Hold on. Have you got a tap on?"],
  play: ["Was that a piano?", "Wait. Is that you playing?"],
  ring: isRoadside ? ["Were those keys?", "Hold on. What was that jingle?", "What was that? Keys?"] : ["Was that a bell?", "Hold on. Did something ring?", "What was that? A telephone? A bell?"],
  whisper: ["Who's that? Who's with you?", "Wait. Somebody else is talking."],
  beckon: ["What's that tapping?", "Hold on. Is that you, tapping?"],
  fall: ["What was that? Did you fall?", "Wait. Somebody went down. Was that you?"],
  drip: ["Is something dripping?", "Wait. What's that dripping?"],
  curtain: ["What was that? Cloth?", "Wait. What's that rustling?", "Hold on. Something's dragging."],
};
const OVERHEARD_CLOSE = ["What was that? That was right by you.", "Officer. What was that?", "Jesus. What's in there with you?", "Whoa. That was close. Was that you?"];
const OVERHEARD_FAINT = ["Wait. Did you hear that?", "Hold on. What was that, further in?", "Shh. There. Did you hear it?"];
const OVERHEARD_SCARED = ["I heard that too. Stay with me.", "What was that? Don't move.", "I heard it. I heard it. Keep still."];
/** How often it's one of those in place of what it sounded like. */
const STARTLED_CHANCE = 0.5;

/**
 * The other end of the walkie-talkie. Knows things the player can't: the house's history, and what it hears. Anything
 * remembered comes from what the player told them, so that it gives nothing away about what's real.
 */
export class Dispatch {
  private reports: Entry[] = [];
  private connected = new Set<string>();
  private lockedInBefore = false;
  private warnings = new Map<Room, Warning>();
  /** When each report came in, which is what a log goes by: something can be told well after it was noticed. */
  private toldAt = new Map<Entry, number>();
  /** True things about this visit's ghost, in the order they'll come up. */
  private clues: string[];
  /** What's still untold about the 12 before. */
  private untold: string[];
  /** Seconds spent in each room, to send the player where they haven't been. */
  private visited = new Map<Room, number>();
  /** When the player last told them of something, and last said it was nothing. */
  lastTold = -Infinity;
  lastDenied = -Infinity;
  /** Listening in just now, they heard one that isn't the player's. */
  heardHeart = false;

  /** What they'd told dispatch, by place on their notebook, and what's still untold of the 12 before (`Walkie.keep`). */
  keep(notes: readonly Entry[]) {
    const { rooms } = this.world;
    return {
      reports: this.reports.map((r) => notes.indexOf(r)).filter((i) => i >= 0),
      untold: this.untold.length,
      // What's said once a visit, and what each room was said to be like.
      hasToldSelf: this.hasToldSelf,
      connected: [...this.connected],
      lockedInBefore: this.lockedInBefore,
      warnings: [...this.warnings].map(([room, warning]) => [rooms.indexOf(room), warning] as [number, Warning]).filter(([i]) => i >= 0),
    };
  }

  /** After the notebook is taken up again, so the reports are its own entries. */
  restore(kept: ReturnType<Dispatch["keep"]>, notes: readonly Entry[]) {
    for (const i of kept.reports ?? []) if (notes[i] && !this.reports.includes(notes[i])) this.reports.push(notes[i]);
    // Told from the front, in order: the wording may be another, but not which of them are left.
    if (typeof kept.untold === "number") this.untold.splice(0, Math.max(0, this.untold.length - kept.untold));
    this.hasToldSelf = kept.hasToldSelf === true;
    for (const line of kept.connected ?? []) if (typeof line === "string") this.connected.add(line);
    this.lockedInBefore = kept.lockedInBefore === true;
    for (const [i, warning] of kept.warnings ?? []) {
      const room = this.world.rooms[i];
      if (room && warning in WARNINGS) this.warnings.set(room, warning);
    }
  }
  /** They've said something of themselves this visit. */
  private hasToldSelf = false;
  /** Where to start in the motel has been said, and isn't remembered until they've gone in. */
  private isMotelShown = false;
  /** What they've just said of themselves, until it's known whether it was heard through. */
  private selfSaid: { line: string; at: number; since: number | null } | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { haunting, favorite } = ghost;
    // Not what it never gets to do in this house: the piano, the ball, the wireless and the bell are only ever its own household's,
    // and a small house has no bell.
    const likes = (Object.entries(haunting.likes) as [keyof typeof HABIT_CLUES, number][]).filter(([name]) => (name !== "reply" || isItsOwn(world.past, "piano")) && (name !== "roll" || isItsOwn(world.past, "ball")) && (name !== "overhear" || isItsOwn(world.past, "radio")) && (name !== "toll" || (isItsOwn(world.past, "bell") && world.items.some((i) => i.mesh.name === "bell"))));
    // What it likes more than most do, and likelier what it likes best. Then what only this place has, and what whoever it was
    // does, which nothing likes more than anything else does: only what it liked came up, and the motel's and the garage's own
    // never did. The board only where there is one.
    const others = [...PLACE_HABITS.map((name): [keyof typeof HABIT_CLUES, number] => [name, PLACE_HABIT]), ...PERSON_HABITS.filter((name) => name !== "fuse" || world.fuses).map((name): [keyof typeof HABIT_CLUES, number] => [name, PERSON_HABIT])];
    const habit = pick([...likes.flatMap(([name, liking]) => Array<keyof typeof HABIT_CLUES>(Math.max(0, Math.round((liking - 1) * 10))).fill(name)), ...others.flatMap(([name, n]) => Array<keyof typeof HABIT_CLUES>(n).fill(name))]);
    const clues = [
      vary("clue area", AREA_CLUES(this.areaOf(favorite))),
      vary(`clue ${haunting.name}`, HAUNTING_CLUES[haunting.name]),
      habit === "habit" ? vary("clue hour", HOUR_CLUES(world.person.hour)) : vary(`clue ${habit}`, HABIT_CLUES[habit]),
      vary(`clue ${world.past.happening}`, WANT_CLUES[world.past.happening]),
      vary(`clue ${ghost.sense}`, SENSE_CLUES[ghost.sense]),
      vary("clue house", HOUSE_CLUES),
    ];
    // The motel has nobody's account of who lived there (2026-12-07): it was shut, and the county only ever had the building.
    // Who stayed is the cards and the names run. What guests and drivers said of it is on file, as in the house, in their words.
    if (isMotel) {
      this.clues = shuffled(clues);
      // Nobody else says it can be let go there: somewhere past the first two, so that it isn't the first thing they hear.
      this.clues.splice(2 + Math.floor(Math.random() * (this.clues.length - 1)), 0, vary("clue motel rest", MOTEL_REST));
    } else {
      this.clues = shuffled(clues);
      // Who lived there comes up first, and what happened somewhere after.
      const { lived, happened } = world.past;
      this.clues.splice(Math.floor(Math.random() * (this.clues.length + 1)), 0, happened);
      this.clues.unshift(lived);
    }

    const { statement } = world;
    const wasYou = statement.standing.length > 0;
    // One roll for both, so that the clue and the story can be different lines.
    const roll = rollOf(seedOf(STANDING_PART));
    const before = wasYou ? beforeYou(statement, world.house, roll) : BEFORE;
    const key = wasYou ? "before you" : "before";
    this.untold = [vary(`${key} who`, before.who), vary(`${key} calls`, before.calls), vary(`${key} end`, before.end), vary(`${key} tape`, before.tape)];
    if (wasYou) {
      const { at, where, text } = standingLine(statement, world.house, roll);
      this.clues.splice(1, 0, `There's a statement here, signed by the last 12. ${at}${where}. "${sentence(text)}"`);
    }
  }

  update(dt: number) {
    this.watchSelf();
    if (this.isMotelShown && this.world.player.enteredAt !== null) {
      this.isMotelShown = false;
      remember(MOTEL_SHOWN, ["true"]);
    }
    const room = this.world.player.room;
    this.visited.set(room, (this.visited.get(room) ?? 0) + dt);
  }

  /** Seconds they've spent in the room, all visit. */
  timeIn(room: Room) {
    return this.visited.get(room) ?? 0;
  }

  get clueCount() {
    return this.clues.length;
  }

  clue(index: number) {
    return this.clues[index];
  }

  /** Their name the first time, and once more the second, so that it sticks. */
  opening(beside = false) {
    // Nobody alive is in there the first time, so nothing's said of a child.
    const line = vary("opening", isFirstVisit ? OPENINGS.filter((o) => !/(kid|child)/.test(o)) : OPENINGS);
    const met = recall<string[]>(MET, []).length;
    const capital = `${line[0].toUpperCase()}${line.slice(1)}`;
    // Sat next to them in the car (`Walkie.beside`), nobody says a call sign or "this is" (2026-12-09): it was radio talk from
    // the next seat. Their name still comes first, and what they'll be to them once they're out of the car.
    if (met >= 2) return beside ? capital : line;
    remember(MET, Array<string>(met + 1).fill("true"));
    if (beside) return met === 0 ? `I'm Marsh. I'll be the voice on your radio tonight. ${capital}` : `Marsh. We've done this before. ${capital}`;
    return met === 0 ? `this is Marsh. I'm your dispatch tonight. ${capital}` : `Marsh again. ${capital}`;
  }

  /** Spelled out the first time, said again another way the second, and short after that. */
  micCheck() {
    const { standing, isClean } = this.world.statement;
    if (standing.length > 0) return vary("mic check standing", MIC_CHECKS_STANDING);
    if (isClean) return vary("mic check clean", MIC_CHECKS_CLEAN);
    const checked = recall<string[]>(MIC_CHECKED, []).length;
    if (checked >= 2) return vary("mic check again", MIC_CHECKS_AGAIN);
    remember(MIC_CHECKED, Array<string>(checked + 1).fill("true"));
    return checked === 0 ? vary("mic check", MIC_CHECKS) : vary("mic check second", MIC_CHECKS_SECOND);
  }

  micHeard(bpm: number) {
    return vary("mic heard", MIC_HEARD(bpm));
  }

  /**
   * What they're there for. On their first few visits it's also why there's a gun on their hip that's never drawn (play.md,
   * "No gun"): said once at the door by the one who'd know, so nobody goes looking for the key that draws it. Driven there,
   * it's said in two: why, beside them once parked, and until when, over the radio once they're out; said at once across the
   * pull-up, it ran on through the black as if no time had passed.
   */
  goal(part: "all" | "car" | "radio" = "all") {
    if (part === "radio") return this.onUntil(this.world.shift.ends);
    // The motel's shut and nobody lives there: there's nobody's welfare to check, only the premises.
    // Short, at the door: where to look is only said once there may be somebody to find (2026-12-09).
    const look = isFirstVisit && !this.world.child ? "" : "Look under things. ";
    const check = isMotel ? `It's a premises check. Call each room in as you clear it, and I'll keep the sheet. ${look}Leave it holstered. ` : "It's a welfare check. Leave it holstered. ";
    const welfare = this.world.welfare ? ` ${this.world.welfare.intro()}` : "";
    const why = `${record().length < WELFARE_SAID ? check : ""}${this.motelStart()}${this.sentFor()}${welfare}`;
    return part === "car" ? why : `${why} ${this.onUntil(this.world.shift.ends)}`;
  }

  /**
   * Their first time in the motel (2026-12-11), wherever it falls among their visits: where to start, since it's a dozen rooms
   * alike. What the desk has, and nothing of what it says.
   */
  private motelStart() {
    if (!isMotel || recall<string[]>(MOTEL_SHOWN, []).length > 0) return "";
    // Remembered once they've gone in (`update`): quit on the drive, and it hadn't been heard.
    this.isMotelShown = true;
    return "You've not been in the Lane before. Start at the desk. There's a hook on the board behind it for every room, and the register's open at the last one to sign in. Then room by room, and tell me each. ";
  }

  private sentFor() {
    // Nobody alive to ask after, the first time, and nothing yet about the log: the mic check hints, and the lesson is the surprise.
    if (isFirstVisit && !this.world.child) return "Walk it through for me, and tell me what's in there. Keep me on the radio.";
    // Nothing about the log to somebody who has never caught a call: saying so gave the mimic away at the door.
    if (this.world.lesson.isNeeded) return "One thing I need. Is anybody alive in there? If they are, bring them out.";
    // They don't forget it.
    // The last place they were sent may not have been one like this.
    if (record().at(-1)?.ending === "left") return vary("goal left", ["The last place you called, there was a child in it. So. Who's in this one? Take your time.", "You told me the last one was empty. It wasn't. Look under things, this time."]);
    // What they closed there before is on file, and stays closed: tonight's is somebody else. Not tonight's own case, played again,
    // and not what was closed somewhere else.
    const laid = record().filter((v) => v.laid && v.number !== caseNumber && siteOf(v) === site).at(-1)?.laid;
    // And the name it's under, when one of tonight's three has it too: always said, since it's the county that noticed.
    const { kin, surnames } = this.world.past;
    if (kin) return `One thing, before you go in. County's had a ${surnames[kin]} at that address before. You closed that one yourself. There's a ${surnames[kin]} on tonight's paperwork as well, years off. Could be nothing. If it has a heart, bring it out. If it hasn't, find out whose it was.`;
    if (laid && Math.random() < 0.5) return `County still has what you closed in there. ${laid} That one's stayed quiet. Tonight it's somebody else. If it has a heart, bring it out. If it hasn't, find out whose it was.`;
    return vary("goal", ["Same as ever. If it has a heart, bring it out. If it hasn't, find out whose it was.", "Is anybody alive in there? That's all I want. And sign for nothing you didn't say.", "Find out what's in there. If it has a heart, bring it out. If it hasn't, find out what it wants."]);
  }

  /** Reading the log back without being asked to, the first time. */
  lesson() {
    return "12, stand still a second. I'm reading your log back to you while it's short.";
  }

  /**
   * Paperwork, the first time (2026-12-09): it said there'd be a heart under every line and to speak up for one they never said,
   * which told them of the mimic before it had been heard. The heart is there to be noticed, and the line from a room they
   * were never in is theirs to find. Played two again, it's a nudge and no more.
   */
  lessonHow(isFirst: boolean) {
    return isFirst ? "It's for the statement. Stop me if I've got anything wrong." : "Listen to these two. All of what's on them.";
  }

  lessonAgain() {
    return "...That's everything? All right. I want you to hear two of those again.";
  }

  /** The first call ever caught. What to do about the next, and why they listen: never the rule as a rule. */
  lessonCaught() {
    // The first visit, what to do and no more: the last 12's story told the moment they'd caught their first one explained it
    // as it happened. It comes later, when dispatch trusts them with it (`CONFIDES_AFTER`).
    if (isFirstVisit) return "That's right. That one wasn't you. When your radio keys and it isn't you, tell me right then, and stand still. I'll listen. What gets by you is on the tape.";
    this.toldWhy();
    return `${WHY_THEY_LISTEN} So when your radio keys and it isn't you, tell me right then, and stand still. I'll listen. What gets by you is on the tape, and there I can take the voice off one line a go.`;
  }

  /**
   * The short of the 12 before has been said: who they were, and that it called in as them all night and was answered. Neither
   * is told again as news, and what's left is confided as if they had been, at the trust each takes.
   */
  private toldWhy() {
    const told = CONFIDES_AFTER.length - this.untold.length;
    if (told < 2) this.untold.splice(0, 2 - told);
  }

  /** The visit after they first caught it: what they learned, put another way, before they need it. */
  lessonReminder() {
    return vary("lesson reminder", [
      "12. Something's keyed your radio already. Same as last time. If it wasn't you, tell me right then, and hold still while I listen. What you miss is on the tape.",
      "That call just now. You know how this goes. Say it wasn't you while it's fresh, and stand still.",
    ]);
  }

  lessonMissed() {
    return "All right. It stays in, then, as yours. Ask me for your log whenever you want it played.";
  }

  /** They've come around, with no idea what they said meanwhile. */
  lostTime(minutes: number) {
    const span = minutesOf(minutes);
    return vary("lost time", [
      `You've been talkative, 12. ${upper(span)}, I've hardly got a word in.`,
      `That's better. You've been whispering for ${span}.`,
      `You're breathing hard again. You were so calm, the last ${minutes === 1 ? "minute" : span}.`,
    ]);
  }

  /** They've come around, and it used the time to put back a call they'd caught. */
  putBack(minutes: number, from: string) {
    return vary("put back", [
      `${upper(minutesOf(minutes))}, 12. And you had me put that line from ${the(from)} back on your log. You said it was yours after all. It stands.`,
      `You called while you were gone, 12. ${upper(minutesOf(minutes))} back. The one from ${the(from)}: you told me to leave it in. It's back on your log.`,
    ]);
  }

  /** A first visit, found once too often: they came in and got them. */
  carriedOut() {
    return vary("carried out", [
      "Easy. You're outside. I came in and got you. You were on the floor in there, talking to somebody, and it wasn't me. That's enough for one night.",
      "Don't get up yet. I carried you out. Three times I've lost you in there tonight, and each time you kept talking. We're done. Let's close your log.",
    ]);
  }

  /** The shift ran out with them still inside, and they were fetched. */
  fetchedOut() {
    return vary("fetched out", ["You're out. I said I'd come in for you, and I did. You were standing in the dark, answering somebody. Whatever you hadn't finished stays in there.", "That's the night, 12. I had to walk you out myself. You didn't know me. We close your log as it stands."]);
  }

  /** Said going in: until when they have. */
  onUntil(time: string) {
    return vary("on until", [`I've got you until ${time}. Then I'm calling it, whatever you have.`, `You're mine until ${time}, by your radio's clock. After that we're done, finished or not.`]);
  }

  /** Not long left of it. `minutes` in the player's own. */
  shiftEnding(minutes: number, time: string) {
    return vary("shift ending", [`12, the clock. I'm calling it at ${time}. That's about ${minutes === 1 ? "one" : minutes} of your minutes. Finish what you can.`, `Heads up, 12. ${time} and you're out of there, done or not. Not long.`]);
  }

  /** The house has taken hold, and that leaves only a few minutes. */
  lastMinutes(time: string) {
    return vary("last minutes", [`12, the whole place just went. I can hear it from the car. I'm giving you until ${time}, and then I'm coming in for you. Finish it or get out.`, `That's it waking up, 12. You've got until ${time}. Do what you came to do, or walk out. Calm. It won't let a running heart through that door.`]);
  }

  shiftOver() {
    return vary("shift over", ["That's time, 12. Out. Front door, now. If you're not out in a minute I'm coming in.", "Time. I'm calling it. Walk out the front, 12. Don't make me come and get you."]);
  }

  /** They want to go before they've been anywhere. */
  tooSoon() {
    return vary("too soon", ["You've hardly been in there, 12. Walk it through for me. Try the door again if you really want out.", "That's not a walk-through, 12. Go round once for me. If you still want out after, try it again."]);
  }

  /** As they're let out of the front door, with somebody holding on to them. */
  twoHearts() {
    return vary("two hearts", ["Hold it there, 12. ...Two. I've got two hearts. One's very small. Bring them out.", "Wait. Let me hear. ...That's you, and that's somebody. That's a little one. Come on out, both of you."]);
  }

  oneHeart() {
    return vary("one heart", ["Hold it there, 12. Let me hear you. ...I've got your heart. Where's theirs?", "Stop at the door. ...That's you. That's all that is. 12, who have you got with you?"]);
  }

  /** The one thing they were sent in to find out. */
  asksWho() {
    return vary("asks who", isMotel ? ["So. Is there anybody alive in that motel?", "Tell me, for the file. Is anybody alive in there?", "Before anything else. Do I send somebody in?"] : ["So. Is there anybody alive in that house?", "Tell me, for the file. Is anybody alive in there?", "Before anything else. Do I send somebody in?"]);
  }

  hasFiled(verdict: Verdict | null) {
    const filed: Record<Verdict, string[]> = {
      living: isMotel ? ["I'm sending the second car in. Stay out of their way.", "Then somebody's going in. I've got two on the way."] : ["I'm sending the second car in. Stay off the path.", "Then somebody's going in. I've got two on the way."],
      nobody: ["Then I'm having it locked up.", "Nobody goes in, then. I'll have it boarded up."],
    };
    return verdict ? vary(`filed ${verdict}`, filed[verdict]) : vary("filed nothing", ["Then I can't send anybody in. I'll leave it blank.", "All right. Blank. I hope there's nobody waiting on us."]);
  }

  /** They've had calls tonight that they can't square with the player. How far it's gone, 1 or 2. */
  unsure(how: number) {
    const { log } = this.world;
    // Said only once it could happen: the second visit it can't leave as them yet (`canBeLeftAs`).
    const leaving = canBeLeftAs ? ["If somebody says they're you and they're leaving, I'll believe it, the way tonight's gone. Let me hear it's you."] : [];
    // There may be nothing left to play them.
    if (log.isClosed || !log.hasNew) {
      if (how === 1) return vary("unsure with no log", ["You've called in more than you've walked, tonight. Let me hear it's you.", "Some of what I've got from you, I don't know that I had from you. Let me hear a heart."]);
      return vary("no longer sure with no log", ["I don't know which of you I'm talking to. Have me listen. Do it now.", ...leaving]);
    }
    if (how === 1) return vary("unsure of them", ["You've called in more than you've walked, tonight. Play your log for me. I want you to hear it.", "Some of what I've got from you, I don't know that I had from you. Have me play your log."]);
    return vary("no longer sure", ["I don't know which of you I'm talking to. Have me listen, or have me play your log. Do it now.", ...leaving]);
  }

  /** The first visit's end: nothing in their name is left on the log. */
  allCaught() {
    return vary("all caught", [
      "That's every call it made as you, off your log. It's got nothing left to say in your name. That's all I need tonight. Come out by the front door.",
      "Your log's clean. Every line on it is yours. Whatever that is, it's still in there, and that's for another night. Walk out the front, I'm here.",
    ]);
  }

  /** How it can be ended, once there's something to end. */
  canEnd() {
    return vary("can end", [
      "Listen. There's a way to stop it. Something of theirs, in the room it happened in, and you call me from there. I can only read out what you've found: who they were, and what was done to them. What I say to it depends on why it's still here, and that's yours to work out.",
      "This can end. Take one of their things to where it happened, and ask me there. I'll need who they were and what happened to them, found, not guessed. And work out why it's still here, because that decides what you ask me for.",
    ]);
  }

  /** The next part of what happened to the 12 before, if they've come to trust the player with it. */
  confidence() {
    const trust = this.reports.length + 2 * this.world.log.caught.length;
    const needed = CONFIDES_AFTER[CONFIDES_AFTER.length - this.untold.length];
    // What happened to the 12 before is Marsh's to tell, not county's.
    return this.world.heart.isScared || this.world.walkie.relief.isCounty || trust < needed || this.untold.length === 0 ? null : this.untold[0];
  }

  /** Once, even if the player has them say it again. */
  confided(line: string) {
    if (this.untold[0] === line) this.untold.shift();
  }

  /** They have cause to say out loud that some of the log may not be the player. Until then, reading it back is routine. */
  get isOntoIt() {
    const { log, statement } = this.world;
    const { length: untold } = this.untold;
    return log.caught.length > 0 || statement.standing.length > 0 || statement.isClean || untold <= CONFIDES_AFTER.length / 2;
  }

  /** The player knows how it went with the last one. */
  get hasToldAll() {
    return this.untold.length === 0;
  }

  question() {
    const { claim } = this.world;
    if (claim.level > WAVERS_ABOVE && claim.standing > 0 && Math.random() < WAVERS_CHANCE) return vary("question wavering", WAVERING_QUESTIONS);
    if (this.world.hold.stage === 3 && Math.random() < HELD_CHANCE) return vary("question held", HELD_QUESTIONS);
    const last = this.reports.at(-1);
    const what = last && NAMES[last.kind];
    if (what && Math.random() < RECALL_CHANCE) return vary("question recall", RECALLING(what, this.toldTime(last)));
    return this.isUneasy() ? vary("question uneasy", UNEASY_QUESTIONS) : vary("question", QUESTIONS);
  }

  reactTo(entry: Entry) {
    this.lastTold = this.world.clock.time;
    // Somebody seen is counted as every sighting is, however it's told.
    const isSeenAgain = entry.kind === "figure" && this.timesTold("figure") > 0 && !this.reports.includes(entry);
    const line = isSeenAgain ? this.aboutFigure(entry) : this.remember(entry);
    return this.world.heart.isScared && Math.random() < STEADY_CHANCE ? `${vary("steadying", STEADYING)} ${line}` : line;
  }

  /** Takes in what they've been told, and answers with the rest of it in mind. */
  private remember(entry: Entry) {
    const { kind } = entry;
    if (this.reports.includes(entry)) {
      const at = this.toldTime(entry);
      return vary("told already", [`Already got that one, 12. It's in at ${at}.`, "Same one you gave me. It's logged.", `Copy, that's your ${at}. Nothing new?`]);
    }
    const connection = this.connect(kind);
    const times = this.timesTold(kind) + 1;
    this.logReport(entry);
    if (times > 1 && Math.random() < REMEMBER_CHANCE) {
      const what = NAMES[kind] ?? "that";
      const told = this.reports.filter((r) => r.kind === kind).map((r) => this.toldTime(r));
      const [first, last] = [told[0], told[told.length - 2]];
      return times === 2 ? vary("told twice", TOLD_TWICE(what, first)) : vary("told often", TOLD_OFTEN(what, first, last, COUNTED[times]));
    }
    if (times === 1 && connection && Math.random() < CONNECT_CHANCE) {
      this.connected.add(connection.line);
      return connection.line;
    }
    return vary(`react ${kind}`, REACTIONS[kind] ?? OTHER_REACTIONS);
  }

  private connect(kind: EntryKind) {
    return CONNECTIONS.find(({ kinds, line }) => {
      if (!kinds.includes(kind) || this.connected.has(line)) return false;
      return this.timesTold(kinds[0] === kind ? kinds[1] : kinds[0]) > 0;
    });
  }

  private logReport(entry: Entry) {
    this.reports.push(entry);
    this.toldAt.set(entry, this.world.clock.time);
  }

  /** When it went on the log, or, for one kept from before a visit was taken up, when it was noticed. */
  private toldTime(entry: Entry) {
    return this.world.clock.timeOfNight(this.toldAt.get(entry) ?? entry.time);
  }

  private timesTold(kind: EntryKind) {
    return this.reports.filter((r) => r.kind === kind).length;
  }

  /** Likelier the more they've been told, so their tone shifts bit by bit. */
  private isUneasy() {
    return Math.random() < this.worry;
  }

  /** 0..1, how much they've been told. */
  private get worry() {
    return Math.min(1, this.reports.reduce((sum, r) => sum + (ALARMING.has(r.kind) ? 2 : 1), 0) / UNEASY_AFTER);
  }

  reactToNothing() {
    this.lastDenied = this.world.clock.time;
    if (this.world.heart.isScared) return vary("react nothing scared", ["That's not what your voice says.", "You don't sound like nothing. All right.", "Nothing. Okay. Then breathe."]);
    if (this.isUneasy()) return vary("react nothing uneasy", ["Copy. I'll show no change. Call it the second that does.", "Copy, nothing further. Not what I'd have bet on.", "Nothing new since your last, then. Copy."]);
    return vary("react nothing", ["Copy. Keep looking.", "Copy that. Stay sharp.", "All right. Don't get comfortable.", "Copy. Quiet's good. Usually.", "Good. Let's keep it that way.", "Copy. You'd tell me, though, right?"]);
  }

  lookingInto() {
    if (this.isUneasy()) return vary("looking into uneasy", ["Stand by. I'm pulling the prior calls on that address.", "Stand by. Sarge wants the whole history on this one.", "Stand by, 12. There's a stack of old call sheets on this place."]);
    return vary("looking into", ["I'll see what else is on file.", "Let me dig through the old reports.", "Give me a minute, I'll pull the file again."]);
  }

  /** How slowly they talk: without hurry at first, faster the more they've been told, and carefully once it has the player. */
  get pace() {
    const { heart, hold } = this.world;
    if (heart.isScared) return 0.88;
    return hold.stage === 3 ? 1.15 : 1.08 - 0.16 * this.worry;
  }

  /** 0..1, how unevenly it comes out. */
  get unease() {
    return 0.7 * this.worry + (this.world.heart.isScared ? 0.3 : 0);
  }

  /**
   * Nothing to do with anything (`gags.ts`): the desk's own night, said just as it would be on any other, at the one moment they
   * needed the radio quiet. It's what keying up in a search costs.
   */
  stapler() {
    return vary("stapler", [
      "12, quick one. Did you take the good stapler off the front desk? ...The red one. ...Never mind. Carry on.",
      "Unit 12. Is the coffee in the car yours? ...Can I have it? ...12? ...I'll take that as a yes.",
      "12, do you know a five letter word for an evil spirit? ...Not ghost. ...Never mind. Got it.",
      "12, your mother called the desk. She says call her back. ...I said you were busy. ...Copy.",
    ]);
  }

  /** They can't hear the player about. Said out loud, wherever the player is. */
  wentStill() {
    return vary("went still", ["12? I can't hear you moving. Where are you?", "Unit 12, you've gone very quiet. Talk to me.", "Officer? Say something. 12?", "12, come in. I've lost your boots."]);
  }

  /** The radio's back on. Somebody may have been answering it. */
  backOn(hasAnswered: boolean) {
    // Once ever, said plainly: answering for them while they're off is how it gets to be them.
    if (hasAnswered && recall<string[]>(WARNED_OFF, []).length === 0) {
      remember(WARNED_OFF, ["true"]);
      return "There you are. 12, while you were off, something answered me in your voice. I took it for you. Everything it tells me goes down as you. Switch me off if you have to hide, but not for long.";
    }
    if (hasAnswered) return vary("back on answered", ["There's the click. You were saying, 12? Something about staying put.", "Say again? You were telling me it's all fine in there. You broke off.", "You're clearer now. A minute ago you sounded closer to the mic."]);
    const lines = ["There you are. You dropped right off. Everything all right?", "12. Don't turn me off in there. ...All right. You had a reason."];
    // Only Marsh is out there to come in after them.
    if (this.world.walkie.relief.isCounty) return vary("back on county", lines);
    return vary("back on", [...lines, isMotel ? "I lost you. I was about to come across that lot." : "I lost you. I was about to come up that path."]);
  }

  /** What the ghost tells dispatch, in the player's voice, while the radio's off. `room` is where they're hiding, if it says so. */
  answering(room: Room | null) {
    if (room) return vary("answering where", [`I'm in ${the(room.name)}, dispatch. I'm fine.`, `${The(room.name)}. I'm just keeping still.`, `No, I'm here. In ${the(room.name)}. Nobody else is.`]);
    return vary("answering", ["I'm here, dispatch. All quiet.", "Still looking around. Nothing yet.", "No, I'm fine. I turned it down, that's all.", "Don't come in. There's nobody here.", "Yes, it's me. Who else would it be?", "Say that again? ...No. Nothing here."]);
  }

  /** They watched it go to where it happened, and said so. */
  aboutAlone(place: string) {
    return vary("about alone", [`${The(place)}. That's a page of this file I never read you. I'm putting it down as where.`, `It went to ${the(place)}, by itself. Then that's where it happened. I've got that down.`]);
  }

  calledAway() {
    return vary("called away", ["There's somebody by the car. Give me a minute.", "I've got to step away from the radio. One minute. Anything you hear before that isn't me.", "I've got another call coming in. Back in a minute.", "Hold on. Somebody's just knocked on my window. Back in a minute."]);
  }

  /** They've had to come straight back, or the ghost has left them something in the player's voice. */
  back(isNeeded: boolean, hasMessage: boolean) {
    if (isNeeded) return vary("back needed", ["I'm here. I'm back. What is it?", "I'm on. I'm here. Talk to me."]);
    if (hasMessage) return vary("back message", ["I'm back. Got your message, 12. It's on the log.", "Back on. I heard what you left me. I've put it down.", "Sorry about that. You sounded better, on that message."]);
    return vary("back", ["I'm back. It came to nothing. Anything your end?", "Back in the car. You still with me?", "Sorry about that. I'm here again.", "Back. If anybody called you, it wasn't me."]);
  }

  company() {
    const { heart, player } = this.world;
    if (heart.isScared && heart.light < DARK && Math.random() < DARK_CHANCE) {
      return vary("company scared dark", ["Are you standing in the dark? Find a light. It'll slow down.", "Get some light on you. Any light. Then breathe.", "It won't settle in the dark. Put something on."]);
    }
    if (heart.isScared) return vary("company scared", ["I can hear your breathing. Slow it down.", "In through the nose. That's it.", "Easy. Just stand still a moment.", "Your heart's going. I can hear it from here.", "Slow it down. If I can hear it, so can anything close."]);
    if (this.world.hold.stage === 3 && Math.random() < HELD_CHANCE) return vary("company held", ["Make for the door. Walk. Don't let your heart run.", "If it goes out of step, you leave that room.", "It only holds on to people who are frightened. So don't be. I know."]);
    if (!player.flashlightOn && heart.light < DARK) return vary("company dark", ["Get a light on if you can.", "It'll feel better with a light on."]);
    if (this.isUneasy() && Math.random() < UNEASY_COMPANY_CHANCE) {
      return vary("company uneasy", ["Your log's running long tonight, 12.", "Sarge came by asking about you. I told him you've got it.", "If you need to walk out, 12, I'll back you on it."]);
    }
    // The county desk is in town, with nothing of Marsh's to tell and no weather on its roof.
    if (this.world.walkie.relief.isCounty) return vary("company county", COUNTY_COMPANY);
    const self = this.self();
    if (self) return self;
    if (Math.random() < WEATHER_CHANCE) return vary("company weather", COMPANY_WEATHER[this.world.weather.kind]);
    return vary("company", COMPANY);
  }

  /**
   * The next thing about themselves, if there's one left and none has been said this visit. Only counted as told once it's been
   * heard through (`update`): one cut off by the house was gone for good.
   */
  private self() {
    const [told] = recall<number[]>(SELF_TOLD, [0]);
    if (this.hasToldSelf || told >= SELF.length || Math.random() > SELF_CHANCE) return null;
    if (told === FIRST_NAME && this.world.hold.stage > 1) return null;
    this.hasToldSelf = true;
    this.selfSaid = { line: SELF[told], at: this.world.clock.time, since: null };
    return SELF[told];
  }

  /**
   * Whether what they said of themselves was heard through: talking for nearly as long as the line takes, it was; stopped
   * sooner, it was cut off, and it's still to tell another night. Never begun, it wasn't said.
   */
  private watchSelf() {
    const said = this.selfSaid;
    if (!said) return;
    const now = this.world.clock.time;
    // Lost to static isn't heard: it's still to tell.
    const isTalking = this.world.walkie.isDispatchHeard;
    if (said.since === null) {
      if (isTalking) said.since = now;
      else if (now - said.at > SELF_STARTS_WITHIN) this.selfSaid = null;
      return;
    }
    if (isTalking) return;
    this.selfSaid = null;
    const [told] = recall<number[]>(SELF_TOLD, [0]);
    // Cut off anywhere in what was said, the line may not have been reached: it can come after other words in the same message.
    const isCut = this.world.walkie.lastCutAt >= said.since;
    if (!isCut && now - said.since >= HEARD_THROUGH * speakingTime(said.line) && SELF[told] === said.line) remember(SELF_TOLD, [told + 1]);
  }

  flashing() {
    return this.world.heart.isScared ? vary("flashing scared", FLASHING_SCARED) : vary("flashing", FLASHING);
  }

  companyStart() {
    if (this.world.heart.isScared) return vary("company start scared", ["I'm here. I can hear you. Breathe.", "Okay. I've got you. Just listen to my voice."]);
    return vary("company start", ["I'm right here. Take your time.", "You got it. I'm listening.", "Sure. Talk, or don't. I'm here."]);
  }

  companyEnd() {
    // Nobody leaves somebody frightened (`Walkie.updateCompany`): this isn't going, only off the line.
    if (this.world.heart.isScared) return vary("company end scared", ["I'm letting you go, but I'm right here. Keep breathing, and call me.", "I'm not going anywhere. Call me the second you need me."]);
    // County doesn't go anywhere: there's nobody else on her desk tonight.
    if (this.world.walkie.relief.isCounty) return vary("company end county", ["I'll let you get on. I'm here if you call.", "That's me, twelve. Call if you need me."]);
    return vary("company end", ["I've got another call. Give me a minute.", "I have to take this one. I won't be long.", "Got to go for a minute. You're all right."]);
  }

  quiet() {
    if (this.world.heart.isScared) return vary("quiet scared", isMotel ? ["Hold your breath if you can. Listening.", "Easy. Stand still, and let me hear the building."] : ["Hold your breath if you can. Listening.", "Easy. Stand still, and let me hear the house."]);
    return vary("quiet", ["Quiet a second. I'm listening.", "Hold still, and hold the button down.", "Okay. Don't move. Listening.", "Turning you up. Not a sound."]);
  }

  onlyYou() {
    if (this.world.heart.isScared) return vary("only you scared", ["All I can hear is you breathing. Stand still for me.", "You're shaking the mic. Stop moving and try again."]);
    return vary("only you", ["All I can hear is you. Stand still and ask me again.", "That's just your boots. Stop, or keep low, and try again.", "Can't hear past you. Keep still, or crouch, next time."]);
  }

  /** What comes through an open mic. True, but never says where. */
  hear() {
    const { ghost, world } = this;
    this.heardHeart = false;
    // What they say is evidence, so nothing claims one heart while a small one is in reach of the mic.
    const oneHeart = (lines: string[], only: string) => (this.smallPickup > 0 ? lines : [...lines, only]);
    if (world.hold.stage === 3 && !ghost.manifested && Math.random() < HELD_HEAR_CHANCE) {
      if (ghost.playerInRoom) return vary("hear held near", ["There's a heart on here that isn't right. It's in the room with you.", "That beat's wrong. That's not yours. Officer, that's not yours."]);
      return vary("hear held", oneHeart(["I can hear the walls going. It's in time with you. That's the good news."], "One heart. It's just very big."));
    }
    if (ghost.manifested) return vary("hear visible", oneHeart(["Officer... there's someone in there with you.", "That's not you. Who is that?", "Somebody just breathed into the mic."], "One heart. Two of you. Officer, I only hear one heart."));
    if (Math.random() < CANT_TELL_CHANCE) return vary("hear unsure", ["Too much noise on the line. I can't tell.", "Lost it. Couldn't make anything out.", "Something, but the line's bad. Sorry."]);

    const { distance } = world.audio.tracePath(ghost.head);
    const heart = this.hearSmall(distance);
    if (heart) return heart;
    if (ghost.hand) return vary("hear hand", ["One heart. And there's something right behind you. Who's that?", "I've got you. Only you. So who's that breathing on your mic?"]);
    // How near, and never nearer or further than last time: that made listening in a way to track it.
    return this.describe(distance, ghost.isMoving);
  }

  /** A heart that isn't theirs, unless the ghost's a good deal nearer. Nothing the ghost does sounds like one. */
  private hearSmall(ghostAt: number) {
    const { child } = this.world;
    if (!child || child.isOut) return null;
    const { distance } = child;
    if (distance > FAINT || ghostAt + DROWNS_OUT < distance) return null;
    this.heardHeart = true;
    if (child.isFollowing) return vary("hear two held", ["Two hearts. One's small, and it's right up against you.", "That's you, and that's somebody little. I've got you both."]);
    if (distance < NEARBY) return vary("hear two near", ["Wait. There's another heart. Quick. It's close to you.", "Two hearts. One's going like a bird's. They're right near you, 12.", "That's not yours. That's small, and it's frightened, and it's close."]);
    return vary("hear two far", ["There's another one. A heart. Further in.", "Two. The other one's a long way off. But that's a heart.", "I've got a second heart on here. Faint. It isn't by you."]);
  }

  /** 0..1, how loud a small heart is through an open mic. */
  get smallPickup() {
    const { child } = this.world;
    return !child || child.isOut ? 0 : Math.max(0, 1 - child.distance / FAINT);
  }

  /** Reacting to something the ghost did, over an open mic. Null if it isn't a sound in the house. */
  overheard(kind: ActionName, at: Vector3) {
    const lines = OVERHEARD[kind];
    if (!lines) return null;
    const { audio, heart } = this.world;
    const { distance } = audio.tracePath(at);
    if (distance > FAINT) return vary("overheard faint", OVERHEARD_FAINT);
    if (distance < NEXT_TO_YOU && Math.random() < STARTLED_CHANCE) return vary("overheard close", OVERHEARD_CLOSE);
    if (heart.isScared && Math.random() < STARTLED_CHANCE) return vary("overheard scared", OVERHEARD_SCARED);
    return vary(`overheard ${kind}`, lines);
  }

  startLog() {
    const again = this.world.log.lines.some((l) => l.heard);
    // The first visit, the heart is under every line. It's paperwork until a call has been caught, and after that only where to
    // listen: the rule was said out each time (2026-12-09), which solved it before it had frightened anybody.
    if (isFirstVisit) {
      if (!this.isOntoIt) return again ? vary("log again first routine", ["Here's what's new. Stop me if any of it's wrong.", "Rolling. Tell me if I've misheard any of it."]) : vary("log first routine", ["Here's your log, off the tape. Stop me if I've got anything wrong.", "Playing you back, for the statement. Tell me if any of it's wrong."]);
      return vary("log first", ["Here's what's new, off the tape. Listen under the words. Stop me if one isn't you.", "Rolling. Listen to what's under each one. Tell me if it isn't you."]);
    }
    if (!this.isOntoIt) {
      if (again) return vary("log again routine", ["Here's what's new. Same as before, stop me if I've got something wrong.", "Rolling. Tell me if I've misheard any of it."]);
      return vary("log routine", [
        "Here's your log, off the tape. Stop me if I've got anything wrong. If one's hard to make out, I can take the voice off it. Just the one.",
        "Playing you back, for the statement. Tell me if any of it's wrong. I can drop the voice on one of them, if you want to hear what's under it.",
      ]);
    }
    if (again) return vary("log again", ["Here's what's new. Stop me if it isn't you. One of them I can take the voice off.", "Rolling. Listen to how it's said. You get one with the voice off."]);
    return vary("log", [
      "Here's your log. Stop me if it isn't you. You breathe, when you talk. I can take the voice off one, and we'll hear what's under it.",
      "I've got you on tape. Listen to how it's said. I can only take the voice off one, so say which.",
    ]);
  }

  /** There's something on their log to hear. Paperwork until they have cause, as reading it is. */
  offerLog() {
    if (!this.isOntoIt) return vary("offer log routine", ["12, I've got a few things of yours on the log. Say when, and I'll read them back.", "Couple of yours to go over, 12. When you've got a minute, have me play your log."]);
    return vary("offer log", ["12. There's more on your log. I want you to hear it, somewhere you can stand still.", "Your log's got longer, 12. Have me play it when you're clear of anything."]);
  }

  /** Where it leaves them. Never what's known and what isn't: that's for them to put together, and they may have it wrong. */
  afterLog() {
    const { missing } = this.world.log;
    if (this.world.reading.isDone) return "That's everything, and it's been read. Come on out, 12.";
    const { name } = this.world.past.place;
    if (missing.length === 0) {
      return vary("log maybe all", [
        `That may be all it's going to give us. You can come out, 12. Or take something of theirs to ${the(name)}, and call me from there.`,
        `I don't know that there's more. If you want it to stop, something of theirs, in ${the(name)}, and ask me there. Or come home.`,
      ]);
    }
    return vary("log nothing", ["That's all that's new.", "That's it. I'll keep it rolling.", "That's the lot, up to now."]);
  }

  /** Answering something the player never said. */
  copy() {
    return vary("copy", [`Copy, 12. Logged at ${this.world.clock.timeOfNight()}.`, "Copy that, 12.", "Copy. I've got that down.", "Copy, 12. You sound tired.", "Say again? ...No, I got it. Copy.", "Copy that. Didn't sound like you for a second.", "Logged. You all right in there?"]);
  }

  /** The player says it wasn't them. */
  itWasYou() {
    const said = ["It was you. Your voice, your call sign. Are you all right?", "Then who did I just talk to? ...It was you."];
    const playable = ["I've got it on tape, officer. Ask me for your log and I'll play it.", "You keyed up and you talked. It's on your log, if you want to hear it.", "I can't hear a heart under a live call. On the tape I could. Ask me for your log."];
    // Once they've stopped listening they won't play it.
    return vary("it was you", this.world.log.isClosed ? said : [...said, ...playable]);
  }

  /** The player asks whether that last call was them. */
  thatWasMe() {
    return vary("that was me", ["That was me. Why, who else would it be?", "Yes, that was me. You all right?", "That was me, officer. I'm right here."]);
  }

  /** It wasn't. From here on they prove it. `since` is when they last spoke. */
  /** `since` is null when they last spoke this same minute. */
  thatWasNotMe(since: string | null, warned: boolean, spokeSince = false) {
    // It has spoken since, so it can only vouch for before.
    if (spokeSince) {
      const before = since
        ? vary("not me before", [`The one before mine? That wasn't me. I'd said nothing from ${since} till then.`, `Not that one. Between ${since} and my last call I never keyed up.`])
        : vary("not me before now", ["The one before mine? That wasn't me.", "Not that one. That wasn't me."]);
      return warned ? `${before} Don't do what it says.` : `${before} From now on I'll give the time first. If it's wrong, it isn't me.`;
    }
    if (warned && !since) return vary("not me again now", ["No. I'd only just stopped talking. It had the time wrong, didn't it?", "That wasn't me. Nothing since my last call. Don't do what it says."]);
    if (warned) return vary("not me again", [`No. I've said nothing since ${since}. It had the time wrong, didn't it?`, `That wasn't me. Not since ${since}. Don't do what it says.`]);
    const line = since
      ? vary("not me", [`No. I haven't said a word since ${since}. What did it tell you?`, `Officer, I've been quiet since ${since}.`, `That wasn't me. I last spoke at ${since}.`])
      : vary("not me now", ["No. I haven't said a word since my last call. What did it tell you?", "Officer, that wasn't me. I'd only just stopped talking.", "That wasn't me. I'd said my piece a moment before it."]);
    return `${line} From now on I'll give the time first. If it's wrong, it isn't me.`;
  }

  /** The ghost spoke while they were listening. */
  brokenInto() {
    return vary("broken into", ["...That wasn't me. Was that you?", "Who said that? Officer, who said that?", "Somebody's on this channel with us.", "Tell me that was you."]);
  }

  /** 0..1, how loud the ghost is through an open mic. */
  get pickup() {
    const { ghost, world } = this;
    return ghost.manifested ? 1 : Math.max(0, 1 - world.audio.tracePath(ghost.head).distance / FAINT);
  }

  private describe(distance: number, moving: boolean) {
    if (distance < NEXT_TO_YOU) {
      return vary("hear next to", ["...Who's that breathing next to you?", "Don't move. It's right there.", "Someone's standing with you. Aren't they?", "That's close. That's really close.", "I can hear it better than I can hear you."]);
    }
    if (distance < NEARBY) {
      return moving
        ? vary("hear near moving", ["Footsteps. Close, and they're not yours.", "Something's walking. Near you.", "I hear steps. You're standing still, right?", "It's on the move, and it isn't far.", ...(this.smallPickup > 0 ? [] : ["Steps, and they're close. I only hear one heart."])])
        : vary("hear near", ["Something's near you. It's not moving.", "There's something there. It's waiting.", "I can hear something close by. Just... there.", "It's holding still. So should you."]);
    }
    if (distance < FAINT) {
      return moving
        ? vary("hear far moving", ["Something's moving. Not close.", "Steps, I think. A long way in.", "Something's on the move in there. Not near you.", "Somebody's walking around in there. Not by you."])
        : vary("hear far", isMotel ? ["Maybe something, further in. Can't be sure.", "Faint. Could be something, could be the building.", "There's a sound, but it's a ways off.", "Almost nothing. Almost."] : ["Maybe something, further in. Can't be sure.", "Faint. Could be something, could be the house.", "There's a sound, but it's a ways off.", "Almost nothing. Almost."]);
    }
    if (this.world.heart.isScared) return vary("hear nothing scared", ["Just you. And your heart.", "Nothing but your breathing. It's loud.", "There's only you on here. Slow it down."]);
    return vary("hear nothing", ["Just you.", "Nothing. Only you.", "One heart. Yours.", "Dead quiet on this end.", "I've got nothing but you breathing.", "You're alone, far as I can tell."]);
  }

  /** What a neighbor saw at its window, if they did, or else what to look out for. */
  aboutRoom(room: Room) {
    const since = this.world.clock.time - (this.ghost.lastIn.get(room) ?? -Infinity);
    const overlooked = this.world.windows.some((w) => w.spec.room === room && w.curtain.isOpen);
    // Not while it's still in there: "just now" would say it's in the room with them.
    if (overlooked && since < SIGHTING_WITHIN && this.ghost.room !== room && Math.random() < SIGHTING_CHANCE) {
      const minutes = this.world.clock.minutesIn(since);
      const when = minutes < 1 ? "just now" : minutes < 2.5 ? "a minute ago" : "a few minutes back";
      return { line: vary("sighting", SIGHTINGS(when)), warning: null };
    }
    const warning = this.warnings.get(room) ?? this.chooseWarning(room);
    this.warnings.set(room, warning);
    return { line: vary(`warning ${warning}`, WARNINGS[warning]), warning };
  }

  /** Something that could really happen there, more likely what this ghost favors. */
  private chooseWarning(room: Room): Warning {
    const { doors, windows, radio, items } = this.world;
    const fits: Record<Warning, boolean> = {
      footsteps: true,
      knock: true,
      lights: true,
      flashlight: true,
      door: doors.some((d) => d.rooms.includes(room)),
      creep: doors.some((d) => d.rooms.includes(room)),
      whisper: true,
      scratch: true,
      sway: true,
      radio: this.world.roomAt(radio.mesh.position) === room,
      throw: items.some((i) => this.world.roomAt(i.mesh.position) === room),
      window: windows.some((w) => w.spec.room === room),
      curtain: windows.some((w) => w.spec.room === room),
    };
    const options = (Object.keys(fits) as Warning[]).filter((w) => fits[w]);
    // Ones already given for other rooms are less likely, so they don't all sound alike.
    const given = [...this.warnings.values()];
    const weights = options.map((w) => (this.ghost.haunting.likes[w] ?? 1) / (1 + 3 * given.filter((g) => g === w).length));
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    return options.find((_, i) => (roll -= weights[i]) <= 0) ?? options[0];
  }

  /** A part of the house with the room in it, as seen coming in the front door. */
  private areaOf(room: Room) {
    const x = (room.minX + room.maxX) / 2;
    if (isMotel) {
      // The units and reception are the front row, and the units go on west.
      const areas = [room.minZ < FRONT_TO ? "the front of the building" : "the back of the building"];
      if (x < -1) areas.push("the west end");
      if (x > 1) areas.push("the east end");
      return pick(areas);
    }
    const areas = [room.minZ < FRONT_TO ? "the front of the house" : room.minZ < MIDDLE_TO ? "the middle of the house" : "the back of the house"];
    if (x < -1) areas.push("the left side of the house");
    if (x > 1) areas.push("the right side of the house");
    return pick(areas);
  }

  aboutFigure(entry: Entry) {
    this.lastTold = this.world.clock.time;
    const line = isMotel ? vary("described motel", DESCRIBED_MOTEL) : Math.random() < DESCRIBED_CHANCE ? vary("described", DESCRIBED[this.ghost.haunting.name]) : vary("described plain", DESCRIBED_PLAIN);
    if (this.reports.includes(entry)) return line;
    const times = this.timesTold("figure");
    if (times > 0 && Math.random() < PAPERWORK_CHANCE && may("paperwork")) {
      happened("paperwork");
      this.logReport(entry);
      return `${this.seenAgain(times)} ${line} ${vary("paperwork", PAPERWORK)}`;
    }
    this.logReport(entry);
    return times > 0 ? `${this.seenAgain(times)} ${line}` : line;
  }

  /** The second sighting, or doubt from the third. */
  private seenAgain(times: number) {
    return times > 1 ? vary("doubted", DOUBTED(COUNTS[times - 2] ?? "more than ten")) : vary("seen again", SEEN_AGAIN);
  }

  /** Everybody they said they saw. */
  get toldSeen() {
    return this.reports.filter((r) => r.kind === "figure");
  }

  /** What the ghost says to be let go, in the player's voice. */
  signingOff() {
    return vary("signing off", isMotel ? ["Dispatch, 12. Building's clear. I'm coming out.", "12 to dispatch. Nobody here. I'm done, I'm walking out.", "That's every room, dispatch. Empty. I'm coming home."] : ["Dispatch, 12. House is clear. I'm coming out.", "12 to dispatch. Nobody here. I'm done, I'm walking out.", "That's every room, dispatch. Empty. I'm coming home."]);
  }

  /** It has them convinced, and why. */
  signedOff() {
    if (this.world.testimony.heartKnown > SOUNDS_RIGHT) return vary("signed off heart", ["Copy, 12. Good strong heart on you. I'll see you at the door.", "There you are. I'd know that heart anywhere. Come on out, 12."]);
    return vary("signed off", ["Copy, 12. You're clear. I'll see you at the door.", "Copy that. Good work tonight, 12. Come on out."]);
  }

  /** Said by the player, who shouldn't be in there any more. */
  stillThere(again: boolean) {
    if (again) return vary("still there again", ["You again. All right. Not a word. Let me hear you.", "Same as before, whoever this is. Quiet, and stand still."]);
    return vary("still there", ["I've got 12 walking out. So who's this? Don't talk. Let me hear a heart.", "No. 12's on the way to the door. ...Say nothing. Let me listen."]);
  }

  restored() {
    return vary("restored", isMotel ? ["Then who's that in the corridor? ...You're not signed off. I've got you. Get out of there.", "It's you. God. I was about to say good night to it. You're back on my board, 12.", "That's you. I had the pen on the paper. I'm tearing it up. Stay out of the corridor a minute."] : ["Then who's that in the hall? ...You're not signed off. I've got you. Get out of there.", "It's you. God. I was about to say good night to it. You're back on my board, 12.", "That's you. I had the pen on the paper. I'm tearing it up. Stay off the hall a minute."]);
  }

  /** They've said the call just made wasn't theirs. The rule, the first time: it's the one the mic check showed them. */
  liveCheck(isFirst: boolean) {
    if (isFirst) return "Then stand still and say nothing. Chest mic's open, same as before you went in. Let me hear you.";
    return vary("live check", ["Quiet. Let me hear you.", "Hold still. Mic's open. Say nothing.", "Then let me hear your heart. Don't move.", "Stand where you are. I'm listening."]);
  }

  /** It's them, so it wasn't. `from` where the call came from. */
  liveCaught(from: string) {
    return vary("live caught", [
      `I've got your heart on the open mic. And that call's still coming in over the top of it, from ${the(from)}. You can't be both. It's off your log. ...Listen. It hasn't let go.`,
      `There you are. One heart, standing still. And something else on your channel, in ${the(from)}, with none. Struck. ...It's still keyed.`,
      `That's your heart, right where you are. Whatever called from ${the(from)} isn't under it. I'm taking it out. ...It's still talking.`,
    ]);
  }

  /** The first one ever caught, caught as it was made. */
  liveTaught() {
    this.toldWhy();
    return `${WHY_THEY_LISTEN} You did it right. Tell me there and then, and hold still. What gets past you is on the tape, and we'll find it there.`;
  }

  /** They'd rather be sure. */
  challenge(again: boolean) {
    if (again) return vary("challenge again", CHALLENGES_AGAIN);
    return this.world.log.caught.length > 0 ? vary("challenge called", CHALLENGES_CALLED) : vary("challenge", CHALLENGES);
  }

  itsYou(bpm: number) {
    return vary("its you", [`${bpm}. There you are.`, `All right. ${bpm}. That's you.`, `${bpm}, and it's yours. Go on, then.`]);
  }

  /** Why they can't be sure. Each is something the player can do something about. */
  cantBeSure(why: "moving" | "racing" | "two") {
    if (why === "moving") return vary("unsure moving", ["All I've got is boots. Stand still, or get low, and ask me again.", "You're moving. Or something is. Hold still and ask again."]);
    if (why === "racing") return vary("unsure racing", ["That's going too hard to know whose it is. Stay on with me a minute.", "Could be yours. Could be anybody's, going like that. Breathe with me first.", "Too fast to tell. I'm not going anywhere. Let it come down."]);
    return vary("unsure two", ["I've got two on here. Walk away from it. Then ask me.", "There's one, and there's one just after it. Get somewhere else, and ask me again."]);
  }

  aboutLockedIn() {
    if (this.world.hold.stage === 3) return vary("locked in held", ["It's got you by the heart. Get that down, and then try the door.", "Don't pull. Stand still. Let your heart settle, and it'll have nothing to hold.", "Breathe. It isn't the door it's holding. Slow down, then try."]);
    if (this.lockedInBefore) return vary("locked in again", ["Again? It let go before. It will now. Keep trying.", "Same as last time. Wait it out, then pull.", "I know. I'm here. It let go last time."]);
    this.lockedInBefore = true;
    return vary("locked in", LOCKED_IN);
  }

  aboutPower() {
    return vary("power", POWER);
  }

  order(): Order {
    const { player, rooms, doors, switches, windows, clock } = this.world;
    // Only what they do themselves counts, or their saying so would give away that the ghost did it.
    const asked = clock.time;
    // Not a room they can't get into: the one with no number, while it's locked.
    const elsewhere = rooms.filter((r) => r !== player.room && !(APART.includes(r.name) && this.world.doors.some((d) => d.isLocked && d.spec.rooms.includes(r))));

    // Only the one that's given is worded, so the others' wordings aren't used up unsaid.
    const options: (Omit<Order, "line"> & { key: string; lines: string[] })[] = [];
    const least = elsewhere.sort((a, b) => (this.visited.get(a) ?? 0) - (this.visited.get(b) ?? 0))[0];
    // In the motel it's the next room on the sheet, and asked for far more often than anything else. What's been called clear,
    // by them or not, isn't asked after again.
    const { motelCase } = this.world;
    // Sent back to one they've done, where somebody's been seen since: half the times there's one.
    const back = motelCase?.toReopen(this.ghost.room);
    if (motelCase && back && Math.random() < 0.5) {
      return {
        line: motelCase.backTo(back),
        report: `${The(back.room.name)}`,
        given: () => motelCase.reopen(back.room),
        check: () => motelCase.hasReported(back.room),
        quiet: true,
      };
    }
    const next = motelCase?.left.find((r) => r !== player.room);
    if (motelCase && next) {
      // Done once it's been reported: what they found in it is theirs to say (`Walkie.callClear`).
      const order = {
        lines: [`I still need ${the(next.name)}. Go through it and tell me what's in there.`, `What's your status on ${the(next.name)}?`, `${The(next.name)}'s next on my sheet. Go through it for me.`],
        report: `${The(next.name)}`,
        check: () => motelCase.sheet.some((c) => c.room === next),
        quiet: true,
      };
      for (let i = 0; i < 3; i++) options.push({ key: "order clear", ...order });
    } else options.push({
      key: "order check",
      lines: [`When you can, check ${the(least.name)}.`, `Have you been through ${the(least.name)} yet? Take a look.`, `Do me a walk-through of ${the(least.name)}.`],
      report: `Checked ${the(least.name)}`,
      check: this.spend(least, 4),
    });

    const dark = elsewhere.filter((r) => !r.lit);
    if (dark.length > 0) {
      const room = pick(dark);
      options.push({
        key: "order light",
        lines: [`See if you can get a light on in ${the(room.name)}.`, `I'd feel better with a light on in ${the(room.name)}.`],
        report: `Light's on in ${the(room.name)}`,
        check: () => room.lit && switches.some((s) => s.room === room && player.hasUsed(s, asked)),
      });
    }
    const open = doors.filter((d) => d.isOpen);
    if (open.length > 0) {
      const door = pick(open);
      const { name } = door.spec;
      options.push({
        key: "order door",
        lines: [`Do me a favor and shut ${the(name)}.`, `Don't leave ${the(name)} open.`],
        report: `Shut ${the(name)}`,
        check: () => !door.isOpen && !door.isMoving && player.hasUsed(door, asked),
      });
    }
    const ajar = windows.filter((w) => w.isOpen).map((w) => w.spec.room);
    if (ajar.length > 0) {
      const room = pick(ajar);
      options.push({
        key: "order window",
        lines: [`Shut that ${room.name} window if you pass it.`, `Get ${the(room.name)} window closed, would you?`],
        report: `Shut ${the(room.name)} window`,
        check: () => {
          const here = windows.filter((w) => w.spec.room === room);
          return here.every((w) => !w.isOpen && !w.isMoving) && here.some((w) => player.hasUsed(w, asked));
        },
      });
    }
    if (this.reports.length >= 2) {
      const room = pick(elsewhere);
      options.push({
        key: "order wait",
        lines: [`If you're up to it, wait in ${the(room.name)} for twenty seconds. Just listen.`, `Try something for me. Twenty seconds in ${the(room.name)}. Don't do anything.`],
        report: `Waited in ${the(room.name)}`,
        check: this.spend(room, 20),
      });
    }
    const { key, lines, ...order } = pick(options);
    return { ...order, line: vary(key, lines) };
  }

  /** True after the player has spent this long in the room in one go. */
  private spend(room: Room, seconds: number) {
    let spent = 0;
    return (dt: number) => {
      spent = this.world.player.room === room ? spent + dt : 0;
      return spent >= seconds;
    };
  }
}
