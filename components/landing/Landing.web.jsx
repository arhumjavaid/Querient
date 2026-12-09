import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { SERVICE_URL } from "../../lib/serviceUrl";
import { supabase } from "../../lib/supabase";
import "./landing.css";

// The public landing page at / (web). Plain DOM and CSS (landing.css): React Native views can't do the motion.
// Every chat on this page is pre-written demo content for made-up businesses; nothing calls the AI.

const EMAIL = "braxeno.ai@gmail.com";
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });

export default function Landing() {
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const page = useRef(null);
  useEffect(() => {
    document.title = "Querient: the AI chat agent for your website";
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => {});
    return () => { document.title = "Querient"; };
  }, []);
  // Same-app links: client-side navigation, but still real <a href>s (new tab, keyboard, crawlers).
  const go = (path) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    router.push(path);
  };
  const jump = (id) => (e) => {
    e.preventDefault();
    scrollToId(id);
  };

  return (
    <div className="lp" ref={page}>
      <a className="lp-skip" href="#demo" onClick={jump("demo")}>Skip to the demo</a>
      <Nav page={page} signedIn={signedIn} go={go} jump={jump} />
      <main>
        <Hero go={go} jump={jump} />
        <Demo />
        <Features />
        <Steps page={page} go={go} />
        <Stores />
        <Contact />
      </main>
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-row">
          <Wordmark />
          <p>Querient is made by Braxeno. <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
          <p>© {new Date().getFullYear()} Braxeno</p>
        </div>
      </footer>
    </div>
  );
}

/* ---------- Brand ---------- */

function Mark({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="13 19 74 74" aria-hidden="true">
      <path d="M33 37C33 19 67 19 67 37" fill="none" stroke="#0F766E" strokeWidth="5" strokeLinecap="round" />
      <path d="M26 36h48a8 8 0 0 1 8 8l2 40a8 8 0 0 1-8 8H24a8 8 0 0 1-8-8l2-40a8 8 0 0 1 8-8z" fill="#1F928D" />
      <path d="M26 36h14L17 59l1-15a8 8 0 0 1 8-8z" fill="#0F766E" />
      <path d="M36 52h28a7 7 0 0 1 7 7v10a7 7 0 0 1-7 7H42l-8 7v-7.5a7 7 0 0 1-5-6.5V59a7 7 0 0 1 7-7z" fill="#fff" />
      {[37, 47, 57].map((x) => <rect key={x} x={x} y="61" width="6" height="6" fill="#B47C3A" />)}
    </svg>
  );
}

function Wordmark() {
  return (
    <span className="lp-wordmark">
      <Mark />
      <span aria-label="Querient">quer<span className="lp-i">ı</span>ent</span>
    </span>
  );
}

