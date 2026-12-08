import { Vector3 } from "./babylon";
import { controls } from "./controls";
import type { Player } from "./player";
import type { World } from "./world";

/**
 * Their legs going (2026-12-08). People who've had something happen to them in a house say their legs went: they sat down
 * hard, or found themselves on the floor pushing away from it with their heels, without deciding to. So the worst frights,
 * on top of being frightened already, now and then put them down: to their knees, or onto their back. On their back they can
 * push themselves along the floor with their heels, back the way they came (S) or toward their feet (W), looking down their
 * own body at what they're getting away from. Getting up takes a moment, and frightened enough, the legs go again halfway.
 *
 * It's never a mechanic to use: nothing is safer down there. It costs time and sight, and the house hears it.
 */
export type Fall = "knees" | "back";

/** How far the eyes come down: to kneeling, slumped, and to lying propped on the elbows. */
const LOWERED: Record<Fall, number> = { knees: 0.74, back: 1.24 };
/** Seconds to go down: the knees just give; backwards there's a step back first, then the floor. */
const FALLS: Record<Fall, number> = { knees: 0.5, back: 0.82 };
/** The share of a backward fall that's the stagger before it. */
const STAGGER = 0.3;
/** Seconds to get up, from each, and how far a failed try gets before the legs go again. */
const RISES: Record<Fall, number> = { knees: 1.05, back: 1.9 };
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
 * Smaller than going down (2026-12-08): the head jerking back at a fright, a run stopped dead by a wall, a foot catching when
 * they run frightened. Each is a jolt to the view, a spring this stiff, and a share of their speed lost for a moment.
 */
