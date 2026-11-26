import type { Ghost } from "./ghost";
import type { World } from "./world";

/** Counts down at the top of the screen to the ghost showing itself, for players who asked to be warned. */
export class ScareWarning {
  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {}

  update() {
    const { scareIn } = this.ghost;
    const show = this.world.warnsOfScares && scareIn !== null;
    this.element.classList.toggle("show", show);
    const text = show && (scareIn > 0 ? `Jump scare in ${Math.ceil(scareIn)}` : "Jump scare any moment");
    if (text && this.element.textContent !== text) this.element.textContent = text;
  }
}
