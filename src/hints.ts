import { controls, type Control } from "./controls";
import { recall, remember } from "./storage";
import { together } from "./together";
import { isRoadside } from "./site";
import type { World } from "./world";

/** Which hints came up, or were found out, in how many visits. Before 2026-11-29 it was a list of those told once ever. */
const STORED = "hintedVisits";
const OLD = "hinted";
/** Visits each is shown in, unless they keep finding it out for themselves first. */
const VISITS = 2;
const GAP = 9;
/** Seconds it stays readable on screen however soon its key is pressed, since a key is often found by feel before it's read. */
const READABLE = 4;
/**
 * Seconds one that isn't acted on stays up before it makes way: left up, it kept the next from ever being shown, and at 25 it sat
 * over everything else on screen long after it had been read.
 */
const STAYS = 12;

interface Hint {
  control: Control;
  /** Remembered by this instead of the key, for a second hint on a key they already know. */
  id?: string;
  text: string;
  /** The same, the second time, so that it doesn't read as the first visit over again. */
  again: string;
  /** It would be of use now. */
  when(world: World): boolean;
  /** Playing together, only for the host or only for a guest: a guest's radio does less, and calling out is the host's. */
  only?: "host" | "guest";
  /** It's now or never: it takes the place of one that can wait. */
  urgent?: boolean;
}

/** Seconds after a call in their voice before the hint about it, and when the one now deniable began to be. */
const LATE = 3;
let deniable = { until: 0, from: 0 };
function isDeniable({ clock, deniableUntil }: World) {
  if (deniableUntil !== deniable.until) deniable = { until: deniableUntil, from: clock.time };
  return clock.time < deniableUntil && clock.time > deniable.from + LATE;
}

/** Each in the first two visits it would be of use in, and not in a visit where they've already found it out for themselves. */
// A key and what it's for, never what the house will do or a list of what a menu holds (2026-12-09): the second flashlight hint
// promised it comes back by itself, which took the fright out of it going, and the radio's read its own menu out.
const HINTS: Hint[] = [
  // First: it's now or never. Their voice on the radio, saying what they never said (`channel.ts`). Only where to look, as a
  // question: saying what it was explained the best moment of a first visit as it happened.
  // A few seconds late, so the first "was that me?" is theirs before anything on screen asks it.
  { control: "radio", id: "not me", text: "Your radio. Was that you?", again: "Was that you? Say so, before they go", when: (world) => isDeniable(world), urgent: true },
  // Each when it would be of use (2026-12-11), not so many seconds after going in: on timers they came in a row over the first
  // minute, whatever was happening, and told a player who'd not yet needed any of it four keys before anything had happened.
  // The light: in the dark without it, or hiding with it on.
  { control: "flashlight", text: "Flashlight, off and on", again: "Flashlight", when: ({ player }) => player.enteredAt !== null && (player.flashlightOn ? player.hiding !== null : !player.room?.lit) },
  { control: "radio", text: "Walkie-talkie. Dispatch is listening", again: "Dispatch. Tell them what you find", when: ({ player, notebook }) => player.enteredAt !== null && notebook.noticed.length > 0, only: "host" },
  { control: "radio", id: "guest radio", text: "Walkie-talkie. Report what you find: dispatch and 12 both hear it", again: isRoadside ? "Check in. Everyone on the channel hears you, and so does the place" : "Check in. Everyone on the channel hears you, and so does the house", when: ({ player, notebook }) => player.enteredAt !== null && notebook.noticed.length > 0, only: "guest" },
  // Looking at a shut drawer or cupboard.
  { control: "use", text: "Drawers and cupboards open. Some have something left in them", again: "Open things. Look for what they left behind", when: ({ player, openables }) => player.enteredAt !== null && openables.some((o) => o === player.aimed && !o.isOpen) },
  // Once something has their heart going, and they're still on their feet in the open.
  { control: "crouch", text: "Crouch. Slower, and quieter", again: "Crouch. You're harder to hear", when: ({ player, heart }) => player.enteredAt !== null && player.hiding === null && !player.isCrouched && heart.isStartled },
  { control: "file", text: "Your case file", again: "Case file. What you've found is kept in it", when: ({ finds }) => finds.found.length > 0 && !finds.isReading },
  { control: "tool", text: "Use what you're holding", again: "What you're holding can be used", when: ({ player }) => Boolean(player.holding?.useLabel()) },
  // Only once they've noticed something, and without saying what's there (2026-12-11): "something may answer" told them the
  // premise before the house had, and made calling out a request.
  { control: "speak", text: "Call out", again: "Call out. Listen to what answers", when: ({ player, clock, notebook }) => player.enteredAt !== null && clock.time - player.enteredAt > 120 && notebook.noticed.length > 0, only: "host" },
  { control: "radio", id: "let go", text: "Ask dispatch, here, for what lets it go", again: "Something of theirs, in this room. Call dispatch for the rest", when: ({ reading }) => reading.isOffered, only: "host" },
  { control: "breath", text: "Hold your breath. It listens for it", again: "Hold your breath while you hide", when: ({ player }) => player.hiding !== null && player.hiding.age > 1.5, urgent: true },
  // What there is to do about it, not what it is (2026-12-01): a frightened player kept asking dispatch for answers that never
  // came, not knowing they could ask to be talked down. And somebody who'd hidden in the coats each time was caught there.
  { control: "radio", id: "steady", text: "Shaking? Dispatch can stay on the line and talk you down", again: "Frightened? Ask dispatch to stay on the line", when: ({ heart, player, walkie }) => heart.isScared && player.enteredAt !== null && !walkie.isInHand && !player.hiding && walkie.canKeepCompany, only: "host" },
  // The one thing to do about a heart that's going, by themselves: nobody found it without being told.
  { control: "breath", id: "breathe slow", text: "Heart going? Hold this to breathe slow. It hears that too", again: "Breathe slow to bring your heart down", when: ({ heart, player }) => heart.isScared && player.hiding === null && player.enteredAt !== null },
  { control: "breath", id: "same place", text: "It learns where you hide", again: "The same place again. It remembers", when: ({ player }) => player.hiding !== null && player.hiding.spot.known >= 2 && player.hiding.age > 4 },
];

