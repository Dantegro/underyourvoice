import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, VertexBuffer } from "./babylon";
import type { Obstacle } from "./body";
import type { DoorSpec, Room } from "./house";
import { Kit } from "./kit";
import { madeAs } from "./site";
import type { Interactable, World } from "./world";

const OPEN_ANGLE = 1.75;
const SWING_SPEED = 2.3;
const SLAM_SPEED = 14;
const EASE_SPEED = 0.13;
/** How far a slam sets the lamps on either side of it swinging. */
const SHAKES_LAMPS = 0.16;
/** Pushed open by hand, slowly, and quietly enough that the ghost doesn't hear it as it would a door opened or shut. */
const PEEK_SPEED = 0.7225;
const PEEKING_HEARD = 0.07;
const PEEK_CREAKS = 1.5;
/** A swing gathers speed over this many radians and gives it up over these, down to this share of it. A slam only gathers. */
const GATHERS = 0.3;
const EASES = 0.5;
const SLOWEST = 0.16;
const MAX_STEP = 0.05;
/** One that's flung swings freely: pulled toward where it'll hang, slowed, and thrown back by its stop and its frame. */
const FREE_STEP = 1 / 120;
const PULL = 5.8;
const FRICTION = 2;
const BOUNCE = 0.36;
/** How fast it leaves the hand, gently and as hard as it gets, opening and shutting. */
const FLUNG = [0.7, 7];
const SHOVED = [0.6, 3.6];
/** Slower than this the latch catches it, and this is hard enough to hear it hit. */
const LATCHES = 1.5;
const THUDS = 0.7;
/**
 * How still it is when it has come to hang, in radians and radians a second. It's put exactly where it hangs then, so this is
 * the last jump it makes: at 0.012 that was a centimetre at the free edge in one frame, seen at the end of every flung door.
 */
const HANGS = 0.0002;
const HANGS_STILL = 0.002;
/** Seconds of somebody in its way for it to give up and stay there. */
const GIVES_UP = 0.6;
/** How far open it's left, mostly, as a share of all the way, and how often it's all the way. */
// Never so little that it looks passable and isn't: below about 0.46 they snag on it and the far jamb.
const LEFT_OPEN = [0.47, 0.84];
const ALL_THE_WAY = 0.1;
/** Open this far it can be walked through. */
const WIDE = 0.6;
/** Opened a crack, and slowly wide: how far, and how fast. */
const CRACKED = [0.045, 0.085];
const CRACK_SPEED = 0.11;
const GAPES = [0.6, 0.86];
const GAPE_SPEED = 0.2;
/**
 * Seconds a door drifting by itself (eased, cracked, gaping, settling) takes to gather its speed and to lose it again. At a
 * constant speed it started and stopped dead, which showed as a jolt at the end however slow it went.
 */
const DRIFT_EASES = 0.6;
const isDrift = (speed: number) => speed === EASE_SPEED || speed === CRACK_SPEED || speed === GAPE_SPEED;
/** How far a motel unit's door opens on its chain, as a share of all the way: a hand's width. */
const CHAIN_GIVES = 0.07;
/** Radians it's eased toward shut by somebody on the other side, and how much it's left open at least. */
const SETTLES = 0.05;
const SETTLES_TO = 0.025;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const lerp = ([min, max]: number[], t: number) => min + (max - min) * t;
/** Player radius plus half the door's thickness, with a little slack. */
const CLEARANCE = 0.345;
/** Metres a second it moves them along. What it was before `Player.push` stopped doubling it. */
const PUSH_SPEED = 2.4;
/**
 * Half the door's thickness. Nearer than their own width and that they're in the door itself, as they may be when they come out of
 * hiding or come around. Less this, which is more than collisions leave between them and a door they walk into, so that one stays solid.
 * The door is as tall as the body, so the body's full width counts at any height.
 */
const HALF_THICK = 0.025;
const IN_BY = 0.01;

/**
 * One that's swollen in its frame (`sticks`): eased shut it goes, but slammed it meets the frame this far from shut, thumps, and
 * comes back off it, to hang about this far open.
 */
const STICKS_AT = 0.07;
const STICKS_BACK = [0.9, 1.3];
const STICKS_OPEN = 0.07;

