import { flagOf } from '#/lib/catalog'
import type { CountryGroup } from '#/lib/catalog'

/** Countries with how many stations or channels each has. */
export function CountryList({
  countries,
  onPick,
}: {
  countries: CountryGroup[]
  onPick: (country: CountryGroup) => void
}) {
  return (
    <ul className="h-full overflow-y-auto px-1.5 pb-2">
      {countries.map((country) => (
        <li key={country.cc}>
          <button type="button" className="country-row" onClick={() => onPick(country)}>
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="w-5 text-center" aria-hidden>
                {flagOf(country.cc)}
              </span>
              <span className="truncate">{country.name}</span>
            </span>
            <span className="readout">{country.count.toLocaleString('en')}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
