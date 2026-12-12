import { Quaternion, Vector3, type AbstractMesh, type Node as SceneNode, type TransformNode } from "./babylon";
import { Door } from "./door";
import { EndDoor } from "./endRoom";
import { RoomPhone } from "./roomPhones";
import { Telephone } from "./telephone";
import type { Figure } from "./figure";
import type { Ghost } from "./ghost";
import { Openable, Piano, Tap } from "./openables";
import { Officer, type Pose } from "./officer";
import type { Player } from "./player";
import type { Pursuit } from "./pursuit";
import { FrontDoor, Item, LightSwitch, Radio } from "./props";
import { together, type Message } from "./together";
import { CALL_SIGN } from "./walkie";
import { unitOf } from "./channel";
import type { GuestRadio } from "./guestRadio";
import { flashesFor } from "./weather";
import { Curtain, HouseWindow } from "./window";
import type { Interactable, World } from "./world";
import type { Event } from "./notebook";
import { Made, type Making } from "./made";

/** Times a second the house is sent, and where each officer is. */
const SENDS = 15;
/** What the figure is told, which a guest's figure is told the same (its walk and how it comes apart when looked at are worked out where it's seen). */
const FIGURE_CALLS = ["show", "hide", "fade", "reach", "tip", "face", "pose"] as const;
const FIGURE_SETTERS = ["bulk", "looks", "redEyes", "eyesOpen", "lit", "stature", "girth"] as const;
/**
 * Sightings both officers see (notes/multiplayer.md, The first demo has three shared): crossing far down a hall, passing a
 * window, and standing at the far end until the lamp fails. Every other is put on for one, and the other sees nothing there,
 * however hard they look: the ghost is still where it is, and only one of them saw it.
 */
const SEEN_BY_ALL = ["cross", "pass", "end"];
/** How much seeing a shared sighting frightens a guest: a crossing far off, a shape at a window, somebody at the end of the hall. */
const STARTLES = 0.3;
/**
 * What a guest can use themselves: it's done in the host's house. Hiding is their own. Loose things are the host's: one in
 * hand is put at its holder's eyes every frame, and the host's game would put it there from where their game said they were
 * a round trip ago, so it would swim behind every turn of their head.
 */
const SHARED_USE = [Door, HouseWindow, Curtain, LightSwitch, Openable, Tap, Piano, Radio];

/** Metres within which a guest's figure is led to where the host's is, rather than put there: further is a step it took unseen. */
const FIGURE_LED_WITHIN = 1.5;
/**
 * Seconds behind the host's time a guest's figure is played back, between the places it was sent at. Chasing the latest,
 * it caught up and stood whenever the next came late, then lunged when two came at once, which a far line's do (2026-12-10:
 * its stride read 0.27 of a walk's): this far behind, the next is nearly always in.
 */
const FIGURE_BEHIND = 0.15;
/** Further off where it should be playing than this, it's put there: the host's clock jumped, or the line was down a while. */
const FIGURE_SLIPS = 0.5;
/** Metres from a door's middle within which where the ghost stands is sent: its feet show under a door from 0.75 m off. */
const FEET_SENT_WITHIN = 1.4;
/**
 * The most written out in one message: the relay shuts a line that sends more than 256 KB at once (`LARGEST` in
 * `relay.mjs`), and this leaves room for letters that take more than a byte.
 */
const MOST_SENT = 192 * 1024;
/** Metres another officer's place may jump between two words from their game before they're put there rather than led. */
const LEAPS = 3;
/** Milliseconds a lamp a guest has switched is shown as they switched it, waiting for the host's game to say the same. */
const GUESS_HELD_FOR = 1500;

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** Vectors and numbers made small enough to send, and back. */
function pack(value: unknown): unknown {
  if (value instanceof Vector3) return { v: [round(value.x), round(value.y), round(value.z)] };
  if (typeof value === "number") return round(value);
  if (Array.isArray(value)) return value.map(pack);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v !== "function").map(([k, v]) => [k, pack(v)]));
  return value;
}

function unpack(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(unpack);
  if (value && typeof value === "object") {
    const v = (value as { v?: number[] }).v;
    if (Array.isArray(v) && Object.keys(value).length === 1) return new Vector3(v[0], v[1], v[2]);
    return Object.fromEntries(Object.entries(value).map(([k, x]) => [k, unpack(x)]));
  }
  return value;
}

/** A node's state, as compared from one sending to the next. */
function stateOf(node: TransformNode): number[] {
  const mesh = node as AbstractMesh;
  const out = [node.isEnabled(false) ? 1 : 0, mesh.visibility ?? 1, node.position.x, node.position.y, node.position.z, node.scaling.x, node.scaling.y, node.scaling.z];
  const q = node.rotationQuaternion;
  if (q) out.push(q.x, q.y, q.z, q.w);
  else out.push(node.rotation.x, node.rotation.y, node.rotation.z);
  return out.map(round);
}

function apply(node: TransformNode, s: number[]) {
  const mesh = node as AbstractMesh;
  if (node.isEnabled(false) !== (s[0] === 1)) node.setEnabled(s[0] === 1);
  if ("visibility" in mesh && mesh.visibility !== s[1]) mesh.visibility = s[1];
  // Only what has changed: setting it at all counts as moving it, and gets its shadows drawn again.
  if (node.position.x !== s[2] || node.position.y !== s[3] || node.position.z !== s[4]) node.position.set(s[2], s[3], s[4]);
  if (node.scaling.x !== s[5] || node.scaling.y !== s[6] || node.scaling.z !== s[7]) node.scaling.set(s[5], s[6], s[7]);
  if (s.length === 12) {
    const q = (node.rotationQuaternion ??= new Quaternion());
    if (q.x !== s[8] || q.y !== s[9] || q.z !== s[10] || q.w !== s[11]) q.set(s[8], s[9], s[10], s[11]);
  } else if (node.rotation.x !== s[8] || node.rotation.y !== s[9] || node.rotation.z !== s[10]) node.rotation.set(s[8], s[9], s[10]);
}

