import type { Role } from '@prisma/client'
import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { prisma } from '../db.js'
import { verifyAccessToken } from '../lib/jwt.js'
import { ApiError } from '../lib/errors.js'

export type AuthContext = {
  userId: string
  role: Role
  creatorProfileId?: string
  username?: string
  name: string
  email: string
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext
    }
  }
}

async function resolveAuth(token: string): Promise<AuthContext> {
  const payload = verifyAccessToken(token)
  const user = await prisma.user.findFirst({
    where: { id: payload.sub, deletedAt: null },
    select: {
      id: true,
      role: true,
      name: true,
      email: true,
      isSuspended: true,
      creatorProfile: { select: { id: true, username: true } },
    },
  })
  if (!user) throw ApiError.unauthorized('Session is invalid', 'SESSION_INVALID')
  if (user.isSuspended) throw ApiError.forbidden('Your account has been suspended. Contact an admin.', 'ACCOUNT_SUSPENDED')
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    creatorProfileId: user.creatorProfile?.id,
    username: user.creatorProfile?.username,
  }
}

function extractToken(req: Request) {
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) return header.slice(7)
  const cookie = req.cookies?.donet_access as string | undefined
  return cookie || null
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req)
    if (!token) throw ApiError.unauthorized()
    req.auth = await resolveAuth(token)
    next()
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(ApiError.unauthorized('Access token has expired', 'TOKEN_EXPIRED'))
      return
    }
    next(error)
  }
}

export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req)
    if (token) req.auth = await resolveAuth(token)
  } catch {
    // Public routes ignore invalid sessions on purpose.
  }
  next()
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.role !== 'ADMIN') {
    next(ApiError.forbidden('This page is for admins only', 'ADMIN_ONLY'))
    return
  }
  next()
}

export function requireCreator(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth?.creatorProfileId) {
    next(ApiError.forbidden('Creator profile not found', 'CREATOR_ONLY'))
    return
  }
  next()
}
