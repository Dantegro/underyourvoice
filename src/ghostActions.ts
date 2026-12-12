import { Vector3 } from "./babylon";
import { DECOR } from "./clutter";
import { WAITS_WITHIN, type Ghost, type Omen } from "./ghost";
import { farOff } from "./glimpse";
import type { Stage } from "./hold";
import type { Spot } from "./habits";
import { PASSAGES, type Room } from "./house";
import { isFirstVisit } from "./endings";
import { Lure } from "./lure";
import type { Door } from "./door";
import type { EntryKind } from "./notebook";
import { isItsOwn, type Happening } from "./past";
import { isInView, itsRooms } from "./aims";
import type { Item } from "./props";
import { scrawl } from "./scrawl";
import { Scene } from "./signs";
import { MARK } from "./textures";
import { isMotel, isRoadside, isStation } from "./site";
import { shuffled, vary, The, the } from "./vary";
import { doorsAround, isByFrontDoor, isFaced } from "./wants";
import type { HouseWindow } from "./window";
import type { Interactable, World } from "./world";
import { makeSmallSound, SMALL_SOUND } from "./child";
import { floorAt } from "./rugs";
import { happened, may } from "./gags";
import { speakingTime } from "./nerves";
import { EndDoor } from "./endRoom";
import type { Circuit } from "./fuses";
import type { Taking } from "./taken";
import type { Carried, Smell } from "./person";
import { SCENES, voicesOf } from "./thatNight";
import type { TouchKind } from "./touch";

/** The first footsteps written down, when what it carries is heard with them. */
const CARRIED_STEPS: Partial<Record<Carried, string[]>> = {
  keys: ["Footsteps, and keys on a ring with them", "Somebody walking, keys jingling at every other step"],
  wheels: ["Footsteps, and something small on wheels squeaking along with them", "Somebody walking, pushing or pulling something on little wheels"],
};

/** The garage's cold room door, open and still, with them in the cold room away from it, so it can be swung shut on them. */
function coldDoor(g: Ghost) {
  const room = isStation ? g.world.house.rooms["dining room"] : undefined;
  if (!room || g.world.player.room !== room || g.world.player.hiding) return null;
  const door = g.world.doors.find((d) => d.rooms.includes(room));
  // Latched once, and opened since by something other than a hand: that's over.
  if (door?.latch && door.isOpen) door.latch = null;
  if (!door || door.latch || !door.isOpen || door.isMoving) return null;
  if (Vector3.Distance(door.center, g.world.player.position) < 1.4) return null;
  return { door, latchRoom: room };
}

export type ActionName = "sit" | "sill" | "footsteps" | "knock" | "door" | "lights" | "radio" | "walkie" | "throw" | "flashlight" | "window" | "curtain" | "brush" | "flush" | "rehearse" | "bits" | "appear" | "watch" | "peek" | "cross" | "pane" | "lurk" | "guise" | "loom" | "present" | "within" | "afar" | "gap" | "end" | "behind" | "pass" | "shadow" | "corner" | "flit" | "beamshadow" | "cast" | "trail" | "dash" | "lintel" | "hang" | "call" | "lure" | "search" | "rock" | "creep" | "whisper" | "scratch" | "sway" | "print" | "turn" | "alter" | "ring" | "echo" | "undo" | "deaden" | "stand" | "mimic" | "bare" | "veil" | "rummage" | "ransack" | "water" | "play" | "crack" | "gape" | "phone" | "scrawl" | "sign off" | "tend" | "parrot" | "snap" | "sob" | "routine" | "reply" | "roll" | "unsettle" | "usurp" | "near" | "follow" | "contrary" | "pocket" | "taunt" | "thread" | "answer" | "both" | "as other" | "uniform" | "tread" | "fixate" | "static" | "housekeeping" | "disturb" | "outside" | "beyond" | "unlock" | "renumber" | "chain" | "misread" | "den" | "smell" | "habit" | "relive" | "overhear" | "toll" | "touch" | "fuse" | Signature | "rim" | "pump" | "coldroom" | "horn";

/** Not among what any of them favors: only done by one that wants something in particular, or over where somebody hides. */
export type Signature = "flare" | "drip" | "shut in" | "beckon" | "fall" | "latch" | "alone" | "wait";

export interface Action {
  name: ActionName;
  /** Added to pressure; a full burst is 1. */
  cost: number;
  /** Seconds before it can be chosen again. */
  cooldown: number;
  /** Taken when the moment comes, and not decided on. Its score is then how good the moment is, 0 to 1. */
  opportune?: boolean;
  /** The moment is over in a few seconds, so it's always weighed while there is one. */
  fleeting?: boolean;
  /** It can be seen from outside the house, before they've gone in and once they're out. */
  fromOutside?: boolean;
  /** It shows itself, which players can ask to be warned of. */
  startles?: boolean;
  /** Only for a ghost with this behind it. */
  wantedBy?: Happening;
  /** How much it's drawn to this at each stage of its hold on the player. 0 means it won't yet. 1 if left out. */
  byStage?: Record<Stage, number>;
  /** What it has to have of them first (`taken.ts`): their voice to speak as dispatch, their ways to be one of them. */
  needs?: Taking;
  /** The ghost itself is seen, whole or as a shadow. The player's "ghost visibility" setting scales these. */
  visible?: boolean;
  /** How much readier it is for this than for anything else, all else being equal. 1 if left out. */
  likelier?: number;
  /** How fitting it is right now. 0 means impossible. */
  score(g: Ghost): number;
  /** Does it, and reports what there was to notice. Null when there's nothing, or it's reported later. */
  run(g: Ghost): Omen | null;
}

/** The last seat and the last door found for it (`sit`, `sill`), between weighing it and doing it. */
let plannedSeat: ReturnType<Ghost["planSeat"]> = null;
let plannedSill: ReturnType<Ghost["planSill"]> = null;

/** A note worded one of several ways, with extra wordings for when it isn't the first time. Only what was really noticed. */
const note = (g: Ghost, kind: EntryKind, what: string, options: string[], again: string[] = []) => () =>
  vary(`note ${what}`, g.world.notebook.hasSeen(kind) ? [...options, ...again] : options);

/** What anyone's house might do, what it does once it has noticed them, and what it keeps for later. */
const ORDINARY: Record<Stage, number> = { 0: 1.2, 1: 1, 2: 0.7, 3: 0.5 };
const NOTICING: Record<Stage, number> = { 0: 0, 1: 1, 2: 1.3, 3: 1.5 };
/**
 * The same, for being seen whole and the most blatant of the peeks: held back while it has only noticed them, so that early on
 * it's peeks, shadows and things half seen, and the whole of it comes later.
 */
const later = (by: Record<Stage, number>): Record<Stage, number> => ({ ...by, 1: 0.6 * by[1] });
/**
 * Where a shadow on a wall is likeliest (2026-11-29): half as often in the room they're in, which settled too much, and more
 * in one they can see into or a passage, where it's at the edge of what they're looking past.
 */
const shadowIn = (g: Ghost, room: Room) => {
  const isPassage = PASSAGES.includes(room.name);
  if (room === g.world.player.room) return isPassage ? 1.2 : 0.5;
  return isPassage ? 1.5 : 1.3;
};
/**
 * Sightings by how aware of them it is. Before it has noticed them it's going about its own business, and only caught at it.
 * Once it has, it's curious: it peeks, and looks again. Later it wants to be seen, and stands where it will be.
 */
const UNAWARE: Record<Stage, number> = { 0: 1.3, 1: 1, 2: 0.6, 3: 0.4 };
const CURIOUS: Record<Stage, number> = { 0: 0, 1: 1, 2: 1.2, 3: 1 };
const PRESENTING: Record<Stage, number> = { 0: 0, 1: 0.3, 2: 2, 3: 2.6 };

const between = (min: number, max: number) => min + Math.random() * (max - min);
/** How often, once it has noticed them, what it throws goes toward the room where it happened. */
const TOWARD_PLACE = 0.5;
/** Seconds after it was out to be seen in which it's keener to shut, and slam, a door they're looking through. */
const SHUT_OUT_WITHIN = 6;
/**
 * A slam is kept for when it means something, so that it still lands: only that nasty, and at least so many seconds after the
 * last, by stage. One that isn't allowed yet is a firm shut instead. Flinging a door open hard enough to bang on its stop is
 * kept for the nasty too. A door opened for nothing in particular is mostly eased open or let swing, and shut gently.
 */
const SLAMS_ABOVE = 0.75;
const SLAM_APART = [120, 90, 65, 50];
const FLINGS_HARD_ABOVE = 0.65;
const EASES_OPEN = 0.35;
let lastSlam = -Infinity;

/** Its own door (`Ghost.itsDoor`) is the one it goes to from further off, and counts as nearer than it is. */
const ITS_DOOR_REACH = 5;
const ITS_DOOR_NEARER = 2;

export function nearestDoor(g: Ghost) {
  const own = g.itsDoor;
  return g.world.doors
    .filter((d) => d.rooms.includes(g.room) && !d.isMoving && !d.isHeld)
    .map((door) => ({ door, distance: Math.hypot(door.center.x - g.position.x, door.center.z - g.position.z) }))
    .filter(({ door, distance }) => distance < (door === own ? ITS_DOOR_REACH : 3.5))
    .sort((a, b) => a.distance - (a.door === own ? ITS_DOOR_NEARER : 0) - (b.distance - (b.door === own ? ITS_DOOR_NEARER : 0)))[0]?.door;
}

/** How near it has to be to a unit's door to do anything at it from the corridor. */
const AT_THEIR_DOOR = 9;

/** The motel unit they're in with its door shut, and it somewhere outside that, near enough to come to the door. */
function shutIn(g: Ghost) {
  const { player, unitDoors } = g.world;
  if (!g.world.isIndoors(player.position)) return undefined;
  // From the corridor, where the door is: not through the next unit's open door. Not while they've an eye to the hole, either.
  if (g.room !== g.world.house.rooms.passage || player.peeping) return undefined;
  return unitDoors.find((u) => u.unit === player.room && g.room !== u.unit && !u.door.isOpen && !u.door.isMoving && Math.hypot(u.door.center.x - g.position.x, u.door.center.z - g.position.z) < AT_THEIR_DOOR);
}

/** They'd see it: facing it, with nothing in the way. */
const sees = (g: Ghost, at: Vector3) => g.world.player.isFacing(at, 0.3) && g.world.player.hasLineOfSight(at);

/**
 * Two units' doors whose plates it can swap, or put back, without them watching: from the corridor, near enough to both. A pair
 * that's swapped is put back first, so whatever was cleared by the wrong number stays wrong on the sheet.
 */
function toRenumber(g: Ghost) {
  const { unitDoors, player, house } = g.world;
  if (!g.world.isIndoors(player.position) || player.peeping || g.room !== house.rooms.passage) return undefined;
  const near = (at: Vector3) => Math.hypot(at.x - g.position.x, at.z - g.position.z) < AT_THEIR_DOOR;
  const can = (u: (typeof unitDoors)[number]) => u.partner !== null && [u.plateAt, u.partner.plateAt].every((at) => near(at) && !sees(g, at));
  return unitDoors.find((u) => u.isRenumbered && can(u)) ?? unitDoors.find((u) => !u.isRenumbered && can(u));
}

/** The unit they're in, its door shut behind them and their back to it; or else one they've yet to go through, along the corridor. */
function toChain(g: Ghost) {
  const { unitDoors, player, motelCase } = g.world;
  if (!g.world.isIndoors(player.position) || player.peeping || player.hiding) return undefined;
  const shut = (u: (typeof unitDoors)[number]) => !u.isChained && !u.door.isOpen && !u.door.isMoving;
  const near = (u: (typeof unitDoors)[number]) => Math.hypot(u.door.center.x - g.position.x, u.door.center.z - g.position.z) < AT_THEIR_DOOR;
  const behind = unitDoors.find((u) => u.unit === player.room && shut(u) && near(u) && !player.isFacing(u.door.center, 0.2));
  if (behind) return { unit: behind, behind: true };
  const ahead = unitDoors.find((u) => u.unit !== player.room && shut(u) && near(u) && (motelCase?.left.includes(u.unit) ?? false));
  return ahead && { unit: ahead, behind: false };
}

/** The nearest spot on the room's walls, at knocking height. */
export function nearestWall(room: Room, p: Vector3) {
  const spots = [
    new Vector3(room.minX, 1.4, p.z),
    new Vector3(room.maxX, 1.4, p.z),
    new Vector3(p.x, 1.4, room.minZ),
    new Vector3(p.x, 1.4, room.maxZ),
  ];
  return spots.sort((a, b) => Vector3.DistanceSquared(a, p) - Vector3.DistanceSquared(b, p))[0];
}

/** Seconds before it tries a door that wouldn't slam once more, and after that, before it's let be. */
const TRIES_AGAIN = 1.7;
const LETS_BE = 2.5;

/**
 * What it put off for a moment isn't done once its time is over: the reading has begun, or it's at rest. Its own sounds may
 * finish, but nothing more is done to the house once the reading has begun.
 */
export const isFinished = (g: Ghost) => g.isAtRest || g.world.reading.isOn || g.world.reading.isDone;

/** A slam that didn't take. It tries again, the same, and then leaves it, as somebody would who'd made their point. */
function stuck(g: Ghost, door: Door): Omen {
  const { clock } = g.world;
  const { name } = door.spec;
  let tried = false;
  clock.after(TRIES_AGAIN, () => {
    tried = true;
    if (door.isOpen && !door.isHeld && !isFinished(g)) door.slam();
  });
  return {
    at: door.center,
    seen: note(g, "stuck", "door stuck seen", [`Something slammed ${the(name)}. It didn't shut. It tried again. It still didn't`, `${The(name)} slammed and came straight back open. Twice`, `Something tried to slam ${the(name)}. The door sticks`]),
    heard: note(g, "stuck", "door stuck heard", ["A door slammed. Then it slammed again. It didn't sound like it shut", "Something's trying to slam a door. It won't go", "Two slams. Same door. Neither took"]),
    sight: 1.2,
    sound: 1.6,
    jolt: 0.35,
    ending: { done: () => tried && !door.isMoving, after: LETS_BE },
  };
}

/**
 * Practising their call sign, from another room (`gags.ts`): each try and how far off their voice it still is, getting closer,
 * and the seconds between. It's bad at it, and then it isn't.
 */
const REHEARSAL = (sign: string): [string, number][] => {
  const said = SAID[sign] ?? sign;
  return [
    [`Unit... ${said}.`, 0.95],
    [`Unit ${said}.`, 0.7],
    [`Unit. ${said[0].toUpperCase()}${said.slice(1)}. ...Unit ${sign}.`, 0.45],
    [`Dispatch, this is Unit ${sign}.`, 0.1],
  ];
};
/** Call signs as words, for when it's still getting them wrong. */
const SAID: Record<string, string> = { "12": "twelve", "14": "fourteen", "16": "sixteen", "18": "eighteen" };
/**
 * Only the host has the set it can key, sign off and speak through (guests' radios are step 5 of notes/multiplayer.md). While
 * it's after a guest these would happen on the host's radio and be noted by the guest.
 */
const onHostsSet = (g: Ghost) => g.world.sign === "12";
const TRIES_APART = [1.6, 2.6];
/** How far off they have to be, at least, and how well it has to carry to them. */
const REHEARSES_FURTHER = 4;
const REHEARSAL_HEARD = 0.9;

/**
 * The knock everybody knows, but only the first five (`gags.ts`), on a wall where it is. The last two come later, from the room
 * they're in, or on whatever they're hiding in. In beats of `KNOCK_BEAT` seconds, then the seconds before the rest is owed, and
 * how long it's owed before it's let go.
 */
const SHAVE = [0, 1, 1.5, 2, 3];
const BITS = [0, 1];
const KNOCK_BEAT = 0.36;
const OWED_AFTER = [90, 240];
const OWED_FOR = 600;
/** How near the wall it knocks on in their room may be to them, at the least. */
const BITS_CLEAR = 1.5;
let owedBits: { from: number; until: number } | null = null;

/** Where the rest of the knock comes from: on what they're hiding in, or on the nearest wall of their room that isn't right at them. */
function bitsAt(g: Ghost): { knock: Vector3; stands: Vector3 } | null {
  const { player } = g.world;
  const hiding = player.hiding?.isIn ? player.hiding.spot : null;
  if (hiding) {
    // At their height: on a wardrobe's door, on the side of a bed.
    const y = Math.min(1.2, hiding.eye.y + 0.25);
    const front = new Vector3(hiding.front.x, y, hiding.front.z);
    return { knock: Vector3.Lerp(front, new Vector3(hiding.eye.x, y, hiding.eye.z), 0.5), stands: new Vector3(hiding.front.x, 0, hiding.front.z) };
  }
  const { room, position: p } = player;
  const walls = [new Vector3(room.minX, 1.3, p.z), new Vector3(room.maxX, 1.3, p.z), new Vector3(p.x, 1.3, room.minZ), new Vector3(p.x, 1.3, room.maxZ)]
    .map((at) => ({ at, distance: Math.hypot(at.x - p.x, at.z - p.z) }))
    .filter(({ distance }) => distance >= BITS_CLEAR)
    .sort((a, b) => a.distance - b.distance);
  const wall = walls[0]?.at;
  if (!wall) return null;
  // Just inside the room, toward them: a point in the wall counts as the hallway.
  const into = new Vector3(p.x - wall.x, 0, p.z - wall.z).normalize().scale(0.35);
  return { knock: wall.add(into.scale(0.3)), stands: new Vector3(wall.x + into.x, 0, wall.z + into.z) };
}

/**
 * A tune on the piano it's learning (`gags.ts`): semitones from its lowest note, and which one it keeps getting wrong, and how.
 * It plays up to that, stops, starts again, gets it wrong again, and leaves it. Later, once it has hold of them, it plays it right.
 */
const TUNE = [0, 4, 7, 5, 4, 2, 0];
const TUNE_FROM = -10;
const SOUR_AT = 3;
const SOUR = 1;
const TUNE_BEAT = 0.52;
const STARTS_AGAIN = 1.5;
let practised = false;
let playedRight = false;

/** The keys' `along` for a semitone from middle C (`GameAudio.piano`). */
const keyAt = (semitone: number) => semitone / 24;

/** The toilet's only flushed with them this far off at least: it's heard from another room, never seen. */
const FLUSH_FURTHER = 5;
const FLUSH_SOUND = 1.4;
/**
 * How far its steps are noted from, walking about (2026-12-10): they were noted from 12 m, where they measure 17 dB under the
 * house's own sound (`scripts/levels.mjs`), so notes came of steps nobody heard. Looking for them it's as it was: those are
 * how a search is known.
 */
const FOOTSTEPS_HEARD = 0.7;
/** A door opened or shut, not slammed, and a drawer or a cupboard: as far as each was measured to be picked out (2026-12-10). */
const DOOR_HEARD = 1;
const RUMMAGE_HEARD = 0.5;

/** Its cistern, where it's heard from. */
function toilet(g: Ghost) {
  const { house } = g.world;
  const room = house.rooms.bathroom;
  // The bowl and the tank are both "toilet": the tank is the taller.
  const boxes = house.solids.filter((m) => m.name === "toilet").map((m) => m.getBoundingInfo().boundingBox);
  const tank = boxes.sort((a, b) => b.maximumWorld.y - a.maximumWorld.y)[0]?.centerWorld;
  return tank ? new Vector3(tank.x, 0.7, tank.z) : new Vector3((room.minX + room.maxX) / 2, 0.7, (room.minZ + room.maxZ) / 2);
}

/** How near it has to be to something to go and brush past it, and how far out in front of it it passes. */
const BRUSH_REACH = 4;
const BRUSHES_AT = 0.3;

/** A curtain or a coat in its room, near enough, at rest, and where it'd be passing: those they can see first. */
function brushable(g: Ghost) {
  const { player } = g.world;
  const near = (at: Vector3) => Math.hypot(at.x - g.position.x, at.z - g.position.z) < BRUSH_REACH;
  const options: { at: Vector3; stands: Vector3; brush: (by: number, side: number) => void; name: string; coat: boolean }[] = [];
  for (const { spec, curtain } of g.world.windows) {
    if (spec.room !== g.room || curtain.isMoving || curtain.stirred > 0.05 || !near(curtain.center)) continue;
    const stands = new Vector3(curtain.center.x + spec.inward.x * BRUSHES_AT, 0, curtain.center.z + spec.inward.z * BRUSHES_AT);
    options.push({ at: curtain.center, stands, brush: (by) => curtain.stir(by), name: `${spec.room.name} curtain`, coat: false });
  }
  for (const thing of g.world.guises.things) {
    if (thing.room !== g.room || !thing.canSway || thing.isSwaying || !near(thing.at)) continue;
    // Its front, clear of the box that stands in for it.
    const at = new Vector3(thing.at.x, thing.likeness.top - 0.4, thing.at.z).addInPlace(thing.facing.scale(0.25));
    const stands = thing.at.add(thing.facing.scale(BRUSHES_AT + 0.15));
    // Passing one, it catches the ones hung beside it, less.
    const beside = g.world.guises.things.filter((t) => t !== thing && t.room === thing.room && Vector3.Distance(t.at, thing.at) < 0.9);
    const brush = (by: number, side: number) => {
      thing.brush(by, side);
      for (const other of beside) other.brush(by * 0.4, side);
    };
    options.push({ at, stands, brush, name: "coat", coat: true });
  }
  return options.filter((o) => g.couldBeAt(o.stands)).sort((a, b) => Number(player.canSee(b.at)) - Number(player.canSee(a.at)))[0];
}

export function nearestWindow(g: Ghost) {
  return g.world.windows
    .filter((w) => w.spec.room === g.room)
    .map((window) => ({ window, distance: Math.hypot(window.center.x - g.position.x, window.center.z - g.position.z) }))
    .filter(({ distance }) => distance < 3.5)
    .sort((a, b) => a.distance - b.distance)[0]?.window;
}

/** How far from it a door can be for it to use one for what it's after. */
const DOOR_REACH = 6;
type DoorWay = "open" | "ease" | "shut" | "slam";

/** The door they're going for: in their room, a few steps ahead, as they walk at it. */
function doorAhead(g: Ghost) {
  const { player, doors } = g.world;
  const distance = (at: Vector3) => Math.hypot(player.position.x - at.x, player.position.z - at.z);
  return doors
    .filter((d) => !d.isMoving && !d.isHeld && d.rooms.includes(player.room) && Math.hypot(g.position.x - d.center.x, g.position.z - d.center.z) < DOOR_REACH)
    .filter((d) => distance(d.center) > 1.2 && distance(d.center) < 6 && player.isFacing(d.center, 0.8) && player.pace.length() > 0.4)
    .sort((a, b) => distance(a.center) - distance(b.center))[0];
}

/**
 * Which door, and how, for what it's after: shut in their face as they make for its rooms, slammed in front of them to hurt
 * them or because they run everywhere, opened toward the way out and slammed behind them, eased open where they'll see it to
 * be noticed, or shut on what they're watching from the spot they keep to. Null when what it's after has no door just now.
 */
function aimedDoor(g: Ghost): { door: Door; how: DoorWay } | null {
  const { player, habits, heart, hold } = g.world;
  const { name, insistence } = g.purpose;
  // Shut, as a rule. Slammed once it has had to insist a good while, or sooner if it's nasty by nature.
  const nasty = (g.haunting.aggression > 0.5 && insistence > 0.35) || insistence > 0.7;
  if (hold.stage === 0) return null;
  const ahead = doorAhead(g);
  if (ahead?.isOpen && habits.runs && heart.isRunning) return { door: ahead, how: g.haunting.aggression > 0.5 && g.agitation > 0.6 ? "slam" : "shut" };
  const near = nearestDoor(g);
  switch (name) {
    case "hurt":
      return ahead?.isOpen ? { door: ahead, how: "slam" } : null;
    case "alone": {
      const into = ahead?.isOpen && ahead.rooms.some((r) => r !== player.room && itsRooms(g).includes(r));
      return into ? { door: ahead!, how: nasty ? "slam" : "shut" } : null;
    }
    case "out":
      if (!near || !near.rooms.includes(player.room)) return null;
      if (!near.isOpen) return { door: near, how: "open" };
      // The one behind them.
      return !player.isFacing(near.center, 0) && Math.hypot(player.position.x - near.center.x, player.position.z - near.center.z) < 4 ? { door: near, how: nasty ? "slam" : "shut" } : null;
    case "noticed":
      return near && !near.isOpen && player.isFacing(near.center, 0.6) && player.hasLineOfSight(near.center) ? { door: near, how: "ease" } : null;
    case "dislodge":
      return near?.isOpen && habits.camp && player.isFacing(near.center, 0.6) && player.hasLineOfSight(near.center) ? { door: near, how: insistence > 0.7 ? "slam" : "shut" } : null;
    default:
      return null;
  }
}

/** Its lamp, on or off, for what it's after: its own rooms dark as they come in, theirs dark and the hall lit to show them out, or a lamp on to be noticed. */
function aimedLamp(g: Ghost): "on" | "off" | null {
  const { room, world } = g;
  const { player, house, hold } = world;
  if (room.dead || hold.stage === 0) return null;
  switch (g.purpose.name) {
    case "alone":
      return room.lit && itsRooms(g).includes(room) && (player.room === room || isInView(g, room)) ? "off" : null;
    case "out":
      if (room.lit && room === player.room) return "off";
      return !room.lit && room === house.rooms.hallway && player.room !== room ? "on" : null;
    case "noticed":
      return !room.lit && player.room !== room && isInView(g, room) ? "on" : null;
    case "dislodge":
      return room.lit && world.habits.camp && (player.room === room || isInView(g, room)) ? "off" : null;
    default:
      return null;
  }
}

/** Metres from a wall that counts as having their back to it, and how near the other side of it it has to be. */
const BACK_TO_WALL = 1.2;
const THROUGH_WALL_FROM = 5;
/** How worked up and nasty it has to be to take their light, sitting in the dark. */
const TAKES_LIGHT = 0.3;

