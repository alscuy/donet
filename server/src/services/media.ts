import type { MediaProvider, Prisma } from '@prisma/client'
import { prisma } from '../db'
import { ApiError } from '../lib/errors'

type Tx = Prisma.TransactionClient

export type ParsedMedia = {
  provider: MediaProvider
  url: string
  videoId: string | null
  title: string | null
  thumbnailUrl: string | null
}

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']
const TIKTOK_HOSTS = ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com']

export function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase()
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    return url.pathname.split('/').filter(Boolean)[0] ?? null
  }
  if (url.pathname === '/watch') return url.searchParams.get('v')
  const parts = url.pathname.split('/').filter(Boolean)
  if (['shorts', 'embed', 'live', 'v'].includes(parts[0] ?? '') && parts[1]) return parts[1]
  return null
}

export function parseMediaUrl(rawUrl: string): ParsedMedia {
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    throw ApiError.badRequest('URL media tidak valid', 'INVALID_MEDIA_URL')
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw ApiError.badRequest('URL media tidak valid', 'INVALID_MEDIA_URL')
  const host = url.hostname.toLowerCase()
  if (YOUTUBE_HOSTS.includes(host)) {
    const videoId = extractYouTubeId(url)
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      throw ApiError.badRequest('URL YouTube tidak dikenali. Gunakan video, Shorts, atau link youtu.be.', 'INVALID_YOUTUBE_URL')
    }
    return {
      provider: 'YOUTUBE',
      url: `https://www.youtube.com/watch?v=${videoId}`,
      videoId,
      title: null,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    }
  }
  if (TIKTOK_HOSTS.includes(host)) {
    const match = url.pathname.match(/\/video\/(\d+)/)
    return {
      provider: 'TIKTOK',
      url: url.toString(),
      videoId: match?.[1] ?? null,
      title: null,
      thumbnailUrl: null,
    }
  }
  throw ApiError.badRequest('Platform media belum didukung. Gunakan YouTube, YouTube Shorts, atau TikTok.', 'UNSUPPORTED_MEDIA')
}

export async function enrichYoutubeMetadata(media: ParsedMedia): Promise<ParsedMedia> {
  if (media.provider !== 'YOUTUBE') return media
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(media.url)}&format=json`,
      { signal: AbortSignal.timeout(5000) },
    )
    if (!response.ok) return media
    const data = (await response.json()) as { title?: string; thumbnail_url?: string }
    return { ...media, title: data.title ?? null, thumbnailUrl: data.thumbnail_url ?? media.thumbnailUrl }
  } catch {
    return media
  }
}

export function isProviderEnabled(enabledProviders: unknown, provider: MediaProvider) {
  if (!enabledProviders) return provider === 'YOUTUBE' || provider === 'TIKTOK'
  if (Array.isArray(enabledProviders)) return (enabledProviders as string[]).includes(provider)
  return true
}

export async function enqueueApprovedMedia(tx: Tx, creatorId: string, mediaRequestId: string) {
  const existing = await tx.mediaQueue.findUnique({ where: { mediaRequestId } })
  if (existing) return existing
  const lastQueue = await tx.mediaQueue.aggregate({ where: { creatorId }, _max: { position: true } })
  const queue = await tx.mediaQueue.create({
    data: {
      creatorId,
      mediaRequestId,
      position: (lastQueue._max.position ?? 0) + 1,
      status: 'QUEUED',
    },
  })
  let playlist = await tx.playlist.findFirst({ where: { creatorId, isDefault: true } })
  if (!playlist) {
    playlist = await tx.playlist.create({ data: { creatorId, name: 'Live Queue', isDefault: true, autoNext: true } })
  }
  const lastItem = await tx.playlistItem.aggregate({ where: { playlistId: playlist.id }, _max: { position: true } })
  await tx.playlistItem.create({
    data: {
      playlistId: playlist.id,
      mediaRequestId,
      position: (lastItem._max.position ?? 0) + 1,
    },
  })
  return queue
}

export async function getMediaQueue(creatorId: string) {
  const queue = await prisma.mediaQueue.findMany({
    where: { creatorId, status: { in: ['QUEUED', 'PLAYING', 'PAUSED'] } },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    include: { mediaRequest: true },
  })
  const playing = queue.find((item) => item.status === 'PLAYING' || item.status === 'PAUSED') ?? null
  const upcoming = queue.filter((item) => item.status === 'QUEUED')
  return { playing, upcoming, all: queue }
}
