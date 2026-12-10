import { TransformNode, Vector3, type PointLight, type SpotLight } from "./babylon";
import type { Figure } from "./figure";
import type { Room } from "./house";
import { BALLS, occlude, type Occluder } from "./occluder";
import { together } from "./together";
import type { World } from "./world";

/**
 * Its shadow, with nothing to be seen casting it (2026-12-08). It stands, or goes, somewhere in a lit room, and isn't drawn:
 * only what it takes of the lamp's light is (`occluder.ts`). So the shadow is where that lamp would throw it: on the floor
 * alone when it's near under the lamp, across the floor and up the wall further out, over the furniture between, bigger and
 * softer the further it's thrown. A soft upright mass, narrower at the top, that could be somebody and isn't plainly anybody;
 * going fast, it's a smear.
 *
 * Until then it was a picture of a person stuck on a wall and slid along it: flat, the same every time, never on the floor,
 * with no lamp it belonged to, and nothing where it would have had to stand.
 *
 * The same in their own light (`planBeam`): it stands in their beam a little short of the wall it's on, its shadow on that wall
 * and nothing between. Not in the moon's or lightning's through a window: what a window puts on a floor is too little to lose
 * (3 in 255 on a clear night), and too small for a shadow in it to be anything but the light not being there.
 */

/** Whose light it's in: the room's lamp, or their flashlight. */
export type By = "lamp" | "beam";

/** How it's there: stood still, going slowly, or gone past in a second. */
export type Form = "stands" | "drifts" | "darts";

export interface Run {
  room: Room;
  form: Form;
  /** Where it stands, on the floor, first and last. */
  from: Vector3;
  to: Vector3;
  /** Where its shadow falls, to look at. */
  middle: Vector3;
  /** The shadow's in a corner of the room. */
  inCorner: boolean;
  /** Whose light, if not the room's lamp. */
  by?: By;
}

/** Metres up, the middle of it: where its shadow is looked for. */
const CHEST = 1.15;
/** What it's made of, from the floor up: how high each part is and how big round. */
const HEIGHTS = [0.26, 0.66, 1.04, 1.36, 1.6];
const RADII = [0.2, 0.25, 0.27, 0.22, 0.15];
/** Seconds each part is behind where it's going: its foot drags and its top leads, so going fast it's drawn out along its way. */
const TRAILS = [0.17, 0.11, 0.05, 0, -0.03];
/** How much of the lamp's light it takes, standing, going, and gone past. */
const DARKNESS = { stands: 0.9, drifts: 0.95, darts: 0.9 };
/**
 * The figure's own shadow: how far up from its feet to its head each ball is, and how big. Lighter than a shadow alone, since
 * the figure is smoke at its edges and the shadow is what's in front of it, not the sighting.
 */
const FIGURE_BALLS: [number, number][] = [
  [0.12, 0.13],
  [0.35, 0.17],
  [0.58, 0.18],
  [0.8, 0.15],
  [0.98, 0.11],
];
const FIGURE_DARKNESS = 0.75;
/**
 * In their beam: metres to the wall it's on, how far short of that wall it stands, how near them it may be, how high the middle of
 * the beam has to pass where it stands, and seconds it's there, to come and to go. It doesn't mind being looked at: it's there to be.
 */
const BEAM_WALL = [3.6, 8];
const BEAM_SHORT = [1.1, 1.9];
const BEAM_OFF = 2.2;
const BEAM_HIGH = [0.5, 1.7];
const BEAM_STAYS = [0.9, 1.7];
const BEAM_COMES = 0.18;
const BEAM_GOES = 0.25;
/** What's sent of whose light it is, as the root's `scaling.y`. */
const SENT: By[] = ["lamp", "lamp", "beam"];

/** Metres from them its shadow may fall, and how near they may be to where it stands. */
const NEAR = 3.2;
const FAR = 10;
const STANDS_OFF = 1.7;
/** Metres out from under the lamp it has to be, or its shadow is a spot under it. */
const FROM_BULB = 0.45;
/** Metres it keeps from walls and furniture. */
const ROOM = 0.24;
/** Metres from a corner of the room that still counts as in it. */
const CORNER = 1.5;

