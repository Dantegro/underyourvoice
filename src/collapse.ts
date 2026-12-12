import { firstMet } from "./acoustics";
import { Ray, Vector3, type AbstractMesh } from "./babylon";
import { controls } from "./controls";
import type { Player } from "./player";
import type { World } from "./world";

/**
 * Their legs going (2026-12-08). People who've had something happen to them in a house say their legs went: they sat down
 * hard, or found themselves on the floor pushing away from it with their heels, without deciding to. So the worst frights,
 * on top of being frightened already, now and then put them down: to their knees, or onto their back. On their back they can
 * push themselves along the floor with their heels, back the way they came (S) or toward their feet (W), looking down their
 * own body at what they're getting away from. Backed into a wall, they slide down it and sit. Getting up takes a moment, and
 * frightened enough, the legs go again halfway. Twice a visit at most, not counting being taken: it's an event, not a habit.
 *
 * It's never a mechanic to use: nothing is safer down there. It costs time and sight, and the house hears it.
 */
export type Fall = "knees" | "back" | "wall";

/** How far the eyes come down: to kneeling, to lying propped on the elbows, and to sitting against a wall. */
const LOWERED: Record<Fall, number> = { knees: 0.74, back: 1.24, wall: 0.98 };
/** Seconds to go down: the knees just give; backwards there's a step back first, then the floor; down a wall, a slide. */
const FALLS: Record<Fall, number> = { knees: 0.5, back: 0.82, wall: 0.7 };
/** The share of a backward fall that's the stagger before it. */
const STAGGER = 0.3;
/** Seconds to get up, from each, and how far a failed try gets before the legs go again. */
const RISES: Record<Fall, number> = { knees: 1.05, back: 1.9, wall: 1.35 };
const FAILS_AT = 0.42;
/** Frightened at least this much, a try at getting up may fail, this often. */
const SHAKY = 0.72;
const FAILS = 0.4;
/** Seconds down before they may try, and before they get up of themselves (the scripts' bots never press anything). */
const DOWN_AT_LEAST = 1.4;
const GETS_UP_ANYWAY = 14;

/** How much a fright has to be to put them down, how frightened they have to be already, and the most it ever is. */
const LEAST_SCARE = 0.32;
const ALREADY = 0.68;
const MOST_CHANCE = 0.55;
/** Seconds after one before another can happen, and the first not before this long in the house. */
const AGAIN_AFTER = 110;
const NOT_BEFORE = 90;
/** Something this near in front of them puts them on their back, backing off it; otherwise the knees, mostly. */
const RECOILS_WITHIN = 5;
const BACK_ANYWAY = 0.35;

/** Pushing along on their back: metres a second at the height of a push, away and toward their feet, and pushes a second. */
const AWAY = 0.62;
const TOWARD = 0.36;
const PUSHES = 0.95;
/** Radians a second the body comes round to where they look, lying down. */
const COMES_ROUND = 1.6;

/**
 * What the body does at the ghost (2026-12-08). Only at it: something of it seen, a catch, a fright right by them, or a lesser
 * one when they're on edge already. Never at a phone ringing or a thing picked up: a body that jumps at everything is a camera
 * that jerks, and that's sickening, not frightening. The view is never turned for them: the light jerks or drops in the hand,
 * the body steps back, and only when it has hold of them is the head drawn round, slowly, against them.
 */
