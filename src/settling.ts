import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import { PASSAGES, type Room } from "./house";
import { vary, The, the } from "./vary";
import { isRoadside } from "./site";
import type { World } from "./world";

/** Seconds between one and the next. */
const GAP = [65, 160];
/**
 * Seconds in before the first (2026-12-11): the house's own sounds are what carry the opening quiet before the ghost does
 * anything (`OPENING` in rhythm.ts, 28 to 65 s), and with the first a full gap in, the opening had none. Heard early, a tick or a
 * scurry also makes the first thing of the ghost's one that could be the house too.
 */
const FIRST = [12, 30];
/** How often one that's heard is noted. */
const NOTED = 0.6;
/** How often it's in a room next to theirs. */
const NEXT_DOOR = 0.7;
/** How many little feet, and seconds between them. */
const SCURRIES = [5, 9];
const SCURRY_GAP = 0.085;
/** How many ticks as the frame cools, and seconds between them. */
const TICKS = [2, 4];
const TICK_GAP = [0.5, 2.4];
/** Wind enough to shake a pane loose in its frame, and how often it's that when it is. */
const GUSTY = 0.45;
const RATTLES = 0.4;
/**
 * A lamp failing by itself, so that one going is not always the ghost: seconds between, how long it stutters, how often it goes
 * out after, and only one they could see.
 */
const LAMP_GAP = [140, 300];
const LAMP_STUTTERS = [0.5, 1.4];
const LAMP_DIES = 0.3;

/**
 * A draught at a door by them, so that a handle rattling or a door drifting is not always the ghost: seconds between. Shut, it
 * rattles in its frame as a handle tried would; ajar, it drifts a little, with a creak.
 */
const DRAUGHT_GAP = [120, 280];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** What an old house does on its own, so that not every sound is the ghost's. */
export class Settling {
  private next = between(FIRST);
  private nextLamp = between(LAMP_GAP);
  private nextDraught = between(DRAUGHT_GAP);
  /** For a check that measures light (`scripts/walk.mjs`): a lamp stuttering by itself read as a jump there, 2026-12-06. */
  isStill = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  update(dt: number) {
    const { player, reading } = this.world;
    if (this.isStill || player.enteredAt === null || this.ghost.rhythm.isHushed || player.isOut || reading.isOn || !this.world.isIndoors(player.position)) return;
    // These pass for the ghost's own doing, so they stop once it's let go.
    if (reading.isDone) return this.settleOnly(dt);
    this.nextLamp -= dt;
    if (this.nextLamp <= 0) {
      this.nextLamp = between(LAMP_GAP);
      this.failLamp();
    }
    this.nextDraught -= dt;
    if (this.nextDraught <= 0) {
      this.nextDraught = between(DRAUGHT_GAP);
      this.draught();
    }
    this.settleOnly(dt);
  }