/** The wall at their back, if they're against one, and a place just the other side of it in the ghost's room. */
function wallBehind(g: Ghost) {
  const { player } = g.world;
  const at = nearestWall(player.room, player.position);
  const out = at.subtract(player.position);
  out.y = 0;
  if (out.length() > BACK_TO_WALL || player.isFacing(at, 0.2)) return null;
  const beyond = at.add(out.normalize().scale(0.3));
  beyond.y = 1.2;
  // An outside wall has the yard beyond it, which counts as the hallway.
  if (!g.world.isIndoors(beyond) || g.world.roomAt(beyond) !== g.room || Vector3.Distance(beyond, g.position) > THROUGH_WALL_FROM) return null;
  return beyond;
}

/**
 * What it can do to move them from the spot they keep to, without being seen doing it. A spot that sees the whole room isn't
 * safe either: it knocks from the other side of the wall at their back, or, nasty enough, takes their light in the dark.
 */
function unsettling(g: Ghost, takesLight = true) {
  const { habits, player, windows } = g.world;
  const camp = habits.camp;
  if (!camp || g.purpose.name !== "dislodge" || g.bait || player.canSee(g.head)) return null;
  // A lamp they're watching by, or sitting in.
  if (g.room.lit && !g.room.dead && (g.room === player.room || isInView(g, g.room))) return { camp, way: "lamp" as const, window: null, at: null };
  if (!player.room.lit && player.flashlightOn && g.haunting.aggression * (0.5 + g.agitation) > TAKES_LIGHT && g.playerDistance < 6 && takesLight) return { camp, way: "light" as const, window: null, at: null };
  if (g.room !== player.room) {
    const at = wallBehind(g);
    return at ? { camp, way: "wall" as const, window: null, at } : null;
  }
  // A window behind them, curtain drawn, for them to turn their back on the house to shut.
  const window = windows.find((w) => w.spec.room === g.room && !w.isOpen && !w.isMoving && !player.isFacing(w.center, -0.2));
  return { camp, way: window ? ("window" as const) : ("knock" as const), window: window ?? null, at: null };
}


/** The one who did it. Others seldom undo what they do, and never take their things or tell them what they did. */
const isSpiteful = (g: Ghost) => g.haunting.name === "spiteful";

/** Seconds after a lamp or door they used before it'll undo it, and how long it remembers; how soon after they shut one that another follows. */
const CONTRARY_AFTER = 5;
const CONTRARY_WITHIN = 150;
const COPIES_WITHIN = 6;
/** As much as anything heard happens in a lull, next to what is found later. */
const COPIES_IN_LULL = 0.1;
/** What it has undone, and when, so that it doesn't undo its own undoing. */
const undone = new Map<unknown, number>();
/** Things it has taken to where it happened, at most. */
const MOST_POCKETED = 5;
let pocketed = 0;
/** Whispered at their back: what it did, put on them. */
const ACCUSED = ["you did it", "it was you", "say it was you", "they'll think it was you", "your name's on it", "you were here that night", "sign for it", "nobody will believe you", "it's yours now", "you did it, you did it"];

/** A lamp or door they used here a while ago, out of their sight now and as they left it, or a door elsewhere to follow one they've just used. */
function contrariable(g: Ghost) {
  const { player, clock, doors, switches } = g.world;
  const now = clock.time;
  // Nothing else has changed it since.
  const ago = (thing: Interactable, as: boolean) => {
    const at = player.usedAt(thing);
    return at === null || (undone.get(thing) ?? -Infinity) >= at || player.leftAs(thing) !== as ? Infinity : now - at;
  };
  // Just shut or opened, one elsewhere does the same: the house copying them.
  const last = player.lastUsed(doors);
  if (last && now - last.time < COPIES_WITHIN && !last.thing.isMoving && last.thing.isOpen === player.leftAs(last.thing) && (undone.get(last.thing) ?? -Infinity) < last.time) {
    const copy = doors.find((d) => d !== last.thing && d.rooms.includes(g.room) && !d.isHeld && !d.isMoving && d.isOpen !== last.thing.isOpen && !d.rooms.includes(player.room) && !d.outline.some((p) => player.canSee(p)));
    if (copy) return { lamp: null, door: null, copy, of: last.thing };
  }
  const lamp = switches.find((s) => s.room === g.room && ago(s, s.room.lit) > CONTRARY_AFTER && ago(s, s.room.lit) < CONTRARY_WITHIN && !s.room.dead && s.room !== player.room && !player.canSee(viewInto(g, s.room)));
  if (lamp) return { lamp: lamp.room, door: null, copy: null, of: lamp };
  const door = doors.find((d) => d.rooms.includes(g.room) && ago(d, d.isOpen) > CONTRARY_AFTER && ago(d, d.isOpen) < CONTRARY_WITHIN && !d.isHeld && !d.isMoving && !d.rooms.includes(player.room) && !d.outline.some((p) => player.canSee(p)));
  return door ? { lamp: null, door, copy: null, of: door } : null;
}

/** Something lying about here that it could take to where it happened, out of sight. Not their things: those it has its own ways with. */
function pocketable(g: Ghost) {
  const { past, keepsakes, player } = g.world;
  const to = past.place;
  if (g.room === to || pocketed >= MOST_POCKETED || g.playerHere || player.room === to) return null;
  const item = itemsHere(g).find((i) => !keepsakes.all.some((k) => k === i) && !player.canSee(i.mesh.position));
  if (!item) return null;
  for (let i = 0; i < 20; i++) {
    const p = to.randomPoint();
    p.y = floorAt(p.x, p.z);
    if (to.isClear(p, 0.15) && !player.canSee(p.add(new Vector3(0, 0.06, 0)))) return { item, at: p };
  }
  return null;
}

/** Where a room's light would be noticed from where the player is: just inside the nearest open doorway. */
function viewInto(g: Ghost, room: Room) {
  const { house, doors, player } = g.world;
  const open = house.links.filter((l) => l.rooms.includes(room) && (doors.find((d) => d.spec === l)?.isOpen ?? true));
  const nearest = open.sort((a, b) => Vector3.DistanceSquared(a.point, player.position) - Vector3.DistanceSquared(b.point, player.position))[0];
  if (!nearest) return room.light.position;
  const inside = (v: number, min: number, max: number) => Math.min(max - 0.1, Math.max(min + 0.1, v));
  return new Vector3(inside(nearest.point.x, room.minX, room.maxX), 1.4, inside(nearest.point.z, room.minZ, room.maxZ));
}

/** Where a lamp going on or off would be noticed: by anyone in the room, and from outside only by looking in. */
function lampSeenAt(g: Ghost, room: Room) {
  const { player } = g.world;
  // contains(…, 0): rooms overlap their neighbours by half a wall, so roomAt alone counts someone just outside as inside.
  return room.contains(player.position, 0) ? player.position.add(player.forward.scale(0.2)) : viewInto(g, room);
}

/** A shut door, eased open so slowly that it's mostly found, not seen. */
function easeOpen(g: Ghost, door: Door): Omen {
  const { name } = door.spec;
  door.ease();
  g.easedDoor = door;
  return {
    at: door.center,
    seen: note(g, "creep", "creep seen", [`${The(name)} was opening, very slowly`, `Watched ${the(name)} ease open. Just a crack`]),
    heard: note(g, "creep", "creep heard", ["Hinges, very slow", "Heard a door easing open", "A long creak, somewhere"], ["That slow creak again"]),
    sound: 0.9,
    ending: { done: () => !door.isMoving, after: 0.2 },
  };
}

const itemsHere = (g: Ghost) =>
  g.world.items.filter((i) => i.isResting && !DECOR.has(i) && g.world.isIndoors(i.mesh.position) && g.world.roomAt(i.mesh.position) === g.room && !g.world.openables.some((o) => o.shutsIn(i.mesh.position)));

/** One of those, its own thing seldom and the other's for preference. */
function thrownHere(g: Ghost) {
  const items = itemsHere(g);
  const weights = items.map((i) => g.world.keepsakes.thrown(i));
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  return items[Math.max(0, weights.findIndex((w) => (left -= w) <= 0))];
}

/** Things with faces near it that the player can't see just now, as ways to turn them. */
function turnable({ world, room }: Ghost) {
  const { movers, player, items } = world;
  const options: ((to: Vector3) => void)[] = [];
  const doll = items.find((i) => i.mesh.name === "doll");
  if (doll?.isResting && movers.rocker.swing === 0 && world.isIndoors(doll.mesh.position) && world.roomAt(doll.mesh.position) === room && !player.canSee(doll.mesh.position)) options.push((to) => doll.face(to));
  const { scarecrow } = movers;
  if (scarecrow && world.windows.some((w) => w.spec.room === room) && !player.canSee(scarecrow.head)) options.push((to) => scarecrow.face(to));
  return options;
}

/** How good a moment it is to look out at somebody in the yard, at best: most visits have one or none. */
const OUT_THERE = 0.04;
/** And inside: in the corner of the player's eye, right where they're looking, and where they might yet turn. */
const IN_CORNER = 0.8;
const IN_FRONT = 0.1;
const UNSEEN = 0.03;
/** How good a moment for hanging in a doorway: one they're walking at, one they're stood looking at, and in the corner of their eye. */
const HANG_COMING = 0.75;
const HANG_FACED = 0.3;
const HANG_CORNER = 0.5;

/**
 * Looking out from behind something is what it does most: a doorway, a window, furniture. Seen standing there in full, it was
 * only somebody standing there, which settled too much. So it's readier to peek, and more so from further off, where it's
 * small and could be anything, and a little less ready to be seen whole. Being found isn't touched.
 */
const PEEKS = 1.4;
const STANDS = 0.9;
/** The other officer's shape in a doorway, a visit: more and a shape in a cap would stop meaning them. */
const MAX_UNIFORMS = 3;
let uniforms = 0;
/** In their own room (`present`): how good a moment it is, dark and lit, and how many times a visit at most. Rare: a corner-of-the-eye peek is about 1. */
const PRESENT_DARK = 0.5;
const PRESENT_LIT = 0.25;
const MAX_PRESENTS = 3;
let presents = 0;
const SHOWS = 0.92;
/** Up close a peek is worth this much of what it's worth far off. */
const PEEK_NEAR = 0.8;
/** A peek round a doorway they're not looking toward yet, against one they are. */
const PEEK_UNSEEN = 0.6;
const fartherIsBetter = (at: Vector3, g: Ghost) => PEEK_NEAR + (1 - PEEK_NEAR) * farOff(g.world, at);

/** How good a moment it is to look out from somewhere. */
function emerging(g: Ghost, plan: ReturnType<Ghost["planPane"]>) {
  const { player } = g.world;
  if (!plan) return 0;
  const direct = g.isDirect(plan);
  const visible = player.canSee(plan.out);
  if (!g.world.isIndoors(player.position)) return visible ? OUT_THERE * (direct ? 0.4 : 1) : 0;
  // In the same room it would have to come out in front of them.
  if (direct) return plan.kind === "lurk" && g.playerInRoom ? 0 : IN_FRONT;
  return visible ? IN_CORNER * fartherIsBetter(plan.out, g) : UNSEEN;
}

/** Seconds into the visit before it speaks for them, and before it speaks for dispatch. */
const FIRST_CALL = 110;
/** For somebody who has never found it out, and may not stay. */
const FIRST_CALL_EVER = 60;
const FIRST_LURE = 150;
const MAX_LURES = 2;
/** Things it has to have heard dispatch say, to sound like them. */
const ENOUGH_HEARD = 3;

/** How often it's the bell for no room that rings. */
const NO_ROOM_RINGS = 0.22;

/** How far off it has to be, so that its own nearness doesn't jam what they need to hear. */
const SIGNS_OFF_FROM = 4.5;

/** A lamp's glare before it goes out, times as bright, and for how long. */
const FLARE = 2.6;
const FLARES_FOR = 1.3;
/** Seconds between drips, how long wet footprints last, and how long they take to dry. */
const DRIP_GAP = 0.7;
const WET_FOR = 60;
const DRIES_IN = 20;
/** Seconds between taps, and how worked up it gets if nobody looks. */
const BECKON_GAP = 1.1;
const IGNORED = 0.12;
const GIVEN = 0.2;

/** A bare foot or two from where it is toward the player, wet. Only where nobody's looking, and gone once they've dried. */
function leaveWetPrints({ world, room, position }: Ghost) {
  const { player, house, clock } = world;
  const toward = player.position.subtract(position);
  const heading = Math.atan2(toward.x, toward.z);
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const kit = house.kits.get(room)!;
  let left = 0;
  // One step, or two: never a trail to follow.
  for (let i = 0, count = between(0, 1) < 0.35 ? 1 : 2; i < count; i++) {
    const side = i % 2 ? 0.1 : -0.1;
    const p = new Vector3(position.x + sin * i * 0.42 + cos * side, 0.019, position.z + cos * i * 0.42 - sin * side);
    if (!room.isClear(p, 0.12)) break;
    if (player.canSee(p)) continue;
    kit.place([p.x, p.y, p.z], heading, () => kit.flat("mark", MARK.foot, [0, 0, 0], i % 2 ? -0.17 : 0.17, 0.34));
    left++;
  }
  if (left === 0) return;
  const meshes = kit.build([room]);
  const dryFrom = clock.time + WET_FOR;
  const dry = () => {
    const wet = 1 - (clock.time - dryFrom) / DRIES_IN;
    for (const mesh of meshes) {
      if (wet > 0) mesh.visibility = wet;
      else mesh.dispose();
    }
    if (wet > 0) clock.after(0.5, dry);
  };
  clock.after(WET_FOR, dry);
}

/** Seconds a player would still be sure how they'd left something. */
const REMEMBERED = 240;
/** How far off they have to be for it to change a door behind their back. */
const BEHIND_BACK = 3.5;
/** Seconds a lamp stays dead if nobody tries it, or if they stay by it once they have, and how long after they've gone. */
const DEAD_FOR = 150;
const DEAD_WITH_THEM = 25;
const DEAD_WITHOUT = 5;

/** A door near it that's as the player left it, and as they always do. Only where they wouldn't see. */
function undoable(g: Ghost) {
  const { doors, habits, player } = g.world;
  const isNear = (at: Vector3, to: Vector3, within: number) => Math.hypot(at.x - to.x, at.z - to.z) < within;
  return doors.find(
    (d) => d.rooms.includes(g.room) && !d.isHeld && isNear(d.center, g.position, 3.5) && habits.isAsTheyLeaveIt(d) && !isNear(d.center, player.position, BEHIND_BACK) && !d.outline.some((p) => player.canSee(p)),
  );
}

/** Its light being put out would go unseen. */
function canDeaden(g: Ghost) {
  const { room, world } = g;
  if (room.dead || g.playerInRoom || !world.habits.alwaysLights(room)) return false;
  return !room.lit || !world.player.canSee(viewInto(g, room));
}

/** They're sure to want a lamp that's dead back, so it comes on again once they've given it up. Not for one that wants the dark. */
function revive({ world }: Ghost, room: Room, isTried: () => boolean) {
  const { clock, player, past } = world;
  const from = clock.time;
  let triedFor = 0;
  let goneFor = 0;
  const check = () => {
    if (!room.dead) return;
    // On a circuit that's out, it stays dead till the fuse is back, whoever's tried it.
    if (world.fuses?.isDark(room)) return clock.after(1, check);
    // At rest after the reading, it does nothing more to the house.
    if (world.reading.isDone) {
      room.dead = false;
      return;
    }
    // Not with it being read to.
    if (world.reading.isOn) return clock.after(1, check);
    if (isTried()) triedFor++;
    if (isTried() && player.room !== room) goneFor++;
    if (goneFor < DEAD_WITHOUT && triedFor < DEAD_WITH_THEM && (isTried() || clock.time - from < DEAD_FOR)) return clock.after(1, check);
    room.dead = false;
    if (!isTried() || past.happening === "fire" || !world.isIndoors(player.position)) return;
    room.setLit(true);
    room.flicker.start(0.8);
    world.audio.click(room.light.position);
  };
  clock.after(1, check);
}

/** Where its feet would be: just behind where they stood, or with their back to something, in front. */
function feetBy({ room, at, heading }: Spot) {
  const ahead = (d: number) => new Vector3(at.x + Math.sin(heading) * d, 0.018, at.z + Math.cos(heading) * d);
  const isBehind = room.isClear(ahead(-0.6), 0.2);
  const spot = ahead(isBehind ? -0.6 : 0.6);
  return room.isClear(spot, 0.2) ? { at: spot, isBehind } : null;
}

type Feet = NonNullable<ReturnType<typeof feetBy>>;

/** Bare feet, turned the way they were, or facing them. */
function leaveFeet({ world }: Ghost, { room, heading }: Spot, { at: spot, isBehind }: Feet) {
  const facing = isBehind ? heading : heading + Math.PI;
  const kit = world.house.kits.get(room)!;
  for (const side of [0.1, -0.1]) {
    const p: [number, number, number] = [spot.x + Math.cos(facing) * side, spot.y, spot.z - Math.sin(facing) * side];
    kit.place(p, facing, () => kit.flat("mark", MARK.foot, [0, 0, 0], side < 0 ? -0.17 : 0.17, 0.34));
  }
  kit.build([room]);
}

/**
 * The officer's own muddy bootprints in from the rain, a room or two of them through where it is, none of them where they could
 * see it being done, and they're not in either room.
 */
function treadable(g: Ghost) {
  const { tracks, player, clock } = g.world;
  if (!tracks.isWet || treads >= MAX_TREADS) return null;
  const prints = tracks.of(player);
  let at = prints.length - 1;
  while (at >= 0 && !(prints[at].room === g.room && !prints[at].trodden && clock.time - prints[at].made < TREAD_SINCE)) at--;
  if (at < 0) return null;
  // The walk they made through here, as far as the next room on each side, and no gap where they stopped and went on later.
  const rooms = new Set([g.room]);
  const joined = (a: (typeof prints)[number], b: (typeof prints)[number]) => Math.abs(a.made - b.made) < 6 && !b.trodden && (rooms.has(b.room) || rooms.size < 2);
  let [from, to] = [at, at];
  while (from > 0 && joined(prints[from], prints[from - 1])) rooms.add(prints[--from].room);
  while (to < prints.length - 1 && joined(prints[to], prints[to + 1])) rooms.add(prints[++to].room);
  const walk = prints.slice(from, to + 1);
  if (walk.length < TREAD_LEAST || rooms.has(player.room) || walk.some((p) => player.canSee(p.at))) return null;
  return walk;
}

/** Where it could do that: somewhere in its room, with the player out of it and unable to see. */
function standable(g: Ghost) {
  const spot = g.playerInRoom ? null : g.world.habits.spotIn(g.room);
  if (!spot) return null;
  const feet = feetBy(spot);
  // No room for it there, so it's done with the place.
  if (!feet) spot.taken = true;
  return feet && !g.world.player.canSee(feet.at) ? { spot, feet } : null;
}

/** The window it last opened behind a drawn curtain, and until when it leaves that as it is. */
let trap: { window: HouseWindow; until: number } | null = null;

/** Still as it set it. */
function isTrap({ world }: Ghost, window: HouseWindow) {
  return trap?.window === window && window.openedByGhost && !window.curtain.isOpen && world.clock.time < trap.until;
}

/** Near it, in a room the player isn't in and where they can't see. */
function unwatchedWindows(g: Ghost) {
  if (g.playerInRoom) return [];
  const { windows, player } = g.world;
  const isNear = (at: Vector3) => Math.hypot(at.x - g.position.x, at.z - g.position.z) < 3.5;
  return windows.filter((w) => w.spec.room === g.room && !w.isMoving && !w.curtain.isMoving && isNear(w.center) && !w.curtain.outline.some((p) => player.canSee(p)));
}

/** One whose curtain they drew, as they do. */
function bareable(g: Ghost) {
  const { habits } = g.world;
  return habits.drawsCurtains ? unwatchedWindows(g).find((w) => habits.hasDrawn(w.curtain) && !isTrap(g, w)) : undefined;
}

/** One to have open behind its curtain, and not one they opened themselves. Only one at a time. */
function veilable(g: Ghost) {
  if (!g.world.habits.shutsWindows || (trap && isTrap(g, trap.window))) return undefined;
  return unwatchedWindows(g).find((w) => !w.isOpen || (w.openedByGhost && w.curtain.isOpen));
}

/** Seconds until its throw has landed, when it's heard if it wasn't seen coming. */
const LANDS_BY = 0.6;
/** How loud its throw is, about as loud as theirs. */
const MIMIC_SOUND = 1.1;
/** Seconds after the player throws something that it would still be an answer. */
const ANSWERS_FROM = 1.2;
const ANSWERS_WITHIN = 5;

/**
 * Something it could throw as they just did, once theirs has come to rest: the very thing if that's in its room, or else
 * something that sounds like it. Never where they'd see it start, or wouldn't hear it land.
 */
function mimicable(g: Ghost) {
  const { habits, clock, player } = g.world;
  const { lastThrow } = habits;
  if (!lastThrow || !habits.throwsThings || !lastThrow.item.isDone) return null;
  const since = clock.time - lastThrow.time;
  if (since < ANSWERS_FROM || since > ANSWERS_WITHIN) return null;
  const items = itemsHere(g).filter((i) => !player.canSee(i.mesh.position) && g.world.canHear(i.mesh.position, MIMIC_SOUND, false));
  const likeness = (i: Item) => (i === lastThrow.item ? 2 : i.material === lastThrow.item.material ? 1 : 0);
  return items.sort((a, b) => likeness(b) - likeness(a))[0] ?? null;
}

/**
 * Answering them on its own household's piano: seconds after they've played before it plays their notes back from out of sight,
 * and how long it'll still do it. From the second stage it may play them as they come back to the piano, before they've touched
 * it: within these metres, and from these seconds after. In the last, one note of it is wrong.
 */
const REPLY_FROM = 12;
const REPLY_WITHIN = 240;
const BEFORE_WITHIN = [1.5, 4.5];
const BEFORE_FROM = 20;
const WRONG_BY = 0.13;
/** How loud it plays them, on the scale of an omen: louder than its own notes, since these are for them. Only played if they'd hear it. */
const REPLY_SOUND = 1.6;

/** What it'll answer them with on the piano, if anything, just now. */
function replyable(g: Ghost) {
  const { piano, player, clock, hold, past } = g.world;
  if (!isItsOwn(past, "piano") || piano.phrase.length < 2 || piano.answered || g.room !== piano.room) return null;
  const since = clock.time - piano.playedAt;
  if (since > REPLY_WITHIN) return null;
  const near = Math.hypot(player.position.x - piano.at.x, player.position.z - piano.at.z);
  const isComing = near > BEFORE_WITHIN[0] && near < BEFORE_WITHIN[1] && player.isFacing(piano.at, 0.85) && player.pace.length() > 0.3;
  if (hold.stage >= 2 && since > BEFORE_FROM && isComing) return "before";
  if (since > REPLY_FROM && player.room !== piano.room && !player.canSee(piano.at) && g.world.canHear(piano.mesh.position, REPLY_SOUND, false)) return "after";
  return null;
}

/**
 * Answering them with its own household's ball: seconds after they threw it before it's rolled back, by stage (the first is
 * never), and how long it'll still be. How fast it comes. In the last stage it may come out of the room it's in instead, next
 * to theirs, wherever the ball was left.
 */
const ROLL_FROM = [Infinity, 10, 3, 3];
const ROLL_WITHIN = 120;
const ROLLS = [1.8, 2.6];
/** How far the sound of it rolling carries, on the scale of an omen. Only rolled back if they'd hear it. */
const ROLL_SOUND = 0.9;

/** The ball, and where it'll come from if not where it lies, if it'll be rolled back to them just now. */
function rollable(g: Ghost) {
  const { habits, clock, player, hold, past, house } = g.world;
  const thrown = habits.thrownBall;
  if (!thrown || !thrown.item.isResting || !isItsOwn(past, "ball") || !g.world.isIndoors(thrown.item.mesh.position)) return null;
  const since = clock.time - thrown.time;
  const ball = thrown.item;
  if (since < ROLL_FROM[hold.stage] || since > ROLL_WITHIN || player.canSee(ball.mesh.position)) return null;
  const lies = g.world.roomAt(ball.mesh.position);
  if (hold.stage === 3 && g.room !== lies && g.room !== player.room && !g.room.lit) {
    const link = house.links.find((l) => l.rooms.includes(g.room) && l.rooms.includes(player.room));
    if (link) {
      const inward = new Vector3((g.room.minX + g.room.maxX) / 2 - link.point.x, 0, (g.room.minZ + g.room.maxZ) / 2 - link.point.z).normalize();
      const from = new Vector3(link.point.x + inward.x * 0.9, 0.05, link.point.z + inward.z * 0.9);
      if (!player.canSee(from.add(new Vector3(0, 0.2, 0)))) return { ball, from, lies };
    }
  }
  return g.room === lies && g.world.canHear(ball.mesh.position, ROLL_SOUND, false) ? { ball, from: null, lies } : null;
}

/**
 * The lodger's wireless: seconds after it went out on the air before it's played back, by stage (the first is never), and how
 * long it'll still be. Seconds of hiss before the words, and how far it carries.
 */
const OVERHEAR_FROM = [Infinity, 15, 6, 6];
const OVERHEAR_WITHIN = 150;
const OVERHEARD_AFTER = 1.2;
const OVERHEARD_SOUND = 1.4;

/** What they last said on the air, if the lodger's wireless will play it back to them just now. */
function overhearable(g: Ghost) {
  const { walkie, radio, clock, player, hold, past } = g.world;
  const sent = walkie.lastSent;
  if (!sent || sent.answered || !isItsOwn(past, "radio")) return null;
  const since = clock.time - sent.time;
  const room = g.world.roomAt(radio.mesh.position);
  if (since < OVERHEAR_FROM[hold.stage] || since > OVERHEAR_WITHIN || g.room !== room || player.room === room) return null;
  if (player.canSee(radio.mesh.position) || !g.world.canHear(radio.mesh.position, OVERHEARD_SOUND, false)) return null;
  return sent;
}

/**
 * The patient's hand bell: seconds after they rang it before it's rung back for, by stage, and how long it'll still be. In the
 * last stage, held, it rings in their hand if it's within this of them. Seconds between the two rings, and how far they carry.
 */
