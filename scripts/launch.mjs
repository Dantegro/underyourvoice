// What smoke and perf run the game in: Playwright's Chromium, or with --desktop the desktop app (`desktop/main.mjs`), which
// they point at the same dev server. The app has one window, used for every page and never closed until the end.
import { _electron, chromium } from "playwright-core";

export async function launch({ desktop = false, headless = false, igpu = false, width = 1280, height = 720 }) {
  if (!desktop) {
    const browser = await chromium.launch({ headless, args: ["--mute-audio", ...(igpu ? [] : ["--force_high_performance_gpu"])] }).catch((error) => {
      console.error(String(error).split("\n")[0], "\nInstall its browser with: npx playwright-core install chromium");
      process.exit(1);
    });
    return { open: (options) => browser.newPage(options), release: (page) => page.close(), close: () => browser.close() };
  }
  const env = { ...process.env, GHOST_URL: "about:blank", GHOST_SIZE: `${width}x${height}`, GHOST_MUTE: "1" };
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
