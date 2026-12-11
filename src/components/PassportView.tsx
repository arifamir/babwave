import { useMemo, useState } from 'react'
import { Share2 } from 'lucide-react'
import { flagOf } from '#/lib/catalog'
import type { CountryGroup } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'

interface PassportViewProps {
  /** ISO codes of the countries listened to so far. */
  visited: string[]
  /** Every country that has stations. */
  countries: CountryGroup[]
  onPick: (country: CountryGroup) => void
}

/** How much of the world you have listened to, and where to go next. */
export function PassportView({ visited, countries, onPick }: PassportViewProps) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const stamps = useMemo(() => {
    const known = new Map(countries.map((country) => [country.cc, country]))
    return visited.flatMap((cc) => known.get(cc) ?? []).reverse()
  }, [visited, countries])
  // Three places not heard yet, biggest first, so the suggestions are likely to play.
  const next = useMemo(() => {
    const seen = new Set(visited)
    return countries.filter((country) => !seen.has(country.cc)).slice(0, 40)
  }, [visited, countries])
  const suggestions = useMemo(
    () => [...next].sort(() => Math.random() - 0.5).slice(0, 3),
    // Reshuffle only when the passport gains a country.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [next.length],
  )

  const total = countries.length
  const share = () => {
    const text = t('I have listened to radio from {n} of {total} countries on Babwave.', {
      n: stamps.length,
      total,
    })
    void navigator.clipboard.writeText(`${text} ${window.location.origin}`).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  return (
    <div className="h-full overflow-y-auto px-3 pb-3">
      <p className="font-display text-4xl leading-none font-extrabold">
        {stamps.length}
        <span className="text-lg font-semibold text-muted-foreground"> / {total}</span>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{t('countries listened to')}</p>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={stamps.length}
      >
        <div className="h-full rounded-full bg-(--tuner)" style={{ width: `${total ? (100 * stamps.length) / total : 0}%` }} />
      </div>

      {stamps.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t('Every country you listen to earns a stamp here. Spin the globe to collect your first.')}
        </p>
      ) : (
        <>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {stamps.map((country) => (
              <li key={country.cc}>
                <button type="button" className="mood" onClick={() => onPick(country)} title={country.name}>
                  <span aria-hidden>{flagOf(country.cc)}</span> {country.name}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="readout mt-4 flex items-center gap-1.5 py-1" onClick={share}>
            <Share2 className="size-3.5" /> {copied ? t('Copied') : t('Copy my passport to share')}
          </button>
        </>
      )}

      {suggestions.length > 0 && (
        <>
          <p className="readout mt-5">{t('Not heard yet')}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {suggestions.map((country) => (
              <li key={country.cc}>
                <button type="button" className="mood" onClick={() => onPick(country)}>
                  <span aria-hidden>{flagOf(country.cc)}</span> {country.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