/** How fast it goes when nobody's looking straight at it, and when somebody is. */
const DRIFT = 0.55;
const FLEE = 2.6;
const DRIFTS = [1.3, 2.2];
const FADE = 0.7;
/** Gone past: metres a second, how far, and seconds to be there and not. */
const DART = [3.1, 4.3];
const DARTS = [2.1, 3.8];
const DART_FADE = 0.16;
/** Cosines: straight ahead, and the edge of what the player can see. */
const MIDDLE = 0.95;
const EDGE = 0.72;

/**
 * Still: how long it takes to be there and to go, and how long it stays if it isn't looked at. Looked at, it doesn't move: it
 * only isn't there any more, a little after.
 */
const STILL_COMES = 0.7;
const STILL_STAYS = [1.25, 2.75];
const STILL_GOES = 0.8;
const STARED_AWAY = [0.45, 0.9];
const STARED_GOES = 0.5;

/**
 * Looking for them (`follow`), it's in whatever light it walks through: how much of the lamp's light it takes then, and seconds
 * to come into it and go.
 */
const SEARCHING = 0.8;
const SEARCH_FADE = 0.35;
/** Radians a second they're turning, and metres a second they're going, from which one gone past is put where they're about to look. */
const TURNING = 0.4;
const GOING = 0.5;

/** Places tried in each lit room, each time one's looked for: standing, and going, which less of a room will do for. */
const TRIES = 10;
const TRIES_GOING = 26;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

export class Shade {
  /** Where it is and how much of it there is (`scaling.x`); on while it's there. A guest's game is sent these, and its shadow comes of them. */
  readonly root: TransformNode;
  /** Its parts: where each is, and how big (`scaling.x`). */
  readonly parts: TransformNode[];
  private readonly occluder: Occluder = { balls: new Float32Array(BALLS * 4), strength: 0 };
  private light: PointLight | SpotLight | null = null;
  private by: By = "lamp";
  private readonly figureOccluder: Occluder = { balls: new Float32Array(BALLS * 4), strength: 0 };
  private figureLight: PointLight | null = null;
  private readonly figureHead = new Vector3();

  private run: Run | null = null;
  /** How much of it there is while it's looking for them, 0..1, and the room it's in. */
  private searching = 0;
  private searchIn: Room | null = null;
  private age = 0;
  private gone = 0;
  private length = 1;
  private speed = 0;
  private pace = 0;
  /** Seconds it's been stared at, and how long it stays, when it's still. */
  private stared = 0;
  private stays = 0;
  private staredAway = 0;
  /** This one's build: how tall, how broad, which way it leans and how far, and whether there's a head to it. */
  private tall = 1;
  private bulk = 1;
  private readonly lean = new Vector3();
  private head = 1;
  seenFor = 0;
  /** The last one found going along. */
  planned: Run | null = null;
  /** The last one found standing still. */
  plannedStill: Run | null = null;
  /** The last one found going past. */
  plannedDart: Run | null = null;
  /** The last one found in their beam. */
  plannedBeam: Run | null = null;
  /** Where it stands now, which is really where it is. */
  readonly at = new Vector3();
  private readonly landing = new Vector3();
  private readonly way = new Vector3();

  constructor(private world: World) {
    const { scene } = world;
    this.root = new TransformNode("shade", scene);
    this.root.setEnabled(false);
    this.parts = Array.from({ length: BALLS }, (_, i) => new TransformNode(`shade-${i}`, scene));
    // `cast` runs after everything has moved for the frame, in a guest's game as in the host's: main.ts calls it after the
    // frame's simulation, which a constructor's observer would come before.
  }

  get isShowing() {
    return this.run !== null;
  }

  get room() {
    return this.run?.room;
  }

  get isStill() {
    return this.run?.form === "stands";
  }

  get form() {
    return this.run?.form;
  }

  get isInCorner() {
    return this.run?.inCorner === true;
  }

  get lightBy() {
    return this.run ? (this.run.by ?? "lamp") : null;
  }

  /** The middle of its shadow: where to look to see it. */
  get center() {
    return this.landing;
  }

