import type { ChannelDTO, MediaItem, StationRow } from './types'

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error('The station directory could not be loaded.')
  return (await res.json()) as T
}

const regionNames = new Map<string, Intl.DisplayNames | null>()

/** A country's name in the given language, e.g. countryName('DE', 'fr') is "Allemagne". */
export function countryName(cc: string, lang = 'en'): string {
  if (!cc) return ''
  if (!regionNames.has(lang)) {
    let names: Intl.DisplayNames | null = null
    try {
      names = new Intl.DisplayNames([lang], { type: 'region' })
    } catch {
      // Very old browsers: fall back to the code.
    }
    regionNames.set(lang, names)
  }
  try {
    return regionNames.get(lang)?.of(cc) ?? cc
  } catch {
    return cc
  }
}

/** Where an item is, in the visitor's language. */
export function placeOf(item: MediaItem, lang: string): string {
  if (!item.cc) return item.place
  const country = countryName(item.cc, lang)
  return item.region ? `${item.region}, ${country}` : country
}

/** The flag emoji for a country code, e.g. 'IN' gives the flag of India. */
export function flagOf(cc: string): string {
  if (!/^[A-Z]{2}$/.test(cc)) return ''
  return String.fromCodePoint(...[...cc].map((letter) => 0x1f1a5 + letter.charCodeAt(0)))
}

export function stationToItem(row: StationRow): MediaItem {
  const [id, name, url, cc, state, tagList, icon, lat, lng, codec, bitrate, hls, approx, langs] = row
  const country = countryName(cc)
  const place = state ? `${state}, ${country}` : country
  const detail = [codec, bitrate ? `${bitrate}k` : ''].filter(Boolean).join(' · ')
  return {
    kind: 'radio',
    id,
    name,
    place,
    region: state || undefined,
    cc,
    tags: tagList ? tagList.split(',').filter(Boolean) : [],
    langs: langs ? langs.split(',') : undefined,
    urls: [url],
    lat,
    lng,
    icon: icon || undefined,
    hls: hls === 1,
    approx: approx === 1,
    detail: detail || undefined,
    hay: `${name} ${place} ${tagList}`.toLowerCase(),
  }
}

export async function fetchStations(): Promise<MediaItem[]> {
  // The file is ordered by popularity; keep that order.
  return (await getJson<StationRow[]>('/data/radio.json')).map(stationToItem)
}

export interface Centroid {
  lat: number
  lng: number
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/**
 * iptv-org places a channel in a country, not at coordinates. We borrow a
 * position from the radio catalogue: the median station of each country,
 * which lands on its populated area rather than its geometric centre.
 */
export function countryCentroids(stations: MediaItem[]): Map<string, Centroid> {
  const byCountry = new Map<string, { lat: number[]; lng: number[] }>()
  for (const s of stations) {
    if (!s.cc || s.approx) continue
    const entry = byCountry.get(s.cc) ?? { lat: [], lng: [] }
    entry.lat.push(s.lat)
    entry.lng.push(s.lng)
    byCountry.set(s.cc, entry)
  }
  const out = new Map<string, Centroid>()
  for (const [cc, { lat, lng }] of byCountry) {
    out.set(cc, { lat: median(lat), lng: median(lng) })
  }
  return out
}

export async function fetchChannels(centroids: Map<string, Centroid>): Promise<MediaItem[]> {
  const rows = await getJson<ChannelDTO[]>('/data/tv.json')
  const out: MediaItem[] = []
  for (const c of rows) {
    const at = centroids.get(c.cc)
    if (!at) continue
    const place = countryName(c.cc)
    out.push({
      kind: 'tv',
      id: c.id,
      name: c.n,
      place,
      cc: c.cc,
      tags: c.cat,
      urls: c.u,
      lat: at.lat,
      lng: at.lng,
      hls: true,
      hay: `${c.n} ${place} ${c.cat.join(' ')}`.toLowerCase(),
    })
  }
  return out
}

export interface CountryGroup {
  cc: string
  name: string
  lat: number
  lng: number
  count: number
}

/** Countries with their item counts, biggest first. */
export function groupByCountry(
  items: MediaItem[],
  centroids: Map<string, Centroid>,
  lang = 'en',
): CountryGroup[] {
  const groups = new Map<string, CountryGroup>()
  for (const item of items) {
    const group = groups.get(item.cc)
    if (group) {
      group.count++
      continue
    }
    const at = centroids.get(item.cc) ?? item
    groups.set(item.cc, {
      cc: item.cc,
      name: countryName(item.cc, lang),
      lat: at.lat,
      lng: at.lng,
      count: 1,
    })
  }
  return [...groups.values()].sort((a, b) => b.count - a.count)
}

export function search(items: MediaItem[], query: string): MediaItem[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return items.filter((item) => terms.every((term) => item.hay.includes(term)))
}

export function sortByName(items: MediaItem[]): MediaItem[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name))
}
