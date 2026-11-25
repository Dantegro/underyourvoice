import type { Engine } from "./babylon";
import type { Lens } from "./lens";

/** Frames a second on the title, where nothing hurries. */
const TITLE = 60;
/** How many of the screen's refreshes its rate is worked out from, and the most milliseconds there are taken to be between them. */
const COUNTED = 90;
const SLOWEST = 1000 / 60;
/** Milliseconds of each stretch that's judged, and how many slow ones running make it draw less finely. */
const STRETCH = 1500;
const PATIENCE = 2;
/** A stretch is slow if its usual frame took this much longer than it should, and good if hardly longer. */
const SLOW = 1.3;
const GOOD = 1.08;
/** If drawing a frame keeps the processor this busy, the picture's size isn't what's holding it up. */
const PROCESSOR = 0.75;
/** Each step down, the least that's left, and how many good stretches before trying a step up. A step that failed takes longer. */
const STEP = 0.86;
const LEAST = 0.55;
const RECOVERS = 12;
const RECOVERS_AGAIN = 80;

const middle = (sorted: number[], at = 0.5) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))];

/**
 * How often a frame is drawn, and how finely. A fast screen would have the game draw as often as the machine can, which makes it
 * hot and loud for nothing. It draws on every screen refresh, or every second, third and so on, so that frames stay even. Where
 * even that's too much, the picture is drawn a little less finely until it isn't.
 */
export class Pace {
  /** Player setting: the most frames a second. */
  most = 90;
  private refreshes: number[] = [];
  private lastRefresh = 0;
  /** Milliseconds between the screen's refreshes. */
  private refresh = SLOWEST;
  private frames: number[] = [];
  private busy: number[] = [];
  private lastFrame = 0;
  private stretchFrom = 0;
  private slow = 0;
  private good = 0;
  private share = 1;
  private recovers = RECOVERS;
  /** The last step was up. */
  private tried = false;

  constructor(
    engine: Engine,
    private lens: Lens,
    private isTitle: () => boolean,
  ) {
    engine.customAnimationFrameRequester = {
      requestAnimationFrame: (draw: FrameRequestCallback) => {
        let left = this.every;
        const tick = (now: number) => {
          this.count(now);
          if (--left <= 0) draw(now);
          else requestAnimationFrame(tick);
        };
        return requestAnimationFrame(tick);
      },
    };
  }

  /** Refreshes for each frame. Some slack, so that 100 isn't halved to 50 for being a little over 90. */
  private get every() {
    const most = this.isTitle() ? Math.min(TITLE, this.most) : this.most;
    return Math.max(1, Math.ceil(1000 / this.refresh / most - 0.3));
  }

  private count(now: number) {
    const gap = now - this.lastRefresh;
    this.lastRefresh = now;
    if (gap <= 0 || gap > 100) return;
    this.refreshes.push(gap);
    if (this.refreshes.length < COUNTED) return;
    // Late ones were missed, not slower. A machine that misses most of them would look like a slow screen that it keeps up with.
    this.refresh = Math.min(SLOWEST, middle(this.refreshes.sort((a, b) => a - b), 0.25));
    this.refreshes = [];
  }

  /** After each frame, with how long the processor took over it. */
  drew(took: number) {
    const now = performance.now();
    const gap = now - this.lastFrame;
    this.lastFrame = now;
    // It was paused, or in another tab.
    if (gap > 400 || document.hidden) {
      this.begin(now);
      return;
    }
    this.frames.push(gap);
    this.busy.push(took);
    if (now - this.stretchFrom > STRETCH) this.judge(now);
  }

  private judge(now: number) {
    const due = this.refresh * this.every;
    const gap = middle(this.frames.sort((a, b) => a - b));
    const took = middle(this.busy.sort((a, b) => a - b));
    this.begin(now);
    if (gap > due * SLOW && took < gap * PROCESSOR) {
      this.good = 0;
      if (++this.slow < PATIENCE || this.share <= LEAST) return;
      this.slow = 0;
      if (this.tried) this.recovers = RECOVERS_AGAIN;
      this.tried = false;
      this.draw(Math.max(LEAST, this.share * STEP));
      return;
    }
    this.slow = 0;
    if (gap > due * GOOD) this.good = 0;
    else if (this.share < 1 && ++this.good > this.recovers) {
      this.good = 0;
      this.tried = true;
      this.draw(Math.min(1, this.share / STEP));
    }
  }

  private draw(share: number) {
    this.share = this.lens.ease = share;
  }

  private begin(now: number) {
    this.frames = [];
    this.busy = [];
    this.stretchFrom = now;
  }
}
