import { Router } from 'express'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { authenticate } from '../middleware/auth.js'
import {
  forgotPasswordSchema,
  loginSchema,
  otpSchema,
  profileSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
} from '../../../shared/schemas.js'
import { requestOtp, verifyOtp } from '../services/otp.js'
import {
  clearRefreshCookie,
  issueTokens,
  revokeAllUserTokens,
  revokeRefreshToken,
} from '../services/tokens.js'
import { provisionCreator } from '../services/creator-provisioning.js'
import { sha256 } from '../lib/crypto.js'
import { env } from '../config.js'

export const authRouter = Router()

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Terlalu banyak percobaan. Coba lagi nanti.', code: 'RATE_LIMITED' } },
})

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Terlalu banyak permintaan OTP. Coba lagi nanti.', code: 'RATE_LIMITED' } },
})

export function sessionUser(user: {
  id: string
  name: string
  email: string
  role: string
  avatarUrl: string | null
  emailVerifiedAt: Date | null
  createdAt: Date
  creatorProfile?: {
    id: string
    username: string
    displayName: string
    avatarUrl: string | null
    bannerUrl: string | null
    bio: string | null
    category: string | null
    isVerified: boolean
  } | null
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
    creator: user.creatorProfile
      ? {
          id: user.creatorProfile.id,
          username: user.creatorProfile.username,
          displayName: user.creatorProfile.displayName,
          avatarUrl: user.creatorProfile.avatarUrl,
          bannerUrl: user.creatorProfile.bannerUrl,
          bio: user.creatorProfile.bio,
          category: user.creatorProfile.category,
          isVerified: user.creatorProfile.isVerified,
        }
      : null,
  }
}

export const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  avatarUrl: true,
  emailVerifiedAt: true,
  createdAt: true,
  creatorProfile: {
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarUrl: true,
      bannerUrl: true,
      bio: true,
      category: true,
      isVerified: true,
    },
  },
} as const

authRouter.post('/register', authLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body)
  const email = input.email.trim().toLowerCase()
  const username = input.username.trim().toLowerCase()
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { creatorProfile: { username } }] },
    select: { email: true, creatorProfile: { select: { username: true } } },
  })
  if (existing) {
    if (existing.email === email) throw ApiError.conflict('Email is already registered', 'EMAIL_TAKEN')
    throw ApiError.conflict('Username is already taken', 'USERNAME_TAKEN')
  }
  const passwordHash = await bcrypt.hash(input.password, 10)
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name.trim(),
        email,
        passwordHash,
        role: 'USER',
        creatorProfile: undefined,
      },
    })
    await provisionCreator(tx, {
      userId: created.id,
      username,
      displayName: input.name.trim(),
      name: input.name.trim(),
    })
    return created
  })
  const otp = await requestOtp(user, 'EMAIL_VERIFICATION')
  res.status(201).json({
    data: {
      requiresVerification: true,
      email: user.email,
      otpSent: otp.sent,
      cooldownSeconds: otp.cooldownSeconds,
      devOtp: otp.devOtp,
      message: 'Account created. Check your email for the 6-digit verification code.',
    },
  })
})

authRouter.post('/verify-email', otpLimiter, async (req, res) => {
  const input = otpSchema.parse(req.body)
  const user = await prisma.user.findUnique({
    where: { email: input.email.trim().toLowerCase() },
    select: { id: true, role: true, email: true, emailVerifiedAt: true },
  })
  if (!user) throw ApiError.badRequest('Invalid OTP code', 'OTP_INVALID')
  if (user.emailVerifiedAt) {
    throw ApiError.badRequest('Email is already verified. Please sign in.', 'ALREADY_VERIFIED')
  }
  await verifyOtp(user.id, 'EMAIL_VERIFICATION', input.code)
  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date(), lastLoginAt: new Date() },
  })
  const tokens = await issueTokens(res, user, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  })
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect })
  res.json({ data: { user: sessionUser(fresh), ...tokens } })
})

