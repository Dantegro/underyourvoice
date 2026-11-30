import { attachRelay } from "./server/relay.mjs";

// Only so the dev server is also the relay, at /relay: playing together needs nothing else running.
export default {
  plugins: [
    {
      name: "relay",
      configureServer(server) {
        if (server.httpServer) attachRelay(server.httpServer);
      },
    },
  ],
};
