import { useEffect, useRef, useState } from 'react'
import { Map as GlMap, Marker, setWorkerUrl } from 'maplibre-gl'
import type { GeoJSONSource, ImageSource, StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { route } from '#/lib/geo'
import { nightPixels, sunPosition } from '#/lib/sun'
import type { MediaKind } from '#/lib/types'

export interface GlobePoint {
  id: string
  lat: number
  lng: number
  /** Relative size, e.g. how many channels a country dot stands for. */
  weight?: number
}

export interface LngLat {
  lat: number
  lng: number
}

interface GlobeProps {
  points: GlobePoint[]
  mode: MediaKind
  /** Where the thing currently playing is, shown as a ring. */
  active: LngLat | null
  /** Change this object to fly the camera somewhere. */
  focus: LngLat | null
  /** Called with the ids under a click, nearest first. */
  onPick: (ids: string[]) => void
  /**
   * Called when the visitor stops moving the globe, with the ids inside the
   * centre ring, nearest first. Not called for camera moves the app makes.
   */
  onSettle: (ids: string[]) => void
  /** Called when the visitor starts dragging or zooming the globe. */
  onVisitorMove: () => void
  /** Tile address of a rain radar layer to draw, or null for none. */
  rainTiles: string | null
  /** While true the globe turns slowly by itself. */
  drift: boolean
  /** Shade the half of the world where it is night right now. */
  night: boolean
  /**
   * When set, a click anywhere reports that position here instead of picking
   * stations, and spinning the globe tunes nothing. Used by the guessing game.
   */
  onGuess: ((at: LngLat) => void) | null
  /** Stations other people are listening to right now; each gets a pulsing ring. */
  live: LngLat[]
  /** Places to mark and join with a line: a guess and its answer, or a journey's stops. */
  trail: LngLat[] | null
  /** Receives functions the page can call on the globe. */
  apiRef: React.RefObject<GlobeApi | null>
}

export interface GlobeApi {
  /** A JPEG data URL of what the globe currently shows, or null if unavailable. */
  snapshot: () => Promise<string | null>
  /** Pulls back to show the whole globe, turned to face `lng`. */
  overview: (lng: number) => void
}

// MapLibre 6 ships its worker as a separate module; point it at the bundled copy.
setWorkerUrl(workerUrl)

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
const PICK_RADIUS_PX = 12
/** Radius of the centre ring; keep in step with `.reticle` in styles.css. */
export const SETTLE_RADIUS_PX = 40
const SETTLE_DELAY_MS = 350
const MAX_PICKED = 60

const STYLE: StyleSpecification = {
  version: 8,
  projection: { type: 'globe' },
  sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
  sources: {
    imagery: {
      type: 'raster',
      tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 17,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
    labels: {
      type: 'raster',
      tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 12,
    },
    points: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    active: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    trail: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  },
  layers: [
    {
      id: 'imagery',
      type: 'raster',
      source: 'imagery',
      // Dim and desaturate the imagery so the station lights carry the picture.
      paint: { 'raster-saturation': -0.35, 'raster-brightness-max': 0.72, 'raster-contrast': 0.1 },
    },
    { id: 'labels', type: 'raster', source: 'labels', minzoom: 2.5, paint: { 'raster-opacity': 0.8 } },
    {
      id: 'points-glow',
      type: 'circle',
      source: 'points',
      paint: {
        'circle-color': ['match', ['get', 'k'], 'tv', '#7cd4ff', '#ffb347'],
        'circle-blur': 1,
        // With ~66k stations, dense regions would burn out to a solid blob, so
        // the glow only appears once the view is close enough to tell dots apart.
        'circle-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0, 7, 0.22, 10, 0.35],
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          0, ['+', 4, ['*', 4, ['ln', ['get', 'w']]]],
          8, ['+', 14, ['*', 5, ['ln', ['get', 'w']]]],
        ],
      },
    },
    {
      id: 'points',
      type: 'circle',
      source: 'points',
      paint: {
        'circle-color': ['match', ['get', 'k'], 'tv', '#c9ecff', '#ffd9a0'],
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          0, ['+', 0.9, ['*', 1.9, ['ln', ['get', 'w']]]],
          4, ['+', 1.3, ['*', 2, ['ln', ['get', 'w']]]],
          7, ['+', 2.6, ['*', 2, ['ln', ['get', 'w']]]],
          12, ['+', 7, ['*', 2, ['ln', ['get', 'w']]]],
        ],
      },
    },
    {
      id: 'trail-line',
      type: 'line',
      source: 'trail',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-dasharray': [1, 2.5], 'line-opacity': 0.85 },
    },
    {
      id: 'trail-stops',
      type: 'circle',
      source: 'trail',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 6,
        'circle-color': ['case', ['get', 'last'], '#ffb347', '#ffffff'],
        'circle-stroke-color': '#06080d',
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'active',
      type: 'circle',
      source: 'active',
      paint: {
        'circle-radius': 13,
        'circle-color': 'rgba(255,255,255,0.08)',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    },
  ],
}

export default function Globe({
  points,
  mode,
  active,
  focus,
  onPick,
  onSettle,
  onVisitorMove,
  rainTiles,
  drift,
  night,
  onGuess,
  live,
  trail,
  apiRef,
}: GlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<GlMap | null>(null)
  const spinningRef = useRef(false)
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const onSettleRef = useRef(onSettle)
  onSettleRef.current = onSettle
  const onVisitorMoveRef = useRef(onVisitorMove)
  onVisitorMoveRef.current = onVisitorMove
  const onGuessRef = useRef(onGuess)
  onGuessRef.current = onGuess
  const spinRef = useRef<() => void>(() => {})
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new GlMap({
      container,
      style: STYLE,
      center: [12, 28],
      zoom: window.innerWidth < 768 ? 0.9 : 1.7,
      minZoom: 0.6,
      maxZoom: 14,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    })
    mapRef.current = map
    map.touchZoomRotate.disableRotation()

    // Drift slowly until the visitor takes over.
    const spin = () => {
      if (!spinningRef.current) return
      const centre = map.getCenter()
      map.easeTo({
        center: [centre.lng + 24, centre.lat],
        duration: 14_000,
        easing: (t) => t,
      })
    }
    const stopSpin = () => {
      if (!spinningRef.current) return
      spinningRef.current = false
      map.stop()
    }
    spinRef.current = spin
    spinningRef.current = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

    apiRef.current = {
      snapshot: () =>
        new Promise((resolve) => {
          // The drawing buffer is only readable during a render, so ask for
          // one and read the canvas inside it.
          map.once('render', () => {
            try {
              resolve(map.getCanvas().toDataURL('image/jpeg', 0.92))
            } catch {
              resolve(null)
            }
          })
          map.triggerRepaint()
        }),
      overview: (lng) => {
        spinningRef.current = false
        map.flyTo({
          center: [lng, 20],
          zoom: window.innerWidth < 768 ? 0.9 : 1.7,
          duration: 1600,
          essential: false,
        })
      },
    }
    map.on('moveend', spin)
    container.addEventListener('pointerdown', stopSpin)
    container.addEventListener('wheel', stopSpin, { passive: true })

    map.on('load', () => {
      setReady(true)
      spin()
    })

    /** Ids of the points within `radius` pixels of a screen position, nearest first. */
    const idsNear = (x: number, y: number, radius: number): string[] => {
      const hits = map.queryRenderedFeatures(
        [
          [x - radius, y - radius],
          [x + radius, y + radius],
        ],
        { layers: ['points'] },
      )
      const nearest = new Map<string, number>()
      for (const hit of hits) {
        if (hit.geometry.type !== 'Point') continue
        const id = String(hit.properties.id)
        const [lng, lat] = hit.geometry.coordinates
        const at = map.project([lng, lat])
        const distance = Math.hypot(at.x - x, at.y - y)
        if (distance <= radius && distance < (nearest.get(id) ?? Infinity)) {
          nearest.set(id, distance)
        }
      }
      return [...nearest.entries()]
        .sort((a, b) => a[1] - b[1])
        .slice(0, MAX_PICKED)
        .map(([id]) => id)
    }

    map.on('click', (event) => {
      if (onGuessRef.current) return onGuessRef.current({ lat: event.lngLat.lat, lng: event.lngLat.lng })
      const ids = idsNear(event.point.x, event.point.y, PICK_RADIUS_PX)
      if (ids.length) onPickRef.current(ids)
    })

    // Tune-as-you-spin: once the visitor lets go and the globe comes to rest,
    // report what sits inside the centre ring. Only moves the visitor made
    // count, so the idle drift and our own fly-to animations stay silent.
    let movedByVisitor = false
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    const markVisitorMove = (event: { originalEvent?: unknown }) => {
      if (!event.originalEvent) return
      if (!movedByVisitor) onVisitorMoveRef.current()
      movedByVisitor = true
    }
    map.on('dragstart', markVisitorMove)
    map.on('zoomstart', markVisitorMove)
    map.on('movestart', () => clearTimeout(settleTimer))
    map.on('moveend', () => {
      if (!movedByVisitor) return
      settleTimer = setTimeout(() => {
        movedByVisitor = false
        if (onGuessRef.current) return
        const { width, height } = map.getCanvas().getBoundingClientRect()
        onSettleRef.current(idsNear(width / 2, height / 2, SETTLE_RADIUS_PX))
      }, SETTLE_DELAY_MS)
    })

    map.on('mouseenter', 'points', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'points', () => {
      map.getCanvas().style.cursor = ''
    })

    return () => {
      clearTimeout(settleTimer)
      apiRef.current = null
      container.removeEventListener('pointerdown', stopSpin)
      container.removeEventListener('wheel', stopSpin)
      mapRef.current = null
      map.remove()
    }
    // The map is created once; callbacks are read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return
    mapRef.current?.getSource<GeoJSONSource>('points')?.setData({
      type: 'FeatureCollection',
      features: points.map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: { id: p.id, k: mode, w: Math.max(1, p.weight ?? 1) },
      })),
    })
  }, [ready, points, mode])

  useEffect(() => {
    if (!ready) return
    mapRef.current?.getSource<GeoJSONSource>('active')?.setData({
      type: 'FeatureCollection',
      features: active
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [active.lng, active.lat] },
              properties: {},
            },
          ]
        : [],
    })
  }, [ready, active])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focus) return
    spinningRef.current = false
    map.flyTo({
      center: [focus.lng, focus.lat],
      zoom: Math.max(map.getZoom(), 4.5),
      duration: 1800,
      essential: false,
    })
  }, [ready, focus])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    if (map.getLayer('rain')) map.removeLayer('rain')
    if (map.getSource('rain')) map.removeSource('rain')
    if (!rainTiles) return
    map.addSource('rain', {
      type: 'raster',
      tiles: [rainTiles],
      tileSize: 256,
      // RainViewer's free radar tiles stop at zoom 7; MapLibre stretches them beyond.
      maxzoom: 7,
      attribution: 'Radar © RainViewer',
    })
    map.addLayer(
      { id: 'rain', type: 'raster', source: 'rain', paint: { 'raster-opacity': 0.75 } },
      'points-glow',
    )
  }, [ready, rainTiles])

  // Day and night: a picture of the night side laid over the imagery, redrawn
  // every minute as the earth turns.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !night) return
    const SIZE = 256
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d')
    if (!context) return
    const draw = () => {
      const image = context.createImageData(SIZE, SIZE)
      image.data.set(nightPixels(sunPosition(new Date()), SIZE))
      context.putImageData(image, 0, 0)
      return canvas.toDataURL('image/png')
    }
    map.addSource('night', {
      type: 'image',
      url: draw(),
      coordinates: [
        [-180, 85.0511],
        [180, 85.0511],
        [180, -85.0511],
        [-180, -85.0511],
      ],
    })
    map.addLayer(
      { id: 'night', type: 'raster', source: 'night', paint: { 'raster-fade-duration': 0 } },
      'labels',
    )
    const timer = setInterval(() => {
      map.getSource<ImageSource>('night')?.updateImage({ url: draw() })
    }, 60_000)
    return () => {
      clearInterval(timer)
      // The map may already be gone when the page is being torn down.
      if (mapRef.current !== map) return
      if (map.getLayer('night')) map.removeLayer('night')
      if (map.getSource('night')) map.removeSource('night')
    }
  }, [ready, night])

  // A handful of animated rings is cheap as HTML; animating a map layer would
  // redraw all 66,000 lights on every frame.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !live.length) return
    const markers = live.slice(0, 40).map((at) => {
      const element = document.createElement('div')
      element.className = 'live-pulse'
      return new Marker({ element, opacityWhenCovered: '0' }).setLngLat([at.lng, at.lat]).addTo(map)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [ready, live])

  useEffect(() => {
    if (!ready) return
    const stops = trail ?? []
    // Draw each leg along the shortest route, as an aircraft would fly it.
    const line = stops.flatMap((stop, i) =>
      i === 0 ? [] : route(stops[i - 1], stop, 32).map((p) => [p.lng, p.lat]),
    )
    // Keep longitudes continuous so a leg across the date line is not drawn the long way round.
    for (let i = 1; i < line.length; i++) {
      while (line[i][0] - line[i - 1][0] > 180) line[i][0] -= 360
      while (line[i][0] - line[i - 1][0] < -180) line[i][0] += 360
    }
    mapRef.current?.getSource<GeoJSONSource>('trail')?.setData({
      type: 'FeatureCollection',
      features: [
        ...(line.length ? [{ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: line }, properties: {} }] : []),
        ...stops.map((stop, i) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [stop.lng, stop.lat] },
          properties: { last: i === stops.length - 1 },
        })),
      ],
    })
  }, [ready, trail])

  useEffect(() => {
    if (!ready || !drift) return
    spinningRef.current = true
    spinRef.current()
    return () => {
      spinningRef.current = false
      mapRef.current?.stop()
    }
  }, [ready, drift])

  // MapLibre sets `position: relative` on its container, so size it from a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="size-full" aria-label="Globe of live stations" />
    </div>
  )
}