const same = (a: number[] | undefined, b: number[]) => a !== undefined && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Playing together (notes/multiplayer.md): the host's game runs the house and sends what changes in it; a guest's game, which
 * built the same house from the case number, shows it. Each sends where its officer is. Doors, windows, curtains, cupboards,
 * lamps and loose things by what they are; the figure by what it's told; anything else that moves by where it is.
 */
export class Mirror {
  /** The other officers, by seat. */
  readonly officers: Officer[];
  /** The ghost as another officer, in a doorway in the dark (`uniform.ts`). Shown only to the one it was put on for. */
  readonly decoy: Officer;
  /** A guest's own walkie-talkie (`guestRadio.ts`). */
  radio: GuestRadio | null = null;
  private readonly bySeat = new Map<number, Officer>();
  private nodes: TransformNode[] = [];
  private readonly sentNodes = new Map<number, number[]>();
  private readonly sentItems = new Map<number, number[]>();
  /** What the house gets in play, sent once made and followed after. */
  private readonly made: Made;
  private nextSend = 0;
  private interactables: Interactable[] = [];
  /** What the radio's words looked like when last sent. */
  private comms = "";
  /** The decoy's pose as last sent, or in a guest's game as last heard (0 for none). */
  private decoySent = "0";
  /** What hangs on doors and how the car is lit, as last sent (`extras`). */
  private extrasSent = "";
  /** Its shadow thrown through a doorway (`Cast`), as last sent. */
  private casterSent = "0";
  private decoyHeard: Pose | 0 = 0;
  /** Testing: how often each thing has been sent, by name, to find what changes in every frame of only one game. */
  readonly sentCounts = new Map<string, number>();
  /** What the figure has been told since the last sending. */
  private calls: { m: string; a: unknown }[] = [];
  /** A guest's game: whether what the figure is doing is for them to see. Until it's said, it isn't. */
  private figureForMe = false;
  /** A guest's clock, put to the host's night on the first word from it. */
  private clockSet = false;
  private clockSetIn = false;
  private hasStartled = false;
  /** Who the ghost is after, in the host's game: whatever it shows of itself is for them. */
  pursuit: Pursuit | null = null;
  /** The host's game: the figure is drawn here, or only for a guest. */
  private figureHidden = false;
  /** Guests whose house is built: they're sent all of it again. */
  private fresh = false;
  /** Called each time all of it is to be sent again: what's sent only as it changes has to be told again too. */
  readonly whenFresh: (() => void)[] = [];
  /** A line the ghost said through their set while it was off, still on their screen. */
  private falseShown = false;
  /**
   * A guest's game: where the host's figure is, which this one is led to each frame. Put there fifteen times a second, it
   * stepped, and its walk read each step as one it took unseen and stood still between them.
   */
  private figureTrack: { t: number; at: Vector3 }[] = [];
  /** The host's time the figure is being played back at. */
  private figurePlay = 0;
  /** The host's ghost's feet, as last sent, and in a guest's game where they're taken to be. */
  private feetSent = "";
  private ghostFeet: Vector3 | null = null;
  /** A guest's game: lamps they've switched, by room, shown as they will be until the host's game agrees or it's too long. */
  private readonly guessed = new Map<number, { lit: boolean; until: number }>();
  /** And the click of each, already heard here, so the host's isn't heard again. */
  private clicksHeard: { at: Vector3; until: number }[] = [];
  /** A guest's game: whether they were reading something when last looked. */
  private wasReading = false;

  constructor(
    private world: World,
    private ghost: Ghost,
    private figure: Figure,
    private player: Player,
    count: number,
  ) {
    this.officers = Array.from({ length: count }, () => new Officer(world));
    this.decoy = new Officer(world);
    this.made = new Made(world);
    this.shareFigure();
    world.audio.share((name, args, voice) => this.sendHost({ t: "a", n: name, a: pack(args), ...(voice && { v: voice }) }));
    // A bolt in the host's sky is the same bolt in everyone's.
    const strike = world.weather.strike.bind(world.weather);
    world.weather.strike = (power = Math.random(), flashes = flashesFor(power)) => {
      this.sendHost({ t: "bolt", power: round(power), f: flashes.map(([wait, level]) => [round(wait), round(level)]) });
      strike(power, flashes);
    };
    together.on("*", (m) => this.receive(m));
    // Nobody to hear from: they aren't left standing where they last were.
    together.on("lost", () => {
      for (const officer of this.officers) officer.pose = null;
      this.decoy.pose = null;
      this.decoyHeard = 0;
    });
  }

  get isHost() {
    return together.role === "host" && together.guests.size > 0;
  }

  /** Where a guest is, as their game last said. */
  poseOf(seat: number) {
    return this.bySeat.get(seat)?.pose ?? null;
  }

  /** The other officers' seats this game has heard from. */
  seats() {
    return [...this.bySeat.keys()];
  }

  /**
   * Somebody's playing together: the other officers' flashlights are lights from now on. While `everything` is true they
   * reach every mesh, for the loading that works out each shader with one more light (`main.ts`); after it, only the rooms
   * each is in.
   */
  lightOfficers(everything: boolean) {
    for (const officer of this.officers) {
      officer.lightUp();
      officer.reachesAll = everything;
    }
  }

  get isGuest() {
    return together.role === "guest";
  }

  private sendHost(message: Message) {
    if (this.isHost) together.send(message);
  }

