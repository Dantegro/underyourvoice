import type { Clock } from "./clock";
import type { ActionName } from "./ghostActions";
import type { RoomName } from "./house";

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

export type EntryKind = Exclude<ActionName, "appear" | "watch" | "peek" | "cross"> | "figure" | "glimpse" | "exit" | "hold";

interface Event {
  text: string;
  kind: EntryKind;
  /** Where it really happened, which the player may not know. */
  room: RoomName;
  /** How much it stood out. 1 is ordinary, and infinity is never skipped. */
  weight: number;
  /** A figure on its way somewhere, rather than standing. */
  moving?: boolean;
}

/** How the officer was at the time, which is also on the tape. */
export interface Stamp {
  from: RoomName;
  pulse: { bpm: number; strength: number };
}

export interface Entry extends Event, Stamp {
  time: number;
}

/** What the officer has personally seen and heard. New entries show briefly on screen. */
export class Notebook {
  readonly entries: Entry[] = [];
  stamp!: () => Stamp;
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
    this.pending = this.pending.filter((p) => {
      if (p.doneAt === undefined && (p.ending.done?.() ?? true)) p.doneAt = now;
      if (p.doneAt === undefined || now < p.doneAt + (p.ending.after ?? 0)) return true;
      if (!this.isCrowded(p.event)) this.add(p.event);
      return false;
    });
  }

  /** Writes down everything still going on, for when the visit ends in the middle of it. */
  flush() {
    for (const { event } of this.pending) this.add(event);
    this.pending = [];
  }

  /** Too much is going on to take this in as well. */
  private isCrowded({ weight }: Event) {
    const last = this.entries.at(-1);
    if (!last || weight === Infinity) return false;
    return this.clock.time - last.time < (weight > last.weight ? SHOW_FOR : TOO_SOON);
  }

  private add(event: Event) {
    const entry = { ...event, ...this.stamp(), time: this.clock.time };
    this.entries.push(entry);
    const time = document.createElement("time");
    time.textContent = this.clock.timeOfNight();
    this.element.replaceChildren(time, entry.text);
    this.element.classList.add("show");
    this.clock.after(SHOW_FOR, () => {
      if (this.entries.at(-1) === entry) this.element.classList.remove("show");
    });
  }
}

export function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
