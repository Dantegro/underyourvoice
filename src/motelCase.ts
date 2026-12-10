import { Color3, MeshBuilder, StandardMaterial } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { OFFICE_DESK, OFFICE_DESK_OUT } from "./motelSpots";
import { drawPaper, SHEET, type Paper } from "./papers";
import { listedAs, type Household, type Past, type Stay } from "./past";
import { hasChild, rollOf, seedOf } from "./caseNumber";
import { Sheet } from "./child";
import { controls } from "./controls";
import { HideSpot } from "./hide";
import type { NameRuns } from "./records";
import { The, the, vary } from "./vary";
import type { World } from "./world";

/**
 * How a call to the motel is worked (notes/maps.md, "The motel's own case"): what's different from the house is the paperwork.
 * The officer clears it room by room and says so, and dispatch keeps the sheet and asks after what's left; the guests are names
 * on cards, which dispatch can run while the officer waits.
 */

/** Who signed in, as the card has it. */
const PARTY: Record<Household, string> = { family: "2 adults, 1 child", elderly: "2, elderly", lodger: "1, weekly rate", nurse: "2, patient & nurse" };
/** The office desk's top, and where along it the cards lie (`motelFurnish.ts`). */
const DESK_TOP = 0.763;
const CARDS_AT = [OFFICE_DESK - 0.17, OFFICE_DESK + 0.02, OFFICE_DESK + 0.2];
const CARD = { width: 0.13, height: 0.165 };

/**
 * What a room on the sheet is, as it's found (2026-12-07): clear was yes or no, and nothing in a room said anything. Shut up,
 * as most are; broken into, from outside, by somebody living; somebody sleeping in it, which is the runaway, and warm; or kept
 * as a guest left it, which is its own, and cold. Warm is living, cold is it.
 */
export type RoomState = "shut" | "broken" | "staying" | "kept";
/** Which units are which: a part of the case number. */
const STATES = 53;
/** As the report puts it. */
export const STATE_SAID: Record<RoomState, string> = { shut: "shut up", broken: "broken into", staying: "somebody sleeping there", kept: "kept as a guest left it" };
/** In their notes, the first time they look into anything in it: what's plain to anybody who looks. */
const SIGNS: Record<RoomState, string[]> = {
  shut: ["Bare ticking under the cover. Dust, and cold. Nobody's slept here in years", "Dust on everything, the pillow too. Nobody's been in"],
  broken: ["Somebody's been through it. A drawer out on the floor, the window catch bent", "Forced. Drawers out, things all over. Nobody here now"],
  staying: ["A blanket on the floor, and wrappers. It's still warm", "Somebody's been sleeping in here. The bedding's still warm"],
  kept: ["Everything left out ready for somebody. Cold as a cellar, colder than the rest", "Made up for a guest. It's freezing in here, and only in here"],
};
/** Most times dispatch sends them back to a room they've done, and how long between. */
const MOST_REOPENED = 2;
const REOPENS_APART = 240;

/** A room called clear on the radio, by them or by what passes for them (a call, `testimony.ts`). */
export interface Cleared {
  room: Room;
  time: number;
  /** Where the child was hiding in it when it was called, if they were: what the report holds against them. */
  missed?: string | null;
  /** What it went down as. What the ghost calls in is always shut up. */
  as: RoomState;
  /** What it really was when it was said: somebody hiding in it makes it somebody's. */
  was: RoomState;
}

/** A name dispatch has run, and what came back. */
export interface Run {
  stay: Stay;
  /** What dispatch said, or null while they're still looking. */
  answer: string | null;
  /** What the ghost said came back, as dispatch, while they looked: heard first, so it's on the file first. */
  misread?: string;
}

/** Somewhere in a room that somebody could be: to get into, or under a sheet. */
type Spot = HideSpot | Sheet;
/**
 * Seconds looking into one, from as near as it's used from, for it to have been looked into (2026-12-07): a room was clear for
 * having stood in it, which asked nothing of them. Under a bed or a desk it has to be from down there.
 */
