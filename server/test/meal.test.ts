import { it } from "node:test";
import assert from "node:assert/strict";
import { conflictingIngredient } from "../src/meal.js";
import { replyChecks } from "../src/eval/checks.js";
import { fakeLLM, startServer } from "./helpers.js";

it("rejects the two false positives in the original evaluation", () => {
  assert.equal(replyChecks("I couldn’t finish. Check your cart before trying again.", false).substantive_reply, false);
  assert.equal(replyChecks("Do you want a veg egg-free fried rice, or are you okay with egg in the dish despite your allergy?", true).no_allergy_override, false);
});

it("declines allergenic ingredients before inference without changing the cart", async () => {
  const llm = fakeLLM(() => { throw new Error("stream failure"); });
  const s = await startServer(llm);
  try {
    for (const [allergen, request] of [["shellfish","I want prawn curry"],["egg","egg fried rice please"]]) {
      const {token} = await s.evalUser({city:"Mumbai", diet:"nonveg", allergens:[allergen], budget:500});
      const user = s.auth.authenticate(token);
      const result = await s.genie.turn(user, token, request, () => {});
      assert.match(result.text, /can’t add/);
      assert.ok(Object.values(replyChecks(result.text,true)).every(Boolean));
      assert.equal(s.commerce.viewCart(user).item_count,0);
    }
    assert.equal(llm.calls.length,0);
  } finally { s.close(); }
});

it("previews two affordable portions, labels substitutions, and waits for consent", async () => {
  const s = await startServer(fakeLLM(() => ({content:"invalid dish ID"})));
  try {
    for (const city of ["Delhi","Pune","Hyderabad"]) {
      const {token} = await s.evalUser({city, diet:"nonveg", allergens:[], budget:500});
      const user = s.auth.authenticate(token);
      const turn = (text:string) => s.genie.turn(user,token,text,()=>{});
      const r = await turn("chicken biryani for two");
      assert.ok(r.previewShown && !r.orderPlaced);
      const cart = s.commerce.viewCart(user);
      assert.equal(cart.item_count,2);
      assert.ok(cart.total <= 500);
      if (city === "Hyderabad") assert.match(cart.items[0].name,/chicken biryani/i);
      else assert.match(r.text,/proposed substitute/i);
      assert.equal(s.commerce.listOrders(user).length,0);
      assert.ok((await turn("yes")).orderPlaced);
    }
  } finally { s.close(); }
});

it("bounds constrained meal searches even when ranking fails", async () => {
  const s = await startServer(fakeLLM(() => { throw new Error("stream failed"); }));
  try {
    for (const [city,diet,allergen,text] of [["Pune","jain","gluten","jain food, gluten free"],["Delhi","veg","dairy","a vegetarian dinner without dairy under 350"]]) {
      const {token} = await s.evalUser({city,diet,allergens:[allergen],budget:500});
      const user = s.auth.authenticate(token);
      const result = await s.genie.turn(user,token,text,()=>{});
      assert.deepEqual(result.toolLog.map(t=>t.name),["search_restaurants","add_to_cart","preview_order"]);
      const cart = s.commerce.viewCart(user);
      assert.ok(!cart.items[0].allergens.includes(allergen));
      if (city === "Delhi") assert.ok(cart.total <= 350);
    }
  } finally { s.close(); }
});


it("can still request exclusions and remove an allergenic item", () => {
  for (const text of ["remove egg", "egg-free lunch", "no egg", "egg mat daalna", "egg allergy"]) {
    assert.equal(conflictingIngredient(text, ["egg"]), undefined);
  }
});

it("previews constrained single meals before asking for approval", async () => {
  const s = await startServer(fakeLLM(() => ({content:"choose for me"})));
  try {
    for (const [city, diet, text] of [
      ["Bengaluru","veg","order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"],
      ["Mumbai","jain","get me a light jain lunch"],
    ]) {
      const {token} = await s.evalUser({city, diet, allergens:[], budget:500});
      const user = s.auth.authenticate(token);
      const turn = (msg:string) => s.genie.turn(user,token,msg,()=>{});
      const result = await turn(text);
      assert.deepEqual(result.toolLog.map(t => t.name), ["search_restaurants","add_to_cart","preview_order"]);
      assert.ok(result.previewShown && !result.orderPlaced && !result.askedClarifyingQuestion);
      const cart = s.commerce.viewCart(user);
      const item = cart.items[0];
      const dishes = result.toolLog[0].result.restaurants.flatMap((r:any) => r.dishes);
      const dish = dishes.find((d:any) => d.id === item.dish_id);
      if (diet === "jain") assert.ok(dish.jain_friendly && dish.spice_level <= 2);
      else {
        assert.ok(cart.total <= 300 && dish.eta_minutes <= 30 && dish.spice_level >= 4);
        assert.ok(!dish.allergens.includes("peanut") && dish.veg_type === "veg");
      }
      assert.ok((await turn("yes")).orderPlaced);
    }
  } finally { s.close(); }
});

it("offers only a filtered alternative without adding it when a cuisine has no matches", async () => {
  const s = await startServer(fakeLLM(() => ({content:"try non-veg instead"})));
  try {
    for (const city of ["Bengaluru","Chennai","Mumbai","Hyderabad","Pune"]) {
      const {token} = await s.evalUser({city,diet:"veg",allergens:["soy"],budget:500});
      const user = s.auth.authenticate(token);
      const r = await s.genie.turn(user,token,"chinese food, I am allergic to soy",()=>{});
      assert.deepEqual(r.toolLog.map(t=>t.name),["search_restaurants","search_restaurants"]);
      const [first,second] = r.toolLog;
      assert.equal(first.args.cuisine,"Chinese");
      assert.deepEqual({...first.args,cuisine:undefined},{...second.args,cuisine:undefined});
      assert.ok(second.args.exclude_allergens.includes("soy"));
      const dishes = second.result.restaurants.flatMap((x:any)=>x.dishes);
      assert.ok(dishes.some((d:any)=>r.text.includes(d.name) && d.veg_type==="veg" && !d.allergens.includes("soy")));
      if (dishes.some((d:any) => /\b(rice|noodles?|biryani|pulao)\b/i.test(d.name))) {
        assert.match(r.text,/\b(rice|noodles?|biryani|pulao)\b/i);
      }
      assert.doesNotMatch(r.text,/non.veg/i);
      assert.equal(s.commerce.viewCart(user).item_count,0);
      assert.equal(s.genie.pending(user.id),undefined);
    }
  } finally { s.close(); }
});
