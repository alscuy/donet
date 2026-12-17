import { extractYouTubeId } from './media.js'

export type LiveChatMessage = {
  id: string
  platform: 'YOUTUBE' | 'TIKTOK' | 'DONET'
  author: string
  avatar: string | null
  message: string
  timestamp: string
  badge?: string | null
}

export type StreamSourceStatus = {
  platform: 'YOUTUBE' | 'TIKTOK'
  configured: boolean
  live: boolean
  label: string
  detail?: string
}

type CacheEntry = {
  fetchedAt: number
  messages: LiveChatMessage[]
  status: StreamSourceStatus
  continuation?: string
  apiKey?: string
}

const cache = new Map<string, CacheEntry>()
const CACHE_TTL_MS = 3500

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function extractYouTubeUrlId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim())
    const direct = extractYouTubeId(url)
    if (direct) return direct
    // Support @handle/live URLs by returning null so we fetch the page directly
    return null
  } catch {
    return null
  }
}

function parseYouTubeActions(actions: unknown[]): LiveChatMessage[] {
  const out: LiveChatMessage[] = []
  for (const action of actions) {
    if (!action || typeof action !== 'object') continue
    const addAction = (action as Record<string, any>).addChatItemAction
    const item = addAction?.item
    const renderer =
      item?.liveChatTextMessageRenderer ??
      item?.liveChatPaidMessageRenderer ??
      item?.liveChatMembershipItemRenderer
    if (!renderer) continue
    const id = String(renderer.id ?? '')
    const author = String(renderer.authorName?.simpleText ?? 'Viewer')
    const thumbs = renderer.authorPhoto?.thumbnails
    const avatar = Array.isArray(thumbs) && thumbs.length ? String(thumbs[thumbs.length - 1]?.url ?? '') : null
    const runs = renderer.message?.runs ?? renderer.headerSubtext?.runs
    const text = Array.isArray(runs)
      ? runs.map((run: any) => run?.text ?? run?.emoji?.shortcuts?.[0] ?? '').join('')
      : String(renderer.message?.simpleText ?? '')
    if (!text && !renderer.purchaseAmountText?.simpleText) continue
    const amountBadge = renderer.purchaseAmountText?.simpleText ? String(renderer.purchaseAmountText.simpleText) : null
    const usec = Number(renderer.timestampUsec ?? 0)
    const timestamp = usec > 0 ? new Date(Math.floor(usec / 1000)).toISOString() : new Date().toISOString()
    out.push({
      id: id || `yt_${author}_${timestamp}_${out.length}`,
      platform: 'YOUTUBE',
      author,
      avatar: avatar || null,
      message: text || `Super Chat ${amountBadge ?? ''}`.trim(),
      timestamp,
      badge: amountBadge,
    })
  }
  return out
}

