// How a search goes for four kinds of player: lit and walking about, dark and still in the open, hidden in the wardrobe, and
// (`beam`, when asked for) still in a dark room with the flashlight on.
// Brings one on (stage 1, the ghost two rooms or more away, `demandSearch`), so the silence, its signs and the search are the
// game's own. "No attacks" is on, so it's never finished: being found shows as how sure it got (0.99 is found).
//
//   node scripts/search.mjs [lit|dark|hidden|beam ...]   (dev server running; SENSE=light|sound|heart for what it goes by)
//
// Prints the silence, its signs, how far the house's own sounds and the flashlight sank in it, then a line a second: where it
// is, how sure, whether it's walking the room. Last, when it breathed, in seconds from the start of each stop.
import { open } from "./drive.mjs";

const modes = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["lit", "dark", "hidden"];
const LONGEST = 100;

for (const [i, mode] of modes.entries()) {
  const game = await open({ caseNumber: 4100 + i, lights: "keep" });
  const { page } = game;
  await page.evaluate(([mode, sense]) => {
    const { world, ghost } = window;
    if (sense) ghost.sense = sense;
    const r = ghost.rhythm;
    const bedroom = world.rooms.find((x) => x.name === "bedroom");
    const cx = (bedroom.minX + bedroom.maxX) / 2;
    const cz = (bedroom.minZ + bedroom.maxZ) / 2;
    // In the open, as far from the wardrobe and the bed as the room allows.
    const cam = world.player.camera;
    const hides = world.hides.filter((s) => s.room === bedroom);
    const clear = (p) => Math.min(...hides.map((s) => Math.hypot(s.eye.x - p.x, s.eye.z - p.z)));
    const spots = Array.from({ length: 40 }, () => bedroom.randomPoint());
    const open = spots.sort((a, b) => clear(b) - clear(a))[0];
    cam.position.set(open.x, cam.position.y, open.z);
    world.hold.stage = 1;
    r.stage = 1;
    r.openingEnds = 0;
    r.until = 1e9;
    ghost.agitation = 0.5;
    const far = [...world.rooms].sort((a, b) => Math.hypot(b.light.position.x - cx, b.light.position.z - cz) - Math.hypot(a.light.position.x - cx, a.light.position.z - cz))[0];
    ghost.position.set(far.light.position.x, 0, far.light.position.z);
    ghost.halt();
    const log = (window.searchLog = { signs: [], far: far.name, breaths: [], bed: 1, beam: 1 });
    const breath = world.audio.breath.bind(world.audio);
    world.audio.breath = (at, inward) => {
      if (ghost.search) log.breaths.push(world.clock.time);
      breath(at, inward);
    };
    const stop = ghost.halt.bind(ghost);
    ghost.halt = () => {
      if (ghost.search) log.breaths.push("|", world.clock.time);
      stop();
    };
    const show = r.omen.show.bind(r.omen);
    r.omen.show = (sign, s, plain) => {
      log.signs.push(`${sign} ${plain.toFixed(2)}`);
      show(sign, s, plain);
    };
    bedroom.setLit(mode === "lit");
    world.player.flashlightOn = mode === "lit" || mode === "beam";
    world.player.applyFlashlight();
    if (mode === "hidden") world.hides.find((s) => s.kind === "wardrobe").interact();
    if (mode === "lit") {
      // Back and forth across the room, at walking pace.
      let t = 0;
      window.scene.onBeforeAnimationsObservable.add(() => {
        t += window.scene.getEngine().getDeltaTime() / 1000;
        const f = (Math.sin(t * 0.45) + 1) / 2;
        cam.position.x = bedroom.minX + 0.7 + f * (bedroom.maxX - bedroom.minX - 1.4);
      });
    }
    r.demandSearch();
  }, [mode, process.env.SENSE]);

  const start = Date.now();
  let hushAt = null;
  let searchAt = null;
  let suspectAt = null;
  let foundAt = null;
  let peak = 0;
  let last = -1;
  console.log(`\n== ${mode} ==`);
  while ((Date.now() - start) / 1000 < LONGEST + 40) {
    const s = await page.evaluate(() => {
      const { ghost, world } = window;
      const search = ghost.search;
      return {
        hushed: ghost.rhythm.isHushed,
        low: ghost.rhythm.isHushed && ((window.searchLog.bed = Math.min(window.searchLog.bed, world.audio.bed.gain.value)), (window.searchLog.beam = Math.min(window.searchLog.beam, world.player.flicker.level))),
        searching: Boolean(search),
        notice: search?.notice ?? 0,
        sweeping: Boolean(search?.sweeping),
        room: ghost.room.name,
        distance: ghost.playerDistance,
        hidden: Boolean(world.player.hiding?.isIn),
        // What it could be going by.
        why: `${ghost.sense}: beam ${world.player.flashlight.intensity.toFixed(2)} lamp ${world.player.room.shining.toFixed(2)} heart ${world.heart.intensity.toFixed(2)}${world.heart.isStill ? " still" : ""}${world.player.hiding ? ` breath ${world.player.hiding.breath.toFixed(2)}` : ""} ${world.player.hasLineOfSight(ghost.head) ? "in sight" : ghost.playerDistance < 3 ? `behind ${world.player.blockerTo(ghost.head)?.mesh.name}` : ""}`,
      };
    });
    const t = (Date.now() - start) / 1000;
    if (s.hushed && hushAt === null) hushAt = t;
    if (s.searching && searchAt === null) {
      searchAt = t;
      const { signs, far, bed, beam } = await page.evaluate(() => window.searchLog);
      console.log(`silence ${hushAt === null ? "?" : (t - hushAt).toFixed(1)} s, signs: ${signs.join(", ") || "none"}, house sounds down to ${bed.toFixed(2)}, flashlight to ${beam.toFixed(2)}, it started in the ${far}`);
    }
    if (searchAt !== null) {
      peak = Math.max(peak, s.notice);
      if (s.notice > 0.45 && suspectAt === null) suspectAt = t;
      if (s.notice >= 0.99 && foundAt === null) foundAt = t;
      if (Math.floor(t) !== last) {
        last = Math.floor(t);
        console.log(`${(t - searchAt).toFixed(0).padStart(3)} s  ${s.room.padEnd(12)} ${s.distance.toFixed(1).padStart(5)} m  sure ${s.notice.toFixed(2)}${s.sweeping ? "  walking the room" : ""}${s.hidden ? "" : mode === "hidden" ? "  (out)" : ""}  [${s.why}]`);
      }
      if (foundAt !== null || !s.searching || t - searchAt > LONGEST) break;
    }
    await page.waitForTimeout(200);
  }
  const at = (x) => (x === null ? "never" : `${(x - searchAt).toFixed(1)} s in`);
  console.log(`${mode}: suspected ${at(suspectAt)}, found ${at(foundAt)}${foundAt && suspectAt ? ` (${(foundAt - suspectAt).toFixed(1)} s after)` : ""}, surest ${peak.toFixed(2)}`);
  const breaths = await page.evaluate(() => window.searchLog.breaths);
  let from = 0;
  console.log(`breaths by stop: ${breaths.map((b, i) => (b === "|" ? ((from = breaths[i + 1]), "|") : breaths[i - 1] === "|" ? "" : (b - from).toFixed(1))).filter(Boolean).join(" ")}`);
  if (game.errors.length > 0) console.log("errors:", game.errors.slice(0, 5));
  await game.close();
}
