// What it has with it (`Person.carries`): for each of the eight people it can have been, that what it carries is set the
// same for its sounds, and that what's seen on the figure is there, unlit when nothing's on it and caught by the flashlight
// when it's aimed at it (keys, watch), or glowing by itself (a cigarette). A pull toy or drip stand is heard only.
//
//   node scripts/carried.mjs [--case 12345]
import { open } from "./drive.mjs";

const arg = (name, otherwise) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? otherwise : process.argv[i + 1];
};
const caseNumber = Number(arg("case", 12345));
const failed = [];
const expect = (ok, what) => ok || failed.push(what);
const OWN = { child: "wheels", "old man": "watch", lodger: "ember", patient: "wheels", father: "ember", "old woman": "watch", landlord: "keys", nurse: "keys" };

for (const who of ["landlord", "old man", "lodger", "child"]) {
  const game = await open({ query: `weather=clear&rooms=12&who=${encodeURIComponent(who)}`, caseNumber, lights: "keep" });
  const seen = await game.run(async () => {
    const { world, figure, audio } = window;
    const carries = world.person.carries;
    const thing = figure.belonging;
    const player = world.player;
    // The figure a couple of metres ahead of the player, shown, nothing on it.
    if (player.flashlightOn) player.toggleFlashlight();
    const cam = player.camera;
    const ahead = new cam.position.constructor(cam.position.x, 0, cam.position.z + 2);
    cam.rotation.set(0, 0, 0);
    figure.root.position.copyFrom(ahead);
    figure.show();
    const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await frame();
    const dark = thing ? thing.mat.emissiveColor.r : null;
    // Now the light on it.
    player.toggleFlashlight();
    await frame();
    const glint = thing ? figure.glint(thing.mesh.getAbsolutePosition()) : null;
    const lit = thing ? thing.mat.emissiveColor.r : null;
    figure.hide();
    return { carries, sounds: audio.belongings, kind: thing?.kind ?? null, dark, glint, lit };
  });
  console.log(who, seen);
  expect(seen.carries === OWN[who], `${who}: carries ${seen.carries}, not ${OWN[who]}`);
  expect(seen.sounds === seen.carries, `${who}: its sounds have ${seen.sounds}`);
  if (seen.carries === "wheels") expect(seen.kind === null, `${who}: wheels shown on the figure`);
  else expect(seen.kind === seen.carries, `${who}: ${seen.carries} not on the figure`);
  if (seen.kind === "ember") expect(seen.dark > 0.3, `${who}: the cigarette doesn't glow`);
  if (seen.kind === "keys" || seen.kind === "watch") {
    expect(seen.dark === 0, `${who}: ${seen.kind} shows with no light on it`);
    expect(seen.glint > 0.1 && seen.lit > 0, `${who}: ${seen.kind} not caught by the flashlight (${seen.glint})`);
  }
  await game.close();
}
if (failed.length) {
  console.log("FAIL");
  for (const f of failed) console.log("  " + f);
  process.exit(1);
}
console.log("ok");