authRouter.post('/resend-otp', otpLimiter, async (req, res) => {
  const input = resendOtpSchema.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
  if (!user) {
    res.json({ data: { message: 'Jika email terdaftar, kode baru akan dikirim.', sent: false } })
    return
  }
  const otp = await requestOtp(user, input.purpose)
  res.json({
    data: {
      message: otp.sent ? 'Kode OTP baru telah dikirim.' : `Tunggu ${otp.cooldownSeconds} detik sebelum meminta kode lagi.`,
      sent: otp.sent,
      cooldownSeconds: otp.cooldownSeconds,
      devOtp: otp.devOtp,
    },
  })
})

authRouter.post('/login', authLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
  if (!user || user.deletedAt) throw ApiError.unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS')
  if (user.isSuspended) throw ApiError.forbidden('Akun ditangguhkan. Hubungi admin.', 'ACCOUNT_SUSPENDED')
  const valid = await bcrypt.compare(input.password, user.passwordHash)
  if (!valid) throw ApiError.unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS')
  if (!user.emailVerifiedAt) {
    const otp = await requestOtp(user, 'EMAIL_VERIFICATION')
    throw new ApiError(403, 'Verifikasi email terlebih dahulu. Kode baru telah dikirim.', 'EMAIL_NOT_VERIFIED', {
      email: user.email,
      devOtp: otp.devOtp,
      cooldownSeconds: otp.cooldownSeconds,
    })
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  await prisma.activityLog.create({
    data: {
      actorId: user.id,
      actorRole: user.role,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
      userAgent: req.headers['user-agent']?.slice(0, 500),
    },
  })
  const tokens = await issueTokens(res, user, {
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  })
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect })
  res.json({ data: { user: sessionUser(fresh), ...tokens } })
})

authRouter.post('/refresh', async (req, res) => {
  const raw = (req.body?.refreshToken as string | undefined) || (req.cookies?.donet_refresh as string | undefined)
  if (!raw) throw ApiError.unauthorized('Refresh token tidak ditemukan', 'NO_REFRESH_TOKEN')
  const hash = sha256(raw)
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hash },
    include: {
      user: {
        select: {
          ...userSelect,
          isSuspended: true,
          deletedAt: true,
        },
      },
    },
  })
  if (!stored) throw ApiError.unauthorized('Refresh token tidak valid', 'INVALID_REFRESH_TOKEN')
  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    throw ApiError.unauthorized('Token telah digunakan. Silakan masuk kembali.', 'REFRESH_REUSE')
  }
  if (stored.expiresAt < new Date()) {
    throw ApiError.unauthorized('Sesi telah berakhir. Silakan masuk kembali.', 'SESSION_EXPIRED')
  }
  if (stored.user.isSuspended || stored.user.deletedAt) {
    throw ApiError.forbidden('Akun tidak aktif', 'ACCOUNT_SUSPENDED')
  }
  const tokens = await issueTokens(res, stored.user, {
    familyId: stored.familyId,
    userAgent: req.headers['user-agent'],
    ip: req.ip,
  })
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date(), replacedById: sha256(tokens.refreshToken).slice(0, 64) },
  })
  res.json({ data: { user: sessionUser(stored.user), ...tokens } })
})

authRouter.post('/logout', async (req, res) => {
  const raw = (req.body?.refreshToken as string | undefined) || (req.cookies?.donet_refresh as string | undefined)
  if (raw) await revokeRefreshToken(raw)
  clearRefreshCookie(res)
  res.json({ data: { message: 'Berhasil keluar.' } })
})

authRouter.post('/forgot-password', otpLimiter, async (req, res) => {
  const input = forgotPasswordSchema.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
  let devOtp: string | undefined
  let sent = false
  if (user) {
    try {
      const otp = await requestOtp(user, 'PASSWORD_RESET')
      devOtp = otp.devOtp
      sent = otp.sent
    } catch {
      // Do not reveal rate limit / account state on this endpoint.
    }
  }
  res.json({
    data: {
      message: 'Jika email terdaftar, kode reset password akan dikirim.',
      sent,
      devOtp: env.exposeOtp ? devOtp : undefined,
    },
  })
})

