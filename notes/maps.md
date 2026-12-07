# A second place (planned 2026-12-06)

The house is the only place so far. The user offered four for the second: a motel (with its lot and reception), an apartment floor (starting in the corridor, not yet in the flat), a gas station, or a museum.

## Chosen: the motel

| | For | Against |
| --- | --- | --- |
| **Motel** | Single-storey rectangles in a row, what `Room` already is. Keeps the car, the yard, weather, rain tracks and the moon. Strangers passing through suit doubt: anybody could have been in any room. Units are alike, so a wrong one is noticed late | Units open onto the outside, which the house never had |
| Apartment floor | Neighbours heard through walls are perfect doubt: most sounds are living people | No yard, car, weather, moon through most windows: half of what's built goes unused. Leaving by a stairwell is a wall that does nothing. Living neighbours fight "who's in the house" |
| Gas station | Bright and empty is a good contrast | Five rooms at most, no loop worth the name. Better as a small third place, or a stop on the way |
| Museum | Mannequins and dioramas are the house's forms and sheets taken further | Big halls: one lamp per room lights them badly, and every exhibit is new art. Rooms of glass cases need reflections we keep away from. Later, once models are routine |

The motel is closed: a stretch of road, a chained lot, the sign half out. Somebody reported a light in a unit that shouldn't have power.

## The layout

One row, an L at most (an L is two rows, as rooms must be rectangles):

- **Reception** at the road end: the counter, the key board, the register, the switchboard. The player comes in here, and leaving is back out through it to the car (the front door rule stays: it shuts behind them, an angry ghost can hold it).
- **The office behind it** and the manager's quarters (a small bedroom and kitchen): the study's part, with the papers and the plan.
- **Units**, 4 to 6 of them: each a bedroom and a bathroom behind it, two `Room`s. Numbered on the doors. **Connecting doors** between neighbours make the inside way along the row, and the walkway outside makes the loop (house.md wants one, so it can come from either way).
- **Back service corridor**, along behind the bathrooms where there is one: laundry, linen, the boiler. The house's passage.
- Which units exist and which are open varies per visit (`LAYOUTS`), 9 to 12 rooms as now. Locked units need their key from the board.
- **Outside**: the lot, the drained pool with its ladder, the ice machine and the vending machine under the walkway roof, the sign, the road. Sodium lamp on a pole, mostly dead.

## What changes in the code

