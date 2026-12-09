// Drives the running game in a real, visible Chromium, as a player would: real keys, real mouse movement, the real graphics
// card. For checks that need the game played rather than just loaded: how something looks or changes as they walk, turn,
// switch things, or what a frame costs while doing it. `smoke.mjs` is the quick does-it-run check; this is for the rest.
// See scripts/walk.mjs for an example, and the "Driving the game" part of the verify skill.
//
//   import { open } from "./drive.mjs";
//   const game = await open({ query: "rooms=12&weather=fog" });
//   await game.place({ room: "hallway", at: [0.5, 0.5], face: [0.5, 1] });
//   await game.hold("w", 1500);               // walks, with collisions, steps and footsteps
//   await game.turn(Math.PI);                 // turns with the mouse (its events)
//   const s = await game.sample();            // { room, x, z, yaw, exposure, brightness, ... }
//   await game.shot("somewhere.jpg");
//   await game.close();
//
// Things that cost a session time to find out:
// - Mouse capture is faked (a window that isn't in front is refused it). Keys and mouse movement then work as in play. Bugs in
//   capture itself won't show.
// - Moving the camera in `onBeforeRenderObservable` is undone after the frame by `ViewMotion`, so the game never sees it
//   move. Set it between frames (`place`) or in `onBeforeAnimationsObservable` (`glide`).
// - `brightness` is read back from what's actually on screen, after the lens, the curve and the grain: 0..1, the average of
//   what's shown. Compare it between samples, not with a number from memory.
// - Its sound is muted (the user may be playing at the same time), but still runs.
import { browse } from "./launch.mjs";
import { broken, guard } from "./invariants.mjs";

/**
 * Opens the game, goes in, and skips dispatch's opening words. `query` is added to the address, as in smoke.mjs.
 * `lights` "keep" leaves the lamps as the visit has them; otherwise all are put out, so a check starts from the dark.
 * `calm` (the default) turns on the dev server's "No attacks", so the ghost doesn't take them in the middle of a check. It
 * still acts otherwise: doors, lamps, sounds. A check of how something looks may catch it.
 */
