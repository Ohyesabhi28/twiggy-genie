"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";
const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
const STAGE_LABEL: Record<string, string> = { PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing", OUT_FOR_DELIVERY: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

interface User { id: string; name: string; city: string; address: string; diet: string; allergens: string[]; budget: number }
interface ToolRun { id: string; name: string; args: unknown; ok?: boolean; summary?: string; result?: unknown }
interface Msg { id: number; role: "user" | "assistant" | "event"; text: string; tools: ToolRun[]; preview?: any; order?: any; streaming?: boolean }

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

async function api(path: string, token?: string, body?: unknown, method?: string) {
  const r = await fetch(API + path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `Request failed (${r.status})`);
  return j;
}

/** Reads a text/event-stream response (fetch, so we can send the bearer header). */
async function readSSE(res: Response, onEvent: (e: any) => void) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data:"));
      if (line) { try { onEvent(JSON.parse(line.slice(5))); } catch { /* ignore */ } }
    }
  }
}

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem("twiggy_token");
    if (!t) return setReady(true);
    api("/api/me", t).then((r) => { setToken(t); setUser(r.user); }).catch(() => localStorage.removeItem("twiggy_token")).finally(() => setReady(true));
  }, []);

  const onAuth = (t: string, u: User) => { localStorage.setItem("twiggy_token", t); setToken(t); setUser(u); };
  const logout = () => { localStorage.removeItem("twiggy_token"); setToken(null); setUser(null); };

  if (!ready) return <main className="center"><div className="spinner" /></main>;
  if (!token || !user) return <AuthScreen onAuth={onAuth} />;
  return <Chat token={token} user={user} setUser={setUser} logout={logout} />;
}

/* ───────────────────────────── auth ───────────────────────────── */

function Brand() {
  return <strong className="brand">
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="11" fill="#67378d"/>
      <path fill="white" d="M6 19h24a12 12 0 0 1-24 0M16 4q1 7 7 8-6 1-7 6-1-5-7-6 6-1 7-8M26 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
    </svg>
    <span>Twiggy <em>Genie</em></span>
  </strong>
}

