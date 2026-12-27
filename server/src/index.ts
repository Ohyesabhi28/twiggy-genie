import "./env.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 8787);
const { app, auth } = createApp({ mcpUrl: () => process.env.SELF_MCP_URL ?? `http://127.0.0.1:${port}/mcp` });
auth.ensureDemoUser();
app.listen(port, () => {
  console.log(`Twiggy API   http://localhost:${port}/api`);
  console.log(`Twiggy MCP   http://localhost:${port}/mcp   (Authorization: Bearer <token>)`);
  console.log(`Test token   curl -X POST http://localhost:${port}/api/eval/token -H 'content-type: application/json' -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`);
  if (!process.env.GROQ_API_KEY) console.warn("GROQ_API_KEY not set: the commerce API and MCP server work, Genie chat will not.");
});