const LOOKS_AFTER = 0.5;
const where = (spot: Spot) => (spot instanceof Sheet ? "under the sheet" : spot.place.where);

const papers = new WeakMap<Paper, Stay>();
/** The stay a card is for, if it's one. */
export const stayOf = (paper: Paper) => papers.get(paper) ?? null;

function cardFor(stay: Stay): Paper {
  const number = stay.unit.slice(5);
  const out = stay.happening === null ? "Paid. Checked out" : stay.happening === "left" ? "Gone overnight. Unpaid" : "";
  const gotOut = stay.happening === null ? "Paid, and checked out." : stay.happening === "left" ? "Gone in the night, the bill unpaid." : "Never checked out.";
  const paper: Paper = {
    of: { household: stay.household },
    name: "registration card",
    hand: "typed",
    lines: ["LANE MOTEL", "REGISTRATION", "", `Name:  ${stay.name}`, `Party: ${PARTY[stay.household]}`, `Room:  ${number}`, `In:    ${stay.month} ${stay.day}, ${stay.year}`, `Nights: ${stay.nights}`, `Out:   ${out}`],
    gist: `A registration card: ${stay.name}, ${PARTY[stay.household]}, room ${number}, ${stay.month} ${stay.year}. ${gotOut}`,
  };
  papers.set(paper, stay);
  return paper;
}

/** The three cards, face up on the office desk where the owner left them out: the ones he couldn't file away. */
export function fileCards(world: World) {
  const { scene, house, finds, past } = world;
  const office = house.rooms.study;
  past.stays.forEach((stay, i) => {
    const paper = cardFor(stay);
    const mat = new StandardMaterial("card", scene);
    const texture = drawTexture(scene, "card", SHEET.width, SHEET.height, (c) => drawPaper(c, paper), false, true);
    mat.diffuseTexture = texture;
    mat.specularColor = Color3.Black();
    const mesh = MeshBuilder.CreatePlane("card", CARD, scene);
    mesh.material = mat;
    mesh.receiveShadows = true;
    office.light.includedOnlyMeshes.push(mesh);
    // Laid face up, read from the chair: its top toward the wall.
    mesh.position.set(office.maxX - OFFICE_DESK_OUT - 0.08 + 0.03 * i, DESK_TOP + 0.001 * i, CARDS_AT[i]);
    mesh.rotation.set(Math.PI / 2, -Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0);
    mesh.computeWorldMatrix(true);
    finds.add(mesh, paper, office, texture);
  });
}

/**
 * What each unit shows of what it is (`RoomState`), drawn into its kit before the kits are built: a drawer out on the floor,
 * papers and glass under the window; a blanket, a pillow, a bottle and wrappers, and a bag; a case packed by the wall, and that
 * stay's newspaper folded on the bed, to be read. Shut rooms are as they're furnished. The end room is its own (`motelFurnish.ts`).
 */
