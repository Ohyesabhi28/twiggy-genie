import { setTimeout as sleep } from "node:timers/promises";
/** Minimal OpenAI-compatible chat interface. Groq implements it; tests plug in a scripted fake. */

export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string } }
export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}
export interface ToolDef { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }
export interface Usage { prompt_tokens: number; completion_tokens: number }
export interface LLMResult { content: string; tool_calls: ToolCall[]; usage: Usage }
export interface LLMRequest { messages: ChatMessage[]; tools: ToolDef[]; signal?: AbortSignal; onText?: (delta: string) => void }
export interface LLM { name: string; chat(req: LLMRequest): Promise<LLMResult> }

/** USD per 1M tokens (override with LLM_PRICE_IN / LLM_PRICE_OUT; check Groq's pricing page before quoting cost). */
export function priceFor(model: string): { in: number; out: number } {
  if (process.env.LLM_PRICE_IN) return { in: Number(process.env.LLM_PRICE_IN), out: Number(process.env.LLM_PRICE_OUT ?? 0) };
  if (/gpt-oss-120b/i.test(model)) return { in: 0.15, out: 0.6 };
  if (/gpt-oss-20b/i.test(model)) return { in: 0.075, out: 0.3 };
  if (/70b/i.test(model)) return { in: 0.59, out: 0.79 };
  if (/8b/i.test(model)) return { in: 0.05, out: 0.08 };
  return { in: 0.59, out: 0.79 };
}



export class GroqLLM implements LLM {
  name: string;
  constructor(private model = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b", private key = process.env.GROQ_API_KEY) {
    this.name = `groq:${model}`;
  }

  async chat({ messages, tools, signal, onText }: LLMRequest): Promise<LLMResult> {
    if (!this.key) throw new Error("GROQ_API_KEY is not set");
    let lastErr: unknown;
    let streamed = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const timeout = AbortSignal.timeout(45_000);
        return await this.once(messages, tools, signal ? AbortSignal.any([signal, timeout]) : timeout,
          delta => { streamed = true; onText?.(delta); });
      } catch (e: any) {
        lastErr = e;
        // Dropped connections (undici "fetch failed") are transient: retry with backoff like a 429.
        if (e?.name === "TypeError" && /fetch failed/i.test(String(e.message))) { e.retryable = true; e.infra = true; e.retryAfterMs = 2000 * 2 ** attempt; }
        if (signal?.aborted || streamed || attempt === 4 || !e?.retryable) throw e;
        await sleep(e.retryAfterMs ?? 600 * 2 ** attempt, undefined, { signal });
      }
    }
    throw lastErr;
  }

  private async once(messages: ChatMessage[], tools: ToolDef[], signal?: AbortSignal, onText?: (d: string) => void): Promise<LLMResult> {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.key}` },
      body: JSON.stringify({
        model: this.model, messages, temperature: 0.2, stream: true, stream_options: { include_usage: true },
        ...(/gpt-oss/i.test(this.model) ? { reasoning_effort: "low" } : {}),
        ...(tools.length ? { tools, tool_choice: "auto", parallel_tool_calls: false } : {}),
      }),
    });
    if (!res.ok || !res.body) {
      const body = await res.text().catch(() => "");
      const err: any = new Error(`Groq ${res.status}: ${body.slice(0, 300)}`);
      // 429/5xx and Llama's occasional malformed tool call (400 tool_use_failed) are worth another try.
      err.fatal = res.status === 404 || res.status === 401;
      const dailyCap = res.status === 429 && /tokens per day|\(TPD\)|requests per day|\(RPD\)/i.test(body); // retrying cannot help until the daily reset
      err.retryable = !dailyCap && (res.status === 429 || res.status >= 500 || /tool_use_failed/.test(body));
      const ra = Number(res.headers.get("retry-after"));
      if (ra > 0) err.retryAfterMs = ra * 1000;
      if (res.status === 429 && (dailyCap || ra > 8)) {
        err.retryable = false;
        err.infra = true;
        err.retryMessage = dailyCap ? "Daily AI quota reached." : "AI rate limit reached. Try again in " + Math.ceil(ra) + " seconds.";
      }
      throw err;
    }

    let complete = false;
    let content = "";
    const calls = new Map<number, ToolCall>();
    let usage: Usage = { prompt_tokens: 0, completion_tokens: 0 };
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") { complete = true; continue; }
        let j: any;
        try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new Error("The model stream failed");
        if (j.choices?.[0]?.finish_reason) complete = true;
        const u = j.usage ?? j.x_groq?.usage;
        if (u) usage = { prompt_tokens: u.prompt_tokens ?? 0, completion_tokens: u.completion_tokens ?? 0 };
        const delta = j.choices?.[0]?.delta;
        if (!delta) continue;
        if (delta.content) { content += delta.content; onText?.(delta.content); }
        for (const tc of delta.tool_calls ?? []) {
          const cur = calls.get(tc.index ?? 0) ?? { id: "", type: "function" as const, function: { name: "", arguments: "" } };
          if (tc.id) cur.id = tc.id;
          if (tc.function?.name) cur.function.name += tc.function.name;
          if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
          calls.set(tc.index ?? 0, cur);
        }
      }
    }
    if (!complete) throw new Error("Incomplete model stream");
    const tool_calls = [...calls.values()].filter((c) => c.function.name).map((c, i) => ({ ...c, id: c.id || `call_${Date.now()}_${i}` }));
    return { content, tool_calls, usage };
  }
}
