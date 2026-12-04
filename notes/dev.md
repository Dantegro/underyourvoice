# Dev workflow

## Dev workflow

### Phase

A setting for testing, changed at any time: keeps the hold at one of its stages, as if just reached. It can go back, which it can't in play. The last still waits for its chance to take hold, indoors. "As it goes" carries on from where it is. The ghost's haunting, past and mood are left alone, where the aggressive ghost this replaced set them all.

Ghost sightings go to 1800%, a setting for testing. Players choose Default (100%) or High (200%) under The house (2026-12-01); choosing one sets the testing slider too. Above 100% the sightings' cooldowns shorten too, since by then the chance alone is mostly used up. The lulls still limit it.

### For testing only

The phase, ghost sightings and the overlays (G for the ghost's state, H for everything the case was made of, with the ghost's marker always on) only show in dev, or with `?dev`. What gave the visit away in the menu went, since the overlay says it.

### Case numbers

What's in the browser, or how a browser draws, may not decide how many rolls something takes without starting a part of its own after it (`rollFromCase`). Never shuffle with `sort`, which each browser does its own way: `shuffled`.

Everything made up for a visit (house, ghost, past, papers, weather) comes from its case number, which is on the report (`caseNumber.ts`). `?case=` asks for one, and the record links to them. Play itself is all chance.

### Loading

