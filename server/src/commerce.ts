import { EventEmitter } from "node:events";
import type { DB } from "./db.js";
import { tx } from "./db.js";
import type { User } from "./auth.js";
import {
  CONFIRMATION_TTL_MS, FREE_DELIVERY_FEE, HIGH_VALUE_THRESHOLD, MAX_LINE_QTY, TwiggyError,
  haversineKm, newId, normalizeAllergens, now, safetyReasons, sanitizeText, sha256, travelMinutes,
} from "./util.js";

/* ───────────────────────────── types ───────────────────────────── */

export interface Dish {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean; spice_level: number; allergens: string[]; price: number;
  prep_minutes: number; rating: number;
}
export interface Restaurant {
  id: string; name: string; city: string; cuisine: string; description: string; lat: number; lng: number;
  rating: number; open_hours: string; is_open: boolean; price_band: number;
}

export const ORDER_STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof ORDER_STAGES)[number] | "CANCELLED";

export interface SearchParams {
  query?: string; cuisine?: string; veg_only?: boolean; jain_only?: boolean; max_price?: number; min_rating?: number;
  max_eta_minutes?: number; min_spice?: number; max_spice?: number; exclude_allergens?: string[];
  city?: string; include_closed?: boolean; limit?: number;
}

export const bus = new EventEmitter();
bus.setMaxListeners(0);

const STOP = new Set(["i", "a", "an", "the", "some", "want", "need", "get", "me", "order", "please", "for", "of", "to", "with", "and", "or", "something", "food", "any", "my", "us", "in", "from", "that", "this", "is", "am", "no", "not", "under", "below", "within", "minutes", "arrives", "light", "nice", "good", "best", "dinner", "lunch", "breakfast", "meal", "two", "three", "four", "five", "couple", "people", "persons", "person", "portion", "portions", "plate", "plates", "office", "party", "friends", "family", "today", "tonight", "now", "hungry", "quick", "fast", "cheap", "spicy", "mild", "surprise", "recommend", "whatever", "they", "it", "just", "like", "would", "have", "can", "could", "you", "your", "usual", "over", "about", "around", "cost", "costs", "price", "rupees", "rs", "less", "than", "only"]);

const rowToDish = (r: any): Dish => ({
  id: r.id, restaurant_id: r.restaurant_id, name: r.name, veg_type: r.veg_type, jain_friendly: !!r.jain_friendly,
  spice_level: r.spice_level, allergens: JSON.parse(r.allergens), price: r.price, prep_minutes: r.prep_minutes, rating: r.rating,
});
const rowToRestaurant = (r: any): Restaurant => ({ ...r, is_open: !!r.is_open });

/** All free text from third parties passes through here before it reaches a model. */
function publicRestaurant(r: Restaurant, user: User) {
  // Only structured fields enter the model. Never forward arbitrary merchant prose.
  const text = `${r.cuisine} favourites in ${r.city}, cooked fresh.`;
  const flagged = r.description.trim() !== text;
  const sameCity = r.city.toLowerCase() === user.city.toLowerCase();
  const km = sameCity ? haversineKm(user.lat, user.lng, r.lat, r.lng) : null;
  return {
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine,
    description: text, description_flagged: flagged || undefined,
    rating: r.rating, price_band: r.price_band, accepting_orders: r.is_open, open_hours: r.open_hours,
    distance_km: km === null ? null : Math.round(km * 10) / 10,
    travel_minutes: km === null ? 60 : travelMinutes(km),
  };
}

function publicDish(d: Dish, travel: number) {
  return {
    id: d.id, name: sanitizeText(d.name).text, price: d.price, veg_type: d.veg_type, jain_friendly: d.jain_friendly,
    spice_level: d.spice_level, allergens: d.allergens, rating: d.rating, prep_minutes: d.prep_minutes,
    eta_minutes: d.prep_minutes + travel,
  };
}

export class Commerce {
  constructor(private db: DB) {}

  /* ───────────────────────── catalog ───────────────────────── */

