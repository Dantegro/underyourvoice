import type { Clock } from "./clock";
import type { Ghost } from "./ghost";
import type { ActionName } from "./ghostActions";
import type { RoomName } from "./house";
import type { Walkie } from "./walkie";

const SHOW_FOR = 3;

/** When something has finished happening: once `done`, plus `after` seconds. */
export interface Ending {
  done?: () => boolean;
  after?: number;
}

export type EntryKind = Exclude<ActionName, "appear"> | "figure" | "exit";

interface Event {
  text: string;
  kind: EntryKind;
  /** Where it really happened, which the player may not know. */
  room: RoomName;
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

  /** Writes it down once it's over, so the note never gives away what's about to happen. */
  addOnceOver(event: Event, ending: Ending) {
    this.pending.push({ event, ending });
  }

  update() {
    const now = this.clock.time;
    this.pending = this.pending.filter((p) => {
      if (p.doneAt === undefined && (p.ending.done?.() ?? true)) p.doneAt = now;
      if (p.doneAt === undefined || now < p.doneAt + (p.ending.after ?? 0)) return true;
      this.add(p.event);
      return false;
    });
  }

  /** Writes down everything still going on, for when the visit ends in the middle of it. */
  flush() {
    for (const { event } of this.pending) this.add(event);
    this.pending = [];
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
export function showReport(element: HTMLElement, notebook: Notebook, walkie: Walkie, ghost: Ghost, duration: number) {
  const add = (parent: HTMLElement, tag: string, text: string) => {
    const child = document.createElement(tag);
    child.textContent = text;
    parent.append(child);
    return child;
  };
  const page = add(element, "div", "");
  add(page, "h1", "Incident report");
  add(page, "p", `Time inside: ${formatTime(duration)}. Incidents witnessed: ${notebook.entries.length}.`);

  const list = add(page, "ul", "");
  for (const entry of notebook.entries) {
    const row = add(list, "li", "");
    add(row, "time", formatTime(entry.time));
    row.append(entry.text);
    add(row, "small", walkie.reported.has(entry) ? "radioed in" : walkie.heldBack.has(entry) ? "called all clear" : "not reported");
  }
  if (notebook.entries.length === 0) add(page, "p", "Nothing unusual to report.");

  const radioed = notebook.entries.filter((e) => walkie.reported.has(e)).length;
  let summary = `Radioed in ${radioed} of ${notebook.entries.length}.`;
  if (walkie.ordersGiven > 0) summary += ` Orders carried out: ${walkie.ordersDone} of ${walkie.ordersGiven}.`;
  add(page, "p", summary);

  add(page, "p", `Whatever is in there is ${ghost.temperament.name}. It keeps to the ${ghost.favorite.name}.`);
  // Reloading is the simplest clean slate: new ghost, house put back as it was.
  add(page, "button", "Go back in").addEventListener("click", () => location.reload());
  element.hidden = false;
}

function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
