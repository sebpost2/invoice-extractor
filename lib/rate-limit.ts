/**
 * In-memory sliding-window rate limiter.
 *
 * ponytail: state lives in a process-local Map — it resets on cold start
 * and isn't shared across serverless instances/regions, so it's a soft
 * throttle, not a hard guarantee. Upgrade to Upstash/Redis if abuse of
 * the paid Groq/Voyage calls becomes a real problem.
 */
const hits = new Map<string, number[]>();

/**
 * Records a hit for `key` and reports whether it exceeds `limit` hits per
 * `windowMs`. Rejected hits are not recorded, so a client that keeps
 * retrying is let back in once the window slides (and the per-key array
 * never grows past `limit`). `now` is injectable for tests.
 */
export function isRateLimited(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): boolean {
  const timestamps = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  const limited = timestamps.length >= limit;
  if (!limited) timestamps.push(now);
  hits.set(key, timestamps);
  return limited;
}

/**
 * Builds the limiter key for a request.
 *
 * Prefers the client IP over the session id: `x-real-ip`, which Vercel sets
 * and a client can't, then the first hop of `x-forwarded-for` (Vercel also
 * overwrites it; behind another proxy a client could forge that hop, which is
 * why it comes second). The session cookie is client-controlled,
 * so keying on it alone lets anyone reset their quota by sending a new
 * cookie. The session id is only a fallback for setups without a proxy
 * (plain `next dev` / `next start`).
 *
 * `scope` keeps endpoints in separate buckets, so searching doesn't eat
 * into the (lower) extraction quota.
 */
export function rateLimitKey(
  scope: string,
  headers: Pick<Headers, "get">,
  sessionId: string | null,
): string {
  const ip =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `${scope}:${ip || sessionId || "anonymous"}`;
}

/**
 * Search budget: 20 per minute per client. Shared by `POST /api/search` and
 * the `/search` page (same "search" bucket), since both call Voyage.
 */
export function isSearchRateLimited(
  headers: Pick<Headers, "get">,
  sessionId: string | null,
): boolean {
  return isRateLimited(rateLimitKey("search", headers, sessionId), 20, 60_000)
}
