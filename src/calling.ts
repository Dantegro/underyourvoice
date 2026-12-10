import { together } from "./together";
import { Vector3 } from "./babylon";
import { answers } from "./child";
import { controls } from "./controls";
import type { Ghost } from "./ghost";
import { nearestWall, type ActionName } from "./ghostActions";
import { shuffled, vary, the } from "./vary";
import type { World } from "./world";

/** How loud it is, out loud, and how well an answer carries. */
const SPOKEN = 0.42;
// About 5 m in a quiet room, as far as their voice is really heard. At 1.2 it was 12 m, and noted where nobody heard it.
const ANSWERED = 0.8;
/** Seconds from calling out to an answer, and before they can again. */
const ANSWERS_IN = [1.7, 3.6];
const AGAIN = 4;
/** Looking for them, it hears at once, and it's that soon after they've said it that it does something about it. */
const SEARCH_ANSWERS_IN = [0.5, 0.9];
/** Seconds an answer waits for the radio to be clear before it isn't given. */
const WAITS = 5;
/** How far off the ghost hears them, if it isn't in their room or the next. */
const HEARS = 7;
/** How often it does anything about it, and how often that's to answer as somebody alive would. */
const ANSWERS: Record<Ghost["haunting"]["name"], number> = { grieving: 0.6, unaware: 0.9, unfinished: 0.75, spiteful: 0.9 };
const PRETENDS: Record<Ghost["haunting"]["name"], number> = { grieving: 0.45, unaware: 0.65, unfinished: 0.4, spiteful: 0.75 };
/** How near it has to be to come when it's called. */
const COMES_WITHIN = 7;
const COMES_IN = 2.6;
/** What each wears its patience down by, how fast that comes back, per second, and what it does when there's none left. */
const TRIES_IT = 0.26;
const FORGIVES = 1 / 75;
const KEPT_PATIENCE = 0.35;
const OUTBURSTS: ActionName[] = ["throw", "door", "lights", "whisper", "flashlight", "window"];
/** How much each stirs it up. */
const STIRS = 0.035;
/** Seconds between one note of being answered and the next, and how much is kept for the case file. */
const NOTED_AGAIN = 45;
const KEPT = 6;

type Call = "answer" | "come" | "stay" | "name";

/** What an officer would call out in a dark house. The first words are what's shown. */
const CALLS: { call: Call; words: string[] }[] = [
  { call: "answer", words: ["Police. Is anybody there?", "Hello? Police. Is there somebody in here?", "Police. If there's anybody in here, say so."] },
  { call: "come", words: ["Come out. You're safe.", "It's all right. You can come out.", "You can come to me. You're safe now."] },
  { call: "stay", words: ["Stay where you are.", "Don't move. Stay there.", "Stay right where you are."] },
];

/** Calling out, to whoever there is. Somebody alive may answer, and so may the ghost, which has heard how that's done. */
export class Calling {
  isOpen = false;
  private ready = 0;
  private patience = 1;
  private isWaiting = false;
  private notedAt = -Infinity;
  /** It has answered as somebody alive, and so may come as them. */
  private hasPretended = false;
  /** What they've called out, for the ghost to call out itself. */
  readonly said: string[] = [];
  /** Once a visit, calling out has ended a search (`Search.calledOut`). */
  hasTurned = false;
  /** It has. Anybody hiding has heard that too. */
  isEchoed = false;
  /** For their case file. */
  readonly heard: { time: number; text: string }[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    controls.onPress.add(({ control, down, index }) => {
      // Calling out is for the ghost to hear, and the ghost is in the host's game: not yet a guest's to do.
      if (!down || !world.player.isActive || world.player.isOut || world.player.isSeated || together.role === "guest") return;
      if (control === "speak") this.toggle();
      else if (control === "choose" && this.isOpen) this.choose(index);
    });
  }

  private get canCall() {
    const { player, reading, walkie } = this.world;
    return this.world.isIndoors(player.position) && !walkie.isSignedOff && !walkie.isInHand && !reading.isOn && !player.isOut;
  }

  private toggle() {
    if (this.isOpen) return this.close();
    // As the radio's key does from here, this one goes from the radio to calling out.
    this.world.walkie.putAway();
    if (!this.canCall) return;
    this.isOpen = true;
    this.element.hidden = false;
    this.render();
  }

  close() {
    this.isOpen = false;
    this.element.hidden = true;
  }