  /**
   * In their own beam, a little short of the wall it's on: its shadow on that wall, as big as it is near, and nothing to be seen
   * standing where it would have to be. Only with the beam steady on a wall some way off, and room on the floor before it.
   */
  planBeam(): Run | null {
    const { player } = this.world;
    this.plannedBeam = null;
    if (!player.flashlightOn || player.flicker.level < 0.8 || !this.world.isIndoors(player.position)) return null;
    const eye = player.flashlight.getAbsolutePosition();
    const aim = player.beamAim();
    const end = eye.add(aim.scale(BEAM_WALL[1] + 1));
    const wall = player.blockerTo(end, eye);
    if (!wall) return null;
    const reach = BEAM_WALL[1] + 1 - wall.gap;
    if (reach < BEAM_WALL[0] || reach > BEAM_WALL[1]) return null;
    const short = between(BEAM_SHORT);
    const high = eye.y + aim.y * (reach - short);
    const at = new Vector3(eye.x + aim.x * (reach - short), 0, eye.z + aim.z * (reach - short));
    const room = this.world.roomAt(at);
    if (high < BEAM_HIGH[0] || high > BEAM_HIGH[1] || !room.isClear(at, ROOM * 0.6)) return null;
    if (Math.hypot(at.x - player.position.x, at.z - player.position.z) < BEAM_OFF || !player.hasLineOfSight(new Vector3(at.x, CHEST, at.z))) return null;
    const middle = eye.add(aim.scale(reach - 0.05));
    return (this.plannedBeam = { room, form: "stands", from: at, to: at.clone(), middle, inCorner: false, by: "beam" });
  }

  /** One going slowly along in a lit room, its shadow well away from the player and best off to the side, so that it's half noticed and gone by the time they turn. */
  plan(): Run | null {
    return (this.planned = this.find("drifts"));
  }

  /** One standing still in a lit room, for the corner of their eye. */
  planStill(): Run | null {
    return (this.plannedStill = this.find("stands"));
  }

  /** One gone past in a second, at the edge of what they see. */
  planDart(): Run | null {
    return (this.plannedDart = this.find("darts"));
  }

  /** One standing still so that its shadow is on a wall at a given place. */
  planAt(room: Room, onWall: Vector3, inward: Vector3): Run | null {
    if (!room.lit || !this.world.isIndoors(this.world.player.position)) return null;
    const bulb = room.light.position;
    // Nearer the wall, its shadow is its own size on it; further back it's bigger and lower. As near as there's room.
    for (const share of [0.84, 0.76, 0.68]) {
      const at = new Vector3(bulb.x + (onWall.x + inward.x * 0.05 - bulb.x) * share, 0, bulb.z + (onWall.z + inward.z * 0.05 - bulb.z) * share);
      const run = this.stood(room, at);
      if (run) return (this.plannedStill = run);
    }
    return null;
  }

  /** Stood there, if it can be and its shadow would be seen. */
  private stood(room: Room, at: Vector3): Run | null {
    const landed = this.standable(room, at) ? this.lands(room, at) : null;
    if (!landed || !this.isSeen(landed.point, 0.7)) return null;
    return { room, form: "stands", from: at, to: at.clone(), middle: landed.point, inCorner: landed.inCorner };
  }

  /** Clear floor in the lamp's light, away from them. */
  private standable(room: Room, at: Vector3) {
    const { player } = this.world;
    const bulb = room.light.position;
    if (!room.isClear(at, ROOM) || Math.hypot(at.x - bulb.x, at.z - bulb.z) < FROM_BULB) return false;
    if (Math.hypot(at.x - player.position.x, at.z - player.position.z) < STANDS_OFF) return false;
    // The lamp has to reach it, or it has no shadow to throw.
    return player.hasLineOfSight(new Vector3(at.x, CHEST, at.z), bulb);
  }

  /** Its shadow there is in what they see, not too near or far, and not in their own light, which would fill it in. */
  private isSeen(point: Vector3, nearest = 1) {
    const { player } = this.world;
    const distance = Vector3.Distance(point, player.position);
    return distance > NEAR * nearest && distance < FAR && !player.isLighting(point) && player.canSee(point);
  }

