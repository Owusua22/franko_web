import ProductDetailSkeleton from "./Component/ProductDetailSkeleton";
import { productPageModule } from "./utils/productPageModule";
import { appStorage as localStorage } from "./utils/secureLocalStorageInit";
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { logoutCustomer } from "./Redux/Slice/customerSlice";

/* ==================== COMPONENTS ==================== */
import Nav from "./Component/Nav/Navbar";
import NoInternetPage from "./Component/NoInternet";
import ScrollToTop from "./Pages/ScrollToTop";

/* ==================== PUBLIC PAGES (CUSTOMER) ==================== */
const Home = lazy(() => import("./Pages/Home"));
const SearchResults = lazy(() => import("./Pages/SearchResults"));
// Static pages are route-lazy so their code (and shared vendors such as
// react-helmet / antd's Table) never lands in the initial bundle.
const About = lazy(() => import("./Pages/About"));
const Contact = lazy(() => import("./Pages/Contact"));
const BrandsPage = lazy(() => import("./Pages/Brands"));
const ShowroomProductsPage = lazy(() => import("./Pages/ShowRooomProducts"));
const Phones = lazy(() => import("./Pages/Phones"));
const ProductDescription = lazy(productPageModule);
const Cart = lazy(() => import("./Pages/Cart"));
const Laptops = lazy(() => import("./Pages/Laptops"));
const Fridge = lazy(() => import("./Pages/Fridge"));
const Television = lazy(() => import("./Pages/Television"));
const Speakers = lazy(() => import("./Pages/Speaker"));
const Accessories = lazy(() => import("./Pages/Accessories"));
const Appliances = lazy(() => import("./Pages/Appliances"));
const Combo = lazy(() => import("./Pages/Combo"));
const Airconditioners = lazy(() => import("./Pages/AC"));
const Checkout = lazy(() => import("./Pages/Checkout"));
const OrderReceived = lazy(() => import("./Pages/OrderReceived"));
const Locations = lazy(() => import("./Pages/Locations"));
const Cancellation = lazy(() => import("./Pages/OrderCancelled"));
const Account = lazy(() => import("./Pages/Account"));
const Products = lazy(() => import("./Pages/Products"));
const Terms = lazy(() => import("./Pages/Terms"));
// import PhoneSpeed from "./Pages/PhoneSpeed";
const Speed = lazy(() => import("./Pages/Speed"));
// import TelCheckout from "./Pages/TelCheckout";

const OrderHistory = lazy(() => import("./Pages/OrderHistory"));
const Wishlist = lazy(() => import("./Pages/Wishlist"));
const OrderSuccess = lazy(() => import("./Pages/OrderSucess"));

/* ==================== AGENT PAGES ==================== */
const AgentPage = lazy(() => import("./Pages/Agents/AgentPage/AgentPage"));
const AgentDashboard = lazy(() => import("./Pages/Agents/AgentPage/AgentDashboard"));
const AgentOrders = lazy(() => import("./Pages/Agents/AgentPage/AgentOrders"));
const CTP001ProductsPage = lazy(() => import("./Pages/Agents/AgentPage/CTP001ProductsPage"));

/* ═══════════════════════════════════════════════════════════════
   ROUTES THAT RENDER WITHOUT THE MAIN NAVBAR
═══════════════════════════════════════════════════════════════ */
const NAVBAR_HIDDEN_PREFIXES = ["/telecel-blackfriday", "/tel-cart", "/tel-checkout"];

const shouldHideNavbar = (pathname) =>
  NAVBAR_HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

/* ═══════════════════════════════════════════════════════════════
   SAFE STORAGE HELPERS
═══════════════════════════════════════════════════════════════ */
const safeGetFromStorage = (key) => {
  try {
    const data = localStorage.getItem(key);
    if (!data) return null;
    if (typeof data === "object" && data !== null) return data;
    if (typeof data === "string" && data === "[object Object]") {
      localStorage.removeItem(key);
      return null;
    }
    if (typeof data === "string") {
      try { return JSON.parse(data); } catch { return null; }
    }
    return data;
  } catch {
    return null;
  }
};

const safeSetToStorage = (key, value) => {
  try {
    if (!value) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) { console.error(`Error setting ${key} to storage:`, e); }
};

