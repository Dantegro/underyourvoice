import { Vector3 } from "./babylon";
import { canBeLeftAs, isFirstVisit } from "./endings";
import { LAST } from "./shift";
import type { Ghost } from "./ghost";
import { PASSAGES, type Room } from "./house";
import type { Taking } from "./taken";
import { together } from "./together";
import { vary } from "./vary";
import type { World } from "./world";

/** Seconds from being found to going under, to be all the way under, before anything's said, and to come around. */
const GOES = 1.35;
const UNDER = 0.35;
const QUIET = 2.1;
/** Seconds they're under at most, if what's said is cut off. */
const LONGEST = 25;
const WAKES = 3;
/** Minutes of the night that are gone, and how often they come to where it happened. */
const MISSING = [9, 17];
const THERE = 0.5;
/** Seconds their flashlight is out, the second time, and before it goes, the third. */
const DEAD_FOR = 24;
const GOES_AFTER = 4;
/** How high their eyes are on the floor, and which way they look. */
const ON_FLOOR = 0.32;
const LOOKING_UP = -0.95;
/** Seconds a guest is under once they've been moved: the ghost has no radio of theirs to talk on yet. */
const GUEST_UNDER = 5;
/** Seconds after coming around that dispatch says something about it. */
const REMARKS = 5;
/** From which time under it puts back a call they'd caught. */
const UNDOES_FROM = 2;
/** Minutes it has them for once the house has taken hold: it doesn't need long. */
const LAST_TAKES = 2;
/** Where they're left when dispatch has carried them out, and the latest the visit ends after, whatever the radio does. */
const CARRIED_TO = new Vector3(0, 0, -3.4);
const CARRIED_ENDS_BY = 25;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * What it costs to be found. They go under, and come around on the floor somewhere else, minutes later. Meanwhile the ghost had
 * their radio, and they hear some of it.
 */
export class LostTime {
  private state: "going" | "under" | "waking" | null = null;
  private at = 0;
  private minutes = 0;
  /**
   * Their eyes, less what the ground has raised or lowered the view by (`Player.raise`), which goes on while they're under: put
   * back to the eyes as they were, in the yard and waking indoors, the body was left in the floor.
   */
  private height = 0;
  private hasSpoken = false;
  /** Coming round is their coming back to a visit they left (`comeBack`), not its having had them: with their flashlight as it was. */
  private back: { lightOn: boolean } | null = null;
  /** Times it has found them. Each is worse. */
  private times = 0;
  /** Where they last came round, so that it isn't the same room again. */
  private wokeIn: Room | null = null;
  /** A call they'd caught that it put back on their log while it had their radio, for dispatch to say. */
  private putBack: string | null = null;
  /** A first visit's last time: dispatch has come in and carried them out, and the visit is over (`main.ts`). */
  private isCarried = false;
  onCarriedOut = () => {};
  /** The shift's over and they're still in there (`shift.ts`): the next time under is dispatch coming in for them. */
  private isFetched = false;
  /** In the host's game while the ghost is after a guest: they go under in theirs (`pursuit.ts`). */
  elsewhere: (() => void) | null = null;
  /** What it took of them this time (`taken.ts`), to show once they're on their feet. */
  showing: Taking | null = null;
  /**
   * In a guest's game it's only what happens to them: the clock, the ghost, the lamps and dispatch are the host's, and a sound at
   * a place is only heard when the host's game sends it, so theirs are played as if it had.
   */
  private readonly isGuest = together.role === "guest";

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {}

  get isOn() {
    return this.state !== null;
  }

  begin() {
    if (this.elsewhere) return this.elsewhere();
    if (this.state) return;
    this.state = "going";
    this.at = this.world.clock.time + GOES;
  }

  /** Dispatch comes in and gets them: they go under where they stand, and come round outside. */
  carryOut() {
    if (this.isGuest || this.isCarried) return;
    this.isFetched = true;
    if (this.state === null) this.begin();
  }

  /** For a visit left in the middle (`kept.ts`): how many times it has found them. */
  get found() {
    return this.times;
  }

  /**
   * Back in a visit that was left in the middle. They come round on the floor where they were, as they do when it has had
   * them, with nothing gone but how they got there: no call in their name, no minutes missing, nothing said about it.
   */
  comeBack(at: Vector3, yaw: number, times: number, lightOn: boolean) {
    const { clock, player } = this.world;
    const { camera } = player;
    this.times = times;
    this.height = camera.position.y + camera.ellipsoidOffset.y;
    player.goUnder();
    camera.checkCollisions = camera.applyGravity = false;
    camera.position.set(at.x, ON_FLOOR, at.z);
    camera.cameraDirection.setAll(0);
    // What was left of their going glides on in Babylon's own, not in that.
    camera.movement.resetPanVelocity();
    camera.rotation.set(LOOKING_UP, yaw, 0);
    this.element.style.opacity = "1";
    this.state = "waking";
    this.back = { lightOn };
    this.at = clock.time;
  }

