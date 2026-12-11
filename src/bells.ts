import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh } from "./babylon";
import { isMotel, isStation } from "./site";
import { KEYS as MOTEL_KEYS } from "./motelSpots";
import { KEYS as STATION_KEYS } from "./stationSpots";

/** The motel's and the garage's board is keys on hooks, where the house's is bells. */
const ON_HOOKS = isMotel || isStation;
const KEYS = isStation ? STATION_KEYS : MOTEL_KEYS;
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { Kit } from "./kit";
import { shuffled, vary } from "./vary";
import type { Interactable, World } from "./world";

/** Where the board hangs, on the passage's wall: how high, and where its middle is. */
const HEIGHT = 2.2;
const MIDDLE = 8.12;
const APART = 0.125;
/** How far one swings, how fast, and how many seconds it goes on. */
const SWINGS = 0.55;
const SWING_SPEED = 17;
const SETTLES = 3.2;
/** Swinging less than this can't be seen, and each move draws its shadows again. */
const STILL = 0.02;

/** One of the bells, and the room it's for. */
interface Bell {
  room: Room | null;
  node: TransformNode;
  swing: number;
  time: number;
}

/** The motel's: a key on each hook, and its fob. Units' are red, the rest green, and the one with no number black. */
const FOB = { unit: "#6a2a24", other: "#2c4a3a", none: "#24221f" };
/** How much it stirs it that the key with no number is off its hook (`Hold.add`'s amount). */
const KEY_STIRS = 1;

/**
 * For calling servants: one bell for each room, on a board in the passage, and one more that isn't for any of them. Whatever
 * rings one is in that room, so someone quick enough to see which is still swinging knows where it was.
 */
export class Bells {
  readonly meshes: Mesh[] = [];
  private readonly bells: Bell[];
  /** The room the board's in, which has none of its own. */
  readonly room: Room;
  /** The motel's key with no number is off its hook and in their pocket (`endRoom.ts`). */
  private taken = false;

  constructor(private world: World) {
    this.room = ON_HOOKS ? world.house.rooms.hallway : world.house.rooms.passage;
    this.bells = ON_HOOKS ? this.hangKeys() : this.hangBells();
  }

  /**
   * At the motel the board is the keys behind the desk, one for each room and one with no number, in order. Whatever rings
   * one sets the key for where it is swinging on its hook.
   */
  private hangKeys(): Bell[] {
    const { scene, house, rooms } = this.world;
    const reception = this.room;
    const units = rooms.filter((r) => r.name.startsWith("room ")).sort((a, b) => a.name.localeCompare(b.name));
    // The room at the end has no name on the board: the key with no number is its.
    const named = [...units, ...rooms.filter((r) => r !== reception && r !== house.rooms["end room"] && !units.includes(r)), null];
    const [mx, my, wall] = KEYS;
    const x = (i: number) => mx + (i - (named.length - 1) / 2) * APART;
    const length = named.length * APART;
    const board = house.kits.get(reception)!;
    // Local x runs the other way along the wall, facing into reception.
    board.place([mx, my, wall], Math.PI, () => {
      board.box("wood", [-length / 2 - 0.04, -0.22, 0], [length / 2 + 0.04, 0.16, 0.02], "#3a2a1c");
      board.box("wood", [-length / 2 - 0.06, 0.16, 0], [length / 2 + 0.06, 0.19, 0.035], "#2a1d14");
      named.forEach((_, i) => board.rod("shiny", [mx - x(i), 0, 0.02], [mx - x(i), 0.012, 0.055], 0.004, "#8a7a4a", 0.004, 6));
    });
    const plate = MeshBuilder.CreatePlane("key-names", { width: length, height: 0.07 }, scene);
    const mat = new StandardMaterial("key-names", scene);
    mat.diffuseTexture = drawTexture(scene, "key-names", 2048, 100, (c, w, h) => {
      c.fillStyle = "#b0a68c";
      c.fillRect(0, 0, w, h);
      const each = w / named.length;
      c.textAlign = "center";
      named.forEach((room, i) => {
        c.fillStyle = "#1e1a14";
        const unit = room?.name.startsWith("room ");
        c.font = unit ? "bold 64px Georgia, serif" : "bold 26px Georgia, serif";
        if (room) c.fillText(unit ? room.name.slice(5) : room.name.toUpperCase(), (i + 0.5) * each, unit ? h / 2 + 22 : h / 2 + 9, each - 12);
        // Its number scraped off, and only that one.
        else for (let n = 0; n < 18; n++) c.fillRect(i * each + 20 + Math.random() * (each - 60), 22 + Math.random() * (h - 44), 14 + Math.random() * 30, 2);
      });
      for (let i = 0; i < 200; i++) {
        c.fillStyle = `rgba(50,36,16,${Math.random() * 0.12})`;
        c.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 60, 1 + Math.random() * 5);
      }
    });
    mat.specularColor = Color3.Black();
    plate.material = mat;
    plate.receiveShadows = true;
    plate.isPickable = false;
    reception.light.includedOnlyMeshes.push(plate);
    // Planes face -z, which is into reception here.
    plate.position.set(mx, my + 0.09, wall - 0.0205);

