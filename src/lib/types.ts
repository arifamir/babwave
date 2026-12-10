export type MediaKind = 'radio' | 'tv'

/** One playable thing on the globe: a radio station or a TV channel. */
export interface MediaItem {
  kind: MediaKind
  id: string
  name: string
  /** Human-readable location in English, e.g. "Lyon, France". Use `placeOf` to display it. */
  place: string
  /** Region or city within the country, as the directory gives it. */
  region?: string
  /** ISO 3166-1 alpha-2 country code, upper case. */
  cc: string
  tags: string[]
  /** Broadcast languages as the station declares them, e.g. ["french"]. */
  langs?: string[]
  /** Stream URLs in order of preference; later ones are fallbacks. */
  urls: string[]
  lat: number
  lng: number
  icon?: string
  hls?: boolean
  /** True for playlist entries, which have no position on the globe. */
  nowhere?: boolean
  /** True when the position is inferred from the region, not reported. */
  approx?: boolean
  /** Short technical note, e.g. "MP3 · 128k". */
  detail?: string
  /** Lower-cased text used for search. */
  hay: string
}

/**
 * One row of /data/radio.json, written by scripts/build-catalog.mjs.
 * A tuple rather than an object: with ~66k rows the key names would add megabytes.
 */
export type StationRow = [
  id: string,
  name: string,
  url: string,
  cc: string,
  state: string,
  tags: string,
  icon: string,
  lat: number,
  lng: number,
  codec: string,
  bitrate: number,
  hls: 0 | 1,
  /** 1 when the directory had no coordinates and the position was inferred. */
  approx: 0 | 1,
  /** Broadcast languages in English, lower case, comma-separated; often empty. */
  langs?: string,
]

/** One row of /data/tv.json. */
export interface ChannelDTO {
  id: string
  n: string
  cc: string
  cat: string[]
  u: string[]
}
