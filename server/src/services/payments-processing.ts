import type { Currency, Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { GATEWAY_FEE_PERCENT } from '../config.js'
import { ApiError } from '../lib/errors.js'
import { num } from '../lib/serialize.js'
import { sha256 } from '../lib/crypto.js'
import { notifyAdmins, notifyUser, emitCreatorEvent } from './realtime.js'
import { evaluateAchievements, type UnlockedAchievement } from './achievements.js'
import { enqueueApprovedMedia } from './media.js'
import { sendDonationReceiptEmail } from './email.js'
import { triggerWebhook } from './webhooks.js'

const idr = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)

export function calculateFees(grossAmount: number, platformFeePercent: number) {
  const gatewayFee = Math.round(grossAmount * (GATEWAY_FEE_PERCENT / 100))
  const platformFee = Math.round(grossAmount * (platformFeePercent / 100))
  const netAmount = Math.max(0, grossAmount - gatewayFee - platformFee)
  return { gatewayFee, platformFee, netAmount }
}

export type PaymentProcessResult = {
  outcome: 'PAID' | 'ALREADY_PAID' | 'EXPIRED' | 'FAILED' | 'REFUNDED' | 'IGNORED'
  donationReference?: string
  unlocked?: UnlockedAchievement[]
  goal?: { id: string; title: string; currentAmount: number; targetAmount: number; status: string; reached: string[] } | null
  media?: { id: string; status: string; autoApproved: boolean } | null
  creatorUserId?: string
  creatorId?: string
}

