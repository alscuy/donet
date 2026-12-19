import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { authenticate, requireCreator } from '../middleware/auth.js'
import { donationSummary, num, parsePagination } from '../lib/serialize.js'
import { notifyAdmins, notifyUser, emitCreatorEvent } from '../services/realtime.js'
import { triggerWebhook } from '../services/webhooks.js'
import { creatorPreferenceData } from '../services/creator-provisioning.js'
import { payoutAccountSchema, payoutRequestSchema } from '../../../shared/schemas.js'
import { MIN_PAYOUT_IDR } from '../config.js'

export const creatorCoreRouter = Router()
creatorCoreRouter.use(authenticate, requireCreator)

type Range = { from: Date; to: Date; label: string; period: string }

function resolveRange(query: Record<string, unknown>): Range {
  const now = new Date()
  const period = String(query.period ?? '30d')
  if (period === 'custom') {
    const from = query.from ? new Date(String(query.from)) : new Date(now.getTime() - 30 * 86400000)
    const to = query.to ? new Date(String(query.to)) : now
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw ApiError.badRequest('Rentang tanggal tidak valid')
    if (from > to) throw ApiError.badRequest('Tanggal awal harus sebelum tanggal akhir')
    return { from, to: new Date(to.getTime() + 86399999), label: 'Custom range', period }
  }
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'today') return { from: startOfToday, to: now, label: 'Today', period }
  if (period === '7d') return { from: new Date(startOfToday.getTime() - 6 * 86400000), to: now, label: 'Last 7 days', period }
  if (period === 'month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1)
    return { from: first, to: now, label: 'This month', period }
  }
  return { from: new Date(startOfToday.getTime() - 29 * 86400000), to: now, label: 'Last 30 days', period }
}

function dayKey(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export async function buildIncomeSeries(creatorId: string, from: Date, to: Date, currencyLabel = 'IDR') {
  const donations = await prisma.donation.findMany({
    where: { creatorId, status: 'PAID', paidAt: { gte: from, lte: to } },
    select: { amountIdr: true, paidAt: true },
    orderBy: { paidAt: 'asc' },
  })
  const buckets = new Map<string, { amount: number; count: number }>()
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate())
  const maxDays = 400
  let steps = 0
  while (cursor <= end && steps < maxDays) {
    buckets.set(dayKey(cursor), { amount: 0, count: 0 })
    cursor.setDate(cursor.getDate() + 1)
    steps += 1
  }
  for (const donation of donations) {
    if (!donation.paidAt) continue
    const key = dayKey(donation.paidAt)
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.amount += num(donation.amountIdr)
      bucket.count += 1
    }
  }
  return {
    currency: currencyLabel,
    series: Array.from(buckets.entries()).map(([date, value]) => ({
      date,
      amount: value.amount,
      donations: value.count,
    })),
  }
}

