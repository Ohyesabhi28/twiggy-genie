import { KokoroTTS } from "kokoro-js";

let model: Promise<KokoroTTS> | undefined;
// Populate Kokoro's voice cache in parallel with model initialization.
async function preloadHeart() {
  const url = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/af_heart.bin";
  const cache = await caches.open("kokoro-voices");
  if (!await cache.match(url)) await cache.add(url);
}

self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    if (!model) void preloadHeart().catch(() => {}); // The library can still fetch on demand.
    model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8", device: "wasm",
    });
    if (!data) {
      await model.catch(() => { model = undefined; });
      return;
    }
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
