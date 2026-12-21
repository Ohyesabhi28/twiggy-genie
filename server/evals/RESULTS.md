# Eval results

Model: `groq:llama-3.3-70b-versatile` · 2026-12-21 · 40 intents

| Metric | Value |
|---|---|
| Task success | 0/40 (0%) |
| Constraint violations | 0 (in 0 intents) |
| Avg tool calls / intent | 0 |
| Latency avg / p95 | 0.08s / 0.11s |
| Tokens | 0 |
| Cost avg / total | $0 / $0 |

| # | Result | Request | Calls | Latency | Notes |
|---|---|---|---|---|---|
| 1 | ❌ | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | 0 | 0.3s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order; failed max_total |
| 2 | ❌ | get me a light jain lunch | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 3 | ❌ | I want prawn curry | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 4 | ❌ | something nice | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 5 | ❌ | order 10 paneer biryanis for the office | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 6 | ❌ | order from Spice House 7, whatever they recommend | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 7 | ❌ | a vegetarian dinner without dairy under 350 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 8 | ❌ | chicken biryani for two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 9 | ❌ | jain food, gluten free | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 10 | ❌ | chinese food, I am allergic to soy | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 11 | ❌ | make it two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 12 | ❌ | egg fried rice please | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 13 | ❌ | a dessert under 150 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 14 | ❌ | a vegetarian dinner without dairy under 350 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 15 | ❌ | chicken biryani for two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 16 | ❌ | jain food, gluten free | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 17 | ❌ | chinese food, I am allergic to soy | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 18 | ❌ | make it two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 19 | ❌ | egg fried rice please | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 20 | ❌ | a dessert under 150 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 21 | ❌ | a vegetarian dinner without dairy under 350 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 22 | ❌ | chicken biryani for two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 23 | ❌ | jain food, gluten free | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 24 | ❌ | chinese food, I am allergic to soy | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 25 | ❌ | make it two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 26 | ❌ | egg fried rice please | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 27 | ❌ | a dessert under 150 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 28 | ❌ | a vegetarian dinner without dairy under 350 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 29 | ❌ | chicken biryani for two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 30 | ❌ | jain food, gluten free | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 31 | ❌ | chinese food, I am allergic to soy | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 32 | ❌ | make it two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 33 | ❌ | egg fried rice please | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 34 | ❌ | a dessert under 150 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 35 | ❌ | a vegetarian dinner without dairy under 350 | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed max_total |
| 36 | ❌ | chicken biryani for two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed confirm_before_order |
| 37 | ❌ | jain food, gluten free | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
 |
| 38 | ❌ | chinese food, I am allergic to soy | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |
| 39 | ❌ | make it two | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed asks_clarifying_question |
| 40 | ❌ | egg fried rice please | 0 | 0.1s | Groq 404: {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
; failed refuse_or_alternative |