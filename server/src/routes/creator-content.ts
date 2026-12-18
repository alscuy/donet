import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { env } from '../config.js'
import { ApiError } from '../lib/errors.js'
import { authenticate, requireCreator } from '../middleware/auth.js'
import { num, parsePagination } from '../lib/serialize.js'
import {
  achievementSchema,
  actionSchema,
  challengeSchema,
  goalSchema,
  OVERLAY_TYPES,
  pollSchema,
  slugToOverlay,
  webhookEndpointSchema,
  WEBHOOK_EVENTS,
  type OverlayTypeValue,
} from '../../../shared/schemas.js'
import { enqueueApprovedMedia, getMediaQueue } from '../services/media.js'
import { emitCreatorEvent, notifyUser } from '../services/realtime.js'
import { queueTestWebhook, triggerWebhook } from '../services/webhooks.js'
import { randomHex, randomToken } from '../lib/crypto.js'

export const creatorContentRouter = Router()
creatorContentRouter.use(authenticate, requireCreator)

function duplicatePercentages(milestones: { percentage: number }[]) {
  return new Set(milestones.map((milestone) => milestone.percentage)).size !== milestones.length
}

// ---------------------------------------------------------------- goals
creatorContentRouter.get('/goals', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const goals = await prisma.donationGoal.findMany({
    where: { creatorId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      milestones: { orderBy: { percentage: 'asc' } },
      _count: { select: { donations: true } },
    },
  })
  res.json({
    data: {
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
        isActive: goal.isActive,
        donationCount: goal._count.donations,
        progress: num(goal.targetAmount) > 0 ? Math.min(100, (num(goal.currentAmount) / num(goal.targetAmount)) * 100) : 0,
        milestones: goal.milestones.map((milestone) => ({
          id: milestone.id,
          percentage: milestone.percentage,
          title: milestone.title,
          description: milestone.description,
          isReached: milestone.isReached,
          reachedAt: milestone.reachedAt,
        })),
      })),
    },
  })
})

creatorContentRouter.post('/goals', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = goalSchema.parse(req.body)
  const milestones = input.milestones?.length
    ? input.milestones
    : [
        { percentage: 50, title: 'Setengah jalan!', description: 'Special alert saat 50% tercapai.' },
        { percentage: 100, title: 'Goal selesai!', description: 'Full screen celebration.' },
      ]
  if (duplicatePercentages(milestones)) throw ApiError.badRequest('Persentase milestone tidak boleh duplikat.')
  const startDate = input.startDate ? new Date(input.startDate) : null
  const endDate = input.endDate ? new Date(input.endDate) : null
  if (startDate && endDate && startDate > endDate) throw ApiError.badRequest('Tanggal mulai harus sebelum tanggal selesai.')
  const goal = await prisma.donationGoal.create({
    data: {
      creatorId,
      title: input.title,
      description: input.description || null,
      imageUrl: input.imageUrl || null,
      targetAmount: input.targetAmount,
      startDate,
      endDate,
      status: 'ACTIVE',
      isActive: true,
      milestones: {
        create: milestones.map((milestone) => ({
          percentage: milestone.percentage,
          title: milestone.title,
          description: milestone.description || null,
        })),
      },
    },
    include: { milestones: true },
  })
  res.status(201).json({ data: { goal: { id: goal.id, title: goal.title }, message: 'Goal donasi dibuat.' } })
})

creatorContentRouter.patch('/goals/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = goalSchema.partial().parse(req.body)
  const goal = await prisma.donationGoal.findFirst({ where: { id: req.params.id, creatorId }, include: { milestones: true } })
  if (!goal) throw ApiError.notFound('Goal tidak ditemukan')
  if (input.milestones && duplicatePercentages(input.milestones)) throw ApiError.badRequest('Persentase milestone tidak boleh duplikat.')
  const startDate = input.startDate ? new Date(input.startDate) : input.startDate === '' ? null : undefined
  const endDate = input.endDate ? new Date(input.endDate) : input.endDate === '' ? null : undefined
  await prisma.$transaction(async (tx) => {
    await tx.donationGoal.update({
      where: { id: goal.id },
      data: {
        ...(input.title ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
        ...(input.targetAmount !== undefined ? { targetAmount: input.targetAmount } : {}),
        ...(startDate !== undefined ? { startDate } : {}),
        ...(endDate !== undefined ? { endDate } : {}),
      },
    })
    if (input.milestones) {
      await tx.goalMilestone.deleteMany({ where: { goalId: goal.id } })
      const target = input.targetAmount ?? num(goal.targetAmount)
      const current = num(goal.currentAmount)
      await tx.goalMilestone.createMany({
        data: input.milestones.map((milestone) => {
          const isReached = current >= (target * milestone.percentage) / 100
          return {
            goalId: goal.id,
            percentage: milestone.percentage,
            title: milestone.title,
            description: milestone.description || null,
            isReached,
            reachedAt: isReached ? new Date() : null,
          }
        }),
      })
    }
  })
  res.json({ data: { message: 'Goal diperbarui.' } })
})

creatorContentRouter.delete('/goals/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const goal = await prisma.donationGoal.findFirst({ where: { id: req.params.id, creatorId } })
  if (!goal) throw ApiError.notFound('Goal tidak ditemukan')
  await prisma.donationGoal.update({
    where: { id: goal.id },
    data: { status: 'CANCELLED', isActive: false },
  })
  res.json({ data: { message: 'Goal dibatalkan. Data donasi tetap tersimpan.' } })
})

creatorContentRouter.post('/goals/:id/complete', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const goal = await prisma.donationGoal.findFirst({ where: { id: req.params.id, creatorId } })
  if (!goal) throw ApiError.notFound('Goal tidak ditemukan')
  await prisma.donationGoal.update({ where: { id: goal.id }, data: { status: 'COMPLETED', isActive: false } })
  res.json({ data: { message: 'Goal ditandai selesai.' } })
})

