import { Vector3 } from "./babylon";
import { CROWN, HEAD_FORWARD, HEAD_HEIGHT, HEAD_ONLY, type Figure } from "./figure";
import { FAR_CAUGHT, FAR_HOLDS, farOff, holdsEye, type Glimpse, type Opening } from "./glimpse";
import { DOOR_HEIGHT, type Room } from "./house";
import { shuffled } from "./vary";
import type { HouseWindow } from "./window";
import type { World } from "./world";

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** From the middle of the wall to whoever's at the window, on either side of it. */
const FROM_WALL = 0.36;
/** How near a window the player has to be, from outside and from in, and how far round to the side of it. */
const PANE_NEAREST = 2.2;
const PANE_FURTHEST = { outside: 13, inside: 8 };
const PANE_SQUARE_ON = 0.35;
/** How much of it comes over a sill, or hangs down from the top: its head and the slope of its shoulders, never more. */
const OVER_SILL = 0.44;
const HANGS_DOWN = 0.44;
/** How far its head starts from showing. */
const WELL_HIDDEN = 0.2;

/** How far off it can be behind furniture, and how close up against it. */
const LURK_NEAREST = 2.9;
const LURK_FURTHEST = 12;
const LURK_BEHIND = 1.2;
const LURK_TRIES = { outside: 90, inside: 40 };
/** How close in beside a piece of furniture it gets. */
const LURK_BESIDE = [0.2, 0.4];
const LURK_ROOM = 0.14;
/** Can be seen past or through, unlike what's in the way for them. From out in the yard it doesn't show. */
const THIN = new Set(["chair", "table", "coffee-table", "radio-table", "side-table", "lamp", "globe", "stand", "bucket", "bin"]);
/** How far its head comes up over something. */
const LURK_RISES = 0.3;

const LEAN = 0.25;
const CRANE = 0.45;
/** How far its head comes sideways, leaning and craning. */
const REACH = 0.53;
/** At the top of a doorway: how near the player can be, how far into its own room it is, and how much quicker it all is. */
const LINTEL_NEAREST = 2.6;
const LINTEL_IN = 0.3;
const LINTEL_QUICKER = 0.55;
/** Round the frame, its head is this far under the top of the doorway: higher than anybody's. */
const LINTEL_UNDER = 0.2;

/** It's gone if the player comes any nearer. */
const TOO_NEAR = 1.7;
/** Seconds its fingers are there before the rest of it, and after. */
const FINGERS_FIRST = 0.7;
const FINGERS_LAST = 0.35;

export interface EmergePlan {
  kind: "pane" | "lurk" | "lintel";
  way: "side" | "below" | "above" | "over";
  room: Room;
  /** Where to look to see it. */
  out: Vector3;
  facing: Vector3;
  /** Where its feet would be, out of sight and showing. */
  from: Vector3;
  to: Vector3;
  /** Toward its own right. Upside down is half a turn, throughout. */
  lean: [number, number];
  crane: number;
  grip?: { at: Vector3; across: Vector3 };
  /** Where that leaves the ghost. Null if it's outside the house. */
  stands: Vector3 | null;
  window?: HouseWindow;
}

/** Its own right, facing that way. */
export const rightOf = (facing: Vector3) => Vector3.Cross(Vector3.UpReadOnly, facing);

