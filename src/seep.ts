import { Vector3 } from "./babylon";
import type { Room } from "./house";
import type { Happening } from "./past";
import { Rising } from "./rising";
import { keepIn, Scene } from "./signs";
import { MARK } from "./textures";
import type { World } from "./world";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** Seconds after they come in before there's more of it, then between one and the next. The house's hold on them hurries it. */
const FIRST = [100, 170];
const THEN = [75, 130];
const HURRIES = 0.35;
const MOST = 6;
/** Seconds before trying again if they're there to see it. */
const WAITS = 6;

/** Grown back as a visit is taken up again, where they may be standing: it's there before they come round, so seen or not. */
let isRegrowing = false;

const wall = (s: Scene, room: Room, marks: number[], size: number, y: number) =>
  s.onWall(room, size, size, y, (k) => k.picture("mark", pick(marks), [0, y, 0.0045], size, size, rand(-0.4, 0.4)), { unless: (at) => !isRegrowing && s.world.player.canSee(at) });

const floor = (s: Scene, room: Room, mark: number, size: number) =>
  s.onFloor(room, 0.25, (k, found) => {
    const p = keepIn(room, found, size);
    k.flat("mark", mark, [p.x, 0.0188, p.z], size, size, rand(0, 6));
  }, (found) => {
    const { x, y, z } = keepIn(room, found, size);
    const r = size / 2;
    return isRegrowing || ![[0, 0], [-r, 0], [r, 0], [0, -r], [0, r]].some(([a, b]) => s.world.player.canSee(new Vector3(x + a, y + 0.03, z + b)));
  });

/** What there's more of. `n` is how many times it has been. */
const MORE: Record<Happening, (s: Scene, room: Room, n: number) => boolean> = {
  fire: (s, room) => wall(s, room, [MARK.soot], rand(0.6, 1), rand(1.5, 1.8)),
  drowned: (s, room) => floor(s, room, MARK.puddle, rand(0.7, 1.1)),
  "shut away": (s, room) => wall(s, room, [MARK.tally, MARK.scratches], rand(0.4, 0.6), rand(0.5, 1)),
  vanished: (s, room, n) => wall(s, room, [MARK.hand, MARK.smear], 0.26, 0.6 + 0.3 * n),
  killed: (s, room, n) => (n % 2 ? wall(s, room, [MARK.smear, MARK.dent], 0.32, rand(0.9, 1.4)) : floor(s, room, MARK.stain, rand(0.5, 0.8))),
  left: (s, room) => wall(s, room, [MARK.crack, MARK.mold], rand(0.7, 1), rand(1.3, 1.8)),
};

/**
 * Where it happened, it's still happening: what it left there grows while nobody's looking. What happened to the others
 * stays as it was, which is how to tell them apart. Silent and never noted.
 */
export class Seep {
  /** How much more there is than when they came in. */
  grown = 0;
  private due = rand(FIRST[0], FIRST[1]);

  /** What the place has of its own that gathers with it, if anything (`rising.ts`). */
  private rising: Rising | null;

  constructor(private world: World) {
    this.rising = Rising.for(world, world.past.happening);
  }

  /** How much it had grown in a visit left in the middle (`kept.ts`): quit and taken up again, it started over. */
  keep() {
    return this.grown;
  }

  restore(grown: number) {
    const { past, house } = this.world;
    const n = Math.min(MOST, Math.max(0, Math.floor(grown) || 0));
    isRegrowing = true;
    for (let i = this.grown; i < n; i++) if (MORE[past.happening](new Scene(this.world), past.place, i)) this.grown++;
    isRegrowing = false;
    if (this.grown > 0) house.kits.get(past.place)!.build([past.place]);
  }

  update(dt: number) {
    const { past, player, hold, house, reading } = this.world;
    this.rising?.update(dt, this.grown / MOST);
    if (player.enteredAt === null || this.grown >= MOST || reading.isDone) return;
    this.due -= dt * (1 + HURRIES * hold.stage);
    if (this.due > 0) return;
    const { place, happening } = past;
    if (player.room === place || !MORE[happening](new Scene(this.world), place, this.grown)) {
      this.due = WAITS;
      return;
    }
    house.kits.get(place)!.build([place]);
    this.grown++;
    this.due = rand(THEN[0], THEN[1]);
  }
}
