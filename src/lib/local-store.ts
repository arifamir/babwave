import { useSyncExternalStore } from 'react'

/**
 * A small list kept in localStorage and shared between components and tabs.
 * `EMPTY` is returned during server rendering, where there is no storage.
 */
export function createLocalList<T>(key: string) {
  const EMPTY: T[] = []
  let cache: T[] | null = null
  const listeners = new Set<() => void>()

  function read(): T[] {
    if (cache) return cache
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      cache = Array.isArray(parsed) ? (parsed as T[]) : []
    } catch {
      cache = []
    }
    return cache
  }

  /** Returns false when the browser refused to store the list (usually: full). */
  function write(next: T[]): boolean {
    cache = next
    let stored = true
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      stored = false
    }
    listeners.forEach((notify) => notify())
    return stored
  }

  function subscribe(notify: () => void) {
    listeners.add(notify)
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return
      cache = null
      notify()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(notify)
      window.removeEventListener('storage', onStorage)
    }
  }

  const useList = () => useSyncExternalStore(subscribe, read, () => EMPTY)

  return { read, write, useList }
}

/** An on/off preference kept in localStorage. Server rendering sees `fallback`. */
export function createLocalFlag(key: string, fallback: boolean) {
  const listeners = new Set<() => void>()
  const read = () => {
    try {
      const stored = localStorage.getItem(key)
      return stored === null ? fallback : stored === '1'
    } catch {
      return fallback
    }
  }
  const write = (value: boolean) => {
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      // Not persisted; it still applies until the page is closed.
    }
    listeners.forEach((notify) => notify())
  }
  const subscribe = (notify: () => void) => {
    listeners.add(notify)
    return () => listeners.delete(notify)
  }
  const useFlag = () => useSyncExternalStore(subscribe, read, () => fallback)
  return { read, write, useFlag }
}
