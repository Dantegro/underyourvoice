import { Ray, Vector3 } from "./babylon";
import type { Room, RoomName } from "./house";
import { drawCarried, Item } from "./props";
import { Scene } from "./signs";
import type { HouseWindow } from "./window";
import type { World } from "./world";

/** As bright as theirs was. */
const BRIGHT = 1.7;
/** How far in from the walls it keeps, and how far from a window on the yard at most, in a room that has one, to be seen. */
const IN_FROM_WALLS = 0.6;
const NEAR_WINDOW = 2.6;
/** How high it's held, and how fast it's carried about a room and from one to another, in metres a second. */
const HELD_AT = 1.25;
const CARRIED = 1.1;
const RUNS = 2.2;
/** Seconds it stops in one place. */
const STOPS = [0.8, 2.6];
/**
 * Seconds it stays in a room before going to another, in one with a window on the yard and in one next to that, and how much
 * likelier the first is. It keeps to those: the rest is too far to come back from often enough.
 */
const STAYS = [5, 10];
const STAYS_UNSEEN = [5, 11];
const TO_SEEN = 2;
/**
 * Of each stop in a room, how often it goes to a window instead to look out, and how often it hides, dark: only where it would be
 * seen to. A window on the yard with its curtain drawn is the likelier, so that it's pulled aside.
 */
const TO_WINDOW = 0.2;
const TO_DRAWN = 0.4;
const HIDES = 0.2;
/** Seconds looking out, and hiding. */
const LOOKS_OUT = [1.8, 3.5];
const HIDES_FOR = [4, 9];
/** How far in from the glass it's held while looking out. */
const AT_GLASS = 0.55;
/** How often a glance goes to what a window shows of the room from the yard, when the room has one. */
const SEEN = 0.6;
/** Seconds between glances, how fast it's turned to each, and how much the hand holding it shakes, in radians. */
const GLANCES = [0.25, 0.9];
const TURNS = 9;
const SHAKES = 0.03;
/** Seconds between its going out, how long until it comes back, and how long it stutters either side, as theirs did. */
const DIES_EVERY = [12, 26];
const DEAD_FOR = [1.5, 4];
const STUTTERS = [0.3, 0.8];
/** Seconds each stutter holds on or off for. */
const STUTTER_STEP = 0.06;

/** What a window is seen through from the yard, and how far across it the line of sight is looked along. */
const SEE_THROUGH = ["glass", "wet-glass", "window", "curtain", "sash_merged", "glare", "sky"];
const ACROSS = [-0.3, 0, 0.3];

const between = ([min, max]: number[]) => min + Math.random() * (max - min);
const pick = <T>(all: T[]) => all[Math.floor(Math.random() * all.length)];

/**
 * When the last visit ended with it walking out as them, the title is that night still: dispatch's car has gone, with it in, and
 * somebody is going about the house with a flashlight, hurrying from room to room and glancing everywhere. From the yard it's
 * patches of light jumping about behind one window, then another, and long stretches of dark: in the back of the house, hiding with
 * it off, or it giving out as theirs always did. Now and then they pull a curtain aside and shine it out, onto the yard or the
 * house's other walls. It's the player's own, taken off them for as long as the title's up. Nothing says so.
 */
export class LeftInside {
  private room: Room;
  private at: Vector3;
  private route: Vector3[] = [];
  private isRunning = false;
  private aim: Vector3;
  private glance: Vector3;
  private glanceFor = 0;
  private stopsFor = 0;
  private stayFor = between(STAYS);
  /** The window it's going to or looking out of, and for how much longer. */
  private out: HouseWindow | null = null;
  private outFor = 0;
  private hiddenFor = 0;
  private diesIn = between(DIES_EVERY);
  private deadFor = 0;
  private stutterFor = 0;
  private stutterStep = 0;
  private isOnInStutter = true;
  /** Curtains it has pulled aside: nothing else moves them while the title's up. */
  private pulled = new Set<HouseWindow>();
  /** Worked in every frame, rather than made anew. */
  private toGo = new Vector3();
  private beamAt = new Vector3();
  private beam = new Vector3();

