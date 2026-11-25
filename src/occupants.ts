import { recall } from "./storage";

/** How often there's somebody alive in there with it, of a hundred. */
const CHILD = 38;

/** It comes of the case number alone, so that the same number is always the same house. */
export const hasChildOf = (roll: number) => roll * 100 < CHILD;

/** What a visit that isn't to any case in particular has to have: the first is the ghost's alone. */
export const isDue = (hasChild: boolean) => !hasChild || recall<unknown[]>("cases", []).length > 0;
