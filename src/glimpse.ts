import { Vector3 } from "./babylon";
import { ALL, HEAD_FORWARD, HEAD_HEIGHT, type Figure } from "./figure";
import { SMALL } from "./shadowForm";
import { rightOf } from "./emerge";
import type { Door } from "./door";
import { PASSAGES, type Link, type Room } from "./house";
import type { World } from "./world";

const SURE = Math.cos(0.38);
/** From this many metres off something is hard to make out, and this many more is as hard as it gets. */
const FAR_FROM = 3;
const FAR_OVER = 6;

/** 0 up close, to 1 far enough off that it's small and hard to make out. */
export function farOff(world: World, at: Vector3) {
  const { position } = world.player;
  return Math.min(1, Math.max(0, (Math.hypot(at.x - position.x, at.z - position.z) - FAR_FROM) / FAR_OVER));
}

/** How much longer a peek waits to be looked at, and lets itself be looked at, all the way off. Small, it takes longer to see. */
export const FAR_HOLDS = 0.4;
export const FAR_CAUGHT = 1.5;
/** From the middle of a wall to just behind its face. */
const BEHIND_WALL = 0.4;
const CROSSING_DEPTH = 0.85;
/** Metres per second, at its slowest and fastest. */
const CROSSING_SPEED = [1.2, 1.9];
/** How unevenly it goes, and how often. */
const HITCH = 0.6;
const HITCHES = 2.3;
/**
 * How often it stops on the way, if it's being watched, and for how long, by stage of the hold, and how fast it then goes.
 * Before it has noticed them it's only going somewhere, and never stops to look.
 */
const HALTS_CHANCE = [0, 0.3, 0.5, 0.6];
const HALTS_FOR = [0, 0.22, 0.4, 0.6];
const CROSSING_GONE = 4.5;
/**
 * Walking across: never nearer them than this anywhere on its way, so it's somebody over there and not beside them. If they
 * close on it by this much while it goes, it hurries off out of sight as when it's done looking, and this near it's just gone.
 */
export const CROSSING_NEAREST = 4.5;
const CROSSING_CLOSED = 0.7;
const CROSSING_TOO_NEAR = 3;
/** Across, fast, never where they're looking: metres per second, and how far its head hangs. */
const DASH_SPEED = [4.2, 5.6];
const DASH_STOOPS = 0.3;
/** How far its neck turns, looking back, and how fast, per second. */
const HALT_TURN = 1.35;
const HALT_TURNS = 22;
/**
 * Walking on after it stopped and looked, how fast its head goes back to how it holds it, a second: it snapped back in one frame,
 * which was a puppet's (2026-12-11). Unhurried, so for a moment it's walking on still looking at them.
 */
const HEAD_BACK = 4;
/**
 * Round a corner of its way it turns as somebody walking does, beginning before it gets there: toward a point this far on along
 * its way, and at most this fast a second. It turned all at once at each corner, like a piece moved on a board.
 */
const LOOKS_ON = 0.6;
const TURNS = 9;
/** Come too near, and seen, it thins to nothing over this long as it hurries on, instead of being there and then not. */
const THINS_AWAY = 0.35;

const PEEK_LEAN = 0.25;
const PEEK_CRANE = 0.45;
/** How far back from the edge it stands, and how far its head comes sideways. */
const PEEK_ASIDE = 0.38;
const PEEK_REACH = 0.53;
/** Seconds to come out, slowly. */
const PEEK_OUT = 1.6;
/** Never with the player any nearer than this. */
const PEEK_NEAREST = 1.8;
/**
 * Seconds of being looked straight at before it pulls back, how long that takes, and of nobody looking before it gives up.
 * As often as not a little less.
 */
const PEEK = { caught: 0.3, back: 0.3, hold: 6 };
const SHORTER_PEEK = { caught: 0.2, back: 0.22, hold: 4.5 };

/**
 * Seconds more it lets itself be looked at before it goes, by stage of the hold. At first it's gone the moment it's seen; once
 * it's curious about them it holds their eye a beat. How fast it goes is never changed: that's what makes it unsettling.
 */
