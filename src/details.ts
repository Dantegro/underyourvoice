import type { Dispatch } from "./dispatch";
import type { Ghost } from "./ghost";
import type { LeftSign } from "./signs";
import type { World } from "./world";

/** Everything that was made up for this visit, for the menu. Gives it all away. */
export function describeVisit(world: World, ghost: Ghost, dispatch: Dispatch, signs: LeftSign[]) {
  const { past } = world;
  const { temperament } = ghost;
  const likes = Object.entries(temperament.likes).sort((a, b) => b[1] - a[1]);
  const file = Array.from({ length: dispatch.clueCount }, (_, i) => `  ${dispatch.clue(i)}`);
  return [
    `Ghost: ${temperament.name}`,
    `Favorite room: ${ghost.favorite.name}`,
    `Now: ${ghost.room.name}, agitation ${percent(ghost.agitation)}`,
    `Hold: stage ${world.hold.stage} of 3, ${percent(world.hold.level)}`,
    `Passes for you: ${percent(world.claim.level)}`,
    `Nature: aggression ${percent(temperament.aggression)}, activity ${temperament.activity}, drawn to you ${temperament.approach}`,
    `Wants: ${ghost.want.what}`,
    `Looks for you by: ${ghost.sense}`,
    `Knows of you: ${world.habits.summary}`,
    `Likes: ${likes.map(([name, weight]) => `${name} ${weight}`).join(", ")}`,
    "",
    `Left standing: ${world.statement.standing.map((s) => s.text).join(" / ") || "nothing"}`,
    "",
    `Past: ${past.happening}, ${past.household}, ${past.place.name}, ${past.year}`,
    `  ${past.truth}`,
    `And, over with: ${past.other.happening}, ${past.other.household}, ${past.other.place.name}, ${past.other.year}`,
    `Grown since: ${world.seep.grown}`,
    ...past.cuttings.map(({ year, headline }) => `Cutting: ${year}, ${headline}`),
    ...past.pages.map((page) => `Page: ${page.filter(Boolean).join(" ")}`),
    "",
    "Dispatch's file, in order:",
    ...file,
    "",
    "Signs:",
    ...signs.map(({ name, room }) => `  ${name} (${room.name})`),
  ].join("\n");
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