/** How far above the floor it hangs: light from a lit room shows under it (`spill.ts`). */
export const UNDER_DOOR = 0.012;
/** The door itself, hanging from its hinge. */
const LEAF_MIN = new Vector3(-0.035, 0, 0);
/** Between the leaf's free edge and the frame, shut. */
const AT_FRAME = 0.01;

/** How fast something follows where the host's game has it, per second (`lead`, here and in what else opens). */
export const LEADS = 22;

export class Door implements Interactable {
  readonly mesh;
  /** From the hinge to the free edge. */
  private readonly long: number;
  readonly center: Vector3;
  readonly rooms: [Room, Room];
  private hinge;
  private target: number;
  /** A guest's game: the angle the host's game has it at, which it's led to. Null in a game that swings its own doors. */
  private led: number | null = null;
  private speed = SWING_SPEED;
  /** Radians a second, for what it runs into. */
  private turning = 0;
  /** Radians a second while it drifts (`isDrift`), which it gathers and loses gradually. */
  private rate = 0;
  private heldUntil = 0;
  private swungFrom = 0;
  private nextCreak = 0;
  private isSilent = false;
  /** How fast it's swinging, opening being positive, while it swings freely. */
  private free: number | null = null;
  private blockedFor = 0;
  /** Something's at the handle, the ghost or a draught, and they're leaning on it. */
  private triedUntil = 0;
  private bracedUntil = 0;
  /** It's swollen in its frame, and won't slam (`gags.ts`). Whoever slams it. */
  sticks = false;
  /** What a card on its handle asks of the ghost (`unitDoors.ts`): more than 0, to leave the handle alone; less, and it won't. */
  asks = 0;
  /** Somebody's eye is at its peephole, so what's beyond it is seen though it's shut (`sight.ts`). */
  isSeenThrough = false;
  /**
   * The garage's cold room's, shut on somebody by the ghost (`coldroom` in `ghostActions.ts`): from inside it doesn't open but by
   * working the release, which takes a few goes, each heard. From outside the handle opens it as ever, and that's the end of it.
   */
  latch: { room: Room; tries: number } | null = null;

  constructor(
    protected world: World,
    readonly spec: DoorSpec,
  ) {
    const { scene } = world;
    this.rooms = spec.rooms;
    this.center = new Vector3(spec.point.x, 1.2, spec.point.z);
    this.target = spec.shutAngle;
    this.hinge = new TransformNode("door-hinge", scene);
    this.hinge.position.set(spec.x, 0, spec.z);
    this.hinge.rotation.y = spec.shutAngle;

    const mat = new StandardMaterial("door", scene);
    const working = spec.rooms.some((room) => madeAs(room) === "working");
    const builder = spec.rooms.some((room) => madeAs(room) === "builder");
    mat.diffuseColor = Color3.FromHexString(working ? "#46514a" : builder ? "#6a553d" : "#4f3d2e");
    // As shiny as the rails drawn over it.
    mat.specularColor = world.house.finishes.wood.specularColor;
    mat.specularPower = world.house.finishes.wood.specularPower;
    this.mesh = MeshBuilder.CreateBox("door", { width: 0.05, height: 2.1, depth: 1 }, scene);
    this.mesh.parent = this.hinge;
    // Made a metre wide and narrowed to its doorway, panels, knob and all: a metre in a doorway of 0.9 went on into the wall at
    // its free edge, and the knob with it. Raised by the gap under it. Its top goes as far into the wall over the doorway.
    this.long = spec.width - AT_FRAME;
    this.mesh.scaling.z = this.long;
    this.mesh.position.set(0, 1.05 + UNDER_DOOR, this.long / 2);
    // Metres across each face, with the grain along its longer side, as `Kit` maps wood.
    const size = [0.05, 2.1, 1];
    const positions = this.mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const normals = this.mesh.getVerticesData(VertexBuffer.NormalKind)!;
    const uvs: number[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      const [a, b] = [0, 1, 2].filter((axis) => Math.abs(normals[i + axis]) < 0.5).sort((p, q) => size[q] - size[p]);
      uvs.push(positions[i + a], positions[i + b]);
    }
    this.mesh.setVerticesData(VertexBuffer.UVKind, uvs);
    this.mesh.material = mat;
    this.mesh.receiveShadows = true;
    this.mesh.checkCollisions = true;
    this.mesh.computeWorldMatrix(true);
    mat.diffuseTexture = world.house.finishes.wood.diffuseTexture;
    for (const room of new Set(spec.rooms)) room.light.includedOnlyMeshes.push(this.mesh);
    this.addDetail();
  }

