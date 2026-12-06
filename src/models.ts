import armchair from "../models/armchair.glb?url";
import bedding from "../models/bedding.glb?url";
import cushion from "../models/cushion.glb?url";
import seatPad from "../models/seat-pad.glb?url";
import sofa from "../models/sofa.glb?url";
import { readGlb, type Part } from "./glb";

/** Models made ahead of time (`src/models`, `npm run models`), by name. */
const MADE = { armchair, sofa, bedding, cushion, "seat pad": seatPad };
export type ModelName = keyof typeof MADE;

const loaded = new Map<ModelName, Part[]>();

/** Fetched before the house is built, which draws them in with its kit (`Kit.model`). */
export async function loadModels() {
  await Promise.all(
    Object.entries(MADE).map(async ([name, url]) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Model ${name}: ${response.status} for ${url} (npm run models)`);
      loaded.set(name as ModelName, readGlb(await response.arrayBuffer()));
    }),
  );
}

export function modelParts(name: ModelName) {
  const parts = loaded.get(name);
  if (!parts) throw new Error(`Model ${name} isn't loaded`);
  return parts;
}
