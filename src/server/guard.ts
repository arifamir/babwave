import { apiError, logEvent } from './http'

/**
 * What every API route runs first: refuse other websites, then rate limit.
 *
 * Rate limits use Cloudflare's rate-limiting bindings (declared in
 * wrangler.jsonc). Anywhere those are missing, such as another host or a unit
 * test, an in-memory counter with the same limits takes over. That fallback
 * only sees one server process, so on a multi-instance host put a real limiter
 * in front.
 */

export type LimiterName = 'STREAM_LIMITER' | 'PLAYLIST_LIMITER' | 'AI_LIMITER' | 'AI_GLOBAL_LIMITER'

/** Requests per minute; keep in step with wrangler.jsonc. */
export const FALLBACK_LIMITS: Record<LimiterName, number> = {
  STREAM_LIMITER: 40,
  PLAYLIST_LIMITER: 6,
  AI_LIMITER: 8,
  AI_GLOBAL_LIMITER: 120,
}

interface RateLimiter {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
}

const WINDOW_MS = 60_000
const MAX_TRACKED_KEYS = 20_000
const windows = new Map<string, { count: number; resetAt: number }>()

/** Fixed one-minute window per key. Exported for tests. */
export function allowInMemory(key: string, limit: number, now = Date.now()): boolean {
  const entry = windows.get(key)
  if (!entry || entry.resetAt <= now) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k)
      // Still full of live entries: drop the oldest rather than grow without bound.
      if (windows.size >= MAX_TRACKED_KEYS) windows.delete(windows.keys().next().value as string)
    }
    windows.set(key, { count: 1, resetAt: now + WINDOW_MS })
    return true
  }
  entry.count++
  return entry.count <= limit
}

let bindings: Promise<Partial<Record<LimiterName, RateLimiter>>> | null = null
function loadBindings() {
  // `cloudflare:workers` only exists on Cloudflare; elsewhere the import fails
  // and the in-memory limiter is used.
  bindings ??= import('cloudflare:workers')
    .then((module) => module.env as Partial<Record<LimiterName, RateLimiter>>)
    .catch(() => ({}))
  return bindings
}

async function allow(name: LimiterName, key: string): Promise<boolean> {
  const limiter = (await loadBindings())[name]
  if (!limiter) return allowInMemory(`${name}:${key}`, FALLBACK_LIMITS[name])
  try {
    return (await limiter.limit({ key })).success
  } catch {
    // A limiter outage should not take the feature down with it.
    return true
  }
}

/** The visitor's address as the edge reports it. */
export function clientKey(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  )
}

/**
 * True unless a browser tells us the request was made by a different website.
 * This stops other sites from embedding our relay or spending our AI budget
 * from their visitors' browsers. It is not authentication: a script can send
 * any headers it likes, which is what the rate limits are for.
 */
export function isSameSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site) return site === 'same-origin' || site === 'none'
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === new URL(request.url).host
  } catch {
    return false
  }
}

/**
 * Returns a response to send back if the request must be refused, or null if
 * it may proceed. Every limiter named must allow it.
 */
export async function guard(
  request: Request,
  route: string,
  limiters: { name: LimiterName; perVisitor: boolean }[],
): Promise<Response | null> {
  if (!isSameSite(request)) {
    logEvent('api_refused', { route, reason: 'cross_site' })
    return apiError(403, 'forbidden', 'This endpoint only serves the Babwave app itself.')
  }
  const visitor = clientKey(request)
  for (const { name, perVisitor } of limiters) {
    if (await allow(name, perVisitor ? visitor : 'everyone')) continue
    logEvent('api_refused', { route, reason: 'rate_limited', limiter: name })
    return apiError(429, 'rate_limited', 'Too many requests. Wait a minute and try again.', {
      'retry-after': '60',
    })
  }
  return null
}
