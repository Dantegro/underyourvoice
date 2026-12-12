import { Vector3 } from "./babylon";
import { CROOKED, FROM_GROUND, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import type { Glimpse } from "./glimpse";
import type { Room } from "./house";
import { drawCarried, Item } from "./props";
import type { World } from "./world";

/** On the chest in the hallway, where the 12 before left it. */
const AT = new Vector3(0.71, 0.905, 4.47);
/** How many it has left in it. */
const SHOTS = 3;
/** How bright the flash is, as light from everywhere, and how fast it goes, per second. */
const FLASH = 1;
const FLASH_FADES = 13;
/** Seconds somebody can be seen by it, and how far off from them. */
const SHOWN_FOR = 0.2;
const SHOWN_FROM = [1.6, 10];
const SHOWN_FIRM = 0.45;

/** Lit by it, for as long as it lasts. */
class Flashed implements Glimpse {
  readonly kind = "flashed";
  seenFor = 0;
  private age = 0;

  constructor(
    world: World,
    private figure: Figure,
    readonly room: Room,
    at: Vector3,
  ) {
    figure.root.position.set(at.x, 0, at.z);
    figure.face(world.player.position.subtract(at));
    figure.pose(0, (Math.random() < 0.5 ? 1 : -1) * CROOKED);
    figure.stature = 0.97 + Math.random() * 0.12;
    figure.show({ murk: true, tail: FROM_GROUND, firm: SHOWN_FIRM });
  }

  get head() {
    return this.figure.head;
  }

  update(dt: number, looking: boolean) {
    this.age += dt;
    // However short it is, it's all there in the one flash.
    if (looking) this.seenFor = 1;
    if (this.age < SHOWN_FOR) return true;
    this.figure.hide();
    return false;
  }

  stop() {
    this.figure.hide();
  }
}

/** An instant camera, left by the 12 before. Nobody has any use for it but the ghost. */
export class FlashCamera {
  private readonly item: Item;
  private left = SHOTS;
  private flash = 0;
  /** Where it went off: it's that room's light that flashes. */
  private flashedIn: Room | null = null;

  constructor(
    private world: World,
    private figure: Figure,
  ) {
    const mesh = drawCarried(world, "camera", "shiny", (k, f) => {
      k.box(f, [-0.07, -0.05, -0.045], [0.07, 0.05, 0.03], "#34322e");
      k.box(f, [-0.0715, 0.018, -0.02], [0.0715, 0.066, 0.032], "#b3aa92");
      k.rod(f, [0.005, -0.004, 0.03], [0.005, -0.004, 0.062], 0.066, "#1b1a18", 0.056, 22);
      k.rod(f, [0.005, -0.004, 0.06], [0.005, -0.004, 0.064], 0.036, "#3c4a55", 0.036, 18);
      k.box(f, [-0.064, 0.026, 0.03], [-0.022, 0.058, 0.036], "#d6d2c4");
      k.box(f, [0.036, 0.034, 0.03], [0.06, 0.054, 0.036], "#15171a");
      k.box(f, [-0.056, -0.052, 0.018], [0.056, -0.042, 0.04], "#0c0b0a");
      k.ball(f, [0.054, -0.012, 0.034], 0.018, "#7a231a");
      for (let i = 0; i < 4; i++) k.box(f, [-0.07, 0.008 - i * 0.006, 0.0285], [0.07, 0.011 - i * 0.006, 0.0315], ["#7a231a", "#8a5a22", "#7f7a3a", "#34505a"][i]);
    });
    this.item = new Item(world, mesh, AT);
    // Nobody can use it: the button gives, and nothing happens.
    this.item.use = () => world.audio.deadClick(this.item.mesh.position);
    world.items.push(this.item);
    world.player.knowOf(this.item);
  }

  /** Shots left, kept with a visit left in the middle (`kept.ts`): taken up again, it isn't loaded afresh. */
  keep() {
    return this.left;
  }

  restore(left: number) {
    if (Number.isInteger(left)) this.left = Math.max(0, Math.min(SHOTS, left));
  }

  /** What it adds to the light there is everywhere. */
  get light() {
    return this.flash;
  }

  /** It could go off by itself, with the ghost beside it. */
  canGoOff(ghost: Ghost) {
    return this.left > 0 && this.item.isResting && this.item.room === ghost.room;
  }

  /** With nobody near it. Where they can see in, there's somebody there for as long as it's light. */
  goOff(ghost: Ghost, mayShow: boolean) {
    const { audio, player, visibility } = this.world;
    this.left--;
    const at = this.item.mesh.position;
    audio.shutter(at);
    this.world.child?.flashed(this.item.room);
    if (player.room !== ghost.room && !player.hasLineOfSight(at)) return { at, glimpse: null };
    this.flashedIn?.setFlash(0);
    this.flashedIn = this.item.room;
    this.flash = FLASH;
    const distance = ghost.playerDistance;
    const isInSight = distance > SHOWN_FROM[0] && distance < SHOWN_FROM[1] && ghost.room.isClear(ghost.position, 0.25) && player.canSee(ghost.head);
    return { at, glimpse: isInSight && mayShow && visibility > 0 ? new Flashed(this.world, this.figure, ghost.room, ghost.position) : null };
  }

  update(dt: number) {
    if (this.flash === 0) return;
    this.flash = this.flash < 0.01 ? 0 : this.flash * Math.exp(-dt * FLASH_FADES);
    this.flashedIn?.setFlash(this.flash);
  }
}
