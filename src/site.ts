import { caseNumber, placeOf, type Site } from "./caseNumber";

/**
 * Which place this visit is in: the house, or the closed motel (notes/maps.md). The case number decides, half and half, so the
 * same number is the same place, joined or taken up again. `?site=house|motel` asks on the dev server. Everything that's placed
 * by hand asks this, and the house's own places stay as they were. Once a place has been beaten, the title can ask for it
 * (`chosenPlace`), and the case is picked from those that are there.
 */
export type { Site };

const asked = import.meta.env.DEV ? new URLSearchParams(location.search).get("site") : null;

export const site: Site = asked === "house" || asked === "motel" ? asked : placeOf(caseNumber);

export const isMotel = site === "motel";