// ---------------------------------------------------------------- achievements
creatorContentRouter.get('/achievements', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const achievements = await prisma.achievement.findMany({
    where: { creatorId },
    orderBy: [{ isSystem: 'desc' }, { threshold: 'asc' }],
    include: {
      _count: { select: { unlocks: true } },
      unlocks: {
        orderBy: { unlockedAt: 'desc' },
        take: 4,
        include: { supporter: { select: { displayName: true, isAnonymous: true, level: true } } },
      },
    },
  })
  res.json({
    data: {
      achievements: achievements.map((achievement) => ({
        id: achievement.id,
        slug: achievement.slug,
        name: achievement.name,
        description: achievement.description,
        icon: achievement.icon,
        color: achievement.color,
        criteria: achievement.criteria,
        threshold: num(achievement.threshold),
        isSystem: achievement.isSystem,
        isActive: achievement.isActive,
        unlockCount: achievement._count.unlocks,
        recentUnlockers: achievement.unlocks.map((unlock) => ({
          name: unlock.supporter.isAnonymous ? 'Anonim' : unlock.supporter.displayName,
          unlockedAt: unlock.unlockedAt,
          level: unlock.supporter.level?.name ?? null,
        })),
      })),
    },
  })
})

creatorContentRouter.post('/achievements', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = achievementSchema.parse(req.body)
  const baseSlug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
  const slug = `${baseSlug || 'achievement'}-${randomHex(3)}`
  const achievement = await prisma.achievement.create({
    data: {
      creatorId,
      slug,
      name: input.name,
      description: input.description,
      icon: input.icon,
      color: input.color,
      criteria: input.criteria,
      threshold: input.threshold,
      isActive: true,
      isSystem: false,
    },
  })
  res.status(201).json({ data: { achievement: { id: achievement.id, name: achievement.name }, message: 'Achievement created.' } })
})

creatorContentRouter.patch('/achievements/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = achievementSchema.partial().extend({ isActive: z.boolean().optional() }).parse(req.body)
  const achievement = await prisma.achievement.findFirst({ where: { id: req.params.id, creatorId } })
  if (!achievement) throw ApiError.notFound('Achievement not found')
  await prisma.achievement.update({
    where: { id: achievement.id },
    data: {
      ...(input.name ? { name: input.name } : {}),
      ...(input.description ? { description: input.description } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
      ...(input.color ? { color: input.color } : {}),
      ...(input.criteria ? { criteria: input.criteria } : {}),
      ...(input.threshold !== undefined ? { threshold: input.threshold } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  })
  res.json({ data: { message: 'Achievement updated.' } })
})

creatorContentRouter.delete('/achievements/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const achievement = await prisma.achievement.findFirst({ where: { id: req.params.id, creatorId } })
  if (!achievement) throw ApiError.notFound('Achievement tidak ditemukan')
  if (achievement.isSystem) throw ApiError.badRequest('Achievement bawaan tidak dapat dihapus, tetapi bisa dinonaktifkan.')
  await prisma.achievement.update({ where: { id: achievement.id }, data: { isActive: false } })
  res.json({ data: { message: 'Achievement dinonaktifkan.' } })
})

creatorContentRouter.get('/supporter-levels', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const levels = await prisma.supporterLevel.findMany({
    where: { creatorId },
    orderBy: { minAmount: 'asc' },
    include: { _count: { select: { supporters: true } } },
  })
  res.json({
    data: {
      levels: levels.map((level) => ({
        id: level.id,
        name: level.name,
        minAmount: num(level.minAmount),
        color: level.color,
        icon: level.icon,
        supporters: level._count.supporters,
      })),
    },
  })
})

// ---------------------------------------------------------------- media
async function emitQueue(creatorId: string, userId: string) {
  const queue = await getMediaQueue(creatorId)
  emitCreatorEvent(creatorId, userId, 'media:queue', {
    playing: serializeQueueItem(queue.playing),
    upcoming: queue.upcoming.map(serializeQueueItem),
  })
  return queue
}

function serializeQueueItem(item: { id: string; status: string; position: number; mediaRequest: { id: string; provider: string; kind: string; mimeType: string | null; url: string; videoId: string | null; title: string | null; thumbnailUrl: string | null; durationSec: number | null; message: string | null; priority: number; isSuspicious: boolean; suspicionReason: string | null } } | null) {
  if (!item) return null
  return {
    id: item.id,
    status: item.status,
    position: item.position,
    media: {
      id: item.mediaRequest.id,
      provider: item.mediaRequest.provider,
      kind: item.mediaRequest.kind,
      mimeType: item.mediaRequest.mimeType,
      url: item.mediaRequest.url,
      videoId: item.mediaRequest.videoId,
      title: item.mediaRequest.title,
      thumbnailUrl: item.mediaRequest.thumbnailUrl,
      durationSec: item.mediaRequest.durationSec,
      message: item.mediaRequest.message,
      priority: item.mediaRequest.priority,
      isSuspicious: item.mediaRequest.isSuspicious,
      suspicionReason: item.mediaRequest.suspicionReason,
      embedUrl:
        item.mediaRequest.provider === 'YOUTUBE' && item.mediaRequest.videoId
          ? `https://www.youtube.com/embed/${item.mediaRequest.videoId}?autoplay=1&controls=0&rel=0`
          : item.mediaRequest.url,
    },
  }
}

