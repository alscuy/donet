import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().default(4000),
  APP_URL: z.string().default('https://donet-stream.vercel.app'),
  API_URL: z.string().default('https://donet-stream.vercel.app'),
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().default('a1b2c3d4e5f67890a1b2c3d4e5f67890a1b2c3d4e5f67890'),
  JWT_REFRESH_SECRET: z.string().default('f6e5d4c3b2a10987f6e5d4c3b2a10987f6e5d4c3b2a10987f6e5d4c3b2a10987'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('DONET <no-reply@localhost>'),
  EMAIL_USER: z.string().optional(),
  EMAIL_PASS: z.string().optional(),
  PAYMENT_PROVIDER: z.string().default('sandbox'),
  KIPAY_BASE_URL: z.string().default('https://api.kipay.biz.id'),
  KIPAY_API_KEY: z.string().optional(),
  KIPAY_WEBHOOK_SECRET: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SPOTIFY_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_SECRET: z.string().optional(),
  SPOTIFY_REDIRECT_URI: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  TIKTOK_CLIENT_KEY: z.string().optional(),
  TIKTOK_CLIENT_SECRET: z.string().optional(),
  TIKTOK_REDIRECT_URI: z.string().optional(),
  SANDBOX_ENABLED: z.string().default('true'),
  SANDBOX_AUTO_SETTLE_MINUTES: z.coerce.number().default(2),
  DEV_EXPOSE_OTP: z.string().default('true'),
  SEND_OTP_IN_RESPONSE: z.string().optional(),
  SETUP_TOKEN: z.string().optional(),
})

const parsed = envSchema.safeParse(process.env)
const raw = parsed.success ? parsed.data : envSchema.parse({
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'a1b2c3d4e5f67890a1b2c3d4e5f67890a1b2c3d4e5f67890',
  JWT_REFRESH_SECRET: 'f6e5d4c3b2a10987f6e5d4c3b2a10987f6e5d4c3b2a10987f6e5d4c3b2a10987',
})

const databaseUrl =
  raw.DATABASE_URL && raw.DATABASE_URL.trim().length > 0
    ? raw.DATABASE_URL
    : process.env.DATABASE_URL || ''

const smtpHost = raw.SMTP_HOST || (raw.EMAIL_USER ? 'smtp.gmail.com' : undefined)
const smtpPort = raw.SMTP_HOST ? raw.SMTP_PORT : raw.EMAIL_USER ? 587 : raw.SMTP_PORT
const smtpUser = raw.SMTP_USER || raw.EMAIL_USER
const smtpPass = raw.SMTP_PASS || raw.EMAIL_PASS
const smtpFrom = raw.SMTP_FROM || (raw.EMAIL_USER ? `DONET <${raw.EMAIL_USER}>` : 'DONET <no-reply@localhost>')

export const env = {
  ...raw,
  DATABASE_URL: databaseUrl,
  SMTP_HOST: smtpHost,
  SMTP_PORT: smtpPort,
  SMTP_USER: smtpUser,
  SMTP_PASS: smtpPass,
  SMTP_FROM: smtpFrom,
  isProduction: raw.NODE_ENV === 'production',
  isDevelopment: raw.NODE_ENV === 'development',
  sandboxEnabled: true,
  exposeOtp: true,
}

export const PLATFORM_FEE_PERCENT = 5
export const GATEWAY_FEE_PERCENT = 0.7
export const MIN_DONATION_IDR = 10_000
export const MIN_PAYOUT_IDR = 50_000
