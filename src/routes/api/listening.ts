import { createFileRoute } from '@tanstack/react-router'
import { guard } from '#/server/guard'
import { apiError } from '#/server/http'

/**
 * "Listening now": each open tab checks in about once a minute with what it
 * is playing, and gets back how many other people are on which stations.
 * Without the Durable Object (another host, a unit test) it answers with
 * nobody, and the app simply shows no one.
 */

const SESSION = /^[a-z0-9]{12,32}$/
const STATION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface ListenersStub {
  beat: (session: string, station: string | null) => Promise<Record<string, number>>
}
interface ListenersNamespace {
  idFromName: (name: string) => unknown
  get: (id: unknown) => ListenersStub
}

async function listeners(): Promise<ListenersStub | null> {
  try {
    const { env } = await import('cloudflare:workers')
    const namespace = env.LISTENERS as ListenersNamespace | undefined
    return namespace ? namespace.get(namespace.idFromName('everyone')) : null
  } catch {
    return null
  }
}

export const Route = createFileRoute('/api/listening')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const refused = await guard(request, 'listening', [{ name: 'STREAM_LIMITER', perVisitor: true }])
        if (refused) return refused

        const body = (await request.json().catch(() => null)) as { session?: unknown; station?: unknown } | null
        const session = typeof body?.session === 'string' && SESSION.test(body.session) ? body.session : null
        if (!session) return apiError(400, 'bad_request', 'Expected a session id.')
        const station = typeof body?.station === 'string' && STATION.test(body.station) ? body.station.toLowerCase() : null

        let counts: Record<string, number> = {}
        try {
          counts = (await (await listeners())?.beat(session, station)) ?? {}
        } catch {
          // The counter is a nicety; when it is unavailable, show nobody.
        }
        return Response.json({ counts }, { headers: { 'cache-control': 'no-store' } })
      },
    },
  },
})
