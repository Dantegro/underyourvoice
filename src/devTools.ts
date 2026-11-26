import { Vector3 } from "./babylon";
import { FROM_GROUND, type Figure } from "./figure";
import type { Ghost } from "./ghost";
import { read, write } from "./storage";
import type { World } from "./world";

/*
 * For testing, and only ever on the dev server: main.ts makes this only under `import.meta.env.DEV`, so a build leaves all of it
 * out. It adds its own settings to the menu's testing section.
 */

export class DevTools {
  /** The figure is out wherever the ghost is, whenever nothing else of it is. */
  private alwaysSeen = false;
  /** The figure is out only because it's always seen. */
  private standIn = false;

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
  ) {
    this.addSettings();
  }

  update() {
    this.updateStandIn();
  }

  /** Its settings, in the menu's testing section, remembered between visits. */
  private addSettings() {
    const section = document.getElementById("dev");
    if (!section) return;
    const { world, figure } = this;
    const check = (id: string, name: string, hint: string, apply: (on: boolean) => void) => {
      const label = document.createElement("label");
      label.className = "check";
      const span = document.createElement("span");
      span.textContent = `${name} `;
      if (hint) {
        const small = document.createElement("small");
        small.textContent = hint;
        span.append(small);
      }
      const box = document.createElement("input");
      box.type = "checkbox";
      box.id = id;
      box.checked = read(id) === "true";
      label.append(span, " ", box);
      section.append(label);
      apply(box.checked);
      box.addEventListener("change", () => {
        apply(box.checked);
        write(id, String(box.checked));
      });
    };
    check("no-attacks", "No attacks", "It never finds you or catches you hiding", (on) => (world.noAttacks = on));
    check("no-stings", "No jump scare sound", "", (on) => (world.audio.stings = !on));
    check("goofy", "Goofy ghost", "", (on) => (figure.isGoofy = on));
    check("always-seen", "Always see the ghost", "Its figure stands wherever it is", (on) => (this.alwaysSeen = on));
  }

  /** Wherever the ghost is, walking as it walks, unless it's showing itself some other way. As it would look, so its outline can be judged. */
  private updateStandIn() {
    const { world, ghost, figure } = this;
    const isTaken = ghost.hasFigure || world.reading.isOn || world.reading.isDone;
    if (!this.alwaysSeen || ghost.isAtRest || isTaken) {
      if (this.standIn && !isTaken) figure.hide();
      this.standIn = false;
      return;
    }
    const at = figure.root.position;
    if (!this.standIn) {
      figure.show({ tail: FROM_GROUND });
      figure.pose();
      at.copyFrom(ghost.position);
      this.standIn = true;
    }
    const went = new Vector3(ghost.position.x - at.x, 0, ghost.position.z - at.z);
    if (went.lengthSquared() > 1e-8) {
      // Turns the way it's going, unless that was a jump.
      if (went.lengthSquared() < 1) figure.face(went);
      at.set(ghost.position.x, ghost.position.y, ghost.position.z);
    }
    figure.lit = 1;
  }
}
