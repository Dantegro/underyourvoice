# Ghost

A first-person horror game in the browser, made with TypeScript, Babylon.js and Vite. The player is a police officer looking around a haunted house with a flashlight and a walkie-talkie. The ghost is simulated: it always has a real position, a temperament and a mood, and picks what to do from the situation.

It's a prototype built by one person. So far there are no asset files: geometry, textures and sounds are made in code, as stand-ins for real art. That's how it started, not a rule: bringing in models and textures is planned (`notes/README.md`, Realism).

## Design rules

- Activity must emerge at runtime: no story, no fixed scare sequences. New ghost behaviour is an entry in `ACTIONS`.
- Design decisions and planned work are in `notes/` (start at `notes/README.md`, one file per topic). Read the relevant one before changing how the game plays, and keep it current when a decision changes.

## Checking work

- `npm run check -- --changed` after a change, `npm run check -- full --changed` before a commit (`release` before a release; `notes/dev.md`). `--changed` runs only the steps whose files changed since each last passed, so after a fix only what failed and what the fix touched runs again. Type-check with `npx tsc --noEmit`. While fixing one thing, run only its script (`smoke`, `rounds --only use`, `endings rest`, `together -- --failed`, `pacing -- --bots camper --seeds 1`), then `check --changed` once at the end.
- `npm run smoke`: four visits covering every weather, haunting and number of rooms, failing on console errors, a lit room that shows black or burnt out, and the checks in `checks()`. When a fixed bug is worth guarding, add a check there, or to `scripts/invariants.mjs` if it should never be true in any run (every script on `drive.mjs` checks those each second).
- Play is seeded (`?play=`): pacing gives the same runs for the same command until the game changes (radio talk late in a run can drift, timed by the sound), and holds them to the kind kept in `out/pacing/`; a WARN that was there before isn't the change's. Every failure prints its case and play seed. When a change is meant to shift pacing or speed, keep the new runs with `--baseline` (pacing, perf).
- To play it rather than load it, script it with `scripts/drive.mjs`: a visible Chromium on the real graphics card, real keys and mouse (`hold`, `turn`), exact paths (`glide`), and `sample`, which reads back how bright the frame on screen was, with the exposure, room and place. Use it to check anything that changes as the player moves, looks or uses things, and judge from the numbers and the frames rather than one screenshot. `npm run walk` is one such check: every lit-to-dark doorway walked through and back, failing on a jump in brightness or exposure that the walking doesn't explain.
- Use the `verify` skill for changes that show, sound or behave differently in the game.
- For how the ghost looks and how well it can be seen, `npm run sightings` (dev server running): any sighting put on by name and recorded as a contact sheet with a close-up and a visibility number, in `out/sightings/`. Testing scripts are kept in `scripts/` and listed in `notes/dev.md`: reuse or extend them instead of writing throwaway ones.
- It ships as a desktop app (Electron, `desktop/`) and as a web demo, from the same code (`notes/desktop.md`). `smoke` and `perf` take `--desktop` to run in the app; after `npm run build:desktop`, `npm run packaged` checks the packaged one.
- For speed, start with `npm run perf` (dev server running, about a minute): per-room cpu, gpu and draw calls, and what each part of the picture costs. To try a variant, switch it live with `perf` in the dev console (`perf.corners = false`, `perf.hold(1)`) rather than reloading. `Pace` lowers the sharpness by itself when frames are slow, so hold it (`perf.hold()`) or numbers won't compare. The user's laptop has an RTX 4060 and Radeon 780M integrated graphics. Playwright's Chromium gets the integrated one unless launched with `--force_high_performance_gpu`, which `perf` does (`--igpu` for the other).
- Git hooks in `.githooks` type-check what's being committed or pushed, not the working folder. `npm install` turns them on. Fix what they report instead of skipping them.
- Test in Playwright's Chromium with a visible window (`headless: false`) first. Mouse capture, held keys and the graphics card are all real there.
- Claude's preview pane is the fallback. It refuses mouse lock and can't hold a key, so use `localhost:5173/?nolock` there, and never make normal play depend on it.
- 5173 is the main folder's server and may be in use. Run worktrees on another port.
- Judge whether something is scary, feels right or sounds good yourself, from the code, a live run and reasoning, and decide. Never hand it back as "needs playing" or "for testers to say", in replies or in `notes/`.

