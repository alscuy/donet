import { z } from 'zod'
import { CURRENCY_CODES } from './currencies.js'

export const usernameSchema = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, or underscores')

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[0-9]/, 'Must contain a number')

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Invalid email address').max(191),
  username: usernameSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the terms of service' }) }),
})

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

export const otpSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/, 'OTP code must be 6 digits'),
})

export const forgotPasswordSchema = z.object({ email: z.string().email() })

export const resetPasswordSchema = otpSchema.extend({ password: passwordSchema })

export const resendOtpSchema = z.object({
  email: z.string().email(),
  purpose: z.enum(['EMAIL_VERIFICATION', 'PASSWORD_RESET']).default('EMAIL_VERIFICATION'),
})

export const profileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  avatarUrl: z.string().url().max(2000).optional().or(z.literal('')),
  username: usernameSchema.optional(),
  displayName: z.string().min(2).max(120).optional(),
  bio: z.string().max(500).optional(),
  category: z.string().max(60).optional(),
  bannerUrl: z.string().url().max(2000).optional().or(z.literal('')),
  socialLinks: z
    .object({
      youtube: z.string().max(300).optional(),
      tiktok: z.string().max(300).optional(),
      instagram: z.string().max(300).optional(),
      x: z.string().max(300).optional(),
      discord: z.string().max(300).optional(),
      website: z.string().max(300).optional(),
    })
    .optional(),
})

const mediaUrlSchema = z
  .string()
  .url('Invalid media URL')
  .max(1000)
  .optional()
  .or(z.literal(''))

export const donationSchema = z.object({
  donorName: z.string().min(2, 'Name must be at least 2 characters').max(120),
  donorEmail: z.string().email('Invalid email address').optional().or(z.literal('')),
  isAnonymous: z.boolean().default(false),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  currency: z.enum(CURRENCY_CODES as [string, ...string[]]).default('IDR'),
  message: z.string().max(500, 'Message is too long').optional().or(z.literal('')),
  goalId: z.string().optional(),
  mediaUrl: mediaUrlSchema,
  mediaMessage: z.string().max(300).optional().or(z.literal('')),
  mediaUpload: z
    .object({
      url: z.string().url('Invalid attachment URL').max(1000),
      kind: z.enum(['IMAGE', 'VIDEO']),
      title: z.string().max(255).optional(),
      publicId: z.string().max(255).optional(),
      thumbnailUrl: z.string().url().max(1000).optional().or(z.literal('')),
      mimeType: z.string().max(100).optional(),
      sizeBytes: z.coerce.number().int().positive().optional(),
    })
    .optional(),
  addToPlaylist: z.boolean().default(false),
  pollId: z.string().optional(),
  pollOptionId: z.string().optional(),
  acceptTerms: z.literal(true).default(true),
})

export type DonationInput = z.infer<typeof donationSchema>

export const goalSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().max(1000).optional().or(z.literal('')),
  imageUrl: z.string().url().optional().or(z.literal('')),
  targetAmount: z.coerce.number().min(10000, 'Target must be at least Rp10,000'),
  startDate: z.string().optional().or(z.literal('')),
  endDate: z.string().optional().or(z.literal('')),
  milestones: z
    .array(
      z.object({
        percentage: z.coerce.number().int().min(1).max(100),
        title: z.string().min(1).max(160),
        description: z.string().max(300).optional().or(z.literal('')),
      }),
    )
    .max(10)
    .optional(),
})

export const achievementSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().min(2).max(500),
  icon: z.string().max(60).default('trophy'),
  imageUrl: z.string().url().max(2000).optional().or(z.literal('')),
  color: z.string().max(20).default('#F4F4F2'),
  criteria: z.enum(['TOTAL_AMOUNT', 'DONATION_COUNT', 'GOAL_COMPLETED', 'MEDIA_COUNT', 'SINGLE_DONATION']),
  threshold: z.coerce.number().min(1),
})

export const webhookEndpointSchema = z.object({
  url: z
    .string()
    .url()
    .max(1000)
    .refine((value) => /^https?:\/\//i.test(value), 'URL must start with http:// or https://'),
  description: z.string().max(255).optional().or(z.literal('')),
  events: z.array(z.string()).min(1, 'Select at least one event'),
  isActive: z.boolean().default(true),
})

export const payoutRequestSchema = z.object({
  payoutAccountId: z.string().min(1),
  amount: z.coerce.number().int('Amount must be a whole number.').min(50000, 'Minimum payout is Rp50,000'),
  note: z.string().max(300).optional().or(z.literal('')),
})

export const payoutAccountSchema = z.object({
  type: z.enum(['BANK', 'EWALLET']),
  provider: z.string().min(2).max(80),
  accountNumber: z.string().min(3).max(30).regex(/^d+$/, 'Account number must contain digits only.'),
  accountName: z.string().min(2).max(120),
})

export const pollSchema = z.object({
  question: z.string().min(3).max(255),
  options: z.array(z.string().min(1).max(160)).min(2).max(8),
  minDonation: z.coerce.number().min(0).default(0),
  endsAt: z.string().optional().or(z.literal('')),
  status: z.enum(['DRAFT', 'ACTIVE', 'CLOSED']).default('DRAFT'),
})

export const challengeSchema = z.object({
  title: z.string().min(3).max(180),
  description: z.string().max(1000).optional().or(z.literal('')),
  targetAmount: z.coerce.number().min(10000),
  rewardDescription: z.string().max(500).optional().or(z.literal('')),
  startsAt: z.string(),
  endsAt: z.string(),
})

export const actionSchema = z.object({
  name: z.string().min(2).max(120),
  type: z.enum(['SOUND', 'ANIMATION', 'ALERT', 'CUSTOM']),
  minAmount: z.coerce.number().min(1000),
  maxUsesPerStream: z.coerce.number().int().min(1).max(1000),
  cooldownSec: z.coerce.number().int().min(0).max(86400),
  isActive: z.boolean().default(true),
  config: z.record(z.unknown()).optional(),
})

export const WEBHOOK_EVENTS = [
  'donation.created',
  'donation.paid',
  'donation.refunded',
  'goal.updated',
  'goal.completed',
  'achievement.unlocked',
  'media.requested',
  'media.approved',
  'media.played',
  'payout.requested',
  'payout.completed',
] as const

export const OVERLAY_TYPES = [
  'DONATION_ALERT',
  'GOAL',
  'MEDIA',
  'PLAYLIST',
  'TOP_SUPPORTER',
  'RECENT_DONOR',
  'ACHIEVEMENT',
  'CHALLENGE',
  'LEADERBOARD',
  'LIVE_CHAT',
  'QR_CODE',
] as const

export type OverlayTypeValue = (typeof OVERLAY_TYPES)[number]

export const overlaySlug: Record<OverlayTypeValue, string> = {
  DONATION_ALERT: 'donation',
  GOAL: 'goals',
  MEDIA: 'media',
  PLAYLIST: 'playlist',
  TOP_SUPPORTER: 'top-supporter',
  RECENT_DONOR: 'recent-donor',
  ACHIEVEMENT: 'achievement',
  CHALLENGE: 'challenge',
  LEADERBOARD: 'leaderboard',
  LIVE_CHAT: 'live-chat',
  QR_CODE: 'qr',
}

export const slugToOverlay: Record<string, OverlayTypeValue> = Object.fromEntries(
  Object.entries(overlaySlug).map(([key, value]) => [value, key as OverlayTypeValue]),
) as Record<string, OverlayTypeValue>