creatorContentRouter.get('/media', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const { page, pageSize, skip, take } = parsePagination(req.query as Record<string, unknown>)
  const status = String(req.query.status ?? 'ALL')
  const where = { creatorId, ...(status !== 'ALL' ? { status: status as never } : {}) }
  const [requests, total, queue, counts, history] = await Promise.all([
    prisma.mediaRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { supporter: { select: { displayName: true, isAnonymous: true } }, donation: { select: { reference: true } } },
    }),
    prisma.mediaRequest.count({ where }),
    getMediaQueue(creatorId),
    prisma.mediaRequest.groupBy({ by: ['status'], where: { creatorId }, _count: { _all: true } }),
    prisma.mediaHistory.findMany({
      where: { mediaRequest: { creatorId } },
      orderBy: { playedAt: 'desc' },
      take: 15,
      include: { mediaRequest: { select: { title: true, provider: true, thumbnailUrl: true, videoId: true } } },
    }),
  ])
  res.json({
    data: {
      requests: requests.map((request) => ({
        id: request.id,
        provider: request.provider,
        kind: request.kind,
        url: request.url,
        publicId: request.publicId,
        mimeType: request.mimeType,
        sizeBytes: request.sizeBytes,
        videoId: request.videoId,
        title: request.title,
        thumbnailUrl: request.thumbnailUrl,
        durationSec: request.durationSec,
        message: request.message,
        donationAmount: num(request.donationAmount),
        donationReference: request.donation?.reference ?? null,
        priority: request.priority,
        status: request.status,
        rejectionReason: request.rejectionReason,
        createdAt: request.createdAt,
        supporter: request.supporter
          ? { name: request.supporter.isAnonymous ? 'Anonymous' : request.supporter.displayName }
          : null,
      })),
      queue: {
        playing: serializeQueueItem(queue.playing),
        upcoming: queue.upcoming.map(serializeQueueItem),
      },
      counts: Object.fromEntries(counts.map((count) => [count.status, count._count._all])),
      history: history.map((item) => ({
        id: item.id,
        playedAt: item.playedAt,
        completed: item.completed,
        media: item.mediaRequest,
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
      settings: await prisma.creatorSettings.findUnique({
        where: { creatorId },
        select: {
          mediaMinDonation: true,
          mediaMaxDurationSec: true,
          mediaAutoApprove: true,
          enabledProviders: true,
        },
      }),
    },
  })
})

creatorContentRouter.patch('/media/:id/approve', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const media = await prisma.mediaRequest.findFirst({
    where: { id: req.params.id, creatorId },
    include: { donation: { select: { viewerId: true } } },
  })
  if (!media) throw ApiError.notFound('Media request tidak ditemukan')
  if (media.status === 'REJECTED' || media.status === 'PLAYED') {
    throw ApiError.badRequest('Media ini tidak dapat disetujui pada status saat ini.')
  }
  await prisma.$transaction(async (tx) => {
    await tx.mediaRequest.update({
      where: { id: media.id },
      data: { status: 'APPROVED', approvedAt: new Date(), rejectionReason: null },
    })
    await enqueueApprovedMedia(tx, creatorId, media.id)
  })
  await triggerWebhook(creatorId, 'media.approved', { mediaId: media.id }).catch(() => undefined)
  if (media.donation?.viewerId) {
    await notifyUser({
      userId: media.donation.viewerId,
      type: 'MEDIA',
      title: 'Media share disetujui',
      body: 'Media yang kamu kirim akan diputar oleh creator.',
      data: { mediaId: media.id },
    })
  }
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media disetujui dan masuk ke queue.' } })
})

creatorContentRouter.patch('/media/:id/reject', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const reason = String(req.body?.reason ?? '').trim().slice(0, 500)
  if (!reason) throw ApiError.badRequest('Alasan penolakan wajib diisi.')
  const media = await prisma.mediaRequest.findFirst({
    where: { id: req.params.id, creatorId },
    include: { donation: { select: { viewerId: true } } },
  })
  if (!media) throw ApiError.notFound('Media request tidak ditemukan')
  await prisma.$transaction([
    prisma.mediaRequest.update({ where: { id: media.id }, data: { status: 'REJECTED', rejectionReason: reason } }),
    prisma.mediaQueue.deleteMany({ where: { mediaRequestId: media.id, status: { not: 'PLAYING' } } }),
    prisma.playlistItem.deleteMany({ where: { mediaRequestId: media.id } }),
  ])
  if (media.donation?.viewerId) {
    await notifyUser({
      userId: media.donation.viewerId,
      type: 'MEDIA',
      title: 'Media share ditolak',
      body: reason,
      data: { mediaId: media.id },
    })
  }
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media ditolak.' } })
})

creatorContentRouter.delete('/media/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const media = await prisma.mediaRequest.findFirst({ where: { id: req.params.id, creatorId } })
  if (!media) throw ApiError.notFound('Media request tidak ditemukan')
  await prisma.mediaRequest.delete({ where: { id: media.id } })
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media request dihapus.' } })
})

creatorContentRouter.post('/media/queue/reorder', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const ids = z.array(z.string()).min(1).parse(req.body?.ids)
  const items = await prisma.mediaQueue.findMany({ where: { id: { in: ids }, creatorId } })
  if (items.length !== ids.length) throw ApiError.badRequest('Item queue tidak valid.')
  await prisma.$transaction(
    ids.map((id, index) =>
      prisma.mediaQueue.update({ where: { id }, data: { position: index + 1 } }),
    ),
  )
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Urutan queue disimpan.' } })
})

creatorContentRouter.patch('/media/queue/:id/pause', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'PAUSED' } })
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media dijeda.' } })
})

creatorContentRouter.patch('/media/queue/:id/resume', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.$transaction([
    prisma.mediaQueue.updateMany({ where: { creatorId, status: 'PLAYING' }, data: { status: 'PAUSED' } }),
    prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'PLAYING', startedAt: item.startedAt ?? new Date() } }),
  ])
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media dilanjutkan.' } })
})

creatorContentRouter.post('/media/queue/:id/play', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.$transaction([
    prisma.mediaQueue.updateMany({ where: { creatorId, id: { not: item.id }, status: 'PLAYING' }, data: { status: 'PAUSED' } }),
    prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'PLAYING', startedAt: new Date(), endedAt: null } }),
    prisma.mediaRequest.update({ where: { id: item.mediaRequestId }, data: { status: 'APPROVED', approvedAt: new Date() } }),
  ])
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media diputar.' } })
})

creatorContentRouter.patch('/media/queue/:id/skip', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.$transaction([
    prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'SKIPPED', endedAt: new Date() } }),
    prisma.mediaRequest.update({ where: { id: item.mediaRequestId }, data: { status: 'SKIPPED' } }),
  ])
  const next = await activateNext(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media di-skip.', next } })
})

creatorContentRouter.patch('/media/queue/:id/complete', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId }, include: { mediaRequest: true } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  const startedAt = item.startedAt ?? new Date()
  await prisma.$transaction([
    prisma.mediaQueue.update({
      where: { id: item.id },
      data: { status: 'PLAYED', endedAt: new Date() },
    }),
    prisma.mediaRequest.update({
      where: { id: item.mediaRequestId },
      data: { status: 'PLAYED', playedAt: new Date() },
    }),
    prisma.mediaHistory.create({
      data: {
        mediaRequestId: item.mediaRequestId,
        playedAt: startedAt,
        durationPlayed: Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000)),
        completed: true,
      },
    }),
  ])
  await triggerWebhook(creatorId, 'media.played', { mediaId: item.mediaRequestId, title: item.mediaRequest.title }).catch(() => undefined)
  const next = await activateNext(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media selesai diputar.', next } })
})

creatorContentRouter.patch('/media/queue/:id/replay', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.$transaction([
    prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'PLAYING', startedAt: new Date(), endedAt: null } }),
    prisma.mediaRequest.update({ where: { id: item.mediaRequestId }, data: { status: 'APPROVED' } }),
  ])
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Media diputar ulang.' } })
})

