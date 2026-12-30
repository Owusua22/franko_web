"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

/* Franko — Bronya Akyɛdeɛ festive promotion announcement bar (extended).
   Ghana is GMT year-round. End time is midnight at the start of Jan 3, 2027,
   which keeps the promotion active for all of Jan 2, 2027. */
const PROMO_START = Date.parse("2026-12-23T00:00:00Z");
const PROMO_END = Date.parse("2027-01-03T00:00:00Z");
const SLIDE_SECONDS = 4.5;

// Palette sampled from the supplied JPEG artwork (green, red, gold, white, charcoal).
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

const CALL_NUMBERS = [
  { display: "030 222 5651", href: "tel:+233302225651" },
  { display: "050 360 7980", href: "tel:+233503607980" },
];

const SLIDES = [
  {
    id: "bronya-akyedee-extended",
    icon: "calendar",
    full: [{ t: "BRONYA AKYƐDEƐ EXTENDED ", hl: true }, { t: "· UNTIL JANUARY 2ND, 2027" }],
    short: [{ t: "BRONYA AKYƐDEƐ EXTENDED ", hl: true }, { t: "· UNTIL JAN 2, 2027" }],
    tiny: [{ t: "EXTENDED · ", hl: true }, { t: "UNTIL JAN 2" }],
  },
  {
    id: "discount",
    full: [{ t: "PROMO EXTENDED · ", hl: true }, { t: "UP TO " }, { count: 40, hl: true }, { t: "% OFF", hl: true }],
    short: [{ t: "UP TO ", hl: true }, { count: 40, hl: true }, { t: "% OFF · BRONYA AKYƐDEƐ", hl: true }],
    tiny: [{ t: "UP TO ", hl: true }, { count: 40, hl: true }, { t: "% OFF", hl: true }],
  },
  
  {
    id: "delivery",
    icon: "truck",
    full: [{ t: "FREE DELIVERY ", hl: true }, { t: "WITHIN ACCRA & KUMASI" }, { t: " · ONLINE ORDERS ONLY", hl: true }],
    short: [{ t: "FREE DELIVERY ", hl: true }, { t: "· ACCRA & KUMASI · ONLINE ONLY" }],
    tiny: [{ t: "FREE DELIVERY ", hl: true }, { t: "· ACCRA & KUMASI" }],
  },
  {
    id: "all-branches",
    icon: "pin",
    full: [{ t: "BRONYA AKYƐDEƐ DEALS ", hl: true }, { t: "AT ALL FRANKO BRANCHES" }],
    short: [{ t: "DEALS AT ", hl: true }, { t: "ALL FRANKO BRANCHES" }],
    tiny: [{ t: "ALL FRANKO BRANCHES", hl: true }],
  },
  {
    id: "shop-more-pay-less",
    icon: "bag",
    full: [{ t: "THIS FESTIVE SEASON, SHOP MORE AND PAY LESS!", hl: true }],
    short: [{ t: "SHOP MORE · PAY LESS!", hl: true }],
    tiny: [{ t: "SHOP MORE · PAY LESS!", hl: true }],
  },
];

const ENDED_SLIDE = {
  id: "promo-ended",
  full: [{ t: "THANK YOU FOR CELEBRATING BRONYA AKYƐDEƐ WITH FRANKO", hl: true }],
  short: [{ t: "BRONYA AKYƐDEƐ HAS ENDED", hl: true }],
  tiny: [{ t: "PROMO ENDED", hl: true }],
};

const CSS = `
.fk-root{font-family:'Plus Jakarta Sans',sans-serif;-webkit-font-smoothing:antialiased}
.fk-bg{background:linear-gradient(105deg,${COLORS.greenDark} 0%,${COLORS.green} 52%,${COLORS.greenLight} 100%)}
.fk-text{text-shadow:1px 1px 0 rgba(0,0,0,.62),2px 2px 0 rgba(0,0,0,.38),0 4px 8px rgba(0,0,0,.4)}
.fk-text [data-hl]{text-shadow:1px 1px 0 #8F1624,2px 2px 0 #5C0E18,0 4px 8px rgba(0,0,0,.45)}
@media(prefers-reduced-motion:reduce){.fk-root *{scroll-behavior:auto!important}}
`;

