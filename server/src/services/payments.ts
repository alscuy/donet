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

export interface PaymentAdapter {
  provider: PaymentProvider
  createQris(input: QrisChargeInput): Promise<QrisChargeResult>
}

class SandboxAdapter implements PaymentAdapter {
  provider = 'SANDBOX' as const
  async createQris(input: QrisChargeInput): Promise<QrisChargeResult> {
    if (!env.sandboxEnabled) throw ApiError.forbidden('Sandbox payment dinonaktifkan', 'SANDBOX_DISABLED')
    const amount = Math.round(input.amount)
    const payload = `DONET-QRISS|${input.reference}|${amount}|${input.expiresAt.toISOString()}`
    return {
      provider: this.provider,
      providerRef: `QRISS-${input.reference}`,
      providerTransactionId: `qriss_${crypto.randomBytes(8).toString('hex')}`,
      qrString: payload,
      qrUrl: `${env.APP_URL}/api/qris/dynamic?amount=${amount}&reference=${input.reference}&expiresAt=${input.expiresAt.toISOString()}`,
      grossAmount: amount,
      raw: { mode: 'sandbox', note: 'QRIS dynamic QR code generated per donation amount.', amount },
    }
  }
}

export function getPaymentAdapter(): PaymentAdapter {
  return new SandboxAdapter()
}
