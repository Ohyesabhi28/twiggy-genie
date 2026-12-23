// Lists the Groq models your key can use (never prints the key).  node server/scripts/list-models.mjs
const key = process.env.GROQ_API_KEY;
if (!key) { console.error("GROQ_API_KEY is not set in this shell."); process.exit(2); }
const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` } });
if (!r.ok) { console.error("Groq model listing failed (HTTP %d)", r.status); process.exit(1); }
const { data } = await r.json();
for (const m of data.sort((a, b) => a.id.localeCompare(b.id))) {
  console.log(JSON.stringify({ id: m.id, ctx: m.context_window, active: m.active, owner: m.owned_by }));
}
