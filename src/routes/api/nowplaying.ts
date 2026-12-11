import { createFileRoute } from '@tanstack/react-router'
import { guard } from '#/server/guard'
import { apiError } from '#/server/http'
import { MAX_META_INTERVAL, readStreamTitle } from '#/server/icy'
import { fetchPublic, parsePublicUrl } from '#/server/net'

/**
 * What a radio stream says it is playing right now.
 *
 * A page cannot read this from a cross-origin stream itself, so the server
 * connects, reads up to the first title the stream announces, and hangs up.
 * Stations that announce nothing get `{ "title": null }`.
 */

const READ_TIMEOUT_MS = 8_000

const answer = (title: string | null) =>
  Response.json({ title }, { headers: { 'cache-control': 'private, max-age=20' } })

export const Route = createFileRoute('/api/nowplaying')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const refused = await guard(request, 'nowplaying', [{ name: 'STREAM_LIMITER', perVisitor: true }])
        if (refused) return refused

        const target = parsePublicUrl(new URL(request.url).searchParams.get('url'))
        if (!target) {
          return apiError(400, 'bad_request', 'Expected ?url= with a public stream address.')
        }

        const abort = new AbortController()
        request.signal.addEventListener('abort', () => abort.abort())
        const timer = setTimeout(() => abort.abort(), READ_TIMEOUT_MS)
        try {
          const upstream = await fetchPublic(target, {
            signal: abort.signal,
            headers: { 'icy-metadata': '1' },
          })
          if (!upstream?.ok || !upstream.body) {
            await upstream?.body?.cancel()
            return answer(null)
          }
          const interval = Number(upstream.headers.get('icy-metaint'))
          if (!Number.isInteger(interval) || interval <= 0 || interval > MAX_META_INTERVAL) {
            await upstream.body.cancel()
            return answer(null)
          }
          return answer(await readStreamTitle(upstream.body, interval))
        } finally {
          clearTimeout(timer)
          abort.abort()
        }
      },
    },
  },
})
