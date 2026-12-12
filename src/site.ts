import { caseNumber, placeOf, type Site } from "./caseNumber";

/**
 * Which place this visit is in: the house, the closed motel or the garage. The case number decides, a third each, so the same
 * number is the same place, joined or taken up again. `?site=house|motel|station` asks on the dev server. Everything that's placed
 * by hand asks this, and the house's own places stay as they were. Once a place has been beaten, the title can ask for it
 * (`chosenPlace`), and the case is picked from those that are there.
 */
export type { Site };

const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get("site") : null;

export const site: Site = asked === "house" || asked === "motel" || asked === "station" ? asked : placeOf(caseNumber);

export const isMotel = site === "motel";
/** Lane's Garage, the closed filling station with the owner's flat behind it (`station.ts`). */
export const isStation = site === "station";
/** On the highway, with its lot or forecourt in front, rather than the house's lane and garden. */
export const isRoadside = isMotel || isStation;
/** What the place is called in passing, and its name. */
export const PLACE = isMotel ? "motel" : isStation ? "garage" : "house";
export const PLACE_NAME = isMotel ? "The Lane Motel" : isStation ? "Lane's Garage" : "The Lane house";

/** Whose hands a room was finished by: the house's parlour, the motel's builder, or the garage's working rooms. */
const WORKING = new Set<string>(["shop", "workshop", "parts room", "back corridor", "restroom", "cold room", "stockroom"]);
export function madeAs(room: { name: string }): "parlour" | "builder" | "working" {
  if (isMotel) return "builder";
  if (isStation && WORKING.has(room.name)) return "working";
  return "parlour";
}