  /** The visit is over. */
  stop() {
    if (!this.state) return;
    if (this.state !== "going") this.standUp();
    this.state = null;
    this.showing = null;
    this.element.style.opacity = "0";
  }

  update() {
    const { clock, player, walkie } = this.world;
    const since = clock.time - this.at;
    if (this.state === "going") {
      if (since < 0) return;
      // Out of wherever they were, first.
      if (player.hiding) return player.hiding.leave();
      if (!this.world.isIndoors(player.position) || walkie.isSignedOff) {
        this.state = null;
        // Not gone under, so nothing of this time to show at the next.
        this.showing = null;
        return;
      }
      return this.goUnder();
    }
    if (this.state === "under") {
      this.element.style.opacity = String(Math.min(1, since / UNDER));
      if (since > QUIET && !this.hasSpoken) {
        this.hasSpoken = true;
        this.move();
        if (!this.isGuest) this.speak();
      } else if (since > (this.isGuest ? QUIET + GUEST_UNDER : LONGEST)) this.wake();
    } else if (this.state === "waking") {
      const t = Math.min(1, since / WAKES);
      const { camera } = player;
      camera.position.y = ON_FLOOR + (this.height - camera.ellipsoidOffset.y - ON_FLOOR) * smooth(Math.max(0, (t - 0.35) / 0.65));
      camera.rotation.x = LOOKING_UP * (1 - smooth(Math.max(0, (t - 0.3) / 0.7)));
      this.element.style.opacity = String(1 - smooth(Math.min(1, t * 1.6)));
      if (t < 1) return;
      this.standUp(this.back?.lightOn);
      this.state = null;
      if (this.back) this.back = null;
      else this.remark();
    }
  }

  private goUnder() {
    const { audio, clock, finds, heart, player, walkie } = this.world;
    this.state = "under";
    this.times++;
    this.at = clock.time;
    this.hasSpoken = false;
    // It never takes the last stage from them: before it, no more than leaves that whole, and in it only a minute or two
    // (`LAST_TAKES`). One time under near the end was the end of the night, and a wrong try at the reading, which brings
    // it looking, had no second (six visits of twelve finished, pacing 2026-12-08).
    const { hold, shift } = this.world;
    this.minutes = Math.round(Math.min(MISSING[0] + Math.random() * (MISSING[1] - MISSING[0]), hold.stage === 3 ? LAST_TAKES : Math.max(1, shift.left - LAST)));
    this.height = player.camera.position.y + player.camera.ellipsoidOffset.y;
    player.goUnder();
    finds.putDown();
    walkie.drop();
    heart.hushed = true;
    audio.hush(QUIET + 3);
    this.sound("bodyFall", [player.position.add(new Vector3(0, -1.5, 0))]);
  }

  /** A sound at a place, which a guest's game only makes when it's sent. */
  private sound(name: "bodyFall" | "breath", args: unknown[]) {
    const { audio } = this.world;
    if (this.isGuest) audio.replay(name, args);
    else if (name === "bodyFall") audio.bodyFall(args[0] as Vector3);
    else audio.breath(args[0] as Vector3, args[1] as boolean);
  }

  /** It has their radio, and nobody to say otherwise. */
  private speak() {
    const { claim, log, testimony, walkie } = this.world;
    const wake = () => this.wake();
    // From the second time, what it says with their radio is something they'd taken back: it stands again, as theirs, until
    // they catch it again. Being found costs what they'd done, not only what's said about the time (2026-12-08).
    if (this.isFetched) return this.world.clock.after(1.5, wake);
    const back = this.times >= UNDOES_FROM ? log.putBack() : null;
    if (back) {
      this.putBack = back.from;
      return walkie.callAsThem(back.text, wake);
    }
    if (!testimony.isOver) return walkie.callAsThem(testimony.call(this.ghost, "out loud").text, wake);
    claim.answeredForThem();
    claim.answeredForThem();
    walkie.callAsThem(walkie.dispatch.answering(null), wake);
  }