export async function open({ port = 5173, query = "", caseNumber = 12345, play = null, frozen = false, width = 1280, height = 720, headless = false, gpu = "high", lights = "off", calm = true, solids = false, video = null, kept = null, intro = false } = {}) {
  // `frozen`: nothing drawn from before going in, and play only goes on by `simulate`. With `play`, the same run each time.
  // `play`: the seed for play's chance (`?play=`), so a run can be had again. Print it with anything that fails.
  if (play !== null) query = `${query ? `${query}&` : ""}play=${play}`;
  // The case number picks the place (`site.ts`): scripts are about the house unless they ask for the motel.
  if (!/(^|&)site=/.test(query)) query = `${query ? `${query}&` : ""}site=house`;
  const args = ["--mute-audio"];
  if (gpu === "high") args.push("--force_high_performance_gpu");
  // `video`: a folder to record the whole run into, as .webm, for a person to watch.
  const browser = await browse({ headless, args, viewport: { width, height }, ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}) });
  const { page } = browser;
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => {
    let locked = null;
    const changed = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
    Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () {
      locked = this;
      changed();
      return Promise.resolve();
    };
    Document.prototype.exitPointerLock = () => {
      locked = null;
      changed();
    };
  });
  // `kept`: what the browser has kept from earlier visits (storage.ts), by key, put there before the game reads it: a visit
  // that isn't the first (`cases`) is another game, with somebody alive in the house and the ghost able to leave as them.
  // Only on the first load: the game going again by itself (another call, leaving) would otherwise find it all put back.
  if (kept)
    await page.addInitScript((kept) => {
      if (sessionStorage.getItem("drive.kept")) return;
      sessionStorage.setItem("drive.kept", "1");
      Object.entries(kept).forEach(([key, value]) => window.localStorage.setItem(`under-your-voice.${key}`, JSON.stringify(value)));
    }, kept);
  // Only to the first byte: the page's load event waits on every module the dev server sends, and with several windows loading
  // at once that went past goto's 30 s by itself (2026-12-08). Whether it loaded at all is the menu's to say, below.
  await page.goto(`http://localhost:${port}/?case=${caseNumber}${query ? `&${query}` : ""}`, { waitUntil: "commit" });
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
  await page.mouse.click(width / 2, height / 2);
  await page.waitForTimeout(2500);
  if (frozen) await page.evaluate(() => (window.scene.getEngine().stopRenderLoop(), (window.world.isUndrawn = true)));
  await page.click("#go");
  await page.waitForFunction(() => document.getElementById("menu").hidden);
  await page.evaluate(({ lights, calm, intro }) => {
    // `intro`: dispatch's opening is left to be said, and with `drive` in the query, they're driven there through it (ride.mjs).
    if (!intro) window.walkie.skipIntro?.();
    if (lights !== "keep") for (const room of window.world.rooms) room.setLit(false);
    if (calm) window.world.noAttacks = true;
  }, { lights, calm, intro });
  // What must never happen (invariants.mjs), checked as it runs and gathered into `errors`, so every script fails on it.
  // `solids` for runs where the player walks by real keys, and can't be inside furniture.
  await guard(page, { solids });
  const gather = async () => {
    for (const b of await broken(page).catch(() => [])) errors.push(`invariant: ${b}`);
  };
  const gathering = setInterval(gather, 3000);
  if (!frozen) await page.waitForTimeout(500);

  const game = {
    page,
    errors,
    /** The room by name, as the game has it, for working out places. */
    room: (name) => page.evaluate((name) => {
      const r = window.world.rooms.find((r) => r.name === name);
      return r && { name: r.name, minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, lamp: [r.light.position.x, r.light.position.z] };
    }, name),
    /**
     * Puts them somewhere, between frames. `room` with `at` and `face` as shares of its width and depth (0..1), or `x`/`z` and
     * `yaw` in metres and radians.
     */
    place: async ({ room, at, face, x, z, yaw, pitch = 0.05 }) => {
      await page.evaluate(({ room, at, face, x, z, yaw, pitch }) => {
        const cam = window.world.player.camera;
        if (room) {
          const r = window.world.rooms.find((r) => r.name === room);
          const X = (f) => r.minX + (r.maxX - r.minX) * f;
          const Z = (f) => r.minZ + (r.maxZ - r.minZ) * f;
          [x, z] = [X(at[0]), Z(at[1])];
          if (face) yaw = Math.atan2(X(face[0]) - x, Z(face[1]) - z);
        }
        cam.position.set(x, cam.position.y, z);
        cam.rotation.set(pitch, yaw ?? cam.rotation.y, 0);
        // Or what's left of the last mouse movement goes on turning it.
        cam.cameraRotation.set(0, 0);
        cam.cameraDirection.set(0, 0, 0);
      }, { room, at, face, x, z, yaw, pitch });
      await page.waitForTimeout(100);
    },
    /**
     * Moves the camera along legs at walking pace, frame by frame, without collisions: for a path that must be exact. Each leg
     * is { to: [x, z], yaw?, secs }. Resolves when it's done; sample while it runs with `record`.
     */
    glide: (legs) => page.evaluate((legs) => new Promise((done) => {
      const { scene } = window;
      const cam = window.world.player.camera;
      let i = 0, t = 0, from = null;
      const obs = scene.onBeforeAnimationsObservable.add(() => {
        const leg = legs[i];
        if (!leg) {
          scene.onBeforeAnimationsObservable.remove(obs);
          done();
          return;
        }
        from ??= { x: cam.position.x, z: cam.position.z, yaw: cam.rotation.y };
        t += scene.getEngine().getDeltaTime() / 1000;
        const k = Math.min(1, t / leg.secs);
        const e = k * k * (3 - 2 * k);
        const to = leg.to ?? [from.x, from.z];
        cam.position.x = from.x + (to[0] - from.x) * e;
        cam.position.z = from.z + (to[1] - from.z) * e;
        cam.rotation.y = from.yaw + ((leg.yaw ?? from.yaw) - from.yaw) * e;
        if (k >= 1) [i, t, from] = [i + 1, 0, null];
      });
    }), legs),
    /** Holds a key down, as a player would: "w", "Shift", ... Walking only happens on drawn frames, so this is real time. */
    hold: async (key, ms) => {
      await page.keyboard.down(key);
      await page.waitForTimeout(ms);
      await page.keyboard.up(key);
    },
    press: (key) => page.keyboard.press(key),
    /**
     * Turns by this many radians with the mouse, as a hand would, in small moves until it's there: how far a pixel turns
     * depends on the sensitivity setting. The moves are pointer events with `movementX`, sent to the canvas, so they go
     * through the game's own mouse handling (the first move after capture is ignored, as in play). Playwright's own mouse
     * stops at the window's edge, and with capture faked the movement is worked out from where the cursor is.
     */
    turn: async (radians, { up = 0 } = {}) => {
      const yaw = () => page.evaluate(() => window.world.player.camera.rotation.y);
      const move = (dx, dy) => page.evaluate(([dx, dy]) => {
        const canvas = document.getElementById("game");
        for (const type of ["pointermove", "mousemove"])
          canvas.dispatchEvent(new PointerEvent(type, { movementX: dx, movementY: dy, bubbles: true, pointerType: "mouse", pointerId: 1, isPrimary: true, button: -1 }));
      }, [dx, dy]);
      await move(1, 0);
      const target = (await yaw()) + radians;
      let perPixel = 0.003;
      for (let i = 0; i < 120; i++) {
        const now = await yaw();
        const left = target - now;
        if (Math.abs(left) < 0.02) break;
        const px = Math.max(-25, Math.min(25, left / perPixel));
        await move(px, i === 0 ? -up / perPixel : 0);
        await page.waitForTimeout(30);
        const moved = (await yaw()) - now;
        if (Math.abs(px) > 3 && Math.abs(moved) > 1e-4 && Math.sign(moved) === Math.sign(px)) perPixel = Math.max(perPixel * 0.5, Math.min(perPixel * 2, Math.abs(moved / px)));
      }
    },
    /** What's true now, and how bright the last frame on screen was. */
    sample: () => page.evaluate(() => new Promise((done) => {
      const { scene, world } = window;
      const engine = scene.getEngine();
      engine.onEndFrameObservable.addOnce(() => {
        const gl = engine._gl;
        const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0, middle = 0, n = 0, m = 0;
        for (let y = 0; y < h; y += 6)
          for (let x = 0; x < w; x += 6) {
            const i = (y * w + x) * 4;
            const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
            sum += l;
            n++;
            if (Math.abs(x / w - 0.5) < 0.17 && Math.abs(y / h - 0.5) < 0.2) [middle, m] = [middle + l, m + 1];
          }
        const { player } = world;
        const p = player.camera.position;
        done({
          time: +world.clock.time.toFixed(2),
          room: world.isIndoors(p) ? player.room.name : "outside",
          x: +p.x.toFixed(2),
          z: +p.z.toFixed(2),
          yaw: +player.camera.rotation.y.toFixed(2),
          pitch: +player.camera.rotation.x.toFixed(2),
          exposure: +scene.imageProcessingConfiguration.exposure.toFixed(3),
          brightness: +(sum / n).toFixed(4),
          middle: +(middle / m).toFixed(4),
          fps: Math.round(engine.getFps()),
        });
      });
    })),
    /** Samples about every `every` ms until `until` settles, with a screenshot each time if `shots` is a path prefix. */
    record: async (until, { every = 100, shots = null } = {}) => {
      let done = false;
      until.finally(() => (done = true)).catch(() => {});
      const rows = [];
      while (!done) {
        const row = await game.sample();
        if (shots) await page.screenshot({ path: (row.shot = `${shots}-${String(rows.length).padStart(4, "0")}.jpg`), type: "jpeg", quality: 70 });
        rows.push(row);
        await page.waitForTimeout(every);
      }
      return rows;
    },
    shot: (path) => page.screenshot({ path, type: path.endsWith(".png") ? "png" : "jpeg" }),
    /** Runs something in the page, with the game's globals (`world`, `scene`, `ghost`, ...). */
    run: (fn, arg) => page.evaluate(fn, arg),
    /** Console errors and broken invariants so far, gathered now. */
    problems: async () => (await gather(), errors),
    close: async () => {
      clearInterval(gathering);
      await browser.close();
    },
  };
  return game;
}

/**
 * Sudden changes that the movement doesn't account for, between neighbouring samples: what's on screen getting brighter or
 * darker by more than `ratio` while they all but stood still (less than `moved` metres, `turned` radians), or the exposure
 * (the eyes) changing by more than `exposure` at any time. Walking changes the view, so brightness alone can't be judged
 * then; a light that changes with where they are shows in the exposure, or once they stop.
 */
export function jumps(rows, { ratio = 1.35, moved = 0.04, turned = 0.04, exposure = 0.1 } = {}) {
  const found = [];
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    const change = (b.brightness + 0.01) / (a.brightness + 0.01);
    const still = Math.hypot(b.x - a.x, b.z - a.z) < moved && Math.abs(b.yaw - a.yaw) < turned && Math.abs(b.pitch - a.pitch) < turned;
    if ((still && (change > ratio || change < 1 / ratio)) || Math.abs(Math.log(b.exposure / a.exposure)) > exposure) found.push({ from: a, to: b, change: +change.toFixed(2) });
  }
  return found;
}
