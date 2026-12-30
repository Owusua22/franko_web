import ProductImage from "./ProductImage";
import { getBrandUrl } from "../utils/productSlug";
import React from "react";
import { useNavigate } from "react-router-dom";

// Importing image assets directly
import Samsung from "../assets/samsung.webp";
import infinix from "../assets/infinix.webp";
import tecno from "../assets/tec.webp";
import Hmd from "../assets/hmd.webp";
import itelImg from "../assets/itel.png";
import Huawei from "../assets/huawel.png";

// Brand data with unique UUIDs
const brands = [
  { id: "760af684-7a19-46ab-acc5-7445ef32073a", name: "Samsung", src: Samsung, w: 280, h: 119 },
  { id: "c163ee86-1d24-4c97-943b-1f82a09c6066", name: "Infinix", src: infinix, w: 180, h: 146 },
  { id: "86cca959-70a4-448e-86f1-3601309f49a6", name: "Tecno", src: tecno, w: 360, h: 70 },
  { id: "fb694e59-77be-455f-9573-acf917ffb39d", name: "HMD", src: Hmd, w: 240, h: 134 },
  { id: "4c1dba1d-61b2-4ec3-9c03-38036dd02c89", name: "Itel", src: itelImg, w: 260, h: 164 },
  { id: "d643698d-f794-4d33-9237-4a913aa463a2", name: "Huawei", src: Huawei, w: 160, h: 149 },
];

const BrandsBanner = () => {
  const navigate = useNavigate();

  const handleBrandClick = (brandId) => {
    navigate(getBrandUrl(brands.find(b => b.id === brandId)));
  };

  return (
    <>
      <style>{`
        :root {
          --bb-font: 'Plus Jakarta Sans', sans-serif;
          --bb-green: #006738;
          --bb-green-mid: #007A41;
          --bb-green-light: #DAFEEE;
          --bb-green-lighter: #EFFEF7;
          --bb-green-accent: #00A057;
          --bb-dark: #1a1a1a;
          --bb-mid: #555;
          --bb-light: #888;
          --bb-border: #e0e0e0;
          --bb-bg-subtle: #f7f7f7;
          --bb-radius: 4px;
        }

        .bb-root, .bb-root * {
          font-family: var(--bb-font);
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
          box-sizing: border-box;
        }

        /* ==================== HEADER ==================== */

        .bb-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }

        .bb-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }

        .bb-title-accent {
          width: 4px;
          height: 22px;
          border-radius: 2px;
          background: var(--bb-green);
          flex-shrink: 0;
        }

        @media (min-width: 768px) {
          .bb-title-accent { height: 26px; }
        }

        .bb-title {
          font-size: 17px;
          font-weight: 800;
          color: var(--bb-dark);
          letter-spacing: -0.02em;
          line-height: 1;
          white-space: nowrap;
        }

        @media (min-width: 768px) {
          .bb-title { font-size: 20px; }
        }

        .bb-header-line {
          flex: 1;
          height: 1px;
          background: var(--bb-border);
          min-width: 20px;
        }

        /* ==================== BRAND CARDS ==================== */

        .bb-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
        }

        @media (min-width: 640px) {
          .bb-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }

        @media (min-width: 768px) {
          .bb-grid {
            grid-template-columns: repeat(6, 1fr);
            gap: 16px;
          }
        }

        .bb-card {
          width: 100%;
          border: 1px solid var(--bb-border);
          border-radius: var(--bb-radius);
          background: #fff;
          padding: 20px 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
          min-height: 80px;
        }

        @media (min-width: 768px) {
          .bb-card {
            padding: 24px 20px;
            min-height: 90px;
          }
        }

        .bb-card:hover {
          border-color: var(--bb-green-accent);
          box-shadow: 0 4px 16px rgba(20, 83, 45, 0.08);
        }

        .bb-card img {
          max-height: 40px;
          height: auto;
          width: auto;
          max-width: 100%;
          object-fit: contain;
          transition: transform 0.3s ease;
        }

        @media (min-width: 768px) {
          .bb-card img {
            max-height: 48px;
          }
        }

        .bb-card:hover img {
          transform: scale(1.05);
        }
      `}</style>

      <section className="bb-root py-6 bg-white">
        <div className="mx-auto px-4 md:px-16">
          {/* Header section */}
          <div className="bb-header">
            <div className="bb-title-wrap">
              <div className="bb-title-accent" />
              <h2 className="bb-title">Shop by Brand</h2>
            </div>
            <div className="bb-header-line" />
          </div>

          {/* Brand cards */}
          <div className="bb-grid">
            {brands.map((brand) => (
              <button
                type="button"
                key={brand.id}
                onClick={() => handleBrandClick(brand.id)}
                className="bb-card"
                aria-label={`Shop ${brand.name}`}
              >
                <ProductImage proxyWidth={480}
                  loading="lazy"
                  decoding="async"
                  src={brand.src}
                  alt={brand.name}
                  width={brand.w}
                  height={brand.h}
                  style={{ aspectRatio: `${brand.w} / ${brand.h}` }}
                />
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
};

export default BrandsBanner;