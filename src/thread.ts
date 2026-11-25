import { MeshBuilder, Vector3, type Mesh } from "./babylon";
import type { Ghost } from "./ghost";
import type { Link, Room } from "./house";
import { Kit, type Vec } from "./kit";
import { drawCarried, Item } from "./props";
import { vary } from "./vary";
import type { Interactable, World } from "./world";

/** On the chest in the hallway, with the rest of what the 12 before left. */
const AT = new Vector3(0.68, 0.905, 4.33);
const LENGTHS = 4;
/** How high it's tied, and how thick it's drawn. */
const HEIGHT = 0.3;
const THICKNESS = 0.01;
/** How near a doorway they have to be, and how nearly facing it. */
const WITHIN = 1.7;
const FACING = 0.45;
/** Further to one side than this counts as having gone through, and further in one go as not having walked. */
const SIDE = 0.07;
const JUMPED = 1.5;
/** How often the ghost breaks one, or only sets it ringing, by stage. Otherwise it steps over. */
const BREAKS = [0.8, 0.62, 0.42, 0.3];
const TOUCHES = [0.1, 0.2, 0.28, 0.3];
/** How well the bell carries, and how loud it is to the house when the player sets it off. */
const RINGS = 0.8;
const PLAYER_RINGS = 0.55;
/** How far off a broken one is noticed, and how many seconds after. */
const NOTICED_WITHIN = 3.4;
const FOUND_AFTER = 2;
const TRIPPED = 0.3;

const RED = "#b04a38";
const BELL = "#8a7a52";
const HAIR = "#17120e";

/** A length of it across a doorway, with a bell on it. Whoever goes through without stepping over it breaks it. */
class Strung implements Interactable {
  readonly mesh: Mesh;
  isBroken = false;
  /** When it broke, if it wasn't them and they've yet to come across it. */
  private brokenAt: number | null = null;
  private wasHeard = false;
  private parts: Mesh[] = [];
  private wasOpen = true;
  private readonly sides = new Map<object, { side: number; at: Vector3 }>();
  private readonly across: Vector3;
  private readonly along: Vector3;

  constructor(
    private world: World,
    private threads: Threads,
    readonly link: Link,
    /** The ghost tied it. */
    readonly isGhosts: boolean,
  ) {
    const [a, b] = link.rooms;
    // Rooms that meet side by side in x are joined across x.
    this.across = a.maxX < b.minX || b.maxX < a.minX ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    this.along = new Vector3(this.across.z, 0, this.across.x);
    const { x, z } = link.point;
    this.mesh = MeshBuilder.CreateBox("thread", { width: this.along.x ? link.width : 0.12, height: 0.18, depth: this.along.z ? link.width : 0.12 }, world.scene);
    this.mesh.position.set(x, HEIGHT - 0.02, z);
    this.mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    this.mesh.computeWorldMatrix(true);
    this.draw();
  }

  /** As far as they know. */
  get isUp() {
    return !this.isBroken || this.brokenAt !== null;
  }

  get at() {
    return new Vector3(this.link.point.x, HEIGHT, this.link.point.z);
  }

  label() {
    return this.isBroken ? "Pick up the thread" : "Untie the thread";
  }

  interact() {
    this.world.audio.paper(this.at);
    this.threads.take(this);
  }

