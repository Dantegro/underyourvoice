# Dev workflow

## Dev workflow

### Phase

A setting for testing, changed at any time: keeps the hold at one of its stages, as if just reached. It can go back, which it can't in play. The last still waits for its chance to take hold, indoors. "As it goes" carries on from where it is. The ghost's haunting, past and mood are left alone, where the aggressive ghost this replaced set them all.

Ghost sightings go to 600%, a setting for testing. Players always have them at 100%. Above 100% the sightings' cooldowns shorten too, since by then the chance alone is mostly used up. The lulls still limit it.

### For testing only

The phase, ghost sightings and the overlays (G for the ghost's state, H for everything the case was made of, with the ghost's marker always on) only show in dev, or with `?dev`. What gave the visit away in the menu went, since the overlay says it.

### Case numbers

What's in the browser, or how a browser draws, may not decide how many rolls something takes without starting a part of its own after it (`rollFromCase`). Never shuffle with `sort`, which each browser does its own way: `shuffled`.

Everything made up for a visit (house, ghost, past, papers, weather) comes from its case number, which is on the report (`caseNumber.ts`). `?case=` asks for one, and the record links to them. Play itself is all chance.

### Loading

About half of it is the graphics card's driver working out shaders, which it does on threads of its own. So they're asked for as soon as the house is built, and the big textures are painted by workers meanwhile (`drawn.ts`, `recipes.ts`, `painter.ts`). Asked after while they're being worked out, each is waited for in turn. So is one whose textures weren't ready: it's worked out again. Nothing is kept of a painted texture outside the graphics card, and it's painted again if that loses it. Without workers it's all done on the one thread. The pictures on the walls are six parts of one big sheet: each part draws its cells one at a time on a canvas a cell's size, and sends back those and where each goes, to be put in place a row at a time as they come. A whole sheet for each part was 38 MB, six at once. In everyday Chrome (never in Playwright's), pictures, papers and mirrors came out black in every house, most likely whole parts coming back blank for want of memory, and guessing which cells a part drew from what wasn't blank hid it. A cell that still comes back blank says so in the console. The painters keep a 512 pixel copy of the rest, which is as big as a relief is made.

### Left out

It's for a PC with a mouse and keyboard. Controllers, inverted looking, sound captions, plain text for the papers and a toggle for running were tried or thought of, and left out to keep it light.

### Toward multiplayer

Nothing is networked. What's there for it: two machines given a case number make the same house, and nothing but `controls.ts` knows about keys, so a player can be driven from elsewhere. Still one player by design: `world.player`, the heart, the hold and the log. The natural second player is dispatch, who has the file, the log and the tape and can't see the house.

### Measuring speed

`npm run perf` (`scripts/perf.mjs`) stands in each room and then switches off each costly part of the picture in turn, and prints what a frame costs. `--profile` adds where the processor's time goes while walking. It fakes mouse capture, so it runs in a window that isn't in front (2026-11-26). After switching a part it waits for the frames to settle: the corners take the pre-pass with them, so every shader is worked out again, never having been while loading, and meanwhile shadows are drawn frame after frame. That was the "no corners" row once reading 772 draws. It can't happen in play, where the corners only change from the next visit.

The moon's shadows leave out what's in rooms it can't get into, those without windows (the hallway counts, for the front door), except walls and ceilings, so it can't get anywhere it couldn't. Something moving in there no longer has the whole house drawn again.

`npm run smoke` (`scripts/smoke.mjs`) goes into four houses, one for each haunting, weather and number of rooms, stands in every room, runs a few simulated minutes and fails on console errors or its checks. Kept small on purpose: the ghost is random and the design moves, so it checks that things run and that fixed bugs stay fixed, not how play goes (2026-11-27).

### To do: play script

A short route played with real input, with screenshots, frame rate and sound levels. `smoke` covers errors and regressions without it.
