import { ShadowGenerator, type AbstractMesh, type Scene } from "@babylonjs/core";
import type { Room } from "./house";

/** Walls, floors and ceilings surround the lamp, so they've nothing to cast a shadow on. */
const SHELL = ["detail-wall", "floor", "ceiling"];

/**
 * Shadows of what each lamp lights. They're drawn again only when something in the room has moved, since each takes six
 * passes over the room.
 */
export function castLampShadows(scene: Scene, rooms: Room[], casters: AbstractMesh[]) {
  const able = new Set(casters.filter((m) => !SHELL.includes(m.name)));
  for (const room of rooms) {
    const { light } = room;
    // Past the globe it hangs in, and as far as it reaches.
    light.shadowMinZ = 0.15;
    light.shadowMaxZ = light.range;
    const shadows = new ShadowGenerator(768, light, true, null, true);
    shadows.usePoissonSampling = true;
    shadows.blurScale = 1; // wider, its four samples show as separate edges
    shadows.bias = 0.0025;
    shadows.normalBias = 0.01;
    // The room's walls would light these up a little.
    shadows.darkness = 0.3;
    const map = shadows.getShadowMap()!;
    map.refreshRate = 0;
    const inRoom = () => light.includedOnlyMeshes.filter((m) => able.has(m));
    // Now and not only when it's lit: materials leave out lights whose list is empty.
    map.renderList = inRoom();

    let drawn = NaN;
    scene.onBeforeRenderObservable.add(() => {
      if (light.intensity === 0) return;
      const meshes = inRoom();
      const state = meshes.reduce((sum, m) => (sum * 31 + m.uniqueId + m.getWorldMatrix().updateFlag) | 0, 0);
      if (state === drawn) return;
      map.renderList = meshes;
      // Drawing it before its shaders have compiled would leave it empty.
      if (!map.isReadyForRendering()) return;
      drawn = state;
      map.resetRefreshCounter();
    });
  }
}
