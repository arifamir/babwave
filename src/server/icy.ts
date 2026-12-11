/**
 * Reads the song title an Icecast or Shoutcast stream announces about itself.
 * Such streams weave a small text block into the audio every `icy-metaint`
 * bytes when asked to; we read up to the first block and hang up.
 */

/** Longest stretch of audio we will read through to reach the first title. */
export const MAX_META_INTERVAL = 256 * 1024

/** Pulls `StreamTitle` out of a metadata block; null when it is empty or junk. */
export function parseStreamTitle(block: Uint8Array): string | null {
  let text = new TextDecoder('utf-8').decode(block)
  // Many stations still send Latin-1; UTF-8 decoding leaves a tell-tale mark.
  if (text.includes('�')) text = new TextDecoder('latin1').decode(block)
  const match = /StreamTitle='([\s\S]*?)';/.exec(text)
  const title = match?.[1].replace(/\s+/g, ' ').trim() ?? ''
  if (title.length < 2 || /^[-–\s.]*$/.test(title) || /^(unknown|untitled|n\/a)$/i.test(title)) return null
  return title.slice(0, 140)
}

/**
 * Reads a stream body until the first metadata block and returns its title.
 * `interval` is the stream's `icy-metaint`. The body is always cancelled.
 */
export async function readStreamTitle(
  body: ReadableStream<Uint8Array>,
  interval: number,
): Promise<string | null> {
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let have = 0
  let need = interval + 1
  try {
    while (have < need) {
      const { done, value } = await reader.read()
      if (done) return null
      chunks.push(value)
      have += value.length
      if (need === interval + 1 && have >= need) {
        // The byte after the audio says how long the block is, in 16-byte units.
        need += byteAt(chunks, interval) * 16
        if (need === interval + 1) return null
      }
    }
    const all = new Uint8Array(have)
    let offset = 0
    for (const chunk of chunks) {
      all.set(chunk, offset)
      offset += chunk.length
    }
    return parseStreamTitle(all.subarray(interval + 1, need))
  } catch {
    return null
  } finally {
    void reader.cancel().catch(() => {})
  }
}

function byteAt(chunks: Uint8Array[], index: number): number {
  for (const chunk of chunks) {
    if (index < chunk.length) return chunk[index]
    index -= chunk.length
  }
  return 0
}
