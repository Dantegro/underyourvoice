import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "@babylonjs/core";
import type { Room } from "./house";
import { drawTexture } from "./textures";
import type { World } from "./world";

const WIDTH = 1;
const HEIGHT = 2.3;
/** Clear of boards and wallpaper, but behind the furniture. */
const OFF_WALL = 0.035;
const DARKNESS = 0.62;
const FADE = 0.35;
const NEAR = 1.5;
const FAR = 6.5;

interface Run {
  room: Room;
  from: Vector3;
  to: Vector3;
  /** Into the room. */
  inward: Vector3;
}

/** A shadow on a lit wall with nothing there to cast it. Drawn, since lamps cast none. */
export class Shade {
  private mesh: Mesh;
  private run: Run | null = null;
  private age = 0;
  private lasts = 0;
  seenFor = 0;

  constructor(private world: World) {
    const { scene } = world;
    const texture = drawTexture(
      scene,
      "shade",
      128,
      256,
      (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.filter = "blur(7px)";
        c.fillStyle = "#000";
        const blob = (x: number, y: number, rx: number, ry: number, turn = 0) => {
          c.beginPath();
          c.ellipse(x * w, y * h, rx * w, ry * h, turn, 0, Math.PI * 2);
          c.fill();
        };
        blob(0.55, 0.12, 0.1, 0.075, 0.3);
        blob(0.5, 0.25, 0.22, 0.07);
        blob(0.5, 0.42, 0.14, 0.2);
        blob(0.3, 0.46, 0.045, 0.24, 0.06);
        blob(0.7, 0.46, 0.045, 0.24, -0.06);
        blob(0.44, 0.78, 0.07, 0.2);
        blob(0.57, 0.78, 0.07, 0.2);
      },
      true,
    );
    const mat = new StandardMaterial("shade", scene);
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    mat.emissiveColor = Color3.Black();
    mat.disableLighting = true;
    mat.opacityTexture = texture;
    mat.backFaceCulling = false;
    this.mesh = MeshBuilder.CreatePlane("shade", { width: WIDTH, height: HEIGHT }, scene);
    this.mesh.material = mat;
    this.mesh.isPickable = false;
    this.mesh.setEnabled(false);
  }

  get isShowing() {
    return this.run !== null;
  }

  get room() {
    return this.run?.room;
  }

  /** A stretch of wall in the player's room, lit and in reach of their eyes. */
  plan(): Run | null {
    const { player } = this.world;
    const { room } = player;
    if (!room.lit || !this.world.isIndoors(player.position)) return null;
    const runs = this.walls(room)
      .flatMap((wall) => this.clearSpans(room, wall).map((span) => ({ wall, span })))
      .filter(({ span }) => span[1] - span[0] > 2)
      .map(({ wall, span }) => {
        const travel = Math.min(2.6, span[1] - span[0] - WIDTH * 0.6);
        const start = span[0] + WIDTH * 0.3 + Math.random() * (span[1] - span[0] - WIDTH * 0.6 - travel);
        const point = (p: number) => wall.at(p).addInPlace(wall.inward.scale(OFF_WALL)).addInPlaceFromFloats(0, HEIGHT / 2, 0);
        const ends = [point(start), point(start + travel)];
        if (Math.random() < 0.5) ends.reverse();
        return { room, from: ends[0], to: ends[1], inward: wall.inward };
      })
      .filter(({ from, to, inward }) => {
        const middle = Vector3.Center(from, to).addInPlace(inward.scale(0.15)).addInPlaceFromFloats(0, 0.6, 0);
        const distance = Vector3.Distance(middle, player.position);
        return distance > NEAR && distance < FAR && player.hasLineOfSight(middle);
      });
    return runs.length > 0 ? runs[Math.floor(Math.random() * runs.length)] : null;
  }

  show(run: Run) {
    this.run = run;
    this.age = 0;
    this.seenFor = 0;
    this.lasts = 1.6 + Math.random() * 1.2;
    this.mesh.rotation.y = Math.atan2(-run.inward.x, -run.inward.z);
    this.mesh.setEnabled(true);
    this.place();
  }

  /** The middle of it. */
  get center() {
    return this.mesh.position;
  }

  update(dt: number) {
    if (!this.run) return;
    this.age += dt;
    // It goes with the light.
    if (this.age < this.lasts && this.run.room.lit) return this.place();
    this.run = null;
    this.mesh.setEnabled(false);
  }

  private place() {
    const { from, to, room } = this.run!;
    Vector3.LerpToRef(from, to, this.age / this.lasts, this.mesh.position);
    const fade = Math.min(1, this.age / FADE, (this.lasts - this.age) / FADE);
    this.mesh.visibility = DARKNESS * Math.max(0, fade) * room.flicker.level;
  }

  private walls(room: Room) {
    const { minX, maxX, minZ, maxZ } = room;
    return [
      { axis: "z" as const, face: minX, min: minZ, max: maxZ, inward: new Vector3(1, 0, 0), at: (p: number) => new Vector3(minX, 0, p) },
      { axis: "z" as const, face: maxX, min: minZ, max: maxZ, inward: new Vector3(-1, 0, 0), at: (p: number) => new Vector3(maxX, 0, p) },
      { axis: "x" as const, face: minZ, min: minX, max: maxX, inward: new Vector3(0, 0, 1), at: (p: number) => new Vector3(p, 0, minZ) },
      { axis: "x" as const, face: maxZ, min: minX, max: maxX, inward: new Vector3(0, 0, -1), at: (p: number) => new Vector3(p, 0, maxZ) },
    ];
  }

  /** The parts of a wall with no door, arch or window in them. */
  private clearSpans(room: Room, wall: { axis: "x" | "z"; face: number; min: number; max: number }) {
    const { house } = this.world;
    const across = wall.axis === "x" ? "z" : "x";
    const gaps = [
      ...house.links.filter((l) => l.rooms.includes(room)).map((l) => ({ along: l.point[wall.axis], across: l.point[across], width: l.width })),
      ...house.windows.filter((w) => w.room === room).map((w) => ({ along: w[wall.axis], across: w[across], width: w.width })),
    ]
      .filter((g) => Math.abs(g.across - wall.face) < 0.3)
      .sort((a, b) => a.along - b.along);
    const spans: [number, number][] = [];
    let from = wall.min;
    for (const g of gaps) {
      spans.push([from, g.along - g.width / 2 - 0.15]);
      from = g.along + g.width / 2 + 0.15;
    }
    spans.push([from, wall.max]);
    return spans;
  }
}
