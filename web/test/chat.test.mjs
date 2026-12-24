import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import next from "next";
import { chromium } from "playwright-core";

let browser, server, app;
before(async () => {
  app = next({ dev: false });
  await app.prepare();
  server = createServer(app.getRequestHandler()).listen(0, "127.0.0.1");
  await once(server, "listening");
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  server?.close();
  await app?.close();
});

async function chat(t) {
  const page = await browser.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => localStorage.setItem("twiggy_token", "demo"));
  const user = { id: "first", name: "Guest", city: "Bengaluru", diet: "veg", budget: 500, allergens: [] };
  const cart = { restaurant: { name: "Sweet Corner" }, budget: 500, total: 544, within_budget: false,
    items: [{ dish_id: "d1", name: "Dosa", quantity: 2, line_total: 544 }] };
  const history = { messages: [] };
  const replies = [];
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/chat" || path === "/api/events") {
      const events = path === "/api/chat" ? replies.shift() : [];
      return route.fulfill({ contentType: "text/event-stream",
        body: events.map(e => "data: " + JSON.stringify(e) + "\n\n").join("") });
    }
    const data = { "/api/me": { user }, "/api/cart": cart, "/api/orders": { orders: [] }, "/api/chat/history": history };
    return route.fulfill({ json: data[path] });
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  const input = page.getByLabel("Message Genie");
  await input.waitFor();
  async function send(message, events) {
    replies.push(events);
    await input.fill(message);
    const response = page.waitForResponse(r => r.url().endsWith("/api/chat"));
    await input.press("Enter");
    await response;
    await page.locator('[aria-label="Message Genie"]:enabled').waitFor();
  }
  return { page, user, history, cart, send };
}

test("order budget follows streamed and restored previews, then falls back to profile", async t => {
  const { page, history, cart, send } = await chat(t);
  const over = page.locator("aside p.over");
  assert.equal(await over.innerText(), "₹44 over budget");
  const preview = { ...cart, budget: 300, expires_at: new Date(Date.now() + 60000).toISOString() };
  const done = { type: "done", previewExpires: preview.expires_at };
  await send("Isko do kar do", [{ type: "cart", cart }, { type: "preview", preview }, done]);
  assert.equal(await over.innerText(), "₹244 over budget");
  await send("great thanks", [done]);
  assert.equal(await over.innerText(), "₹244 over budget");
  history.preview = preview;
  await page.reload();
  assert.equal(await over.innerText(), "₹244 over budget");
  await send("Change budget", [{ type: "preview", preview: { ...preview, budget: 600 } }, done]);
  assert.equal(await over.count(), 0);
  await send("Cancel preview", [{ type: "done" }]);
  assert.equal(await over.innerText(), "₹44 over budget");
});

test("chat language survives reload and stays scoped to the signed-in user", async t => {
  const { page, user } = await chat(t);
  const picker = page.getByRole("combobox", { name: "Chat language" });
  await picker.click();
  await page.getByRole("option", { name: "Hinglish" }).click();
  await page.reload();
  assert.match(await picker.innerText(), /Hinglish/);
  await page.getByRole("button", { name: "Bhejo" }).waitFor();
  user.id = "second";
  await page.reload();
  assert.match(await picker.innerText(), /Auto/);
});

for (const name of ["Bella", "Natural"]) test(`a fixed ${name} prompt plays without downloading the model or using device speech`, async t => {
  const { page, send } = await chat(t);
  await page.evaluate(() => {
    window.Worker = class { constructor() { window.modelRequested = true; throw new Error(); } };
    speechSynthesis.speak = () => { window.usedDevice = true; };
  });
  await send("hungry", [
    { type: "text", delta: "What kind of food are you in the mood for?" },
    { type: "done" },
  ]);
  await page.getByRole("combobox", { name: "Read-aloud voice" }).click();
  await page.getByRole("option", { name }).click();
  const path = name === "Bella" ? "/voice/bella/mood.wav" : "/voice/mood.wav";
  const response = page.waitForResponse(r => r.url().endsWith(path));
  const read = page.getByRole("button", { name: "Read aloud" });
  await read.click();
  assert.equal((await response).status(), 200);
  await read.waitFor();
  assert.equal(await page.evaluate(() => !!(window.usedDevice || window.modelRequested)), false);
});

test("the speech API rejects missing credentials and unsupported voices", async () => {
  const url = "http://127.0.0.1:" + server.address().port + "/api/speech";
  assert.equal((await fetch(url, { method: "POST" })).status, 401);
  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { method: "POST", headers: { authorization: "Bearer demo" },
    body: JSON.stringify({ narrator: "unknown", reply: "Hello", part: 0 }) });
  assert.equal(response.status, 400);
});

test("a Bella order preview is generated before the click and reused", async t => {
  const { page, send } = await chat(t);
  const requests = [];
  const weights = [];
  page.on("request", req => { if (/\.onnx|\.wasm|af_bella\.bin/.test(req.url())) weights.push(req.url()); });
  await page.route("**/api/speech", route => {
    if (route.request().method() === "GET") return route.fulfill({ status: 204 });
    requests.push([route.request().headers().authorization, route.request().postDataJSON()]);
    return route.fulfill({ path: "public/voice/bella/mood.wav", contentType: "audio/wav" });
  });
  const delta = "Sweet Corner: 2 × Dosa (Regular). ₹544 · 25 min · Home, Bengaluru. Shall I place it?\n\n⚠ ₹544 exceeds ₹300 budget.";
  await send("make it two", [{ type: "text", delta }, { type: "done" }]);
  const ready = page.waitForResponse(r => r.url().endsWith("/api/speech") && r.request().postDataJSON()?.part === 1);
  await page.getByRole("combobox", { name: "Read-aloud voice" }).click();
  await page.getByRole("option", { name: "Bella" }).click();
  await ready;
  const expected = [0, 1].map(part => ["Bearer demo", {reply: delta, narrator: "bella", part}]);
  assert.deepEqual(requests, expected);
  for (let play = 0; play < 2; play++) {
    await page.getByRole("button", { name: "Read aloud" }).click();
    await page.getByRole("button", { name: "Stop audio" }).waitFor();
    await page.getByRole("button", { name: "Read aloud" }).waitFor();
  }
  assert.deepEqual(requests, expected);
  assert.deepEqual(weights, []);
});

test("read aloud falls back to device speech with spoken prices and delivery times", async t => {
  const { page, send } = await chat(t);
  await page.evaluate(() => {
    speechSynthesis.speak = speech => { window.spoken = speech.text; };
  });
  await page.route("**/api/speech", route => route.fulfill({ status: 503 }));
  await send("preview", [
    { type: "text", delta: "2 × Dosa. ₹1,200 · ETA 25 min." },
    { type: "done" },
  ]);
  await page.getByRole("combobox", { name: "Read-aloud voice" }).click();
  await page.getByRole("option", { name: "Natural" }).click();
  await page.getByRole("button", { name: "Read aloud" }).click();
  await page.waitForFunction(() => !!window.spoken);
  assert.equal(await page.evaluate(() => window.spoken), "2 Dosa. 1200 rupees. Delivery in 25 minutes.");
  await page.getByRole("button", { name: "Stop audio" }).click();
  await page.getByRole("button", { name: "Read aloud" }).waitFor();
});
