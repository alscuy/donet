import { Router } from 'express'
import { z } from 'zod'
import rateLimit from 'express-rate-limit'
import QRCode from 'qrcode'
import type { Currency } from '@prisma/client'
import { prisma } from '../db.js'
import { env } from '../config.js'
import { ApiError } from '../lib/errors.js'
import { convertToIdr, getRateToIdr } from '../services/currency.js'
import { getPaymentAdapter } from '../services/payments.js'
import { creatorPublic, donationSummary, num } from '../lib/serialize.js'
import { calculateFees, processPaymentNotification, supporterKeyForDonation } from '../services/payments-processing.js'
import { donationSchema } from '../../../shared/schemas.js'
import { optionalAuthenticate } from '../middleware/auth.js'
import { triggerWebhook } from '../services/webhooks.js'
import { enrichYoutubeMetadata, isProviderEnabled, parseMediaUrl, type ParsedMedia } from '../services/media.js'
import { isTrustedUploadUrl } from '../services/uploads.js'
import { newReference } from '../lib/crypto.js'

export const publicRouter = Router()

const donationLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 80,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Terlalu banyak permintaan donasi. Tunggu beberapa menit.', code: 'RATE_LIMITED' } },
})

const publicCreatorInclude = {
  user: { select: { id: true, isSuspended: true, deletedAt: true } },
} as const

publicRouter.get('/creators', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase()
  const creators = await prisma.creatorProfile.findMany({
    where: { donationPageEnabled: true, user: { isSuspended: false, deletedAt: null } },
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'asc' }],
    take: 36,
  })
  const enriched = await Promise.all(
    creators
      .filter((creator) => {
        if (!q) return true
        return (
          creator.username.toLowerCase().includes(q) ||
          creator.displayName.toLowerCase().includes(q) ||
          (creator.category ?? '').toLowerCase().includes(q)
        )
      })
      .map(async (creator) => {
        const [agg, supporterCount, activeGoal] = await Promise.all([
          prisma.donation.aggregate({ where: { creatorId: creator.id, status: 'PAID' }, _sum: { amountIdr: true }, _count: { _all: true } }),
          prisma.supporter.count({ where: { creatorId: creator.id, donationCount: { gt: 0 } } }),
          prisma.donationGoal.findFirst({
            where: { creatorId: creator.id, status: 'ACTIVE', isActive: true },
            orderBy: { createdAt: 'desc' },
            select: { id: true, title: true, currentAmount: true, targetAmount: true, endDate: true },
          }),
        ])
        return {
          ...creatorPublic(creator),
          totalRaised: num(agg._sum.amountIdr),
          donationCount: agg._count._all,
          supporterCount,
          activeGoal: activeGoal
            ? {
                id: activeGoal.id,
                title: activeGoal.title,
                currentAmount: num(activeGoal.currentAmount),
                targetAmount: num(activeGoal.targetAmount),
                endDate: activeGoal.endDate,
              }
            : null,
        }
      }),
  )
  res.json({ data: { creators: enriched } })
})

