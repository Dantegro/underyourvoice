# Looks

## How fear shows

`Heart.nerves` follows fright smoothly, comes on within a second or so and outlasts the pounding. So it can show before the heart is heard, and after.

- **Heart**: what they notice frightens them by what it is, how near and sudden it was (`jolt`), whether they watched it, and how soon it came after something else. A slam right by them is most of a full fright, and the same slam across the house isn't heard in the pulse at all. It used to be a flat amount each, heard only from 0.6, so eight minutes with a shy ghost could pass without a beat. Now it's heard from 0.3, climbs over some six seconds instead of starting near its fastest, stays there a little, and takes half a minute or more to settle. The more frightened they are, the less more adds. Running keeps it going, and being out of breath slows it after they stop: without that, a run while frightened hardly cost anything.
- **Light**: what they have to see by decides how fast the heart settles, and never how hard it's scared. After a full fright, standing still, that's about 25 seconds under a lamp, 35 by flashlight and a minute in pitch dark. A flashlight only counts for half, since it leaves everything behind them.
  - **The dark keeps some of it**: with no light at all, the heart goes on quietly and doesn't stop until there's light or somebody on the line, and the next scare starts from there. It keeps only fright they already have, so the dark alone never sets it off.
  - **Trust is slow**: a light that fails takes the comfort with it within a second, and has to burn steadily for several to give it back. So a stuttering lamp is little better than a flashlight, with no rule of its own.
  - **In the last stage** the lamps are weaker between beats and so comfort less, and the red light of one that's off doesn't count.
  - **It's what light is for**: a lit room was only easier to see in. Now calming down means finding a switch, which a ghost that wants the dark hates, and which may be dead if they do it too often, and the lure's "put out the light" asks them to give up. Nothing on screen says so. Dispatch may, to somebody frightened in the dark.
- **Hands**: the flashlight's beam, the radio and whatever's carried shake finely, in bouts, with a dip on each beat. Never the view, which made the player queasy. It was too subtle at first, so it was made larger. Then that was a little overdone: on 2026-11-26 the radio hand came down 10%, what's carried 15%, and all of it shakes 5% slower. The flashlight went the other way, 5% more, since its beam is where the shaking shows.
- **Talking**: what the officer says over the radio, and the notes, stumble: a sound caught on, a word said twice or lost for a moment, a sentence picked up again, words run together, and now and then something about themselves. It takes longer to come out, unevenly. Calm, nothing changes except that their own radio words also appear as they're said, like dispatch's. No word is ever lost, so nothing is harder to follow.
- **Never on file**: the stumbling is only on screen. The log, the answers in the menu and the ghost's echoes of old notes keep the plain words, or stutters would tell which lines are really theirs.
- **The ghost doesn't stumble** when it signs off in their voice, however frightened they are.

Where: `src/nerves.ts`, `Heart.startle` and `Heart.updateLight` in `src/heart.ts`.

## How things behave

The house used to be looked at more than touched: things were balls in a world of boxes, doors were open or shut, and nothing else moved.

- **Loose things** (`body.ts`) have weight and a shape. They tip off edges, roll, come to lie on whichever side they land on, and knock each other over. Walking into one kicks it, and a door shoves it.
- **Glass and china break** when thrown hard, and the pieces stay. Three of fifteen things can, so the ghost isn't left with nothing to throw.
- **E puts things down** on whatever's looked at, upright. With a door, a switch or a place to hide looked at, it uses that and they keep hold of it (hiding, they drop it). Otherwise it lets go.
- **Doors** have weight. Held, E eases one open and stops where it's let go, which is nearly silent: for looking around one, and for being looked for. So a tap acts as the key comes up. Not the front door. Found half open, or only a crack, a tap pushes it on and holding pulls it shut. A crack used to take two presses to walk through.
- **The ghost's doors don't move like the player's.** Theirs are opened by a hand, smoothly and all the way. Its are flung: they fly, come off their stop, swing to and fro, and hang, all the way open only one time in ten. Shut, they may come back off the frame before the latch gets them. The harder for how nasty it is.
  - **A crack** (`crack`): 8 to 15 cm, with hardly a click. Only noted if it's within about 3.5 m, lit, and looked straight at for half a second while it moves. If they'd shut it themselves it can be found for a while afterwards, after a second's look from as near. Never by ear.
  - **Slowly wide** (`gape`): five or six seconds, creaking, to between 60 and 86%. From the second stage.
