import { Vector3 } from "./babylon";
import { HEAD_FORWARD, HEAD_HEIGHT, type Figure, type Tail } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import type { HideSpot } from "./hide";
import type { Room } from "./house";
import type { Player } from "./player";
import { vary } from "./vary";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How far the ghost can be from the place to get into it, and how far off they have to be, and can be. */
const IN_REACH = 9;
const NEAREST = 3.5;
const FURTHEST = 14;
/** How good a moment it is with them in the next room, and further off; and at a place they've hidden in that it knows of. */
const NEXT_DOOR = 1;
const FURTHER = 0.55;
const THEIRS = 1.3;
/** How much less it takes to the place it was in last. */
const SAME_AGAIN = 0.3;

/** Seconds it stays with nobody come, the most with them in the room, and how far off they can go before it's given up. */
const STAYS = [28, 45];
const STAYS_AT_MOST = 80;
const GIVEN_UP = 16;
/** Seconds to gather, unseen. */
const COMES = 1.2;

/** Under something: how far in from the edge its head is, how high its middle is off the floor, how narrow it is, how far out its arm lies. */
const UNDER = 0.14;
const LIES_AT = 0.15;
const LIES_GIRTH = 0.85;
const ARM_OUT = 1.5;
/** How much of it there is, up its body: from where its arm ends, or the arm would be a stump at the elbow. */
const FROM_ARM: Tail = [0.5, 0.8];
/** How far its face is turned from them, lying there, and how solid it is under there and behind a curtain. */
const TURNED = 0.7;
const FIRM = 0.75;
/** Behind a curtain: how far along from the middle of it it stands, at the edge that's open, and how far out that edge is looked for. */
const PAST_EDGE = 0.12;
const SEEN_FROM = 0.6;
const CRANES = 0.25;

/** Cosine of the middle of the flashlight's beam, and of a look straight at it. */
const BEAM = 0.985;
/** Seconds of looking before it's seen, and before it draws back; seconds to draw back, most of them and one that's frightened; then to be gone. */
const SEEN_AFTER = 0.3;
const SURE = 0.2;
const DRAWS_BACK_AFTER = 0.55;
const DRAWS_BACK = 0.8;
const SNATCHES_BACK = 0.28;
const GOES = 0.45;
/** How far its eyes open as it draws back, once it has noticed them. */
const LOOKS_BACK = 0.6;

/** Metres from the front of the place that's coming to it, and from the place itself that's within its reach. */
const COME_TO = 1.8;
const REACH = 1.25;
/** Cosine past which they're turned to it, and seconds turned to it close by before it lets them be. */
const TURNED_TO = 0.35;
const LETS_BE = 1.6;
/** What it does when they come, by why it's still here: the rest is nothing at all. From the first stage, but for running. */
const TOUCHES = { grieving: 0, unaware: 0, unfinished: 0.5, spiteful: 0.8 };
const SIGHS = { grieving: 0.6, unaware: 0, unfinished: 0, spiteful: 0 };
const KNOCKS = { grieving: 0, unaware: 0, unfinished: 0.3, spiteful: 0 };
/** Seconds it has hold of them, and how hard, by how nasty it is; and whether their knees go as it lets go. */
const HOLDS = [0.7, 1.2];
const HOLDS_NASTY = [1.4, 2];
const NASTY = 0.6;
const KNEES = 0.5;
/** Seconds between a grieving one's breaths in there, and how near they have to be to be worth breathing for. */
const BREATHES = [5, 9];
const BREATHES_WITHIN = 7;
/** Running out of it: steps, seconds apart, and metres each. */
const RUNS = 6;
const RUN_STEP = 0.13;
const RUN_STRIDE = 0.75;
/** Got in beside it: seconds before it breathes in at their ear, and before it's gone. */
const BESIDE = [1.6, 3];
const BESIDE_GOES = 1.8;

export interface DenPlan {
  spot: HideSpot;
  /** How good a moment it is, 0 to 1. */
  worth: number;
}

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const up = (at: Vector3, height: number) => new Vector3(at.x, height, at.z);

