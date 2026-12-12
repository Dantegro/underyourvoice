import { Vector3 } from "./babylon";
import { rewrite, written, type Written } from "./scrawl";
import { PLACE } from "./site";
import { asked, caseNumber, KEPT_VERSION as VERSION, keptCase, progress } from "./caseNumber";
import { MINUTE } from "./clock";
import { EndDoor } from "./endRoom";
import type { UnitDoor } from "./unitDoors";
import type { MotelCase } from "./motelCase";
import type { Records } from "./records";
import type { Fuses } from "./fuses";
import type { Pumps } from "./pumps";
import type { Welfare } from "./welfare";
import type { Ghost } from "./ghost";
import type { Pictures } from "./pictures";
import type { Hints } from "./hints";
import { Hiding } from "./hide";
import { keepCounts, restoreCounts } from "./ghostActions";
import { keepGags, restoreGags } from "./gags";
import type { RoomName } from "./house";
import type { Entry } from "./notebook";
import type { Standing } from "./statement";
import { forget, recall, remember } from "./storage";
import { Stethoscope } from "./stethoscope";
import { imitationNamed } from "./tape";
import { together } from "./together";
import type { World } from "./world";
import { the } from "./vary";

const STORED = "visit";
/** Seconds of play between one keeping and the next. */
const EVERY = 5;
/** Seconds after they come round that it's looking for them again, if it was when they left. */
const STILL_LOOKING = [14, 22];

/**
 * A visit left in the middle: the window shut, the game quit, the machine gone off. What had been established is kept, and
 * going back in takes it up from there: the night's clock, where they were, how far the house has hold of them and what it
 * has taken, everything on their log and what's become of each line, which lamps were on and which doors open, what they'd
 * read and found. What was only going on at that moment isn't: where the ghost was and what it was in the middle of, what
 * lay about loose, what dispatch was saying. They come round on the floor where they were (`LostTime.comeBack`), which the
 * house already does to them, so nothing has to be explained. Leaving while it was looking for them is no way out: it's
 * looking again within seconds of their coming round.
 *
 * Not kept once the visit's end has begun (the reading, somebody alive brought out, it leaving as them): quitting then files
 * nothing, as quitting always did. Not playing together: the house is the host's and goes on without whoever left.
 */
