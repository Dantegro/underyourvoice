import { Quaternion, TransformNode, Vector3, type Mesh } from "./babylon";
import { scratchedOut, turnedToWall } from "./furniture";
import type { Ghost, Haunting } from "./ghost";
import type { Stage } from "./hold";
import type { Room } from "./house";
import { Kit, type Picture } from "./kit";
import { EYES } from "./paintings";
import { ART } from "./textures";
import type { World } from "./world";

/** Seconds of looking, with light on it, for how it hangs to have sunk in, and for a change to. */
const SINKS_IN = 1.5;
const FOUND_IN = 0.5;
/** How near they have to be, and what counts as the middle of the view. Off to the side it sinks in this much slower. */
const NEAR = 5;
const MIDDLE = 0.88;
const ASIDE = 1 / 3;
/** Seconds it has to be out of sight before anything's done to it. */
const AWAY = 1.8;
/** Seconds they'd be sure how it hung. */
const REMEMBERED = 60;
/** One that nobody found goes back after this long. */
const UNFOUND = 90;
/** How often one that was found goes back as soon as they look away, and how often it never does. */
const SLIPS = 0.25;
const STAYS = 0.15;
/** In the last stage, how often it's every one in the room, once a visit. */
const ALL = 0.7;
/** How many it changes in a visit, apart from that. */
const MOST = 4;
/** Pictures looked at each step. Checking what's in the way is slow. */
const CHECKED = 3;
/** Seconds from some being looked at to the next, however many frames there are in that. */
const CHECK_EVERY = 0.016;
/** How likely a change still is that it could have made one or two stages ago. */
const OUTGROWN = [1, 0.2, 0.04];

interface Change {
  name: string;
  /** The stage of the hold it takes. */
  from: Stage;
  /** How well it suits each haunting. 1 if left out. */
  fits?: Partial<Record<Haunting["name"], number>>;
  /** Only pictures of somebody. */
  portraits?: boolean;
  /** How far it's turned on the wall. */
  turn?: () => number;
  /** Drawn over it, around its middle. */
  draw?: (k: Kit, p: Picture) => void;
}

const CHANGES: Change[] = [
  { name: "hanging by a corner", from: 1, turn: () => (Math.random() < 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.25) },
  { name: "upside down", from: 2, fits: { unaware: 3 }, turn: () => Math.PI },
  { name: "turned to the wall", from: 2, fits: { grieving: 3 }, draw: turnedToWall },
  { name: "scratched out", from: 3, fits: { unfinished: 3 }, portraits: true, draw: scratchedOut },
  {
    name: "nobody in it",
    from: 3,
    fits: { grieving: 2 },
    portraits: true,
    draw: (k, p) => k.picture("art", ART.empties[ART.portraits.indexOf(p.cell)], [0, 0, 0.016], p.width, p.height),
  },
  {
    name: "no eyes",
    from: 3,
    portraits: true,
    draw: (k, p) => {
      for (const side of [-1, 1]) {
        const eye = Array.from({ length: 14 }, (_, i): [number, number] => {
          const a = (i / 14) * Math.PI * 2;
          return [(side * EYES.x + Math.cos(a) * 0.05) * p.width, (EYES.y + Math.sin(a) * 0.044) * p.height];
        });
        k.place([0, 0, 0.016], 0, () => k.polygon("matte", eye, "#020202"));
      }
    },
  },
];

/** One of them on its wall. */
class Hung {
  readonly center: Vector3;
  readonly isPortrait: boolean;
  /** Seconds it's been looked at, as it is now. */
  seen = 0;
  /** When they last got a look at it, and when any of it was last on screen. */
  lookedAt = -Infinity;
  inViewAt = -Infinity;
  checkedAt = 0;
  change: { name: string; at: number; slips: boolean; stays: boolean } | null = null;
  private node: TransformNode;
  private straight = new Quaternion();
  private over: Mesh[] = [];
  /** Its middle and its corners, just off the wall. */
  private points: Vector3[];

  constructor(
    private world: World,
    readonly room: Room,
    readonly picture: Picture,
    own: Kit,
  ) {
    const { at, width, height } = picture;
    this.node = new TransformNode("picture", world.scene);
    at.decompose(undefined, this.straight, this.node.position);
    this.turn(0);
    for (const mesh of own.build([room])) {
      mesh.parent = this.node;
      // Marks would cast the shadow of their whole square.
      if (mesh.material !== world.house.finishes.mark) world.house.meshes.push(mesh);
    }
    this.isPortrait = ART.portraits.includes(picture.cell);
    const [w, h] = [width / 2, height / 2];
    this.points = [[0, 0], [-w, -h], [w, -h], [-w, h], [w, h]].map(([x, y]) => Vector3.TransformCoordinates(new Vector3(x, y, 0.06), at));
    this.center = this.points[0];
  }

  /** Nothing's been done to it, beyond hanging it the wrong way up. */
  get isFree() {
    return !this.change && (!this.picture.isSign || !!this.picture.upsideDown);
  }

  get isInView() {
    return this.points.some((p) => this.world.player.canSee(p));
  }

  get isLit() {
    return this.room.lit || this.world.player.isLighting(this.center);
  }

