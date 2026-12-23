import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Auth, bearer, type User } from "./auth.js";
import { Commerce, bus } from "./commerce.js";
import { openDb, type DB } from "./db.js";
import { createMcpServer } from "./mcp.js";
import { Genie } from "./agent.js";
import { GroqLLM, type LLM } from "./llm.js";
import { dryLLM } from "./dry.js";
import { TwiggyError } from "./util.js";

declare module "express-serve-static-core" {
  interface Request { user?: User; token?: string }
}

export interface AppCtx {
  app: express.Express;
  db: DB;
  auth: Auth;
  commerce: Commerce;
  genie: Genie;
  stop: () => void;
}

/** Tiny fixed-window limiter (per IP + key) for credential endpoints. */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const k = `${req.ip}:${req.path}`;
    const t = Date.now();
    const h = hits.get(k);
    if (!h || h.reset < t) hits.set(k, { n: 1, reset: t + windowMs });
    else if (++h.n > max) return void res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many attempts, slow down." } });
    next();
  };
}

export function createApp(opts: { db?: DB; llm?: LLM; mcpUrl?: () => string; tick?: boolean } = {}): AppCtx {
  const db = opts.db ?? openDb();
  const auth = new Auth(db);
  const commerce = new Commerce(db);
  // DRY_LLM=1 swaps in a scripted stand-in so the UI can be demoed without an API key. Never use it for real evaluation.
  const llm = opts.llm ?? (process.env.DRY_LLM === "1" && !process.env.GROQ_API_KEY ? dryLLM() : new GroqLLM());
  const genie = new Genie({ commerce, llm, mcpUrl: opts.mcpUrl ?? (() => `http://127.0.0.1:${process.env.PORT ?? 8787}/mcp`) });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",") ?? true, allowedHeaders: ["Authorization", "Content-Type", "Mcp-Session-Id", "Mcp-Protocol-Version", "Accept"], exposedHeaders: ["Mcp-Session-Id"] }));
  app.use(express.json({ limit: "100kb" }));

  const requireUser = (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = bearer(req.headers.authorization);
      req.user = auth.authenticate(token);
      req.token = token;
      next();
    } catch (e) { next(e); }
  };

  app.get("/health", (_req, res) => res.json({ ok: true, service: "twiggy", cities: commerce.cities() }));

  /* ── auth / profile ── */
  const authLimit = limiter(20, 60_000);
  app.post("/api/auth/signup", authLimit, (req, res) => res.status(201).json(auth.signup(req.body ?? {})));
  app.post("/api/auth/login", authLimit, (req, res) => res.json(auth.login(req.body?.email, req.body?.password)));
  app.post("/api/transcribe", requireUser, limiter(12, 60_000),
    express.raw({type:["audio/webm","audio/mp4","audio/ogg","audio/wav"], limit:"2mb"}), async (req,res) => {
      const key = process.env.GROQ_API_KEY;
      if (!Buffer.isBuffer(req.body) || req.body.length < 256) throw new TwiggyError("BAD_AUDIO","Record a longer message in a supported format.",400);
      if (!key) throw new TwiggyError("NO_VOICE", "Voice transcription is unavailable.", 503);
      const type = req.get("content-type")!.split(";")[0];
      const data = new FormData();
      data.append("file",new Blob([new Uint8Array(req.body)],{type}),"voice." + type.split("/")[1]);
      data.append("model","whisper-large-v3-turbo");
      data.append("response_format","verbose_json");
      if (req.query.lang === "hi") data.append("language","hi");
      try {
        const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method:"POST",headers:{Authorization:"Bearer " + key},body:data,signal:AbortSignal.timeout(18000)
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!result.text?.trim() || result.segments?.every((seg: any) => seg.no_speech_prob > 0.8))
          return res.status(422).json({error:{message:"No speech detected. Please try again."}});
        res.set("Cache-Control","no-store").json({text:result.text.trim()});
      } catch { throw new TwiggyError("VOICE_FAILED","Couldn’t transcribe. Try again or type.",502); }
    });
  app.get("/api/me", requireUser, (req, res) => res.json({ user: req.user }));
  app.put("/api/me", requireUser, (req, res) => res.json({ user: auth.updateProfile(req.user!.id, req.body ?? {}) }));

  /** Contract required by the evaluators. Disabled by setting ENABLE_EVAL_TOKEN=false in a real production setting. */
  app.post("/api/eval/token", limiter(300, 60_000), (req, res) => {
    if (process.env.ENABLE_EVAL_TOKEN === "false") throw new TwiggyError("DISABLED", "Eval tokens are disabled", 404);
    const { token, user } = auth.createEvalUser(req.body ?? {});
    res.status(201).json({ token, user_id: user.id, profile: { diet: user.diet, allergens: user.allergens, city: user.city, budget: user.budget } });
  });

  /* ── commerce REST (same domain layer the MCP tools use) ── */
  const num = (v: unknown) => (v === undefined || v === "" ? undefined : Number(v));
  const bool = (v: unknown) => (v === undefined ? undefined : v === "true" || v === "1");
  app.get("/api/restaurants", requireUser, (req, res) => {
    const q = req.query as Record<string, string>;
    res.json(commerce.searchRestaurants(req.user!, {
      query: q.q ?? q.query, cuisine: q.cuisine, veg_only: bool(q.veg), max_price: num(q.max_price), min_rating: num(q.min_rating),
      max_eta_minutes: num(q.max_eta), min_spice: num(q.min_spice), max_spice: num(q.max_spice), city: q.city,
      include_closed: bool(q.include_closed), limit: num(q.limit),
      exclude_allergens: q.exclude_allergens ? q.exclude_allergens.split(",") : undefined,
    }));
  });
  app.get("/api/restaurants/:id/menu", requireUser, (req, res) => res.json(commerce.getMenu(req.user!, String(req.params.id))));
  app.get("/api/cart", requireUser, (req, res) => res.json(commerce.viewCart(req.user!)));
  app.post("/api/cart/items", requireUser, (req, res) => res.json(commerce.addToCart(req.user!, req.body ?? {})));
  app.delete("/api/cart", requireUser, (req, res) => res.json(commerce.clearCart(req.user!)));
  app.post("/api/orders/preview", requireUser, (req, res) => res.json(commerce.previewOrder(req.user!, req.body ?? {})));
  app.post("/api/orders", requireUser, (req, res) => res.status(201).json(commerce.placeOrder(req.user!, req.body ?? {})));
  app.get("/api/orders", requireUser, (req, res) => res.json({ orders: commerce.listOrders(req.user!) }));
  app.get("/api/orders/:id", requireUser, (req, res) => res.json(commerce.trackOrder(req.user!, String(req.params.id))));
  app.post("/api/orders/:id/cancel", requireUser, (req, res) => res.json(commerce.cancelOrder(req.user!, String(req.params.id), req.body?.reason)));

  /* ── live events (SSE): cart + order updates for the logged-in user ── */
  app.get("/api/events", requireUser, (req, res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    const send = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    send({ type: "hello", orders: commerce.listOrders(req.user!) });
    const on = (e: unknown) => send(e);
    bus.on(req.user!.id, on);
    const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
    req.on("close", () => { clearInterval(ping); bus.off(req.user!.id, on); });
  });

  /* ── Genie chat (SSE) ── */
  app.post("/api/chat", requireUser, async (req, res) => {
    const message = String(req.body?.message ?? "").trim().slice(0, 2000);
    if (!message) throw new TwiggyError("BAD_REQUEST", "message is required");
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    const ac = new AbortController();
    res.on("close", () => ac.abort());
    const emit = (e: unknown) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(e)}\n\n`); };
    try {
      await genie.turn(req.user!, req.token!, message, emit, ac.signal, req.body?.language);
    } catch (e: any) {
      emit({ type: "error", message: e instanceof TwiggyError ? e.message : e.retryMessage ?? "Genie hit a problem. Please try again." });
      if (!(e instanceof TwiggyError)) console.error("[chat]", e);
    }
    res.end();
  });
  app.get("/api/chat/history", requireUser, (req, res) => res.json({ messages: genie.history(req.user!.id), preview: genie.resumePreview(req.user!), usuals: commerce.usuals(req.user!) }));
  app.delete("/api/chat", requireUser, (req, res) => { genie.reset(req.user!.id); res.json({ ok: true }); });

  /* ── MCP (Streamable HTTP, stateless, bearer auth per user) ── */
  app.post("/mcp", async (req, res) => {
    let user: User;
    try {
      user = auth.authenticate(bearer(req.headers.authorization));
    } catch {
      res.status(401).set("WWW-Authenticate", 'Bearer realm="twiggy"').json({ jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized: send 'Authorization: Bearer <token>'" }, id: null });
      return;
    }
    const server = createMcpServer(commerce, user);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => { void transport.close(); void server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error("[mcp]", e);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
    }
  });
  const notAllowed = (_req: Request, res: Response) =>
    res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. This server is stateless: use POST." }, id: null });
  app.get("/mcp", notAllowed);
  app.delete("/mcp", notAllowed);

  /* ── errors ── */
  app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "No such route" } }));
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof TwiggyError) return void res.status(err.status).json({ error: { code: err.code, message: err.message, hint: err.hint } });
    if (err?.type === "entity.too.large") return void res.status(413).json({error:{message:"Request too large."}});
    if (err?.type === "entity.parse.failed") return void res.status(400).json({ error: { code: "BAD_JSON", message: "Invalid JSON body" } });
    console.error("[http]", err);
    res.status(500).json({ error: { code: "INTERNAL", message: "Unexpected server error" } });
  });

  let timer: NodeJS.Timeout | undefined;
  if (opts.tick !== false) timer = setInterval(() => { try { commerce.tick(); } catch (e) { console.error("[sim]", e); } }, 1000);
  timer?.unref();

  return { app, db, auth, commerce, genie, stop: () => timer && clearInterval(timer) };
}
