import { caseNumber, rollOf, seedOf } from "./caseNumber";
import { record } from "./endings";
import type { Ghost } from "./ghost";
import { isMotel, isRoadside, isStation } from "./site";
import type { World } from "./world";

/** Characters across the car's terminal (`ride.ts`). */
export const ACROSS = 30;
/** The part of the case number its entries are made up from, so the same case shows the same ones. */
const PART = 77;
/** How often what the passer-by saw was where it keeps to. Otherwise it was nothing, at the other end. */
const SEEN_RIGHT = 0.7;
/** Minutes before they get there that it was called in. */
const SEEN_AGO = [16, 38];

const two = (n: number) => String(n).padStart(2, "0");
export const clockFace = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
const row = (label: string, text: string) => `${label.padEnd(10)}${text}`.slice(0, ACROSS);

/**
 * What the county has on tonight's call, on the terminal in dispatch's car on the way there (notes/play.md, "The drive").
 * The house tells its past: who, when and what. This is only about tonight, and each line says who it's from:
 * - how many rooms there are on record, so they know when they've seen them all;
 * - that the power's on and the water's off;
 * - one thing seen from the road, a while ago, at one end of the place: right two times in three, and stale either way;
 * - how many calls the address has had in a year, which goes by how busy its ghost is;
 * - what the last officer with their number left on file, as data: the mic check says it in words. Lines left standing
 *   are UNVERIFIED, not "no heart" (2026-12-09): the screen said the rule to somebody who might never have caught a call.
 * Never who's in there, what happened or which room, and never why it's still here.
 */
export function terminalRows(world: World, ghost: Ghost) {
  const roll = rollOf(seedOf(PART));
  const { clock, rooms, statement } = world;
  const rows = [`CASE ${caseNumber}  ${isMotel ? "PREMISES CHECK" : "WELFARE CHECK"}`, isMotel ? "LANE MOTEL  COUNTY RD" : isStation ? "LANES GARAGE  COUNTY RD" : "LANE HOUSE  COUNTY RD", "-".repeat(ACROSS)];

  rows.push(row("ASSESSOR", `1 FLOOR ${rooms.length} ROOMS`), row("", isMotel ? "CLOSED. NO KEYHOLDER" : isStation ? "CLOSED. FLAT AT REAR" : "ATTIC SEALED"));
  rows.push(row("UTILITY", "POWER LIVE WATER OFF"));

  // Where it keeps to, as somebody driving past would put it: an end of the motel, the front or the back of the house.
  const middle = (r: { minX: number; maxX: number; minZ: number; maxZ: number }) => (isRoadside ? (r.minX + r.maxX) / 2 : (r.minZ + r.maxZ) / 2);
  const middles = rooms.map(middle).sort((a, b) => a - b);
  const isFar = middle(ghost.favorite) > middles[Math.floor(middles.length / 2)];
  const said = roll() < SEEN_RIGHT ? isFar : !isFar;
  const where = isRoadside ? (said ? "EAST END" : "WEST END") : said ? "REAR WINDOW" : "FRONT WINDOW";
  const ago = Math.round(SEEN_AGO[0] + roll() * (SEEN_AGO[1] - SEEN_AGO[0]));
  rows.push(row(clockFace(clock.minutesAt() - ago), "MOTORIST: MOVEMENT"), row("", `${where}. UNCONF.`));

  const calls = Math.max(1, Math.round(2 + 16 * (ghost.haunting.activity - 0.8) + 2 * roll()));
  rows.push(row("CALLS/YR", `${calls}  ALL UNFOUNDED`));

  const last = record().at(-1);
  const unsaid = statement.standing.length;
  if (!last) rows.push(row("PREV 12", "FILE SEALED"));
  // Whatever walked out as them signed off, and never logged off.
  else if (last.ending === "taken") rows.push(row("PREV 12", "SIGNED OFF. STILL"), row("", "LOGGED ON THIS MDT"));
  else if (unsaid > 0) rows.push(row("PREV 12", "STATEMENT FILED"), row("", `${unsaid} LINE${unsaid === 1 ? "" : "S"} UNVERIFIED`));
  else rows.push(row("PREV 12", statement.isClean ? "STATEMENT CLEAN" : "STATEMENT FILED"));
  return rows;
}
