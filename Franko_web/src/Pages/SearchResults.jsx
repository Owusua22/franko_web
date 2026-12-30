import ProductImage from "../Component/ProductImage";
import { getProductUrl } from "../utils/productSlug";
import { PRODUCT_PLACEHOLDER } from "../utils/imagePlaceholder";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import {
  ShoppingCartIcon,
  CheckIcon,
  CheckCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/solid";
import {
  FunnelIcon,
  ArrowsUpDownIcon,
  ChevronDownIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

import { fetchProducts } from "../Redux/Slice/productSlice";
import { useIncrementalList } from "../hooks/useIncrementalList";
import {
  buildSearchPath,
  collectSearchFacets,
  filterProductsByFacets,
  readSearchFilters,
  readSearchQuery,
  readSearchSort,
  searchProducts,
  sortSearchProducts,
} from "../utils/productSearch.mjs";
import useAddToCart from "../Component/Cart";

/* ============================ CONFIG ============================ */

const PRODUCTS_PER_PAGE = 12;
const POPULAR_SEARCHES = [
  "Samsung",
  "iPhone",
  "Tecno",
  "HP Laptop",
  "Smart TV",
  "Bluetooth Speaker",
];

/* ============================ HELPERS ============================ */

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
    return `https://testing.frankotrading.com/Media/Products_Images/${path
      .split("\\")
      .pop()}`;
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

/** Toggle a value in a facet selection list (case-insensitive). */
const toggleFacetValue = (list, value) => {
  const key = value.toLowerCase();
  return list.some((v) => v.toLowerCase() === key)
    ? list.filter((v) => v.toLowerCase() !== key)
    : [...list, value];
};

/* ============================ SMALL PIECES ============================ */

const Notification = ({ message, type, visible, onClose }) => {
  useEffect(() => {
    if (!visible || !message) return undefined;
    const id = setTimeout(onClose, 3000);
    return () => clearTimeout(id);
  }, [visible, message, onClose]);

  if (!visible || !message) return null;
  const Icon = type === "success" ? CheckCircleIcon : XCircleIcon;

  return (
    <div
      className="fixed top-2 left-2 right-2 sm:left-auto sm:right-4 sm:top-4 z-[9999] sm:max-w-sm animate-[searchSlideIn_0.3s_ease-out]"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      role="status"
      aria-live="polite"
    >
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded shadow-lg text-white text-[13px] font-semibold ${
          type === "success" ? "bg-[#006738]" : "bg-[#BF1E30]"
        }`}
      >
        <Icon className="w-5 h-5 flex-shrink-0" />
        <span className="min-w-0">{message}</span>
        <button
          type="button"
          onClick={onClose}
          className="ml-auto -mr-1 p-1 text-xl leading-none hover:opacity-70"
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

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "price-low", label: "Price: Low to High" },
  { value: "price-high", label: "Price: High to Low" },
  { value: "discount", label: "Biggest Discount" },
  { value: "name-az", label: "Name: A to Z" },
  { value: "name-za", label: "Name: Z to A" },
];

const FilterChip = ({ label, onRemove }) => (
  <button
    type="button"
    onClick={onRemove}
    className="group inline-flex items-center gap-1.5 pl-3 pr-2 py-2 sm:py-1.5 rounded bg-[#E9F8F0] border border-[#A8E3C4] text-[12px] font-semibold text-[#006738] hover:bg-[#DAEAE3] active:scale-[0.97] transition"
  >
    <span className="max-w-[45vw] truncate">{label}</span>
    <XMarkIcon className="w-3.5 h-3.5 text-[#699983] group-hover:text-[#006738]" />
  </button>
);

const SortSelect = ({ value, onChange, id, className = "" }) => (
  <div className={`relative ${className}`}>
    <label htmlFor={id} className="sr-only">
      Sort products
    </label>
    <ArrowsUpDownIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#006738]" />
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full appearance-none pl-8 pr-8 py-2.5 rounded bg-white border border-[#e5e7eb] text-[13px] font-semibold text-[#1a1a1a] outline-none focus:border-[#006738] focus:ring-2 focus:ring-[#006738]/15 cursor-pointer"
    >
      {SORT_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
    <ChevronDownIcon className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#006738]" />
  </div>
);

/* ============================ PRODUCT CARD ============================ */
// Defined at module level — same card UI as the category listing pages.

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
        className="relative aspect-[4/3] flex items-center justify-center p-2 cursor-pointer"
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
        {discount > 0 && !soldOut && (
          <span className="absolute top-2 right-2 z-10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-[#BF1E30] text-white">
            -{discount}%
          </span>
        )}
        {soldOut && (
          <span className="absolute top-2 left-2 z-10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-[#1a1a1a] text-white">
            Sold out
          </span>
        )}
        <ProductImage proxyWidth={640}
          src={getImageUrl(product.productImage)}
          alt={name}
          loading="lazy"
          decoding="async"
          width={400}
          height={300}
          className={`h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03] ${
            soldOut ? "opacity-60" : ""
          }`}
        />
      </div>

      <div className="flex flex-col flex-1 items-center text-center gap-1.5 px-3 pb-3 pt-2.5 border-t border-[#f1eeea]">
        <h3 className="text-[15px] font-semibold text-[#1a1a1a] leading-[1.35] line-clamp-2 min-h-[40.5px]">
          {name}
        </h3>

        <div className="flex flex-col items-center justify-start min-h-[42px]">
          <span className="text-[15px] font-black text-[#BF1E30]">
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
              ? "bg-[#f1eeea] text-[#9aa29d] border border-[#e5e7eb]"
              : justAdded
              ? "bg-[#007A41] text-white"
              : "bg-[#006738] text-white hover:bg-[#00502C]"
          }`}
        >
          {soldOut ? (
            "Sold out"
          ) : justAdded ? (
            <>
              <CheckIcon className="w-4 h-4 search-pop" /> Added
            </>
          ) : loading ? (
            <>
              <span className="search-spinner" aria-hidden="true" /> Adding…
            </>
          ) : (
            <>
              <ShoppingCartIcon className="w-4 h-4" /> Add to cart
            </>
          )}
        </button>
      </div>
    </article>
  );
});

