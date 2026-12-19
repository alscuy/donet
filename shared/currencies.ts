export const CURRENCIES = {
  IDR: { symbol: 'Rp', locale: 'id-ID', decimals: 0, label: 'Indonesian Rupiah' },
  USD: { symbol: '$', locale: 'en-US', decimals: 2, label: 'US Dollar' },
  MYR: { symbol: 'RM', locale: 'ms-MY', decimals: 2, label: 'Malaysian Ringgit' },
  SGD: { symbol: 'S$', locale: 'en-SG', decimals: 2, label: 'Singapore Dollar' },
  EUR: { symbol: '€', locale: 'de-DE', decimals: 2, label: 'Euro' },
  GBP: { symbol: '£', locale: 'en-GB', decimals: 2, label: 'British Pound' },
  JPY: { symbol: '¥', locale: 'ja-JP', decimals: 0, label: 'Japanese Yen' },
} as const

export type CurrencyCode = keyof typeof CURRENCIES
export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[]

const moneyFormatters = new Map<string, Intl.NumberFormat>()

function moneyFormatter(locale: string, currency: string, options: Intl.NumberFormatOptions) {
  const key = `${locale}:${currency}:${JSON.stringify(options)}`
  let formatter = moneyFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options)
    moneyFormatters.set(key, formatter)
  }
  return formatter
}

export function formatMoney(amount: number, currency: CurrencyCode = 'IDR') {
  const meta = CURRENCIES[currency]
  try {
    return moneyFormatter(meta.locale, currency, {
      style: 'currency',
      currency,
      maximumFractionDigits: meta.decimals,
      minimumFractionDigits: meta.decimals,
    }).format(amount)
  } catch {
    return `${meta.symbol}${amount.toLocaleString('en-US')}`
  }
}

export function formatCompactMoney(amount: number, currency: CurrencyCode = 'IDR') {
  try {
    return moneyFormatter('en-US', currency, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(amount)
  } catch {
    return formatMoney(amount, currency)
  }
}
