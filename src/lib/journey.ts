import { distanceKm, route } from './geo'
import type { Position } from './geo'
import type { MediaItem } from './types'

/** How far off the route a station may be and still count as "on the way". */
const CORRIDOR_KM = 700
const SAMPLES = 40
/** Only well-known, properly located stations make good stops. */
const POOL_SIZE = 15_000

interface Place extends Position {
  cc: string
}

/**
 * Stations to hear on the way from one country to another: one per country
 * the shortest route passes over, in travel order, starting and ending in the
 * two countries named. `stations` must be in popularity order.
 */
export function planJourney(stations: MediaItem[], from: Place, to: Place, maxStops = 8): MediaItem[] {
  const pool = stations.slice(0, POOL_SIZE).filter((s) => !s.approx && s.cc)
  const first = stations.find((s) => s.cc === from.cc)
  const last = stations.find((s) => s.cc === to.cc)
  if (!first || !last) return []

  const seen = new Set([from.cc, to.cc])
  const between: MediaItem[] = []
  for (const point of route(from, to, SAMPLES).slice(1, -1)) {
    let best: MediaItem | null = null
    let bestKm = CORRIDOR_KM
    for (const station of pool) {
      // A cheap latitude check skips most of the pool before the real distance.
      if (Math.abs(station.lat - point.lat) > 7) continue
      const km = distanceKm(point, station)
      if (km < bestKm) {
        best = station
        bestKm = km
      }
    }
    if (best && !seen.has(best.cc)) {
      seen.add(best.cc)
      between.push(best)
    }
  }

  // Too many countries on a long route: keep an even spread of them.
  const room = Math.max(0, maxStops - 2)
  const kept =
    between.length <= room
      ? between
      : Array.from({ length: room }, (_, i) => between[Math.floor(((i + 0.5) * between.length) / room)])
  return from.cc === to.cc ? [first] : [first, ...kept, last]
}

/** GeoGuessr-style points: 5,000 for a bullseye, fading with distance. */
export const guessPoints = (km: number) => Math.round(5000 * Math.exp(-km / 2000))

/** The same station for everyone on a given day (UTC), from the best-known ones. */
export function stationOfTheDay(stations: MediaItem[], date = new Date()): MediaItem | null {
  const pool = stations.slice(0, 2000).filter((s) => !s.approx && s.icon)
  if (!pool.length) return null
  let hash = 2166136261
  for (const char of date.toISOString().slice(0, 10)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  return pool[(hash >>> 0) % pool.length]
}