- **The walkie-talkie and the hands** (`handset.ts`, `grip.ts`, `limb.ts`): a worn handheld in a black leather glove, and a child's hand, thin and pale. They were kept blocky after a rounded version whose fingers looked like bones. The glove is what got around that: thick fingers run into each other, with seams.
- **Cupboards, drawers, the fridge, the oven and the machines** open (`openables.ts`, `leaf` and `drawer` in `furniture.ts`). Some have a paper in them. Open ones are solid to the player, and moving ones wait for them and nudge them along. Loose things bump into the doors and not the drawers.
- **Taps are dry**, as dispatch says the water's off. Trying one only knocks in the pipes. They run for the ghost alone, until somebody turns them off.
- **Curtains** ripple in a draft and when walked past, and not at all for `behind`, which is how it's noticed.
- **Lamps** take a moment to light up and go dark, redder while they do. A switch's lever moves even when its lamp is dead.

The ghost uses them: `rummage` opens or shuts one it's near, `water` sets a tap running, `play` is a few low notes on the piano and never a tune, and `ransack` leaves everything in a room open without a sound, for whoever comes back. That's at most twice a visit, from the second stage.

## What it's made to look like

Beautiful first, and wrong second. Not realistic: shapes stay simple and a little large, the colours few, and the detail is in edges, wear and pattern. The same goes for what's held in front of the camera.

- **Paintings** (`paintings.ts`): portraits are modelled as distance fields, lit from high on the left as in a Rembrandt, and then painted over in strokes from large to small along the edges in the picture. So they look painted and not drawn, and the faces are a little off without trying. Each landscape has something in it that's only found by going up to it. `EYES` is where `pictures.ts` puts the holes.
- **Prints**: moths, a heart, nightshade, a sampler, silhouettes, staff outside, a wreath of hair. Nothing written on any of them says who, what or where.
- **Quiet walls, one thing wrong.** A first go had tears, laths, tide lines, runs, mould and curling strips on every wall, and it looked like trying. It also came around again every 3 m, and hid the marks that mean something. Now a texture that repeats has nothing in it that would be noticed twice, and each wall that has a flaw has one (`flaws.ts`). Ceilings are plain, with one mark at most. The hooks over the kitchen table went too. If something's added to a room, something else probably has to go.
- **Wallpaper** (`wallpaper.ts`): the damask has two buds in an urn of leaves, shut. In one repeat out of fifteen or so they're open, and it's a face, at the height of one. Tone on tone, so that it can be missed for a whole visit.
- **What's left out**: a picture is missing from the row in the passage, and the paper where it hung never faded. The crow is on the wardrobe, where it sees the bed, and isn't where anybody would look for it.
- **Rugs** (`rugs.ts`): worked out knot by knot, and worn through where feet went.
- **Turned wood and china** use `Kit.lathe`, and hollow things `Kit.shell`. What's in the way is unchanged.
- **Trees** are what's seen against the sky on the title and when leaving, so that's what they're made for: firs in drooping, uneven tiers with gaps, a lean and now and then a dead top, and dead trees whose limbs bend, taper and fork into twigs (`yard.ts`). Three of each, as thin instances. None is in the moon's shadows.
- **The ghost's fingers** round an edge are its own shader, so they fade, come apart and blotch with it; jointed, curled onto the face of what they hold, uneven and thin. They were four black cylinders, at full black even while the rest of it was faint.
- **In fog** the ghost fades toward the fog's colour as everything else does, or at 10 m it was a cutout.
- **The shadow on the wall** (`shade.ts`) is drawn, not cast, so the flashlight on it fills it in, or it stayed as dark as a sticker.
- **Cost**: about two seconds longer to load on an integrated graphics card. The paintings are most of that. Small balls (`Kit.ball`) were half of all the triangles, so they're coarse now: spend them on what's seen large.

## How it's seen