  private constructor(
    private world: World,
    start: Room,
    /** The windows that face the yard where the title looks from. */
    private seen: HouseWindow[],
    private from: Vector3,
  ) {
    this.room = start;
    this.at = this.spot(start);
    this.glance = this.lookAround();
    this.aim = this.glance.clone();
    const { flashlight } = world.player;
    flashlight.parent = null;
    for (const mesh of world.car.meshes) mesh.setEnabled(false);
  }

  /** In the room they were left in if it shows from the yard, otherwise in one that does. None does, and there's nothing. */
  static of(world: World, from: Vector3, leftIn: string | null) {
    const seen = world.windows.filter((w) => Vector3.Dot(w.spec.inward, from.subtract(w.center)) < 0 && Vector3.Distance(from, w.center) < 30 && LeftInside.isInSight(world, from, w));
    if (seen.length === 0) return null;
    const open = seen.filter((w) => w.curtain.isOpen);
    const start = (open.find((w) => w.spec.room.name === leftIn) ?? pick(open.length > 0 ? open : seen)).spec.room;
    const it = new LeftInside(world, start, seen, from);
    // A room that shows has to show something: with every curtain on the yard drawn, they pull one aside first thing.
    if (open.length === 0) it.goOut(pick(seen.filter((w) => w.spec.room === start)));
    return it;
  }

  /** Not hidden from the yard by the rest of the house, or the trees: most of the way across it can be seen. */
  private static isInSight(world: World, from: Vector3, window: HouseWindow) {
    const { center, spec } = window;
    const clear = ACROSS.filter((a) => {
      const to = center.add(new Vector3(spec.inward.z * a, 0, -spec.inward.x * a));
      const way = to.subtract(from);
      const far = way.length() - 0.2;
      const hit = world.scene.pickWithRay(new Ray(from, way.normalize(), far), (m) => m.isVisible && m.isEnabled() && !SEE_THROUGH.includes(m.name));
      return !hit?.hit;
    });
    return clear.length >= 2;
  }

