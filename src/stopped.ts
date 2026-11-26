import type { Vector3 } from "./babylon";
import type { World } from "./world";

/** Seconds between a tick and its tock, and between ticks once they're going. */
const TOCK = 1.05;
const GOES = 1.1;

/**
 * Every clock in the house says the same time: when the 12 before stopped (`stoppedAt`). When the night comes round to it, all of
 * them go on together for a tick and a tock, and stop again. Only if they're awake for it: lost time goes past it. Once it has
 * been read to and is at rest, they go on for good. Never noted.
 */
export class StoppedClocks {
  private last = -1;
  private hasTicked = false;
  private nextTick = 0;
  private nextLook = 0;

  constructor(
    private world: World,
    private readonly at: number,
    private readonly clocks: Vector3[],
  ) {}

  update() {
    const { clock, audio, reading } = this.world;
    if (reading.isDone) {
      if (clock.time < this.nextTick) return;
      this.nextTick = clock.time + GOES;
      for (const at of this.clocks) audio.tick(at);
      return;
    }
    // Once a second is enough to see the minute turn.
    if (this.hasTicked || clock.time < this.nextLook) return;
    this.nextLook = clock.time + 1;
    const [hours, minutes] = clock.timeOfNight().split(":").map(Number);
    const now = hours * 60 + minutes;
    if (this.last >= 0 && now === this.at && now - this.last === 1) {
      this.hasTicked = true;
      for (const at of this.clocks) {
        audio.tick(at);
        clock.after(TOCK, () => audio.tick(at));
      }
    }
    this.last = now;
  }
}
