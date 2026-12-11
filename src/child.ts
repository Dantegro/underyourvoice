import { MeshBuilder, Vector3, type AbstractMesh } from "./babylon";
import { isMotel, isStation } from "./site";
import * as motel from "./motelSpots";
import * as station from "./stationSpots";
import type { Ghost } from "./ghost";
import type { Thing } from "./guise";
import type { HideSpot } from "./hide";
import type { Room, RoomName } from "./house";
import { Runner, RUNS_AT } from "./runner";
import { shuffled, vary, the } from "./vary";
import type { Interactable, World } from "./world";

/** Under a sheet. They're solid, and nothing else is done with them. */
const SHEETS: { room: RoomName; at: [number, number, number]; solid: string }[] = [
  { room: "study", at: [-1.8, 0.45, 4.6], solid: "armchair" },
  { room: "bedroom", at: [-5.46, 0.8, 9.38], solid: "covered" },
  { room: "passage", at: [0.68, 0.8, 14.4], solid: "covered" },
  { room: "spare room", at: [-1.62, 0.8, 14.38], solid: "covered" },
];

/** A small heart, in beats a minute, hiding and once they've somebody's coat. */
const BPM = 126;
const BPM_HELD = 104;
const AFRAID_ADDS = 24;
/** How near they have to be to answer, and to come out, in metres as sound goes. */
const ANSWERS_WITHIN = 9;
const COMES_WITHIN = 4.5;
/** How near the player has to stand for them to hear a heart, for how long, and how long they'll wait for it. */
const HEARS_WITHIN = 1.6;
/** Seconds they stand there before being told to get down. */
const ASKS_DOWN_AFTER = 5;
const HEARS_FOR = 4;
const WAITS = 32;
/** How afraid they can be and still speak freely, and come out, and how afraid they have to be to run for it. */
const SPEAKS_BELOW = 0.75;
/** Seconds the player has to be hidden in their room before they whisper across, and how far off it has to be. */
const WHISPERS_AFTER = 8;
const WHISPERS_CLEAR = 7;
const COMES_BELOW = 0.6;
const RUNS_ABOVE = 0.9;
/** Per second: how fast it passes, and how fast it comes with the ghost near, and how near that is. */
const CALMS = 0.022;
const DREADS = 0.2;
const DREADS_WITHIN = 3.2;
/** What a noise adds, right beside them, how loud it has to be, and how far off it's nothing. */
const NOISE = 0.3;
const LOUD = 0.4;
const NOISE_WITHIN = 7;
const FLASHED = 0.35;
const TOUCHED = 0.12;
const TALKED_TO = 0.15;
/** Seconds between one time they run and the next, and that they keep still for when they're told to. */
const RUNS_AGAIN = 50;
/** Seconds between tries at a door that's held shut against them. */
const TRIES_EVERY = 1.6;
const STAYS_FOR = 120;
/** How often they say so, once it has used the player's words. */
const DOUBTS = 0.6;
/** Seconds between one small sound and the next, how far off it's made at all, and how often it's noted. */
const STIRS = [24, 60];
const STIRS_WITHIN = 11;
const NOTED = 0.8;
/** Metres a second, and to a step. */
const STEP = 0.42;
/** How far behind them they keep, with hold of their coat, and how long they can keep up with somebody running. */
const BEHIND = 0.7;
const KEEPS_UP = 0.8;
/** How near the ghost can show itself before they let go. */
const LETS_GO = 8;
/** How much a second set of feet gives the player away to something looking, per second, right beside it, and from how far off. */
const GIVES_AWAY = 0.05;
const GIVES_AWAY_WITHIN = 6;
const STEP_NOISE = 0.05;
/** How far they can be spun round before they let go, in radians, over about how many seconds, and how long they've to get a hold first. */
const SPUN = 2;
const SPINS_FOR = 0.35;
const GETS_HOLD = 2.5;
/** How far their breathing moves what's over them, how often, calm and afraid, and times a second it's moved. */
const BREATHES = 0.02;
const BREATHS = [2, 4.4];
const MOVES_EVERY = 0.05;
/** How far off that's worth doing. */
const MOVES_WITHIN = 6.5;
/** Pulling away from a hand. */
const FLINCHES = 0.085;
const FLINCH_FADES = 2.2;
/** Going through a doorway they can be seen: how near one, and for how long. Never close to, or in the light. */
const BY_DOORWAY = 1.15;
const SHOWN_FOR = 0.5;
const SHOWN_FROM = 2.4;

