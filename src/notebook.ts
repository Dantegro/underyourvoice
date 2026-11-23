import type { Clock } from "./clock";
import type { Ghost } from "./ghost";

const SHOW_FOR = 3;

/** When something has finished happening: once `done`, plus `after` seconds. */
export interface Ending {
  done?: () => boolean;
  after?: number;
}

/** What the officer has personally seen and heard. New entries show briefly on screen. */
export class Notebook {
  readonly entries: { time: number; text: string }[] = [];
  private pending: { text: string; ending: Ending; doneAt?: number }[] = [];

  constructor(
    private clock: Clock,
    private element: HTMLElement,
  ) {}

  /** Writes it down once it's over, so the note never gives away what's about to happen. */
  addOnceOver(text: string, ending: Ending) {
    this.pending.push({ text, ending });
  }

  update() {
    const now = this.clock.time;
    this.pending = this.pending.filter((p) => {
      if (p.doneAt === undefined && (p.ending.done?.() ?? true)) p.doneAt = now;
      if (p.doneAt === undefined || now < p.doneAt + (p.ending.after ?? 0)) return true;
      this.add(p.text);
      return false;
    });
  }

  /** Writes down everything still going on, for when the visit ends in the middle of it. */
  flush() {
    for (const { text } of this.pending) this.add(text);
    this.pending = [];
  }

  private add(text: string) {
    const entry = { time: this.clock.time, text };
    this.entries.push(entry);
    this.element.textContent = text;
    this.element.classList.add("show");
    this.clock.after(SHOW_FOR, () => {
      if (this.entries.at(-1) === entry) this.element.classList.remove("show");
    });
  }
}

/** End-of-visit screen: what the player witnessed, then what was really in there. */
export function showReport(element: HTMLElement, notebook: Notebook, ghost: Ghost, duration: number) {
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
  for (const { time, text } of notebook.entries) {
    const row = add(list, "li", "");
    add(row, "time", formatTime(time));
    row.append(text);
  }
  if (notebook.entries.length === 0) add(page, "p", "Nothing unusual to report.");

  add(page, "p", `Whatever is in there is ${ghost.temperament.name}. It keeps to the ${ghost.favorite.name}.`);
  // Reloading is the simplest clean slate: new ghost, house put back as it was.
  add(page, "button", "Go back in").addEventListener("click", () => location.reload());
  element.hidden = false;
}

function formatTime(seconds: number) {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