  /**
   * Where the middle of its shadow falls, standing there: on the floor, or up the wall where the floor ends first. Nothing if
   * that's in a doorway or a window, where it would go on out of the lamp's light.
   */
  private lands(room: Room, at: Vector3) {
    const bulb = room.light.position;
    const dx = at.x - bulb.x, dz = at.z - bulb.z;
    const drop = bulb.y - CHEST;
    // A lamp standing lower than its chest throws its shadow up the walls and ceiling, not onto the floor: none to aim for.
    if (drop < 0.3) return null;
    const toFloor = bulb.y / drop;
    const toX = dx > 0 ? (room.maxX - bulb.x) / dx : dx < 0 ? (room.minX - bulb.x) / dx : Infinity;
    const toZ = dz > 0 ? (room.maxZ - bulb.z) / dz : dz < 0 ? (room.minZ - bulb.z) / dz : Infinity;
    const toWall = Math.min(toX, toZ);
    const far = Math.min(toFloor, toWall);
    const point = new Vector3(bulb.x + dx * far, Math.max(0.03, bulb.y - drop * far), bulb.z + dz * far);
    const corner = Math.hypot(Math.min(point.x - room.minX, room.maxX - point.x), Math.min(point.z - room.minZ, room.maxZ - point.z));
    if (toWall < toFloor) {
      const wall = this.walls(room).find((w) => Math.abs((w.axis === "x" ? point.z : point.x) - w.face) < 0.01);
      const along = wall?.axis === "x" ? point.x : point.z;
      if (!wall || !this.clearSpans(room, wall).some(([min, max]) => along > min + 0.2 && along < max - 0.2)) return null;
      // Just off it, to be seen.
      point.addInPlace(wall.inward.scale(0.05));
    }
    return { point, inCorner: corner < CORNER };
  }