const HOLDS_EYE = [0, 0, 0.25, 0.4];
/** And more for having been seen and not looked at, up to this at its boldest. */
const BOLDER_EYE = 0.25;
export const holdsEye = (world: World) => HOLDS_EYE[world.hold.stage] + BOLDER_EYE * Math.max(0, world.habits.emboldened);
/**
 * How often, having been seen and pulled back, it looks again from the same place, by stage: what tells them it's curious.
 * Seconds they have to look elsewhere first, the most it waits for that, and how long it takes to come out again.
 */
const COMES_BACK = [0, 0.25, 0.45, 0.35];
const BACK_AFTER = 0.8;
const BACK_WITHIN = 7;
const BACK_OUT = 1;
/** Cosine: looking this nearly toward it counts as not having looked away. */
const EDGE_OF_VIEW = 0.75;

/** A way through to the room the ghost is in, as seen from the other side. */
export interface Opening {
  link: Link;
  /** The ghost's side. */
  room: Room;
  /** Unit vectors: into the ghost's room, and along the wall toward larger x or z. */
  inward: Vector3;
  along: Vector3;
  /** A door that swings into the ghost's room, and so stands in the way at the low end. */
  doorInside: boolean;
}

/** Showing part of itself, or only in passing. No sting, and it's over before the player can be sure, unless they're quick. */
export interface Glimpse {
  kind: "peek" | "cross" | "dash" | "pane" | "lurk" | "lintel" | "guise" | "seeming" | "loom" | "afar" | "gap" | "end" | "behind" | "pass" | "routine" | "caught" | "audience" | "flashed" | "spot" | "waits" | "uniform" | "outside" | "beyond" | "den" | "rim";
  room: Room;
  /** Where to look to see it. */
  readonly head: Vector3;
  /** Seconds the player has had a clear look. */
  seenFor: number;
  /** Their nerves, not the ghost: it isn't moved for it, nor counted as having shown itself. */
  readonly isMistaken?: boolean;
  /** False once it's over. */
  update(dt: number, looking: boolean): boolean;
  /** Ends it early. */
  stop?(): void;
}

/** Open doorways and arches of a room with the player somewhere beyond them. */
export function openingsInto(world: World, room: Room, allow?: Door): Opening[] {
  return world.house.links
    .filter((link) => link.rooms.includes(room) && world.player.room !== room)
    .map((link) => ({ link, door: world.doors.find((d) => d.spec === link) }))
    // Or the door it has just opened itself, standing open enough to look round, still swinging or not.
    .filter(({ door }) => !door || (door.isWide && !door.isMoving) || (door === allow && door.isOpen))
    .map(({ link, door }) => {
      const other = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      const acrossX = room.maxX <= other.minX || room.minX >= other.maxX;
      const toward = acrossX ? Math.sign(room.minX + room.maxX - other.minX - other.maxX) : Math.sign(room.minZ + room.maxZ - other.minZ - other.maxZ);
      const inward = acrossX ? new Vector3(toward, 0, 0) : new Vector3(0, 0, toward);
      const along = acrossX ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
      let doorInside = false;
      if (door) {
        const open = door.spec.shutAngle + (door.spec.turn * Math.PI) / 2;
        doorInside = Vector3.Dot(new Vector3(Math.sin(open), 0, Math.cos(open)), inward) > 0;
      }
      return { link, room, inward, along, doorInside };
    });
}

const at = ({ link }: Opening, inward: Vector3, along: Vector3, side: number, y = 0) =>
  link.point.add(inward).addInPlace(along.scale(side)).addInPlaceFromFloats(0, y, 0);

/** Somewhere to lean out from that the player can't see behind, but whose edge they can. */
/** `small`, it's somebody small who looks round the edge, low down. */
export function planPeek(world: World, opening: Opening, small = false) {
  const { link, along } = opening;
  const { player } = world;
  const offset = Vector3.Dot(player.position.subtract(link.point), along);
  // The side the player is on hides it best: they see further into the other one.
  const side = Math.abs(offset) < 0.4 ? (Math.random() < 0.5 ? 1 : -1) : Math.sign(offset);
  return peekFrom(world, opening, side, small) ?? peekFrom(world, opening, -side, small);
}

