const URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

/**
 * Generate a URL-safe random profile ID using Web Crypto (64-char alphabet ->
 * zero modulo bias via 6-bit mask).
 */
export function generateProfileId(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = "";
  for (let i = 0; i < length; i++) {
    id += URL_ALPHABET[bytes[i] & 63];
  }
  return id;
}
