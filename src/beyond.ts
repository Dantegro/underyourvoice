import { Vector3 } from "./babylon";
import { HEAD_HEIGHT, type Figure } from "./figure";
import type { Glimpse } from "./glimpse";
import type { HideSpot } from "./hide";
import type { Room } from "./house";
import type { World } from "./world";

/** Seconds they may stay down there before it gives up on them, and that it lets itself be looked at once they're up. */
const WAITS = 6;
const STAYS = [0.5, 1.1];
/** Seconds after they're up that it's gone whether it was looked at or not. */
const UP_FOR = 2.2;
/** Seconds to come, and how solid. */
const COMES = 0.12;
const FIRM = 0.85;
/** How far out from the bed's side it stands: toes nearly to it. */
const BESIDE = 0.22;

/**
 * Down on the floor looking under a bed in the motel (2026-12-07): looking was aiming at it, and there was nothing to see but
 * the child or nobody. Still nothing under it. But getting up again, there's somebody standing on the other side of the bed,
 * close to it, facing them, and then there isn't. It's put there while they're down, and is only there once they're up.
 */
export class Beyond implements Glimpse {
  readonly kind = "beyond";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private upFor = -1;
  /** Put there, but they're still down: it isn't there to be seen yet. */
  get isWaiting() {
    return this.upFor < 0;
  }
  private there = 0;
  private readonly stays = STAYS[0] + Math.random() * (STAYS[1] - STAYS[0]);
  readonly feet: Vector3;

  constructor(
    private world: World,
    private figure: Figure,
    readonly bed: HideSpot,
    feet: Vector3,
  ) {
    this.room = bed.room;
    this.feet = feet;
    figure.root.position.copyFrom(feet);
    const { position } = world.player;
    figure.face(new Vector3(position.x - feet.x, 0, position.z - feet.z));
    figure.pose(0, 0);
    figure.stature = 1 + Math.random() * 0.08;
    figure.show({ firm: FIRM });
    figure.fade(0);
    figure.eyesOpen = 1;
  }

  /**
   * Where it stands, if there's floor for it: beside the bed's long side away from them, level with them along it, so it's
   * across the bed from them whichever side they look from. The head of a bed is against a wall.
   */
  static feetFor(world: World, bed: HideSpot) {
    const { position } = world.player;
    const min = new Vector3(Infinity, 0, Infinity);
    const max = new Vector3(-Infinity, 0, -Infinity);
    for (const mesh of bed.meshes) {
      const box = mesh.getBoundingInfo().boundingBox;
      min.minimizeInPlace(box.minimumWorld);
      max.maximizeInPlace(box.maximumWorld);
    }
    const alongX = max.x - min.x >= max.z - min.z;
    const along = (lo: number, hi: number, at: number) => Math.max(lo + 0.3, Math.min(hi - 0.3, at));
    const middle = alongX ? (min.z + max.z) / 2 : (min.x + max.x) / 2;
    const away = (alongX ? position.z : position.x) < middle;
    const side = away ? (alongX ? max.z : max.x) + BESIDE : (alongX ? min.z : min.x) - BESIDE;
    const at = alongX ? new Vector3(along(min.x, max.x, position.x), 0, side) : new Vector3(side, 0, along(min.z, max.z, position.z));
    return bed.room.contains(at) && bed.room.isClear(at, 0.15) ? at : null;
  }

  get head() {
    return new Vector3(this.feet.x, HEAD_HEIGHT, this.feet.z);
  }

  update(dt: number, looking: boolean) {
    const { player } = this.world;
    this.age += dt;
    // Gone from the room, or hidden: nobody's there when they come back.
    if (player.room !== this.room || player.hiding) return this.end();
    if (this.upFor < 0) {
      if (player.isCrouched) return this.age < WAITS || this.end();
      this.upFor = 0;
    }
    this.upFor += dt;
    this.there = Math.min(1, this.there + dt / COMES);
    this.figure.fade(this.there * FIRM);
    if (looking) this.seenFor += dt;
    if (this.seenFor > this.stays || this.upFor > UP_FOR) return this.end();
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
