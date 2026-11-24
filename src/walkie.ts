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

const LISTEN_FOR = 4;
const LISTEN_COOLDOWN = 40;
/** Dispatch hears nothing else if the player moves for more of it than this. */
const MAX_MOVING = 0.35;

const COMPANY_FOR = 25;
const COMPANY_COOLDOWN = 90;

/** Things dispatch will look up without being told anything in return. */
const FREE_CLUES = 2;

/** Dispatch only calls when nothing has been noted for this long. */
const CALM_AFTER = 8;
const MAX_ORDERS = 2;
const ORDER_CHANCE = 0.35;
const ANSWER_WITHIN = 20;
const RECENT = 100;
const MAX_ANSWERS = 2;

interface Choice {
  label: string;
  say: string;
  /** Can't be chosen right now. */
  disabled?: boolean;
  /** Called if the message gets through. */
  send(): void;
}

interface Reply {
  line: string;
  /** Seconds the text stays up after the voice stops, on top of the usual. */
  linger?: number;
  heard?: () => void;
}

/** The officer's radio: a few calls worth making, a dispatcher who answers, and a ghost that hears and jams it. */
export class Walkie {
  private dispatch: Dispatch;
  private open = false;
  private choices: Choice[] = [];
  private busyUntil = 0;
  private nextContact: number;
  private nextHiss = 0;
  private lineId = 0;
  /** The last thing dispatch said, if it didn't come through clearly. */
  private unclear: Reply | null = null;

  private listenReady = 0;
  private listening: { until: number; moved: number } | null = null;
  private companyReady = 0;
  private companyUntil = 0;
  private nextCompany = 0;
  private cluesTold = 0;
  private cluesAllowed = FREE_CLUES;

  /** Dispatch asked what's going on, and is waiting for an answer until this time. */
  private askedUntil = 0;
  private answered = new Set<Entry>();
  private order: Order | null = null;
  private orderDone = false;
  private ordersGiven = 0;

