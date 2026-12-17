import type { Role } from '@prisma/client'
import jwt from 'jsonwebtoken'
import { env } from '../config.js'

export type AccessPayload = {
  sub: string
  role: Role
  type: 'access'
}

export function signAccessToken(userId: string, role: Role) {
  return jwt.sign({ sub: userId, role, type: 'access' } satisfies AccessPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  })
}

export function verifyAccessToken(token: string): AccessPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload
  if (payload.type !== 'access' || !payload.sub) throw new Error('Invalid access token')
  return payload
}