/** At a window with the player on the other side of it: around the edge, up over the sill, or down from the top, upside down. */
export function planPane(world: World, window: HouseWindow): EmergePlan | null {
  const { player } = world;
  const { curtain, spec } = window;
  if (!curtain.isOpen || curtain.isMoving) return null;
  const middle = new Vector3(spec.x, 0, spec.z);
  const toPlayer = player.position.subtract(middle);
  toPlayer.y = 0;
  const distance = toPlayer.length();
  const isOutside = Vector3.Dot(toPlayer, spec.inward) < 0;
  if (distance < PANE_NEAREST || distance > (isOutside ? PANE_FURTHEST.outside : PANE_FURTHEST.inside)) return null;
  if (Math.abs(Vector3.Dot(toPlayer, spec.inward)) / distance < PANE_SQUARE_ON) return null;

  const facing = spec.inward.scale(isOutside ? -1 : 1);
  const feet = middle.subtract(facing.scale(FROM_WALL));
  // The curtain is bunched at the other end.
  const clear = rightOf(spec.inward);
  const { width, sill, top } = spec;
  const common = { kind: "pane" as const, room: spec.room, facing, stands: isOutside ? feet : null, window };
  const head = (root: Vector3, height: number, along: number) => root.add(facing.scale(HEAD_FORWARD)).addInPlace(clear.scale(along)).addInPlaceFromFloats(0, height, 0);
  const isGood = (hidden: Vector3, out: Vector3) => !player.hasLineOfSight(hidden) && player.hasLineOfSight(out);

  const ways: (() => EmergePlan | null)[] = [
    () => {
      const height = between(Math.max(sill + 0.3, 1.25), top - 0.28);
      const from = feet.add(clear.scale(width / 2 + 0.38));
      from.y = height - HEAD_HEIGHT;
      const out = head(from, HEAD_HEIGHT, -REACH);
      if (!isGood(head(from, HEAD_HEIGHT, 0), out)) return null;
      const toward = Math.sign(Vector3.Dot(rightOf(facing), clear)) * -1;
      const at = middle.add(clear.scale(width / 2 - 0.02)).subtractInPlace(facing.scale(0.1)).addInPlaceFromFloats(0, height - 0.28, 0);
      return { ...common, way: "side", out, from, to: from, lean: [0, toward * LEAN], crane: toward * CRANE, grip: { at, across: facing } };
    },
    () => {
      const along = between(-0.1, width / 2 - 0.25);
      const root = feet.add(clear.scale(along));
      const out = head(root, sill + OVER_SILL / 2, 0);
      if (!isGood(head(root, sill - WELL_HIDDEN, 0), out)) return null;
      const [from, to] = [root.clone(), root.clone()];
      from.y = sill - WELL_HIDDEN - CROWN;
      to.y = sill + OVER_SILL - CROWN;
      const at = middle.add(clear.scale(along + (Math.random() < 0.5 ? 0.2 : -0.25))).subtractInPlace(facing.scale(0.13)).addInPlaceFromFloats(0, sill + 0.015, 0);
      return { ...common, way: "below", out, from, to, lean: [0, 0], crane: between(-0.3, 0.3), grip: { at, across: facing } };
    },
    () => {
      const along = between(-0.1, width / 2 - 0.25);
      const root = feet.add(clear.scale(along));
      const out = head(root, top - HANGS_DOWN / 2, 0);
      if (!isGood(head(root, top + WELL_HIDDEN, 0), out)) return null;
      const [from, to] = [root.clone(), root.clone()];
      from.y = top + WELL_HIDDEN + CROWN;
      to.y = top - HANGS_DOWN + CROWN;
      return { ...common, way: "above", out, from, to, lean: [Math.PI, Math.PI], crane: between(-0.35, 0.35) };
    },
  ];
  for (const way of shuffled(ways)) {
    const plan = way();
    if (plan) return plan;
  }
  return null;
}

/**
 * At the top of an open doorway, from the room beyond it: hanging down from over the top, upside down, or round the side of the
 * frame, higher up than anybody's head would be, with its fingers on the frame.
 */
export function planLintel(world: World, opening: Opening): EmergePlan | null {
  const { player } = world;
  const { link, room, inward, along, doorInside } = opening;
  if (Math.hypot(link.point.x - player.position.x, link.point.z - player.position.z) < LINTEL_NEAREST) return null;
  const facing = inward.scale(-1);
  const common = { kind: "lintel" as const, room, facing, stands: link.point.add(inward.scale(1)) };
  const head = (root: Vector3, height: number, aside = 0) => root.add(facing.scale(HEAD_FORWARD)).addInPlace(along.scale(aside)).addInPlaceFromFloats(0, height, 0);
  const isGood = (hidden: Vector3, out: Vector3) => !player.hasLineOfSight(hidden) && player.hasLineOfSight(out);
  const ways: (() => EmergePlan | null)[] = [1, -1].flatMap((side) => {
    // A door swung into its room is in the way at that end.
    if (side < 0 && doorInside) return [];
    return [
      () => {
        const root = link.point.add(inward.scale(LINTEL_IN)).addInPlace(along.scale(side * (link.width / 2 - between(0.18, 0.3))));
        const out = head(root, DOOR_HEIGHT - HANGS_DOWN / 2);
        if (!isGood(head(root, DOOR_HEIGHT + WELL_HIDDEN), out)) return null;
        const [from, to] = [root.clone(), root.clone()];
        from.y = DOOR_HEIGHT + WELL_HIDDEN + CROWN;
        to.y = DOOR_HEIGHT - HANGS_DOWN + CROWN;
        return { ...common, way: "above", out, from, to, lean: [Math.PI, Math.PI], crane: between(-0.35, 0.35) };
      },
      () => {
        const height = DOOR_HEIGHT - LINTEL_UNDER;
        const from = link.point.add(inward.scale(0.4)).addInPlace(along.scale(side * (link.width / 2 + 0.38)));
        from.y = height - HEAD_HEIGHT;
        const out = head(from, HEAD_HEIGHT, -side * REACH);
        if (!isGood(head(from, HEAD_HEIGHT), out)) return null;
        const toward = Math.sign(Vector3.Dot(rightOf(facing), along.scale(-side)));
        const at = link.point.add(inward.scale(0.04)).addInPlace(along.scale(side * (link.width / 2 - 0.02))).addInPlaceFromFloats(0, height - 0.28, 0);
        return { ...common, way: "side", out, from, to: from, lean: [0, toward * LEAN], crane: toward * CRANE, grip: { at, across: facing } };
      },
    ];
  });
  for (const way of shuffled(ways)) {
    const plan = way();
    if (plan) return plan;
  }
  return null;
}