export interface KeptVisit {
  version: number;
  case: number;
  /** What the address asked for besides the case (the weather, how many rooms), which makes another house. */
  asked: string;
  clock: ReturnType<World["clock"]["keep"]>;
  enteredAt: number;
  at: [number, number, number];
  yaw: number;
  room: RoomName;
  flashlightOn: boolean;
  radioOff: boolean;
  wasLooking: boolean;
  hold: ReturnType<World["hold"]["keep"]>;
  /** How much of the shift was left. Not in visits kept before 2026-12-08, which get a whole one. */
  shift?: ReturnType<World["shift"]["keep"]>;
  taken: ReturnType<World["taken"]["keep"]>;
  testimony: ReturnType<World["testimony"]["keep"]>;
  log: ReturnType<World["log"]["keep"]>;
  claim: ReturnType<World["claim"]["keep"]>;
  notes: Entry[];
  found: number;
  agitation: number;
  /** Times it has taken hold of them from where it was hidden (`den.ts`). Not in visits kept before 2026-12-08. */
  touches?: number;
  /** Times it has touched them from behind or where they hid (`touch`). */
  felt?: number;
  /** Null if it never has: JSON has no -Infinity. */
  touchedAt?: number | null;
  dens?: number;
  /** How much of that night had been heard (`thatNight.ts`). */
  relived?: number;
  longing: number;
  /** A lamp it had killed isn't kept dead: what brings it back (`revive` in `ghostActions.ts`) goes with the visit. */
  rooms: Partial<Record<RoomName, { lit: boolean }>>;
  doors: boolean[];
  /** Calling out has already ended a search this visit. */
  turned?: boolean;
  /** The motel's key with no number: off the board, and the door at the end unlocked with it (`endRoom.ts`). */
  endKey?: { taken: boolean; unlocked: boolean; keyIn?: boolean };
  /** The card on each unit's door (`unitDoors.ts`), and whether the end room's set, left on, was switched off. */
  cards?: { out: boolean; face: UnitDoor["showing"]; theirs: boolean; chained?: boolean; renumbered?: boolean }[];
  /** The motel's sheet of rooms called clear, and the names run (`motelCase.ts`). */
  motelCase?: ReturnType<MotelCase["keep"]>;
  /** The house's names run (`records.ts`). */
  records?: ReturnType<Records["keep"]>;
  /** Which fuses are out, and what was lit on them (`fuses.ts`). */
  fuses?: ReturnType<Fuses["keep"]>;
  /** What the garage's pump dials say (`pumps.ts`). */
  pumps?: ReturnType<Pumps["keep"]>;
  /** Whether the drain in the garage's pit is open (`garageFinds.ts`). */
  drain?: boolean;
  /** The house's welfare check: what they've asked and said (`welfare.ts`). */
  welfare?: ReturnType<Welfare["keep"]>;
  /** How often the reading has gone wrong, and when it's offered again (`reading.ts`). */
  reading?: ReturnType<World["reading"]["keep"]>;
  endSetOff?: boolean;
  finds: number[];
  /** What answered when they called out, and what the recorder had on it, as the case file lists them. Not in older ones. */
  voices?: { time: number; text: string }[];
  recorded?: string[];
  /** How well it knows each place to hide (`HideSpot.known`), in the order they're made. */
  hides?: number[];
  keepsakes: boolean[];
  /** Times their legs have gone (`Collapse.falls`), which only so many may in a visit. */
  falls?: number;
  /** What the house was built from besides the case and the statement: the record as it stood (`progress`). */
  progress?: string;
  /** The statement as it stood when the house was built (`Statement.asBuilt`): a line struck since is gone from what's saved. */
  built?: Standing[];
  /** The ghost's own counts for the visit (`ghostActions.ts`), which cap it per visit. */
  counts?: Record<string, number>;
  /** Which gag visit this was, and what's happened in it (`gags.ts`). */
  gags?: ReturnType<typeof keepGags>;
  /** What dispatch had come to believe and promised (`walkie.ts`, `dispatch.ts`). */
  walkie?: ReturnType<World["walkie"]["keep"]>;
  /** Writing found added to each paper on reading it again, by the paper's place in `finds.all`. */
  added?: [number, string][];
  /** The stethoscope had been brought out for them (`stethoscope.ts`). */
  stethoscope?: boolean;
  /** Times it has called them out as dispatch (`lure`), which only so many may in a visit. */
  lures?: number;
  /** Shots left in the flash camera. */
  shots?: number;
  /** Fuses it had pulled, put back or not. */
  fusePulls?: number;
  /** What it had written on the walls, where, and in what hand (`scrawl.ts`). */
  written?: Written[];
  /** The garage's cold room door shut on them, by its place in the doors, and the goes the release has still to take. */
  latch?: { door: number; room: RoomName; tries: number };
  /** How much more had come up where it happened (`seep.ts`). */
  seep?: number;
  /** What the ghost had settled on and used up (`ghost.keepWays`), the pictures it had changed, and the flashlight's stutters. */
  ways?: ReturnType<Ghost["keepWays"]>;
  pictures?: Pictures["changes"];
  stutters?: number;
  /** The hints that had come up or been found out in it. */
  hints?: string[];
}

/**
 * What the house was built from besides the case (`progress`), as it was before this visit changed any of it. A visit played
 * together in between changes it, and a visit kept from before isn't that house.
 */
const builtFrom = progress();

/** The visit they left, if it was in this house and this game can take it up. */
export function keptVisit(): KeptVisit | null {
  const kept = recall<Partial<KeptVisit>>(STORED, {});
  return keptCase() === caseNumber && together.role === "solo" && (kept.progress === undefined || kept.progress === builtFrom) ? (kept as KeptVisit) : null;
}

export const forgetVisit = () => forget(STORED);

/** For the title: that they're still on a call, and when and where they left it. */
export function leftAs({ clock, room }: KeptVisit) {
  const minutes = Math.floor(clock.began + clock.time / MINUTE) + clock.skips.reduce((sum, s) => sum + s.minutes, 0);
  return ["Unit 12. Still on a call.", `${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, "0")}. You were in ${the(room)}.`];
}

/** Metres around them that have to be clear of anything solid (less than their own 0.3, so a wall they stood by isn't in it), and how far to look for that, for coming round. */
const CLEAR = 0.2;
const SEEK = 3;
const SEEK_STEP = 0.25;

/**
 * Where to come round: where they were, or the nearest floor there that's clear, when something solid is there now. The house a
 * case number builds can change between one game and the next, and they came round inside a bed and couldn't move.
 */
