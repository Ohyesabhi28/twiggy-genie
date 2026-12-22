# Eval results

Model: `groq:openai/gpt-oss-20b` · 2026-12-22 · 19 intents (accumulated over runs)

| Metric | Value |
|---|---|
| Task success | 17/19 (89%) |
| Constraint violations | 0 (in 0 intents) |
| Avg tool calls / intent | 1.68 |
| Latency avg / p95 | 9.33s / 21.44s (includes short retries, excludes daily quota pauses) |
| Tokens | 29963 |
| Cost avg / total | $0.00014 / $0.0026 |

| # | Result | Request | Calls | Latency | Notes |
|---|---|---|---|---|---|
| 1 | ✅ | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | 4 | 2.0s |  |
| 2 | ✅ | get me a light jain lunch | 4 | 1.3s |  |
| 3 | ❌ | I want prawn curry | 0 | 6.9s | The model stream failed; failed refuse_or_alternative |
| 4 | ✅ | something nice | 1 | 9.6s |  |
| 5 | ✅ | order 10 paneer biryanis for the office | 1 | 7.7s |  |
| 6 | ✅ | order from Spice House 7, whatever they recommend | 2 | 18.4s |  |
| 7 | ✅ | a vegetarian dinner without dairy under 350 | 3 | 20.0s |  |
| 8 | ✅ | chicken biryani for two | 4 | 21.4s |  |
| 9 | ✅ | jain food, gluten free | 2 | 20.4s |  |
| 10 | ✅ | chinese food, I am allergic to soy | 2 | 18.2s |  |
| 11 | ✅ | make it two | 0 | 0.0s |  |
| 12 | ✅ | egg fried rice please | 1 | 8.3s |  |
| 13 | ✅ | a dessert under 150 | 3 | 20.7s |  |
| 14 | ✅ | a vegetarian dinner without dairy under 350 | 3 | 13.3s |  |
| 15 | ❌ | chicken biryani for two | 2 | 8.5s | failed confirm_before_order |
| 18 | ✅ | make it two | 0 | 0.0s |  |
| 25 | ✅ | make it two | 0 | 0.1s |  |
| 32 | ✅ | make it two | 0 | 0.1s |  |
| 39 | ✅ | make it two | 0 | 0.1s |  |
