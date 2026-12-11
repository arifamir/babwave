import { createFileRoute } from '@tanstack/react-router'
import { planWithClaude } from '#/server/ai/anthropic'
import { planWithOpenAiCompatible } from '#/server/ai/openai-compatible'
import { ProviderBusyError } from '#/server/ai/plan'
import type { Plan } from '#/server/ai/plan'
import { guard } from '#/server/guard'
import { apiError, logEvent } from '#/server/http'

/**
 * AI picks: turns a sentence such as "something mellow from Brazil for a
 * rainy evening" into a search plan (tags, countries, keywords). The browser
 * then matches that plan against the catalogue it already holds, so only the
 * visitor's sentence is ever sent to the model.
 *
 * Choose a provider with environment variables:
 *   - AI_BASE_URL + AI_MODEL (+ AI_API_KEY): any OpenAI-compatible service
 *   - ANTHROPIC_API_KEY (+ optional AI_MODEL): Claude
 * With neither set the route answers 501 and the app keeps to its built-in
 * mood presets.
 *
 * Cost control: a per-visitor limit, a limit across all visitors, a cap on
 * request size, and a cache so that popular requests are only paid for once.
 */

const MAX_QUERY_LENGTH = 300
const MAX_BODY_BYTES = 2_000
const CACHE_SIZE = 500

function parseBody(raw: string): { query?: unknown; kind?: unknown } | null {
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

/** Recent answers, per server instance. A Map keeps insertion order, so the first key is the oldest. */
const cache = new Map<string, Plan>()

export const Route = createFileRoute('/api/ai')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const baseUrl = process.env.AI_BASE_URL
        if (!baseUrl && !process.env.ANTHROPIC_API_KEY) {
          return apiError(501, 'not_configured', 'No AI provider is configured on this server.')
        }

        if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) {
          return apiError(400, 'bad_request', 'Send JSON.')
        }
        const raw = await request.text()
        if (raw.length > MAX_BODY_BYTES) {
          return apiError(413, 'too_large', 'That request is too long.')
        }
        const body = parseBody(raw)
        const query = typeof body?.query === 'string' ? body.query.trim() : ''
        if (!query || query.length > MAX_QUERY_LENGTH) {
          return apiError(400, 'bad_request', `Send a "query" of 1 to ${MAX_QUERY_LENGTH} characters.`)
        }
        const kind = body?.kind === 'tv' ? 'TV channels' : 'radio stations'

        const cacheKey = `${kind}|${query.toLowerCase().replace(/\s+/g, ' ')}`
        const remembered = cache.get(cacheKey)
        if (remembered) return Response.json(remembered, { headers: { 'cache-control': 'no-store' } })

        // Checked after validation and the cache, so only requests that would
        // actually reach the provider count against the limits.
        const refused = await guard(request, 'ai', [
          { name: 'AI_LIMITER', perVisitor: true },
          { name: 'AI_GLOBAL_LIMITER', perVisitor: false },
        ])
        if (refused) return refused

        const started = Date.now()
        try {
          const plan = baseUrl
            ? await planWithOpenAiCompatible(baseUrl, kind, query)
            : await planWithClaude(kind, query)
          if (!plan) {
            logEvent('ai_no_plan', { ms: Date.now() - started })
            return apiError(502, 'no_result', 'The AI service did not return a usable answer.')
          }
          const clean: Plan = {
            title: plan.title.slice(0, 80),
            tags: plan.tags.slice(0, 8).map((tag) => tag.slice(0, 40)),
            countries: plan.countries.filter((cc) => /^[A-Za-z]{2}$/.test(cc)).slice(0, 20),
            keywords: plan.keywords.slice(0, 8).map((word) => word.slice(0, 40)),
            languages: (plan.languages ?? []).slice(0, 3).map((name) => name.toLowerCase().slice(0, 28)),
          }
          if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value as string)
          cache.set(cacheKey, clean)
          logEvent('ai_plan', { ms: Date.now() - started })
          return Response.json(clean, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          if (error instanceof ProviderBusyError) {
            return apiError(429, 'rate_limited', 'The AI service is busy. Try again in a moment.', {
              'retry-after': '30',
            })
          }
          logEvent('ai_failed', {
            ms: Date.now() - started,
            message: error instanceof Error ? error.message.slice(0, 300) : String(error),
          })
          return apiError(502, 'upstream_unreachable', 'The AI service did not answer.')
        }
      },
    },
  },
})