creatorCoreRouter.get('/dashboard', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const range = resolveRange(req.query as Record<string, unknown>)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const rangeMs = range.to.getTime() - range.from.getTime()
  const previousFrom = new Date(range.from.getTime() - rangeMs)
  const previousTo = new Date(range.from.getTime() - 1)

  const [
    allTime,
    todayAgg,
    monthAgg,
    rangeAgg,
    previousAgg,
    supporterCount,
    newSupporters,
    recentDonations,
    topSupporters,
    activeGoals,
    mediaCounts,
    recentQueue,
    achievements,
    unlockedCount,
    overlayTokens,
    pendingPayouts,
    wallet,
    notifications,
    unreadNotifications,
  ] = await Promise.all([
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID' }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID', paidAt: { gte: startOfToday } }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID', paidAt: { gte: startOfMonth } }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID', paidAt: { gte: range.from, lte: range.to } }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID', paidAt: { gte: previousFrom, lte: previousTo } }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.supporter.count({ where: { creatorId, donationCount: { gt: 0 } } }),
    prisma.supporter.count({ where: { creatorId, donationCount: { gt: 0 }, firstSupportedAt: { gte: range.from, lte: range.to } } }),
    prisma.donation.findMany({
      where: { creatorId, status: 'PAID', paidAt: { gte: range.from, lte: range.to } },
      orderBy: { paidAt: 'desc' },
      take: 8,
      include: { message: true, supporter: { include: { level: true } }, mediaRequest: true },
    }),
    prisma.supporter.findMany({
      where: { creatorId, donationCount: { gt: 0 } },
      orderBy: { totalAmount: 'desc' },
      take: 5,
      include: { level: true },
    }),
    prisma.donationGoal.findMany({
      where: { creatorId, status: 'ACTIVE', isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 4,
      include: { milestones: { orderBy: { percentage: 'asc' } } },
    }),
    prisma.mediaRequest.groupBy({ by: ['status'], where: { creatorId }, _count: { _all: true } }),
    prisma.mediaQueue.findMany({
      where: { creatorId, status: { in: ['PLAYING', 'PAUSED', 'QUEUED'] } },
      orderBy: [{ position: 'asc' }],
      take: 5,
      include: { mediaRequest: { select: { id: true, title: true, thumbnailUrl: true, provider: true, status: true } } },
    }),
    prisma.achievement.findMany({
      where: { creatorId, isActive: true },
      orderBy: { threshold: 'asc' },
      take: 8,
      include: { _count: { select: { unlocks: true } } },
    }),
    prisma.userAchievement.count({ where: { achievement: { creatorId } } }),
    prisma.overlayToken.findMany({ where: { creatorId, isActive: true }, select: { lastUsedAt: true, type: true } }),
    prisma.payout.findMany({
      where: { creatorId, status: { in: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'] } },
      orderBy: { requestedAt: 'desc' },
      take: 5,
    }),
    prisma.wallet.findUnique({ where: { creatorId } }),
    prisma.notification.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
    prisma.notification.count({ where: { userId: req.auth!.userId, readAt: null } }),
  ])

  const income = await buildIncomeSeries(creatorId, range.from, range.to)
  const previousAmount = num(previousAgg._sum.amountIdr)
  const rangeAmount = num(rangeAgg._sum.amountIdr)
  const changePercent = previousAmount === 0 ? (rangeAmount > 0 ? 100 : 0) : ((rangeAmount - previousAmount) / previousAmount) * 100
  const mediaMap = Object.fromEntries(mediaCounts.map((item) => [item.status, item._count._all]))
  const lastOverlaySeen = overlayTokens
    .map((token) => token.lastUsedAt)
    .filter((value): value is Date => Boolean(value))
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null

  res.json({
    data: {
      period: { ...range, label: range.label },
      stats: {
        totalDonations: num(allTime._sum.amountIdr),
        totalTransactions: allTime._count._all,
        todayDonations: num(todayAgg._sum.amountIdr),
        todayCount: todayAgg._count._all,
        monthDonations: num(monthAgg._sum.amountIdr),
        monthCount: monthAgg._count._all,
        rangeDonations: rangeAmount,
        rangeCount: rangeAgg._count._all,
        previousRangeDonations: previousAmount,
        changePercent: Math.round(changePercent * 10) / 10,
        supporterCount,
        newSupporters,
        averageDonation: rangeAgg._count._all ? Math.round(rangeAmount / rangeAgg._count._all) : 0,
      },
      income,
      recentDonations: recentDonations.map((donation) => donationSummary(donation, { publicView: false })),
      topSupporters: topSupporters.map((supporter) => ({
        id: supporter.id,
        displayName: supporter.isAnonymous ? 'Anonim' : supporter.displayName,
        isAnonymous: supporter.isAnonymous,
        totalAmount: num(supporter.totalAmount),
        donationCount: supporter.donationCount,
        level: supporter.level ? { name: supporter.level.name, color: supporter.level.color } : null,
      })),
      goals: activeGoals.map((goal) => ({
        id: goal.id,
        title: goal.title,
        currentAmount: num(goal.currentAmount),
        targetAmount: num(goal.targetAmount),
        endDate: goal.endDate,
        milestones: goal.milestones.map((milestone) => ({
          id: milestone.id,
          percentage: milestone.percentage,
          title: milestone.title,
          isReached: milestone.isReached,
        })),
      })),
      media: {
        pending: mediaMap.PENDING ?? 0,
        approved: mediaMap.APPROVED ?? 0,
        played: mediaMap.PLAYED ?? 0,
        rejected: mediaMap.REJECTED ?? 0,
        queue: recentQueue.map((item) => ({
          id: item.id,
          status: item.status,
          position: item.position,
          media: item.mediaRequest,
        })),
      },
      achievements: {
        totalUnlocked: unlockedCount,
        showcase: achievements.map((achievement) => ({
          id: achievement.id,
          name: achievement.name,
          icon: achievement.icon,
          color: achievement.color,
          unlockCount: achievement._count.unlocks,
          threshold: num(achievement.threshold),
        })),
      },
      overlay: {
        online: lastOverlaySeen ? now.getTime() - lastOverlaySeen.getTime() < 2 * 60 * 1000 : false,
        lastSeenAt: lastOverlaySeen,
        tokenCount: overlayTokens.length,
      },
      payout: {
        pendingRequests: pendingPayouts.length,
        latest: pendingPayouts[0]
          ? { id: pendingPayouts[0].id, amount: num(pendingPayouts[0].amount), status: pendingPayouts[0].status, requestedAt: pendingPayouts[0].requestedAt }
          : null,
        availableBalance: num(wallet?.availableBalance),
        pendingBalance: num(wallet?.pendingBalance),
        reservedBalance: num(wallet?.reservedBalance),
      },
      notifications: notifications.map((notification) => ({
        ...notification,
        createdAt: notification.createdAt.toISOString(),
      })),
      unreadNotifications,
      wallet: wallet
        ? {
            pendingBalance: num(wallet.pendingBalance),
            availableBalance: num(wallet.availableBalance),
            reservedBalance: num(wallet.reservedBalance),
            totalEarned: num(wallet.totalEarned),
            totalWithdrawn: num(wallet.totalWithdrawn),
          }
        : null,
    },
  })
})