  private draw() {
    for (const mesh of this.parts) mesh.dispose();
    const { link, along, across } = this;
    const half = link.width / 2;
    const p = (a: number, y: number, off = 0): Vec => [link.point.x + along.x * a + across.x * off, y, link.point.z + along.z * a + across.z * off];
    const kit = new Kit(this.world.scene, this.world.house.finishes);
    const string = (from: Vec, to: Vec) => kit.rod("cloth", from, to, THICKNESS, this.isGhosts ? HAIR : RED, THICKNESS, 4);
    const bell = (a: number, y: number, off: number) => {
      kit.cylinder("shiny", p(a, y - 0.03, off), 0.024, 0.026, this.isGhosts ? "#2e2a22" : BELL, 0.014, 10);
      kit.ball("shiny", p(a, y - 0.032, off), 0.009, "#2a2622");
    };
    if (!this.isBroken) {
      // Hair, as near as they could say, and more of it than anyone would need.
      const strands = this.isGhosts ? 3 : 1;
      for (let i = 0; i < strands; i++) string(p(-half, HEIGHT + 0.012 * i), p(half, HEIGHT + (strands - 1 - i) * 0.014));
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

  update(ghost: Ghost) {
    const { clock, doors, player } = this.world;
    const isWalkedInto = this.isCrossedBy(player, player.position) && !player.isOut && !player.isCreeping;
    const isHaunted = this.isCrossedBy(ghost, ghost.position) && !this.isGhosts && !ghost.isAtRest;
    const { child } = this.world;
    const isRunInto = child !== null && this.isCrossedBy(child, child.position) && child.state === "running";
    const door = doors.find((d) => d.spec === this.link);
    const isOpen = door?.isOpen ?? true;
    const isShut = this.wasOpen && !isOpen;
    this.wasOpen = isOpen;
    if (this.isBroken) return this.find();
    if (isWalkedInto) return this.trip();
    if (isShut) return this.breakBy(player.hasUsed(door!, clock.time - 3));
    if (isRunInto) return this.breakBy(false);
    if (isHaunted) this.disturb(ghost);
  }

  /** The player has walked into it. */
  private trip() {
    const { heart, hold, player } = this.world;
    this.break();
    this.world.makeNoise(player.position, PLAYER_RINGS);
    if (!this.isGhosts) return;
    heart.frighten(TRIPPED);
    hold.add("noticed");
    this.threads.tripped(player.room);
  }

  /** Shut in a door, or run into by somebody else. By them, it's only a noise. */
  private breakBy(byPlayer: boolean) {
    this.break();
    if (byPlayer) this.world.makeNoise(this.at, PLAYER_RINGS / 2);
    else if (!this.isGhosts) this.notice();
  }

  private disturb(ghost: Ghost) {
    const { stage } = this.world.hold;
    const roll = Math.random();
    // Going through the house for them, it doesn't look down.
    if (ghost.search || roll < BREAKS[stage]) {
      this.break();
      this.notice();
    } else if (roll < BREAKS[stage] + TOUCHES[stage]) {
      this.world.audio.threadBell(this.at);
      this.notice();
    }
  }

  private break() {
    this.world.audio.threadBell(this.at);
    this.isBroken = true;
    this.draw();
  }

  /** Heard, it's noted, though not which. Otherwise there's only what's left of it. */
  private notice() {
    const { clock, heart, hold, notebook } = this.world;
    if (this.isBroken) this.brokenAt = clock.time;
    this.wasHeard = this.world.canHear(this.at, RINGS, false);
    if (!this.wasHeard) return;
    const name = nameOf(this.world, this.link);
    const text =
      this.threads.up === 1
        ? vary("note thread only", [`The bell on my thread rang. Something went through the ${name}`, `My thread, at the ${name}. It rang, and I wasn't near it`])
        : vary("note thread", ["One of my bells rang. I was nowhere near it", "A bell, off one of my threads", "Something's gone through one of my threads"]);
    notebook.addOnceOver({ text, kind: "thread", room: this.link.rooms[0].name, weight: 1.6 }, { after: 0.6 });
    heart.startle(0.16, this.at, 0.2, false);
    hold.add("noticed");
  }

  /** They come across it, and they'd left it up. */
  private find() {
    const { clock, hold, notebook, player } = this.world;
    if (this.brokenAt === null || clock.time - this.brokenAt < FOUND_AFTER) return;
    const { at } = this;
    if (Vector3.Distance(player.position, at) > NOTICED_WITHIN || !player.isFacing(at, 0.85) || !player.canSee(at)) return;
    this.brokenAt = null;
    if (this.wasHeard) return;
    const name = nameOf(this.world, this.link);
    const text = vary("note thread broken", [`My thread across the ${name} is broken. I never heard it`, `Something's been through the ${name}. The thread's on the floor`, `The thread at the ${name} is down. I tied it`]);
    notebook.addOnceOver({ text, kind: "thread", room: this.link.rooms[0].name, weight: 1.4 }, { after: 0.4 });
    hold.add("noticed");
  }

  remove() {
    for (const mesh of this.parts) mesh.dispose();
    this.mesh.dispose();
  }
}

/** What's left of it, wound up. */
class Spool extends Item {
  constructor(
    world: World,
    mesh: Mesh,
    private threads: Threads,
  ) {
    super(world, mesh, AT);
  }

  override get isHeldAside() {
    return true;
  }

  override useLabel() {
    if (this.threads.left === 0) return "No thread left";
    return this.threads.doorwayAhead() ? `Tie it across (${this.threads.left} left)` : "";
  }

  override use() {
    this.threads.tie();
  }
}

/** Thread for tying across doorways, so that the house says where it's being walked through. */
export class Threads {
  left = LENGTHS;
  /** Tied so far by the player, and by the ghost. */
  tied = 0;
  ghostTied = 0;
  private strung: Strung[] = [];

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const mesh = drawCarried(world, "spool of thread", "wood", (k, f) => {
      for (const y of [-0.035, 0.027]) k.cylinder(f, [0, y, 0], 0.008, 0.05, "#7a5a38", 0.05, 16);
      k.cylinder(f, [0, -0.03, 0], 0.06, 0.04, "#6b2019", 0.04, 16);
      k.cylinder(f, [0, 0.034, 0], 0.002, 0.014, "#120d08", 0.014, 10);
    });
    const spool = new Spool(world, mesh, this);
    world.items.push(spool);
    world.player.knowOf(spool);
  }

  /** How many of the player's are up, as far as they know. */
  get up() {
    return this.strung.filter((s) => !s.isGhosts && s.isUp).length;
  }

  isAcross(link: Link) {
    return this.strung.some((s) => s.link === link);
  }

  /** The doorway in front of them, if one could be tied across. */
  doorwayAhead() {
    const { house, player } = this.world;
    if (this.left === 0 || !this.world.isIndoors(player.position)) return null;
    const { x, z } = player.position;
    const { x: fx, z: fz } = player.forward;
    const level = Math.max(0.01, Math.hypot(fx, fz));
    const away = ({ point }: Link) => Math.hypot(point.x - x, point.z - z);
    const ahead = house.links.filter((l) => {
      const far = away(l);
      if (far > WITHIN || far < 0.25 || !this.isOpen(l) || this.isAcross(l)) return false;
      return ((l.point.x - x) * fx + (l.point.z - z) * fz) / (far * level) > FACING;
    });
    return ahead.sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  /** There's nothing shut in it. */
  isOpen(link: Link) {
    const door = this.world.doors.find((d) => d.spec === link);
    return !door || (door.isWide && !door.isMoving);
  }

  tie() {
    const { audio, player } = this.world;
    const link = this.doorwayAhead();
    if (!link) return audio.deadClick(player.position);
    this.left--;
    this.tied++;
    audio.paper(this.string(link, false).at);
    this.world.makeNoise(player.position, 0.08);
  }

  /** The ghost's own, for them to walk into. Where it is. */
  tieForThem(link: Link) {
    this.ghostTied++;
    return this.string(link, true).at;
  }

  isUp(link: Link) {
    return this.strung.some((s) => s.link === link && !s.isBroken);
  }

  private string(link: Link, isGhosts: boolean) {
    const thread = new Strung(this.world, this, link, isGhosts);
    this.strung.push(thread);
    this.world.player.knowOf(thread);
    return thread;
  }

  /** Taken down, or up off the floor. Broken or not, it's thread. */
  take(thread: Strung) {
    if (!thread.isGhosts) this.left++;
    this.strung = this.strung.filter((s) => s !== thread);
    this.world.player.forget(thread);
    thread.remove();
  }

  /** They've walked into one of its own. */
  tripped(room: Room) {
    if (!this.ghost.isShowing && !this.ghost.lure) this.ghost.walkTo(room, true);
  }

  update() {
    for (const thread of this.strung) thread.update(this.ghost);
  }
}

/** As in a note. */
export function nameOf({ doors }: World, link: Link) {
  const door = doors.find((d) => d.spec === link);
  return door ? door.spec.name : `archway between the ${link.rooms[0].name} and the ${link.rooms[1].name}`;
}
