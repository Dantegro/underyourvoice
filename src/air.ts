import { Vector3 } from "./babylon";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** As many as the dust's shader takes. */
export const AIRS = 4;
/** Seconds it has to stand still before the air around it goes cold, and how long that takes to settle in, and to go. */
const COLD_AFTER = 1.5;
const COLDS_IN = 3;
const WARMS_IN = 1.2;
/** How hard the cold sinks, the child's warmth rises, and an open window's draft pours down, at most. */
const COLD = 0.9;
const WARM = 0.45;
const DRAFT = 0.55;
/** Only what's this near them shows in the dust, and how far in from an open window its draft comes down. */
const NEAR = 7;
const DRAFT_IN = 0.45;
/** Moved less than this in a frame, it's standing still. */
const STILL = 0.004;

/**
 * Which way the air moves in the house, as the dust in a beam shows it. Warm air rises and cold air sinks, and that's all of it.
 * Somebody alive is warm, so the dust drifts up off a child keeping still. It has no warmth, as it has no breath, and where it
 * has stood a while the dust comes straight down in still air, though there's nothing to see there. Moving, it's only a stir.
 * An open window pours cold in and down too, so that a falling of dust by the glass could be either. At rest, there's no cold.
 */
export class Air {
  /** x, y, z and how hard: rising if more than 0, sinking if less. */
  readonly sources = new Float32Array(AIRS * 4);
  private stillFor = 0;
  private cold = 0;
  private last = new Vector3();
  private childStill = 0;
  private childLast = new Vector3();

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  update(dt: number) {
    const { ghost, world } = this;
    const { player, child } = world;
    const moved = Vector3.DistanceSquared(this.last, ghost.position) > STILL * STILL;
    this.last.copyFrom(ghost.position);
    this.stillFor = moved ? 0 : this.stillFor + dt;
    const isCold = this.stillFor > COLD_AFTER && !ghost.isAtRest;
    this.cold = Math.min(1, Math.max(0, this.cold + (isCold ? dt / COLDS_IN : -dt / WARMS_IN)));

    const found: { at: Vector3; strength: number }[] = [];
    if (this.cold > 0) found.push({ at: ghost.position, strength: -COLD * this.cold });
    if (child && !child.isOut) {
      const childMoved = Vector3.DistanceSquared(this.childLast, child.position) > STILL * STILL;
      this.childLast.copyFrom(child.position);
      this.childStill = childMoved ? 0 : Math.min(1, this.childStill + dt / COLDS_IN);
      if (this.childStill > 0) found.push({ at: child.position, strength: WARM * this.childStill });
    }
    const drafts = world.windows
      .filter((w) => w.gap > 0.05)
      .map((w) => ({ at: w.center.add(w.spec.inward.scale(DRAFT_IN)), strength: -DRAFT * Math.min(1, w.gap) }))
      .sort((a, b) => Vector3.DistanceSquared(a.at, player.position) - Vector3.DistanceSquared(b.at, player.position));
    found.push(...drafts);

    this.sources.fill(0);
    let i = 0;
    for (const { at, strength } of found) {
      if (i >= AIRS) break;
      if (Math.hypot(at.x - player.position.x, at.z - player.position.z) > NEAR) continue;
      this.sources.set([at.x, at.y, at.z, strength], i++ * 4);
    }
  }
}