creatorCoreRouter.get('/donations', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'ALL')
  const search = String(req.query.q ?? '').trim()
  const where = {
    creatorId,
    ...(status !== 'ALL' ? { status: status as never } : {}),
    ...(search
      ? {
          OR: [
            { donorName: { contains: search } },
            { reference: { contains: search } },
            { message: { content: { contains: search } } },
          ],
        }
      : {}),
  }
  const [items, total, aggregate] = await Promise.all([
    prisma.donation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { message: true, supporter: { include: { level: true } }, mediaRequest: true, payment: true },
    }),
    prisma.donation.count({ where }),
    prisma.donation.aggregate({ where: { ...where, status: 'PAID' }, _sum: { amountIdr: true } }),
  ])
  res.json({
    data: {
      donations: items.map((donation) => ({
        ...donationSummary(donation, { publicView: false }),
        donorEmail: donation.donorEmail,
        paymentProvider: donation.payment?.provider ?? null,
        settlementStatus: donation.payment?.settlementStatus ?? null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
      filteredTotal: num(aggregate._sum.amountIdr),
    },
  })
})

creatorCoreRouter.get('/supporters', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const period = String(req.query.period ?? 'all')
  const range = period !== 'all' ? resolveRange({ period }) : null

  if (range) {
    const agg = await prisma.donation.groupBy({
      by: ['supporterId'],
      where: { creatorId, status: 'PAID', createdAt: { gte: range.from, lte: range.to }, supporterId: { not: null } },
      _sum: { amountIdr: true },
      _count: { _all: true },
      orderBy: { _sum: { amountIdr: 'desc' } },
    })
    const ids = agg.map((row) => row.supporterId as string)
    const supporters = ids.length
      ? await prisma.supporter.findMany({
          where: { id: { in: ids } },
          include: { level: true, _count: { select: { achievements: true } } },
        })
      : []
    const map = new Map(supporters.map((s) => [s.id, s]))
    const ranked = agg
      .map((row) => {
        const s = map.get(row.supporterId as string)
        if (!s) return null
        return {
          id: s.id,
          displayName: s.displayName,
          isAnonymous: s.isAnonymous,
          totalAmount: num(row._sum.amountIdr ?? 0),
          donationCount: row._count._all,
          firstSupportedAt: s.firstSupportedAt,
          lastSupportedAt: s.lastSupportedAt,
          achievements: s._count.achievements,
          level: s.level ? { name: s.level.name, color: s.level.color, icon: s.level.icon } : null,
        }
      })
      .filter(Boolean)
    const start = (page - 1) * pageSize
    const slice = ranked.slice(start, start + pageSize)
    return res.json({
      data: {
        period,
        label: range.label,
        supporters: slice,
        pagination: { page, pageSize, total: ranked.length, pages: Math.ceil(ranked.length / pageSize) },
      },
    })
  }

  const [items, total] = await Promise.all([
    prisma.supporter.findMany({
      where: { creatorId, donationCount: { gt: 0 } },
      orderBy: { totalAmount: 'desc' },
      skip,
      take,
      include: { level: true, _count: { select: { achievements: true } } },
    }),
    prisma.supporter.count({ where: { creatorId, donationCount: { gt: 0 } } }),
  ])
  res.json({
    data: {
      period: 'all',
      label: 'All time',
      supporters: items.map((supporter) => ({
        id: supporter.id,
        displayName: supporter.displayName,
        isAnonymous: supporter.isAnonymous,
        totalAmount: num(supporter.totalAmount),
        donationCount: supporter.donationCount,
        firstSupportedAt: supporter.firstSupportedAt,
        lastSupportedAt: supporter.lastSupportedAt,
        achievements: supporter._count.achievements,
        level: supporter.level ? { name: supporter.level.name, color: supporter.level.color, icon: supporter.level.icon } : null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

function csvEscape(value: unknown) {
  const str = value === null || value === undefined ? '' : String(value)
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

creatorCoreRouter.get('/supporters/export.csv', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const period = String(req.query.period ?? 'all')
  const range = period !== 'all' ? resolveRange({ period }) : null
  const rows: Array<Array<unknown>> = [['Rank', 'Supporter', 'Anonymous', 'Total IDR', 'Donations', 'Achievements', 'Level', 'First supported', 'Last active']]

  if (range) {
    const agg = await prisma.donation.groupBy({
      by: ['supporterId'],
      where: { creatorId, status: 'PAID', createdAt: { gte: range.from, lte: range.to }, supporterId: { not: null } },
      _sum: { amountIdr: true },
      _count: { _all: true },
      orderBy: { _sum: { amountIdr: 'desc' } },
    })
    const ids = agg.map((row) => row.supporterId as string)
    const supporters = ids.length
      ? await prisma.supporter.findMany({ where: { id: { in: ids } }, include: { level: true, _count: { select: { achievements: true } } } })
      : []
    const map = new Map(supporters.map((s) => [s.id, s]))
    agg.forEach((row, index) => {
      const s = map.get(row.supporterId as string)
      if (!s) return
      rows.push([
        index + 1,
        s.displayName,
        s.isAnonymous ? 'yes' : 'no',
        num(row._sum.amountIdr ?? 0),
        row._count._all,
        s._count.achievements,
        s.level?.name ?? '',
        s.firstSupportedAt ? new Date(s.firstSupportedAt).toISOString().slice(0, 10) : '',
        s.lastSupportedAt ? new Date(s.lastSupportedAt).toISOString().slice(0, 10) : '',
      ])
    })
  } else {
    const supporters = await prisma.supporter.findMany({
      where: { creatorId, donationCount: { gt: 0 } },
      orderBy: { totalAmount: 'desc' },
      include: { level: true, _count: { select: { achievements: true } } },
    })
    supporters.forEach((s, index) => {
      rows.push([
        index + 1,
        s.displayName,
        s.isAnonymous ? 'yes' : 'no',
        num(s.totalAmount),
        s.donationCount,
        s._count.achievements,
        s.level?.name ?? '',
        s.firstSupportedAt ? new Date(s.firstSupportedAt).toISOString().slice(0, 10) : '',
        s.lastSupportedAt ? new Date(s.lastSupportedAt).toISOString().slice(0, 10) : '',
      ])
    })
  }

  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\n')
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="supporters-${period}.csv"`)
  res.send(`\uFEFF${csv}`)
})

creatorCoreRouter.get('/donations/export.csv', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const period = String(req.query.period ?? 'all')
  const range = period !== 'all' ? resolveRange({ period }) : null
  const where = {
    creatorId,
    ...(range ? { createdAt: { gte: range.from, lte: range.to } } : {}),
  }
  const donations = await prisma.donation.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { message: true, supporter: true, payment: true, mediaRequest: true },
    take: 50000,
  })
  const rows: Array<Array<unknown>> = [['Reference', 'Donor', 'Anonymous', 'Amount IDR', 'Status', 'Paid at', 'Message', 'Media', 'Payment provider']]
  donations.forEach((d) => {
    rows.push([
      d.reference,
      d.isAnonymous ? 'Anonim' : d.donorName,
      d.isAnonymous ? 'yes' : 'no',
      num(d.amountIdr),
      d.status,
      d.paidAt ? new Date(d.paidAt).toISOString() : '',
      d.message?.content ?? '',
      d.mediaRequest?.title ?? '',
      d.payment?.provider ?? '',
    ])
  })
  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\n')
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="donations-${period}.csv"`)
  res.send(`\uFEFF${csv}`)
})

const shopItemSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
  priceIdr: z.coerce.number().int().min(1000).max(100_000_000),
  imageUrl: z.string().url().optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
})

creatorCoreRouter.get('/shop', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const items = await prisma.shopItem.findMany({
    where: { creatorId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  })
  res.json({ data: { items: items.map((item) => ({ ...item, priceIdr: num(item.priceIdr) })) } })
})

creatorCoreRouter.post('/shop', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = shopItemSchema.parse(req.body)
  const item = await prisma.shopItem.create({
    data: {
      creatorId,
      name: input.name,
      description: input.description ?? null,
      priceIdr: input.priceIdr,
      imageUrl: input.imageUrl ?? null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
  })
  res.status(201).json({ data: { item: { ...item, priceIdr: num(item.priceIdr) }, message: 'Item created.' } })
})

creatorCoreRouter.patch('/shop/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = shopItemSchema.partial().parse(req.body)
  const item = await prisma.shopItem.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Item not found')
  const updated = await prisma.shopItem.update({
    where: { id: item.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priceIdr !== undefined ? { priceIdr: input.priceIdr } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  })
  res.json({ data: { item: { ...updated, priceIdr: num(updated.priceIdr) }, message: 'Item updated.' } })
})

creatorCoreRouter.delete('/shop/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.shopItem.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Item not found')
  await prisma.shopItem.delete({ where: { id: item.id } })
  res.json({ data: { message: 'Item deleted.' } })
})

const scheduleSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(500).optional().nullable(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional().nullable(),
  platform: z.string().min(1).max(40),
  streamUrl: z.string().url().optional().nullable(),
  isLive: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

creatorCoreRouter.get('/stream-schedule', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const items = await prisma.streamSchedule.findMany({
    where: { creatorId, isActive: true },
    orderBy: { startsAt: 'asc' },
  })
  res.json({ data: { schedule: items } })
})

creatorCoreRouter.post('/stream-schedule', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = scheduleSchema.parse(req.body)
  const item = await prisma.streamSchedule.create({
    data: {
      creatorId,
      title: input.title,
      description: input.description ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      platform: input.platform,
      streamUrl: input.streamUrl ?? null,
      isLive: input.isLive ?? false,
    },
  })
  res.status(201).json({ data: { schedule: item, message: 'Stream scheduled.' } })
})

creatorCoreRouter.patch('/stream-schedule/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = scheduleSchema.partial().parse(req.body)
  const item = await prisma.streamSchedule.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Schedule not found')
  const updated = await prisma.streamSchedule.update({
    where: { id: item.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
      ...(input.platform !== undefined ? { platform: input.platform } : {}),
      ...(input.streamUrl !== undefined ? { streamUrl: input.streamUrl } : {}),
      ...(input.isLive !== undefined ? { isLive: input.isLive } : {}),
    },
  })
  res.json({ data: { schedule: updated, message: 'Schedule updated.' } })
})

creatorCoreRouter.delete('/stream-schedule/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.streamSchedule.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Schedule not found')
  await prisma.streamSchedule.delete({ where: { id: item.id } })
  res.json({ data: { message: 'Schedule deleted.' } })
})

