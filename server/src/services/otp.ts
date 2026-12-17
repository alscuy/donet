import bcrypt from 'bcryptjs'
import type { OtpPurpose, User } from '@prisma/client'
import { env } from '../config.js'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { numericCode } from '../lib/crypto.js'
import { sendOtpEmail } from './email.js'

const OTP_TTL_MINUTES = 10
const RESEND_COOLDOWN_SECONDS = 60
const MAX_SENDS_PER_HOUR = 5

export async function requestOtp(
  user: Pick<User, 'id' | 'email'>,
  purpose: OtpPurpose,
  options: { force?: boolean } = {},
): Promise<{ sent: boolean; devOtp?: string; cooldownSeconds?: number }> {
  const now = new Date()
  const latest = await prisma.otpVerification.findFirst({
    where: { userId: user.id, purpose },
    orderBy: { createdAt: 'desc' },
  })
  if (latest && !options.force) {
    const since = (now.getTime() - latest.lastSentAt.getTime()) / 1000
    if (since < RESEND_COOLDOWN_SECONDS) {
      return { sent: false, cooldownSeconds: Math.ceil(RESEND_COOLDOWN_SECONDS - since) }
    }
  }
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const hourlyCount = await prisma.otpVerification.count({
    where: { userId: user.id, purpose, lastSentAt: { gte: hourAgo } },
  })
  if (hourlyCount >= MAX_SENDS_PER_HOUR) {
    throw ApiError.tooMany('Batas pengiriman OTP tercapai. Coba lagi dalam 1 jam.', 'OTP_LIMIT')
  }

  const code = numericCode(6)
  const codeHash = await bcrypt.hash(code, 10)
  await prisma.$transaction([
    prisma.otpVerification.updateMany({
      where: { userId: user.id, purpose, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.otpVerification.create({
      data: {
        userId: user.id,
        purpose,
        codeHash,
        expiresAt: new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000),
        lastSentAt: now,
      },
    }),
  ])

  await sendOtpEmail(user.email, code, purpose)
  return { sent: true, devOtp: env.exposeOtp ? code : undefined }
}

export async function verifyOtp(userId: string, purpose: OtpPurpose, code: string) {
  const record = await prisma.otpVerification.findFirst({
    where: { userId, purpose, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  })
  if (!record) throw ApiError.badRequest('Kode OTP tidak ditemukan. Minta kode baru.', 'OTP_NOT_FOUND')
  if (record.expiresAt < new Date()) {
    throw ApiError.badRequest('Kode OTP sudah kedaluwarsa. Minta kode baru.', 'OTP_EXPIRED')
  }
  if (record.attempts >= record.maxAttempts) {
    throw ApiError.tooMany('Terlalu banyak percobaan. Minta kode OTP baru.', 'OTP_ATTEMPTS')
  }
  const valid = await bcrypt.compare(code, record.codeHash)
  if (!valid) {
    const updated = await prisma.otpVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    })
    const left = Math.max(0, updated.maxAttempts - updated.attempts)
    throw ApiError.badRequest(`Kode OTP salah. Sisa percobaan: ${left}.`, 'OTP_INVALID')
  }
  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  })
  return record
}
