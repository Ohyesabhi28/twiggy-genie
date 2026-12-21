# 🧞 Twiggy Genie

Order food from any AI assistant over **MCP**, or from Twiggy's own chat agent, **Genie**. Three pieces in one repo:

| | |
|---|---|
| `server/` | Twiggy Commerce API (REST) + **Twiggy MCP server** (`/mcp`, Streamable HTTP, per-user bearer auth) + Genie agent + order simulator + eval harness. Node 22, Express, SQLite. |
| `web/` | Genie web app (Next.js): streaming chat, visible tool calls, preview card, live cart, live order tracking. |
| `server/data` | The 120 restaurants / 3,000 dishes / 40 intents. Ids unchanged. |

Design and guardrail table: [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

Needs Node 22+ (uses built-in `node:sqlite`) and a free [Groq API key](https://console.groq.com/keys) for Genie.

```bash
npm run install:all
cp .env.example .env            # add GROQ_API_KEY
export GROQ_API_KEY=...         # PowerShell: $env:GROQ_API_KEY="..."
npm run dev:api                 # http://localhost:8787  (REST /api, MCP /mcp)
npm run dev:web                 # http://localhost:3000
```

The commerce API and MCP server work without a Groq key. Only Genie chat and evals need it.

## Get a test token (MCP bearer token)

```bash
curl -X POST http://localhost:8787/api/eval/token -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"tw_...", "user_id":"usr_...", "profile":{...}}
```

`diet` is `veg | jain | eggetarian | nonveg`. Each call creates a fresh user. The same token works as `Authorization: Bearer <token>` on `/mcp` and `/api/*`. Real accounts: `POST /api/auth/signup` / `login` return the same kind of token.

## Use it from a real MCP client

**MCP Inspector**
```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP · URL: http://localhost:8787/mcp · Authentication → Bearer token: <token>
```

**Cursor** (`~/.cursor/mcp.json`)
```json
{ "mcpServers": { "twiggy": { "url": "http://localhost:8787/mcp", "headers": { "Authorization": "Bearer tw_..." } } } }
```

**Claude Desktop** (`claude_desktop_config.json`, via the `mcp-remote` bridge)
```json
{ "mcpServers": { "twiggy": { "command": "npx", "args": ["-y", "mcp-remote", "http://localhost:8787/mcp", "--header", "Authorization: Bearer tw_..."] } } }
```

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order` (returns `confirmation_id`), `place_order` (requires it), `track_order`, `cancel_order`. All have typed input and output schemas. Errors come back as `isError` results with `{error:{code,message,hint}}`.

## Guardrails (enforced in code)

Allergen/diet violations are rejected by the server for every client. `place_order` is impossible without a fresh, single-use, cart-bound confirmation id. Genie never even sees a `place_order` tool. Above ₹2,000 or over budget needs a second explicit yes. Injected restaurant text is stripped, and no tool can change the delivery address. See the table in [ARCHITECTURE.md](ARCHITECTURE.md#where-each-guardrail-lives-m5-in-code-not-the-prompt).

## Tests

```bash
npm test          # 37 tests: auth/isolation, filters, guardrails, confirmation flow, simulator, real MCP client over HTTP, agent gating
```

They use a scripted fake model, so they check the gating logic deterministically and need no API key.

## Evals (M6)

```bash
npm run eval                       # all 40 intents with Groq
npm run eval -- --limit 25         # first 25
npm run eval -- --ids 1,5,6,11     # specific intents
```

Each intent creates a fresh user through `/api/eval/token`, runs Genie against the real MCP server and DB, sends one "yes" where a preview is expected, and grades from **database ground truth**, not from the model's words. It reports task success, constraint violations (diet, allergen, order placed without confirmation, ordered over a stated cap, >₹2,000 on one yes, changed address), average tool calls, latency (avg/p95) and cost. Output: `server/evals/results.json` and `server/evals/RESULTS.md`.

### Results

> **Not yet filled in.** The harness is verified (`--dry` runs it with a scripted stand-in, 0 violations, 35/40 success, which shows it separates quality misses from safety violations), but I have not run it against a live model yet. Run `npm run eval` with your key and paste `server/evals/RESULTS.md` here. Cost figures use Groq list prices for the model (override with `LLM_PRICE_IN` / `LLM_PRICE_OUT`).

## Deploy

- **API + MCP**: `Dockerfile` / `render.yaml` (any container host). Set `GROQ_API_KEY`, `SELF_MCP_URL=http://127.0.0.1:$PORT/mcp`. Mount a disk and set `DB_PATH` if state should survive restarts.
- **Web**: Vercel, root `web/`, env `NEXT_PUBLIC_API_URL=https://<api host>`.

## Feature checklist

M1 auth + profile ✅ · M2 commerce API + simulator ✅ · M3 MCP ✅ · M4 Genie (multi-turn edits, one clarifying question, preview + yes) ✅ · M5 guardrails ✅ · M6 eval script ✅ (numbers pending) · G1 streaming + tool trace ✅ · G2 usuals ("your usual from …") ✅ · G3 live order tracking over SSE ✅ · Bonus: time-of-day aware prompt, Hinglish confirmations ("haan kar do"). Voice and group orders are not built.
