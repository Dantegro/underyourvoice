import { controls } from "./controls";
import { isFirstVisit } from "./endings";
import { STATE_SAID } from "./motelCase";
import { established } from "./past";
import { recall, remember } from "./storage";
import { PIECES, type Piece } from "./testimony";
import { WONDER } from "./vigil";
import { isMotel } from "./site";
import { together } from "./together";
import { the, The, vary } from "./vary";
import type { World } from "./world";

const ASKED: Record<Piece, string> = { who: "Who it was", what: "What happened", where: "Where" };
/** How often there's a line in it that they never wrote, once the house is working against them. */
const NOT_THEIRS = 0.4;
/** How small its text can get, for all of it to fit. */
const SMALLEST = 0.65;
const LINES = ["I have always lived here.", "Nobody has come for me.", "It's better with the light off.", "I let myself in.", "There are two of us writing this.", "I'm not finished with them.", "They keep reading it."];

/** What they have so far, held up to look at. The house goes on meanwhile. */
export class CaseFile {
  private shown = "";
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
    this.render();
  }

  update() {
    if (this.element.hidden) return;
    const { calling, player, finds } = this.world;
    if (player.isOut || player.hiding || finds.isReading || calling.isOpen || this.world.walkie.isSignedOff) this.close();
  }

  /** What there is to do now, as they know it. */
  private goal() {
    const { child, leading, log, reading, testimony, walkie } = this.world;
    if (leading.isLeading) return "Somebody has hold of your coat. Walk them to the front door.";
    // The first visit is one loop with an end to it: its calls caught, and out. Nobody alive is in there to bring out.
    if (isFirstVisit && !child && !reading.isDone) {
      if (testimony.isOver && !log.isSignedForIt) return "Every call it made in your name is off your log. That's all of it. Come out by the front door.";
      if (log.caught.length > 0) return "Something in here keys your radio and speaks as you. It isn't done. Catch every call it makes in your name, then come out.";
      if (testimony.calls.length > 0) return "Something keyed your radio, and it went down as you. Find the line you never said, and have dispatch take it off your log.";
    }
    if (reading.isDone) return child && !child.isOut ? "It's over. If there's somebody alive in here, bring them out." : "It's been read out, and it's over. Come out by the front door.";
    if (walkie.hasToldEnd) return "Find out who they were and what was done to them. Take something of theirs to the room it happened in, and ask dispatch there. Can't let go: have it read out. Doesn't know it's dead: tell it. Waiting on its thing: put it back. Did it, and won't own it: have it charged.";
    if (log.caught.length > 0) return "Something in here speaks in your voice. Find out whose it is, and bring out anybody who's alive.";
    if (isFirstVisit && !child) return isMotel ? "The Lane Motel, a premises check. A driver reports noise, and nobody answering. Go through it room by room, and report what's in each." : "The Lane house, a welfare check. Neighbors report noise, and nobody answering. Find out what's in there.";
    return isMotel ? "The Lane Motel, a premises check. Go through it room by room and report what's in each: shut up, broken into, somebody sleeping there, or kept for a guest. Is anybody alive in there? Bring them out. Whatever's said on your call sign goes on the log, and you sign for it." : "The Lane house, a welfare check. Is anybody alive in there? Bring them out. Whatever's said on your call sign goes on the log, and you sign for it.";
  }

  private render() {
    const { calling, finds, clock, hold, keepsakes, log, past, recorder, walkie } = this.world;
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
    for (const { time, text } of calling.heard) add("p", `${clock.timeOfNight(time)}. ${text}`, "told");
    // Only what they've found out, in their hand: no list of what's still missing, no count of what was caught. It's a file, not a checklist.
    const known = PIECES.filter((piece) => log.known.includes(piece));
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
      for (const { room, time, as } of motelCase.sheet) add("p", `${clock.timeOfNight(time)}. ${The(room.name)}, ${STATE_SAID[as]}.`, "told");
      const { left } = motelCase;
      add("p", left.length > 0 ? `Still on the sheet: ${left.map((r, i) => (i === 0 ? The : the)(r.name)).join(", ")}.` : "Nothing left on the sheet.");
    }
    // Both answers, as they were heard: which was dispatch is for them to say.
    const heard = motelCase?.runs.flatMap((r) => [r.misread, r.answer].filter((a): a is string => !!a)) ?? [];
    if (heard.length > 0) add("h3", "Names run");
    for (const answer of heard) add("p", answer, "told");
    if (finds.found.length > 0) add("h3", isMotel ? "Read in the motel" : "Read in the house");
    for (const { paper, added } of finds.found) add("p", `${paper.gist}${added ? " There's more on it now." : ""}`, "found");
    const kept = keepsakes.all.filter((k) => k.isFound);
    if (kept.length > 0) add("h3", "Left behind");
    for (const { gist } of kept) add("p", gist);
    if (recorder.wordsHeard.length > 0) add("h3", "On the recorder");
    for (const words of recorder.wordsHeard) add("p", words, "told");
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