    return named.map((room, i) => {
      const node = new TransformNode("bell", scene);
      node.position.set(x(i), my + 0.006, wall - 0.05);
      const kit = new Kit(scene, house.finishes);
      // The ring, the key on it, and the fob.
      let from: [number, number, number] = [0, 0, 0];
      for (let n = 1; n <= 8; n++) {
        const a = Math.PI / 2 + (n / 8) * Math.PI * 2;
        const to: [number, number, number] = [Math.cos(a) * 0.012, -0.012 + Math.sin(a) * 0.012, 0];
        kit.rod("shiny", from, to, 0.0018, "#7d7a72", 0.0018, 4);
        from = to;
      }
      kit.box("shiny", [-0.004, -0.07, -0.0012], [0.004, -0.026, 0.0012], "#8a7a4a");
      kit.box("shiny", [-0.009, -0.034, -0.0014], [0.009, -0.022, 0.0014], "#8a7a4a");
      const fob = room ? (room.name.startsWith("room ") ? FOB.unit : FOB.other) : FOB.none;
      kit.box("matte", [-0.016, -0.125, -0.004], [0.016, -0.03, 0.004], fob);
      kit.box("matte", [-0.009, -0.14, -0.004], [0.009, -0.125, 0.004], fob);
      for (const mesh of kit.build([reception])) {
        mesh.parent = node;
        this.meshes.push(mesh);
      }
      // Only the motel's opens anything: its room at the end of the corridor (`endRoom.ts`).
      if (!room && isMotel) this.offer(node);
      return { room, node, swing: 0, time: 0 };
    });
  }

  /** The key with no number can be taken off its hook. Aimed at by a box round it, since the key's too thin to. */
  private offer(node: TransformNode) {
    const { world } = this;
    // Out over the counter as far as its front, which keeps them a metre off the board.
    const mesh = MeshBuilder.CreateBox("key-taken", { width: 0.12, height: 0.24, depth: 0.7 }, world.scene);
    mesh.position.copyFrom(node.position).addInPlaceFromFloats(0, -0.07, -0.33);
    mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is.
    mesh.computeWorldMatrix(true);
    const key: Interactable = {
      mesh,
      shared: true,
      label: () => (this.taken ? "" : "Take the key with no number"),
      interact: () => {
        if (this.taken) return;
        this.takeKey();
        world.audio.hookKeys(mesh.position);
        world.makeNoise(mesh.position, 0.25);
        world.hold.add("noticed", KEY_STIRS);
        const text = vary("note key taken", ["Took the key with no number off the board. It's cold", "The scraped key is in my pocket. Every other room has its number", "I've taken the one key with no number on it"]);
        world.notebook.addOnceOver({ text, kind: "key", room: this.room.name, weight: Infinity, isPlain: true }, { after: 0.4 });
      },
    };
    world.player.knowOf(key);
    this.pick = mesh;
  }
  private pick: Mesh | null = null;

  /** In their pocket, off the board. */
  get hasKey() {
    // A guest's game is only sent that the hook's empty.
    return this.taken || this.pick?.isEnabled(false) === false;
  }

  /** Off its hook, by their hand or as a visit left in the middle had it (`kept.ts`). */
  takeKey() {
    this.taken = true;
    const bell = this.bellOf(null);
    bell.swing = 0;
    bell.node.setEnabled(false);
    this.pick?.setEnabled(false);
  }

  private hangBells(): Bell[] {
    const { scene, house, rooms } = this.world;
    const { passage } = house.rooms;
    const named = shuffled([...rooms.filter((r) => r !== passage), null]);
    const length = named.length * APART + 0.1;
    const board = house.kits.get(passage)!;
    board.place([passage.minX, HEIGHT, MIDDLE], Math.PI / 2, () => {
      board.box("wood", [-length / 2, -0.03, 0], [length / 2, 0.14, 0.025], "#2a1d14");
      board.box("wood", [-length / 2, -0.17, 0], [length / 2, -0.06, 0.018], "#2a1d14");
      // The wires, going up.
      named.forEach((_, i) => board.rod("shiny", [this.along(i, named.length), 0.1, 0.03], [this.along(i, named.length) + 0.02, 0.5, 0.012], 0.005, "#3c3a36", 0.005, 4));
    });
    const plate = MeshBuilder.CreatePlane("bell-names", { width: length - 0.04, height: 0.085 }, scene);
    const mat = new StandardMaterial("bell-names", scene);
    mat.diffuseTexture = drawTexture(scene, "bell-names", 2048, 120, (c, w, h) => {
      c.fillStyle = "#a39a82";
      c.fillRect(0, 0, w, h);
      const each = w / named.length;
      c.textAlign = "center";
      c.font = "bold 25px Georgia, serif";
      named.forEach((room, i) => {
        c.strokeStyle = "rgba(40,30,18,0.5)";
        c.strokeRect(i * each + 4, 6, each - 8, h - 12);
        c.fillStyle = "#241d15";
        const words = room?.name.toUpperCase().split(" ") ?? [];
        words.forEach((word, n) => c.fillText(word, (i + 0.5) * each, h / 2 + 9 + (n - (words.length - 1) / 2) * 32, each - 16));
        // Scratched out, and only that one.
        if (!room) for (let n = 0; n < 26; n++) c.fillRect(i * each + 14 + Math.random() * (each - 70), 24 + Math.random() * (h - 50), 20 + Math.random() * 40, 2);
      });
      for (let i = 0; i < 300; i++) {
        c.fillStyle = `rgba(50,36,16,${Math.random() * 0.12})`;
        c.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 60, 1 + Math.random() * 6);
      }
    });
    mat.specularColor = Color3.Black();
    plate.material = mat;
    plate.receiveShadows = true;
    plate.isPickable = false;
    passage.light.includedOnlyMeshes.push(plate);
    // Planes face -z, so this one's turned to face into the passage.
    plate.position.set(passage.minX + 0.0195, HEIGHT - 0.115, MIDDLE);
    plate.rotation.y = -Math.PI / 2;

    return named.map((room, i) => {
      const node = new TransformNode("bell", scene);
      node.position.set(passage.minX + 0.075, HEIGHT + 0.1, MIDDLE - this.along(i, named.length));
      const kit = new Kit(scene, house.finishes);
      // Hung on a curl of spring steel.
      let from: [number, number, number] = [-0.06, -0.05, 0];
      for (let n = 1; n <= 7; n++) {
        const a = Math.PI * (1 - n / 7);
        const to: [number, number, number] = [-0.03 + Math.cos(a) * 0.03, -0.05 + Math.sin(a) * 0.05, 0];
        kit.rod("shiny", from, to, 0.007, "#3a3733", 0.007, 4);
        from = to;
      }
      const brass = room ? "#6f5c33" : "#2e2a22";
      kit.cylinder("shiny", [0, -0.125, 0], 0.05, 0.075, brass, 0.034, 12);
      kit.cylinder("shiny", [0, -0.077, 0], 0.028, 0.034, brass, 0.012, 10);
      kit.ball("shiny", [0, -0.13, 0], 0.02, "#2a2622");
      for (const mesh of kit.build([passage])) {
        mesh.parent = node;
        this.meshes.push(mesh);
      }
      return { room, node, swing: 0, time: 0 };
    });
  }

  private along(i: number, count: number) {
    // From the left, seen from in front. Local x runs the other way along the wall than z.
    return ((count - 1) / 2 - i) * APART;
  }

  /** The one for a room, or the one that's for none of them. */
  private bellOf(room: Room | null) {
    return this.bells.find((b) => b.room === room) ?? this.bells.find((b) => !b.room)!;
  }

  /** Not the motel's key that's gone from its hook. */
  canRing(room: Room | null) {
    return !this.taken || this.bellOf(room).room !== null;
  }

  at(room: Room | null) {
    return this.bellOf(room).node.position.add(ON_HOOKS ? new Vector3(0, -0.08, -0.03) : new Vector3(0.05, -0.1, 0));
  }

  isSwinging(room: Room | null) {
    return this.bellOf(room).swing > 0.12;
  }

  ring(room: Room | null) {
    const bell = this.bellOf(room);
    bell.swing = 1;
    bell.time = 0;
    if (ON_HOOKS) this.world.audio.hookKeys(this.at(room));
    else this.world.audio.servantBell(this.at(room));
  }

  update(dt: number) {
    for (const bell of this.bells) {
      if (bell.swing === 0) continue;
      bell.time += dt;
      bell.swing *= Math.exp(-dt / SETTLES);
      if (bell.swing < STILL) bell.swing = 0;
      // Along the wall it hangs on: the bells' runs along z, the keys' along x.
      const angle = SWINGS * bell.swing * Math.sin(bell.time * SWING_SPEED);
      if (ON_HOOKS) bell.node.rotation.z = angle;
      else bell.node.rotation.x = angle;
    }
  }
}
