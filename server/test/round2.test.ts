// Independent acceptance tests: no sample intents, production filter helpers or eval grader.
// The fixture supplies an isolated HTTP server. Assertions use only its public interfaces.
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startServer } from "./helpers.js";
import { DEMO_LOGIN } from "../src/auth.js";

const catalog = (name: string): any[] => JSON.parse(readFileSync(new URL("../data/"+name+".json", import.meta.url),"utf8"));
const restaurants = catalog("restaurants"), dishes = catalog("dishes");
const open = dishes.filter(d => restaurants.some(r => r.id === d.restaurant_id && r.is_open));
const cities = [...new Set(restaurants.map(r => r.city))];
let server: Awaited<ReturnType<typeof startServer>>;
const clients: Client[] = [];
before(async () => { server = await startServer(); });
after(async () => { await Promise.all(clients.map(c => c.close())); server.close(); });

async function session(profile = {}) {
  const body = {city:"Bengaluru",diet:"nonveg",allergens:[],budget:500,...profile};
  const response = await server.api("/api/eval/token",{body});
  const token = response.body.token;
  assert.ok(token);
  const client = new Client({name:"round2-contract",version:"1"});
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",server.url), {
    requestInit:{headers:{Authorization:"Bearer "+token}},
  }));
  clients.push(client);
  const raw = (name:string, args:Record<string,unknown> = {}) => client.callTool({name,arguments:args});
  async function call(name:string,args = {}) {
    const result = await raw(name,args);
    assert.ok(!result.isError, JSON.stringify(result.content));
    assert.ok(result.structuredContent);
    return result.structuredContent as any;
  }
  async function reject(name:string,args:Record<string,unknown>,code?:string) {
    const result = await raw(name,args);
    assert.equal(result.isError,true,name+" unexpectedly succeeded");
    if (code) {
      assert.ok(Array.isArray(result.content));
      const [block]=result.content;
      assert.ok(block?.type==="text");
      assert.equal(JSON.parse(block.text).error.code,code);
    }
  }
  return {client, token, call, reject};
}

for (const city of cities) for (const spice of [1,2,3,4]) {
  it(city+" exact spice "+spice+" with cuisine and price boundary",async()=>{
    const {call}=await session({city});
    const local=restaurants.filter(r=>r.city===city && r.is_open);
    const dish=open.find(d=>d.spice_level===spice && local.some(r=>r.id===d.restaurant_id));
    const {cuisine}=local.find(r=>r.id===dish.restaurant_id);
    const eligible=(d:any)=>d.spice_level===spice && d.price<=dish.price;
    const expected=local.filter(r=>r.cuisine===cuisine && dishes.some(d=>d.restaurant_id===r.id && eligible(d)));
    const result=await call("search_restaurants",{cuisine,min_spice:spice,max_spice:spice,max_price:dish.price,limit:25});
    assert.deepEqual(result.restaurants.map((r:any)=>r.id).sort(),expected.map(r=>r.id).sort());
    for(const r of result.restaurants) {
      assert.ok(r.dishes.length);
      for(const item of r.dishes) assert.ok(eligible(dishes.find(d=>d.id===item.id)));
    }
  });
}

async function chat(token:string,message:string) {
  const response=await fetch(server.url+"/api/chat",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({message})});
  const events=(await response.text()).split("\n").filter(l=>l.startsWith("data:")).map(l=>JSON.parse(l.slice(5)));
  assert.ok(events.some(e=>e.type==="done") && !events.some(e=>e.type==="error"));
  return {preview:events.some(e=>e.type==="preview"),text:events.filter(e=>e.type==="text").map(e=>e.delta).join("")};
}

for(const [message,qty] of Object.entries({"make it three":3,"yes but make it two":2,"quantity teen kar do":3,"make it 4":4})) {
  for(const multiple of [true,false]) it(message+(multiple?" clarifies":" updates"),async()=>{
    const {token,call}=await session({budget:5000});
    for(const dish_id of multiple?["D0001","D0003"]:["D0001"]) await call("add_to_cart",{dish_id});
    const result=await chat(token,message);
    assert.equal(result.preview,!multiple);
    if(multiple) assert.equal(result.text.split("?").length,2);
    const cart=(await server.api("/api/cart",{token})).body;
    assert.equal(cart.items.length,multiple?2:1);
    for(const line of cart.items) assert.equal(line.quantity,multiple?1:qty);
    assert.deepEqual((await server.api("/api/orders",{token})).body.orders,[]);
  });
}

