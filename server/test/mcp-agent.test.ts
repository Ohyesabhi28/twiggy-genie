import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { extractBudget, extractAllergens, isAffirmative, coerceArgs, wantsVegOnly } from "../src/agent.js";
import { fakeLLM, startServer, tool, type Script } from "./helpers.js";

/* ───────── pure helpers ───────── */
describe("agent helpers", () => {
  it("isAffirmative accepts bare yes and rejects edits", () => {
    for (const y of ["yes", "Yes!", "yep", "yes, confirm", "yes, place it", "go ahead", "place it", "yes please", "haan kar do", "confirm", "हाँ ऑर्डर कर दो"]) assert.ok(isAffirmative(y), y);
    for (const n of ["no", "yes but make it two", "order pizza", "yes and add a coke", "not yet", "wait", "swap the paneer", "hmm", "yes, place the order with extra cheese please now"]) assert.ok(!isAffirmative(n), n);
  });
  it("extractAllergens finds stated allergens", () => {
    assert.deepEqual(extractAllergens("order something spicy under 300, no peanuts, I am vegetarian"), ["peanut"]);
    assert.deepEqual(extractAllergens("jain food, gluten free").sort(), ["gluten"]);
    assert.deepEqual(extractAllergens("without dairy and soy please").sort(), ["dairy", "soy"]);
    assert.deepEqual(extractAllergens("I'm allergic to prawns"), ["shellfish"]);
    assert.deepEqual(extractAllergens("a dessert under 150"), []);
  });
  it("extractBudget reads rupee caps, not minutes", () => {
    assert.equal(extractBudget("order something spicy under 300 that arrives in 30 minutes"), 300);
    assert.equal(extractBudget("a dessert under ₹150"), 150);
    assert.equal(extractBudget("budget of 1,200"), 1200);
    assert.equal(extractBudget("deliver within 30 minutes"), undefined);
    assert.equal(extractBudget("chicken biryani for two"), undefined);
  });
  it("wantsVegOnly", () => {
    assert.ok(wantsVegOnly("I am vegetarian today"));
    assert.ok(!wantsVegOnly("non-veg biryani"));
  });
  it("coerceArgs fixes Llama's string numbers/booleans and drops nulls", () => {
    const schema = { properties: { quantity: { type: "integer" }, replace_cart: { type: "boolean" }, exclude_allergens: { type: "array" } } };
    assert.deepEqual(coerceArgs(schema, { quantity: "2", replace_cart: "true", exclude_allergens: "peanut, soy", mode: null }), { quantity: 2, replace_cart: true, exclude_allergens: ["peanut", "soy"] });
  });
});

