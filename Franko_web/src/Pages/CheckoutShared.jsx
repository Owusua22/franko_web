import ProductImage from "../Component/ProductImage";
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { Input, Radio, Divider, message, Modal } from 'antd';
import { validateCart, checkOutOrder, updateOrderDelivery, saveCheckoutDetails, saveAddressDetails, FRIENDLY_PRICE_UPDATE_MSG } from '../Redux/Slice/orderSlice';
import { validateAccount, debitCustomer, checkTransactionStatus, resetPaymentState, sendMoMoOtp, verifyMoMoOtp, resetOtpState } from '../Redux/Slice/paymentSlice';
import { clearCart, getCartById } from '../Redux/Slice/cartSlice';
import CheckoutForm from '../Component/CheckoutForm';
import AuthModal from '../Component/AuthModal';
import locations from '../Component/Locations';
import {
  ShoppingBagIcon, LockClosedIcon, UserIcon, ExclamationTriangleIcon,
  PhoneIcon, ShieldCheckIcon, TruckIcon, ClockIcon, ArrowRightIcon,
  DevicePhoneMobileIcon,
} from '@heroicons/react/24/outline';
import { CheckCircleIcon as CheckCircleSolid } from '@heroicons/react/24/solid';
import frankoLogo from '../assets/frankoIcon.png';
import mtnLogo from '../assets/momo.webp';
import vodafoneLogo from '../assets/voda.webp';
import airteltigoLogo from '../assets/AT.webp';
import {
  paymentOutcome, generateOrderCode, buildOrderDetails,
  assertOrderDetails, completedOrderRoute, assertOrderAccepted,
  readJSON, removeDraft, detectMoMoNetwork, toGhanaMsisdn,
  readVerifiedMoMoNumbers, isMoMoNumberVerified, markMoMoNumberVerified,
  isValidVerificationCode,
} from '../utils/checkoutFlow.mjs';
import { resolveGeoLocation } from '../utils/deliveryLocation.mjs';
import { dedupeCartItems, normalizeCartItems } from '../utils/cartItems.mjs';
import {
  applyRegionalDeliveryRules,
  getManualRegionRule,
  isCashOnDeliveryAllowedForRegion,
  regionDisplayName,
} from '../utils/regionDelivery.mjs';
import { appStorage as appLocalStorage } from '../utils/secureLocalStorageInit';
import {
  loadSavedDeliveryDetails,
  saveSavedDeliveryDetails,
  clearSavedDeliveryDetails,
  deliveryInfoFromSaved,
} from '../utils/savedDelivery.mjs';

const price = item => Number(item?.unitPrice ?? item?.UnitPrice ?? item?.price ?? item?.Price ?? 0) || 0;
const qty = item => Math.max(1, parseInt(item?.quantity ?? item?.Quantity ?? item?.qty ?? 1, 10) || 1);
const customerId = c => c?.customerAccountNumber ?? c?.CustomerAccountNumber ?? c?.customerId;
const customerNameOf = c => `${c?.firstName || ''} ${c?.lastName || ''}`.trim();
/* A "guest" value is never a real recipient name or a real address. */
const isGuestValue = v => !v || /^\s*guest\b/i.test(String(v)) || /^\s*n\/?a\s*$/i.test(String(v));
const NETWORKS = { mtn: 'MTN', vodafone: 'VODAFONE', airteltigo: 'AIRTELTIGO' };

/* A listed town is FREE only when its delivery_fee explicitly says so
   (the string "Free delivery" in Locations.js, e.g. Greater Accra towns).
   A numeric 0 fee or an 'N/A' fee is NOT free — those display
   "Delivery fee to be confirmed" and do not get Cash on Delivery. */
const isFreeListedFee = (fee) =>
  String(fee ?? '').trim().toLowerCase().includes('free');

const findListedTownFee = (d) => {
  // Manual addresses have an unknown fee — never classify them by lookup.
  if (!d?.address || d?.isManual) return undefined;
  const match = String(d.address).match(/^(.*)\s*\(([^)]+)\)\s*$/);
  if (!match) return undefined;
  const town = match[1].trim().toLowerCase();
  const region = match[2].trim().toLowerCase();
  const regionData = (Array.isArray(locations) ? locations : []).find(
    r => String(r.region || '').trim().toLowerCase() === region
  );
  const townData = regionData?.towns?.find(
    t => String(t.name || '').trim().toLowerCase() === town
  );
  return townData?.delivery_fee;
};

const isFreeDeliveryAddress = (d) =>
  Boolean(d?.isFreeDelivery) ||
  String(d?.feeDisplay || '').trim().toLowerCase().includes('free') ||
  isFreeListedFee(findListedTownFee(d));

/* Cash on Delivery is offered for: agent orders, explicitly free-delivery
   locations ("Free delivery" in Locations.js), and paid-delivery
   locations (fee > 0). It is not offered when the fee is zero or 'N/A'
   (fee to be confirmed — manual addresses and 0-fee towns), nor before
   a location has been chosen, nor on the Telecel checkout. */
const canOfferCashOnDelivery = ({ telecel, isAgent, delivery }) => {
  if (telecel) return false;
  // Agent orders are completely unaffected by the customer region rules
  // (Feature 3: the agent model is preserved exactly as before).
  if (isAgent) return true;
  // Regional rules (utils/regionDelivery.mjs): Ashanti manual/GPS
  // addresses are Mobile Money ONLY — Cash on Delivery is never offered
  // there, even though the address itself is free delivery.
  if (!isCashOnDeliveryAllowedForRegion(delivery)) return false;
  if (!String(delivery?.address || '').trim()) return false;
  if (isFreeDeliveryAddress(delivery)) return true;
  return Number(delivery?.fee) > 0;
};

/* ── Customer service (MoMo ValidateCart failure) ───────────────────
   When MoMo is selected and ValidateCart is not successful, we show
   "Contact our customer service for assistance" and redirect the user
   to the Contact Us page. Verify CONTACT_US_ROUTE matches App.jsx. */
const CUSTOMER_SERVICE_NUMBER = '0246422338';
const CUSTOMER_SERVICE_TEL = 'tel:+233246422338';
const CUSTOMER_SERVICE_DISPLAY = '024 642 2338';
const SECONDARY_SUPPORT_TEL = 'tel:+233302225651';
const SECONDARY_SUPPORT_DISPLAY = '030 222 5651';
const CONTACT_US_ROUTE = '/contact';
const VALIDATE_CART_SUPPORT_MSG = 'We could not validate your cart for Mobile Money payment. Please contact our customer service for assistance.';
const PAYMENT_MODAL_SUPPORT_MSG = 'Please contact our customer service for assistance.';
const TELECEL_ONLY_MSG = 'Telecel checkout accepts Telecel numbers only.';
const VALIDATE_CART_REDIRECT_SECONDS = 3;
/* Shown in the order summary and throughout the payment flow. */
const DELIVERY_72H_LABEL = 'Within 72 hours';

const normalizePhoneToTel = (phoneOrTel = '') => {
  const s = String(phoneOrTel || '').trim();
  if (!s) return CUSTOMER_SERVICE_TEL;
  if (/^tel:/i.test(s)) return s;
  const digits = s.replace(/[^\d+]/g, '');
  if (!digits) return CUSTOMER_SERVICE_TEL;
  if (digits.startsWith('+')) return `tel:${digits}`;
  if (digits.startsWith('233')) return `tel:+${digits}`;
  if (digits.startsWith('0')) return `tel:+233${digits.slice(1)}`;
  return `tel:${digits}`;
};

const openPhoneCall = (phoneOrTel, e) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const telUri = normalizePhoneToTel(phoneOrTel);
  if (typeof window !== 'undefined' && telUri) {
    window.location.href = telUri;
  }
};

const CALLABLE_PHONE_RE = /(\+?233[\s-]?(?:24[\s-]?642[\s-]?2338|30[\s-]?222[\s-]?5651)|024[\s-]?642[\s-]?2338|030[\s-]?222[\s-]?5651)/g;