function peekFrom({ player }: World, opening: Opening, side: number, small: boolean) {
  const { link, inward, along, doorInside } = opening;
  if (side < 0 && doorInside) return null;
  // Small, it hardly stoops, and is a third nearer the edge: a child's head comes round a doorframe not far from it.
  const crouch = Math.random() * (small ? 0.1 : 0.75);
  const eyes = small ? SMALL.build.head : HEAD_HEIGHT;
  const forward = small ? SMALL.build.headForward : HEAD_FORWARD;
  const scale = small ? 0.66 : 1;
  const feet = at(opening, inward.scale(BEHIND_WALL), along, side * (link.width / 2 + PEEK_ASIDE * scale), -crouch);
  const hidden = feet.add(new Vector3(0, eyes, 0)).subtractInPlace(inward.scale(forward));
  const out = hidden.add(along.scale(-side * PEEK_REACH * scale)).addInPlaceFromFloats(0, -0.06 * scale, 0);
  if (player.hasLineOfSight(hidden) || !player.hasLineOfSight(out)) return null;
  // Not if its shoulder would already show.
  if (player.hasLineOfSight(feet.add(new Vector3(0, eyes - 0.35 * scale, 0)))) return null;
  return { opening, side, feet, hidden, out, small };
}

export class Peek implements Glimpse {
  readonly kind = "peek";
  readonly room: Room;
  seenFor = 0;
  private lean = 0;
  private age = 0;
  private leaving = false;
  private pace: typeof PEEK;
  /** Seconds they've looked at it since it last came out. */
  private looked = 0;
  private readonly returns: boolean;
  /** Which way it leans and cranes, toward its own right or left. */
  private readonly toward: number;
  /** It looked again, after it had pulled back. */
  hasReturned = false;
  /** Out of sight, waiting for them to look elsewhere. */
  private waiting = false;
  private waited = 0;
  private away = 0;
  private out: number;
  /** As it was shown the first time, since hiding between looks turns them pale. */
  redEyes = false;
  /**
   * How it looked the first time, kept for when it looks again: shown afresh, its face, eyes, bulk and the turn of its head were
   * rolled again, and what came back was somebody else.
   */
  private kept: { looks: number[]; bulk: number } | null = null;

  constructor(
    private world: World,
    private figure: Figure,
    private plan: NonNullable<ReturnType<typeof planPeek>>,
    /** Seconds to come out, when there's no time to do it slowly. */
    out = PEEK_OUT,
  ) {
    this.out = out;
    this.room = plan.opening.room;
    // Its own right, when facing out through the opening.
    const { inward, along } = plan.opening;
    this.toward = Math.sign(Vector3.Dot(Vector3.Cross(Vector3.UpReadOnly, inward.scale(-1)), along.scale(-plan.side)));
    const { caught, back, hold } = Math.random() < 0.5 ? PEEK : SHORTER_PEEK;
    const far = farOff(world, plan.out);
    this.pace = { caught: caught * (1 + FAR_CAUGHT * far) + holdsEye(world), back, hold: hold * (1 + FAR_HOLDS * far) };
    this.returns = Math.random() < COMES_BACK[world.hold.stage];
    this.place();
  }

  private place() {
    const { figure, plan } = this;
    const { opening, feet } = plan;
    figure.root.position.copyFrom(feet);
    figure.face(opening.inward.scale(-1));
    this.tip();
    if (plan.small) figure.stature = 1;
    figure.show({ tail: ALL, small: plan.small });
    if (this.kept) {
      figure.looks = this.kept.looks;
      figure.bulk = this.kept.bulk;
    } else this.kept = { looks: figure.looks, bulk: figure.bulk };
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    if (this.waiting) return this.waitToLookAgain(dt);
    this.age += dt;
    if (looking) {
      this.seenFor += dt;
      this.looked += dt;
    }
    const near = Vector3.Distance(this.world.player.position, this.head) < PEEK_NEAREST;
    if (!this.leaving && (this.looked > this.pace.caught || this.age > this.pace.hold || near)) {
      this.leaving = true;
      // Something to turn around for, when it's already too late.
      // Small, bare feet going away: the hiding child's, so the ear can't tell either.
      if (this.plan.small) this.world.audio.smallStep(this.plan.feet);
      else this.world.audio.ghostStep(this.plan.feet);
    }
    this.lean = Math.min(1, Math.max(0, this.lean + (this.leaving ? -dt / this.pace.back : dt / this.out)));
    this.tip();
    if (!this.leaving || this.lean > 0) return true;
    this.figure.hide();
    // Seen, and curious about them: once they look away, it may look again.
    if (this.returns && !this.hasReturned && this.looked > 0 && !near) {
      this.waiting = true;
      return true;
    }
    return false;
  }