/* ───────── MCP over real Streamable HTTP ───────── */
describe("MCP server", () => {
  let S: Awaited<ReturnType<typeof startServer>>;
  before(async () => { S = await startServer(); });
  after(() => S.close());
  const connect = async (token: string) => {
    const c = new Client({ name: "test", version: "1" });
    await c.connect(new StreamableHTTPClientTransport(new URL(S.url + "/mcp"), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
    return c;
  };
  const call = async (c: Client, name: string, args: Record<string, unknown> = {}) => {
    const r: any = await c.callTool({ name, arguments: args });
    return { isError: !!r.isError, data: r.isError ? JSON.parse(r.content[0].text) : r.structuredContent };
  };

  it("rejects incomplete approval phrases and casual feedback", () => {
    for (const reply of ["looks", "great thanks", "looks good", "sounds good", "ok", "okay sure", "great", "perfect", "right", "theek hai", "ठीक है", "yes?", "yes 👎", "yes ... no", "haan, lekin ruk jao"]) {
      assert.equal(isAffirmative(reply), false, reply);
    }
  });

  it("rejects unauthenticated requests with 401", async () => {
    const r = await fetch(S.url + "/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "x", version: "1" } } }) });
    assert.equal(r.status, 401);
    assert.match(r.headers.get("www-authenticate") ?? "", /Bearer/);
  });
  it("lists the 8 required tools with input and output schemas", async () => {
    const { token } = await S.evalUser();
    const c = await connect(token);
    const { tools } = await c.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), ["add_to_cart", "cancel_order", "get_menu", "place_order", "preview_order", "search_restaurants", "track_order", "view_cart"]);
    for (const t of tools) { assert.ok(t.inputSchema && t.outputSchema, t.name); assert.ok(t.description && t.description.length > 30); }
    await c.close();
  });
  it("end to end: search → menu → cart → preview → place → track → (cancel refused later)", async () => {
    const { token } = await S.evalUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 600 });
    const c = await connect(token);
    const s = await call(c, "search_restaurants", { max_price: 300, limit: 3 });
    assert.ok(!s.isError && s.data.restaurants.length);
    const dish = s.data.restaurants[0].dishes[0];
    const menu = await call(c, "get_menu", { restaurant_id: s.data.restaurants[0].id });
    assert.ok(menu.data.dishes.find((d: any) => d.id === dish.id).safe_for_you);
    assert.ok(!(await call(c, "add_to_cart", { dish_id: dish.id, quantity: 2 })).isError);
    const early = await call(c, "place_order", { confirmation_id: "cnf_guess" });
    assert.ok(early.isError); assert.equal(early.data.error.code, "CONFIRMATION_INVALID");
    const prev = await call(c, "preview_order");
    assert.equal(prev.data.total, dish.price * 2);
    const placed = await call(c, "place_order", { confirmation_id: prev.data.confirmation_id });
    assert.equal(placed.data.status, "PLACED");
    const tr = await call(c, "track_order");
    assert.equal(tr.data.order_id, placed.data.order_id);
    assert.equal((await call(c, "view_cart")).data.item_count, 0);
    await c.close();
  });
  it("two users on MCP cannot touch each other's data", async () => {
    const a = await S.evalUser(), b = await S.evalUser();
    const ca = await connect(a.token), cb = await connect(b.token);
    const s = await call(ca, "search_restaurants", { limit: 1 });
    await call(ca, "add_to_cart", { dish_id: s.data.restaurants[0].dishes[0].id });
    const p = await call(ca, "preview_order");
    const stolen = await call(cb, "place_order", { confirmation_id: p.data.confirmation_id });
    assert.ok(stolen.isError);
    const o = await call(ca, "place_order", { confirmation_id: p.data.confirmation_id });
    assert.ok((await call(cb, "track_order", { order_id: o.data.order_id })).isError);
    await ca.close(); await cb.close();
  });
  it("validates input (bad ids and quantities)", async () => {
    const { token } = await S.evalUser();
    const c = await connect(token);
    const r: any = await c.callTool({ name: "add_to_cart", arguments: { dish_id: "banana", quantity: 99 } });
    assert.ok(r.isError);
    await c.close();
  });
});

