import { describe, expect, it } from 'vitest'
import { hmacSha256, maskEmail, newReference, numericCode, randomToken, safeEqual, sha256 } from '/server/src/lib/crypto.ts'

describe('crypto helpers', () => {
  it('computes the standard HMAC-SHA256 test vector', () => {
    expect(hmacSha256('key', 'The quick brown fox jumps over the lazy dog')).toBe(
      'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
    )
  })

  it('computes a stable sha256 digest', () => {
    expect(sha256('donet')).toMatch(/^[a-f0-9]{64}$/)
    expect(sha256('donet')).toBe(sha256('donet'))
    expect(sha256('donet')).not.toBe(sha256('donet '))
  })

  it('compares secrets without throwing on length mismatch', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
  })

  it('masks email local parts for public output', () => {
    expect(maskEmail('nova@donet.app')).toBe('no••@donet.app')
    expect(maskEmail('a@donet.app')).toBe('a••@donet.app')
    expect(maskEmail(null)).toBeNull()
    expect(maskEmail('invalid')).toBe('•••')
  })

  it('generates prefixed unique references', () => {
    const first = newReference('DNT')
    const second = newReference('DNT')
    expect(first).toMatch(/^DNT-[0-9A-Z]+-[0-9A-F]{6}$/)
    expect(first).not.toBe(second)
    expect(newReference('PAY')).toMatch(/^PAY-/)
  })

  it('generates six-digit OTP codes', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(numericCode()).toMatch(/^\d{6}$/)
    }
    expect(numericCode(4)).toMatch(/^\d{4}$/)
  })

  it('generates non-empty url-safe tokens', () => {
    expect(randomToken(24)).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(randomToken(24)).not.toBe(randomToken(24))
  })
})