/** Most falls in a visit, a catch that takes them aside. */
const FALLS_A_VISIT = 2;
/** Metres a fright has to be from them to be right by them, and how big then, and seen; on edge, the lesser, and how on edge. */
const BY_THEM = 6;
const BIG_BY = 0.45;
const BIG_SEEN = 0.3;
const LESSER_BY = 0.25;
const LESSER_SEEN = 0.15;
const ON_EDGE = 0.65;
/** Seconds between one reaction and the next. */
const REACTS_AGAIN = 4;
/** The light in the hand: a quick spring for a jerk, a loose one for a fumble. */
const JERK = { stiff: 220, damped: 0.55 };
const FUMBLE = { stiff: 26, damped: 0.45 };
/** Stepping back: metres, least and most, and metres a second to start; sitting down against a wall that's this near behind, this often. */
const STAGGERS = [0.3, 0.6];
const STAGGER_SPEED = 2.4;
const WALL_BEHIND = 0.5;
const SITS = 0.6;
/** Metres short of where the wall was found that meeting something is meeting the wall. */
const AT_WALL = 0.15;
/** Held: how fast the head is drawn round to its face, and how much of the mouse is still theirs at the hardest hold. */
const DRAWN = 3.2;
const THEIRS = 0.3;
/** Seconds their hands shake after it lets go. */
const SHAKES_AFTER = 3.5;
/** Let go of, how often it's the knees anyway. */
const SPARED_KNEES = 0.25;

/**
 * Had hold of by the wrist, or the ankle (`den.ts`): how far the light is pulled toward it, aside and down, how much of their
 * walking is left, and how fast the hand is taken and comes back.
 */
const PULLS = [0.5, 0.85];
const PULLS_DOWN = { wrist: 0.15, ankle: 0.55 };
const ANKLE_ASIDE = 0.35;
const HELD_BACK = [0.45, 0.1];
/** Metres they're pulled toward it, gently and hard. */
const PULLED_IN = [0.1, 0.22];
const PULL_COMES = 14;
const PULL_GOES = 6;
const SHAKES_AFTER_TUG = 2.5;

