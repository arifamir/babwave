import { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { placeOf } from '#/lib/catalog'
import { useI18n } from '#/lib/i18n'
import type { MediaItem } from '#/lib/types'

export const GUESS_ROUNDS = 5
export const GUESS_MAX = GUESS_ROUNDS * 5000

export interface GuessState {
  /** 1-based round number. */
  round: number
  /** Points from earlier rounds plus this one, once guessed. */
  score: number
  target: MediaItem
  /** Set once the player has tapped the globe this round. */
  result: { km: number; points: number } | null
}

interface GuessGameProps {
  game: GuessState
  best: number
  onNext: () => void
  onAgain: () => void
  onEnd: () => void
}

/** The card for "Guess where": instructions, then the answer and the score. */
export function GuessGame({ game, best, onNext, onAgain, onEnd }: GuessGameProps) {
  const { t, lang } = useI18n()
  const [copied, setCopied] = useState(false)
  const { round, score, target, result } = game
  const finished = result !== null && round === GUESS_ROUNDS
  const number = (n: number) => n.toLocaleString(lang)

  const share = () => {
    const text = t('I scored {score} of {max} guessing where radio stations are on Babwave.', {
      score: number(score),
      max: number(GUESS_MAX),
    })
    void navigator.clipboard.writeText(`${text} ${window.location.origin}`).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  return (
    <div className="card overlay-card items-start" role="status" aria-live="polite">
      <div className="min-w-0 flex-1">
        <p className="readout">
          {t('Round {n} of {total}', { n: round, total: GUESS_ROUNDS })} · {t('Score')} {number(score)}
        </p>
        {!result ? (
          <p className="mt-1 text-sm font-semibold">{t('Listen, then tap the globe where you think this station is.')}</p>
        ) : (
          <>
            <p className="mt-1 truncate text-sm font-semibold">{target.name}</p>
            <p className="truncate text-sm text-muted-foreground">{placeOf(target, lang)}</p>
            <p className="mt-1 text-sm">
              {t('{km} km away', { km: number(Math.round(result.km)) })} ·{' '}
              <span className="font-semibold text-(--tuner)">+{number(result.points)}</span>
            </p>
            {finished && (
              <p className="mt-2 font-display text-lg font-semibold">
                {t('Final score: {score} of {max}', { score: number(score), max: number(GUESS_MAX) })}
                <span className="block text-xs font-normal text-muted-foreground">
                  {t('Your best: {score}', { score: number(Math.max(best, score)) })}
                </span>
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap gap-2">
              {finished ? (
                <>
                  <Button size="sm" onClick={onAgain}>
                    {t('Play again')}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={share}>
                    {copied ? t('Copied') : t('Copy my score')}
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={onNext}>
                  {t('Next round')}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
      <button type="button" className="icon-btn" onClick={onEnd} aria-label={t('End the game')} title={t('End the game')}>
        <X className="size-4" />
      </button>
    </div>
  )
}