  /** Panels and a knob on both faces. */
  private addDetail() {
    const color = "#5c4836";
    const kit = new Kit(this.world.scene, this.world.house.finishes);
    // Flush, away from the house's own rooms: a veneered slab in the motel, a painted one in the garage's working half.
    const flush = this.spec.rooms.some((room) => madeAs(room) !== "parlour");
    for (const side of [1, -1]) {
      if (flush) {
        kit.box("shiny", [side > 0 ? 0.03 : -0.038, -0.15, 0.418], [side > 0 ? 0.038 : -0.03, 0.07, 0.472], "#5c4d2c");
        kit.rod("shiny", [side * 0.036, -0.01, 0.445], [side * 0.06, -0.01, 0.445], 0.026, "#6a5730", 0.022, 12);
        kit.ball("shiny", [side * 0.075, -0.01, 0.445], [0.04, 0.056, 0.056], "#7a6538");
        continue;
      }
      const strip = (z1: number, z2: number, y1: number, y2: number) =>
        kit.box("wood", [side > 0 ? 0.02 : -0.032, y1, z1], [side > 0 ? 0.032 : -0.02, y2, z2], color);
      for (const z of [-0.5, -0.055, 0.39]) strip(z, z + 0.11, -1.05, 1.05);
      for (const [y1, y2] of [[-1.05, -0.83], [-0.12, 0.03], [0.92, 1.05]]) {
        strip(-0.39, -0.055, y1, y2);
        strip(0.055, 0.39, y1, y2);
      }
      // Each panel is raised in the middle, inside a moulding.
      for (const [z1, z2] of [[-0.39, -0.055], [0.055, 0.39]]) {
        for (const [y1, y2] of [[-0.83, -0.12], [0.03, 0.92]]) {
          const face = side * 0.031;
          kit.box("wood", [side > 0 ? 0.02 : -0.03, y1 + 0.06, z1 + 0.05], [side > 0 ? 0.03 : -0.02, y2 - 0.06, z2 - 0.05], "#564332");
          kit.box("wood", [side > 0 ? 0.02 : -0.034, y1 + 0.085, z1 + 0.075], [side > 0 ? 0.034 : -0.02, y2 - 0.085, z2 - 0.075], "#5f4a37");
          for (const y of [y1, y2]) kit.rod("wood", [face, y, z1], [face, y, z2], 0.016, "#6a533e", 0.016, 6);
          for (const z of [z1, z2]) kit.rod("wood", [face, y1, z], [face, y2, z], 0.016, "#6a533e", 0.016, 6);
        }
      }
      kit.box("shiny", [side > 0 ? 0.03 : -0.038, -0.15, 0.418], [side > 0 ? 0.038 : -0.03, 0.07, 0.472], "#5c4d2c");
      for (const y of [-0.155, 0.075]) kit.rod("shiny", [side * 0.03, y, 0.445], [side * 0.038, y, 0.445], 0.054, "#5c4d2c", 0.054, 14);
      kit.box("matte", [side > 0 ? 0.037 : -0.0395, -0.115, 0.4415], [side > 0 ? 0.0395 : -0.037, -0.085, 0.4485], "#060505");
      kit.rod("matte", [side * 0.037, -0.083, 0.445], [side * 0.0395, -0.083, 0.445], 0.014, "#060505", 0.014, 10);
      kit.rod("shiny", [side * 0.036, -0.01, 0.445], [side * 0.06, -0.01, 0.445], 0.026, "#6a5730", 0.022, 12);
      kit.ball("shiny", [side * 0.075, -0.01, 0.445], [0.04, 0.056, 0.056], "#7a6538");
      kit.ball("shiny", [side * 0.093, -0.01, 0.445], [0.01, 0.02, 0.02], "#8a7342");
    }
    for (const mesh of kit.build([...new Set(this.spec.rooms)])) mesh.parent = this.mesh;
  }

  get isOpen() {
    return this.target !== this.spec.shutAngle;
  }

  /** How far open it is at the moment, as a share of all the way. */
  get gap() {
    return Math.abs(this.hinge.rotation.y - this.spec.shutAngle) / OPEN_ANGLE;
  }

