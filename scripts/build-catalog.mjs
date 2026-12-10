// Builds the static catalogue the app loads: public/data/radio.json and tv.json.
//
//   node scripts/build-catalog.mjs               rebuild both files
//   node scripts/build-catalog.mjs --if-missing  only when a file is absent
//
// Sources are open community directories:
//   Radio Browser  https://www.radio-browser.info
//   iptv-org       https://github.com/iptv-org/api
// Country borders (used to place stations that have no coordinates):
//   Natural Earth  https://www.naturalearthdata.com (public domain)
// Run it on a schedule (for example a daily CI job) to keep streams fresh.

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data')
const RADIO_FILE = join(OUT_DIR, 'radio.json')
const TV_FILE = join(OUT_DIR, 'tv.json')

const CACHE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '.cache')
const BORDERS_FILE = join(CACHE_DIR, 'ne_50m_admin_0_countries.geojson')
const BORDERS_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'

const USER_AGENT = 'babwave/0.1'
// Radio Browser asks clients to spread load across its mirrors.
const RADIO_MIRRORS = ['de2', 'de1', 'fi1', 'nl1']
const RADIO_QUERY = '/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=200000'
const IPTV_API = 'https://iptv-org.github.io/api'
const MAX_STREAMS_PER_CHANNEL = 3
// When this many stations share one exact coordinate it is a geocoder's
// default point (a city centre, or the middle of the country), not a mast.
const STACK_MIN = 4
// A stack this large whose stations name no region is the middle-of-the-country default.
const COUNTRY_DEFAULT_STACK = 12
const TO_RAD = Math.PI / 180

async function getJson(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(180_000),
  })
  if (!res.ok) throw new Error(`${url} responded ${res.status}`)
  return res.json()
}