/** Somewhere around the outside of a piece of furniture. */
function besideSomething({ obstacles }: Room) {
  const { minX, maxX, minZ, maxZ } = obstacles[Math.floor(Math.random() * obstacles.length)];
  const off = between(LURK_BESIDE[0], LURK_BESIDE[1]);
  const end = Math.random() < 0.5;
  if (Math.random() < 0.5) return new Vector3(end ? minX - off : maxX + off, 0, between(minZ, maxZ));
  return new Vector3(between(minX, maxX), 0, end ? minZ - off : maxZ + off);
}

/** Through one of its windows with the curtain open. Cloth stops nothing else that looks. */
function isThroughGlass({ player, windows }: World, room: Room, point: Vector3) {
  const from = player.position;
  return windows.some(({ spec, curtain }) => {
    if (spec.room !== room || !curtain.isOpen) return false;
    const beyond = (p: Vector3) => (p.x - spec.x) * spec.inward.x + (p.z - spec.z) * spec.inward.z;
    const [a, b] = [beyond(from), beyond(point)];
    if (a * b >= 0) return false;
    const { x, y, z } = Vector3.Lerp(from, point, a / (a - b));
    const along = Math.abs((x - spec.x) * spec.inward.z - (z - spec.z) * spec.inward.x);
    return along < spec.width / 2 && y > spec.sill && y < spec.top;
  });
}

/** Behind something in a room, hidden by it from where the player is, with somewhere to look out from. */
export function planLurk(world: World, room: Room): EmergePlan | null {
  const { player, doors } = world;
  // Nothing in the room to be behind.
  if (room.obstacles.length === 0) return null;
  const isOutside = !world.isIndoors(player.position);
  if (isOutside && !world.windows.some((w) => w.spec.room === room && w.curtain.isOpen && player.hasLineOfSight(w.center))) return null;
  const isShown = (point: Vector3) => player.hasLineOfSight(point) && (!isOutside || isThroughGlass(world, room, point));
  const isFurniture = (point: Vector3) => {
    const blocker = player.blockerTo(point);
    return blocker !== null && blocker.gap < LURK_BEHIND && blocker.mesh.name !== "wall" && (isOutside || !THIN.has(blocker.mesh.name)) && !doors.some((d) => d.mesh === blocker.mesh);
  };
  for (let i = 0; i < (isOutside ? LURK_TRIES.outside : LURK_TRIES.inside); i++) {
    const stands = besideSomething(room);
    if (!room.isClear(stands, LURK_ROOM)) continue;
    const facing = player.position.subtract(stands);
    facing.y = 0;
    const distance = facing.length();
    if (distance < LURK_NEAREST || distance > LURK_FURTHEST) continue;
    facing.normalize();
    const head = stands.add(facing.scale(HEAD_FORWARD));
    const at = (height: number, along = 0) => head.add(rightOf(facing).scaleInPlace(along)).addInPlaceFromFloats(0, height, 0);
    const root = (height: number) => new Vector3(stands.x, height - HEAD_HEIGHT, stands.z);
    const common = { kind: "lurk" as const, room, facing, stands };

    const low = between(0.2, 1.1);
    if (isFurniture(at(low)) && isFurniture(at(low + CROWN - HEAD_HEIGHT))) {
      const out = at(low + LURK_RISES);
      if (isShown(out)) return { ...common, way: "over", out, from: root(low), to: root(low + LURK_RISES), lean: [0, 0], crane: between(-0.4, 0.4) };
    }
    const high = between(0.8, 1.6);
    if (!isFurniture(at(high)) || player.hasLineOfSight(at(high - 0.35))) continue;
    for (const side of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      const out = at(high - 0.06, side * REACH);
      if (isShown(out)) return { ...common, way: "side", out, from: root(high), to: root(high), lean: [0, side * LEAN], crane: side * CRANE };
    }
  }
  return null;
}

