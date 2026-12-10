import { MINUTE } from "./clock";
import { isFirstVisit } from "./endings";
import type { Ghost } from "./ghost";
import type { Room } from "./house";
import type { Happening, Household } from "./past";
import { LEAKS } from "./person";
import type { Standing } from "./statement";
import { isMotel } from "./site";
import { shuffled, vary, The, the } from "./vary";
import type { World } from "./world";

/** What the ghost has to say: who it was, what happened and where. */
export type Piece = "who" | "what" | "where";
export const PIECES: Piece[] = ["who", "what", "where"];

/** Something the ghost said to dispatch in the player's voice. */
export interface Call {
  time: number;
  /** As it goes on the log, in words the player's notes never use. */
  text: string;
  /** Word for word what one of their notes would say, and where. Only used while the place gives it away. */
  forged: { text: string; room: Room; carried?: Standing } | null;
  /** What else it said. Only heard if the player disowns the call. */
  words: string;
  piece: Piece;
  /** Where it was when it called. */
  room: Room;
  /** In the motel: the room it called clear, which dispatch takes off the sheet unless the call's struck (`motelCase.ts`). */
  clears?: Room;
  /** In the house: that they've found who the welfare check is on, up in the attic (`welfare.ts`). */
  finds?: boolean;
}

/** Notes have to have been up this long before it repeats one. */
const ECHO_AFTER = 60;
const ECHO_FROM = 3;
const ECHO_CHANCE = 0.2;
/** How often it repeats something the player once signed for. */
const CARRIED_CHANCE = 0.4;
/** What it knows of the player's heart to begin with, for each of those. */
const KNOWN_FROM_EACH = 0.12;
const MOST_KNOWN = 0.6;
/** How often it reports something it did itself that the player missed, and for how many seconds that's news. */
const FORGE_CHANCE = 0.75;
const STILL_NEWS = 90;
/** Seconds either side of the minute on the log that the player has to have been somewhere else. */
const ELSEWHERE = 30;
const ODD_CHANCE = 0.45;

// ---- What goes on the log ----
// Nothing here may ever be written as a real note, since the place doesn't always give it away.

const WHO: Record<Household, string[]> = {
  family: ["Heard a child. Just the once", "Somebody small went past me"],
  elderly: ["Heard an old man clear his throat", "Somebody old was talking to himself"],
  lodger: ["Heard somebody unpacking", "Somebody asked me if the room was taken"],
  nurse: ["Somebody asked me for water", "Heard a bell. The kind for calling a nurse"],
};

const WHAT: Record<Happening, string[]> = {
  fire: ["Smelled smoke", "One of the walls is warm"],
  drowned: ["Heard water running. The taps are off", "My sleeves are wet"],
  "shut away": ["Heard scratching, low down on a door", "Somebody asked to be let out"],
  vanished: ["Somebody answered me from an empty room", "Lost sight of myself for a minute"],
  killed: ["Heard two people. Then one", "Heard somebody fall. They didn't get up"],
  left: ["Supper's still warm", "Counted the beds. One too many slept in"],
};

const WHERE = (place: string) => [`Stood in ${the(place)} for a while. It's quiet in there`, `Back in ${the(place)}. I keep ending up in ${the(place)}`, `Sat down in ${the(place)}. Just for a minute`];

/** Could be anyone's, except that they aren't the player's. */
const ODD: Record<Ghost["haunting"]["name"], string[]> = {
  grieving: ["Nobody here. I'm sure of it", "I'd like to stay a little longer", "I keep going back to that room", "I stayed very still and it passed me"],
  // Near a real note's wording, one of these would be taken for the player's. Keep them clear of the attic, the telephone and `parrot`.
  unaware: isMotel ? ["Somebody's left the kettle on", "Laid the table. Nobody came", "Somebody's in my room", "Somebody keeps saying my call sign. Not you"] : ["Somebody's left the kettle on", "Laid the table. Nobody came down", "Somebody's in my house", "Somebody keeps saying my call sign. Not you"],
  unfinished: ["Don't send anyone else", "It wants something. I'm going to find it", "Checked every room. It isn't where it should be", "I let myself in. I can let myself out"],
  spiteful: ["It wasn't me", "I was here that night", "Put my name on it, then", "Nobody saw anything"],
};

