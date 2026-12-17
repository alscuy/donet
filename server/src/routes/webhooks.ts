import { Router } from 'express'
import { env } from '../config.js'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { processPaymentNotification } from '../services/payments-processing.js'
import { verifyKipayNotification } from '../services/payments.js'

export const webhookRouter = Router()

webhookRouter.post('/kipay', async (req, res) => {
  if (env.PAYMENT_PROVIDER !== 'kipay') {
    throw ApiError.notFound('KiPay webhook tidak aktif', 'PROVIDER_INACTIVE')
  }
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '')
  let body: Record<string, unknown>
  try {
    body = JSON.parse(rawBody)
  } catch {
    throw ApiError.badRequest('Payload webhook KiPay tidak valid', 'INVALID_PAYLOAD')
  }
  const headers = {
    timestamp: req.headers['x-webhook-timestamp'] as string | undefined,
    deliveryId: req.headers['x-webhook-delivery'] as string | undefined,
    signature: req.headers['x-webhook-signature'] as string | undefined,
  }
  const result = verifyKipayNotification(body, headers, rawBody)
  const duplicate = await prisma.paymentWebhook.findUnique({
    where: { provider_eventId: { provider: 'KIPAY', eventId: result.eventId } },
  })
  if (duplicate?.processedAt) {
    res.json({ received: true, duplicate: true })
    return
  }
  const record = duplicate ?? (await prisma.paymentWebhook.create({
    data: {
      provider: 'KIPAY',
      eventId: result.eventId,
      providerRef: result.providerRef ?? null,
      payload: body as object,
      signature: headers.signature ?? null,
      verified: result.isValid,
    },
  }))
  if (!result.isValid) {
    await prisma.paymentWebhook.update({
      where: { id: record.id },
      data: { error: 'Invalid signature', processedAt: new Date() },
    })
    throw ApiError.unauthorized('Signature webhook KiPay tidak valid', 'INVALID_SIGNATURE')
  }
  try {
    const processed = await processPaymentNotification({
      providerRef: result.providerRef,
      status: result.status,
      grossAmount: result.grossAmount,
      providerTransactionId: result.providerTransactionId,
      raw: result.raw,
    })
    await prisma.paymentWebhook.update({
      where: { id: record.id },
      data: { processedAt: new Date(), verified: true, providerRef: result.providerRef },
    })
    res.json({ received: true, outcome: processed.outcome })
  } catch (error) {
    await prisma.paymentWebhook.update({
      where: { id: record.id },
      data: { processedAt: new Date(), error: error instanceof Error ? error.message.slice(0, 2000) : 'Unknown error' },
    })
    res.json({ received: true, processed: false })
  }
})
