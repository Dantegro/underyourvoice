import { Color3, MeshBuilder, StandardMaterial } from "./babylon";
import { drawTexture } from "./drawn";
import type { Room } from "./house";
import { OFFICE_DESK, OFFICE_DESK_OUT } from "./motelSpots";
import { drawPaper, SHEET, type Paper } from "./papers";
import { listedAs, saidAs, type Household, type Stay } from "./past";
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
}

/** A name dispatch has run, and what came back. */
export interface Run {
  stay: Stay;
  /** What dispatch said, or null while they're still looking. */
  answer: string | null;
  /** The ghost has given its own answer, as dispatch, while they looked. */
  misread?: boolean;
}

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

/** What comes back when a name's run, as dispatch reads it off the screen. */
function answerFor({ surname, household, year, happening }: Stay) {
  const who = listedAs(household);
  const yy = `'${String(year).slice(2)}`;
  if (happening === null)
    return vary("run nothing", [`${surname}. ${cap(who)}, ${yy}. Paid up and drove off. Nothing else on them.`, `Nothing on ${surname}. ${cap(who)}, checked out in ${yy}, never heard of since.`]);
  const gone = happening === "left" ? "Walked out overnight, never paid." : "Never checked out.";
  return vary("run record", [`${surname}. ${cap(who)}, ${yy}. On file for ${saidAs(happening)}. ${gone}`, `Got it. ${surname}, ${who}. ${yy}. That's the one with ${saidAs(happening)}. ${gone}`]);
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

  constructor(private world: World) {}

  /** For a visit left in the middle (`kept.ts`): rooms by name. */
  keep() {
    return { cleared: this.cleared.map(({ room, time }) => ({ room: room.name, time })), runs: this.runs.filter((r) => r.answer !== null).map(({ stay, answer }) => ({ surname: stay.surname, answer })) };
  }

  restore(kept: ReturnType<MotelCase["keep"]>, earlier: number) {
    const { world } = this;
    for (const { room, time } of kept.cleared) {
      const found = world.roomNamed(room);
      if (found) this.cleared.push({ room: found, time: time - earlier });
    }
    for (const { surname, answer } of kept.runs) {
      const stay = world.past.stays.find((s) => s.surname === surname);
      if (stay) this.runs.push({ stay, answer });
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
    this.cleared.push({ room, time: this.world.clock.time });
  }

  /** What dispatch says to a room being called clear, by them or not: copied, and what's left on the sheet. */
  copyClear(room: Room) {
    const left = this.left.filter((r) => r !== room);
    const said = vary("copy clear", [`Copy. ${The(room.name)}, clear.`, `${The(room.name)}, clear. Got it.`, `Copy that, ${the(room.name)}.`]);
    if (left.length === 0) return `${said} That's every room on my sheet.`;
    if (left.length <= 3) return `${said} That leaves ${list(left.map((r) => the(r.name)))}.`;
    return `${said} ${left.length} to go.`;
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
    run.answer = answerFor(run.stay);
    return run.answer;
  }
}

function list(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