const between = ([min, max]: number[]) => min + Math.random() * (max - min);

/** Only where it is does anybody speak of it. */
const isWithIt = ({ reading }: World) => !reading.isDone;

/** What's said to somebody calling. The ghost has heard it, and says the same. */
export function answers(world: World) {
  const any = ["In here.", "Are you real police?", "I'm in the dark. I'm not crying.", "Was that you, walking?"];
  return isWithIt(world) ? [...any, "Is it gone?", "Don't shout. It likes to know where you are.", "Are you the one that walks, or the other one?"] : any;
}

/** Somewhere a child could get into and not be seen. */
interface Place {
  room: Room;
  /** Where their mouth is. */
  at: Vector3;
  /** Where they come out. */
  front: Vector3;
  /** As in "there's somebody under the sheet". */
  where: string;
  spot?: HideSpot;
  /** The cover over them, which moves when they do. */
  cover?: Thing;
}

/** A sheet over something, to put a hand to. */
export class Sheet implements Interactable {
  constructor(
    private world: World,
    readonly mesh: AbstractMesh,
    readonly room: Room,
    readonly at: Vector3,
  ) {}

  /** There's somebody under it. */
  isTaken = () => false;

  label() {
    return "Touch the sheet";
  }

  interact() {
    this.world.audio.swish(this.at);
    this.world.makeNoise(this.at, 0.08);
    this.world.motelCase?.look(this, false);
    this.isTaken();
  }
}

/** The covers that could have somebody under them. There in every house, whoever's in it. */
export function buildSheets(world: World) {
  return (isMotel ? motel.SHEETS : isStation ? station.SHEETS : SHEETS).flatMap(({ room: name, at: [x, y, z], solid }) => {
    const room = world.roomNamed(name);
    // All of what's under it: a chair is solid in pieces, seat, back and arms.
    const bodies = world.house.solids
      .filter((m) => m.name === solid)
      .map((m) => m.getBoundingInfo().boundingBox)
      .filter(({ centerWorld }) => Math.hypot(centerWorld.x - x, centerWorld.z - z) < 0.5);
    if (!room || bodies.length === 0) return [];
    const min = bodies.reduce((a, b) => Vector3.Minimize(a, b.minimumWorld), bodies[0].minimumWorld);
    const max = bodies.reduce((a, b) => Vector3.Maximize(a, b.maximumWorld), bodies[0].maximumWorld);
    // A little bigger than what's under it, or that's what would be aimed at. Anything lying on it is inside: aiming lets that
    // come first (`Player.itemNear`).
    const mesh = MeshBuilder.CreateBox("sheet", { width: max.x - min.x + 0.12, height: max.y - min.y + 0.06, depth: max.z - min.z + 0.12 }, world.scene);
    mesh.position.copyFrom(min.add(max).scale(0.5));
    mesh.visibility = 0;
    // Never drawn, so nothing else works out where it is, and aiming skips what isn't near the ray.
    mesh.computeWorldMatrix(true);
    const sheet = new Sheet(world, mesh, room, new Vector3(x, y, z));
    world.player.knowOf(sheet);
    return [sheet];
  });
}

/**
 * Somebody alive in the house: a child, hiding. Heard and never seen, and the only thing in there with a heart besides the player.
 * They've heard what else is in there use other people's voices, so a voice isn't enough for them either.
 */
