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

const SUPPORTED_FX = ['USD', 'MYR', 'SGD', 'EUR', 'GBP', 'JPY'] as const
const RATE_TTL_MS = 60 * 60 * 1000 // 1 hour

let refreshInFlight: Promise<boolean> | null = null
let lastRefreshAttempt = 0

async function fetchFromErApi(): Promise<{ rates: Record<string, number>; source: string }> {
  const response = await fetch('https://open.er-api.com/v6/latest/IDR', {
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) throw new Error(`open.er-api.com responded ${response.status}`)
  const data = (await response.json()) as { rates?: Record<string, number> }
  if (!data.rates) throw new Error('Invalid open.er-api.com response')
  const mapped: Record<string, number> = {}
  for (const currency of SUPPORTED_FX) {
    const perIdr = data.rates[currency]
    if (perIdr && perIdr > 0) mapped[currency] = 1 / perIdr
  }
  return { rates: mapped, source: 'open.er-api.com' }
}

async function fetchFromFawazApi(): Promise<{ rates: Record<string, number>; source: string }> {
  const response = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.json', {
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) throw new Error(`currency-api responded ${response.status}`)
  const data = (await response.json()) as { idr?: Record<string, number> }
  if (!data.idr) throw new Error('Invalid currency-api response')
  const mapped: Record<string, number> = {}
  for (const currency of SUPPORTED_FX) {
    const perIdr = data.idr[currency.toLowerCase()]
    if (perIdr && perIdr > 0) mapped[currency] = 1 / perIdr
  }
  return { rates: mapped, source: 'currency-api' }
}

async function ensureFreshRates() {
  const now = Date.now()
  if (now - lastRefreshAttempt < 60_000) return
  const existing = await prisma.currencyRate.findMany({
    where: { quote: 'IDR', base: { in: [...SUPPORTED_FX] as Currency[] } },
    select: { base: true, fetchedAt: true, source: true },
  })
  const needsRefresh =
    existing.length < SUPPORTED_FX.length ||
    existing.some((row) => row.source.toLowerCase().includes('fallback') || now - row.fetchedAt.getTime() > RATE_TTL_MS)
  if (needsRefresh) {
    await refreshRates()
  }
}

export async function getRateToIdr(currency: string): Promise<RateQuote> {
  if (currency === 'IDR') {
    return { currency: 'IDR', rate: 1, source: 'IDR base', fetchedAt: new Date(), fallback: false }
  }
  await ensureFreshRates()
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
    source: 'Fallback rate',
    fetchedAt: new Date(),
    fallback: true,
  }
}

export async function getAllRates() {
  await ensureFreshRates()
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
  if (refreshInFlight) return refreshInFlight
  lastRefreshAttempt = Date.now()
  refreshInFlight = (async () => {
    try {
      let result: { rates: Record<string, number>; source: string }
      try {
        result = await fetchFromErApi()
      } catch {
        result = await fetchFromFawazApi()
      }
      const fetchedAt = new Date()
      for (const currency of SUPPORTED_FX) {
        const toIdr = result.rates[currency]
        if (!toIdr || toIdr <= 0) continue
        await prisma.currencyRate.upsert({
          where: { base_quote: { base: currency as Currency, quote: 'IDR' } },
          create: {
            base: currency as Currency,
            quote: 'IDR',
            rate: toIdr,
            source: result.source,
            fetchedAt,
          },
          update: { rate: toIdr, source: result.source, fetchedAt },
        })
      }
      console.info(`Exchange rates refreshed from ${result.source}`)
      return true
    } catch (error) {
      console.warn('Could not refresh exchange rates; cached/fallback rates remain active.', error instanceof Error ? error.message : '')
      return false
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}