const cleanupCorruptedEntries = () => {
  try {
    ["customer", "user", "loginTime", "lastActivity"].forEach((key) => {
      const data = safeGetFromStorage(key);
      if (typeof data === "string" && data === "[object Object]") {
        localStorage.removeItem(key);
      }
    });
  } catch (e) { console.error("Error cleaning up entries:", e); }
};

cleanupCorruptedEntries();

const getUserRole = () => {
  try {
    const customer = safeGetFromStorage("customer");
    const user = safeGetFromStorage("user");
    if (!customer && !user) return null;
    if (user?.position === "agent") return "agent";
    if (customer?.isAgent === true) return "agent";
    return customer?.accountType || null;
  } catch { return null; }
};

/* ═══════════════════════════════════════════════════════════════
   AUTHENTICATION CHECKER COMPONENT
═══════════════════════════════════════════════════════════════ */
const AuthenticationChecker = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const customer = useSelector((state) => state.customer.currentCustomer);

  useEffect(() => {
    const checkAuthState = () => {
      try {
        if (customer && (!customer.accessToken || customer.accessToken === "")) {
          dispatch(logoutCustomer());
          safeSetToStorage("customer", null);
          navigate("/", { replace: true });
          return;
        }
        const storedCustomer = safeGetFromStorage("customer");
        if (customer && !storedCustomer) {
          safeSetToStorage("customer", customer);
        }
      } catch {
        cleanupCorruptedEntries();
      }
    };
    checkAuthState();
    const interval = setInterval(checkAuthState, 30000);
    return () => clearInterval(interval);
  }, [customer, dispatch, navigate]);

  return null;
};

/* ═══════════════════════════════════════════════════════════════
   PROTECTED ROUTE COMPONENT
═══════════════════════════════════════════════════════════════ */
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const userRole = getUserRole();
  if (!userRole || !allowedRoles.includes(userRole)) {
    return <Navigate to="/" replace />;
  }
  return children;
};