  /** Behind the edge, until they look elsewhere long enough. Then it comes out again, slowly, for when they look back. */
  private waitToLookAgain(dt: number) {
    const { player } = this.world;
    const { hidden, out } = this.plan;
    this.waited += dt;
    if (this.waited > BACK_WITHIN || player.room === this.room) return false;
    this.away = player.isFacing(out, EDGE_OF_VIEW) ? 0 : this.away + dt;
    if (this.away < BACK_AFTER) return true;
    // Only if it's still where they'd see the edge and not behind it.
    if (player.hasLineOfSight(hidden) || !player.hasLineOfSight(out) || Vector3.Distance(player.position, out) < PEEK_NEAREST + 0.5) return true;
    this.waiting = false;
    this.hasReturned = true;
    this.leaving = false;
    this.looked = 0;
    this.age = 0;
    this.out = BACK_OUT;
    this.place();
    this.figure.redEyes = this.redEyes;
    return true;
  }

  private tip() {
    const { toward } = this;
    const eased = this.lean * this.lean * (3 - 2 * this.lean);
    this.figure.pose(toward * PEEK_LEAN * eased, toward * PEEK_CRANE * eased);
  }
}

const head = (p: Vector3) => p.add(new Vector3(0, 1.8, 0));
const chest = (p: Vector3) => p.add(new Vector3(0, 1.1, 0));

/** Where they'll be and which way they'll face, so many seconds on, going and turning as they are. */
export interface View {
  at: Vector3;
  forward: Vector3;
}

export function ahead({ player }: World, seconds: number): View {
  const { forward } = player;
  const turn = player.turning * seconds;
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  // Toward their right is toward larger yaw: x and z turned together, the tilt kept.
  const turned = new Vector3(forward.x * cos + forward.z * sin, forward.y, forward.z * cos - forward.x * sin);
  return { at: player.position.add(player.pace.scale(seconds)), forward: turned };
}

/** Would be in the picture, nothing in the way, seen from there. */
export function wouldSee(world: World, view: View, point: Vector3) {
  const { player } = world;
  const engine = world.scene.getEngine();
  const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
  const across = Math.atan(Math.tan(player.camera.fov / 2) * aspect) * player.visible.x;
  return Vector3.Dot(view.forward, point.subtract(view.at).normalize()) > Math.cos(across) && player.hasLineOfSight(point, view.at);
}

/** Out of their sight, now and from where they'll be. */
const isHidden = ({ player }: World, p: Vector3, from: Vector3) =>
  !player.hasLineOfSight(head(p)) && !player.hasLineOfSight(chest(p)) && (from.equals(player.position) || (!player.hasLineOfSight(head(p), from) && !player.hasLineOfSight(chest(p), from)));

/**
 * A straight walk across behind an opening, starting and ending out of the player's sight. Given where they'll be, its ends
 * are out of sight from there too, and its middle is what they'll see from there.
 */
