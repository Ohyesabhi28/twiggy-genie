# Round 2 technical audit

This review covers the AccioJobs brief and the local changes since `fc3b66a`. The organisers' 15 private tasks are unavailable. The independent scenarios below exercise the same public interfaces using our own inputs and assertions. They do not predict an official score.

## Results

| Check | Local result |
| --- | --- |
| Independent offline suite | 109/109 |
| All server tests, including independent suite | 159/159 |
| TypeScript and production web build | Passed |
| Independent live run with `openai/gpt-oss-20b` | 15/15 with zero detected constraint violations |

Three turns reached Groq and 12 used local logic. The mixed mean was 472 ms per chat request, with 14 tool calls (0.93 per case) and an estimated $0.00053 in model usage. This excludes Render cold starts, voice and browser latency. A browse case accepted a relevant follow-up question without requiring a list of dishes. Manual review also caught an unsupported peanut claim for chicken. The agent now explains explicit meat conflicts using the profile and the regression case checks for that claim.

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
| M6 · Evaluation · 10 | The original `npm run eval` reports success, violations, tool calls, latency and estimated cost. The historical 40-intent result in the README belongs to its documented model and revision. It was not rerun for this audit. |
| Engineering · 10 | Versioned tests, setup instructions, Docker and Render configuration, Next.js frontend and [architecture notes](../ARCHITECTURE.md). Recheck the public deployment after publishing changes. |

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
