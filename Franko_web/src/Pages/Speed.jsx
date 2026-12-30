import { getProductUrl } from "../utils/productSlug";
import { PRODUCT_PLACEHOLDER } from "../utils/imagePlaceholder";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet";
import {
  FunnelIcon,
  XMarkIcon,
  TagIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ArrowsUpDownIcon,
  TruckIcon,
  BuildingStorefrontIcon,
  CalendarDaysIcon,
} from "@heroicons/react/24/outline";
import {
  ShoppingCartIcon,
  CheckIcon,
  CheckCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/solid";

import { fetchProductsByShowroom } from "../Redux/Slice/productSlice";
import { useIncrementalList } from "../hooks/useIncrementalList";
import { elementTop, scrollToY } from "../utils/scrollTo";
import useAddToCart from "../Component/Cart";

/* ============================ CONFIG ============================ */

const SHOWROOM_ID = "ce4c8b01-753a-4057-8c64-6aeefde2f656";
const PRODUCTS_PER_PAGE = 12;
const MAX_PRICE = 200000;
const BROWSE_ALL_URL = "/";

// Accra uses GMT all year. The end timestamp includes the whole of Jan 2, 2027.
const PROMO_START = Date.parse("2026-12-23T00:00:00Z");
const PROMO_END = Date.parse("2027-01-03T00:00:00Z");
const LAUNCH_LABEL = "Extended: December 23rd, 2026 – January 2nd, 2027";

// Palette sampled from the supplied Bronya Akyɛdeɛ artwork.
const COLORS = {
  green: "#006738",
  greenDark: "#004727",
  greenLight: "#006738",
  red: "#BF1E30",
  gold: "#F8C050",
  goldLight: "#FFD77A",
  white: "#FFFFFF",
  charcoal: "#181818",
};

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "price-low", label: "Price: Low to High" },
  { value: "price-high", label: "Price: High to Low" },
  { value: "discount", label: "Biggest Discount" },
  { value: "name-az", label: "Name: A to Z" },
  { value: "name-za", label: "Name: Z to A" },
];
const DEFAULT_SORT = "newest";

const TEASERS = {
  before: [
    "Bronya Akyɛdeɛ starts December 23rd, 2026 — now extended until January 2nd, 2027.",
    "Get ready to shop more and pay less this festive season!",
    "Up to 40% off selected products from Dec 23rd, 2026 through Jan 2nd, 2027.",
  ],
  live: [
    "Promo extended — up to 40% OFF through January 2nd, 2027.",
    "Free delivery within Accra & Kumasi for online orders.",
    "More time to celebrate & save — deals across all Franko branches.",
  ],
  ended: ["Bronya Akyɛdeɛ has ended — thank you for shopping with Franko."],
};

/* ============================ HELPERS ============================ */

const pad = (n) => String(n ?? 0).padStart(2, "0");
const getPhase = (now) =>
  now < PROMO_START ? "before" : now < PROMO_END ? "live" : "ended";

const formatPrice = (price) => {
  const value = Number(price);
  if (!Number.isFinite(value)) return "GH₵0.00";
  return `GH₵${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const getImageUrl = (path) => {
  if (!path) return PRODUCT_PLACEHOLDER;
  if (path.includes("\\")) {
    return `https://testing.frankotrading.com/Media/Products_Images/${path.split("\\").pop()}`;
  }
  return path;
};

const getDiscount = (product) => {
  const price = Number(product.price) || 0;
  const oldPrice = Number(product.oldPrice) || 0;
  return oldPrice > price && oldPrice > 0
    ? Math.round(((oldPrice - price) / oldPrice) * 100)
    : 0;
};

const sortProducts = (list, sortBy) => {
  const byDate = (p) => new Date(p.dateCreated || 0).getTime();
  const byPrice = (p) => Number(p.price) || 0;
  const byName = (p) => p.productName || "";
  const sorters = {
    newest: (a, b) => byDate(b) - byDate(a),
    oldest: (a, b) => byDate(a) - byDate(b),
    "price-low": (a, b) => byPrice(a) - byPrice(b),
    "price-high": (a, b) => byPrice(b) - byPrice(a),
    discount: (a, b) => getDiscount(b) - getDiscount(a),
    "name-az": (a, b) => byName(a).localeCompare(byName(b)),
    "name-za": (a, b) => byName(b).localeCompare(byName(a)),
  };
  return [...list].sort(sorters[sortBy] || sorters.newest);
};

const useCountdown = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const phase = getPhase(now);
  const target = phase === "before" ? PROMO_START : PROMO_END;
  const diff = phase === "ended" ? 0 : Math.max(0, target - now);

  return {
    phase,
    isEventDay: phase === "live",
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
};