/** In the motel, calling a room clear that they never cleared. Never the words of their own call (`walkie.ts`, "call it clear"). */
const CLEARS = (room: string) => [`${The(room)}'s empty. Nobody in there`, `Nothing in ${the(room)}. You can take it off`, `Been through ${the(room)}. There's nobody`];
const CLEAR_CHANCE = 0.5;
/** In the house, how often a call has them found the one they were sent for. */
const FIND_CHANCE = 0.35;

/** Added while the player listens to the rest of it. */
const LISTENING = ["I can hear you listening to this", "I'm right here. Keep listening", "Don't take that one out", "Is that what I sound like?", "Turn it up. I can't hear myself"];

// ---- What it really said ----

const I_WAS: Record<Household, string[]> = {
  family: ["There were three of us. I was the little one.", "I was the child. I'm still the child."],
  elderly: [isMotel ? "I was the old man. Forty years in this place, and she never said my name in it again." : "I was the old man. Forty years in this house, and she never said my name in it again.", "I was her husband. She can't hear me either."],
  lodger: isMotel ? ["I rented the room. Nobody wrote down my name.", "I stayed by the week. I paid to the end of the month."] : ["I rented the room. Nobody wrote down my name.", "I was the lodger. I paid to the end of the month."],
  nurse: ["I was the patient. She said she would be right back.", "I was the one in the bed. I rang and I rang."],
};
/** When whoever lived there got away, it was never one of them. */
const I_WATCHED: Record<Household, string[]> = {
  family: ["There were three of them. I counted them every night."],
  elderly: ["There were two of them, and they were old. I counted them every night."],
  lodger: isMotel ? ["There was an owner and a long-stay guest. I had them both by name."] : ["There was a landlord and a lodger. I had them both by name."],
  nurse: ["One in the bed and one in the chair. I sat up with both of them."],
};

const IT_WAS: Record<Happening, string[]> = {
  fire: ["It burned. I could hear them all standing outside.", "It was only ever hot where I was."],
  drowned: ["My mouth was full, and the floor was dry.", "There wasn't any water. I drowned in it."],
  "shut away": ["They put the plate down. They never looked up.", "They shut me in. After a while I stopped being in there."],
  vanished: ["They look right at me. They've been looking for years.", "I never left. They stopped seeing me."],
  killed: ["I didn't fall. I knew the hands.", "It wasn't an accident. They were sorry after."],
  left: ["I only wanted them to stay. I'd learned all their names.", "They packed while they thought I slept. I don't sleep."],
};

const IT_STARTED: Record<Happening, (place: string) => string> = {
  fire: (place) => `It started in ${the(place)}. It stayed in ${the(place)}.`,
  drowned: (place) => `${The(place)}. Feel how dry it is in ${the(place)}.`,
  "shut away": (place) => `${The(place)}. The bolts were on the outside.`,
  vanished: (place) => `I went into ${the(place)}. I'm still in ${the(place)}.`,
  killed: (place) => `It was in ${the(place)}. They scrubbed ${the(place)}.`,
  left: (place) => `I was in ${the(place)} before any of them.`,
};

/**
 * The ghost's side of it, told to dispatch over the player's channel, in the player's voice. Each call hides one piece of
 * what happened behind something that could pass for a note.
 */
export class Testimony {
  readonly calls: Call[] = [];
  /** It has called while the player was listening to their log, which it only does once. */
  interrupted = false;
  /** 0..1, how well it knows what the player's heart sounds like. */
  heartKnown = 0;
  private left = shuffled(PIECES);
  /** Where the player has been. */
  private stays: { room: Room; from: number; until: number }[] = [];
  /** What earlier visits left standing that it hasn't repeated yet. */
  private carried: Standing[];

