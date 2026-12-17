import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { env } from '../config.js'
import { issueTokens } from '../services/tokens.js'
import { sessionUser, userSelect } from './auth.js'

export const bootstrapRouter = Router()

// One-time first-admin bootstrap for a clean database.
// Public signup always creates USER accounts; this endpoint only works while no ADMIN exists.
bootstrapRouter.get('/status', async (_req, res) => {
  const adminExists = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
  res.json({ data: { adminExists: Boolean(adminExists), requiresSetupToken: Boolean(env.SETUP_TOKEN) } })
})

bootstrapRouter.post('/admin', async (req, res) => {
  if (env.isProduction && !env.SETUP_TOKEN) {
    throw ApiError.forbidden('Admin bootstrap requires SETUP_TOKEN in production.', 'SETUP_DISABLED')
  }
  const setupToken = String(req.headers['x-setup-token'] ?? '')
  if (env.SETUP_TOKEN && setupToken !== env.SETUP_TOKEN) {
    throw ApiError.forbidden('Invalid setup token', 'INVALID_SETUP_TOKEN')
  }

  const adminExists = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
  if (adminExists) {
    throw ApiError.conflict('An administrator already exists. Setup is no longer available.', 'ADMIN_EXISTS')
  }

  const { email, name, password } = (req.body ?? {}) as { email?: string; name?: string; password?: string }
  if (!email || !password || !name) {
    throw ApiError.badRequest('Name, email, and password are required.', 'SETUP_INVALID_INPUT')
  }
  if (String(password).length < 8) {
    throw ApiError.badRequest('Password must be at least 8 characters.', 'SETUP_WEAK_PASSWORD')
  }
  const emailLower = String(email).trim().toLowerCase()
  const taken = await prisma.user.findUnique({ where: { email: emailLower } })
  if (taken) throw ApiError.conflict('This email is already registered.', 'EMAIL_TAKEN')

  const passwordHash = await bcrypt.hash(String(password), 10)
  const user = await prisma.user.create({
    data: {
      name: String(name).trim().slice(0, 120),
      email: emailLower,
      passwordHash,
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
    },
  })
  await prisma.notificationSettings.create({ data: { userId: user.id } })
  await prisma.activityLog.create({
    data: {
      actorId: user.id,
      actorRole: 'ADMIN',
      action: 'admin.bootstrap',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    },
  })

  const tokens = await issueTokens(res, user, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  })
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect })
  res.status(201).json({ data: { user: sessionUser(fresh), ...tokens } })
})
