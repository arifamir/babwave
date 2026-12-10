import { describe, expect, it } from 'vitest'
import { FALLBACK_LIMITS, allowInMemory, clientKey, guard, isSameSite } from './guard'

const request = (headers: Record<string, string> = {}, url = 'https://babwave.example/api/stream') =>
  new Request(url, { headers })

describe('isSameSite', () => {
  it('allows our own pages and direct visits', () => {
    expect(isSameSite(request({ 'sec-fetch-site': 'same-origin' }))).toBe(true)
    expect(isSameSite(request({ 'sec-fetch-site': 'none' }))).toBe(true)
    expect(isSameSite(request())).toBe(true)
  })

  it('refuses requests a browser makes on behalf of another site', () => {
    expect(isSameSite(request({ 'sec-fetch-site': 'cross-site' }))).toBe(false)
    expect(isSameSite(request({ 'sec-fetch-site': 'same-site' }))).toBe(false)
  })

  it('falls back to the Origin header for browsers without fetch metadata', () => {
    expect(isSameSite(request({ origin: 'https://babwave.example' }))).toBe(true)
    expect(isSameSite(request({ origin: 'https://elsewhere.example' }))).toBe(false)
    expect(isSameSite(request({ origin: 'null' }))).toBe(false)
  })
})

describe('clientKey', () => {
  it('prefers the address Cloudflare reports', () => {
    expect(clientKey(request({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' }))).toBe('203.0.113.7')
    expect(clientKey(request({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }))).toBe('198.51.100.1')
    expect(clientKey(request())).toBe('unknown')
  })
})

describe('allowInMemory', () => {
  it('allows up to the limit, then refuses until the window passes', () => {
    const now = 1_000_000
    for (let i = 0; i < 3; i++) expect(allowInMemory('window-test', 3, now)).toBe(true)
    expect(allowInMemory('window-test', 3, now + 1_000)).toBe(false)
    expect(allowInMemory('window-test', 3, now + 61_000)).toBe(true)
  })

  it('counts each key separately', () => {
    expect(allowInMemory('key-a', 1, 5)).toBe(true)
    expect(allowInMemory('key-b', 1, 5)).toBe(true)
    expect(allowInMemory('key-a', 1, 6)).toBe(false)
  })
})

describe('guard', () => {
  it('answers 403 to another site and 429 once a visitor is over the limit', async () => {
    const crossSite = await guard(request({ 'sec-fetch-site': 'cross-site' }), 'test', [])
    expect(crossSite?.status).toBe(403)

    const visitor = { 'cf-connecting-ip': '203.0.113.99' }
    const limiters = [{ name: 'PLAYLIST_LIMITER' as const, perVisitor: true }]
    for (let i = 0; i < FALLBACK_LIMITS.PLAYLIST_LIMITER; i++) {
      expect(await guard(request(visitor), 'test', limiters)).toBeNull()
    }
    const refused = await guard(request(visitor), 'test', limiters)
    expect(refused?.status).toBe(429)
    expect(refused?.headers.get('retry-after')).toBe('60')
    expect(await refused?.json()).toMatchObject({ error: 'rate_limited' })

    // Someone else is unaffected.
    expect(await guard(request({ 'cf-connecting-ip': '203.0.113.100' }), 'test', limiters)).toBeNull()
  })
})
