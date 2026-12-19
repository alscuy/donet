import { Router } from 'express'
import { prisma } from '../db.js'
import { env } from '../config.js'
import { ApiError } from '../lib/errors.js'
import { creatorPublic, donationSummary, num } from '../lib/serialize.js'
import { spotifyEmbedUrl } from '../services/media.js'
import { fetchTikTokLiveChat, fetchYouTubeLiveChat, type LiveChatMessage } from '../services/live-chat.js'

export const overlayRouter = Router()

overlayRouter.get('/:token', async (req, res) => {
  const token = String(req.params.token)
  const overlay = await prisma.overlayToken.findUnique({
    where: { token },
    include: {
      creator: {
        include: {
          settings: true,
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
  async function getSpotifyNowPlaying() {
    try {
      const acc = await prisma.connectedAccount.findUnique({ where: { creatorId_provider: { creatorId, provider: 'SPOTIFY' as any } } }) as any
      if (!acc || !acc.isActive || !acc.accessToken || acc.accessToken === 'pending-exchange' || acc.accessToken.startsWith('mock-')) return null
      let token = acc.accessToken as string
      // refresh if expired
      if (acc.tokenExpiresAt && new Date(acc.tokenExpiresAt).getTime() < Date.now() + 30000 && acc.refreshToken && env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET) {
        const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: acc.refreshToken })
        const r = await fetch('https://accounts.spotify.com/api/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(env.SPOTIFY_CLIENT_ID + ':' + env.SPOTIFY_CLIENT_SECRET).toString('base64') },
          body,
        })
        if (r.ok) {
          const j: any = await r.json()
          token = j.access_token
          await prisma.connectedAccount.update({ where: { id: acc.id }, data: { accessToken: token, tokenExpiresAt: j.expires_in ? new Date(Date.now() + j.expires_in * 1000) : null } })
        }
      }
      const r = await fetch('https://api.spotify.com/v1/me/player/currently-playing', { headers: { authorization: 'Bearer ' + token } })
      if (r.status === 204) return { isPlaying: false, track: null }
      if (!r.ok) return null
      const j: any = await r.json()
      const item = j?.item
      if (!item) return { isPlaying: Boolean(j?.is_playing), track: null }
      return {
        isPlaying: Boolean(j?.is_playing),
        track: {
          title: item.name ?? null,
          artist: Array.isArray(item.artists) ? item.artists.map((a: any) => a.name).join(', ') : null,
          albumArt: item.album?.images?.[0]?.url ?? null,
          url: item.external_urls?.spotify ?? null,
          progressMs: j?.progress_ms ?? null,
          durationMs: item.duration_ms ?? null,
        },
      }
    } catch {
      return null
    }
  }

  const creatorSettings = overlay.creator.settings
  const alertMinDonation = creatorSettings?.alertMinDonation ?? 0
  const mediaMaxItems = creatorSettings?.mediaMaxItems ?? 10
  const mediaMinDurationSec = creatorSettings?.mediaMinDurationSec ?? 10
  const mediaMaxDurationSec = creatorSettings?.mediaMaxDurationSec ?? 300
  const alertDurationRules = Array.isArray(creatorSettings?.alertDurationRules)
    ? (creatorSettings?.alertDurationRules as Array<{ minAmountIdr: number; durationSec: number }>)
    : []
  const mediaDurationRules = Array.isArray(creatorSettings?.mediaDurationRules)
    ? (creatorSettings?.mediaDurationRules as Array<{ minAmountIdr: number; durationSec: number }>)
    : []

  // Eksekusi berurutan untuk menghindari rebutan koneksi pool (connection_limit: 1 / Serverless)
  const config = await prisma.overlayConfig.findUnique({ where: { creatorId_type: { creatorId, type: overlay.type } } })
  const goals = await prisma.donationGoal.findMany({
    where: { creatorId, status: 'ACTIVE', isActive: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
    include: { milestones: { orderBy: { percentage: 'asc' } } },
  })
  const recentDonations = await prisma.donation.findMany({
    where: { creatorId, status: 'PAID' },
    orderBy: { paidAt: 'desc' },
    take: 15,
    include: { message: true, supporter: { include: { level: true } } },
  })
  const topSupporters = await prisma.supporter.findMany({
    where: { creatorId, donationCount: { gt: 0 }, showOnLeaderboard: true, isAnonymous: false },
    orderBy: { totalAmount: 'desc' },
    take: 10,
    include: { level: true },
  })
  const achievements = await prisma.userAchievement.findMany({
    where: { achievement: { creatorId } },
    orderBy: { unlockedAt: 'desc' },
    take: 5,
    include: {
      achievement: { select: { name: true, icon: true, color: true, description: true, imageUrl: true } },
      supporter: { select: { displayName: true, isAnonymous: true } },
    },
  })
  const challenge = await prisma.communityChallenge.findFirst({
    where: { creatorId, status: 'ACTIVE', endsAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  })
  const queue = await prisma.mediaQueue.findMany({
    where: { creatorId, status: { in: ['QUEUED', 'PLAYING', 'PAUSED'] } },
    orderBy: [{ position: 'asc' }],
    take: Math.max(1, Math.min(50, mediaMaxItems)),
    include: { mediaRequest: true },
  })
  const playlist = await prisma.playlist.findFirst({
    where: { creatorId, isDefault: true },
    include: { items: { orderBy: { position: 'asc' }, take: Math.max(1, Math.min(50, mediaMaxItems)), include: { mediaRequest: true } } },
  })
  const nowPlaying = await getSpotifyNowPlaying()
  const filteredAlertDonations = recentDonations.filter((donation) => num(donation.amountIdr) >= alertMinDonation)
  res.json({
    data: {
      type: overlay.type,
      config: {
        name: config?.name ?? overlay.type.replaceAll('_', ' '),
        theme: config?.theme ?? { accent: creatorSettings?.accentColor ?? '#F4F4F2', text: '#F5F5F3' },
        colors: config?.colors ?? { accent: creatorSettings?.accentColor ?? '#F4F4F2', text: '#F5F5F3' },
        font: config?.font ?? 'Plus Jakarta Sans',
        animation: config?.animation ?? 'slide-up',
        sound: config?.sound ?? null,
        durationSec: config?.durationSec ?? creatorSettings?.alertDurationSec ?? 8,
        width: config?.width ?? (overlay.type === 'LIVE_CHAT' ? 460 : 800),
        height: config?.height ?? (overlay.type === 'LIVE_CHAT' ? 560 : 300),
        alignment: config?.alignment ?? 'center',
        isEnabled: config?.isEnabled ?? true,
      },
      creator: {
        username: overlay.creator.username,
        displayName: overlay.creator.displayName,
        avatarUrl: overlay.creator.avatarUrl,
        accentColor: creatorSettings?.accentColor ?? '#F4F4F2',
      },
      rules: {
        alertMinDonation,
        alertDurationSec: config?.durationSec ?? creatorSettings?.alertDurationSec ?? 8,
        alertDurationRules,
        mediaMinDurationSec,
        mediaMaxDurationSec,
        mediaDurationRules,
        mediaDurationStepAmount: creatorSettings?.mediaDurationStepAmount ?? 25000,
        mediaDurationStepSec: creatorSettings?.mediaDurationStepSec ?? 10,
        mediaMaxItems,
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
      recentDonations: recentDonations.slice(0, 10).map((donation) => donationSummary(donation, { publicView: true })),
      alertDonations: filteredAlertDonations.slice(0, 10).map((donation) => donationSummary(donation, { publicView: true })),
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
        imageUrl: unlock.achievement.imageUrl,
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
          donationAmount: num(item.mediaRequest.donationAmount),
          isSuspicious: item.mediaRequest.isSuspicious,
          suspicionReason: item.mediaRequest.suspicionReason,
          embedUrl:
            item.mediaRequest.provider === 'YOUTUBE' && item.mediaRequest.videoId
              ? `https://www.youtube.com/embed/${item.mediaRequest.videoId}?autoplay=1&controls=0&rel=0`
              : item.mediaRequest.provider === 'TIKTOK' && item.mediaRequest.videoId
                ? `https://www.tiktok.com/embed/v2/${item.mediaRequest.videoId}?autoplay=1`
                : (item.mediaRequest.provider as string) === 'SPOTIFY'
                  ? spotifyEmbedUrl(item.mediaRequest.url) ?? item.mediaRequest.url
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
                    url: item.mediaRequest.url,
                    embedUrl: (item.mediaRequest.provider as string) === 'SPOTIFY' ? spotifyEmbedUrl(item.mediaRequest.url) : null,
                  }
                : null,
            })),
          }
        : null,
      nowPlaying,
      urls: {
        donationPage: `${env.APP_URL}/@${overlay.creator.username}`,
        overlayBase: `${env.API_URL}/api/overlay`,
      },
    },
  })
})