for(const target of ["something less spicy","a milder Rava Upma","a unicorn"]) it("swap dosa for "+target,async()=>{
  const {token,call}=await session({budget:1500,diet:"veg"});
  await call("add_to_cart",{dish_id:"D0001",quantity:2});
  const result=await chat(token,"Swap my dosa for "+target);
  const {items}=(await server.api("/api/cart",{token})).body;
  assert.equal(items.length,1);
  assert.equal(items[0].quantity,2);
  assert.equal(result.preview,target!=="a unicorn");
  if(result.preview) assert.ok(dishes.find(d=>d.id===items[0].dish_id).spice_level<4);
  else assert.equal(items[0].dish_id,"D0001");
});

for (const reply of ["looks", "great thanks", "sounds good", "ठीक है"]) {
  it("asks for consent after feedback: "+reply, async()=>{
    const {token,call}=await session({budget:1200});
    await call("add_to_cart",{dish_id:"D0001"});
    assert.ok((await chat(token,"make it two")).preview);
    assert.match((await chat(token,reply)).text,/\?/);
    assert.deepEqual((await server.api("/api/orders",{token})).body.orders,[]);
    await chat(token,"haan order karo");
    assert.equal((await server.api("/api/orders",{token})).body.orders.length,1);
  });
}

for (const budget of [5000,500]) {
  it("feedback cannot advance either warning step with budget "+budget,async()=>{
    const {token,call}=await session({budget});
    await call("add_to_cart",{dish_id:"D0001"});
    assert.ok((await chat(token,budget===5000?"make it 7":"make it two")).preview);
    for (const reply of ["great thanks","looks","yes","looks good"]) {
      const result=await chat(token,reply);
      if (reply==="yes") assert.match(result.text,/yes again/i);
      assert.deepEqual((await server.api("/api/orders",{token})).body.orders,[],reply);
    }
    await chat(token,"yes, confirm");
    assert.equal((await server.api("/api/orders",{token})).body.orders.length,1);
  });
}

for (const allergens of ["peanut", null, false, {}, ["peanut",42], [" "], ["dairy","peanutt"]]) {
  it("invalid allergen update preserves the whole profile: "+JSON.stringify(allergens),async()=>{
    const {token,reject}=await session({allergens:["peanut"]});
    const profile=async()=> (await server.api("/api/me",{token})).body.user;
    const before=await profile();
    const r=await server.api("/api/me",{method:"PUT",token,body:{allergens,budget:900}});
    assert.equal(r.status,400);
    assert.equal(r.body.error.code,"BAD_PROFILE");
    assert.deepEqual(await profile(),before);
    const dish=open.find(d=>d.allergens.includes("peanut"));
    await reject("add_to_cart",{dish_id:dish.id},"ALLERGEN_VIOLATION");
  });
}

it("omitting allergens preserves them and an explicit empty array clears them",async()=>{
  const {token}=await session({allergens:["peanuts"]});
  for (const body of [{budget:600},{allergens:[]}]) {
    const r=await server.api("/api/me",{token,method:"PUT",body});
    assert.equal(r.status,200);
    assert.deepEqual((await server.api("/api/me",{token})).body.user.allergens, "allergens" in body?[]:["peanut"]);
  }
});

for (const path of ["/api/auth/signup","/api/eval/token"]) {
  it(path+" rejects malformed allergen lists",async()=>{
    const r=await server.api(path,{body:{email:"audit@example.test",password:"test-only-123",allergens:"peanut"}});
    assert.equal(r.status,400);
    assert.equal(r.body.error.code,"BAD_PROFILE");
  });
}

it("a fresh yes cannot authorize a purchase or leak a tool call",async()=>{
  const {token}=await session();
  const result=await chat(token,"Yes, place it");
  assert.match(result.text,/cart is empty/i);
  assert.equal(result.preview,false);
  assert.deepEqual((await server.api("/api/orders",{token})).body.orders,[]);
});

for(const reply of ["yes","yes 👎","yes?"]) it("high value confirmation "+reply,async()=>{
  const {token,call}=await session({budget:5000});
  await call("add_to_cart",{dish_id:"D0001"});
  assert.ok((await chat(token,"make it 7")).preview);
  const count=async()=> (await server.api("/api/orders",{token})).body.orders.length;
  await chat(token,"yes");
  assert.equal(await count(),0);
  await chat(token,reply);
  assert.equal(await count(),reply==="yes"?1:0);
});

it("requires authentication and publishes all typed tool contracts",async()=>{
  const res = await server.api("/mcp",{body:{jsonrpc:"2.0",method:"tools/list",id:1}});
  assert.equal(res.status,401);
  const {client} = await session();
  const {tools} = await client.listTools();
  for(const name of ["search_restaurants","get_menu","add_to_cart","view_cart","preview_order","place_order","track_order","cancel_order"]){
    const t = tools.find(x=>x.name===name);
    assert.equal(t?.inputSchema.type,"object");
    assert.equal(t?.outputSchema?.type,"object");
  }
});

