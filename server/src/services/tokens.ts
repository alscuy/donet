import type { Response } from 'express'
import type { Role } from '@prisma/client'
import { prisma } from '../db.js'
import { env } from '../config.js'
import { randomToken, sha256 } from '../lib/crypto.js'
import { signAccessToken } from '../lib/jwt.js'

const REFRESH_COOKIE = 'donet_refresh'

export const refreshCookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax' as const,
  path: '/api/auth',
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
}

export async function issueTokens(
  res: Response,
  user: { id: string; role: Role },
  meta: { userAgent?: string; ip?: string; familyId?: string } = {},
) {
  const refreshToken = randomToken(48)
  const familyId = meta.familyId ?? randomToken(18)
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      familyId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 1000),
      ip: meta.ip,
    },
  })
  const accessToken = signAccessToken(user.id, user.role)
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions)
  return { accessToken, refreshToken, familyId, expiresAt }
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions, maxAge: undefined })
}

export async function revokeRefreshToken(rawToken: string) {
  const hash = sha256(rawToken)
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: hash } })
  if (!existing) return
  await prisma.refreshToken.updateMany({
    where: { familyId: existing.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

export async function revokeAllUserTokens(userId: string) {
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
}
