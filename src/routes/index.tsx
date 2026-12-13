import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Link2, Trash2 } from 'lucide-react'
import { AiPicks } from '#/components/AiPicks'
import { AmbientOverlay } from '#/components/AmbientOverlay'
import { CarMode } from '#/components/CarMode'
import { CountryList } from '#/components/CountryList'
import { GUESS_ROUNDS, GuessGame } from '#/components/GuessGame'
import type { GuessState } from '#/components/GuessGame'
import { JourneyBanner, JourneyDialog } from '#/components/JourneyDialog'
import type { Journey } from '#/components/JourneyDialog'
import { MediaIcon } from '#/components/MediaRow'
import { MyStationsView } from '#/components/MyStationsView'
import { PassportView } from '#/components/PassportView'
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
import { distanceKm } from '#/lib/geo'
import { useI18n } from '#/lib/i18n'
import { useListeningNow } from '#/lib/listening'
import { guessPoints, planJourney, stationOfTheDay } from '#/lib/journey'
import { applyPlan } from '#/lib/picks'
import type { PickPlan } from '#/lib/picks'
import { usePlayer } from '#/lib/player'
import { nightFlag, recordListen, saveBestScore, useBestScore, useHidden, useHistory, usePassport } from '#/lib/stores'
import { isMorning, sunAltitude, sunPosition } from '#/lib/sun'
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
/** How long a journey lingers at each stop. */
const JOURNEY_DWELL_MS = 20_000
/** Stations well known enough to be likely on air, for games and lucky dips. */
const LIKELY_UP = 4000
const IGNORE = () => {}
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
  const night = nightFlag.useFlag()
  const { history, clear: clearHistory } = useHistory()
  const visited = usePassport()
  const best = useBestScore()
  /** The AI picks list on show, if any; other screens can open one too. */
  const [plan, setPlan] = useState<PickPlan | null>(null)
  const [journeyOpen, setJourneyOpen] = useState(false)
  const [journey, setJourney] = useState<Journey | null>(null)
  const [game, setGame] = useState<GuessState | null>(null)
  const [guess, setGuess] = useState<LngLat | null>(null)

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

  /** True while the guessing game is hiding what is playing. */
  const hiddenTarget = game !== null && game.result === null
  // Stations other visitors are on right now (never while a mystery station plays).
  const listening = useListeningNow(hiddenTarget ? null : nowPlaying, player.status === 'playing')
  const liveItems = useMemo(
    () => Object.keys(listening).flatMap((id) => stationsById.get(id) ?? []),
    [listening, stationsById],
  )
  const listeners = useMemo(() => Object.values(listening).reduce((sum, n) => sum + n, 0), [listening])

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
      case 'recent':
        return history.filter((item) => item.kind === mode)
      case 'live':
        return liveItems
      case 'shared':
        return sharedItems
      default:
        return NO_ITEMS
    }
  }, [searching, catalog, deferredQuery, tab, country, mode, picked, stations, alphabetical, saved, history, liveItems, sharedItems])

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

  // Taking hold of the globe ends a journey: the visitor is steering now.
  const handleVisitorMove = useCallback(() => {
    setRingId(null)
    setJourney(null)
  }, [])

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

  const tuneRandom = (pool: MediaItem[]) => {
    const item = pool[Math.floor(Math.random() * pool.length)]
    if (!item) return
    if (mode !== 'radio') handleMode('radio')
    setCountry(null)
    setPickedIds([item.id])
    setTab('here')
    playFrom(item, [item])
  }

  // Bias towards stations people actually listen to, which tend to be up.
  const surprise = () => tuneRandom(stations.slice(0, 3000))

  /** Somewhere the sun is just coming up. */
  const sunrise = () => {
    const sun = sunPosition(new Date())
    // Stations with a real position, where the sun is rising, lowest sun first.
    const rising = stations
      .filter((s) => !s.approx && isMorning(s.lng, sun))
      .map((station) => ({ station, altitude: sunAltitude(station.lat, station.lng, sun) }))
      .filter((entry) => entry.altitude > -4)
      .sort((a, b) => a.altitude - b.altitude)
    // Dawn is often over open ocean, so take whoever is nearest to it.
    tuneRandom(rising.slice(0, 40).map((entry) => entry.station))
  }

  // Whatever actually starts playing goes into the history and the passport.
  // A mystery station does not count until the game has revealed it.
  useEffect(() => {
    if (player.status === 'playing' && nowPlaying && !hiddenTarget) recordListen(nowPlaying)
  }, [player.status, nowPlaying, hiddenTarget])

  const showSimilar = (item: MediaItem) => {
    const title = t('Like {name}', { name: item.name })
    const byTags: PickPlan = { title, tags: item.tags, countries: [], keywords: [], languages: item.langs?.slice(0, 1) }
    // Unusual tags match almost nothing; then "similar" means the same country.
    const enough = item.tags.length > 0 && applyPlan(stations, byTags, 8).length >= 8
    setPlan(enough ? byTags : { title, tags: [], countries: [item.cc], keywords: [] })
    setQuery('')
    setTab('ai')
    setSheetOpen(true)
  }

  // --- Radio journey ---------------------------------------------------------
  const startJourney = (from: CountryGroup, to: CountryGroup) => {
    const stops = planJourney(stations, from, to)
    if (stops.length < 2) return false
    if (mode !== 'radio') handleMode('radio')
    setGame(null)
    setJourney({ stops, index: 0 })
    return true
  }
  const stepJourney = useCallback(
    () =>
      setJourney((current) =>
        current && current.index < current.stops.length - 1 ? { ...current, index: current.index + 1 } : null,
      ),
    [],
  )
  useEffect(() => {
    if (!journey) return
    const stop = journey.stops[journey.index]
    setCountry(null)
    setPickedIds([stop.id])
    setTab('here')
    playFrom(stop, journey.stops)
    const timer = setTimeout(stepJourney, JOURNEY_DWELL_MS)
    return () => clearTimeout(timer)
  }, [journey, playFrom, stepJourney])
  // A stop that is off the air is not worth waiting at.
  useEffect(() => {
    if (!journey || player.status !== 'error') return
    const timer = setTimeout(stepJourney, 1500)
    return () => clearTimeout(timer)
  }, [journey, player.status, stepJourney])

  // --- Guess where -----------------------------------------------------------
  const startRound = (round: number, score: number) => {
    const pool = stations.slice(0, LIKELY_UP).filter((s) => !s.approx && s.cc)
    const target = pool[Math.floor(Math.random() * pool.length)]
    if (!target) return
    setGuess(null)
    setGame({ round, score, target, result: null })
    play(target, [target])
    // Face a random side of the world, so the view gives nothing away.
    globeApi.current?.overview(Math.random() * 360 - 180)
  }
  const startGame = () => {
    setJourney(null)
    if (mode !== 'radio') handleMode('radio')
    setRingId(null)
    setSheetOpen(false)
    startRound(1, 0)
  }
  const endGame = () => {
    setGame(null)
    setGuess(null)
  }
  const handleGuess = useCallback((at: LngLat) => {
    setGuess(at)
    setGame((current) => {
      if (!current || current.result) return current
      const km = distanceKm(at, current.target)
      const points = guessPoints(km)
      return { ...current, score: current.score + points, result: { km, points } }
    })
  }, [])
  useEffect(() => {
    if (!game?.result) return
    globeApi.current?.overview(game.target.lng)
    if (game.round === GUESS_ROUNDS) saveBestScore(game.score)
  }, [game])
  // A mystery station that will not play is swapped for another.
  useEffect(() => {
    if (!game || game.result || player.status !== 'error') return
    const timer = setTimeout(() => startRound(game.round, game.score), 800)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, player.status])

  const trail = useMemo<LngLat[] | null>(() => {
    if (game?.result && guess) return [guess, { lat: game.target.lat, lng: game.target.lng }]
    if (journey) return journey.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng }))
    return null
  }, [game, guess, journey])

  const daily = useMemo(() => stationOfTheDay(stations), [stations])
  const copyDailyLink = () => {
    if (!daily) return
    const url = new URL(window.location.origin)
    url.searchParams.set('c', daily.id)
    url.searchParams.set('n', t('Station of the day'))
    void navigator.clipboard.writeText(url.toString()).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  // Keyboard shortcuts. The handler is replaced every render so it always sees current state.
  const keyRef = useRef<(event: KeyboardEvent) => void>(IGNORE)
  keyRef.current = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || !(event.target instanceof HTMLElement)) return
    const target = event.target
    if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
    const onControl = target.closest('button, a, [role="tab"], [role="slider"]') !== null
    switch (event.key) {
      case ' ':
        if (onControl) return
        player.toggle()
        break
      case 'ArrowRight':
        if (onControl) return
        player.next()
        break
      case 'ArrowLeft':
        if (onControl) return
        player.previous()
        break
      case '/':
        setSheetOpen(true)
        // The panel may only just have been shown.
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[type="search"]')?.focus())
        break
      case 'f':
        player.toggleFullscreen()
        break
      case 'm':
        player.setVolume(player.volume > 0 ? 0 : 0.8)
        break
      case 'l':
        player.toggleLock()
        break
      case 's':
        if (!game) surprise()
        break
      default:
        return
    }
    event.preventDefault()
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyRef.current(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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
    ...(mode === 'radio' && liveItems.length ? [{ id: 'live' as const, label: t('Listening now') }] : []),
    { id: 'countries', label: t('Countries') },
    { id: 'all', label: t('All') },
    { id: 'saved', label: t('Saved') },
    { id: 'recent', label: t('Recent') },
    ...(mode === 'radio' ? [{ id: 'passport' as const, label: t('Passport') }] : []),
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
    body = <AiPicks mode={mode} catalog={catalog} plan={plan} onPlan={setPlan} {...rowProps} onPlay={playFrom} />
  } else if (!searching && tab === 'passport') {
    body = <PassportView visited={visited} countries={radioCountries} onPick={handleCountry} />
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
            : tab === 'recent'
              ? t('What you listen to shows up here.')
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
      ) : tab === 'popular' && daily ? (
        <div className="daily">
          <button type="button" className="daily-main" onClick={() => playFrom(daily, [daily, ...rows])}>
            <MediaIcon item={daily} />
            <span className="min-w-0 flex-1 text-left">
              <span className="readout block text-(--tuner)">{t('Station of the day')}</span>
              <span className="block truncate text-sm font-semibold">{daily.name}</span>
            </span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={copyDailyLink}
            aria-label={copied ? t('Link copied') : t('Copy a link to today’s station')}
            title={copied ? t('Link copied') : t('Copy a link to today’s station')}
          >
            <Link2 className="size-4" />
          </button>
        </div>
      ) : tab === 'live' ? (
        <p className="readout px-3 py-2">
          {t('Others listening right now: {n}', { n: listeners.toLocaleString(lang) })}
        </p>
      ) : tab === 'recent' ? (
        <button type="button" className="readout flex items-center gap-1.5 px-3 py-2" onClick={clearHistory}>
          <Trash2 className="size-3.5" /> {t('Clear history')}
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
    <main className="space fixed inset-0 overflow-hidden">
      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          <Globe
            points={points}
            mode={mode}
            active={hiddenTarget ? null : located}
            focus={focus}
            onPick={handlePick}
            onSettle={handleSettle}
            onVisitorMove={handleVisitorMove}
            rainTiles={rainTiles}
            drift={ambient}
            night={night}
            onGuess={game ? (game.result ? IGNORE : handleGuess) : null}
            live={mode === 'radio' && !hiddenTarget ? liveItems : NO_ITEMS}
            trail={trail}
            apiRef={globeApi}
          />
        </Suspense>
      </ClientOnly>

      {mode === 'radio' && !ambient && !game && (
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
            night={night}
            onNight={() => nightFlag.write(!night)}
            onSunrise={sunrise}
            onJourney={() => setJourneyOpen(true)}
            onGuess={startGame}
            sheetOpen={sheetOpen}
            onSheet={() => setSheetOpen((open) => !open)}
            hiddenCount={hidden.size}
            onRestoreHidden={restoreAll}
          />

          {journey && !game && (
            <JourneyBanner journey={journey} onSkip={stepJourney} onEnd={() => setJourney(null)} />
          )}
          {game && (
            <GuessGame
              game={game}
              best={best}
              onNext={() => startRound(game.round + 1, game.score)}
              onAgain={() => startRound(1, 0)}
              onEnd={endGame}
            />
          )}

          <StationPanel
            className={cn(
              'absolute right-[calc(0.75rem+var(--safe-right))] bottom-[calc(6rem+var(--safe-bottom))] left-[calc(0.75rem+var(--safe-left))] z-10 h-[52dvh] md:right-auto md:top-[calc(5rem+var(--safe-top))] md:bottom-[calc(7rem+var(--safe-bottom))] md:left-[calc(1rem+var(--safe-left))] md:h-auto md:w-[23rem]',
              game ? 'hidden' : sheetOpen ? 'flex' : 'hidden md:flex',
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

          <div className="absolute right-[calc(0.75rem+var(--safe-right))] bottom-[calc(0.75rem+var(--safe-bottom))] left-[calc(0.75rem+var(--safe-left))] z-10 md:inset-x-0 md:bottom-[calc(1.25rem+var(--safe-bottom))] md:mx-auto md:w-[min(50rem,calc(100%-2rem))]">
            <PlayerBar
              onPostcard={setPostcard}
              onHide={hideStation}
              onSimilar={showSimilar}
              masked={hiddenTarget}
            />
          </div>
        </>
      )}

      {car && <CarMode onClose={() => setCar(false)} />}
      <JourneyDialog
        open={journeyOpen}
        countries={radioCountries}
        startAt={nowPlaying?.cc || null}
        onStart={startJourney}
        onClose={() => setJourneyOpen(false)}
      />
      <PostcardDialog
        item={postcard}
        snapshot={() => globeApi.current?.snapshot() ?? Promise.resolve(null)}
        onClose={() => setPostcard(null)}
      />
    </main>
  )
}
