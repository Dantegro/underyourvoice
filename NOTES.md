# Game notes

Decisions, ideas and future work. Direction: dynamic and interactive, no fixed story and no predetermined scare sequences.

The title is **Under Your Voice**. Nobody has checked yet whether it's taken.

## Keep

- **Witness notes** (bottom left): a great touch, so keep them. Each has several wordings, and only claims what the player could really have noticed. What nobody needs telling they saw (a figure, a door slammed right by them) goes on file and isn't shown (`isPlain`, `PLAIN`).
- **Flashlight recovery**: after "My flashlight died" it comes back by itself in 2-5 seconds. Intended, because losing it for good would be annoying.
- **Arriving**: the player starts outside and can't open the front door until dispatch's opening call and mic check are over. The text may still be up. E hurries the opening words, though not the mic check. Once the door's unlocked, dispatch says what they're there for: who's in the house. The ghost's grace period (12 seconds) and the report's times start when they step in.
- **Jump scare warnings**: an option in the menu, off by default. Before the ghost shows itself it holds still through a 3 second countdown, and its sting is half as loud. Only for the figure, inside or at a window. It may not be able to appear once the countdown ends, so a warning can come to nothing.
- **Front door**: shuts behind the player, so that leaving always means using it and an angry ghost can still hold it. That's for the rules, not a scare.
- **Room names**: each shows at the top of the screen on the first visit, since the log says where. The hallway's waits until they come back to it from another room, because it's where they come in.

## What there is to do

Added on 2026-11-25, after a review as a first-time player: nothing said what the game was, and somebody who looked around and left had missed all of it.

- **The question**: is anybody alive in there, and what's using your voice? Said at the door in two sentences, and kept in the case file (Tab), which the house goes on behind and which says what there is to do now. From the third stage there's now and then a line in it that they never wrote.
- **Teaching the log** (`lesson.ts`): until somebody has caught a call once, ever, dispatch doesn't wait to be asked. They read the log back soon after the first call, which comes sooner too, with a heart under every line, and play two again if it was let by. After that, hearts have to be asked for. Somebody who wants to leave before any of it is asked once to stay. After a first catch it's as it was: routine until there's cause.
- **Hints** (`hints.ts`): each key once ever, when it first matters, small in the corner.
- **Papers** (`papers.ts`, `finds.ts`): 12 or so in all, where there were 25, and only the best sort of each: who, what and the two together for both of those it happened to, a letter from whom nothing happened to, a photograph, and two pages of the 12 before's. Which of the two is still there they never say. That's still the seep, the wants, the calls and the vigil.
  - In the photograph somebody who isn't one of them is nearer each time it's looked at. From the third stage, something read again may have a line more on it. Both were kept from being noted.
  - A notebook page is the 12 before's, or what the player really let stand, in their own hand.
- **The verdict**: out by the car, dispatch asks one thing: is anybody alive in there? Not at all, if the child's in the car. "I can't say" sends nobody in. The right answer about somebody living saves them without bringing them out. The quiz about who, what and where that came after it went: the reading is how that's proven.
- **The reading** (`reading.ts`): the way to end it, and the proof of having worked it out. Dispatch says how, once something's been caught: something of theirs, in the room it happened in. From then on it can be asked for in any room with either keepsake. In the wrong room, or with the other household's thing, it starts, goes wrong, says which of the two was wrong, and brings on a search. It comes to listen and is nearer with each line. They have to stay in the room, and not hide: it won't start from a hiding place, and hiding during it breaks it off, and dispatch won't read over a pounding heart. Then it's gone, the house lets go, the lamps come on and it's morning. If there's a child still in there, that's when dispatch can hear it.
- **Endings** (`endings.ts`): laid to rest, brought out, second car, closed, left open, sent for nobody, signed, left behind, two came out, signed off. Each visit that ends is kept in the record on the title. The page is short and ends on one line.
- **How it takes to you**: drowsy, awake or wide awake, a setting. It scales how often the ghost acts, how fast the hold grows and how readily it looks for them.

### Who's in the house

Everything that was heard was the ghost, so there was nothing to doubt. Now there may be somebody alive as well, and what tells them apart is what always told the ghost from the player: a heart.

- **Rolled, never announced** (`occupants.ts`): always the ghost, and 38% of visits a child as well. It comes of the case number alone, so a case is always the same house. The first ever is the ghost's alone. Empty houses and houses with only a child were tried and cut: a night with no ghost in it was a let-down. So was the setting that asked for one kind, which gave the answer away.
- **The child** (`child.ts`): hides in the places to hide or under a sheet, is heard, runs when the ghost's near, and is never seen whole. They keep behind whoever leads them. They breathe, their feet can be heard, they talk unevenly, they're warm, and dispatch, or the recorder, can hear their heart. Too frightened to answer, with it close, they whisper at the player to be quiet: only sniffing, every time, sounded like nobody was there.
  - **Only ever pieces of them.** With nothing to see at all it looked unfinished. The sheet over them, or the coats, go in and out with their breath, stop when they hold it, and jump when they're touched. Running, a dark shape goes through a doorway (`runner.ts`), half a second at most, and never near or in light. Led, there's a hand on the player's sleeve (`grip.ts`), which shakes and pulls.
  - They won't come out for a voice, since the ghost does voices. They ask to hear a heart: near, still and not frightened. It's what dispatch asks of the player, the other way around.
  - Leading them they can be lost: by running, by hiding, by spinning round, or by it showing itself. They add to what gives the player away.
  - They only speak of "it" where it is, so what they say is evidence.
  - A door the ghost is holding shut stops them too: they try the handle every second or two until it gives.
- **The hand** (`leading.ts`): where it has answered as somebody alive, the ghost may come as them, and take hold of the player's coat in the same words. It never asks for a heart, makes no step, its hand keeps perfectly still, it can keep up with anyone running or spinning round, and it makes the radio crackle. Spun round on, it's still holding and there's nobody there, which is noted. At the front door dispatch counts hearts, with the radio on: "I've got your heart. Where's theirs?" Found out, its fingers get longer. It lets go if it's told to stay. Walked out of the door, it comes too.
- **Settling** (`settling.ts`): boards, pipes, rats and the frame ticking in a wall as it cools, now and then, so that not every sound is the ghost's. In wind, a shut window rattles in its frame, each in its own voice (2026-11-26).

Left out on purpose: money and replacing gear (a light lost for good would be annoying), any fight that can be won, and people who are easily seen. No gun so far. One would have to cost more than it's worth.

Needs playing: whether finding a heart under a sheet is tense, whether the hand on the sleeve looks right, how fast is too fast to turn, whether the child's easy enough to find, how often the ghost should come as them, and how the voice sounds.

Needs playing: whether the reading frightens, whether the papers are fair and not too many, and how often being found should happen.

### Things to try

Added on 2026-11-25: there was plenty to take in and little to try. Which of the two is still there had to be waited for. Now there are ways of putting it to the house, and none of them is proof.

- **One hand**: no inventory. The recorder is on the chest in the hallway, as the 12 before left it, and is carried like anything else. Q uses what's in hand, and only says so when it would do something. The ghost can throw it.
- **Keepsakes** (`keepsakes.ts`, `tend`): one small thing of each of the two, in rooms where neither happened. Put down and left, its own may be turned to face where it happened, moved that way, or carried there. The other's is moved anywhere, seldom, or thrown. Only what the player put down is touched, and only unseen.
  - Carrying its own costs: it comes to where they are, gets worked up, and finds them sooner. Leaving it somewhere helps: it draws the ghost, a search stops longer at it, and where it happened it settles.
  - The reading needs it, so the last of a visit is carrying it through the house.
- **Recorder** (`recorder.ts`): put down or dropped it runs, thrown it doesn't. It keeps every sound made near it, as it was, with the gaps left out. No more than a third of a tape is the player's own heart and feet. It also hears what nobody can: bare feet that make no sound, breath, and hearts. Left alone with it the ghost may speak, oftener with something of somebody's beside the recorder, or where it happened. Beside its own, what it says is mostly about who it was. Once, from the third stage, a tape goes on after its end.
  - A new sound is only recorded if it's in `TAPED` in `audio.ts`, and its place has to come first.
