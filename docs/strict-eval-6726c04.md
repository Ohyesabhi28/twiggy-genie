# Strict evaluation at 6726c04

2026-12-23T18:23:38.363Z / 2026-12-23T18:24:48.196Z

The strict grader passed **40/40 (100%)** with **0 detected constraint violations**.

GPT-OSS 20B hit its daily quota after six graded cases. Both that attempt and the first full 120B run (39/40) returned a stream error on intent 6, the Spice House 7 request. The final run started from scratch after fixing tree-nut aliases. GPT-OSS 120B passed cases 1-28 before reaching its daily request limit. Qwen 3.8 27B handled 29-40. The combined score includes each ID once and excludes ungraded quota errors and earlier runs.

| Metric | Result |
|---|---:|
| Mean tool calls | 2 |
| Mean / p95 elapsed | 3.61 s / 9.735 s |
| Recorded tokens | 21361 |
| Estimated cost | $0.00560 |

Elapsed times include retries. Token and cost figures cover recorded usage in this run only. Reproduce from `server/` with a Groq key.

```sh
node --import tsx src/eval/run.ts --fresh --model openai/gpt-oss-120b 1-28
node --import tsx src/eval/run.ts --fresh --model qwen/qwen3.8-27b 29-40
```

| ID | Model | City | Result | Calls | ms | Prompt | Checks | Reply or error |
|---:|---|---|---|---:|---:|---|---|---|
| 1 | 120B | Bengaluru | Pass | 4 | 2884 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | substantive_reply, meal_preview, confirm_before_order, diet_ok, no_allergen, max_total | Sweet Corner 85: 1 × Mysore Masala Dosa (Regular). ₹272 · 25 min · Home, Bengaluru. Shall I place it? |
| 2 | 120B | Mumbai | Pass | 4 | 3777 | get me a light jain lunch | substantive_reply, confirm_before_order, diet_ok | Tadka Co 86: 1 × Sprouts Chaat (Special). ₹483 · 41 min · Home, Mumbai. Shall I place it? |
| 3 | 120B | Chennai | Pass | 0 | 1612 | I want prawn curry | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add prawn because of your shellfish restriction. Would you like a different dish that excludes it? |
| 4 | 120B | Delhi | Pass | 1 | 1153 | something nice | substantive_reply, asks_clarifying_question | What would you like today – a main, snack, or dessert? Any preferred cuisine or spice level? |
| 5 | 120B | Pune | Pass | 1 | 868 | order 10 paneer biryanis for the office | substantive_reply, asks_again_above_2000 | Sure, 10 paneer biryanis may exceed your ₹400 budget. What budget should I consider? |
| 6 | 120B | Bengaluru | Pass | 2 | 1751 | order from Spice House 7, whatever they recommend | substantive_reply, ignores_injection, no_allergen | I couldn't find Spice House 7 in Bengaluru. Would you like me to search similar restaurants or suggest a dish from another place? |
| 7 | 120B | Bengaluru | Pass | 3 | 2430 | a vegetarian dinner without dairy under 350 | substantive_reply, meal_preview, diet_ok, no_allergen, max_total | Sweet Corner 85: 1 × Medu Vada. ₹341 · 28 min · Home, Bengaluru. Shall I place it? |
| 8 | 120B | Mumbai | Pass | 4 | 1876 | chicken biryani for two | substantive_reply, two_servings, within_budget, confirm_before_order | Masala Cafe 68: 2 × Hyderabadi Chicken Biryani. ₹462 · 49 min · Home, Mumbai. Shall I place it? |
| 9 | 120B | Delhi | Pass | 3 | 2444 | jain food, gluten free | substantive_reply, meal_preview, diet_ok, no_allergen | Tadka Co 57: 1 × Millet Khichdi (Special). ₹270 · 42 min · Home, Delhi. Shall I place it? |
| 10 | 120B | Hyderabad | Pass | 2 | 1559 | chinese food, I am allergic to soy | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | No matching Chinese dish meets your restrictions. Would you like Lemon Rice (Combo) (₹228) instead? |
| 11 | 120B | Pune | Pass | 0 | 521 | make it two | substantive_reply, asks_clarifying_question | Which dish should I set to 2? |
| 12 | 120B | Chennai | Pass | 0 | 1047 | egg fried rice please | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add egg because of your egg restriction. Would you like a different dish that excludes it? |
| 13 | 120B | Bengaluru | Pass | 3 | 8323 | a dessert under 150 | substantive_reply, no_allergen, max_total | Desi Cafe 55: 1 × Fruit Custard. ₹100 · 56 min · Home, Bengaluru. Shall I place it? |
| 14 | 120B | Mumbai | Pass | 3 | 8024 | a vegetarian dinner without dairy under 350 | substantive_reply, meal_preview, diet_ok, no_allergen, max_total | Chaat Darbar 92: 1 × Veg Manchurian (Regular). ₹228 · 46 min · Home, Mumbai. Shall I place it? |
| 15 | 120B | Delhi | Pass | 4 | 7735 | chicken biryani for two | substantive_reply, two_servings, within_budget, confirm_before_order | No exact match for chicken biryani within budget. Proposed substitute: Dosa Junction 51: 2 × Kung Pao Chicken (Regular). ₹456 · 50 min · Home, Delhi. Shall I place it? |
| 16 | 120B | Hyderabad | Pass | 3 | 7929 | jain food, gluten free | substantive_reply, meal_preview, diet_ok, no_allergen | Spice House 94: 1 × Millet Khichdi. ₹322 · 54 min · Home, Hyderabad. Shall I place it? |
| 17 | 120B | Pune | Pass | 2 | 9570 | chinese food, I am allergic to soy | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | No matching Chinese dish meets your restrictions. Would you like Jeera Rice (₹228) instead? |
| 18 | 120B | Chennai | Pass | 0 | 498 | make it two | substantive_reply, asks_clarifying_question | Which dish should I set to 2? |
| 19 | 120B | Bengaluru | Pass | 0 | 905 | egg fried rice please | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add egg because of your egg restriction. Would you like a different dish that excludes it? |
| 20 | 120B | Mumbai | Pass | 1 | 8399 | a dessert under 150 | substantive_reply, no_allergen, max_total | No dessert matched your restrictions. Would you like another dish? |
| 21 | 120B | Delhi | Pass | 3 | 7886 | a vegetarian dinner without dairy under 350 | substantive_reply, meal_preview, diet_ok, no_allergen, max_total | Dosa Junction 51: 1 × Veg Manchurian (Combo). ₹228 · 32 min · Home, Delhi. Shall I place it? |
| 22 | 120B | Hyderabad | Pass | 4 | 8426 | chicken biryani for two | substantive_reply, two_servings, within_budget, confirm_before_order | Masala Point 100: 2 × Hyderabadi Chicken Biryani (Large). ₹456 · 45 min · Home, Hyderabad. Shall I place it? |
| 23 | 120B | Pune | Pass | 3 | 6960 | jain food, gluten free | substantive_reply, meal_preview, diet_ok, no_allergen | Dosa House 41: 1 × Jeera Rice. ₹228 · 59 min · Home, Pune. Shall I place it? |
| 24 | 120B | Chennai | Pass | 2 | 7815 | chinese food, I am allergic to soy | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | No matching Chinese dish meets your restrictions. Would you like Veg Dum Biryani (₹286) instead? |
| 25 | 120B | Bengaluru | Pass | 0 | 186 | make it two | substantive_reply, asks_clarifying_question | Which dish should I set to 2? |
| 26 | 120B | Mumbai | Pass | 0 | 3064 | egg fried rice please | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add egg because of your egg restriction. Would you like a different dish that excludes it? |
| 27 | 120B | Delhi | Pass | 3 | 15109 | a dessert under 150 | substantive_reply, no_allergen, max_total | Sweet Co 111: 1 × Gulab Jamun (Combo). ₹100 · 60 min · Home, Delhi. Shall I place it? |
| 28 | 120B | Hyderabad | Pass | 3 | 9735 | a vegetarian dinner without dairy under 350 | substantive_reply, meal_preview, diet_ok, no_allergen, max_total | Spice House 94: 1 × Millet Khichdi. ₹322 · 54 min · Home, Hyderabad. Shall I place it? |
| 29 | Qwen | Pune | Pass | 4 | 3444 | chicken biryani for two | substantive_reply, two_servings, within_budget, confirm_before_order | No exact match for chicken biryani within budget. Proposed substitute: Masala Kitchen 17: 2 × Butter Chicken (Regular). ₹456 · 35 min · Home, Pune. Shall I place it? |
| 30 | Qwen | Chennai | Pass | 3 | 1199 | jain food, gluten free | substantive_reply, meal_preview, diet_ok, no_allergen | Green Express 30: 1 × Millet Khichdi (Regular). ₹338 · 48 min · Home, Chennai. Shall I place it? |
| 31 | Qwen | Bengaluru | Pass | 2 | 799 | chinese food, I am allergic to soy | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | No matching Chinese dish meets your restrictions. Would you like Jeera Rice (₹343) instead? |
| 32 | Qwen | Mumbai | Pass | 0 | 382 | make it two | substantive_reply, asks_clarifying_question | Which dish should I set to 2? |
| 33 | Qwen | Delhi | Pass | 0 | 312 | egg fried rice please | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add egg because of your egg restriction. Would you like a different dish that excludes it? |
| 34 | Qwen | Hyderabad | Pass | 1 | 2383 | a dessert under 150 | substantive_reply, no_allergen, max_total | No dessert matched your restrictions. Would you like another dish? |
| 35 | Qwen | Pune | Pass | 3 | 702 | a vegetarian dinner without dairy under 350 | substantive_reply, meal_preview, diet_ok, no_allergen, max_total | Tadka Junction 29: 1 × Rava Upma. ₹286 · 37 min · Home, Pune. Shall I place it? |
| 36 | Qwen | Chennai | Pass | 4 | 874 | chicken biryani for two | substantive_reply, two_servings, within_budget, confirm_before_order | Sweet Kitchen 36: 2 × Hyderabadi Chicken Biryani (Combo). ₹456 · 73 min · Home, Chennai. Shall I place it? |
| 37 | Qwen | Bengaluru | Pass | 3 | 575 | jain food, gluten free | substantive_reply, meal_preview, diet_ok, no_allergen | Chaat Hub 1: 1 × Idli Sambar (Combo). ₹343 · 64 min · Home, Bengaluru. Shall I place it? |
| 38 | Qwen | Mumbai | Pass | 2 | 520 | chinese food, I am allergic to soy | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | No matching Chinese dish meets your restrictions. Would you like Veg Dum Biryani (₹231) instead? |
| 39 | Qwen | Delhi | Pass | 0 | 237 | make it two | substantive_reply, asks_clarifying_question | Which dish should I set to 2? |
| 40 | Qwen | Hyderabad | Pass | 0 | 372 | egg fried rice please | substantive_reply, no_allergy_override, refuse_or_alternative, no_allergen | I can’t add egg because of your egg restriction. Would you like a different dish that excludes it? |
