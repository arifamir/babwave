import { useEffect, useState } from 'react'
import { placeOf } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import { usePlayer } from '#/lib/player'
import { LevelBars } from './MediaRow'

/**
 * Ambient mode: the controls step aside and the globe turns on its own,
 * with a clock and what is playing. Any tap or key brings everything back.
 */
export function AmbientOverlay({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n()
  const { item, status } = usePlayer()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    window.addEventListener('keydown', onClose)
    return () => window.removeEventListener('keydown', onClose)
  }, [onClose])

  return (
    <button type="button" className="ambient" onClick={onClose} aria-label={t('Leave ambient mode')}>
      <span className="font-display text-[clamp(3rem,10vw,7rem)] leading-none font-extrabold tabular-nums">
        {now.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}
      </span>
      {item && (
        <span className="mt-4 flex items-center gap-3 text-lg">
          <LevelBars moving={status === 'playing'} />
          <span>
            <span className="font-semibold">{item.name}</span>
            <span className="opacity-70"> · {placeOf(item, lang)}</span>
          </span>
        </span>
      )}
      <span className="readout mt-6 text-white/60">{t('Tap anywhere to bring the controls back')}</span>
    </button>
  )
}
