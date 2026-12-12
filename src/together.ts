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
/** How long a dropped line is tried again before the visit is given up: a little under the relay's keeping it (`HOST_KEPT_FOR`). */
const REDIAL_FOR = 55_000;
const REDIAL_EVERY = 2_000;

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
  /** The host's proof that the visit is theirs, for taking it back after the line drops. */
  private hostToken = "";
  /** When the line dropped mid-visit and is being tried again; 0 while it's up. */
  private droppedAt = 0;
  private stopRedial = () => {};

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

  /** `text` is the message already written out, by a sender that had to measure it. */
  send(message: Message, text = JSON.stringify(message)) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(text);
    // Only for a line that's still opening: with none, there's nobody it could ever reach. Not while it's being tried
    // again, either: a minute of the house sent at once would be a minute late, and it's all sent afresh once it's back.
    else if (this.socket && !this.droppedAt) this.queue.push(text);
  }

  /** Opens a visit for others to join, and resolves with its code. */
  host(): Promise<string> {
    return new Promise((done, fail) => {
      const offs = [
        this.on("hosted", (m) => {
          stop();
          this.role = "host";
          this.code = String(m.code);
          this.hostToken = String(m.token ?? "");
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
        this.open(() => this.send({ t: "host", most: MOST_PLAYERS, key: KEY }));
      } catch {
        stop("no relay");
      }
    });
  }

  /** Joins a visit on the title. Resolves with the host's welcome: the case, the place and what their game kept. */
  join(code: string): Promise<{ case: number; site: string; carried: Record<string, string>; dev: Record<string, string> }> {
    return new Promise((done, fail) => {
      let joined: Message | null = null;
      const offs = [
        this.on("joined", (m) => (joined = m)),
        this.on("welcome", (w) => {
          if (!joined) return;
          stop();
          const seat: Seat = { code: code.toUpperCase().trim(), token: String(joined.token), seat: Number(joined.seat), carried: w.carried as Record<string, string> };
          write(SEAT, JSON.stringify(seat), "sessionStorage");
          done({ case: Number(w.case), site: String(w.site), carried: seat.carried, dev: (w.dev as Record<string, string> | undefined) ?? {} });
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
    if (this.role === "host") this.send({ t: "end" });
    this.sayGoodbye();
    this.stopRedial();
    this.droppedAt = 0;
    this.socket?.close();
    this.socket = null;
    write(SEAT, "null", "sessionStorage");
  }

  /**
   * A guest's page going for good says so, or the relay keeps their place for a reload and the host, waiting for a house
   * that's never built, couldn't go in for a minute and a half.
   */
  sayGoodbye() {
    if (this.role === "guest") this.send({ t: "bye" });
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
      // A guest gone for good: as if their place were no longer kept.
      if (message.t === "bye" && this.role === "host") message = { t: "left", seat: message.from };
      this.deliver(message);
    });
    socket.addEventListener("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.queue.length = 0;
      if (this.redial()) return;
      // A host without the relay has nobody: their game is their own again, and stops for the menu.
      const was = this.role;
      this.guests.clear();
      if (was === "host") this.role = "solo";
      this.emit({ t: "lost", was });
    });
  }

  /** As if it came from the relay: to everyone listening, the mirror's "*" included. */
  private deliver(message: Message) {
    for (const listener of [...(this.listeners.get(message.t) ?? [])]) listener(message);
    for (const listener of [...(this.listeners.get("*") ?? [])]) listener(message);
  }

  private emit(message: Message) {
    for (const listener of [...(this.listeners.get(message.t) ?? [])]) listener(message);
  }

  /**
   * The line dropped by itself mid-visit (wifi, the relay's machine): try it again for a while rather than end the visit,
   * since the house is still here, or still in the host's page. Says "waiting" once, and "back" when it's up. False when
   * there's nothing to take back, or it's been tried long enough.
   */
  private redial(): boolean {
    const kept = this.kept;
    const canTakeBack = this.role === "host" ? Boolean(this.hostToken) : this.role === "guest" && Boolean(kept);
    if (!canTakeBack || (this.droppedAt && performance.now() - this.droppedAt > REDIAL_FOR)) {
      this.stopRedial();
      this.droppedAt = 0;
      return false;
    }
    if (!this.droppedAt) {
      this.droppedAt = performance.now();
      this.emit({ t: "waiting", self: true });
      const offs = [
        this.on(this.role === "host" ? "hosted" : "joined", (m) => {
          // An older relay opens a new visit instead of giving this one back: nobody else is in that.
          if (this.role === "host" && !m.again) return void this.socket?.close();
          stop();
          this.droppedAt = 0;
          if (this.role === "host") {
            const seats = new Set((m.seats as number[] | undefined) ?? []);
            // Gone while the line was down: gone everywhere, as if the relay had said so (it does too, once more, after this).
            for (const seat of [...this.guests.keys()]) if (!seats.has(seat)) this.deliver({ t: "left", seat });
          } else this.send({ t: "ready" });
          this.emit({ t: "back", self: true });
        }),
        this.on("refused", () => {
          stop();
          this.droppedAt = performance.now() - REDIAL_FOR - 1;
          this.socket?.close();
        }),
      ];
      const stop = (this.stopRedial = () => offs.forEach((off) => off()));
    }
    setTimeout(() => {
      if (!this.droppedAt || this.socket) return;
      try {
        this.open(() => this.send(this.role === "host" ? { t: "host", code: this.code, token: this.hostToken, key: KEY } : { t: "join", code: this.kept!.code, token: this.kept!.token, key: KEY }));
      } catch {
        this.droppedAt = 0;
      }
    }, REDIAL_EVERY);
    return true;
  }
}

export const together = new Together();
// The host's page going takes the house with it: the others are told now, not after the relay's minute of waiting.
addEventListener("pagehide", () => (together.role === "host" ? together.send({ t: "end" }) : together.sayGoodbye()));
