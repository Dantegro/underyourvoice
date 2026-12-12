import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { Kit } from "./kit";
import { isMotel, isStation } from "./site";
import { FUSE_AT } from "./stationSpots";

/** On a wall facing south, as the motel's and the garage's are, rather than the house's, facing east. */
const ON_NORTH = isMotel || isStation;
import { The, vary } from "./vary";
import type { Television } from "./motelLife";
import type { Interactable, World } from "./world";

/** How many circuits the house is wired in, each a stretch of it, end to end. */
const CIRCUITS = 3;
/** Where the board's middle is: under the bell board in the passage, or left of the keys behind the motel's counter. */
const HOUSE_AT = 8.12;
const MOTEL_AT = 0.36;
const HEIGHT = 1.45;
/** Across between carriers, and how far one sticks out of the board. */
const APART = 0.1;
const OUT = 0.11;
/** A carrier lower than this has been pulled: it's on the floor under the board. */
const PULLED_BELOW = 0.5;

/** A stretch of the house on one fuse. */
export interface Circuit {
  rooms: Room[];
  carrier: Mesh;
  /** Where its carrier sits in the board, and where it lies once pulled. */
  home: Vector3;
  dropped: Vector3;
  /** The rooms that were lit when it went, which come back on together when it's in again. */
  wasLit: Room[];
  /** The motel's televisions on it that were on, which come back with the lamps. */
  wasOn: Television[];
}

/**
 * The fuse board (2026-12-10): old porcelain carriers in a tin box, one for each stretch of the house, labelled in whoever
 * wired it's hand. The ghost can pull the one for where they are (`fuse` in `ghostActions.ts`), from the board, where it is: a
 * whole side of the house goes dark at once and every switch on it is dead, until they go to the board in the dark and push it
 * back. Then every lamp that was on comes back together, and lights whatever's standing in those rooms. Whether it's out goes
 * by where its carrier is, which a guest's game is sent.
 */
export class Fuses {
  readonly room: Room;
  readonly circuits: Circuit[];
  /** In front of the board, where it's used from and what's heard. */
  readonly at: Vector3;
  /** How many it's pulled this visit. */
  pulls = 0;

