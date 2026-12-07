import { Color3, MeshBuilder, StandardMaterial } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { OFFICE_DESK, OFFICE_DESK_OUT } from "./motelSpots";
import { drawPaper, SHEET, type Paper } from "./papers";
import { listedAs, type Household, type Past, type Stay } from "./past";
import { rollOf, seedOf } from "./caseNumber";
import { Sheet } from "./child";
import { controls } from "./controls";
import { HideSpot } from "./hide";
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

/** A room called clear on the radio, by them or by what passes for them (a call, `testimony.ts`). */
export interface Cleared {
  room: Room;
  time: number;
  /** Where the child was hiding in it when it was called, if they were: what the report holds against them. */
  missed?: string | null;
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
export class MotelCase {
  readonly cleared: Cleared[] = [];
  readonly runs: Run[] = [];
  /** Where somebody could be that they've looked. */
  private readonly looked = new Set<Spot>();
  private looking: { spot: HideSpot; time: number } | null = null;

  constructor(private world: World) {}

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
    return { looked: [...this.looked].map((s) => spots.indexOf(s)), cleared: this.cleared.map(({ room, time, missed }) => ({ room: room.name, time, missed })), runs: this.runs.filter((r) => r.answer !== null || r.misread).map(({ stay, answer, misread }) => ({ surname: stay.surname, answer, misread })) };
  }

  restore(kept: ReturnType<MotelCase["keep"]>, earlier: number) {
    const { world, spots } = this;
    for (const i of kept.looked ?? []) if (spots[i]) this.looked.add(spots[i]);
    for (const { room, time, missed } of kept.cleared) {
      const found = world.roomNamed(room);
      if (found) this.cleared.push({ room: found, time: time - earlier, missed });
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

  /** On the sheet as far as dispatch knows: theirs, and what was called in for them and not taken back. */
  get sheet(): Cleared[] {
    const { log } = this.world;
    log.sync();
    const calls = log.lines.filter((l) => l.call?.clears && !l.struck).map((l) => ({ room: l.call!.clears!, time: l.time }));
    return [...this.cleared, ...calls].sort((a, b) => a.time - b.time);
  }

  /** Still to be cleared, as dispatch has it. */
  get left() {
    const { sheet } = this;
    return this.toClear.filter((r) => !sheet.some((c) => c.room === r));
  }

  /** They've called this room. */
  clear(room: Room) {
    const { child } = this.world;
    const missed = child && !child.isOut && !child.isFollowing && child.room === room ? child.where : null;
    this.cleared.push({ room, time: this.world.clock.time, missed });
  }

  /** What dispatch says to a room being called clear, by them or not: copied, and what's left on the sheet. */
  copyClear(room: Room) {
    const left = this.left.filter((r) => r !== room);
    const said = vary("copy clear", [`Copy. ${The(room.name)}, clear.`, `${The(room.name)}, clear. Got it.`, `Copy that, ${the(room.name)}.`]);
    if (left.length === 0) return `${said} That's every room on my sheet.`;
    if (left.length <= 3) return `${said} That leaves ${list(left.map((r) => the(r.name)))}.`;
    return `${said} ${left.length} to go.`;
  }

  /**
   * For the report: a room they called clear with somebody alive in it, or one they were never in, as the door had it. Theirs
   * only: what was called for them is the log's.
   */
  missed() {
    const { clock, walkie } = this.world;
    // As it was when they called it: the child may have gone in there since.
    const wrong = this.cleared.find((c) => c.missed);
    if (wrong) return `You called ${the(wrong.room.name)} clear at ${clock.timeOfNight(wrong.time)}. They were in there, ${wrong.missed}.`;
    const never = this.cleared.find((c) => walkie.dispatch.timeIn(c.room) === 0);
    return never ? `You called ${the(never.room.name)} clear at ${clock.timeOfNight(never.time)}. You were never in it. The door you'd gone through said it was.` : null;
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

  /** Dispatch has it, and reads it out. */
  answer(run: Run) {
    run.answer = answerFor(run.stay, this.world.past);
    return run.answer;
  }
}

function list(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