const TOLL_FROM = [Infinity, 10, 4, 4];
const TOLL_WITHIN = 150;
const TOLL_BESIDE = 1.4;
const TOLL_AGAIN = 0.55;
const TOLL_SOUND = 1.6;

/** Whether the bell they rang will be rung back just now, and how: where it lies, or in their hand. */
function tollable(g: Ghost): "back" | "in hand" | null {
  const { habits, clock, player, hold, past } = g.world;
  const rung = habits.rungBell;
  if (!rung || rung.answered || !isItsOwn(past, "bell")) return null;
  const since = clock.time - rung.time;
  if (since < TOLL_FROM[hold.stage] || since > TOLL_WITHIN) return null;
  const bell = rung.item;
  if (bell.held) return hold.stage === 3 && player.holding === bell && Math.hypot(g.position.x - player.position.x, g.position.z - player.position.z) < TOLL_BESIDE ? "in hand" : null;
  if (!bell.isResting || !g.world.isIndoors(bell.mesh.position) || g.room !== g.world.roomAt(bell.mesh.position)) return null;
  return !player.canSee(bell.mesh.position) && g.world.canHear(bell.mesh.position, TOLL_SOUND, false) ? "back" : null;
}

/**
 * Being touched: how many times a visit at most, how near it has to be to start creeping up, how long they've to have kept
 * still, how far behind them it stops and how near that is near enough, and how long it gives itself to get there.
 */
const MAX_TOUCHES = 2;
const TOUCH_NEAR = 3.5;
const STILL_FOR = 3;
const TOUCH_FROM = 0.5;
const TOUCH_THERE = 0.3;
const CREEPS_FOR = 9;

/** Whether it'll touch them just now: from behind, kept still in the dark or with only their light, or leaning on where they hide. */
function touchable(g: Ghost): "behind" | "lean" | null {
  const { player, heart, clock, hold } = g.world;
  if (!onHostsSet(g) || isFinished(g) || g.felt >= MAX_TOUCHES || hold.stage < 2 || g.isShowing || g.lure || player.peeping || player.collapse.isActive || player.touch.kind) return null;
  const near = (x: number, z: number) => Math.hypot(g.position.x - x, g.position.z - z);
  if (player.hiding) return near(player.hiding.spot.front.x, player.hiding.spot.front.z) < TOUCH_NEAR ? "lean" : null;
  if (!g.world.isIndoors(player.position) || player.room.lit || !heart.isStill || clock.time - heart.stoppedAt < STILL_FOR) return null;
  if (g.room !== player.room || near(player.position.x, player.position.z) > TOUCH_NEAR) return null;
  // Not coming at them from where they're looking.
  const to = new Vector3(g.position.x - player.position.x, 0, g.position.z - player.position.z).normalize();
  const facing = new Vector3(player.forward.x, 0, player.forward.z).normalize();
  return Vector3.Dot(to, facing) < 0.2 ? "behind" : null;
}

/** A point this far behind them, kept inside their room. */
function behindOf(world: Ghost["world"], far: number) {
  const { room, position, forward } = world.player;
  const back = new Vector3(forward.x, 0, forward.z).normalize().scale(-far);
  const inside = (v: number, min: number, max: number) => Math.min(max - 0.2, Math.max(min + 0.2, v));
  return new Vector3(inside(position.x + back.x, room.minX, room.maxX), 0, inside(position.z + back.z, room.minZ, room.maxZ));
}

/** What touching them does: to the view and the light in their hand (`touch.ts`), and what's heard right at them. */
function touchThem(g: Ghost, kind: TouchKind) {
  const { player, audio, clock } = g.world;
  const facing = new Vector3(player.forward.x, 0, player.forward.z).normalize();
  const to = new Vector3(g.position.x - player.position.x, 0, g.position.z - player.position.z);
  // Which shoulder: the side of them it's on.
  const side = facing.x * to.z - facing.z * to.x > 0 ? -1 : 1;
  player.touch.start(kind, side);
  const nape = player.position.subtract(facing.scale(0.2));
  if (kind === "breath") {
    audio.breath(nape, false, 1.3);
    clock.after(1.5, () => audio.breath(nape, true, 0.8));
  } else if (kind === "light") {
    audio.swish(player.position);
    clock.after(0.6, () => audio.breath(nape, false, 0.9));
  } else if (kind === "shoulder") {
    audio.swish(nape);
  } else {
    audio.rustle(player.hiding?.spot.front ?? nape);
    clock.after(0.9, () => audio.breath(player.hiding?.spot.front ?? nape, false, 0.8));
  }
  // It's had what it came for, and goes, as it does after breathing on them.
  clock.after(3, () => {
    // Unless it's been given somewhere to go since.
    if (!g.isShowing && !g.lure && !g.isMoving) g.walkTo(g.pickDestination(), false);
  });
}

const TOUCH_NOTES: Record<TouchKind, (g: Ghost) => string> = {
  breath: (g) => note(g, "touch", "touch breath", ["Something breathed on the back of my neck", "Breath, on my neck. Cold. Nobody there", "I felt it breathe on me, from right behind"])(),
  light: (g) => note(g, "touch", "touch light", ["Something pushed my flashlight down. I felt it on the light", "The light was pulled down, nearly out of my hand", "Something took hold of the flashlight and pushed it at the floor"])(),
  shoulder: (g) => note(g, "touch", "touch shoulder", ["Something touched my shoulder", "A hand on my shoulder. Then nothing there", "Something pushed me, from behind"])(),
  lean: (g) => {
    const where = g.world.player.hiding?.spot.place.where ?? "where I was hiding";
    return note(g, "touch", "touch lean", [`Something leaned in on me, ${where}`, `I was ${where}, and something pressed against me from outside`])();
  },
};

/** How many things have to be shut in a room for it to be worth opening all of them, and how many it leaves at least this visit. */
const ENOUGH_TO_OPEN = 4;
const MAX_RANSACKED = 2;
let ransacked = 0;

const openablesHere = (g: Ghost) => g.world.openables.filter((o) => o.room === g.room && !o.isMoving);

/** Everything that's shut in its room, with the player neither there nor able to see any of it. */
function ransackable(g: Ghost) {
  if (g.playerHere || ransacked >= MAX_RANSACKED) return [];
  const here = openablesHere(g);
  const shut = here.filter((o) => !o.isOpen);
  return shut.length >= ENOUGH_TO_OPEN && !here.some((o) => g.world.player.canSee(o.center)) ? shut : [];
}

const tapHere = (g: Ghost) => g.world.taps.find((t) => t.room === g.room && !t.isRunning);

/** Seconds between its notes, and how far along the keys it keeps to. */
const NOTE_GAP = [0.9, 2.4];
const LOW_KEYS = [-0.75, 0.05];

/** Seconds somebody has to have been hidden for it to think it's alone. */
const ALONE_AFTER = 7;
/** Times they've hidden somewhere before it's in there. */
const WAITS_AFTER = 2;

/** Where they keep hiding, near it, with nobody there to see. */
function waitable({ world, room, playerInRoom }: Ghost) {
  const { player } = world;
  if (playerInRoom || player.hiding) return undefined;
  // Only one near enough them that it keeps waiting there once it's put (`Ghost.update`).
  const near = (s: (typeof world.hides)[number]) => Math.hypot(s.front.x - player.position.x, s.front.z - player.position.z) < WAITS_WITHIN;
  return world.hides.find((s) => s.room === room && s.known >= WAITS_AFTER && near(s) && !player.canSee(s.eye) && !world.child?.isIn(s));
}

/** And one more for each of these many seconds they stay, or a long visit would have nothing left to fear. */
const MAX_SEARCHES = 4;
const SEARCHES_MORE = 900;
let searches = 0;

/** It hasn't gone looking for them as often as it would. */
export function canSearchAgain({ clock, player, hold }: World) {
  // The last stage is a few minutes, and it's looking for them through all of it.
  if (hold.stage === 3) return true;
  return searches < MAX_SEARCHES + Math.floor((clock.time - (player.enteredAt ?? Infinity)) / SEARCHES_MORE);
}

type FollowWay = "nothing" | "away" | "steps" | "lamp" | "shadow" | "doorway";
/**
 * What comes of a door of theirs it opened, by stage (2026-11-29): weights, then how often the doorway is it standing there rather
 * than looking round the edge. Never right after it was last seen, and much less in a lull.
 */
const FOLLOW_WAYS: Record<FollowWay, number[]> = {
  nothing: [0.7, 0.35, 0.25, 0.2],
  away: [0.3, 0.15, 0.1, 0.05],
  steps: [0, 0.25, 0.25, 0.2],
  lamp: [0, 0.1, 0.1, 0.1],
  shadow: [0, 0.15, 0.1, 0.1],
  doorway: [0, 0.08, 0.2, 0.35],
};
const STANDS_IN_DOORWAY = [0, 0, 0.2, 0.5];
const FOLLOW_SHOWN_GAP = 8;
const FOLLOW_IN_LULL = 0.35;

const MAX_PHONED = 3;
let phoned = 0;

const MAX_SCRAWLS = 4;
let scrawls = 0;

/** How many fuses it pulls in a visit, and how much likelier in a storm, which might have done it. */
const MAX_FUSES = 2;
const STORM_FUSES = 2;
/** Seconds it has to get to the board, and how near it has to be. */
const FUSE_WITHIN = 14;
const FUSE_THERE = 0.6;

/**
 * The fuse for where they are, if it can pull it now: it's at the board, they're not in sight of it or there, and some of what
 * goes dark is lit. Never with the reading on or done.
 */
function fusable(g: Ghost) {
  const { fuses, player, reading } = g.world;
  if (!fuses || fuses.pulls >= MAX_FUSES || fuses.out.length > 0 || reading.isOn || reading.isDone) return null;
  if (g.room !== fuses.room || player.room === fuses.room || isInView(g, fuses.room) || !g.world.isIndoors(player.position)) return null;
  const circuit = fuses.circuitOf(player.room);
  return circuit && circuit.rooms.some((r) => r.lit) ? circuit : null;
}

const MAX_STANDS = 3;
let stands = 0;
/** How old their bootprints can be for it to walk in them, how few make a walk, and how many times a visit. */
const TREAD_SINCE = 150;
const TREAD_LEAST = 4;
const MAX_TREADS = 2;
let treads = 0;

const MAX_PRINTS = 6;
let prints = 0;

const WHISPERS_BACK = 0.3;
/** Times a visit it says anything in their voice of its own accord: what they called out, and what it says back (`answers.ts`). */
const MAX_PARROTED = 4;
let parroted = 0;
export const canSpeakAsThem = () => parroted < MAX_PARROTED;
export const spokeAsThem = () => parroted++;

/**
 * The per-visit caps that pace it, kept with a visit left in the middle (`kept.ts`): taken up again, it hasn't a fresh
 * allowance. What it wrote on the walls is kept (`kept.ts`), and so its cap; the prints it leaves aren't, and nor is theirs.
 */
export function keepCounts(): Record<string, number> {
  return { searches, parroted, phoned, presents, uniforms, pocketed, ransacked, treads, stands, scrawls, practised: +practised, playedRight: +playedRight };
}
export function restoreCounts(c: Record<string, number>) {
  const n = (v: number | undefined) => (Number.isFinite(v) ? (v as number) : 0);
  searches = n(c.searches);
  parroted = n(c.parroted);
  phoned = n(c.phoned);
  presents = n(c.presents);
  uniforms = n(c.uniforms);
  pocketed = n(c.pocketed);
  ransacked = n(c.ransacked);
  treads = n(c.treads);
  stands = n(c.stands);
  scrawls = n(c.scrawls);
  // The tune's sour try is had once (`gags.ts`), and kept so; without this, its right one could never follow.
  practised = n(c.practised) > 0;
  playedRight = n(c.playedRight) > 0;
}

const NUMBERS = ["Zero", "One", "Two", "Three", "Four", "Five"];

