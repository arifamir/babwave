import { useState } from 'react'
import { Heart, Radio, Tv } from 'lucide-react'
import { placeOf } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import { cn } from '#/lib/utils'
import type { MediaItem } from '#/lib/types'

export function LevelBars({ moving }: { moving: boolean }) {
  return (
    <span className={cn('level-bars', moving && 'is-moving')} aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

export function MediaIcon({ item, className }: { item: MediaItem; className?: string }) {
  const [broken, setBroken] = useState(false)
  const Fallback = item.kind === 'tv' ? Tv : Radio
  return (
    <span className={cn('media-icon', className)}>
      {item.icon && !broken ? (
        <img
          src={item.icon}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        <Fallback className="size-4 opacity-60" />
      )}
    </span>
  )
}

interface MediaRowProps {
  item: MediaItem
  active: boolean
  playing: boolean
  saved: boolean
  onPlay: (item: MediaItem) => void
  onToggleSaved: (item: MediaItem) => void
  style?: React.CSSProperties
}

export function MediaRow({ item, active, playing, saved, onPlay, onToggleSaved, style }: MediaRowProps) {
  const { t, lang } = useI18n()
  const sub = [placeOf(item, lang), ...item.tags.slice(0, 2)].filter(Boolean).join(' · ')
  return (
    <li className={cn('media-row', active && 'is-active')} style={style}>
      <button type="button" className="media-row-main" onClick={() => onPlay(item)}>
        <MediaIcon item={item} />
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-medium">{item.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
        {active && <LevelBars moving={playing} />}
      </button>
      <button
        type="button"
        className={cn('icon-btn', saved && 'text-(--tuner)')}
        onClick={() => onToggleSaved(item)}
        aria-label={saved ? t('Remove {name} from saved', { name: item.name }) : t('Save {name}', { name: item.name })}
        aria-pressed={saved}
      >
        <Heart className="size-4" fill={saved ? 'currentColor' : 'none'} />
      </button>
    </li>
  )
}
