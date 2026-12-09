import type { GameAudio } from "./audio";
import { unitOf } from "./channel";
import { controls } from "./controls";
import type { Handset } from "./handset";
import { speakingTime } from "./nerves";
import { together, type Message } from "./together";
import type { World } from "./world";

/** Seconds between check-ins, and between asking dispatch to stay on. As the host's game has them (`channel.ts`). */
const CHECKS_EVERY = 20;
const COMPANY_AGAIN = 90;
/** Seconds the set is up at their face while they say it. */
const TALKS_FOR = 2.2;
const TALK_NOISE = 0.35;
/** Seconds a line put through to them alone stays on screen once it's said. */
const LINGERS = 2.5;
/** What comes out of a set, which is silent switched off. Not what the ghost says: that comes through anyway. */
const FROM_THE_SET = new Set(["chatter", "chatterReply", "dispatchNoise", "dispatchLife", "squelch", "carrierDrop", "keyDown", "keyUp"]);

/**
 * A guest's walkie-talkie: their own short menu on the one channel (`channel.ts` is the rest, in the host's game). Check in,
 * which tells dispatch and the other officer their last note; ask dispatch to stay on when frightened; say a call in their
 * voice wasn't them. Off, nothing comes out of it where they are, so it gives nothing away, and they're on their own.
 */
export class GuestRadio {
  isOff = false;
  private open = false;
  private talkingUntil = 0;
  private readonly ready = { checkin: 0, company: 0 };
  /** Until when dispatch has asked after them, and when a call in their voice can be denied (`world.deniableUntil`). */
  private askedUntil = 0;
  private steadiedUntil = 0;
  /** The last note they've told dispatch, so the same isn't told twice. */
  private toldUpTo = 0;
  private wasHiding = false;

  constructor(
    private world: World,
    private handset: Handset,
    private menu: HTMLElement,
    private comms: HTMLElement,
  ) {
    controls.onPress.add(({ control, down, index }) => {
      const { player } = world;
      if (!down || !player.isActive || player.isOut || player.isSeated) return;
      if (control === "radio") this.toggle();
      if (control === "power") this.switchPower();
      if (control === "choose" && this.open) this.choose(index);
    });
  }

  private get now() {
    return this.world.clock.time;
  }

  private get audio(): GameAudio {
    return this.world.audio;
  }

  get isInHand() {
    return this.open || this.now < this.talkingUntil;
  }

  /** R would do something: as the host's, only in the house. */
  get canSwitchPower() {
    return this.world.isIndoors(this.world.player.position);
  }

  private toggle() {
    this.open = !this.open;
    this.menu.hidden = !this.open;
    if (this.open) {
      this.audio.replay("squelch", [0.4]);
      this.render();
    }
  }

  private switchPower() {
    if (!this.canSwitchPower) return;
    this.isOff = !this.isOff;
    this.audio.radioKnob();
    if (this.isOff) {
      this.comms.replaceChildren();
      this.steadiedUntil = 0;
    }
    if (this.open) this.render();
  }

  private choices() {
    const { heart } = this.world;
    const choices: { label: string; ask: string }[] = [];
    if (this.now < this.world.deniableUntil) choices.push({ label: "say that wasn't me", ask: "deny" });
    if (this.now < this.askedUntil) choices.push({ label: "answer dispatch", ask: "checkin" });
    else if (this.now >= this.ready.checkin) choices.push({ label: this.newNote() ? "report what happened" : "check in", ask: "checkin" });
    if ((heart.isScared || heart.nerves > 0.5) && this.now >= this.ready.company && this.now >= this.steadiedUntil) choices.push({ label: "stay on the line", ask: "company" });
    return choices;
  }

  /** The newest of their notes that they haven't told dispatch of. */
  private newNote() {
    const { entries } = this.world.notebook;
    const entry = entries.at(-1);
    return entry && entries.length > this.toldUpTo && !entry.isPlain && this.now - entry.time < 120 ? entry : null;
  }