overlayRouter.post('/:token/media/:queueId/complete', async (req, res) => {
  const token = String(req.params.token)
  const queueId = String(req.params.queueId)
  const overlay = await prisma.overlayToken.findUnique({
    where: { token },
    include: { creator: { include: { user: { select: { isSuspended: true } } } } },
  })
  if (!overlay || !overlay.isActive || overlay.creator.user.isSuspended) {
    throw ApiError.notFound('Token overlay tidak valid', 'OVERLAY_NOT_FOUND')
  }
  const item = await prisma.mediaQueue.findFirst({ where: { id: queueId, creatorId: overlay.creatorId } })
  if (!item) {
    res.json({ data: { ok: true, skipped: true } })
    return
  }
  if (item.status === 'PLAYED' || item.status === 'SKIPPED') {
    res.json({ data: { ok: true } })
    return
  }
  const startedAt = item.startedAt ?? new Date()
  await prisma.$transaction([
    prisma.mediaQueue.update({ where: { id: item.id }, data: { status: 'PLAYED', endedAt: new Date() } }),
    prisma.mediaRequest.update({ where: { id: item.mediaRequestId }, data: { status: 'PLAYED', playedAt: new Date() } }),
    prisma.mediaHistory.create({
      data: {
        mediaRequestId: item.mediaRequestId,
        playedAt: startedAt,
        durationPlayed: Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000)),
        completed: true,
      },
    }),
  ])
  const next = await prisma.mediaQueue.findFirst({
    where: { creatorId: overlay.creatorId, status: 'QUEUED' },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  })
  if (next) {
    await prisma.mediaQueue.update({ where: { id: next.id }, data: { status: 'PLAYING', startedAt: new Date() } })
  }
  res.json({ data: { ok: true } })
})

