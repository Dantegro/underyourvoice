# Game notes

Decisions, ideas and future work. Direction: dynamic and interactive, no fixed story and no predetermined scare sequences.

## Keep

- **Witness notes** (bottom left): a great touch, so keep them. Each has several wordings, and only claims what the player could really have noticed.
- **Flashlight recovery**: after "My flashlight died" it comes back by itself in 2-5 seconds. Intended, because losing it for good would be annoying.
- **Arriving**: the player starts outside and can't open the front door until dispatch's opening call goes quiet. The text may still be up. The ghost's grace period and the report's times start when they step in.
- **Jump scare warnings**: an option in the menu, off by default. Before the ghost shows itself it holds still through a 3 second countdown, and its sting is half as loud. Only for the figure, inside or at a window. It may not be able to appear once the countdown ends, so a warning can come to nothing.
- **Front door**: shuts behind the player, so that leaving always means using it and an angry ghost can still hold it. That's for the rules, not a scare.
- **Room names**: each shows at the top of the screen on the first visit. The hallway's waits until they come back to it from another room, because it's where they come in.

## Witness notes are picky

The ghost still acts and every sound still plays. Only the note is skipped, and it depends on the player's situation and on how much the event stands out. Leaving out something half-noticed makes it scarier, and fewer notes are easier to take in. Skipped events stay out of the final report too, since listing them would confirm they were real.

Skipped when:

- **Too far away** to have really noticed. Louder things and bigger sights carry further: a slam furthest, then the radio's voice, footsteps and windows, then doors, knocks and taps. Thin sounds such as a tap on glass hardly get through a wall or a shut door. The ranges follow how loud each sound measures, so something clearly heard gets its note.
- **Corner of the eye**: on screen but well off the middle. Turning in time to catch it still counts, and so does coming within earshot of something still going on, such as footsteps or a voice. A figure there leaves after a moment with no sting and no note.
- **Too noisy**: running, doors, windows, throwing, talking on the walkie-talkie, the house radio, wind from an open window or a pounding heart cover anything that isn't close. The louder it is, the closer something has to be, and it doesn't matter who made it. Footsteps count once two of them get through.
- **Too much at once**: within 5 seconds of the last note, or 3 if this one stands out more. Seeing the figure and a held front door are always written.

Where: `sight` and `sound` on each action, `Ghost.witness` in `src/ghost.ts`, `World.canHear` in `src/world.ts`, `Notebook.isCrowded` in `src/notebook.ts`.

## Signs of the ghost

The house starts with 10 to 13 signs of what its ghost has been doing, different every visit: claw marks, covered mirrors, pictures turned or upside down, drawings, footprints, a knocked-over chair and so on. They're weighted by the same temperament and habits the dispatcher's file draws on, so the two can be put together.

They're hints and never proof. Any ghost can leave any sign, a fitting one is only two or three times likelier. They're commoner in its favorite room and the rooms next to it alike, so they don't single it out.

Because they mean something, these marks aren't part of the fixed decoration. New ones are entries in `SIGNS` in `src/signs.ts`.

Later: signs appearing during the visit, from what the ghost really does.

## What happened in the house

Every visit makes up a past: who lived there, what happened, in which room and what year. It's a setting and not a plot. Nothing about it plays out, and the player can leave without finding any of it. The ghost is rolled first, and a past that suits its temperament is likelier.

The room it happened in is the ghost's favorite two times in three, and otherwise one close by, so finding it isn't proof. Dispatch's file and the written notes never say where; the notes are never hung in that room. Only the traces show it, and the final report tells all of it.

What's true of one household only (crib, small shoes, drawings on the fridge) isn't part of the fixed decoration. Facts and wording are in `src/past.ts`, what they leave behind in `src/traces.ts`.

## Sound

Done:

- Sounds get quieter with distance. Before, the limiter made a slam almost as loud from 8 m as from 1 m.
- Sounds in other rooms arrive through the nearest doorway, or through the wall if that's easier.
- Volume, direction and muffling update every frame as the player moves and doors open.
- The ghost's footsteps have some higher sound in them. On the low thump alone, direction was hard to tell and walls made little difference.
- Stronger left/right separation, which also helps on speakers. Front and back still need headphones.

Later:

- Echo that differs per room (tiled bathroom, long hallway)
- Furniture muffling sounds slightly
- Different footsteps per floor type
- Recorded sounds in place of synthesized ones
- Volume setting

