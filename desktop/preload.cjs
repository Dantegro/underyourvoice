// What the game may ask of the desktop app: `window.desktop` in `src/desktop.ts`. Its absence is how the game knows it's on the web.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  quit: () => ipcRenderer.send("quit"),
  isFullScreen: () => ipcRenderer.sendSync("is-fullscreen"),
  setFullScreen: (on) => ipcRenderer.send("set-fullscreen", on),
  onFullScreen: (then) => ipcRenderer.on("fullscreen", (_event, on) => then(on)),
  setQuitWords: (words) => ipcRenderer.send("quit-words", String(words)),
});
