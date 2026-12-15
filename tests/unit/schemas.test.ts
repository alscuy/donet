import { describe, expect, it } from 'vitest'
import {
  OVERLAY_TYPES,
  donationSchema,
  overlaySlug,
  payoutAccountSchema,
  payoutRequestSchema,
  registerSchema,
  slugToOverlay,
  webhookEndpointSchema,
} from '/shared/schemas.ts'

describe('shared validation schemas', () => {
  it('accepts a valid registration payload', () => {
    const parsed = registerSchema.parse({
      name: 'Nova',
      email: 'nova@donet.app',
      username: 'nova_live',
      password: 'Creator123!',
      acceptTerms: true,
    })
    expect(parsed.username).toBe('nova_live')
  })

  it('rejects weak passwords, invalid usernames, and missing terms', () => {
    expect(registerSchema.safeParse({ name: 'Nova', email: 'nova@donet.app', username: 'nova', password: 'weakpass', acceptTerms: true }).success).toBe(false)
    expect(registerSchema.safeParse({ name: 'Nova', email: 'nova@donet.app', username: 'Nova Live', password: 'Creator123!', acceptTerms: true }).success).toBe(false)
    expect(registerSchema.safeParse({ name: 'Nova', email: 'not-an-email', username: 'nova', password: 'Creator123!', acceptTerms: true }).success).toBe(false)
    expect(registerSchema.safeParse({ name: 'Nova', email: 'nova@donet.app', username: 'nova', password: 'Creator123!' }).success).toBe(false)
  })

  it('coerces donation amounts and defaults currency to IDR', () => {
    const parsed = donationSchema.parse({ donorName: 'Bima', amount: '50000' })
    expect(parsed.amount).toBe(50000)
    expect(parsed.currency).toBe('IDR')
    expect(parsed.isAnonymous).toBe(false)
    expect(parsed.addToPlaylist).toBe(false)
  })

  it('rejects non-positive donations and malformed media URLs', () => {
    expect(donationSchema.safeParse({ donorName: 'Bima', amount: 0 }).success).toBe(false)
    expect(donationSchema.safeParse({ donorName: 'Bima', amount: -1 }).success).toBe(false)
    expect(donationSchema.safeParse({ donorName: 'Bima', amount: 50000, mediaUrl: 'nope' }).success).toBe(false)
  })

  it('enforces the payout minimum and account shape', () => {
    expect(payoutRequestSchema.safeParse({ payoutAccountId: 'acc_1', amount: 49999 }).success).toBe(false)
    expect(payoutRequestSchema.safeParse({ payoutAccountId: 'acc_1', amount: 50000 }).success).toBe(true)
    expect(payoutAccountSchema.safeParse({ type: 'CRYPTO', provider: 'BCA', accountNumber: '123', accountName: 'Nova' }).success).toBe(false)
    expect(payoutAccountSchema.safeParse({ type: 'BANK', provider: 'BCA', accountNumber: '1234567890', accountName: 'Nova' }).success).toBe(true)
  })

  it('requires at least one webhook event and a valid URL', () => {
    expect(webhookEndpointSchema.safeParse({ url: 'https://example.com/hook', events: [] }).success).toBe(false)
    expect(webhookEndpointSchema.safeParse({ url: 'ftp://example.com', events: ['donation.paid'] }).success).toBe(false)
    expect(webhookEndpointSchema.safeParse({ url: 'https://example.com/hook', events: ['donation.paid'] }).success).toBe(true)
  })

  it('maps every overlay type to a unique slug and back', () => {
    const slugs = OVERLAY_TYPES.map((type) => overlaySlug[type])
    expect(new Set(slugs).size).toBe(OVERLAY_TYPES.length)
    for (const type of OVERLAY_TYPES) {
      expect(slugToOverlay[overlaySlug[type]]).toBe(type)
    }
  })
})
