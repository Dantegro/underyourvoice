/**
 * Which place this visit is in: the house, or the closed motel (notes/maps.md). Only `?site=motel` on the dev server asks for the
 * motel for now, until it has everything the house does. Everything that's placed by hand asks this, and the house's own
 * places stay as they were, so that a case number still makes the same house.
 */
export type Site = "house" | "motel";

export const site: Site = import.meta.env.DEV && new URLSearchParams(location.search).get("site") === "motel" ? "motel" : "house";

export const isMotel = site === "motel";
