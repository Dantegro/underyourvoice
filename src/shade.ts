import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import type { World } from "./world";

const WIDTH = 1.7;
const HEIGHT = 2.6;
/** Clear of boards and wallpaper, but behind the furniture. */
const OFF_WALL = 0.035;
const DARKNESS = 0.77;
const FADE = 0.7;
const NEAR = 3.2;
const FAR = 10;
/** How fast it goes when nobody's looking straight at it, and when somebody is. */
const DRIFT = 0.75;
const FLEE = 2.6;
/** Cosines: straight ahead, and the edge of what the player can see. */
const MIDDLE = 0.95;
const EDGE = 0.72;

interface Run {
  room: Room;
  from: Vector3;
  to: Vector3;
  /** Into the room. */
  inward: Vector3;
  /** Where to look to see it. */
  middle: Vector3;
}

/** A shadow on a lit wall with nothing there to cast it. Drawn, rather than cast by a lamp. */
export class Shade {
  readonly mesh: Mesh;
  private run: Run | null = null;
  private age = 0;
  private gone = 0;
  private length = 1;
  seenFor = 0;
  /** The last one found. */
  planned: Run | null = null;

  constructor(private world: World) {
    const { scene } = world;
    const texture = drawTexture(
      scene,
      "shade",
      192,
      320,
      (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.filter = "blur(10px)";
        c.fillStyle = "#000";
        const blob = (x: number, y: number, rx: number, ry: number, turn = 0) => {
          c.beginPath();
          c.ellipse(x * w, y * h, rx * w, ry * h, turn, 0, Math.PI * 2);
          c.fill();
        };
        blob(0.5, 0.2, 0.12, 0.085);
        blob(0.5, 0.42, 0.23, 0.15);
        blob(0.5, 0.66, 0.2, 0.28);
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
    // Swaying, it's a little out of shape, which has a shader of its own.
    this.mesh.scaling.y = 0.99;
    this.mesh.setEnabled(false);
  }

  get isShowing() {
    return this.run !== null;
  }

  get room() {
    return this.run?.room;
  }

  /**
   * A stretch of lit wall well away from the player, in their room or seen from it. Best off to the side, so that it's half
   * noticed and gone by the time they turn.
   */
  plan(): Run | null {
    return (this.planned = this.find());
  }

  private find(): Run | null {
    const { player, rooms } = this.world;
    if (!this.world.isIndoors(player.position)) return null;
    const runs = rooms
      .filter((room) => room.lit)
      .flatMap((room) => this.walls(room).flatMap((wall) => this.clearSpans(room, wall).map((span) => ({ room, wall, span }))))
      .filter(({ span }) => span[1] - span[0] > 2)
      .map(({ room, wall, span }) => {
        const travel = Math.min(2.8, span[1] - span[0] - WIDTH * 0.5);
        const start = span[0] + WIDTH * 0.25 + Math.random() * (span[1] - span[0] - WIDTH * 0.5 - travel);
        const point = (p: number) => wall.at(p).addInPlace(wall.inward.scale(OFF_WALL)).addInPlaceFromFloats(0, HEIGHT / 2, 0);
        const ends = [point(start), point(start + travel)];
        if (Math.random() < 0.5) ends.reverse();
        const middle = Vector3.Center(ends[0], ends[1]).addInPlace(wall.inward.scale(0.15)).addInPlaceFromFloats(0, 0.5, 0);
        return { room, from: ends[0], to: ends[1], inward: wall.inward, middle };
      })
      .filter(({ from, to, middle }) => {
        const nearest = Math.min(...[from, to].map((p) => Math.hypot(p.x - player.position.x, p.z - player.position.z)));
        return nearest > NEAR && Vector3.Distance(middle, player.position) < FAR && player.canSee(middle);
      });
    const aside = runs.filter(({ middle }) => !player.isFacing(middle, MIDDLE) && player.isFacing(middle, EDGE));
    const choices = aside.length > 0 ? aside : runs;
    return choices.length > 0 ? choices[Math.floor(Math.random() * choices.length)] : null;
  }

  hide() {
    this.run = null;
    this.mesh.setEnabled(false);
  }

  show(run: Run) {
    this.run = run;
    this.age = 0;
    this.gone = 0;
    this.seenFor = 0;
    this.length = Vector3.Distance(run.from, run.to);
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
    const { player } = this.world;
    // It makes off once looked at. Coming closer does the same.
    const noticed = player.isFacing(this.center, MIDDLE) || Vector3.Distance(player.position, this.center) < NEAR * 0.7;
    this.gone += (noticed ? FLEE : DRIFT) * dt;
    // It goes with the light.
    if (this.gone < this.length && this.run.room.lit) return this.place();
    this.run = null;
    this.mesh.setEnabled(false);
  }

  private place() {
    const { from, to, room } = this.run!;
    const t = this.gone / this.length;
    Vector3.LerpToRef(from, to, t, this.mesh.position);
    // Swaying, like someone walking in front of a lamp.
    const sway = Math.sin(this.age * 4.5);
    this.mesh.scaling.set(1 + sway * 0.04, 1 - Math.abs(sway) * 0.02, 1);
    const fade = Math.min(1, this.age / FADE, (1 - t) * this.length * 1.6);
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
