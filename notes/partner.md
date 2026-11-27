# Partner

Planned on 2026-11-27, nothing built yet. A second officer from the same car. The player was scared enough alone to put off testing, and a partner seen walking beside them all night would settle the fear the game is built on. So the partner is mostly outside, and inside only for a while when called: company that's away most of the time and could be gone when wanted.

## Decided

- **A body in the house, not a voice.** A partner only on the radio is dispatch again. What only a partner gives: a light crossing a window, steps outside, someone the ghost can copy in voice and shape, and someone who can be lost.
- **Outside most of the time** (roughly two thirds): walking the yard with a flashlight, checking the back and the windows. They don't take over the player's work: no reading, no papers or keepsakes, no say on the verdict.
- **Inside when called, and not at once.** From the yard through the front door takes them a while, so calling isn't an instant way out. They go back out after a while, saying where they're going.
- **Never in the way of the ghost at a window.** Before anything is seen from outside a window (`pane`, `behind`, `pass`, `lurk` through a window, its routine at a window), the partner has to be well away from it and out of the player's view through it. While it's showing, they don't walk into view. Two figures outside the window spoil both.
- **Their light is how to tell them apart.** The partner's flashlight is always on. Seeing a light go past outside becomes normal, and that's what the ghost uses later: somebody at the window with no light, or the partner's shape in a doorway, unlit, not answering.
- **They see some and get some wrong**, like witness notes and the child: they only report what they could have noticed from where they really were ("a window on your side just went up"), and are sometimes wrong.
- **No fight, no deaths seen.** At worst they go quiet, and are found shaken, or not at all until morning.
- **A choice in the menu**, not rolled from the case, since it's about how much company someone wants. Whatever's random about them comes after the house is built, so `?case=` stays the same house.

## How it's built (in order)

1. **Outside only**: arrive together; they walk a loop around the house with a lit flashlight, footsteps, check in on the radio and report what they could hear outside. The window rule. The menu choice. The player can go out and find them.
2. **Coming in**: called on the radio, they come through the front door (held shut by an angry ghost, it stops them too: "door won't open"), follow or wait, and leave again. With them in the room most sightings don't happen, except ones they wouldn't see (behind the player, in the corner of the eye). Inside, they give a hidden player away, like the child.
3. **The ghost uses them**: their voice on the radio, asking the player out the back or into a room (as `lure` does for dispatch, and told apart the same way); their shape without a light; a report from them that isn't theirs. New entries in `ACTIONS`, placed in `rhythm.ts`.
4. **Losing them**: they stop answering; found or not; what the endings and the log make of it.

## Pitfalls known before building

- **Their flashlight can't be a real light.** Every material allows five lights (two lamps, the player's flashlight, moon, ambient), and another would change shaders mid-play. A beam cone and a glow, with a moving brightness on curtains and glass, have to do.
- **Getting about**: `Ghost.route` is indoors only. Outside they need their own loop around the outline, and between the two, the front door.
- **What's made for them in play** needs adding to `rehearsal.ts`; anything indoors needs `lightIn` as they change rooms, so `sight.ts` draws them; they stay out of `house.meshes`, or the moon shadows coarsen.
- **Everything assumes one person**: what the ghost notices, the hold, hiding, the hand, the hearts dispatch counts at the door. Each step above has to say what the partner changes in it.
- **Their voice** is a new setting in `speech.ts`, plainly not the player's or dispatch's.

## Open

- How the player calls them: lines under the walkie's menu, or their own.
- Whether the demo has them lost (step 4), or stops at 3.
- Whether the menu choice starts with them on.
- How much quieter the house gets with them in the room.
- A name and how they sound.
- Needs playing: whether the yard at night with a light going round it is company or just a distraction, and whether coming in takes too long when frightened.
