// What must never be true, checked inside a run as it goes rather than in a run of its own: about once a simulated second, by
// way of `simulate`, and once a second of drawn frames. Costs next to nothing, so every script that drives the game puts it on.
//
//   import { guard, broken } from "./invariants.mjs";
//   await guard(page);                 // after going in; { solids: true } too where the player is moved by real keys
//   const wrong = await broken(page);  // what broke since, each once, with when
//
// Add one when a bug is worth not seeing again in any run, not only in smoke. Keep each cheap: it runs every second.

/** Puts the checks on in the page. `solids`: the player standing inside furniture or a wall, only where they walk for real. */
export const guard = (page, { solids = false } = {}) => page.evaluate(install, { solids });

/** What broke since it was put on (or last asked), each kind once. */
export const broken = (page) => page.evaluate(() => (window.__broken ?? []).splice(0));

async function install({ solids }) {
  if (window.__guarded) return;
  window.__guarded = true;
  const { world, ghost, scene } = window;
  // Where things may lie below the floor, from the places' own numbers, so moving either doesn't fail every run there.
  const [{ POOL }, { PIT }] = await Promise.all([import("/src/motelSpots.ts"), import("/src/stationSpots.ts")]);
  const seen = new Set();
  const list = (window.__broken = []);
  const fail = (kind, what) => {
    if (seen.has(kind) || list.length > 20) return;
    seen.add(kind);
    list.push(`${kind} at ${world.clock.time.toFixed(1)} s: ${what}`);
  };
  const finite = (v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
  const at = (v) => `${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)}`;

  const check = () => {
    const cam = world.player.camera.position;
    if (!finite(cam)) fail("player position", "isn't a number");
    // Hidden under a bed, or down on the floor having lost time, the eyes are rightly lower. Over what they stand on, which is
    // below the ground in the motel's drained pool.
    else if ((cam.y - Math.min(0, world.player.standing ?? 0) < 0.2 && !world.player.hiding && !world.player.isOut) || cam.y > 4) fail("player height", `eyes at ${cam.y.toFixed(2)} m`);
    // Lifted onto furniture: pushed into a low table, the collision box climbs onto it, as stepping back from the ghost did
    // (2026-12-08). Their eyes are never more than standing height over what they stand on, crouched or down less again.
    else if (!world.player.hiding && !world.player.isOut && !world.player.peeping && cam.y - (world.player.standing ?? 0) + world.player.lowered > 2.05) fail("player lifted", `eyes at ${cam.y.toFixed(2)} m, ${world.player.lowered.toFixed(2)} down, in the ${world.player.room.name} at ${cam.x.toFixed(1)}, ${cam.z.toFixed(1)} (${window.__doing ?? "the night"}; ${ghost.glimpse?.kind ?? "no sighting"}${ghost.search ? ", searching" : ""}${world.player.collapse.isActive ? ", down" : ""}, the ghost ${Math.hypot(ghost.position.x - cam.x, ghost.position.z - cam.z).toFixed(1)} m off)`);
    if (!finite(ghost.position)) fail("ghost position", "isn't a number");
    // A word the lexicon hasn't got is said by its spelling, and comes out wrong: each wants an entry in src/lexicon.ts.
    for (const word of window.spelledOut ?? []) fail(`said by its spelling: ${word}`, "not in the lexicon");
    for (const item of world.items) {
      const p = item.mesh.position;
      // The motel's drained pool and the garage's pit, a little past their edges for what lies against a wall.
      const inPool = world.motel && p.y > -(POOL.deep + 0.4) && p.x > POOL.minX && p.x < POOL.maxX && p.z > POOL.minZ && p.z < POOL.maxZ;
      const inPit = world.pumps && p.y > -(PIT.deep + 0.1) && p.x > PIT.minX - 0.08 && p.x < PIT.maxX + 0.08 && p.z > PIT.minZ - 0.1 && p.z < PIT.maxZ + 0.1;
      if (!finite(p)) fail(`item ${item.mesh.name}`, "position isn't a number");
      // Through the floor, or lost under the house.
      else if (!item.held && p.y < -0.3 && !inPool && !inPit) fail(`item ${item.mesh.name}`, `fell through the floor to ${at(p)}`);
    }
    for (const door of world.doors) if (!Number.isFinite(door.angle)) fail("door angle", "isn't a number");
    // Carried into hiding or to a peephole, it hung in the middle of the view there (2026-12-11).
    const { player } = world;
    if (player.holding && (player.hiding || player.peeping)) fail("held while hidden", `${player.holding.mesh.name} in hand ${player.hiding ? "in hiding" : "at a peephole"}`);
    if (!Number.isFinite(world.hold.level)) fail("hold", "level isn't a number");
    if (!Number.isFinite(world.heart.intensity)) fail("heart", "intensity isn't a number");
    if (solids && !world.player.hiding && finite(cam)) {
      // Standing inside something solid: the middle of their body in a box that reaches from their knees to their chest.
      for (const m of world.house.solids) {
        if (!m.isEnabled() || !m.checkCollisions) continue;
        const { minimumWorld: lo, maximumWorld: hi } = m.getBoundingInfo().boundingBox;
        const inset = 0.12;
        if (cam.x > lo.x + inset && cam.x < hi.x - inset && cam.z > lo.z + inset && cam.z < hi.z - inset && lo.y < cam.y - 0.9 && hi.y > cam.y - 0.6) {
          fail(`inside ${m.name}`, `standing at ${at(cam)} in a box ${at(lo)} to ${at(hi)}`);
          break;
        }
      }
    }
  };

  // Simulated: every second of game time.
  let since = 0;
  const simulate = window.simulate;
  window.simulate = (dt) => {
    simulate(dt);
    if ((since += dt) >= 1) {
      since = 0;
      check();
    }
  };
  // Drawn: every second of frames.
  let last = 0;
  scene.onAfterRenderObservable.add(() => {
    const now = performance.now();
    if (now - last < 1000) return;
    last = now;
    check();
  });
}