export const ACTIONS: Action[] = [
  {
    name: "footsteps",
    byStage: ORDINARY,
    cost: 0.12,
    cooldown: 25,
    // Not while a thread has it walking somewhere of its own: these would take it off elsewhere.
    score: (g) => (g.isMoving || g.threads.isLeading ? 0 : 0.8),
    run: (g) => {
      g.walkTo(g.pickDestination(), true);
      // A few, and then nothing: never heard getting where it was going.
      g.stepsLeft = Math.round(between(3, 9));
      const heard = note(
        g,
        "footsteps",
        "footsteps",
        // What it carries goes with its steps (`audio.ts`), and is written down with them, as a clue to who it was.
        CARRIED_STEPS[g.world.person.carries] ??
          (isRoadside ? ["Heard footsteps that weren't mine", "Someone was walking. Not me", "Footsteps, somewhere in the building"] : ["Heard footsteps that weren't mine", "Someone was walking. Not me", "Footsteps, somewhere in the house"]),
        ["Footsteps again", "It was walking around again", "More footsteps"],
      );
      return { at: g.position, heard, sound: FOOTSTEPS_HEARD, sounding: () => g.isStepping, enough: 2, ending: { done: () => !g.isWalkingAloud, after: 0.3 } };
    },
  },
  {
    name: "knock",
    byStage: ORDINARY,
    cost: 0.18,
    cooldown: 30,
    score: (g) => (g.isMoving || g.playerInRoom ? 0.3 : 1),
    run: (g) => {
      const { player, clock } = g.world;
      // Somewhere they'll hear it, and not in their room: the rest of it is for there.
      const shaveAt = nearestWall(g.room, g.head);
      if (!owedBits && !g.playerInRoom && g.world.isIndoors(player.position) && g.world.canHear(shaveAt, 1.1, false) && may("knock")) {
        happened("knock");
        const at = shaveAt;
        for (const beat of SHAVE) clock.after(beat * KNOCK_BEAT, () => g.world.audio.knock(at));
        const from = clock.time + between(OWED_AFTER[0], OWED_AFTER[1]);
        owedBits = { from, until: from + OWED_FOR };
        const heard = note(g, "knock", "shave", ["Somebody knocked the first part of a knock. Then nothing", "Knocking. The one everybody knows. It didn't finish it", "Five knocks. It stopped before the last two"]);
        return { at, heard, sound: 1.1, jolt: 0.1, sounding: () => true, ending: { after: SHAVE[SHAVE.length - 1] * KNOCK_BEAT + 1.5 } };
      }
      const window = Math.random() < 0.5 ? nearestWindow(g) : undefined;
      const at = window?.center ?? nearestWall(g.room, g.head);
      // On a wall it's its own knock, the same every time; on glass, a tapping.
      const count = window ? Math.floor(between(2, 5)) : g.knockPattern.length + 1;
      const gap = between(0.25, 0.8);
      const length = window ? (count - 1) * gap : g.knock(at);
      if (window) for (let i = 0; i < count; i++) g.world.clock.after(i * gap, () => g.world.audio.tap(at));
      const heard = window
        ? note(g, "knock", "tapping", ["Heard tapping on glass", "Something tapped on a window", "Tapping. Fingernails, maybe"], ["Tapping on the glass again"])
        : note(g, "knock", "knocking", isRoadside ? ["Heard knocking", "Something knocked", "Knocking, from inside the building"] : ["Heard knocking", "Something knocked", "Knocking, from inside the house"], ["More knocking", "It knocked again", `Knocking again. ${NUMBERS[count]} times`, "The same knocking. The same way as before", `That knock again. ${NUMBERS[count]}, and the pause`]);
      return { at, heard, sound: 1.1, jolt: 0.1, thin: window !== undefined, sounding: () => true, ending: { after: length + 0.4 } };
    },
  },
  {
    name: "door",
    byStage: ORDINARY,
    cost: 0.25,
    cooldown: 20,
    score: (g) => {
      if (aimedDoor(g)) return 2.4;
      const door = nearestDoor(g);
      if (!door) return 0;
      // Waiting on something, it does it where they'll know, and seldom anywhere else.
      const toThem = g.haunting.name === "unfinished" ? (door.rooms.includes(g.world.player.room) ? 1.8 : 0.5) : 1;
      if (!g.world.player.canSee(door.center)) return 1.5 * toThem;
      // Just seen, it shuts them out: the open door they saw it through.
      return (door.isOpen && g.sinceShown < SHUT_OUT_WITHIN ? 2 : 0.5) * toThem;
    },
    run: (g) => {
      const aimed = aimedDoor(g);
      const door = aimed?.door ?? nearestDoor(g);
      if (!door) return null;
      const { name } = door.spec;
      const at = door.center;
      const ending = { done: () => !door.isMoving, after: 0.4 };
      const nastiness = 0.5 * g.haunting.aggression + 0.5 * g.agitation + (g.sinceShown < SHUT_OUT_WITHIN ? 0.25 : 0) + 0.3 * g.purpose.insistence;
      const now = g.world.clock.time;
      let how: DoorWay = aimed?.how ?? (!door.isOpen ? (Math.random() < EASES_OPEN * (1 - Math.min(1, nastiness)) ? "ease" : "open") : nastiness > SLAMS_ABOVE && Math.random() < 3 * (nastiness - SLAMS_ABOVE) ? "slam" : "shut");
      // Too soon after the last: shut hard, but not slammed.
      const firm = how === "slam" && now - lastSlam < SLAM_APART[g.world.hold.stage];
      if (firm) how = "shut";
      if (how === "ease") return easeOpen(g, door);
      if (how === "open") {
        const strength = nastiness > FLINGS_HARD_ABOVE ? Math.min(1, between(0.2, 0.4) + nastiness * between(0.2, 0.6)) : between(0.05, 0.3);
        door.fling(strength);
        g.meant(door);
        return {
          at,
          seen: note(g, "door", "door open seen", [`Saw ${the(name)} open by itself`, `${The(name)} opened. Nobody there`, `Watched ${the(name)} swing open`]),
          heard: note(g, "door", "door open heard", ["Heard a door creak open", "A door opened somewhere"], ["Another door opening", "Hinges again"]),
          sound: DOOR_HEARD,
          jolt: 0.1 + 0.25 * strength,
          ending,
        };
      }
      if (how === "shut") {
        door.shove(firm ? between(0.75, 0.95) : between(0.05, 0.4));
        return {
          at,
          seen: note(g, "door", "door close seen", [`Saw ${the(name)} close by itself`, `${The(name)} shut on its own`, `Watched ${the(name)} swing shut`]),
          heard: note(g, "door", "door close heard", ["Heard a door creak shut", "A door closed somewhere"], ["Another door closing", "A door again. Closing this time"]),
          sound: DOOR_HEARD,
          jolt: 0.15,
          ending,
        };
      }
      // Now and then one's swollen in its frame (`gags.ts`): from its first slam to the end of the visit, it won't.
      if (!door.sticks && g.world.doors.every((d) => !d.sticks) && may("sticks")) {
        happened("sticks");
        door.sticks = true;
      }
      door.slam();
      lastSlam = now;
      if (door.sticks) return stuck(g, door);
      if (door.rooms.includes(g.world.player.room) && Math.random() < g.haunting.aggression) door.holdShut(between(3, 7));
      return {
        at,
        seen: note(g, "door", "door slam seen", [`Saw ${the(name)} slam`, `Watched ${the(name)} slam`, `Something slammed ${the(name)}`]),
        heard: note(g, "door", "door slam heard", ["Heard a door slam", "A door slammed", "Something slammed, hard"], ["Another door slammed"]),
        sight: 1.4,
        sound: 1.8,
        jolt: 0.5,
        ending,
      };
    },
  },
  {
    name: "lights",
    byStage: ORDINARY,
    cost: 0.2,
    cooldown: 25,
    // Not a lamp it has just made dead.
    score: (g) => (g.room.dead ? 0 : aimedLamp(g) ? 2.5 : g.room.lit ? 1.8 : 0.4),
    run: (g) => {
      const { room, world } = g;
      const aimed = aimedLamp(g);
      const at = lampSeenAt(g, room);
      if (!room.lit) {
        room.setLit(true);
        room.flicker.start(0.6);
        world.audio.click(room.light.position);
        return { at, seen: note(g, "lights", "light on", [`${The(room.name)} light came on by itself`, `Light came on in ${the(room.name)}. Wasn't me`, `Something switched ${the(room.name)} light on`]), sight: 2, jolt: 0.1, ending: { after: 0.8 } };
      }
      room.flicker.start(1.5);
      const since = world.clock.time;
      if (aimed === "off" || Math.random() < 0.6) {
        world.clock.after(1.5, () => {
          if (world.hasSwitched(room, since) || isFinished(g)) return;
          room.setLit(false);
          world.audio.click(room.light.position);
        });
      }
      return { at, seen: note(g, "lights", "light flicker", [`${The(room.name)} light flickered`, `Lights stuttering in ${the(room.name)}`], [`${The(room.name)} light's going again`]), sight: 1.7, jolt: 0.1, ending: { after: 1.8 } };
    },
  },
  {
    name: "radio",
    byStage: ORDINARY,
    cost: 0.25,
    cooldown: 40,
    score: (g) => (g.world.roomAt(g.world.radio.mesh.position) === g.room ? 1.5 : 0),
    run: (g) => {
      const { radio } = g.world;
      if (radio.on && Math.random() < 0.3) radio.setOn(false);
      else {
        if (!radio.on) radio.setOn(true);
        const duration = radio.voice();
        return { at: radio.mesh.position, heard: note(g, "radio", "radio voice", ["Heard a voice on the radio", "The radio was talking", "Words on the radio. Couldn't make them out"], ["That voice on the radio again"]), sound: 1.5, jolt: 0.2, sounding: () => true, ending: { after: duration + 0.2 } };
      }
      return {
        at: radio.mesh.position,
        seen: note(g, "radio", "radio off seen", ["Saw the radio switch itself off", "The radio went off on its own"]),
        heard: note(g, "radio", "radio off heard", ["Heard the radio cut out", "The radio went quiet"]),
        sight: 0.5,
        sound: 0.9,
        thin: true,
        ending: { after: 0.5 },
      };
    },
  },
  {
    name: "walkie",
    byStage: NOTICING,
    needs: "voice",
    cost: 0.35,
    cooldown: 150,
    score: (g) => {
      const { walkie } = g.world;
      // On the host's radio: after a guest, it'd be heard by the host and noted by the guest.
      if (!onHostsSet(g) || g.agitation < 0.3 || g.playerDistance > 6 || !walkie.canBreakIn) return 0;
      return (walkie.isListening ? 2 : 0.6) * g.agitation;
    },
    run: (g) => {
      const duration = g.world.walkie.breakIn();
      const heard = note(
        g,
        "walkie",
        "walkie",
        ["Heard a voice on my walkie-talkie. Not dispatch", "Something spoke on my walkie-talkie", "My walkie-talkie came on. That wasn't dispatch"],
        ["That voice on my walkie-talkie again", "My walkie-talkie again. Not dispatch"],
      );
      return { at: g.world.player.position, heard, sound: 1.5, jolt: 0.15, ending: { after: duration + 0.2 } };
    },
  },
  {
    // In the player's voice, which they can't hear. What they can notice is the radio keying itself, and dispatch answering.
    name: "call",
    cost: 0.2,
    cooldown: 150,
    score: (g) => {
      const { walkie, testimony, past, player, clock } = g.world;
      if (testimony.isOver || clock.time - (player.enteredAt ?? Infinity) < (testimony.isFirst ? FIRST_CALL_EVER : FIRST_CALL)) return 0;
      if (!onHostsSet(g)) return 0;
      // While they listen to their log, it can put one more line on it.
      if (walkie.canAddToTape) return testimony.interrupted || g.agitation < 0.3 ? 0 : g.playerInRoom ? 8 : 3;
      if (!walkie.canCallIn) return 0;
      // It wants to be heard most when they're where it happened.
      return (1.2 + 1.2 * g.agitation) * (player.room === past.place ? 2.5 : 1) * (testimony.isFirst ? 8 : 1);
    },
    run: (g) => {
      const { walkie, testimony } = g.world;
      if (walkie.canAddToTape) {
        walkie.addToTape(testimony.call(g, "while listening"));
        return null;
      }
      const { isOff } = walkie;
      const call = testimony.call(g, isOff ? "out loud" : "over the radio");
      const { text, clears, finds } = call;
      const { motelCase, welfare } = g.world;
      // Dispatch reads back what's left on the sheet without it, or closes the welfare check.
      const copy = clears && motelCase ? () => motelCase.copyClear(clears) : finds && welfare ? () => welfare.copyFound() : undefined;
      const duration = walkie.callIn(text, copy, call);
      // It's said in the house instead, and nothing of theirs was keyed.
      if (isOff) return null;
      const heard = note(
        g,
        "call",
        "keyed",
        ["My radio keyed itself", "My walkie-talkie clicked. I didn't touch it", "Something held my radio's button down"],
        ["My radio keyed itself again"],
      );
      return { at: g.world.player.position, heard, sound: 1.6, ending: { after: duration } };
    },
  },
  {
    // In dispatch's voice, which the player can hear. Nothing is noted unless they do as they're told.
    name: "lure",
    byStage: NOTICING,
    needs: "voice",
    cost: 0.2,
    cooldown: 120,
    score: (g) => {
      const { walkie, player, clock } = g.world;
      // Not on the first visit, which teaches the log alone.
      if (!onHostsSet(g) || isFirstVisit || g.lure || g.lures >= MAX_LURES || g.agitation < 0.3 || walkie.isOff || !walkie.canCallIn || walkie.heardByGhost.length < ENOUGH_HEARD) return 0;
      if (clock.time - (player.enteredAt ?? Infinity) < FIRST_LURE || !g.world.isIndoors(player.position)) return 0;
      // With nobody there to say it wasn't them, or with somebody new there, and Marsh's voice its to use.
      return (0.6 + g.agitation) * (walkie.isAway || walkie.relief.isCounty ? 2.5 : 1);
    },
    run: (g) => {
      const options = Lure.options(g);
      g.lure = new Lure(g.world, g, options[Math.floor(Math.random() * options.length)]);
      g.lures++;
      g.lure.saidFor(g.world.walkie.impersonate(g.lure.line));
      return null;
    },
  },
  {
    // Playing together, in the other officer's voice: come to where it is. Only that officer can say it wasn't them (`channel.ts`).
    name: "as other",
    byStage: NOTICING,
    needs: "voice",
    cost: 0.25,
    cooldown: 200,
    score: (g) => g.world.asOther?.score() ?? 0,
    run: (g) => {
      if (g.world.asOther?.run()) g.lures++;
      return null;
    },
  },
  {
    // It doesn't know where they are, and goes to see. What it goes by is theirs to find out.
    name: "search",
    byStage: { 0: 0, 1: 0.6, 2: 1, 3: 1 },
    cost: 0.4,
    cooldown: 150,
    score: (g) => {
      const { walkie, player, notebook } = g.world;
      if ((!canSearchAgain(g.world) && !g.rhythm.isDemanded) || g.agitation < 0.34 || g.playerDistance < 3.5 || g.lure || !g.world.isIndoors(player.position)) return 0;
      if (walkie.isBusy || walkie.isTaping || notebook.isWriting) return 0;
      return (0.5 + 0.9 * g.agitation) * g.world.wakefulness;
    },
    run: (g) => {
      searches++;
      g.startSearch();
      const heard = note(
        g,
        "search",
        "search",
        isRoadside ? ["Something was going from room to room. Looking", "It went through the building, opening doors", "Footsteps, and they'd stop, and go on. It was looking for me"] : ["Something was going from room to room. Looking", "It went through the house, opening doors", "Footsteps, and they'd stop, and go on. It was looking for me"],
        isRoadside ? ["It was looking for me again", "It came through the building again, room by room"] : ["It was looking for me again", "It came through the house again, room by room"],
      );
      return { at: g.position, heard, sound: 1.5, sounding: () => g.isStepping, enough: 3, ending: { done: () => !g.search, after: 0.8 } };
    },
  },
  {
    // Nobody's about, as far as it knows, so it goes back to where it happened.
    name: "alone",
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.2,
    cooldown: 100,
    score: (g) => {
      const { player } = g.world;
      if (!player.hiding || player.hiding.age < ALONE_AFTER || player.flashlight.intensity > 0 || g.playerDistance < 2.5 || player.canSee(g.head)) return 0;
      return 0.25;
    },
    run: (g) => {
      g.keepVigil(); // noted if the player sees it
      return null;
    },
  },
  {
    // Into a place they've kept hiding, while they're elsewhere. It's there if they go to hide again.
    name: "wait",
    byStage: NOTICING,
    needs: "ways",
    visible: true,
    opportune: true,
    cost: 0.1,
    cooldown: 160,
    score: (g) => (waitable(g) ? 0.2 : 0),
    run: (g) => {
      const spot = waitable(g);
      if (spot) g.lieInWait(spot);
      return null;
    },
  },
  {
    // Dispatch would take it for them, so it goes home in their place.
    name: "sign off",
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.4 },
    needs: "voice",
    cost: 0.35,
    cooldown: 240,
    score: (g) => {
      const { claim, walkie, player } = g.world;
      if (!onHostsSet(g) || !claim.isReady || !walkie.canCallIn || g.playerDistance < SIGNS_OFF_FROM || !g.world.isIndoors(player.position)) return 0;
      return 9;
    },
    run: (g) => {
      const { claim, player } = g.world;
      claim.begin();
      const heard = note(g, "sign off", "sign off", ["Dispatch signed me off. I'm still in here", "It told dispatch I was leaving, and they believed it", "I heard myself sign off. I'm still inside"], ["It's signed me off again"]);
      return { at: player.position, heard, sound: 1.8, ending: { done: () => claim.state !== "said", after: 0.5 } };
    },
  },
  {
    name: "throw",
    byStage: ORDINARY,
    cost: 0.3,
    cooldown: 35,
    score: (g) => (itemsHere(g).length > 0 ? 0.6 + g.agitation : 0),
    run: (g) => {
      const item = thrownHere(g);
      const angle = between(0, Math.PI * 2);
      let direction = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      // A nasty one throws toward the player. Otherwise, once it has noticed them, what it throws tends toward where it happened,
      // so that over a visit things gather on that side.
      const { place } = g.world.past;
      if (g.playerInRoom && Math.random() < g.haunting.aggression) {
        direction = g.world.player.position.subtract(item.mesh.position);
        direction.y = 0;
        direction.normalize();
      } else if (g.world.hold.stage > 0 && g.room !== place && Math.random() < TOWARD_PLACE) {
        direction = new Vector3((place.minX + place.maxX) / 2 - item.mesh.position.x, 0, (place.minZ + place.maxZ) / 2 - item.mesh.position.z).normalize();
      }
      // Now and then something soft, at them, and it doesn't get there (`gags.ts`).
      const { player } = g.world;
      if (item.material === "cloth" && g.playerInRoom && player.canSee(item.mesh.position) && may("flop")) {
        happened("flop");
        const toThem = player.position.subtract(item.mesh.position);
        toThem.y = 0;
        const flop = toThem.normalize().scale(between(0.5, 0.9));
        flop.y = between(0.8, 1.2);
        item.launch(flop, false);
        const { name } = item.mesh;
        return {
          at: item.mesh.position,
          seen: note(g, "throw", "flop", [`Something threw ${the(name)} at me. It didn't get far`, `${The(name)} came at me. It landed about a foot from where it started`, `Something tried to throw ${the(name)} at me`]),
          sound: 0.5,
          jolt: 0.1,
          ending: { done: () => item.isDone, after: 0.6 },
        };
      }
      // Whatever throws it, a heavy thing goes slower.
      const velocity = direction.scale(between(1.5, 3 + 3 * g.agitation) * item.heft);
      velocity.y = between(1, 2.5) * item.heft;
      item.launch(velocity, false);
      return {
        at: item.mesh.position,
        seen: note(g, "throw", "throw seen", [
          `Saw ${the(item.mesh.name)} fly across ${the(g.room.name)}`,
          `${The(item.mesh.name)} threw itself across ${the(g.room.name)}`,
          `Something threw ${the(item.mesh.name)}`,
        ]),
        heard: note(g, "throw", "throw heard", ["Heard something fall", "Something hit the floor", "Something got knocked over"], ["Something else fell", "Another crash"]),
        // Harder throws land louder.
        sound: 0.7 + velocity.length() / 12,
        jolt: 0.1 + velocity.length() / 20,
        ending: { done: () => item.isDone, after: 0.3 },
      };
    },
  },
  {
    name: "flashlight",
    cost: 0.35,
    cooldown: 45,
    score: (g) => (g.world.player.flashlightOn && g.world.player.flicker.level > 0 && g.playerDistance < 4.5 ? 0.5 + g.agitation : 0),
    run: (g) => {
      const blackout = g.world.hold.stage > 0 && Math.random() < g.agitation ? between(2, 5) : 0;
      const stutter = between(0.6, 1.4);
      g.world.player.flicker.start(stutter, blackout);
      return {
        at: g.world.player.position,
        heard:
          blackout > 0
            ? note(g, "flashlight", "flashlight died", ["My flashlight died", "Flashlight went dead", "Lost my light"], ["My flashlight died again"])
            : note(g, "flashlight", "flashlight flicker", ["My flashlight flickered", "Flashlight's acting up", "My light stuttered"], ["Flashlight flickering again"]),
        sound: blackout > 0 ? 1.6 : 1.2,
        jolt: blackout > 0 ? 0.15 : 0,
        // A blackout is noted once it's fully dark, not after the light has come back.
        ending: { after: stutter + 0.3 },
      };
    },
  },
  {
    name: "window",
    byStage: ORDINARY,
    cost: 0.25,
    cooldown: 30,
    score: (g) => {
      const window = nearestWindow(g);
      if (!window || window.isMoving || isTrap(g, window)) return 0;
      return window.isOpen ? 1 : 0.6;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (!window) return null;
      const name = `${window.spec.room.name} window`;
      const at = window.center;
      const ending = { done: () => !window.isMoving, after: 0.4 };
      if (!window.isOpen) {
        window.open();
        window.openedByGhost = true;
        return {
          at,
          seen: note(g, "window", "window open seen", [`Saw ${the(name)} open by itself`, `${The(name)} slid open. Nobody there`]),
          heard: note(g, "window", "window open heard", ["Heard a window slide open", "A window opened somewhere"], ["Another window opening"]),
          sound: 1.4,
          jolt: 0.2,
          ending,
        };
      }
      if (Math.random() > 0.5 * g.haunting.aggression + 0.5 * g.agitation) {
        window.close();
        return {
          at,
          seen: note(g, "window", "window close seen", [`Saw ${the(name)} close by itself`, `${The(name)} slid shut on its own`]),
          heard: note(g, "window", "window close heard", ["Heard a window slide shut", "A window closed somewhere"], ["A window again. Closing"]),
          sound: 1.4,
          jolt: 0.2,
          ending,
        };
      }
      window.slam();
      return {
        at,
        seen: note(g, "window", "window slam seen", [`Saw ${the(name)} slam shut`, `Something slammed ${the(name)}`]),
        heard: note(g, "window", "window slam heard", ["Heard a window slam", "Glass rattled. A window slammed"]),
        sight: 1.3,
        sound: 1.8,
        jolt: 0.45,
        ending,
      };
    },
  },
  {
    name: "curtain",
    byStage: ORDINARY,
    cost: 0.15,
    cooldown: 35,
    score: (g) => {
      const window = nearestWindow(g);
      if (!window || window.curtain.isMoving || isTrap(g, window)) return 0;
      const { curtain } = window;
      // Mostly worth doing for an audience.
      return g.world.player.canSee(curtain.center) ? 0.8 : 0.15;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (!window) return null;
      const { curtain } = window;
      const verb = curtain.isOpen ? "close" : "open";
      curtain.toggle();
      return {
        at: curtain.center,
        seen: note(g, "curtain", `curtain ${verb}`, [
          `Saw ${the(window.spec.room.name)} curtain ${verb} by itself`,
          `${The(window.spec.room.name)} curtain moved. ${verb === "open" ? "Opened" : "Closed"}`,
          `Something pulled ${the(window.spec.room.name)} curtain ${verb === "open" ? "open" : "shut"}`,
        ]),
        heard: note(g, "curtain", "curtain heard", ["Heard cloth dragging on a rail", "A curtain moved somewhere"], ["A curtain again"]),
        thin: true,
        jolt: 0.15,
        ending: { done: () => !curtain.isMoving, after: 0.3 },
      };
    },
  },
  {
    // Passing too close to a curtain or a coat, as anybody would: it stirs, sways a little and settles. It's really there, so it
    // goes there to do it. Hardly anything, which is the point of it: the house has a draft, or it hasn't.
    name: "brush",
    byStage: ORDINARY,
    cost: 0.08,
    cooldown: 40,
    score: (g) => {
      const it = brushable(g);
      if (!it) return 0;
      return g.world.player.canSee(it.at) ? 0.9 : 0.1;
    },
    run: (g) => {
      const it = brushable(g);
      if (!it) return null;
      g.position.set(it.stands.x, g.position.y, it.stands.z);
      it.brush(0.45 + 0.4 * Math.random() + 0.25 * g.agitation, Math.random() < 0.5 ? 1 : -1);
      g.world.audio.rustle(it.at);
      const seen = it.coat
        ? note(g, "brush", "coat brushed", ["One of the coats swung on its hook. Like somebody had brushed past", "The coats moved. Nobody near them", "A coat swayed by itself. Then hung still"], ["The coats again"])
        : note(g, "brush", "curtain brushed", [`${The(it.name)} stirred, like somebody had walked past it`, `Something brushed ${the(it.name)}. Window's shut`, `${The(it.name)} moved. Just a little`], ["A curtain moving again"]);
      return { at: it.at, seen, thin: true, jolt: 0.05, ending: { after: 1.2 } };
    },
  },
  {
    // Its idea of their voice, practised where they'll hear it and can't see it (`gags.ts`): the call sign, again and again,
    // closer each time, and the last one right.
    name: "rehearse",
    byStage: NOTICING,
    cost: 0.15,
    cooldown: 600,
    score: (g) => {
      const { player, walkie } = g.world;
      if (g.playerInRoom || g.playerDistance < REHEARSES_FURTHER || g.search || walkie.isBusy || !g.world.isIndoors(player.position)) return 0;
      return g.world.canHear(g.head, REHEARSAL_HEARD, false) && may("rehearse") ? 1.4 : 0;
    },
    run: (g) => {
      happened("rehearse");
      const { audio, clock } = g.world;
      const at = g.head;
      let wait = 0;
      for (const [line, tell] of REHEARSAL(g.world.sign)) {
        const when = wait;
        clock.after(when, () => audio.rehearsal(at, speakingTime(line), line, tell));
        wait += speakingTime(line) + between(TRIES_APART[0], TRIES_APART[1]);
      }
      const heard = note(g, "rehearse", "rehearse", ["Something in the next room was saying my call sign. In my voice. Practising", `It was saying Unit ${g.world.sign} over and over. It got better at it`, "Somebody was practising my voice. The last one was right"]);
      return { at, heard, sound: 1, jolt: 0.2, sounding: () => true, ending: { after: wait } };
    },
  },
  {
    // The rest of the knock it left unfinished, where they are now, from right beside them.
    name: "bits",
    opportune: true,
    cost: 0.3,
    cooldown: 30,
    score: (g) => {
      const { clock, player } = g.world;
      if (!owedBits || clock.time < owedBits.from) return 0;
      if (clock.time > owedBits.until) {
        owedBits = null;
        return 0;
      }
      if (g.search || g.lure || !g.world.isIndoors(player.position)) return 0;
      const spot = bitsAt(g);
      return spot && g.couldBeAt(spot.stands) ? 3 : 0;
    },
    run: (g) => {
      const spot = bitsAt(g);
      if (!spot) return null;
      owedBits = null;
      g.position.set(spot.stands.x, g.position.y, spot.stands.z);
      for (const beat of BITS) g.world.clock.after(beat * KNOCK_BEAT, () => g.world.audio.knock(spot.knock));
      const hiding = g.world.player.hiding;
      const on = !hiding?.isIn ? null : hiding.spot.kind === "wardrobe" ? "the door I'm behind" : hiding.spot.kind === "bed" ? (hiding.spot.place.solid === "table" ? "the table I'm under" : "the bed I'm under") : "right where I was hiding";
      const heard = on
        ? note(g, "bits", "bits hidden", [`Two knocks. On ${on}. It finished it`, `It finished the knock. On ${on}`])
        : note(g, "bits", "bits", ["Two knocks. In here, with me. It finished it", "The last two knocks. Right here", "It finished the knock. In this room"]);
      return { at: spot.knock, heard, sound: 1.4, jolt: 0.55, sounding: () => true, ending: { after: KNOCK_BEAT + 1 } };
    },
  },
  {
    // The toilet, from wherever they are but the bathroom, in the quiet (`gags.ts`). Rare, and never followed up: no water left
    // running, no wet footprints, nothing in the bowl. Their note is as flat as it was.
    name: "flush",
    cost: 0.05,
    cooldown: 600,
    score: (g) => {
      const { bathroom } = g.world.house.rooms;
      const { player } = g.world;
      if (g.room !== bathroom || player.room === bathroom || !g.world.isIndoors(player.position) || g.playerDistance < FLUSH_FURTHER) return 0;
      // For somebody to hear: nothing's funny about one nobody heard.
      return g.world.canHear(toilet(g), FLUSH_SOUND, false) && may("flush") ? 1.5 : 0;
    },
    run: (g) => {
      happened("flush");
      const at = toilet(g);
      g.world.audio.flush(at);
      const heard = note(g, "flush", "flush", ["Somebody flushed the toilet", "The toilet flushed", "Toilet flushed. I'm the only one here"]);
      return { at, heard, sound: FLUSH_SOUND, jolt: 0.1, ending: { after: 5 } };
    },
  },
  {
    // The chair by the bed, or from a window, the swing outside.
    name: "rock",
    cost: 0.2,
    cooldown: 60,
    score: (g) => {
      const { movers, player } = g.world;
      if (g.room === movers.rocker.room) return movers.rocker.isMoving ? 0 : player.room === g.room ? 1.4 : 0.9;
      return movers.swing && nearestWindow(g)?.spec.room === g.world.house.rooms.study && !movers.swing.isMoving ? 0.4 : 0;
    },
    run: (g) => {
      const { movers } = g.world;
      const it = g.room === movers.rocker.room ? movers.rocker : movers.swing!;
      it.push(0.7 + 0.3 * g.agitation);
      const inside = it === movers.rocker;
      return {
        at: it.center,
        seen: inside
          ? note(g, "rock", "rocking seen", ["The rocking chair was rocking. Nobody in it", "Saw the rocking chair move by itself", "The rocking chair was going, as if somebody had just left it"], ["The chair's rocking again"])
          : note(g, "rock", "swing seen", ["The swing outside was going by itself", "Saw the swing move. Nobody on it"]),
        heard: inside ? note(g, "rock", "rocking heard", ["Heard a chair rocking", "Wood creaking, to and fro", "Something was rocking, slowly"], ["That rocking again"]) : undefined,
        sound: 0.9,
        jolt: 0.1,
        sounding: () => it.isMoving,
        ending: { done: () => it.swing < 0.06, after: 0.5 },
      };
    },
  },
  {
    // For the room it's in. The board's in the passage, so whoever gets there in time knows where that was.
    name: "ring",
    byStage: NOTICING,
    cost: 0.25,
    cooldown: 75,
    score: (g) => {
      const { player, movers } = g.world;
      if (g.room === movers.bells.room || !movers.bells.canRing(g.room) || movers.bells.isSwinging(g.room) || !g.world.isIndoors(player.position)) return 0;
      return g.playerInRoom ? 0.25 : 0.9 + 0.4 * g.agitation;
    },
    run: (g) => {
      const { bells } = g.world.movers;
      // Now and then, once it has hold of them, the one that isn't for any room.
      // The motel's room with no number has the key with none.
      // Not once it's in their pocket: the end room's own key then goes unrung (`score`).
      const room = bells.canRing(null) && ((g.world.hold.stage > 1 && Math.random() < NO_ROOM_RINGS) || g.room === g.world.house.rooms["end room"]) ? null : g.room;
      bells.ring(room);
      // At the motel it's the keys behind the desk. A unit is "room 3", the rest "the office".
      const keyFor = (r: Room) => (r.name.startsWith("room ") ? r.name : `${the(r.name)}`);
      const seen = isRoadside
        ? room
          ? note(g, "ring", "key seen", [`The key for ${keyFor(room)} was swinging on its hook. By itself`, `Saw a key swinging ${isStation ? "behind the counter" : "behind the desk"}. For ${keyFor(room)}`, `Somebody wanted the key to ${keyFor(room)}`])
          : note(g, "ring", "key nowhere", ["The key with its number scraped off was swinging", "A key was swinging that isn't for any room", "Somebody wanted a room that isn't there"])
        : room
          ? note(g, "ring", "bell seen", [`The bell for ${the(room.name)} was ringing. By itself`, `Saw a bell swinging in the passage. ${The(room.name)} one`, `Somebody rang from ${the(room.name)}`])
          : note(g, "ring", "bell nowhere", ["The bell with its name scratched out was ringing", "A bell rang that isn't for any room", "Somebody rang from a room that isn't there"]);
      return {
        at: bells.at(room),
        seen,
        heard: isMotel
          ? note(g, "ring", "key heard", ["Keys jingled. Somewhere in the building", "Heard keys on a hook, like somebody checking in", "Somebody wanted a room"], ["Those keys again", "The keys again"])
          : isStation
          ? note(g, "ring", "key heard", ["Keys jingled. Somewhere in the building", "Heard keys on a hook, out in the shop", "Somebody wanted a key"], ["Those keys again", "The keys again"])
          : note(g, "ring", "bell heard", ["A bell rang. Somewhere in the house", "Heard a small bell, like for a servant", "Somebody rang for someone"], ["That bell again", "It rang again"]),
        sound: 1.1,
        // A bell is all top: a wall takes 20 dB and more off one.
        thin: true,
        jolt: 0.25,
        sounding: () => bells.isSwinging(room),
        ending: { done: () => !bells.isSwinging(room), after: 0.5 },
      };
    },
  },
  {
    // A drawer or a cupboard, near it.
    name: "rummage",
    byStage: ORDINARY,
    cost: 0.16,
    cooldown: 35,
    score: (g) => (openablesHere(g).length === 0 ? 0 : g.playerInRoom ? 0.35 : 0.8),
    run: (g) => {
      const here = openablesHere(g).sort((a, b) => Vector3.DistanceSquared(a.center, g.position) - Vector3.DistanceSquared(b.center, g.position));
      const it = here[Math.floor(Math.random() * Math.min(3, here.length))];
      if (!it) return null;
      it.toggle();
      const verb = it.isOpen ? "open" : "shut";
      const came = it.isOpen ? "came open" : "went shut";
      const a = it.name === "oven" ? "an" : "a";
      // Now and then it isn't done.
      const again = here.find((o) => o !== it);
      if (again && Math.random() < 0.4) g.world.clock.after(between(0.9, 1.8), () => !isFinished(g) && again.toggle());
      return {
        at: it.center,
        seen: note(g, "rummage", `rummage ${verb}`, [`Saw ${a} ${it.name} ${verb} by itself`, `In ${the(g.room.name)}, ${a} ${it.name} ${came}. Nobody there`, `Watched ${a} ${it.name} ${verb} on its own`]),
        heard: note(g, "rummage", "rummage heard", ["Heard something being opened. A drawer, maybe", "Somebody was going through things", "Wood on wood, like a drawer"], ["It was going through things again", "Another drawer"]),
        sound: RUMMAGE_HEARD,
        jolt: 0.1,
        ending: { done: () => !it.isMoving, after: 0.5 },
      };
    },
  },
  {
    // Every one of them, without a sound, for whoever comes back.
    name: "ransack",
    byStage: { 0: 0, 1: 0.8, 2: 1.4, 3: 1.6 },
    cost: 0.4,
    cooldown: 200,
    score: (g) => (ransackable(g).length > 0 ? 0.9 + 0.6 * g.agitation : 0),
    run: (g) => {
      const { clock } = g.world;
      const shut = ransackable(g);
      if (shut.length === 0) return null;
      ransacked++;
      for (const it of shut) it.openSilently();
      const since = clock.time;
      const { name } = g.room;
      return {
        at: shut[0].center,
        seen: note(g, "ransack", "ransack", [`Everything in ${the(name)} was open. Every door, every drawer`, `Somebody had opened everything in ${the(name)}. I never heard it`, `${The(name)}. All of it open, all at once`], [`Now everything in ${the(name)}`]),
        sight: 1.4,
        jolt: 0.3,
        lasts: () => shut.filter((it) => it.isOpen).length > shut.length / 2 && clock.time - since < REMEMBERED,
        ending: { after: 0.6 },
      };
    },
  },
  {
    // There's been none in the pipes for years. It goes on until somebody turns it off.
    name: "water",
    byStage: ORDINARY,
    cost: 0.2,
    cooldown: 90,
    score: (g) => (tapHere(g) ? (g.playerInRoom ? 0.5 : 1.2) : 0),
    run: (g) => {
      const tap = tapHere(g);
      if (!tap) return null;
      tap.setRunning(true);
      const { clock } = g.world;
      const since = clock.time;
      const isOn = () => tap.isRunning && clock.time - since < REMEMBERED;
      return {
        at: tap.at,
        seen: note(g, "water", "water seen", [`A tap was running in ${the(g.room.name)}`, `Water running in ${the(g.room.name)}, and nobody there`, `${The(g.room.name)} tap was on. Nobody at it`]),
        heard: note(g, "water", "water heard", ["Heard water running", "A tap was on, somewhere", "Pipes, and then water"], ["Water running again", "Another tap"]),
        sound: 0.9,
        sounding: () => tap.isRunning,
        lasts: isOn,
        ending: { after: 0.6 },
      };
    },
  },
  {
    // Their own notes, back, on its own household's piano: later and from out of sight, then before they get to it, then wrong.
    name: "reply",
    byStage: NOTICING,
    opportune: true,
    fleeting: true,
    cost: 0.25,
    cooldown: 20,
    score: (g) => (replyable(g) ? 0.7 : 0),
    run: (g) => {
      const how = replyable(g);
      if (!how) return null;
      const { piano, clock, hold } = g.world;
      piano.answered = true;
      const isWrong = hold.stage === 3;
      const wrong = Math.floor(1 + Math.random() * (piano.phrase.length - 1));
      const first = piano.phrase[0].at;
      let last = 0;
      piano.phrase.forEach(({ along, at }, i) => {
        const off = isWrong && i === wrong ? (along > 0 ? -WRONG_BY : WRONG_BY) : 0;
        last = 0.3 + (at - first) * (isWrong ? 1.15 : 1);
        clock.after(last, () => piano.play(Math.max(-1, Math.min(1, along + off))));
      });
      const words = isWrong
        ? ["The piano played my notes back. One was wrong", "It played what I'd played on the piano. Nearly", "My notes again, on the piano. Not quite mine"]
        : how === "before"
          ? ["The piano played what I was going to play", "I went back to the piano and it played my notes first", "It got to the piano before me. My notes"]
          : ["Somebody played back what I'd played on the piano", "The piano. My notes, in the same order", "What I played on the piano, played again"];
      return {
        at: piano.mesh.position,
        seen: note(g, "reply", "reply seen", ["The piano played my notes back. Nobody at it", ...words]),
        heard: note(g, "reply", `reply ${isWrong ? "wrong" : how}`, words, ["It played my notes back again"]),
        sound: REPLY_SOUND,
        jolt: how === "before" ? 0.35 : 0.2,
        sounding: () => true,
        ending: { after: last + 1.2 },
      };
    },
  },
  {
    // Their throw, answered: its own household's ball rolls back to them out of sight, sooner as it goes on, and in the last
    // stage out of a room it was never in.
    name: "roll",
    byStage: NOTICING,
    opportune: true,
    fleeting: true,
    cost: 0.25,
    cooldown: 25,
    score: (g) => (rollable(g) ? 0.6 : 0),
    run: (g) => {
      const plan = rollable(g);
      if (!plan) return null;
      const { ball, from, lies } = plan;
      const { player, house, clock } = g.world;
      g.world.habits.thrownBall = null;
      if (from) ball.moveTo(from, 0);
      const start = ball.mesh.position;
      const toward = g.playerInRoom || from ? player.position : (house.links.find((l) => l.rooms.includes(g.room) && l.rooms.includes(player.room))?.point ?? player.position);
      const way = toward.subtract(start);
      way.y = 0;
      const velocity = way.normalize().scale(between(ROLLS[0], ROLLS[1]));
      velocity.y = 0.3;
      ball.launch(velocity, false);
      const since = clock.time;
      const words = from
        ? [`The ball came rolling out of ${the(g.room.name)}. I'd left it in ${the(lies.name)}`, `The ball rolled out of ${the(g.room.name)} to me. It wasn't in there`]
        : ["The ball came rolling back to me", "I threw the ball. It came back, slowly", "Something rolled the ball back"];
      return {
        at: ball.mesh.position,
        seen: note(g, "roll", from ? "roll from" : "roll seen", words),
        heard: note(g, "roll", "roll heard", ["Something rolling, across the floor. Toward me", "Heard the ball. It was coming back"], ["The ball again"]),
        sound: ROLL_SOUND,
        jolt: 0.2,
        sounding: () => !ball.isDone,
        lasts: () => clock.time - since < 3 || !ball.isDone,
        ending: { done: () => ball.isDone, after: 0.4 },
      };
    },
  },
  {
    // It touches them. Only from the second stage, at most twice a visit, and only with it really there: they've kept still a
    // while, in the dark or hidden, and it's near, so it creeps up the last of the way and they're touched from behind. Moving
    // stops it coming. Hidden, it leans on what they're hidden in.
    name: "touch",
    byStage: { 0: 0, 1: 0, 2: 0.8, 3: 1 },
    opportune: true,
    cost: 0.35,
    cooldown: 150,
    score: (g) => (touchable(g) ? 1.4 : 0),
    run: (g) => {
      const how = touchable(g);
      if (!how) return null;
      const { clock, player, heart } = g.world;
      const since = clock.time;
      let done: TouchKind | null = null;
      const goal = how === "lean" ? player.hiding!.spot.front.clone() : behindOf(g.world, TOUCH_FROM);
      const onIt = g.creepTo(how === "lean" ? player.hiding!.spot.room : player.room, goal);
      // A walk it wasn't given isn't one of its two.
      if (!onIt()) return null;
      g.felt++;
      const watch = () => {
        // Put on another walk since (a search, a lure), it isn't this one's to stop.
        if (done || !onIt()) return;
        const moved = how === "lean" ? !player.hiding : !heart.isStill;
        if (moved || clock.time - since > CREEPS_FOR || g.isShowing || isFinished(g)) return void g.halt();
        if (Math.hypot(g.position.x - goal.x, g.position.z - goal.z) > TOUCH_THERE) return void clock.after(0.25, watch);
        done = how === "lean" ? "lean" : player.flashlightOn ? "light" : g.world.hold.stage === 3 && Math.random() < 0.5 ? "shoulder" : "breath";
        g.halt();
        touchThem(g, done);
      };
      clock.after(0.25, watch);
      return {
        at: player.position,
        // Only heard once it's done, as `sounding` says.
        heard: () => TOUCH_NOTES[done ?? "breath"](g),
        sound: 0.6,
        jolt: 0.8,
        sounding: () => done !== null,
        ending: { done: () => done !== null || clock.time - since > CREEPS_FOR + 0.5, after: 1.6 },
      };
    },
  },
  {
    // The lodger kept to his room and listened through the wall. What they've just said on the air comes out of his wireless,
    // switched on by itself, in their voice: later, out of sight, then sooner, and at the end with the words not quite theirs.
    name: "overhear",
    byStage: NOTICING,
    opportune: true,
    fleeting: true,
    cost: 0.25,
    cooldown: 60,
    score: (g) => (overhearable(g) ? 0.7 : 0),
    run: (g) => {
      const sent = overhearable(g);
      if (!sent) return null;
      const { radio, clock, hold, audio } = g.world;
      sent.answered = true;
      const wasOn = radio.on;
      if (!wasOn) radio.setOn(true);
      const at = radio.mesh.position.clone();
      const line = hold.stage === 3 ? g.world.person.leak(sent.text) : sent.text;
      const isWrong = line !== sent.text;
      const seconds = speakingTime(line) * 1.1;
      const switches = radio.switches;
      clock.after(OVERHEARD_AFTER, () => {
        // Switched off in the hiss before it, or while it's said: it goes with the set, as anything on it does.
        if (radio.switches !== switches) return;
        const { cut } = audio.overheard(at, seconds, line, isWrong ? 0.85 : 0.35);
        const until = clock.time + seconds;
        const watch = () => {
          if (radio.switches !== switches) cut();
          else if (clock.time < until) clock.after(0.2, watch);
        };
        watch();
      });
      // Left on, after: to be found hissing, unless it came on early on, when it goes off again as if it never had, unless
      // somebody's switched it since.
      if (!wasOn && hold.stage === 1) clock.after(OVERHEARD_AFTER + seconds + 1.5, () => radio.switches === switches && radio.setOn(false));
      const words = ["The radio came on by itself. It was me. What I'd just said to dispatch", "My own voice, on the radio. What I'd said on the walkie", "The radio in there played me back. Word for word"];
      return {
        at,
        seen: note(g, "overhear", "overhear seen", ["The radio switched itself on, and it was my voice", ...words]),
        heard: note(g, "overhear", isWrong ? "overhear wrong" : "overhear", isWrong ? ["My voice on the radio. What I'd said. Not quite", "The radio had me saying it. Not the way I said it"] : words, ["The radio again. Me again", "Me on the radio again"]),
        sound: OVERHEARD_SOUND,
        jolt: 0.3,
        sounding: () => true,
        ending: { after: OVERHEARD_AFTER + seconds + 0.5 },
      };
    },
  },
  {
    // The patient's hand bell, rung for the nurse. Ring it, and it's rung back for: from where it lies, out of their sight, and
    // at the end in their hand, with it right beside them.
    name: "toll",
    byStage: NOTICING,
    opportune: true,
    fleeting: true,
    cost: 0.25,
    cooldown: 40,
    score: (g) => (tollable(g) ? 0.7 : 0),
    run: (g) => {
      const how = tollable(g);
      if (!how) return null;
      const { habits, audio, clock } = g.world;
      const rung = habits.rungBell!;
      rung.answered = true;
      const at = rung.item.mesh.position;
      if (how === "in hand") {
        audio.servantBell(at);
        return {
          at,
          seen: note(g, "toll", "toll in hand", ["The bell rang in my hand. I wasn't moving it", "The bell I was holding rang. Once", "It rang the bell. In my hand"]),
          sound: 1,
          sight: 1,
          jolt: 0.6,
          ending: { after: 1 },
        };
      }
      audio.servantBell(at);
      clock.after(TOLL_AGAIN, () => audio.servantBell(at));
      return {
        at,
        seen: note(g, "toll", "toll seen", ["The bell rang where I'd left it. Nobody near it", "The hand bell rang by itself"]),
        heard: note(g, "toll", "toll heard", ["The hand bell rang. Twice, the way you'd ring for somebody", "Somebody rang the bell. For me?", "The bell I'd rung, rung back"], ["The bell again", "Ringing for somebody again"]),
        sound: TOLL_SOUND,
        jolt: 0.25,
        sounding: () => true,
        ending: { after: TOLL_AGAIN + 1 },
      };
    },
  },
  {
    // They keep to one spot, where they feel safe. It takes that from them: the lamp they watch by goes, a window opens behind
    // them, or something knocks at their back. And sometimes something's waiting when they come back (`usurp`).
    name: "unsettle",
    byStage: NOTICING,
    opportune: true,
    cost: 0.2,
    cooldown: 40,
    score: (g) => (unsettling(g) ? 1 : 0),
    run: (g) => {
      // Their light only now and then, when there's anything else it could do.
      const plan = unsettling(g, Math.random() < 0.4) ?? unsettling(g);
      if (!plan) return null;
      const { room, world } = g;
      const { player, clock, audio } = world;
      if (plan.way === "lamp") {
        const since = clock.time;
        room.flicker.start(1.2);
        clock.after(1.2, () => {
          if (world.hasSwitched(room, since) || isFinished(g)) return;
          room.setLit(false);
          audio.click(room.light.position);
        });
        g.setBait(plan.camp, room);
        const at = lampSeenAt(g, room);
        return { at, seen: note(g, "lights", "light flicker", [`${The(room.name)} light flickered`, `Lights stuttering in ${the(room.name)}`], [`${The(room.name)} light's going again`]), sight: 1.7, jolt: 0.15, ending: { after: 1.6 } };
      }
      g.setBait(plan.camp, null);
      if (plan.way === "light") {
        const stutter = between(0.8, 1.6);
        player.flicker.start(stutter, between(3, 6));
        return { at: player.position, heard: note(g, "flashlight", "flashlight died", ["My flashlight died", "Flashlight went dead", "Lost my light"], ["My flashlight died again", "My light went. Right where I was sitting"]), sound: 1.6, jolt: 0.3, ending: { after: stutter + 0.3 } };
      }
      if (plan.way === "wall" && plan.at) {
        const at = plan.at;
        const scratches = Math.random() < 0.4;
        const count = Math.floor(between(2, 5));
        let length = 0;
        if (scratches) for (let i = 0; i < count; i++) clock.after((length = i * between(0.35, 0.6)), () => audio.scratch(at));
        else length = g.knock(at);
        const heard = scratches
          ? note(g, "unsettle", "unsettle wall scratch", ["Scratching, inside the wall at my back", "Something scratched the other side of the wall I was leaning on", "Behind me. In the wall. Scratching"])
          : note(g, "unsettle", "unsettle wall knock", ["Something knocked on the other side of the wall. Where my back was", "Knocking, through the wall behind me", "It knocked from the next room. Right where I was leaning"]);
        return { at, heard, sound: 1.4, jolt: 0.4, sounding: () => true, ending: { after: length + 0.6 } };
      }
      if (plan.window) {
        const { window } = plan;
        if (window.curtain.isOpen) window.curtain.toggleSilently();
        window.open();
        window.openedByGhost = true;
        trap = { window, until: clock.time + REMEMBERED };
        return { at: window.center, heard: note(g, "unsettle", "unsettle window", ["A window opened behind me", "Heard a window slide open. Right behind me", "Something opened the window at my back"]), sound: 1.4, jolt: 0.3, ending: { done: () => !window.isMoving, after: 0.4 } };
      }
      const at = nearestWall(room, player.position.subtract(player.forward.scale(1)));
      const length = g.knock(at);
      return { at, heard: note(g, "unsettle", "unsettle knock", ["Something knocked behind me. Right behind me", "Knocking, on the wall at my back", "It knocked on the wall behind me"]), sound: 1.2, jolt: 0.35, sounding: () => true, ending: { after: length + 0.45 } };
    },
  },
  {
    // Come back to the spot they kept to, after it moved them off it, and someone's standing in it: where they stood, facing
    // the way they faced. Or in the doorway they come back through.
    name: "usurp",
    byStage: NOTICING,
    needs: "ways",
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.4,
    cooldown: 30,
    score: (g) => (g.planUsurp() ? 1 : 0),
    run: (g) => {
      g.usurp(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // A few notes, low and slow, with long gaps between them. Never a tune.
    name: "play",
    byStage: NOTICING,
    cost: 0.28,
    cooldown: 110,
    score: (g) => (g.room !== g.world.piano.room ? 0 : g.playerInRoom ? 0.3 : 1.3 + 0.4 * g.agitation),
    run: (g) => {
      const { piano, clock } = g.world;
      const tune = !practised && may("piano") ? "sour" : practised && !playedRight && g.world.hold.stage >= 2 && Math.random() < 0.5 ? "right" : null;
      if (tune) {
        let wait = 0;
        const play = (semitone: number) => {
          const at = wait;
          clock.after(at, () => piano.play(keyAt(TUNE_FROM + semitone), between(0.6, 0.8)));
        };
        if (tune === "sour") {
          happened("piano");
          practised = true;
          for (let attempt = 0; attempt < 2; attempt++) {
            for (let i = 0; i <= SOUR_AT; i++) {
              play(i === SOUR_AT ? TUNE[i] + SOUR : TUNE[i]);
              wait += i === SOUR_AT ? STARTS_AGAIN : TUNE_BEAT;
            }
          }
        } else {
          playedRight = true;
          for (const semitone of TUNE) {
            play(semitone);
            wait += TUNE_BEAT;
          }
        }
        const heard =
          tune === "sour"
            ? note(g, "play", "play sour", ["Somebody's practising the piano. They keep getting the same note wrong", "The piano. The same few notes, and the same wrong one. Twice", "Somebody's learning something on the piano. Badly"])
            : note(g, "play", "play right", ["The piano again. It got it right this time", "That tune on the piano. All of it, this time. Every note right"]);
        return { at: piano.mesh.position, heard, seen: heard, sound: 1.2, jolt: tune === "right" ? 0.35 : 0.1, sounding: () => true, ending: { after: wait + 1.2 } };
      }
      const count = Math.floor(between(1, 5));
      let wait = 0;
      let key = between(LOW_KEYS[0], LOW_KEYS[1]);
      for (let i = 0; i < count; i++) {
        const along = key;
        clock.after(wait, () => piano.play(along, between(0.55, 0.95)));
        if (i < count - 1) wait += between(NOTE_GAP[0], NOTE_GAP[1]);
        key = Math.max(-1, key + between(-0.14, 0.1));
      }
      return {
        // In front of it, since it's solid.
        at: piano.mesh.position,
        seen: note(g, "play", "play seen", ["The piano was playing. Nobody at it", "Saw the piano playing by itself"]),
        heard: note(g, "play", "play heard", ["Somebody touched the piano", "Heard the piano. One note, then another", "A piano, very slow"], ["The piano again", "It was at the piano again"]),
        sound: 1.2,
        jolt: 0.25,
        sounding: () => true,
        ending: { after: wait + 1.2 },
      };
    },
  },
  {
    // So slow that it's mostly found, not seen.
    name: "creep",
    byStage: ORDINARY,
    cost: 0.12,
    cooldown: 30,
    score: (g) => {
      const door = nearestDoor(g);
      if (!door || door.isOpen) return 0;
      return g.world.player.isFacing(door.center, 0.9) ? 0.3 : 1.3;
    },
    run: (g) => {
      const door = nearestDoor(g);
      return door ? easeOpen(g, door) : null;
    },
  },
  {
    // A finger's width, and hardly a sound. Only noted by somebody close, looking right at it, or who knows they'd shut it.
    name: "crack",
    byStage: ORDINARY,
    cost: 0.08,
    cooldown: 35,
    score: (g) => {
      const door = nearestDoor(g);
      return !door || door.isOpen ? 0 : 1.1;
    },
    run: (g) => {
      const door = nearestDoor(g);
      if (!door || door.isOpen) return null;
      const { clock, habits, player } = g.world;
      const { name } = door.spec;
      const since = clock.time;
      const isTheirs = habits.leftShut(door);
      door.crack();
      g.easedDoor = door;
      const seen = isTheirs
        ? note(g, "crack", "crack found", [`I shut ${the(name)}. It's open a crack`, `${The(name)} isn't quite shut. I shut it`, `There's a gap at ${the(name)}. There wasn't`])
        : note(g, "crack", "crack seen", [`${The(name)} came open a crack`, `${The(name)} moved. Only just`, `The latch went on ${the(name)}. There's a gap now`]);
      return {
        at: door.center,
        seen,
        sight: isTheirs ? 0.45 : 0.5,
        facing: 0.975,
        steady: isTheirs ? 1.1 : 0.5,
        lasts: isTheirs ? () => door.isOpen && !door.isWide && !player.hasUsed(door, since) && clock.time - since < REMEMBERED : undefined,
        ending: { done: () => !door.isMoving, after: 0.2 },
      };
    },
  },
  {
    // All the way round, as slowly as if somebody were leaning on it. Not quite all the way.
    name: "gape",
    byStage: NOTICING,
    cost: 0.26,
    cooldown: 70,
    score: (g) => {
      const door = nearestDoor(g);
      if (!door || door.isWide) return 0;
      return g.world.player.canSee(door.center) ? 1.2 : 0.7;
    },
    run: (g) => {
      const door = nearestDoor(g);
      if (!door || door.isWide) return null;
      door.gape();
      return {
        at: door.center,
        seen: note(g, "gape", "gape seen", [`${The(door.spec.name)} swung open, slowly, the whole way round`, `Watched ${the(door.spec.name)} open wide. It took its time`, `${The(door.spec.name)} was opening, and it didn't stop`]),
        heard: note(g, "gape", "gape heard", ["A door opening, for a long time", "Hinges, slow, and they went on and on", "Heard a door go wide open, slowly"], ["That long creak again"]),
        sight: 1.2,
        sound: 0.95,
        jolt: 0.1,
        sounding: () => door.isMoving,
        ending: { done: () => !door.isMoving, after: 0.4 },
      };
    },
  },
  {
    name: "whisper",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 70,
    score: (g) => {
      const { player } = g.world;
      if (g.agitation < 0.15 || g.playerDistance > 5 || g.playerDistance < 0.8) return 0;
      // From behind them, for preference.
      return player.isFacing(g.head, 0.4) ? 0.3 : 1 + g.agitation;
    },
    run: (g) => {
      const { audio, calling } = g.world;
      // Sometimes it's what they've called out.
      const duration = calling.said.length > 0 && Math.random() < WHISPERS_BACK ? audio.whisper(g.head, calling.said[Math.floor(Math.random() * calling.said.length)]) : audio.whisper(g.head);
      const heard = note(g, "whisper", "whisper", ["Something whispered", "Heard whispering. Close", "A whisper. Couldn't make out the words"], ["Whispering again", "It whispered again"]);
      return { at: g.head, heard, sound: 0.8, jolt: 0.25, thin: true, sounding: () => true, ending: { after: duration } };
    },
  },
  {
    name: "scratch",
    cost: 0.2,
    cooldown: 45,
    score: (g) => (g.isMoving || g.playerInRoom ? 0.2 : 0.9),
    run: (g) => {
      const at = nearestWall(g.room, g.head);
      const duration = g.world.audio.scratch(at);
      const heard = note(g, "scratch", "scratching", ["Scratching, inside the wall", "Something scratched at the wall", "Heard nails on plaster"], ["Scratching again"]);
      return { at, heard, sound: 0.85, thin: true, sounding: () => true, ending: { after: duration } };
    },
  },
  {
    name: "sway",
    byStage: ORDINARY,
    cost: 0.15,
    cooldown: 50,
    score: (g) => {
      // A lamp that stands doesn't swing, nor one fixed to the ceiling.
      if (g.room.isSwaying || !g.room.swings) return 0;
      return g.room.lit ? (g.playerInRoom ? 1.3 : 0.7) : 0.15;
    },
    run: (g) => {
      const { room } = g;
      room.sway(0.45 + 0.35 * g.agitation);
      return {
        at: room.light.position,
        seen: note(g, "sway", "lamp swaying", [`${The(room.name)} lamp was swinging`, `Saw ${the(room.name)} lamp start to swing by itself`, `Something had set ${the(room.name)} lamp swinging`], ["A lamp swinging again"]),
        sight: 1.4,
        jolt: 0.1,
        ending: { after: 1.5 },
      };
    },
  },
  {
    // Left where nobody's looking, for them to find. Never noted: it's a sign, like those that were there before.
    name: "print",
    byStage: NOTICING,
    cost: 0.05,
    cooldown: 60,
    score: (g) => (prints >= MAX_PRINTS || g.playerHere || g.agitation < 0.1 ? 0 : 0.6 + 0.5 * g.agitation),
    run: (g) => {
      const mark = [MARK.hand, MARK.hand, MARK.smear, MARK.scratches][Math.floor(between(0, 4))];
      const y = between(1, 1.6);
      const { player, house } = g.world;
      const left = new Scene(g.world).onWall(g.room, 0.35, 0.4, y, (k) => k.picture("mark", mark, [0, y, 0.004], 0.24, 0.3, between(-0.5, 0.5)), { unless: (at) => player.canSee(at) });
      if (!left) return null;
      house.kits.get(g.room)!.build([g.room]);
      prints++;
      return null;
    },
  },
  {
    // What was facing the other way. Only while nobody's looking, and never noted.
    name: "turn",
    cost: 0.05,
    cooldown: 80,
    score: (g) => (turnable(g).length > 0 ? 0.6 : 0),
    run: (g) => {
      const options = turnable(g);
      options[Math.floor(Math.random() * options.length)]?.(g.world.player.position);
      return null;
    },
  },
  {
    // A picture they've had a good look at, while they're looking elsewhere. Never noted, so they've only their memory to go by.
    name: "alter",
    byStage: NOTICING,
    opportune: true,
    cost: 0.05,
    cooldown: 170,
    score: (g) => (g.world.pictures.canAlter ? 0.6 : 0),
    run: (g) => {
      g.world.pictures.alter();
      return null;
    },
  },
  {
    // They stop walking, and it takes a moment longer to.
    name: "echo",
    byStage: NOTICING,
    opportune: true,
    // The moment is under a second after they stop.
    fleeting: true,
    cost: 0.2,
    cooldown: 45,
    score: (g) => {
      const { clock, heart, player } = g.world;
      if (clock.time - heart.stoppedAt > 0.7 || g.isMoving || g.playerDistance > 7 || g.playerDistance < 1) return 0;
      return player.isFacing(g.head, 0.3) ? 0 : 1;
    },
    run: (g) => {
      const { audio, clock } = g.world;
      const at = g.position.clone();
      const steps = Math.random() < 0.3 ? 2 : 1;
      for (let i = 0; i < steps; i++) clock.after(0.15 + i * 0.55, () => audio.ghostStep(at));
      const heard = note(g, "echo", "echo", ["I stopped walking. Something else stopped after me", "One more step, after I'd stopped", "Footsteps, just behind mine. They stopped late"], ["It stopped walking after me again"]);
      return { at, heard, sound: 1.4, jolt: 0.2, ending: { after: 0.4 + (steps - 1) * 0.55 } };
    },
  },
  {
    // Whatever they did, the other way, once they've gone: the lamp they lit is off, the door they shut is open. Or straight
    // away, somewhere else in the house, the same as they just did.
    name: "contrary",
    byStage: NOTICING,
    opportune: true,
    cost: 0.25,
    cooldown: 50,
    score: (g) => {
      const plan = contrariable(g);
      if (!plan) return 0;
      // A door heard copying theirs is something happening, and in a lull that's seldom, whatever's undone unseen.
      const quiet = plan.copy && g.rhythm.name === "lull" ? COPIES_IN_LULL : 1;
      return (isSpiteful(g) ? 0.8 : 0.15) * quiet;
    },
    run: (g) => {
      const plan = contrariable(g);
      if (!plan) return null;
      const { audio, clock, player } = g.world;
      const since = clock.time;
      if (plan.copy) {
        const door = plan.copy;
        undone.set(plan.of, since);
        const shuts = door.isOpen;
        if (shuts) door.shove(between(0.1, 0.35));
        else door.fling(between(0.05, 0.2));
        const heard = shuts
          ? note(g, "contrary", "copy shut", ["I shut a door, and somewhere else a door shut", "A door closed somewhere, right after I closed mine", "I closed the door. Another one closed after it. Like an echo"])
          : note(g, "contrary", "copy open", ["I opened a door, and another one opened somewhere", "Somewhere a door opened, just after I opened mine"]);
        return { at: door.center, heard, sound: 1.2, jolt: 0.15, ending: { done: () => !door.isMoving, after: 0.4 } };
      }
      if (plan.lamp) {
        const room = plan.lamp;
        undone.set(plan.of, since);
        const wasLit = room.lit;
        room.setLit(!wasLit);
        audio.click(room.light.position);
        const seen = wasLit
          ? note(g, "contrary", "contrary off", [`I left ${the(room.name)} light on. It's off`, `${The(room.name)}'s dark. I put that light on`, `Somebody's put ${the(room.name)} light out after me`], ["Another light I left on, off"])
          : note(g, "contrary", "contrary on", [`I turned ${the(room.name)} light off. It's on`, `${The(room.name)} light's on again. I switched it off`, `Somebody's put ${the(room.name)} light back on`], ["Another light I put out, on again"]);
        return { at: viewInto(g, room), seen, sight: 1.3, lasts: () => room.lit !== wasLit && !g.world.hasSwitched(room, since) && clock.time - since < REMEMBERED, ending: { after: 0.4 } };
      }
      const door = plan.door!;
      undone.set(plan.of, since);
      const wasOpen = door.isOpen;
      door.swapSilently();
      const { name } = door.spec;
      const seen = wasOpen
        ? note(g, "contrary", "contrary shut", [`I left ${the(name)} open. It's shut`, `Somebody shut ${the(name)} behind me`], ["Another door I left open, shut"])
        : note(g, "contrary", "contrary open", [`I shut ${the(name)}. It's open`, `${The(name)}'s open again. I shut it`], ["Another door I shut, open"]);
      return { at: door.center, seen, sight: 1.2, lasts: () => door.isOpen !== wasOpen && !player.hasUsed(door, since) && clock.time - since < REMEMBERED, ending: { after: 0.4 } };
    },
  },
  {
    // Something left lying about, gone, and later found where it happened. Never noted: over a visit, things gather there.
    name: "pocket",
    // Seldom before it has noticed them: then it's only things not where they were.
    byStage: { 0: 0.25, 1: 1, 2: 1, 3: 1 },
    cost: 0.05,
    cooldown: 120,
    score: (g) => (isSpiteful(g) && pocketable(g) ? 0.5 : 0),
    run: (g) => {
      const plan = pocketable(g);
      if (!plan) return null;
      pocketed++;
      plan.item.moveTo(plan.at, Math.random() * 6);
      return null;
    },
  },
  {
    // At their back, low: that they did it. What it did, it wants on somebody else, and they're who's here.
    name: "taunt",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 80,
    score: (g) => {
      const { player } = g.world;
      if (!isSpiteful(g) || g.playerDistance > 4.5 || g.playerDistance < 0.8 || player.canSee(g.head)) return 0;
      return player.isFacing(g.head, 0) ? 0.2 : 1.2;
    },
    run: (g) => {
      const { audio } = g.world;
      const at = g.head.clone();
      const duration = audio.whisper(at, ACCUSED[Math.floor(Math.random() * ACCUSED.length)]);
      const heard = note(g, "taunt", "taunt", ["Something whispered that I did it", "A whisper behind me. It said it was me", "It told me I did it. Did what?"], ["It said it was me again", "It keeps saying I did it"]);
      return { at, heard, sound: 0.8, jolt: 0.35, thin: true, sounding: () => true, ending: { after: duration } };
    },
  },
  {
    // Seen far off, and they go to where it stood: it's still there, a step further on, just out of sight. Only asked for by the ghost.
    name: "near",
    cost: 0.25,
    cooldown: 30,
    score: (g) => (g.nearStep && !g.rhythm.isHushed && !g.search ? 1 : 0),
    run: (g) => {
      const at = g.nearStep?.clone();
      if (!at) return null;
      const { audio, clock } = g.world;
      const after = 0.3 + Math.random() * 0.6;
      clock.after(after, () => audio.ghostStep(at));
      const heard = note(g, "near", "near", ["Where I'd seen it, a step. Just past where I could see", "It hadn't gone. One step, just round from where it stood", "I went to where it was. Something moved, a step further on"], ["Still there again, just past where I could see"]);
      return { at, heard, sound: 1.4, jolt: 0.3, ending: { after: after + 0.2 } };
    },
  },
  {
    // What comes of a door of theirs it opened from the other side, chosen by how much it knows of them. Before it has noticed
    // them, the door was never about them: nothing comes in, or its steps go away. Later its steps come in, or its shadow, or
    // it's in the doorway. Nothing coming in at all is always one of them, so that it's never a sequence to learn.
    name: "follow",
    cost: 0.3,
    cooldown: 20,
    score: (g) => (g.intent ? 1 : 0),
    run: (g) => {
      const intent = g.intent;
      if (!intent) return null;
      g.intent = null;
      const { door, room, from } = intent;
      const { world } = g;
      const { stage } = world.hold;
      // Being seen keeps to its own rhythm: never right after the last time, and seldom in a lull.
      const shows = g.sinceShown < FOLLOW_SHOWN_GAP ? 0 : world.visibility * (g.rhythm.name === "lull" ? FOLLOW_IN_LULL : 1);
      const ways: Record<FollowWay, number> = {
        nothing: FOLLOW_WAYS.nothing[stage],
        away: FOLLOW_WAYS.away[stage],
        steps: FOLLOW_WAYS.steps[stage],
        lamp: room.lit && !room.dead ? FOLLOW_WAYS.lamp[stage] : 0,
        shadow: shows * FOLLOW_WAYS.shadow[stage],
        doorway: shows * FOLLOW_WAYS.doorway[stage],
      };
      let left = Math.random() * Object.values(ways).reduce((a, b) => a + b, 0);
      let way = (Object.keys(ways) as FollowWay[]).find((w) => (left -= ways[w]) <= 0) ?? "nothing";
      if (way === "doorway") {
        const stands = Math.random() < STANDS_IN_DOORWAY[stage];
        // Looking round the edge needs them off to the side of the doorway. Square on to it, once it knows them, it stands there.
        const canStand = stage >= 2;
        if ((stands && g.standInDoorway(door, from)) || g.peekThrough(door, from) || (canStand && !stands && g.standInDoorway(door, from))) return null; // noted if and when the player sees it
        way = "steps";
      }
      if (way === "shadow") {
        if (g.castThrough(door)) return null;
        way = "steps";
      }
      const { name } = room;
      if (way === "steps" && g.stepIn(door, room)) {
        const heard = note(g, "footsteps", "steps in", [`Something came in through ${the(door.spec.name)}. I heard it stop`, `Steps, into ${the(name)}. Nobody`, `Footsteps came in the door and stopped. I was the only one in ${the(name)}`], ["It came in again. Footsteps, then nothing"]);
        return { at: g.position, heard, sound: FOOTSTEPS_HEARD, jolt: 0.2, sounding: () => g.isStepping, enough: 2, ending: { done: () => !g.isWalkingAloud, after: 0.3 } };
      }
      if (way === "lamp") {
        g.lingerFor(between(6, 12));
        room.flicker.start(between(0.25, 0.5));
        const seen = note(g, "lights", "light passed", [`${The(name)} light dipped, the way it does when somebody walks past it`, `Something went between me and the lamp. The light dipped`, `The light in ${the(name)} wavered, once`]);
        return { at: lampSeenAt(g, room), seen, sight: 1.7, jolt: 0.15, ending: { after: 0.6 } };
      }
      if (way === "away") {
        const elsewhere = world.rooms.filter((r) => r !== room && r !== from && world.house.links.some((l) => l.rooms.includes(r) && l.rooms.includes(from)));
        if (elsewhere.length) {
          g.walkTo(elsewhere[Math.floor(Math.random() * elsewhere.length)], true);
          g.stepsLeft = Math.round(between(3, 5));
          const heard = note(g, "footsteps", "steps away", ["Footsteps, going away from the door", `Steps, past ${the(door.spec.name)} and away`, "Something walked off. Away from me"]);
          return { at: g.position, heard, sound: FOOTSTEPS_HEARD, sounding: () => g.isStepping, enough: 2, ending: { done: () => !g.isWalkingAloud, after: 0.3 } };
        }
      }
      // It stays just the other side of the door, and nothing comes in.
      g.lingerFor(between(8, 16));
      return null;
    },
  },
  {
    // The door they always shut is open, or the one they always leave is shut. It makes no sound, so it has to be found.
    name: "undo",
    byStage: NOTICING,
    opportune: true,
    cost: 0.3,
    cooldown: 75,
    score: (g) => (undoable(g) ? 0.3 : 0),
    run: (g) => {
      const door = undoable(g);
      if (!door) return null;
      const { name } = door.spec;
      const { clock, player } = g.world;
      const since = clock.time;
      const wasOpen = door.isOpen;
      door.swapSilently();
      const seen = wasOpen
        ? note(g, "undo", "undo shut", [`I left ${the(name)} open. It's shut`, `Somebody shut ${the(name)} after me`, `${The(name)} was open when I left it`], ["Another door I know I left open"])
        : note(g, "undo", "undo open", [`I shut ${the(name)}. It's open`, `I know I shut ${the(name)}`, `${The(name)} was shut when I left it`], ["Another door I know I shut", `I shut ${the(name)}. I always shut them`]);
      return {
        at: door.center,
        seen,
        sight: 1.2,
        lasts: () => door.isOpen !== wasOpen && !player.hasUsed(door, since) && clock.time - since < REMEMBERED,
        ending: { after: 0.5 },
      };
    },
  },
  {
    // The lamp they always light won't come on. It does once they've gone.
    name: "deaden",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 110,
    score: (g) => (canDeaden(g) ? 1.5 : 0),
    run: (g) => {
      const { room, world } = g;
      const { clock, player, switches } = world;
      const lamp = switches.find((s) => s.room === room);
      if (!lamp) return null;
      const since = clock.time;
      if (room.lit) room.setLit(false);
      room.dead = true;
      const isTried = () => player.hasUsed(lamp, since);
      revive(g, room, isTried);
      const heard = note(g, "deaden", "dead lamp", [`${The(room.name)} light won't come on`, `Tried ${the(room.name)} light. Nothing`, `${The(room.name)} switch does nothing. It worked before`], [`Now ${the(room.name)} light won't come on either`]);
      return { at: lamp.mesh.position, heard, sound: 1.8, sounding: isTried, lasts: () => room.dead, ending: { after: 0.6 } };
    },
  },
  {
    // At the board, it pulls the fuse for where they are: that whole stretch of the house goes dark at once, switches and all.
    name: "fuse",
    byStage: { 0: 0, 1: 0.4, 2: 1, 3: 1.2 },
    cost: 0.35,
    cooldown: 200,
    score: (g) => (fusable(g) ? (g.world.weather.kind === "storm" ? STORM_FUSES : 1) : 0),
    run: (g) => {
      const { fuses, clock } = g.world;
      if (!fuses || !fusable(g)) return null;
      // To the board first, quietly: it pulls it where it is, and only if they're still away from it once it's there.
      const since = clock.time;
      let lit: Room[] = [];
      let pulled: Circuit | null = null;
      const onIt = g.creepTo(fuses.room, fuses.at);
      const watch = () => {
        // Put on another walk since (a search, a lure), it isn't this one's to stop.
        if (!onIt()) return;
        const circuit = fusable(g);
        if (!circuit || clock.time - since > FUSE_WITHIN || g.isShowing) return void g.halt();
        if (Math.hypot(g.position.x - fuses.at.x, g.position.z - fuses.at.z) > FUSE_THERE) return void clock.after(0.25, watch);
        g.halt();
        lit = circuit.rooms.filter((r) => r.lit);
        fuses.pull(circuit);
        pulled = circuit;
      };
      clock.after(0.25, watch);
      const which = () => (lit.length > 1 ? `${the(lit[0].name)} and ${the(lit[1].name)}` : the(lit[0]?.name ?? "hallway"));
      return {
        at: g.world.player.position.clone(),
        // Only heard once it's done, as `sounding` says.
        heard: () =>
          note(
            g,
            "fuse",
            "fuse",
            [`Every light went at once, ${which()}. Then something clinked, back at the fuse board`, `The lights went out together, ${which()}. A fuse. I didn't touch anything`, `${The(lit[0]?.name ?? "hallway")} went dark, and the rest on that side with it. The switches do nothing`],
            ["The fuse again", "Another fuse. That whole side's dark", "Out again, all at once"],
          )(),
        sound: 0.9,
        jolt: 0.5,
        sounding: () => pulled !== null,
        // Going on while it gets there, and then for as long as the fuse is out.
        lasts: () => (pulled === null ? clock.time - since < FUSE_WITHIN + 0.5 : fuses.isOut(pulled)),
        ending: { done: () => pulled !== null || clock.time - since > FUSE_WITHIN + 0.5, after: 1.2 },
      };
    },
  },
  {
    // It has stood where they stand.
    name: "stand",
    byStage: NOTICING,
    needs: "ways",
    cost: 0.25,
    cooldown: 100,
    score: (g) => (stands < MAX_STANDS && standable(g) ? 1.4 : 0),
    run: (g) => {
      const place = standable(g);
      if (!place) return null;
      const { spot, feet } = place;
      spot.taken = true;
      leaveFeet(g, spot, feet);
      stands++;
      const { clock } = g.world;
      const since = clock.time;
      const seen = feet.isBehind
        ? note(g, "stand", "stand behind", ["Bare feet on the floor, right behind where I'd been standing", "Two footprints, just behind where I stood"], ["It's stood behind where I stood here, too"])
        : note(g, "stand", "stand facing", ["Bare feet on the floor, toes toward where I'd been standing", "Two footprints, facing the place where I stood"], ["It's stood facing my place here, too"]);
      return { at: feet.at, seen, sight: 0.6, lasts: () => clock.time - since < REMEMBERED, ending: { after: 0.6 } };
    },
  },
  {
    // Bare feet inside their muddy bootprints, the same stride, for a room or two. Never noted: theirs to find, or not.
    name: "tread",
    byStage: NOTICING,
    needs: "ways",
    cost: 0.2,
    cooldown: 120,
    score: (g) => (treadable(g) ? 1.2 : 0),
    run: (g) => {
      const walk = treadable(g);
      if (!walk) return null;
      g.world.tracks.tread(walk);
      treads++;
      return null;
    },
  },
  {
    // The line's been dead for years. It's from wherever it is to the hallway.
    name: "phone",
    byStage: NOTICING,
    cost: 0.25,
    cooldown: 170,
    score: (g) => {
      const { telephone, player, walkie } = g.world;
      if (phoned >= MAX_PHONED || telephone.isRinging || walkie.isBusy || walkie.isTaping || g.lure || !g.world.isIndoors(player.position)) return 0;
      return g.room === telephone.room ? 0 : 0.8 + 0.5 * g.agitation;
    },
    run: (g) => {
      const { telephone, roomPhones, player } = g.world;
      phoned++;
      // In a unit of the motel it's the telephone by their bed, from the room it's in (`roomPhones.ts`).
      const theirs = roomPhones.find((p) => p.room === player.room && p.room !== g.room);
      if (theirs) {
        theirs.ring(g.room);
        const rang = note(g, "phone", "room phone", ["The telephone by the bed rang", `The telephone in ${the(theirs.room.name)} is ringing. Nobody has this number`, "The room telephone. There's nobody on the switchboard"], ["The room telephone again", "It's ringing my room again"]);
        return { at: theirs.at, heard: rang, sound: 1.8, thin: true, jolt: 0.3, sounding: () => theirs.isRinging, ending: { done: () => !theirs.isRinging, after: 0.6 } };
      }
      telephone.ring(undefined, g.room);
      const heard = note(g, "phone", "phone", isMotel ? ["The telephone rang. It's off the hook", "The telephone's ringing. That line's been dead for years", "Somebody rang the front desk"] : isStation ? ["The telephone rang. It's off the hook", "The telephone's ringing. That line's been dead for years", "Somebody rang the garage"] : ["The telephone rang. It's off the hook", "The telephone's ringing. That line's been dead for years", "Somebody rang the house"], ["The telephone again", "It rang again. I know it's off the hook"]);
      return { at: telephone.at, heard, sound: 1.8, thin: true, jolt: 0.3, sounding: () => telephone.isRinging, ending: { done: () => !telephone.isRinging, after: 0.6 } };
    },
  },
  {
    // Something they said, on a wall, for them to find.
    name: "scrawl",
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.6 },
    cost: 0.2,
    cooldown: 110,
    score: (g) => (scrawls < MAX_SCRAWLS && !g.playerHere && g.world.notebook.noticed.length > 2 ? 0.9 : 0),
    run: (g) => {
      const { notebook, clock, testimony } = g.world;
      const said = [...notebook.noticed.slice(-8), ...testimony.calls.slice(-1)];
      const which = said[Math.floor(Math.random() * said.length)];
      const { text } = which;
      // It may be one of its own calls, which they'd never heard the words of.
      const isTheirs = which !== testimony.calls.at(-1);
      const at = scrawl(g.world, g.room, text);
      if (!at) return null;
      scrawls++;
      const since = clock.time;
      const seen = !isTheirs ? note(g, "scrawl", "scrawl call", ["There's writing on the wall, in something wet. It's put as if I'd said it", "Somebody's written on the wall. It sounds like me. I never said it"], ["More on the wall that I never said"]) : note(g, "scrawl", "scrawl", ["What I told dispatch is on the wall. Word for word", "Somebody's written down what I said. On the wall", "That's my note. It's on the wall, in something wet"], ["Another of mine, on the wall"]);
      return { at, seen, sight: 1.6, jolt: 0.3, lasts: () => clock.time - since < REMEMBERED, ending: { after: 0.6 } };
    },
  },
  {
    // Something somebody left, that they've put down: turned, moved, or taken to where it happened. Its own, mostly.
    name: "tend",
    opportune: true,
    fleeting: true,
    cost: 0.14,
    cooldown: 35,
    score: (g) => {
      const thing = g.world.keepsakes.tendable(g.room);
      return thing ? (thing === g.world.keepsakes.own ? 0.25 : 0.03) : 0;
    },
    run: (g) => {
      const { clock, keepsakes } = g.world;
      const thing = keepsakes.tendable(g.room);
      if (!thing) return null;
      const { name } = thing.mesh;
      const left = g.room;
      const room = keepsakes.tend(thing);
      if (!room) return null;
      const since = clock.time;
      const isSame = room === left;
      const seen = isSame
        ? note(g, "tend", "tend moved", [`I didn't leave ${the(name)} there`, `${The(name)}'s been moved. I put it down myself`, `${The(name)} isn't where I put it`], [`It's moved ${the(name)} again`])
        : note(g, "tend", "tend carried", [`I left ${the(name)} in ${the(left.name)}. It's in here`, `${The(name)} is in ${the(room.name)}. I put it in ${the(left.name)}`, `Something carried ${the(name)} to ${the(room.name)}`]);
      // Put down, it takes a moment to settle.
      return { at: thing.mesh.position, seen, sight: isSame ? 0.7 : 1, jolt: 0.15, lasts: () => (thing.isResting || clock.time - since < 2) && thing.leftIn === null && clock.time - since < 2 * REMEMBERED, ending: { after: 0.6 } };
    },
  },
  {
    // What they've called out, in their own voice.
    name: "parrot",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 120,
    score: (g) => {
      const { calling, player, walkie } = g.world;
      if (!onHostsSet(g) || parroted >= MAX_PARROTED || calling.said.length < 2 || g.playerDistance < 3 || !walkie.canCallIn || !walkie.isFree || !g.world.isIndoors(player.position)) return 0;
      return g.world.canHear(g.head, 1.3, false) ? 0.8 + 0.5 * g.agitation : 0;
    },
    run: (g) => {
      const { calling, walkie } = g.world;
      parroted++;
      calling.isEchoed = true;
      walkie.echo(calling.said[Math.floor(Math.random() * calling.said.length)]);
      const heard = note(g, "parrot", "parrot", ["Somebody called out what I called out. In my voice", "I heard myself, in another room, calling", "It's calling, now. It's got my voice"], ["It's calling again, as me"]);
      return { at: g.head, heard, sound: 1.3, jolt: 0.2, sounding: () => true, ending: { after: 2.4 } };
    },
  },
  {
    // As somebody small would, somewhere else in the house.
    name: "sob",
    byStage: NOTICING,
    cost: 0.15,
    cooldown: 110,
    score: (g) => (g.playerInRoom || g.isMoving || g.playerDistance > 6 ? 0 : 0.9),
    run: (g) => {
      const at = new Vector3(g.position.x, 0.7, g.position.z);
      const text = makeSmallSound(g.world, at);
      if (!text) return null;
      return { at, heard: () => text, sound: SMALL_SOUND, jolt: 0.1, ending: { after: 0.8 } };
    },
  },
  {
    // With the last 12's camera, wherever it's lying.
    name: "snap",
    byStage: NOTICING,
    cost: 0.25,
    cooldown: 160,
    score: (g) => (g.world.camera.canGoOff(g) ? (g.world.player.canSee(g.head) ? 2 : 1) : 0),
    run: (g) => {
      const at = g.flash();
      const heard = note(g, "snap", "snap", ["The last 12's camera went off. By itself", "Something took a picture", "Heard a camera. Nobody's holding it"], ["The camera again"]);
      return { at, heard, sound: 1, jolt: 0.25, ending: { after: 1.6 } };
    },
  },
  {
    // A curtain they drew is open.
    name: "bare",
    byStage: NOTICING,
    opportune: true,
    cost: 0.25,
    cooldown: 75,
    score: (g) => (bareable(g) ? 0.3 : 0),
    run: (g) => {
      const window = bareable(g);
      if (!window) return null;
      const { curtain, spec } = window;
      const { name } = spec.room;
      const { clock, player } = g.world;
      const since = clock.time;
      curtain.toggleSilently();
      const seen = note(g, "bare", "bare", [`I drew ${the(name)} curtain. It's open`, `Somebody opened ${the(name)} curtain after me`, `${The(name)} curtain was drawn when I left it`], ["Another curtain I know I drew", `I drew ${the(name)} curtain. I always draw them`]);
      return {
        at: curtain.center,
        seen,
        lasts: () => curtain.isOpen && !player.hasUsed(curtain, since) && clock.time - since < REMEMBERED,
        ending: { after: 0.5 },
      };
    },
  },
  {
    // A window is open behind its drawn curtain, for them to come and shut. Never noted, or it would give itself away.
    name: "veil",
    byStage: NOTICING,
    opportune: true,
    cost: 0.2,
    cooldown: 150,
    score: (g) => (veilable(g) ? 0.3 : 0),
    run: (g) => {
      const window = veilable(g);
      if (!window) return null;
      if (window.curtain.isOpen) window.curtain.toggleSilently();
      if (!window.isOpen) window.openSilently();
      window.openedByGhost = true;
      trap = { window, until: g.world.clock.time + REMEMBERED };
      return null;
    },
  },
  {
    // They throw something. So does it, out of sight.
    name: "mimic",
    byStage: NOTICING,
    opportune: true,
    fleeting: true,
    cost: 0.3,
    cooldown: 60,
    score: (g) => (mimicable(g) ? 0.2 : 0),
    run: (g) => {
      const item = mimicable(g);
      if (!item) return null;
      const { room, world } = g;
      const { player, house, habits, clock } = world;
      const isTheirs = item === habits.lastThrow?.item;
      const back = g.playerInRoom ? player.position : house.links.find((l) => l.rooms.includes(room) && l.rooms.includes(player.room))?.point;
      const angle = between(0, Math.PI * 2);
      let direction = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      // Worked up, it gives them back their own.
      const isReturned = isTheirs && !!back && Math.random() < g.agitation;
      if (isReturned) {
        direction = back.subtract(item.mesh.position);
        direction.y = 0;
        direction.normalize();
      }
      const velocity = direction.scale(between(3.5, 5.5) * item.heft);
      velocity.y = between(1.5, 2.5) * item.heft;
      item.launch(velocity, false);
      const { name } = item.mesh;
      const since = clock.time;
      // It starts out of sight, but may come flying into it.
      const seen = isReturned ? note(g, "mimic", "mimic returned", [`${The(name)} I threw came flying back`, `I threw ${the(name)}. Something threw it back`], ["It threw that back, too"]) : undefined;
      const heard = note(g, "mimic", "mimic heard", ["I threw something. Then something else did", "Something landed, just after mine had", "I threw something. There was a second thud, right after"], ["I threw something, and it did it again", "It threw something after me again"]);
      return { at: item.mesh.position, seen, heard, sound: MIMIC_SOUND, jolt: 0.3, sounding: () => clock.time - since > LANDS_BY || item.isDone, ending: { done: () => item.isDone, after: 0.3 } };
    },
  },
  {
    // It wants the dark: a lamp glares, and goes out.
    name: "flare",
    wantedBy: "fire",
    opportune: true,
    cost: 0.35,
    cooldown: 50,
    score: (g) => (g.room.lit && (g.playerInRoom || g.world.player.canSee(viewInto(g, g.room))) ? 0.4 : 0),
    run: (g) => {
      const { room, world } = g;
      const at = lampSeenAt(g, room);
      room.flicker.surge(FLARES_FOR, FLARE);
      world.audio.surge(room.light.position, FLARES_FOR);
      const since = world.clock.time;
      world.clock.after(FLARES_FOR, () => {
        if (!room.lit || world.hasSwitched(room, since) || isFinished(g)) return;
        room.setLit(false);
        world.audio.click(room.light.position);
      });
      return {
        at,
        seen: note(g, "flare", "flare", [`${The(room.name)} lamp glared, and went out`, `${The(room.name)} light got brighter and brighter. Then it went`, `Too much light in ${the(room.name)}, then none`], [`${The(room.name)} lamp flared up as well`]),
        sight: 2,
        jolt: 0.2,
        ending: { after: FLARES_FOR + 0.4 },
      };
    },
  },
  {
    // It's still wet. What it leaves dries up.
    name: "drip",
    wantedBy: "drowned",
    cost: 0.2,
    cooldown: 55,
    // Thin, so it has to be near to be heard: a little likelier there, no more. At 4 it outdrew everything near them, and a motel
    // visit dripped five to seven times.
    score: (g) => (g.isMoving ? 0 : g.playerDistance < 6 ? 1.5 : 0.7),
    run: (g) => {
      const at = g.position.clone();
      const count = Math.floor(between(5, 9));
      for (let i = 0; i < count; i++) g.world.clock.after(i * DRIP_GAP * between(0.85, 1.15), () => g.world.audio.drip(at));
      leaveWetPrints(g);
      const heard = note(g, "drip", "dripping", ["Something was dripping", "Dripping, on the floor somewhere", "Heard water drip. Couldn't find where"], ["Dripping again"]);
      return { at, heard, sound: 1, thin: true, sounding: () => true, ending: { after: count * DRIP_GAP } };
    },
  },
  {
    // It wants someone shut in, as it was.
    name: "shut in",
    byStage: NOTICING,
    wantedBy: "shut away",
    opportune: true,
    cost: 0.45,
    cooldown: 100,
    score: (g) => {
      if (g.agitation < 0.15) return 0;
      const doors = doorsAround(g);
      // It has to be in there with them, or at one of the doors.
      const isThere = g.playerInRoom || doors.some((d) => d.rooms.includes(g.room));
      return isThere && doors.some((d) => d.isOpen) && doors.every((d) => !d.isMoving) ? 0.4 : 0;
    },
    run: (g) => {
      const { audio, clock, player } = g.world;
      const doors = doorsAround(g);
      const { room } = player;
      for (const door of doors) if (door.isOpen) door.shove(0.6);
      // Doors wait for whoever's in their way, so they may get out, or stop it.
      const bolt = (tries: number) => {
        // Not once it's being read to, or it's gone.
        if (g.isAtRest || g.world.reading.isOn || player.room !== room || doors.some((d) => d.isOpen)) return;
        if (doors.some((d) => d.isMoving)) {
          if (tries > 0) clock.after(0.3, () => bolt(tries - 1));
          return;
        }
        for (const door of doors) {
          door.holdShut(between(8, 13));
          audio.bolt(door.center);
        }
        const text = note(g, "shut in", "shut in", [`${The(room.name)} shut itself up, with me in it`, `Something closed ${the(room.name)} and bolted it`, `I was shut in ${the(room.name)}`], [`Shut in again. ${The(room.name)}`]);
        g.noteSight(text(), "shut in", 2, 0.5, undefined, false, room.name);
      };
      clock.after(1, () => bolt(8));
      return null; // noted if they're shut in
    },
  },
  {
    // It wants to be looked at, and stops once it is.
    name: "beckon",
    wantedBy: "vanished",
    opportune: true,
    cost: 0.25,
    cooldown: 55,
    score: (g) => {
      const { player } = g.world;
      if (g.isMoving || g.playerDistance > 6 || g.playerDistance < 1) return 0;
      return !player.isFacing(g.head, 0) && player.hasLineOfSight(g.head) ? 0.4 : 0;
    },
    run: (g) => {
      const { world } = g;
      const at = g.head;
      const count = Math.floor(between(4, 8));
      let done = false;
      const tap = (left: number) => {
        if (g.isAtRest || world.reading.isOn) {
          done = true;
          return;
        }
        if (isFaced(g, at)) g.agitation = Math.max(0, g.agitation - GIVEN);
        else if (left === 0) g.agitation = Math.min(1, g.agitation + IGNORED);
        else {
          for (const beat of [0, 0.16]) world.clock.after(beat, () => world.audio.knock(at));
          world.clock.after(BECKON_GAP, () => tap(left - 1));
          return;
        }
        done = true;
      };
      tap(count);
      const heard = note(g, "beckon", "beckoning", ["Two taps, behind me", "Something tapped behind me, twice", "Something wanted me to turn around"], ["Those two taps again, behind me"]);
      return { at, heard, sound: 1.2, jolt: 0.2, ending: { done: () => done, after: 0.4 } };
    },
  },
  {
    // It wants to be believed, and goes through it again.
    name: "fall",
    byStage: NOTICING,
    wantedBy: "killed",
    cost: 0.4,
    cooldown: 90,
    score: (g) => (g.playerInRoom || g.isMoving || g.agitation < 0.15 ? 0 : 2.2),
    run: (g) => {
      const { audio, clock } = g.world;
      const at = g.position.clone();
      const steps = Math.floor(between(4, 7));
      for (let i = 0; i < steps; i++) clock.after(i * 0.28, () => audio.ghostStep(at));
      const hits = steps * 0.28 + 0.15;
      clock.after(hits, () => audio.struck(at));
      clock.after(hits + 0.35, () => audio.bodyFall(at));
      clock.after(hits + 2, () => audio.swish(at));
      const heard = note(g, "fall", "falling", ["Somebody running, then a blow, and nothing", "Someone went down, in another room", "A struggle. It was over very fast"], ["The same fall again. The same way"]);
      return { at, heard, sound: 1.5, jolt: 0.2, sounding: () => true, ending: { after: hits + 2.8 } };
    },
  },
  {
    // It wants them to stay.
    name: "latch",
    byStage: NOTICING,
    wantedBy: "left",
    opportune: true,
    cost: 0.35,
    cooldown: 80,
    score: (g) => {
      const { frontDoor, heart, hold, house } = g.world;
      // Calm, they can walk out.
      if (hold.stage === 3 && !heart.isScared) return 0;
      if (!g.canHoldExit || !isByFrontDoor(g) || g.world.player.room !== house.rooms.hallway) return 0;
      if (!g.world.isIndoors(g.world.player.position) || frontDoor.isOpen || frontDoor.isMoving) return 0;
      const isThere = g.playerInRoom || house.links.some((l) => l.rooms.includes(g.room) && l.rooms.includes(house.rooms.hallway));
      return isThere ? 0.4 : 0;
    },
    run: (g) => {
      const { audio, frontDoor } = g.world;
      g.holdExit();
      audio.bolt(frontDoor.center);
      const heard = note(g, "latch", "latch", ["The front door locked itself", "Heard the front door lock. I was standing in front of it", "The latch on the front door turned. Nobody there"], ["The front door locked itself again"]);
      return { at: frontDoor.center, heard, sound: 1.6, jolt: 0.25, ending: { after: 0.6 } };
    },
  },
  {
    name: "watch",
    likelier: STANDS,
    byStage: PRESENTING,
    visible: true,
    cost: 0.8,
    cooldown: 90,
    startles: true,
    score: (g) => {
      const window = nearestWindow(g);
      if (!window || g.agitation < 0.2 || !g.canWatchThrough(window) || !g.couldBeAt(window.outside)) return 0;
      return g.world.player.canSee(window.outside) ? 0.4 : 1.6;
    },
    run: (g) => {
      const window = nearestWindow(g);
      if (window) g.manifest(window); // noted if and when the player sees it
      return null;
    },
  },
  {
    name: "appear",
    likelier: STANDS,
    byStage: PRESENTING,
    visible: true,
    cost: 0.9,
    cooldown: 90,
    startles: true,
    score: (g) => {
      const at = g.agitation < 0.3 ? null : g.planAppearance();
      if (!at) return 0;
      const head = at.add(new Vector3(0, 1.6, 0));
      // Better to be found than to pop into view, and best found by someone on their way there.
      const coming = !g.world.heart.isStill && g.world.player.isFacing(head, 0.8);
      return (g.world.player.canSee(head) ? 0.4 : 2.5) * (coming ? 1.5 : 1);
    },
    run: (g) => {
      g.appear(); // noted if and when the player sees it
      return null;
    },
  },
  {
    name: "peek",
    likelier: PEEKS,
    byStage: CURIOUS,
    visible: true,
    opportune: true,
    // A doorway it could peek round from where they are comes only a tenth of the time, so drawn two at a time it hardly ever
    // met one (2026-12-01): weighed every moment there's a chance, like far off, so it's lower. At half it was most of what any
    // of them did, and crowded out what each keeps to.
    fleeting: true,
    cost: 0.3,
    cooldown: 55,
    score: (g) => {
      const plan = g.planPeek();
      if (!plan) return 0;
      // Best where they might catch it from the corner of their eye, and not where they'd watch it come out. Off to the side of
      // their view it waits there for them to turn (about five seconds), so that's nearly as good: at 0.04 it hardly ever came.
      if (g.world.player.isFacing(plan.out, 0.95)) return 0.05;
      return 0.25 * (g.world.player.canSee(plan.out) ? 1 : PEEK_UNSEEN) * fartherIsBetter(plan.out, g);
    },
    run: (g) => {
      g.peek(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // At a window with them on the other side of it, sometimes upside down.
    name: "pane",
    likelier: PEEKS,
    byStage: CURIOUS,
    visible: true,
    opportune: true,
    fromOutside: true,
    cost: 0.3,
    cooldown: 100,
    score: (g) => emerging(g, g.planPane()),
    run: (g) => {
      g.pane(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // From behind the furniture, through a window or a doorway or across the room.
    name: "lurk",
    likelier: PEEKS,
    byStage: CURIOUS,
    visible: true,
    opportune: true,
    fromOutside: true,
    cost: 0.3,
    cooldown: 90,
    score: (g) => emerging(g, g.planLurk()),
    run: (g) => {
      g.lurk(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // In place of something shaped enough like it. Only in a dark room, with their flashlight off or failing.
    name: "guise",
    likelier: SHOWS,
    byStage: NOTICING,
    visible: true,
    opportune: true,
    cost: 0.3,
    cooldown: 80,
    score: (g) => g.planGuise()?.worth ?? 0,
    run: (g) => {
      g.guise(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // At the far end of a dark room, or in a corner of it. Only with no light at all, and not for long.
    name: "loom",
    likelier: STANDS,
    byStage: later(NOTICING),
    visible: true,
    opportune: true,
    cost: 0.35,
    cooldown: 70,
    score: (g) => 0.6 * (g.planLoom()?.worth ?? 0),
    run: (g) => {
      g.loom(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Playing together: the other officer in a doorway in the dark, light off, not answering, with the real one well away
    // (`uniform.ts`). A light on it, or coming close, and there's nobody. Rare, so that a shape in a cap is usually them.
    name: "uniform",
    likelier: STANDS,
    byStage: later(NOTICING),
    needs: "ways",
    visible: true,
    opportune: true,
    cost: 0.5,
    cooldown: 240,
    score: (g) => (uniforms >= MAX_UNIFORMS ? 0 : 0.5 * (g.planUniform()?.worth ?? 0)),
    run: (g) => {
      uniforms++;
      g.uniform(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // In their own room, in a corner or against a wall: with a lamp on only out of their sight, for them to turn round to, and in
    // the dark at the edge of their view as well, never in their beam. Rare, and the dark sooner than the light.
    name: "present",
    likelier: STANDS,
    byStage: { 0: 0, 1: 1, 2: 1, 3: 1.1 },
    visible: true,
    opportune: true,
    cost: 0.8,
    cooldown: 150,
    score: (g) => {
      if (presents >= MAX_PRESENTS) return 0;
      const plan = g.planPresent();
      if (!plan || (!plan.dark && g.world.hold.stage < 2)) return 0;
      return plan.dark ? PRESENT_DARK : PRESENT_LIT;
    },
    run: (g) => {
      presents++;
      g.present(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Already standing in a corner of a room they come into: one whose shut door they've opened, or a dark one through an open
    // doorway, or somewhere dark ahead as they run. Only when offered (`Ghost.opened`, `watchForWaiting`), which rolls the chance.
    name: "within",
    likelier: STANDS,
    visible: true,
    cost: 0.6,
    cooldown: 120,
    score: (g) => (g.planWithin() ? 1 : 0),
    run: (g) => {
      g.within(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // In another room, far off, for the corner of their eye. Gone almost as soon as they look straight at it.
    name: "afar",
    likelier: STANDS,
    byStage: later(NOTICING),
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.3,
    cooldown: 100,
    // Weighed every moment there's a chance, where most are weighed two at a time, so it's lower than the others.
    score: (g) => 0.3 * (g.planAfar()?.worth ?? 0),
    run: (g) => {
      g.standAfar(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // In the gap of a door left ajar onto a dark room: mostly a darker dark well back, now and then right behind the door. A
    // long look doesn't end it. Before it has noticed them it's only standing in there.
    name: "gap",
    likelier: PEEKS,
    byStage: { 0: 0.6, 1: 1, 2: 1.2, 3: 1.1 },
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.25,
    cooldown: 90,
    // Weighed every moment there's a chance, like far off.
    score: (g) => 0.5 * (g.planGap()?.worth ?? 0),
    run: (g) => {
      g.standInGap(); // noted if and when the player has a long look
      return null;
    },
  },
  {
    // Into somewhere a person would hide, by itself, while they're elsewhere (`den.ts`): under a bed, behind a shower curtain,
    // in a wardrobe. It's really in there, and mostly nobody ever knows. Getting in is heard six times in ten, like cloth.
    name: "den",
    byStage: { 0: 0.5, 1: 1, 2: 1.2, 3: 1.2 },
    // Not `visible`: it's mostly never seen, and belongs to the quiet (`UNSEEN` in `rhythm.ts`), not to when it shows itself.
    opportune: true,
    cost: 0.2,
    cooldown: 300,
    // Half as ready each time: a visit has one, or two, and a long one a third.
    // Whoever hid as a child or kept out of sight in life (`person.ts`) is twice as ready to.
    score: (g) => ((0.4 * (g.planDen()?.worth ?? 0)) / 2 ** g.dens) * (g.world.person.has("hides") ? 2 : 1),
    run: (g) => {
      const spot = g.den();
      if (!spot || Math.random() > 0.6) return null;
      g.world.audio.rustle(spot.eye);
      const heard = note(g, "den", "den in", [`Something moved in ${the(spot.room.name)}. Like cloth`, `A rustle from ${the(spot.room.name)}, and then nothing`, `Something shifted in ${the(spot.room.name)}`], ["That rustle again"]);
      return { at: spot.eye, heard, thin: true, sound: 0.6, ending: { after: 1 } };
    },
  },
  {
    // As far down their passage as they can see, straight ahead, while their flashlight stutters or is out. With the far end
    // dark it's a shape there in the flashes; with a lamp on down there it mostly looks round a doorway instead.
    name: "end",
    likelier: 1.3,
    byStage: { 0: 0.4, 1: 0.8, 2: 1.3, 3: 1.5 },
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.3,
    cooldown: 80,
    score: (g) => g.planFarEnd()?.worth ?? 0,
    run: (g) => {
      g.farEnd(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Behind a drawn curtain, at a window it opened, for them to find when they come to shut it.
    name: "behind",
    likelier: SHOWS,
    byStage: NOTICING,
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.4,
    cooldown: 60,
    startles: true,
    score: (g) => (g.planBehind() ? 0.35 : 0),
    run: (g) => {
      g.standBehind(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Past the outside of a window it opened, as they walk up to shut it.
    name: "pass",
    likelier: SHOWS,
    byStage: NOTICING,
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.35,
    cooldown: 60,
    score: (g) => (g.planPass() ? 0.5 : 0),
    run: (g) => {
      g.passBy(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Through the room beyond a doorway, on its way somewhere. Only once it knows them does it stop to look.
    name: "cross",
    likelier: SHOWS,
    byStage: UNAWARE,
    visible: true,
    opportune: true,
    cost: 0.5,
    cooldown: 80,
    score: (g) => {
      const plan = g.agitation < 0.2 && g.world.hold.stage >= 2 ? null : g.planCrossing();
      if (!plan) return 0;
      // Over in a moment, so only worth it with someone looking that way.
      return g.world.player.canSee(plan.middle) ? 0.5 : 0;
    },
    run: (g) => {
      g.cross(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Across behind a doorway, too quick to be sure of, and only off to the side of where they're looking: there now, or where
    // they're turning or walking to see. Or out of one doorway and into another well down the passage they're in.
    name: "dash",
    likelier: SHOWS,
    byStage: NOTICING,
    visible: true,
    opportune: true,
    // The moment lasts as long as they're turning or passing: drawn two at a time among the rest, it all but never met one.
    fleeting: true,
    cost: 0.3,
    cooldown: 90,
    // Never where they're looking: it's for the corner of the eye, and gone by the time they turn (`planDash`).
    score: (g) => (g.planDash() ? 0.55 : 0),
    run: (g) => {
      g.dash(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // At the top of a doorway: upside down from over it, or round the frame higher up than a head should be.
    name: "lintel",
    likelier: PEEKS,
    byStage: PRESENTING,
    visible: true,
    opportune: true,
    cost: 0.3,
    cooldown: 110,
    score: (g) => emerging(g, g.planLintel()),
    run: (g) => {
      g.lintel(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Hanging by its legs into a doorway (`hang.ts`): falling into one they're walking at, or swinging in one they aren't looking at.
    // Rare, and late: it's the most there is to see of it short of being found, and twice a night would make it a turn.
    name: "hang",
    byStage: { 0: 0, 1: 0, 2: 1.4, 3: 2.2 },
    visible: true,
    opportune: true,
    fleeting: true,
    cost: 0.6,
    cooldown: 260,
    score: (g) => {
      const { player, heart } = g.world;
      if (!g.world.isIndoors(player.position)) return 0;
      const plan = g.planHang();
      if (!plan) return 0;
      // Walking at it, it's waited for over the door: the one sighting that's laid for where they're going.
      if (g.hangFaced(plan)) return heart.isStill ? HANG_FACED : HANG_COMING;
      return player.canSee(plan.out) ? HANG_CORNER * fartherIsBetter(plan.out, g) : UNSEEN;
    },
    run: (g) => {
      g.hang(); // noted if and when the player sees it
      return null;
    },
  },
  {
    name: "shadow",
    likelier: SHOWS,
    byStage: UNAWARE,
    visible: true,
    opportune: true,
    cost: 0.25,
    cooldown: 70,
    score: (g) => {
      if (g.playerDistance > 9 || g.shade.isShowing) return 0;
      const plan = g.shade.plan();
      if (!plan || !g.couldBeAt(plan.from)) return 0;
      return (g.world.player.isFacing(plan.middle, 0.95) ? 0.04 : 0.5) * shadowIn(g, plan.room);
    },
    run: (g) => {
      const { planned } = g.shade;
      if (planned) g.shadeNow(planned); // noted if and when the player sees it
      return null;
    },
  },
  {
    // The same, standing still in a corner of a lit room. It doesn't go anywhere: looked at, it just isn't there, a moment after.
    name: "corner",
    likelier: SHOWS,
    byStage: { ...NOTICING, 0: 0.8 },
    visible: true,
    opportune: true,
    cost: 0.2,
    cooldown: 75,
    score: (g) => {
      if (g.playerDistance > 9 || g.shade.isShowing) return 0;
      const plan = g.shade.planStill();
      if (!plan || !g.couldBeAt(plan.from)) return 0;
      // Mostly in the corner of the eye. Now and then where they're looking, slowly enough to doubt.
      return (g.world.player.isFacing(plan.middle, 0.95) ? 0.1 : 0.45) * shadowIn(g, plan.room);
    },
    run: (g) => {
      const { plannedStill } = g.shade;
      if (plannedStill) g.shadeNow(plannedStill); // noted if and when the player sees it
      return null;
    },
  },
  {
    // The same, gone past in a second: across the floor and up the wall and out of the light, before it can be looked at. Put
    // where they're about to look, turning or walking, so it's already going as they come to it.
    name: "flit",
    likelier: SHOWS,
    byStage: { 0: 0.5, 1: 1, 2: 1.2, 3: 1.2 },
    visible: true,
    opportune: true,
    cost: 0.25,
    cooldown: 90,
    score: (g) => {
      if (g.playerDistance > 9 || g.shade.isShowing) return 0;
      const plan = g.shade.planDart();
      if (!plan || !g.couldBeAt(plan.from)) return 0;
      // Only ever out of the corner of the eye: looked at, a second of it is only a shadow going somewhere.
      return (g.world.player.isFacing(plan.middle, 0.95) ? 0 : 0.5) * shadowIn(g, plan.room);
    },
    run: (g) => {
      const { plannedDart } = g.shade;
      if (plannedDart) g.shadeNow(plannedDart); // noted if and when the player sees it
      return null;
    },
  },
  {
    // It sits down on a bed or the sofa where they can see it: the springs, and the mattress or the cushion going down under
    // nobody. It stays, and gets up when they come over, and the hollow comes back slowly. Its weight, never the look of it.
    name: "sit",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 200,
    score: (g) => {
      if (g.playerDistance > 12 || g.shade.isShowing || !g.world.isIndoors(g.world.player.position)) return 0;
      const seat = (plannedSeat = g.planSeat());
      if (!seat) return 0;
      return g.world.player.isFacing(seat.at, 0.8) ? 0.9 : 0.6;
    },
    run: (g) => {
      if (plannedSeat) g.sitNow(plannedSeat); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Stood just the other side of a shut door of the room they're in, with the lamp on behind it and little light on their
    // side: two gaps in the line of light under the door, where feet are. Opened, or walked up to, nobody's there.
    name: "sill",
    byStage: NOTICING,
    opportune: true,
    cost: 0.3,
    cooldown: 180,
    score: (g) => {
      if (g.playerDistance > 12 || g.shade.isShowing) return 0;
      const plan = (plannedSill = g.planSill());
      if (!plan) return 0;
      return g.world.player.isFacing(plan.foot, 0.7) ? 0.7 : 0.45;
    },
    run: (g) => {
      if (plannedSill) g.sillNow(plannedSill); // noted if and when the player sees it
      return null;
    },
  },
  {
    // In their own beam, a little short of the wall it's on: its shadow on that wall and nothing standing between. Rare and late:
    // it's the one shadow that's put right where they're looking, so it can only mean it knows where that is.
    name: "beamshadow",
    likelier: SHOWS,
    byStage: { 0: 0, 1: 0, 2: 0.7, 3: 1.2 },
    visible: true,
    opportune: true,
    cost: 0.45,
    cooldown: 240,
    score: (g) => {
      if (g.playerDistance > 12 || g.shade.isShowing || g.cast.isShowing || g.trail.isShowing) return 0;
      const plan = g.shade.planBeam();
      if (!plan || !g.couldBeAt(plan.from)) return 0;
      // A lamp on over it fills most of it in.
      return plan.room.shining > 0.3 ? 0.12 : 0.4;
    },
    run: (g) => {
      const { plannedBeam } = g.shade;
      if (plannedBeam) g.shadeNow(plannedBeam); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Its shadow, thrown through a lit doorway into where they are: across the light on their floor and wall, at the edge of what
    // they see while they look down a passage. Likeliest where they are is dark and the room next door lit. It's really in there.
    name: "cast",
    likelier: SHOWS,
    byStage: { 0: 1.3, 1: 1.1, 2: 1, 3: 0.8 },
    visible: true,
    opportune: true,
    cost: 0.25,
    cooldown: 60,
    score: (g) => {
      if (g.cast.isShowing || g.shade.isShowing || g.playerDistance > 12) return 0;
      const plan = g.planCast();
      if (!plan) return 0;
      const { player } = g.world;
      // Their own light on it would fill it in.
      if (player.isLighting(plan.look)) return 0;
      const where = PASSAGES.includes(plan.into.name) ? 1.6 : 0.8;
      const dark = plan.into.lit ? 0.7 : 1.5;
      return Math.min(1, (player.isFacing(plan.look, 0.95) ? 0.12 : 0.45) * where * dark);
    },
    run: (g) => {
      g.castNow(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // A step behind them in a lit passage, with their flashlight off: its shadow on the floor ahead, going their way. It stops a
    // beat after they do. Turned round to, there's nothing.
    name: "trail",
    likelier: SHOWS,
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.4 },
    visible: true,
    opportune: true,
    cost: 0.4,
    cooldown: 150,
    score: (g) => (!g.trail.isShowing && !g.cast.isShowing && g.playerDistance < 12 && g.couldBeAt(g.world.player.position) && g.trail.canStart() ? 0.7 : 0),
    run: (g) => {
      g.trailNow(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // Going about whatever it does, in its own room, with no idea they're there. The same window or wall each time, until it
    // turns to them.
    name: "routine",
    likelier: SHOWS,
    byStage: { 0: 1.4, 1: 1, 2: 0.6, 3: 0.3 },
    visible: true,
    opportune: true,
    cost: 0.3,
    cooldown: 70,
    score: (g) => {
      const plan = g.planRoutine();
      if (!plan) return 0;
      // Over in a few seconds, so only with them looking that way. Readier when it's time to turn.
      return g.world.player.canSee(plan.seen) ? (g.turnsNow ? 0.9 : 0.6) : 0;
    },
    run: (g) => {
      g.routine(); // noted if and when the player sees it
      return null;
    },
  },
  {
    // A step along what a build is going toward (`thread.ts`), done through here so that it's noted as anything else is.
    name: "thread",
    opportune: true,
    cost: 0.15,
    cooldown: 0,
    score: (g) => (g.threads.hasStep ? 1 : 0),
    run: (g) => g.threads.runStep(),
  },
  {
    // The one thing it keeps coming back to, nearer to them each time (`fixation.ts`). Driven from there, step by step.
    name: "fixate",
    byStage: { 0: 0, 1: 1, 2: 1, 3: 1 },
    cost: 0.15,
    cooldown: 20,
    score: (g) => g.fixation.score(),
    run: (g) => g.fixation.run(),
  },
  {
    // What it does there and then in answer to them (`answers.ts`): what they undid, done again; their light on it; its steps
    // with theirs.
    name: "answer",
    // From the start, for the first thing undone (`Answers`); everything else it answers waits for it to have noticed them.
    byStage: { 0: 1, 1: 1, 2: 1, 3: 1 },
    opportune: true,
    cost: 0.2,
    // Only so that two answers don't come on top of each other. Each kind keeps its own measure (`answers.ts`: undoing by
    // `LATER_UNDOS`, their light on it by `FLINCH_APART`, the rest once or twice a visit): 50 s shared by all of them threw away
    // whatever came due inside it, the undoing included.
    cooldown: 8,
    score: (g) => (g.answers.hasStep ? 1 : 0),
    run: (g) => g.answers.runStep(),
  },
  {
    // Two things at once, in places it can't both be: two doors shut together across the house, or its knock from both ends of
    // it. Once or twice a visit at most, from the third stage, and never explained (2026-11-29). Everything else it does is
    // where it is, so the one time it isn't is what frightens; it's really at the near one, and that's all it moves.
    name: "both",
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.3 },
    cost: 0.5,
    cooldown: 200,
    score: (g) => {
      both = null;
      if (!g.canBeTwoPlaces || g.rhythm.name === "lull" || g.playerHere) return 0;
      both = planBoth(g);
      return both ? 1 : 0;
    },
    run: (g) => {
      const plan = both;
      both = null;
      if (!plan) return null;
      const { world } = g;
      const { clock } = world;
      g.wasTwoPlaces();
      // A point on a wall is in the room either side of it (`roomAt`): the plan says whose wall it was.
      const a = plan.nearRoom.name;
      const b = plan.farRoom.name;
      if (plan.doors) {
        const [near, far] = plan.doors;
        near.shove(0.85);
        clock.after(between(0.08, 0.3), () => !isFinished(g) && far.shove(0.85));
        return {
          at: plan.near,
          heard: () => vary("note both doors", [`Two doors shut at once. ${The(a)} and ${the(b)}`, `A door went in ${the(a)}, and the same moment one in ${the(b)}`, isRoadside ? `Doors shut at both ends of the building. Together` : `Doors shut at both ends of the house. Together`]),
          sound: 1.8,
          jolt: 0.45,
          ending: { after: 1.2 },
        };
      }
      const length = g.knock(plan.near);
      clock.after(between(0.03, 0.12), () => g.knock(plan.far));
      return {
        at: plan.near,
        heard: () => vary("note both knocks", [`Knocking from ${the(a)} and ${the(b)} at once`, `The same knock, in ${the(a)} and in ${the(b)}. At the same time`, isRoadside ? "It knocked at both ends of the building at once" : "It knocked at both ends of the house at once"]),
        sound: 1.2,
        jolt: 0.45,
        sounding: () => true,
        ending: { after: length + 0.6 },
      };
    },
  },
  // What only the motel has (notes/maps.md): none of these can come up in the house.
  {
    // The television in the room it's in comes on, with no power to it: snow, and the hiss of it through the wall.
    name: "static",
    byStage: NOTICING,
    cost: 0.25,
    cooldown: 150,
    score: (g) => {
      const set = g.world.motel?.setIn(g.room);
      // With its fuse out, a set can't come on (`MotelSet.turn`).
      if (!set || set.isOn || g.world.fuses?.isDark(g.room) || !g.world.isIndoors(g.world.player.position)) return 0;
      return g.playerInRoom ? 0.6 : 0.9;
    },
    run: (g) => {
      const set = g.world.motel?.setIn(g.room);
      if (!set) return null;
      // It goes off again by itself, unless somebody switches it off first.
      set.comeOn(between(40, 90));
      if (!set.isOn) return null;
      const { name } = set.room;
      const where = name.startsWith("room ") ? name : `${the(name)}`;
      return {
        at: set.at,
        seen: note(g, "static", "static seen", [`The television in ${where} came on. Snow. There's no power in this building`, `The set in ${where} is on. Nothing on it but snow`, `Something switched on the television in ${where}`], ["Another television's come on", `The set in ${where} is on again`]),
        heard: note(g, "static", "static heard", ["A television's on somewhere. Just the hiss of it", "Heard a set come on in one of the rooms. No picture, by the sound", "Static, through the wall"], ["That television again"]),
        sound: 0.9,
        jolt: 0.25,
        sounding: () => set.isOn,
        ending: { done: () => !set.isOn, after: 30 },
      };
    },
  },
  {
    // At the door of the unit they're shut in, from the corridor. With the card out asking for the maid, it comes in.
    name: "housekeeping",
    byStage: NOTICING,
    cost: 0.3,
    cooldown: 200,
    score: (g) => {
      const unit = shutIn(g);
      return unit ? (unit.isOut && unit.showing === "maid" ? 2 : 1) : 0;
    },
    run: (g) => {
      const unit = shutIn(g);
      if (!unit) return null;
      const { audio, clock } = g.world;
      const { door } = unit;
      const at = door.center;
      for (let i = 0; i < 3; i++) clock.after(i * 0.38, () => audio.knock(at));
      clock.after(1.9, () => audio.mutter(at, speakingTime("housekeeping"), "housekeeping"));
      const comesIn = unit.isOut && unit.showing === "maid";
      if (comesIn) clock.after(4.4, () => !door.isOpen && !door.isHeld && !isFinished(g) && door.gape());
      const { name } = unit.unit;
      const heard = comesIn
        ? note(g, "housekeeping", "housekeeping in", [`A knock at ${name}. Somebody said housekeeping. Then the door opened`, "It knocked, and said housekeeping, and came in. The card asked it to", `Housekeeping, it said, outside ${name}. The door's opening`])
        : note(g, "housekeeping", "housekeeping", [`Somebody knocked on the door of ${name} and said housekeeping`, "A knock at my door. A voice said housekeeping. This place has been shut for years", `Housekeeping, it said. Outside ${name}`], ["Housekeeping again", "It knocked again. The same word"]);
      return { at, heard, sound: 1.3, jolt: 0.3, sounding: () => true, ending: { after: comesIn ? 6 : 3.4 } };
    },
  },
  {
    // The card on the handle of the unit they're in: hung out in the corridor by somebody else, or theirs turned over to ask for the maid.
    name: "disturb",
    byStage: NOTICING,
    cost: 0.1,
    cooldown: 260,
    score: (g) => {
      const unit = shutIn(g);
      return unit && (!unit.isOut || (unit.isTheirs && unit.showing === "quiet")) ? 0.8 : 0;
    },
    run: (g) => {
      const unit = shutIn(g);
      if (!unit) return null;
      const { clock } = g.world;
      const wasTheirs = unit.isOut;
      unit.hang(true, wasTheirs ? "maid" : "quiet", false);
      const since = clock.time;
      const { name } = unit.unit;
      const seen = wasTheirs
        ? note(g, "disturb", "card turned", [`The card on ${name} has been turned over. Maid, please make up this room`, "I hung that card to say do not disturb. It says something else now", `Somebody turned the card over on the door of ${name}`])
        : note(g, "disturb", "card hung", [`There's a do-not-disturb card on the outside of ${name}. I was in there. I didn't hang it`, "Somebody hung the card on my door while I was inside", `The card on ${name} was on the inside handle when I went in. It's outside now`]);
      return { at: unit.cardAt, seen, sight: 0.5, facing: 0.96, steady: 0.5, lasts: () => unit.isOut && !unit.isTheirs && clock.time - since < 2 * REMEMBERED, ending: { after: 0.4 } };
    },
  },
  {
    // Their eye to a unit's peephole: after a moment of empty corridor, it's standing right outside that door.
    name: "outside",
    likelier: 1.4,
    byStage: { 0: 0, 1: 0.7, 2: 1.3, 3: 1.5 },
    visible: true,
    opportune: true,
    fleeting: true,
    startles: true,
    cost: 0.35,
    cooldown: 150,
    score: (g) => (g.planOutside() ? 0.9 : 0),
    run: (g) => {
      g.standOutside(); // noted if and when they've seen it there
      return null;
    },
  },
  {
    // Down on the floor looking under a motel bed: nothing under it, and getting up, somebody across the bed (`beyond.ts`). Not
    // before it's noticed them, so the first beds are only beds.
    name: "beyond",
    likelier: 1.3,
    byStage: { 0: 0, 1: 0.6, 2: 1.2, 3: 1.4 },
    visible: true,
    opportune: true,
    fleeting: true,
    startles: true,
    cost: 0.35,
    cooldown: 120,
    score: (g) => (g.planBeyond() ? 0.9 : 0),
    run: (g) => {
      g.standBeyond(); // noted if and when they've seen it there
      return null;
    },
  },
  {
    // Down in the garage's pit, they turn, and somebody's standing beside the car, at the edge (`rim.ts`).
    name: "rim",
    byStage: { 0: 0, 1: 0.8, 2: 1.3, 3: 1.4 },
    visible: true,
    opportune: true,
    fleeting: true,
    startles: true,
    cost: 0.35,
    cooldown: 90,
    // Likelier when they've just had the drain up: they were crouched over it, not looking.
    score: (g) => (g.planRim() ? (g.world.drain?.isJustLifted ? 1.8 : 1) : 0),
    run: (g) => {
      g.standRim(); // noted if they see it
      return null;
    },
  },
  {
    // One of the garage's pumps runs for nobody: its globe, its bell a gallon at a time, its drums stopping on the year (`pumps.ts`).
    name: "pump",
    byStage: { 0: 0, 1: 0.6, 2: 0.9, 3: 0.7 },
    cost: 0.3,
    cooldown: 240,
    score: (g) => {
      const { pumps, player } = g.world;
      if (!pumps || pumps.isRunning) return 0;
      const near = pumps.pumps.some((p) => Vector3.Distance(p.at, player.position) < 5);
      // Once on each dial, the second to a year of its own choosing (`run`), and seldom again after.
      return near ? 0 : pumps.pumps.every((p) => p.shown === 0) ? 0.7 : pumps.pumps.some((p) => p.shown === 0) ? 0.35 : 0.1;
    },
    run: (g) => {
      const { pumps, past } = g.world;
      if (!pumps) return null;
      const pump = pumps.pumps.reduce((a, b) => (b.shown < a.shown ? b : a));
      // Its own year, and once that's up on a dial, the other's, so the two dials disagree: what it'd sooner they believed.
      // Out of spite, sometimes the other's first. Nobody did anything, if they left: only the one year.
      const trueShown = pumps.pumps.some((p) => p !== pump && p.shown === past.year % 10000);
      const decoy = past.happening !== "left" && (trueShown || (g.haunting.name === "spiteful" && Math.random() < 0.35));
      const year = decoy ? past.other.year : past.year;
      pumps.run(pump, year);
      const reading = (year / 100).toFixed(2);
      return {
        at: pump.globe.position.clone(),
        seen: note(g, "pump", "pump seen", [`The pump outside came on by itself. The light on top, the bell going. It stopped at ${reading}`, `One of the pumps lit up and ran, nobody at it. The dial stopped on ${reading}`], [`The pump again. ${reading} this time`]),
        heard: note(g, "pump", "pump heard", ["A bell outside, over and over, slow. Like one of the pumps was running", "The bell on the pumps was going. Counting gallons. Nobody out there"], ["The pump bell again"]),
        sound: 1.2,
        jolt: 0.2,
        sounding: () => pumps.isOn(pump),
        lasts: () => pumps.isOn(pump),
        ending: { done: () => !pumps.isOn(pump), after: 0.5 },
      };
    },
  },
  {
    // The garage's cold room door, swung shut on them while they're in there: from inside it only opens by its release (`door.ts`).
    name: "coldroom",
    byStage: { 0: 0, 1: 0.3, 2: 0.8, 3: 1 },
    cost: 0.4,
    cooldown: 200,
    score: (g) => {
      const door = coldDoor(g);
      if (!door) return 0;
      // Most of all while they're reading what's kept in there.
      return g.room !== door.latchRoom && Vector3.Distance(g.position, door.door.center) < 10 ? (g.world.finds.isReading ? 1.4 : 0.6) : 0;
    },
    run: (g) => {
      const found = coldDoor(g);
      if (!found) return null;
      const { door, latchRoom } = found;
      door.slam();
      door.latch = { room: latchRoom, tries: 3 + Math.floor(Math.random() * 3) };
      g.world.audio.bolt(door.center);
      const heard = note(g, "coldroom", "coldroom", ["The cold room door swung shut on me and latched. It doesn't open from in here", "Shut in the cold room. The door closed by itself. There's only the release on this side", "The door of the cold room slammed. I heard the latch drop"], ["Shut in the cold room again"]);
      return { at: door.center, heard, sound: 1.5, jolt: 0.6, sounding: () => door.isMoving, lasts: () => !!door.latch && !door.isOpen, ending: { done: () => !door.isMoving, after: 0.6 } };
    },
  },
  {
    // The car on the garage's ramp: its horn held down by nobody, its headlamps coming up with it (`garageCar.ts`).
    name: "horn",
    byStage: { 0: 0, 1: 0.4, 2: 0.9, 3: 1.1 },
    cost: 0.35,
    cooldown: 180,
    score: (g) => {
      const car = g.world.garageCar;
      return car && !car.isSounding && Vector3.Distance(g.position, car.at) < 12 ? 0.6 : 0;
    },
    run: (g) => {
      const car = g.world.garageCar;
      if (!car) return null;
      car.lean();
      return {
        at: car.at.clone(),
        seen: note(g, "horn", "horn seen", ["The car's horn went off by itself, and its lamps came on, looking at me. There's no battery in it", "The old car's lights came up and the horn held. Nobody in it"], ["The car again. Lights and horn"]),
        heard: note(g, "horn", "horn heard", ["A car horn, in the workshop. Held down. Then it stopped", "The horn on the car in the workshop went. Long. Nobody's in it"], ["The horn again"]),
        sound: 2,
        jolt: 0.8,
        sounding: () => car.isSounding,
        lasts: () => car.isSounding,
        ending: { done: () => !car.isSounding, after: 0.5 },
      };
    },
  },
  {
    // The door at the end of the corridor, to the room with no number, which they've no key for or haven't used it: it opens.
    name: "unlock",
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.4 },
    cost: 0.3,
    cooldown: 100000,
    score: (g) => {
      const door = g.world.doors.find((d) => d instanceof EndDoor && d.isLocked);
      return door && g.world.isIndoors(g.world.player.position) && !g.playerInRoom ? 0.7 : 0;
    },
    run: (g) => {
      const door = g.world.doors.find((d) => d instanceof EndDoor && d.isLocked);
      if (!door) return null;
      door.gape();
      return {
        at: door.center,
        seen: note(g, "unlock", "unlock seen", ["The door with no number is opening. By itself. It was locked", "The end door opened. Nobody used a key", "The last door on the corridor is open now. Somebody's let me in"]),
        heard: note(g, "unlock", "unlock heard", ["A door opened, down the end of the corridor. Slowly", "Heard a door come open at the far end. The locked one's down there"]),
        sound: 1,
        jolt: 0.3,
        sounding: () => door.isMoving,
        lasts: () => door.isOpen,
        ending: { done: () => !door.isMoving, after: 0.5 },
      };
    },
  },
  {
    // Two units' number plates, swapped while nobody's looking: the door that says 4 opens on Room 6. What's on the sheet is
    // what the doors say, so they can call a room clear that they were never in. Put back later, as quietly, so the sheet stays
    // wrong. What's noted is only what's seen: a number they could swear was another.
    name: "renumber",
    byStage: { 0: 0, 1: 0, 2: 1, 3: 1.2 },
    cost: 0.2,
    cooldown: 300,
    score: (g) => (toRenumber(g) ? 0.6 : 0),
    run: (g) => {
      const unit = toRenumber(g);
      const other = unit?.partner;
      if (!unit || !other) return null;
      const swapping = !unit.isRenumbered;
      unit.renumber(swapping);
      const was = swapping ? unit.number : other.number;
      const says = swapping ? other.number : unit.number;
      return {
        at: unit.plateAt,
        seen: note(g, "renumber", "renumber", [`That door says ${says}. I could swear it said ${was}`, `The number on that door. Wasn't it ${was}?`, `${says}, on that door. I had it as ${was}`], ["Another door with the wrong number. Or I had it wrong"]),
        sight: 0.4,
        facing: 0.95,
        steady: 0.5,
        lasts: () => unit.isRenumbered === swapping,
        ending: { after: 0.3 },
      };
    },
  },
  {
    // A unit's door chain put on from inside: behind them, in the room they're in, or along the corridor, in one they've yet to
    // go through. It opens a hand's width, and somebody has to slip it.
    name: "chain",
    byStage: NOTICING,
    cost: 0.25,
    cooldown: 220,
    score: (g) => {
      const plan = toChain(g);
      return plan ? (plan.behind ? 1 : 0.5) : 0;
    },
    run: (g) => {
      const plan = toChain(g);
      if (!plan) return null;
      const { unit, behind } = plan;
      unit.chain(true);
      const room = the(unit.unit.name);
      const heard = behind
        ? note(g, "chain", "chain behind", ["A chain slid on behind me. The door's on the chain. From in here", "Somebody put the chain on the door. I'm the only one in here", `The chain's on, in ${room}. I didn't put it on`], ["The chain's on again"])
        : note(g, "chain", "chain ahead", ["Heard a chain go on. One of the rooms along the corridor", "A door chain, somewhere along the corridor. Somebody's shut themselves in", `Somebody put the chain on, in ${room}`], ["Another chain"]);
      return { at: unit.door.center, heard, sound: behind ? 0.7 : 0.6, jolt: behind ? 0.45 : 0.2, sounding: () => true, ending: { after: 0.6 } };
    },
  },
  {
    // While dispatch is away running a name, the answer comes back early, in their voice: the wrong one. Then dispatch comes back.
    name: "misread",
    byStage: NOTICING,
    needs: "voice",
    cost: 0.2,
    cooldown: 60,
    score: (g) => {
      const { walkie, names, player } = g.world;
      const running = names?.running;
      if (!running || running.misread || !walkie.isAway || walkie.isOff || !walkie.canCallIn || g.lure || !g.world.isIndoors(player.position)) return 0;
      return 2 * (0.5 + g.agitation);
    },
    run: (g) => {
      const { names } = g.world;
      const running = names?.running;
      if (!names || !running) return null;
      running.misread = names.falseAnswer(running.stay);
      g.world.walkie.impersonate(running.misread, false);
      return null;
    },
  },
  // Who it was (`person.ts`): what's on the air near it, and what it does with its hands.
  {
    // Near them, unseen, for a moment the air smells of whoever it was. As people say a house does: pipe smoke, a sickroom.
    name: "smell",
    cost: 0.08,
    cooldown: 220,
    score: (g) => {
      const { player } = g.world;
      if (player.hiding || player.peeping || !g.world.isIndoors(player.position) || g.world.heart.isRunning) return 0;
      const near = Vector3.Distance(g.position, player.position);
      return near < SMELT_WITHIN && (g.room === player.room || near < SMELT_THROUGH) ? 1 : 0;
    },
    run: (g) => {
      const { smell } = g.world.person;
      const [first, again] = SMELLS[smell];
      // Where they are: it's on the air they breathe, and only what's loud enough to take their mind off it hides it.
      return { at: g.world.player.position.clone(), heard: note(g, "smell", `smell ${smell}`, first, again), sound: 0.4, ending: { after: 4 } };
    },
  },
  {
    // What whoever it was did, the way they did it: on its hour every hour (`Person.update`), and now and then besides.
    name: "habit",
    byStage: { 0: 0.8, 1: 1, 2: 0.8, 3: 0.5 },
    cost: 0.15,
    cooldown: 150,
    score: (g) => {
      const { person } = g.world;
      if (habitsOf(g).length === 0) return 0;
      if (person.isHour) return 1;
      return g.playerInRoom ? 0.2 : 0.5;
    },
    run: (g) => {
      const { person, audio, clock } = g.world;
      const habits = habitsOf(g);
      const habit = person.isHour ? habits[0] : habits[Math.floor(Math.random() * habits.length)];
      if (!habit) return null;
      const at = g.head.clone();
      if (habit === "hums") {
        audio.hum(at, person.tune);
        const heard = note(g, "habit", "hums", ["Somebody humming. Three notes", "Humming, somewhere in the house. Three notes, low", "I heard humming. Like somebody busy with something"], ["The humming again. The same three notes", "Those three notes again"]);
        return { at, heard, sound: 0.8, sounding: () => true, ending: { after: 2 } };
      }
      if (habit === "coughs") {
        audio.cough(at, person.voice);
        const heard = note(g, "habit", "coughs", ["Somebody coughed", "A cough, from another room", "Coughing. A bad chest, by the sound of it"], ["That cough again", "Coughing again. The same cough"]);
        return { at, heard, sound: 1.1, jolt: 0.1, sounding: () => true, ending: { after: 1.2 } };
      }
      if (habit === "counts") {
        // On the wall, counting up: one, then two, then three.
        const wall = nearestWall(g.room, g.head);
        let wait = 0;
        for (const count of [1, 2, 3]) {
          for (let i = 0; i < count; i++) clock.after(wait + i * COUNT_TAP, () => audio.knock(wall));
          wait += count * COUNT_TAP + COUNT_PAUSE;
        }
        const heard = note(g, "habit", "counts", ["Knocking in the wall. One, then two, then three. Like counting", "Something knocked, counting up. One. Two. Three", "Knocks in the wall, one more each time"], ["Counting again. One, two, three", "It counted again"]);
        return { at: wall, heard, sound: 1.1, jolt: 0.1, sounding: () => true, ending: { after: wait } };
      }
      const door = nearestDoor(g);
      if (habit === "rounds") {
        // Going round the doors, keys in hand, as whoever had the keys did.
        audio.hookKeys(at);
        if (door && !door.isOpen && !door.isHeld) clock.after(0.6, () => !door.isOpen && door.tryHandle(1.2));
        const heard = note(g, "habit", "rounds", ["Keys, and then somebody tried a door", "I heard keys. A handle rattled", "Somebody going round with keys, trying the doors"], ["Keys again. Somebody trying the doors", "Those keys again"]);
        return { at: door?.center ?? at, heard, sound: 1, jolt: 0.1, sounding: () => true, ending: { after: 2.2 } };
      }
      // Knocks first: on a door, softly, twice, as somebody does who's asking to come in. Nobody comes in.
      const on = door?.center ?? nearestWall(g.room, g.head);
      audio.knock(on);
      clock.after(0.45, () => audio.knock(on));
      const heard = note(g, "habit", "knocks", ["Two soft knocks on a door. As if somebody wanted to come in", "Somebody knocked, softly. Twice", "Two knocks. Polite, almost"], ["Those two soft knocks again", "The same two knocks"]);
      return { at: on, heard, sound: 1, jolt: 0.1, sounding: () => true, ending: { after: 1 } };
    },
  },
  {
    // That night, kept (`thatNight.ts`): where it happened, with it in there, the two of them as they were, through the wall.
    // The next piece each time. Never in front of anybody: come in, and it stops in the middle of a word.
    name: "relive",
    byStage: { 0: 0.5, 1: 1, 2: 1, 3: 0.6 },
    cost: 0.15,
    cooldown: 200,
    score: (g) => {
      const { past, player, person } = g.world;
      if (g.room !== past.place || anyoneIn(g, past.place) || player.hiding) return 0;
      if (!g.world.canHear(g.head, RELIVED_LOUD, false) && !recorderIn(g, past.place)) return 0;
      return person.isHour ? 1.5 : 1;
    },
    run: (g) => {
      const { past, person, audio, clock } = g.world;
      const pieces = SCENES[past.happening];
      // Once it's all been heard, any of it again.
      const piece = person.relived < pieces.length ? pieces[person.relived] : pieces[Math.floor(Math.random() * pieces.length)];
      person.relived++;
      const voices = voicesOf(past);
      const at = g.head.clone();
      const place = past.place;
      let cut: (() => void) | null = null;
      let isOver = false;
      // Stops when they come in, in the middle of whatever it was.
      const stop = () => {
        if (isOver) return;
        isOver = true;
        cut?.();
      };
      const watch = () => {
        if (isOver) return;
        if (anyoneIn(g, place)) stop();
        else clock.after(0.2, watch);
      };
      watch();
      let wait = 0.4;
      for (const { who, line } of piece.said) {
        const seconds = speakingTime(line) * 1.1;
        clock.after(wait, () => {
          if (isOver) return;
          cut = audio.relived(at, seconds, line, voices[who]).cut;
        });
        wait += seconds + RELIVED_GAP;
      }
      clock.after(wait, () => {
        if (isOver) return;
        if (piece.then === "bolt") audio.bolt(at);
        if (piece.then === "fall") audio.bodyFall(at);
        if (piece.then === "door") audio.doorShut(at);
        isOver = true;
      });
      const heard = note(
        g,
        "relive",
        "voices",
        ["Voices through the wall. Two people. I couldn't make out what they said", "Somebody talking in another room. Two of them", "Two voices, low, like an argument somebody's trying to keep down. Then nothing"],
        ["Those two voices again", "The two of them again, through the wall", "Talking again. The same two"],
      );
      return { at, heard, sound: RELIVED_LOUD, sounding: () => !isOver, ending: { after: wait + 0.5 } };
    },
  },
];

/** How loud that night is to be heard from where they are, and seconds between one of them and the other. */
const RELIVED_LOUD = 1.1;
const RELIVED_GAP = 0.6;
/** Any officer in that room: the host, or, playing together, any of the others. */
const anyoneIn = (g: Ghost, room: Room) => g.world.officers().some((o) => o.room === room);
/** Their recorder running in that room, which keeps it whether or not anybody's near. */
const recorderIn = (g: Ghost, room: Room) => {
  const { recorder } = g.world;
  return recorder.isRecording && g.world.roomAt(recorder.mesh.position) === room;
};

/** What whoever it was does with their hands that it can do on its own: hiding isn't done, it's a place it goes. */
const habitsOf = (g: Ghost) => g.world.person.habits.filter((h) => h !== "hides");
/** Metres from them it's smelt, and through a doorway. */
const SMELT_WITHIN = 4.5;
const SMELT_THROUGH = 2.5;
/** Seconds between knocks of one count, and between counts. */
const COUNT_TAP = 0.42;
const COUNT_PAUSE = 1.1;
/** What's on the air near it, the first time and again. Only ever what's smelt, never what it means. */
const SMELLS: Record<Smell, [string[], string[]]> = {
  pipe: [
    ["Pipe smoke. Sweet, like old tobacco. Nobody's smoked in here for years", "Smelled pipe tobacco. Just for a moment", "Somebody's pipe. Then nothing"],
    ["That pipe smoke again", "Pipe tobacco again. The same as before"],
  ],
  cigarettes: [
    ["Cigarette smoke. Stale. There's nobody smoking", "Smelled a cigarette, just for a second", "Smoke. Cigarettes. Gone as soon as I noticed it"],
    ["Cigarettes again", "That smoke again"],
  ],
  antiseptic: [
    ["A hospital smell. Disinfectant, sharp", "Smelled something like a sickroom. Carbolic", "Antiseptic. Clean and sharp, and then gone"],
    ["That sickroom smell again", "Disinfectant again"],
  ],
  sweet: [
    ["Something sweet on the air. Like boiled sweets, or scent", "Smelled lavender. Just for a second", "Sweet, like sugar. Then gone"],
    ["That sweet smell again", "Sweet again. The same as before"],
  ],
};

/** Metres apart the two have to be, and from it, for there to be no way it was both. */
const BOTH_APART = 7;
/** How loud each counts as, to be heard from where they are: doors shoved shut hard, its knock done hard. */
const BOTH_DOORS_LOUD = 1.8;
const BOTH_KNOCKS_LOUD = 1.5;
let both: { near: Vector3; far: Vector3; nearRoom: Room; farRoom: Room; doors: [Door, Door] | null } | null = null;

/** Somewhere near it, and somewhere it couldn't also be, both heard from where they are. */
function planBoth(g: Ghost) {
  const { world } = g;
  const heard = (at: Vector3, loud: number) => world.canHear(at, loud, false);
  const far = (at: Vector3, from: Vector3) => Math.hypot(at.x - from.x, at.z - from.z) >= BOTH_APART;
  const near = nearestDoor(g);
  if (near?.isOpen && Math.random() < 0.6 && heard(near.center, BOTH_DOORS_LOUD)) {
    const other = world.doors.find((d) => d !== near && d.isOpen && !d.isMoving && !d.isHeld && far(d.center, near.center) && far(d.center, g.position) && heard(d.center, BOTH_DOORS_LOUD));
    // Named by the rooms the doors are of, not by where their middles fall: a doorway is in both its rooms (`roomAt`).
    const of = (d: Door) => d.rooms.find((r) => r !== world.player.room) ?? d.rooms[0];
    if (other) return { near: near.center.clone(), far: other.center.clone(), nearRoom: near.rooms.includes(g.room) ? g.room : of(near), farRoom: of(other), doors: [near, other] as [Door, Door] };
  }
  const here = nearestWall(g.room, g.head);
  if (!heard(here, BOTH_KNOCKS_LOUD)) return null;
  const rooms = world.rooms.filter((r) => r !== g.room && r !== world.player.room);
  for (const room of shuffled(rooms)) {
    const there = nearestWall(room, new Vector3((room.minX + room.maxX) / 2, 1.4, (room.minZ + room.maxZ) / 2));
    if (far(there, here) && far(there, g.position) && heard(there, BOTH_KNOCKS_LOUD)) return { near: here, far: there, nearRoom: g.room, farRoom: room, doors: null };
  }
  return null;
}
