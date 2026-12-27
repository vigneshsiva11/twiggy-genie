import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Sparkles,
  ShoppingBag,
  Compass,
  Search,
  UserRound,
  LogOut,
  MessageCircle,
  ArrowUp,
  ArrowDown,
  MapPin,
  Plus,
  Minus,
  Trash2,
  X,
  RefreshCw,
  Utensils,
  ArrowRight,
  ShieldCheck,
  Leaf,
  Mic,
  Clock3,
  Flame,
  WheatOff,
} from "lucide-react";
import { api, request, stream, friendly, HttpError } from "./api";
import type {
  Cart,
  Profile,
  Address,
  Conversation,
  Packet,
  Turn,
  Restaurant,
  Dish,
} from "./api";
import { Settings } from "./settings";
import { currentPreview, orderReadout } from "./voice-order";
import { useVoice } from "./voice";
import "./style.css";

const key = "twiggy.session";
type Line = {
  id: string;
  text: string;
  reply?: string;
  tools: string[];
  choices?: Dish[];
};
type Session = {
  token: string;
  id: string;
  lines: Line[];
  retry?: Turn;
  status?: string;
};
function readSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function Brand() {
  return (
    <div className="brand">
      <span>
        <Sparkles size={22} />
      </span>
      Twiggy <i>Genie</i>
    </div>
  );
}
const examples = [
  ["Find spicy vegetarian food under ₹300.", Flame],
  ["Show Jain-friendly meals.", Leaf],
  ["Find food without peanuts.", WheatOff],
  ["Veg biryani dikhao", MessageCircle],
  ["Show food arriving within 30 minutes.", Clock3],
] as const;

