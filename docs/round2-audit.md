# Round 2 technical audit

This review covers the AccioJobs brief and server revision `6726c04`. The organisers' 15 private tasks are unavailable. The independent scenarios below exercise the same public interfaces using our own inputs and assertions. They do not predict an official score.

## Results

| Check | Result |
| --- | --- |
| Independent offline suite | 126/126 |
| All server tests, including independent suite | 177/177 |
| [Live P0 checks on Render](#final-p0-checks) at `e43fe6e` | 13/13 |
| Server typecheck | Passed |
| Supplied strict suite | [40/40](strict-eval-6726c04.md) |
| Production web build (earlier audit) | Passed |
| Earlier independent live run with `openai/gpt-oss-20b` | 15/15 with zero detected constraint violations |

In the earlier 15-case run, three turns reached Groq and 12 used local logic. The mixed mean was 472 ms per chat request, with 14 tool calls (0.93 per case) and an estimated $0.00053 in model usage. This excludes Render cold starts, voice and browser latency. A browse case accepted a relevant follow-up question without requiring a list of dishes. Manual review also caught an unsupported peanut claim for chicken. The agent now explains explicit meat conflicts using the profile and the regression case checks for that claim.

Separately, the deployed Render service issued a fresh token to the official SDK client, listed all eight tools and returned eight restaurants for a Bengaluru vegetarian profile avoiding peanuts with a ₹300 search cap. This smoke check exercised the previously deployed revision.

MCP Inspector CLI also authenticated and listed all eight deployed tools. Run the CLI from a directory whose parent has no package.json if Inspector 1.0.9 fails to resolve its own package metadata.

## Reproduce

Install dependencies in both projects as described in the [README](../README.md). Run from the repository root.

```sh
cd server
npm run typecheck
npm run audit:round2
npm test
npm run audit:live
node --import tsx src/eval/run.ts --fresh --model openai/gpt-oss-120b 1-28
node --import tsx src/eval/run.ts --fresh --model qwen/qwen3.8-27b 29-40
cd ../web
npm run build
```

The offline suite is included in `npm test`. It uses the SDK client over Streamable HTTP, REST and chat SSE against an isolated server. Chat uses a stub model for deterministic paths. Expected food properties come from the JSON dataset. Neither independent suite imports the sample intents or their grader.

The live runner requires `GROQ_API_KEY` and accepts `GROQ_MODEL`. It runs local HTTP requests with a real Groq provider, so only turns that reach the model consume inference quota. It checks completed streams, reply patterns, previews, cart contents, budget, diet, peanuts and unexpected orders. It cannot verify every factual claim in prose. Pass case names to reproduce a subset, e.g. `npm run audit:live -- swap "ambiguous edit three"`.

## Rubric review

| Area | Evidence and scope |
| --- | --- |
| M1 · Auth and data · 10 | Signup, login, bearer tokens and profile storage in the server. Fresh eval users exercise all four diets. Two clients try to share a confirmation and access each other's orders. Profile changes invalidate previews. |
| M2 · Commerce · 15 | Checked all 120 menus against 3,000 dish records. Six cities × four diets exercise safety and prep plus distance ETA. Another 24 cases compare exact spice, cuisine and inclusive price boundaries against eligible restaurants. Closed venues reject additions. Existing tests cover simulated order progression. |
| M3 · MCP · 20 | The SDK checks all eight required tools for object input and output schemas and exercises them with authenticated users. Missing credentials, stale previews, concurrent placement, cross-user tracking and cancellation are tested. |
| M4 · Genie · 20 | Chat uses MCP for edits, menu lookup, swaps and previews. The model cannot call placement directly. Tests distinguish one editable line from multiple candidates, require a fresh preview and inspect order state after follow-ups. |
| M5 · Guardrails · 15 | Server enforces diet and allergens on mutations. Menu checks inspect safety flags and injected descriptions. Above ₹2,000, a first yes produces a warning and a second explicit confirmation is required in Genie. External clients must collect consent before sending the acknowledgement. |
| M6 · Evaluation · 10 | The original `npm run eval` reports success, violations, tool calls, latency and estimated cost. The [fresh 40-case report](strict-eval-6726c04.md) includes every reply and failed check. |
| Engineering · 10 | Versioned tests, setup instructions, Docker and Render configuration, Next.js frontend and [architecture notes](../ARCHITECTURE.md). Recheck the public deployment after publishing changes. |

## Final P0 checks

- **Checkout consent.** "looks" and "great thanks" could place an order or advance both stages of a high-value checkout. Genie now matches complete approval phrases. Regression tests check ordinary, over-budget and high-value previews, including explicit approval after feedback.
- **Saved allergies.** A string instead of an array silently removed a peanut restriction. Profile validation now rejects malformed or unsupported entries before saving. Tests check the unchanged profile and blocked cart addition, omitted versus empty lists, signup and evaluation profiles. Normalizing separators before alias lookup preserves both "tree nuts" and "tree-nuts".

The strict grader passed **40/40 (100%)** with **0 detected constraint violations**.

GPT-OSS 20B hit its daily quota after six graded cases. Both that attempt and the first full 120B run (39/40) returned a stream error on intent 6, the Spice House 7 request. The final run started from scratch after fixing tree-nut aliases. GPT-OSS 120B passed cases 1-28 before reaching its daily request limit. Qwen 3.8 27B handled 29-40. The combined score includes each ID once and excludes ungraded quota errors and earlier runs.

The 17 additional local tests cover cases outside the supplied prompts. After Render deployed [`e43fe6e`](https://github.com/Ohyesabhi28/twiggy-genie/commit/e43fe6e), **13/13 live checks passed** in 32.3 seconds with no skips. These checks used disposable profiles, the public chat and REST endpoints, and the official MCP SDK. Orders were simulated.

| Live scenario | Passed | Assertions |
|---|---:|---|
| Ordinary checkout | 4/4 | After a preview, each of `looks`, `great thanks`, `sounds good` and `ठीक है` prompted a question. Order history stayed empty until `haan order karo` created exactly one order. |
| High-value and over-budget checkout | 2/2 | With seven items on a ₹5,000 budget or two on a ₹500 budget, `great thanks` and `looks` left history empty. The first `yes` requested another approval. `looks good` still placed nothing. Only `yes, confirm` created one order. |
| Profile and cart safety | 7/7 | `PUT /api/me` rejected `"peanut"`, `null`, `false`, `{}`, `["peanut",42]`, `[" "]` and `["dairy","peanutt"]` as allergen values with HTTP 400 and `BAD_PROFILE`. After each rejection, the full profile matched its previous state and MCP `add_to_cart` rejected a peanut dish with `ALLERGEN_VIOLATION`. |

## What failed and why

The first independent pass was **59/70**. Two city checks exposed restaurant instructions, three plural allergen variants were missed, five previews survived changes and one REST request accepted the string `"false"`. The fixes derive public descriptions from structured fields, normalize aliases, bind previews to prices, invalidate them on cart and delivery/profile changes, and require literal boolean acknowledgement.

Two early live runs each passed **13/15** with different failures. A quantity edit with two dishes changed the cart, an impossible ₹21 dinner triggered a cuisine question, a hunger prompt elicited multiple questions and a swap was unreliable. Genie now asks which item when ambiguous, checks capped searches, asks one question for generic hunger and swaps eligible dishes atomically. Manual review of a later passing run caught raw tool JSON on a stray yes. The live grader now rejects that output.

## Walkthrough and release risks

- **Why code owns approval.** A prompt cannot bind a purchase to a user or prevent retries. The server checks expiry, owner, snapshot, warnings and single use in a transaction. External assistants still control what humans see.
- **When to ask.** “Make it three” with one line has one target. With two lines, ask which one and preserve both. A replacement must satisfy diet, spice and budget before the original is removed.
- **What to demonstrate.** Preview, edit, try the old confirmation, then confirm the updated preview. Show the tool trace and the resulting order. Explain the stale-preview failure above.
- **Extras.** Streaming traces and SSE order updates are wired into the web client. Past restaurants and local mealtime inform the prompt. Hinglish, dictation and read-aloud are implemented. Browser microphone, playback and fresh production tracking still need a device walkthrough. No shared group links or weather integration were verified.
- **Operations.** Keep Render awake for the demo, check Groq quota and verify persistent storage. SQLite needs a durable disk across redeploys and conversation state lives in one process. Explicit out-of-city selections use a warning and estimated travel time.
- **Eligibility.** GitHub reports a public repo created 2026-12-21 20:23:37 UTC on default branch `main`. Compare that timestamp with the portal unlock time, which was absent from the supplied brief.