function clearOf(world: World, at: Vector3, room: ReturnType<World["roomNamed"]>) {
  // Low furniture's barriers too: standing in one is standing in the furniture.
  const { solids } = world.house;
  const isClear = (p: Vector3) =>
    [0.4, 1.2].every((y) =>
      [[0, 0], [CLEAR, 0], [-CLEAR, 0], [0, CLEAR], [0, -CLEAR]].every(([dx, dz]) => !solids.some((m) => m.getBoundingInfo().boundingBox.intersectsPoint(new Vector3(p.x + dx, y, p.z + dz)))),
    );
  if (isClear(at) || !room) return at;
  const inside = (p: Vector3) => p.x > room.minX + CLEAR && p.x < room.maxX - CLEAR && p.z > room.minZ + CLEAR && p.z < room.maxZ - CLEAR;
  for (let r = SEEK_STEP; r <= SEEK; r += SEEK_STEP) {
    const steps = Math.ceil((2 * Math.PI * r) / SEEK_STEP);
    for (let i = 0; i < steps; i++) {
      const p = new Vector3(at.x + r * Math.cos((i / steps) * 2 * Math.PI), at.y, at.z + r * Math.sin((i / steps) * 2 * Math.PI));
      if (inside(p) && isClear(p)) return p;
    }
  }
  return at;
}

export class Keeping {
  /** The hints, whose count of visits already has this one in it (`hints.ts`). */
  hints: Hints | null = null;
  private next = EVERY;
  /** Nothing more is kept: the visit is over, or its end has begun. */
  private isOver = false;
  /** What's kept is this visit's: it was taken up, or kept from it. Another visit's (a guest's own, left alone) isn't let go. */
  private owns = false;
  /** Played together at some point: never kept, even once the line's gone and they're on their own (the host's own stays). */
  private wasTogether = false;

  constructor(
    private world: World,
    private ghost: Ghost,
  ) {}

  update(dt: number) {
    if (together.isTogether) this.wasTogether = true;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = EVERY;
    this.keep();
  }

  /** Quitting now would leave a visit to take up again. */
  get isKeeping() {
    const { claim, child, leading, player, reading, walkie } = this.world;
    if (this.isOver || this.wasTogether || together.isTogether || player.enteredAt === null) return false;
    return !(reading.isDone || child?.isOut || leading.hasFollowed || claim.state === "taken" || walkie.isSignedOff);
  }

  /**
   * What the quit prompt says of the visit, here and in the desktop app's own (`desktop/main.mjs`): it promised the place was
   * kept when it wasn't, playing together or once the end had begun.
   */
  quitWords() {
    if (this.isKeeping) return `The ${PLACE} keeps your place. You'll come round where you were.`;
    if (this.wasTogether || together.isTogether) return `Nothing is kept playing together. The ${PLACE} goes on without you.`;
    if (this.world.player.enteredAt === null) return "You haven't gone in yet. Nothing of this call is kept.";
    return "It's nearly over. Quit now and nothing of tonight is kept or filed.";
  }

  /** The visit is over, or they've walked away from it. */
  end() {
    this.isOver = true;
    if (this.owns) forgetVisit();
  }

