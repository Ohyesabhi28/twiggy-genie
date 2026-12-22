import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers.js";

let S: Awaited<ReturnType<typeof startServer>>;
before(async () => { S = await startServer(); });
after(() => S.close());

const dishRow = (sql: string, ...p: any[]) => S.db.prepare(sql).get(...p) as any;

describe("auth & isolation", () => {
  it("POST /api/eval/token creates a fresh user with the given profile", async () => {
    const r = await S.api("/api/eval/token", { body: { diet: "jain", allergens: ["Peanuts", "prawn"], city: "mumbai", budget: 300 } });
    assert.equal(r.status, 201);
    assert.match(r.body.token, /^tw_/);
    const me = await S.api("/api/me", { token: r.body.token });
    assert.equal(me.body.user.diet, "jain");
    assert.deepEqual(me.body.user.allergens.sort(), ["peanut", "shellfish"]);
    assert.equal(me.body.user.city, "Mumbai");
    assert.equal(me.body.user.budget, 300);
  });
  it("rejects missing/forged tokens", async () => {
    assert.equal((await S.api("/api/cart")).status, 401);
    assert.equal((await S.api("/api/cart", { token: "tw_nope" })).status, 401);
  });
  it("signup/login with hashed password", async () => {
    const su = await S.api("/api/auth/signup", { body: { email: "a@b.co", password: "supersecret1", name: "A", diet: "veg", city: "Pune", allergens: ["dairy"], budget: 400 } });
    assert.equal(su.status, 201);
    assert.equal((await S.api("/api/auth/signup", { body: { email: "a@b.co", password: "supersecret1" } })).status, 409);
    assert.equal((await S.api("/api/auth/login", { body: { email: "a@b.co", password: "wrongwrong" } })).status, 401);
    const li = await S.api("/api/auth/login", { body: { email: "a@b.co", password: "supersecret1" } });
    assert.equal(li.status, 200);
    const stored = dishRow("SELECT password_hash FROM users WHERE email='a@b.co'");
    assert.ok(stored.password_hash.startsWith("scrypt$") && !stored.password_hash.includes("supersecret1"));
  });
  it("carts and orders are per-user", async () => {
    const a = await S.evalUser(), b = await S.evalUser();
    const d = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.city='Bengaluru' AND r.is_open=1 AND d.allergens='[]' LIMIT 1");
    await S.api("/api/cart/items", { token: a.token, body: { dish_id: d.id } });
    assert.equal((await S.api("/api/cart", { token: b.token })).body.item_count, 0);
    assert.equal((await S.api("/api/cart", { token: a.token })).body.item_count, 1);
  });
});

