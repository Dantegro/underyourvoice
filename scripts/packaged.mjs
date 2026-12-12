// The packaged app, after `npm run build:desktop`: does it start, load, go in, play half a minute without console errors,
// keep what it's told across a restart, and quit from the title. It has no dev tools or dev globals, so that's all it can see.
// Each start prints how long it took to the title, the built game's load as a player of the app gets it.
//   npm run packaged
import { existsSync } from "node:fs";
import { _electron } from "playwright-core";

const exe = "release/win-unpacked/Under Your Voice.exe";
if (!existsSync(exe)) {
  console.error(`No ${exe}. Build it with npm run build:desktop.`);
  process.exit(1);
}
const env = { ...process.env, GHOST_SIZE: "1280x720", GHOST_MUTE: "1", GHOST_SCRIPTED: "1" };
const problems = [];
const step = (what) => console.log(`  ${what}`);

async function start() {
  const app = await _electron.launch({ executablePath: exe, env });
  const page = await app.firstWindow();
  // A window that isn't in front is refused the mouse, so capture is faked, as in smoke. The page is loaded again for it.
  await page.addInitScript(() => {
    let locked = null;
    const changed = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
    Object.defineProperty(Document.prototype, "pointerLockElement", { get: () => locked, configurable: true });
    Element.prototype.requestPointerLock = function () {
      locked = this;
      changed();
      return Promise.resolve();
    };
    Document.prototype.exitPointerLock = () => {
      locked = null;
      changed();
    };
  });
  // Listening before the reload, or what goes wrong while it loads is never seen.
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e)));
  const from = Date.now();
  await page.reload();
  await page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 180000 });
  // The built game's load, which the dev server's (`load.mjs`) isn't: bundled, minified and from app:, as a player gets it.
  step(`at the title in ${((Date.now() - from) / 1000).toFixed(1)} s`);
  return { app, page, errors };
}

step("starting");
const first = await start();
const where = await first.page.evaluate(() => ({ protocol: location.protocol, desktop: typeof window.desktop }));
if (where.protocol !== "app:") problems.push(`served from ${where.protocol}, not app:`);
if (where.desktop !== "object") problems.push("window.desktop is missing");
await first.page.mouse.click(640, 360);
await first.page.waitForTimeout(2500);
step("going in");
await first.page.click("#go");
await first.page.waitForFunction(() => document.getElementById("menu").hidden, null, { timeout: 30000 }).catch(() => problems.push("never went in"));
step("playing for 30 s");
await first.page.waitForTimeout(30000);
await first.page.evaluate(() => localStorage.setItem("under-your-voice.packaged-check", "kept"));
problems.push(...first.errors.map((e) => `first run: ${e}`));
// Mid-visit, closing the window asks first. The game's own Quit has asked already.
step("quitting mid-visit");
const firstClosed = new Promise((resolve) => first.app.on("close", resolve));
// The window may close before the answer comes back, which is what's wanted.
await first.page.evaluate(() => window.desktop.quit()).catch(() => {});
if (!(await Promise.race([firstClosed.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 10000))]))) {
  problems.push("Quit mid-visit didn't close it");
  first.app.process().kill();
}

step("restarting");
const second = await start();
const kept = await second.page.evaluate(() => localStorage.getItem("under-your-voice.packaged-check"));
if (kept !== "kept") problems.push("saved data was lost on restart");
await second.page.evaluate(() => localStorage.removeItem("under-your-voice.packaged-check"));
await second.page.mouse.click(640, 360);
step("quitting from the title");
const closed = new Promise((resolve) => second.app.on("close", resolve));
await second.page.click("#quit", { timeout: 15000 }).catch((error) => {
  // Closing before the click is answered is what's wanted. Anything else, such as no button, is a problem.
  if (!/closed/i.test(String(error))) problems.push(`couldn't click Quit: ${String(error).split("\n")[0]}`);
});
const quit = await Promise.race([closed.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 10000))]);
if (!quit) {
  problems.push("Quit on the title didn't close it");
  second.app.process().kill();
}
problems.push(...second.errors.map((e) => `second run: ${e}`));

console.log(problems.length ? `FAILED\n  ${problems.join("\n  ")}` : "ok: starts, plays, keeps its data, quits");
process.exit(problems.length ? 1 : 0);