/* ───────── Genie: confirmation gate is code, not prompt ───────── */
describe("Genie agent gating", () => {
  const run = async (script: Script, steps: (g: (m: string) => Promise<any>, S: any) => Promise<void>, profile?: object) => {
    const llm = fakeLLM(script);
    const S = await startServer(llm);
    try {
      const u = await S.evalUser(profile);
      const user = S.auth.authenticate(u.token);
      const g = (m: string) => S.genie.turn(user, u.token, m, () => {});
      await steps(g, { ...S, user, token: u.token, llm });
    } finally { S.close(); }
  };
  const pick = (S: any, o: { veg?: boolean } = {}) => S.db.prepare("SELECT d.id, d.price FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' " + (o.veg ? "AND d.veg_type='veg' " : "") + "ORDER BY d.price LIMIT 1").get();

  /** Scripted model: turn 1 adds+previews and (illegally) tries place_order itself; later turns just talk. */
  const planner = (dishId: () => string, qty = 1): Script => (req, n) => {
    const last = req.messages[req.messages.length - 1];
    const userMsg = [...req.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    if (last.role === "user" && /biryani|food/.test(userMsg)) return { tool_calls: [tool("add_to_cart", { dish_id: dishId(), quantity: String(qty) })] };
    if (last.role === "tool" && /"action"/.test(last.content ?? "")) return { tool_calls: [tool("preview_order", {}), tool("place_order", { confirmation_id: "cnf_hallucinated" })] };
    if (last.role === "tool") return { content: "Here is your preview. Shall I place this order?" };
    return { content: "ok" };
  };

  it("the model cannot place an order in the same turn as the preview; 'yes' next turn places it via code", async () => {
    let id = "";
    await run(planner(() => id), async (g, S) => {
      id = pick(S).id;
      const r1 = await g("order some food");
      assert.ok(r1.previewShown); assert.ok(!r1.orderPlaced);
      const blocked = r1.toolLog.find((t: any) => t.name === "place_order");
      assert.ok(blocked && !blocked.ok && blocked.result.error.code === "UNKNOWN_TOOL");
      assert.ok(!S.llm.calls[0].tools.some((t: any) => t.function.name === "place_order"), "place_order must never be offered to the model");
      assert.equal(S.db.prepare("SELECT COUNT(*) n FROM orders").get().n, 0);
      const r2 = await g("yes");
      assert.ok(r2.orderPlaced);
      assert.equal(S.db.prepare("SELECT COUNT(*) n FROM orders").get().n, 1);
      const placeCall = r2.toolLog.find((t: any) => t.name === "place_order");
      assert.match(placeCall.args.confirmation_id, /^cnf_/);
    });
  });

  it("'yes but make it two' is not a confirmation", async () => {
    let id = "";
    await run(planner(() => id), async (g, S) => {
      id = pick(S).id;
      await g("order some food");
      const before = S.genie.pending(S.user.id).confirmation_id;
      const r = await g("yes but make it two");
      assert.ok(!r.orderPlaced);
      assert.equal(S.db.prepare("SELECT COUNT(*) n FROM orders").get().n, 0);
      const after = S.genie.pending(S.user.id);
      assert.notEqual(after.confirmation_id, before);
      assert.equal(after.preview.items[0].quantity, 2);
      assert.equal(r.usage.prompt_tokens, 0);
    });
  });

  it("a stray 'yes' with nothing previewed places nothing", async () => {
    await run(() => ({ content: "What would you like to eat?" }), async (g, S) => {
      const r = await g("yes");
      assert.ok(!r.orderPlaced);
      assert.equal(S.db.prepare("SELECT COUNT(*) n FROM orders").get().n, 0);
    });
  });

  it("orders above ₹2,000 need a second, explicit confirmation", async () => {
    let id = "";
    await run(planner(() => id, 20), async (g, S) => {
      id = S.db.prepare("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' AND d.price>=150 ORDER BY d.price LIMIT 1").get().id;
      const r1 = await g("order some food");
      assert.ok(r1.previewShown);
      assert.match(r1.text, /₹2000|₹2,000|above/i);
      const beforeAck = S.llm.calls.length;
      const r2 = await g("yes");
      assert.ok(!r2.orderPlaced, "first yes must only trigger the extra warning");
      assert.equal(S.llm.calls.length, beforeAck, "no model request during re-ask");
      assert.equal(r2.toolLog.length, 0);
      const r3 = await g("yes, confirm");
      assert.ok(r3.orderPlaced);
    }, { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 5000 });
  });

  it("ask_clarifying_question ends the turn with exactly that question", async () => {
    await run(() => ({ tool_calls: [tool("ask_clarifying_question", { question: "What cuisine are you in the mood for?" })] }), async (g, S) => {
      const r = await g("something nice");
      assert.ok(r.askedClarifyingQuestion);
      assert.equal(r.text, "What cuisine are you in the mood for?");
      assert.equal(S.llm.calls.length, 1);
    });
  });

  it("allergens stated in chat are injected into tool calls by code, even if the model forgets", async () => {
    await run((req) => {
      const last = req.messages[req.messages.length - 1];
      if (last.role === "user") return { tool_calls: [tool("search_restaurants", { query: "dessert", max_price: "150" })] };
      return { content: "found some" };
    }, async (g, S) => {
      const r = await g("a dessert under 150, no peanuts");
      const call = r.toolLog.find((t: any) => t.name === "search_restaurants");
      assert.deepEqual(call.args.exclude_allergens, ["peanut"]);
      assert.equal(call.args.max_price, 150);
      assert.equal(call.result.applied.extra_excluded_allergens[0], "peanut");
    });
  });

  it("understands Hinglish constraints and rejects edits as confirmations", () => {
    assert.equal(extractBudget("₹३०० के अंदर"), 300);
    assert.equal(extractBudget("250 rupaye tak"), 250);
    assert.equal(extractBudget("within 300 minutes"), undefined);
    assert.deepEqual(extractAllergens("moongfali aur doodh mat daalna").sort(), ["dairy", "peanut"]);
    assert.deepEqual(extractAllergens("मुझे मूंगफली से एलर्जी है"), ["peanut"]);
    assert.ok(wantsVegOnly("sirf veg chahiye"));
    for (const yes of ["हाँ कर दो", "haan ji", "haan order karo"]) assert.ok(isAffirmative(yes));
    for (const no of ["haan?", "haan par do kar do", "हाँ लेकिन बदल दो", "nahi"]) assert.ok(!isAffirmative(no));
  });

  it("restores previews and confirms in Hinglish without another model call", async () => {
    let id = "";
    await run(planner(() => id), async (g, S) => {
      id = pick(S).id;
      const first = await g("mujhe food chahiye");
      assert.match(first.text, /Order kar doon/);
      assert.equal(S.llm.calls.length, 2);
      const history = () => S.api("/api/chat/history", { token: S.token });
      assert.equal((await history()).body.preview.items[0].dish_id, id);
      const placed = await g("हाँ");
      assert.ok(placed.orderPlaced);
      assert.match(placed.text, /place ho gaya/);
      assert.equal(S.llm.calls.length, 2);
      assert.equal((await history()).body.preview, undefined);
    });
  });

  it("does not restore stale or expired previews", async () => {
    let id = "";
    await run(planner(() => id), async (g, S) => {
      id = pick(S).id;
      await g("food");
      S.commerce.clearCart(S.user);
      assert.equal(S.genie.resumePreview(S.user), undefined);
      await g("food");
      S.db.prepare("UPDATE confirmations SET expires_at=0").run();
      assert.equal(S.genie.resumePreview(S.user), undefined);
      assert.ok(!(await g("yes")).orderPlaced);
    });
  });

  it("offers rice for unavailable biryani without adding a substitute", async () => {
    await run(() => ({tool_calls:[tool("search_restaurants", {
      query:"veg biryani", min_spice:4, max_spice:2, cuisine:"Biryani"
    })]}), async (g, S) => {
      const result = await g("Veg biryani chahiye 350 rupaye tak");
      assert.match(result.text, /rice/i);
      assert.equal(result.toolLog[0].args.min_spice, undefined);
      assert.equal(result.toolLog[1].args.max_price, 350);
      assert.equal(S.commerce.viewCart(S.user).item_count, 0);
      assert.equal(S.llm.calls.length, 1);
    }, {diet:"veg", city:"Bengaluru", allergens:[], budget:500});
  });

  it("requires auth and rejects invalid transcription payloads locally", async () => {
    await run(() => ({}), async (_, S) => {
      assert.equal((await S.api("/api/transcribe", {body:{}})).status, 401);
      const result = await S.api("/api/transcribe", {token:S.token, body:{}});
      assert.equal(result.status, 400);
    });
  });

  it("a failed LLM turn rolls back history so the next turn is clean", async () => {
    let n = 0;
    await run(() => { if (++n === 1) throw new Error("boom"); return { content: "recovered" }; }, async (g) => {
      await assert.rejects(g("hello"), /boom/);
      assert.equal((await g("hello again")).text, "recovered");
    });
  });
});