## Gotchas

- Lamps shine through walls: their shadows (`shadows.ts`) are only of what's in the room. `includedOnlyMeshes` decides what each one lights, and an empty list lights everything. Split walls at room borders, and use `lightIn` for anything that moves.
- A lamp's light round its room (`lampBounce.ts`) is worked out at load from the room's solids, the lamp's place and what it lights. Anything that changes those afterwards isn't in it. Bake after the house and items are in place and before `Rehearsal`. Where each room's points are rides in the lamp's own light block (`lightFields.ts`), since there's no block to spare.
- Each room has two more lights, lamps next door through the doorways or light going on from the room beyond (`spill.ts`), sharing its lamp's `includedOnlyMeshes`. So a material may get nine lights (two rooms' lamps and two spills each, flashlight, moon, ambient), and `allowEveryLight` raises every material to that, those made in play too. Below it Babylon silently drops one. Above it there's no room: each light is a uniform block, a door with another officer's flashlight already uses all 12, and one more fails to link. Light that has to reach everything goes in an existing light's block, as the flashlight's bounce does (`bounce.ts`).
- Surfaces are lit physically (`surface.ts`), in Babylon's own light functions: a material's `specularColor` is what it sends back straight on (0.04 unless it's metal) and `specularPower` its roughness (`sharpness(rough)`). Old-style values, a shine of 0.3 at power 60, glare.
- A spot light's projection is only worked out again when `position`, `direction` or `angle` is set through its setter: changing the vector in place leaves it aimed where it was.
- `World.roomAt` falls back to the hallway. Points in an outside wall count as hallway, so place sounds and things to notice just inside the room.
- Rooms are single-storey rectangles. The ghost walks straight lines inside them, so an L-shaped space is two rooms.
- Shapes drawn with `Kit` are only for show, and end up as one mesh per room and finish. What's in the way is `house.solids`: invisible boxes added by `solid` or `block`. Keep the two matching, or the ghost is seen through things.
- `checkCollisions` also decides what blocks sight (except meshes named "barrier", which only stop the player climbing low furniture), and acoustics only treats meshes named "wall" as walls.
- Everything in `house.meshes` casts moon shadows. Adding things far from the house makes all of them coarser.
- Walls and furniture must stay axis-aligned: item physics uses their bounding boxes. Havok (`physics.ts`) is given the house's solids once, as it loads: a solid added or moved later isn't in it. A door, drawer or sash goes in `physicsOf` (`props.ts`) as a box the game moves.
- Havok runs only in `simulate`, stepped by `stepPhysics`. Move a loose thing by setting its mesh's position, or its `velocity` and `spin`: both are given to Havok at the next step. It loads as the page does, and loading isn't done until it has.
- In the desktop app (Direct3D 11 on 12) a shader's `sin` is only accurate near zero. The usual `fract(sin(dot(...)) * 43758.5)` hash goes flat along straight lines once its argument is in the hundreds, as the sky's did: hash without `sin` there. Chromium on the same card doesn't show it.
- Shaders of our own write linear colour, because the lens pipeline turns it into what's shown. Anything that stores it on the way needs half floats, or the dark bands.
- The ambient occlusion (`corners` in `main.ts`) has to be attached before the lens pipeline, and the bent lens last.
- What's held in front of the camera (`handset.ts`, `grip.ts`) has its own light, strong enough to burn out anything pale. Give `lightToo` its meshes, and colours darker than they should look.
- `ViewMotion` moves the camera only while a frame is drawn. Nothing may keep a camera position or rotation read during rendering.
- What's aimed at in furniture has to reach out past its invisible solid, or the solid is hit first.
- `easeOff` in `lens.ts` rewrites a line of Babylon's standard shader. If an update changes that line, it warns in the console.
- `sight.ts` draws a mesh only when a room whose lamp lights it can be seen, so what's lit by a room has to be in it. What's lit by none is always drawn, unless it's in the yard's list. Call `lightIn` for anything that changes rooms.
- `?weather=clear|fog|rain|storm` picks the weather in dev, `?rooms=9|10|11|12` how many rooms, and `?haunting=grieving|unaware|unfinished|spiteful` why it's still here. The four back rooms may not exist: `rooms["spare room"]` can be undefined.
- After the reading the ghost is far off and at rest (`ghost.isAtRest`), and only its own actions are stopped by that. Anything else that does its work, such as the seep, has to ask `reading.isDone`.
- `?case=12345` makes the same house, ghost and past again. What's random while the visit is built comes from it, so nothing there may depend on timing. `?dev` shows the testing settings in a build.
- Keys are only known to `controls.ts`. Use `controls.onPress` and `controls.label`, never a key's code or its letter in a prompt.
- Static meshes have frozen world matrices. Anything built by a room's kit that should move has to be built on its own.
- Big textures are painted in workers: `textures.ts`, `wallpaper.ts`, `rugs.ts` and `paintings.ts` may not import Babylon, and what's drawn there is asked for by name (`recipes.ts`). Their canvases aren't kept, so they can't be drawn on again: use `drawTexture` with `isKept`.
- `drawTexture`/`paintTexture` with `alpha` clamp at the edges. One meant to repeat (`uScale` > 1) needs `wrapU` set back to wrap, or all but one repeat is its edge smeared out.
- A texture that isn't ready changes which shader Babylon asks for. Anything that does adds to loading (`drawn.ts`).
- Import Babylon through `src/babylon.ts`, never `@babylonjs/core`, which takes in all of it. Features that need a module loaded do nothing without it there.
- What's made in play needs its shader worked out while loading, or it holds the game up just as the ghost acts. `rehearsal.ts` does that for every `Kit` finish and whatever's hidden. A new material or kind of mesh made in play has to be added. Its stand-ins stay, since a shader goes with the last mesh it's for.
- Sounds and speech are made in a worker: `sounds.ts`, `samples.ts`, `speech.ts` and `lexicon.ts` may not import Babylon.
- Rays at walls and furniture go through `met` in `acoustics.ts`, with `world.solid`. Babylon's picking looks at every mesh. The one exception is `landingOn` (`bounce.ts`), for the colour of what the beam is on, which the solids don't have: it looks only near where `met` already found something.
- Setting a mesh's position, rotation or scaling counts as moving it even when the value is the same, and gets the shadows it's in redrawn. Set them only when they change.
- `audio.ts` lets every sound that's at a place be taped (`TAPED`) and played again through `speaker`, so it has to connect to what `at` gives it and take its place first. What's always there goes by way of `bed`, around the limiter.
- How often the ghost does anything is in `rhythm.ts`. A new action is put with what's found later (`UNSEEN`) or what's always allowed (`ANY_TIME`) if it's either.
- Delays run on `world.clock`, never `setTimeout`, so that pausing and fast simulation work. The exception is the network (`together.ts`: timeouts, redialling), which runs on wall time because the game may be paused or frozen while it waits.
- Only `window.desktop` (`src/desktop.ts`) tells the game it's in the app. Nothing in `src/` may import Electron, and the web build must work without it.
- In the app, the page refusing to close during a visit (`beforeunload`) would keep the window from closing at all: `desktop/main.mjs` asks the player instead. Anything else that holds on to the page has to go through there too.
- `devTools.ts` (goofy ghost, always-seen figure, no attacks, no jump scare sound) exists only on the dev server: main.ts makes it under `import.meta.env.DEV`, so a build leaves the module out, settings and all. Don't import it anywhere else, and keep what it needs from the game to small hooks.
- The player only bumps into what `bumps.ts` lists: whatever had `checkCollisions` when a mesh was last added or removed. Something made solid later in play has to go in `bumps.toggling` (doors and openables' barriers are), or it's walked through.
- Playing together (`notes/multiplayer.md`), a guest's game runs `simulateGuest`, not `simulate`, and is sent the rest by `mirror.ts`, which knows things by their place in lists made at load. Something new that updates each frame goes in one or both; something made in play is sent only if a `Kit` builds it or it's writing on a wall (`made.ts`): anything else new needs its own way there. Its look is copied only through the figure's calls listed in `mirror.ts`, and sounds only if they're in `SHARED` (`audio.ts`), which a guest's own game never makes.
- Numbers sent are rounded: compare what comes back with a tolerance, and snap to exact rest values (a shut door's angle) or they read as moved.
- Together, while the ghost is after a guest, `world.player` and `world.heart` are that guest's stand-in for the length of `ghost.update` (`pursuit.ts`). Ghost code must read them from `world` when it needs them, not keep one from before: kept, it's the wrong officer.