export class Child {
  readonly position = new Vector3();
  /** 0..1 */
  fear = 0.35;
  state: "hidden" | "asking" | "running" | "following" = "hidden";
  /** The player has brought them out. */
  isOut = false;
  private place: Place;
  private readonly places: Place[];
  private path: Vector3[] = [];
  private stepped = 0;
  private nextStir = between(STIRS);
  private nextRun = 0;
  private triedAt = -Infinity;
  private staysUntil = 0;
  private asksUntil = 0;
  private hasAskedDown = false;
  /** When they were last down where it could reach them. */
  private feltAt = -Infinity;
  /** Seconds of the player's heart they've had. */
  private heard = 0;
  private hasComplained = false;
  private hasWhispered = false;
  private hasNotedRun = false;
  private ranFor = 0;
  private holdsFrom = 0;
  private readonly spin = new Spin();
  private flinch = 0;
  private breath = 0;
  private nextMove = 0;
  private shownFor = 0;
  private hasNotedShape = false;
  private heading = 0;
  readonly runner: Runner;

  constructor(
    private world: World,
    private ghost: Ghost,
    sheets: Sheet[],
  ) {
    this.places = [
      ...world.hides.map((spot): Place => ({ room: spot.room, at: new Vector3(spot.eye.x, Math.min(spot.eye.y, 0.8), spot.eye.z), front: spot.front, where: spot.place.where, spot })),
      ...sheets.map(({ room, at }): Place => ({ room, at, front: clearBy(room, at), where: "under the sheet" })),
    ];
    for (const spot of world.hides) {
      const isGhosts = spot.isTaken;
      spot.isTaken = (isGettingIn) => this.touched(spot.eye) || isGhosts(isGettingIn);
    }
    for (const sheet of sheets) sheet.isTaken = () => this.touched(sheet.at);
    for (const place of this.places) {
      const far = (t: Thing) => Math.hypot(t.at.x - place.at.x, t.at.z - place.at.z);
      if (place.spot && place.spot.kind !== "coats") continue;
      place.cover = world.guises.things.filter((t) => t.room === place.room && far(t) < 0.8).sort((a, b) => far(a) - far(b))[0];
    }
    this.runner = new Runner(world);
    this.place = shuffled(this.places)[0];
    // In the motel they start the night where they've been sleeping (`MotelCase.camp`), if there's somewhere to be in it.
    const camp = world.motelCase?.camp;
    this.place = this.places.find((p) => camp && p.room === camp && p.spot) ?? this.place;
    this.position.copyFrom(this.place.at);
    world.onNoise.add(({ at, loudness }) => this.hear(at, loudness));
  }

  get isFollowing() {
    return this.state === "following";
  }

  private get isHiding() {
    return !this.isOut && (this.state === "hidden" || this.state === "asking");
  }

  get room() {
    return this.world.roomAt(this.position);
  }

  get bpm() {
    return this.isFollowing ? BPM_HELD : BPM + AFRAID_ADDS * this.fear;
  }

  /** As sound goes. */
  get distance() {
    return this.world.audio.tracePath(this.position).distance;
  }

  /** As in "in the wardrobe". */
  get where() {
    return this.place.where;
  }

  isIn(spot: HideSpot) {
    return this.isHiding && this.place.spot === spot;
  }

  /** That's what they're under. */
  isUnder(thing: Thing) {
    return this.isHiding && this.place.cover === thing;
  }

  /** How much they give the player away to something looking for them, per second. */
  exposure(distance: number) {
    return this.isFollowing ? GIVES_AWAY * Math.max(0, 1 - distance / GIVES_AWAY_WITHIN) : 0;
  }

  /** A flash went off in this room. */
  flashed(room: Room | null) {
    if (this.room === room) this.fear = Math.min(1, this.fear + FLASHED);
  }

  // ---- Being spoken to ----

