import { describe, expect, it } from 'vitest'
import { parsePublicUrl } from './net'

describe('parsePublicUrl', () => {
  it('accepts ordinary public stream addresses', () => {
    expect(parsePublicUrl('http://stream.example.org:8000/live.mp3')?.hostname).toBe('stream.example.org')
    expect(parsePublicUrl('https://93.184.216.34/radio')?.hostname).toBe('93.184.216.34')
  })

  it.each([
    ['loopback name', 'http://localhost/x'],
    ['loopback address', 'http://127.0.0.1/x'],
    ['loopback written as a decimal number', 'http://2130706433/x'],
    ['loopback written in hex', 'http://0x7f.0.0.1/x'],
    ['private 10/8', 'http://10.1.2.3/x'],
    ['private 172.16/12', 'http://172.20.0.1/x'],
    ['private 192.168/16', 'http://192.168.1.1/x'],
    ['link-local, where cloud metadata lives', 'http://169.254.169.254/latest/meta-data'],
    ['carrier-grade NAT', 'http://100.64.0.1/x'],
    ['IPv6 literal', 'http://[::1]/x'],
    ['single-label host', 'http://intranet/x'],
    ['internal suffix', 'http://db.internal/x'],
    ['trailing dot on a local name', 'http://localhost./x'],
    ['credentials in the address', 'http://user:pass@example.org/x'],
    ['non-http scheme', 'file:///etc/passwd'],
    ['another non-http scheme', 'ftp://example.org/x'],
    ['not an address', 'not a url'],
  ])('refuses %s', (_label, url) => {
    expect(parsePublicUrl(url)).toBeNull()
  })

  it('refuses missing and oversized input', () => {
    expect(parsePublicUrl(null)).toBeNull()
    expect(parsePublicUrl('')).toBeNull()
    expect(parsePublicUrl(`http://example.org/${'a'.repeat(3000)}`)).toBeNull()
  })
})