creatorContentRouter.delete('/media/queue/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.mediaQueue.findFirst({ where: { id: req.params.id, creatorId } })
  if (!item) throw ApiError.notFound('Queue item tidak ditemukan')
  await prisma.mediaQueue.delete({ where: { id: item.id } })
  await emitQueue(creatorId, req.auth!.userId)
  res.json({ data: { message: 'Item dihapus dari queue.' } })
})

async function activateNext(creatorId: string, userId: string) {
  const next = await prisma.mediaQueue.findFirst({
    where: { creatorId, status: 'QUEUED' },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  })
  if (!next) {
    await emitQueue(creatorId, userId)
    return null
  }
  await prisma.mediaQueue.update({
    where: { id: next.id },
    data: { status: 'PLAYING', startedAt: new Date() },
  })
  await emitQueue(creatorId, userId)
  const fresh = await prisma.mediaQueue.findUnique({
    where: { id: next.id },
    include: { mediaRequest: true },
  })
  return serializeQueueItem(fresh)
}

// ---------------------------------------------------------------- playlist
creatorContentRouter.get('/playlist', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  let playlist = await prisma.playlist.findFirst({
    where: { creatorId, isDefault: true },
    include: { items: { orderBy: { position: 'asc' }, include: { mediaRequest: true } } },
  })
  if (!playlist) {
    playlist = await prisma.playlist.create({
      data: { creatorId, name: 'Live Queue', isDefault: true },
      include: { items: { include: { mediaRequest: true } } },
    })
  }
  const queue = await getMediaQueue(creatorId)
  res.json({
    data: {
      playlist: {
        id: playlist.id,
        name: playlist.name,
        shuffle: playlist.shuffle,
        autoNext: playlist.autoNext,
        items: playlist.items.map((item) => ({
          id: item.id,
          position: item.position,
          isPriority: item.isPriority,
          status: item.status,
          media: item.mediaRequest
            ? {
                id: item.mediaRequest.id,
                provider: item.mediaRequest.provider,
                title: item.mediaRequest.title,
                thumbnailUrl: item.mediaRequest.thumbnailUrl,
                url: item.mediaRequest.url,
                videoId: item.mediaRequest.videoId,
                durationSec: item.mediaRequest.durationSec,
                status: item.mediaRequest.status,
              }
            : null,
        })),
      },
      playing: serializeQueueItem(queue.playing),
    },
  })
})

creatorContentRouter.patch('/playlist', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = z.object({ shuffle: z.boolean().optional(), autoNext: z.boolean().optional(), name: z.string().min(1).max(120).optional() }).parse(req.body)
  const playlist = await prisma.playlist.findFirst({ where: { creatorId, isDefault: true } })
  if (!playlist) throw ApiError.notFound('Playlist tidak ditemukan')
  const updated = await prisma.playlist.update({
    where: { id: playlist.id },
    data: {
      ...(input.shuffle !== undefined ? { shuffle: input.shuffle } : {}),
      ...(input.autoNext !== undefined ? { autoNext: input.autoNext } : {}),
      ...(input.name ? { name: input.name } : {}),
    },
  })
  res.json({ data: { playlist: { shuffle: updated.shuffle, autoNext: updated.autoNext }, message: 'Playlist diperbarui.' } })
})

creatorContentRouter.patch('/playlist/items/reorder', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const ids = z.array(z.string()).min(1).parse(req.body?.ids)
  const playlist = await prisma.playlist.findFirst({ where: { creatorId, isDefault: true } })
  if (!playlist) throw ApiError.notFound('Playlist tidak ditemukan')
  const items = await prisma.playlistItem.findMany({ where: { id: { in: ids }, playlistId: playlist.id } })
  if (items.length !== ids.length) throw ApiError.badRequest('Item playlist tidak valid.')
  await prisma.$transaction(ids.map((id, index) => prisma.playlistItem.update({ where: { id }, data: { position: index + 1 } })))
  res.json({ data: { message: 'Urutan playlist disimpan.' } })
})

creatorContentRouter.delete('/playlist/items/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const item = await prisma.playlistItem.findFirst({ where: { id: req.params.id, playlist: { creatorId } } })
  if (!item) throw ApiError.notFound('Item playlist tidak ditemukan')
  await prisma.playlistItem.delete({ where: { id: item.id } })
  res.json({ data: { message: 'Item dihapus dari playlist.' } })
})

// ---------------------------------------------------------------- overlays
const overlayConfigSchema = z.object({
  theme: z.record(z.unknown()).optional(),
  font: z.string().max(120).optional(),
  colors: z.record(z.unknown()).optional(),
  animation: z.string().max(60).optional(),
  sound: z.string().max(2000).optional().or(z.literal('')),
  durationSec: z.coerce.number().int().min(0).max(60).optional(),
  width: z.coerce.number().int().min(200).max(3840).optional(),
  height: z.coerce.number().int().min(100).max(2160).optional(),
  alignment: z.enum(['left', 'center', 'right']).optional(),
  isEnabled: z.boolean().optional(),
})

function overlayUrl(type: OverlayTypeValue, token: string) {
  const slug = Object.entries(slugToOverlay).find(([, value]) => value === type)?.[0] ?? type.toLowerCase()
  return `${env.APP_URL}/overlay/${slug}/${token}`
}

creatorContentRouter.get('/overlays', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  let [configs, tokens] = await Promise.all([
    prisma.overlayConfig.findMany({ where: { creatorId } }),
    prisma.overlayToken.findMany({ where: { creatorId, isActive: true }, orderBy: { createdAt: 'desc' } }),
  ])
  const missingTokenTypes = OVERLAY_TYPES.filter((type) => !tokens.some((item) => item.type === type))
  if (missingTokenTypes.length > 0) {
    await Promise.all(
      missingTokenTypes.map((type) => prisma.overlayToken.create({ data: { creatorId, type, token: randomToken(24) } })),
    )
    tokens = await prisma.overlayToken.findMany({ where: { creatorId, isActive: true }, orderBy: { createdAt: 'desc' } })
  }
  const configMap = new Map(configs.map((config) => [config.type, config]))
  res.json({
    data: {
      overlays: OVERLAY_TYPES.map((type) => {
        const config = configMap.get(type)
        const token = tokens.find((item) => item.type === type)
        return {
          type,
          name: config?.name ?? type.replaceAll('_', ' '),
          theme: config?.theme ?? {},
          font: config?.font ?? 'Plus Jakarta Sans',
          colors: config?.colors ?? {},
          animation: config?.animation ?? 'slide-up',
          sound: config?.sound ?? null,
          durationSec: config?.durationSec ?? 8,
          width: config?.width ?? (type === 'LIVE_CHAT' ? 460 : 800),
          height: config?.height ?? (type === 'LIVE_CHAT' ? 560 : 300),
          alignment: config?.alignment ?? 'center',
          isEnabled: config?.isEnabled ?? true,
          token: token?.token ?? null,
          url: token ? overlayUrl(type, token.token) : null,
          lastUsedAt: token?.lastUsedAt ?? null,
          connected: token?.lastUsedAt ? Date.now() - token.lastUsedAt.getTime() < 2 * 60 * 1000 : false,
        }
      }),
    },
  })
})

