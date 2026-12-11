// Passes messages between the players of a visit, and nothing else: the host's game runs the house. No dependencies, so it
// runs anywhere Node does. `node server/relay.mjs` on its own (PORT, RELAY_KEY), or attached to the dev server by vite.config.mjs.
import { createHash, randomInt } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

/** Players in a visit, the host included. The game asks for fewer (`MOST_PLAYERS` in `together.ts`). */
const MOST = 4;
/** Visits at once, and connections, so that a mistake or a stranger can't fill the machine. */
const MOST_VISITS = 40;
const MOST_CONNECTIONS = 200;
/** Seconds a guest's place is kept after they go, so a reload gets it back. */
const KEPT_FOR = 90;
/** Seconds a visit waits for its host's line to come back: the house is in the host's page, which may still be running. */
const HOST_KEPT_FOR = 60;
/** Bytes in one message. Each is a moment of the house, which is small. */
const LARGEST = 256 * 1024;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/** What a host whose line is down is told once it's back: who came and went meanwhile. The rest is stale by then. */
const KEPT_FOR_HOST = new Set(["peer", "left", "ready"]);
/** What only the relay says, or the game says of itself: a guest sending one would have the host's game believe it. */
const RELAY_SAYS = new Set(["hosted", "joined", "refused", "peer", "left", "waiting", "back", "gone", "lost"]);
/**
 * From one address at once: connections, visits it hosts, and codes it may get wrong in ten minutes. A household playing
 * together is a few connections; somebody trying every code, or filling the machine so nobody else can play, is many.
 */
const MOST_FROM_ONE = 12;
const MOST_HOSTED_FROM_ONE = 4;
const MOST_WRONG_CODES = 20;
const WRONG_CODES_FOR = 10 * 60_000;
/** A connection's wrong codes before it's let go: each is a guess at somebody else's visit. */
const MOST_WRONG_ON_ONE = 5;
/** Messages a second from one connection: the house goes fifteen times a second, with sounds and the like on top. */
const MOST_A_SECOND = 400;

/** code → { host: { socket, send, token, goneAt }, guests: Map<seat, { socket, send, token, goneAt }>, isOpen } */
const visits = new Map();
let connections = 0;
/** address → { connections, wrong: { count, since } } */
const addresses = new Map();
const from = (address) => {
  let known = addresses.get(address);
  if (!known) addresses.set(address, (known = { connections: 0, wrong: { count: 0, since: 0 } }));
  return known;
};

/** Answers WebSocket upgrades to `/relay` on this server, and leaves every other upgrade to whoever else is listening. */
export function attachRelay(server, key = process.env.RELAY_KEY ?? "") {
  server.on("upgrade", (req, socket) => {
    if (!req.url?.startsWith("/relay")) return;
    const asked = req.headers["sec-websocket-key"];
    // Behind Fly's proxy every connection comes from the proxy: it says who it's for.
    const address = String(req.headers["fly-client-ip"] ?? req.socket.remoteAddress ?? "");
    const known = from(address);
    if (!asked || connections >= MOST_CONNECTIONS || known.connections >= MOST_FROM_ONE) return void socket.destroy();
    const accept = createHash("sha1").update(asked + GUID).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    connections++;
    known.connections++;
    const peer = connect(socket, key, address);
    socket.on("close", () => {
      connections--;
      known.connections--;
      peer.gone();
    });
  });
  setInterval(sweep, 10_000).unref();
}

