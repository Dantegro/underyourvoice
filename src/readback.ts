import { caseNumber, isWeekly } from "./caseNumber";
import { controls } from "./controls";
import { desktop } from "./desktop";
import type { Ghost } from "./ghost";
import { speakingTime } from "./nerves";
import { sentence, slipsOf, Tape, UNEVEN } from "./tape";
import { endingOf, ENDINGS, isFirstVisit, keep, laidAs, lastWords, outcome, VERDICTS, type Ending } from "./endings";
import { isMotel, PLACE, site } from "./site";
import { CULPRITS } from "./past";
import { the, vary } from "./vary";
import { CALL_SIGN, NOT_RIGHT, type Walkie } from "./walkie";
import type { World } from "./world";

const BEAT = 0.9;
/** Seconds of nothing but static when they call and nobody's there, and of dark before it's over. */
const NO_ANSWER = 3;
const DARK = 5;
/** How many lines of it are on the page. */
const SHOWN = 6;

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
    const lines = log.takeLast();
    if (log.lines.length === 0) return this.say(`${CALL_SIGN}, I see you out. There's nothing on your log. Nothing at all.`, () => this.close());
    if (log.isClosed) return this.say(`${CALL_SIGN}, I see you out. You've taken back enough of it tonight. I'm filing the rest as it stands.`, () => this.close());
    if (lines.length === 0) return this.say(`${CALL_SIGN}, I see you out. There's nothing left on your log to play.`, () => this.close());
    const isOne = lines.length === 1;
    const tape = new Tape(this.world, this.walkie, log, lines, { hearts: "never", panel: () => `${isOne ? "One line" : "Two lines"} from your log\n\n${controls.label("radio")}  ${NOT_RIGHT}`, done: () => this.close() });
    this.tape = tape;
    this.walkie.takeKeys({ object: () => tape.object() });
    const single = isOne && (this.walkie.dispatch.isOntoIt ? `${CALL_SIGN}, I see you out. There's one I keep going back to. Tell me if it isn't you.` : `${CALL_SIGN}, I see you out. One line, and then you sign for all of it. Stop me if it's wrong.`);
    const routine = vary("readback routine", [
      `${CALL_SIGN}, I see you out. Two lines, and then you sign for all of it. Stop me if either's wrong.`,
      `${CALL_SIGN}, before you sign. I'm playing you two. Tell me if they're yours.`,
    ]);
    const ontoIt = vary("readback", [
      `${CALL_SIGN}, I see you out. These are the two I keep going back to. Tell me if either of them isn't you.`,
      `${CALL_SIGN}, before I close this. Two of these I don't care for. Last chance.`,
    ]);
    tape.begin(single || (this.walkie.dispatch.isOntoIt ? ontoIt : routine));
  }

  /** Dispatch speaks, and after a moment something follows. */
  private say(line: string, then: () => void, wait = BEAT) {
    this.walkie.say({ line, ended: () => this.world.clock.after(wait, then) });
  }

  /** It's what they were sent in for, so it comes first. Nobody asks, with the child in the car. */
  private close() {
    const { child, log } = this.world;
    const { dispatch } = this.walkie;
    // Nobody to ask after on the first visit, and a guess they had no grounds for would be held against them.
    if (child?.isOut || (isFirstVisit && !child)) return this.sign();
    const asked = dispatch.asksWho();
    this.say(asked, () =>
      this.walkie.ask(`Dispatch asked:\n"${asked}"`, [...VERDICTS.map((v) => v.text), "I can't say"], (i) => {
        const chosen = VERDICTS[i];
        log.verdict = chosen?.verdict ?? null;
        const words = chosen ? vary(`verdict ${chosen.verdict}`, chosen.said) : vary("cant say who", ["I can't say.", "I don't know. I couldn't swear to it."]);
        this.walkie.officerSays(words, () => this.say(dispatch.hasFiled(log.verdict), () => this.sign()));
      }),
    );
  }

  private sign() {
    const { leading, log, testimony, statement } = this.world;
    statement.sign(this.world);
    if (leading.hasFollowed) return this.whoIsThat();
    if (testimony.calls.length === 0) return this.say("That's all of it. Log's closed. Come home.", () => this.end());
    if (!log.isSignedForIt) {
      return this.say(vary("readback clear", ["That's all of it. And it's only you on here now. Come home.", "Log's closed. Nobody on this channel but us. Come home."]), () => this.end());
    }
    // With the child in the car, nothing's still in there wearing them: they'd see.
    this.say(vary("readback signed", ["That's all of it, then. All yours. Closing the log.", "Good. I've got your name under all of it."]), () => (this.world.reading.isDone || this.world.child?.isOut ? this.end() : this.stillInside()), 2.5);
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
    this.say(farewell, () => this.walkie.say({ line: thanks, speaker: "Your voice", voice: () => audio.lineVoice(speakingTime(thanks), thanks), ended: () => clock.after(BEAT, call) }));
  }

  /** They've come to the car, and somebody has hold of them. */
  private whoIsThat() {
    const { audio, clock, heart, player } = this.world;
    this.say(vary("followed", ["All right. Come on, get in. ...Who's the little one?", "Get in, 12, it's cold. ...You never said you had somebody with you."]), () => {
      player.flicker.start(0.5, 6);
      const at = player.position.subtract(player.forward.scale(0.4));
      clock.after(1.6, () => {
        this.world.leading.show();
        audio.smallVoice(at, 1.8, "Can we go home now?", false);
        heart.frighten(0.7);
      });
      clock.after(3.4, () => this.say(vary("followed again", ["I've got one heart on here. 12. I've got one.", "12. Don't turn round. I've only got the one heart."]), () => this.end()));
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

  /** What was said for them, caught or not, and what stood out most of their own. */
  private worthReading() {
    const { lines } = this.world.log;
    const calls = lines.filter((l) => l.call);
    const own = lines.filter((l) => !l.call).sort((a, b) => Number(b.struck) - Number(a.struck) || Math.min(b.weight, 3) - Math.min(a.weight, 3));
    return [...calls, ...own.slice(0, Math.max(2, SHOWN - calls.length))].sort((a, b) => a.time - b.time);
  }

  /** What's on the page, as it was on the tape. */
  private tapeFile() {
    const { clock, audio } = this.world;
    const [calm, scared] = UNEVEN;
    const lines = this.worthReading().map((line) => ({
      stamp: `${clock.timeOfNight(line.time)}, from ${the(line.from)}.`,
      words: sentence(line.text),
      uneven: line.pulse ? calm + (scared - calm) * line.pulse.strength : 0,
      ...(!line.pulse && { slips: slipsOf(line, this.world) }),
    }));
    return audio.tapeFile(`Case ${caseNumber}. Statement of ${CALL_SIGN}.`, lines);
  }

  private end() {
    this.world.clock.after(1.5, this.finish);
  }

  /**
   * Put on the record how the visit came out, once. Done as they walk out, not with the page: the drive home (`Ride.leave`) is
   * a minute or more, and a visit quit in it was neither kept nor on the record.
   */
  file(left: number) {
    if (this.filed) return this.filed;
    const { player, past, testimony, log, finds } = this.world;
    const ending: Ending = endingOf(this.world, this.taken);
    keep({ number: caseNumber, ending, minutes: Math.max(1, Math.round(this.world.clock.minutesIn(left - (player.enteredAt ?? left)))), calls: testimony.calls.length, caught: log.caught.length, found: finds.found.length, of: finds.all.length, site, ...(this.world.reading.isDone && { laid: laidAs(this.world), surname: past.surnames[past.household] }) });
    this.filed = ending;
    return ending;
  }
  private filed: Ending | null = null;

  /** End-of-visit page: what was signed for, what was taken back, and what came of it. */
  showReport(element: HTMLElement, left: number) {
    const add = (parent: HTMLElement, tag: string, text: string) => {
      const child = document.createElement(tag);
      child.textContent = text;
      parent.append(child);
      return child;
    };
    const { player, past } = this.world;
    const ending = this.file(left);
    element.dataset.ending = ending;
    // Let go, the morning has said all there is.
    if (!this.world.reading.isDone) this.world.audio.closing(this.taken);
    const page = add(element, "div", "");
    add(page, "div", ENDINGS[ending].stamp).className = "stamp";
    add(page, "h1", `Statement of ${CALL_SIGN}`);
    const time = this.taken ? `signed off at ${this.world.clock.timeOfNight(left)}. You are still inside` : `in at ${this.world.clock.timeOfNight(player.enteredAt ?? left)}, out at ${this.world.clock.timeOfNight(left)}`;
    add(page, "p", `Case ${caseNumber}${isWeekly ? ", this week's call" : ""}, ${time}.`).className = "case";

    const list = add(page, "ul", "");
    for (const { time, text, call, struck } of this.worthReading()) {
      const row = add(list, "li", "");
      add(row, "time", this.world.clock.timeOfNight(time));
      add(row, struck ? "s" : "span", text);
      // What was taken out stays taken out, with no word on whether it should have been. Only once it's worn them home is it said.
      if (call && this.taken) add(row, "em", "Not you.");
    }
    // What they said they saw is on file, not held up against what was there: they keep the doubt.
    const seen = this.walkie.dispatch.toldSeen;
    if (seen.length > 0) add(page, "p", `You described somebody to dispatch ${seen.length === 1 ? "once" : `${seen.length} times`}.`);

    const came = this.taken ? null : outcome(this.world, left);
    if (came) add(page, "p", came);
    const missed = this.taken ? null : this.world.motelCase?.missed();
    if (missed) add(page, "p", missed);
    const checked = this.taken ? null : this.world.welfare?.report();
    if (checked) add(page, "p", checked);
    // The whole of it only for laying it to rest.
    if (this.world.reading.isDone) add(page, "p", past.happening === "left" ? past.truth : `${past.truth} What was done in ${past.year} was ${CULPRITS[past.by]}'s doing.`);
    for (const text of lastWords(ending, this.world)) add(page, "p", text).className = "last";
    // One after another.
    [...page.children].forEach((child, i) => (child as HTMLElement).style.setProperty("--n", String(i)));
    // Reloading is the simplest clean slate: new ghost, house put back as it was. Another call, not this one again: that's
    // the next button, and "Go back in" is what the title says for a visit left in the middle.
    const buttons = add(page, "nav", "");
    add(buttons, "button", this.taken ? "Send in another" : "Take another call").addEventListener("click", () => location.assign(location.pathname));
    add(buttons, "button", `The same ${PLACE} again`).addEventListener("click", () => location.assign(`${location.pathname}?case=${caseNumber}`));
    // To give somebody the same house, ghost and past: a link on the web, the number in the app, which takes one in Past calls.
    const share = add(buttons, "button", "Copy the case");
    share.addEventListener("click", () => {
      const text = desktop ? `Under Your Voice, case ${caseNumber}` : `${location.origin}${location.pathname}?case=${caseNumber}`;
      navigator.clipboard.writeText(text).then(
        () => (share.textContent = "Copied"),
        () => (share.textContent = `Case ${caseNumber}`),
      );
    });
    // The tape as dispatch has it, to keep: whose voice is whose on it is left to them, as on the page.
    const keepTape = add(buttons, "button", "Keep the tape") as HTMLButtonElement;
    keepTape.addEventListener("click", () => {
      if (keepTape.disabled) return;
      keepTape.disabled = true;
      keepTape.textContent = "Copying the tape…";
      this.tapeFile().then(
        (blob) => {
          const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `case-${caseNumber}.wav` });
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 60000);
          keepTape.textContent = "Kept";
        },
        () => {
          keepTape.disabled = false;
          keepTape.textContent = "Keep the tape";
        },
      );
    });
    if (desktop) add(buttons, "button", "Quit").addEventListener("click", () => desktop!.quit());
    element.hidden = false;
    buttons.querySelector("button")!.focus({ preventScroll: true });
  }
}