overlayRouter.get('/:token/chat', async (req, res) => {
  const token = String(req.params.token)
  const overlay = await prisma.overlayToken.findUnique({
    where: { token },
    include: { creator: { include: { user: { select: { isSuspended: true } } } } },
  })
  if (!overlay || !overlay.isActive || overlay.creator.user.isSuspended) {
    throw ApiError.notFound('Token overlay tidak valid', 'OVERLAY_NOT_FOUND')
  }
  const config = await prisma.overlayConfig.findUnique({
    where: { creatorId_type: { creatorId: overlay.creatorId, type: 'LIVE_CHAT' } },
  })
  const theme = (config?.theme ?? {}) as Record<string, unknown>
  const youtubeLiveUrl = typeof theme.youtubeLiveUrl === 'string' ? theme.youtubeLiveUrl : ''
  const tiktokLiveUrl = typeof theme.tiktokLiveUrl === 'string' ? theme.tiktokLiveUrl : ''
  const includeDonations = theme.showDonationsInChat !== false

  const [yt, tt, recentDonations] = await Promise.all([
    fetchYouTubeLiveChat(youtubeLiveUrl),
    fetchTikTokLiveChat(tiktokLiveUrl),
    includeDonations
      ? prisma.donation.findMany({
          where: { creatorId: overlay.creatorId, status: 'PAID' },
          orderBy: { paidAt: 'desc' },
          take: 10,
          include: { message: true },
        })
      : Promise.resolve([]),
  ])

  const donationMessages: LiveChatMessage[] = recentDonations
    .map((d) => ({
      id: `donet_${d.id}`,
      platform: 'DONET',
      author: d.isAnonymous ? 'Anonim' : d.donorName,
      avatar: null,
      message: d.message?.content?.trim() || `Donasi Rp${num(d.amountIdr).toLocaleString('id-ID')}`,
      timestamp: (d.paidAt ?? d.createdAt).toISOString(),
      badge: `Rp${num(d.amountIdr).toLocaleString('id-ID')}`,
    }))

  const messages = [...yt.messages, ...tt.messages, ...donationMessages]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-45)

  res.json({
    data: {
      messages,
      sources: [yt.status, tt.status],
    },
  })
})
