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