/** There's light on it, or it's against a window, so that something can be made out. */
export function canBeMadeOut(world: World, plan: EmergePlan) {
  const { player } = world;
  if (plan.kind === "pane") return true;
  return world.roomAt(plan.out).lit || (player.flashlightOn && player.flicker.level > 0 && player.isFacing(plan.out, 0.8));
}

/**
 * Looks out at the player from behind something. Caught in the corner of the eye it comes out slowly, stops dead when they
 * turn to it, and is gone. Where they're already looking it's only there for a moment.
 */
export class Emerge implements Glimpse {
  readonly kind: "pane" | "lurk" | "lintel";
  readonly room: Room;
  seenFor = 0;
  private out = 0;
  private age = 0;
  private leaving = false;
  private gone = 0;
  private pace: { out: number; hold: number; caught: number; back: number };

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: EmergePlan,
    /** They're looking right at it as it comes. */
    private direct: boolean,
  ) {
    this.kind = plan.kind;
    this.room = plan.room;
    this.pace = direct
      ? { out: between(0.15, 0.3), hold: between(0.15, 0.35), caught: Infinity, back: between(0.08, 0.14) }
      : { out: between(1.1, 1.9), hold: between(2.5, 4.5), caught: between(0.15, 0.28), back: between(0.15, 0.26) };
    // Far off it waits longer, and lets itself be looked at longer, or it's only ever written down and never seen.
    if (!direct) {
      const far = farOff(world, plan.out);
      Object.assign(this.pace, { hold: this.pace.hold * (1 + FAR_HOLDS * far), caught: this.pace.caught * (1 + FAR_CAUGHT * far) + holdsEye(world) });
    }
    // Up there it's quicker, so that it's hard to say it was there at all.
    if (plan.kind === "lintel") Object.assign(this.pace, { out: this.pace.out * LINTEL_QUICKER, hold: this.pace.hold * LINTEL_QUICKER });
    const { grip } = plan;
    // What it holds on to is between it and where it's seen.
    if (grip) figure.holdEdge(grip.at, grip.across, plan.way === "below", plan.from);
    figure.face(plan.facing);
    this.place();
    figure.show({ tail: HEAD_ONLY });
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    const { pace, plan, figure, direct } = this;
    this.age += dt;
    if (looking) this.seenFor += dt;
    const lead = plan.grip && !direct ? FINGERS_FIRST : 0;
    if (!this.leaving) {
      const isShut = plan.window && !plan.window.curtain.isOpen;
      const near = Vector3.Distance(this.world.player.position, this.head) < TOO_NEAR;
      this.leaving = this.seenFor > pace.caught || this.age > lead + pace.out + pace.hold || near || isShut === true;
    }
    const was = this.out;
    if (this.leaving) this.out -= dt / pace.back;
    // It doesn't move while it's being looked at, unless that's all there's time for.
    else if (this.age > lead && (direct || !looking)) this.out += dt / pace.out;
    this.out = Math.min(1, Math.max(0, this.out));
    // Placed only as it moves, since placing it counts as moving it.
    if (this.out !== was) this.place();
    if (!this.leaving || this.out > 0) return true;
    // Its fingers let go last.
    figure.hideBody();
    this.gone += dt;
    if (plan.grip && !direct && this.gone < FINGERS_LAST) return true;
    // Seen at the glass, it may leave what it saw them leave there (`Fog`).
    if (plan.kind === "pane" && plan.window && this.seenFor > 0) this.world.fog.imitate(plan.window, this.figure.head);
    figure.hide();
    return false;
  }

  private place() {
    const { plan, figure, out } = this;
    const eased = out * out * (3 - 2 * out);
    Vector3.LerpToRef(plan.from, plan.to, eased, figure.root.position);
    figure.pose(plan.lean[0] + (plan.lean[1] - plan.lean[0]) * eased, plan.way === "side" ? plan.crane * eased : plan.crane);
  }
}
