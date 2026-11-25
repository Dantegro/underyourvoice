import { controls } from "./controls";
import { established } from "./past";
import { PIECES, type Piece } from "./testimony";
import { vary } from "./vary";
import type { World } from "./world";

const ASKED: Record<Piece, string> = { who: "Who it was", what: "What happened", where: "Where" };
/** How often there's a line in it that they never wrote, once the house is working against them. */
const NOT_THEIRS = 0.4;
/** How small its text can get, for all of it to fit. */
const SMALLEST = 0.65;
const LINES = ["I have always lived here.", "Nobody has come for me.", "It's better with the light off.", "I let myself in.", "There are two of us writing this.", "I'm not finished with them.", "He keeps reading it."];

/** What they have so far, held up to look at. The house goes on meanwhile. */
export class CaseFile {
  private shown = "";

  constructor(
    private world: World,
    private element: HTMLElement,
    private number: string,
  ) {
    controls.onPress.add(({ control, down, index }) => {
      if (control === "choose" && down && this.isOpen && !world.walkie.isInHand) return world.snapshots.show(index);
      if (control !== "file" || !down || !world.player.isActive || world.player.isOut || world.walkie.isSignedOff) return;
      if (element.hidden) this.open();
      else this.close();
    });
  }

  get isOpen() {
    return !this.element.hidden;
  }

  close() {
    if (this.isOpen) this.world.snapshots.putAway();
    this.element.hidden = true;
    // The pictures are taken back out of it.
    this.element.replaceChildren();
  }

  private open() {
    const { calling, audio, finds, player, snapshots } = this.world;
    finds.putDown();
    calling.close();
    snapshots.putAway();
    audio.paper(player.position);
    this.element.hidden = false;
    this.render();
  }

  update() {
    if (this.element.hidden) return;
    const { calling, player, finds } = this.world;
    if (player.isOut || player.hiding || finds.isReading || calling.isOpen || this.world.walkie.isSignedOff) this.close();
  }

  private render() {
    const { calling, finds, clock, hold, keepsakes, leading, log, past, reading, recorder, snapshots, testimony, walkie } = this.world;
    log.sync();
    const add = (tag: string, text: string, className = "") => {
      const child = document.createElement(tag);
      child.textContent = text;
      if (className) child.className = className;
      this.element.append(child);
      return child;
    };
    this.element.replaceChildren();
    this.element.classList.remove("full");
    this.element.style.removeProperty("--text");
    add("h2", `Case ${this.number}`);
    add("p", leading.isLeading ? "Somebody has hold of your coat. Walk them to the front door." : reading.isDone ? "It's been read out, and it's over. Come out by the front door." : log.missing.length > 0 ? "The Lane house. Find out who's in there: nobody, somebody, or something else. Say so when you come out, and sign for nothing you didn't say." : `That's all of it. Come out, or take something of theirs to the ${past.place.name} and have dispatch read it out.`, "goal");
    if (calling.heard.length > 0) add("h3", "Who's in there");
    for (const { time, text } of calling.heard) add("p", `${clock.timeOfNight(time)}. ${text}`, "told");
    add("h3", "If it's something else");
    for (const piece of PIECES) {
      const row = add("div", "", "piece");
      const name = document.createElement("span");
      name.textContent = ASKED[piece];
      const answer = document.createElement("b");
      const isKnown = log.known.includes(piece);
      answer.textContent = isKnown ? established(past, piece) : "not established";
      answer.className = isKnown ? "known" : "";
      row.append(name, answer);
    }
    if (testimony.calls.length > 0 && log.caught.length > 0) add("p", `Calls in my voice, taken out: ${log.caught.length}.`);
    if (finds.found.length > 0) add("h3", "Read in the house");
    for (const { paper, added } of finds.found) add("p", `${paper.gist}${added ? " There's more on it now." : ""}`, "found");
    const kept = keepsakes.all.filter((k) => k.isFound);
    if (kept.length > 0) add("h3", "Left behind");
    for (const { gist } of kept) add("p", gist);
    if (recorder.wordsHeard.length > 0) add("h3", "On the recorder");
    for (const words of recorder.wordsHeard) add("p", words, "told");
    if (snapshots.prints.length > 0) {
      add("h3", `Pictures. [1${snapshots.prints.length > 1 ? ` to ${snapshots.prints.length}` : ""}] Look at one`);
      add("div", "", "pictures").append(...snapshots.prints.map((p) => p.canvas));
    }
    if (walkie.told.length > 0) add("h3", "From dispatch's file");
    for (const line of walkie.told) add("p", line, "told");
    if (hold.stage >= 2 && finds.found.length > 0 && Math.random() < NOT_THEIRS) {
      const line = vary("not theirs", LINES);
      if (line !== this.shown) {
        const rows = this.element.querySelectorAll(".found");
        const wrong = document.createElement("p");
        wrong.className = "found wrong";
        wrong.textContent = line;
        rows[Math.floor(Math.random() * rows.length)].after(wrong);
      }
      this.shown = line;
    }
    add("p", `[${controls.label("file")}] Put away`, "keys");
    // It can't be scrolled, so it goes into two columns, and then smaller.
    const { element } = this;
    element.classList.toggle("full", element.scrollHeight > element.clientHeight);
    let text = Number(getComputedStyle(element).getPropertyValue("--text"));
    while (element.scrollWidth > element.clientWidth && text > SMALLEST) element.style.setProperty("--text", String((text -= 0.05)));
  }
}
