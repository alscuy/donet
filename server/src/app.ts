import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import morgan from 'morgan'
import rateLimit from 'express-rate-limit'
import { ZodError } from 'zod'
import { prisma } from './db.js'
import { Prisma } from '@prisma/client'
import path from 'node:path'
import fs from 'node:fs'
import { env } from './config.js'
import { ApiError } from './lib/errors.js'
import { authRouter } from './routes/auth.js'
import { publicRouter } from './routes/public.js'
import { webhookRouter } from './routes/webhooks.js'
import { creatorCoreRouter } from './routes/creator-core.js'
import { bootstrapRouter } from './routes/bootstrap.js'
import { creatorContentRouter } from './routes/creator-content.js'
import { adminRouter } from './routes/admin.js'
import { overlayRouter } from './routes/overlay.js'
import { uploadsRouter } from './routes/uploads.js'

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  limit: 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

const creatorCoreLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

const overlayLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
})

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  )
  app.use(
    cors({
      origin: [env.APP_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    }),
  )
  app.use(compression())
  app.use(express.json({ limit: '2mb' }))
  app.use(express.urlencoded({ extended: true, limit: '2mb' }))
  app.use(cookieParser())
  // Request timeout: 30 seconds for API routes, 60 seconds for uploads
  app.use(
    (
      req: Request,
      _res: Response,
      next: NextFunction,
    ) => {
      const timeout = req.path.startsWith('/api/uploads') ? 60000 : 30000
      req.setTimeout(timeout, () => {
        next(ApiError.badRequest('Request timed out', 'REQUEST_TIMEOUT'))
      })
      next()
    },
  )
  if (!env.isProduction) app.use(morgan('dev'))

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 100,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: (req) => req.path.startsWith('/overlay') || req.path.startsWith('/api/health'),
    }),
  )

  // Per-route rate limiting
  app.use('/api/auth', authLimiter)
  app.use('/api/creator', creatorCoreLimiter)
  app.use('/api', publicLimiter)
  app.use('/api/overlay', overlayLimiter)
  app.use('/api/uploads', uploadLimiter)

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      res.json({
        data: {
          status: 'ok',
          service: 'donet-api',
          database: 'connected',
          paymentProvider: env.PAYMENT_PROVIDER,
          sandbox: env.sandboxEnabled,
          timestamp: new Date().toISOString(),
        },
      })
    } catch {
      res.status(503).json({ data: { status: 'degraded', database: 'unavailable' } })
    }
  })

  app.use('/api/auth', authRouter)
  app.use('/api/setup', bootstrapRouter)
  app.use('/api', publicRouter)
  app.use('/api/webhooks', webhookRouter)
  app.use('/api/creator', creatorCoreRouter)
  app.use('/api/creator', creatorContentRouter)
  app.use('/api/uploads', uploadsRouter)
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'server', 'uploads'), { maxAge: '1d', fallthrough: true }))
  app.use('/api/admin', adminRouter)
  app.use('/api/overlay', overlayRouter)

  app.use('/api', (_req, _res, next) => next(ApiError.notFound('Endpoint API tidak ditemukan', 'ROUTE_NOT_FOUND')))

  const distPath = path.resolve(process.cwd(), 'dist')
  if (env.isProduction && fs.existsSync(distPath)) {
    app.use(express.static(distPath, { index: false, maxAge: '1h' }))
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'))
    })
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ZodError) {
      res.status(422).json({
        error: {
          message: error.issues[0]?.message ?? 'Data tidak valid',
          code: 'VALIDATION_ERROR',
          fields: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
        },
      })
      return
    }
    if (error instanceof ApiError) {
      res.status(error.status).json({
        error: { message: error.message, code: error.code, details: error.details },
      })
      return
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        res.status(409).json({ error: { message: 'Data sudah ada (duplikat).', code: 'DUPLICATE', details: error.meta } })
        return
      }
      if (error.code === 'P2025') {
        res.status(404).json({ error: { message: 'Data tidak ditemukan.', code: 'NOT_FOUND' } })
        return
      }
    }
    console.error('Unhandled error:', error)
    res.status(500).json({
      error: {
        message: env.isProduction ? 'Terjadi kesalahan pada server.' : error instanceof Error ? error.message : 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
    })
  })

  return app
}
