import { Airplay, Cast } from 'lucide-react'
import { castItem, castSupported, stopCasting, useCasting } from '#/lib/cast'
import { useI18n } from '#/lib/i18n'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'

interface CastButtonProps {
  item: MediaItem
  /** Silences this device once the TV or speaker has taken over. */
  pause: () => void
  /** Opens Safari's AirPlay picker; null where there is no device to offer. */
  airplay: (() => void) | null
  className?: string
  onError?: (message: string) => void
}

/**
 * Sends what is playing to a TV or speaker: Google Cast in Chromium
 * browsers, AirPlay in Safari. Renders nothing where neither exists.
 */
export function CastButton({ item, pause, airplay, className, onError }: CastButtonProps) {
  const { t } = useI18n()
  const casting = useCasting()

  if (castSupported()) {
    const cast = () => {
      if (casting) return stopCasting()
      castItem(item)
        .then(pause)
        .catch((error: unknown) => {
          // Closing the device picker is not a failure.
          if (error !== 'cancel') onError?.(t('Could not connect to a Cast device'))
        })
    }
    return (
      <button
        type="button"
        className={cn('icon-btn', casting && 'text-(--tuner)', className)}
        onClick={cast}
        aria-pressed={casting}
        aria-label={casting ? t('Stop casting') : t('Play on a TV or speaker')}
        title={casting ? t('Stop casting') : t('Play on a TV or speaker')}
      >
        <Cast className="size-4" />
      </button>
    )
  }

  if (!airplay) return null
  return (
    <button
      type="button"
      className={cn('icon-btn', className)}
      onClick={airplay}
      aria-label={t('Play on a TV or speaker')}
      title={t('Play on a TV or speaker')}
    >
      <Airplay className="size-4" />
    </button>
  )
}