  constructor(private world: World) {
    // Not shuffled here: this is built while the case number decides every roll, and how many lines stand is the browser's.
    this.carried = [...world.statement.standing];
    this.heartKnown = Math.min(MOST_KNOWN, KNOWN_FROM_EACH * this.carried.length);
  }

  update() {
    const { player, clock } = this.world;
    const last = this.stays.at(-1);
    if (last?.room === player.room) last.until = clock.time;
    else this.stays.push({ room: player.room, from: clock.time, until: clock.time });
  }

  /** For a visit left in the middle (`kept.ts`): rooms by name. */
  keep() {
    const calls = this.calls.map((c) => ({ ...c, room: c.room.name, forged: c.forged && { ...c.forged, room: c.forged.room.name }, clears: c.clears?.name }));
    // Where they were and when: without it a call taken up again couldn't tell where they hadn't been (`wasIn`).
    const stays = this.stays.map((s) => ({ ...s, room: s.room.name }));
    return { calls, stays, left: [...this.left], heartKnown: this.heartKnown, interrupted: this.interrupted, carried: [...this.carried] };
  }

  /** `earlier`: seconds to take off that visit's times to have them on this one's clock. */
  restore(kept: ReturnType<Testimony["keep"]>, earlier: number) {
    const { world } = this;
    for (const c of kept.calls) {
      const room = world.roomNamed(c.room);
      const forgedIn = c.forged && world.roomNamed(c.forged.room);
      const clears = c.clears ? world.roomNamed(c.clears) : undefined;
      if (room && (!c.forged || forgedIn)) this.calls.push({ ...c, time: c.time - earlier, room, forged: c.forged && { ...c.forged, room: forgedIn! }, clears: clears ?? undefined });
    }
    // Visits kept before 2026-12-09 have none.
    for (const s of kept.stays ?? []) {
      const room = world.roomNamed(s.room);
      if (room) this.stays.push({ room, from: s.from - earlier, until: s.until - earlier });
    }
    this.left = kept.left;
    this.heartKnown = kept.heartKnown;
    this.interrupted = kept.interrupted;
    this.carried = kept.carried;
  }

  /** None of them has been made yet, and it's how the player finds out that they are. */
  get isFirst() {
    return this.calls.length === 0 && this.world.lesson.isNeeded;
  }

  get isOver() {
    return this.left.length === 0;
  }

  /** Out loud, they hear what it says, so it has to be what's on the log. */
  call(ghost: Ghost, how: "over the radio" | "out loud" | "while listening" = "over the radio") {
    const whileListening = how === "while listening";
    const piece = this.left.pop()!;
    const clears = how === "over the radio" ? this.toClear(ghost) : null;
    const { welfare } = this.world;
    const finds = how === "over the radio" && !clears && welfare !== null && !welfare.foundCall && Math.random() < FIND_CHANCE;
    const said = whileListening ? vary("log listening", LISTENING) : clears ? vary("log clear", CLEARS(clears.name)) : finds ? welfare!.found() : this.passingFor(piece, ghost);
    const copied = how === "over the radio" && !clears && !finds ? this.forge(ghost) : null;
    // Now and then a word of whoever it was gets into its copy of them (`person.ts`): never on the first call anybody hears,
    // which teaches the voice, and kept with the line so it says the same every time it's played.
    const { person } = this.world;
    const leaks = !isFirstVisit && !this.isFirst && Math.random() < LEAKS;
    const text = leaks ? person.leak(said) : said;
    // Not a line carried from an earlier visit, which is known by its words when it's caught.
    const forged = copied && leaks && !copied.carried ? { ...copied, text: person.leak(copied.text) } : copied;
    const call: Call = { time: this.world.clock.time, text, forged, words: this.words(piece), piece, room: ghost.room, ...(clears && { clears }), ...(finds && { finds }) };
    this.calls.push(call);
    this.interrupted ||= whileListening;
    return call;
  }

