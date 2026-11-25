import { Vector3 } from "./babylon";
import { PASSAGES, type Room } from "./house";
import { vary } from "./vary";
import type { World } from "./world";

/** Seconds between one and the next, and how much longer with something in the house that makes noises of its own. */
const GAP = [38, 95];
const SELDOMER = 1.7;
/** How often one that's heard is noted. */
const NOTED = 0.6;
/** How often it's in a room next to theirs. */
const NEXT_DOOR = 0.7;
/** How many little feet, and seconds between them. */
const SCURRIES = [5, 9];
const SCURRY_GAP = 0.085;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** What an old house does on its own. In every one, or an empty one could be told by how quiet it is. */
export class Settling {
  private next = between(GAP);

  constructor(private world: World) {}

  update(dt: number) {
    const { house, player, reading } = this.world;
    if (player.enteredAt === null || player.isOut || reading.isOn || !this.world.isIndoors(player.position)) return;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = between(GAP) * (this.world.isHaunted ? SELDOMER : 1);
    const elsewhere = this.world.rooms.filter((r) => r !== player.room && !PASSAGES.includes(r.name));
    const beside = elsewhere.filter((r) => house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(player.room)));
    const options = beside.length > 0 && Math.random() < NEXT_DOOR ? beside : elsewhere;
    const room = options[Math.floor(Math.random() * options.length)];
    const { at, text } = this.settle(room);
    if (Math.random() > NOTED || !this.world.canHear(at, 0.8, false)) return;
    this.world.notebook.addOnceOver({ text, kind: "settle", room: room.name, weight: 0.6 }, { after: 0.9 });
  }

  private settle(room: Room) {
    const { audio, clock } = this.world;
    const p = room.randomPoint();
    const roll = Math.random();
    if (roll < 0.4) {
      const at = new Vector3(p.x, 0.1, p.z);
      audio.rock(at, 0.5);
      if (Math.random() < 0.4) clock.after(0.7, () => audio.rock(at, 0.25));
      return { at, text: vary("note creak", ["A board creaked, in another room", "The house creaked", "Something creaked. It might be the boards"]) };
    }
    if (roll < 0.7) {
      const at = new Vector3(room.minX + 0.15, 0.6, p.z);
      audio.pipes(at);
      return { at, text: vary("note pipe", ["A pipe knocked", "Something knocked, in the pipes", "The pipes moved"]) };
    }
    // Along over the ceiling.
    const at = new Vector3(p.x, 2.75, p.z);
    const heading = Math.random() * Math.PI * 2;
    const count = Math.round(between(SCURRIES));
    for (let i = 0; i < count; i++) {
      clock.after(i * SCURRY_GAP * (0.8 + 0.4 * Math.random()), () => audio.impact(at.add(new Vector3(Math.sin(heading) * i * 0.14, 0, Math.cos(heading) * i * 0.14)), 0.07, "wood"));
    }
    return { at, text: vary("note scurry", ["Something small ran across the ceiling", "Scratching over the ceiling. Rats, I hope", "Quick little feet, overhead"]) };
  }
}
