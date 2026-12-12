import { Vector3 } from "./babylon";
import type { Ghost, Omen } from "./ghost";
import type { Stage } from "./hold";
import type { Room } from "./house";
import { itsRooms } from "./aims";
import { Item } from "./props";
import { vary, The, the } from "./vary";
import type { World } from "./world";

/**
 * One thing in the house it keeps coming back to, this visit (2026-12-05), and what it does with it comes nearer to them each
 * time: turned toward where it happened, then by the door of its room on their side, then on the floor where they stood
 * longest, facing as they faced, then turned toward the way they'll come back. Found, never watched, a step at a time with
 * minutes between, so that by the third it's plainly about them and nothing has said so. Everything else it does is spread
 * over the house; this is the one thing that keeps.
 *
 * It's always really where the thing is moved: it walks there with it, unheard, and puts it down only where nobody can see.
 */

/** What it may take to: something one would know again, seen twice. */
const KNOWN = ["music box", "pocket watch", "candlestick", "photo frame", "bell", "child's shoe", "doll", "goblet", "kettle"];
/** Seconds between one step and the next, at least. */
const APART = [60, 100];
/** How much likelier a room in its own rooms is to have the thing it keeps to. */
const ITS_OWN = 3;
/** How much more it's drawn to where it has to be for the next step. */
const DRAWN = 3;
/** Seconds it's let take, carrying it to their room, before it puts it back down where it is and tries another time. */
const CARRIES_FOR = 90;
/** Seconds before it sets off for it again, if it got drawn off on the way. */
const SENT_AGAIN = 20;

type Step = "turned" | "doorway" | "theirs" | "facing";
/** In order, and from what stage of the hold. */
const STEPS: { step: Step; from: Stage }[] = [
  { step: "turned", from: 1 },
  { step: "doorway", from: 1 },
  { step: "theirs", from: 1 },
  { step: "facing", from: 2 },
];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const centre = (room: Room) => new Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);

export class Fixation {
  /** Undefined until it has noticed them; null if there's nothing to keep to, or it's lost (broken, taken by them). */
  private item: Item | null | undefined = undefined;
  private step = 0;
  private nextAt = 0;
  /** Taking it to their room: where, and until when. */
  private carrying: { room: Room; at: Vector3; heading: number; until: number } | null = null;
  /** When it last set off for it. */
  private sentAt = -Infinity;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  /** Kept with a visit left in the middle (`ghost.keepWays`): the thing by its place in the items (-1 lost, -2 not chosen), and how far it's got. */
  keep() {
    const { item } = this;
    return { item: item === undefined ? -2 : item === null ? -1 : this.world.items.indexOf(item), step: this.step };
  }

  restore(kept: { item?: number; step?: number }) {
    const { item = -2, step = 0 } = kept;
    if (item >= -1) this.item = this.world.items[item] ?? null;
    this.step = Number.isInteger(step) ? Math.max(0, Math.min(STEPS.length, step)) : 0;
    // Taken up again, the next step still waits, as it does once the thing is first chosen.
    if (this.item) this.nextAt = this.world.clock.time + between(APART) / 2;
  }

  private get next() {
    const s = STEPS[this.step];
    return s && this.world.hold.stage >= s.from ? s.step : null;
  }

  private get roomOfItem() {
    return this.item ? this.world.roomAt(this.item.mesh.position) : null;
  }

  /** Nobody could see it happen there. */
  private isUnseen(at: Vector3) {
    const { player } = this.world;
    const head = new Vector3(at.x, at.y + 0.3, at.z);
    return this.world.roomAt(at) !== player.room && !player.canSee(head);
  }

  /** Something one would know again, preferably in its own rooms, and not where they are. */
  private choose() {
    const { world, ghost } = this;
    const own = itsRooms(ghost);
    const options = world.items.filter((i) => i.constructor === Item && KNOWN.includes(i.mesh.name) && i.isResting && world.isIndoors(i.mesh.position) && world.roomAt(i.mesh.position) !== world.player.room);
    const weights = options.map((i) => (own.includes(world.roomAt(i.mesh.position)) ? ITS_OWN : 1));
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    return options.find((_, i) => (roll -= weights[i]) < 0) ?? null;
  }

  update() {
    const { world } = this;
    if (world.hold.stage === 0) return;
    if (this.item === undefined) {
      // Nothing to choose just now (all of them by the player, or in their hands): asked again later, since null is for one lost.
      const chosen = this.choose();
      if (!chosen) return;
      this.item = chosen;
      this.nextAt = world.clock.time + between(APART) / 2;
    }
    // Taken up, or broken: there's nothing left of it to keep to.
    if (!this.item || !this.item.isResting) {
      if (this.item && !this.item.isLying) this.item = null;
      return;
    }
    if (this.carrying && world.clock.time > this.carrying.until) this.carrying = null;
    const g = this.ghost;
    if (!this.next || world.clock.time < this.nextAt || !g.isFree) return;
    const room = this.carrying?.room ?? this.roomOfItem;
    if (g.room === room || !room) {
      g.tryTo("fixate");
      return;
    }
    // It goes there itself, unheard, when nothing else has it going somewhere: measured, waiting to wander there by chance, it
    // got through one or two steps a visit, since what builds now has it going about after them.
    if (!g.threads.isLeading && !g.answers.isBusy && !g.isMoving && world.clock.time >= this.sentAt + SENT_AGAIN) {
      this.sentAt = world.clock.time;
      g.walkTo(room, false);
    }
  }

