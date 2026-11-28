# Desktop

Built on 2026-11-28. The full game goes out as a desktop app in Electron, and the public demo stays in the browser. Both come from this one codebase. A fork would mean every fix made twice, and the demo is the same game.

## Why Electron, not Godot

- Godot can't run any of this: all 43,000 lines would be rewritten, some 3 to 6 weeks before it's back where it is. Electron runs the game as it is.
- In the app the RTX holds 144 fps in every room at about 3 ms of processor and 3.5 ms of graphics card a frame, the same as the browser, so there's room for more content and better art. What will change the look most is real models and textures in place of the code-made ones, and Babylon loads those as well as Godot does.
- Testing stays as deep: Playwright drives Electron as it does the browser, and `smoke` and `perf` run in either.
- What would make Godot worth it after all: consoles, or lighting Babylon can't reasonably do (real-time global illumination). Neither is a goal. If one becomes one, port before adding much more.

## How it's built

- **One codebase, three builds**: `npm run build` (the web), `npm run build:demo` (the web demo, `--mode demo`), `npm run build:desktop` (the app, into `release/`: an installer and `win-unpacked/`). `npm run desktop` opens the dev server's game in the app, with dev tools.
- **The Electron side is kept apart** in `desktop/`: `main.mjs` (the window, the graphics card, the protocol, quitting) and `preload.cjs`. Plain JavaScript, so it needs no build of its own. Nothing in `src/` imports Electron.
- **The game knows it's in the app** only by `window.desktop`, which the preload puts there (`src/desktop.ts`). It's used for Quit and full screen, nothing else.
- **Served over `app://`**, not `file://`, where the module workers (the painters, the sound maker) and fetches of the game's own files don't load. Nothing outside `dist/` is served.
- **Babylon is a dev package**: Vite bundles it, so the app carries only `dist/` (3 MB) on top of Electron. The installer is about 117 MB, nearly all Electron.
- **Saved data** stays in `localStorage` (`storage.ts`), which Electron keeps in the app's own folder between runs. The dev server's is separate, being another address.
- **Dev settings** (`?case=`, `?weather=`, the overlays) only exist on the dev server, as on the web, so `npm run desktop` has them and the packaged app doesn't.

## What's different in the app

- **Full screen from the start**: the window's, not the page's, so Escape pauses and stays in it. The setting in the menu switches the window.
- **Quit** on the title and the pause menu (removed from the page on the web, where a tab is closed). On the title it quits at once. In a visit it asks first, like leaving the house. During a visit the page refuses to be closed (`beforeunload`, there because Ctrl and W close a tab), which Electron takes as a silent no: the window wouldn't close at all. So the app asks itself, with the same words, when it's closed another way (Alt and F4), and the game's own Quit, having asked, goes straight through.
- **The graphics card**: the app asks for the dedicated one (`force_high_performance_gpu`), and draws through Direct3D 12 (`use-angle=d3d11on12`), except with `GHOST_IGPU` or when started with a `--use-angle=…` of its own, the way out on a machine where that's worse. Through Direct3D 11 on the RTX, Electron 45 gave 20 frames a second whatever they cost, even for an empty page, which Playwright's Chromium doesn't. Check it again after updating Electron.
- **Links** in the credits: a website opens in the player's own browser, the licences in a window of their own.
- **One at a time**: starting it again brings the running one to the front.

## The demo

Decided on 2026-11-28: the demo is the whole game as it stands, every haunting and as many visits as anyone likes. It only leaves out the testing settings, which `?dev` would otherwise show in a build (`isDemo` in `src/desktop.ts`, `import.meta.env.MODE === "demo"`). The dev server's are left out of every build anyway. `?case=` stays, since the record links to cases.

## Checking it

- `npm run smoke -- --desktop` and `npm run perf -- --desktop [--igpu]`: as ever, but in the app (`scripts/launch.mjs`), on the dev server. `--igpu` there asks for the integrated graphics (`force_low_power_gpu`). `--screen` is left out, the app's screen being the real one.
- `npm run packaged` after `npm run build:desktop`: the packaged app has no dev tools or dev globals, so it only checks that it starts, is served from `app://`, goes in, plays half a minute without console errors, quits mid-visit through the game's Quit, keeps its data across a restart, and quits from the title. Mouse capture is faked, as in smoke.
- Not checked by a script: the question asked on Alt and F4 (a system dialog), and the installer itself.
- Measured on 2026-11-28 with `perf --desktop`: RTX 4060, 144 fps in every room; Radeon 780M, 60 to 85, 74 on average, the same as before in the browser. The corners (ambient occlusion) are the most expensive part on the integrated card, about 5 ms.

## Later

- **Steam**: the overlay usually needs work in Electron, and achievements need a native module (`steamworks.js`). Not until there's a store page.
- **Signing**: Windows warns about an unsigned installer from a website (SmartScreen). Steam doesn't need it. Only worth paying for with a direct download.
- **WebGPU** for the app, once there's real art to measure. Babylon supports it.
- **Mac and Linux**: electron-builder makes them, but nobody can test them here.
- **Keep Electron up to date**, then run `smoke --desktop`, `perf --desktop` and `packaged`: each version brings another Chromium.
