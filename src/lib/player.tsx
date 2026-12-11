import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type Hls from 'hls.js'
import { Maximize, Minimize, X } from 'lucide-react'
import { CastButton } from '#/components/CastButton'
import { castItem, stopCasting, useCasting } from './cast'
import { markAlarmFired, readAlarms } from './stores'
import { placeOf } from './catalog'
import { useI18n } from './i18n'
import type { MediaItem } from './types'

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

interface PlayerApi {
  item: MediaItem | null
  status: PlayerStatus
  volume: number
  /** Start an item. `queue` is what "next" steps through, e.g. the same city. */
  play: (item: MediaItem, queue?: MediaItem[]) => void
  toggle: () => void
  next: () => void
  hasNext: boolean
  previous: () => void
  /** Stops the sound but keeps the station selected. */
  pause: () => void
  stop: () => void
  setVolume: (volume: number) => void
  /** While locked, spinning the globe does not change the station. */
  locked: boolean
  toggleLock: () => void
  /** When playback will stop by itself (epoch ms), or null if no timer is set. */
  sleepAt: number | null
  /** Stops playback after this many minutes; null cancels the timer. */
  setSleepMinutes: (minutes: number | null) => void
  /** Opens Safari's AirPlay picker; null where AirPlay has no device to offer. */
  airplay: (() => void) | null
  /** Enters or leaves full screen; does nothing unless TV is on. */
  toggleFullscreen: () => void
}

const PlayerContext = createContext<PlayerApi | null>(null)

const VOLUME_KEY = 'babwave:volume'
const CONNECT_TIMEOUT_MS = 15_000

// Safari-only parts of the media element: AirPlay and iPhone full screen.
interface WebKitVideo extends HTMLVideoElement {
  webkitShowPlaybackTargetPicker?: () => void
  webkitEnterFullscreen?: () => void
}

const isHlsUrl = (url: string) => /\.m3u8(\?|$)/i.test(url)

