# Multiplayer

Planned on 2026-11-29; the first of it built on 2026-11-30 (Built, below). Co-op for invited people, not public matchmaking: at most about 50 playing at once. It replaces the AI partner that was planned (a second officer, mostly outside), because the second player is that partner. What that plan decided about another officer carries over to the other player.

## Built (2026-11-30)

Steps 1 to 3 of the order below, and most of 4. `npm run together` checks all of it in two windows.

- **Relay**: `server/relay.mjs`, plain Node with no packages. `node server/relay.mjs` (PORT, RELAY_KEY) runs it alone; `vite.config.mjs` puts it on the dev server at `/relay`, so playing together in dev needs nothing else, once the dev server has been started since. Five-letter codes, at most four in a visit and forty visits, a guest's place kept 90 s so a reload gets it back. A build finds it by `VITE_RELAY` (and `VITE_RELAY_KEY`); the desktop app has no page address to guess from, so it needs them. Hosted on Fly.io as `under-your-voice` in London (2026-11-30): `fly.toml` and `server/Dockerfile` build only the relay, deployed from GitHub, one machine (two would each know half the visits), asleep when idle. `.env` points every build at it; `.env.development` keeps dev on its own.
- **Through the real relay** (`node scripts/hosted.mjs`, 2026-11-30): the built game opens a visit, is joined by its code and both go in, with no errors. A message from one player to the other takes 60 to 200 ms by way of London, 600 at worst, and the machine takes 1 to 5 s to wake for the first to open a visit. That delay is what a guest feels on a door. Keeping one machine awake (`min_machines_running = 1`) would end the wake; a region nearer the players would shorten the rest.
- **Lobby**: Together on the title (`together.ts`, the block in `main.ts`). The host opens a visit and reads out the code; the guest types it, is sent the case number and the host's progress (`CARRIED`), and their page loads again into `?case=…&join=…`, where `storage.ts` reads the host's progress in place of theirs and keeps what the visit changes of it to the visit. Their own record and hints are untouched. The host can't go in while a guest's house is still being built, and once they go in nobody else can join.
- **What the guest's game does** (`simulateGuest`): their own walking, flashlight, eyes, heart, music and doors' collisions. Not the ghost, the child, dispatch, the hold or anything else the house does: `mirror.ts` sends those from the host's game fifteen times a second. Doors, windows, curtains, cupboards, lamps (lit, dead, flicker) and loose things by what they are; the figure by every call the ghost makes on it, so its walk and its coming apart when looked at are worked out where it's seen; anything else that moves (the car's driver, the shade, the rocker, pictures) by where it is. Sounds at places and the radio go by `audio.share`, and are made again where the guest is. A guest's own house makes none of those, so nothing is heard twice. The radio's words are shown as the host's are.
- **Using things**: a guest's E on a door, window, curtain, cupboard, lamp, tap, the piano or the radio is done in the host's house. Loose things stay the host's for now (no "Take" for a guest), hiding is their own, and the front door only lets them in from outside (`letIn`, held 5 s); they leave when the host's visit ends.
- **The ghost hears them**: what a guest's game would call a noise is sent and goes to the host's `onNoise`, so it comes to see about them as about the host.
- **Sightings are one officer's** (decided 2026-11-30): the ghost is where it is for everybody, but what it shows of itself is drawn only for the one it was put on for, so the other can look straight at the place and see nothing there. "Did you see that?" "I'm looking right at it." Only `cross`, `pass` and `end` are drawn for both (`SEEN_BY_ALL`), and a guest's first clear look at one frightens them (`STARTLES`). The trail is the host's alone.
- **Who it's after** (`pursuit.ts`, 2026-11-30): one officer at a time, kept to for 25 to 50 s and chosen again only between sightings: whoever's on their own (another room and over 6 m from the rest) and not running, with some chance. The host's game has a stand-in `Player` for each guest, put where their game says (`Player.follow`), its flashlight lighting nothing. While the ghost is after a guest, `world.player` and `world.heart` are theirs for the length of `ghost.update`, so everything it decides is about them; their fright, their flashlight failing, the sting and their own heart and breath (`PERSONAL` in `audio.ts`), and its notes once they're over, go to their game. It hears by their ears, since sounds are traced to `world.player`, and what covers a sound for them is their own noise (`lastNoise`, sent from their game). What it puts off for later (`clock.after`) is done as them when it comes. What it puts on for them isn't drawn in the host's, so while it's busy with one officer the other has a lull, which is what splitting up earns. Whoever's had nothing put on for them longest counts for more (`STARVED`, 2026-12-01): one of the first two to play saw nothing all night. `npm run together` puts it after the guest for 90 s and checks both halves.
- **The other officer** (`officer.ts`): a dark, matt uniform and cap, made in code, walking, crouching, the free arm swinging or the radio up at the face, steps in boots where they are.
  - **Their flashlight is a light** (2026-11-30, after the first played visit): the same spot and beam picture as one's own, so what they light is lit as they see it lit. It was a cone and a patch drawn on top, which washed the view grey from near the cone, stopped short of where the beam went, and looked nothing like their own screen. It casts no shadows (a second picture of the house every frame), so it only reaches what's in the room they're in and the room the beam lands in, by those rooms' lamps' own lists; through a wall it would light the far side. A tenth light on what it reaches (`MOST_LIGHTS`): about half a millisecond of graphics a frame at its worst (`perf`, "with another officer"). Every shader is worked out with it while loading, once somebody's joining (`warmForCompany`), so coming into the beam in play only changes to a shader that's there. Alone, it's off and no shader has it.
  - On top, in a shader of our own (`officerLight`): a very faint shaft, and the lens, which fills your eyes only when it's pointed at you. Outdoors, where nothing is in a room's list, the patch where it lands is still drawn.
- **Played once, by two** (2026-11-30): a guest's lamps were on and gave no light (a filament warms in `updateGlow`, which only the host's game ran: now `simulateGuest` does). Doors and drawers started, jumped back and started again: they were swung in the guest's game as well as followed, and are now only led to where the host's has them (`lead`, `LEADS`), with what a guest uses sent back on the next frame. `together` checks a guest's lamp gives light and a door only swings one way.
- **What two do is shared out** (2026-12-01): the last stage came in five minutes in the first visit played by two, both feeding one house. Now what the house makes of noise (the ghost's agitation, being provoked) and what moves the hold on (noticed, shown, found, obeyed) is divided by the officers in it (`world.company`), so two bring it on as one does. Time where it happened and time kept from what it wants count whole: they're the house's, not anybody's.
- **Whose noise** (2026-12-01): a noise says who made it (`by` on `onNoise`), and a search counts only the steps of the one it's after that frame (`officer` in `search.ts`, taken from `world.player` each update, since pursuit can turn to someone else mid-search). Any noise within 1.6 m of where they hid was theirs, so the other officer standing by gave them away. Out of the house, an officer isn't counted in `world.company`.
- **Hiding is how they get through it, not a way out** (2026-12-01, played by script on the real site): a hidden guest was out of the ghost's reach and a hidden host was dropped at its next choice, so with two, hiding always worked. Now a guest's pose says where they're hidden, whether they're holding their breath and when they breathe (`h`), and their stand-in has it as `hiding` (`HiddenElsewhere` in `pursuit.ts`, behind the `Hidden` interface in `hide.ts`). The ghost listens at the door, looks in and learns the place as it does the host's; gone in where it's waiting, they're found and put out of it in their game (`out`). Hidden officers are chosen like anyone else. Only lost time and being out of the house take them out of its reach (`gone`).
- **One officer to the end of it** (2026-12-01): the ghost chose again every 25 to 50 s, and only waited for a sighting, so a search (up to 170 s) mostly ended halfway when it turned to the other. It waits for a search, a lure and its hand too (`ghost.isShowing`, `lure`, `hand`).
- **The host's radio is the host's** (2026-12-01): a guest was shown "You: No. That one's wrong" and "[T to answer]". On their screen "You" is `Unit 12`, "Your voice" is `Unit 12's voice`, and keys in brackets are left out (`asHeard` in `mirror.ts`); what's still to be said stays unseen, as in the host's. Hints and prompts for keys a guest can't use yet (radio, its power, calling out) aren't shown to them.
- **One night** (2026-12-01): a guest whose page loaded again mid-visit started their clock again, 11 minutes behind. The host sends its time of night (`tn`) and a guest's clock catches up.
- **What the house gets in play** (`made.ts`, 2026-11-30): anything a `Kit` builds once play has begun (marks, prints, wet feet drying, a picture's change, the pieces of what broke) is sent with its shapes and built the same in a guest's game; writing on a wall is sent as its words (`scrawled`). Each is then followed from where it is in the host's game, how much shows, which room's lamp lights it, and until it's gone. Its own wall finish is the one thing not sent. A guise's thing changing shape in front of one officer is still seen by the other.
- **Lightning** is the host's: each bolt is sent as it strikes, and a guest's sky rolls none (`rollsLightning`). Rain and wind still go their own way in each game.
- **The house doesn't stop for the menu** in a visit together, and the host leaving ends it for everyone: the guest is told and their visit ends with the host's, from the front door or the relay.
- **Nor for another tab** (2026-12-01): a browser gives a page out of sight no frames, so a host who looked at another tab stopped the house for everyone. Together, a page that's had no frame for 0.2 s is stepped twenty times a second by a timer (`BEHIND` in `main.ts`): minimised, Chromium gave it one a second while still saying it was in sight, so it goes by the frames, not `document.hidden`. A page making sound keeps its timers; `together`'s, muted, gets about five steps a second, which was two in three seconds before. The app never hides its page (`backgroundThrottling`), so there it's never needed.
- **Led, not put** (2026-12-01): the figure and loose things are led in a guest's game to where the host's has them (`leadFigure`, `Item.lead`), as doors are. Put there fifteen times a second the figure stepped, and its walk took each step for one taken unseen and stood still between them; something thrown jumped through the air. Further than a step (1.5 m for the figure, 2 m for a thing) is still put there at once.
- **A guest can be found** (2026-12-01): while the ghost is after a guest it searches, catches and comes at them as at the host (no more `noAttacks` for them). Found, the host's `LostTime` sends it on (`elsewhere`, set by `pursuit.ts`) and the guest goes under in their own game: the same fall, dark and waking on the floor in another room, worse each time. What's the house's isn't theirs to change: no minutes skipped, no lamps put out, the ghost not moved, and nothing said as them on the radio, since they have none yet (step 5), so they're under 5 s once moved instead of for the call. Under, they're out (`isOut`), so the ghost turns to the other officer, who sees them gone. `together` checks a guest goes under and wakes elsewhere while the host doesn't.
- **What it costs** (`npm run together`, 2026-12-01): the host sends about 10 KB/s to each guest, 15 messages a second, and a guest about 1.6 KB/s. The relay passes the host's on as it came, without reading it back out.

## Decided

- **Two players in the first demo, up to four later.** The limit is a constant, and nothing is written for exactly two. Two because the game is built on being alone and unsure: four in 9 to 12 rooms means somebody is always near. Three and four come once two plays well, maybe only in the bigger houses.
- **The host runs the game.** Their game simulates the ghost, the child, dispatch, doors, items, the reading and the clock. The others send where they are, where they look, and what they use, and show what the host sends back.
- **The house comes from the case number.** A joining player builds it locally from `?case=`, so only what changes in play is sent. Building a visit already may not depend on timing (CLAUDE.md), and this now matters twice over.
- **Connection**: a small WebSocket relay on a cheap server. Players join by a short code, with no accounts and no matchmaking, and a shared password or a list of who's allowed keeps it to invited people. Works the same in the desktop app and on the web.
- **The host leaving ends the visit.** No moving the host, and no joining a visit that's under way.
- **No pausing.** The menu doesn't stop the house. Fast simulation is for one player only.
- **The house is big enough for two as it is** (2026-11-29): 9 to 12 rooms, the loop, the yard. The risk is the other way: two keeping together make it small and safe, which is for the ghost to answer (it goes for whoever's alone), not a bigger map. What does crowd is the sightings, each placed for one person (below). Four only in 11 or 12 rooms, or more rooms then.
- **Solo stays as it is.** No AI partner for now. If one comes back, it takes an empty slot and uses the same code as a human officer.

## The other officer

From the partner plan, and still true with a person in the role:

- **Their light is how to tell them apart.** Another officer's flashlight is always on, so a light going by becomes normal. That's what the ghost uses later: somebody with no light at a window, or the other officer's shape in a doorway, unlit and not answering.
- **Never in the way of the ghost at a window.** Before anything is seen through a window (`pane`, `behind`, `pass`, `lurk`, its routine there), no other player may be in the frame. Generalised: a sighting is put on for whoever it's for, and the others have to be out of that view.
- **Their voice is something it can use.** It calls in as one officer and the others hear it. It asks one of them to go out the back or into a room, which can be told apart like `lure`.
- **No fight and no deaths seen.** At worst an officer goes quiet, and is found shaken.

## What changes in what's there

Everything assumes one person. Each of these needs a rule:

- **Who it's after**: each action picks one player. Prefer whoever's alone, quiet, or carrying its keepsake, so that splitting up is what it rewards. How aware it is of them (escalation.md) is kept for each player.
- **Sightings** (2026-11-29): drawing the ghost for everyone is the easy part, since it has a real position. What isn't is that nearly every sighting is written for one viewer: gone when looked at, the corner of the eye, never in their beam, its back to them, the gap on the line from their eyes, the trail's shadow ahead of them. So:
  - **First, every sighting is one player's**, and the others have to be out of view of it: one check added to each, the window rule everywhere. "Did you see that?" "See what?" is the doubt the game is built on, for free.
  - **The first demo has three shared** (2026-11-29), picked as the ones where the house really changes and nothing is aimed at one pair of eyes: crossing far down a hall (it keeps 4.5 m off already; "if watched" becomes anyone watching), `pass` seen by both from inside (nobody outside in the frame), and standing at the end of a hall until the lamp fails (gone soon after either looks). It only happens when both can already see the spot, so the ghost waits for that and it's rare by itself; one or two a visit at most. Otherwise it's the one-player version, so there's no second frequency to tune. The host times it, and each still gets their own sting and note, or none, by what they saw. Brief and far off, so that they argue over it ("was it facing us?") rather than settle it: two seeing it is certainty, and this game is doubt.
  - **Then a few more become shared, and stay rare**, so that both seeing it is the night's big moment. Already shared, since the house itself changes: steps, doors, bells, things thrown, lamps failing, wall shadows, `cast`, `pass`, crossing far down a hall; "looked at" becomes anyone looking. Shared with a rule each, for one staring while the other has it at the edge: standing at the end of a hall, peeking, `lurk`, `loom`, `waiting.ts`.
  - **Always one player's**: `gap`, `trail`, `present`, the hand, being taken, `lure`.
  - Roughly a few days for the out-of-view check, and a week more for the best five or six shared.
- **Noise**: one player running or on the radio covers quiet sounds for the other, by where each of them is.
- **Witness notes**: local to each player, from what they could have noticed.
- **The radio**: one dispatcher, call signs, and everyone hears the radio. Each player has their own menu. Dispatch remembers who told them what.
- **The hold, hiding, the hand**: for each player. At the front door dispatch counts every heart: one short means somebody's still inside, or something's holding a hand.
- **The child**: follows one player and is lost as before.
- **Doors, items, one hand**: the host decides. Two grabbing the same thing: the first to reach the host gets it.
- **The reading**: either can start it, and everyone inside has to be in the room.
- **The verdict and endings**: answered at the car by whoever's there first. Endings say who came out.

## What has to be made

- **A body for the other player**, made in code: walking, crouching, a flashlight held, a hand going up for the radio.
- **Their flashlight can't be a real light.** Materials are already at nine lights (CLAUDE.md), and one more would change shaders in play. A beam cone and a glow, with brightness moving on curtains and glass.
- **Voice**: push-to-talk over the walkie, which the ghost can jam as it does the radio, and maybe near voices without it. Later, and only if every player agrees: the ghost playing back a piece of a player's real voice. That's the title, so it's the feature to work towards.
- **A lobby**: create, join by code, ready, and the host's settings (how it takes to you, warnings).
- **Testing**: `smoke` and `drive.mjs` with two windows joined to each other.

## Order

1. Relay and lobby. Both build the house from the case number.
2. Seeing each other: bodies, fake flashlights, footsteps.
3. The host's state sent out: the ghost, doors, items, sounds at places.
4. The ghost knowing there are two: who it's after, sightings, the hold, hiding.
5. The radio with two officers, then voice.
6. The ghost using the other player: their voice, their shape with no light, a report from them that isn't theirs.

## Next

- **A guest's radio** (step 5): they hear the host's, and have no menu of their own; `walkie.ts` and `calling.ts` ignore their keys.

## Pitfalls known before building

- What's made for the other player in play goes in `rehearsal.ts`. Indoors they need `lightIn` as they change rooms, or `sight.ts` won't draw them. They stay out of `house.meshes`, or the moon shadows coarsen.
- Delays already run on `world.clock`. Only the host's clock counts.
- Sounds at places are made from the host's events, so each player hears them from where they are.

## Open

- Whether voice is in the first demo, or the walkie stays the scripted lines.
- Call signs, and whether the officers' synthetic voices differ.
- How much quieter the house gets with both in one room.
- **Whose progress runs the visit** (2026-11-30). Everything carried between visits is kept in each player's browser: the first visit's single loop (`isFirstVisit`), the lesson, hints, Marsh, lines left standing, the record. Two players may be at different points: one on their first visit, the other on their tenth. Leaning: the host's record decides the visit (first-visit rules, the child, lures, being taken), and each player still gets their own hints and their own first-time lines. Otherwise a newcomer's first visit is spoiled, or a veteran's is made simple.
- **A person as dispatch changes the twist** (2026-11-30). If the second player is dispatch, the ghost speaking as dispatch is speaking as a friend: the best fright there could be. But the lesson, the tape, the readback, the open line and the dispatch lines all assume the game is dispatch. Which of those the person does, which stay scripted, and how the ghost gets between them is the real work, more than the networking.
- **Two players have to talk** (2026-11-30). Nothing on screen says which lines were the ghost any more (`play.md`, "Nothing is stamped"), so with two the doubt is argued out loud ("was that you?"). Keep it that way: no shared panel that settles it.
