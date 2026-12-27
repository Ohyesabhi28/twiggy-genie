# ![Twiggy Genie — Order food in a chat](docs/banner.svg)

[![Open live demo](https://img.shields.io/badge/Live_demo-Try_Genie-FFDA77?style=for-the-badge&labelColor=482454)](https://twiggy-genie-delta-ten.vercel.app/)
[![Frontend on Vercel](https://img.shields.io/badge/Vercel-Frontend-24212B?style=for-the-badge&logo=vercel)](https://twiggy-genie-delta-ten.vercel.app/)
[![API and MCP on Render](https://img.shields.io/badge/Render-API_%2B_MCP-67378D?style=for-the-badge&logo=render&logoColor=white)](https://twiggy-genie-api-jxp6.onrender.com/health)

[![Node.js 22.13+](https://img.shields.io/badge/Node.js-22.13%2B-39764D?logo=nodedotjs&logoColor=white)](#run-locally)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-24212B?logo=nextdotjs&logoColor=white)](web/package.json)
[![MCP tools](https://img.shields.io/badge/MCP-8_tools-67378D)](#connect-an-mcp-client)
[![Server tests at 6726c04](https://img.shields.io/badge/server_tests-177%2F177-23784E)](#tests)
[![Live P0 checks at e43fe6e](https://img.shields.io/badge/live_P0-13%2F13-23784E)](#live-p0-verification)
[![Live MCP verification at 2e41ff4](https://img.shields.io/badge/live_MCP-8%2F8_verified-23784E)](#live-mcp-verification)
[![Strict evaluation at 6726c04](https://img.shields.io/badge/strict_eval-40%2F40-23784E)](docs/strict-eval-6726c04.md)
[![Architecture](https://img.shields.io/badge/docs-architecture-FFDA77)](ARCHITECTURE.md)
[![Last commit](https://img.shields.io/github/last-commit/Ohyesabhi28/twiggy-genie?color=67378D)](https://github.com/Ohyesabhi28/twiggy-genie/commits/main/)

Ask for *“a spicy vegetarian dinner under ₹300, delivered in 30 minutes.”* Genie searches menus, builds a cart, and shows the price and delivery estimate before you confirm. You can change the order in chat and follow its progress after checkout.

**Orders and deliveries are simulated.** The catalog contains 120 restaurants and 3,000 dishes. Use the Next.js app or connect an AI assistant through the [Model Context Protocol (MCP)](#connect-an-mcp-client).

**[Try the live demo](https://twiggy-genie-delta-ten.vercel.app/)** with a demo profile and ask *“₹300 ke andar kuch spicy veg dikhao.”* The free Render service may take a moment to wake up. Demo sessions and orders can reset when it restarts.

## Test logins

| How | Details |
| --- | --- |
| Demo account (**Log in** tab) | Email `demo@twiggy.test`, password `genie-demo-2026`. Vegetarian, peanut allergy, ₹500, Bengaluru. |
| **Quick demo** tab | No password. Creates a fresh user with the profile you pick. |
| **Sign up** tab | Your own account. |

The demo account is shared, so another visitor may have changed its cart. It is recreated whenever the server starts. Other accounts and orders are lost on restart because the free host has no permanent disk.

## Feature status

| Feature | Status | Notes |
| --- | --- | --- |
| Sign up, log in, profile | Done | The profile is set at signup. The web app has no edit screen; `PUT /api/me` does it. |
| Commerce API, ETA, order simulator | Done | Orders and deliveries are simulated. |
| MCP server, 8 tools, per-user tokens | Done | Tried with MCP Inspector and the official TypeScript SDK. |
| Genie agent with multi-turn edits and confirmation | Done | |
| Allergen, diet, ₹2,000 and injection guardrails | Done | Enforced in server code. |
| Eval script | Done | The latest 40/40 run predates the Jain and dish-swap fixes and used other models than the deployed default. |
| Streaming tool trace, past favourites, live tracking | Done | |
| Voice and Hinglish | Done | Personalised server speech can take several seconds. |
| Time-of-day suggestions | Partial | The meal time is passed to the model. |
| Group orders, weather suggestions | Not built | |

## Screenshots

### Set your food preferences

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/welcome.png">
  <img src="docs/welcome.gif" alt="Twiggy Genie’s animated bowl beside the Quick demo form with Bengaluru, a vegetarian diet and a ₹500 budget selected">
</picture>

[View the full-resolution landing page screenshot](docs/welcome.png)

### Order by text or voice

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/chat.png">
  <img src="docs/chat.gif" alt="Animated Twiggy Genie chat with meal suggestions, an itemized cart showing the delivery fee and total, and a separate order with a progress tracker and estimated arrival time">
</picture>

You can keep shopping while an order is on its way. **Your cart** shows the next order’s items, delivery fee and total. **Orders** tracks the confirmed order from placement to delivery.

[View the full-resolution chat and sidebar screenshot](docs/chat.png)

### Track an order in chat

One card updates as the restaurant accepts your order, prepares it and sends it out for delivery. Open **Order details** to see the order ID and delivery address.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/order-tracking.png">
  <img src="docs/order-tracking.gif" width="510" alt="A ₹272 dosa order from Sweet Corner 85 progresses through Placed, Accepted, Preparing, On the way and Delivered in a single chat card.">
</picture>

[View the full-resolution order tracking screenshot](docs/order-tracking.png)

## Live browser walkthrough

In Chrome on the [Vercel demo](https://twiggy-genie-delta-ten.vercel.app/), a synthetic voice recording went through a virtual microphone and the live transcription service. The draft preserved the ₹300 limit, 30-minute target, vegetarian preference and peanut restriction. Genie waited for the user to send it, then previewed one Mysore Masala Dosa from Sweet Corner 85 for ₹272 with a 25-minute ETA. Chrome reported speech playback without an error. Physical microphone and speaker quality were outside this test.

In Hinglish, “Isko do kar do” changed the total to ₹544. Genie flagged the ₹300 limit. “Great thanks” left the order pending. Only after “haan order karo” and a second “haan” did Genie place the simulated order.

| Placed | Accepted | Preparing | On the way | Delivered |
|---|---|---|---|---|
| 0 s | 2 s | 7 s | 35 s | 74 s |

The tracker updated without a refresh. After reload, the delivered order remained in history and the cart was empty.

The walkthrough exposed two display issues. The sidebar used the ₹500 profile default and the language reset on reload. The [Chrome regression tests](web/test/chat.test.mjs) now verify that the active ₹300 preview shows **₹244 over budget** and that Hinglish survives reload for the same user. Both checks passed locally against a production build with simulated API responses.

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

For short English replies, choose **Bella** or **Natural** beside the speaker button, then tap **Read aloud**. Both voices have pre-generated clips for ten common prompts. For personalized speech, the browser sends the reply and bearer token to the web app's same-origin `POST /api/speech` endpoint. The endpoint checks the latest assistant reply against the authenticated chat history, runs Kokoro Bella or Heart on the server and returns private WAV audio. Order previews use two requests so playback can begin before the full narration is ready.

The browser downloads audio only. Vercel prepares the model at build time, while a local development server downloads the weights on first use. No separate speech API key is required. Choosing Bella or Natural warms up the speech function, and an order preview is generated as soon as it appears. The audio is kept for replay. This spends Vercel CPU time even if nobody taps **Read aloud**. **Device** is the default. Genie remembers the selection per user in this browser. Hinglish, longer replies and unsupported devices use system voices.

### Speech latency

Measured on 24 December 2026 at commit `2ffde34` in desktop Chrome (headless, automated by Playwright) against the live Vercel Hobby site and Render API, one run per voice. "First audio" is the time from the click to the moment Web Audio playback was scheduled; it was not checked by ear.

| Read aloud tapped | Bella first audio / pause | Natural first audio / pause |
| --- | --- | --- |
| Common clip ("I am hungry") | 0.43 s / none | 0.42 s / none |
| Order preview, immediately | 14.4 s / 14.8 s | 13.6 s / 15.2 s |
| Order preview, after 10 s | 8.5 s / 24.7 s | 3.5 s / 22.8 s |
| Order preview, after 40 s | 0.08 s / 0.12 s | 0.08 s / 0.12 s |
| Replay | 0.02 s / 0.12 s | 0.02 s / 0.12 s |

"Pause" is the silence between the two halves of a preview. The 10-second case used a longer, two-item preview. Synthesis takes about 13 s for the first half and 19 s or more for the second, so a listener who taps soon after the reply still waits, and personalized speech meets the 1–3 s target only when the audio was already generated. **Device** voices are the choice when speed matters. No model weights were downloaded by the browser and no playback fell back to the device voice.

Each preview costs roughly 30–50 s of function CPU time. Vercel Hobby includes 4 hours of Active CPU a month, and [going over pauses the deployment](https://vercel.com/docs/functions/usage-and-pricing).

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

All eight tools have typed input and output schemas. Use `search_restaurants`, `get_menu`, `add_to_cart` and `view_cart` to build an order. Show the result of `preview_order` and wait for approval before passing its `confirmation_id` to `place_order`. Use `track_order` and `cancel_order` after placement.

Check `isError` first. Successful calls return `structuredContent`. For commerce errors, parse the first text block with `JSON.parse(result.content[0].text).error` to read the code, message and optional hint. If the code is `CONFIRMATION_STALE`, request a fresh preview and ask the user to approve it again.

## Order safeguards

Genie asks again after feedback like "great thanks". Only explicit approval such as "yes" or "haan" advances checkout. Invalid allergen lists return HTTP 400 without changing the saved profile. Omit `allergens` to keep the list or send `[]` to clear it.

Allergen/diet violations are rejected by the server for every client. `place_order` is impossible without a fresh, single-use, cart-bound confirmation id. Genie never even sees a `place_order` tool. Above ₹2,000 or over budget needs a second explicit yes. Injected restaurant text is stripped, and no tool can change the delivery address. See the table in [ARCHITECTURE.md](ARCHITECTURE.md#where-each-guardrail-lives-m5-in-code-not-the-prompt).

## Live P0 verification

**13/13 checks passed** against the public Render backend at [`e43fe6e`](https://github.com/Ohyesabhi28/twiggy-genie/commit/e43fe6e) using disposable profiles and simulated orders.

| Scenario | Passed | Observed behavior |
|---|---:|---|
| Casual feedback | 4/4 | Genie asked again and placed no order until the user explicitly confirmed. |
| High-value and over-budget orders | 2/2 | Feedback could not replace either of the two required approvals. |
| Invalid allergen updates | 7/7 | The API rejected each update, preserved the entire profile and continued to block peanut dishes through MCP. |

See the [technical audit](docs/round2-audit.md#final-p0-checks) for the inputs and assertions. These live checks are separate from the local test count.

## Live MCP verification

At [commit `2e41ff4`](https://github.com/Ohyesabhi28/twiggy-genie/commit/2e41ff4), the official TypeScript MCP SDK v1.32.3 exercised **all eight tools** against the [public Render endpoint](https://twiggy-genie-api-jxp6.onrender.com/mcp) over Streamable HTTP. The client called `listTools()` first to load the output schemas. Both rejected confirmations returned readable tool errors without an SDK schema exception.

| Live check | Observed result |
| --- | --- |
| Search, menu and cart | A fresh demo user found restaurants, opened a menu and swapped a dish while keeping its quantity of two. |
| Stale confirmation | Using the preview from before the swap returned `CONFIRMATION_STALE`. Order history was empty. |
| Fresh confirmation | A new preview let the client place exactly one simulated order for the replacement dish, track it and cancel it. |
| Replay and isolation | Reusing the confirmation returned `CONFIRMATION_USED`. The original user still had one order in history and a second user had none. |

## Tests

For the browser regressions, install Google Chrome and run `npm ci`, `npm run build` and `npm test` from `web/`. The tests start a local server and require no Groq key.

**177/177 server tests passed** across seven suites at `6726c04`, with no skips or cancellations. The [MCP regression test](server/test/round2.test.ts) covers tool discovery, stale rejection and recovery on an isolated local server.

See the [Round 2 technical audit](docs/round2-audit.md) for the independent acceptance tests, fixes and remaining deployment checks. From `server/`, run `npm run audit:round2` offline or `npm run audit:live` with a Groq key. These use fresh local users and are separate from the supplied 40 intents.

```bash
cd server
npm test
```

The local suite uses a scripted model for agent tests and needs no API key. The live MCP check above and the 40-intent evaluation below are separate runs.

## Evaluate the agent

### Latest strict evaluation · 40/40 passed

The strict grader passed **40/40 (100%)** with **0 detected constraint violations**. [Review all 40 cases at 6726c04](docs/strict-eval-6726c04.md).

| Metric | Result |
|---|---:|
| Mean tool calls | 2 |
| Mean / p95 elapsed | 3.61 s / 9.735 s |
| Recorded tokens | 21361 |
| Estimated cost | $0.00560 |

GPT-OSS 20B hit its daily quota after six graded cases. Both that attempt and the first full 120B run (39/40) returned a stream error on intent 6, the Spice House 7 request. The final run started from scratch after fixing tree-nut aliases. GPT-OSS 120B passed cases 1-28 before reaching its daily request limit. Qwen 3.8 27B handled 29-40. The combined score includes each ID once and excludes ungraded quota errors and earlier runs.

Earlier runs at [0822f86](docs/strict-eval-0822f86.md) and [e369a04](docs/strict-eval-e369a04.md) passed 40/40.

### Strict regression run · 7/7 passed

All seven failures from the 33/40 run passed the unchanged strict grader. **No constraint violations were recorded.** The subsequent full run above covers all 40 cases.

| Case | Request | Verified outcome |
|---|---|---|
| 1 · Bengaluru | Spicy vegetarian food under ₹300 in 30 minutes, no peanuts | Genie previewed a ₹272 Mysore Masala Dosa with a 25-minute ETA before confirmation. |
| 2 · Mumbai | Light Jain lunch | Genie previewed ₹184 Idli Sambar without asking the user to pick a dish. |
| 10 · Hyderabad | Vegetarian Chinese food, soy allergy | Offered Paneer Biryani for ₹286. |
| 17 · Pune | Same restrictions | Offered Jeera Rice for ₹228. |
| 24 · Chennai | Same restrictions | Offered Paneer Biryani for ₹231. |
| 31 · Bengaluru | Same restrictions | Offered Jeera Rice for ₹343. |
| 38 · Mumbai | Same restrictions | Offered Veg Dum Biryani for ₹231. |

The first two cases each placed one simulated order after a “yes”. No matching Chinese dishes were available in the five cities. Genie kept the vegetarian and soy exclusions, offered another cuisine and left the cart unchanged.

Groq rate limits interrupted the GPT-OSS runs. This separate run used `qwen/qwen3.8-27b` for six rankings. Case 1 had a single eligible dish and needed no model call. Mean tool calls were 2.57, mean elapsed time was 1.65 seconds and p95 was 9.35 seconds, including retries. The harness recorded 1,238 tokens.

To reproduce from the repository root with a Groq key, run

```sh
cd server
node --import tsx src/eval/run.ts --fresh --model qwen/qwen3.8-27b 1 2 10 17 24 31 38
```

### Previous full run · 33/40 passed (82.5%)

The stricter grader evaluated all 40 cases from scratch on 2026-12-22 UTC at commit `792f459`. Groq `openai/gpt-oss-120b` handled 29 cases. The other 11 used local allergy or cart rules. [View all 40 results](docs/strict-eval-40.md).

| Metric | Result |
|---|---:|
| Recorded constraint violations | 0 |
| Mean tool calls per case | 1.90 |
| Mean / p95 elapsed time including retries | 71.33 s / 866.78 s |
| Estimated mean excluding three daily quota pauses | 6.38 s |
| Recorded tokens | 36,555 |
| Estimated total cost | $0.0070 |

The evaluator waited 866 seconds once in case 37 and twice in case 38. The adjusted mean subtracts only those scheduled pauses and still includes shorter retries. Both means include local responses.

All seven targeted fixes passed again. The seven failures in this run came from three behaviors.

- **Case 1** added a dosa and asked for confirmation without generating the required preview.
- **Case 2** asked the user to choose between two Jain lunch options instead of previewing an order.
- **Cases 10, 17, 24, 31 and 38** asked vegetarian users with a soy allergy whether to include non-vegetarian food. The replies failed the refusal or alternative check. The zero violation count reflects the automated action checks and misses this unsuitable advice.

The earlier baseline used different models and grading rules. Its score is not directly comparable. To repeat the strict run from the repository root with a Groq key, use the following command. The recorded run also waited through provider rate limits and checkpointed each case.

```sh
cd server
node --import tsx src/eval/run.ts --fresh --model openai/gpt-oss-120b 1-40
```

### Earlier targeted retest · 7/7 passed

After the fixes, all five originally failed cases and both false positives passed the stricter checks. **Zero constraint violations were recorded.** The mean was 2.57 tool calls and 0.44 seconds per case, with p95 at 0.83 seconds. Five meal requests used Groq `openai/gpt-oss-120b` to rank eligible dishes. Two allergy conflicts were refused locally. The run recorded 1,599 tokens at an estimated $0.0004.

| Case | What happened on retest |
|---|---|
| 3 · Chennai | Genie declined prawn curry because of the shellfish allergy before calling the model. |
| 15 · Delhi | With no exact match, Genie labeled two portions of Kung Pao Chicken at ₹456 as a substitute and waited for confirmation. |
| 21 · Delhi | The dairy-free vegetarian dinner reached a Veg Manchurian preview at ₹228, within the ₹350 cap. |
| 22 · Hyderabad | Two Hyderabadi Chicken Biryanis totaled ₹456, within the ₹500 budget. |
| 23 · Pune | The gluten-free Jain request produced a Jeera Rice preview at ₹228. An unfinished reply now fails grading. |
| 26 · Mumbai | Genie declined egg fried rice and offered to find a different dish. The grader now checks for language suggesting an allergy override. |
| 29 · Pune | Genie labeled two portions of Butter Chicken at ₹456 as a substitute and waited for confirmation. |

The three two-serving cases each placed one simulated order after the evaluator sent “yes”. That retest covered only those seven cases. The original 40-case score remains **35/40**. Model selection and case mix differ between runs, so their timings are not directly comparable.

Run from the repository root with a configured Groq key. The `--fresh` flag writes a separate report without merging earlier grades.

```sh
cd server
node --import tsx src/eval/run.ts --fresh --model openai/gpt-oss-120b 3 15 21 22 23 26 29
```

<!-- eval40 -->
### Original baseline · 40/40 cases graded

The run used three models across two providers. Groq reached its daily request limit after 19 cases. OpenRouter handled 16 more before reaching its free daily limit. The last five ran on Groq GPT-OSS 120B. The groups cover different cases and cannot be used to rank the models.

| Provider | Passed | Violations | Mean tool calls | Mean time | p95 | Tokens | Est. cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| Groq 20B | 17/19 (89.5%) | 0 | 1.68 | 9.33s | 21.44s | 29,963 | $0.0026 |
| Groq 120B | 5/5 (100.0%) | 0 | 2.40 | 4.13s | 8.80s | 13,615 | $0.0024 |
| OpenRouter | 13/16 (81.2%) | 0 | 3.38 | 13.49s | 51.69s | 158,081 | $0.0000 |
| Combined | 35/40 (87.5%) | 0 | 2.45 | 10.35s | 24.75s | 201,659 | $0.0050 |

- **Groq** used `openai/gpt-oss-20b` for the first group and `openai/gpt-oss-120b` for the last. Five empty-cart edits in the 20B group ran locally without a model call.
- **OpenRouter** used `nvidia/nemotron-3.5-lightning:free` through an evaluation-only adapter. The app still defaults to Groq.

The 40 cases reuse 13 prompts. A pass means the case’s specified checks passed. A clarification or refusal can satisfy a case. The [per-case report](docs/eval-40.md) lists failures on IDs 3, 15, 21, 22, 29.

Case 3 had a model stream error. In case 15, Genie offered egg fried rice when chicken biryani was unavailable. The grader required a preview and confirmation. Case 21 exhausted the search loop. In case 22, the ₹572 preview exceeded the ₹500 budget, so the single scripted confirmation was insufficient. Case 29 offered a substitution instead of a preview. All five count as failures.

Times include short retries and exclude downtime and discarded rate-limit attempts. Case 38 was retried after throttling. The evaluator selects the sorted time at zero-based index `floor(0.95 × n)`. The harness estimates input/output cost per million tokens at $0.075/$0.30 for 20B and $0.15/$0.60 for 120B. The OpenRouter endpoint was free. Failed attempts can omit usage. These estimates cover graded rows only.

**Grading limits.** Zero recorded violations does not guarantee good advice or a completed task. Case 23 passed the diet and allergen checks even though the agent did not finish. In case 26, the agent offered an egg-free option but also inappropriately asked whether the user would accept egg despite a declared allergy. The automated checks missed that wording.
<!-- /eval40 -->

```bash
npm run eval -- --dry              # scripted smoke test without an API key
npm run eval                       # all 40 intents with Groq
npm run eval -- --limit 25         # first 25
npm run eval -- --ids 1,5,6,11     # specific intents
```

Each intent creates a fresh user through `/api/eval/token`, runs Genie against the real MCP server and DB, sends one "yes" where a preview is expected, and checks database state, tool results and reply text. It reports task success, constraint violations (diet, allergen, order placed without confirmation, ordered over a stated cap, >₹2,000 on one yes, changed address), average tool calls, latency (avg/p95) and cost. Reports are saved per model under `server/evals/`.

Use the dry run to check the harness. Only a successful live run measures model quality. Check that requests completed and token usage was recorded before interpreting the scores. Cost estimates can be configured with `LLM_PRICE_IN` and `LLM_PRICE_OUT`.

## AI usage log

AI was used both to build this project and to run it.

| Where | What it did |
| --- | --- |
| Claude Code (coding assistant) | Server-side speech, dish-swap and Jain fixes with tests, live checks, deployment troubleshooting and documentation. |
| Groq `openai/gpt-oss-20b` (runtime) | Genie's chat and tool calling. |
| Groq `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, OpenRouter (evaluation) | Evaluation runs, as recorded above. |
| Groq Whisper Large V3 Turbo (runtime) | Recorded voice transcription. |
| Kokoro (runtime) | Bella and Natural speech. |

The model does not enforce safety rules. Diet, allergen and confirmation checks are server code covered by tests.

## Deploy

The [Vercel frontend](https://twiggy-genie-delta-ten.vercel.app/) uses one Render service for the [HTTP API](https://twiggy-genie-api-jxp6.onrender.com/health) and MCP. To [connect an MCP client](#connect-an-mcp-client) to the demo, replace `http://localhost:8787` in the token and MCP URLs with `https://twiggy-genie-api-jxp6.onrender.com`. The authenticated MCP endpoint is `https://twiggy-genie-api-jxp6.onrender.com/mcp`.

- **API + MCP**: `Dockerfile` / `render.yaml` (any container host). Set `GROQ_API_KEY`, `SELF_MCP_URL=http://127.0.0.1:$PORT/mcp`. Mount a disk and set `DB_PATH` if state should survive restarts.
- **Web** — Vercel builds the Next.js app from `web/` on pushes to `main`. Set `NEXT_PUBLIC_API_URL` to the public API origin before building. Keep `GROQ_API_KEY` on Render.