  /** Where it's turned to just now, about y. */
  get angle() {
    return this.hinge.rotation.y;
  }

  get isMoving() {
    return this.hinge.rotation.y !== this.target;
  }

  /** How far open it is, or will be, as a share of all the way. */
  private get openness() {
    return ((this.target - this.spec.shutAngle) * this.spec.turn) / OPEN_ANGLE;
  }

  /** Far enough open to walk through. */
  get isWide() {
    return this.openness >= WIDE;
  }

  /** Neither one thing nor the other, so that they'd sooner push it than shut it. */
  private get isHalfOpen() {
    return this.isOpen && this.openness < WIDE;
  }

  /** On its chain (a motel unit's, `unitDoors.ts`): it opens a hand's width and no more, till the chain's slipped from either side. */
  chained = false;

  /** Open as far as the chain lets it. */
  private get onChain() {
    return this.chained && this.isOpen && !this.isMoving;
  }

  /** Locked, so that nothing but its own way of opening it does: only the room with no number's door is (`endRoom.ts`). */
  get isLocked() {
    return false;
  }

  /** Latched, and whoever's at it is inside. */
  get isLatchedOn() {
    return !!this.latch && !this.isOpen && this.world.roomAt(this.world.player.position) === this.latch.room;
  }

  /** It's being held shut, and only rattles. */
  get isHeld() {
    return this.world.clock.time < this.heldUntil;
  }

  /** What loose things bump into. */
  get obstacle(): Obstacle {
    return { min: LEAF_MIN, max: new Vector3(0.035, 2.1, this.long), hinge: { at: this.hinge.position, angle: this.hinge.rotation.y, turning: this.turning } };
  }

  /** Where some of it shows, or of the way it swings, if any does. */
  get outline() {
    const { x, z, shutAngle, turn } = this.spec;
    const end = (angle: number) => new Vector3(x + this.long * Math.sin(angle), this.center.y, z + this.long * Math.cos(angle));
    // A little in from the frame, which would hide them.
    const jambs = [new Vector3(x, this.center.y, z), end(shutAngle)].map((p) => Vector3.Lerp(this.center, p, 0.7));
    return [this.center, ...jambs, end(shutAngle + OPEN_ANGLE * turn)];
  }

  label(): string {
    if (this.onChain) return "Slip the chain";
    if (this.isLatchedOn) return "Work the release";
    return (this.isOpen && !this.isHalfOpen) || (this.isMoving && this.canSlam) ? "Close" : "Open";
  }

  /** What holding the key does. */
  get holdLabel() {
    if (this.isTried) return "Hold it shut";
    // Ajar, whoever left it so, it's eased wider: that's what a door left a crack is for.
    if (this.isHalfOpen) return "Further";
    return "Quietly";
  }

  /** Shut, with something at its handle just now. */
  get isTried() {
    return !this.isOpen && this.world.clock.time < this.triedUntil;
  }

  /** The handle's tried, for this long. */
  tryHandle(seconds: number) {
    this.triedUntil = Math.max(this.triedUntil, this.world.clock.time + seconds);
    this.world.audio.rattle(this.center);
  }

  /** Every frame they lean on it. */
  brace() {
    this.bracedUntil = this.world.clock.time + 0.2;
  }

  get isBraced() {
    return !this.isOpen && this.world.clock.time < this.bracedUntil;
  }

  /** Running while closing a door slams it, even one already swinging shut. */
  interact() {
    const hard = this.canSlam;
    // Still swinging shut, it was never closed: opening it again isn't opening a shut door.
    const wasShut = !this.isOpen && !this.isMoving;
    if (this.latch && this.isLatchedOn) {
      this.world.audio.rattle(this.center);
      this.world.makeNoise(this.center, 0.5);
      this.world.onRattled.notifyObservers(this);
      if (--this.latch.tries > 0) return;
      this.latch = null;
      this.world.audio.bolt(this.center);
      this.open();
      return;
    }
    // From outside, or once it's open: it's only a door.
    this.latch = null;
    if (this.onChain) {
      // A hand through the gap from the corridor, or from inside: either way it comes off.
      this.chained = false;
      this.world.audio.hookKeys(this.center);
      this.world.makeNoise(this.center, 0.2);
    } else if (this.isHeld) {
      this.world.audio.rattle(this.center);
      this.world.makeNoise(this.center, 0.3);
      this.world.onRattled.notifyObservers(this);
    } else if ((!this.isOpen || this.isHalfOpen) && !(this.isMoving && hard)) {
      this.open();
      this.world.makeNoise(this.center, 0.3);
      if (wasShut) this.world.onOpened.notifyObservers(this);
    } else {
      if (hard) this.slam();
      else this.close();
      this.world.makeNoise(this.center, hard ? 1 : 0.2);
    }
  }

