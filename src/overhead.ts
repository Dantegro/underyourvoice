import { Vector3 } from "./babylon";
import { isRoadside } from "./site";
import type { Ghost } from "./ghost";
import { vary } from "./vary";
import type { World } from "./world";

/** Seconds between one time and the next, and that it goes on for. */
const GAP = [75, 150];
const LASTS = [6, 13];
/** Seconds between steps, how far each goes, and how far it keeps from being right over them. */
const STEP_GAP = 0.62;
const STEP = 0.6;
const OVER = 0.35;
/** Seconds of the player standing still before it does too: one step late. */
const NOTICES = 0.75;
const HEIGHT = 3.05;
/** Near enough to a lamp to move it, and how far. */
const LAMP = 1.3;
const SWAYS = 0.045;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/**
 * There's somebody in the attic, and it isn't the ghost. Once the house has noticed the player, it now and then walks to where
 * they are, overhead, and stops when they stop. It has a place of its own up there, and stays in it.
 */
export class Overhead {
  private readonly at = new Vector3(0, HEIGHT, 9);
  private nextAt = between(GAP);
  private until = 0;
  private nextStep = 0;
  private stillFor = 0;
  private hasNoted = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  update(dt: number) {
    const { clock, heart, hold, player, reading } = this.world;
    this.stillFor = heart.isStill ? this.stillFor + dt : 0;
    if (hold.stage === 0 || this.ghost.rhythm.isHushed || reading.isOn || reading.isDone || player.enteredAt === null || !this.world.isIndoors(player.position)) return;
    if (clock.time >= this.until) {
      this.nextAt -= dt;
      if (this.nextAt > 0 || player.isOut || heart.isStill) return;
      this.nextAt = between(GAP) / (1 + 0.25 * hold.stage);
      this.until = clock.time + between(LASTS);
      this.nextStep = clock.time;
    }
    if (clock.time < this.nextStep || this.stillFor > NOTICES) return;
    this.nextStep = clock.time + STEP_GAP * (0.9 + 0.2 * Math.random());
    this.walk();
  }

  private walk() {
    const { audio, clock, notebook, player, rooms } = this.world;
    const to = new Vector3(player.position.x - this.at.x, 0, player.position.z - this.at.z);
    const distance = to.length();
    if (distance < OVER) return;
    this.at.addInPlace(to.scale(Math.min(STEP, distance) / distance));
    audio.overhead(this.at);
    for (const room of rooms) {
      const { x, z } = room.light.position;
      if (Math.hypot(x - this.at.x, z - this.at.z) < LAMP) room.sway(SWAYS);
    }
    if (this.hasNoted || distance > 4 || !this.world.canHear(this.at, 1.1, false)) return;
    this.hasNoted = true;
    // The motel and the garage have flat roofs, and whatever it is walks on that.
    const text = isRoadside
      ? vary("note roof", ["Somebody's walking on the roof. When I stop, they stop", "There's someone over my head. They keep up with me", "Steps on the roof, following mine"])
      : vary("note attic", ["Somebody's walking in the attic. When I stop, they stop", "There's someone over my head. They keep up with me", "Steps in the ceiling, following mine"]);
    const { until } = this;
    notebook.addOnceOver({ text, kind: "attic", room: player.room.name, weight: 1.6 }, { done: () => clock.time > until || this.stillFor > NOTICES, after: 0.8 });
    this.world.heart.frighten(0.2);
  }
}