/**
 * Somewhere a person would hide, near where it is, that they aren't in sight of: it gets in by itself, while they're elsewhere.
 * Not the coats, which it's one of (`guise.ts`).
 */
export function planDen(world: World, from: Room, ghost: Vector3, last: HideSpot | null = null): DenPlan | null {
  const { player } = world;
  if (!world.isIndoors(player.position) || player.hiding) return null;
  const linked = (a: Room, b: Room) => world.house.links.some((l) => l.rooms.includes(a) && l.rooms.includes(b));
  let best: (DenPlan & { order: number }) | null = null;
  const officers = world.officers();
  for (const spot of world.hides) {
    if (spot.kind === "coats" || spot.room === player.room || world.child?.isIn(spot)) continue;
    if (officers.some((o) => o.hiding?.spot === spot)) continue;
    if ((spot.room !== from && !linked(spot.room, from)) || flat(ghost, spot.front) > IN_REACH) continue;
    const off = flat(player.position, spot.front);
    if (off < NEAREST || off > FURTHEST) continue;
    // Nobody sees it get in.
    if (officers.some((o) => o.hasLineOfSight(spot.eye) || o.hasLineOfSight(up(spot.front, 1.2)))) continue;
    const worth = Math.min(1, (linked(spot.room, player.room) ? NEXT_DOOR : FURTHER) * (spot.known > 0 ? THEIRS : 1)) * (spot === last ? SAME_AGAIN : 1);
    const order = worth * (1 + Math.random());
    if (!best || order > best.order) best = { spot, worth, order };
  }
  return best;
}

type Answer = "touch" | "sigh" | "knock" | "run" | "nothing";

/**
 * In one of the places a person would hide, by itself (2026-12-08). It's really in there, for its own reasons, and most of the
 * time nobody ever knows. What shows is whatever of it happens to: under a bed, something dark along the edge with an arm lying
 * out on the floor, drawn back in when it's looked at; behind a shower curtain, a head past the edge of it; in a wardrobe,
 * nothing at all. Light on it shows nothing there. Come up to, it does what the one it is would: the frightened one runs out past
 * them, the grieving one breathes out and stays, and one that's after them may take hold of them as they go by, by the wrist, or
 * from under a bed by the ankle, and let go. Got into with it still there, it's beside them in the dark (`joined`).
 *
 * It doesn't come out at them. An emergence timed for them to watch is a performance, and nothing shows that it knew they'd come.
 */