function connect(socket, key, address) {
  let visit = null;
  let seat = 0;
  let alive = true;
  let wrongHere = 0;
  /** A code that isn't a visit, or one that's full or started: too many and the connection, or the address, is let go. */
  const wrong = (why) => {
    const { wrong: tally } = from(address);
    if (Date.now() - tally.since > WRONG_CODES_FOR) Object.assign(tally, { count: 0, since: Date.now() });
    tally.count++;
    send({ t: "refused", why });
    if (++wrongHere >= MOST_WRONG_ON_ONE) socket.destroy();
  };
  const isGuessing = () => {
    const { wrong: tally } = from(address);
    return Date.now() - tally.since <= WRONG_CODES_FOR && tally.count >= MOST_WRONG_CODES;
  };
  let second = 0;
  let thisSecond = 0;
  const send = (message) => frame(socket, typeof message === "string" ? message : JSON.stringify(message));
  const ping = setInterval(() => {
    if (!alive) return void socket.destroy();
    alive = false;
    socket.write(Buffer.from([0x89, 0]));
  }, 20_000);

  const handle = (text) => {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    // Anything else that parses (null, a number) would throw below, and take every visit down with it.
    if (!message || typeof message !== "object" || Array.isArray(message)) return;
    if (!visit) {
      if (key && message.key !== key) return send({ t: "refused", why: "key" });
      if (message.t === "host" && message.code) {
        // The host's line came back: same page, same house, so the visit goes on.
        const code = String(message.code);
        const found = visits.get(code);
        if (!found || !message.token || found.host.token !== message.token) return wrong("none");
        if (found.host.socket !== socket && !found.host.socket.destroyed) found.host.socket.destroy();
        Object.assign(found.host, { socket, send, goneAt: 0 });
        visit = found;
        const seats = [...found.guests].filter(([, g]) => !g.goneAt).map(([s]) => s);
        for (const guest of found.guests.values()) if (!guest.goneAt) guest.send({ t: "back" });
        send({ t: "hosted", code, token: found.host.token, again: true, seats });
        for (const missed of found.host.missed?.splice(0) ?? []) send(missed);
        return;
      }
      if (message.t === "host") {
        if (visits.size >= MOST_VISITS) return send({ t: "refused", why: "busy" });
        if ([...visits.values()].filter((v) => v.address === address).length >= MOST_HOSTED_FROM_ONE) return send({ t: "refused", why: "busy" });
        let code;
        do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
        while (visits.has(code));
        // How many may play is the host's to say, not a guest's.
        // A game too old to say builds one other officer.
        const most = Math.min(MOST, Math.max(2, Number(message.most) || 2));
        visit = { host: { socket, send, token: randomToken(), goneAt: 0 }, guests: new Map(), isOpen: true, most, address };
        visits.set(code, visit);
        return send({ t: "hosted", code, token: visit.host.token });
      }
      if (message.t === "join") {
        if (isGuessing()) return void socket.destroy();
        const found = visits.get(String(message.code ?? "").toUpperCase().trim());
        if (!found) return wrong("none");
        const again = [...found.guests].find(([, g]) => message.token && g.token === message.token);
        if (again) {
          [seat] = again;
          if (again[1].socket && !again[1].socket.destroyed) again[1].socket.destroy();
          Object.assign(again[1], { socket, send, goneAt: 0 });
        } else {
          if (!found.isOpen) return wrong("started");
          // Before it's started, a place kept for somebody who closed their page goes to whoever comes: there's no house
          // of theirs yet to come back to, and keeping it would have the visit full for a minute and a half.
          for (const [s, g] of found.guests) {
            if (!g.goneAt) continue;
            found.guests.delete(s);
            toHost(found, { t: "left", seat: s });
          }
          if (found.guests.size + 1 >= found.most) return wrong("full");
          seat = 1;
          while (found.guests.has(seat)) seat++;
          found.guests.set(seat, { socket, send, token: randomToken(), goneAt: 0 });
        }
        visit = found;
        send({ t: "joined", seat, token: found.guests.get(seat).token });
        return toHost(visit, { t: "peer", seat, again: Boolean(again) });
      }
      return;
    }
    if (seat === 0) {
      if (message.t === "close") return void (visit.isOpen = false);
      // The host's page is going: nothing can bring the house back, so nobody waits for it.
      if (message.t === "end") return end(visit);
      const to = message.to;
      // As it came: the house is sent fifteen times a second, and writing it out again for each guest is most of the work here.
      for (const [s, guest] of visit.guests) if ((to === undefined || to === s) && !guest.goneAt) guest.send(text);
      return;
    }
    if (RELAY_SAYS.has(message.t)) return;
    message.from = seat;
    toHost(visit, message);
  };

  let pending = Buffer.alloc(0);
  let pieces = [];
  socket.on("data", (data) => {
    pending = pending.length ? Buffer.concat([pending, data]) : data;
    for (;;) {
      if (pending.length < 2) return;
      const fin = pending[0] & 0x80;
      const op = pending[0] & 0x0f;
      const masked = pending[1] & 0x80;
      let length = pending[1] & 0x7f;
      let at = 2;
      if (length === 126) {
        if (pending.length < 4) return;
        length = pending.readUInt16BE(2);
        at = 4;
      } else if (length === 127) {
        if (pending.length < 10) return;
        length = Number(pending.readBigUInt64BE(2));
        at = 10;
      }
      // A control frame (ping, close) is at most 125 bytes: anything longer is somebody making the relay write it back.
      if (length > LARGEST || !masked || (op >= 0x8 && length > 125)) return void socket.destroy();
      if (pending.length < at + 4 + length) return;
      const mask = pending.subarray(at, at + 4);
      const body = Buffer.from(pending.subarray(at + 4, at + 4 + length));
      for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
      pending = pending.subarray(at + 4 + length);
      alive = true;
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) [second, thisSecond] = [now, 0];
      if (++thisSecond > MOST_A_SECOND) return void socket.destroy();
      if (op === 0x8) return void socket.end(Buffer.from([0x88, 0]));
      if (op === 0x9) socket.write(Buffer.concat([header(0x8a, body.length), body]));
      if (op === 0x1 || op === 0x0) {
        pieces.push(body);
        // A message in pieces is held whole until its last: its size is the sum of them, not of one.
        if (pieces.reduce((sum, p) => sum + p.length, 0) > LARGEST) return void socket.destroy();
        if (!fin) continue;
        const text = Buffer.concat(pieces).toString("utf8");
        pieces = [];
        handle(text);
      }
    }
  });
  socket.on("error", () => socket.destroy());

  return {
    gone() {
      clearInterval(ping);
      if (!visit) return;
      if (seat === 0) {
        // Only if it's still this connection's: the host may already be back on another.
        if (visit.host.socket !== socket || !visits.has(codeOf(visit))) return;
        visit.host.goneAt = Date.now();
        for (const guest of visit.guests.values()) if (!guest.goneAt) guest.send({ t: "waiting" });
        return;
      }
      const guest = visit.guests.get(seat);
      // Only if it's still this connection's place: a reload may already have taken it back.
      if (guest?.socket !== socket) return;
      guest.goneAt = Date.now();
      toHost(visit, { t: "left", seat, kept: true });
    },
  };
}

