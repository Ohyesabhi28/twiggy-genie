# ![Twiggy Genie — Order food in a chat](docs/banner.svg)

Ask for *“a spicy vegetarian dinner under ₹300, delivered in 30 minutes.”* Genie searches menus, builds a cart, and shows the price and delivery estimate before you confirm. You can change the order in chat and follow its progress after checkout.

**Orders and deliveries are simulated.** The catalog contains 120 restaurants and 3,000 dishes. Use the Next.js app or connect an AI assistant through the [Model Context Protocol (MCP)](#connect-an-mcp-client).

![Twiggy Genie showing the demo profile, city, diet, budget and allergen controls](docs/welcome.png)

## Run locally

Install Node.js 22.13+ and npm. Clone the repository and install both packages.

```sh
git clone https://github.com/Ohyesabhi28/twiggy-genie.git
cd twiggy-genie
npm run install:all
```

### 1. Start the API

For conversational ordering, create a [Groq API key](https://console.groq.com/keys). Set it in the terminal that runs the server. Keep it out of the web app and source control.

**PowerShell**

```powershell
$env:GROQ_API_KEY = "your-key"
npm run dev:api
```

**macOS or Linux**

```sh
GROQ_API_KEY="your-key" npm run dev:api
```

**Without a key**, run `npm run dev:api` for REST and MCP access. To exercise the chat flow with scripted responses, leave `GROQ_API_KEY` unset and set `DRY_LLM=1` in the server environment. The startup warning about a missing key still appears in scripted mode.

### 2. Start the web app

In a second terminal at the repository root, run `npm run dev:web`. Open [localhost:3000](http://localhost:3000), select **Quick demo**, set your preferences, and click **Start ordering**.

### 3. Try a conversation

| Try saying | What to check |
| --- | --- |
| “Find a vegetarian lunch under ₹300.” | Expand the tool calls to see the search and menu results. |
| “Add one more and show me the total.” | Check the updated quantity, price, and ETA in the preview. |
| “Yes, place it.” | Follow the simulated delivery in Orders. An over-budget cart requires a second confirmation. |

## Voice and Hinglish

Select **Hinglish** for Hindi dictation and Roman-script Hinglish replies. **Auto** detects language from typed messages and uses Indian English for the mic. Try “Mujhe ₹300 ke andar kuch teekha chahiye, moongfali mat daalna” and then “Isko do kar do”.

The default chat model is `openai/gpt-oss-20b`. Set `GROQ_MODEL` to override it and restart the API. Long Groq rate limits surface a retry message. A quantity edit on a single cart item and checkout confirmation can run without another model call.

Use the microphone on HTTPS or localhost. If browser dictation fails, **Record with Groq** captures up to 20 seconds. Tap the stop square to finish early. The authenticated server forwards the audio to Groq Whisper Large V3 Turbo for transcription and does not save the recording. This option requires a Groq key even in scripted chat mode. Review the transcript, then press **Send** or **Bhejo**. Dictation never submits a message automatically. Use **Read aloud** or **Jawab suno** to hear the latest reply. Browser speech services may process audio remotely. Availability and pronunciation depend on your browser and installed voices.

A refresh restores a valid pending preview while the server session is alive. An expired preview or a server restart requires a new preview. If a stream breaks, check the cart and orders before resending. The app reconnects to order updates without replaying checkout.

## How it works

The [web app](web/app) streams messages and order status updates from the [Express server](server/src). Genie uses the same MCP tools as external clients. The commerce layer enforces profile and cart rules and stores state in SQLite. See [Architecture and guardrails](ARCHITECTURE.md) for the confirmation flow and data model.

## Connect an MCP client

### Create a demo token

```bash
curl -X POST http://localhost:8787/api/eval/token -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"tw_...", "user_id":"usr_...", "profile":{...}}
```

`diet` is `veg | jain | eggetarian | nonveg`. Each call creates a fresh user. The same token works as `Authorization: Bearer <token>` on `/mcp` and `/api/*`. Real accounts: `POST /api/auth/signup` / `login` return the same kind of token.

### Configure your client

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

## Order safeguards

Allergen/diet violations are rejected by the server for every client. `place_order` is impossible without a fresh, single-use, cart-bound confirmation id. Genie never even sees a `place_order` tool. Above ₹2,000 or over budget needs a second explicit yes. Injected restaurant text is stripped, and no tool can change the delivery address. See the table in [ARCHITECTURE.md](ARCHITECTURE.md#where-each-guardrail-lives-m5-in-code-not-the-prompt).

## Tests

```bash
npm test          #  auth/isolation, filters, guardrails, confirmation flow, simulator, real MCP client over HTTP, agent gating
```

They use a scripted fake model, so they check the gating logic deterministically and need no API key.

## Evaluate the agent

<!-- eval40 -->
### GPT-OSS 20B results (partial)

Groq `openai/gpt-oss-20b` · 2026-12-22 UTC · [Per-intent report](docs/eval-40.md)

| Metric | Result |
|---|---:|
| Cases graded | 19/40 |
| Passed | 17/19 (89.5%) |
| Recorded constraint violations | 0 |
| Mean tool calls per case | 1.68 |
| Mean / p95 latency | 9.33 s / 21.44 s |
| Recorded tokens | 29,963 |
| Estimated cost per case / total | $0.00014 / $0.0026 |

**Incomplete.** Groq reached its daily request limit. The 21 pending cases are excluded from these figures.
The suite reuses 13 prompts across 40 cases. A pass means the specified checks passed, including cases that call for clarification or refusal. Five empty-cart edits ran locally without a model call. Timings include short retries but exclude pauses for daily quota. Cost uses recorded usage at $0.075 input and $0.3 output per million tokens. Failed streams may omit usage.

Case 3 failed when the model stream ended with an error. In case 15, Genie suggested egg fried rice when chicken biryani was unavailable. The grader expected a preview followed by a confirmed order. Both failures remain in the score.
<!-- /eval40 -->

```bash
npm run eval -- --dry              # scripted smoke test without an API key
npm run eval                       # all 40 intents with Groq
npm run eval -- --limit 25         # first 25
npm run eval -- --ids 1,5,6,11     # specific intents
```

Each intent creates a fresh user through `/api/eval/token`, runs Genie against the real MCP server and DB, sends one "yes" where a preview is expected, and grades from **database ground truth**, not from the model's words. It reports task success, constraint violations (diet, allergen, order placed without confirmation, ordered over a stated cap, >₹2,000 on one yes, changed address), average tool calls, latency (avg/p95) and cost. Reports are saved per model under `server/evals/`.

Use the dry run to check the harness. Only a successful live run measures model quality. Check that requests completed and token usage was recorded before interpreting the scores. Cost estimates can be configured with `LLM_PRICE_IN` and `LLM_PRICE_OUT`.

## Deploy

- **API + MCP**: `Dockerfile` / `render.yaml` (any container host). Set `GROQ_API_KEY`, `SELF_MCP_URL=http://127.0.0.1:$PORT/mcp`. Mount a disk and set `DB_PATH` if state should survive restarts.
- **Web**: Vercel, root `web/`, env `NEXT_PUBLIC_API_URL=https://<api host>`.
