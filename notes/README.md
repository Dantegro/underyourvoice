# Game notes

Design decisions, ideas and planned work, split by topic. Written for whoever (mostly an AI) works on the game next: the user doesn't read these, so change the structure or the rules here whenever that serves the game better. Read the file for what you're changing before changing how the game plays, and keep it current when a decision changes.

Direction: dynamic and interactive, no fixed story and no predetermined scare sequences. What may not be fixed is when, where or whether something happens: that comes of the situation. How it moves once it does can be as authored as it needs to be (a door flung, a head coming round). Whether an authored motion reads as staged is a question of craft, judged each time, not a rule.

The decisions in these files are dated and have their reasons with them. They're ours to change when a better reason turns up: change the note with the code, and say what it replaced and why. What the user has asked for outright (matt surfaces, sounds made in code, nothing scripted) stays until they say otherwise.

The title is **Under Your Voice**. Nobody has checked yet whether it's taken.

## What it's for

An almost too real night in a house: what people say happened to them, or what they half saw in a panic and talked themselves out of. Here it's true, and the game never quite says so. Two things run through every decision:

- **Doubt over certainty.** The best sighting is one they can't be sure of, and the answer, if it comes, comes small and late (a door that has moved, a board that creaks), never as a reveal. Something seen clearly is somebody standing there; something maybe seen is a ghost. Most dark gaps, shapes and sounds are nothing, so that the real ones can't be learned.
- **It escalates by attention, not by volume.** Early it's going about its own business and only caught at it. Later it has noticed them, then it's working against them. What changes is how much it seems to know they're there.

It still has to be a game: something happens often enough, the player has things to try, and what they do changes what it does.

## Files

- [play.md](play.md): what the player does, who's in the house, things to try, witness notes
- [house.md](house.md): the house, its past, signs, what the ghost wants, what it does with the house, how things behave
- [escalation.md](escalation.md): the hold, lulls and builds, what it learns of them, searches, crouching and hiding
- [sightings.md](sightings.md): how the ghost looks and when it's seen, and how aware of them it is
- [log.md](log.md): the log, calls in their voice, carried over, leaving as them, why a heart
- [walkie.md](walkie.md): the walkie-talkie and dispatch
- [multiplayer.md](multiplayer.md): co-op for up to four, the other officer (planned)
- [sound.md](sound.md): sound, voices, music
- [details.md](details.md): small things for whoever notices
- [looks.md](looks.md): how fear shows, what it's made to look like, how it's seen, the menu
- [dev.md](dev.md): testing settings, case numbers, loading, measuring speed
- [desktop.md](desktop.md): the desktop app in Electron, and the web demo from the same code
- [maps.md](maps.md): the second place, a closed motel (planned)

## Keep

- **Witness notes** (bottom left): a great touch, so keep them. Each has several wordings, and only claims what the player could really have noticed. What nobody needs telling they saw (a figure, a door slammed right by them) goes on file and isn't shown (`isPlain`, `PLAIN`).
- **Flashlight recovery**: after "My flashlight died" it comes back by itself in 2-5 seconds. Intended, because losing it for good would be annoying.
- **Arriving**: they're driven there in dispatch's car (play.md, "The drive"), and the opening call and mic check are said on the way; the front door is theirs once those are over. The text may still be up. E hurries the opening words, though not the mic check. As they pull up, dispatch says what they're there for: who's in the house. They get out when they choose, and stand outside the door. A visit taken up again, and the scripts, start at the door. The report's times start when they step in, and so does the house's opening quiet: 35 to 80 s before the ghost does anything of its own (escalation.md, Its pace).
- **Front door**: shuts behind the player, so that leaving always means using it and an angry ghost can still hold it. That's for the rules, not a scare.
- **Room names**: each shows at the top of the screen on the first visit, since the log says where. The hallway's waits until they come back to it from another room, because it's where they come in.

## Bigger goals

- Voices for dispatch and the officer
- Danger: the hold, lost time and the ghost leaving as the player. Measured for a first visit 2026-12-05 and for somebody who's been before 2026-12-06 (escalation.md, log.md "Leaving as them"); the numbers are held by `scripts/targets.mjs`
- Saving in the middle of a visit: done 2026-12-06 (play.md, "A visit left in the middle"). Not kept yet: what lay about loose, what the player was carrying, what dispatch had told of the 12 before

## Realism (agreed 2026-12-04)

The user wants light, physics and detail closer to what eyes expect, not prettier. In this order:

1. **Flashlight bounce**: done 2026-12-04 (looks.md, Bounce). Not Babylon's reflective shadow maps: a source at the landing spot in the flashlight's own shader data, since no shader had room for another light. Unshadowed, so it reaches under tables.
2. **Lamp bounce worked out at load**: done 2026-12-05 (looks.md, "A lit lamp's light goes round its room"). Replaced `LAMP_FILL`; `spill.ts`, light from next door, stays as it was.
3. **Physically based materials**, still matt: done 2026-12-06 (looks.md, "Surfaces send light back as real ones do"). Physical lighting inside `StandardMaterial` (`surface.ts`), not Babylon's PBR material.
4. **Physics**: done 2026-12-06 (looks.md, Loose things): Havok works out what's loose, against the house's solids, floors, doors, drawers and sashes. Doors and drawers stay driven by the game, not hinges in Havok: what they do is chosen by the ghost and the player.
5. **More to use and handle**: done 2026-12-06. The stethoscope (play.md, Things to try), and more lying about in the house and the yard (house.md, How things behave).
6. **Real models and textures** in place of what's made in code, designed by the AI: furniture, clutter, the house. Started 2026-12-06 (looks.md, "Models made ahead"): made by our own code ahead of time into .glb, the sofa and armchair first. The officer's hands were already sculpted with leather, so they wait. Simplified before saving since the same day; the bedding, chair pads and the sofa cushion followed. The motel's televisions, the dining chairs' backs, and the wardrobe's doors and crest followed on 2026-12-07. Next, if any: the bed's headboard carving and the sideboard; plain boxes (dressers, counters) gain nothing.

## Look and sound, to come back to (asked 2026-12-07)

The user's wishes, none started. The design changes to the house's and the motel's cases came first.

- **Sounds stay made by code.** No recordings: the user wants it that way. But go through them (`sounds.ts`, `samples.ts`) and rework what sounds thin or the same each time: steps, doors, knocks, the motel's machines. More variation per sound before more sounds.
- **Music**: the user likes what's there, and thinks it could get dull, while allowing they've heard it for hours a day and a player has an hour or two every few days. So keep its character and add to it: more variations of what plays, and new pieces, so that two visits don't sound alike (sound.md).
- **Voices**: dispatch, the officer and the ghost's copy are built from phonemes (`speech.ts`). The game is about voice, so this is the first of the four to matter: dispatch has to sound like a tired person on a night shift for the false one to hurt. Still made by code.
- **The ghost itself**: what's stared at and what gets shown to others (sightings.md, looks.md).
- **Furniture and surfaces**: carries on from Realism 6 above.
