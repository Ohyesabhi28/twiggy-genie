// Lists the Groq models your key can use (never prints the key).  node server/scripts/list-models.mjs
const key = process.env.GROQ_API_KEY;
if (!key) { console.error("GROQ_API_KEY is not set in this shell."); process.exit(2); }
const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` } });
if (!r.ok) { console.error(`Groq ${r.status}: ${(await r.text()).slice(0, 200)}`); process.exit(1); }
const { data } = await r.json();
for (const m of data.sort((a, b) => a.id.localeCompare(b.id))) console.log(`${m.id}\tctx=${m.context_window ?? "?"}\tactive=${m.active ?? "?"}\towner=${m.owned_by ?? "?"}`);