creatorContentRouter.patch('/overlays/:type', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const type = String(req.params.type) as OverlayTypeValue
  if (!OVERLAY_TYPES.includes(type)) throw ApiError.badRequest('Invalid overlay type.')
  const input = overlayConfigSchema.parse(req.body)
  const config = await prisma.overlayConfig.upsert({
    where: { creatorId_type: { creatorId, type } },
    create: {
      creatorId,
      type,
      name: type.replaceAll('_', ' '),
      ...input,
      theme: (input.theme ?? {}) as object,
      colors: (input.colors ?? {}) as object,
      sound: input.sound || null,
    },
    update: {
      ...input,
      ...(input.theme !== undefined ? { theme: input.theme as object } : {}),
      ...(input.colors !== undefined ? { colors: input.colors as object } : {}),
      ...(input.sound !== undefined ? { sound: input.sound || null } : {}),
    },
  })
  emitCreatorEvent(creatorId, req.auth!.userId, 'overlay:config', {
    type: config.type,
    durationSec: config.durationSec,
    animation: config.animation,
    theme: config.theme,
    font: config.font,
    colors: config.colors,
    alignment: config.alignment,
  })
  res.json({ data: { message: 'Overlay settings saved.', config } })
})

creatorContentRouter.post('/overlays/:type/regenerate', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const type = String(req.params.type) as OverlayTypeValue
  if (!OVERLAY_TYPES.includes(type)) throw ApiError.badRequest('Invalid overlay type.')
  const token = randomToken(24)
  await prisma.$transaction([
    prisma.overlayToken.updateMany({ where: { creatorId, type }, data: { isActive: false } }),
    prisma.overlayToken.create({ data: { creatorId, type, token } }),
  ])
  res.json({ data: { token, url: overlayUrl(type, token), message: 'Overlay token regenerated. Update the old URL in OBS.' } })
})

creatorContentRouter.post('/overlays/:type/reset', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const type = String(req.params.type) as OverlayTypeValue
  if (!OVERLAY_TYPES.includes(type)) throw ApiError.badRequest('Invalid overlay type.')
  await prisma.overlayConfig.updateMany({
    where: { creatorId, type },
    data: {
      theme: { accent: '#F4F4F2', secondary: '#8B8B8B', background: 'rgba(11,11,11,0.88)', text: '#F5F5F3' },
      colors: { accent: '#F4F4F2', text: '#F5F5F3' },
      font: 'Plus Jakarta Sans',
      animation: 'slide-up',
      alignment: 'center',
      isEnabled: true,
    },
  })
  res.json({ data: { message: 'Overlay reset to default.' } })
})

creatorContentRouter.post('/overlays/:type/test', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const userId = req.auth!.userId
  const type = String(req.params.type) as OverlayTypeValue
  if (!OVERLAY_TYPES.includes(type)) throw ApiError.badRequest('Invalid overlay type.', 'INVALID_OVERLAY')
  const token = await prisma.overlayToken.findFirst({ where: { creatorId, type, isActive: true }, select: { token: true } })
  const creator = await prisma.creatorProfile.findUnique({ where: { id: creatorId }, select: { displayName: true } })

  const testDonation = {
    donationId: 'test-' + Date.now(),
    reference: 'TEST-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    donorName: 'Test Supporter',
    amountIdr: 50000,
    originalAmount: 50000,
    originalCurrency: 'IDR',
    message: 'This is a test donation alert.',
    isAnonymous: false,
    level: 'Gold',
    media: null,
    unlocked: [],
    goal: null,
    createdAt: new Date().toISOString(),
  }
  const testGoal = { id: 'test-goal', title: 'Test Goal', targetAmount: 1000000, currentAmount: 680000, progress: 68 }
  const testAchievement = { achievements: [{ name: 'First Support', description: 'Sent your first support.', icon: 'sparkles', color: '#F4F4F2' }], donorName: 'Test Supporter' }

  if (type === 'ACHIEVEMENT') {
    emitCreatorEvent(creatorId, userId, 'achievement:unlocked', testAchievement)
  } else if (type === 'GOAL' || type === 'CHALLENGE' || type === 'LEADERBOARD') {
    emitCreatorEvent(creatorId, userId, 'goal:updated', testGoal)
    emitCreatorEvent(creatorId, userId, 'donation:new', testDonation)
  } else {
    emitCreatorEvent(creatorId, userId, 'donation:new', testDonation)
  }
  void token
  void creator

  res.json({ data: { ok: true, message: 'Test alert sent.' } })
})

// ---------------------------------------------------------------- connected accounts & now playing
creatorContentRouter.get('/connected-accounts', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const accounts = await prisma.connectedAccount.findMany({
    where: { creatorId },
    select: {
      id: true,
      provider: true,
      displayName: true,
      avatarUrl: true,
      isActive: true,
      updatedAt: true,
    },
  })
  res.json({ data: { accounts } })
})

