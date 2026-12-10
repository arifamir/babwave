import { useCallback } from 'react'
import { createLocalList } from './local-store'
import { parseM3u } from './m3u'
import type { MediaItem } from './types'

export interface Playlist {
  id: string
  name: string
  items: MediaItem[]
}

const store = createLocalList<Playlist>('babwave:playlists')

export interface AddResult {
  added: number
  /** Entries in the file that did not fit under the size cap. */
  skipped: number
}

/** The visitor's own M3U playlists, kept in this browser only. */
export function usePlaylists() {
  const playlists = store.useList()

  const add = useCallback((name: string, text: string, sourceUrl?: string): AddResult => {
    const id = `pl-${Date.now().toString(36)}`
    const { items, total } = parseM3u(text, id, sourceUrl)
    if (!items.length) throw new Error('No playable links were found in that playlist.')

    const previous = store.read()
    const stored = store.write([{ id, name: name.trim() || 'Untitled playlist', items }, ...previous])
    if (!stored) {
      store.write(previous)
      throw new Error('This browser is out of storage. Remove a playlist and try again.')
    }
    return { added: items.length, skipped: total - items.length }
  }, [])

  const remove = useCallback((id: string) => {
    store.write(store.read().filter((playlist) => playlist.id !== id))
  }, [])

  return { playlists, add, remove }
}

/** Loads a playlist's text from a link, through our server (playlist hosts rarely allow CORS). */
export async function fetchPlaylistText(link: string): Promise<string> {
  const res = await fetch(`/api/playlist?url=${encodeURIComponent(link)}`)
  if (res.ok) return res.text()
  if (res.status === 429) throw new Error('Too many requests. Wait a minute and try again.')
  if (res.status === 413) throw new Error('That playlist is too large.')
  throw new Error('That link could not be loaded.')
}
