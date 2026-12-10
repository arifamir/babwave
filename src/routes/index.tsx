import { Suspense, lazy, useCallback, useDeferredValue, useMemo, useRef, useState } from 'react'
import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Link2 } from 'lucide-react'
import { AiPicks } from '#/components/AiPicks'
import { AmbientOverlay } from '#/components/AmbientOverlay'
import { CarMode } from '#/components/CarMode'
import { CountryList } from '#/components/CountryList'
import { MyStationsView } from '#/components/MyStationsView'
import { PlaceLabel } from '#/components/PlaceLabel'
import { PlayerBar } from '#/components/PlayerBar'
import { PlaylistsView } from '#/components/PlaylistsView'
import { PostcardDialog } from '#/components/PostcardDialog'
import { PanelNote, SECTION_OF, StationPanel } from '#/components/StationPanel'
import type { PanelSection, PanelTab } from '#/components/StationPanel'
import { TopBar } from '#/components/TopBar'
import { VirtualRows } from '#/components/VirtualRows'
import type { GlobeApi, GlobePoint, LngLat } from '#/components/Globe'
import {
  countryCentroids,
  countryName,
  fetchChannels,
  fetchStations,
  groupByCountry,
  search,
  sortByName,
} from '#/lib/catalog'
import type { CountryGroup } from '#/lib/catalog'
import { useFavorites } from '#/lib/favorites'
import { useI18n } from '#/lib/i18n'
import { usePlayer } from '#/lib/player'
import { useHidden } from '#/lib/stores'
import type { MediaItem, MediaKind } from '#/lib/types'
import { useRainTiles } from '#/lib/weather'
import { cn } from '#/lib/utils'

const Globe = lazy(() => import('#/components/Globe'))

/** `?c=id,id,…&n=Name` opens a collection someone shared. */
interface HomeSearch {
  c?: string
  n?: string
}

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearch => ({
    c: typeof search.c === 'string' ? search.c.slice(0, 2000) : undefined,
    n: typeof search.n === 'string' ? search.n.slice(0, 60) : undefined,
  }),
  component: Home,
})

const POPULAR_COUNT = 100
const MAX_SHARED = 40
const NO_ITEMS: MediaItem[] = []
const FIRST_TAB: Record<MediaKind, Record<PanelSection, PanelTab>> = {
  radio: { explore: 'popular', library: 'saved', ai: 'ai' },
  tv: { explore: 'countries', library: 'saved', ai: 'ai' },
}

