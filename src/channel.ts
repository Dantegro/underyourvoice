import type { Ghost } from "./ghost";
import { PASSAGES } from "./house";
import { Lure } from "./lure";
import type { Mirror } from "./mirror";
import type { Player } from "./player";
import { speakingTime } from "./nerves";
import type { Pursuit } from "./pursuit";
import { together, type Message } from "./together";
import { vary, the } from "./vary";
import type { Choice, Reply, Walkie } from "./walkie";
import { isRoadside } from "./site";
import type { World } from "./world";

/**
 * Playing together, one channel and one dispatcher for every officer (notes/multiplayer.md, The radio together). The host's
 * walkie-talkie is the channel: a guest's call goes out on it as the host's own do, and everyone hears what's on it, each other
 * officer in a voice of their own. A guest has a short radio of their own (`guestRadio.ts`): check in, ask dispatch to stay on,
 * say a call wasn't theirs. The ghost knows there's someone else on the channel, and calls one of them in the other's voice.
 */

/** As said on the air: 12 is the host, 14 the first guest. */
export const signOf = (seat: number) => String(12 + 2 * seat);
export const unitOf = (seat: number) => `Unit ${signOf(seat)}`;

/** Seconds dispatch stays on with a guest, between its lines, and before it will again (`guestRadio.ts` keeps to the same). */
const COMPANY_FOR = 25;
const COMPANY_EVERY = [7, 10];
const COMPANY_AGAIN = 90;
/** Seconds a call waits for the channel to be free, before it's put through to them alone. */
const WAITS = 6;
/** Seconds more what dispatch says waits while they're away from the desk: a guest calling hurries them back. */
const WAITS_FOR_DESK = 9;
/** Seconds a guest's set is in use when they talk into it (`guestRadio.ts`). */
const TALKS_FOR = 2.2;
/** Seconds after a call in somebody's voice that they can say it wasn't them. */
const DENY_FOR = 25;
/** How loud a set is when something comes out of it, and with the ghost out looking (as `SPEAKER_NOISE` in `walkie.ts`). */
const SPEAKER = 0.2;
const SPEAKER_IN_SILENCE = 0.45;
/** Seconds inside before dispatch asks after a guest, and between, and how long they have to answer. */
const ASKS_FROM = 150;
const ASKS_EVERY = [200, 320];
const ANSWER_WITHIN = 20;
/** Seconds inside before the ghost calls in someone's voice, and how many times a visit. */
const FAKES_FROM = 180;
const MOST_FAKES = 3;

