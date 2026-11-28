import type { Clock } from "./clock";
import type { ActionName } from "./ghostActions";
import type { RoomName } from "./house";
import { Delivery } from "./nerves";

const SHOW_FOR = 3;
/**
 * Seconds after a note before another can be written. Notes that came sooner used to replace each other unread.
 * Something that stood out more only waits for the last note to be gone.
 */
const TOO_SOON = 5;

/** When something has finished happening: once `done`, plus `after` seconds. */
export interface Ending {
  done?: () => boolean;
  after?: number;
}

export type EntryKind = Exclude<ActionName, "appear" | "watch" | "peek" | "cross" | "pane" | "lurk" | "guise" | "loom" | "afar" | "gap" | "end" | "behind" | "pass" | "corner" | "dash" | "lintel"> | "figure" | "glimpse" | "exit" | "hold" | "attic" | "answer" | "eased" | "voice" | "hand" | "settle" | "residual";

/** Nobody needs telling that they saw it. */
const PLAIN = new Set<EntryKind>(["figure", "glimpse", "shadow", "search", "lure", "exit", "hold", "shut in"]);

interface Event {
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
      if (!this.isCrowded(p.event)) this.add(p.event);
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
    const entry = { ...event, ...this.stamp(), time: this.clock.time };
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

export function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