  private move() {
    const { clock, house, past, player, rooms } = this.world;
    const options = rooms.filter((r) => r !== player.room && !PASSAGES.includes(r.name));
    const door = house.rooms.hallway.light.position;
    const far = (r: Room) => Vector3.DistanceSquared(r.light.position, door);
    // Never where they last came round: the fourth time was always the same room as the third.
    const fresh = options.filter((r) => r !== this.wokeIn);
    const deep = [...fresh].sort((a, b) => far(b) - far(a)).slice(0, 3);
    const room =
      this.times > 2 ? deep[Math.floor(Math.random() * deep.length)] ?? options[0]
      : past.place !== player.room && (this.times === 2 || Math.random() < THERE) ? past.place
      : fresh[Math.floor(Math.random() * fresh.length)] ?? options[0];
    this.wokeIn = room;
    // A first visit has no way for it to leave as them: the third time under, dispatch comes in for them, and that's the visit.
    this.isCarried = !this.isGuest && !this.world.reading.isDone && (this.isFetched || (isFirstVisit && this.times > 2 && !this.world.child));
    const to = this.isCarried ? new Vector3(this.world.frontDoor.center.x, 0, CARRIED_TO.z) : room.randomPoint();
    const { camera } = player;
    camera.checkCollisions = camera.applyGravity = false;
    camera.position.set(to.x, ON_FLOOR, to.z);
    camera.cameraDirection.setAll(0);
    // What was left of their going glides on in Babylon's own, not in that.
    camera.movement.resetPanVelocity();
    camera.rotation.set(LOOKING_UP, this.isCarried ? Math.PI : Math.random() * Math.PI * 2, 0);
    if (this.isGuest) return;
    if (this.isCarried) return clock.skip(this.minutes);
    // It's been about, too.
    this.ghost.goElsewhere(room);
    for (const lit of rooms) if (lit.lit && (lit === room || this.times > 1)) lit.setLit(false);
    clock.skip(this.minutes);
  }

  private wake() {
    const { clock, heart, notebook, player } = this.world;
    if (this.state !== "under") return;
    this.state = "waking";
    this.at = clock.time;
    heart.hushed = false;
    if (this.isCarried) return;
    if (this.times === 2) this.wakeInTheDark();
    const text = vary("note lost", ["I was on the floor. I don't remember coming in here", "I've lost some time. I was somewhere else", "Woke up on the floor. My radio was in my hand"]);
    notebook.addOnceOver({ text, kind: "search", room: player.room.name, weight: Infinity }, { after: WAKES + 0.6 });
  }

  /** Nothing to see by, nobody on the radio, and not alone. */
  private wakeInTheDark() {
    const { clock, player, walkie } = this.world;
    player.flicker.start(0.2, DEAD_FOR);
    // A guest's radio is only switched by the host's game, which never switches it back on.
    if (!this.isGuest) walkie.beOff();
    const at = player.position.subtract(player.forward.scale(0.6));
    clock.after(WAKES * 0.6, () => this.sound("breath", [at, true]));
    clock.after(WAKES * 0.6 + 1.5, () => this.sound("breath", [at, false]));
  }

  private standUp(lightOn = false) {
    const { player, heart } = this.world;
    const { camera } = player;
    camera.position.y = this.height - camera.ellipsoidOffset.y;
    camera.rotation.x = 0;
    camera.checkCollisions = camera.applyGravity = true;
    heart.hushed = false;
    player.comeAround(lightOn);
  }

  private remark() {
    const { claim, clock, reading, walkie } = this.world;
    const { minutes } = this;
    if (this.isGuest) return;
    if (this.isCarried) {
      this.showing = null;
      // An off radio says nothing, and a line can be cut off: the visit is over either way (`onCarriedOut` runs once).
      const over = () => this.onCarriedOut();
      if (walkie.isOff) return clock.after(2, over);
      walkie.say({ line: this.isFetched ? walkie.dispatch.fetchedOut() : walkie.dispatch.carriedOut(), linger: 1.5, ended: over });
      return clock.after(CARRIED_ENDS_BY, over);
    }
    this.ghost.rhythm.omen.cameRound();
    // What it took, plain, now that they're up to notice it.
    if (this.showing) this.world.taken.show(this.showing);
    this.showing = null;
    // It has all of them it needs. It only waits for the radio.
    const goes = () => {
      if (walkie.isSignedOff || reading.isDone || this.isOn || claim.state !== null) return;
      if (reading.isOn || this.ghost.isShowing || !walkie.canCallIn) return clock.after(1, goes);
      claim.beginNow();
    };
    // On a second visit it can't leave as them yet (`canBeLeftAs`): they're told what it cost, as the times before.
    if (this.times > 2 && canBeLeftAs) return clock.after(GOES_AFTER, goes);
    const { putBack } = this;
    this.putBack = null;
    clock.after(REMARKS, () => walkie.remark(putBack ? walkie.dispatch.putBack(minutes, putBack) : walkie.dispatch.lostTime(minutes)));
  }
}