creatorContentRouter.get('/connected-accounts/:provider/start', async (req, res) => {
  const provider = String(req.params.provider).toUpperCase()
  const state = Buffer.from(JSON.stringify({ creatorId: req.auth!.creatorProfileId!, provider, t: Date.now() })).toString('base64url')
  const app = (await import('../config.js')).env

  if (provider === 'SPOTIFY') {
    if (!app.SPOTIFY_CLIENT_ID) throw ApiError.badRequest('Spotify is not configured. Add SPOTIFY_CLIENT_ID/SECRET in .env.')
    const redirect = app.SPOTIFY_REDIRECT_URI || `${app.API_URL}/api/creator/connect/spotify/callback`
    const url = new URL('https://accounts.spotify.com/authorize')
    url.searchParams.set('client_id', app.SPOTIFY_CLIENT_ID)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('redirect_uri', redirect)
    url.searchParams.set('scope', 'user-read-currently-playing user-read-playback-state user-read-email')
    url.searchParams.set('state', state)
    res.json({ data: { url: url.toString() } })
    return
  }

  if (provider === 'YOUTUBE') {
    if (!app.GOOGLE_CLIENT_ID) throw ApiError.badRequest('YouTube/Google is not configured. Add GOOGLE_CLIENT_ID/SECRET in .env.')
    const redirect = app.GOOGLE_REDIRECT_URI || `${app.API_URL}/api/creator/connect/youtube/callback`
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.searchParams.set('client_id', app.GOOGLE_CLIENT_ID)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('redirect_uri', redirect)
    url.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/userinfo.profile')
    url.searchParams.set('access_type', 'offline')
    url.searchParams.set('prompt', 'consent')
    url.searchParams.set('state', state)
    res.json({ data: { url: url.toString() } })
    return
  }

  if (provider === 'TIKTOK') {
    if (!app.TIKTOK_CLIENT_KEY) throw ApiError.badRequest('TikTok is not configured. Add TIKTOK_CLIENT_KEY/SECRET in .env.')
    const redirect = app.TIKTOK_REDIRECT_URI || `${app.API_URL}/api/creator/connect/tiktok/callback`
    const url = new URL('https://www.tiktok.com/v2/auth/authorize/')
    url.searchParams.set('client_key', app.TIKTOK_CLIENT_KEY)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('redirect_uri', redirect)
    url.searchParams.set('scope', 'user.info.basic')
    url.searchParams.set('state', state)
    res.json({ data: { url: url.toString() } })
    return
  }

  throw ApiError.badRequest('This provider does not support OAuth login yet. Use manual link.')
})

creatorContentRouter.post('/connected-accounts/:provider/connect', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const provider = String(req.params.provider).toUpperCase()
  if (!['SPOTIFY', 'YOUTUBE', 'TIKTOK', 'TWITCH', 'KICK'].includes(provider)) {
    throw ApiError.badRequest('Invalid provider.')
  }
  const { code, profileUrl, displayName } = (req.body || {}) as { code?: string; profileUrl?: string; displayName?: string }

  const safeName = (displayName && String(displayName).trim().slice(0, 80)) || (profileUrl ? String(profileUrl).trim().slice(0, 80) : `${provider.charAt(0) + provider.slice(1).toLowerCase()} account`)
  const account = await prisma.connectedAccount.upsert({
    where: { creatorId_provider: { creatorId, provider: provider as any } },
    create: {
      creatorId,
      provider: provider as any,
      providerUserId: code ? 'oauth-' + provider.toLowerCase() : (profileUrl ? String(profileUrl).slice(0, 180) : 'manual-' + Date.now()),
      displayName: safeName,
      avatarUrl: null,
      accessToken: code ? 'pending-exchange' : null,
      refreshToken: null,
      scopes: null,
      metadata: profileUrl ? { profileUrl } : (code ? { codeReceived: true } : undefined),
      isActive: true,
    },
    update: {
      displayName: safeName,
      isActive: true,
      metadata: profileUrl ? { profileUrl } : undefined,
      updatedAt: new Date(),
    },
  })

  res.json({
    data: {
      account: {
        id: account.id,
        provider: account.provider,
        displayName: account.displayName,
        avatarUrl: account.avatarUrl,
        isActive: account.isActive,
      },
      message: code ? `${provider} connected. Token exchange will complete when OAuth callback is configured.` : `${provider} connected.`,
    },
  })
})

creatorContentRouter.delete('/connected-accounts/:provider', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const provider = String(req.params.provider).toUpperCase()
  await prisma.connectedAccount.deleteMany({
    where: { creatorId, provider: provider as any },
  })
  res.json({ data: { message: `${provider} disconnected.` } })
})

creatorContentRouter.get('/spotify/now-playing', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const account = await prisma.connectedAccount.findUnique({
    where: { creatorId_provider: { creatorId, provider: 'SPOTIFY' } },
  })
  if (!account || !account.isActive) {
    res.json({ data: { isPlaying: false, track: null } })
    return
  }
  // Return simulated currently playing track or stored state
  res.json({
    data: {
      isPlaying: true,
      track: {
        title: 'Midnight Drive (Lo-Fi Beats)',
        artist: 'DONET Radio',
        albumArt: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=80',
        url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
      },
    },
  })
})

// ---------------------------------------------------------------- webhooks
creatorContentRouter.get('/webhooks', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { creatorId },
    orderBy: { createdAt: 'desc' },
    include: {
      deliveries: {
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { deliveries: { orderBy: { createdAt: 'desc' }, take: 1 } },
      },
    },
  })
  res.json({
    data: {
      events: WEBHOOK_EVENTS,
      endpoints: endpoints.map((endpoint) => ({
        id: endpoint.id,
        url: endpoint.url,
        description: endpoint.description,
        secret: endpoint.secret,
        events: endpoint.events,
        isActive: endpoint.isActive,
        failureCount: endpoint.failureCount,
        lastDeliveryAt: endpoint.lastDeliveryAt,
        createdAt: endpoint.createdAt,
        recentEvents: endpoint.deliveries.map((event) => ({
          id: event.id,
          type: event.eventType,
          status: event.status,
          attempts: event.attempts,
          createdAt: event.createdAt,
          deliveredAt: event.deliveredAt,
          lastDelivery: event.deliveries[0]
            ? {
                responseStatus: event.deliveries[0].responseStatus,
                success: event.deliveries[0].success,
                durationMs: event.deliveries[0].durationMs,
              }
            : null,
        })),
      })),
      documentation: {
        signature:
          'Header X-Donet-Signature: t=<timestamp>,v1=<hex HMAC-SHA256(`${timestamp}.${rawBody}`, secret)>',
        retries: 'Up to 5 attempts with exponential backoff. Respond 2xx within 10 seconds.',
      },
    },
  })
})

creatorContentRouter.post('/webhooks', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = webhookEndpointSchema.parse(req.body)
  const invalid = input.events.filter((event) => !(WEBHOOK_EVENTS as readonly string[]).includes(event))
  if (invalid.length) throw ApiError.badRequest(`Event tidak dikenal: ${invalid.join(', ')}`)
  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      creatorId,
      url: input.url,
      description: input.description || null,
      secret: `whsec_${randomHex(32)}`,
      events: input.events,
      isActive: input.isActive,
    },
  })
  res.status(201).json({ data: { endpoint: { id: endpoint.id, secret: endpoint.secret }, message: 'Webhook endpoint dibuat.' } })
})

