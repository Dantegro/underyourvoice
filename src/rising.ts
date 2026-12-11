import { drawTexture } from "./drawn";
import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import type { Room } from "./house";
import { POOL } from "./motelSpots";
import type { Happening } from "./past";
import { isMotel, isStation } from "./site";
import { PIT, PUMPS } from "./stationSpots";
import { sharpness } from "./surface";
import type { World } from "./world";

/** Out of the most there'll be (`MOST` in `seep.ts`): what's there at the first, and how much of it there is at the last. */
const FIRST = 0.2;
/** Where the yard's ground is at the garage (`stationOutside.ts`). */
const YARD = -0.15;
/** Past the drain in the pit's floor (`DRAIN` in `garageFinds.ts`), and short of the steps. */
const DRAIN_CLEAR = 2.0;
/** The pit's steps, at its back end. */
const STEPS = PIT.steps * PIT.tread;

interface Spread {
  /** Where it starts from, on what it lies on. */
  at: Vector3;
  /** How big it gets, along x and z, at the most. */
  size: [number, number];
  /** How far up it comes at the most: water standing deeper, rather than spreading. */
  rises: number;
  color: string;
  rough: number;
  /** Lit by this room's lamp, or by the moon only. */
  room: Room | null;
}

/** What each place has of its own for what happened, if it has anything: where it gathers. */
function spreadFor(world: World, happening: Happening): Spread | null {
  const { rooms } = world.house;
  // The motel's drained pool takes water again, from its deep end.
  if (isMotel && happening === "drowned") return { at: new Vector3((POOL.minX + POOL.maxX) / 2, -0.15 - POOL.deep + 0.01, POOL.maxZ - 1.4), size: [POOL.maxX - POOL.minX - 0.1, 2.7], rises: 0.06, color: "#0a0e10", rough: 0.12, room: null };
  // The garage's pit fills, along its floor short of the drain, so that what's down that is still to be found.
  if (isStation && happening === "drowned") return { at: new Vector3((PIT.minX + PIT.maxX) / 2, -PIT.deep + 0.008, (DRAIN_CLEAR + PIT.maxZ - STEPS) / 2), size: [PIT.maxX - PIT.minX - 0.02, PIT.maxZ - STEPS - DRAIN_CLEAR], rises: 0.12, color: "#0a0e10", rough: 0.12, room: rooms["back hall"] };
  // Petrol runs out from under the pump whose nozzle is down, and spreads, though nobody's had any out of it in thirty years.
  if (isStation && happening === "fire") return { at: new Vector3(PUMPS.xs[1] + 0.9, YARD + 0.019, PUMPS.z + 0.9), size: [2.4, 1.8], rises: 0, color: "#1a1610", rough: 0.2, room: null };
  return null;
}

/**
 * The place's own share of what's still happening (2026-12-11): as the seep grows in the room it happened in, something only
 * this place has gathers too, out of sight, in step with it. It says what happened as the seep does, and never to whom.
 */
export class Rising {
  private mesh: Mesh;
  private base: Vector3;
  /** How far it has come, out of 1. */
  private shown = 0;
  private wait = 0;

  constructor(
    private world: World,
    private spread: Spread,
  ) {
    const { scene } = world;
    this.mesh = MeshBuilder.CreateGround("rising", { width: spread.size[0], height: spread.size[1] }, scene);
    const mat = new StandardMaterial("rising", scene);
    // Soft at its edges and uneven, as anything spilt lies: blots drawn over each other, the same for every visit.
    const [w, h] = [256, Math.round((256 * spread.size[1]) / spread.size[0])];
    mat.diffuseTexture = drawTexture(scene, "rising", w, h, (c) => {
      let seed = 7;
      const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const [x, y] = [w * (0.25 + 0.5 * next()), h * (0.25 + 0.5 * next())];
        const r = Math.min(w, h) * (0.22 + 0.2 * next());
        const blot = c.createRadialGradient(x, y, 0, x, y, r);
        blot.addColorStop(0, spread.color + "f0");
        blot.addColorStop(0.7, spread.color + "c0");
        blot.addColorStop(1, spread.color + "00");
        c.fillStyle = blot;
        c.fillRect(0, 0, w, h);
      }
    }, true);
    mat.diffuseTexture.hasAlpha = true;
    mat.useAlphaFromDiffuseTexture = true;
    mat.specularColor = new Color3(0.04, 0.04, 0.04);
    mat.specularPower = sharpness(spread.rough);
    this.mesh.material = mat;
    this.mesh.isPickable = false;
    this.mesh.receiveShadows = true;
    this.base = spread.at.clone();
    this.mesh.position.copyFrom(this.base);
    spread.room?.light.includedOnlyMeshes.push(this.mesh);
    // Not there until there's some of it.
    this.mesh.setEnabled(false);
  }

  static for(world: World, happening: Happening) {
    const spread = spreadFor(world, happening);
    return spread ? new Rising(world, spread) : null;
  }

  /** Its middle and how far it would reach at `scale`: none of it may be seen growing. */
  private reach(scale: number) {
    const { x, y, z } = this.mesh.position;
    const [w, h] = [(this.spread.size[0] * scale) / 2, (this.spread.size[1] * scale) / 2];
    return [[0, 0], [-w, -h], [w, -h], [-w, h], [w, h]].map(([a, b]) => new Vector3(x + a, y, z + b));
  }

  /** As far as the seep has come, `of` its most, once nobody's looking at it: looked for each second until then. */
  update(dt: number, of: number) {
    if (of <= this.shown || (this.wait -= dt) > 0) return;
    this.wait = 1;
    const scale = FIRST + (1 - FIRST) * of;
    if (this.reach(scale).some((p) => this.world.player.canSee(p))) return;
    this.shown = of;
    this.mesh.scaling.set(scale, 1, scale);
    this.mesh.position.y = this.base.y + this.spread.rises * of;
    this.mesh.setEnabled(true);
  }
}
