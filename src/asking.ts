import type { Vector3 } from "./babylon";
import { controls } from "./controls";
import type { Ghost } from "./ghost";
import { nearestWall, type ActionName } from "./ghostActions";
import type { Room } from "./house";
import { VICTIMS, type Household } from "./past";
import { shuffled, vary } from "./vary";
import type { World } from "./world";

/** How loud it is, out loud. */
const SPOKEN = 0.42;
/** Seconds from asking to an answer, between the knocks of one, and before they can ask again. */
const ANSWERS_IN = [1.9, 4.2];
const KNOCK_GAP = 0.62;
const AGAIN = 10;
/** How far off it hears them, if it isn't in their room or the next. */
const HEARS = 7;
/** How often it answers, and how often that's so. */
const ANSWERS: Record<Ghost["temperament"]["name"], number> = { shy: 0.66, playful: 0.9, hostile: 0.72 };
const TRUE: Record<Ghost["temperament"]["name"], number> = { shy: 0.78, playful: 0.58, hostile: 0.66 };
/** How much oftener that is for being given what it wants, or with its own thing there, and at least and at most. */
const FOR_WANT = 0.24;
const FOR_OWN = 0.14;
const TRUE_BETWEEN = [0.4, 0.95];
/** What each question wears its patience down by, how fast that comes back, per second, and what it does when there's none left. */
const TRIES_IT = 0.3;
const FORGIVES = 1 / 75;
const OUTBURSTS: ActionName[] = ["throw", "door", "lights", "whisper", "flashlight", "window"];
/** How much each stirs it up. */
const STIRS = 0.035;

/** Something to say to it, out loud. */
interface Question {
  key: string;
  label: string;
  /** Several ways to say it. */
  words: string[];
  /** As in "I asked ...". */
  asked: string;
  isSo(): boolean;
  /** It may change from one moment to the next, so an answer to it isn't kept to. */
  isPassing?: boolean;
}

