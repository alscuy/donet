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
      disclaimer: 'Pencairan diproses manual oleh admin ke rekening yang sudah terverifikasi. Tidak ada transfer otomatis ke rekening yang belum diverifikasi.',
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
    title: 'Rekening pencairan baru',
    body: `${req.auth!.name} menambahkan rekening ${account.provider} yang perlu diverifikasi.`,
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
