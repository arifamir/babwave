import { describe, expect, it } from 'vitest'
import { guessPoints, planJourney, stationOfTheDay } from './journey'
import type { MediaItem } from './types'

const station = (id: string, cc: string, lat: number, lng: number, extra: Partial<MediaItem> = {}): MediaItem => ({
  kind: 'radio', id, name: id, place: '', cc, tags: [], urls: ['https://example.com/a'], lat, lng, hay: id, ...extra,
})

const stations = [
  station('paris', 'FR', 48.85, 2.35),
  station('berlin', 'DE', 52.52, 13.4),
  station('warsaw', 'PL', 52.23, 21.01),
  station('moscow', 'RU', 55.75, 37.62),
  station('lima', 'PE', -12.05, -77.04),
  station('lyon', 'FR', 45.76, 4.84),
]

describe('planJourney', () => {
  it('visits the countries under the route, in order, once each', () => {
    const stops = planJourney(stations, { cc: 'FR', lat: 48.85, lng: 2.35 }, { cc: 'RU', lat: 55.75, lng: 37.62 })
    expect(stops.map((s) => s.id)).toEqual(['paris', 'berlin', 'warsaw', 'moscow'])
  })

  it('caps the number of stops but keeps both ends', () => {
    const stops = planJourney(stations, { cc: 'FR', lat: 48.85, lng: 2.35 }, { cc: 'RU', lat: 55.75, lng: 37.62 }, 3)
    expect(stops).toHaveLength(3)
    expect(stops[0].id).toBe('paris')
    expect(stops[2].id).toBe('moscow')
  })

  it('returns nothing when a country has no station', () => {
    expect(planJourney(stations, { cc: 'FR', lat: 48, lng: 2 }, { cc: 'JP', lat: 35, lng: 139 })).toEqual([])
  })
})

describe('guessPoints', () => {
  it('rewards closeness', () => {
    expect(guessPoints(0)).toBe(5000)
    expect(guessPoints(500)).toBeGreaterThan(guessPoints(3000))
    expect(guessPoints(20000)).toBeLessThan(5)
  })
})

describe('stationOfTheDay', () => {
  const withIcons = stations.map((s) => ({ ...s, icon: 'https://example.com/i.png' }))
  it('is the same all day and needs an icon and a real position', () => {
    const morning = stationOfTheDay(withIcons, new Date('2026-12-11T01:00:00Z'))
    const evening = stationOfTheDay(withIcons, new Date('2026-12-11T23:00:00Z'))
    expect(morning?.id).toBe(evening?.id)
    expect(stationOfTheDay(stations)).toBeNull()
  })
})