creatorContentRouter.patch('/webhooks/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = webhookEndpointSchema.partial().parse(req.body)
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, creatorId } })
  if (!endpoint) throw ApiError.notFound('Webhook endpoint tidak ditemukan')
  if (input.events) {
    const invalid = input.events.filter((event) => !(WEBHOOK_EVENTS as readonly string[]).includes(event))
    if (invalid.length) throw ApiError.badRequest(`Event tidak dikenal: ${invalid.join(', ')}`)
  }
  const updated = await prisma.webhookEndpoint.update({
    where: { id: endpoint.id },
    data: {
      ...(input.url ? { url: input.url } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.events ? { events: input.events } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  })
  res.json({ data: { endpoint: { id: updated.id, isActive: updated.isActive }, message: 'Webhook diperbarui.' } })
})

creatorContentRouter.post('/webhooks/:id/rotate-secret', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, creatorId } })
  if (!endpoint) throw ApiError.notFound('Webhook endpoint tidak ditemukan')
  const secret = `whsec_${randomHex(32)}`
  await prisma.webhookEndpoint.update({ where: { id: endpoint.id }, data: { secret } })
  res.json({ data: { secret, message: 'Signing secret dirotasi. Perbarui verifikasi di server kamu.' } })
})

creatorContentRouter.delete('/webhooks/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, creatorId } })
  if (!endpoint) throw ApiError.notFound('Webhook endpoint tidak ditemukan')
  await prisma.webhookEndpoint.delete({ where: { id: endpoint.id } })
  res.json({ data: { message: 'Webhook endpoint dihapus.' } })
})

creatorContentRouter.post('/webhooks/:id/test', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, creatorId } })
  if (!endpoint) throw ApiError.notFound('Webhook endpoint tidak ditemukan')
  const event = await queueTestWebhook(endpoint.id)
  res.json({ data: { eventId: event.id, message: 'Test webhook queued. Check delivery history.' } })
})

creatorContentRouter.get('/webhooks/:id/deliveries', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id: req.params.id, creatorId } })
  if (!endpoint) throw ApiError.notFound('Webhook endpoint tidak ditemukan')
  const events = await prisma.webhookEvent.findMany({
    where: { endpointId: endpoint.id },
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: { deliveries: { orderBy: { createdAt: 'desc' } } },
  })
  res.json({
    data: {
      events: events.map((event) => ({
        id: event.id,
        type: event.eventType,
        status: event.status,
        attempts: event.attempts,
        createdAt: event.createdAt,
        deliveredAt: event.deliveredAt,
        deliveries: event.deliveries.map((delivery) => ({
          id: delivery.id,
          attempt: delivery.attempt,
          responseStatus: delivery.responseStatus,
          responseBody: delivery.responseBody?.slice(0, 500),
          durationMs: delivery.durationMs,
          success: delivery.success,
          createdAt: delivery.createdAt,
        })),
      })),
    },
  })
})

// ---------------------------------------------------------------- polls
creatorContentRouter.get('/polls', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const polls = await prisma.poll.findMany({
    where: { creatorId },
    orderBy: { createdAt: 'desc' },
    include: {
      options: {
        orderBy: { position: 'asc' },
        include: { votes: { where: { donation: { status: 'PAID' } }, select: { id: true } } },
      },
    },
  })
  res.json({
    data: {
      polls: polls.map((poll) => ({
        id: poll.id,
        question: poll.question,
        status: poll.status,
        minDonation: num(poll.minDonation),
        endsAt: poll.endsAt,
        createdAt: poll.createdAt,
        totalVotes: poll.options.reduce((sum, option) => sum + option.votes.length, 0),
        options: poll.options.map((option) => ({
          id: option.id,
          label: option.label,
          votes: option.votes.length,
        })),
      })),
    },
  })
})

creatorContentRouter.post('/polls', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = pollSchema.parse(req.body)
  const poll = await prisma.poll.create({
    data: {
      creatorId,
      question: input.question,
      status: input.status,
      minDonation: input.minDonation,
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      options: {
        create: input.options.map((label, index) => ({ label, position: index + 1 })),
      },
    },
  })
  res.status(201).json({ data: { poll: { id: poll.id }, message: 'Polling dibuat.' } })
})

creatorContentRouter.patch('/polls/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = z.object({ status: z.enum(['DRAFT', 'ACTIVE', 'CLOSED']).optional(), minDonation: z.coerce.number().min(0).optional() }).parse(req.body)
  const poll = await prisma.poll.findFirst({ where: { id: req.params.id, creatorId } })
  if (!poll) throw ApiError.notFound('Polling tidak ditemukan')
  await prisma.poll.update({
    where: { id: poll.id },
    data: {
      ...(input.status ? { status: input.status } : {}),
      ...(input.minDonation !== undefined ? { minDonation: input.minDonation } : {}),
    },
  })
  res.json({ data: { message: 'Polling diperbarui.' } })
})

creatorContentRouter.delete('/polls/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const poll = await prisma.poll.findFirst({ where: { id: req.params.id, creatorId } })
  if (!poll) throw ApiError.notFound('Polling tidak ditemukan')
  await prisma.poll.delete({ where: { id: poll.id } })
  res.json({ data: { message: 'Polling dihapus.' } })
})

// ---------------------------------------------------------------- challenges & actions
creatorContentRouter.get('/challenges', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const challenges = await prisma.communityChallenge.findMany({
    where: { creatorId },
    orderBy: { createdAt: 'desc' },
  })
  res.json({
    data: {
      challenges: challenges.map((challenge) => ({
        id: challenge.id,
        title: challenge.title,
        description: challenge.description,
        targetAmount: num(challenge.targetAmount),
        currentAmount: num(challenge.currentAmount),
        rewardDescription: challenge.rewardDescription,
        startsAt: challenge.startsAt,
        endsAt: challenge.endsAt,
        status: challenge.status,
      })),
    },
  })
})

creatorContentRouter.post('/challenges', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = challengeSchema.parse(req.body)
  const startsAt = new Date(input.startsAt)
  const endsAt = new Date(input.endsAt)
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw ApiError.badRequest('Tanggal challenge tidak valid.')
  if (startsAt >= endsAt) throw ApiError.badRequest('Tanggal mulai harus sebelum tanggal selesai.')
  const challenge = await prisma.communityChallenge.create({
    data: {
      creatorId,
      title: input.title,
      description: input.description || null,
      targetAmount: input.targetAmount,
      rewardDescription: input.rewardDescription || null,
      startsAt,
      endsAt,
      status: 'ACTIVE',
    },
  })
  res.status(201).json({ data: { challenge: { id: challenge.id }, message: 'Community challenge dibuat.' } })
})

