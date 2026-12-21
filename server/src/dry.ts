import type { LLM } from "./llm.js";

/** Scripted stand-in so the harness can be smoke-tested without an API key. NOT a measure of model quality. */
export function dryLLM(): LLM {
  return {
    name: "dry-run (scripted, not a real model)",
    async chat({ messages, tools, onText }) {
      const last = messages[messages.length - 1];
      const user = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
      const call = (name: string, a: object) => ({ id: `c${Math.random().toString(36).slice(2, 7)}`, type: "function" as const, function: { name, arguments: JSON.stringify(a) } });
      const usage = { prompt_tokens: 0, completion_tokens: 0 };
      if (!tools.length) { onText?.("OK."); return { content: "OK.", tool_calls: [], usage }; }
      if (last.role === "user") {
        if (/^(something nice|make it two)$/i.test(user.trim())) return { content: "", tool_calls: [call("ask_clarifying_question", { question: "What would you like to eat?" })], usage };
        const q = /biryani/i.test(user) ? "biryani" : /dessert/i.test(user) ? "dessert" : /chinese/i.test(user) ? "chinese" : /egg/i.test(user) ? "egg" : "";
        return { content: "", tool_calls: [call("search_restaurants", { query: q, limit: 3 })], usage };
      }
      if (last.role === "tool") {
        const j = JSON.parse(last.content ?? "{}");
        if (j.restaurants?.[0]?.dishes?.[0]) return { content: "", tool_calls: [call("add_to_cart", { dish_id: j.restaurants[0].dishes[0].id, quantity: 1 })], usage };
        if (j.action) return { content: "", tool_calls: [call("preview_order", {})], usage };
        if (j.confirmation_id) { onText?.("Shall I place this order?"); return { content: "Shall I place this order?", tool_calls: [], usage }; }
        onText?.("Sorry, I couldn't find a safe match for that."); return { content: "Sorry, I couldn't find a safe match for that.", tool_calls: [], usage };
      }
      return { content: "ok", tool_calls: [], usage };
    },
  };
}