  update(dt: number) {
    const { flashlight } = this.world.player;
    for (const window of this.pulled) window.curtain.update(dt, 0);

    // Along the way to somewhere, else looking out, hiding, or stopped to look around.
    if (this.route.length > 0) {
      const toGo = this.route[0].subtractToRef(this.at, this.toGo);
      const step = (this.isRunning ? RUNS : CARRIED) * dt;
      const left = toGo.length();
      if (left <= step) {
        this.at.copyFrom(this.route.shift()!);
        if (this.route.length === 0) this.arrive();
      } else this.at.addInPlace(toGo.scaleInPlace(step / left));
    } else if (this.out && (this.outFor -= dt) <= 0) this.out = null;
    else if (this.hiddenFor > 0) this.hiddenFor -= dt;
    else if (!this.out && (this.stopsFor -= dt) <= 0) this.next();
    this.stayFor -= dt;

    // Glancing from one thing to the next, never still, with a hand that won't keep steady. Running, it's ahead of them.
    if ((this.glanceFor -= dt) <= 0) {
      this.glance = this.isRunning && this.route.length > 0 ? this.ahead() : this.out && this.route.length === 0 ? this.lookOut(this.out) : this.lookAround();
      this.glanceFor = between(GLANCES);
    }
    Vector3.LerpToRef(this.aim, this.glance, 1 - Math.exp(-dt * TURNS), this.aim).normalize();
    const t = performance.now() / 1000;
    const shake = this.beam.copyFromFloats(Math.sin(t * 11.3) + 0.6 * Math.sin(t * 17.9 + 1), Math.sin(t * 13.1 + 2) + 0.6 * Math.sin(t * 19.7), Math.sin(t * 12.7 + 4)).scaleInPlace(SHAKES / 1.6);
    // Assigned, even though it's the same one, which is how the light knows it has moved.
    flashlight.position = this.beamAt.copyFrom(this.at);
    flashlight.direction = shake.addInPlace(this.aim).normalize();

    // Stutters, goes out, and stutters coming back.
    if (this.deadFor > 0) {
      if ((this.deadFor -= dt) <= 0) this.stutterFor = between(STUTTERS);
    } else if ((this.diesIn -= dt) <= 0) {
      this.diesIn = between(DIES_EVERY);
      this.stutterFor = between(STUTTERS);
      this.deadFor = between(DEAD_FOR) + this.stutterFor;
    }
    if (this.stutterFor > 0) {
      this.stutterFor -= dt;
      if ((this.stutterStep -= dt) <= 0) {
        this.stutterStep = STUTTER_STEP * (0.5 + Math.random());
        this.isOnInStutter = Math.random() < 0.5;
      }
    }
    const isLit = this.hiddenFor <= 0 && (this.stutterFor > 0 ? this.isOnInStutter : this.deadFor <= 0);
    flashlight.intensity = isLit ? BRIGHT * (0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 2.1)) : 0;
  }

  /** What to do after a stop: another room once it's been in this one a while, a window, hiding, or somewhere else in here. */
  private next() {
    const windows = this.world.windows.filter((w) => w.spec.room === this.room);
    if (this.stayFor <= 0) {
      this.stayFor = between(STAYS_UNSEEN);
      return this.goTo(this.elsewhere());
    }
    const drawn = this.seen.filter((w) => w.spec.room === this.room && !w.curtain.isOpen);
    const roll = Math.random();
    if (drawn.length > 0 && roll < TO_DRAWN) return this.goOut(pick(drawn));
    if (roll < TO_WINDOW && windows.length > 0) return this.goOut(pick(windows));
    if (roll < TO_WINDOW + HIDES && this.shows(this.room)) {
      this.hiddenFor = between(HIDES_FOR);
      return;
    }
    this.route = [this.spot(this.room)];
    this.isRunning = false;
  }

  private arrive() {
    if (this.isRunning) this.stayFor = between(this.shows(this.room) ? STAYS : STAYS_UNSEEN);
    this.isRunning = false;
    this.stopsFor = between(STOPS);
    if (!this.out) return;
    this.outFor = between(LOOKS_OUT);
    this.glanceFor = 0;
    // Pulled aside to look, and left that way.
    if (!this.out.curtain.isOpen) {
      this.out.curtain.toggleSilently();
      this.pulled.add(this.out);
    }
  }

  /** Up to a window in the room, to look out of it. */
  private goOut(window: HouseWindow) {
    this.out = window;
    this.outFor = Infinity;
    const { center, spec } = window;
    this.route = [new Vector3(center.x + spec.inward.x * AT_GLASS, HELD_AT, center.z + spec.inward.z * AT_GLASS)];
    this.isRunning = false;
  }

  private shows(room: Room) {
    return this.seen.some((w) => w.spec.room === room);
  }

  /** Another room that shows from the yard, or now and then one next to it. */
  private elsewhere() {
    const { links } = this.world.house;
    const nextTo = (r: Room) => links.some((l) => l.rooms.includes(r) && l.rooms.some((o) => o !== r && this.shows(o)));
    const rooms = this.world.rooms.filter((r) => r !== this.room && (this.shows(r) || nextTo(r)));
    const weights = rooms.map((r) => (this.shows(r) ? TO_SEEN : 1));
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    return rooms.find((_, i) => (roll -= weights[i]) < 0) ?? rooms[0];
  }

  /** There by way of the doorways, running. */
  private goTo(room: Room) {
    const { links } = this.world.house;
    const came = new Map<Room, { from: Room; through: Vector3 } | null>([[this.room, null]]);
    const queue = [this.room];
    while (queue.length > 0 && !came.has(room)) {
      const r = queue.shift()!;
      for (const l of links) {
        if (!l.rooms.includes(r)) continue;
        const other = l.rooms[0] === r ? l.rooms[1] : l.rooms[0];
        if (came.has(other)) continue;
        came.set(other, { from: r, through: l.point });
        queue.push(other);
      }
    }
    if (!came.has(room)) return;
    const route = [this.spot(room)];
    for (let step = came.get(room); step; step = came.get(step.from)) route.unshift(new Vector3(step.through.x, HELD_AT, step.through.z));
    this.route = route;
    this.room = room;
    this.out = null;
    this.isRunning = true;
  }

  /** The way it's going, swung about a little. */
  private ahead() {
    const way = this.route[0].subtract(this.at);
    way.y = -0.35 * way.length();
    return way.normalize().addInPlaceFromFloats((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8).normalize();
  }

  /** Somewhere on the room's walls or floor, and often what a window shows of it from the yard. */
  private lookAround() {
    const { minX, maxX, minZ, maxZ } = this.room;
    const shown = this.seen.filter((w) => w.spec.room === this.room);
    let there: Vector3;
    if (shown.length > 0 && Math.random() < SEEN) {
      const { center, spec } = pick(shown);
      there = center.add(center.subtract(this.from).normalize().scale(between([2, 4]))).addInPlace(new Vector3(spec.inward.z, 0, -spec.inward.x).scale((Math.random() - 0.5) * 2.4));
    } else there = new Vector3(minX + Math.random() * (maxX - minX), 0, minZ + Math.random() * (maxZ - minZ));
    there.x = Math.min(maxX, Math.max(minX, there.x));
    there.z = Math.min(maxZ, Math.max(minZ, there.z));
    there.y = 0.2 + Math.random() * 1.8;
    const way = there.subtract(this.at);
    // Not at the wall right beside them, which shows nothing.
    if (way.length() < 0.8) way.addInPlace(way.normalizeToNew().scale(0.8));
    return way.normalize();
  }

  /** Out of the window, across the yard and whatever of the house is out there, from one side to the other. */
  private lookOut(window: HouseWindow) {
    const { inward } = window.spec;
    const across = new Vector3(inward.z, 0, -inward.x).scaleInPlace((Math.random() - 0.5) * 8);
    const there = window.center.subtract(inward.scale(between([2.5, 8]))).addInPlace(across);
    there.y = between([0, 2.2]);
    return there.subtract(this.at).normalize();
  }

  /** Theirs again, on the way in. */
  end() {
    const { player, car } = this.world;
    player.flashlight.parent = player.camera;
    player.flashlight.intensity = 0;
    for (const mesh of car.meshes) mesh.setEnabled(true);
  }

  /** Somewhere in a room, not far in from its window on the yard if it has one. */
  private spot(room: Room) {
    let { minX, maxX, minZ, maxZ } = room;
    const shown = this.seen.filter((w) => w.spec.room === room);
    if (shown.length > 0) {
      const { x, z, inward } = pick(shown).spec;
      if (inward.x > 0) maxX = Math.min(maxX, x + NEAR_WINDOW);
      if (inward.x < 0) minX = Math.max(minX, x - NEAR_WINDOW);
      if (inward.z > 0) maxZ = Math.min(maxZ, z + NEAR_WINDOW);
      if (inward.z < 0) minZ = Math.max(minZ, z - NEAR_WINDOW);
    }
    const across = (low: number, high: number) => low + IN_FROM_WALLS + Math.random() * Math.max(0, high - low - 2 * IN_FROM_WALLS);
    return new Vector3(across(minX, maxX), HELD_AT, across(minZ, maxZ));
  }
}

