import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh } from "./babylon";
import { isMotel } from "./site";
import { BELLS_MIDDLE } from "./motelSpots";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { Kit } from "./kit";
import { shuffled } from "./vary";
import type { World } from "./world";

/** Where the board hangs, on the passage's wall: how high, and where its middle is. */
const HEIGHT = 2.2;
const MIDDLE = isMotel ? BELLS_MIDDLE : 8.12;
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

/**
 * For calling servants: one bell for each room, on a board in the passage, and one more that isn't for any of them. Whatever
 * rings one is in that room, so someone quick enough to see which is still swinging knows where it was.
 */
export class Bells {
  readonly meshes: Mesh[] = [];
  private readonly bells: Bell[];

  constructor(private world: World) {
    const { scene, house, rooms } = world;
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

    this.bells = named.map((room, i) => {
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
    return this.bells.find((b) => b.room === room)!;
  }

  at(room: Room | null) {
    return this.bellOf(room).node.position.add(new Vector3(0.05, -0.1, 0));
  }

  isSwinging(room: Room | null) {
    return this.bellOf(room).swing > 0.12;
  }

  ring(room: Room | null) {
    const bell = this.bellOf(room);
    bell.swing = 1;
    bell.time = 0;
    this.world.audio.servantBell(this.at(room));
  }

  update(dt: number) {
    for (const bell of this.bells) {
      if (bell.swing === 0) continue;
      bell.time += dt;
      bell.swing *= Math.exp(-dt / SETTLES);
      if (bell.swing < STILL) bell.swing = 0;
      bell.node.rotation.x = SWINGS * bell.swing * Math.sin(bell.time * SWING_SPEED);
    }
  }
}