1. **A `Site`** taken out of `house.ts`: rooms and their layouts, the outline, `PASSAGES`, where the entrance is, where the car parks, the decor table, what it says aloud. The house becomes the first site, unchanged: the same case number builds the same house (no `KEPT_VERSION` bump for that step, so that's the test).
2. **Rooms by part, not name.** 17 files name the house's rooms (`furnish`, `props`, `decay`, `traces`, `clutter`, `hide`, `flaws`, `child`, `world` most). Where they mean a part, ask the site for it: where people slept, where they washed, where papers are kept, the entrance, the way through. `RoomName` stays one union of every site's rooms.
3. **Outside between rooms.** `World.roomAt` falls back to the hallway; on the motel that's reception, which is wrong for a point on the walkway. Give the site its own fallback and check every `isIndoors` caller that assumes outside means the yard in front (160 of them, most are fine). The ghost keeps to the inside way, through connecting doors; it's only ever seen outside as it is now, at windows.
4. **Light**: no room in the light budget for a lot lamp or a neon sign (CLAUDE.md, nine lights). The sign is glow and its light is put in the moon's block where it's lit, as the flashlight's bounce is in the flashlight's. The pole lamp is the same, or dead, which suits it.
5. **The past, as guests.** Three households become three stays in the register: who, which unit, when they checked out (or didn't). Two things happened, in two units, one over: the same rules as house.md. The register is the calendar and the cuttings in one. The manager can be one of the three.
6. **What it wants, re-dressed** (the table in house.md): fire, the unit's smoke-stained ceiling; drowned, the pool; shut away, the linen room or a unit chained from outside; vanished, the guest who never checked out; killed, the fall again in another unit; left, the manager who stayed, who locks reception in front of them.
7. **The bells become the key board**: the ghost takes the key of the room it's in, or puts it back, and the hook still swings. The scratched-out bell is a hook with no number.
8. **The telephone becomes the switchboard**: a unit's light comes on at reception, and answered it's their voice, as now.
9. **Speech**: every new word dispatch or the officer says goes in `lexicon.ts` (motel, unit, reception, register, vacancy, the numbers as room names).
10. **Choosing**: the case number picks the place (a digit of it), `?site=motel` in dev. The title doesn't ask until a place is beaten (see "Choosing a place" below). Raise `KEPT_VERSION`.
11. **Checks**: `smoke`, `walk`, `pacing` and `sightings` take `--site`; pacing gets its own baseline in `out/pacing/` for the motel.

## Order

1. `Site` out of the house, house unchanged (smoke, pacing same seeds as before). Biggest and dullest step: do it first so nothing after it is a rewrite.
2. Rooms by part (step 2 above), still only the house.
3. The motel's shell: rows of rooms, doors, connecting doors, walkway, lot, car. Walkable, lit, nothing in it. `walk` and `smoke` on it.
4. Furnishing: a unit kit made once and varied (bed, nightstand, TV, the bathroom), reception, office, laundry. Models made ahead (`npm run models`) for the bed and the TV from the start.
5. Past, register, key board, switchboard, the six wants re-dressed.
6. Pacing on the motel against the house's targets (`scripts/targets.mjs`): the same danger by the same minute, more rooms alike shouldn't make it slower to find.

## Built so far (2026-12-06)

All six steps. The case number picks the place, half and half (`site.ts`), so the same number is the same place when joined or taken up again; `?site=` asks in dev. `KEPT_VERSION` went to 2 with it, 3 with the end room, and 4 with the loose things. Built differently from the plan above, and why:

- **Layout** (`motel.ts`): reception and office at the road end, units in a row going west, an inside corridor behind them, and a back row of lounge, washroom and laundry, with the kitchen behind the office. A corridor inside, rather than the walkway, is the way between units: the ghost keeps to rooms, and `roomAt` stays right. Units have no bathrooms of their own (one washroom). With the room at the end, ten to thirteen rooms: two to five units. Connecting doors between units give the loop.
- **Units' outside doors are boarded** (drawn only, `motelOutside.ts`), the front windows sometimes too. The motel is closed; the only way in is reception's door, as the house's front door.
- **Plan, not Site**: `house.ts` asks a `Plan` (`housePlan` or `motelPlan`) for rooms, outline, walls and furnishing. The house's own code moved into `housePlan` unchanged and in the same order, so the same case builds the same house.
- **Rooms by part**: `Rooms` keeps the house's part names as keys (the motel's reception is `rooms.hallway`, its office `rooms.study`), `room.name` is what's shown and said. Code that means a room by its name asks `world.roomNamed`.
- **Where things are** is in `motelSpots.ts` (switches, items, taps, piano, rocker, hides, sheets), apart from `motelFurnish.ts` to keep imports from looping. The two must match.
- **The bells are the key board** behind reception's counter (`bells.ts`, `hangKeys`): a key on a hook for each room, units first by number, and one whose number is scraped off. Whatever rings has the key for its room swinging, with a jingle of its own (`hookKeys`). Its plate is the bells' names; the scraped one is the scratched-out bell.
- **The switchboard** is on the wall behind the telephone (`telephone.ts`): a lamp for each room, and while it rings the one for where the ghost is calling from is lit. So a call says where it was, as a bell does, to whoever looks before it stops. Not noted: it has to be seen.
- **The register** is the calendar (`traces.ts`, `signRegister`): open on the counter at the month one of the three households was gone, guests passing through signed in and out, the last never out, and nothing after. A find, read like the papers. It names none of the households, so it says the year and no more, as the calendar did.
- **The past and the wants are the house's**, unchanged: the households had the motel as they had the house, the marks go on any room's walls and floor, and "left" locks reception's door as it did the front door. The pool, the smoke-stained unit and the chained one weren't built: the six wants work as they are, a pool is a big outdoor build for one past in six, and what happened has to be in a room to be found.
- **Pacing** (`npm run pacing -- --quick --site motel`, kept in `out/pacing/`): within one WARN of the house. A little quicker to its first search and its last stage, from the smaller rooms and the corridor that keeps it near.
- **No attic**: the overhead footsteps are on the roof. No swing, scarecrow or fence; the yard is the lot.
- **Room to move** (2026-12-06): every room's floor reachable from its doors at the player's width (`out/motel/walkable.mjs` did the sums): the units' chairs and the rocker in the corner by the window so the far side of the bed can be reached, the office desk under its window so its chair isn't in the way to the kitchen, the laundry's cart under its window.
- **The washroom**: the stall's side is solid, and the shower has a curtain on both its open sides, both drawn, so nobody in it is seen from the room.
- **Loose things** (`clutter.ts`, `MOTEL`): what's left out on open surfaces is loose, to knock over, pick up and throw: the desk bell, a tea caddy and a stack of plates on the kitchen counter, an ashtray and a cup on the lounge's table, each unit's bedside lamp, and the end room's lamp, glass and ashtray and the tray outside its door. What's on shelves and in cupboards stays drawn. The ghost doesn't choose them for its own throws (`DECOR`): with a lamp in every unit it threw wherever it went, and motel pacing went from 3 WARNs to 6.
- Carpet has its own steps (`samples.ts`): a soft thud and a brush of the boot, and three quarters of the noise to anything listening (`ON_CARPET`). The units, the corridor and the end room are where to go quietly; reception, the office and the back rooms aren't.

## What only the motel has (2026-12-06)

Each map gets a room, things to use, things the ghost does and sightings that no other map has. The motel's are all about being a guest: a door of your own, and who's on the other side of it.

- **The room with no number** (`end room`, `motel.ts`, `endRoom.ts`): past the last unit, its door facing down the corridor, with a paler patch and two screw holes where a number was. Locked. The key is the scraped one on the board behind the desk, taken from across the counter (`Bells.takeKey`); it stays in the lock once used. From inside, it unlocks without one: nobody's locked in. Its name card says only "Room". From stage 2 the ghost may open it itself (`unlock`), once. It's the one room kept: bed made, somebody's length under the quilt, a chair pulled up to a television that's on and comes back on, a case packed and strapped. Nothing in it explains itself. Under that bed is a hiding place. The register's last guest has no room written; the switchboard has a lamp for it with nothing under it; the key board doesn't name it. Whether the key's taken and the door unlocked is kept (`kept.ts`, `endKey`).
- **Peepholes** (`unitDoors.ts`): every unit's corridor door has one. From inside, with the door shut, aimed at the door at eye height (lower, toward the handle, it opens), `Look through` puts their eye to it (`player.peeping`): the corridor, round and bent, and they can't walk until they step back. The door isn't drawn for it and `sight.ts` is told the corridor's seen (`Door.isSeenThrough`). The sighting that goes with it (`outside`, `Outside`): the corridor's empty, then somebody's standing right outside, facing the door; after a second or two of being looked at it leans in until it's all the hole shows, and it's gone. Only while they're looking, and never there when the door's opened. If the door opens in their face they're thrown back from it.
- **The card on the handle**: DO NOT DISTURB on one face, MAID PLEASE MAKE UP THIS ROOM on the other. They can hang it out in the corridor: with it out, before stage 2, the ghost mostly leaves that handle alone going by (`Door.asks`, in `meetDoor`), and from stage 2 it tries it more. The ghost's own use (`disturb`): hung out on the door of the unit they're shut in, by nobody; or theirs turned over to ask for the maid. Found, not announced.
- **"Housekeeping"** (`housekeeping`): three knocks on the door of the unit they're shut in and the one word in its voice. With the maid's face of the card showing, the door then opens.
- **Televisions** (`motelLife.ts`): one in each unit, the lounge and the end room. `static` turns on the one where the ghost is: snow, its light on the floor, the hiss through the wall. They can be switched off. No power to any of them.
- **The ice machine** in the corridor runs by itself every minute or two and sooner with the ghost near it, loud enough to cover what's quieter (`onLoud`), and ends by dropping its ice. `Press for ice` is the player's: a clatter loud enough to bring the ghost to the corridor.
- **The sign**: VACANCY buzzes on from stage 2, for half a minute as the hold tightens and whenever it's looking for them or stirred up; at the last stage, NO VACANCY. Dropping out and catching, as old tubes do.
- **Cars on the road**: one every few minutes, heard, its lamps seen from the lot, its lights crossing the back wall of every unit and the end room. In the room they're in, sometimes with somebody's head and shoulders in them, between the window and the road (a note, kind `shadow`). The first plain one is noted so the second kind is understood.
- **Dispatch**: a clue pair for each of the five actions (`HABIT_CLUES`), and three building lines: the trucker asked if there was a vacancy, the register's guest in a room with no number, the sign the county disconnected.

None of the lights are lights: screens, the sign, the car and what it throws are glowing surfaces, since there's no light block to spare. Together, what's switched on reaches a guest as each node's enabled state and place (`mirror.ts`), and their own game makes the hiss, hum and buzz from that (`MotelLife.show`); the peephole is each officer's own, but the figure outside is only put there for the one the ghost is after in the host's game.

## The motel's own case (2026-12-07)

At the house dispatch logs and plays back; at the motel it's a premises check, and dispatch is there to ask. The officer reports. What's different is the paperwork (`motelCase.ts`):

- **Clearing rooms.** Every unit, the office, the lounge and the end room once it's open are on dispatch's sheet. After six seconds in one, the radio offers `call <room> clear`; dispatch copies and reads back what's left. Dispatch's orders there are mostly the next room on the sheet ("What's your status on Room 4?"), up to six a visit. The ghost calls rooms clear too, in their voice (half its calls, `testimony.ts`, `Call.clears`): where somebody's hiding, where it happened, or where it is. Dispatch always answers those, taking the room off the sheet, and never asks after it again. Striking the call from the log puts it back. The case file shows the sheet as dispatch has it, so a room they never called is there to be found.
- **Guests, not households.** The three stays (`Past.stays`) are registration cards face up on the office desk: name, party, unit, dates, and how they left. Read, they're on the file and on the radio as `run the name <surname>`.
- **Running a name.** Dispatch goes off the radio to the records for 25–40 seconds and comes back with what's on file. While they're away the ghost may answer first, in dispatch's voice, with the wrong record (`misread`): a clean name for the one with something on it, a killing for the one that paid and left. The real answer follows. Only the real one goes on the file.
- **It checks you in.** From stage 2, reading the register again shows a last line in another hand: Unit 12, the officer's call sign, checked in and never out.
- **Swapped numbers** (`renumber`, from stage 2): every unit's corridor face has a brass number, and the units are paired off for the case. It swaps a pair's plates while neither is in view, so the door that says 4 opens on Room 6. Kept, and sent to a guest as which plate is enabled.
- **Door chains** (`chain`): every unit's door has a chain on its inside face. On, the door opens a hand's width (`Door.chained`) and `Slip the chain` takes it off, from either side. The ghost puts it on behind them, in the unit they're in with their back to the door, or on a unit along the corridor that's still on the sheet. It walks through a chained door without opening it. Kept.

## Choosing a place (2026-12-07)

A place is beaten when a visit there ends `rest`: laid to rest, and nobody alive left behind (`endingOf` puts `left` before it, so `rest` already means that). It's kept under `beaten` (`endings.ts`), apart from the record, which only keeps the last 40. Once any place is beaten, the title shows "Where": as the call comes, or a beaten place. Asking for another place than the one loaded reloads the page, and the case number is rolled again until it's in that place (`caseNumber.ts`). Not shown with a visit left in the middle or to a guest. The dev server has every place open. Forgetting the record locks them again.
