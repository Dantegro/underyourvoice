# Game notes

Decisions, ideas and future work. Direction: dynamic and interactive, no fixed story and no predetermined scare sequences.

## Keep

- **Witness notes** (bottom left): a great touch, so keep them. Tuning ideas are below.
- **Flashlight recovery**: after "My flashlight died" it comes back by itself in 2-5 seconds. Intended, because losing it for good would be annoying.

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

First version built: a dispatcher, menu choices on T, and text over quiet channel static, with no voice yet. Reports come from the witness notes. The dispatcher gives orders based on the state of the house, checks in if the player goes quiet, and grows uneasy as odd reports add up. The ghost hears the player talk, and jams the signal when close.

Later:

- Voice acting
- More lines and kinds of orders
- Consequences for ignoring orders or lying about all clear
- The ghost imitating the dispatcher

### Peeking and shadows

The ghost hints at itself without fully appearing.

- Peeks its head around corners and door frames
- Casts shadows near the corners of rooms or on walls, with no figure in view

## Bigger goals

- A reason to be there, and something to do beyond exploring
- Danger: can the ghost affect the player directly?
- Real art in place of the grey boxes
- Saving
