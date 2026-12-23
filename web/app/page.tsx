"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { ChatIcon, type ChatIconName } from "./ChatIcon";
import { useVoice } from "./useVoice";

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
    signal: AbortSignal.timeout(15_000),
    method: method ?? (body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message ?? `Request failed (${r.status})`), { status: r.status });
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
      if (line) onEvent(JSON.parse(line.slice(5)));
    }
  }
}

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem("twiggy_token");
    if (!t) return setReady(true);
    api("/api/me", t).then((r) => { setToken(t); setUser(r.user); }).catch(e => { if (e.status === 401) localStorage.removeItem("twiggy_token"); else setFailed(true); }).finally(() => setReady(true));
  }, []);

  const onAuth = (t: string, u: User) => { localStorage.setItem("twiggy_token", t); setToken(t); setUser(u); };
  const logout = () => { localStorage.removeItem("twiggy_token"); setToken(null); setUser(null); };

  if (failed) return <main className="center"><div>Couldn’t reach Genie. <button className="ghost" onClick={() => location.reload()}>Retry</button></div></main>;
  if (!ready) return <main className="center"><div className="spinner" /></main>;
  if (!token || !user) return <AuthScreen onAuth={onAuth} />;
  return <Chat token={token} user={user} setUser={setUser} logout={logout} />;
}

/* ───────────────────────────── auth ───────────────────────────── */

function Brand() {
  return <strong className="brand">
    <picture style={{ display: "flex" }}>
      <source media="(prefers-reduced-motion: no-preference)" srcSet="/twiggy-animated.svg" />
      <img src="/twiggy.svg" width="40" height="40" alt="" />
    </picture>
    <span>Twiggy <em>Genie</em></span>
  </strong>
}

