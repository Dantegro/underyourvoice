import { caseNumber } from "./caseNumber";
import { controls } from "./controls";
import type { Ghost } from "./ghost";
import { formatTime } from "./notebook";
import { Tape } from "./tape";
import { endingOf, ENDINGS, keep, lastWords, type Ending } from "./endings";
import { guesses } from "./past";
import { OPEN_QUESTIONS, type Piece } from "./testimony";
import { vary } from "./vary";
import { CALL_SIGN, type Walkie } from "./walkie";
import type { World } from "./world";

const BEAT = 0.9;
/** Seconds of nothing but static when they call and nobody's there, and of dark before it's over. */
const NO_ANSWER = 3;
const DARK = 5;

/** The end of a visit: dispatch plays what's left of the log to the player outside, and closes it. */
export class Readback {
  private started = false;
  private tape: Tape | null = null;

  constructor(
    private world: World,
    ghost: Ghost,
    private walkie: Walkie,
    private finish: () => void,
    /** It's the ghost that dispatch sees out, and the player is still in there. */
    private taken = false,
  ) {
    ghost.settle();
    // Their own heart is all that's left to them.
    world.heart.hushed = !taken;
    walkie.signOff();
  }

  update() {
    this.tape?.update();
    if (this.started || this.walkie.isBusy) return;
    this.started = true;
    if (this.taken) return this.seeItOut();
    const { log } = this.world;
    const lines = log.takeRest();
    if (log.lines.length === 0) return this.say(`${CALL_SIGN}, I see you out. There's nothing on your log. Nothing at all. Come home.`, () => this.end());
    if (log.isClosed) return this.say(`${CALL_SIGN}, I see you out. You've taken back enough of it tonight. I'm filing the rest as it stands.`, () => this.close());
    if (lines.length === 0) return this.say(`${CALL_SIGN}, I see you out. There's nothing left on your log to play.`, () => this.close());
    const tape = new Tape(this.world, this.walkie, log, lines, { panel: `Dispatch is playing your log\n\n${controls.label("radio")}  That's not right`, done: () => this.close() });
    this.tape = tape;
    this.walkie.takeKeys({ object: () => tape.object() });
    const again = log.lines.some((l) => l.heard);
    const routine = again
      ? vary("readback again routine", [
          `${CALL_SIGN}, I see you out. Here's what's still to go in the statement. Last chance to put it right.`,
          `${CALL_SIGN}, before I close this, the rest of your log. Tell me if I've got everything right.`,
        ])
      : vary("readback routine", [
          `${CALL_SIGN}, I see you out. I'll read your log back for the statement. Tell me if I've got everything right.`,
          `${CALL_SIGN}, before you sign, here's what I have from you. Stop me if any of it's wrong.`,
        ]);
    const ontoIt = again
      ? vary("readback again", [
          `${CALL_SIGN}, I see you out. Here's what's still on your log. Last chance to tell me any of it isn't you.`,
          `${CALL_SIGN}, before I close this, listen to what's left. Anything that isn't you, say so now.`,
        ])
      : vary("readback", [
          `${CALL_SIGN}, I see you out. I'll play back your log. Stop me if anything on it isn't you.`,
          `${CALL_SIGN}, before I close this, I've got the tape of your log. Listen, and tell me if any of it isn't you.`,
        ]);
    tape.begin(this.walkie.dispatch.isOntoIt ? ontoIt : routine);
  }

  /** Dispatch speaks, and after a moment something follows. */
  private say(line: string, then: () => void, wait = BEAT) {
    this.walkie.say({ line, ended: () => this.world.clock.after(wait, then) });
  }

  private close() {
    // Whatever isn't established, they're asked for.
    const { log, past, rooms } = this.world;
    const options = guesses(past, rooms);
    const ask = ([piece, ...rest]: Piece[]): void => {
      if (!piece) return this.sign();
      const asked = this.walkie.dispatch.asks(piece);
      const choices = [...options[piece], { text: "I can't say", isRight: false }];
      this.say(asked, () =>
        this.walkie.ask(`Dispatch asked:\n"${asked}"`, choices.map((c) => c.text), (i) => {
          const isBlank = i === choices.length - 1;
          const { text, isRight } = choices[i];
          if (isRight) log.witnessed.add(piece);
          else if (!isBlank) log.wrong.set(piece, text);
          this.walkie.officerSays(isBlank ? vary("cant say", ["I can't say.", "I don't know. Leave it."]) : `${text[0].toUpperCase()}${text.slice(1)}.`, () =>
            this.say(this.walkie.dispatch.putDown(isBlank), () => ask(rest)),
          );
        }),
      );
    };
    ask(log.isClosed ? [] : [...log.missing]);
  }

  private sign() {
    const { log, testimony, statement } = this.world;
    statement.sign(this.world);
    if (testimony.calls.length === 0) return this.say("That's all of it. Log's closed. Come home.", () => this.end());
    if (!log.isSignedForIt) {
      return this.say(vary("readback clear", ["That's all of it. And it's only you on here now. Come home.", "Log's closed. Nobody on this channel but us. Come home."]), () => this.end());
    }
    this.say(vary("readback signed", ["That's all of it, then. All yours. Closing the log.", "Good. I've got your name under all of it."]), () => (this.world.reading.isDone ? this.end() : this.stillInside()), 2.5);
  }

