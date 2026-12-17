import { prisma } from '../db.js'
import { hmacSha256 } from '../lib/crypto.js'
import { env } from '../config.js'

const MAX_ATTEMPTS = 5
let processing = false

export function signWebhook(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const signature = hmacSha256(secret, `${timestamp}.${body}`)
  return `t=${timestamp},v1=${signature}`
}

function validateEndpoint(url: string) {
  const parsed = new URL(url)
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Webhook URL must use HTTP(S)')
  if (env.isProduction) {
    const host = parsed.hostname
    if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.') || host.endsWith('.local')) {
      throw new Error('Private webhook URLs are not allowed in production')
    }
  }
}

export async function triggerWebhook(creatorId: string, eventType: string, data: Record<string, unknown>) {
  const endpoints = await prisma.webhookEndpoint.findMany({ where: { creatorId, isActive: true } })
  const subscribed = endpoints.filter((endpoint) => {
    const events = Array.isArray(endpoint.events) ? (endpoint.events as string[]) : []
    return events.includes(eventType) || events.includes('*')
  })
  if (!subscribed.length) return []
  const createdAt = new Date()
  const payload = {
    id: `evt_${createdAt.getTime()}_${Math.random().toString(36).slice(2, 8)}`,
    type: eventType,
    createdAt: createdAt.toISOString(),
    data,
  }
  const events = await Promise.all(
    subscribed.map((endpoint) =>
      prisma.webhookEvent.create({
        data: {
          endpointId: endpoint.id,
          eventType,
          payload: payload as object,
          nextRetryAt: new Date(),
        },
      }),
    ),
  )
  void processPendingDeliveries()
  return events
}

export function queueTestWebhook(endpointId: string) {
  return prisma.webhookEvent.create({
    data: {
      endpointId,
      eventType: 'webhook.test',
      payload: {
        id: `evt_test_${Date.now()}`,
        type: 'webhook.test',
        createdAt: new Date().toISOString(),
        data: { message: 'This is a DONET webhook test delivery.' },
      } as object,
      nextRetryAt: new Date(),
    },
  }).then(async (event) => {
    void processPendingDeliveries()
    return event
  })
}

export async function processPendingDeliveries() {
  if (processing) return
  processing = true
  try {
    const due = await prisma.webhookEvent.findMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        nextRetryAt: { lte: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      orderBy: { createdAt: 'asc' },
      take: 20,
      include: { endpoint: true },
    })
    for (const event of due) {
      await deliver(event.id)
    }
  } catch (error) {
    console.error('Webhook delivery worker error:', error)
  } finally {
    processing = false
  }
}

async function deliver(eventId: string) {
  const event = await prisma.webhookEvent.findUnique({ where: { id: eventId }, include: { endpoint: true } })
  if (!event || !event.endpoint.isActive) return
  const attempt = event.attempts + 1
  const body = JSON.stringify({
    id: (event.payload as { id?: string }).id,
    type: event.eventType,
    createdAt: event.createdAt.toISOString(),
    data: (event.payload as { data?: unknown }).data ?? event.payload,
  })
  const signature = signWebhook(event.endpoint.secret, body)
  const started = Date.now()
  try {
    validateEndpoint(event.endpoint.url)
    const response = await fetch(event.endpoint.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'DONET-Webhooks/1.0',
        'X-Donet-Event': event.eventType,
        'X-Donet-Signature': signature,
        'X-Donet-Delivery': event.id,
      },
      body,
      signal: AbortSignal.timeout(10000),
    })
    const text = (await response.text()).slice(0, 4000)
    const success = response.ok
    await prisma.$transaction([
      prisma.webhookDelivery.create({
        data: {
          webhookEventId: event.id,
          attempt,
          responseStatus: response.status,
          responseBody: text,
          durationMs: Date.now() - started,
          success,
        },
      }),
      prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          attempts: attempt,
          status: success ? 'SUCCESS' : 'FAILED',
          deliveredAt: success ? new Date() : null,
          nextRetryAt: success || attempt >= MAX_ATTEMPTS ? null : new Date(Date.now() + 2 ** attempt * 30_000),
        },
      }),
      prisma.webhookEndpoint.update({
        where: { id: event.endpointId },
        data: {
          lastDeliveryAt: new Date(),
          failureCount: success ? 0 : { increment: 1 },
        },
      }),
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Delivery failed'
    await prisma.$transaction([
      prisma.webhookDelivery.create({
        data: {
          webhookEventId: event.id,
          attempt,
          responseBody: message.slice(0, 4000),
          durationMs: Date.now() - started,
          success: false,
        },
      }),
      prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          attempts: attempt,
          status: attempt >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING',
          nextRetryAt: attempt >= MAX_ATTEMPTS ? null : new Date(Date.now() + 2 ** attempt * 30_000),
        },
      }),
    ])
  }
}

export function startWebhookWorker() {
  const timer = setInterval(() => void processPendingDeliveries(), 30_000)
  timer.unref()
}
