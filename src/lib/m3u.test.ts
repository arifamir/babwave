import { describe, expect, it } from 'vitest'
import { MAX_PLAYLIST_ITEMS, parseM3u } from './m3u'

describe('parseM3u', () => {
  it('reads titles, logos and groups from an extended playlist', () => {
    const { items, total } = parseM3u(
      [
        '#EXTM3U',
        '#EXTINF:-1 tvg-logo="https://img.example/a.png" group-title="News",Channel, One',
        'https://tv.example/one.m3u8',
        '#EXTINF:-1,Radio Two',
        'http://radio.example/two',
      ].join('\n'),
      'pl',
    )
    expect(total).toBe(2)
    expect(items[0]).toMatchObject({ kind: 'tv', name: 'One', place: 'News', hls: true, icon: 'https://img.example/a.png' })
    expect(items[1]).toMatchObject({ kind: 'radio', name: 'Radio Two', urls: ['http://radio.example/two'] })
  })

  it('accepts a bare list of addresses and ignores everything else', () => {
    const { items } = parseM3u('# a comment\nhttps://a.example/stream\nnot-a-link\n\nhttps://b.example/x.mp3', 'pl')
    expect(items.map((item) => item.urls[0])).toEqual(['https://a.example/stream', 'https://b.example/x.mp3'])
  })

  it('treats an HLS manifest as a single stream at its own link', () => {
    const manifest = '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nseg1.ts'
    expect(parseM3u(manifest, 'pl', 'https://tv.example/live.m3u8').items).toHaveLength(1)
    expect(parseM3u(manifest, 'pl').items).toHaveLength(0)
  })

  it('caps very large playlists but reports the real size', () => {
    const text = Array.from({ length: MAX_PLAYLIST_ITEMS + 5 }, (_, i) => `https://s.example/${i}`).join('\n')
    const { items, total } = parseM3u(text, 'pl')
    expect(items).toHaveLength(MAX_PLAYLIST_ITEMS)
    expect(total).toBe(MAX_PLAYLIST_ITEMS + 5)
  })
})