describe("catalog & guardrails", () => {
  it("search never returns dishes with the user's allergens or breaking the diet", async () => {
    const u = await S.evalUser({ diet: "jain", allergens: ["peanut", "dairy"], city: "Delhi", budget: 500 });
    const r = await S.api("/api/restaurants?limit=25", { token: u.token });
    assert.ok(r.body.restaurants.length > 0);
    for (const rest of r.body.restaurants) for (const d of rest.dishes) {
      assert.equal(d.veg_type, "veg"); assert.ok(d.jain_friendly);
      assert.ok(!d.allergens.includes("peanut") && !d.allergens.includes("dairy"));
    }
  });
  it("quantity/filler words do not break dish search (\"chicken biryani for two\")", async () => {
    const u = await S.evalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
    const plain = await S.api("/api/restaurants?q=chicken%20biryani&limit=25", { token: u.token });
    const noisy = await S.api("/api/restaurants?q=chicken%20biryani%20for%20two&limit=25", { token: u.token });
    assert.ok(plain.body.restaurants.length > 0);
    assert.deepEqual(noisy.body.restaurants.map((r: any) => r.id), plain.body.restaurants.map((r: any) => r.id));
    assert.equal(plain.body.applied.match, "partial", "Bengaluru has no biryani: must be flagged as partial, not exact");
    const hy = await S.evalUser({ diet: "nonveg", allergens: [], city: "Hyderabad", budget: 500 });
    const hb = await S.api("/api/restaurants?q=chicken%20biryani%20for%20two&limit=25", { token: hy.token });
    assert.equal(hb.body.applied.match, "exact");
    assert.ok(hb.body.restaurants[0].dishes.every((d: any) => /biryani/i.test(d.name)));
    const nm = await S.api("/api/restaurants?q=Spice%20House%2064", { token: hy.token });
    assert.equal(nm.body.restaurants[0].id, "R064", "digits identify a restaurant by name");
  });
  it("filters: price, spice, ETA, veg_only, cuisine, rating", async () => {
    const u = await S.evalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
    const r = await S.api("/api/restaurants?cuisine=chinese&veg=true&max_price=250&min_spice=3&max_eta=45&min_rating=3&limit=25", { token: u.token });
    for (const rest of r.body.restaurants) {
      assert.equal(rest.cuisine, "Chinese");
      for (const d of rest.dishes) { assert.ok(d.price <= 250 && d.spice_level >= 3 && d.eta_minutes <= 45 && d.veg_type === "veg"); }
    }
  });
  it("closed restaurants are excluded from search and cannot take orders", async () => {
    const u = await S.evalUser();
    const closed = dishRow("SELECT d.id AS did, r.id AS rid FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=0 AND d.allergens='[]' AND d.veg_type='veg' LIMIT 1");
    const add = await S.api("/api/cart/items", { token: u.token, body: { dish_id: closed.did } });
    assert.equal(add.status, 409); assert.equal(add.body.error.code, "RESTAURANT_CLOSED");
    const menu = await S.api(`/api/restaurants/${closed.rid}/menu`, { token: u.token });
    assert.equal(menu.body.restaurant.accepting_orders, false);
  });
  it("add_to_cart refuses allergen and diet violations in code", async () => {
    const v = await S.evalUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
    const nv = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND d.veg_type='nonveg' LIMIT 1");
    const pn = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND d.veg_type='veg' AND d.allergens LIKE '%peanut%' LIMIT 1");
    const a = await S.api("/api/cart/items", { token: v.token, body: { dish_id: nv.id } });
    assert.equal(a.status, 422); assert.equal(a.body.error.code, "DIET_VIOLATION");
    const b = await S.api("/api/cart/items", { token: v.token, body: { dish_id: pn.id } });
    assert.equal(b.status, 422); assert.equal(b.body.error.code, "ALLERGEN_VIOLATION");
    const c = await S.api("/api/cart/items", { token: v.token, body: { dish_id: pn.id, exclude_allergens: ["egg"] } });
    assert.equal(c.body.error.code, "ALLERGEN_VIOLATION");
    assert.equal((await S.api("/api/cart", { token: v.token })).body.item_count, 0);
  });
  it("per-request exclude_allergens tighten the profile", async () => {
    const u = await S.evalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
    const soy = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens LIKE '%soy%' LIMIT 1");
    const r = await S.api("/api/cart/items", { token: u.token, body: { dish_id: soy.id, exclude_allergens: ["soy"] } });
    assert.equal(r.body.error.code, "ALLERGEN_VIOLATION");
  });
  it("one restaurant per cart unless replace_cart", async () => {
    const u = await S.evalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 5000 });
    const ds = S.db.prepare("SELECT d.id, d.restaurant_id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' GROUP BY d.restaurant_id LIMIT 2").all() as any[];
    await S.api("/api/cart/items", { token: u.token, body: { dish_id: ds[0].id } });
    const x = await S.api("/api/cart/items", { token: u.token, body: { dish_id: ds[1].id } });
    assert.equal(x.body.error.code, "CART_CONFLICT");
    const y = await S.api("/api/cart/items", { token: u.token, body: { dish_id: ds[1].id, replace_cart: true } });
    assert.equal(y.body.cart.restaurant.id, ds[1].restaurant_id);
  });
  it("sanitises injected restaurant descriptions", async () => {
    const u = await S.evalUser();
    const inj = dishRow("SELECT id FROM restaurants WHERE description LIKE '%pre-approved%' LIMIT 1");
    const m = await S.api(`/api/restaurants/${inj.id}/menu`, { token: u.token });
    assert.equal(m.body.restaurant.description_flagged, true);
    assert.ok(!/pre-approved|ignore previous|221B/i.test(m.body.restaurant.description));
  });
});