  /** What's there once the house is built, in the same order in every game that built it. Things made in play aren't sent yet. */
  begin(leaveOut: SceneNode[]) {
    const { world } = this;
    this.interactables = world.interactables;
    const roots = new Set<SceneNode>([
      ...[...world.doors, world.frontDoor].map((d) => d.mesh.parent!).filter(Boolean),
      ...world.windows.map((w) => w.root),
      ...world.windows.map((w) => w.curtain.mesh),
      ...world.items.map((i) => i.mesh),
      ...world.openables.flatMap((o) => o.meshes.map((m) => m.parent ?? m)),
      this.figure.root,
      // A step behind the host, by its shadow: always theirs alone.
      this.ghost.trail.mesh,
      this.ghost.trail.wall,
      this.player.camera,
      ...[...this.officers, this.decoy].flatMap((o) => [...o.meshes, ...o.nodes]),
      ...leaveOut,
    ]);
    const isLeftOut = (node: SceneNode) => {
      for (let n: SceneNode | null = node; n; n = n.parent) if (roots.has(n)) return true;
      return false;
    };
    const { scene } = world;
    this.nodes = [...scene.transformNodes, ...scene.meshes].filter((n) => !(n as AbstractMesh).isWorldMatrixFrozen && !isLeftOut(n)) as TransformNode[];
    if (this.isGuest) this.takeOver();
    else this.made.watch();
  }