- **Calling out** (`calling.ts`, `parrot`): V. Three things an officer would say: is anybody there, come out, stay where you are. It was a list of questions with one knock for yes and two for no, which was every other ghost game's spirit box, and asked for the answers outright. Nothing is asked of the ghost now. It may knock, come nearer, lose patience, or answer as somebody alive would, and it calls the same words back in the player's voice from another room. After that a child has heard them too, and says so.
- **The camera and the thread** were the player's, and went: they're every ghost hunter's, and led away from the voice. What the ghost did with the camera stayed: the last 12's camera, which nobody can use, goes off by itself (`snap`, `flashCamera.ts`): where they can see in, somebody's standing by it for as long as the flash lasts.

Nothing found out in any of these ways establishes anything. It's for the reading.

Needs playing: how soon `tend` gives its own away, how loud the tapes are, and whether carrying one thing is a nuisance.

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

During the visit the ghost leaves more of them (`print`): hands and scratches, only in rooms the player isn't in, and never noted.

Planned: **two sets of footprints in the rain**. On wet visits the player tracks muddy bootprints in from the yard, which dry as the visit goes on. From the second stage, now and then, bare prints walk inside theirs, the same stride, for a room or two. Never noted. Likely the `SIGNS` footprint decals.

### More that it does, and that the house does

- **The telephone** (`phone`, `telephone.ts`): off the hook, on a line cut off years ago. Answered, it's their own voice, with a note they haven't made yet and a time a few minutes off. When that comes, the ghost does it if it can. Or it's the house reporting a police officer.
- **Writing** (`scrawl`): something they noted or it called in, word for word, on a wall of a room they weren't in. From the third stage.
- **In the attic** (`overhead.ts`): whoever is up there walks to where the player is, overhead, and stops a step after they do. From the second stage. It has a place of its own, and it isn't the ghost. Noted once.

## The house

Nine or ten rooms most visits, now and then eleven or twelve. Twelve every time was too much to learn and to draw. Eight are always there; the utility, dining, spare and sewing rooms along the back each come and go (`LAYOUTS`), and where one's missing there's yard. There's always a loop, so that it can come from either way. From the front door there's one line of sight, past the stairs, to a window at the far end. `?rooms=9` to `12` picks in dev.

- **One floor and an attic.** It used to have two floors outside and one inside. The stairs now go up to the attic's hatch, which is padlocked and nailed, and nobody gets up there. Seen from the hall they're only a wall: what they are shows from beyond them, looking back.
- **Attic** (`attic.ts`): the window in the gable over the front door. Not quite every other visit there's a light in it from the yard, with somebody at the glass, out once it's been looked at for a moment or they're under it. It comes on behind their back. Seen again on the way out, always if a call was left standing. Never noted, and it isn't the ghost. With sightings at 0 there's only the light.
- **Bells** (`bells.ts`, `ring`): a board in the passage, one for each room and one with its name scratched out. The ghost rings the one for the room it's in, so whoever gets there while it still swings knows where it was. In the last two stages it may be the one for no room. From the first stage of the hold.
- **The plan** in the study is short of a room: one of the two that something happened in, as often the one that's over.
- **In the file** there's one more entry about the house. About the same house every visit, whatever happened in it.
- Furniture is meant to be mistaken for people, or to have been left by them: the forms, the sheets, the chairs facing the wall, the doll at the head of the table.

Where: `src/house.ts`, `src/furnish.ts`, `src/fittings.ts`, `src/exterior.ts`.

## What happened in the house

Every visit makes up a past: who lived there, what happened, in which room and what year. It's a setting and not a plot. There's no sequence to it, and the player can leave without finding any of it. The ghost is rolled first, and a past that suits its temperament is likelier.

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

The room it happened in is the ghost's favorite one time in two, and otherwise one close by. When it isn't, the other thing happened there half the time, so a busy room isn't proof of either. Dispatch's file and the written notes never say where; they're never hung in either room. The player's own do only if they've watched it go there. Only the traces and the ghost's own calls show it. The final report tells it all, and that the other is over, only if every call was caught.

What's true of one household only (crib, small shoes, drawings on the fridge) isn't part of the fixed decoration. Facts and wording are in `src/past.ts`, what they leave behind in `src/traces.ts`, and what grows in `src/seep.ts`.

### What it wants

The past used to choose the props and the lines only, so a drowning haunted like a fire. Now the ghost wants something because of it, and the temperament is how it goes about it.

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

## The hold

How far the house has got hold of the player, so that a visit builds instead of carrying on the same. Four stages: it could all be explained, it has noticed them, it's working against them, it has them. Never shown, and a stage once reached is never lost.

- **Moved by what they do, not by the clock**: what they notice, being where it happened, a frightened heart near it, keeping it from what it wants, doing as it says in dispatch's voice, catching its calls, taking back their own words, being found when it looks for them, and what earlier visits left standing. All three calls caught is all of it. Giving it what it wants takes up to a third off the first few, and what they do themselves counts in full.
- **Each stage** changes what it's drawn to (`byStage` on the action), and how aware of them it is when seen (see How aware of them it is). Ordinary things get rarer as it goes on, and it only shows itself whole, speaks as dispatch or breaks in from the second. From the second, too, it may take one more step after they stop walking (`echo`). The colour drains and the dark closes in, too slowly to see.
- **Dispatch's doubt**: from the third stage they may want to hear a heart before they listen in, check the file or look up a room. The player has to stand still, be calm, and not have the ghost near, or there are two. What a frightened player needs is never kept from them: company, power, help with the door.
- **The last**: the lamps go, and the wind and rain. Then the house beats like a heart, from the room where it happened, in every lamp, and every door eases open. It's the player's own heart, so fear makes it faster and brighter. With the ghost in their room it's the ghost's, and wrong, in the same ways as on the tape. So what they learned from the tape tells them when they aren't alone. It stops while a tape is playing, so that the two aren't mixed up.
- **It gives away where**, by ear. That's meant: it costs getting that far, and the report still needs the call.
- **Leaving then**: the front door is held only while they're frightened, at most four times, and dispatch says so when asked. Calm, they can walk out.
- **After**: if a call was left standing, the house goes on beating behind them, and not with their heart.
- Not a scripted scare: it happens when they've brought it on, wherever they are, and some visits never get there. Bots that walked about for 12 minutes got there in about 4.5 minutes catching every call, 6.5 to 9 doing nothing in particular, or not at all.

Where: `src/hold.ts`, `Walkie.challenge`, `Room.setBeat`.

## When it leaves them alone

Bots that walked about got two notes a minute and something to see every minute, evenly, from the first seconds on. It was busy and not tense. Now it goes in lulls, builds and peaks (`rhythm.ts`), none of them the same length twice and any of them cut short: a lull may end all at once, and what builds may come to nothing.

- **It decides how ready, never what.** What's found later (a door changed, feet, a picture) goes on through lulls. What's heard is rare in them. What's seen is nearly all in peaks, and before the first stage only what it does unaware of them, and less of that.
- **It also says where it tends to be** (`NEARS`, 2026-11-26): off somewhere in a lull, and coming to the rooms next to theirs as something builds, so that what's heard comes closer before anything's seen.
- **Nothing was taken out.** What it has done lately it does less, and a way of showing itself they've never had, in any visit, comes sooner. So new ones added to `ACTIONS` turn up by themselves.
- **Searches** come of it too: one is due some time after each stage is reached, with seven to fourteen seconds of nothing at all first. Going wrong at the reading brings one on at once, however many there have been.

Bots now get about one shown note a minute, a sighting every two to three minutes from the first stage on, and one or two searches by the tenth. Needs playing: whether the lulls are too long.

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

