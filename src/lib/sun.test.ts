import { describe, expect, it } from 'vitest'
import { along, distanceKm } from './geo'
import { isSunrise, nightShade, sunAltitude, sunPosition } from './sun'

describe('sunPosition', () => {
  it('is over the equator near Greenwich at noon UTC on the March equinox', () => {
    const sun = sunPosition(new Date('2024-03-20T12:00:00Z'))
    expect(Math.abs(sun.lat)).toBeLessThan(0.3)
    // The equation of time puts the sun about 2° east of Greenwich that day.
    expect(sun.lng).toBeGreaterThan(1)
    expect(sun.lng).toBeLessThan(3)
  })

  it('is over the Tropic of Cancer at the June solstice', () => {
    expect(sunPosition(new Date('2024-06-20T21:00:00Z')).lat).toBeCloseTo(23.44, 1)
  })

  it('is over the Pacific at midnight UTC', () => {
    expect(Math.abs(sunPosition(new Date('2024-09-01T00:00:00Z')).lng)).toBeGreaterThan(170)
  })
})

describe('day and night', () => {
  const sun = sunPosition(new Date('2024-03-20T12:00:00Z'))

  it('puts the sun overhead at its own position and below the horizon opposite', () => {
    expect(sunAltitude(sun.lat, sun.lng, sun)).toBeCloseTo(90, 3)
    expect(sunAltitude(-sun.lat, sun.lng + 180, sun)).toBeCloseTo(-90, 3)
  })

  it('shades night, not day', () => {
    expect(nightShade(40)).toBe(0)
    expect(nightShade(-30)).toBeGreaterThan(0.5)
  })

  it('finds sunrise to the west of the sun, not the east', () => {
    expect(isSunrise(0, sun.lng - 88, sun)).toBe(true)
    expect(isSunrise(0, sun.lng + 88, sun)).toBe(false)
    expect(isSunrise(0, sun.lng, sun)).toBe(false)
  })
})

describe('geo', () => {
  const london = { lat: 51.5, lng: -0.13 }
  const tokyo = { lat: 35.68, lng: 139.69 }

  it('measures London to Tokyo', () => {
    expect(distanceKm(london, tokyo)).toBeGreaterThan(9500)
    expect(distanceKm(london, tokyo)).toBeLessThan(9650)
  })

  it('routes over the north, not along a straight line on a flat map', () => {
    const middle = along(london, tokyo, 0.5)
    expect(middle.lat).toBeGreaterThan(65)
    expect(distanceKm(london, middle)).toBeCloseTo(distanceKm(middle, tokyo), 0)
  })
})
