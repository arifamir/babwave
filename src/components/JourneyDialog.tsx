import { useEffect, useMemo, useState } from 'react'
import { Route as RouteIcon, SkipForward, X } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '#/components/ui/dialog'
import { countryName, flagOf } from '#/lib/catalog'
import type { CountryGroup } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import type { MediaItem } from '#/lib/types'

interface JourneyDialogProps {
  open: boolean
  countries: CountryGroup[]
  /** Country to start from by default, e.g. where the current station is. */
  startAt: string | null
  /** Returns false when no route could be planned between the two. */
  onStart: (from: CountryGroup, to: CountryGroup) => boolean
  onClose: () => void
}

/** Choose two countries; the globe then flies between them, stopping to listen on the way. */
export function JourneyDialog({ open, countries, startAt, onStart, onClose }: JourneyDialogProps) {
  const { t } = useI18n()
  const sorted = useMemo(() => [...countries].sort((a, b) => a.name.localeCompare(b.name)), [countries])
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!open || !countries.length) return
    setFailed(false)
    const start = countries.find((c) => c.cc === startAt) ?? countries[0]
    setFrom(start.cc)
    // Suggest somewhere far away: a random pick from the larger countries.
    const far = countries.slice(0, 60).filter((c) => c.cc !== start.cc)
    setTo(far[Math.floor(Math.random() * far.length)]?.cc ?? '')
  }, [open, countries, startAt])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const a = countries.find((c) => c.cc === from)
    const b = countries.find((c) => c.cc === to)
    if (!a || !b || a.cc === b.cc) return setFailed(true)
    if (onStart(a, b)) onClose()
    else setFailed(true)
  }

  const select = (id: string, label: string, value: string, onChange: (cc: string) => void) => (
    <label htmlFor={id} className="block text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-sm"
      >
        {sorted.map((country) => (
          <option key={country.cc} value={country.cc} className="bg-(--ink)">
            {flagOf(country.cc)} {country.name}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Radio journey')}</DialogTitle>
          <DialogDescription>
            {t('Fly from one country to another and hear a station from each country on the way.')}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={submit}>
          {select('journey-from', t('From'), from, setFrom)}
          {select('journey-to', t('To'), to, setTo)}
          {failed && (
            <p className="text-sm text-(--warn)" role="alert">
              {t('Choose two different countries.')}
            </p>
          )}
          <Button type="submit">
            <RouteIcon className="size-4" /> {t('Start the journey')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export interface Journey {
  stops: MediaItem[]
  index: number
}

/** Shown while a journey runs: where it is, with skip and end. */
export function JourneyBanner({ journey, onSkip, onEnd }: { journey: Journey; onSkip: () => void; onEnd: () => void }) {
  const { t, lang } = useI18n()
  const { stops, index } = journey
  const first = stops[0]
  const last = stops[stops.length - 1]
  const here = stops[index]
  return (
    <div className="card overlay-card" role="status">
      <div className="min-w-0 flex-1">
        <p className="readout truncate">
          {countryName(first.cc, lang)} → {countryName(last.cc, lang)} · {index + 1}/{stops.length}
        </p>
        <p className="truncate text-sm font-semibold">
          <span aria-hidden>{flagOf(here.cc)}</span> {countryName(here.cc, lang)}
        </p>
      </div>
      {index < stops.length - 1 && (
        <button type="button" className="icon-btn" onClick={onSkip} aria-label={t('Next stop')} title={t('Next stop')}>
          <SkipForward className="size-4" />
        </button>
      )}
      <button type="button" className="icon-btn" onClick={onEnd} aria-label={t('End the journey')} title={t('End the journey')}>
        <X className="size-4" />
      </button>
    </div>
  )
}