export async function processPaymentNotification(input: {
  providerRef: string
  status: 'PAID' | 'PENDING' | 'EXPIRED' | 'FAILED' | 'REFUNDED' | 'IGNORED'
  grossAmount: number
  providerTransactionId?: string
  raw?: Record<string, unknown>
}): Promise<PaymentProcessResult> {
  if (input.status === 'IGNORED' || input.status === 'PENDING') return { outcome: 'IGNORED' }
  const paymentLookup = await prisma.paymentTransaction.findUnique({
    where: { providerRef: input.providerRef },
    select: { id: true, grossAmount: true, status: true, donationId: true },
  })
  if (!paymentLookup) throw ApiError.notFound('Transaksi pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND')

  if (input.status === 'PAID' && Math.abs(input.grossAmount - num(paymentLookup.grossAmount)) > 0.5) {
    await notifyAdmins({
      type: 'SECURITY',
      title: 'Nominal pembayaran tidak cocok',
      body: `Gateway melaporkan ${idr(input.grossAmount)} untuk ${input.providerRef}, tetapi transaksi tercatat ${idr(num(paymentLookup.grossAmount))}. Pembayaran tidak diproses.`,
      data: { providerRef: input.providerRef },
    })
    throw ApiError.badRequest('Nominal pembayaran tidak sesuai dengan transaksi.', 'AMOUNT_MISMATCH', {
      expected: num(paymentLookup.grossAmount),
      received: input.grossAmount,
    })
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_transactions WHERE id = ${paymentLookup.id} FOR UPDATE`
    const payment = await tx.paymentTransaction.findUnique({
      where: { id: paymentLookup.id },
      include: {
        donation: {
          include: {
            message: true,
            supporter: true,
            mediaRequest: true,
            creator: { include: { user: { select: { id: true, email: true } }, settings: true } },
          },
        },
      },
    })
    if (!payment) throw ApiError.notFound('Transaksi pembayaran tidak ditemukan', 'PAYMENT_NOT_FOUND')
    const donation = payment.donation
    const creator = donation.creator
    const beforeStatus = payment.status

    if (input.status === 'PAID') {
      if (beforeStatus === 'PAID') {
        return {
          outcome: 'ALREADY_PAID' as const,
          donationReference: donation.reference,
          creatorId: creator.id,
          creatorUserId: creator.user.id,
        }
      }
      if (beforeStatus === 'REFUNDED') {
        return { outcome: 'IGNORED' as const, donationReference: donation.reference, creatorId: creator.id, creatorUserId: creator.user.id }
      }

      const paidAt = new Date()
      await tx.paymentTransaction.update({
        where: { id: payment.id },
        data: {
          status: 'PAID',
          paidAt,
          providerTransactionId: input.providerTransactionId ?? payment.providerTransactionId,
          rawResponse: (input.raw ?? {}) as Prisma.InputJsonValue,
        },
      })
      await tx.donation.update({
        where: { id: donation.id },
        data: { status: 'PAID', paidAt },
      })

      let levelId: string | null = donation.supporter?.levelId ?? null
      if (donation.supporterId) {
        const newTotal = num(donation.supporter?.totalAmount) + num(donation.amountIdr)
        const level = await tx.supporterLevel.findFirst({
          where: { creatorId: creator.id, minAmount: { lte: newTotal } },
          orderBy: { minAmount: 'desc' },
        })
        levelId = level?.id ?? levelId
        await tx.supporter.update({
          where: { id: donation.supporterId },
          data: {
            totalAmount: { increment: donation.amountIdr },
            donationCount: { increment: 1 },
            lastSupportedAt: paidAt,
            firstSupportedAt: donation.supporter?.donationCount === 0 ? paidAt : undefined,
            levelId,
          },
        })
      }

      let goalResult: PaymentProcessResult['goal'] = null
      if (donation.goalId) {
        const goalBefore = await tx.donationGoal.findUnique({
          where: { id: donation.goalId },
          include: { milestones: true },
        })
        if (goalBefore && goalBefore.status === 'ACTIVE') {
          const previous = num(goalBefore.currentAmount)
          const next = previous + num(donation.amountIdr)
          const target = num(goalBefore.targetAmount)
          const completed = next >= target
          const updatedGoal = await tx.donationGoal.update({
            where: { id: goalBefore.id },
            data: {
              currentAmount: { increment: donation.amountIdr },
              status: completed ? 'COMPLETED' : 'ACTIVE',
              isActive: completed ? false : true,
            },
            include: { milestones: true },
          })
          const reached: string[] = []
          for (const milestone of updatedGoal.milestones) {
            const milestoneAmount = (target * milestone.percentage) / 100
            if (!milestone.isReached && next >= milestoneAmount) {
              await tx.goalMilestone.update({
                where: { id: milestone.id },
                data: { isReached: true, reachedAt: paidAt },
              })
              reached.push(milestone.title)
            }
          }
          goalResult = {
            id: updatedGoal.id,
            title: updatedGoal.title,
            currentAmount: num(updatedGoal.currentAmount),
            targetAmount: target,
            status: updatedGoal.status,
            reached,
          }
        }
      }

      const challenges = await tx.communityChallenge.findMany({
        where: { creatorId: creator.id, status: 'ACTIVE', startsAt: { lte: paidAt }, endsAt: { gte: paidAt } },
      })
      for (const challenge of challenges) {
        const next = num(challenge.currentAmount) + num(donation.amountIdr)
        await tx.communityChallenge.update({
          where: { id: challenge.id },
          data: {
            currentAmount: { increment: donation.amountIdr },
            status: next >= num(challenge.targetAmount) ? 'COMPLETED' : 'ACTIVE',
          },
        })
      }

      const wallet = await tx.wallet.findUnique({ where: { creatorId: creator.id } })
      if (!wallet) throw ApiError.notFound('Wallet creator tidak ditemukan', 'WALLET_NOT_FOUND')
      const nextPending = num(wallet.pendingBalance) + num(payment.netAmount)
      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          pendingBalance: { increment: payment.netAmount },
          totalEarned: { increment: payment.netAmount },
        },
      })
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'DONATION_PENDING',
          status: 'PENDING',
          amount: payment.netAmount,
          balanceAfter: nextPending,
          reference: `don_${donation.id}`,
          description: `Donasi ${donation.reference} (menunggu settlement)`,
          donationId: donation.id,
          metadata: { grossAmount: num(payment.grossAmount), gatewayFee: num(payment.gatewayFee), platformFee: num(payment.platformFee) },
        },
      })

      let mediaResult: PaymentProcessResult['media'] = null
      if (donation.mediaRequest) {
        const media = donation.mediaRequest
        if (media.status === 'PENDING' && creator.settings?.mediaAutoApprove) {
          await tx.mediaRequest.update({
            where: { id: media.id },
            data: { status: 'APPROVED', approvedAt: paidAt },
          })
          await enqueueApprovedMedia(tx, creator.id, media.id)
          mediaResult = { id: media.id, status: 'APPROVED', autoApproved: true }
        } else {
          mediaResult = { id: media.id, status: media.status, autoApproved: false }
        }
      }

      let unlocked: UnlockedAchievement[] = []
      if (donation.supporterId) {
        unlocked = await evaluateAchievements(tx, creator.id, donation.supporterId, {
          singleDonation: num(donation.amountIdr),
          goalCompleted: goalResult?.status === 'COMPLETED',
        })
      }

      return {
        outcome: 'PAID' as const,
        donationReference: donation.reference,
        unlocked,
        goal: goalResult,
        media: mediaResult,
        creatorId: creator.id,
        creatorUserId: creator.user.id,
      }
    }

    if (input.status === 'EXPIRED' || input.status === 'FAILED') {
      if (beforeStatus === 'PAID') {
        return { outcome: 'IGNORED' as const, donationReference: donation.reference, creatorId: creator.id, creatorUserId: creator.user.id }
      }
      await tx.paymentTransaction.update({
        where: { id: payment.id },
        data: { status: input.status, rawResponse: (input.raw ?? {}) as Prisma.InputJsonValue },
      })
      await tx.donation.update({ where: { id: donation.id }, data: { status: input.status } })
      return {
        outcome: input.status,
        donationReference: donation.reference,
        creatorId: creator.id,
        creatorUserId: creator.user.id,
      }
    }

    if (input.status === 'REFUNDED') {
      if (beforeStatus === 'REFUNDED') {
        return { outcome: 'REFUNDED' as const, donationReference: donation.reference, creatorId: creator.id, creatorUserId: creator.user.id }
      }
      if (beforeStatus !== 'PAID') {
        return { outcome: 'IGNORED' as const, donationReference: donation.reference, creatorId: creator.id, creatorUserId: creator.user.id }
      }
      const wallet = await tx.wallet.findUnique({ where: { creatorId: creator.id } })
      if (wallet) {
        const settled = payment.settlementStatus === 'SETTLED'
        const next = Math.max(0, (settled ? num(wallet.availableBalance) : num(wallet.pendingBalance)) - num(payment.netAmount))
        await tx.wallet.update({
          where: { id: wallet.id },
          data: settled
            ? { availableBalance: { decrement: payment.netAmount }, totalEarned: { decrement: payment.netAmount } }
            : { pendingBalance: { decrement: payment.netAmount }, totalEarned: { decrement: payment.netAmount } },
        })
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            type: 'ADJUSTMENT',
            status: 'COMPLETED',
            amount: payment.netAmount,
            balanceAfter: next,
            reference: `refund_${donation.id}`,
            description: `Refund donasi ${donation.reference}`,
            donationId: donation.id,
          },
        })
      }
      if (donation.supporterId) {
        await tx.supporter.update({
          where: { id: donation.supporterId },
          data: {
            totalAmount: { decrement: donation.amountIdr },
            donationCount: { decrement: 1 },
          },
        })
      }
      if (donation.goalId) {
        await tx.donationGoal.update({
          where: { id: donation.goalId },
          data: { currentAmount: { decrement: donation.amountIdr } },
        }).catch(() => undefined)
      }
      await tx.paymentTransaction.update({
        where: { id: payment.id },
        data: { status: 'REFUNDED', rawResponse: (input.raw ?? {}) as Prisma.InputJsonValue },
      })
      await tx.donation.update({ where: { id: donation.id }, data: { status: 'REFUNDED' } })
      return {
        outcome: 'REFUNDED' as const,
        donationReference: donation.reference,
        creatorId: creator.id,
        creatorUserId: creator.user.id,
      }
    }

    return { outcome: 'IGNORED' as const, donationReference: donation.reference, creatorId: creator.id, creatorUserId: creator.user.id }
  })

  if (result.outcome === 'PAID' && result.creatorId && result.creatorUserId) {
    await afterPaymentPaid(result as Required<Pick<PaymentProcessResult, 'donationReference' | 'creatorId' | 'creatorUserId'>> & PaymentProcessResult)
  }
  if (result.outcome === 'REFUNDED' && result.creatorId) {
    await triggerWebhook(result.creatorId, 'donation.refunded', { reference: result.donationReference })
  }
  return result
}

async function afterPaymentPaid(result: PaymentProcessResult) {
  if (!result.donationReference || !result.creatorId || !result.creatorUserId) return
  const donation = await prisma.donation.findUnique({
    where: { reference: result.donationReference },
    include: {
      message: true,
      supporter: { include: { level: true } },
      mediaRequest: true,
      creator: { include: { user: { select: { id: true, name: true } } } },
      goal: { include: { milestones: true } },
    },
  })
  if (!donation) return
  const donorLabel = donation.isAnonymous ? 'Seseorang' : donation.donorName
  const creatorName = donation.creator.displayName

  const notification = await notifyUser({
    userId: result.creatorUserId,
    type: 'DONATION',
    title: `Donasi baru ${idr(num(donation.amountIdr))}`,
    body: `${donorLabel} mendukung ${creatorName}${donation.message?.content ? `: “${donation.message.content.slice(0, 120)}”` : '.'}`,
    data: { reference: donation.reference, donationId: donation.id },
  })

  const creatorSettings = await prisma.creatorSettings.findUnique({ where: { creatorId: donation.creatorId } }) as any
  const alertMin = (creatorSettings as any)?.alertMinDonation ?? 0

  const publicPayload = {
    donationId: donation.id,
    reference: donation.reference,
    donorName: donation.isAnonymous ? 'Anonymous' : donation.donorName,
    amountIdr: num(donation.amountIdr),
    originalAmount: num(donation.originalAmount),
    originalCurrency: donation.originalCurrency as Currency,
    message: donation.message?.content ?? null,
    isAnonymous: donation.isAnonymous,
    donorSocials: (donation as any).donorSocials ?? null,
    level: donation.supporter?.level?.name ?? null,
    media: result.media,
    unlocked: result.unlocked ?? [],
    goal: result.goal,
    createdAt: new Date().toISOString(),
  }
  if (num(donation.amountIdr) >= alertMin) {
    emitCreatorEvent(result.creatorId, result.creatorUserId, 'donation:new', publicPayload)
  }
  if (result.goal) {
    emitCreatorEvent(result.creatorId, result.creatorUserId, 'goal:updated', result.goal)
  }
  if (result.unlocked?.length) {
    emitCreatorEvent(result.creatorId, result.creatorUserId, 'achievement:unlocked', {
      achievements: result.unlocked,
      donorName: donation.isAnonymous ? 'Anonymous' : donation.donorName,
    })
    for (const achievement of result.unlocked) {
      if (donation.viewerId) {
        await notifyUser({
          userId: donation.viewerId,
          type: 'ACHIEVEMENT',
          title: `Achievement unlocked: ${achievement.name}`,
          body: achievement.description,
          data: { achievementId: achievement.id },
        })
      }
    }
  }
  if (result.media && result.media.autoApproved) {
    emitCreatorEvent(result.creatorId, result.creatorUserId, 'media:queue', { reason: 'auto-approved', media: result.media })
    await notifyUser({
      userId: result.creatorUserId,
      type: 'MEDIA',
      title: 'Media share disetujui otomatis',
      body: `Media dari ${donorLabel} masuk ke queue live.`,
      data: { mediumId: result.media.id },
    })
    await triggerWebhook(result.creatorId, 'media.approved', { mediaId: result.media.id, donationReference: donation.reference })
  } else if (result.media) {
    await notifyUser({
      userId: result.creatorUserId,
      type: 'MEDIA',
      title: 'Media share menunggu moderasi',
      body: `${donorLabel} mengirim media share senilai ${idr(num(donation.amountIdr))}.`,
      data: { mediaId: result.media.id },
    })
  }

  if (result.goal) {
    for (const title of result.goal.reached) {
      await notifyUser({
        userId: result.creatorUserId,
        type: 'MILESTONE',
        title: `Milestone tercapai: ${title}`,
        body: `${result.goal.title} mencapai milestone baru.`,
        data: { goalId: result.goal.id },
      })
    }
    if (result.goal.status === 'COMPLETED') {
      await notifyUser({
        userId: result.creatorUserId,
        type: 'GOAL',
        title: `Goal selesai: ${result.goal.title}`,
        body: `Target ${idr(result.goal.targetAmount)} telah tercapai.`,
        data: { goalId: result.goal.id },
      })
      await triggerWebhook(result.creatorId, 'goal.completed', result.goal)
    }
    await triggerWebhook(result.creatorId, 'goal.updated', result.goal)
  }
  if (result.media) {
    await triggerWebhook(result.creatorId, 'media.requested', {
      mediaId: result.media.id,
      status: result.media.status,
      donationReference: donation.reference,
    })
  }
  if (result.unlocked?.length) {
    await triggerWebhook(result.creatorId, 'achievement.unlocked', {
      achievements: result.unlocked,
      supporterId: donation.supporterId,
    })
  }

  await triggerWebhook(result.creatorId, 'donation.paid', {
    reference: donation.reference,
    donationId: donation.id,
    amountIdr: num(donation.amountIdr),
    donorName: donation.isAnonymous ? 'Anonim' : donation.donorName,
    message: donation.message?.content ?? null,
    paidAt: donation.paidAt,
  })

  if (donation.donorEmail) {
    await sendDonationReceiptEmail(donation.donorEmail, {
      donorName: donation.donorName,
      creator: creatorName,
      amount: idr(num(donation.amountIdr)),
      reference: donation.reference,
    }).catch(() => undefined)
  }
  if (num(donation.amountIdr) >= 5_000_000) {
    await notifyAdmins({
      type: 'SECURITY',
      title: 'Transaksi besar terdeteksi',
      body: `Donasi ${idr(num(donation.amountIdr))} untuk ${creatorName} (${donation.reference}).`,
      data: { reference: donation.reference, donationId: donation.id },
    })
  }

  void processActionTriggers(donation.creatorId, donation.id, num(donation.amountIdr), publicPayload)
  void notification
}

export async function processActionTriggers(
  creatorId: string,
  donationId: string,
  amount: number,
  donationPayload: Record<string, unknown>,
) {
  const now = new Date()
  const eightHoursAgo = new Date(now.getTime() - 8 * 60 * 60 * 1000)
  const actions = await prisma.interactiveAction.findMany({
    where: { creatorId, isActive: true, minAmount: { lte: amount } },
    include: { usages: { where: { createdAt: { gte: eightHoursAgo } }, orderBy: { createdAt: 'desc' } } },
  })
  const triggered = []
  for (const action of actions) {
    if (action.usages.length >= action.maxUsesPerStream) continue
    const last = action.usages[0]
    if (last && now.getTime() - last.createdAt.getTime() < action.cooldownSec * 1000) continue
    const usage = await prisma.actionUsage.create({ data: { actionId: action.id, donationId } })
    triggered.push({ id: action.id, name: action.name, type: action.type, config: action.config, usageId: usage.id })
  }
  if (triggered.length) {
    const creator = await prisma.creatorProfile.findUnique({ where: { id: creatorId }, select: { userId: true } })
    if (creator) {
      emitCreatorEvent(creatorId, creator.userId, 'donation:action', { ...donationPayload, actions: triggered })
    }
  }
  return triggered
}

export async function settlePayment(paymentId: string) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM payment_transactions WHERE id = ${paymentId} FOR UPDATE`
    const payment = await tx.paymentTransaction.findUnique({
      where: { id: paymentId },
      include: { donation: { select: { reference: true } }, creator: { select: { id: true, userId: true, displayName: true } } },
    })
    if (!payment) throw ApiError.notFound('Transaksi tidak ditemukan', 'PAYMENT_NOT_FOUND')
    if (payment.status !== 'PAID') throw ApiError.badRequest('Hanya pembayaran sukses yang dapat di-settle.', 'PAYMENT_NOT_PAID')
    if (payment.settlementStatus === 'SETTLED') return { already: true as const, payment }
    const wallet = await tx.wallet.findUnique({ where: { creatorId: payment.creatorId } })
    if (!wallet) throw ApiError.notFound('Wallet tidak ditemukan', 'WALLET_NOT_FOUND')
    const nextAvailable = num(wallet.availableBalance) + num(payment.netAmount)
    const nextPending = Math.max(0, num(wallet.pendingBalance) - num(payment.netAmount))
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        pendingBalance: { decrement: payment.netAmount },
        availableBalance: { increment: payment.netAmount },
      },
    })
    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'DONATION_AVAILABLE',
        status: 'AVAILABLE',
        amount: payment.netAmount,
        balanceAfter: nextAvailable,
        reference: `settle_${payment.donationId}`,
        description: `Settlement donasi ${payment.donation.reference}`,
        donationId: payment.donationId,
      },
    })
    await tx.paymentTransaction.update({
      where: { id: payment.id },
      data: { settlementStatus: 'SETTLED', settledAt: new Date() },
    })
    return { already: false as const, payment, nextPending }
  }, { maxWait: 5000, timeout: 15000 })

  if (!result.already && result.payment.creator?.userId) {
    await notifyUser({
      userId: result.payment.creator.userId,
      type: 'SETTLEMENT',
      title: 'Donation funds are now available',
      body: `${idr(num(result.payment.netAmount))} from donation ${result.payment.donation.reference} is now available for payout.`,
      data: { paymentId: result.payment.id },
    })
    emitCreatorEvent(result.payment.creatorId, result.payment.creator.userId, 'wallet:updated', {
      availableBalance: 'refetch',
    })
    await notifyAdmins({
      type: 'SETTLEMENT',
      title: 'Creator settlement completed',
      body: `${result.payment.creator.displayName}: ${idr(num(result.payment.netAmount))} is now available as balance.`,
      data: { paymentId: result.payment.id },
    })
  }
  return result
}

export async function settleDueSandboxPayments() {
  const cutoff = new Date(Date.now() - 60 * 1000)
  const due = await prisma.paymentTransaction.findMany({
    where: {
      provider: 'SANDBOX',
      status: 'PAID',
      settlementStatus: 'PENDING',
      paidAt: { lte: cutoff },
    },
    select: { id: true },
    take: 50,
  })
  for (const payment of due) {
    try {
      await settlePayment(payment.id)
    } catch (error) {
      console.error('Sandbox settlement failed:', error instanceof Error ? error.message : error)
    }
  }
  return due.length
}

export function supporterKeyForDonation(creatorId: string, input: { email?: string | null; viewerId?: string | null; name: string; anonymous: boolean }) {
  if (input.anonymous && !input.email && !input.viewerId) return sha256(`${creatorId}:anon:${Date.now()}:${Math.random()}`)
  const identity = input.email?.toLowerCase() || input.viewerId || input.name.trim().toLowerCase()
  return sha256(`${creatorId}:${identity}`)
}
