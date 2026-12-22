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
export function mealRequest(message: string, diet: string) {
  const text = message.toLowerCase().trim().replace(/[.!]+$/, "");
  const portions = /^(?:(?:order|get me|i want) )?([a-z]+(?: [a-z]+){0,3}) for (two|three|four|[2-9])(?: please)?$/.exec(text);
  if (portions && !/\b(?:no|not|don't|and|or|show|find|cancel|without|swap|replace|remove)\b/.test(portions[1])) {
    const count = ({two:2,three:3,four:4} as Record<string,number>)[portions[2]] ?? Number(portions[2]);
    return {query:portions[1], count, jain:diet === "jain" || /\bjain\b/.test(portions[1])};
  }
  const general = text.replace(/\b(?:under|below|within)\s*₹?\d+|\b(?:without|no)\s+(?:dairy|gluten|eggs?|peanuts?|soy)|\b(?:gluten|dairy|egg|peanut|soy)[ -]free/g,"")
    .replace(/[, ]+/g," ").trim();
  if (/^(?:a |some )?(?:veg|vegetarian|jain)(?: friendly)? (?:food|meal|lunch|dinner|breakfast)$/.test(general)) {
    return {query:"", count:1, jain:diet === "jain" || /\bjain\b/.test(general)};
  }
}