// Primary buttons lean a little toward the pointer.
function useMagnet() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !window.matchMedia("(pointer: fine)").matches) return;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28}px)`;
    };
    const leave = () => { el.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, []);
  return ref;
}

/* ---------- Nav ---------- */

const NAV = [["demo", "Product"], ["features", "Features"], ["how", "How it works"], ["contact", "Contact"]];

function Nav({ page, signedIn, go, jump }) {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = page.current;
    const onScroll = () => setSolid(el.scrollTop > window.innerHeight * 0.75);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [page]);
  const pick = (id) => (e) => { setOpen(false); jump(id)(e); };
  return (
    <header className={`lp-nav${solid ? " is-solid" : ""}${open ? " is-open" : ""}`}>
      <div className="lp-wrap lp-nav-row">
        <a href="/" onClick={pick("top")} className="lp-nav-brand" aria-label="Querient home"><Wordmark /></a>
        <button className="lp-menu" aria-expanded={open} aria-controls="lp-links" onClick={() => setOpen(!open)}>
          <span className="lp-menu-bars" aria-hidden="true" />{open ? "Close" : "Menu"}
        </button>
        <nav id="lp-links" className="lp-links" aria-label="Main">
          {NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={pick(id)}>{label}</a>)}
          {signedIn
            ? <a className="lp-btn lp-btn-small" href="/home" onClick={go("/home")}>Open dashboard</a>
            : <>
                <a href="/auth/login" onClick={go("/auth/login")}>Sign in</a>
                <a className="lp-btn lp-btn-small" href="/auth/signup" onClick={go("/auth/signup")}>Get started</a>
              </>}
        </nav>
      </div>
    </header>
  );
}

/* ---------- Hero ---------- */

// The hero plays one business per loop, then moves to the next. Chats are [kind, text];
// "tool" rows are what Querient checked. Receipt rows are [time, question, result].
const HERO_SCENES = [
  {
    store: 0,
    chat: [
      ["user", "Do you see patients on Saturdays?"],
      ["tool", "Reading the clinic's opening hours"],
      ["ai", "Yes, from 9am to 1pm. You can book from the Appointments page."],
      ["user", "My crown came loose. Can someone call me? 555 0142"],
      ["tool", "Opening a ticket for the front desk"],
      ["ai", "I'm sorry. Ticket #2031 is with the team, and they'll call you first thing."],
    ],
    night: [["01:52", "Saturday hours", "Answered"], ["02:40", "Whitening price", "Answered"], ["05:12", "Loose crown", "Ticket #2031"], ["06:05", "Insurance accepted?", "Answered"]],
  },
  {
    store: 1,
    chat: [
      ["user", "Do you have a datasheet for the HX-40?"],
      ["tool", "Searching Halden's uploaded datasheets"],
      ["ai", "Yes. It's rated 40 m³/h at 6 bar, and the full datasheet is on the HX-40 product page."],
      ["user", "I need 20 units by March. Can sales call me? 555 0177"],
      ["tool", "Opening a ticket for the sales team"],
      ["ai", "Ticket #3012 is with sales, and they'll call you in the morning."],
    ],
    night: [["00:48", "HX-40 flow rate", "Answered"], ["01:30", "Distributor in Texas", "Answered"], ["03:16", "Quote, 20 units", "Ticket #3012"], ["04:02", "Lead time, custom", "Answered"]],
  },
  {
    store: 3,
    chat: [
      ["user", "Where's my order? It's #1042, sam@example.com"],
      ["tool", "Checking order #1042"],
      ["ai", "Found it. Order #1042 shipped Tuesday with UPS and should arrive Thursday."],
      ["user", "Do you have the linen shirt in XL?"],
      ["tool", "Searching products and stock"],
      ["ai", "Yes. The Linen Camp Shirt is in stock in XL, $68."],
    ],
    night: [["02:14", "Order #1042", "Tracked"], ["02:31", "Linen shirt, XL", "In stock"], ["03:05", "Return window", "Answered"], ["04:40", "Damaged parcel", "Ticket #1007"]],
  },
];
const HERO_TIMES = [700, 1700, 3100, 5600, 6500, 7900]; // when each row appears (ms)
const HERO_LOOP = 12500;

function Hero({ go, jump }) {
  const stage = useRef(null);
  const [shown, setShown] = useState(() => (reducedMotion() ? HERO_TIMES.length : 0));
  const [scene, setScene] = useState(0);
  const cta = useMagnet();

  useEffect(() => {
    if (reducedMotion()) return;
    let timers = [];
    let n = 0;
    const play = () => {
      setScene(n++ % HERO_SCENES.length);
      setShown(0);
      timers = HERO_TIMES.map((t, i) => setTimeout(() => setShown(i + 1), t));
      timers.push(setTimeout(play, HERO_LOOP));
    };
    play();
    return () => timers.forEach(clearTimeout);
  }, []);

  // Cursor parallax: tilt the scene toward the pointer (CSS variables, no re-render).
  useEffect(() => {
    const el = stage.current;
    if (!el || reducedMotion() || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--px", (e.clientX / window.innerWidth - 0.5).toFixed(3));
        el.style.setProperty("--py", (e.clientY / window.innerHeight - 0.5).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(frame); };
  }, []);

  const { chat, night } = HERO_SCENES[scene];
  const store = STORES[HERO_SCENES[scene].store];
  const typing = shown < chat.length && chat[shown]?.[0] === "ai";
  return (
    <section className="lp-hero" id="top" aria-labelledby="lp-hero-title">
      <div className="lp-hero-glow" aria-hidden="true" />
      <div className="lp-wrap lp-hero-grid">
        <div className="lp-hero-copy">
          <h1 id="lp-hero-title" className="lp-hero-title">
            <span>Every visitor</span><span>deserves</span><span>an answer.</span>
          </h1>
          <p className="lp-hero-lede">
            Querient is an AI chat agent for your website. It answers visitors from your own documents, guides
            and policies, and hands the hard ones to your team as tickets. At 3pm or 3am.
          </p>
          <div className="lp-hero-ctas">
            <a ref={cta} className="lp-btn" href="/auth/signup" onClick={go("/auth/signup")}>Get started</a>
            <a className="lp-btn lp-btn-ghost" href="#demo" onClick={jump("demo")}>See Querient in action</a>
          </div>
        </div>

        <div className="lp-scene" ref={stage} aria-hidden="true">
          <svg className="lp-signals" viewBox="0 0 600 540" preserveAspectRatio="none">
            <defs>
              <linearGradient id="lp-sig" x1="0" x2="1">
                <stop offset="0" stopColor="#2BB3AC" stopOpacity="0" />
                <stop offset=".6" stopColor="#2BB3AC" stopOpacity=".55" />
                <stop offset="1" stopColor="#D49A55" stopOpacity=".9" />
              </linearGradient>
            </defs>
            {SIGNALS.map((d, i) => (
              <g key={i}>
                <path d={d} className="lp-sig-line" />
                {!reducedMotion() && (
                  <circle r="2.6" className="lp-sig-dot">
                    <animateMotion dur={`${3.2 + i * 0.7}s`} begin={`${i * 0.9}s`} repeatCount="indefinite" path={d} />
                  </circle>
                )}
              </g>
            ))}
          </svg>
          <div className="lp-stage">
            <StoreWindow className="lp-scene-store" store={store} />
            <div className="lp-scene-widget">
              <Widget title={store.name} color={store.color}>
                {chat.slice(0, shown).map(([kind, text], i) => <Bubble key={i} kind={kind}>{text}</Bubble>)}
                {typing && <Typing />}
              </Widget>
            </div>
            <figure className="lp-receipt">
              <div className="lp-receipt-paper">
                <p className="lp-receipt-head">{store.name}<br />Last night, 00:00–08:00</p>
                {night.map(([t, q, r]) => (
                  <p key={t} className="lp-receipt-row"><span>{t}</span><span>{q}</span><span>{r}</span></p>
                ))}
                <p className="lp-receipt-total"><span>4 chats</span><span>1 for your team</span></p>
              </div>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}

// Paths from visitors (left) into the chat widget (right), in the scene's 600×540 box.
const SIGNALS = [
  "M0 110 C 150 110, 230 270, 350 318",
  "M0 240 C 140 240, 240 320, 350 350",
  "M0 400 C 160 400, 240 380, 350 382",
  "M0 520 C 190 510, 270 440, 350 414",
];

/* ---------- Shared mockups ---------- */

function StoreWindow({ className = "", store = STORES[0] }) {
  return (
    <div className={`lp-browser ${className}`} style={{ "--store-bg": store.bg, "--store-ink": store.ink, "--store-accent": store.color, "--store-font": store.font }}>
      <div className="lp-browser-bar"><i /><i /><i /><span>{store.domain}</span></div>
      <div className="lp-store">
        <div className="lp-store-nav"><b>{store.name}</b><span>{store.links.join("   ")}</span></div>
        <div className="lp-store-hero">
          <p className="lp-store-head">{store.headline}</p>
          <span className="lp-store-cta">{store.cta}</span>
        </div>
        <div className="lp-store-grid">
          {store.products.map(([name, price, a, b]) => (
            <div key={name} className="lp-product">
              <div className="lp-product-img" style={{ background: `radial-gradient(circle at 50% 60%, ${a} 0 32%, transparent 33%), linear-gradient(160deg, ${b}, ${a}33)` }} />
              <span>{name}</span><span>{price}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Widget({ title, color = "#17736F", greeting, children, footer }) {
  return (
    <div className="lp-widget" style={{ "--w": color }}>
      <div className="lp-widget-head">
        <span className="lp-widget-avatar">{title[0]}</span>
        <span><b>{title}</b><small>AI assistant</small></span>
      </div>
      <div className="lp-widget-body">
        {greeting && <Bubble kind="ai">{greeting}</Bubble>}
        {children}
      </div>
      {footer}
      <div className="lp-widget-input"><span>Type a message</span><i /></div>
    </div>
  );
}

function Bubble({ kind, children }) {
  if (kind === "tool") return <p className="lp-tool"><span className="lp-tool-dot" />{children}</p>;
  return <p className={`lp-bubble lp-bubble-${kind}`}>{children}</p>;
}

function Typing() {
  return <p className="lp-bubble lp-bubble-ai lp-typing" aria-label="Querient is typing"><i /><i /><i /></p>;
}

/* ---------- Live demo ---------- */

const DEMO = [
  {
    chip: "What's the HX-40's flow rate?",
    ask: "What's the HX-40's flow rate?",
    steps: ["Searched the uploaded HX-40 datasheet", "Found the performance table"],
    answer: "The HX-40 delivers up to 40 m³/h at 6 bar. It runs on 400 V three-phase power.",
  },
  {
    chip: "Do you have a distributor near me?",
    ask: "Do you have a distributor in Texas?",
    steps: ["Read the uploaded distributor list"],
    answer: "Yes. Gulfline Supply in Houston stocks the HX range. Their details are on our Distributors page.",
  },
  {
    chip: "What's the lead time?",
    ask: "What's the lead time on a custom-built pump?",
    steps: ["Read the uploaded lead-times guide"],
    answer: "Custom builds ship 6 to 8 weeks after the drawing is approved. Standard models ship in 5 business days.",
  },
  {
    chip: "Where's my order?",
    ask: "Where's my order? It's #4821, buyer@example.com",
    steps: ["Matched order #4821 to buyer@example.com", "Read its shipping status"],
    answer: "Order #4821 shipped Tuesday by freight and should arrive Friday.",
  },
  {
    chip: "Can I get a quote?",
    ask: "Can I get a quote for 20 HX-40s? buyer@example.com",
    steps: ["Took the buyer's email", "Opened ticket #1007 in the Tickets tab"],
    answer: "Done. Ticket #1007 is with the Halden sales team, and they'll email a quote to buyer@example.com.",
  },
];

function Demo() {
  const [log, setLog] = useState([]); // [kind, text]
  const [trace, setTrace] = useState({ steps: [], done: 0 });
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState([]);
  const timers = useRef([]);
  const body = useRef(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { body.current?.scrollTo({ top: body.current.scrollHeight, behavior: reducedMotion() ? "auto" : "smooth" }); }, [log, busy]);

  const ask = (item) => {
    if (busy) return;
    const fast = reducedMotion();
    const at = (ms, fn) => timers.current.push(setTimeout(fn, fast ? 0 : ms));
    setBusy(true);
    setAsked((a) => [...a, item.chip]);
    setLog((l) => [...l, ["user", item.ask]]);
    setTrace({ steps: item.steps, done: 0 });
    item.steps.forEach((_, i) => at(700 + i * 800, () => setTrace((t) => ({ ...t, done: i + 1 }))));
    at(900 + item.steps.length * 800, () => { setLog((l) => [...l, ["ai", item.answer]]); setBusy(false); });
  };
  const reset = () => { timers.current.forEach(clearTimeout); setLog([]); setTrace({ steps: [], done: 0 }); setBusy(false); setAsked([]); };
  const left = DEMO.filter((d) => !asked.includes(d.chip));

  return (
    <section className="lp-section lp-demo" id="demo" aria-labelledby="lp-demo-title">
      <div className="lp-wrap lp-demo-grid">
        <div className="lp-demo-copy">
          <h2 id="lp-demo-title" className="lp-h2">Ask the demo business.</h2>
          <p className="lp-lede">
            Halden Pumps is a made-up pump manufacturer with Querient switched on. Pick a question in the chat and
            watch what Querient checks before it replies.
          </p>
          <div className="lp-trace" aria-live="polite">
            <p className="lp-trace-title">Behind the reply</p>
            {trace.steps.length === 0
              ? <p className="lp-trace-empty">Nothing yet. Pick a question.</p>
              : <ol>{trace.steps.map((s, i) => (
                  <li key={s} className={i < trace.done ? "is-done" : i === trace.done ? "is-active" : ""}>{s}</li>
                ))}</ol>}
          </div>
          <p className="lp-fineprint">Demo with sample answers. On your website, Querient answers from your own documents, guides and policies, and, if you connect an online store, its orders and stock.</p>
        </div>

        <div className="lp-demo-stage">
          <StoreWindow className="lp-demo-store" store={STORES[1]} />
          <div className="lp-demo-widget">
            <Widget
              title="Halden Pumps"
              greeting="Hi 👋 Welcome to Halden Pumps! Ask me about specs, lead times, distributors or an order."
              footer={
                <div className="lp-chips" role="group" aria-label="Suggested questions">
                  {left.map((d) => <button key={d.chip} onClick={() => ask(d)} disabled={busy}>{d.chip}</button>)}
                  {asked.length > 0 && <button className="lp-chip-reset" onClick={reset}>Start over</button>}
                </div>
              }
            >
              <div ref={body} className="lp-demo-log" role="log" aria-live="polite" aria-label="Demo chat">
                {log.map(([kind, text], i) => <Bubble key={i} kind={kind}>{text}</Bubble>)}
                {busy && <Typing />}
              </div>
            </Widget>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Features ---------- */

const FEATURES = [
  ["knowledge", "Answers from your own content", "Upload your FAQs, guides, price lists and policies. Querient answers visitors from what you've taught it, in plain language."],
  ["tickets", "Tickets for your team", "When a visitor needs a person, Querient takes their contact details and opens a ticket in your Tickets tab."],
  ["inbox", "Every chat, saved", "Read every conversation in your dashboard. Chats the AI couldn't fully answer are marked, so you know what to fix."],
  ["brand", "Your look, your rules", "Set the colour, logo, title, welcome message and quick replies. Write the steps it follows and the rules it never breaks."],
  ["orders", "Order tracking", "Sell online? Visitors give an order number and the email or phone they ordered with. Querient checks the status, and nobody sees an order that isn't theirs."],
  ["products", "Products, parts and stock", "Connect your online store and it searches your catalogue and checks stock by variant, so “is the 2″ valve in stock?” gets a real answer."],
];

function Features() {
  const [active, setActive] = useState(0);
  const tabs = useRef([]);
  const onKey = (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (active + step + FEATURES.length) % FEATURES.length;
    setActive(next);
    tabs.current[next]?.focus();
  };
  const [key] = FEATURES[active];
  return (
    <section className="lp-section lp-features" id="features" aria-labelledby="lp-features-title">
      <div className="lp-wrap">
        <h2 id="lp-features-title" className="lp-h2">What it handles, so you don’t have to.</h2>
        <div className="lp-features-grid">
          <div className="lp-feature-tabs" role="tablist" aria-orientation="vertical" aria-label="Features" onKeyDown={onKey}>
            {FEATURES.map(([k, title, text], i) => (
              <button
                key={k} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`lp-tab-${k}`}
                aria-selected={i === active} aria-controls="lp-feature-panel" tabIndex={i === active ? 0 : -1}
                className="lp-feature-tab" onClick={() => setActive(i)}
              >
                <span className="lp-feature-name">{title}</span>
                <span className="lp-feature-text"><span>{text}</span></span>
              </button>
            ))}
          </div>
          <div className="lp-feature-stage" role="tabpanel" id="lp-feature-panel" aria-labelledby={`lp-tab-${key}`}>
            <div key={key} className="lp-vignette">{VIGNETTES[key]}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

const VIGNETTES = {
  orders: (
    <div className="lp-v-order">
      <p className="lp-v-label">Order #4821</p>
      <ol className="lp-v-timeline">
        {[["Ordered", "Mon"], ["Packed", "Mon"], ["Shipped", "Tue"], ["Delivered", "Thu"]].map(([s, d], i) => (
          <li key={s} className={i < 3 ? "is-done" : ""} style={{ "--i": i }}><b>{s}</b><span>{d}</span></li>
        ))}
      </ol>
      <p className="lp-v-check">Email matches the order. Status shared.</p>
    </div>
  ),
  products: (
    <div className="lp-v-product">
      <div className="lp-v-product-img" />
      <div>
        <p className="lp-v-label">Stainless Ball Valve</p>
        <p className="lp-v-price">$46</p>
        <div className="lp-v-sizes">
          {["½″", "¾″", "1″", "2″"].map((s, i) => <span key={s} className={s === "2″" ? "is-out" : ""} style={{ "--i": i }}>{s}</span>)}
        </div>
        <p className="lp-v-note">2″ sold out. ½″, ¾″ and 1″ in stock.</p>
      </div>
    </div>
  ),
  knowledge: (
    <div className="lp-v-doc">
      <div className="lp-v-page">
        <p className="lp-v-label">patient-faq.pdf</p>
        <i /><i /><i className="is-hit" /><i /><i />
      </div>
      <div className="lp-v-arrow" />
      <p className="lp-bubble lp-bubble-ai">We accept most major dental plans. Bring your card to your first visit.</p>
    </div>
  ),
  tickets: (
    <div className="lp-v-ticket">
      <p className="lp-v-label">Ticket #1007</p>
      <p className="lp-v-ticket-title">Quote for 20 HX-40 pumps</p>
      <dl>
        <dt>From</dt><dd>buyer@example.com</dd>
        <dt>Type</dt><dd>Quote request</dd>
        <dt>Status</dt><dd><span className="lp-pill">Open</span></dd>
      </dl>
    </div>
  ),
  inbox: (
    <ul className="lp-v-inbox">
      {[["Saturday opening hours?", "2m ago", false], ["Datasheet for the HX-40", "14m ago", true], ["Where's my order?", "1h ago", false], ["Do you do logos?", "3h ago", false]].map(([q, t, flag], i) => (
        <li key={q} style={{ "--i": i }}><span>{q}</span>{flag && <span className="lp-pill lp-pill-warn">Needed help</span>}<small>{t}</small></li>
      ))}
    </ul>
  ),
  brand: (
    <div className="lp-v-brand">
      <div className="lp-v-swatches">{["#17736F", "#2F2A26", "#2747D6", "#B4547A"].map((c) => <i key={c} style={{ background: c }} />)}</div>
      <div className="lp-v-brand-widget"><Widget title="Your business" color="var(--brand-cycle)" greeting="Hi 👋 Welcome! How can I help?" /></div>
    </div>
  ),
};

/* ---------- How it works ---------- */

const STEPS = [
  ["Create your account", "Sign up and add your business details. It takes a couple of minutes."],
  ["Teach it your business", "Upload your FAQs, documents and policies, and write the rules it follows. Have an online store? Connect it so Querient can check orders and stock."],
  ["Make it yours", "Pick the colour and logo, write the welcome message, and test it in the live preview."],
  ["Switch it on", "Add the Querient chat to your website. From then on, every visitor gets an answer."],
];

function Steps({ page, go }) {
  const section = useRef(null);
  const [progress, setProgress] = useState(reducedMotion() ? 1 : 0);
  useEffect(() => {
    if (reducedMotion()) return;
    const scroller = page.current;
    const onScroll = () => {
      const r = section.current.getBoundingClientRect();
      const vh = window.innerHeight;
      setProgress(Math.min(1, Math.max(0, (vh * 0.75 - r.top) / (r.height * 0.75))));
    };
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [page]);
  const reached = Math.floor(progress * STEPS.length + 0.35);
  return (
    <section className="lp-section lp-steps" id="how" ref={section} aria-labelledby="lp-steps-title">
      <div className="lp-wrap">
        <h2 id="lp-steps-title" className="lp-h2">Live on your website in four steps.</h2>
        <ol className="lp-steps-track" style={{ "--p": progress }}>
          <span className="lp-steps-line" aria-hidden="true" />
          {STEPS.map(([title, text], i) => (
            <li key={title} className={i < reached ? "is-reached" : ""}>
              <span className="lp-step-num" aria-hidden="true">{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <a className="lp-btn" href="/auth/signup" onClick={go("/auth/signup")}>Create your account</a>
      </div>
    </section>
  );
}

/* ---------- Business showcase ---------- */

// Made-up businesses. `products` are whatever the business sells: [name, price, colour, tint].
const STORES = [
  {
    tab: "Medical clinic", name: "Brightside Dental", domain: "brightsidedental.com", color: "#2E7BB8", bg: "#F3F8FC", ink: "#16324A",
    font: "'Space Grotesk', Inter, sans-serif", headline: "Gentle care for the whole family.", cta: "Book a visit", links: ["Treatments", "Team", "Contact"],
    products: [["Check-up", "from $80", "#9CC6E6", "#E4F0F9"], ["Whitening", "from $250", "#C9DDEB", "#EEF5FA"], ["Emergency visit", "same day", "#2E7BB8", "#DCEAF5"]],
    greeting: "Hi! I'm Brightside's assistant. Ask about treatments, hours, prices or insurance.", ask: "Do you take new patients?",
  },
  {
    tab: "Manufacturer", name: "Halden Pumps", domain: "haldenpumps.com", color: "#C2611F", bg: "#F2F3F4", ink: "#1E2A33",
    font: "'Space Grotesk', Inter, sans-serif", headline: "Pumps built for the long run.", cta: "Request a quote", links: ["Products", "Datasheets", "Distributors"],
    products: [["HX-40 pump", "40 m³/h", "#5B6B78", "#E3E7EA"], ["Spare parts", "ships in 48h", "#C2611F", "#F3E6DC"], ["Field service", "on request", "#1E2A33", "#DDE2E6"]],
    greeting: "Hello. Ask about specs, lead times, distributors or a quote.", ask: "What's the lead time on 20 HX-40s?",
  },
  {
    tab: "Agency", name: "Northpoint Studio", domain: "northpoint.studio", color: "#2F2A26", bg: "#FAF7F4", ink: "#2F2A26",
    font: "'Didot', 'Bodoni 72', Georgia, serif", headline: "Websites that work as hard as you do.", cta: "Start a project", links: ["Work", "Services", "About"],
    products: [["Brand identity", "from $3k", "#6E5B4E", "#EDE5DD"], ["Website build", "from $8k", "#C08A73", "#F4E8E1"], ["Care plan", "$300/mo", "#3B3330", "#E8E2DE"]],
    greeting: "Hello. Questions about a project, pricing or timelines?", ask: "Do you have room for a project starting in March?",
  },
  {
    tab: "Online store", name: "Fernhill Supply", domain: "fernhill-supply.com", color: "#17736F", bg: "#F3F1EA", ink: "#1F2A24",
    font: "Georgia, 'Times New Roman', serif", headline: "Linen season is here.", cta: "Shop linen", links: ["Shop", "Home", "Journal"],
    products: [["Linen Camp Shirt", "$68", "#C9B99A", "#ECE6D8"], ["Stoneware Mug", "$24", "#8FA89B", "#E4ECE6"], ["Wool Throw", "$120", "#B47C3A", "#F1E6D6"]],
    greeting: "Hi 👋 Welcome to Fernhill Supply! Ask me about an order or a product.", ask: "Is the wool throw machine washable?",
  },
];

function Stores() {
  const [i, setI] = useState(0);
  const store = STORES[i];
  return (
    <section className="lp-section lp-stores" id="stores" aria-labelledby="lp-stores-title">
      <div className="lp-wrap">
        <div className="lp-stores-head">
          <h2 id="lp-stores-title" className="lp-h2">Looks like it was always there.</h2>
          <p className="lp-lede">
            Querient takes your colour, logo, title and welcome message, so it fits right into your website.
            Here it is on four made-up businesses, from a clinic to a manufacturer.
          </p>
        </div>
        <div className="lp-store-tabs" role="tablist" aria-label="Example businesses">
          {STORES.map((s, n) => (
            <button key={s.tab} role="tab" aria-selected={n === i} aria-controls="lp-store-panel" onClick={() => setI(n)} style={{ "--c": s.color }}>
              <i aria-hidden="true" />{s.tab}
            </button>
          ))}
        </div>
        <div className="lp-stores-stage" id="lp-store-panel" role="tabpanel" aria-label={`${store.name}, a made-up ${store.tab.toLowerCase()} website with Querient`}>
          <div key={store.tab} className="lp-stores-swap">
            <StoreWindow store={store} className="lp-stores-window" />
            <div className="lp-stores-widget">
              <Widget title={store.name} color={store.color} greeting={store.greeting}>
                <Bubble kind="user">{store.ask}</Bubble>
              </Widget>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Contact ---------- */

function Contact() {
  const [form, setForm] = useState({ name: "", email: "", company: "", message: "", fax: "" });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState("idle"); // idle | sending | sent | failed
  const [failure, setFailure] = useState("");
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Enter your name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = "Enter a valid email address.";
    if (form.message.trim().length < 10) e.message = "Write a message of at least 10 characters.";
    return e;
  };
  const submit = async (e) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`lp-f-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setState("sending");
    try {
      const res = await fetch(`${SERVICE_URL}/api/contact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `Your message wasn't sent. Email ${EMAIL} instead.`);
      setState("sent");
    } catch (err) {
      setFailure(err.message === "Failed to fetch" ? `Couldn't reach the server. Check your connection, or email ${EMAIL}.` : err.message);
      setState("failed");
    }
  };

  const field = (k, label, props = {}) => (
    <div className={`lp-field${errors[k] ? " has-error" : ""}`}>
      <label htmlFor={`lp-f-${k}`}>{label}</label>
      {props.multiline
        ? <textarea id={`lp-f-${k}`} value={form[k]} onChange={set(k)} rows={5} maxLength={4000} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `lp-e-${k}` : undefined} />
        : <input id={`lp-f-${k}`} value={form[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `lp-e-${k}` : undefined} {...props} />}
      {errors[k] && <p className="lp-field-error" id={`lp-e-${k}`}>{errors[k]}</p>}
    </div>
  );

  return (
    <section className="lp-section lp-contact" id="contact" aria-labelledby="lp-contact-title">
      <div className="lp-wrap lp-contact-grid">
        <div>
          <h2 id="lp-contact-title" className="lp-h2">Ready to make your website smarter?</h2>
          <p className="lp-lede">Let’s explore how Querient can help your business create better conversations with every visitor.</p>
          <p className="lp-contact-mail">Or write to us at <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p>
        </div>
        {state === "sent" ? (
          <div className="lp-sent" role="status">
            <Mark size={40} />
            <h3>Message sent.</h3>
            <p>Thanks, {form.name.trim().split(" ")[0]}. We’ll reply to {form.email.trim()}.</p>
          </div>
        ) : (
          <form className="lp-form" onSubmit={submit} noValidate>
            <div className="lp-form-row">
              {field("name", "Full name", { autoComplete: "name", maxLength: 120 })}
              {field("email", "Email address", { type: "email", autoComplete: "email", maxLength: 200 })}
            </div>
            {field("company", "Company or website (optional)", { autoComplete: "organization", maxLength: 200 })}
            {field("message", "Message", { multiline: true })}
            <div className="lp-hp" aria-hidden="true">
              <label htmlFor="lp-f-fax">Fax</label>
              <input id="lp-f-fax" tabIndex={-1} autoComplete="off" value={form.fax} onChange={set("fax")} />
            </div>
            {state === "failed" && <p className="lp-form-error" role="alert">{failure}</p>}
            <button className="lp-btn lp-btn-light" type="submit" disabled={state === "sending"}>
              {state === "sending" ? "Sending…" : "Send message"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
