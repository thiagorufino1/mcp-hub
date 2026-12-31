export function isImageUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.hostname === "cdn.shopify.com" || /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(value);
  } catch {
    return false;
  }
}
