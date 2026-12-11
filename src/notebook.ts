import type { Clock } from "./clock";
import type { ActionName } from "./ghostActions";
import type { RoomName } from "./house";
import { Delivery } from "./nerves";
import { isMotel, isStation } from "./site";
import { vary } from "./vary";

const SHOW_FOR = 3;
/**
 * Seconds after a note before another can be written. Notes that came sooner used to replace each other unread.
 * Something that stood out more only waits for the last note to be gone.
 */
const TOO_SOON = 5;
/**
 * Seconds a note waits for its turn before it's given up. It used to be dropped at once, and what the ghost does in a run
 * is 2 to 5 s apart: the second and third things of a run, plainly heard, were hardly ever written.
 */
const WAITS = 9;

/** When something has finished happening: once `done`, plus `after` seconds. */
export interface Ending {
  done?: () => boolean;
  after?: number;
}

export type EntryKind = Exclude<ActionName, "appear" | "watch" | "peek" | "cross" | "pane" | "lurk" | "guise" | "loom" | "afar" | "gap" | "end" | "behind" | "pass" | "corner" | "flit" | "beamshadow" | "dash" | "lintel" | "hang" | "uniform" | "outside" | "beyond" | "rim"> | "figure" | "glimpse" | "exit" | "hold" | "attic" | "answer" | "eased" | "voice" | "hand" | "settle" | "residual" | "stuck" | "sigh" | "listened" | "key" | "searched" | "dial";

/** A note of how a room is, not of anything that happened: nothing that counts what's been noticed counts it. */
export const isActivity = (e: { kind: EntryKind }) => e.kind !== "searched";

/**
 * Kept on file but not written out on screen: what the house does to them rather than what they notice of it. Sightings used to
 * be here, as nobody needs telling that they saw it, and a sure sighting then looked on screen just as one they'd half seen,
 * which is the doubt that's meant to be kept for the half seen (2026-12-10). Written after it's over, shakily, it's what they
 * swear to.
 */
const PLAIN = new Set<EntryKind>(["search", "lure", "exit", "hold", "shut in"]);

/**
 * The officer gets tired of writing the same thing the long way (2026-12-01): only once it's happened this many times, only while
 * they're this calm, now and then, and well apart. Flat, never a joke on purpose, so it's theirs and not the game's.
 */
const TIRED_AFTER = 4;
const TIRED_CALMER = 0.5;
const TIRED_CHANCE = 0.3;
const TIRED_APART = 120;
const TIRED: Partial<Record<EntryKind, string[]>> = {
  door: ["A door. Again", "Another door. Fine", "Door"],
  lights: ["The lights. Sure", "Lights again. Noted"],
  footsteps: ["Footsteps. Still not mine", "Somebody's still walking about. Noted"],
  knock: ["More knocking. I'm not answering it", "Knocking. Nobody's home"],
  window: ["The window. I'm not shutting it again", "Window. Again"],
  curtain: ["The curtain did a thing", "Curtains. Again"],
  flashlight: ["Flashlight. Of course", "Light's gone. Again. It'll be back"],
  radio: ["The radio's on again. Nobody's listening to it but me"],
  throw: ["Something else got thrown. Not at me, this time", "More things on the floor"],
  sway: ["The lamp's swinging. It does that now"],
  ring: isMotel ? ["The keys. I'm not checking in"] : isStation ? ["The keys. I'm not coming"] : ["The bell. I'm not coming"],
  phone: ["The telephone. I'm not getting it"],
  scratch: ["More scratching. It's got a lot to say"],
  rock: ["The chair's at it again"],
  brush: ["The coats are at it again", "Curtain moved. Draft. Sure"],
  creep: ["That door's moved again. I've stopped checking"],
};

export interface Event {
  text: string;
  kind: EntryKind;
  /** Where it really happened, which the player may not know. */
  room: RoomName;
  /** How much it stood out. 1 is ordinary, and infinity is never skipped. */
  weight: number;
  /** A figure on its way somewhere, rather than standing. */
  moving?: boolean;
  /** They'd need no telling: it's put down, and nothing's shown. */
  isPlain?: boolean;
  /** Seen by their nerves, with nothing there. Nothing says so but the report, and that only counts them. */
  nerves?: boolean;
}

/** How the officer was at the time, which is also on the tape. */
export interface Stamp {
  from: RoomName;
  pulse: { bpm: number; strength: number };
}

export interface Entry extends Event, Stamp {
  time: number;
}