/* ============================ MAIN COMPONENT ============================ */

const SearchResults = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = readSearchQuery(searchParams);

  const { products = [], loading } = useSelector((s) => s.products);
  const { addProductToCart, loading: cartLoading } = useAddToCart();

  const [recentlyAdded, setRecentlyAdded] = useState(() => new Set());
  const [addingIds, setAddingIds] = useState(() => new Set());
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [notice, setNotice] = useState({ message: "", type: "success", visible: false });
  // Mobile/tablet filter sheet (brand/category-page pattern): the sticky
  // toolbar's Filters button opens it; desktop always shows the sidebar.
  const [drawerOpen, setDrawerOpen] = useState(false);
  const gridTopRef = useRef(null);
  const requestedRef = useRef(false);

  const showNotice = useCallback((message, type = "success") => {
    setNotice({ message, type, visible: true });
  }, []);
  const hideNotice = useCallback(
    () => setNotice((prev) => ({ ...prev, visible: false })),
    []
  );

  const loadProducts = useCallback(() => {
    const request = dispatch(fetchProducts());
    if (request?.then) {
      request.then(
        () => setHasLoadedOnce(true),
        () => setHasLoadedOnce(true)
      );
    } else {
      setHasLoadedOnce(true);
    }
  }, [dispatch]);

  // Always ensure the FULL catalogue is loaded for searching. Redux
  // `products` may currently hold only a paginated subset (the /products
  // page writes its 10-item page there via fetchPaginatedProducts), which
  // would silently limit matches — so fetchProducts runs once per mount
  // regardless; the public-read cache dedupes it when already fetched.
  // The ref prevents repeat fetches if the catalogue comes back empty.
  useEffect(() => {
    if (requestedRef.current) return;
    requestedRef.current = true;
    loadProducts();
  }, [loadProducts]);

  const handleRetry = useCallback(() => {
    setHasLoadedOnce(false);
    loadProducts();
  }, [loadProducts]);

  // Lock scroll + Escape to close while the filter sheet is open.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setDrawerOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  /* ---------- derived data ---------- */

  const results = useMemo(() => searchProducts(products, query), [products, query]);

  // Brand/category facets are collected from the query matches; the
  // selected filters live in the URL (brand/category params) so they
  // survive refresh/back-forward and reset on a fresh navbar search.
  const { brands: selectedBrands, categories: selectedCategories } = useMemo(
    () => readSearchFilters(searchParams),
    [searchParams]
  );
  const sortParam = useMemo(() => readSearchSort(searchParams), [searchParams]);
  const filtersActive =
    selectedBrands.length > 0 || selectedCategories.length > 0;
  const sortActive = sortParam !== "newest";
  const activeFilterCount = selectedBrands.length + selectedCategories.length;
  const anyFilterActive = filtersActive || sortActive;
  const facets = useMemo(() => collectSearchFacets(results), [results]);
  const brandFacets = facets.brands;
  const categoryFacets = facets.categories;
  const displayResults = useMemo(
    () =>
      sortSearchProducts(
        filterProductsByFacets(results, {
          brands: selectedBrands,
          categories: selectedCategories,
        }),
        sortParam
      ),
    [results, selectedBrands, selectedCategories, sortParam]
  );

  const { visibleCount, sentinelRef, hasMore, savePosition } = useIncrementalList(
    displayResults.length,
    PRODUCTS_PER_PAGE,
    `search:${query.toLowerCase()}|${selectedBrands.join(",")}|${selectedCategories.join(",")}|${sortParam}`
  );
  const currentProducts = displayResults.slice(0, visibleCount);

  const isInitialLoading = !hasLoadedOnce && products.length === 0;
  const loadFailed = hasLoadedOnce && !loading && products.length === 0;
  const hasNoResults =
    Boolean(query) && hasLoadedOnce && !loading && !loadFailed && results.length === 0;
  const hasNoFilteredResults =
    filtersActive &&
    hasLoadedOnce &&
    !loading &&
    !loadFailed &&
    results.length > 0 &&
    displayResults.length === 0;

  /* ---------- handlers ---------- */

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
      setAddingIds((prev) => new Set(prev).add(id));
      try {
        await addProductToCart(product);
        showNotice("Added to cart successfully", "success");
        setRecentlyAdded((prev) => new Set(prev).add(id));
        setTimeout(() => {
          setRecentlyAdded((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
        }, 1600);
      } catch {
        showNotice("Item Already Exists in the cart", "error");
      } finally {
        setAddingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [addProductToCart, showNotice]
  );

  const goToPopularSearch = useCallback(
    (term) => {
      const path = buildSearchPath(term);
      if (path) navigate(path);
    },
    [navigate]
  );

  /* ---------- brand/category filter handlers (URL-driven) ---------- */

  const buildParams = useCallback(
    (brands, categories, sort) => {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      brands.forEach((b) => params.append("brand", b));
      categories.forEach((c) => params.append("category", c));
      if (sort && sort !== "newest") params.set("sort", sort);
      return params;
    },
    [query]
  );

  const applyFilters = useCallback(
    (brands, categories) => {
      setSearchParams(buildParams(brands, categories, sortParam), {
        replace: true,
      });
    },
    [buildParams, setSearchParams, sortParam]
  );

  const handleSortValue = useCallback(
    (value) => {
      setSearchParams(buildParams(selectedBrands, selectedCategories, value), {
        replace: true,
      });
    },
    [buildParams, setSearchParams, selectedBrands, selectedCategories]
  );

  const resetAllFilters = useCallback(() => {
    setSearchParams(buildParams([], [], "newest"), { replace: true });
  }, [buildParams, setSearchParams]);

  const toggleBrand = useCallback(
    (name) => applyFilters(toggleFacetValue(selectedBrands, name), selectedCategories),
    [applyFilters, selectedBrands, selectedCategories]
  );
  const toggleCategory = useCallback(
    (name) => applyFilters(selectedBrands, toggleFacetValue(selectedCategories, name)),
    [applyFilters, selectedBrands, selectedCategories]
  );
  const clearFilters = useCallback(() => applyFilters([], []), [applyFilters]);

  /* ---------- filters panel (sidebar + sheet — brand/category-page UI) ---------- */

  const panel = "bg-white border border-[#e5e7eb] rounded p-4";

  const renderFilters = () => (
    <div className="flex flex-col gap-3">
      <div className={panel}>
        <h3 className="text-sm font-semibold mb-3">Sort by</h3>
        <SortSelect id="search-sort-panel" value={sortParam} onChange={handleSortValue} />
      </div>

      {[
        { title: "Brand", facets: brandFacets, selected: selectedBrands, onToggle: toggleBrand },
        { title: "Category", facets: categoryFacets, selected: selectedCategories, onToggle: toggleCategory },
      ]
        .filter((section) => section.facets.length > 0)
        .map((section) => (
          <div key={section.title} className={panel}>
            <h3 className="text-sm font-semibold mb-3">{section.title}</h3>
            <ul className="space-y-0.5">
              {section.facets.map(({ name, count }) => {
                const checked = section.selected.some(
                  (v) => v.toLowerCase() === name.toLowerCase()
                );
                return (
                  <li key={name}>
                    <label className="flex items-center gap-2 min-h-[38px] text-sm text-[#2c3330] cursor-pointer hover:text-[#006738]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => section.onToggle(name)}
                        className="h-4 w-4 flex-shrink-0 accent-[#006738]"
                      />
                      <span className="flex-1 truncate">{name}</span>
                      <span className="text-xs text-[#9aa29d]">{count}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

      {anyFilterActive && (
        <button
          type="button"
          onClick={resetAllFilters}
          className="w-full min-h-[44px] bg-white text-[#BF1E30] border border-[#FFC9CF] rounded text-[14px] font-bold hover:bg-[#F7EDEE] active:scale-[0.98] transition"
        >
          Reset all filters
        </button>
      )}
    </div>
  );

  const gridClass =
    "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3 lg:gap-4";

  const pageTitle = query
    ? `Search results for "${query}"`
    : "Search products";

  /* ============================ RENDER ============================ */

  return (
    <>
      <Helmet>
        <title>{`${pageTitle} | Franko Trading`}</title>
        <meta
          name="description"
          content="Search Franko Trading for phones, laptops, TVs, speakers and more — great prices and fast delivery across Ghana."
        />
        <meta property="og:title" content={`${pageTitle} – Franko Trading`} />
        <meta property="og:type" content="website" />
        <meta
          property="og:url"
          content={typeof window !== "undefined" ? window.location.href : "https://www.frankotrading.com/search"}
        />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={`${pageTitle} – Franko Trading`} />
      </Helmet>

      <style>{`
        @keyframes searchSlideIn { from { transform: translateY(-12px); opacity: 0; } to { transform: none; opacity: 1; } }
        @keyframes searchPop { 0% { transform: scale(0.85); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
        @keyframes searchSpin { to { transform: rotate(360deg); } }
        .search-pop { animation: searchPop 0.28s ease-out; }
        .search-spinner { width: 14px; height: 14px; flex-shrink: 0; border: 2px solid rgba(255,255,255,0.4); border-top-color: #fff; border-radius: 9999px; animation: searchSpin 0.7s linear infinite; }
        @keyframes searchSheetUp { from { transform: translateY(100%); } to { transform: none; } }
        @keyframes searchDrawerIn { from { transform: translateX(-100%); } to { transform: none; } }
        .search-sheet { animation: searchSheetUp 0.26s cubic-bezier(0.22,1,0.36,1); }
        @media (min-width: 640px) { .search-sheet { animation: searchDrawerIn 0.25s ease-out; } }
        .search-sticky { position: sticky; top: 0; z-index: 30; }
        .search-scroll input, .search-scroll select { font-size: 16px; }
        @media (min-width: 640px) { .search-scroll input, .search-scroll select { font-size: inherit; } }
        @media (prefers-reduced-motion: reduce) {
          .search-pop, .search-spinner, .search-sheet { animation: none !important; }
          article, article * { transition: none !important; }
        }
      `}</style>

      <Notification
        message={notice.message}
        type={notice.type}
        visible={notice.visible}
        onClose={hideNotice}
      />

      <div className="search-scroll min-h-screen bg-[#f7f5f3] text-[#2c3330]">
        <div className="mx-auto w-full max-w-[1800px] px-2.5 sm:px-5 lg:px-8 py-3">
          {/* ---------- Page Header ---------- */}
          <header className="flex items-center justify-between gap-3 bg-white border border-[#e5e7eb] rounded px-4 py-3.5 md:px-5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-1.5 h-8 rounded-full bg-[#006738] flex-shrink-0" />
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl lg:text-2xl font-semibold text-[#2c3330] leading-tight truncate">
                  {pageTitle}
                </h1>
                <p className="mt-0.5 text-xs text-[#6d7a74]">
                  {isInitialLoading || !query
                    ? ""
                    : `${displayResults.length} ${
                        displayResults.length === 1 ? "product" : "products"
                      } found${query ? ` for "${query}"` : ""}${
                        filtersActive ? ` (${results.length} before filters)` : ""
                      }`}
                </p>
              </div>
            </div>
          </header>

          {/* ---------- Sticky toolbar (mobile + tablet) ---------- */}
          {Boolean(query) && !loadFailed && (
            <div className="search-sticky lg:hidden -mx-2.5 sm:-mx-5 px-2.5 sm:px-5 pt-3 pb-2.5 bg-[#f7f5f3]/95 backdrop-blur-sm border-b border-[#e5e7eb]">
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open filters"
                  className="relative flex-shrink-0 min-h-[44px] inline-flex items-center gap-1.5 px-3 sm:px-4 rounded bg-[#006738] text-white text-[14px] font-bold hover:bg-[#007A41] active:scale-[0.98] transition"
                >
                  <FunnelIcon className="w-4 h-4" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFD400] text-[10px] font-bold text-[#00502C] flex items-center justify-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
                <SortSelect
                  id="search-sort-toolbar"
                  value={sortParam}
                  onChange={handleSortValue}
                  className="flex-1 min-w-0"
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#6d7a74]">
                <span>
                  {displayResults.length}{" "}
                  {displayResults.length === 1 ? "product" : "products"}
                </span>
                {sortActive && (
                  <button
                    type="button"
                    onClick={() => handleSortValue("newest")}
                    className="font-semibold text-[#96333E] hover:underline"
                  >
                    Reset sort
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ---------- Filter sheet (mobile + tablet) ---------- */}
          {drawerOpen && (
            <div
              className="fixed inset-0 z-50 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Filters"
            >
              <div
                className="absolute inset-0 bg-black/45"
                onClick={() => setDrawerOpen(false)}
              />
              <div className="search-sheet absolute inset-x-0 bottom-0 sm:right-auto sm:top-0 sm:w-[340px] sm:max-w-[88vw] max-h-[86vh] sm:max-h-full bg-[#f7f5f3] rounded-t-2xl sm:rounded-none overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-3 bg-white border-b border-[#f1eeea]">
                  <span className="text-base sm:text-lg font-semibold">
                    Filters &amp; sort
                  </span>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="p-2 -mr-2 rounded hover:bg-[#f7f5f3] active:scale-95 transition"
                    aria-label="Close filters"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4">
                  {renderFilters()}
                </div>
                <div
                  className="grid grid-cols-2 gap-2.5 px-4 sm:px-5 py-3 bg-white border-t border-[#f1eeea]"
                  style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
                >
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="min-h-[44px] rounded border border-[#FFC9CF] text-[#BF1E30] text-[14px] font-bold hover:bg-[#F7EDEE] active:scale-[0.98] transition"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      gridTopRef.current?.scrollIntoView();
                    }}
                    className="min-h-[44px] rounded bg-[#006738] text-white text-[14px] font-bold hover:bg-[#007A41] active:scale-[0.98] transition"
                  >
                    Show {displayResults.length} results
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="mt-4">
            {isInitialLoading && (
              <div className={gridClass}>
                {Array.from({ length: PRODUCTS_PER_PAGE }).map((_, i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            )}

            {!isInitialLoading && loadFailed && (
              <div className="bg-white border border-[#e5e7eb] rounded p-8 sm:p-12 text-center">
                <h2 className="text-xl sm:text-2xl font-semibold text-[#006738] mb-2">
                  We couldn&apos;t load products right now
                </h2>
                <p className="text-[#6d7a74] text-sm max-w-md mx-auto mb-6">
                  Please check your connection and try again.
                </p>
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="min-h-[44px] px-6 rounded bg-[#006738] text-white text-[14px] font-bold hover:bg-[#007A41] active:scale-[0.98] transition"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            {!isInitialLoading && !loadFailed && !query && (
              <div className="bg-white border border-[#e5e7eb] rounded p-8 sm:p-12 text-center">
                <h2 className="text-xl sm:text-2xl font-semibold text-[#006738] mb-2">
                  Search for a product
                </h2>
                <p className="text-[#6d7a74] text-sm max-w-md mx-auto mb-6">
                  Type a product name, brand or keyword in the search bar —
                  for example &ldquo;Samsung&rdquo;, &ldquo;iPhone&rdquo; or
                  &ldquo;Smart TV&rdquo;.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {POPULAR_SEARCHES.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => goToPopularSearch(term)}
                      className="min-h-[36px] px-4 rounded-full border border-[#A8E3C4] bg-[#E9F8F0] text-[#006738] text-[13px] font-semibold hover:bg-[#DAEAE3] active:scale-[0.97] transition"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isInitialLoading && !loadFailed && query && results.length > 0 && (
              <div className="flex gap-5">
                <aside className="hidden lg:block w-60 xl:w-64 flex-shrink-0">
                  {renderFilters()}
                </aside>

                <div className="flex-1 min-w-0">
                  <div ref={gridTopRef} className="scroll-mt-24" />

                  <div className="hidden lg:flex items-center justify-between gap-4 mb-4">
                    <p className="text-sm text-[#6d7a74]">
                      <span className="font-semibold text-[#2c3330]">
                        {displayResults.length}
                      </span>{" "}
                      {displayResults.length === 1 ? "product" : "products"} found
                    </p>
                    <SortSelect
                      id="search-sort-desktop"
                      value={sortParam}
                      onChange={handleSortValue}
                      className="w-56"
                    />
                  </div>

                  {anyFilterActive && (
                    <div className="flex flex-wrap items-center gap-2 mb-3 sm:mb-4">
                      {selectedBrands.map((brand) => (
                        <FilterChip
                          key={`brand:${brand}`}
                          label={brand}
                          onRemove={() => toggleBrand(brand)}
                        />
                      ))}
                      {selectedCategories.map((category) => (
                        <FilterChip
                          key={`category:${category}`}
                          label={category}
                          onRemove={() => toggleCategory(category)}
                        />
                      ))}
                      {sortActive && (
                        <FilterChip
                          label={SORT_OPTIONS.find((o) => o.value === sortParam)?.label}
                          onRemove={() => handleSortValue("newest")}
                        />
                      )}
                      <button
                        type="button"
                        onClick={resetAllFilters}
                        className="text-xs font-semibold text-[#96333E] hover:underline ml-1 py-1"
                      >
                        Clear all
                      </button>
                    </div>
                  )}

                  {currentProducts.length > 0 ? (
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
                  ) : hasNoFilteredResults ? (
                    <div className="bg-white border border-[#e5e7eb] rounded p-8 sm:p-12 text-center">
                      <h2 className="text-xl sm:text-2xl font-semibold text-[#006738] mb-2">
                        No products match the selected filters
                      </h2>
                      <p className="text-[#6d7a74] text-sm max-w-md mx-auto mb-6">
                        Try removing a brand or category filter to see more
                        results{query ? ` for "${query}"` : ""}.
                      </p>
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="min-h-[44px] px-6 rounded bg-[#006738] text-white text-[14px] font-bold hover:bg-[#007A41] active:scale-[0.98] transition"
                        >
                          Clear all filters
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            {hasNoResults && (
              <div className="bg-white border border-[#e5e7eb] rounded p-8 sm:p-12 text-center">
                <h2 className="text-xl sm:text-2xl font-semibold text-[#006738] mb-2">
                  No results for &ldquo;{query}&rdquo;
                </h2>
                <p className="text-[#6d7a74] text-sm max-w-md mx-auto mb-6">
                  Check your spelling, try fewer words, or browse one of
                  these popular searches instead.
                </p>
                <div className="flex flex-wrap justify-center gap-2 mb-6">
                  {POPULAR_SEARCHES.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => goToPopularSearch(term)}
                      className="min-h-[36px] px-4 rounded-full border border-[#A8E3C4] bg-[#E9F8F0] text-[#006738] text-[13px] font-semibold hover:bg-[#DAEAE3] active:scale-[0.97] transition"
                    >
                      {term}
                    </button>
                  ))}
                </div>
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => navigate("/")}
                    className="min-h-[44px] px-6 rounded bg-[#006738] text-white text-[14px] font-bold hover:bg-[#007A41] active:scale-[0.98] transition"
                  >
                    Browse all products
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </>
  );
};

export default SearchResults;
