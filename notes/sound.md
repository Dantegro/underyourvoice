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
- **The sting** hits all at once: raw strings, a scrape either way and a boom, over the low strings of a piano, and then the chord shakes as it lets go. Above it, always, a semitone grinding near 1 kHz outside the strings' filter, and the whole of it held bright for most of a second before it fades; the boom stays under, or the limiter pulls the shriek down with it. Without that (Nov 25 to 29) the chord could land low, darkened within a tenth of a second and halved, and the hit was all body and no edge: less jumpy than the plain, raw first sting. A softer one, with bows that swelled and little boom, didn't scare. The one before it was nearly all boom, and gone in half a second. The music is strings: it was nearly all under 80 Hz, which laptops don't play.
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

Every line on a tape is said out loud in the officer's electronic voice (`tapeVoice`), by `speech.ts`. The officer isn't heard as they talk: only played back, so that their own voice is something that comes from somewhere else. Dispatch can be, in a voice of their own (`THROATS.dispatch`: more voice than breath, a little hoarse), by a setting that's on at first (off until 2026-11-29, when the voice was made more human). Players who changed it keep what they chose. Electronic on purpose for now: it's more frightening than it has any right to be, and what's the officer's and what's copied from them can be told apart by the same rule everywhere, that nothing living talks evenly. Dispatch as the ghost does them is even too. Recorded voices can come later.

A neural voice for dispatch (Kokoro, about 330 MB fetched the first time) was tried and taken out on 2026-11-28: the electronic voice is to stay, and the way to a more human dispatch is through `speech.ts` itself, within what it can do.

Made more human on 2026-11-29, within that:

- **Said as it's meant, not spelled**: `lexicon.ts` has every word the game's lines use, with where the weight falls. Endings (-s, -ed, -ing, -er, -ly) are added to known words; only words it's never seen go by the spelling. Spelling rules had every "o" as in "hot", and one wrong word gave it away more than anything about the voice. A new line with new words should have them added.
- **A tune, not a slope**: a phrase at a time, the last word that carries anything gets the voice's peak and the fall after it, others now and then a smaller one; commas lift, questions without a wh-word rise at the end, and the little words (the, of, to) are short, quiet and slack. All of the tune is scaled by `uneven`, so the ghost's copies stay flat: that's still the tell.
- **Lengths by what's around them**: leant-on vowels longer, vowels longer before a voiced sound, consonants in clusters shorter, and it slows into the end of a phrase. Words run together inside a phrase, where there was a gap after each.
- **The throat**: softer means breathier and duller, leant on means brighter, and each beat of the voice differs a little in strength from the last.
- **The nose**: m, n and ng have a nasal ring and the band a shut mouth takes out, and a vowel before them goes a little through the nose. They were quiet vowels.
- **Alive**: a faint breath in before a line, and with `fillers`, an "uh" at a comma now and then. Louder, the breath was heard as a word.
- Checked with Windows' recognizer, picking among 14 dispatch lines from the sound alone: 5 to 8 right, against 2 or 3 before. Lines with "twelve" in them still fail.

A second pass the same day, because the ends of words were going:

- **Never squeezed**: a line is said at no less than 93% of its own pace, however little time the walkie gave it (`speakingTime` allows about 18 letters a second, faster than anyone talks). It was squeezed to 72 to 85%, consonants and all, and short lines lost the most. The walkie waits for the voice, so the words on screen come a little slower instead.
- **Let finish**: the walkie fades the voice half a second after the line's time is up, not on it. Made in a worker, a voice can start late, and its last syllable was cut.
- **Ends held**: every word's last sound is a little longer, unstressed syllables and little words lose much less loudness (they vanished through the radio's narrow band), voicing fades in and out over about 13 ms instead of 9, and a line ends on a short breath rather than stopping.
- **More of a person**: an American t or d between vowels is a tap (water, little), a breathed stop puffs longest before a stressed vowel, and the last syllable of a sentence often drops into a creak.
- **Loudness**: tried at 0.6, dispatch hardly cleared the house at night. Measured at the output against it (2026-11-29), everything on the radio comes up about 2.4 dB (`WALKIE_LEVEL` 0.62) and dispatch is said at 0.85, so their peaks sit level with a tape's voice. The static under dispatch's carrier is half what it is with none, where it was a third.