export function dressRooms(world: World) {
  const { motelCase, house, past, finds } = world;
  if (!motelCase) return;
  const end = house.rooms["end room"];
  for (const [room, state] of motelCase.states) {
    if (room === end || !/^room \d+$/.test(room.name)) continue;
    const k = house.kits.get(room)!;
    const x0 = room.minX;
    if (state === "broken") {
      k.place([x0 + 1.0, 0, 2.75], 0.5, () => {
        k.box("wood", [-0.28, 0, -0.2], [0.28, 0.13, 0.2], "#4e3c2a");
        k.box("matte", [-0.24, 0.01, -0.16], [0.24, 0.115, 0.16], "#2a221a");
      });
      [[1.5, 3.2, 0.4], [1.9, 3.45, -0.7], [1.3, 3.55, 1.2]].forEach(([x, z, yaw]) => k.place([x0 + x, 0, z], yaw, () => k.box("matte", [-0.1, 0.002, -0.14], [0.1, 0.005, 0.14], "#cfc6ad")));
      for (let i = 0; i < 6; i++) k.place([x0 + 2.2 + Math.random() * 0.5, 0, 0.25 + Math.random() * 0.35], Math.random() * 3, () => k.box("shiny", [-0.03, 0, -0.02], [0.03, 0.004, 0.02], "#a9b8b6"));
    } else if (state === "staying") {
      k.place([x0 + 0.95, 0, 2.75], 0.3, () => {
        k.box("cloth", [-0.45, 0, -0.3], [0.45, 0.07, 0.3], "#5b2f2a");
        k.box("cloth", [-0.4, 0.07, -0.14], [-0.05, 0.16, 0.14], "#b8b0a0");
        k.solid("case", [-0.45, 0, -0.3], [0.45, 0.16, 0.3]);
      });
      k.cylinder("shiny", [x0 + 1.3, 0, 3.35], 0.22, 0.07, "#5f7f76");
      [[1.5, 3.45, "#b03a2e"], [1.62, 3.3, "#d4a017"], [1.2, 2.25, "#3d6fa8"]].forEach(([x, z, color]) => k.place([x0 + (x as number), 0, z as number], Math.random() * 3, () => k.box("matte", [-0.05, 0.001, -0.035], [0.05, 0.006, 0.035], color as string)));
      k.place([x0 + 0.8, 0, 0.85], 0.2, () => {
        k.box("cloth", [-0.15, 0, -0.1], [0.15, 0.34, 0.1], "#2e3b55");
        k.solid("bag", [-0.15, 0, -0.1], [0.15, 0.34, 0.1]);
      });
    } else if (state === "kept") {
      k.place([x0 + 1.0, 0, 2.8], 0.2, () => {
        k.box("matte", [-0.32, 0, -0.11], [0.32, 0.46, 0.11], "#5a3b25");
        k.box("shiny", [-0.08, 0.46, -0.02], [0.08, 0.5, 0.02], "#2b2118");
        // Stood on the floor at the foot of the bed, and walked through until 2026-12-09.
        k.solid("case", [-0.32, 0, -0.11], [0.32, 0.46, 0.11]);
      });
      const stay = past.stays.find((s) => s.household === past.household);
      if (stay) {
        const paper: Paper = {
          of: { household: stay.household },
          name: "newspaper",
          hand: "printed",
          lines: ["THE COUNTY HERALD", `${stay.month} ${stay.day}, ${stay.year}`, "", ...(past.cuttings.find((c) => c.year === stay.year)?.headline.match(/.{1,22}(\s|$)/g) ?? ["MOTEL TRADE SLOW"]), "", "Folded open at the", "weather. Nobody has", "turned the page."],
          gist: `A newspaper left on the bed in ${the(room.name)}, ${stay.month} ${stay.day}, ${stay.year}. Nobody has turned the page.`,
        };
        const { scene } = world;
        const mat = new StandardMaterial("card", scene);
        const texture = drawTexture(scene, "card", SHEET.width, SHEET.height, (c) => drawPaper(c, paper), false, true);
        mat.diffuseTexture = texture;
        mat.specularColor = Color3.Black();
        const mesh = MeshBuilder.CreatePlane("card", { width: 0.24, height: 0.3 }, scene);
        mesh.material = mat;
        mesh.receiveShadows = true;
        room.light.includedOnlyMeshes.push(mesh);
        mesh.position.set(room.maxX - 1.25, 0.56, 1.95);
        mesh.rotation.set(Math.PI / 2, 0.3, 0);
        mesh.computeWorldMatrix(true);
        finds.add(mesh, paper, room, texture);
      }
    }
  }
}

/** Which of the two with something on file has only half of it: its folder's out (a part of the case number). */
const PARTIAL = 37;
/** Whether the one who paid and left signed a name that was nobody's (a part of the case number). */
const FALSE_NAME = 47;

