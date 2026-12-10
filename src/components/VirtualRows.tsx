import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { MediaItem } from '#/lib/types'
import { MediaRow } from './MediaRow'

const ROW_HEIGHT = 56

interface VirtualRowsProps {
  items: MediaItem[]
  activeId: string | null
  playing: boolean
  isSaved: (id: string) => boolean
  onPlay: (item: MediaItem) => void
  onToggleSaved: (item: MediaItem) => void
  /** Shown above the rows and scrolls away with them. */
  header?: React.ReactNode
}

/**
 * A scrolling list that only renders the rows in view, so a list of 66,000
 * stations costs the same as a list of 20.
 */
export function VirtualRows({ items, header, ...row }: VirtualRowsProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  })

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto px-1.5 pb-2">
      {header}
      <ul className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((virtual) => {
          const item = items[virtual.index]
          return (
            <MediaRow
              key={item.id}
              item={item}
              active={item.id === row.activeId}
              playing={row.playing}
              saved={row.isSaved(item.id)}
              onPlay={row.onPlay}
              onToggleSaved={row.onToggleSaved}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: ROW_HEIGHT,
                transform: `translateY(${virtual.start}px)`,
              }}
            />
          )
        })}
      </ul>
    </div>
  )
}