The radio's power knob has its own click (`knob`), where it played the flashlight's switch, about as loud as that switch.

### Music

A low chord that closes in as the house's hold grows, long bowed notes out of nowhere, and a shaking cluster that follows the player's own fright. It never follows the ghost, nothing in it starts suddenly, and it's mostly below what else there is to hear, so it can't be mistaken for anything in the house. It steps back while anyone's on the radio or a tape is playing. Four notes are the title's tune: there, on going in, and gone wrong in the last stage.

Varied on 2026-11-25, without adding anything that starts suddenly:

- **Each stage has three chords** about as uneasy as each other, so a long visit doesn't hear the same one over and over.
- **The long notes are played four ways**: plainly; as a harmonic, high and nearly all breath, oftener early on; sighing down a semitone as they go, from the second stage; and with another coming in a semitone above, sometimes in the second stage and always in the last.
- **Fright presses the bows harder** into the chord, so it gets rougher as well as the cluster coming in.
- **The tune comes back in pieces** while they're in the house, every few minutes, only when they aren't frightened or listening to anything: two or three notes once it's noticed them, slower and off key as it gets hold of them, sometimes an octave down. It was only heard at the start and the end, and was the score's one recognisable thing.
- **The title** plays it differently now and then: lower and slower, or missing its last note.
- **Dawn** (`Score.dawn`), new, once, when it's been read to and is at rest: low strings in a minor chord under the tune played slowly, which for the only time comes to rest on its first note. As it does, the chord turns major. Then the chord and everything else in the music goes for good, and the morning is left. Most visits never hear it, which is the point of it.

The reading, 2026-11-29: the one place the music follows what's happening, since the player is making it happen.

- **The tune is built a note a line.** A low note comes in as dispatch begins; in the quiet after each line the next of the tune's four notes comes in and stays, with a glass note of it, each a little louder, and the house's chord all but goes from under it. Past four lines, notes are doubled high and thin. It never finishes the tune: on the last line it's let go of slowly, alone, through the house's silence, and dawn plays the rest. It goes out around the radio's ducking and the hush (`Score.apart`), and sits about 10 dB under the radio, mostly below where speech is.
- **It's coloured by what was asked for, never by the ghost**, which would tell the player they'd chosen wrong. Read out: slow, warm, something high and airy over it. Told it's dead: plain, until it won't have it, and then everything drags off key until the next line. Put back: the low note throbs, slowly, more with each line. Charged: bitten hard, and a note grinds a semitone over the top. The key (one of six), and which octave each note sits in, are chosen afresh, and dawn follows the key.
- **It waits when dispatch waits.** If their heart is too fast for the next line, it thins to the low note until it goes on.
- **Wrong, it stops dead**, in the quiet after the second line, the one thing in the music that does anything suddenly, and the slam and sting follow out of that silence. The first line is the same whether it's right or wrong.
- **The house keeps the note it stopped on.** Until it's been let go, the tune comes back stopping on that note, flat, over a low string: every minute or so for the first few, then as often as the tune would have anyway, and at any stage. Sourer each time it goes wrong. Tried again, it starts that far out of tune and comes right as it gets past where it broke, and at dawn that note is the one that turns from minor to major, louder and slower.
- **The page at the end** has music only when it wasn't let go: the house's sound goes, and over the minor chord the tune plays through and doesn't come to rest. Taken, it's an octave down and stops a note short. Let go, dawn has said it all already.

Where: `src/score.ts`. There's a setting for it.

Later:

- Furniture muffling sounds slightly
- Recorded sounds in place of synthesized ones
