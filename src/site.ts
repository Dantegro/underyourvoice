import { caseNumber, rollOf, seedOf } from "./caseNumber";

/**
 * Which place this visit is in: the house, or the closed motel (notes/maps.md). The case number decides, half and half, so the
 * same number is the same place, joined or taken up again. `?site=house|motel` asks on the dev server. Everything that's placed
 * by hand asks this, and the house's own places stay as they were.
 */
export type Site = "house" | "motel";

/** The part of the case number that picks the place (`seedOf`). */
const PLACE = 5113;
const MOTELS = 0.5;

const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get("site") : null;

export const site: Site = asked === "house" || asked === "motel" ? asked : rollOf(seedOf(PLACE, caseNumber))() < MOTELS ? "motel" : "house";

export const isMotel = site === "motel";