/** A spring for the light in the hand: hit it, and it swings back to nothing. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(private readonly how: { stiff: number; damped: number }) {}
  hit(by: number) {
    this.speed += by;
  }
  step(dt: number) {
    const { stiff, damped } = this.how;
    for (let left = dt; left > 0; left -= 0.016) {
      const k = Math.min(left, 0.016);
      this.speed += (-stiff * this.value - 2 * damped * Math.sqrt(stiff) * this.speed) * k;
      this.value += this.speed * k;
    }
  }
}

export class Collapse {
  /** What they've gone down to, or null standing. */
  kind: Fall | null = null;
  phase: "falling" | "down" | "rising" | null = null;
  /** 0..1 of the way down, as the body is posed. */
  share = 0;
  /** Which way the body lies, the yaw of its feet. */
  heading = 0;
  /** Where the heels are in a push, radians, and how much they're pushing, eased, 0..1. */
  push = 0;
  pushing = 0;
  /** The view's own tumble: added while drawing (`ViewMotion`), in radians. */
  roll = 0;
  pitch = 0;
  private time = 0;
  private downFor = 0;
  private lastFell = -Infinity;
  private side = 1;
  /** This try at getting up will fail. */
  private willFail = false;
  /** Where they were looking as the head began to come forward, going down on their back, or null before then. */
  private backFrom: number | null = null;
  /** The light thrown off where it's aimed in the hand: quick jerks, and a fumble, each aside and down. */
  private readonly jerk = [new Spring(JERK), new Spring(JERK)];
  private readonly fumbled = [new Spring(FUMBLE), new Spring(FUMBLE)];
  /** The share of their walking they have: none held, less for a moment after a jerk. */
  stride = 1;
  private lastReacted = -Infinity;
  /** Times they've gone down this visit (`FALLS_A_VISIT`), kept across a quit (`kept.ts`). */
  falls = 0;
  /** Stepping back: metres left, how fast, which way, and whether it ends sitting against the wall. */
  private staggerLeft = 0;
  private staggerSpeed = 0;
  private readonly staggerWay = new Vector3();
  private sitsAfter = false;
  private shakes = 0;
  /** Held by it, 0..1, eased; what it holds them by; and their mouse's own speed, to give back. */
  held = 0;
  private holder: { face: () => Vector3 | null; grip: number } | null = null;
  private grip = 0;
  /** What has them by the wrist or the ankle: which side it's on, seconds left, how hard, and where from. */
  private tugged: { side: number; left: number; hard: number; low: boolean; drops: boolean; from: Vector3 } | null = null;
  private readonly pull = [0, 0];
  private sensibility = 0;
  /** What the hold last set it to: found otherwise, it was changed in the settings meanwhile, and that's theirs now. */
  private sensibilitySet = 0;
  /** Some of the ghost can be seen just now (`main.ts`). */
  figureSeen: () => boolean = () => false;

  /** Their own player, not `world.player`, which is somebody else's stand-in while the ghost is after a guest (`pursuit.ts`). */
  constructor(
    private world: World,
    private player: Player,
  ) {}

  /** Down, or on the way down or up. */
  get isActive() {
    return this.phase !== null;
  }

  /** On their back and able to push along. */
  get canCrawl() {
    return this.phase === "down" && this.kind === "back";
  }

  /** How far the eyes are down from standing. */
  get lowering() {
    return this.kind ? LOWERED[this.kind] * this.eyesDown() : 0;
  }

  get prompt() {
    if (this.phase !== "down" || this.downFor < DOWN_AT_LEAST) return "";
    return `[${controls.label("crouch")}] Get up${this.kind === "back" ? `   [${controls.label("forward")}/${controls.label("back")}] Push along` : ""}`;
  }

  /** The light's aim thrown off in the hand, radians aside and down (`Player.aimFlashlight`). */
  get lightAside() {
    return this.jerk[0].value + this.fumbled[0].value + this.pull[0];
  }
  get lightDown() {
    return this.jerk[1].value + this.fumbled[1].value + this.pull[1];
  }

  /**
   * A fright, `scare` as much as it added, `from` where it was if anywhere. Only the ghost's are anything to the body: seen, or
   * right by them, or less of either when they're on edge. The biggest may put them down; the rest are a step back, the light
   * nearly dropped, or a jerk of the hand.
   */
  frightened(scare: number, fright: number, from: Vector3 | null) {
    const { world, player } = this;
    const { clock } = world;
    if (this.holder || this.tugged || this.isActive || !player.isActive || player.isOut || player.hiding || player.peeping || world.finds.isReading) return;
    const seen = this.figureSeen();
    const by = from !== null && Vector3.Distance(from, player.position) < BY_THEM;
    const big = (seen && scare >= BIG_SEEN) || (by && scare >= BIG_BY);
    const lesser = ((seen && scare >= LESSER_SEEN) || (by && scare >= LESSER_BY)) && world.heart.intensity > ON_EDGE;
    if ((!big && !lesser) || clock.time - this.lastReacted < REACTS_AGAIN) return;
    this.lastReacted = clock.time;
    if (big && scare >= LEAST_SCARE && fright >= ALREADY && this.mayFall()) {
      const chance = MOST_CHANCE * Math.min(1, (fright - ALREADY) / 0.4) * Math.min(1, (scare - LEAST_SCARE) / 0.45) * (0.6 + 0.2 * world.hold.stage);
      if (Math.random() < chance) {
        const ahead = seen || (from !== null && Vector3.Distance(from, player.position) < RECOILS_WITHIN && player.isFacing(from, 0.3));
        return this.fall((ahead && Math.random() < 0.7) || player.sprinting || Math.random() < BACK_ANYWAY ? "back" : "knees");
      }
    }
    const s = Math.min(1, scare / 0.6);
    const pick = Math.random();
    if (big && pick < 0.45) this.stagger(0.5 + 0.5 * s, from, true);
    else if (pick < (big ? 0.75 : 0.35)) this.fumble(s);
    else this.flinch(s);
  }

  /** The hand jerks the light up and aside, and half a step is lost. */
  private flinch(s: number) {
    this.jerk[0].hit(this.either() * 2.6 * s);
    this.jerk[1].hit(-4 * s);
    this.stride = Math.min(this.stride, 1 - 0.6 * s);
    this.stagger(0.15 * s, null, false);
  }

  /** The light all but dropped: it swings down to the floor and back, and stutters. */
  private fumble(s: number) {
    const { player, world } = this;
    this.fumbled[1].hit(2.6 + 2 * s);
    this.fumbled[0].hit(this.either() * (1 + s));
    this.jerk[1].hit(-1.5 * s);
    if (player.flashlightOn && player.flicker.level === 1) player.flicker.start(0.3, Math.random() < 0.4 ? 0.2 : 0);
    world.audio.rustle(new Vector3(player.position.x, player.camera.position.y - 0.5, player.position.z));
    world.audio.gasp(0.35 * s);
  }

  /**
   * Backing off it: a step or two away from `from`, or back from where they look. `canSit`, a wall close behind may take them
   * down it to sitting.
   */
  private stagger(s: number, from: Vector3 | null, canSit: boolean) {
    const { player, world } = this;
    const away = from ? player.position.subtract(from) : player.forward.scale(-1);
    away.y = 0;
    if (away.lengthSquared() < 1e-4) away.copyFrom(player.forward.scale(-1));
    away.y = 0;
    away.normalize();
    let metres = STAGGERS[0] + (STAGGERS[1] - STAGGERS[0]) * s;
    if (s >= 0.5) {
      // Each foot as it goes back.
      world.audio.footstep(1.1, false);
      world.clock.after(0.28, () => this.staggerLeft > 0 && world.audio.footstep(0.9, false));
      world.audio.gasp(0.5 * s);
    }
    this.sitsAfter = false;
    if (canSit) {
      const hip = new Vector3(player.position.x, player.floor + 0.6, player.position.z);
      const wall = firstMet(new Ray(hip, away, metres + WALL_BEHIND), world.solid, (m) => m.checkCollisions);
      if (wall && Math.random() < SITS && this.mayFall()) {
        metres = Math.max(0.05, wall.distance - 0.32);
        this.sitsAfter = true;
      }
    }
    this.staggerWay.copyFrom(away);
    this.staggerLeft = metres;
    this.staggerSpeed = STAGGER_SPEED * (0.5 + 0.5 * s);
    this.jerk[1].hit(-2.5 * s);
    this.jerk[0].hit(this.either() * 1.5 * s);
  }

  /** Where stepping back takes them this frame, in metres along the floor. */
  shoved(dt: number) {
    if (this.staggerLeft <= 0) return Vector3.Zero();
    const step = Math.min(this.staggerLeft, this.staggerSpeed * dt);
    // Backed into something, they stop against it: pushed on, the collision box climbs onto it. Only the wall they were going
    // to sit against, met where it was found, takes them down it: furniture before it just stops them.
    if (!this.isClear(this.staggerWay, step)) {
      const { player, world } = this;
      if (this.staggerSpeed > 1) world.audio.rock(new Vector3(player.position.x, player.floor + 0.5, player.position.z).addInPlace(this.staggerWay.scale(0.3)), 0.5);
      const atWall = this.sitsAfter && this.staggerLeft - step < AT_WALL;
      this.staggerLeft = 0;
      this.sitsAfter = false;
      if (atWall) this.sitAgainstWall();
      return Vector3.Zero();
    }
    this.staggerLeft -= step;
    this.staggerSpeed = Math.max(0.5, this.staggerSpeed * Math.exp(-dt * 2.5));
    if (this.staggerLeft <= 0 && this.sitsAfter) {
      this.sitsAfter = false;
      this.sitAgainstWall();
    }
    return this.staggerWay.scale(step);
  }

  private sitAgainstWall() {
    this.fall("wall");
    // Facing out from the wall they've come to.
    this.heading = Math.atan2(-this.staggerWay.x, -this.staggerWay.z);
  }

  /**
   * It has hold of them (`Caught`, `search.ts`): their legs won't go, their head is drawn round to `face`, harder the more `grip`,
   * and their hands shake. `back`, metres it shoves them. Only their own game's player: a guest's stand-in isn't looked through.
   */
  seize(face: () => Vector3 | null, grip: number, back: number) {
    const { player, world } = this;
    if (player.camera !== world.scene.activeCamera || player.isOut) return;
    if (this.sensibility === 0) this.sensibility = this.sensibilitySet = player.camera.angularSensibility;
    this.holder = { face, grip };
    this.grip = grip;
    world.audio.gasp(0.45);
    this.jerk[1].hit(-3);
    if (back > 0 && !player.hiding && !player.peeping && !this.isActive) {
      const f = face();
      this.stagger(1, f ? new Vector3(f.x, 0, f.z) : null, false);
      this.staggerLeft = back;
      this.staggerSpeed = STAGGER_SPEED * 1.3;
    }
  }

  /**
   * It lets go. `taken`, they're going under (`lostTime.ts`), and the legs go as it goes dark, their own body the last thing they
   * see; otherwise it's let them be, and they stagger back from where it was with their hands shaking, now and then to their knees.
   */
  release(taken: boolean, back: boolean) {
    if (!this.holder) return;
    const { player, world } = this;
    this.holder = null;
    if (taken) {
      if (!this.isActive && !player.hiding && !player.peeping) this.fall(back ? "back" : "knees", false);
      return;
    }
    world.audio.gasp(0.9);
    this.shakes = SHAKES_AFTER;
    // Hidden or at a peephole, nothing shows: the body is somewhere the eyes aren't.
    if (this.isActive || player.hiding || player.peeping) return;
    if (Math.random() < SPARED_KNEES && this.mayFall()) this.fall("knees");
    else this.stagger(0.6, null, true);
  }

  /**
   * Something has them by the wrist as they go by, or by the ankle from under something, at `from`, for `seconds` (`den.ts`).
   * Nothing's seen of it: the light is dragged off toward it and held there, they can hardly walk, and then it lets go, the
   * hand comes back shaking, and if it `drops` them their knees go. Their view is never turned. False if it can't have them:
   * only their own game's player, on their feet.
   */
  tug(from: Vector3, seconds: number, hard: number, low: boolean, drops: boolean) {
    const { player, world } = this;
    if (player.camera !== world.scene.activeCamera || player.isOut || !player.isActive || player.hiding || player.peeping || this.isActive || this.holder || this.tugged) return false;
    const { forward, position } = player;
    const side = Math.sign(forward.z * (from.x - position.x) - forward.x * (from.z - position.z)) || this.either();
    this.tugged = { side, left: seconds, hard, low, drops, from: from.clone() };
    // Pulled a little toward it, so it's felt with the light off too. Slow, or meeting the furniture knocks on it.
    this.staggerWay.set(from.x - position.x, 0, from.z - position.z).normalize();
    this.staggerLeft = PULLED_IN[0] + (PULLED_IN[1] - PULLED_IN[0]) * hard;
    this.staggerSpeed = 0.9;
    this.sitsAfter = false;
    world.audio.gasp(0.5);
    return true;
  }

  /** Held by the wrist or the ankle, and let go of. */
  private pulled(dt: number) {
    const t = this.tugged;
    // By the ankle, the light goes down to it more than aside.
    const [aside, down] = t ? [t.side * (PULLS[0] + (PULLS[1] - PULLS[0]) * t.hard) * (t.low ? ANKLE_ASIDE : 1), PULLS_DOWN[t.low ? "ankle" : "wrist"]] : [0, 0];
    const rate = 1 - Math.exp(-dt * (t ? PULL_COMES : PULL_GOES));
    this.pull[0] += (aside - this.pull[0]) * rate;
    this.pull[1] += (down - this.pull[1]) * rate;
    if (!t) return;
    this.stride = Math.min(this.stride, HELD_BACK[0] + (HELD_BACK[1] - HELD_BACK[0]) * t.hard);
    // Pulling against it.
    this.jerk[0].hit((Math.random() - 0.5) * 40 * dt);
    t.left -= dt;
    if (t.left > 0) return;
    this.tugged = null;
    // The hand comes back to them all at once.
    this.jerk[0].hit(-t.side * 3);
    this.jerk[1].hit(-2);
    this.shakes = Math.max(this.shakes, SHAKES_AFTER_TUG);
    this.world.audio.gasp(0.7);
    if (this.isActive || this.player.hiding || this.player.peeping) return;
    if (t.drops && this.mayFall()) this.fall("knees");
    else this.stagger(t.low ? 0.7 : 0.4, t.from, false);
  }

  private either() {
    return Math.random() < 0.5 ? -1 : 1;
  }

  /** Down they go. `counts` toward the most a visit has: not being taken, which is the ghost's doing. */
  fall(kind: Fall, counts = true) {
    const { world, player } = this;
    const { clock } = world;
    if (counts) this.falls++;
    this.staggerLeft = 0;
    this.sitsAfter = false;
    this.kind = kind;
    this.phase = "falling";
    this.time = 0;
    this.downFor = 0;
    this.lastFell = clock.time;
    this.heading = player.camera.rotation.y;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.backFrom = null;
    player.fellDown();
  }

  /** Back on their feet at once, as when they're taken or come around somewhere else. */
  reset() {
    this.kind = null;
    this.phase = null;
    this.share = this.roll = this.pitch = this.pushing = 0;
  }

  /** Put somewhere else, under or at the start: nothing of a stagger, a hold or a fall is left. */
  drop() {
    this.reset();
    this.holder = null;
    this.tugged = null;
    this.pull[0] = this.pull[1] = 0;
    this.held = 0;
    this.staggerLeft = 0;
    this.sitsAfter = false;
    this.shakes = 0;
    this.giveMouseBack();
  }

  /** They mean to get up. `anyway`, they've been down long enough, and this time they do. */
  getUp(anyway = false) {
    if (this.phase !== "down" || this.downFor < DOWN_AT_LEAST) return;
    this.phase = "rising";
    this.time = 0;
    this.willFail = !anyway && this.world.heart.intensity > SHAKY && Math.random() < FAILS;
  }

  update(dt: number) {
    this.settle(dt);
    if (!this.phase || !this.kind) return;
    const { world, player } = this;
    const { audio } = world;
    this.time += dt;
    if (this.phase === "falling") {
      const t = Math.min(1, this.time / FALLS[this.kind]);
      this.share = t;
      this.tumble(t);
      // The floor.
      if (t >= 1) {
        this.phase = "down";
        this.time = 0;
        const feet = new Vector3(player.position.x, player.floor + 0.1, player.position.z);
        audio.bodyFall(feet);
        audio.gasp(0.9);
        world.heart.frighten(0.15);
        // The flashlight knocks against the floor.
        if (player.flashlightOn) player.flicker.start(0.15, 0.35 + Math.random() * 0.4);
      }
      return;
    }
    if (this.phase === "down") {
      this.downFor += dt;
      this.share = 1;
      this.roll *= Math.exp(-dt * 2.5);
      this.pitch *= Math.exp(-dt * 2.5);
      if (this.kind === "back") this.comeRound(dt);
      if (this.downFor > GETS_UP_ANYWAY) this.getUp(true);
      return;
    }
    // Rising: kneeling first, if they were on their back, then up.
    const whole = RISES[this.kind];
    const t = Math.min(1, this.time / whole);
    if (this.willFail && t >= FAILS_AT) {
      // Halfway, the legs go again.
      this.willFail = false;
      this.phase = "down";
      this.downFor = DOWN_AT_LEAST * 0.5;
      this.share = 1;
      this.roll = this.side * 0.08;
      this.pitch = 0.1;
      audio.bodyFall(new Vector3(player.position.x, player.floor + 0.1, player.position.z));
      audio.gasp(0.6);
      return;
    }
    this.share = 1 - t;
    this.roll = this.side * 0.05 * Math.sin(t * Math.PI);
    this.pitch = -0.04 * Math.sin(t * Math.PI);
    if (t >= 1) {
      this.reset();
      player.stoodUp();
    }
  }

  /** How far down the eyes are, 0..1, as the body goes down and comes up. */
  private eyesDown() {
    if (this.phase === "falling") {
      const t = this.share;
      if (this.kind === "back") {
        // A step back, sagging a little, then the drop, as falling things do: slow, then all at once.
        if (t < STAGGER) return 0.08 * (t / STAGGER);
        const u = (t - STAGGER) / (1 - STAGGER);
        return 0.08 + 0.92 * u * u;
      }
      // Down a wall it's a slide, eased at both ends.
      return this.kind === "wall" ? smooth(t) : t * t;
    }
    if (this.phase === "rising" && this.kind === "back") {
      // To the knees first, which is most of the way, then up from there.
      const t = 1 - this.share;
      const kneeling = LOWERED.knees / LOWERED.back;
      if (t < 0.5) return 1 - (1 - kneeling) * smooth(t / 0.5);
      return kneeling * (1 - smooth((t - 0.5) / 0.5));
    }
    if (this.phase === "rising") return smooth(this.share);
    return this.share;
  }

  /** The view as they go: thrown back and to one side, the head jarring at the floor. */
  private tumble(t: number) {
    const { kind, side } = this;
    if (kind === "back") {
      const drop = Math.max(0, (t - STAGGER) / (1 - STAGGER));
      this.roll = side * (0.06 * Math.min(1, t / STAGGER) + 0.2 * Math.sin(drop * Math.PI * 0.9));
      // Head back as they go, then forward, chin down at the body.
      this.pitch = -0.34 * Math.sin(drop * Math.PI) + 0.12 * drop * drop;
    } else if (kind === "wall") {
      // The back against it, sliding: the head knocks back on it as it starts, then sinks.
      this.roll = side * 0.05 * Math.sin(t * Math.PI);
      this.pitch = -0.08 * Math.sin(Math.min(1, t * 3) * Math.PI) + 0.1 * t * t;
    } else {
      this.roll = side * 0.12 * Math.sin(t * Math.PI);
      this.pitch = 0.22 * t * t;
    }
    // Looking down their body once they're there, the head brought forward over the last of the fall: set at once, it was a cut.
    if (kind === "back" && t > 0.7) {
      const { camera } = this.player;
      this.backFrom ??= camera.rotation.x;
      const to = Math.max(this.backFrom, 0.28);
      camera.rotation.x = Math.max(camera.rotation.x, this.backFrom + (to - this.backFrom) * smooth((t - 0.7) / 0.3));
    }
  }

  /** Lying down, the body comes round slowly to where they're looking. */
  private comeRound(dt: number) {
    const { camera } = this.player;
    const off = Math.atan2(Math.sin(camera.rotation.y - this.heading), Math.cos(camera.rotation.y - this.heading));
    const by = Math.sign(off) * Math.min(Math.abs(off), COMES_ROUND * dt * Math.min(1, Math.abs(off) / 0.6));
    this.heading += by;
  }

  /**
   * Where pushing along takes them this frame, in metres along the floor: `going` is -1 back the way they came, head first,
   * to 1 toward their feet. A push of the heels at a time, so it surges and stops.
   */
  crawl(going: number, dt: number) {
    const moving = this.canCrawl && Math.abs(going) > 0.1;
    this.pushing += ((moving ? 1 : 0) - this.pushing) * (1 - Math.exp(-dt * 6));
    if (!moving) return Vector3.Zero();
    const before = this.push;
    this.push += dt * PUSHES * Math.PI * 2;
    const pulse = Math.max(0, Math.sin(this.push)) ** 1.3;
    // Each push: the boots on the boards, and cloth dragged.
    if (Math.floor(before / (Math.PI * 2)) !== Math.floor(this.push / (Math.PI * 2))) this.scuff();
    this.pitch = -0.025 * pulse * Math.sign(going);
    this.roll = 0.018 * Math.sin(this.push * 0.5);
    const speed = (going < 0 ? AWAY : TOWARD) * pulse * 1.6 * Math.sign(going);
    const way = new Vector3(Math.sin(this.heading) * Math.sign(speed), 0, Math.cos(this.heading) * Math.sign(speed));
    if (!this.isClear(way, Math.abs(speed) * dt)) return Vector3.Zero();
    return new Vector3(Math.sin(this.heading) * speed * dt, 0, Math.cos(this.heading) * speed * dt);
  }

  /** Nothing low in the way, `metres` along `way` from them and a body's width more. */
  private isClear(way: Vector3, metres: number) {
    const { player, world } = this;
    // The low furniture's barriers too, which aren't solids, and at several heights: a coffee table's top is a thin slab at 0.45, between any two.
    this.barriers ??= world.scene.meshes.filter((m) => m.name === "barrier");
    // Across the body's width as well: the collision box is as wide as the shoulders.
    const across = new Vector3(way.z, 0, -way.x);
    for (const up of [0.15, 0.3, 0.42, 0.5, 0.75])
      for (const side of [-0.26, 0, 0.26]) {
        const from = new Vector3(player.position.x, player.floor + up, player.position.z).addInPlace(across.scale(side));
        const ray = new Ray(from, way, metres + 0.34);
        if (firstMet(ray, world.solid, (m) => m.checkCollisions) || firstMet(ray, this.barriers, (m) => m.isEnabled())) return false;
      }
    return true;
  }
  private barriers: AbstractMesh[] | null = null;

  /** The light's springs, the hands shaking, and the hold on them. */
  private settle(dt: number) {
    const { player } = this;
    this.held += ((this.holder ? 1 : 0) - this.held) * (1 - Math.exp(-dt * (this.holder ? 10 : 4)));
    // Shaking: held, hard; after it's let go, less and less.
    this.shakes = Math.max(0, this.shakes - dt);
    const shake = Math.max(this.held, 0.6 * Math.min(1, this.shakes / 2));
    if (shake > 0.02) {
      this.jerk[0].hit((Math.random() - 0.5) * 120 * shake * dt);
      this.jerk[1].hit((Math.random() - 0.5) * 120 * shake * dt);
    }
    for (const s of [...this.jerk, ...this.fumbled]) s.step(dt);
    this.stride += (1 - this.stride) * (1 - Math.exp(-dt * 2.5));
    this.pulled(dt);
    // The mouse is only partly theirs, and the head is drawn to its face.
    const { camera } = player;
    if (this.sensibility) {
      // Changed in the settings meanwhile: that's their own speed now.
      if (camera.angularSensibility !== this.sensibilitySet) this.sensibility = camera.angularSensibility;
      if (!this.holder && this.held < 0.01) this.giveMouseBack();
      else camera.angularSensibility = this.sensibilitySet = this.sensibility / Math.max(0.05, 1 - (1 - THEIRS) * this.grip * this.held);
    }
    const face = this.holder?.face();
    if (face) {
      const to = face.subtract(camera.position);
      const yaw = Math.atan2(to.x, to.z);
      const pitch = -Math.atan2(to.y, Math.hypot(to.x, to.z));
      const k = 1 - Math.exp(-dt * DRAWN * this.grip * this.held);
      camera.rotation.y += Math.atan2(Math.sin(yaw - camera.rotation.y), Math.cos(yaw - camera.rotation.y)) * k;
      camera.rotation.x += (pitch - camera.rotation.x) * k;
    }
  }

  /** Their mouse all theirs again, at whatever speed is theirs now. */
  private giveMouseBack() {
    const { camera } = this.player;
    if (this.sensibility && camera.angularSensibility === this.sensibilitySet) camera.angularSensibility = this.sensibility;
    this.sensibility = this.sensibilitySet = 0;
  }

  /** The share of their walking they have just now. */
  get walking() {
    return this.stride * (1 - this.held);
  }

  /** Indoors, a while in, and not just after the last time. */
  private mayFall() {
    const { player, world } = this;
    const { clock } = world;
    return this.falls < FALLS_A_VISIT && player.enteredAt !== null && clock.time - player.enteredAt > NOT_BEFORE && world.isIndoors(player.position) && clock.time - this.lastFell > AGAIN_AFTER;
  }

  private scuff() {
    const { player } = this;
    const { audio } = this.world;
    audio.footstep(0.55, true);
    audio.rustle(new Vector3(player.position.x, player.floor + 0.1, player.position.z));
    this.world.makeNoise(player.position, 0.06);
  }
}


const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
