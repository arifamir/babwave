import { useQuery } from '@tanstack/react-query'
import type { MediaItem } from './types'

/**
 * The song a radio station says it is playing, or null. Asked of our server
 * every half minute while the station plays; many stations announce nothing.
 */
export function useNowPlaying(item: MediaItem | null, playing: boolean): string | null {
  const url = item?.kind === 'radio' && !item.hls ? item.urls[0] : null
  const { data } = useQuery({
    queryKey: ['nowplaying', url],
    enabled: playing && url !== null,
    refetchInterval: 30_000,
    staleTime: 20_000,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const res = await fetch(`/api/nowplaying?url=${encodeURIComponent(url ?? '')}`)
      if (!res.ok) return null
      const title = ((await res.json()) as { title: string | null }).title
      // A "title" that only repeats the station's name tells the listener nothing.
      return title && title.toLowerCase() !== item?.name.toLowerCase() ? title : null
    },
  })
  return playing ? (data ?? null) : null
}
