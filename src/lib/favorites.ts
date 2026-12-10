import { useCallback } from 'react'
import { createLocalList } from './local-store'
import type { MediaItem } from './types'

const store = createLocalList<MediaItem>('babwave:saved')

/** Saved items are stored whole, so the list works before the catalogue loads. */
export function useFavorites() {
  const saved = store.useList()

  const isSaved = useCallback((id: string) => saved.some((item) => item.id === id), [saved])

  const toggle = useCallback((item: MediaItem) => {
    const current = store.read()
    store.write(
      current.some((s) => s.id === item.id)
        ? current.filter((s) => s.id !== item.id)
        : [item, ...current],
    )
  }, [])

  return { saved, isSaved, toggle }
}
