import { useState } from "react";
import { proxiedImageUrl } from "../utils/productImage.mjs";
import { PRODUCT_PLACEHOLDER } from "../utils/imagePlaceholder";

/**
 * Product <img> with a three-stage source chain:
 *   1. CDN-resized WebP (images.weserv.nl) sized by `proxyWidth`
 *   2. the original URL (if the proxy cannot fetch the origin)
 *   3. `fallbackSrc` when provided (e.g. a local banner asset)
 *   4. the inline SVG placeholder (if everything above fails)
 *
 * Drop-in replacement for a plain <img>: all HTML img attributes
 * (loading, decoding, width/height, className, style, fetchPriority…)
 * pass through. Local/bundled images skip the proxy automatically.
 * Any onError the caller passes fires only at the final placeholder stage.
 */
export default function ProductImage({ src, proxyWidth = 640, fallbackSrc, onError, alt = "", ...rest }) {
  const [stage, setStage] = useState(0);
  const [prevSrc, setPrevSrc] = useState(src);
  if (src !== prevSrc) {
    setPrevSrc(src);
    setStage(0);
  }

  const original = typeof src === "string" ? src : "";
  const proxied = proxiedImageUrl(original, proxyWidth);
  const stages = [proxied, original];
  if (fallbackSrc) stages.push(fallbackSrc);
  stages.push(PRODUCT_PLACEHOLDER);
  const current = !original ? PRODUCT_PLACEHOLDER : stages[Math.min(stage, stages.length - 1)];

  const handleError = (event) => {
    if (stage < stages.length - 1) {
      // Skip a stage whose URL is identical to the one that just failed.
      setStage((s) => {
        let next = s + 1;
        while (next < stages.length - 1 && stages[next] === stages[s]) next += 1;
        return next;
      });
      return;
    }
    onError?.(event);
  };

  return <img src={current} alt={alt} onError={handleError} {...rest} />;
}