  /** They're down by them and it has hold of the front of their jacket, an ear to their chest (`grip.ts`). */
  get isFeeling() {
    return this.state === "asking" && this.world.clock.time - this.feltAt < 0.3;
  }

  /** Near enough to make something of it. */
  get isListening() {
    return !this.isOut && this.state !== "running" && this.distance < ANSWERS_WITHIN;
  }

  /** "Police. Is anybody there?" */
  answer() {
    if (this.isFollowing) return this.say("here", ["I'm here. I've still got you.", "I'm behind you."]);
    if (this.fear > SPEAKS_BELOW) return this.hush();
    this.calm();
    if (this.world.calling.isEchoed && Math.random() < DOUBTS) return this.say("doubts", ["You said that before. From the other room.", "That's what it said.", "You already asked me. I was good. I didn't answer."]);
    this.say("answers", answers(this.world));
  }

  /** "Come out. You're safe." */
  come() {
    if (this.isFollowing) return this.say("out", ["I am out.", "Don't stop, then."]);
    const isNear = this.room === this.world.player.room && this.distance < COMES_WITHIN;
    if (this.fear > SPEAKS_BELOW) return this.hush();
    if (!isNear) return this.say("wont", ["No. You come here.", "I don't know where you are. It sounds like everywhere."], ["I can't. It's in between."]);
    if (this.fear > COMES_BELOW) {
      this.calm();
      return this.say("afraid", ["Not yet. Not yet.", "Shh.", "I heard something."], ["It's still here."]);
    }
    this.state = "asking";
    this.heard = 0;
    this.hasComplained = this.hasAskedDown = false;
    this.asksUntil = this.world.clock.time + WAITS;
    // What they found out for themselves, said as a child would: never the rule dispatch goes by (2026-12-09).
    this.say("asks", ["You could be anybody. Get down here by me, and keep still. I want to listen to you.", "I won't come out for a voice. Crouch down close, and let me put my ear on you."], ["It talks like people. Get down by me and keep still. I want to hear if you're a real one.", "Crouch down and don't talk. The other one's quiet inside. I listened."]);
  }

  /** "Stay where you are." */
  stay() {
    this.staysUntil = this.world.clock.time + STAYS_FOR;
    if (this.isFollowing) {
      this.letGo();
      return this.say("waits", ["You'll come back. Say you'll come back.", "I'll count. I'll count slow."]);
    }
    this.state = "hidden";
    if (this.fear > SPEAKS_BELOW) return this.hush();
    this.calm();
    this.say("stays", ["I wasn't going to move.", "Okay.", "I'm good at that."]);
  }

  /** `ofIt` is what they'd only say with it in the house. */
  private say(key: string, lines: string[], ofIt: string[] = []) {
    this.world.calling.voice(vary(`child ${key}`, isWithIt(this.world) ? [...lines, ...ofIt] : lines), this.mouth, true);
  }

  private calm() {
    this.fear = Math.max(0, this.fear - TALKED_TO);
  }

  private get mouth() {
    return new Vector3(this.position.x, this.isFollowing ? 1 : Math.max(0.2, this.position.y), this.position.z);
  }

  /** Too afraid to answer, but not to tell them to be quiet. A sniff alone, every time, sounded like nobody was there. */
  private hush() {
    this.say("hush", ["Be quiet. Please be quiet.", "Not now. Don't talk.", "Stop talking. Please."], ["It's here. It's right here.", "It's listening. Don't."]);
  }

  /** A hand on what they're in or under. */
  private touched(at: Vector3) {
    const { place } = this;
    if (!this.isHiding || (place.spot?.eye ?? place.at) !== at) return false;
    const { audio, clock, heart, notebook } = this.world;
    const { mouth } = this;
    audio.sniff(mouth);
    clock.after(0.25, () => audio.rock(mouth, 0.35));
    this.fear = Math.max(this.fear, Math.min(0.85, this.fear + TOUCHED));
    this.flinch = 1;
    heart.frighten(0.35);
    const { where } = place;
    const text = vary("note child found", [`There's somebody ${where}. They pulled away. It was warm`, `Somebody's ${where}, holding very still`, `I put my hand out, and somebody ${where} breathed in`]);
    notebook.addOnceOver({ text, kind: "voice", room: place.room.name, weight: 2.5 }, { after: 0.8 });
    return true;
  }