const STIFF = 180;
const DAMPED = 0.7;
/** Metres a second a run has to be going to hit anything hard, and the most a wall may leave of it. */
const HIT_FROM = 2.4;
const STOPPED = 0.3;
/** Running into something with nerves this bad, and how often it puts them on their back. */
const HIT_SHAKY = 0.55;
const HIT_FALLS = 0.4;
/** Running this frightened, seconds on average between a foot catching, at the worst; and how often the worst puts them down. */
const STUMBLE_FROM = 0.6;
const STUMBLES_EVERY = 16;
const STUMBLE_FALLS = 0.15;
/** Seconds after one before another. */
const JOLTS_AGAIN = 1.5;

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
  private wentBack = false;
  /** A jolt to the view, eased back by a spring: added while drawing as `pitch` and `roll` are. */
  kickPitch = 0;
  kickRoll = 0;
  private kickPitchSpeed = 0;
  private kickRollSpeed = 0;
  /** The share of their speed they have, after a stumble or a wall. */
  stride = 1;
  private wasPace = 0;
  private lastJolt = -Infinity;
  /** The camera met something other than the floor since the last `moved`: a long frame slows the pace as much as a wall does. */
  private bumped = false;

  /** Their own player, not `world.player`, which is somebody else's stand-in while the ghost is after a guest (`pursuit.ts`). */
  constructor(
    private world: World,
    private player: Player,
  ) {
    player.camera.onCollide = (mesh) => {
      if (!FLOORS.has(mesh.name)) this.bumped = true;
    };
  }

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

  /** A fright, `scare` as much as it added: does it put them down? `from` is where it was, if anywhere. */
  frightened(scare: number, fright: number, from: Vector3 | null) {
    const { world, player } = this;
    const { clock } = world;
    this.flinch(scare);
    if (this.isActive || scare < LEAST_SCARE || fright < ALREADY) return;
    if (!player.isActive || player.isOut || player.hiding || player.peeping || world.finds.isReading) return;
    const inside = player.enteredAt !== null && clock.time - player.enteredAt > NOT_BEFORE;
    if (!inside || !world.isIndoors(player.position) || clock.time - this.lastFell < AGAIN_AFTER) return;
    const chance = MOST_CHANCE * Math.min(1, (fright - ALREADY) / 0.4) * Math.min(1, (scare - LEAST_SCARE) / 0.45) * (0.6 + 0.2 * world.hold.stage);
    if (Math.random() >= chance) return;
    const ahead = from && Vector3.Distance(from, player.position) < RECOILS_WITHIN && player.isFacing(from, 0.3);
    this.fall(ahead || player.sprinting || Math.random() < BACK_ANYWAY ? "back" : "knees");
  }

  /** Down they go. */
  fall(kind: Fall) {
    const { world, player } = this;
    const { clock } = world;
    this.kind = kind;
    this.phase = "falling";
    this.time = 0;
    this.downFor = 0;
    this.lastFell = clock.time;
    this.heading = player.camera.rotation.y;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.wentBack = false;
    player.fellDown();
  }

  /** Back on their feet at once, as when they're taken or come around somewhere else. */
  reset() {
    this.kind = null;
    this.phase = null;
    this.share = this.roll = this.pitch = this.pushing = 0;
    this.kickPitch = this.kickRoll = this.kickPitchSpeed = this.kickRollSpeed = 0;
    this.stride = 1;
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
      return t * t;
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
    } else {
      this.roll = side * 0.12 * Math.sin(t * Math.PI);
      this.pitch = 0.22 * t * t;
    }
    // Looking down their body once they're there.
    if (kind === "back" && t > 0.85 && !this.wentBack) {
      this.wentBack = true;
      const { camera } = this.player;
      camera.rotation.x = Math.max(camera.rotation.x, 0.28);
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
    return new Vector3(Math.sin(this.heading) * speed * dt, 0, Math.cos(this.heading) * speed * dt);
  }

  /** The head jerks back and a half step is lost, as much as the fright was. Not a hiding place's or a reading's: nothing shows. */
  private flinch(scare: number) {
    const { player } = this;
    const s = Math.min(1, scare / 0.5);
    if (s < 0.2 || this.phase === "down" || player.hiding || player.peeping || player.isOut) return;
    this.kick(-1.8 * s, (Math.random() < 0.5 ? -1 : 1) * 0.9 * s);
    this.stride = Math.min(this.stride, 1 - 0.6 * s);
  }

  private kick(pitch: number, roll: number) {
    this.kickPitchSpeed += pitch;
    this.kickRollSpeed += roll;
  }

  private settle(dt: number) {
    const k = Math.min(dt, 0.05);
    const damping = 2 * DAMPED * Math.sqrt(STIFF);
    this.kickPitchSpeed += (-STIFF * this.kickPitch - damping * this.kickPitchSpeed) * k;
    this.kickRollSpeed += (-STIFF * this.kickRoll - damping * this.kickRollSpeed) * k;
    this.kickPitch += this.kickPitchSpeed * k;
    this.kickRoll += this.kickRollSpeed * k;
    this.stride += (1 - this.stride) * (1 - Math.exp(-dt * 2.5));
  }

  /**
   * How fast they went this frame, metres a second, or less than nought when they were put somewhere. A run stopped dead while
   * still going for it is a wall, a door or furniture met at full tilt; a run with the nerves gone may catch a foot.
   */
  moved(pace: number, dt: number) {
    const { player, world } = this;
    const was = this.wasPace;
    const bumped = this.bumped;
    this.wasPace = Math.max(0, pace);
    this.bumped = false;
    if (pace < 0 || this.isActive || !player.sprinting || player.hiding || player.peeping || player.isOut) return;
    if (world.clock.time - this.lastJolt < JOLTS_AGAIN) return;
    if (bumped && was > HIT_FROM && pace < was * STOPPED && controls.isHeld("forward")) this.hit(was);
    else if (pace > HIT_FROM) {
      const nerves = world.heart.intensity;
      if (nerves > STUMBLE_FROM && Math.random() < ((dt / STUMBLES_EVERY) * (nerves - STUMBLE_FROM)) / (1 - STUMBLE_FROM)) this.stumble(nerves);
    }
  }

  /** Into a wall at a run: the head snaps back, the light jumps, it's heard through the house. Badly frightened, the legs go. */
  private hit(speed: number) {
    const { player, world } = this;
    const { audio } = world;
    this.lastJolt = world.clock.time;
    const hard = Math.min(1, speed / 3.5);
    const yaw = player.camera.rotation.y;
    const at = new Vector3(player.position.x + Math.sin(yaw) * 0.35, player.camera.position.y - 0.4, player.position.z + Math.cos(yaw) * 0.35);
    audio.doorThud(at, 0.6 + 0.4 * hard);
    audio.rustle(at);
    audio.gasp(0.4 + 0.3 * hard);
    world.makeNoise(player.position, 0.45 * hard);
    if (player.flashlightOn && player.flicker.level === 1) player.flicker.start(0.2 + 0.2 * hard, Math.random() < 0.3 ? 0.25 : 0);
    this.kick(-4.4 * hard, (Math.random() < 0.5 ? -1 : 1) * 2.4 * hard);
    this.stride = 0.1;
    player.sprinting = false;
    if (world.heart.intensity > HIT_SHAKY && Math.random() < HIT_FALLS && this.mayFall()) this.fall("back");
  }

  /** A foot catches running frightened: pitched forward a step, a scrape, the run broken. Now and then it's the knees. */
  private stumble(nerves: number) {
    const { player, world } = this;
    this.lastJolt = world.clock.time;
    world.audio.footstep(1.7, false);
    world.audio.gasp(0.3);
    world.makeNoise(player.position, 0.3);
    this.kick(3.2, (Math.random() < 0.5 ? -1 : 1) * 1.6);
    this.stride = 0.35;
    if (nerves > 0.9 && Math.random() < STUMBLE_FALLS && this.mayFall()) this.fall("knees");
  }

  /** Indoors, a while in, and not just after the last time. */
  private mayFall() {
    const { player, world } = this;
    const { clock } = world;
    return player.enteredAt !== null && clock.time - player.enteredAt > NOT_BEFORE && world.isIndoors(player.position) && clock.time - this.lastFell > AGAIN_AFTER;
  }

  private scuff() {
    const { player } = this;
    const { audio } = this.world;
    audio.footstep(0.55, true);
    audio.rustle(new Vector3(player.position.x, player.floor + 0.1, player.position.z));
    this.world.makeNoise(player.position, 0.06);
  }
}

/** What the camera stands on, which it meets all the time. */
const FLOORS = new Set(["floor", "ground", "porch"]);

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
