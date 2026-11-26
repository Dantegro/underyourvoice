type Kept = "localStorage" | "sessionStorage";

/** Other games may be kept by the same site. */
const OURS = "under-your-voice.";

/** Null if there's nothing there, or it isn't allowed. */
export function read(key: string, from: Kept = "localStorage") {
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
  try {
    window[to].setItem(OURS + key, value);
  } catch {
    // It only lasts the visit, then.
  }
}

export function forget(key: string) {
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