/** A player's first visits: what there is to press, when it first matters, and once more on another night. */
export class Hints {
  /** Visits each has come up in, before this one. */
  private readonly before: Record<string, number> = recall<Record<string, number>>(STORED, Object.fromEntries(recall<string[]>(OLD, []).map((id) => [id, 1])));
  /** What's come up, or been found out, in this visit. */
  private readonly told = new Set<string>();
  /**
   * On screen until its key has been pressed and done something, and only counted then. Hidden meanwhile while it wouldn't be of
   * use, and then another can take its place.
   */
  private current: Hint | null = null;
  private next = 0;
  /** Seconds the current one has been on screen. */
  private seen = 0;
  private lastTime = 0;
  /** Its key has been pressed, and it goes once it's been up long enough to read. */
  private isAnswered = false;

  constructor(
    private world: World,
    private element: HTMLElement,
  ) {
    controls.onPress.add(({ control, down }) => {
      if (!down || !world.player.isActive || world.player.isSeated || control === "choose" || !this.didSomething(control)) return;
      // The key it's showing ends it, even the one for using things. That one otherwise teaches nothing, since doors use it.
      if (this.current?.control === control) this.done();
      // Breathing slow in the open isn't holding it while hidden: that's still to be found out.
      if (control !== "use") this.know(control === "breath" && world.player.hiding === null ? "breathe slow" : control);
    });
  }

  /** A press that did nothing, out of habit, isn't finding it out. */
  private didSomething(control: string) {
    const { player } = this.world;
    if (control === "breath") return player.hiding !== null || this.world.heart.isScared;
    if (control === "tool") return Boolean(player.holding?.useLabel());
    return true;
  }

  private done() {
    if (this.current) this.know(this.current.id ?? this.current.control);
    if (this.seen < READABLE) {
      this.isAnswered = true;
      return;
    }
    this.isAnswered = false;
    this.current = null;
    this.element.classList.remove("show");
    this.next = this.world.clock.time + GAP;
  }

  private know(id: string) {
    if (this.told.has(id)) return;
    this.told.add(id);
    remember(STORED, { ...this.before, ...Object.fromEntries([...this.told].map((t) => [t, (this.before[t] ?? 0) + 1])) });
  }

  /** What's come up in this visit so far, kept with it if it's left in the middle (`kept.ts`). */
  keepTold() {
    return [...this.told];
  }

  /** Taken up again: what came up then is this visit's, already counted in `before`, not another visit's. */
  restoreTold(ids: string[]) {
    for (const id of ids) {
      if (typeof id !== "string" || this.told.has(id)) continue;
      this.told.add(id);
      this.before[id] = Math.max(0, (this.before[id] ?? 0) - 1);
    }
  }

  /** Shown in enough visits already, or found out in this one. */
  private isKnown(id: string) {
    return this.told.has(id) || (this.before[id] ?? 0) >= VISITS;
  }

  private text = "";
  private key = "";

  update() {
    const { clock, finds, walkie, lost, reading } = this.world;
    const isBusy = walkie.isSignedOff || lost.isOn || reading.isOn || reading.isDone || finds.isReading;
    const dt = clock.time - this.lastTime;
    this.lastTime = clock.time;
    if (this.current && this.element.classList.contains("show")) this.seen += dt;
    if (this.current && this.isAnswered && (this.seen >= READABLE || isBusy)) {
      this.seen = READABLE;
      return this.done();
    }
    if (this.current) {
      // Not while something else has the screen. While it wouldn't do anything, another that would may take its place.
      // Once answered it stays up while it's read, whatever it's for.
      const isUseful = !isBusy && (this.isAnswered || this.current.when(this.world));
      if (this.element.classList.contains("show") !== isUseful) this.element.classList.toggle("show", isUseful);
      // Its key may have been changed in the menu meanwhile.
      const key = controls.label(this.current.control);
      if (isUseful && key !== this.key) this.element.textContent = `[${(this.key = key)}]  ${this.text}`;
      // One that can't wait, or this one having had its time, and it goes: shown counts as shown.
      const pressing = !this.isAnswered && !this.current.urgent && HINTS.some((h) => h.urgent && !this.isKnown(h.id ?? h.control) && h.when(this.world));
      if (isUseful && (pressing || (!this.isAnswered && this.seen > STAYS))) {
        this.seen = READABLE;
        this.done();
        if (pressing) this.next = 0;
      } else if (isUseful || isBusy) return;
    }
    if (clock.time < this.next || isBusy) return;
    const role = together.role === "guest" ? "guest" : "host";
    const fits = (h: Hint) => h !== this.current && (!h.only || h.only === role) && !this.isKnown(h.id ?? h.control) && h.when(this.world);
    const hint = HINTS.find((h) => h.urgent && fits(h)) ?? HINTS.find(fits);
    if (!hint) return;
    const id = hint.id ?? hint.control;
    this.text = (this.before[id] ?? 0) > 0 ? hint.again : hint.text;
    this.current = hint;
    this.seen = 0;
    this.key = controls.label(hint.control);
    this.element.textContent = `[${this.key}]  ${this.text}`;
    this.element.classList.add("show");
  }
}