## Feature ideas

### Walkie-talkie

Reinforces that the player is a police officer, which few if any ghost-hunting games do. The radio is used as police would use it, not to talk to other players.

Rule: witness notes are what the player noticed, and the walkie-talkie is for what they couldn't know on their own. The first version made players report their notes, which was a chore and overshadowed them, so that was removed.

Built: a handset in view while it's in use, three calls that are always there (listen in, check the file, stay on the line), a fourth that depends on the situation (look up the room they're in for a warning or a neighbor's sighting, describe a figure, get the power on once, or be talked through a held front door), a dispatcher who now and then asks for news at random or suggests something to do, and a ghost that hears the radio and jams it when close. Dispatch asks at random rather than after events, so being asked doesn't give away what's real.

Looking up a room never says whether the ghost keeps to it, or rules the room out. Saying so gave the ghost away in a few calls. It gives a warning of something that could happen there, which the ghost is then likelier to do, or what a neighbor saw at the window. The file clue names only a part of the house.

While dispatch listens, the player faintly hears what the mic picks up: the ghost's steps or breathing, from where it really is. Like dispatch's answer, it only says how close, and the player's own moving covers it. Rarely, an agitated ghost close by speaks on the walkie-talkie itself, likelier while dispatch is listening. It never talks over a call.

While dispatch is listening in or staying on the line, they react to sounds the ghost really makes, breaking off mid-sentence if they're talking. Only what the player could hear too, and a little less of it, since it comes through the mic. They say what it might be and never where. Nothing is staged for it, so most listens pass without one. Other calls can't be interrupted, so an answer is never lost and calls out of the blue still give nothing away. Dispatch's words appear as they're spoken, because a line already read can't be cut off.

Dispatch remembers what the player told them: the same kind of thing again, two things that may add up, a figure already described, being held in before. Their wording grows uneasy bit by bit, the more they've been told. All of it comes from what was said to them, never from what the ghost really did. When they call out of the blue stays random, but they may ask after the last thing they were told.

When the player is frightened, the officer says things more urgently and dispatch hears it: they steady the player, or doubt a "nothing to report". Dispatch only calls out of the blue when the player is calm, so those calls have no frightened wording.

Menu labels say what choosing them does and never change, so they can be learned. The first labels were bare questions, which read as if the player had to answer them. The labels are a few words. What the officer and dispatch actually say can be longer, and varies.

Later:

- The ghost imitating the dispatcher late in a tense visit, with a small tell such as the wrong call sign
- Voice acting
- More lines and kinds of requests

### How it looks, and when

The aim is that it's hard to tell what's there. Its first two bodies were modeled in detail, and a good look at either made it a mannequin.

- **Figure**: a person-shaped dark with no surface, soft edges and no feet, casting no shadow, with murk around it. About as tall as a person.
- **Standing**: only beyond a doorway or at the far end of a passage, in corners and against walls, never in the open in the player's own room. Being found on the way into a room, or at a window, scared; turning around to it didn't. The lights fail while it's looked at, and it's gone when they come back. Sometimes it has its back turned, with no sting until it turns.
- **Peeking** and **crossing** behind a doorway, and a **shadow** on a lit wall with nothing to cast it: no sting, so they aren't warned of, and they're noted only after a clear look. Peeking pulls back when looked at, with one footstep. The shadow keeps its distance, is mostly off to the side, and makes off when looked at.
- Peeks and shadows are taken when the moment comes (`opportune` on the action), since they depend on where the player happens to be looking.

Where: `src/figure.ts`, `src/glimpse.ts`, `src/shade.ts` and `Ghost.planAppearance`.

Later: the light under a shut door, blocked by feet.

## Dev workflow

### To do: play script

Once there are more mechanics in the game loop. One command that plays a short route with real input, takes screenshots, and reports errors, frame rate and sound levels. Needs Playwright as a dev dependency.

### To do: repeatable ghost runs

Seed the randomness, take the seed from the URL, and show it in the incident report, so a run where something went wrong can be replayed. The player's own actions still vary, so it repeats the ghost's choices and not the whole visit.

## Bigger goals

- A reason to be there, and something to do beyond exploring
- Danger: can the ghost affect the player directly?
- Real art in place of the grey boxes
- Saving
