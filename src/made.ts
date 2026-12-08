import { Quaternion, Vector3, type Mesh } from "./babylon";
import { lightChanges, lightIn } from "./house";
import { Kit, type Batch, type Finish } from "./kit";
import { scrawled, writing } from "./scrawl";
import { together } from "./together";
import type { World } from "./world";

/** What it's made of, sent once: a kit's shapes in one finish, or writing on a wall. */
export type Making = { kit: Finish; batch: Batch; rooms: number[] } | { scrawl: number; lines: string[]; width: number; seed?: number };

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/**
 * Playing together: what the house gets in play (marks and prints, wet feet drying, a picture's change, writing on a wall, the
 * pieces of what broke) is built the same in a guest's game, and followed there from where it is in the host's, how much of it
 * shows, which room's lamp lights it, and until it's gone. Sent once they're made: what's built while the house is still being
 * built is built in every game from the case number.
 */
export class Made {
  private nextId = 1;
  /** The host's game: what's been made, what it was made of, and how it was last sent. */
  private readonly made = new Map<number, Thing>();
  /** A guest's game: the same, by the host's numbers. */
  private readonly here = new Map<number, Mesh>();

  constructor(private world: World) {}

  /** From now on, in the host's game, what's built is kept to be sent. */
  watch() {
    const { rooms } = this.world;
    Kit.onBuilt = (built) => {
      // Alone, there's nobody to send it to, and nothing need be kept.
      if (!together.isTogether) return;
      for (const { mesh, finish, batch, rooms: lit } of built) {
        // A room's own wall finish is that room's: nothing built in play is.
        if (finish === "wall" || finish === "siding") continue;
        this.made.set(this.nextId++, { mesh, making: { kit: finish, batch, rooms: lit.map((r) => rooms.indexOf(r)) } });
      }
    };
    scrawled.told = (mesh, room, lines, width, seed) => together.isTogether && this.made.set(this.nextId++, { mesh, making: { scrawl: rooms.indexOf(room), lines, width, seed } });
  }

  /** What's new since the last sending, and what's changed of what was: all of it again for a house that's only just been built. */
  out(all: boolean) {
    const making: [number, Making][] = [];
    const states: Record<number, number[]> = {};
    for (const [id, thing] of this.made) {
      if (all || !thing.sent) making.push([id, small(thing.making)]);
      if (thing.mesh.isDisposed()) {
        states[id] = [-1];
        this.made.delete(id);
        continue;
      }
      const state = this.stateOf(thing);
      const { sent } = thing;
      if (all || !sent || state.length !== sent.length || state.some((x, i) => x !== sent[i])) states[id] = state;
      thing.sent = state;
    }
    return making.length || Object.keys(states).length ? { mk: making, ms: states } : null;
  }

  /** In a guest's game: what the host's made, made here, and put where it is there. */
  in(making: [number, Making][] | undefined, states: Record<string, number[]> | undefined) {
    const { world } = this;
    for (const [id, what] of making ?? []) {
      if (this.here.has(id)) continue;
      const mesh =
        "kit" in what
          ? Kit.rebuild(world.scene, world.house.finishes, what.kit, what.batch, what.rooms.map((i) => world.rooms[i]).filter(Boolean))
          : writing(world.rooms[what.scrawl], what.lines, what.width, what.seed ?? 0);
      mesh.rotationQuaternion ??= new Quaternion();
      // Starts on its shader, as the host's does, or it only appears a moment after it's first in view.
      mesh.computeWorldMatrix(true);
      mesh.isReady(true);
      this.here.set(id, mesh);
    }
    for (const [key, s] of Object.entries(states ?? {})) {
      const mesh = this.here.get(Number(key));
      if (!mesh) continue;
      if (s[0] === -1) {
        // Writing has its own material and texture; a kit's finishes are shared, and stay.
        mesh.dispose(false, mesh.name === "scrawl");
        this.here.delete(Number(key));
        continue;
      }
      const [enabled, visibility, px, py, pz, qx, qy, qz, qw, sx, sy, sz] = s;
      if (mesh.isEnabled(false) !== (enabled === 1)) mesh.setEnabled(enabled === 1);
      if (mesh.visibility !== visibility) mesh.visibility = visibility;
      // Only what changed: setting any of these counts as moving it, and redraws the shadows it's in.
      const { position: p, rotationQuaternion: q, scaling: k } = mesh;
      if (p.x !== px || p.y !== py || p.z !== pz) p.set(px, py, pz);
      if (q!.x !== qx || q!.y !== qy || q!.z !== qz || q!.w !== qw) q!.set(qx, qy, qz, qw);
      if (k.x !== sx || k.y !== sy || k.z !== sz) k.set(sx, sy, sz);
      lightIn(s.slice(12).map((i) => world.rooms[i]).filter(Boolean), world.rooms, mesh);
    }
  }

  /**
   * Whether it shows, then where it is in the world, whatever it hangs from in the host's game, and which rooms' lamps light it.
   * Where it is and its lamps are worked out again only when it's moved or something has changed rooms: most of it never does.
   */
  private stateOf(thing: Thing) {
    const { mesh } = thing;
    const matrix = mesh.computeWorldMatrix();
    const lights = lightChanges();
    if (!thing.place || thing.place.flag !== matrix.updateFlag || thing.place.lights !== lights) {
      const [scale, turn, at] = [new Vector3(), new Quaternion(), new Vector3()];
      matrix.decompose(scale, turn, at);
      const rooms = this.world.rooms.flatMap((r, i) => (r.light.includedOnlyMeshes.includes(mesh) ? [i] : []));
      const values = [at.x, at.y, at.z, turn.x, turn.y, turn.z, turn.w, scale.x, scale.y, scale.z].map((n) => round(n, 4)).concat(rooms);
      thing.place = { flag: matrix.updateFlag, lights, values };
    }
    return [mesh.isEnabled() ? 1 : 0, round(mesh.visibility, 4), ...thing.place.values];
  }
}

type Thing = { mesh: Mesh; making: Making; sent?: number[]; place?: { flag: number; lights: number; values: number[] } };

/** Shapes made small enough to send: millimetres are plenty for a mark on a wall. */
function small(making: Making): Making {
  if (!("kit" in making)) return making;
  const { positions, normals, uvs, colors, indices } = making.batch;
  return { ...making, batch: { positions: positions.map((n) => round(n, 4)), normals: normals.map((n) => round(n, 3)), uvs: uvs.map((n) => round(n, 4)), colors: colors.map((n) => round(n, 3)), indices } };
}
