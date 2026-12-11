import { Vector3 } from "./babylon";
import type { Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import { isStation } from "./site";
import { CAR, isOverPit, PIT, pitFloor } from "./stationSpots";
import type { World } from "./world";

/** Seconds it waits for them to look away first, and that it lets itself be looked at. */
const WAITS = 10;
const STAYS = [0.6, 1.4];
/** Seconds it's there at most, looked at or not. */
const THERE_FOR = 9;
const COMES = 0.15;
const FIRM = 0.9;
/** Out from the car's middle to where it stands: past its side, on the floor at the pit's edge. */
const OUT = 1.08;
/** Under the car's sills (`car` in `stationFurnish.ts`), from 0.36 up. */
const SHINS = 0.25;
/** How loud its one step is, as it comes: a boot set down, not a walk. */
const STEP = 0.7;

/** Down in the garage's pit, past its steps: where their eye is level with the floor. */
export function isInPit(world: World) {
  const { x, z } = world.player.position;
  return isStation && isOverPit(x, z) && pitFloor(z) < -0.8;
}

/**
 * Down in the garage's pit under the car (2026-12-11), their eyes are level with the floor, and the only way they see the room
 * is along it, under the car's sills. Somebody's standing beside the car: their boots, their legs, at the edge, there when they
 * turn round. Nobody gets down there; it only stands, and then nobody's there. Put there while they're looking the other way.
 */
export class Rim implements Glimpse {
  readonly kind = "rim";
  seenFor = 0;
  private age = 0;
  private there = 0;
  private turnedAway = 0;
  private readonly stays = STAYS[0] + Math.random() * (STAYS[1] - STAYS[0]);

  constructor(
    private world: World,
    private figure: Figure,
    readonly room: Room,
    readonly feet: Vector3,
  ) {
    figure.root.position.copyFrom(feet);
    figure.face(new Vector3(CAR.x - feet.x, 0, 0));
    figure.pose(0, 0);
    figure.stature = 1 + Math.random() * 0.06;
    figure.show({ firm: FIRM });
    figure.fade(0);
    figure.eyesOpen = 1;
  }

  /** Beside the car, level with them along the pit, on whichever side there's floor, the one behind them first. */
  static feetFor(world: World, room: Room) {
    const { position, camera } = world.player;
    const z = Math.max(PIT.minZ + 0.3, Math.min(PIT.maxZ - 0.4, position.z));
    // Which way along x they face: the side behind them comes first.
    const facing = Math.sin(camera.rotation.y);
    const sides = facing > 0 ? [-1, 1] : [1, -1];
    for (const side of sides) {
      const at = new Vector3(CAR.x + side * OUT, 0, z);
      if (room.contains(at) && room.isClear(at, 0.15)) return at;
    }
    return null;
  }

  /** Where to look to see it: its shins, under the car's sills, which is all of it that shows from down there. */
  get head() {
    return new Vector3(this.feet.x, SHINS, this.feet.z);
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    if (!isInPit(this.world) || this.world.player.hiding) return this.end();
    if (this.there === 0 && looking) {
      this.turnedAway = 0;
      return this.age < WAITS || this.end();
    }
    if (this.there === 0 && (this.turnedAway += dt) < 0.4) return true;
    // A boot on the concrete as it comes, behind them: what turns them round to it.
    if (this.there === 0) this.world.audio.ghostStep(this.feet, STEP);
    this.there = Math.min(1, this.there + dt / COMES);
    this.figure.fade(this.there * FIRM);
    if (looking) this.seenFor += dt;
    if (this.seenFor > this.stays || this.age > WAITS + THERE_FOR) return this.end();
    return true;
  }

  stop() {
    this.end();
  }

  private end() {
    this.figure.hide();
    return false;
  }
}