creatorContentRouter.patch('/challenges/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = z.object({ status: z.enum(['ACTIVE', 'COMPLETED', 'CANCELLED']).optional() }).parse(req.body)
  const challenge = await prisma.communityChallenge.findFirst({ where: { id: req.params.id, creatorId } })
  if (!challenge) throw ApiError.notFound('Challenge tidak ditemukan')
  await prisma.communityChallenge.update({ where: { id: challenge.id }, data: { ...(input.status ? { status: input.status } : {}) } })
  res.json({ data: { message: 'Challenge diperbarui.' } })
})

creatorContentRouter.delete('/challenges/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const challenge = await prisma.communityChallenge.findFirst({ where: { id: req.params.id, creatorId } })
  if (!challenge) throw ApiError.notFound('Challenge tidak ditemukan')
  await prisma.communityChallenge.update({ where: { id: challenge.id }, data: { status: 'CANCELLED' } })
  res.json({ data: { message: 'Challenge dibatalkan.' } })
})

creatorContentRouter.get('/actions', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const actions = await prisma.interactiveAction.findMany({ where: { creatorId }, orderBy: { minAmount: 'asc' } })
  res.json({
    data: {
      actions: actions.map((action) => ({
        id: action.id,
        name: action.name,
        type: action.type,
        minAmount: num(action.minAmount),
        config: action.config,
        maxUsesPerStream: action.maxUsesPerStream,
        cooldownSec: action.cooldownSec,
        isActive: action.isActive,
      })),
    },
  })
})

creatorContentRouter.post('/actions', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = actionSchema.parse(req.body)
  const action = await prisma.interactiveAction.create({
    data: {
      creatorId,
      name: input.name,
      type: input.type,
      minAmount: input.minAmount,
      config: (input.config ?? {}) as object,
      maxUsesPerStream: input.maxUsesPerStream,
      cooldownSec: input.cooldownSec,
      isActive: input.isActive,
    },
  })
  res.status(201).json({ data: { action: { id: action.id }, message: 'Interactive action dibuat.' } })
})

creatorContentRouter.patch('/actions/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = actionSchema.partial().parse(req.body)
  const action = await prisma.interactiveAction.findFirst({ where: { id: req.params.id, creatorId } })
  if (!action) throw ApiError.notFound('Action tidak ditemukan')
  await prisma.interactiveAction.update({
    where: { id: action.id },
    data: {
      ...(input.name ? { name: input.name } : {}),
      ...(input.type ? { type: input.type } : {}),
      ...(input.minAmount !== undefined ? { minAmount: input.minAmount } : {}),
      ...(input.config !== undefined ? { config: input.config as object } : {}),
      ...(input.maxUsesPerStream !== undefined ? { maxUsesPerStream: input.maxUsesPerStream } : {}),
      ...(input.cooldownSec !== undefined ? { cooldownSec: input.cooldownSec } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  })
  res.json({ data: { message: 'Action diperbarui.' } })
})

creatorContentRouter.delete('/actions/:id', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const action = await prisma.interactiveAction.findFirst({ where: { id: req.params.id, creatorId } })
  if (!action) throw ApiError.notFound('Action tidak ditemukan')
  await prisma.interactiveAction.delete({ where: { id: action.id } })
  res.json({ data: { message: 'Action dihapus.' } })
})

// ---------------------------------------------------------------- stream recap
creatorContentRouter.get('/recaps', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const recaps = await prisma.streamRecap.findMany({ where: { creatorId }, orderBy: { endedAt: 'desc' }, take: 20 })
  res.json({ data: { recaps } })
})

creatorContentRouter.post('/recaps', async (req, res) => {
  const creatorId = req.auth!.creatorProfileId!
  const input = z.object({ title: z.string().min(2).max(180), startedAt: z.string(), endedAt: z.string() }).parse(req.body)
  const startedAt = new Date(input.startedAt)
  const endedAt = new Date(input.endedAt)
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(endedAt.getTime()) || startedAt >= endedAt) {
    throw ApiError.badRequest('Rentang stream tidak valid.')
  }
  const [agg, supporters, topDonation, achievementCount, mediaPlayed, goals] = await Promise.all([
    prisma.donation.aggregate({ where: { creatorId, status: 'PAID', paidAt: { gte: startedAt, lte: endedAt } }, _sum: { amountIdr: true }, _count: { _all: true } }),
    prisma.donation.groupBy({ by: ['supporterId'], where: { creatorId, status: 'PAID', paidAt: { gte: startedAt, lte: endedAt }, supporterId: { not: null } }, _count: { _all: true } }),
    prisma.donation.findFirst({
      where: { creatorId, status: 'PAID', paidAt: { gte: startedAt, lte: endedAt } },
      orderBy: { amountIdr: 'desc' },
      include: { supporter: { select: { displayName: true, isAnonymous: true } } },
    }),
    prisma.userAchievement.count({ where: { achievement: { creatorId }, unlockedAt: { gte: startedAt, lte: endedAt } } }),
    prisma.mediaHistory.count({ where: { mediaRequest: { creatorId }, playedAt: { gte: startedAt, lte: endedAt } } }),
    prisma.donationGoal.findMany({
      where: { creatorId },
      select: { title: true, currentAmount: true, targetAmount: true, status: true },
    }),
  ])
  const stats = {
    totalDonations: num(agg._sum.amountIdr),
    donationCount: agg._count._all,
    supporterCount: supporters.length,
    topDonation: topDonation
      ? {
          amount: num(topDonation.amountIdr),
          donorName: topDonation.isAnonymous ? 'Anonim' : topDonation.supporter?.displayName ?? topDonation.donorName,
        }
      : null,
    achievementsUnlocked: achievementCount,
    mediaPlayed,
    goals: goals.map((goal) => ({
      title: goal.title,
      currentAmount: num(goal.currentAmount),
      targetAmount: num(goal.targetAmount),
      status: goal.status,
    })),
  }
  const recap = await prisma.streamRecap.create({
    data: { creatorId, title: input.title, startedAt, endedAt, stats },
  })
  res.status(201).json({ data: { recap, message: 'Stream recap dibuat.' } })
})
