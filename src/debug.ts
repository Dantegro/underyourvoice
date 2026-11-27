import { Color3, MeshBuilder, StandardMaterial } from "./babylon";
import type { Ghost } from "./ghost";
import type { World } from "./world";

/** Tuning overlay, toggled with G: the ghost's state, and markers visible through walls for it (green) and the child (yellow), if they're in the house. */
export class DebugOverlay {
  private ghostMarker;
  private childMarker;

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
  ) {
    const marker = (color: Color3) => {
      const mat = new StandardMaterial("debug-marker", world.scene);
      mat.emissiveColor = color;
      mat.disableLighting = true;
      const mesh = MeshBuilder.CreateSphere("debug-marker", { diameter: 0.3 }, world.scene);
      mesh.material = mat;
      mesh.renderingGroupId = 1;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      return mesh;
    };
    this.ghostMarker = marker(Color3.Green());
    this.childMarker = marker(Color3.Yellow());
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyG" && !e.repeat) this.toggle();
    });
  }

  update() {
    if (this.element.hidden) return;
    const g = this.ghost;
    const { child } = this.world;
    this.ghostMarker.setEnabled(!g.isAtRest);
    this.ghostMarker.position.set(g.position.x, 1.2, g.position.z);
    this.childMarker.setEnabled(child !== null && !child.isOut);
    if (child) this.childMarker.position.set(child.position.x, 0.7, child.position.z);
    const state = g.hand ? "HAS THEIR COAT" : g.manifested ? "VISIBLE" : g.search ? "SEARCHING" : g.quiet ? "quiet" : g.isMoving ? "walking" : "lurking";
    this.element.textContent = [
      `${g.temperament.name}, favorite: ${g.favorite.name}, goes by ${g.sense}`,
      g.isAtRest ? "ghost: none" : `ghost: ${g.room.name}, ${g.playerDistance.toFixed(1)}m, ${state}`,
      child ? `child: ${child.isOut ? "out" : `${child.room.name}, ${child.state === "hidden" || child.state === "asking" ? `${child.where}, ` : ""}${child.state}, ${Math.hypot(child.position.x - this.world.player.position.x, child.position.z - this.world.player.position.z).toFixed(1)}m`}` : "child: none",
      ...(child ? [`its fear  ${bar(child.fear)}`] : []),
      `you:   ${this.world.player.room.name}`,
      `agitation ${bar(g.agitation)}`,
      `longing   ${g.longing.toFixed(2)} for ${g.want.what}`,
      `hold ${this.world.hold.stage}    ${bar(this.world.hold.level)}`,
      `claim     ${bar(this.world.claim.level)}${this.world.claim.state ? ` ${this.world.claim.state}` : ""}`,
      `pressure  ${bar(g.pressure)}`,
      `rhythm    ${g.rhythm.name}`,
      `aim       ${g.purpose.name ?? "none"} ${bar(g.purpose.insistence)}${g.bait ? ` bait ${g.bait.way}${g.bait.left ? " (left)" : ""}` : ""}`,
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
    if (!this.element.hidden) return;
    for (const marker of [this.ghostMarker, this.childMarker]) marker.setEnabled(false);
  }
}

function bar(value: number) {
  const filled = Math.round(Math.min(1, value) * 10);
  return `${"#".repeat(filled)}${"-".repeat(10 - filled)} ${value.toFixed(2)}`;
}
