import { Vector3, type Mesh } from "./babylon";
import type { Room } from "./house";
import type { Player } from "./player";
import { floorAt } from "./rugs";
import { MARK } from "./textures";
import type { World } from "./world";

/** Metres between prints, and how far to either side of the way they walk. */
const STEP = 0.72;
const SIDE = 0.09;
/** How much mud each print takes off the boots, and below what there's none left to leave. */
const WIPES = 0.84;
const CLEAN = 0.12;
/** Seconds a print stays as it was left, then takes to dry to nothing. */
const WET_FOR = 70;
const DRIES_IN = 260;
/** Steps it dries in: each is a change sent to guests (`made.ts`), so not every frame. */
const DRYING_STEPS = 20;
/** The most of one officer's prints kept at once: each is a mesh of its own. The oldest go first. */
const MOST_PRINTS = 24;
/** How dark the bare feet are in it: wet on mud. */
const BARE = 0.85;
const SHRUNK = 0.86;

export interface Print {
  at: Vector3;
  heading: number;
  /** -1 for the left foot, 1 for the right. */
  side: number;
  room: Room;
  made: number;
  mud: number;
  /** Something has walked in it. */
  trodden: boolean;
  /** Dried away, or cleared for newer ones. */
  gone?: boolean;
  meshes: { mesh: Mesh; strength: number }[];
}

interface Boots {
  last: Vector3 | null;
  mud: number;
  side: number;
  prints: Print[];
}

/**
 * Muddy bootprints on wet visits (notes/house.md, Two sets of footprints in the rain): every officer coming in from the yard
 * leaves a fading line of prints from the door, and they dry as the visit goes on. Each officer's are their own, and the ghost
 * can walk in them (`tread` in `ghostActions.ts`). Only the host's game lays them: a kit's build is sent to guests (`made.ts`).
 */
export class Tracks {
  private readonly boots = new Map<Player, Boots>();

  constructor(private world: World) {}

  get isWet() {
    const { kind } = this.world.weather;
    return kind === "rain" || kind === "storm";
  }

  /** One officer's prints, oldest first, those that haven't dried away. */
  of(player: Player): readonly Print[] {
    return this.boots.get(player)?.prints ?? [];
  }

  update() {
    if (!this.isWet) return;
    const { world } = this;
    for (const player of world.officers()) {
      let boots = this.boots.get(player);
      if (!boots) this.boots.set(player, (boots = { last: null, mud: 0, side: 1, prints: [] }));
      const at = player.position;
      if (player.isOut || player.hiding) {
        boots.last = null;
        continue;
      }
      // The yard's wet through: out there the boots take up all they can.
      if (!world.isIndoors(at)) {
        boots.mud = 1;
        boots.last = at.clone();
        continue;
      }
      if (boots.mud < CLEAN) continue;
      if (!boots.last) {
        boots.last = at.clone();
        continue;
      }
      const [dx, dz] = [at.x - boots.last.x, at.z - boots.last.z];
      if (Math.hypot(dx, dz) < STEP) continue;
      boots.last = at.clone();
      boots.side = -boots.side;
      this.leave(boots, Math.atan2(dx, dz), at);
      boots.mud *= WIPES;
    }
  }

  private leave(boots: Boots, heading: number, at: Vector3) {
    const { house, clock } = this.world;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const [x, z] = [at.x + cos * SIDE * boots.side, at.z - sin * SIDE * boots.side];
    // On the floor, or on a rug where there is one: a print under it is no print.
    const p = new Vector3(x, floorAt(x, z) + 0.012, z);
    const room = this.world.roomAt(p);
    if (!this.world.isIndoors(p) || !room.isClear(p, 0.08)) return;
    const kit = house.kits.get(room);
    if (!kit) return;
    kit.place([p.x, p.y, p.z], heading, () => kit.flat("mark", MARK.boot, [0, 0, 0], boots.side < 0 ? -0.12 : 0.12, 0.3));
    const strength = Math.min(1, 0.3 + boots.mud * 0.75);
    const print: Print = { at: p, heading, side: boots.side, room, made: clock.time, mud: boots.mud, trodden: false, meshes: kit.build([room]).map((mesh) => ({ mesh, strength })) };
    for (const { mesh } of print.meshes) mesh.visibility = strength;
    boots.prints.push(print);
    if (boots.prints.length > MOST_PRINTS) this.clear(boots, boots.prints[0]);
    const dry = () => {
      if (print.gone) return;
      const wet = 1 - (clock.time - print.made - WET_FOR) / DRIES_IN;
      if (wet <= 0) return this.clear(boots, print);
      for (const { mesh, strength } of print.meshes) mesh.visibility = strength * wet;
      clock.after(DRIES_IN / DRYING_STEPS, dry);
    };
    clock.after(WET_FOR, dry);
  }

  private clear(boots: Boots, print: Print) {
    print.gone = true;
    for (const { mesh } of print.meshes) mesh.dispose();
    boots.prints.splice(boots.prints.indexOf(print), 1);
  }

  /** Bare feet, wet, set down inside these prints, a little smaller than the boots: something walked in them. They dry with them. */
  tread(prints: readonly Print[]) {
    const { house } = this.world;
    for (const print of prints) {
      if (print.gone) continue;
      const kit = house.kits.get(print.room);
      if (!kit) continue;
      print.trodden = true;
      const { at } = print;
      kit.place([at.x, at.y + 0.002, at.z], print.heading, () => kit.flat("mark", MARK.foot, [0, 0, 0], (print.side < 0 ? -0.17 : 0.17) * SHRUNK, 0.34 * SHRUNK));
      const meshes = kit.build([print.room]);
      const wet = print.meshes[0] ? print.meshes[0].mesh.visibility / print.meshes[0].strength : 1;
      for (const mesh of meshes) {
        mesh.visibility = BARE * wet;
        print.meshes.push({ mesh, strength: BARE });
      }
    }
  }
}
