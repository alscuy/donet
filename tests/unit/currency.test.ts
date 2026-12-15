import { describe, expect, it } from 'vitest'
import {
  CURRENCY_CODES,
  formatCompactMoney,
  formatMoney,
} from '/shared/currencies.ts'
import { convertToIdr } from '/server/src/services/currency.ts'

describe('currency helpers', () => {
  it('lists every supported currency exactly once', () => {
    expect(CURRENCY_CODES).toEqual(['IDR', 'USD', 'MYR', 'SGD', 'EUR', 'GBP', 'JPY'])
    expect(new Set(CURRENCY_CODES).size).toBe(CURRENCY_CODES.length)
  })

  it('formats IDR without decimals and USD with decimals', () => {
    expect(formatMoney(50000, 'IDR')).toContain('Rp')
    expect(formatMoney(50000, 'IDR')).not.toContain(',00')
    expect(formatMoney(12.5, 'USD')).toContain('12.50')
  })

  it('formats compact values for stat display', () => {
    expect(formatCompactMoney(1_250_000, 'IDR').length).toBeGreaterThan(0)
    expect(formatCompactMoney(0, 'IDR')).toMatch(/^IDR/)
  })

  it('converts foreign amounts to IDR and rounds to whole rupiah', () => {
    expect(convertToIdr(10, 16250)).toBe(162500)
    expect(convertToIdr(1.2345, 1000)).toBe(1235)
    expect(convertToIdr(0, 16250)).toBe(0)
  })
})