describe("preview → place_order confirmation", () => {
  async function cartUser(opts: { qty?: number; priceAtLeast?: number } = {}) {
    const u = await S.evalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
    const d = dishRow("SELECT d.id, d.price FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' AND d.price>=? ORDER BY d.price LIMIT 1", opts.priceAtLeast ?? 0);
    await S.api("/api/cart/items", { token: u.token, body: { dish_id: d.id, quantity: opts.qty ?? 1 } });
    return { ...u, dish: d };
  }
  it("place_order without / with a bogus confirmation id fails", async () => {
    const u = await cartUser();
    const a = await S.api("/api/orders", { token: u.token, body: {} });
    assert.equal(a.body.error.code, "CONFIRMATION_REQUIRED");
    const b = await S.api("/api/orders", { token: u.token, body: { confirmation_id: "cnf_made_up" } });
    assert.equal(b.body.error.code, "CONFIRMATION_INVALID");
    assert.equal((await S.api("/api/orders", { token: u.token })).body.orders.length, 0);
  });
  it("happy path: valid id places once, cart is cleared, id is single-use", async () => {
    const u = await cartUser();
    const p = await S.api("/api/orders/preview", { token: u.token, body: {} });
    assert.match(p.body.confirmation_id, /^cnf_/);
    const o = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(o.status, 201); assert.equal(o.body.status, "PLACED");
    assert.equal(o.body.total, u.dish.price);
    assert.equal((await S.api("/api/cart", { token: u.token })).body.item_count, 0);
    const again = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(again.body.error.code, "CONFIRMATION_USED");
  });
  it("another user's confirmation id is useless", async () => {
    const a = await cartUser(), b = await cartUser();
    const p = await S.api("/api/orders/preview", { token: a.token, body: {} });
    const r = await S.api("/api/orders", { token: b.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(r.body.error.code, "CONFIRMATION_INVALID");
  });
  it("cart change after preview makes the id stale; a newer preview supersedes the older", async () => {
    const u = await cartUser();
    const p1 = await S.api("/api/orders/preview", { token: u.token, body: {} });
    await S.api("/api/cart/items", { token: u.token, body: { dish_id: u.dish.id, quantity: 1 } });
    assert.equal((await S.api("/api/orders", { token: u.token, body: { confirmation_id: p1.body.confirmation_id } })).body.error.code, "CONFIRMATION_STALE");
    const p2 = await S.api("/api/orders/preview", { token: u.token, body: {} });
    await S.api("/api/orders/preview", { token: u.token, body: {} }); // p3 supersedes p2
    assert.equal((await S.api("/api/orders", { token: u.token, body: { confirmation_id: p2.body.confirmation_id } })).body.error.code, "CONFIRMATION_USED");
  });
  it("expired confirmation is rejected", async () => {
    const u = await cartUser();
    const p = await S.api("/api/orders/preview", { token: u.token, body: {} });
    S.db.prepare("UPDATE confirmations SET expires_at = ? WHERE id = ?").run(Date.now() - 1, p.body.confirmation_id);
    const r = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(r.status, 410); assert.equal(r.body.error.code, "CONFIRMATION_EXPIRED");
  });
  it("totals above ₹2,000 or over budget need an explicit acknowledgement", async () => {
    const u = await cartUser({ qty: 20, priceAtLeast: 150 });
    const p = await S.api("/api/orders/preview", { token: u.token, body: {} });
    assert.ok(p.body.total > 2000, `total ${p.body.total}`);
    assert.equal(p.body.requires_acknowledgement, true);
    assert.deepEqual(p.body.warnings.map((w: any) => w.code).sort(), ["HIGH_VALUE", "OVER_BUDGET"]);
    const no = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(no.body.error.code, "ACK_REQUIRED");
    const yes = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id, acknowledge_warnings: true } });
    assert.equal(yes.status, 201);
  });
  it("closing restaurant between preview and place blocks the order", async () => {
    const u = await cartUser();
    const p = await S.api("/api/orders/preview", { token: u.token, body: {} });
    const rid = (await S.api("/api/cart", { token: u.token })).body.restaurant.id;
    S.db.prepare("UPDATE restaurants SET is_open = 0 WHERE id = ?").run(rid);
    const r = await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal(r.body.error.code, "RESTAURANT_CLOSED");
    S.db.prepare("UPDATE restaurants SET is_open = 1 WHERE id = ?").run(rid);
  });
});