/** What comes back when a name's run, as dispatch reads it off the screen. */
function answerFor(stay: Stay, { stays, cuttings }: Past) {
  const { surname, household, year, happening } = stay;
  const who = listedAs(household);
  const yy = `'${String(year).slice(2)}`;
  // Not both: the cards and two runs would say which happening was whose, which the house never says outright.
  const filed = stays.filter((s) => s.happening !== null);
  if (filed.length > 1 && filed[Math.floor(rollOf(seedOf(PARTIAL))() * filed.length)] === stay) {
    const gone = happening === "left" ? "Walked out overnight, never paid." : "Never checked out.";
    return vary("run partial", [`${surname}. ${cap(who)}, ${yy}. There's a file, but the folder's signed out. Since ${yy}. ${gone}`, `Got a card for ${surname}, ${who}, ${yy}. Says see file. The file's not here. ${gone}`]);
  }
  // The one nothing happened to, half the time, was never who the card says: a motel's own kind of nothing, and as odd to hear
  // as what the ghost makes up while dispatch is away.
  if (happening === null && rollOf(seedOf(FALSE_NAME))() < 0.5)
    return vary("run false name", [`${surname}. Nobody by that name, anywhere. The address on the card's a vacant lot. Paid cash, drove off in ${yy}.`, `I've no ${surname} at all. The plate on that card was never issued. Whoever it was paid cash and left, ${yy}.`]);
  if (happening === null)
    return vary("run nothing", [`${surname}. ${cap(who)}, ${yy}. Paid up and drove off. Nothing else on them.`, `Nothing on ${surname}. ${cap(who)}, checked out in ${yy}, never heard of since.`]);
  const gone = happening === "left" ? "Walked out overnight, never paid." : "Never checked out.";
  // What's on file is what the cutting says, which fits several things: never which happening was whose (notes/house.md).
  const cutting = cuttings.find((c) => c.year === year)?.headline ?? "NO FURTHER ACTION";
  return vary("run record", [`${surname}. ${cap(who)}, ${yy}. There's a file. Cutting on top says "${cutting}". ${gone}`, `Got it. ${surname}, ${who}. ${yy}. Folder with a cutting in it. "${cutting}". ${gone}`]);
}

