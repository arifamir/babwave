/** Distances and routes on the globe. */

const RAD = Math.PI / 180
const EARTH_KM = 6371

export interface Position {
  lat: number
  lng: number
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: Position, b: Position): number {
  const dLat = (b.lat - a.lat) * RAD
  const dLng = (b.lng - a.lng) * RAD
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The point a fraction `f` (0..1) of the way along the shortest route from a to b. */
export function along(a: Position, b: Position, f: number): Position {
  const angle = distanceKm(a, b) / EARTH_KM
  if (angle < 1e-9) return a
  const [lat1, lng1, lat2, lng2] = [a.lat * RAD, a.lng * RAD, b.lat * RAD, b.lng * RAD]
  const wa = Math.sin((1 - f) * angle) / Math.sin(angle)
  const wb = Math.sin(f * angle) / Math.sin(angle)
  const x = wa * Math.cos(lat1) * Math.cos(lng1) + wb * Math.cos(lat2) * Math.cos(lng2)
  const y = wa * Math.cos(lat1) * Math.sin(lng1) + wb * Math.cos(lat2) * Math.sin(lng2)
  const z = wa * Math.sin(lat1) + wb * Math.sin(lat2)
  return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lng: Math.atan2(y, x) / RAD }
}

/** `steps + 1` points from a to b along the shortest route, ends included. */
export function route(a: Position, b: Position, steps: number): Position[] {
  return Array.from({ length: steps + 1 }, (_, i) => along(a, b, i / steps))
}