export function planCrossing(world: World, opening: Opening, nearest = 0, from = world.player.position): CrossingPlan | null {
  const { link, room, inward, along, doorInside } = opening;
  const { player } = world;
  if (doorInside) return null;
  const point = (side: number) => at(opening, inward.scale(CROSSING_DEPTH), along, side);
  const end = (sign: number) => {
    for (let beyond = 0.4; beyond <= 2; beyond += 0.2) {
      const p = point(sign * (link.width / 2 + beyond));
      if (!room.isClear(p, 0.25)) return null;
      if (isHidden(world, p, from)) return p;
    }
    return null;
  };
  const a = end(-1);
  const b = end(1);
  const middle = point(0);
  if (!a || !b || !room.isClear(middle, 0.25) || !player.hasLineOfSight(head(middle), from)) return null;
  // The nearest it comes anywhere along its way, not only at its ends and middle.
  const share = Math.max(0, Math.min(1, ((player.position.x - a.x) * (b.x - a.x) + (player.position.z - a.z) * (b.z - a.z)) / Math.max(1e-6, (b.x - a.x) ** 2 + (b.z - a.z) ** 2)));
  if (Math.hypot(a.x + (b.x - a.x) * share - player.position.x, a.z + (b.z - a.z) * share - player.position.z) < nearest) return null;
  return Math.random() < 0.5 ? { room, from: a, to: b, middle: head(middle) } : { room, from: b, to: a, middle: head(middle) };
}

export interface CrossingPlan {
  room: Room;
  from: Vector3;
  to: Vector3;
  /** Where its head is when it's most in sight. */
  middle: Vector3;
  /** Corners on its way between, in order. */
  via?: Vector3[];
}

/**
 * Down a passage: how far off its way has to be, and the furthest; how far into the rooms either side it may start and end,
 * the first of these out of sight, and how far out into the passage it comes.
 */
const HALL_NEAREST = 3.5;
const HALL_FURTHEST = 15;
const HALL_INTO = [0.8, 1.2, 1.6, 2];
const HALL_OUT = 0.7;
/** The longest way across the passage, door to door. */
const HALL_ACROSS = 6;
/** Straight ahead down the passage, only this far off: further, too small and quick to be sure of. */
const HALL_AHEAD = 7.5;
const HALL_AHEAD_COS = 0.9;

/** A unit vector along the floor, from `room` through the link to the room on its other side. */
function outOf(link: Link, room: Room) {
  const other = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
  const acrossX = room.maxX <= other.minX || room.minX >= other.maxX;
  return acrossX ? new Vector3(Math.sign(other.minX + other.maxX - room.minX - room.maxX), 0, 0) : new Vector3(0, 0, Math.sign(other.minZ + other.maxZ - room.minZ - room.maxZ));
}

/** The nearest point straight into a room from a doorway, clear and out of their sight. */
function hiddenIn(world: World, room: Room, point: Vector3, inward: Vector3) {
  for (const depth of HALL_INTO) {
    const p = point.add(inward.scale(depth));
    if (!room.isClear(p, 0.25)) return null;
    if (isHidden(world, p, world.player.position)) return p;
  }
  return null;
}

/**
 * Out of one doorway off the passage they're in and into another, at speed, well down it from them: a room it starts out of
 * sight in, the passage, and a room it's gone into. Off to the side of where they look, or far enough down it straight ahead.
 */
export function planHallDash(world: World, couldStart: (at: Vector3) => boolean): CrossingPlan | null {
  const { player } = world;
  const hall = player.room;
  if (!world.isIndoors(player.position) || !PASSAGES.includes(hall.name)) return null;
  const open = world.house.links.filter((link) => {
    if (!link.rooms.includes(hall)) return false;
    const door = world.doors.find((d) => d.spec === link);
    if (door && !(door.isWide && !door.isMoving)) return false;
    const far = Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z);
    return far > HALL_NEAREST && far < HALL_FURTHEST;
  });
  const plans: CrossingPlan[] = [];
  for (const start of open) {
    const from = start.rooms[0] === hall ? start.rooms[1] : start.rooms[0];
    const out = outOf(start, from);
    const a = hiddenIn(world, from, start.point, out.scale(-1));
    const exit = start.point.add(out.scale(HALL_OUT));
    if (!a || !couldStart(a) || !hall.isClear(exit, 0.25)) continue;
    for (const end of open) {
      if (end === start) continue;
      const into = end.rooms[0] === hall ? end.rooms[1] : end.rooms[0];
      if (into === from) continue;
      const back = outOf(end, hall);
      const entry = end.point.add(back.scale(-HALL_OUT));
      const across = Math.hypot(entry.x - exit.x, entry.z - exit.z);
      if (across > HALL_ACROSS || !hall.isClear(entry, 0.25)) continue;
      const b = hiddenIn(world, into, end.point, back);
      if (!b) continue;
      // Its way in the passage: every bit of it clear, none of it near them.
      const along = (t: number) => Vector3.Lerp(exit, entry, t);
      let ok = true;
      for (let t = 0; t <= 1 && ok; t += 0.2) {
        const p = along(t);
        ok = hall.isClear(p, 0.25) && Math.hypot(p.x - player.position.x, p.z - player.position.z) > HALL_NEAREST;
      }
      if (!ok) continue;
      const middle = head(along(0.5));
      if (!player.canSee(middle)) continue;
      const far = Math.hypot(middle.x - player.position.x, middle.z - player.position.z);
      if (player.isFacing(middle, HALL_AHEAD_COS) && far < HALL_AHEAD) continue;
      plans.push({ room: hall, from: a, to: b, middle, via: [exit, entry] });
    }
  }
  return plans.length ? plans[Math.floor(Math.random() * plans.length)] : null;
}

