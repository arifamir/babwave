import { createFileRoute } from '@tanstack/react-router'
import { guard } from '#/server/guard'
import { apiError } from '#/server/http'
import { fetchPublic, parsePublicUrl } from '#/server/net'

/**
 * Fetches an M3U playlist by link. Most playlist hosts do not allow
 * cross-origin reads, so the browser cannot fetch them itself.
 * Returns the playlist as plain text, capped in size and in time.
 */

const MAX_BYTES = 5 * 1024 * 1024
const MAX_DOWNLOAD_MS = 20_000

export const Route = createFileRoute('/api/playlist')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const refused = await guard(request, 'playlist', [
          { name: 'PLAYLIST_LIMITER', perVisitor: true },
        ])
        if (refused) return refused

        const target = parsePublicUrl(new URL(request.url).searchParams.get('url'))
        if (!target) {
          return apiError(400, 'bad_request', 'Expected ?url= with a public playlist address.')
        }

        const abort = new AbortController()
        request.signal.addEventListener('abort', () => abort.abort())
        const deadline = setTimeout(() => abort.abort(), MAX_DOWNLOAD_MS)
        try {
          const upstream = await fetchPublic(target, { signal: abort.signal })
          if (!upstream?.ok || !upstream.body) {
            await upstream?.body?.cancel()
            return apiError(502, 'upstream_unreachable', 'The playlist link did not respond.')
          }
          // A playlist is text. Refuse obvious media so nobody downloads a film
          // through us, but note that playlists themselves are often served
          // as "audio/x-mpegurl".
          const type = upstream.headers.get('content-type') ?? ''
          if (/^(audio|video|image)\//i.test(type) && !/mpegurl/i.test(type)) {
            await upstream.body.cancel()
            return apiError(415, 'unsupported_media', 'That link is a media file, not a playlist.')
          }

          // Read with a hard cap instead of trusting Content-Length.
          const reader = upstream.body.getReader()
          const chunks: Uint8Array[] = []
          let size = 0
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            size += value.byteLength
            if (size > MAX_BYTES) {
              await reader.cancel()
              return apiError(413, 'too_large', 'That playlist is larger than 5 MB.')
            }
            chunks.push(value)
          }

          return new Response(new Blob(chunks as BlobPart[]), {
            headers: {
              'content-type': 'text/plain; charset=utf-8',
              'cache-control': 'no-store',
              'x-content-type-options': 'nosniff',
            },
          })
        } catch {
          return apiError(502, 'upstream_unreachable', 'The playlist took too long to download.')
        } finally {
          clearTimeout(deadline)
        }
      },
    },
  },
})
