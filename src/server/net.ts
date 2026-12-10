/**
 * Shared guards for the routes that fetch a visitor-supplied address.
 * They keep those routes from being pointed at private networks.
 *
 * Limits of this check: it judges the address as written. A public hostname
 * that resolves to a private address is not caught here. On Cloudflare Workers
 * that is harmless, because a Worker cannot reach your private network. If you
 * host Babwave elsewhere, also block private ranges at the network level.
 */

const MAX_REDIRECTS = 3
const MAX_URL_LENGTH = 2048
/** How long an upstream may take to start answering. */
export const CONNECT_TIMEOUT_MS = 10_000

function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host.includes('.')) return false
  if (/\.(localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(host)) return false
  // IPv6 literals are rejected outright; streams and playlists do not need them.
  if (host.includes(':') || host.startsWith('[')) return false

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!ipv4) return true
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false
  if (a === 169 && b === 254) return false
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 168) return false
  if (a === 100 && b >= 64 && b <= 127) return false
  if (a === 198 && (b === 18 || b === 19)) return false
  return true
}

/** Returns the URL only if it is plain http(s) to a public host. */
export function parsePublicUrl(raw: string | null): URL | null {
  if (!raw || raw.length > MAX_URL_LENGTH) return null
  try {
    // The URL parser normalises odd spellings (decimal or hex addresses,
    // trailing dots, mixed case) before the host is checked.
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    return isPublicHost(url.hostname) ? url : null
  } catch {
    return null
  }
}

/**
 * Fetches a public URL, following redirects by hand so every hop is checked.
 * Gives up if the upstream has not started answering within the connect
 * timeout, or when `signal` aborts. Returns null when the target cannot be
 * reached or redirects somewhere unsafe.
 *
 * The returned response's body keeps streaming after this resolves; abort
 * `signal` to stop it.
 */
export async function fetchPublic(
  start: URL,
  init: { signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<Response | null> {
  const abort = new AbortController()
  const onOuterAbort = () => abort.abort()
  init.signal?.addEventListener('abort', onOuterAbort)
  if (init.signal?.aborted) abort.abort()
  const timer = setTimeout(() => abort.abort(), CONNECT_TIMEOUT_MS)

  let target = start
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(target, {
        redirect: 'manual',
        signal: abort.signal,
        headers: { 'user-agent': 'babwave/0.1', ...init.headers },
      })
      const location = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel()
        const next = parsePublicUrl(new URL(location, target).toString())
        if (!next) return null
        target = next
        continue
      }
      return res
    }
    return null
  } catch {
    return null
  } finally {
    // Headers have arrived (or we gave up): the connect timeout no longer applies.
    clearTimeout(timer)
  }
}
