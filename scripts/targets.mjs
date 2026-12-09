// What a visit is held to, for a public demo. A target about a time past the end of a shorter visit (`--quick`, a person who
// stopped early) isn't failed for not getting there, only for getting there wrong. shared by `pacing.mjs` (bots) and `record.mjs` (a person playing), so the two are
// judged the same. `who` limits a target to some playstyles; a recorded visit counts as "person".
/** What a run is held to, in seconds from going in. `who` limits a target to some bots. */
export const TARGETS = [
  { name: "something to notice within 90 s", check: (r) => r.firstNoticed !== null && r.firstNoticed <= 90 },
  { name: "no quiet stretch over 75 s after the first minute", check: (r) => r.longestQuiet <= 75, show: (r) => `${r.longestQuiet.toFixed(0)} s` },
  { name: "first search 2.5-8 min", who: (b) => b !== "leaver", check: (r) => (r.firstSearch === null ? r.length < 480 : r.firstSearch >= 150 && r.firstSearch <= 480), show: (r) => (r.firstSearch === null ? "none" : `${(r.firstSearch / 60).toFixed(1)} min`) },
  // The last stage is brought on, and it's the end (2026-12-08, `Hold.bringOn`, `shift.ts`): by what they did (every call caught,
  // the reading asked for, it leaving as them) or by the night running out. It was reached at eight or nine minutes of twenty and
  // went on until they left. Now it's the last few minutes of whatever the visit was: three and a half, a minute to be out, and
  // being carried out if they aren't.
  { name: "the last stage is at most 5.5 min of the visit", check: (r) => r.stages[3] === undefined || r.length - r.stages[3] <= 330, show: (r) => (r.stages[3] === undefined ? "never" : `${((r.length - r.stages[3]) / 60).toFixed(1)} min of ${(r.length / 60).toFixed(1)}`) },
  { name: "last stage not before 6 min, unless every call was caught", who: (b) => b !== "leaver", check: (r) => r.stages[3] === undefined || r.stages[3] >= 360 || r.complete, show: (r) => stageAt(r, 3) },
  // A careful player's visit is longer than 15 minutes: by then it should be working against them, not yet have them.
  { name: "cautious: second stage by 15 min", who: (b) => b === "cautious", check: (r) => r.stages[2] !== undefined || r.length < 900, show: (r) => stageAt(r, 2) },
  { name: "something taken by 10 min", who: (b) => b !== "leaver", check: (r) => r.takings.some((t) => t.at <= 600) || r.length < 600, show: (r) => r.takings.map((t) => `${t.what}@${(t.at / 60).toFixed(1)}`).join(" ") || "none" },
  { name: "leaver: a sighting, a silence and a search", who: (b) => b === "leaver", check: (r) => r.sightings > 0 && r.silences > 0 && r.searches > 0, show: (r) => `${r.sightings} sightings, ${r.silences} silences, ${r.searches} searches` },
  // The first time it lets them be, so twice is losing time once: more than that and hiding isn't worth learning.
  // Once it has noticed them, most of what it does goes somewhere (`thread.ts`, 2026-12-05): it was 0 to 20%, a shuffle. Unaware,
  // mostly about its own business, runs 35-70% and now and then lower, so the floor is 30%. Short
  // visits that hardly got past the first stage aren't held to it.
  { name: "directed threads 30%+ of what builds, once it has noticed them", check: (r) => r.directed == null || r.stages[1] === undefined || r.length - r.stages[1] < 120 || r.directed >= 0.3, show: (r) => (r.directed == null ? "-" : `${Math.round(r.directed * 100)}%`) },
  // The first thing of its undone is done again (`Answers`, 2026-12-05): one sure cause and effect a visit.
  { name: "the first thing undone answered within 90 s", check: (r) => r.firstUndone == null || (r.firstUndoAnswer !== null && r.firstUndoAnswer - r.firstUndone <= 90) || r.length - r.firstUndone < 90, show: (r) => (r.firstUndone == null ? "-" : r.firstUndoAnswer === null ? "never" : `${(r.firstUndoAnswer - r.firstUndone).toFixed(0)} s`) },
  // Leaving as them (`claim.ts`), which only the third visit on can come to (`pacing --visit 3`): the end of a visit, never
  // its middle, and never the end for somebody who reads their log back and takes its calls off. Measured 2026-12-06: it signs
  // off in 11 of 32 fifteen-minute second visits (the rusher's 5 of 8, the investigator's 3), at 10 to 14 min, is beaten in 10
  // of 14 tries (the first heart mostly too fast, the second in time), and gets out in 3 of the 32.
  { name: "it doesn't sign off as them before 7 min", check: (r) => !r.claim?.began.length || r.claim.began[0].t >= 420, show: (r) => `${(r.claim.began[0].t / 60).toFixed(1)} min` },
  { name: "investigator: it doesn't get out as them", who: (b) => b === "investigator", check: (r) => (r.claim?.taken ?? null) === null, show: (r) => `${(r.claim.taken / 60).toFixed(1)} min` },
  { name: "cautious: found at most twice", who: (b) => b === "cautious", check: (r) => r.found <= 2, show: (r) => `${r.found}` },
];
export const stageAt = (r, n) => (r.stages[n] === undefined ? "never" : `${(r.stages[n] / 60).toFixed(1)} min`);

