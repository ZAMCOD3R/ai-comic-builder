import crypto from "node:crypto";

interface CacheEntry {
  value: string;
  expiresAt: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ITEMS = 120;
const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<string>>();

export function computeAIInputHash(parts: Record<string, unknown>): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(parts))
    .digest("hex")
    .slice(0, 24);
}

/**
 * Coalesces identical concurrent AI requests and caches successful structured responses
 * briefly in memory so accidental double-clicks or identical retries consume zero extra credits.
 */
export async function withAICacheDedupe(
  keyParts: Record<string, unknown>,
  fn: () => Promise<string>
): Promise<{ text: string; cacheHit: boolean }> {
  const key = computeAIInputHash(keyParts);
  const now = Date.now();
  const cached = memoryCache.get(key);
  if (cached && cached.expiresAt > now) {
    return { text: cached.value, cacheHit: true };
  }
  if (cached) memoryCache.delete(key);

  const pending = inFlightRequests.get(key);
  if (pending) {
    return { text: await pending, cacheHit: true };
  }

  const run = fn()
    .then((res) => {
      if (res && res.trim()) {
        if (memoryCache.size >= MAX_CACHE_ITEMS) {
          const oldest = memoryCache.keys().next().value;
          if (oldest) memoryCache.delete(oldest);
        }
        memoryCache.set(key, { value: res, expiresAt: Date.now() + CACHE_TTL_MS });
      }
      return res;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, run);
  return { text: await run, cacheHit: false };
}
