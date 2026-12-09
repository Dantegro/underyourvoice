import { attachRelay } from "./server/relay.mjs";

// Only so the dev server is also the relay, at /relay: playing together needs nothing else running.
export default {
  // Not what the checks and builds write: `out/chromium` is the test browsers' kept profiles (`scripts/launch.mjs`), thousands
  // of cache files rewritten while they load, and watching them had the server answer in 30 s with several loading at once.
  server: { watch: { ignored: ["**/out/**", "**/dist/**", "**/release/**"] } },
  plugins: [
    {
      name: "relay",
      configureServer(server) {
        if (server.httpServer) attachRelay(server.httpServer);
      },
    },
  ],
};
