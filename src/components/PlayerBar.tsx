import { useEffect, useState } from 'react'
import {
  Cast,
  Code2,
  ListMusic,
  Circle,
  Download,
  EyeOff,
  Heart,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Slider } from '#/components/ui/slider'
import { castItem, castSupported, stopCasting, useCasting } from '#/lib/cast'
import { placeOf } from '#/lib/catalog'
import { useFavorites } from '#/lib/favorites'
import { useI18n } from '#/lib/i18n'
import { useNowPlaying } from '#/lib/nowplaying'
import { usePlayer } from '#/lib/player'
import { canRecord, useRecorder } from '#/lib/recorder'
import type { MediaItem } from '#/lib/types'
import { cn } from '#/lib/utils'
import { localTime, useWeather } from '#/lib/weather'
import { CastButton } from './CastButton'
import { LevelBars, MediaIcon } from './MediaRow'
import { TimersPopover } from './TimersPopover'

function megabytes(bytes: number): string {
  return `${(bytes / 1_048_576).toFixed(bytes < 10_485_760 ? 1 : 0)} MB`
}

function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Re-renders on an interval while `active`, for countdowns and timers. */
function useNow(active: boolean, everyMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [active, everyMs])
  return now
}

interface PlayerBarProps {
  onPostcard: (item: MediaItem) => void
  onHide: (item: MediaItem) => void
  /** Opens a list of stations like this one. */
  onSimilar: (item: MediaItem) => void
  /** Hide what is playing: the guessing game is on. */
  masked?: boolean
}

/** Stations from the directory have a UUID for an id; only those can be embedded. */
const EMBEDDABLE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i

