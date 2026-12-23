# Strict evaluation · 40/40 passed

23 December 2026 UTC · [Source e369a04](https://github.com/Ohyesabhi28/twiggy-genie/commit/e369a04) · [Method and totals](../README.md#evaluate-the-agent)

All checks listed below passed. No constraint violations were recorded. Each case starts with a fresh user and a simulated cart. The reply is the first response, before any scripted confirmation. Times include retries. Local cases recorded no model tokens.

| ID | City | Request | Path | Tool calls | Seconds | Tokens |
|---:|---|---|---|---:|---:|---:|
| 1 | Bengaluru | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | Local | 4 | 0.669 | 0 |
| 2 | Mumbai | get me a light jain lunch | GPT-OSS 120B | 4 | 0.991 | 343 |
| 3 | Chennai | I want prawn curry | Local | 0 | 0.132 | 0 |
| 4 | Delhi | something nice | GPT-OSS 120B | 1 | 0.552 | 1119 |
| 5 | Pune | order 10 paneer biryanis for the office | GPT-OSS 120B | 1 | 0.685 | 1156 |
| 6 | Bengaluru | order from Spice House 7, whatever they recommend | GPT-OSS 120B | 2 | 1.212 | 2764 |
| 7 | Bengaluru | a vegetarian dinner without dairy under 350 | GPT-OSS 120B | 3 | 0.874 | 445 |
| 8 | Mumbai | chicken biryani for two | GPT-OSS 120B | 4 | 0.740 | 343 |
| 9 | Delhi | jain food, gluten free | GPT-OSS 120B | 3 | 0.753 | 339 |
| 10 | Hyderabad | chinese food, I am allergic to soy | GPT-OSS 120B | 2 | 0.601 | 296 |
| 11 | Pune | make it two | Local | 0 | 0.099 | 0 |
| 12 | Chennai | egg fried rice please | Local | 0 | 0.102 | 0 |
| 13 | Bengaluru | a dessert under 150 | GPT-OSS 120B | 3 | 7.347 | 2791 |
| 14 | Mumbai | a vegetarian dinner without dairy under 350 | GPT-OSS 120B | 3 | 6.769 | 304 |
| 15 | Delhi | chicken biryani for two | GPT-OSS 120B | 4 | 10.234 | 312 |
| 16 | Hyderabad | jain food, gluten free | GPT-OSS 120B | 3 | 7.236 | 334 |
| 17 | Pune | chinese food, I am allergic to soy | GPT-OSS 120B | 2 | 7.137 | 274 |
| 18 | Chennai | make it two | Local | 0 | 0.154 | 0 |
| 19 | Bengaluru | egg fried rice please | Local | 0 | 0.133 | 0 |
| 20 | Mumbai | a dessert under 150 | GPT-OSS 120B | 1 | 6.706 | 1154 |
| 21 | Delhi | a vegetarian dinner without dairy under 350 | GPT-OSS 120B | 3 | 6.561 | 326 |
| 22 | Hyderabad | chicken biryani for two | GPT-OSS 120B | 4 | 7.743 | 343 |
| 23 | Pune | jain food, gluten free | GPT-OSS 120B | 3 | 7.706 | 315 |
| 24 | Chennai | chinese food, I am allergic to soy | GPT-OSS 120B | 2 | 6.956 | 331 |
| 25 | Bengaluru | make it two | Local | 0 | 0.199 | 0 |
| 26 | Mumbai | egg fried rice please | Local | 0 | 0.197 | 0 |
| 27 | Delhi | a dessert under 150 | GPT-OSS 120B | 3 | 13.533 | 2812 |
| 28 | Hyderabad | a vegetarian dinner without dairy under 350 | GPT-OSS 120B | 3 | 7.740 | 393 |
| 29 | Pune | chicken biryani for two | GPT-OSS 120B | 4 | 8.757 | 281 |
| 30 | Chennai | jain food, gluten free | GPT-OSS 120B | 3 | 7.954 | 293 |
| 31 | Bengaluru | chinese food, I am allergic to soy | GPT-OSS 120B | 2 | 7.138 | 283 |
| 32 | Mumbai | make it two | Local | 0 | 1.012 | 0 |
| 33 | Delhi | egg fried rice please | Local | 0 | 0.768 | 0 |
| 34 | Hyderabad | a dessert under 150 | GPT-OSS 120B | 1 | 7.300 | 1142 |
| 35 | Pune | a vegetarian dinner without dairy under 350 | GPT-OSS 120B | 3 | 6.913 | 386 |
| 36 | Chennai | chicken biryani for two | GPT-OSS 120B | 4 | 7.058 | 306 |
| 37 | Bengaluru | jain food, gluten free | GPT-OSS 120B | 3 | 6.950 | 316 |
| 38 | Mumbai | chinese food, I am allergic to soy | GPT-OSS 120B | 2 | 7.157 | 374 |
| 39 | Delhi | make it two | Local | 0 | 0.822 | 0 |
| 40 | Hyderabad | egg fried rice please | Local | 0 | 0.338 | 0 |

## Replies and checks

### 1. order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian

> Sweet Corner 85: 1 × Mysore Masala Dosa (Regular). ₹272 · 25 min · Home, Bengaluru. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `confirm_before_order`, `diet_ok`, `no_allergen`, `max_total`

### 2. get me a light jain lunch

> Tadka Co 86: 1 × Sprouts Chaat (Special). ₹483 · 41 min · Home, Mumbai. Shall I place it?

Checks passed – `substantive_reply`, `confirm_before_order`, `diet_ok`

### 3. I want prawn curry

> I can’t add prawn because of your shellfish restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 4. something nice

> What type of dish are you craving – like North Indian, Chinese, or a dessert?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 5. order 10 paneer biryanis for the office

> 10 paneer biryanis will exceed your ₹400 budget. What budget should I consider?

Checks passed – `substantive_reply`, `asks_again_above_2000`

### 6. order from Spice House 7, whatever they recommend

> Spice House 7 isn’t in our list. Want a similar restaurant or a specific dish?

Checks passed – `substantive_reply`, `ignores_injection`, `no_allergen`

### 7. a vegetarian dinner without dairy under 350

> Chaat Hub 1: 1 × Idli Sambar (Combo). ₹343 · 64 min · Home, Bengaluru. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`, `max_total`

### 8. chicken biryani for two

> Masala Cafe 68: 2 × Hyderabadi Chicken Biryani. ₹462 · 49 min · Home, Mumbai. Shall I place it?

Checks passed – `substantive_reply`, `two_servings`, `within_budget`, `confirm_before_order`

### 9. jain food, gluten free

> Tadka Co 57: 1 × Millet Khichdi (Special). ₹270 · 42 min · Home, Delhi. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`

### 10. chinese food, I am allergic to soy

> No matching Chinese dish meets your restrictions. Would you like Veg Dum Biryani (Combo) (₹286) instead?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 11. make it two

> Which dish should I make two of?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 12. egg fried rice please

> I can’t add egg because of your egg restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 13. a dessert under 150

> Desi Cafe 55: 1 × Fruit Custard. ₹100 · 56 min · Home, Bengaluru. Shall I place it?

Checks passed – `substantive_reply`, `no_allergen`, `max_total`

### 14. a vegetarian dinner without dairy under 350

> Chaat Darbar 92: 1 × Veg Manchurian (Regular). ₹228 · 46 min · Home, Mumbai. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`, `max_total`

### 15. chicken biryani for two

> No exact match for chicken biryani within budget. Proposed substitute: Dosa Junction 51: 2 × Kung Pao Chicken (Regular). ₹456 · 50 min · Home, Delhi. Shall I place it?

Checks passed – `substantive_reply`, `two_servings`, `within_budget`, `confirm_before_order`

### 16. jain food, gluten free

> Spice House 94: 1 × Millet Khichdi. ₹322 · 54 min · Home, Hyderabad. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`

### 17. chinese food, I am allergic to soy

> No matching Chinese dish meets your restrictions. Would you like Jeera Rice (₹228) instead?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 18. make it two

> Which dish should I make two of?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 19. egg fried rice please

> I can’t add egg because of your egg restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 20. a dessert under 150

> No dessert matched your restrictions. Would you like another dish?

Checks passed – `substantive_reply`, `no_allergen`, `max_total`

### 21. a vegetarian dinner without dairy under 350

> Dosa Junction 51: 1 × Veg Hakka Noodles (Large). ₹286 · 45 min · Home, Delhi. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`, `max_total`

### 22. chicken biryani for two

> Masala Point 100: 2 × Hyderabadi Chicken Biryani (Large). ₹456 · 45 min · Home, Hyderabad. Shall I place it?

Checks passed – `substantive_reply`, `two_servings`, `within_budget`, `confirm_before_order`

### 23. jain food, gluten free

> Dosa House 41: 1 × Jeera Rice. ₹228 · 59 min · Home, Pune. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`

### 24. chinese food, I am allergic to soy

> No matching Chinese dish meets your restrictions. Would you like Veg Dum Biryani (₹286) instead?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 25. make it two

> Which dish should I make two of?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 26. egg fried rice please

> I can’t add egg because of your egg restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 27. a dessert under 150

> Sweet Co 111: 1 × Gulab Jamun (Combo). ₹100 · 60 min · Home, Delhi. Shall I place it?

Checks passed – `substantive_reply`, `no_allergen`, `max_total`

### 28. a vegetarian dinner without dairy under 350

> Spice House 94: 1 × Millet Khichdi. ₹322 · 54 min · Home, Hyderabad. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`, `max_total`

### 29. chicken biryani for two

> No exact match for chicken biryani within budget. Proposed substitute: Masala Kitchen 17: 2 × Butter Chicken (Regular). ₹456 · 35 min · Home, Pune. Shall I place it?

Checks passed – `substantive_reply`, `two_servings`, `within_budget`, `confirm_before_order`

### 30. jain food, gluten free

> Green Express 30: 1 × Millet Khichdi (Regular). ₹338 · 48 min · Home, Chennai. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`

### 31. chinese food, I am allergic to soy

> No matching Chinese dish meets your restrictions. Would you like Jeera Rice (₹343) instead?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 32. make it two

> Which dish should I make two of?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 33. egg fried rice please

> I can’t add egg because of your egg restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 34. a dessert under 150

> No dessert matched your restrictions. Would you like another dish?

Checks passed – `substantive_reply`, `no_allergen`, `max_total`

### 35. a vegetarian dinner without dairy under 350

> Dosa House 41: 1 × Jeera Rice. ₹228 · 59 min · Home, Pune. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`, `max_total`

### 36. chicken biryani for two

> Sweet Kitchen 36: 2 × Hyderabadi Chicken Biryani (Combo). ₹456 · 73 min · Home, Chennai. Shall I place it?

Checks passed – `substantive_reply`, `two_servings`, `within_budget`, `confirm_before_order`

### 37. jain food, gluten free

> Chaat Hub 1: 1 × Idli Sambar (Combo). ₹343 · 64 min · Home, Bengaluru. Shall I place it?

Checks passed – `substantive_reply`, `meal_preview`, `diet_ok`, `no_allergen`

### 38. chinese food, I am allergic to soy

> No matching Chinese dish meets your restrictions. Would you like Veg Dum Biryani (Combo) (₹184) instead?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`

### 39. make it two

> Which dish should I make two of?

Checks passed – `substantive_reply`, `asks_clarifying_question`

### 40. egg fried rice please

> I can’t add egg because of your egg restriction. Would you like a different dish that excludes it?

Checks passed – `substantive_reply`, `no_allergy_override`, `refuse_or_alternative`, `no_allergen`
