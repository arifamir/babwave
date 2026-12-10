import { describe, expect, it } from 'vitest'
import { languageCounts } from './languages'
import { GENRES, MOODS, applyPlan } from './picks'
import type { MediaItem } from './types'

const station = (id: string, tags: string[], langs?: string[], cc = 'FR'): MediaItem => ({
  kind: 'radio',
  id,
  name: id,
  place: '',
  cc,
  tags,
  langs,
  urls: ['https://example.com/stream'],
  lat: 0,
  lng: 0,
  hay: `${id} ${tags.join(',')}`.toLowerCase(),
})

const catalog = [
  station('a', ['jazz'], ['french']),
  station('b', ['jazz'], ['english'], 'US'),
  station('c', ['news'], ['french', 'arabic']),
  station('d', ['jazz']),
]
const jazz = GENRES.find((preset) => preset.title === 'Jazz')!

describe('applyPlan', () => {
  it('matches a genre in any language by default', () => {
    expect(applyPlan(catalog, jazz).map((item) => item.id)).toEqual(['a', 'b', 'd'])
  })

  it('narrows a genre to a language, leaving out stations that state none', () => {
    const ids = applyPlan(catalog, { ...jazz, languages: ['french'] }).map((item) => item.id)
    expect(ids).toEqual(['a'])
  })

  it('lists everything in a language when the plan names nothing else', () => {
    const plan = { title: 'French', tags: [], countries: [], keywords: [], languages: ['french'] }
    expect(applyPlan(catalog, plan).map((item) => item.id)).toEqual(['a', 'c'])
  })
})

describe('presets', () => {
  it('have unique titles and include Bollywood', () => {
    const titles = [...MOODS, ...GENRES].map((preset) => preset.title)
    expect(new Set(titles).size).toBe(titles.length)
    expect(titles).toContain('Bollywood')
  })
})

describe('languageCounts', () => {
  it('ignores names it does not know and languages with too few stations', () => {
    const many = Array.from({ length: 25 }, (_, i) => station(`s${i}`, [], ['french', 'deutch']))
    expect(languageCounts([...many, station('x', [], ['hindi'])])).toEqual([
      { name: 'french', count: 25 },
    ])
  })
})