  apply({ name, turn, draw }: Change) {
    if (turn) this.turn(turn());
    if (draw) {
      const kit = new Kit(this.world.scene, this.world.house.finishes);
      draw(kit, this.picture);
      this.over = kit.build([this.room]);
      for (const mesh of this.over) {
        mesh.parent = this.node;
        // Starts on its shader, or it would only appear a moment after they look back.
        mesh.isReady(true);
      }
    }
    this.change = { name, at: this.world.clock.time, slips: Math.random() < SLIPS, stays: Math.random() < STAYS };
    this.seen = 0;
  }

  revert() {
    this.turn(0);
    for (const mesh of this.over) mesh.dispose();
    this.over = [];
    this.change = null;
    this.seen = 0;
  }

  /** Away from how it hung at first. */
  private turn(by: number) {
    const angle = by + (this.picture.upsideDown ? Math.PI : 0);
    this.node.rotationQuaternion = this.straight.multiply(Quaternion.RotationAxis(Vector3.Forward(), angle));
  }
}

/**
 * The framed pictures, and what the player has seen of each. One they know the look of may be another way when they look
 * again, and as it was once they've gone. It's only ever touched while none of it is on screen.
 */
export class Pictures {
  readonly all: Hung[] = [];
  private next = 0;
  private nextCheck = 0;
  private hasTakenAll = false;
  private altered = 0;

  /** How many it has changed, kept with a visit left in the middle (`kept.ts`): it isn't a fresh allowance. */
  get changes() {
    return { altered: this.altered, all: this.hasTakenAll };
  }
  set changes(kept: { altered: number; all: boolean }) {
    this.altered = Number.isFinite(kept.altered) ? kept.altered : 0;
    this.hasTakenAll = kept.all === true;
  }

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {
    for (const [room, kit] of world.house.kits) {
      for (const picture of kit.pictures) if (picture.own) this.all.push(new Hung(world, room, picture, picture.own));
    }
  }

  update() {
    const now = this.world.clock.time;
    if (now < this.nextCheck || this.all.length === 0) return;
    this.nextCheck = now + CHECK_EVERY;
    for (let i = 0; i < CHECKED; i++) this.check(this.all[this.next++ % this.all.length]);
  }

  /** There's one it could change now. */
  get canAlter() {
    return this.altered < MOST && this.choices().length > 0;
  }

  alter() {
    const choices = this.choices();
    const hung = choices[Math.floor(Math.random() * choices.length)];
    if (!hung) return;
    const change = this.pickChange(hung);
    this.altered++;
    hung.apply(change);
    if (this.world.hold.stage < 3 || this.hasTakenAll || Math.random() > ALL) return;
    this.hasTakenAll = true;
    for (const other of this.all) {
      if (other.room === hung.room && other.isFree && !other.isInView) other.apply(other.isPortrait || !change.portraits ? change : this.pickChange(other));
    }
  }

  private check(hung: Hung) {
    const { clock, player } = this.world;
    const now = clock.time;
    const dt = Math.min(0.5, now - hung.checkedAt);
    hung.checkedAt = now;
    if (hung.isInView) {
      hung.inViewAt = now;
      if (Vector3.Distance(hung.center, player.position) > NEAR || !hung.isLit || !player.canSee(hung.center)) return;
      hung.seen += dt * (player.isFacing(hung.center, MIDDLE) ? 1 : ASIDE);
      hung.lookedAt = now;
      return;
    }
    if (!hung.change && now - hung.lookedAt > REMEMBERED) hung.seen = 0;
    if (this.isOver(hung)) hung.revert();
  }

  /** It's time it went back to how it was. */
  private isOver({ change, seen, inViewAt, room }: Hung) {
    const { clock, player } = this.world;
    const now = clock.time;
    if (!change || now - inViewAt < AWAY) return false;
    if (seen < FOUND_IN) return now - change.at > UNFOUND;
    return !change.stays && (change.slips || player.room !== room);
  }

  /** Ones the player would know were different, in or next to the ghost's room. None while another is still to be put back. */
  private choices() {
    if (this.all.some((h) => h.change && !(h.change.stays && h.seen >= FOUND_IN))) return [];
    const now = this.world.clock.time;
    const { room } = this.ghost;
    const near = new Set([room, ...this.world.house.links.filter((l) => l.rooms.includes(room)).flatMap((l) => l.rooms)]);
    return this.all.filter(
      (h) => h.isFree && near.has(h.room) && h.seen >= SINKS_IN && now - h.inViewAt >= AWAY && now - h.lookedAt < REMEMBERED && this.changesFor(h).length > 0 && !h.isInView,
    );
  }

  private changesFor({ isPortrait }: Hung) {
    return CHANGES.filter((c) => c.from <= this.world.hold.stage && (isPortrait || !c.portraits));
  }

  private pickChange(hung: Hung) {
    const { name } = this.ghost.haunting;
    const { stage } = this.world.hold;
    const options = this.changesFor(hung).map((change) => ({ change, weight: (change.fits?.[name] ?? 1) * OUTGROWN[stage - change.from] }));
    let left = Math.random() * options.reduce((sum, o) => sum + o.weight, 0);
    return (options.find((o) => (left -= o.weight) <= 0) ?? options[0]).change;
  }
}