function Landing({
  enter,
}: {
  enter: (signup: boolean, prompt?: string) => void;
}) {
  return (
    <main className="landing">
      <div className="home-nav">
        <Brand />
        <button className="link" onClick={() => enter(false)}>
          Sign in <ArrowRight size={16} />
        </button>
      </div>
      <section className="hero">
        <div>
          <div className="tag">
            <Sparkles size={16} /> CONVERSATIONAL ORDERING
          </div>
          <h1>
            Your next meal,
            <br />
            <em>in your words.</em>
          </h1>
          <p>
            Speak or type in English or Hinglish. Genie finds dishes that fit
            your diet and budget. You review every order.
          </p>
          <button className="primary" onClick={() => enter(false)}>
            Start Ordering <ArrowRight size={20} />
          </button>
          <button className="link join" onClick={() => enter(true)}>
            New here? Create an account
          </button>
        </div>
        <img
          src="/bowl.svg"
          alt="Illustrated rice bowl with fresh greens and paneer"
        />
      </section>
      <section className="ideas" aria-labelledby="ideas-title">
        <h2 id="ideas-title">Try a request</h2>
        <div>
          {examples.map(([prompt, Icon]) => (
            <button key={prompt} onClick={() => enter(false, prompt)}>
              <Icon size={21} />
              <span>{prompt}</span>
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
      </section>
      <footer>
        <span>
          <Mic />
          Speak or type
        </span>
        <span>
          <Leaf />
          Diet and allergy filters
        </span>
        <span>
          <ShieldCheck />
          You approve every order
        </span>
        <small>Simulation only · No payments or deliveries</small>
      </footer>
    </main>
  );
}
function App() {
  const [user, setUser] = useState(readSession);
  const [auth, showAuth] = useState(false),
    [prompt, prepare] = useState("");
  const [signup, mode] = useState(false),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  function logout() {
    showAuth(true);
    prepare("");
    sessionStorage.removeItem(key);
    setUser(null);
    warn("");
    mode(false);
  }
  if (user) return <Workspace initial={user} draft={prompt} logout={logout} />;
  if (!auth)
    return (
      <Landing
        enter={(register, text = "") => {
          prepare(text);
          mode(register);
          showAuth(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <main className="auth">
      <section className="art">
        <Brand />
        <div>
          <div className="tag">CONVERSATIONAL ORDERING</div>
          <h1>
            Good food,
            <br />
            <em>your way.</em>
          </h1>
          <p>Tell Genie what you’re craving in English or Hinglish.</p>
        </div>
        <img
          src="/bowl.svg"
          alt="Illustration of a colourful bowl of rice and vegetables"
        />
      </section>
      <section className="gate">
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            wait(true);
            warn("");
            try {
              const { token } = await api<{ token: string }>(
                signup ? "auth/register" : "auth/login",
                "",
                "POST",
                values,
              );
              const { conversationId: id } = await api<{
                conversationId: string;
              }>("genie/conversations", token, "POST", {});
              setUser({ token, id, lines: [] });
            } catch (e) {
              warn(
                e instanceof HttpError
                  ? e.message
                  : "Could not connect. Please try again.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <Brand />
          <button
            type="button"
            className="link back"
            disabled={busy}
            onClick={() => {
              showAuth(false);
              warn("");
            }}
          >
            ← Back to home
          </button>
          <h2>{signup ? "Create an account" : "Welcome back"}</h2>
          {prompt && <p className="draft-note">Your draft · {prompt}</p>}
          <p>
            {signup
              ? "Save preferences, build your cart and track your orders."
              : "Sign in to start ordering with Genie."}
          </p>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              name="email"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={12}
              maxLength={128}
              required
              name="password"
              placeholder="At least 12 characters"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Connecting…" : signup ? "Create account" : "Sign in"}
            <ArrowRight size={18} />
          </button>
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              mode(!signup);
              warn("");
            }}
          >
            {signup
              ? "Already registered? Sign in"
              : "New here? Create an account"}
          </button>
          <small>Practice ordering · No real payments or deliveries</small>
        </form>
      </section>
    </main>
  );
}
type Snapshot = {
  cart: Cart;
  profile: Profile;
  addresses: Address[];
  conversation: Conversation;
};
type Tab = "Chat" | "Explore" | "Profile";
function CancelOrder({
  blocked,
  cancel,
}: {
  blocked: boolean;
  cancel: () => void;
}) {
  const [review, setReview] = useState(false);
  if (!review)
    return (
      <button disabled={blocked} onClick={() => setReview(true)}>
        Cancel order
      </button>
    );
  return (
    <div className="stack" role="group" aria-label="Cancel this order?">
      <strong role="status">Cancel this order?</strong>
      <small>Cancellation is available only before preparation starts.</small>
      <button onClick={() => setReview(false)}>Keep order</button>
      <button
        disabled={blocked}
        onClick={() => {
          setReview(false);
          cancel();
        }}
      >
        Confirm cancellation
      </button>
    </div>
  );
}
function Workspace({
  initial,
  draft,
  logout,
}: {
  initial: Session;
  draft: string;
  logout: () => void;
}) {
  const [session, update] = useState(initial),
    [snap, setSnap] = useState<Snapshot>();
  const { id, token, lines, retry } = session;
  const path = "genie/conversations/" + id;
  const [tab, setTab] = useState<Tab>("Chat"),
    [panel, open] = useState(false),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [input, type] = useState(draft),
    [tools, trace] = useState<string[]>([]);
  const queuedReview = useRef<
    | { summary: NonNullable<ReturnType<typeof orderReadout>>; epoch: number }
    | undefined
  >(undefined);
  const voice = useVoice(
    tab === "Chat" && !panel,
    type,
    busy || !!retry,
    !!input.trim(),
    (text, binding) =>
      send(
        text,
        binding?.confirmationId,
        undefined,
        "voice",
        binding?.voiceChallenge,
      ),
    snap?.conversation.state.pending,
    snap?.conversation.state.candidates?.[0]?.id,
  );
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const size = () => {
      if (viewport.scale === 1)
        document.documentElement.style.setProperty(
          "--view-height",
          viewport.height + "px",
        );
    };
    size();
    viewport.addEventListener("resize", size);
    return () => {
      viewport.removeEventListener("resize", size);
      document.documentElement.style.removeProperty("--view-height");
    };
  }, []);
  const [results, show] = useState<Restaurant[]>();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<string>();
  const [searching, setSearching] = useState(false);
  const history = useRef<HTMLDivElement>(null);
  const exploreTop = useRef(0);
  function go(next: Tab) {
    if (next === tab) return;
    window.history.pushState({ section: next }, "");
    setTab(next);
  }
  useEffect(() => {
    // Only the section belongs in browser history. Never persist a proof or cart there.
    window.history.replaceState({ section: "Chat" }, "");
    function restore(event: PopStateEvent) {
      const section = event.state?.section;
      open(false);
      setTab(section === "Explore" || section === "Profile" ? section : "Chat");
    }
    const desktop = window.matchMedia("(min-width: 781px)");
    function closeSheet() {
      if (desktop.matches) open(false);
    }
    desktop.addEventListener("change", closeSheet);
    window.addEventListener("popstate", restore);
    return () => {
      desktop.removeEventListener("change", closeSheet);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  const previousTab = useRef(tab);
  useLayoutEffect(() => {
    if (previousTab.current !== tab)
      history.current?.focus({ preventScroll: true });
    previousTab.current = tab;
  }, [tab]);
  const following = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  function jump() {
    const el = history.current;
    if (!el) return;
    following.current = true;
    el.scrollTop = el.scrollHeight;
    setShowLatest(false);
  }
  const live = useRef(true),
    lock = useRef(false),
    active = useRef<AbortController | null>(null),
    seq = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  function persist(next: Session) {
    if (!live.current) return;
    update(next);
    sessionStorage.setItem(key, JSON.stringify(next));
  }
  function problem(e: unknown) {
    if (e instanceof HttpError && e.status === 401) {
      logout();
      return;
    }
    tell(
      e instanceof HttpError
        ? e.message
        : "Connection interrupted. Refresh to check the latest state.",
    );
  }
  async function refresh() {
    const n = ++seq.current;
    const [cart, profile, addresses, conversation] = await Promise.all([
      api<Cart>("cart", token),
      api<Profile>("profile", token),
      api<Address[]>("addresses", token),
      api<Conversation>(path, token),
    ]);
    if (n === seq.current && live.current)
      setSnap({ cart, profile, addresses, conversation });
  }
  useEffect(() => {
    live.current = true;
    persist(initial);
    const sync = () => {
      if (!lock.current) void refresh().catch(problem);
    };
    sync();
    window.addEventListener("focus", sync);
    return () => {
      live.current = false;
      active.current?.abort();
      window.removeEventListener("focus", sync);
    };
  }, []);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  // Only the history owns vertical conversation scrolling. Track the reader's
  // position before new content arrives, including asynchronous tool events.
  const hasTurns = lines.length > 0 || !!retry;
  useLayoutEffect(() => {
    const el = history.current;
    if (!el) return;
    if (tab !== "Chat" || !hasTurns) {
      el.scrollTop = tab === "Explore" ? exploreTop.current : 0;
      following.current = true;
      setShowLatest(false);
      return;
    }
    let height = el.clientHeight;
    let width = el.clientWidth;
    const readPosition = () => {
      // A resize can clamp scrollTop before ResizeObserver runs. Ignore
      // that layout-generated event until the new dimensions are applied.
      if (
        following.current &&
        (height !== el.clientHeight || width !== el.clientWidth)
      )
        return;
      following.current =
        el.scrollHeight - el.clientHeight - el.scrollTop <= 48;
      setShowLatest(!following.current);
    };
    jump();
    el.addEventListener("scroll", readPosition, { passive: true });
    const observer = new ResizeObserver(() => {
      height = el.clientHeight;
      width = el.clientWidth;
      if (following.current) el.scrollTop = el.scrollHeight;
      else readPosition();
    });
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    return () => {
      el.removeEventListener("scroll", readPosition);
      observer.disconnect();
    };
  }, [tab, hasTurns]);
  async function run(job: () => Promise<void>) {
    if (lock.current) return false;
    lock.current = true;
    wait(true);
    tell("");
    seq.current++;
    try {
      await job();
      return true;
    } catch (e) {
      problem(e);
      return false;
    } finally {
      try {
        if (live.current) await refresh();
      } catch (e) {
        problem(e);
      }
      lock.current = false;
      wait(false);
    }
  }
  function save(url: string, method: string, body?: object) {
    return run(async () => {
      await api(url, token, method, body);
      // A previous quote or list may no longer match the saved profile or address.
      show(undefined);
      setCity(undefined);
      tell("Saved. Request a new preview if you edited an order detail.");
    });
  }
  function send(
    text: string,
    confirmationId?: string,
    replay?: Turn,
    source: Turn["source"] = "typed",
    voiceChallenge?: string,
  ) {
    if (!text.trim() || (!replay && retry)) return;
    void run(async () => {
      open(false);
      go("Chat");
      const playbackEpoch = voice.clear();
      type("");
      trace([]);
      const turn: Turn = replay ?? {
        messageId: crypto.randomUUID(),
        text: text.trim(),
        source,
        confirmationId,
        voiceChallenge,
      };
      const previous = lines.filter((l) => l.id !== turn.messageId).slice(-39);
      const line: Line = {
        id: turn.messageId,
        text: turn.confirmationId
          ? turn.source === "voice"
            ? "Voice decision submitted"
            : "Typed approval submitted"
          : turn.text,
        tools: [],
      };
      persist({ ...session, lines: [...previous, line], retry: turn });
      const controller = new AbortController();
      active.current = controller;
      const timeout = setTimeout(() => controller.abort(), 35000);
      try {
        const response = await request(
          path + "/messages",
          token,
          "POST",
          turn,
          controller.signal,
        );
        if (!response.body) throw Error();
        const event: Packet = await stream(
          response.body,
          turn.messageId,
          (name, completed) => {
            const running = name + " · Running";
            const index = line.tools.indexOf(running);
            if (!completed) line.tools.push(running);
            else if (index >= 0) line.tools[index] = name + " · Completed";
            trace([...line.tools]);
          },
        );
        line.tools = line.tools.map((tool) =>
          tool.replace(/ · Running$/, " · Completion unconfirmed"),
        );
        line.reply =
          event.type === "confirmation_required"
            ? "Review your order below."
            : friendly(event);
        line.choices = event.data?.choices;
        if (event.data?.status === "PLACED") voice.stopSession();
        if (
          live.current &&
          turn.source === "voice" &&
          event.data?.status !== "PLACED"
        ) {
          // Read every constraint and warning. Limit the optional menu list
          // when the reply is already long so playback can finish in time.
          const options = line.choices
            ?.slice(0, (line.reply?.length ?? 0) > 160 ? 1 : 3)
            .map(
              (d) =>
                d.name +
                (d.delivered_total_rupees != null
                  ? " delivered for " +
                    d.delivered_total_rupees +
                    " rupees for " +
                    (d.quoted_quantity ?? 1) +
                    " portions"
                  : " at " + d.price + " rupees per item"),
            )
            .join(". ");
          const approval = event.type === "confirmation_required";
          const summary =
            approval && voice.running() ? orderReadout(event.data) : undefined;
          if (summary) queuedReview.current = { summary, epoch: playbackEpoch };
          else if (approval && voice.running()) voice.stopSession("paused");
          else
            voice.speak(
              approval
                ? "Review the order on screen. Type the approval to continue."
                : [line.reply, options].filter(Boolean).join(". "),
              playbackEpoch,
            );
        }
        persist({
          ...session,
          lines: [...previous, { ...line }],
          retry: undefined,
          status: event.data?.status ?? session.status,
        });
      } catch (e) {
        if (source === "voice") voice.failSession();
        if (e instanceof HttpError && e.status !== 409 && e.status < 500)
          persist({ ...session, lines: previous, retry: undefined });
        throw e;
      } finally {
        clearTimeout(timeout);
        active.current = null;
        trace([]);
      }
    });
  }
  // Never arm from restored history or from a response that failed to refresh.
  useEffect(() => {
    if (busy || !queuedReview.current) return;
    const { summary, epoch } = queuedReview.current;
    queuedReview.current = undefined;
    const pending = snap?.conversation.state.pending;
    if (!voice.running()) return;
    if (
      !snap ||
      !pending ||
      !currentPreview(summary.binding, pending) ||
      pending.cartVersion !== snap.cart.version ||
      pending.total !== snap.cart.payable_rupees ||
      pending.addressId !== snap.addresses.find((a) => a.is_default)?.id
    ) {
      voice.stopSession("paused");
      tell("Preview changed. Request a fresh preview.");
      return;
    }
    voice.speak(summary.text, epoch, summary.binding);
  }, [busy, snap, voice]);
  const expiry = snap?.conversation.state.pending?.expiresAt;
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!expiry) return;
    tick(Date.now());
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiry]);
  if (!snap)
    return (
      <main className="gate">
        <div>
          <Brand />
          <p>{notice || "Loading your kitchen…"}</p>
          <button onClick={() => refresh().catch(problem)}>Refresh</button>
          <button onClick={logout}>Sign out</button>
        </div>
      </main>
    );
  const {
    cart,
    addresses,
    profile,
    conversation: { state },
  } = snap;
  const address = addresses.find((a) => a.is_default);
  const limit = cart.hard_budget_rupees ?? state.budget;
  const target = limit ?? profile.default_budget_rupees;
  const balance =
    cart.payable_rupees == null ? null : target - cart.payable_rupees;
  const count = cart.items.reduce((n, d) => n + d.quantity, 0);
  const blocked = busy || !!retry;
  function edit(d: Dish, action: "add" | "set" | "remove", quantity?: number) {
    void run(async () => {
      await api(
        "cart/items" + (action === "add" ? "" : "/" + d.id),
        token,
        action === "add" ? "POST" : action === "set" ? "PATCH" : "DELETE",
        {
          version: cart.version,
          ...(action === "add" ? { dishId: d.id } : {}),
          quantity,
        },
      );
    });
  }
  function choice(d: Dish, index: number, current = false) {
    const portions =
      current && state.candidates?.[index]?.id === d.id
        ? state.awaitingAdd
        : undefined;
    return (
      <div className="row dish" key={d.id}>
        <div>
          <strong>
            {index + 1}. {d.name}
          </strong>
          <small>
            {d.restaurant_name && (
              <span className="venue">{d.restaurant_name}</span>
            )}
            <span className="dish-meta">
              {d.id} · ₹{d.price}
              {d.city && " · " + d.city}
              {d.eta_minutes !== undefined &&
                " · Est. " + d.eta_minutes + " min"}
            </span>
            {d.delivered_total_rupees != null && (
              <span className="quote">
                ₹{d.delivered_total_rupees} delivered for{" "}
                {d.quoted_quantity ?? 1} (₹{d.delivery_fee_rupees} delivery)
              </span>
            )}
          </small>
        </div>
        <button
          aria-label={"Add " + (portions ? portions + " × " : "") + d.name}
          disabled={blocked}
          onClick={() => (portions ? send(d.id) : edit(d, "add", 1))}
        >
          <Plus size={16} />
          Add{portions ? " ×" + portions : ""}
        </button>
      </div>
    );
  }
  const basket = (
    <div className="stack basket" aria-busy={busy}>
      <div className="row cart-head">
        <h2>Your cart</h2>
        <button
          aria-label="Refresh cart"
          onClick={() => run(async () => {})}
          disabled={busy}
        >
          <RefreshCw size={16} />
        </button>
        {panel && (
          <button
            className="mobile"
            aria-label="Close cart"
            onClick={() => open(false)}
          >
            <X size={19} />
          </button>
        )}
      </div>
      {!count ? (
        <div className="empty">
          <ShoppingBag size={38} />
          <h3>Your cart is empty</h3>
          <p>Add dishes from Genie or explore restaurants.</p>
        </div>
      ) : (
        <>
          <div className="destination">
            <strong>{cart.restaurant_name}</strong>
            <small>
              {address
                ? address.address_line + ", " + address.city
                : "Save an address for a delivery quote"}
            </small>
            {cart.eta_minutes != null && (
              <small>Estimated delivery · {cart.eta_minutes} min</small>
            )}
          </div>
          {cart.items.map((d) => (
            <div key={d.id} className="line">
              <small>₹{d.price} each</small>
              <strong>{d.name}</strong>
              <div className="row">
                <div className="chips">
                  <button
                    aria-label={"Decrease " + d.name}
                    disabled={blocked || d.quantity === 1}
                    onClick={() => edit(d, "set", d.quantity - 1)}
                  >
                    <Minus size={14} />
                  </button>
                  {d.quantity}
                  <button
                    aria-label={"Increase " + d.name}
                    disabled={blocked || d.quantity >= 99}
                    onClick={() => edit(d, "set", d.quantity + 1)}
                  >
                    <Plus size={14} />
                  </button>
                  <button
                    aria-label={"Remove " + d.name}
                    disabled={blocked}
                    onClick={() => edit(d, "remove")}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                ₹{d.price * d.quantity}
              </div>
            </div>
          ))}
          <div className="row">
            <span>Items ₹{cart.subtotal_rupees ?? cart.total_rupees}</span>
            <span>
              {cart.delivery_fee_rupees == null
                ? "Delivery unavailable"
                : "Delivery ₹" + cart.delivery_fee_rupees}
            </span>
          </div>
          {cart.quote_status === "outside_city" && (
            <small role="alert">
              Choose a restaurant in your saved address city.
            </small>
          )}
          <div className="row">
            <strong>
              {cart.payable_rupees == null ? "Unconfirmed amount" : "Total"}
            </strong>
            <b>₹{cart.total_rupees}</b>
          </div>
          {[...cart.violations, ...cart.warnings].map((v, i) => (
            <small key={i} role="alert">
              {v.message}
            </small>
          ))}
          <button
            className="primary"
            disabled={
              blocked ||
              !!cart.violations.length ||
              cart.quote_status === "outside_city"
            }
            onClick={() =>
              address ? send("Preview order") : (go("Profile"), open(false))
            }
          >
            {address ? "Preview order" : "Add delivery address"}
          </button>
        </>
      )}
      <section className="limits" aria-label="Budget overview">
        <strong>Budget · {profile.diet}</strong>
        <div>
          Saved preference <b>₹{profile.default_budget_rupees}</b>
        </div>
        {state.requestBudget != null && (
          <div>
            Last requested limit <b>₹{state.requestBudget}</b>
          </div>
        )}
        <div>
          Hard session limit <b>{limit ? "₹" + limit : "None"}</b>
        </div>
        {limit && state.requestBudget && state.requestBudget > limit && (
          <small>
            The earlier ₹{limit} limit stays active until you explicitly change
            it below.
          </small>
        )}
        {balance != null && (
          <small>
            ₹{Math.abs(balance)} {balance < 0 ? "over" : "left in"} your{" "}
            {limit ? "hard limit" : "usual budget"}
          </small>
        )}
        {cart.payable_rupees != null &&
          cart.payable_rupees > profile.default_budget_rupees && (
            <small>Separate budget acknowledgement required.</small>
          )}
        {cart.payable_rupees != null && cart.payable_rupees > 2000 && (
          <small>Additional high-value approval required.</small>
        )}
      </section>
      <details>
        <summary>Change hard limit</summary>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const instruction = String(
              new FormData(e.currentTarget).get("instruction"),
            ).trim();
            const current = cart.hard_budget_rupees ?? state.budget ?? null;
            const match = /^SET LIMIT ([1-9]\d{0,5})$/.exec(instruction);
            if (!match && instruction !== "CLEAR LIMIT")
              return tell("Type SET LIMIT and an amount, or CLEAR LIMIT.");
            void save("session/budget", "PATCH", {
              previous: current,
              next: match ? Number(match[1]) : null,
              instruction,
            });
            e.currentTarget.reset();
          }}
        >
          <small>
            This changes the hard limit for this session and invalidates
            existing previews. Your usual budget and allergies stay in place.
          </small>
          <label>
            Type SET LIMIT 400 with your amount, or CLEAR LIMIT
            <input name="instruction" required autoComplete="off" />
          </label>
          <button disabled={blocked}>Update session limit</button>
        </form>
      </details>
      {state.orderId && (
        <div className="paper stack">
          <b>Latest order</b>
          <small>{state.orderId}</small>
          <strong>{session.status?.replaceAll("_", " ")}</strong>
          <button disabled={blocked} onClick={() => send("Track order")}>
            Track order
          </button>
          {![
            "CANCELLED",
            "DELIVERED",
            "PREPARING",
            "OUT_FOR_DELIVERY",
          ].includes(session.status ?? "") && (
            <CancelOrder
              key={state.orderId}
              blocked={blocked}
              cancel={() => send("Cancel my order")}
            />
          )}
        </div>
      )}
    </div>
  );
  const pending = state.pending;
  return (
    <main className="shell">
      <header>
        <Brand />
        <button onClick={() => go("Profile")}>
          <MapPin size={17} />
          {address?.city ?? "Add address"}
        </button>
        <button className="mobile" onClick={() => open(true)}>
          <ShoppingBag size={18} /> Cart ({count})
        </button>
      </header>
      <nav aria-label="Main">
        {(
          [
            ["Chat", MessageCircle],
            ["Explore", Compass],
            ["Profile", UserRound],
          ] as const
        ).map(([name, Icon]) => (
          <button
            key={name}
            aria-current={tab === name ? "page" : undefined}
            onClick={() => go(name)}
          >
            <Icon size={19} />
            {name}
          </button>
        ))}
        <button onClick={logout}>
          <LogOut size={18} />
          Sign out
        </button>
      </nav>
      <section className="center">
        {notice && (
          <div className="notice" role="status">
            {notice}
            <button aria-label="Dismiss" onClick={() => tell("")}>
              <X size={16} />
            </button>
          </div>
        )}
        <div className="history">
          <div
            ref={history}
            className="scroll"
            onScroll={
              tab === "Explore"
                ? (e) => {
                    exploreTop.current = e.currentTarget.scrollTop;
                  }
                : undefined
            }
            role="region"
            aria-label={
              tab === "Chat" ? "Conversation history" : tab + " content"
            }
            tabIndex={0}
          >
            <div className="content">
              {tab === "Profile" ? (
                <fieldset disabled={blocked}>
                  <Settings
                    profile={profile}
                    addresses={addresses}
                    save={save}
                  />
                </fieldset>
              ) : tab === "Explore" ? (
                <section className="explore" aria-labelledby="explore-title">
                  <h2 id="explore-title">Explore restaurants</h2>
                  <form
                    className="search-bar"
                    role="search"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const params = new URLSearchParams();
                      if (query.trim()) params.set("q", query.trim());
                      const filter = city ?? address?.city;
                      if (filter) params.set("city", filter);
                      if (busy || searching) return;
                      setSearching(true);
                      show(undefined);
                      if (history.current) history.current.scrollTop = 0;
                      void run(async () => {
                        const page = await api<{ items: Restaurant[] }>(
                          "restaurants?" + params,
                          token,
                        );
                        show(page.items);
                      }).finally(() => setSearching(false));
                    }}
                  >
                    <label>
                      Dish or restaurant
                      <input
                        name="q"
                        type="search"
                        value={query}
                        disabled={searching}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          show(undefined);
                        }}
                        placeholder="Search by name"
                      />
                    </label>
                    <label>
                      City
                      <select
                        name="city"
                        aria-label="Filter city"
                        value={city ?? address?.city ?? ""}
                        disabled={searching}
                        onChange={(e) => {
                          setCity(e.target.value);
                          show(undefined);
                        }}
                      >
                        <option value="">All cities</option>
                        {[
                          "Bengaluru",
                          "Mumbai",
                          "Delhi",
                          "Hyderabad",
                          "Chennai",
                          "Pune",
                        ].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <button className="primary" disabled={busy}>
                      <Search size={17} />
                      Search
                    </button>
                  </form>
                  <div role="status" className="search-summary">
                    {searching
                      ? "Finding restaurants…"
                      : results === undefined
                        ? "Search by name or leave it blank to browse all eligible restaurants."
                        : results.length === 0
                          ? "No eligible matches. Try a different dish or city."
                          : results.length +
                            (results.length === 1
                              ? " restaurant shown"
                              : " restaurants shown")}
                  </div>
                  <div className="restaurants">
                    {results?.map((r) => (
                      <article key={r.id} className="paper restaurant">
                        <h3>{r.name}</h3>
                        <small>
                          {r.city} · {r.cuisine} · {r.eta_minutes} min
                        </small>
                        {r.dishes.map((d, i) => choice(d, i))}
                      </article>
                    ))}
                  </div>
                </section>
              ) : (
                <>
                  {!lines.length && (
                    <div className="welcome">
                      <div className="tag">
                        <Sparkles size={15} /> GENIE CHAT
                      </div>
                      <h1>
                        What sounds <em>good today?</em>
                      </h1>
                      <p>
                        Tell me a dish, a budget, or what to avoid. English and
                        Hinglish both work.
                      </p>
                      <div className="prompts">
                        {[
                          "Show dosa",
                          "Veg biryani dikhao",
                          "Show idli under ₹300",
                        ].map((x) => (
                          <button
                            disabled={blocked}
                            key={x}
                            onClick={() => send(x)}
                          >
                            <Utensils size={17} />
                            {x}
                            <ArrowRight size={17} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {lines.map((l) => (
                    <article key={l.id} className="turn">
                      <div className="mine">{l.text}</div>
                      {l.reply && l.tools.length > 0 && (
                        <small className="trace" aria-label="Tool activity">
                          {l.tools.map((x, i) => (
                            <span key={i} style={{ display: "block" }}>
                              {x.replaceAll("_", " ")}
                            </span>
                          ))}
                        </small>
                      )}
                      {l.reply && (
                        <div className="answer">
                          <b>Genie</b>
                          <p>{l.reply}</p>
                          {l.choices?.map((d, i) =>
                            choice(d, i, l.id === lines.at(-1)?.id),
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                  {busy && (
                    <p className="working" role="status">
                      {tools.length
                        ? tools.join(" · ").replaceAll("_", " ")
                        : "Working…"}
                    </p>
                  )}
                  {retry && !busy && (
                    <div className="paper stack">
                      <p>
                        Response incomplete. Check your cart before retrying
                        this exact message.
                      </p>
                      <button
                        onClick={() => send(retry.text, undefined, retry)}
                      >
                        Retry same message
                      </button>
                    </div>
                  )}
                  {pending && !blocked && (
                    <form
                      className="paper stack checkout"
                      key={pending.confirmationId + pending.step}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const value = String(
                          new FormData(e.currentTarget).get("approval"),
                        );
                        if (value === pending.instruction)
                          send(value, pending.confirmationId);
                        else tell("Type the exact instruction to approve.");
                      }}
                    >
                      <h3>
                        <ShieldCheck /> Review order · ₹{pending.total}
                      </h3>
                      <strong>
                        {cart.restaurant_name} · {cart.eta_minutes} min
                      </strong>
                      <div>
                        Subtotal ₹{cart.subtotal_rupees} + delivery ₹
                        {cart.delivery_fee_rupees} = ₹{pending.total}
                      </div>
                      <small>
                        Usual budget ₹{profile.default_budget_rupees} · Hard
                        limit{" "}
                        {cart.hard_budget_rupees
                          ? "₹" + cart.hard_budget_rupees
                          : "none"}
                      </small>
                      {cart.warnings.map((w) => (
                        <small key={w.message}>{w.message}</small>
                      ))}
                      {cart.items.map((d) => (
                        <div key={d.id}>
                          {d.quantity} × {d.name} at ₹{d.price} · ₹
                          {d.quantity * d.price}
                        </div>
                      ))}
                      <p>
                        {address?.address_line}, {address?.city}
                      </p>
                      <small>
                        Simulated order · Expires{" "}
                        {new Date(pending.expiresAt).toLocaleTimeString()}
                      </small>
                      <details>
                        <summary>Preview ID</summary>
                        <small>{pending.confirmationId}</small>
                      </details>
                      {pending.cartVersion !== cart.version ||
                      pending.addressId !== address?.id ||
                      pending.total !== cart.payable_rupees ||
                      !address ||
                      Date.parse(pending.expiresAt) <= now ? (
                        <div role="alert">
                          {Date.parse(pending.expiresAt) <= now
                            ? "Preview expired."
                            : "Cart, price or address changed."}{" "}
                          Request a fresh preview.
                          <button
                            type="button"
                            onClick={() => send("Preview order")}
                          >
                            Refresh preview
                          </button>
                        </div>
                      ) : (
                        <>
                          <label>
                            {Math.max(
                              0,
                              Math.ceil(
                                (Date.parse(pending.expiresAt) - now) / 1000,
                              ),
                            )}
                            s remaining · Step {pending.step + 1}
                            <br />
                            Type exactly “{pending.instruction}” to approve
                            <input
                              required
                              autoComplete="off"
                              name="approval"
                            />
                          </label>
                          <button className="primary">Submit approval</button>
                        </>
                      )}
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
          {tab === "Chat" && showLatest && (
            <button type="button" className="latest" onClick={jump}>
              <ArrowDown size={16} />
              Jump to latest
            </button>
          )}
        </div>
        {tab === "Chat" && (
          <div className={voice.draft ? "chat-input reviewing" : "chat-input"}>
            {voice.controls(busy, !!input.trim() || !!retry)}
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                if (!voice.recording && !blocked)
                  send(
                    input,
                    undefined,
                    undefined,
                    voice.draft ? "voice" : "typed",
                  );
              }}
            >
              {voice.draft ? (
                <label className="transcript">
                  Review and edit before sending
                  <textarea
                    aria-label="Message Genie"
                    rows={2}
                    maxLength={600}
                    value={input}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
              ) : (
                <input
                  disabled={voice.recording}
                  aria-label="Message Genie"
                  maxLength={600}
                  placeholder="Ask Genie about food…"
                  value={input}
                  onChange={(e) => type(e.target.value)}
                />
              )}
              <button
                className="primary"
                aria-label={voice.draft ? undefined : "Send message"}
                disabled={!input.trim() || blocked || voice.recording}
              >
                <ArrowUp size={18} />{" "}
                {voice.draft
                  ? voice.spoken
                    ? "Send & listen"
                    : "Send voice draft"
                  : "Send"}
              </button>
            </form>
          </div>
        )}
      </section>
      <aside>{basket}</aside>
      <dialog ref={dialog} onClose={() => open(false)} aria-label="Mobile cart">
        {panel && (
          <>
            {notice && <p role="status">{notice}</p>}
            {basket}
          </>
        )}
      </dialog>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
