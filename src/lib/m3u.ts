import type { MediaItem } from './types'

/** Playlists can be huge; this keeps one within what localStorage can hold. */
export const MAX_PLAYLIST_ITEMS = 2000

const VIDEO_URL = /\.(m3u8|mpd|ts|mp4|mkv|webm)(\?|$)/i

function nameFromUrl(url: string): string {
  try {
    const { hostname, pathname } = new URL(url)
    const last = pathname.split('/').filter(Boolean).pop()
    return decodeURIComponent(last ?? hostname)
  } catch {
    return url
  }
}

export interface ParsedPlaylist {
  items: MediaItem[]
  /** How many entries the file had before the size cap was applied. */
  total: number
}

/**
 * Reads an extended M3U playlist: `#EXTINF` lines carrying a title and
 * optional `tvg-logo` / `group-title` attributes, each followed by a URL.
 * Bare lists of URLs work too.
 *
 * `sourceUrl` is the link the text came from, if any. When the text is
 * itself an HLS stream manifest, that link is the only thing to play.
 */
export function parseM3u(text: string, playlistId: string, sourceUrl?: string): ParsedPlaylist {
  if (/#EXT-X-(TARGETDURATION|STREAM-INF)/.test(text)) {
    if (!sourceUrl) return { items: [], total: 0 }
    const item = toItem(playlistId, 0, sourceUrl, nameFromUrl(sourceUrl), '', '')
    return { items: [item], total: 1 }
  }

  const items: MediaItem[] = []
  let total = 0
  let pending: { title: string; logo: string; group: string } | null = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue

    if (line.startsWith('#EXTINF')) {
      const attrs = new Map<string, string>()
      for (const match of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs.set(match[1], match[2])
      pending = {
        title: line.slice(line.lastIndexOf(',') + 1).trim(),
        logo: attrs.get('tvg-logo') ?? '',
        group: attrs.get('group-title') ?? '',
      }
      continue
    }
    if (line.startsWith('#') || !/^https?:\/\//i.test(line)) continue

    total++
    if (items.length < MAX_PLAYLIST_ITEMS) {
      items.push(
        toItem(
          playlistId,
          items.length,
          line,
          pending?.title || nameFromUrl(line),
          pending?.logo ?? '',
          pending?.group ?? '',
        ),
      )
    }
    pending = null
  }

  return { items, total }
}

function toItem(
  playlistId: string,
  index: number,
  url: string,
  name: string,
  logo: string,
  group: string,
): MediaItem {
  const video = VIDEO_URL.test(url)
  return {
    kind: video ? 'tv' : 'radio',
    id: `${playlistId}:${index}`,
    name: name.slice(0, 120),
    place: group || 'Playlist',
    cc: '',
    tags: [],
    urls: [url],
    lat: 0,
    lng: 0,
    nowhere: true,
    icon: /^https:\/\//i.test(logo) ? logo : undefined,
    hls: /\.m3u8(\?|$)/i.test(url),
    hay: `${name} ${group}`.toLowerCase(),
  }
}