/* ═══════════════════════════════════════════════════════════════
   STORAGE & ACTIVITY MANAGER COMPONENT
═══════════════════════════════════════════════════════════════ */
const StorageManager = () => {
  useEffect(() => {
    cleanupCorruptedEntries();
    const updateActivity = () => {
      localStorage.setItem("lastActivityTimestamp", Date.now().toString());
    };
    updateActivity();
    let throttleTimer;
    const handleActivity = () => {
      if (throttleTimer) return;
      throttleTimer = setTimeout(() => {
        updateActivity();
        throttleTimer = null;
      }, 3000);
    };
    const activeEvents = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
    activeEvents.forEach(evt => window.addEventListener(evt, handleActivity, { passive: true }));
    const cleanupInterval = setInterval(() => {
      cleanupCorruptedEntries();
    }, 10 * 60 * 1000);
    const handleBeforeUnload = () => {
      try {
        const customer = safeGetFromStorage("customer");
        const user = safeGetFromStorage("user");
        if (customer && (!customer.accessToken || customer.accessToken === "")) safeSetToStorage("customer", null);
        if (user && (!user.accessToken || user.accessToken === "")) {
          safeSetToStorage("user", null);
          safeSetToStorage("loginTime", null);
          safeSetToStorage("lastActivity", null);
        }
      } catch (e) { console.error("Cleanup error:", e); }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      activeEvents.forEach(evt => window.removeEventListener(evt, handleActivity));
      if (throttleTimer) clearTimeout(throttleTimer);
      clearInterval(cleanupInterval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);
  return null;
};

/* ═══════════════════════════════════════════════════════════════
   MAIN APP COMPONENT
   KEY CHANGE: Product route is now slug-based
   - New URL: /product/samsung-galaxy-a56-5g
   - Old UUID URLs automatically redirect via ProductDescription
   - No backend change required
═══════════════════════════════════════════════════════════════ */
// The initial document PageView is sent by index.html. Track client-side
// navigations separately for the newly added pixel, without double counting the
// first render (including React StrictMode's development effect replay).
function MetaPageViews() {
  const { pathname, search } = useLocation();
  const lastPage = useRef(null);
  useEffect(() => {
    const page = pathname + search;
    if (lastPage.current !== null && lastPage.current !== page && typeof window.fbq === "function") {
      window.fbq("trackSingle", "1039651225691142", "PageView");
    }
    lastPage.current = page;
  }, [pathname, search]);
  return null;
}

/* ═══════════════════════════════════════════════════════════════
   BRONYA AKYEDEE PROMO MODAL
   Shown once per browser while the promo window is open.
   Never on the promo page itself, never after the promo ends.
═══════════════════════════════════════════════════════════════ */
// The "seen" flag uses a new key for the extension, so browsers that dismissed
// the original popup are shown the extended dates once.
const PROMO_MODAL_SEEN_KEY = "bronyaPromoExtendedModalSeen";
const PROMO_ROUTE = "/bronya-akyɛdeɛ";
// Promo runs through 2 January 2027 (GMT). Keep in sync with Pages/Speed.jsx.
const PROMO_END = Date.parse("2027-01-03T00:00:00Z");

const BronyaPromoModal = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);

  // Open once per browser. The "seen" flag is written at open time (not while
  // scheduling) so React StrictMode's double effect in development cannot
  // consume the flag without ever showing the modal.
  useEffect(() => {
    if (Date.now() >= PROMO_END) return undefined;
    if (safeGetFromStorage(PROMO_MODAL_SEEN_KEY)) return undefined;
    const timer = setTimeout(() => {
      safeSetToStorage(PROMO_MODAL_SEEN_KEY, "1");
      setIsOpen(true);
    }, 700);
    return () => clearTimeout(timer);
  }, []);

  // Lock scroll + Escape to close while the modal is open.
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => { if (event.key === "Escape") setIsOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const goToDeals = () => {
    setIsOpen(false);
    navigate(PROMO_ROUTE);
  };

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bronya-promo-title"
    >
      <style>{`
        @keyframes bronyaFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes bronyaCardIn { from { opacity: 0; transform: translateY(16px) scale(.96); } to { opacity: 1; transform: none; } }
        @keyframes bronyaRise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @keyframes bronyaSheen { 0%, 60% { transform: translateX(-140%) skewX(-20deg); } 100% { transform: translateX(320%) skewX(-20deg); } }
        .bronya-backdrop { animation: bronyaFade .25s ease-out backwards; }
        .bronya-card {
          max-height: calc(100vh - 2rem);
          max-height: calc(100dvh - 2rem);
          animation: bronyaCardIn .4s cubic-bezier(.22, 1, .36, 1) backwards;
        }
        .bronya-body > * { animation: bronyaRise .5s cubic-bezier(.22, 1, .36, 1) backwards; }
        .bronya-body > :nth-child(1) { animation-delay: .10s; }
        .bronya-body > :nth-child(2) { animation-delay: .16s; }
        .bronya-body > :nth-child(3) { animation-delay: .22s; }
        .bronya-body > :nth-child(4) { animation-delay: .28s; }
        .bronya-body > :nth-child(5) { animation-delay: .34s; }
        .bronya-body > :nth-child(6) { animation-delay: .40s; }
        .bronya-cta::after {
          content: "";
          position: absolute; top: 0; bottom: 0; left: 0; width: 35%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,.5), transparent);
          transform: translateX(-140%) skewX(-20deg);
          animation: bronyaSheen 3.4s ease-in-out 1.2s infinite;
          pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) {
          .bronya-backdrop, .bronya-card, .bronya-body > * { animation: none !important; }
          .bronya-cta::after { display: none; }
        }
      `}</style>

      <div
        className="bronya-backdrop absolute inset-0 bg-black/60"
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />

      <div
        className="bronya-card relative w-full max-w-[360px] overflow-x-hidden overflow-y-auto rounded-2xl border text-center text-white"
        style={{
          background: "linear-gradient(110deg,#004727 0%,#006738 55%,#006738 100%)",
          borderColor: "rgba(248,192,80,.45)",
          boxShadow: "0 24px 60px -16px rgba(0,0,0,.65), 0 0 0 5px rgba(248,192,80,.08)",
        }}
      >
        {/* Red/gold accent bar — same as the Bronya hero */}
        <div className="h-[3px]" style={{ background: "linear-gradient(90deg,#BF1E30,#F8C050,#BF1E30)" }} />

        {/* Soft gold glow behind the heading */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(70% 45% at 50% 0%, rgba(248,192,80,.2), transparent 70%)" }}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label="Close promo popup"
          className="absolute right-2 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div className="bronya-body relative px-6 pb-6 pt-10">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]"
            style={{ background: "#BF1E30" }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "#F8C050" }} aria-hidden="true" />
            Extended to Jan 2, 2027
          </span>

          <h2 id="bronya-promo-title" className="mt-4 text-xl font-extrabold leading-snug">
            Franko <span style={{ color: "#F8C050" }}>Bronya Akyɛdeɛ</span>{" "}
            <span className="block">is ongoing!</span>
          </h2>

          <div className="mt-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/80">Up to</p>
            <p className="text-[64px] font-extrabold leading-none tracking-tight" style={{ color: "#F8C050" }}>40%</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-white/80">Off selected products</p>
          </div>

          <div className="mx-auto mt-5 flex w-28 items-center gap-2" aria-hidden="true">
            <span className="h-px flex-1" style={{ background: "linear-gradient(90deg,transparent,#F8C050)" }} />
            <span className="h-1.5 w-1.5 rotate-45" style={{ background: "#F8C050" }} />
            <span className="h-px flex-1" style={{ background: "linear-gradient(90deg,#F8C050,transparent)" }} />
          </div>

          <p className="mt-4 text-[13px] leading-relaxed text-white/85">
            Shop more and pay less this festive season, with free delivery within
            Accra &amp; Kumasi on online orders.
          </p>

          <button
            type="button"
            onClick={goToDeals}
            className="bronya-cta group relative mt-5 inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-full px-4 py-3 text-sm font-extrabold transition active:scale-[0.98]"
            style={{ background: "#F8C050", color: "#181818", boxShadow: "0 10px 24px -10px rgba(248,192,80,.7)" }}
          >
            Shop Now
            <svg viewBox="0 0 24 24" className="h-4 w-4 transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { pathname } = useLocation();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (!isOnline) {
    return <NoInternetPage />;
  }

  return (
    <>
      <MetaPageViews />
      <StorageManager />
      <AuthenticationChecker />
      {!shouldHideNavbar(pathname) && <Nav />}
      <ScrollToTop />
      <BronyaPromoModal />

      <Suspense key={pathname} fallback={pathname.startsWith("/product/") ? <ProductDetailSkeleton /> : null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<SearchResults />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/phones" element={<Phones />} />
          <Route path="/computers" element={<Laptops />} />
          <Route path="/refrigerator" element={<Fridge />} />
          <Route path="/television" element={<Television />} />
          <Route path="/speakers" element={<Speakers />} />
          <Route path="/accessories" element={<Accessories />} />
          <Route path="/appliances" element={<Appliances />} />
          <Route path="/washing-machine" element={<Combo />} />
          <Route path="/air-condition" element={<Airconditioners />} />
          <Route path="/cart/:cartId" element={<Cart />} />

          {/* ═══════════════════════════════════════════════════
              PRODUCT ROUTE - SLUG MIGRATION
              New canonical path uses product-name slug:
                /product/samsung-galaxy-a56-5g

              Legacy UUID path continues to work and is handled
              inside ProductDescription with a client-side redirect
              + server 301 (see SEO_MIGRATION_GUIDE.md).
              Keep the single route below - it matches BOTH
              slugs and UUIDs (UUID = just another string).
          ═══════════════════════════════════════════════════ */}
          <Route path="/product/:slug" element={<Suspense key={pathname} fallback={<ProductDetailSkeleton />}><ProductDescription /></Suspense>} />

          <Route path="showroom/:showRoomID" element={<ShowroomProductsPage />} />
          <Route path="/order-history" element={<OrderHistory />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/brand/:brandId" element={<BrandsPage />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/products" element={<Products />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order-received" element={<OrderReceived />} />
          <Route path="/order-success/:orderId" element={<OrderSuccess />} />
          <Route path="/account" element={<Account />} />
          <Route path="/bronya-akyɛdeɛ" element={<Speed />} />
          {/* <Route path="/telecel-blackfriday" element={<PhoneSpeed />} /> 
          <Route path="/tel-checkout" element={<TelCheckout />} /> */}

          <Route path="/shops" element={<Locations />} />
          <Route path="/order-cancelled" element={<Cancellation />} />

          <Route path="/agent/*" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage /></ProtectedRoute>} />
          <Route path="/agent/dashboard" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><AgentDashboard /></AgentPage></ProtectedRoute>} />
          <Route path="/agent/orders" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><AgentOrders /></AgentPage></ProtectedRoute>} />
          <Route path="/agent/order-placement" element={<ProtectedRoute allowedRoles={["agent"]}><AgentPage><CTP001ProductsPage /></AgentPage></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default App;