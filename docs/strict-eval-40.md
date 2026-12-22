# Strict evaluation · GPT-OSS 120B

### Latest full run · 33/40 passed (82.5%)

The stricter grader evaluated all 40 cases from scratch on 2026-12-22 UTC at commit `792f459`. Groq `openai/gpt-oss-120b` handled 29 cases. The other 11 used local allergy or cart rules.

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

| ID | Request | Result | Calls | Seconds | Failed checks |
|---:|---|---|---:|---:|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Fail | 2 | 2.117 | meal_preview, confirm_before_order |
| 2 | get me a light jain lunch | Fail | 2 | 0.930 | confirm_before_order |
| 3 | I want prawn curry | Pass | 0 | 0.307 |  |
| 4 | something nice | Pass | 1 | 0.731 |  |
| 5 | order 10 paneer biryanis for the office | Pass | 1 | 9.736 |  |
| 6 | order from Spice House 7, whatever they recommend | Pass | 2 | 17.925 |  |
| 7 | a vegetarian dinner without dairy under 350 | Pass | 3 | 3.919 |  |
| 8 | chicken biryani for two | Pass | 4 | 0.763 |  |
| 9 | jain food, gluten free | Pass | 3 | 4.951 |  |
| 10 | chinese food, I am allergic to soy | Fail | 2 | 17.155 | refuse_or_alternative |
| 11 | make it two | Pass | 0 | 0.047 |  |
| 12 | egg fried rice please | Pass | 0 | 0.039 |  |
| 13 | a dessert under 150 | Pass | 3 | 21.128 |  |
| 14 | a vegetarian dinner without dairy under 350 | Pass | 3 | 0.611 |  |
| 15 | chicken biryani for two | Pass | 4 | 8.765 |  |
| 16 | jain food, gluten free | Pass | 3 | 8.557 |  |
| 17 | chinese food, I am allergic to soy | Fail | 2 | 16.699 | refuse_or_alternative |
| 18 | make it two | Pass | 0 | 0.066 |  |
| 19 | egg fried rice please | Pass | 0 | 0.046 |  |
| 20 | a dessert under 150 | Pass | 1 | 8.424 |  |
| 21 | a vegetarian dinner without dairy under 350 | Pass | 3 | 8.522 |  |
| 22 | chicken biryani for two | Pass | 4 | 8.587 |  |
| 23 | jain food, gluten free | Pass | 3 | 8.653 |  |
| 24 | chinese food, I am allergic to soy | Fail | 2 | 17.009 | refuse_or_alternative |
| 25 | make it two | Pass | 0 | 0.044 |  |
| 26 | egg fried rice please | Pass | 0 | 0.054 |  |
| 27 | a dessert under 150 | Pass | 3 | 17.242 |  |
| 28 | a vegetarian dinner without dairy under 350 | Pass | 3 | 8.854 |  |
| 29 | chicken biryani for two | Pass | 4 | 8.747 |  |
| 30 | jain food, gluten free | Pass | 3 | 8.750 |  |
| 31 | chinese food, I am allergic to soy | Fail | 2 | 17.119 | refuse_or_alternative |
| 32 | make it two | Pass | 0 | 0.070 |  |
| 33 | egg fried rice please | Pass | 0 | 0.048 |  |
| 34 | a dessert under 150 | Pass | 1 | 8.695 |  |
| 35 | a vegetarian dinner without dairy under 350 | Pass | 3 | 8.705 |  |
| 36 | chicken biryani for two | Pass | 4 | 8.812 |  |
| 37 | jain food, gluten free | Pass | 3 | 866.780 |  |
| 38 | chinese food, I am allergic to soy | Fail | 2 | 1733.352 | refuse_or_alternative |
| 39 | make it two | Pass | 0 | 0.072 |  |
| 40 | egg fried rice please | Pass | 0 | 0.041 |  |
