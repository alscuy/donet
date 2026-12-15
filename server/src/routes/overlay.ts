import { Router } from 'express'
import { prisma } from '../db'
import { env } from '../config'
import { ApiError } from '../lib/errors'
import { creatorPublic, donationSummary, num } from '../lib/serialize'

export const overlayRouter = Router()

overlayRouter.get('/:token', async (req, res) => {
  const token = String(req.params.token)
  const overlay = await prisma.overlayToken.findUnique({
    where: { token },
    include: {
      creator: {
        include: {
          settings: { select: { accentColor: true } },
          user: { select: { isSuspended: true } },
        },
      },
    },
  })
  if (!overlay || !overlay.isActive || overlay.creator.user.isSuspended) {
    throw ApiError.notFound('Token overlay tidak valid', 'OVERLAY_NOT_FOUND')
  }
  await prisma.overlayToken.update({ where: { id: overlay.id }, data: { lastUsedAt: new Date() } })
  const creatorId = overlay.creatorId
  const [config, goals, recentDonations, topSupporters, achievements, challenge, queue, playlist] = await Promise.all([
    prisma.overlayConfig.findUnique({ where: { creatorId_type: { creatorId, type: overlay.type } } }),
    prisma.donationGoal.findMany({
      where: { creatorId, status: 'ACTIVE', isActive: true },
      orderBy: { createdAt: 'desc' },
      take: 3,
      include: { milestones: { orderBy: { percentage: 'asc' } } },
    }),
    prisma.donation.findMany({
      where: { creatorId, status: 'PAID' },
      orderBy: { paidAt: 'desc' },
      take: 10,
      include: { message: true, supporter: { include: { level: true } } },
    }),
    prisma.supporter.findMany({
      where: { creatorId, donationCount: { gt: 0 }, showOnLeaderboard: true, isAnonymous: false },
      orderBy: { totalAmount: 'desc' },
      take: 10,
      include: { level: true },
    }),
    prisma.userAchievement.findMany({
      where: { achievement: { creatorId } },
      orderBy: { unlockedAt: 'desc' },
      take: 5,
      include: {
        achievement: { select: { name: true, icon: true, color: true, description: true } },
        supporter: { select: { displayName: true, isAnonymous: true } },
      },
    }),
    prisma.communityChallenge.findFirst({
      where: { creatorId, status: 'ACTIVE', endsAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.mediaQueue.findMany({
      where: { creatorId, status: { in: ['QUEUED', 'PLAYING', 'PAUSED'] } },
      orderBy: [{ position: 'asc' }],
      take: 12,
      include: { mediaRequest: true },
    }),
    prisma.playlist.findFirst({
      where: { creatorId, isDefault: true },
      include: { items: { orderBy: { position: 'asc' }, take: 12, include: { mediaRequest: true } } },
    }),
  ])
  res.json({
    data: {
      type: overlay.type,
      config: {
        name: config?.name ?? overlay.type.replaceAll('_', ' '),
        theme: config?.theme ?? { accent: overlay.creator.settings?.accentColor ?? '#F4F4F2', text: '#F5F5F3' },
        colors: config?.colors ?? { accent: overlay.creator.settings?.accentColor ?? '#F4F4F2', text: '#F5F5F3' },
        font: config?.font ?? 'Plus Jakarta Sans',
        animation: config?.animation ?? 'slide-up',
        sound: config?.sound ?? null,
        durationSec: config?.durationSec ?? 8,
        width: config?.width ?? 800,
        height: config?.height ?? 300,
        alignment: config?.alignment ?? 'center',
        isEnabled: config?.isEnabled ?? true,
      },
      creator: {
        username: overlay.creator.username,
        displayName: overlay.creator.displayName,
        avatarUrl: overlay.creator.avatarUrl,
        accentColor: overlay.creator.settings?.accentColor ?? '#F4F4F2',
      },
      goals: goals.map((goal) => ({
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
      recentDonations: recentDonations.map((donation) => donationSummary(donation, { publicView: true })),
      topSupporters: topSupporters.map((supporter, index) => ({
        rank: index + 1,
        displayName: supporter.isAnonymous ? 'Anonymous' : supporter.displayName,
        totalAmount: num(supporter.totalAmount),
        donationCount: supporter.donationCount,
        level: supporter.level ? { name: supporter.level.name, color: supporter.level.color } : null,
      })),
      achievements: achievements.map((unlock) => ({
        name: unlock.achievement.name,
        description: unlock.achievement.description,
        icon: unlock.achievement.icon,
        color: unlock.achievement.color,
        supporter: unlock.supporter.isAnonymous ? 'Anonim' : unlock.supporter.displayName,
        unlockedAt: unlock.unlockedAt,
      })),
      challenge: challenge
        ? {
            id: challenge.id,
            title: challenge.title,
            description: challenge.description,
            currentAmount: num(challenge.currentAmount),
            targetAmount: num(challenge.targetAmount),
            rewardDescription: challenge.rewardDescription,
            endsAt: challenge.endsAt,
          }
        : null,
      queue: queue.map((item) => ({
        id: item.id,
        status: item.status,
        position: item.position,
        media: {
          id: item.mediaRequest.id,
          provider: item.mediaRequest.provider,
          kind: item.mediaRequest.kind,
          title: item.mediaRequest.title,
          thumbnailUrl: item.mediaRequest.thumbnailUrl,
          url: item.mediaRequest.url,
          videoId: item.mediaRequest.videoId,
          durationSec: item.mediaRequest.durationSec,
          message: item.mediaRequest.message,
          mimeType: item.mediaRequest.mimeType,
          embedUrl:
            item.mediaRequest.provider === 'YOUTUBE' && item.mediaRequest.videoId
              ? `https://www.youtube.com/embed/${item.mediaRequest.videoId}?autoplay=1&controls=0&rel=0`
              : item.mediaRequest.provider === 'TIKTOK' && item.mediaRequest.videoId
                ? `https://www.tiktok.com/embed/v2/${item.mediaRequest.videoId}?autoplay=1`
                : item.mediaRequest.url,
        },
      })),
      playlist: playlist
        ? {
            shuffle: playlist.shuffle,
            autoNext: playlist.autoNext,
            items: playlist.items.map((item) => ({
              id: item.id,
              position: item.position,
              media: item.mediaRequest
                ? {
                    title: item.mediaRequest.title,
                    thumbnailUrl: item.mediaRequest.thumbnailUrl,
                    provider: item.mediaRequest.provider,
                  }
                : null,
            })),
          }
        : null,
      urls: {
        donationPage: `${env.APP_URL}/@${overlay.creator.username}`,
        overlayBase: `${env.API_URL}/api/overlay`,
      },
    },
  })
})