  // ---- What they do ----

  update(dt: number) {
    const { clock, player, walkie } = this.world;
    if (this.isOut || player.enteredAt === null) return;
    this.feel(dt);
    this.moveCover(dt);
    if (this.state !== "running" || walkie.isSignedOff) this.runner.update(dt, null);
    // The log's closed, and nothing more is noted. Running, they've got where they were going, or they'd stop in the middle of a room.
    if (walkie.isSignedOff) {
      if (this.state === "running") this.arrive();
      return;
    }
    if (this.isFollowing) return this.follow(dt);
    if (this.state === "running") return this.run(dt);
    if (this.state === "asking") return this.listen(dt);
    if (this.fear > RUNS_ABOVE && clock.time > Math.max(this.nextRun, this.staysUntil) && player.room !== this.room) return this.bolt();
    this.whisperToHidden();
    this.stir(dt);
  }

  /**
   * With the player hidden in the same room, quiet, and it well off, they whisper across once: hiding too, and, as they only
   * speak of it where it is, where it goes when the house is quiet. Somebody who hides learns things (2026-11-29).
   */
  private whisperToHidden() {
    const { player, past } = this.world;
    const { hiding } = player;
    if (this.hasWhispered || !hiding?.isIn || hiding.age < WHISPERS_AFTER || player.room !== this.room || this.fear > SPEAKS_BELOW) return;
    if (this.ghost.room === this.room || this.ghost.playerDistance < WHISPERS_CLEAR) return;
    this.hasWhispered = true;
    const { name } = past.place;
    this.say("hidden too", ["Are you hiding too? Shh.", "I hide here too. It doesn't look here much."], [`It goes to ${the(name)} when it's quiet. It always goes there.`, `When it thinks nobody's here, it goes and stands in ${the(name)}.`]);
  }

  private feel(dt: number) {
    const { ghost } = this;
    const distance = Math.hypot(ghost.position.x - this.position.x, ghost.position.z - this.position.z);
    const dread = !ghost.isAtRest && ghost.room === this.room && distance < DREADS_WITHIN && !this.isFollowing ? DREADS : 0;
    this.fear = Math.min(1, Math.max(0, this.fear + (dread - CALMS) * dt));
  }

  /** What's over them goes in and out with their breath, unless they're holding it. */
  private moveCover(dt: number) {
    const { clock, player } = this.world;
    this.flinch *= Math.exp(-FLINCH_FADES * dt);
    for (const { cover } of this.places) if (cover && (cover !== this.place.cover || !this.isHiding)) cover.swell(0);
    const { cover } = this.place;
    // Moving it has every shadow it's in drawn again.
    if (!cover || !this.isHiding || clock.time < this.nextMove || Vector3.Distance(player.position, this.position) > MOVES_WITHIN) return;
    this.nextMove = clock.time + MOVES_EVERY;
    this.breath += MOVES_EVERY * (BREATHS[0] + (BREATHS[1] - BREATHS[0]) * this.fear);
    const deep = this.fear > SPEAKS_BELOW ? 0 : BREATHES * (0.5 + 0.5 * Math.sin(this.breath));
    cover.swell(this.flinch < 0.02 ? deep : deep - FLINCHES * this.flinch * Math.cos(this.flinch * 9));
  }

  private hear(at: Vector3, loudness: number) {
    if (loudness < LOUD || this.isOut) return;
    this.fear = Math.min(1, this.fear + NOISE * loudness * Math.max(0, 1 - Vector3.Distance(at, this.position) / NOISE_WITHIN));
  }