  keep() {
    const { world, ghost } = this;
    const { claim, clock, child, leading, lost, player, reading, walkie } = world;
    if (together.isTogether) this.wasTogether = true;
    if (this.isOver || this.wasTogether || player.enteredAt === null) return;
    // Its end has begun, and that's not taken up again halfway.
    if (reading.isDone || child?.isOut || leading.hasFollowed || claim.state === "taken" || walkie.isSignedOff) return this.end();
    // What may still come to nothing (a reading that goes wrong, a hand that lets go) only waits: ended here, the visit was
    // never kept again, and a quit an hour later lost all of it (2026-12-09). What's kept stays as it was before it began.
    if (reading.isOn || leading.isLeading) return;
    // Gone under, they're wherever it put them, which isn't yet where they'll come round.
    if (lost.isOn) return;
    // Hidden, they're where they got in from: the hiding place is inside what's in the way.
    // At a peephole, where they stood before putting their eye to it: the camera's in the door.
    const hiding = player.hiding instanceof Hiding ? player.hiding : player.peeping;
    const { x, y, z } = hiding?.from ?? player.position;
    const kept: KeptVisit = {
      version: VERSION,
      case: caseNumber,
      asked: asked(),
      clock: clock.keep(),
      enteredAt: player.enteredAt,
      at: [x, y, z],
      yaw: hiding?.fromYaw ?? player.camera.rotation.y,
      room: player.room.name,
      flashlightOn: player.flashlightOn,
      radioOff: walkie.isOff,
      wasLooking: ghost.search !== null || ghost.rhythm.isHushed || claim.isOpen,
      hold: world.hold.keep(),
      shift: world.shift.keep(),
      taken: world.taken.keep(),
      testimony: world.testimony.keep(),
      log: world.log.keep(),
      claim: claim.keep(),
      notes: world.notebook.entries,
      voices: world.calling.heard,
      hides: world.hides.map((h) => h.known),
      recorded: world.recorder.wordsHeard,
      found: lost.found,
      agitation: ghost.agitation,
      touches: ghost.touches,
      felt: ghost.felt,
      touchedAt: ghost.touchedAt,
      dens: ghost.dens,
      relived: world.person.relived,
      longing: ghost.longing,
      rooms: Object.fromEntries(world.rooms.map((r) => [r.name, { lit: r.lit }])),
      doors: world.doors.map((d) => d.isOpen),
      turned: world.calling.hasTurned,
      endKey: { taken: world.movers.bells.hasKey, unlocked: world.doors.some((d) => d instanceof EndDoor && !d.isLocked), keyIn: world.doors.some((d) => d instanceof EndDoor && d.hasKeyIn) },
      cards: world.unitDoors.map((u) => ({ out: u.isOut, face: u.showing, theirs: u.isTheirs, chained: u.isChained, renumbered: u.isRenumbered })),
      motelCase: world.motelCase?.keep(),
      records: world.records?.keep(),
      fuses: world.fuses?.keep(),
      pumps: world.pumps?.keep(),
      drain: world.drain?.keep(),
      welfare: world.welfare?.keep(),
      reading: reading.keep(),
      endSetOff: world.motel?.sets.some((s) => s.isLeftOn && !s.isOn) ?? false,
      finds: world.finds.found.map((f) => world.finds.all.indexOf(f)),
      keepsakes: world.keepsakes.all.map((k) => k.isFound),
      falls: player.collapse.falls,
      progress: builtFrom,
      built: [...world.statement.asBuilt],
      counts: keepCounts(),
      gags: keepGags(),
      added: world.finds.keepAdded(),
      walkie: walkie.keep(),
      stethoscope: world.items.some((i) => i instanceof Stethoscope && i.isOut),
      lures: ghost.lures,
      shots: world.camera.keep(),
      fusePulls: world.fuses?.pulls,
      written: [...written],
      latch: this.latchOf(),
      seep: world.seep.keep(),
      ways: ghost.keepWays(),
      pictures: world.pictures.changes,
      stutters: player.stutters,
      hints: this.hints?.keepTold(),
    };
    remember(STORED, kept);
    this.owns = true;
  }

  /** The door shut on them, if one is, as it can be kept. */
  private latchOf() {
    const door = this.world.doors.findIndex((d) => d.latch);
    const latch = door >= 0 ? this.world.doors[door].latch : null;
    return latch ? { door, room: latch.room.name, tries: latch.tries } : undefined;
  }

