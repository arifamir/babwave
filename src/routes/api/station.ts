import { createFileRoute } from '@tanstack/react-router'
import { guard } from '#/server/guard'
import { apiError } from '#/server/http'

/**
 * One station by its Radio Browser id, for the embeddable player, which must
 * not download the whole catalogue to show a single station.
 */

const MIRRORS = ['de1', 'de2', 'fi1'].map((name) => `https://${name}.api.radio-browser.info`)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TIMEOUT_MS = 6_000

interface DirectoryStation {
  stationuuid: string
  name: string
  url_resolved: string
  countrycode: string
  state: string
  tags: string
  favicon: string
  hls: number
}

export const Route = createFileRoute('/api/station')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const refused = await guard(request, 'station', [{ name: 'STREAM_LIMITER', perVisitor: true }])
        if (refused) return refused

        const id = new URL(request.url).searchParams.get('id') ?? ''
        if (!UUID.test(id)) return apiError(400, 'bad_request', 'Expected ?id= with a station id.')

        for (const mirror of MIRRORS) {
          try {
            const res = await fetch(`${mirror}/json/stations/byuuid/${id.toLowerCase()}`, {
              headers: { 'user-agent': 'babwave/0.1' },
              signal: AbortSignal.timeout(TIMEOUT_MS),
            })
            if (!res.ok) continue
            const [found] = (await res.json()) as DirectoryStation[]
            if (!found?.url_resolved) {
              return apiError(404, 'no_result', 'That station is no longer listed.')
            }
            return Response.json(
              {
                id: found.stationuuid,
                name: found.name.trim().slice(0, 80),
                url: found.url_resolved,
                cc: found.countrycode,
                state: (found.state ?? '').trim(),
                tags: (found.tags ?? '').split(',').slice(0, 4).join(','),
                icon: /^https:\/\//i.test(found.favicon ?? '') ? found.favicon : '',
                hls: found.hls ? 1 : 0,
              },
              { headers: { 'cache-control': 'public, max-age=3600' } },
            )
          } catch {
            // Try the next mirror.
          }
        }
        return apiError(502, 'upstream_unreachable', 'The station directory did not respond.')
      },
    },
  },
})
