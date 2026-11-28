import { Vector3 } from "./babylon";
import { behind, Spin, type Child } from "./child";
import type { Ghost } from "./ghost";
import { vary } from "./vary";
import type { World } from "./world";

/** Seconds it keeps hold if nothing comes of it, and once it has been found out. */
const HOLDS_FOR = 170;
const GRIPS_FOR = 22;
const WORKED_UP = 0.2;
/** Seconds after dispatch has said so that it shows it heard. */
const REACTS_IN = 0.7;
/** Seconds between tries at it while somebody's on the radio, and how near the door they have to stay. */
const AGAIN = 0.5;
const BY_DOOR = 2.5;

/**
 * The ghost, with hold of the player's coat as somebody alive would have. It makes no step of its own, its hand never shakes, it
 * can keep up with anyone running or turning, and the radio doesn't care for it. That and its heart are all there is to tell it by.
 */
export class Hand {
  private until: number;
  private isFound = false;
  /** Its hand needn't look like a child's any more. */
  isGripping = false;
  private readonly spin = new Spin();
  private hasKeptHold = false;
  private isOver = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    this.until = world.clock.time + HOLDS_FOR;
    ghost.halt();
    world.heart.frighten(0.1);
    world.calling.noteHand();
  }

  /** False once it has let go. */
  update(dt: number) {
    const { clock, lost, player } = this.world;
    if (this.isOver) return false;
    if (this.spin.update(dt, player.camera.rotation.y)) this.keepHold();
    const at = behind(this.world);
    this.ghost.position.set(at.x, 0, at.z);
    if (player.hiding || player.isOut || lost.isOn) {
      this.letGo();
      return false;
    }
    // Out of the door, it's going wherever they are.
    if (clock.time < this.until || !this.world.isIndoors(player.position)) return true;
    this.letGo();
    this.ghost.breathe();
    return false;
  }

  /** They've spun round, and there's nobody there. Anybody else would have let go. */
  private keepHold() {
    if (this.hasKeptHold) return;
    this.hasKeptHold = true;
    const text = vary("note kept hold", ["I turned round. There's nobody there, and it's still holding on", "There was nobody behind me. The hand never let go"]);
    this.world.notebook.addOnceOver({ text, kind: "hand", room: this.world.player.room.name, weight: Infinity }, { after: 0.6 });
    this.world.heart.frighten(0.3);
  }

  /** They've been told what it isn't. It knows. */
  found() {
    const { audio, clock, heart, hold, player } = this.world;
    if (this.isFound) return;
    this.isFound = true;
    this.until = clock.time + GRIPS_FOR;
    clock.after(REACTS_IN, () => {
      if (this.isOver) return;
      this.isGripping = true;
      player.flicker.start(0.5, 1.4);
      const at = new Vector3(this.ghost.position.x, 1.2, this.ghost.position.z);
      audio.whisper(at);
      clock.after(1.1, () => audio.breath(at, false));
      heart.frighten(0.6);
      hold.add("found");
      this.world.notebook.addOnceOver({ text: vary("note grip", ["It's holding on tighter", "The hand closed. It isn't a small hand", "It didn't let go. It took hold with the other one"]), kind: "hand", room: player.room.name, weight: 3 }, { after: 0.8 });
    });
  }

  /** "Stay where you are." Found out or not, it does as it's told, once. */
  sendAway() {
    this.letGo();
    this.ghost.agitation = Math.min(1, this.ghost.agitation + WORKED_UP);
    this.ghost.hand = null;
    this.ghost.breathe();
  }

  letGo() {
    const { notebook, player } = this.world;
    // Told to stay, or read over, after it had already let go: it's only noted once.
    if (this.isOver) return;
    this.isOver = true;
    notebook.addOnceOver({ text: vary("note let go", ["The hand let go", "They've let go of my coat", "There's nobody holding on any more"]), kind: "hand", room: player.room.name, weight: Infinity }, { after: 0.3 });
  }

  /** The visit is over: nothing more comes of it, and nothing is noted. */
  drop() {
    this.isOver = true;
  }
}

/** Whoever has hold of the player's coat, and seeing them out of the house. */
export class Leading {
  /** What isn't alive came out with them. */
  hasFollowed = false;
  /** Whoever dispatch has listened to already. */
  private counted: Child | Hand | null = null;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  private get led() {
    const { child } = this.world;
    return child?.isFollowing ? child : this.ghost.hand;
  }

  get isLeading() {
    return this.led !== null;
  }

  private get isAtDoor() {
    const { frontDoor, player } = this.world;
    return Vector3.Distance(frontDoor.center, player.position) < BY_DOOR;
  }

  /**
   * At the front door, right by the car, dispatch can hear how many hearts there are. True if it isn't to open yet. With the
   * radio off, or nobody at it, they're on their own.
   */
  atDoor() {
    const { child, clock, frontDoor, walkie } = this.world;
    const { led } = this;
    if (!led || led === this.counted || walkie.isOff || walkie.isAway) return false;
    if (!walkie.isFree) {
      clock.after(AGAIN, () => this.isAtDoor && this.atDoor());
      return true;
    }
    this.counted = led;
    const isLiving = led === child;
    walkie.say({
      line: isLiving ? walkie.dispatch.twoHearts() : walkie.dispatch.oneHeart(),
      isClear: true,
      linger: 2,
      ended: () => {
        this.world.calling.keep(isLiving ? "At the door, dispatch counted two hearts." : "At the door, dispatch counted one heart.");
        if (led !== this.led) return;
        if (led instanceof Hand) led.found();
        else frontDoor.letOut();
      },
    });
    return true;
  }

  /** It has no need to pass for a child any more. */
  show() {
    if (this.ghost.hand) this.ghost.hand.isGripping = true;
  }

  /** They're out, and so is whoever had hold of them. */
  cameOut() {
    const { child } = this.world;
    if (child?.isFollowing) child.isOut = true;
    else if (this.ghost.hand) this.hasFollowed = true;
  }
}
