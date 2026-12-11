import { useQuery } from '@tanstack/react-query'
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** WMO weather codes, as Open-Meteo reports them, grouped into what we can draw. */
const SKY: [maxCode: number, Icon: LucideIcon, label: string][] = [
  [0, Sun, 'Clear'],
  [2, CloudSun, 'Partly cloudy'],
  [3, Cloud, 'Cloudy'],
  [48, CloudFog, 'Fog'],
  [57, CloudDrizzle, 'Drizzle'],
  [67, CloudRain, 'Rain'],
  [77, CloudSnow, 'Snow'],
  [82, CloudRain, 'Showers'],
  [86, CloudSnow, 'Snow'],
  [99, CloudLightning, 'Thunderstorm'],
]

export interface Weather {
  celsius: number
  Icon: LucideIcon
  /** English description; pass through `t()` to display. */
  label: string
  /** The place's clock relative to UTC, in seconds. */
  utcOffset: number
}

/** "03:12": the time on the wall at a place `utcOffset` seconds from UTC. */
export function localTime(utcOffset: number, now: number): string {
  const there = new Date(now + utcOffset * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(there.getUTCHours())}:${pad(there.getUTCMinutes())}`
}

/** Current weather at a position, from Open-Meteo (free, no key). */
export function useWeather(at: { lat: number; lng: number } | null) {
  // Weather barely changes over 10 km, so nearby stations share one request.
  const lat = at ? at.lat.toFixed(1) : null
  const lng = at ? at.lng.toFixed(1) : null
  return useQuery({
    queryKey: ['weather', lat, lng],
    enabled: at !== null,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<Weather> => {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=auto`,
      )
      if (!res.ok) throw new Error('weather unavailable')
      const data = (await res.json()) as {
        utc_offset_seconds?: number
        current: { temperature_2m: number; weather_code: number }
      }
      const code = data.current.weather_code
      const [, Icon, label] = SKY.find(([max]) => code <= max) ?? SKY[2]
      return { celsius: data.current.temperature_2m, Icon, label, utcOffset: data.utc_offset_seconds ?? 0 }
    },
  })
}

/**
 * Tile address for the latest rain radar frame, from RainViewer (free, no key).
 * Frames are published every 10 minutes.
 */
export function useRainTiles(enabled: boolean) {
  return useQuery({
    queryKey: ['rain-tiles'],
    enabled,
    staleTime: 5 * 60_000,
    refetchInterval: enabled ? 5 * 60_000 : false,
    retry: false,
    queryFn: async (): Promise<string> => {
      const res = await fetch('https://api.rainviewer.com/public/weather-maps.json')
      if (!res.ok) throw new Error('radar unavailable')
      const data = (await res.json()) as { host: string; radar: { past: { path: string }[] } }
      const latest = data.radar.past.at(-1)
      if (!latest) throw new Error('radar unavailable')
      // 256px tiles, colour scheme 2 (universal blue), smoothed, with snow.
      return `${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`
    },
  })
}
