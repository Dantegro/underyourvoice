import { cook, type Order } from "./recipes";

// A worker: draws what it's sent, off the thread that the game runs on.
const post = self.postMessage.bind(self) as unknown as (message: unknown, transfer: Transferable[]) => void;
self.onmessage = ({ data }: MessageEvent<Order>) => {
  const drawn = cook(data);
  post(drawn, [drawn.pixels.buffer]);
};
