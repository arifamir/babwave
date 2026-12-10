import { useSyncExternalStore } from 'react'
import type { MediaItem } from './types'

/**
 * Google Cast, using Google's default media receiver (no registration
 * needed). Works in Chromium browsers; elsewhere the button is hidden.
 * The Cast library is only downloaded when someone first presses Cast.
 */

const SDK_URL = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'
const DEFAULT_RECEIVER = 'CC1AD845'

// The parts of the Cast sender API that we use.
interface CastSession {
  loadMedia: (request: unknown) => Promise<unknown>
  endSession: (stopCasting: boolean) => void
}
interface CastContext {
  setOptions: (options: { receiverApplicationId: string; autoJoinPolicy: string }) => void
  requestSession: () => Promise<unknown>
  getCurrentSession: () => CastSession | null
  addEventListener: (type: string, listener: (event: { sessionState: string }) => void) => void
}
interface CastGlobals {
  cast?: {
    framework: {
      CastContext: { getInstance: () => CastContext }
      CastContextEventType: { SESSION_STATE_CHANGED: string }
    }
  }
  chrome?: {
    cast?: {
      AutoJoinPolicy: { ORIGIN_SCOPED: string }
      media: {
        MediaInfo: new (url: string, type: string) => Record<string, unknown>
        GenericMediaMetadata: new () => Record<string, unknown>
        LoadRequest: new (info: unknown) => unknown
        StreamType: { LIVE: string }
      }
    }
  }
  __onGCastApiAvailable?: (available: boolean) => void
}
const globals = () => window as unknown as CastGlobals

let casting = false
const listeners = new Set<() => void>()
const setCasting = (value: boolean) => {
  casting = value
  listeners.forEach((notify) => notify())
}

let sdk: Promise<CastContext> | null = null
function loadSdk(): Promise<CastContext> {
  sdk ??= new Promise<CastContext>((resolve, reject) => {
    globals().__onGCastApiAvailable = (available) => {
      const framework = globals().cast?.framework
      const chromeCast = globals().chrome?.cast
      if (!available || !framework || !chromeCast) return reject(new Error('Cast is unavailable'))
      const context = framework.CastContext.getInstance()
      context.setOptions({
        receiverApplicationId: DEFAULT_RECEIVER,
        autoJoinPolicy: chromeCast.AutoJoinPolicy.ORIGIN_SCOPED,
      })
      context.addEventListener(framework.CastContextEventType.SESSION_STATE_CHANGED, (event) => {
        setCasting(event.sessionState === 'SESSION_STARTED' || event.sessionState === 'SESSION_RESUMED')
      })
      resolve(context)
    }
    const script = document.createElement('script')
    script.src = SDK_URL
    script.onerror = () => reject(new Error('Cast is unavailable'))
    document.head.appendChild(script)
  })
  sdk.catch(() => {
    sdk = null
  })
  return sdk
}

/** Cast needs Chrome's built-in support, which other browsers do not have. */
export function castSupported(): boolean {
  return typeof window !== 'undefined' && 'chrome' in window
}

/** Opens the device picker and plays the item there. Rejects if cancelled. */
export async function castItem(item: MediaItem): Promise<void> {
  const context = await loadSdk()
  if (!context.getCurrentSession()) await context.requestSession()
  const session = context.getCurrentSession()
  const media = globals().chrome?.cast?.media
  if (!session || !media) throw new Error('Cast is unavailable')

  const url = item.urls[0]
  const hls = item.hls || /\.m3u8(\?|$)/i.test(url)
  const info = new media.MediaInfo(url, hls ? 'application/x-mpegURL' : 'audio/mpeg')
  info.streamType = media.StreamType.LIVE
  const metadata = new media.GenericMediaMetadata()
  metadata.title = item.name
  metadata.subtitle = item.place
  if (item.icon?.startsWith('https://')) metadata.images = [{ url: item.icon }]
  info.metadata = metadata
  await session.loadMedia(new media.LoadRequest(info))
  setCasting(true)
}

export function stopCasting() {
  void sdk?.then((context) => context.getCurrentSession()?.endSession(true))
  setCasting(false)
}

export function useCasting(): boolean {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => casting,
    () => false,
  )
}
