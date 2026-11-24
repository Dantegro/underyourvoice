import type { Ghost } from "./ghost";
import { formatTime } from "./notebook";
import { Tape } from "./tape";
import { OPEN_QUESTIONS } from "./testimony";
import { vary } from "./vary";
import { CALL_SIGN, type Walkie } from "./walkie";
import type { World } from "./world";

const BEAT = 0.9;

/** The end of a visit: dispatch plays what's left of the log to the player outside, and closes it. */
export class Readback {
  private started = false;
  private tape: Tape | null = null;

  constructor(
    private world: World,
    ghost: Ghost,
    private walkie: Walkie,
    private finish: () => void,
  ) {
    ghost.settle();
    world.heart.hushed = true;
    walkie.signOff();
  }

  update() {
    this.tape?.update();
    if (this.started || this.walkie.isBusy) return;
    this.started = true;
    const { log } = this.world;
    const lines = log.takeRest();
    if (log.lines.length === 0) return this.say(`${CALL_SIGN}, I see you out. There's nothing on your log. Nothing at all. Come home.`, () => this.end());
    if (log.isClosed) return this.say(`${CALL_SIGN}, I see you out. You've taken back enough of it tonight. I'm filing the rest as it stands.`, () => this.close());
    const tape = new Tape(this.world, this.walkie, log, lines, { panel: "Dispatch is playing your log\n\nT  That's not right", done: () => this.close() });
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
    const { log, testimony, statement } = this.world;
    statement.sign(this.world);
    if (testimony.calls.length === 0) return this.say("That's all of it. Log's closed. Come home.", () => this.end());
    if (!log.isSignedForIt) {
      return this.say(vary("readback clear", ["That's all of it. And it's only you on here now. Come home.", "Log's closed. Nobody on this channel but us. Come home."]), () => this.end());
    }
    this.say(vary("readback signed", ["That's all of it, then. All yours. Closing the log.", "Good. I've got your name under all of it."]), () => this.stillInside(), 2.5);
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
    const { player, past, testimony, log, statement } = this.world;
    const page = add(element, "div", "");
    add(page, "h1", "Incident report");
    add(page, "p", `Statement of ${CALL_SIGN}. Time inside: ${formatTime(left - (player.enteredAt ?? 0))}.`);

    const list = add(page, "ul", "");
    for (const { time, text, call, struck } of log.lines) {
      const row = add(list, "li", "");
      add(row, "time", this.world.clock.timeOfNight(time));
      add(row, struck ? "s" : "span", text);
      if (struck) add(row, "em", call ? `Not you. "${call.words}"` : "This was you.");
    }
    if (log.lines.length === 0) add(page, "p", "Nothing to report.");

    if (testimony.calls.length > 0) add(page, "p", `Calls made in your voice: ${testimony.calls.length}. Caught: ${log.caught.length}.`);

    const { length: standing } = statement.standing;
    if (standing > 0) add(page, "p", `Standing under this call sign, from tonight and before: ${standing}.`);

    const { missing } = log;
    if (missing.length === 0) {
      add(page, "p", past.truth);
      add(page, "p", "Case closed.");
    } else {
      add(page, "p", `Never established: ${missing.map((p) => OPEN_QUESTIONS[p]).join(", ")}.`);
      add(page, "p", "Case left open.");
    }
    // Reloading is the simplest clean slate: new ghost, house put back as it was.
    add(page, "button", "Go back in").addEventListener("click", () => location.reload());
    element.hidden = false;
  }
}