publicRouter.get('/creators/:username', async (req, res) => {
  const username = String(req.params.username).replace(/^@/, '').toLowerCase()
  const creator = await prisma.creatorProfile.findUnique({
    where: { username },
    include: {
      ...publicCreatorInclude,
      settings: true,
    },
  })
  if (!creator || creator.donationPageEnabled === false) throw ApiError.notFound('Creator page not found', 'CREATOR_NOT_FOUND')
  if (creator.user.isSuspended || creator.user.deletedAt) {
    throw ApiError.notFound('Creator page is unavailable', 'CREATOR_UNAVAILABLE')
  }

  const now = new Date()
  const [
    goals,
    recentDonations,
    topSupporters,
    achievements,
    totalAgg,
    supporterCount,
    activePollRaw,
    activeChallenge,
  ] = await Promise.all([
    prisma.donationGoal.findMany({
      where: { creatorId: creator.id, status: 'ACTIVE', isActive: true },
      orderBy: [{ createdAt: 'desc' }],
      include: { milestones: { orderBy: { percentage: 'asc' } } },
      take: 6,
    }),
    prisma.donation.findMany({
      where: { creatorId: creator.id, status: 'PAID' },
      orderBy: { paidAt: 'desc' },
      take: 10,
      include: {
        message: true,
        supporter: { include: { level: true } },
        mediaRequest: true,
      },
    }),
    prisma.supporter.findMany({
      where: { creatorId: creator.id, showOnLeaderboard: true, isAnonymous: false, donationCount: { gt: 0 } },
      orderBy: { totalAmount: 'desc' },
      take: 10,
      include: { level: true },
    }),
    prisma.achievement.findMany({
      where: { creatorId: creator.id, isActive: true },
      orderBy: [{ isSystem: 'desc' }, { threshold: 'asc' }],
      include: {
        _count: { select: { unlocks: true } },
        unlocks: {
          orderBy: { unlockedAt: 'desc' },
          take: 3,
          include: { supporter: { select: { displayName: true, isAnonymous: true } } },
        },
      },
    }),
    prisma.donation.aggregate({ where: { creatorId: creator.id, status: 'PAID' }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.supporter.count({ where: { creatorId: creator.id, donationCount: { gt: 0 } } }),
    prisma.poll.findFirst({
      where: {
        creatorId: creator.id,
        status: 'ACTIVE',
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        options: {
          orderBy: { position: 'asc' },
          include: {
            votes: { where: { donation: { status: 'PAID' } }, select: { id: true } },
          },
        },
      },
    }),
    prisma.communityChallenge.findFirst({
      where: { creatorId: creator.id, status: 'ACTIVE', endsAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const settings = creator.settings
  res.json({
    data: {
      creator: {
        ...creatorPublic(creator),
        settings: {
          currency: settings?.currency ?? 'IDR',
          donationMin: settings?.donationMin ?? 10000,
          donationMax: settings?.donationMax ?? 50_000_000,
          donationPresets: Array.isArray(settings?.donationPresets)
            ? (settings.donationPresets as number[])
            : [10000, 25000, 50000, 100000, 250000, 500000],
          donationMessageLimit: settings?.donationMessageLimit ?? 200,
          anonymousAllowed: settings?.anonymousAllowed ?? true,
          mediaMinDonation: settings?.mediaMinDonation ?? 25000,
          musicMinDonation: settings?.musicMinDonation ?? 0,
          alertMinDonation: settings?.alertMinDonation ?? 0,
          alertDurationSec: settings?.alertDurationSec ?? 8,
          alertDurationRules: Array.isArray(settings?.alertDurationRules)
            ? (settings.alertDurationRules as Array<{ minAmountIdr: number; durationSec: number }>)
            : [],
          mediaMinDurationSec: settings?.mediaMinDurationSec ?? 10,
          mediaMaxDurationSec: settings?.mediaMaxDurationSec ?? 300,
          mediaMaxItems: settings?.mediaMaxItems ?? 10,
          mediaAutoApprove: settings?.mediaAutoApprove ?? false,
          imageUploadAllowed: settings?.imageUploadAllowed ?? true,
          videoUploadAllowed: settings?.videoUploadAllowed ?? true,
          mediaLinkAllowed: settings?.mediaLinkAllowed ?? true,
          mediaUploadMaxMb: settings?.mediaUploadMaxMb ?? 25,
          enabledProviders: Array.isArray(settings?.enabledProviders)
            ? (settings?.enabledProviders as string[])
            : ['YOUTUBE', 'TIKTOK', 'SPOTIFY'],
          accentColor: settings?.accentColor ?? '#F4F4F2',
        },
      },
      stats: {
        totalRaised: num(totalAgg._sum.amountIdr),
        donationCount: totalAgg._count._all,
        supporterCount,
      },
      goals: goals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        description: goal.description,
        imageUrl: goal.imageUrl,
        targetAmount: num(goal.targetAmount),
        currentAmount: num(goal.currentAmount),
        startDate: goal.startDate,
        endDate: goal.endDate,
        status: goal.status,
        milestones: goal.milestones.map((milestone) => ({
          id: milestone.id,
          percentage: milestone.percentage,
          title: milestone.title,
          description: milestone.description,
          isReached: milestone.isReached,
          reachedAt: milestone.reachedAt,
        })),
      })),
      recentDonations: recentDonations.map((donation) => donationSummary(donation, { publicView: true })),
      topSupporters: topSupporters.map((supporter) => ({
        id: supporter.id,
        displayName: supporter.isAnonymous ? 'Anonim' : supporter.displayName,
        totalAmount: num(supporter.totalAmount),
        donationCount: supporter.donationCount,
        level: supporter.level ? { name: supporter.level.name, color: supporter.level.color, icon: supporter.level.icon } : null,
      })),
      achievements: achievements.map((achievement) => ({
        id: achievement.id,
        slug: achievement.slug,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon,
        color: achievement.color,
        criteria: achievement.criteria,
        threshold: num(achievement.threshold),
        imageUrl: achievement.imageUrl,
        unlockCount: achievement._count.unlocks,
        recentUnlockers: achievement.unlocks.map((unlock) => (unlock.supporter.isAnonymous ? 'Anonim' : unlock.supporter.displayName)),
      })),
      poll: activePollRaw
        ? {
            id: activePollRaw.id,
            question: activePollRaw.question,
            minDonation: num(activePollRaw.minDonation),
            endsAt: activePollRaw.endsAt,
            totalVotes: activePollRaw.options.reduce((sum, option) => sum + option.votes.length, 0),
            options: activePollRaw.options.map((option) => ({
              id: option.id,
              label: option.label,
              votes: option.votes.length,
            })),
          }
        : null,
      challenge: activeChallenge
        ? {
            id: activeChallenge.id,
            title: activeChallenge.title,
            description: activeChallenge.description,
            currentAmount: num(activeChallenge.currentAmount),
            targetAmount: num(activeChallenge.targetAmount),
            rewardDescription: activeChallenge.rewardDescription,
            endsAt: activeChallenge.endsAt,
          }
        : null,
    },
  })
})

publicRouter.get('/creators/:username/qr', async (req, res) => {
  const username = String(req.params.username).replace(/^@/, '').toLowerCase()
  const creator = await prisma.creatorProfile.findUnique({ where: { username }, select: { username: true, donationPageEnabled: true } })
  if (!creator || !creator.donationPageEnabled) throw ApiError.notFound('Creator not found', 'CREATOR_NOT_FOUND')
  const url = `${env.APP_URL}/@${creator.username}`
  const format = String(req.query.format ?? 'png').toLowerCase() === 'svg' ? 'svg' : 'png'
  if (format === 'svg') {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 2, width: 640, color: { dark: '#111318', light: '#FFFFFF' } })
    res.setHeader('Content-Type', 'image/svg+xml')
    res.setHeader('Content-Disposition', `attachment; filename="donet-${creator.username}-qr.svg"`)
    res.send(svg)
    return
  }
  const buffer = await QRCode.toBuffer(url, {
    type: 'png',
    margin: 2,
    width: 1024,
    color: { dark: '#111318', light: '#FFFFFF' },
    errorCorrectionLevel: 'H',
  })
  res.setHeader('Content-Type', 'image/png')
  res.setHeader('Content-Disposition', `attachment; filename="donet-${creator.username}-qr.png"`)
  res.send(buffer)
})

publicRouter.get('/qris/dynamic', async (req, res) => {
  const { amount, reference, expiresAt } = req.query
  const amountNum = Number(amount)
  const ref = String(reference)
  const exp = String(expiresAt)
  if (!amountNum || !ref || !exp) throw ApiError.badRequest('Missing QRIS dynamic params', 'MISSING_QRIS_PARAMS')
  const payload = `DONET-QRISS|${ref}|${amountNum}|${exp}`
  try {
    const buffer = await QRCode.toBuffer(payload, {
      type: 'png',
      margin: 2,
      width: 512,
      color: { dark: '#111318', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    })
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Content-Disposition', `attachment; filename="qris-dynamic.png"`)
    res.send(buffer)
  } catch (e) {
    res.status(500).json({ error: { message: 'Gagal generate QRIS code' } })
  }
})

publicRouter.get('/public/rates', async (_req, res) => {
  const rates = await Promise.all(['IDR', 'USD', 'MYR', 'SGD', 'EUR', 'GBP', 'JPY'].map((currency) => getRateToIdr(currency)))
  res.json({ data: { rates, note: 'QRIS selalu diproses dalam IDR. Mata uang asing hanya untuk tampilan dan konversi.' } })
})

publicRouter.get('/public/creators/:username/shop', async (req, res) => {
  const username = String(req.params.username).replace(/^@/, '').toLowerCase()
  const creator = await prisma.creatorProfile.findUnique({
    where: { username },
    include: { user: { select: { isSuspended: true } } },
  })
  if (!creator || !creator.donationPageEnabled || creator.user.isSuspended) {
    throw ApiError.notFound('Creator page not found', 'CREATOR_NOT_FOUND')
  }
  const [items, schedule] = await Promise.all([
    prisma.shopItem.findMany({
      where: { creatorId: creator.id, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    }),
    prisma.streamSchedule.findMany({
      where: { creatorId: creator.id, isActive: true, startsAt: { gte: new Date(Date.now() - 86400000) } },
      orderBy: { startsAt: 'asc' },
      take: 10,
    }),
  ])
  res.json({
    data: {
      items: items.map((item) => ({ ...item, priceIdr: num(item.priceIdr) })),
      schedule,
    },
  })
})

publicRouter.post('/public/creators/:username/shop/order', donationLimiter, optionalAuthenticate, async (req, res) => {
  const username = String(req.params.username).replace(/^@/, '').toLowerCase()
  const creator = await prisma.creatorProfile.findUnique({
    where: { username },
    include: { settings: true, user: { select: { isSuspended: true } } },
  })
  if (!creator || !creator.donationPageEnabled || creator.user.isSuspended) {
    throw ApiError.notFound('Creator page not found', 'CREATOR_NOT_FOUND')
  }
  const body = z.object({
    itemId: z.string().min(1),
    buyerName: z.string().min(2).max(120),
    buyerEmail: z.string().email().optional().nullable(),
    message: z.string().max(200).optional().nullable(),
  }).parse(req.body)
  const item = await prisma.shopItem.findFirst({ where: { id: body.itemId, creatorId: creator.id, isActive: true } })
  if (!item) throw ApiError.notFound('Item not found', 'ITEM_NOT_FOUND')

  const reference = newReference('SHP')
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000)
  const adapter = getPaymentAdapter()
  const charge = await adapter.createQris({
    reference,
    amount: item.priceIdr,
    customerName: body.buyerName,
    customerEmail: body.buyerEmail ?? undefined,
    description: `Shop order ${item.name} from @${creator.username}`,
    expiresAt,
  })
  const amountIdr = Math.round(charge.grossAmount ?? item.priceIdr)
  const settings = creator.settings
  const fees = calculateFees(amountIdr, settings ? num(settings.platformFeePercent) : 0)

  await prisma.$transaction(async (tx) => {
    let supporter = await tx.supporter.findFirst({ where: { creatorId: creator.id, displayName: body.buyerName } })
    if (!supporter) {
      supporter = await tx.supporter.create({
        data: {
          creatorId: creator.id,
          supporterKey: `shop:${body.buyerEmail ?? body.buyerName.toLowerCase()}`,
          displayName: body.buyerName,
          email: body.buyerEmail ?? null,
          isAnonymous: false,
          showOnLeaderboard: true,
        },
      })
    }
    const donation = await tx.donation.create({
      data: {
        creatorId: creator.id,
        supporterId: supporter.id,
        viewerId: req.auth?.userId ?? null,
        reference,
        donorName: body.buyerName,
        donorEmail: body.buyerEmail ?? null,
        isAnonymous: false,
        originalAmount: amountIdr,
        originalCurrency: 'IDR',
        exchangeRate: 1,
        amountIdr,
        status: 'PENDING',
        expiresAt,
      },
    })
    await tx.shopOrder.create({
      data: {
        creatorId: creator.id,
        itemId: item.id,
        supporterId: supporter.id,
        reference: donation.reference,
        amountIdr,
        buyerName: body.buyerName,
        buyerEmail: body.buyerEmail ?? null,
        message: body.message ?? null,
      },
    })
  })

  res.status(201).json({
    data: {
      reference,
      amountIdr,
      item: { id: item.id, name: item.name, priceIdr: num(item.priceIdr) },
      payment: { qrString: charge.qrString, qrUrl: charge.qrUrl, expiresAt },
    },
  })
})

publicRouter.post('/public/shop/:reference/confirm', donationLimiter, async (req, res) => {
  const reference = String(req.params.reference)
  const order = await prisma.shopOrder.findUnique({ where: { reference } })
  if (!order || order.status !== 'PENDING') throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND')
  const result = await processPaymentNotification({
    providerRef: `QRISS-${reference}`,
    status: 'PAID',
    grossAmount: num(order.amountIdr),
    providerTransactionId: `shop_${Date.now()}`,
    raw: { channel: 'SHOPEEPAY', confirmedVia: 'already_pay', paidAt: new Date().toISOString() },
  })
  await prisma.shopOrder.update({ where: { reference }, data: { status: 'PAID', paidAt: new Date() } })
  res.json({ data: { reference, status: result.outcome === 'ALREADY_PAID' ? 'PAID' : result.outcome } })
})

publicRouter.post('/creators/:username/donations', donationLimiter, optionalAuthenticate, async (req, res) => {
  const username = String(req.params.username).replace(/^@/, '').toLowerCase()
  const input = donationSchema.parse(req.body)
  const creator = await prisma.creatorProfile.findUnique({
    where: { username },
    include: { settings: true, user: { select: { id: true, isSuspended: true } } },
  })
  if (!creator || !creator.donationPageEnabled || creator.user.isSuspended) {
    throw ApiError.notFound('Creator page not found', 'CREATOR_NOT_FOUND')
  }
  const settings = creator.settings
  if (!settings) throw ApiError.badRequest('Creator belum mengatur halaman donasi', 'SETTINGS_MISSING')
  if (input.isAnonymous && !settings.anonymousAllowed) {
    throw ApiError.badRequest('Donasi anonim tidak diaktifkan oleh creator ini.', 'ANONYMOUS_DISABLED')
  }
  if (input.message && input.message.length > settings.donationMessageLimit) {
    throw ApiError.badRequest(`Pesan maksimal ${settings.donationMessageLimit} karakter.`, 'MESSAGE_TOO_LONG')
  }

  const currency = input.currency as string
  const quote = await getRateToIdr(currency)
  const amountIdr = convertToIdr(input.amount, quote.rate)
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) throw ApiError.badRequest('Nominal donasi tidak valid', 'INVALID_AMOUNT')
  if (amountIdr < settings.donationMin) {
    throw ApiError.badRequest(`Minimum donation is Rp${settings.donationMin.toLocaleString('id-ID')}.`, 'BELOW_MINIMUM', {
      minimumIdr: settings.donationMin,
    })
  }
  if (amountIdr > settings.donationMax) {
    throw ApiError.badRequest(`Maximum donation is Rp${settings.donationMax.toLocaleString('id-ID')}.`, 'ABOVE_MAXIMUM', {
      maximumIdr: settings.donationMax,
    })
  }

  let goalId: string | null = null
  if (input.goalId) {
    const goal = await prisma.donationGoal.findFirst({ where: { id: input.goalId, creatorId: creator.id, status: 'ACTIVE', isActive: true } })
    if (!goal) throw ApiError.badRequest('Selected goal is not active.', 'GOAL_INVALID')
    goalId = goal.id
  } else {
    const activeGoal = await prisma.donationGoal.findFirst({
      where: { creatorId: creator.id, status: 'ACTIVE', isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    goalId = activeGoal?.id ?? null
  }

  let mediaData: ParsedMedia | null = null
  let uploadData: {
    url: string
    kind: 'IMAGE' | 'VIDEO'
    title: string | null
    thumbnailUrl: string | null
    publicId: string | null
    mimeType: string | null
    sizeBytes: number | null
  } | null = null
  if (input.mediaUrl && input.mediaUpload) {
    throw ApiError.badRequest('Attach either a media link or an uploaded file, not both.', 'MULTIPLE_MEDIA')
  }
  if (input.mediaUrl) {
    if (!settings.mediaLinkAllowed) {
      throw ApiError.badRequest('This creator has turned off media links.', 'MEDIA_LINK_DISABLED')
    }
    if (amountIdr < settings.mediaMinDonation) {
      throw ApiError.badRequest(
        `Media shares require a minimum donation of Rp${settings.mediaMinDonation.toLocaleString('id-ID')}.`,
        'MEDIA_MIN_DONATION',
        { mediaMinDonation: settings.mediaMinDonation },
      )
    }
    const parsed = parseMediaUrl(input.mediaUrl)
    if (!isProviderEnabled(settings.enabledProviders, parsed.provider)) {
      throw ApiError.badRequest(`${parsed.provider} links are currently not accepted by this creator.`, 'MEDIA_PROVIDER_DISABLED')
    }
    if ((parsed.provider as string) === 'SPOTIFY' && settings.musicMinDonation > 0 && amountIdr < settings.musicMinDonation) {
      throw ApiError.badRequest(
        `Music requests require a minimum donation of Rp${settings.musicMinDonation.toLocaleString('id-ID')}.`,
        'MUSIC_MIN_DONATION',
        { musicMinDonation: settings.musicMinDonation },
      )
    }
    mediaData = await enrichYoutubeMetadata(parsed)
  }
  if (input.mediaUpload) {
    if (input.mediaUpload.kind === 'IMAGE' && !settings.imageUploadAllowed) {
      throw ApiError.badRequest('This creator has turned off image attachments.', 'IMAGE_UPLOAD_DISABLED')
    }
    if (input.mediaUpload.kind === 'VIDEO' && !settings.videoUploadAllowed) {
      throw ApiError.badRequest('This creator has turned off video attachments.', 'VIDEO_UPLOAD_DISABLED')
    }
    if (amountIdr < settings.mediaMinDonation) {
      throw ApiError.badRequest(
        `Media attachments require a minimum donation of Rp${settings.mediaMinDonation.toLocaleString('id-ID')}.`,
        'MEDIA_MIN_DONATION',
        { mediaMinDonation: settings.mediaMinDonation },
      )
    }
    if (!isTrustedUploadUrl(input.mediaUpload.url)) {
      throw ApiError.badRequest('The attachment was not uploaded through DONET.', 'UNTRUSTED_UPLOAD_URL')
    }
    uploadData = {
      url: input.mediaUpload.url,
      kind: input.mediaUpload.kind,
      title: input.mediaUpload.title?.trim() || null,
      thumbnailUrl: input.mediaUpload.thumbnailUrl || (input.mediaUpload.kind === 'IMAGE' ? input.mediaUpload.url : null),
      publicId: input.mediaUpload.publicId?.trim() || null,
      mimeType: input.mediaUpload.mimeType?.trim() || null,
      sizeBytes: input.mediaUpload.sizeBytes ?? null,
    }
  }

  if (input.pollId || input.pollOptionId) {
    if (!input.pollId || !input.pollOptionId) throw ApiError.badRequest('Poll selection is incomplete.', 'POLL_INVALID')
    const poll = await prisma.poll.findFirst({
      where: {
        id: input.pollId,
        creatorId: creator.id,
        status: 'ACTIVE',
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
      },
      include: { options: true },
    })
    if (!poll) throw ApiError.badRequest('Polling tidak aktif atau sudah berakhir.', 'POLL_INACTIVE')
    if (amountIdr < num(poll.minDonation)) {
      throw ApiError.badRequest(`Polling ini membutuhkan donasi minimal Rp${num(poll.minDonation).toLocaleString('id-ID')}.`, 'POLL_MIN_DONATION')
    }
    if (!poll.options.some((option) => option.id === input.pollOptionId)) {
      throw ApiError.badRequest('Pilihan polling tidak valid.', 'POLL_OPTION_INVALID')
    }
  }

  const adapter = getPaymentAdapter()
  const reference = newReference('DNT')
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000)
  const charge = await adapter.createQris({
    reference,
    amount: amountIdr,
    customerName: input.isAnonymous ? 'Donatur DONET' : input.donorName,
    customerEmail: input.donorEmail || undefined,
    description: `Support for @${creator.username}`,
    expiresAt,
  })
  const grossAmount = Math.round(charge.grossAmount ?? amountIdr)
  const baseFees = calculateFees(amountIdr, num(settings.platformFeePercent))
  const gatewayFee = charge.gatewayFee ?? baseFees.gatewayFee
  const platformFee = baseFees.platformFee
  const netAmount = Math.max(0, grossAmount - gatewayFee - platformFee)
  const fees = { gatewayFee, platformFee, netAmount }
  const donorEmail = input.donorEmail ? input.donorEmail.trim().toLowerCase() : null
  const supporterKey = supporterKeyForDonation(creator.id, {
    email: donorEmail,
    viewerId: req.auth?.userId,
    name: input.donorName,
    anonymous: input.isAnonymous,
  })

  const donation = await prisma.$transaction(async (tx) => {
    let supporter = await tx.supporter.findUnique({ where: { creatorId_supporterKey: { creatorId: creator.id, supporterKey } } })
    if (!supporter) {
      supporter = await tx.supporter.create({
        data: {
          creatorId: creator.id,
          userId: req.auth?.userId ?? null,
          supporterKey,
          displayName: input.donorName.trim(),
          email: donorEmail,
          isAnonymous: input.isAnonymous,
          showOnLeaderboard: !input.isAnonymous,
        },
      })
    } else if (input.isAnonymous) {
      supporter = await tx.supporter.update({
        where: { id: supporter.id },
        data: { isAnonymous: true, showOnLeaderboard: false, userId: supporter.userId ?? req.auth?.userId ?? null },
      })
    }

    if (input.pollId) {
      const existingVote = await tx.pollVote.findUnique({
        where: { pollId_supporterId: { pollId: input.pollId, supporterId: supporter.id } },
      })
      if (existingVote) throw ApiError.conflict('Kamu sudah memberikan suara di polling ini.', 'ALREADY_VOTED')
    }

    const created = await tx.donation.create({
      data: {
        creatorId: creator.id,
        supporterId: supporter.id,
        goalId,
        viewerId: req.auth?.userId ?? null,
        reference,
        donorName: input.donorName.trim(),
        donorEmail,
        isAnonymous: input.isAnonymous,
        originalAmount: input.amount,
        originalCurrency: currency as Currency,
        exchangeRate: quote.rate,
        amountIdr,
        status: 'PENDING',
        expiresAt,
        ...(input.message?.trim()
          ? { message: { create: { content: input.message.trim(), charCount: input.message.trim().length } } }
          : {}),
        ...(mediaData
          ? {
              mediaRequest: {
                create: {
                  creatorId: creator.id,
                  supporterId: supporter.id,
                  provider: mediaData.provider,
                  kind: 'LINK',
                  url: mediaData.url,
                  videoId: mediaData.videoId,
                  title: mediaData.title,
                  thumbnailUrl: mediaData.thumbnailUrl,
                  message: input.mediaMessage?.trim() || null,
                  donationAmount: amountIdr,
                  priority: input.addToPlaylist ? 1 : 0,
                  status: 'PENDING',
                  isSuspicious: mediaData.suspicious === true,
                  suspicionReason: mediaData.suspicious === true ? 'Shortened or redirect link detected.' : null,
                },
              },
            }
          : {}),
        ...(uploadData
          ? {
              mediaRequest: {
                create: {
                  creatorId: creator.id,
                  supporterId: supporter.id,
                  provider: 'UPLOAD',
                  kind: uploadData.kind,
                  url: uploadData.url,
                  publicId: uploadData.publicId,
                  mimeType: uploadData.mimeType,
                  sizeBytes: uploadData.sizeBytes,
                  title: uploadData.title ?? (uploadData.kind === 'IMAGE' ? 'Uploaded image' : 'Uploaded video'),
                  thumbnailUrl: uploadData.thumbnailUrl,
                  message: input.mediaMessage?.trim() || null,
                  donationAmount: amountIdr,
                  priority: input.addToPlaylist ? 1 : 0,
                  status: 'PENDING',
                },
              },
            }
          : {}),
        ...(input.pollId && input.pollOptionId
          ? {
              pollVote: {
                create: {
                  pollId: input.pollId,
                  pollOptionId: input.pollOptionId,
                  supporterId: supporter.id,
                  userId: req.auth?.userId ?? null,
                  voterName: input.isAnonymous ? 'Anonim' : input.donorName.trim(),
                },
              },
            }
          : {}),
      },
      include: { message: true, mediaRequest: true },
    })

    await tx.paymentTransaction.create({
      data: {
        donationId: created.id,
        creatorId: creator.id,
        provider: charge.provider,
        providerRef: charge.providerRef,
        providerTransactionId: charge.providerTransactionId,
        grossAmount: charge.grossAmount ?? amountIdr,
        gatewayFee: fees.gatewayFee,
        platformFee: fees.platformFee,
        netAmount: fees.netAmount,
        currency: 'IDR',
        status: 'PENDING',
        settlementStatus: 'PENDING',
        qrString: charge.qrString,
        qrUrl: charge.qrUrl,
        expiresAt,
        rawResponse: charge.raw as object,
      },
    })
    return created
  })

  await triggerWebhook(creator.id, 'donation.created', {
    reference: donation.reference,
    amountIdr,
    originalAmount: input.amount,
    originalCurrency: currency,
    donorName: input.isAnonymous ? 'Anonim' : input.donorName,
  }).catch(() => undefined)

  res.status(201).json({
    data: {
      reference: donation.reference,
      status: 'PENDING',
      expiresAt,
      amountIdr,
      originalAmount: input.amount,
      originalCurrency: currency,
      exchangeRate: quote.rate,
      rateSource: quote.source,
      rateFetchedAt: quote.fetchedAt,
      payment: {
        provider: charge.provider,
        providerRef: charge.providerRef,
        qrString: charge.qrString,
        qrUrl: charge.qrUrl ?? null,
        expiresAt,
        sandbox: charge.provider === 'SANDBOX',
      },
      creator: { username: creator.username, displayName: creator.displayName },
      note: 'QRIS diproses dalam IDR melalui ShopeePay.',
    },
  })
})

publicRouter.get('/public/supporters/:id', async (req, res) => {
  const supporter = await prisma.supporter.findUnique({
    where: { id: req.params.id },
    include: {
      creator: true,
      level: true,
      achievements: {
        orderBy: { unlockedAt: 'desc' },
        include: { achievement: { select: { name: true, description: true, icon: true, color: true } } },
      },
      donations: {
        where: { status: 'PAID' },
        orderBy: { paidAt: 'desc' },
        take: 8,
        include: { message: true },
      },
    },
  })
  if (!supporter || supporter.donationCount === 0) throw ApiError.notFound('Supporter passport tidak ditemukan', 'SUPPORTER_NOT_FOUND')
  const rank = supporter.isAnonymous
    ? null
    : (await prisma.supporter.count({ where: { creatorId: supporter.creatorId, totalAmount: { gt: supporter.totalAmount } } })) + 1
  const creator = creatorPublic(supporter.creator)
  res.json({
    data: {
      passport: {
        id: supporter.id,
        displayName: supporter.isAnonymous ? 'Anonim' : supporter.displayName,
        isAnonymous: supporter.isAnonymous,
        totalAmount: supporter.isAnonymous ? null : num(supporter.totalAmount),
        donationCount: supporter.donationCount,
        rank,
        joinedAt: supporter.firstSupportedAt,
        lastSupportedAt: supporter.lastSupportedAt,
        level: supporter.level ? { name: supporter.level.name, color: supporter.level.color, icon: supporter.level.icon } : null,
        achievements: supporter.achievements.map((unlock) => ({
          id: unlock.id,
          name: unlock.achievement.name,
          description: unlock.achievement.description,
          icon: unlock.achievement.icon,
          color: unlock.achievement.color,
          unlockedAt: unlock.unlockedAt,
        })),
        recentSupport: supporter.donations.map((donation) => ({
          id: donation.id,
          amountIdr: num(donation.amountIdr),
          message: supporter.isAnonymous ? null : donation.message?.content ?? null,
          paidAt: donation.paidAt,
        })),
      },
      creator,
      privacyNote: supporter.isAnonymous
        ? 'Supporter memilih privasi anonim. Nominal dan riwayat dukungan tidak ditampilkan.'
        : 'Hanya data kontribusi publik yang ditampilkan. Email dan data pribadi tidak pernah dipublikasikan.',
    },
  })
})

async function markExpiredIfNeeded(reference: string) {
  const donation = await prisma.donation.findUnique({
    where: { reference },
    include: { payment: true },
  })
  if (!donation?.payment) return
  const payment = donation.payment
  if (payment.status === 'PENDING' && payment.expiresAt < new Date()) {
    await processPaymentNotification({ providerRef: payment.providerRef, status: 'EXPIRED', grossAmount: num(payment.grossAmount) })
  }
}

publicRouter.get('/public/donations/:reference', async (req, res) => {
  const reference = String(req.params.reference)
  await markExpiredIfNeeded(reference)
  const donation = await prisma.donation.findUnique({
    where: { reference },
    include: {
      message: true,
      payment: true,
      creator: { select: { username: true, displayName: true, avatarUrl: true } },
    },
  })
  if (!donation || !donation.payment) throw ApiError.notFound('Transaksi donasi tidak ditemukan', 'DONATION_NOT_FOUND')
  const payment = donation.payment
  res.json({
    data: {
      reference: donation.reference,
      status: donation.status,
      donorName: donation.isAnonymous ? 'Anonim' : donation.donorName,
      isAnonymous: donation.isAnonymous,
      amountIdr: num(donation.amountIdr),
      originalAmount: num(donation.originalAmount),
      originalCurrency: donation.originalCurrency,
      exchangeRate: num(donation.exchangeRate),
      message: donation.message?.content ?? null,
      createdAt: donation.createdAt,
      paidAt: donation.paidAt,
      expiresAt: payment.expiresAt,
      payment: {
        provider: payment.provider,
        providerRef: payment.providerRef,
        status: payment.status,
        qrString: payment.status === 'PENDING' ? payment.qrString : null,
        qrUrl: payment.status === 'PENDING' ? payment.qrUrl : null,
        amount: num(payment.grossAmount),
        expiresAt: payment.expiresAt,
        paidAt: payment.paidAt,
        sandbox: payment.provider === 'SANDBOX' && env.sandboxEnabled,
      },
      creator: donation.creator,
    },
  })
})

publicRouter.post('/public/donations/:reference/confirm', donationLimiter, async (req, res) => {
  const reference = String(req.params.reference)
  await markExpiredIfNeeded(reference)
  const donationLookup = await prisma.donation.findUnique({
    where: { reference },
    include: { payment: true },
  })
  if (!donationLookup?.payment) throw ApiError.notFound('Transaksi tidak ditemukan', 'PAYMENT_NOT_FOUND')
  const payment = donationLookup.payment
  if (payment.status === 'EXPIRED' || payment.status === 'FAILED') {
    throw ApiError.badRequest('Transaksi sudah kedaluwarsa atau gagal. Buat donasi baru.', 'PAYMENT_EXPIRED')
  }
  const result = await processPaymentNotification({
    providerRef: payment.providerRef,
    status: 'PAID',
    grossAmount: num(payment.grossAmount),
    providerTransactionId: payment.providerTransactionId ?? `spay_${Date.now()}`,
    raw: { channel: 'SHOPEEPAY', confirmedVia: 'already_pay', paidAt: new Date().toISOString() },
  })
  res.json({ data: { reference, status: result.outcome === 'ALREADY_PAID' ? 'PAID' : result.outcome } })
})

publicRouter.post('/public/donations/:reference/simulate', donationLimiter, async (req, res) => {
  if (env.isProduction || !env.sandboxEnabled) {
    throw ApiError.notFound('Simulator pembayaran hanya tersedia di lingkungan development.', 'SANDBOX_DISABLED')
  }
  const reference = String(req.params.reference)
  await markExpiredIfNeeded(reference)
  const donationLookup = await prisma.donation.findUnique({
    where: { reference },
    include: { payment: true },
  })
  if (!donationLookup?.payment) throw ApiError.notFound('Transaksi tidak ditemukan', 'PAYMENT_NOT_FOUND')
  const payment = donationLookup.payment
  if (payment.provider !== 'SANDBOX') {
    throw ApiError.badRequest('Simulator hanya berlaku untuk transaksi sandbox.', 'NOT_SANDBOX')
  }
  if (payment.status === 'EXPIRED' || payment.status === 'FAILED') {
    throw ApiError.badRequest('Transaksi sudah kedaluwarsa atau gagal. Buat donasi baru.', 'PAYMENT_EXPIRED')
  }
  const result = await processPaymentNotification({
    providerRef: payment.providerRef,
    status: 'PAID',
    grossAmount: num(payment.grossAmount),
    providerTransactionId: payment.providerTransactionId ?? `sandbox_${Date.now()}`,
    raw: { simulated: true, paidAt: new Date().toISOString() },
  })
  res.json({ data: { reference, status: result.outcome === 'ALREADY_PAID' ? 'PAID' : result.outcome, simulated: true } })
})

publicRouter.post('/public/reports', donationLimiter, optionalAuthenticate, async (req, res) => {
  const targetType = String(req.body?.targetType ?? '').slice(0, 60)
  const targetId = String(req.body?.targetId ?? '').slice(0, 80)
  const reason = String(req.body?.reason ?? '').trim().slice(0, 180)
  const details = String(req.body?.details ?? '').trim().slice(0, 1000)
  if (!targetType || !targetId || !reason) throw ApiError.badRequest('Data laporan tidak lengkap', 'VALIDATION_ERROR')
  const report = await prisma.report.create({
    data: {
      reporterId: req.auth?.userId ?? null,
      targetType,
      targetId,
      reason,
      details: details || null,
    },
  })
  res.status(201).json({ data: { id: report.id, message: 'Laporan diterima dan akan ditinjau admin.' } })
})