/** Talking to it. It knocks once for yes and twice for no, from where it really is, if it feels like it. It isn't bound to be honest. */
export class Asking {
  isOpen = false;
  private questions: Question[] = [];
  private ready = 0;
  private patience = 1;
  /** It's about to answer. */
  private isWaiting = false;
  private readonly held = new Map<string, boolean>();
  private readonly households: Household[];
  /** What they've asked, in the words they used, for it to ask them back. */
  readonly said: string[] = [];
  /** For their case file. */
  readonly answers = new Map<string, { asked: string; answer: string }>();

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    const { past } = world;
    this.households = shuffled([past.household, past.other.household, past.third.household]);
    controls.onPress.add(({ control, down, index }) => {
      if (!down || !world.player.isActive || world.player.isOut) return;
      if (control === "speak") this.toggle();
      else if (control === "choose" && this.isOpen) this.choose(index);
    });
  }

  private get canAsk() {
    const { player, reading, walkie } = this.world;
    return this.world.isIndoors(player.position) && !walkie.isSignedOff && !walkie.isInHand && !reading.isOn && !player.isOut;
  }

  private toggle() {
    if (this.isOpen) return this.close();
    if (!this.canAsk) return;
    this.isOpen = true;
    this.element.hidden = false;
    this.render();
  }

  close() {
    this.isOpen = false;
    this.element.hidden = true;
  }

  private list(): Question[] {
    const { past, player } = this.world;
    const { room } = player;
    const who = this.households.map((household): Question => {
      const victim = VICTIMS[household];
      return {
        key: `who ${household}`,
        label: `Is it about ${victim}?`,
        words: [`Is this about ${victim}?`, `Is it ${victim}? Is that who it is?`, `${victim[0].toUpperCase()}${victim.slice(1)}. Is it about ${victim}?`],
        asked: `if it was about ${victim}`,
        isSo: () => household === past.household,
      };
    });
    return [
      {
        key: "here",
        label: "Are you in here with me?",
        words: ["Are you in here with me?", "Is there somebody in this room?", "Are you in here? Now?"],
        asked: `if it was in the ${room.name} with me`,
        isSo: () => this.ghost.room === room,
        isPassing: true,
      },
      {
        key: `where ${room.name}`,
        label: "Did it happen in here?",
        words: [`Did it happen in here? In the ${room.name}?`, "Was it this room?", "Is this where it was?"],
        asked: `if it happened in the ${room.name}`,
        isSo: () => room === past.place,
      },
      ...who,
    ];
  }

  private render() {
    this.questions = this.list();
    const { clock } = this.world;
    const wait = this.isWaiting ? "\n\nListening" : clock.time < this.ready ? `\n\n(${Math.ceil(this.ready - clock.time)}s)` : "";
    const lines = this.questions.map((q, i) => `${wait ? "-" : i + 1}  ${q.label}`).join("\n");
    const text = `Say out loud\n\n${lines}${wait}\n\nOne knock, yes. Two, no.\n${controls.label("speak")}  Say nothing`;
    if (this.element.textContent !== text) this.element.textContent = text;
  }

  private choose(index: number) {
    const question = this.questions[index];
    const { clock, player, walkie } = this.world;
    if (!question || this.isWaiting || clock.time < this.ready || !this.canAsk) return;
    this.close();
    const words = vary(`ask ${question.key.split(" ")[0]}`, question.words);
    if (!this.said.includes(words)) this.said.push(words);
    const talking = walkie.sayAloud(words);
    this.world.makeNoise(player.position, SPOKEN);
    this.isWaiting = true;
    this.ready = clock.time + talking + AGAIN;
    const { room } = player;
    const wait = talking + ANSWERS_IN[0] + Math.random() * (ANSWERS_IN[1] - ANSWERS_IN[0]);
    clock.after(wait, () => {
      this.isWaiting = false;
      this.answer(question, room);
    });
  }

  /** Near enough to hear, and not in the middle of something. */
  private get isListening() {
    const { ghost } = this;
    const { house, player } = this.world;
    if (ghost.isAtRest || ghost.isShowing || ghost.lure || ghost.quiet) return false;
    const isBeside = house.links.some((l) => l.rooms.includes(ghost.room) && l.rooms.includes(player.room));
    return ghost.playerInRoom || isBeside || ghost.playerDistance < HEARS;
  }

  private answer(question: Question, askedIn: Room) {
    const { ghost } = this;
    const { player, reading, walkie } = this.world;
    if (!this.isListening || player.isOut || walkie.isSignedOff || reading.isOn || !this.world.isIndoors(player.position)) return;
    ghost.agitation = Math.min(1, ghost.agitation + STIRS);
    this.patience -= TRIES_IT;
    if (this.patience < 0) {
      // That's enough out of them.
      if (shuffled(OUTBURSTS).some((action) => ghost.tryTo(action))) this.patience = 0.35;
      return;
    }
    const { name } = ghost.temperament;
    if (Math.random() > ANSWERS[name]) return;
    this.knock(question, this.isYes(question), askedIn);
  }

  /** What it'll say, which it keeps to unless it has come around. */
  private isYes(question: Question) {
    const { ghost } = this;
    const { keepsakes, player } = this.world;
    const isSo = question.isSo();
    const chance = TRUE[ghost.temperament.name] - FOR_WANT * ghost.longing + (keepsakes.own.isAt(player.room) ? FOR_OWN : 0);
    const isHonest = Math.random() < Math.min(TRUE_BETWEEN[1], Math.max(TRUE_BETWEEN[0], chance));
    if (question.isPassing) return isHonest ? isSo : !isSo;
    const before = this.held.get(question.key);
    const isWon = ghost.longing < -0.4 && isHonest;
    if (before !== undefined && !isWon) return before;
    const said = isHonest ? isSo : !isSo;
    this.held.set(question.key, said);
    return said;
  }

  private knock(question: Question, isYes: boolean, askedIn: Room) {
    const { ghost } = this;
    const { audio, clock, heart, hold, notebook } = this.world;
    const at: Vector3 = nearestWall(ghost.room, ghost.head);
    const count = isYes ? 1 : 2;
    for (let i = 0; i < count; i++) clock.after(i * KNOCK_GAP, () => audio.knock(at));
    if (!this.world.canHear(at, 1.1, false)) return;
    heart.startle(0.2, at, 0.15, false);
    hold.add("noticed");
    const times = isYes ? "once" : "twice";
    const text = vary(`note answer ${times}`, [`I asked ${question.asked}. It knocked ${times}`, `Asked ${question.asked}. ${isYes ? "One knock" : "Two knocks"}`]);
    notebook.addOnceOver({ text, kind: "answer", room: askedIn.name, weight: 1.8 }, { after: (count - 1) * KNOCK_GAP + 0.8 });
    this.answers.set(question.key, { asked: question.asked, answer: isYes ? "One knock" : "Two knocks" });
  }

  update(dt: number) {
    this.patience = Math.min(1, this.patience + FORGIVES * dt);
    if (!this.isOpen) return;
    if (!this.canAsk || this.world.player.hiding?.isIn === false) return this.close();
    this.render();
  }
}