  /** And in the house, the name of who they were sent to check on (`welfare.ts`). */
  private get calls() {
    const { welfare } = this.world;
    if (!welfare) return CALLS;
    const { surname, name } = welfare.subject;
    return [...CALLS, { call: "name" as const, words: [`${surname}? Police. Are you all right?`, `${name}? It's the police. Can you hear me?`, `${surname}? Somebody asked us to look in on you.`] }];
  }

  private render() {
    const { clock } = this.world;
    // Not over whoever's talking.
    const isReady = !this.isWaiting && clock.time >= this.ready && this.world.walkie.isFree;
    const lines = this.calls.map(({ words }, i) => `${isReady ? i + 1 : "-"}  "${words[0]}"`).join("\n");
    const text = `Call out\n\n${lines}${isReady ? "" : "\n\nListening"}\n\n${controls.label("speak")}  Say nothing`;
    if (this.element.textContent !== text) this.element.textContent = text;
  }

  private choose(index: number) {
    const chosen = this.calls[index];
    const { clock, player, walkie } = this.world;
    if (!chosen || this.isWaiting || clock.time < this.ready || !this.canCall || !walkie.isFree) return;
    this.close();
    const words = chosen.call === "name" ? chosen.words[Math.floor(Math.random() * chosen.words.length)] : vary(`call ${chosen.call}`, chosen.words);
    if (!this.said.includes(words)) this.said.push(words);
    const talking = walkie.sayAloud(words);
    this.world.makeNoise(player.position, SPOKEN);
    this.world.taken.heardVoice(this.ghost, player.position, "calledOut");
    this.isWaiting = true;
    this.ready = clock.time + talking + AGAIN;
    const [soonest, latest] = this.ghost.search ? SEARCH_ANSWERS_IN : ANSWERS_IN;
    clock.after(talking + soonest + Math.random() * (latest - soonest), () => {
      this.isWaiting = false;
      this.reply(chosen.call);
    });
  }

  private reply(call: Call) {
    const { child, player, reading, walkie } = this.world;
    const { ghost } = this;
    if (player.isOut || walkie.isSignedOff || reading.isOn || !this.world.isIndoors(player.position)) return;
    // Whatever has hold of them is nearer than anybody.
    if (ghost.hand) return call === "stay" ? ghost.hand.sendAway() : undefined;
    // Looking for them, it's listening for nothing else.
    if (ghost.search && this.isNear) {
      if (ghost.search.calledOut(call, !this.hasTurned)) this.hasTurned = true;
      return;
    }
    // A child hiding isn't who they're asking for, and answers as themselves.
    if (child?.isListening) return child[call === "name" ? "answer" : call]();
    if (this.isHeardByGhost) this.ghostReplies(call);
  }

  /** Near enough, and not in the middle of something. */
  private get isHeardByGhost() {
    const { ghost } = this;
    // Nor in the silence before it looks for them.
    if (ghost.isAtRest || ghost.isShowing || ghost.lure || ghost.quiet || ghost.rhythm.isHushed || ghost.isOpeningQuiet || ghost.intent) return false;
    return this.isNear;
  }

  private get isNear() {
    const { ghost } = this;
    const { house, player } = this.world;
    const isBeside = house.links.some((l) => l.rooms.includes(ghost.room) && l.rooms.includes(player.room));
    return ghost.playerInRoom || isBeside || ghost.playerDistance < HEARS;
  }

  private ghostReplies(call: Call) {
    const { ghost } = this;
    const { player } = this.world;
    const { name, approach } = ghost.haunting;
    ghost.agitation = Math.min(1, ghost.agitation + STIRS);
    this.patience -= TRIES_IT;
    if (this.patience < 0) {
      if (this.outburst()) this.patience = KEPT_PATIENCE;
      return;
    }
    if (Math.random() > ANSWERS[name]) return;
    if (call === "name") {
      // To its own name, as it answers with its own things; a spiteful one to anybody's.
      const isItsName = this.world.welfare?.isItsOwn || name === "spiteful";
      if (isItsName && this.canPretend) return this.voice(vary("answers to name", ["Yes?", "Who is it?", "I'm here. I've been here.", "Don't come up."]), this.grownMouth, false, WAITS, true);
      return isItsName ? this.knock() : undefined;
    }
    if (call === "answer") {
      if (this.canPretend && Math.random() < PRETENDS[name]) {
        this.hasPretended = true;
        return this.voice(vary("child answers", answers(this.world)), this.mouth, false);
      }
      return this.knock();
    }
    if (call === "come") {
      if (this.hasPretended && this.canPretend && ghost.playerDistance < COMES_WITHIN) return this.comeAsThem();
      return ghost.walkTo(player.room, true);
    }
    // Told to stay, some of them go, and some don't care to be told.
    if (approach < 1) ghost.walkTo(ghost.pickDestination(), true);
    else if (!this.outburst()) ghost.walkTo(player.room, true);
  }

