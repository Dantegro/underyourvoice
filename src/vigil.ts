import { Vector3 } from "./babylon";
import { FROM_GROUND, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { Happening } from "./past";
import { recall, remember } from "./storage";
import { isRoadside } from "./site";
import { vary, the } from "./vary";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** Metres per second, in no hurry, and how far apart its steps are. */
const SPEED = 0.85;
const STEP = 0.7;
/** Seconds it stands there, and between one sound of it and the next. */
const STANDS = [10, 15];
const SOUNDS = [3.2, 5];
/** Seconds to come and go. */
const FADES = 0.7;
const FIRM = 0.75;
const BOWED = 0.55;
/** Seconds it looks back for, once it knows. */
const LOOKS = 0.85;
const NECK = 1.2;
/** Seconds it takes to raise its head and look around. */
const RAISES = 0.25;
/** Seconds since it was last seen that they'd still know which room it went into. */
const FOLLOWED = 2.5;

/** What's heard of it there, which is what happened. */
const SOUND: Record<Happening, (world: World, at: Vector3) => void> = {
  fire: ({ audio }, at) => audio.surge(at, 0.8),
  drowned: ({ audio, clock }, at) => [0, 0.5, 1.3].forEach((s) => clock.after(s, () => audio.drip(at))),
  "shut away": ({ audio }, at) => audio.scratch(at),
  vanished: ({ audio }, at) => audio.whisper(at),
  killed: ({ audio }, at) => audio.bodyFall(at),
  left: ({ audio }, at) => audio.rock(at, 1),
};

/** Seconds into its standing that it may say something to itself, and how often it does, with somebody hidden and quiet. */
const SPEAKS = 0.6;
/**
 * What it says to itself when it thinks the house is empty: why it's still here, and now and then what happened, in its own
 * whisper and not the voice it does for them. Evidence, like what the child says, and only for whoever hid and kept still.
 */
const UNGUARDED: Record<Ghost["haunting"]["name"], string[]> = {
  grieving: ["...I was right here. I was right here, and I didn't...", "...every night. Every night it happens again...", "...if I'd only come down..."],
  unaware: ["...where is everybody? It's on the table...", "...somebody's been moving my things...", isRoadside ? "...why won't anybody answer me in my own place..." : "...why won't anybody answer me in my own house..."],
  unfinished: ["...it was here. It has to go back...", "...not till it's back where it belongs...", "...somebody took it. Somebody took it from here..."],
  spiteful: ["...nobody saw. Nobody will ever know...", "...it was their own fault...", "...let somebody else sign for it..."],
};
const HAPPENED: Record<Happening, string> = {
  fire: "...the smoke. I can't see for the smoke...",
  drowned: "...so cold. Why is it so cold...",
  "shut away": "...let me out. Somebody let me out...",
  vanished: "...where did they go? They were just here...",
  killed: "...so much of it. All over the floor...",
  left: "...they're not coming back. Nobody's coming back...",
};
/** Once ever, the first one they hid from and never went to see: a line in the case file, in their hand. */
export const WONDER = "wonder";

/**
 * It thinks nobody's there. It goes to where it happened, by itself, and stands there with its head down. Whoever's hidden
 * where they can see can tell which way it went. A light, a noise or their coming out, and it knows.
 */
export class Vigil implements Glimpse {
  /** Made out as one of those is, by its outline. */
  readonly kind = "loom";
  seenFor = 0;
  /** They saw where it went. */
  wasFollowed = false;
  private age = 0;
  private walked = 0;
  private stood = 0;
  private wasThere = false;
  private readonly stands = between(STANDS);
  private nextSound = 1;
  private lastSeen = -Infinity;
  private gone = 0;
  private lookedBack: number | null = null;
  private hasSpoken = false;

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
    private path: Vector3[],
  ) {
    figure.root.position.copyFrom(ghost.position);
    figure.pose(0, 0, 0, BOWED);
    figure.show({ tail: FROM_GROUND, firm: FIRM });
    figure.fade(0);
    figure.eyesOpen = 0;
  }

  get room(): Room {
    return this.ghost.room;
  }

  get head() {
    return this.figure.head;
  }

  /** It was startled, and not only done. */
  get wasDisturbed() {
    return this.lookedBack !== null;
  }

  disturb() {
    this.lookedBack ??= 0;
  }

  /** Any of it's on screen, with a lamp on it. Through a gap, that's as good a look as there is. */
  private get isWatched() {
    const { player } = this.world;
    const low = this.ghost.position.add(new Vector3(0, 0.2, 0));
    return this.room.shining > 0 && (player.canSee(this.head) || player.canSee(low));
  }

  update(dt: number) {
    const { figure, ghost, world } = this;
    const { player } = world;
    this.age += dt;
    if (this.isWatched) {
      this.seenFor += dt;
      this.lastSeen = this.age;
    }
    const isThere = this.room === world.past.place;
    if (isThere && !this.wasThere && this.age - this.lastSeen < FOLLOWED) this.wasFollowed = true;
    this.wasThere = isThere;
    const isLit = player.flashlight.intensity > 0 && player.hasLineOfSight(this.head);
    if (!player.hiding || isLit) this.disturb();
    if (this.lookedBack !== null) {
      this.lookedBack += dt;
      const toThem = Math.atan2(player.position.x - ghost.position.x, player.position.z - ghost.position.z) - figure.root.rotation.y;
      const turn = Math.atan2(Math.sin(toThem), Math.cos(toThem));
      const raised = Math.min(1, this.lookedBack / RAISES);
      figure.pose(0, 0, Math.max(-NECK, Math.min(NECK, turn)) * raised, BOWED * (1 - raised));
      figure.eyesOpen = 1;
      if (this.lookedBack < LOOKS) return true;
      player.flicker.start(0.1, 0.4);
      if (this.room.lit) this.room.flicker.start(0.1, 0.4);
      return this.end();
    }
    if (this.path.length > 0) this.walk(dt);
    else this.stand(dt);
    const ends = this.stood > this.stands;
    if (ends) this.gone += dt;
    figure.fade(Math.max(0, Math.min(1, this.age / FADES) - this.gone / FADES));
    return this.gone < FADES || this.end();
  }

  stop() {
    this.figure.hide();
  }

  private walk(dt: number) {
    const { figure, ghost, world } = this;
    const to = this.path[0].subtract(ghost.position);
    const step = SPEED * dt;
    if (to.length() <= step) {
      ghost.position.copyFrom(this.path[0]);
      this.path.shift();
    } else {
      figure.face(to);
      ghost.position.addInPlace(to.normalize().scaleInPlace(step));
    }
    figure.root.position.copyFrom(ghost.position);
    ghost.openDoors();
    this.walked += step;
    if (this.walked < STEP) return;
    this.walked = 0;
    world.audio.ghostStep(ghost.position);
  }

  private stand(dt: number) {
    const { ghost, world } = this;
    this.stood += dt;
    if (this.age - this.lastSeen < 0.5) this.wasFollowed = true;
    this.nextSound -= dt;
    if (this.nextSound > 0 || this.stood > this.stands - 2) return;
    this.nextSound = between(SOUNDS);
    if (!this.hasSpoken && this.mayTalk()) return this.talk();
    SOUND[world.past.happening](world, ghost.head);
  }

  /** Somebody's hidden and keeping still: it's alone, as far as it knows. */
  private mayTalk() {
    const { player, heart } = this.world;
    return player.hiding?.isIn === true && !heart.isScared && Math.random() < SPEAKS;
  }

  private talk() {
    const { world, ghost } = this;
    this.hasSpoken = true;
    const line = Math.random() < 0.35 ? HAPPENED[world.past.happening] : vary(`unguarded ${ghost.haunting.name}`, UNGUARDED[ghost.haunting.name]);
    const at = ghost.head;
    world.audio.whisper(at, line);
    if (!world.canHear(at, 0.5, false)) return;
    const said = line.replace(/^\.+|\.+$/g, "");
    const text = vary("note unguarded", [`It said something to itself in ${the(this.room.name)}: "${said}"`, `I heard it, by itself: "${said}"`, `It didn't know I was there. "${said}," it said`]);
    world.notebook.addOnceOver({ text, kind: "voice", room: this.room.name, weight: 2 }, { after: 1 });
  }

  private end() {
    this.figure.hide();
    // They hid from it and never saw where it went, nor had it turn on them. The first time ever, the case file wonders.
    if (!this.wasFollowed && this.lookedBack === null && recall<string[]>(WONDER, []).length === 0) remember(WONDER, ["due"]);
    return false;
  }
}
