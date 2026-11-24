# Game notes

Decisions, ideas and future work. Direction: dynamic and interactive, no fixed story and no predetermined scare sequences.

## Keep

- **Witness notes** (bottom left): a great touch, so keep them. Tuning ideas are below. Each has several wordings, and only claims what the player could really have noticed.
- **Flashlight recovery**: after "My flashlight died" it comes back by itself in 2-5 seconds. Intended, because losing it for good would be annoying.
- **Arriving**: the player starts outside and can't open the front door until dispatch's opening call goes quiet. The text may still be up. The ghost's grace period and the report's times start when they step in.
- **Front door**: shuts behind the player, so that leaving always means using it and an angry ghost can still hold it. That's for the rules, not a scare.
- **Room names**: each shows at the top of the screen on the first visit. The hallway's waits until they come back to it from another room, because it's where they come in.

## To do: make witness notes pickier

Not started. The ghost still acts and every sound still plays as normal. Only the note is skipped, and it depends on the player's situation, not on the type of event. Leaving out something the player half-noticed makes it scarier, and fewer notes are easier to take in.

Skip the note when:

- **Too far away**: the player is too far off to have really noticed.
- **Corner of the eye**: it happened at the edge of their view. Today anything within about 41 degrees of where they're looking counts as seen, if lit.
- **Too noisy**: they were running, using a door, near the radio, and so on, and the event was a bit too far away to hear over that. Today the player's own noise isn't considered.
- **Too much at once**: several events close together. Notes replace each other on screen and can be missed while busy.

Where: `Ghost.witness` in `src/ghost.ts`, and `World.canHear` in `src/world.ts`.

Open question: should skipped events still appear in the final incident report?

## Sound

Done:

- Sounds get quieter with distance. Before, the limiter made a slam almost as loud from 8 m as from 1 m.
- Sounds in other rooms arrive through the nearest doorway, or through the wall if that's easier.
- Volume, direction and muffling update every frame as the player moves and doors open.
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

Built: a handset in view while it's in use, three calls (ask dispatch to listen, ask what's on file about the house, ask them to stay on the line), a dispatcher who now and then asks for news at random or suggests something to do, and a ghost that hears the radio and jams it when close. Dispatch asks at random rather than after events, so being asked doesn't give away what's real.

Menu labels say what choosing them does and never change, so they can be learned. The first labels were bare questions, which read as if the player had to answer them. What the officer and dispatch actually say varies.

Later:

- The ghost imitating the dispatcher late in a tense visit, with a small tell such as the wrong call sign
- Voice acting
- More lines and kinds of requests

### Peeking and shadows

The ghost hints at itself without fully appearing.

- Peeks its head around corners and door frames
- Casts shadows near the corners of rooms or on walls, with no figure in view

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