/** What they had in their hand when it walked out as them: a police flashlight, dead. It says nothing about whose. */
class DroppedFlashlight extends Item {
  override useLabel() {
    return "Switch it on";
  }

  override use() {
    this.world.audio.deadClick(this.mesh.position);
  }
}

/** The visit after it walked out as them, their flashlight is on the floor of the room they were left in, where the title showed it. */
export function dropFlashlight(world: World, leftIn: RoomName | null) {
  const room = leftIn ? world.house.rooms[leftIn] : undefined;
  if (!room) return;
  let at: Vector3 | null = null;
  new Scene(world).onFloor(room, 0.3, (_, p) => (at ??= p.clone()));
  if (!at) return;
  const mesh = drawCarried(world, "flashlight", "shiny", (k, f) => {
    k.rod(f, [0, 0, -0.13], [0, 0, 0.09], 0.034, "#141518");
    k.rod(f, [0, 0, 0.09], [0, 0, 0.13], 0.036, "#141518", 0.054);
    k.rod(f, [0, 0, 0.13], [0, 0, 0.15], 0.054, "#1c1d21");
    k.rod(f, [0, 0, 0.15], [0, 0, 0.152], 0.046, "#5b5a52");
    k.box(f, [-0.007, 0.015, 0.02], [0.007, 0.021, 0.045], "#2a2b2f");
  });
  const thing = new DroppedFlashlight(world, mesh, at);
  world.items.push(thing);
  world.player.knowOf(thing);
}