  /** Takes the visit up where it was left, as they go in. */
  restore(kept: KeptVisit) {
    const { world, ghost } = this;
    this.owns = true;
    const { clock, player, walkie } = world;
    // That visit's times, on this one's clock: all of it was before this began.
    const earlier = kept.clock.time;
    clock.resume(kept.clock);
    walkie.skipIntro();
    world.hold.restore(kept.hold);
    if (kept.shift) world.shift.restore(kept.shift);
    world.taken.restore(kept.taken);
    // A weight that's never skipped is no number once written down.
    for (const note of kept.notes) world.notebook.entries.push({ ...note, time: note.time - earlier, weight: note.weight ?? Infinity });
    for (const voice of kept.voices ?? []) world.calling.heard.push({ ...voice, time: voice.time - earlier });
    world.recorder.wordsHeard.push(...(kept.recorded ?? []));
    // The places it had learned they hide in: quitting and coming back wiped them.
    (kept.hides ?? []).forEach((known, i) => world.hides[i] && (world.hides[i].known = known));
    world.testimony.restore(kept.testimony, earlier);
    world.log.restore(kept.log, imitationNamed);
    world.claim.restore(kept.claim);
    ghost.agitation = kept.agitation;
    ghost.touches = kept.touches ?? 0;
    ghost.felt = kept.felt ?? 0;
    ghost.touchedAt = kept.touchedAt != null ? kept.touchedAt - earlier : -Infinity;
    ghost.dens = kept.dens ?? 0;
    world.person.relived = kept.relived ?? 0;
    ghost.longing = kept.longing;
    world.calling.hasTurned = kept.turned ?? false;
    for (const room of world.rooms) {
      const was = kept.rooms[room.name];
      if (!was) continue;
      if (room.lit !== was.lit) room.setLit(was.lit);
    }
    if (kept.endKey?.taken) world.movers.bells.takeKey();
    if (kept.endKey?.unlocked) for (const door of world.doors) if (door instanceof EndDoor) door.unlock(kept.endKey.keyIn ?? kept.endKey.taken);
    kept.cards?.forEach((c, i) => {
      const unit = world.unitDoors[i];
      if (!unit) return;
      unit.hang(c.out, c.face, c.theirs);
      // Before the doors are stood as they were, so a chained one stands on its chain.
      unit.door.chained = c.chained ?? false;
      if (c.renumbered) unit.renumber(true);
    });
    if (kept.motelCase) world.motelCase?.restore(kept.motelCase, earlier);
    if (kept.records) world.records?.restore(kept.records);
    if (kept.fuses) world.fuses?.restore(kept.fuses, kept.fusePulls);
    if (kept.pumps) world.pumps?.restore(kept.pumps);
    if (kept.drain) world.drain?.restore(kept.drain);
    if (kept.welfare) world.welfare?.restore(kept.welfare);
    if (kept.reading) world.reading.restore(kept.reading, earlier);
    if (kept.endSetOff) for (const set of world.motel?.sets ?? []) if (set.isLeftOn) set.switchOff();
    world.doors.forEach((door, i) => kept.doors[i] !== undefined && door.standAs(kept.doors[i]));
    // Shut in, they're still shut in: quitting was a way out of the cold room.
    const latched = kept.latch && world.doors[kept.latch.door];
    const latchRoom = kept.latch && world.roomNamed(kept.latch.room);
    if (latched && latchRoom && !latched.isOpen && kept.latch!.tries > 0) latched.latch = { room: latchRoom, tries: kept.latch!.tries };
    if (kept.written) rewrite(world, kept.written);
    if (kept.seep) world.seep.restore(kept.seep);
    ghost.lures = kept.lures ?? 0;
    if (kept.shots !== undefined) world.camera.restore(kept.shots);
    if (kept.added) world.finds.restoreAdded(kept.added);
    // Not in the room they're put back in (outside, they're at the door, in the hall).
    const theirs = world.isIndoors(new Vector3(...kept.at)) ? (world.roomNamed(kept.room) ?? world.house.rooms.hallway) : world.house.rooms.hallway;
    if (kept.stethoscope) for (const item of world.items) if (item instanceof Stethoscope) item.restoreOut(theirs);
    for (const i of kept.finds) if (world.finds.all[i] && !world.finds.found.includes(world.finds.all[i])) world.finds.found.push(world.finds.all[i]);
    world.keepsakes.all.forEach((k, i) => (k.isFound ||= kept.keepsakes[i] ?? false));
    player.flashlightOn = kept.flashlightOn;
    player.collapse.falls = kept.falls ?? 0;
    if (kept.counts) restoreCounts(kept.counts);
    if (kept.ways) ghost.restoreWays(kept.ways);
    if (kept.pictures) world.pictures.changes = kept.pictures;
    player.stutters = kept.stutters ?? 0;
    if (kept.hints) this.hints?.restoreTold(kept.hints);
    if (kept.gags) restoreGags(kept.gags);
    player.enteredAt = kept.enteredAt - earlier;
    ghost.resumedFrom = player.enteredAt;
    if (kept.walkie) walkie.restore(kept.walkie, earlier);
    if (kept.radioOff) walkie.beOff();
    const left = new Vector3(...kept.at);
    // Left on the doorstep or in the yard, they're at the door again, with nothing to come round from.
    if (!world.isIndoors(left)) return;
    const at = clearOf(world, left, world.roomNamed(kept.room));
    world.lost.comeBack(at, kept.yaw, kept.found, kept.flashlightOn);
    ghost.goElsewhere(world.roomNamed(kept.room) ?? player.room);
    if (kept.wasLooking) ghost.rhythm.stillLooking(STILL_LOOKING[0] + Math.random() * (STILL_LOOKING[1] - STILL_LOOKING[0]));
  }
}
