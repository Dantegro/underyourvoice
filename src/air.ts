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
  /** Each open window's draft, how far it is from them, and whether it's been put in yet: kept, since it's every frame. */
  private readonly drafts: { x: number; y: number; z: number; strength: number; away: number; isUsed: boolean }[] = [];
  private count = 0;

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

    this.sources.fill(0);
    this.count = 0;
    // The cold and the child first, then the drafts nearest first, as many as there's room for.
    if (this.cold > 0) this.add(ghost.position.x, ghost.position.y, ghost.position.z, -COLD * this.cold);
    if (child && !child.isOut) {
      const childMoved = Vector3.DistanceSquared(this.childLast, child.position) > STILL * STILL;
      this.childLast.copyFrom(child.position);
      this.childStill = childMoved ? 0 : Math.min(1, this.childStill + dt / COLDS_IN);
      if (this.childStill > 0) this.add(child.position.x, child.position.y, child.position.z, WARM * this.childStill);
    }
    const { drafts } = this;
    let open = 0;
    for (const w of world.windows) {
      if (w.gap <= 0.05) continue;
      const draft = (drafts[open++] ??= { x: 0, y: 0, z: 0, strength: 0, away: 0, isUsed: false });
      const { center, spec } = w;
      draft.x = center.x + spec.inward.x * DRAFT_IN;
      draft.y = center.y + spec.inward.y * DRAFT_IN;
      draft.z = center.z + spec.inward.z * DRAFT_IN;
      draft.strength = -DRAFT * Math.min(1, w.gap);
      const dx = draft.x - player.position.x;
      const dy = draft.y - player.position.y;
      const dz = draft.z - player.position.z;
      draft.away = dx * dx + dy * dy + dz * dz;
      draft.isUsed = false;
    }
    while (this.count < AIRS) {
      let nearest: (typeof drafts)[number] | null = null;
      for (let i = 0; i < open; i++) if (!drafts[i].isUsed && (!nearest || drafts[i].away < nearest.away)) nearest = drafts[i];
      if (!nearest) break;
      nearest.isUsed = true;
      this.add(nearest.x, nearest.y, nearest.z, nearest.strength);
    }
  }

  /** Into the next place there is, if it's near enough them to show. */
  private add(x: number, y: number, z: number, strength: number) {
    const { player } = this.world;
    if (this.count >= AIRS || Math.hypot(x - player.position.x, z - player.position.z) > NEAR) return;
    const i = this.count++ * 4;
    this.sources[i] = x;
    this.sources[i + 1] = y;
    this.sources[i + 2] = z;
    this.sources[i + 3] = strength;
  }
}
