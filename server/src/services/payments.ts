import crypto from 'node:crypto'
import type { PaymentProvider } from '@prisma/client'
import { env } from '../config.js'
import { ApiError } from '../lib/errors.js'

export type QrisChargeInput = {
  reference: string
  amount: number
  customerName: string
  customerEmail?: string
  description: string
  expiresAt: Date
}

export type QrisChargeResult = {
  provider: PaymentProvider
  providerRef: string
  providerTransactionId?: string
  qrString: string
  qrUrl?: string
  grossAmount?: number
  gatewayFee?: number
  raw: Record<string, unknown>
}

export type WebhookResult = {
  isValid: boolean
  providerRef: string
  eventId: string
  providerTransactionId?: string
  grossAmount: number
  status: 'PAID' | 'PENDING' | 'EXPIRED' | 'FAILED' | 'REFUNDED' | 'IGNORED'
  raw: Record<string, unknown>
}

export interface PaymentAdapter {
  provider: PaymentProvider
  createQris(input: QrisChargeInput): Promise<QrisChargeResult>
}

class SandboxAdapter implements PaymentAdapter {
  provider = 'SANDBOX' as const
  async createQris(input: QrisChargeInput): Promise<QrisChargeResult> {
    if (!env.sandboxEnabled) throw ApiError.forbidden('Sandbox payment dinonaktifkan', 'SANDBOX_DISABLED')
    const payload = `DONET-SANDBOX|${input.reference}|${Math.round(input.amount)}|${input.expiresAt.toISOString()}`
    return {
      provider: this.provider,
      providerRef: `SBX-${input.reference}`,
      providerTransactionId: `sandbox_${crypto.randomBytes(8).toString('hex')}`,
      qrString: payload,
      qrUrl: `${env.APP_URL}/pay/${input.reference}?sandbox=1`,
      grossAmount: Math.round(input.amount),
      raw: { mode: 'sandbox', note: 'Simulated QRIS. No real money moves.', amount: input.amount },
    }
  }
}

class KipayAdapter implements PaymentAdapter {
  provider = 'KIPAY' as const
  async createQris(input: QrisChargeInput): Promise<QrisChargeResult> {
    if (!env.KIPAY_API_KEY) {
      throw ApiError.badRequest('KIPAY_API_KEY belum dikonfigurasi', 'PAYMENT_NOT_CONFIGURED')
    }
    const base = env.KIPAY_BASE_URL.replace(/\/$/, '')
    const response = await fetch(`${base}/api/pay/${encodeURIComponent(env.KIPAY_API_KEY)}/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        amount: Math.round(input.amount),
        note: input.reference.slice(0, 160),
      }),
      signal: AbortSignal.timeout(15000),
    })
    const raw = (await response.json().catch(() => ({}))) as Record<string, unknown>
    if (!response.ok || !raw.trx_id) {
      throw new ApiError(502, `KiPay gagal membuat QRIS: ${String(raw.error ?? response.statusText)}`, 'PAYMENT_GATEWAY_ERROR', raw)
    }
    const trxId = String(raw.trx_id)
    return {
      provider: this.provider,
      providerRef: trxId,
      providerTransactionId: trxId,
      qrString: String(raw.qr_payload ?? raw.qr_url ?? ''),
      qrUrl: raw.qr_url ? String(raw.qr_url) : undefined,
      grossAmount: Number(raw.amount ?? input.amount),
      gatewayFee: raw.fee_amount == null ? undefined : Number(raw.fee_amount),
      raw,
    }
  }
}

export function getPaymentAdapter(): PaymentAdapter {
  switch (env.PAYMENT_PROVIDER) {
    case 'kipay':
      return new KipayAdapter()
    default:
      return new SandboxAdapter()
  }
}

export function verifyKipayNotification(
  body: Record<string, unknown>,
  headers: { timestamp?: string; deliveryId?: string; signature?: string },
  rawBody: string,
): WebhookResult {
  const secret = env.KIPAY_WEBHOOK_SECRET
  const timestamp = headers.timestamp ?? ''
  const deliveryId = headers.deliveryId ?? ''
  const signature = headers.signature ?? ''
  const expected = secret ? crypto.createHmac('sha256', secret).update(`${timestamp}.${deliveryId}.${rawBody}`).digest('hex') : ''
  const provided = signature.startsWith('sha256=') ? signature.slice('sha256='.length) : signature
  const signatureValid =
    Boolean(secret) &&
    Boolean(provided) &&
    provided.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))

  // KiPay mengirim timestamp numerik (detik atau milidetik); Date.parse tidak
  // memahami angka 13 digit, jadi normalisasi dulu sebelum cek freshness.
  const numericTs = Number(timestamp)
  const tsMs =
    Number.isFinite(numericTs) && numericTs > 0
      ? numericTs < 1e11
        ? numericTs * 1000
        : numericTs
      : Date.parse(timestamp)
  const fresh = Number.isFinite(tsMs) && Math.abs(Date.now() - tsMs) <= 5 * 60 * 1000
  const isValid = signatureValid && fresh

  const event = String(body.event ?? '')
  const tx = (body.transaction ?? {}) as Record<string, unknown>
  const providerRef = String(tx.trx_id ?? '')
  const eventId = `kipay:${deliveryId || providerRef}:${event || 'unknown'}`

  let status: WebhookResult['status'] = 'IGNORED'
  if (isValid) {
    if (event === 'transaction.paid' || String(tx.status ?? '') === 'paid') status = 'PAID'
    else if (event === 'transaction.expired' || String(tx.status ?? '') === 'expired') status = 'EXPIRED'
    else if (event === 'transaction.cancelled' || String(tx.status ?? '') === 'cancelled') status = 'FAILED'
  }

  return {
    isValid,
    providerRef,
    eventId,
    providerTransactionId: providerRef || undefined,
    grossAmount: Number(tx.amount ?? tx.requested_amount ?? 0),
    status,
    raw: body,
  }
}
