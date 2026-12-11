import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Pause, Play } from 'lucide-react'
import { LevelBars, MediaIcon } from '#/components/MediaRow'
import { placeOf, stationToItem } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import { usePlayer } from '#/lib/player'
import type { MediaItem } from '#/lib/types'

/**
 * A one-station player for other websites to put in an iframe:
 * `<iframe src="https://…/embed/<station id>">`. It loads that one station
 * from the server instead of the whole catalogue.
 */
export const Route = createFileRoute('/embed/$id')({
  // Unlike every other page, this one exists to be framed.
  headers: () => ({ 'Content-Security-Policy': 'frame-ancestors *' }),
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: Embed,
})

interface StationAnswer {
  id: string
  name: string
  url: string
  cc: string
  state: string
  tags: string
  icon: string
  hls: 0 | 1
}

async function fetchStation(id: string): Promise<MediaItem> {
  const res = await fetch(`/api/station?id=${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error('station unavailable')
  const s = (await res.json()) as StationAnswer
  return stationToItem([s.id, s.name, s.url, s.cc, s.state, s.tags, s.icon, 0, 0, '', 0, s.hls, 0])
}

function Embed() {
  const { id } = Route.useParams()
  const { t, lang } = useI18n()
  const player = usePlayer()
  const { data: item, isError } = useQuery({
    queryKey: ['station', id],
    queryFn: () => fetchStation(id),
    staleTime: Infinity,
    retry: false,
  })

  const mine = item && player.item?.id === item.id
  const status = mine ? player.status : 'idle'
  const active = status === 'playing' || status === 'loading'
  const press = () => {
    if (!item) return
    if (mine) player.toggle()
    else player.play(item, [item])
  }

  return (
    <main className="embed">
      <button
        type="button"
        className="play-btn"
        onClick={press}
        disabled={!item}
        aria-label={active ? t('Stop') : t('Play')}
      >
        {status === 'loading' ? (
          <Loader2 className="size-5 animate-spin" />
        ) : active ? (
          <Pause className="size-5" fill="currentColor" />
        ) : (
          <Play className="size-5 translate-x-px" fill="currentColor" />
        )}
      </button>
      {item && <MediaIcon item={item} />}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="truncate">
            {item ? item.name : isError ? t('This station is no longer listed.') : t('Loading…')}
          </span>
          {active && <LevelBars moving={status === 'playing'} />}
        </p>
        <p className="truncate text-xs text-muted-foreground" aria-live="polite">
          {status === 'error'
            ? t('Not answering right now')
            : status === 'loading'
              ? t('Tuning in…')
              : item
                ? placeOf(item, lang)
                : ''}
        </p>
      </div>
      <a
        className="wordmark text-base"
        href={`/?c=${encodeURIComponent(id)}`}
        target="_blank"
        rel="noreferrer"
        aria-label={t('Open on Babwave')}
        title={t('Open on Babwave')}
      >
        bab<span>wave</span>
      </a>
    </main>
  )
}