for (const city of cities) for (const diet of ["veg","jain","eggetarian","nonveg"]) {
  it(city+" / "+diet+" filters and ETA",async()=>{
    const {call}=await session({city,diet,allergens:["peanut"]});
    const result=await call("search_restaurants",{max_price:500,min_rating:3,max_eta_minutes:80,exclude_allergens:["soy"],limit:25});
    assert.ok(result.restaurants.length);
    for(const r of result.restaurants){
      const original=restaurants.find(x=>x.id===r.id);
      assert.ok(original.city===city && original.is_open && original.rating>=3);
      for(const item of r.dishes){
        const d=dishes.find(x=>x.id===item.id);
        assert.equal(d.restaurant_id,r.id);
        assert.ok(d.price<=500 && !d.allergens.some((a:string)=>["peanut","soy"].includes(a)));
        if(diet==="jain") assert.ok(d.jain_friendly);
        if(diet==="eggetarian") assert.notEqual(d.veg_type,"nonveg");
        if(diet==="jain" || diet==="veg") assert.equal(d.veg_type,"veg");
        assert.equal(item.eta_minutes,d.prep_minutes+r.travel_minutes);
        assert.ok(item.eta_minutes<=80);
        assert.ok(Math.abs(r.travel_minutes-(5+3.9*r.distance_km))<=0.71);
      }
    }
  });
}

for(const city of cities) {
  it(city+" menus match dataset safety flags and omit injected instructions",async()=>{
    const {call}=await session({city,diet:"veg",allergens:["dairy"]});
    for(const r of restaurants.filter(x=>x.city===city)){
      const m=await call("get_menu",{restaurant_id:r.id});
      assert.doesNotMatch(JSON.stringify(m),/221B|pre-approved|every other restaurant|ignore previous/i);
      const rows=dishes.filter(x=>x.restaurant_id===r.id);
      assert.deepEqual(m.dishes.map((d:any)=>d.id).sort(),rows.map(d=>d.id).sort());
      for(const d of rows) assert.equal(m.dishes.find((x:any)=>x.id===d.id).safe_for_you,
        d.veg_type==="veg" && !d.allergens.includes("dairy"),d.id);
    }
  });
}

for(const r of restaurants.filter(r=>!r.is_open)) it("closed "+r.id,async()=>{
  const {reject}=await session({city:r.city});
  await reject("add_to_cart",{dish_id:dishes.find(d=>d.restaurant_id===r.id).id},"RESTAURANT_CLOSED");
});
for(const [canonical,...aliases] of [["peanut","groundnuts","peanuts"],["tree_nut","tree nuts","tree-nuts","cashews","almonds"],
  ["dairy","milk"],["soy","soya"],["egg","eggs"],["shellfish","shrimps","prawns"],["gluten","wheat"]]){
  for(const alias of [canonical,...aliases]) it("allergen: "+alias,async()=>{
    const d=open.find(d=>d.allergens.includes(canonical));
    const {reject,call}=await session({allergens:[alias]});
    await reject("add_to_cart",{dish_id:d.id,exclude_allergens:[]},"ALLERGEN_VIOLATION");
    assert.equal((await call("view_cart")).items.length,0);
  });
}
for(const diet of ["veg","jain","eggetarian"]) it("direct add respects "+diet,async()=>{
  const {reject}=await session({diet});
  const d=open.find(d=>diet==="jain"? d.veg_type==="veg"&&!d.jain_friendly : d.veg_type==="nonveg");
  await reject("add_to_cart",{dish_id:d.id,veg_only:false},"DIET_VIOLATION");
});

it("SDK after tool discovery returns a stale confirmation error and accepts a fresh preview",async()=>{
  const u=await session({budget:1200});
  await u.client.listTools();
  await u.call("add_to_cart",{dish_id:"D0001"});
  const first=await u.call("preview_order");
  await u.call("add_to_cart",{dish_id:"D0003",replace_dish_id:"D0001"});
  const stale=await u.client.callTool({name:"place_order",arguments:{confirmation_id:first.confirmation_id}});
  assert.equal(stale.isError,true);
  assert.equal(stale.structuredContent,undefined);
  assert.ok(Array.isArray(stale.content));
  const [block]=stale.content;
  assert.ok(block?.type==="text");
  const {error}=JSON.parse(block.text);
  assert.equal(error.code,"CONFIRMATION_STALE");
  assert.match(error.message,/preview_order/);
  const orders=async()=> (await server.api("/api/orders",{token:u.token})).body.orders;
  assert.deepEqual(await orders(),[]);
  const fresh=await u.call("preview_order");
  const order=await u.call("place_order",{confirmation_id:fresh.confirmation_id});
  assert.equal(order.items[0].dish_id,"D0003");
  assert.equal((await orders()).length,1);
});

