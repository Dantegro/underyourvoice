import { Vector3 } from "./babylon";
import { CROOKED, type Figure } from "./figure";
import { holdsEye, type Glimpse } from "./glimpse";
import type { Room } from "./house";
import type { World } from "./world";

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** How solid it is: quite, since it's in a place they know well. */
const FIRM = 0.7;
/** Seconds to be all there, put there while they weren't looking. */
const COMES = 0.2;
/** Seconds of a steady look before it's gone, and altogether. */
const CAUGHT = [0.4, 0.9];
const STAYS = 12;
/** Cosine of looking straight at it. */
const DIRECT = 0.95;
/** Metres they can come before it's gone. */
const TOO_NEAR = 2;
const GOES = 0.06;

export interface PlacePlan {
  room: Room;
  at: Vector3;
  /** Which way they faced standing there, or null to face them, in a doorway. */
  heading: number | null;
}

/**
 * Where they kept to, with somebody in it: standing where they stood, facing the way they faced, its back to what they had
 * their back to. Or in the doorway they come back through. There when they turn back to it, and gone after a look.
 */
export class InTheirPlace implements Glimpse {
  readonly kind = "spot";
  readonly room: Room;
  seenFor = 0;
  private age = 0;
  private stared = 0;
  private gone = 0;
  private leaving = false;
  private readonly caught = between(CAUGHT);

  constructor(
    private world: World,
    private figure: Figure,
    readonly plan: PlacePlan,
  ) {
    this.room = plan.room;
    figure.root.position.copyFrom(plan.at);
    const toThem = world.player.position.subtract(plan.at);
    toThem.y = 0;
    figure.face(plan.heading === null ? toThem : new Vector3(Math.sin(plan.heading), 0, Math.cos(plan.heading)));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED * (0.5 + Math.random()));
    figure.stature = 0.98 + Math.random() * 0.1;
    figure.show({ firm: FIRM });
    figure.fade(0);
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    const { figure, head, plan, world } = this;
    const { player } = world;
    this.age += dt;
    if (looking) this.seenFor += dt;
    if (player.canSee(head) && player.isFacing(head, DIRECT)) this.stared += dt;
    const near = Math.hypot(player.position.x - plan.at.x, player.position.z - plan.at.z) < TOO_NEAR;
    this.leaving ||= this.stared > this.caught + holdsEye(world) || near || this.age > STAYS || !world.isIndoors(player.position);
    if (this.leaving) this.gone += dt;
    if (this.gone > GOES) {
      figure.hide();
      return false;
    }
    figure.fade(Math.min(1, this.age / COMES) * (1 - this.gone / GOES));
    return true;
  }
}
