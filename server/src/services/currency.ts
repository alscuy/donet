import type { Currency } from '@prisma/client'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { num } from '../lib/serialize.js'

const FALLBACK_TO_IDR: Record<string, number> = {
  IDR: 1,
  USD: 16250,
  MYR: 3650,
  SGD: 12050,
  EUR: 17600,
  GBP: 20600,
  JPY: 105,
}

export type RateQuote = {
  currency: string
  rate: number
  source: string
  fetchedAt: Date
  fallback: boolean
}

export async function getRateToIdr(currency: string): Promise<RateQuote> {
  if (currency === 'IDR') {
    return { currency: 'IDR', rate: 1, source: 'Bank Indonesia / QRIS base', fetchedAt: new Date(), fallback: false }
  }
  const record = await prisma.currencyRate.findUnique({
    where: { base_quote: { base: currency as Currency, quote: 'IDR' } },
  })
  if (record) {
    return {
      currency,
      rate: num(record.rate),
      source: record.source,
      fetchedAt: record.fetchedAt,
      fallback: record.source.toLowerCase().includes('fallback'),
    }
  }
  const rate = FALLBACK_TO_IDR[currency]
  if (!rate) throw ApiError.badRequest('Mata uang tidak didukung', 'UNSUPPORTED_CURRENCY')
  return {
    currency,
    rate,
    source: 'Fallback rate = refresh required',
    fetchedAt: new Date(),
    fallback: true,
  }
}

export async function getAllRates() {
  const rows = await prisma.currencyRate.findMany({
    where: { quote: 'IDR' },
    orderBy: { base: 'asc' },
  })
  return rows.map((row) => ({
    currency: row.base,
    rate: num(row.rate),
    source: row.source,
    fetchedAt: row.fetchedAt,
    fallback: row.source.toLowerCase().includes('fallback'),
  }))
}

export function convertToIdr(amount: number, rate: number): number {
  return Math.round(amount * rate)
}

export async function refreshRates() {
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/IDR', {
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error(`Rate provider responded ${response.status}`)
    const data = (await response.json()) as {
      result?: string
      rates?: Record<string, number>
      time_last_update_utc?: string
    }
    if (!data.rates) throw new Error('Invalid rate response')
    const fetchedAt = new Date()
    for (const currency of ['USD', 'MYR', 'SGD', 'EUR', 'GBP', 'JPY']) {
      const perIdr = data.rates[currency]
      if (!perIdr || perIdr <= 0) continue
      const toIdr = 1 / perIdr
      await prisma.currencyRate.upsert({
        where: { base_quote: { base: currency as Currency, quote: 'IDR' } },
        create: {
          base: currency as Currency,
          quote: 'IDR',
          rate: toIdr,
          source: 'open.er-api.com',
          fetchedAt,
        },
        update: { rate: toIdr, source: 'open.er-api.com', fetchedAt },
      })
    }
    console.info('💱 Exchange rates refreshed from open.er-api.com')
    return true
  } catch (error) {
    console.warn('⚠️ Could not refresh exchange rates; cached/fallback rates remain active.', error instanceof Error ? error.message : '')
    return false
  }
}
