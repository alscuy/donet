import http from 'node:http'
import { createApp } from './app.js'
import { env } from './config.js'
import { prisma } from './db.js'
import { setupRealtime } from './services/realtime.js'
import { startWebhookWorker } from './services/webhooks.js'
import { settleDueSandboxPayments } from './services/payments-processing.js'
import { refreshRates } from './services/currency.js'

const app = createApp()
const server = http.createServer(app)
setupRealtime(server)
startWebhookWorker()

server.listen(env.PORT, () => {
  console.info(`\n🚀 DONET API running at http://localhost:${env.PORT}`)
  console.info(`   Environment : ${env.NODE_ENV}`)
  console.info(`   Payments    : ${env.PAYMENT_PROVIDER}${env.sandboxEnabled ? ' (sandbox enabled)' : ''}`)
  console.info(`   Frontend    : ${env.APP_URL}\n`)
  void refreshRates()
})

const settlementTimer = setInterval(() => {
  void settleDueSandboxPayments()
}, 30_000)
settlementTimer.unref()

async function shutdown(signal: string) {
  console.info(`\nReceived ${signal}, shutting down...`)
  clearInterval(settlementTimer)
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