  /** As a visit left in the middle had it (`kept.ts`), with nothing to hear: nobody's there yet. */
  standAs(open: boolean) {
    if (open !== this.isOpen) this.swing(open ? this.spec.shutAngle + OPEN_ANGLE * this.spec.turn : this.spec.shutAngle, SWING_SPEED);
    this.isSilent = true;
  }

  open() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * this.spec.turn, SWING_SPEED);
    this.world.audio.doorOpen(this.center);
  }

  close() {
    this.swing(this.spec.shutAngle, SWING_SPEED);
    this.world.audio.doorClose(this.center);
  }

  /** Thrown open by nobody: it flies, may hit its stop, and swings to and fro until it hangs, hardly ever all the way open. `strength` 0..1. */
  fling(strength: number) {
    this.swingFreely(this.spec.shutAngle + OPEN_ANGLE * this.spec.turn * this.leftOpen(), lerp(FLUNG, strength));
    this.world.audio.doorOpen(this.center);
  }

  /** Thrown to by nobody: it may come back off its frame before the latch gets it. */
  shove(strength: number) {
    this.swingFreely(this.spec.shutAngle, -lerp(SHOVED, strength));
    this.world.audio.doorClose(this.center);
  }

  /** The latch lets go, and there's a gap. */
  crack() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * between(CRACKED) * this.spec.turn, CRACK_SPEED);
    this.world.audio.doorCrack(this.center);
  }

  /** Slowly, and wide, though not all the way. */
  gape() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * between(GAPES) * this.spec.turn, GAPE_SPEED);
    const creak = () => {
      if (this.speed !== GAPE_SPEED || !this.isMoving) return;
      this.world.audio.groan(this.center);
      this.world.clock.after(1.6 + Math.random() * 1.4, creak);
    };
    creak();
  }

  private leftOpen() {
    return Math.random() < ALL_THE_WAY ? 1 : between(LEFT_OPEN);
  }

  private swingFreely(target: number, speed: number) {
    this.swing(target, SWING_SPEED);
    this.free = speed;
  }

  /** Lets it drift open a hand's width, so slowly that it may not be seen. */
  ease() {
    this.swing(this.spec.shutAngle + OPEN_ANGLE * 0.17 * this.spec.turn, EASE_SPEED);
    this.world.audio.groan(this.center);
  }

  /** A few centimetres toward shut (or, `-1`, further open), slowly and without a sound, as if somebody on the other side had leaned on it. */
  settle(way: 1 | -1 = 1) {
    const { shutAngle, turn } = this.spec;
    const open = (this.hinge.rotation.y - shutAngle) * turn;
    if (way === 1 && open <= SETTLES_TO) return;
    // Easing further open, one already as far as that goes stays where it is, rather than easing back toward shut.
    if (way === -1 && open >= OPEN_ANGLE * WIDE * 0.9) return;
    const to = way === 1 ? Math.max(SETTLES_TO, open - SETTLES) : Math.min(OPEN_ANGLE * WIDE * 0.9, open + 2 * SETTLES);
    this.swing(shutAngle + to * turn, EASE_SPEED);
    this.isSilent = true;
  }

  /** Without a sound, for when nobody's looking. */
  swapSilently() {
    if (this.isOpen) this.swing(this.spec.shutAngle, SWING_SPEED);
    else this.swing(this.spec.shutAngle + OPEN_ANGLE * this.spec.turn * this.leftOpen(), SWING_SPEED);
    this.isSilent = true;
  }

  slam() {
    this.swing(this.spec.shutAngle, SLAM_SPEED);
  }

  /** Pushed slowly, as far as it's wanted: open, or further if it's ajar, or else shut. */
  startPeek() {
    const { shutAngle, turn } = this.spec;
    const opens = !this.isOpen || this.holdLabel === "Further";
    this.swing(opens ? shutAngle + OPEN_ANGLE * turn : shutAngle, PEEK_SPEED);
  }

  /** Every frame that it's being pushed. */
  peek() {
    const { audio, clock } = this.world;
    // It may have been taken out of their hand.
    if (this.speed !== PEEK_SPEED || !this.isMoving || clock.time < this.nextCreak) return;
    this.nextCreak = clock.time + PEEK_CREAKS * (0.7 + 0.6 * Math.random());
    audio.groan(this.center);
    this.world.makeNoise(this.center, PEEKING_HEARD);
  }

  /**
   * Eased, cracked or gaping open by it, it stops where it is (`Ghost.breakOff`): whatever was pushing it has left off. Nothing
   * else: something swinging free or slammed can't be held back, and a guest's doors go where the host's are.
   */
  stopShort() {
    if (this.led !== null || this.free !== null || !this.isMoving || !isDrift(this.speed)) return;
    // Where it comes to rest losing its speed as it drifts, not where it is: stopped there, it stopped dead.
    const stops = this.hinge.rotation.y + (this.rate * Math.abs(this.rate) * DRIFT_EASES) / (2 * this.speed);
    this.target = Math.abs(stops - this.spec.shutAngle) < 0.06 ? this.spec.shutAngle : stops;
  }

  /** Let go of where it is. */
  stopPeek() {
    if (this.speed !== PEEK_SPEED || !this.isMoving) return;
    this.target = Math.abs(this.hinge.rotation.y - this.spec.shutAngle) < 0.06 ? this.spec.shutAngle : this.hinge.rotation.y;
  }

  /**
   * Where the host's game has it, and where it's going (`mirror.ts`). Nothing of its swing is worked out here: it's led to
   * where it's said to be (`lead`). Swinging it here as well, and being put right fifteen times a second, had it start, jump
   * back and start again.
   */
  follow(angle: number, target: number) {
    this.free = null;
    // It comes rounded: shut has to be exactly shut, or it counts as open.
    const shut = this.spec.shutAngle;
    this.target = Math.abs(target - shut) < 1e-3 ? shut : target;
    this.led = Math.abs(angle - shut) < 1e-3 ? shut : angle;
  }

  /** A guest's game, each frame: toward where the host's has it, quickly enough to keep up and smoothly enough to hide the gaps. */
  lead(dt: number) {
    if (this.led === null) return;
    const left = this.led - this.hinge.rotation.y;
    if (left === 0) return;
    // Put there only once nearer than the host's angle is rounded to: from 2e-3 it was a step at the end of every swing.
    this.hinge.rotation.y = Math.abs(left) < 1e-4 ? this.led : this.hinge.rotation.y + left * (1 - Math.exp(-dt * LEADS));
    this.hinge.computeWorldMatrix(true);
    this.mesh.computeWorldMatrix(true);
  }

  /** What `follow` takes, from the host's game. */
  get state(): [number, number] {
    return [this.hinge.rotation.y, this.target];
  }

  /** Whether it was last moved toward open: a door eased part of the way shut is still open, but was being shut. */
  get wasOpening() {
    const shut = this.spec.shutAngle;
    return Math.abs(this.target - shut) > Math.abs(this.swungFrom - shut);
  }

  holdShut(seconds: number) {
    this.heldUntil = this.world.clock.time + seconds;
  }

  update(dt: number) {
    const from = this.hinge.rotation.y;
    if (this.led !== null) this.lead(dt);
    else this.move(dt);
    this.turning = dt > 0 ? (this.hinge.rotation.y - from) / dt : 0;
    this.letThrough();
  }

  /** Not solid to the player while they're inside it, or they'd be stuck in it. */
  letThrough() {
    const { position, camera } = this.world.player;
    // From the door's box, not its middle line: its thickness counted past its free edge too, and walking at that edge head on
    // let them into the door itself.
    const a = this.hinge.rotation.y;
    const [x, z] = [position.x - this.spec.x, position.z - this.spec.z];
    const along = x * Math.sin(a) + z * Math.cos(a);
    const across = Math.abs(x * Math.cos(a) - z * Math.sin(a));
    const out = Math.hypot(Math.max(0, across - HALF_THICK), Math.max(0, -along, along - this.long));
    const isInside = Math.abs(x) < 1.5 && Math.abs(z) < 1.5 && out < camera.ellipsoid.x - IN_BY;
    if (this.mesh.checkCollisions === isInside) this.mesh.checkCollisions = !isInside;
  }

  private move(dt: number) {
    if (!this.isMoving) return;
    const from = this.hinge.rotation.y;
    if (this.free !== null) this.moveFreely(dt);
    else this.moveTo(dt);
    // Held up against the player, it hasn't moved, and recomputing would redraw its shadows.
    if (this.hinge.rotation.y !== from) {
      this.hinge.computeWorldMatrix(true);
      this.mesh.computeWorldMatrix(true);
    }
    if (!this.isOpen && !this.isMoving) {
      if (this.speed === SLAM_SPEED) {
        this.world.audio.slam(this.center);
        for (const room of this.rooms) room.sway(SHAKES_LAMPS);
      } else if (!this.isSilent) this.world.audio.doorShut(this.center);
    }
  }

  /** It would be swinging into the player. The door is always solid, so it nudges them along. */
  private isStopped(next: number, dt: number) {
    // Hidden, they aren't where the camera is for walking: nothing to swing into.
    if (this.world.player.hiding) return false;
    const gap = this.playerGap(next);
    if (gap.length() >= CLEARANCE || gap.length() >= this.playerGap(this.hinge.rotation.y).length()) return false;
    // It only waits for a runner: pushing back would fight them.
    if (!this.world.player.sprinting) this.world.player.push(gap.normalize().scale(PUSH_SPEED * dt));
    return true;
  }

  private moveFreely(dt: number) {
    const { shutAngle, turn } = this.spec;
    const goal = this.openness * OPEN_ANGLE;
    let open = (this.hinge.rotation.y - shutAngle) * turn;
    let speed = this.free ?? 0;
    const hit = () => {
      if (Math.abs(speed) > THUDS) this.world.audio.doorThud(this.center, Math.min(1, Math.abs(speed) / 5));
      speed *= -BOUNCE;
    };
    let stopped = false;
    for (let left = dt; left > 1e-6; left -= FREE_STEP) {
      const step = Math.min(left, FREE_STEP);
      speed += (-PULL * (open - goal) - FRICTION * speed) * step;
      const next = open + speed * step;
      if (this.isStopped(shutAngle + next * turn, dt)) {
        speed *= -0.2;
        stopped = true;
        break;
      }
      open = next;
      // The chain stops it a hand's width open.
      const most = this.chained ? OPEN_ANGLE * CHAIN_GIVES : OPEN_ANGLE;
      if (open > most) {
        open = most;
        hit();
      } else if (open < 0) {
        open = 0;
        // The latch gets it, if it's meant to be shut and isn't going too fast.
        if (goal === 0 && -speed < LATCHES) speed = 0;
        else hit();
      }
      this.hinge.rotation.y = shutAngle + open * turn;
    }
    this.free = speed;
    this.blockedFor = stopped ? this.blockedFor + dt : 0;
    const isHanging = Math.abs(open - goal) < HANGS && Math.abs(speed) < HANGS_STILL;
    if (isHanging) {
      this.hinge.rotation.y = this.target;
      this.free = null;
    } else if (this.blockedFor > GIVES_UP && goal > 0) {
      // Shutting, it goes on waiting for them.
      this.target = open < 0.06 ? shutAngle : this.hinge.rotation.y;
      this.free = null;
      this.speed = SWING_SPEED;
    }
  }

  private moveTo(dt: number) {
    if (isDrift(this.speed)) return this.drift(dt);
    // Small steps, so a slam can't jump past the player.
    for (let left = this.pace * dt; left > 0 && this.isMoving; left -= MAX_STEP) {
      const angle = this.hinge.rotation.y;
      const step = Math.min(left, MAX_STEP);
      const toGo = this.target - angle;
      const next = Math.abs(toGo) <= step ? this.target : angle + Math.sign(toGo) * step;

      if (this.isStopped(next, dt)) break;
      // Held shut, it's pushed home past where it would stick.
      if (this.sticks && !this.isHeld && this.speed === SLAM_SPEED && this.target === this.spec.shutAngle && Math.abs(next - this.target) < STICKS_AT) return this.stick();
      this.hinge.rotation.y = next;
    }
  }

  /** Gathering speed, and losing it so as to come to rest where it's going: never faster than that allows. */
  private drift(dt: number) {
    const angle = this.hinge.rotation.y;
    const toGo = this.target - angle;
    const most = this.speed / DRIFT_EASES;
    const wanted = Math.sign(toGo) * Math.min(this.speed, Math.sqrt(2 * most * Math.abs(toGo)));
    // Slowing may take a little more than it gathers by, so that it keeps to that curve in whole frames.
    const slowing = Math.abs(wanted) < Math.abs(this.rate) || wanted * this.rate < 0;
    const change = (slowing ? 2 : 1) * most * dt;
    this.rate += Math.max(-change, Math.min(change, wanted - this.rate));
    let next = angle + this.rate * dt;
    // There, at a speed of a few thousandths of a radian a second.
    if ((next - this.target) * Math.sign(toGo) >= 0) next = this.target;
    if (this.isStopped(next, dt)) {
      this.rate = 0;
      return;
    }
    this.hinge.rotation.y = next;
    if (next === this.target) this.rate = 0;
  }

  /** It meets the frame short of shut, and comes back off it. */
  private stick() {
    const { audio } = this.world;
    audio.doorThud(this.center, 1);
    audio.rattle(this.center);
    for (const room of this.rooms) room.sway(SHAKES_LAMPS * 0.5);
    this.swingFreely(this.spec.shutAngle + OPEN_ANGLE * STICKS_OPEN * this.spec.turn, between(STICKS_BACK));
  }

  /** How fast it's going just now: a door has weight, so it takes a moment to start and to stop. */
  private get pace() {
    if (this.speed < 1) return this.speed;
    const angle = this.hinge.rotation.y;
    const gathered = SLOWEST + (1 - SLOWEST) * Math.min(1, Math.abs(angle - this.swungFrom) / GATHERS);
    if (this.speed === SLAM_SPEED) return this.speed * gathered;
    return this.speed * gathered * (SLOWEST + (1 - SLOWEST) * Math.min(1, Math.abs(this.target - angle) / EASES));
  }

  private get canSlam() {
    return this.world.heart.isRunning && !this.isObstructed;
  }

  /** The door would hit the player on its way shut. Being pressed against the side it swings away from is fine. */
  private get isObstructed() {
    const angle = this.hinge.rotation.y;
    const toGo = this.spec.shutAngle - angle;
    const steps = Math.ceil(Math.abs(toGo) / MAX_STEP);
    let prev = this.playerGap(angle).length();
    for (let i = 1; i <= steps; i++) {
      const gap = this.playerGap(angle + (toGo * i) / steps).length();
      if (gap < CLEARANCE && gap < prev) return true;
      prev = gap;
    }
    return false;
  }

  /** From the nearest of it, along the ground. */
  get playerDistance() {
    return this.playerGap(this.hinge.rotation.y).length();
  }

  /** Horizontal vector from the nearest point of the door, at the given angle, to the player. */
  private playerGap(angle: number) {
    const p = this.world.player.position;
    const x = p.x - this.spec.x;
    const z = p.z - this.spec.z;
    const along = Math.min(this.long, Math.max(0, x * Math.sin(angle) + z * Math.cos(angle)));
    return new Vector3(x - along * Math.sin(angle), 0, z - along * Math.cos(angle));
  }

  private swing(target: number, speed: number) {
    // Opened by whoever was holding it.
    if (target !== this.spec.shutAngle) this.heldUntil = 0;
    const { shutAngle, turn } = this.spec;
    if (this.chained && (target - shutAngle) * turn > OPEN_ANGLE * CHAIN_GIVES) {
      target = shutAngle + OPEN_ANGLE * CHAIN_GIVES * turn;
      // It catches.
      this.world.clock.after(0.25, () => this.chained && this.world.audio.rattle(this.center));
    }
    this.target = target;
    this.speed = speed;
    // Drifting on from however it was moving, so that a new push doesn't jerk it.
    this.rate = isDrift(speed) ? Math.max(-speed, Math.min(speed, this.turning)) : 0;
    this.swungFrom = this.hinge.rotation.y;
    this.isSilent = false;
    this.free = null;
    this.blockedFor = 0;
  }
}