export class Den implements Glimpse {
  readonly kind = "den";
  readonly room: Room;
  readonly spot: HideSpot;
  seenFor = 0;
  private age = 0;
  private look = 0;
  private readonly stays = between(STAYS);
  /** There's something of it to be seen. */
  shows = false;
  /** They saw enough of it to write it down. */
  wasSeen = false;
  /** Which arm lies out, and how far it still does. */
  private arm = -1;
  private out = 1;
  private drawing: number | null = null;
  private gone: number | null = null;
  private answer: Answer | null = null;
  private facedFor = 0;
  private nextBreath = 0;
  private isBreathingIn = true;
  private hasKnocked = false;
  /** Seconds until it lets go of them. */
  private holding: number | null = null;
  /** Whoever got in with it, and then seconds until it's gone. */
  private joiner: Player | null = null;
  private leavesIn: number | null = null;
  isOver = false;
  private readonly at: Vector3;
  /** Behind a curtain, how far along from the middle of it it stands, to be half past its edge, and how far its head is craned. */
  private edge: Vector3 | null = null;
  private crane = 0;
  private readonly where: string;

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
    plan: DenPlan,
  ) {
    const { spot } = plan;
    this.spot = spot;
    this.room = spot.room;
    this.where = spot.place.where;
    this.at = spot.eye.clone();
    this.nextBreath = between(BREATHES) / 2;
    // With sightings off there's only what it does.
    if (world.visibility <= 0) return;
    if (spot.kind === "bed") this.lieUnder();
    else if (spot.kind === "curtain") this.standBehind();
    if (this.shows) figure.fade(0);
  }

  /** Where to look to see it: its head, or where it would be. */
  get head() {
    return this.shows && this.figure.root.isEnabled() ? this.figure.head : this.at;
  }

  /** It has hold of them, or is about to have. */
  get isHolding() {
    return this.holding !== null;
  }

  /** On its side under it, its head just in from the edge they'd come to, its body along that edge, and one arm out on the floor. */
  private lieUnder() {
    const { figure, spot } = this;
    const { minimumWorld: min, maximumWorld: max, centerWorld: middle } = spot.mesh.getBoundingInfo().boundingBox;
    const clamp = (n: number, low: number, high: number) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, n)));
    const head = new Vector3(clamp(spot.front.x, min.x + UNDER, max.x - UNDER), 0, clamp(spot.front.z, min.z + UNDER, max.z - UNDER));
    const isEnd = Math.min(head.x - min.x, max.x - head.x) < Math.min(head.z - min.z, max.z - head.z);
    const along = isEnd ? new Vector3(0, 0, middle.z < head.z ? -1 : 1) : new Vector3(middle.x < head.x ? -1 : 1, 0, 0);
    let facing = new Vector3(-along.z, 0, along.x);
    if (facing.x * (spot.front.x - head.x) + facing.z * (spot.front.z - head.z) < 0) facing = facing.scale(-1);
    figure.face(facing);
    figure.girth = LIES_GIRTH;
    // Tipped right over, its head goes to the side it's tipped toward, and the arm on that side is the one on the floor.
    const yaw = Math.atan2(facing.x, facing.z);
    const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const lean = (right.x * along.x + right.z * along.z > 0 ? -1 : 1) * (Math.PI / 2);
    this.arm = lean > 0 ? 1 : 0;
    figure.pose(lean, 0, TURNED * (Math.random() < 0.5 ? 1 : -1), 0);
    figure.root.position.set(head.x + along.x * HEAD_HEIGHT - facing.x * HEAD_FORWARD, LIES_AT, head.z + along.z * HEAD_HEIGHT - facing.z * HEAD_FORWARD);
    figure.show({ tail: FROM_ARM, firm: FIRM, still: true, eyes: true });
    figure.eyesOpen = 0;
    this.reach();
    this.at.copyFrom(head);
    this.at.y = LIES_AT;
    this.shows = true;
  }

  /** Standing where they'd stand, its head a little past whichever edge of the curtain is open, if either is. */
  private standBehind() {
    const { figure, spot, world } = this;
    const { heading } = spot.place;
    const facing = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    const right = new Vector3(facing.z, 0, -facing.x);
    const head = up(spot.eye, HEAD_HEIGHT);
    // How far the curtain goes to either side of where it stands, and which of its edges can be seen past from out in the room.
    const { minimumWorld: min, maximumWorld: max } = spot.mesh.getBoundingInfo().boundingBox;
    const along = (side: number) => Math.max(0, ...[min, max].map((p) => side * ((p.x - spot.eye.x) * right.x + (p.z - spot.eye.z) * right.z)));
    const open = [1, -1].find((side) => {
      const past = head.add(right.scale(side * (along(side) + PAST_EDGE)));
      return this.room.contains(past) && world.player.hasLineOfSight(past, up(spot.front.add(right.scale(side * SEEN_FROM)), 1.6));
    });
    // Drawn all round, there's no seeing who's in it: only what it does.
    if (open === undefined) return;
    // Half past the edge of it: a shoulder and some of a head, the rest behind the curtain.
    this.edge = right.scale(open * along(open));
    figure.root.position.set(spot.eye.x + this.edge.x, 0, spot.eye.z + this.edge.z);
    figure.face(facing);
    this.crane = open * CRANES;
    figure.pose(0, this.crane, 0, 0.1);
    figure.show({ firm: FIRM, still: true });
    figure.eyesOpen = 0;
    this.shows = true;
  }

  private reach() {
    const held = ARM_OUT * this.out;
    this.figure.reach(this.arm === 0 ? held : 0, this.arm === 1 ? held : 0);
  }

  update(dt: number, looking: boolean) {
    if (this.isOver) return false;
    const { spot, world } = this;
    const { player } = world;
    this.age += dt;
    if (this.holding !== null) return this.hold(dt);
    if (this.leavesIn !== null) return (this.leavesIn -= dt) > 0 || this.end();
    // Out again before it came to anything.
    if (this.joiner) return this.joiner.hiding?.spot === spot || this.end();

    const off = flat(player.position, spot.front);
    const isHere = player.room === this.room;
    if (!world.isIndoors(player.position) || (!isHere && off > GIVEN_UP)) return this.end();
    if (this.age > (isHere ? STAYS_AT_MOST : this.stays)) return this.end();
    this.show(dt, looking);
    this.breathe(dt, off);
    if (isHere && off < COME_TO && !player.hiding) this.cameTo(dt);
    return true;
  }

  /** What there is of it to see: gathered unseen, and drawn back in once it's looked at or lit. */
  private show(dt: number, looking: boolean) {
    const { figure, ghost, world } = this;
    if (!this.shows) return;
    if (this.gone !== null) {
      this.gone += dt;
      figure.fade(Math.max(0, 1 - this.gone / GOES));
      if (this.gone >= GOES) {
        // Still in there, further in: there's only nothing to see.
        figure.hide();
        this.shows = false;
      }
      return;
    }
    this.look = looking ? this.look + dt : 0;
    if (this.look > SEEN_AFTER) this.seenFor += dt;
    const isLit = isInBeam(world, this.head);
    if (this.drawing === null) {
      figure.fade(Math.min(1, this.age / COMES) ** 2);
      // One that's after them lets itself be looked at, and looks back.
      const stares = ghost.haunting.name === "spiteful" && world.hold.stage > 0;
      if (stares && this.look > SEEN_AFTER) figure.eyesOpen = Math.min(LOOKS_BACK, (this.look - SEEN_AFTER) * 2);
      if (isLit || (this.look > DRAWS_BACK_AFTER && !stares)) this.drawing = 0;
      return;
    }
    // Its arm goes back under, or its head back behind the curtain, and then there's nothing.
    const takes = isLit || ghost.haunting.name === "unaware" ? SNATCHES_BACK : DRAWS_BACK;
    this.drawing += dt / takes;
    const drawn = Math.min(1, this.drawing);
    if (this.arm >= 0) {
      this.out = 1 - drawn * drawn;
      this.reach();
    } else if (this.edge) {
      // A step back behind it.
      const { eye } = this.spot;
      const left = 1 - drawn * drawn;
      figure.pose(0, this.crane * left, 0, 0.1);
      figure.root.position.set(eye.x + this.edge.x * left, 0, eye.z + this.edge.z * left);
    }
    if (world.hold.stage > 0 && ghost.haunting.name !== "unaware") figure.eyesOpen = LOOKS_BACK * drawn;
    if (drawn < 1) return;
    this.gone = 0;
    this.note();
  }

  /** Written as it draws back, since it may be in there a good while yet; or when it's over, for one that stayed to be looked at. */
  note() {
    const sure = this.seenFor >= SURE;
    this.seenFor = 0;
    if (!sure) return;
    this.wasSeen = true;
    const { where } = this;
    const text =
      this.arm >= 0
        ? vary("note den under", [`Something was lying ${where}, with its arm out on the floor`, `An arm on the floor, out from ${where}. It drew back in when I looked`, `There was something ${where}. It pulled its arm in`, `Something dark ${where}. Part of it was out on the floor, and then it wasn't`])
        : vary("note den curtain", [`Somebody was standing ${where}`, `A head, past the edge of the curtain. It went back`, `Something looked out from ${where}, and drew back in`]);
    this.ghost.noteSight(text, "glimpse", 3, 0.55, undefined, false, this.room.name);
  }

  /** The grieving one can be heard in there, by whoever's near enough: a breath in, and after a while, out. */
  private breathe(dt: number, off: number) {
    if (this.ghost.haunting.name !== "grieving" || off > BREATHES_WITHIN) return;
    this.nextBreath -= dt;
    if (this.nextBreath > 0) return;
    this.world.audio.breath(this.at, this.isBreathingIn, 0.45);
    this.nextBreath = this.isBreathingIn ? 1.6 : between(BREATHES);
    this.isBreathingIn = !this.isBreathingIn;
  }

  /** They've come up to it. Once, it decides what that means; then, if it means to touch them, it waits for them to turn from it. */
  private cameTo(dt: number) {
    const { ghost, spot, world } = this;
    const { player } = world;
    const { name } = ghost.haunting;
    if (this.answer === null) {
      const roll = Math.random();
      const may = world.hold.stage > 0;
      // The one that takes them for an intruder is hiding from them, and found, it runs.
      if (name === "unaware") this.answer = "run";
      else if (roll < TOUCHES[name]) this.answer = may ? "touch" : "nothing";
      else if (roll < TOUCHES[name] + SIGHS[name]) this.answer = "sigh";
      else if (roll < TOUCHES[name] + SIGHS[name] + KNOCKS[name]) this.answer = "knock";
      else this.answer = "nothing";
      if (this.answer === "run") return void this.run();
      if (this.answer === "sigh") {
        world.audio.breath(this.at, false, 0.9);
        ghost.noteDen(vary("note den sigh", [`Something breathed out ${this.where}. I didn't look`, `A long breath, from ${this.where}. Nobody's in there`, `Something sighed ${this.where}, as I came up to it`]), 0.3);
      }
    }
    if (this.answer === "knock" && !this.hasKnocked) {
      this.hasKnocked = true;
      world.audio.knock(this.at);
      ghost.noteDen(vary("note den knock", [`One knock, from ${this.where}`, `Something knocked ${this.where}, from the inside`]), 0.3);
    }
    if (this.answer !== "touch") return;
    // Turned to it and standing there, they're not to be had: it lets them be.
    const isFaced = player.isFacing(up(spot.eye, player.camera.position.y), TURNED_TO);
    const isInReach = flat(player.position, spot.eye) < REACH;
    // Only close by: walking up to it along the wall is facing it too, and isn't standing it down.
    this.facedFor = isFaced && isInReach ? this.facedFor + dt : 0;
    if (this.facedFor > LETS_BE) this.answer = "nothing";
    if (isFaced || !isInReach || !ghost.mayTouch()) return;
    this.take();
  }

  /** By the wrist as they go by, or from under something by the ankle. Nothing of it is seen doing it. */
  private take() {
    const { figure, ghost, spot, world } = this;
    const { audio, heart, player, walkie } = world;
    const nasty = ghost.haunting.aggression >= NASTY && world.hold.stage >= 2;
    const lasts = between(nasty ? HOLDS_NASTY : HOLDS);
    const low = spot.kind === "bed";
    if (!player.collapse.tug(spot.eye, lasts, nasty ? 1 : 0.5, low, nasty && Math.random() < KNEES)) {
      this.answer = "nothing";
      return;
    }
    if (this.shows) figure.hide();
    this.shows = false;
    this.holding = lasts;
    ghost.touched();
    audio.rustle(new Vector3(player.position.x, low ? 0.15 : player.camera.position.y - 0.45, player.position.z));
    if (!walkie.isOff) audio.squelch(0.6);
    if (player.flashlightOn && player.flicker.level === 1) player.flicker.start(Math.min(0.5, lasts), 0.35);
    heart.frighten(0.5);
    world.hold.add("found");
  }

  private hold(dt: number) {
    this.holding! -= dt;
    if (this.holding! > 0) return true;
    this.holding = null;
    const { where } = this;
    const text =
      this.spot.kind === "bed"
        ? vary("note den ankle", [`Something ${where} took hold of my ankle. It let go`, `A hand round my ankle, from ${where}. Cold. Then nothing`, `Something had me by the ankle as I went past. It was ${where}`])
        : vary("note den wrist", [`Something took my wrist as I went past. It was ${where}`, `A hand on my wrist, from ${where}. Cold. It let go`, `Something ${where} had hold of my arm. I turned, and there was nothing`]);
    this.ghost.noteDen(text, 0.35, Infinity);
    // It stays where it was a moment, with nothing to show for it, and goes.
    this.leavesIn = 1.5 + Math.random() * 2;
    return true;
  }

  /** Found, the frightened one runs: out past them and through the nearest way out of the room that isn't theirs, every step heard. */
  private run() {
    const { figure, ghost, spot, world } = this;
    const { audio, clock, player } = world;
    if (this.isOver) return false;
    if (this.shows) figure.hide();
    this.shows = false;
    const ways = world.house.links.filter((l) => l.rooms.includes(this.room) && world.isIndoors(l.point));
    const far = (l: { point: Vector3 }) => flat(l.point, player.position) - 0.4 * flat(l.point, spot.front);
    const way = ways.sort((a, b) => far(b) - far(a))[0];
    const to = way ? way.point : spot.front;
    const toward = new Vector3(to.x - spot.front.x, 0, to.z - spot.front.z);
    const length = Math.max(0.01, toward.length());
    toward.scaleInPlace(1 / length);
    audio.rustle(this.at);
    for (let i = 0; i < RUNS; i++) {
      const at = spot.front.add(toward.scale(Math.min(length, i * RUN_STRIDE)));
      clock.after(0.1 + i * RUN_STEP, () => (figure.small ? audio.smallStep(at) : audio.ghostStep(at, 1.2)));
    }
    const door = way && world.doors.find((d) => d.spec === way);
    if (door && !door.isOpen) clock.after(0.1 + RUNS * RUN_STEP, () => door.isOpen || door.isMoving || door.fling(0.8));
    ghost.noteDen(vary("note den ran", [`Something ran out from ${this.where} as I came up to it`, `It was ${this.where}. It ran. I heard it go`, `Something bolted from ${this.where}, past me and out`]), 0.45);
    // Where it ran to.
    const beyond = way ? way.rooms.find((r) => r !== this.room) : undefined;
    const lands = beyond && world.isIndoors(to) ? to.add(toward.scale(1.2)) : spot.front;
    this.isOver = true;
    ghost.position.set(lands.x, 0, lands.z);
    if (!world.roomAt(ghost.position).contains(ghost.position)) ghost.position.set(spot.front.x, 0, spot.front.z);
    return false;
  }

  /**
   * They've got in to hide, and it's in there. Whether it takes them there and then is the ghost's to say (`Ghost.isIn`);
   * otherwise they're in, their radio off, and it's beside them: a breath in at their ear, and then it isn't. The frightened
   * one is out as they come in.
   */
  joined() {
    if (this.isOver || this.joiner) return;
    if (this.shows) this.figure.hide();
    this.shows = false;
    if (this.ghost.haunting.name === "unaware") return void this.run();
    this.joiner = this.world.player;
    // Put off on the clock, so that for a guest it's run as them (`pursuit.ts`).
    this.world.clock.after(between(BESIDE), () => this.breatheBeside());
  }

  private breatheBeside() {
    const { ghost, spot, world } = this;
    const { hiding } = world.player;
    if (this.isOver || this.holding !== null || this.leavesIn !== null || hiding?.spot !== spot) return;
    const heading = spot.place.heading + Math.PI / 2;
    const ear = spot.eye.add(new Vector3(Math.sin(heading) * 0.25, 0, Math.cos(heading) * 0.25));
    world.audio.breath(ear, true, 1.2);
    world.clock.after(1.3, () => world.audio.breath(ear, false, 0.9));
    hiding.noticed = true;
    ghost.noteDen(vary("note den beside", ["Got in to hide. Something next to me breathed in", "It was in there with me. I heard it breathe, right by my ear", "I wasn't the only one hiding in there"]), 0.7, Infinity);
    this.leavesIn = BESIDE_GOES;
  }

  /** It's out of there, unseen, and stands in front of it. */
  private end() {
    if (this.isOver) return false;
    this.isOver = true;
    this.figure.hide();
    const { front } = this.spot;
    this.ghost.position.set(front.x, 0, front.z);
    return false;
  }

  stop() {
    this.end();
  }
}

/** The middle of their flashlight's beam is on it. */
function isInBeam({ player }: World, at: Vector3) {
  return player.isLighting(at) && player.isFacing(at, BEAM) && player.hasLineOfSight(at);
}