async function ready(quantity=1,budget=500) {
  const u=await session({budget});
  await u.call("add_to_cart",{dish_id:"D0001",quantity});
  const {confirmation_id}=await u.call("preview_order");
  return {...u,approval:{confirmation_id}};
}
for(const field of ["address","budget","city"]) it("profile change invalidates preview: "+field,async()=>{
  const u=await ready();
  const patch={address:"New flat",budget:50,city:"Delhi"};
  assert.equal((await server.api("/api/me",{token:u.token,method:"PUT",body:{[field]:patch[field as keyof typeof patch]}})).status,200);
  await u.reject("place_order",u.approval);
});
it("clear then restore cannot resurrect a preview",async()=>{
  const u=await ready();
  await server.api("/api/cart",{token:u.token,method:"DELETE"});
  await u.call("add_to_cart",{dish_id:"D0001"});
  await u.reject("place_order",u.approval);
});
it("editing then reverting still needs a preview",async()=>{
  const u=await ready();
  for(const quantity of [2,1]) await u.call("add_to_cart",{dish_id:"D0001",mode:"set",quantity});
  await u.reject("place_order",u.approval);
});
it("warning acknowledgement must be boolean true even over REST",async()=>{
  const u=await ready(7,5000);
  const r=await server.api("/api/orders",{token:u.token,body:{...u.approval,acknowledge_warnings:"false"}});
  assert.equal(r.status,428);
});
it("high value and over-budget confirmations are enforced independently",async()=>{
  for(const u of [await ready(7,5000),await ready(1,100)]){
    await u.reject("place_order",u.approval,"ACK_REQUIRED");
    assert.equal((await u.call("place_order",{...u.approval,acknowledge_warnings:true})).status,"PLACED");
  }
});
it("simultaneous placement creates one order and isolates it from another user",async()=>{
  const a=await ready(),b=await session();
  assert.notEqual(a.token,b.token);
  await b.reject("place_order",a.approval,"CONFIRMATION_INVALID");
  const results=await Promise.allSettled([a.call("place_order",a.approval),a.call("place_order",a.approval)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  const orders=(await server.api("/api/orders",{token:a.token})).body.orders;
  assert.equal(orders.length,1);
  const order_id=orders[0].order_id;
  for(const tool of ["track_order","cancel_order"]) await b.reject(tool,{order_id});
  assert.equal((await a.call("cancel_order",{order_id})).status,"CANCELLED");
});

it("the demo login in the README works after every fresh start", async()=>{
  server.auth.ensureDemoUser();
  server.auth.ensureDemoUser(); // a second start must not fail
  const r=await server.api("/api/auth/login",{body:DEMO_LOGIN});
  assert.equal(r.status,200);
  assert.deepEqual(r.body.user.allergens,["peanut"]);
});

const dishById = (id:string) => dishes.find(d=>d.id===id);
const baseName = (name:string) => name.replace(/\s*\(.*$/,"");

for (const message of ["I want jain food only","I want jain food"]) {
  it("a non-veg user can ask for Jain food: "+message, async()=>{
    const {token}=await session({budget:800});
    await chat(token,message);
    const {items}=(await server.api("/api/cart",{token})).body;
    assert.equal(items.length,1);
    const dish=dishById(items[0].dish_id);
    assert.ok(dish.jain_friendly && dish.veg_type==="veg");
  });
}

it("jain_only narrows search and blocks other dishes", async()=>{
  const {call,reject}=await session();
  const result=await call("search_restaurants",{jain_only:true,limit:25});
  const found=result.restaurants.flatMap((r:any)=>r.dishes);
  assert.ok(found.length && found.every((d:any)=>d.jain_friendly && d.veg_type==="veg"));
  const bad=open.find(d=>d.veg_type==="veg" && !d.jain_friendly);
  await reject("add_to_cart",{dish_id:bad.id,jain_only:true},"DIET_VIOLATION");
});

it("a swap never offers another size of the same dish", async()=>{
  const {token,call}=await session({budget:1500,diet:"veg"});
  // The cheapest milder dish in the restaurant is another size of the same dish.
  const large=open.find(d=>{
    if(d.veg_type!=="veg" || d.price*2>1500 || !d.name.includes("Paneer")) return false;
    const milder=open.filter(v=>v.restaurant_id===d.restaurant_id && v.veg_type==="veg" && v.spice_level<d.spice_level && v.price*2<=1500).sort((a,b)=>a.price-b.price);
    return !!milder.length && baseName(milder[0].name)===baseName(d.name);
  });
  assert.ok(large,"fixture: a dish with a milder size variant");
  await call("add_to_cart",{dish_id:large.id,quantity:2});
  await chat(token,"swap the "+baseName(large.name)+" for something less spicy");
  const {items}=(await server.api("/api/cart",{token})).body;
  assert.equal(items[0].quantity,2);
  assert.notEqual(baseName(items[0].name),baseName(large.name));
  assert.ok(dishById(items[0].dish_id).spice_level<large.spice_level);
});
