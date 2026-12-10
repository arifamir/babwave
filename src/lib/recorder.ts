import { useCallback, useEffect, useRef, useState } from 'react'
import type { MediaItem } from './types'

/**
 * Records a radio stream by saving the broadcaster's own bytes.
 *
 * The stream is fetched a second time through /api/stream (a page cannot read
 * a cross-origin stream directly) and written to a file as it arrives, so the
 * recording is the original MP3/AAC/Ogg audio, not a re-encode. HLS streams
 * are made of separate segments and are not supported.
 */

const MAX_BYTES = 200 * 1024 * 1024
const PROGRESS_EVERY_MS = 500

const EXTENSIONS: [RegExp, string][] = [
  [/mpeg|mp3/i, 'mp3'],
  [/aac/i, 'aac'],
  [/ogg|opus/i, 'ogg'],
  [/flac/i, 'flac'],
]

export type Recording =
  | { phase: 'idle' }
  | { phase: 'recording'; itemId: string; startedAt: number; bytes: number }
  | { phase: 'ready'; url: string; file: File }
  | { phase: 'error'; message: string }

export function canRecord(item: MediaItem | null): item is MediaItem {
  const url = item?.urls[0]
  return !!url && item.kind === 'radio' && !item.hls && !/\.m3u8(\?|$)/i.test(url)
}

function stamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}`
}

export function useRecorder() {
  const [recording, setRecording] = useState<Recording>({ phase: 'idle' })
  const abortRef = useRef<AbortController | null>(null)
  const urlRef = useRef<string | null>(null)

  const forget = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
  }, [])

  const start = useCallback(
    async (item: MediaItem) => {
      forget()
      const abort = new AbortController()
      abortRef.current = abort
      const startedAt = Date.now()
      setRecording({ phase: 'recording', itemId: item.id, startedAt, bytes: 0 })

      const chunks: Uint8Array[] = []
      let bytes = 0
      let type = 'audio/mpeg'
      try {
        const res = await fetch(`/api/stream?url=${encodeURIComponent(item.urls[0])}`, {
          signal: abort.signal,
        })
        if (res.status === 429) {
          setRecording({ phase: 'error', message: 'Too many requests. Wait a minute and try again.' })
          return
        }
        if (!res.ok || !res.body) throw new Error('unreachable')
        type = res.headers.get('content-type')?.split(';')[0] ?? type

        const reader = res.body.getReader()
        let lastProgress = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          bytes += value.byteLength
          if (bytes >= MAX_BYTES) {
            abort.abort()
            break
          }
          if (Date.now() - lastProgress > PROGRESS_EVERY_MS) {
            lastProgress = Date.now()
            setRecording({ phase: 'recording', itemId: item.id, startedAt, bytes })
          }
        }
      } catch {
        // Stopping aborts the fetch, which lands here; whatever arrived is kept.
        if (!abort.signal.aborted) {
          setRecording({ phase: 'error', message: 'This station cannot be recorded right now.' })
          return
        }
      }

      if (!bytes) {
        setRecording({ phase: 'idle' })
        return
      }
      const extension = EXTENSIONS.find(([pattern]) => pattern.test(type))?.[1] ?? 'audio'
      const safeName = item.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Recording'
      const file = new File(chunks as BlobPart[], `${safeName} ${stamp(new Date(startedAt))}.${extension}`, {
        type,
      })
      urlRef.current = URL.createObjectURL(file)
      setRecording({ phase: 'ready', url: urlRef.current, file })
    },
    [forget],
  )

  /** Ends the capture; the recording then becomes `ready`. */
  const stop = useCallback(() => abortRef.current?.abort(), [])

  const dismiss = useCallback(() => {
    forget()
    setRecording({ phase: 'idle' })
  }, [forget])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      forget()
    },
    [forget],
  )

  return { recording, start, stop, dismiss }
}
