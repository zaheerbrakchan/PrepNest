/**
 * Tiny in-memory rate limiter (per server instance), enough to slow down password guessing and sign-up spam
 * for a small app. Returns the seconds to wait, or 0 when the action is allowed.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowSeconds: number) {
  const now = Date.now();
  const since = now - windowSeconds * 1000;
  const hits = (buckets.get(key) ?? []).filter((t) => t > since);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return Math.ceil((hits[0] + windowSeconds * 1000 - now) / 1000);
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => t > since)) buckets.delete(k);
  return 0;
}

/** Best-effort client address behind a proxy (Vercel/Render set x-forwarded-for). */
export function clientIp(request: Request) {
  return (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}
