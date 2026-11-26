---
name: verify
description: Check a change in the running game. Use after changing anything that shows, sounds or behaves differently in play.
---

Check only what the change could affect, and report what you ran and saw. Skip it for notes, config and tooling.

1. Run `npx tsc --noEmit`.
2. `preview_start` with `ghost`, then open `/?nolock` on the port it reports.
3. Drive the game from `javascript_tool`. `world`, `ghost`, `scene`, `audio`, `walkie`, `figure` and `simulate` are globals.
4. Take screenshots if it shows, and check the console for errors. The log keeps errors from earlier page loads, so compare times.
5. Stop the server you started.

Driving it:

- `simulate(dt)` advances the game without playing. Call it with 0.05 to 0.15, for at most about two simulated minutes per call, because long calls time out or crash the pane.
- After moving the camera, call `scene.render()` before anything that depends on the view, such as `canSee`. Moving it in the same call leaves old matrices.
- Walking, collisions and being pushed only happen on rendered frames. `simulate` alone doesn't move the player.
- Sounds play in real time, so fast simulation piles them up.
- The ghost is random. Call the code you changed directly, then let it run for several minutes to see that it gets chosen.
- For a map change: no gaps in the walls, every room reachable, no door swinging into furniture.

The pane can't capture the mouse or hold a key, and frame rates there mean nothing while it's hidden. Say so for anything that depends on those.

## Playwright

Only while `CLAUDE.md` doesn't say it's off. Use the installed Chrome (`channel: "chrome"`).

- Try visible Chrome first. It's untested, but may capture the mouse for real.
- Hidden (headless) Chrome works at full speed, with real held keys and mouse movement. It refuses mouse capture, so fake `requestPointerLock`, `exitPointerLock` and `pointerLockElement` before the page loads, and fire `pointerlockchange`. Bugs in capture itself won't show.
- The game ignores the first mouse move after capture, on purpose.
- Connect an analyser to `audio.output` to measure how loud something is.