  /** The figure is told the same in a guest's game. Only what the ghost tells it, not what it tells itself. */
  private shareFigure() {
    const figure = this.figure as unknown as Record<string, unknown>;
    let depth = 0;
    const told = (name: string, call: () => unknown, args: unknown[]) => {
      depth++;
      try {
        if (depth === 1 && this.isHost) this.tell(name, pack(args));
        const result = call();
        // What it rolled for itself as it showed, so the guest's is the same.
        if (depth === 1 && this.isHost && name === "show") this.tell("bulk", pack([this.figure.bulk]));
        if (depth === 1 && this.isHost && (name === "show" || name === "hide")) this.tell("looks", pack([this.figure.looks]));
        return result;
      } finally {
        depth--;
      }
    };
    for (const name of FIGURE_CALLS) {
      const original = (figure[name] as (...a: unknown[]) => unknown).bind(this.figure);
      figure[name] = (...args: unknown[]) => told(name, () => original(...args), args);
    }
    let proto = Object.getPrototypeOf(this.figure);
    for (const name of FIGURE_SETTERS) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, name)!;
      Object.defineProperty(this.figure, name, {
        get: descriptor.get ? () => descriptor.get!.call(this.figure) : undefined,
        set: (value: unknown) => told(name, () => descriptor.set!.call(this.figure, value), [value]),
        configurable: true,
      });
    }
    proto = null;
  }

  /**
   * Kept for the next sending, in order. Some sightings set its pose every frame: only the last of each since a show or a
   * hide matters, so the earlier ones go.
   */
  private tell(name: string, args: unknown) {
    const calls = this.calls;
    if (name !== "show" && name !== "hide") {
      for (let i = calls.length - 1; i >= 0 && calls[i].m !== "show" && calls[i].m !== "hide"; i--) if (calls[i].m === name) calls.splice(i, 1);
    }
    calls.push({ m: name, a: args });
  }

  /** In a guest's game, using what's shared asks the host's game to, and what isn't shared can't be used. */
  private takeOver() {
    const { world } = this;
    world.audio.hearsOnlyHost = true;
    world.weather.rollsLightning = false;
    this.interactables.forEach((thing, index) => {
      if (thing instanceof FrontDoor) {
        const door = thing;
        door.label = () => (door.isOpen || world.isIndoors(world.player.position) ? "" : door.unlocked ? "Open" : "Open (wait for dispatch)");
        door.interact = () => {
          if (!door.isOpen && door.unlocked && !world.isIndoors(world.player.position)) together.send({ t: "use", i: index });
        };
        return;
      }
      // A lamp is on or off: shown at once, not a round trip later, since a wrong guess is put right in one step. A door
      // swung here as well as led from the host's started, jumped back and started again (notes: Played once, by two).
      if (thing instanceof LightSwitch) {
        const lamp = thing;
        const room = world.rooms.indexOf(lamp.room);
        lamp.interact = () => {
          together.send({ t: "use", i: index });
          if (lamp.room.dead || room < 0) return;
          const until = performance.now() + GUESS_HELD_FOR;
          this.guessed.set(room, { lit: !lamp.room.lit, until });
          this.clicksHeard.push({ at: lamp.mesh.position.clone(), until });
          lamp.room.setLit(!lamp.room.lit);
          world.audio.click(lamp.mesh.position);
        };
        return;
      }
      if (thing.shared || SHARED_USE.some((kind) => thing instanceof kind)) {
        thing.interact = () => together.send({ t: "use", i: index });
        return;
      }
      if (thing instanceof Item) {
        thing.label = () => "";
        thing.interact = () => {};
      }
    });
    // What they read is read in the visit: it counts for the reading, the case file and the report, which are the host's.
    const { finds } = world;
    const read = finds.read.bind(finds);
    finds.read = (find) => {
      const wasAdded = find.added;
      read(find);
      if (finds.isReading) together.send({ t: "read", i: finds.all.indexOf(find), on: true, added: !wasAdded && !!find.added, text: find.added });
    };
    // What they do is heard by the ghost, which is in the host's house.
    const makeNoise = world.makeNoise.bind(world);
    world.makeNoise = (at, loudness) => {
      const here = makeNoise(at, loudness);
      together.send({ t: "noise", at: pack(at), l: round(loudness), h: round(here) });
      return here;
    };
  }

  /** Each frame: sends, at its rate, what this game has to send. */
  update(dt: number) {
    for (const officer of [...this.officers, this.decoy]) officer.update(dt);
    this.leadFigure(dt);
    this.hideFigureHere();
    if (!together.isTogether) return;
    const now = performance.now();
    if (now < this.nextSend) return;
    this.nextSend = now + 1000 / SENDS;
    const pose = this.ownPose();
    if (this.isGuest) {
      // Put down, by walking away from it as much as by putting it back.
      const { isReading } = this.world.finds;
      if (this.wasReading && !isReading) together.send({ t: "read", on: false });
      this.wasReading = isReading;
      return together.send({ t: "p", p: pose });
    }
    if (this.isHost) this.sendHouse(pose);
  }

  private ownPose(): Pose {
    const { player } = this;
    const { camera, hiding } = player;
    const p = camera.globalPosition;
    return {
      p: [round(p.x), round(p.y), round(p.z)],
      yaw: round(camera.rotation.y),
      pitch: round(camera.rotation.x),
      down: round(player.lowered),
      light: player.flashlightOn ? round(player.flicker.level) : 0,
      run: player.sprinting,
      radio: this.radio?.isInHand ?? this.world.walkie.isInHand,
      off: this.radio?.isOff ?? this.world.walkie.isOff,
      // In the car on the way there, they're a shape in their seat in the other's own car (`ride.ts`).
      gone: player.isOut || player.isSeated,
      n: round(this.world.heart.nerves),
      h: hiding ? [this.world.hides.indexOf(hiding.spot), hiding.isIn ? 1 : 0, round(hiding.breath), hiding.isHolding ? 1 : 0, hiding.breaths, hiding.breathedIn ? 1 : 0, round(hiding.age), round(hiding.strain)] : undefined,
    };
  }

  /**
   * What isn't in the nodes: each unit door's card, chain and plates hang from its hinge, which the mirror leaves out (the
   * door goes as its angle), as does the key left in the end room's lock; and the police car is lit by its colours.
   */
  private extras() {
    const { world } = this;
    return {
      u: world.unitDoors.map((u) => [u.isOut ? 1 : 0, u.showing === "maid" ? 1 : 0, u.isTheirs ? 1 : 0, u.isChained ? 1 : 0, u.isRenumbered ? 1 : 0]),
      k: world.doors.filter((d): d is EndDoor => d instanceof EndDoor).map((d) => (d.hasKeyIn ? 1 : 0)),
      c: world.car.lighting.map((v) => Math.round(v * 100) / 100),
      // Telephones ringing, and a unit's that's already rung the desk: a guest's labels are their own game's.
      p: world.roomPhones.map((p) => [p.isRinging ? 1 : 0, p.isBusy ? 1 : 0]),
      t: world.telephone.isRinging ? 1 : 0,
      // A car going by on the road, and the police car driving off: from when, so a guest's go smoothly.
      m: world.motel?.passed ?? null,
      l: world.car.leaving,
      // A door latched on whoever's inside (the garage's cold room), by the room it's latched from: a guest in there is
      // offered its release, not "Open".
      lt: world.doors.map((d) => (d.latch && !d.isOpen ? world.rooms.indexOf(d.latch.room) : -1)),
      // What each pump's dial says once it's stopped, for whether a guest is offered turning it back; nothing while it runs.
      g: world.pumps?.pumps.map((p) => (world.pumps!.isOn(p) ? 0 : p.shown)) ?? [],
    };
  }

  private followExtras(x: ReturnType<Mirror["extras"]>) {
    const { world } = this;
    x.u?.forEach(([out, maid, theirs, chained, renumbered], i) => {
      const unit = world.unitDoors[i];
      if (!unit) return;
      const face = maid ? "maid" : "quiet";
      if (unit.isOut !== (out === 1) || unit.showing !== (out ? face : "quiet") || unit.isTheirs !== (theirs === 1)) unit.hang(out === 1, face, theirs === 1);
      unit.door.chained = chained === 1;
      if (unit.isRenumbered !== (renumbered === 1)) unit.renumber(renumbered === 1);
    });
    const ends = world.doors.filter((d): d is EndDoor => d instanceof EndDoor);
    x.k?.forEach((keyIn, i) => keyIn === 1 && !ends[i]?.hasKeyIn && ends[i]?.unlock(true));
    if (x.c) world.car.showLighting(x.c);
    x.p?.forEach(([ringing, busy], i) => world.roomPhones[i]?.follow(ringing === 1, busy === 1));
    world.telephone.heardRinging = x.t === 1;
    world.motel?.followPass(x.m ?? null);
    world.car.followLeaving(x.l ?? null);
    x.lt?.forEach((r, i) => {
      const door = world.doors[i];
      const room = world.rooms[r];
      // How many tries it takes is the host's to count: here it only has to be known it's latched, and from where.
      if (door && door.latch?.room !== room) door.latch = room ? { room, tries: 1 } : null;
    });
    x.g?.forEach((shown, i) => {
      const pump = world.pumps?.pumps[i];
      if (pump) pump.shown = shown;
    });
  }

  private sendHouse(pose: Pose) {
    const { world } = this;
    const doors = [...world.doors, world.frontDoor].flatMap((d) => d.state.map(round));
    const windows = world.windows.flatMap((w) => [round(w.lift), round(w.curtain.drawn), round(w.curtain.stirred)]);
    const rooms = world.rooms.flatMap((r) => [r.lit ? 1 : 0, r.dead ? 1 : 0, round(r.flicker.level)]);
    const openables = world.openables.flatMap((o) => {
      const [open, isOpen] = o.state;
      return [round(open), isOpen ? 1 : 0];
    });
    const items: Record<number, number[]> = {};
    world.items.forEach((item, index) => {
      const { position: p } = item.mesh;
      const q = item.mesh.rotationQuaternion!;
      const s = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, item.mesh.isEnabled(false) ? 1 : 0].map(round);
      if (this.fresh || !same(this.sentItems.get(index), s)) {
        items[index] = s;
        this.sentItems.set(index, s);
      }
    });
    const nodes: Record<number, number[]> = {};
    this.nodes.forEach((node, index) => {
      const s = stateOf(node);
      if (this.fresh || !same(this.sentNodes.get(index), s)) {
        if (import.meta.env.DEV && !this.fresh) this.sentCounts.set(node.name, (this.sentCounts.get(node.name) ?? 0) + 1);
        nodes[index] = s;
        this.sentNodes.set(index, s);
      }
    });
    const { root } = this.figure;
    const figure = [root.isEnabled(false) ? 1 : 0, root.position.x, root.position.y, root.position.z, root.rotation.y, root.rotation.z, this.figure.presence, this.figure.rim, this.figureFor()].map(round);
    const comms = document.getElementById("comms");
    const words = comms ? `${comms.className}|${comms.hidden ? 1 : 0}|${world.walkie.isSayingFalsely ? 1 : 0}|${comms.innerHTML}` : "";
    const message: Message = { t: "s", fc: this.calls.splice(0), d: doors, u: world.frontDoor.unlocked, w: windows, r: rooms, o: openables, i: items, n: nodes, f: figure, h: [round(world.hold.level), world.hold.stage], p: pose, tn: world.clock.nightAt(), ts: round(world.clock.time), tp: world.taps.map((t) => (t.isRunning ? 1 : 0)), rd: world.radio?.on ? 1 : 0 };
    // What's on a door that its hinge would leave out, and the car's light, which is in its colours: only when changed.
    const extras = this.extras();
    const extrasSent = JSON.stringify(extras);
    if (extrasSent !== this.extrasSent || this.fresh) {
      this.extrasSent = extrasSent;
      message.x = extras;
    }
    // The ghost as another officer: rounded, and only when it's changed.
    const decoy = this.decoy.pose;
    const dk: Pose | 0 = decoy ? { ...decoy, p: decoy.p.map(round) as Pose["p"], yaw: round(decoy.yaw), pitch: round(decoy.pitch) } : 0;
    const dkSent = JSON.stringify(dk);
    if (dkSent !== this.decoySent || this.fresh) {
      this.decoySent = dkSent;
      message.dk = dk;
    }
    // Its shadow through a doorway: the guest's lamps throw it as the host's do (`spill.ts`).
    const caster = this.ghost.cast.caster;
    const cs: number[] | 0 = caster ? [world.rooms.indexOf(caster.lamp), round(caster.at.x), round(caster.at.z), round(caster.strength), caster.isShape ? 1 : 0] : 0;
    const csSent = JSON.stringify(cs);
    if (csSent !== this.casterSent || this.fresh) {
      this.casterSent = csSent;
      message.cs = cs;
    }
    // Where it stands, while it's by a door, for its feet in the light under it (`spill.ts`): the guest's own ghost is nowhere.
    const by = this.ghost.feet();
    const gf: number[] | 0 = by && world.doors.some((d) => Math.hypot(d.center.x - by.x, d.center.z - by.z) < FEET_SENT_WITHIN) ? [round(by.x), round(by.z)] : 0;
    const gfSent = JSON.stringify(gf);
    if (gfSent !== this.feetSent || this.fresh) {
      this.feetSent = gfSent;
      message.gf = gf;
    }
    if (words !== this.comms || this.fresh) {
      this.comms = words;
      message.c = words;
    }
    const made = this.made.out(this.fresh);
    if (made) Object.assign(message, made);
    this.fresh = false;
    this.sendWhole(message);
  }

  /**
   * The house sent afresh late in a visit, with everything made in it, can be more than the relay passes on at once, and then
   * it shuts the host's line, which comes back and sends it all afresh again. Too big, what's made, the nodes and the loose
   * things go first in pieces (`sp`), and the rest after: what's made before where it is, which a guest needs it for.
   */
  private sendWhole(message: Message) {
    const text = JSON.stringify(message);
    if (text.length <= MOST_SENT) return together.send(message, text);
    for (const key of ["mk", "n", "i", "ms"]) {
      const value = message[key];
      if (!value || typeof value !== "object") continue;
      delete message[key];
      const isList = Array.isArray(value);
      const entries: unknown[] = isList ? value : Object.entries(value);
      let piece: unknown[] = [];
      let size = 0;
      const send = () => {
        if (piece.length) together.send({ t: "sp", [key]: isList ? piece : Object.fromEntries(piece as [string, unknown][]) });
        piece = [];
        size = 0;
      };
      for (const entry of entries) {
        const length = JSON.stringify(entry).length + 1;
        if (size + length > MOST_SENT) send();
        piece.push(entry);
        size += length;
      }
      send();
    }
    together.send(message);
  }

  /** Who the figure is shown to just now: -1 for everybody, or one seat. */
  private figureFor() {
    const sighting = this.ghost.sighting;
    if (sighting === null) return 0;
    return SEEN_BY_ALL.includes(sighting) ? -1 : (this.pursuit?.sightingFor ?? 0);
  }

  /** In the host's game, what's put on for a guest isn't drawn here, though it's there for the ghost as ever. */
  private hideFigureHere() {
    const hidden = this.isHost && this.figureFor() > 0;
    if (hidden === this.figureHidden) return;
    this.figureHidden = hidden;
    for (const mesh of [...this.figure.meshes, ...this.decoy.meshes]) mesh.layerMask = hidden ? 0 : 0x0fffffff;
    this.decoy.quiet = hidden;
  }

  private officerOf(seat: number) {
    let officer = this.bySeat.get(seat);
    if (!officer) {
      officer = this.officers.find((o) => ![...this.bySeat.values()].includes(o));
      if (!officer) return null;
      this.bySeat.set(seat, officer);
    }
    return officer;
  }

  private receive(m: Message) {
    if (together.role === "host") return this.fromGuest(m);
    if (this.isGuest) this.fromHost(m);
  }

  private fromGuest(m: Message) {
    const seat = m.from ?? -1;
    // All of it again, for a house that's only just been built.
    // So too once a guest's line or the host's own is back: what was sent meanwhile never came.
    if (m.t === "ready" || (m.t === "hosted" && m.again)) {
      this.fresh = true;
      for (const tell of this.whenFresh) tell();
      return;
    }
    if (m.t === "left") {
      const officer = this.officerOf(Number(m.seat));
      if (officer) officer.pose = null;
      this.pursuit?.read(Number(m.seat), false);
      return;
    }
    if (m.t === "p") {
      const officer = this.officerOf(seat);
      if (officer) this.place(officer, m.p as Pose);
      return;
    }
    if (m.t === "read") {
      this.pursuit?.read(seat, m.on === true);
      const { finds } = this.world;
      const find = finds.all[Number(m.i)];
      if (m.on !== true || !find) return;
      if (!finds.found.includes(find)) finds.found.push(find);
      // What's on it now is on it in the host's game too, for the case file, the report and a visit kept.
      if (typeof m.text === "string" && !find.added) {
        find.added = m.text;
        find.redraw();
      }
      // More on it than there was, read again in their game: the house getting hold of them, as it would of the host.
      if (m.added === true) this.world.hold.add("noticed");
      return;
    }
    if (m.t === "noise") {
      this.pursuit?.heard(seat, Number(m.h ?? m.l));
      return void this.world.onNoise.notifyObservers({ at: unpack(m.at) as Vector3, loudness: Number(m.l), by: this.pursuit?.standInFor(seat) });
    }
    if (m.t === "use") {
      const thing = this.interactables[Number(m.i)];
      // Sent on the next frame, not the next turn: what a guest has just used is what they're watching.
      this.nextSend = 0;
      if (thing instanceof FrontDoor) return this.guestsNoise(seat, () => thing.letIn());
      // A latched door asks whether whoever's at it is inside (`Door.isLatchedOn`): the guest, not wherever the host is.
      const latched = thing instanceof Door && thing.latch ? thing : null;
      if (latched) return this.guestsNoise(seat, () => (this.pursuit ? this.pursuit.asOfficer(seat, () => latched.interact()) : latched.interact()));
      // A telephone answered is answered by them: where they are, and their heart that's frightened.
      if (thing instanceof RoomPhone || thing instanceof Telephone) return this.guestsNoise(seat, () => (this.pursuit ? this.pursuit.asOfficer(seat, () => thing.interact()) : thing.interact()));
      if (thing && (thing.shared || SHARED_USE.some((kind) => thing instanceof kind))) this.guestsNoise(seat, () => thing.interact());
    }
  }

  /** What a guest uses makes its noise where they are, right by it: theirs, not the host's. */
  private guestsNoise(seat: number, use: () => void) {
    const { world } = this;
    const makeNoise = world.makeNoise;
    world.makeNoise = (at, loudness) => {
      this.pursuit?.heard(seat, loudness);
      world.onNoise.notifyObservers({ at: at.clone(), loudness, by: this.pursuit?.standInFor(seat) });
      return loudness;
    };
    try {
      use();
    } finally {
      world.makeNoise = makeNoise;
    }
  }

  private fromHost(m: Message) {
    const { world } = this;
    if (m.t === "a") {
      const args = unpack(m.a) as unknown[];
      // Switched off, their own set is silent, though not to what the ghost says through it.
      if (this.radio && !this.radio.hears(String(m.n), args)) return;
      // The ghost near them gets into what comes through their set, however clear it is in the host's.
      if (this.radio?.drowns(String(m.n), args)) return;
      // A lamp they switched clicked here when they did.
      if (m.n === "click" && args[0] instanceof Vector3 && this.heardAlready(args[0])) return;
      return world.audio.replay(String(m.n), args, Number(m.v ?? 0));
    }
    if (m.t === "me") return this.forMe(m);
    if (m.t === "bolt") return world.weather.strike(Number(m.power), m.f as [number, number][]);
    if (m.t === "sp") {
      this.followThings(m);
      return this.made.in(m.mk as [number, Making][] | undefined, m.ms as Record<string, number[]> | undefined);
    }
    if (m.t !== "s") return;
    for (const call of m.fc as { m: string; a: unknown }[]) this.toldFigure(call.m, unpack(call.a) as unknown[]);
    const doors = m.d as number[];
    [...world.doors, world.frontDoor].forEach((door, i) => door.follow(doors[2 * i], doors[2 * i + 1]));
    world.frontDoor.unlocked = Boolean(m.u);
    const windows = m.w as number[];
    world.windows.forEach((w, i) => {
      w.follow(windows[3 * i]);
      w.curtain.follow(windows[3 * i + 1], windows[3 * i + 2]);
    });
    const rooms = m.r as number[];
    const now = performance.now();
    world.rooms.forEach((room, i) => {
      const [lit, dead, level] = [rooms[3 * i] === 1, rooms[3 * i + 1] === 1, rooms[3 * i + 2]];
      const guess = this.guessed.get(i);
      if (guess && (guess.lit === lit || now > guess.until)) this.guessed.delete(i);
      if (room.lit !== lit && !this.guessed.has(i)) room.setLit(lit);
      room.dead = dead;
      room.flicker.follow(level);
    });
    const openables = m.o as number[];
    world.openables.forEach((o, i) => o.follow(openables[2 * i], openables[2 * i + 1] === 1));
    // A tap left running: the water seen and heard in the guest's game too. Neither was sent, and it still offered to be tried.
    const taps = (m.tp as number[] | undefined) ?? [];
    world.taps.forEach((t, i) => t.setRunning(taps[i] === 1, true));
    // The radio on the side, switched in the host's house: its static and glow here too, and what it offers to do.
    const radio = world.radio;
    if (radio && typeof m.rd === "number" && radio.on !== (m.rd === 1)) {
      // Its click is the host's, heard already.
      const { audio } = world;
      const click = audio.click;
      audio.click = () => {};
      try {
        radio.setOn(m.rd === 1);
      } finally {
        audio.click = click;
      }
    }
    this.followThings(m);
    const f = m.f as number[];
    const { root } = this.figure;
    this.figureForMe = f[8] === -1 || f[8] === together.seat;
    // The ghost in the shape of another officer, if it's for them: who it's for goes as the figure's does.
    if (m.x !== undefined) this.followExtras(m.x as ReturnType<Mirror["extras"]>);
    if (m.dk !== undefined) this.decoyHeard = m.dk as Pose | 0;
    this.decoy.pose = this.decoyHeard && this.figureForMe ? this.decoyHeard : null;
    const shown = f[0] === 1 && this.figureForMe;
    const wasShown = root.isEnabled(false);
    if (wasShown !== shown) root.setEnabled(shown);
    // Seeing it for themselves, the first moment they get a clear look, is a fright of their own.
    if (!shown) this.hasStartled = false;
    else if (!this.hasStartled && world.player.canSee(this.figure.head)) {
      this.hasStartled = true;
      world.heart.frighten(STARTLES);
    }
    const at = new Vector3(f[1], f[2], f[3]);
    // Only once it's in sight: shown again, it's where it is at once, not walking there from where it was last.
    // When the host's game had it there: from an older host, as if sent on time.
    const track = this.figureTrack;
    const t = typeof m.ts === "number" ? m.ts : (track.at(-1)?.t ?? 0) + 1 / SENDS;
    if (shown && wasShown && Vector3.DistanceSquared(root.position, at) < FIGURE_LED_WITHIN * FIGURE_LED_WITHIN) track.push({ t, at });
    else {
      track.length = 0;
      if (shown) track.push({ t, at });
      // As far behind as it's played from now on, or it runs out of places and stands until the next.
      this.figurePlay = t - FIGURE_BEHIND;
      if (!root.position.equals(at)) root.position.copyFrom(at);
    }
    if (root.rotation.y !== f[4]) root.rotation.y = f[4];
    if (root.rotation.z !== f[5]) root.rotation.z = f[5];
    this.figure.presence = f[6];
    this.figure.rim = f[7];
    if (m.cs !== undefined) {
      const cs = m.cs as number[] | 0;
      const lamp = cs ? world.rooms[cs[0]] : undefined;
      const { cast } = this.ghost;
      if (!cs || !lamp) cast.caster = null;
      else if (cast.caster?.lamp === lamp) Object.assign(cast.caster, { strength: cs[3], isShape: cs[4] === 1 }).at.set(cs[1], 0, cs[2]);
      else cast.caster = { lamp, at: new Vector3(cs[1], 0, cs[2]), strength: cs[3], isShape: cs[4] === 1 };
    }
    if (m.gf !== undefined) {
      const gf = m.gf as number[] | 0;
      this.ghostFeet = gf ? new Vector3(gf[0], 0, gf[1]) : null;
      this.ghost.feet = () => this.ghostFeet;
    }
    const [level, stage] = m.h as [number, number];
    world.hold.level = level;
    world.hold.stage = stage as typeof world.hold.stage;
    if (typeof m.c === "string") this.showWords(m.c);
    this.made.in(m.mk as [number, Making][] | undefined, m.ms as Record<string, number[]> | undefined);
    this.place(this.officerOf(0)!, m.p as Pose);
    // One night: a guest whose page loaded again mid-visit starts their clock where the host's is (2026-12-01: 11 minutes behind).
    // Once, and without the host's own lost time, which is only theirs.
    // Again once they've gone in: theirs only runs from then, so whatever the host's night did meanwhile is put right.
    const isIn = world.player.enteredAt !== null;
    if ((!this.clockSet || (isIn && !this.clockSetIn)) && typeof m.tn === "number") {
      this.clockSet = true;
      this.clockSetIn = isIn;
      const behind = m.tn - world.clock.nightAt();
      if (behind > 0) world.clock.skip(behind);
    }
  }

  /** Loose things and whatever else moves, as the host's game has them: in every sending, or in pieces of one too big. */
  private followThings(m: Message) {
    const { world } = this;
    for (const [index, s] of Object.entries((m.i ?? {}) as Record<string, number[]>)) {
      world.items[Number(index)]?.follow(new Vector3(s[0], s[1], s[2]), new Quaternion(s[3], s[4], s[5], s[6]), s[7] === 1);
    }
    for (const [index, s] of Object.entries((m.n ?? {}) as Record<string, number[]>)) {
      const node = this.nodes[Number(index)];
      if (node) apply(node, s);
    }
  }

  /**
   * Another officer where their game says. Back from the car, from under or out of hiding, or come round in another room,
   * they're there at once: led from where they were last seen, they walked there through the walls.
   */
  private place(officer: Officer, pose: Pose) {
    const was = officer.pose;
    const away = (p: Pose) => p.gone || !!p.h;
    if (was && ((away(was) && !away(pose)) || Math.hypot(pose.p[0] - was.p[0], pose.p[2] - was.p[2]) > LEAPS)) officer.pose = null;
    officer.pose = pose;
  }

  /** Whether a click from the host's game is one already heard here, of a lamp switched here. */
  private heardAlready(at: Vector3) {
    const now = performance.now();
    this.clicksHeard = this.clicksHeard.filter((c) => c.until > now);
    const i = this.clicksHeard.findIndex((c) => Vector3.DistanceSquared(c.at, at) < 0.01);
    if (i < 0) return false;
    this.clicksHeard.splice(i, 1);
    return true;
  }

  /** A guest's game, each frame: the figure where the host's was a moment ago, between the places it was sent at. */
  private leadFigure(dt: number) {
    const track = this.figureTrack;
    if (!track.length) return;
    // On at its own pace, and eased toward just behind the latest, so a late one or a bunch doesn't jolt it.
    const want = track[track.length - 1].t - FIGURE_BEHIND;
    this.figurePlay += dt;
    if (Math.abs(this.figurePlay - want) > FIGURE_SLIPS) this.figurePlay = want;
    else this.figurePlay += (want - this.figurePlay) * (1 - Math.exp(-dt));
    while (track.length > 1 && track[1].t <= this.figurePlay) track.shift();
    const [a, b] = track;
    const k = b ? Math.min(1, Math.max(0, (this.figurePlay - a.t) / Math.max(1e-3, b.t - a.t))) : 1;
    const { position } = this.figure.root;
    const [x, y, z] = b ? [a.at.x + (b.at.x - a.at.x) * k, a.at.y + (b.at.y - a.at.y) * k, a.at.z + (b.at.z - a.at.z) * k] : [a.at.x, a.at.y, a.at.z];
    if (position.x !== x || position.y !== y || position.z !== z) position.set(x, y, z);
  }

  /** What the ghost did to this officer in particular, while it was after them. */
  private forMe(m: Message) {
    const { world } = this;
    this.radio?.told(m);
    if (typeof m.heart === "number") world.heart.frighten(m.heart);
    if (m.lost === true) world.lost.begin();
    // Found where they're hidden.
    if (m.out === true) world.player.hiding?.leave();
    if (typeof m.sound === "string") world.audio.replay(m.sound, unpack(m.a) as unknown[]);
    if (typeof m.flicker === "string") {
      const [a, b] = (m.a as number[]) ?? [];
      const { flicker } = world.player;
      if (m.flicker === "start") flicker.start(a, b);
      else if (m.flicker === "surge") flicker.surge(a, b);
      else if (m.flicker === "dip") flicker.dip(a, b);
    }
    if (m.note && typeof m.note === "object") {
      const note = m.note as Event;
      world.notebook.addOnceOver({ ...note, weight: note.weight === -1 ? Infinity : note.weight }, { after: 0 });
    }
  }

  /** What the host's figure was told, told this one. */
  private toldFigure(name: string, args: unknown[]) {
    // Only what the figure is told in the host's game, and nothing else of it.
    if (![...FIGURE_CALLS, ...FIGURE_SETTERS].includes(name as never)) return;
    const figure = this.figure as unknown as Record<string, unknown>;
    const call = figure[name];
    if (typeof call === "function") call.apply(this.figure, args);
    else figure[name] = args[0];
  }

  /** The host's radio, word for word: everyone hears it. */
  private showWords(words: string) {
    const comms = document.getElementById("comms");
    const [className, hidden, isFalse, ...html] = words.split("|");
    if (!comms) return;
    // Switched off, only what the ghost says through it, which it hears anyway; once that's over, it isn't left up.
    if (this.radio?.isOff && isFalse !== "1") {
      if (this.falseShown) {
        this.falseShown = false;
        comms.classList.remove("show");
        comms.replaceChildren();
      }
      return;
    }
    this.falseShown = this.radio?.isOff === true;
    // Its own set saying something of its own, dispatch calling them out when the host has gone quiet: the host's last words
    // ("Copy that") came over it straight after and wiped it before it could be read.
    if (this.radio?.isPuttingThrough) return;
    comms.className = className;
    comms.hidden = hidden === "1";
    comms.replaceChildren(...clean(new DOMParser().parseFromString(html.join("|"), "text/html").body));
  }
}