/** To the host, or kept for when their line is back if it's down (`KEPT_FOR_HOST`). */
function toHost(visit, message) {
  if (!visit.host.goneAt) return visit.host.send(message);
  if (!KEPT_FOR_HOST.has(message.t)) return;
  visit.host.missed ??= [];
  if (visit.host.missed.length < 64) visit.host.missed.push(message);
}

function codeOf(visit) {
  for (const [code, v] of visits) if (v === visit) return code;
  return null;
}

/** The visit is over for everyone in it. */
function end(visit) {
  for (const guest of visit.guests.values()) if (!guest.goneAt) guest.send({ t: "gone" });
  for (const guest of visit.guests.values()) guest.socket?.end();
  visits.delete(codeOf(visit));
}

function sweep() {
  const now = Date.now();
  for (const [address, known] of addresses) if (!known.connections && now - known.wrong.since > WRONG_CODES_FOR) addresses.delete(address);
  for (const visit of [...visits.values()]) {
    if (visit.host.goneAt && now - visit.host.goneAt > HOST_KEPT_FOR * 1000) {
      end(visit);
      continue;
    }
    for (const [seat, guest] of visit.guests) {
      if (!guest.goneAt || now - guest.goneAt <= KEPT_FOR * 1000) continue;
      visit.guests.delete(seat);
      // Their place is no longer kept: a host still waiting for them to load can stop.
      toHost(visit, { t: "left", seat });
    }
  }
}

function randomToken() {
  return Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
}

function header(first, length) {
  if (length < 126) return Buffer.from([first, length]);
  if (length < 65536) {
    const b = Buffer.alloc(4);
    b[0] = first;
    b[1] = 126;
    b.writeUInt16BE(length, 2);
    return b;
  }
  const b = Buffer.alloc(10);
  b[0] = first;
  b[1] = 127;
  b.writeBigUInt64BE(BigInt(length), 2);
  return b;
}

function frame(socket, text) {
  if (socket.destroyed) return;
  const body = Buffer.from(text, "utf8");
  socket.write(Buffer.concat([header(0x81, body.length), body]));
}

// Run on its own.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT) || 8787;
  const server = createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end(`Under Your Voice relay: ${visits.size} visits\n`);
  });
  attachRelay(server);
  server.listen(port, () => console.log(`relay on :${port}/relay`));
}
