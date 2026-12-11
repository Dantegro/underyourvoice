// What a stranger might try on the relay, against one started on its own port: faked messages, a third player, guessing
// codes, a message in pieces that never ends. `node scripts/relay.mjs`; seconds, no browser.
import { createServer } from "node:http";
import { connect as tcp } from "node:net";
const { attachRelay } = await import("../server/relay.mjs");

const server = createServer();
attachRelay(server, "");
await new Promise((r) => server.listen(8799, r));
const url = "ws://127.0.0.1:8799/relay";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = () =>
  new Promise((resolve) => {
    const ws = new WebSocket(url);
    const got = [];
    ws.onmessage = (e) => got.push(JSON.parse(e.data));
    ws.onopen = () => resolve({ ws, got, closed: () => ws.readyState === 3 });
    ws.onerror = () => resolve({ ws, got, closed: () => true });
  });
const results = [];
const check = (name, ok) => results.push(`${ok ? "ok  " : "FAIL"} ${name}`);

const host = await open();
host.ws.send(JSON.stringify({ t: "host", most: 2 }));
await wait(100);
const code = host.got.find((m) => m.t === "hosted")?.code;
check("host gets a code", Boolean(code));

const guest = await open();
guest.ws.send(JSON.stringify({ t: "join", code, most: 4 }));
await wait(100);
check("guest joins", guest.got.some((m) => m.t === "joined"));
check("host told of the guest", host.got.some((m) => m.t === "peer"));

const before = host.got.length;
guest.ws.send(JSON.stringify({ t: "left", seat: 0 }));
guest.ws.send(JSON.stringify({ t: "hello" }));
await wait(100);
const passed = host.got.slice(before).map((m) => m.t);
check("a guest's faked 'left' isn't passed on", !passed.includes("left"));
check("a guest's own message is", passed.includes("hello"));

const third = await open();
third.ws.send(JSON.stringify({ t: "join", code, most: 4 }));
await wait(100);
check("a third, asking for 4, is refused (host said 2)", third.got.some((m) => m.t === "refused" && m.why === "full"));

const guesser = await open();
for (let i = 0; i < 6; i++) guesser.ws.send(JSON.stringify({ t: "join", code: "ZZZZ" + i }));
await wait(300);
check("five wrong codes and the line is dropped", guesser.closed());

// A message in pieces that never ends: raw frames, each under the limit.
const flood = await new Promise((resolve) => {
  const s = tcp(8799, "127.0.0.1", () => {
    s.write("GET /relay HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n");
    const piece = Buffer.alloc(200 * 1024, 0x61);
    const head = Buffer.from([0x01, 127, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    head.writeBigUInt64BE(BigInt(piece.length), 2);
    head[1] = 0x80 | 127;
    for (let i = 0; i < 4; i++) {
      const h = Buffer.from(head);
      h[0] = i === 0 ? 0x01 : 0x00;
      s.write(Buffer.concat([h, Buffer.from([0, 0, 0, 0]), piece]));
    }
  });
  s.on("close", () => resolve(true));
  s.on("error", () => resolve(true));
  setTimeout(() => resolve(false), 2000);
});
check("an endless message in pieces is cut off", flood);

console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