function AuthScreen({ onAuth }: { onAuth: (t: string, u: User) => void }) {
  const [mode, setMode] = useState<"guest" | "login" | "signup">("guest");
  const [f, setF] = useState({ email: "", password: "", name: "", city: "Bengaluru", diet: "veg", allergens: [] as string[], budget: 500, address: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const toggleAllergen = (a: string) => set("allergens", f.allergens.includes(a) ? f.allergens.filter((x) => x !== a) : [...f.allergens, a]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = mode === "login"
        ? await api("/api/auth/login", undefined, { email: f.email, password: f.password })
        : mode === "signup"
          ? await api("/api/auth/signup", undefined, f)
          : await api("/api/eval/token", undefined, { diet: f.diet, allergens: f.allergens, city: f.city, budget: f.budget });
      if (mode === "guest") { const me = await api("/api/me", r.token); onAuth(r.token, me.user); } else onAuth(r.token, r.user);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const profile = (
    <>
      <div className="row">
        <label>City<select value={f.city} onChange={(e) => set("city", e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Diet<select value={f.diet} onChange={(e) => set("diet", e.target.value)}>
          <option value="veg">Vegetarian</option><option value="eggetarian">Eggetarian</option><option value="jain">Jain</option><option value="nonveg">Non-veg</option></select></label>
        <label>Budget (₹)<input type="number" min={50} value={f.budget} onChange={(e) => set("budget", Number(e.target.value))} /></label>
      </div>
      <div className="chips"><strong>Allergens to avoid <small>(optional)</small></strong>{ALLERGENS.map((a) => (
        <button type="button" key={a} aria-pressed={f.allergens.includes(a)} className={`chip ${f.allergens.includes(a) ? "on" : ""}`} onClick={() => toggleAllergen(a)}>{f.allergens.includes(a) && "✓ "}{a.replace("_", " ")}</button>))}</div>
    </>
  );

  return (
    <main className="welcome">
      <section className="intro">
        <Brand />
        <h1>Tell me what<br/>you’re <em>craving.</em></h1>
        <p>I’ll find dishes that fit your diet and budget. You get the final say before I order.</p>
      </section>
      <form className="auth" onSubmit={submit}>
        <h2>{mode === "guest" ? "Your food preferences" : mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <div className="tabs">
          {(["guest", "login", "signup"] as const).map((m) => <button type="button" key={m} aria-pressed={mode === m} className={mode === m ? "on" : ""} onClick={() => { setMode(m); setErr(""); }}>{m === "guest" ? "Quick demo" : m === "login" ? "Log in" : "Sign up"}</button>)}
        </div>
        {mode !== "guest" && <>
          {mode === "signup" && <label>Name<input value={f.name} onChange={(e) => set("name", e.target.value)} required /></label>}
          <label>Email<input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required /></label>
          <label>Password<input type="password" minLength={8} value={f.password} onChange={(e) => set("password", e.target.value)} required /></label>
        </>}
        {mode !== "login" && profile}
        {mode === "signup" && <label>Delivery address<input value={f.address} placeholder={`Home, ${f.city}`} onChange={(e) => set("address", e.target.value)} /></label>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="primary" disabled={busy}>{busy ? "…" : mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Start ordering"} <span aria-hidden="true">→</span></button>
        {mode === "guest" && <small>No account needed for the demo</small>}
      </form>
    </main>
  );
}

/* ───────────────────────────── chat ───────────────────────────── */

function Chat({ token, user, setUser, logout }: { token: string; user: User; setUser: (u: User) => void; logout: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<Record<string, any>>({});
  const [usuals, setUsuals] = useState<{ restaurant: string }[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [awaitingYes, setAwaitingYes] = useState(false);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const lastStatus = useRef<Record<string, string>>({});

  const upsertOrder = useCallback((o: any, announce: boolean) => {
    setOrders((p) => ({ ...p, [o.order_id]: o }));
    const prev = lastStatus.current[o.order_id];
    lastStatus.current[o.order_id] = o.status;
    if (announce && prev && prev !== o.status) {
      const icon: Record<string, string> = { ACCEPTED: "✓", PREPARING: "👨‍🍳", OUT_FOR_DELIVERY: "🛵", DELIVERED: "🎉", CANCELLED: "✖️" };
      setMsgs((m) => [...m, { id: idRef.current++, role: "event", text: `${icon[o.status] ?? "•"} ${o.restaurant.name}: order ${STAGE_LABEL[o.status].toLowerCase()}${o.status === "OUT_FOR_DELIVERY" ? ` · ~${o.eta_remaining_minutes} min left` : ""}`, tools: [] }]);
    }
  }, []);

  // initial load: history, cart, orders, usuals
  useEffect(() => {
    (async () => {
      const [h, c, o] = await Promise.all([api("/api/chat/history", token), api("/api/cart", token), api("/api/orders", token)]);
      setMsgs(h.messages.map((m: any) => ({ id: idRef.current++, role: m.role, text: m.text, tools: [] })));
      setUsuals(h.usuals ?? []); setCart(c);
      for (const ord of o.orders) { lastStatus.current[ord.order_id] = ord.status; }
      setOrders(Object.fromEntries(o.orders.map((x: any) => [x.order_id, x])));
    })().catch(() => {});
  }, [token]);

  // G3: live order updates pushed over SSE
  useEffect(() => {
    const ac = new AbortController();
    (async () => {
      try {
        const res = await fetch(API + "/api/events", { headers: { authorization: `Bearer ${token}` }, signal: ac.signal });
        await readSSE(res, (e) => { if (e.type === "order_update") upsertOrder(e.order, true); });
      } catch { /* aborted or offline */ }
    })();
    return () => ac.abort();
  }, [token, upsertOrder]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);

  const patchLast = (fn: (m: Msg) => Msg) => setMsgs((all) => { const c = [...all]; const i = c.length - 1; c[i] = fn(c[i]); return c; });

  const send = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setInput(""); setAwaitingYes(false);
    setMsgs((m) => [...m, { id: idRef.current++, role: "user", text: t, tools: [] }, { id: idRef.current++, role: "assistant", text: "", tools: [], streaming: true }]);
    try {
      const res = await fetch(API + "/api/chat", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ message: t }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error?.message ?? "Chat failed");
      await readSSE(res, (e) => {
        switch (e.type) {
          case "text": patchLast((m) => ({ ...m, text: m.text + e.delta })); break;
          case "tool_call": patchLast((m) => ({ ...m, tools: [...m.tools, { id: e.id, name: e.name, args: e.args }] })); break;
          case "tool_result": patchLast((m) => ({ ...m, tools: m.tools.map((x) => (x.id === e.id ? { ...x, ok: e.ok, summary: e.summary, result: e.result } : x)) })); break;
          case "cart": setCart(e.cart); break;
          case "preview": patchLast((m) => ({ ...m, preview: e.preview })); setAwaitingYes(true); break;
          case "order": patchLast((m) => ({ ...m, order: e.order })); upsertOrder(e.order, false); setAwaitingYes(false); break;
          case "error": patchLast((m) => ({ ...m, text: (m.text ? m.text + "\n\n" : "") + `⚠ ${e.message}` })); break;
        }
      });
    } catch (e: any) {
      patchLast((m) => ({ ...m, text: `⚠ ${e.message}` }));
    } finally {
      patchLast((m) => ({ ...m, streaming: false }));
      setBusy(false);
    }
  }, [busy, token, upsertOrder]);

  const reset = async () => { await api("/api/chat", token, undefined, "DELETE"); await api("/api/cart", token, undefined, "DELETE"); setMsgs([]); setCart(null); setAwaitingYes(false); api("/api/cart", token).then(setCart); };
  const cancel = async (id: string) => { try { await api(`/api/orders/${id}/cancel`, token, {}); } catch (e: any) { setMsgs((m) => [...m, { id: idRef.current++, role: "event", text: `⚠ ${e.message}`, tools: [] }]); } };

  const suggestions = useMemo(() => {
    const s = ["Order something spicy under ₹300 that arrives in 30 minutes", "Get me a light lunch", "A dessert under ₹150"];
    if (usuals[0]) s.unshift(`My usual from ${usuals[0].restaurant}`);
    return s;
  }, [usuals]);
  const orderList = Object.values(orders).sort((a: any, b: any) => (a.placed_at < b.placed_at ? 1 : -1));

  return (
    <div className="shell">
      <header>
        <Brand />
        <span className="muted profile">{user.name} · {user.city} · {user.diet} · {user.allergens.length ? `avoids ${user.allergens.join(", ")}` : "no allergens"} · budget {inr(user.budget)}</span>
        <span className="grow" />
        <button className="ghost" disabled={busy} onClick={reset}>+ New chat</button>
        <button className="ghost" onClick={logout}>Log out</button>
      </header>

      <section className="chat">
        <div className="scroll">
          {msgs.length === 0 && (
            <div className="empty">
              <div className="banner"><h2>What are we eating?</h2>
              <p className="muted">Tell me what sounds good. I’ll show you the order before you confirm.</p></div>
              <div className="chips">{suggestions.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}<span aria-hidden="true">↗</span></button>)}</div>
            </div>
          )}
          {msgs.map((m) => <Bubble key={m.id} m={m} />)}
          <div ref={endRef} />
        </div>
        {awaitingYes && !busy && (
          <div className="quick">
            <button className="primary" onClick={() => send("yes")}>Yes, place it</button>
            <button className="ghost" onClick={() => setInput("Make it ")}>Change something</button>
          </div>
        )}
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} aria-label="Message Genie" placeholder="Tell Genie what you want…" disabled={busy} />
          <button className="primary" disabled={busy || !input.trim()}>{busy ? "…" : "Send"}</button>
        </form>
      </section>

      <aside>
        <div className="panel">
          <h3>Your cart {cart?.restaurant && <span className="muted">· {cart.restaurant.name}</span>}</h3>
          {!cart?.items?.length ? <p className="muted">Ask Genie to add a dish and it’ll appear here.</p> : (
            <>
              {cart.items.map((i: any) => (
                <div className="line" key={i.dish_id}><span>{i.quantity}× {i.name}</span><span>{inr(i.line_total)}</span></div>
              ))}
              <div className="line total"><span>Total</span><span className={cart.within_budget ? "" : "over"}>{inr(cart.total)}</span></div>
              <p className="muted small">ETA ~{cart.eta_minutes} min {cart.within_budget ? "" : `· over your ${inr(cart.budget)} budget`}</p>
            </>
          )}
        </div>
        <div className="panel">
          <h3>Orders</h3>
          {!orderList.length && <p className="muted">Track your orders here once you confirm.</p>}
          {orderList.map((o: any) => <OrderCard key={o.order_id} o={o} onCancel={() => cancel(o.order_id)} />)}
        </div>
      </aside>
    </div>
  );
}

function OrderCard({ o, onCancel }: { o: any; onCancel: () => void }) {
  const idx = STAGES.indexOf(o.status);
  return (
    <div className="order">
      <div className="line"><b>{o.restaurant.name}</b><span>{inr(o.total)}</span></div>
      <div className="muted small">{o.items.map((i: any) => `${i.quantity}× ${i.name}`).join(", ")}</div>
      {o.status === "CANCELLED" ? <div className="badge bad">Cancelled</div> : (
        <div className="stepper">{STAGES.map((s, i) => <div key={s} className={`step ${i <= idx ? "done" : ""} ${i === idx ? "now" : ""}`}><i /><span>{STAGE_LABEL[s]}</span></div>)}</div>
      )}
      <div className="line small muted"><span>{o.status === "DELIVERED" ? "Delivered" : o.status === "CANCELLED" ? "" : `~${o.eta_remaining_minutes} min left`}</span>{o.cancellable && <button className="link" onClick={onCancel}>Cancel</button>}</div>
    </div>
  );
}

function Bubble({ m }: { m: Msg }) {
  if (m.role === "event") return <div className="event">{m.text}</div>;
  return (
    <div className={`msg ${m.role}`}>
      {m.tools.length > 0 && <div className="trace">{m.tools.map((t) => <ToolChip key={t.id} t={t} />)}</div>}
      {m.text && <div className="bubble">{renderText(m.text)}{m.streaming && <span className="caret" />}</div>}
      {!m.text && m.streaming && <div className="bubble"><span className="dots"><i /><i /><i /></span></div>}
      {m.preview && <PreviewCard p={m.preview} />}
      {m.order && <div className="ok">✓ Order placed · {m.order.order_id} · ETA {m.order.eta_minutes} min</div>}
    </div>
  );
}

const renderText = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>));

function ToolChip({ t }: { t: ToolRun }) {
  const [open, setOpen] = useState(false);
  const state = t.ok === undefined ? "run" : t.ok ? "ok" : "bad";
  return (
    <div className={`tool ${state}`}>
      <button onClick={() => setOpen(!open)}>
        <code>{t.name}</code>
        <span>{state === "run" ? "running…" : t.summary}</span>
      </button>
      {open && <pre>{JSON.stringify({ args: t.args, result: t.result }, null, 2).slice(0, 2500)}</pre>}
    </div>
  );
}

function PreviewCard({ p }: { p: any }) {
  return (
    <div className="preview">
      <div className="ph"><b>Order preview</b><span className="muted small">{p.restaurant.name}</span></div>
      {p.items.map((i: any) => <div className="line" key={i.dish_id}><span>{i.quantity}× {i.name}</span><span>{inr(i.line_total)}</span></div>)}
      <div className="line total"><span>Total</span><span>{inr(p.total)}</span></div>
      <div className="muted small">~{p.eta_minutes} min · to {p.deliver_to}</div>
      {p.warnings?.filter((w: any) => w.code !== "OUT_OF_CITY").map((w: any) => <div className="warn" key={w.code}>⚠ {w.message}</div>)}
    </div>
  );
}
