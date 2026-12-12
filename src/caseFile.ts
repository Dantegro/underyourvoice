import { controls } from "./controls";
import { isFirstVisit } from "./endings";
import { STATE_SAID } from "./motelCase";
import { established } from "./past";
import { recall, remember } from "./storage";
import { PIECES, type Piece } from "./testimony";
import { WONDER } from "./vigil";
import { isMotel, PLACE, PLACE_NAME } from "./site";
import { together } from "./together";
import { the, The, vary } from "./vary";
import type { World } from "./world";

const ASKED: Record<Piece, string> = { who: "Who it was", what: "What happened", where: "Where" };
/** How often there's a line in it that they never wrote, once the house is working against them. */
const NOT_THEIRS = 0.4;
/** How small its text can get, for all of it to fit. */
const SMALLEST = 0.65;
/** How many of each list it keeps open, newest last, when even that doesn't fit: the rest folded under a line. */
const FOLDS = [Infinity, 3, 1];
const LINES = ["I have always lived here.", "Nobody has come for me.", "It's better with the light off.", "I let myself in.", "There are two of us writing this.", "I'm not finished with them.", "They keep reading it."];

/** What they have so far, held up to look at. The house goes on meanwhile. */
export class CaseFile {
  private shown = "";
  /** The line they never wrote, this time it's open, or none. */
  private wrong = "";
  /** The wonder line came up in this visit, so it stays while the file's opened again. */
  private wondered = false;

  constructor(
    private world: World,
    private element: HTMLElement,
    private number: string,
  ) {
    controls.onPress.add(({ control, down }) => {
      if (control !== "file" || !down || !world.player.isActive || world.player.isOut || world.walkie.isSignedOff) return;
      if (element.hidden) this.open();
      else this.close();
    });
  }

  close() {
    this.element.hidden = true;
  }

  private open() {
    const { calling, audio, finds, player } = this.world;
    finds.putDown();
    calling.close();
    audio.paper(player.position);
    this.element.hidden = false;
    this.show();
  }

  /**
   * All of it if it fits: in two columns, then smaller. If it still doesn't, each list keeps its newest and folds the rest, so
   * nothing is cut off at the bottom of the page, as what was last on it, putting it away, used to be.
   */
  private show() {
    // Rolled once each time it's opened, not again for each fitting, and never the same line twice running.
    const line = this.world.hold.stage >= 2 && Math.random() < NOT_THEIRS ? vary("not theirs", LINES) : "";
    this.wrong = line !== this.shown ? line : "";
    this.shown = line;
    for (const most of FOLDS) {
      this.render(most);
      const { element } = this;
      if (element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth) return;
    }
  }

  update() {
    if (this.element.hidden) return;
    const { calling, player, finds } = this.world;
    if (player.isOut || player.hiding || finds.isReading || calling.isOpen || this.world.walkie.isSignedOff) this.close();
  }

  /**
   * What there is to do now, as an officer would jot it: the one next thing, and nothing they haven't seen for themselves
   * (2026-12-09, notes/play.md). Never a rule of the game, never what the radio's menu already offers, and nothing about the
   * log until it has gone wrong in front of them.
   */
  private goal() {
    const { child, leading, log, reading, testimony, walkie } = this.world;
    if (leading.isLeading) return "Somebody has hold of your coat. Walk them to the front door.";
    // The first visit is one loop with an end to it: its calls caught, and out. Nobody alive is in there to bring out.
    if (isFirstVisit && !child && !reading.isDone) {
      if (testimony.isOver && !log.isSignedForIt) return "Your log's clean. Come out by the front door.";
      if (log.caught.length > 0) return "Something in here calls in as you. Stop each call as it's made, then come out.";
      if (testimony.calls.length > 0) return "Your radio keyed by itself. Go over your log with dispatch.";
    }
    if (reading.isDone) return child && !child.isOut ? "It's over. If there's somebody alive in here, bring them out." : "It's over. Come out by the front door.";
    if (walkie.hasToldEnd) return "Find out who they were, and what was done to them. Then something of theirs, to the room it happened in, and ask dispatch there.";
    if (log.caught.length > 0) return "Is anybody alive in here? And who is it that has your voice?";
    if (isFirstVisit && !child) return isMotel ? "The Lane Motel, a premises check. Report what's in each room." : `${PLACE_NAME}, a welfare check. Find out what's in there.`;
    return isMotel ? "The Lane Motel, a premises check. Report what's in each room. Is anybody alive in there?" : `${PLACE_NAME}, a welfare check. Is anybody alive in there?`;
  }