/* ============================ SMALL PIECES ============================ */

const Notification = ({ message, type, visible, onClose }) => {
  useEffect(() => {
    if (!visible || !message) return undefined;
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [visible, message, onClose]);

  if (!visible || !message) return null;
  const Icon = type === "success" ? CheckCircleIcon : XCircleIcon;

  return (
    <div
      className="fixed top-3 left-3 right-3 sm:left-auto sm:right-4 sm:top-4 z-[9999] sm:max-w-sm animate-[baSlideIn_0.25s_ease-out]"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      role="status"
      aria-live="polite"
    >
      <div
        className="flex items-center gap-2.5 px-4 py-3 rounded shadow-lg text-xs sm:text-sm font-medium text-white"
        style={{ background: type === "success" ? COLORS.green : COLORS.red }}
      >
        <Icon className="w-5 h-5 flex-shrink-0" />
        <span className="min-w-0">{message}</span>
        <button
          type="button"
          onClick={onClose}
          className="ml-auto -mr-1 p-1 text-lg leading-none text-white/70 hover:text-white"
          aria-label="Close notification"
        >
          ×
        </button>
      </div>
    </div>
  );
};

const SkeletonCard = () => (
  <div className="bg-white border border-[#e5e7eb] rounded overflow-hidden">
    <div className="aspect-[4/3] bg-gradient-to-r from-[#E6F1EC] via-[#F7FAF9] to-[#E6F1EC] animate-pulse" />
    <div className="p-2.5 space-y-2">
      <div className="h-3 w-4/5 rounded bg-[#D5E8DF] animate-pulse" />
      <div className="h-4 w-2/5 rounded bg-[#D5E8DF] animate-pulse" />
      <div className="h-9 w-full rounded bg-[#E9F8F0] animate-pulse" />
    </div>
  </div>
);

const AnimatedTechCart = () => (
  <div className="relative inline-flex items-center justify-center mb-5">
    <div
      className="relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center overflow-hidden rounded-full shadow-md"
      style={{ background: COLORS.green, border: `2px solid ${COLORS.gold}` }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${COLORS.gold} 0%, transparent 70%)`,
        }}
      />
      <svg
        viewBox="0 0 120 110"
        fill="none"
        className="relative z-10 h-20 w-20 sm:h-24 sm:w-24"
        aria-hidden="true"
      >
        <line
          x1="8"
          y1="48"
          x2="22"
          y2="48"
          stroke={COLORS.gold}
          strokeWidth="2.5"
          strokeLinecap="round"
          className="ba-speed-1"
        />
        <line
          x1="4"
          y1="62"
          x2="20"
          y2="62"
          stroke={COLORS.red}
          strokeWidth="2.5"
          strokeLinecap="round"
          className="ba-speed-2"
        />
        <line
          x1="10"
          y1="76"
          x2="24"
          y2="76"
          stroke={COLORS.gold}
          strokeWidth="2.5"
          strokeLinecap="round"
          className="ba-speed-1"
        />
        <g className="ba-cart-drive">
          <g className="ba-item-float-1">
            <rect
              x="36"
              y="22"
              width="28"
              height="20"
              rx="2.5"
              transform="rotate(-8 36 22)"
              fill={COLORS.greenDark}
              stroke={COLORS.gold}
              strokeWidth="2"
            />
            <rect
              x="39"
              y="25"
              width="22"
              height="14"
              rx="1"
              transform="rotate(-8 39 25)"
              fill={COLORS.greenLight}
            />
          </g>
          <g className="ba-item-float-2">
            <path
              d="M62 34 C62 21, 80 21, 80 34"
              stroke={COLORS.gold}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <rect x="59" y="31" width="5" height="9" rx="2.5" fill={COLORS.red} />
            <rect x="78" y="31" width="5" height="9" rx="2.5" fill={COLORS.red} />
          </g>
          <g className="ba-item-float-3">
            <rect
              x="74"
              y="24"
              width="16"
              height="27"
              rx="3"
              transform="rotate(10 74 24)"
              fill={COLORS.greenDark}
              stroke={COLORS.white}
              strokeWidth="2"
            />
            <rect
              x="76.5"
              y="27"
              width="11"
              height="20"
              rx="1.5"
              transform="rotate(10 76.5 27)"
              fill={COLORS.red}
            />
          </g>
          <path
            d="M18 32 H27 L36 70 H88"
            stroke={COLORS.white}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M30 40 H96 L89 64 H35 Z"
            fill={COLORS.greenDark}
            stroke={COLORS.gold}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M48 41 46 63 M64 41 63 63 M80 41 77 63 M33 52 H92"
            stroke={COLORS.gold}
            strokeWidth="1.5"
            strokeOpacity=".55"
          />
          <circle
            cx="43"
            cy="80"
            r="7"
            fill={COLORS.charcoal}
            stroke={COLORS.white}
            strokeWidth="3"
          />
          <circle cx="43" cy="80" r="2.5" fill={COLORS.gold} />
          <circle
            cx="81"
            cy="80"
            r="7"
            fill={COLORS.charcoal}
            stroke={COLORS.white}
            strokeWidth="3"
          />
          <circle cx="81" cy="80" r="2.5" fill={COLORS.gold} />
        </g>
      </svg>
    </div>
    <span
      className="absolute -bottom-1 -right-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white ring-2 ring-white shadow-sm"
      style={{ background: COLORS.red }}
    >
      UP TO 40%
    </span>
  </div>
);

const FilterChip = ({ label, onRemove }) => (
  <button
    type="button"
    onClick={onRemove}
    className="group inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full text-xs font-medium text-white transition"
    style={{ background: COLORS.green }}
  >
    <span className="max-w-[45vw] truncate">{label}</span>
    <XMarkIcon className="w-3.5 h-3.5 text-white/70 group-hover:text-white" />
  </button>
);

const TimeUnit = ({ value, label }) => (
  <div
    className="min-w-[34px] sm:min-w-[38px] rounded-md py-1 px-1.5 text-center"
    style={{ background: COLORS.greenDark, border: "1px solid rgba(255,255,255,.2)" }}
  >
    <span
      className="block text-[11px] sm:text-xs font-bold leading-none tabular-nums"
      style={{ color: COLORS.gold }}
    >
      {pad(value)}
    </span>
    <span className="block text-[6px] sm:text-[7px] mt-0.5 font-medium uppercase tracking-wider text-white/70">
      {label}
    </span>
  </div>
);

const CountdownRow = ({ countdown }) => (
  <>
    {countdown.days > 0 && (
      <>
        <TimeUnit value={countdown.days} label="DAYS" />
        <span className="text-white/50 text-[10px]">:</span>
      </>
    )}
    <TimeUnit value={countdown.hours} label="HRS" />
    <span className="text-white/50 text-[10px]">:</span>
    <TimeUnit value={countdown.minutes} label="MIN" />
    <span className="text-white/50 text-[10px]">:</span>
    <TimeUnit value={countdown.seconds} label="SEC" />
  </>
);

const SortSelect = ({ value, onChange, id, className = "" }) => (
  <div className={`relative ${className}`}>
    <label htmlFor={id} className="sr-only">
      Sort products
    </label>
    <ArrowsUpDownIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full appearance-none pl-8 pr-8 py-2 rounded bg-white border border-[#e5e7eb] text-[13px] font-semibold text-[#1a1a1a] outline-none focus:border-[#006738] cursor-pointer"
    >
      {SORT_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <ChevronDownIcon className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
  </div>
);

const BrowseButton = ({ onClick, className = "", style }) => (
  <button
    type="button"
    onClick={onClick}
    style={style}
    className={`inline-flex items-center justify-center gap-1 font-semibold transition active:scale-[0.98] ${className}`}
  >
    Browse Store <ChevronRightIcon className="w-3.5 h-3.5" />
  </button>
);

/* ============================ PRODUCT CARD ============================ */

const ProductCard = memo(function ProductCard({
  product,
  disabled,
  loading,
  justAdded,
  onAdd,
  onOpen,
}) {
  const price = Number(product.price) || 0;
  const oldPrice = Number(product.oldPrice) || 0;
  const soldOut = Number(product.stock) === 0;
  const discount = getDiscount(product);
  const name = product.productName || "Unnamed product";

  return (
    <article className="group flex flex-col bg-white border border-[#e5e7eb] rounded overflow-hidden transition hover:border-[#006738] hover:shadow-sm">
      <div
        className="relative aspect-[4/3] flex items-center justify-center p-3 cursor-pointer bg-white"
        onClick={() => onOpen(product)}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen(product);
          }
        }}
        aria-label={`View ${name}`}
      >
        {soldOut && (
          <span
            className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 text-[10px] font-semibold rounded text-white"
            style={{ background: COLORS.charcoal }}
          >
            Sold out
          </span>
        )}
        <img
          src={getImageUrl(product.productImage)}
          alt={name}
          loading="lazy"
          decoding="async"
          width={400}
          height={300}
          className={`h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${
            soldOut ? "opacity-50 grayscale" : ""
          }`}
        />
      </div>
      <div className="flex flex-col flex-1 gap-1.5 p-3 border-t border-neutral-100">
        <h3 className="text-[15px] font-semibold text-[#1a1a1a] leading-[1.35] line-clamp-2 min-h-[40.5px]">
          {name}
        </h3>
        <div className="flex items-baseline flex-wrap gap-x-2">
          <span className="text-[15px] font-black" style={{ color: COLORS.red }}>
            {formatPrice(price)}
          </span>
          {discount > 0 && (
            <span className="text-[12px] text-[#9ca3af] line-through">
              {formatPrice(oldPrice)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onAdd(product)}
          disabled={disabled || soldOut}
          aria-label={soldOut ? `${name} is sold out` : `Add ${name} to cart`}
          className={`mt-auto min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded px-2 text-[13px] font-bold transition active:scale-[0.98] disabled:cursor-not-allowed ${
            soldOut
              ? "bg-neutral-100 text-neutral-400"
              : justAdded
              ? "text-white"
              : "text-white hover:brightness-110"
          }`}
          style={
            !soldOut
              ? { background: justAdded ? COLORS.greenLight : COLORS.green }
              : undefined
          }
        >
          {soldOut ? (
            "Sold out"
          ) : justAdded ? (
            <>
              <CheckIcon className="w-4 h-4" /> Added
            </>
          ) : loading ? (
            "Adding…"
          ) : (
            <>
              <ShoppingCartIcon
                className="w-3.5 h-3.5"
                style={{ color: COLORS.gold }}
              />{" "}
              Add to cart
            </>
          )}
        </button>
      </div>
    </article>
  );
});

/* ============================ MAIN PAGE ============================ */

const Speed = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { productsByShowroom = {}, loading } = useSelector(
    (state) => state.products
  );
  const { addProductToCart, loading: cartLoading } = useAddToCart();

  const countdown = useCountdown();
  const { phase, isEventDay } = countdown;
  const isTeaser = phase === "before";

  const [teaserIndex, setTeaserIndex] = useState(0);
  const [teaserVisible, setTeaserVisible] = useState(true);
  const [recentlyAdded, setRecentlyAdded] = useState(() => new Set());
  const [addingIds, setAddingIds] = useState(() => new Set());
  const [inputPrice, setInputPrice] = useState({ min: 0, max: MAX_PRICE });
  const [priceRange, setPriceRange] = useState([0, MAX_PRICE]);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [brand, setBrand] = useState("");
  const [sortBy, setSortBy] = useState(DEFAULT_SORT);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [notice, setNotice] = useState({
    message: "",
    type: "success",
    visible: false,
  });
  const gridTopRef = useRef(null);

  const teaserLines = TEASERS[phase];
  const activeLine = teaserLines[teaserIndex] || teaserLines[0];
  const products = useMemo(
    () => productsByShowroom?.[SHOWROOM_ID] || [],
    [productsByShowroom]
  );
  const brands = useMemo(
    () =>
      [...new Set(products.map((product) => product.brandName).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b)
      ),
    [products]
  );

  const showNotice = useCallback(
    (message, type = "success") => setNotice({ message, type, visible: true }),
    []
  );
  const hideNotice = useCallback(
    () => setNotice((previous) => ({ ...previous, visible: false })),
    []
  );

  useEffect(() => {
    if (teaserLines.length < 2) return undefined;
    let swapTimer;
    const interval = setInterval(() => {
      setTeaserVisible(false);
      swapTimer = setTimeout(() => {
        setTeaserIndex((index) => (index + 1) % teaserLines.length);
        setTeaserVisible(true);
      }, 220);
    }, 3500);
    return () => {
      clearInterval(interval);
      clearTimeout(swapTimer);
    };
  }, [teaserLines.length]);

  useEffect(() => {
    setTeaserIndex(0);
    setTeaserVisible(true);
  }, [phase]);

  // Always fetch the showroom products — including during the pre-launch
  // teaser — so the grid is populated as soon as the page opens.
  useEffect(() => {
    let active = true;
    const request = dispatch(fetchProductsByShowroom(SHOWROOM_ID));
    if (request?.then) {
      request.then(() => {
        if (active) setHasLoadedOnce(true);
      });
    } else {
      setHasLoadedOnce(true);
    }
    return () => {
      active = false;
    };
  }, [dispatch]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const scrollToGrid = useCallback(() => {
    const node = gridTopRef.current;
    if (!node) return;
    scrollToY(elementTop(node, 84));
  }, []);

  const filteredProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      const price = Number(product.price) || 0;
      return (
        price >= priceRange[0] &&
        price <= priceRange[1] &&
        (!discountedOnly || getDiscount(product) > 0) &&
        (!brand || product.brandName === brand)
      );
    });
    return sortProducts(filtered, sortBy);
  }, [products, priceRange, discountedOnly, brand, sortBy]);

  // Infinite scroll reveals products incrementally as the customer scrolls.
  const {
    visibleCount,
    sentinelRef,
    hasMore,
    reset: resetVisible,
    savePosition,
  } = useIncrementalList(
    filteredProducts.length,
    PRODUCTS_PER_PAGE,
    `showroom:${SHOWROOM_ID}`
  );
  const currentProducts = filteredProducts.slice(0, visibleCount);

  const priceIsDefault = priceRange[0] === 0 && priceRange[1] === MAX_PRICE;
  const filtersActive =
    !priceIsDefault ||
    discountedOnly ||
    Boolean(brand) ||
    sortBy !== DEFAULT_SORT;
  const activeFilterCount = [
    !priceIsDefault,
    discountedOnly,
    Boolean(brand),
  ].filter(Boolean).length;

  const isInitialLoading = !hasLoadedOnce && products.length === 0;
  const hasProducts = !isInitialLoading && products.length > 0;
  const hasNoResults =
    hasLoadedOnce && !loading && filteredProducts.length === 0;
  const dealsLabel = isInitialLoading
    ? ""
    : `${filteredProducts.length} ${
        filteredProducts.length === 1 ? "deal" : "deals"
      }`;

  const handleSortChange = useCallback(
    (value) => {
      setSortBy(value);
      resetVisible();
      scrollToGrid();
    },
    [scrollToGrid, resetVisible]
  );

  const applyPriceFilter = () => {
    const min = Math.max(0, Number(inputPrice.min) || 0);
    const max = Math.min(MAX_PRICE, Number(inputPrice.max) || MAX_PRICE);
    setPriceRange([Math.min(min, max), Math.max(min, max)]);
    resetVisible();
    setDrawerOpen(false);
    scrollToGrid();
  };

  const removePrice = () => {
    setInputPrice({ min: 0, max: MAX_PRICE });
    setPriceRange([0, MAX_PRICE]);
    resetVisible();
  };

  const resetFilters = () => {
    removePrice();
    setDiscountedOnly(false);
    setBrand("");
    setSortBy(DEFAULT_SORT);
    setDrawerOpen(false);
  };

  const goBrowse = useCallback(() => navigate(BROWSE_ALL_URL), [navigate]);
  const openProduct = useCallback(
    (product) => {
      savePosition();
      navigate(getProductUrl(product));
    },
    [navigate, savePosition]
  );

  const handleAddToCart = useCallback(
    async (product) => {
      const id = product.productID || product.id;
      setAddingIds((previous) => new Set(previous).add(id));
      try {
        await addProductToCart(product);
        showNotice("Added to cart", "success");
        setRecentlyAdded((previous) => new Set(previous).add(id));
        setTimeout(() => {
          setRecentlyAdded((previous) => {
            const next = new Set(previous);
            next.delete(id);
            return next;
          });
        }, 1600);
      } catch {
        showNotice("Item already exists in the cart", "error");
      } finally {
        setAddingIds((previous) => {
          const next = new Set(previous);
          next.delete(id);
          return next;
        });
      }
    },
    [addProductToCart, showNotice]
  );

  const panel = "bg-white border border-[#e5e7eb] rounded p-4";
  const priceInputClass =
    "w-full pl-6 pr-2 py-2 border border-[#e5e7eb] rounded text-[14px] outline-none focus:border-[#006738]";

  const renderFilters = () => (
    <div className="flex flex-col gap-3">
      <div className={panel}>
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
          Sort by
        </h3>
        <SortSelect
          id="bronya-sort-drawer"
          value={sortBy}
          onChange={(value) => {
            setSortBy(value);
            resetVisible();
          }}
        />
      </div>

      <div className={panel}>
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
          Price range
        </h3>
        <div className="grid grid-cols-2 gap-2 mb-3">
          {["min", "max"].map((key) => (
            <label
              key={key}
              className="text-[10px] font-semibold uppercase text-neutral-400"
            >
              {key}
              <div className="relative mt-1">
                <span className="absolute left-2.5 top-2 text-xs text-neutral-400">
                  ₵
                </span>
                <input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={inputPrice[key]}
                  onChange={(e) =>
                    setInputPrice((previous) => ({
                      ...previous,
                      [key]: e.target.value,
                    }))
                  }
                  className={priceInputClass}
                />
              </div>
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={applyPriceFilter}
          className="w-full min-h-[40px] rounded text-xs font-bold text-white transition hover:brightness-110"
          style={{ background: COLORS.green }}
        >
          Apply
        </button>
      </div>

      <div className={`${panel} flex items-center justify-between gap-3`}>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#181818]">
          <TagIcon className="h-4 w-4" style={{ color: COLORS.red }} />
          <span>Discounted only</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={discountedOnly}
          onClick={() => {
            setDiscountedOnly((value) => !value);
            resetVisible();
          }}
          className={`relative w-10 h-5 rounded-full p-0.5 transition-colors ${
            discountedOnly ? "bg-[#BF1E30]" : "bg-neutral-200"
          }`}
        >
          <span
            className={`block w-4 h-4 rounded-full bg-white transition-transform ${
              discountedOnly ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>

      {brands.length > 0 && (
        <div className={panel}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2.5">
            Brands
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {brands.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => {
                  setBrand(brand === item ? "" : item);
                  resetVisible();
                }}
                className={`px-2.5 py-1.5 text-xs rounded border font-medium transition ${
                  brand === item
                    ? "text-white border-transparent"
                    : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400"
                }`}
                style={brand === item ? { background: COLORS.green } : undefined}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {filtersActive && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full min-h-[40px] text-xs font-semibold hover:underline"
          style={{ color: COLORS.red }}
        >
          Reset all filters
        </button>
      )}
    </div>
  );

  const gridClass =
    "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4";

  return (
    <>
      <Helmet>
        <title>
          Bronya Akyɛdeɛ Extended — Up to 40% Off Until Jan 2, 2027 | Franko Trading
        </title>
        <meta
          name="description"
          content="Celebrate the festive season with Franko Bronya Akyɛdeɛ, extended through January 2nd, 2027. Enjoy up to 40% off selected products and free delivery within Accra and Kumasi on online orders."
        />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
      </Helmet>

      <style>{`
        @keyframes baSlideIn { from { transform: translateY(-10px); opacity: 0; } to { transform:none; opacity:1; } }
        @keyframes baPop { 0% { transform:scale(.85);opacity:0 } 100% { transform:scale(1);opacity:1 } }
        @keyframes baSheetUp { from { transform:translateY(100%) } to { transform:none } }
        @keyframes baCartDrive { 0%,100% {transform:translate(0,0)} 50% {transform:translate(3px,-2px)} }
        @keyframes baItemFloat { 0%,100% {transform:translateY(0)} 50% {transform:translateY(-3.5px)} }
        @keyframes baSpeedLine { 0%,100% {opacity:.25;transform:translateX(0)} 50% {opacity:.9;transform:translateX(-4px)} }
        .ba-sheet{animation:baSheetUp .25s cubic-bezier(.22,1,.36,1)}
        .ba-cart-drive{animation:baCartDrive 2s ease-in-out infinite}
        .ba-item-float-1{animation:baItemFloat 2.2s ease-in-out infinite}
        .ba-item-float-2{animation:baItemFloat 2.2s ease-in-out .3s infinite}
        .ba-item-float-3{animation:baItemFloat 2.2s ease-in-out .6s infinite}
        .ba-speed-1{animation:baSpeedLine 1.4s ease-in-out infinite}
        .ba-speed-2{animation:baSpeedLine 1.4s ease-in-out .4s infinite}
        @media(prefers-reduced-motion:reduce){
          .ba-cart-drive,.ba-item-float-1,.ba-item-float-2,.ba-item-float-3,.ba-speed-1,.ba-speed-2{animation:none!important}
        }
        .ba-scroll input,.ba-scroll select{font-size:16px}
        @media(min-width:640px){.ba-scroll input,.ba-scroll select{font-size:inherit}}
      `}</style>

      <Notification
        message={notice.message}
        type={notice.type}
        visible={notice.visible}
        onClose={hideNotice}
      />

      <div
        className="ba-scroll min-h-screen text-[#181818]"
        style={{ background: "#F7F7F5" }}
      >
        <div className="mx-auto w-full max-w-[1800px] px-2.5 sm:px-6 lg:px-8 py-3 sm:py-6">
          {/* Bronya Akyɛdeɛ promotional hero */}
          <header
            className="relative overflow-hidden rounded p-3.5 sm:px-6 sm:py-5 text-white border"
            style={{
              background: `linear-gradient(110deg,${COLORS.greenDark},${COLORS.green},${COLORS.greenLight})`,
              borderColor: "rgba(255,255,255,.18)",
            }}
          >
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[4px]"
              style={{
                background: `linear-gradient(90deg,${COLORS.red},${COLORS.gold},${COLORS.red})`,
              }}
            />
            <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between md:justify-start gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span
                      className="px-1.5 py-0.5 rounded text-white text-[9px] sm:text-[10px] font-bold uppercase tracking-wider"
                      style={{ background: COLORS.red }}
                    >
                      Extended · Until Jan 2, 2027
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        background: "rgba(248,192,80,.2)",
                        color: COLORS.gold,
                      }}
                    >
                      Up to 40% off
                    </span>
                  </div>
                  <BrowseButton
                    onClick={goBrowse}
                    className="md:hidden px-2.5 py-1 rounded text-[13px] font-bold flex-shrink-0"
                    style={{ background: COLORS.gold, color: COLORS.charcoal }}
                  />
                </div>
                <h1 className="mt-1.5 text-base sm:text-xl lg:text-2xl font-extrabold tracking-tight leading-snug">
                  Franko{" "}
                  <span style={{ color: COLORS.gold }}>Bronya Akyɛdeɛ</span>
                </h1>
                <p
                  className={`mt-0.5 text-[11px] sm:text-xs text-white/85 truncate transition-opacity duration-200 ${
                    teaserVisible ? "opacity-100" : "opacity-0"
                  }`}
                >
                  {activeLine}
                </p>
              </div>
              <div className="flex items-center justify-between md:justify-end gap-3 pt-2.5 md:pt-0 border-t border-white/20 md:border-0">
                {phase !== "ended" && (
                  <div className="flex items-center justify-between w-full md:w-auto gap-2">
                    <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-white/75">
                      {isEventDay ? "Ends in" : "Starts in"}
                    </span>
                    <div className="flex items-center gap-1">
                      <CountdownRow countdown={countdown} />
                    </div>
                  </div>
                )}
                <BrowseButton
                  onClick={goBrowse}
                  className="hidden md:inline-flex px-3.5 py-2 rounded text-xs flex-shrink-0"
                  style={{ background: COLORS.gold, color: COLORS.charcoal }}
                />
              </div>
            </div>
            <div className="relative hidden sm:flex mt-3.5 pt-3 border-t border-white/20 flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDaysIcon
                  className="w-3.5 h-3.5"
                  style={{ color: COLORS.gold }}
                />
                {LAUNCH_LABEL}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <TruckIcon
                  className="w-3.5 h-3.5"
                  style={{ color: COLORS.gold }}
                />
                Free delivery in Accra &amp; Kumasi · online orders only
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BuildingStorefrontIcon
                  className="w-3.5 h-3.5"
                  style={{ color: COLORS.gold }}
                />
                Deals across all Franko branches
              </span>
            </div>
          </header>

          {hasProducts && (
            <div className="sticky top-0 z-30 lg:hidden -mx-2.5 sm:-mx-6 px-2.5 sm:px-6 py-2 mt-2.5 bg-[#F7F7F5]/95 backdrop-blur-sm border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded text-white text-xs font-semibold"
                  style={{ background: COLORS.green }}
                >
                  <FunnelIcon className="w-4 h-4" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span
                      className="ml-0.5 px-1.5 rounded-full text-[10px] font-bold text-white"
                      style={{ background: COLORS.red }}
                    >
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                <SortSelect
                  id="bronya-sort-toolbar"
                  value={sortBy}
                  onChange={handleSortChange}
                  className="flex-1 min-w-0"
                />
              </div>
            </div>
          )}

          {hasProducts && drawerOpen && (
            <div
              className="fixed inset-0 z-50 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Filters"
            >
              <div
                className="absolute inset-0 bg-black/50"
                onClick={() => setDrawerOpen(false)}
              />
              <div className="ba-sheet absolute inset-x-0 bottom-0 max-h-[82vh] bg-[#F7F7F5] rounded-t-2xl overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-4 py-3.5 bg-white border-b border-neutral-200">
                  <span className="text-sm font-bold text-[#181818]">
                    Filters &amp; Sort
                  </span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="p-1 text-neutral-500 hover:text-[#181818]"
                    aria-label="Close filters"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                  {renderFilters()}
                </div>
                <div className="grid grid-cols-2 gap-2.5 p-4 bg-white border-t border-neutral-200">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[42px] rounded border border-neutral-200 text-xs font-semibold text-neutral-700"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetVisible();
                      setDrawerOpen(false);
                      scrollToGrid();
                    }}
                    className="min-h-[42px] rounded text-white text-xs font-bold"
                    style={{ background: COLORS.green }}
                  >
                    Show {filteredProducts.length} deals
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-6 mt-4 sm:mt-5">
            {hasProducts && (
              <aside className="hidden lg:block w-60 flex-shrink-0">
                <div className="sticky top-5">{renderFilters()}</div>
              </aside>
            )}

            <main className="flex-1 min-w-0">
              <div ref={gridTopRef} className="scroll-mt-20" />

              {hasProducts && (
                <div className="hidden lg:flex items-center justify-between gap-4 mb-4">
                  <p className="text-xs text-neutral-500">
                    <span className="font-bold text-[#181818]">
                      {dealsLabel}
                    </span>
                  </p>
                  <SortSelect
                    id="bronya-sort-desktop"
                    value={sortBy}
                    onChange={handleSortChange}
                    className="w-52"
                  />
                </div>
              )}

              {hasProducts && filtersActive && (
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {!priceIsDefault && (
                    <FilterChip
                      label={`${formatPrice(priceRange[0])} – ${formatPrice(
                        priceRange[1]
                      )}`}
                      onRemove={removePrice}
                    />
                  )}
                  {discountedOnly && (
                    <FilterChip
                      label="Discounted only"
                      onRemove={() => setDiscountedOnly(false)}
                    />
                  )}
                  {brand && (
                    <FilterChip label={brand} onRemove={() => setBrand("")} />
                  )}
                  {sortBy !== DEFAULT_SORT && (
                    <FilterChip
                      label={
                        SORT_OPTIONS.find((option) => option.value === sortBy)
                          ?.label
                      }
                      onRemove={() => setSortBy(DEFAULT_SORT)}
                    />
                  )}
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold hover:underline ml-1"
                    style={{ color: COLORS.red }}
                  >
                    Clear all
                  </button>
                </div>
              )}

              {isInitialLoading && (
                <div className={gridClass}>
                  {Array.from({ length: PRODUCTS_PER_PAGE }).map((_, i) => (
                    <SkeletonCard key={`skeleton-${i}`} />
                  ))}
                </div>
              )}

              {!isInitialLoading && currentProducts.length > 0 && (
                <>
                  <div className={gridClass}>
                    {currentProducts.map((product) => {
                      const id = product.productID || product.id;
                      return (
                        <ProductCard
                          key={id}
                          product={product}
                          disabled={cartLoading || addingIds.has(id)}
                          loading={addingIds.has(id)}
                          justAdded={recentlyAdded.has(id)}
                          onAdd={handleAddToCart}
                          onOpen={openProduct}
                        />
                      );
                    })}
                  </div>
                  {hasMore && (
                    <div
                      ref={sentinelRef}
                      role="status"
                      aria-live="polite"
                      className="flex items-center justify-center gap-2 py-6 text-[13px] font-medium text-[#6b7280]"
                    >
                      <span
                        className="h-4 w-4 rounded-full border-2 border-[#e5e7eb] border-t-[#006738] animate-spin"
                        aria-hidden="true"
                      />
                      <span>More products below…</span>
                    </div>
                  )}
                </>
              )}

              {hasNoResults && (
                <section className="bg-white border border-neutral-200/80 rounded px-5 py-12 sm:py-16 text-center max-w-lg mx-auto my-3">
                  <AnimatedTechCart />
                  <h2 className="text-base sm:text-xl font-extrabold text-[#181818]">
                    {filtersActive && hasProducts
                      ? "No matches for these filters"
                      : phase === "ended"
                      ? "Bronya Akyɛdeɛ has ended"
                      : isInitialLoading
                      ? "Bronya Akyɛdeɛ deals are being prepared"
                      : isTeaser
                      ? "Bronya Akyɛdeɛ is coming soon"
                      : "No deals are available right now"}
                  </h2>
                  <p className="text-neutral-500 text-xs sm:text-sm max-w-sm mx-auto mt-1.5 mb-5 leading-relaxed">
                    {filtersActive && hasProducts
                      ? "Try adjusting your price range or clearing a filter to see available deals."
                      : phase === "ended"
                      ? "Thank you for celebrating with us. Visit Franko Trading to explore products and upcoming offers."
                      : isInitialLoading
                      ? "Our Bronya Akyɛdeɛ products will be shown here shortly."
                      : isTeaser
                      ? "Get ready for festive deals with up to 40% off selected products from December 23rd, 2026 through January 2nd, 2027."
                      : "Shop more and pay less this festive season — extended through January 2nd, 2027, with free delivery within Accra and Kumasi on online orders."}
                  </p>
                  <div className="flex items-center justify-center gap-2.5">
                    {filtersActive && hasProducts ? (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="min-h-[38px] px-5 rounded text-white text-xs font-bold hover:brightness-110"
                        style={{ background: COLORS.red }}
                      >
                        Clear filters
                      </button>
                    ) : (
                      <BrowseButton
                        onClick={goBrowse}
                        className="min-h-[38px] px-5 rounded text-white text-xs font-bold hover:brightness-110"
                        style={{ background: COLORS.green }}
                      />
                    )}
                  </div>
                </section>
              )}
            </main>
          </div>
        </div>
      </div>
    </>
  );
};

export default Speed;