function Home() {
  const { t, lang } = useI18n()
  const player = usePlayer()
  const { play, locked, item: nowPlaying } = player
  const { saved, isSaved, toggle: toggleSaved } = useFavorites()
  const { hidden, hide, restoreAll } = useHidden()
  const shared = Route.useSearch()

  const [mode, setMode] = useState<MediaKind>('radio')
  const [tab, setTab] = useState<PanelTab>(shared.c ? 'shared' : 'popular')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [pickedIds, setPickedIds] = useState<string[]>([])
  const [country, setCountry] = useState<string | null>(null)
  const [alphabetical, setAlphabetical] = useState(false)
  const [focus, setFocus] = useState<LngLat | null>(null)
  /** The station the centre ring is on; cleared as soon as the visitor moves the globe. */
  const [ringId, setRingId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [rain, setRain] = useState(false)
  const [ambient, setAmbient] = useState(false)
  const [car, setCar] = useState(false)
  const [postcard, setPostcard] = useState<MediaItem | null>(null)
  const [copied, setCopied] = useState(false)
  const globeApi = useRef<GlobeApi | null>(null)

  const stationsQuery = useQuery({ queryKey: ['stations'], queryFn: fetchStations, staleTime: Infinity })
  const allStations = stationsQuery.data ?? NO_ITEMS
  const stations = useMemo(
    () => (hidden.size ? allStations.filter((s) => !hidden.has(s.id)) : allStations),
    [allStations, hidden],
  )
  const stationsById = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations])
  const centroids = useMemo(() => countryCentroids(allStations), [allStations])

  const channelsQuery = useQuery({
    queryKey: ['tv'],
    queryFn: () => fetchChannels(centroids),
    enabled: (mode === 'tv' || !!shared.c) && allStations.length > 0,
    staleTime: Infinity,
  })
  const allChannels = channelsQuery.data ?? NO_ITEMS
  const channels = useMemo(
    () => (hidden.size ? allChannels.filter((c) => !hidden.has(c.id)) : allChannels),
    [allChannels, hidden],
  )

  const catalog = mode === 'tv' ? channels : stations
  const activeQuery = mode === 'tv' ? channelsQuery : stationsQuery
  const tvCountries = useMemo(() => groupByCountry(channels, centroids, lang), [channels, centroids, lang])
  const radioCountries = useMemo(() => groupByCountry(stations, centroids, lang), [stations, centroids, lang])
  const countries = mode === 'tv' ? tvCountries : radioCountries
  // A switched-off query still returns its cached answer, so gate it here.
  const rainQuery = useRainTiles(rain)
  const rainTiles = rain ? (rainQuery.data ?? null) : null

  const points = useMemo<GlobePoint[]>(
    () =>
      mode === 'tv'
        ? tvCountries.map((c) => ({ id: c.cc, lat: c.lat, lng: c.lng, weight: c.count }))
        : stations,
    [mode, tvCountries, stations],
  )

  const picked = useMemo(
    () => pickedIds.flatMap((id) => stationsById.get(id) ?? []),
    [pickedIds, stationsById],
  )
  const sharedItems = useMemo(() => {
    if (!shared.c) return NO_ITEMS
    const byId = new Map([...allStations, ...allChannels].map((item) => [item.id, item]))
    return shared.c.split(',').slice(0, MAX_SHARED).flatMap((id) => byId.get(id) ?? [])
  }, [shared.c, allStations, allChannels])

  const searching = deferredQuery.trim().length > 0
  const rows = useMemo(() => {
    if (searching) return search(catalog, deferredQuery)
    switch (tab) {
      case 'here':
        if (country) return catalog.filter((item) => item.cc === country)
        return mode === 'radio' ? picked : NO_ITEMS
      case 'popular':
        return stations.slice(0, POPULAR_COUNT)
      case 'all':
        return alphabetical ? sortByName(catalog) : catalog
      case 'saved':
        return saved.filter((item) => item.kind === mode)
      case 'shared':
        return sharedItems
      default:
        return NO_ITEMS
    }
  }, [searching, catalog, deferredQuery, tab, country, mode, picked, stations, alphabetical, saved, sharedItems])

  const playFrom = useCallback(
    (item: MediaItem, queue: MediaItem[]) => {
      play(item, queue)
      if (item.nowhere) return
      setFocus({ lat: item.lat, lng: item.lng })
      setRingId(item.id)
    },
    [play],
  )

  const tuneTo = useCallback(
    (ids: string[]) => {
      const first = stationsById.get(ids[0])
      if (!first) return
      setQuery('')
      setCountry(null)
      setPickedIds(ids)
      setTab('here')
      setRingId(first.id)
      play(first, ids.flatMap((id) => stationsById.get(id) ?? []))
    },
    [stationsById, play],
  )

  const handlePick = useCallback(
    (ids: string[]) => {
      setSheetOpen(true)
      if (mode === 'tv') {
        setQuery('')
        setCountry(ids[0])
        setTab('here')
        return
      }
      tuneTo(ids)
      const first = stationsById.get(ids[0])
      if (first) setFocus({ lat: first.lat, lng: first.lng })
    },
    [mode, tuneTo, stationsById],
  )

  // Tune-as-you-spin: when the globe comes to rest, play whatever sits in the
  // centre ring, unless the visitor has locked the current station.
  const handleSettle = useCallback(
    (ids: string[]) => {
      if (mode !== 'radio' || locked || !ids.length) return
      if (ids[0] === nowPlaying?.id) return setRingId(ids[0])
      tuneTo(ids)
    },
    [mode, locked, nowPlaying?.id, tuneTo],
  )

  const handleVisitorMove = useCallback(() => setRingId(null), [])

  const handleCountry = useCallback((group: CountryGroup) => {
    setCountry(group.cc)
    setPickedIds([])
    setTab('here')
    setFocus({ lat: group.lat, lng: group.lng })
  }, [])

  const handleMode = (next: MediaKind) => {
    setMode(next)
    setQuery('')
    setCountry(null)
    setTab(FIRST_TAB[next][SECTION_OF[tab]])
  }

  const surprise = () => {
    // Bias towards stations people actually listen to, which tend to be up.
    const pool = stations.slice(0, 3000)
    const item = pool[Math.floor(Math.random() * pool.length)]
    if (!item) return
    if (mode !== 'radio') handleMode('radio')
    setCountry(null)
    setPickedIds([item.id])
    setTab('here')
    playFrom(item, [item])
  }

  const hideStation = (item: MediaItem) => {
    hide(item.id)
    if (player.hasNext) player.next()
    else player.stop()
  }

  const shareSaved = () => {
    const ids = rows.filter((item) => !item.nowhere).slice(0, MAX_SHARED).map((item) => item.id)
    const url = new URL(window.location.origin)
    url.searchParams.set('c', ids.join(','))
    void navigator.clipboard.writeText(url.toString()).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  const hereLabel = country ? countryName(country, lang) : (picked[0]?.region ?? null)
  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'here', label: hereLabel ?? t('On the globe') },
    ...(mode === 'radio' ? [{ id: 'popular' as const, label: t('Popular') }] : []),
    { id: 'countries', label: t('Countries') },
    { id: 'all', label: t('All') },
    { id: 'saved', label: t('Saved') },
    ...(mode === 'radio' ? [{ id: 'mine' as const, label: t('My stations') }] : []),
    { id: 'playlists', label: t('Playlists') },
    ...(shared.c ? [{ id: 'shared' as const, label: shared.n ?? t('Shared with you') }] : []),
    { id: 'ai', label: t('AI picks') },
  ]

  const rowProps = {
    activeId: nowPlaying?.id ?? null,
    playing: player.status === 'playing',
    isSaved,
    onToggleSaved: toggleSaved,
  }
  const loading = activeQuery.isPending && activeQuery.fetchStatus !== 'idle'

  let body: React.ReactNode
  if (!searching && tab === 'playlists') {
    body = <PlaylistsView {...rowProps} onPlay={playFrom} />
  } else if (!searching && tab === 'mine') {
    body = <MyStationsView activeId={rowProps.activeId} playing={rowProps.playing} onPlay={playFrom} />
  } else if (!searching && tab === 'ai') {
    body = <AiPicks mode={mode} catalog={catalog} {...rowProps} onPlay={playFrom} />
  } else if (loading) {
    body = <p className="readout px-4 py-6">{t('Loading the directory…')}</p>
  } else if (activeQuery.error) {
    body = (
      <PanelNote
        action={
          <button type="button" className="underline" onClick={() => void activeQuery.refetch()}>
            {t('Try again')}
          </button>
        }
      >
        {t('The station directory could not be loaded.')}
      </PanelNote>
    )
  } else if (!searching && tab === 'countries') {
    body = <CountryList countries={countries} onPick={handleCountry} />
  } else if (rows.length === 0) {
    body = (
      <PanelNote>
        {searching
          ? t('Nothing matches “{query}”.', { query: deferredQuery.trim() })
          : tab === 'saved'
            ? t('Tap the heart on anything you like and it is kept here.')
            : tab === 'shared'
              ? t('This shared collection is empty, or its stations are no longer listed.')
              : mode === 'tv'
                ? t('Tap a country’s light on the globe to see its channels.')
                : t('Tap a light on the globe, or spin it and stop anywhere.')}
      </PanelNote>
    )
  } else {
    const header =
      searching ? null : tab === 'here' && country ? (
        <button
          type="button"
          className="readout flex items-center gap-1.5 px-3 py-2"
          onClick={() => {
            setCountry(null)
            setTab('countries')
          }}
        >
          <ArrowLeft className="size-3.5" /> {t('All countries')}
        </button>
      ) : tab === 'all' ? (
        <div className="flex gap-1 px-2 pb-1.5">
          <button type="button" className={cn('mood', !alphabetical && 'is-on')} onClick={() => setAlphabetical(false)}>
            {t('Most played')}
          </button>
          <button type="button" className={cn('mood', alphabetical && 'is-on')} onClick={() => setAlphabetical(true)}>
            {t('A to Z')}
          </button>
        </div>
      ) : tab === 'saved' && rows.some((item) => !item.nowhere) ? (
        <button type="button" className="readout flex items-center gap-1.5 px-3 py-2" onClick={shareSaved}>
          <Link2 className="size-3.5" /> {copied ? t('Link copied') : t('Copy a link to share this list')}
        </button>
      ) : null
    body = <VirtualRows items={rows} header={header} {...rowProps} onPlay={(item) => playFrom(item, rows)} />
  }

  const total = activeQuery.data?.length
  const footer =
    total === undefined
      ? null
      : searching
        ? t('{n} results', { n: rows.length.toLocaleString(lang) })
        : mode === 'tv'
          ? t('{n} channels on the globe', { n: total.toLocaleString(lang) })
          : t('{n} stations on the globe', { n: total.toLocaleString(lang) })

  const located = nowPlaying && !nowPlaying.nowhere ? nowPlaying : null
  const ringItem = mode === 'radio' && located?.id === ringId ? located : null

  return (
    <main className="space relative h-dvh overflow-hidden">
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <Globe
            points={points}
            mode={mode}
            active={located}
            focus={focus}
            onPick={handlePick}
            onSettle={handleSettle}
            onVisitorMove={handleVisitorMove}
            rainTiles={rainTiles}
            drift={ambient}
            apiRef={globeApi}
          />
        </Suspense>
      </ClientOnly>

      {mode === 'radio' && !ambient && (
        <>
          <div className={cn('reticle', locked && 'is-locked')} aria-hidden />
          {ringItem && <PlaceLabel item={ringItem} />}
        </>
      )}

      {ambient ? (
        <AmbientOverlay onClose={() => setAmbient(false)} />
      ) : (
        <>
          <TopBar
            mode={mode}
            onMode={handleMode}
            onSurprise={surprise}
            canSurprise={stations.length > 0}
            rain={rain}
            onRain={() => setRain((on) => !on)}
            onAmbient={() => setAmbient(true)}
            onCar={() => setCar(true)}
            sheetOpen={sheetOpen}
            onSheet={() => setSheetOpen((open) => !open)}
            hiddenCount={hidden.size}
            onRestoreHidden={restoreAll}
          />

          <StationPanel
            className={cn(
              'absolute inset-x-3 bottom-24 z-10 h-[52dvh] md:inset-x-auto md:top-20 md:bottom-28 md:left-4 md:h-auto md:w-[23rem]',
              sheetOpen ? 'flex' : 'hidden md:flex',
            )}
            mode={mode}
            tab={tab}
            onTab={setTab}
            tabs={tabs}
            onSection={(section) => setTab(FIRST_TAB[mode][section])}
            query={query}
            onQuery={setQuery}
            footer={footer}
          >
            {body}
          </StationPanel>

          <div className="absolute inset-x-3 bottom-3 z-10 md:inset-x-0 md:bottom-5 md:mx-auto md:w-[min(50rem,calc(100%-2rem))]">
            <PlayerBar onPostcard={setPostcard} onHide={hideStation} />
          </div>
        </>
      )}

      {car && <CarMode onClose={() => setCar(false)} />}
      <PostcardDialog
        item={postcard}
        snapshot={() => globeApi.current?.snapshot() ?? Promise.resolve(null)}
        onClose={() => setPostcard(null)}
      />
    </main>
  )
}