  private render(most: number) {
    const { calling, finds, clock, keepsakes, log, past, reading, recorder, walkie } = this.world;
    log.sync();
    const add = (tag: string, text: string, className = "") => {
      const child = document.createElement(tag);
      child.textContent = text;
      if (className) child.className = className;
      this.element.append(child);
      return child;
    };
    /** The newest `most` of them, under a line saying how many earlier ones are folded away. */
    const list = <T>(items: readonly T[], row: (item: T) => void) => {
      const folded = items.length - most;
      if (folded > 0) add("p", folded === 1 ? "One earlier, folded under." : `${folded} earlier, folded under.`, "folded");
      for (const item of items.slice(Math.max(0, folded))) row(item);
    };
    this.element.replaceChildren();
    this.element.classList.remove("full");
    this.element.style.removeProperty("--text");
    add("h2", `Case ${this.number}`);
    // Up by the heading, where it can't be the first thing cut off.
    add("p", `[${controls.label("file")}] Put away`, "keys");
    // The one number in it: it's what the night is run against, and the radio has the clock.
    // The shift is the host's (`shift.ts`, run only in `simulate`): a guest's own copy of it never moves, so it isn't shown there.
    if (together.role !== "guest" && this.world.player.enteredAt !== null && !this.world.reading.isDone) add("p", `On until ${this.world.shift.ends}, by the radio's clock.`, "told");
    add("p", this.goal(), "goal");
    for (const line of this.world.welfare?.onFile() ?? []) add("p", line, "told");
    // In their own hand, once ever, after it went somewhere by itself and they didn't see where. No answer to it.
    const wonder = recall<string[]>(WONDER, [])[0];
    if (wonder === "due" || this.wondered) {
      add("p", "Where does it go when it thinks nobody's here?", "found");
      this.wondered = true;
      remember(WONDER, ["shown"]);
    }
    if (calling.heard.length > 0) add("h3", "Voices");
    list(calling.heard, ({ time, text }) => add("p", `${clock.timeOfNight(time)}. ${text}`, "told"));
    // Only what they've found out, in their hand: no list of what's still missing, no count of what was caught. It's a file, not a checklist.
    // Found out from what they read lying about as much as from calls caught (`Reading.foundOut`): what a paper told them was
    // missing here though it counted toward the end.
    const known = PIECES.filter((piece) => log.known.includes(piece) || (reading.foundOut as readonly string[]).includes(piece));
    if (known.length > 0) add("h3", "Findings");
    for (const piece of known) {
      const row = add("div", "", "piece");
      const name = document.createElement("span");
      name.textContent = ASKED[piece];
      const answer = document.createElement("b");
      answer.textContent = established(past, piece);
      answer.className = "known";
      row.append(name, answer);
    }
    // The motel's sheet as dispatch keeps it: whatever was called clear on their call sign, and what's left.
    const { motelCase } = this.world;
    if (motelCase && motelCase.sheet.length > 0) {
      add("h3", "On the sheet");
      list(motelCase.sheet, ({ room, time, as }) => add("p", `${clock.timeOfNight(time)}. ${The(room.name)}, ${STATE_SAID[as]}.`, "told"));
      const { left } = motelCase;
      add("p", left.length > 0 ? `Still on the sheet: ${left.map((r, i) => (i === 0 ? The : the)(r.name)).join(", ")}.` : "Nothing left on the sheet.");
    }
    // Both answers, as they were heard: which was dispatch is for them to say.
    const heard = this.world.names?.runs.flatMap((r) => [r.misread, r.answer].filter((a): a is string => !!a)) ?? [];
    if (heard.length > 0) add("h3", "Names run");
    list(heard, (answer) => add("p", answer, "told"));
    if (finds.found.length > 0) add("h3", `Read in the ${PLACE}`);
    list(finds.found, ({ paper, added }) => add("p", `${paper.gist}${added ? " There's more on it now." : ""}`, "found"));
    const kept = keepsakes.all.filter((k) => k.isFound);
    if (kept.length > 0) add("h3", "Left behind");
    list(kept, ({ gist }) => add("p", gist));
    if (recorder.wordsHeard.length > 0) add("h3", "On the recorder");
    list(recorder.wordsHeard, (words) => add("p", words, "told"));
    if (walkie.told.length > 0) add("h3", "From dispatch's file");
    list(walkie.told, (line) => add("p", line, "told"));
    // Between any two lines of theirs, not only after a paper: it waited on something having been read, and most never saw it.
    const rows = this.element.querySelectorAll(".found, .told");
    if (this.wrong && rows.length > 1) {
      const wrong = document.createElement("p");
      wrong.className = "found wrong";
      wrong.textContent = this.wrong;
      rows[1 + Math.floor(Math.random() * (rows.length - 1))].after(wrong);
    }
    // It can't be scrolled, so it goes into two columns, and then smaller.
    const { element } = this;
    element.classList.toggle("full", element.scrollHeight > element.clientHeight);
    let text = Number(getComputedStyle(element).getPropertyValue("--text"));
    while (element.scrollWidth > element.clientWidth && text > SMALLEST) element.style.setProperty("--text", String((text -= 0.05)));
  }
}
