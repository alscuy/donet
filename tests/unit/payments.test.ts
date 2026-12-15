import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { env } from '/server/src/config.ts'
import { verifyKipayNotification } from '/server/src/services/payments.ts'

describe('KiPay webhook verification', () => {
  const secret = env.KIPAY_WEBHOOK_SECRET ?? 'test-secret'
  const timestamp = Date.now().toString()
  const deliveryId = 'dlv_00000000-0000-0000-0000-000000000001'

  function sign(rawBody: string) {
    return 'sha256=' + crypto.createHmac('sha256', secret).update(`${timestamp}.${deliveryId}.${rawBody}`).digest('hex')
  }

  it('accepts a correctly signed transaction.paid notification', () => {
    const rawBody = JSON.stringify({
      event: 'transaction.paid',
      sent_at: timestamp,
      transaction: { trx_id: 'SBX-TRX-1', status: 'paid', amount: 50000, requested_amount: 50000, fee_amount: 2500, net_amount: 47500 },
    })
    const result = verifyKipayNotification(
      JSON.parse(rawBody),
      { timestamp, deliveryId, signature: sign(rawBody) },
      rawBody,
    )
    expect(result.isValid).toBe(true)
    expect(result.status).toBe('PAID')
    expect(result.providerRef).toBe('SBX-TRX-1')
    expect(result.grossAmount).toBe(50000)
  })

  it('maps expired and cancelled KiPay events', () => {
    const rawBody = JSON.stringify({
      event: 'transaction.expired',
      transaction: { trx_id: 'SBX-TRX-2', status: 'expired', amount: 25000, requested_amount: 25000 },
    })
    expect(verifyKipayNotification(JSON.parse(rawBody), { timestamp, deliveryId, signature: sign(rawBody) }, rawBody).status).toBe('EXPIRED')
    const cancelled = JSON.stringify({ event: 'transaction.cancelled', transaction: { trx_id: 'SBX-TRX-3', status: 'cancelled', amount: 10000, requested_amount: 10000 } })
    expect(verifyKipayNotification(JSON.parse(cancelled), { timestamp, deliveryId, signature: sign(cancelled) }, cancelled).status).toBe('FAILED')
  })

  it('rejects tampered KiPay signatures', () => {
    const rawBody = JSON.stringify({ event: 'transaction.paid', transaction: { trx_id: 'SBX-TRX-4', status: 'paid', amount: 10000 } })
    const result = verifyKipayNotification(JSON.parse(rawBody), { timestamp, deliveryId, signature: 'sha256=deadbeef' }, rawBody)
    expect(result.isValid).toBe(false)
    expect(result.status).toBe('IGNORED')
  })

  it('rejects stale KiPay timestamps', () => {
    const rawBody = JSON.stringify({ event: 'transaction.paid', transaction: { trx_id: 'SBX-TRX-5', status: 'paid', amount: 10000 } })
    const result = verifyKipayNotification(JSON.parse(rawBody), { timestamp: '0', deliveryId, signature: sign(rawBody) }, rawBody)
    expect(result.isValid).toBe(false)
  })
})