/** What the ghost says came back, in dispatch's voice, while dispatch is still looking: the wrong one. */
export function falseAnswer({ surname, household, happening }: Stay) {
  if (happening !== null) return vary("run false clean", [`Nothing on ${surname}. Paid and left.`, `${surname}'s clean. Checked out. Go on.`]);
  const lie = vary("run false lie", ["a drowning", "somebody shut in and left", "a killing"]);
  return `${surname}. ${cap(listedAs(household))}. On file for ${lie}. Never checked out.`;
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The sheet of rooms called clear, and the names run, for the visit. Only in the motel. */
export class MotelCase implements NameRuns {
  readonly readOn = "Off a registration card.";
  readonly cleared: Cleared[] = [];
  readonly runs: Run[] = [];
  /** Where somebody could be that they've looked. */
  private readonly looked = new Set<Spot>();
  private looking: { spot: HideSpot; time: number } | null = null;
  /** What each room really is (`RoomState`). */
  readonly states = new Map<Room, RoomState>();
  /** The unit a runaway's been sleeping in, if there's one in the motel: they start the night there. */
  readonly camp: Room | null = null;
  /** Rooms they've looked into anything in since they were last sent back to them, and when each was. */
  private readonly searched = new Set<Room>();
  private readonly reopened = new Map<Room, number>();

  constructor(private world: World) {
    // A roll of its own, so the rest of the case is built as it was.
    const roll = rollOf(seedOf(STATES));
    const one = <T>(of: T[]) => of[Math.floor(roll() * of.length)];
    const { house, past } = world;
    const units = world.rooms.filter((r) => /^room \d+$/.test(r.name));
    for (const room of world.rooms) this.states.set(room, "shut");
    const end = house.rooms["end room"];
    if (end) this.states.set(end, "kept");
    // The unit on the card of whoever it still is: which card is the ghost's is what a kept room says.
    const theirs = past.stays.find((s) => s.household === past.household);
    const kept = (theirs && units.find((u) => u.name === theirs.unit)) ?? null;
    if (kept) this.states.set(kept, "kept");
    const free = units.filter((u) => u !== kept);
    if (hasChild && free.length > 0) this.camp = one(free);
    if (this.camp) this.states.set(this.camp, "staying");
    const rest = free.filter((u) => u !== this.camp);
    // Two of five units: there are never more than five numbered ones.
    for (let i = 0; i < (units.length >= 5 ? 2 : 1) && rest.length > 0; i++) this.states.set(rest.splice(Math.floor(roll() * rest.length), 1)[0], "broken");
  }

  /** What it is now: a room somebody alive is hiding in is somebody's, whatever it was. */
  private truth(room: Room): RoomState {
    const { child } = this.world;
    if (child && !child.isOut && !child.isFollowing && child.room === room) return "staying";
    return this.states.get(room) ?? "shut";
  }

  private get spots(): Spot[] {
    return [...this.world.hides, ...this.world.sheets];
  }

  /** Where in a room they haven't looked yet. */
  unlooked(room: Room) {
    return this.spots.filter((s) => s.room === room && !this.looked.has(s));
  }

  /** They've looked: by lifting a sheet or getting in themselves, or by `update`. Whoever's there is found as if touched. */
  look(spot: Spot, finds = true) {
    if (this.looked.has(spot)) return;
    this.looked.add(spot);
    if (finds) spot.isTaken();
    this.noteRoom(spot.room);
  }

  /** The first look into anything in a room shows what kind of room it is: noted, as anything plain to see is. */
  private noteRoom(room: Room) {
    if (this.searched.has(room) || !this.toClear.includes(room)) return;
    this.searched.add(room);
    const state = this.states.get(room) ?? "shut";
    this.world.notebook.addOnceOver({ text: vary(`note room ${state}`, SIGNS[state]), kind: "searched", room: room.name, weight: Infinity }, { after: 0.6 });
  }

  /** What the prompt adds to somewhere to hide that's still to be looked under, standing over it. */
  hintFor(spot: HideSpot) {
    return this.looked.has(spot) || spot.kind !== "bed" || this.world.player.isCrouched ? "" : `   [${controls.label("crouch")}] Get down to look`;
  }

  /** Each frame of the host's game: what they're looking into. */
  update(dt: number) {
    const { player } = this.world;
    if (player.hiding) this.look(player.hiding.spot, false);
    const { aimed } = player;
    const spot = aimed instanceof HideSpot && !this.looked.has(aimed) && (aimed.kind !== "bed" || player.isCrouched) ? aimed : null;
    if (!spot) return void (this.looking = null);
    if (this.looking?.spot !== spot) this.looking = { spot, time: 0 };
    if ((this.looking.time += dt) >= LOOKS_AFTER) this.look(spot);
  }

  /** Dispatch, to a room called clear with somewhere in it not looked: it stays on the sheet. */
  askLooked(room: Room, spot: Spot) {
    const at = where(spot);
    return vary("ask looked", [`${The(room.name)}? You look ${at}?`, `Not yet. Look ${at}, then call it.`, `I'll mark ${the(room.name)} when you've looked ${at}.`]);
  }

  /** For a visit left in the middle (`kept.ts`): rooms by name. */
  keep() {
    const { spots } = this;
    return {
      looked: [...this.looked].map((s) => spots.indexOf(s)),
      searched: [...this.searched].map((r) => r.name),
      reopened: [...this.reopened].map(([room, time]) => ({ room: room.name, time })),
      cleared: this.cleared.map(({ room, time, missed, as, was }) => ({ room: room.name, time, missed, as, was })),
      runs: this.runs.filter((r) => r.answer !== null || r.misread).map(({ stay, answer, misread }) => ({ surname: stay.surname, answer, misread })),
    };
  }

  restore(kept: ReturnType<MotelCase["keep"]>, earlier: number) {
    const { world, spots } = this;
    for (const i of kept.looked ?? []) if (spots[i]) this.looked.add(spots[i]);
    for (const name of kept.searched ?? []) {
      const room = world.roomNamed(name);
      if (room) this.searched.add(room);
    }
    for (const { room, time } of kept.reopened ?? []) {
      const found = world.roomNamed(room);
      if (found) this.reopened.set(found, time - earlier);
    }
    for (const { room, time, missed, as, was } of kept.cleared) {
      const found = world.roomNamed(room);
      if (found) this.cleared.push({ room: found, time: time - earlier, missed, as: as ?? "shut", was: was ?? "shut" });
    }
    for (const { surname, answer, misread } of kept.runs) {
      const stay = world.past.stays.find((s) => s.surname === surname);
      // One dispatch was still looking for when it was left has come back since, or it would hold up every run after it.
      if (stay) this.runs.push({ stay, answer: answer ?? answerFor(stay, world.past), misread });
    }
  }

  /** Rooms there are to clear: not the way through, and not one they can't get into. */
  get toClear() {
    const { world } = this;
    return world.rooms.filter((r) => r !== world.house.rooms.hallway && r !== world.house.rooms.passage && !world.doors.some((d) => d.isLocked && d.spec.rooms.includes(r)));
  }

  /**
   * On the sheet as far as dispatch knows: theirs, and what was called in for them and not taken back, which is always shut up.
   * What was put down for a room before they were sent back to it is off it.
   */
  get sheet(): Cleared[] {
    const { log } = this.world;
    log.sync();
    const calls = log.lines.filter((l) => l.call?.clears && !l.struck).map((l): Cleared => ({ room: l.call!.clears!, time: l.time, as: "shut", was: this.states.get(l.call!.clears!) ?? "shut" }));
    return [...this.cleared, ...calls].filter((c) => c.time >= (this.reopened.get(c.room) ?? -Infinity)).sort((a, b) => a.time - b.time);
  }

  /** Still to be cleared, as dispatch has it. */
  get left() {
    const { sheet } = this;
    return this.toClear.filter((r) => !sheet.some((c) => c.room === r));
  }

  /** They've reported this one themselves since they were last sent back to it. */
  hasReported(room: Room) {
    return this.cleared.some((c) => c.room === room && c.time >= (this.reopened.get(room) ?? -Infinity));
  }

  /** They've reported this room as this. `room` is what the door said; what it was is the room they were in. */
  report(room: Room, as: RoomState) {
    const { child, player } = this.world;
    const was = this.truth(player.room);
    const missed = as !== "staying" && child && !child.isOut && !child.isFollowing && child.room === player.room ? child.where : null;
    this.cleared.push({ room, time: this.world.clock.time, missed, as, was });
  }

  /** What dispatch says to a room being reported, by them or not: copied, and what's left on the sheet. They know nothing to hold it against. */
  copyReport(room: Room, as: RoomState) {
    const left = this.left.filter((r) => r !== room);
    const name = room.name;
    const said = {
      shut: () => vary("copy clear", [`Copy. ${The(name)}, shut up.`, `${The(name)}, nobody. Got it.`, `Copy that, ${the(name)}.`]),
      broken: () => vary("copy broken", [`Forced entry, ${the(name)}. Copy. Watch yourself.`, `Broken into. Copy. Whoever it was, they could still be about.`]),
      staying: () => vary("copy staying", [`Warm? Then they're close, 12. They'll have heard you. Find them.`, `Somebody's living in ${the(name)}. Copy. They won't have gone far.`]),
      kept: () => vary("copy kept", [`Made up for who? Nobody's stayed there since it closed. ...I'll put it down how you said.`, `Kept for somebody. Copy. ...Whose room was ${the(name)}? Check the cards.`]),
    }[as]();
    if (left.length === 0) return `${said} That's every room on my sheet. Lock it up on your way out, and I'll read it back to you at the car.`;
    if (left.length <= 3) return `${said} That leaves ${list(left.map((r) => the(r.name)))}.`;
    return `${said} ${left.length} to go.`;
  }

  /** What dispatch says to a room called clear in their voice. */
  copyClear(room: Room) {
    return this.copyReport(room, "shut");
  }

  /**
   * A room on the sheet where something alive or not has been seen since (2026-12-07): a car going by saw a light. Only where
   * one of them really is, and not where they are.
   */
  toReopen(ghostIn: Room) {
    const { child, clock, hold, player } = this.world;
    if (this.reopened.size >= MOST_REOPENED || hold.stage < 1) return null;
    if ([...this.reopened.values()].some((t) => clock.time - t < REOPENS_APART)) return null;
    const there = [child && !child.isOut && !child.isFollowing ? child.room : null, ghostIn].filter((r): r is Room => r !== null && r !== player.room);
    return this.sheet.find((c) => there.includes(c.room) && c.as !== "staying") ?? null;
  }

  /** Dispatch has sent them back: it's off the sheet, and has to be looked through again. */
  reopen(room: Room) {
    this.reopened.set(room, this.world.clock.time);
    this.searched.delete(room);
    for (const spot of this.spots) if (spot.room === room) this.looked.delete(spot);
  }

  /** What dispatch says to send them back. */
  backTo({ room, as }: Cleared) {
    const name = room.name;
    return vary("order back", [
      `A car going by says there's a light moving in ${the(name)}. I've got that down as ${STATE_SAID[as]}. Go back through it.`,
      `Somebody in the lot says there's a face at the window of ${the(name)}. That's one you've done. Do it again.`,
    ]);
  }

  /**
   * For the report: a room they called clear with somebody alive in it, or one they were never in, as the door had it, and how
   * much of the sheet they signed was so.
   */
  missed() {
    const { clock, walkie } = this.world;
    const lines: string[] = [];
    // Their own reports still on the sheet: one they were sent back over and put right isn't held against them.
    const { sheet } = this;
    const own = sheet.filter((c) => this.cleared.includes(c));
    // As it was when they called it: the child may have gone in there since.
    const wrong = own.find((c) => c.missed);
    if (wrong) lines.push(`You reported ${the(wrong.room.name)} at ${clock.timeOfNight(wrong.time)}. They were in there, ${wrong.missed}.`);
    const never = own.find((c) => walkie.dispatch.timeIn(c.room) === 0);
    if (!wrong && never) lines.push(`You reported ${the(never.room.name)} at ${clock.timeOfNight(never.time)}. You were never in it. The door you'd gone through said it was.`);
    if (sheet.length > 0) {
      const off = sheet.filter((c) => c.as !== c.was);
      const right = sheet.length - off.length;
      lines.push(off.length === 0 ? `Every room on the sheet you signed was as you said.` : `Of ${sheet.length} rooms on the sheet you signed, ${right === 0 ? "none" : right} ${right === 1 ? "was" : "were"} as it says.`);
      const first = off.find((c) => c !== wrong && c !== never);
      if (first) lines.push(`${The(first.room.name)} went down as ${STATE_SAID[first.as]}. It was ${STATE_SAID[first.was]}.`);
    }
    return lines.length > 0 ? lines.join(" ") : null;
  }

  /** Names on cards they've read, not yet run. */
  get toRun() {
    const { finds } = this.world;
    const read = finds.found.map((f) => stayOf(f.paper)).filter((s): s is Stay => s !== null);
    return read.filter((s) => !this.runs.some((r) => r.stay === s));
  }

  /** Waiting on dispatch for one. */
  get running() {
    return this.runs.find((r) => r.answer === null) ?? null;
  }

  run(stay: Stay) {
    this.runs.push({ stay, answer: null });
  }

  /** Nobody heard what came back. */
  dropRunning() {
    const { running } = this;
    if (running) this.runs.splice(this.runs.indexOf(running), 1);
  }

  /** What the ghost says came back, in dispatch's voice, while they look. */
  falseAnswer(stay: Stay) {
    return falseAnswer(stay);
  }

  /** Dispatch has it, and reads it out. */
  answer(run: Run) {
    run.answer = answerFor(run.stay, this.world.past);
    return run.answer;
  }
}

function list(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
