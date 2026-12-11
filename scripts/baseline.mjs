// Everything a pass over the game is judged from, recorded the same way each time into one folder, so that what it was before
// and what it is after can be put side by side. It runs the other scripts and gathers what they leave. Needs the dev server.
//
//   node scripts/baseline.mjs --out out/polish/before
//   node scripts/baseline.mjs --out out/polish/after --only play,perf
//
// Parts (`--only`, comma separated; all by default, in this order, about an hour and a half):
//   menu       the gate once loaded (and how long that took), then the title over 16 s            menu/
//   play       four whole visits played by the pacing bots in real time, drawn and filmed, a frame
//              every 10 s and what was noticed (`pacing --watch`): a first visit to the house, a
//              fifth one, the motel and the garage                                                  play/
//   tour       every room of each place, lamp lit and by flashlight (`tour.mjs`)                      tour/<site>/
//   sightings  every sighting by name, as contact sheets with how visible it was                      sightings/
//   figures    the ghost's builds, and the officer's own body                                       figures/, body/
//   ride       the drive there to each place                                                         ride/<site>/
//   home       the drive home after signing off                                                      home/
//   perf       what a frame costs in every room of each place, on both graphics cards, at the
//              user's screen size                                                                    perf-<card>-<site>.txt
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { browse } from "./launch.mjs";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const out = arg("out", null);
if (!out) throw new Error("--out <folder> is needed: out/polish/before or out/polish/after");
const PARTS = ["menu", "play", "tour", "sightings", "figures", "ride", "home", "perf"];
const only = arg("only", null)?.split(",") ?? PARTS;
const SITES = ["house", "motel", "station"];
/** The visits played: who plays, why it's there, which place and which visit of theirs it is. */
const VISITS = [
  { bot: "investigator", haunting: "grieving", site: "house", visit: 1 },
  { bot: "cautious", haunting: "unfinished", site: "house", visit: 5 },
  { bot: "rusher", haunting: "spiteful", site: "motel", visit: 3 },
  { bot: "investigator", haunting: "unaware", site: "station", visit: 3 },
];
const MINUTES = Number(arg("minutes", 10));
/** The user's screen, which the sharpness is worked out from. */
const SCREEN = "2560x1440";

mkdirSync(out, { recursive: true });
const failed = [];

/** Runs a script to the end, its output kept in the folder as well as shown. */
function run(label, command, cmdArgs) {
  console.log(`\n=== ${label}`);
  const r = spawnSync(command, cmdArgs, { encoding: "utf8", shell: process.platform === "win32", maxBuffer: 64 * 1024 * 1024 });
  const text = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  process.stdout.write(text.split("\n").slice(-6).join("\n") + "\n");
  if (r.status !== 0) failed.push(label);
  return text;
}

/** What a script left in its own folder, copied here, the old copy gone first. */
function gather(from, to) {
  if (!existsSync(from)) return failed.push(`${to}: nothing in ${from}`);
  rmSync(`${out}/${to}`, { recursive: true, force: true });
  cpSync(from, `${out}/${to}`, { recursive: true });
}

if (only.includes("menu")) {
  console.log("\n=== menu");
  mkdirSync(`${out}/menu`, { recursive: true });
  const { page, close } = await browse({ viewport: { width: 1280, height: 720 } });
  await page.goto("http://localhost:5173/", { waitUntil: "commit" });
  const loading = Date.now();
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 }).catch(() => failed.push("menu: never ready"));
  console.log(`ready after ${((Date.now() - loading) / 1000).toFixed(1)} s`);
  await page.screenshot({ path: `${out}/menu/0-gate.jpg`, type: "jpeg", quality: 85 });
  await page.keyboard.press("Space");
  for (const [i, wait] of [[1, 1500], [2, 5000], [3, 10000]]) {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${out}/menu/${i}-title.jpg`, type: "jpeg", quality: 85 });
  }
  await close();
}

if (only.includes("play"))
  for (const v of VISITS)
    run(`play: ${v.bot}, ${v.haunting}, ${v.site}, visit ${v.visit}`, "npm", ["run", "pacing", "--", "--bot", v.bot, "--haunting", v.haunting, "--site", v.site, "--visit", String(v.visit), "--minutes", String(MINUTES), "--watch", `${out}/play`]);

if (only.includes("tour"))
  for (const site of SITES) {
    run(`tour: ${site}`, "node", ["scripts/tour.mjs", "--site", site]);
    gather(`out/tour/${site}`, `tour/${site}`);
  }

if (only.includes("sightings")) run("sightings", "npm", ["run", "sightings", "--", "--out", `${out}/sightings`]);

if (only.includes("figures")) {
  run("figures", "npm", ["run", "figures"]);
  gather("out/figures", "figures");
  run("body", "npm", ["run", "body"]);
  gather("out/body", "body");
}

if (only.includes("ride"))
  for (const site of SITES) {
    rmSync("out/ride", { recursive: true, force: true });
    run(`ride: ${site}`, "node", ["scripts/ride.mjs", "--site", site]);
    gather("out/ride", `ride/${site}`);
  }

if (only.includes("home")) {
  rmSync("out/ride", { recursive: true, force: true });
  run("home", "npm", ["run", "endings", "--", "signed", "--drive"]);
  gather("out/ride", "home");
}

if (only.includes("perf"))
  for (const card of ["dgpu", "igpu"])
    for (const site of SITES) {
      const text = run(`perf: ${card}, ${site}`, "npm", ["run", "perf", "--", "--site", site, "--screen", SCREEN, ...(card === "igpu" ? ["--igpu"] : [])]);
      writeFileSync(`${out}/perf-${card}-${site}.txt`, text);
    }

console.log(failed.length ? `\nDone, with ${failed.length} that failed or left nothing: ${failed.join("; ")}` : "\nDone, all of it.");
process.exit(failed.length ? 1 : 0);
