import { Color3, MeshBuilder, StandardMaterial } from "./babylon";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** Tuning overlay, toggled with G: the ghost's state plus a marker visible through walls. */
export class DebugOverlay {
  private marker;

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    const mat = new StandardMaterial("debug-marker", world.scene);
    mat.emissiveColor = Color3.Green();
    mat.disableLighting = true;
    this.marker = MeshBuilder.CreateSphere("debug-marker", { diameter: 0.3 }, world.scene);
    this.marker.material = mat;
    this.marker.renderingGroupId = 1;
    this.marker.isPickable = false;
    this.marker.setEnabled(false);
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyG" && !e.repeat) this.toggle();
    });
  }

  update() {
    if (this.element.hidden) return;
    const g = this.ghost;
    this.marker.position.set(g.position.x, 1.2, g.position.z);
    const state = g.manifested ? "VISIBLE" : g.search ? "SEARCHING" : g.quiet ? "quiet" : g.isMoving ? "walking" : "lurking";
    this.element.textContent = [
      `${g.temperament.name}, favorite: ${g.favorite.name}, goes by ${g.sense}`,
      `ghost: ${g.room.name}, ${g.playerDistance.toFixed(1)}m, ${state}`,
      `you:   ${this.world.player.room.name}`,
      `agitation ${bar(g.agitation)}`,
      `longing   ${g.longing.toFixed(2)} for ${g.want.what}`,
      `hold ${this.world.hold.stage}    ${bar(this.world.hold.level)}`,
      `claim     ${bar(this.world.claim.level)}${this.world.claim.state ? ` ${this.world.claim.state}` : ""}`,
      `pressure  ${bar(g.pressure)}`,
      `habits    ${this.world.habits.summary}`,
      `boldness  ${g.boldness.toFixed(2)}`,
      `heart     ${bar(this.world.heart.intensity)} ${this.world.heart.bpm.toFixed(0)}bpm`,
      `light     ${bar(this.world.heart.light)}`,
      `knows it  ${bar(this.world.testimony.heartKnown)}`,
      "",
      "last weighing:",
      ...g.lastScores.map((s) => `  ${s.name.padEnd(11)}${s.score.toFixed(2)}`),
      "",
      ...g.history,
    ].join("\n");
  }

  private toggle() {
    this.element.hidden = !this.element.hidden;
    this.marker.setEnabled(!this.element.hidden);
  }
}

function bar(value: number) {
  const filled = Math.round(Math.min(1, value) * 10);
  return `${"#".repeat(filled)}${"-".repeat(10 - filled)} ${value.toFixed(2)}`;
}
