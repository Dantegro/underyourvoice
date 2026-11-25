import { Vector3, type Mesh } from "./babylon";
import type { Ghost } from "./ghost";
import type { Link, Room } from "./house";
import { Kit, type Vec } from "./kit";
import type { World } from "./world";

/** How high it's tied, and how thick it's drawn. */
const HEIGHT = 0.3;
const THICKNESS = 0.01;
/** Further to one side than this counts as having gone through, and further in one go as not having walked. */
const SIDE = 0.07;
const JUMPED = 1.5;
/** How loud its bell is to the house. */
const RINGS = 0.55;
const TRIPPED = 0.3;

const BELL = "#2e2a22";
const HAIR = "#17120e";

/** Hair across a doorway, with a bell on it. Whoever goes through without creeping breaks it. */
class Strung {
  isBroken = false;
  private parts: Mesh[] = [];
  private wasOpen = true;
  private readonly sides = new Map<object, { side: number; at: Vector3 }>();
  private readonly across: Vector3;
  private readonly along: Vector3;

  constructor(
    private world: World,
    private threads: Threads,
    readonly link: Link,
  ) {
    const [a, b] = link.rooms;
    // Rooms that meet side by side in x are joined across x.
    this.across = a.maxX < b.minX || b.maxX < a.minX ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    this.along = new Vector3(this.across.z, 0, this.across.x);
    this.draw();
  }

  get at() {
    return new Vector3(this.link.point.x, HEIGHT, this.link.point.z);
  }

  private draw() {
    for (const mesh of this.parts) mesh.dispose();
    const { link, along, across } = this;
    const half = link.width / 2;
    const p = (a: number, y: number, off = 0): Vec => [link.point.x + along.x * a + across.x * off, y, link.point.z + along.z * a + across.z * off];
    const kit = new Kit(this.world.scene, this.world.house.finishes);
    const string = (from: Vec, to: Vec) => kit.rod("cloth", from, to, THICKNESS, HAIR, THICKNESS, 4);
    const bell = (a: number, y: number, off: number) => {
      kit.cylinder("shiny", p(a, y - 0.03, off), 0.024, 0.026, BELL, 0.014, 10);
      kit.ball("shiny", p(a, y - 0.032, off), 0.009, "#2a2622");
    };
    if (!this.isBroken) {
      // Hair, as near as they could say, and more of it than anyone would need.
      for (let i = 0; i < 3; i++) string(p(-half, HEIGHT + 0.012 * i), p(half, HEIGHT + (2 - i) * 0.014));
      bell(0, HEIGHT, 0);
    } else {
      for (const side of [-1, 1]) string(p(side * half * 0.985, HEIGHT), p(side * half * 0.9, 0.02, 0.1));
      string(p(half * 0.9, 0.02, 0.1), p(half * 0.35, 0.02, 0.22));
      bell(half * 0.35, 0.045, 0.22);
    }
    this.parts = kit.build(link.rooms);
  }

  /** Somebody has gone from one side of it to the other, by way of it. */
  private isCrossedBy(who: object, at: Vector3) {
    const { point, width } = this.link;
    const off = at.subtract(point);
    const side = Vector3.Dot(off, this.across);
    const before = this.sides.get(who);
    const hasJumped = before !== undefined && Math.hypot(before.at.x - at.x, before.at.z - at.z) > JUMPED;
    if (hasJumped) this.sides.delete(who);
    else if (before && Math.abs(side) < SIDE) {
      before.at.copyFrom(at);
      return false;
    }
    if (Math.abs(side) < SIDE) return false;
    this.sides.set(who, { side: Math.sign(side), at: at.clone() });
    const isBeside = Math.abs(Vector3.Dot(off, this.along)) < width / 2 + 0.25;
    return before !== undefined && !hasJumped && isBeside && before.side !== Math.sign(side);
  }

  update() {
    if (this.isBroken) return;
    const { child, doors, player } = this.world;
    const isWalkedInto = this.isCrossedBy(player, player.position) && !player.isOut && !player.isCreeping;
    const isRunInto = child !== null && this.isCrossedBy(child, child.position) && child.state === "running";
    const isOpen = doors.find((d) => d.spec === this.link)?.isOpen ?? true;
    const isShut = this.wasOpen && !isOpen;
    this.wasOpen = isOpen;
    if (isWalkedInto) this.trip();
    else if (isShut || isRunInto) this.break();
  }

  /** The player has walked into it. */
  private trip() {
    const { heart, hold, player } = this.world;
    this.break();
    this.world.makeNoise(player.position, RINGS);
    heart.frighten(TRIPPED);
    hold.add("noticed");
    this.threads.tripped(player.room);
  }

  private break() {
    this.world.audio.threadBell(this.at);
    this.isBroken = true;
    this.draw();
  }
}

/** What the ghost ties across doorways, so that it hears where they go. */
export class Threads {
  /** Tied so far. */
  tied = 0;
  private readonly strung: Strung[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  isAcross(link: Link) {
    return this.strung.some((s) => s.link === link);
  }

  /** There is nothing shut in it. */
  isOpen(link: Link) {
    const door = this.world.doors.find((d) => d.spec === link);
    return !door || (door.isWide && !door.isMoving);
  }

  /** Where it is. */
  tie(link: Link) {
    this.tied++;
    const thread = new Strung(this.world, this, link);
    this.strung.push(thread);
    return thread.at;
  }

  isUp(link: Link) {
    return this.strung.some((s) => s.link === link && !s.isBroken);
  }

  /** They have walked into one. */
  tripped(room: Room) {
    if (!this.ghost.isShowing && !this.ghost.lure) this.ghost.walkTo(room, true);
  }

  update() {
    for (const thread of this.strung) thread.update();
  }
}
