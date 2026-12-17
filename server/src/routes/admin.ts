import { Router } from 'express'
import { z } from 'zod'
import type { Prisma, PayoutStatus } from '@prisma/client'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { authenticate, requireAdmin } from '../middleware/auth.js'
import { maskEmail } from '../lib/crypto.js'
import { num, parsePagination } from '../lib/serialize.js'
import { settlePayment } from '../services/payments-processing.js'
import { enqueueApprovedMedia, getMediaQueue } from '../services/media.js'
import { emitCreatorEvent, notifyUser } from '../services/realtime.js'
import { triggerWebhook } from '../services/webhooks.js'
import { sendPayoutStatusEmail } from '../services/email.js'

export const adminRouter = Router()
adminRouter.use(authenticate, requireAdmin)

const idr = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)

adminRouter.get('/stats', async (_req, res) => {
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const last30 = new Date(startOfToday.getTime() - 29 * 86400000)
  const [
    users,
    creators,
    donations,
    paymentCount,
    failedPayments,
    payoutAgg,
    platformRevenue,
    pendingWithdrawals,
    pendingWithdrawalAgg,
    pendingMedia,
    openReports,
    webhookFailures,
    recentPayments,
    recentUsers,
    recentDonations,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.creatorProfile.count(),
    prisma.donation.aggregate({ where: { status: 'PAID' }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.paymentTransaction.count(),
    prisma.paymentTransaction.count({ where: { status: { in: ['FAILED', 'EXPIRED'] } } }),
    prisma.payout.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.paymentTransaction.aggregate({ where: { status: 'PAID' }, _sum: { platformFee: true } }),
    prisma.payout.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'] } } }),
    prisma.payout.aggregate({
      where: { status: { in: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING'] } },
      _sum: { amount: true },
    }),
    prisma.mediaRequest.count({ where: { status: 'PENDING' } }),
    prisma.report.count({ where: { status: { in: ['OPEN', 'REVIEWING'] } } }),
    prisma.webhookEvent.count({ where: { status: 'FAILED' } }),
    prisma.paymentTransaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { donation: { select: { reference: true, donorName: true, donorEmail: true, isAnonymous: true } }, creator: { select: { username: true, displayName: true } } },
    }),
    prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, name: true, email: true, role: true, createdAt: true, emailVerifiedAt: true } }),
    prisma.donation.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { creator: { select: { username: true, displayName: true } } } }),
  ])
  const daily = await prisma.donation.findMany({
    where: { status: 'PAID', paidAt: { gte: last30 } },
    select: { amountIdr: true, paidAt: true },
  })
  const buckets = new Map<string, number>()
  for (let i = 0; i < 30; i += 1) {
    const date = new Date(startOfToday.getTime() - (29 - i) * 86400000)
    buckets.set(date.toISOString().slice(0, 10), 0)
  }
  for (const donation of daily) {
    if (!donation.paidAt) continue
    const key = new Date(donation.paidAt.getFullYear(), donation.paidAt.getMonth(), donation.paidAt.getDate()).toISOString().slice(0, 10)
    buckets.set(key, (buckets.get(key) ?? 0) + num(donation.amountIdr))
  }
  res.json({
    data: {
      stats: {
        totalUsers: users,
        totalCreators: creators,
        totalDonations: num(donations._sum.amountIdr),
        totalDonationCount: donations._count._all,
        totalPayments: paymentCount,
        failedPayments,
        totalPayout: num(payoutAgg._sum.amount),
        totalPayoutCount: payoutAgg._count._all,
        platformRevenue: num(platformRevenue._sum.platformFee),
        pendingWithdrawals,
        pendingWithdrawalAmount: num(pendingWithdrawalAgg._sum.amount),
        pendingMedia,
        openReports,
        webhookFailures,
        donationsToday: daily.filter((d) => d.paidAt && d.paidAt >= startOfToday).reduce((sum, d) => sum + num(d.amountIdr), 0),
      },
      chart: Array.from(buckets.entries()).map(([date, amount]) => ({ date, amount })),
      recentPayments: recentPayments.map((payment) => ({
        id: payment.id,
        provider: payment.provider,
        providerRef: payment.providerRef,
        grossAmount: num(payment.grossAmount),
        platformFee: num(payment.platformFee),
        status: payment.status,
        settlementStatus: payment.settlementStatus,
        createdAt: payment.createdAt,
        donor: payment.donation.isAnonymous ? 'Anonim' : payment.donation.donorName,
        donorEmail: maskEmail(payment.donation.donorEmail),
        reference: payment.donation.reference,
        creator: payment.creator,
      })),
      recentUsers,
      recentDonations: recentDonations.map((donation) => ({
        id: donation.id,
        reference: donation.reference,
        donorName: donation.isAnonymous ? 'Anonim' : donation.donorName,
        amountIdr: num(donation.amountIdr),
        status: donation.status,
        createdAt: donation.createdAt,
        creator: donation.creator,
      })),
    },
  })
})

