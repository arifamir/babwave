import { useMemo, useState } from 'react'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useI18n } from '#/lib/i18n'
import { AiBusyError, AiUnavailableError, PRESETS, applyPlan, requestPlan } from '#/lib/picks'
import type { PickPlan } from '#/lib/picks'
import type { MediaItem, MediaKind } from '#/lib/types'
import { VirtualRows } from './VirtualRows'

interface AiPicksProps {
  mode: MediaKind
  catalog: MediaItem[]
  activeId: string | null
  playing: boolean
  isSaved: (id: string) => boolean
  onPlay: (item: MediaItem, queue: MediaItem[]) => void
  onToggleSaved: (item: MediaItem) => void
}

/**
 * Describe what you feel like and get a list. With an AI provider configured
 * on the server the sentence is interpreted by a model; the mood buttons work
 * without one.
 */
export function AiPicks({ mode, catalog, onPlay, ...row }: AiPicksProps) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [plan, setPlan] = useState<PickPlan | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const results = useMemo(() => (plan ? applyPlan(catalog, plan) : []), [catalog, plan])

  const ask = async (event: React.FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text || busy) return
    setBusy(true)
    setNote(null)
    try {
      setPlan(await requestPlan(text, mode))
    } catch (error) {
      setNote(
        error instanceof AiUnavailableError
          ? t('AI picks is not set up on this server yet. The moods below work without it.')
          : error instanceof AiBusyError
            ? t('Too many requests. Wait a minute and try again.')
            : t('The AI service did not answer. Try again in a moment.'),
      )
    } finally {
      setBusy(false)
    }
  }

  if (plan) {
    const header = (
      <div className="px-3 pt-1 pb-2">
        <button type="button" className="readout flex items-center gap-1.5 py-1" onClick={() => setPlan(null)}>
          <ArrowLeft className="size-3.5" /> {t('New pick')}
        </button>
        <p className="mt-1 font-display text-lg font-semibold">{t(plan.title)}</p>
        <p className="text-xs text-muted-foreground">
          {results.length
            ? [...plan.tags.slice(0, 5), ...plan.countries].join(' · ')
            : t('Nothing in the directory matches that. Try describing it differently.')}
        </p>
      </div>
    )
    return (
      <VirtualRows
        items={results}
        header={header}
        onPlay={(item) => onPlay(item, results)}
        {...row}
      />
    )
  }

  return (
    <div className="h-full overflow-y-auto px-3 pb-3">
      <form className="pt-1" onSubmit={ask}>
        <label htmlFor="ai-query" className="text-sm text-muted-foreground">
          {t('Say what you are in the mood for.')}
        </label>
        <div className="mt-2 flex gap-2">
          <Input
            id="ai-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={300}
            placeholder={t('Mellow music from Brazil for a rainy evening')}
            className="h-9 border-white/10 bg-white/5"
          />
          <Button type="submit" size="sm" className="h-9" disabled={busy || !query.trim()}>
            <Sparkles className="size-4" /> {busy ? t('Thinking…') : t('Pick')}
          </Button>
        </div>
        {note && (
          <p className="mt-2 text-sm text-(--warn)" role="status">
            {note}
          </p>
        )}
      </form>

      <p className="readout mt-5">{t('Or start from a mood')}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => (
          <button key={preset.title} type="button" className="mood" onClick={() => setPlan(preset)}>
            {t(preset.title)}
          </button>
        ))}
      </div>
    </div>
  )
}