  /** They go by a heart too. It has to be near, and still, and not frightened. */
  private listen(dt: number) {
    const { clock, heart, player, walkie } = this.world;
    const { at, front, room } = this.place;
    const isBy = (p: Vector3) => Math.hypot(player.position.x - p.x, player.position.z - p.z) < HEARS_WITHIN;
    const isThere = player.room === room && (isBy(at) || isBy(front));
    if (clock.time > this.asksUntil || player.room !== room || player.hiding || this.fear > SPEAKS_BELOW) {
      this.state = "hidden";
      return;
    }
    // Down by them, where an ear reaches a chest (2026-12-08): from across the room nobody hears a heart.
    const isDown = isThere && player.isCrouched;
    if (isDown) this.feltAt = clock.time;
    if (isThere && !isDown && heart.isStill && !this.hasAskedDown && clock.time > this.asksUntil - WAITS + ASKS_DOWN_AFTER) {
      this.hasAskedDown = true;
      this.say("get down", ["I can't reach. Get down here.", "Lower. I can't hear it from there."]);
    }
    this.heard = isDown && heart.isStill && !heart.isScared ? this.heard + dt : Math.max(0, this.heard - 0.5 * dt);
    if (isThere && heart.isScared && !this.hasComplained) {
      this.hasComplained = true;
      this.say("too fast", ["It's going too fast. Is something behind you?", "That's running. Are you running?"]);
    }
    if (this.heard >= HEARS_FOR && walkie.isFree) this.join();
  }

  private join() {
    const { audio, calling, heart } = this.world;
    this.state = "following";
    this.fear = 0.2;
    this.ranFor = this.stepped = 0;
    this.holdsFrom = this.world.clock.time + GETS_HOLD;
    audio.swish(this.position);
    this.position.copyFrom(behind(this.world));
    this.say("joins", ["There it is. All right. Don't turn round, or I'll let go.", "That's a real one. I've got your coat. Don't spin round."], ["That's you. It can't do that one. It tried."]);
    heart.frighten(0.1);
    calling.noteHand();
  }

  private follow(dt: number) {
    const { audio, clock, heart, lost, player } = this.world;
    const isSpun = this.spin.update(dt, player.camera.rotation.y) && clock.time > this.holdsFrom;
    const { x, z } = this.position;
    // However they turn, it's behind them.
    Vector3.LerpToRef(this.position, behind(this.world), 1 - Math.exp(-7 * dt), this.position);
    this.stepped += Math.min(STEP, Math.hypot(this.position.x - x, this.position.z - z));
    if (this.stepped >= STEP) {
      this.stepped = 0;
      audio.smallStep(this.position);
      this.world.makeNoise(this.position, STEP_NOISE);
    }
    this.ranFor = heart.isRunning ? this.ranFor + dt : Math.max(0, this.ranFor - dt);
    const isSeen = this.ghost.manifested && this.ghost.playerDistance < LETS_GO && player.canSee(this.ghost.head);
    if (!lost.isOn && !isSeen && !player.hiding && !isSpun && this.ranFor < KEEPS_UP) return;
    this.fear = isSeen || lost.isOn ? 0.8 : 0.45;
    this.letGo();
  }

  private letGo() {
    const { notebook, player } = this.world;
    notebook.addOnceOver({ text: vary("note let go", ["The hand let go", "They've let go of my coat", "There's nobody holding on any more"]), kind: "hand", room: player.room.name, weight: Infinity }, { after: 0.3 });
    const far = (p: Place) => Vector3.Distance(p.front, this.position) + (p.room === this.room ? 0 : 4);
    this.goTo([...this.free].sort((a, b) => far(a) - far(b))[0]);
  }

  /** Off to somewhere else, as fast as they can. */
  private bolt() {
    this.nextRun = this.world.clock.time + RUNS_AGAIN;
    const [to] = shuffled(this.free.filter((p) => p.room !== this.place.room));
    if (to) this.goTo(to);
  }