export class Crossing implements Glimpse {
  readonly kind: "cross" | "dash";
  readonly room: Room;
  seenFor = 0;
  private gone = 0;
  private age = 0;
  private length: number;
  private direction: Vector3;
  /** Its way, corner to corner, and how far along that each corner is. */
  private points: Vector3[];
  private marks: number[];
  private leg = 0;
  private speed = CROSSING_SPEED[0] + Math.random() * (CROSSING_SPEED[1] - CROSSING_SPEED[0]);
  private isLookingBack = false;
  private turned = 0;
  private halting = 0;
  /** Which way it faces as it goes, eased round its corners. */
  private yaw: number;
  /** Seconds it has been thinning away for, come too near; below zero, it isn't. */
  private thinning = -1;
  /** How far they were from its way when it set off, and whether it's been put to flight by them coming at it. */
  private startedAt = Infinity;
  private fled = false;

  constructor(
    private world: World,
    private figure: Figure,
    private plan: CrossingPlan,
    /** Gone across in a moment, too fast to stop or be sure of. */
    private isDash = false,
  ) {
    this.kind = isDash ? "dash" : "cross";
    this.room = plan.room;
    const { stage } = world.hold;
    if (Math.random() < HALTS_CHANCE[stage]) this.halting = HALTS_FOR[stage];
    if (isDash) {
      this.speed = DASH_SPEED[0] + Math.random() * (DASH_SPEED[1] - DASH_SPEED[0]);
      this.halting = 0;
    }
    this.startedAt = this.toWay;
    this.points = [plan.from, ...(plan.via ?? []), plan.to];
    this.marks = [0];
    for (let i = 1; i < this.points.length; i++) this.marks.push(this.marks[i - 1] + Vector3.Distance(this.points[i - 1], this.points[i]));
    this.length = this.marks[this.marks.length - 1];
    this.direction = this.points[1].subtract(this.points[0]).normalize();
    figure.root.position.copyFrom(plan.from);
    this.yaw = Math.atan2(this.direction.x, this.direction.z);
    figure.face(this.direction);
    this.upright();
    this.turned = isDash ? 0 : figure.rest.turn;
    figure.stature = 0.95 + Math.random() * 0.14;
    figure.show({ small: figure.maySmall() });
  }

  get head() {
    return this.figure.head;
  }

  /** As it goes: head down and away, if it's in a hurry. */
  private upright() {
    if (this.isDash) this.figure.pose(0, 0, 0, DASH_STOOPS);
    else this.figure.pose();
  }

  /** Where it ends up. */
  get end() {
    // Cut short by them coming close, it's where it had got to, not the far end it never reached.
    return this.gone >= this.length ? this.plan.to : this.along(this.gone);
  }

  /** The point so far along its way. */
  private along(gone: number) {
    const { points, marks } = this;
    let i = 0;
    while (i < marks.length - 2 && gone > marks[i + 1]) i++;
    return points[i].add(points[i + 1].subtract(points[i]).normalize().scale(Math.min(gone, marks[i + 1]) - marks[i]));
  }

  private get distance() {
    const { position } = this.world.player;
    const at = this.figure.root.position;
    return Math.hypot(at.x - position.x, at.z - position.z);
  }