  constructor(private world: World) {
    const { house, rooms, scene } = world;
    // Behind the motel's desk, over the garage's bench, in the house's passage.
    this.room = isMotel ? house.rooms.hallway : isStation ? house.rooms["back hall"] : house.rooms.passage;
    const room = this.room;
    // Along the house, the way the terminal tells its ends.
    const along = (r: Room) => (ON_NORTH ? (r.minX + r.maxX) / 2 : (r.minZ + r.maxZ) / 2);
    const sorted = [...rooms].sort((a, b) => along(a) - along(b));
    const groups = Array.from({ length: CIRCUITS }, (_, i) => sorted.slice(Math.round((i * sorted.length) / CIRCUITS), Math.round(((i + 1) * sorted.length) / CIRCUITS)));

    // Local x across the board, y up, z out of the wall.
    const kit = house.kits.get(room)!;
    const wall = ON_NORTH ? new Vector3(isStation ? FUSE_AT : MOTEL_AT, HEIGHT, room.maxZ) : new Vector3(room.minX, HEIGHT, HOUSE_AT);
    const toWorld = (x: number, y: number, z: number) => (ON_NORTH ? new Vector3(wall.x - x, wall.y + y, wall.z - z) : new Vector3(wall.x + z, wall.y + y, wall.z - x));
    // Clear of whatever's already up on that wall, a notice or a picture: along it or up or down a little, as it was wired.
    const isTaken = () => {
      const [a, b] = [toWorld(-0.19, -0.22, 0.003), toWorld(0.19, 0.23, 0.12)];
      return kit.shapes.some((sh) => [0, 1, 2].every((n) => sh.max[n] > Math.min(a.asArray()[n], b.asArray()[n]) && sh.min[n] < Math.max(a.asArray()[n], b.asArray()[n])));
    };
    const base = wall.clone();
    const shifts = ON_NORTH ? [0, 0.06, -0.06] : [0, -0.45, 0.45, -0.9, 0.9];
    found: for (const lift of [0, -0.25, 0.25])
      for (const shift of shifts) {
        wall.copyFrom(base);
        wall.y += lift;
        if (ON_NORTH) wall.x -= shift;
        else wall.z -= shift;
        if (!isTaken()) break found;
      }
    if (isTaken()) wall.copyFrom(base);
    kit.place([wall.x, wall.y, wall.z], ON_NORTH ? Math.PI : Math.PI / 2, () => {
      kit.box("matte", [-0.17, -0.2, 0], [0.17, 0.21, 0.07], "#4c4b45");
      kit.box("matte", [-0.15, -0.17, 0.07], [0.15, 0.05, 0.08], "#2b2a27");
      // The cable in, from the ceiling.
      kit.rod("matte", [0.12, 0.21, 0.035], [0.12, 1.2, 0.035], 0.012, "#3a3936", 0.012, 6);
    });
    this.at = toWorld(0, -0.2, 0.55);
    this.at.y = 0;

    const porcelain = new StandardMaterial("fuse-carrier", scene);
    porcelain.diffuseColor = Color3.FromHexString("#b9b2a2");
    porcelain.specularColor = new Color3(0.04, 0.04, 0.04);
    this.circuits = groups.map((rooms, i) => {
      const x = (i - (CIRCUITS - 1) / 2) * APART;
      const carrier = MeshBuilder.CreateBox("fuse-carrier", ON_NORTH ? { width: 0.05, height: 0.1, depth: OUT } : { width: OUT, height: 0.1, depth: 0.05 }, scene);
      carrier.material = porcelain;
      carrier.isPickable = false;
      carrier.receiveShadows = true;
      const home = toWorld(x, -0.07, 0.08 + OUT / 2 - 0.02);
      const dropped = toWorld(x * 1.6 + 0.05, -HEIGHT + 0.026, 0.28 + 0.06 * i);
      carrier.position.copyFrom(home);
      room.light.includedOnlyMeshes.push(carrier);
      return { rooms, carrier, home, dropped, wasLit: [], wasOn: [] };
    });

    const labels = MeshBuilder.CreatePlane("fuse-labels", { width: 0.3, height: 0.06 }, scene);
    const mat = new StandardMaterial("fuse-labels", scene);
    mat.diffuseTexture = drawTexture(scene, "fuse-labels", 1024, 200, (c, w, h) => {
      c.fillStyle = "#b8b09c";
      c.fillRect(0, 0, w, h);
      const each = w / CIRCUITS;
      c.textAlign = "center";
      c.fillStyle = "#1d2230";
      c.font = "italic 34px 'Segoe Script', 'Brush Script MT', cursive";
      groups.forEach((rooms, i) => {
        c.strokeStyle = "rgba(30,30,40,0.4)";
        c.strokeRect(i * each + 4, 4, each - 8, h - 8);
        // The motel's room with no number has none here either: written, and scratched out, as on the key board.
        const names = rooms.map((r) => (r === house.rooms["end room"] ? "#" : r.name.replace(/^room /, "")));
        const lines = [names.slice(0, 2).join(", "), names.slice(2, 4).join(", "), names.slice(4).join(", ")].filter(Boolean);
        lines.forEach((line, n) => {
          const y = 52 + n * 54;
          c.fillText(line.replace("#", "      "), (i + 0.5) * each, y, each - 20);
          if (!line.includes("#")) return;
          const at = (i + 0.5) * each - c.measureText(line.replace("#", "      ")).width / 2 + c.measureText(line.slice(0, line.indexOf("#"))).width;
          for (let k = 0; k < 9; k++) c.fillRect(at + Math.random() * 30, y - 26 + Math.random() * 26, 20 + Math.random() * 30, 3);
        });
      });
      for (let i = 0; i < 120; i++) {
        c.fillStyle = `rgba(50,36,16,${Math.random() * 0.12})`;
        c.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 40, 1 + Math.random() * 4);
      }
    });
    mat.specularColor = Color3.Black();
    labels.material = mat;
    labels.isPickable = false;
    labels.receiveShadows = true;
    labels.position.copyFrom(toWorld(0, 0.13, 0.0715));
    if (!ON_NORTH) labels.rotation.y = -Math.PI / 2;
    room.light.includedOnlyMeshes.push(labels);

