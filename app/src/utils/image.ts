import { Product } from "@/types/chat";

export function getImageUri(item: Product): string | null {
  if (!item.images) return null;
  try {
    const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof first === "string") return first;
  } catch {
    if (typeof item.images === "string") return item.images;
  }
  return null;
}

export function optImg(url?: string | null, w = 400): string | undefined {
  if (!url) return undefined;
  const isShopify = /cdn\.shopify\.com|shopifycdn\.com|\/cdn\/shop\/|\/s\/files\//i.test(url);
  if (!isShopify) return url;

  let res = url.replace(
    /_(?:master|1024x1024|2048x2048|\d+x\d+|\d+x)(?=\.[a-z0-9]+(?:\?|$))/i,
    `_${w}x${w}`,
  );

  if (/[?&]width=\d+/i.test(res)) {
    res = res.replace(/([?&]width=)\d+/i, `$1${w}`);
  } else {
    const sep = res.includes("?") ? "&" : "?";
    res = `${res}${sep}width=${w}`;
  }

  return res;
}

export function thumbURL(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.endsWith(".webp")) return url.slice(0, -5) + "_thumb.webp";
  return url;
}