  private outburst() {
    return shuffled(OUTBURSTS).some((action) => this.ghost.tryTo(action));
  }

  /** It's noticed them, and there's nothing to see where a voice would come from. */
  private get canPretend() {
    const { child, hold, player } = this.world;
    return hold.stage > 0 && !child?.isFollowing && !player.canSee(this.mouth);
  }

  /** As high as a grown-up's would be, answering to their name. */
  private get grownMouth() {
    return new Vector3(this.ghost.position.x, 1.55, this.ghost.position.z);
  }

  /** As high as a child's would be. */
  private get mouth() {
    return new Vector3(this.ghost.position.x, 0.9, this.ghost.position.z);
  }

  /** It never asks whose heart that is. */
  private comeAsThem() {
    const { ghost } = this;
    const { clock, player } = this.world;
    this.voice(vary("ghost comes", ["All right.", "I'm coming.", "Thank you.", "I'll come with you."]), this.mouth, false);
    clock.after(COMES_IN, () => {
      if (player.hiding || player.isOut || !this.world.isIndoors(player.position) || this.world.child?.isFollowing) return;
      if (ghost.takeHand()) this.hasPretended = false;
    });
  }

  private knock() {
    const { ghost } = this;
    const { audio, clock, heart, hold, notebook } = this.world;
    const at = nearestWall(ghost.room, ghost.head);
    const count = Math.random() < 0.5 ? 1 : 2;
    const length = ghost.knock(at, count);
    if (!this.world.canHear(at, 1.1, false)) return;
    heart.startle(0.2, at, 0.15, false);
    hold.add("noticed");
    const text = vary("note answer knock", ["I called out. Something knocked", "I asked who was there, and got a knock", "Something knocked when I called"]);
    notebook.addOnceOver({ text, kind: "answer", room: ghost.room.name, weight: 1.6 }, { after: length + 0.8 });
  }

  /** Somebody small (or grown, answering to a name), from somewhere in the house. Not over anybody else. */
  voice(line: string, at: Vector3, isLiving: boolean, waits = WAITS, isGrown = false) {
    const { clock, notebook, player, walkie } = this.world;
    if (player.isOut || walkie.isSignedOff) return;
    if (!walkie.isFree) return void (waits > 0 && clock.after(0.5, () => this.voice(line, at, isLiving, waits - 0.5, isGrown)));
    if (isLiving) this.world.makeNoise(at, 0.12);
    if (!this.world.canHear(at, ANSWERED, false)) return;
    walkie.smallVoice(line, at, isLiving, isGrown);
    this.keep(`In ${the(player.room.name)}, a voice: "${line}"`);
    if (!isLiving) this.world.hold.add("noticed");
    if (clock.time < this.notedAt + NOTED_AGAIN) return;
    this.notedAt = clock.time;
    const text = isGrown
      ? vary("note answered grown", ["I called the name, and somebody answered", "Somebody answered to the name", "A voice answered to the name. Not a child's"])
      : vary("note answered", ["Somebody answered me. They sounded small", "I called out, and somebody answered", "There was a voice. A child's, I'd say"]);
    notebook.addOnceOver({ text, kind: "answer", room: player.room.name, weight: 2 }, { after: 2.2 });
  }

  /** Somebody has hold of them. Put the same whoever it is. */
  noteHand() {
    const { clock, notebook, player } = this.world;
    const text = vary("note hand", ["Somebody small has hold of my coat", "A hand took hold of my coat, from behind", "There's a hand on my sleeve. I'm not to turn round"]);
    notebook.addOnceOver({ text, kind: "hand", room: player.room.name, weight: Infinity }, { after: 1 });
    clock.after(1, () => this.keep("Somebody took hold of my coat."));
  }

  keep(text: string) {
    if (this.heard.some((h) => h.text === text)) return;
    this.heard.push({ time: this.world.clock.time, text });
    this.heard.splice(0, this.heard.length - KEPT);
  }

  update(dt: number) {
    this.patience = Math.min(1, this.patience + FORGIVES * dt);
    if (!this.isOpen) return;
    if (!this.canCall || this.world.player.hiding?.isIn === false) return this.close();
    this.render();
  }
}
