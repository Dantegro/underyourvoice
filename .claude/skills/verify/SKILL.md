---
name: verify
description: Check a change in the running game. Use after changing anything that shows, sounds or behaves differently in play.
---

Check only what the change could affect, and report what you ran and saw. Skip it for notes, config and tooling.

1. Run `npm run check -- --changed`: it runs only the steps whose files changed since each last passed (types, smoke, walking by real keys, endings, quick pacing). If the change fixed a bug worth guarding, add a check to `checks()` in `scripts/smoke.mjs`, or to `scripts/invariants.mjs` if it must never be true in any run. After fixing a failure, rerun that one script, not the lot, then `check --changed` once.
2. Make sure the dev server is running (`preview_start` with `ghost` if not), then open it in visible Chromium (see Playwright). Use the preview pane only if that fails.
3. Drive the game with real input, and with `page.evaluate` for the rest. `world`, `ghost`, `scene`, `audio`, `walkie`, `figure` and `simulate` are globals.
4. Take screenshots if it shows, and check the console for errors. The log keeps errors from earlier page loads, so compare times.
5. Close the browser and stop the server, if you started them.

Driving it:

- For anything that depends on moving through the game (light, sound, what's seen, frame time while walking), write a short script on `scripts/drive.mjs` instead of poking at the page: `open`, `place`, `hold("w", ms)`, `turn(radians)`, `glide` for exact paths, `sample`/`record` for numbers over time (brightness on screen, exposure, fps), `jumps` to flag sudden changes. `scripts/walk.mjs` is the example. Keep the script in `scripts/` if the check is worth running again, as an npm script; otherwise in the scratchpad.
- For how the ghost looks or how well it can be seen, use the sighting stage, `npm run sightings` (`scripts/sightings.mjs`), before writing anything: it puts on any sighting by name (`peek`, `dash`, `guise:gown`, `lintel:side`, the list is `SIGHTINGS` in it), in the real game, finds somewhere it can be seen from, turns to look as a player would, and writes a contact sheet per sighting to `out/sightings/` with a close-up of the figure (as it is, and three times as bright) and how much it changes the picture (`seen`). `--lit`, `--dark`, `--stage n`, `--look at|none|after`, `--repeat n`, `--video` (a .webm for a person). Read the sheets with the Read tool. Add a recipe to `ways` in it for a new sighting.
- Don't edit `src/` while a script is driving the dev server: Vite reloads the page and the run breaks.
- Moving the camera in `onBeforeRenderObservable` is undone by `ViewMotion` after the frame, so the game never sees it: set it between frames or in `onBeforeAnimationsObservable`, as `drive.mjs` does.

- `simulate(dt)` advances the game without playing. Call it with 0.05 to 0.15, for at most about two simulated minutes per call, because long calls time out or crash the pane.
- After moving the camera, call `scene.render()` before anything that depends on the view, such as `canSee`. Moving it in the same call leaves old matrices.
- Walking, collisions and being pushed only happen on rendered frames. `simulate` alone doesn't move the player.
- Sounds play in real time, so fast simulation piles them up.
- The ghost is random. Call the code you changed directly, then let it run for several minutes to see that it gets chosen.
- For a map change: no gaps in the walls, every room reachable, no door swinging into furniture.

## Playwright

Launch Playwright's own Chromium with `headless: false`, without `?nolock`. It isn't a dependency of the project: use a copy whose browser is already in `ms-playwright`.

Always launch it with `args: ["--mute-audio"]`. The user plays the game while sessions test it, and other instances' sound over theirs is annoying. Muted, the game's audio still runs and can be measured, it just isn't heard.

- Click once for "Press anything", then "Go in". That captures the mouse for real, and mouse movement and held keys then work as in play.
- If no window can be opened, hidden (headless) Chrome works at full speed too, with real held keys and mouse movement. It refuses mouse capture, so fake `requestPointerLock`, `exitPointerLock` and `pointerLockElement` before the page loads, and fire `pointerlockchange`. Bugs in capture itself won't show.
- The game ignores the first mouse move after capture, on purpose.
- Connect an analyser to `audio.output` to measure how loud something is.

## Preview pane

The fallback: open `/?nolock` on the server's port and drive it from `javascript_tool`. The pane can't capture the mouse or hold a key, and frame rates there mean nothing while it's hidden. Say so for anything that depends on those.