  private settleOnly(dt: number) {
    const { house, player } = this.world;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = between(GAP);
    const elsewhere = this.world.rooms.filter((r) => r !== player.room && !PASSAGES.includes(r.name));
    const beside = elsewhere.filter((r) => house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(player.room)));
    const options = beside.length > 0 && Math.random() < NEXT_DOOR ? beside : elsewhere;
    const room = options[Math.floor(Math.random() * options.length)];
    const { at, text } = this.settle(room);
    if (Math.random() > NOTED || !this.world.canHear(at, 0.8, false)) return;
    this.world.notebook.addOnceOver({ text, kind: "settle", room: room.name, weight: 0.6 }, { after: 0.9 });
  }

  /** A door in or next to their room moves in a draught. */
  private draught() {
    const { player, audio } = this.world;
    const doors = this.world.doors.filter((d) => !d.isMoving && !d.isHeld && !d.isWide && d.rooms.includes(player.room) && d.playerDistance > 1);
    const door = doors[Math.floor(Math.random() * doors.length)];
    if (!door) return;
    if (!door.isOpen) return door.tryHandle(0.8);
    door.settle(Math.random() < 0.5 ? 1 : -1);
    // Nearly shut already, it may not have gone any further, and then there's nothing to creak.
    if (door.isMoving) audio.groan(door.center);
  }

  /** A lamp they can see stutters, and now and then goes out, as old wiring does. Noted in the words of when it isn't by itself. */
  private failLamp() {
    const { player, house, clock, audio, notebook } = this.world;
    const beside = (r: Room) => r === player.room || house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(player.room) && player.isFacing(l.point, 0.5));
    const lamps = this.world.rooms.filter((r) => r.lit && !r.dead && r.flicker.level === 1 && beside(r));
    if (lamps.length === 0) return;
    const room = lamps[Math.floor(Math.random() * lamps.length)];
    const stutter = between(LAMP_STUTTERS);
    const since = clock.time;
    room.flicker.start(stutter);
    if (Math.random() < LAMP_DIES) {
      clock.after(stutter, () => {
        if (this.world.hasSwitched(room, since)) return;
        room.setLit(false);
        audio.click(room.light.position);
      });
    }
    const text = vary("note light flicker", [`${The(room.name)} light flickered`, `Lights stuttering in ${the(room.name)}`]);
    notebook.addOnceOver({ text, kind: "lights", room: room.name, weight: 1 }, { after: stutter + 0.3 });
  }

  private settle(room: Room) {
    const { audio, clock, weather, windows } = this.world;
    const p = room.randomPoint();
    // Its windows, if the wind's at them: shut, or there's nothing to hold the pane against.
    const panes = weather.wind > GUSTY ? windows.filter((w) => w.spec.room === room && w.gap < 0.02) : [];
    if (panes.length > 0 && Math.random() < RATTLES) {
      const at = panes[Math.floor(Math.random() * panes.length)].center.clone();
      audio.paneRattle(at);
      if (Math.random() < 0.5) clock.after(1.2 + 1.5 * Math.random(), () => audio.paneRattle(at));
      return { at, text: vary("note pane", ["A window rattled in the wind", "The wind shook a window, somewhere", "Glass rattling in a frame. The wind, I think"]) };
    }
    const roll = Math.random();
    if (roll < 0.22) {
      // In a wall, as the night cools it.
      const at = new Vector3(Math.random() < 0.5 ? room.minX + 0.12 : room.maxX - 0.12, between([0.8, 2.3]), p.z);
      for (let i = 0, count = Math.round(between(TICKS)), wait = 0; i < count; i++, wait += between(TICK_GAP)) clock.after(wait, () => audio.timber(at));
      return { at, text: vary("note tick", ["Something ticked in the walls", "The walls are ticking, like something cooling", "A tick in the wall. Then another"]) };
    }
    if (roll < 0.52) {
      const at = new Vector3(p.x, 0.1, p.z);
      audio.rock(at, 0.5);
      if (Math.random() < 0.4) clock.after(0.7, () => audio.rock(at, 0.25));
      return { at, text: vary("note creak", isRoadside ? ["A board creaked, in another room", "The building creaked", "Something creaked. It might be the boards"] : ["A board creaked, in another room", "The house creaked", "Something creaked. It might be the boards"]) };
    }
    if (roll < 0.76) {
      const at = new Vector3(room.minX + 0.15, 0.6, p.z);
      audio.pipes(at);
      return { at, text: vary("note pipe", ["A pipe knocked", "Something knocked, in the pipes", "The pipes moved"]) };
    }
    // Along over the ceiling.
    const at = new Vector3(p.x, 2.75, p.z);
    // Toward the middle, give or take, so it stays over the room it's noted in.
    const heading = Math.atan2((room.minX + room.maxX) / 2 - p.x, (room.minZ + room.maxZ) / 2 - p.z) + (Math.random() - 0.5) * 1.2;
    const count = Math.round(between(SCURRIES));
    for (let i = 0; i < count; i++) {
      clock.after(i * SCURRY_GAP * (0.8 + 0.4 * Math.random()), () => audio.scurry(at.add(new Vector3(Math.sin(heading) * i * 0.14, 0, Math.cos(heading) * i * 0.14))));
    }
    return { at, text: vary("note scurry", ["Something small ran across the ceiling", "Scratching over the ceiling. Rats, I hope", "Quick little feet, overhead"]) };
  }
}