    // Aimed at by a box in front of it, out past the wall's solid.
    const pick = MeshBuilder.CreateBox("fuse-board", ON_NORTH ? { width: 0.42, height: 0.5, depth: 0.5 } : { width: 0.5, height: 0.5, depth: 0.42 }, scene);
    pick.position.copyFrom(toWorld(0, 0, 0.25));
    pick.visibility = 0;
    // Never drawn, so nothing else works out where it is.
    pick.computeWorldMatrix(true);
    const board: Interactable = {
      mesh: pick,
      shared: true,
      label: () => (this.out.length > 0 ? "Put the fuse back" : ""),
      interact: () => this.mendByHand(),
    };
    world.player.knowOf(board);
  }

  /** Out, by where its carrier is: in a guest's game as much as the host's. */
  isOut(circuit: Circuit) {
    return circuit.carrier.position.y < PULLED_BELOW;
  }

  get out() {
    return this.circuits.filter((c) => this.isOut(c));
  }

  circuitOf(room: Room) {
    return this.circuits.find((c) => c.rooms.includes(room)) ?? null;
  }

  /** Whether a room's on a circuit that's out: its switch does nothing, and nothing else may light it. */
  isDark(room: Room) {
    const circuit = this.circuitOf(room);
    return circuit !== null && this.isOut(circuit);
  }

  /** The ghost has it out, and its rooms go dark together. */
  pull(circuit: Circuit) {
    this.pulls++;
    circuit.wasLit = circuit.rooms.filter((r) => r.lit);
    circuit.wasOn = (this.world.motel?.sets ?? []).filter((t) => t.isOn && circuit.rooms.includes(t.room));
    this.takeOut(circuit);
    this.world.audio.fuse(circuit.home);
    this.world.makeNoise(circuit.home, 0.5);
  }

  /** Out, on the floor under the board, and its rooms dead. */
  private takeOut(circuit: Circuit) {
    circuit.carrier.position.copyFrom(circuit.dropped);
    circuit.carrier.rotation.set(ON_NORTH ? Math.PI / 2 : 0, 0, ON_NORTH ? 0 : Math.PI / 2);
    for (const room of circuit.rooms) {
      if (room.lit) room.setLit(false);
      room.dead = true;
    }
    for (const set of this.world.motel?.sets ?? []) if (circuit.rooms.includes(set.room)) set.turn(false);
  }

  /** In again: its rooms can be lit, and those that were come on together. */
  private put(circuit: Circuit, relight: boolean) {
    circuit.carrier.position.copyFrom(circuit.home);
    circuit.carrier.rotation.set(0, 0, 0);
    for (const room of circuit.rooms) room.dead = false;
    if (relight) {
      for (const room of circuit.wasLit) room.setLit(true);
      for (const set of circuit.wasOn) set.turn(true);
    }
    circuit.wasLit = [];
    circuit.wasOn = [];
  }

  private mendByHand() {
    const { out } = this;
    if (out.length === 0) return;
    const { audio, notebook } = this.world;
    audio.fuse(out[0].home);
    this.world.makeNoise(out[0].home, 0.3);
    const lit = out.flatMap((c) => c.wasLit);
    for (const circuit of out) this.put(circuit, true);
    const text =
      lit.length > 0
        ? vary("note fuse back", [`Found the fuse on the floor and pushed it back. ${The(lit[0].name)} came on, and the rest with it, all at once`, "Put the fuse back in. Every light on that side came on together"])
        : vary("note fuse back dark", ["Put the fuse back in. Nothing came on. Nothing had been on", "Pushed the fuse back. The switches work again, for what that's worth"]);
    notebook.addOnceOver({ text, kind: "fuse", room: this.room.name, weight: 1, isPlain: true }, { after: 0.6 });
  }

  /** All of it back, as at the end of the night, with the lamps left to whoever lights them. */
  mend() {
    for (const circuit of this.out) this.put(circuit, false);
  }

  keep() {
    return this.circuits.map((c) => ({ out: this.isOut(c), lit: c.wasLit.map((r) => r.name) }));
  }

  /**
   * `pulls` is how many it had pulled in that visit, put back or not: counted from those still out, a fuse put back was a pull
   * it had over again. Visits kept before it was kept count those still out.
   */
  restore(kept: ReturnType<Fuses["keep"]>, pulls?: number) {
    kept.forEach(({ out, lit }, i) => {
      const circuit = this.circuits[i];
      if (!circuit || !out) return;
      this.takeOut(circuit);
      circuit.wasLit = lit.map((name) => this.world.roomNamed(name)).filter((r): r is Room => !!r);
    });
    const out = kept.filter((k) => k.out).length;
    this.pulls = Number.isInteger(pulls) ? Math.max(out, pulls!) : out;
  }
}
