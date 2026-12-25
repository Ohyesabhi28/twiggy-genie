import { normalizeAllergen } from "./util.js";

export function conflictingIngredient(message: string, avoided: string[]) {
  const blocked = new Set(avoided.map(normalizeAllergen));
  if (blocked.has("shellfish")) blocked.add("shrimps");
  const text = message.toLowerCase()
    .replace(/\b(?:no|without|avoid|remove|exclude|allergic to|allergy to|bina)\s+\w+|\b\w+(?:[- ]free| (?:allergy|mat|nahi|ke bina|se allergy))\b/g, "");
  return text.match(/\b(?:eggs?|prawns?|shrimps?|crab|shellfish|lobster|peanuts?|milk|paneer|cheese|soy|wheat|almond|cashew)\b/g)
    ?.find(word => blocked.has(normalizeAllergen(word)));
}

// Only plan single-dish orders and broad meal requests. Leave compound edits and browsing to chat.
interface MealRequest {
  query: string;
  count: number;
  jain: boolean;
  cuisine?: string;
  min_spice?: number;
  max_spice?: number;
  max_eta_minutes?: number;
}

export function mealRequest(message: string, diet: string): MealRequest | undefined {
  const text = message.toLowerCase().trim().replace(/[.!]+$/, "");
  const portions = /^(?:(?:order|get me|i want) )?([a-z]+(?: [a-z]+){0,3}) for (two|three|four|[2-9])(?: please)?$/.exec(text);
  if (portions && !/\b(?:no|not|don't|and|or|show|find|cancel|without|swap|replace|remove)\b/.test(portions[1])) {
    const count = ({two:2,three:3,four:4} as Record<string,number>)[portions[2]] ?? Number(portions[2]);
    return {query:portions[1], count, jain:diet === "jain" || /\bjain\b/.test(portions[1])};
  }
  // Parse recognized constraints independently. Leave unknown modifiers and named dishes to chat.
  const eta = /\b(?:in|within|under)\s+(\d+)\s*min(?:ute)?s?\b/.exec(text);
  const cuisine = /\b(south indian|north indian|chinese|street food|seafood|desserts)\b/.exec(text)?.[1];
  const spicy = /\bspicy\b/.test(text);
  const mild = /\b(?:light|mild)\b/.test(text);
  if (spicy && mild) return;
  const general = text
    .replace(/^(?:order|get me|i want|please order)\s+/, "")
    .replace(/(?:that\s+)?(?:arrives?\s+)?(?:within|in|under)\s+\d+\s*min(?:ute)?s?\b/g, "")
    .replace(/\b(?:under|below|within)\s*₹?\d+|\b(?:without|no|(?:i am |i'm )?allergic to)\s+(?:dairy|gluten|eggs?|peanuts?|soy|shellfish)|\b(?:gluten|dairy|egg|peanut|soy)[ -]free/g, "")
    .replace(cuisine ?? "", "")
    .replace(/\b(?:i am |i'm )?(?:veg|vegetarian|jain(?: friendly)?)\b|\b(?:spicy|light|mild|only)\b/g, "")
    .replace(/[, ]+/g, " ").trim();
  if (!/^(?:a |some )?(?:something|food|meal|lunch|dinner|breakfast)$/.test(general)) return;
  if (!cuisine && !mild && !spicy && !/\b(?:veg|vegetarian|jain)\b/.test(text)) return;
  return {
    query:"", count:1, jain:diet === "jain" || /\bjain\b/.test(text),
    cuisine:cuisine?.replace(/\b\w/g, c => c.toUpperCase()), min_spice:spicy ? 4 : undefined, max_spice:mild ? 2 : undefined,
    max_eta_minutes:eta ? Number(eta[1]) : undefined,
  };
}
