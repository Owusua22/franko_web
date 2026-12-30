/* ============================================================================
   productImage.mjs — resize remote product imagery through a CDN image proxy.

   WHY: product photos (and adverts/brand logos) are served by the CMS at
   their original upload size — multi-megapixel WhatsApp/Photoroom exports,
   often several MB each — while the storefront displays them at a few
   hundred CSS pixels. Every listing page was therefore downloading
   full-size originals for every card: that, not lazy-loading (already in
   place), is why images felt slow.

   Remote http(s) images are routed through images.weserv.nl (Cloudflare
   CDN): resized to the width the slot actually renders, converted to
   WebP, and edge-cached. Local/bundled assets, data URIs and blob URLs
   pass through untouched. Callers should still keep an <img> onError
   fallback path to the original URL (see Component/ProductImage.jsx):
   if the proxy ever fails to fetch an origin image, the original loads
   instead of a broken picture.
   ========================================================================== */

export const IMAGE_PROXY_BASE = "https://images.weserv.nl/";

const REMOTE_RE = /^https?:\/\//i;

/**
 * Return a width-sized WebP proxy URL for a remote image, or the input
 * unchanged for local assets ("/assets/...", relative paths), data URIs,
 * blob URLs and empty values.
 *
 * @param {string} src
 * @param {number} width  target rendered width in px (CSS width × 2 for retina)
 * @param {number} quality WebP quality 1-100
 */
export function proxiedImageUrl(src, width = 640, quality = 80) {
  if (!src || typeof src !== "string") return src;
  const trimmed = src.trim();
  if (!trimmed || !REMOTE_RE.test(trimmed)) return src;

  const isHttps = /^https:/i.test(trimmed);
  const withoutScheme = trimmed.replace(/^https?:\/\//i, "");
  // weserv denotes an HTTPS origin with the "ssl:" prefix.
  const origin = `${isHttps ? "ssl:" : ""}${withoutScheme}`;
  const w = Math.max(16, Math.floor(Number(width) || 640));
  const q = Math.min(100, Math.max(1, Math.floor(Number(quality) || 80)));
  return `${IMAGE_PROXY_BASE}?url=${encodeURIComponent(origin)}&w=${w}&output=webp&q=${q}`;
}

export const isRemoteImageUrl = (src) =>
  typeof src === "string" && REMOTE_RE.test(src.trim());
