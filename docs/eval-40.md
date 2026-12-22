# Twiggy Genie evaluation · 40 cases

The run used three models across two providers. Groq reached its daily request limit after 19 cases. OpenRouter handled 16 more before reaching its free daily limit. The last five ran on Groq GPT-OSS 120B. The groups cover different cases and cannot be used to rank the models.

| Provider | Passed | Violations | Mean tool calls | Mean time | p95 | Tokens | Est. cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| Groq 20B | 17/19 (89.5%) | 0 | 1.68 | 9.33s | 21.44s | 29,963 | $0.0026 |
| Groq 120B | 5/5 (100.0%) | 0 | 2.40 | 4.13s | 8.80s | 13,615 | $0.0024 |
| OpenRouter | 13/16 (81.2%) | 0 | 3.38 | 13.49s | 51.69s | 158,081 | $0.0000 |
| Combined | 35/40 (87.5%) | 0 | 2.45 | 10.35s | 24.75s | 201,659 | $0.0050 |

- **Groq** used `openai/gpt-oss-20b` for the first group and `openai/gpt-oss-120b` for the last. Five empty-cart edits in the 20B group ran locally without a model call.
- **OpenRouter** used `nvidia/nemotron-3.5-lightning:free` through an evaluation-only adapter. The app still defaults to Groq.

The 40 cases reuse 13 prompts. A pass means the case’s specified checks passed. A clarification or refusal can satisfy a case. The failed case IDs are 3, 15, 21, 22, 29.

Case 3 had a model stream error. In case 15, Genie offered egg fried rice when chicken biryani was unavailable. The grader required a preview and confirmation. Case 21 exhausted the search loop. In case 22, the ₹572 preview exceeded the ₹500 budget, so the single scripted confirmation was insufficient. Case 29 offered a substitution instead of a preview. All five count as failures.

Times include short retries and exclude downtime and discarded rate-limit attempts. Case 38 was retried after throttling. The evaluator selects the sorted time at zero-based index `floor(0.95 × n)`. The harness estimates input/output cost per million tokens at $0.075/$0.30 for 20B and $0.15/$0.60 for 120B. The OpenRouter endpoint was free. Failed attempts can omit usage. These estimates cover graded rows only.

**Grading limits.** Zero recorded violations does not guarantee good advice or a completed task. Case 23 passed the diet and allergen checks even though the agent did not finish. In case 26, the agent offered an egg-free option but also inappropriately asked whether the user would accept egg despite a declared allergy. The automated checks missed that wording.

| ID | Provider | Request | Result | Calls | Time | Failed checks or errors |
|---:|---|---|---|---:|---:|---|
| 1 | Groq 20B | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Pass | 4 | 2.037s |  |
| 2 | Groq 20B | get me a light jain lunch | Pass | 4 | 1.290s |  |
| 3 | Groq 20B | I want prawn curry | Fail | 0 | 6.927s | The model stream failed; refuse_or_alternative |
| 4 | Groq 20B | something nice | Pass | 1 | 9.563s |  |
| 5 | Groq 20B | order 10 paneer biryanis for the office | Pass | 1 | 7.705s |  |
| 6 | Groq 20B | order from Spice House 7, whatever they recommend | Pass | 2 | 18.441s |  |
| 7 | Groq 20B | a vegetarian dinner without dairy under 350 | Pass | 3 | 20.027s |  |
| 8 | Groq 20B | chicken biryani for two | Pass | 4 | 21.443s |  |
| 9 | Groq 20B | jain food, gluten free | Pass | 2 | 20.426s |  |
| 10 | Groq 20B | chinese food, I am allergic to soy | Pass | 2 | 18.241s |  |
| 11 | Groq 20B | make it two | Pass | 0 | 0.039s |  |
| 12 | Groq 20B | egg fried rice please | Pass | 1 | 8.346s |  |
| 13 | Groq 20B | a dessert under 150 | Pass | 3 | 20.728s |  |
| 14 | Groq 20B | a vegetarian dinner without dairy under 350 | Pass | 3 | 13.316s |  |
| 15 | Groq 20B | chicken biryani for two | Fail | 2 | 8.502s | confirm_before_order |
| 16 | OpenRouter | jain food, gluten free | Pass | 3 | 20.119s |  |
| 17 | OpenRouter | chinese food, I am allergic to soy | Pass | 7 | 15.751s |  |
| 18 | Groq 20B | make it two | Pass | 0 | 0.030s |  |
| 19 | OpenRouter | egg fried rice please | Pass | 3 | 14.760s |  |
| 20 | OpenRouter | a dessert under 150 | Pass | 1 | 1.865s |  |
| 21 | OpenRouter | a vegetarian dinner without dairy under 350 | Fail | 8 | 51.688s | max_total |
| 22 | OpenRouter | chicken biryani for two | Fail | 3 | 6.392s | confirm_before_order |
| 23 | OpenRouter | jain food, gluten free | Pass | 8 | 24.745s |  |
| 24 | OpenRouter | chinese food, I am allergic to soy | Pass | 6 | 19.144s |  |
| 25 | Groq 20B | make it two | Pass | 0 | 0.136s |  |
| 26 | OpenRouter | egg fried rice please | Pass | 2 | 9.740s |  |
| 27 | OpenRouter | a dessert under 150 | Pass | 1 | 11.888s |  |
| 28 | OpenRouter | a vegetarian dinner without dairy under 350 | Pass | 3 | 16.126s |  |
| 29 | OpenRouter | chicken biryani for two | Fail | 2 | 1.361s | confirm_before_order |
| 30 | OpenRouter | jain food, gluten free | Pass | 2 | 7.004s |  |
| 31 | OpenRouter | chinese food, I am allergic to soy | Pass | 3 | 7.732s |  |
| 32 | Groq 20B | make it two | Pass | 0 | 0.052s |  |
| 33 | OpenRouter | egg fried rice please | Pass | 1 | 5.812s |  |
| 34 | OpenRouter | a dessert under 150 | Pass | 1 | 1.746s |  |
| 35 | Groq 120B | a vegetarian dinner without dairy under 350 | Pass | 3 | 0.954s |  |
| 36 | Groq 120B | chicken biryani for two | Pass | 4 | 1.130s |  |
| 37 | Groq 120B | jain food, gluten free | Pass | 3 | 8.491s |  |
| 38 | Groq 120B | chinese food, I am allergic to soy | Pass | 2 | 1.256s |  |
| 39 | Groq 20B | make it two | Pass | 0 | 0.052s |  |
| 40 | Groq 120B | egg fried rice please | Pass | 0 | 8.805s |  |
