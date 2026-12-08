# The house

## Signs of the ghost

The house starts with 10 to 13 signs of what its ghost has been doing, different every visit: claw marks, covered mirrors, pictures turned or upside down, drawings, footprints, a knocked-over chair and so on. They're weighted by the same haunting (why it's still here) and habits the dispatcher's file draws on, so the two can be put together.

They're hints and never proof. Any ghost can leave any sign, a fitting one is only two or three times likelier. They're commoner in its favorite room and the rooms next to it alike, so they don't single it out.

Footprints, wherever they come from (a sign, the past, the ghost's wet ones), are one or two bare feet in a spot, never a trail (2026-11-29): a trail reads as a path to follow, and a single step that stops is what unsettles. They're faint damp prints, and hand prints are pressed grime with the palm's hollow and the finger creases faint, not drawn shapes. The salt line the "left" past had was taken out the same day.

Because they mean something, these marks aren't part of the fixed decoration. New ones are entries in `SIGNS` in `src/signs.ts`.

During the visit the ghost leaves more of them (`print`): hands and scratches, only in rooms the player isn't in, and never noted.

**Two sets of footprints in the rain** (`tracks.ts`, 2026-12-04). On rain and storm visits every officer coming in from the yard leaves muddy bootprints, left and right in turn, fainter each step until the mud's worn off after a dozen or so. They stay as they were for a minute, then dry to nothing over four more. The mud is a dried grey-brown, paler than the hallway's dark runner, since dark mud on a dark rug didn't show at all. From the second stage the ghost may walk in one officer's prints (`tread`): it has to be in a room the walk went through, and the prints must be under 150 s old, none of them where that officer can see. It sets bare wet feet inside each boot, a room or two of them. Twice a visit at most, never noted. It's the one trail in the house, and it's theirs: the bare feet are only found by looking back down at your own steps. Together, each officer's prints are their own; the host's game lays them and they're sent like anything else a kit builds. `node scripts/tracks.mjs` walks in, looks back, treads and dries them.

A mark drawn mirrored (a left foot) was its quad turned over, facing away from the light and drawn black. `Kit.picture` now mirrors the picture instead, so the ghost's left bare feet show too (2026-12-04).

### More that it does, and that the house does

- **The telephone** (`phone`, `telephone.ts`): off the hook, on a line cut off years ago. Answered, it's their own voice, with a note they haven't made yet and a time a few minutes off. When that comes, the ghost does it if it can. Or it's the house reporting a police officer.
- **Writing** (`scrawl`): something they noted or it called in, word for word, on a wall of a room they weren't in. From the third stage.
- **In the attic** (`overhead.ts`): whoever is up there walks to where the player is, overhead, and stops a step after they do. From the second stage. It has a place of its own, and it isn't the ghost. Noted once.

## The house

Nine or ten rooms most visits, now and then eleven or twelve. Twelve every time was too much to learn and to draw. Eight are always there; the utility, dining, spare and sewing rooms along the back each come and go (`LAYOUTS`), and where one's missing there's yard. There's always a loop, so that it can come from either way. From the front door there's one line of sight, past the stairs, to a window at the far end. `?rooms=9` to `12` picks in dev.

- **One floor and an attic.** It used to have two floors outside and one inside. The stairs now go up to the attic's hatch, which is padlocked and nailed, and nobody gets up there. Seen from the hall they're only a wall: what they are shows from beyond them, looking back.
- **Attic window** (`attic.ts`): the window in the gable over the front door is only dark glass. It used to have a light in it now and then, with somebody at the glass, seen from the yard; taken out on 2026-11-28 at the user's wish. Don't bring it back.
- **Bells** (`bells.ts`, `ring`): a board in the passage, one for each room and one with its name scratched out. The ghost rings the one for the room it's in, so whoever gets there while it still swings knows where it was. In the last two stages it may be the one for no room. From the first stage of the hold.
- **The plan** in the study is short of a room: one of the two that something happened in, as often the one that's over.
- **In the file** there's one more entry about the house. About the same house every visit, whatever happened in it.
- Furniture is meant to be mistaken for people, or to have been left by them: the forms, the sheets, the chairs facing the wall, the doll at the head of the table.

- **The yard changes with the house** (`rollYard` in `yard.ts`, 2026-11-29): the graves and the well each take one of three plots (east, west, back east), the graves' rail always open toward the house. The dead tree with the swing stands either in front of the study's west window or the living room's front window, both between the moon and the glass, so its branches are in the moonlight indoors either way. The scarecrow is out front on either side or behind the house. The paint is one of six faded colours with trim to match: nothing bright, which reads as plastic under the flashlight. A red went pink under the blue moon and was dulled to a brown-red.

Where: `src/house.ts`, `src/furnish.ts`, `src/fittings.ts`, `src/exterior.ts`.

## What happened in the house

Every visit makes up a past: who lived there, what happened, in which room and what year. It's a setting and not a plot. There's no sequence to it, and the player can leave without finding any of it. The ghost is rolled first, and a past that suits its haunting is likelier.

**Two things happened, and one is over.** It used to be one, and a headline, a page or a glance into a room gave it away. Now three households had the house, one after another, and something happened to two of them, in different rooms. Both left as much behind, so nothing that's found says which of them is still there. Everything written is worded so that it could be about several things:

| Found | Says |
| --- | --- |
| dispatch's file | who the three were and when each was gone, and both things that happened. Not which was whose |
| two cuttings | a year each, which is a household, and a headline that fits several things |
| two pages | what it was like, for several things. A third is about the house |
| the calendar | the year any of the three was gone |
| in each of the two rooms | what happened there, not all of it every time, and one thing of whoever it happened to |
| bedroom and spare room (or living room, without one), shoes, fridge | who the two were, not in which order |

**What tells them apart is that it's still going on.** Where it happened, there's more of it each time they come back (`Seep`): while nobody's looking, at most six times in a visit, hurried by the hold. The other room stays as it was. What it wants, its calls, its vigil and the house's heart say so too. None of it is needed, and nothing asks.

The room it happened in is the ghost's favorite one time in two, and otherwise one close by. When it isn't, the other thing happened there half the time, so a busy room isn't proof of either. Dispatch's file and the written notes never say where; they're never hung in either room. The printed notice named the room all the same until 2026-12-08, which made the case two papers side by side; it now says only that a room is kept shut. Where is for the house to say: what happened is heard there again, and at the reading it's heard once more as it's read out, in the right room only. The player's own do only if they've watched it go there. Only the traces and the ghost's own calls show it. The final report tells it all, and that the other is over, only if every call was caught.

**Who did it, and the two are no longer strangers** (2026-12-08, `Past.by`). The second thing that happened was only there to be ruled out, and who did the first was fixed by the household (the father, always). Now whoever did it is one of two: its own household's, or the other household's, who had a key to the place that year as well, one time in two. A key book among the papers lists both years, who had a key out and whether it came back: the year still going on is the one that tells, and the year that's over reads the same and says nothing, so the book only works once they know which is which. One that stays out of spite is whoever did it, so its build is theirs (`figure.ts`), and it's charged by name: dispatch asks whose, offers both in the order they had the place, and the wrong name doesn't take. The report says whose doing it was whenever it's laid to rest. Nothing of this when it drove them out: nobody did that.

**The county's file** (2026-12-08, `Past.kin`). Each of the three has a surname, on their notice and (motel) their card. A case laid to rest is kept under its name, and on later visits that name is back one time in two, by the case number and never by a roll, on any one of the three, so it's a family returning and not a clue to which is still here. Dispatch says so going in. The menu shows the name with what was filed.

What's true of one household only (crib, small shoes, drawings on the fridge) isn't part of the fixed decoration. Facts and wording are in `src/past.ts`, what they leave behind in `src/traces.ts`, and what grows in `src/seep.ts`.

### What it wants

The past used to choose the props and the lines only, so a drowning haunted like a fire. Now the ghost wants something because of it, and why it's still here (play.md) is how it goes about it.

| Past | Wants | Only it does this |
| --- | --- | --- |
| fire | the dark | a lamp glares, and goes out (`flare`) |
| drowned | air: a window open where it is | drips, and wet footprints that dry (`drip`) |
| shut away | someone shut in, as it was | shuts and bolts the player's room (`shut in`) |
| vanished | to be looked at | taps behind them, and stops if they turn around (`beckon`) |
| killed | to be believed | the fall, again, in another room (`fall`) |
| left | them to stay | locks the front door in front of them (`latch`) |

- **The player can give it or keep it from it.** Given it, the ghost settles right down. Kept from it, it goes on getting worse. Giving costs something: no light, a draft that covers sounds, shutting themselves in, looking, telling dispatch, standing still. Belief is what they tell dispatch, and is lost by "Nothing" and by taking back their own words.
- **Shown, not explained** (`longing.ts`): given it for a few seconds, it lets its breath go, the house goes quiet, and the note says what they'd just done. Kept from it for half a minute, it does the one thing only it does. It had no reaction of its own before, and nobody could have told. One more entry in dispatch's file hints at it. There's no meter and no goal.
- **It also leans** toward the ordinary things that suit it, and toward rooms where it might get it.
- **Not proof of where**: what it does on its own account happens anywhere.

Where: `src/wants.ts`, `wantedBy` in `src/ghostActions.ts`, `Ghost.longing`.

## What it does with the house

- **Rocking chair and swing**, **lamps** that swing and take every shadow in the room with them, **doors that ease open** a hand's width, **scratching** in walls and **whispers** from where it stands.
- **Brushing past** (`brush`, 2026-12-01): it goes and passes close to a curtain or a coat in its room, as anybody would. The curtain sways a hand's breadth into the room and its folds ripple; the coat swings and turns a little on its hook and its cloth settles, and the one beside it moves less. Settled in a few seconds, with a soft rustle. Nearly always for an audience, and slight on purpose: a draft, or not. The ghost is really moved there, so it counts as where it was. Coats are sent to a guest like anything else that moves, and a curtain's stir goes with the window (`mirror.ts`).
- **Turning**: the doll, and the scarecrow in the yard, face the player once nobody's looking. Never noted, so that it has to be noticed.
- **Pictures** (`alter`): one the player has had a good look at is different when they look again. It takes 1.5 seconds of looking, near and with light on it, and off to the side counts for a third. Then it has to be wholly off screen for a moment, and they have to remember it still, about a minute.
  - Four at most in a visit. Hanging by a corner from the first stage of the hold, upside down or turned to the wall from the second, and from the third the face scratched out, the eyes gone, or nobody in it. Never before it has noticed them, so that they learn what's normal. In the last stage it may be every picture in the room, once.
  - Why it's still here leans it the same way as the signs. One that hung upside down from the start may be the right way up.
  - Put back once they've found it and left the room. Sometimes as soon as they look away, and now and then never, so that there's no rule to learn.
  - Silent and never noted: it's their memory against the house. Only one at a time, and a chance and not a rule, or turning around becomes a trick.
  - Not furniture: what's in the way would have to move too.
- **The one thing it keeps to** (`fixation.ts`, `fixate`, 2026-12-05): once it has noticed them, it picks one thing one would know again (music box, doll, candlestick and so on), preferably in its own rooms, and comes back to it a step at a time, a minute or two apart, each nearer them:
  1. turned toward where it happened;
  2. moved just inside the doorway of its room that's on their side;
  3. carried, unheard, to where they stood longest, put down facing as they faced (noted);
  4. from the second stage, turned to the way they'll come back (noted).
  - Everything else it does is spread over the house. This is the one thread that keeps, so by the third step it's plainly about them without anything saying so. The first two aren't noted, so they have to notice them.
  - It's always really where the thing moves: it walks there itself when nothing else has it going somewhere. It only acts where they can't see, never in their room, and puts it down only once they've left that room.
  - If they pick it up or break it, it's over for the visit. It isn't in any haunting's likes: `update` asks for it, and `draws` pulls the ghost's wandering toward it. A typical visit gets two to four steps.
- A slammed door or a hard throw of something heavy also sets lamps swinging, whoever did it. A bouncing ball did, every bounce, and the shadows under the lamp kept moving. The swing outside is only there in fog, the one weather with too little wind to move it (2026-11-26): the wind kept the moon's shadows of the whole house being drawn again. There, the player can set it going by walking into it, and the ghost can from the study. Nothing but the ghost ever moves the rocking chair.

- **Lamps fail by themselves** (`Settling.failLamp`, 2026-11-27): every two to five minutes one they can see stutters, and three times in ten goes out, noted in the same words as when it's the ghost. So a lamp going is never sure to be it. Which doors and lamps it uses, and how, for what it's after, is in escalation.md.

## Weather

Rolled for each visit: clear, fog, rain or storm, swelling and slackening as it goes on. Rain and wind are only a little louder than a clear night, because louder was wearing. Only the world's: thunder and rain cover sounds like any other noise, and nothing about it depends on the ghost. Lightning is the moon's light turned up, so it comes in at the windows with the same shadows, and shows whatever's outside. House noises with no cause were left out, so that every sound indoors was the ghost's or the player's. Since there may be nobody in the house, there are a few (`settling.ts`).

Where: `src/weather.ts`, `src/movers.ts`, `src/yard.ts`, `src/pictures.ts`. Decay that's the house's own, and no sign of the ghost, is in `src/decay.ts`.

## How things behave

The house used to be looked at more than touched: things were balls in a world of boxes, doors were open or shut, and nothing else moved.

- **Loose things** (`body.ts`, Havok in `physics.ts` since 2026-12-06) have weight and a shape. They tip off edges, roll, come to lie on whichever side they land on, stack, and knock each other over: a thrown mug sends what it hits flying, and what was on top of something comes down with it. Walking into one kicks it, and doors, drawers and sashes shove it. Havok is stepped by the game on its clock, not by Babylon, and only by the host. Nothing lying still is read back from it, since moving a mesh redraws its shadows: one Havok moves all the same has been knocked and is followed again (`wasNudged`). The old solver touched walls and furniture with a few dozen points of each shape and never touched other loose things except as boxes lying still.
- **Glass and china break** when thrown hard, and the pieces stay. Three of fifteen things can, so the ghost isn't left with nothing to throw.
- **E puts things down** on whatever's looked at, upright. With a door, a switch or a place to hide looked at, it uses that and they keep hold of it (hiding, they drop it). Otherwise it lets go.
- **Doors** have weight. Held, E eases one open and stops where it's let go, which is nearly silent: for looking around one, and for being looked for. So a tap acts as the key comes up. Not the front door. Found half open, or only a crack, a tap pushes it on and holding pulls it shut. A crack used to take two presses to walk through.
  - **Easing is the quiet way** (2026-11-27, kept over dropping it): a door opened or shut with a tap is heard by the ghost from about 10 m and draws it and works it up; eased, its creaks are below what it hears at all. That's its purpose, so the prompt says "Quietly" rather than "Slowly". 25% faster than it was (`PEEK_SPEED`), since it was slow enough to put people off using it.
- **Shut doors slow it, sometimes** (`meetDoor`, `useDoor` in `ghost.ts`, 2026-11-27): its walks used to go through shut doors as if they weren't there. Now each shut door in its way is a roll: it uses it (75%, less the nastier and more worked up it is, 15 to 85%, and 15% likelier for one they shut in the last 90 s) or goes through as through a wall, silently, leaving it shut. Using it: the handle's tried (a rattle), 1.2 to 2 s so that there's time to see the prompt and lean on it (it was 0.5 to 1.2, shorter than seeing it and the 0.28 s a hold takes), then it's cracked and it stands there 0.5 to 2.2 s (longer for one they shut on it), then it swings or gapes open and it goes through, and three times in ten shuts it behind it. So a shut door buys a few seconds most of the time and never keeps it out, and finding one still shut proves nothing. Not while it searches, leads them, or is at rest. It's in how it walks, not an entry in `ACTIONS`: it's what a walk does at a door on its way, as stopping at a wall would be, so it isn't paced by `rhythm.ts`, and the rattles and swings aren't noted.
  - **Holding it shut**: while the handle's being tried the prompt says "[Hold] Hold it shut". Held, the handle rattles against them for 2.5 to 5 s; then it either goes through anyway (half the time) or gives up and goes elsewhere, a little more worked up, by a way that doesn't use that door (in the room it's in if nothing else will do). Only ever seconds, so it isn't a way to be safe.
  - **Draughts** (`Settling.draught`, every 2 to 4.5 minutes): a shut door in their room rattles in its frame, with the same prompt, or an ajar one drifts a few centimetres with a creak. So a rattling handle is not always it.
- **The ghost's doors don't move like the player's.** Theirs are opened by a hand, smoothly and all the way. Its are flung: they fly, come off their stop, swing to and fro, and hang, all the way open only one time in ten. Shut, they may come back off the frame before the latch gets them. The harder for how nasty it is.
  - **Slams are kept for when they mean something** (2026-11-27): a slam that came every time it was worked up stopped landing. A door shut for nothing in particular is slammed only past a nastiness of 0.75 (it used to be a coin weighted by nastiness, so a worked-up shy ghost slammed half its doors), and never sooner than 120, 90, 65 or 50 s after the last, by stage (`SLAM_APART`): too soon, it's shut hard instead. For an aim, doors are shut, and slammed only once it has insisted a good while (0.7), or 0.35 for an aggressive one. Running at a door gets it slammed only by an aggressive ghost that's worked up. Flung open hard enough to bang on the stop only past 0.65; otherwise doors swing open gently, or a third of the time ease open, and shut gently. Bots with a walking player get about one door thing every two minutes, mostly swinging or easing open, and slams were rare even before; the difference is with the ghost worked up, which they seldom got it to be.
  - **A crack** (`crack`): 8 to 15 cm, with hardly a click. Only noted if it's within about 3.5 m, lit, and looked straight at for half a second while it moves. If they'd shut it themselves it can be found for a while afterwards, after a second's look from as near. Never by ear.
  - **Slowly wide** (`gape`): five or six seconds, creaking, to between 60 and 86%. From the second stage.
- **The walkie-talkie and the hands** (`handset.ts`, `grip.ts`, `limb.ts`): a worn handheld in a black leather glove, and a child's hand, thin and pale. They were kept blocky after a rounded version whose fingers looked like bones. The glove is what got around that: thick fingers run into each other, with seams.
- **What's lying about** (`clutter.ts`, 2026-12-06): besides the old handful, a plate and a jug (which break), a hairbrush, scissors, a cotton reel, a hammer and a shoe, each put by the case in the room it would have been left in, or anywhere if that room isn't in this house; and in the yard a flowerpot (breaks), a bucket, a watering can and a stone. All of it is the ghost's to throw as much as the player's.
- **Cupboards, drawers, the fridge, the oven and the machines** open (`openables.ts`, `leaf` and `drawer` in `furniture.ts`). Some have a paper in them. Open ones are solid to the player, and moving ones wait for them and nudge them along. Loose things bump into the doors and drawers, and ride in an open drawer.
- **Taps are dry**, as dispatch says the water's off. Trying one only knocks in the pipes. They run for the ghost alone, until somebody turns them off.
- **Curtains** ripple in a draft and when walked past, and not at all for `behind`, which is how it's noticed.
- **Lamps** take a moment to light up and go dark, redder while they do. A switch's lever moves even when its lamp is dead.

The ghost uses them: `rummage` opens or shuts one it's near, `water` sets a tap running, `play` is a few low notes on the piano and never a tune, and `ransack` leaves everything in a room open without a sound, for whoever comes back. That's at most twice a visit, from the second stage.

### It answers with its own things (2026-11-27)

What the player did with things used to be only noise. Now the ghost answers, but only with its own household's things: the ball was the child's (`family`), the piano the old couple's (`elderly`), fixed so that it can be learned (`isItsOwn` in `past.ts`). So whether anything answers is evidence for which of the two pasts is still going on, and silence is evidence too. Dispatch names whose it was only once an answer has been reported (`REACTIONS`), and the case file may list them among the habits.

| Stage | The piano (`reply`): they play a few notes | The ball (`roll`): they throw it |
| --- | --- | --- |
| hasn't noticed them | nothing | nothing |
| has noticed them | 12 s or more later, with them out of the room and out of sight of it but in earshot, their notes back, in their rhythm | 10 s or more after it's come to rest, out of their sight, it's rolled back toward them |
| working against them | the same, or, coming back to the piano, it plays their notes before they get there | the same, after 3 s |
| has them | as before, slower, with one note wrong | as before, or out of the dark room next to theirs, which it was never in |

- **Handling them costs** (`handled` on the hold): each note on its own household's piano, and each throw of its ball, feeds the hold a little. Learning which it is costs something, and nothing says so.
- Once per phrase or throw, only if they'd hear it (`REPLY_SOUND`, `ROLL_SOUND`), and never explained or rewarded. Taken when the moment comes, any time, since they're answers (`ANY_TIME` in `rhythm.ts`).
- **What it throws gathers** (`TOWARD_PLACE`): once it has noticed them, half of what it throws goes toward the room where it happened, so over a visit things end up on that side. Found, not watched.
- Later: a thing each for the lodger and the nurse's households, which have none yet, so for them nothing ever answers.

## Getting about

Every doorway of a room has to be reachable from every other with about 0.8 m to spare, not just the player's 0.6 m: sliding along a corner at 0.65 m felt like being stuck (2026-11-29). The kitchen broke this: the range's open oven door and the chopping block left 0.4 m on the left, so the block went against the back wall between the two doors and the table shrank to 1.2 by 1 m. The bedroom's dresser moved 0.35 m west for the sewing room door.

## The house's own case: the welfare check (2026-12-07)

The motel is a premises check, cleared room by room (maps.md). The house is what dispatch has always called it, a welfare check, and now it's on somebody: a caller asked after a named person at this address who hasn't answered the phone in a week (`welfare.ts`). Not on a first visit.

- **Who it's for**: one of the three households, any of them, by the case number (apart from the rolls that build the house, so the same case is the same house): "Ruth Harlan, and her boy", "an old man, Walter Harlan", a lodger, a live-in nurse. Said at the door after what they're there for, and kept in the case file. Said in the present tense, about people gone since the fifties and sixties. Which of the three it is says nothing about which is still there.
- **Their name, called out**: calling out has a fourth line in the house, "Harlan? Police. Are you all right?". If it's the ghost's own household, it may answer to the name, as it answers with its own things (`OWNS`). A spiteful one answers to any name, so an answer is a lean, not proof. A child hiding answers as themselves, not as them.
- **Who called it in** (radio, once, two minutes in): dispatch plays the call that sent them, and says where it came from. Which of three it was is the case number's (`Origin`), since the same turn every visit was the nearest thing to a set scare the house had (2026-12-07): **a neighbour**, Mrs somebody across the lane, an old voice, who rings about them every year and forgets they've been gone since their year, so asking gives the year that goes with the name; **a payphone** on the county road, no name, a flat voice that asked for them by call sign, which is anybody; or **the house's own number**, in their own voice or the ghost's copy of it with the slips the log's fakes have (`slipsFor`), from a line dead since the last of them was gone. The house's line is six in ten when the name is one of the ghost's own and two in ten otherwise, so it leans and doesn't prove. The report and the file say which it was.
- **No sign** (radio, once, after five rooms): they report nobody by that name. Dispatch has no number to call the caller back on. Said of one of the ghost's own, it's been told in its hearing that it isn't there: it's pushed (`NO_SIGN_STIRS`, through `Rhythm.provoke`), so the next minute is busier. Said of anybody else, nothing: which is itself something to go on.
- **Found** (its call, `Call.finds`): one of the ghost's calls in their voice may be that they've found the person, safe, up in the attic. The attic is nailed shut and nobody gets up there. Dispatch is relieved and closes the check. Striking the line opens it again.
- **The report**: a found call left standing closes the statement with the check closed on their word, the person in the attic, and the hatch nailed shut from above. A "no sign" says nobody by that name has lived there since the year they were gone. Asked who called, it says the call came from the house's own line.
