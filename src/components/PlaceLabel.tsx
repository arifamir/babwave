import { countryName } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import type { MediaItem } from '#/lib/types'
import { useWeather } from '#/lib/weather'

/** Under the centre ring: where the tuned station is, and the weather there. */
export function PlaceLabel({ item }: { item: MediaItem }) {
  const { t, lang } = useI18n()
  const { data: weather } = useWeather(item)
  const country = countryName(item.cc, lang)

  return (
    <div className="place-label" aria-live="polite">
      <p className="font-display text-2xl leading-tight font-semibold">{item.region || country}</p>
      {item.region && <p className="text-sm opacity-80">{country}</p>}
      {weather && (
        <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm" title={t(weather.label)}>
          <weather.Icon className="size-4" aria-hidden />
          <span className="sr-only">{t(weather.label)},</span>
          {Math.round(weather.celsius)}°C
        </p>
      )}
    </div>
  )
}
