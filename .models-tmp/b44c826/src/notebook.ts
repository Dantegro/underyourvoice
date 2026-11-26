import type { Clock } from "./clock";
import type { Ghost } from "./ghost";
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

export type EntryKind = Exclude<ActionName, "appear" | "watch" | "peek" | "cross"> | "figure" | "glimpse" | "exit";

interface Event {
  text: string;
  kind: EntryKind;
  /** Where it really happened, which the player may not know. */
  room: RoomName;
  /** How much it stood out. 1 is ordinary, and infinity is never skipped. */
  weight: number;
}

export interface Entry extends Event {
  time: number;
}

/** What the officer has personally seen and heard. New entries show briefly on screen. */
export class Notebook {
  readonly entries: Entry[] = [];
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
    const entry = { ...event, time: this.clock.time };
    this.entries.push(entry);
    this.element.textContent = entry.text;
    this.element.classList.add("show");
    this.clock.after(SHOW_FOR, () => {
      if (this.entries.at(-1) === entry) this.element.classList.remove("show");
    });
  }
}

/** End-of-visit screen: what the player witnessed, then what was really in there. */
export function showReport(element: HTMLElement, notebook: Notebook, ghost: Ghost, from: number, to: number) {
  const add = (parent: HTMLElement, tag: string, text: string) => {
    const child = document.createElement(tag);
    child.textContent = text;
    parent.append(child);
    return child;
  };
  const page = add(element, "div", "");
  add(page, "h1", "Incident report");
  add(page, "p", `Time inside: ${formatTime(to - from)}. Incidents witnessed: ${notebook.entries.length}.`);

  const list = add(page, "ul", "");
  for (const entry of notebook.entries) {
    const row = add(list, "li", "");
    add(row, "time", formatTime(entry.time - from));
    row.append(entry.text);
  }
  if (notebook.entries.length === 0) add(page, "p", "Nothing unusual to report.");

  add(page, "p", `Whatever is in there is ${ghost.temperament.name}. It keeps to the ${ghost.favorite.name}.`);
  add(page, "p", ghost.world.past.truth);
  // Reloading is the simplest clean slate: new ghost, house put back as it was.
  add(page, "button", "Go back in").addEventListener("click", () => location.reload());
  element.hidden = false;
}

function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
