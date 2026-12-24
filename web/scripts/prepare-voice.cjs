// Cache weights during deployment, never in a user's browser or a read-only function.
if (process.env.VERCEL === "1") {
  const { KokoroTTS } = require("kokoro-js");
  KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { device: "cpu", dtype: "q8" })
    .catch(error => { console.error(error); process.exitCode = 1; });
}
