/**
 * Where the sun is, for the day-and-night shading and "Sunrise radio".
 * A low-precision solar position (good to a fraction of a degree), which is
 * far finer than anything drawn on a globe.
 */

const RAD = Math.PI / 180
const J2000 = Date.UTC(2000, 0, 1, 12)

/** Wraps degrees into -180..180. */
export const wrapDegrees = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

export interface Sun {
  /** Latitude where the sun is overhead (its declination). */
  lat: number
  /** Longitude where the sun is overhead right now. */
  lng: number
}

export function sunPosition(date: Date): Sun {
  const days = (date.getTime() - J2000) / 86_400_000
  const anomaly = (357.529 + 0.98560028 * days) * RAD
  const meanLongitude = 280.459 + 0.98564736 * days
  const longitude = (meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const tilt = (23.439 - 0.00000036 * days) * RAD
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)) / RAD
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude)) / RAD
  const greenwichSidereal = (18.697374558 + 24.06570982441908 * days) * 15
  return { lat: declination, lng: wrapDegrees(rightAscension - greenwichSidereal) }
}

/** Degrees the sun stands above (+) or below (-) the horizon at a place. */
export function sunAltitude(lat: number, lng: number, sun: Sun): number {
  const sine =
    Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lng - sun.lng) * RAD)
  return Math.asin(Math.max(-1, Math.min(1, sine))) / RAD
}

/** True where it is before local noon: the sun is still on its way up. */
export const isMorning = (lng: number, sun: Sun) => wrapDegrees(lng - sun.lng) < 0

/** True where the sun is just coming up: low in the sky, and rising. */
export function isSunrise(lat: number, lng: number, sun: Sun, band = 8): boolean {
  if (!isMorning(lng, sun)) return false
  const altitude = sunAltitude(lat, lng, sun)
  return altitude > -3 && altitude < band
}

const MAX_SHADE = 0.58

/** How dark to draw a place, 0..1: full day is 0, deep night is the maximum. */
export function nightShade(altitude: number): number {
  // Fade through twilight: from just above the horizon down to 12° below.
  const depth = Math.max(0, Math.min(1, (2 - altitude) / 14))
  return MAX_SHADE * depth * depth * (3 - 2 * depth)
}

const MERCATOR_LIMIT = 85.0511

/**
 * RGBA pixels of the night side in the Web Mercator projection, covering the
 * whole world, for use as a map image. Row 0 is the north edge.
 */
export function nightPixels(sun: Sun, size: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(size * size * 4)
  const top = Math.log(Math.tan((45 + MERCATOR_LIMIT / 2) * RAD))
  for (let y = 0; y < size; y++) {
    const mercatorY = top * (1 - (2 * (y + 0.5)) / size)
    const lat = (2 * Math.atan(Math.exp(mercatorY)) - Math.PI / 2) / RAD
    for (let x = 0; x < size; x++) {
      const lng = -180 + (360 * (x + 0.5)) / size
      const at = (y * size + x) * 4
      pixels[at] = 2
      pixels[at + 1] = 6
      pixels[at + 2] = 20
      pixels[at + 3] = Math.round(255 * nightShade(sunAltitude(lat, lng, sun)))
    }
  }
  return pixels
}