authRouter.post('/reset-password', otpLimiter, async (req, res) => {
  const input = resetPasswordSchema.parse(req.body)
  const user = await prisma.user.findUnique({ where: { email: input.email.trim().toLowerCase() } })
  if (!user) throw ApiError.badRequest('Invalid reset code', 'OTP_INVALID')
  await verifyOtp(user.id, 'PASSWORD_RESET', input.code)
  const passwordHash = await bcrypt.hash(input.password, 10)
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.activityLog.create({
      data: {
        actorId: user.id,
        actorRole: user.role,
        action: 'auth.password_reset',
        entityType: 'user',
        entityId: user.id,
        ip: req.ip,
      },
    }),
  ])
  clearRefreshCookie(res)
  res.json({ data: { message: 'Password berhasil diperbarui. Silakan masuk kembali.' } })
})

authRouter.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.auth!.userId },
    select: userSelect,
  })
  res.json({ data: { user: sessionUser(user) } })
})

authRouter.patch('/profile', authenticate, async (req, res) => {
  const input = profileSchema.parse(req.body)
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.auth!.userId },
    include: { creatorProfile: true },
  })
  const username = input.username?.trim().toLowerCase()
  if (username && username !== user.creatorProfile?.username) {
    const taken = await prisma.creatorProfile.findUnique({ where: { username } })
    if (taken) throw ApiError.conflict('Username is already taken', 'USERNAME_TAKEN')
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        ...(input.name ? { name: input.name.trim() } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
      },
    })
    if (user.creatorProfile) {
      await tx.creatorProfile.update({
        where: { id: user.creatorProfile.id },
        data: {
          ...(username ? { username } : {}),
          ...(input.displayName ? { displayName: input.displayName.trim() } : {}),
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl || null } : {}),
          ...(input.socialLinks !== undefined ? { socialLinks: input.socialLinks } : {}),
          ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
        },
      })
    }
  })
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect })
  res.json({ data: { user: sessionUser(fresh), message: 'Profil diperbarui.' } })
})

authRouter.post('/change-password', authenticate, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '')
  const newPassword = String(req.body?.newPassword ?? '')
  if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
    throw ApiError.badRequest('Password baru minimal 8 karakter dengan huruf besar, kecil, dan angka.', 'WEAK_PASSWORD')
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } })
  const valid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!valid) throw ApiError.badRequest('Current password is incorrect', 'INVALID_PASSWORD')
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 10) },
  })
  await revokeAllUserTokens(user.id)
  clearRefreshCookie(res)
  res.json({ data: { message: 'Password berhasil diubah. Silakan masuk kembali.' } })
})

authRouter.get('/sessions', authenticate, async (req, res) => {
  const sessions = await prisma.refreshToken.findMany({
    where: { userId: req.auth!.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, userAgent: true, ip: true, createdAt: true, expiresAt: true, familyId: true },
  })
  res.json({
    data: {
      sessions: sessions.map((session) => ({
        ...session,
        ip: session.ip ? session.ip.replace(/(\d+\.\d+\.\d+)\.\d+/, '$1.•••') : null,
      })),
    },
  })
})

authRouter.delete('/sessions/:id', authenticate, async (req, res) => {
  await prisma.refreshToken.updateMany({
    where: { id: req.params.id, userId: req.auth!.userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  res.json({ data: { message: 'Sesi dicabut.' } })
})

authRouter.post('/logout-all', authenticate, async (req, res) => {
  await revokeAllUserTokens(req.auth!.userId)
  clearRefreshCookie(res)
  res.json({ data: { message: 'Semua sesi telah dicabut.' } })
})