/** What the officer has personally seen and heard. Those they might have missed, or not been sure of, show briefly on screen. */
export class Notebook {
  readonly entries: Entry[] = [];
  stamp!: () => Stamp;
  /** 0..1, how frightened they are. */
  nerves!: () => number;
  /** The last note as it's put into words. What's on file is the plain words: the log mustn't tell whose they are. */
  private writing: { delivery: Delivery; began: number; shown: HTMLElement; rest: HTMLElement } | null = null;
  private wroteFor = 0;
  private tiredAt = -Infinity;
  private shownEntry: Entry | null = null;
  private pending: { event: Event; ending: Ending; doneAt?: number }[] = [];

  constructor(
    private clock: Clock,
    private element: HTMLElement,
  ) {}

  /** It isn't the first time something like this was noticed. */
  hasSeen(kind: EntryKind) {
    return this.entries.some((e) => e.kind === kind);
  }

  /** What's been noticed of anything going on: every note but how a room is. */
  get noticed() {
    return this.entries.filter(isActivity);
  }

  /** Something noticed is still going on. */
  get isWriting() {
    return this.pending.length > 0;
  }

  /** Writes it down once it's over, so the note never gives away what's about to happen. */
  addOnceOver(event: Event, ending: Ending) {
    this.pending.push({ event, ending });
  }

  update() {
    const now = this.clock.time;
    this.updateWriting();
    // Every frame, so no new list while there's nothing waiting.
    if (this.pending.length === 0) return;
    this.pending = this.pending.filter((p) => {
      if (p.doneAt === undefined && (p.ending.done?.() ?? true)) p.doneAt = now;
      if (p.doneAt === undefined || now < p.doneAt + (p.ending.after ?? 0)) return true;
      // Too much at once: it's written when the last has been read, if that's soon enough to still be about this.
      if (this.isCrowded(p.event)) return now < p.doneAt + (p.ending.after ?? 0) + WAITS;
      this.add(p.event);
      return false;
    });
  }

  /** Writes down everything still going on, for when the visit ends in the middle of it. */
  flush() {
    // Out before dispatch had signed them off, they never were. Anything else that was too much at once stays out, as it would have.
    for (const { event, ending } of this.pending) if (event.kind === "sign off" ? (ending.done?.() ?? true) : !this.isCrowded(event)) this.add(event);
    this.pending = [];
  }

  /** Too much is going on to take this in as well. */
  private isCrowded({ weight }: Event) {
    // The last that was shown: `wroteFor` is how long that one took.
    const last = this.shownEntry;
    if (!last || weight === Infinity) return false;
    return this.clock.time - last.time - this.wroteFor < (weight > last.weight ? SHOW_FOR : TOO_SOON);
  }

  private add(event: Event) {
    const entry = { ...event, text: this.tired(event) ?? event.text, ...this.stamp(), time: this.clock.time };
    this.entries.push(entry);
    if (event.isPlain || PLAIN.has(event.kind)) return;
    const time = document.createElement("time");
    time.textContent = this.clock.timeOfNight();
    const delivery = Delivery.noted(entry.text, this.nerves());
    const shown = document.createElement("span");
    const rest = document.createElement("span");
    // Takes up its space, so the line doesn't shift as it grows.
    rest.style.visibility = "hidden";
    this.element.replaceChildren(time, shown, rest);
    this.shownEntry = entry;
    this.writing = { delivery, began: this.clock.time, shown, rest };
    this.wroteFor = delivery.seconds;
    this.updateWriting();
    this.element.classList.add("show");
    this.clock.after(SHOW_FOR + delivery.seconds, () => {
      // Plain entries aren't shown, so they don't count as a newer one.
      if (this.shownEntry === entry) this.element.classList.remove("show");
    });
  }

  /** Written the short way, if they're tired of it. */
  private tired({ kind, isPlain }: Event) {
    const options = TIRED[kind];
    const now = this.clock.time;
    if (!options || isPlain || PLAIN.has(kind) || now - this.tiredAt < TIRED_APART || this.nerves() > TIRED_CALMER || Math.random() > TIRED_CHANCE) return null;
    if (this.entries.filter((e) => e.kind === kind).length < TIRED_AFTER) return null;
    this.tiredAt = now;
    return vary(`tired ${kind}`, options);
  }

  private updateWriting() {
    if (!this.writing) return;
    const { delivery, began, shown, rest } = this.writing;
    const said = delivery.said(this.clock.time - began);
    if (shown.textContent !== said) {
      shown.textContent = said;
      rest.textContent = delivery.text.slice(said.length);
    }
    if (said === delivery.text) this.writing = null;
  }
}