function Picker({ label, value, options, onChange, disabled, children }: {
  label: string; value: string; options: Record<string, string>; onChange: (v: string) => void;
  disabled?: boolean; children?: React.ReactNode;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = "pick-" + label.replaceAll(" ", "-");
  const keys = Object.keys(options);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const close = () => menu.current?.hidePopover();
  const choose = (key: string) => { onChange(key); close(); };
  const position = () => {
    const box = trigger.current!.getBoundingClientRect();
    const panel = menu.current!;
    const width = Math.min(innerWidth - 24, Math.max(168, box.width));
    const below = innerHeight - box.bottom;
    const up = below < keys.length * 42 + 24 && box.top > below;
    Object.assign(panel.style, {
      width: width + "px", left: Math.max(12, Math.min(box.left, innerWidth - width - 12)) + "px",
      top: up ? "auto" : box.bottom + 6 + "px", bottom: up ? innerHeight - box.top + 6 + "px" : "auto",
      maxHeight: Math.max(48, (up ? box.top : below) - 18) + "px"
    });
  };
  useEffect(() => {
    if (!open) return;
    if (disabled) close();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, disabled, keys.length]);
  useEffect(() => {
    if (open) menu.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);
  return <div className="picker">
    {children && <span className="fieldTitle">{label}</span>}
    <button ref={trigger} type="button" className="choice" role="combobox" aria-label={label}
      aria-expanded={open} aria-controls={id} aria-activedescendant={open ? id + active : undefined}
      disabled={disabled} popoverTarget={id} onBlur={close}
      onKeyDown={e => {
        if (open && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault(); choose(keys[active]); return;
        }
        const next = e.key === "ArrowDown" ? Math.min(keys.length - 1, active + 1)
          : e.key === "ArrowUp" ? Math.max(0, active - 1)
          : e.key === "Home" ? 0 : e.key === "End" ? keys.length - 1
          : e.key.length === 1 && !e.ctrlKey && !e.metaKey ? keys.findIndex(k => options[k].toLowerCase().startsWith(e.key.toLowerCase())) : -1;
        if (next < 0) return;
        e.preventDefault();
        if (!open) menu.current?.showPopover();
        if (open || !e.key.startsWith("Arrow")) setActive(next);
      }}>{children}{options[value]}</button>
    <div id={id} ref={menu} popover="auto" role="listbox" aria-label={label} className="pickMenu"
      onBeforeToggle={e => {
        if (e.newState === "open") { position(); setActive(keys.indexOf(value)); }
        setOpen(e.newState === "open");
      }} onMouseDown={e => e.preventDefault()}>
      {keys.map((k,i) => <div role="option" id={id+i} key={k} aria-selected={k === value}
        className={active === i ? "active" : ""} onMouseMove={() => setActive(i)} onClick={() => choose(k)}>
        {options[k]}{k === value && <span aria-hidden="true">✓</span>}
      </div>)}
    </div>
  </div>;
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
      <div className="places">
        <Picker label="City" value={f.city} options={Object.fromEntries(CITIES.map(c => [c,c]))} onChange={v => set("city",v)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        </Picker>
        <Picker label="Diet" value={f.diet} options={{veg:"Vegetarian",eggetarian:"Eggetarian",jain:"Jain",nonveg:"Non-veg"}} onChange={v => set("diet",v)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M3 3v6h3V3M4.5 9v12M21 21V3q-4 4-3 10h3"/></svg>
        </Picker>
      </div>
      <div className="budget">
        <label htmlFor="budget">Budget per order</label>
        <span className="amount"><span aria-hidden="true">₹</span><input id="budget" type="number" min={50} required value={f.budget || ""} onChange={(e) => set("budget", Number(e.target.value))} /></span>
        {[300, 500, 800].map(price => <button key={price} type="button" aria-pressed={f.budget === price} onClick={() => set("budget", price)}>₹{price}</button>)}
      </div>
      <div className="chips" role="group" aria-labelledby="avoid"><strong id="avoid">Allergens to avoid <small>Optional</small></strong>{ALLERGENS.map((a) => (
        <button type="button" key={a} aria-pressed={f.allergens.includes(a)} className="chip" onClick={() => toggleAllergen(a)}><span aria-hidden="true">{f.allergens.includes(a) ? "✓" : "+"}</span>{a.replace("_", " ")}</button>))}</div>
    </>
  );

  return (
    <main className="welcome">
      <section className="intro">
        <Brand />
        <h1>Tell me what<br/>you’re <em>craving.</em></h1>
        <p>Type or speak in English or Hinglish. I’ll find dishes that fit your diet and budget.</p>
        <div className="sampleRequest">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M2 10v4m5-8v12m5-15v18m5-14v10m5-7v4"/>
          </svg>
          “₹{f.budget >= 50 ? f.budget : 500} mein kuch spicy dikhao”
        </div>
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
        <button type="submit" className="primary" disabled={busy}>{busy ? "…" : mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Start ordering"} <span aria-hidden="true">→</span></button>
        {mode === "guest" && <small>No account needed · Orders are simulated</small>}
      </form>
    </main>
  );
}

function Chat({ token, user, setUser, logout }: { token: string; user: User; setUser: (u: User) => void; logout: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<Record<string, any>>({});
  const [usuals, setUsuals] = useState<{ restaurant: string }[]>([]);
  const [input, setInput] = useState("");
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [expires, setExpires] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [offline, setOffline] = useState(false);
  const [language, setLanguage] = useState("auto");
  const hi = language === "hinglish";
  const voice = useVoice(hi, setInput, API, token);
  const locked = busy || !loaded || voice.listening;
  const latest = [...msgs].reverse().find(m => m.role === "assistant" && !m.streaming && m.text)?.text;
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(() => setExpires(""), Math.max(0, Date.parse(expires) - Date.now()));
    return () => clearTimeout(timer);
  }, [expires]);
  const idRef = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const lastStatus = useRef<Record<string, string>>({});

  const upsertOrder = useCallback((o: any, announce: boolean) => {
    const prev = lastStatus.current[o.order_id];
    if (prev && prev !== o.status && (prev === "CANCELLED" || prev === "DELIVERED" ||
        (o.status !== "CANCELLED" && STAGES.indexOf(o.status) < STAGES.indexOf(prev as typeof STAGES[number])))) return;
    setOrders((p) => ({ ...p, [o.order_id]: o }));
    lastStatus.current[o.order_id] = o.status;
    if (announce && prev && prev !== o.status) {
      const icon: Record<string, string> = { ACCEPTED: "✓", PREPARING: "👨‍🍳", OUT_FOR_DELIVERY: "🛵", DELIVERED: "🎉", CANCELLED: "✖️" };
      setMsgs((m) => [...m, { id: idRef.current++, role: "event", text: `${icon[o.status] ?? "•"} ${o.restaurant.name}: order ${STAGE_LABEL[o.status].toLowerCase()}${o.status === "OUT_FOR_DELIVERY" ? ` · ~${o.eta_remaining_minutes} min left` : ""}`, tools: [] }]);
    }
  }, []);

  useEffect(() => {
    let stale = false;
    setLoadFailed(false);
    Promise.all([api("/api/chat/history", token), api("/api/cart", token), api("/api/orders", token)])
      .then(([h, c, o]) => {
        if (stale) return;
        const history: Msg[] = h.messages.map((m: Msg) => ({ ...m, id: idRef.current++, tools: [] }));
        if (h.preview && Date.parse(h.preview.expires_at) > Date.now()) {
          history.push({ id: idRef.current++, role: "assistant", text: "", tools: [], preview: h.preview });
          setExpires(h.preview.expires_at);
        }
        setMsgs(history);
        setUsuals(h.usuals ?? []);
        setCart(c);
        for (const ord of o.orders) upsertOrder(ord, false);
        setLoaded(true);
      }).catch(() => { if (!stale) setLoadFailed(true); });
    return () => { stale = true; };
  }, [token, retry, upsertOrder]);

  // The hello snapshot catches changes that occurred while the stream was disconnected.
  useEffect(() => {
    if (!loaded) return;
    const ac = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let delay = 1000;
    async function connect() {
      try {
        const res = await fetch(API + "/api/events", { headers: { authorization: `Bearer ${token}` }, signal: ac.signal });
        if (!res.ok || !res.body) throw new Error("Updates unavailable");
        await readSSE(res, e => {
          if (ac.signal.aborted) return;
          setOffline(false);
          if (e.type === "hello") for (const order of e.orders ?? []) upsertOrder(order, true);
          if (e.type === "order_update") { delay = 1000; upsertOrder(e.order, true); }
        });
      } catch { /* Retry below unless the component unmounted. */ }
      if (!ac.signal.aborted) {
        setOffline(true);
        timer = setTimeout(connect, delay);
        delay = Math.min(30000, delay * 2);
      }
    }
    void connect();
    return () => { clearTimeout(timer); ac.abort(); };
  }, [loaded, token, upsertOrder]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [msgs]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || locked || request.current) return;
    voice.silence();
    voice.setNotice("");
    const ac = new AbortController();
    request.current = ac;
    setBusy(true); setInput(""); setExpires("");
    const userId = idRef.current++;
    const replyId = idRef.current++;
    const patch = (fn: (m: Msg) => Msg) => setMsgs(all => all.map(m => m.id === replyId ? fn(m) : m));
    setMsgs(m => [...m, { id: userId, role: "user", text: t, tools: [] }, { id: replyId, role: "assistant", text: "", tools: [], streaming: true }]);
    let complete = false;
    let started = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => ac.abort(), 90000);
    };
    watch();
    try {
      const res = await fetch(API + "/api/chat", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: t, language }), signal: ac.signal,
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error?.message ?? "Chat failed");
      let failure = "";
      await readSSE(res, e => {
        watch();
        switch (e.type) {
          case "text": patch(m => ({ ...m, text: m.text + e.delta })); break;
          case "tool_call": started = true; patch(m => ({ ...m, tools: [...m.tools, { id: e.id, name: e.name, args: e.args }] })); break;
          case "tool_result": patch(m => ({ ...m, tools: m.tools.map(x => x.id === e.id ? { ...x, ok: e.ok, summary: e.summary, result: e.result } : x) })); break;
          case "cart": setCart(e.cart); break;
          case "preview": patch(m => ({ ...m, preview: e.preview })); break;
          case "order": patch(m => ({ ...m, order: e.order })); upsertOrder(e.order, false); break;
          case "error": failure = e.message; break;
          case "done": complete = true; setExpires(e.previewExpires ?? ""); break;
        }
      });
      if (!complete) throw new Error(failure || (hi ? "Connection toot gaya." : "The reply was interrupted."));
    } catch (e: any) {
      // Never automatically replay a message that may have changed the cart or placed an order.
      const note = hi ? "Cart aur orders check karke hi dobara bhejein." : "Check your cart and orders before resending.";
      patch(m => ({ ...m, text: [m.text, `⚠ ${e.message} ${note}`].filter(Boolean).join("\n\n"),
        tools: m.tools.map(x => x.ok === undefined ? { ...x, ok: false, summary: "Interrupted" } : x) }));
      if (!started) setInput(t);
      api("/api/cart", token).then(setCart).catch(() => {});
      api("/api/orders", token).then(r => r.orders.forEach((o: any) => upsertOrder(o, false))).catch(() => {});
    } finally {
      clearTimeout(timeout);
      request.current = null;
      patch(m => ({ ...m, streaming: false }));
      setBusy(false);
    }
  }

  async function reset() {
    voice.silence();
    setBusy(true);
    try {
      await api("/api/chat", token, undefined, "DELETE");
      setMsgs([]); setExpires(""); setInput("");
      await api("/api/cart", token, undefined, "DELETE");
      setCart(null); voice.setNotice("");
    } catch { voice.setNotice("Couldn’t finish resetting. Check your cart and try again."); }
    finally { setBusy(false); }
  }
  const cancel = async (id: string) => { try { await api(`/api/orders/${id}/cancel`, token, {}); } catch (e: any) { setMsgs((m) => [...m, { id: idRef.current++, role: "event", text: `⚠ ${e.message}`, tools: [] }]); } };

  const hour = Number(new Date().toLocaleString("en-GB", { hour:"2-digit", hourCycle:"h23", timeZone:"Asia/Kolkata" }));
  const meal = hour < 5 || hour >= 18 ? "dinner" : hour < 11 ? "breakfast" : hour < 15 ? "lunch" : "tea";
  const suggestions = useMemo(() => {
    const spicy = inr(Math.min(user.budget, 300));
    const sweet = inr(Math.min(user.budget, 150));
    const s: {icon: ChatIconName; text: string}[] = [
      { icon:"spicy", text:hi ? `${spicy} mein kuch teekha, 30 minute mein` : `Something spicy under ${spicy} in 30 minutes` },
      { icon:"lunch", text:hi ? "Kuch halka dikhao" : "I’m in the mood for something light" },
      { icon:"dessert", text:hi ? `${sweet} tak kuch meetha` : `Something sweet for ${sweet} or less` },
    ];
    if (usuals[0]) s.unshift({icon:"usual", text:`My usual from ${usuals[0].restaurant}`});
    return s;
  }, [usuals, hi, user.budget]);
  const orderList = Object.values(orders).sort((a: any, b: any) => (a.placed_at < b.placed_at ? 1 : -1));

  return (
    <div className="shell">
      <header>
        <Brand />
        <span className="muted profile">{user.city} · {user.diet} · {inr(user.budget)} budget</span>
        <span className="grow" />
        <button className="ghost" disabled={locked} onClick={reset}>+ New chat</button>
        <button className="ghost" onClick={logout}>Log out</button>
      </header>

      <section className="chat">
        <div className="scroll">
          {loadFailed && <div role="alert">Couldn’t load chat. <button className="ghost" onClick={() => setRetry(n => n + 1)}>Retry</button></div>}
          {!loaded && !loadFailed && <div role="status">Loading chat…</div>}
          {loaded && msgs.length === 0 && (
            <div className="empty">
              <div className="banner"><h2>{hi ? <>Aaj kya <em>khayenge?</em></> : <>What’s for <em>{meal}?</em></>}</h2>
              <p>{hi ? `${user.city} mein ${inr(user.budget)} tak kya dhoondhein?` : `I’ll look around ${user.city} and keep it under ${inr(user.budget)}.`}</p></div>
              <h3>{hi ? "Kuch ideas" : "A few ideas"}</h3>
              <div className="chips">{suggestions.map(({icon,text}) => <button key={icon} disabled={locked} className="chip" onClick={() => send(text)}><ChatIcon name={icon}/>{text}<span aria-hidden="true">→</span></button>)}</div>
            </div>
          )}
          {msgs.map((m) => <Bubble key={m.id} m={m} />)}
          <div ref={endRef} />
        </div>
        {expires && !locked && (
          <div className="quick">
            <button className="primary" onClick={() => send(hi ? "haan" : "yes")}>{hi ? "Haan, order karo" : "Yes, place it"}</button>
            <button className="ghost" onClick={() => setInput(hi ? "Isko " : "Make it ")}>{hi ? "Badalna hai" : "Change something"}</button>
          </div>
        )}
        {offline && <div className="notice" role="status">Reconnecting to order updates…</div>}
        <form className="chatDock" onSubmit={e => { e.preventDefault(); if (!locked) void send(input); }}>
          <textarea ref={messageField} rows={1} value={input} onChange={e => { voice.setNotice(""); setInput(e.target.value); }}
            aria-label="Message Genie" placeholder={hi ? "Aaj kya khaana hai?" : "What are you craving?"} disabled={locked}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (input.trim()) e.currentTarget.form?.requestSubmit();
              }
            }} />
          {(voice.listening || voice.notice) && <div className="notice" role="status">
            {voice.processing ? "Transcribing…" : voice.cloud ? "Recording for Groq · Tap stop to transcribe (20s max)" : voice.listening ? (hi ? "Sun raha hoon…" : "Listening…") : voice.notice}
          </div>}
          <div className="speech">
            <Picker label="Chat language" value={language} disabled={locked}
              options={{auto:"Auto",english:"English",hinglish:"Hinglish"}}
              onChange={v => { voice.silence(); setLanguage(v); }} />
            <button type="button" className="ghost" disabled={locked} onClick={() => voice.record(input)}
              aria-label="Record up to 20 seconds for transcription by Groq"
              title="Send up to 20 seconds of recorded audio to Groq for transcription"><ChatIcon name="voice"/></button>
            {voice.canSpeak && latest && <button type="button" className="ghost readReply" disabled={locked} onClick={() => voice.read(latest)}
              aria-label={voice.speaking ? "Stop audio" : hi ? "Jawab suno" : "Read aloud"} title={voice.speaking ? "Stop audio" : hi ? "Jawab suno" : "Read aloud"}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {voice.speaking ? <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/> : <path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12"/>}
              </svg>
            </button>}
            <div className="sendActions">
              <button type="button" className="mic" disabled={busy || !loaded} aria-pressed={voice.listening}
                aria-label={voice.listening ? "Stop listening" : "Dictate message"} title="Dictate a message for review"
                onClick={() => voice.dictate(input)}>
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  {voice.listening ? <rect fill="currentColor" x="6" y="6" width="12" height="12" rx="2"/> :
                    <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></>}
                </svg>
              </button>
              <button type="submit" className="primary" aria-label={hi ? "Bhejo" : "Send"} title={hi ? "Bhejo" : "Send"} disabled={locked || !input.trim()}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 20V4m-7 7 7-7 7 7"/>
                </svg>
              </button>
              </div>
            </div>
        </form>
      </section>

      <aside aria-label="Cart and orders">
        <div className="panel">
          <h3><ChatIcon name="cart"/>Your cart
            {!!cart?.items?.length && !!cart.item_count && <small>{cart.item_count} {cart.item_count === 1 ? "item" : "items"}</small>}
          </h3>
          {!cart?.items?.length ? <div className="emptyCart">
            <img src="/empty-cart.svg" width="204" height="136" alt=""/>
            <strong>{hi ? "Cart khaali hai" : "Your cart is empty"}</strong>
            <p>{hi ? "Genie se apne budget mein dishes poochho." : "Ask Genie for dishes within your budget in " + user.city + "."}</p>
            <button className="primary" disabled={locked} onClick={() => {
              if (!input.trim()) setInput(hi ? `${inr(user.budget)} ke andar kuch dishes dikhao` : `Show me dishes under ${inr(user.budget)}`);
              messageField.current?.focus();
            }}>{input.trim() ? (hi ? "Chat par jao" : "Continue in chat") : (hi ? "Genie se poochho" : "Ask Genie")} <span aria-hidden="true">→</span></button>
          </div> : (
            <>
              <div className="cartRestaurant"><b>{cart.restaurant?.name}</b><span>~{cart.eta_minutes} min</span></div>
              {cart.items.map((i: any) => (
                <div className="line cartDish" key={i.dish_id}><span><b>{i.quantity} ×</b> {i.name}</span><span>{inr(i.line_total)}</span></div>
              ))}
              <div className="line deliveryFee"><span>Delivery fee</span><span>{cart.delivery_fee ? inr(cart.delivery_fee) : "Free"}</span></div>
              <div className="line total"><span>Total</span><span className={cart.within_budget ? "" : "over"}>{inr(cart.total)}</span></div>
              {!cart.within_budget && <p className="over">{inr(cart.total - cart.budget)} over budget</p>}
            </>
          )}
        </div>
        <div className="panel">
          <h3><ChatIcon name="orders"/>Orders</h3>
          {!orderList.length && <p className="muted">Track your delivery here after checkout.</p>}
          {orderList.map((o: any) => <OrderCard key={o.order_id} o={o} onCancel={() => cancel(o.order_id)} />)}
        </div>
        <div className="chatPrefs">
          <div className="customer">{user.name === "Eval user" ? "Guest" : user.name}</div>
          <div className="line"><span>Diet</span><b>{({veg:"Vegetarian", nonveg:"Non-veg", eggetarian:"Eggetarian", jain:"Jain"} as Record<string,string>)[user.diet] ?? user.diet}</b></div>
          <div className="line"><span>Budget</span><b>{inr(user.budget)}</b></div>
          <div className="line"><span>Allergens</span><b>{user.allergens.map(a => a.replace("_"," ")).join(", ") || "None selected"}</b></div>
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
      {m.role === "assistant" && !m.streaming && <strong className="sender"><img src="/twiggy.svg" alt="" width="24" height="24"/>Genie</strong>}
      {m.tools.length > 0 && <div className="trace">{m.tools.map((t) => <ToolChip key={t.id} t={t} />)}</div>}
      {m.text && <div className="bubble">{renderText(m.text)}{m.streaming && <span className="caret" />}</div>}
      {m.streaming && !m.text && !m.preview && !m.order && (
        <div className="thinking" role="status">Genie is thinking…</div>
      )}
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