- **Only what it was near enough to notice** counts, and only what they do themselves.
- **Silent, and never in view**: found, not watched. The note says how they left it, which is always true, and is only written while they'd still be sure. Only the throwing is heard, since it's an answer, but it too starts out of sight, and it isn't done unless they'd hear it. Putting something down doesn't count as throwing.
- **The window is never noted** (`veil`): a note would give the trap away. The draft and the curtain moving are all there is, and often there's nobody behind it. One at a time, and it leaves that one alone for a while.
- From the second stage on, since it's having noticed them. Nothing says what it has learned.
- **The lamp comes back**, for the flashlight's reason. It comes on by itself behind them, except for a ghost that wants the dark. Anything else that lights it ends it, so getting the power on does.
- Not kept between visits.

Where: `src/habits.ts`, `lasts` on an omen.

## When it looks for them

It otherwise always knows where the player is. Worked up, from the first stage of the hold and at most four times a visit (one more for each quarter of an hour they stay), it loses them and goes to find them (`search`). The extra ones come by the schedule too, silence first. It's the danger that comes of a moment, and the reason light isn't always a comfort.

- **How it's known**: it goes quiet outside, the lamps stutter, and steps go from room to room, opening doors and stopping to breathe. Never announced, and the note comes afterwards.
- **What gives them away**: a lamp or the flashlight where it can see them, moving about, and a pounding heart near it. One of the three counts for far more than the others (`Ghost.sense`), and it shows in how it goes about it: one that goes by light has lamps glare as it comes, one that goes by sound clicks its tongue and listens, and one that goes by the heart beats in time with theirs. So where light calms them, it may also show them.
- **What they can do**: put the light out, stand still and be calm. Leave before it comes in. Or throw something, and it goes to look at that.
- **Dispatch can't help without giving them away**: the speaker is a noise like any other.
- **Found costs time** (`lostTime.ts`): they go under, and come around on the floor of another room, as often as not the one where it happened, with 9 to 17 minutes gone off the clock. Meanwhile it had their radio, and they hear it make one of its calls, or answer for them if it has none left. It used to cost only their heart, which nobody could see.
  - **Each time is worse.** The second, they come around where it happened with their flashlight dead, every lamp out, their radio off and something breathing behind them. The third, they come around as far from the door as can be, and it's signing off as them already.
- **Found**: the light goes, and as it stutters back it's right in front of them, arms out, with red eyes. Three times in ten they hear it run at them first. Otherwise it's silent, since the steps gave it away when they always came. It learns a lot of their heart. Warned players get the countdown, and with sightings at 0 it's only a breath at their ear.
- **Not found**: it settles down, as it does after finding them.
- The rest of the time, too, it's likelier to come where they're giving themselves away like that, and less likely where they aren't.

Where: `src/search.ts`. How often, and how hard it is to hide, needs tuning by playing.

### Crouching

C, pressed and not held: Ctrl with W closes the page. About half as fast as walking, and half as loud to a search. There's no running crouched (2026-11-26): the run key stands them up, and crouching stops a run. Walking and crouching were made 10% slower then, and running 20%, and walking 5% more after that. It's for being quiet and not for cover: hardly any furniture is high enough to come between them and it, and the body stays as tall, so nothing can be crawled under. It comes down to them when it finds them. Where they hide has its own height, and they come out as they went in. Coming around on the floor, they stand up.

Needs playing: the speeds, and how quiet it is.

### Hiding

While they hide, it gets to be them. Hiding means keeping their voice and their heart from everyone, and that's all there is to tell them from it by. It's what the Unit 12 before was doing while it called in all night, though nobody says so.