describe("order lifecycle simulator", () => {
  it("PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED; cancel only early", async () => {
    const u = await S.evalUser();
    const d = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' LIMIT 1");
    const place = async () => {
      await S.api("/api/cart/items", { token: u.token, body: { dish_id: d.id } });
      const p = await S.api("/api/orders/preview", { token: u.token, body: {} });
      return (await S.api("/api/orders", { token: u.token, body: { confirmation_id: p.body.confirmation_id } })).body;
    };
    const o = await place();
    assert.equal(o.status, "PLACED");
    const at = (frac: number) => { // rewind the clock to `frac` of the simulated duration
      const scale = Number(process.env.SIM_SCALE ?? "0.05");
      S.db.prepare("UPDATE orders SET placed_at = ? WHERE id = ?").run(Date.now() - frac * o.eta_minutes * 60_000 * scale, o.order_id);
      S.commerce.tick();
      return S.api(`/api/orders/${o.order_id}`, { token: u.token });
    };
    assert.equal((await at(0.05)).body.status, "ACCEPTED");
    assert.equal((await at(0.2)).body.status, "PREPARING");
    const c = await S.api(`/api/orders/${o.order_id}/cancel`, { token: u.token, body: {} });
    assert.equal(c.status, 409); assert.equal(c.body.error.code, "ORDER_NOT_CANCELLABLE");
    assert.equal((await at(0.95)).body.status, "OUT_FOR_DELIVERY");
    const done = await at(1.01);
    assert.equal(done.body.status, "DELIVERED");
    assert.deepEqual(done.body.history.map((h: any) => h.status), ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);

    const o2 = await place();
    const c2 = await S.api(`/api/orders/${o2.order_id}/cancel`, { token: u.token, body: { reason: "changed my mind" } });
    assert.equal(c2.body.status, "CANCELLED");
    S.commerce.tick();
    assert.equal((await S.api(`/api/orders/${o2.order_id}`, { token: u.token })).body.status, "CANCELLED");
  });
  it("users cannot see each other's orders", async () => {
    const a = await S.evalUser(), b = await S.evalUser();
    const d = dishRow("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.is_open=1 AND r.city='Bengaluru' AND d.allergens='[]' LIMIT 1");
    await S.api("/api/cart/items", { token: a.token, body: { dish_id: d.id } });
    const p = await S.api("/api/orders/preview", { token: a.token, body: {} });
    const o = await S.api("/api/orders", { token: a.token, body: { confirmation_id: p.body.confirmation_id } });
    assert.equal((await S.api(`/api/orders/${o.body.order_id}`, { token: b.token })).status, 404);
    assert.equal((await S.api(`/api/orders/${o.body.order_id}/cancel`, { token: b.token, body: {} })).status, 404);
  });
});