- **Colour**: a little yellow-green, like an eighties screen with its night light on low, which goes with the radio's text, and a tenth stronger than the warm tint it replaced. Some blue is left in the dark. 5.6% grain, put on after the bent lens when there is one (`lens.ts`): before it, the grain was blown up in the middle and split into colours by the fringe (2026-11-27). The hold still drains it.
- **Text**: what's said is in the lettering of an old machine, plain and pale, two lines at a time at most, with whoever says it in the radio's green with its glow. Glowing green for all of it looked like a terminal over the picture, and a modern face like a game.
- **Edges** are all taken off a little (`bevelled`), so that they catch the light.
- **Bright light** is eased off as a whole colour (`easeOff` in `lens.ts`). Babylon cuts off red, green and blue one at a time, which left rainbow rings where lamp and flashlight met.
- **A lit lamp** lights the ceiling and corners a little as well, as light off the floor would.
- **Camera**: flat, natural or bodycam, in the menu. The last two bend the picture as a real lens does, and what the bending crops doesn't count as seen. Bodycam is the default. It began wider, darker at the edges and shakier, which looked best but made the player queasy after a while, so it was brought halfway back toward natural.
- **Camera movement**: steps, leaning, breathing, and shaking with fear. Fear moves it 10% less than it did. It can be turned down to nothing, for motion sickness.
- **Flashlight**: held at chest height and a little behind the view, with a real beam's pattern. Light that comes back off a near surface fills in the room.
- **Quality**: fast, balanced or best, one setting in place of sharpness, frame rate and contact shadows. It's how much finer than the window the picture is drawn (bending it makes the far middle soft otherwise), how often, and whether things are darker where they meet, which changes from the next visit. Balanced is sharper on a smaller screen: up to 1.25 times its pixels, but no more than its own from 2560x1440 up, where that's plenty and the cost was a third more pixels (2026-11-26). Drawn less finely by itself where the machine can't keep up (`Pace`). Where things are darker where they meet, edges are smoothed after it's drawn (FXAA), not by multisampling, which had to cover the extra pictures that darkening needs: a sixth of the frame on integrated graphics (2026-11-26). With the camera bent, the grain comes after it and isn't softened.
- **What else goes by quality** (2026-11-26, for speed): the flashlight's shadows are 2048 pixels on best and 1024 otherwise, the lamps' 768 and 512, and the moon's always 1024. Those change from the next visit. The glow is wider on best (72 against 48), and the flashlight isn't seen in window glass on fast. Rain has half the drops and splashes it had.
- **Contact shadows** have their own setting: with the quality (as before), off, low (worked out on fewer pixels) or high, from the next visit, and a strength that changes at once.
- **Less flashing**: a setting. Lamps dim where they'd stutter and lightning comes once. It and no camera movement are what somebody gets whose system asks for less motion, until they choose otherwise.
- **Text** is as big for its window on any screen, so there's no setting for it.
- **Frame rate** is about 60, 120 or the screen's at most, by quality, and always an even share of the screen's. So 144 Hz gets 72 on fast and 144 on balanced. It was 48 and 72, to keep laptops quiet, which is what fast is for now. A machine that can't keep up is drawn less finely, and then half as often if that's still 60. About 60 on the title. Paused, nothing is drawn.
- **Only what could be seen is drawn** (`sight.ts`): the room the player's in, and others through open doors, arches and windows with their curtains open. Before, the whole house was drawn every frame, walls or no walls.

Where: `src/lens.ts`, `src/viewMotion.ts`, `src/dust.ts`, `emboss` and `drawBeam` in `src/textures.ts`.

### The menu

- **Title**: the house itself, seen from the yard in the dark. A heart runs under the word VOICE, heard as on the tape, and the same word is upside down beneath it, showing on each beat.
- **It keeps the player's record**: once lines have been left standing, the title's heart is one of the ghost's, the windows beat red with it, one of those lines is quoted, and now and then "Go in" reads "Come in". Nothing of the last stage shows before that, so it isn't given away.
- **The opening** ("Wear headphones") covers loading, and gets the press that browsers want before any sound. Once for each time the browser is opened.
- **Paused**, the line is the officer's own heart as it was, without sound.

Where: `src/menu.ts`, `updateTitle` in `src/main.ts`, `index.html`.
