import ProductImage from "./ProductImage";
import { peekPublicRead } from "../utils/publicReadCache";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Splide, SplideSlide } from "@splidejs/react-splide";
import "@splidejs/react-splide/css";

import { getBannerPageAdvertisment } from "../Redux/Slice/advertismentSlice";
import ban from "../assets/banner.jpg";

const backendBaseURL = "https://testing.frankotrading.com";
const BANNER_WIDTH = 1200;
const BANNER_HEIGHT = 484;
const DEFAULT_HEIGHT_RATIO = BANNER_HEIGHT / BANNER_WIDTH;

export default function Carousel() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const splideRef = useRef(null);

  const cachedBanner = peekPublicRead({ endpoint: '/Advertisement/GetAdvertisment', AdsName: 'Banner' });
  const [loading, setLoading] = useState(() => !cachedBanner);
  const [ads, setAds] = useState(() => {
    const rows = Array.isArray(cachedBanner?.data) ? cachedBanner.data : cachedBanner?.data?.data;
    return Array.isArray(rows) ? rows.slice(1) : [];
  });
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)").matches : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    let mounted = true;
    dispatch(getBannerPageAdvertisment())
      .then((res) => {
        if (!mounted) return;
        setAds(Array.isArray(res?.payload) ? res.payload : []);
      })
      .finally(() => mounted && setLoading(false));

    return () => {
      mounted = false;
    };
  }, [dispatch]);

  const filteredAds = useMemo(
    () => (ads || []).filter((ad) => ad?.index !== 0),
    [ads]
  );

  const handleBannerClick = (adsNote) => {
    if (!adsNote || adsNote === "#") return;

    if (adsNote.startsWith("http")) {
      window.location.assign(adsNote);
      return;
    }

    navigate(adsNote);
  };

  const startAutoplay = () => {
    const splide = splideRef.current?.splide;
    const autoplay = splide?.Components?.Autoplay;
    if (autoplay && autoplay.isPaused()) autoplay.play();
  };

  const renderSplide = () => {
    // Keep the static banner (with reserved aspect ratio) whenever there is
    // nothing to slide — an empty Splide collapses and shifts the whole page.
    if (loading || filteredAds.length === 0) {
      return (
        <ProductImage proxyWidth={1600}
          src={ban}
          alt="Franko Trading"
          width={BANNER_WIDTH}
          height={BANNER_HEIGHT}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="w-full h-full object-cover rounded-lg block"
        />
      );
    }

    const options = {
      type: "fade",
      rewind: true,
      arrows: false,
      pagination: true,
      autoplay: true,
      interval: isMobile ? 2500 : 4500,
      speed: 800,
      pauseOnHover: true,
      pauseOnFocus: true,
      resetProgress: false,
      easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
      heightRatio: DEFAULT_HEIGHT_RATIO,
      autoHeight: false,
    };

    return (
      <>
        <style>{`
          .carousel-container * {
            font-family: 'Plus Jakarta Sans', sans-serif;
          }

          .carousel-container .splide,
          .carousel-container .splide__track,
          .carousel-container .splide__list,
          .carousel-container .splide__slide {
            height: 100%;
          }

          .carousel-container .splide.is-initialized,
          .carousel-container .splide.is-rendered {
            visibility: visible;
          }

          .carousel-container .splide__track--fade > .splide__list > .splide__slide {
            transition-property: opacity !important;
          }

          .banner-slide {
            position: relative;
            overflow: hidden;
          }

          .banner-media {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
            border-radius: 0.5rem;
          }

          .carousel-shop-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            height: 38px;
            padding: 0 14px;
            font-size: 13px;
            font-weight: 600;
            color: #fff;
            background: #BF1E30;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            transition: background-color 0.15s ease;
            box-shadow: 0 2px 10px rgba(220, 38, 38, 0.25);
            z-index: 12;
          }
          .carousel-shop-btn:hover { background: #A51A28; }

          @media (max-width: 640px) {
            .carousel-shop-btn { height: 34px; padding: 0 12px; font-size: 12px; }
          }
        `}</style>

        <Splide
          key={isMobile ? "mobile" : "desktop"}
          ref={splideRef}
          options={options}
          onMounted={() => startAutoplay()}
          onMove={() => startAutoplay()}
        >
          {/* Fetched Ads Only */}
          {filteredAds.map((ad, index) => {
            const file = String(ad?.fileName || "").split("\\").pop();
            const imageUrl = `${backendBaseURL}/Media/Ads/${file}`;

            return (
              <SplideSlide key={ad?.id ?? index} className="banner-slide">
                <div
                  onClick={() => handleBannerClick(ad?.adsNote)}
                  className="w-full h-full cursor-pointer relative"
                >
                  <ProductImage proxyWidth={1600}
                    fallbackSrc={ban}
                    src={imageUrl}
                    width={BANNER_WIDTH}
                    height={BANNER_HEIGHT}
                    loading={index === 0 ? "eager" : "lazy"}
                    fetchPriority={index === 0 ? "high" : "auto"}
                    decoding="async"
                    alt={ad?.adsTitle || "Franko Trading promotion"}
                    className="banner-media shadow-lg"
                  />

                  {ad?.adsNote && (
                    <div className="absolute bottom-2 left-2 sm:bottom-4 sm:left-6 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBannerClick(ad?.adsNote);
                        }}
                        className="carousel-shop-btn"
                      >
                        Shop Now
                      </button>
                    </div>
                  )}
                </div>
              </SplideSlide>
            );
          })}
        </Splide>
      </>
    );
  };

  return (
    <div className="mx-auto p-1 md:p-2 carousel-container">
      <div className="w-full relative overflow-hidden rounded-lg aspect-[1200/484] bg-gray-100">
        {renderSplide()}
      </div>
    </div>
  );
}