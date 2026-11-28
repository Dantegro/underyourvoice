# Sound

## Sound

Done:

- Sounds get quieter with distance. Before, the limiter made a slam almost as loud from 8 m as from 1 m.
- Sounds in other rooms arrive through the nearest doorway, or through the wall if that's easier.
- Volume, direction and muffling update every frame as the player moves and doors open.
- The ghost's footsteps have some higher sound in them. On the low thump alone, direction was hard to tell and walls made little difference.
- **Its steps (2026-11-26)** are its own sound now (`unseenStep`), no longer the child's bare feet: weight let down slowly, the boards giving a moment late, sometimes a drag, about 6 dB under what they were and uneven in strength. Walking about (`footsteps`, a little rarer) it's heard for 3 to 9 steps and then nothing, so it's never heard arriving, and about one step in six is missing. Searching, every step is heard, since that's how a search is known.
- Stronger left/right separation, which also helps on speakers. Front and back still need headphones.
- What's struck or rubbed is worked out a sample at a time (`src/samples.ts`), in place of bursts of noise: a door is a handle, a dry hinge that catches and lets go, and a latch. Before, the hinge was one buzz through one filter, and shutting a door, shutting a window and trying a held door were the same thud.
- Seven of each, never the same one twice running, at a slightly different pitch and strength. Every door and window has a voice of its own all visit.
- Boots and bare feet differ by floor. Things thrown sound like what they're made of.
- Each room answers with its own echo (`ECHOES`), and there's none outside.
- Indoors, what's outside is heard through the wall. It used to come in by the nearest doorway.
- All at the loudness they were before, within about 3 dB, because the ranges at which things are noticed go by it.

### Reworked on 2026-11-25

Every sound was rendered offline and measured, for loudness as it's heard and for where it lies. What came of it:

- **Talking** (`src/speech.ts`): breath and a throat through a mouth that moves from one sound of a word to the next, so it really says what's on screen, and nothing is recorded. It was a buzz through a wandering filter, which was the most annoying thing in the game. Mostly whispered, since that's what hides whose it is: **the child and the ghost being one are the same voice**, and all that differs is that somebody alive is uneven and stops to breathe. Windows' speech recognizer, choosing among 14 lines, gets the whispers right, which is how to check it after a change.
- **Whispers** were noise swept through a filter, louder than a door slamming and as bright as the scratching, which is why they sounded like it. They're words now, 15 dB down, with another voice a little under them. Sometimes they're what the player has called out.
- **Scratching** is nails catching on plaster, 9 dB down and an octave and more lower. Breath, sniffing and crying go through a throat and a nose, 8 to 12 dB down.
- **Water** is made of bubbles. **Rain** is made of drops with no pitch, so many that hardly one is heard. They had one at first, as the bubbles do, and it sounded like a tap left running. Made duller and quieter after that, it lay under the music and couldn't be told from the wind. So it's kept above 1 kHz, where the music leaves room, and what's recognised is a soft patter: duller on the roof, brighter on the windows, and stronger near one. Wind, rain and crickets are in stereo, and the wind howls at the eaves once it's up. The noise under them was two seconds long, and could be heard going round.
- **The sting** hits all at once: raw strings, a scrape either way and a boom, over the low strings of a piano, and then the chord shakes as it lets go. A softer one, with bows that swelled and little boom, didn't scare. The one before it was nearly all boom, and gone in half a second. The music is strings: it was nearly all under 80 Hz, which laptops don't play.
- **The player's boots** are 1.7 dB down, then 5% again in the house and 27% outside, and each is a little to its own side. Crouching they have steps of their own (`creepStep`): let down on an edge and then leaned on, deeper and duller, and a little under standing ones before how softly they're going: about 1 dB in the house, where 3 was too quiet, and 4 dB outside.
- **How sound gets about**: a door lets by as much as it's open, where a crack counted as wide open. Air takes the top off what's far away. The room the player's in answers sounds from elsewhere. Hiding shuts the rest out: the wardrobe most, the coats least. What's behind them is a little duller and quieter (`BEHIND_DULLS`, 2026-11-27), as the head is in the way, so behind can be told on speakers too and not only by headphones. The scurry over the ceiling comes through the plaster with only its low end (`scurry`), where it was as bright as if it ran across the floor.
- **Nothing is ever turned down to make room.** The wind, rain and music stepped back for loud sounds and whispers, which sounded like a fault, and so did the limiter, with several slams at once: so what's always there goes around it. Only the house itself stills what's outside, on purpose: when it comes looking, when it takes hold, in lost time and in the reading.
- **In and out**: glass stops sound as much as it's shut, where a shut window was as good as a hole. Sounds go in and out by the front door and by open windows, and round corners to them. The weather gets in by all that's open, from however many rooms away, and not only by a window in the same room. A sound is followed until it's over, where some were cut off.