export function PlayerBar({ onPostcard, onHide, onSimilar, masked }: PlayerBarProps) {
  const { t, lang } = useI18n()
  const player = usePlayer()
  const { item, status, volume, toggle, next, previous, hasNext, setVolume, locked, toggleLock } =
    player
  const { isSaved, toggle: toggleSaved } = useFavorites()
  const { recording, start, stop, dismiss } = useRecorder()
  const casting = useCasting()
  const [flash, setFlash] = useState<string | null>(null)

  const isRecording = recording.phase === 'recording'
  const now = useNow(isRecording || player.sleepAt !== null, 1000)
  const song = useNowPlaying(masked ? null : item, status === 'playing')
  // The weather lookup also knows the place's time zone.
  const utcOffset = useWeather(item && !item.nowhere && !masked ? item : null).data?.utcOffset
  const minute = useNow(utcOffset !== undefined, 20_000)

  // A recording belongs to one station: changing station ends it.
  const recordingItemId = isRecording ? recording.itemId : null
  useEffect(() => {
    if (recordingItemId && recordingItemId !== item?.id) stop()
  }, [recordingItemId, item?.id, stop])

  useEffect(() => {
    if (!flash) return
    const timer = setTimeout(() => setFlash(null), 2500)
    return () => clearTimeout(timer)
  }, [flash])

  const card =
    recording.phase === 'ready' ? (
      <div className="card mb-2 p-4" role="region" aria-label={t('Recording')}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t('Recording saved')}</p>
            <p className="readout truncate normal-case">
              {recording.file.name} · {megabytes(recording.file.size)}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={dismiss} aria-label={t('Discard recording')}>
            <X className="size-4" />
          </button>
        </div>
        <audio controls src={recording.url} className="mt-3 h-10 w-full" />
        <div className="mt-3 flex gap-2">
          <Button asChild size="sm">
            <a href={recording.url} download={recording.file.name}>
              <Download className="size-4" /> {t('Download')}
            </a>
          </Button>
          {typeof navigator.canShare === 'function' &&
            navigator.canShare({ files: [recording.file] }) && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void navigator.share({ files: [recording.file] }).catch(() => {})}
              >
                <Share2 className="size-4" /> {t('Share')}
              </Button>
            )}
        </div>
      </div>
    ) : recording.phase === 'error' ? (
      <div className="card mb-2 flex items-center gap-3 px-4 py-3" role="alert">
        <p className="flex-1 text-sm text-(--warn)">{t(recording.message)}</p>
        <button type="button" className="icon-btn" onClick={dismiss} aria-label={t('Dismiss')}>
          <X className="size-4" />
        </button>
      </div>
    ) : null

  if (!item) {
    return (
      <>
        {card}
        <div className="player-bar justify-center">
          <p className="readout py-2">{t('Spin the globe · it tunes in wherever you stop')}</p>
        </div>
      </>
    )
  }

  const active = status === 'playing' || status === 'loading'

  if (masked) {
    return (
      <div className="player-bar" role="region" aria-label={t('Now playing')}>
        <button type="button" className="play-btn" onClick={toggle} aria-label={active ? t('Stop') : t('Play')}>
          {status === 'loading' ? (
            <Loader2 className="size-5 animate-spin" />
          ) : active ? (
            <Pause className="size-5" fill="currentColor" />
          ) : (
            <Play className="size-5 translate-x-px" fill="currentColor" />
          )}
        </button>
        <div className="min-w-24 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className="truncate">{t('Mystery station')}</span>
            {active && <LevelBars moving={status === 'playing'} />}
          </p>
          <p className="truncate text-xs text-muted-foreground" aria-live="polite">
            {status === 'loading' ? t('Tuning in…') : t('Where in the world is this?')}
          </p>
        </div>
      </div>
    )
  }

  const saved = isSaved(item.id)
  const where = [
    placeOf(item, lang),
    utcOffset !== undefined ? localTime(utcOffset, minute) : '',
    // The song title takes the room the caveat would have used.
    item.approx && !song ? t('approximate location') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const line =
    flash ??
    (casting
      ? t('Playing on your TV')
      : isRecording
        ? `${t('Recording')} ${clock(now - recording.startedAt)} · ${megabytes(recording.bytes)}`
        : status === 'error'
          ? t('Not answering right now')
          : status === 'loading'
            ? t('Tuning in…')
            : song
              ? `♪ ${song} · ${where}`
              : where)

  const cast = () => {
    if (casting) return stopCasting()
    castItem(item)
      .then(() => player.pause())
      .catch((error: unknown) => {
        if (error !== 'cancel') setFlash(t('Could not connect to a Cast device'))
      })
  }

  const copyEmbed = () => {
    const src = `${window.location.origin}/embed/${item.id}`
    const code = `<iframe src="${src}" title="${item.name.replace(/"/g, '&quot;')} on Babwave" width="360" height="96" style="border:0;border-radius:16px" allow="autoplay"></iframe>`
    void navigator.clipboard
      .writeText(code)
      .then(() => setFlash(t('Embed code copied')))
      .catch(() => setFlash(t('Could not copy')))
  }

  const copyLink = () => {
    void navigator.clipboard
      .writeText(item.urls[0])
      .then(() => setFlash(t('Stream address copied')))
      .catch(() => setFlash(t('Could not copy')))
  }

  return (
    <>
      {card}
      <div className="player-bar" role="region" aria-label={t('Now playing')}>
        <button type="button" className="play-btn" onClick={toggle} aria-label={active ? t('Stop') : t('Play')}>
          {status === 'loading' ? (
            <Loader2 className="size-5 animate-spin" />
          ) : active ? (
            <Pause className="size-5" fill="currentColor" />
          ) : (
            <Play className="size-5 translate-x-px" fill="currentColor" />
          )}
        </button>

        <MediaIcon item={item} className="hidden sm:grid" />

        <div className="min-w-24 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span className="truncate">{item.name}</span>
            {active && <LevelBars moving={status === 'playing'} />}
          </p>
          <p
            className={cn(
              'truncate text-xs',
              !flash && (status === 'error' || isRecording) ? 'text-(--warn)' : 'text-muted-foreground',
            )}
            aria-live="polite"
          >
            {line}
          </p>
        </div>

        {hasNext && (
          <div className="hidden sm:flex">
            <button type="button" className="icon-btn" onClick={previous} aria-label={t('Previous station')}>
              <SkipBack className="size-4" />
            </button>
            <button type="button" className="icon-btn" onClick={next} aria-label={t('Next station')}>
              <SkipForward className="size-4" />
            </button>
          </div>
        )}

        {item.kind === 'radio' && !item.nowhere && (
          <button
            type="button"
            className={cn('icon-btn', locked && 'text-(--tuner)')}
            onClick={toggleLock}
            aria-pressed={locked}
            aria-label={
              locked
                ? t('Station locked. Unlock to retune as you spin the globe.')
                : t('Lock this station while you spin the globe')
            }
          >
            {locked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
          </button>
        )}

        {canRecord(item) && (
          <button
            type="button"
            className={cn('icon-btn', isRecording && 'is-recording')}
            onClick={() => (isRecording ? stop() : void start(item))}
            aria-label={isRecording ? t('Stop recording') : t('Record this station')}
            aria-pressed={isRecording}
          >
            {isRecording ? (
              <Square className="size-3.5" fill="currentColor" />
            ) : (
              <Circle className="size-4" fill="currentColor" />
            )}
          </button>
        )}

        <TimersPopover now={now} />

        {/* TV carries its own Cast button on the screen; phones use the menu. */}
        {item.kind === 'radio' && (
          <CastButton
            item={item}
            pause={player.pause}
            airplay={player.airplay}
            className="hidden sm:inline-grid"
            onError={setFlash}
          />
        )}

        <button
          type="button"
          className={cn('icon-btn', saved && 'text-(--tuner)')}
          onClick={() => toggleSaved(item)}
          aria-label={saved ? t('Remove from saved') : t('Save')}
          aria-pressed={saved}
        >
          <Heart className="size-4" fill={saved ? 'currentColor' : 'none'} />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="icon-btn" aria-label={t('More for this station')}>
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="w-60">
            {!item.nowhere && (
              <DropdownMenuItem onSelect={() => onPostcard(item)}>
                <ImageIcon className="size-4" /> {t('Make a postcard')}
              </DropdownMenuItem>
            )}
            {castSupported() && item.kind === 'radio' && (
              <DropdownMenuItem onSelect={cast} className="sm:hidden">
                <Cast className="size-4" /> {casting ? t('Stop casting') : t('Play on a TV or speaker')}
              </DropdownMenuItem>
            )}
            {item.kind === 'radio' && (item.tags.length > 0 || item.cc) && (
              <DropdownMenuItem onSelect={() => onSimilar(item)}>
                <ListMusic className="size-4" /> {t('More like this')}
              </DropdownMenuItem>
            )}
            {item.kind === 'radio' && EMBEDDABLE.test(item.id) && (
              <DropdownMenuItem onSelect={copyEmbed}>
                <Code2 className="size-4" /> {t('Copy embed code')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={copyLink}>
              <Link2 className="size-4" /> {t('Copy stream address')}
            </DropdownMenuItem>
            {!item.nowhere && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onHide(item)}>
                  <EyeOff className="size-4" /> {t('Not working? Hide this station')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="hidden w-28 items-center gap-2 md:flex">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
            aria-label={volume > 0 ? t('Mute') : t('Unmute')}
          >
            {volume > 0 ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          <Slider
            aria-label={t('Volume')}
            min={0}
            max={100}
            value={[Math.round(volume * 100)]}
            onValueChange={([value]) => setVolume(value / 100)}
          />
        </div>
      </div>
    </>
  )
}