About half of it is the graphics card's driver working out shaders, which it does on threads of its own. So they're asked for as soon as the house is built, and the big textures are painted by workers meanwhile (`drawn.ts`, `recipes.ts`, `painter.ts`). Asked after while they're being worked out, each is waited for in turn. So is one whose textures weren't ready: it's worked out again. Nothing is kept of a painted texture outside the graphics card, and it's painted again if that loses it. Without workers it's all done on the one thread. The pictures on the walls are six parts of one big sheet: each part draws its cells one at a time on a canvas a cell's size, and sends back those and where each goes, to be put in place a row at a time as they come. A whole sheet for each part was 38 MB, six at once. In everyday Chrome (never in Playwright's), pictures, papers and mirrors came out black in every house, most likely whole parts coming back blank for want of memory, and guessing which cells a part drew from what wasn't blank hid it. A cell that still comes back blank says so in the console. The painters keep a 512 pixel copy of the rest, which is as big as a relief is made.

### Left out

It's for a PC with a mouse and keyboard. Controllers, inverted looking, sound captions, plain text for the papers and a toggle for running were tried or thought of, and left out to keep it light.

### Playing together

Two officers, one house: see [multiplayer.md](multiplayer.md). In dev the relay is on the dev server (`vite.config.mjs`), so it has to have been started since that file was added. Together on the title opens or joins a visit; two browsers need their own storage, so use two profiles or `npm run together`.

### Measuring speed

`npm run perf` (`scripts/perf.mjs`) stands in each room and then switches off each costly part of the picture in turn, and prints what a frame costs. `--profile` adds where the processor's time goes while walking. It fakes mouse capture, so it runs in a window that isn't in front (2026-11-26). After switching a part it waits for the frames to settle: the corners take the pre-pass with them, so every shader is worked out again, never having been while loading, and meanwhile shadows are drawn frame after frame. That was the "no corners" row once reading 772 draws. It can't happen in play, where the corners only change from the next visit.

The moon's shadows leave out what's in rooms it can't get into, those without windows (the hallway counts, for the front door), except walls and ceilings, so it can't get anywhere it couldn't. Something moving in there no longer has the whole house drawn again.

`npm run smoke` (`scripts/smoke.mjs`) goes into four houses, one for each haunting, weather and number of rooms, stands in every room, runs a few simulated minutes and fails on console errors or its checks. Kept small on purpose: the ghost is random and the design moves, so it checks that things run and that fixed bugs stay fixed, not how play goes (2026-11-27).

### Testing by playing (2026-11-29)

Scripts to keep and reuse, rather than writing a throwaway each time. All need the dev server, and run a visible Chromium on the real graphics card. Write new checks on top of `scripts/drive.mjs` and keep them in `scripts/` with an npm script if they're worth running twice.

- `npm run smoke`: does it run, and do fixed bugs stay fixed (`checks()`), four houses fast. It also fails if the ghost is ever shown somewhere it couldn't have got to since it was last heard or seen.
- `npm run walk`: every lit-to-dark doorway walked through and back, failing on a jump in brightness the walking doesn't explain.
- `npm run sightings`: the sighting stage. Any sighting put on by name in the real game, recorded as a contact sheet in `out/sightings/` with a close-up of the figure and a number for how visible it was. For judging how the ghost looks, and whether the light lets it be seen. Options in the file's header.
- `npm run running`: the house gone round room to room, simulated fast, at a walk and at a run, counting the sightings put on, come into view and written down. `--without` leaves out what stands in wait (`watchForWaiting`), to compare. Straight lines with no collisions, so it's about how often, never how it looks.
- `node scripts/search.mjs [lit|dark|hidden|beam]`: brings a search on, with the ghost far off and "No attacks" on, for a player lit and walking, still in the dark in the open, in the wardrobe, or (`beam`, only when asked for) still in a dark room with the flashlight on. `SENSE=light|sound|heart` sets what it goes by. Prints the silence, its signs and how far the house's sounds and the flashlight sank in it, then each second where it is, how sure (0.99 is found), whether it's walking the room, and what it could be going by, and last when it breathed in each stop.
- `npm run pacing`: whole visits, one per haunting, simulated fast with the hold left to grow, the bot now and then undoing what the ghost did to doors and lamps near it: when it first acts, acts and notes a minute, how bunched they come, which threads builds follow and what they did, answers, two-at-once, and what the hold was earned by. `--before` switches 2026-11-29's pacing, threads and answers off at runtime to compare; `--still` for a player who mostly stands about.
- `npm run perf`: what a frame costs, by room and by part of the picture.
- `npm run together`: two windows, a host and a guest, joined the way players join, then checked: the same house, the front door, seeing each other, doors, lamps, the figure (one officer's or both's), sounds and noises, then 90 s of night with the ghost about (`--seconds`; under about 80 the ghost may not have begun, and the checks on it fail), the host's window minimised, and what each sends a second. Screenshots of both views in `out/together/`.
- `node scripts/hosted.mjs`: the built game through the real relay on Fly. Builds into `out/hosted`, serves it, opens a visit, joins by the code, both go in, and prints how long the relay takes to pass a message on. Without a window, since Portmaster keeps a windowed test browser from finding the relay, even through a proxy (`--window` where it doesn't). Headless still draws on the RTX 4060 with `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, which is also how to play the live site (game.dantegro.com) by script from here.
- `node scripts/climax.mjs --haunting <name>`: the reading's music in a live visit, the wrong act first, then what the house kept of it, the right act and the page at the end. Every half second, how loud the reading's music is against the house's music and the radio, and how much of it is where speech is. Played muted: it's numbers, not listening.
- `node scripts/yard.mjs [--cases 3] [--weather fog]`: the yard from eight fixed spots in a few houses, with where the graves, well, tree and scarecrow were put and the paint, into `out/yard/`. For anything outdoors, and whether the edge of the world shows.
- `node scripts/tracks.mjs [--weather storm]`: walks in from the porch on a wet night, then shoots the muddy bootprints looking back, the ghost's bare feet in them and a close-up, into `out/tracks/`. Checks they alternate, fade and dry away.
- `node scripts/car.mjs [--weather fog]`: dispatch's car from the gate, the fence beside it and a front window, in each state (there, talking, away, flashing, leaving with a second shape), into `out/car/`. It prints which calls are offered facing the car and facing away, and what was heard on an open line.
- `node scripts/answers.mjs [--haunting grieving] [--only door|say|broken|studied]`: the once-a-visit answers (escalation.md), each put on with its odds skipped, and the notes, the line said, or what moved. The ghost goes on acting meanwhile, so one that's busy with something else when its moment comes prints "still waiting": run that part again with `--only` before calling it broken.
- `node scripts/gags.mjs [stapler|phone|flush|sticks|wrong|tired|rehearse|knock|piano|sigh|flop|paperwork|saga|cap]`: the rare ordinary moments (details.md), each put on with `?gags` and checked by what happened: what was said and when, the telephone picked up and put down, the door's angle after a slam, the notes, and `cap` that a visit without `?gags` allows none after two. The two in a search take a minute or two each. The ghost goes on acting meanwhile, so one may now and then lose its note to something of its own: run that one again before calling it broken.
- `scripts/drive.mjs`: the parts. Real keys and mouse (`hold`, `turn`), exact camera paths (`glide`), brightness on screen (`sample`, `record`), screenshots, and `video` in `open` to record a .webm of the run for a person to watch. An agent can't watch video: use sheets of frames.

`out/` is ignored by git.
