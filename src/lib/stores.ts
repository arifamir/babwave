import { useCallback, useMemo } from 'react'
import { createLocalFlag, createLocalList } from './local-store'
import type { MediaItem } from './types'

/** Stations the visitor chose to hide (e.g. broken ones), by id. */
const hiddenStore = createLocalList<string>('babwave:hidden')

export function useHidden() {
  const ids = hiddenStore.useList()
  const hidden = useMemo(() => new Set(ids), [ids])
  const hide = useCallback((id: string) => {
    const current = hiddenStore.read()
    if (!current.includes(id)) hiddenStore.write([...current, id])
  }, [])
  const restoreAll = useCallback(() => hiddenStore.write([]), [])
  return { hidden, hide, restoreAll }
}

/** Stations the visitor added by hand: a name and a stream address. */
const mineStore = createLocalList<MediaItem>('babwave:mine')

export function useMyStations() {
  const stations = mineStore.useList()

  const add = useCallback((name: string, url: string) => {
    const video = /\.(m3u8|mpd|ts|mp4|mkv|webm)(\?|$)/i.test(url)
    const item: MediaItem = {
      kind: video ? 'tv' : 'radio',
      id: `mine-${Date.now().toString(36)}`,
      name: name.trim().slice(0, 120),
      place: 'My stations',
      cc: '',
      tags: [],
      urls: [url],
      lat: 0,
      lng: 0,
      nowhere: true,
      hls: /\.m3u8(\?|$)/i.test(url),
      hay: name.toLowerCase(),
    }
    mineStore.write([item, ...mineStore.read()])
  }, [])

  const remove = useCallback((id: string) => {
    mineStore.write(mineStore.read().filter((item) => item.id !== id))
  }, [])

  return { stations, add, remove }
}

export interface Alarm {
  id: string
  /** 24-hour local time, "07:30". */
  time: string
  item: MediaItem
  enabled: boolean
  /** Local date (YYYY-MM-DD) it last went off, so it rings once a day. */
  lastFired?: string
}

const alarmStore = createLocalList<Alarm>('babwave:alarms')

export function useAlarms() {
  const alarms = alarmStore.useList()

  const add = useCallback((time: string, item: MediaItem) => {
    const alarm: Alarm = { id: `al-${Date.now().toString(36)}`, time, item, enabled: true }
    alarmStore.write([...alarmStore.read(), alarm].sort((a, b) => a.time.localeCompare(b.time)))
  }, [])

  const update = useCallback((id: string, patch: Partial<Alarm>) => {
    alarmStore.write(alarmStore.read().map((a) => (a.id === id ? { ...a, ...patch } : a)))
  }, [])

  const remove = useCallback((id: string) => {
    alarmStore.write(alarmStore.read().filter((a) => a.id !== id))
  }, [])

  return { alarms, add, update, remove }
}

export const readAlarms = alarmStore.read
export const markAlarmFired = (id: string, date: string) =>
  alarmStore.write(alarmStore.read().map((a) => (a.id === id ? { ...a, lastFired: date } : a)))

/** What was listened to lately, newest first. */
const historyStore = createLocalList<MediaItem>('babwave:history')
const HISTORY_SIZE = 50

/** Countries heard so far, as ISO codes: the visitor's "passport". */
const passportStore = createLocalList<string>('babwave:passport')

/** Call when something has actually started playing. */
export function recordListen(item: MediaItem) {
  const rest = historyStore.read().filter((entry) => entry.id !== item.id)
  historyStore.write([item, ...rest].slice(0, HISTORY_SIZE))
  if (item.cc && !passportStore.read().includes(item.cc)) {
    passportStore.write([...passportStore.read(), item.cc])
  }
}

export function useHistory() {
  const history = historyStore.useList()
  const clear = useCallback(() => historyStore.write([]), [])
  return { history, clear }
}

export const usePassport = passportStore.useList

/** Whether the globe shades its night side. */
export const nightFlag = createLocalFlag('babwave:night', true)

/** Best "Guess where" score so far, kept as a one-item list. */
const bestScoreStore = createLocalList<number>('babwave:guess-best')
export const useBestScore = () => bestScoreStore.useList()[0] ?? 0
export const saveBestScore = (score: number) => {
  if (score > (bestScoreStore.read()[0] ?? 0)) bestScoreStore.write([score])
}