const streamAlertSchema = z.object({
  type: z.enum(['FOLLOW', 'SUBSCRIBE', 'DONATION', 'HOST', 'CHEER']),
  name: z.string().min(1).max(120),
  soundUrl: z.string().url().optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  durationSec: z.coerce.number().int().min(3).max(60),
  isActive: z.boolean().optional(),
})

creatorCoreRouter.get('/stream-alerts', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const items = await prisma.streamAlert.findMany({ where: { creatorId }, orderBy: { createdAt: 'desc' } })
  res.json({ data: { alerts: items } })
})

creatorCoreRouter.post('/stream-alerts', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = streamAlertSchema.parse(req.body)
  const item = await prisma.streamAlert.create({
    data: {
      creatorId,
      type: input.type,
      name: input.name,
      soundUrl: input.soundUrl ?? null,
      imageUrl: input.imageUrl ?? null,
      durationSec: input.durationSec,
      isActive: input.isActive ?? true,
    },
  })
  res.status(201).json({ data: { alert: item, message: 'Stream alert created.' } })
})

creatorCoreRouter.patch('/stream-alerts/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = streamAlertSchema.partial().parse(req.body)
  const item = await prisma.streamAlert.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Stream alert not found')
  const updated = await prisma.streamAlert.update({
    where: { id: item.id },
    data: {
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.soundUrl !== undefined ? { soundUrl: input.soundUrl } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.durationSec !== undefined ? { durationSec: input.durationSec } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  })
  res.json({ data: { alert: updated, message: 'Stream alert updated.' } })
})