  /** Dispatch says good night to it, and the player hears that over their radio. */
  private seeItOut() {
    const { audio, clock, player, rooms, log, statement } = this.world;
    log.sync();
    statement.signAsThem(this.world);
    const call = () => {
      this.world.car.driveOff();
      this.walkie.officerSays(vary("left behind", ["Dispatch. That's not me. I'm still in here.", "Dispatch? I'm still inside. Dispatch?", "Don't close it. Please. I'm still in here."]), () => {
        audio.dispatchNoise(NO_ANSWER, 0.9);
        clock.after(NO_ANSWER, dark);
      });
    };
    const dark = () => {
      for (const room of rooms.filter((r) => r.lit)) {
        room.setLit(false);
        audio.click(room.light.position);
      }
      player.flicker.start(0.6, DARK + 5);
      clock.after(DARK, () => this.end());
    };
    const farewell = vary("seen out", ["I see you out, 12. You look tired. Log's closed. Good night.", "There you are. I was starting to worry. That's the log closed. Go home, 12.", "I see you. Long night. I'm closing this one. Come home."]);
    const thanks = vary("seen out thanks", ["Nothing in there, dispatch. Good night.", "I'm glad to be out. Good night, dispatch.", "It's a nice night. I'd forgotten."]);
    this.say(farewell, () => {
      audio.lineVoice(1.6);
      this.walkie.say({ line: thanks, speaker: "Your voice", ended: () => clock.after(BEAT, call) });
    });
  }

  /** Some of it was left standing in the player's name, and whoever said it isn't done. */
  private stillInside() {
    const { audio, clock, frontDoor } = this.world;
    this.walkie.keyItself();
    this.world.hold.goesOn = true;
    clock.after(2.4, () => {
      const line = this.walkie.dispatch.hasToldAll
        ? vary("still inside again", ["Copy, 12. ...No. Not again. Tell me that's you.", "12? You're outside. I can see you're outside. ...I answered it. I answered it again.", "Copy. ...It never stopped last time, either."])
        : vary("still inside", ["Copy, 12. ...You're where?", "12, I thought you were outside.", "Copy that. ...Back inside? What for?", "Go ahead, 12. ...No, you said you were out."]);
      this.say(line, () => {
        audio.knock(frontDoor.center);
        clock.after(0.6, () => audio.knock(frontDoor.center));
        clock.after(3, () => this.end());
      });
    });
  }

  private end() {
    this.world.clock.after(1.5, this.finish);
  }

  /** End-of-visit page: what was signed for, what was taken back, and what was said in between. */
  showReport(element: HTMLElement, left: number) {
    const add = (parent: HTMLElement, tag: string, text: string) => {
      const child = document.createElement(tag);
      child.textContent = text;
      parent.append(child);
      return child;
    };
    const { player, past, testimony, log, statement, finds } = this.world;
    const ending: Ending = endingOf(this.world, this.taken);
    keep({ number: caseNumber, ending, minutes: Math.max(1, Math.round((left - (player.enteredAt ?? left)) / 60)), calls: testimony.calls.length, caught: log.caught.length, found: finds.found.length, of: finds.all.length });
    element.dataset.ending = ending;
    const page = add(element, "div", "");
    add(page, "div", ENDINGS[ending].stamp).className = "stamp";
    add(page, "h1", `Incident report, case ${caseNumber}`);
    const inside = this.taken ? `Signed off at ${this.world.clock.timeOfNight(left)}. You are still inside.` : `Time inside: ${formatTime(left - (player.enteredAt ?? 0))}.`;
    add(page, "p", `Statement of ${CALL_SIGN}. ${inside}`);

    const list = add(page, "ul", "");
    for (const { time, text, call, struck } of log.lines) {
      const row = add(list, "li", "");
      add(row, "time", this.world.clock.timeOfNight(time));
      add(row, struck ? "s" : "span", text);
      if (struck) add(row, "em", call ? `Not you. "${call.words}"` : "This was you.");
      else if (call && this.taken) add(row, "em", "Not you.");
    }
    if (log.lines.length === 0) add(page, "p", "Nothing to report.");

    if (testimony.calls.length > 0) add(page, "p", `Calls made in your voice: ${testimony.calls.length}. Caught: ${log.caught.length}.`);

    if (finds.found.length > 0) add(page, "p", `Read in the house: ${finds.found.length} of ${finds.all.length}.`);
    for (const text of log.wrong.values()) add(page, "p", `You put your name to this, and it wasn't so: ${text}.`);

    const { length: standing } = statement.standing;
    if (standing > 0) add(page, "p", `Standing under this call sign, from tonight and before: ${standing}.`);

    const { missing } = log;
    if (missing.length === 0) {
      add(page, "p", past.truth);
    } else {
      add(page, "p", `Never established: ${missing.map((p) => OPEN_QUESTIONS[p]).join(", ")}.`);
    }
    for (const text of lastWords(ending, this.world)) add(page, "p", text).className = "last";
    // One after another.
    [...page.children].forEach((child, i) => (child as HTMLElement).style.setProperty("--n", String(i)));
    // Reloading is the simplest clean slate: new ghost, house put back as it was.
    const buttons = add(page, "nav", "");
    add(buttons, "button", this.taken ? "Send in another" : "Go back in").addEventListener("click", () => location.assign(location.pathname));
    add(buttons, "button", "The same house again").addEventListener("click", () => location.assign(`${location.pathname}?case=${caseNumber}`));
    element.hidden = false;
    buttons.querySelector("button")!.focus({ preventScroll: true });
  }
}
