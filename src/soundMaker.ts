import { setRate } from "./samples";
import { SOUNDS } from "./sounds";
import { speak, type Utterance } from "./speech";

/** One of `SOUNDS`, or something said. */
export type SoundOrder = { id: number } & ({ name: string; rate: number } | { said: Utterance });
export interface MadeSound {
  id: number;
  data: Float32Array<ArrayBuffer>;
}

// A worker: makes what it's asked for, off the thread that the game runs on. A sentence takes long enough to drop a frame.
const post = self.postMessage.bind(self) as unknown as (message: MadeSound, transfer: Transferable[]) => void;
self.onmessage = ({ data: order }: MessageEvent<SoundOrder>) => {
  if ("rate" in order) setRate(order.rate);
  const data = "said" in order ? speak(order.said) : SOUNDS[order.name].make();
  post({ id: order.id, data }, [data.buffer]);
};
