import { Engine, Scene } from "../babylon";
import { writeGlb, type Part } from "../glb";
import { bedding } from "./bedding";
import { chairBack, wardrobeCrest, wardrobeDoor } from "./carving";
import { cushion, seatPad } from "./cushions";
import { television } from "./television";
import { upholstery } from "./upholstery";

/**
 * Makes every model in `models/` (`npm run models`, by way of models.html on the dev server): worked out here as finely as
 * there's time for, once, rather than as the house loads. Each comes out as .glb bytes, in base64, for the script to save.
 */
const MODELS: Record<string, (scene: Scene) => Part[]> = {
  armchair: (scene) => upholstery(scene, 0.75, 0.7, 1, 0.008, 0.0004),
  sofa: (scene) => upholstery(scene, 2.2, 0.9, 3, 0.008, 0.0004),
  bedding: (scene) => bedding(scene, 1.8, 2, 0.5, 0.009, 0.0006),
  "seat pad": (scene) => seatPad(scene, 0.005, 0.0004),
  cushion: (scene) => cushion(scene, 0.006, 0.0004),
  television: (scene) => television(scene, 0.004, 0.0003),
  "chair back": (scene) => chairBack(scene, 0.0025, 0.0002),
  "wardrobe door": (scene) => wardrobeDoor(scene, 0.003, 0.0002),
  "wardrobe crest": (scene) => wardrobeCrest(scene, 0.003, 0.0003),
};

const scene = new Scene(new Engine(document.createElement("canvas")));
const made: Record<string, string> = {};
for (const [name, make] of Object.entries(MODELS)) {
  const bytes = writeGlb(name, make(scene));
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  made[name] = btoa(text);
}
(window as unknown as { made: Record<string, string> }).made = made;
