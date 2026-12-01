// The built game, joined through the real relay (Fly, `.env`), where `together.mjs` is the dev server and its own relay.
// A build has none of the dev server's handles, so this only does what a player can: opens a visit, joins it with the
// code, goes in, and turns to look. It builds into out/hosted, serves that, and needs nothing else running.
//   node scripts/hosted.mjs            builds first
//   node scripts/hosted.mjs --window   in windows, where the machine's DNS lets a windowed test browser reach the relay
//   node scripts/hosted.mjs --keep     leaves both open at the end
// It fails if the relay can't be reached, the two don't end up in one visit, or either window has an error. It prints how
// long a message takes from one player to the other by way of the relay, which is the delay a guest feels on a door.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const out = "out/hosted";
const port = 5180;
mkdirSync(out, { recursive: true });
const relay = /^VITE_RELAY=(.+)$/m.exec(readFileSync(".env", "utf8"))?.[1]?.trim();
if (!relay) {
  console.error("No VITE_RELAY in .env.");
  process.exit(1);
}

const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) problems.push(what);
};

// How long the relay takes, with nothing of the game in the way: two bare lines, one message each way, a few times over.
async function delay() {
  const open = (first) =>
    new Promise((done, fail) => {
      const socket = new WebSocket(relay);
      socket.onerror = () => fail(new Error("no answer"));
      socket.onopen = () => socket.send(JSON.stringify(first));
      socket.onmessage = (e) => done({ socket, message: JSON.parse(e.data) });
    });
  const began = Date.now();
  const host = await open({ t: "host" });
  const woke = Date.now() - began;
  const guest = await open({ t: "join", code: host.message.code });
  const times = [];
  for (let i = 0; i < 12; i++) {
    const sent = performance.now();
    await new Promise((done) => {
      guest.socket.onmessage = (e) => JSON.parse(e.data).t === "probe" && done();
      host.socket.send(JSON.stringify({ t: "probe" }));
    });
    times.push(performance.now() - sent);
  }
  host.socket.close();
  guest.socket.close();
  times.sort((a, b) => a - b);
  return { woke, median: times[6], worst: times[11] };
}

console.log(`relay: ${relay}`);
try {
  const { woke, median, worst } = await delay();
  console.log(`the relay answered in ${woke} ms, and passes a message on in ${median.toFixed(0)} ms (worst of twelve ${worst.toFixed(0)} ms)`);
  check(median < 400, "the relay passes a message on quickly enough to play by");
} catch (error) {
  check(false, `the relay answers (${error.message})`);
  process.exit(1);
}

console.log("building...");
const built = spawnSync("npx", ["vite", "build", "--base=./", "--outDir", out, "--emptyOutDir"], { shell: true, encoding: "utf8" });
if (built.status !== 0) {
  console.error(built.stdout, built.stderr);
  process.exit(1);
}
const server = spawn("npx", ["vite", "preview", "--outDir", out, "--port", String(port), "--strictPort"], { shell: true, stdio: "ignore" });
const base = `http://localhost:${port}/`;
for (let i = 0; i < 50; i++) {
  if (await fetch(base).then((r) => r.ok, () => false)) break;
  await new Promise((done) => setTimeout(done, 200));
}

// Without a window: on this machine Portmaster won't let Playwright's windowed Chromium look the relay's name up (not even
// through a proxy), where Node, the same Chromium without a window, and a player's own browser all can. Without a window it
// draws on the processor unless told to use the graphics card, which these flags do (the RTX 4060, by Direct3D 11).
const browser = await chromium.launch({
  headless: !args.includes("--window"),
  args: ["--mute-audio", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu"],
});
async function officer(name) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 640 } });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 400)));
  // A window that isn't in front is refused the mouse, so capture is faked, as in smoke.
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
  return { name, page, errors };
}
const ready = (page) => page.waitForFunction(() => document.getElementById("menu")?.classList.contains("ready"), null, { timeout: 240000 });
const status = (page) => page.evaluate(() => document.getElementById("together-status").textContent);

const host = await officer("host");
const guest = await officer("guest");
try {
  await Promise.all([host.page.goto(base), guest.page.goto(base)]);
  await Promise.all([ready(host.page), ready(guest.page)]);
  for (const { page } of [host, guest]) {
    await page.mouse.click(550, 320);
    await page.waitForTimeout(1500);
    await page.click("#together-open");
  }
  await host.page.click("#host");
  await host.page.waitForFunction(() => /code: \w{5}/.test(document.getElementById("together-status").textContent), null, { timeout: 20000 });
  const code = /code: (\w{5})/.exec(await status(host.page))[1];
  check(true, `the built game opens a visit on the relay (${code})`);
  await guest.page.fill("#join-code", code);
  await guest.page.click("#join");
  await guest.page.waitForURL(/join=/, { timeout: 20000 });
  await ready(guest.page);
  await host.page.waitForFunction(() => /at the car/.test(document.getElementById("together-status").textContent), null, { timeout: 120000 });
  check(true, "the guest joins with the code, builds the host's house, and the host is told they're at the car");
  for (const { page } of [host, guest]) {
    if (await page.isVisible("#panel-together")) await page.click("#panel-together .back");
    await page.click("#go");
    await page.waitForFunction(() => document.getElementById("menu").hidden, null, { timeout: 10000 });
  }
  check(true, "both go in");
  // The guest stands to the host's right at the door: turned left, the host is there, with their light.
  await guest.page.waitForTimeout(2500);
  await guest.page.mouse.move(550, 320);
  for (let i = 0; i < 12; i++) await guest.page.mouse.move(550 - 40 * (i + 1), 320, { steps: 2 });
  await guest.page.waitForTimeout(1200);
  await guest.page.screenshot({ path: `${out}/guest-looks-at-host.png` });
  await host.page.screenshot({ path: `${out}/host.png` });
  // A stretch of the visit, both connected: nothing goes wrong, and the line holds.
  await host.page.waitForTimeout(45000);
  check(!/gone dead|is over/.test(await guest.page.evaluate(() => document.body.innerText)), "the line between them holds for the first of the visit");
  for (const { name, errors } of [host, guest]) check(errors.length === 0, `no errors in the ${name}'s window${errors.length ? `: ${errors.slice(0, 3).join(" | ")}` : ""}`);
} catch (error) {
  problems.push(String(error));
  console.error(error);
  for (const { name, page, errors } of [host, guest]) console.error(name, await status(page).catch(() => "?"), errors.slice(0, 3).join(" | "));
}

console.log(problems.length ? `\n${problems.length} failed` : "\nall passed");
if (!args.includes("--keep")) {
  await browser.close();
  spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { shell: true });
}
process.exit(problems.length ? 1 : 0);