  private get free() {
    const { hiding } = this.world.player;
    return this.places.filter((p) => !hiding || p.spot !== hiding.spot);
  }

  private goTo(place: Place) {
    const { house } = this.world;
    const from = this.room;
    this.state = "running";
    this.place = place;
    this.stepped = 0;
    this.hasNotedRun = this.hasNotedShape = false;
    this.shownFor = 0;
    // Through the fewest doorways. What's added while it's gone through is gone through too.
    const ways = new Map<Room, Vector3[]>([[from, []]]);
    for (const [room, way] of ways) {
      for (const { rooms, point } of house.links) {
        if (!rooms.includes(room)) continue;
        const next = rooms[0] === room ? rooms[1] : rooms[0];
        if (!ways.has(next)) ways.set(next, [...way, point]);
      }
    }
    this.position.y = 0;
    this.path = [...(ways.get(place.room) ?? []), place.front].map((p) => new Vector3(p.x, 0, p.z));
  }

  /** Heard, and hardly seen: through a doorway, in the dark. Anywhere else that they'd be looked at, they've got there. */
  private run(dt: number) {
    const { audio, doors, notebook, player } = this.world;
    // The player has got there first.
    if (player.hiding && this.place.spot === player.hiding.spot) this.goTo(shuffled(this.free)[0]);
    const at = new Vector3(this.position.x, 0.7, this.position.z);
    const [next] = this.path;
    const isSeen = player.canSee(at);
    const isShown = isSeen && this.canBeShown(at);
    if (isShown) this.shownFor += dt;
    this.runner.update(dt, isShown ? { position: this.position, heading: this.heading } : null);
    if (isShown && this.shownFor > 0.2) this.noteShape();
    if (!next || (isSeen && !isShown)) return this.arrive();
    // A door held shut is in the way: they try it, and wait for it to give.
    const held = doors.find((d) => d.isHeld && !d.isOpen && Math.hypot(d.center.x - next.x, d.center.z - next.z) < 0.8 && Math.hypot(d.center.x - this.position.x, d.center.z - this.position.z) < 0.8);
    if (held) {
      if (this.world.clock.time > this.triedAt + TRIES_EVERY) {
        this.triedAt = this.world.clock.time;
        audio.rattle(held.center);
      }
      return;
    }
    const to = next.subtract(this.position);
    const far = to.length();
    const step = Math.min(far, RUNS_AT * dt);
    if (far > 0.001) {
      this.position.addInPlace(to.scale(step / far));
      this.heading = Math.atan2(to.x, to.z);
    }
    if (far - step < 0.01) this.path.shift();
    const door = doors.find((d) => !d.isOpen && !d.isHeld && Math.hypot(d.center.x - this.position.x, d.center.z - this.position.z) < 0.8);
    if (door && !player.canSee(door.center)) door.fling(0.15);
    this.stepped += step;
    if (this.stepped < STEP) return;
    this.stepped = 0;
    audio.smallStep(this.position);
    if (this.hasNotedRun || !this.world.canHear(this.position, SMALL_SOUND, false)) return;
    this.hasNotedRun = true;
    const text = vary("note small steps", ["Running feet. Small ones", "Somebody small ran, in the dark", "Little feet, running, and then nothing"]);
    notebook.addOnceOver({ text, kind: "voice", room: this.room.name, weight: 1.5 }, { done: () => this.state !== "running", after: 0.5 });
  }

  /** In where they were running to. */
  private arrive() {
    this.position.copyFrom(this.place.at);
    this.state = "hidden";
    this.path = [];
    this.nextStir = between(STIRS);
    this.world.audio.swish(this.position);
  }

  /** By a doorway, too dark to be made out, and not for long. */
  private canBeShown(at: Vector3) {
    const { house, player } = this.world;
    if (this.shownFor > SHOWN_FOR || Vector3.Distance(at, player.position) < SHOWN_FROM || this.room.lit || player.isLighting(at)) return false;
    return house.links.some(({ point }) => Math.hypot(point.x - at.x, point.z - at.z) < BY_DOORWAY);
  }