const CHECKING_IN = (s: string) => [`${s}. Checking in. Nothing yet.`, `${s}, still walking it. Quiet so far.`, `${s}. I'm all right. Just checking in.`];
const CHECKING_IN_SCARED = (s: string) => [`${s}. Something's wrong in here.`, `${s}... I don't like this ${isRoadside ? "place" : "house"}.`, `${s}. Checking in. Answer me.`];
const COPY = (s: string) => [`Copy, ${s}.`, `Copy that, ${s}. Keep talking to me.`, `${s}, copy.`, "Copy. 12, you getting all this?"];
const COPY_NOTE = (s: string) => [`Copy, ${s}. I've got that down.`, "Copy that. 12, stay sharp.", `Logged. ${s}, don't go looking for it alone.`, `Copy, ${s}. ...Same as 12 had.`];
const COMPANY_START = (s: string) => [`${s}, I'm here. Stay on with me.`, `I've got you, ${s}. Breathe. I'm not going anywhere.`, `${s}, I'm staying on. Talk if you want. Or just listen.`];
const COMPANY = (s: string) => ["Slow breath. In, and out.", "You're doing fine. 12's in there with you.", `Still here, ${s}.`, "Count the doors for me. Just to yourself.", "Whatever it is, it wants you rattled. Don't give it that.", "I can hear you breathing. That's good. Keep doing that."];
const COMPANY_END = (s: string) => [`${s}, I have to clear the line. Call if you need me.`, `That's better. I'm here if you need me, ${s}.`];
const ASK_AFTER = (s: string) => [`${s}. Status?`, `${s}, you still with us?`, `${s}, I haven't heard from you. Check in.`];
const UNANSWERED = (s: string) => [`${s}? ...${s}, come in.`, `${s}, answer me. ...12, can you get eyes on ${s}?`];
const DENIED_BY_GUEST = (s: string, room: string) => [`Copy, ${s}. ...Then who called? 12, disregard. Stay out of ${the(room)}.`, `${s} says that wasn't them. 12, don't go anywhere it tells you. Stay where you are.`, `...That was your voice, ${s}. I heard it. 12, stay put.`];
const DENIED_BY_HOST = (s: string, room: string) => [`${s}, disregard that. 12 never called. Don't go in ${the(room)}.`, `That wasn't 12, ${s}. Stay where you are.`, `12 says that wasn't them. ${s}... stay out of ${the(room)}.`];
const DENY_HOST = ["Dispatch, that wasn't me. I never called.", "That wasn't 12. Tell them not to go.", "I didn't say that. Whoever that was, it wasn't me."];
const DENY_HOST_SCARED = ["That wasn't me! Tell them!", "I never called! Don't let them go in there!", "It's using my voice. That wasn't me."];
/** In the voice of the one it isn't after, to the one it is, for where it is. */
const AS_OTHER = (to: string, as: string, room: string) => [
  `${to}, it's ${as}. I'm in ${the(room)}. Come here.`,
  `${to}. ${as}. Get to ${the(room)}. Now.`,
  `${to}... I need you in ${the(room)}. Come quick. Don't call it in.`,
  `${as} to ${to}. Found something in ${the(room)}. You need to see this.`,
];

const between = ([from, to]: number[]) => from + Math.random() * (to - from);

export class Channel {
  /** What's waiting to go out, to everyone on the channel, or failing that to the one it's for. */
  private readonly waiting: { reply: Reply; seat: number; until: number }[] = [];
  private readonly company = new Map<number, { until: number; next: number }>();
  private readonly ready = new Map<string, number>();
  /** Dispatch has asked after a guest, and waits for them to answer. */
  private readonly asked = new Map<number, number>();
  private readonly nextAsk = new Map<number, number>();
  /** The ghost's last call in someone's voice: whose, where it said, the lure it set, and until when it can be denied. */
  private faked: { as: number; to: number; room: string; lure: Lure; until: number } | null = null;
  private fakes = 0;
  private wasSpeaking = false;
  /** Until when each guest's own set is in use with something only it says, for how near the ghost leans in (`pursuit.ts`). */
  private readonly aloneUntil = new Map<number, number>();

  constructor(
    private world: World,
    private ghost: Ghost,
    private walkie: Walkie,
    private mirror: Mirror,
    private pursuit: Pursuit,
    /** The host's own officer: `world.player` is someone else's stand-in while the ghost is after them. */
    private host: Player,
  ) {
    together.on("radio", (m) => this.fromGuest(Number(m.from), m));
    walkie.forOthers = () => this.hostsChoices();
    world.asOther = { score: () => this.fakeScore(), run: () => this.fake() };
    pursuit.isUsing = (seat) => this.now < (this.aloneUntil.get(seat) ?? 0);
    // A guest's game built again, or their line back: what's still open for them is told again, since what was sent meanwhile never came.
    mirror.whenFresh.push(() => this.retell());
  }

  private retell() {
    const { faked, now } = this;
    if (faked && faked.as !== 0 && now < faked.until) together.send({ t: "me", to: faked.as, faked: faked.until - now });
    for (const [seat, until] of this.asked) if (now < until) together.send({ t: "me", to: seat, asked: until - now });
    for (const [seat, on] of this.company) together.send({ t: "me", to: seat, steady: on.until - now });
  }

  private get now() {
    return this.world.clock.time;
  }

  private isReady(key: string) {
    return this.now >= (this.ready.get(key) ?? 0);
  }