  /**
   * In the motel, a room it calls clear for them, so dispatch stops asking after it: where somebody's hiding, where it happened,
   * or where it is. Only one still on the sheet.
   */
  private toClear(ghost: Ghost) {
    const { motelCase, child, past } = this.world;
    if (!motelCase || Math.random() > CLEAR_CHANCE) return null;
    const { left } = motelCase;
    const hiding = child && !child.isOut ? child.room : null;
    return [hiding, past.place, ghost.room].find((r) => r && left.includes(r)) ?? null;
  }

  /** What the log says. A forged line is from somewhere the player wasn't, or else it isn't used. */
  asLogged({ forged, text, room, time, clears, finds }: Call) {
    // Once it has their ways (`taken.ts`) a call of its own is logged from where they were themselves (2026-12-09): a room they
    // weren't in gave every call away to anybody who kept track of their feet, with no listening to it at all. The voice and
    // what's under it still do. Never on the first visit, when the place is what teaches them, nor a line that names a room.
    if (!forged && !clears && !finds && !isFirstVisit && this.world.taken.got("ways")) {
      const there = this.stays.find((s) => s.from <= time && s.until >= time);
      if (there) return { text, from: there.room.name };
    }
    if (forged) {
      const elsewhere = [forged.room, ...this.longestAway()].find((r) => !this.wasIn(r, time));
      if (elsewhere) return { text: forged.text, from: elsewhere.name };
    }
    return { text, from: room.name };
  }

  private longestAway() {
    const left = (room: Room) => this.stays.filter((s) => s.room === room).at(-1)?.until ?? -1;
    return [...this.world.rooms].sort((a, b) => left(a) - left(b));
  }

  /** The player could think they were there around then, going by the time on the log. */
  private wasIn(room: Room, time: number) {
    const minute = MINUTE * Math.floor(time / MINUTE);
    return this.stays.some((s) => s.room === room && s.until > minute - ELSEWHERE && s.from < minute + MINUTE + ELSEWHERE);
  }

  /** Something they once signed for, or it really did, or they really noted. All that's wrong with it is where they were. */
  private forge(ghost: Ghost): Call["forged"] {
    const { notebook, clock } = this.world;
    if (Math.random() < CARRIED_CHANCE) {
      const [carried] = this.carried.splice(Math.floor(Math.random() * this.carried.length), 1);
      if (carried) return { text: carried.text, room: this.world.roomNamed(carried.from) ?? ghost.room, carried };
    }
    const { missed } = ghost;
    if (missed && clock.time - missed.time < STILL_NEWS && Math.random() < FORGE_CHANCE) {
      ghost.missed = null;
      return { text: missed.note(), room: missed.room };
    }
    const old = notebook.noticed.filter((e) => clock.time - e.time > ECHO_AFTER && e.kind !== "figure" && e.kind !== "exit" && e.kind !== "call" && e.kind !== "hold");
    if (old.length < ECHO_FROM || Math.random() > ECHO_CHANCE) return null;
    return { text: old[Math.floor(Math.random() * old.length)].text, room: ghost.room };
  }

  private passingFor(piece: Piece, ghost: Ghost) {
    const { past } = this.world;
    const { name } = ghost.haunting;
    if (Math.random() < ODD_CHANCE) return vary(`log ${name}`, ODD[name]);
    if (piece === "who") return vary("log who", WHO[past.household]);
    if (piece === "what") return vary("log what", WHAT[past.happening]);
    return vary("log where", WHERE(past.place.name));
  }

  private words(piece: Piece) {
    const { household, happening, place } = this.world.past;
    if (piece === "who") return vary("words who", (happening === "left" ? I_WATCHED : I_WAS)[household]);
    if (piece === "what") return vary("words what", IT_WAS[happening]);
    return IT_STARTED[happening](place.name);
  }
}