const prefersReduced = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const pad = (value) => String(value).padStart(2, "0");
const getPhase = (now) => (now < PROMO_START ? "before" : now < PROMO_END ? "live" : "ended");

const usePromoPhase = () => {
  const [phase, setPhase] = useState(() => getPhase(Date.now()));
  useEffect(() => {
    const tick = () => setPhase(getPhase(Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return phase;
};

const useCountdown = () => {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (now === null) {
    return {
      phase: "live",
      label: "ends in",
      shortLabel: "Ends in",
      units: ["--", "--", "--", "--"],
      aria: "Countdown for Bronya Akyɛdeɛ promotion, extended until 2 January 2027",
    };
  }

  const phase = getPhase(now);
  const target = phase === "before" ? PROMO_START : PROMO_END;
  const total = phase === "ended" ? 0 : Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const label = phase === "before" ? "starts in" : "ends in";

  return {
    phase,
    label,
    shortLabel: phase === "before" ? "Starts in" : "Ends in",
    units: [pad(days), pad(hours), pad(minutes), pad(seconds)],
    aria: `${label} ${days} days, ${hours} hours, ${minutes} minutes`,
  };
};

const ICONS = {
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </>
  ),
  pin: (
    <>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  truck: (
    <>
      <path d="M1 3h15v13H1z" />
      <path d="M16 8h4l3 3v5h-7V8z" />
      <circle cx="5.5" cy="18.5" r="2.5" />
      <circle cx="18.5" cy="18.5" r="2.5" />
    </>
  ),
  bag: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  phone: (
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  close: (
    <>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </>
  ),
};

const Icon = ({ name, size = 16, strokeWidth = 2.4 }) =>
  !ICONS[name] ? null : (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );

const WhatsAppIcon = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.465 3.488" />
  </svg>
);

const Chars = ({ parts }) =>
  parts.map((part, pi) => {
    if (part.count != null) {
      return (
        <span
          key={pi}
          data-count
          data-count-to={part.count}
          data-hl=""
          className="inline-block tabular-nums"
          style={{ color: COLORS.gold }}
        >
          {part.count}
        </span>
      );
    }
    return part.t.split(/(\s+)/).map((word, wi) => {
      if (!word) return null;
      if (/^\s+$/.test(word)) return " ";
      return (
        <span
          key={`${pi}-${wi}`}
          data-hl={part.hl ? "" : undefined}
          className="inline-block overflow-hidden whitespace-nowrap align-bottom"
          style={{ color: part.hl ? COLORS.gold : COLORS.white, paddingBlock: 3, marginBlock: -3 }}
        >
          {[...word].map((char, ci) => (
            <span
              key={ci}
              data-char
              className="inline-block will-change-transform"
              style={{ transformOrigin: "0% 100%" }}
            >
              {char}
            </span>
          ))}
        </span>
      );
    });
  });

const plainText = (parts) => parts.map((part) => (part.count != null ? part.count : part.t)).join("");

const RollDigit = ({ value }) => {
  const ref = useRef(null);
  const previous = useRef(value);
  useGSAP(
    () => {
      if (previous.current === value || !ref.current) return;
      const old = previous.current;
      previous.current = value;
      if (prefersReduced()) return;
      const current = ref.current.querySelector("[data-current]");
      const ghost = ref.current.querySelector("[data-ghost]");
      ghost.textContent = old;
      gsap.killTweensOf([current, ghost]);
      gsap.fromTo(current, { yPercent: 100 }, { yPercent: 0, duration: 0.42, ease: "back.out(1.7)" });
      gsap.fromTo(ghost, { yPercent: 0, opacity: 1 }, { yPercent: -100, opacity: 0, duration: 0.3, ease: "power2.in" });
    },
    { dependencies: [value], scope: ref }
  );

  return (
    <span ref={ref} className="relative flex h-full items-center overflow-hidden">
      <span data-current className="flex h-full items-center">
        {value}
      </span>
      <span
        data-ghost
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center"
        style={{ opacity: 0 }}
      />
    </span>
  );
};

const UnitTiles = ({ units }) =>
  ["d", "h", "m", "s"].map((unit, index) => (
    <span key={unit} data-tile className="inline-flex items-center gap-0.5">
      <span
        className="relative inline-flex h-6 min-w-6 items-center justify-center overflow-hidden rounded-md px-1 text-[15px] font-black leading-none tabular-nums shadow-[0_2px_0_rgba(0,0,0,.25)] ring-1 ring-white/35 lg:h-7 lg:min-w-[30px] lg:text-base"
        style={{ background: COLORS.charcoal, color: COLORS.gold }}
      >
        <RollDigit value={units[index]} />
      </span>
      <span className="text-[10px] font-extrabold uppercase text-white/90 lg:text-[11px]">{unit}</span>
    </span>
  ));

const Divider = ({ mobile = false }) => (
  <span
    aria-hidden="true"
    className={`${mobile ? "lg:hidden" : "hidden lg:block"} mx-2 h-4 w-px shrink-0 bg-white/35`}
  />
);

const LiveDot = () => (
  <span className="relative flex h-2 w-2" aria-hidden="true">
    <span
      className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 motion-reduce:animate-none"
      style={{ background: COLORS.gold }}
    />
    <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: COLORS.gold }} />
  </span>
);

const Countdown = () => {
  const { phase, label, shortLabel, units, aria } = useCountdown();
  const ref = useRef(null);

  useGSAP(
    () => {
      if (!ref.current || prefersReduced()) return;
      gsap.fromTo(
        gsap.utils.toArray("[data-tile]", ref.current),
        { yPercent: 120, opacity: 0, scale: 0.8 },
        { yPercent: 0, opacity: 1, scale: 1, duration: 0.45, stagger: 0.06, ease: "back.out(1.8)" }
      );
    },
    { scope: ref }
  );

  if (phase === "ended") return null;

  return (
    <>
      <Divider />
      <div ref={ref} role="timer" aria-label={aria} className="flex shrink-0 items-center gap-1.5 lg:gap-2">
        <span className="fk-text flex items-center gap-1.5 whitespace-nowrap text-[11px] font-black uppercase tracking-[.08em] text-white lg:text-xs">
          {phase === "live" && <LiveDot />}
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </span>
        <span className="flex items-center gap-1 lg:gap-1.5" aria-hidden="true">
          <UnitTiles units={units} />
        </span>
      </div>
    </>
  );
};

const CallModal = ({ open, onClose }) => {
  const backdropRef = useRef(null);
  const panelRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useGSAP(
    () => {
      if (!open || prefersReduced()) return;
      gsap.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 1, duration: 0.18 });
      gsap.fromTo(
        panelRef.current,
        { y: 18, scale: 0.94, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.28, ease: "back.out(1.7)" }
      );
    },
    { dependencies: [open] }
  );

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fk-call-title"
      onClick={onClose}
      className="fk-root fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        className="fk-bg relative w-full max-w-xs overflow-hidden rounded-2xl border border-white/20 p-5 text-white shadow-2xl"
      >
        <span
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: `linear-gradient(90deg,${COLORS.gold},${COLORS.red},${COLORS.green})` }}
        />
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#181818]"
              style={{ background: COLORS.gold }}
            >
              <Icon name="phone" />
            </span>
            <div>
              <h2 id="fk-call-title" className="text-sm font-black uppercase tracking-wider">
                Call Franko
              </h2>
              <p className="text-xs text-white/75">Choose a line to call</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close call options"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2"
            style={{ outlineColor: COLORS.gold }}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="flex flex-col gap-2.5">
          {CALL_NUMBERS.map((number, index) => (
            <a
              key={number.href}
              href={number.href}
              onClick={onClose}
              className="group flex items-center justify-between rounded-xl bg-white px-4 py-3 text-[#181818] shadow-md transition-colors hover:bg-[#FFD77A]"
            >
              <span className="flex items-center gap-3">
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white"
                  style={{ background: COLORS.green }}
                >
                  <Icon name="phone" />
                </span>
                <span className="flex flex-col">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-black/60">
                    Line {index + 1}
                  </span>
                  <span className="text-base font-black tabular-nums">{number.display}</span>
                </span>
              </span>
              <span
                className="rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-white"
                style={{ background: COLORS.red }}
              >
                Call
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

const ShopNowButton = () => (
  <a
    href="https://www.frankotrading.com/bronya-akyɛdeɛ"
    aria-label="Shop Bronya Akyɛdeɛ deals"
    className="inline-flex h-[26px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-black uppercase tracking-wide text-[#181818] shadow ring-1 ring-white/35 transition-transform hover:-translate-y-px hover:scale-105 active:scale-95 sm:h-8 sm:text-[13px] lg:h-[30px]"
    style={{ background: COLORS.gold }}
  >
    <Icon name="bag" size={14} strokeWidth={2.6} />
    <span className="whitespace-nowrap">Shop Now</span>
  </a>
);

const Contact = ({ onOpenCallModal }) => (
  <>
    <Divider mobile />
    <Divider />
    <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:ml-0 lg:gap-2">
      <ShopNowButton />
      <span className="fk-text hidden text-[11px] font-black uppercase tracking-[.12em] text-white sm:inline lg:hidden xl:inline">
        Need help?
      </span>
      <button
        type="button"
        onClick={onOpenCallModal}
        aria-label="Call Franko — choose a phone number"
        className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[#181818] shadow transition-transform hover:-translate-y-px hover:scale-105 active:scale-95 sm:h-8 sm:w-auto sm:gap-1.5 sm:px-3 lg:h-[30px] lg:w-[30px] xl:hidden"
      >
        <Icon name="phone" size={14} strokeWidth={2.6} />
      </button>
      <div className="hidden h-8 items-center whitespace-nowrap rounded-full bg-white px-3.5 text-sm font-black text-[#181818] shadow xl:inline-flex">
        <a
          href={CALL_NUMBERS[0].href}
          aria-label={`Call Franko on ${CALL_NUMBERS[0].display}`}
          className="inline-flex h-full items-center gap-1.5 tabular-nums hover:text-[#BF1E30]"
        >
          <Icon name="phone" size={14} />
          {CALL_NUMBERS[0].display}
        </a>
        <span className="mx-1.5 text-black/35" aria-hidden="true">
          /
        </span>
        <a
          href={CALL_NUMBERS[1].href}
          aria-label={`Call Franko on ${CALL_NUMBERS[1].display}`}
          className="inline-flex h-full items-center tabular-nums hover:text-[#BF1E30]"
        >
          {CALL_NUMBERS[1].display}
        </a>
      </div>
      <a
        href="https://wa.me/233503607980"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Franko on WhatsApp, 050 360 7980"
        className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#128C7E] text-white shadow ring-1 ring-white/30 transition-transform hover:-translate-y-px hover:scale-105 active:scale-95 sm:h-8 sm:w-auto sm:gap-1.5 sm:px-3 xl:w-auto xl:px-3.5"
      >
        <WhatsAppIcon />
        <span className="hidden tabular-nums xl:inline">050 360 7980</span>
      </a>
    </div>
  </>
);

const runExit = (stage, done, store) => {
  if (!stage || prefersReduced()) {
    done();
    return;
  }
  const items = gsap.utils.toArray("[data-char], [data-icon]", stage).filter((el) => el.offsetParent !== null);
  const timeline = gsap.timeline({ onComplete: done });
  if (items.length) {
    timeline.to(items, { yPercent: -120, opacity: 0, scale: 0.9, duration: 0.23, ease: "power2.in", stagger: 0.004 });
  } else {
    timeline.to(stage, { opacity: 0, duration: 0.18 });
  }
  store.current = timeline;
};

const AnnouncementBar = () => {
  const phase = usePromoPhase();
  const slides = phase === "ended" ? [ENDED_SLIDE] : SLIDES;
  const [slideId, setSlideId] = useState(SLIDES[0].id);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const slide = slides.find((item) => item.id === slideId) || slides[0];
  const canRotate = slides.length > 1;

  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const progressRef = useRef(null);
  const rotationRef = useRef(null);
  const exitRef = useRef(null);
  const busyRef = useRef(false);
  const pausedRef = useRef(false);
  const resumeTimer = useRef(null);
  const slidesRef = useRef(slides);
  const currentIdRef = useRef(slide.id);
  slidesRef.current = slides;
  currentIdRef.current = slide.id;

  const goTo = useCallback((id) => {
    if (busyRef.current || id === currentIdRef.current) return;
    busyRef.current = true;
    rotationRef.current?.kill();
    runExit(
      stageRef.current,
      () => {
        busyRef.current = false;
        setSlideId(id);
      },
      exitRef
    );
  }, []);

  const advance = useCallback(() => {
    const list = slidesRef.current;
    if (list.length < 2) return;
    const index = list.findIndex((item) => item.id === currentIdRef.current);
    goTo(list[(index + 1 + list.length) % list.length].id);
  }, [goTo]);

  const setPaused = useCallback((paused) => {
    pausedRef.current = paused;
    if (paused) rotationRef.current?.pause();
    else rotationRef.current?.resume();
  }, []);

  useEffect(() => {
    setPaused(callModalOpen);
  }, [callModalOpen, setPaused]);

  useEffect(
    () => () => {
      rotationRef.current?.kill();
      exitRef.current?.kill();
      clearTimeout(resumeTimer.current);
    },
    []
  );

  // Bar entrance and subtle gold shine.
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      gsap.fromTo(root, { y: -10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "power3.out" });
      if (prefersReduced()) return;
      const shine = root.querySelector("[data-shine]");
      if (shine) {
        gsap.fromTo(
          shine,
          { xPercent: -130 },
          { xPercent: 530, duration: 1.6, ease: "power2.inOut", repeat: -1, repeatDelay: 6 }
        );
      }
    },
    { scope: rootRef }
  );

  // Entrance animation and per-slide rotation timer.
  useGSAP(
    () => {
      const stage = stageRef.current;
      if (!stage) return;
      rotationRef.current?.kill();
      const q = (selector) => gsap.utils.toArray(selector, stage).filter((el) => el.offsetParent !== null);
      const chars = q("[data-char]");
      const highlighted = q("[data-hl] [data-char]");
      const icons = q("[data-icon]");
      const counters = q("[data-count]");

      if (prefersReduced()) {
        gsap.fromTo(stage, { opacity: 0 }, { opacity: 1, duration: 0.18 });
      } else {
        const timeline = gsap.timeline({ defaults: { ease: "power4.out" } });
        if (icons.length) {
          timeline.fromTo(
            icons,
            { scale: 0, rotate: -100 },
            { scale: 1, rotate: 0, duration: 0.55, ease: "back.out(2.2)" },
            0
          );
        }
        if (chars.length) {
          timeline.fromTo(
            chars,
            { yPercent: 125, rotate: 6, opacity: 0 },
            { yPercent: 0, rotate: 0, opacity: 1, duration: 0.52, stagger: 0.016 },
            0.05
          );
        }
        if (highlighted.length) {
          timeline.fromTo(
            highlighted,
            { scale: 1.45 },
            { scale: 1, duration: 0.65, ease: "elastic.out(1,.5)", stagger: 0.015 },
            0.12
          );
        }
        counters.forEach((element) => {
          const target = Number(element.dataset.countTo);
          const counter = { value: 0 };
          element.textContent = "0";
          timeline.to(
            counter,
            {
              value: target,
              duration: 0.85,
              ease: "power2.out",
              onUpdate: () => {
                element.textContent = String(Math.round(counter.value));
              },
              onComplete: () => {
                element.textContent = String(target);
              },
            },
            0.1
          );
        });
      }

      if (canRotate && progressRef.current) {
        rotationRef.current = gsap.fromTo(
          progressRef.current,
          { scaleX: 0 },
          { scaleX: 1, duration: SLIDE_SECONDS, ease: "none", onComplete: advance }
        );
        if (pausedRef.current) rotationRef.current.pause();
      }
    },
    { dependencies: [slide.id, canRotate], scope: rootRef, revertOnUpdate: true }
  );

  const onPointerEnter = (event) => {
    if (event.pointerType === "mouse") setPaused(true);
  };
  const onPointerLeave = (event) => {
    if (event.pointerType === "mouse" && !callModalOpen) setPaused(false);
  };
  const onTouchStart = () => {
    clearTimeout(resumeTimer.current);
    setPaused(true);
  };
  const onTouchEnd = () => {
    if (!callModalOpen) resumeTimer.current = setTimeout(() => setPaused(false), 2500);
  };

  return (
    <>
      <div
        ref={rootRef}
        className="fk-root relative w-full overflow-hidden text-white"
        role="region"
        aria-label="Franko Bronya Akyɛdeɛ festive promotion, extended until January 2, 2027"
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onFocus={() => setPaused(true)}
        onBlur={() => !callModalOpen && setPaused(false)}
      >
        <style>{CSS}</style>
        <div className="fk-bg relative">
          <span
            data-shine
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/20 to-transparent"
          />
          <div className="relative z-[1] mx-auto flex max-w-[1920px] flex-col lg:h-11 lg:flex-row lg:items-center lg:px-2">
            {/* Promo message and slide controls */}
            <div className="flex h-8 min-w-0 items-center justify-center gap-2 px-1.5 lg:h-full lg:flex-1 lg:justify-start lg:px-0">
              <div className="flex h-full min-w-0 items-center overflow-hidden">
                <div key={slide.id} ref={stageRef} className="flex min-w-0 items-center gap-1.5 md:gap-2">
                  {slide.icon && (
                    <span data-icon className="shrink-0" style={{ color: COLORS.gold }}>
                      <Icon name={slide.icon} size={16} />
                    </span>
                  )}
                  <span className="fk-text min-w-0 truncate text-[clamp(12px,3.75vw,15px)] font-black leading-none md:text-base lg:text-[14.5px] xl:text-[15.5px]">
                    <span className="sr-only">{plainText(slide.full)}</span>
                    <span aria-hidden="true" className="md:hidden">
                      <Chars parts={slide.tiny || slide.short || slide.full} />
                    </span>
                    <span aria-hidden="true" className="hidden md:inline lg:hidden 2xl:inline">
                      <Chars parts={slide.full} />
                    </span>
                    <span aria-hidden="true" className="hidden lg:inline 2xl:hidden">
                      <Chars parts={slide.short || slide.full} />
                    </span>
                  </span>
                </div>
              </div>
              {canRotate && (
                <div className="hidden shrink-0 items-center md:flex lg:hidden 2xl:flex">
                  {slides.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => goTo(item.id)}
                      aria-label={`Show promotion message ${index + 1} of ${slides.length}`}
                      aria-current={item.id === slide.id ? "true" : undefined}
                      className="flex h-6 items-center rounded px-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <span
                        className="block h-2 rounded-full transition-[width,background-color] duration-300"
                        style={{
                          width: item.id === slide.id ? 18 : 8,
                          backgroundColor: item.id === slide.id ? COLORS.gold : "rgba(255,255,255,.5)",
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Countdown and contact row; becomes one inline row at desktop widths. */}
            <div className="flex h-[34px] items-center gap-1 border-t border-white/20 bg-black/10 px-1.5 lg:contents lg:h-auto lg:gap-0 lg:border-0 lg:bg-transparent lg:px-0">
              <Countdown />
              <Contact onOpenCallModal={() => setCallModalOpen(true)} />
            </div>
          </div>
          {canRotate && (
            <span
              ref={progressRef}
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[3px] w-full origin-left"
              style={{
                transform: "scaleX(0)",
                background: `linear-gradient(90deg,${COLORS.gold},${COLORS.red},${COLORS.greenLight})`,
              }}
            />
          )}
        </div>
      </div>
      <CallModal open={callModalOpen} onClose={() => setCallModalOpen(false)} />
    </>
  );
};

export default AnnouncementBar;