/**
 * How each of `pacing.mjs`'s bots plays, set beside what a person did by `record.mjs`. speed m/s; stay [min, max] s in a room; light: always on, off when standing, or off and the room's lamp on;
 * radio seconds between calls to dispatch (0 never); onSilence: hide, dark (light off, stand still) or nothing; fear: how much of
 * a fright what they notice is; carries its things; throws things about; follows what it hears; camps in one room; leaves early.
 * As a person would: `react` seconds before doing anything about a silence, and `slips` how often they don't (miss it, forget the
 * light); `obeys` how often they go where dispatch's voice sends them, true or not; `callsOut` seconds between calling out loud.
 * Speeds go with the game's (`WALK`, `RUN` in player.ts): three quarters of a walk, a little under a creep, and a run. At the walk of 1.9 they
 * were 1.4 and 0.9, and left there when it became 1.6 with a shorter stride, they stepped a quarter more often than they had,
 * which the house heard: searches before 2.5 min and the quick runs' WARNs from 4 to 11 (2026-12-09).
 */
export const BOTS = {
  wander: { speed: 1.2, stay: [4, 18], light: "on", radio: 0, onSilence: null, fear: 0, undoes: true },
  still: { speed: 1.2, stay: [20, 60], light: "on", radio: 0, onSilence: null, fear: 0, undoes: true },
  cautious: { react: [1, 3], slips: 0.1, obeys: 0.6, callsOut: 0,  catches: 0.5, speed: 0.75, stay: [8, 22], light: "standing", radio: 150, onSilence: "hide", fear: 0.3, undoes: true },
  investigator: { react: [0.8, 2.5], slips: 0.2, obeys: 0.4, callsOut: 150,  catches: 0.85, speed: 1.2, stay: [4, 14], light: "on", radio: 60, onSilence: "away", fear: 0.15, carries: true, follows: true, undoes: true },
  rusher: { react: [2, 5], slips: 0.5, obeys: 0.7, callsOut: 120,  catches: 0.25, speed: 3, stay: [1, 5], light: "on", radio: 90, onSilence: null, fear: 0.1, throws: true, running: true },
  camper: { react: [1, 3], slips: 0.15, obeys: 0.2, callsOut: 0,  catches: 0.5, speed: 1.2, stay: [90, 150], light: "lamp", radio: 70, onSilence: "hide", fear: 0.25, camps: true },
  leaver: { react: [1.5, 4], slips: 0.4, obeys: 0.5, callsOut: 200,  catches: 0.4, speed: 1.2, stay: [4, 14], light: "on", radio: 90, onSilence: "dark", fear: 0.2, leaves: [4, 6] },
};
