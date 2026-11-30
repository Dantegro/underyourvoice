import { read, write } from "./storage";

/**
 * Playing together (notes/multiplayer.md): one host, whose game runs the house, and guests who build the same house from the
 * case number and are sent what changes in it. Everything goes through a relay (`server/relay.mjs`), which only passes it on.
 */
export type Role = "solo" | "host" | "guest";

/** Officers in a visit, the host included. Four later, once two plays well. */
export const MOST_PLAYERS = 2;
/** Where the relay is: the dev server is one, and a build is told where with VITE_RELAY. */
const RELAY: string | null =
  import.meta.env.VITE_RELAY || (location.protocol.startsWith("http") ? `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/relay` : null);
const KEY: string = import.meta.env.VITE_RELAY_KEY ?? "";
/**
 * What the host's game kept that decides the visit, so a guest's house is the same house: lines left standing and the
 * record change what's built, and the rest what dispatch and the ghost do. Hints stay each player's own.
 */
export const CARRIED = ["statement", "cases", "taught", "micChecked", "shown", "dispatchMet", "dispatchSelf", "dispatchWarnedOff", "searchTaught", "searched", "vigilNear", "wonder", "wordings"];
/** Kept for the page's life, so a guest's reload into the host's house knows where it was going. */
const SEAT = "together";

export type Message = { t: string; from?: number; to?: number; [key: string]: unknown };
type Listener = (message: Message) => void;

interface Seat {
  code: string;
  token: string;
  seat: number;
  /** The host's progress, which decides the visit (notes/multiplayer.md, Whose progress runs the visit). */
  carried: Record<string, string>;
}

class Together {
  role: Role = "solo";
  code = "";
  /** This officer's place in the visit: 0 is the host. */
  seat = 0;
  /** Guests the host has, by seat, and whether their house is built yet. */
  readonly guests = new Map<number, { ready: boolean }>();
  private socket: WebSocket | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private queue: string[] = [];

  constructor() {
    const kept = this.kept;
    if (kept && new URLSearchParams(location.search).get("join") === kept.code) {
      this.role = "guest";
      this.code = kept.code;
      this.seat = kept.seat;
    }
  }

  get canConnect() {
    return RELAY !== null;
  }

  get isTogether() {
    return this.role !== "solo";
  }

  /** Somebody else is in the visit: a guest always has the host, and a host only once someone has joined. */
  get hasCompany() {
    return this.role === "guest" || this.guests.size > 0;
  }

  /** What the host's game kept, read in the guest's place while they're in the host's house. */
  get carried(): Record<string, string> | null {
    return this.role === "guest" ? (this.kept?.carried ?? null) : null;
  }

  private get kept(): Seat | null {
    try {
      return JSON.parse(read(SEAT, "sessionStorage") ?? "null");
    } catch {
      return null;
    }
  }

  on(type: string, listener: Listener) {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(listener);
    return () => set.delete(listener);
  }

  send(message: Message) {
    const text = JSON.stringify(message);
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(text);
    // Only for a line that's still opening: with none, there's nobody it could ever reach.
    else if (this.socket) this.queue.push(text);
  }

  /** Opens a visit for others to join, and resolves with its code. */
  host(): Promise<string> {
    return new Promise((done, fail) => {
      const offs = [
        this.on("hosted", (m) => {
          stop();
          this.role = "host";
          this.code = String(m.code);
          done(this.code);
        }),
        this.on("refused", (m) => stop(String(m.why))),
        // The relay isn't there, or went.
        this.on("lost", () => stop("lost")),
      ];
      const stop = (why?: string) => {
        for (const off of offs) off();
        if (why) fail(new Error(why));
      };
      try {
        this.open(() => this.send({ t: "host", key: KEY }));
      } catch {
        stop("no relay");
      }
    });
  }

  /** Joins a visit on the title. Resolves with the host's welcome: the case and what their game kept. */
  join(code: string): Promise<{ case: number; carried: Record<string, string> }> {
    return new Promise((done, fail) => {
      let joined: Message | null = null;
      const offs = [
        this.on("joined", (m) => (joined = m)),
        this.on("welcome", (w) => {
          if (!joined) return;
          stop();
          const seat: Seat = { code: code.toUpperCase().trim(), token: String(joined.token), seat: Number(joined.seat), carried: w.carried as Record<string, string> };
          write(SEAT, JSON.stringify(seat), "sessionStorage");
          done({ case: Number(w.case), carried: seat.carried });
        }),
        this.on("refused", (m) => stop(String(m.why))),
        // The relay isn't there, or the host went before welcoming them.
        this.on("lost", () => stop("lost")),
        this.on("gone", () => stop("lost")),
      ];
      const stop = (why?: string) => {
        for (const off of offs) off();
        if (why) fail(new Error(why));
      };
      try {
        this.open(() => this.send({ t: "join", code, most: MOST_PLAYERS, key: KEY }));
      } catch {
        stop("no relay");
      }
    });
  }

  /** A guest whose page has just loaded into the host's house takes their place again. */
  rejoin() {
    const kept = this.kept;
    if (!kept) return;
    this.open(() => this.send({ t: "join", code: kept.code, token: kept.token, key: KEY }));
  }

  /** No one else can join once the visit is under way. */
  close() {
    if (this.role === "host") this.send({ t: "close" });
  }

  leave() {
    this.socket?.close();
    this.socket = null;
    write(SEAT, "null", "sessionStorage");
  }

  private open(then: () => void) {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return then();
    if (!RELAY) throw new Error("no relay");
    const socket = new WebSocket(RELAY);
    this.socket = socket;
    // A server that takes the call and never answers it would keep them waiting for good.
    const tooLong = setTimeout(() => socket.close(), 8000);
    socket.addEventListener("open", () => {
      clearTimeout(tooLong);
      then();
      for (const text of this.queue.splice(0)) socket.send(text);
    });
    socket.addEventListener("message", (e) => {
      let message: Message;
      try {
        message = JSON.parse(String(e.data));
      } catch {
        return;
      }
      for (const listener of [...(this.listeners.get(message.t) ?? [])]) listener(message);
      for (const listener of [...(this.listeners.get("*") ?? [])]) listener(message);
    });
    socket.addEventListener("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.queue.length = 0;
      // A host without the relay has nobody: their game is their own again, and stops for the menu.
      const was = this.role;
      this.guests.clear();
      if (was === "host") this.role = "solo";
      for (const listener of [...(this.listeners.get("lost") ?? [])]) listener({ t: "lost", was });
    });
  }
}

export const together = new Together();
