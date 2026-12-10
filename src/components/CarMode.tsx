import { useEffect } from 'react'
import { Heart, Loader2, Pause, Play, SkipBack, SkipForward, X } from 'lucide-react'
import { placeOf } from '#/lib/catalog'
import { useFavorites } from '#/lib/favorites'
import { useI18n } from '#/lib/i18n'
import { usePlayer } from '#/lib/player'
import { cn } from '#/lib/utils'

/**
 * A full-screen player for the dashboard: nothing to read but the station,
 * and buttons large enough to hit without looking.
 */
export function CarMode({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n()
  const { item, status, toggle, next, previous, hasNext } = usePlayer()
  const { isSaved, toggle: toggleSaved } = useFavorites()

  // Keep the screen awake while driving, where the browser allows it.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const acquire = () => {
      if (document.visibilityState !== 'visible') return
      void navigator.wakeLock
        ?.request('screen')
        .then((sentinel) => {
          lock = sentinel
        })
        .catch(() => {})
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const active = status === 'playing' || status === 'loading'
  const saved = item ? isSaved(item.id) : false

  return (
    <div className="car-mode" role="dialog" aria-modal aria-label={t('Car mode')}>
      <div className="flex items-center justify-between">
        <p className="readout">{t('Car mode')}</p>
        <button type="button" className="car-btn size-16" onClick={onClose} aria-label={t('Leave car mode')}>
          <X className="size-8" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center text-center">
        {item ? (
          <>
            <p className="line-clamp-3 font-display text-[clamp(2.25rem,8vw,5rem)] leading-[1.05] font-extrabold text-balance">
              {item.name}
            </p>
            <p
              className={cn(
                'mt-4 text-[clamp(1.125rem,3vw,1.75rem)]',
                status === 'error' ? 'text-(--warn)' : 'text-muted-foreground',
              )}
              aria-live="polite"
            >
              {status === 'error'
                ? t('Not answering right now')
                : status === 'loading'
                  ? t('Tuning in…')
                  : placeOf(item, lang)}
            </p>
          </>
        ) : (
          <p className="text-2xl text-muted-foreground">
            {t('Pick a station before you set off, then come back here.')}
          </p>
        )}
      </div>

      <div className="flex items-center justify-center gap-[clamp(1rem,5vw,3rem)]">
        <button
          type="button"
          className="car-btn size-[clamp(4.5rem,16vw,7rem)]"
          onClick={previous}
          disabled={!hasNext}
          aria-label={t('Previous station')}
        >
          <SkipBack className="size-1/2" />
        </button>
        <button
          type="button"
          className="car-btn is-primary size-[clamp(7rem,26vw,11rem)]"
          onClick={toggle}
          disabled={!item}
          aria-label={active ? t('Stop') : t('Play')}
        >
          {status === 'loading' ? (
            <Loader2 className="size-1/2 animate-spin" />
          ) : active ? (
            <Pause className="size-1/2" fill="currentColor" />
          ) : (
            <Play className="size-1/2 translate-x-[4%]" fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          className="car-btn size-[clamp(4.5rem,16vw,7rem)]"
          onClick={next}
          disabled={!hasNext}
          aria-label={t('Next station')}
        >
          <SkipForward className="size-1/2" />
        </button>
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          className={cn('car-btn h-16 gap-3 px-8 text-lg', saved && 'text-(--tuner)')}
          onClick={() => item && toggleSaved(item)}
          disabled={!item}
          aria-pressed={saved}
        >
          <Heart className="size-6" fill={saved ? 'currentColor' : 'none'} />
          {saved ? t('Saved') : t('Save')}
        </button>
      </div>
    </div>
  )
}
