import { KokoroTTS } from "kokoro-js";

let model: Promise<KokoroTTS> | undefined;
// Populate Kokoro's voice cache in parallel with model initialization.
async function preloadVoice(voice: string) {
  const url = `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/${voice}.bin`;
  const cache = await caches.open("kokoro-voices");
  if (!await cache.match(url)) await cache.add(url);
}

self.onmessage = async ({ data }: MessageEvent<{ text: string; narrator: string }>) => {
  try {
    const voice = data.narrator === "bella" ? "af_bella" : "af_heart";
    if (!model) void preloadVoice(voice).catch(() => {});
    model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8", device: "wasm",
    });
    if (!data.text) {
      await model.catch(() => { model = undefined; });
      return;
    }
    const tts = await model;
    // Keep price, destination and ETA together so the voice can phrase them naturally.
    const phrases = data.text.split(/(?<=\.) (?=That's \d+ rupees, with delivery)/);
    for (const [index, phrase] of phrases.entries()) {
      const clip = await tts.generate(phrase, { voice, speed: 1 });
      self.postMessage({ samples: clip.audio, rate: clip.sampling_rate, last: index === phrases.length - 1 });
    }
  } catch (error) {
    console.warn("Neural voice unavailable", error);
    self.postMessage({ failed: true });
  }
};