/** Stable pseudo-random numbers in [0, 1) from a string, so rebuilds do not move dots. */
function seeded(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const round = (n) => Math.round(n * 1e4) / 1e4

function hasCoordinates(s) {
  // The API sends null for missing coordinates, and Number(null) would be 0.
  if (s.geo_lat == null || s.geo_long == null) return false
  const lat = Number(s.geo_lat)
  const lng = Number(s.geo_long)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false
  // (0, 0) is how missing coordinates usually show up.
  return !(lat === 0 && lng === 0)
}

// Stations type their language freely ("Español Mexico", "pt-br", "Deutsch");
// fold the common spellings into one English name each.
const LANGUAGE_RULES = [
  [/^(american |british )?english|^en(-|$)/, 'english'],
  [/^(espa|espanish|castellano|spanish)/, 'spanish'],
  [/^(portugu|brazilian portuguese|pt(-|$))/, 'portuguese'],
  [/^(deutsch|german|swiss german)/, 'german'],
  [/^(fran[cç]|french)/, 'french'],
  [/^ital/, 'italian'],
  [/русск|^russian/, 'russian'],
  [/^rom[aâă]n/, 'romanian'],
  [/^(nederlands|flemish|dutch)/, 'dutch'],
  [/^(mandarin|cantonese|chinese)|中文/, 'chinese'],
  [/^(polski|polish)/, 'polish'],
  [/^(farsi|persian)/, 'persian'],
  [/^(filipino|tagalog)/, 'tagalog'],
  [/^(bahasa indonesia|indonesian)/, 'indonesian'],
  [/^(bahasa melayu|malay$)/, 'malay'],
  [/greek/, 'greek'],
  [/^norwegian/, 'norwegian'],
  [/^(panjabi|punjabi)/, 'punjabi'],
  [/^sloven/, 'slovenian'],
  [/^(türk|turkish)/, 'turkish'],
  [/^(arabic|عرب)/, 'arabic'],
  [/^(hindi|हिन्दी)/, 'hindi'],
]

/** "English, Español Mexico" -> "english,spanish": at most three, de-duplicated. */
function languagesOf(raw) {
  const seen = new Set()
  for (const part of (raw ?? '').toLowerCase().split(/[,;/]/)) {
    const name = part.trim()
    if (!name || name.length > 28) continue
    seen.add(LANGUAGE_RULES.find(([pattern]) => pattern.test(name))?.[1] ?? name)
    if (seen.size === 3) break
  }
  return [...seen].join(',')
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/**
 * Some stations carry coordinates on the wrong side of the world (a New
 * Zealand station in Egypt, say). Finds those: stations much farther from
 * their country's median position than nearly all of its other stations.
 * Returns the set of station ids whose coordinates should not be trusted.
 */
function findMisplaced(stations) {
  const byCountry = new Map()
  for (const s of stations) {
    if (!hasCoordinates(s)) continue
    if (!byCountry.has(s.countrycode)) byCountry.set(s.countrycode, [])
    byCountry.get(s.countrycode).push(s)
  }
  const misplaced = new Set()
  for (const group of byCountry.values()) {
    if (group.length < 8) continue
    const lat0 = median(group.map((s) => Number(s.geo_lat)))
    const lng0 = median(group.map((s) => Number(s.geo_long)))
    const distance = (s) => {
      const dLng = Math.abs(Number(s.geo_long) - lng0)
      return Math.hypot(Number(s.geo_lat) - lat0, Math.min(dLng, 360 - dLng))
    }
    const sorted = group.map(distance).sort((a, b) => a - b)
    // Generous on purpose: Hawaii and Alaska must still count as the US.
    const limit = Math.max(5, sorted[Math.floor(sorted.length * 0.95)] * 2.5)
    for (const s of group) if (distance(s) > limit) misplaced.add(s.stationuuid)
  }
  return misplaced
}

const stateKey = (s) => `${s.countrycode}|${(s.state ?? '').trim().toLowerCase()}`
const pointKey = (s) => `${Number(s.geo_lat).toFixed(3)},${Number(s.geo_long).toFixed(3)}`

function inRing(lng, lat, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A country's land as polygons, able to test and to draw evenly spread points. */
class Territory {
  constructor(geometry) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    this.parts = polygons.map((rings) => {
      const outer = rings[0]
      let minLng = Infinity
      let maxLng = -Infinity
      let minLat = Infinity
      let maxLat = -Infinity
      let area = 0
      for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
        const [x, y] = outer[i]
        minLng = Math.min(minLng, x)
        maxLng = Math.max(maxLng, x)
        minLat = Math.min(minLat, y)
        maxLat = Math.max(maxLat, y)
        area += outer[j][0] * y - x * outer[j][1]
      }
      // Planar area shrunk by latitude: close enough to weight the parts.
      const weight = Math.abs(area / 2) * Math.cos(((minLat + maxLat) / 2) * TO_RAD)
      return { rings, minLng, maxLng, minLat, maxLat, weight }
    })
    this.totalWeight = this.parts.reduce((sum, part) => sum + part.weight, 0)
  }

  contains(lng, lat) {
    return this.parts.some(
      (p) =>
        lng >= p.minLng &&
        lng <= p.maxLng &&
        lat >= p.minLat &&
        lat <= p.maxLat &&
        inRing(lng, lat, p.rings[0]) &&
        !p.rings.slice(1).some((hole) => inRing(lng, lat, hole)),
    )
  }

  /** A point drawn evenly over the country's land, so big parts get more points. */
  sample(random) {
    let pick = random() * this.totalWeight
    let part = this.parts[this.parts.length - 1]
    for (const candidate of this.parts) {
      pick -= candidate.weight
      if (pick <= 0) {
        part = candidate
        break
      }
    }
    const sinMin = Math.sin(part.minLat * TO_RAD)
    const sinMax = Math.sin(part.maxLat * TO_RAD)
    for (let attempt = 0; attempt < 200; attempt++) {
      const lng = part.minLng + random() * (part.maxLng - part.minLng)
      // Even in sin(latitude), so points do not bunch up towards the poles.
      const lat = Math.asin(sinMin + random() * (sinMax - sinMin)) / TO_RAD
      if (this.contains(lng, lat)) return [lat, lng]
    }
    return null
  }

  /** A point within `radius` degrees of a centre that still falls on this country's land. */
  sampleNear(random, lat0, lng0, radius) {
    const stretch = 1 / Math.max(0.2, Math.cos(lat0 * TO_RAD))
    for (let attempt = 0; attempt < 60; attempt++) {
      const r = radius * Math.sqrt(random())
      const angle = random() * 2 * Math.PI
      const lat = lat0 + r * Math.sin(angle)
      const lng = lng0 + r * Math.cos(angle) * stretch
      if (this.contains(lng, lat)) return [lat, lng]
    }
    return null
  }
}

async function loadTerritories() {
  if (!existsSync(BORDERS_FILE)) {
    await mkdir(CACHE_DIR, { recursive: true })
    const res = await fetch(BORDERS_URL, { signal: AbortSignal.timeout(180_000) })
    if (!res.ok) throw new Error(`${BORDERS_URL} responded ${res.status}`)
    await writeFile(BORDERS_FILE, Buffer.from(await res.arrayBuffer()))
  }
  const { features } = JSON.parse(await readFile(BORDERS_FILE, 'utf8'))
  const territories = new Map()
  for (const feature of features) {
    const code = feature.properties.ISO_A2_EH
    if (code && code !== '-99' && feature.geometry) {
      territories.set(code, new Territory(feature.geometry))
    }
  }
  return territories
}

async function buildRadio() {
  let raw = null
  let lastError
  for (const mirror of RADIO_MIRRORS) {
    try {
      raw = await getJson(`https://${mirror}.api.radio-browser.info${RADIO_QUERY}`)
      if (raw.length) break
    } catch (error) {
      lastError = error
    }
  }
  if (!raw?.length) throw lastError ?? new Error('Radio Browser returned no stations')

  // Keep one entry per stream address; the list is ordered by popularity.
  const seen = new Set()
  const stations = raw.filter((s) => {
    const ok =
      (s.name ?? '').trim() && /^https?:\/\//i.test(s.url_resolved ?? '') && s.countrycode
    if (!ok || seen.has(s.url_resolved)) return false
    seen.add(s.url_resolved)
    s.countrycode = s.countrycode.toUpperCase()
    return true
  })

  // Only about a third of the directory has a usable position of its own.
  // Everything else is placed inside its country's real borders:
  //   - no coordinates but a known region: spread around that region;
  //   - no coordinates and no region: spread evenly over the whole country;
  //   - many stations on one identical point: fanned out around it, or over
  //     the country when the point is just the middle-of-the-country default.
  // Placement is seeded by station id, so rebuilding does not move the dots.
  const territories = await loadTerritories()
  const misplaced = findMisplaced(stations)
  const isLocated = (s) => hasCoordinates(s) && !misplaced.has(s.stationuuid)

  const stacks = new Map()
  for (const s of stations) {
    if (isLocated(s)) stacks.set(pointKey(s), (stacks.get(pointKey(s)) ?? 0) + 1)
  }
  const stackSize = (s) => stacks.get(pointKey(s)) ?? 1
  const isCountryDefault = (s) =>
    stackSize(s) >= COUNTRY_DEFAULT_STACK && !(s.state ?? '').trim()

  // Where each named region is, judged from its stations that do have a position.
  const regionPoints = new Map()
  const countryPoints = new Map()
  for (const s of stations) {
    if (!isLocated(s) || isCountryDefault(s)) continue
    const at = [Number(s.geo_lat), Number(s.geo_long)]
    if ((s.state ?? '').trim()) {
      if (!regionPoints.has(stateKey(s))) regionPoints.set(stateKey(s), [])
      regionPoints.get(stateKey(s)).push(at)
    }
    if (!countryPoints.has(s.countrycode)) countryPoints.set(s.countrycode, [])
    countryPoints.get(s.countrycode).push(at)
  }
  const regions = new Map()
  for (const [key, points] of regionPoints) {
    const lat = median(points.map((p) => p[0]))
    const lng = median(points.map((p) => p[1]))
    const spread = points.map((p) => Math.hypot(p[0] - lat, p[1] - lng)).sort((a, b) => a - b)
    // At least a city-sized disc, at most a large-state-sized one.
    const radius = Math.min(3, Math.max(0.5, spread[Math.floor(spread.length * 0.9)] * 1.2))
    regions.set(key, { lat, lng, radius })
  }

  /** Picks a position for a station that has none of its own, or null. */
  function place(s, random) {
    const land = territories.get(s.countrycode)
    const region = regions.get(stateKey(s))
    if (region) {
      const near = land
        ? land.sampleNear(random, region.lat, region.lng, region.radius)
        : [
            region.lat + (random() - 0.5) * region.radius,
            region.lng + (random() - 0.5) * region.radius,
          ]
      if (near) return near
    }
    const anywhere = land?.sample(random)
    if (anywhere) return anywhere
    // No border data (very small territories): stay close to a known station.
    const known = countryPoints.get(s.countrycode)
    if (!known) return null
    const anchor = known[Math.floor(random() * known.length)]
    return [anchor[0] + (random() - 0.5) * 0.16, anchor[1] + (random() - 0.5) * 0.16]
  }

  const rows = []
  let located = 0
  let fanned = 0
  let placed = 0
  let unplaceable = 0
  for (const s of stations) {
    const random = seeded(s.stationuuid)
    let at
    let approx = 1
    if (isLocated(s) && stackSize(s) < STACK_MIN) {
      at = [Number(s.geo_lat), Number(s.geo_long)]
      approx = 0
      located++
    } else if (isLocated(s) && !isCountryDefault(s)) {
      // A shared city-centre point: fan the stations out around it.
      const lat = Number(s.geo_lat)
      const lng = Number(s.geo_long)
      const radius = Math.min(0.4, 0.04 * Math.sqrt(stackSize(s)))
      at = territories.get(s.countrycode)?.sampleNear(random, lat, lng, radius) ?? [
        lat + (random() - 0.5) * radius,
        lng + (random() - 0.5) * radius,
      ]
      fanned++
    } else {
      at = place(s, random)
      if (!at) {
        unplaceable++
        continue
      }
      placed++
    }
    const lat = Math.max(-85, Math.min(85, at[0]))
    const lng = at[1]
    // Row layout is mirrored by StationRow in src/lib/types.ts.
    rows.push([
      s.stationuuid,
      s.name.trim().slice(0, 80),
      s.url_resolved,
      s.countrycode,
      (s.state ?? '').trim(),
      (s.tags ?? '').split(',').slice(0, 4).join(','),
      // Only https icons: http ones would be blocked as mixed content.
      /^https:\/\//i.test(s.favicon ?? '') ? s.favicon : '',
      round(lat),
      round(lng),
      s.codec ?? '',
      Number(s.bitrate) || 0,
      s.hls ? 1 : 0,
      approx,
      languagesOf(s.language),
    ])
  }

  await writeFile(RADIO_FILE, JSON.stringify(rows))
  console.log(
    `radio: ${rows.length} stations: ${located} at their own position, ${fanned} fanned out from a shared point, ${placed} placed within their region or country, ${unplaceable} dropped (no border data and no located station); ${misplaced.size} had implausible coordinates`,
  )
}

async function buildTv() {
  const [channels, streams] = await Promise.all([
    getJson(`${IPTV_API}/channels.json`),
    getJson(`${IPTV_API}/streams.json`),
  ])

  const urls = new Map()
  for (const s of streams) {
    if (!s.channel) continue
    // A browser cannot send a custom Referer or User-Agent, and cannot load
    // plain-http HLS from an https page, so those streams would never play.
    if (s.referrer || s.user_agent) continue
    if (!/^https:\/\/.+\.m3u8(\?|$)/i.test(s.url)) continue
    const list = urls.get(s.channel) ?? []
    if (list.length < MAX_STREAMS_PER_CHANNEL && !list.includes(s.url)) list.push(s.url)
    urls.set(s.channel, list)
  }

  const rows = []
  for (const c of channels) {
    const u = urls.get(c.id)
    if (!u || c.is_nsfw || c.closed || !c.country) continue
    rows.push({
      id: c.id,
      n: c.name,
      cc: c.country.toUpperCase(),
      cat: (c.categories ?? []).slice(0, 3),
      u,
    })
  }
  rows.sort((a, b) => a.n.localeCompare(b.n))

  await writeFile(TV_FILE, JSON.stringify(rows))
  console.log(`tv: ${rows.length} channels`)
}

const ifMissing = process.argv.includes('--if-missing')
await mkdir(OUT_DIR, { recursive: true })
const jobs = []
if (!ifMissing || !existsSync(RADIO_FILE)) jobs.push(buildRadio())
if (!ifMissing || !existsSync(TV_FILE)) jobs.push(buildTv())
await Promise.all(jobs)
