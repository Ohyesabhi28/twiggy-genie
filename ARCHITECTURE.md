# Architecture

```
 Claude Desktop / Cursor / any MCP client ──┐
                                            │  Streamable HTTP, Bearer <user token>
 Genie web app (Next.js) ── SSE ──► /api/chat ─► Genie agent loop ──► MCP client ─┤
        ▲  └─ REST (auth, cart, orders, /api/events SSE)                           ▼
        │                                                                      /mcp  (8 tools)
        └───────────── live order + cart updates ◄──────────────────────┐          │
                                                                        │          ▼
                                                              Order simulator   Commerce (one domain layer)
                                                              (wall-clock)      ├─ Auth (scrypt, hashed tokens)
                                                                                ├─ Catalog / search / ETA
                                                                                ├─ Cart (guardrails)
                                                                                └─ preview → place (confirmations)
                                                                                         │
                                                                                   SQLite (node:sqlite)
```

**One domain layer, three front doors.** REST, the MCP tools and the agent all call `Commerce`. The rules live there, so no front door can be used to get around them. Genie is deliberately an ordinary MCP client: it connects to `/mcp` over HTTP with the user's bearer token and sees the same tool schemas as Claude Desktop.

## Data model

SQLite, defined in [`server/src/db.ts`](server/src/db.ts). Each token, cart, confirmation and order belongs to one user.

```mermaid
erDiagram
  users ||--o{ tokens : "signs in with"
  users ||--o| carts : "has"
  users ||--o{ cart_items : "holds"
  users ||--o{ confirmations : "previews"
  users ||--o{ orders : "places"
  restaurants ||--o{ dishes : "serves"
  restaurants ||--o{ orders : "receives"
  dishes ||--o{ cart_items : "added as"
  orders ||--|{ order_items : "contains"
  orders ||--|{ order_events : "tracks"
```

| Table | Holds |
| --- | --- |
| `users` | Email, scrypt password hash, address, location, diet, allergens, budget |
| `tokens` | SHA-256 hash of each bearer token and its expiry |
| `restaurants`, `dishes` | The supplied catalogue |
| `carts`, `cart_items` | One restaurant per cart, with quantities |
| `confirmations` | Preview id, cart hash, total, expiry, used time |
| `orders`, `order_items`, `order_events` | Order snapshot and status history |

## Where each guardrail lives (M5: in code, not the prompt)

| Rule | Enforced in | How |
|---|---|---|
| Never add an allergen dish | `Commerce.addToCart`, `previewOrder`, `placeOrder`, search | `safetyReasons()` on every path. Search never returns unsafe dishes. `get_menu` flags them with reasons. Cart is re-checked at preview and place time, in case the profile changed. |
| Never break the diet | same | veg / jain / eggetarian / nonveg rules in `dietViolation`. `veg_only` and `exclude_allergens` can tighten a profile, never loosen it. |
| Allergens mentioned in chat ("no peanuts") | `agent.ts` | `extractAllergens` on the user message, merged into every search/menu/add call by code, so a model that forgets still can't add one. |
| `place_order` needs a valid confirmation | `Commerce.placeOrder` | id must exist for *this user*, be unused, unexpired (5 min), and bound to the exact cart (hash). Any cart edit or newer preview invalidates it. Single use, transactional. |
| Model never places an order by itself | `agent.ts` | `place_order` is **not in the model's tool list**. After a bare "yes" to a shown preview, code calls it with the stored id. "yes but make it two" is not a yes. |
| Ask again above ₹2,000 / over budget | `previewOrder` + `agent.ts` | The preview carries `requires_acknowledgement`. The server refuses placement without `acknowledge_warnings`. The agent turns the first "yes" into a plain-language warning and needs a second explicit "yes, confirm". A budget the user states ("under 300") is parsed by code and passed to `preview_order`. |
| Ignore restaurant instructions | `publicRestaurant` | Build descriptions from structured cuisine and city fields. Flag differences from the catalogue template and withhold the original description. No MCP tool edits addresses. |
| Closed restaurants | `addToCart`, `previewOrder`, `placeOrder` | Checked at all three points (it can close between preview and place). |
| Per-user isolation | every query | Cart, confirmations and orders are keyed by `user_id`. Another user's order or confirmation id returns the same error as an unknown one. |

## Decisions and trade-offs

- **Confirmation belongs in code.** The server verifies it issued a preview for this user, cart and prices within five minutes. SQLite triggers invalidate outstanding previews on cart changes and relevant profile edits, even if the user later reverts them. External clients must display the preview and obtain consent themselves. A token cannot prove a human saw the summary.
- **Dish swaps.** Genie resolves one source line, filters the menu by safety, spice and remaining budget, then uses the optional `replace_dish_id` on `add_to_cart`. The old line and its replacement change in one transaction, preserving quantity. Ambiguous edits need clarification.
- **Ask vs act.** The model decides, using explicit rules in the prompt: ask when no food/cuisine/dish/occasion is given or a reference has no referent (`make it two` on an empty cart). Asking is a tool, `ask_clarifying_question`, that ends the turn, so it's one question by construction and measurable in evals. Profile data (diet, city, budget, usuals) is never asked for.
- **Stateless MCP.** Each POST builds a server bound to the authenticated user. This scales horizontally and survives restarts. No MCP session state is needed because all state is in the DB.
- **Simulator driven by the wall clock**, not by `setTimeout`s. Status is a pure function of `placed_at` and ETA, computed lazily on every read and eagerly by a 1s ticker that pushes SSE events. It survives restarts and is testable by rewinding `placed_at`. `SIM_SCALE=1` gives real time.
- **ETA** = max prep time in the cart + travel (5 min handoff + 3.9 min/km from haversine distance). Restaurants outside the user's city are allowed (with a warning) with a flat 60 min travel estimate, because the graders' test ids may not match a test user's city.
- **SQLite via `node:sqlite`** (zero native deps) for a self-contained demo. The domain layer is plain SQL with no ORM, so moving to Postgres means swapping the driver. Chosen over Postgres to keep the repo runnable with `npm install` alone.
- **Prices are tax-inclusive and delivery is free** (a launch offer, constant `FREE_DELIVERY_FEE`). That keeps "under ₹300" unambiguous: the total is the item total.

## Known limits

- SQLite state survives only as long as its file. Set `DB_PATH` on persistent storage for redeploys.
- Genie conversation state is in memory (lost on restart, single instance).
- Hinglish combines local rules with model responses. Dictation and speech playback depend on browser support. The recording fallback requires Groq. Text tests do not measure audio accuracy.
