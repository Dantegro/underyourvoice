import { KokoroTTS } from "kokoro-js";
import { evened } from "./speech";

type Voice = keyof KokoroTTS["voices"];
/** A line for the neural voice, or none to only get it loaded. `isEven` squeezes out its pauses, as the ghost would say it. */
export type NeuralOrder = { id: number; line?: string; voice: Voice; speed: number; isEven: boolean };
export type NeuralMade = { id: number; data: Float32Array<ArrayBuffer> | null; rate: number; ok: boolean };

// A worker: a small neural voice (Kokoro, fetched from Hugging Face once and kept by the browser). On trial against `speech.ts` for dispatch.
const post = self.postMessage.bind(self) as unknown as (message: NeuralMade, transfer: Transferable[]) => void;
let model: Promise<KokoroTTS> | null = null;
// On the processor a line takes twice as long to make as to say. The graphics card needs the full-size model, ~330 MB.
const load = () =>
  (model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", "gpu" in navigator ? { dtype: "fp32", device: "webgpu" } : { dtype: "q8", device: "wasm" }));

self.onmessage = async ({ data: { id, line, voice, speed, isEven } }: MessageEvent<NeuralOrder>) => {
  try {
    const tts = await load();
    if (!line) return post({ id, data: null, rate: 0, ok: true }, []);
    const made = await tts.generate(line, { voice, speed });
    const said = new Float32Array(made.audio);
    const data = evened(isEven ? withoutPauses(said, made.sampling_rate) : said);
    post({ id, data, rate: made.sampling_rate, ok: true }, [data.buffer]);
  } catch (error) {
    console.warn("Neural voice:", error);
    model = null;
    post({ id, data: null, rate: 0, ok: false }, []);
  }
};

/** Every quiet stretch between words cut to the same short one: nobody stopping to think or breathe. */
function withoutPauses(said: Float32Array<ArrayBuffer>, rate: number) {
  const step = Math.round(0.01 * rate);
  const kept = Math.round(0.03 * rate);
  let loudest = 0;
  for (const x of said) loudest = Math.max(loudest, Math.abs(x));
  const out = new Float32Array(said.length);
  let [length, quiet] = [0, 0];
  for (let from = 0; from < said.length; from += step) {
    const to = Math.min(said.length, from + step);
    let most = 0;
    for (let i = from; i < to; i++) most = Math.max(most, Math.abs(said[i]));
    quiet = most < 0.04 * loudest ? quiet + (to - from) : 0;
    if (quiet > kept) continue;
    out.set(said.subarray(from, to), length);
    length += to - from;
  }
  return out.slice(0, length);
}