adminRouter.get('/users', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const search = String(req.query.q ?? '').trim()
  const role = String(req.query.role ?? 'ALL')
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    ...(role !== 'ALL' ? { role: role as never } : {}),
    ...(search
      ? { OR: [{ name: { contains: search } }, { email: { contains: search } }, { creatorProfile: { username: { contains: search } } }] }
      : {}),
  }
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        isSuspended: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        creatorProfile: {
          select: {
            username: true,
            displayName: true,
            isVerified: true,
            _count: { select: { donations: true, supporters: true } },
            wallet: { select: { availableBalance: true, pendingBalance: true } },
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ])
  res.json({
    data: {
      users: users.map((user) => ({
        ...user,
        creatorProfile: user.creatorProfile
          ? {
              ...user.creatorProfile,
              donationCount: user.creatorProfile._count.donations,
              supporterCount: user.creatorProfile._count.supporters,
              wallet: user.creatorProfile.wallet
                ? {
                    availableBalance: num(user.creatorProfile.wallet.availableBalance),
                    pendingBalance: num(user.creatorProfile.wallet.pendingBalance),
                  }
                : null,
            }
          : null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.patch('/users/:id/suspension', async (req, res) => {
  const isSuspended = z.boolean().parse(req.body?.isSuspended)
  const user = await prisma.user.findUnique({ where: { id: req.params.id } })
  if (!user) throw ApiError.notFound('User tidak ditemukan')
  if (user.id === req.auth!.userId) throw ApiError.badRequest('Tidak dapat menangguhkan akun sendiri.')
  if (user.role === 'ADMIN' && isSuspended) throw ApiError.badRequest('Akun admin tidak dapat ditangguhkan dari halaman ini.')
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { isSuspended } }),
    ...(isSuspended
      ? [prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
    prisma.activityLog.create({
      data: {
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: isSuspended ? 'admin.user_suspended' : 'admin.user_reactivated',
        entityType: 'user',
        entityId: user.id,
        ip: req.ip,
      },
    }),
  ])
  res.json({ data: { message: isSuspended ? 'Akun ditangguhkan.' : 'Akun diaktifkan kembali.' } })
})

adminRouter.get('/creators', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const [creators, total] = await Promise.all([
    prisma.creatorProfile.findMany({
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        user: { select: { email: true, isSuspended: true, emailVerifiedAt: true } },
        wallet: true,
        _count: { select: { donations: true, supporters: true } },
        donations: { where: { status: 'PAID' }, select: { amountIdr: true } },
      },
    }),
    prisma.creatorProfile.count(),
  ])
  res.json({
    data: {
      creators: creators.map((creator) => ({
        id: creator.id,
        username: creator.username,
        displayName: creator.displayName,
        email: creator.user.email,
        category: creator.category,
        isVerified: creator.isVerified,
        isFeatured: creator.isFeatured,
        isSuspended: creator.user.isSuspended,
        donationPageEnabled: creator.donationPageEnabled,
        createdAt: creator.createdAt,
        donationCount: creator.donations.length,
        totalDonations: creator.donations.reduce((sum, donation) => sum + num(donation.amountIdr), 0),
        supporterCount: creator._count.supporters,
        wallet: creator.wallet
          ? {
              availableBalance: num(creator.wallet.availableBalance),
              pendingBalance: num(creator.wallet.pendingBalance),
              totalEarned: num(creator.wallet.totalEarned),
            }
          : null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.get('/payments', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'ALL')
  const where: Prisma.PaymentTransactionWhereInput = {
    ...(status !== 'ALL' ? { status: status as never } : {}),
  }
  const [payments, total, revenue] = await Promise.all([
    prisma.paymentTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        donation: { select: { reference: true, donorName: true, donorEmail: true, isAnonymous: true, originalAmount: true, originalCurrency: true } },
        creator: { select: { username: true, displayName: true } },
      },
    }),
    prisma.paymentTransaction.count({ where }),
    prisma.paymentTransaction.aggregate({ where: { ...where, status: 'PAID' }, _sum: { platformFee: true, grossAmount: true } }),
  ])
  res.json({
    data: {
      payments: payments.map((payment) => ({
        id: payment.id,
        provider: payment.provider,
        providerRef: payment.providerRef,
        providerTransactionId: payment.providerTransactionId,
        grossAmount: num(payment.grossAmount),
        gatewayFee: num(payment.gatewayFee),
        platformFee: num(payment.platformFee),
        netAmount: num(payment.netAmount),
        status: payment.status,
        settlementStatus: payment.settlementStatus,
        paidAt: payment.paidAt,
        settledAt: payment.settledAt,
        createdAt: payment.createdAt,
        refundable: payment.status === 'PAID',
        donation: {
          reference: payment.donation.reference,
          donor: payment.donation.isAnonymous ? 'Anonim' : payment.donation.donorName,
          donorEmail: maskEmail(payment.donation.donorEmail),
          originalAmount: num(payment.donation.originalAmount),
          originalCurrency: payment.donation.originalCurrency,
        },
        creator: payment.creator,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
      totals: { platformRevenue: num(revenue._sum.platformFee), grossVolume: num(revenue._sum.grossAmount) },
    },
  })
})

adminRouter.post('/payments/:id/settle', async (req, res) => {
  const payment = await prisma.paymentTransaction.findUnique({ where: { id: req.params.id } })
  if (!payment) throw ApiError.notFound('Transaksi tidak ditemukan')
  if (payment.provider !== 'SANDBOX') {
    throw ApiError.badRequest('Settlement non-sandbox harus berasal dari status settlement payment gateway.', 'MANUAL_SETTLE_FORBIDDEN')
  }
  const result = await settlePayment(payment.id)
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'admin.payment_settled',
      entityType: 'payment',
      entityId: payment.id,
    },
  })
  res.json({ data: { alreadySettled: result.already, message: result.already ? 'Transaksi sudah settled.' : 'Transaksi di-settle.' } })
})

adminRouter.get('/payouts', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'ALL')
  const where: Prisma.PayoutWhereInput = { ...(status !== 'ALL' ? { status: status as never } : {}) }
  const [payouts, total] = await Promise.all([
    prisma.payout.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      skip,
      take,
      include: {
        creator: { select: { id: true, username: true, displayName: true, user: { select: { email: true } } } },
        payoutAccount: true,
        reviewedBy: { select: { name: true } },
      },
    }),
    prisma.payout.count({ where }),
  ])
  res.json({
    data: {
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
        creator: {
          id: payout.creator.id,
          username: payout.creator.username,
          displayName: payout.creator.displayName,
          email: payout.creator.user.email,
        },
        account: {
          type: payout.payoutAccount.type,
          provider: payout.payoutAccount.provider,
          accountNumber: payout.payoutAccount.accountNumber,
          accountName: payout.payoutAccount.accountName,
          isVerified: payout.payoutAccount.isVerified,
        },
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.patch('/payouts/:id', async (req, res) => {
  const input = z
    .object({
      action: z.enum(['REVIEW', 'APPROVE', 'PROCESS', 'COMPLETE', 'REJECT', 'FAIL']),
      note: z.string().max(500).optional(),
      rejectionReason: z.string().max(500).optional(),
      providerRef: z.string().max(120).optional(),
    })
    .parse(req.body)
  const payoutLookup = await prisma.payout.findUnique({ where: { id: req.params.id } })
  if (!payoutLookup) throw ApiError.notFound('Pencairan tidak ditemukan')

  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payouts WHERE id = ${payoutLookup.id} FOR UPDATE`
    const payout = await tx.payout.findUnique({
      where: { id: payoutLookup.id },
      include: {
        creator: { include: { user: { select: { id: true, email: true, name: true } } } },
        payoutAccount: true,
      },
    })
    if (!payout) throw ApiError.notFound('Pencairan tidak ditemukan')
    if (['COMPLETED', 'REJECTED', 'FAILED'].includes(payout.status)) {
      throw ApiError.badRequest('Pencairan sudah final dan tidak dapat diubah.', 'PAYOUT_FINAL')
    }
    let nextStatus: PayoutStatus = payout.status
    let completed = false
    let released = false
    if (input.action === 'REVIEW') nextStatus = 'UNDER_REVIEW'
    if (input.action === 'APPROVE') {
      if (!payout.payoutAccount.isVerified) throw ApiError.badRequest('Rekening tujuan belum diverifikasi.', 'ACCOUNT_NOT_VERIFIED')
      nextStatus = 'APPROVED'
    }
    if (input.action === 'PROCESS') nextStatus = 'PROCESSING'
    if (input.action === 'COMPLETE') {
      if (!payout.payoutAccount.isVerified) throw ApiError.badRequest('Rekening tujuan belum diverifikasi.', 'ACCOUNT_NOT_VERIFIED')
      nextStatus = 'COMPLETED'
      completed = true
    }
    if (input.action === 'REJECT') {
      if (!input.rejectionReason?.trim()) throw ApiError.badRequest('Alasan penolakan wajib diisi.')
      nextStatus = 'REJECTED'
      released = true
    }
    if (input.action === 'FAIL') {
      nextStatus = 'FAILED'
      released = true
    }

    const wallet = await tx.wallet.findUnique({ where: { creatorId: payout.creatorId } })
    if (!wallet) throw ApiError.notFound('Wallet creator tidak ditemukan', 'WALLET_NOT_FOUND')
    if (completed) {
      if (num(wallet.reservedBalance) < num(payout.amount)) throw ApiError.badRequest('Saldo reserved tidak cukup.', 'INSUFFICIENT_RESERVED')
      const nextReserved = num(wallet.reservedBalance) - num(payout.amount)
      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          reservedBalance: { decrement: payout.amount },
          totalWithdrawn: { increment: payout.amount },
        },
      })
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'PAYOUT_COMPLETED',
          status: 'COMPLETED',
          amount: payout.amount,
          balanceAfter: nextReserved,
          reference: `payout_complete_${payout.id}`,
          description: `Pencairan selesai ke ${payout.payoutAccount.provider}`,
          payoutId: payout.id,
        },
      })
    } else if (released) {
      const nextAvailable = num(wallet.availableBalance) + num(payout.amount)
      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          reservedBalance: { decrement: payout.amount },
          availableBalance: { increment: payout.amount },
        },
      })
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'PAYOUT_RELEASE',
          status: 'COMPLETED',
          amount: payout.amount,
          balanceAfter: nextAvailable,
          reference: `payout_release_${payout.id}`,
          description: input.action === 'REJECT' ? 'Pencairan ditolak, saldo dikembalikan' : 'Pencairan gagal, saldo dikembalikan',
          payoutId: payout.id,
        },
      })
    }

    const updated = await tx.payout.update({
      where: { id: payout.id },
      data: {
        status: nextStatus,
        reviewedAt: new Date(),
        reviewedById: req.auth!.userId,
        ...(completed || released ? { completedAt: new Date() } : {}),
        ...(input.note ? { note: input.note } : {}),
        ...(input.rejectionReason ? { rejectionReason: input.rejectionReason } : {}),
        ...(input.providerRef ? { providerRef: input.providerRef } : {}),
      },
      include: { creator: { include: { user: { select: { id: true, email: true, name: true } } } } },
    })
    return { updated, completed, released }
  })

  const creatorUserId = outcome.updated.creator.user.id
  const statusLabel: Record<string, string> = {
    UNDER_REVIEW: 'sedang ditinjau',
    APPROVED: 'disetujui',
    PROCESSING: 'sedang diproses',
    COMPLETED: 'selesai',
    REJECTED: 'ditolak',
    FAILED: 'gagal',
  }
  await notifyUser({
    userId: creatorUserId,
    type: 'PAYOUT',
    title: `Pencairan ${statusLabel[outcome.updated.status] ?? outcome.updated.status}`,
    body:
      outcome.updated.status === 'REJECTED' || outcome.updated.status === 'FAILED'
        ? `${idr(num(outcome.updated.amount))} dikembalikan ke saldo tersedia.${input.rejectionReason ? ` Alasan: ${input.rejectionReason}` : ''}`
        : `${idr(num(outcome.updated.amount))} = status: ${outcome.updated.status}.`,
    data: { payoutId: outcome.updated.id, status: outcome.updated.status },
  })
  await sendPayoutStatusEmail(outcome.updated.creator.user.email, {
    status: outcome.updated.status,
    amount: idr(num(outcome.updated.amount)),
    note: input.rejectionReason ?? input.note,
  }).catch(() => undefined)
  emitCreatorEvent(outcome.updated.creatorId, creatorUserId, 'payout:updated', {
    payoutId: outcome.updated.id,
    status: outcome.updated.status,
  })
  if (outcome.completed) {
    await triggerWebhook(outcome.updated.creatorId, 'payout.completed', {
      payoutId: outcome.updated.id,
      amount: num(outcome.updated.amount),
      status: 'COMPLETED',
    }).catch(() => undefined)
  }
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: `admin.payout_${input.action.toLowerCase()}`,
      entityType: 'payout',
      entityId: outcome.updated.id,
      metadata: { amount: num(outcome.updated.amount), status: outcome.updated.status },
      ip: req.ip,
    },
  })
  res.json({ data: { status: outcome.updated.status, message: 'Status pencairan diperbarui.' } })
})

adminRouter.get('/payout-accounts', async (req, res) => {
  const accounts = await prisma.payoutAccount.findMany({
    orderBy: [{ isVerified: 'asc' }, { createdAt: 'desc' }],
    include: { creator: { select: { username: true, displayName: true } } },
  })
  res.json({ data: { accounts: accounts.map((account) => ({ ...account, creator: account.creator })) } })
})

adminRouter.patch('/payout-accounts/:id/verify', async (req, res) => {
  const isVerified = z.boolean().parse(req.body?.isVerified)
  const account = await prisma.payoutAccount.findUnique({
    where: { id: req.params.id },
    include: { creator: { include: { user: { select: { id: true } } } } },
  })
  if (!account) throw ApiError.notFound('Rekening tidak ditemukan')
  await prisma.payoutAccount.update({ where: { id: account.id }, data: { isVerified } })
  await notifyUser({
    userId: account.creator.user.id,
    type: 'PAYOUT',
    title: isVerified ? 'Rekening pencairan terverifikasi' : 'Verifikasi rekening dicabut',
    body: isVerified
      ? `Rekening ${account.provider} •••• ${account.accountNumber.slice(-4)} kini dapat digunakan untuk pencairan.`
      : `Rekening ${account.provider} •••• ${account.accountNumber.slice(-4)} tidak dapat digunakan hingga diverifikasi ulang.`,
    data: { payoutAccountId: account.id },
  })
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: isVerified ? 'admin.account_verified' : 'admin.account_verification_revoked',
      entityType: 'payout_account',
      entityId: account.id,
    },
  })
  res.json({ data: { message: isVerified ? 'Rekening diverifikasi.' : 'Verifikasi rekening dicabut.' } })
})

adminRouter.get('/media', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'PENDING')
  const where = status !== 'ALL' ? { status: status as never } : {}
  const [requests, total] = await Promise.all([
    prisma.mediaRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        creator: { select: { id: true, username: true, displayName: true, userId: true } },
        supporter: { select: { displayName: true, isAnonymous: true } },
        donation: { select: { reference: true, viewerId: true } },
      },
    }),
    prisma.mediaRequest.count({ where }),
  ])
  res.json({
    data: {
      requests: requests.map((request) => ({
        id: request.id,
        provider: request.provider,
        url: request.url,
        title: request.title,
        thumbnailUrl: request.thumbnailUrl,
        message: request.message,
        donationAmount: num(request.donationAmount),
        status: request.status,
        rejectionReason: request.rejectionReason,
        createdAt: request.createdAt,
        creator: { id: request.creator.id, username: request.creator.username, displayName: request.creator.displayName },
        supporter: request.supporter ? { name: request.supporter.isAnonymous ? 'Anonim' : request.supporter.displayName } : null,
        donorViewerId: request.donation?.viewerId ?? null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.patch('/media/:id/moderate', async (req, res) => {
  const input = z.object({ action: z.enum(['APPROVE', 'REJECT']), reason: z.string().max(500).optional() }).parse(req.body)
  const media = await prisma.mediaRequest.findUnique({
    where: { id: req.params.id },
    include: {
      creator: { select: { id: true, userId: true, displayName: true } },
      donation: { select: { viewerId: true } },
    },
  })
  if (!media) throw ApiError.notFound('Media request tidak ditemukan')
  if (input.action === 'REJECT') {
    if (!input.reason?.trim()) throw ApiError.badRequest('Alasan penolakan wajib diisi.')
    await prisma.$transaction([
      prisma.mediaRequest.update({ where: { id: media.id }, data: { status: 'REJECTED', rejectionReason: input.reason } }),
      prisma.mediaQueue.deleteMany({ where: { mediaRequestId: media.id, status: { not: 'PLAYING' } } }),
    ])
    await notifyUser({
      userId: media.creator.userId,
      type: 'MODERATION',
      title: 'Media ditolak admin',
      body: `${media.title ?? 'Media request'} ditolak: ${input.reason}`,
      data: { mediaId: media.id },
    })
    if (media.donation?.viewerId) {
      await notifyUser({
        userId: media.donation.viewerId,
        type: 'MEDIA',
        title: 'Media share ditolak moderasi',
        body: input.reason,
        data: { mediaId: media.id },
      })
    }
    await prisma.activityLog.create({
      data: {
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'admin.media_rejected',
        entityType: 'media_request',
        entityId: media.id,
        metadata: { reason: input.reason },
      },
    })
    res.json({ data: { message: 'Media ditolak.' } })
    return
  }
  await prisma.$transaction(async (tx) => {
    await tx.mediaRequest.update({ where: { id: media.id }, data: { status: 'APPROVED', approvedAt: new Date(), rejectionReason: null } })
    await enqueueApprovedMedia(tx, media.creatorId, media.id)
  })
  await notifyUser({
    userId: media.creator.userId,
    type: 'MEDIA',
    title: 'Media disetujui admin',
    body: `${media.title ?? 'Media request'} sudah masuk ke queue.`,
    data: { mediaId: media.id },
  })
  const queue = await getMediaQueue(media.creatorId)
  emitCreatorEvent(media.creatorId, media.creator.userId, 'media:queue', {
    playing: queue.playing?.id ?? null,
    upcoming: queue.upcoming.map((item) => item.id),
  })
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'admin.media_approved',
      entityType: 'media_request',
      entityId: media.id,
    },
  })
  res.json({ data: { message: 'Media disetujui.' } })
})

adminRouter.get('/reports', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'ALL')
  const where = status !== 'ALL' ? { status: status as never } : {}
  const [reports, total] = await Promise.all([
    prisma.report.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        reporter: { select: { id: true, name: true, email: true } },
        creator: { select: { username: true, displayName: true } },
        resolvedBy: { select: { name: true } },
      },
    }),
    prisma.report.count({ where }),
  ])
  res.json({
    data: {
      reports: reports.map((report) => ({
        ...report,
        reporter: report.reporter ? { id: report.reporter.id, name: report.reporter.name, email: maskEmail(report.reporter.email) } : null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.patch('/reports/:id', async (req, res) => {
  const input = z
    .object({ status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']), resolution: z.string().max(1000).optional() })
    .parse(req.body)
  const report = await prisma.report.findUnique({ where: { id: req.params.id } })
  if (!report) throw ApiError.notFound('Laporan tidak ditemukan')
  await prisma.report.update({
    where: { id: report.id },
    data: {
      status: input.status,
      resolution: input.resolution ?? report.resolution,
      resolvedById: input.status === 'RESOLVED' || input.status === 'DISMISSED' ? req.auth!.userId : null,
    },
  })
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'admin.report_updated',
      entityType: 'report',
      entityId: report.id,
      metadata: { status: input.status },
    },
  })
  res.json({ data: { message: 'Laporan diperbarui.' } })
})

adminRouter.get('/webhooks', async (_req, res) => {
  const endpoints = await prisma.webhookEndpoint.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      creator: { select: { username: true, displayName: true } },
      _count: { select: { deliveries: true } },
      deliveries: { orderBy: { createdAt: 'desc' }, take: 3 },
    },
  })
  const webhookErrors = await prisma.paymentWebhook.findMany({
    where: { error: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  res.json({
    data: {
      endpoints: endpoints.map((endpoint) => ({
        id: endpoint.id,
        url: endpoint.url,
        creator: endpoint.creator,
        events: endpoint.events,
        isActive: endpoint.isActive,
        failureCount: endpoint.failureCount,
        lastDeliveryAt: endpoint.lastDeliveryAt,
        eventCount: endpoint._count.deliveries,
        recentEvents: endpoint.deliveries.map((event) => ({
          id: event.id,
          type: event.eventType,
          status: event.status,
          attempts: event.attempts,
          createdAt: event.createdAt,
        })),
      })),
      paymentWebhookErrors: webhookErrors.map((webhook) => ({
        id: webhook.id,
        provider: webhook.provider,
        eventId: webhook.eventId,
        error: webhook.error,
        verified: webhook.verified,
        createdAt: webhook.createdAt,
      })),
    },
  })
})

adminRouter.get('/settings', async (_req, res) => {
  const settings = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } })
  res.json({ data: { settings } })
})

adminRouter.put('/settings', async (req, res) => {
  const input = z.record(z.unknown()).parse(req.body)
  const entries = Object.entries(input)
  if (!entries.length) throw ApiError.badRequest('Tidak ada pengaturan yang dikirim.')
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: value as object, description: key.replaceAll('_', ' ') },
        update: { value: value as object },
      }),
    ),
  )
  await prisma.activityLog.create({
    data: {
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'admin.settings_updated',
      entityType: 'system_settings',
      metadata: { keys: Object.keys(input) },
    },
  })
  res.json({ data: { message: 'Pengaturan sistem disimpan.' } })
})

adminRouter.get('/logs', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const action = String(req.query.action ?? '').trim()
  const where: Prisma.ActivityLogWhereInput = {
    ...(action ? { action: { contains: action } } : {}),
  }
  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { actor: { select: { id: true, name: true, email: true, role: true } } },
    }),
    prisma.activityLog.count({ where }),
  ])
  res.json({
    data: {
      logs: logs.map((log) => ({
        ...log,
        actor: log.actor ? { ...log.actor, email: maskEmail(log.actor.email) } : null,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.get('/notifications', async (req, res) => {
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const [notifications, total, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: req.auth!.userId }, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where: { userId: req.auth!.userId } }),
    prisma.notification.count({ where: { userId: req.auth!.userId, readAt: null } }),
  ])
  res.json({
    data: {
      notifications,
      unread,
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
    },
  })
})

adminRouter.post('/notifications/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.auth!.userId, readAt: null }, data: { readAt: new Date() } })
  res.json({ data: { message: 'Semua notifikasi dibaca.' } })
})
