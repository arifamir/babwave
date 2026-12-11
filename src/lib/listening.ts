import { useQuery } from '@tanstack/react-query'
import type { MediaItem } from './types'

/** A random id for this tab, so the server can tell listeners apart without knowing who they are. */
let session: string | null = null
function sessionId(): string {
  session ??= Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('')
  return session
}

/**
 * How many other people are listening to which stations right now, by station
 * id. Checks in about once a minute while the tab is visible, saying what
 * this tab is playing.
 */
export function useListeningNow(item: MediaItem | null, playing: boolean): Record<string, number> {
  const station = playing && item?.kind === 'radio' && !item.nowhere ? item.id : null
  const { data } = useQuery({
    queryKey: ['listening', station],
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<Record<string, number>> => {
      const res = await fetch('/api/listening', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ session: sessionId(), station }),
      })
      if (!res.ok) return {}
      return ((await res.json()) as { counts: Record<string, number> }).counts
    },
  })
  return data ?? NOBODY
}

const NOBODY: Record<string, number> = {}
