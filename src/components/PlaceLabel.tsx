import { countryName } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import type { MediaItem } from '#/lib/types'
import { useEffect, useState } from 'react'
import { localTime, useWeather } from '#/lib/weather'

/** Under the centre ring: where the tuned station is, and the weather there. */
export function PlaceLabel({ item }: { item: MediaItem }) {
  const { t, lang } = useI18n()
  const { data: weather } = useWeather(item)
  const country = countryName(item.cc, lang)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="place-label" aria-live="polite">
      <p className="font-display text-2xl leading-tight font-semibold">{item.region || country}</p>
      {item.region && <p className="text-sm opacity-80">{country}</p>}
      {weather && (
        <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm" title={t(weather.label)}>
          <weather.Icon className="size-4" aria-hidden />
          <span className="sr-only">{t(weather.label)},</span>
          {Math.round(weather.celsius)}°C
          <span className="opacity-60">·</span>
          <span title={t('Local time')}>{localTime(weather.utcOffset, now)}</span>
        </p>
      )}
    </div>
  )
}