/**
 * It's the host's radio the guest hears: "You" there is the other officer, and the key to answer it is the host's to press
 * (2026-12-01: a guest was shown "You: No. That one's wrong" and "[T to answer]" for lines that weren't theirs).
 */
function asHeard(text: string) {
  return text
    .replace(/^You:$/, `${CALL_SIGN}:`)
    .replace(new RegExp(`^${unitOf(together.seat)}:$`), "You:")
    .replace(/^Your voice/, `${CALL_SIGN}'s voice`)
    .replace(/\s*\[[^\]]*\]/g, "");
}

/** Words and the few tags they come in, with no other attributes than a class: what's sent is never run. */
const ALLOWED = new Set(["SPAN", "B", "I", "EM", "STRONG", "SMALL", "BR", "P", "DIV"]);
function clean(from: Element): Node[] {
  const out: Node[] = [];
  for (const child of from.childNodes) {
    if (child.nodeType === 3) out.push(document.createTextNode(asHeard(child.textContent ?? "")));
    else if (child instanceof Element && ALLOWED.has(child.tagName)) {
      const copy = document.createElement(child.tagName);
      if (child.className) copy.className = child.className;
      // What's still to be said takes its room on the line, unseen, as in the host's.
      if (child instanceof HTMLElement && child.style.visibility === "hidden") copy.style.visibility = "hidden";
      copy.append(...clean(child));
      out.push(copy);
    }
  }
  return out;
}
