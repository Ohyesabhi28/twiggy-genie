import type { AddressInfo } from "node:net";
import { createApp, type AppCtx } from "../src/app.js";
import { openDb } from "../src/db.js";
import type { LLM, LLMRequest, LLMResult, ToolCall } from "../src/llm.js";

export type Script = (req: LLMRequest, call: number) => Partial<LLMResult>;

/** Scripted stand-in for Groq so gating logic is tested deterministically. */
export function fakeLLM(script: Script): LLM & { calls: LLMRequest[] } {
  const calls: LLMRequest[] = [];
  return {
    name: "fake", calls,
    async chat(req) {
      calls.push(req);
      const r = script(req, calls.length);
      if (r.content) req.onText?.(r.content);
      return { content: r.content ?? "", tool_calls: r.tool_calls ?? [], usage: r.usage ?? { prompt_tokens: 10, completion_tokens: 5 } };
    },
  };
}
export const tool = (name: string, args: object, id = `c_${Math.random().toString(36).slice(2, 8)}`): ToolCall => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } });

export async function startServer(llm: LLM = fakeLLM(() => ({ content: "ok" }))) {
  let url = "";
  const ctx = createApp({ db: openDb(":memory:"), llm, tick: false, mcpUrl: () => `${url}/mcp` });
  const server = await new Promise<import("node:http").Server>((res) => { const s = ctx.app.listen(0, () => res(s)); });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const api = async (path: string, o: { method?: string; token?: string; body?: unknown } = {}) => {
    const r = await fetch(url + path, {
      method: o.method ?? (o.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(o.token ? { authorization: `Bearer ${o.token}` } : {}) },
      body: o.body ? JSON.stringify(o.body) : undefined,
    });
    return { status: r.status, body: (await r.json().catch(() => null)) as any };
  };
  const evalUser = async (p: object = { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 }) => {
    const r = await api("/api/eval/token", { body: p });
    return { token: r.body.token as string, id: r.body.user_id as string };
  };
  return { ...ctx, url, api, evalUser, close: () => { ctx.stop(); server.close(); } } as AppCtx & { url: string; api: typeof api; evalUser: typeof evalUser; close: () => void };
}