  private render() {
    const key = controls.label("radio");
    const text = this.isOff
      ? `${unitOf(together.seat)}, off\n\n${controls.label("power")}  Switch on\n${key}  Put away`
      : (() => {
          const choices = this.choices();
          const list = choices.map((c, i) => `${i + 1}  ${c.label}`).join("\n");
          return `${unitOf(together.seat)}\n\n${choices.length ? "Call dispatch:" : "Nothing to call about just now"}\n${list}\n\n${key}  Put away`;
        })();
    if (this.menu.textContent !== text) this.menu.textContent = text;
  }

  private choose(index: number) {
    if (this.isOff) return;
    const choice = this.choices()[index];
    if (!choice) return;
    this.toggle();
    const { audio, player } = this.world;
    this.talkingUntil = this.now + TALKS_FOR;
    audio.replay("keyDown", [true]);
    this.world.clock.after(TALKS_FOR, () => audio.replay("keyUp", [true]));
    // Talking into it is heard, as the host's is.
    this.world.makeNoise(player.position, TALK_NOISE);
    const message: Message = { t: "radio", ask: choice.ask, scared: this.world.heart.isScared };
    if (choice.ask === "checkin") {
      this.ready.checkin = this.now + CHECKS_EVERY;
      this.askedUntil = 0;
      const note = this.newNote();
      if (note) message.note = note.text;
      this.toldUpTo = this.world.notebook.entries.length;
    }
    if (choice.ask === "company") this.ready.company = this.now + COMPANY_AGAIN;
    if (choice.ask === "deny") this.world.deniableUntil = 0;
    together.send(message);
  }

  /** From the host's game, for this officer alone (`mirror.ts`). */
  told(m: Message) {
    if (typeof m.steady === "number" && !this.isOff) this.steadiedUntil = this.now + m.steady;
    if (typeof m.asked === "number") this.askedUntil = this.now + m.asked;
    if (typeof m.faked === "number") this.world.deniableUntil = this.now + m.faked;
    const radio = m.radio as { line: string; by: number | null; fake: boolean } | undefined;
    if (radio && typeof radio.line === "string") this.putThrough(radio.line.slice(0, 300), radio.by, radio.fake);
  }

  /** The host's set didn't say it (off, or nobody at the desk for them): this one does. */
  private putThrough(line: string, by: number | null, fake: boolean) {
    if (this.isOff && !fake) return;
    const takes = speakingTime(line);
    const { audio } = this;
    if (by === null) audio.replay("dispatchVoice", [line, takes, 0.4]);
    else audio.replay("officerVoice", [line, takes, by, fake]);
    if (!fake) audio.replay("squelch", [1]);
    const name = document.createElement("b");
    name.textContent = `${by === null ? "Dispatch" : by === together.seat ? "You" : unitOf(by)}:`;
    this.comms.hidden = false;
    this.comms.replaceChildren(name, ` ${line}`);
    this.world.clock.after(takes + LINGERS, () => this.comms.firstChild === name && this.comms.replaceChildren());
  }

  /** Whether a sound sent from the host's game comes out of this set. */
  hears(name: string, args: unknown[]) {
    if (!this.isOff) return true;
    // Dispatch's voice is the set's; the ghost speaking as dispatch (`uneven` 0) isn't sent from anywhere.
    if (name === "dispatchVoice") return args[2] === 0;
    if (name === "officerVoice") return args[3] === true;
    return !FROM_THE_SET.has(name);
  }

  update(dt: number) {
    const { world } = this;
    const { player, heart } = world;
    if (player.isOut && this.open) this.toggle();
    // Getting into a hiding place switches it off, as the host's, and leaves it in hand to switch back on.
    const isHiding = player.hiding !== null;
    if (isHiding && !this.wasHiding && !this.isOff) {
      this.switchPower();
      this.open = true;
      this.menu.hidden = false;
      this.render();
    }
    this.wasHiding = isHiding;
    heart.steadied = !this.isOff && this.now < this.steadiedUntil;
    if (this.open) this.render();
    const flashlight = player.flashlightOn ? 0.4 * player.flicker.level : 0;
    this.handset.update(dt, {
      up: this.isInHand,
      off: this.isOff,
      sending: this.now < this.talkingUntil,
      receiving: false,
      interference: 0,
      beat: null,
      clock: world.clock.timeOfNight(),
      tremor: heart.tremor(3),
      walk: player.walk,
      light: Math.min(1, flashlight + (player.room.lit ? 0.6 * player.room.flicker.level : 0)),
    });
  }
}