/** http streams cannot play on an https page, so they go through our relay. */
function playableUrl(url: string): string {
  const mixed = window.location.protocol === 'https:' && url.startsWith('http://')
  return mixed ? `/api/stream?url=${encodeURIComponent(url)}` : url
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { t, lang } = useI18n()
  const mediaRef = useRef<WebKitVideo>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const hlsRef = useRef<Hls | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Every start() gets a token; callbacks from a superseded attempt are ignored.
  const tokenRef = useRef(0)
  const failRef = useRef<() => void>(() => {})

  const [item, setItem] = useState<MediaItem | null>(null)
  const [queue, setQueue] = useState<MediaItem[]>([])
  const [status, setStatus] = useState<PlayerStatus>('idle')
  const [volume, setVolumeState] = useState(0.8)
  const [locked, setLocked] = useState(false)
  const toggleLock = useCallback(() => setLocked((value) => !value), [])
  const [sleep, setSleep] = useState<{ minutes: number; at: number } | null>(null)

  const release = useCallback(() => {
    clearTimeout(timerRef.current)
    hlsRef.current?.destroy()
    hlsRef.current = null
    const el = mediaRef.current
    if (el) {
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
  }, [])

  const start = useCallback(
    async (target: MediaItem, urlIndex: number) => {
      const el = mediaRef.current
      if (!el) return
      const token = ++tokenRef.current
      release()

      const url = target.urls.at(urlIndex)
      if (!url) {
        failRef.current = () => {}
        setStatus('error')
        return
      }

      setStatus('loading')
      const fail = () => {
        if (token === tokenRef.current) void start(target, urlIndex + 1)
      }
      failRef.current = fail
      timerRef.current = setTimeout(fail, CONNECT_TIMEOUT_MS)

      if (target.hls || isHlsUrl(url)) {
        // A relayed playlist would resolve its segments against our origin.
        if (playableUrl(url) !== url) return fail()
        const { default: HlsLib } = await import('hls.js')
        if (token !== tokenRef.current) return
        if (HlsLib.isSupported()) {
          const hls = new HlsLib()
          hlsRef.current = hls
          hls.on(HlsLib.Events.ERROR, (_event, data) => {
            if (data.fatal) fail()
          })
          hls.loadSource(url)
          hls.attachMedia(el)
        } else if (el.canPlayType('application/vnd.apple.mpegurl')) {
          el.src = url
        } else {
          return fail()
        }
      } else {
        el.src = playableUrl(url)
      }

      el.play().catch((error: unknown) => {
        if (token !== tokenRef.current) return
        // Autoplay was blocked: the stream is fine, it just needs a tap.
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          clearTimeout(timerRef.current)
          setStatus('paused')
        }
      })
    },
    [release],
  )

  const play = useCallback(
    (next: MediaItem, nextQueue?: MediaItem[]) => {
      setItem(next)
      setQueue(nextQueue ?? [])
      void start(next, 0)
    },
    [start],
  )

  const stop = useCallback(() => {
    tokenRef.current++
    release()
    setItem(null)
    setQueue([])
    setStatus('idle')
  }, [release])

  const pause = useCallback(() => {
    tokenRef.current++
    release()
    setStatus((current) => (current === 'idle' ? current : 'paused'))
  }, [release])

  const casting = useCasting()
  const castingRef = useRef(casting)
  castingRef.current = casting

  const toggle = useCallback(() => {
    if (!item) return
    if (castingRef.current) {
      // Pressing play while casting brings the sound back to this device.
      stopCasting()
      void start(item, 0)
    } else if (status === 'playing' || status === 'loading') {
      pause()
    } else {
      // These are live streams: resuming means reconnecting, not unpausing.
      void start(item, 0)
    }
  }, [item, status, pause, start])

  const setSleepMinutes = useCallback((minutes: number | null) => {
    setSleep(minutes ? { minutes, at: Date.now() + minutes * 60_000 } : null)
  }, [])

  useEffect(() => {
    if (!sleep) return
    const timer = setTimeout(() => {
      pause()
      setSleep(null)
    }, sleep.at - Date.now())
    return () => clearTimeout(timer)
  }, [sleep, pause])

  const nextItem = useMemo(() => {
    if (!item || queue.length < 2) return null
    const index = queue.findIndex((q) => q.id === item.id)
    return queue[(index + 1) % queue.length] ?? null
  }, [item, queue])

  const next = useCallback(() => {
    if (!nextItem) return
    setItem(nextItem)
    void start(nextItem, 0)
  }, [nextItem, start])

  const previous = useCallback(() => {
    if (!item || queue.length < 2) return
    const index = queue.findIndex((q) => q.id === item.id)
    const target = queue.at(index - 1)
    if (!target) return
    setItem(target)
    void start(target, 0)
  }, [item, queue, start])

  const setVolume = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0, value))
    setVolumeState(clamped)
    try {
      localStorage.setItem(VOLUME_KEY, String(clamped))
    } catch {
      // Not persisted; fine.
    }
  }, [])

  useEffect(() => {
    const stored = Number(localStorage.getItem(VOLUME_KEY))
    if (Number.isFinite(stored) && stored > 0 && stored <= 1) setVolumeState(stored)
  }, [])

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.volume = volume
  }, [volume])

  useEffect(() => release, [release])

  // While casting, a newly chosen station plays on the TV, not here.
  useEffect(() => {
    if (!item || !castingRef.current) return
    castItem(item)
      .then(pause)
      .catch(() => {})
  }, [item, pause])

  const [airplayReady, setAirplayReady] = useState(false)
  useEffect(() => {
    const el = mediaRef.current
    if (!el || typeof el.webkitShowPlaybackTargetPicker !== 'function') return
    const sync = (event: Event) =>
      setAirplayReady((event as Event & { availability?: string }).availability === 'available')
    el.addEventListener('webkitplaybacktargetavailabilitychanged', sync)
    return () => el.removeEventListener('webkitplaybacktargetavailabilitychanged', sync)
  }, [])
  const airplay = useMemo(
    () => (airplayReady ? () => mediaRef.current?.webkitShowPlaybackTargetPicker?.() : null),
    [airplayReady],
  )

  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === screenRef.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const frame = screenRef.current
    const video = mediaRef.current
    if (!frame || !video || !frame.classList.contains('tv-screen')) return
    if (document.fullscreenElement) return void document.exitFullscreen()
    if (typeof frame.requestFullscreen !== 'function') {
      // iPhone Safari can only make the video itself full screen.
      return video.webkitEnterFullscreen?.()
    }
    frame
      .requestFullscreen()
      .then(() => {
        // Phones turn to landscape where the browser allows it.
        const orientation = window.screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>
        }
        return orientation.lock?.('landscape')
      })
      .catch(() => {})
  }, [])

  // Radio alarms: ring once a day at the set time, while this tab is open.
  useEffect(() => {
    const check = () => {
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
      const due = readAlarms().find(
        (alarm) => alarm.enabled && alarm.time === time && alarm.lastFired !== today,
      )
      if (!due) return
      markAlarmFired(due.id, today)
      setVolumeState((current) => Math.max(current, 0.6))
      play(due.item)
    }
    const timer = setInterval(check, 15_000)
    return () => clearInterval(timer)
  }, [play])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = item
      ? new MediaMetadata({ title: item.name, artist: item.place, album: 'Babwave' })
      : null
  }, [item])

  // Lock-screen and headphone buttons, where the browser offers them.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const handlers: [MediaSessionAction, () => void][] = [
      ['play', toggle],
      ['pause', pause],
      ['stop', pause],
      ['nexttrack', next],
      ['previoustrack', previous],
    ]
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // This browser does not know the action.
      }
    }
    navigator.mediaSession.playbackState =
      status === 'playing' || status === 'loading' ? 'playing' : status === 'idle' ? 'none' : 'paused'
  }, [toggle, pause, next, previous, status])

  const api = useMemo<PlayerApi>(
    () => ({
      item,
      status,
      volume,
      play,
      toggle,
      next,
      hasNext: nextItem !== null,
      previous,
      pause,
      stop,
      setVolume,
      locked,
      toggleLock,
      sleepAt: sleep?.at ?? null,
      setSleepMinutes,
      airplay,
      toggleFullscreen,
    }),
    [item, status, volume, play, toggle, next, nextItem, previous, pause, stop, setVolume, locked, toggleLock, sleep, setSleepMinutes, airplay, toggleFullscreen],
  )

  const isTv = item?.kind === 'tv'

  // The screen disappears when TV stops, so full screen must end with it.
  useEffect(() => {
    if (!isTv && document.fullscreenElement) void document.exitFullscreen()
  }, [isTv])

  return (
    <PlayerContext.Provider value={api}>
      {children}
      {/* One media element plays everything; it is only visible for TV. */}
      <div ref={screenRef} className={isTv ? 'tv-screen' : 'sr-only'} aria-hidden={!isTv}>
        {isTv && (
          <div className="tv-bar flex items-center gap-1 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.name}</p>
              <p className="readout truncate">{placeOf(item, lang)}</p>
            </div>
            <CastButton item={item} pause={pause} airplay={airplay} />
            <button
              type="button"
              className="icon-btn"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? t('Exit full screen') : t('Full screen')}
              title={fullscreen ? t('Exit full screen') : t('Full screen')}
            >
              {fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
            </button>
            <button type="button" className="icon-btn" onClick={stop} aria-label={t('Close TV')}>
              <X className="size-4" />
            </button>
          </div>
        )}
        <div
          className={isTv ? 'tv-stage relative aspect-video bg-black' : undefined}
          onDoubleClick={isTv ? toggleFullscreen : undefined}
        >
          <video
            ref={mediaRef}
            playsInline
            x-webkit-airplay="allow"
            className={isTv ? 'size-full' : undefined}
            onPlaying={() => {
              clearTimeout(timerRef.current)
              setStatus('playing')
            }}
            onWaiting={() => setStatus((s) => (s === 'playing' ? 'loading' : s))}
            onError={(event) => {
              if (event.currentTarget.getAttribute('src')) failRef.current()
            }}
          />
          {isTv && status !== 'playing' && (
            <p className="readout absolute inset-0 grid place-items-center px-6 text-center">
              {status === 'error'
                ? t('This channel is not answering. Try another one.')
                : casting
                  ? t('Playing on your TV')
                  : status === 'paused'
                    ? t('Paused')
                  : t('Tuning in…')}
            </p>
          )}
        </div>
      </div>
    </PlayerContext.Provider>
  )
}

export function usePlayer(): PlayerApi {
  const api = useContext(PlayerContext)
  if (!api) throw new Error('usePlayer must be used inside <PlayerProvider>')
  return api
}
