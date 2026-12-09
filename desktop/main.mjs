// The desktop app: a window around the built game (`dist/`), served over app:// so that its module workers and fetches load.
//   npm run desktop            the dev server's game in the app, with dev tools
//   npm run build:desktop      the built game, packaged into release/
// --dev loads the dev server at 5173. For the scripts: GHOST_URL loads another address (not in a packaged app), GHOST_SIZE=1280x720 opens a window of that size
// instead of fullscreen, GHOST_MUTE silences it, GHOST_IGPU leaves it on the integrated graphics,
// and GHOST_SCRIPTED sets navigator.webdriver, as Playwright's Chromium has, so the game skips the drive there.
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from "electron";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const built = join(here, "..", "dist");
const { GHOST_URL, GHOST_SIZE, GHOST_MUTE, GHOST_IGPU, GHOST_SCRIPTED } = process.env;

if (GHOST_SCRIPTED) app.commandLine.appendSwitch("enable-automation");

// A laptop may give it the integrated graphics. The game asks for the other, unless it's measuring the weaker one.
app.commandLine.appendSwitch(GHOST_IGPU ? "force_low_power_gpu" : "force_high_performance_gpu");
// Drawing on the dedicated card through Direct3D 11, frames came at 20 a second however little they cost, even of an empty
// page (Electron 45 on the laptop's RTX 4060, not Playwright's Chromium). Through Direct3D 12 they come as fast as the screen.
// Only measured on the dedicated card, so left alone on the integrated one, and a player's own --use-angle=… wins.
if (!GHOST_IGPU && !app.commandLine.hasSwitch("use-angle")) app.commandLine.appendSwitch("use-angle", "d3d11on12");
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
/** Asked through the game's own Quit, which has already asked. */
let isQuitting = false;
// One game at a time: a second start brings the first to the front, and opens no window of its own while it quits. Only
// when packaged, or smoke and perf can't run while the dev app is open.
const isFirst = !app.isPackaged || app.requestSingleInstanceLock();
if (!isFirst) app.quit();

function open() {
  const [width, height] = GHOST_SIZE ? GHOST_SIZE.split("x").map(Number) : [1280, 720];
  const window = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    fullscreen: !GHOST_SIZE,
    title: "Under Your Voice",
    icon: join(here, "icon.png"),
    backgroundColor: "#000000",
    show: false,
    webPreferences: { preload: join(here, "preload.cjs"), devTools: !app.isPackaged, backgroundThrottling: false },
  });
  window.once("ready-to-show", () => window.show());
  if (GHOST_MUTE) window.webContents.setAudioMuted(true);
  // The credits' links: a site goes to the player's browser, the licences open in a window of their own.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("app://")) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#ffffff" } };
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  // The packaged game never leaves its own files: a link without a window of its own goes nowhere, rather than putting a site
  // where the game was, with `window.desktop` in it.
  window.webContents.on("will-navigate", (event, url) => {
    if (app.isPackaged && !url.startsWith("app://")) event.preventDefault();
  });
  // During a visit the page holds on to being closed, which Electron takes as no without asking. Closed some other way than
  // the game's Quit (Alt and F4), it's asked here, as the game's Quit would.
  window.webContents.on("will-prevent-unload", (event) => {
    const options = { type: "question", buttons: ["Quit", "Stay"], defaultId: 1, cancelId: 1, title: "Under Your Voice", message: "Quit?", detail: "The house keeps your place. You'll come round where you were." };
    if (isQuitting || dialog.showMessageBoxSync(window, options) === 0) event.preventDefault();
    isQuitting = false;
  });
  window.on("enter-full-screen", () => window.webContents.send("fullscreen", true));
  window.on("leave-full-screen", () => window.webContents.send("fullscreen", false));
  const dev = app.isPackaged ? null : (GHOST_URL ?? (process.argv.includes("--dev") ? "http://localhost:5173/" : null));
  if (dev && process.argv.includes("--dev")) window.webContents.openDevTools({ mode: "detach" });
  window.loadURL(dev ?? "app://game/index.html");
  return window;
}

Menu.setApplicationMenu(null);
ipcMain.on("quit", () => {
  isQuitting = true;
  app.quit();
});
ipcMain.on("set-fullscreen", (event, on) => BrowserWindow.fromWebContents(event.sender)?.setFullScreen(Boolean(on)));
ipcMain.on("is-fullscreen", (event) => (event.returnValue = BrowserWindow.fromWebContents(event.sender)?.isFullScreen() ?? false));
app.on("second-instance", () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window?.isMinimized()) window.restore();
  window?.focus();
});
app.on("window-all-closed", () => app.quit());

app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const path = normalize(join(built, decodeURIComponent(new URL(request.url).pathname)));
    // Nothing outside the game's own folder.
    if (path !== built && !path.startsWith(built + sep)) return new Response(null, { status: 404 });
    return net.fetch(pathToFileURL(path).toString());
  });
  if (isFirst) open();
});
