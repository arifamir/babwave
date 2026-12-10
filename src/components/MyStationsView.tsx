import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useI18n } from '#/lib/i18n'
import { useMyStations } from '#/lib/stores'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'
import { LevelBars, MediaIcon } from './MediaRow'

interface MyStationsViewProps {
  activeId: string | null
  playing: boolean
  onPlay: (item: MediaItem, queue: MediaItem[]) => void
}

/** Stations the visitor adds by hand: a name and a stream address. */
export function MyStationsView({ activeId, playing, onPlay }: MyStationsViewProps) {
  const { t } = useI18n()
  const { stations, add, remove } = useMyStations()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !/^https?:\/\/\S+$/i.test(url.trim())) return
    add(name, url.trim())
    setName('')
    setUrl('')
  }

  return (
    <div className="h-full overflow-y-auto px-3 pb-2">
      <form className="space-y-2 pt-1 pb-3" onSubmit={submit}>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('Station name')}
          aria-label={t('Station name')}
          required
          className="h-9 border-white/10 bg-white/5"
        />
        <div className="flex gap-2">
          <Input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder={t('Stream address (https://…)')}
            aria-label={t('Stream address')}
            required
            className="h-9 border-white/10 bg-white/5"
          />
          <Button type="submit" size="sm" className="h-9">
            {t('Add')}
          </Button>
        </div>
      </form>

      {stations.length === 0 ? (
        <p className="pb-4 text-sm text-muted-foreground">
          {t('Know a station that is not on the globe? Add its stream address and it stays in this browser.')}
        </p>
      ) : (
        <ul className="-mx-1.5">
          {stations.map((item) => (
            <li key={item.id} className={cn('media-row', item.id === activeId && 'is-active')}>
              <button type="button" className="media-row-main" onClick={() => onPlay(item, stations)}>
                <MediaIcon item={item} />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.urls[0]}</span>
                </span>
                {item.id === activeId && <LevelBars moving={playing} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => remove(item.id)}
                aria-label={t('Delete {name}', { name: item.name })}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
