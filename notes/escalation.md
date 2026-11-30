# Escalation

## The hold

How far the house has got hold of the player, so that a visit builds instead of carrying on the same. Four stages: it could all be explained, it has noticed them, it's working against them, it has them. Never shown, and a stage once reached is never lost.

- **Moved by what they do, not by the clock**: what they notice, being where it happened, a frightened heart near it, keeping it from what it wants, doing as it says in dispatch's voice, catching its calls, taking back their own words, being found when it looks for them, and what earlier visits left standing. All three calls caught is all of it. Giving it what it wants takes up to a third off the first few, and what they do themselves counts in full.
- **Each stage waits for its moment** (`LULLS_BEFORE` in `hold.ts`, 2026-11-27): however fast it's earned, a stage is only taken as something builds, never in a lull, and with a lull gone by since the last. Played well and often, the last stage came too soon and the rest of the visit was all climax. Two lulls before the last stage was tried and dropped the same day: it held the climax back four or five minutes past being earned, and on a drowsy or short visit it often never came. Catching every call still brings the last stage on (`complete`) at the next build, without waiting out a lull. Simulated on these lengths, earned as fast as a good player earns it (all by 4.5 min), the last stage now comes at about 6 min (4.8 to 6.8), against 8 with two lulls; earned slowly, the lulls never hold it back.
- **Each stage** changes what it's drawn to (`byStage` on the action), and how aware of them it is when seen (see How aware of them it is). Ordinary things get rarer as it goes on, and it only shows itself whole, speaks as dispatch or breaks in from the second. From the second, too, it may take one more step after they stop walking (`echo`). The colour drains and the dark closes in, too slowly to see.
- **Getting used to it, and worn down** (`heart.ts`, 2026-11-27): the same sort of thing again counts for less, each time 0.8 of the last down to half (`USED_TO`, by the happening's kind), and one time of it is forgotten every minute and a half (`FORGETS`), so what hasn't happened in a while takes them by surprise again. Something new hits in full and the ghost's leaning to ways they've never had pays off in the heart too. Fright wears off 15% slower for each stage of the hold (`WEARS`): never used to the house itself. A curve that frightened less overall once they'd seen enough was turned down: calm is what the player's tools need (dispatch, the reading, the child), so it would have made the worst stage the easiest. Sightings, searches and what's done to them aren't by kind and stay in full.
- **Dispatch's doubt**: from the third stage they may want to hear a heart before they listen in, check the file or look up a room, but only while something in the player's name doesn't add up (`claim.level` above nothing: a call left standing, a line from an earlier visit, the ghost answering for them). It was a flat 60% on every ask, which felt like a tax on the tools needed most; now catching every call earns their trust, and missing one costs it (2026-11-27). The player has to stand still, be calm, and not have the ghost near, or there are two. What a frightened player needs is never kept from them: company, power, help with the door.
- **The last**: the lamps go, and the wind and rain. Then the house beats like a heart, from the room where it happened, in every lamp, and every door eases open. It's the player's own heart, so fear makes it faster and brighter. With the ghost in their room it's the ghost's, and wrong, in the same ways as on the tape. So what they learned from the tape tells them when they aren't alone. It stops while a tape is playing, so that the two aren't mixed up.
- **It gives away where**, by ear. That's meant: it costs getting that far, and the report still needs the call.
- **Leaving then**: the front door is held only while they're frightened, at most four times, and dispatch says so when asked. Calm, they can walk out.
- **After**: if a call was left standing, the house goes on beating behind them, and not with their heart.
- Not a scripted scare: it happens when they've brought it on, wherever they are, and some visits never get there. Bots that walked about for 12 minutes got there in about 4.5 minutes catching every call, 6.5 to 9 doing nothing in particular, or not at all.

Where: `src/hold.ts`, `Walkie.challenge`, `Room.setBeat`.

## When it leaves them alone

Bots that walked about got two notes a minute and something to see every minute, evenly, from the first seconds on. It was busy and not tense. Now it goes in lulls, builds and peaks (`rhythm.ts`), none of them the same length twice and any of them cut short: a lull may end all at once, and what builds may come to nothing.

- **It decides how ready, never what.** What's found later (a door changed, feet, a picture) goes on through lulls. A door eased or cracked open counts (`creep`, `crack`, 2026-11-27); a running tap doesn't, since it's heard. What's heard is rare in them. What's seen is nearly all in peaks, and before the first stage only what it does unaware of them, and less of that.
- **It also says where it tends to be** (`NEARS`, 2026-11-26): off somewhere in a lull, and coming to the rooms next to theirs as something builds, so that what's heard comes closer before anything's seen. In a lull it's also drawn to the rooms furthest from them (`FAR_DRIFT`, 2026-11-27), up to 2.6 times for the furthest, so that it can be come across standing at the far end of the house, sometimes behind them. Bots' worth of picks put it about 6.7 m off in a lull against 5.3 m as something builds.
- **Nothing was taken out.** What it has done lately it does less, except its own few ways of showing itself, which are meant to come back (What it keeps to, in sightings.md). A way they've never had, in any visit, is likelier to be one of those few, so new ones added to `ACTIONS` turn up by themselves.
- **Searches** come of it too: one is due some time after each stage is reached, with seven to fourteen seconds of nothing at all first. Going wrong at the reading brings one on at once, however many there have been. That's the only way one starts, apart from it hearing them where they hide (2026-11-27): it used to be one more thing it could decide on, without the silence. Nothing else breaks the silence, not an outburst at being called, a telephone's promise or its answer to a call. Through it, it keeps out of their room, since it can't start within 3.5 m of them; if it still can't start 6 s after (they came to it, dispatch is talking), it gives up and goes quiet again 25 to 45 s later. Waiting 45 s for the chance made a minute of nothing. The lull after a search starts when the search ends, so the quiet afterwards is all there.

Bots now get about one shown note a minute, a sighting every two to three minutes from the first stage on, and one or two searches by the tenth.

### Its pace (2026-11-29)

A door eased open 12 s in meant nothing: there was nothing yet to break. And what it did came evenly spaced, about every 6 to 12 s while something built, which read as a slot machine however well each thing was chosen.

- **The opening** (`OPENING` in `rhythm.ts`): 35 to 80 s of nothing of its own once they're in, two rolls averaged so mostly near the middle and never a time to count on. The house's own noises, the weather, dispatch, papers and signs carry it. Pushing it brings it on sooner, never under 25 s (`provoke`: noise it hears, slammed doors, calling out, being in its rooms or holding its thing). Its first build after keeps its distance (`nears` 1 at stage 0), so the first thing is off somewhere. Everything else waits too, the first call in their voice included (`tryTo` refuses, readiness is 0), and so do the doors on its way (`meetDoor`): meanwhile it goes through them as ghosts do, silently, since a handle tried 5 s in was the first thing of it all the same. Likewise in the hush before a search and while it's `quiet`. In the hush it doesn't come toward noise either: in their room the search couldn't start, and the silence came to nothing. Smoke checks the first 25 s (`quiet opening`).
- **Sparse first, then denser by what they do**: lulls are 1.45 times as long before it has noticed them, then 1.15, 0.9 and 0.75 by stage (`LULL_PACE`), and up to 40% shorter while they've been pushing it (`provoked`, fading over a minute). `tempo` (0.7 at first to 1.3 at the last stage, and more while provoked) sets how readily things run together and how close.
- **Episodes** (`EPISODE` in `ghost.ts`): as something builds, one thing may run on into one to three more, 2 to 5 s apart, then 10 to 24 s of nothing; alone, 7 to 16 s of nothing after. Both divided by `tempo`. The same amount, bunched, reads as something happening, and the gap as waiting for the next.
- Measured with `npm run pacing` (and `--before` for how it was): the first thing it does went from 3 to 12 s in to 41 to 84 s; written notes in the first three minutes from 2 to 6 a minute to 0 to 4; over ten minutes about as many notes in all, more of them within 8 s of each other (7 to 26 against 8 to 15).

## What it's doing, and answering them (2026-11-29)

Everything it did was one draw from forty-odd things every few seconds, with all its meaning (why it's here, its aim, its habits, its favourites) as odds on that draw. So it came out shuffled. Now some of it goes somewhere, and some of it answers. Never every time: it isn't theirs to command, and much of what happens in a house isn't about them.

**Threads** (`thread.ts`): a build may follow one, chosen as it starts, and it lasts until the next lull. About two thirds of what it does then is the thread's (`ON_THREAD`, `OFF_THREAD`); a fifth are dropped partway; a build may have none (`NONE`). Before it has noticed them it can only be going about its business.

| Thread | What it is | How it ends |
| --- | --- | --- |
| `business` | in its own rooms, rummaging, the tap, the piano, the lamp, the radio, its routine | caught at it, or not |
| `coming` | walks to their room along the real way, heard, stopping in each room on the way, now and then a door or a knock, then stands just outside their doorway | by what they're doing: door shut, the handle's tried (and can be held); watching the doorway, a peek or its shadow or a dash; turned away, a step or a whisper behind them; from the second stage, steps come in and stop short of them; or nothing (35%). After them up to three times if they move on, then it's lost them |
| `leading` | always from the next room on toward where it happened: a knock, a door eased, a bell, then its steps going away as they follow | there, something of it seen, or its own sound (sobbing, its thing tended, rummaging, a taunt), or nothing. Not followed, it calls once more, harder, and lets it be |
| `testing` | something small next door. Answered (they turn to it, go toward it, or make a noise), the same again from just outside their door | answered twice, as often as not nothing more; not answered, it's right behind them, unheard, and breathes or whispers |
| `keeping` | its aim (`alone`, `out`) insisted on: doors, lamps | as the aim does |

By why it's still here (`BY_HAUNTING`): grieving leads and goes about its business, unaware goes about its business and keeps them out, unfinished leads and comes, spiteful tests and comes. Its footsteps (`footsteps`) don't walk it off elsewhere while a thread has it going somewhere. The overlay (G) shows the thread; `Threads.trace` keeps what it did.

**Answers** (`answers.ts`), from the first stage, only when it's within 14 m and so could know, and it goes there unheard and does it from the far side:

- **Undone**: a door it opened that they shut (eased or cracked open again; then flung open, or a knock on it from the other side; then flung hard, or a last knock), a door it shut that they opened (shut again, shoved, slammed if it's nasty), a lamp it put out that they lit (out again, quicker, then it may let them have it), a lamp it lit that they put out (on again), a window it opened that they shut (open again once they're away from it). Willing about 35% (grieving) to 70% (spiteful) of the time, more worked up, and more for its own door; three times at most for one thing, then nothing for three minutes. One time in five it's another door near it instead. Each is noted in its own words ("I shut the study door. It came open again").
- **Their light on it**: their beam on where it's standing unseen for a third of a second, about half the time, at most every 45 s. A step back, heard, and it goes (grieving, unaware); a board creaks where it stays (unfinished); their flashlight dips (spiteful, which doesn't move).
- **Staring into the dark**: 2.5 s looking into a dark doorway 2 to 10 m off, and for 25 s it's 2.5 times as drawn to that room, and what's seen there or at that doorway is 1.8 times likelier. Paranoia paid off, sometimes.
- **Each new stage**: for 45 s the first thing it does is about them: their own words or what they threw back at them (`parrot`, `mimic`, `contrary`), or, failing those, it goes next door and, the next time they stop walking, its steps there go on two or three more and stop.

**Its own knock, its own door** (`Ghost.knockPattern`, `Ghost.itsDoor`): three to five knocks with one pause, the same every time this visit, in knocking, at their back, from the wall behind them, in answer to a call, in the threads. One of its favourite room's doors is its door: found from 5 m where others are from 3.5, counted 2 m nearer, and answered over more readily. Both chosen the first time they're wanted, in play.

**Two places at once** (`both`), from the third stage, once or twice a visit at most, never in a lull: two doors shoved shut together across the house, at least 7 m apart and from it, or its knock at both ends at once. Everything else it does is where it is, so the one time it isn't is what frightens. It's really at the near one, and that's all that moves it.

## What it learns of them

Something the player does the same way every time, it turns against them. It's the player's own doing, so no two visits are alike, and one who does nothing the same way twice gives it nothing.

| They | So |
| --- | --- |
| shut doors behind them, or leave them open | one they left so is the other way (`undo`) |
| keep lighting the same lamp, or light them as they go | that one won't come on, until they give up on it and leave (`deaden`) |
| stand in the same place, as when using the radio | bare feet just behind it, facing as they did, or facing them if there's a wall behind (`stand`) |
| keep going back to one room | it goes there oftener while they're out |
| keep curtains drawn | one they drew is open (`bare`) |
| shut windows | one is open again behind a drawn curtain, for them to come and shut (`veil`, then `behind`, or nothing) |
| throw things | now and then, when theirs has landed, something like it is thrown where they can't see, in another room or behind them, or their own thing if it landed there (`mimic`). Worked up, it may throw that back at them |
| stare it down when they see it, or ignore it | it shows itself less and is worked up, or comes bolder and holds their eye longer (`emboldened`, see sightings.md) |
| play its household's piano, or throw its household's ball | it answers, more personally by stage (`reply`, `roll`, see house.md) |

- **Only what it was near enough to notice** counts, and only what they do themselves.
- **Silent, and never in view**: found, not watched. The note says how they left it, which is always true, and is only written while they'd still be sure. Only the throwing is heard, since it's an answer, but it too starts out of sight, and it isn't done unless they'd hear it. Putting something down doesn't count as throwing.
- **The window is never noted** (`veil`): a note would give the trap away. The draft and the curtain moving are all there is, and often there's nobody behind it. One at a time, and it leaves that one alone for a while.
- From the second stage on, since it's having noticed them. Nothing says what it has learned.
- **The lamp comes back**, for the flashlight's reason. It comes on by itself behind them, except for a ghost that wants the dark. Anything else that lights it ends it, so getting the power on does.
- Not kept between visits.

Where: `src/habits.ts`, `lasts` on an omen.

## What it is after (2026-11-27)

Its mood used to say only how it did things. Now, from the first stage, it has an aim (`aims.ts`, `Purpose`): what it wants of them just now. The aim says what for (which door, which lamp, where it goes), and the mood how hard. It's a request, and what they do answers it.

| Aim | Comes of | Doors | Lamps |
| --- | --- | --- | --- |
| `alone` in its rooms (its favourite and where it happened) | grieving, unaware, fire, drowned, shut away | shut in their face as they make for one of its rooms, slammed once it insists | its room goes dark as they come in or look in |
| `out` | unaware (they're an intruder), killed; never for "left", which wants them to stay | theirs opened, and the one behind them slammed | theirs off, the hall's on |
| `noticed` | unfinished, grieving, vanished, left | eased open where they're looking | a dark room they can see into comes on |
| `dislodge` them from a spot they keep to | camping, always first | a door they watch through is shut | a lamp they watch by goes (`unsettle`) |
| `hurt` | worked up past 0.55, aggressive, from the second stage | slammed in front of them as they reach it | |

- **Chosen** by what happened and why it's still here (`BY_PAST`, `BY_HAUNTING`), thought over every 50 to 110 s, `dislodge` without a roll whenever they start camping, back on an old camp too (2026-11-27: it was a weighted roll, so often not first), and now and then when it's worked up enough to want to hurt them. It leans on the actions that serve it (`leans`) and goes where they're served (`draws`).
- **Going against it** (in its rooms, a minute with nothing noticed, still camping, away from the hall) works it up, and it insists more and more (`insistence`): its leans and draws grow, and doors are slammed rather than shut. **Doing as it wants** after it had to insist settles it (`SETTLES`). Nothing says which aim it has: the doors and lamps do.
- Doors used for an aim can be up to 6 m from it (`DOOR_REACH`), against 3.5 m otherwise, since it means it.
- `out` doesn't hold the front door before the last stage (2026-11-27): it wanted them gone, and holding it made the aim read as noise.
- Keeping still in a hiding place isn't camping: only standing about in the open counts, so hiding through a search doesn't bring on `dislodge` (2026-11-27).
- Being given what it wants settles it into a lull only when it isn't in one already: it used to start the lull over each time, and a "left" ghost given company often never built (2026-11-27).

### What it makes of how they go about

On top of the habits above, three ways of going about the house, each only as far as it was near enough to notice (`habits.ts`):

- **Camping** (`camp`): back at a spot they stood at before, 25 s in all, or 45 s at once. It wants them off it (`dislodge`): the lamp they watch by flickers and goes, a window behind them opens with its curtain drawn (so it's heard, and shutting it means turning their back on the house), or something knocks on the wall at their back (`unsettle`). Then, as they come back, by chance (`BAIT_WAYS`): nothing (30%); somebody standing in their spot, facing the way they faced (`usurp`, see sightings.md); somebody in the doorway they come back through; or, if it was the lamp, a breath right behind them as they switch it back on. It waits up to 75 s. Once it has stood in a spot, that spot isn't a camp any more. Lamps also fail by themselves (`Settling.failLamp`), so going back to the switch is never sure to be a trap. Meant to wear a safe spot down by the third time, not forbid it.
- **No spot that sees everything is safe** (2026-11-27): a corner with its back to the wall, every window and the door in view, in the dark, left it nothing to do, since every way above needed it in the room unseen or the lamp on. Now, from the room behind, it knocks or scratches on the other side of the wall at their back (`wallBehind`); a nasty enough one takes their flashlight while they sit in the dark (`TAKES_LIGHT`); and camping draws it to the rooms next door and leans it to `lure`, `call` and `flashlight`, so it calls them away rather than only pushing. A spot it has moved them off before is one it's watching: each time it's taken for a camp in half the time again, and they're likelier to find someone standing in it when they come back (`moved` on the spot). No rule says what comes when: it's all by chance and by temperament.
- **Running** (`runs`): 15 s of running, and 30% of their moving about. A door they're running for may be shut or slammed in front of them, whatever its aim.
- **Going to see** (`investigates`): at least three times, and half the times something was heard from another room, they went there within 15 s. Then for 12 s after they get there it's 2.5 times likelier to show itself (`LURED`): its sounds are bait.
- Hiding was already learned (below).

## When it looks for them

It otherwise always knows where the player is. Worked up, from the first stage of the hold and at most four times a visit (one more for each quarter of an hour they stay), it loses them and goes to find them (`search`). The extra ones come by the schedule too, silence first. It's the danger that comes of a moment, and the reason light isn't always a comfort.

- **How it's known**: it goes quiet outside, the lamps stutter (their flashlight, where no lamp's on), and steps go from room to room, opening doors and stopping to breathe. Never announced, and the note comes afterwards.
- **Its breathing** (2026-11-30): each time it stops it breathes in and out twice running, the first 1.5 s in (was once, 2 s in), and only then starts holding still to listen for 3.5 to 7.5 s between breaths. A stop is 3.4 to 5.8 s, so there was one breath to a stop, which said somebody was there and not that it was staying. It's heard in their room or through an open doorway; a wall takes nearly all of it, and that's left so: steps say it's coming, breath says it's in here.
- **The signs before it** (`omen.ts`, 2026-11-29): a player who'd had several thought searches were jump scares out of nowhere, since a silence in this house is nothing special. Now the silence comes with signs in the way it goes by: lamps all sinking together and bulbs ticking (light), a click of its tongue and one long breath in, not far off (sound), their own heart coming up and the radio's hiss swelling with it (heart). How plain they are goes by its aggression and how worked up it is, with a share of chance, so a grieving one may give one sign and a spiteful one two plain ones; three times in ten one of another sense's comes too, so no sign is proof of which it is. The first search ever is never faint.
  - **Made plain enough to have** (2026-11-30): played several times over, the only search hidden from in time was the one dispatch called. Four things were wrong, and each is put right. The silence itself was one sense's sign, so for the other two the quiet was a lull like any other: now every silence, real or false, takes the outside and the house's own sounds. The light signs only worked lamps that were on, and the house starts dark, so one that goes by light gave nothing at all to somebody on their flashlight: now the flashlight sinks and ticks where no lamp's on, and gutters as the search starts. The faintest signs were under what anybody notices (lamps to 94%, a heart at a quarter strength): none is shown fainter than 0.35, and how many come still goes by what was rolled. And the breath in came from where it stood, rooms off, where walls took all of it: it and the click come from toward it, at most 3 m off.
  - The silence is 3 to 4.5 s instead of 7 to 14 one time in eight.
  - **Silences that come to nothing**: once they've had a search, ever, 14% of the lulls after something built have the same silence and signs, 6 to 12 s, and nothing follows. It was listening. So signs can be learned, but never as a timer.
  - **Dispatch says it until it's been understood**: on the first search, 1.4 s into the silence, low and slow, "Twelve. Go dark. Don't move." If it finds them that visit, once more when they come around. Said once ever, it was gone by the visits where it would have meant something, so now it's said at the first real silence of every visit ("Go dark, Twelve. Don't move.") until one has looked for them and gone away again with them still in the house (`passed` in `searchTaught`). Never at a false silence. Nothing else is ever explained.
- **A moment to act** (2026-11-29): however much they give away, it takes 2.6 to 4 s (rolled each search) to be sure, where under a lamp with the beam on it was under a second. When it's nearly sure (0.45), that shows 85% of the time in what it goes by, more or less plainly: the lamp by them buzzes or their beam gutters, its steps stop and it clicks its tongue, or their own heart is suddenly loud. Shown again only once it's fallen to half that.
- **It walks each room** (2026-11-29): having stood and listened, it creeps to one or two places in the room, then listens again. With them in the open there, each place is likelier near them (up to 70%, more the surer it is). Close in the open, in its sight, now counts (1.8 m, fastest at the nearest), so standing still in a dark corner is a gamble: before it was as safe as a wardrobe, which made hiding worthless. Furniture between them and it still hides them.
- **What gives them away**: a lamp or the flashlight where it can see them, moving about, and a pounding heart near it. One of the three counts for far more than the others (`Ghost.sense`), and it shows in how it goes about it: one that goes by light has lamps glare as it comes, one that goes by sound clicks its tongue and listens, and one that goes by the heart beats in time with theirs. So where light calms them, it may also show them.
- **What they can do**: put the light out, stand still and be calm. Leave before it comes in: it goes first to the room they were in when it went quiet (`hushedIn`, 2026-11-27), so the silence is a warning worth taking, where before it went straight to wherever they'd got to. Or throw something, and it goes to look at that.
- **Dispatch can't help without giving them away**: the speaker is a noise like any other.
- **Found costs time** (`lostTime.ts`): they go under, and come around on the floor of another room, as often as not the one where it happened, with 9 to 17 minutes gone off the clock. Meanwhile it had their radio, and they hear it make one of its calls, or answer for them if it has none left. It used to cost only their heart, which nobody could see.
  - **Each time is worse.** The second, they come around where it happened with their flashlight dead, every lamp out, their radio off and something breathing behind them. The third, they come around as far from the door as can be, and it's signing off as them already.
- **Found**: the light goes, and as it stutters back it's right in front of them, arms out, with red eyes. Three times in ten they hear it run at them first. Otherwise it's silent, since the steps gave it away when they always came. It learns a lot of their heart. With sightings at 0 it's only a breath at their ear.
- **Where it looks**: room to room from where it lost them. The room they keep going back to (`habits.haunt`) is where it tries first when that's next door (`TRIES_HAUNT`), so a player who always retreats to the same room is learned. A search ends at its time limit even if noises keep sending it on.
- **Not found**: it settles down, as it does after finding them, and walks off. Going outside ends it the same way.
- The rest of the time, too, it's likelier to come where they're giving themselves away like that, and less likely where they aren't.

Where: `src/search.ts`, `src/omen.ts`, the silences in `src/rhythm.ts`. `node scripts/search.mjs [lit|dark|hidden]` brings one on and prints how sure it got, second by second, and why.

### Crouching

C, pressed and not held: Ctrl with W closes the page. About half as fast as walking, and half as loud to a search. There's no running crouched (2026-11-26): the run key stands them up, and crouching stops a run. Walking and crouching were made 10% slower then, and running 20%, and walking 5% more after that. It's for being quiet and not for cover: hardly any furniture is high enough to come between them and it, and the body stays as tall, so nothing can be crawled under. It comes down to them when it finds them. Where they hide has its own height, and they come out as they went in. Coming around on the floor, they stand up.

### Hiding

While they hide, it gets to be them. Hiding means keeping their voice and their heart from everyone, and that's all there is to tell them from it by. It's what the Unit 12 before was doing while it called in all night, though nobody says so.

- **Three places**: in the wardrobe, under the bed, and among the coats in the hallway. Each shows something different: slats, a strip of floor (it has no feet, so it's mostly heard), and the hallway's doors. Being in reach of everything would make it a crouch button.
- **The radio goes off as they get in** (2026-11-29), as if they'd pressed R, and stays in hand showing it's off, so the choice they make is switching it back on (R). On, dispatch doesn't hear them moving and asks after them out loud, in there. In the silence of a search that carries, and it comes to look right there. Forgetting to switch it off was the scare before, but it lost players the hiding they'd chosen for a key they hadn't learned; what it costs to be off, below, is the better fear.
- **Off, it answers for them**: dispatch asks, they can't hear it, and from somewhere in the house they hear their own voice say they're fine. Sometimes it says where they are, and comes. Its calls to the log and its signing off are said out loud in the house as well, so those are still always heard.
- **So hiding can lose the visit, slowly**: each answer, and time spent silent, count toward leaving as them (`Claim`), and two answers count as a call left standing. Switched on again, dispatch lets on that they were just talking, and saying it wasn't them, and proving it, takes all of that back.
- **Breath**: heard all the time while hidden, louder frightened, and held with Space. 15 seconds calm, 6 at worst. Run out and they gasp, which it hears. Toward the end of a breath the heart goes too. There's no meter: it's the breath, the heart and the edges closing in.
- **It looks in places, theirs or not**. The first time in one it's fair even breathing. The second, they have to hold their breath. The third, it finds them. Now and then it sits down on the bed instead, and stays.
- **Short is cheap, long isn't** (2026-11-29): the first 20 s hidden with the radio off cost nothing toward leaving as them; after that silence counts 2.5 times as much, and an answer given for them after 40 s hidden counts one and a half. Stayed 40 s or more, it learns the place wherever it was; 90 s or more, twice over. Slipping in, watching, and slipping out is the good use of it.
- **It only learns of one once they've left it**, and only if it was near, or they stayed long. After two, it may be in there already when they go to hide (`wait`), or be one of the coats. Never for players who want to be warned. It does nothing else while it waits, so only for 30 s, and not once they're 10 m off (2026-11-27: 75 s was a minute of nothing).
- **"All clear, come out"** (`lure`): as dispatch, and with the radio off too. It's right outside.
- **Watching it** (`alone`): with somebody hidden and no light of theirs on, it goes to where it happened, by itself, and stands there with its head down, clear of the furniture and walked to straight from the doorway (2026-11-27: it used to walk through things and could end inside one). Seen going there by a lamp that's on, that's where, and telling dispatch establishes it as a caught call does. That's the one note that says where, and it's earned. Any noise, light or coming out, and it looks back. Noticed within about ten seconds of hiding, so that hiding isn't waiting.
- **What it does when it thinks it's alone** (2026-11-29): standing where it happened, with somebody hidden and calm, it may whisper to itself (60%, once a vigil), in its own whisper and not their voice: why it's still here (`UNGUARDED` in `vigil.ts`), or a third of the time what happened (`HAPPENED`). Noted if heard. The child, if they're hidden in the same room and it's well off, whispers across once, and says where it goes when it's quiet.
- **The first vigil ever** starts right outside where they're hidden, with a breath, so that it plainly went somewhere. If a vigil goes by unseen, the case file says once ever, in their hand: "Where does it go when it thinks nobody's here?"
- **No way to die**, and hiding is never needed: being found costs them their heart, and time.

Where: `src/hide.ts`, `src/vigil.ts`, `src/claim.ts` (`wentSilent`), `habits.hid`, `whisperToHidden` in `src/child.ts`, `Walkie.switchPower`, `Walkie.updateOff`, `hiddenExposure` in `src/search.ts`, `#hide` in `index.html`.

Later, once it's been played: shower curtain, under the sheet, behind a window curtain, under the desk; tally marks inside from whoever hid there before, which are the player's own if they left calls standing; more that it does alone.