  private noteShape() {
    if (this.hasNotedShape) return;
    this.hasNotedShape = true;
    const text = vary("note shape", ["Somebody small went through the doorway", "Something low went past the door. A child, or the size of one", "Saw somebody run. They only came up to my chest"]);
    this.world.notebook.addOnceOver({ text, kind: "voice", room: this.room.name, weight: 2 }, { done: () => this.state !== "running", after: 0.4 });
    this.world.heart.frighten(0.25);
  }

  /** Nobody can keep still for ever. */
  private stir(dt: number) {
    const { clock, player } = this.world;
    if (this.fear > SPEAKS_BELOW || clock.time < this.staysUntil || player.isOut) return;
    this.nextStir -= dt;
    if (this.nextStir > 0) return;
    this.nextStir = between(STIRS);
    if (this.distance > STIRS_WITHIN) return;
    const text = makeSmallSound(this.world, this.mouth);
    if (!text || Math.random() > NOTED || !this.world.canHear(this.mouth, SMALL_SOUND, false)) return;
    this.world.notebook.addOnceOver({ text, kind: "voice", room: this.room.name, weight: 1.2 }, { after: 0.8 });
    this.world.heart.startle(0.1, this.mouth, 0.1, false);
  }
}

/** Being turned round, faster than anybody holding on could follow. */
export class Spin {
  private last: number | null = null;
  private turned = 0;

  /** True while it's too fast. */
  update(dt: number, yaw: number) {
    const by = this.last === null ? 0 : yaw - this.last;
    this.last = yaw;
    this.turned = (this.turned + Math.atan2(Math.sin(by), Math.cos(by))) * Math.exp(-dt / SPINS_FOR);
    return Math.abs(this.turned) > SPUN;
  }
}

/**
 * How well one carries, sniff, sob, shifting or small running feet: as far as they really are heard, about 4.5 m in a quiet
 * room (measured, 2026-11-29). At 0.75 they were noted from 7.5 m, where they were already under the house's own sound.
 */
export const SMALL_SOUND = 0.7;

/** Somebody small being somewhere, and how it's noted, if it's anything to note. The ghost makes the same ones. */
export function makeSmallSound({ audio }: World, at: Vector3) {
  const roll = Math.random();
  if (roll < 0.3) {
    audio.rock(at, 0.3);
    return null;
  }
  if (roll < 0.65) {
    audio.sniff(at);
    return vary("note sniff", ["Somebody sniffed", "Heard somebody breathe in, through their nose", "A sniff. Not mine"]);
  }
  audio.whimper(at);
  return vary("note whimper", ["Somebody's crying, and trying not to", "Heard a child, I think. Just the one sound", "Somebody small made a noise, and stopped"]);
}

/** Where somebody with hold of their coat would be. With their back to a wall, not in it or the next room. */
export function behind(world: World) {
  const { forward, position, room } = world.player;
  const level = Math.max(0.01, Math.hypot(forward.x, forward.z));
  const at = new Vector3(position.x - (forward.x / level) * BEHIND, 0, position.z - (forward.z / level) * BEHIND);
  if (!world.isIndoors(position)) return at;
  return at.set(Math.min(room.maxX, Math.max(room.minX, at.x)), 0, Math.min(room.maxZ, Math.max(room.minZ, at.z)));
}

/** The nearest floor to it that can be stood on. */
function clearBy(room: Room, at: Vector3) {
  for (let far = 0.5; far < 1.6; far += 0.15) {
    for (let i = 0; i < 12; i++) {
      const p = new Vector3(at.x + Math.sin((i * Math.PI) / 6) * far, 0, at.z + Math.cos((i * Math.PI) / 6) * far);
      if (room.isClear(p, 0.25)) return p;
    }
  }
  return room.randomPoint();
}