  constructor(
    private world: World,
    private ghost: Ghost,
    private menu: HTMLElement,
    private line: HTMLElement,
  ) {
    const { clock } = world;
    this.dispatch = new Dispatch(world, ghost);
    this.nextContact = clock.time + 90 + Math.random() * 40;
    this.busyUntil = clock.time + 3.1; // until the opening call
    clock.after(3, () =>
      this.receive({
        line: `${CALL_SIGN}, neighbors say there's noise in that house and nobody's answering. Take a look around. I'm here if you need me.`,
        linger: 2,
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
    this.updateListening(dt);
    this.updateCompany();
    this.updateOrder(dt);
    if (this.now >= this.nextContact && this.isCalm) this.makeContact();
    if (this.open) {
      this.render();
      this.hiss();
    }
  }

  private get now() {
    return this.world.clock.time;
  }

  private get isBusy() {
    return this.now < this.busyUntil || this.listening !== null;
  }

  private get isAsked() {
    return this.now < this.askedUntil;
  }

  /** Nothing is happening that dispatch would talk over. */
  private get isCalm() {
    const { notebook, heart } = this.world;
    const last = notebook.entries[notebook.entries.length - 1];
    const quiet = !notebook.isWriting && this.now - (last?.time ?? -Infinity) > CALM_AFTER;
    return quiet && !this.isBusy && !this.ghost.manifested && heart.intensity < 0.4 && this.now > this.companyUntil;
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
    const order = this.order && !this.orderDone ? `Asked: ${this.order.line}\n\n` : "";
    const list = this.isBusy ? "..." : this.choices.map((c, i) => `${c.disabled ? "-" : i + 1}  ${c.label}`).join("\n");
    const signal = this.interference > CANT_SEND ? "no signal" : this.interference > CRACKLES ? "weak signal" : "good signal";
    const text = `${CALL_SIGN}, ${signal}\n\n${order}${list}\n\nT  Put away`;
    if (this.menu.textContent !== text) this.menu.textContent = text;
  }

  /** Static while holding the radio out, so a bad signal can be heard as well as read. */
  private hiss() {
    if (this.interference <= CRACKLES || this.isBusy || this.now < this.nextHiss) return;
    this.world.audio.dispatchNoise(1.2, this.interference);
    this.nextHiss = this.now + 1;
  }

  private available(): Choice[] {
    const choices: Choice[] = [];
    const { unclear } = this;
    if (unclear) choices.push({ label: "Say again", say: "Say again, dispatch?", send: () => this.receive(unclear) });
    return [...choices, ...(this.isAsked ? this.answers() : this.calls())];
  }

  private calls(): Choice[] {
    const wait = (ready: number) => (this.now < ready ? ` (${Math.ceil(ready - this.now)}s)` : "");
    const clueLeft = this.cluesTold < Math.min(this.cluesAllowed, this.dispatch.clueCount);
    return [
      {
        label: `What do you hear?${wait(this.listenReady)}`,
        say: "Dispatch, what do you hear?",
        disabled: this.now < this.listenReady,
        send: () => this.listen(),
      },
      {
        label: `What do you know about this place?${clueLeft ? "" : " (nothing new)"}`,
        say: "What do you know about this place?",
        disabled: !clueLeft,
        send: () => {
          const index = this.cluesTold;
          // Only used up once it's actually heard.
          this.receive({ line: this.dispatch.clue(index), heard: () => (this.cluesTold = index + 1) });
        },
      },
      {
        label: `Stay on the line${wait(this.companyReady)}`,
        say: "Stay on the line with me.",
        disabled: this.now < this.companyReady,
        send: () => this.keepCompany(),
      },
    ];
  }

  private answers(): Choice[] {
    const recent = this.world.notebook.entries.filter((e) => this.now - e.time < RECENT && !this.answered.has(e));
    const texts = [...new Set(recent.map((e) => e.text).reverse())].slice(0, MAX_ANSWERS);
    const choices: Choice[] = texts.map((text) => {
      // The same thing happening twice is one answer.
      const same = recent.filter((e) => e.text === text);
      return {
        label: text,
        say: `${text}.`,
        send: () => {
          for (const e of same) this.answered.add(e);
          this.receive(this.reactTo(same[same.length - 1]));
        },
      };
    });
    const nothing = { label: "Nothing to report", say: "Nothing to report.", send: () => this.receive({ line: this.dispatch.reactToNothing() }) };
    return [...choices, nothing];
  }

  /** Telling dispatch something gets them to look into it, which is worth another clue. */
  private reactTo(entry: Entry): Reply {
    const reaction = this.dispatch.reactTo(entry);
    if (this.cluesAllowed >= this.dispatch.clueCount) return { line: reaction };
    return { line: `${reaction} I'll see what else is on file.`, heard: () => this.cluesAllowed++ };
  }

  private choose(index: number) {
    const choice = this.choices[index];
    if (!choice || choice.disabled || this.isBusy) return;
    const { audio, clock, player } = this.world;
    this.toggle();

    const talking = speakingTime(choice.say);
    const wait = 0.7 + Math.random() * 0.8;
    this.busyUntil = this.now + talking + wait + 0.1;
    this.show(`You: ${choice.say}`, talking);
    this.world.makeNoise(player.position, TALK_NOISE);
    clock.after(talking, () => audio.squelch());

    const gotThrough = this.interference < CANT_SEND;
    const answering = this.isAsked;
    clock.after(talking + wait, () => {
      if (!gotThrough) return this.receive({ line: `${CALL_SIGN}, you're breaking up. Say again?` });
      if (answering && choice.label !== "Say again") this.askedUntil = 0;
      choice.send();
    });
  }

  /** Dispatch calls on its own: usually a question, now and then something to do. */
  private makeContact() {
    const order = this.ordersGiven < MAX_ORDERS && !this.order && Math.random() < ORDER_CHANCE ? this.dispatch.order() : null;
    if (order) {
      const heard = () => {
        this.order = order;
        this.orderDone = false;
        this.ordersGiven++;
      };
      this.receive({ line: `${CALL_SIGN}. ${order.line}`, heard });
      return;
    }
    const line = `${CALL_SIGN}. ${this.dispatch.question()}`;
    this.receive({ line, heard: () => (this.askedUntil = this.now + speakingTime(line) + ANSWER_WITHIN) }, "  [T to answer]");
  }

  private listen() {
    this.listenReady = this.now + LISTEN_COOLDOWN;
    const line = "Quiet a second. I'm listening.";
    this.receive({ line });
    this.world.clock.after(speakingTime(line) + 0.3, () => {
      this.listening = { until: this.now + LISTEN_FOR, moved: 0 };
      this.world.audio.dispatchNoise(LISTEN_FOR, this.interference);
    });
  }

  private updateListening(dt: number) {
    const { listening } = this;
    if (!listening) return;
    if (!this.world.heart.isStill) listening.moved += dt;
    if (this.now < listening.until) return;
    this.listening = null;
    if (listening.moved > LISTEN_FOR * MAX_MOVING) {
      this.listenReady = this.now + 5;
      this.receive({ line: "All I can hear is you. Stand still and ask me again." });
    } else {
      this.receive({ line: this.dispatch.hear() });
    }
  }

  private keepCompany() {
    const line = "I'm right here. Take your time.";
    this.receive({ line });
    this.companyUntil = this.now + COMPANY_FOR;
    this.companyReady = this.now + COMPANY_COOLDOWN;
    this.nextCompany = this.now + speakingTime(line) + 6;
  }

  /** A voice on the line steadies the player's heart, as long as it can be heard. The ghost hears it too. */
  private updateCompany() {
    const onLine = this.now < this.companyUntil;
    this.world.heart.steadied = onLine && this.interference < CANT_HEAR;
    if (this.companyUntil > 0 && !onLine && !this.isBusy) {
      this.companyUntil = 0;
      this.receive({ line: "I've got another call. Shout if you need me." });
    } else if (onLine && this.now >= this.nextCompany && !this.isBusy) {
      this.nextCompany = this.now + 7 + Math.random() * 3;
      this.receive({ line: this.dispatch.company() });
    }
  }

  private updateOrder(dt: number) {
    if (!this.order) return;
    if (!this.orderDone) this.orderDone = this.order.check(dt);
    // Mentioned in passing when there's a quiet moment; the player doesn't have to do anything.
    if (!this.orderDone || !this.isCalm) return;
    const say = `${this.order.report}, dispatch.`;
    const talking = speakingTime(say);
    this.order = null;
    this.show(`You: ${say}`, talking);
    this.busyUntil = this.now + talking + 0.9;
    this.world.clock.after(talking + 0.8, () => this.receive({ line: "Copy. Thanks." }));
  }

  /** `cue` is shown after the words but isn't spoken, and is left off if they're lost. */
  private receive(reply: Reply, cue = "") {
    const { audio, clock, player } = this.world;
    const { interference } = this;
    const duration = speakingTime(reply.line);
    this.busyUntil = this.now + duration + 0.3;
    this.nextContact = this.now + contactDelay();
    audio.squelch();
    audio.dispatchNoise(duration, interference);
    this.world.makeNoise(player.position, SPEAKER_NOISE);

    const lost = interference >= CANT_HEAR;
    this.unclear = interference > CRACKLES ? reply : null;
    this.show(`Dispatch: ${lost ? "(static)" : garble(reply.line, interference) + cue}`, duration + (cue ? ANSWER_WITHIN / 2 : 1.5) + (reply.linger ?? 0));
    if (!lost) {
      // Asking again shouldn't count twice.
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

const contactDelay = () => 110 + Math.random() * 70;

const speakingTime = (text: string) => Math.min(6, Math.max(1.2, text.length * 0.055));

/** Drops words to static. */
function garble(text: string, interference: number) {
  if (interference <= CRACKLES) return text;
  return text
    .split(" ")
    .map((word) => (Math.random() < interference * 0.5 ? "..." : word))
    .join(" ");
}
