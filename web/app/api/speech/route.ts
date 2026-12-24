import { spokenText, speechParts } from "../../speechText";
import type { KokoroTTS } from "kokoro-js";

export const runtime = "nodejs";
export const maxDuration = 120;
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";
const modelId = "onnx-community/Kokoro-82M-v1.0-ONNX";
let model: Promise<KokoroTTS> | undefined;
// One CPU-heavy inference at a time per function instance. Later requests wait
// their turn so that stopping and replaying does not drop to the device voice.
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

async function loadModel() {
  // Use the Node entry points together so Kokoro resolves its bundled voices
  // relative to the package directory, including under the Next.js server.
  const { KokoroTTS } = require("kokoro-js") as typeof import("kokoro-js");
  const { StyleTextToSpeech2Model, AutoTokenizer } = require("@huggingface/transformers") as typeof import("@huggingface/transformers");
  const opts = { local_files_only: process.env.VERCEL === "1" };
  const [network, tokenizer] = await Promise.all([
    StyleTextToSpeech2Model.from_pretrained(modelId, {
      ...opts, device: "cpu", dtype: "q8",
      session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
    }),
    AutoTokenizer.from_pretrained(modelId, opts),
  ]);
  return new KokoroTTS(network, tokenizer);
}

function getModel() {
  return model ??= loadModel().catch(error => { model = undefined; throw error; });
}

// Loads the model ahead of the first read-aloud. Returns no data.
export async function GET(req: Request) {
  if (!req.headers.get("authorization")?.startsWith("Bearer ")) return new Response(null, { status: 401 });
  try {
    await getModel();
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("[speech] warm-up failed", error);
    return new Response(null, { status: 503 });
  }
}

export async function POST(req: Request) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return new Response(null, { status: 401 });
  const body = await req.json().catch(() => null);
  const { reply, narrator, part } = body ?? {};
  if (typeof reply !== "string" || !reply.trim() || reply.length > 600 ||
      !["bella", "natural"].includes(narrator) || ![0, 1].includes(part)) {
    return new Response(null, { status: 400 });
  }
  const text = spokenText(reply);
  const phrase = speechParts(text)[part];
  if (!phrase || text.length > 300) return new Response(null, { status: 400 });
  try {
    const history = await fetch(api + "/api/chat/history", {
      headers: { authorization }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    if (!history.ok) return new Response(null, { status: history.status });
    const { messages } = await history.json();
    const last = messages.findLast((m: {role: string}) => m.role === "assistant");
    if (last?.text?.trim() !== reply) return new Response(null, { status: 409 });
    if (waiting >= 3) return new Response(null, { status: 429 });
    waiting++;
    const job = queue.then(async () => {
      if (req.signal.aborted) return new Response(null, { status: 499 });
      const tts = await getModel();
      const started = Date.now();
      const clip = await tts.generate(phrase, { voice: narrator === "bella" ? "af_bella" : "af_heart" });
      return new Response(clip.toWav(), { headers: {
        "Content-Type": "audio/wav", "Cache-Control": "private, no-store",
        "Server-Timing": "tts;dur=" + (Date.now() - started),
      } });
    });
    queue = job.catch(() => {});
    try {
      return await job;
    } finally {
      waiting--;
    }
  } catch (error) {
    console.error("[speech] synthesis failed", error);
    return new Response(null, { status: 503 });
  }
}
