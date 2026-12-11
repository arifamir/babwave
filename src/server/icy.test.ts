import { describe, expect, it } from 'vitest'
import { parseStreamTitle, readStreamTitle } from './icy'

const encode = (text: string) => new TextEncoder().encode(text)

/** A fake stream: `interval` bytes of audio, then one metadata block, in small chunks. */
function stream(interval: number, meta: string, chunkSize = 7): ReadableStream<Uint8Array> {
  const block = encode(meta)
  const units = Math.ceil(block.length / 16)
  const bytes = new Uint8Array(interval + 1 + units * 16 + 50)
  bytes[interval] = units
  bytes.set(block, interval + 1)
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkSize) controller.enqueue(bytes.slice(i, i + chunkSize))
      controller.close()
    },
  })
}

describe('parseStreamTitle', () => {
  it('reads the title and ignores the rest', () => {
    expect(parseStreamTitle(encode("StreamTitle='Nina Simone - Sinnerman';StreamUrl='';"))).toBe(
      'Nina Simone - Sinnerman',
    )
  })

  it('keeps apostrophes inside a title', () => {
    expect(parseStreamTitle(encode("StreamTitle='Don't Stop';"))).toBe("Don't Stop")
  })

  it('falls back to Latin-1', () => {
    const latin1 = Uint8Array.from([...encode("StreamTitle='Caf"), 0xe9, ...encode("';")])
    expect(parseStreamTitle(latin1)).toBe('Café')
  })

  it('treats empty and placeholder titles as nothing', () => {
    expect(parseStreamTitle(encode("StreamTitle='';"))).toBeNull()
    expect(parseStreamTitle(encode("StreamTitle=' - ';"))).toBeNull()
    expect(parseStreamTitle(encode("StreamTitle='Unknown';"))).toBeNull()
  })
})

describe('readStreamTitle', () => {
  it('finds the block across chunk boundaries', async () => {
    expect(await readStreamTitle(stream(100, "StreamTitle='Artist - Song';"), 100)).toBe('Artist - Song')
  })

  it('returns null when the block is empty or the stream ends early', async () => {
    expect(await readStreamTitle(stream(100, ''), 100)).toBeNull()
    expect(await readStreamTitle(stream(100, "StreamTitle='x';"), 5000)).toBeNull()
  })
})
