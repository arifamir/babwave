import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useI18n } from '#/lib/i18n'
import { languageCounts, languageLabel } from '#/lib/languages'
import { AiBusyError, AiUnavailableError, GENRES, MOODS, applyPlan, requestPlan } from '#/lib/picks'
import type { PickPlan } from '#/lib/picks'
import type { MediaItem, MediaKind } from '#/lib/types'
import { cn } from '#/lib/utils'
import { VirtualRows } from './VirtualRows'

interface AiPicksProps {
  mode: MediaKind
  catalog: MediaItem[]
  /** The list being shown, or null for the picker. Owned by the page so other screens can open one. */
  plan: PickPlan | null
  onPlan: (plan: PickPlan | null) => void
  activeId: string | null
  playing: boolean
  isSaved: (id: string) => boolean
  onPlay: (item: MediaItem, queue: MediaItem[]) => void
  onToggleSaved: (item: MediaItem) => void
}

/** Languages shown before "More" is pressed. */
const LANGUAGES_SHOWN = 14

/**
 * Describe what you feel like and get a list. With an AI provider configured
 * on the server the sentence is interpreted by a model; the mood buttons work
 * without one.
 */
export function AiPicks({ mode, catalog, plan, onPlan: setPlan, onPlay, ...row }: AiPicksProps) {
  const { t, lang } = useI18n()
  const [query, setQuery] = useState('')
  // A chosen language narrows whichever mood or genre is picked next.
  const [language, setLanguage] = useState<string | null>(null)
  const [allLanguages, setAllLanguages] = useState(false)
  const languages = useMemo(() => languageCounts(catalog), [catalog])
  const chosen = languages.find((entry) => entry.name === language) ?? null
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const results = useMemo(() => {
    if (!plan) return []
    // "Everything in French" is a long list; a mood is a short one.
    const wholeLanguage = plan.languages?.length && !plan.tags.length && !plan.keywords.length
    return applyPlan(catalog, plan, wholeLanguage ? 1000 : 200)
  }, [catalog, plan])

  const pick = (preset: PickPlan) =>
    setPlan(
      chosen
        ? { ...preset, title: `${t(preset.title)} · ${languageLabel(chosen.name, lang)}`, languages: [chosen.name] }
        : preset,
    )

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
        {plan.languages?.length ? (
          <p className="text-xs text-muted-foreground">
            {t('Only stations that state their language are included.')}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {results.length
            ? [
                ...plan.tags.slice(0, 5),
                ...plan.countries,
                ...(plan.tags.length ? [] : (plan.languages ?? []).map((name) => languageLabel(name, lang))),
              ].join(' · ')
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

      {languages.length > 0 && (
        <section aria-labelledby="pick-language">
          <p id="pick-language" className="readout mt-5">
            {t('Language')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(allLanguages ? languages : languages.slice(0, LANGUAGES_SHOWN)).map((entry) => (
              <button
                key={entry.name}
                type="button"
                className={cn('mood', entry.name === language && 'is-on')}
                aria-pressed={entry.name === language}
                onClick={() => setLanguage(entry.name === language ? null : entry.name)}
              >
                {languageLabel(entry.name, lang)}
              </button>
            ))}
            {languages.length > LANGUAGES_SHOWN && (
              <button
                type="button"
                className="mood text-muted-foreground"
                aria-expanded={allLanguages}
                onClick={() => setAllLanguages((open) => !open)}
              >
                {allLanguages ? t('Fewer') : `${t('More')} +${languages.length - LANGUAGES_SHOWN}`}
              </button>
            )}
          </div>
          {chosen ? (
            <button
              type="button"
              className="mt-2.5 flex items-center gap-1.5 text-sm text-(--tuner)"
              onClick={() =>
                setPlan({
                  title: languageLabel(chosen.name, lang),
                  tags: [],
                  countries: [],
                  keywords: [],
                  languages: [chosen.name],
                })
              }
            >
              {t('All stations in this language')} · {chosen.count.toLocaleString(lang)}
              <ArrowRight className="size-3.5" />
            </button>
          ) : (
            <p className="mt-2.5 text-xs text-muted-foreground">
              {t('Pick a language to narrow the moods and genres below.')}
            </p>
          )}
        </section>
      )}

      <p className="readout mt-5">{t('Mood')}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {MOODS.map((preset) => (
          <button key={preset.title} type="button" className="mood" onClick={() => pick(preset)}>
            {t(preset.title)}
          </button>
        ))}
      </div>

      <p className="readout mt-5">{t('Genre')}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {GENRES.map((preset) => (
          <button key={preset.title} type="button" className="mood" onClick={() => pick(preset)}>
            {t(preset.title)}
          </button>
        ))}
      </div>
    </div>
  )
}