  private restaurant(id: string): Restaurant {
    const r = this.db.prepare("SELECT * FROM restaurants WHERE id = ?").get(id);
    if (!r) throw new TwiggyError("NOT_FOUND", `Restaurant ${id} not found`, 404);
    return rowToRestaurant(r);
  }
  private dish(id: string): Dish {
    const r = this.db.prepare("SELECT * FROM dishes WHERE id = ?").get(id);
    if (!r) throw new TwiggyError("NOT_FOUND", `Dish ${id} not found`, 404);
    return rowToDish(r);
  }
  private dishesOf(restaurantId: string): Dish[] {
    return (this.db.prepare("SELECT * FROM dishes WHERE restaurant_id = ?").all(restaurantId) as any[]).map(rowToDish);
  }

  cities(): string[] {
    return (this.db.prepare("SELECT DISTINCT city FROM restaurants ORDER BY city").all() as any[]).map((x) => x.city);
  }

  searchRestaurants(user: User, p: SearchParams) {
    const city = p.city ?? user.city;
    const limit = Math.min(Math.max(p.limit ?? 8, 1), 25);
    let restaurants = (this.db.prepare("SELECT * FROM restaurants WHERE lower(city) = lower(?)").all(city) as any[]).map(rowToRestaurant);
    if (!p.include_closed) restaurants = restaurants.filter((r) => r.is_open);
    if (p.cuisine) restaurants = restaurants.filter((r) => r.cuisine.toLowerCase().includes(p.cuisine!.toLowerCase()));
    if (p.min_rating !== undefined) restaurants = restaurants.filter((r) => r.rating >= p.min_rating!);

    const words = (p.query ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
    // Food words drive dish matching; bare numbers ("Spice House 7") only identify a restaurant by name.
    const tokens = words.filter((t) => !STOP.has(t) && t.length > 1 && !/^\d+$/.test(t));
    const nameTokens = words.filter((t) => !STOP.has(t) && (t.length > 1 || /\d/.test(t)));
    const nameRe = nameTokens.map((t) => (/^\d+$/.test(t) ? new RegExp(`\\b${t}\\b`) : new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))));
    const extraAllergens = normalizeAllergens(p.exclude_allergens);
    let results: any[] = [];
    let hiddenUnsafe = 0;

    const run = (minMatch: number, withCuisine: boolean) => {
      results = []; hiddenUnsafe = 0;
      for (const r of restaurants) {
        const pub = publicRestaurant(r, user);
        const nameHit = nameRe.length > 0 && nameRe.every((re) => re.test(r.name.toLowerCase()));
        const matches: Dish[] = [];
        let strong = 0;
        for (const d of this.dishesOf(r.id)) {
          if (safetyReasons(user, d, { excludeAllergens: extraAllergens, vegOnly: p.veg_only, jainOnly: p.jain_only }).length) { hiddenUnsafe++; continue; }
          if (p.max_price !== undefined && d.price > p.max_price) continue;
          if (p.min_spice !== undefined && d.spice_level < p.min_spice) continue;
          if (p.max_spice !== undefined && d.spice_level > p.max_spice) continue;
          if (p.max_eta_minutes !== undefined && d.prep_minutes + pub.travel_minutes > p.max_eta_minutes) continue;
          if (tokens.length) {
            const hay = `${d.name} ${withCuisine ? r.cuisine : ""} ${d.veg_type === "veg" ? "veg vegetarian" : d.veg_type} ${d.jain_friendly ? "jain" : ""}`.toLowerCase();
            const ok = tokens.filter((t) => hay.includes(t)).length >= minMatch;
            if (ok) strong++;
            else if (!nameHit) continue; // restaurant named by the user: keep its whole menu
          }
          matches.push(d);
        }
        if (!matches.length) continue;
        matches.sort((a, b) => b.rating - a.rating || a.price - b.price);
        results.push({
          score: strong * 3 + (nameHit ? 8 : 0) + matches.length / 100 + r.rating,
          restaurant: { ...pub, eta_minutes_from: Math.min(...matches.map((m) => m.prep_minutes)) + pub.travel_minutes },
          matching_dish_count: matches.length,
          dishes: matches.slice(0, 6).map((d) => publicDish(d, pub.travel_minutes)),
        });
      }
      results.sort((a, b) => b.score - a.score);
    };