  private find(form: Form): Run | null {
    const { player, rooms } = this.world;
    if (!this.world.isIndoors(player.position)) return null;
    const runs: Run[] = [];
    for (const room of rooms) {
      if (!room.lit || room.shining < 0.5) continue;
      const bulb = room.light.position;
      // Nowhere in it is near enough.
      if (Math.hypot(Math.max(room.minX - player.position.x, 0, player.position.x - room.maxX), Math.max(room.minZ - player.position.z, 0, player.position.z - room.maxZ)) > FAR) continue;
      for (let i = 0; i < (form === "stands" ? TRIES : TRIES_GOING); i++) {
        const from = new Vector3(room.minX + Math.random() * (room.maxX - room.minX), 0, room.minZ + Math.random() * (room.maxZ - room.minZ));
        if (form === "stands") {
          const run = this.stood(room, from);
          if (run) runs.push(run);
          continue;
        }
        if (!this.standable(room, from)) continue;
        // Across the lamp's light more than along it, which is what takes its shadow furthest.
        const out = Math.atan2(from.x - bulb.x, from.z - bulb.z);
        const turn = out + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 + (Math.random() - 0.5) * 1.1);
        const length = between(form === "darts" ? DARTS : DRIFTS);
        const to = new Vector3(from.x + Math.sin(turn) * length, 0, from.z + Math.cos(turn) * length);
        const steps = [0.25, 0.5, 0.75].map((t) => Vector3.Lerp(from, to, t));
        if (!this.standable(room, to) || !steps.every((p) => room.isClear(p, ROOM * 0.6) && Math.hypot(p.x - bulb.x, p.z - bulb.z) > FROM_BULB * 0.8)) continue;
        // Its shadow may start or end across a doorway, where there's none of it: only the middle of its way has to show.
        const [first, mid, last] = [from, steps[1], to].map((p) => this.lands(room, p));
        if (!mid || !this.isSeen(mid.point, 0.8)) continue;
        // Its shadow starts and ends clear of them too.
        if ([first, last].some((l) => l && Vector3.Distance(l.point, player.position) < NEAR * 0.7)) continue;
        runs.push({ room, form, from, to, middle: mid.point, inCorner: false });
      }
    }
    const aside = runs.filter(({ middle }) => !player.isFacing(middle, MIDDLE) && player.isFacing(middle, EDGE));
    const choices = aside.length > 0 ? aside : runs;
    if (choices.length === 0) return null;
    // Gone past, it's best where they're about to look: on the side they're turning to, or ahead of where they're walking.
    const forward = player.forward;
    const ahead = (r: Run) => {
      if (form !== "darts") return 1;
      const toward = r.middle.subtract(player.position);
      const onRight = forward.z * toward.x - forward.x * toward.z > 0;
      const turnsTo = Math.abs(player.turning) > TURNING && onRight === player.turning > 0;
      const walksTo = player.pace.length() > GOING && Vector3.Dot(player.pace, toward) > 0;
      return (turnsTo ? 2.5 : 1) * (walksTo ? 1.5 : 1);
    };
    // Likelier where the lamp's light is thin, far out from it: less of it to lose, in a place less looked at. Standing, likelier in a corner.
    const weights = choices.map((r) => (1 + Vector3.Distance(r.middle, r.room.light.position) / 2.5) * (r.inCorner ? 2.5 : 1) * ahead(r));
    let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
    // Which room is likelier is up to the actions' scores (`shadowIn`), so it isn't weighed here.
    return choices.find((_, i) => (pick -= weights[i]) <= 0) ?? choices[choices.length - 1];
  }

  hide() {
    this.run = null;
    this.root.setEnabled(false);
  }

  /**
   * Looking for them, it's wherever it really is, and a lamp on over it throws its shadow like anything else's: across that
   * room's floor and up its wall as it walks, and stood there while it listens. Not put on to be seen and never written down:
   * it's what lamps do. So a lamp left on shows them where it is, in the room they hide in too. Null while it isn't looking.
   */
  follow(at: Vector3 | null, room: Room, dt: number) {
    if (this.run) return;
    const { player } = this.world;
    const bulb = room.light.position;
    const isLit = at !== null && room.shining >= 0.5 && room.contains(at, 0) && Math.hypot(at.x - bulb.x, at.z - bulb.z) > FROM_BULB * 0.6;
    // Not on them: found, it's in front of them and drawn.
    const isClear = at !== null && Math.hypot(at.x - player.position.x, at.z - player.position.z) > STANDS_OFF * 0.6;
    // Into another lit room, what it threw in the last fades before it throws anything in this one: no shadow jumps rooms.
    if (isLit && isClear && at && (this.searching <= 0 || this.searchIn === room)) {
      if (this.searching > 0 && Math.hypot(at.x - this.at.x, at.z - this.at.z) > 0.5) {
        // Back in while it was still fading, from somewhere else: there, not dragged there.
        this.at.copyFrom(at);
        this.speed = 0;
      }
      if (this.searching <= 0) {
        this.at.copyFrom(at);
        this.speed = 0;
        this.tall = this.bulk = this.head = 1;
        this.lean.setAll(0);
        this.by = "lamp";
        this.searchIn = room;
        this.root.setEnabled(true);
      }
      // Which way and how fast it's going, from where it was.
      const moved = Math.hypot(at.x - this.at.x, at.z - this.at.z);
      if (moved > 1e-4) this.way.set((at.x - this.at.x) / moved, 0, (at.z - this.at.z) / moved);
      this.speed += (moved / Math.max(dt, 1e-3) - this.speed) * (1 - Math.exp(-dt * 7));
      this.at.set(at.x, 0, at.z);
      this.searching = Math.min(1, this.searching + dt / SEARCH_FADE);
    } else if (this.searching > 0) this.searching -= dt / SEARCH_FADE;
    else return;
    if (this.searching <= 0 || !this.searchIn) {
      this.searching = 0;
      this.searchIn = null;
      return this.root.setEnabled(false);
    }
    this.age += dt;
    this.pose(this.searching * SEARCHING, "drifts", this.searchIn);
  }

  show(run: Run) {
    this.run = run;
    this.searching = 0;
    this.searchIn = null;
    this.age = 0;
    this.gone = 0;
    this.seenFor = 0;
    this.stared = 0;
    this.by = run.by ?? "lamp";
    this.stays = between(this.by === "beam" ? BEAM_STAYS : STILL_STAYS);
    this.staredAway = between(STARED_AWAY);
    this.landing.copyFrom(run.middle);
    this.length = Math.max(0.01, Vector3.Distance(run.from, run.to));
    this.pace = between(DART);
    this.speed = run.form === "darts" ? this.pace : 0;
    this.way.copyFrom(run.to).subtractInPlace(run.from).scaleInPlace(1 / this.length);
    // Nobody in particular, and not the same one twice: shorter or taller, slighter or broad, leaning some way, and sometimes its head sunk into the rest.
    this.tall = 0.84 + Math.random() * 0.22;
    this.bulk = 0.92 + Math.random() * 0.26;
    const leans = Math.random() * Math.PI * 2;
    this.lean.set(Math.sin(leans), 0, Math.cos(leans)).scaleInPlace(Math.random() * 0.13);
    this.head = Math.random() < 0.35 ? 0.9 : 1;
    this.at.copyFrom(run.from);
    this.root.setEnabled(true);
    this.pose(0, run.form, run.room);
  }

  update(dt: number) {
    const { run } = this;
    if (!run) return;
    this.age += dt;
    const { player } = this.world;
    // It goes with the light, and isn't walked into.
    const isLit = this.by === "lamp" ? run.room.lit : player.flashlightOn;
    if (!isLit || Math.hypot(this.at.x - player.position.x, this.at.z - player.position.z) < STANDS_OFF * 0.6) return this.hide();
    if (this.by === "beam") return this.inBeam();
    if (run.form === "stands") return this.stand(dt);
    // Going slowly, it makes off once looked at. Coming closer does the same.
    const noticed = player.isFacing(this.center, MIDDLE) || Vector3.Distance(player.position, this.center) < NEAR * 0.7;
    const pace = run.form === "darts" ? this.pace : noticed ? FLEE : DRIFT;
    this.speed += (pace - this.speed) * (1 - Math.exp(-dt * 7));
    this.gone += this.speed * dt;
    if (this.gone >= this.length) return this.hide();
    const t = this.gone / this.length;
    Vector3.LerpToRef(run.from, run.to, t, this.at);
    const left = (1 - t) * this.length;
    this.pose(DARKNESS[run.form] * (run.form === "darts" ? Math.min(1, this.age / DART_FADE, left / (this.pace * DART_FADE)) : Math.min(1, this.age / FADE, left * 1.6)), run.form, run.room);
  }

  /** It stays where it is, and is gone without going anywhere. Sooner for being looked at, or come near. */
  private stand(dt: number) {
    const { player } = this.world;
    if (player.isFacing(this.center, MIDDLE) || Vector3.Distance(player.position, this.center) < NEAR * 0.7) this.stared += dt;
    const goes = this.stared > this.staredAway ? STARED_GOES : STILL_GOES;
    if (this.stared > this.staredAway) this.stays = Math.min(this.stays, this.age);
    const fade = Math.min(1, this.age / STILL_COMES, 1 - (this.age - this.stays) / goes);
    if (fade <= 0) return this.hide();
    this.pose(DARKNESS.stands * fade, "stands", this.run!.room);
  }

  /** In their beam it's there to be seen, and stays its time however it's looked at; the beam taken off it, it's gone at once. */
  private inBeam() {
    const { player } = this.world;
    const chest = new Vector3(this.at.x, CHEST, this.at.z);
    if (this.age > BEAM_COMES && !player.isLighting(chest)) this.stays = Math.min(this.stays, this.age);
    const fade = Math.min(1, this.age / BEAM_COMES, 1 - (this.age - this.stays) / BEAM_GOES);
    if (fade <= 0) return this.hide();
    this.pose(DARKNESS.stands * fade, "stands", this.run!.room);
    // On whatever the beam's on behind it.
    const eye = player.flashlight.getAbsolutePosition();
    const out = chest.subtract(eye).normalize();
    const far = chest.add(out.scale(BEAM_WALL[1]));
    const wall = player.blockerTo(far, chest);
    this.landing.copyFrom(wall ? far.subtract(out.scale(wall.gap + 0.05)) : this.run!.middle);
  }

  /** Its parts where they are now, and that much of the lamp's light taken. */
  private pose(darkness: number, form: Form, room: Room) {
    const { at, age, speed, way } = this;
    const isDart = form === "darts";
    // Going fast it's lower, and thinner for being drawn out.
    const stoop = this.tall * (isDart ? 0.86 : 1);
    this.root.position.copyFrom(at);
    this.root.scaling.x = Math.max(0, darkness);
    this.root.scaling.y = SENT.indexOf(this.by, 1);
    this.parts.forEach((part, i) => {
      const y = HEIGHTS[i] * stoop * (i === BALLS - 1 ? this.head : 1);
      const up = y / HEIGHTS[BALLS - 1];
      const back = speed * TRAILS[i];
      // Never quite still: it shifts its weight, each part in its own time, and breathes.
      const shift = 0.022 * up;
      part.position.set(
        at.x + this.lean.x * up - way.x * back + Math.sin(age * 1.1 + i * 1.7) * shift,
        y + Math.sin(age * 1.3 + i) * 0.008,
        at.z + this.lean.z * up - way.z * back + Math.cos(age * 0.9 + i * 2.3) * shift,
      );
      part.scaling.x = RADII[i] * this.bulk * (1 + 0.035 * Math.sin(age * 1.3 + i * 0.6)) * (isDart ? 0.92 : 1);
    });
    if (this.by === "lamp") {
      const landed = this.lands(room, at);
      if (landed) this.landing.copyFrom(landed.point);
    }
  }

  /** What the lamp over it is told is in its light. Read back from the nodes, since a guest's game has only those. */
  cast() {
    const { root } = this;
    const strength = root.isEnabled() ? root.scaling.x : 0;
    const by = SENT[Math.round(root.scaling.y)] ?? "lamp";
    // In their beam it's the host's alone: a guest's game has no such light to take it from.
    const lit = by === "lamp" ? this.world.roomAt(root.position).light : together.role === "guest" ? null : this.world.player.flashlight;
    const lamp = strength > 0 ? lit : null;
    if (this.light && this.light !== lamp) occlude(this.light, null);
    if (lamp && this.light !== lamp) occlude(lamp, this.occluder);
    this.light = lamp;
    if (!lamp) return;
    this.occluder.strength = strength;
    this.parts.forEach((part, i) => {
      this.occluder.balls[i * 4] = part.position.x;
      this.occluder.balls[i * 4 + 1] = part.position.y;
      this.occluder.balls[i * 4 + 2] = part.position.z;
      this.occluder.balls[i * 4 + 3] = part.scaling.x;
    });
  }

  /**
   * The figure's own shadow in the lamp of the room it's in (2026-12-10), by the same balls up its body from its feet to its
   * head. Stood in a lit doorway without one it was a person in a black robe pasted on the picture; with it, it's standing in
   * that light. Not while its shadow alone has that lamp, and not where the figure isn't drawn (put on for another officer).
   * From what both games have of the figure, so a guest's lamps get it too.
   */
  castFigure(figure: Figure) {
    const { root } = figure;
    const shown = root.isEnabled() && figure.solidity > 0.05 && figure.meshes.some((m) => m.layerMask !== 0 && m.isEnabled());
    const at = root.position;
    const room = shown && this.world.isIndoors(at) ? this.world.roomAt(at) : null;
    const lamp = room && room.shining > 0.02 && room.light !== this.light ? room.light : null;
    const was = this.figureLight;
    if (was && was !== lamp && was !== this.light) occlude(was, null);
    if (lamp && was !== lamp) occlude(lamp, this.figureOccluder);
    this.figureLight = lamp;
    if (!lamp) return;
    const head = figure.headToRef(this.figureHead);
    const balls = this.figureOccluder.balls;
    const size = root.scaling.x;
    FIGURE_BALLS.forEach(([up, radius], i) => {
      balls[i * 4] = at.x + (head.x - at.x) * up;
      balls[i * 4 + 1] = at.y + (head.y - at.y) * up;
      balls[i * 4 + 2] = at.z + (head.z - at.z) * up;
      balls[i * 4 + 3] = radius * size;
    });
    this.figureOccluder.strength = FIGURE_DARKNESS * Math.min(1, figure.solidity);
  }

  private walls(room: Room) {
    const { minX, maxX, minZ, maxZ } = room;
    return [
      { axis: "z" as const, face: minX, min: minZ, max: maxZ, inward: new Vector3(1, 0, 0) },
      { axis: "z" as const, face: maxX, min: minZ, max: maxZ, inward: new Vector3(-1, 0, 0) },
      { axis: "x" as const, face: minZ, min: minX, max: maxX, inward: new Vector3(0, 0, 1) },
      { axis: "x" as const, face: maxZ, min: minX, max: maxX, inward: new Vector3(0, 0, -1) },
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