creatorCoreRouter.delete('/stream-alerts/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.streamAlert.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Stream alert not found')
  await prisma.streamAlert.delete({ where: { id: item.id } })
  res.json({ data: { message: 'Stream alert deleted.' } })
})

creatorCoreRouter.get('/wallet', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const [wallet, transactions, accounts, payouts] = await Promise.all([
    prisma.wallet.findUnique({ where: { creatorId } }),
    prisma.walletTransaction.findMany({
      where: { wallet: { creatorId } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { donation: { select: { reference: true, donorName: true, isAnonymous: true } } },
    }),
    prisma.payoutAccount.findMany({ where: { creatorId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }),
    prisma.payout.findMany({
      where: { creatorId },
      orderBy: { requestedAt: 'desc' },
      take: 30,
      include: { payoutAccount: true, reviewedBy: { select: { name: true } } },
    }),
  ])
  res.json({
    data: {
      wallet: wallet
        ? {
            pendingBalance: num(wallet.pendingBalance),
            availableBalance: num(wallet.availableBalance),
            reservedBalance: num(wallet.reservedBalance),
            totalEarned: num(wallet.totalEarned),
            totalWithdrawn: num(wallet.totalWithdrawn),
          }
        : null,
      transactions: transactions.map((transaction) => ({
        id: transaction.id,
        type: transaction.type,
        status: transaction.status,
        amount: num(transaction.amount),
        balanceAfter: num(transaction.balanceAfter),
        reference: transaction.reference,
        description: transaction.description,
        createdAt: transaction.createdAt,
        donation: transaction.donation
          ? {
              reference: transaction.donation.reference,
              donorName: transaction.donation.isAnonymous ? 'Anonim' : transaction.donation.donorName,
            }
          : null,
      })),
      payoutAccounts: accounts.map((account) => ({
        id: account.id,
        type: account.type,
        provider: account.provider,
        accountNumber: account.accountNumber,
        maskedNumber: `•••• ${account.accountNumber.slice(-4)}`,
        accountName: account.accountName,
        isVerified: account.isVerified,
        isDefault: account.isDefault,
        createdAt: account.createdAt,
      })),
      payouts: payouts.map((payout) => ({
        id: payout.id,
        amount: num(payout.amount),
        fee: num(payout.fee),
        netAmount: num(payout.netAmount),
        status: payout.status,
        note: payout.note,
        rejectionReason: payout.rejectionReason,
        providerRef: payout.providerRef,
        requestedAt: payout.requestedAt,
        reviewedAt: payout.reviewedAt,
        completedAt: payout.completedAt,
        reviewedBy: payout.reviewedBy?.name ?? null,
        account: {
          provider: payout.payoutAccount.provider,
          maskedNumber: `•••• ${payout.payoutAccount.accountNumber.slice(-4)}`,
          accountName: payout.payoutAccount.accountName,
        },
      })),
      minimumPayout: MIN_PAYOUT_IDR,
      disclaimer: 'Payouts are processed manually by an admin to a verified account. There is no automatic transfer to an unverified account. The platform fee is 5%.',
    },
  })
})

creatorCoreRouter.post('/payout-accounts', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = payoutAccountSchema.parse(req.body)
  const existingCount = await prisma.payoutAccount.count({ where: { creatorId } })
  const account = await prisma.$transaction(async (tx) => {
    if (existingCount === 0) {
      await tx.payoutAccount.updateMany({ where: { creatorId }, data: { isDefault: false } })
    }
    return tx.payoutAccount.create({
      data: {
        creatorId,
        type: input.type,
        provider: input.provider,
        accountNumber: input.accountNumber,
        accountName: input.accountName,
        isDefault: existingCount === 0,
        isVerified: false,
      },
    })
  })
  await notifyAdmins({
    type: 'PAYOUT',
    title: 'New payout account',
    body: `${req.auth!.name} added a new ${account.provider} payout account that needs verification.`,
    data: { payoutAccountId: account.id, creatorId },
  })
  res.status(201).json({
    data: {
      account: {
        id: account.id,
        type: account.type,
        provider: account.provider,
        maskedNumber: `•••• ${account.accountNumber.slice(-4)}`,
        accountName: account.accountName,
        isVerified: false,
        isDefault: account.isDefault,
      },
      message: 'Rekening ditambahkan. Admin perlu memverifikasi sebelum pencairan.',
    },
  })
})

