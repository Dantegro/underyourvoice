/** What the desktop app lets the game ask of it (`desktop/preload.cjs`). Undefined on the web. */
interface Desktop {
  quit(): void;
  isFullScreen(): boolean;
  setFullScreen(on: boolean): void;
  onFullScreen(then: (on: boolean) => void): void;
}

export const desktop = (window as Window & { desktop?: Desktop }).desktop;

/** The public demo for the web: `npm run build:demo`. */
export const isDemo = import.meta.env.MODE === "demo";
