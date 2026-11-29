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
const DRIFT = 0.55;
const FLEE = 2.6;
/** Cosines: straight ahead, and the edge of what the player can see. */
const MIDDLE = 0.95;
const EDGE = 0.72;
/**
 * Still, in a corner: how far out from it, how dark, how long it takes to be there and to go, and how long it stays if it isn't
 * looked at. Looked at, it doesn't move: it only isn't there any more, a little after.
 */
const FROM_CORNER = 0.85;
const STILL_DARKNESS = 0.7;
const STILL_COMES = 0.7;
const STILL_STAYS = [1.25, 2.75];
const STILL_GOES = 0.8;
const STARED_AWAY = [0.45, 0.9];
const STARED_GOES = 0.5;
/**
 * It's drawn, not cast, so a flashlight on it would leave it as dark as ever, like a sticker. It's filled in by as much of
 * the beam as is on it: at most this much, from this far out from the middle of the beam (cosines) to the middle, full at this
 * many metres, and as fast as this.
 */
const BEAM_FILLS = 0.85;
const BEAM_EDGE = [0.86, 0.97];
const BEAM_FULL = 4.5;
const BEAM_FOLLOWS = 8;

interface Run {
  room: Room;
  /** In a corner, and doesn't go anywhere. */
  still?: boolean;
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
  /** Seconds it's been stared at, and how long it stays, when it's still. */
  private stared = 0;
  private stays = 0;
  private staredAway = 0;
  seenFor = 0;
  /** The last one found. */
  planned: Run | null = null;
  /** The last one found standing still in a corner. */
  plannedStill: Run | null = null;
  /** How much of the flashlight's beam is on it, 0..1, eased. */
  private beam = 0;
  private readonly toward = new Vector3();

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
        // Somebody, just: a head, one shoulder higher, arms a little long, and a coat to the knee. Blurred past telling.
        blob(0.5, 0.17, 0.09, 0.075);
        blob(0.5, 0.25, 0.05, 0.04);
        blob(0.5, 0.31, 0.22, 0.065, -0.07);
        blob(0.5, 0.45, 0.18, 0.16);
        blob(0.31, 0.5, 0.045, 0.17, 0.08);
        blob(0.69, 0.49, 0.045, 0.17, -0.06);
        blob(0.5, 0.67, 0.17, 0.22);
        blob(0.465, 0.88, 0.05, 0.1);
        blob(0.535, 0.88, 0.05, 0.1);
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

  get isStill() {
    return this.run?.still === true;
  }

  /**
   * A stretch of lit wall well away from the player, in their room or seen from it. Best off to the side, so that it's half
   * noticed and gone by the time they turn.
   */
  plan(): Run | null {
    return (this.planned = this.find());
  }

  /** One standing in a corner of a lit room, for the corner of their eye. */
  planStill(): Run | null {
    return (this.plannedStill = this.find(true));
  }

  /** One standing still against a wall at a given place, as in a corner. */
  planAt(room: Room, at: Vector3, inward: Vector3): Run | null {
    const { player } = this.world;
    if (!room.lit || !this.world.isIndoors(player.position)) return null;
    const from = at.add(inward.scale(OFF_WALL)).addInPlaceFromFloats(0, HEIGHT / 2, 0);
    const middle = from.add(inward.scale(0.15)).addInPlaceFromFloats(0, 0.5, 0);
    const distance = Vector3.Distance(middle, player.position);
    if (distance < NEAR * 0.7 || distance > FAR || !player.canSee(middle)) return null;
    return (this.plannedStill = { room, still: true, from, to: from.clone(), inward, middle });
  }