- **Three places**: in the wardrobe, under the bed, and among the coats in the hallway. Each shows something different: slats, a strip of floor (it has no feet, so it's mostly heard), and the hallway's doors. Being in reach of everything would make it a crouch button.
- **The radio is theirs to switch off** (R). On, dispatch doesn't hear them moving and asks after them out loud, in there. In the silence of a search that carries, and it comes to look right there. Forgetting is the scare.
- **Off, it answers for them**: dispatch asks, they can't hear it, and from somewhere in the house they hear their own voice say they're fine. Sometimes it says where they are, and comes. Its calls to the log and its signing off are said out loud in the house as well, so those are still always heard.
- **So hiding can lose the visit, slowly**: each answer, and time spent silent, count toward leaving as them (`Claim`), and two answers count as a call left standing. Switched on again, dispatch lets on that they were just talking, and saying it wasn't them, and proving it, takes all of that back.
- **Breath**: heard all the time while hidden, louder frightened, and held with Space. 15 seconds calm, 6 at worst. Run out and they gasp, which it hears. Toward the end of a breath the heart goes too. There's no meter: it's the breath, the heart and the edges closing in.
- **It looks in places, theirs or not**. The first time in one it's fair even breathing. The second, they have to hold their breath. The third, it finds them. Now and then it sits down on the bed instead, and stays.
- **It only learns of one once they've left it**, and only if it was near. After two, it may be in there already when they go to hide (`wait`), or be one of the coats. Never for players who want to be warned.
- **"All clear, come out"** (`lure`): as dispatch, and with the radio off too. It's right outside.
- **Watching it** (`alone`): with somebody hidden and no light of theirs on, it goes to where it happened, by itself, and stands there with its head down. Seen going there by a lamp that's on, that's where, and telling dispatch establishes it as a caught call does. That's the one note that says where, and it's earned. Any noise, light or coming out, and it looks back. Noticed within about ten seconds of hiding, so that hiding isn't waiting.
- **No way to die**, and hiding is never needed: being found costs them their heart, and time.

Where: `src/hide.ts`, `src/vigil.ts`, `Walkie.switchPower`, `Walkie.updateOff`, `hiddenExposure` in `src/search.ts`, `#hide` in `index.html`.

Later, once it's been played: shower curtain, under the sheet, behind a window curtain, under the desk; tally marks inside from whoever hid there before, which are the player's own if they left calls standing; more that it does alone.

## The log

Dispatch keeps a log of the visit and plays it back when asked, and once more at the end: the player walks out, the front door shuts for good, and they hear what's left of it. Some of it isn't theirs: during the visit the ghost called dispatch in their voice. T stops dispatch mid-line and disowns it. There's no form, no list of ghosts and no clues to tick off, because other games have those. What's tested is whether the player trusts what's said in their name.

- **Its calls** are an action like any other (`call`), up to three in a visit, likelier when it's agitated and when the player is where it happened. The player hears only their radio keying itself and, mostly, dispatch answering something they never said. They can deny it, and dispatch won't believe them.
- **Each call** hides one piece of the past (who, what, where) behind something that could pass for a note. Disowning it makes dispatch read out the rest, in the ghost's words, and the light comes on where the call was made. So staying longer, and going where it's worst, is how the truth gets told.
- **The tape**: the time and place in dispatch's voice, and then the line in the officer's, out loud (`tapeVoice`). What tells them apart is what was said, where from, and how: the officer breathes in first and talks unevenly, the more so frightened, and the ghost says everything at the one speed without a breath. A heart under every line made it a solved test once learned. Now dispatch can take the voice off one line each time (1), and then there's their heart, or nothing. The ghost learns a little of it from that. Once it's been caught it puts a heart on its next ones, but gets its rhythm wrong in one of several ways, so that it can't be learned once and for all. It's a step closer once it's working against them. The light on the radio beats along, for players who can't hear it. The player's real heartbeat is silent meanwhile, so the two aren't mixed up.
- **Not a memory test**: memory alone was too hard after a busy visit. Only a few of the player's lines are played, one of each kind first and those that stood out most. Each says when and from where, because places are far easier to remember than sounds. When the radio keys itself, that can be noted like anything else, so the log may hold the player's own word against it.
- **Time**: the radio has the only clock that works, on its screen. Notes show the time as they're written. The clocks in the house are stopped.
- **Fair**: notes on screen during play are always the player's, so every line of theirs was shown once. Most of the ghost's lines are worded exactly as a note would be: something it really did that the player missed, or now and then a note of theirs again. Before, the fakes had wordings of their own, which repeat players would have learned. A line like that is always from a room the player wasn't in around then, checked again when it's first played, and the player's own lines from about that time are likelier to be played with it. Where no such room is left it uses wording that no note ever has (`src/testimony.ts`).
- **During the visit** they can ask for it as often as they like, a minute apart so that the ghost has time to call in, but only for what's new: three lines or more, of which at most three of theirs and all of the ghost's. What's struck stays struck. Each catch tells them something while they can still use it, and dispatch sums up what's known out loud, in place of a checklist. The ending plays what's still on the log, so catching lines inside makes it shorter.
- **At the end** it's two lines only, the last thing said for them if any's left and one of theirs, and the voice stays on. So what's caught is caught inside.
- **What it costs inside**: half a minute of noise standing still. Near the ghost the tape breaks up and objections may not get through. The player's own heart isn't silenced there, so a frightened player can't make out the one on the tape, or see its light, until they calm down. A catch works the ghost up.
- **The ghost can add a line** while it plays, once a visit, as another of its calls. It never changes the player's real lines or makes a heart that could be real: with nothing solid to go on, players would only guess.
- **Disowning their own** line strikes something true. The third time in a visit, dispatch stops listening and files the rest.
- **Verdicts are plain**: dispatch used to doubt right and wrong objections alike, and players couldn't tell which they'd made. Now a right one is agreed with and the other voice comes through. After a wrong one the tape plays their heart alone. The panel and the report say it too, and dispatch explains the heart after the first of each. One of their own lines comes first, so they've heard it before it's missing.
- **What's left standing** goes into the statement as theirs, and dispatch answers one more call from inside the house. The report says how many calls there were and how many were caught, but never which were missed.
- **Laid to rest**, a call left standing is still signed for, but nothing answers from inside: there's nobody there.
- **The report** no longer gives the truth away, or the ghost's temperament and room, the last words included. It lists what was never established, and ends on what came of it.

### Carried over

Calls left standing follow the player into later visits, six at most, kept in the browser (`src/statement.ts`). It's what they did and not a plot: nothing about it is fixed, and it can be put right.

- The Unit 12 before was then the player. What dispatch tells of them, and one more entry in the file, is what they really left behind. The mic check says so too, or that the last statement was clean.
- The ghost starts out knowing some of their heart, more for each, and may call in with one of them again. The place still gives it away, and so may having read the file.
- Catching it at that takes the line off the old statement for good. Nothing else does, so missing them adds up and catching them pays it back.
- The report says how many stand in all. Which they were only comes up in later visits.
- Signed when dispatch closes the log, so a visit abandoned before that adds nothing. Lines already struck stay struck.

### Leaving as them

The danger. Dispatch can come to take the ghost for the player, and then it signs off as them and walks out of the front door. If it gets out, the player is left inside, with dispatch saying good night to it over the radio. There's no health and nothing that kills.

- **Why they'd believe it** (`Claim.level`): calls nobody took back, what earlier visits left, and how long they've been silent with the ghost answering for them. It went by nine things, which nobody could have told. Catching a call works against it twice over, and so does proving who they are, for a while. It takes two calls left standing at least.
- **It shows beforehand**: dispatch says so twice, some way apart: that they've had calls they can't square with the player, and then that they no longer know who they're talking to. Either time the menu has "let them hear it's me", and the log can be played. Only some way after the second can it sign off. With the radio off they say so to nobody, and it counts all the same, or never switching it on would be safe. Switched on again, they say it to the player before anything comes of it. They also waver when they call out of the blue, and want to hear a heart more often before doing anything. Never company, power or help with the door.
- **It's always heard**: the radio keys itself, and the player hears it in their own voice for the first time, and dispatch answering. Then its steps, going to the front door. It won't do it from close by, where the radio would be jammed.
- **Two ways to stop it**, for a minute: tell dispatch they're still inside and prove it (still, calm, and away from it, as ever), or get out themselves. The first is away from the hallway and the second is in it. When the minute's up the door opens, and they can still run for it.
- **An attempt that fails** costs it most of the ground it had.
- **Afterwards**: everything on the log is signed for, and one more line, all of which is left standing for the next visit. The report says who's still inside.

Where: `src/claim.ts`, `sign off` in `src/ghostActions.ts`, `Walkie.contest`, `Readback.seeItOut`.

### Why a heart

It used to come out of nowhere. It's a habit of dispatch's that the player picks up, and not a gift, because then dispatch's verdicts would be magic.

- **How**: the officer wears a chest mic. Before they go in, dispatch has them say nothing and they hear their own heart over the radio. It's spelled out the first time and short after that. It can't be heard under a live call, only on the tape with the voice turned down, which is why dispatch takes the ghost's calls for real. Over an open mic with nobody talking it can, so listening in may say there's only one heart.
- **Routine at first**: reading the log back is paperwork until dispatch has cause to say otherwise: a catch, half of the story told, or an earlier visit's statement. Asking whether it was the player gave the mimic away before it had been found. The heart on the tape is passed off as the chest mic, so it's heard and dismissed. They suspect all along and say nothing, and the first catch shows it ("Not again"). The key's label is the same throughout, and gives nothing away.
- **Who strikes a line**: the player, because it's their statement. Dispatch won't take out an officer's words unasked.
- **Why**: somebody had the call sign before. Dispatch answered them all night, and only on the tape afterwards found that the heart stopped. Told in four parts, made up anew each visit unless the player left calls standing, as the player tells dispatch things and catches calls (a catch counts as two). Only while dispatch stays on the line or after a catch, and never to a frightened player. A part that's cut off or lost to static is told again later. Most visits won't reach the end. If one does and a call is left standing, dispatch knows what it's hearing at the door.
- **Fear teaches it**: the ghost learns from a frightened heart near it, so being calm has a use: standing still, and having dispatch on the line. Three steps, from crude to nearly right. One bad scare beside it reaches the second, two the third. Once it knows all of it, it fakes a heart without having been caught first. It's always wrong within four beats, and the light always shows it, so it never becomes a guess.

Where: `BEFORE` in `src/dispatch.ts`, `IMITATIONS` in `src/tape.ts`, `Ghost.learnHeart`.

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
- **How sound gets about**: a door lets by as much as it's open, where a crack counted as wide open. Air takes the top off what's far away. The room the player's in answers sounds from elsewhere. Hiding shuts the rest out: the wardrobe most, the coats least.
- **Nothing is ever turned down to make room.** The wind, rain and music stepped back for loud sounds and whispers, which sounded like a fault, and so did the limiter, with several slams at once: so what's always there goes around it. Only the house itself stills what's outside, on purpose: when it comes looking, when it takes hold, in lost time and in the reading.
- **In and out**: glass stops sound as much as it's shut, where a shut window was as good as a hole. Sounds go in and out by the front door and by open windows, and round corners to them. The weather gets in by all that's open, from however many rooms away, and not only by a window in the same room. A sound is followed until it's over, where some were cut off.

- **Dropped things** each sound like what they are (`impact` in `samples.ts`, kinds in `KINDS` in `props.ts`): thin tins clank with a loose lid, brass rings long, a bell's clapper goes on inside it, a watch is a tiny case and a click of its lid, a key skitters, a camera or a tape recorder is a hollow case with something loose rattling in it, china clinks, a picture frame's glass rattles, and the music box sounds a note of its comb. They were all one of six, and every metal thing was the same clank. Heavier things ring lower. A soft knock is duller than a hard one, since it touches for longer.
- **What they land on** is a sound of its own, by the floor that's there, and only near the floor. Grass takes most of the ring out of anything. It was always boards.
- Sounds from outside are answered by the room the player's in, as everything from another room already was.

Needs listening to: all of it, above all whether the whispers are too clear, the child's voice too soft and the music too present.
- Crickets outside, which stop once the house is working against the player.

### Voices

Every line on a tape is said out loud in the officer's electronic voice (`tapeVoice`), by `speech.ts`. The officer isn't heard as they talk: only played back, so that their own voice is something that comes from somewhere else. Dispatch can be, in the same voice (`dispatchVoice`), by a setting that's off at first. Electronic on purpose for now: it's more frightening than it has any right to be, and what's the officer's and what's copied from them can be told apart by the same rule everywhere, that nothing living talks evenly. Dispatch as the ghost does them is even too. Recorded voices can come later.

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

## For whoever notices (2026-11-26)

Small things that nothing points to, that hold together once somebody thinks about why. Two ideas run through them: **it has no breath and no warmth, and only does what the living do to be heard or to pass**, and **the house keeps the last 12, who may have been the player**. None is noted, and none is proof.

- **Breath on the glass** (`fog.ts`): standing at a shut window, the player's breath clouds it on their side, coming and going with each breath out, faster when frightened. Its face at the glass leaves it clear. Once it knows all of their heart, and has watched them cloud a window, a face at the glass (`pane`) that they saw leaves a patch behind when it's gone: on *their* side, since that's the only side it saw it on, all at once, and never breathed again, only fading. The child would cloud glass too, but has no reason to be at one yet.
- **The stopped clocks** (`stoppedAt` in `statement.ts`, `stopped.ts`): every clock in the house says the same time: a little after two, when the heart on dispatch's tape stops, or, if the last 12 was the player, the time they came out. When the night comes round to it, all of them go on for a tick and a tock, and stop, unless they're out cold through it. Once it's been read to and is at rest, they go on for good.
- **It holds its breath when they do** (`breathe` in `search.ts`): standing still in a search it breathes, because the living do and it wants to be heard: a breath in and out, then mostly a silence of 3 to 7 seconds while it listens. Breathing without a stop went on for 6 to 8 seconds and was too much. Its breaths are shorter and a little quieter too. When they hold their breath near it, so does it, listening. When they let go it starts again, now a breath behind each of theirs, in or out as they did, like `echo`.
- **The recorder** (`Recorder`, `Statement.recorderLeft`): when the last 12 was the player, it isn't on the chest. It's where they left it, already running.
- **Signed off, on the title** (`leftInside.ts`): when the last visit ended with it walking out as them, the title is that night still: dispatch's car has gone, and somebody is going about a front room with a flashlight, the player's own, which goes out now and then and comes back, as theirs did. The room they were left in if its window can be seen, otherwise another. Faint on purpose.
- **Which way the air goes** (`air.ts`, in `dust.ts`): warm air rises and cold air sinks, and the dust in a beam shows it. A child keeping still has dust drifting up off them. Where it has stood still a while the dust comes straight down in still air, with nothing to see; moving, it's only a stir, and at rest there's no cold. An open window pours cold in and down too, so a falling of dust by the glass could be either.

- **Dust glints** as it turns (`dust.ts`). Orbs, out-of-focus discs close to the eye as on ghost photographs, were tried and taken out the same day: they're a camera's, and through the officer's own eyes they were only something always in the way.
- **The edges close in** when frightened (`lens.ts`, natural and bodycam only): a little darker and a little nearer the middle with fear. Nothing moves, so it's no trouble for motion sickness.

Needs playing: whether the edges closing in are noticed or too much, whether the breath is too strong or too blue, whether anyone sees the light on the title, and whether the dust is noticeable at all.

## Feature ideas

### Walkie-talkie

Reinforces that the player is a police officer, which few if any ghost-hunting games do. The radio is used as police would use it, not to talk to other players.

Rule: witness notes are what the player noticed, and the walkie-talkie is for what they couldn't know on their own. The first version made players report their notes, which was a chore and overshadowed them, so that was removed.

Built: a handset in view while it's in use, two or three calls at a time, only ones that would do something now (whatever's pressing, then listening in or staying on the line, then the log or the file or the room they're in), a dispatcher who now and then asks for news at random or suggests something to do, and a ghost that hears the radio and jams it when close. Dispatch asks at random rather than after events, so being asked doesn't give away what's real.

Holding it slows the player by a tenth, however they're going, and talking into it by a fifth.

Looking up a room never says whether the ghost keeps to it, or rules the room out. Saying so gave the ghost away in a few calls. It gives a warning of something that could happen there, which the ghost is then likelier to do, or what a neighbor saw at the window. The file clue names only a part of the house.

While dispatch listens, the player faintly hears what the mic picks up: the ghost's steps or breathing, from where it really is. Like dispatch's answer, it only says how close, and the player's own moving covers it. Crouched, they can creep about while it listens (2026-11-26): only walking or running drowns it out and gets them told to stand still. Rarely, an agitated ghost close by speaks on the walkie-talkie itself, likelier while dispatch is listening. It never talks over a call.

While dispatch is listening in or staying on the line, they react to sounds the ghost really makes, breaking off mid-sentence if they're talking. Only what the player could hear too, and a little less of it, since it comes through the mic. They say what it might be and never where. Nothing is staged for it, so most listens pass without one. Other calls can't be interrupted, so an answer is never lost and calls out of the blue still give nothing away. Dispatch's words appear as they're spoken, because a line already read can't be cut off.

They're parked outside the fence: always there, never seen. The inside of the car brightens as they talk and goes dark while they're away from it. It doesn't brighten for the ghost, which nobody says, so a player at a front window can tell. The headlights come on when they think the player is leaving, and when something else leaves as the player, the car drives off with it. All its lights go when the house takes hold.

They really do go: after "I've got another call", or now and then out of the blue, they're away from the radio for a minute, and the menu says so. Calling anyway gets static, or the ghost, which speaks as them likelier then. What it calls in meanwhile they come back to as a message from the player. Never with the player frightened or the door held: they come back within seconds. Being asked something doesn't hide company or help with the door either.

How fast they talk goes by how they are: without hurry at first, quicker and less even the more they've been told, quickest with the player frightened, slow to soothe them on the line, and careful once the house has them. The ghost says everything at the one speed.

Dispatch remembers what the player told them: the same kind of thing again, two things that may add up, a figure already described, being held in before. Their wording grows uneasy bit by bit, the more they've been told. All of it comes from what was said to them, never from what the ghost really did. When they call out of the blue stays random, but they may ask after the last thing they were told.

When the player is frightened, the officer says things more urgently and dispatch hears it: they steady the player, or doubt a "nothing to report". Dispatch only calls out of the blue when the player is calm, so those calls have no frightened wording.

The ghost also calls the player as dispatch (`lure`), up to twice in a visit, once it's worked up and has been near enough to hear them talk. It opens with something they really said, so the more the radio is used near it, the more it has. It asks for one thing: put out the light, stand still, or go to the room it's in. Nothing happens unless the player does it. If they do, it really walks up behind them and breathes, or is there and shuts them in.

It can always be told. It isn't on the air: no click, no breaking up with the ghost close, and the radio isn't busy and its light stays dim. Sometimes it has the call sign wrong. After any unprompted call the player can ask whether that was them, so being able to ask gives nothing away, except that a real question brings up its answers instead. Once they've caught it, dispatch opens unprompted calls with the time. From then on so does it, with the wrong one.

Menu labels say what choosing them does and never change, so they can be learned. The first labels were bare questions, which read as if the player had to answer them. The labels are a few words, under "Call dispatch:", which reads right before all of them ("Ask dispatch to..." didn't before "say that wasn't me"). An order that isn't carried out lapses after four minutes, unmentioned, so another can be given. What the officer and dispatch actually say can be longer, and varies.

Later:

- Voice acting
- More lines and kinds of requests

### How it looks, and when

The aim is that it's hard to tell what's there. Its first two bodies were modeled in detail, and a good look at either made it a mannequin.

- **What it's like**: somebody's photograph of a ghost, the kind that's passed around and probably faked, badly. Those frighten by being a little wrong and settling nothing. Never a film's ghost.
- **Figure** (`shadowForm.ts`): somebody of ordinary build in something that hangs to the knee, with legs lost toward the floor. Dark without being black, so it doesn't belong to the dark behind it, coarser than the rest of the picture, with an uneven soft outline that has a pale line along some of it. It sways by steps, eight a second, and now and then is a little over. Walking, it goes on its feet, at ten, with its arms hanging still and a stride too short for how fast it goes, so that it nearly glides (2026-11-26): an ordinary walk with swinging arms was only somebody walking. It isn't lit from any side. More solid than it was: there's somebody there, and it's who that can't be made out. Its arms are a few fingers too long and one shoulder sits higher, and that's all. It stands about 1.9 m (`TALLER`, 2026-11-26): at 2 m, with arms to the knee, it read as a creature meant to frighten, where somebody a little too tall is someone it could almost be. It casts no shadow.
- **What takes them** is the same one, quite solid, with its arms out and its eyes red. One black right through with glowing eyes, and one with wet hair, were tried for that, and both were a film's.
- **Most itself in the corner of the eye**: looked at, its outline loosens a little, and it's gone soon after.
- **A face, a little under half the time (44%, 2026-11-26), and only a smear**: pale, with hollows in it, blurred and no finer than the rest, and less of one the nearer it is. A clear face read as a mask. Its eyes are two dull points, when it's dark or it's in place of something, and now and then otherwise. **Red** is for when it's far gone: holding the front door, once the house has them, or at its most worked up. From the yard, only if earlier visits left calls standing, as on the title. Not every time even then, and nothing explains it.
- **Standing**: only beyond a doorway or at the far end of a passage, in corners and against walls, never in the open in the player's own room with any light on. Being found on the way into a room, or at a window, scared; turning around to it didn't. The lights fail almost at once when it's looked at, and it's gone when they come back. If they come back for a moment first, it's nearer, or its head is the other way, or an arm is out. It moves only while there's no light at all. About a second, dark included, and less the nearer it is: longer wore off. Sometimes it has its back turned, with no sting until it turns.
- **Peeking** and **crossing** behind a doorway, and a **shadow** on a lit wall with nothing to cast it: no sting, so they aren't warned of, and they're noted only after a clear look. Peeking pulls back when looked at, with one footstep, and as often as not a little sooner. Crossing is uneven, and if watched it may stop, look, and be gone. The shadow keeps its distance, is mostly off to the side, and makes off when looked at. It's somebody's shape now, just: a head, one shoulder higher, long arms and legs run together, blurred. Three blobs read as a stain.
- **Dashing** (`dash`): across behind a doorway, head down, at five metres a second, so it's there for a fraction of a second. Only off to the side of where they're looking, never straight ahead: what it's for is turning and finding nothing.
- **At the top of a doorway** (`lintel`): from the room beyond an open doorway, hanging down from over the top, upside down, or round the side of the frame higher than anybody's head, fingers on the frame. Like looking out from behind furniture, but about half as long, so it's hard to say it was there.
- **In the gap of a door left ajar** (planned, 2026-11-26, not built yet): a door open a hand's width onto a room or passage with no lamp on. Through it there's mostly dark, a strip of wall, the edge of something. What it's for is the doubt: staring at a crack at night, not sure whether something's standing behind it, as people really do. Here it sometimes is. So it's barely there, most cracks have nothing behind them, and it should never settle the question as it's seen.
  - **Deep in the gap** (most of the time): standing well back in the dark, square to the crack, so the gap frames a strip of it: a shoulder, part of a head, a dark darker than the rest. Never all of it, never a clear face, at most a dull glint of an eye now and then. It doesn't move at all.
  - **Right behind the door** (rarer, about one in four): close against the far side of the door, at its angle, in the gap at the latch side or the slit at the hinges. Fingers on the edge, or an eye at the slit. That's too sure to be doubted, which is why it's rarer.
  - **Looking doesn't end it**: unlike `afar`, a long look leaves it there, since the not knowing is the point. Coming within about 3 m, or putting the flashlight on the gap, and it isn't there: the light shows an empty room, as it always does.
  - **Answered a little, and late**: as they come near, sometimes the door eases a few centimetres toward shut from the other side, or a board creaks behind it, and sometimes nothing. Never more than one, so it stays theirs to wonder about.
  - Goes with `creep` and `crack`: now and then the door it eased open is the one it then stands behind. Any door the player left ajar will do too. Only where the ghost really is, like everything else. No sting, never warned of. Noted only after a long look, and unsure: "Something behind the kitchen door? Couldn't tell".
  - Peeks skip doors that aren't wide open (`door.isWide` in `openingsInto`), so this needs a door at an in-between angle, and the gaps on both sides of it worked out.
- **A shadow in a corner** (`corner`): standing still on a lit wall, near a corner, the shape of somebody. It comes, stays a second or three, and doesn't go anywhere (halved 2026-11-26: watched for long, it was only somebody standing there): looked at, it just isn't there a moment later. Never behind a door folded back against the wall.
- **At a window**, always on the other side of it from the player, so outside when they're in and inside when they're out (`pane`): around the edge, fingers first, or up over the sill, or down from the top, upside down. **Behind furniture** (`lurk`): across the room, through a doorway, or through a window from the yard. Never more than a head, and silent. In the corner of the eye it comes out slowly, stops dead when they turn, and is gone in half a second. Where they're already looking it's there for half a second in all, and rarer.
- **At a window it left open**, for whoever comes to shut it, from the first stage of the hold. About half the time, so that it isn't a rule, and once for each time it opens one.
  - **Curtain drawn** (`behind`): it steps up on the other side as they come to it, and waits up to 12 seconds. All there is to notice is that the curtain stops blowing. Pulled aside, it's right there, quite still, its face in the gap with no glass over it, for half a second to a second and a half. Then the lights fail and it's gone. The one at a window with a sting, besides standing further off, so it's warned of as it steps up.
  - **Curtain open** (`pass`): it walks past just outside, from out of sight to out of sight, as if on its way somewhere, a fifth faster than at first. A third of the time its head stays turned to them. No sting.
  - Both are more solid than elsewhere, and low enough for the head to show in the gap: against the trees, or thinned by being looked at, there was nothing to see.
- **Outside a window it's bigger** (`AT_WINDOW_STATURE`, `AT_WINDOW_GIRTH`, 2026-11-26): a tenth taller and 14% broader, a big man rather than a thin tall thing. Behind the curtain and walking past, its feet go lower so that its face is still in the gap. Standing outside, half of the extra height is let down so that its head stays in the window.
- **In place of something** (`guise`): a coat in the hallway, the nightgown, a sheet with something tall under it, a dressmaker's form, the covered chair in the study. They were already mistaken for it, so now and then one of them is. Only with no lamp on in that room, and mostly with the flashlight off or failing. About one time in seven it's done with the flashlight on, where they can't see it (`IN_LIGHT_CHANCE`, 2026-11-26), so that a flashlight isn't a sure way out, and then all its times are halved (`IN_LIGHT_HASTE`) and it only waits on the light coming back once the light has been out. It's only put back in the dark or out of sight. From the first stage of the hold, so that they learn the things first.
  - **As still as the thing was**: it doesn't breathe, sway, turn or come apart, with its head bowed and its eyes shut. All that's wrong is that it's too dark, too solid and too much like somebody, so they can't be sure. It used to turn to them and stir, which gave it away.
  - **Solid, and all of it**: dark right through and down to the floor, and solid to its edges as the cloth was (`FIRM` 1). Half transparent, or ending at the coat's hem, it wasn't frightening. Instead of the nightgown it's smaller, and stands on the washers. Come at from the front, from the kitchen, its head is bent to one side. From the passage that looked goofy, so there it hangs forward and down. In the covered chair it sits, and the chair stays.
  - **Some only stare**, about two in five: eyes open on them from the start, head already round, and it never moves at all.
  - **It looks, at the end**, if it doesn't stare: only its head, only as far as a neck goes, and its eyes open as it does. Then it's gone. Now and then it checks before that, a little way and back, and stops dead if they turn to it. Rarely, anyone passing the coats or the nightgown close by gets an arm held out.
  - It's there for about two seconds with light on it, the first one or so quite still, long enough to wonder. Then the light fails and the thing is back. It stays several seconds after the light returns, so that they can find it. The coat's times are all a quarter shorter: it was there a little too long. The most it stays is shorter again by 15%.
- **Not in mirrors.** The mirrors only look like mirrors, so somebody in one was a cut-out on a picture, as if it had been pasted there. Real reflections would mean drawing the room twice.
- **At the far end of the dark** (`loom`): standing in a corner, at the end of a hall or against a wall, with no lamp on in that room and the flashlight off or out. The one time it stands in the open in the player's own room, since all there is of it is an outline and eyes. No sting, and never warned of. Looked at, it's gone in one or two seconds, and within seven anyway. A step nearer or any light, and it's gone at once, so that light is a way out. From the first stage of the hold.
- **Far off** (`afar`): standing in another room, at least 5 m away and seen through open doors, turned to them as they go about. It's for the corner of the eye, so it never comes where they're already looking. There it stays two or three seconds. A steady look ends it in a tenth to a quarter of a second, while a glance that sweeps past or running by mostly doesn't. Nearer than 4 m, or hidden again, it's gone. With light in its room it's an outline, and otherwise mostly eyes. No sting, and never warned of. From the first stage of the hold. Shutting doors keeps it away. It would rather stand at the back of the room than just inside the door: further back is worse to find. When it can be seen there, it's always there.
- **Down the hall while the light fails** (`end`, `farEnd.ts`, 2026-11-26): in the hallway, back hall or passage, with the flashlight stuttering or out, as far ahead as they can see: the end of the passage, or the room beyond the doorway at the end of it. The one sighting meant for straight ahead, since the light failing is what makes it hard to be sure of. With that far end dark it's a shape there in the flashes and hardly anything between them (`BETWEEN_FLASHES`), it lasts through a blackout, and when the light holds steady it's there a moment longer and then isn't. Only a lit look counts toward it going. With a lamp on down there it's less likely (`LIT` 0.3 against `DARK` 0.5), and 60% of the time it looks round the doorway at the end instead, leaning out fast (`PEEK_OUT`) because the moment is short. A side door can't be looked round from along a passage, so there it stands. The ghost has to be within 12 m. No sting, never warned of. Held back before it has noticed them (0.4), most drawn once the house has them. Needs playing: whether the dark one is too clear in the flashes, and whether half a second is enough for the lit ones.
- **From the yard** too, before they go in and while the log is played at the end. About a third of visits have one before they go in. Nothing outside is ever noted, and dispatch can't be told.
- **Mostly it peeks** (`likelier` on the action, 2026-11-26): from behind a doorway, a window, furniture or the top of a door frame, rather than being seen whole. Standing there in full, in the corner of the eye or turned to, was only somebody standing there: it settled too much. So a peek is up to 40% likelier, the more so the further off it would be (a tenth up close, by the door, and 40% from across the house), standing whole (`appear`, `watch`, `loom`, `afar`) is a tenth less likely (a fifth was too few), and the rest a little less (`SHOWS`). Being found isn't touched.
- **Early on it's half seen** (`later`): while it has only noticed them, standing in the dark or far off (`loom`, `afar`) are 40% less likely than they were, and they grow from the next stage as before. Standing where it'll be found, at a window, and hanging from the top of a doorway are held back further (`PRESENTING`, below).
- **Peeks need it near a doorway**: within 7 m of one the player is 2 to 9 m from. It was 5 m, and in half an hour of play by a script that never lined up, so there were no peeks round a doorway at all.
- **Far off is weighed every moment** there's a chance, since it's over in seconds, where most ways of showing itself are weighed two at a time. That made it the commonest, so its score is a quarter lower.
- **Far off, a peek takes its time**: a peek in a room across the house was often written down but never really seen, because it was small and gone in a quarter of a second. From 3 m to 9 m off, it waits up to 40% longer to be looked at, and lets itself be looked at for up to two and a half times as long before it pulls back (`farOff` in `glimpse.ts`).
- **Never two at once**: once there's nothing of it left to see, its shadow included, it's 16 to 38 seconds before there can be again, now and then 4 to 9, and never under two. One right on top of another felt wrong. That made it a little too rare, so it's now a tenth likelier to show itself (`SEEN_MORE`).
- **Worse after a shadow** (`WORSE_AFTER_SHADOW`, 2026-11-26): when all there was to see was its shadow, and something is building or at its peak, anything but another shadow may follow after 6 to 16 seconds, and a quarter of the time after 1 to 4. A shadow on the kitchen wall and the ghost on them a second later was far worse than the ghost alone: the lesser sight warns of the greater. Two alike in a row still wait the whole while, in a lull too, and since most shadows come to nothing, they can't be learned as a warning.
- Peeks, shadows and these are taken when the moment comes (`opportune` on the action), since they depend on where the player happens to be looking. The two at a window it left open and the one far off are always weighed (`fleeting`), since the moment lasts a few seconds and the usual draw of two would mostly miss it.

Where: `src/figure.ts`, `src/glimpse.ts`, `src/emerge.ts`, `src/atWindow.ts`, `src/guise.ts`, `src/loom.ts`, `src/afar.ts`, `src/farEnd.ts`, `src/shade.ts`, `src/routine.ts` and `Ghost.planAppearance`.

### How aware of them it is (2026-11-26)

The stages used to change only which sightings came and how often, and every one behaved the same at every stage, so it never seemed to become aware of them. Now what grows is its attention, not how often it's seen. Most real accounts aren't of something hunting the witness: somebody walks a route or stands at a window, unaware, and is gone. What's remembered is the moment it seems to notice them.

- **Unaware** (`UNAWARE`, before it has noticed them, and less after): going about its own business, and only caught at it. Crossing behind a doorway, which never stops to look then, the shadow on a wall, the one in a corner, and its routine. A peek was allowed from the start, but hiding and looking means it knows they're there, so peeks wait for the first stage.
- **Its routine** (`routine`): in its favourite room, it walks to the same window to look out, or the same wall to stand facing it, with its back to them. The place is chosen once a visit, so it's a routine they can learn. Only with them outside the room and able to see the place. Seen, it doesn't run: at the next look it isn't there. It walks at 1.6 m/s, quicker than anybody goes about their own house, full speed from the first step and stopping dead, and stands 2 to 3.5 seconds (2026-11-26). At 0.75 m/s and 4 to 7 seconds it was believable but not unsettling. It used to need five notes before it showed itself at all; now two, so the first is early and clear about there being something, if not what.
- **The turn**: once a visit, when they've watched the routine twice and it has noticed them, or once and it's working against them, it does it again, and if they watch it stand there it stops. Its head comes round as far as a neck goes, holds, and then the rest of it turns, eyes open. Then the lights fail. After that there's no more routine: it knows.
- **Curious** (`CURIOUS`, from the first stage): peeks at doorways, windows and from behind furniture. How fast it goes when seen is never changed, since that's what makes it unsettling. What changes is the moment before: at first it's gone the moment it's seen, and from the second stage it holds their eye a quarter of a second, and from the third two fifths (`holdsEye`, for peeks, faces at windows and far off). And sometimes, once seen and gone, it looks again from the same edge as soon as they've looked away (`COMES_BACK`, a quarter to nearly a half of peeks). Crossing may stop and look at them oftener and for longer.
- **It follows**: from the first stage it's drawn to a room next to theirs that they're facing the doorway of (`AHEAD`).
- **Presenting** (`PRESENTING`, mostly from the second stage): standing where it'll be found, at a window, and hanging from the top of a doorway. In the last stage, standing where it'll be found it would rather be near than far.
- **Their nerves** (`mistake`): someone shaken enough sees a shadow in a corner where there's nothing, now and then and never twice within 40 seconds. It has nothing to do with the ghost, isn't written down and doesn't count toward the hold. Calm, they see none. Scaled by the ghost visibility setting, since it looks like one.

Needs playing: whether the routine comes often enough to be learned before the second stage, and whether the turn lands.

Later: the light under a shut door, blocked by feet.

### What it does with the house

- **Rocking chair and swing**, **lamps** that swing and take every shadow in the room with them, **doors that ease open** a hand's width, **scratching** in walls and **whispers** from where it stands.
- **Turning**: the doll, and the scarecrow in the yard, face the player once nobody's looking. Never noted, so that it has to be noticed.
- **Pictures** (`alter`): one the player has had a good look at is different when they look again. It takes 1.5 seconds of looking, near and with light on it, and off to the side counts for a third. Then it has to be wholly off screen for a moment, and they have to remember it still, about a minute.
  - Four at most in a visit. Hanging by a corner from the first stage of the hold, upside down or turned to the wall from the second, and from the third the face scratched out, the eyes gone, or nobody in it. Never before it has noticed them, so that they learn what's normal. In the last stage it may be every picture in the room, once.
  - The temperament leans it the same way as the signs. One that hung upside down from the start may be the right way up.
  - Put back once they've found it and left the room. Sometimes as soon as they look away, and now and then never, so that there's no rule to learn.
  - Silent and never noted: it's their memory against the house. Only one at a time, and a chance and not a rule, or turning around becomes a trick.
  - Not furniture: what's in the way would have to move too.
- A slammed door or a hard throw of something heavy also sets lamps swinging, whoever did it. A bouncing ball did, every bounce, and the shadows under the lamp kept moving. The swing outside is only there in fog, the one weather with too little wind to move it (2026-11-26): the wind kept the moon's shadows of the whole house being drawn again. There, the player can set it going by walking into it, and the ghost can from the study. Nothing but the ghost ever moves the rocking chair.

### Weather

Rolled for each visit: clear, fog, rain or storm, swelling and slackening as it goes on. Rain and wind are only a little louder than a clear night, because louder was wearing. Only the world's: thunder and rain cover sounds like any other noise, and nothing about it depends on the ghost. Lightning is the moon's light turned up, so it comes in at the windows with the same shadows, and shows whatever's outside. House noises with no cause were left out, so that every sound indoors was the ghost's or the player's. Since there may be nobody in the house, there are a few (`settling.ts`).

Where: `src/weather.ts`, `src/movers.ts`, `src/yard.ts`, `src/pictures.ts`. Decay that's the house's own, and no sign of the ghost, is in `src/decay.ts`.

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

How it all feels needs playing: the weight of things, how loud easing a door should be, and whether kicking things is a nuisance.

## What it's made to look like

Beautiful first, and wrong second. Not realistic: shapes stay simple and a little large, the colours few, and the detail is in edges, wear and pattern. The same goes for what's held in front of the camera.

- **Paintings** (`paintings.ts`): portraits are modelled as distance fields, lit from high on the left as in a Rembrandt, and then painted over in strokes from large to small along the edges in the picture. So they look painted and not drawn, and the faces are a little off without trying. Each landscape has something in it that's only found by going up to it. `EYES` is where `pictures.ts` puts the holes.
- **Prints**: moths, a heart, nightshade, a sampler, silhouettes, staff outside, a wreath of hair. Nothing written on any of them says who, what or where.
- **Quiet walls, one thing wrong.** A first go had tears, laths, tide lines, runs, mould and curling strips on every wall, and it looked like trying. It also came around again every 3 m, and hid the marks that mean something. Now a texture that repeats has nothing in it that would be noticed twice, and each wall that has a flaw has one (`flaws.ts`). Ceilings are plain, with one mark at most. The hooks over the kitchen table went too. If something's added to a room, something else probably has to go.
- **Wallpaper** (`wallpaper.ts`): the damask has two buds in an urn of leaves, shut. In one repeat out of fifteen or so they're open, and it's a face, at the height of one. Tone on tone, so that it can be missed for a whole visit.
- **What's left out**: a picture is missing from the row in the passage, and the paper where it hung never faded. The crow is on the wardrobe, where it sees the bed, and isn't where anybody would look for it.
- **Rugs** (`rugs.ts`): worked out knot by knot, and worn through where feet went.
- **Turned wood and china** use `Kit.lathe`, and hollow things `Kit.shell`. What's in the way is unchanged.
- **Cost**: about two seconds longer to load on an integrated graphics card. The paintings are most of that. Small balls (`Kit.ball`) were half of all the triangles, so they're coarse now: spend them on what's seen large.

## How it's seen

- **Colour**: a little yellow-green, like an eighties screen with its night light on low, which goes with the radio's text, and a tenth stronger than the warm tint it replaced. Some blue is left in the dark. 5.6% grain. The hold still drains it.
- **Text**: what's said is in the lettering of an old machine, plain and pale, two lines at a time at most, with whoever says it in the radio's green with its glow. Glowing green for all of it looked like a terminal over the picture, and a modern face like a game.
- **Edges** are all taken off a little (`bevelled`), so that they catch the light.
- **Bright light** is eased off as a whole colour (`easeOff` in `lens.ts`). Babylon cuts off red, green and blue one at a time, which left rainbow rings where lamp and flashlight met.
- **A lit lamp** lights the ceiling and corners a little as well, as light off the floor would.
- **Camera**: flat, natural or bodycam, in the menu. The last two bend the picture as a real lens does, and what the bending crops doesn't count as seen. Bodycam is the default. It began wider, darker at the edges and shakier, which looked best but made the player queasy after a while, so it was brought halfway back toward natural.
- **Camera movement**: steps, leaning, breathing, and shaking with fear. Fear moves it 10% less than it did. It can be turned down to nothing, for motion sickness.
- **Flashlight**: held at chest height and a little behind the view, with a real beam's pattern. Light that comes back off a near surface fills in the room.
- **Quality**: fast, balanced or best, one setting in place of sharpness, frame rate and contact shadows. It's how much finer than the window the picture is drawn (bending it makes the far middle soft otherwise), how often, and whether things are darker where they meet, which changes from the next visit. Balanced is sharper on a smaller screen: up to 1.25 times its pixels, but no more than its own from 2560x1440 up, where that's plenty and the cost was a third more pixels (2026-11-26). Drawn less finely by itself where the machine can't keep up (`Pace`). Where things are darker where they meet, edges are smoothed after it's drawn (FXAA), not by multisampling, which had to cover the extra pictures that darkening needs: a sixth of the frame on integrated graphics (2026-11-26). It softens the grain a little.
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

## Dev workflow

### Phase

A setting for testing, changed at any time: keeps the hold at one of its stages, as if just reached. It can go back, which it can't in play. The last still waits for its chance to take hold, indoors. "As it goes" carries on from where it is. The ghost's temperament, past and mood are left alone, where the aggressive ghost this replaced set them all.

Ghost sightings go to 600%, a setting for testing. Players always have them at 100%. Above 100% the sightings' cooldowns shorten too, since by then the chance alone is mostly used up. The lulls still limit it.

### For testing only

The phase, ghost sightings and the overlay (G) only show in dev, or with `?dev`. What gave the visit away in the menu went, since the overlay says it.

### Case numbers

What's in the browser, or how a browser draws, may not decide how many rolls something takes without starting a part of its own after it (`rollFromCase`). Never shuffle with `sort`, which each browser does its own way: `shuffled`.

Everything made up for a visit (house, ghost, past, papers, weather) comes from its case number, which is on the report (`caseNumber.ts`). `?case=` asks for one, and the record links to them. Play itself is all chance.

### Loading

About half of it is the graphics card's driver working out shaders, which it does on threads of its own. So they're asked for as soon as the house is built, and the big textures are painted by workers meanwhile (`drawn.ts`, `recipes.ts`, `painter.ts`). Asked after while they're being worked out, each is waited for in turn. So is one whose textures weren't ready: it's worked out again. Nothing is kept of a painted texture outside the graphics card, and it's painted again if that loses it. Without workers it's all done on the one thread.

### Left out

It's for a PC with a mouse and keyboard. Controllers, inverted looking, sound captions, plain text for the papers and a toggle for running were tried or thought of, and left out to keep it light.

### Toward multiplayer

Nothing is networked. What's there for it: two machines given a case number make the same house, and nothing but `controls.ts` knows about keys, so a player can be driven from elsewhere. Still one player by design: `world.player`, the heart, the hold and the log. The natural second player is dispatch, who has the file, the log and the tape and can't see the house.

### Measuring speed

`npm run perf` (`scripts/perf.mjs`) stands in each room and then switches off each costly part of the picture in turn, and prints what a frame costs. `--profile` adds where the processor's time goes while walking. It fakes mouse capture, so it runs in a window that isn't in front (2026-11-26).

### To do: play script

Once there are more mechanics in the game loop. One command that plays a short route with real input, takes screenshots, and reports errors, frame rate and sound levels. Playwright (`playwright-core`) is a dev dependency now, for `perf`.

## Bigger goals

- Voices for dispatch and the officer
- Danger: the hold, lost time and the ghost leaving as the player. How often they come off needs tuning by playing
- Real art in place of the grey boxes
- Saving in the middle of a visit
