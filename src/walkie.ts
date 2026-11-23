import { KeyboardEventTypes } from "@babylonjs/core";
import { Dispatch, type Order } from "./dispatch";
import type { Ghost } from "./ghost";
import type { Entry } from "./notebook";
import type { World } from "./world";

const CALL_SIGN = "Unit 12";

/** Interference 0..1. Above these, the player can't get through, or can't make out the reply. */
const CANT_SEND = 0.55;
const CANT_HEAR = 0.75;
const CRACKLES = 0.2;

const TALK_NOISE = 0.35;
const SPEAKER_NOISE = 0.2;
const MAX_REPORTS = 2;

interface Choice {
  label: string;
  say: string;
  /** Called if the message gets through. Returns the reply, and anything that follows from the player hearing it. */
  send(): Reply;
}

interface Reply {
  line: string;
  heard?: () => void;
}

/** The officer's radio: a menu of things to say, a dispatcher who answers, and a ghost that hears and jams it. */
export class Walkie {
  readonly reported = new Set<Entry>();
  /** Incidents kept back while calling all clear. */
  readonly heldBack = new Set<Entry>();
  ordersGiven = 0;
  ordersDone = 0;

  private dispatch: Dispatch;
  private order: Order | null = null;
  private orderDone = false;
  private open = false;
  private choices: Choice[] = [];
  private busyUntil = 0;
  private nextCheckIn: number;
  private lineId = 0;
  /** The last thing dispatch said, if it didn't come through clearly. */
  private unclear: Reply | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
    private menu: HTMLElement,
    private line: HTMLElement,
  ) {
    this.dispatch = new Dispatch(world);
    this.nextCheckIn = world.clock.time + checkInDelay();
    this.busyUntil = world.clock.time + 3.1; // until the opening call
    world.clock.after(3, () =>
      this.receive({
        line: `${CALL_SIGN}, neighbors say there's noise in that house and nobody's answering. Take a look around, and call in anything odd.`,
      }),
    );

    world.scene.onKeyboardObservable.add(({ type, event }) => {
      if (type !== KeyboardEventTypes.KEYDOWN || event.repeat || !world.player.isActive) return;
      if (event.code === "KeyT") this.toggle();
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (digit && this.open) this.choose(Number(digit[1]) - 1);
    });
  }

  /** How badly the ghost is jamming the signal: it has to be close, and it's worse when agitated. */
  get interference() {
    if (this.ghost.manifested) return 1;
    const near = Math.min(1, Math.max(0, (4 - this.ghost.playerDistance) / 3));
    return near * (0.5 + 0.5 * this.ghost.agitation);
  }

  update(dt: number) {
    this.dispatch.update(dt);
    if (this.order && !this.orderDone && this.order.check(dt)) {
      this.orderDone = true;
      this.ordersDone++;
    }
    if (this.world.clock.time >= this.nextCheckIn && !this.isBusy) {
      this.receive({ line: `${CALL_SIGN}, what's your status?` });
    }
    if (this.open) this.render();
  }

  private get isBusy() {
    return this.world.clock.time < this.busyUntil;
  }

  private toggle() {
    this.open = !this.open;
    this.menu.hidden = !this.open;
    if (this.open) {
      this.world.audio.squelch();
      this.render();
    }
  }

  private render() {
    this.choices = this.isBusy ? [] : this.available();
    const order = this.order ? `Orders: ${this.order.line}${this.orderDone ? " (done)" : ""}\n\n` : "";
    const list = this.isBusy ? "..." : this.choices.map((c, i) => `${i + 1}  ${c.label}`).join("\n");
    const signal = this.interference > CANT_SEND ? "no signal" : this.interference > CRACKLES ? "weak signal" : "good signal";
    const text = `${CALL_SIGN}, ${signal}\n\n${order}${list}\n\nT  Put away`;
    if (this.menu.textContent !== text) this.menu.textContent = text;
  }

  private available() {
    const choices: Choice[] = [];
    const { unclear, order } = this;
    if (unclear) choices.push({ label: "Say again", say: "Say again, dispatch?", send: () => unclear });

    if (order && this.orderDone) {
      choices.push({
        label: order.report,
        say: `${order.report}, dispatch.`,
        send: () => {
          this.order = null;
          return this.withOrder(this.dispatch.replyToDone(), 0.35);
        },
      });
    }

    const unreported = this.world.notebook.entries.filter((e) => !this.reported.has(e));
    const texts = [...new Set(unreported.map((e) => e.text).reverse())].slice(0, MAX_REPORTS);
    for (const text of texts) {
      // The same thing happening twice is one report.
      const same = unreported.filter((e) => e.text === text);
      choices.push({
        label: text,
        say: `Dispatch, ${text[0].toLowerCase()}${text.slice(1)}.`,
        send: () => {
          for (const e of same) this.reported.add(e);
          const entry = same[same.length - 1];
          return this.withOrder(this.dispatch.replyTo(entry), 0.6, entry);
        },
      });
    }

    choices.push({
      label: "All clear so far",
      say: "All clear so far, dispatch.",
      send: () => {
        for (const e of unreported) this.heldBack.add(e);
        return this.withOrder(this.dispatch.replyToAllClear(), 0.5);
      },
    });
    choices.push({
      label: "Ask for advice",
      say: "Any advice, dispatch?",
      send: () => this.withOrder(this.dispatch.advice(this.order), 0.6),
    });
    return choices;
  }

  /** A reply that may come with something to do, if there isn't something already. */
  private withOrder(line: string, chance: number, about?: Entry): Reply {
    const order = !this.order && Math.random() < chance ? this.dispatch.order(about) : null;
    if (!order) return { line };
    return {
      line: `${line} ${order.line}`,
      heard: () => {
        this.order = order;
        this.orderDone = false;
        this.ordersGiven++;
      },
    };
  }

  private choose(index: number) {
    const choice = this.choices[index];
    if (!choice || this.isBusy) return;
    const { audio, clock, player } = this.world;
    this.toggle();

    const talking = speakingTime(choice.say);
    const wait = 0.7 + Math.random() * 0.8;
    this.busyUntil = clock.time + talking + wait + 0.1;
    this.nextCheckIn = clock.time + checkInDelay();
    this.show(`You: ${choice.say}`, talking);
    this.world.makeNoise(player.position, TALK_NOISE);
    clock.after(talking, () => audio.squelch());

    const gotThrough = this.interference < CANT_SEND;
    clock.after(talking + wait, () =>
      this.receive(gotThrough ? choice.send() : { line: `${CALL_SIGN}, you're breaking up. Say again?` }),
    );
  }

  private receive(reply: Reply) {
    const { audio, clock, player } = this.world;
    const { interference } = this;
    const duration = speakingTime(reply.line);
    this.busyUntil = clock.time + duration + 0.3;
    this.nextCheckIn = clock.time + checkInDelay();
    audio.squelch();
    audio.dispatchNoise(duration, interference);
    this.world.makeNoise(player.position, SPEAKER_NOISE);

    const lost = interference >= CANT_HEAR;
    this.unclear = interference > CRACKLES ? reply : null;
    this.show(`Dispatch: ${lost ? "(static)" : garble(reply.line, interference)}`, duration + 1.5);
    if (!lost) {
      // Asking again shouldn't give the same order twice.
      reply.heard?.();
      reply.heard = undefined;
    }
    clock.after(duration, () => audio.squelch());
  }

  private show(text: string, seconds: number) {
    const id = ++this.lineId;
    this.line.textContent = text;
    this.line.classList.add("show");
    this.world.clock.after(seconds, () => id === this.lineId && this.line.classList.remove("show"));
  }
}

const checkInDelay = () => 100 + Math.random() * 60;

const speakingTime = (text: string) => Math.min(6, Math.max(1.2, text.length * 0.055));

/** Drops words to static. */
function garble(text: string, interference: number) {
  if (interference <= CRACKLES) return text;
  return text
    .split(" ")
    .map((word) => (Math.random() < interference * 0.5 ? "..." : word))
    .join(" ");
}