  /** How far they are from the middle of its way: their coming nearer, not its going across. */
  private get toWay() {
    const { position } = this.world.player;
    const { middle } = this.plan;
    return Math.hypot(middle.x - position.x, middle.z - position.z);
  }

  update(dt: number, looking: boolean) {
    if (looking) this.seenFor += dt;
    this.age += dt;
    if (this.thinning >= 0) {
      this.thinning += dt;
      this.figure.fade(Math.max(0, 1 - this.thinning / THINS_AWAY));
      if (this.thinning >= THINS_AWAY) {
        this.figure.hide();
        return false;
      }
    } else if (!this.isDash) {
      if (this.distance < CROSSING_TOO_NEAR) {
        // Not watched, there's nothing to see go.
        if (!this.world.player.canSee(this.head)) {
          this.figure.hide();
          return false;
        }
        this.thinning = 0;
        this.halting = 0;
        this.speed = CROSSING_GONE;
      }
      if (!this.fled && this.toWay < this.startedAt - CROSSING_CLOSED) {
        this.fled = true;
        this.halting = 0;
        this.speed = CROSSING_GONE;
      }
    }
    const isHalfway = Math.abs(this.gone - this.length / 2) < 0.25;
    if (this.halting > 0 && looking && isHalfway) {
      // Stops, its head turned to them. Then it's gone.
      this.halting -= dt;
      if (this.halting <= 0) this.speed = CROSSING_GONE;
      const { figure, world } = this;
      const to = world.player.position.subtract(figure.root.position);
      const turn = Math.atan2(Vector3.Dot(to, rightOf(this.direction)), Vector3.Dot(to, this.direction));
      this.turned += (Math.max(-HALT_TURN, Math.min(HALT_TURN, turn)) - this.turned) * (1 - Math.exp(-HALT_TURNS * dt));
      figure.pose(0, 0, this.turned, figure.rest.bow);
      this.isLookingBack = true;
      return true;
    }
    // It may have been left looking back: its head comes round to the front again as it walks on.
    if (this.isLookingBack) {
      const { turn, bow } = this.figure.rest;
      this.turned += (turn - this.turned) * (1 - Math.exp(-HEAD_BACK * dt));
      if (Math.abs(turn - this.turned) < 0.02) {
        this.isLookingBack = false;
        this.turned = turn;
        this.upright();
      } else this.figure.pose(0, 0, this.turned, bow);
    }
    this.gone += this.speed * (this.isDash ? 1 : 1 + HITCH * Math.sin(this.age * HITCHES * Math.PI * 2)) * dt;
    this.figure.root.position.copyFrom(this.along(Math.min(this.gone, this.length)));
    // Round a corner of its way, it turns to where it's going next, starting a little before it.
    let leg = this.leg;
    while (leg < this.marks.length - 2 && this.gone > this.marks[leg + 1]) leg++;
    if (leg !== this.leg) {
      this.leg = leg;
      this.direction = this.points[leg + 1].subtract(this.points[leg]).normalize();
    }
    const at = this.figure.root.position;
    const on = this.along(Math.min(this.gone + LOOKS_ON, this.length)).subtractInPlace(at);
    const toward = Math.hypot(on.x, on.z) > 0.05 ? Math.atan2(on.x, on.z) : Math.atan2(this.direction.x, this.direction.z);
    const by = Math.atan2(Math.sin(toward - this.yaw), Math.cos(toward - this.yaw));
    // Only told when it turns, since a guest's game is told each time (`mirror.ts`).
    if (Math.abs(by) > 1e-4) {
      this.yaw += Math.sign(by) * Math.min(Math.abs(by), Math.abs(by) * (1 - Math.exp(-TURNS * dt)) + 0.5 * dt);
      this.figure.face(new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
    }
    if (this.gone < this.length) return true;
    this.figure.hide();
    return false;
  }
}

/** The player has a clear look: near the middle of their view, and lit. */
export function isLookedAt(world: World, head: Vector3, needsLight = true, inView?: boolean) {
  const { player } = world;
  // Something held up to read is in the way.
  if (world.finds.isReading) return false;
  return player.isFacing(head, SURE) && (!needsLight || world.roomAt(head).lit || player.isLighting(head)) && (inView ?? player.canSee(head));
}