  private fromGuest(seat: number, m: Message) {
    const sign = signOf(seat);
    this.aloneUntil.set(seat, this.now + TALKS_FOR);
    // Away from the desk, a call from anyone on the channel brings them back, as a frightened host's does.
    this.walkie.hurryBack();
    if (m.ask === "checkin") {
      const asked = this.asked.delete(seat);
      const note = typeof m.note === "string" ? m.note.replace(/[^\w ,.'?!-]/g, "").slice(0, 80) : "";
      const scared = m.scared === true;
      const line = note ? `${sign}. ${note}.` : vary("checking in", scared ? CHECKING_IN_SCARED(sign) : CHECKING_IN(sign));
      this.fromOfficer(seat, line);
      this.dispatchSays(seat, vary("copy 14", note ? COPY_NOTE(sign) : COPY(sign)), asked ? 0.6 : 1);
    } else if (m.ask === "company" && this.isReady(`${seat} company`)) {
      // A little short of what their set keeps to: the two clocks can be apart by a few seconds, and asked, they're answered.
      this.ready.set(`${seat} company`, this.now + COMPANY_AGAIN - 10);
      this.fromOfficer(seat, vary("14 company ask", [`Dispatch, ${sign}. Stay on with me a minute.`, `${sign}. Can you... stay on the line?`, `Dispatch. ${sign}. Talk to me. Please.`]));
      this.dispatchSays(seat, vary("14 company start", COMPANY_START(sign)), 1, () => {
        this.company.set(seat, { until: this.now + COMPANY_FOR, next: this.now + between(COMPANY_EVERY) });
        together.send({ t: "me", to: seat, steady: COMPANY_FOR });
      });
    } else if (m.ask === "deny") {
      this.fromOfficer(seat, vary("14 deny", ["That wasn't me. I never called.", `Dispatch, that wasn't ${sign}. Don't go.`, "I didn't say that. That wasn't me."]));
      if (this.faked?.as === seat && this.now < this.faked.until) this.denied(seat);
      else this.dispatchSays(seat, vary("14 nothing", [`${sign}, nobody's said anything.`, `Easy, ${sign}. That was you, a minute ago.`]));
    }
  }

  /** What an officer says on the channel, in their voice. */
  private fromOfficer(seat: number, line: string) {
    const takes = speakingTime(line);
    this.say(seat, { line, speaker: unitOf(seat), voice: () => this.world.audio.officerVoice(line, takes, seat, false) });
  }

  private dispatchSays(seat: number, line: string, after = 1, ended?: () => void) {
    this.world.clock.after(after, () => this.say(seat, { line, ended }));
  }

  private say(seat: number, reply: Reply) {
    // Broken off on the host's set, it was still heard through on theirs: what it was for still happens.
    if (seat !== 0)
      reply.cut = () => {
        const { heard, ended } = reply;
        reply.heard = reply.ended = undefined;
        heard?.();
        ended?.();
      };
    this.waiting.push({ reply, seat, until: this.now + WAITS });
  }

  update() {
    const { walkie } = this;
    // On everyone's sets, as soon as the channel's free. With the host's off, or dispatch away, only to the one it's for.
    for (let i = 0; i < this.waiting.length; ) {
      const next = this.waiting[i];
      if (walkie.air(next.reply)) {
        this.waiting.splice(i, 1);
        continue;
      }
      // Off or signed off, it won't be free again. Away, what dispatch says waits for them to be back, and doesn't hold up
      // the officers' calls behind it.
      const forDesk = walkie.isAway && !next.reply.speaker;
      if (!walkie.isOff && !walkie.isSignedOff && this.now < next.until + (forDesk ? WAITS_FOR_DESK : 0)) {
        if (!forDesk) break;
        i++;
        continue;
      }
      this.waiting.splice(i, 1);
      // Away, dispatch can't answer anyone. What's for the host only ever goes out on their own set.
      if (forDesk || next.seat === 0) continue;
      this.toGuestAlone(next.seat, next.reply);
    }
    // Gone, nobody's there to be talked to, or called in their voice.
    for (const seat of this.company.keys()) if (this.isGone(seat)) this.company.delete(seat);
    const { faked } = this;
    if (faked && faked.to !== 0 && this.isGone(faked.to)) {
      if (this.ghost.lure === faked.lure) this.ghost.lure = null;
      this.faked = null;
    }
    for (const [seat, on] of this.company) {
      if (this.now >= on.until) {
        this.company.delete(seat);
        this.say(seat, { line: vary("14 company end", COMPANY_END(signOf(seat))) });
      } else if (this.now >= on.next) {
        on.next = this.now + between(COMPANY_EVERY);
        this.say(seat, { line: vary("14 company", COMPANY(signOf(seat))), softly: true });
      }
    }
    this.askAfter();
    this.speakers();
  }

  private isGone(seat: number) {
    const pose = this.mirror.poseOf(seat);
    return !pose || pose.gone;
  }

  /** Not on the host's set: their game sends it to the guest's, which says it. */
  private toGuestAlone(seat: number, reply: Reply) {
    const { line, speaker, impostor } = reply;
    const by = speaker ? (Number(speaker.replace("Unit ", "")) - 12) / 2 : null;
    // Their own call isn't said back to them by their own set.
    if (by !== seat || impostor) {
      together.send({ t: "me", to: seat, radio: { line, by, fake: impostor === true, desk: this.walkie.relief.desk } });
      this.aloneUntil.set(seat, this.now + speakingTime(line));
      // Heard where they are, as loud as the host's set would be (`speakers`).
      if (!impostor) this.speakerAt(seat);
    }
    // What it was for still happens, as if the host's set had said it.
    reply.heard?.();
    this.world.clock.after(speakingTime(line), () => reply.ended?.());
  }

  /** Every set that's on says what's on the channel, where the officer carrying it is: the ghost hears that. */
  private speakers() {
    const isSpeaking = this.walkie.isDispatchTalking;
    if (isSpeaking && !this.wasSpeaking) for (const seat of this.mirror.seats()) this.speakerAt(seat);
    this.wasSpeaking = isSpeaking;
  }

  /** A guest's set saying something, where they are, if it's on. */
  private speakerAt(seat: number) {
    const pose = this.mirror.poseOf(seat);
    const standIn = this.pursuit.standInFor(seat);
    if (!pose || pose.gone || pose.off || !standIn) return;
    const loudness = this.ghost.search ? SPEAKER_IN_SILENCE : SPEAKER;
    this.pursuit.heard(seat, loudness);
    this.world.onNoise.notifyObservers({ at: standIn.position.clone(), loudness, by: standIn });
  }

  /** Now and then dispatch asks after a guest who's gone quiet. Not answered, it asks the host to find them. */
  private askAfter() {
    for (const seat of this.mirror.seats()) {
      const standIn = this.pursuit.standInFor(seat);
      const pose = this.mirror.poseOf(seat);
      if (!standIn || !pose || pose.gone || standIn.enteredAt === null || !this.world.isIndoors(standIn.position)) continue;
      const sign = signOf(seat);
      const asked = this.asked.get(seat);
      if (asked !== undefined && this.now > asked) {
        this.asked.delete(seat);
        this.say(seat, { line: vary("14 unanswered", UNANSWERED(sign)) });
        continue;
      }
      const due = this.nextAsk.get(seat) ?? standIn.enteredAt + ASKS_FROM;
      if (this.now < due || asked !== undefined || this.company.has(seat)) continue;
      this.nextAsk.set(seat, this.now + between(ASKS_EVERY));
      const line = vary("14 asked", ASK_AFTER(sign));
      // Told once it's said, or an answer before then would be to nothing, and they'd be asked after all the same. At its end,
      // not as it's heard on the host's set: there it can be lost in static that isn't in theirs.
      const ended = () => {
        this.asked.set(seat, this.now + ANSWER_WITHIN);
        together.send({ t: "me", to: seat, asked: ANSWER_WITHIN });
      };
      this.say(seat, { line, ended });
    }
  }

  /** The host can say a call in their voice wasn't them, as a guest can. */
  private hostsChoices(): Choice[] {
    const { faked } = this;
    if (!faked || faked.as !== 0 || this.now >= faked.until) return [];
    const say = () => (this.world.heart.isScared ? vary("deny 12 scared", DENY_HOST_SCARED) : vary("deny 12", DENY_HOST));
    return [{ label: "say I never called", say, send: () => this.denied(0) }];
  }

  /** Whoever the ghost called in someone's voice, dispatch tells them to stay put, and it knows. */
  private denied(as: number) {
    const { faked } = this;
    if (!faked) return;
    this.faked = null;
    this.world.deniableUntil = 0;
    if (this.ghost.lure === faked.lure) this.ghost.lure = null;
    const { to } = faked;
    const lines = as === 0 ? DENIED_BY_HOST(signOf(to), faked.room) : DENIED_BY_GUEST(signOf(as), faked.room);
    this.dispatchSays(to, vary(`denied by ${as === 0 ? "12" : "14"}`, lines), 0.8);
    this.world.hold.add("caught");
  }

  /** Run as the one it's after (`pursuit.ts`): calling them, in the other's voice, to where it is. */
  private fakeScore() {
    const { world, ghost } = this;
    const { player, clock } = world;
    const other = this.otherOf(this.pursuit.seat);
    // A call already made stops counting once it can't be denied, whatever became of its lure.
    if (other === null || this.now < (this.faked?.until ?? 0) || ghost.lure || this.fakes >= MOST_FAKES || !world.isIndoors(player.position)) return 0;
    // Nobody at the desk, or to dispatch they're on their way out: the host couldn't be told to say it wasn't them.
    if (clock.time - (player.enteredAt ?? Infinity) < FAKES_FROM || !this.walkie.isFree || this.walkie.isImpersonating || this.walkie.isAway || world.claim.isOpen) return 0;
    const room = ghost.room;
    if (PASSAGES.includes(room.name) || room === player.room || other.officer.room === room) return 0;
    return 0.6 + ghost.agitation;
  }

  /** False if it couldn't be said after all. */
  private fake() {
    const { world, ghost } = this;
    const to = this.pursuit.seat;
    const other = this.otherOf(to);
    if (!other) return false;
    const { seat: as } = other;
    const room = ghost.room.name;
    const line = vary("as other", AS_OTHER(signOf(to), signOf(as), room));
    const takes = speakingTime(line);
    // On everyone's sets, even one that's off: it isn't sent from anywhere. Broken off on the host's before the room, the host
    // wasn't called anywhere; a guest's set says the whole of it.
    const reply: Reply = { line, speaker: unitOf(as), impostor: true, voice: () => world.audio.officerVoice(line, takes, as, true) };
    if (!this.walkie.air(reply)) return false;
    // Only once it's on the air, so that a call that couldn't be made takes no phrase and no chance.
    const note = vary("note as other", [`${signOf(as)} called me to ${the(room)}. It wasn't ${signOf(as)}`, `It was ${signOf(as)}'s voice. Something was waiting in ${the(room)}`]);
    const lure = new Lure(world, ghost, "come", line, note);
    if (to === 0) reply.lure = lure;
    lure.saidFor(takes);
    ghost.lure = lure;
    this.fakes++;
    this.faked = { as, to, room, lure, until: this.now + DENY_FOR };
    if (as === 0) world.deniableUntil = this.now + DENY_FOR;
    else together.send({ t: "me", to: as, faked: DENY_FOR });
    return true;
  }

  /** The other officer, in the house and themselves: who it can be as, and their seat. */
  private otherOf(seat: number): { seat: number; officer: Player } | null {
    if (seat !== 0) return this.host.enteredAt !== null && !this.host.isOut && this.world.isIndoors(this.host.position) ? { seat: 0, officer: this.host } : null;
    for (const s of this.mirror.seats()) {
      const pose = this.mirror.poseOf(s);
      const standIn = this.pursuit.standInFor(s);
      if (pose && !pose.gone && standIn && this.world.isIndoors(standIn.position)) return { seat: s, officer: standIn };
    }
    return null;
  }
}
