type Kept = "localStorage" | "sessionStorage";

/** Other games may be kept by the same site. */
const OURS = "under-your-voice.";

/**
 * A guest in somebody else's house reads what the host's game kept in place of their own, for what decides the visit
 * (`CARRIED` in `together.ts`), and what the visit changes of it is kept only for the visit. Their own is left as it was.
 */
const carried: Record<string, string | null> | null = (() => {
  try {
    const join = new URLSearchParams(location.search).get("join");
    const seat = join ? JSON.parse(window.sessionStorage.getItem(OURS + "together") ?? "null") : null;
    return seat?.code === join ? seat.carried : null;
  } catch {
    return null;
  }
})();

/** Null if there's nothing there, or it isn't allowed. */
export function read(key: string, from: Kept = "localStorage") {
  if (carried && from === "localStorage" && key in carried) return carried[key];
  try {
    const kept = window[from].getItem(OURS + key);
    // From before they had it.
    return kept ?? (import.meta.env.DEV ? window[from].getItem(key) : null);
  } catch {
    return null;
  }
}

/** Keeps it in the browser, if there's room and it's allowed. */
export function write(key: string, value: string, to: Kept = "localStorage") {
  if (carried && to === "localStorage" && key in carried) return void (carried[key] = value);
  try {
    window[to].setItem(OURS + key, value);
  } catch {
    // It only lasts the visit, then.
  }
}

export function forget(key: string) {
  // A guest's copy of the host's goes for the visit, and their own goes too: forgetting is theirs to ask.
  if (carried && key in carried) carried[key] = null;
  try {
    window.localStorage.removeItem(OURS + key);
    window.localStorage.removeItem(key);
  } catch {
    // It was never kept.
  }
}

/** What was kept in the browser, or `without` if there's nothing there that can be read. */
export function recall<T extends object>(key: string, without: T): T {
  try {
    const kept = JSON.parse(read(key) ?? "null");
    return kept !== null && Array.isArray(kept) === Array.isArray(without) && typeof kept === "object" ? kept : without;
  } catch {
    return without;
  }
}

export function remember(key: string, value: object) {
  write(key, JSON.stringify(value));
}
