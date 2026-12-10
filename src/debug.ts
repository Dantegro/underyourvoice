import { Color3, MeshBuilder, StandardMaterial, type Mesh } from "./babylon";
import { caseNumber } from "./caseNumber";
import { controls } from "./controls";
import type { Ghost } from "./ghost";
import type { World } from "./world";
import { the } from "./vary";

/**
 * Tuning overlay, toggled with G: the ghost's state, and markers visible through walls for it (green) and the child (yellow), if they're in the house.
 * H shows everything this case was made of, and keeps the ghost's marker on.
 */
export class DebugOverlay {
  private ghostMarker;
  private childMarker;
  /** The host's alone (`?dev`): a guest hasn't them, so the mirror leaves them out. */
  readonly markers: Mesh[];

  constructor(
    private world: World,
    private ghost: Ghost,
    private element: HTMLElement,
    private details: HTMLElement,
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
    this.markers = [this.ghostMarker, this.childMarker];
    window.addEventListener("keydown", (e) => {
      // A key they've put a control on is theirs.
      if (controls.isTaken(e.code)) return;
      if (e.code === "KeyG" && !e.repeat) this.toggle();
      if (e.code === "KeyH" && !e.repeat) this.toggleDetails();
    });
  }

  update() {
    if (!this.details.hidden) this.showDetails();
    if (this.element.hidden) return;
    const g = this.ghost;
    const { child } = this.world;
    this.ghostMarker.setEnabled(!g.isAtRest);
    this.ghostMarker.position.set(g.position.x, 1.2, g.position.z);
    this.childMarker.setEnabled(child !== null && !child.isOut);
    if (child) this.childMarker.position.set(child.position.x, 0.7, child.position.z);
    const state = g.hand ? "HAS THEIR COAT" : g.manifested ? "VISIBLE" : g.search ? "SEARCHING" : g.quiet ? "quiet" : g.isMoving ? "walking" : "lurking";
    this.element.textContent = [
      `${g.haunting.name}, favorite: ${g.favorite.name}, goes by ${g.sense}`,
      g.isAtRest ? "ghost: none" : `ghost: ${g.room.name}, ${g.playerDistance.toFixed(1)}m, ${state}`,
      child ? `child: ${child.isOut ? "out" : `${child.room.name}, ${child.state === "hidden" || child.state === "asking" ? `${child.where}, ` : ""}${child.state}, ${Math.hypot(child.position.x - this.world.player.position.x, child.position.z - this.world.player.position.z).toFixed(1)}m`}` : "child: none",
      ...(child ? [`its fear  ${bar(child.fear)}`] : []),
      `you:   ${this.world.player.room.name}`,
      `agitation ${bar(g.agitation)}`,
      `longing   ${g.longing.toFixed(2)} for ${g.want.what}`,
      `hold ${this.world.hold.stage}    ${bar(this.world.hold.level)}`,
      `has   ${this.world.taken.summary}`,
      `claim     ${bar(this.world.claim.level)}${this.world.claim.state ? ` ${this.world.claim.state}` : ""}`,
      `pressure  ${bar(g.pressure)}`,
      `rhythm    ${g.rhythm.name}`,
      `thread    ${g.threads.kind ?? "-"}`,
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
    this.childMarker.setEnabled(false);
    if (this.details.hidden) this.ghostMarker.setEnabled(false);
  }

  private toggleDetails() {
    this.details.hidden = !this.details.hidden;
    if (this.details.hidden && this.element.hidden) this.ghostMarker.setEnabled(false);
  }

  /** The case as it was made up, and where the ghost is now. */
  private showDetails() {
    const g = this.ghost;
    const { world } = this;
    const { past, child } = world;
    // Even at rest: it still has a place, far off.
    this.ghostMarker.setEnabled(true);
    this.ghostMarker.position.set(g.position.x, 1.2, g.position.z);
    const h = g.haunting;
    const likes = Object.entries(h.likes).map(([name, n]) => `${name} x${n}`).join(", ") || "nothing in particular";
    const event = (e: { household: string; happening: string; place: { name: string }; year: number }) => `${e.year}  ${e.household}, ${e.happening}, in ${the(e.place.name)}`;
    const papers = world.finds.all.map((f) => `  ${world.finds.found.includes(f) ? "x" : " "} ${f.paper.name.padEnd(16)} ${f.room.name.padEnd(12)} ${f.paper.gist}`);
    this.details.textContent = [
      `CASE ${caseNumber}    ${world.weather.kind}    ${world.rooms.length} rooms`,
      "",
      `ghost      ${h.name}, favorite room: ${g.favorite.name}, goes by ${g.sense}`,
      `           speed ${h.speed.toFixed(2)}  activity ${h.activity.toFixed(2)}  approach ${h.approach.toFixed(2)}  aggression ${h.aggression.toFixed(2)}`,
      `           likes ${likes}`,
      `           wants ${g.want.what}`,
      `now        ${g.isAtRest ? "at rest, " : ""}${g.room.name}, ${g.playerDistance.toFixed(1)}m from you`,
      "",
      "past",
      `  theirs   ${event(past)}`,
      `  other    ${event(past.other)}`,
      `  nothing  ${past.third.year}  ${past.third.household}`,
      `  calendar stopped at ${past.stopped}`,
      `  truth    ${past.truth}`,
      `  done by  ${past.by}${past.by === past.household ? "" : " (the other household's)"}`,
      `  it was   ${this.world.person.who}: ${this.world.person.gait}, ${this.world.person.smell}, ${this.world.person.habits.join(" and ")}, ${this.world.person.down}, ${this.world.person.carries}, at :${String(this.world.person.hour).padStart(2, "0")}${this.world.person.shuns ? `, never ${this.world.person.shuns.name}` : ""}`,
      `  on file  ${past.lived}`,
      `           ${past.happened}`,
      ...past.cuttings.map((c) => `  cutting  ${c.year}  ${c.headline}`),
      "",
      child ? `child      ${child.isOut ? "out" : `${child.room.name}, ${child.state}${child.state === "hidden" || child.state === "asking" ? `, ${child.where}` : ""}`}` : "child      none",
      "",
      `papers (${world.finds.found.length}/${world.finds.all.length} read)`,
      ...papers,
    ].join("\n");
  }
}

function bar(value: number) {
  // Clamped both ways: repeat() throws on a negative count, and the overlay would take the frame with it.
  const filled = Math.round(Math.max(0, Math.min(1, value)) * 10);
  return `${"#".repeat(filled)}${"-".repeat(10 - filled)} ${value.toFixed(2)}`;
}