const renderTextWithCallablePhones = (text) => {
  const raw = String(text || '');
  if (!raw) return null;
  const parts = raw.split(CALLABLE_PHONE_RE);
  return parts.map((part, idx) => {
    if (idx % 2 === 1 && part) {
      const telUri = normalizePhoneToTel(part);
      return (
        <a
          key={`${part}-${idx}`}
          href={telUri}
          onClick={e => openPhoneCall(telUri, e)}
          style={{ color: 'inherit', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer' }}
        >
          {part}
        </a>
      );
    }
    return part;
  });
};

/* ── Auto-recheck: 2 minutes of inactivity inside the approval modal ── */
const AUTO_RECHECK_MS = 120000;
const AUTO_RECHECK_RETRY_MS = 30000; // retry if the status check itself fails (network)
const fmtClock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* Pending-phase payment auto-check: while the "Check Your Phone" modal
   is showing (before the payment help / review modal appears), check
   Transflow every 30 seconds for a successful or unsuccessful payment
   — success places the order, failure cancels. Previously this polled
   every ~4 seconds. If the window expires with no confirmed outcome,
   the help (review) modal is displayed instead (see poll() below). */
const PAYMENT_POLL_INTERVAL_MS = 30000;
const PAYMENT_POLL_WINDOW_MS = 65000;

/* A MoMo prompt pushed the instant the OTP is verified often never reaches
   the customer's phone, so wait before sending it. */
const POST_OTP_PROMPT_DELAY_MS = 4000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const checkoutStyles = `
:root{--co-green:#006738;--co-green-mid:#007A41;--co-green-600:#00914E;--co-green-light:#DAFEEE;--co-green-lighter:#EFFEF7;--co-dark:#1a1a1a;--co-mid:#555;--co-light:#888;--co-border:#e0e0e0;--co-bg:#f7f7f7;--co-red:#BF1E30;--co-radius:4px;--co-radius-xl:4px}
.co-root,.co-root *{box-sizing:border-box;font-family:'Plus Jakarta Sans',sans-serif;-webkit-font-smoothing:antialiased}.co-root{min-height:100vh;background:#fff;color:var(--co-dark)}
.co-tel{--co-green:#A51A28;--co-green-mid:#8F1624;--co-green-600:#A51A28;--co-green-lighter:#FDF0F1;--co-green-light:#F6E3E5}.co-tel .co-page-header{background:#A51A28;color:white;padding:18px;border-radius:4px}.co-tel .co-page-count{color:#FFEAEC}.co-tel .co-page-header-accent{background:#FFD400}
.co-container{max-width:1780px;margin:0 auto;padding:24px 16px 100px}@media(min-width:1024px){.co-container{padding:32px 40px}}
.co-page-header{display:flex;align-items:center;gap:16px;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid var(--co-border)}.co-page-header-accent{width:4px;height:28px;border-radius:2px;background:var(--co-green)}.co-page-title{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0}.co-page-count{font-size:13px;color:var(--co-light);margin:4px 0 0}.co-page-header-line{display:none;flex:1;height:1px;background:var(--co-border)}@media(min-width:768px){.co-page-header-line{display:block}}
.co-layout{display:flex;flex-direction:column;gap:20px}@media(min-width:1024px){.co-layout{flex-direction:row;gap:24px}}.co-sidebar{flex-shrink:0}@media(min-width:1024px){.co-sidebar{width:420px}}.co-main{flex:1;min-width:0}
.co-card{background:#fff;border:1px solid var(--co-border);border-radius:var(--co-radius);overflow:hidden}.co-card-header{padding:16px 20px;border-bottom:1px solid #f0f0f0}.co-card-title{font-size:16px;font-weight:800;margin:0}.co-card-body{padding:16px 20px}.co-section-accent{display:flex;gap:4px;margin-top:8px}.co-section-accent-bar{height:2px;width:32px;background:var(--co-green-600)}.co-section-accent-line{height:2px;flex:1;background:#f0f0f0}
.co-auth-banner,.co-warning-banner,.co-lock-banner,.co-agent-banner{display:flex;gap:12px;padding:12px 14px;border-radius:4px;margin-bottom:16px}.co-auth-banner{background:#EFFEF7;border:1px solid #B8FADC}.co-lock-banner{background:var(--co-green-lighter);border:1.5px solid var(--co-green-light);align-items:flex-start}.co-lock-banner p{font-size:12px;font-weight:600;color:var(--co-green);margin:0;line-height:1.5}.co-lock-banner strong{font-weight:900}
.co-agent-banner{background:#eff6ff;border:1.5px solid #bfdbfe;align-items:flex-start}.co-agent-banner p{font-size:12px;font-weight:600;color:#1e40af;margin:0;line-height:1.5}.co-agent-banner strong{font-weight:900}
.co-auth-banner-icon{width:36px;height:36px;border-radius:4px;background:#fff;border:1px solid #B8FADC;display:grid;place-items:center;flex-shrink:0}.co-auth-banner-copy{flex:1}.co-auth-banner-title{font-size:13px;font-weight:800;color:var(--co-green);margin:0 0 3px}.co-auth-banner-desc{font-size:12px;color:#007A41;margin:0;line-height:1.45}.co-auth-banner-btn{margin-top:8px;border:0;background:var(--co-green);color:#fff;border-radius:var(--co-radius);padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer}
.co-toggle-wrap{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:var(--co-bg);border:1px solid var(--co-border);border-radius:4px;cursor:pointer;margin-bottom:16px}.co-toggle-left{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--co-mid)}.co-toggle-track{width:40px;height:22px;border-radius:11px;padding:2px;transition:background .2s;flex-shrink:0}.co-toggle-track-off{background:#d1d5db}.co-toggle-track-on{background:var(--co-green-600)}.co-toggle-knob{width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .2s}.co-toggle-knob-on{transform:translateX(18px)}.co-warning-banner{background:#fffbeb;border:1px solid #fde68a;align-items:flex-start}.co-warning-banner p{font-size:12px;font-weight:600;color:#92400e;margin:0;line-height:1.5}
.co-items-list{max-height:380px;overflow-y:auto;padding-right:4px}.co-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #f5f5f5}.co-item:last-child{border-bottom:0}.co-item-left{display:flex;gap:12px;flex:1;min-width:0}.co-item-img,.co-item-img-placeholder{width:56px;height:56px;border-radius:var(--co-radius);object-fit:cover;border:1px solid #f0f0f0;flex-shrink:0}.co-item-img-placeholder{display:flex;align-items:center;justify-content:center;background:var(--co-bg);font-size:10px;color:var(--co-light)}.co-item-info{flex:1;min-width:0}.co-item-name{font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0 0 2px}.co-item-unit{font-size:12px;color:var(--co-light);margin:0}.co-item-qty{display:inline-flex;margin-top:4px;padding:2px 8px;border-radius:100px;background:var(--co-green-lighter);font-size:11px;font-weight:700;color:var(--co-green)}.co-item-price{font-size:14px;font-weight:900;flex-shrink:0}
.co-totals{padding-top:16px;border-top:1px solid var(--co-border)}.co-total-row{display:flex;align-items:center;justify-content:space-between;padding:6px 0;font-size:14px}.co-total-row-label{color:var(--co-mid)}.co-total-row-value{font-weight:700}.co-total-row-free{font-weight:700;color:var(--co-green-600)}.co-total-row-warning{font-weight:600;color:#d97706}.co-service-charge{display:flex;justify-content:space-between;padding:8px 12px;background:#eff6ff;border-radius:var(--co-radius);margin:8px 0}.co-service-charge span{font-size:13px;font-weight:600;color:#1e40af}.co-grand-total{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:linear-gradient(135deg,#FEF2F3,#fff7ed);border-radius:var(--co-radius);margin-top:8px;border:1px solid #FFC9CF}.co-grand-total-label,.co-grand-total-value{font-weight:900;color:var(--co-red)}.co-grand-total-value{font-size:18px}.co-charge-note{font-size:11px;color:var(--co-light);text-align:center;font-style:italic;margin-top:6px}

/* ── Delivery within 72 hours (order summary + payment flow) ── */
.co-delivery-72{display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,#EFFEF7,#ffffff);border:1px solid #B8FADC;border-radius:14px;padding:11px 14px;margin:10px 0}
.co-delivery-72-icon{width:38px;height:38px;border-radius:12px;background:var(--co-green);color:#fff;display:grid;place-items:center;flex-shrink:0;box-shadow:0 4px 10px #00673833}
.co-delivery-72-label{font-size:10px;color:#007A41;font-weight:800;text-transform:uppercase;letter-spacing:.08em;margin:0}
.co-delivery-72-value{font-size:15px;font-weight:900;color:var(--co-green);margin:1px 0 0;line-height:1.25}
.co-delivery-72-clock{margin-left:auto;color:#00914E;display:grid;place-items:center;flex-shrink:0}
.co-tel .co-delivery-72{border-color:#F6E3E5;background:linear-gradient(135deg,#FDF0F1,#ffffff)}
.co-tel .co-delivery-72-icon{background:#A51A28;box-shadow:0 4px 10px #A51A2833}
.co-tel .co-delivery-72-label,.co-tel .co-delivery-72-value{color:#A51A28}
.co-tel .co-delivery-72-clock{color:#A51A28}

.co-payment-section{margin-top:20px}.co-payment-title{font-size:14px;font-weight:800;margin:0 0 12px}.co-payment-options{display:flex;flex-direction:column;gap:8px}.co-payment-option{display:flex;align-items:center;gap:12px;padding:12px 16px;border:2px solid var(--co-border);border-radius:4px;cursor:pointer;background:#fff}.co-payment-option-active{border-color:var(--co-green-600)!important;background:var(--co-green-lighter)!important}.co-payment-option-text{font-size:14px;font-weight:600;color:var(--co-mid)}
.co-momo-box{margin-top:12px;padding:14px 16px;border:1.5px solid var(--co-green-light);background:var(--co-green-lighter);border-radius:4px;display:flex;flex-direction:column;gap:10px}.co-momo-box-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.co-momo-box-label{font-size:13px;font-weight:800;color:var(--co-dark)}.co-momo-badges{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.co-badge-verified{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;background:#DAFEEE;color:#007A41;padding:3px 9px;border-radius:100px;border:1px solid #5EC98F}.co-badge-unverified{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;background:#fef3c7;color:#92400e;padding:3px 9px;border-radius:100px;border:1px solid #fcd34d}.co-badge-net{font-size:11px;font-weight:700;background:#fff;color:var(--co-green);padding:3px 9px;border-radius:100px;border:1px solid var(--co-green-light)}.co-momo-input-row{display:flex;gap:8px;align-items:center}.co-momo-hint{font-size:12px;color:var(--co-mid);margin:0;line-height:1.45}.co-momo-hint-err{font-size:12px;color:var(--co-red);font-weight:600;margin:0}
.co-otp-input{text-align:center;font-size:26px!important;font-weight:800!important;letter-spacing:.35em;height:62px!important;border-radius:14px!important;border:1.5px solid #e5e7eb!important;background:#fff!important}.co-otp-input:focus,.co-otp-input:focus-within{border-color:#00914E!important;box-shadow:0 0 0 4px #00914E22!important}
.co-otp-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px}.co-otp-link{background:none;border:0;color:var(--co-green);font-size:12px;font-weight:700;cursor:pointer;padding:4px 0}.co-otp-link:disabled{color:#9ca3af;cursor:not-allowed}
.co-btn-primary,.co-btn-danger,.co-btn-secondary{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:4px;font-weight:700;cursor:pointer;transition:.15s;font-family:inherit}.co-btn-primary{padding:14px;background:var(--co-green);color:#fff;border:0;font-size:14px}.co-btn-primary:hover{background:var(--co-green-mid)}.co-btn-primary:disabled{background:#d1d5db;cursor:not-allowed}.co-btn-danger{padding:12px;background:#fff;color:var(--co-red);border:1px solid #FFC9CF;font-size:14px}.co-btn-danger:hover{background:#FEF2F3}.co-btn-secondary{padding:9px 12px;background:#fff;color:var(--co-dark);border:1px solid var(--co-border);font-size:13px}.co-btn-secondary:hover{background:var(--co-bg)}.co-sticky-bottom{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid var(--co-border);padding:12px 16px;z-index:40;box-shadow:0 -2px 12px #0001;display:block}@media(min-width:1024px){.co-sticky-bottom{display:none}}.co-desktop-btn{display:none;margin-top:20px}@media(min-width:1024px){.co-desktop-btn{display:block}}
.co-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px 24px;min-height:400px}.co-empty-icon{width:72px;height:72px;border-radius:50%;background:var(--co-bg);display:grid;place-items:center;margin-bottom:16px;border:1px solid var(--co-border)}.co-empty-title{font-size:22px;font-weight:800;margin-bottom:8px}.co-empty-desc{font-size:14px;color:var(--co-light);margin-bottom:24px}
.co-loading-overlay{position:fixed;inset:0;background:#0008;backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:10000}.co-loading-card{background:#fff;border-radius:var(--co-radius-xl);padding:32px;display:flex;flex-direction:column;align-items:center;gap:16px;box-shadow:0 20px 60px #0003}.co-spinner{width:40px;height:40px;border:4px solid var(--co-green-light);border-top-color:var(--co-green-600);border-radius:50%;animation:co-spin .8s linear infinite}@keyframes co-spin{to{transform:rotate(360deg)}}.co-loading-text{font-size:15px;font-weight:700;color:var(--co-mid)}

/* ══════════════════════════════════════════════════════════════════
   PAYMENT MODAL — modern redesign
   Soft grey canvas, floating white cards, gradient hero with the
   amount + order reference + "Delivery within 72 hours" pill,
   a 3-step progress indicator, large rounded inputs, tactile
   network tiles and a gradient pay button with a soft shadow.
   ══════════════════════════════════════════════════════════════════ */
.pm-modal-wrap{display:flex;flex-direction:column;max-height:calc(100vh - 32px);background:#f6f8f7;font-family:'Plus Jakarta Sans',sans-serif}
.pm-hero{position:relative;overflow:hidden;padding:22px 22px 20px;background:linear-gradient(140deg,#004727 0%,#006738 52%,#00914E 100%);color:#fff}
.pm-hero::before{content:'';position:absolute;right:-48px;top:-64px;width:170px;height:170px;}
.pm-hero::after{content:'';position:absolute;left:-30px;bottom:-70px;width:130px;height:130px;border-radius:50%;background:rgba(255,255,255,.06)}
.co-tel .pm-hero{background:linear-gradient(140deg,#75121E 0%,#A51A28 55%,#C12738 100%)}
.pm-hero-top{position:relative;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.pm-brand{display:flex;align-items:center;gap:11px;min-width:0}
.pm-logo{height:34px;width:auto;object-fit:contain;filter:brightness(0) invert(1)}
.pm-brand-name{font-size:13px;font-weight:800;letter-spacing:.01em;margin:0;line-height:1.2}
.pm-brand-sub{font-size:9px;font-weight:700;color:rgba(255,255,255,.62);text-transform:uppercase;letter-spacing:.14em;margin:2px 0 0}
.pm-hero-amount-wrap{text-align:right;flex-shrink:0}
.pm-hero-amount-label{font-size:9px;font-weight:800;color:rgba(255,255,255,.62);text-transform:uppercase;letter-spacing:.16em;margin:0}
.pm-hero-amount{font-size:27px;font-weight:900;color:#fff;margin:2px 0 0;line-height:1.1;letter-spacing:-.02em}
.pm-hero-meta{position:relative;z-index:1;display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.pm-pill{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;padding:6px 11px;border-radius:100px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.24);color:#fff}
.pm-pill-delivery{background:#fff;border-color:#fff;color:#006738;box-shadow:0 4px 12px rgba(0,0,0,.16)}
.co-tel .pm-pill-delivery{color:#A51A28}
.pm-steps{position:relative;z-index:1;display:flex;align-items:center;margin-top:18px}
.pm-step{display:flex;align-items:center;gap:7px;flex-shrink:0}
.pm-step-dot{width:23px;height:23px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:900;background:rgba(255,255,255,.16);border:1.5px solid rgba(255,255,255,.45);color:#fff;transition:.2s}
.pm-step-dot-done{background:#fff;border-color:#fff;color:#006738}
.co-tel .pm-step-dot-done{color:#A51A28}
.pm-step-label{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,255,255,.75)}
.pm-step-label-done{color:#fff}
.pm-step-line{flex:1;height:2px;border-radius:2px;background:rgba(255,255,255,.25);margin:0 10px;min-width:12px}
.pm-step-line-done{background:#fff}
.pm-body{padding:18px 18px 14px;display:flex;flex-direction:column;gap:14px;background:#f6f8f7;overflow-y:auto}
.pm-card{background:#fff;border:1px solid #e6ece9;border-radius:18px;padding:16px;box-shadow:0 1px 3px rgba(16,24,40,.05)}
.pm-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.pm-card-label{font-size:13px;font-weight:800;color:#111827;margin:0}
.pm-card-hint{font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap}
.pm-detected-badge{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:800;color:#006738;background:#EFFEF7;border:1px solid #B8FADC;padding:3px 9px;border-radius:100px;white-space:nowrap}
.pm-input-icon{width:29px;height:29px;border-radius:50%;background:#EFFEF7;display:grid;place-items:center;flex-shrink:0}
.co-tel .pm-input-icon{background:#FDF0F1}
.pm-input.ant-input,.pm-input input{font-weight:700!important;color:#111827!important}
.pm-input-error{font-size:11px;color:#BF1E30;font-weight:600;margin-top:7px;line-height:1.45}
.pm-input-ok{font-size:11px;color:#007A41;font-weight:700;margin-top:7px}
.pm-networks{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.pm-network-tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:5px;padding:15px 6px 12px;border:2px solid #e8ecea;border-radius:16px;background:#fbfcfc;min-height:92px;cursor:pointer;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease,background .16s ease;font-family:inherit;width:100%}
.pm-network-tile:hover:not(:disabled){transform:translateY(-2px);border-color:#c4cdc9;box-shadow:0 8px 18px rgba(16,24,40,.08)}
.pm-network-tile:disabled{cursor:not-allowed}
.pm-network-tile-selected{box-shadow:0 10px 22px rgba(16,24,40,.12)}
.pm-network-check{position:absolute;top:7px;right:7px;display:grid;place-items:center}
.pm-network-logo{width:44px;height:44px;object-fit:contain;border-radius:12px;background:#fff}
.pm-network-name{font-size:12px;font-weight:800;margin:0;color:#111827;line-height:1.2}
.pm-network-sub{font-size:9px;font-weight:700;color:#9ca3af;margin:0;text-transform:uppercase;letter-spacing:.06em}
.pm-network-sub-selected{color:#007A41}
.pm-status{border-radius:14px;padding:12px 14px;display:flex;align-items:flex-start;gap:10px;font-size:13px;line-height:1.5;font-weight:600}
.pm-status-checking{background:#fffbeb;border:1px solid #fde68a;color:#92400e;align-items:center}
.pm-status-valid{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;align-items:center}
.pm-status-invalid{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;flex-direction:column;gap:10px}
.pm-status-name{font-size:13px;font-weight:800;color:#065f46;margin:0}
.pm-status-sub{font-size:11px;font-weight:600;color:#059669;margin:1px 0 0}
.pm-call-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pm-call-btn{display:inline-flex;align-items:center;gap:6px;background:#006738;color:#fff;padding:8px 14px;border-radius:100px;font-size:12px;font-weight:800;text-decoration:none;cursor:pointer;box-shadow:0 4px 12px rgba(0,103,56,.25)}
.pm-call-btn-alt{background:#fff;color:#006738;border:1.5px solid #B8FADC;box-shadow:none}
.co-tel .pm-call-btn{background:#A51A28;box-shadow:0 4px 12px rgba(165,26,40,.25)}
.co-tel .pm-call-btn-alt{background:#fff;color:#A51A28;border-color:#F6C9CE}
.pm-pay-btn{height:56px!important;border-radius:15px!important;padding:0 22px!important;background:linear-gradient(135deg,#006738,#00914E)!important;font-size:15px!important;font-weight:800!important;box-shadow:0 12px 26px rgba(0,103,56,.30)!important;letter-spacing:.01em}
.pm-pay-btn:hover:not(:disabled){filter:brightness(1.07);transform:translateY(-1px)}
.pm-pay-btn:disabled{box-shadow:none!important;transform:none}
.co-tel .pm-pay-btn{background:linear-gradient(135deg,#A51A28,#C12738)!important;box-shadow:0 12px 26px rgba(165,26,40,.30)!important}
.pm-security{display:flex;align-items:center;justify-content:center;gap:6px;font-size:10px;font-weight:600;color:#9aa5a0;padding:2px 4px 4px;text-align:center;line-height:1.5}
.pm-otp-icon{width:62px;height:62px;border-radius:50%;background:#EFFEF7;border:1px solid #B8FADC;display:grid;place-items:center;margin:0 auto;color:#006738}
.co-tel .pm-otp-icon{background:#FDF0F1;border-color:#F6E3E5;color:#A51A28}
.pm-phone-pill{display:inline-flex;align-items:center;gap:8px;background:#EFFEF7;border:1px solid #B8FADC;border-radius:100px;padding:7px 15px;flex-wrap:wrap;justify-content:center}
.pm-phone-pill-num{font-size:15px;font-weight:900;color:#006738}
.pm-phone-pill-net{font-size:10px;font-weight:800;color:#007A41;background:#DAFEEE;padding:3px 9px;border-radius:100px}
.co-tel .pm-phone-pill{background:#FDF0F1;border-color:#F6E3E5}
.co-tel .pm-phone-pill-num{color:#A51A28}
.co-tel .pm-phone-pill-net{color:#A51A28;background:#F6E3E5}
.pm-pending-anim{position:relative;width:78px;height:78px}.pm-pending-ring-outer,.pm-pending-ring-spin{position:absolute;inset:0;border-radius:50%}.pm-pending-ring-outer{border:3px solid #DAFEEE}.pm-pending-ring-spin{border:3px solid transparent;border-top-color:var(--co-green-600);animation:co-spin 1s linear infinite}.pm-pending-ring-inner{position:absolute;inset:9px;border:2px solid #EFFEF7;border-radius:50%;display:grid;place-items:center;background:#DAFEEE}.co-guide-steps-wrap{background:#fff;border:1px solid #f0f0f0;border-radius:var(--co-radius);overflow:hidden}.co-guide-steps-header{padding:10px 14px;border-bottom:1px solid #f5f5f5}.co-guide-steps-body{padding:14px;max-height:280px;overflow:auto}.co-guide-step{display:flex;gap:12px;align-items:flex-start;margin-bottom:10px}.co-guide-step-num{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:11px;font-weight:900;flex-shrink:0}.co-guide-step-text{font-size:13px;color:var(--co-mid);margin:3px 0 0;line-height:1.4}

/* Auto-recheck countdown strip (Approve-payment modal) */
.co-autocheck{display:flex;align-items:center;justify-content:center;gap:8px;background:#fffbeb;border:1px solid #fde68a;border-radius:4px;padding:9px 12px;font-size:12px;font-weight:600;color:#92400e;line-height:1.45}
.co-autocheck-dot{width:8px;height:8px;border-radius:50%;background:#f59e0b;flex-shrink:0;animation:co-pulse 1.4s ease-in-out infinite}
.co-autocheck-checking{display:inline-flex;align-items:center;gap:7px;color:var(--co-green);font-weight:700}
.co-autocheck-spinner{width:14px;height:14px;border:2px solid var(--co-green-light);border-top-color:var(--co-green-600);border-radius:50%;animation:co-spin .7s linear infinite;flex-shrink:0}
@keyframes co-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}
@media (prefers-reduced-motion:reduce){.co-autocheck-dot,.co-autocheck-spinner{animation:none!important}}

/* ── Customer-service support modal (MoMo ValidateCart failure) ── */
.co-support-phone{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;border:1.5px solid #B8FADC;border-radius:4px;padding:12px 16px;text-decoration:none}
.co-support-phone-num{font-size:20px;font-weight:900;color:#006738;letter-spacing:.02em}
.co-support-actions{display:flex;flex-direction:column;gap:8px;width:100%}
.co-btn-call{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:4px;font-weight:700;cursor:pointer;transition:.15s;font-family:inherit;padding:13px;background:#006738;color:#fff;border:0;font-size:14px;text-decoration:none}
.co-btn-call:hover{background:#007A41}
.co-btn-contact{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:4px;font-weight:700;cursor:pointer;transition:.15s;font-family:inherit;padding:13px;background:#fff;color:#006738;border:1.5px solid #006738;font-size:14px}
.co-btn-contact:hover{background:#EFFEF7}
`;

export default function CheckoutShared({ telecel = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const cartState = useSelector(s => s.cart || {});
  const customerState = useSelector(s => s.customer ?? s.customerReducer ?? s.customers ?? {});
  const customer = customerState.currentCustomer ?? customerState.customer ?? customerState.customerDetails ?? customerState.data ?? customerState.user ?? customerState.profile ?? customerState;
  const loggedIn = Boolean(customerId(customer));
  const stored = readJSON('checkoutDetails', {});
  const savedCustomer = readJSON('customer', {});

  // ═════════════════════════════════════════════════════════════════
  // ACCOUNT TYPE — resolved BEFORE any state initializer so the very
  // first render already knows whether this is an agent session.
  // ═════════════════════════════════════════════════════════════════
  const accountType = String(customer?.accountType ?? savedCustomer?.accountType ?? '').toLowerCase();
  const isAgent = accountType === 'agent';

  // ── Registered account defaults (customers only) ─────────────────
  const accountPhone = customer?.contactNumber || customer?.ContactNumber || customer?.phone || customer?.telephone || customer?.phoneNumber || savedCustomer?.contactNumber || savedCustomer?.ContactNumber || savedCustomer?.phone || '';
  const accountName = customerNameOf(customer) || customerNameOf(savedCustomer);

  const [items, setItems] = useState(() => {
    const fallback = telecel
      ? (Array.isArray(location.state?.items) && location.state.items.length
          ? location.state.items
          : readJSON('telCheckoutCart', {})?.items || cartState.cart)
      : (Array.isArray(cartState.cart) && cartState.cart.length
          ? cartState.cart
          : readJSON('cart', []));
    // Normalise + dedupe whatever the source was (Redux cart, Telecel
    // route-state handoff, or a raw storage fallback) so the totals below
    // always use canonical per-unit prices and ONE row per product — a
    // duplicated/raw line previously inflated the checkout subtotal past
    // unit price × quantity.
    return dedupeCartItems(normalizeCartItems(Array.isArray(fallback) ? fallback : []));
  });

  // ═════════════════════════════════════════════════════════════════
  // AGENT RULE: agents always order for a walk-in customer, so we NEVER
  // pre-fill recipient/phone/address with the agent's own details.
  // CUSTOMER RULE: registered name/phone + last-used address pre-fill.
  // ═════════════════════════════════════════════════════════════════
  const [recipient, setRecipient] = useState(() => {
    if (isAgent) return '';
    const v = accountName || '';
    return isGuestValue(v) ? '' : v;
  });
  const [phone, setPhone] = useState(() => {
    if (isAgent) return '';
    return accountPhone || '';
  });
  const [different, setDifferent] = useState(() => {
    if (isAgent) return false;
    const raw = readJSON('checkoutDifferentRecipient', false);
    return raw === true || raw === 'true';
  });
  const [note, setNote] = useState(stored.orderNote || '');

  const initialDelivery = useMemo(() => {
    if (isAgent || !loggedIn) return { address: '', fee: 0, feeDisplay: '' };
    // Read the saved delivery through the encrypted app-storage adapter
    // (the picker/GPS saves write it there; a bare localStorage read
    // returns ciphertext and silently lost the GPS region metadata, so
    // a reload minutes after detection showed no region and no Cash on
    // Delivery for Greater Accra).
    let savedDel = {};
    try {
      const savedFromStore = appLocalStorage.getItem('deliveryInfo');
      if (savedFromStore && typeof savedFromStore === 'object') {
        savedDel = savedFromStore;
      }
    } catch { savedDel = {}; }
    const savedOwner =
      savedDel.customerId ?? savedDel.Customerid ?? savedDel.CustomerId;
    const savedBelongsToCustomer =
      savedOwner == null ||
      String(savedOwner) === String(customerId(customer));
    // A GPS detection (or a region-confirmed manual save) is the most
    // recent explicit delivery choice for this account, so it wins over
    // the last completed order's address; otherwise its region and
    // regional free-delivery/Cash on Delivery treatment are lost when
    // the checkout page reloads or remounts.
    const savedIsRegionChoice = Boolean(
      savedDel.address &&
      savedBelongsToCustomer &&
      (savedDel.source === 'gps' || String(savedDel.region || '').trim())
    );
    const candidate = savedIsRegionChoice
      ? savedDel.address
      : readJSON('orderAddressDetails', {})?.address || savedDel.address || customer?.address || savedCustomer?.address || '';
    if (isGuestValue(candidate)) return { address: '', fee: 0, feeDisplay: '' };
    // Carry GPS/region metadata whenever the restored address is the
    // saved delivery itself (GPS detection or region-confirmed manual).
    const savedGeo =
      savedDel.address === String(candidate) &&
      (savedDel.source === 'gps' || String(savedDel.region || '').trim())
        ? {
            source: savedDel.source || '',
            latitude: savedDel.latitude ?? null,
            longitude: savedDel.longitude ?? null,
            region: savedDel.region || '',
            geoLocation: savedDel.geoLocation || '',
            locationComponents: savedDel.locationComponents || {},
          }
        : {};
    // The saved fee/label/manual flag describe the SAVED address only.
    // When the restored address came from somewhere else (last order or
    // the customer profile), carrying that fee over silently added another
    // location's delivery charge to this checkout's total — the fee shows
    // as unknown ("to be confirmed", fee 0) until a location is picked.
    const isTheSavedAddress = savedDel.address === String(candidate);
    const restored = {
      address: String(candidate),
      fee: isTheSavedAddress ? Number(savedDel.fee) || 0 : 0,
      feeDisplay: isTheSavedAddress ? savedDel.feeDisplay || '' : '',
      isManual: isTheSavedAddress ? Boolean(savedDel.isManual) : false,
      isFreeDelivery:
        Boolean(savedDel.isFreeDelivery) ||
        isFreeListedFee(
          findListedTownFee({
            address: String(candidate),
            isManual: Boolean(savedDel.isManual),
          })
        ),
      ...savedGeo,
    };
    // Re-apply regional rules so a restored GPS/manual region keeps its
    // free-delivery (and Cash on Delivery eligibility) treatment even
    // if the saved record predates those flags.
    return applyRegionalDeliveryRules(restored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent, loggedIn]);
  const [delivery, setDelivery] = useState(initialDelivery);
  const defaultDeliveryAddressRef = useRef(initialDelivery.address);

  useEffect(() => {
    if (isAgent || !loggedIn) return;
    const fallback = customer?.address || savedCustomer?.address || delivery.address;
    if (!defaultDeliveryAddressRef.current && fallback && !isGuestValue(fallback)) {
      defaultDeliveryAddressRef.current = fallback;
    }
  }, [isAgent, loggedIn, customer, savedCustomer, delivery.address]);

  const [method, setMethod] = useState(telecel ? 'Mobile Money' : '');
  // "Save my delivery details for future purchases" (opt-in, unchecked by
  // default; regular customers only — agents never see or use this).
  const [saveDeliveryDetails, setSaveDeliveryDetails] = useState(false);
  const [savedDelivery, setSavedDelivery] = useState(() => (isAgent ? null : loadSavedDeliveryDetails()));
  const [stage, setStage] = useState('form'); // form | payment | otp | pending | review | posting | support
  const [busy, setBusy] = useState(false);
  const [auth, setAuth] = useState(false);
  const [error, setError] = useState('');
  // NEW: MoMo ValidateCart failure → customer-service assistance + Contact Us redirect
  const [validateCartFailed, setValidateCartFailed] = useState(false);
  const [redirectIn, setRedirectIn] = useState(null);

  // Payment modal state
  const [momoNumber, setMomoNumber] = useState('');
  const [selectedNetwork, setSelectedNetwork] = useState(telecel ? 'vodafone' : '');
  const [manualNetworkOverride, setManualNetworkOverride] = useState(false);
  const [validatingAccount, setValidatingAccount] = useState(false);
  const [accountValidated, setAccountValidated] = useState(false);
  const [accountValidationError, setAccountValidationError] = useState('');
  const [subscriberName, setSubscriberName] = useState('');
  const validationReqIdRef = useRef(0);

  // Verified MoMo numbers + stateless OTP state
  const [verifiedMoMoMap, setVerifiedMoMoMap] = useState(() => readVerifiedMoMoNumbers());
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpResendTimer, setOtpResendTimer] = useState(0);
  const [otpTargetNumber, setOtpTargetNumber] = useState('');
  const [promptCountdown, setPromptCountdown] = useState(0); // secs until the post-OTP prompt is sent
  const otpTokensByMsisdnRef = useRef({});

  // Auto-recheck (2-min inactivity) state
  const [autoCheckIn, setAutoCheckIn] = useState(null); // seconds remaining, null when inactive
  const [autoChecking, setAutoChecking] = useState(false);

  const active = useRef(false);
  const finished = useRef(false);
  const submitting = useRef(false);
  const requestActive = useRef(false);
  const pollTimer = useRef(null);
  const pollDeadline = useRef(null);
  const autoCheckTimer = useRef(null);
  const currentRef = useRef(null);

  // Refs mirrored every render so timers never read stale state.
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const deliveryRef = useRef(delivery);
  deliveryRef.current = delivery;
  const saveDeliveryDetailsRef = useRef(saveDeliveryDetails);
  saveDeliveryDetailsRef.current = saveDeliveryDetails;

  const cartId = String(cartState.cartId || readJSON('cartId', '') || '').replace(/^"|"$/g, '');
  const subtotal = useMemo(() => (Array.isArray(items) ? items : []).reduce((sum, item) => sum + price(item) * qty(item), 0), [items]);
  // A free-delivery address contributes ₵0 even if a stale numeric fee is
  // still attached to the delivery object — previously the summary row
  // said "FREE DELIVERY" while the grand total still added the fee.
  const shipping = isFreeDeliveryAddress(delivery) ? 0 : Number(delivery?.fee) || 0;
  const serviceCharge = Math.min(20, (subtotal + shipping) * .01);
  const amount = subtotal;

  // If the delivery location changes to one where Cash on Delivery is not
  // offered (e.g. switched to a manual 'N/A' address), clear a stale COD
  // selection so a hidden payment option can never be submitted. In a
  // Mobile-Money-only region (Ashanti), move the customer straight to
  // Mobile Money instead of leaving them to re-pick.
  useEffect(() => {
    if (method === 'Cash on Delivery' && !canOfferCashOnDelivery({ telecel, isAgent, delivery })) {
      const rule = getManualRegionRule(delivery);
      setMethod(!isAgent && rule && rule.cashOnDelivery === false && !telecel ? 'Mobile Money' : '');
    }
  }, [method, telecel, isAgent, delivery]);

  const detectedNetworkInfo = useMemo(() => (isAgent ? null : detectMoMoNetwork(momoNumber)), [isAgent, momoNumber]);
  const normalizedMomoMsisdn = useMemo(() => (isAgent ? '' : toGhanaMsisdn(momoNumber)), [isAgent, momoNumber]);
  const isMomoVerified = useMemo(
    () => Boolean(normalizedMomoMsisdn && verifiedMoMoMap[normalizedMomoMsisdn]?.verified),
    [normalizedMomoMsisdn, verifiedMoMoMap]
  );
  const network = selectedNetwork || (telecel ? 'vodafone' : detectedNetworkInfo?.network || '');

  const handleMomoNumberChange = (val) => {
    setMomoNumber(val);
    setAccountValidated(false);
    setAccountValidationError('');
    setSubscriberName('');
    setOtpError('');
    const autoNet = detectMoMoNetwork(val);
    if (telecel) {
      setSelectedNetwork('vodafone');
      setManualNetworkOverride(false);
    } else if (autoNet?.network) {
      setSelectedNetwork(autoNet.network);
      setManualNetworkOverride(false);
    } else if (!manualNetworkOverride) {
      setSelectedNetwork(telecel ? 'vodafone' : '');
    }
  };

  const handleSelectNetwork = (netValue) => {
    if (busy || otpBusy) return;
    setSelectedNetwork(netValue);
    setManualNetworkOverride(true);
    setAccountValidated(false);
    setAccountValidationError('');
    setSubscriberName('');
  };

  // Auto-validate MoMo number & fetch subscriber name inside the payment modal
  useEffect(() => {
    if (stage !== 'payment') return;
    const cleanMsisdn = toGhanaMsisdn(momoNumber);
    const service = NETWORKS[network];
    if (!cleanMsisdn || !service || (telecel && detectMoMoNetwork(momoNumber)?.network !== 'vodafone')) {
      validationReqIdRef.current += 1;
      setValidatingAccount(false);
      setAccountValidated(false);
      setSubscriberName('');
      setAccountValidationError(telecel && cleanMsisdn ? TELECEL_ONLY_MSG : '');
      return;
    }
    const reqId = ++validationReqIdRef.current;
    setValidatingAccount(true);
    setAccountValidated(false);
    setSubscriberName('');
    setAccountValidationError('');
    const timer = setTimeout(async () => {
      try {
        const valResult = await dispatch(validateAccount({ msisdn: cleanMsisdn, network: service })).unwrap();
        if (!active.current || validationReqIdRef.current !== reqId) return;
        const isValidCode = String(valResult?.responseCode ?? '') === '01';
        const returnedName = valResult?.name || valResult?.subscriberName || valResult?.accountName || '';
        if (isValidCode) {
          setSubscriberName(returnedName);
          setAccountValidated(true);
          setAccountValidationError('');
        } else {
          setSubscriberName('');
          setAccountValidated(false);
          setAccountValidationError(PAYMENT_MODAL_SUPPORT_MSG);
        }
      } catch {
        if (!active.current || validationReqIdRef.current !== reqId) return;
        setSubscriberName('');
        setAccountValidated(false);
        setAccountValidationError(PAYMENT_MODAL_SUPPORT_MSG);
      } finally {
        if (active.current && validationReqIdRef.current === reqId) setValidatingAccount(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [stage, momoNumber, network, dispatch, telecel]);

  useEffect(() => {
    if (otpResendTimer <= 0) return;
    const t = setTimeout(() => setOtpResendTimer(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpResendTimer]);

  useEffect(() => {
    if (promptCountdown <= 0) return;
    const t = setTimeout(() => setPromptCountdown(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [promptCountdown]);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      clearTimeout(pollTimer.current);
      clearTimeout(autoCheckTimer.current);
      dispatch(resetPaymentState());
    };
  }, [dispatch]);

  useEffect(() => {
    if (!telecel && cartState.cart?.length && !finished.current) {
      setItems(dedupeCartItems(normalizeCartItems(cartState.cart)));
    }
  }, [cartState.cart, telecel]);

  useEffect(() => {
    if (cartId && !items.length) dispatch(getCartById(cartId));
  }, [cartId, dispatch, items.length]);

  // ── Late sign-in hydration — CUSTOMERS ONLY ──────────────────────
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current || !loggedIn || isAgent) return;
    let filled = false;
    if (!recipient && accountName && !different) { setRecipient(accountName); filled = true; }
    if (!phone && accountPhone) { setPhone(accountPhone); filled = true; }
    if (!delivery.address && defaultDeliveryAddressRef.current) {
      setDelivery(prev => ({ ...prev, address: defaultDeliveryAddressRef.current }));
      filled = true;
    }
    if (filled) hydratedRef.current = true;
  }, [loggedIn, isAgent, different, recipient, phone, delivery.address, accountName, accountPhone]);

  // ── Agent safety net ─────────────────────────────────────────────
  const agentResetRef = useRef(false);
  useEffect(() => {
    if (!isAgent || agentResetRef.current) return;
    agentResetRef.current = true;
    if (different) {
      setDifferent(false);
      try { localStorage.setItem('checkoutDifferentRecipient', 'false'); } catch { /* best effort */ }
    }
    if (recipient && (recipient === accountName || isGuestValue(recipient))) setRecipient('');
    if (phone && phone === accountPhone) setPhone('');
    if (momoNumber) setMomoNumber('');
    if (delivery.address && delivery.address === defaultDeliveryAddressRef.current) {
      setDelivery({ address: '', fee: 0, feeDisplay: '' });
    }
    defaultDeliveryAddressRef.current = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAgent]);

  // Never let a "Guest" placeholder survive into the order.
  useEffect(() => {
    if (isGuestValue(recipient) && recipient) setRecipient('');
  }, [recipient]);

  const toggleRecipient = () => {
    if (busy || stage !== 'form' || isAgent) return;
    const next = !different;
    setError('');
    setDifferent(next);
    try { localStorage.setItem('checkoutDifferentRecipient', String(next)); } catch { /* best effort */ }
    if (next) {
      setRecipient('');
      setPhone('');
    } else {
      setRecipient(accountName);
      setPhone(accountPhone);
    }
  };

  const cancel = (reason = 'Payment was cancelled.') => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(pollTimer.current);
    clearTimeout(autoCheckTimer.current);
    setAutoCheckIn(null);
    navigate('/order-cancelled', { replace: true, state: { reason, orderId: currentRef.current?.orderId } });
    removeDraft();
  };

  const cleanSuccess = (current, paid) => {
    const destination = completedOrderRoute({
      orderId: current.orderId,
      paid,
      paymentMode: current.checkout.PaymentMode,
      accountType: current.checkout.customerAccountType,
      telecel,
    });
    const savedCust = readJSON('customer') || (customerId(customer) ? customer : null);
    navigate(destination, {
      replace: true,
      state: {
        placed: true,
        orderId: current.orderId,
        paymentMode: current.checkout.PaymentMode,
        paymentConfirmed: paid,
        totalAmount: current.checkout.totalAmount,
      },
    });
    dispatch(clearCart());
    try {
      ['cart', 'cartId', ...(telecel ? ['telCheckoutCart', 'selectedCart'] : [])]
        .forEach(k => localStorage.removeItem(k));
      if (isAgent) ['deliveryInfo', 'recentDeliveryAddresses'].forEach(k => localStorage.removeItem(k));
      if (savedCust) localStorage.setItem('customer', JSON.stringify(savedCust));
      if (!isAgent) {
        localStorage.setItem('checkoutDetails', JSON.stringify(current.checkout));
        localStorage.setItem('orderAddressDetails', JSON.stringify(current.address));
      }
      // "Save my delivery details" — written only now that the order has
      // completed successfully, only when the customer ticked the opt-in,
      // and only for regular customers (agents never save). Delivery
      // fields only; never payment or account data (utils/savedDelivery.mjs).
      if (!isAgent && saveDeliveryDetailsRef.current) {
        saveSavedDeliveryDetails(undefined, deliveryRef.current);
      }
    } catch { /* storage is best effort */ }
  };

  // "Use saved delivery details" — populates the editable delivery field
  // only; it never submits an order. Customer-only (agent model untouched).
  const useSavedDelivery = () => {
    if (isAgent) return;
    const info = deliveryInfoFromSaved(savedDelivery);
    if (info) setDelivery(info);
  };

  const removeSavedDelivery = () => {
    if (isAgent) return;
    clearSavedDeliveryDetails();
    setSavedDelivery(null);
  };

  const postOrder = async (current, paid) => {
    if (finished.current || current.posting) return;
    current.posting = true;
    current.paid = paid;
    setStage('posting');
    try {
      assertOrderDetails(current.checkout, current.address);
      const result = await dispatch(checkOutOrder({ cartId: current.checkout.Cartid, ...current.checkout })).unwrap();
      assertOrderAccepted(result);
      current.created = true;
      const addressResult = await dispatch(updateOrderDelivery(current.address)).unwrap();
      assertOrderAccepted(addressResult);
      if (!active.current || finished.current) return;
      finished.current = true;
      cleanSuccess(current, paid);
    } catch (e) {
      if (!active.current) return;
      setError(`${paid ? 'Payment succeeded, but your order needs assistance.' : 'Order could not be placed.'} Reference: ${current.orderId}. ${e?.message || e || ''}`);
      setStage('support');
      message.error('Please contact support with your reference. Do not pay again.');
    }
  };

  const poll = current => {
    if (finished.current || !active.current) return;
    pollTimer.current = setTimeout(async () => {
      if (requestActive.current || finished.current || !active.current) return;
      requestActive.current = true;
      try {
        const response = await dispatch(checkTransactionStatus({ refNo: current.orderId })).unwrap();
        if (finished.current || !active.current) return;
        const result = paymentOutcome(response);
        if (result === 'success') { await postOrder(current, true); return; }
        if (result === 'failed') { cancel(response?.responseMessage || 'Payment declined.'); return; }
      } catch { /* transient network errors do not cancel */ }
      finally { requestActive.current = false; }
      if (Date.now() < pollDeadline.current) poll(current);
      else setStage('review');
    }, PAYMENT_POLL_INTERVAL_MS);
  };

  /* Manual "I've Approved" check — never auto-cancels on its own. */
  const checkAgain = async () => {
    const current = currentRef.current;
    if (!current || busy || finished.current) return;
    setBusy(true);
    try {
      const response = await dispatch(checkTransactionStatus({ refNo: current.orderId })).unwrap();
      const result = paymentOutcome(response);
      if (result === 'success') await postOrder(current, true);
      else if (result === 'failed') cancel(response?.responseMessage || 'Payment declined.');
      else setError('Still waiting for payment confirmation. Please approve on your phone and check again.');
    } catch {
      setError('Cannot check payment right now. Please try again; do not pay twice.');
    } finally {
      if (active.current && !finished.current) setBusy(false);
    }
  };

  // ═════════════════════════════════════════════════════════════════
  // AUTO-RECHECK — fires after 2 minutes of inactivity inside the
  // "Approve Your MoMo Payment" modal (review stage).
  //
  //   responseCode "01" / success  → place the order
  //   anything else (pending/failed) → auto-cancel the order
  //
  // If the status CHECK itself fails (network), we do NOT cancel — the
  // payment may still be on its way — we surface a note and retry in 30s.
  // ═════════════════════════════════════════════════════════════════
  const autoArmRef = useRef(() => {});
  const autoRecheckRef = useRef(() => {});

  const autoRecheck = async () => {
    const current = currentRef.current;
    if (!current || finished.current || !active.current) return;
    if (busyRef.current) {
      autoArmRef.current(15000); // a manual check is in flight — try again shortly
      return;
    }
    setAutoChecking(true);
    try {
      const response = await dispatch(checkTransactionStatus({ refNo: current.orderId })).unwrap();
      if (finished.current || !active.current) return;
      const result = paymentOutcome(response);
      if (result === 'success') {
        await postOrder(current, true);
        return;
      }
      // Not a successful transaction → auto-cancel.
      cancel(
        result === 'failed'
          ? (response?.responseMessage || 'Payment declined.')
          : 'Payment was not approved within 2 minutes, so the order was cancelled automatically.'
      );
    } catch {
      if (!active.current || finished.current) return;
      setError('Auto-check could not reach the payment server. Tap "I\'ve Approved — Confirm Payment" to retry.');
      autoArmRef.current(AUTO_RECHECK_RETRY_MS);
    } finally {
      if (active.current) setAutoChecking(false);
    }
  };
  autoRecheckRef.current = autoRecheck;

  useEffect(() => {
    if (stage !== 'review') {
      autoArmRef.current = () => {};
      setAutoCheckIn(null);
      return undefined;
    }

    let deadline = Date.now() + AUTO_RECHECK_MS;
    setAutoCheckIn(Math.ceil(AUTO_RECHECK_MS / 1000));

    const fire = () => autoRecheckRef.current?.();
    const arm = (ms = AUTO_RECHECK_MS) => {
      clearTimeout(autoCheckTimer.current);
      deadline = Date.now() + ms;
      autoCheckTimer.current = setTimeout(fire, ms);
    };
    autoArmRef.current = arm;
    arm();

    // Visible countdown, driven by the same deadline the timer uses.
    const tick = setInterval(() => {
      setAutoCheckIn(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 1000);

    // Any interaction counts as activity and resets the 2-minute window.
    const onActivity = () => arm();
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);

    return () => {
      clearTimeout(autoCheckTimer.current);
      clearInterval(tick);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      autoArmRef.current = () => {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // ═════════════════════════════════════════════════════════════════
  // STEP B: SEND TRANSFLOW PAYMENT PROMPT
  // ═════════════════════════════════════════════════════════════════
  const sendMoMoPrompt = async (cleanMsisdn, selectedService) => {
    const current = currentRef.current;
    if (!current || finished.current) return;
    setBusy(true);
    setError('');
    current.checkout = {
      ...current.checkout,
      PaymentAccountNumber: cleanMsisdn,
      paymentService: selectedService,
    };
    dispatch(saveCheckoutDetails(current.checkout));
    const narration = items.map(i => i.productName || i.ProductName || 'Item').join(', ').slice(0, 120);
    message.loading({
      content: `Sending MoMo prompt to ${subscriberName || momoNumber}…`,
      key: 'momo-init',
      duration: 3,
    });
    try {
      const debitRes = await dispatch(debitCustomer({
        refNo: current.orderId,
        msisdn: cleanMsisdn,
        amount,
        network: selectedService,
        narration,
      })).unwrap();
      if (!active.current || finished.current) return;
      const outcome = paymentOutcome(debitRes);
      if (outcome === 'success') {
        await postOrder(current, true);
      } else if (outcome === 'failed') {
        cancel(debitRes?.responseMessage || 'Payment declined.');
      } else {
        setStage('pending');
        pollDeadline.current = Date.now() + PAYMENT_POLL_WINDOW_MS;
        poll(current);
      }
    } catch {
      if (!active.current) return;
      setError(`${PAYMENT_MODAL_SUPPORT_MSG} Please call ${CUSTOMER_SERVICE_DISPLAY} for assistance.`);
      setAccountValidated(false);
      setAccountValidationError(PAYMENT_MODAL_SUPPORT_MSG);
      setStage('payment');
      message.error(`${PAYMENT_MODAL_SUPPORT_MSG} (${CUSTOMER_SERVICE_DISPLAY})`);
    } finally {
      if (active.current && !finished.current) setBusy(false);
    }
  };

  // ═════════════════════════════════════════════════════════════════
  // MOMO SMS OTP VERIFICATION HANDLERS (Stateless otpToken supported)
  // ═════════════════════════════════════════════════════════════════
  const requestMoMoOtp = async () => {
    const cleanMsisdn = toGhanaMsisdn(momoNumber);
    const service = NETWORKS[network];
    if (!cleanMsisdn || !service) {
      setAccountValidationError('Please enter a valid Ghana Mobile Money number and select a network.');
      return false;
    }
    setOtpBusy(true);
    setOtpError('');
    try {
      const res = await dispatch(sendMoMoOtp({ msisdn: cleanMsisdn })).unwrap();
      if (!active.current) return false;
      if (res?.otpToken) {
        const prevList = otpTokensByMsisdnRef.current[cleanMsisdn] || [];
        otpTokensByMsisdnRef.current[cleanMsisdn] = [res.otpToken, ...prevList].slice(0, 3);
      }
      setOtpTargetNumber(String(momoNumber).trim());
      setOtpCode('');
      setOtpResendTimer(Number(res?.resendCooldownSeconds) || 45);
      setStage('otp');
      message.success(`Verification OTP sent via SMS to ${String(momoNumber).trim()}.`);
      return true;
    } catch (e) {
      if (!active.current) return false;
      const retryAfter = Number(e?.retryAfterSeconds) || 0;
      const errMsg = e?.message || String(e || 'Could not send OTP right now. Please try again.');
      if (retryAfter > 0) {
        setOtpResendTimer(retryAfter);
        setOtpTargetNumber(String(momoNumber).trim());
        setStage('otp');
        setOtpError(errMsg);
      } else {
        setAccountValidated(false);
        setAccountValidationError(PAYMENT_MODAL_SUPPORT_MSG);
        setOtpError(`${PAYMENT_MODAL_SUPPORT_MSG} (${CUSTOMER_SERVICE_DISPLAY})`);
        message.error(`${PAYMENT_MODAL_SUPPORT_MSG} (${CUSTOMER_SERVICE_DISPLAY})`);
      }
      return false;
    } finally {
      if (active.current) setOtpBusy(false);
    }
  };

  const handlePayNow = async () => {
    if (busy || otpBusy || validatingAccount || finished.current) return;
    const cleanMsisdn = toGhanaMsisdn(momoNumber);
    const service = NETWORKS[network];
    if (!cleanMsisdn || !service || !accountValidated || (telecel && detectMoMoNetwork(momoNumber)?.network !== 'vodafone')) {
      setAccountValidationError('Enter a valid Mobile Money number, select the network, and wait for account validation.');
      return;
    }
    if (isMoMoNumberVerified(momoNumber)) {
      await sendMoMoPrompt(cleanMsisdn, service);
      return;
    }
    await requestMoMoOtp();
  };

  const confirmMoMoOtp = async () => {
    if (otpBusy || busy) return;
    const trimmedCode = String(otpCode || '').trim();
    if (!isValidVerificationCode(trimmedCode)) {
      setOtpError('Enter the 6-digit verification code sent to your phone.');
      return;
    }
    const cleanMsisdn = toGhanaMsisdn(momoNumber);
    const service = NETWORKS[network];
    if (!cleanMsisdn || !service) {
      setOtpError('Invalid Mobile Money number or network. Please go back and check.');
      return;
    }
    const tokens = otpTokensByMsisdnRef.current[cleanMsisdn] || [];
    const latestToken = tokens[0] || undefined;
    setOtpBusy(true);
    setOtpError('');
    try {
      const res = await dispatch(
        verifyMoMoOtp({
          msisdn: cleanMsisdn,
          code: trimmedCode,
          otpToken: latestToken,
          otpTokens: tokens,
        })
      ).unwrap();
      if (!active.current) return;
      if (!res?.verified) {
        setOtpError(res?.message || 'Verification failed. Please check the code and try again.');
        return;
      }
      const updatedMap = markMoMoNumberVerified(momoNumber, {
        verifiedAt: res.verifiedAt || Date.now(),
        network: service,
      });
      setVerifiedMoMoMap(updatedMap);
      delete otpTokensByMsisdnRef.current[cleanMsisdn];
      setOtpCode('');
      setOtpError('');
      dispatch(resetOtpState());
      message.success('OTP verified! Your payment prompt will be sent in a few seconds…');

      // Wait before pushing the debit prompt so it actually reaches the phone.
      // otpBusy stays true throughout, so the modal can't be closed or resubmitted.
      setPromptCountdown(Math.ceil(POST_OTP_PROMPT_DELAY_MS / 1000));
      await sleep(POST_OTP_PROMPT_DELAY_MS);
      if (!active.current || finished.current) return; // customer left during the wait
      setPromptCountdown(0);

      await sendMoMoPrompt(cleanMsisdn, service);
    } catch (e) {
      if (!active.current) return;
      setOtpError(e?.message || String(e || 'Invalid or expired verification code.'));
    } finally {
      if (active.current) {
        setOtpBusy(false);
        setPromptCountdown(0);
      }
    }
  };

  const cancelOtpModal = () => {
    if (otpBusy || busy) return;
    setOtpCode('');
    setOtpError('');
    setStage('payment');
  };

  // ═════════════════════════════════════════════════════════════════
  // STEP A: PLACE ORDER -> VALIDATE CART -> OPEN PAYMENT MODAL (MoMo)
  // ═════════════════════════════════════════════════════════════════
  const begin = async override => {
    if (submitting.current || finished.current) return;
    const c = override && customerId(override) ? override : customer;
    if (!customerId(c)) { setAuth(true); return; }
    const name = String(recipient || '').trim();
    const contact = String(phone || '').trim();
    const addressText = String(delivery?.address || '').trim();
    if (!items.length || !cartId || !name || isGuestValue(name) || !contact || !addressText || isGuestValue(addressText) || !method) {
      setError(isAgent
        ? "Enter your customer's name, contact number, delivery address and select a payment method."
        : 'Check your cart, recipient name, contact number, delivery address and payment method.');
      return;
    }
    const isCustomerMoMo = !(!telecel && String(c.accountType || '').toLowerCase() === 'agent') && method === 'Mobile Money';
    submitting.current = true;
    setBusy(true);
    setError('');
    setValidateCartFailed(false);
    const orderId = generateOrderCode(telecel);
    const { checkout, delivery: address } = buildOrderDetails({
      cartId, customerId: customerId(c), orderId, paymentMode: method,
      contact, accountType: c.accountType, subtotal,
      recipientName: name, recipientContactNumber: contact,
      orderNote: note, orderDate: new Date().toISOString(),
      address: addressText, paymentService: telecel ? NETWORKS.vodafone : 'N/A',
      geoLocation: resolveGeoLocation(delivery),
    });
    const current = { orderId, checkout, address, posting: false, created: false, paid: false };
    currentRef.current = current;
    dispatch(saveCheckoutDetails(checkout));
    dispatch(saveAddressDetails(address));
    try {
      await dispatch(validateCart({
        cartId,
        customerid: customerId(c),
        orderDate: checkout.orderDate,
        paymentMode: method,
        paymentService: checkout.paymentService,
        paymentAccountNumber: contact,
        customerAccountType: checkout.customerAccountType,
        items: items.map(i => ({ productId: String(i.productId ?? i.productID ?? i.ProductId ?? i.id ?? ''), price: price(i), quantity: qty(i) })),
      })).unwrap();
      if (!active.current) return;
      if (!isCustomerMoMo) {
        await postOrder(current, false);
        return;
      }
      setVerifiedMoMoMap(readVerifiedMoMoNumbers());
      setAccountValidated(false);
      setAccountValidationError('');
      setSubscriberName('');
      setOtpCode('');
      setOtpError('');
      setStage('payment');
    } catch (e) {
      if (e?.isPriceUpdate) {
        dispatch(clearCart());
        setItems([]);
        setError(FRIENDLY_PRICE_UPDATE_MSG);
        setStage('form');
      } else if (e?.isAuthError || e?.authExpired) {
        setError(e?.message || 'Your session expired. Please sign in again.');
        setAuth(true);
        setStage('form');
      } else if (isCustomerMoMo) {
        // ── MoMo + ValidateCart NOT successful ──────────────────────
        // Show "Contact our customer service for assistance" and
        // redirect the user to the Contact Us page. Cart is preserved
        // so the customer does not lose their items.
        const detail = typeof e === 'string' ? e : (e?.message || '');
        setError(`${VALIDATE_CART_SUPPORT_MSG} Reference: ${orderId}.${detail ? ` ${detail}` : ''} Please call ${CUSTOMER_SERVICE_DISPLAY} or contact us for assistance.`);
        setValidateCartFailed(true);
        setStage('support');
        message.error({
          content: `Please contact our customer service for assistance (${CUSTOMER_SERVICE_DISPLAY}). Redirecting to Contact Us…`,
          duration: 5,
        });
      } else {
        const detail = typeof e === 'string' ? e : (e?.message || 'Could not process order.');
        setError(detail);
        setStage('form');
      }
    } finally {
      submitting.current = false;
      if (active.current && !finished.current) setBusy(false);
    }
  };

  const handleAuthSuccess = c => {
    setAuth(false);
    const signedInAsAgent = String(c?.accountType || '').toLowerCase() === 'agent';
    if (customerId(c) && !signedInAsAgent) {
      const newName = customerNameOf(c);
      const newPhone = c.contactNumber || c.ContactNumber || '';
      if (!recipient && newName) setRecipient(newName);
      if (!phone && newPhone) setPhone(newPhone);
    }
    message.info('Signed in. Review the order and proceed.');
  };

  const goToContactUs = (source = 'checkout-validate-cart-failed') => {
    const from = typeof source === 'string' ? source : 'checkout-validate-cart-failed';
    navigate(CONTACT_US_ROUTE, {
      state: {
        from,
        orderId: currentRef.current?.orderId,
        paymentMethod: method,
        customerServiceNumber: CUSTOMER_SERVICE_NUMBER,
        errorMessage: error,
      },
    });
  };
  const goToContactUsRef = useRef(goToContactUs);
  goToContactUsRef.current = goToContactUs;

  useEffect(() => {
    if (stage !== 'support' || !validateCartFailed) {
      setRedirectIn(null);
      return undefined;
    }
    let remaining = VALIDATE_CART_REDIRECT_SECONDS;
    setRedirectIn(remaining);
    const tick = setInterval(() => {
      remaining -= 1;
      setRedirectIn(Math.max(0, remaining));
      if (remaining <= 0) {
        clearInterval(tick);
      }
    }, 1000);
    const timer = setTimeout(() => {
      if (active.current && !finished.current) {
        goToContactUsRef.current?.('checkout-validate-cart-failed');
      }
    }, VALIDATE_CART_REDIRECT_SECONDS * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, [stage, validateCartFailed]);

  const flow = {
    items, customer, loggedIn, different, toggleRecipient, recipient, setRecipient,
    phone, setPhone, note, setNote, delivery, setDelivery, method, setMethod,
    subtotal, shipping, serviceCharge, amount, error, stage, setStage, busy,
    begin, number: momoNumber, setMomoNumber: handleMomoNumberChange,
    network, handleSelectNetwork, manualNetworkOverride,
    validatingAccount, accountValidated, accountValidationError,
    normalizedMomoMsisdn, isMomoVerified, detectedNetworkInfo, subscriberName,
    handlePayNow,
    otpCode, setOtpCode, otpError, otpBusy, otpResendTimer, otpTargetNumber, promptCountdown,
    requestMoMoOtp, confirmMoMoOtp, cancelOtpModal,
    checkAgain, cancel, auth, setAuth, handleAuthSuccess, currentRef,
    autoCheckIn, autoChecking,
    isAgent, telecel,
    saveDeliveryDetails, setSaveDeliveryDetails,
    savedDelivery, useSavedDelivery, removeSavedDelivery,
    // NEW: customer-service assistance + redirect for MoMo ValidateCart / payment failures
    validateCartFailed, setValidateCartFailed, redirectIn, goToContactUs,
    customerServiceNumber: CUSTOMER_SERVICE_NUMBER,
    customerServiceTel: CUSTOMER_SERVICE_TEL,
    customerServiceDisplay: CUSTOMER_SERVICE_DISPLAY,
    contactUsRoute: CONTACT_US_ROUTE,
  };

  return <CheckoutView flow={flow} />;
}

const netTiles = [
  { value: 'mtn', logo: mtnLogo, name: 'MTN MoMo',  bg: '#fffbeb', border: '#fbbf24', color: '#d97706' },
  { value: 'vodafone', logo: vodafoneLogo, name: 'Telecel Cash',  bg: '#FFF1F3', border: '#FFA2AC', color: '#BF1E30' },
  { value: 'airteltigo', logo: airteltigoLogo, name: 'AT Money', bg: '#eff6ff', border: '#93c5fd', color: '#2563eb' },
];

const money = n => `GH₵${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const unit = i => Number(i.unitPrice ?? i.UnitPrice ?? i.price ?? i.Price ?? 0);
const quantity = i => Number(i.quantity ?? i.Quantity ?? 1);
const productImage = i => i.imagePath && `https://testing.frankotrading.com/Media/Products_Images/${String(i.imagePath).split('\\').pop()}`;

function CheckoutView({ flow }) {
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  const {
    items, customer, loggedIn, different, toggleRecipient, recipient, setRecipient,
    phone, setPhone, note, setNote, delivery, setDelivery, method, setMethod,
    subtotal, shipping, serviceCharge,
    error, stage, setStage, busy, begin,
    number, setMomoNumber, network, handleSelectNetwork,
    validatingAccount, accountValidated, accountValidationError,
    normalizedMomoMsisdn, detectedNetworkInfo, subscriberName,
    handlePayNow,
    otpCode, setOtpCode, otpError, otpBusy, otpResendTimer, otpTargetNumber, promptCountdown,
    requestMoMoOtp, confirmMoMoOtp, cancelOtpModal, checkAgain, cancel,
    auth, setAuth, handleAuthSuccess, currentRef,
    autoCheckIn, autoChecking,
    isAgent, telecel,
    saveDeliveryDetails, setSaveDeliveryDetails,
    savedDelivery, useSavedDelivery, removeSavedDelivery,
    validateCartFailed, setValidateCartFailed, redirectIn, goToContactUs,
    customerServiceTel, customerServiceDisplay,
  } = flow;

  const freeDelivery = isFreeDeliveryAddress(delivery);
  // Detected/confirmed region for the summary ('' when none is known —
  // manual addresses without a region simply omit the row).
  const deliveryRegion = regionDisplayName(delivery);
  // Zero fee (or 'N/A') and not explicitly free -> fee to be confirmed.
  const naDelivery = !freeDelivery && Number(delivery.fee) === 0;
  const showCashOnDelivery = canOfferCashOnDelivery({ telecel, isAgent, delivery });
  const displayTotal = subtotal + shipping + (method === 'Mobile Money' ? serviceCharge : 0);
  const paymentLabel = loggedIn ? 'Place Order' : 'Register & Place Order';
  const orderId = currentRef.current?.orderId;
  const postingPaid = currentRef.current?.paid === true;
  const currentNetwork = netTiles.find(n => n.value === network);
  /* Progress steps shown in the payment-modal hero. */
  const pmSteps = [
    { label: 'Number', done: Boolean(normalizedMomoMsisdn) },
    { label: 'Network', done: Boolean(network) },
    { label: 'Pay', done: Boolean(accountValidated) },
  ];

  const approval = {
    mtn: ['Dial *170# on your MTN phone', 'Select My Wallet, then My Approvals', 'Enter your MoMo PIN to load pending requests', 'Select the Franko Trading transaction', 'Approve the payment'],
    vodafone: ['Dial *110# on your Telecel / Vodafone phone', 'Open pending approvals', 'Enter your PIN and select the Franko Trading transaction', 'Approve the payment'],
    airteltigo: ['Dial *110# on your AT phone', 'Open pending approvals', 'Enter your PIN and select the Franko Trading transaction', 'Approve the payment'],
  };

  const checkout = () => {
    if (loggedIn && (!delivery.address?.trim() || !method || !recipient?.trim() || !phone?.trim())) {
      setMissing(true);
      return;
    }
    begin();
  };

  const backToCheckout = () => {
    setValidateCartFailed(false);
    setStage('form');
  };

  return (
    <>
      <style>{checkoutStyles}</style>
      <div className={`co-root ${telecel ? 'co-tel' : ''}`}>
        {busy && (
          <div className="co-loading-overlay">
            <div className="co-loading-card">
              <div className="co-spinner" role="status" aria-label="Processing your order" />
              <div className="co-loading-text">Processing your order…</div>
            </div>
          </div>
        )}

        <div className="co-container">
          <div className="co-page-header">
            <div className="co-page-header-accent" />
            <div>
              <h1 className="co-page-title">{telecel ? 'Checkout' : isAgent ? 'Agent Checkout' : 'Checkout'}</h1>
              <p className="co-page-count">{items.length} item{items.length === 1 ? '' : 's'} in cart</p>
            </div>
            <div className="co-page-header-line" />
          </div>

          {error && stage !== 'support' && (
            <div className="co-warning-banner" role="alert">
              <ExclamationTriangleIcon style={{ width: 18, height: 18, color: '#d97706' }} />
              <p>{renderTextWithCallablePhones(error)}</p>
            </div>
          )}

          {!items.length ? (
            <div className="co-empty">
              <div className="co-empty-icon"><ShoppingBagIcon style={{ width: 36, height: 36, color: '#888' }} /></div>
              <div className="co-empty-title">Your cart is empty</div>
              <div className="co-empty-desc">Add items to your cart to proceed with checkout.</div>
              <button className="co-btn-primary" style={{ maxWidth: 280 }} onClick={() => navigate('/')}>Continue Shopping</button>
            </div>
          ) : (
            <div className="co-layout">
              {/* SIDEBAR: RECIPIENT & DELIVERY */}
              <div className="co-sidebar">
                <div className="co-card">
                  <div className="co-card-header">
                    <h3 className="co-card-title">{isAgent ? "Customer's Delivery Details" : 'Delivery Details'}</h3>
                    <div className="co-section-accent"><div className="co-section-accent-bar" /><div className="co-section-accent-line" /></div>
                  </div>
                  <div className="co-card-body">
                    {!loggedIn && (
                      <div className="co-auth-banner">
                        <div className="co-auth-banner-icon"><LockClosedIcon style={{ width: 18, height: 18, color: '#006738' }} /></div>
                        <div className="co-auth-banner-copy">
                          <p className="co-auth-banner-title">Register to place this order</p>
                          <p className="co-auth-banner-desc">No customer account is signed in. You’ll be asked to register or sign in before the order can be placed.</p>
                          <button className="co-auth-banner-btn" onClick={() => setAuth(true)}>Register now</button>
                        </div>
                      </div>
                    )}

                    {!isAgent && (
                      <>
                        <div
                          className="co-toggle-wrap"
                          role="switch"
                          aria-checked={different}
                          tabIndex={0}
                          onClick={toggleRecipient}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleRecipient(); } }}
                        >
                          <div className="co-toggle-left">
                            <UserIcon style={{ width: 16, height: 16, color: '#888' }} />
                            <span>Someone else is receiving this order?</span>
                          </div>
                          <div className={`co-toggle-track ${different ? 'co-toggle-track-on' : 'co-toggle-track-off'}`}>
                            <div className={`co-toggle-knob ${different ? 'co-toggle-knob-on' : ''}`} />
                          </div>
                        </div>
                        {different && (
                          <div className="co-warning-banner">
                            <ExclamationTriangleIcon style={{ width: 16, height: 16, color: '#d97706', flexShrink: 0 }} />
                            <p>Enter the recipient’s name and contact number below.</p>
                          </div>
                        )}
                      </>
                    )}

                    <CheckoutForm
                      customerName={recipient}
                      setCustomerName={setRecipient}
                      customerNumber={phone}
                      setCustomerNumber={setPhone}
                      phoneLocked={false}
                      deliveryInfo={delivery}
                      setDeliveryInfo={setDelivery}
                      orderNote={note}
                      setOrderNote={setNote}
                      locations={locations}
                      customerAccountType={customer?.accountType}
                      isAuthenticated={loggedIn}
                      customerAccountId={customer ? customerId(customer) : null}
                      saveDeliveryDetails={saveDeliveryDetails}
                      onSaveDeliveryDetailsChange={setSaveDeliveryDetails}
                      savedDelivery={savedDelivery}
                      onUseSavedDelivery={useSavedDelivery}
                      onRemoveSavedDelivery={removeSavedDelivery}
                    />
                  </div>
                </div>
              </div>

              {/* MAIN: ORDER SUMMARY & PAYMENT METHOD */}
              <div className="co-main">
                <div className="co-card">
                  <div className="co-card-header">
                    <h3 className="co-card-title">Order Summary</h3>
                    <div className="co-section-accent"><div className="co-section-accent-bar" /><div className="co-section-accent-line" /></div>
                  </div>
                  <div className="co-card-body">
                    <div className="co-items-list">
                      {items.map((item, index) => (
                        <div key={item.productId || item.id || index} className="co-item">
                          <div className="co-item-left">
                            <div>
                              {productImage(item) ? (
                                <ProductImage proxyWidth={240} loading="lazy" decoding="async" width={64} height={64} src={productImage(item)} alt="Product" className="co-item-img" />
                              ) : null}
                              <div className="co-item-img-placeholder" style={productImage(item) ? { display: 'none' } : {}}>No Image</div>
                            </div>
                            <div className="co-item-info">
                              <p className="co-item-name">{item.productName || item.ProductName || 'Product'}</p>
                              <p className="co-item-unit">Unit: {money(unit(item))}</p>
                              <span className="co-item-qty">Qty {quantity(item)}</span>
                            </div>
                          </div>
                          <span className="co-item-price">{money(unit(item) * quantity(item))}</span>
                        </div>
                      ))}
                    </div>

                    <div className="co-totals">
                      <div className="co-total-row">
                        <span className="co-total-row-label">Subtotal</span>
                        <span className="co-total-row-value">{money(subtotal)}</span>
                      </div>
                      <div className="co-total-row">
                        <span className="co-total-row-label">Shipping Fee</span>
                        {freeDelivery ? <span className="co-total-row-free">FREE DELIVERY</span>
                          : naDelivery ? <span className="co-total-row-warning">{isAgent ? 'Agent delivery' : 'Delivery fee to be confirmed'}</span>
                          : shipping > 0 ? <span className="co-total-row-value">{money(shipping)}</span>
                          : <span className="co-total-row-warning">Select location</span>}
                      </div>
                      {!isAgent && deliveryRegion && (
                        <div className="co-total-row">
                          <span className="co-total-row-label">Delivery Region</span>
                          <span className="co-total-row-value">{deliveryRegion}</span>
                        </div>
                      )}

                      {/* ── Delivery within 72 hours ── */}
                      {method !== 'Pick Up' && (
                        <div className="co-delivery-72" role="status">
                          <div className="co-delivery-72-icon">
                            <TruckIcon style={{ width: 20, height: 20 }} />
                          </div>
                          <div>
                            <p className="co-delivery-72-label">Estimated Delivery</p>
                            <p className="co-delivery-72-value">Delivery {DELIVERY_72H_LABEL}</p>
                          </div>
                          <span className="co-delivery-72-clock" aria-hidden="true">
                            <ClockIcon style={{ width: 20, height: 20 }} />
                          </span>
                        </div>
                      )}

                      {method === 'Mobile Money' && (
                        <div className="co-service-charge">
                          <span>{subtotal + shipping > 2000 ? 'MoMo Service Charge:' : 'MoMo Service Charge (1%):'}</span>
                          <span>{money(serviceCharge)}</span>
                        </div>
                      )}
                      <div className="co-grand-total">
                        <span className="co-grand-total-label">Total Amount</span>
                        <span className="co-grand-total-value">{money(displayTotal)}</span>
                      </div>
                    </div>

                    <Divider style={{ margin: '20px 0' }} />

                    <div className="co-payment-section">
                      <p className="co-payment-title">Payment Method</p>
                      <Radio.Group value={method} onChange={e => setMethod(e.target.value)} style={{ width: '100%' }}>
                        <div className="co-payment-options">
                          {showCashOnDelivery && (
                            <label className={`co-payment-option ${method === 'Cash on Delivery' ? 'co-payment-option-active' : ''}`}>
                              <Radio value="Cash on Delivery" />
                              <span className="co-payment-option-text">Cash on Delivery</span>
                            </label>
                          )}
                          {!isAgent && (
                            <label className={`co-payment-option ${method === 'Mobile Money' ? 'co-payment-option-active' : ''}`}>
                              <Radio value="Mobile Money" />
                              <span className="co-payment-option-text">{telecel ? 'Telecel Cash' : 'Mobile Money (MTN, Telecel, AT)'}</span>
                            </label>
                          )}
                          {!telecel && isAgent && ['Pick Up', 'Paid Already'].map(m => (
                            <label className={`co-payment-option ${method === m ? 'co-payment-option-active' : ''}`} key={m}>
                              <Radio value={m} />
                              <span className="co-payment-option-text">{m}</span>
                            </label>
                          ))}
                        </div>
                      </Radio.Group>
                    </div>

                    <div className="co-desktop-btn">
                      <button className="co-btn-primary" onClick={checkout} disabled={busy || stage !== 'form'}>
                        <ShoppingBagIcon style={{ width: 20, height: 20 }} />
                        {paymentLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {!!items.length && (
          <div className="co-sticky-bottom">
            <button className="co-btn-primary" onClick={checkout} disabled={busy || stage !== 'form'}>
              <ShoppingBagIcon style={{ width: 20, height: 20 }} />
              {paymentLabel}
            </button>
          </div>
        )}

        <Modal open={missing} centered onCancel={() => setMissing(false)} title="Complete Required Fields" footer={<button className="co-btn-primary" onClick={() => setMissing(false)}>Got It</button>}>
          {isAgent
            ? "Please provide your customer's name, contact number, delivery address and a payment method."
            : 'Please provide the recipient name, contact number, delivery address and payment method.'}
        </Modal>

        {/* ── MOBILE MONEY PAYMENT MODAL ── */}
        <Modal
          open={stage === 'payment'}
          centered
          width={480}
          footer={null}
          onCancel={() => { if (!busy && !otpBusy) setStage('form'); }}
          closable={!busy && !otpBusy}
          maskClosable={!busy && !otpBusy}
          styles={{ body: { padding: 0 }, content: { borderRadius: 24, overflow: 'hidden', boxShadow: '0 24px 70px rgba(0,60,35,.30)' } }}
        >
          <div className="pm-modal-wrap">
            {/* Hero: brand + amount, order ref + 72-hour delivery pill, progress steps */}
            <div className="pm-hero">
              <div className="pm-hero-top">
                <div className="pm-brand">
                  <img loading="lazy" decoding="async" width={220} height={153} src={frankoLogo} alt="Franko" className="pm-logo" />
                  <div>
                    <p className="pm-brand-name">Franko Trading</p>
                   
                  </div>
                </div>
                <div className="pm-hero-amount-wrap">
                  <p className="pm-hero-amount-label">Total to pay</p>
                  <p className="pm-hero-amount">{money(displayTotal)}</p>
                </div>
              </div>

              <div className="pm-hero-meta">
                {orderId && (
                  <span className="pm-pill">
                    <ShoppingBagIcon style={{ width: 13, height: 13 }} />
                    Ref: {orderId}
                  </span>
                )}
                <span className="pm-pill pm-pill-delivery">
                  <TruckIcon style={{ width: 14, height: 14 }} />
                  Delivery within 72 hours
                </span>
              </div>

              <div className="pm-steps" aria-hidden="true">
                {pmSteps.map((step, i) => (
                  <Fragment key={step.label}>
                    {i > 0 && <span className={`pm-step-line ${step.done ? 'pm-step-line-done' : ''}`} />}
                    <span className="pm-step">
                      <span className={`pm-step-dot ${step.done ? 'pm-step-dot-done' : ''}`}>
                        {step.done ? <CheckCircleSolid style={{ width: 13, height: 13 }} /> : i + 1}
                      </span>
                      <span className={`pm-step-label ${step.done ? 'pm-step-label-done' : ''}`}>{step.label}</span>
                    </span>
                  </Fragment>
                ))}
              </div>
            </div>

            <div className="pm-body">
              {/* Step 1 — MoMo number */}
              <div className="pm-card">
                <div className="pm-card-head">
                  <p className="pm-card-label">Mobile Money number</p>
                  {detectedNetworkInfo?.network ? (
                    <span className="pm-detected-badge">
                      <CheckCircleSolid style={{ width: 12, height: 12 }} />
                      {netTiles.find(n => n.value === detectedNetworkInfo.network)?.name || 'Network detected'}
                    </span>
                  ) : (
                    <span className="pm-card-hint"></span>
                  )}
                </div>
                <Input
                  className="pm-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  autoFocus
                  value={number}
                  onChange={e => setMomoNumber(e.target.value)}
                  placeholder={telecel ? 'Enter Telecel Cash number' : 'Enter MoMo number'}
                  prefix={(
                    <span className="pm-input-icon">
                      <PhoneIcon style={{ width: 15, height: 15, color: telecel ? '#A51A28' : '#006738' }} />
                    </span>
                  )}
                  size="large"
                  disabled={busy || otpBusy}
                  style={{ height: 56, borderRadius: 14, fontSize: 16, borderColor: '#e5e7eb' }}
                />
                {String(number || '').trim() && !normalizedMomoMsisdn ? (
                  <div className="pm-input-error">
                    Enter a valid Mobile Money number.
                  </div>
                ) : null}
              </div>

              {/* Step 2 — Network */}
              <div className="pm-card">
                <div className="pm-card-head">
                  <p className="pm-card-label">Select network</p>
                  <span className="pm-card-hint">Tap to change</span>
                </div>
                <div className="pm-networks">
                  {netTiles.filter(n => !telecel || n.value === 'vodafone').map(n => {
                    const isSelected = network === n.value;
                    return (
                      <button
                        type="button"
                        key={n.value}
                        className={`pm-network-tile ${isSelected ? 'pm-network-tile-selected' : ''}`}
                        onClick={() => handleSelectNetwork(n.value)}
                        disabled={busy || otpBusy}
                        aria-pressed={isSelected}
                        style={{
                          background: isSelected ? n.bg : '#fbfcfc',
                          borderColor: isSelected ? n.border : '#e8ecea',
                        }}
                      >
                        {isSelected && (
                          <span className="pm-network-check">
                            <CheckCircleSolid style={{ width: 19, height: 19, color: n.color }} />
                          </span>
                        )}
                        <img loading="lazy" decoding="async" width={44} height={44} src={n.logo} alt={n.name} className="pm-network-logo" />
                        <p className="pm-network-name">{n.name}</p>
                        <p className={`pm-network-sub ${isSelected ? 'pm-network-sub-selected' : ''}`}>
                          {isSelected ? 'Selected' : 'Tap to select'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3 — Account validation state */}
              {validatingAccount ? (
                <div className="pm-status pm-status-checking" role="status">
                  <div className="co-spinner" style={{ width: 17, height: 17, borderWidth: 2, flexShrink: 0 }} />
                  <div>Validating number &amp; account name with {currentNetwork?.name || 'network'}…</div>
                </div>
              ) : accountValidationError ? (
                <div className="pm-status pm-status-invalid" role="alert">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <ExclamationTriangleIcon style={{ width: 17, height: 17, flexShrink: 0, marginTop: 1 }} />
                    <span>
                      {accountValidationError === TELECEL_ONLY_MSG ? (
                        TELECEL_ONLY_MSG
                      ) : (
                        <>
                          Please contact our customer service for assistance on{' '}
                          <a
                            href={customerServiceTel}
                            onClick={e => openPhoneCall(customerServiceTel, e)}
                            aria-label={`Call ${customerServiceDisplay}`}
                            style={{ color: '#006738', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer' }}
                          >
                            {customerServiceDisplay}
                          </a>{' '}
                          or{' '}
                          <a
                            href={SECONDARY_SUPPORT_TEL}
                            onClick={e => openPhoneCall(SECONDARY_SUPPORT_TEL, e)}
                            aria-label={`Call ${SECONDARY_SUPPORT_DISPLAY}`}
                            style={{ color: '#006738', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer' }}
                          >
                            {SECONDARY_SUPPORT_DISPLAY}
                          </a>
                          .
                        </>
                      )}
                    </span>
                  </div>
                  {accountValidationError !== TELECEL_ONLY_MSG && (
                    <div className="pm-call-row" style={{ paddingLeft: 25 }}>
                      <a
                        href={customerServiceTel}
                        onClick={e => openPhoneCall(customerServiceTel, e)}
                        className="pm-call-btn"
                        aria-label={`Call ${customerServiceDisplay}`}
                      >
                        <PhoneIcon style={{ width: 14, height: 14 }} />
                        Call {customerServiceDisplay}
                      </a>
                      <a
                        href={SECONDARY_SUPPORT_TEL}
                        onClick={e => openPhoneCall(SECONDARY_SUPPORT_TEL, e)}
                        className="pm-call-btn pm-call-btn-alt"
                        aria-label={`Call ${SECONDARY_SUPPORT_DISPLAY}`}
                      >
                        <PhoneIcon style={{ width: 14, height: 14 }} />
                        Call {SECONDARY_SUPPORT_DISPLAY}
                      </a>
                      <button
                        type="button"
                        className="co-otp-link"
                        style={{ color: '#8F1624', textDecoration: 'underline', fontSize: 12 }}
                        onClick={() => goToContactUs('checkout-payment-failed')}
                      >
                        Contact Us
                      </button>
                    </div>
                  )}
                </div>
              ) : accountValidated ? (
                <div className="pm-status pm-status-valid" role="status">
                  <CheckCircleSolid style={{ width: 21, height: 21, color: '#00914E', flexShrink: 0 }} />
                  <div>
                    <p className="pm-status-name">{subscriberName || 'Mobile Money Account Verified'}</p>
                    <p className="pm-status-sub">Account confirmed · ready to pay</p>
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                className="co-btn-primary pm-pay-btn"
                onClick={handlePayNow}
                disabled={!accountValidated || validatingAccount || busy || otpBusy}
              >
                <ShieldCheckIcon style={{ width: 19, height: 19 }} />
                {otpBusy ? 'Sending OTP…' : busy ? 'Sending Payment Prompt…' : `Pay Now · ${money(displayTotal)}`}
                {!otpBusy && !busy && accountValidated && <ArrowRightIcon style={{ width: 17, height: 17 }} />}
              </button>
              <div className="pm-security">
                <ShieldCheckIcon style={{ width: 12, height: 12, flexShrink: 0 }} />
                <span>Secured by GhIPSS · Transflow &nbsp;·&nbsp; Delivery within 72 hours</span>
              </div>
            </div>
          </div>
        </Modal>

        {/* ── MOBILE MONEY SMS OTP VERIFICATION MODAL ── */}
        <Modal
          open={stage === 'otp'}
          centered
          width={450}
          footer={null}
          onCancel={cancelOtpModal}
          closable={!otpBusy && !busy}
          maskClosable={!otpBusy && !busy}
          styles={{ body: { padding: 0 }, content: { borderRadius: 24, overflow: 'hidden', boxShadow: '0 24px 70px rgba(0,60,35,.30)' } }}
        >
          <div className="pm-modal-wrap">
            <div className="pm-hero">
              <div className="pm-hero-top">
                <div className="pm-brand">
                  <img loading="lazy" decoding="async" width={220} height={153} src={frankoLogo} alt="Franko" className="pm-logo" />
                  <div>
                    <p className="pm-brand-name">Franko Trading</p>
                    <p className="pm-brand-sub">OTP Verification</p>
                  </div>
                </div>
                <div className="pm-hero-amount-wrap">
                  <p className="pm-hero-amount-label">Total to pay</p>
                  <p className="pm-hero-amount" style={{ fontSize: 22 }}>{money(displayTotal)}</p>
                </div>
              </div>
              <div className="pm-hero-meta">
                <span className="pm-pill pm-pill-delivery">
                  <TruckIcon style={{ width: 14, height: 14 }} />
                  Delivery within 72 hours
                </span>
              </div>
            </div>

            <div className="pm-body">
              <div style={{ textAlign: 'center', paddingTop: 4 }}>
                <div className="pm-otp-icon">
                  <DevicePhoneMobileIcon style={{ width: 30, height: 30 }} />
                </div>
                <p style={{ fontSize: 17, fontWeight: 800, color: '#111827', margin: '14px 0 6px' }}>Verify your number</p>
                <p style={{ fontSize: 13, color: '#6b7280', margin: '0 0 12px', lineHeight: 1.55 }}>
                  Enter the 6-digit OTP sent via SMS to verify your MoMo number:
                </p>
                <div className="pm-phone-pill">
                  <PhoneIcon style={{ width: 15, height: 15, color: telecel ? '#A51A28' : '#006738' }} />
                  <strong className="pm-phone-pill-num">{otpTargetNumber || number}</strong>
                  {currentNetwork && (
                    <span className="pm-phone-pill-net">{currentNetwork.name}</span>
                  )}
                </div>
                {subscriberName && (
                  <p style={{ fontSize: 12, fontWeight: 700, color: '#007A41', margin: '8px 0 0' }}>
                    Account: {subscriberName}
                  </p>
                )}
              </div>

              {otpError && (
                <div className="co-warning-banner" role="alert" style={{ marginBottom: 0, borderRadius: 12 }}>
                  <ExclamationTriangleIcon style={{ width: 16, height: 16, color: '#d97706', flexShrink: 0 }} />
                  <p>{renderTextWithCallablePhones(otpError)}</p>
                </div>
              )}

              {promptCountdown > 0 && (
                <div className="pm-status pm-status-valid" role="status">
                  <CheckCircleSolid style={{ width: 18, height: 18, color: '#00914E', flexShrink: 0 }} />
                  <span>OTP verified. Sending your payment prompt in {promptCountdown}s…</span>
                </div>
              )}

              <div>
                <Input
                  className="co-otp-input"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onPressEnter={confirmMoMoOtp}
                  placeholder="000000"
                  disabled={otpBusy || busy}
                />
                <div style={{ fontSize: 11, color: '#6b7280', textAlign: 'center', marginTop: 8 }}>
                  Once verified, your payment prompt will be sent within a few seconds.
                </div>
              </div>

              <button
                type="button"
                className="co-btn-primary pm-pay-btn"
                onClick={confirmMoMoOtp}
                disabled={otpBusy || busy || otpCode.length !== 6}
              >
                <ShieldCheckIcon style={{ width: 18, height: 18 }} />
                {promptCountdown > 0 ? 'Preparing Payment Prompt…' : busy ? 'Sending Payment Prompt…' : otpBusy ? 'Verifying OTP…' : 'Verify OTP & Send Payment Prompt'}
              </button>

              <div className="co-otp-actions">
                <button
                  type="button"
                  className="co-otp-link"
                  onClick={requestMoMoOtp}
                  disabled={otpBusy || busy || otpResendTimer > 0}
                >
                  {otpResendTimer > 0 ? `Resend OTP in ${otpResendTimer}s` : 'Resend OTP'}
                </button>
                <button
                  type="button"
                  className="co-otp-link"
                  style={{ color: '#6b7280' }}
                  onClick={cancelOtpModal}
                  disabled={otpBusy || busy}
                >
                  Back to Payment Details
                </button>
              </div>

              <div className="pm-security">
                <ShieldCheckIcon style={{ width: 12, height: 12, flexShrink: 0 }} />
                Code valid for 15 minutes · Never share your OTP with anyone
              </div>
            </div>
          </div>
        </Modal>

        {/* ── AWAITING PROMPT APPROVAL / REVIEW / POSTING / SUPPORT ── */}
        <Modal open={['pending', 'posting', 'review', 'support'].includes(stage)} centered width={520} footer={null} closable={false} maskClosable={false} styles={{ content: { background: '#fff', borderRadius: 24, overflow: 'hidden', boxShadow: '0 24px 70px rgba(0,60,35,.28)' } }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, textAlign: 'center' }}>
            {stage === 'posting' ? (
              <>
                <CheckCircleSolid style={{ width: 50, height: 50, color: '#00914E', margin: 'auto' }} />
                <h3 style={{ fontSize: 20, fontWeight: 800, margin: 0, color: '#006738' }}>{postingPaid ? 'Payment Confirmed!' : 'Order Placed!'}</h3>
                <p style={{ color: '#4b5563', margin: 0 }}>{postingPaid ? 'Creating your order and redirecting to confirmation…' : 'Finalizing your order and redirecting…'}</p>
                <span className="pm-pill pm-pill-delivery" style={{ alignSelf: 'center' }}>
                  <TruckIcon style={{ width: 14, height: 14 }} />
                  Your order will be delivered within 72 hours
                </span>
              </>
            ) : stage === 'support' ? (
              <>
                <ExclamationTriangleIcon style={{ width: 50, height: 50, color: '#d97706', margin: 'auto' }} />
                <h3 style={{ fontSize: 20, fontWeight: 800, margin: 0, color: '#006738' }}>
                  {validateCartFailed ? 'Contact Customer Service for Assistance' : 'Order needs assistance'}
                </h3>
                <p style={{ color: '#374151', margin: 0, lineHeight: 1.55, fontSize: 14 }}>
                  {validateCartFailed
                    ? 'We could not validate your cart for Mobile Money payment. Please contact our customer service for assistance.'
                    : renderTextWithCallablePhones(error || 'Your order needs assistance.')}
                </p>
                {orderId && (
                  <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                    Reference: <strong>{orderId}</strong>
                  </p>
                )}

                {validateCartFailed && redirectIn != null && (
                  <div className="co-autocheck" role="status" aria-live="polite">
                    <span className="co-autocheck-dot" aria-hidden="true" />
                    <span>
                      Redirecting you to our Contact Us page in <strong>{redirectIn}s</strong>…
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                  <a
                    href={customerServiceTel}
                    onClick={e => openPhoneCall(customerServiceTel, e)}
                    className="co-support-phone"
                    style={{ flex: '1 1 180px' }}
                    aria-label={`Call customer service ${customerServiceDisplay}`}
                  >
                    <PhoneIcon style={{ width: 20, height: 20, color: '#006738' }} />
                    <span className="co-support-phone-num">{customerServiceDisplay}</span>
                  </a>
                  <a
                    href={SECONDARY_SUPPORT_TEL}
                    onClick={e => openPhoneCall(SECONDARY_SUPPORT_TEL, e)}
                    className="co-support-phone"
                    style={{ flex: '1 1 180px' }}
                    aria-label={`Call customer service ${SECONDARY_SUPPORT_DISPLAY}`}
                  >
                    <PhoneIcon style={{ width: 20, height: 20, color: '#006738' }} />
                    <span className="co-support-phone-num">{SECONDARY_SUPPORT_DISPLAY}</span>
                  </a>
                </div>
                <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>
                  Tap any number above to call our customer service team directly.
                </p>

                <div className="co-support-actions">
                  <button type="button" className="co-btn-call" onClick={() => goToContactUs('checkout-validate-cart-failed')}>
                    Go to Contact Us Page Now
                  </button>
                  <a
                    href={customerServiceTel}
                    onClick={e => openPhoneCall(customerServiceTel, e)}
                    className="co-btn-contact"
                  >
                    <PhoneIcon style={{ width: 18, height: 18 }} />
                    Call Customer Service: {customerServiceDisplay}
                  </a>
                  {validateCartFailed && (
                    <button type="button" className="co-btn-secondary" onClick={backToCheckout}>
                      Stay on Checkout (Try Again)
                    </button>
                  )}
                </div>
                <p style={{ fontSize: 11, color: '#9ca3af', margin: 0 }}>
                  Your cart is saved. Please do not pay again until our team assists you — keep your reference number handy.
                </p>
              </>
            ) : (
              <>
                <div className="pm-pending-anim" style={{ margin: 'auto' }}>
                  <div className="pm-pending-ring-outer" />
                  <div className="pm-pending-ring-spin" />
                  <div className="pm-pending-ring-inner"><PhoneIcon style={{ width: 28, height: 28, color: '#00914E' }} /></div>
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>{stage === 'review' ? 'Approve Your MoMo Payment' : 'Check Your Phone'}</h3>
                <p style={{ fontSize: 14, color: '#374151', margin: 0 }}>
                  We have sent an authorization prompt to <strong>{number}</strong> ({currentNetwork?.name || 'Mobile Money'}).
                </p>
                <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>
                  Reference: <strong>{orderId}</strong> · Amount: <strong>{money(displayTotal)}</strong>
                </p>
                <span className="pm-pill pm-pill-delivery" style={{ alignSelf: 'center' }}>
                  <TruckIcon style={{ width: 14, height: 14 }} />
                  Delivery within 72 hours after payment
                </span>
                <div style={{ background: '#EFFEF7', border: '1px solid #B8FADC', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#007A41', fontWeight: 600 }}>
                  Enter your MoMo PIN on your phone to complete payment. We will confirm your order automatically as soon as you approve.
                </div>

                {stage === 'review' && (
                  <>
                    {/* Auto-recheck countdown: after 2 min of inactivity we
                        re-check the status; if it isn't successful the order
                        is cancelled automatically. */}
                    <div className="co-autocheck" role="status" aria-live="polite">
                      {autoChecking ? (
                        <span className="co-autocheck-checking">
                          <span className="co-autocheck-spinner" aria-hidden="true" />
                          Checking payment status…
                        </span>
                      ) : (
                        <>
                          <span className="co-autocheck-dot" aria-hidden="true" />
                          <span>
                            We’ll re-check automatically in <strong>{autoCheckIn != null ? fmtClock(autoCheckIn) : '2:00'}</strong>.

                          </span>
                        </>
                      )}
                    </div>

                    <div className="co-guide-steps-wrap">
                      <div className="co-guide-steps-header"><strong>Step-by-step approval</strong></div>
                      <div className="co-guide-steps-body" style={{ textAlign: 'left' }}>
                        {(approval[network] || []).map((step, i) => (
                          <div className="co-guide-step" key={step}>
                            <span className="co-guide-step-num" style={{ background: '#00914E' }}>{i + 1}</span>
                            <p className="co-guide-step-text">{step}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button className="co-btn-primary" onClick={() => checkAgain()} disabled={busy || autoChecking}>
                      I've Approved — Confirm Payment
                    </button>
                    <button className="co-btn-danger" onClick={() => cancel('Customer cancelled before confirmation')} disabled={busy || autoChecking}>
                      Cancel Order
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </Modal>

        <AuthModal
          open={auth}
          onClose={() => setAuth(false)}
          onSuccess={handleAuthSuccess}
          currentCustomer={customer}
          initialMode="signup"
          autoLoginAfterSignup
          notice="Create an account or sign in before placing your order."
        />
      </div>
    </>
  );
}
