import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { CURRENCIES, formatMoney, type CurrencyCode } from '../../shared/currencies'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export { formatMoney, CURRENCIES }
export type { CurrencyCode }

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})
const idrCompactFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const compactNumberFormatter = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const dateFormatter = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
const numberFormatters = new Map<string, Intl.NumberFormat>()
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function numberFormatter(options: Intl.NumberFormatOptions) {
  const key = JSON.stringify(options)
  let formatter = numberFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat('id-ID', options)
    numberFormatters.set(key, formatter)
  }
  return formatter
}

function formatDateWithOptions(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options)
  let formatter = dateFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', ...options })
    dateFormatters.set(key, formatter)
  }
  return formatter
}

export function formatIdr(value: number | null | undefined, compact = false) {
  const amount = Number(value ?? 0)
  return (compact ? idrCompactFormatter : idrFormatter).format(amount)
}

export function formatNumber(value: number | null | undefined, options: Intl.NumberFormatOptions = {}) {
  return numberFormatter(options).format(Number(value ?? 0))
}

export function compactNumber(value: number | null | undefined) {
  return compactNumberFormatter.format(Number(value ?? 0))
}

export function formatCompactMoney(value: number | null | undefined) {
  const amount = Number(value ?? 0)
  if (amount < 1000) return formatIdr(amount)
  return `Rp${compactNumberFormatter.format(amount)}`
}

export function formatDate(value?: string | Date | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '-'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '-'
  return (options ? formatDateWithOptions(options) : dateFormatter).format(date)
}

export function formatDateTime(value?: string | Date | null) {
  if (!value) return '-'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '-'
  return dateTimeFormatter.format(date)
}

export function timeAgo(value?: string | Date | null) {
  if (!value) return '-'
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '-'
  const diff = date.getTime() - Date.now()
  const future = diff > 0
  const seconds = Math.abs(diff) / 1000
  const format = (amount: number, unit: string) => {
    const rounded = Math.max(1, Math.round(amount))
    const label = `${rounded} ${unit}${rounded === 1 ? '' : 's'}`
    return future ? `in ${label}` : `${label} ago`
  }
  if (seconds < 45) return future ? 'in a moment' : 'just now'
  const minutes = seconds / 60
  if (minutes < 60) return format(Math.min(59, minutes), 'min')
  const hours = minutes / 60
  if (hours < 24) return format(Math.min(23, hours), 'hour')
  const days = hours / 24
  if (days < 30) return format(Math.min(29, days), 'day')
  const months = days / 30
  if (months < 12) return format(Math.min(11, months), 'month')
  return format(months / 12, 'year')
}

export function initials(name?: string | null) {
  if (!name) return 'DN'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function percent(current: number, target: number) {
  if (!target || target <= 0) return 0
  return Math.min(100, Math.max(0, (current / target) * 100))
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const SUCCESS_STATUSES = new Set(['PAID', 'COMPLETED', 'APPROVED', 'ACTIVE', 'SETTLED', 'SUCCESS', 'AVAILABLE', 'PLAYED'])
const WARNING_STATUSES = new Set(['PENDING', 'UNDER_REVIEW', 'PROCESSING', 'QUEUED', 'REVIEWING', 'PLAYING', 'DRAFT', 'RESERVED'])
const DANGER_STATUSES = new Set(['FAILED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'SUSPENDED', 'SKIPPED', 'DISMISSED'])
const INFO_STATUSES = new Set(['REFUNDED', 'PAUSED'])

const STATUS_LABELS: Record<string, string> = {
  PAID: 'Paid',
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under review',
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  FAILED: 'Failed',
  EXPIRED: 'Expired',
  REFUNDED: 'Refunded',
  ACTIVE: 'Active',
  CANCELLED: 'Cancelled',
  APPROVED: 'Approved',
  PLAYED: 'Played',
  PLAYING: 'Playing',
  PAUSED: 'Paused',
  QUEUED: 'Queued',
  SKIPPED: 'Skipped',
  SETTLED: 'Settled',
  AVAILABLE: 'Available',
  SUCCESS: 'Success',
  DRAFT: 'Draft',
  CLOSED: 'Closed',
  OPEN: 'Open',
  REVIEWING: 'Under review',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
  RESERVED: 'Reserved',
  ADMIN: 'Administrator',
  USER: 'Creator',
}

export function statusTone(status?: string | null) {
  const normalized = (status ?? '').toUpperCase()
  if (SUCCESS_STATUSES.has(normalized)) return 'success'
  if (WARNING_STATUSES.has(normalized)) return 'warning'
  if (DANGER_STATUSES.has(normalized)) return 'danger'
  if (INFO_STATUSES.has(normalized)) return 'info'
  return 'neutral'
}

export function statusLabel(status?: string | null) {
  if (!status) return '-'
  return STATUS_LABELS[status.toUpperCase()] ?? status
}

export function copyToClipboard(text: string) {
  return navigator.clipboard.writeText(text)
}

export function downloadUrl(url: string, filename?: string) {
  const link = document.createElement('a')
  link.href = url
  if (filename) link.download = filename
  link.rel = 'noopener'
  link.click()
}

export function generateSlug(length = 8) {
  return Math.random().toString(36).slice(2, 2 + length)
}