export async function fetchYouTubeLiveChat(rawUrl?: string | null): Promise<{
  messages: LiveChatMessage[]
  status: StreamSourceStatus
}> {
  const trimmed = (rawUrl ?? '').trim()
  if (!trimmed) {
    return {
      messages: [],
      status: { platform: 'YOUTUBE', configured: false, live: false, label: 'Not linked' },
    }
  }
  const cacheKey = `yt:${trimmed}`
  const existing = cache.get(cacheKey)
  if (existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return { messages: existing.messages, status: existing.status }
  }

  try {
    let continuation = existing?.continuation
    let apiKey = existing?.apiKey

    if (continuation && apiKey) {
      const res = await fetch(`https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
        body: JSON.stringify({
          context: { client: { clientName: 'WEB', clientVersion: '2.20241126.01.00' } },
          continuation,
        }),
        signal: AbortSignal.timeout(6000),
      })
      if (res.ok) {
        const json = (await res.json()) as any
        const chatCont = json?.continuationContents?.liveChatContinuation
        const nextCont =
          chatCont?.continuations?.[0]?.invalidationContinuationData?.continuation ??
          chatCont?.continuations?.[0]?.timedContinuationData?.continuation
        const parsed = parseYouTubeActions(chatCont?.actions ?? [])
        const merged = [...(existing?.messages ?? []), ...parsed]
        const deduped = Array.from(new Map(merged.map((m) => [m.id, m])).values()).slice(-40)
        const status: StreamSourceStatus = { platform: 'YOUTUBE', configured: true, live: true, label: 'YouTube Live' }
        cache.set(cacheKey, { fetchedAt: Date.now(), messages: deduped, status, continuation: nextCont || continuation, apiKey })
        return { messages: deduped, status }
      }
      continuation = undefined
    }

    const videoId = extractYouTubeUrlId(trimmed)
    const targetUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : trimmed
    const pageRes = await fetch(targetUrl, {
      headers: { 'user-agent': USER_AGENT, 'accept-language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(7000),
    })
    if (!pageRes.ok) throw new Error(`HTTP ${pageRes.status}`)
    const html = await pageRes.text()
    const keyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)
    const contMatch =
      html.match(/"liveChatRenderer":\{.*?"continuation":"([^"]+)"/) ??
      html.match(/"continuation":"([^"]{40,})"/)

    if (!keyMatch || !contMatch) {
      const status: StreamSourceStatus = {
        platform: 'YOUTUBE',
        configured: true,
        live: false,
        label: 'Stream offline / chat unavailable',
      }
      cache.set(cacheKey, { fetchedAt: Date.now(), messages: existing?.messages ?? [], status })
      return { messages: existing?.messages ?? [], status }
    }

    apiKey = keyMatch[1]
    continuation = contMatch[1]
    const chatRes = await fetch(`https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20241126.01.00' } },
        continuation,
      }),
      signal: AbortSignal.timeout(6000),
    })
    if (!chatRes.ok) throw new Error(`Live chat API ${chatRes.status}`)
    const chatJson = (await chatRes.json()) as any
    const chatCont = chatJson?.continuationContents?.liveChatContinuation
    const nextCont =
      chatCont?.continuations?.[0]?.invalidationContinuationData?.continuation ??
      chatCont?.continuations?.[0]?.timedContinuationData?.continuation
    const parsed = parseYouTubeActions(chatCont?.actions ?? []).slice(-40)
    const status: StreamSourceStatus = { platform: 'YOUTUBE', configured: true, live: true, label: 'YouTube Live' }
    cache.set(cacheKey, { fetchedAt: Date.now(), messages: parsed, status, continuation: nextCont || continuation, apiKey })
    return { messages: parsed, status }
  } catch {
    const status: StreamSourceStatus = {
      platform: 'YOUTUBE',
      configured: true,
      live: false,
      label: 'YouTube chat standby',
    }
    cache.set(cacheKey, { fetchedAt: Date.now(), messages: existing?.messages ?? [], status })
    return { messages: existing?.messages ?? [], status }
  }
}

function extractTikTokUsername(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim())
    const match = url.pathname.match(/\/@([A-Za-z0-9._]+)/)
    return match?.[1] ?? null
  } catch {
    const cleaned = rawUrl.trim().replace(/^@/, '')
    return /^[A-Za-z0-9._]{2,40}$/.test(cleaned) ? cleaned : null
  }
}

export async function fetchTikTokLiveChat(rawUrl?: string | null): Promise<{
  messages: LiveChatMessage[]
  status: StreamSourceStatus
}> {
  const trimmed = (rawUrl ?? '').trim()
  if (!trimmed) {
    return {
      messages: [],
      status: { platform: 'TIKTOK', configured: false, live: false, label: 'Not linked' },
    }
  }
  const username = extractTikTokUsername(trimmed)
  if (!username) {
    return {
      messages: [],
      status: { platform: 'TIKTOK', configured: true, live: false, label: 'Invalid TikTok live URL' },
    }
  }
  const cacheKey = `tt:${username.toLowerCase()}`
  const existing = cache.get(cacheKey)
  if (existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return { messages: existing.messages, status: existing.status }
  }

  try {
    const res = await fetch(
      `https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=${encodeURIComponent(username)}`,
      {
        headers: { 'user-agent': USER_AGENT, referer: `https://www.tiktok.com/@${username}/live` },
        signal: AbortSignal.timeout(5000),
      },
    )
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as any
    const room = data?.data?.liveRoom
    const isLive = Number(room?.status) === 2
    const roomTitle = room?.title ? String(room.title) : `@${username} Live`
    const status: StreamSourceStatus = {
      platform: 'TIKTOK',
      configured: true,
      live: isLive,
      label: isLive ? `TikTok Live · ${roomTitle}` : 'TikTok offline / chat protected',
    }
    cache.set(cacheKey, { fetchedAt: Date.now(), messages: existing?.messages ?? [], status })
    return { messages: existing?.messages ?? [], status }
  } catch {
    const status: StreamSourceStatus = {
      platform: 'TIKTOK',
      configured: true,
      live: false,
      label: `TikTok @${username} linked`,
    }
    cache.set(cacheKey, { fetchedAt: Date.now(), messages: existing?.messages ?? [], status })
    return { messages: existing?.messages ?? [], status }
  }
}
