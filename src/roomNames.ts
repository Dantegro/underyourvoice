import type { Room } from "./house";
import type { World } from "./world";

const SHOW_FOR = 3;

/** Names each room on screen the first time the player walks into it. */
export class RoomNames {
  private seen = new Set<Room>();
  private shown: Room | null = null;

  constructor(
    private world: World,
    private element: HTMLElement,
  ) {}

  update() {
    const { rooms, house, player, clock } = this.world;
    // Doorways don't count, so that looking in isn't walking in.
    const room = rooms.find((r) => r.contains(player.position, 0));
    if (!room || this.seen.has(room)) return;
    // They come in through the hallway, so it isn't named until they've been in another room.
    if (room === house.rooms.hallway && this.seen.size === 0) return;
    this.seen.add(room);
    this.shown = room;
    // The room with no number is only "Room", where every other is Room and its number: the one on its door.
    const says = this.world.saysOnDoor(room);
    this.element.textContent = room === house.rooms["end room"] ? "Room" : says.name[0].toUpperCase() + says.name.slice(1);
    // Snap to hidden first so a label shown over the previous one still fades in.
    this.element.style.transition = "none";
    this.element.classList.remove("show");
    void this.element.offsetWidth;
    this.element.style.transition = "";
    this.element.classList.add("show");
    clock.after(SHOW_FOR, () => this.shown === room && this.element.classList.remove("show"));
  }
}
