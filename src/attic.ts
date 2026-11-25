import { Color3, Mesh, MeshBuilder, StandardMaterial, Vector3 } from "./babylon";
import { ATTIC } from "./exterior";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** How often there's a light on up there as they arrive, and as they leave. */
const ARRIVING = 0.45;
const LEAVING = 0.4;
/** Seconds outside before it comes on, and to come on and go out. */
const AFTER = [5, 16];
const COMES_ON = 4;
const GOES_OUT = 0.16;
/** Seconds of being looked at before it goes out, and of it being there before somebody is at the glass. */
const LOOKED_AT = 1.5;
const STANDS_AFTER = 0.5;
/** Cosine of looking right at it, and of having it anywhere in view. */
const LOOKING = 0.975;
const IN_VIEW = 0.8;
/** Nearer than this and they're under it. */
const UNDER = 4.6;
const LIT = new Color3(0.5, 0.33, 0.13);
const DARK = new Color3(0.012, 0.014, 0.018);

/**
 * The attic window, in the gable over the front door. Its hatch is nailed shut. Now and then there's a light on in it, from the
 * yard, and somebody at it, until it's looked at. Never noted.
 */
export class Attic {
  private readonly pane: StandardMaterial;
  private readonly somebody: Mesh;
  private level = 0;
  private isOn = false;
  private outside = 0;
  private lookedAt = 0;
  private wasIndoors = false;
  /** Seconds outside before it comes on, if it's going to this time. */
  private comesOn = this.roll(ARRIVING);

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    const { scene } = world;
    const { x, y, z, width, height } = ATTIC;
    const middle = new Vector3(x, y + height / 2, z - 0.006);
    this.pane = new StandardMaterial("attic", scene);
    this.pane.diffuseColor = Color3.Black();
    this.pane.specularColor = Color3.Black();
    this.pane.emissiveColor = DARK.clone();
    const pane = MeshBuilder.CreatePlane("attic", { width, height }, scene);
    pane.position.copyFrom(middle);
    pane.material = this.pane;
    pane.isPickable = false;

    const black = new StandardMaterial("attic-somebody", scene);
    black.diffuseColor = black.specularColor = Color3.Black();
    black.emissiveColor = new Color3(0.008, 0.006, 0.004);
    const head = MeshBuilder.CreateDisc("attic-somebody", { radius: 0.095, tessellation: 24 }, scene);
    head.scaling.y = 1.3;
    head.position.set(0.02, 0.16, 0);
    const neck = MeshBuilder.CreatePlane("attic-somebody", { width: 0.09, height: 0.16 }, scene);
    neck.position.set(0, 0.04, 0);
    const shoulders = MeshBuilder.CreateDisc("attic-somebody", { radius: 0.23, tessellation: 24, arc: 0.5 }, scene);
    shoulders.scaling.y = 0.62;
    shoulders.position.set(0, -0.15, 0);
    const body = MeshBuilder.CreatePlane("attic-somebody", { width: 0.46, height: height / 2 - 0.15 }, scene);
    body.position.set(0, -0.15 - (height / 2 - 0.15) / 2, 0);
    this.somebody = Mesh.MergeMeshes([head, neck, shoulders, body])!;
    this.somebody.name = "attic-somebody";
    this.somebody.material = black;
    this.somebody.isPickable = false;
    this.somebody.position.copyFrom(middle).addInPlaceFromFloats(-0.12, 0, -0.004);
    this.somebody.setEnabled(false);
  }

  update(dt: number) {
    if (!this.world.isHaunted) return;
    const { player, reading, testimony, log } = this.world;
    const indoors = this.world.isIndoors(player.position);
    if (this.wasIndoors && !indoors) {
      // Out again. If something they said in there was never theirs, it sees them off.
      const isStanding = testimony.calls.length > log.caught.length;
      this.comesOn = reading.isDone ? Infinity : this.roll(isStanding ? 1 : LEAVING, isStanding ? 0.2 : 1);
      this.outside = 0;
    }
    this.wasIndoors = indoors;
    if (!indoors) this.outside += dt;

    const at = this.somebody.position;
    const isLooking = !indoors && player.isFacing(at, LOOKING);
    if (this.isOn) {
      if (isLooking) this.lookedAt += dt;
      const isNear = Math.hypot(player.position.x - at.x, player.position.z - at.z) < UNDER;
      if (indoors || isNear || this.lookedAt > LOOKED_AT || this.ghost.isShowing) this.isOn = false;
    } else if (!indoors && this.outside > this.comesOn && !player.isFacing(at, IN_VIEW) && !this.ghost.isShowing) {
      // Once, and never where they'd see it come on.
      this.isOn = true;
      this.comesOn = Infinity;
      this.lookedAt = 0;
    }

    const before = this.level;
    this.level = Math.max(0, Math.min(1, this.level + dt / (this.isOn ? COMES_ON : -GOES_OUT)));
    if (this.level === before) return;
    Color3.LerpToRef(DARK, LIT, this.level, this.pane.emissiveColor);
    this.somebody.setEnabled(this.level > STANDS_AFTER && this.world.visibility > 0);
  }

  private roll(chance: number, sooner = 1) {
    return Math.random() < chance ? sooner * (AFTER[0] + Math.random() * (AFTER[1] - AFTER[0])) : Infinity;
  }
}
