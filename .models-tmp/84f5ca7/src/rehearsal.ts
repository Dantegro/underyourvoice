import type { AbstractMesh, Scene } from "./babylon";
import { Kit, type Finish } from "./kit";
import { blankScrawl } from "./scrawl";
import type { World } from "./world";

/** Under the ground, where it's drawn and not seen. */
const DOWN = -4;

/**
 * Everything that may come up in play and isn't there yet, drawn once while it's loading. The first time anything is drawn
 * its shaders are worked out, and that held the game up just as the ghost did something.
 */
export class Rehearsal {
  /** One of everything that's made in play, for as many lamps as may reach it. Kept, as shaders go with the last of what they're for. */
  private readonly standIns: AbstractMesh[] = [];
  /** What's there, and not shown yet. */
  private readonly hidden: AbstractMesh[];

  constructor(private scene: Scene, world: World, extras: AbstractMesh[]) {
    const { house, rooms } = world;
    const [one, two] = [rooms.slice(0, 1), rooms.slice(0, 2)];
    // A shader is the same for any lamps, if there are as many. What's out of shape, as a coat the ghost is in, has its own.
    for (const { lamps, stretch } of [{ lamps: [], stretch: 1 }, { lamps: one, stretch: 1 }, { lamps: two, stretch: 1 }, { lamps: one, stretch: 1.1 }]) {
      const kit = new Kit(scene, house.finishes);
      for (const finish of Object.keys(house.finishes) as Finish[]) kit.box(finish, [0, DOWN, 0], [0.02, DOWN + 0.02, 0.02], "#808080");
      for (const mesh of kit.build(lamps)) {
        mesh.scaling.y = stretch;
        this.standIns.push(mesh);
      }
    }
    const scrawl = blankScrawl(rooms[0]);
    scrawl.position.set(rooms[0].minX + 0.5, DOWN, rooms[0].minZ + 0.5);
    this.standIns.push(scrawl);
    for (const mesh of this.standIns) mesh.alwaysSelectAsActiveMesh = true;
    this.hidden = [...new Set([...scene.meshes.filter((m) => m.material && !(m.isEnabled() && m.isVisible && m.visibility > 0)), ...extras])];
  }

  /** Asks for all the shaders, and says whether they've come. */
  get isReady() {
    return [...this.standIns, ...this.hidden].map((m) => m.isReady(true)).every(Boolean);
  }

  /** Draws it all, once, for nobody to see. Whatever's hidden is hidden again after. */
  draw() {
    const undo: (() => void)[] = [];
    for (const mesh of this.hidden) {
      const { alwaysSelectAsActiveMesh, isVisible, visibility } = mesh;
      const nodes: { setEnabled(isOn: boolean): void }[] = [];
      for (let node: AbstractMesh["parent"] = mesh; node; node = node.parent) if (!node.isEnabled(false)) nodes.push(node);
      for (const node of nodes) node.setEnabled(true);
      Object.assign(mesh, { alwaysSelectAsActiveMesh: true, isVisible: true, visibility: visibility || 1 });
      undo.push(() => {
        Object.assign(mesh, { alwaysSelectAsActiveMesh, isVisible, visibility });
        for (const node of nodes) node.setEnabled(false);
      });
    }
    this.scene.render();
    for (const back of undo.reverse()) back();
    for (const mesh of this.standIns) mesh.setEnabled(false);
  }
}
