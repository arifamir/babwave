import { createFileRoute } from '@tanstack/react-router'
import { guard } from '#/server/guard'
import { apiError, logEvent } from '#/server/http'
import { fetchPublic, parsePublicUrl } from '#/server/net'

/**
 * Audio relay.
 *
 * Two things need a radio stream to arrive from our own origin:
 *   - playback of http:// streams, which browsers block on an https:// page;
 *   - recording, because a page cannot read the bytes of a cross-origin stream.
 *
 * It is deliberately narrow so it cannot be used as a general open proxy:
 * our own pages only, public hosts only, audio responses only, a per-visitor
 * rate limit, and a ceiling on how long one connection may last.
 */

const AUDIO_TYPES = /^(audio\/|application\/ogg)/i
/** Nobody listens to one connection for longer than this; it frees forgotten tabs. */
const MAX_STREAM_MS = 6 * 60 * 60 * 1000

export const Route = createFileRoute('/api/stream')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const refused = await guard(request, 'stream', [{ name: 'STREAM_LIMITER', perVisitor: true }])
        if (refused) return refused

        const target = parsePublicUrl(new URL(request.url).searchParams.get('url'))
        if (!target) {
          return apiError(400, 'bad_request', 'Expected ?url= with a public stream address.')
        }

        // One controller ends the upstream connection when the listener leaves
        // or the time limit is reached.
        const upstreamAbort = new AbortController()
        request.signal.addEventListener('abort', () => upstreamAbort.abort())

        const upstream = await fetchPublic(target, {
          signal: upstreamAbort.signal,
          headers: { 'icy-metadata': '0' },
        })
        if (!upstream?.ok || !upstream.body) {
          await upstream?.body?.cancel()
          return apiError(502, 'upstream_unreachable', 'The stream did not respond.')
        }
        const type = upstream.headers.get('content-type') ?? ''
        if (!AUDIO_TYPES.test(type)) {
          await upstream.body.cancel()
          logEvent('stream_rejected', { host: target.hostname, type })
          return apiError(415, 'unsupported_media', 'That address is not an audio stream.')
        }

        const limit = setTimeout(() => upstreamAbort.abort(), MAX_STREAM_MS)
        upstreamAbort.signal.addEventListener('abort', () => clearTimeout(limit))

        return new Response(upstream.body, {
          headers: {
            'content-type': type,
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            // Other sites may not embed or read the relayed audio.
            'cross-origin-resource-policy': 'same-origin',
          },
        })
      },
    },
  },
})
