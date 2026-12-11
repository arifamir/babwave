import { Search, X } from 'lucide-react'
import { Input } from '#/components/ui/input'
import { useI18n } from '#/lib/i18n'
import type { MediaKind } from '#/lib/types'
import { cn } from '#/lib/utils'

export type PanelTab =
  | 'here'
  | 'popular'
  | 'live'
  | 'countries'
  | 'all'
  | 'saved'
  | 'recent'
  | 'passport'
  | 'mine'
  | 'playlists'
  | 'shared'
  | 'ai'

export type PanelSection = 'explore' | 'library' | 'ai'

export const SECTION_OF: Record<PanelTab, PanelSection> = {
  here: 'explore',
  popular: 'explore',
  live: 'explore',
  countries: 'explore',
  all: 'explore',
  saved: 'library',
  recent: 'library',
  passport: 'library',
  mine: 'library',
  playlists: 'library',
  shared: 'library',
  ai: 'ai',
}

interface StationPanelProps {
  mode: MediaKind
  tab: PanelTab
  onTab: (tab: PanelTab) => void
  /** The tabs to offer, with their labels, grouped by section. */
  tabs: { id: PanelTab; label: string }[]
  onSection: (section: PanelSection) => void
  query: string
  onQuery: (query: string) => void
  /** A line under the list, e.g. the catalogue size. */
  footer: string | null
  children: React.ReactNode
  className?: string
}

/**
 * The browsing panel's frame: search, three sections (Explore, Library, AI),
 * the tabs of the current section, and whatever list the page puts inside.
 */
export function StationPanel(props: StationPanelProps) {
  const { t } = useI18n()
  const { mode, tab, query } = props
  const section = SECTION_OF[tab]
  const searching = query.trim().length > 0
  const sectionTabs = props.tabs.filter((entry) => SECTION_OF[entry.id] === section)

  const sections: { id: PanelSection; label: string }[] = [
    { id: 'explore', label: t('Explore') },
    { id: 'library', label: t('Library') },
    { id: 'ai', label: t('AI picks') },
  ]

  return (
    <section
      className={cn('panel flex-col', props.className)}
      aria-label={mode === 'tv' ? t('Browse channels') : t('Browse stations')}
    >
      <div className="relative p-3 pb-2">
        <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(event) => props.onQuery(event.target.value)}
          placeholder={
            mode === 'tv' ? t('Search channels or countries') : t('Search stations, cities, genres')
          }
          aria-label={t('Search')}
          className="h-10 rounded-full border-white/10 bg-white/5 pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            className="icon-btn absolute top-1/2 right-4 -translate-y-1/2"
            onClick={() => props.onQuery('')}
            aria-label={t('Clear search')}
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {!searching && (
        <>
          <div className="segments mx-3" role="tablist" aria-label={t('Sections')}>
            {sections.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={section === id}
                className={cn(section === id && 'is-selected')}
                onClick={() => props.onSection(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {sectionTabs.length > 1 && (
            <div className="tab-strip mt-2" role="tablist" aria-label={t('Lists')}>
              {sectionTabs.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={cn('tab', tab === id && 'is-selected')}
                  onClick={() => props.onTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-1 min-h-0 flex-1">{props.children}</div>

      {props.footer && (
        <p className="readout border-t border-white/10 px-4 py-2">{props.footer}</p>
      )}
    </section>
  )
}

/** A short message filling an otherwise empty list. */
export function PanelNote({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="px-4 py-6 text-sm text-muted-foreground">
      <p>{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