  /** How much likelier it is to go to a room, for the thing it keeps to. */
  draws(room: Room) {
    if (!this.item || !this.next || this.world.clock.time < this.nextAt) return 1;
    return room === (this.carrying?.room ?? this.roomOfItem) ? DRAWN : 1;
  }

  /** Whether it can do the next step now, from where it is. */
  score() {
    const { world, ghost } = this;
    const item = this.item;
    const step = this.next;
    if (!item || !step || !item.isResting || world.clock.time < this.nextAt) return 0;
    const at = item.mesh.position;
    if (this.carrying) return ghost.room === this.carrying.room && world.player.room !== this.carrying.room && this.isUnseen(at) && this.isUnseen(this.carrying.at) ? 1 : 0;
    if (ghost.room !== this.roomOfItem || !this.isUnseen(at)) return 0;
    // To where they stood, it needs somewhere they stood that it can take it to.
    if (step === "theirs") return this.theirs() ? 1 : 0;
    return 1;
  }

  /**
   * Where they stood longest in the room they keep going back to, or failing that in any room: never the one they're in, where
   * it couldn't be put down unseen, nor the one it's in.
   */
  private theirs() {
    const { habits, player, rooms } = this.world;
    const from = this.roomOfItem;
    const fits = (room: Room | null) => (room && room !== from && room !== player.room ? habits.spotIn(room) : null);
    const kept = fits(habits.haunt);
    if (kept) return kept;
    const spots = rooms.map(fits).filter((s) => s !== null);
    return spots.sort((a, b) => b.seconds - a.seconds)[0] ?? null;
  }

  run(): Omen | null {
    const { world, ghost } = this;
    const item = this.item!;
    const room = this.roomOfItem!;
    const name = item.mesh.name;
    const step = this.next!;
    if (step === "turned") {
      // Toward where it happened, through the walls. Nothing says so: it has to be noticed.
      item.face(centre(world.past.place));
      return this.done(null);
    }
    if (step === "doorway") {
      // By the way out of its room that's toward them, turned to it.
      const link = this.toward(room, world.player.room);
      if (!link) return this.done(null);
      const c = centre(room);
      const back = new Vector3(c.x - link.point.x, 0, c.z - link.point.z);
      const length = Math.max(0.01, back.length());
      const at = new Vector3(link.point.x, 0, link.point.z).add(back.scale(Math.min(0.7, length * 0.4) / length));
      // Put down only where nobody can see it put down, as its own place was.
      if (!room.isClear(at, 0.2) || !this.isUnseen(at)) return this.done(null);
      ghost.creepTo(room, at, false);
      item.moveTo(at, Math.atan2(link.point.x - at.x, link.point.z - at.z));
      return this.done(null);
    }
    if (step === "theirs") {
      if (!this.carrying) {
        const spot = this.theirs()!;
        // It takes it there, unheard, and puts it down once it's there and they aren't.
        this.carrying = { room: spot.room, at: spot.at.clone(), heading: spot.heading, until: world.clock.time + CARRIES_FOR };
        ghost.walkTo(spot.room, false);
        return null;
      }
      const { at, heading } = this.carrying;
      this.carrying = null;
      item.moveTo(at, heading);
      const placed = item.mesh.position.clone();
      return this.done({
        at: placed,
        seen: () => vary("note fixation theirs", [`${The(name)} is on the floor where I was standing`, `Somebody put ${the(name)} where I stood. Facing the way I was`, `There's a ${name} on the floor, right where I'd been standing`]),
        sight: 0.8,
        lasts: () => item.isResting && Vector3.Distance(item.mesh.position, placed) < 0.3,
        ending: { after: 0.5 },
      });
    }
    // Turned to the way they'll come back to it.
    const link = this.toward(room, world.player.room);
    item.face(link ? new Vector3(link.point.x, 0, link.point.z) : world.player.position);
    const turned = item.mesh.position.clone();
    return this.done({
      at: turned,
      seen: () => vary("note fixation facing", [`${The(name)} is turned to the door now`, `${The(name)} again. It's facing the door`, `${The(name)}'s been turned toward the doorway`]),
      sight: 0.8,
      lasts: () => item.isResting && Vector3.Distance(item.mesh.position, turned) < 0.3,
      ending: { after: 0.5 },
    });
  }

  private done(omen: Omen | null) {
    this.step++;
    this.nextAt = this.world.clock.time + between(APART);
    return omen;
  }

  /** The doorway out of a room that's first on the way to another. */
  private toward(from: Room, to: Room) {
    const { links } = this.world.house;
    if (from === to) return links.find((l) => l.rooms.includes(from)) ?? null;
    const cameFrom = new Map<Room, { room: Room; link: (typeof links)[number] } | null>([[from, null]]);
    const queue = [from];
    for (let room = queue.shift(); room && room !== to; room = queue.shift()) {
      for (const link of links) {
        if (!link.rooms.includes(room)) continue;
        const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
        if (cameFrom.has(next)) continue;
        cameFrom.set(next, { room, link });
        queue.push(next);
      }
    }
    let at: Room = to;
    let step = cameFrom.get(at);
    if (step === undefined) return null;
    while (step && step.room !== from) {
      at = step.room;
      step = cameFrom.get(at);
    }
    return step?.link ?? null;
  }
}
