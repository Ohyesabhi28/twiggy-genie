import { KokoroTTS } from "kokoro-js";

let model: Promise<KokoroTTS> | undefined;
self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8", device: "wasm",
    });
    const tts = await model;
    const phrases = data.split(/(?<=[.!?])\s+/);
    for (const [i, phrase] of phrases.entries()) {
      const clip = await tts.generate(phrase, { voice: "af_heart", speed: 1.03 });
      self.postMessage({ samples: clip.audio, rate: clip.sampling_rate, last: i === phrases.length - 1 });
    }
  } catch (error) {
    console.warn("Neural voice unavailable", error);
    self.postMessage({ failed: true });
  }
};