  private find(still = false): Run | null {
    const { player, rooms } = this.world;
    if (!this.world.isIndoors(player.position)) return null;
    const runs = rooms
      .filter((room) => room.lit)
      .flatMap((room) => this.walls(room).flatMap((wall) => this.clearSpans(room, wall).map((span) => ({ room, wall, span }))))
      .filter(({ wall, span }) => (still ? span[1] - span[0] > 1.2 && (span[0] === wall.min || span[1] === wall.max) : span[1] - span[0] > 2))
      .map(({ room, wall, span }) => {
        if (still) {
          const along = span[0] === wall.min && (span[1] !== wall.max || Math.random() < 0.5) ? span[0] + FROM_CORNER : span[1] - FROM_CORNER;
          const at = wall.at(along).addInPlace(wall.inward.scale(OFF_WALL)).addInPlaceFromFloats(0, HEIGHT / 2, 0);
          return { room, still, from: at, to: at, inward: wall.inward, middle: at.add(wall.inward.scale(0.15)).addInPlaceFromFloats(0, 0.5, 0) };
        }
        const travel = Math.min(1.8, span[1] - span[0] - WIDTH * 0.5);
        // Leaning toward a corner of the room, though it can still be anywhere along the wall.
        const slack = span[1] - span[0] - WIDTH * 0.5 - travel;
        const atMin = span[0] === wall.min, atMax = span[1] === wall.max;
        const towardMin = atMin && atMax ? Math.random() < 0.5 : atMin || (!atMax && Math.random() < 0.5);
        const off = slack * Math.random() ** 1.7;
        const start = span[0] + WIDTH * 0.25 + (towardMin ? off : slack - off);
        const point = (p: number) => wall.at(p).addInPlace(wall.inward.scale(OFF_WALL)).addInPlaceFromFloats(0, HEIGHT / 2, 0);
        const ends = [point(start), point(start + travel)];
        if (Math.random() < 0.5) ends.reverse();
        const middle = Vector3.Center(ends[0], ends[1]).addInPlace(wall.inward.scale(0.15)).addInPlaceFromFloats(0, 0.5, 0);
        return { room, from: ends[0], to: ends[1], inward: wall.inward, middle };
      })
      .filter(({ from, to, middle, inward, still }) => {
        const nearest = Math.min(...[from, to].map((p) => Math.hypot(p.x - player.position.x, p.z - player.position.z)));
        if (nearest <= NEAR || Vector3.Distance(middle, player.position) >= FAR || !player.canSee(middle)) return false;
        // Not behind a door folded back against the wall: its middle has to be seen, on the wall.
        return !still || player.canSee(from.add(inward.scale(0.05)).addInPlaceFromFloats(0, 0.4, 0));
      });
    const aside = runs.filter(({ middle }) => !player.isFacing(middle, MIDDLE) && player.isFacing(middle, EDGE));
    const choices = aside.length > 0 ? aside : runs;
    // Which room is likelier is up to the actions' scores (`shadowIn`), so it isn't weighed twice.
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
    this.stared = 0;
    this.stays = STILL_STAYS[0] + Math.random() * (STILL_STAYS[1] - STILL_STAYS[0]);
    this.staredAway = STARED_AWAY[0] + Math.random() * (STARED_AWAY[1] - STARED_AWAY[0]);
    this.length = Math.max(0.01, Vector3.Distance(run.from, run.to));
    this.mesh.rotation.y = Math.atan2(-run.inward.x, -run.inward.z);
    this.mesh.setEnabled(true);
    // Where it starts, for how much of the beam is on it there.
    this.mesh.position.copyFrom(run.from);
    this.beam = this.beamOn();
    this.place();
  }

  /** The middle of it. */
  get center() {
    return this.mesh.position;
  }

  update(dt: number) {
    if (!this.run) return;
    this.age += dt;
    this.beam += (this.beamOn() - this.beam) * (1 - Math.exp(-dt * BEAM_FOLLOWS));
    const { player } = this.world;
    if (this.run.still) return this.stand(dt);
    // It makes off once looked at. Coming closer does the same.
    const noticed = player.isFacing(this.center, MIDDLE) || Vector3.Distance(player.position, this.center) < NEAR * 0.7;
    this.gone += (noticed ? FLEE : DRIFT) * dt;
    // It goes with the light.
    if (this.gone < this.length && this.run.room.lit) return this.place();
    this.hide();
  }

  /** It stays where it is, and is gone without going anywhere. Sooner for being looked at, or come near. */
  private stand(dt: number) {
    const { player } = this.world;
    const { room } = this.run!;
    if (player.isFacing(this.center, MIDDLE) || Vector3.Distance(player.position, this.center) < NEAR * 0.7) this.stared += dt;
    const goes = this.stared > this.staredAway ? STARED_GOES : STILL_GOES;
    if (this.stared > this.staredAway) this.stays = Math.min(this.stays, this.age);
    const fade = Math.min(1, this.age / STILL_COMES, 1 - (this.age - this.stays) / goes);
    if (fade <= 0 || !room.lit) return this.hide();
    // Barely breathing.
    this.mesh.scaling.set(0.92, 0.99 + 0.006 * Math.sin(this.age * 1.3), 1);
    this.mesh.visibility = STILL_DARKNESS * fade * room.flicker.level * (1 - BEAM_FILLS * this.beam);
  }

  /** How much of the beam is on its middle now, 0..1. */
  private beamOn() {
    const { player } = this.world;
    const { flashlight } = player;
    if (flashlight.intensity <= 0) return 0;
    this.center.subtractToRef(flashlight.getAbsolutePosition(), this.toward);
    const away = this.toward.length();
    const t = Math.min(1, Math.max(0, (Vector3.Dot(this.toward, player.beamAim()) / away - BEAM_EDGE[0]) / (BEAM_EDGE[1] - BEAM_EDGE[0])));
    if (t === 0 || !player.hasLineOfSight(this.center)) return 0;
    return t * t * (3 - 2 * t) * Math.min(1, BEAM_FULL / away) * player.flicker.level;
  }

  private place() {
    const { from, to, room } = this.run!;
    const t = this.gone / this.length;
    Vector3.LerpToRef(from, to, t, this.mesh.position);
    // Swaying, like someone walking in front of a lamp.
    const sway = Math.sin(this.age * 3.5);
    this.mesh.scaling.set(1 + sway * 0.025, 1 - Math.abs(sway) * 0.013, 1);
    const fade = Math.min(1, this.age / FADE, (1 - t) * this.length * 1.6);
    this.mesh.visibility = DARKNESS * Math.max(0, fade) * room.flicker.level * (1 - BEAM_FILLS * this.beam);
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
