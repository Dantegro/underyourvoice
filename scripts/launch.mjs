// What smoke and perf run the game in: Playwright's Chromium, or with --desktop the desktop app (`desktop/main.mjs`), which
// they point at the same dev server. The app has one window, used for every page and never closed until the end.
import { _electron, chromium } from "playwright-core";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

// Loading a visit is most of what any check costs, and two thirds of loading was the browser starting from nothing: every
// shader worked out again and every file fetched again (24 s, against 7 s with what it had kept; 2026-12-08). So each test
// browser gets a profile of its own out of `out/chromium/`, kept between runs, with what the game saves wiped from it first:
// a visit never finds another's. `GHOST_COLD=1` starts from nothing as before, which is what somebody's first load is.
const PROFILES = "out/chromium";
const SAVED = ["Local Storage", "Session Storage", "IndexedDB", "Sessions"];
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
/** Left by a run that was stopped. One only just made and not yet written in isn't. */
const stale = (lock) => {
  try {
    const pid = Number(readFileSync(lock, "utf8"));
    return pid > 0 && !alive(pid);
  } catch {
    return false;
  }
};
/** Takes a stale lock away. One process at a time, looking again once it's the one: another may have just made it its own. */
function clear(lock) {
  const claim = `${lock}.claim`;
  try {
    writeFileSync(claim, "", { flag: "wx" });
  } catch {
    return;
  }
  try {
    if (stale(lock)) rmSync(lock, { force: true });
  } finally {
    rmSync(claim, { force: true });
  }
}
/** A profile nobody's using, taken until `free`: two browsers can't share one. */
function profile() {
  mkdirSync(PROFILES, { recursive: true });
  for (let i = 0; ; i++) {
    const dir = `${PROFILES}/${i}`;
    const lock = `${dir}.lock`;
    if (stale(lock)) clear(lock);
    try {
      writeFileSync(lock, String(process.pid), { flag: "wx" });
    } catch {
      continue;
    }
    for (const kept of SAVED) rmSync(`${dir}/Default/${kept}`, { recursive: true, force: true });
    return { dir, free: () => rmSync(lock, { force: true }) };
  }
}

/** One Chromium window with one page: `page`, and `close`. Options besides `headless` and `args` are the page's (viewport, recordVideo). */
export async function browse({ headless = false, args = [], ...options } = {}) {
  if (process.env.GHOST_COLD) {
    const browser = await chromium.launch({ headless, args });
    return { page: await browser.newPage(options), close: () => browser.close() };
  }
  const { dir, free } = profile();
  try {
    const context = await chromium.launchPersistentContext(dir, { headless, args, ...options });
    return { page: context.pages()[0] ?? (await context.newPage()), close: () => context.close().finally(free) };
  } catch (error) {
    free();
    throw error;
  }
}

export async function launch({ desktop = false, headless = false, igpu = false, width = 1280, height = 720 }) {
  if (!desktop) {
    // Each page its own window and profile: what one visit saves, the next mustn't find.
    const open = new Map();
    const args = ["--mute-audio", ...(igpu ? [] : ["--force_high_performance_gpu"])];
    return {
      open: async (options) => {
        const window = await browse({ headless, args, ...options }).catch((error) => {
          console.error(String(error).split("\n")[0], "\nInstall its browser with: npx playwright-core install chromium");
          process.exit(1);
        });
        open.set(window.page, window);
        return window.page;
      },
      release: async (page) => {
        await open.get(page)?.close();
        open.delete(page);
      },
      close: async () => {
        for (const window of open.values()) await window.close();
      },
    };
  }
  const env = { ...process.env, GHOST_URL: "about:blank", GHOST_SIZE: `${width}x${height}`, GHOST_MUTE: "1", GHOST_SCRIPTED: "1" };
  if (igpu) env.GHOST_IGPU = "1";
  const app = await _electron.launch({ args: ["."], env });
  const window = await app.firstWindow();
  // Let go of before the next visit: its listeners, and the game, so that nothing of it is heard by the next one's.
  const release = async (page) => {
    page.removeAllListeners("console");
    page.removeAllListeners("pageerror");
    await page.goto("about:blank");
  };
  return { open: async () => window, release, close: () => app.close() };
}
