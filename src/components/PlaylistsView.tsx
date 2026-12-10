import { useRef, useState } from 'react'
import { ArrowLeft, ListMusic, Trash2 } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useI18n } from '#/lib/i18n'
import { MAX_PLAYLIST_ITEMS } from '#/lib/m3u'
import { fetchPlaylistText, usePlaylists } from '#/lib/playlists'
import type { MediaItem } from '#/lib/types'
import { VirtualRows } from './VirtualRows'

interface PlaylistsViewProps {
  activeId: string | null
  playing: boolean
  isSaved: (id: string) => boolean
  onPlay: (item: MediaItem, queue: MediaItem[]) => void
  onToggleSaved: (item: MediaItem) => void
}

/** Add M3U playlists from a file or a link, then play from them. */
export function PlaylistsView(props: PlaylistsViewProps) {
  const { t } = useI18n()
  const { playlists, add, remove } = usePlaylists()
  const [openId, setOpenId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const open = playlists.find((playlist) => playlist.id === openId)
  if (open) {
    return (
      <VirtualRows
        items={open.items}
        activeId={props.activeId}
        playing={props.playing}
        isSaved={props.isSaved}
        onPlay={(item) => props.onPlay(item, open.items)}
        onToggleSaved={props.onToggleSaved}
        header={
          <button type="button" className="readout flex items-center gap-1.5 px-3 py-2" onClick={() => setOpenId(null)}>
            <ArrowLeft className="size-3.5" /> {t('All playlists')}
          </button>
        }
      />
    )
  }

  const save = (text: string, fallbackName: string, sourceUrl?: string) => {
    const { added, skipped } = add(name || fallbackName, text, sourceUrl)
    setName('')
    setLink('')
    setNote({
      tone: 'ok',
      text: skipped
        ? t('Added the first {n} entries. Playlists are limited to {max}.', { n: added, max: MAX_PLAYLIST_ITEMS })
        : t('Added {n} entries.', { n: added }),
    })
  }

  const run = async (task: () => Promise<void>) => {
    setBusy(true)
    setNote(null)
    try {
      await task()
    } catch (error) {
      setNote({ tone: 'bad', text: error instanceof Error ? t(error.message) : t('That did not work.') })
    } finally {
      setBusy(false)
    }
  }

  const addFile = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      save(await file.text(), file.name.replace(/\.m3u8?$/i, ''))
      if (fileRef.current) fileRef.current.value = ''
    })
  }

  const addLink = (event: React.FormEvent) => {
    event.preventDefault()
    const url = link.trim()
    if (!url) return
    void run(async () => {
      save(await fetchPlaylistText(url), new URL(url).hostname, url)
    })
  }

  return (
    <div className="h-full overflow-y-auto px-3 pb-2">
      <form className="space-y-2 pt-1 pb-3" onSubmit={addLink}>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('Playlist name (optional)')}
          aria-label={t('Playlist name')}
          className="h-9 border-white/10 bg-white/5"
        />
        <div className="flex gap-2">
          <Input
            type="url"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder={t('Link to an .m3u playlist')}
            aria-label={t('Playlist link')}
            className="h-9 border-white/10 bg-white/5"
          />
          <Button type="submit" size="sm" className="h-9" disabled={busy || !link.trim()}>
            {t('Add')}
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl"
          className="sr-only"
          aria-label={t('Playlist file')}
          onChange={(event) => addFile(event.target.files?.[0])}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-9 w-full"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {busy ? t('Reading…') : t('Choose an .m3u file')}
        </Button>
        {note && (
          <p className={note.tone === 'bad' ? 'text-sm text-(--warn)' : 'text-sm text-muted-foreground'} role="status">
            {note.text}
          </p>
        )}
      </form>

      {playlists.length === 0 ? (
        <p className="pb-4 text-sm text-muted-foreground">
          {t('Bring your own stations: add an M3U playlist and it stays in this browser.')}
        </p>
      ) : (
        <ul className="-mx-1.5">
          {playlists.map((playlist) => (
            <li key={playlist.id} className="media-row">
              <button type="button" className="media-row-main" onClick={() => setOpenId(playlist.id)}>
                <span className="media-icon">
                  <ListMusic className="size-4 opacity-60" />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium">{playlist.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t('{n} entries', { n: playlist.items.length })}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => remove(playlist.id)}
                aria-label={t('Delete playlist {name}', { name: playlist.name })}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