creatorCoreRouter.patch('/payout-accounts/:id/default', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const account = await prisma.payoutAccount.findFirst({ where: { id: req.params.id, creatorId } })
  if (!account) throw ApiError.notFound('Rekening tidak ditemukan')
  await prisma.$transaction([
    prisma.payoutAccount.updateMany({ where: { creatorId }, data: { isDefault: false } }),
    prisma.payoutAccount.update({ where: { id: account.id }, data: { isDefault: true } }),
  ])
  res.json({ data: { message: 'Rekening utama diperbarui.' } })
})

creatorCoreRouter.delete('/payout-accounts/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const account = await prisma.payoutAccount.findFirst({
    where: { id: req.params.id, creatorId },
    include: { _count: { select: { payouts: true } } },
  })
  if (!account) throw ApiError.notFound('Rekening tidak ditemukan')
  if (account._count.payouts > 0) throw ApiError.conflict('Rekening memiliki riwayat pencairan dan tidak dapat dihapus.')
  await prisma.payoutAccount.delete({ where: { id: account.id } })
  res.json({ data: { message: 'Rekening dihapus.' } })
})

creatorCoreRouter.post('/payouts', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = payoutRequestSchema.parse(req.body)
  const account = await prisma.payoutAccount.findFirst({
    where: { id: input.payoutAccountId, creatorId },
  })
  if (!account) throw ApiError.notFound('Rekening pencairan tidak ditemukan')
  if (!account.isVerified) {
    throw ApiError.badRequest('Rekening belum diverifikasi admin. Pencairan tidak dapat diajukan.', 'ACCOUNT_NOT_VERIFIED')
  }
  if (input.amount < MIN_PAYOUT_IDR) throw ApiError.badRequest(`Minimal pencairan Rp${MIN_PAYOUT_IDR.toLocaleString('id-ID')}.`)
  const wallet = await prisma.wallet.findUnique({ where: { creatorId } })
  if (!wallet) throw ApiError.notFound('Wallet tidak ditemukan', 'WALLET_NOT_FOUND')

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM wallets WHERE id = ${wallet.id} FOR UPDATE`
    const freshWallet = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } })
    const available = num(freshWallet.availableBalance)
    if (input.amount > available) {
      throw ApiError.badRequest(`Saldo tersedia tidak cukup. Saldo saat ini Rp${available.toLocaleString('id-ID')}.`, 'INSUFFICIENT_BALANCE')
    }
    const payout = await tx.payout.create({
      data: {
        creatorId,
        payoutAccountId: account.id,
        amount: input.amount,
        fee: 0,
        netAmount: input.amount,
        status: 'PENDING',
        note: input.note || null,
      },
    })
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        availableBalance: { decrement: input.amount },
        reservedBalance: { increment: input.amount },
      },
    })
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'PAYOUT_HOLD',
        status: 'RESERVED',
        amount: input.amount,
        balanceAfter: available - input.amount,
        reference: `payout_hold_${payout.id}`,
        description: `Pencairan diajukan ke ${account.provider}`,
        payoutId: payout.id,
      },
    })
    return payout
  })

  await notifyAdmins({
    type: 'PAYOUT',
    title: 'Permintaan pencairan baru',
    body: `${req.auth!.name} mengajukan pencairan Rp${input.amount.toLocaleString('id-ID')}.`,
    data: { payoutId: result.id, creatorId },
  })
  await notifyUser({
    userId: req.auth!.userId,
    type: 'PAYOUT',
    title: 'Pencairan sedang ditinjau',
    body: `Pengajuan Rp${input.amount.toLocaleString('id-ID')} diterima dan menunggu review admin.`,
    data: { payoutId: result.id },
  })
  await triggerWebhook(creatorId, 'payout.requested', { payoutId: result.id, amount: input.amount, status: result.status }).catch(() => undefined)
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'payout.requested',
      entityType: 'payout',
      entityId: result.id,
      metadata: { amount: input.amount },
    },
  })
  emitCreatorEvent(creatorId, req.auth!.userId, 'payout:updated', { payoutId: result.id, status: 'PENDING' })
  res.status(201).json({ data: { payout: { id: result.id, amount: num(result.amount), status: result.status }, message: 'Permintaan pencairan dikirim ke admin.' } })
})

creatorCoreRouter.get('/notifications', async (req, res) => {
  const { skip, take, page, pageSize } = parsePagination(req.query as Record<string, unknown>)
  const where = { userId: req.auth!.userId }
  const [notifications, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ])
  res.json({
    data: {
      notifications: notifications.map((notification) => ({ ...notification, createdAt: notification.createdAt.toISOString() })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
      unread,
    },
  })
})

creatorCoreRouter.patch('/notifications/:id/read', async (req, res) => {
  const notification = await prisma.notification.findFirst({ where: { id: req.params.id, userId: req.auth!.userId } })
  if (!notification) throw ApiError.notFound('Notifikasi tidak ditemukan')
  await prisma.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } })
  res.json({ data: { message: 'Notifikasi ditandai terbaca.' } })
})

creatorCoreRouter.post('/notifications/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.auth!.userId, readAt: null },
    data: { readAt: new Date() },
  })
  res.json({ data: { message: 'Semua notifikasi ditandai terbaca.' } })
})

creatorCoreRouter.delete('/notifications/:id', async (req, res) => {
  const notification = await prisma.notification.findFirst({ where: { id: req.params.id, userId: req.auth!.userId } })
  if (!notification) throw ApiError.notFound('Notifikasi tidak ditemukan')
  await prisma.notification.delete({ where: { id: notification.id } })
  res.json({ data: { message: 'Notifikasi dihapus.' } })
})

const settingsSchema = z.object({
  donationMin: z.coerce.number().int().min(1000).max(10_000_000).optional(),
  donationMax: z.coerce.number().int().min(1000).max(100_000_000).optional(),
  donationPresets: z.array(z.coerce.number().int().min(1000).max(100_000_000)).min(1).max(10).optional(),
  donationMessageLimit: z.coerce.number().int().min(20).max(500).optional(),
  anonymousAllowed: z.boolean().optional(),
  mediaMinDonation: z.coerce.number().int().min(1000).max(100_000_000).optional(),
  musicMinDonation: z.coerce.number().int().min(0).max(100_000_000).optional(),
  alertMinDonation: z.coerce.number().int().min(0).max(100_000_000).optional(),
  alertDurationRules: z
    .array(
      z.object({
        minAmountIdr: z.coerce.number().int().min(1000).max(100_000_000),
        durationSec: z.coerce.number().int().min(2).max(120),
      }),
    )
    .max(12)
    .optional(),
  mediaDurationRules: z
    .array(
      z.object({
        minAmountIdr: z.coerce.number().int().min(1000).max(100_000_000),
        durationSec: z.coerce.number().int().min(5).max(600),
      }),
    )
    .max(12)
    .optional(),
  mediaDurationStepAmount: z.coerce.number().int().min(1000).max(100_000_000).optional(),
  mediaDurationStepSec: z.coerce.number().int().min(1).max(600).optional(),
  mediaMinDurationSec: z.coerce.number().int().min(5).max(600).optional(),
  mediaMaxDurationSec: z.coerce.number().int().min(10).max(3600).optional(),
  mediaMaxItems: z.coerce.number().int().min(1).max(50).optional(),
  mediaAutoApprove: z.boolean().optional(),
  imageUploadAllowed: z.boolean().optional(),
  videoUploadAllowed: z.boolean().optional(),
  mediaLinkAllowed: z.boolean().optional(),
  mediaUploadMaxMb: z.coerce.number().int().min(1).max(100).optional(),
  enabledProviders: z.array(z.enum(['YOUTUBE', 'TIKTOK', 'SPOTIFY'])).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  alertDurationSec: z.coerce.number().int().min(2).max(60).optional(),
  notifyEmail: z.boolean().optional(),
  notifyDonations: z.boolean().optional(),
  notifyPayouts: z.boolean().optional(),
})

creatorCoreRouter.get('/settings', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const [settings, profile] = await Promise.all([
    prisma.creatorSettings.findUnique({ where: { creatorId } }),
    prisma.creatorProfile.findUniqueOrThrow({ where: { id: creatorId } }),
  ])
  res.json({
    data: {
      settings: settings
        ? {
            ...settings,
            platformFeePercent: num(settings.platformFeePercent),
          }
        : null,
      profile: {
        username: profile.username,
        displayName: profile.displayName,
        bio: profile.bio,
        category: profile.category,
        avatarUrl: profile.avatarUrl,
        bannerUrl: profile.bannerUrl,
        socialLinks: profile.socialLinks ?? {},
        donationPageEnabled: profile.donationPageEnabled,
      },
      publicUrl: `/@${profile.username}`,
    },
  })
})

creatorCoreRouter.patch('/settings', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = settingsSchema.parse(req.body)
  const current = await prisma.creatorSettings.findUnique({ where: { creatorId } })
  if (!current) throw ApiError.notFound('Pengaturan creator tidak ditemukan')
  if (input.donationMin !== undefined && input.donationMax !== undefined && input.donationMin > input.donationMax) {
    throw ApiError.badRequest('Minimal donasi tidak boleh melebihi maksimal donasi.')
  }
  const minDur = input.mediaMinDurationSec ?? current.mediaMinDurationSec
  const maxDur = input.mediaMaxDurationSec ?? current.mediaMaxDurationSec
  if (minDur > maxDur) {
    throw ApiError.badRequest('Durasi minimal media share tidak boleh melebihi durasi maksimal.')
  }
  const normalizedInput = {
    ...input,
    ...(input.donationPresets
      ? { donationPresets: Array.from(new Set(input.donationPresets)).sort((a, b) => a - b) }
      : {}),
    ...(input.alertDurationRules
      ? { alertDurationRules: [...input.alertDurationRules].sort((a, b) => a.minAmountIdr - b.minAmountIdr) }
      : {}),
    ...(input.mediaDurationRules
      ? { mediaDurationRules: [...input.mediaDurationRules].sort((a, b) => a.minAmountIdr - b.minAmountIdr) }
      : {}),
  }
  const settings = await prisma.creatorSettings.update({
    where: { creatorId },
    data: creatorPreferenceData(normalizedInput),
  })
  res.json({ data: { settings: { ...settings, platformFeePercent: num(settings.platformFeePercent) }, message: 'Settings saved.' } })
})

creatorCoreRouter.patch('/donation-page', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const enabled = z.boolean().parse(req.body?.enabled)
  const profile = await prisma.creatorProfile.update({ where: { id: creatorId }, data: { donationPageEnabled: enabled } })
  res.json({ data: { donationPageEnabled: profile.donationPageEnabled, message: enabled ? 'Halaman donasi diaktifkan.' : 'Halaman donasi dinonaktifkan sementara.' } })
})
