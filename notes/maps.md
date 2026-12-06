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
10. **Choosing**: the case number picks the place (a digit of it), `?site=motel` in dev; the menu doesn't ask, as nothing else about a case is asked. Raise `KEPT_VERSION`.
11. **Checks**: `smoke`, `walk`, `pacing` and `sightings` take `--site`; pacing gets its own baseline in `out/pacing/` for the motel.

## Order

1. `Site` out of the house, house unchanged (smoke, pacing same seeds as before). Biggest and dullest step: do it first so nothing after it is a rewrite.
2. Rooms by part (step 2 above), still only the house.
3. The motel's shell: rows of rooms, doors, connecting doors, walkway, lot, car. Walkable, lit, nothing in it. `walk` and `smoke` on it.
4. Furnishing: a unit kit made once and varied (bed, nightstand, TV, the bathroom), reception, office, laundry. Models made ahead (`npm run models`) for the bed and the TV from the start.
5. Past, register, key board, switchboard, the six wants re-dressed.
6. Pacing on the motel against the house's targets (`scripts/targets.mjs`): the same danger by the same minute, more rooms alike shouldn't make it slower to find.

## Built so far (2026-12-06)

All six steps. The case number picks the place, half and half (`site.ts`), so the same number is the same place when joined or taken up again; `?site=` asks in dev. `KEPT_VERSION` went to 2 with it. Built differently from the plan above, and why:

- **Layout** (`motel.ts`): reception and office at the road end, units in a row going west, an inside corridor behind them, and a back row of lounge, washroom and laundry, with the kitchen behind the office. A corridor inside, rather than the walkway, is the way between units: the ghost keeps to rooms, and `roomAt` stays right. Units have no bathrooms of their own (one washroom), which keeps 9–12 rooms with five units at most. Connecting doors between units give the loop.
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
- Carpet is its own floor finish, but sounds as lino underfoot.