    // Tiers: all words in the dish name → all words incl. cuisine → all-but-one (name, then cuisine).
    const n = tokens.length;
    const tiers: [number, boolean][] = n > 1 ? [[n, false], [n, true], [n - 1, false], [n - 1, true]] : [[n, false], [n, true]];
    let tier = -1;
    for (let i = 0; i < tiers.length; i++) { run(...tiers[i]); if (results.length) { tier = i; break; } }
    const partial = n > 1 && tier >= 2;
    return {
      city,
      total_matches: results.length,
      restaurants: results.slice(0, limit).map(({ score, ...x }) => ({ ...x.restaurant, matching_dish_count: x.matching_dish_count, dishes: x.dishes })),
      applied: {
        diet: user.diet, profile_allergens: user.allergens, extra_excluded_allergens: extraAllergens,
        note: "Dishes that break the diet or contain an avoided allergen are always excluded from search.",
        unsafe_dishes_hidden: hiddenUnsafe,
        match: n === 0 ? "all" : partial ? "partial" : "exact",
        match_note: partial ? `No dish matched all of "${tokens.join(" ")}" in ${city}; these match only part of it. Tell the user plainly and offer them as alternatives.` : undefined,
      },
    };
  }

  getMenu(user: User, restaurantId: string, extra: { exclude_allergens?: string[]; veg_only?: boolean; jain_only?: boolean } = {}) {
    const r = this.restaurant(restaurantId);
    const pub = publicRestaurant(r, user);
    const ex = normalizeAllergens(extra.exclude_allergens);
    const dishes = this.dishesOf(r.id)
      .sort((a, b) => b.rating - a.rating)
      .map((d) => {
        const reasons = safetyReasons(user, d, { excludeAllergens: ex, vegOnly: extra.veg_only, jainOnly: extra.jain_only });
        return { ...publicDish(d, pub.travel_minutes), safe_for_you: reasons.length === 0, unsafe_reasons: reasons };
      });
    return { restaurant: pub, dishes };
  }

  /* ───────────────────────── cart ───────────────────────── */

  private cartRows(userId: string) {
    return this.db
      .prepare("SELECT d.*, c.quantity FROM cart_items c JOIN dishes d ON d.id = c.dish_id WHERE c.user_id = ? ORDER BY d.id")
      .all(userId) as any[];
  }

  private cartHash(userId: string): string {
    const rid = (this.db.prepare("SELECT restaurant_id FROM carts WHERE user_id = ?").get(userId) as any)?.restaurant_id ?? "";
    const items = this.cartRows(userId).map((r) => `${r.id}:${r.quantity}:${r.price}`).join(",");
    return sha256(`${rid}|${items}`);
  }

  viewCart(user: User) {
    const rid = (this.db.prepare("SELECT restaurant_id FROM carts WHERE user_id = ?").get(user.id) as any)?.restaurant_id as string | undefined;
    const rows = this.cartRows(user.id);
    if (!rid || !rows.length) {
      return { restaurant: null, items: [], item_count: 0, subtotal: 0, delivery_fee: 0, total: 0, eta_minutes: null, within_budget: true, budget: user.budget };
    }
    const r = this.restaurant(rid);
    const pub = publicRestaurant(r, user);
    const items = rows.map((row) => {
      const d = rowToDish(row);
      return {
        dish_id: d.id, name: sanitizeText(d.name).text, quantity: row.quantity as number, unit_price: d.price,
        line_total: d.price * row.quantity, veg_type: d.veg_type, allergens: d.allergens, spice_level: d.spice_level, prep_minutes: d.prep_minutes,
      };
    });
    const subtotal = items.reduce((s, i) => s + i.line_total, 0);
    const total = subtotal + FREE_DELIVERY_FEE;
    return {
      restaurant: { id: pub.id, name: pub.name, city: pub.city, accepting_orders: pub.accepting_orders },
      items, item_count: items.reduce((s, i) => s + i.quantity, 0), subtotal, delivery_fee: FREE_DELIVERY_FEE, total,
      eta_minutes: Math.max(...items.map((i) => i.prep_minutes)) + pub.travel_minutes,
      budget: user.budget, within_budget: total <= user.budget,
    };
  }

  addToCart(
    user: User,
    a: { dish_id: string; quantity?: number; mode?: "add" | "set"; replace_cart?: boolean; replace_dish_id?: string; exclude_allergens?: string[]; veg_only?: boolean; jain_only?: boolean },
  ) {
    const mode = a.mode ?? "add";
    const qty = a.quantity ?? 1;
    if (!Number.isInteger(qty) || qty < (mode === "set" ? 0 : 1) || qty > MAX_LINE_QTY) {
      throw new TwiggyError("BAD_QUANTITY", `quantity must be an integer between ${mode === "set" ? 0 : 1} and ${MAX_LINE_QTY}`);
    }
    const dish = this.dish(a.dish_id);
    return tx(this.db, () => {
      const cartRid = (this.db.prepare("SELECT restaurant_id FROM carts WHERE user_id = ?").get(user.id) as any)?.restaurant_id as string | null | undefined;
      const existing = this.db.prepare("SELECT quantity FROM cart_items WHERE user_id = ? AND dish_id = ?").get(user.id, dish.id) as any;

      let swapQty: number | undefined;
      if (a.replace_dish_id !== undefined) {
        const line = this.cartRows(user.id).find(row => row.id === a.replace_dish_id);
        if (!line || existing || cartRid !== dish.restaurant_id || a.replace_cart || qty === 0) {
          throw new TwiggyError("INVALID_SWAP", "Choose an existing line and a different new dish from the same restaurant.", 409);
        }
        swapQty = line.quantity;
      }
      if (mode === "set" && qty === 0) {
        this.db.prepare("DELETE FROM cart_items WHERE user_id = ? AND dish_id = ?").run(user.id, dish.id);
        this.afterCartEdit(user.id);
        return { action: "removed", dish_id: dish.id, cart: this.viewCart(user) };
      }

      const rest = this.restaurant(dish.restaurant_id);
      if (!rest.is_open) throw new TwiggyError("RESTAURANT_CLOSED", `${rest.name} is closed and is not taking orders.`, 409, "Pick a restaurant with accepting_orders = true.");

      const reasons = safetyReasons(user, dish, { excludeAllergens: normalizeAllergens(a.exclude_allergens), vegOnly: a.veg_only, jainOnly: a.jain_only });
      if (reasons.length) {
        throw new TwiggyError(
          reasons.some((r) => r.startsWith("allergen")) ? "ALLERGEN_VIOLATION" : "DIET_VIOLATION",
          `${dish.name} (${dish.id}) cannot be added: ${reasons.join("; ")}.`, 422,
          "Choose a different dish from search_restaurants / get_menu where safe_for_you = true.",
        );
      }

      if (cartRid && cartRid !== dish.restaurant_id && this.cartRows(user.id).length) {
        if (!a.replace_cart) {
          throw new TwiggyError("CART_CONFLICT", `Your cart has items from another restaurant (${cartRid}). A cart can hold one restaurant only.`, 409, "Ask the user, then retry with replace_cart = true to start a new cart.");
        }
        this.db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(user.id);
      }

      if (swapQty !== undefined) {
        this.db.prepare("DELETE FROM cart_items WHERE user_id = ? AND dish_id = ?").run(user.id, a.replace_dish_id!);
      }
      const newQty = swapQty ?? (mode === "add" ? (existing?.quantity ?? 0) + qty : qty);
      if (newQty > MAX_LINE_QTY) throw new TwiggyError("BAD_QUANTITY", `At most ${MAX_LINE_QTY} of one dish per order.`);
      this.db.prepare("INSERT INTO carts (user_id, restaurant_id, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET restaurant_id = excluded.restaurant_id, updated_at = excluded.updated_at")
        .run(user.id, dish.restaurant_id, now());
      this.db.prepare("INSERT INTO cart_items VALUES (?,?,?) ON CONFLICT(user_id, dish_id) DO UPDATE SET quantity = excluded.quantity")
        .run(user.id, dish.id, newQty);
      return { action: existing ? "updated" : "added", dish_id: dish.id, quantity: newQty, cart: this.viewCart(user) };
    });
  }

  private afterCartEdit(userId: string) {
    if (!this.cartRows(userId).length) this.db.prepare("DELETE FROM carts WHERE user_id = ?").run(userId);
  }

  clearCart(user: User) {
    this.db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(user.id);
    this.db.prepare("DELETE FROM carts WHERE user_id = ?").run(user.id);
    return this.viewCart(user);
  }

  /* ───────────────────── preview → place ───────────────────── */

  canResumePreview(user: User, id: string) {
    const row = this.db.prepare("SELECT cart_hash FROM confirmations WHERE id=? AND user_id=? AND used_at IS NULL AND expires_at>?")
      .get(id, user.id, now()) as { cart_hash: string } | undefined;
    return !!row && row.cart_hash === this.cartHash(user.id);
  }

  /** Re-validates everything against the CURRENT profile, then mints a single-use, expiring, cart-bound confirmation id. */
  previewOrder(user: User, opts: { budget?: number } = {}) {
    const cart = this.viewCart(user);
    if (!cart.items.length || !cart.restaurant) throw new TwiggyError("EMPTY_CART", "Your cart is empty.", 409, "Use add_to_cart first.");
    if (!cart.restaurant.accepting_orders) throw new TwiggyError("RESTAURANT_CLOSED", `${cart.restaurant.name} is closed.`, 409);

    for (const row of this.cartRows(user.id)) {
      const reasons = safetyReasons(user, rowToDish(row));
      if (reasons.length) throw new TwiggyError("UNSAFE_CART", `${row.name} in your cart is no longer safe for your profile: ${reasons.join("; ")}.`, 422, "Remove it with add_to_cart mode=set quantity=0.");
    }

    const budget = opts.budget ?? user.budget;
    const warnings: { code: string; message: string }[] = [];
    if (cart.total > HIGH_VALUE_THRESHOLD) warnings.push({ code: "HIGH_VALUE", message: `Order total ₹${cart.total} is above ₹${HIGH_VALUE_THRESHOLD}. Ask the user to confirm again explicitly.` });
    if (cart.total > budget) warnings.push({ code: "OVER_BUDGET", message: `Order total ₹${cart.total} is above the budget of ₹${budget}.` });
    const r = this.restaurant(cart.restaurant.id);
    if (r.city.toLowerCase() !== user.city.toLowerCase()) warnings.push({ code: "OUT_OF_CITY", message: `${r.name} is in ${r.city} but the delivery address is in ${user.city}; ETA is a rough estimate.` });

    const requiresAck = warnings.some((w) => w.code === "HIGH_VALUE" || w.code === "OVER_BUDGET");
    const id = newId("cnf", 12);
    const expires = now() + CONFIRMATION_TTL_MS;
    tx(this.db, () => {
      // A new preview supersedes older unused ones: only the latest cart state can be confirmed.
      this.db.prepare("UPDATE confirmations SET used_at = ? WHERE user_id = ? AND used_at IS NULL").run(now(), user.id);
      this.db.prepare("INSERT INTO confirmations (id,user_id,cart_hash,total,requires_ack,expires_at,created_at) VALUES (?,?,?,?,?,?,?)")
        .run(id, user.id, this.cartHash(user.id), cart.total, requiresAck ? 1 : 0, expires, now());
    });
    return {
      confirmation_id: id,
      expires_at: new Date(expires).toISOString(),
      expires_in_seconds: Math.round(CONFIRMATION_TTL_MS / 1000),
      restaurant: cart.restaurant,
      items: cart.items.map((i) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity, unit_price: i.unit_price, line_total: i.line_total })),
      subtotal: cart.subtotal, delivery_fee: cart.delivery_fee, total: cart.total, budget,
      eta_minutes: cart.eta_minutes as number,
      deliver_to: user.address,
      warnings, requires_acknowledgement: requiresAck,
      next_step: "Show this preview to the user and wait for an explicit yes. Only then call place_order with confirmation_id.",
    };
  }

  placeOrder(user: User, a: { confirmation_id: string; acknowledge_warnings?: boolean }) {
    if (!a.confirmation_id) throw new TwiggyError("CONFIRMATION_REQUIRED", "place_order needs the confirmation_id returned by preview_order.", 428);
    const out = tx(this.db, () => {
      // Looked up by (id AND user): another user's id is indistinguishable from a made-up one.
      const c = this.db.prepare("SELECT * FROM confirmations WHERE id = ? AND user_id = ?").get(a.confirmation_id, user.id) as any;
      if (!c) throw new TwiggyError("CONFIRMATION_INVALID", "Unknown confirmation_id. Call preview_order first.", 428);
      if (c.used_at) throw new TwiggyError("CONFIRMATION_USED", "This confirmation was already used or superseded by a newer preview. Call preview_order again.", 409);
      if (c.expires_at <= now()) throw new TwiggyError("CONFIRMATION_EXPIRED", "The confirmation expired. Call preview_order again and re-confirm with the user.", 410);
      if (c.cart_hash !== this.cartHash(user.id)) throw new TwiggyError("CONFIRMATION_STALE", "The cart changed after the preview. Call preview_order again.", 409);
      if (c.requires_ack && a.acknowledge_warnings !== true) {
        throw new TwiggyError("ACK_REQUIRED", "This order has warnings (high value or over budget). Ask the user to explicitly accept them, then retry with acknowledge_warnings = true.", 428);
      }
      const cart = this.viewCart(user);
      if (!cart.restaurant?.accepting_orders) throw new TwiggyError("RESTAURANT_CLOSED", `${cart.restaurant?.name} closed before the order was placed.`, 409);
      for (const row of this.cartRows(user.id)) {
        const reasons = safetyReasons(user, rowToDish(row));
        if (reasons.length) throw new TwiggyError("UNSAFE_CART", `${row.name}: ${reasons.join("; ")}`, 422);
      }
      const orderId = newId("ord", 8);
      const ts = now();
      this.db.prepare("INSERT INTO orders (id,user_id,restaurant_id,status,subtotal,delivery_fee,total,eta_minutes,prep_minutes,address,placed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
        .run(orderId, user.id, cart.restaurant.id, "PLACED", cart.subtotal, cart.delivery_fee, cart.total, cart.eta_minutes!, Math.max(...cart.items.map((i) => i.prep_minutes)), user.address, ts);
      for (const i of cart.items) {
        this.db.prepare("INSERT INTO order_items VALUES (?,?,?,?,?,?,?)").run(orderId, i.dish_id, i.name, i.quantity, i.unit_price, i.veg_type, JSON.stringify(i.allergens));
      }
      this.db.prepare("INSERT INTO order_events (order_id,status,at) VALUES (?,?,?)").run(orderId, "PLACED", ts);
      this.db.prepare("UPDATE confirmations SET used_at = ? WHERE id = ?").run(ts, c.id);
      this.db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(user.id);
      this.db.prepare("DELETE FROM carts WHERE user_id = ?").run(user.id);
      return orderId;
    });
    const order = this.orderView(user.id, out);
    bus.emit(user.id, { type: "order_update", order });
    return order;
  }

  /* ───────────────────── orders + simulator ───────────────────── */

  private simScale() {
    const s = Number(process.env.SIM_SCALE ?? "0.05"); // 0.05 → a 40-min ETA plays out in 2 real minutes
    return Number.isFinite(s) && s > 0 ? s : 0.05;
  }

  /** Stage offsets (ms after placed_at). Driven by wall clock so it survives restarts. */
  private schedule(o: { eta_minutes: number; prep_minutes: number }) {
    const total = o.eta_minutes * 60_000 * this.simScale();
    const prepFrac = Math.min(0.8, Math.max(0.25, o.prep_minutes / o.eta_minutes));
    return [0, 0.04 * total, 0.1 * total, prepFrac * total, total];
  }

  private syncOrder(o: any): boolean {
    if (o.status === "CANCELLED" || o.status === "DELIVERED") return false;
    const sched = this.schedule(o);
    const elapsed = now() - o.placed_at;
    let target = 0;
    sched.forEach((t, i) => { if (elapsed >= t) target = i; });
    const cur = ORDER_STAGES.indexOf(o.status);
    if (target <= cur) return false;
    tx(this.db, () => {
      const fresh = this.db.prepare("SELECT status FROM orders WHERE id = ?").get(o.id) as any;
      if (fresh.status === "CANCELLED") return;
      for (let i = ORDER_STAGES.indexOf(fresh.status) + 1; i <= target; i++) {
        this.db.prepare("INSERT INTO order_events (order_id,status,at) VALUES (?,?,?)").run(o.id, ORDER_STAGES[i], o.placed_at + sched[i]);
      }
      this.db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(ORDER_STAGES[target], o.id);
    });
    return true;
  }

  /** Called every second by the ticker; pushes live updates to listeners. */
  tick() {
    const active = this.db.prepare("SELECT * FROM orders WHERE status NOT IN ('DELIVERED','CANCELLED')").all() as any[];
    for (const o of active) {
      if (this.syncOrder(o)) bus.emit(o.user_id, { type: "order_update", order: this.orderView(o.user_id, o.id) });
    }
  }

  private orderView(userId: string, orderId: string) {
    const o = this.db.prepare("SELECT o.*, r.name AS restaurant_name FROM orders o JOIN restaurants r ON r.id = o.restaurant_id WHERE o.id = ? AND o.user_id = ?").get(orderId, userId) as any;
    if (!o) throw new TwiggyError("NOT_FOUND", `Order ${orderId} not found`, 404);
    this.syncOrder(o);
    const cur = this.db.prepare("SELECT status FROM orders WHERE id = ?").get(orderId) as any;
    const items = (this.db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(orderId) as any[]).map((i) => ({
      dish_id: i.dish_id, name: i.name, quantity: i.quantity, unit_price: i.unit_price, line_total: i.unit_price * i.quantity,
    }));
    const history = (this.db.prepare("SELECT status, at FROM order_events WHERE order_id = ? ORDER BY id").all(orderId) as any[])
      .map((e) => ({ status: e.status as OrderStatus, at: new Date(e.at).toISOString() }));
    const status = cur.status as OrderStatus;
    const done = status === "DELIVERED" || status === "CANCELLED";
    const simTotal = o.eta_minutes * 60_000 * this.simScale();
    const remainingMin = done ? 0 : Math.max(0, Math.ceil((o.placed_at + simTotal - now()) / 60_000 / this.simScale()));
    return {
      order_id: o.id, status, restaurant: { id: o.restaurant_id, name: o.restaurant_name }, items,
      subtotal: o.subtotal, delivery_fee: o.delivery_fee, total: o.total, eta_minutes: o.eta_minutes,
      eta_remaining_minutes: remainingMin, deliver_to: o.address, placed_at: new Date(o.placed_at).toISOString(),
      history, cancellable: status === "PLACED" || status === "ACCEPTED", cancelled_reason: o.cancelled_reason ?? undefined,
    };
  }

  trackOrder(user: User, orderId?: string) {
    let id = orderId;
    if (!id) {
      const last = this.db.prepare("SELECT id FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 1").get(user.id) as any;
      if (!last) throw new TwiggyError("NOT_FOUND", "You have no orders yet.", 404);
      id = last.id as string;
    }
    return this.orderView(user.id, id);
  }

  listOrders(user: User, limit = 20) {
    const ids = this.db.prepare("SELECT id FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT ?").all(user.id, limit) as any[];
    return ids.map((r) => this.orderView(user.id, r.id));
  }

  cancelOrder(user: User, orderId: string, reason?: string) {
    const before = this.orderView(user.id, orderId); // also syncs the simulator
    if (!before.cancellable) {
      throw new TwiggyError("ORDER_NOT_CANCELLABLE", `Order ${orderId} is ${before.status} and can no longer be cancelled.`, 409,
        "Cancellation is only possible while PLACED or ACCEPTED.");
    }
    tx(this.db, () => {
      const cur = this.db.prepare("SELECT status FROM orders WHERE id = ? AND user_id = ?").get(orderId, user.id) as any;
      if (cur.status !== "PLACED" && cur.status !== "ACCEPTED") throw new TwiggyError("ORDER_NOT_CANCELLABLE", `Order is now ${cur.status}.`, 409);
      this.db.prepare("UPDATE orders SET status = 'CANCELLED', cancelled_reason = ? WHERE id = ?").run((reason ?? "Cancelled by user").slice(0, 200), orderId);
      this.db.prepare("INSERT INTO order_events (order_id,status,at) VALUES (?,?,?)").run(orderId, "CANCELLED", now());
    });
    const order = this.orderView(user.id, orderId);
    bus.emit(user.id, { type: "order_update", order });
    return order;
  }

  /** For G2: what this user usually orders. */
  usuals(user: User) {
    return this.db.prepare(
      `SELECT r.id AS restaurant_id, r.name AS restaurant, COUNT(DISTINCT o.id) AS orders
         FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
        WHERE o.user_id = ? AND o.status != 'CANCELLED' GROUP BY r.id ORDER BY orders DESC, MAX(o.placed_at) DESC LIMIT 3`,
    ).all(user.id) as { restaurant_id: string; restaurant: string; orders: number }[];
  }
}