- **Dropped things** each sound like what they are (`impact` in `samples.ts`, kinds in `KINDS` in `props.ts`): thin tins clank with a loose lid, brass rings long, a bell's clapper goes on inside it, a watch is a tiny case and a click of its lid, a key skitters, a camera or a tape recorder is a hollow case with something loose rattling in it, china clinks, a picture frame's glass rattles, and the music box sounds a note of its comb. They were all one of six, and every metal thing was the same clank. Heavier things ring lower. A soft knock is duller than a hard one, since it touches for longer.
- **What they land on** is a sound of its own, by the floor that's there, and only near the floor. Grass takes most of the ring out of anything. It was always boards.
- Sounds from outside are answered by the room the player's in, as everything from another room already was.
- **Taped** (2026-11-27): what goes on till it's stopped (running water and its knock, a draft, the radio's static and talk) is in `TAPED` too, and a tape plays 3 s of it (`REPLAYED`). So is the telephone's voice, which comes from the receiver now and not out of the walkie-talkie, and so goes on if the radio is dropped or switched off. The engine isn't: the car is too far out for a recorder. The ghost's voice in the house and a small voice stop when what they're saying is broken off, as the radio's does.
- **Before anything's pressed** the sound is held (`suspend`) rather than left waiting for the browser, which refused every sound started meanwhile, with a warning each.

- Crickets outside, which stop once the house is working against the player.

### Voices

Every line on a tape is said out loud in the officer's electronic voice (`tapeVoice`), by `speech.ts`. The officer isn't heard as they talk: only played back, so that their own voice is something that comes from somewhere else. Dispatch can be, in the same voice (`dispatchVoice`), by a setting that's off at first. Electronic on purpose for now: it's more frightening than it has any right to be, and what's the officer's and what's copied from them can be told apart by the same rule everywhere, that nothing living talks evenly. Dispatch as the ghost does them is even too. Recorded voices can come later.

**On trial: a natural dispatch voice** (`neuralVoice.ts`, setting "Natural dispatch voice"). Kokoro, a small neural model, run in a worker on the graphics card: about 330 MB from Hugging Face the first time, then about 40 s to start each visit, in the old voice meanwhile. A line takes 0.4 to 2 s to make, so the call waits for it (`readyToSay`), and the words, static and voice start together. Past 6 s (`NEURAL_WAITS`, slow machines without WebGPU) it's said in the old voice instead, and if the voice can't load or its worker dies, the setting shows off and it's tried again next visit. The ghost as dispatch is the same voice at the one speed with no pauses between words, which is a weaker tell than the electronic voice gives. A line that will be lost to static isn't waited for, and one made for a call that was dropped or lost is let go (`forget`).

### Music

A low chord that closes in as the house's hold grows, long bowed notes out of nowhere, and a shaking cluster that follows the player's own fright. It never follows the ghost, nothing in it starts suddenly, and it's mostly below what else there is to hear, so it can't be mistaken for anything in the house. It steps back while anyone's on the radio or a tape is playing. Four notes are the title's tune: there, on going in, and gone wrong in the last stage.

Varied on 2026-11-25, without adding anything that starts suddenly:

- **Each stage has three chords** about as uneasy as each other, so a long visit doesn't hear the same one over and over.
- **The long notes are played four ways**: plainly; as a harmonic, high and nearly all breath, oftener early on; sighing down a semitone as they go, from the second stage; and with another coming in a semitone above, sometimes in the second stage and always in the last.
- **Fright presses the bows harder** into the chord, so it gets rougher as well as the cluster coming in.
- **The tune comes back in pieces** while they're in the house, every few minutes, only when they aren't frightened or listening to anything: two or three notes once it's noticed them, slower and off key as it gets hold of them, sometimes an octave down. It was only heard at the start and the end, and was the score's one recognisable thing.
- **The title** plays it differently now and then: lower and slower, or missing its last note.
- **Dawn** (`Score.dawn`), new, once, when it's been read to and is at rest: low strings in a minor chord under the tune played slowly, which for the only time comes to rest on its first note. As it does, the chord turns major. Then the chord and everything else in the music goes for good, and the morning is left. Most visits never hear it, which is the point of it.

Where: `src/score.ts`. There's a setting for it.

Later:

- Furniture muffling sounds slightly
- Recorded sounds in place of synthesized ones
