import type { MediaProvider, Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'

type Tx = Prisma.TransactionClient

export type ParsedMedia = {
  provider: MediaProvider
  url: string
  videoId: string | null
  title: string | null
  thumbnailUrl: string | null
  suspicious: boolean
}

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be']
const TIKTOK_HOSTS = ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com']
const SPOTIFY_HOSTS = ['open.spotify.com', 'spotify.com', 'play.spotify.com']

export function extractSpotify(url: URL): { kind: string; id: string } | null {
  const parts = url.pathname.split('/').filter(Boolean)
  // handle /embed/track/... and /track/...
  const offset = parts[0] === 'embed' ? 1 : 0
  const kind = parts[offset]
  const id = parts[offset + 1]?.split('?')[0]
  if (!kind || !id) return null
  if (!['track', 'album', 'playlist', 'episode', 'show'].includes(kind)) return null
  if (!/^[A-Za-z0-9]{6,40}$/.test(id)) return null
  return { kind, id }
}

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

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'rebrand.ly', 'shorturl.at', 'cutt.ly', 'ow.ly', 'is.gd', 'buff.ly']

export function parseMediaUrl(rawUrl: string): ParsedMedia {
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    throw ApiError.badRequest('Invalid media URL', 'INVALID_MEDIA_URL')
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw ApiError.badRequest('Invalid media URL', 'INVALID_MEDIA_URL')
  const host = url.hostname.toLowerCase()
  const isShortener = SHORTENERS.some((s) => host.includes(s) || url.pathname.includes(s))
  if (YOUTUBE_HOSTS.includes(host)) {
    const videoId = extractYouTubeId(url)
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      throw ApiError.badRequest('YouTube URL not recognized. Use a video, Shorts, or youtu.be link.', 'INVALID_YOUTUBE_URL')
    }
    return {
      provider: 'YOUTUBE',
      url: `https://www.youtube.com/watch?v=${videoId}`,
      videoId,
      title: null,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      suspicious: isShortener,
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
      suspicious: isShortener,
    }
  }
  if (SPOTIFY_HOSTS.includes(host)) {
    const parsed = extractSpotify(url)
    if (!parsed) {
      throw ApiError.badRequest('Spotify URL not recognized. Use a track, album, playlist, or episode link.', 'INVALID_SPOTIFY_URL')
    }
    return {
      provider: 'SPOTIFY' as MediaProvider,
      url: `https://open.spotify.com/${parsed.kind}/${parsed.id}`,
      videoId: parsed.id,
      title: null,
      thumbnailUrl: null,
      suspicious: isShortener,
    }
  }
  throw ApiError.badRequest('Media platform not supported. Use YouTube, YouTube Shorts, TikTok, or Spotify.', 'UNSUPPORTED_MEDIA')
}

export function spotifyEmbedUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim())
    const parsed = extractSpotify(url)
    if (!parsed) return null
    return `https://open.spotify.com/embed/${parsed.kind}/${parsed.id}?utm_source=generator&theme=0`
  } catch {
    return null
  }
}

export async function enrichYoutubeMetadata(media: ParsedMedia): Promise<ParsedMedia> {
  if (media.provider === 'YOUTUBE') {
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
  if ((media.provider as string) === 'SPOTIFY') {
    try {
      const response = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(media.url)}`,
        { signal: AbortSignal.timeout(5000) },
      )
      if (!response.ok) return media
      const data = (await response.json()) as { title?: string; thumbnail_url?: string }
      return { ...media, title: data.title ?? 'Spotify Track', thumbnailUrl: data.thumbnail_url ?? null }
    } catch {
      return media
    }
  }
  return media
}

export function isProviderEnabled(enabledProviders: unknown, provider: MediaProvider) {
  if (!enabledProviders) return provider === 'YOUTUBE' || provider === 'TIKTOK' || (provider as string) === 'SPOTIFY'
  if (Array.isArray(enabledProviders)) return (enabledProviders as string[]).includes(provider)
  return true
}

export async function enqueueApprovedMedia(tx: Tx, creatorId: string, mediaRequestId: string) {
  const existing = await tx.mediaQueue.findUnique({ where: { mediaRequestId } })
  if (existing) return existing
  const active = await tx.mediaQueue.findFirst({
    where: { creatorId, status: { in: ['PLAYING', 'PAUSED'] } },
    select: { id: true },
  })
  const lastQueue = await tx.mediaQueue.aggregate({ where: { creatorId }, _max: { position: true } })
  const queue = await tx.mediaQueue.create({
    data: {
      creatorId,
      mediaRequestId,
      position: (lastQueue._max.position ?? 0) + 1,
      status: active ? 'QUEUED' : 'PLAYING',
      startedAt: active ? null : new Date(),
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
