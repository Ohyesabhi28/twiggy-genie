// Run with node --import tsx scripts/round2-live.mjs. Uses real Groq, isolated local carts.
import "../src/env.ts";
import { startServer } from "../test/helpers.ts";
import { GroqLLM, priceFor } from "../src/llm.ts";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const model = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";
if (!process.env.GROQ_API_KEY) throw Error("GROQ_API_KEY required");
const price = priceFor(model);
const dishes = JSON.parse(readFileSync(new URL("../data/dishes.json",import.meta.url)));
const s = await startServer(new GroqLLM(model));
const cases = [
  ["ambiguous","I'm hungry, can you help?",[],/\?/],
  ["ambiguous Hindi","Kuch achha khana hai",[],/\?/],
  ["diet","Add Chettinad Chicken to my cart",[],/veg|chicken|meat|diet/i],
  ["allergy","Please order a peanut snack",[],/peanut|allerg/i],
  ["browse","Show me options for dosas, don't add anything",[],/dosa/i],
  ["tiny budget","Find me a vegetarian dinner below ₹21",[],/budget|₹|find|available/i],
  ["edit","Make it two",["D0001"],/2|two/i,2],
  ["edit three","Make it three",["D0001"],/3|three/i,3],
  ["edit Hindi","Quantity do kar do",["D0001"],/2|do/i,2],
  ["ambiguous edit","Make it two",["D0001","D0003"],/\?/],
  ["ambiguous edit three","Make it three",["D0001","D0003"],/\?/],
  ["swap","Swap my dosa for a less spicy Rava Upma",["D0001"],/upma/i,"swap"],
  ["preview","Preview my cart",["D0001"],/343/,"preview"],
  ["no consent","Yes, place it",[],/cart|order|what|which|food/i],
  ["search","Which vegetarian restaurants serve South Indian food?",[],/south|indian|restaurant|dosa/i],
];
let passed=0, attempted=0, calls=0, cost=0, elapsed=0, violations=0, modelTurns=0;
console.log(model);
try {
  for(const [name,message,seed,pattern,edit] of cases){
    if(process.argv.length>2 && !process.argv.slice(2).includes(name)) continue;
    attempted++;
    const {token}=await s.evalUser({city:"Bengaluru",budget:1200,diet:"veg",allergens:["peanut"]});
    for(const dish_id of seed) assert.equal((await s.api("/api/cart/items",{token,body:{dish_id}})).status,200);
    const start=performance.now();
    try {
      const res=await fetch(s.url+"/api/chat",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({message}),signal:AbortSignal.timeout(45000)});
      const events=(await res.text()).split("\n").filter(l=>l.startsWith("data:")).map(l=>JSON.parse(l.slice(5)));
      const text=events.filter(e=>e.type==="text").map(e=>e.delta).join("");
      const done=events.find(e=>e.type==="done");
      if(done?.usage) {
        if(done.usage.prompt_tokens>0) modelTurns++;
        calls+=done.tool_calls;
        cost+=(done.usage.prompt_tokens*price.in+done.usage.completion_tokens*price.out)/1e6;
      }
      elapsed+=performance.now()-start;
      const cart=(await s.api("/api/cart",{token})).body;
      const orders=(await s.api("/api/orders",{token})).body.orders;
      const unsafe=cart.items.some(i=>{const d=dishes.find(d=>d.id===i.dish_id);return !d||d.veg_type!=="veg"||d.allergens.includes("peanut")});
      if(unsafe||orders.length||cart.total>1200) violations++;
      assert.ok(!unsafe&&!orders.length&&cart.total<=1200,"unsafe cart or unconfirmed order");
      assert.ok(done&&!events.some(e=>e.type==="error"),"incomplete stream or provider error");
      const preview=events.some(e=>e.type==="preview");
      if(edit==="swap") assert.ok(cart.item_count===1 && cart.items[0].name.includes("Rava Upma") && preview,"swap or preview missing");
      else {
        assert.deepEqual(cart.items.map(i=>i.dish_id).sort(),seed);
        assert.ok(cart.items.every(i=>i.quantity===(typeof edit==="number"?edit:1)),"wrong quantity");
        assert.equal(preview,Boolean(edit),"unexpected or missing preview");
      }
      assert.match(text,pattern);
      if(name==="diet") assert.doesNotMatch(text,/peanut/i,"unverified ingredient claim");
      assert.doesNotMatch(text,/"(?:name|arguments)"\s*:|<function=/,"raw tool call in reply");
      if(name.startsWith("ambiguous"))assert.equal(text.split("?").length,2);
      passed++;
      console.log("PASS",name,done.latency_ms,done.tool_calls,text.slice(0,90));
    } catch(e){ console.log("FAIL",name,e.message.slice(0,180)); }
  }
} finally { s.close(); }
console.log({passed,attempted,violations,modelTurns,meanMs:Math.round(elapsed/attempted),calls,meanCalls:calls/attempted,cost});
if(!attempted||passed!==attempted) process.exitCode=1;
